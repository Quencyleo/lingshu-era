// 《灵枢纪元》硬朗底中战术指挥栏（456×52px）+ 左下攻城战团摘要微卡
// 100% 原创图标钩子（支持接入 uiIcons.js 并自带极简 crispEdges 内联 SVG 回退，零系统 Emoji，零外部名称）
// 兼容原有 Tab / Z / X / C 快捷键与 #btnRetreatSiege 全军离场入口；局部 [撤退] 严守只退回集结点绝不误触守关胜利。

import { getArmoryStock } from './armory.js';
import { issueOrder, resolveSiegeBreachTarget, hasPassableFortressBreach } from './siegeOrders.js';
import { getUiIconHtml } from './uiIcons.js';
import { tracking as trackSiegeObjective } from './siegeCampaign.js';

export const TACTICAL_ORDERS = Object.freeze([
  {
    kind: 'rally',
    legacyOrder: 'hold',
    label: '集结',
    hotkey: 'Z',
    iconKey: 'order_rally',
    needsTarget: true,
    desc: '选择地面坐标列阵集结并坚守阵位',
  },
  {
    kind: 'charge',
    legacyOrder: 'charge',
    label: '冲锋',
    hotkey: 'X',
    iconKey: 'order_charge',
    needsTarget: false,
    desc: '全军自动推进，遇封闭城门优先破开缺口',
  },
  {
    kind: 'breach',
    legacyOrder: 'breach',
    label: '破门',
    hotkey: 'B',
    iconKey: 'order_breach',
    needsTarget: false,
    desc: '冲车与火炮锁定城门或障碍，自动寻外侧攻击位输出破城伤害',
  },
  {
    kind: 'focus',
    legacyOrder: 'focus',
    label: '集火',
    hotkey: 'F',
    iconKey: 'order_focus',
    needsTarget: true,
    desc: '锁定指定敌军、箭塔、兵营或城门集中火力',
  },
  {
    kind: 'retreat',
    legacyOrder: 'follow',
    label: '撤退',
    hotkey: 'C',
    iconKey: 'order_retreat',
    needsTarget: false,
    desc: '当前战团局部战术撤退至安全集结点，停止主动追击',
  },
]);

// 极简 16×16 锐利硬边内置 SVG 回退（优先由外部 uiIcons.js 注入覆盖，零系统 Emoji！）
const FALLBACK_SVGS = Object.freeze({
  order_rally: '<path d="M3 2h2v12H3V2zm2 1h8l-2 3 2 3H5V3z" fill="#3eb89a"/>',
  order_charge: '<path d="M2 12l7-7h-4V3h8v8h-2V7l-7 7-2-2z" fill="#d4a652"/>',
  order_breach: '<path d="M2 7h7V5l5 3-5 3V9H2V7zm11-5h2v12h-2V2z" fill="#e0a038"/>',
  order_focus: '<path d="M7 1h2v3H7V1zm0 11h2v3H7v-3zM1 7h3v2H1V7zm11 0h3v2h-3V7zM5 5h6v6H5V5zm2 2v2h2V7H7z" fill="#d9534f"/>',
  order_retreat: '<path d="M14 12l-7-7h4V3H3v8h2V7l7 7 2-2z" fill="#8ea3bd"/>',
  ram: '<path d="M2 8h10v3H2V8zm10-1h2v5h-2V7zM4 11h2v2H4v-2zm6 0h2v2h-2v-2z" fill="#d4a652"/>',
  cannon: '<path d="M2 6h9v3H2V6zm9 1h3v1h-3V7zM4 9h3v4H4V9zm5 1h3v3H9v-3z" fill="#e0a038"/>',
  wargear: '<path d="M8 2l5 2v4c0 3.2-2.2 5.4-5 6-2.8-.6-5-2.8-5-6V4l5-2z" fill="#9fb0c8"/>',
  fortress: '<path d="M2 3h3v3h2V3h2v3h2V3h3v11H2V3zm4 6v5h4V9H6z" fill="#c99c4e"/>',
});

let _customIconProvider = null;

export function setTacticalIconProvider(fn) {
  _customIconProvider = typeof fn === 'function' ? fn : null;
}

function _renderIconHtml(iconKey, size = 15, provider = null) {
  const fn = provider || _customIconProvider || getUiIconHtml;
  if (typeof fn === 'function') {
    try {
      const out = fn(iconKey, size, 'tb-ico');
      if (typeof out === 'string' && out.trim()) return out;
    } catch (_) {}
  }
  const body = FALLBACK_SVGS[iconKey] || FALLBACK_SVGS.wargear;
  return `<svg class="tb-ico" width="${size}" height="${size}" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true">${body}</svg>`;
}

function _isAliveUnit(d) {
  return Boolean(d && typeof d === 'object' && !d.dead && Number(d.hp ?? 0) > 0);
}

function _isSiegeEngine(d) {
  return Boolean(d && (d.isSiegeEngine || d.unitClass === 'siege_ram' || d.unitClass === 'siege_cannon'));
}

/**
 * 严格渐进显隐判定：仅在主动攻城、四关守关、或存在征召门人时显现战术指挥栏；启蒙首日绝对隐藏！
 */
export function shouldShowTacticalBar(game) {
  if (!game || typeof game !== 'object') return false;
  if (game.activeLayer === 'siege') return !game.worlds?.siege?.victoryClaimed;
  if (game.passSiege?.active) return true;
  if (Array.isArray(game.disciples)) {
    for (let i = 0; i < game.disciples.length; i++) {
      const d = game.disciples[i];
      if (_isAliveUnit(d) && d.drafted) return true;
    }
  }
  return false;
}

/**
 * 计算左下攻城战团摘要微卡所需的实时数据（纯函数，支持 Node 与浏览器）：
 * - 先锋战团人数、冲车气血、火炮装填状态、总弹药余量、当前锁定目标与破口状态。
 */
export function computeTacticalSummary(game) {
  const activeLayer = game?.activeLayer || 'surface';
  const disciples = Array.isArray(game?.disciples) ? game.disciples : [];
  const fighters = disciples.filter((d) => {
    if (!_isAliveUnit(d)) return false;
    if (d.layer && d.layer !== activeLayer) return false;
    if (activeLayer === 'siege') return d.role === 'soldier' || d.drafted || _isSiegeEngine(d);
    return Boolean(d.drafted || (game?.passSiege?.active && (d.role === 'soldier' || _isSiegeEngine(d))));
  });

  const rams = fighters.filter((d) => d.unitClass === 'siege_ram' || d.engineKind === 'ram');
  const cannons = fighters.filter((d) => d.unitClass === 'siege_cannon' || d.engineKind === 'cannon');
  const armoredCount = fighters.filter((d) => d.loadout?.armor === 'army_armor').length;
  const rifleCount = fighters.filter((d) => d.loadout?.rifle === 'army_rifle').length;

  const primaryRam = rams[0] || null;
  const primaryCannon = cannons[0] || null;
  let carriedAmmo = 0;
  for (let i = 0; i < fighters.length; i++) {
    carriedAmmo += Math.max(0, Math.floor(Number(fighters[i].loadout?.ammo) || 0));
  }
  const stock = getArmoryStock(game);
  const totalAmmo = carriedAmmo + stock.ammo;

  let cannonStatus = '未部署';
  if (primaryCannon) {
    const ammoPerShot = Number(primaryCannon.ammoPerShot) || 2;
    const loadedAmmo = Math.max(0, Math.floor(Number(primaryCannon.loadout?.ammo) || 0));
    if (loadedAmmo < ammoPerShot) cannonStatus = '缺弹待补';
    else if (Number(primaryCannon.atkCd) > 0.05) cannonStatus = `装填 ${Number(primaryCannon.atkCd).toFixed(1)}s`;
    else cannonStatus = '已装填';
  }

  let targetLabel = '自由警戒';
  const lastOrd = game?.lastTacticalOrder || null;
  const activeWithOrder = fighters.find((f) => f.activeOrder?.state === 'active');
  const world = game?.worlds?.[activeLayer] || null;
  let breached = null;

  if (activeLayer === 'siege' && world && !world.victoryClaimed) {
    breached = hasPassableFortressBreach(world).breached;
  }

  if (activeLayer === 'siege' && world?.victoryClaimed) {
    targetLabel = '城防已接管';
  } else if (activeLayer === 'siege' && world?.operation) {
    targetLabel = trackSiegeObjective(game)?.label || '接管城防';
  } else if (activeWithOrder?.activeOrder?.target?.buildingId) {
    const bid = activeWithOrder.activeOrder.target.buildingId;
    targetLabel = bid === 'fortress_gate' ? '西城门' : (bid === 'enemy_barracks' ? '敌方军营' : (bid === 'arrow_turret' || bid === 'tesla_turret' ? '敌方炮塔' : '敌方城防'));
  } else if (lastOrd?.targetSummary) {
    const rawSum = lastOrd.targetSummary;
    targetLabel = rawSum === 'enemy_barracks' ? '敌方军营' : (rawSum === 'fortress_gate' ? '西城门' : (rawSum === 'arrow_turret' || rawSum === 'tesla_turret' ? '敌方炮塔' : rawSum));
  } else if (activeLayer === 'siege' && world) {
    const bTarget = resolveSiegeBreachTarget(world, null);
    if (bTarget) targetLabel = bTarget.id === 'fortress_gate' ? '西城门' : '敌方要塞';
    else targetLabel = '清剿守军';
  } else if (game?.passSiege?.active) {
    targetLabel = '宗门关隘防线';
  }

  return {
    visible: shouldShowTacticalBar(game),
    activeLayer,
    squadCount: fighters.length,
    armoredCount,
    rifleCount,
    ramCount: rams.length,
    ramHp: primaryRam ? Math.round(Number(primaryRam.hp) || 0) : 0,
    ramMaxHp: primaryRam ? Math.round(Number(primaryRam.maxHp) || 380) : 0,
    cannonCount: cannons.length,
    cannonStatus,
    carriedAmmo,
    reserveAmmo: stock.ammo,
    totalAmmo,
    targetLabel,
    breached,
    activeOrderKind: lastOrd?.kind || (game?.squadOrder === 'charge' ? 'charge' : (game?.squadOrder === 'hold' ? 'rally' : null)),
  };
}

/**
 * 紧凑硬朗的底中战术指挥栏（456×52px）+ 左下攻城战团摘要微卡控制器。
 */
export class TacticalBar {
  constructor(opts = {}) {
    this.opts = opts;
    this.iconProvider = typeof opts.getUiIconHtml === 'function' ? opts.getUiIconHtml : null;
    this.rootEl = null;
    this.barEl = null;
    this.summaryEl = null;
    this._btnEls = new Map();
    this._summaryNodes = null;
    this._listeners = [];
    this.activeOrderKind = null;
    this.pendingTargetKind = null;
    this.selectionMode = 'all'; // 'all' | 'engines' | 'infantry'
    this.selectedUnitIds = null;
    this._mounted = false;
    this._lastSig = '';
  }

  mount(parentEl = null, opts = {}) {
    if (typeof document === 'undefined') return this;
    if (opts.getUiIconHtml) this.iconProvider = opts.getUiIconHtml;
    if (opts.onOrder) this.opts.onOrder = opts.onOrder;
    if (opts.onTargetModeChange) this.opts.onTargetModeChange = opts.onTargetModeChange;
    if (opts.onFullSiegeRetreat) this.opts.onFullSiegeRetreat = opts.onFullSiegeRetreat;

    if (this._mounted) this.destroy();

    const host = parentEl || document.getElementById('colonyHudRoot') || document.body;
    this.rootEl = host;

    // 1) 底中战术指挥栏 (#chTacticalBar，456×52px，100% 对齐 colony_hud.css 与 uiIcons.js，零系统 Emoji)
    let bar = document.getElementById('chTacticalBar');
    const createdBar = !bar;
    if (!bar) {
      bar = document.createElement('div');
      bar.id = 'chTacticalBar';
      host.appendChild(bar);
    }
    bar.className = 'ch-tactical-bar hidden';
    bar.dataset.lsTacticalBar = '1';
    bar.innerHTML = '';
    this._createdBar = createdBar;

    for (let i = 0; i < TACTICAL_ORDERS.length; i++) {
      const ord = TACTICAL_ORDERS[i];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ch-tac-btn order-btn';
      btn.dataset.order = ord.legacyOrder;
      btn.dataset.tacOrder = ord.kind;
      btn.dataset.tacticalKind = ord.kind;
      btn.title = `${ord.label} [${ord.hotkey}]：${ord.desc}`;
      btn.innerHTML = `<span class="ch-tac-label">${_renderIconHtml(ord.iconKey, 14, this.iconProvider)}${ord.label}</span><span class="ch-tac-key">${ord.hotkey}</span>`;
      const onClick = (ev) => {
        ev.stopPropagation();
        this._handleButtonClick(ord);
      };
      btn.addEventListener('click', onClick);
      this._listeners.push([btn, 'click', onClick]);
      this._btnEls.set(ord.kind, btn);
      bar.appendChild(btn);
    }

    // 2) 左下攻城战团摘要微卡 (#chSiegeSummary，完全对齐 colony_hud.css，自动避让 #chInspectorCard)
    let sum = document.getElementById('chSiegeSummary');
    const createdSum = !sum;
    if (!sum) {
      sum = document.createElement('div');
      sum.id = 'chSiegeSummary';
      host.appendChild(sum);
    }
    sum.className = 'ch-siege-summary hidden';
    sum.innerHTML = `
      <div class="ch-siege-sum-head">
        <span class="lbl">${_renderIconHtml('fortress', 14, this.iconProvider)}<span data-ts="squadTitle">先锋战团</span></span>
        <span class="val" data-ts="squadCount">0人</span>
      </div>
      <div class="ch-siege-sum-rows">
        <div class="ch-siege-sum-row"><span class="lbl">${_renderIconHtml('ram', 13, this.iconProvider)}冲车</span><span class="val" data-ts="ram">未部署</span></div>
        <div class="ch-siege-sum-row"><span class="lbl">${_renderIconHtml('cannon', 13, this.iconProvider)}火炮</span><span class="val" data-ts="cannon">未部署</span></div>
        <div class="ch-siege-sum-row"><span class="lbl">${_renderIconHtml('ammo', 13, this.iconProvider)}弹药</span><span class="val" data-ts="ammo">0</span></div>
        <div class="ch-siege-sum-row"><span class="lbl">${_renderIconHtml('order_focus', 13, this.iconProvider)}目标</span><span class="val" data-ts="target">自由警戒</span></div>
      </div>
    `;
    this._createdSum = createdSum;

    this.barEl = bar;
    this.summaryEl = sum;
    this._summaryNodes = {
      squadTitle: sum.querySelector('[data-ts="squadTitle"]'),
      squadCount: sum.querySelector('[data-ts="squadCount"]'),
      ram: sum.querySelector('[data-ts="ram"]'),
      cannon: sum.querySelector('[data-ts="cannon"]'),
      ammo: sum.querySelector('[data-ts="ammo"]'),
      target: sum.querySelector('[data-ts="target"]'),
    };
    this._mounted = true;
    return this;
  }

  _handleButtonClick(ord) {
    const game = this._lastGame;
    if (!game) return;
    if (ord.needsTarget) {
      // 集结 / 集火：若开启瞄准模式回调则进入点击选点态，否则立刻就近执行
      if (typeof this.opts.onTargetModeChange === 'function') {
        const nextMode = this.pendingTargetKind === ord.kind ? null : ord.kind;
        this.setPendingTargetMode(nextMode);
        this.opts.onTargetModeChange(nextMode, ord);
        return;
      }
    }
    this.dispatchOrder(game, ord.kind, null);
  }

  setPendingTargetMode(kind) {
    this.pendingTargetKind = kind || null;
    this._syncButtonClasses();
  }

  setActiveOrder(kind) {
    this.activeOrderKind = kind || null;
    this._syncButtonClasses();
  }

  _syncButtonClasses() {
    for (const [k, btn] of this._btnEls.entries()) {
      btn.classList.toggle('active', this.activeOrderKind === k);
      btn.classList.toggle('targeting', this.pendingTargetKind === k);
    }
  }

  _resolveUnitIdsForSelection(game) {
    if (Array.isArray(this.selectedUnitIds) && this.selectedUnitIds.length > 0) {
      return this.selectedUnitIds;
    }
    if (this.selectionMode === 'all' || !Array.isArray(game?.disciples)) return null;
    const layer = game.activeLayer || 'surface';
    const filtered = game.disciples.filter((d) => {
      if (!_isAliveUnit(d)) return false;
      if (d.layer && d.layer !== layer) return false;
      if (this.selectionMode === 'engines') return _isSiegeEngine(d);
      return !_isSiegeEngine(d) && (d.role === 'soldier' || d.drafted);
    });
    return filtered.length > 0 ? filtered.map((d) => d.id) : null;
  }

  dispatchOrder(game, kind, target = null) {
    if (!game) return { ok: false, reason: 'no_game' };
    this.pendingTargetKind = null;
    const unitIds = this._resolveUnitIdsForSelection(game);
    const res = issueOrder(game, {
      battleId: game.siegeBattleId || `${game.activeLayer || 'surface'}_battle`,
      unitIds,
      kind,
      target,
    });
    if (res.ok) {
      this.activeOrderKind = kind;
      this._syncButtonClasses();
      this.opts.onOrder?.(res);
    }
    this.update(game);
    return res;
  }

  /**
   * 地图右键/左键落点回调（用于集结选点、集火点选建筑/敌人、破门点选城门）。
   */
  handleMapClick(game, worldX, worldY, hitInfo = {}) {
    if (!game || !this.pendingTargetKind) return { handled: false };
    const kind = this.pendingTargetKind;
    const target = {
      layer: game.activeLayer || 'surface',
      x: worldX,
      y: worldY,
      tx: hitInfo.tx,
      ty: hitInfo.ty,
      enemyId: hitInfo.enemyId || hitInfo.enemy?.id || null,
      enemy: hitInfo.enemy || null,
    };
    const res = this.dispatchOrder(game, kind, target);
    return { handled: true, result: res };
  }

  /**
   * 快捷键分发：完整保留 Tab（切编组）/ Z（集结）/ X（冲锋）/ C（局部撤退）与 B（破门）/ F（集火）。
   */
  handleKeyDown(game, code) {
    if (!shouldShowTacticalBar(game)) return false;
    if (code === 'Tab') {
      const modes = ['all', 'engines', 'infantry'];
      const nextIdx = (modes.indexOf(this.selectionMode) + 1) % modes.length;
      this.selectionMode = modes[nextIdx];
      this.update(game);
      return true;
    }
    if (code === 'Escape' && this.pendingTargetKind) {
      this.setPendingTargetMode(null);
      this.opts.onTargetModeChange?.(null, null);
      return true;
    }
    if (code === 'KeyZ') {
      this.dispatchOrder(game, 'rally', null);
      return true;
    }
    if (code === 'KeyX') {
      this.dispatchOrder(game, 'charge', null);
      return true;
    }
    if (code === 'KeyB') {
      this.dispatchOrder(game, 'breach', null);
      return true;
    }
    if (code === 'KeyC') {
      this.dispatchOrder(game, 'retreat', null);
      return true;
    }
    return false;
  }

  getSummary(game) {
    return computeTacticalSummary(game);
  }

  /**
   * 低开销差量刷新战术指挥栏与战团摘要微卡（状态签名未变时不触碰 DOM）。
   */
  update(game) {
    this._lastGame = game;
    const sum = computeTacticalSummary(game);
    if (!this._mounted || !this.barEl || !this.summaryEl) return sum;

    this.barEl.classList.toggle('hidden', !sum.visible);
    this.summaryEl.classList.toggle('hidden', !sum.visible);
    if (!sum.visible) {
      this._lastSig = 'hidden';
      return sum;
    }

    const insp = typeof document !== 'undefined' ? document.getElementById('chInspectorCard') : null;
    const inspVisible = Boolean(insp && !insp.hidden && !insp.classList.contains('hidden'));
    const modeTag = this.selectionMode === 'engines' ? '攻城器械组' : (this.selectionMode === 'infantry' ? '步兵战团' : '先锋战团');
    const ramStr = sum.ramCount > 0 ? `${sum.ramHp} / ${sum.ramMaxHp}` : '未部署';
    const sig = `${modeTag}|${sum.squadCount}|${ramStr}|${sum.cannonStatus}|${sum.totalAmmo}|${sum.targetLabel}|${sum.activeOrderKind}|${this.pendingTargetKind}|${inspVisible}`;
    if (sig === this._lastSig) return sum;
    this._lastSig = sig;

    if (sum.activeOrderKind && !this.activeOrderKind) {
      this.activeOrderKind = sum.activeOrderKind;
    }
    this._syncButtonClasses();

    // 若左下选中检视卡已展开，自动标记避让防重叠
    this.summaryEl.classList.toggle('above-inspector', inspVisible);

    const n = this._summaryNodes;
    if (n) {
      if (n.squadTitle) n.squadTitle.textContent = modeTag;
      if (n.squadCount) n.squadCount.textContent = `${sum.squadCount}人`;
      if (n.ram) {
        n.ram.textContent = ramStr;
        n.ram.className = `val ${sum.ramCount > 0 ? (sum.ramHp < sum.ramMaxHp * 0.35 ? 'low' : 'ready') : ''}`.trim();
      }
      if (n.cannon) {
        n.cannon.textContent = sum.cannonStatus;
        n.cannon.className = `val ${sum.cannonStatus === '已装填' ? 'ready' : (sum.cannonStatus === '缺弹待补' ? 'low' : (sum.cannonCount > 0 ? 'warn' : ''))}`.trim();
      }
      if (n.ammo) {
        n.ammo.textContent = `${sum.totalAmmo}`;
        n.ammo.className = `val ${sum.totalAmmo <= 0 ? 'low' : (sum.totalAmmo < 12 ? 'warn' : 'ready')}`.trim();
      }
      if (n.target) n.target.textContent = sum.targetLabel;
    }
    return sum;
  }

  destroy() {
    for (let i = 0; i < this._listeners.length; i++) {
      const [el, ev, fn] = this._listeners[i];
      try { el.removeEventListener(ev, fn); } catch (_) {}
    }
    this._listeners.length = 0;
    this._btnEls.clear();
    if (this._createdBar && this.barEl?.parentNode) {
      this.barEl.parentNode.removeChild(this.barEl);
    }
    if (this._createdSum && this.summaryEl?.parentNode) {
      this.summaryEl.parentNode.removeChild(this.summaryEl);
    }
    this.barEl = null;
    this.summaryEl = null;
    this._summaryNodes = null;
    this.rootEl = null;
    this._lastGame = null;
    this._mounted = false;
  }
}

export default TacticalBar;
