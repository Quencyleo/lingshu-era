import { showPackPlans } from './fieldPack.js';
import { cauldronStock, suggestKnownFormula } from './recipeBook.js';
// 《灵枢纪元：万象宗门》全面天工星盘图形化 UI 终章模块 (visualUiComplete.js)
// 彻底统一剩余全部弹窗页签为「天工星盘 · 灵韵圆徽 · 底部检视舱」视觉体系：
//   1. [E] 有限随身储物袋 (16/24/34/48 实体凹槽) & 宗门箱柜总仓 (物理箱柜容量 + 搬运门人联动)
//   2. [M] 青云灵市星盘阁 (采购 / 出售圆徽舞台 + 涨/惠/平行情角标 + 农产合约星匣)
//   3. [P] 门人双环立绘星阵 (四向 Q 版小人检视) / 山海灵兽牧苑 / 玄铁监牢劝降台
//   4. [I] 五脏经脉仿生义体 / 三才灵火淬炼熔合坛 / 四象百味丹鼎 / 神兵废土改装 / 天工排产工单
//   5. [存读档] 宗门命魂玉简阁 & [城邦服务] 九州城邦迎宾殿
// 严守架构红线：Tier-0 无环依赖（零静态导入 multiplayer / netAuthority / devconsole），零 Emoji，零外部商业名称！

import * as Config from './config.js';
import {
  ITEMS, CROPS, BUILDINGS, EQUIPMENT, RECIPES, TECHS, POLICIES, REALMS,
  ARMY_UNITS, BEAST_SPECIES, SEASONS, ELDER_TITLES, TILE_SIZE,
  ITEM_CATEGORY_ORDER, ITEM_CATEGORY_META, getItemCategory, getRecipeCategory,
} from './config.js';
import * as CoreRegistry from './coreRegistry.js';
import * as CoreOverhaul from './coreOverhaul.js';
import * as Hands from './workshopHands.js';
import { cultivationUse } from './cultivationPath.js';
import * as ColonySim from './colonySim.js';
import * as CharAppearance from './characterAppearance.js';
import * as SandboxFusion from './sandboxFusion.js';
import * as ArtisanMachines from './artisanMachines.js';
import * as Strategy from './strategy.js';
import { seasonOrders,tradePartners } from './marketFlow.js';
import { getSellPrice, getBuyPrice, evaluateTutorial } from './strategy.js';
import * as Entities from './entities.js';
import { createDisciple, createBeast } from './entities.js';
import * as Anatomy from './anatomy.js';
import * as ScavengeMod from './scavengeMod.js';
import * as Ranching from './ranching.js';
import { RANGES, trail, wild } from './wildlife.js';
import { STRAINS, stockStatus, penCapacity } from './herdLife.js';
import { animalFrame } from './wildlifeArt.js';
import * as LivingWorld from './livingWorld.js';
import * as TownFavors from './townFavors.js';
import * as TownFavorsPanel from './townFavorsPanel.js';
import * as FarmEconomy from './farmEconomy.js';
import { PASTORAL_ITEMS, PASTORAL_DISH_BUFFS, GEODE_LOOT_TABLES } from './pastoralCatalog.js';
import * as ColonyZones from './colonyZones.js';
import * as BossPatterns from './bossPatterns.js';
import * as Bonds from './bonds.js';
import { getPortraitDataUrl, getPortraitKeyForDisciple, openNpcDialogue } from './portraits.js';
import * as World from './world.js';

const SLOT_DRAG_MIME = 'application/x-lingshu-slot';
const POUCH_DRAG_MIME = 'application/x-lingshu-pouch-item';
const WH_DRAG_MIME = 'application/x-lingshu-wh-item';
const SEASON_CN = Object.freeze({ spring: '春', summer: '夏', autumn: '秋', winter: '冬' });

function esc(ui, val) {
  if (typeof ui?._esc === 'function') return ui._esc(val);
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function safeGlyph(raw, fallback = '器') {
  const s = String(raw || '').trim();
  if (!s) return fallback;
  const cjk = s.match(/[\u4e00-\u9fffA-Za-z0-9]/);
  return cjk ? cjk[0] : fallback;
}

function pxUrl(game, key) {
  if (!game?.sprites || !key) return '';
  if (!game._v600IconUrlCache) game._v600IconUrlCache = {};
  if (game._v600IconUrlCache[key] !== undefined) return game._v600IconUrlCache[key];
  const src = game.sprites.buildings?.[key]
    || game.sprites.items?.[key]
    || game.sprites.beasts?.[key]
    || game.sprites.units?.[key]
    || game.sprites.crops?.[key]?.[3]
    || (BEAST_SPECIES[key] ? (game.sprites.beasts?.spirit_stag || game.sprites.units?.spirit_stag) : null)
    || null;
  let url = '';
  if (src && typeof src.toDataURL === 'function') {
    try { url = src.toDataURL(); } catch (_) { url = ''; }
  } else if (typeof game.sprites.getItemDataUrl === 'function') {
    try { url = game.sprites.getItemDataUrl(key) || ''; } catch (_) { url = ''; }
  } else if (typeof game.sprites.getUnitDataUrl === 'function' && BEAST_SPECIES[key]) {
    try { url = game.sprites.getUnitDataUrl(key) || ''; } catch (_) { url = ''; }
  }
  game._v600IconUrlCache[key] = url;
  return url;
}

function costPillsHtml(ui, g, costObj) {
  const entries = Object.entries(costObj || {});
  if (entries.length === 0) return '<span class="v6-unlock-pill ok">免耗材</span>';
  return entries.map(([k, v]) => {
    const have = k === 'credits'
      ? Math.floor(Number(g?.inv?.credits ?? g?.credits ?? 0))
      : Math.floor(Number(g?.inv?.[k]) || 0);
    const ok = have >= v;
    const u = pxUrl(g, k);
    const nm = k === 'credits' ? '灵石币' : (ITEMS[k]?.name || k);
    return `<span class="v6-unlock-pill ${ok ? 'ok' : 'lack'}" title="${esc(ui, nm)}：拥有 ${have} / 需要 ${v}">
      ${u ? `<img src="${u}" alt="" draggable="false" />` : ''}
      <span>${esc(ui, nm)} <b class="mono">${have}/${v}</b></span>
    </span>`;
  }).join('');
}

function canAffordCost(g, costObj) {
  for (const [k, v] of Object.entries(costObj || {})) {
    const have = k === 'credits'
      ? Number(g?.inv?.credits ?? g?.credits ?? 0)
      : Number(g?.inv?.[k] || 0);
    if (have < v) return false;
  }
  return true;
}

function getCredits(g) {
  return Math.max(0, Math.floor(Number(g?.inv?.credits ?? g?.credits ?? 0)));
}

function isCurrencyItem(itemId) {
  if (!itemId) return true;
  const def = ITEMS[itemId];
  return !def || def.cat === 'currency';
}

function mapVaultFilterGroup(itemId) {
  const def = ITEMS[itemId];
  if (!def) return 'other';
  if (def.cat === 'currency') return 'rare';
  const cat = typeof getItemCategory === 'function' ? getItemCategory(itemId) : (def.cat || '');
  if (cat === 'ore_material') return 'raw';
  if (cat === 'seed_crop' || def.cat === 'forage') return 'farm';
  if (cat === 'consumable') return 'alchemy';
  if (['weapon_tool', 'industry_war', 'scroll_talisman', 'bionic_vehicle'].includes(cat)) return 'armory';
  return 'rare';
}

const VAULT_FILTER_TABS = Object.freeze([
  { id: 'all', label: '全部' },
  { id: 'raw', label: '原材' },
  { id: 'farm', label: '灵农' },
  { id: 'alchemy', label: '丹膳' },
  { id: 'armory', label: '军备' },
  { id: 'rare', label: '奇珍' },
]);

function dispatchOrRun(g, cmdId, payload, localFn, onDone) {
  if (g?.multiplayer?.connected && !g.multiplayer.isHost) {
    const rpc = CoreRegistry.dispatchNetCommand(g, cmdId, payload, { onAck: onDone });
    if (!rpc?.ok) onDone(rpc);
    return;
  }
  onDone(localFn());
}

// =========================================================================
// 1. [E] 随身储物袋 & 宗门箱柜总仓 (renderGraphicalPocketAndWarehouse)
// =========================================================================
export function renderGraphicalPocketAndWarehouse(ui, bodyEl, tab = 'grid') {
  if (!bodyEl) return;
  const g = ui?.game;
  if (!g) {
    bodyEl.innerHTML = '<div class="v6-empty-hint">行囊与宗门仓储尚未初始化</div>';
    return;
  }

  g.syncBackpack?.();
  CoreOverhaul.reconcilePocketAndStorage(g);
  const stCo = CoreOverhaul.ensureCoreOverhaulState(g);
  const pu = CoreOverhaul.getPocketUsage(g);
  const whc = CoreOverhaul.getWarehouseCapacity(g);

  if (!ui._vcVaultFilter) ui._vcVaultFilter = 'all';
  if (ui._vcEquipTab !== tab) {
    ui._vcEquipTab = tab;
    ui._vcShowEquipStrip = tab === 'warehouse';
    ui._vcInvSelected = null;
  }

  const nearStorage = CoreOverhaul.isPlayerNearStorage(g);
  const distanceLabel = nearStorage.ok ? '仓库已连接' : nearStorage.remote ? '机港可收货' :
    nearStorage.distTiles !== null ? '距仓 '+nearStorage.distTiles+' 格' : '行囊随身';
  const acceptDeposit = nearStorage.ok || nearStorage.remote;
  const showPlans=()=>{ui._vcInvSelected=null;ui._invSwapSourceIdx=null;ui.renderModal?.();};
  const transferBetweenPocketAndWarehouse = (itemId, direction, qty, quiet = false) => {
    const res = CoreRegistry.dispatchNetCommand(g, 'pouch:move', { itemId, direction, qty });
    if (!res.ok) {
      const messages = {
        too_far: '请回到营地或靠近储物设施 7 格以内。远征前可先取出补给。',
        warehouse_full: '宗门仓库已满，建造原木储物箱或宗门巨仓可扩容。',
        weight_full: '行囊负重已满，先存入一部分物资。',
        slots_full: '行囊格位已满，先腾出一个格位。',
        empty: '可用物资已用完。',
      };
      g.toast?.(messages[res.reason] || '暂时无法调拨物资。', 'warn');
      return false;
    }
    g.syncBackpack?.();
    if (!quiet) {
      g.audio?.play?.('click');
      g.toast?.(`${ITEMS[itemId]?.name || itemId} ×${res.moved} 已${direction === 'to_warehouse' ? '归仓' : '装入行囊'}`, 'good');
      ui.updateHud?.();
      ui.renderModal?.();
    }
    return true;
  };

  // 将某条目装入 1-0 快捷栏指定槽（或首个空槽）
  const equipItemToHotbar = (entryType, entryId, targetHbIdx = null) => {
    if (entryType === 'item' && !isCurrencyItem(entryId) && !(stCo.pocket[entryId] > 0) &&
        !transferBetweenPocketAndWarehouse(entryId, 'to_pocket', 10, true)) return;
    g.syncBackpack?.();
    const bp = Array.isArray(g.backpackSlots) ? g.backpackSlots : [];
    let srcIdx = bp.findIndex(s => s && s.type === entryType && s.id === entryId);
    if (srcIdx < 0 && entryType === 'item' && (g.inv?.[entryId] || 0) > 0) {
      bp.push({ type: 'item', id: entryId });
      srcIdx = bp.length - 1;
    }
    if (srcIdx < 0) return;
    let dst = Number.isInteger(targetHbIdx) && targetHbIdx >= 0 && targetHbIdx < 10 ? targetHbIdx : -1;
    if (dst < 0) {
      for (let i = 0; i < 10; i++) { if (!bp[i]) { dst = i; break; } }
    }
    if (dst < 0) dst = (g.activeHotbar >= 0 && g.activeHotbar < 10) ? g.activeHotbar : 9;
    if (srcIdx !== dst) g.swapBackpackSlots?.(srcIdx, dst);
    ui._vcInvSelected = { source: 'hotbar', hbIdx: dst, type: entryType, id: entryId };
    ui._invSwapSourceIdx = null;
    ui.renderHotbar?.();
    ui.renderModal?.();
  };

  const shell = document.createElement('div');
  shell.className = 'v6-constellation-shell ls-field-pack';

  // ── A. 顶部天工星盘总控栏 ──
  const lubSec = Math.round(stCo?.lubricantTimer || 0);
  const topBar = document.createElement('div');
  topBar.className = 'v6-astrolabe-topbar';
  topBar.innerHTML = `
    <div class="v6-astro-era-pill">
      <span class="v6-astro-orb"></span>
      <span>${distanceLabel} · 灵币 <b class="mono">${getCredits(g).toLocaleString()}</b></span>
      <button type="button" class="btn-secondary btn-sm" id="vcToggleEquipStrip" style="padding:1px 8px;font-size:10.5px;">
        ${ui._vcShowEquipStrip ? '收起穿戴栏' : '掌门穿戴栏'}
      </button>
    </div>
    <div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;">
      <button type="button" class="btn-secondary btn-sm" id="vcPackingList">整备单</button>
      <button type="button" class="btn-secondary btn-sm" id="vcLubricantBtn" title="消耗工业灵植/树脂/灵炭提炼机械灵油，全宗自动化产线速度 +30%">
        ${lubSec > 0 ? `机械灵油 +30% (${lubSec}s)` : '提炼灵油'}
      </button>
      <button type="button" class="btn-secondary btn-sm" id="vcSweepLootBtn" title="将周边地面散落物在随身袋容量范围内收入囊中">扫掠拾遗</button>
      <button type="button" class="btn-secondary btn-sm" id="vcSortBagBtn">整理行囊</button>
      <button type="button" class="btn-primary btn-gold btn-sm" id="vcQuickDepositBtn" title="将随身袋中的大宗矿木建材与盈余收成一键移入宗门箱柜总仓">一键归入宗门仓</button>
    </div>
  `;
  topBar.querySelector('#vcToggleEquipStrip')?.addEventListener('click', () => {
    ui._vcShowEquipStrip = !ui._vcShowEquipStrip;
    ui.renderModal?.();
  });
  topBar.querySelector('#vcLubricantBtn')?.addEventListener('click', () => {
    CoreRegistry.dispatchNetCommand(g, 'factory:lubricate', {});
    ui.renderModal?.();
  });
  topBar.querySelector('#vcSweepLootBtn')?.addEventListener('click', () => {
    CoreRegistry.dispatchNetCommand(g, 'pouch:sweep', {});
    CoreOverhaul.reconcilePocketAndStorage(g);
    ui.renderModal?.();
  });
  topBar.querySelector('#vcSortBagBtn')?.addEventListener('click', () => {
    g.sortBackpackStorage?.();
    ui._invSwapSourceIdx = null;
    ui.renderModal?.();
  });
  topBar.querySelector('#vcQuickDepositBtn')?.addEventListener('click', () => {
    CoreRegistry.dispatchNetCommand(g, 'pouch:deposit', {});
    g.syncBackpack?.();
    ui.renderModal?.();
  });
  topBar.querySelector('#vcPackingList').addEventListener('click',showPlans);
  const deposit=topBar.querySelector('#vcQuickDepositBtn');
  deposit.disabled=!acceptDeposit;
  deposit.textContent=nearStorage.remote?'机港寄回':'余料归仓';
  if (!acceptDeposit) deposit.title='营地、箱子或仓库 7 格内可以归仓';
  shell.appendChild(topBar);

  // ── B. 同步 1–0 快捷栏星轨槽 (支持点选、互换、拖拽行囊物资直装) ──
  const bp = Array.isArray(g.backpackSlots) ? g.backpackSlots : [];
  const hbStrip = document.createElement('div');
  hbStrip.className = 'vc-hotbar-strip';
  hbStrip.innerHTML = `
    <div class="vc-hotbar-head">
      <span class="vc-hotbar-title">◆ 同步快捷栏 (按键 1–0)</span>
      <span>拖拽随身袋物品至任意槽位可直接装配 · 点击两格互换 · 双击立即手持</span>
    </div>
    <div class="vc-hotbar-grid" id="vcHotbarGrid"></div>
  `;
  const hbGrid = hbStrip.querySelector('#vcHotbarGrid');

  // 收集随身袋真实占用条目（与 getPocketUsage 1:1 严格对齐！）
  const pocketItems = Object.entries(stCo.pocket || {})
    .filter(([id, q]) => !isCurrencyItem(id) && ITEMS[id] && Math.floor(Number(q) || 0) > 0)
    .map(([id, q]) => ({
      id,
      qty: Math.floor(Number(q) || 0),
      def: ITEMS[id],
      cat: typeof getItemCategory === 'function' ? getItemCategory(id) : (ITEMS[id]?.cat || 'material'),
    }))
    .sort((a, b) => {
      const ia = ITEM_CATEGORY_ORDER.indexOf(a.cat);
      const ib = ITEM_CATEGORY_ORDER.indexOf(b.cat);
      return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || b.qty - a.qty;
    });

  // 收集宗门总仓条目 + 无负重灵币科研凭证
  const storedItems = [];
  for (const [id, def] of Object.entries(ITEMS)) {
    if (def.cat === 'currency') {
      const cQty = id === 'credits' ? getCredits(g) : Math.floor(Number(g.inv?.[id]) || 0);
      if (cQty > 0) storedItems.push({ id, qty: cQty, def, isCurrency: true, group: 'rare' });
      continue;
    }
    const sQty = Math.floor(Number(stCo.stored?.[id]) || 0);
    if (sQty > 0) {
      storedItems.push({
        id,
        qty: sQty,
        def,
        isCurrency: false,
        group: mapVaultFilterGroup(id),
      });
    }
  }

  function keyboardItem(node,label) {
    node.tabIndex=0;
    node.setAttribute('role','button');
    node.setAttribute('aria-label',label);
    node.addEventListener('keydown',ev=>{
      if (ev.key==='Enter' || ev.key===' ') {
        ev.preventDefault();ev.stopPropagation();node.click();
      }
    });
  }
  function inspect(target,selection) {
    ui._vcInvSelected=selection;
    for(const el of shell.querySelectorAll('.selected')) el.classList.remove('selected');
    target.classList.add('selected');
    g.audio?.play?.('click');
    renderDock();
    dock.scrollTop=0;
  }


  for (let i = 0; i < 10; i++) {
    const entry = bp[i] || null;
    const info = entry && typeof g.getSlotDisplayInfo === 'function' ? g.getSlotDisplayInfo(entry) : null;
    const keyTxt = i === 9 ? '0' : String(i + 1);
    const isHeld = g.activeHotbar === i;
    const isSel = ui._vcInvSelected?.source === 'hotbar' && ui._vcInvSelected?.hbIdx === i;
    const isSwap = ui._invSwapSourceIdx === i;
    const u = info?.iconKey ? pxUrl(g, info.iconKey) : (entry?.id ? pxUrl(g, entry.id) : '');

    const slotEl = document.createElement('div');
    slotEl.className = `vc-hb-slot ${entry ? '' : 'empty'} ${isHeld ? 'held' : ''} ${isSel ? 'selected' : ''} ${isSwap ? 'swap-src' : ''}`;
    slotEl.draggable = Boolean(entry);
    slotEl.title = entry
      ? `[快捷键 ${keyTxt}] ${info?.name || entry.id}${info?.count != null ? ` ×${info.count}` : ''}`
      : `快捷栏 ${keyTxt}（空槽 · 可拖入物品）`;
    slotEl.innerHTML = `
      <span class="vc-hb-key">${keyTxt}</span>
      ${info?.count != null ? `<span class="vc-hb-qty mono">${info.count}</span>` : ''}
      ${entry ? (u ? `<img class="vc-hb-icon" src="${u}" alt="" draggable="false" />` : `<span class="vc-hb-glyph">${esc(ui, safeGlyph(info?.icon || info?.name))}</span>`) : ''}
      ${entry ? `<span class="vc-hb-name">${esc(ui, info?.shortName || info?.name || entry.id)}</span>` : ''}
    `;

    slotEl.addEventListener('dragstart', (ev) => {
      if (!entry) { ev.preventDefault(); return; }
      ev.dataTransfer.effectAllowed = 'move';
      ev.dataTransfer.setData(SLOT_DRAG_MIME, String(i));
    });
    slotEl.addEventListener('dragover', (ev) => {
      ev.preventDefault();
      slotEl.classList.add('drag-over');
    });
    slotEl.addEventListener('dragleave', () => slotEl.classList.remove('drag-over'));
    slotEl.addEventListener('drop', (ev) => {
      ev.preventDefault();
      slotEl.classList.remove('drag-over');
      const fromHb = ev.dataTransfer?.getData(SLOT_DRAG_MIME);
      if (fromHb && /^\d+$/.test(fromHb)) {
        const fromIdx = Number(fromHb);
        if (fromIdx !== i && g.swapBackpackSlots?.(fromIdx, i)) {
          const moved = g.backpackSlots?.[i];
          if (moved) ui._vcInvSelected = { source: 'hotbar', hbIdx: i, type: moved.type, id: moved.id };
          ui._invSwapSourceIdx = null;
          ui.renderModal?.();
        }
        return;
      }
      const itemDrag = ev.dataTransfer?.getData(POUCH_DRAG_MIME) || ev.dataTransfer?.getData(WH_DRAG_MIME);
      if (itemDrag && ITEMS[itemDrag]) {
        equipItemToHotbar('item', itemDrag, i);
      }
    });
    if (entry) keyboardItem(slotEl,info?.name || entry.id);
    slotEl.addEventListener('click', () => {
      if (Number.isInteger(ui._invSwapSourceIdx) && ui._invSwapSourceIdx !== i) {
        g.swapBackpackSlots?.(ui._invSwapSourceIdx, i);
        ui._invSwapSourceIdx = null;
        const cur = g.backpackSlots?.[i];
        if (cur) ui._vcInvSelected = { source: 'hotbar', hbIdx: i, type: cur.type, id: cur.id };
        ui.renderModal?.();
        return;
      }
      if (!entry) return;
      inspect(slotEl,{ source:'hotbar', hbIdx:i, type:entry.type, id:entry.id });
    });
    slotEl.addEventListener('dblclick', () => {
      if (!entry) return;
      g.selectHotbar?.(i);
      g.audio?.play?.('click');
      ui.renderHotbar?.();
      ui.renderModal?.();
    });
    hbGrid.appendChild(slotEl);
  }
  shell.appendChild(hbStrip);

  // ── C. 主体左右双星殿：左【随身储物袋】 | 右【宗门箱柜总仓】 ──
  const splitGrid = document.createElement('div');
  splitGrid.className = 'vc-split-vault-grid';

  // --- 左殿：随身储物袋（按当前袋型限制槽位） ---
  const leftPanel = document.createElement('div');
  leftPanel.className = 'vc-vault-panel pouch-panel';

  const slotRatio = Math.min(1, pu.usedSlots / Math.max(1, pu.maxSlots));
  const weightRatio = Math.min(1, pu.usedUnits / Math.max(1, pu.maxUnits));
  const outerC = 2 * Math.PI * 22;
  const innerC = 2 * Math.PI * 16;
  const pouchCol = pu.isFull ? '#ef4444' : (pu.ratio >= 0.78 ? '#f59e0b' : '#38f9d7');
  const nextP = pu.nextPouchDef;
  const upgradeCost = CoreOverhaul.getPouchUpgradeCost(g, nextP);
  const canUpPouch = nextP ? canAffordCost(g, upgradeCost) : false;
  const nextCostTip = nextP
    ? Object.entries(upgradeCost || {}).map(([k, v]) => `${ITEMS[k]?.name || k}×${v}`).join(' · ')
    : '';

  const leftHead = document.createElement('div');
  leftHead.className = 'vc-vault-head';
  leftHead.innerHTML = `
    <div class="vc-vault-head-left">
      <svg class="vc-ring-gauge" viewBox="0 0 52 52">
        <circle cx="26" cy="26" r="22" fill="rgba(8,14,26,0.9)" stroke="rgba(148,163,184,0.2)" stroke-width="4"/>
        <circle cx="26" cy="26" r="22" fill="none" stroke="${pouchCol}" stroke-width="4" stroke-linecap="round"
                stroke-dasharray="${outerC.toFixed(1)}" stroke-dashoffset="${(outerC * (1 - slotRatio)).toFixed(1)}" transform="rotate(-90 26 26)"/>
        <circle cx="26" cy="26" r="16" fill="none" stroke="rgba(250,204,21,0.2)" stroke-width="3"/>
        <circle cx="26" cy="26" r="16" fill="none" stroke="#facc15" stroke-width="3" stroke-linecap="round"
                stroke-dasharray="${innerC.toFixed(1)}" stroke-dashoffset="${(innerC * (1 - weightRatio)).toFixed(1)}" transform="rotate(-90 26 26)"/>
        <text x="26" y="29" text-anchor="middle" fill="#f8fafc" font-size="10" font-weight="800">${pu.usedSlots}/${pu.maxSlots}</text>
      </svg>
      <div class="vc-vault-title-block">
        <div class="vc-vault-title">
          <span>${esc(ui, pu.pouchDef.name)}</span>
        </div>
        <div class="vc-vault-sub">
          已占 <b class="mono" style="color:${pouchCol}">${pu.usedSlots} / ${pu.maxSlots}</b> 格 · 负重 <b class="mono">${pu.usedUnits} / ${pu.maxUnits}</b> 件
        </div>
      </div>
    </div>
    <div id="vcPouchUpgradeHost"></div>
  `;
  const upHost = leftHead.querySelector('#vcPouchUpgradeHost');
  if (nextP) {
    const upBtn = document.createElement('button');
    upBtn.type = 'button';
    upBtn.className = 'vc-pouch-upgrade-orb';
    const upIcon = pxUrl(g, 'beast_leather') || pxUrl(g, 'spirit_stone');
    upBtn.title = `升级为【${nextP.name}】（扩容至 ${nextP.maxSlots} 格 / ${nextP.maxUnits} 负重）\n所需材料：${nextCostTip}`;
    upBtn.innerHTML = `${upIcon ? `<img src="${upIcon}" alt="" draggable="false" />` : '<span>◆</span>'}<span>扩容至 ${nextP.maxSlots}格</span>`;
    if (!canUpPouch && !g._devGodMode) upBtn.style.opacity = '0.8';
    upBtn.addEventListener('click', () => {
      CoreRegistry.dispatchNetCommand(g, 'pouch:upgrade', {});
      ui.renderModal?.();
    });
    upHost.appendChild(upBtn);
  } else {
    upHost.textContent=nearStorage.remote?'须弥戒 · 寄回':'须弥戒';
    upHost.title='地表有通电机港时，可在任意地点寄回物资。取用仍需到仓旁。';
  }
  leftPanel.appendChild(leftHead);

  if (nextP) {
    const upCostRow = document.createElement('div');
    upCostRow.className='ls-pack-cost';
    upCostRow.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;gap:4px;font-size:10.5px;color:#94a3b8;';
    upCostRow.innerHTML = `<span>${esc(ui, nextP.name)}</span>${costPillsHtml(ui, g, upgradeCost)}`;
    leftPanel.appendChild(upCostRow);
  }

  // 物理凹槽数量与当前袋型的 maxSlots 保持一致。
  const stations=Hands.nearby(g);
  if (stations.size) {
    const hint=document.createElement('div');
    hint.className='ls-lift-tip';
    hint.textContent='金边原料：左键举起，右键投料 · Shift 点击查看';
    leftPanel.appendChild(hint);
  }
  const pouchGrid = document.createElement('div');
  pouchGrid.className = 'vc-pouch-slot-grid';
  for (let idx = 0; idx < pu.maxSlots; idx++) {
    const item = pocketItems[idx] || null;
    const cell = document.createElement('div');
    if (item) {
      const isSelected = ui._vcInvSelected?.id === item.id && ui._vcInvSelected?.source === 'pouch';
      const u = pxUrl(g, item.id);
      cell.className = `vc-pouch-socket filled cat-${item.cat} ${isSelected ? 'selected' : ''}`;
      cell.draggable = true;
      keyboardItem(cell,item.def.name+'，随身 '+item.qty);
      cell.title = `${item.def.name}（随身携带 ×${item.qty}）\n双击存入宗门仓 · 拖拽至上方 1-0 装入快捷栏`;
      cell.innerHTML = `
        <span class="vc-socket-idx">${idx + 1}</span>
        <span class="vc-socket-qty mono">×${item.qty}</span>
        ${u ? `<img class="vc-socket-icon" src="${u}" alt="" draggable="false" />` : `<span class="vc-hb-glyph">${esc(ui, safeGlyph(item.def.name))}</span>`}
        <span class="vc-socket-name">${esc(ui, item.def.name)}</span>
      `;
      cell.addEventListener('dragstart', (ev) => {
        ev.dataTransfer.effectAllowed = 'move';
        ev.dataTransfer.setData(POUCH_DRAG_MIME, item.id);
      });
      cell.addEventListener('click', () => {
        inspect(cell,{ source:'pouch', type:'item', id:item.id });
      });
      Hands.bindCell(g,ui,cell,item.id,stations);
      cell.addEventListener('dblclick', () => {
        transferBetweenPocketAndWarehouse(item.id, 'to_warehouse', item.qty);
      });
    } else {
      cell.className = 'vc-pouch-socket empty-socket';
      cell.title = `随身储物袋第 ${idx + 1} 格（空槽 · 可从右侧宗门总仓取出物资装入）`;
      cell.innerHTML = `
        <span class="vc-socket-idx">${idx + 1}</span>
        <span class="vc-socket-rune">◇</span>
        <span class="vc-socket-empty-lbl">空槽</span>
      `;
    }
    pouchGrid.appendChild(cell);
  }
  // 支持将右侧宗门仓库圆徽直接拖拽放入左侧随身储物袋！
  leftPanel.addEventListener('dragover', (ev) => {
    if (ev.dataTransfer?.types && Array.from(ev.dataTransfer.types).includes(WH_DRAG_MIME)) {
      ev.preventDefault();
      leftPanel.classList.add('drag-over');
    }
  });
  leftPanel.addEventListener('dragleave', () => leftPanel.classList.remove('drag-over'));
  leftPanel.addEventListener('drop', (ev) => {
    leftPanel.classList.remove('drag-over');
    const whItemId = ev.dataTransfer?.getData(WH_DRAG_MIME);
    if (whItemId && ITEMS[whItemId]) {
      ev.preventDefault();
      transferBetweenPocketAndWarehouse(whItemId, 'to_pocket', 10);
    }
  });
  leftPanel.appendChild(pouchGrid);

  // --- 右殿：宗门箱柜总仓（实体储物箱 / 枢纽 / 巨仓扩容 + 门人搬运联动） ---
  const rightPanel = document.createElement('div');
  rightPanel.className = 'vc-vault-panel warehouse-panel';

  // 若处于 warehouse 页签或展开穿戴栏，顶部展示紧凑三槽装备底座条（保留原仓库与装备页全部换装能力！）
  if (ui._vcShowEquipStrip && g.player) {
    const wDef = EQUIPMENT.weapons?.[g.player.weapon] || EQUIPMENT.weapons?.wood_sword || { id: 'wood_sword', name: '桃木灵剑', dmg: 12 };
    const aDef = EQUIPMENT.armors?.[g.player.armor] || EQUIPMENT.armors?.cloth_robe || { id: 'cloth_robe', name: '青云布袍', def: 2 };
    const rDef = g.player.relic ? EQUIPMENT.relics?.[g.player.relic] : null;
    const eqStrip = document.createElement('div');
    eqStrip.className = 'vc-equip-pedestal-strip';
    const mkPed = (slotLbl, eqObj, subTxt, targetCraftTab) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'vc-equip-pedestal';
      const u = eqObj?.id ? pxUrl(g, eqObj.id) : '';
      btn.title = `点击前往神兵锻造坊切换或淬炼${slotLbl}`;
      btn.innerHTML = `
        ${u ? `<img src="${u}" alt="" draggable="false" />` : `<span class="vc-hb-glyph">${esc(ui, slotLbl[0])}</span>`}
        <div class="vc-equip-pedestal-meta">
          <small>${esc(ui, slotLbl)} · ${esc(ui, subTxt)}</small>
          <b>${esc(ui, eqObj?.name || '未佩法宝')}</b>
        </div>
      `;
      btn.addEventListener('click', () => ui.openModal?.('craft', targetCraftTab));
      return btn;
    };
    eqStrip.append(
      mkPed('主手武器', wDef, `攻 ${wDef.dmg || 10}`, 'weapons'),
      mkPed('护身宝甲', aDef, `防 ${aDef.def || 0}`, 'armors'),
      mkPed('本命法宝', rDef, rDef ? '护体生效' : '点击炼制', 'armors'),
    );
    rightPanel.appendChild(eqStrip);
  }

  const whRatio = Math.min(1, whc.usedUnits / Math.max(1, whc.maxUnits));
  const whCol = whc.isFull ? '#ef4444' : (whc.ratio >= 0.8 ? '#f59e0b' : '#38bdf8');
  const machineCount = g.logisticsDrones?.length || 0;
  const haulerCount = (g.disciples || []).filter(d => d && d.hp > 0 && !d.dead && !d.drafted && d.role !== 'soldier').length;
  const chestUrl = pxUrl(g, 'storage_chest');
  const collUrl = pxUrl(g, 'collector');
  const gwhUrl = pxUrl(g, 'grand_warehouse');

  const rightHead = document.createElement('div');
  rightHead.className = 'vc-vault-head';
  rightHead.innerHTML = `
    <div class="vc-vault-head-left">
      <svg class="vc-ring-gauge" viewBox="0 0 52 52">
        <circle cx="26" cy="26" r="21" fill="rgba(8,14,26,0.9)" stroke="rgba(148,163,184,0.2)" stroke-width="4.5"/>
        <circle cx="26" cy="26" r="21" fill="none" stroke="${whCol}" stroke-width="4.5" stroke-linecap="round"
                stroke-dasharray="${(2 * Math.PI * 21).toFixed(1)}" stroke-dashoffset="${(2 * Math.PI * 21 * (1 - whRatio)).toFixed(1)}" transform="rotate(-90 26 26)"/>
        <text x="26" y="29" text-anchor="middle" fill="#e0f2fe" font-size="9.5" font-weight="800">${Math.round(whRatio * 100)}%</text>
      </svg>
      <div class="vc-vault-title-block">
        <div class="vc-vault-title">
          <span>宗门仓库</span>
          <span class="v6-dock-era-tag">${whc.usedUnits} / ${whc.maxUnits}</span>
        </div>
        <div class="vc-storage-blds-row">
          <span class="vc-storage-pill ${whc.chests > 0 ? 'active' : ''}">${chestUrl ? `<img src="${chestUrl}" alt="" />` : ''}木储物箱 ×${whc.chests}</span>
          ${(whc.collectors > 0 || g.isUnlocked?.('factory') || g._devGodMode) ? `<span class="vc-storage-pill ${whc.collectors > 0 ? 'active' : ''}">${collUrl ? `<img src="${collUrl}" alt="" />` : ''}储物枢纽 ×${whc.collectors}</span>` : ''}
          ${(whc.warehouses > 0 || g.hasTech?.('electric_qi') || g._devGodMode) ? `<span class="vc-storage-pill ${whc.warehouses > 0 ? 'active' : ''}">${gwhUrl ? `<img src="${gwhUrl}" alt="" />` : ''}宗门巨仓 ×${whc.warehouses}</span>` : ''}
          <span class="vc-storage-pill hauler" title="地面满包掉落物由门人自动拾取搬入宗门仓库（已累计搬运 ${stCo.stats?.hauledDrops || 0} 件）">
            搬运门人 ×${haulerCount}${stCo.stats?.hauledDrops ? ` · 已搬${stCo.stats.hauledDrops}` : ''}
          </span>
        </div>
      </div>
    </div>
  `;
  rightPanel.appendChild(rightHead);

  const expand=document.createElement('button');
  expand.type='button';
  expand.id='vcGoBuildChestBtn';
  expand.className='btn-secondary btn-sm ls-expand-chest';
  expand.title='建造原木储物箱，仓容增加 340。当前可存 '+Math.max(0,whc.maxUnits-whc.usedUnits)+' 件';
  expand.textContent=whc.isFull?'仓满 · 扩建':'建箱 +340';
  expand.onclick=()=>{ui.openModal?.('build','basic');};
  rightHead.append(expand);
  if (machineCount) {
    const lane=document.createElement('span');
    lane.className='vc-storage-pill active';
    lane.textContent='灵机 '+g.logisticsDrones.filter(d=>d.state!=='idle').length+'/'+machineCount;
    lane.title='忙碌架数 / 总数，回收地面散货 '+(stCo.stats?.recoveredCargo||0)+' 件';
    rightHead.querySelector('.vc-storage-blds-row').append(lane);
  }

  const filterBar = document.createElement('div');
  filterBar.className = 'vc-filter-pill-bar';
  const pillsWrap = document.createElement('div');
  pillsWrap.className = 'vc-filter-pills';
  for (const ft of VAULT_FILTER_TABS) {
    const cnt = ft.id === 'all' ? storedItems.length : storedItems.filter(x => x.group === ft.id).length;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `vc-filter-pill ${ui._vcVaultFilter === ft.id ? 'active' : ''}`;
    btn.textContent = `${ft.label}${cnt > 0 ? ` ${cnt}` : ''}`;
    btn.addEventListener('click', () => {
      ui._vcVaultFilter = ft.id;
      ui.renderModal?.();
    });
    pillsWrap.appendChild(btn);
  }
  const searchInp = document.createElement('input');
  searchInp.type = 'search';
  searchInp.className = 'vc-search-input';
  searchInp.placeholder = '检索仓内物资...';
  searchInp.value = ui.warehouseSearch || '';
  searchInp.addEventListener('input', () => {
    ui.warehouseSearch = searchInp.value;
    renderWarehouseMedallions();
  });
  filterBar.append(pillsWrap, searchInp);
  rightPanel.appendChild(filterBar);

  const whStage = document.createElement('div');
  whStage.className = 'v6-medallion-vault-stage vc-wh-medallion-grid';
  rightPanel.appendChild(whStage);

  // 支持将左侧随身储物袋槽位直接拖拽放入右侧宗门总仓！
  rightPanel.addEventListener('dragover', (ev) => {
    if (ev.dataTransfer?.types && Array.from(ev.dataTransfer.types).includes(POUCH_DRAG_MIME)) {
      ev.preventDefault();
      rightPanel.classList.add('drag-over');
    }
  });
  rightPanel.addEventListener('dragleave', () => rightPanel.classList.remove('drag-over'));
  rightPanel.addEventListener('drop', (ev) => {
    rightPanel.classList.remove('drag-over');
    const pItemId = ev.dataTransfer?.getData(POUCH_DRAG_MIME);
    if (pItemId && ITEMS[pItemId]) {
      ev.preventDefault();
      const pQty = Math.floor(Number(stCo.pocket[pItemId]) || 0);
      if (pQty > 0) transferBetweenPocketAndWarehouse(pItemId, 'to_warehouse', pQty);
    }
  });

  splitGrid.append(leftPanel, rightPanel);
  shell.appendChild(splitGrid);

  // ── D. 底部天工物品检视舱 (.v6-tech-inspector-dock) ──
  const dock = document.createElement('div');
  dock.className = 'v6-tech-inspector-dock';
  shell.appendChild(dock);

  const renderDock = () => {
    const sel = ui._vcInvSelected;
    if (!sel || !sel.id) {
      showPackPlans(ui,dock,pxUrl);
      return;
    }

    // 工具或武器或建筑快捷槽检视
    if (sel.type && sel.type !== 'item') {
      const slotObj = { type: sel.type, id: sel.id };
      const info = typeof g.getSlotDisplayInfo === 'function' ? g.getSlotDisplayInfo(slotObj) : { name: sel.id, desc: '随身器具' };
      const u = pxUrl(g, info?.iconKey || sel.id);
      const inHbIdx = bp.slice(0, 10).findIndex(s => s && s.type === sel.type && s.id === sel.id);
      dock.innerHTML = `
        <div class="v6-dock-emblem avail">${u ? `<img src="${u}" alt="" draggable="false" />` : `<span>${esc(ui, safeGlyph(info?.name))}</span>`}</div>
        <div class="v6-dock-main">
          <div class="v6-dock-title-row">
            <b>${esc(ui, info?.name || sel.id)}</b>
            <span class="v6-dock-era-tag">${sel.type === 'weapon' ? '随身神兵' : sel.type === 'tool' ? '天工灵具' : '营造构件'}</span>
            ${inHbIdx >= 0 ? `<span class="v6-unlock-pill ok">已在快捷栏 [${inHbIdx === 9 ? '0' : inHbIdx + 1}]</span>` : ''}
          </div>
          <div class="v6-dock-desc">${esc(ui, info?.desc || '宗门随身装备，可通过快捷栏 1-0 随时切换手持。')}</div>
        </div>
        <div class="v6-dock-action">
          <div style="display:flex;flex-wrap:wrap;gap:5px;">
            ${inHbIdx >= 0 ? `<button type="button" class="btn-primary btn-gold btn-sm" id="vcActHoldNow">手持槽位 [${inHbIdx === 9 ? '0' : inHbIdx + 1}]</button>` : `<button type="button" class="btn-primary btn-gold btn-sm" id="vcActToHb">装入快捷栏</button>`}
            ${inHbIdx >= 0 ? `<button type="button" class="btn-secondary btn-sm" id="vcActSwapHb">${ui._invSwapSourceIdx === inHbIdx ? '取消互换' : '互换槽位'}</button>` : ''}
            ${sel.type === 'tool' && SandboxFusion.UPGRADEABLE_TOOLS?.includes(sel.id) ? '<button type="button" class="btn-secondary btn-sm" id="vcActGoFuseTool">前往灵火淬炼</button>' : ''}
          </div>
        </div>
      `;
      dock.querySelector('#vcActHoldNow')?.addEventListener('click', () => {
        g.selectHotbar?.(inHbIdx);
        if (sel.type === 'weapon') g.selectAndEquipWeapon?.(sel.id);
        ui.renderHotbar?.();
        ui.closeModal?.();
      });
      dock.querySelector('#vcActToHb')?.addEventListener('click', () => equipItemToHotbar(sel.type, sel.id));
      dock.querySelector('#vcActSwapHb')?.addEventListener('click', () => {
        ui._invSwapSourceIdx = ui._invSwapSourceIdx === inHbIdx ? null : inHbIdx;
        ui.renderModal?.();
      });
      dock.querySelector('#vcActGoFuseTool')?.addEventListener('click', () => ui.openModal?.('craft', 'tools_fusion'));
      return;
    }

    // 常规物资 / 丹膳 / 种子 / 奇珍检视
    const id = sel.id;
    const def = ITEMS[id];
    if (!def) {
      dock.innerHTML = '<div class="v6-empty-hint">未找到该物资图谱</div>';
      return;
    }
    const u = pxUrl(g, id);
    const isCurr = isCurrencyItem(id);
    const totalQty = id === 'credits' ? getCredits(g) : Math.floor(Number(g.inv?.[id]) || 0);
    const pQty = isCurr ? 0 : Math.floor(Number(stCo.pocket?.[id]) || 0);
    const sQty = isCurr ? totalQty : Math.floor(Number(stCo.stored?.[id]) || 0);
    const inHbIdx = bp.slice(0, 10).findIndex(s => s && s.type === 'item' && s.id === id);
    const descText = typeof ui._itemDescWithCropMeta === 'function'
      ? ui._itemDescWithCropMeta(id, def)
      : (def.desc || '宗门常备物资。');
    const purposeMeta = CoreOverhaul.classifyItemPurpose?.(id);
    const sf = SandboxFusion.ensureSandboxFusionState?.(g);
    const isPerishable = Array.isArray(SandboxFusion.PERISHABLE_ITEMS) && SandboxFusion.PERISHABLE_ITEMS.includes(id);
    const freshPct = isPerishable ? (sf?.freshness?.[id] ?? 100) : null;

    // 逆向用途查询 (天工问材)
    const usage = SandboxFusion.lookupItemUsages?.(id) || { recipes: [], buildings: [], equipment: [], bundles: [], potTags: null };
    const usageTags = [];
    if (usage.recipes?.length) usageTags.push(`合成：${usage.recipes.slice(0, 2).map(r => r.name).join('、')}`);
    if (usage.buildings?.length) usageTags.push(`营造：${usage.buildings.slice(0, 2).map(b => b.name).join('、')}`);
    if (usage.bundles?.length) usageTags.push(`供奉：${usage.bundles[0].bundleName}`);
    if (usage.potTags) usageTags.push('可投百味丹鼎');

    const isDish = Object.prototype.hasOwnProperty.call(PASTORAL_DISH_BUFFS, id);
    const dish = isDish ? ArtisanMachines.dishReadout(g,id) : null;
    const medicine = CoreOverhaul.medicineReadout(g,id);
    const offsite = (isDish || medicine) && !nearStorage.ok && !pQty;
    const quickKey = inHbIdx === 9 ? 0 : inHbIdx + 1;
    const dishHint = dish ? [
      dish.status, dish.description, inHbIdx >= 0 ? '右键栏位或 Shift+' + quickKey + ' 即食' : '拖进快捷栏可即食',
    ].filter(Boolean).join(' · ') : '';
    const medicineHint = medicine ? [
      medicine.description, CoreOverhaul.quickMedicine(id) ? (inHbIdx >= 0 ? '右键栏位或 Shift+'+quickKey+' 服用' : '拖进快捷栏可快服') : '',
    ].filter(Boolean).join(' · ') : '';
    const isGeode = Boolean(def.isGeode || Object.prototype.hasOwnProperty.call(GEODE_LOOT_TABLES, id));
    const isCarcass = Boolean(def.isCarcass || String(id).startsWith('carcass_'));
    const isTrappedCage = id === 'trapped_cage';
    const isBossSummon = /^boss_summon_/.test(id) && Object.prototype.hasOwnProperty.call(BossPatterns.BOSS_SUMMON_MAP || {}, id);
    const bionicDef = def.cat === 'bionic' ? Object.values(Anatomy.BIONIC_DEFS || {}).find(d => d.itemId === id || d.id === id) : null;
    const modDef = def.cat === 'mod' ? Object.values(ScavengeMod.WEAPON_MOD_DEFS || {}).find(d => d.itemId === id || d.id === id) : null;
    const isUsable = typeof g.isItemUsable === 'function'
      ? g.isItemUsable(id)
      : Boolean(def.hunger || def.hp || def.qi || def.sanity || def.cult || def.cureBleed || def.cureInfect || def.cat === 'boss');

    dock.innerHTML = `
      <div class="v6-dock-emblem avail">${u ? `<img src="${u}" alt="" draggable="false" />` : `<span>${esc(ui, safeGlyph(def.name))}</span>`}</div>
      <div class="v6-dock-main">
        <div class="v6-dock-title-row">
          <b>${esc(ui, def.name)}</b>
          ${isCurr
            ? `<span class="v6-dock-era-tag">宗门通宝 ×${totalQty.toLocaleString()}（无负重）</span>`
            : `<span class="v6-unlock-pill ${pQty > 0 ? 'ok' : ''}">随身袋 ×${pQty}</span>
               <span class="v6-unlock-pill ${sQty > 0 ? 'ok' : ''}">宗门仓 ×${sQty}</span>`}
          ${purposeMeta ? `<span class="v6-dock-era-tag" style="color:${purposeMeta.color};border-color:${purposeMeta.color}">${esc(ui, purposeMeta.label)}</span>` : ''}
          ${freshPct !== null ? `<span class="v6-dock-era-tag" style="color:${freshPct >= 60 ? '#4ade80' : '#fbbf24'}">鲜度 ${freshPct}%</span>` : ''}
        </div>
        <div class="v6-dock-desc">${esc(ui, dishHint || medicineHint || descText)}</div>
        ${usageTags.length ? `<div class="v6-dock-unlock-strip">${usageTags.map(t => `<span class="v6-unlock-pill">${esc(ui, t)}</span>`).join('')}</div>` : ''}
      </div>
      <div class="v6-dock-action">
        <div style="display:flex;flex-wrap:wrap;justify-content:flex-end;gap:5px;" id="vcDockBtnHost"></div>
      </div>
    `;

    const btnHost = dock.querySelector('#vcDockBtnHost');
    const addBtn = (label, cls, fn, disabled = false) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = `${cls} btn-sm`;
      b.textContent = label;
      b.disabled = disabled;
      b.addEventListener('click', fn);
      btnHost.appendChild(b);
      return b;
    };

    if (!isCurr && totalQty > 0) {
      addBtn(inHbIdx >= 0 ? `快捷栏 [${inHbIdx === 9 ? '0' : inHbIdx + 1}]` : '装入快捷栏 1-0', 'btn-secondary', () => {
        if (inHbIdx >= 0) { g.selectHotbar?.(inHbIdx); ui.renderHotbar?.(); ui.closeModal?.(); }
        else equipItemToHotbar('item', id);
      });
    }

    const mix = cultivationUse(id);
    if (mix && g.player.realm < 7) addBtn('调制' + mix.name, 'btn-secondary', () => {
      ui._infusionCrop = id;
      ui.openModal('tech', 'dao', { bypassLock: true });
    });

    // 专属使用/交互动作（完整保留原 _renderInventoryBody 所有特殊道具机制！）
    if (isDish && totalQty > 0) {
      const action = offsite ? '请先装袋' : dish.blocked ? dish.status :
        dish.rescueReady ? '立即急救' : dish.rescueWait ? '仅进食' : '享用仙膳';
      const eatBtn = addBtn(action, 'btn-primary btn-gold', () => {
        g.useConsumable(id);
        ui.renderModal?.();
      }, !!(offsite || dish.blocked));
      eatBtn.title = [descText,dishHint].join('\n');
    } else if (medicine && totalQty > 0) {
      const med = addBtn(offsite ? '请先装袋' : medicine.status,'btn-primary btn-gold',()=>{
        g.useConsumable(id);
        ui.renderModal?.();
      },!!(offsite || medicine.blocked));
      med.title = [descText,medicineHint].join('\n');
    } else if (isGeode && totalQty > 0) {
      addBtn('砸开晶簇', 'btn-primary btn-gold', () => {
        dispatchOrRun(
          g,
          'artisan:crack_geode',
          { geodeId: id },
          () => ArtisanMachines.crackGeode(g, id),
          (res) => {
            if (res?.ok) {
              const ln = ITEMS[res.itemId]?.name || res.itemId;
              g.audio?.play?.(res.isRare ? 'gong' : 'coin');
              g.toast?.(`砸开【${def.name}】，获得【${ln}】×${res.count}！`, 'good');
              CoreOverhaul.reconcilePocketAndStorage(g);
              ui.updateHud?.();
            } else g.toast?.('当前无法砸开该晶簇', 'warn');
            ui.renderModal?.();
          }
        );
      });
    } else if (isCarcass && totalQty > 0) {
      const hasTbl = Ranching.hasCompletedButcherTable ? Ranching.hasCompletedButcherTable(g) : false;
      addBtn(hasTbl ? '屠宰台分解' : '需建屠宰台', 'btn-primary', () => {
        dispatchOrRun(
          g,
          'ranching:butcher',
          { carcassId: id },
          () => Ranching.butcherCarcass(g, id),
          (res) => {
            if (res?.ok) { g.audio?.play?.('craft'); CoreOverhaul.reconcilePocketAndStorage(g); ui.updateHud?.(); }
            else g.toast?.('请先在营地建造【屠宰台】', 'warn');
            ui.renderModal?.();
          }
        );
      }, !hasTbl);
    } else if (isTrappedCage && totalQty > 0) {
      addBtn('开启铁笼', 'btn-primary btn-gold', () => {
        if (typeof CoreRegistry.triggerRegisteredItemUse === 'function') {
          CoreRegistry.triggerRegisteredItemUse(g, id);
        } else {
          g.useConsumable?.(id);
        }
        CoreOverhaul.reconcilePocketAndStorage(g);
        ui.renderModal?.();
      });
    } else if (isBossSummon && totalQty > 0) {
      addBtn('召唤首领', 'btn-danger', () => {
        if (g.useConsumable?.(id)) { ui.updateHud?.(); ui.closeModal?.(); } else ui.renderModal?.();
      });
    } else if (bionicDef && totalQty > 0) {
      addBtn('植入义体', 'btn-primary btn-gold', () => {
        Anatomy.installBionic?.(g, bionicDef.id);
        CoreOverhaul.reconcilePocketAndStorage(g);
        ui.renderModal?.();
      });
    } else if (modDef && totalQty > 0) {
      addBtn('装配神兵', 'btn-primary btn-gold', () => {
        ScavengeMod.installWeaponMod?.(g, g.player?.weapon, modDef.id);
        CoreOverhaul.reconcilePocketAndStorage(g);
        ui.renderModal?.();
      });
    } else if (isUsable && totalQty > 0) {
      addBtn(def.cat === 'boss' ? '祭出召唤' : '服用 / 使用', def.cat === 'boss' ? 'btn-danger' : 'btn-primary btn-gold', () => {
        g.useConsumable?.(id);
        CoreOverhaul.reconcilePocketAndStorage(g);
        if (def.cat === 'boss' || id === 'sky_lantern') ui.closeModal?.();
        else ui.renderModal?.();
      });
    }

    if (isPerishable && totalQty > 0) {
      addBtn('沤肥(+2)', 'btn-secondary', () => {
        dispatchOrRun(
          g,
          'fusion:compost',
          { itemId: id, qty: 1 },
          () => SandboxFusion.compostPerishableItem(g, id, 1),
          () => { CoreOverhaul.reconcilePocketAndStorage(g); ui.renderModal?.(); }
        );
      });
    }

    // 随身储物袋 <-> 宗门箱柜总仓 双向调拨按钮
    if (!isCurr) {
      const store=sel.source!=='warehouse' && pQty>0 || !sQty;
      const limit=store?pQty:sQty;
      if (limit>0) {
        const ctrl=document.createElement('div');
        ctrl.className='ls-qty';
        const n=document.createElement('input');
        n.type='number';n.min=1;n.max=limit;n.step=1;
        n.value=store?limit:Math.min(limit,10);
        n.setAttribute('aria-label','调拨数量');
        const bound=()=>Math.max(1,Math.min(limit,Math.floor(n.valueAsNumber || 1)));
        n.onchange=()=>{n.value=bound();};
        const option=(text,fn)=>{
          const el=document.createElement('button');
          el.type='button';el.textContent=text;el.onclick=fn;ctrl.append(el);
          return el;
        };
        option('−',()=>{n.value=Math.max(1,bound()-1);});
        ctrl.append(n);
        option('+',()=>{n.value=Math.min(limit,bound()+1);});
        option('半',()=>{n.value=Math.max(1,Math.floor(limit/2));});
        option('全',()=>{n.value=limit;});
        if (sel.source==='pouch' && pQty>0 && g.activeLayer==='surface') option('举起',()=>Hands.raise(g,id));
        const move=option(store?'归仓':'装袋',()=>transferBetweenPocketAndWarehouse(id,store?'to_warehouse':'to_pocket',bound()));
        move.disabled=store?!acceptDeposit:!nearStorage.ok;
        if(move.disabled)move.title='请到仓库旁调拨';
        btnHost.prepend(ctrl);
      }
    }
  };

  function renderWarehouseMedallions() {
    whStage.innerHTML = '';
    const q = (ui.warehouseSearch || '').trim().toLowerCase();
    const filtered = storedItems.filter(it => {
      if (ui._vcVaultFilter !== 'all' && it.group !== ui._vcVaultFilter) return false;
      if (q) {
        const hay = `${it.def.name || ''} ${it.def.desc || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (filtered.length === 0) {
      whStage.innerHTML = '<div class="v6-empty-hint">当前筛选下宗门总仓暂无库存 · 可点上方「一键归入宗门仓」或派门人采集搬运</div>';
      return;
    }

    for (const it of filtered) {
      const u = pxUrl(g, it.id);
      const isSel = ui._vcInvSelected?.id === it.id && ui._vcInvSelected?.source === 'warehouse';
      const node = document.createElement('div');
      node.className = `v6-vault-orb ${it.isCurrency ? 'done' : 'ready'} ${isSel ? 'selected' : ''}`;
      node.draggable = !it.isCurrency;
      keyboardItem(node,it.def.name+'，仓内 '+it.qty);
      node.title = `${it.def.name}（宗门仓存 ×${it.qty}）${it.isCurrency ? '' : '\n双击或拖拽至左侧装入随身储物袋'}`;
      node.innerHTML = `
        <div class="v6-star-medallion" style="width:50px;height:50px;">
          <div class="v6-star-ring"></div>
          ${u ? `<img class="v6-star-icon" style="width:28px;height:28px;" src="${u}" alt="" draggable="false" />` : `<span class="v6-star-glyph">${esc(ui, safeGlyph(it.def.name))}</span>`}
          <span class="v6-star-cost-badge">${it.qty >= 1000 ? `${(it.qty / 1000).toFixed(1)}k` : `×${it.qty}`}</span>
        </div>
        <div class="v6-star-label">${esc(ui, it.def.name)}</div>
      `;
      if (!it.isCurrency) {
        node.addEventListener('dragstart', (ev) => {
          ev.dataTransfer.effectAllowed = 'move';
          ev.dataTransfer.setData(WH_DRAG_MIME, it.id);
        });
        node.addEventListener('dblclick', () => {
          transferBetweenPocketAndWarehouse(it.id, 'to_pocket', Math.min(it.qty, 10));
        });
      }
      node.addEventListener('click', () => {
        inspect(node,{ source:'warehouse', type:'item', id:it.id });
      });
      whStage.appendChild(node);
    }
  }

  renderWarehouseMedallions();
  renderDock();
  bodyEl.appendChild(shell);
}

// =========================================================================
// 2. [M] 青云灵市星盘阁 (renderGraphicalMarketPavilion)
// =========================================================================
export function renderGraphicalMarketPavilion(ui, bodyEl, tab = 'buy') {
  if (!bodyEl) return;
  const g = ui?.game;
  if (!g) {
    bodyEl.innerHTML = '<div class="v6-empty-hint">青云灵市尚未开启</div>';
    return;
  }

  const mode = tab === 'sell' ? 'sell' : 'buy';
  const credits = getCredits(g);
  const curSeasonObj = SEASONS[Math.max(0, Math.min(SEASONS.length - 1, Math.floor(Number(g.seasonIdx) || 0)))] || SEASONS[0];
  const curSeasonId = curSeasonObj?.id || 'spring';
  const curSeasonName = curSeasonObj?.name || '春·清明';

  const getSeedSeasons = (id) => {
    const d = ITEMS[id];
    if (!d || d.cat !== 'seed' || !d.crop || !CROPS[d.crop]) return null;
    return Array.isArray(d.seasons) && d.seasons.length ? d.seasons : (CROPS[d.crop]?.seasons || []);
  };
  const isSeedInSeason = (ss) => !ss || ss.length === 0 || ss.length >= 4 || ss.includes(curSeasonId);
  const seasonLabel = (ss) => (!ss || ss.length === 0 || ss.length >= 4) ? '全季适种' : ss.map(s => SEASON_CN[s] || s).join('/');

  // 计算灵市整体价格指数与重商国策加成
  const multEntries = Object.values(g.marketMults || {});
  const avgIndex = multEntries.length > 0
    ? Math.round((multEntries.reduce((a, b) => a + Number(b || 1), 0) / multEntries.length) * 100)
    : 100;
  const hasMercantile = Boolean(g.hasPolicy?.('mercantile') || (g.activePolicies || []).includes('mercantile'));

  const getTrendMeta = (id) => {
    const baseP = Math.max(1, Number(ITEMS[id]?.price) || 1);
    const ratio = g.marketPrices?.[id] != null
      ? Number(g.marketPrices[id]) / baseP
      : Number(g.marketMults?.[id] ?? 1);
    if (ratio >= 1.10) return { cls: 'up', tag: '涨', label: `行情看涨 (${Math.round(ratio * 100)}%)`, ratio };
    if (ratio <= 0.90) return { cls: 'deal', tag: '惠', label: `特惠低价 (${Math.round(ratio * 100)}%)`, ratio };
    return { cls: 'flat', tag: '平', label: `行情平稳 (${Math.round(ratio * 100)}%)`, ratio };
  };

  const shell = document.createElement('div');
  shell.className = 'v6-constellation-shell';

  // 1) 顶部星盘行情与国策总览条
  const credIcon = pxUrl(g, 'credits');
  const topBar = document.createElement('div');
  topBar.className = 'v6-astrolabe-topbar';
  topBar.innerHTML = `
    <div class="v6-astro-era-pill">
      <span class="v6-astro-orb"></span>
      <span class="v6-sci-wallet" style="border-color:rgba(250,204,21,0.55);color:#fef08a;">
        ${credIcon ? `<img src="${credIcon}" alt="" draggable="false" />` : ''}
        <span>灵币 <b class="mono">${credits.toLocaleString()}</b></span>
      </span>
      <span class="v6-astro-progress">物价脉搏 ${avgIndex}% · ${esc(ui, curSeasonName)}</span>
      ${hasMercantile ? '<span class="v6-unlock-pill ok">重商国策生效 · 收购溢价</span>' : ''}
    </div>
    <div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;">
      <button type="button" class="btn-sm ${mode === 'buy' ? 'btn-primary btn-gold' : 'btn-secondary'}" id="vcMktModeBuy">采购珍材</button>
      <button type="button" class="btn-sm ${mode === 'sell' ? 'btn-primary btn-gold' : 'btn-secondary'}" id="vcMktModeSell">出售宗门物产</button>
      ${mode === 'buy' ? `<button type="button" class="btn-secondary btn-sm" id="vcMktSeedSeasonBtn">${ui.marketShowAllSeasonSeeds ? '全季灵种' : '仅当季灵种'}</button>` : ''}
    </div>
  `;
  topBar.querySelector('#vcMktModeBuy')?.addEventListener('click', () => { ui.currentTab = 'buy'; ui.renderModal?.(); });
  topBar.querySelector('#vcMktModeSell')?.addEventListener('click', () => { ui.currentTab = 'sell'; ui.renderModal?.(); });
  topBar.querySelector('#vcMktSeedSeasonBtn')?.addEventListener('click', () => {
    ui.marketShowAllSeasonSeeds = !ui.marketShowAllSeasonSeeds;
    g.audio?.play?.('click');
    ui.renderModal?.();
  });
  shell.appendChild(topBar);

  // 2) 今日青云农产合约 & 商行高价悬赏折叠星匣（完整保留签约、结清、出货箱与商行悬赏交付）
  const econState = FarmEconomy.ensureEconomyState?.(g);
  let farmOffers = [];
  try { farmOffers = FarmEconomy.generateDailyOffers?.(g, g.day || 1) || []; } catch (_) { farmOffers = []; }
  if ((!Array.isArray(farmOffers) || !farmOffers.length) && Array.isArray(econState?.offers)) farmOffers = econState.offers;
  const commissions = typeof Strategy.getDailyCommissions === 'function' ? (Strategy.getDailyCommissions(g) || []) : [];

  if (farmOffers.length > 0 || commissions.length > 0) {
    const readyComms = commissions.filter(c => c && !c.completed && !c.done && Math.floor(g.inv?.[c.itemId] || 0) >= Math.max(1, Number(c.qty ?? c.amount) || 1)).length;
    const binLen = Array.isArray(econState?.shippingBin) ? econState.shippingBin.length : 0;
    const drawer = document.createElement('div');
    drawer.className = 'vc-contracts-drawer';
    const dHead = document.createElement('button');
    dHead.type = 'button';
    dHead.className = 'vc-contracts-head';
    dHead.innerHTML = `
      <span>◆ 今日青云农产契约 <b>${farmOffers.length}</b> 份 · 商行溢价悬赏 <b>${commissions.length}</b> 笔${readyComms > 0 ? ` <b style="color:#4ade80;">(${readyComms} 笔可领赏)</b>` : ''}</span>
      <span>${ui.marketExtrasOpen ? '收起星匣' : '展开契约与出货箱'}</span>
    `;
    dHead.addEventListener('click', () => {
      ui.marketExtrasOpen = !ui.marketExtrasOpen;
      g.audio?.play?.('click');
      ui.renderModal?.();
    });
    drawer.appendChild(dHead);

    if (ui.marketExtrasOpen) {
      const dBody = document.createElement('div');
      dBody.className = 'vc-contracts-body';

      for (const offer of farmOffers) {
        const quote = FarmEconomy.quoteContractProfit?.(g, offer.id) || { ...offer, eligibleStock: 0 };
        const u = pxUrl(g, offer.itemId);
        const card = document.createElement('div');
        card.className = 'vc-contract-orb-card';
        card.innerHTML = `
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
            <b style="color:#fef08a;display:inline-flex;align-items:center;gap:5px;">${u ? `<img src="${u}" alt="" />` : ''}${esc(ui, offer.title)} ×${offer.quantity}</b>
            <span class="v6-dock-era-tag">赏 ${offer.payout} 币</span>
          </div>
          <div>合规自产库存：<b>${quote.eligibleStock || 0}/${offer.quantity}</b> · 净利 +${offer.netProfit || 0}</div>
        `;
        const b = document.createElement('button');
        b.type = 'button';
        if (offer.status === 'open' && !econState?.acceptedId) {
          b.className = 'btn-primary btn-sm';
          b.textContent = `签约承接【${offer.title}】`;
          b.addEventListener('click', () => {
            const result = CoreRegistry.dispatchNetCommand(g, 'economy:accept_contract', { offerId: offer.id }, {
              onAck(reply) {
                g.toast?.(reply.ok ? '契约已承接' : '契约已变更，请重新选择', reply.ok ? 'good' : 'warn');
                if (!reply.ok && ui.currentModal === 'market') ui.renderModal?.();
              },
            });
            if (result.pending) return;
            if (result.ok && !result.pending) { g.audio?.play?.('coin'); g.toast?.(`已承接契约【${offer.title}】`, 'good'); }
            ui.renderModal?.();
          });
        } else if (offer.status === 'accepted') {
          const ok = (quote.eligibleStock || 0) >= offer.quantity;
          b.className = ok ? 'btn-primary btn-gold btn-sm' : 'btn-secondary btn-sm';
          b.disabled = !ok;
          b.textContent = ok ? `交付结清 (+${offer.payout}币)` : `自产不足 (${quote.eligibleStock || 0}/${offer.quantity})`;
          b.addEventListener('click', () => {
            const res = CoreRegistry.dispatchNetCommand(g, 'economy:settle_contract', { offerId: offer.id }, {
              onAck(reply) {
                g.toast?.(reply.ok ? '契约结清，入账 +' + reply.credits + ' 灵币' : '交付失败，已退还材料', reply.ok ? 'good' : 'warn');
                if (!reply.ok && ui.currentModal === 'market') ui.renderModal?.();
              },
            });
            if (res.pending) return;
            if (res?.ok) { g.audio?.play?.('gong'); g.toast?.(`契约结清，入账 +${res.credits} 灵币！`, 'good'); }
            ui.renderModal?.();
          });
        } else {
          b.className = 'btn-secondary btn-sm';
          b.disabled = true;
          b.textContent = offer.status === 'settled' ? '今日已结清' : '不可承接';
        }
        card.appendChild(b);
        dBody.appendChild(card);
      }

      for (const c of commissions) {
        if (!c?.itemId || !ITEMS[c.itemId]) continue;
        const need = Math.max(1, Number(c.qty ?? c.amount) || 1);
        const have = Math.floor(Number(g.inv?.[c.itemId]) || 0);
        const done = Boolean(c.completed || c.done);
        const u = pxUrl(g, c.itemId);
        const card = document.createElement('div');
        card.className = 'vc-contract-orb-card';
        const rwd = c.rewardCredits || c.credits || 0;
        card.innerHTML = `
          <div style="display:flex;justify-content:space-between;align-items:center;gap:6px;">
            <b style="color:#67e8f9;display:inline-flex;align-items:center;gap:5px;">${u ? `<img src="${u}" alt="" />` : ''}悬赏：${esc(ui, ITEMS[c.itemId]?.name || c.itemId)} ×${need}</b>
            <span class="v6-dock-era-tag">${done ? '已交付' : `${Math.min(have, need)}/${need}`}</span>
          </div>
          <div>赏格：+${rwd} 灵币${c.rewardScience ? ` · 科研+${c.rewardScience}` : ''}</div>
        `;
        const b = document.createElement('button');
        b.type = 'button';
        b.className = !done && have >= need ? 'btn-primary btn-gold btn-sm' : 'btn-secondary btn-sm';
        b.disabled = done || have < need;
        b.textContent = done ? '已领赏' : have >= need ? '立即交货领赏' : `缺 ${need - have} 件`;
        b.addEventListener('click', () => {
          Strategy.completeCommission?.(g, c.id);
          CoreOverhaul.reconcilePocketAndStorage(g);
          ui.renderModal?.();
        });
        card.appendChild(b);
        dBody.appendChild(card);
      }

      if (typeof g.openShippingBinModal === 'function') {
        const binCard = document.createElement('div');
        binCard.className = 'vc-contract-orb-card';
        binCard.innerHTML = `<div><b style="color:#fde68a;">宗门子夜出货箱 (${binLen} 批待结)</b><div style="margin-top:3px;">放入本宗自产农牧加工品，子夜由青云飞舟统一结算。</div></div>`;
        const bb = document.createElement('button');
        bb.type = 'button';
        bb.className = 'btn-secondary btn-sm';
        bb.textContent = '打开宗门出货箱';
        bb.addEventListener('click', () => g.openShippingBinModal());
        binCard.appendChild(bb);
        dBody.appendChild(binCard);
      }

      drawer.appendChild(dBody);
    }
    shell.appendChild(drawer);
  }

  // 3) 商品池与渐进解锁过滤
  let commodityIds = [];
  const byStore=!g.coreOverhaul||CoreOverhaul.isPlayerNearStorage(g).ok;
  const tradable=id=>Math.floor((byStore?g.inv?.[id]:g.coreOverhaul.pocket?.[id])||0);
  shell.classList.add('market-hall');
  if(mode==='sell'){
    const strip=document.createElement('div');
    strip.className='market-bids';
    const name=document.createElement('b');
    name.textContent='当季加价四成';
    name.title='只限下列货品和件数，每三天更换一次。每座通商城或好感达七十的城邦多收两份。';
    strip.appendChild(name);
    for(const id of seasonOrders(g)){
      const q=Strategy.quoteSale(g,id),offer=document.createElement('button');
      if(!q)continue;
      offer.type='button';offer.dataset.order=id;
      const held=tradable(id);
      const tip=held?'查看本季报价':'在山海物产图鉴查看原料与产出';
      offer.title=ITEMS[id].name+' · '+tip+' · 第'+q.nextDay+'天换季';
      offer.innerHTML=`<img alt="" src="${pxUrl(g,id)||''}"><span>${esc(ui,ITEMS[id].name)}</span><b>${q.left?'余'+q.left:'已满'}</b>`;
      offer.addEventListener('click',()=>{
        if(held){
          ui.marketSellFilter='all';ui.marketSelectedId=id;ui.renderModal?.();
          bodyEl.querySelector('.market-hall .v6-vault-orb.selected')?.scrollIntoView?.({block:'nearest'});
        }else{
          ui._catalogVolume=Object.hasOwn(PASTORAL_ITEMS,id)?'pastoral':'supplies';
          ui.pastoralCodexSelected=id;ui.pastoralCodexGroup='all';ui.pastoralCodexOwnedOnly=false;
          ui.openModal?.('codex','pastoral',{bypassLock:true});
        }
      });
      strip.appendChild(offer);
    }
    const trade=document.createElement('span');
    trade.textContent='商路 '+tradePartners(g)+' · '+(byStore?'仓边':'随身');
    strip.appendChild(trade);
    shell.appendChild(strip);
  }
  if (mode === 'sell') {
    commodityIds = Object.entries(ITEMS)
      .filter(([id, def]) => def.price > 0 && !def.noSell && def.cat !== 'currency' && tradable(id)>=1)
      .map(([id]) => id);
  } else {
    const allBuyIds=Strategy.MARKET_BUYABLE_ITEMS;
    const fullAccess = Boolean(g.tutorialDone || g._devGodMode || g.sandbox || g.gameMode === 'sandbox');
    commodityIds = allBuyIds.filter(id => {
      const def = ITEMS[id];
      if (!def) return false;
      if (!fullAccess && def.minUnlock && !g.isUnlocked?.(def.minUnlock)) return false;
      const ss = getSeedSeasons(id);
      if (Array.isArray(ss) && !ui.marketShowAllSeasonSeeds && !isSeedInSeason(ss)) return false;
      return true;
    });
  }

  const filterProp = mode === 'sell' ? 'marketSellFilter' : 'marketBuyFilter';
  if (!ui[filterProp]) ui[filterProp] = 'all';

  // 分类胶囊条
  const catBar = document.createElement('div');
  catBar.className = 'vc-filter-pill-bar';
  const catPills = document.createElement('div');
  catPills.className = 'vc-filter-pills';
  const mkCatPill = (cid, lbl, cnt) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = `vc-filter-pill ${ui[filterProp] === cid ? 'active' : ''}`;
    b.textContent = `${lbl} (${cnt})`;
    b.addEventListener('click', () => { ui[filterProp] = cid; ui.renderModal?.(); });
    catPills.appendChild(b);
  };
  mkCatPill('all', '全部商品', commodityIds.length);
  for (const cid of ITEM_CATEGORY_ORDER) {
    const cnt = commodityIds.filter(id => getItemCategory(id) === cid).length;
    if (cnt > 0) mkCatPill(cid, ITEM_CATEGORY_META[cid]?.label || cid, cnt);
  }
  catBar.appendChild(catPills);
  shell.appendChild(catBar);

  const filteredIds = commodityIds.filter(id => ui[filterProp] === 'all' || getItemCategory(id) === ui[filterProp]);
  if (!ui.marketSelectedId || !filteredIds.includes(ui.marketSelectedId)) {
    ui.marketSelectedId = filteredIds[0] || null;
  }

  const doTrade = (id, amt, expected) => {
    const reqAmt = Math.max(1, Math.floor(Number(amt) || 1));
    const result=CoreRegistry.dispatchNetCommand(g,'market:trade',{id,qty:reqAmt,mode,expected});
    if(!result?.ok){
      if(result?.reason==='quote_changed'||result?.reason==='too_far')ui.renderModal?.();
      return;
    }
    CoreOverhaul.reconcilePocketAndStorage(g);
    g.syncBackpack?.();
    ui.marketSelectedId = id;
    evaluateTutorial(g);
    const st = bodyEl.scrollTop;
    ui.renderModal?.();
    bodyEl.scrollTop = st;
  };

  // 4) 深空星盘商品圆徽画廊舞台 (.v6-medallion-vault-stage)
  const stage = document.createElement('div');
  stage.className = 'v6-medallion-vault-stage';
  const dock = document.createElement('div');
  dock.className = 'v6-tech-inspector-dock';

  const renderDock = (id) => {
    const def = id ? ITEMS[id] : null;
    if (!def) {
      dock.innerHTML = `<div class="v6-empty-hint">${mode === 'sell' ? '当前行囊与仓库暂无可出售商品' : '当前分类暂无可采购珍材'}</div>`;
      return;
    }
    const u = pxUrl(g, id);
    const owned = tradable(id);
    const price = Math.max(1, mode === 'sell' ? getSellPrice(g, id) : getBuyPrice(g, id));
    const trend = getTrendMeta(id);
    const ss = getSeedSeasons(id);
    const crop = Array.isArray(ss) ? CROPS[def.crop] : null;
    const space=Strategy.marketCapacity(g,id);
    const maxBuy = Math.min(999,space.max,Math.floor(getCredits(g)/price));
    const maxQty = mode === 'sell' ? owned : maxBuy;
    const quote=mode==='sell'?Strategy.quoteSale(g,id,owned):null;
    const deal=quote?.cap ? `<div class="market-supply"><progress max="${quote.cap}" value="${quote.left}" aria-label="本季剩余收购量"></progress><b>${quote.premium?'加价':'原价'}余 ${quote.left}/${quote.cap}</b><span>${quote.raw?'超量分档降价':'满额恢复市价'} · 第${quote.nextDay}日刷新</span></div>` : '';
    const batch=quote&&quote.qtyAtPrice<owned&&quote.qtyAtPrice>1?quote.qtyAtPrice:0;

    const cropHint = crop
      ? `适种：${seasonLabel(ss)} · 成熟约 ${Math.round(crop.growTime || 40)}s · 产 ${crop.yieldMin}~${crop.yieldMax} 份${ITEMS[crop.yieldItem]?.name || ''}${crop.regrowTime ? '（可复收）' : ''}`
      : '';

    dock.innerHTML = `
      <div class="v6-dock-emblem avail">${u ? `<img src="${u}" alt="" draggable="false" />` : `<span>${esc(ui, safeGlyph(def.name))}</span>`}</div>
      <div class="v6-dock-main">
        <div class="v6-dock-title-row">
          <b>${esc(ui, def.name)}</b>
          <span class="v6-dock-era-tag">${mode === 'sell' ? '当前首件' : '采购单价'} ${price} 灵币</span>
          <span class="v6-unlock-pill ${trend.cls === 'deal' || (mode === 'sell' && trend.cls === 'up') ? 'ok' : ''}">${esc(ui, trend.label)}</span>
          <span class="v6-unlock-pill">${byStore?'可取':'随身'} ×${owned}</span>
        </div>
        ${deal || `<div class="v6-dock-desc">${esc(ui, def.desc || '九州灵市流通珍材。')}${cropHint ? ` · ${esc(ui, cropHint)}` : ''}</div>`}
      </div>
      <div class="v6-dock-action">
        <div class="v6-dock-cost ${maxQty > 0 ? 'ok' : 'lack'}">
          ${mode === 'sell' ? `全售 ${owned} 件 · 实收 +${quote?.earned || 0} 币` : maxBuy > 0 ? `可购 ${maxBuy} · 入仓 ${Math.min(maxBuy,space.stored)} · 随身 ${Math.max(0,maxBuy-space.stored)}` : !space.max ? (byStore?'仓满且行囊已满':'随身袋已满，请靠近仓库') : '灵币不足'}
        </div>
        <div style="display:flex;flex-wrap:wrap;gap:5px;">
          <button type="button" class="btn-primary btn-gold btn-sm" id="vcTrade1" ${maxQty < 1 ? 'disabled' : ''}>${mode === 'sell' ? '出售' : '采购'} ×1</button>
          <button type="button" class="btn-secondary btn-sm" id="vcTrade5" ${maxQty < 5 ? 'disabled' : ''}>×5</button>
          <button type="button" class="btn-secondary btn-sm" id="vcTrade20" ${maxQty < 20 ? 'disabled' : ''}>×20</button>
          ${batch && batch!==5 && batch!==20 ? '<button type="button" class="btn-secondary btn-sm" id="vcTradeBand">本档 '+batch+'</button>':''}
          <button type="button" class="btn-secondary btn-sm" id="vcTradeMax" ${maxQty < 1 ? 'disabled' : ''}>最大(${maxQty})</button>
        </div>
      </div>
    `;
    for(const [key,qty] of [['1',1],['5',5],['20',20],['Band',batch],['Max',maxQty]]){
      const btn=dock.querySelector('#vcTrade'+key);
      if(!btn||btn.disabled||qty<1)continue;
      const expected=mode==='sell'?Strategy.quoteSale(g,id,qty)?.earned:undefined;
      const receipt=mode==='sell'?'实收 +'+expected+' 币':'耗费 '+qty*price+' 币';
      btn.title=qty+' 件 · '+receipt;
      btn.setAttribute('aria-label',btn.textContent+' · '+receipt);
      btn.addEventListener('click',()=>doTrade(id,qty,expected));
    }
  };

  if (filteredIds.length === 0) {
    stage.innerHTML = `<div class="v6-empty-hint">${mode === 'sell' ? '暂无可出售物产，收获灵农作物、炼丹或狩猎后再来灵市交易' : '当前筛选下暂无灵市商品'}</div>`;
  } else {
    const orbMap = new Map();
    for (const id of filteredIds) {
      const def = ITEMS[id];
      if (!def) continue;
      const u = pxUrl(g, id);
      const owned = tradable(id);
      const price = Math.max(1, mode === 'sell' ? getSellPrice(g, id) : getBuyPrice(g, id));
      const trend = getTrendMeta(id);
      const affordable = mode === 'sell' ? owned >= 1 : credits >= price;
      const node = document.createElement('div');
      node.className = `v6-vault-orb ${affordable ? 'ready' : 'available'} ${ui.marketSelectedId === id ? 'selected' : ''}`;
      node.innerHTML = `
        <div class="v6-star-medallion">
          <span class="vc-trend-badge ${trend.cls}">${trend.tag}</span>
          <div class="v6-star-ring"></div>
          ${u ? `<img class="v6-star-icon" src="${u}" alt="" draggable="false" />` : `<span class="v6-star-glyph">${esc(ui, safeGlyph(def.name))}</span>`}
          <span class="v6-star-cost-badge">${price}币</span>
        </div>
        <div class="v6-star-label">${esc(ui, def.name)}</div>
        <div style="font-size:9.5px;color:#94a3b8;">持 ×${owned}</div>
      `;
      node.tabIndex=0;
      node.setAttribute('role','button');
      node.setAttribute('aria-label',def.name+' · '+price+' 灵币');
      node.setAttribute('aria-pressed',String(id===ui.marketSelectedId));
      node.addEventListener('keydown',e=>{
        if(e.key!=='Enter'&&e.key!==' ')return;
        e.preventDefault();e.stopPropagation();node.click();
      });
      // 浏览物价仅锁定选择。数量和报价留在同一处，划过邻格不会改换成交对象。
      node.addEventListener('click', () => {
        ui.marketSelectedId = id;
        for (const [k, el] of orbMap.entries()){
          el.classList.toggle('selected', k === id);
          el.setAttribute('aria-pressed',String(k===id));
        }
        renderDock(id);
      });
      orbMap.set(id, node);
      stage.appendChild(node);
    }
  }

  renderDock(ui.marketSelectedId);
  shell.append(stage, dock);
  bodyEl.appendChild(shell);
}

// =========================================================================
// 3. [P] 门人 / 山海灵兽 / 监牢劝降星盘名录 (renderGraphicalColonyRoster)
// =========================================================================
export function renderGraphicalColonyRoster(ui, bodyEl, tab = 'disciples') {
  if (!bodyEl) return;
  const g = ui?.game;
  if (!g) {
    bodyEl.innerHTML = '<div class="v6-empty-hint">宗门名录尚未载入</div>';
    return;
  }

  if (tab === 'beasts') {
    _renderColonyBeastsAstrolabe(ui, bodyEl, g);
    return;
  }
  if (tab === 'prisoners') {
    _renderColonyPrisonersAstrolabe(ui, bodyEl, g);
    return;
  }

  // ── tab === 'disciples' (双环立绘星盘画廊 + 四向 Q 版小人检视舱) ──
  // 客机只读名册。独立的心愿页已有主机命令，仍可进入共议。
  const manager = CoreRegistry.hasSimulationAuthority(g);
  const surface = g.worlds?.surface, room = g.multiplayer?.roomCode;
  const hostHint = '名册只读，门人事务请房主办理';
  const active = (g.disciples || []).filter(d => d && d.hp > 0 && !d.dead);
  const disciples = manager ? active : active.map(d => ({
    ...d, appearance:d.appearance && { ...d.appearance }, jobs:{ ...d.jobs }, needs:{ ...d.needs },
  }));
  if (manager) {
    for (let i = 0; i < disciples.length; i++) {
      try { ColonySim.ensureDiscipleProfile?.(disciples[i], i); } catch (_) {}
    }
  } else ui._banishConfirmId = null;
  // 已打开的名册、异步交谈和二次确认都不能沿用换房前的权限或旧人物引用。
  const canManage = d => manager && ui.game === g && CoreRegistry.hasSimulationAuthority(g)
    && g.worlds?.surface === surface && g.multiplayer?.roomCode === room
    && (!d || (d.hp > 0 && !d.dead && g.disciples?.includes(d)));
  const bindManagement = (control, d, run, type = 'click') => {
    if (!control) return;
    if (!canManage(d)) {
      control.disabled = true;
      control.title = hostHint;
    }
    control.addEventListener(type, ev => {
      if (!canManage(d)) {
        ui._banishConfirmId = null;
        control.disabled = true;
        g.toast?.(CoreRegistry.hasSimulationAuthority(g) ? '名册已变，请重新打开' : hostHint,'warn');
        return;
      }
      return run(ev);
    });
  };

  if (!ui._selectedDiscipleId || !disciples.some(d => String(d.id) === String(ui._selectedDiscipleId))) {
    ui._selectedDiscipleId = disciples[0]?.id ?? null;
  }

  const pickUniqueDiscipleName = () => {
    const used = new Set(disciples.map(x => x.name));
    const pool = (Config.DISCIPLE_NAMES || []).filter(n => !used.has(n));
    return pool.length > 0 ? pool[Math.floor(Math.random() * pool.length)] : null;
  };

  const shell = document.createElement('div');
  shell.className = 'v6-constellation-shell';

  const topBar = document.createElement('div');
  topBar.className = 'v6-astrolabe-topbar';
  topBar.innerHTML = `
    <div class="v6-astro-era-pill">
      <span class="v6-astro-orb"></span>
      <span>${manager ? `宗门现役门人星谱：<b>${disciples.length}</b> 名在列 · 灵币 <b class="mono">${getCredits(g)}</b>` : hostHint}</span>
    </div>
    <div style="display:flex;flex-wrap:wrap;align-items:center;gap:6px;">
      <button type="button" class="btn-primary btn-gold btn-sm" id="vcRecruitWorkerBtn">招募农工门人 (60币)</button>
      <button type="button" class="btn-secondary btn-sm" id="vcRecruitGuardBtn">招募护山剑修 (90币)</button>
      <button type="button" class="btn-secondary btn-sm" id="vcGoSectLivesBtn">门人心愿</button>
      <button type="button" class="btn-secondary btn-sm" id="vcGoWorkMatrixBtn">分工统筹</button>
      <button type="button" class="btn-secondary btn-sm" id="vcGoScheduleBtn">作息排班</button>
    </div>
  `;
  topBar.querySelector('#vcGoSectLivesBtn')?.addEventListener('click', () => ui.openModal?.('colony', 'lives'));
  bindManagement(topBar.querySelector('#vcRecruitWorkerBtn'), null, () => {
    if (getCredits(g) < 60) { g.toast?.('需要 60 灵石币方可招募门人！', 'warn'); return; }
    g.inv.credits = getCredits(g) - 60;
    const w = g.worlds?.surface;
    const d = createDisciple((w?.spawnX ?? 44) * TILE_SIZE + 32, (w?.spawnY ?? 44) * TILE_SIZE + 32, 'worker', pickUniqueDiscipleName());
    ColonySim.ensureDiscipleProfile?.(d, disciples.length);
    g.disciples.push(d);
    ui._selectedDiscipleId = d.id;
    g.audio?.play?.('gong');
    g.toast?.(`新门人【${d.name}】拜入山门！`, 'good');
    ui.renderModal?.();
  });
  bindManagement(topBar.querySelector('#vcRecruitGuardBtn'), null, () => {
    if (getCredits(g) < 90) { g.toast?.('需要 90 灵石币方可招募护山剑修！', 'warn'); return; }
    g.inv.credits = getCredits(g) - 90;
    const w = g.worlds?.surface;
    const s = createDisciple((w?.spawnX ?? 44) * TILE_SIZE - 32, (w?.spawnY ?? 44) * TILE_SIZE + 32, 'soldier', pickUniqueDiscipleName());
    ColonySim.ensureDiscipleProfile?.(s, disciples.length);
    g.disciples.push(s);
    ui._selectedDiscipleId = s.id;
    g.audio?.play?.('gong');
    g.toast?.(`护山剑修【${s.name}】仗剑入列！`, 'good');
    ui.renderModal?.();
  });
  topBar.querySelector('#vcGoWorkMatrixBtn')?.addEventListener('click', () => ui.openModal?.('colony', 'work'));
  topBar.querySelector('#vcGoScheduleBtn')?.addEventListener('click', () => ui.openModal?.('colony', 'schedule'));
  shell.appendChild(topBar);

  const stage = document.createElement('div');
  stage.className = 'v6-medallion-vault-stage vc-portrait-stage vc-roster-stage';
  const dock = document.createElement('div');
  dock.className = 'v6-tech-inspector-dock vc-disciple-dock';

  const getPortrait = (ent, dir = 'south') => {
    if (typeof CharAppearance.getCharacterPortraitDataUrl === 'function') {
      try {
        const url = CharAppearance.getCharacterPortraitDataUrl(ent, { dir });
        if (url) return url;
      } catch (_) {}
    }
    try { return getPortraitDataUrl(getPortraitKeyForDisciple(ent)) || ''; } catch (_) { return ''; }
  };

  const describeLiveTask = (d) => {
    const raw = String(d.stateText || d.state || '待命');
    if (d.drafted) return '征召列阵';
    if (/修炼|疗伤|急救|静养|待救|伤员|休息|用餐/.test(raw)) return raw;
    if (/研|research/i.test(raw)) return '研学推演';
    if (/搬|运|haul/i.test(raw)) return '搬运归仓';
    if (/农|耕|播|收|farm/i.test(raw)) return '灵田农耕';
    if (/守|战|巡|guard|attack/i.test(raw)) return '护山巡守';
    if (/建|修|build|repair/i.test(raw)) return '营造修缮';
    return raw;
  };

  const renderDiscipleDock = (did) => {
    const d = disciples.find(x => String(x.id) === String(did)) || disciples[0];
    if (!d) {
      dock.innerHTML = '<div class="v6-empty-hint">山门尚无门人，点击上方「招募农工门人」广纳贤才</div>';
      return;
    }

    const moodVal = Math.max(0, Math.min(100, Math.round(Number(d.mood ?? 75))));
    const hpCur = Math.max(1, Math.ceil(Number(d.hp) || 1));
    const hpMax = Math.max(1, Math.ceil(Number(d.maxHp) || 100));
    const aff = Math.max(0, Math.min(100, Math.round(Number(d.affinity) || 0)));
    const elderDef = d.elderTitle ? ELDER_TITLES?.[d.elderTitle] : null;
    const ap = CharAppearance.ensureEntityAppearance?.(d);
    const lin = CharAppearance.LINEAGES?.[ap?.lineageIdx ?? 0] || CharAppearance.LINEAGES?.[0];
    const storyTxt = (d.childhood || d.adulthood) ? `${d.childhood || '山野散修'} → ${d.adulthood || '宗门执事'}` : (d.bg || '宗门门人');

    const topSkills = (ColonySim.SKILL_DEFS || [])
      .map(sk => ({ id: sk.id, name: sk.name, lv: d.skills?.[sk.id] || 0, p: d.passions?.[sk.id] || 0 }))
      .sort((a, b) => (b.lv + b.p * 3) - (a.lv + a.p * 3))
      .slice(0, 5);

    const rawTraits = Array.isArray(d.traits) && d.traits.length
      ? d.traits
      : (manager && typeof Strategy.ensureDiscipleTraits === 'function' ? Strategy.ensureDiscipleTraits(d) : []);
    const traitNames = rawTraits.map(t => {
      const tid = typeof t === 'string' ? t : (t?.id || t?.name || '');
      return ColonySim.getTraitDisplayName?.(tid) || ColonySim.TRAIT_DEFS?.[tid]?.name || t?.name || tid;
    }).filter(Boolean);

    const colEval = manager ? ColonyZones.evaluateDiscipleThoughts?.(g, d) : null;
    const thoughts = (colEval?.thoughts || []).slice(0, 4);

    const bondKey = typeof Bonds.resolveBondKey === 'function' ? Bonds.resolveBondKey(d.portraitKey || d.name) : null;
    const bondSt = manager && bondKey && typeof Bonds.getBondClimaxStatus === 'function' ? Bonds.getBondClimaxStatus(g, bondKey) : null;

    dock.innerHTML = `
      <div class="vc-chibi-pedestal">
        <div class="vc-chibi-strip" id="vcChibi4DirHost"></div>
        <span style="font-size:9.5px;color:#fde68a;">四向身姿 · ${esc(ui, lin?.name || '九州凡裔')}</span>
      </div>
      <div class="v6-dock-main">
        <div class="v6-dock-title-row">
          <b>${esc(ui, d.name)}</b>
          <span class="v6-dock-era-tag">${d.role === 'soldier' ? '护山剑修' : '百工门人'} · ${esc(ui, describeLiveTask(d))}</span>
          <span class="v6-unlock-pill ${hpCur < hpMax ? 'lack' : 'ok'}">气血 ${hpCur}/${hpMax}</span>
          <span class="v6-unlock-pill ${moodVal < 38 ? 'lack' : 'ok'}">心境 ${moodVal}/100</span>
          <span class="v6-unlock-pill">好感 ${aff}/100</span>
          ${elderDef ? `<span class="v6-dock-era-tag" style="color:#fef08a;border-color:#facc15;">${esc(ui, elderDef.name)}</span>` : ''}
        </div>
        <div class="v6-dock-desc">
          ${d.age ? `${Math.floor(d.age)}岁 · ` : ''}${esc(ui, storyTxt)}
          ${traitNames.length ? ` · 特性：【${esc(ui, traitNames.join(' / '))}】` : ''}
          ${thoughts.length ? ` · 心念：${thoughts.map(t => `${esc(ui, t.label)}(${t.delta >= 0 ? '+' : ''}${t.delta})`).join(' ')}` : ''}
        </div>
        <div class="vc-pill-row">
          ${topSkills.map(s => `<span class="vc-skill-pill ${s.p > 0 ? 'passion' : ''}">${esc(ui, s.name)} ${s.lv}${s.p === 2 ? ' ◆◆' : s.p === 1 ? ' ◆' : ''}</span>`).join('')}
        </div>
        <div class="vc-pill-row" id="vcDiscipleJobsHost"></div>
      </div>
      <div class="v6-dock-action" style="min-width:210px;">
        <div style="display:flex;flex-wrap:wrap;justify-content:flex-end;gap:5px;margin-bottom:5px;">
          <button type="button" class="btn-secondary btn-sm" id="vcRoleSwitchBtn">${d.role === 'soldier' ? '转为百工农工' : '转为护山剑修'}</button>
          <button type="button" class="${d.drafted ? 'btn-danger' : 'btn-primary btn-gold'} btn-sm" id="vcDraftToggleBtn">${d.drafted ? '解除征召' : '征召听令'}</button>
        </div>
        <div style="display:flex;flex-wrap:wrap;justify-content:flex-end;gap:5px;">
          <button type="button" class="btn-secondary btn-sm" id="vcTalkDiscBtn">交谈</button>
          <button type="button" class="btn-secondary btn-sm" id="vcGiftDiscBtn">赠礼</button>
          <button type="button" class="btn-secondary btn-sm" id="vcHealDiscBtn" ${hpCur >= hpMax ? 'disabled' : ''}>疗愈</button>
          <button type="button" class="btn-danger btn-sm" id="vcBanishDiscBtn">${ui._banishConfirmId === d.id ? '确认遣散?' : '遣散'}</button>
        </div>
        <div style="margin-top:5px;display:flex;justify-content:flex-end;gap:5px;" id="vcElderSelectHost"></div>
      </div>
    `;

    // 绘制四向 64×80 Q 版小人迷你画布预览 (南 / 东 / 北 / 西)
    const chibiHost = dock.querySelector('#vcChibi4DirHost');
    if (chibiHost && typeof document !== 'undefined') {
      for (const [dirId, dirLbl] of [['south', '南'], ['east', '东'], ['north', '北'], ['west', '西']]) {
        const cell = document.createElement('div');
        cell.className = 'vc-chibi-cell';
        const cv = document.createElement('canvas');
        cv.width = 64;
        cv.height = 80;
        try {
          const spr = CharAppearance.getCharacterMapSprite?.(d, 0, { dir: dirId });
          if (spr) {
            const ctx = cv.getContext('2d');
            ctx.imageSmoothingEnabled = false;
            ctx.drawImage(spr, 0, 0);
          }
        } catch (_) {}
        const sm = document.createElement('small');
        sm.textContent = dirLbl;
        cell.append(cv, sm);
        chibiHost.appendChild(cell);
      }
    }

    // 6 项职责胶囊开关
    const jobsHost = dock.querySelector('#vcDiscipleJobsHost');
    if (!d.jobs) d.jobs = {};
    for (const [jk, jlbl] of [['build', '修造'], ['farm', '农耕'], ['mine', '采矿'], ['repair', '修缮'], ['research', '科研'], ['guard', '守卫']]) {
      const isOn = (jk === 'repair' || (jk === 'build' && d.role === 'worker')) ? (d.jobs[jk] !== false) : Boolean(d.jobs[jk]);
      const jb = document.createElement('button');
      jb.type = 'button';
      jb.className = `vc-job-pill ${isOn ? 'on' : ''}`;
      jb.textContent = `${isOn ? '◆' : '◇'} ${jlbl}`;
      bindManagement(jb, d, () => {
        d.jobs[jk] = !isOn;
        g.audio?.play?.('click');
        ui.renderModal?.();
      });
      jobsHost.appendChild(jb);
    }

    // 角色职责切换
    bindManagement(dock.querySelector('#vcRoleSwitchBtn'), d, () => {
      d.role = d.role === 'soldier' ? 'worker' : 'soldier';
      if (d.role === 'soldier') d.jobs.guard = true;
      else d.jobs.build = true;
      g.audio?.play?.('click');
      g.toast?.(`【${d.name}】已调整为${d.role === 'soldier' ? '护山剑修' : '百工门人'}`, 'good');
      ui.renderModal?.();
    });

    // 征召切换
    bindManagement(dock.querySelector('#vcDraftToggleBtn'), d, () => {
      const next = !d.drafted;
      ColonyZones.setDiscipleDrafted?.(d, next);
      g.audio?.play?.('click');
      if (next) g.toast?.(`已征召【${d.name}】，关闭名录后可右键指挥走位迎敌`, 'good');
      ui.renderModal?.();
    });

    // 交谈与羁绊秘话
    bindManagement(dock.querySelector('#vcTalkDiscBtn'), d, async (ev) => {
      const btn = ev.currentTarget;
      if (btn) { btn.disabled = true; btn.textContent = '问心中...'; }
      let replyText = '';
      let moodBoost = 0;
      let fromOracle = false;
      try {
        if (typeof g.oracle?.talkToDisciple === 'function') {
          const res = await g.oracle.talkToDisciple(g, d);
          if (typeof res === 'string') replyText = res;
          else if (res) {
            replyText = res.text || res.reply || res.content || '';
            moodBoost = res.moodBoost || 0;
            fromOracle = Boolean(res.fromLLM);
          }
        }
      } catch (_) {}
      if (!canManage(d)) return;
      if (!replyText) replyText = `「掌门安好！弟子正专心于${describeLiveTask(d)}，定护山门周全！」`;
      g.addLog?.(`${d.name}：${fromOracle ? '【天道灵识】' : ''}${replyText}`, 'ai');
      const bondData = Strategy.getCompanionBondDialogue?.(g, d) || null;
      ui.closeModal?.();
      const choices = [];
      if (bondData?.present) {
        choices.push({
          label: `羁绊秘话与专属契约 (好感 ${aff})`,
          style: 'gold',
          onClick: () => setTimeout(() => { if (canManage(d)) Strategy.openCompanionBondDialogue?.(g, d); }, 40),
        });
      }
      if (bondKey && (bondSt?.completed || bondSt?.eligible || aff >= 90 || g._devGodMode)) {
        choices.push({
          label: bondSt?.completed ? '重温羁绊终章大典' : '开启羁绊终章誓约',
          style: 'gold',
          onClick: () => { if (canManage(d)) Bonds.openBondClimax?.(g, bondKey, { allowReplay: Boolean(bondSt?.completed) }); },
        });
      }
      choices.push(
        { label: '返回门人星谱', style: 'primary', onClick: () => ui.openModal?.('colony', 'disciples') },
        { label: '告辞', style: 'ghost', onClick: () => {} },
      );
      openNpcDialogue?.(g, {
        portraitKey: getPortraitKeyForDisciple?.(d) || 'disciple_1',
        name: d.name,
        title: `${storyTxt}${moodBoost > 0 ? ` (心境+${moodBoost})` : ''}`,
        sealText: elderDef ? elderDef.name.slice(0, 2) : (d.role === 'soldier' ? '剑修' : '门人'),
        text: replyText,
        disciple: d,
        choices,
      });
    });

    // 赠礼
    bindManagement(dock.querySelector('#vcGiftDiscBtn'), d, () => {
      const giftPool = ['peach_elixir', 'star_tea', 'peach_fruit', 'star_flower', 'quantum_stew', 'spirit_meal', 'pill_qi', 'fish', 'rice'];
      const gid = giftPool.find(id => Math.floor(Number(g.inv?.[id]) || 0) >= 1 && ITEMS[id]);
      if (!gid) { g.toast?.('暂无可赠予的灵果、仙膳或丹药', 'warn'); return; }
      if (typeof Entities.giftDisciple === 'function') Entities.giftDisciple(g, d, gid);
      else {
        g.inv[gid] -= 1;
        d.affinity = Math.min(100, (d.affinity || 0) + 15);
        d.mood = Math.min(100, (d.mood || 70) + 10);
        g.toast?.(`赠予【${d.name}】【${ITEMS[gid].name}】，好感升至 ${d.affinity}！`, 'good');
      }
      CoreOverhaul.reconcilePocketAndStorage(g);
      ui.renderModal?.();
    });

    // 疗愈门人
    bindManagement(dock.querySelector('#vcHealDiscBtn'), d, () => {
      if (d.hp >= (d.maxHp || 100)) return;
      const medId = ['bandage', 'pill_qi', 'spirit_meal'].find(k => Math.floor(Number(g.inv?.[k]) || 0) >= 1);
      if (medId) {
        g.inv[medId] -= 1;
        d.hp = d.maxHp || 100;
        CoreOverhaul.reconcilePocketAndStorage(g);
        g.audio?.play?.('harvest');
        g.toast?.(`消耗 1 份【${ITEMS[medId]?.name || medId}】，【${d.name}】伤势痊愈！`, 'good');
      } else if (getCredits(g) >= 20) {
        g.inv.credits = getCredits(g) - 20;
        d.hp = d.maxHp || 100;
        g.audio?.play?.('coin');
        g.toast?.(`耗费 20 灵币延医施治，【${d.name}】气血恢复圆满！`, 'good');
      } else {
        g.toast?.('缺少绷带/灵丹或 20 灵币诊金', 'warn');
      }
      ui.renderModal?.();
    });

    // 两步安全遣散
    bindManagement(dock.querySelector('#vcBanishDiscBtn'), d, () => {
      if (ui._banishConfirmId !== d.id) {
        ui._banishConfirmId = d.id;
        ui.renderModal?.();
        return;
      }
      ui._banishConfirmId = null;
      const idx = g.disciples.indexOf(d);
      if (idx >= 0) g.disciples.splice(idx, 1);
      g.toast?.(`已赐予盘缠遣散【${d.name}】下山`, 'info');
      ui._selectedDiscipleId = g.disciples.find(x => x && x.hp > 0)?.id ?? null;
      ui.renderModal?.();
    });

    // 长老册封选单
    const elderHost = dock.querySelector('#vcElderSelectHost');
    if (elderHost && ELDER_TITLES) {
      const sel = document.createElement('select');
      sel.className = 'vc-search-input';
      sel.style.width = '156px';
      const o0 = document.createElement('option');
      o0.value = '';
      o0.textContent = d.elderTitle ? '卸任长老职位' : '册封宗门长老...';
      sel.appendChild(o0);
      for (const et of Object.values(ELDER_TITLES)) {
        const holder = disciples.find(x => x.elderTitle === et.id && x.id !== d.id);
        const opt = document.createElement('option');
        opt.value = et.id;
        opt.textContent = `${et.name}${holder ? ` (${holder.name})` : ''}`;
        if (d.elderTitle === et.id) opt.selected = true;
        sel.appendChild(opt);
      }
      bindManagement(sel, d, () => {
        const chosen = sel.value || null;
        if (typeof Entities.appointElder === 'function') Entities.appointElder(g, d, chosen);
        else d.elderTitle = chosen;
        ui.renderModal?.();
      }, 'change');
      elderHost.appendChild(sel);
    }
  };

  if (disciples.length === 0) {
    stage.innerHTML = '<div class="v6-empty-hint">山门初立尚无门人，点击上方按钮即可招募农工与护山剑修</div>';
  } else {
    const outerCirc = 2 * Math.PI * 39;
    const innerCirc = 2 * Math.PI * 35;
    const orbEls = new Map();

    for (const d of disciples) {
      const mood = Math.max(0, Math.min(100, Math.round(Number(d.mood ?? 75))));
      const hpPct = Math.max(0, Math.min(1, (Number(d.hp) || 0) / Math.max(1, Number(d.maxHp) || 100)));
      const moodCol = mood >= 70 ? '#38f9d7' : (mood >= 38 ? '#facc15' : '#ef4444');
      const hpCol = hpPct >= 0.55 ? '#4ade80' : '#f87171';
      const pUrl = getPortrait(d, 'south');
      const elderDef = d.elderTitle ? ELDER_TITLES?.[d.elderTitle] : null;
      const roleTxt = d.drafted ? '征召' : (elderDef ? elderDef.name.slice(0, 2) : (d.role === 'soldier' ? '剑修' : '百工'));

      const selected = String(ui._selectedDiscipleId) === String(d.id);
      const node = document.createElement('button');
      node.type = 'button';
      node.setAttribute('aria-pressed',String(selected));
      node.className = `v6-vault-orb ${d.drafted ? 'done' : 'ready'} ${selected ? 'selected' : ''}`;
      const ward = d.lifeId && g.infirmary?.rows?.find(r=>r.key===d.lifeId);
      const food = d.needs?.hunger ?? d.hunger, rest = d.needs?.rest;
      const task = describeLiveTask(d);
      const urgent = ward?.mode==='field' ? '重伤待救' : ward ? '' : hpPct<.45 ? '负伤' :
        Number.isFinite(food) && food<=20 ? '饥饿' : Number.isFinite(rest) && rest<=20 ? '疲惫' : mood<38 ? '心境低落' : '';
      const duty = ward?.mode==='carry' ? '护送中' : ward?.mode==='rest' ? '静养中' :
        ward ? '等待救治' : task;
      const gauge = (label,value,color,threshold,amount = null) => {
        const v = Number.isFinite(value) ? Math.max(0,Math.min(100,Math.round(value))) : null;
        const ink = v !== null && v <= threshold ? '#fda390' : color;
        return `<span class="vc-roster-meter" style="--tint:${ink}">${label}<i aria-hidden="true"><b style="width:${v??0}%"></b></i><em>${amount??v??'—'}</em></span>`;
      };
      node.title = d.name + ' · ' + duty + ' · 气血 ' + Math.ceil(d.hp) + '/' + Math.ceil(d.maxHp||100) + ' · 心境 ' + mood;
      node.innerHTML = `
        <div class="vc-portrait-medallion">
          <svg class="vc-portrait-rings-svg" viewBox="0 0 86 86">
            <circle cx="43" cy="43" r="39" fill="none" stroke="rgba(148,163,184,0.18)" stroke-width="3"/>
            <circle cx="43" cy="43" r="39" fill="none" stroke="${moodCol}" stroke-width="3" stroke-linecap="round"
                    stroke-dasharray="${outerCirc.toFixed(1)}" stroke-dashoffset="${(outerCirc * (1 - mood / 100)).toFixed(1)}" transform="rotate(-90 43 43)"/>
            <circle cx="43" cy="43" r="35" fill="none" stroke="${hpCol}" stroke-width="2.4" stroke-linecap="round"
                    stroke-dasharray="${innerCirc.toFixed(1)}" stroke-dashoffset="${(innerCirc * (1 - hpPct)).toFixed(1)}" transform="rotate(-90 43 43)"/>
          </svg>
          <div class="vc-portrait-img-wrap">
            ${pUrl ? `<img src="${pUrl}" alt="" draggable="false" />` : `<span class="v6-star-glyph">${esc(ui, safeGlyph(d.name))}</span>`}
          </div>
          <span class="vc-role-tag-badge ${d.drafted ? 'drafted' : ''}">${esc(ui, roleTxt)}</span>
        </div>
        <span class="vc-roster-detail">
          <span class="vc-roster-title"><strong>${esc(ui,d.name)}</strong><small class="${urgent?'alert':''}">${esc(ui,urgent||duty)}</small></span>
          ${gauge('气血',hpPct*100,'#9cdec0',45,Math.ceil(d.hp))}
          ${gauge('饱食',food,'#f3c178',20)}
          ${gauge('休息',rest,'#94c6fb',20)}
        </span>
      `;
      node.addEventListener('click', () => {
        ui._selectedDiscipleId = d.id;
        ui._banishConfirmId = null;
        for (const [k, el] of orbEls.entries()) {
          const active = String(k) === String(d.id);
          el.classList.toggle('selected',active);
          el.setAttribute('aria-pressed',String(active));
        }
        renderDiscipleDock(d.id);
      });
      orbEls.set(d.id, node);
      stage.appendChild(node);
    }
  }

  renderDiscipleDock(ui._selectedDiscipleId);
  shell.append(stage, dock);

  // 渐进式宗门政务折叠抽屉（划区、风水、要职敕令、师承与传统，未解锁绝不渲染！）
  const hasGovExtras = Boolean(
    ui.isUiEntryVisible?.('zones')
    || (g.colony?.zones?.length > 0)
    || g.isUnlocked?.('sect_traditions')
    || g._devGodMode
  );
  if (hasGovExtras) {
    const govDrawer = document.createElement('div');
    govDrawer.className = 'vc-contracts-drawer';
    const gHead = document.createElement('button');
    gHead.type = 'button';
    gHead.className = 'vc-contracts-head';
    gHead.innerHTML = `<span>◆ 宗门划区 · 风水格局 · 要职敕令与同门师承</span><span>${ui._vcColonyGovOpen ? '收起' : '展开宗门内政'}</span>`;
    gHead.addEventListener('click', () => {
      ui._vcColonyGovOpen = !ui._vcColonyGovOpen;
      ui.renderModal?.();
    });
    govDrawer.appendChild(gHead);
    if (ui._vcColonyGovOpen) {
      const gBody = document.createElement('div');
      gBody.style.cssText = 'padding:10px 12px;display:flex;flex-direction:column;gap:8px;border-top:1px solid rgba(148,163,184,0.16);';
      if (ui.isUiEntryVisible?.('zones') || (g.colony?.zones?.length > 0)) {
        const zRow = document.createElement('div');
        zRow.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;gap:6px;';
        zRow.innerHTML = '<span style="font-size:11.5px;color:#fde68a;font-weight:700;">拖拽划区：</span>';
        for (const [zk, lbl] of [['growing', '灵田种植区'], ['stockpile', '物资储存区'], ['home', '门人家园区'], ['harvest_mine', '采伐作业区'], ['clear', '清除划区']]) {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = `btn-sm ${g.activeZoneTool === zk ? 'btn-primary btn-gold' : 'btn-secondary'}`;
          b.textContent = lbl;
          b.addEventListener('click', () => { ui.closeModal?.(); g.setZoneTool?.(zk); });
          zRow.appendChild(b);
        }
        gBody.appendChild(zRow);
      }
      for (const fn of ['_createFengshuiCard', '_createNoblesMandatesCard', '_createKinshipSection', '_createTraditionsSection']) {
        try {
          const secEl = ui[fn]?.();
          if (secEl) gBody.appendChild(secEl);
        } catch (_) {}
      }
      govDrawer.appendChild(gBody);
    }
    shell.appendChild(govDrawer);
  }

  bodyEl.appendChild(shell);
}

function renderTrailGuide(ui, g, shell, bodyEl) {
  const guide = document.createElement('section');
  guide.className = 'wild-guide';
  const populations = Object.keys(RANGES).map(id => {
    const sp = BEAST_SPECIES[id];
    const group = (g.beasts || []).filter(b => wild(b) && b.speciesId === id);
    const pair = group.some(b => b.sex === 'F') && group.some(b => b.sex === 'M');
    const info = trail(g,id,ui._trackedSpecies===id ? ui._trackedBeastId : null);
    const rare = group.some(b=>b.rareCoat) && STRAINS[id];
    return { id, sp, group, pair, info, rare };
  });
  const img = id => {
    const src = pxUrl(g,id);
    return src ? `<img src="${src}" draggable="false" alt="">` : '';
  };
  const selected = ui._selectedWildSpeciesId || ui._trackedSpecies;
  const chosen = populations.find(r => r.id === selected) || populations.find(r => r.info?.need && r.group.length) ||
    populations.find(r=>r.rare) || populations.find(r => r.pair) || populations[0];
  const cards = populations.map(({id,sp,group,pair,rare,info}) =>
    `<button class="wild-card ${!group.length ? 'away' : ''} ${rare?'has-strain':''}" type="button" data-animal="${id}">
      ${img(rare?'strain_'+id:id)}<b>${esc(ui,sp.name)}</b>
      <small>${rare ? rare.name+' · ' : ''}${info.need && group.some(b=>b.sex===info.need) ? '可配' : pair ? '雌雄' :
        group.length ? group[0].sex==='F' ? '雌' : '雄' : '未见'}</small>
    </button>`).join('');
  guide.innerHTML = `<div class="wild-list">${cards}</div><div class="wild-focus"></div>`;
  const focus = guide.querySelector('.wild-focus');
  function select(row) {
    const { id, sp, info, pair, group } = row;
    ui._selectedWildSpeciesId = id;
    for (const b of guide.querySelectorAll('[data-animal]')) b.setAttribute('aria-pressed', b.dataset.animal === id);
    const tracked = id === ui._trackedSpecies;
    const link = sp.productId && ITEMS[sp.productId];
    const food = [sp.favFood, sp.premiumFood].filter((key,i,arr) => ITEMS[key] && arr.indexOf(key) === i);
    const supplies = food.map(key => {
      const count=CoreOverhaul.accessibleUnits(g,key);
      return `<span class="${count ? '' : 'missing'}" title="随身可用 ${count}">${img(key)}${esc(ui,ITEMS[key].name)} ×${count}</span>`;
    }).join('');
    const method=sp.tameMode==='knockout' ? '镇魂麻醉镖击昏，再按 F 投喂。' : '潜行靠近，按 F 投喂。';
    const tips=sp.penAnimal ? '围牧栏、立标志牌，结契后会沿路归栏。' : '结契后可骑乘或随行。';
    const choices=[...group].sort((a,b)=>Number(b===info.target)-Number(a===info.target));
    const buttons=choices.map((b,index)=>{
      const t=trail(g,id,b.id);
      const same=tracked && b===info.target;
      const desc=(b.rareCoat ? STRAINS[id]?.name || '' : '') + (b.sex==='M'?'雄':'雌');
      return `<button type="button" data-prey="${index}" class="wild-track ${same?'is-tracked':''}" ${!t.target && !tracked?'disabled':''}>
        ${img('trail_print')}<b>${same ? '停止循迹' : desc+' · 循迹'}</b><span>${esc(ui,t.hint)}</span>
      </button>`;
    }).join('');
    const noTracks=tracked ? '停止循迹' : info.need ? '缺'+(info.need==='F'?'雌':'雄')+' · 留意迁徙' :
      '下次迁徙 · 第 '+(Math.floor((g.day||1)/4)*4+4)+' 天';
    focus.innerHTML=`
      <div class="wild-plate">${img(row.rare?'strain_'+id:id)}<strong>${esc(ui,sp.name)}</strong>
        ${row.rare ? '<em>'+row.rare.name+' · '+row.rare.effect+'</em>' : ''}</div>
      <div class="wild-tags"><span>${esc(ui,info.habitat)}</span>
        ${sp.penAnimal ? '<span>'+sp.breedCycleDays+' 日一胎</span>' : ''}
        ${link ? `<span>${img(sp.productId)}${esc(ui,link.name)}</span>` : ''}</div>
      <div class="wild-food">${supplies}</div>
      <p>${method}${tips}</p>
      <div class="wild-paths">${buttons || `<button type="button" class="wild-track" ${tracked?'':'disabled'}>${noTracks}</button>`}</div>`;
    for (const btn of focus.querySelectorAll('.wild-track')) {
      btn.addEventListener('click',()=>{
        const b=choices[Number(btn.dataset.prey)];
        if (tracked && (!b || b===info.target)) {
          ui._trackedSpecies=ui._trackedBeastId=null;
          select(row);
          return;
        }
        if (!b) return;
        ui._trackedSpecies=id; ui._trackedBeastId=b.id;
        ui.closeModal();
        g.toast?.(`${sp.name} · ${trail(g,id,b.id).hint}，沿足印寻找。`,'good');
      });
    }
  }
  for (const b of guide.querySelectorAll('[data-animal]')) {
    b.addEventListener('click', () => select(populations.find(r => r.id === b.dataset.animal)));
  }
  select(chosen);
  shell.appendChild(guide);
  bodyEl.appendChild(shell);
}

function herdPortrait(g,b,side,pose) {
  if (!g.sprites) return '';
  const id=b.speciesId || b.species;
  const cache=g._v600IconUrlCache ??= {};
  const key=['animal',id,b.sex,!!b.rareCoat,side,pose].join('_');
  if (cache[key]) return cache[key];
  const pixel=animalFrame(id,side,pose,b.sex,b.rareCoat);
  if (!pixel?.toDataURL) return pxUrl(g,id);
  return cache[key]=pixel.toDataURL();
}

function herdAlbum(ui,g,stage,tamed,pens) {
  const subject=tamed.find(b=>String(b.id)===String(ui._selectedBeastId)) || tamed[0];
  const pen=pens.find(p=>p.key===subject.penMarkerKey && p.enclosed);
  const sp=b=>BEAST_SPECIES[b.speciesId || b.species] || {};
  const pasture=!!sp(subject).penAnimal;
  const winter=g.seasonIdx===3, night=g.timeOfDay<5 || g.timeOfDay>=21;
  const name=b=>esc(ui,b.name || sp(b).name || '灵兽');
  const sex=b=>b.sex==='M' ? '雄' : '雌';
  const breed=b=>b.rareCoat && STRAINS[b.speciesId];
  const group=[subject,...tamed.filter(b=>b!==subject && !b.away && !b.onExpedition &&
    (pen ? b.penMarkerKey===pen.key : !b.penMarkerKey && !!sp(b).penAnimal===pasture))];
  const rank=b=>b.damId===subject.id || b.id===subject.damId ? 0 : b.speciesId===subject.speciesId ? 1 : 2;
  const visible=[subject,...group.slice(1).sort((a,b)=>rank(a)-rank(b))].slice(0,7);
  const art=(id,css='')=>{
    const key='herd_'+id;
    const cache=g._v600IconUrlCache ??= {};
    const src=cache[key] ??= g.sprites?.props?.[key]?.toDataURL?.() || '';
    return src ? `<img class="${css}" src="${src}" alt="" draggable="false">` : '';
  };
  const positions=[[44,86,24],[69,84,20],[25,76,19],[88,74,17],[61,65,14],[10,86,16],[34,62,14]];
  const animals=visible.map((b,i)=>{
    const [x,y,width]=positions[i];
    const size=width*(b.ageStage==='juvenile' ? .66 : 1);
    const pose=b.knockedOut?'down':(b._pastureAction==='sleep' || night && pen)?'sleep':
      b._pastureAction==='feed' || b._pastureAction==='graze'?'feed':'idle';
    const src=herdPortrait(g,b,x>=52 ? -1 : 1,pose);
    return `<button type="button" data-herd="${tamed.indexOf(b)}" title="${name(b)} · ${sex(b)}" class="herd-grazing"
      style="left:${x}%;bottom:${100-y}%;width:${size}%;z-index:${y}" aria-pressed="${i===0}">
      <img src="${src}" alt="${name(b)}" draggable="false">
      ${i===0?'<span>'+name(b)+'</span>':''}
    </button>`;
  }).join('');
  const cards=tamed.map((b,i)=>{
    const info=sp(b).penAnimal && stockStatus(b,tamed,pens.find(p=>p.key===b.penMarkerKey));
    const state=b.away || b.onExpedition ? '外出' : b.id===g.player?.mountId?'骑乘' : info?.status || sp(b).role || '随行';
    const src=herdPortrait(g,b,1,'idle');
    return `<button type="button" class="herd-row" data-herd="${i}" aria-pressed="${b===subject}">
      <img src="${src}" alt="" draggable="false">
      <span><b>${name(b)} · ${sex(b)}</b><small>${breed(b)?.name || ''} ${esc(ui,state)}</small></span>
      <i title="气血"><i style="height:${Math.min(100,Math.max(0,100*b.hp/(b.maxHp || sp(b).hp || 1)))}%"></i></i>
    </button>`;
  }).join('');
  const status=pasture && stockStatus(subject,tamed,pen);
  const route=subject.driveBlocked?'归路受阻':subject.returningStock?'归途中':subject.aiMode==='follow'?'牵随中':'散养草坡';
  const place=pen ? '牧栏 '+(pens.indexOf(pen)+1)+' · '+pen.occupants.length+' 头' : pasture ? route : '山门灵兽';
  const trough=pen?.troughs?.length && art(pen.troughs.some(t=>t.feedBuffer>0)?'hay':'trough','yard-feed');
  const note=!pasture ? esc(ui,sp(subject).role || '可随行护驾') : !pen ?
    '围好牧栏，再立标志牌。归栏后可繁育。' : subject.nestFed ? '已补食，亲代稀有品系会传给本胎。' :
    pen.occupants.length>=penCapacity(pen)?'扩建牧栏，每两格可养一头。' :
    subject.hunger<55?'添干草入槽，或投喂灵食。' :
    !status.mate && subject.ageStage==='adult' && !subject.pregnantProgress ? '同栏需异系雌雄，亲子与同胞不配种。' :
    pen.sheltered ? '暖棚护幼，成长加快四分之一。' : '标志牌八格内建牧棚，幼崽成长更快。';
  stage.className='herd-album';
  stage.innerHTML=`
    <figure class="herd-panorama ${night?'after-dark':''}">
      ${art(winter?'frost':'meadow','yard-meadow')}
      ${pen ? art('fence','yard-fence') : ''}
      ${pen?.sheltered ? art('barn','yard-barn') : ''}
      ${trough || ''}${animals}
      <figcaption>${place}${group.length>visible.length ? ' · 另有 '+(group.length-visible.length)+' 头' : ''}</figcaption>
    </figure>
    <div class="herd-register">
      <div class="herd-roster">${cards}</div>
      <aside>
        ${status?.strain ? '<b>'+status.strain.name+' · '+status.strain.effect+'</b>' : ''}
        <p>${note}</p>
        ${pasture ? `<div class="herd-yield">
          <img src="${pxUrl(g,sp(subject).favFood)}" alt="" title="${esc(ui,ITEMS[sp(subject).favFood]?.name)}">
          <span>同栏 · ${sp(subject).breedCycleDays} 日一胎</span>
          <img src="${pxUrl(g,sp(subject).productId)}" alt="" title="${esc(ui,ITEMS[sp(subject).productId]?.name)}">
        </div>` : ''}
      </aside>
    </div>`;
  for (const node of stage.querySelectorAll('[data-herd]')) {
    node.addEventListener('click',()=>{
      ui._selectedBeastId=tamed[Number(node.dataset.herd)].id;
      ui.renderModal?.();
    });
  }
}

function _renderColonyBeastsAstrolabe(ui, bodyEl, g) {
  try { Ranching.ensureRanchState?.(g); } catch (_) {}
  if (typeof Ranching.computePenEnclosures === 'function' && g.worlds?.surface) {
    try { Ranching.computePenEnclosures(g, g.worlds.surface); } catch (_) {}
  }

  const allBeasts = (Array.isArray(g.beasts) ? g.beasts : []).filter(b => b && typeof b === 'object' && Number(b.hp) > 0 && !b.dead);
  const tamed = allBeasts.filter(b => b.tamed);
  const pens = Array.isArray(g.ranch?.pens) ? g.ranch.pens : [];
  const enclosedPens = pens.filter(p => p?.enclosed);
  const totalSupply = enclosedPens.reduce((a, p) => a + (Number(p?.nutritionSupply) || 0), 0);
  const totalDemand = enclosedPens.reduce((a, p) => a + (Number(p?.nutritionDemand) || 0), 0);

  const shell = document.createElement('div');
  shell.className = 'v6-constellation-shell';

  const topBar = document.createElement('div');
  topBar.className = 'v6-astrolabe-topbar';
  topBar.innerHTML = `
    <div class="v6-astro-era-pill">
      <span class="v6-astro-orb"></span>
      <span>山海灵兽牧苑：已驯 <b>${tamed.length}</b> 头 · 闭合牧栏 <b>${enclosedPens.length}</b> 处（草料供需 ${totalSupply.toFixed(1)} / ${totalDemand.toFixed(1)}）</span>
    </div>
    <div style="display:flex;flex-wrap:wrap;gap:6px;" id="vcBeastTopRight"></div>
  `;
  const topRight = topBar.querySelector('#vcBeastTopRight');
  const showWild = !tamed.length || ui._beastShelf === 'trail';
  const shelf = document.createElement('button');
  shelf.type = 'button';
  shelf.className = 'btn-secondary btn-sm';
  shelf.dataset.shelf = showWild ? 'herd' : 'trail';
  shelf.textContent = showWild ? '我的灵兽' : '山野踪迹';
  shelf.disabled = !tamed.length;
  shelf.addEventListener('click', () => {
    ui._beastShelf = shelf.dataset.shelf;
    ui.renderModal();
  });
  topRight.appendChild(shelf);
  if (pens[0]) {
    const locPenBtn = document.createElement('button');
    locPenBtn.type = 'button';
    locPenBtn.className = 'btn-secondary btn-sm';
    locPenBtn.textContent = '定位牧场牌';
    locPenBtn.addEventListener('click', () => {
      const p0 = pens[0];
      const t = g.worlds?.surface ? World.getTile?.(g.worlds.surface, p0.tx, p0.ty, false) : null;
      ui.closeModal?.();
      if (t?.building && g.colonyHud?.selectEntity) {
        g.colonyHud.selectEntity({ kind: 'building', ref: t.building, tx: p0.tx, ty: p0.ty });
      } else g.panCameraToTile?.(p0.tx, p0.ty);
    });
    topRight.appendChild(locPenBtn);
  }
  if (g.hasTech?.('mecha_beasts') || g._devGodMode) {
    const qBtn = document.createElement('button');
    qBtn.type = 'button';
    qBtn.className = 'btn-primary btn-gold btn-sm';
    qBtn.textContent = '锻造机甲麒麟';
    qBtn.title = '消耗 1 天工机甲核 + 20 纯化灵石召唤传说机甲麒麟';
    qBtn.addEventListener('click', () => {
      if (!g._devGodMode && !g.hasTech?.('mecha_beasts')) { g.toast?.('需先参悟【机械山海工程】科技', 'warn'); return; }
      if (!g.consumeCost?.({ mech_core: 1, spirit_stone: 20 })) { g.toast?.('需要 1 天工机甲核 + 20 纯化灵石', 'warn'); return; }
      const b = createBeast('mecha_qilin', (g.player?.x || 0) + 30, g.player?.y || 0, true);
      g.beasts.push(b);
      ui._selectedBeastId = b.id;
      g.audio?.play?.('tame');
      g.toast?.('传说神兽【机甲麒麟】降临宗门！', 'good');
      evaluateTutorial(g);
      ui.renderModal?.();
    });
    topRight.appendChild(qBtn);
  }
  shell.appendChild(topBar);

  const stage = document.createElement('div');
  stage.className = 'v6-medallion-vault-stage';
  const dock = document.createElement('div');
  dock.className = 'v6-tech-inspector-dock';

  // 若尚未驯服灵兽，展示山海灵兽星谱预览圆徽供玩家查看喜好灵食与驯化方式
  if (showWild) return renderTrailGuide(ui, g, shell, bodyEl);

  if (!ui._selectedBeastId || !tamed.some(b => String(b.id) === String(ui._selectedBeastId))) {
    ui._selectedBeastId = tamed[0].id;
  }

  const renderBeastDock = (bid) => {
    const b = tamed.find(x => String(x.id) === String(bid)) || tamed[0];
    if (!b) return;
    const sid = b.speciesId || b.species || 'spirit_stag';
    const sp = BEAST_SPECIES[sid] || {};
    const u = pxUrl(g, b.rareCoat && STRAINS[sid] ? 'strain_'+sid : sid);
    const ridden = g.player?.mountId === b.id;
    const isPen = Boolean(sp.penAnimal);
    const rideable = (!isPen && sp.rideable !== false) || Number(sp.rideSpeed) > 0;
    const curMode = b.aiMode || (isPen ? 'pasture' : (g.squadOrder === 'hold' ? 'guard' : 'follow'));
    const hpCur = Math.ceil(Number(b.hp) || 1);
    const hpMax = Math.max(1, Math.ceil(Number(b.maxHp || sp.hp) || 100));
    const progPct = b.ageStage === 'juvenile'
      ? Math.round((Number(b.growthProgress) || 0) * 100)
      : Math.round((Number(b.productProgress) || 0) * 100);

    const pen=pens.find(p=>p.key===b.penMarkerKey);
    const life=isPen && stockStatus(b,tamed,pen);
    const meter=(label,ratio,tint='')=>{
      const pct=Math.round(Math.max(0,Math.min(1,ratio || 0))*100);
      return `<span class="herd-meter ${tint}" title="${esc(ui,label)} ${pct}%">${esc(ui,label)}
        <i><i style="width:${pct}%"></i></i></span>`;
    };
    const bars=life ? `<div class="herd-state">
      ${life.strain ? '<strong title="'+life.strain.effect+'">'+life.strain.name+'</strong>' : ''}
      ${meter('饱食',b.hunger/100,b.hunger<55?'lean':'')}
      ${life.goods ? meter(life.goods,b.productProgress,'produce') : ''}
      ${life.progress==null ? '<b>'+life.status+'</b>' : meter(life.status,life.progress,'birth')}
      ${pen?.sheltered?'<small title="牧棚距标志牌八格内，幼崽成长加快四分之一">暖棚</small>':''}
    </div>` : '';
    const tending=isPen && b.penMarkerKey && b.ageStage==='adult' && b.sex==='F';
    const limits = g.ranch?.autoSlaughter?.[sid] || {};
    const limField = b.ageStage === 'juvenile' ? 'juvenile' : (b.sex === 'M' ? 'adultM' : 'adultF');
    const curLim = limits[limField];

    dock.innerHTML = `
      <div class="v6-dock-emblem ${ridden ? 'done' : 'avail'}">${u ? `<img src="${u}" alt="" draggable="false" />` : '<span>兽</span>'}</div>
      <div class="v6-dock-main">
        <div class="v6-dock-title-row">
          <b>${esc(ui, b.name || sp.name || sid)}</b>
          <span class="v6-dock-era-tag">${esc(ui, sp.name || sid)} · ${b.sex === 'F' ? '雌' : b.sex === 'M' ? '雄' : '灵'} · ${b.ageStage === 'juvenile' ? `幼崽 ${progPct}%` : '成年'}</span>
          <span class="v6-unlock-pill ok">气血 ${hpCur}/${hpMax}</span>
          ${sp.productId && !isPen ? `<span class="v6-unlock-pill">产出 ${esc(ui, ITEMS[sp.productId]?.name || sp.productId)} ${progPct}%</span>` : ''}
          <input type="text" class="vc-search-input" id="vcBeastRenameInp" value="${esc(ui, b.name || sp.name || '')}" maxlength="14" style="width:98px;" title="修改灵兽爱称" />
          <button type="button" class="btn-secondary btn-sm" id="vcBeastRenameBtn" style="padding:1px 7px;">改名</button>
        </div>
        ${bars || `<div class="v6-dock-desc">${esc(ui,sp.desc || sp.role || '结契后可随行护驾。')}</div>`}
        <div class="vc-pill-row">
          <button type="button" class="vc-job-pill ${curMode === 'follow' ? 'on' : ''}" data-bmode="follow">◆ 跟随护主</button>
          <button type="button" class="vc-job-pill ${curMode === 'guard' ? 'on' : ''}" data-bmode="guard">${isPen?'留在此处':'◆ 驻守山门'}</button>
          <button type="button" class="vc-job-pill ${curMode === 'pasture' ? 'on' : ''}" data-bmode="pasture">${isPen?'自动归栏':'◆ 牧苑放养'}</button>
          ${isPen ? '<button type="button" class="vc-job-pill" data-find-mate>野外寻配</button>' : ''}
          ${isPen ? `<button type="button" class="vc-job-pill ${curLim != null ? 'on' : ''}" id="vcAutoSlaughterBtn">自动屠宰上限：${curLim == null ? '不限' : curLim + '头'}</button>` : ''}
        </div>
      </div>
      <div class="v6-dock-action">
        <div style="display:flex;flex-wrap:wrap;justify-content:flex-end;gap:5px;">
          ${rideable ? `<button type="button" class="btn-primary btn-gold btn-sm" id="vcMountBtn">${ridden ? '下骑步行' : '御兽骑乘'}</button>` : ''}
          <button type="button" class="btn-secondary btn-sm" id="vcFeedBeastBtn"
              title="${tending ? '每胎补食一次，亲本稀有性状必传，小型畜禽有空位可双生。' : '补充饱食与气血'}">
              ${tending ? b.nestFed?'本胎已补食':'补食育幼':'投喂灵食'}</button>
          ${isPen && typeof Ranching.slaughterBeast === 'function' ? '<button type="button" class="btn-danger btn-sm" id="vcSlaughterNowBtn">宰杀取肉</button>' : ''}
        </div>
      </div>
    `;

    dock.querySelector('#vcBeastRenameBtn')?.addEventListener('click', () => {
      const nv = (dock.querySelector('#vcBeastRenameInp')?.value || '').trim();
      if (nv) {
        b.name = nv.slice(0, 14);
        g.toast?.(`灵兽已赐名为【${b.name}】`, 'good');
        ui.renderModal?.();
      }
    });

    dock.querySelector('[data-find-mate]')?.addEventListener('click',()=>{
      ui._selectedWildSpeciesId=sid;
      ui._beastShelf='trail';
      ui.renderModal?.();
    });
    dock.querySelectorAll('[data-bmode]').forEach(btn => {
      btn.addEventListener('click', () => {
        const m = btn.getAttribute('data-bmode');
        if (isPen) {
          const done=res=>{
            if (res?.ok) g.audio?.play?.('click');
            else g.toast?.('请回到地表，或等门人完成牵引。','warn');
            ui.renderModal?.();
          };
          const res=CoreRegistry.dispatchNetCommand(g,'ranching:lead',{beastId:b.id,mode:m},{onAck:done});
          if (!res.pending) done(res);
          return;
        }
        b.aiMode = m;
        g.squadOrder = (m === 'guard') ? 'hold' : 'follow';
        g.audio?.play?.('click');
        g.toast?.(`【${b.name || sp.name}】已切换为${m === 'follow' ? '跟随护主' : m === 'guard' ? '原地驻守' : '牧苑放养'}模式`, 'good');
        ui.renderModal?.();
      });
    });

    dock.querySelector('#vcAutoSlaughterBtn')?.addEventListener('click', () => {
      const cycle = [null, 2, 4, 6, 10];
      const curIdx = cycle.indexOf(curLim ?? null);
      const nextVal = cycle[(curIdx + 1) % cycle.length];
      dispatchOrRun(
        g,
        'ranching:set_slaughter_limit',
        { speciesId: sid, field: limField, value: nextVal },
        () => Ranching.setAutoSlaughterLimit?.(g, sid, limField, nextVal),
        () => { g.audio?.play?.('click'); ui.renderModal?.(); }
      );
    });

    dock.querySelector('#vcMountBtn')?.addEventListener('click', () => {
      if (!g.player) return;
      g.player.mountId = ridden ? null : b.id;
      b.x = g.player.x;
      b.y = g.player.y;
      g.audio?.play?.('click');
      ui.closeModal?.();
    });

    dock.querySelector('#vcFeedBeastBtn')?.addEventListener('click', () => {
      const cands = [sp.food, 'rice', 'spirit_meal', 'meat', 'fish'].filter(Boolean);
      const fid = cands.find(k => CoreOverhaul.accessibleUnits(g,k) >= 1 && ITEMS[k]);
      if (!fid) { g.toast?.('缺少可投喂的灵稻、兽肉或仙膳', 'warn'); return; }
      const finish = res => {
        if (res.ok) {
          CoreOverhaul.reconcilePocketAndStorage(g);
          g.audio?.play?.('harvest');
          g.toast?.('已投喂【' + ITEMS[fid].name + '】', 'good');
        } else g.toast?.('投喂失败，请检查牲畜状态与库存。', 'warn');
        ui.renderModal?.();
      };
      const res = CoreRegistry.dispatchNetCommand(g, 'ranching:feed', { beastId: b.id, foodId: fid, tamed: true }, { onAck: finish });
      if (!res.pending) finish(res);
    });

    dock.querySelector('#vcSlaughterNowBtn')?.addEventListener('click', () => {
      CoreRegistry.dispatchNetCommand(g, 'ranching:slaughter', { beastId: b.id }, { onAck: () => ui.renderModal?.() });
      CoreOverhaul.reconcilePocketAndStorage(g);
      ui.renderModal?.();
    });
  };

  herdAlbum(ui,g,stage,tamed,pens);
  renderBeastDock(ui._selectedBeastId);
  shell.append(stage, dock);
  bodyEl.appendChild(shell);
  const selectedRow=stage.querySelector('.herd-row[aria-pressed=true]');
  if (selectedRow) selectedRow.parentElement.scrollTop=Math.max(0,selectedRow.offsetTop-selectedRow.offsetHeight);
}

function _renderColonyPrisonersAstrolabe(ui, bodyEl, g) {
  const cs = ColonySim.ensureColonySimState(g);
  const list = Array.isArray(cs?.prisoners) ? cs.prisoners : [];
  if (!ui._selectedPrisonerId || !list.some(p => String(p.id) === String(ui._selectedPrisonerId))) {
    ui._selectedPrisonerId = list[0]?.id ?? null;
  }

  const shell = document.createElement('div');
  shell.className = 'v6-constellation-shell';

  const topBar = document.createElement('div');
  topBar.className = 'v6-astrolabe-topbar';
  topBar.innerHTML = `
    <div class="v6-astro-era-pill">
      <span class="v6-astro-orb"></span>
      <span>宗门玄铁监牢与劝降坛：当前关押 <b>${list.length}</b> 名俘虏</span>
    </div>
    <span style="font-size:11px;color:#94a3b8;">劝降瓦解意志至 0 可直接归顺为永久门人 · 释放可获 +120 灵币与势力声望</span>
  `;
  shell.appendChild(topBar);

  const stage = document.createElement('div');
  stage.className = 'v6-medallion-vault-stage vc-portrait-stage';
  const dock = document.createElement('div');
  dock.className = 'v6-tech-inspector-dock';

  if (list.length === 0) {
    stage.innerHTML = '<div class="v6-empty-hint">玄铁监牢当前空置 · 击退来犯劫修或突袭敌寇并配置监牢床铺后，重伤俘虏将押入此处听候发落</div>';
    dock.innerHTML = '<div class="v6-empty-hint">暂无在押俘虏</div>';
    shell.append(stage, dock);
    bodyEl.appendChild(shell);
    return;
  }

  const renderPrisonerDock = (pid) => {
    const pr = list.find(x => String(x.id) === String(pid)) || list[0];
    if (!pr) return;
    const pUrl = CharAppearance.getCharacterPortraitDataUrl?.(pr, { dir: 'south' }) || '';
    const resCur = Math.max(0, Math.round(Number(pr.resistance) || 0));
    const resMax = Math.max(1, Math.round(Number(pr.maxResistance) || 20));
    const moodVal = Math.max(0, Math.min(100, Math.round(Number(pr.mood ?? 55))));
    const curMode = pr.mode || 'recruit';

    dock.innerHTML = `
      <div class="v6-dock-emblem avail">${pUrl ? `<img src="${pUrl}" alt="" draggable="false" />` : '<span>囚</span>'}</div>
      <div class="v6-dock-main">
        <div class="v6-dock-title-row">
          <b>${esc(ui, pr.name)}</b>
          <span class="v6-dock-era-tag">所属：${esc(ui, pr.faction || '流寇')}</span>
          <span class="v6-unlock-pill ${resCur === 0 ? 'ok' : 'lack'}">顽抗意志 ${resCur} / ${resMax}</span>
          <span class="v6-unlock-pill">气血 ${Math.ceil(pr.hp || 50)}/${Math.ceil(pr.maxHp || 100)}</span>
          <span class="v6-unlock-pill">心绪 ${moodVal}/100</span>
        </div>
        <div class="v6-dock-desc">
          ${resCur === 0 ? '顽抗意志已彻底瓦解！点击右侧「劝降入宗」即可正式收编为宗门门人。' : '派遣门人温言教化可逐步消解顽抗意志，优待疗养可平复躁郁，亦可直接释放换取赎金。'}
        </div>
      </div>
      <div class="v6-dock-action">
        <div style="display:flex;flex-wrap:wrap;gap:5px;">
          <button type="button" class="btn-primary btn-gold btn-sm" id="vcPrisRecruitBtn">${resCur > 0 ? '劝降入宗 (消解意志)' : '正式招降入宗'}</button>
          <button type="button" class="${curMode === 'no_interact' ? 'btn-primary' : 'btn-secondary'} btn-sm" id="vcPrisCareBtn">温言优待</button>
          <button type="button" class="btn-secondary btn-sm" id="vcPrisReleaseBtn">释放 (+120币)</button>
        </div>
      </div>
    `;

    dock.querySelector('#vcPrisRecruitBtn')?.addEventListener('click', () => {
      ColonySim.setPrisonerMode(g, pr.id, 'recruit');
      ColonySim.wardenInteractPrisoner(g, pr.id, 8);
      ui.renderModal?.();
    });
    dock.querySelector('#vcPrisCareBtn')?.addEventListener('click', () => {
      ColonySim.setPrisonerMode(g, pr.id, 'no_interact');
      pr.hp = Math.min(pr.maxHp || 100, (pr.hp || 50) + 18);
      pr.mood = Math.min(100, moodVal + 14);
      pr.resistance = Math.max(0, resCur - 1);
      g.audio?.play?.('harvest');
      g.toast?.(`已优待安抚【${pr.name}】，气血与心绪回升，敌意稍减`, 'good');
      ui.renderModal?.();
    });
    dock.querySelector('#vcPrisReleaseBtn')?.addEventListener('click', () => {
      ColonySim.setPrisonerMode(g, pr.id, 'release');
      ColonySim.wardenInteractPrisoner(g, pr.id, 8);
      ui.renderModal?.();
    });
  };

  const rCirc = 2 * Math.PI * 38;
  for (const pr of list) {
    const pUrl = CharAppearance.getCharacterPortraitDataUrl?.(pr, { dir: 'south' }) || '';
    const resCur = Math.max(0, Number(pr.resistance) || 0);
    const resMax = Math.max(1, Number(pr.maxResistance) || 20);
    const resRatio = Math.min(1, resCur / resMax);
    const moodPct = Math.max(0, Math.min(100, Math.round(Number(pr.mood ?? 55))));
    const modeLbl = pr.mode === 'no_interact' ? '优待' : pr.mode === 'release' ? '待释' : (resCur <= 0 ? '可降' : '劝降');

    const node = document.createElement('div');
    node.className = `v6-vault-orb ${resCur <= 0 ? 'done' : 'ready'} ${String(ui._selectedPrisonerId) === String(pr.id) ? 'selected' : ''}`;
    node.innerHTML = `
      <div class="vc-portrait-medallion">
        <svg class="vc-portrait-rings-svg" viewBox="0 0 86 86">
          <circle cx="43" cy="43" r="38" fill="none" stroke="rgba(148,163,184,0.2)" stroke-width="3.5"/>
          <circle cx="43" cy="43" r="38" fill="none" stroke="${resCur <= 0 ? '#4ade80' : '#f59e0b'}" stroke-width="3.5" stroke-linecap="round"
                  stroke-dasharray="${rCirc.toFixed(1)}" stroke-dashoffset="${(rCirc * (1 - resRatio)).toFixed(1)}" transform="rotate(-90 43 43)"/>
        </svg>
        <div class="vc-portrait-img-wrap">
          ${pUrl ? `<img src="${pUrl}" alt="" draggable="false" />` : '<span class="v6-star-glyph">囚</span>'}
        </div>
        <span class="vc-role-tag-badge">${esc(ui, modeLbl)}</span>
      </div>
      <div class="v6-star-label">${esc(ui, pr.name)}</div>
      <div style="width:68px;height:4px;background:#0f172a;border-radius:2px;overflow:hidden;margin-top:3px;" title="心绪 ${moodPct}%">
        <div style="width:${moodPct}%;height:100%;background:#38f9d7;"></div>
      </div>
    `;
    node.addEventListener('click', () => {
      ui._selectedPrisonerId = pr.id;
      ui.renderModal?.();
    });
    stage.appendChild(node);
  }

  renderPrisonerDock(ui._selectedPrisonerId);
  shell.append(stage, dock);
  bodyEl.appendChild(shell);
}

// =========================================================================
// 4. [I] 五大高阶工坊专页星盘 (renderGraphicalCraftSpecials)
//    anatomy | tools_fusion | alchemy_pot | modding | work_bills
// =========================================================================
export function renderGraphicalCraftSpecials(ui, bodyEl, tab = 'anatomy') {
  if (!bodyEl) return;
  const g = ui?.game;
  if (!g) {
    bodyEl.innerHTML = '<div class="v6-empty-hint">天工专坊尚未就绪</div>';
    return;
  }

  if (tab === 'tools_fusion') return _renderToolsFusionAltar(ui, bodyEl, g);
  if (tab === 'alchemy_pot') return _renderAlchemyCauldronAstrolabe(ui, bodyEl, g);
  if (tab === 'modding') return _renderWeaponModdingAstrolabe(ui, bodyEl, g);
  if (tab === 'work_bills') return _renderWorkBillsAstrolabe(ui, bodyEl, g);
  return _renderAnatomyMeridianAstrolabe(ui, bodyEl, g);
}

// ── 4A. 丹田义体：SVG 经脉人形五脏插槽 + 仿生义体圆徽 + 血脉蜕变 + 手术检视舱 ──
function _renderAnatomyMeridianAstrolabe(ui, bodyEl, g) {
  const sum = Anatomy.getAnatomySummary?.(g);
  if (!sum) {
    bodyEl.innerHTML = '<div class="v6-empty-hint">经脉诊疗与灵枢义体模块暂未激活</div>';
    return;
  }

  if (!ui._vcAnatomyTab) ui._vcAnatomyTab = 'bionics'; // 'bionics' | 'mutations'
  const bionicList = Object.values(Anatomy.BIONIC_DEFS || {});
  const mutationList = Object.values(Anatomy.MUTATION_DEFS || {});
  const installedMap = new Map((sum.implants || []).map(im => [im.id, im]));
  const activeMutSet = new Set((sum.mutations || []).map(m => m.id));

  const ORGAN_NODES = [
    { key: 'head', label: '灵瞳·头颅', xPct: 50, yPct: 14, sx: 140, sy: 46, implants: ['night_vision_eye', 'neural_overclock', 'stealth_muffler'] },
    { key: 'arms', label: '神臂·双臂', xPct: 21, yPct: 39, sx: 84, sy: 126, implants: ['exo_tendon'] },
    { key: 'torso', label: '心肺·躯干', xPct: 79, yPct: 36, sx: 140, sy: 112, implants: ['em_deflector', 'nano_hemostat'] },
    { key: 'dantian', label: '脊骨·丹田', xPct: 78, yPct: 58, sx: 140, sy: 178, implants: ['dantian_microcell', 'portable_furnace'] },
    { key: 'legs', label: '风行·双腿', xPct: 50, yPct: 86, sx: 140, sy: 256, implants: [] },
  ];

  if (!ui._vcSelectedAnatomyTarget) {
    ui._vcSelectedAnatomyTarget = { kind: 'bionic', id: bionicList[0]?.id || 'night_vision_eye' };
  }

  const shell = document.createElement('div');
  shell.className = 'v6-constellation-shell';

  const canRecharge = Math.floor(Number(g.inv?.battery || 0)) > 0 || Math.floor(Number(g.inv?.power_cell || 0)) > 0;
  const topBar = document.createElement('div');
  topBar.className = 'v6-astrolabe-topbar';
  topBar.innerHTML = `
    <div class="v6-astro-era-pill">
      <span class="v6-astro-orb"></span>
      <span>灵枢经脉义体台 · 储能 <b class="mono">${Math.round(sum.energy)}/${Math.round(sum.maxEnergy)}</b> · 热量 <b class="mono" style="color:${sum.overheated ? '#ef4444' : '#67e8f9'}">${Math.round(sum.heat)}/100</b></span>
      ${canRecharge ? '<button type="button" class="btn-secondary btn-sm" id="vcRechargeBionicBtn" style="padding:1px 8px;">电池瞬充</button>' : ''}
    </div>
    <div style="display:flex;gap:6px;">
      <button type="button" class="btn-sm ${ui._vcAnatomyTab === 'bionics' ? 'btn-primary btn-gold' : 'btn-secondary'}" id="vcAnatModeBio">仿生义体 (${installedMap.size}/${bionicList.length})</button>
      <button type="button" class="btn-sm ${ui._vcAnatomyTab === 'mutations' ? 'btn-primary btn-gold' : 'btn-secondary'}" id="vcAnatModeMut">山海血脉 (${activeMutSet.size}/${Anatomy.MAX_MUTATIONS || 4})</button>
    </div>
  `;
  topBar.querySelector('#vcRechargeBionicBtn')?.addEventListener('click', () => {
    Anatomy.rechargeBionicEnergy?.(g, 1);
    CoreOverhaul.reconcilePocketAndStorage(g);
    ui.renderModal?.();
  });
  topBar.querySelector('#vcAnatModeBio')?.addEventListener('click', () => {
    ui._vcAnatomyTab = 'bionics';
    ui._vcSelectedAnatomyTarget = { kind: 'bionic', id: bionicList[0]?.id };
    ui.renderModal?.();
  });
  topBar.querySelector('#vcAnatModeMut')?.addEventListener('click', () => {
    ui._vcAnatomyTab = 'mutations';
    ui._vcSelectedAnatomyTarget = { kind: 'mutation', id: mutationList[0]?.id };
    ui.renderModal?.();
  });
  shell.appendChild(topBar);

  const split = document.createElement('div');
  split.className = 'vc-anatomy-split';

  // 左：SVG 人体经脉轮廓与五大器官义体插槽
  const bodyPane = document.createElement('div');
  bodyPane.className = 'vc-meridian-body-pane';
  const partMap = new Map((sum.parts || []).map(p => [p.id || p.key, p]));

  bodyPane.innerHTML = `
    <svg class="vc-meridian-svg" viewBox="0 0 280 324" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <radialGradient id="vcDantianGlow" cx="50%" cy="50%" r="50%">
          <stop offset="0%" stop-color="#38f9d7" stop-opacity="0.35"/>
          <stop offset="65%" stop-color="#facc15" stop-opacity="0.10"/>
          <stop offset="100%" stop-color="#060b14" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <circle cx="140" cy="166" r="118" fill="url(#vcDantianGlow)"/>
      <circle cx="140" cy="166" r="106" fill="none" stroke="rgba(56,249,215,0.18)" stroke-width="1" stroke-dasharray="5,5"/>
      <!-- 修士经脉身躯剪影 -->
      <circle cx="140" cy="48" r="21" fill="rgba(16,38,62,0.85)" stroke="#38bdf8" stroke-width="1.6"/>
      <path d="M 110 86 Q 140 76 170 86 L 182 146 L 166 196 L 114 196 L 98 146 Z" fill="rgba(14,32,54,0.82)" stroke="#38bdf8" stroke-width="1.5"/>
      <path d="M 108 90 L 72 152 L 84 160 L 114 112" fill="rgba(14,32,54,0.75)" stroke="rgba(56,249,215,0.55)" stroke-width="1.4"/>
      <path d="M 172 90 L 208 152 L 196 160 L 166 112" fill="rgba(14,32,54,0.75)" stroke="rgba(56,249,215,0.55)" stroke-width="1.4"/>
      <path d="M 120 196 L 106 278 L 126 280 L 136 206" fill="rgba(14,32,54,0.75)" stroke="rgba(56,249,215,0.55)" stroke-width="1.4"/>
      <path d="M 160 196 L 174 278 L 154 280 L 144 206" fill="rgba(14,32,54,0.75)" stroke="rgba(56,249,215,0.55)" stroke-width="1.4"/>
      <!-- 任督二脉与四肢灵络发光导线 -->
      <line x1="140" y1="46" x2="140" y2="184" stroke="#facc15" stroke-width="2" stroke-dasharray="4,3"/>
      <path d="M 140 96 L 84 134 M 140 96 L 196 134 M 140 182 L 116 266 M 140 182 L 164 266" stroke="#38f9d7" stroke-width="1.5" stroke-dasharray="3,3"/>
      <circle cx="140" cy="46" r="5" fill="#38f9d7"/>
      <circle cx="140" cy="112" r="5.5" fill="#4ade80"/>
      <circle cx="140" cy="178" r="6.5" fill="#facc15"/>
      <circle cx="84" cy="134" r="4.5" fill="#38bdf8"/>
      <circle cx="140" cy="256" r="4.5" fill="#38bdf8"/>
    </svg>
  `;

  for (const org of ORGAN_NODES) {
    const pInfo = partMap.get(org.key) || (sum.parts || []).find(x => x.id === org.key || x.name?.includes(org.label.slice(-2)));
    const val = Math.round(Number(pInfo?.value ?? 100));
    const hasImplant = org.implants.some(id => installedMap.has(id));
    const isSel = ui._vcSelectedAnatomyTarget?.kind === 'part' && ui._vcSelectedAnatomyTarget?.id === org.key;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `vc-organ-socket-btn ${val < 75 ? 'injured' : ''} ${isSel ? 'selected' : ''}`;
    btn.style.left = `${org.xPct}%`;
    btn.style.top = `${org.yPct}%`;
    btn.innerHTML = `<span>${hasImplant ? '◆' : '◇'} ${esc(ui, org.label)}</span><b class="mono">${val}%</b>`;
    btn.addEventListener('click', () => {
      ui._vcSelectedAnatomyTarget = { kind: 'part', id: org.key, org };
      ui.renderModal?.();
    });
    bodyPane.appendChild(btn);
  }
  split.appendChild(bodyPane);

  // 右：创伤病灶状态胶囊 + 仿生义体/血脉圆徽舞台
  const rightCol = document.createElement('div');
  rightCol.style.cssText = 'display:flex;flex-direction:column;gap:8px;';

  const condStrip = document.createElement('div');
  condStrip.style.cssText = 'display:flex;flex-wrap:wrap;align-items:center;gap:6px;padding:7px 10px;border-radius:5px;border:1px solid rgba(148,163,184,0.24);background:rgba(10,17,30,0.86);font-size:11px;';
  if (!sum.conditions || sum.conditions.length === 0) {
    condStrip.innerHTML = '<span class="v6-unlock-pill ok">◆ 周天经脉安泰 · 无外伤流血、尸毒、骨折或灼伤病灶</span>';
  } else {
    for (const c of sum.conditions) {
      const cDef = c.def || Anatomy.CONDITION_DEFS?.[c.id] || {};
      const pName = Anatomy.BODY_PARTS?.[c.part]?.name || c.part || '躯干';
      const pill = document.createElement('button');
      pill.type = 'button';
      pill.className = 'v6-unlock-pill lack';
      pill.style.cursor = 'pointer';
      pill.textContent = `病灶：${cDef.name || c.id}（${pName} ${Math.round(c.severity || 0)}% · 点击施治）`;
      pill.addEventListener('click', () => {
        ui._vcSelectedAnatomyTarget = { kind: 'condition', id: c.id, cond: c };
        ui.renderModal?.();
      });
      condStrip.appendChild(pill);
    }
  }
  rightCol.appendChild(condStrip);

  const stage = document.createElement('div');
  stage.className = 'v6-medallion-vault-stage';
  stage.style.minHeight = '268px';

  const BIONIC_ICON_FALLBACK = {
    night_vision_eye: 'chip',
    exo_tendon: 'steel_sword',
    em_deflector: 'shield_core',
    stealth_muffler: 'chip',
    neural_overclock: 'chip',
    dantian_microcell: 'battery',
    nano_hemostat: 'bandage',
    portable_furnace: 'spirit_stone',
  };

  if (ui._vcAnatomyTab === 'bionics') {
    for (const def of bionicList) {
      const inst = installedMap.get(def.id);
      const keys = [def.itemId, ...(def.altItemIds || [])].filter(Boolean);
      const invQty = keys.reduce((acc, k) => acc + Math.floor(Number(g.inv?.[k]) || 0), 0);
      const u = pxUrl(g, def.itemId) || pxUrl(g, BIONIC_ICON_FALLBACK[def.id] || 'chip');
      const isSel = ui._vcSelectedAnatomyTarget?.kind === 'bionic' && ui._vcSelectedAnatomyTarget?.id === def.id;
      const badge = inst ? (inst.active ? '运行' : '待机') : (invQty > 0 ? `持×${invQty}` : '未制');

      const node = document.createElement('div');
      node.className = `v6-vault-orb ${inst?.active ? 'done' : (inst || invQty > 0) ? 'ready' : 'available'} ${isSel ? 'selected' : ''}`;
      node.innerHTML = `
        <div class="v6-star-medallion">
          <div class="v6-star-ring"></div>
          ${u ? `<img class="v6-star-icon" src="${u}" alt="" draggable="false" />` : `<span class="v6-star-glyph">${esc(ui, safeGlyph(def.name))}</span>`}
          <span class="v6-star-cost-badge">${esc(ui, badge)}</span>
        </div>
        <div class="v6-star-label">${esc(ui, def.name)}</div>
      `;
      node.addEventListener('click', () => {
        ui._vcSelectedAnatomyTarget = { kind: 'bionic', id: def.id };
        ui.renderModal?.();
      });
      stage.appendChild(node);
    }
  } else {
    for (const mDef of mutationList) {
      const hasIt = activeMutSet.has(mDef.id);
      const u = pxUrl(g, Object.keys(mDef.cost || {})[0] || 'spirit_stone');
      const isSel = ui._vcSelectedAnatomyTarget?.kind === 'mutation' && ui._vcSelectedAnatomyTarget?.id === mDef.id;
      const node = document.createElement('div');
      node.className = `v6-vault-orb ${hasIt ? 'done' : canAffordCost(g, mDef.cost) ? 'ready' : 'available'} ${isSel ? 'selected' : ''}`;
      node.innerHTML = `
        <div class="v6-star-medallion">
          <div class="v6-star-ring"></div>
          ${u ? `<img class="v6-star-icon" src="${u}" alt="" draggable="false" />` : '<span class="v6-star-glyph">脉</span>'}
          <span class="v6-star-cost-badge">${hasIt ? '觉醒' : '血脉'}</span>
        </div>
        <div class="v6-star-label">${esc(ui, mDef.name)}</div>
      `;
      node.addEventListener('click', () => {
        ui._vcSelectedAnatomyTarget = { kind: 'mutation', id: mDef.id };
        ui.renderModal?.();
      });
      stage.appendChild(node);
    }
  }
  rightCol.appendChild(stage);
  split.appendChild(rightCol);
  shell.appendChild(split);

  // 底部手术与血脉检视舱
  const dock = document.createElement('div');
  dock.className = 'v6-tech-inspector-dock';
  const tgt = ui._vcSelectedAnatomyTarget;

  if (tgt?.kind === 'condition') {
    const c = (sum.conditions || []).find(x => x.id === tgt.id) || tgt.cond;
    const cDef = c?.def || Anatomy.CONDITION_DEFS?.[c?.id] || {};
    const treats = (cDef.treatments || []).filter(tid => Math.floor(Number(g.inv?.[tid]) || 0) > 0 || g._devGodMode)
      .sort((a,b)=>Number(CoreOverhaul.accessibleUnits(g,b)>0)-Number(CoreOverhaul.accessibleUnits(g,a)>0));
    dock.innerHTML = `
      <div class="v6-dock-emblem locked"><span>疗</span></div>
      <div class="v6-dock-main">
        <div class="v6-dock-title-row"><b>创伤施治：${esc(ui, cDef.name || c?.id || '')}</b><span class="v6-dock-era-tag">严重度 ${Math.round(c?.severity || 0)}%</span></div>
        <div class="v6-dock-desc">${esc(ui, cDef.desc || '')}</div>
      </div>
      <div class="v6-dock-action"><div style="display:flex;flex-wrap:wrap;gap:5px;" id="vcTreatBtns"></div></div>
    `;
    const th = dock.querySelector('#vcTreatBtns');
    if (treats.length === 0) {
      const needTxt = (cDef.treatments || []).slice(0, 2).map(k => ITEMS[k]?.name || k).join(' / ');
      th.innerHTML = `<span class="v6-unlock-pill lack">需制备：${esc(ui, needTxt)}</span>`;
    } else {
      for (const tid of treats.slice(0, 3)) {
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'btn-primary btn-gold btn-sm';
        b.disabled = CoreOverhaul.accessibleUnits(g,tid) < 1;
        b.textContent = (b.disabled ? '仓中 ' : '使用 ')+(ITEMS[tid]?.name || tid);
        const med = CoreOverhaul.medicineReadout(g,tid);
        b.title = b.disabled ? '回营取用或事先放入随身袋' : [med?.status,med?.description].filter(Boolean).join(' · ');
        b.addEventListener('click', () => {
          if (!g.useConsumable(tid,c.id)) { ui.renderModal?.(); return; }
          ui._vcSelectedAnatomyTarget = { kind: 'bionic', id: bionicList[0]?.id };
          ui.renderModal?.();
        });
        th.appendChild(b);
      }
    }
  } else if (tgt?.kind === 'part') {
    const pDef = Anatomy.BODY_PARTS?.[tgt.id] || {};
    const pLive = (sum.parts || []).find(x => x.id === tgt.id) || { value: 100 };
    const matchedBio = (tgt.org?.implants || []).map(id => Anatomy.BIONIC_DEFS?.[id]?.name).filter(Boolean);
    dock.innerHTML = `
      <div class="v6-dock-emblem avail"><span>脉</span></div>
      <div class="v6-dock-main">
        <div class="v6-dock-title-row"><b>经脉部位：${esc(ui, pDef.name || tgt.org?.label || tgt.id)}</b><span class="v6-unlock-pill ok">完好度 ${Math.round(pLive.value ?? 100)}%</span></div>
        <div class="v6-dock-desc">${esc(ui, pDef.effectDesc || '')}${matchedBio.length ? ` · 可嵌义体：${esc(ui, matchedBio.join('、'))}` : ''}</div>
      </div>
    `;
  } else if (tgt?.kind === 'mutation') {
    const mDef = Anatomy.MUTATION_DEFS?.[tgt.id] || mutationList[0];
    if (mDef) {
      const hasIt = activeMutSet.has(mDef.id);
      const blockedBy = mDef.exclusiveWith && activeMutSet.has(mDef.exclusiveWith)
        ? Anatomy.MUTATION_DEFS?.[mDef.exclusiveWith]?.name
        : null;
      dock.innerHTML = `
        <div class="v6-dock-emblem ${hasIt ? 'done' : 'avail'}"><span>血</span></div>
        <div class="v6-dock-main">
          <div class="v6-dock-title-row"><b>${esc(ui, mDef.name)}</b><span class="v6-dock-era-tag">${hasIt ? '已觉醒常驻' : '山海异兽基因'}</span></div>
          <div class="v6-dock-desc">增益：${esc(ui, mDef.benefit || '')} · 代价：${esc(ui, mDef.tradeoff || '')}</div>
          ${!hasIt ? `<div class="v6-dock-unlock-strip">${costPillsHtml(ui, g, mDef.cost)}</div>` : ''}
        </div>
        <div class="v6-dock-action">
          <button type="button" class="${hasIt ? 'btn-secondary' : 'btn-primary btn-gold'} btn-sm" id="vcMutActBtn" ${!hasIt && blockedBy ? 'disabled' : ''}>
            ${hasIt ? '洗髓净化血脉' : blockedBy ? `与【${esc(ui, blockedBy)}】互斥` : '觉醒山海血脉'}
          </button>
        </div>
      `;
      dock.querySelector('#vcMutActBtn')?.addEventListener('click', () => {
        if (hasIt) Anatomy.purgeMutation?.(g, mDef.id);
        else Anatomy.awakenMutation?.(g, mDef.id);
        CoreOverhaul.reconcilePocketAndStorage(g);
        ui.renderModal?.();
      });
    }
  } else {
    const bDef = Anatomy.BIONIC_DEFS?.[tgt?.id] || bionicList[0];
    if (bDef) {
      const inst = installedMap.get(bDef.id);
      const keys = [bDef.itemId, ...(bDef.altItemIds || [])].filter(Boolean);
      const invQty = keys.reduce((acc, k) => acc + Math.floor(Number(g.inv?.[k]) || 0), 0);
      const u = pxUrl(g, bDef.itemId) || pxUrl(g, BIONIC_ICON_FALLBACK[bDef.id] || 'chip');
      dock.innerHTML = `
        <div class="v6-dock-emblem ${inst?.active ? 'done' : 'avail'}">${u ? `<img src="${u}" alt="" draggable="false" />` : '<span>枢</span>'}</div>
        <div class="v6-dock-main">
          <div class="v6-dock-title-row">
            <b>${esc(ui, bDef.name)}</b>
            <span class="v6-dock-era-tag">${esc(ui, bDef.costDesc || '灵枢供能')}</span>
            <span class="v6-unlock-pill ${inst || invQty > 0 ? 'ok' : ''}">${inst ? (inst.active ? '运行中' : '已植入·待机') : `库存 ×${invQty}`}</span>
          </div>
          <div class="v6-dock-desc">${esc(ui, bDef.desc || '')}</div>
        </div>
        <div class="v6-dock-action">
          <div style="display:flex;gap:5px;">
            ${inst
              ? `<button type="button" class="btn-primary btn-gold btn-sm" id="vcBioToggleBtn">${inst.active ? '切换待机' : '启动义体'}</button>
                 <button type="button" class="btn-danger btn-sm" id="vcBioRemoveBtn">拆下义体</button>`
              : `<button type="button" class="btn-primary btn-gold btn-sm" id="vcBioInstallBtn" ${invQty <= 0 && !g._devGodMode ? 'disabled' : ''}>${invQty > 0 || g._devGodMode ? '植入灵枢义体' : '需先在合成页锻造'}</button>
                 ${invQty <= 0 ? '<button type="button" class="btn-secondary btn-sm" id="vcGoCraftBioBtn">去合成页</button>' : ''}`}
          </div>
        </div>
      `;
      dock.querySelector('#vcBioToggleBtn')?.addEventListener('click', () => { Anatomy.toggleBionic?.(g, bDef.id); ui.renderModal?.(); });
      dock.querySelector('#vcBioRemoveBtn')?.addEventListener('click', () => { Anatomy.removeBionic?.(g, bDef.id); CoreOverhaul.reconcilePocketAndStorage(g); ui.renderModal?.(); });
      dock.querySelector('#vcBioInstallBtn')?.addEventListener('click', () => { Anatomy.installBionic?.(g, bDef.id); CoreOverhaul.reconcilePocketAndStorage(g); ui.renderModal?.(); });
      dock.querySelector('#vcGoCraftBioBtn')?.addEventListener('click', () => ui.openModal?.('craft', 'recipes'));
    }
  }

  shell.appendChild(dock);
  bodyEl.appendChild(shell);
}

// ── 4B. 淬炼熔合：SVG 三才灵火祭坛 + 三阶灵具 + 三灵纹珠 + 复合圣器圆徽 ──
function _renderToolsFusionAltar(ui, bodyEl, g) {
  const sf = SandboxFusion.ensureSandboxFusionState(g);
  const tools = SandboxFusion.UPGRADEABLE_TOOLS || ['tool_pick', 'tool_axe', 'tool_hoe'];
  const fusedDefs = Object.values(SandboxFusion.FUSED_RELIC_DEFS || {});

  if (!ui._vcFusionSel) ui._vcFusionSel = { kind: 'tool', id: tools[0] || 'tool_pick' };

  const shell = document.createElement('div');
  shell.className = 'v6-constellation-shell';

  const topBar = document.createElement('div');
  topBar.className = 'v6-astrolabe-topbar';
  topBar.innerHTML = `
    <div class="v6-astro-era-pill">
      <span class="v6-astro-orb"></span>
      <span>三才灵火淬炼熔合坛 · 灵具升阶 (1×1 → 1×3 → 3×3) & 本命圣器合炼 (<b>${sf.fusedRelics?.length || 0}</b>/${fusedDefs.length})</span>
    </div>
  `;
  shell.appendChild(topBar);

  const altarWrap = document.createElement('div');
  altarWrap.className = 'vc-altar-canvas-wrap';
  altarWrap.innerHTML = `
    <svg class="vc-altar-bg-svg" viewBox="0 0 760 310" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg">
      <circle cx="380" cy="148" r="118" fill="none" stroke="rgba(250,204,21,0.2)" stroke-width="1.3" stroke-dasharray="6,5"/>
      <circle cx="380" cy="148" r="76" fill="rgba(56,249,215,0.05)" stroke="rgba(56,249,215,0.26)" stroke-width="1.2"/>
      <path d="M 170 76 Q 275 110 380 148 M 380 48 L 380 148 M 590 76 Q 485 110 380 148" stroke="rgba(250,204,21,0.34)" stroke-width="1.6" stroke-dasharray="4,4" fill="none"/>
      <path d="M 210 238 Q 295 192 380 148 M 550 238 Q 465 192 380 148" stroke="rgba(192,132,252,0.32)" stroke-width="1.4" stroke-dasharray="4,4" fill="none"/>
    </svg>
    <div class="vc-altar-overlay">
      <div style="text-align:center;font-size:11px;color:#fde68a;font-weight:700;">◆ 上坛 · 三才开山灵具与三灵纹铭刻 ◆</div>
      <div class="vc-tristar-row" id="vcTriToolsHost"></div>
      <div style="text-align:center;font-size:11px;color:#d8b4fe;font-weight:700;margin-top:4px;">◆ 下坛 · 万象复合圣器（合炼后常驻生效且不占法宝槽） ◆</div>
      <div class="vc-tristar-row" id="vcFusedRelicsHost"></div>
    </div>
  `;

  const toolsHost = altarWrap.querySelector('#vcTriToolsHost');
  for (const tid of tools) {
    const tier = SandboxFusion.getToolTier(g, tid);
    const tDef = SandboxFusion.TOOL_TIER_DEFS?.[tier] || { shapeLabel: '1×1' };
    const rune = SandboxFusion.getToolRune(g, tid);
    const iconKey = `${tid}_t${Math.max(0, Math.min(3, tier - 1))}`;
    const u = pxUrl(g, iconKey) || pxUrl(g, tid);
    const isSel = ui._vcFusionSel?.kind === 'tool' && ui._vcFusionSel?.id === tid;

    const node = document.createElement('div');
    node.className = `v6-vault-orb ${tier >= 3 ? 'done' : 'ready'} ${isSel ? 'selected' : ''}`;
    node.innerHTML = `
      <div class="v6-star-medallion" style="width:64px;height:64px;">
        <div class="v6-star-ring"></div>
        ${u ? `<img class="v6-star-icon" src="${u}" alt="" draggable="false" />` : '<span class="v6-star-glyph">具</span>'}
        <span class="v6-star-cost-badge">T${tier}·${esc(ui, tDef.shapeLabel)}</span>
      </div>
      <div class="v6-star-label">${esc(ui, SandboxFusion.getToolDisplayName(g, tid))}</div>
      <div style="font-size:10px;color:${rune ? '#38f9d7' : '#94a3b8'};">${rune ? `灵纹·${esc(ui, rune.shortName || rune.name)}` : '未刻灵纹'}</div>
    `;
    node.addEventListener('click', () => {
      ui._vcFusionSel = { kind: 'tool', id: tid };
      ui.renderModal?.();
    });
    toolsHost.appendChild(node);
  }

  const ownedEq = new Set(Array.isArray(g.ownedEquip) ? g.ownedEquip : []);
  if (g.player?.relic) ownedEq.add(g.player.relic);
  const relicsHost = altarWrap.querySelector('#vcFusedRelicsHost');
  for (const fDef of fusedDefs) {
    const done = Array.isArray(sf.fusedRelics) && sf.fusedRelics.includes(fDef.id);
    const hasReqs = (fDef.requires || []).every(r => ownedEq.has(r));
    const u = pxUrl(g, fDef.requires?.[0] || 'spirit_stone');
    const isSel = ui._vcFusionSel?.kind === 'relic' && ui._vcFusionSel?.id === fDef.id;
    const node = document.createElement('div');
    node.className = `v6-vault-orb ${done ? 'done' : hasReqs ? 'ready' : 'available'} ${isSel ? 'selected' : ''}`;
    node.innerHTML = `
      <div class="v6-star-medallion">
        <div class="v6-star-ring"></div>
        ${u ? `<img class="v6-star-icon" src="${u}" alt="" draggable="false" />` : '<span class="v6-star-glyph">宝</span>'}
        <span class="v6-star-cost-badge">${done ? '大成' : hasReqs ? '可炼' : '缺宝'}</span>
      </div>
      <div class="v6-star-label">${esc(ui, fDef.name)}</div>
    `;
    node.addEventListener('click', () => {
      ui._vcFusionSel = { kind: 'relic', id: fDef.id };
      ui.renderModal?.();
    });
    relicsHost.appendChild(node);
  }
  shell.appendChild(altarWrap);

  const dock = document.createElement('div');
  dock.className = 'v6-tech-inspector-dock';

  if (ui._vcFusionSel?.kind === 'relic') {
    const fDef = SandboxFusion.FUSED_RELIC_DEFS?.[ui._vcFusionSel.id] || fusedDefs[0];
    if (fDef) {
      const done = sf.fusedRelics.includes(fDef.id);
      const hasReqs = (fDef.requires || []).every(r => ownedEq.has(r));
      const reqPills = (fDef.requires || []).map(rid => {
        const ok = ownedEq.has(rid);
        return `<span class="v6-unlock-pill ${ok ? 'ok' : 'lack'}">法宝：${esc(ui, EQUIPMENT.relics?.[rid]?.name || rid)} (${ok ? '已藏' : '未获'})</span>`;
      }).join('');
      dock.innerHTML = `
        <div class="v6-dock-emblem ${done ? 'done' : 'avail'}"><span>圣</span></div>
        <div class="v6-dock-main">
          <div class="v6-dock-title-row"><b>${esc(ui, fDef.name)}</b><span class="v6-dock-era-tag">${done ? '常驻神威生效中' : '复合本命圣器'}</span></div>
          <div class="v6-dock-desc">${esc(ui, fDef.desc || '')}</div>
          <div class="v6-dock-unlock-strip">${reqPills}${costPillsHtml(ui, g, fDef.cost)}</div>
        </div>
        <div class="v6-dock-action">
          <button type="button" class="${done ? 'btn-secondary' : 'btn-primary btn-gold'} btn-sm" id="vcDoFuseRelicBtn" ${done || !hasReqs ? 'disabled' : ''}>
            ${done ? '已合炼大成' : hasReqs ? '立即合炼圣器' : '缺少前置法宝'}
          </button>
        </div>
      `;
      dock.querySelector('#vcDoFuseRelicBtn')?.addEventListener('click', () => {
        dispatchOrRun(
          g,
          'fusion:fuse_relic',
          { fusedId: fDef.id },
          () => SandboxFusion.fuseRelic(g, fDef.id),
          (res) => {
            if (!res?.ok) g.toast?.('合炼材料或前置法宝不足', 'warn');
            CoreOverhaul.reconcilePocketAndStorage(g);
            ui.renderModal?.();
          }
        );
      });
    }
  } else {
    const tid = ui._vcFusionSel?.id || 'tool_pick';
    const tier = SandboxFusion.getToolTier(g, tid);
    const curDef = SandboxFusion.TOOL_TIER_DEFS?.[tier] || {};
    const nextDef = SandboxFusion.TOOL_TIER_DEFS?.[tier + 1] || null;
    const curRune = SandboxFusion.getToolRune(g, tid);
    const u = pxUrl(g, `${tid}_t${Math.max(0, Math.min(3, tier - 1))}`) || pxUrl(g, tid);

    dock.innerHTML = `
      <div class="v6-dock-emblem ${tier >= 3 ? 'done' : 'avail'}">${u ? `<img src="${u}" alt="" draggable="false" />` : '<span>具</span>'}</div>
      <div class="v6-dock-main">
        <div class="v6-dock-title-row">
          <b>${esc(ui, SandboxFusion.getToolDisplayName(g, tid))}</b>
          <span class="v6-dock-era-tag">当前 T${tier} (${esc(ui, curDef.shapeLabel || '1×1')})</span>
          ${curRune ? `<span class="v6-unlock-pill ok">已刻：${esc(ui, curRune.name)}</span>` : ''}
        </div>
        <div class="v6-dock-desc">${esc(ui, curDef.desc || '')}</div>
        <div class="v6-dock-unlock-strip">
          ${nextDef ? costPillsHtml(ui, g, nextDef.cost) : '<span class="v6-unlock-pill ok">已达紫金灵器 3×3 最高阶</span>'}
        </div>
      </div>
      <div class="v6-dock-action" style="min-width:240px;">
        <div style="display:flex;flex-wrap:wrap;justify-content:flex-end;gap:5px;margin-bottom:5px;">
          ${nextDef
            ? `<button type="button" class="btn-primary btn-gold btn-sm" id="vcUpgradeToolBtn">升阶 → ${esc(ui, nextDef.prefix)} (${esc(ui, nextDef.shapeLabel)})</button>`
            : ''}
        </div>
        <div style="display:flex;flex-wrap:wrap;justify-content:flex-end;gap:5px;" id="vcRuneOrbBtns"></div>
      </div>
    `;
    dock.querySelector('#vcUpgradeToolBtn')?.addEventListener('click', () => {
      dispatchOrRun(
        g,
        'fusion:upgrade_tool',
        { toolId: tid },
        () => SandboxFusion.upgradeToolTier(g, tid),
        (res) => {
          if (!res?.ok) g.toast?.('淬炼升阶材料不足', 'warn');
          CoreOverhaul.reconcilePocketAndStorage(g);
          ui.renderModal?.();
        }
      );
    });
    const rHost = dock.querySelector('#vcRuneOrbBtns');
    for (const rDef of Object.values(SandboxFusion.TOOL_RUNE_DEFS || {})) {
      const isAct = curRune?.id === rDef.id;
      const cTxt = Object.entries(rDef.cost || {}).map(([k, v]) => `${ITEMS[k]?.name || k}×${v}`).join(' ');
      const rb = document.createElement('button');
      rb.type = 'button';
      rb.className = `btn-sm ${isAct ? 'btn-primary' : 'btn-secondary'}`;
      rb.disabled = isAct;
      rb.title = `${rDef.name}：${rDef.desc}\n耗材：${cTxt}`;
      rb.textContent = isAct ? `◆ ${rDef.shortName}` : `刻·${rDef.shortName}`;
      rb.addEventListener('click', () => {
        dispatchOrRun(
          g,
          'fusion:engrave_rune',
          { toolId: tid, runeId: rDef.id },
          () => SandboxFusion.engraveToolRune(g, tid, rDef.id),
          (res) => {
            if (!res?.ok) g.toast?.(`铭刻【${rDef.name}】需：${cTxt}`, 'warn');
            CoreOverhaul.reconcilePocketAndStorage(g);
            ui.renderModal?.();
          }
        );
      });
      rHost.appendChild(rb);
    }
  }

  shell.appendChild(dock);
  bodyEl.appendChild(shell);
}

// 百味丹鼎。预览只摆料，开炉时再按个人行囊和仓储位置结算。
function _renderAlchemyCauldronAstrolabe(ui, bodyEl, g) {
  const sf=SandboxFusion.ensureSandboxFusionState(g);
  const formulas=SandboxFusion.ALCHEMY_POT_FORMULAS;
  const sources=SandboxFusion.ALCHEMY_INGREDIENT_TAGS;
  const {field,counts}=cauldronStock(g);
  if (!Array.isArray(ui._alchemyPotSlots) || ui._alchemyPotSlots.length!==4) ui._alchemyPotSlots=Array(4).fill(null);
  const slots=ui._alchemyPotSlots, filled=slots.filter(Boolean);
  const left={...counts}, missing=new Set();
  slots.forEach((id,i)=>{ if(id && !(left[id]-- > 0)) missing.add(i); });
  const plan=filled.length===4 ? SandboxFusion.planAlchemyPot(g,slots) : null;
  const selected=formulas.find(f=>f.id===ui._potGoal);
  const known=id=>sf.discoveredPotFormulas.includes(id);
  const busy=!!ui._potWaiting, showing=ui._vcPotPane==='formulas';
  const labels={grain:'谷物',herb:'草药',meat:'兽肉',fish:'鱼鲜',spirit:'灵韵',sweet:'甜果',cold:'寒冰',rare:'稀世',fuel:'炭火',inedible:'杂料'};
  const name=id=>ITEMS[id]?.name || '灵材';
  const e=t=>esc(ui,String(t));
  const tags=id=>Object.entries(sources[id]||{}).filter(([k])=>labels[k]);
  const desc=id=>tags(id).map(([k,v])=>labels[k]+' '+v).join(' · ');
  const values={};
  for(const id of filled) for(const [k,v] of tags(id)) values[k]=Number(((values[k]||0)+v).toFixed(1));
  const icon=id=>{
    const url=pxUrl(g,id);
    return url?`<img src="${url}" alt="" draggable="false">`:`<b>${e(safeGlyph(name(id)))}</b>`;
  };
  const shell=document.createElement('div');
  shell.className='vc-prescription';
  const redraw=(focus='',keep=false)=>{
    const offset=keep ? shell.querySelector('.pot-shelf')?.scrollTop || 0 : 0;
    ui.renderModal?.();
    const shelf=bodyEl.querySelector('.pot-shelf');
    if(shelf) shelf.scrollTop=offset;
    if(focus) bodyEl.querySelector(focus)?.focus?.({preventScroll:true});
  };
  const tabs=document.createElement('div');
  tabs.className='pot-tabs';
  const available=Object.keys(sources).filter(id=>counts[id]>0);
  const outside=Object.keys(sources).reduce((sum,id)=>sum+Math.max(0,(g.inv?.[id]||0)-counts[id]),0);
  tabs.innerHTML=`
    <button type="button" data-pane="ingredients" aria-pressed="${!showing}">可用灵材 <b>${available.length}</b></button>
    <button type="button" data-pane="formulas" aria-pressed="${showing}">丹膳秘录 <b>${formulas.filter(f=>known(f.id)).length} / ${formulas.length}</b></button>
    <small>${field?'野外仅用行囊'+(outside?' · 仓中 '+outside+' 份未带':''):'近仓 · 行囊与仓储可用'}</small>`;
  for(const button of tabs.querySelectorAll('[data-pane]')) button.addEventListener('click',()=>{
    ui._vcPotPane=button.dataset.pane;
    redraw(`[data-pane="${button.dataset.pane}"]`);
  });
  shell.appendChild(tabs);
  const board=document.createElement('div');
  board.className='pot-board';
  const core=document.createElement('div');
  core.className='pot-hearth';
  const stove=pxUrl(g,'alchemy_stove');
  core.innerHTML=`<div class="pot-wheel"></div>
    ${stove?`<img class="pot-vessel" src="${stove}" alt="四象丹炉" draggable="false">`:''}
    <strong class="pot-level">${filled.length} / 4</strong>`;
  slots.forEach((id,i)=>{
    const btn=document.createElement('button');
    btn.type='button';
    btn.className='pot-slot'+(id?' loaded':'')+(missing.has(i)?' missing':'');
    btn.title=id?`取出${name(id)} · ${desc(id)}`:`鼎位 ${i+1}`;
    btn.setAttribute('aria-label',btn.title);
    btn.disabled=!id||busy;
    btn.innerHTML=id?`${icon(id)}<span>${missing.has(i)?'缺料':e(name(id))}</span>`:`<i>${'一二三四'[i]}</i>`;
    btn.addEventListener('click',()=>{
      slots[i]=null;
      redraw('[data-reagent]');
    });
    core.appendChild(btn);
  });
  const shelf=document.createElement('div');
  shelf.className='pot-shelf';
  if(showing) {
    for(const f of formulas) {
      const learned=known(f.id), btn=document.createElement('button');
      btn.type='button';
      btn.className='pot-token formula'+(learned?' learned':'');
      btn.disabled=busy;
      btn.dataset.formula=f.id;
      btn.setAttribute('aria-pressed',String(selected===f));
      btn.title=learned?'按当前库存选择估值最低的四份灵材，开火才会扣料':f.hint;
      btn.innerHTML=`<span>${icon(f.outItem)}<small>×${f.outQty}</small></span><b>${e(name(f.outItem))}</b><small>${learned?'按方摆料':'看配伍'}</small>`;
      btn.addEventListener('click',()=>{
        ui._potGoal=f.id;
        ui._vcPotPane='ingredients';
        if(learned) {
          const suggested=suggestKnownFormula(g,f.id);
          if(suggested) ui._alchemyPotSlots=suggested;
          else g.toast?.('可用灵材配不齐此方，已保留原鼎位','warn');
        }
        redraw('[data-reagent]');
      });
      shelf.appendChild(btn);
    }
  } else {
    for(const id of available) {
      const n=Math.max(0,left[id]), canAdd=n>0 && filled.length<4 && !busy;
      const preview=canAdd && filled.length===3 ? SandboxFusion.evaluateAlchemyPot([...filled,id]).formula : null;
      const label=name(id);
      const btn=document.createElement('button');
      btn.type='button';
      btn.className='pot-token'+(preview && preview===selected?' match':'');
      btn.dataset.reagent=id;
      btn.setAttribute('aria-disabled',String(!canAdd));
      btn.setAttribute('aria-label',`${label}，剩余 ${n} 份，${desc(id)}${preview?'，可炼出'+name(preview.outItem):''}`);
      btn.title=`${label} · ${desc(id)}${preview?' · 可炼出'+name(preview.outItem)+' ×'+preview.outQty:''}`;
      btn.innerHTML=`<span>${icon(id)}<small>${n>999?'999+':n}</small></span><b>${e(label)}</b>`+
        (preview?`<small class="pot-preview">${icon(preview.outItem)}${e(name(preview.outItem))}</small>`:
          `<small>${tags(id).slice(0,2).map(([k])=>labels[k]).join(' · ')}</small>`);
      btn.addEventListener('click',()=>{
        if(!canAdd||ui._potWaiting) return;
        const next=slots.indexOf(null);
        if(next<0)return;
        slots[next]=id;
        g.audio?.play?.('click');
        redraw(`[data-reagent="${id}"]`,true);
      });
      shelf.appendChild(btn);
    }
    if(!available.length) shelf.innerHTML=`<p>${field?'行囊中没有灵材，回仓取些稻米和鲜肉。':'采些灵芝，或收割灵稻后再来。'}</p>`;
  }
  board.append(core,shelf);
  shell.appendChild(board);
  const hint=document.createElement('div');
  hint.className='pot-current';
  hint.innerHTML=Object.keys(values).length
    ? Object.entries(values).map(([k,v])=>`<span class="${k}">${labels[k]} <b>${v}</b></span>`).join('')
    : `<span>${showing?'点选丹方看配伍，已悟的丹方可按现有灵材摆料。':'点选灵材入鼎，点击鼎位取回。开火前不扣料。'}</span>`;
  shell.appendChild(hint);
  const res=plan?.formula;
  const previous=!filled.length && !selected && ui._potReceipt;
  const result=previous?.outItem || res?.outItem || selected?.outItem;
  const message=missing.size?'灵材已不足，请取出标红的鼎位。':plan?.reason==='slots_full'?'行囊没有空格装成品，先腾一格。':
    selected&&selected!==res?`目标 ${name(selected.outItem)} · ${selected.hint}`:
    res?.outItem==='fertilizer'?'此炉会沤成肥料，珍贵食材也将一并消耗。':
    selected?selected.hint:
    previous?'上炉配伍已记下。重装时只放入现有灵材。':
    res?ITEMS[result]?.desc:
    filled.length===3?'每味灵材下方显示投入后可炼出的成品。':'在丹膳秘录选择目标，查看需要的灵性与分量。';
  const title=previous?`上炉所得 · ${name(result)} ×${previous.outQty}`:res?`可炼出 ${name(result)} ×${res.outQty}`:
    selected?name(result):`还需 ${4-filled.length} 份灵材`;
  const dock=document.createElement('div');
  dock.className='pot-dock';
  dock.innerHTML=`
    ${result?icon(result):`<span class="pot-mark">${filled.length}</span>`}
    <div aria-live="polite"><b>${e(title)}</b>
      ${selected?'<button type="button" class="pot-unpin">取消目标</button>':''}
      <p>${e(message||'')}</p>
    </div>
    <div class="pot-actions">
      <button type="button" class="btn-secondary btn-sm" id="vcPotClearBtn" ${!filled.length||busy?'disabled':''}>清空</button>
      <button type="button" class="btn-secondary btn-sm" id="vcPotRepeatBtn" ${!ui._lastAlchemyPotSlots||busy?'disabled':''}>重装上炉</button>
      <button type="button" class="btn-primary btn-gold btn-sm" id="vcPotBrewBtn" ${!plan?.ok||busy?'disabled':''}>${busy?'等候开炉':'开火炼鼎'}</button>
    </div>`;
  dock.querySelector('.pot-unpin')?.addEventListener('click',()=>{ui._potGoal=null;redraw();});
  dock.querySelector('#vcPotClearBtn').addEventListener('click',()=>{
    ui._alchemyPotSlots=Array(4).fill(null);
    ui._potReceipt=null;
    redraw('[data-reagent]');
  });
  dock.querySelector('#vcPotRepeatBtn').addEventListener('click',()=>{
    const {counts:current}=cauldronStock(g);
    ui._alchemyPotSlots=ui._lastAlchemyPotSlots.map(id=>current[id]-- >0?id:null);
    ui._vcPotPane='ingredients';
    ui._potGoal=null;
    if(ui._alchemyPotSlots.includes(null)) g.toast?.('材料不足，只重装了尚有余量的鼎位','warn');
    redraw('[data-reagent]');
  });
  dock.querySelector('#vcPotBrewBtn').addEventListener('click',()=>{
    if(ui._potWaiting||!plan?.ok) return;
    const snap=[...slots];
    const finish=r=>{
      ui._potWaiting=false;
      if(r?.ok) {
        evaluateTutorial(g);
        ui._lastAlchemyPotSlots=snap;
        ui._alchemyPotSlots=Array(4).fill(null);
        ui._potReceipt={outItem:r.outItem,outQty:r.outQty};
        ui._potGoal=null;
        ui._vcPotPane='ingredients';
      } else g.toast?.(r?.reason==='slots_full'?'行囊没有空格装成品':'未能开炉，请核对可用灵材','warn');
      if(ui.currentModal==='craft'&&ui.currentTab==='alchemy_pot') redraw(r?.ok?'#vcPotRepeatBtn':'[data-reagent]');
    };
    ui._potWaiting=true;
    const r=CoreRegistry.dispatchNetCommand(g,'fusion:brew_alchemy',{slotItemIds:snap},{onAck:finish});
    if(!r?.pending) finish(r); else redraw();
  });
  shell.appendChild(dock);
  bodyEl.appendChild(shell);
}

// ── 4D. 废土改装：主手神兵星枢 + 战术配件槽圆徽 + 废料静音拆解圆徽 + 改装检视舱 ──
function _renderWeaponModdingAstrolabe(ui, bodyEl, g) {
  const sum = ScavengeMod.getScavengeModSummary?.(g);
  if (!sum) {
    bodyEl.innerHTML = '<div class="v6-empty-hint">废墟拆解与神兵改装模块暂未激活</div>';
    return;
  }

  const curWepId = sum.weaponId || g.player?.weapon || 'wood_sword';
  const wepDef = EQUIPMENT.weapons?.[curWepId] || { id: curWepId, name: curWepId, type: 'melee' };
  const wepType = wepDef.type || (wepDef.ranged ? 'ranged' : 'melee');
  const mods = sum.weaponModifiers || {};
  const mag = sum.magazine;
  const equippedIds = new Set((sum.equippedMods || []).map(m => m?.id).filter(Boolean));
  const modDefs = Object.values(ScavengeMod.WEAPON_MOD_DEFS || {});
  const disEntries = Object.entries(ScavengeMod.DISASSEMBLE_RECIPES || {}).filter(([, sp]) => sp.reqQty);

  if (!ui._vcModSel) ui._vcModSel = { kind: 'mod', id: modDefs[0]?.id };

  const shell = document.createElement('div');
  shell.className = 'v6-constellation-shell';

  const reserveAmmo = CoreOverhaul.accessibleUnits(g, 'ammo');
  const topBar = document.createElement('div');
  topBar.className = 'v6-astrolabe-topbar';
  topBar.innerHTML = `
    <div class="v6-astro-era-pill">
      <span class="v6-astro-orb"></span>
      <span>神兵改装星枢：<b>${esc(ui, wepDef.name)}</b> · 声波 ×${(mods.noiseMult || 1).toFixed(2)}${mods.critBonus > 0 ? ` · 暴击+${Math.round(mods.critBonus * 100)}%` : ''}</span>
      ${mag ? `<span class="v6-astro-progress">弹匣 ${mag.loaded}/${mag.capacity} · 备弹 ${reserveAmmo}</span>` : ''}
    </div>
    <div style="display:flex;gap:6px;">
      ${mag ? `<button type="button" class="btn-primary btn-sm" id="vcReloadMagBtn" ${mag.loaded >= mag.capacity || reserveAmmo <= 0 ? 'disabled' : ''}>立即换弹</button>` : ''}
      <button type="button" class="btn-secondary btn-sm" id="vcSwitchWepBtn">切换神兵</button>
    </div>
  `;
  topBar.querySelector('#vcReloadMagBtn')?.addEventListener('click', () => {
    ScavengeMod.reloadWeapon?.(g, curWepId);
    CoreOverhaul.reconcilePocketAndStorage(g);
    ui.renderModal?.();
  });
  topBar.querySelector('#vcSwitchWepBtn')?.addEventListener('click', () => ui.openModal?.('craft', 'weapons'));
  shell.appendChild(topBar);

  const stage = document.createElement('div');
  stage.className = 'v6-medallion-vault-stage';

  // 中央主武器核心圆徽
  const wepUrl = pxUrl(g, curWepId);
  const centerNode = document.createElement('div');
  centerNode.className = 'v6-vault-orb done';
  centerNode.innerHTML = `
    <div class="v6-star-medallion" style="width:66px;height:66px;">
      <div class="v6-star-ring"></div>
      ${wepUrl ? `<img class="v6-star-icon" src="${wepUrl}" alt="" draggable="false" />` : '<span class="v6-star-glyph">兵</span>'}
      <span class="v6-star-cost-badge">主兵</span>
    </div>
    <div class="v6-star-label">${esc(ui, wepDef.name)}</div>
  `;
  stage.appendChild(centerNode);

  // 环绕战术配件槽圆徽
  for (const mDef of modDefs) {
    const installed = equippedIds.has(mDef.id);
    const compat = !mDef.compatTypes || mDef.compatTypes.includes(wepType);
    const cands = [mDef.itemId, ...(mDef.altItemIds || [])].filter(Boolean);
    const have = cands.reduce((a, k) => a + Math.floor(Number(g.inv?.[k]) || 0), 0);
    const u = pxUrl(g, mDef.itemId) || pxUrl(g, 'chip');
    const isSel = ui._vcModSel?.kind === 'mod' && ui._vcModSel?.id === mDef.id;

    const node = document.createElement('div');
    node.className = `v6-vault-orb ${installed ? 'done' : (compat && have > 0) ? 'ready' : compat ? 'available' : 'locked'} ${isSel ? 'selected' : ''}`;
    node.innerHTML = `
      <div class="v6-star-medallion">
        <div class="v6-star-ring"></div>
        ${u ? `<img class="v6-star-icon" src="${u}" alt="" draggable="false" />` : '<span class="v6-star-glyph">改</span>'}
        <span class="v6-star-cost-badge">${installed ? '已装' : !compat ? '不适' : `×${have}`}</span>
      </div>
      <div class="v6-star-label">${esc(ui, mDef.name)}</div>
    `;
    node.addEventListener('click', () => {
      ui._vcModSel = { kind: 'mod', id: mDef.id };
      ui.renderModal?.();
    });
    stage.appendChild(node);
  }

  // 可拆解废料与旧世残件圆徽
  for (const [itemKey, spec] of disEntries) {
    const have = Math.floor(Number(g.inv?.[itemKey]) || 0);
    const canDo = have >= spec.reqQty || Boolean(g._devGodMode);
    const u = pxUrl(g, itemKey);
    const isSel = ui._vcModSel?.kind === 'salvage' && ui._vcModSel?.id === itemKey;
    const node = document.createElement('div');
    node.className = `v6-vault-orb ${canDo ? 'ready' : 'available'} ${isSel ? 'selected' : ''}`;
    node.innerHTML = `
      <div class="v6-star-medallion">
        <div class="v6-star-ring"></div>
        ${u ? `<img class="v6-star-icon" src="${u}" alt="" draggable="false" />` : '<span class="v6-star-glyph">拆</span>'}
        <span class="v6-star-cost-badge">${have}/${spec.reqQty}</span>
      </div>
      <div class="v6-star-label">拆·${esc(ui, spec.label || ITEMS[itemKey]?.name || itemKey)}</div>
    `;
    node.addEventListener('click', () => {
      ui._vcModSel = { kind: 'salvage', id: itemKey };
      ui.renderModal?.();
    });
    stage.appendChild(node);
  }
  shell.appendChild(stage);

  const dock = document.createElement('div');
  dock.className = 'v6-tech-inspector-dock';

  if (ui._vcModSel?.kind === 'salvage') {
    const itemKey = ui._vcModSel.id;
    const spec = ScavengeMod.DISASSEMBLE_RECIPES?.[itemKey];
    if (spec) {
      const have = Math.floor(Number(g.inv?.[itemKey]) || 0);
      const canDo = have >= spec.reqQty || Boolean(g._devGodMode);
      const u = pxUrl(g, itemKey);
      const yieldsTxt = (spec.yields || []).map(([pid, q, fb]) => `${ITEMS[pid]?.name || ITEMS[fb]?.name || pid}×${q}`).join(' · ');
      dock.innerHTML = `
        <div class="v6-dock-emblem avail">${u ? `<img src="${u}" alt="" draggable="false" />` : '<span>拆</span>'}</div>
        <div class="v6-dock-main">
          <div class="v6-dock-title-row"><b>废料拆解：${esc(ui, spec.label)}</b><span class="v6-unlock-pill ${canDo ? 'ok' : 'lack'}">持有 ${have} / 需 ${spec.reqQty}</span></div>
          <div class="v6-dock-desc">拆解可得：${esc(ui, yieldsTxt)} · 手工声波 ${spec.noise}px / 电动声波 ${spec.powerNoise}px</div>
        </div>
        <div class="v6-dock-action">
          <div style="display:flex;gap:5px;">
            <button type="button" class="btn-primary btn-gold btn-sm" id="vcSalvageQuiet" ${!canDo ? 'disabled' : ''}>手工静音拆解</button>
            <button type="button" class="btn-secondary btn-sm" id="vcSalvagePower" ${!canDo ? 'disabled' : ''}>电动高速拆解</button>
          </div>
        </div>
      `;
      dock.querySelector('#vcSalvageQuiet')?.addEventListener('click', () => {
        ScavengeMod.disassembleTarget?.(g, { kind: 'item', itemId: itemKey }, { mode: 'manual' });
        CoreOverhaul.reconcilePocketAndStorage(g);
        ui.renderModal?.();
      });
      dock.querySelector('#vcSalvagePower')?.addEventListener('click', () => {
        ScavengeMod.disassembleTarget?.(g, { kind: 'item', itemId: itemKey }, { mode: 'power' });
        CoreOverhaul.reconcilePocketAndStorage(g);
        ui.renderModal?.();
      });
    }
  } else {
    const mDef = ScavengeMod.WEAPON_MOD_DEFS?.[ui._vcModSel?.id] || modDefs[0];
    if (mDef) {
      const installed = equippedIds.has(mDef.id);
      const compat = !mDef.compatTypes || mDef.compatTypes.includes(wepType);
      const cands = [mDef.itemId, ...(mDef.altItemIds || [])].filter(Boolean);
      const have = cands.reduce((a, k) => a + Math.floor(Number(g.inv?.[k]) || 0), 0);
      const u = pxUrl(g, mDef.itemId) || pxUrl(g, 'chip');
      dock.innerHTML = `
        <div class="v6-dock-emblem ${installed ? 'done' : 'avail'}">${u ? `<img src="${u}" alt="" draggable="false" />` : '<span>改</span>'}</div>
        <div class="v6-dock-main">
          <div class="v6-dock-title-row">
            <b>${esc(ui, mDef.name)}</b>
            <span class="v6-dock-era-tag">${installed ? '已装配于当前神兵' : compat ? `库存 ×${have}` : '当前武器类型不兼容'}</span>
          </div>
          <div class="v6-dock-desc">${esc(ui, mDef.desc || '')}</div>
        </div>
        <div class="v6-dock-action">
          ${installed
            ? '<button type="button" class="btn-danger btn-sm" id="vcModUninstallBtn">卸下配件 (返还行囊)</button>'
            : `<button type="button" class="btn-primary btn-gold btn-sm" id="vcModInstallBtn" ${!compat || (have <= 0 && !g._devGodMode) ? 'disabled' : ''}>${!compat ? '槽位不兼容' : (have > 0 || g._devGodMode) ? '安装至当前神兵' : '缺少配件库存'}</button>`}
        </div>
      `;
      dock.querySelector('#vcModUninstallBtn')?.addEventListener('click', () => {
        ScavengeMod.removeWeaponMod?.(g, curWepId, mDef.id);
        CoreOverhaul.reconcilePocketAndStorage(g);
        ui.renderModal?.();
      });
      dock.querySelector('#vcModInstallBtn')?.addEventListener('click', () => {
        ScavengeMod.installWeaponMod?.(g, curWepId, mDef.id);
        CoreOverhaul.reconcilePocketAndStorage(g);
        ui.renderModal?.();
      });
    }
  }

  shell.appendChild(dock);
  bodyEl.appendChild(shell);
}

// ── 4E. 宗门工单：内务轮值星栏 + 现役自动工单圆徽 + 配方选单圆徽 + 工单配置检视舱 ──
function _renderWorkBillsAstrolabe(ui, bodyEl, g) {
  const sf = SandboxFusion.ensureSandboxFusionState(g);
  const bills = Array.isArray(sf.bills) ? sf.bills : [];
  const unlockedRecipes = RECIPES.filter(r => {
    if (r.reqTech && !g.hasTech?.(r.reqTech) && !g._devGodMode) return false;
    if (r.minUnlock && !g.isUnlocked?.(r.minUnlock) && !g._devGodMode) return false;
    if (String(r.id || '').startsWith('study_')) return false;
    const outKeys = Object.keys(r.out || {});
    return outKeys.length > 0 && outKeys.every(k => ITEMS[k]?.cat !== 'currency');
  });

  if (!ui._vcBillSel) {
    ui._vcBillSel = bills.length > 0
      ? { kind: 'bill', id: bills[0].id }
      : { kind: 'recipe', id: unlockedRecipes[0]?.id || null };
  }

  const onDuty = SandboxFusion.isStewarding?.(g);
  const watch = SandboxFusion.getNightWatch?.(g);

  const shell = document.createElement('div');
  shell.className = 'v6-constellation-shell';

  const topBar = document.createElement('div');
  topBar.className = 'v6-astrolabe-topbar';
  topBar.innerHTML = `
    <div class="v6-astro-era-pill">
      <span class="v6-astro-orb"></span>
      <span>宗门自动排产星阵：生效工单 <b>${bills.length}</b> 项 · 累计成单 <b>${sf.stats?.billsFulfilled || 0}</b> 次</span>
      <span class="v6-astro-progress">内务轮值：${!onDuty ? '待授命' : (watch ? `当值·${esc(ui, watch.name)}` : '自动巡检中')}</span>
    </div>
    <button type="button" class="${onDuty ? 'btn-secondary' : 'btn-primary btn-gold'} btn-sm" id="vcStewardToggleBtn">
      ${onDuty ? '收回内务轮值' : '托付内务轮值'}
    </button>
  `;
  topBar.querySelector('#vcStewardToggleBtn')?.addEventListener('click', () => {
    if (!SandboxFusion.setStewardship?.(g, !onDuty)) g.toast?.('内务须由掌门亲授', 'warn');
    ui.renderModal?.();
  });
  shell.appendChild(topBar);

  const stage = document.createElement('div');
  stage.className = 'v6-medallion-vault-stage';

  // 先渲染生效中的现役工单圆徽
  for (const bill of bills) {
    const rec = RECIPES.find(r => r.id === bill.recipeId);
    const outId = rec ? (Object.keys(rec.out || {}).find(k => !isCurrencyItem(k)) || Object.keys(rec.out || {})[0]) : '';
    const u = pxUrl(g, outId);
    const curStock = Math.floor(Number(g.inv?.[outId]) || 0);
    const isSel = ui._vcBillSel?.kind === 'bill' && ui._vcBillSel?.id === bill.id;
    const badge = !bill.enabled ? '暂停' : bill.mode === 'until' ? `${curStock}/${bill.target}` : `余${bill.remaining}`;

    const node = document.createElement('div');
    node.className = `v6-vault-orb ${bill.enabled ? 'done' : 'available'} ${isSel ? 'selected' : ''}`;
    node.innerHTML = `
      <div class="v6-star-medallion">
        <div class="v6-star-ring"></div>
        ${u ? `<img class="v6-star-icon" src="${u}" alt="" draggable="false" />` : '<span class="v6-star-glyph">单</span>'}
        <span class="v6-star-cost-badge">${esc(ui, badge)}</span>
      </div>
      <div class="v6-star-label">◆ ${esc(ui, rec?.name || bill.recipeId)}</div>
      <div style="font-size:9.5px;color:#fde68a;">${bill.mode === 'until' ? `维持至 ${bill.target}` : `炼制 ${bill.target} 次`}</div>
    `;
    node.addEventListener('click', () => {
      ui._vcBillSel = { kind: 'bill', id: bill.id };
      ui.renderModal?.();
    });
    stage.appendChild(node);
  }

  // 再渲染可下达新工单的配方选单圆徽
  for (const r of unlockedRecipes) {
    const outId = Object.keys(r.out || {}).find(k => !isCurrencyItem(k)) || Object.keys(r.out || {})[0];
    const u = pxUrl(g, outId);
    const curStock = Math.floor(Number(g.inv?.[outId]) || 0);
    const isSel = ui._vcBillSel?.kind === 'recipe' && ui._vcBillSel?.id === r.id;
    const node = document.createElement('div');
    node.className = `v6-vault-orb ready ${isSel ? 'selected' : ''}`;
    node.innerHTML = `
      <div class="v6-star-medallion">
        <div class="v6-star-ring"></div>
        ${u ? `<img class="v6-star-icon" src="${u}" alt="" draggable="false" />` : '<span class="v6-star-glyph">方</span>'}
        <span class="v6-star-cost-badge">存${curStock}</span>
      </div>
      <div class="v6-star-label">+ ${esc(ui, r.name)}</div>
    `;
    node.addEventListener('click', () => {
      ui._vcBillSel = { kind: 'recipe', id: r.id };
      ui.renderModal?.();
    });
    stage.appendChild(node);
  }
  shell.appendChild(stage);

  // 底部工单配置检视舱
  const dock = document.createElement('div');
  dock.className = 'v6-tech-inspector-dock';

  if (ui._vcBillSel?.kind === 'bill') {
    const bill = bills.find(b => b.id === ui._vcBillSel.id);
    if (bill) {
      const rec = RECIPES.find(r => r.id === bill.recipeId);
      const outId = rec ? Object.keys(rec.out || {})[0] : '';
      const u = pxUrl(g, outId);
      const diag = SandboxFusion.getWorkBillStatus?.(g, bill) || { text: '就绪', color: '#4ade80' };
      const applyPatch = (patch) => {
        dispatchOrRun(
          g,
          'fusion:update_bill',
          { billId: bill.id, patch },
          () => SandboxFusion.updateWorkBill(g, bill.id, patch),
          () => ui.renderModal?.()
        );
      };
      dock.innerHTML = `
        <div class="v6-dock-emblem done">${u ? `<img src="${u}" alt="" draggable="false" />` : '<span>单</span>'}</div>
        <div class="v6-dock-main">
          <div class="v6-dock-title-row">
            <b>现役工单：${esc(ui, rec?.name || bill.recipeId)}</b>
            <span class="v6-dock-era-tag" style="color:${diag.color}">${esc(ui, diag.text)}</span>
          </div>
          <div class="v6-dock-desc">
            ${bill.mode === 'until'
              ? `当【${esc(ui, ITEMS[outId]?.name || outId)}】库存低于 ${bill.target} 时，门人每 5 秒自动按单补炼`
              : `限量排产工单：剩余 ${bill.remaining} / ${bill.target} 次`}
          </div>
          <div class="v6-dock-unlock-strip">${costPillsHtml(ui, g, rec?.in)}</div>
        </div>
        <div class="v6-dock-action">
          <div style="display:flex;flex-wrap:wrap;gap:5px;">
            <button type="button" class="btn-secondary btn-sm" id="vcBillM5">-5</button>
            <button type="button" class="btn-secondary btn-sm" id="vcBillP5">+5</button>
            <button type="button" class="btn-secondary btn-sm" id="vcBillToggle">${bill.enabled ? '暂停工单' : '恢复工单'}</button>
            <button type="button" class="btn-danger btn-sm" id="vcBillDel">撤销</button>
          </div>
        </div>
      `;
      dock.querySelector('#vcBillM5')?.addEventListener('click', () => applyPatch({ target: Math.max(1, bill.target - 5) }));
      dock.querySelector('#vcBillP5')?.addEventListener('click', () => applyPatch({ target: Math.min(999, bill.target + 5) }));
      dock.querySelector('#vcBillToggle')?.addEventListener('click', () => applyPatch({ enabled: !bill.enabled }));
      dock.querySelector('#vcBillDel')?.addEventListener('click', () => {
        dispatchOrRun(
          g,
          'fusion:remove_bill',
          { billId: bill.id },
          () => SandboxFusion.removeWorkBill(g, bill.id),
          () => { ui._vcBillSel = null; ui.renderModal?.(); }
        );
      });
    }
  } else {
    const rec = unlockedRecipes.find(r => r.id === ui._vcBillSel?.id) || unlockedRecipes[0];
    if (rec) {
      const outId = Object.keys(rec.out || {})[0];
      const u = pxUrl(g, outId);
      if (!ui._vcNewBillMode) ui._vcNewBillMode = 'until';
      if (!ui._vcNewBillTarget) ui._vcNewBillTarget = 12;
      dock.innerHTML = `
        <div class="v6-dock-emblem avail">${u ? `<img src="${u}" alt="" draggable="false" />` : '<span>方</span>'}</div>
        <div class="v6-dock-main">
          <div class="v6-dock-title-row">
            <b>新建排产工单：${esc(ui, rec.name)}</b>
            <span class="v6-dock-era-tag">当前库存 ×${Math.floor(Number(g.inv?.[outId]) || 0)}</span>
          </div>
          <div class="v6-dock-unlock-strip">${costPillsHtml(ui, g, rec.in)}</div>
        </div>
        <div class="v6-dock-action">
          <div style="display:flex;flex-wrap:wrap;align-items:center;justify-content:flex-end;gap:5px;">
            <select id="vcNewBillModeSel" class="vc-search-input" style="width:116px;">
              <option value="until" ${ui._vcNewBillMode === 'until' ? 'selected' : ''}>维持库存至 N</option>
              <option value="count" ${ui._vcNewBillMode === 'count' ? 'selected' : ''}>制作 N 次</option>
            </select>
            <input type="number" id="vcNewBillQtyInp" class="vc-search-input" style="width:62px;" min="1" max="999" value="${ui._vcNewBillTarget}" />
            <button type="button" class="btn-primary btn-gold btn-sm" id="vcCreateBillBtn">下达工单</button>
          </div>
        </div>
      `;
      dock.querySelector('#vcCreateBillBtn')?.addEventListener('click', () => {
        const modeVal = dock.querySelector('#vcNewBillModeSel')?.value || 'until';
        const tgtVal = Math.max(1, Math.min(999, Math.floor(Number(dock.querySelector('#vcNewBillQtyInp')?.value) || 12)));
        ui._vcNewBillMode = modeVal;
        ui._vcNewBillTarget = tgtVal;
        dispatchOrRun(
          g,
          'fusion:add_bill',
          { recipeId: rec.id, mode: modeVal, target: tgtVal },
          () => SandboxFusion.addWorkBill(g, rec.id, { mode: modeVal, target: tgtVal }),
          (res) => {
            if (res?.ok) {
              g.toast?.(`已下达【${rec.name}】工单${res.bill?.shared ? '，原料和产物使用共享金库' : ''}`, 'good');
              if (res.bill?.id) ui._vcBillSel = { kind: 'bill', id: res.bill.id };
            } else g.toast?.('工单数量已达上限或条件未满足', 'warn');
            ui.renderModal?.();
          }
        );
      });
    } else {
      dock.innerHTML = '<div class="v6-empty-hint">暂无可排产配方</div>';
    }
  }

  shell.appendChild(dock);
  bodyEl.appendChild(shell);
}

// =========================================================================
// 5. [存读档中心] 宗门命魂玉简阁 (renderGraphicalSaveCenter)
// =========================================================================
export function renderGraphicalSaveCenter(ui, bodyEl) {
  if (!bodyEl) return;
  const g = ui?.game;
  if (!g) {
    bodyEl.innerHTML = '<div class="v6-empty-hint">存档总枢尚未初始化</div>';
    return;
  }

  ui._saveCenterRenderSeq = (ui._saveCenterRenderSeq || 0) + 1;
  const renderSeq = ui._saveCenterRenderSeq;
  bodyEl.innerHTML = '<div class="v6-empty-hint">正在感应六枚宗门命魂玉简...</div>';

  const seasonNames = ['春', '夏', '秋', '冬'];
  const sourceLabels = {
    steam: '云端同步',
    synced: '本地+服务端双备',
    server: '服务端磁盘',
    local: '本地浏览器',
    backup: '容灾备份',
  };

  const drawTablets = (rawSlots) => {
    if ((ui.currentModal && ui.currentModal !== 'saves') || ui._saveCenterRenderSeq !== renderSeq) return;
    const slots = Array.isArray(rawSlots) ? rawSlots : [];
    bodyEl.innerHTML = '';

    const shell = document.createElement('div');
    shell.className = 'v6-constellation-shell';

    const topBar = document.createElement('div');
    topBar.className = 'v6-astrolabe-topbar';
    const curInfo = g.running
      ? `现世宗门：<b>${esc(ui, g.sectName || '太初天工宗')}</b> · 第 ${Math.max(1, Math.floor(Number(g.year) || 1))} 年 ${seasonNames[g.seasonIdx] || '春'} 第 ${Math.max(1, Math.floor(Number(g.day) || 1))} 日`
      : '标题命魂读取模式 · 可直接唤醒任意玉简或导入本地 JSON 备份';
    topBar.innerHTML = `
      <div class="v6-astro-era-pill">
        <span class="v6-astro-orb"></span>
        <span>${curInfo}</span>
      </div>
      <div style="display:flex;gap:6px;">
        ${g.running ? '<button type="button" class="btn-primary btn-gold btn-sm" id="vcSaveQuickF5">快速刻录 [F5]</button>' : ''}
        <button type="button" class="btn-secondary btn-sm" id="vcSaveRefreshBtn">刷新玉简</button>
      </div>
    `;
    topBar.querySelector('#vcSaveQuickF5')?.addEventListener('click', async () => {
      await g.quickSaveF5?.();
      ui._saveCenterConfirm = null;
      renderGraphicalSaveCenter(ui, bodyEl);
    });
    topBar.querySelector('#vcSaveRefreshBtn')?.addEventListener('click', () => {
      g.audio?.play?.('click');
      ui._saveCenterConfirm = null;
      renderGraphicalSaveCenter(ui, bodyEl);
    });
    shell.appendChild(topBar);

    if (!ui._vcSelectedSaveSlot && slots[0]) {
      const actSlot = slots.find(s => g.running && g.activeSaveSlot === s.slot) || slots.find(s => s.exists) || slots[0];
      ui._vcSelectedSaveSlot = actSlot?.slot;
    }

    const grid = document.createElement('div');
    grid.className = 'vc-jade-tablet-grid';

    for (const s of slots) {
      const isCurrent = Boolean(g.running && g.activeSaveSlot === s.slot);
      const isSel = ui._vcSelectedSaveSlot === s.slot;
      const realmName = s.exists ? (REALMS[s.realm]?.name || `第${(Number(s.realm) || 0) + 1}境`) : '空白命魂';
      const srcTxt = s.exists ? (sourceLabels[s.source] || '本地玉简') : '空置槽位';

      const card = document.createElement('div');
      card.className = `vc-jade-tablet ${s.exists ? '' : 'empty-slot'} ${isCurrent ? 'active-slot' : ''} ${isSel ? 'selected' : ''}`;
      card.dataset.slot = s.slot;

      card.innerHTML = `
        <div class="vc-tablet-top">
          <span class="vc-tablet-crest">◆ ${esc(ui, s.label || `玉简 ${s.slot}`)}</span>
          <span class="vc-realm-seal">${esc(ui, realmName)}</span>
        </div>
        ${s.exists ? `
          <div style="font-size:13px;font-weight:700;color:#f8fafc;">${esc(ui, s.sectName || '无名宗门')}</div>
          <div class="vc-tablet-badges">
            <span class="vc-tablet-pill cyan">第${Math.max(1, Math.floor(Number(s.year) || 1))}年·${seasonNames[s.seasonIdx] || '春'}第${Math.max(1, Math.floor(Number(s.day) || 1))}日</span>
            <span class="vc-tablet-pill gold">${Math.max(0, Math.floor(Number(s.credits) || 0)).toLocaleString()} 灵币</span>
            <span class="vc-tablet-pill">${Math.max(0, Math.floor(Number(s.disciples) || 0))} 门人</span>
            <span class="vc-tablet-pill">${esc(ui, srcTxt)}</span>
            ${isCurrent ? '<span class="vc-tablet-pill gold">当前执掌</span>' : ''}
          </div>
          <div style="font-size:10px;color:#94a3b8;">${s.savedAtText ? `刻录时刻：${esc(ui, s.savedAtText)}` : '本地命魂记录'}</div>
        ` : `
          <div style="font-size:11.5px;color:#64748b;padding:12px 0;">未刻录命魂玉简 · 可将当前进度封入此简或导入外部 JSON 备份</div>
        `}
      `;

      card.addEventListener('click', () => {
        ui._vcSelectedSaveSlot = s.slot;
        drawTablets(slots);
      });

      // 二次确认防误触护栏
      if (ui._saveCenterConfirm && ui._saveCenterConfirm.slot === s.slot) {
        const act = ui._saveCenterConfirm.action;
        const msgMap = {
          save: `确认覆盖【${s.label}】原有存档？`,
          load: `读取【${s.label}】将替换当前未保存进度，确认？`,
          delete: `彻底销毁【${s.label}】存档？不可撤销！`,
        };
        const conf = document.createElement('div');
        conf.className = 'vc-tablet-confirm';
        conf.innerHTML = `
          <span>${esc(ui, msgMap[act] || '确认执行？')}</span>
          <div style="display:flex;gap:4px;">
            <button type="button" class="btn-secondary btn-sm" data-confirm-cancel>取消</button>
            <button type="button" class="${act === 'delete' ? 'btn-danger' : 'btn-primary btn-gold'} btn-sm" data-confirm-ok>确认</button>
          </div>
        `;
        conf.querySelector('[data-confirm-cancel]')?.addEventListener('click', (ev) => {
          ev.stopPropagation();
          ui._saveCenterConfirm = null;
          drawTablets(slots);
        });
        conf.querySelector('[data-confirm-ok]')?.addEventListener('click', async (ev) => {
          ev.stopPropagation();
          const btn = ev.currentTarget;
          if (btn) btn.disabled = true;
          ui._saveCenterConfirm = null;
          if (act === 'save') {
            await g.saveGame?.(s.slot, { auto: false });
            renderGraphicalSaveCenter(ui, bodyEl);
          } else if (act === 'load') {
            ui.closeModal?.();
            await g.loadGame?.(s.slot);
          } else if (act === 'delete') {
            await g.deleteSaveSlot?.(s.slot);
            renderGraphicalSaveCenter(ui, bodyEl);
          }
        });
        card.appendChild(conf);
      }

      const actRow = document.createElement('div');
      actRow.className = 'vc-tablet-actions';

      if (g.running) {
        const bSave = document.createElement('button');
        bSave.type = 'button';
        bSave.className = 'btn-primary btn-gold btn-sm';
        bSave.dataset.saveAction = 'save';
        bSave.textContent = s.exists ? '覆盖存档' : '刻录存档';
        bSave.addEventListener('click', async (ev) => {
          ev.stopPropagation();
          if (s.exists) {
            ui._saveCenterConfirm = { slot: s.slot, action: 'save' };
            drawTablets(slots);
          } else {
            bSave.disabled = true;
            await g.saveGame?.(s.slot, { auto: false });
            renderGraphicalSaveCenter(ui, bodyEl);
          }
        });
        actRow.appendChild(bSave);
      }

      if (s.exists) {
        const bLoad = document.createElement('button');
        bLoad.type = 'button';
        bLoad.className = g.running ? 'btn-secondary btn-sm' : 'btn-primary btn-gold btn-sm';
        bLoad.dataset.saveAction = 'load';
        bLoad.textContent = '读档';
        bLoad.addEventListener('click', async (ev) => {
          ev.stopPropagation();
          if (g.running) {
            ui._saveCenterConfirm = { slot: s.slot, action: 'load' };
            drawTablets(slots);
          } else {
            ui.closeModal?.();
            await g.loadGame?.(s.slot);
          }
        });
        actRow.appendChild(bLoad);

        const bExp = document.createElement('button');
        bExp.type = 'button';
        bExp.className = 'btn-secondary btn-sm';
        bExp.dataset.saveAction = 'export';
        bExp.textContent = '导出 JSON';
        bExp.addEventListener('click', (ev) => {
          ev.stopPropagation();
          g.exportSaveSlotJson?.(s.slot);
        });
        actRow.appendChild(bExp);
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
          const res = await g.importSaveJsonToSlot?.(s.slot, String(reader.result || ''), { switchToSlot: false });
          if (res?.ok) renderGraphicalSaveCenter(ui, bodyEl);
        };
        reader.readAsText(f);
      });
      actRow.appendChild(fileInp);

      const bImp = document.createElement('button');
      bImp.type = 'button';
      bImp.className = 'btn-secondary btn-sm';
      bImp.dataset.saveAction = 'import';
      bImp.textContent = '导入';
      bImp.addEventListener('click', (ev) => {
        ev.stopPropagation();
        fileInp.click();
      });
      actRow.appendChild(bImp);

      if (s.exists) {
        const bDel = document.createElement('button');
        bDel.type = 'button';
        bDel.className = 'btn-danger btn-sm';
        bDel.dataset.saveAction = 'delete';
        bDel.textContent = '删除';
        bDel.addEventListener('click', (ev) => {
          ev.stopPropagation();
          ui._saveCenterConfirm = { slot: s.slot, action: 'delete' };
          drawTablets(slots);
        });
        actRow.appendChild(bDel);
      }

      card.appendChild(actRow);
      grid.appendChild(card);
    }
    shell.appendChild(grid);

    // 底部命魂玉简总检视舱
    const selSlot = slots.find(x => x.slot === ui._vcSelectedSaveSlot) || slots[0];
    const dock = document.createElement('div');
    dock.className = 'v6-tech-inspector-dock';
    const dockU = pxUrl(g, 'spirit_stone');
    dock.innerHTML = `
      <div class="v6-dock-emblem ${selSlot?.exists ? 'done' : 'avail'}">${dockU ? `<img src="${dockU}" alt="" draggable="false" />` : '<span>简</span>'}</div>
      <div class="v6-dock-main">
        <div class="v6-dock-title-row">
          <b>${esc(ui, selSlot ? `${selSlot.label} · ${selSlot.exists ? (selSlot.sectName || '已存宗门') : '空玉简'}` : '命魂玉简阁')}</b>
          <span class="v6-dock-era-tag">${g._isStaticHost ? '浏览器本地存储（建议定期导出 JSON）' : '本地与服务端双路容灾备份'}</span>
        </div>
        <div class="v6-dock-desc">所有玉简均经 Schema 严校验与自动增量迁移保护，导入外部 JSON 不会强行打断当前运行中的世界进度。</div>
      </div>
    `;
    shell.appendChild(dock);
    bodyEl.appendChild(shell);
  };

  Promise.resolve(g.listSaveSlots?.() || []).then(drawTablets).catch(() => {
    if (ui._saveCenterRenderSeq === renderSeq) {
      bodyEl.innerHTML = '<div class="v6-empty-hint">读取存档玉简失败，请关闭窗口后重试</div>';
    }
  });
}

// =========================================================================
// 6. [聚落城邦服务] 九州城邦迎宾殿 (renderGraphicalTownServices)
// =========================================================================
export function renderGraphicalTownServices(ui, bodyEl) {
  if (!bodyEl) return;
  const g = ui?.game;
  const npc = ui?._activeTownNpc;
  if (!g || !npc) {
    bodyEl.innerHTML = '<div class="v6-empty-hint">请先在九州聚落中与城邦执事交谈开启城邦服务</div>';
    return;
  }
  if (!npc.isLeader && npc.role==='citizen') return TownFavorsPanel.renderTrade(ui,bodyEl,npc,pxUrl);
  const submit=(action,titan)=>{
    const payload=TownFavors.servicePayload(g,npc,action,titan);
    return ()=>TownFavors.submitService(g,payload);
  };

  const shell = document.createElement('div');
  shell.className = 'v6-constellation-shell';

  const npcUrl = CharAppearance.getCharacterPortraitDataUrl?.(npc, { dir: 'south' }) || getPortraitDataUrl?.('merchant') || '';
  const heroBar = document.createElement('div');
  heroBar.className = 'vc-town-hero-bar';
  heroBar.innerHTML = `
    <div class="vc-town-npc-left">
      <div class="vc-town-npc-orb">
        ${npcUrl ? `<img src="${npcUrl}" alt="" draggable="false" />` : '<span class="v6-star-glyph">城</span>'}
      </div>
      <div>
        <div style="font-size:15px;font-weight:800;color:#fef08a;">${esc(ui, npc.townName || '九州城邦')} · ${esc(ui, npc.name || '城邦执事')}</div>
        <div class="vc-town-greeting">${esc(ui, npc.greeting || '「远客临门，城中商铺、灵泉客栈与猎妖悬赏榜皆已为您敞开。」')}</div>
      </div>
    </div>
    <div class="v6-sci-wallet" style="border-color:rgba(250,204,21,0.55);color:#fef08a;">
      <span>随身灵币 <b class="mono">${getCredits(g).toLocaleString()}</b></span>
    </div>
  `;
  shell.appendChild(heroBar);
  TownFavorsPanel.appendTownSummary(ui,shell,npc,pxUrl);

  const titans = LivingWorld.getTitanIntelSummary?.(g) || [];
  const healCost = Math.max(0, Number(npc.healCost) || 0);
  const { cost:recCost, specialist } = TownFavors.townHiring(g,npc);

  const services = [
    {
      id: 'svc_trade',
      kind: 'service',
      name: '城邦商铺集市',
      badge: '互市',
      iconKey: 'credits',
      desc: '进入城邦灵市采购四时灵种、矿材、丹药与军备，或出售宗门特产换取灵币。',
      btnLabel: '进入集市交易',
      run: () => ui.openModal?.('market', 'buy', { bypassLock: true }),
    },
    {
      id: 'svc_inn',
      kind: 'service',
      name: '灵泉客栈休整',
      badge: healCost > 0 ? `${healCost}币` : '免费',
      iconKey: 'peach_elixir',
      desc: healCost > 0
        ? `支付 ${healCost} 灵币沐浴灵泉，瞬间回满气血、灵气与道心，并驱散全部流血与尸毒病灶。`
        : '城主礼遇贵客：免费沐浴灵泉回满气血、灵气与道心，并净除流血与尸毒。',
      btnLabel: healCost > 0 ? `休整疗伤 (${healCost}币)` : '免费沐浴休整',
      run: submit('heal'),
    },
    {
      id: 'svc_recruit',
      kind: 'service',
      name: specialist ? '引荐'+specialist.skill : npc.recruitLabel || '招揽城中奇才',
      badge: `${recCost}币`,
      iconKey: 'steel_sword',
      desc: specialist ? specialist.place+'的熟客享八五折，新门人带有'+specialist.skill+'的出身与专长。' : '街坊两户各做一笔买卖，再完成一次合做，就能招揽指定出身的行家，招募价也会打折。',
      btnLabel: `招揽入宗 (${recCost}币)`,
      run: submit('hire'),
    },
    {
      id: 'svc_rumor',
      kind: 'service',
      name: '茶肆九州风闻',
      badge: '秘讯',
      iconKey: 'artisan_green_tea',
      desc: ui._vcTownRumorText || '向往来游侠与行商打听近期荒野天象、古迹秘藏与跨海巨兽的出没方位。',
      btnLabel: '探听最新风闻',
      run: () => {
        const activeTitan = titans.find(t => !t.isDefeated);
        const rumor = activeTitan
          ? `茶肆行商低声相告：「${activeTitan.name}近日在${activeTitan.dir}方约 ${activeTitan.distTiles} 格 (${activeTitan.tx},${activeTitan.ty}) 震荡地脉，讨伐可领 ${activeTitan.bountyCredits} 灵币重赏！」`
          : `茶博士笑道：「四境巨兽皆已被仙长荡平，如今商路畅通，正是兴建巨仓、扩充工坊与冲击更高道境的良机！」`;
        ui._vcTownRumorText = rumor;
        g.addLog?.(`${npc.townName || '城邦'}风闻：${rumor}`, 'info');
        g.audio?.play?.('click');
        ui.renderModal?.();
      },
    },
    ...titans.map(t => ({
      id: `titan_${t.id}`,
      kind: 'titan',
      titan: t,
      name: t.name,
      badge: t.bountyClaimed ? '已领赏' : t.isDefeated ? '可领赏' : `${t.dir}·${t.distTiles}格`,
      iconKey: t.id,
      desc: `${t.desc || '震荡一方山海的跨海巨兽'}（斥候定位：${t.dir}方 ${t.distTiles} 格 · 坐标 ${t.tx},${t.ty} · 讨伐赏金 ${t.bountyCredits} 灵币）`,
    })),
  ];

  if (!ui._vcTownSelId || !services.some(s => s.id === ui._vcTownSelId)) {
    ui._vcTownSelId = services[0].id;
  }

  const stage = document.createElement('div');
  stage.className = 'v6-medallion-vault-stage';
  const dock = document.createElement('div');
  dock.className = 'v6-tech-inspector-dock';

  stage.style.cssText='min-height:0;padding:15px 12px 12px;grid-template-columns:repeat(auto-fit,minmax(92px,1fr));gap:10px 6px';
  stage.setAttribute('aria-label','城邦服务与悬赏');
  dock.setAttribute('aria-live','polite');
  const renderTownDock = (sid) => {
    const item = services.find(s => s.id === sid) || services[0];
    if (!item) return;
    const u = pxUrl(g, item.iconKey);

    if (item.kind === 'titan') {
      const t = item.titan;
      const canClaim = Boolean(t.isDefeated && !t.bountyClaimed);
      dock.innerHTML = `
        <div class="v6-dock-emblem ${canClaim ? 'done' : 'avail'}">${u ? `<img src="${u}" alt="" draggable="false" />` : '<span>讨</span>'}</div>
        <div class="v6-dock-main">
          <div class="v6-dock-title-row">
            <b>巨兽悬赏榜：${esc(ui, t.name)}</b>
            <span class="v6-dock-era-tag">${esc(ui, t.dir)}方 ${t.distTiles} 格 (${t.tx},${t.ty})</span>
            <span class="v6-unlock-pill ${canClaim ? 'ok' : ''}">赏格 ${t.bountyCredits} 灵币</span>
          </div>
          <div class="v6-dock-desc">${esc(ui, item.desc)}</div>
        </div>
        <div class="v6-dock-action">
          <div style="display:flex;gap:5px;">
            <button type="button" class="btn-secondary btn-sm" id="vcLocateTitanBtn">斥候定位</button>
            <button type="button" class="${canClaim ? 'btn-primary btn-gold' : 'btn-secondary'} btn-sm" id="vcClaimTitanBtn" ${!canClaim ? 'disabled' : ''}>
              ${t.bountyClaimed ? '赏金已结清' : canClaim ? `领取赏金 +${t.bountyCredits}币` : '尚待讨伐'}
            </button>
          </div>
        </div>
      `;
      dock.querySelector('#vcLocateTitanBtn')?.addEventListener('click', () => {
        ui.closeModal?.();
        g.panCameraToTile?.(t.tx, t.ty, t.name);
      });
      dock.querySelector('#vcClaimTitanBtn')?.addEventListener('click',submit('bounty',t.id));
      return;
    }

    dock.innerHTML = `
      <div class="v6-dock-emblem avail">${u ? `<img src="${u}" alt="" draggable="false" />` : '<span>城</span>'}</div>
      <div class="v6-dock-main">
        <div class="v6-dock-title-row">
          <b>${esc(ui, item.name)}</b>
          <span class="v6-dock-era-tag">${esc(ui, item.badge)}</span>
        </div>
        <div class="v6-dock-desc">${esc(ui, item.desc)}</div>
      </div>
      <div class="v6-dock-action">
        <button type="button" class="btn-primary btn-gold btn-sm" id="vcRunTownSvcBtn">${esc(ui, item.btnLabel)}</button>
      </div>
    `;
    dock.querySelector('#vcRunTownSvcBtn')?.addEventListener('click', () => item.run());
  };

  for (const s of services) {
    const u = pxUrl(g, s.iconKey);
    const isClaimReady = s.kind === 'titan' && s.titan.isDefeated && !s.titan.bountyClaimed;
    const isDone = s.kind === 'titan' && s.titan.bountyClaimed;
    const node = document.createElement('button');
    node.type='button';
    node.style.cssText='font:inherit;background:transparent;border:0;min-width:0;padding:2px 0';
    node.setAttribute('aria-label',s.name+' · '+s.badge);
    node.setAttribute('aria-pressed',String(ui._vcTownSelId===s.id));
    node.className = `v6-vault-orb ${isClaimReady || isDone ? 'done' : 'ready'} ${ui._vcTownSelId === s.id ? 'selected' : ''}`;
    node.innerHTML = `
      <div class="v6-star-medallion">
        <div class="v6-star-ring"></div>
        ${u ? `<img class="v6-star-icon" src="${u}" alt="" draggable="false" />` : `<span class="v6-star-glyph">${s.kind === 'titan' ? '讨' : '城'}</span>`}
        <span class="v6-star-cost-badge" style="white-space:nowrap;right:50%;transform:translateX(50%);bottom:-6px">${esc(ui, s.badge)}</span>
      </div>
      <div class="v6-star-label" style="margin-top:10px;padding:1px 2px;white-space:normal">${esc(ui, s.titan ? s.name.split('·')[0] : s.name)}</div>
    `;
    node.addEventListener('click', () => {
      const same = ui._vcTownSelId === s.id;
      ui._vcTownSelId = s.id;
      renderTownDock(s.id);
      stage.querySelectorAll('.v6-vault-orb').forEach(el=>{
        el.classList.toggle('selected',el===node);
        el.setAttribute('aria-pressed',String(el===node));
      });
      if (same && s.kind === 'service') s.run();
    });
    node.addEventListener('keydown',event=>{
      if (event.key==='Enter' || event.key===' ') {
        event.stopPropagation();
        if (event.repeat) event.preventDefault();
        return;
      }
      const step=event.key==='ArrowRight'?1:event.key==='ArrowLeft'?-1:0;
      if (!step) return;
      event.preventDefault();
      event.stopPropagation();
      const index=(services.indexOf(s)+step+services.length)%services.length;
      stage.children[index]?.focus();
    });
    stage.appendChild(node);
  }

  renderTownDock(ui._vcTownSelId);
  shell.append(stage, dock);
  bodyEl.appendChild(shell);
}
