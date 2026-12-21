// 全系统交互 UI 控制器 (93%视野极简古风边角HUD + 统一[E]宗门卷轴 + 行囊同步10格快捷栏 + 天工军团整编 + 三大演化树 + 诸天星图)
import {
  ITEMS, CROPS, BUILDINGS, EQUIPMENT, RECIPES, TECHS, ERAS, POLICIES,
  REALMS, BEAST_SPECIES, QUESTS, FACTIONS, SEASONS, WEATHERS, TILE_SIZE,
  TUTORIAL_CHAPTERS, DAO_BRANCHES, DAO_SKILLS, ARMY_UNITS, ELDER_TITLES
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
import { playOpeningPrologue } from './intro.js';

const MODAL_LABELS = {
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
  pause: '宗门系统菜单 [Esc]',
  quickload: '快速读档确认 [F8]',
};

const SEASON_CN = { spring: '春', summer: '夏', autumn: '秋', winter: '冬' };
const ROMANS = ['Ⅰ', 'Ⅱ', 'Ⅲ', 'Ⅳ', 'Ⅴ', 'Ⅵ'];

export class UIManager {
  constructor(game) {
    this.game = game;
    this.currentModal = null;
    this.currentTab = null;
    this.selectedSettlementId = 'qingyun';
    this.invFilter = 'all';
    this.selectedInvItem = null;
    this.selectedBackpackIdx = null;
    this.questCollapsed = false;
    this.minimapOpen = false;
    this.logOpen = false;
    this.discipleReplies = {};
    this.llmTestState = null;
    this._worldMapRaf = null;
    this._unlockBannerTimer = null;
    this._justUnlocked = new Set();
    this._fishingMiniVisible = false;
    this._lastFishingIconKey = null;
    this.hotkeyOverlayOpen = false;
    this.recipeFavOnly = false;
    this.realmHardMode = false;
    this.bestiaryFilter = 'all';
    this.chronicleFilter = 'all';
    this.passEcoCollapsed = false;
    this._saveCenterConfirm = null;
    this._pauseConfirmTitle = false;
    this._saveCenterRenderSeq = 0;
    this._quickLoadSlot = 'autosave';
    this._logBuffer = [];
    this._lastModalRenderKey = null;
    this._bindStaticElements();
  }

  _bindStaticElements() {
    const g = this.game;

    const syncOriginVisibility = () => {
      const guided = document.getElementById('checkGuidedTutorial')?.checked ?? true;
      document.getElementById('originFieldRow')?.classList.toggle('hidden', guided);
    };
    syncOriginVisibility();
    document.getElementById('checkGuidedTutorial')?.addEventListener('change', syncOriginVisibility);

    document.getElementById('btnRevealSetup')?.addEventListener('click', () => {
      document.getElementById('titleMainMenu')?.classList.add('hidden');
      document.getElementById('titleSetupDrawer')?.classList.remove('hidden');
      syncOriginVisibility();
      g.audio?.play?.('click');
    });

    document.getElementById('btnCancelSetup')?.addEventListener('click', () => {
      document.getElementById('titleSetupDrawer')?.classList.add('hidden');
      document.getElementById('titleMainMenu')?.classList.remove('hidden');
      g.audio?.play?.('click');
    });

    document.getElementById('btnWatchIntro')?.addEventListener('click', () => {
      playOpeningPrologue(g, null);
    });

    document.getElementById('btnStartNew')?.addEventListener('click', () => {
      const sect = document.getElementById('inputSectName').value.trim() || '太初天工宗';
      const pname = document.getElementById('inputPlayerName').value.trim() || '林玄机';
      const origin = document.getElementById('selectOrigin').value;
      const guided = document.getElementById('checkGuidedTutorial')?.checked ?? true;
      g.startNewGame({ sectName: sect, playerName: pname, origin, guided });
    });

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
      if (this.logOpen) this.minimapOpen = false;
      this._syncDrawers();
      g.audio.play('click');
    });

    document.getElementById('btnToggleMode')?.addEventListener('click', () => g.toggleControlMode());
    document.getElementById('btnSiegeTactics')?.addEventListener('click', () => g.toggleControlMode());
    document.getElementById('btnBreakthrough')?.addEventListener('click', () => {
      triggerBreakthrough(g);
      evaluateTutorial(g);
    });
    document.getElementById('hudRealmBadge')?.addEventListener('click', () => {
      if (!g.running || g.activeEvent) return;
      this.openModal('tech', 'dao', { bypassLock: true });
    });
    document.getElementById('btnSkipTutorial')?.addEventListener('click', () => g.skipTutorial());
    document.getElementById('btnRecallHome')?.addEventListener('click', () => g.recallToSectHome());
    document.getElementById('btnSwitchLayer')?.addEventListener('click', () => g.toggleCavernLayer());
    document.getElementById('btnExitCavern')?.addEventListener('click', () => g.toggleCavernLayer());
    document.getElementById('btnRetreatSiege')?.addEventListener('click', () => g.exitSiege(false));
    document.getElementById('btnAskOracleQuick')?.addEventListener('click', () => this.openModal('oracle'));
    document.getElementById('btnOpenScroll')?.addEventListener('click', () => this.toggleModal('inventory'));
    document.getElementById('btnOpenScrollTop')?.addEventListener('click', () => this.toggleModal('inventory'));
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
      e.currentTarget.textContent = muted ? '🔇' : '🔊';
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
        document.querySelectorAll('#chronicleFilterRow .chr-filter-btn').forEach(b => {
          b.classList.toggle('active', b === btn);
        });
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

  // ===== 16×16 高清像素图标渲染助手 =====
  _pxIconHtml(key, fallbackEmoji = '', cls = 'px-icon') {
    const safeCls = this._esc(cls || 'px-icon');
    const url = this.game.sprites?.getItemDataUrl?.(key);
    if (url) {
      return `<img class="${safeCls}" src="${url}" alt="" draggable="false" />`;
    }
    return `<span>${this._esc(fallbackEmoji)}</span>`;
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
    this._syncDrawers();
    const goldIc = document.getElementById('hudGoldIcon');
    if (goldIc) goldIc.innerHTML = this._pxIconHtml('credits', '🪙', 'px-icon-sm');
    this.renderHotbar();
  }

  // 限制同时最多展示 2 条纤细木牌提示，保持视野开阔
  toast(msg, kind = '') {
    const box = document.getElementById('toastContainer');
    if (!box) return;
    while (box.children.length >= 2) {
      box.firstElementChild?.remove();
    }
    const el = document.createElement('div');
    el.className = `toast ${kind}`;
    el.textContent = msg;
    box.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      setTimeout(() => el.remove(), 220);
    }, 3000);
  }

  showUnlockBanner(ch, { newlyUnlocked = [], completedAll = false, skipped = false } = {}) {
    const el = document.getElementById('unlockBanner');
    if (!el) return;
    if (this._unlockBannerTimer) clearTimeout(this._unlockBannerTimer);

    const names = ch?.unlockNames?.length
      ? ch.unlockNames.join(' · ')
      : newlyUnlocked.map(k => MODAL_LABELS[k] || k).slice(0, 4).join(' · ');

    if (completedAll) {
      el.className = 'unlock-banner sandbox';
      el.innerHTML = `
        <div class="unlock-banner-tag">${skipped ? '✦ 自由沙盒模式已开启 ✦' : '✦ 五章宗门启蒙圆满 ✦'}</div>
        <div class="unlock-banner-title">诸天万象 · 全面解封</div>
        <div class="unlock-banner-sub">${skipped ? '所有宗门营造、天工灵网、演化大道与诸天星图已就绪！' : `完成【${this._esc(ch?.shortTitle || '启蒙')}】！解锁：${this._esc(names || '自由沙盒')}`}</div>
      `;
    } else {
      el.className = 'unlock-banner';
      el.innerHTML = `
        <div class="unlock-banner-tag">✦ 启蒙突破 · 新境开启 ✦</div>
        <div class="unlock-banner-title">${this._esc(ch?.title || '新系统已解锁')}</div>
        <div class="unlock-banner-sub">已显现：${this._esc(names)}</div>
      `;
    }
    el.classList.remove('hidden');
    this._unlockBannerTimer = setTimeout(() => {
      el.classList.add('hidden');
    }, 4200);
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

  renderLogDrawer() {
    const list = document.getElementById('eventLogList');
    if (!list) return;
    const g = this.game;
    const filter = this.chronicleFilter || 'all';
    const chronicles = Array.isArray(g.sectChronicle) ? g.sectChronicle : [];
    const logs = Array.isArray(this._logBuffer) ? this._logBuffer : [];

    list.innerHTML = '';

    const CHRONICLE_TAG_LABELS = {
      battle: '⚔️ 战事战果',
      war: '⚔️ 列国战火',
      siege: '🏰 攻城略地',
      blood: '🩸 血月魔潮',
      combat: '⚔️ 交锋战报',
      raid: '⚔️ 敌袭警报',
      bond: '💗 同门羁绊',
      kinship: '🤝 同门春秋',
      mentor: '🎓 师徒传艺',
      masterwork: '✨ 传世杰作',
      fallen: '🕯️ 英烈铭记',
      diplomacy: '🌐 九州外交',
      envoy: '📜 外交使者',
      alliance: '🛡️ 列国盟约',
      trade: '💰 商路风云',
      festival: '🏮 佳节盛典',
      formation: '☯️ 护山大阵',
      milestone: '🏆 宗门里程碑',
      tech: '📘 天工演化',
      era: '🏛️ 纪元跃迁',
      realm: '🌀 秘境奇遇',
      cosmos: '🌌 诸天征程',
      chronicle: '📜 宗门编年',
      event: '📜 宗门轶事',
      good: '✦ 宗门喜讯',
      gold: '✦ 盛世史册',
      warn: '⚠️ 宗门急报',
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
        || (ch.tag && /[\u4e00-\u9fa5]/.test(String(ch.tag)) ? String(ch.tag) : '📜 宗门编年');
      const headTag = ch.title
        ? (ch.icon ? `${ch.icon} ${ch.title}` : ch.title)
        : (ch.icon ? `${ch.icon} ${mappedTag.replace(/^[^\u4e00-\u9fa5]+\s*/, '')}` : mappedTag);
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
      const el = document.createElement('div');
      el.className = `log-entry ${it.kind || ''}`;
      el.textContent = `[D${it.day} ${it.hh}:${it.mm}] ${it.msg}`;
      return el;
    };

    if (filter === 'all') {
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
      empty.textContent = filter === 'all'
        ? '宗门初立，尚无卷宗记载。开荒、建阵、外交与同门传艺皆将载入编年史。'
        : '此分类下暂无宗门编年史记载（列国宣战、同门师徒杰作、佳节外交与护山破阵将自动铭刻）。';
      list.appendChild(empty);
    }
  }

  addLogEntry(msg, kind = '') {
    const g = this.game;
    const hh = String(Math.floor(g.timeOfDay || 0)).padStart(2, '0');
    const mm = String(Math.floor(((g.timeOfDay || 0) % 1) * 60)).padStart(2, '0');
    if (!Array.isArray(this._logBuffer)) this._logBuffer = [];
    this._logBuffer.unshift({ day: g.day || 1, hh, mm, msg, kind, ts: Date.now() });
    if (this._logBuffer.length > 40) this._logBuffer.length = 40;
    this.renderLogDrawer();
  }

  renderHotbar() {
    const g = this.game;
    const container = document.getElementById('hotbarSlots');
    if (!container || !g.player) return;
    g.syncBackpack?.();
    container.innerHTML = '';

    for (let idx = 0; idx < 10; idx++) {
      const slot = g.backpackSlots?.[idx] || null;
      const keyLabel = idx === 9 ? '0' : String(idx + 1);
      const isSelected = g.activeHotbar === idx && (!g.buildSelection || (slot?.type === 'build' && g.buildSelection === slot.id));
      const el = document.createElement('div');

      if (!slot) {
        el.className = `hotbar-slot empty ${isSelected ? 'active' : ''}`;
        el.title = `[${keyLabel}] 空栏位（按 E 打开背包点击交换放入）`;
        el.innerHTML = `<span class="slot-key">${keyLabel}</span>`;
      } else {
        const info = g.getSlotDisplayInfo(slot);
        const countStr = info?.count !== null && info?.count !== undefined ? String(info.count) : '';
        el.className = `hotbar-slot ${isSelected ? 'active' : ''}`;
        el.title = `[${keyLabel}] ${info?.name || slot.id}${info?.desc ? ' — ' + info.desc : ''}`;
        el.innerHTML = `
          <span class="slot-key">${keyLabel}</span>
          <span class="slot-icon">${this._pxIconHtml(info?.iconKey || slot.id, info?.icon || '📦', 'px-icon-hotbar')}</span>
          <span class="slot-name">${this._esc(info?.shortName || '')}</span>
          ${countStr !== '' ? `<span class="slot-count">${countStr}</span>` : ''}
        `;
      }
      el.draggable = true;
      el.dataset.slotIdx = String(idx);
      el.addEventListener('dragstart', (e) => {
        if (!slot) { e.preventDefault(); return; }
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', String(idx));
        el.classList.add('dragging');
      });
      el.addEventListener('dragend', () => el.classList.remove('dragging'));
      el.addEventListener('dragover', (e) => {
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        el.classList.add('drag-over');
      });
      el.addEventListener('dragleave', () => el.classList.remove('drag-over'));
      el.addEventListener('drop', (e) => {
        e.preventDefault();
        el.classList.remove('drag-over');
        const from = Number(e.dataTransfer.getData('text/plain'));
        if (!Number.isNaN(from) && from !== idx) {
          g.swapBackpackSlots(from, idx);
        }
      });
      el.addEventListener('click', () => g.selectHotbar(idx));
      container.appendChild(el);
    }
  }

  updateHud() {
    const g = this.game;
    const p = g.player;
    if (!p) return;

    const season = SEASONS[g.seasonIdx] || SEASONS[0];
    const eraDef = ERAS[g.era] || ERAS[0];
    const realmDef = REALMS[p.realm] || REALMS[0];
    const guided = !g.tutorialDone;
    const step = g.tutorialStep || 0;

    // 1. 右上角：紧凑木质时辰灵币牌
    const seasonIc = document.getElementById('hudSeasonIcon');
    if (seasonIc) seasonIc.textContent = season.icon;
    const dateEl = document.getElementById('hudDateText');
    if (dateEl) dateEl.textContent = `${g.year}年 ${season.name} 第${g.day}日`;
    const hh = String(Math.floor(g.timeOfDay)).padStart(2, '0');
    const mm = String(Math.floor((g.timeOfDay % 1) * 60)).padStart(2, '0');
    const clockEl = document.getElementById('hudClockText');
    if (clockEl) clockEl.textContent = `${hh}:${mm}`;
    const wDef = (Array.isArray(WEATHERS) ? WEATHERS.find(w => w.id === g.weather?.id) : null) || g.weather || WEATHERS?.[0] || { name: '晴朗', tempDelta: 0 };
    const tBase = Number.isFinite(season?.tempBase) ? season.tempBase : 18;
    const tDelta = Number.isFinite(wDef?.tempDelta) ? wDef.tempDelta : 0;
    const temp = Math.round(tBase + tDelta + (g.timeOfDay > 10 && g.timeOfDay < 16 ? 4 : -4));
    const weatherEl = document.getElementById('hudWeatherText');
    if (weatherEl) weatherEl.textContent = `${wDef?.name || '晴朗'} ${temp}°C`;

    const eraEl = document.getElementById('hudEraBadge');
    if (eraEl) {
      eraEl.textContent = (eraDef.name || '').split('·').pop()?.trim() || eraDef.name;
      eraEl.title = eraDef.name;
      eraEl.classList.toggle('hidden', !g.isUnlocked('tech'));
    }

    const mBtn = document.getElementById('btnToggleMode');
    if (mBtn) {
      const canMode = g.isUnlocked('god_mode') || g.activeLayer === 'siege';
      mBtn.classList.toggle('hidden', !canMode);
      if (canMode) {
        const isPlan = g.controlMode === 'colony';
        mBtn.className = `clock-mode-btn ${isPlan ? 'mode-colony' : 'mode-rpg'} ${this._justUnlocked.has('god_mode') ? 'just-unlocked' : ''}`;
        mBtn.textContent = g.activeLayer === 'siege'
          ? (isPlan ? '🎯 战术' : '⚔️ 亲阵')
          : (p.seatedAtPalace ? '🏛️ 起身' : isPlan ? '🏛️ 规划' : '⚔️ 亲身');
      }
    }

    const goldVal = document.getElementById('hudGoldVal');
    if (goldVal) goldVal.textContent = String(Math.floor(g.inv.credits || 0));

    const pwrPill = document.getElementById('hudPowerPill');
    if (pwrPill) {
      const showPwr = g.isUnlocked('tech');
      pwrPill.classList.toggle('hidden', !showPwr);
      if (showPwr) {
        pwrPill.textContent = `⚡${g.power.gen}/${g.power.use}`;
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
      cavBtn.textContent = g.activeLayer === 'cavern' ? '☀️ 地表' : '⛏️ 矿洞';
    }
    document.getElementById('btnAskOracleQuick')?.classList.toggle('hidden', !g.isUnlocked('oracle'));

    // 2. 右下角：极简纤细竖排像素状态管（气血 / 饱食 / 道心 / 灵气）
    const showRealmAndQi = !guided || step >= 1 || (p.cult || 0) >= 25;
    this._setVBar('barHp', 'tubeHp', p.hp, p.maxHp, `气血 ${Math.ceil(p.hp)}/${p.maxHp}`);
    this._setVBar('barHunger', 'tubeHunger', p.hunger, 100, `饱食 ${Math.ceil(p.hunger)}%`);
    this._setVBar('barSanity', 'tubeSanity', p.sanity, 100, `道心 ${Math.ceil(p.sanity)}%`);
    document.getElementById('tubeQi')?.classList.toggle('hidden', !showRealmAndQi);
    if (showRealmAndQi) {
      this._setVBar('barQi', 'tubeQi', p.qi, p.maxQi, `灵气 ${Math.ceil(p.qi)}/${p.maxQi}`);
    }

    const realmEl = document.getElementById('hudRealmBadge');
    if (realmEl) {
      const dp = p.daoPoints || 0;
      realmEl.textContent = dp > 0 ? `${realmDef.name}·${dp}道` : realmDef.name;
      realmEl.title = `当前境界：${realmDef.name}（修为 ${Math.floor(p.cult)}/${realmDef.reqCult}）· 点击打开修为大道树`;
      realmEl.classList.toggle('hidden', !showRealmAndQi);
    }
    const canBreak = showRealmAndQi && p.realm < REALMS.length - 1 && p.cult >= realmDef.reqCult;
    document.getElementById('btnBreakthrough')?.classList.toggle('hidden', !canBreak);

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
          stEl.textContent = `⚔️ 【${sw?.settlement?.name || '敌塞'}】守军 ${rem}${barracks > 0 ? ` · 敌营 ${barracks}` : ''}`;
        }
        document.getElementById('btnSiegeTactics')?.classList.toggle('active', g.controlMode === 'colony');
      } else {
        siegeRib.classList.add('hidden');
      }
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
          if (lblEl) lblEl.innerHTML = `📯 <b>血月第 ${bmw.wave || 1}/${bmw.totalWaves || 3} 波</b>`;
          if (cdEl) cdEl.textContent = `${bmw.dirName || '四方'}来袭 · ${Math.max(0, Math.ceil(bmw.prepTimer || 0))}s`;
        } else {
          if (lblEl) lblEl.innerHTML = `🩸 <b>血月第 ${bmw.wave || 1}/${bmw.totalWaves || 3} 波激战</b>`;
          if (cdEl) cdEl.textContent = `残敌 ${bmw.remaining || 0} · 斩杀 ${bmw.kills || 0}`;
        }
      } else if (g.bloodMoonWarning > 0 || g.isBloodMoon) {
        bmEl.classList.remove('hidden');
        if (lblEl) lblEl.innerHTML = '🩸 <b>血月将至</b>';
        if (cdEl) cdEl.textContent = g.isBloodMoon ? '魔潮袭城！' : `${Math.ceil(g.bloodMoonWarning)}秒`;
      } else {
        bmEl.classList.add('hidden');
      }
    }

    // 右上角超轻量快捷条（天工超频 / 程序化秘境，未解锁期严格隐藏）
    const qaStrip = document.getElementById('quickActionStrip');
    const ocBtn = document.getElementById('btnQuickOverclock');
    const rlBtn = document.getElementById('btnQuickRealm');
    if (qaStrip && ocBtn && rlBtn) {
      const showOc = g.isUnlocked('tech') || (g.inv?.battery || 0) >= 1 || (g.overclockTimer || 0) > 0;
      const showRealm = (p.realm || 0) >= 1 || g.tutorialDone || !!g._devGodMode;
      ocBtn.classList.toggle('hidden', !showOc);
      if (showOc) {
        const ocActive = (g.overclockTimer || 0) > 0;
        const ocCd = !ocActive && (g.overclockCooldown || 0) > 0;
        ocBtn.classList.toggle('active', ocActive);
        ocBtn.classList.toggle('on-cd', ocCd);
        ocBtn.textContent = ocActive
          ? `⚡ 超频 ${Math.ceil(g.overclockTimer)}s`
          : ocCd ? `⚡ 冷却 ${Math.ceil(g.overclockCooldown)}s` : '⚡ 超频 [C]';
      }
      rlBtn.classList.toggle('hidden', !showRealm);
      qaStrip.classList.toggle('hidden', !showOc && !showRealm);
    }

    const tags = [];
    if (g.ngPlus?.active) tags.push(`<span class="effect-tag buff">✦ ${this._esc(g.ngPlus.title || `第${g.ngPlus.cycle}世`)}</span>`);
    if (p.seatedAtPalace) tags.push('<span class="effect-tag buff">🏛️ 宗主宝座</span>');
    if ((g.overclockTimer || 0) > 0) tags.push(`<span class="effect-tag buff">⚡ 天工超频 ${Math.ceil(g.overclockTimer)}s</span>`);
    if (p.stealth) tags.push('<span class="effect-tag stealth">🥷 潜行</span>');
    if (p.warmByFire || p.nearCampfire) tags.push('<span class="effect-tag warm">🔥 暖意</span>');
    if ((p.shield || 0) > 0) tags.push(`<span class="effect-tag buff">🛡️ 盾${Math.ceil(p.shield)}</span>`);
    if ((p.speedBuffTimer || 0) > 0) tags.push('<span class="effect-tag buff">🦌 加速</span>');
    if (p.bleeding > 0) tags.push('<span class="effect-tag">🩸 流血</span>');
    if (p.infected > 0) tags.push('<span class="effect-tag">☣️ 尸毒</span>');
    if (p.inDarkness) tags.push('<span class="effect-tag">🌑 暗影</span>');
    if (g.hasWonderTaiji) tags.push('<span class="effect-tag buff">🏯 太极聚灵</span>');

    // Boss血条避让 + 四季仙侠佳节条 + 来访行商车队条
    const hasBoss = g.getCurrentEnemies().some(e => e && e.isBoss && e.hp > 0);
    document.getElementById('toastContainer')?.classList.toggle('boss-active', hasBoss);

    const activeFest = (typeof Strategy.getActiveFestival === 'function' ? Strategy.getActiveFestival(g) : null) || g.festivalActive;
    const showFestBanner = !!(activeFest && g.activeLayer === 'surface' && !hasBoss && !this.currentModal && !g.activeEvent && !g.npcDialogueOpen && !g.spaceBattle?.active && !this.hotkeyOverlayOpen);
    const festEl = document.getElementById('festivalBanner');
    if (festEl) {
      festEl.classList.toggle('hidden', !showFestBanner);
      if (showFestBanner) {
        const festIconEl = festEl.querySelector('.fest-lantern');
        if (festIconEl) festIconEl.textContent = activeFest.icon || '🏮';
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
      const fIcon = activeFest?.icon || '🏮';
      tags.push(`<span class="effect-tag buff">${fIcon} 佳节1.5×</span>`);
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

    // 4. 浮动交互提示 + 仅在建造/统筹/攻城战术时显示细木条操作提示
    this._updateInteractionPrompt();
    const hint = document.getElementById('contextHintBar');
    if (hint) {
      if (typeof g.buildSelection === 'string' && g.buildSelection.startsWith('__stamp__:')) {
        const stId = g.buildSelection.slice('__stamp__:'.length);
        const st = Factory.FACTORY_STAMPS?.[stId];
        hint.textContent = `📐 一键产线模组：${st?.name || '产线模组'}（占地 ${st?.width || 5}×${st?.height || 2}） · 左键空地一键落地 · 右键取消`;
        hint.classList.remove('hidden');
      } else if (g.buildSelection) {
        const bDef = BUILDINGS[g.buildSelection];
        const dirs = ['↑北', '→东', '↓南', '←西'];
        const willBp = g.controlMode === 'colony' && g.disciples.some(d => d.hp > 0 && d.role === 'worker') && g.buildSelection !== 'belt' && g.buildSelection !== '__demolish__';
        hint.textContent = `${willBp ? '📐 蓝图规划' : '🔨 亲手营造'}：${bDef?.name || '拆除'} · 左键放置 · T旋转(${dirs[g.buildDir]}) · 右键取消`;
        hint.classList.remove('hidden');
      } else if (g.controlMode === 'colony' && g.activeLayer === 'siege') {
        hint.textContent = '🎯 攻城战术：左键框选将士 · 右键穿插行军 · 右键敌方城门/兵营/箭楼集火 · Tab切回亲阵';
        hint.classList.remove('hidden');
      } else if (g.controlMode === 'colony') {
        hint.textContent = '🏛️ 宗门统筹规划：WASD漫游 · 营造将下达蓝图由门人自动施工 · 左键框选右键调遣 · F/Tab起身';
        hint.classList.remove('hidden');
      } else {
        hint.classList.add('hidden');
      }
    }

    this.renderHotbar();
  }

  _resolveDynamicHint(raw) {
    const g = this.game;
    if (!raw || typeof g.getHotbarKeyLabelFor !== 'function') return raw || '';
    const map = [
      [/\[\d\]\s*灵剑/g, () => `${g.getHotbarKeyLabelFor(s => s.type === 'weapon')}灵剑`],
      [/\[\d\]\s*矿镐斧?/g, () => `${g.getHotbarKeyLabelFor(s => s.type === 'tool' && s.id === 'tool_pick')}矿镐`],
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
      if (titleEl) titleEl.textContent = `🎓 启蒙 ${chIdx + 1}/${TUTORIAL_CHAPTERS.length}`;
      skipBtn?.classList.remove('hidden');

      let hintText = this._resolveDynamicHint(ch?.hint || '');
      if (chIdx === 0 && prog.cur < 3) {
        const seedK = typeof g.getHotbarKeyLabelFor === 'function'
          ? g.getHotbarKeyLabelFor(s => s.type === 'item' && s.id === 'seed_rice')
          : '[4]';
        hintText = `点击东南侧发光湿润灵田直接播种（已手持 ${seedK} 灵稻种）`;
      }

      const reliefChk = typeof Strategy.canClaimTutorialReliefKit === 'function'
        ? Strategy.canClaimTutorialReliefKit(g)
        : { canClaim: false };
      const showRelief = !!reliefChk?.canClaim;

      boxEl.innerHTML = `
        <div class="qr-line" title="${this._esc(hintText)}">
          <span class="qr-text">${this._esc(ch?.shortTitle || '宗门启蒙')}</span>
          <span class="qr-count mono">${prog.cur}/${prog.target}</span>
        </div>
        <div class="qr-hint">${this._esc(hintText)}</div>
        <div class="qr-track"><div class="qr-fill" style="width:${pct}%"></div></div>
        ${showRelief ? `<button id="btnQuestReliefKit" class="btn-relief-kit">🧰 缺料？领取教学工业器材包</button>` : ''}
      `;
      if (showRelief) {
        boxEl.querySelector('#btnQuestReliefKit')?.addEventListener('click', () => {
          Strategy.claimTutorialReliefKit(g);
          this.updateHud();
        });
      }
    } else {
      skipBtn?.classList.add('hidden');
      const ult = getUltimateQuestStatus(g);
      if (ult.victory) {
        if (titleEl) titleEl.textContent = '👑 多元宇宙之主';
        boxEl.innerHTML = `
          <div class="qr-line" title="已加冕多元宇宙之主，进入永恒自由纪元！">
            <span class="qr-text" style="color:var(--gold)">🌌 永恒自由纪元</span>
            <span class="qr-count mono">6/6</span>
          </div>
          <div class="qr-track"><div class="qr-fill" style="width:100%"></div></div>
        `;
      } else if (ult.current) {
        const cur = ult.current;
        const pct = Math.max(0, Math.min(100, Math.round((cur.pct || 0) * 100)));
        if (titleEl) titleEl.textContent = `👑 终极大道 ${cur.idx}/${ult.total}`;
        boxEl.innerHTML = `
          <div class="qr-line" title="${this._esc(cur.desc || '')}">
            <span class="qr-text">${cur.icon} ${this._esc(cur.name)}</span>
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
        const fallback = iconKey === 'void_pearl' ? '🦪' : iconKey === 'dragon_koi' ? '🐉' : '🐟';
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

  // ===== 统一 [E] 宗门百宝卷轴管理器 =====
  _renderFolderTabs() {
    const g = this.game;
    const hideFolderTabs = !g.running
      || this.currentModal === 'saves'
      || this.currentModal === 'pause'
      || this.currentModal === 'quickload';
    document.getElementById('scrollFolderTabs')?.classList.toggle('hidden', hideFolderTabs);
    document.getElementById('btnModalCodex')?.classList.toggle('hidden', !g.running);
    if (hideFolderTabs) return;
    const daoEarlyOpen = !g.isUnlocked('tech') && (g.tutorialStep >= 1 || (g.player?.cult || 0) >= 25);
    document.querySelectorAll('.folder-tab').forEach(btn => {
      const key = btn.dataset.modal;
      const unlocked = key === 'inventory' || g.isUnlocked(key) || (key === 'tech' && daoEarlyOpen);
      btn.classList.toggle('tab-locked-hidden', !unlocked);
      btn.classList.toggle('active', this.currentModal === key);
      btn.classList.toggle('just-unlocked', this._justUnlocked.has(key));
      if (key === 'tech') {
        btn.textContent = daoEarlyOpen ? '☯️ 修为大道' : '🏛️ 演化三大树';
      }
    });
  }

  toggleModal(name, tab = null, opts = {}) {
    if (this.game.activeEvent) return;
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
      || name === 'codex'
      || name === 'realm'
      || name === 'caravan'
      || name === 'saves'
      || name === 'pause'
      || name === 'quickload'
      || opts.bypassLock;
    if (!alwaysFree && !this.game.requireUnlocked(name, MODAL_LABELS[name] || name)) {
      return;
    }
    this.game._cancelTransientActions?.();
    this.currentModal = name;
    this.currentTab = tab;
    this.selectedBackpackIdx = null;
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
    try { Portraits.stopAllShowcasePortraits?.(); } catch (_) {}
    this.currentModal = null;
    this.currentTab = null;
    this.selectedBackpackIdx = null;
    this._saveCenterConfirm = null;
    this._pauseConfirmTitle = false;
    this._lastModalRenderKey = null;
    document.getElementById('modalBackdrop')?.classList.add('hidden');
    document.getElementById('toastContainer')?.classList.remove('modal-active');
  }

  renderModal() {
    if (this._worldMapRaf) {
      cancelAnimationFrame(this._worldMapRaf);
      this._worldMapRaf = null;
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

    if (name === 'inventory') {
      titleEl.textContent = '🎒 随身行囊 & 宗门仓库';
      const tabs = [
        ['grid', '🎒 行囊与快捷栏 (点击交换)'],
        ['warehouse', '📦 宗门总仓库与装备槽'],
      ];
      this.currentTab = this.currentTab || 'grid';
      this._renderTabs(tabsEl, tabs);
      this._renderInventoryBody(bodyEl, this.currentTab);
    } else if (name === 'build') {
      titleEl.textContent = '🏗️ 宗门营造与天工产线';
      const tabs = [
        ['factory', '⚙️ 天工灵枢产线'],
        ['survival', '🔥 薪火与农耕'],
        ['colony', '🏛️ 宗门殿宇'],
        ['defense', '🛡️ 镇魔城防'],
        ['wonder', '🌌 传世奇观'],
      ];
      this.currentTab = this.currentTab || 'factory';
      this._renderTabs(tabsEl, tabs);
      this._renderBuildBody(bodyEl, this.currentTab);
    } else if (name === 'craft') {
      titleEl.textContent = '⚒️ 锻造炼丹与神兵法宝';
      const tabs = [
        ['recipes', '⚗️ 炼丹与工坊合成'],
        ['weapons', '⚔️ 武器法宝'],
        ['armors', '🛡️ 护甲饰品'],
        ['bag', '🎒 随身服用'],
      ];
      this.currentTab = this.currentTab || 'recipes';
      this._renderTabs(tabsEl, tabs);
      this._renderCraftBody(bodyEl, this.currentTab);
    } else if (name === 'tech') {
      const fullTech = this.game.isUnlocked('tech');
      titleEl.textContent = fullTech ? '🏛️ 科技 · 文明 · 修为三大演化树' : '☯️ 修为大道树与图鉴';
      const tabs = fullTech
        ? [
            ['tree', '🌳 科技演化树'],
            ['era', '🏛️ 文明发展阶段树'],
            ['dao', '☯️ 修为大道树'],
            ['policies', '⚖️ 宗门国策槽'],
            ['achievements', '🏆 宗门成就'],
            ['bestiary', '👹 妖魔图鉴'],
          ]
        : [
            ['dao', '☯️ 修为大道树'],
            ['achievements', '🏆 宗门成就'],
            ['bestiary', '👹 妖魔图鉴'],
          ];
      if (!this.currentTab || !tabs.some(([id]) => id === this.currentTab)) {
        this.currentTab = fullTech ? 'tree' : 'dao';
      }
      this._renderTabs(tabsEl, tabs);
      if (this.currentTab === 'achievements') renderAchievementsPanel(bodyEl, this.game);
      else if (this.currentTab === 'bestiary') this._renderBestiaryBody(bodyEl);
      else this._renderTechBody(bodyEl, this.currentTab);
    } else if (name === 'colony') {
      titleEl.textContent = '👥 宗门军团、门人与山海灵兽';
      const tabs = [
        ['army', '⚔️ 天工军团整编'],
        ['disciples', '👥 门人分工与交谈'],
        ['beasts', '🐉 山海灵兽契约'],
      ];
      this.currentTab = this.currentTab || 'army';
      this._renderTabs(tabsEl, tabs);
      this._renderColonyBody(bodyEl, this.currentTab);
    } else if (name === 'worldmap') {
      titleEl.textContent = '🗺️ 九州舆图 · 诸天星海与秘境';
      this._renderWorldMapBody(bodyEl);
    } else if (name === 'realm') {
      titleEl.textContent = '🌀 程序化肉鸽秘境 · 撤离与深入博弈';
      this._renderRealmPortalBody(bodyEl);
    } else if (name === 'caravan') {
      titleEl.textContent = '🐪 来访行商车队 · 限定稀珍与高价收购';
      this._renderCaravanBody(bodyEl);
    } else if (name === 'market') {
      titleEl.textContent = '💰 青云灵市（动态节气商行）';
      const tabs = [
        ['buy', '📥 采购种子与物资'],
        ['sell', '📤 出售物资变现'],
      ];
      this.currentTab = this.currentTab || 'buy';
      this._renderTabs(tabsEl, tabs);
      this._renderMarketBody(bodyEl, this.currentTab);
    } else if (name === 'oracle') {
      titleEl.textContent = '🧠 天道灵智 · 本地GPT与系统设置';
      const tabs = [
        ['chat', '✨ 问策天道灵智'],
        ['settings', '⚙️ 系统设置、无障碍与本地GPT'],
      ];
      this.currentTab = this.currentTab || 'chat';
      this._renderTabs(tabsEl, tabs);
      this._renderOracleBody(bodyEl, this.currentTab);
    } else if (name === 'saves') {
      titleEl.textContent = '💾 宗门存读档中心（6 槽位）';
      this._renderSaveCenterBody(bodyEl);
    } else if (name === 'pause') {
      titleEl.textContent = '⚙️ 宗门系统菜单';
      this._renderPauseBody(bodyEl);
    } else if (name === 'quickload') {
      titleEl.textContent = '↺ 快速读档确认 [F8]';
      this._renderQuickLoadConfirmBody(bodyEl);
    } else if (name === 'codex') {
      titleEl.textContent = '📖 万象录 · 灵域法则、妖魔图鉴与成就';
      const tabs = [
        ['pillars', '📚 灵域修仙与天工循环'],
        ['controls', '⌨️ 键鼠与手柄操作'],
        ['bestiary', '👹 妖魔图鉴'],
        ['achievements', '🏆 宗门成就墙'],
      ];
      this.currentTab = this.currentTab || 'pillars';
      this._renderTabs(tabsEl, tabs);
      if (this.currentTab === 'achievements') renderAchievementsPanel(bodyEl, this.game);
      else if (this.currentTab === 'bestiary') this._renderBestiaryBody(bodyEl);
      else this._renderCodexBody(bodyEl, this.currentTab);
    }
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
    let collectors = 0, houses = 0;
    const sw = g.worlds?.surface;
    if (sw) {
      if (typeof World.forEachLoadedTile === 'function') {
        World.forEachLoadedTile(sw, (t) => {
          if (t?.building?.id === 'collector') collectors++;
          else if (t?.building?.id === 'bed_house') houses++;
        });
      } else if (sw.tiles) {
        for (const row of sw.tiles) {
          for (const t of row) {
            if (t?.building?.id === 'collector') collectors++;
            else if (t?.building?.id === 'bed_house') houses++;
          }
        }
      }
    }
    const capacity = 500 + collectors * 250 + houses * 120;
    let totalItems = 0, uniqueTypes = 0;
    for (const [id, def] of Object.entries(ITEMS)) {
      if (def.cat === 'currency') continue;
      const qty = Math.floor(g.inv[id] || 0);
      if (qty > 0) {
        totalItems += qty;
        uniqueTypes += 1;
      }
    }
    return { collectors, houses, capacity, totalItems, uniqueTypes };
  }

  _itemDescWithCropMeta(id, def) {
    let text = def.desc || '';
    if (def.cat === 'seed' && def.crop && CROPS[def.crop]) {
      const c = CROPS[def.crop];
      const sList = (c.seasons || []).map(s => SEASON_CN[s] || s).join('/');
      const yieldItem = ITEMS[c.yieldItem];
      const sellEst = yieldItem ? getSellPrice(this.game, c.yieldItem) : 0;
      const meta = `适种：${sList} · 收获 ${c.yieldMin}~${c.yieldMax} 份${yieldItem?.name || c.name}（约 🪙${sellEst}/份）`;
      text = text ? `${text}（${meta}）` : meta;
    }
    return text || '灵域珍藏物资。';
  }

  // ===== [E] 随身行囊（第一行同步底部快捷栏，双点任意两格即刻交换！） & 宗门总仓库 =====
  _renderInventoryBody(bodyEl, tab) {
    const g = this.game;
    g.syncBackpack?.();
    const wh = this._getWarehouseStats();

    if (tab === 'grid') {
      const topBar = document.createElement('div');
      topBar.className = 'inv-filter-row';
      const tip = document.createElement('div');
      tip.className = 'inv-swap-tip';
      tip.innerHTML = this.selectedBackpackIdx !== null
        ? `✨ 已选中第 <b>${this.selectedBackpackIdx + 1}</b> 格 — <b>点击任意另一格即可交换位置</b>（亦可直接拖拽任意物品格！）`
        : `💡 <b>第一行 (1–0) 即底部快捷栏</b>：支持<b>直接拖拽</b>或<b>双点两格交换</b>，武器/重炮/法诀卷轴/种子/工具可自由摆放在任意格！`;

      const rightTools = document.createElement('div');
      rightTools.style.cssText = 'display:flex;align-items:center;gap:6px;flex-wrap:wrap;';
      const sortBtn = document.createElement('button');
      sortBtn.className = 'btn-secondary btn-sm';
      sortBtn.textContent = '✨ 整理行囊';
      sortBtn.addEventListener('click', () => {
        g.sortBackpackStorage();
        this.selectedBackpackIdx = null;
        this.renderModal();
      });
      const capPill = document.createElement('div');
      capPill.className = 'inv-capacity-pill mono';
      capPill.textContent = `📦 库容 ${wh.totalItems}/${wh.capacity} · ${wh.uniqueTypes} 类`;
      rightTools.append(sortBtn, capPill);
      topBar.append(tip, rightTools);
      bodyEl.appendChild(topBar);

      const bp = g.backpackSlots || [];
      const totalSlots = Math.max(30, Math.ceil(bp.length / 10) * 10);

      const makeSlotEl = (idx, isHotbarRow) => {
        const entry = bp[idx] || null;
        const info = entry ? g.getSlotDisplayInfo(entry) : null;
        const isSwapSel = this.selectedBackpackIdx === idx;
        const isEquippedRow1 = isHotbarRow && g.activeHotbar === idx;
        const keyTxt = isHotbarRow ? (idx === 9 ? '0' : String(idx + 1)) : '';

        const el = document.createElement('div');
        el.className = `bp-slot ${isHotbarRow ? 'bp-row1' : ''} ${!entry ? 'empty' : ''} ${isSwapSel ? 'swap-selected' : ''} ${isEquippedRow1 ? 'active-held' : ''}`;
        el.title = entry ? `${info?.name || entry.id}${info?.count != null ? ` ×${info.count}` : ''}（点击选中/交换）` : '空行囊格（点击可将已选中物品移入此格）';
        if (entry && info) {
          el.innerHTML = `
            ${keyTxt ? `<span class="bp-key">${keyTxt}</span>` : ''}
            ${info.count != null ? `<span class="bp-qty">${info.count}</span>` : ''}
            ${this._pxIconHtml(info.iconKey, info.icon, 'px-icon-slot')}
            <span class="bp-name">${this._esc(info.shortName)}</span>
          `;
        } else {
          el.innerHTML = `${keyTxt ? `<span class="bp-key">${keyTxt}</span>` : ''}`;
        }

        el.draggable = true;
        el.dataset.slotIdx = String(idx);
        el.addEventListener('dragstart', (e) => {
          if (!entry) { e.preventDefault(); return; }
          e.dataTransfer.effectAllowed = 'move';
          e.dataTransfer.setData('text/plain', String(idx));
          el.classList.add('dragging');
        });
        el.addEventListener('dragend', () => el.classList.remove('dragging'));
        el.addEventListener('dragover', (e) => {
          e.preventDefault();
          e.dataTransfer.dropEffect = 'move';
          el.classList.add('drag-over');
        });
        el.addEventListener('dragleave', () => el.classList.remove('drag-over'));
        el.addEventListener('drop', (e) => {
          e.preventDefault();
          el.classList.remove('drag-over');
          const from = Number(e.dataTransfer.getData('text/plain'));
          if (!Number.isNaN(from) && from !== idx) {
            g.swapBackpackSlots(from, idx);
            this.selectedBackpackIdx = null;
            this.renderModal();
          }
        });

        el.addEventListener('click', () => {
          if (this.selectedBackpackIdx === null) {
            if (!entry) return;
            this.selectedBackpackIdx = idx;
            g.audio.play('click');
            this.renderModal();
          } else if (this.selectedBackpackIdx === idx) {
            this.selectedBackpackIdx = null;
            g.audio.play('click');
            this.renderModal();
          } else {
            g.swapBackpackSlots(this.selectedBackpackIdx, idx);
            this.selectedBackpackIdx = null;
            this.renderModal();
          }
        });
        return el;
      };

      // 第一行：快捷物品栏 (1-0) 专属高亮木框
      const row1Wrap = document.createElement('div');
      row1Wrap.className = 'bp-section bp-section-hotbar';
      const row1Label = document.createElement('div');
      row1Label.className = 'bp-section-label';
      row1Label.innerHTML = `<span>⭐ 快捷物品栏（1–0，与底部工具栏实时同步）</span><span class="mono" style="color:var(--text-muted)">滚轮 / 数字键 1-0 切换</span>`;
      const row1Grid = document.createElement('div');
      row1Grid.className = 'bp-grid-10';
      for (let i = 0; i < 10; i++) row1Grid.appendChild(makeSlotEl(i, true));
      row1Wrap.append(row1Label, row1Grid);
      bodyEl.appendChild(row1Wrap);

      // 第二、三行及扩展行：行囊格
      const restWrap = document.createElement('div');
      restWrap.className = 'bp-section';
      const restLabel = document.createElement('div');
      restLabel.className = 'bp-section-label';
      restLabel.innerHTML = `<span>🎒 随身行囊（点击任意格再点上方 1–0 栏即可换入快捷栏）</span>`;
      const restGrid = document.createElement('div');
      restGrid.className = 'bp-grid-10';
      for (let i = 10; i < totalSlots; i++) restGrid.appendChild(makeSlotEl(i, false));
      restWrap.append(restLabel, restGrid);
      bodyEl.appendChild(restWrap);

      // 底部精致物品检视与操作条
      const inspIdx = this.selectedBackpackIdx !== null ? this.selectedBackpackIdx : g.activeHotbar;
      const inspSlot = bp[inspIdx] || null;
      const insp = document.createElement('div');
      insp.className = 'bp-inspector-bar';
      if (inspSlot) {
        const info = g.getSlotDisplayInfo(inspSlot);
        const def = inspSlot.type === 'item' ? ITEMS[inspSlot.id] : null;
        const sellP = def ? getSellPrice(g, inspSlot.id) : 0;
        const descText = def ? this._itemDescWithCropMeta(inspSlot.id, def) : (info?.desc || '');
        const stats = [];
        if (def?.cat === 'scroll') {
          stats.push(`✨ 消耗灵气 ${def.qiCost || 25}`);
          stats.push(`☯️ 需 ${REALMS[def.reqRealm || 0]?.name || '炼气一层'}`);
          if (def.cd) stats.push(`⏱️ 冷却 ${def.cd}s`);
          stats.push('📖 无限施放');
        }
        if (def?.hp) stats.push(`❤️ +${def.hp}`);
        if (def?.hunger) stats.push(`🍚 +${def.hunger}`);
        if (def?.sanity) stats.push(`☯️ +${def.sanity}`);
        if (def?.qi) stats.push(`✨ +${def.qi}`);
        if (def?.cult) stats.push(`🔮 +${def.cult}`);
        if (def?.cureBleed) stats.push('🩹 止血');
        if (def?.cureInfect) stats.push('💊 驱毒');

        insp.innerHTML = `
          <div class="inv-preview-frame">${this._pxIconHtml(info?.iconKey || inspSlot.id, info?.icon || '📦', 'px-icon-lg')}</div>
          <div class="bp-insp-info">
            <div class="bp-insp-head">
              <span class="inv-insp-title">${this._esc(info?.name || inspSlot.id)}</span>
              ${def?.cat === 'scroll' ? `<span class="badge-tag" style="color:var(--neon-cyan)">✨ 修仙法诀卷轴</span>` : info?.count != null ? `<span class="badge-tag">持有 ${info.count}</span>` : `<span class="badge-tag">随身装备/工具</span>`}
              ${sellP > 0 ? `<span class="badge-tag">🪙 估价 ${sellP}/件</span>` : ''}
            </div>
            <div class="bp-insp-desc">${this._esc(descText)}</div>
            ${stats.length ? `<div class="inv-stat-tags" style="margin-top:4px;">${stats.map(s => `<span class="inv-stat-chip">${s}</span>`).join('')}</div>` : ''}
          </div>
          <div class="bp-insp-actions" id="bpInspActions"></div>
        `;
        const actBox = insp.querySelector('#bpInspActions');
        if (def?.cat === 'scroll') {
          const hintBtn = document.createElement('button');
          hintBtn.className = 'btn-primary btn-sm';
          hintBtn.textContent = inspIdx < 10 ? '✨ 手持此法诀' : '📌 移至快捷栏施放';
          hintBtn.addEventListener('click', () => {
            if (inspIdx < 10) {
              g.selectHotbar(inspIdx);
              this.closeModal();
              g.toast(`✨ 已手持【${def.name}】，左键点击战场方向即可施法！`, 'good');
            } else {
              g.bindItemToHotbar(inspSlot.id, 9);
              this.selectedBackpackIdx = null;
              this.renderModal();
            }
          });
          actBox.appendChild(hintBtn);
        } else if (def && (typeof g.isItemUsable === 'function' ? g.isItemUsable(inspSlot.id) : (def.hunger || def.hp || def.qi || def.sanity || def.cult || def.cureBleed || def.cureInfect || def.cat === 'boss'))) {
          const useBtn = document.createElement('button');
          useBtn.className = def.cat === 'boss' ? 'btn-danger btn-sm' : 'btn-primary btn-sm';
          useBtn.textContent = def.cat === 'boss'
            ? '👹 祭出召魔'
            : inspSlot.id === 'formation_patch_box'
              ? '🧰 启封续阵匣'
              : inspSlot.id === 'battery'
                ? '🔋 充能护山大阵'
                : inspSlot.id === 'sky_lantern'
                  ? '🏮 放飞孔明灯'
                  : '🍽️ 立即使用';
          useBtn.addEventListener('click', () => {
            g.useConsumable(inspSlot.id);
            if (def.cat === 'boss' || inspSlot.id === 'sky_lantern') this.closeModal();
            else { this.selectedBackpackIdx = null; this.renderModal(); }
          });
          actBox.appendChild(useBtn);
        } else if (inspSlot.type === 'weapon') {
          const eqBtn = document.createElement('button');
          eqBtn.className = 'btn-primary btn-sm';
          eqBtn.textContent = g.player.weapon === inspSlot.id ? '✓ 已手持' : '⚔️ 装备为主武器';
          eqBtn.disabled = g.player.weapon === inspSlot.id;
          eqBtn.addEventListener('click', () => {
            g.player.weapon = inspSlot.id;
            g.audio.play('click');
            g.toast(`⚔️ 已装备主武器【${EQUIPMENT.weapons[inspSlot.id]?.name || inspSlot.id}】！`, 'good');
            this.renderModal();
          });
          actBox.appendChild(eqBtn);
        } else if (inspSlot.type === 'build') {
          const bBtn = document.createElement('button');
          bBtn.className = 'btn-primary btn-sm';
          bBtn.textContent = '📐 手持铺设';
          bBtn.addEventListener('click', () => {
            g.buildSelection = inspSlot.id;
            this.closeModal();
          });
          actBox.appendChild(bBtn);
        }
        if (this.selectedBackpackIdx !== null) {
          const cancelBtn = document.createElement('button');
          cancelBtn.className = 'btn-secondary btn-sm';
          cancelBtn.textContent = '取消选中';
          cancelBtn.addEventListener('click', () => { this.selectedBackpackIdx = null; this.renderModal(); });
          actBox.appendChild(cancelBtn);
        }
      } else {
        insp.innerHTML = `<div style="color:var(--text-muted);font-size:12px;">点击上方任意物品格查看详情；连续点击两个格子即可自由交换快捷栏与行囊位置！</div>`;
      }
      bodyEl.appendChild(insp);
    } else {
      // Tab 2: 宗门总仓库与当前装备槽
      const wDef = EQUIPMENT.weapons[g.player.weapon] || EQUIPMENT.weapons.wood_sword;
      const aDef = EQUIPMENT.armors[g.player.armor] || EQUIPMENT.armors.cloth_robe;
      const rDef = g.player.relic ? EQUIPMENT.relics[g.player.relic] : null;
      const pct = Math.min(100, Math.round((wh.totalItems / Math.max(1, wh.capacity)) * 100));
      const masterUrl = getPortraitDataUrl('player');
      const curRealm = REALMS[g.player.realm] || REALMS[0];

      bodyEl.innerHTML = `
        <div class="panel-box" style="margin-bottom:12px;">
          <h3>⚔️ 掌门法相与当前装备槽</h3>
          <div class="wh-master-row">
            <div class="wh-portrait-card">
              <img class="portrait-master" src="${masterUrl}" alt="" draggable="false" />
              <div class="wh-portrait-meta">
                <div style="font-family:var(--font-serif);font-size:15px;font-weight:700;color:var(--gold)">${this._esc(g.player.name)}</div>
                <div style="font-size:11px;color:#e6d8be;">${this._esc(g.sectName)} · ${this._esc(curRealm.name)}</div>
                <div style="font-size:10.5px;color:var(--neon-cyan);">❤️ ${Math.ceil(g.player.hp)}/${g.player.maxHp} · ✨ ${Math.ceil(g.player.qi)}/${g.player.maxQi}</div>
              </div>
            </div>
            <div class="equip-slot-grid" style="flex:1;margin-bottom:0;">
              <div class="equip-slot-card">
                <div class="equip-slot-icon">${this._pxIconHtml(wDef.id, wDef.icon, 'px-icon-slot')}</div>
                <div>
                  <div style="font-size:11px;color:var(--text-muted)">主武器</div>
                  <div style="font-weight:700;color:#fff5df">${this._esc(wDef.name)}</div>
                  <div style="font-size:11px;color:var(--gold)">攻击 ${wDef.dmg} · 射程 ${wDef.range}</div>
                </div>
              </div>
              <div class="equip-slot-card">
                <div class="equip-slot-icon">${this._pxIconHtml(aDef.id, aDef.icon, 'px-icon-slot')}</div>
                <div>
                  <div style="font-size:11px;color:var(--text-muted)">护甲道袍</div>
                  <div style="font-weight:700;color:#fff5df">${this._esc(aDef.name)}</div>
                  <div style="font-size:11px;color:var(--neon-cyan)">防御 ${aDef.def} · 气血 +${aDef.hpBonus}</div>
                </div>
              </div>
              <div class="equip-slot-card">
                <div class="equip-slot-icon">${rDef ? this._pxIconHtml(rDef.id, rDef.icon, 'px-icon-slot') : '🔮'}</div>
                <div>
                  <div style="font-size:11px;color:var(--text-muted)">法宝饰品</div>
                  <div style="font-weight:700;color:#fff5df">${rDef ? this._esc(rDef.name) : '空置'}</div>
                  <div style="font-size:11px;color:var(--text-muted)">${rDef ? this._esc(rDef.desc.slice(0, 18)) : '锻造炼丹后穿戴'}</div>
                </div>
              </div>
            </div>
          </div>
          <div id="whEquipBtns" style="display:flex;gap:8px;flex-wrap:wrap;margin-top:10px;"></div>
        </div>
        <div class="panel-box">
          <h3>📦 宗门总仓库容量概况</h3>
          <div style="display:flex;justify-content:space-between;font-size:12px;color:#e6d8be;">
            <span>已存物资：<b>${wh.totalItems}</b> 件（共 <b>${wh.uniqueTypes}</b> 种）</span>
            <span>库容上限：<b>${wh.capacity}</b>（基础500 + ${wh.collectors}座储物枢纽×250 + ${wh.houses}座弟子居×120）</span>
          </div>
          <div class="warehouse-bar-track"><div class="warehouse-bar-fill" style="width:${pct}%"></div></div>
          <p style="font-size:11.5px;color:var(--text-muted);line-height:1.6;">
            宗门随身行囊与所有【吸灵储物枢纽】无缝互通：天工产线自动采掘冶炼的精铁、赤铜、纯化灵石与弹药将直接汇入此处。走近任意储物枢纽按 <b>F</b> 亦可随时检视库藏！
          </p>
          <div style="margin-top:10px;display:flex;gap:8px;">
            <button id="btnGoInvGrid" class="btn-primary btn-sm">🎒 返回格子栏整理与绑定快捷栏</button>
          </div>
        </div>
      `;

      bodyEl.querySelector('#btnGoInvGrid')?.addEventListener('click', () => {
        this.currentTab = 'grid';
        this.renderModal();
      });
      const eqBtns = bodyEl.querySelector('#whEquipBtns');
      if (eqBtns && g.isUnlocked('craft')) {
        const b = document.createElement('button');
        b.className = 'btn-secondary btn-sm';
        b.textContent = '⚒️ 前往【装备炼丹 I】更换或锻造神兵';
        b.addEventListener('click', () => this.openModal('craft', 'weapons'));
        eqBtns.appendChild(b);
      }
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
    const curDoc = doctrines[sf.doctrine] || Object.values(doctrines)[0] || { icon: '☯️', name: '八卦阵', color: '#38f9d7' };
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
          <span style="font-weight:700;color:#d8b4fe;font-size:12.5px;">☯️ 宗门物理护山大阵 · ${this._esc(sf.tierName || '未成阵')}</span>
          <span class="badge-tag" style="margin-left:6px;border-color:${curDoc.color};color:${curDoc.color}">${curDoc.icon} ${this._esc(curDoc.name)}</span>
          ${sf.active && !sf.powered ? '<span class="badge-tag" style="margin-left:4px;border-color:#f87171;color:#fca5a5;">⚡ 电力不足</span>' : ''}
          ${breachNames.length > 0 ? `<span class="badge-tag" style="margin-left:4px;border-color:#ef4444;color:#fecaca;">⚠️ 缺口：${this._esc(breachNames.join('、'))}</span>` : ''}
        </div>
        <div style="font-size:11px;color:var(--text-muted);">
          灵柱 <b style="color:var(--gold)">${sf.pillarCount || 0}</b> 根 · 耗电 <b>${sf.powerReq || 0}kW</b> · 累计挡伤 <b style="color:var(--neon-cyan)">${Math.round(sf.totalBlocked || 0)}</b>
        </div>
      </div>
      <div class="formation-shield-track" title="护山阵盾：${Math.round(sf.shield || 0)} / ${Math.round(sf.maxShield || 0)}（多余电力自动充能）">
        <div class="formation-shield-fill" style="width:${pct.toFixed(1)}%;background:linear-gradient(90deg, ${curDoc.color}, #38f9d7);"></div>
      </div>
      <div style="display:flex;justify-content:space-between;align-items:center;font-size:11px;color:#d8d0c4;gap:8px;flex-wrap:wrap;">
        <span>🛡️ 阵盾 <b>${Math.round(sf.shield || 0)}</b> / ${Math.round(sf.maxShield || 0)} ${sf.rechargeRate > 0 ? `<span style="color:#6ee7b7">(+${sf.rechargeRate.toFixed(1)}/s)</span>` : ''}</span>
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
      btn.textContent = `${doc.icon} ${doc.shortName || doc.name}${isCur ? ' ✓' : unlocked ? '' : ' (1芯)'}`;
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
    battBtn.textContent = `🔋 电池紧急充能 (${battQty})`;
    battBtn.title = '燃烧 1~2 颗聚灵电池立即为护山阵盾补充 220~440 护盾值';
    battBtn.addEventListener('click', () => {
      Formation.emergencyBatteryCharge?.(g);
      g.syncBackpack?.();
      this.renderModal();
    });

    const patchBtn = document.createElement('button');
    patchBtn.type = 'button';
    patchBtn.className = patchQty > 0 ? 'btn-primary btn-sm' : 'btn-secondary btn-sm';
    patchBtn.textContent = `🧰 续阵匣瞬修 (${patchQty})`;
    patchBtn.title = '消耗 1 只同门发明【续阵匣】：瞬间修复全部受损灵柱、重构已毁断柱并回复 45% 阵盾！';
    patchBtn.addEventListener('click', () => {
      const res = Formation.useFormationPatchBox?.(g);
      if (res?.ok) g.syncBackpack?.();
      this.renderModal();
    });

    const prioBtn = document.createElement('button');
    prioBtn.type = 'button';
    prioBtn.className = isFormPrio ? 'btn-primary btn-sm' : 'btn-secondary btn-sm';
    prioBtn.textContent = isFormPrio ? '⚡ 配电：☯️ 护山优先 (切换)' : '⚡ 配电：⚙️ 工业优先 (切换)';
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
        📊 ${an.windowSec || 60}秒天工产销分析
        <span style="font-weight:400;color:var(--text-muted);font-size:11px;margin-left:6px;">
          运转 ${cnt.running} · 待机 ${cnt.idle} · 工业供电 ${indPct}% · 护山供电 ${defPct}%
        </span>
      </span>
    `;
    const prioBtn = document.createElement('button');
    prioBtn.type = 'button';
    prioBtn.className = isFormPrio ? 'btn-primary btn-sm' : 'btn-secondary btn-sm';
    prioBtn.style.cssText = 'font-size:10.5px;padding:3px 8px;';
    prioBtn.textContent = isFormPrio ? '⚡ 配电：护山优先' : '⚡ 配电：工业优先';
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
          <span>${this._pxIconHtml(row.id, row.icon || '📦', 'px-icon-sm')} ${this._esc(row.name)}</span>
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
      lbl.textContent = `🚨 瓶颈 (${bns.length}) 一键定位：`;
      bnRow.appendChild(lbl);
      const stLabels = { no_power: '缺电', no_ore: '无矿', jammed: '堵塞' };
      for (const bn of bns.slice(0, 8)) {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = `bottleneck-jump-btn ${bn.status === 'jammed' ? 'jammed' : bn.status === 'no_ore' ? 'no_ore' : ''}`;
        const stTxt = stLabels[bn.status] || bn.status;
        btn.textContent = `🎯 ${bn.icon || '⚙️'}${bn.name}(${bn.tx},${bn.ty})·${stTxt}`;
        btn.title = `${bn.reason}\n点击关闭面板并立即将镜头定位至该建筑！`;
        btn.addEventListener('click', () => {
          this.closeModal();
          g.panCameraToTile?.(bn.tx, bn.ty, `${bn.name}·${stTxt}`);
        });
        bnRow.appendChild(btn);
      }
    } else if (cnt.total > 0) {
      bnRow.innerHTML = `<span style="font-size:11px;color:#6ee7b7;">✓ 全线 ${cnt.total} 台工业机器运转通畅，当前零缺电/缺矿/堵塞瓶颈！</span>`;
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
    lbl.textContent = '📐 自定义蓝图：';
    bar.appendChild(lbl);

    const capBtn = document.createElement('button');
    capBtn.type = 'button';
    capBtn.className = 'btn-primary btn-sm';
    capBtn.style.cssText = 'font-size:11px;padding:3px 8px;';
    capBtn.textContent = '✂️ 框选复制产线';
    capBtn.title = '在地图上按住左键拖拽框选一段已建产线，自动清洗库存并收藏为可旋转蓝图！';
    capBtn.addEventListener('click', () => {
      this.closeModal();
      g.startBlueprintCaptureMode?.();
    });
    bar.appendChild(capBtn);

    const savedList = Array.isArray(g.customBlueprints) ? g.customBlueprints : [];
    lbl.textContent = `📐 自定义蓝图 (${savedList.length})：`;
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
        placeBtn.textContent = `${bp.icon || '📐'} ${bp.name || '自定义产线'} (${bpW}×${bpH})`;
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
        delBtn.textContent = '✕';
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
    const g = this.game;
    const tp = g.factoryThroughput || { itemsPerMin: 0, deliveredPerMin: 0, beltMovesPerMin: 0, activeMachines: 0, droneCount: 0 };
    const delivered = Math.round(tp.deliveredPerMin ?? tp.itemsPerMin ?? 0);
    const beltMoves = Math.round(tp.beltMovesPerMin ?? tp.itemsPerMin ?? 0);
    if (tab === 'factory' || tp.activeMachines > 0 || tp.droneCount > 0) {
      const tpBar = document.createElement('div');
      tpBar.className = 'factory-throughput-bar';
      tpBar.innerHTML = `
        <span>⚙️ <b>天工灵网实时产线监测</b></span>
        <div class="throughput-metrics">
          <span class="throughput-pill" title="真正完成冶炼/装配并入库的成品速率">📦 真实入库 ${delivered} 件/分</span>
          <span class="throughput-pill" title="传送带与无人机搬运节拍">➡️ 搬运 ${beltMoves} 次/分</span>
          <span class="throughput-pill">🏭 机器 ${tp.activeMachines || 0} 台</span>
          <span class="throughput-pill">🛸 无人机 ${tp.droneCount || 0} 架</span>
          <span class="throughput-pill ${g.power.use > g.power.gen ? 'warn' : ''}">⚡ 电网 ${g.power.gen}/${g.power.use}kW</span>
        </div>
      `;
      const reliefInfo = typeof Strategy.canClaimTutorialReliefKit === 'function'
        ? Strategy.canClaimTutorialReliefKit(g)
        : { canClaim: false };
      if (reliefInfo?.canClaim) {
        const reliefBtn = document.createElement('button');
        reliefBtn.className = 'btn-secondary btn-sm';
        reliefBtn.textContent = '🧰 领教学器材';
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
      label.textContent = '📐 一键产线模组：';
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
        btn.textContent = `${locked ? '🔒' : (st.icon || '📐')} ${st.name}`;
        btn.addEventListener('click', () => {
          if (locked) {
            g.audio.play('click');
            g.toast(`🔒 请先在【演化三大树 K】研究科技【${reqName}】，即可一键铺设【${st.name}】！`, 'warn');
            return;
          }
          g.activeBlueprint = null;
          g.blueprintCaptureBox = null;
          g.buildSelection = `__stamp__:${st.id}`;
          this.closeModal();
          g.audio.play('click');
          g.toast(`📐 已选定一键模组【${st.name}】，左键点击空旷平地（钻机位可直对矿脉）即可整线落地！`, 'good');
        });
        strip.appendChild(btn);
      }
      bodyEl.appendChild(strip);
    }

    // 宗门风水评级卡片（在殿宇与薪火农耕页签清晰展示布局加成与重工降噪提示）
    if (tab === 'colony' || tab === 'survival') {
      const fsCard = this._createFengshuiCard();
      if (fsCard) bodyEl.appendChild(fsCard);
    }

    const list = Object.values(BUILDINGS).filter(b => {
      if (b.hostileOnly) return false;
      if (b.minUnlock && !g._devGodMode && !g.isUnlocked(b.minUnlock)) return false;
      return tab === 'survival' ? (b.cat === 'survival' || b.cat === 'farming') : b.cat === tab;
    });
    const bar = document.createElement('div');
    bar.style.cssText = 'display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;gap:8px;flex-wrap:wrap;';
    bar.innerHTML = `<span style="color:var(--text-muted);font-size:12px;">选定建筑后在地图左键放置，按 <b>T</b> 旋转传送带/机器/蓝图方向，<b>右键</b>退出建造。</span>`;
    const demBtn = document.createElement('button');
    demBtn.className = 'btn-danger btn-sm';
    demBtn.textContent = '🔨 拆除建筑';
    demBtn.addEventListener('click', () => {
      g.activeBlueprint = null;
      g.blueprintCaptureBox = null;
      g.buildSelection = '__demolish__';
      this.closeModal();
      g.toast('已进入拆除模式：左键点击我方建筑拆除并返还一半材料', 'warn');
    });
    bar.appendChild(demBtn);
    bodyEl.appendChild(bar);

    const grid = document.createElement('div');
    grid.className = 'card-grid';
    for (const b of list) {
      const locked = b.reqTech && !g.hasTech(b.reqTech);
      const reqName = b.reqTech ? (TECHS.find(t => t.id === b.reqTech)?.name || b.reqTech) : '';
      const card = document.createElement('div');
      card.className = `item-card ${!locked ? '' : 'locked'}`;
      card.innerHTML = `
        <div class="item-card-head">
          <span class="item-card-title">${this._pxIconHtml(b.id, b.icon, 'px-icon')} ${b.name}</span>
          ${b.powerGen ? `<span class="badge-tag">+${b.powerGen}kW</span>` : b.powerUse ? `<span class="badge-tag">-${b.powerUse}kW</span>` : ''}
        </div>
        <div class="item-card-desc">${b.desc}</div>
        <div class="cost-row">${this._costHtml(b.cost)}</div>
      `;
      const btn = document.createElement('button');
      if (locked) {
        btn.className = 'btn-secondary btn-sm';
        btn.disabled = true;
        btn.textContent = `🔒 需科技：${reqName}`;
      } else {
        btn.className = 'btn-primary btn-sm';
        btn.textContent = '📐 选定营造';
        btn.addEventListener('click', () => {
          g.activeBlueprint = null;
          g.blueprintCaptureBox = null;
          g.buildSelection = b.id;
          this.closeModal();
          g.toast(`已选择营造【${b.name}】，左键点击空地放置，按 T 旋转方向`);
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
    title.textContent = '⚔️ 一键配装预设：';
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
      applyBtn.textContent = preset ? `⚔️ ${labels[i]} · ${wName.slice(0, 4)}` : `${labels[i]} (空)`;
      applyBtn.title = preset
        ? `点击一键换装：武器 ${wName} / 护甲 ${EQUIPMENT.armors[preset.armor]?.name || '无'} / 法宝 ${EQUIPMENT.relics[preset.relic]?.name || '无'}${preset.scrolls?.length ? ` / 卷轴×${preset.scrolls.length}` : ''}`
        : `尚未保存，点击右侧「💾存」记录当前全身装备与快捷栏卷轴`;
      applyBtn.addEventListener('click', () => {
        if (g.applyLoadoutPreset(i)) this.renderModal();
      });

      const saveBtn = document.createElement('button');
      saveBtn.className = 'loadout-save-btn';
      saveBtn.textContent = '💾存';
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
      const filterBar = document.createElement('div');
      filterBar.className = 'recipe-filter-bar';
      const craftableCount = visibleRecipes.filter(r => !(r.reqTech && !g.hasTech(r.reqTech)) && maxBatchOf(r) >= 1).length;
      filterBar.innerHTML = `<span style="font-size:12px;color:var(--text-muted);">当前可立即炼制 <b style="color:var(--neon-cyan)">${craftableCount}</b> 项配方 · 点 <b>★</b> 收藏置顶 · 红绿标实时追踪缺料</span>`;
      const favToggle = document.createElement('button');
      favToggle.className = `btn-sm ${this.recipeFavOnly ? 'btn-primary' : 'btn-secondary'}`;
      favToggle.textContent = `★ 只看收藏 (${favSet.size})`;
      favToggle.addEventListener('click', () => {
        this.recipeFavOnly = !this.recipeFavOnly;
        g.audio.play('click');
        this.renderModal();
      });
      filterBar.appendChild(favToggle);
      bodyEl.appendChild(filterBar);

      const ordered = [...visibleRecipes]
        .filter(r => !this.recipeFavOnly || favSet.has(r.id))
        .sort((a, b) => (favSet.has(b.id) ? 1 : 0) - (favSet.has(a.id) ? 1 : 0));

      if (ordered.length === 0) {
        bodyEl.innerHTML += '<p style="color:var(--text-muted)">暂无已收藏配方，取消勾选「只看收藏」并点击配方右上角 ☆ 即可星标置顶！</p>';
        return;
      }

      const doBatchCraft = (r, times) => {
        const qty = Math.max(1, Math.min(times, maxBatchOf(r)));
        if (qty < 1 || maxBatchOf(r) < 1) {
          g.toast('材料不足，请查看红色缺料项！', 'warn');
          return;
        }
        const scaledCost = {};
        for (const [k, v] of Object.entries(r.in || {})) scaledCost[k] = v * qty;
        if (!g.consumeCost(scaledCost)) { g.toast('材料不足！', 'warn'); return; }
        for (const [k, v] of Object.entries(r.out || {})) g.addItem(k, v * qty);
        g.stats.craftsDone = (g.stats.craftsDone || 0) + qty;
        g.audio.play('harvest');
        const outTxt = Object.entries(r.out).map(([k, v]) => `${ITEMS[k]?.name || k}×${v * qty}`).join(' ');
        g.toast(`⚗️ 批量炼制成功 (×${qty})：${outTxt}`, 'good');
        evaluateTutorial(g);
        this.renderModal();
      };

      for (const r of ordered) {
        const locked = r.reqTech && !g.hasTech(r.reqTech);
        const isFav = favSet.has(r.id);
        const maxC = locked ? 0 : maxBatchOf(r);
        const firstOut = Object.keys(r.out)[0];
        const card = document.createElement('div');
        card.className = `item-card ${isFav ? 'unlocked' : ''}`;
        const outTxt = Object.entries(r.out).map(([k, v]) => `${ITEMS[k]?.name || k}×${v}`).join(' ');
        card.innerHTML = `
          <div class="item-card-head">
            <span class="item-card-title">${this._pxIconHtml(firstOut, ITEMS[firstOut]?.icon || '⚗️', 'px-icon')} ${r.name}</span>
            <div style="display:flex;align-items:center;gap:4px;">
              <span class="badge-tag">${outTxt}</span>
              <button type="button" class="recipe-fav-btn ${isFav ? 'fav' : ''}" title="${isFav ? '取消收藏' : '收藏并置顶此配方'}">${isFav ? '★' : '☆'}</button>
            </div>
          </div>
          <div class="item-card-desc">${r.desc}</div>
          <div class="cost-row">${this._costHtmlRich(r.in)}</div>
        `;
        card.querySelector('.recipe-fav-btn')?.addEventListener('click', () => {
          g.toggleFavoriteRecipe(r.id);
          this.renderModal();
        });
        if (locked) {
          const btn = document.createElement('button');
          btn.className = 'btn-secondary btn-sm'; btn.disabled = true;
          btn.textContent = `🔒 需科技：${TECHS.find(t => t.id === r.reqTech)?.name}`;
          card.appendChild(btn);
        } else {
          const row = document.createElement('div');
          row.className = 'craft-batch-row';
          const b1 = document.createElement('button');
          b1.className = 'btn-primary btn-sm';
          b1.disabled = maxC < 1;
          b1.textContent = '⚗️ ×1';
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
        grid.appendChild(card);
      }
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
        card.className = `item-card ${equipped ? 'active-card' : owned ? 'unlocked' : ''} ${rarityCls}`;
        card.innerHTML = `
          <div class="item-card-head">
            <span class="item-card-title">${this._pxIconHtml(w.id, w.icon, 'px-icon')} ${w.name}</span>
            <span class="badge-tag">攻 ${effDmg}${affInfo && safeMult > 1 ? ` (${safeMult.toFixed(2)}×)` : ''}</span>
          </div>
          <div class="item-card-desc">${w.desc}</div>
          ${affInfo ? `
            <div class="reforge-affix-row">
              <span class="rarity-pill" style="color:${rarColor};background:${rarBg}">${this._esc(rarName)} ${safeMult.toFixed(2)}×</span>
              <span class="affix-pill" title="${this._esc(affInfo.affixDef?.desc || '')}">${affInfo.affixDef?.icon || '✨'} ${this._esc(affInfo.affixDef?.name || '灵纹')}</span>
              <div style="width:100%;font-size:10px;color:var(--text-muted);line-height:1.35;">${this._esc(affInfo.affixDef?.desc || '')}</div>
            </div>
          ` : ''}
          ${!owned ? `<div class="cost-row">${this._costHtml(w.cost)}</div>` : ''}
        `;
        const btn = document.createElement('button');
        if (equipped) {
          btn.className = 'btn-secondary btn-sm'; btn.disabled = true; btn.textContent = '✓ 已装备';
        } else if (owned) {
          btn.className = 'btn-primary btn-sm'; btn.textContent = '⚔️ 装备';
          btn.addEventListener('click', () => { g.player.weapon = w.id; g.audio.play('click'); this.renderModal(); });
        } else if (locked) {
          btn.className = 'btn-secondary btn-sm'; btn.disabled = true;
          btn.textContent = `🔒 需科技：${TECHS.find(t => t.id === w.reqTech)?.name}`;
        } else {
          btn.className = 'btn-primary btn-sm'; btn.textContent = '🔨 锻造并装备';
          btn.addEventListener('click', () => {
            if (!g.consumeCost(w.cost)) { g.toast('锻造材料不足！', 'warn'); return; }
            g.ownedEquip.push(w.id);
            g.player.weapon = w.id;
            g.syncBackpack?.();
            g.stats.craftsDone = (g.stats.craftsDone || 0) + 1;
            g.audio.play('gong');
            g.toast(`锻造并装备【${w.name}】！`, 'good');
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
          rfBtn.textContent = '🔥 淬炼';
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
            pearlBtn.textContent = '🦪 保仙';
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
        card.className = `item-card ${equipped ? 'active-card' : owned ? 'unlocked' : ''} ${rarityCls}`;
        card.innerHTML = `
          <div class="item-card-head"><span class="item-card-title">${this._pxIconHtml(a.id, a.icon, 'px-icon')} ${a.name}</span><span class="badge-tag">${a.slot === 'armor' ? `防${a.def} +${a.hpBonus}血` : '法宝饰品'}</span></div>
          <div class="item-card-desc">${a.desc}</div>
          ${affInfo ? `
            <div class="reforge-affix-row">
              <span class="rarity-pill" style="color:${rarColor};background:${rarBg}">${this._esc(rarName)} ${safeMult.toFixed(2)}×</span>
              <span class="affix-pill" title="${this._esc(affInfo.affixDef?.desc || '')}">${affInfo.affixDef?.icon || '✨'} ${this._esc(affInfo.affixDef?.name || '灵纹')}</span>
              <div style="width:100%;font-size:10px;color:var(--text-muted);line-height:1.35;">${this._esc(affInfo.affixDef?.desc || '')}</div>
            </div>
          ` : ''}
          ${!owned ? `<div class="cost-row">${this._costHtml(a.cost)}</div>` : ''}
        `;
        const btn = document.createElement('button');
        if (equipped) {
          btn.className = 'btn-secondary btn-sm'; btn.disabled = true; btn.textContent = '✓ 已穿戴';
        } else if (owned) {
          btn.className = 'btn-primary btn-sm'; btn.textContent = '🛡️ 穿戴';
          btn.addEventListener('click', () => {
            if (a.slot === 'armor') g.player.armor = a.id; else g.player.relic = a.id;
            g.audio.play('click'); this.renderModal();
          });
        } else if (locked) {
          btn.className = 'btn-secondary btn-sm'; btn.disabled = true;
          btn.textContent = `🔒 需科技：${TECHS.find(t => t.id === a.reqTech)?.name}`;
        } else {
          btn.className = 'btn-primary btn-sm'; btn.textContent = '🔨 炼制并穿戴';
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
          rfBtn.textContent = '🔥 淬炼';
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
            pearlBtn.textContent = '🦪 保仙';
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
        card.innerHTML = `
          <div class="item-card-head"><span class="item-card-title">${this._pxIconHtml(id, def.icon, 'px-icon')} ${this._esc(def.name)}</span><span class="badge-tag">库存 ${Math.floor(g.inv[id])}</span></div>
          <div class="item-card-desc">${this._esc(effs.join(' · '))}</div>
        `;
        const btn = document.createElement('button');
        btn.className = def.cat === 'boss' ? 'btn-danger btn-sm' : 'btn-primary btn-sm';
        btn.textContent = def.cat === 'boss'
          ? '👹 祭出召唤魔主！'
          : id === 'sky_lantern'
            ? '🏮 放飞祈福孔明灯'
            : id === 'formation_patch_box'
              ? '🧰 启封续阵匣瞬修大阵'
              : id === 'battery'
                ? '🔋 紧急为护山大阵充能'
                : '🍽️ 服用 / 使用';
        btn.addEventListener('click', () => {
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
      const curEra = ERAS[g.era] || ERAS[0];
      const top = document.createElement('div');
      top.className = 'tree-header-bar';
      top.innerHTML = `
        <div>当前纪元：<b style="color:var(--gold)">${curEra.name}</b>（已研 ${g.unlockedTechs.length}/${TECHS.length} 项）</div>
        <div class="tree-legend">
          <span><i class="tree-legend-dot" style="background:var(--gold)"></i>已掌握</span>
          <span><i class="tree-legend-dot" style="background:var(--neon-cyan)"></i>可研究</span>
          <span><i class="tree-legend-dot" style="background:#594126"></i>未解锁</span>
          <b style="color:var(--neon-cyan)">${this._pxIconHtml('science', '📘', 'px-icon-sm')} ${Math.floor(g.inv.science || 0)} 科研点</b>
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
        node.style.left = `${pos.x}px`;
        node.style.top = `${pos.y}px`;
        node.innerHTML = `
          <div class="tech-node-head">
            <span>${t.icon || (done ? '✅' : '📜')} ${t.name}</span>
          </div>
          <div class="tech-node-desc">${t.desc}</div>
          <div class="tech-node-foot">
            <span class="tech-cost-pill">${done ? '✓ 已掌握' : `📘 ${t.cost}`}</span>
            ${!done && canReq ? `<button class="btn-primary btn-sm" style="padding:2px 8px;font-size:10.5px;">研究</button>` : `<span style="font-size:10px;color:var(--text-muted)">${done ? '完备' : '🔒 未前置'}</span>`}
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
          <span>👑 <b>${this._esc(ult.title)}</b></span>
          <span class="badge-tag">${ult.victory ? '👑 已加冕 · 永恒自由纪元' : `当前第 ${Math.min(ult.stageIndex + 1, ult.total)}/${ult.total} 重天`}</span>
        </div>
        <div class="ultimate-stage-row">
          ${ult.stages.map(s => `
            <div class="ultimate-stage-chip ${s.done ? 'done' : s.current ? 'current' : ''}" title="${this._esc(s.desc)}">
              <div class="us-title">${s.done ? '✓ ' : ''}${s.icon} ${this._esc(s.name)}</div>
              <div class="us-sub">${this._esc(s.progressText || s.desc.slice(0, 14))}</div>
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
          unlocks.push({ key: 'campfire', icon: '🔥', name: '聚灵篝火' }, { key: 'bed_house', icon: '🏠', name: '青瓦弟子居' }, { key: 'academy', icon: '📚', name: '天工书院' });
        }
        const el = document.createElement('div');
        el.className = `era-milestone ${status}`;
        el.dataset.roman = ROMANS[era.id] || String(era.id + 1);
        el.innerHTML = `
          <div class="era-milestone-head">
            <span class="era-milestone-title">${era.name}</span>
            <span class="badge-tag">${status === 'current' ? '✦ 当前纪元' : status === 'passed' ? '✓ 已跨越' : `需累计 ${era.reqTechs} 项科技`}</span>
          </div>
          ${era.desc ? `<div style="font-size:11.5px;color:var(--text-muted)">${this._esc(era.desc)}</div>` : ''}
          ${era.bonus ? `<div class="era-bonus-line">✨ 永久纪元红利：${this._esc(era.bonus)}</div>` : ''}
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
      const curRealm = REALMS[p.realm] || REALMS[0];
      const canBreak = p.realm < REALMS.length - 1 && p.cult >= curRealm.reqCult;
      const cultPct = Math.min(100, Math.round((p.cult / Math.max(1, curRealm.reqCult)) * 100));

      const realmBox = document.createElement('div');
      realmBox.className = 'realm-chain-box';
      realmBox.innerHTML = `
        <div class="realm-chain-head">
          <div>
            <b style="font-family:var(--font-serif);font-size:16px;color:var(--gold)">☯️ 八重修仙境界经脉</b>
            <span style="margin-left:10px;font-size:12px;color:var(--text-muted)">当前：<b>${curRealm.name}</b> · 修为 <b style="color:var(--purple)">${Math.floor(p.cult)}/${curRealm.reqCult}</b> (${cultPct}%)</span>
          </div>
          <div id="daoBreakBtnWrap"></div>
        </div>
        <div class="realm-chain-track">
          ${REALMS.map((rm, idx) => `
            <div class="realm-node ${idx < p.realm ? 'passed' : idx === p.realm ? 'current' : ''}">
              <div class="realm-node-name">${idx < p.realm ? '✓ ' : ''}${rm.name}</div>
              <div class="realm-node-stat">血${rm.maxHp} 攻+${rm.dmgBonus}</div>
            </div>
          `).join('')}
        </div>
      `;
      const bWrap = realmBox.querySelector('#daoBreakBtnWrap');
      const bBtn = document.createElement('button');
      bBtn.className = canBreak ? 'btn-primary btn-sm btn-gold' : 'btn-secondary btn-sm';
      bBtn.disabled = !canBreak;
      bBtn.textContent = p.realm >= REALMS.length - 1 ? '✦ 已达飞升绝巅' : canBreak ? '⚡ 立即渡劫突破 (+1 道果点)' : `需 ${curRealm.reqCult} 修为渡劫`;
      bBtn.addEventListener('click', () => {
        triggerBreakthrough(g);
        evaluateTutorial(g);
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
            <b style="font-family:var(--font-serif);font-size:16px;color:var(--gold)">🌟 三大道果经脉树</b>
            <span style="margin-left:8px;font-size:11.5px;color:var(--text-muted)">每次渡劫突破或斩杀强敌首领获得 +1 道果点</span>
          </div>
          <span class="badge-tag" style="font-size:12px;padding:3px 10px;border-color:var(--gold);color:var(--gold);">☯️ 可用道果点：<b>${pts}</b></span>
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
            <span>${br.icon} ${br.name}</span>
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
            arr.textContent = '➔';
            nodesWrap.appendChild(arr);
          }

          const card = document.createElement('div');
          card.className = `dao-skill-node ${owned ? 'unlocked' : avail ? 'available' : 'locked'}`;
          card.innerHTML = `
            <div class="dao-skill-head">
              <span>${sk.icon} ${sk.name}</span>
              <span style="font-size:10px;color:${owned ? 'var(--gold)' : avail ? 'var(--neon-cyan)' : 'var(--text-muted)'}">${owned ? '✓ 已悟' : avail ? `参悟(${sk.cost}点)` : reqMet ? `需${sk.cost}点` : '🔒'}</span>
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
          <div class="item-card-head"><span class="item-card-title">${pol.icon} ${pol.name}</span><span class="badge-tag">${active ? '生效中' : '未启用'}</span></div>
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

  _renderColonyBody(bodyEl, tab) {
    const g = this.game;
    if (tab === 'army') {
      const soldiers = g.disciples.filter(d => d.hp > 0 && (d.role === 'soldier' || d.unitClass));
      const banner = document.createElement('div');
      banner.className = 'tree-header-bar';
      banner.innerHTML = `
        <span>⚔️ <b>天工军工整编</b> · 现役战团 <b style="color:var(--gold)">${soldiers.length}</b> 名（以工坊与装配机量产军备武装破城精锐！）</span>
        <span style="font-size:11px;color:var(--text-muted)">攻城战中按 <b>Tab</b> 框选部队，右键敌方城门/兵营即可集火破城！</span>
      `;
      bodyEl.appendChild(banner);

      const grid = document.createElement('div');
      grid.className = 'card-grid';
      const unitIcons = { vanguard: '🛡️', rifleman: '🔫', siege_ram: '🐏', mecha_guard: '🤖' };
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
              ${sprUrl ? `<img class="px-icon-unit" src="${sprUrl}" alt="" draggable="false" />` : `<span>${unitIcons[u.id] || '⚔️'}</span>`}
              <span class="item-card-title">${this._esc(u.name)}</span>
            </div>
            <span class="badge-tag">${countOwned > 0 ? `已列装 ${countOwned}` : (u.ranged ? '远程火力' : '破城近战')}</span>
          </div>
          <div class="inv-stat-tags" style="margin-bottom:2px;">
            <span class="inv-stat-chip">❤️ ${u.hp}</span>
            <span class="inv-stat-chip">⚔️ 攻 ${u.dmg}</span>
            <span class="inv-stat-chip">🎯 射程 ${u.range}</span>
            <span class="inv-stat-chip" style="color:var(--gold)">🏰 破城 ×${u.siegeMult}</span>
          </div>
          <div class="item-card-desc">${this._esc(u.desc)}</div>
          <div class="cost-row">${this._costHtml(u.cost)}</div>
        `;
        const btn = document.createElement('button');
        if (locked) {
          btn.className = 'btn-secondary btn-sm';
          btn.disabled = true;
          btn.textContent = `🔒 需科技：${reqName}`;
        } else {
          btn.className = 'btn-primary btn-sm';
          btn.textContent = `⚔️ 消耗产线军备整编【${u.name}】`;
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
            g.toast(`⚔️ 【${u.name} · ${unit.name}】已整编入列！`, 'good');
            this.renderModal();
          });
        }
        card.appendChild(btn);
        grid.appendChild(card);
      }
      bodyEl.appendChild(grid);
    } else if (tab === 'disciples') {
      const fsCard = this._createFengshuiCard();
      if (fsCard) bodyEl.appendChild(fsCard);

      // v2.7 四大核心伙伴羁绊终章与誓约总览条（苏清秋/林霜/云渺/沈万山）
      const climaxList = Object.values(Bonds?.BOND_CLIMAXES || {});
      if (climaxList.length > 0) {
        const bBar = document.createElement('div');
        bBar.className = 'bond-companions-bar';
        const bHead = document.createElement('span');
        bHead.style.cssText = 'font-size:11.5px;font-weight:700;color:#fbcfe8;margin-right:4px;';
        bHead.textContent = '💗 羁绊终章誓约：';
        bBar.appendChild(bHead);
        for (const def of climaxList) {
          const st = typeof Bonds.getBondClimaxStatus === 'function' ? Bonds.getBondClimaxStatus(g, def.key) : null;
          const btn = document.createElement('button');
          if (st?.completed) {
            const oathLbl = st.oath === 'romance' ? '💍道侣' : '⚔️挚友';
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
            btn.textContent = `💃 ${def.name} · 开启终章`;
            btn.title = `【${def.ceremonyName}】已就绪！点击开启多幕羁绊终章并缔结誓约`;
            btn.addEventListener('click', () => {
              this.closeModal();
              Bonds.openBondClimax?.(g, def.key);
            });
          } else {
            btn.className = 'btn-secondary btn-sm';
            btn.style.cssText = 'opacity:0.72;font-size:11px;padding:3px 8px;';
            btn.textContent = `💗 ${def.name}`;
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

      const bar = document.createElement('div');
      bar.style.cssText = 'display:flex;gap:10px;margin-bottom:10px;align-items:center;flex-wrap:wrap;';
      bar.innerHTML = `<span>宗门现役门人：<b>${g.disciples.filter(d => d.hp > 0).length}</b> 名</span>`;
      const recW = document.createElement('button');
      recW.className = 'btn-primary btn-sm';
      recW.textContent = '🧑‍🌾 招募营建/农耕门人 (60币)';
      recW.addEventListener('click', () => {
        if ((g.inv.credits || 0) < 60) { g.toast('需要 60 灵石币！', 'warn'); return; }
        g.inv.credits -= 60;
        const w = g.worlds.surface;
        const d = createDisciple(w.spawnX * TILE_SIZE + 32, w.spawnY * TILE_SIZE + 32, 'worker');
        g.disciples.push(d);
        g.toast(`招募门人【${d.name}】(${d.bg})！`, 'good');
        this.renderModal();
      });
      const recS = document.createElement('button');
      recS.className = 'btn-secondary btn-sm';
      recS.textContent = '⚔️ 招募常备护山剑修 (90币)';
      recS.addEventListener('click', () => {
        if ((g.inv.credits || 0) < 90) { g.toast('需要 90 灵石币！', 'warn'); return; }
        g.inv.credits -= 90;
        const w = g.worlds.surface;
        const s = createDisciple(w.spawnX * TILE_SIZE - 32, w.spawnY * TILE_SIZE + 32, 'soldier');
        g.disciples.push(s);
        g.toast(`招募护山战兵【${s.name}】加入战团！`, 'good');
        this.renderModal();
      });
      bar.append(recW, recS);
      bodyEl.appendChild(bar);

      const grid = document.createElement('div');
      grid.className = 'card-grid';
      for (const d of g.disciples) {
        if (d.hp <= 0) continue;
        const card = document.createElement('div');
        card.className = `item-card ${d.drafted ? 'active-card' : ''}`;
        const lvTag = d.level ? `Lv.${d.level} ` : '';
        const unitMeta = d.unitClass && ARMY_UNITS?.[d.unitClass];
        const titleBadge = unitMeta
          ? `${unitMeta.name} · 破城×${unitMeta.siegeMult}`
          : `${lvTag}${d.bg} · ${d.trait?.name || '门人'}`;
        const pKey = d.portraitKey || getPortraitKeyForDisciple(d);
        const pUrl = getPortraitDataUrl(pKey);
        const thoughts = typeof getDiscipleMoodThoughts === 'function' ? getDiscipleMoodThoughts(g, d) : [];
        const thoughtHtml = thoughts.slice(0, 4).map(t =>
          `<span class="mood-chip ${t.delta >= 0 ? 'pos' : 'neg'}">${this._esc(t.label)} ${t.delta >= 0 ? `+${t.delta}` : t.delta}</span>`
        ).join('');
        const aff = Math.max(0, Math.min(100, Math.round(d.affinity || 0)));
        const filledHearts = Math.floor(aff / 20);
        const heartsStr = '♥'.repeat(filledHearts) + '♡'.repeat(5 - filledHearts);
        const elderDef = d.elderTitle ? ELDER_TITLES?.[d.elderTitle] : null;
        const bondKey = typeof Bonds?.resolveBondKey === 'function' ? Bonds.resolveBondKey(d.portraitKey || d.name) : null;
        const bondSt = bondKey && typeof Bonds?.getBondClimaxStatus === 'function' ? Bonds.getBondClimaxStatus(g, bondKey) : null;
        const oathBadgeHtml = bondSt?.completed
          ? `<span class="bond-oath-badge" title="${this._esc(Bonds.BOND_CLIMAXES?.[bondKey]?.oathBuffSummary || '')}">${bondSt.oath === 'romance' ? '💍 道侣同契' : '⚔️ 生死至交'}</span>`
          : '';
        const deepTraits = typeof Strategy.ensureDiscipleTraits === 'function'
          ? Strategy.ensureDiscipleTraits(d)
          : [];
        const traitHtml = Array.isArray(deepTraits) && deepTraits.length > 0
          ? deepTraits.map((tr) => {
              const obj = typeof tr === 'string' ? Strategy.DISCIPLE_TRAITS?.[tr] : tr;
              if (!obj) return '';
              const col = obj.color || '#fae6b8';
              return `<span class="trait-chip" style="border-color:${col};color:${col}" title="${this._esc(obj.desc || '')}">${obj.icon || '✦'} ${this._esc(obj.name)}</span>`;
            }).join('')
          : '';

        const kinRel = typeof Kinship.getDiscipleRelationships === 'function'
          ? Kinship.getDiscipleRelationships(g, d.id)
          : null;
        const kinPills = [];
        if (kinRel?.mentor) {
          kinPills.push(`<span class="kin-rel-pill mentor" title="师徒传艺：获得额外修炼经验与技艺传承">🎓 师尊：${this._esc(kinRel.mentor.mentorName)}</span>`);
        }
        if (kinRel?.apprentices?.length > 0) {
          const appNames = kinRel.apprentices.slice(0, 2).map(a => a.apprenticeName).join('、');
          kinPills.push(`<span class="kin-rel-pill mentor">📜 授业：${this._esc(appNames)}</span>`);
        }
        for (const f of (kinRel?.friends || []).filter(x => (x.friendship || 0) >= 18).slice(0, 2)) {
          kinPills.push(`<span class="kin-rel-pill" title="共同互动 ${this._safeInt(f.interactions, 0)} 次">${this._esc(f.tier?.icon || '🤝')} ${this._esc(f.partnerName)} ${this._safeInt(Math.round(f.friendship || 0), 0)}</span>`);
        }
        if (kinRel?.memorials?.length > 0) {
          kinPills.push(`<span class="kin-rel-pill" style="border-color:#94a3b8;color:#cbd5e1;">🕯️ 遗愿×${this._safeInt(kinRel.memorials.length, 0)}</span>`);
        }

        const dHp = this._safeInt(Math.ceil(Number(d.hp) || 0), 0);
        const dMaxHp = this._safeInt(Math.ceil(Number(d.maxHp) || 100), 100);
        const dHunger = this._safeInt(Math.ceil(Number(d.hunger) || 0), 0);
        const dMood = this._safeInt(Math.ceil(Number(d.mood) || 0), 0);

        card.innerHTML = `
          <div class="disciple-card-top">
            <img class="portrait-thumb" data-animated-portrait="${this._esc(pKey)}" src="${pUrl}" alt="" draggable="false" />
            <div style="flex:1;min-width:0;">
              <div class="item-card-head">
                <span class="item-card-title">${this._esc(d.name)} ${oathBadgeHtml}</span>
                ${elderDef ? `<span class="elder-badge" title="${this._esc(elderDef.desc)}">${this._esc(elderDef.icon)} ${this._esc(elderDef.name)}</span>` : `<span class="badge-tag">${this._esc(titleBadge)}</span>`}
              </div>
              <div class="item-card-desc">状态：${this._esc(d.state)} | ❤️ ${dHp}/${dMaxHp} | 🍚 ${dHunger}% | 😊 ${dMood}</div>
              ${traitHtml ? `<div class="trait-chips-row">${traitHtml}</div>` : ''}
            </div>
          </div>
          <div class="affinity-row">
            <span>羁绊好感 <span class="affinity-hearts">${heartsStr}</span></span>
            <span class="affinity-val">${aff}/100</span>
          </div>
          ${kinPills.length ? `<div style="display:flex;flex-wrap:wrap;gap:4px;margin:2px 0;">${kinPills.join('')}</div>` : ''}
          ${thoughtHtml ? `<div class="mood-thoughts-row">${thoughtHtml}</div>` : ''}
        `;
        const jobsRow = document.createElement('div');
        jobsRow.style.cssText = 'display:flex;flex-wrap:wrap;gap:4px;';
        for (const [jk, jlabel] of [['build','修造'], ['farm','农耕'], ['mine','采矿'], ['repair','修缮'], ['research','科研'], ['guard','守卫']]) {
          const isOn = (jk === 'repair' || (jk === 'build' && d.role === 'worker')) ? (d.jobs[jk] !== false) : !!d.jobs[jk];
          const jb = document.createElement('button');
          jb.className = `priority-toggle ${isOn ? 'on' : ''}`;
          jb.textContent = `${isOn ? '✓' : '×'} ${jlabel}`;
          jb.addEventListener('click', () => { d.jobs[jk] = !isOn; this.renderModal(); });
          jobsRow.appendChild(jb);
        }

        const actRow = document.createElement('div');
        actRow.className = 'disciple-actions-row';

        const talkBtn = document.createElement('button');
        talkBtn.className = 'btn-secondary btn-sm';
        talkBtn.textContent = '💬 交谈';
        talkBtn.addEventListener('click', async () => {
          talkBtn.disabled = true;
          talkBtn.textContent = '💬 思索中...';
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
          g.addLog(`💬 ${d.name}：${fullLine}`, 'ai');
          const bondData = typeof Strategy.getCompanionBondDialogue === 'function'
            ? Strategy.getCompanionBondDialogue(g, d)
            : null;
          this.closeModal();
          const choices = [];
          if (bondData && bondData.present) {
            const bondLabel = bondData.storyTier
              ? `✨ 触发全新羁绊剧情（好感 ${bondData.affinity}）`
              : bondData.activeQuest?.done
                ? `🎁 领取羁绊任务奖励「${bondData.activeQuest.title}」`
                : `💗 羁绊秘话与专属任务 (${bondData.hearts})`;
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
            { label: '📋 返回门人名录', style: 'primary', onClick: () => this.openModal('colony', 'disciples') },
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
        giftBtn.textContent = nextGiftId ? `🎁 赠礼` : '🎁 无礼';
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
            g.toast(`🎁 赠予【${d.name}】1份【${ITEMS[nextGiftId].name}】，好感升至 ${d.affinity}！`, 'good');
          }
          g.syncBackpack?.();
          this.renderModal();
        });

        const draftBtn = document.createElement('button');
        draftBtn.className = d.drafted ? 'btn-danger btn-sm' : 'btn-primary btn-sm';
        draftBtn.textContent = d.drafted ? '解除征召' : '🚩 征召';
        draftBtn.addEventListener('click', () => { d.drafted = !d.drafted; this.renderModal(); });

        actRow.append(talkBtn, giftBtn, draftBtn);

        // 册封长老下拉选框（ELDER_TITLES）
        const elderRow = document.createElement('div');
        elderRow.className = 'elder-control-row';
        const elderSel = document.createElement('select');
        elderSel.className = 'elder-select';
        elderSel.title = '册封宗门长老职位，激活全局宗门光环！';
        const optNone = document.createElement('option');
        optNone.value = '';
        optNone.textContent = d.elderTitle ? '—— 卸任长老职位 ——' : '👑 册封宗门长老...';
        elderSel.appendChild(optNone);
        for (const et of Object.values(ELDER_TITLES || {})) {
          const holder = g.disciples.find(x => x.hp > 0 && x.elderTitle === et.id && x.id !== d.id);
          const opt = document.createElement('option');
          opt.value = et.id;
          opt.textContent = `${et.icon} ${et.name}${holder ? ` (现:${holder.name})` : ''}`;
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
            g.toast(chosen ? `👑 已册封【${d.name}】为【${ELDER_TITLES[chosen]?.name}】！` : `已卸任【${d.name}】长老职位`, 'good');
          }
          this.renderModal();
        });
        elderRow.appendChild(elderSel);

        if (bondKey && (bondSt?.completed || bondSt?.eligible || aff >= 90 || g._devGodMode)) {
          const climaxBtn = document.createElement('button');
          climaxBtn.className = bondSt?.completed ? 'btn-secondary btn-sm' : 'btn-bond-climax btn-sm';
          climaxBtn.style.cssText = 'width:100%;margin-top:2px;';
          climaxBtn.textContent = bondSt?.completed
            ? `💃 重温【${Bonds.BOND_CLIMAXES?.[bondKey]?.ceremonyName || '羁绊终章'}】`
            : `💃 开启羁绊终章 · 缔结誓约 (${Bonds.BOND_CLIMAXES?.[bondKey]?.ceremonyName || '终章仪式'})`;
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
          bubble.textContent = `💬 ${this.discipleReplies[d.id]}`;
          card.appendChild(bubble);
        }

        grid.appendChild(card);
      }
      bodyEl.appendChild(grid);

      // v2.8 灵动微表情动画立绘（无痛升级门人名录中的 64×64 头像，弹窗关闭自动停 RAF）
      try { Portraits.animateShowcasePortraits?.(grid); } catch (_) {}

      // v2.8 「🤝 同门关系网、师承谱与署名传奇杰作」展示区
      const kinSec = this._createKinshipSection();
      if (kinSec) bodyEl.appendChild(kinSec);

      // v2.9 「📜 宗门传世传统与空间记忆」展示区（严格渐进隐藏：未解锁零渲染）
      const tradSec = this._createTraditionsSection();
      if (tradSec) bodyEl.appendChild(tradSec);
    } else {
      const top = document.createElement('div');
      top.style.cssText = 'display:flex;justify-content:space-between;align-items:center;margin-bottom:10px;gap:10px;flex-wrap:wrap;';
      top.innerHTML = `<span style="font-size:12px;color:var(--text-muted)">靠近野生灵兽按 <b>F</b> 喂食或用 <b>镇魂麻醉镖</b> 即可结契驯服！按 <b>R</b> 骑乘、按 <b>Q</b> 施展山海灵兽绝技。</span>`;
      const qilinBtn = document.createElement('button');
      qilinBtn.className = 'btn-primary btn-sm';
      qilinBtn.textContent = '🐉 锻造机甲麒麟 (机械山海+1机甲核+20灵石)';
      qilinBtn.addEventListener('click', () => {
        if (!g.hasTech('mecha_beasts')) { g.toast('请先研究【机械山海工程】科技！', 'warn'); return; }
        if (!g.consumeCost({ mech_core: 1, spirit_stone: 20 })) { g.toast('需要 1 天工机甲核 + 20 纯化灵石！', 'warn'); return; }
        const b = createBeast('mecha_qilin', g.player.x + 30, g.player.y, true);
        g.beasts.push(b);
        g.stats.tamedCount += 1;
        g.audio.play('tame');
        g.toast('🐉 传说神兽【机甲麒麟】降临宗门！按 R 御空，按 Q 释放等离子光束！', 'good');
        evaluateTutorial(g);
        this.renderModal();
      });
      top.appendChild(qilinBtn);
      bodyEl.appendChild(top);

      const grid = document.createElement('div');
      grid.className = 'card-grid';
      const tamed = (Array.isArray(g.beasts) ? g.beasts : []).filter(b => b && typeof b === 'object' && b.tamed && Number(b.hp) > 0);
      for (const b of tamed) {
        const sp = BEAST_SPECIES[b.speciesId] || { icon: '🐾', role: '山海灵兽', flying: false, rideSpeed: 120 };
        const ridden = g.player.mountId === b.id;
        const bHp = this._safeInt(Math.ceil(Number(b.hp) || 0), 0);
        const bMaxHp = this._safeInt(Math.ceil(Number(b.maxHp) || bHp || 100), 100);
        const bDmg = this._safeInt(Math.round(Number(b.dmg) || 0), 0);
        const bSpd = this._safeInt(sp.rideSpeed, 120);
        const card = document.createElement('div');
        card.className = `item-card ${ridden ? 'active-card' : 'unlocked'}`;
        card.innerHTML = `
          <div class="item-card-head"><span class="item-card-title">${this._esc(sp.icon || '🐾')} ${this._esc(b.name || '灵兽')}</span><span class="badge-tag">${sp.flying ? '可御空飞行' : '陆行坐骑'}</span></div>
          <div class="item-card-desc">${this._esc(sp.role || '山海灵兽')} | 气血 ${bHp}/${bMaxHp} | 攻 ${bDmg} | 骑速 ${bSpd}</div>
        `;
        const btn = document.createElement('button');
        btn.className = ridden ? 'btn-danger btn-sm' : 'btn-primary btn-sm';
        btn.textContent = ridden ? '下马' : '🐎 召唤并骑乘';
        btn.addEventListener('click', () => {
          g.player.mountId = ridden ? null : b.id;
          b.x = g.player.x; b.y = g.player.y;
          this.closeModal();
        });
        card.appendChild(btn);
        grid.appendChild(card);
      }

      for (const sp of Object.values(BEAST_SPECIES)) {
        const card = document.createElement('div');
        card.className = 'item-card';
        card.innerHTML = `
          <div class="item-card-head"><span class="item-card-title">${sp.icon} 野生·${sp.name}</span><span class="badge-tag">山海图鉴</span></div>
          <div class="item-card-desc">${sp.role}<br/>偏好食物：<b>${ITEMS[sp.food]?.name || sp.food}</b> | 气血 ${sp.hp} · 攻 ${sp.dmg}</div>
        `;
        grid.appendChild(card);
      }
      bodyEl.appendChild(grid);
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
      <span class="v29-collapse-title" style="color:#7dd3fc;">🔮 山腹洞府共鸣工坊 & 洞府破境大典</span>
      <div class="v29-head-pills">
        ${canInd ? `<span class="v29-pill sky">🏭 共鸣炉 ×${furnaces.length}</span>` : ''}
        ${bestCave ? `<span class="v29-pill jade">🏔️ 最佳洞府：${this._esc(bestCave.tierName || '山洞')} · 共鸣 ${this._safeInt(bestCave.score, 0)}</span>` : '<span class="v29-pill">⛏️ 暂未凿出山腹洞府</span>'}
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
              <b style="color:#e0f2fe;">🔮 地脉共鸣炉 (${this._safeInt(f.tx, 0)}, ${this._safeInt(f.ty, 0)})</b>
              <span class="v29-pill ${rm.score >= 60 ? 'jade' : 'sky'}" style="margin-left:4px;">${this._esc(rm.tierName || '洞府')} · ${this._safeInt(rm.score, 0)}分</span>
              <span style="margin-left:6px;font-size:11px;color:#cbd5e1;">${rm.thermalStable ? '🌡️恒温20°C · ' : ''}产速 ×${spd} · ${isOver ? '⚡超频(+45%/升扰动)' : '🔇静默(稳山灵)'}</span>
            </div>
          `;
          const btns = document.createElement('div');
          btns.className = 'v29-btn-row';
          const modeBtn = document.createElement('button');
          modeBtn.type = 'button';
          modeBtn.className = isOver ? 'btn-danger btn-sm' : 'btn-primary btn-sm';
          modeBtn.textContent = isOver ? '🔇 切回静默调和' : '⚡ 切至超频 (+45%)';
          modeBtn.addEventListener('click', () => {
            Resonance.toggleFurnaceMode?.(g, f.tx, f.ty);
            this.renderModal();
          });
          const jumpBtn = document.createElement('button');
          jumpBtn.type = 'button';
          jumpBtn.className = 'btn-secondary btn-sm';
          jumpBtn.textContent = '🎯 定位';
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
        hint.innerHTML = `<span>💡 掏开天然山岩开辟带山顶覆岩的洞厅，再安放【地脉共鸣炉】即可享恒温与晶脉共鸣提速，并在此切换静默/超频模式。</span>`;
        if (bestCave && Number.isFinite(bestCave.tx) && Number.isFinite(bestCave.ty)) {
          const jBtn = document.createElement('button');
          jBtn.type = 'button';
          jBtn.className = 'btn-secondary btn-sm';
          jBtn.textContent = `🎯 跳至洞府 (${bestCave.tx},${bestCave.ty})`;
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
        <span style="color:#e9d5ff;"><b>🏔️ 山腹洞府破境大典</b> · 借洞府共鸣度大幅提升门人突破品质并赐予「山魂铭器」光环！</span>
      `;
      const ctrl = document.createElement('div');
      ctrl.className = 'v29-btn-row';
      const sel = document.createElement('select');
      sel.className = 'v29-select';
      for (const d of alive) {
        const opt = document.createElement('option');
        opt.value = String(d.id);
        opt.textContent = `${d.name} (Lv.${this._safeInt(d.level, 1)}${d.mountainSoulAura ? ' · ✦山魂' : ''})`;
        sel.appendChild(opt);
      }
      const goBtn = document.createElement('button');
      goBtn.type = 'button';
      goBtn.className = 'btn-primary btn-sm';
      goBtn.disabled = alive.length === 0;
      goBtn.textContent = '✨ 开启洞府破境大典';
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
      <span class="v29-collapse-title">📜 宗门传世传统与空间记忆</span>
      <div class="v29-head-pills">
        <span class="v29-pill gold">✦ 已立宗法 ${activeIds.length}/${maxActive}</span>
        <span class="v29-pill jade">🕯️ 空间记忆 ${Array.isArray(st.memories) ? st.memories.length : 0} 条</span>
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
          <span class="v29-card-name">${this._esc(def.icon || '📜')} ${this._esc(def.name)} · <span style="font-weight:400;color:#e6bc66;">${this._esc(def.tagline || '')}</span></span>
          <span class="v29-pill ${isActive ? 'gold' : isCand ? 'jade' : ''}">${isActive ? '✦ 已立宗法' : isCand ? '🌟 可确立' : '🔒 待机缘'}</span>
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
        adoptBtn.textContent = full ? `已满 ${maxActive}/${maxActive}（请先卸下一条）` : '📜 立为传世宗法';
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
      mTitle.textContent = '🕯️ 门人山河空间记忆（锚定真实关隘与洞府坐标，点击可寻迹回望）';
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
          jBtn.textContent = '🎯 寻迹';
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
        🤝 同门关系网、师承谱与署名传奇杰作
        <span style="font-weight:400;font-size:11px;color:var(--text-muted);margin-left:6px;">
          师徒 ${mentors.length} 组 · 知交 ${pairs.length} 对 · 传世杰作 ${masterworks.length} 件
        </span>
      </span>
    `;
    const forgeBtn = document.createElement('button');
    forgeBtn.type = 'button';
    forgeBtn.className = 'btn-secondary btn-sm';
    forgeBtn.style.cssText = 'font-size:11px;padding:3px 9px;border-color:var(--gold);color:#fde68a;';
    forgeBtn.textContent = '⚒️ 邀同门挚友共铸杰作';
    forgeBtn.title = '当两位存活门人友情 ≥60 且含巧匠/高阶门人，备齐精铁/灵石/芯片即可合铸署名传奇杰作（如续阵匣、灵脉聚能芯、青锋斩煞剑）！';
    forgeBtn.addEventListener('click', () => {
      const res = Kinship.triggerMasterworkCreation?.(g, !!g._devGodMode ? { force: true } : false);
      if (res && !res.ok) {
        if (res.reason === 'cooldown') {
          g.toast(`⏳ 同门巧匠仍在沉淀灵感，还需冷却 ${this._safeInt(res.remaining, 1)} 秒方可再次共铸！`, 'warn');
        } else if (res.reason === 'no_close_friends') {
          g.toast('🤝 尚无友情 ≥60 的同门挚友（门人同场施工、围炉夜话、演武切磋与搀扶急救会自然加深友情！）', 'warn');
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
        sp.textContent = `🎓 ${m.mentorName} ⟶ 授业 ⟶ ${m.apprenticeName} (传艺×${m.lessons || 1})`;
        relBar.appendChild(sp);
      }
      for (const p of pairs.slice(0, 6)) {
        const sp = document.createElement('span');
        sp.className = 'kin-rel-pill';
        sp.title = p.sharedMemories?.length ? `共同记忆：${p.sharedMemories.map(x => x.label || x.text).slice(0, 3).join('、')}` : '同门情谊';
        sp.textContent = `${p.tier?.icon || '🤝'} ${p.aName} × ${p.bName} · ${p.tier?.name || '同门'} (${Math.round(p.friendship || 0)})`;
        relBar.appendChild(sp);
      }
      for (const mem of memorials.slice(0, 3)) {
        const sp = document.createElement('span');
        sp.className = 'kin-rel-pill';
        sp.style.cssText = 'border-color:#94a3b8;color:#cbd5e1;';
        sp.textContent = `🕯️ ${mem.mournerName} 铭记故友 ${mem.fallenName} 遗愿`;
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
            <span style="font-weight:700;color:#fde68a;font-size:12px;">${this._pxIconHtml(mw.itemId, mw.icon || '✨', 'px-icon-sm')} ${this._esc(mw.name || mw.baseName)}</span>
            <span class="badge-tag">第${mwYear}年·D${mwDay}</span>
          </div>
          <div style="font-size:10.5px;color:#7de8d2;margin:2px 0;">👥 署名：${this._esc(creators)} · 默契 ${mwFriend}</div>
          <div style="font-size:11px;color:#dfd4c2;line-height:1.45;">${this._esc(mw.story || '')}</div>
          <div style="font-size:10.5px;color:#fbbf24;margin-top:3px;">✦ ${this._esc(mw.effectDesc || '')}</div>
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
    const g = this.game;
    ensureCosmicState(g);

    const scaleBar = document.createElement('div');
    scaleBar.className = 'cosmos-scale-bar';
    bodyEl.appendChild(scaleBar);

    // v2.6 程序化肉鸽秘境快捷入口条（筑基后或自由模式即刻显现）
    const canRealm = (g.player?.realm || 0) >= 1 || g.tutorialDone || !!g._devGodMode;
    if (canRealm) {
      const rStrip = document.createElement('div');
      rStrip.className = 'realm-strip-compact';
      rStrip.innerHTML = `
        <span style="font-size:12px;color:#e9d5ff;">🌀 <b>程序化肉鸽秘境</b> · 深入撤离博弈斩获【秘境阵芯】${g.realmBestDepth ? `（最深第 <b style="color:var(--gold)">${g.realmBestDepth}</b> 房）` : ''}</span>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <button type="button" class="btn-secondary btn-sm" data-realm-go="sword_ruin">⚔️ 上古剑墟</button>
          <button type="button" class="btn-secondary btn-sm" data-realm-go="cyber_vault">⚙️ 天工地库</button>
          <button type="button" class="btn-secondary btn-sm" data-realm-go="void_rift">🌌 虚空裂隙</button>
          <button type="button" class="btn-primary btn-sm" id="btnOpenRealmFull">🌀 秘境详情</button>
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
            🌌 万界归源 · 三阶终极试炼（天工 → 道法 → 归宗）
            ${apex.cleared ? '<span class="badge-tag" style="margin-left:6px;color:#38f9d7;">👑 已通关</span>' : ''}
            ${g.ngPlus?.active ? `<span class="badge-tag" style="margin-left:4px;color:#fbbf24;">✦ ${this._esc(g.ngPlus.title)}</span>` : ''}
          </div>
          <div style="font-size:11px;color:#d6c8b2;margin-top:2px;">
            ${apex.canStart ? bondNote : `${this._esc(apex.reason || '需统御高维星域与强盛战力方可亲征')}（亲征史诗战，禁止自动代打）`}
          </div>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
          <button type="button" id="btnStartApexTrial" class="${apex.canStart ? 'btn-danger' : 'btn-secondary'} btn-sm" ${apex.canStart ? '' : 'disabled'} title="${this._esc(apex.reason || '亲率舰队直面三阶段太初归源星主')}">
            ${apex.canStart ? '🌌 亲征万界归源终极试炼' : '🔒 未达试炼门槛'}
          </button>
          ${ngInfo?.canAscend ? `<button type="button" id="btnOpenNgPlus" class="btn-primary btn-sm" style="border-color:#fde047;">✦ 携带法则轮回转生 (NG+ 第${ngInfo.nextCycle}世)</button>` : ''}
        </div>
      `;
      aStrip.querySelector('#btnStartApexTrial')?.addEventListener('click', () => {
        if (typeof SpaceBattle?.startApexTrial === 'function') {
          this.closeModal();
          SpaceBattle.startApexTrial(g);
        } else {
          g.toast('🌌 终极试炼战场引擎准备中，请稍候！', 'warn');
        }
      });
      aStrip.querySelector('#btnOpenNgPlus')?.addEventListener('click', () => {
        this.showNgPlusModal();
      });
      bodyEl.appendChild(aStrip);
    }

    const lawsBar = document.createElement('div');
    lawsBar.className = 'cosmic-laws-bar hidden';
    bodyEl.appendChild(lawsBar);

    // v2.8 九州动态风云横条：实时列国战线、盟约徽章、血月盟友恩情与在访外交使者委托
    const diploStrip = document.createElement('div');
    diploStrip.className = 'diplomacy-live-strip hidden';
    bodyEl.appendChild(diploStrip);

    // v2.9 紧凑可折叠「🏔️ 四关镇山河 & 流域山灵」战略面板（严格渐进隐藏，仅在九州层且已解锁相关系统时显现）
    const passEcoWrap = document.createElement('div');
    passEcoWrap.className = 'v29-section-box hidden';
    bodyEl.appendChild(passEcoWrap);

    const layout = document.createElement('div');
    layout.className = 'worldmap-layout';

    const mapCanvas = document.createElement('canvas');
    mapCanvas.id = 'worldMapCanvas';
    mapCanvas.width = 620;
    mapCanvas.height = 560;
    layout.appendChild(mapCanvas);

    const side = document.createElement('div');
    side.className = 'worldmap-sidebar';
    layout.appendChild(side);
    bodyEl.appendChild(layout);

    let lastElapsed = 0;

    const ensureValidSelection = () => {
      const nodes = getCosmicNodes(g, g.cosmos.viewingScale);
      if (!nodes.some(n => n.id === this.selectedSettlementId)) {
        const firstEnemy = nodes.find(n => n.faction !== 'player');
        this.selectedSettlementId = (firstEnemy || nodes[0])?.id || null;
      }
      return nodes;
    };

    const renderScaleBar = () => {
      scaleBar.innerHTML = '';
      const tabsWrap = document.createElement('div');
      tabsWrap.className = 'cosmos-scale-tabs';
      for (let s = 0; s <= g.cosmos.maxScale; s++) {
        const meta = getScaleMeta(s);
        const btn = document.createElement('button');
        btn.className = `cosmos-scale-btn ${g.cosmos.viewingScale === s ? 'active' : ''}`;
        btn.textContent = `${meta.icon} ${meta.shortName}`;
        btn.title = meta.subtitle;
        btn.addEventListener('click', () => {
          g.cosmos.viewingScale = s;
          g.audio.play('click');
          ensureValidSelection();
          renderScaleBar();
          renderSidebar();
        });
        tabsWrap.appendChild(btn);
      }
      scaleBar.appendChild(tabsWrap);

      const asc = canAscendScale(g, g.cosmos.maxScale);
      const nextMeta = getScaleMeta(g.cosmos.maxScale + 1);
      if (asc.canAscend) {
        const ascBtn = document.createElement('button');
        ascBtn.className = 'cosmos-ascend-btn';
        ascBtn.textContent = `🚀 破界升维 · 跃迁【${nextMeta.name}】`;
        ascBtn.addEventListener('click', () => {
          const res = ascendToNextScale(g, false);
          if (res?.ok) {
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
        relBtn.textContent = '✦ 启封诸天遗物 (3选1)';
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
          `<span class="cosmic-law-pill" title="${this._esc(lw.desc || '')}">${lw.icon || '🌌'} ${this._esc(lw.name || lw.id)}</span>`
        ).join('');
        const relicHtml = relics.map(r => {
          const rId = typeof r === 'string' ? r : r?.id;
          const def = relicCatalog[rId] || (typeof r === 'object' ? r : null);
          if (!def) return '';
          return `<span class="cosmic-relic-pill" title="${this._esc(def.desc || '')}">${def.icon || '✦'} ${this._esc(def.name || rId)}</span>`;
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
        <span class="v29-collapse-title">${this.passEcoCollapsed ? '▶' : '▼'} 🏔️ 四关镇山河 & 流域山灵</span>
        <div class="v29-head-pills">
          ${unlockedPass && passSummary ? `<span class="v29-pill jade">🏯 稳固关隘 ${this._safeInt(passSummary.securedCount, 0)}/4</span>` : ''}
          ${unlockedPass && passSummary?.totalDailyToll > 0 ? `<span class="v29-pill gold">💰 关市税 +${this._safeInt(passSummary.totalDailyToll, 0)}/日</span>` : ''}
          ${activeSiege ? `<span class="v29-pill danger">🔥 攻关战况：${this._esc(PassSiege.getPassDisplayName?.(g, activeSiege.passId) || activeSiege.passId)}</span>` : ''}
          ${southSlice?.status === 'awaiting_choice' ? `<span class="v29-pill danger">🌊 《南关一夜》待掌门定夺！</span>` : ''}
          ${awakenedBasins.length > 0 ? `<span class="v29-pill danger">🐉 山灵苏醒 ×${awakenedBasins.length}</span>` : ''}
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
              <div style="font-size:12.5px;font-weight:700;color:#fde68a;">🌊 紧急军情 · 《南关一夜》暴雨临关（${this._esc(southPass?.displayName || '南关·渡云关')}）</div>
              <div style="font-size:11px;color:#f1dfca;margin-top:2px;">暗泉倒涌，难民涌至渡云关，太古山灵【负泉巨螈·洄岫】苏醒并伴敌军趁夜逼关——请掌门即刻定夺！</div>
            </div>
          `;
          const actWrap = document.createElement('div');
          actWrap.className = 'v29-btn-row';
          const choicesDef = [
            ['hold_open', '🏮 死守渡口·归灯誓', 'btn-primary btn-sm'],
            ['seal_gate', '🛡️ 急封灵门保城防', 'btn-secondary btn-sm'],
            ['pacify_spring', '🔔 鸣钟安抚洄岫·敬山礼', 'btn-secondary btn-sm'],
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
          dlgBtn.textContent = '🎭 沉浸剧情';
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
            <span style="font-size:11.5px;color:#fca5a5;">⚔️ <b>《南关一夜》渡口守卫战激战中</b> · 请率军击退来犯敌军以守住【${this._esc(southPass?.displayName || '南关·渡云关')}】！</span>
          `;
          passEcoWrap.appendChild(spBanner);
        } else if (southSlice.status === 'resolved') {
          spBanner.innerHTML = `
            <span style="font-size:11.5px;color:#fde68a;">✦ <b>《南关一夜》已载入宗史</b> · 南关永铭【${this._esc(southPass?.displayName || '南关·渡云关')}】</span>
          `;
          passEcoWrap.appendChild(spBanner);
        } else if (g._devGodMode || g.isUnlocked('guardian_encounter')) {
          const busySiegePass = activeSiege
            ? (PassSiege.getPassDisplayName?.(g, activeSiege.passId) || activeSiege.passId || '关隘')
            : null;
          spBanner.innerHTML = busySiegePass
            ? `<span style="font-size:11.5px;color:#fca5a5;">⚔️ 当前【${this._esc(busySiegePass)}】正值常规攻关激战，请先击退来犯敌军后再探查《南关一夜》变局。</span>`
            : `<span style="font-size:11.5px;color:#e2d5be;">🌊 南山暗泉隐现异动，可亲往【${this._esc(southPass?.displayName || '南关·渡云关')}】探查《南关一夜》变局。</span>`;
          const trigBtn = document.createElement('button');
          trigBtn.type = 'button';
          trigBtn.className = busySiegePass ? 'btn-secondary btn-sm' : 'btn-primary btn-sm';
          trigBtn.textContent = busySiegePass ? '⚔️ 攻关激战中 · 暂不可探查' : '🌊 探查《南关一夜》';
          if (busySiegePass) {
            trigBtn.disabled = true;
            trigBtn.title = '常规攻关进行期间不可同时强插《南关一夜》，请先击退当前攻关敌军';
          }
          trigBtn.addEventListener('click', () => {
            if (g.passSiege?.activeSiege) {
              g.toast('⚔️ 当前关隘常规攻防战尚未结束，请先击退敌军后再探查《南关一夜》！', 'warn');
              renderPassEcologyPanel();
              return;
            }
            this.closeModal();
            const res = PassSiege.triggerNightOfSouthPass?.(g);
            if (res && res.ok === false && res.reason === 'active_siege_in_progress') {
              g.toast('⚔️ 当前关隘常规攻防战尚未结束，请先击退敌军后再探查《南关一夜》！', 'warn');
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
        subHead.textContent = '🏯 四大战略关隘防线（建【镇山关楼 / 警世灵钟】提升城防与护盾，任命常驻守将稳固关市商税）';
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
            ? `🛡️ 关盾 ${this._safeInt(Math.round(gh.shield || 0), 0)}/${this._safeInt(Math.round(gh.maxShield || 0), 0)}${gh.linkedToFormation ? '·⚡联防' : ''}`
            : `🏯 关楼×${this._safeInt(p.gatehouseCount, 0)}`;
          card.innerHTML = `
            <div class="v29-card-top">
              <span class="v29-card-name">${this._esc(p.icon || '🏔️')} ${this._esc(p.displayName)}</span>
              <span class="v29-pill" style="border-color:${this._esc(p.gradeColor || '#e6bc66')};color:${this._esc(p.gradeColor || '#e6bc66')};">${this._esc(p.grade)} · ${this._safeInt(p.score, 0)}分</span>
            </div>
            <div class="v29-btn-row" style="font-size:11px;color:#d6cab5;">
              <span>${shieldTxt}</span>
              <span>🔔 灵钟×${this._safeInt(p.bellCount, 0)}</span>
              <span>🔥 士气 ${this._safeInt(p.morale, 80)}</span>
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
            opt0.textContent = p.commanderName ? '—— 卸任关将 ——' : '🎖️ 任命驻关守将...';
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
          jumpBtn.textContent = '🎯 跳转关口';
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
        ecoHead.textContent = '🌿 四大流域生态仪表 & 太古守护山灵（挖山与共鸣超频将牵动流域扰动，山灵苏醒时可择四道决议）';
        passEcoWrap.appendChild(ecoHead);

        const bGrid = document.createElement('div');
        bGrid.className = 'v29-subgrid';
        const stateLabels = { dormant: '蛰伏', stirring: '躁动', awakened: '🔥 已苏醒', resolved: '✦ 已化解' };
        const canEncounter = g._devGodMode || g.isUnlocked('guardian_encounter');

        for (const b of ecoSummary.basins) {
          const isAwakened = b.guardianState === 'awakened';
          const isResolved = b.guardianState === 'resolved';
          const card = document.createElement('div');
          card.className = `v29-card ${isAwakened ? 'alert' : isResolved ? 'active' : ''}`;
          const stTxt = isResolved && b.resolutionDef
            ? `✦ ${b.resolutionDef.label || '已化解'}`
            : (stateLabels[b.guardianState] || '蛰伏');
          card.innerHTML = `
            <div class="v29-card-top">
              <span class="v29-card-name">${this._esc(b.icon || '🌿')} ${this._esc(b.name)} · ${this._esc(b.guardian?.name || '山灵')}</span>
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
              ['slay', '⚔️ 镇杀', 'btn-danger btn-sm'],
              ['pact', '🤝 缔约', 'btn-primary btn-sm'],
              ['appease', '🔔 安抚', 'btn-secondary btn-sm'],
              ['guide', '🌿 迁引', 'btn-secondary btn-sm'],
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
              talkBtn.textContent = '💬 灵使面谈';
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
            note.textContent = `✦ ${b.resolutionDef.summary}`;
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
      title.textContent = '🌐 九州风云：';
      badges.appendChild(title);

      for (const w of wars.slice(0, 4)) {
        const sp = document.createElement('span');
        sp.className = 'war-pill';
        sp.title = `开战于第 ${w.sinceDay || 1} 日 · 每日真实消耗双方城防驻军并推高特产物价`;
        sp.textContent = `⚔️ ${w.nameA} × ${w.nameB} (交战中)`;
        badges.appendChild(sp);
      }
      for (const al of allies.slice(0, 4)) {
        const sp = document.createElement('span');
        sp.className = 'ally-pill';
        sp.title = al.status === 'allied' ? '攻守同盟' : '通商协定';
        sp.textContent = `${al.status === 'allied' ? '🛡️' : '🤝'} ${al.nameA}·${al.nameB}`;
        badges.appendChild(sp);
      }
      for (const [fid, cnt] of debts.slice(0, 4)) {
        const prof = Factions.FACTION_PROFILES?.[fid];
        const sp = document.createElement('span');
        sp.className = 'ally-pill';
        sp.style.cssText = 'border-color:var(--gold);color:#fde68a;background:rgba(245,158,11,0.16);';
        sp.title = `血月攻城时【${prof?.name || fid}】将真派援军兵团进场帮掌门打怪守家！`;
        sp.textContent = `🛡️ 驰援恩情·${prof?.name || fid}×${cnt}`;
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
        ctx.fillText('⚔', mx, my + 0.5);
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
              <div class="faction-leader-name">${prof.icon} ${this._esc(prof.leaderName)}</div>
              <div class="faction-leader-title">${this._esc(prof.leaderTitle)}</div>
              <div class="faction-motto">${this._esc(prof.motto)}</div>
            </div>
          </div>
        `;
        bonusBoxHtml = `
          <div class="faction-bonus-box ${isOwned ? 'active' : ''}">
            <div>👑 ${isOwned ? '已激活永久征服红利' : '征服永久红利'}：<b>${this._esc(prof.conquest?.name || '')}</b></div>
            <div style="margin-top:2px;">${this._esc(prof.conquest?.desc || '')}</div>
            ${!isOwned && prof.siegeTheme ? `<div style="margin-top:3px;font-size:10px;color:#cbb896;">🏰 城防特色：<b>${this._esc(prof.siegeTheme.name)}</b> · ${this._esc(prof.fightStyle || '')}</div>` : ''}
          </div>
        `;
      } else if (scaleIdx === 0 && st.id === 'capital') {
        const bonuses = getOwnedFactionBonuses(g);
        const masterUrl = getPortraitDataUrl('player');
        leaderCardHtml = `
          <div class="faction-leader-card">
            <img class="portrait-faction" src="${masterUrl}" alt="" draggable="false" />
            <div class="faction-leader-info">
              <div class="faction-leader-name">🏛️ ${this._esc(g.player.name)}</div>
              <div class="faction-leader-title">${this._esc(g.sectName)} · 宗主</div>
              <div class="faction-motto">「承旧世天工，立太初道统。」</div>
            </div>
          </div>
        `;
        if (bonuses?.names?.length) {
          bonusBoxHtml = `
            <div class="faction-bonus-box active">
              <div>👑 已统御九州势力红利 (${bonuses.names.length}/6)：</div>
              <div style="margin-top:2px;">${bonuses.names.map(n => this._esc(n)).join(' · ')}</div>
            </div>
          `;
        }
      }

      side.innerHTML = `
        <div class="panel-box">
          <h3>${meta.icon} ${meta.name} · 宗门综合战力</h3>
          <div style="font-size:12px;color:var(--text-muted);line-height:1.55;margin-bottom:6px;">
            本层统御：<b style="color:var(--neon-cyan)">${ownedCount}/${nodes.length}</b> ${meta.unitLabel} ·
            综合战力：<b style="color:var(--gold)">${power.total}</b>
          </div>
          <div class="cost-row">${pillarChips}</div>
        </div>
        <div class="panel-box" id="cityDetailBox">
          <h3>🏰 ${this._esc(st.name)}</h3>
          ${leaderCardHtml}
          <p style="font-size:11.5px;line-height:1.6;color:#e6dac4;">
            归属势力：<b style="color:${st.color}">${this._esc(getCosmicFactionLabel(st))}</b> · 守备：<b>${st.garrison}</b><br/>
            特产：${this._esc(st.specialty || '灵脉资源')} · 关系：<b>${st.relation}</b>/100<br/>
            每日贡税：🪙 ${st.tax}${st.sciTax ? ` · 📘 ${st.sciTax}` : ''}${st.spiritTax ? ` · 💎 ${st.spiritTax}` : ''}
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
        talkBtn.textContent = `💬 晋见${prof.leaderName}`;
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
        spBtn.textContent = `${sp.icon} ${sp.label}`;
        spBtn.title = chk.ok ? sp.desc : `${sp.desc}（${chk.reason || '暂不可用'}）`;
        spBtn.addEventListener('click', () => {
          executeFactionSpecialAction(g, st);
          renderScaleBar();
          renderSidebar();
        });

        diploRow.append(talkBtn, spBtn);
        actBox.appendChild(diploRow);

        // 势力每日循环委托 + 三级军械改造（普通 → 精制 → 传说）
        if (typeof Factions.getFactionContract === 'function') {
          const fc = Factions.getFactionContract(g, st);
          if (fc) {
            const fcBtn = document.createElement('button');
            fcBtn.className = fc.canComplete ? 'btn-primary btn-sm' : 'btn-secondary btn-sm';
            fcBtn.disabled = !fc.canComplete;
            fcBtn.textContent = fc.completedToday
              ? `✓ 今日委托已交付 · ${fc.title}`
              : `📋 势力委托：${fc.title}（${fc.costText}）`;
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
                <span>${upInfo.icon || '🔧'} ${this._esc(branchTitle)}</span>
                <span class="badge-tag">${this._esc(curName)} (${upInfo.currentTier}/${upInfo.maxTier || 3})</span>
              </div>
              <div class="faction-upgrade-tiers">
                ${levelsList.map((lv, idx) => `
                  <div class="faction-tier-row ${(lv.unlocked || idx < upInfo.currentTier) ? 'owned' : ''}">
                    <span>${(lv.unlocked || idx < upInfo.currentTier) ? '✓' : '○'} <b>${this._esc(lv.grade || tierNames[idx + 1] || '')}·${this._esc(lv.name)}</b></span>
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
                ? `⚒️ 改造至【${tierNames[upInfo.currentTier + 1]}】(${upInfo.costText})`
                : `🔒 ${upInfo.reason || '条件不足'}`;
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
            <span>⚔️ 宗门军团专属流派（四选一 · 可切换）</span>
            <span class="badge-tag">${curDoc ? this._esc(Factions.ARMY_DOCTRINES[curDoc]?.name || curDoc) : '未选定'}</span>
          </div>
        `;
        const list = document.createElement('div');
        list.className = 'faction-upgrade-tiers';
        for (const doc of Object.values(Factions.ARMY_DOCTRINES)) {
          const isSel = curDoc === doc.id;
          const row = document.createElement('div');
          row.className = `faction-tier-row ${isSel ? 'owned' : ''}`;
          row.innerHTML = `<span title="${this._esc(doc.desc)}">${doc.icon} <b>${this._esc(doc.name)}</b> · <small style="color:var(--text-muted)">${this._esc(doc.short)}</small></span>`;
          const sb = document.createElement('button');
          sb.className = isSel ? 'btn-secondary btn-sm' : 'btn-primary btn-sm';
          sb.disabled = isSel;
          sb.style.cssText = 'padding:2px 7px;font-size:10px;';
          sb.textContent = isSel ? '✓ 当前' : '启用';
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
        ownedMsg.textContent = `✅ 此${meta.unitLabel}已归附我宗，每日自动上缴贡税与专属特产！`;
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
                <span style="color:${mega.color || 'var(--gold)'}">${mega.icon} ${this._esc(mega.name)}</span>
                <span class="badge-tag">${isBuilt ? '✓ 已竣工运行' : '宇宙巨构'}</span>
              </div>
              <div class="mega-desc">${this._esc(mega.desc)}</div>
              ${!isBuilt ? `<div class="cost-row">${this._costHtml(mega.cost)}</div>` : ''}
            `;
            if (!isBuilt) {
              const bBtn = document.createElement('button');
              bBtn.className = 'btn-primary btn-sm';
              bBtn.textContent = `🏗️ 建造【${mega.name}】`;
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
          ? `⚔️ 亲征攻打【${prof?.siegeTheme?.name || st.name}】`
          : scaleIdx >= 2
            ? '🚀 亲率仙舟舰队深空决战'
            : '⚔️ 亲率战团突袭星域要塞守将';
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
        btnAuto.textContent = '📋 派遣军团自动推演征伐';
        btnAuto.title = supTxt ? `需消耗真实远征军需：${supTxt}（战力优势不足 1.45× 将产生战损）` : '自动推演征伐';
        btnAuto.addEventListener('click', () => {
          autoConquerCosmicNode(g, scaleIdx, st);
          renderScaleBar();
          renderSidebar();
        });

        const btnGift = document.createElement('button');
        btnGift.className = 'btn-primary btn-sm';
        btnGift.textContent = `🎁 派遣使节赠礼 (${giftCost} 币，关系 +25)`;
        btnGift.addEventListener('click', () => {
          diplomacyGiftCosmic(g, st, scaleIdx);
          renderSidebar();
        });

        actBox.append(btnSiege, btnAuto, btnGift);

        if (st.relation >= 85) {
          const btnAnnex = document.createElement('button');
          btnAnnex.className = 'btn-gold btn-sm';
          btnAnnex.textContent = '🕊️ 和平招降纳叛（兵不血刃归附！）';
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
        return;
      }
      lastElapsed = nowMs * 0.001;
      renderCosmicCanvas(mapCanvas, g, g.cosmos.viewingScale, this.selectedSettlementId, lastElapsed);
      drawFactionDiplomacyOverlay(mapCanvas, lastElapsed);
      this._worldMapRaf = requestAnimationFrame(tickMap);
    };

    ensureValidSelection();
    renderScaleBar();
    renderSidebar();
    renderCosmicCanvas(mapCanvas, g, g.cosmos.viewingScale, this.selectedSettlementId, 0);
    drawFactionDiplomacyOverlay(mapCanvas, 0);
    this._worldMapRaf = requestAnimationFrame(tickMap);
  }

  // ===== [V] 青云灵市（每日高价商行悬赏 + 全物品说明 + 16×16像素图标 + 单行按钮 + 防原地刷价） =====
  _renderMarketBody(bodyEl, tab) {
    const g = this.game;

    // 每日高价商行悬赏（3 笔 1.65×~2.2× 溢价收购订单）
    const commissions = typeof Strategy.getDailyCommissions === 'function' ? Strategy.getDailyCommissions(g) : [];
    if (Array.isArray(commissions) && commissions.length > 0) {
      const strip = document.createElement('div');
      strip.className = 'commission-strip';
      strip.innerHTML = `
        <div class="commission-strip-head">
          <span>📜 每日商行高价悬赏（加工成品溢价收购 · 每日刷新）</span>
          <span style="font-size:11px;color:var(--text-muted);font-family:var(--font-sans);">💡 同市回收封顶 95%，加工与交悬赏最赚钱！</span>
        </div>
      `;
      const cGrid = document.createElement('div');
      cGrid.className = 'commission-grid';
      for (const c of commissions) {
        const def = ITEMS[c.itemId] || {};
        const have = Math.floor(g.inv[c.itemId] || 0);
        const need = c.qty || c.amount || 1;
        const isDone = !!(c.completed || c.done);
        const canTurnIn = !isDone && have >= need;
        const card = document.createElement('div');
        card.className = `commission-card ${isDone ? 'done' : ''}`;
        const rewardParts = [];
        if (c.rewardCredits || c.credits) rewardParts.push(`🪙${c.rewardCredits || c.credits}`);
        if (c.rewardScience || c.science) rewardParts.push(`📘${c.rewardScience || c.science}`);
        if (c.rewardReputation || c.rewardRep) rewardParts.push(`⭐声望+${c.rewardReputation || c.rewardRep}`);
        card.innerHTML = `
          <div class="commission-card-top">
            <span style="display:inline-flex;align-items:center;gap:4px;">${this._pxIconHtml(c.itemId, def.icon || '📦', 'px-icon-sm')} ${this._esc(c.itemName || def.name || c.itemId)} ×${need}</span>
            <span class="badge-tag">${isDone ? '✓ 已交付' : `${Math.min(have, need)}/${need}`}</span>
          </div>
          <div class="commission-reward">赏格：${rewardParts.join(' · ') || '丰厚赏金'}${c.premiumMult || c.mult ? ` (${(c.premiumMult || c.mult).toFixed ? (c.premiumMult || c.mult).toFixed(2) : (c.premiumMult || c.mult)}×溢价)` : ''}</div>
        `;
        const btn = document.createElement('button');
        btn.className = isDone ? 'btn-secondary btn-sm' : canTurnIn ? 'btn-primary btn-sm' : 'btn-secondary btn-sm';
        btn.disabled = isDone || !canTurnIn;
        btn.textContent = isDone ? '✓ 今日已结清' : canTurnIn ? '📦 立即交货领赏' : `还缺 ${Math.max(0, need - have)} 件`;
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

    const grid = document.createElement('div');
    grid.className = 'card-grid';

    if (tab === 'sell') {
      const sellable = Object.entries(ITEMS).filter(([id, def]) =>
        def.price > 0 && !def.noSell && def.cat !== 'currency' && Math.floor(g.inv[id] || 0) >= 1
      );
      if (sellable.length === 0) {
        bodyEl.innerHTML = '<p style="color:var(--text-muted)">暂无可出售物资。快去耕种灵田、采伐灵材或探索旧世废墟吧！</p>';
        return;
      }
      for (const [id, def] of sellable) {
        const qty = Math.floor(g.inv[id]);
        const price = getSellPrice(g, id);
        const mult = g.marketMults[id] || 1;
        const trend = mult >= 1.12 ? '📈高价' : mult <= 0.88 ? '📉低谷' : '➖平稳';
        const card = document.createElement('div');
        card.className = 'item-card';
        card.innerHTML = `
          <div class="item-card-head">
            <span class="item-card-title">${this._pxIconHtml(id, def.icon, 'px-icon')} ${this._esc(def.name)} ×${qty}</span>
            <span class="badge-tag">${trend} 🪙${price}</span>
          </div>
          <div class="item-card-desc">${this._esc(this._itemDescWithCropMeta(id, def))}</div>
        `;
        const row = document.createElement('div');
        row.className = 'market-btn-row';
        for (const [amt, txt] of [[1, `卖1 · ${price}币`], [5, '卖5'], [qty, '全卖']]) {
          const b = document.createElement('button');
          b.className = 'btn-primary btn-sm';
          b.textContent = txt;
          b.addEventListener('click', () => {
            const real = Math.min(Math.floor(g.inv[id] || 0), amt);
            if (real <= 0) return;
            g.inv[id] -= real;
            g.addItem('credits', real * price);
            g.stats.marketTrades = (g.stats.marketTrades || 0) + 1;
            g.audio.play('coin');
            evaluateTutorial(g);
            this.renderModal();
          });
          row.appendChild(b);
        }
        card.appendChild(row);
        grid.appendChild(card);
      }
    } else {
      const allBuyIds = [
        'seed_rice', 'seed_lingzhi', 'wood', 'stone', 'bandage', 'spirit_meal',
        'seed_cyberwheat', 'seed_icelotus', 'seed_bloodginseng',
        'iron', 'copper', 'spirit_stone', 'ammo', 'antibiotic', 'tranq_dart', 'pill_qi'
      ];
      const visibleBuyIds = allBuyIds.filter(id => {
        const def = ITEMS[id];
        if (!def) return false;
        if (g.tutorialDone) return true;
        if (def.minUnlock) return g.isUnlocked(def.minUnlock);
        return true;
      });

      for (const id of visibleBuyIds) {
        const def = ITEMS[id];
        const price = getBuyPrice(g, id);
        const card = document.createElement('div');
        card.className = 'item-card';
        card.innerHTML = `
          <div class="item-card-head">
            <span class="item-card-title">${this._pxIconHtml(id, def.icon, 'px-icon')} ${this._esc(def.name)}</span>
            <span class="badge-tag">库存 ${Math.floor(g.inv[id] || 0)}</span>
          </div>
          <div class="item-card-desc">${this._esc(this._itemDescWithCropMeta(id, def))}</div>
        `;
        const row = document.createElement('div');
        row.className = 'market-btn-row';
        for (const amt of [1, 5]) {
          const b = document.createElement('button');
          b.className = amt === 1 ? 'btn-primary btn-sm' : 'btn-secondary btn-sm';
          b.textContent = `买${amt} · ${price * amt}币`;
          b.addEventListener('click', () => {
            if ((g.inv.credits || 0) < price * amt) { g.toast('灵石币不足！', 'warn'); return; }
            g.inv.credits -= price * amt;
            g.addItem(id, amt);
            g.stats.marketTrades = (g.stats.marketTrades || 0) + 1;
            g.audio.play('coin');
            evaluateTutorial(g);
            this.renderModal();
          });
          row.appendChild(b);
        }
        card.appendChild(row);
        grid.appendChild(card);
      }
    }
    bodyEl.appendChild(grid);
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
      evBtn.textContent = '🎲 推演随机天道奇遇';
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
    } else {
      const cfg = g.oracle.config;
      bodyEl.innerHTML = `
        <div class="panel-box" style="margin-bottom:12px;">
          <h3>🔌 本地 GPT / Ollama / LM Studio 接口设置</h3>
          <p style="font-size:12px;color:var(--text-muted);margin-bottom:8px;">
            一键选择常用 AI 预设，或手动填入任意 OpenAI 兼容接口（未启动时自动使用内置离线天道引擎，绝不卡顿）。
          </p>
          <div class="ai-preset-row">
            <button type="button" class="ai-preset-btn" data-preset="codex" title="使用本机 ChatGPT Pro Codex CLI 免 Key 直连（需先运行 setup_chatgpt_codex.ps1 登录一次）">🤖 ChatGPT Pro (本机 Codex CLI)</button>
            <button type="button" class="ai-preset-btn" data-preset="openai" title="OpenAI / ChatGPT 官方 API（填入 API Key 即可）">🌐 OpenAI / ChatGPT API</button>
            <button type="button" class="ai-preset-btn" data-preset="ollama" title="本地 Ollama 默认端口 11434">🦙 Ollama 本地</button>
            <button type="button" class="ai-preset-btn" data-preset="lmstudio" title="本地 LM Studio 默认端口 1234">🖥️ LM Studio 本地</button>
          </div>
          <div id="aiPresetNote" style="font-size:11px;color:#e6bc66;margin-bottom:8px;min-height:14px;">
            ${cfg.endpoint === 'codex://cli' ? '💡 提示：使用 ChatGPT Pro (本机 Codex CLI) 需先运行根目录 setup_chatgpt_codex.ps1 登录一次。' : ''}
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
            <button id="btnSaveLlm" class="btn-primary btn-sm">💾 保存设置</button>
            <button id="btnTestLlm" class="btn-secondary btn-sm">🔌 测试连接</button>
            <span id="llmTestResult" class="llm-test-status ${this.llmTestState ? (this.llmTestState.ok ? 'ok' : 'err') : ''}">
              ${this.llmTestState ? this._esc(this.llmTestState.text) : '未测试（离线时自动使用内置天道引擎）'}
            </span>
          </div>
        </div>
        <div class="panel-box" style="margin-bottom:12px;">
          <h3>♿ 无障碍、性能与操控偏好</h3>
          <div class="a11y-grid">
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
            <span>🎮 手柄状态：${g._gpState?.connected ? `<b style="color:var(--neon-cyan)">已连接 (${this._esc(g._gpState.name.slice(0, 32))})</b>` : '未检测到手柄（接入后自动启用左摇杆移动 + ABXY 操控）'}</span>
            <button type="button" id="btnOpenHotkeysFromSet" class="btn-secondary btn-sm">⌨️ 打开快捷键速查 [?]</button>
          </div>
        </div>
        <div class="panel-box">
          <h3>💾 宗门存档、万象录与模式切换</h3>
          <p style="font-size:11.5px;color:var(--text-muted);margin-bottom:8px;">
            系统每 2 个游戏日会自动存档一次，也可随时手动保存、查阅《万象录》或切换至自由沙盒模式。
          </p>
          <div style="display:flex;flex-wrap:wrap;gap:8px;margin-bottom:10px;">
            <button id="btnOpenSaveCenterFromSet" class="btn-primary btn-sm" style="border-color:var(--gold);">💾 打开 6 槽位存读档中心</button>
            <button id="btnOpenFeedback" class="btn-primary btn-sm" style="background:linear-gradient(180deg,#25705f,#16463b);border-color:var(--neon-cyan);color:#e6fff9;">📝 给开发者提意见 / 反馈BUG</button>
            <button id="btnSaveSlot1" class="btn-secondary btn-sm">⚡ 快速保存</button>
            <button id="btnLoadSlot1" class="btn-secondary btn-sm">↺ 快速读取</button>
            <button id="btnExportSave" class="btn-secondary btn-sm" title="下载 JSON 存档文件以便备份或发送给开发者">📤 导出存档 JSON</button>
            <button id="btnImportSave" class="btn-secondary btn-sm" title="导入本地 JSON 存档文件">📥 导入存档 JSON</button>
            <input id="inputImportSaveFile" type="file" accept=".json,application/json" style="display:none;" />
            <button id="btnOpenCodexFromSet" class="btn-secondary btn-sm">📖 查阅《万象录》[H]</button>
            ${!g.tutorialDone ? '<button id="btnSkipFromSet" class="btn-primary btn-sm">🌌 解锁自由沙盒模式</button>' : ''}
            <button id="btnTriggerBlood" class="btn-danger btn-sm">🩸 召唤血月尸潮试炼</button>
          </div>
          <div style="margin-top:10px;display:flex;justify-content:flex-end;">
            <span id="btnVersionDev" style="font-size:10.5px;color:var(--text-muted);opacity:0.65;cursor:pointer;" title="灵枢纪元内核版本">灵枢纪元 v1.0 · 万象内核</span>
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
          note: '💡 提示：已切换 ChatGPT Pro (本机 Codex CLI)，需先运行 setup_chatgpt_codex.ps1 登录一次，无需填写 API Key！',
        },
        openai: {
          endpoint: 'https://api.openai.com/v1/chat/completions', model: 'gpt-4o-mini', enabled: true,
          note: '💡 提示：已切换 OpenAI / ChatGPT API，请填入你的 API Key 后点击「测试连接」。',
        },
        ollama: {
          endpoint: 'http://127.0.0.1:11434/v1/chat/completions', model: 'qwen2.5:7b', enabled: true,
          note: '💡 提示：已切换 Ollama 本地服务（默认模型 qwen2.5:7b，可按本机已拉取模型名修改）。',
        },
        lmstudio: {
          endpoint: 'http://127.0.0.1:1234/v1/chat/completions', model: 'local-model', enabled: true,
          note: '💡 提示：已切换 LM Studio 本地接口（1234 端口），启动 Local Server 即可连接。',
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
        testBtn.textContent = '⏳ 测试中...';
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
            msg = res?.message || (ok ? `✅ 连接成功 (${ms}ms)` : `⚠️ 连接失败 (${ms}ms)`);
          }
        } catch (err) {
          msg = `⚠️ 请求失败：${err?.message || '网络不可达'}`;
        }
        this.llmTestState = { ok, text: msg };
        if (this.currentModal === 'oracle' && this.currentTab === 'settings') {
          statusEl.className = `llm-test-status ${ok ? 'ok' : 'err'}`;
          statusEl.textContent = msg;
          testBtn.disabled = false;
          testBtn.textContent = '🔌 测试连接';
        }
        g.toast(ok ? '🔌 本地 GPT 接口连通成功！' : '⚠️ 本地模型未响应，离线天道引擎已兜底就绪', ok ? 'good' : 'warn');
      });
      bodyEl.querySelector('#cfgA11yFlash')?.addEventListener('change', (e) => {
        g.setA11yOption('reducedFlash', e.target.checked);
        g.toast(e.target.checked ? '♿ 已开启「减弱闪光」模式' : '已恢复标准光影动效', 'good');
      });
      bodyEl.querySelector('#cfgA11yShake')?.addEventListener('change', (e) => {
        g.setA11yOption('noScreenShake', e.target.checked);
        g.toast(e.target.checked ? '♿ 已关闭屏幕震动' : '已开启屏幕震动反馈', 'good');
      });
      bodyEl.querySelector('#cfgA11yLowFx')?.addEventListener('change', (e) => {
        g.setA11yOption('lowFx', e.target.checked);
        g.toast(e.target.checked ? '♿ 已开启低特效极速流畅模式' : '已恢复全效环境粒子', 'good');
      });
      bodyEl.querySelectorAll('.a11y-scale-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          const sc = Number(btn.dataset.scale || 100);
          g.setA11yOption('fontScale', sc);
          g.audio.play('click');
          this.renderModal();
        });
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
      bodyEl.querySelector('#btnSkipFromSet')?.addEventListener('click', () => { this.closeModal(); g.skipTutorial(); });
      bodyEl.querySelector('#btnTriggerBlood')?.addEventListener('click', () => {
        this.closeModal();
        g.bloodMoonWarning = 5;
        g.toast('🩸 血月将在 5 秒后降临！', 'warn');
      });
      bodyEl.querySelector('#btnVersionDev')?.addEventListener('click', () => {
        if (typeof window.openDevConsole === 'function') window.openDevConsole();
      });
    }
  }

  // ===== v2.9.1 可视化 6 槽位「💾 宗门存读档中心」、[Esc] 系统菜单与 [F8] 快速读档确认 =====
  async openQuickLoadConfirm() {
    const g = this.game;
    if (!g.running) return;
    const slot = (typeof g.activeSaveSlot === 'string' && g.activeSaveSlot) ? g.activeSaveSlot : 'autosave';
    this._quickLoadSlot = slot;
    const slots = typeof g.listSaveSlots === 'function' ? await g.listSaveSlots() : [];
    const target = slots.find(s => s.slot === slot) || slots.find(s => s.slot === 'autosave');
    if (!target || !target.exists) {
      g.toast(`⚠️ 【${g.getSaveSlotLabel?.(slot) || slot}】暂无存档，请先按 F5 保存或打开存读档中心！`, 'warn');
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
            <span>🏛️ ${this._esc(meta.sectName)}</span>
            <span class="save-slot-realm">${this._esc(realmName)}</span>
          </div>
          <div class="save-slot-stats">
            <span>📅 ${this._esc(dateLine)}</span>
            <span>🪙 ${this._safeInt(meta.credits, 0)} 灵币</span>
            <span>👥 ${this._safeInt(meta.disciples, 0)} 门人</span>
          </div>
          ${meta.savedAtText ? `<div class="save-slot-time">🕒 保存于 ${this._esc(meta.savedAtText)}</div>` : ''}
        </div>
      ` : ''}
      <div style="font-size:12px;color:#fcd34d;line-height:1.5;">
        ⚠️ 读取后将替换当前正在进行的宗门进度，未保存的改动将丢失。如需挑选其他槽位，可进入 6 槽位存读档中心。
      </div>
      <div style="display:flex;gap:8px;flex-wrap:wrap;justify-content:flex-end;">
        <button type="button" id="btnCancelQuickLoad" class="btn-secondary btn-sm">取消 [Esc]</button>
        <button type="button" id="btnSwitchSaveCenterFromQL" class="btn-secondary btn-sm">💾 打开 6 槽位存读档中心</button>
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
        <div style="font-size:16px;font-weight:700;color:#fde68a;">💾 宗门存读档中心（6 槽位管理）</div>
        <div style="font-size:11.5px;color:#e6d6bc;margin-top:3px;">当前活跃槽位：${this._esc(curSlotLbl)} · 支持保存 / 读取 / 删除 / 导入导出 JSON</div>
      </div>
      <span style="font-size:18px;color:var(--gold);">➔</span>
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
    resumeBtn.textContent = '▶ 继续宗门修行 [Esc]';
    resumeBtn.addEventListener('click', () => {
      g.audio?.play?.('click');
      this.closeModal();
    });
    shell.appendChild(resumeBtn);

    const grid = document.createElement('div');
    grid.className = 'pause-menu-grid';
    const actions = [
      ['btnPauseQuickSave', '⚡ 快速存档 [F5]', 'btn-secondary pause-menu-btn', async () => { await g.quickSaveF5(); this.renderModal(); }],
      ['btnPauseQuickLoad', '↺ 快速读档 [F8]', 'btn-secondary pause-menu-btn', () => this.openQuickLoadConfirm()],
      ['btnPauseSettings', '⚙️ 系统设置与本地GPT', 'btn-secondary pause-menu-btn', () => this.openModal('oracle', 'settings', { bypassLock: true })],
      ['btnPauseHotkeys', '⌨️ 快捷键与手柄速查 [?]', 'btn-secondary pause-menu-btn', () => { this.closeModal(); this.toggleHotkeyOverlay(true); }],
      ['btnPauseCodex', '📖 万象录玩法图鉴 [H]', 'btn-secondary pause-menu-btn', () => this.openModal('codex', null, { bypassLock: true })],
      ['btnPauseFeedback', '📝 意见反馈 / 报错', 'btn-secondary pause-menu-btn', () => {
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
        <span>⚠️ 确认返回标题画面？建议先按 <b>F5</b> 保存当前宗门进度。</span>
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
      titleBtn.textContent = '🏠 返回标题画面';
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
    const g = this.game;
    const renderSeq = ++this._saveCenterRenderSeq;
    const loadingDiv = document.createElement('div');
    loadingDiv.style.cssText = 'padding:18px;text-align:center;color:var(--text-muted);font-size:12.5px;';
    loadingDiv.textContent = '⏳ 正在读取 6 个宗门存档槽位...';
    bodyEl.appendChild(loadingDiv);

    const seasonNames = ['春', '夏', '秋', '冬'];
    const sourceLabels = {
      steam: ['☁️ 云存档', 'synced'],
      synced: ['💾 本地+服务端', 'synced'],
      server: ['🌐 服务端存档', 'synced'],
      local: ['💻 本地浏览器', ''],
      backup: ['🛡️ 备份恢复', ''],
    };

    const drawSlots = (slots) => {
      if (this.currentModal !== 'saves' || this._saveCenterRenderSeq !== renderSeq) return;
      bodyEl.innerHTML = '';

      const header = document.createElement('div');
      header.className = 'save-center-header';
      const storageHtml = g._isStaticHost
        ? '<span class="save-storage-badge static-host">🌐 静态网页模式 · 存档保存至本地浏览器（建议导出 JSON 备份）</span>'
        : (window.lingshuDesktop?.isDesktop
          ? '<span class="save-storage-badge">🖥️ 桌面端本地 + 浏览器双备份</span>'
          : '<span class="save-storage-badge">💾 服务端磁盘 + 本地浏览器双备份</span>');
      const curMetaText = g.running
        ? `当前宗门：<b style="color:var(--gold)">${this._esc(g.sectName)}</b> · 第 ${this._safeInt(g.year, 1)} 年 ${seasonNames[g.seasonIdx] || '春'} 第 ${this._safeInt(g.day, 1)} 日`
        : '标题界面读取模式 · 可直接读取已有存档或导入 JSON 至指定槽位';
      header.innerHTML = `
        <div class="save-center-meta-line">
          <span>${curMetaText}</span>
          ${storageHtml}
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center;">
          ${g.running ? '<button type="button" id="btnSaveCenterQuickF5" class="btn-primary btn-sm">⚡ 快速保存 [F5]</button>' : ''}
          <button type="button" id="btnSaveCenterRefresh" class="btn-secondary btn-sm">🔄 刷新</button>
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

        const [srcText, srcCls] = sourceLabels[s.source] || ['💻 本地浏览器', ''];
        const slotIcon = s.slot === 'autosave' ? '🔄' : '📁';

        let bodyHtml = '';
        if (s.exists) {
          const realmName = REALMS[s.realm]?.name || `第${s.realm + 1}境`;
          const dateText = `第 ${this._safeInt(s.year, 1)} 年 · ${seasonNames[s.seasonIdx] || '春'} 第 ${this._safeInt(s.day, 1)} 日`;
          bodyHtml = `
            <div class="save-slot-sect">
              <span>🏛️ ${this._esc(s.sectName)}</span>
              <span class="save-slot-realm">☯ ${this._esc(realmName)}</span>
            </div>
            <div class="save-slot-stats">
              <span>📅 ${this._esc(dateText)}</span>
              <span>🪙 ${this._safeInt(s.credits, 0)} 灵币</span>
              <span>👥 ${this._safeInt(s.disciples, 0)} 门人</span>
            </div>
            <div class="save-slot-time">🕒 ${s.savedAtText ? `保存时间：${this._esc(s.savedAtText)}` : '本地记录存档'}</div>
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
              ${s.hasConflict ? '<span class="save-src-pill conflict" title="存在同时间戳分歧备份 (lingshu_save_conflict_' + this._esc(s.slot) + ')">⚠️ 含冲突备份</span>' : ''}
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
            save: `⚠️ 覆盖【${s.label}】的已有存档（${s.sectName || ''}）？`,
            load: `↺ 读取【${s.label}】将替换当前未保存进度，确认读取？`,
            delete: `🗑️ 彻底删除【${s.label}】（含备份与服务端副本）？不可撤销！`,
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
              okBtn.textContent = act === 'save' ? '⏳ 保存中...' : act === 'delete' ? '⏳ 删除中...' : '⏳ 读取中...';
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
          saveBtn.textContent = s.exists ? '💾 覆盖保存' : '💾 保存至此槽';
          saveBtn.addEventListener('click', async () => {
            if (s.exists) {
              this._saveCenterConfirm = { slot: s.slot, action: 'save' };
              g.audio?.play?.('click');
              drawSlots(slots);
            } else {
              saveBtn.disabled = true;
              saveBtn.textContent = '⏳ 保存中...';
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
          loadBtn.textContent = '📂 读取';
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
          expBtn.textContent = '📤 导出';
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
        impBtn.textContent = '📥 导入';
        impBtn.title = '导入本地 JSON 文件至该槽位（不强行切换当前游戏，自动拦截损坏文件）';
        impBtn.addEventListener('click', () => fileInp.click());
        actRow.appendChild(impBtn);

        if (s.exists) {
          const delBtn = document.createElement('button');
          delBtn.type = 'button';
          delBtn.className = 'btn-danger btn-sm';
          delBtn.dataset.saveAction = 'delete';
          delBtn.textContent = '🗑️ 删除';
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

  // ===== [H] 万象录（纯原创世界观循环指南，绝无外部游戏名） =====
  _renderCodexBody(bodyEl, tab) {
    if (tab === 'pillars') {
      const intro = document.createElement('div');
      intro.className = 'codex-intro';
      intro.innerHTML = `<b>《灵枢纪元：万象宗门》</b>是一卷融汇<b>灵脉耕植 → 旧世遗珍 → 宗门传承 → 天工灵网 → 诸天征伐</b>的完整修仙工业史诗：你种下的每一畦通电灵田、驯服的每一头山海灵兽、架设的每一座天工电网与参悟的每一枚道果，都将汇聚为跃迁星球、星系、星河乃至无限多元宇宙的浩瀚伟力！`;
      bodyEl.appendChild(intro);

      const chapters = [
        {
          icon: '🌾', title: '灵脉耕植 × 电网充能', tag: '农耕 / 商贸 / 修为',
          body: '四时节气轮转影响灵植长势与青云灵市物价。当【八卦自动灵泉】接入灵能电网时，周围 5×5 灵田将化作灵气充盈沃土，生长提速 35% 且收割时直接反哺掌门修为与灵气！',
          tip: '联动诀窍：九色灵鹿在灵田旁游走时，其灵泉光环还能令作物再提速 50%！',
        },
        {
          icon: '🔥', title: '薪火守夜 × 道心历练', tag: '昼夜 / 篝火 / 寒冬',
          body: '入夜与地脉矿洞阴煞弥漫，久处黑暗将损耗道心并引来虚空影魔；靠近点燃的【聚灵篝火】可获得暖意回血并极速稳定道心，点亮【霓虹聚灵灯】则可永夜无忧。',
          tip: '联动诀窍：严冬将惊动昆仑独眼妖王，提前储备灵米仙膳与御寒篝火。',
        },
        {
          icon: '🏚️', title: '旧世废墟 × 悟道科研', tag: '潜行 / 抗尸 / 遗珍',
          body: '东侧旧纪元残城遍布便利店、赛博药房、五金铺与晶圆研究所（每 5 日自动刷新物资）。每次搜刮不仅收获抗生素、芯片与弹药，更能解析旧世遗技直接获得修为与悟道科研！',
          tip: '联动诀窍：按住 Shift 潜行降噪可大幅降低被魔尸发现的风险，并触发近战偷袭暴击！',
        },
        {
          icon: '🏛️', title: '门人传承 × 顿悟修缮', tag: '分工 / 交谈 / 战团',
          body: '每位门人皆有独特前世出身与性格特质，会自动农耕、采矿、悟道科研、修补受损城防；心情充盈时可触发【顿悟】献上科研与修为，点击「💬 交谈」还能实时闲聊提振心情！',
          tip: '联动诀窍：按 Tab 切入上帝视角框选门人，右键即可指派战团集结或镇守要道。',
        },
        {
          icon: '☯️', title: '破境渡劫 × 三大道果树', tag: '境界 / 剑丹赛博',
          body: '从凡胎初醒历八重天劫直抵赛博飞升！每次渡劫突破或斩杀上古魔主皆可获赠【道果点】，在 [K] 修为大道树中自由点亮剑道体修、丹道长生、天工赛博三大经脉！',
          tip: '联动诀窍：点亮「天工灵根」可同时强化宗门发电量与书院科研速率。',
        },
        {
          icon: '🐉', title: '山海契约 × 灵兽绝技', tag: '驯兽 / 御空 / Q绝技',
          body: '九色灵鹿滋养灵田、玄铁蛮牛增幅矿机与采矿、雷霆白虎奔雷破阵、青鸾与机甲麒麟更可御空越水！靠近喂食或用镇魂麻醉镖驯服后，按 R 骑乘、按 Q 释放专属山海绝技！',
          tip: '联动诀窍：玄武岩龟按 Q 可展开 100 点护盾并震退血月尸潮。',
        },
        {
          icon: '⚙️', title: '天工灵网 × 农工丹合流', tag: '钻机 / 传送带 / 熔炉',
          body: '架设【灵脉钻机 → 符能传送带 → 符篆熔炉 → 天工装配机 → 储物枢纽】，不仅全自动炼铁产弹造芯片，还可将光伏灵麦炼成聚灵电池、将九叶灵芝自动炼成聚气丹！',
          tip: '联动诀窍：走近储物枢纽按 F 可直接打开宗门总仓库；按 T 旋转机器与传送带方向。',
        },
        {
          icon: '🌌', title: '诸天星图 × 无限升维征伐', tag: '九州 / 星系 / 多元宇宙',
          body: '从九州七城起步，统一当前疆域即可点击「🚀 破界升维」：从九州大陆跃迁至沧澜灵星、太初星系、紫微星河、鸿蒙星海、大千宇宙直至无限重多元宇宙，所有地上基业共同汇入诸天战力！',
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
            <span class="codex-card-title">${c.icon} ${c.title}</span>
            <span class="codex-pillar-tag">${c.tag}</span>
          </div>
          <div class="codex-card-body">${c.body}</div>
          <div class="codex-card-tip">${c.tip}</div>
        `;
        grid.appendChild(card);
      }
      bodyEl.appendChild(grid);
    } else {
      const hotkeys = [
        ['WASD / 方向键', '掌门移动 / 上帝视角漫游'],
        ['鼠标左键', '智能交互：点敌战斗 / 点树矿采伐 / 点熟田收割 / 点废墟搜刮 / 点游商交易'],
        ['鼠标右键', '剑气凌波冲刺 / 取消建造 / 上帝视角派兵移动'],
        ['Shift (按住)', '潜行降噪：躲避魔尸侦测，触发近战偷袭暴击'],
        ['1-0 / 滚轮', '切换底部 10 格快捷工具栏（与背包第一行实时同步）；Ctrl+滚轮缩放视野'],
        ['E', '打开/关闭统一【宗门百宝卷轴】（背包/制作/营造/灵市/军团/演化树/星图）'],
        ['F', '万象交互：登临宗门大殿宝座 / 游商交易 / 搜刮废墟 / 进出矿洞 / 喂食灵兽 / 查仓库'],
        ['Q / R', '释放山海灵兽绝技 [Q] · 召唤骑乘/下马 [R]'],
        ['T / Tab', '旋转建筑方向 [T] · 切换亲身行动 / 宗门统筹规划 / 攻城战术框选 [Tab]'],
        ['Z / X / C', '战团军令：随行护卫 / 全军冲锋破门 / 固守防线'],
        ['B / I / K / P', '直达卷轴：营造天工 / 装备炼丹 / 三大演化树 / 天工军团与门人'],
        ['M / V / G / H / J', '诸天星图 / 青云灵市 / 天道灵智 / 万象录 / 宗门成就墙'],
        ['Space', '暂停或继续时间（垂钓时收杆）'],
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
          <span style="font-weight:700;color:#d6fff5;">☯️ 宗门风水龙脉评级</span>
          <span class="fengshui-grade" style="border-color:${fs.color || 'var(--gold)'};color:${fs.color || '#fde68a'}">${this._esc(fs.grade)} · ${fs.score}/100</span>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;font-size:11px;">
          <span class="throughput-pill">😊 门人心境 ${fs.moodBonus >= 0 ? `+${fs.moodBonus}` : fs.moodBonus}</span>
          <span class="throughput-pill">🐪 商队优待 ${carPct >= 0 ? `+${carPct}%` : `${carPct}%`}</span>
        </div>
      </div>
      ${breakdownHtml ? `<div class="fengshui-chips">${breakdownHtml}</div>` : ''}
      ${fs.tips?.[0] ? `<div class="fengshui-tip">💡 风水指点：${this._esc(fs.tips[0])}</div>` : ''}
    `;
    return card;
  }

  // ===== v2.6 万象录 · 妖魔图鉴（14 种敌人 32×32 像素精灵 + 志异 + 弱点 + 讨伐数） =====
  _renderBestiaryBody(bodyEl) {
    const g = this.game;
    const loreMap = Config.BESTIARY_LORE || {};
    const entries = Object.values(loreMap);
    const killsMap = g.bestiaryKills || {};
    const discovered = entries.filter(e => (killsMap[e.id] || 0) > 0).length;
    const totalKills = Object.values(killsMap).reduce((s, n) => s + (Number(n) || 0), 0);

    const bar = document.createElement('div');
    bar.className = 'recipe-filter-bar';
    bar.innerHTML = `<span style="font-size:12px;">👹 <b>万象妖魔图鉴</b> · 已收录 <b style="color:var(--gold)">${discovered}/${entries.length}</b> 种 · 累计讨伐 <b style="color:var(--neon-cyan)">${totalKills}</b> 只</span>`;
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
      const stars = '★'.repeat(Math.max(1, Math.min(5, e.danger || 1)));
      const card = document.createElement('div');
      card.className = `bestiary-card ${seen ? '' : 'undiscovered'}`;
      card.innerHTML = `
        <div class="bestiary-head">
          <div class="bestiary-sprite-box ${seen ? '' : 'sil'}">
            ${sprUrl ? `<img src="${sprUrl}" alt="" draggable="false" />` : '<span>👹</span>'}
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
            <span class="bestiary-weak">💡 破敌：${this._esc(e.weakness || '')}</span>
          </div>
          <div style="font-size:10.5px;color:#fde68a;">🎁 掉落：${this._esc(e.lootDesc || '灵石与战利品')}</div>
        ` : `
          <div class="bestiary-lore">尚未在实战中斩获此魔。前往【${this._esc(e.habitat || '外域')}】讨伐 1 只即可解锁完整志异、弱点与掉落图鉴！</div>
        `}
      `;
      grid.appendChild(card);
    }
    bodyEl.appendChild(grid);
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
        <b>🌀 肉鸽秘境试炼</b> · 每局生成 6–9 间有向岔路（战室 / 精英 / 秘宝 / 祭坛 / 五行机关 / 灵泉 / 镇守 Boss），第 3 房起可封存战利品入乾坤保险囊，自由博弈撤离或深入！
        <div style="font-size:11px;color:var(--text-muted);margin-top:3px;">当前最深纪录：<b style="color:var(--gold)">第 ${g.realmBestDepth || 0} 房</b> · 秘境阵芯库存：<b style="color:var(--neon-cyan)">${Math.floor(g.inv?.realm_core || 0)}</b></div>
      </div>
      <label class="a11y-toggle-row" style="margin:0;white-space:nowrap;" title="${hardUnlocked ? '困难模式敌人更强但高概率掉落额外秘境阵芯与沧海灵珠' : '在地脉矿洞击败【地宫古龙王】后解锁困难模式'}">
        <input id="chkRealmHard" type="checkbox" ${this.realmHardMode ? 'checked' : ''} ${hardUnlocked ? '' : 'disabled'} />
        <span>🔥 困难模式${hardUnlocked ? '' : '（需斩古龙王）'}</span>
      </label>
    `;
    head.querySelector('#chkRealmHard')?.addEventListener('change', (e) => {
      this.realmHardMode = !!e.target.checked;
      g.audio.play('click');
      this.renderModal();
    });
    bodyEl.appendChild(head);

    const fallbackThemes = [
      { id: 'sword_ruin', name: '上古剑墟秘境', icon: '⚔️', subtitle: '断剑残碑 · 寒青剑气冲霄', desc: '寒青剑气纵横的上古剑冢，盛产纯化灵石、剑雨卷轴与秘境阵芯。', bossName: '太古镇墟剑灵', lootHighlight: '纯化灵石 · 剑雨卷轴 · 秘境阵芯' },
      { id: 'cyber_vault', name: '旧世天工地库', icon: '⚙️', subtitle: '琥珀电路 · 机甲守望遗迹', desc: '封存旧纪元密钥的地下天工库，盛产芯片、机甲核心与秘境阵芯。', bossName: '玄机天枢守望核', lootHighlight: '符篆芯片 · 机甲核心 · 秘境阵芯' },
      { id: 'void_rift', name: '星海虚空裂隙', icon: '🌌', subtitle: '紫金星渊 · 维度法则震荡', desc: '星海撕裂的维度断层，盛产秘境阵芯、沧海灵珠与高阶法诀。', bossName: '星渊裂界魔主', lootHighlight: '秘境阵芯 · 沧海灵珠 · 星海卷轴' },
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
          <span>${th.icon || '🌀'} ${this._esc(th.name)}</span>
          <span class="badge-tag">${this.realmHardMode ? '🔥困难' : '常规'}</span>
        </div>
        <div style="font-size:11.5px;color:${th.accent || 'var(--neon-cyan)'};font-weight:700;">${this._esc(th.subtitle || '')}</div>
        <div class="item-card-desc">${this._esc(th.desc || '')}</div>
        <div style="font-size:11px;color:#fda4af;">👹 镇守首领：<b>${this._esc(th.bossName || '秘境镇守者')}</b></div>
        <div style="font-size:11px;color:#fde68a;">🎁 核心产出：${this._esc(th.lootHighlight || '秘境阵芯')}</div>
      `;
      const btn = document.createElement('button');
      if (!check.ok) {
        btn.className = 'btn-secondary btn-sm';
        btn.disabled = true;
        btn.textContent = `🔒 ${check.reason || '尚未达到进入条件'}`;
      } else {
        btn.className = 'btn-primary btn-sm';
        btn.textContent = `🌀 踏入【${th.shortName || th.name}】`;
        btn.addEventListener('click', () => {
          if (typeof g.enterSecretRealm === 'function') {
            this.closeModal();
            g.enterSecretRealm(th.id, { hardMode: this.realmHardMode });
          } else if (typeof Realm?.enterSecretRealm === 'function') {
            this.closeModal();
            Realm.enterSecretRealm(g, th.id, { hardMode: this.realmHardMode });
          } else {
            g.toast('🌀 秘境古阵引擎尚未就绪，请稍候片刻！', 'warn');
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
          <b style="font-size:14px;color:var(--gold)">🐪 ${this._esc(cv.name)}</b>
          <span style="margin-left:8px;font-size:12px;color:#a7f3d0;">领队：${this._esc(cv.leaderName || '行商特使')}</span>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap;">
          <span class="throughput-pill">⏰ 停驻至 ${cv.departHour || 22}:00</span>
          <span class="throughput-pill">☯️ 风水 ${this._esc(cv.fengshuiGrade || '吉')}${cv.discountPct > 0 ? ` · 享 ${cv.discountPct}% 折扣` : ''}</span>
          <span class="throughput-pill">🪙 灵币 ${Math.floor(g.inv?.credits || 0)}</span>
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
          <span class="item-card-title">${this._pxIconHtml(offer.itemId, offer.icon || '📦', 'px-icon')} ${this._esc(offer.itemName)} ×${offer.qty}</span>
          <span class="badge-tag">${this._esc(offer.tag || '限定稀珍')}</span>
        </div>
        <div class="item-card-desc">${this._esc(offer.desc || '')}</div>
        <div class="cost-row">
          <span class="${canBuy ? 'cost-chip-ok' : 'cost-chip-lack'}">🪙 ${offer.price} 灵币${offer.origPrice > offer.price ? ` (原价 ${offer.origPrice})` : ''}</span>
        </div>
      `;
      const btn = document.createElement('button');
      if (sold) {
        btn.className = 'btn-secondary btn-sm';
        btn.disabled = true;
        btn.textContent = '✓ 已购入';
      } else {
        btn.className = 'btn-primary btn-sm';
        btn.disabled = !canBuy;
        btn.textContent = canBuy ? `💰 抢购 (${offer.price}币)` : `灵币不足 (${offer.price}币)`;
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
          <span class="item-card-title">${this._pxIconHtml(bb.itemId, ITEMS[bb.itemId]?.icon || '📦', 'px-icon')} 急购：${this._esc(bb.itemName)} ×${bb.qty}</span>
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
        btn.textContent = '✓ 已交货结清';
      } else {
        btn.className = 'btn-primary btn-sm';
        btn.disabled = !canDeliver;
        btn.textContent = canDeliver ? `📦 交付换取 +${bb.rewardCredits}币` : `库存不足 (${have}/${bb.qty})`;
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

  // ===== v2.6 按 ? 开关情境快捷键与手柄速查浮层 =====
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
    const groups = [
      {
        title: '🧭 移动与视角',
        items: [
          ['WASD / 方向键', '掌门移动 / 统筹视角漫游'],
          ['鼠标滚轮 / 1-0', '切换底部 10 格行囊快捷栏'],
          ['Ctrl + 滚轮', '缩放灵域画卷视野'],
          ['Shift (按住)', '潜行降噪 / 近战偷袭暴击'],
          ['Space', '暂停/恢复时间（垂钓时上浮收杆）'],
        ],
      },
      {
        title: '⚔️ 战斗 · 元素连招 · 天工超频',
        items: [
          ['左键 / 右键', '智能攻击交互 / 剑气凌波冲刺'],
          ['C (常规模式)', '⚡ 激活天工超频（8秒攻速+35%·连招+50%）'],
          ['Q / R', '山海灵兽绝技 [Q] · 骑乘/下马 [R]'],
          ['🔥 + ⚡', '灼烧目标接雷法 → 雷火爆燃破甲 +40%'],
          ['⚔️ + 💨 / 💚 + ⚡', '剑雨4.5秒内冲刺回斩 · 回春阵接雷生护盾'],
        ],
      },
      {
        title: '🏗️ 营造 · 卷轴 · 秘境',
        items: [
          ['E / I / B / V', '背包 / 制作与淬炼 / 营造与产线模组 / 灵市'],
          ['P / K / M / G', '军团门人 / 三大树与图鉴 / 星图与秘境 / 设置'],
          ['F / T / Tab', '万象交互 [F] · 旋转建筑 [T] · 统筹视图 [Tab]'],
          ['H / J / ?', '万象录 [H] · 成就墙 [J] · 本快捷键浮层 [?]'],
          ['F5 / F8 / Esc', '快速存档 [F5] · 快速读档确认 [F8] · 系统与存读档菜单 [Esc]'],
          ['Z / X / C (战时)', '战团军令：跟随 / 冲锋破门 / 固守阵线'],
        ],
      },
      {
        title: `🎮 手柄操控 (${this.game._gpState?.connected ? '已连接' : '即插即用'})`,
        items: [
          ['左摇杆', '移动掌门（含程序化秘境内走位）'],
          ['A 键', '智能交互 / 攻击目标'],
          ['B 键', '剑气冲刺 / 关闭当前弹窗'],
          ['X 键 / Y 键', '打开宗门卷轴 [E] · 释放灵兽绝技 [Q]'],
          ['LB / RB / Start', '切换快捷栏槽位 · 暂停/继续游戏'],
        ],
      },
    ];
    body.innerHTML = groups.map(grp => `
      <div class="hotkey-group">
        <div class="hotkey-group-title">${grp.title}</div>
        ${grp.items.map(([k, d]) => `<div class="hotkey-item"><kbd>${k}</kbd><span>${d}</span></div>`).join('')}
      </div>
    `).join('');
  }

  showCosmicRelicModal() {
    const g = this.game;
    const pending = g.cosmos?.pendingRelicChoices;
    if (!Array.isArray(pending) || pending.length === 0) return;
    if (this.currentModal) this.closeModal();
    this._relicModalOpen = true;
    const catalog = Cosmos.COSMIC_RELICS || {};
    document.getElementById('evBadge').textContent = '🌌 诸天破界 · 永久遗物仪式';
    document.getElementById('evTitle').textContent = '✦ 择一铭刻 · 诸天大道遗物';
    document.getElementById('evDesc').textContent = '宇宙星轨为掌门洞开！从下方三枚永恒诸天遗物中择一铭刻，其伟力将永久贯通地面产线、宗门修为与深空星舰舰队！';
    const box = document.getElementById('evChoices');
    box.innerHTML = '';
    const grid = document.createElement('div');
    grid.className = 'relic-ceremony-grid';
    for (const entry of pending.slice(0, 3)) {
      const rId = typeof entry === 'string' ? entry : entry?.id;
      const def = catalog[rId] || (typeof entry === 'object' ? entry : { id: rId, name: rId, icon: '✦', desc: '永久增强宗门综合实力。' });
      const card = document.createElement('div');
      card.className = 'relic-choice-card';
      card.innerHTML = `
        <div class="relic-choice-icon">${def.icon || '✦'}</div>
        <div class="relic-choice-name">${this._esc(def.name || rId)}</div>
        <div class="relic-choice-desc">${this._esc(def.desc || '')}</div>
        <button type="button" class="btn-primary btn-sm" style="width:100%;">✦ 铭刻此遗物</button>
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
    document.getElementById('evBadge').textContent = `✦ 诸天轮回飞升 · 迈入第 ${info.nextCycle} 世 (NG+)`;
    document.getElementById('evTitle').textContent = '🌌 择一宇宙法则 · 携法重开灵枢纪元';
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
          <b style="color:${law.color || '#fde68a'};font-size:13px;">${law.icon || '✦'} ${this._esc(law.name)}</b>
          <span class="badge-tag">${this._esc(law.title)}</span>
        </div>
        <div style="font-size:11px;color:#86efac;line-height:1.4;">✦ 神威：${this._esc(law.boon)}</div>
        <div style="font-size:11px;color:#fda4af;line-height:1.4;">⚠ 代价：${this._esc(law.curse)}</div>
        <button type="button" class="btn-primary btn-sm" style="margin-top:auto;">✦ 携此法则轮回转生</button>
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
}
