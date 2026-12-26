// 灵枢纪元：万象宗门 — 零侵入好友试玩反馈模块（自动挂载浮标 + 报错捕捉 + 离线降级复制）
// 独立自包含：自带国风深木金边样式，绝不遮挡主视野，开始界面与游戏内均可使用

import { ERAS, REALMS, SEASONS } from './config.js';

const NICKNAME_KEY = 'lingshu_fb_nickname';
const CONTACT_KEY = 'lingshu_fb_contact';
const PLAYER_ID_KEY = 'lingshu_player_id';
const MAX_ERRORS = 5;

const CATEGORIES = [
  { id: 'bug',      label: 'BUG反馈',   hint: '卡顿、报错、界面错位或异常逻辑' },
  { id: 'gameplay', label: '玩法建议',   hint: '新玩法想法、引导流畅度、操作手感' },
  { id: 'balance',  label: '数值平衡',   hint: '资源产出、物价、战斗/攻城难度' },
  { id: 'art_ui',   label: '美术UI',     hint: '像素画、立绘、排版清晰度、音效' },
  { id: 'praise',   label: '夸夸体验',   hint: '让你眼前一亮或玩得很爽的地方' },
];

const FB_NOTE_SVG = '<svg width="13" height="13" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true" style="display:inline-block;vertical-align:-2px;margin-right:4px;"><rect x="2" y="2" width="12" height="12" fill="none" stroke="#d4a652" stroke-width="1.5"/><path d="M5 5 H11 M5 8 H11 M5 11 H9" stroke="#d4a652" stroke-width="1.4"/></svg>';
const FB_STAR_SVG = '<svg width="15" height="15" viewBox="0 0 16 16" shape-rendering="crispEdges" aria-hidden="true" style="display:block;"><path d="M8 2 L10 6 H14 L11 9 L12 14 L8 11 L4 14 L5 9 L2 6 H6 Z" fill="currentColor"/></svg>';

const COSMOS_LABELS = ['九州灵域', '星河近地轨', '太阳灵系', '银河星域', '万界诸天'];

const recentErrors = [];
let styleInjected = false;
let pillEl = null;
let backdropEl = null;
let toastEl = null;
let toastTimer = null;
let selectedCategory = 'bug';
let selectedRating = 5;
let currentFps = 60;
let lastFrameTs = 0;
let frameCount = 0;

// ---- 1. 全局报错捕获与轻量 FPS 采样 ----
function pushError(type, message, source = '', line = '') {
  const entry = {
    time: new Date().toTimeString().slice(0, 8),
    type: String(type || 'error').slice(0, 24),
    message: String(message || 'Unknown error').slice(0, 280),
    source: String(source || '').replace(/^https?:\/\/[^/]+/, '').slice(0, 140),
    line: line ? String(line) : '',
  };
  recentErrors.push(entry);
  if (recentErrors.length > MAX_ERRORS) {
    recentErrors.splice(0, recentErrors.length - MAX_ERRORS);
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('error', (ev) => {
    const msg = ev?.error?.message || ev?.message || 'Script error';
    const src = ev?.filename || '';
    const ln = ev?.lineno ? `${ev.lineno}:${ev.colno || 0}` : '';
    pushError('error', msg, src, ln);
  });

  window.addEventListener('unhandledrejection', (ev) => {
    const reason = ev?.reason;
    const msg = reason?.message || (typeof reason === 'string' ? reason : JSON.stringify(reason || 'Promise rejected'));
    pushError('promise', msg);
  });

  const sampleFps = (ts) => {
    if (!document.hidden) {
      if (!lastFrameTs) lastFrameTs = ts;
      frameCount += 1;
      const elapsed = ts - lastFrameTs;
      if (elapsed >= 1000) {
        currentFps = Math.max(1, Math.min(240, Math.round((frameCount * 1000) / elapsed)));
        frameCount = 0;
        lastFrameTs = ts;
      }
    } else {
      lastFrameTs = 0;
      frameCount = 0;
    }
    window.requestAnimationFrame(sampleFps);
  };
  window.requestAnimationFrame(sampleFps);
}

// ---- 2. 自动采集当前游戏状态快照 ----
function getGame() {
  return window.game || window.__game || null;
}

function getPlayerIdSafe() {
  try {
    const g = getGame();
    if (g && typeof g.getPlayerId === 'function') {
      return g.getPlayerId();
    }
    return localStorage.getItem(PLAYER_ID_KEY) || '';
  } catch (_) {
    return '';
  }
}

export function collectGameSnapshot() {
  const g = getGame();
  const snap = {
    scene: 'title',
    era: 0,
    eraName: '开始界面',
    realm: 0,
    realmName: '未入局',
    cosmosScale: 0,
    cosmosName: COSMOS_LABELS[0],
    layer: 'title',
    day: 0,
    year: 0,
    season: '',
    playerPos: '-',
    disciples: 0,
    beasts: 0,
    tutorialDone: false,
    fps: currentFps,
    viewport: `${window.innerWidth}×${window.innerHeight} (dpr ${Number(window.devicePixelRatio || 1).toFixed(2)})`,
    recentErrors: recentErrors.slice(),
  };

  try {
    const titleEl = document.getElementById('titleOverlay');
    const inTitle = titleEl && !titleEl.classList.contains('hidden');
    if (g && !inTitle) {
      snap.scene = 'ingame';
      const eraIdx = Number(g.era || 0);
      snap.era = eraIdx;
      snap.eraName = ERAS[eraIdx]?.name || `第${eraIdx + 1}纪`;

      const realmIdx = Number(g.player?.realm || 0);
      snap.realm = realmIdx;
      snap.realmName = REALMS[realmIdx]?.name || `境界${realmIdx}`;

      const cScale = Number(g.cosmos?.scale ?? g.cosmicScale ?? 0);
      snap.cosmosScale = cScale;
      snap.cosmosName = COSMOS_LABELS[cScale] || `尺度${cScale}`;

      snap.layer = String(g.activeLayer || 'surface');
      snap.year = Number(g.year || 1);
      snap.day = Number(g.day || 1);
      snap.season = SEASONS[g.seasonIdx || 0]?.name || '';
      snap.tutorialDone = Boolean(g.tutorialDone);
      snap.disciples = Array.isArray(g.disciples) ? g.disciples.length : 0;
      snap.beasts = Array.isArray(g.beasts) ? g.beasts.length : 0;
      if (g.player && Number.isFinite(g.player.x) && Number.isFinite(g.player.y)) {
        const tx = Math.floor(g.player.x / 32);
        const ty = Math.floor(g.player.y / 32);
        snap.playerPos = `(${tx}, ${ty})`;
      }
      if (g.sectName) snap.sectName = String(g.sectName).slice(0, 20);
    }
  } catch (_) {}

  return snap;
}

// ---- 3. 样式注入（国风深木金边，低干扰半透明浮标） ----
function injectStyles() {
  if (styleInjected || typeof document === 'undefined') return;
  styleInjected = true;
  const style = document.createElement('style');
  style.id = 'lingshu-feedback-styles';
  style.textContent = `
    /* v3.7.1 局内静默小按钮：无边框、低不透明度，悬停才显现 */
    .ls-fb-pill {
      position: fixed;
      top: 12px;
      right: 268px;
      z-index: 9500;
      display: inline-flex;
      align-items: center;
      gap: 4px;
      padding: 4px 8px;
      border-radius: 4px;
      border: 1px solid rgba(255, 255, 255, 0.08);
      background: rgba(18, 21, 27, 0.72);
      color: #b4bac4;
      font-family: "Microsoft YaHei", "PingFang SC", system-ui, sans-serif;
      font-size: 11px;
      font-weight: 500;
      letter-spacing: 0.3px;
      opacity: 0.80;
      cursor: pointer;
      box-shadow: none;
      opacity: 0.42;
      transition: opacity 0.18s ease, border-color 0.18s ease, background 0.18s ease, color 0.18s ease;
      user-select: none;
    }
    .ls-fb-pill svg { filter: grayscale(1); opacity: 0.8; }
    .ls-fb-pill.on-title {
      top: 14px;
      right: 16px;
      padding: 5px 11px;
      border-color: rgba(255, 255, 255, 0.10);
      background: rgba(21, 23, 26, 0.72);
      color: #c9c6be;
      opacity: 0.85;
    }
    .ls-fb-pill:hover {
      opacity: 1;
      border-color: rgba(255, 255, 255, 0.12);
      background: rgba(28, 31, 36, 0.92);
      color: #e7e4dc;
    }
    .ls-fb-pill .ls-fb-err-dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: #b85d56;
      box-shadow: none;
      display: none;
    }
    .ls-fb-pill.has-err .ls-fb-err-dot {
      display: inline-block;
    }
    @media (max-width: 860px) {
      .ls-fb-pill,
      .ls-fb-pill.on-title {
        top: auto;
        right: auto;
        bottom: 10px;
        left: 10px;
        padding: 4px 10px;
        font-size: 11px;
      }
    }

    .ls-fb-backdrop {
      position: fixed;
      inset: 0;
      z-index: 99980;
      background: rgba(9, 7, 5, 0.74);
      backdrop-filter: blur(3px);
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 14px;
      font-family: "Microsoft YaHei", "PingFang SC", system-ui, sans-serif;
    }
    .ls-fb-backdrop.hidden {
      display: none !important;
    }
    .ls-fb-card {
      width: min(500px, 95vw);
      max-height: 92vh;
      overflow-y: auto;
      background: linear-gradient(170deg, #221a14, #15100c);
      border: 2px solid #8a6638;
      border-radius: 4px;
      box-shadow:
        inset 0 0 0 1px rgba(230, 188, 102, 0.25),
        0 20px 54px rgba(0, 0, 0, 0.78);
      padding: 18px 20px 16px;
      color: #f3e8d2;
      position: relative;
      user-select: text;
    }
    .ls-fb-head {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 10px;
      padding-bottom: 10px;
      margin-bottom: 12px;
      border-bottom: 1px solid rgba(216, 174, 94, 0.28);
    }
    .ls-fb-title {
      font-size: 16px;
      font-weight: 700;
      color: #e6bc66;
      letter-spacing: 0.6px;
      display: flex;
      align-items: center;
      gap: 7px;
    }
    .ls-fb-badge {
      font-size: 10px;
      font-weight: 600;
      padding: 2px 6px;
      border-radius: 2px;
      background: rgba(72, 178, 155, 0.18);
      border: 1px solid rgba(87, 196, 173, 0.45);
      color: #7ee3cc;
    }
    .ls-fb-close {
      width: 28px;
      height: 28px;
      border: 1px solid rgba(216, 174, 94, 0.35);
      background: rgba(255, 255, 255, 0.04);
      color: #d6c3a3;
      border-radius: 3px;
      cursor: pointer;
      font-size: 14px;
      line-height: 1;
    }
    .ls-fb-close:hover {
      background: rgba(184, 59, 42, 0.32);
      border-color: #d96452;
      color: #fff;
    }
    .ls-fb-row {
      margin-bottom: 11px;
    }
    .ls-fb-row-2col {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
      margin-bottom: 11px;
    }
    @media (max-width: 520px) {
      .ls-fb-row-2col {
        grid-template-columns: 1fr;
      }
    }
    .ls-fb-label {
      display: block;
      font-size: 12px;
      color: #cbb897;
      margin-bottom: 5px;
      font-weight: 600;
    }
    .ls-fb-input,
    .ls-fb-textarea {
      width: 100%;
      background: #120d0a;
      border: 1px solid #5d4427;
      border-radius: 3px;
      padding: 8px 10px;
      color: #f6ebd6;
      font-family: inherit;
      font-size: 13px;
      outline: none;
      transition: border-color 0.15s ease;
    }
    .ls-fb-input:focus,
    .ls-fb-textarea:focus {
      border-color: #e6bc66;
      box-shadow: 0 0 0 2px rgba(230, 188, 102, 0.14);
    }
    .ls-fb-textarea {
      min-height: 92px;
      resize: vertical;
      line-height: 1.5;
    }
    .ls-fb-cats {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .ls-fb-cat-btn {
      padding: 5px 10px;
      font-size: 12px;
      border-radius: 3px;
      border: 1px solid #5b4326;
      background: rgba(20, 15, 11, 0.85);
      color: #d4c09e;
      cursor: pointer;
      transition: all 0.14s ease;
    }
    .ls-fb-cat-btn:hover {
      border-color: #b88f4d;
      color: #fff2d4;
    }
    .ls-fb-cat-btn.active {
      background: linear-gradient(180deg, rgba(216, 174, 94, 0.26), rgba(154, 110, 44, 0.22));
      border-color: #e6bc66;
      color: #ffe8b0;
      font-weight: 700;
    }
    .ls-fb-stars {
      display: inline-flex;
      align-items: center;
      gap: 4px;
    }
    .ls-fb-star {
      background: transparent;
      border: none;
      font-size: 22px;
      line-height: 1;
      cursor: pointer;
      color: #4f3d28;
      padding: 2px 3px;
      transition: transform 0.12s ease, color 0.12s ease;
    }
    .ls-fb-star.lit {
      color: #f0c251;
      text-shadow: 0 0 8px rgba(240, 194, 81, 0.45);
    }
    .ls-fb-star:hover {
      transform: scale(1.16);
    }
    .ls-fb-rating-text {
      margin-left: 8px;
      font-size: 12px;
      color: #d8c29b;
    }
    .ls-fb-snap-box {
      background: rgba(16, 12, 9, 0.8);
      border: 1px solid rgba(125, 93, 54, 0.45);
      border-radius: 3px;
      padding: 8px 10px;
      margin-bottom: 12px;
    }
    .ls-fb-snap-toggle {
      display: flex;
      align-items: center;
      gap: 7px;
      font-size: 12px;
      color: #e2cfa9;
      cursor: pointer;
    }
    .ls-fb-snap-toggle input {
      accent-color: #e6bc66;
      cursor: pointer;
    }
    .ls-fb-snap-preview {
      margin-top: 6px;
      font-size: 11px;
      color: #9e8c70;
      line-height: 1.5;
      font-family: "Consolas", "Cascadia Mono", monospace;
      word-break: break-all;
    }
    .ls-fb-snap-err {
      color: #ef8a7a;
      margin-top: 3px;
    }
    .ls-fb-actions {
      display: flex;
      align-items: center;
      justify-content: flex-end;
      gap: 8px;
      margin-top: 6px;
    }
    .ls-fb-btn {
      padding: 7px 14px;
      border-radius: 3px;
      font-size: 13px;
      font-weight: 600;
      cursor: pointer;
      border: 1px solid #6b4e2b;
      background: #271d15;
      color: #e6d4b3;
      transition: all 0.15s ease;
    }
    .ls-fb-btn:hover {
      border-color: #c89f57;
      color: #fff;
    }
    .ls-fb-btn-primary {
      background: linear-gradient(180deg, #c69644, #8f6321);
      border-color: #f0ca78;
      color: #1a1107;
      font-weight: 700;
    }
    .ls-fb-btn-primary:hover {
      background: linear-gradient(180deg, #d8a956, #a4742a);
      color: #140c04;
    }
    .ls-fb-btn-primary:disabled {
      opacity: 0.55;
      cursor: not-allowed;
    }
    .ls-fb-status {
      font-size: 12px;
      margin-bottom: 8px;
      padding: 7px 10px;
      border-radius: 3px;
      display: none;
      line-height: 1.45;
    }
    .ls-fb-status.show {
      display: block;
    }
    .ls-fb-status.warn {
      background: rgba(184, 59, 42, 0.22);
      border: 1px solid rgba(224, 96, 78, 0.55);
      color: #ffd3cc;
    }
    .ls-fb-status.info {
      background: rgba(72, 178, 155, 0.18);
      border: 1px solid rgba(87, 196, 173, 0.5);
      color: #bff5e8;
    }
    .ls-fb-fallback-row {
      margin-top: 8px;
      display: none;
    }
    .ls-fb-fallback-row.show {
      display: flex;
      gap: 8px;
      align-items: center;
      flex-wrap: wrap;
    }
    .ls-fb-toast {
      position: fixed;
      top: 18px;
      left: 50%;
      transform: translateX(-50%) translateY(-10px);
      z-index: 99990;
      padding: 9px 18px;
      border-radius: 3px;
      background: rgba(24, 18, 13, 0.95);
      border: 1px solid #e6bc66;
      color: #fce9be;
      font-size: 13px;
      font-weight: 600;
      box-shadow: 0 10px 28px rgba(0, 0, 0, 0.65);
      opacity: 0;
      pointer-events: none;
      transition: opacity 0.2s ease, transform 0.2s ease;
    }
    .ls-fb-toast.show {
      opacity: 1;
      transform: translateX(-50%) translateY(0);
    }
  `;
  document.head.appendChild(style);
}

function showFeedbackToast(msg) {
  const g = getGame();
  if (g && typeof g.toast === 'function') {
    const titleEl = document.getElementById('titleOverlay');
    if (!titleEl || titleEl.classList.contains('hidden')) {
      g.toast(msg, 'good');
      return;
    }
  }
  if (!toastEl) {
    toastEl = document.createElement('div');
    toastEl.className = 'ls-fb-toast';
    document.body.appendChild(toastEl);
  }
  toastEl.textContent = msg;
  toastEl.classList.add('show');
  if (toastTimer) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toastEl && toastEl.classList.remove('show');
  }, 3400);
}

function buildPlainTextReport(payload) {
  const catLabel = CATEGORIES.find((c) => c.id === payload.category)?.label || payload.category;
  const s = payload.snapshot || {};
  const lines = [
    '【灵枢纪元：万象宗门 — 试玩反馈报告】',
    `昵称：${payload.nickname} | 分类：${catLabel} | 评分：${payload.rating}/5星`,
    payload.contact ? `联系：${payload.contact}` : null,
    `内容：\n${payload.content}`,
    payload.snapshot
      ? `快照：${s.eraName || '-'} / ${s.realmName || '-'} / ${s.cosmosName || '-'} / ${s.layer || '-'} ${s.playerPos || ''} / FPS ${s.fps || '-'} / ${s.viewport || ''}`
      : null,
    s.recentErrors?.length
      ? `近期报错(${s.recentErrors.length})：\n` +
        s.recentErrors.map((e, i) => `  ${i + 1}. [${e.time}] ${e.type}: ${e.message} (${e.source}:${e.line})`).join('\n')
      : null,
  ].filter(Boolean);
  return lines.join('\n');
}

async function copyTextSafe(text) {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch (_) {}
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.focus();
    ta.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(ta);
    return ok;
  } catch (_) {
    return false;
  }
}

// ---- 4. 构建与交互 ----
function syncPillPosition() {
  if (!pillEl) return;
  const topRightHud = document.getElementById('topRightHud');
  const onTitle = !topRightHud || topRightHud.classList.contains('hidden');
  pillEl.classList.toggle('on-title', onTitle);
  pillEl.classList.toggle('has-err', recentErrors.length > 0);
}

function ensureModal() {
  if (backdropEl) return backdropEl;

  backdropEl = document.createElement('div');
  backdropEl.id = 'lsFeedbackBackdrop';
  backdropEl.className = 'ls-fb-backdrop hidden';

  const savedNick = (() => { try { return localStorage.getItem(NICKNAME_KEY) || ''; } catch (_) { return ''; } })();
  const savedContact = (() => { try { return localStorage.getItem(CONTACT_KEY) || ''; } catch (_) { return ''; } })();

  const catHtml = CATEGORIES.map(
    (c) => `<button type="button" class="ls-fb-cat-btn${c.id === selectedCategory ? ' active' : ''}" data-cat="${c.id}" title="${c.hint}">${c.label}</button>`
  ).join('');

  backdropEl.innerHTML = `
    <div class="ls-fb-card" role="dialog" aria-modal="true" aria-label="试玩反馈">
      <div class="ls-fb-head">
        <div class="ls-fb-title">
          <span>${FB_NOTE_SVG}仙途谏言 · 试玩反馈</span>
          <span class="ls-fb-badge">直达开发者</span>
        </div>
        <button type="button" class="ls-fb-close" id="lsFbClose" title="关闭 (Esc)">×</button>
      </div>

      <div class="ls-fb-row-2col">
        <div>
          <label class="ls-fb-label" for="lsFbNickname">你的昵称</label>
          <input id="lsFbNickname" class="ls-fb-input" type="text" maxlength="32" placeholder="例如：老王 / 青云道友" value="" />
        </div>
        <div>
          <label class="ls-fb-label" for="lsFbContact">联系方式（选填）</label>
          <input id="lsFbContact" class="ls-fb-input" type="text" maxlength="80" placeholder="微信 / QQ（方便跟进修复）" value="" />
        </div>
      </div>

      <div class="ls-fb-row">
        <span class="ls-fb-label">反馈分类</span>
        <div class="ls-fb-cats" id="lsFbCats">${catHtml}</div>
      </div>

      <div class="ls-fb-row">
        <span class="ls-fb-label">当前试玩评分</span>
        <div class="ls-fb-stars" id="lsFbStars">
          ${[1, 2, 3, 4, 5].map((n) => `<button type="button" class="ls-fb-star lit" data-star="${n}" aria-label="${n}星">${FB_STAR_SVG}</button>`).join('')}
          <span class="ls-fb-rating-text" id="lsFbRatingText">5 星 · 很上头！</span>
        </div>
      </div>

      <div class="ls-fb-row">
        <label class="ls-fb-label" for="lsFbContent">详细描述（BUG 复现步骤 / 建议 / 吐槽）</label>
        <textarea id="lsFbContent" class="ls-fb-textarea" maxlength="4000" placeholder="欢迎随便聊！比如：哪一步卡住了、哪个按钮不好找、希望增加什么玩法或数值怎么调更爽..."></textarea>
      </div>

      <div class="ls-fb-snap-box">
        <label class="ls-fb-snap-toggle">
          <input id="lsFbAttachSnap" type="checkbox" checked />
          <span>自动附带【当前游戏快照与近期报错日志】（帮开发者秒定位问题）</span>
        </label>
        <div class="ls-fb-snap-preview" id="lsFbSnapPreview"></div>
      </div>

      <div class="ls-fb-status" id="lsFbStatus"></div>
      <div class="ls-fb-fallback-row" id="lsFbFallbackRow">
        <button type="button" class="ls-fb-btn" id="lsFbCopyBtn">一键复制完整反馈文本</button>
      </div>

      <div class="ls-fb-actions">
        <button type="button" class="ls-fb-btn" id="lsFbCancel">取消</button>
        <button type="button" class="ls-fb-btn ls-fb-btn-primary" id="lsFbSubmit">提交反馈</button>
      </div>
    </div>
  `;

  document.body.appendChild(backdropEl);

  const nickInput = backdropEl.querySelector('#lsFbNickname');
  const contactInput = backdropEl.querySelector('#lsFbContact');
  const contentInput = backdropEl.querySelector('#lsFbContent');
  const snapCheckbox = backdropEl.querySelector('#lsFbAttachSnap');
  const statusEl = backdropEl.querySelector('#lsFbStatus');
  const fallbackRow = backdropEl.querySelector('#lsFbFallbackRow');
  const submitBtn = backdropEl.querySelector('#lsFbSubmit');
  const copyBtn = backdropEl.querySelector('#lsFbCopyBtn');

  nickInput.value = savedNick;
  contactInput.value = savedContact;

  // 阻止输入时按键穿透给游戏主键盘监听（WASD/E/B/M/Space 等）
  backdropEl.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      closeFeedbackModal();
      return;
    }
    e.stopPropagation();
  });
  backdropEl.addEventListener('keyup', (e) => e.stopPropagation());
  backdropEl.addEventListener('keypress', (e) => e.stopPropagation());

  backdropEl.addEventListener('click', (e) => {
    if (e.target === backdropEl) closeFeedbackModal();
  });
  backdropEl.querySelector('#lsFbClose').addEventListener('click', closeFeedbackModal);
  backdropEl.querySelector('#lsFbCancel').addEventListener('click', closeFeedbackModal);

  backdropEl.querySelector('#lsFbCats').addEventListener('click', (e) => {
    const btn = e.target.closest('.ls-fb-cat-btn');
    if (!btn) return;
    selectedCategory = btn.dataset.cat || 'bug';
    backdropEl.querySelectorAll('.ls-fb-cat-btn').forEach((el) => {
      el.classList.toggle('active', el.dataset.cat === selectedCategory);
    });
  });

  const RATING_TEXTS = {
    1: '1 星 · 急需大修',
    2: '2 星 · 有些卡手',
    3: '3 星 · 尚可，还有潜力',
    4: '4 星 · 挺好玩！',
    5: '5 星 · 很上头！',
  };
  const renderStars = () => {
    backdropEl.querySelectorAll('.ls-fb-star').forEach((btn) => {
      const n = Number(btn.dataset.star || 0);
      btn.classList.toggle('lit', n <= selectedRating);
    });
    const txt = backdropEl.querySelector('#lsFbRatingText');
    if (txt) txt.textContent = RATING_TEXTS[selectedRating] || `${selectedRating} 星`;
  };
  backdropEl.querySelector('#lsFbStars').addEventListener('click', (e) => {
    const btn = e.target.closest('.ls-fb-star');
    if (!btn) return;
    selectedRating = Number(btn.dataset.star || 5);
    renderStars();
  });
  renderStars();

  let lastPayload = null;
  copyBtn.addEventListener('click', async () => {
    if (!lastPayload) return;
    const text = buildPlainTextReport(lastPayload);
    const ok = await copyTextSafe(text);
    if (ok) {
      showFeedbackToast('已复制完整反馈报告，直接粘贴发给开发者即可！');
      closeFeedbackModal();
    } else {
      statusEl.className = 'ls-fb-status show warn';
      statusEl.textContent = '浏览器拒绝自动复制，请手动截图或复制上方输入框内容。';
    }
  });

  submitBtn.addEventListener('click', async () => {
    const content = contentInput.value.trim();
    if (!content) {
      statusEl.className = 'ls-fb-status show warn';
      statusEl.textContent = '请先写下你的体验、建议或遇到的问题再提交哦！';
      contentInput.focus();
      return;
    }

    const nickname = nickInput.value.trim() || '匿名道友';
    const contact = contactInput.value.trim();
    try {
      if (nickInput.value.trim()) localStorage.setItem(NICKNAME_KEY, nickInput.value.trim());
      localStorage.setItem(CONTACT_KEY, contact);
    } catch (_) {}

    const snapshot = snapCheckbox.checked ? collectGameSnapshot() : null;
    const payload = {
      nickname,
      category: selectedCategory,
      rating: selectedRating,
      content,
      contact,
      snapshot,
    };
    lastPayload = payload;

    submitBtn.disabled = true;
    submitBtn.textContent = '提交中...';
    statusEl.className = 'ls-fb-status';
    fallbackRow.classList.remove('show');

    try {
      const headers = { 'Content-Type': 'application/json' };
      const pid = getPlayerIdSafe();
      if (pid) headers['X-Player-Id'] = pid;

      const res = await fetch('/api/feedback', {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });

      let data = {};
      try {
        data = await res.json();
      } catch (_) {}

      if (res.ok && data.ok && data.id && (!data.staticHost || data.persisted === true)) {
        contentInput.value = '';
        closeFeedbackModal();
        showFeedbackToast('感谢道友谏言，已送达开发者后台！');
        return;
      }

      if (data.staticHost || res.status === 404 || res.status === 405 || res.status === 501) {
        statusEl.className = 'ls-fb-status show info';
        statusEl.textContent = '当前环境为纯静态托管（未检测到反馈后端），可一键复制完整报告直接发给开发者：';
        fallbackRow.classList.add('show');
      } else {
        statusEl.className = 'ls-fb-status show warn';
        statusEl.textContent = data.error || `提交失败 (HTTP ${res.status})，你也可以点击下方一键复制文本发送给开发者。`;
        fallbackRow.classList.add('show');
      }
    } catch (_) {
      statusEl.className = 'ls-fb-status show info';
      statusEl.textContent = '当前无法连接到反馈接口（可能是纯静态页面或网络波动），可一键复制报告发给开发者：';
      fallbackRow.classList.add('show');
    } finally {
      submitBtn.disabled = false;
      submitBtn.textContent = '提交反馈';
    }
  });

  return backdropEl;
}

function refreshSnapshotPreview() {
  if (!backdropEl) return;
  const el = backdropEl.querySelector('#lsFbSnapPreview');
  if (!el) return;
  const snap = collectGameSnapshot();
  const baseLine = `状态: ${snap.eraName} · ${snap.realmName} · ${snap.cosmosName} · 位置 ${snap.playerPos} · ${snap.fps} FPS · ${snap.viewport}`;
  el.textContent = '';
  const div1 = document.createElement('div');
  div1.textContent = baseLine;
  el.appendChild(div1);

  if (snap.recentErrors.length > 0) {
    const divErr = document.createElement('div');
    divErr.className = 'ls-fb-snap-err';
    const latest = snap.recentErrors[snap.recentErrors.length - 1];
    divErr.textContent = `已自动捕获 ${snap.recentErrors.length} 条运行报错（最新：[${latest.time}] ${latest.message.slice(0, 80)}）`;
    el.appendChild(divErr);
  }
}

export function openFeedbackModal(defaultCat = null) {
  injectStyles();
  const modal = ensureModal();
  if (defaultCat && CATEGORIES.some((c) => c.id === defaultCat)) {
    selectedCategory = defaultCat;
    modal.querySelectorAll('.ls-fb-cat-btn').forEach((el) => {
      el.classList.toggle('active', el.dataset.cat === selectedCategory);
    });
  }
  const statusEl = modal.querySelector('#lsFbStatus');
  const fallbackRow = modal.querySelector('#lsFbFallbackRow');
  if (statusEl) statusEl.className = 'ls-fb-status';
  if (fallbackRow) fallbackRow.classList.remove('show');
  refreshSnapshotPreview();
  modal.classList.remove('hidden');
  const contentInput = modal.querySelector('#lsFbContent');
  setTimeout(() => contentInput && contentInput.focus(), 40);
}

export function closeFeedbackModal() {
  if (backdropEl) {
    backdropEl.classList.add('hidden');
  }
}

function mountFloatingPill() {
  if (typeof document === 'undefined' || pillEl) return;
  injectStyles();
  pillEl = document.createElement('button');
  pillEl.id = 'btnFeedbackFloating';
  pillEl.type = 'button';
  pillEl.className = 'ls-fb-pill on-title';
  pillEl.title = '向开发者提交试玩建议或 BUG 反馈';
  pillEl.innerHTML = `<span style="display:inline-flex;align-items:center;">${FB_NOTE_SVG}提意见</span><span class="ls-fb-err-dot" title="已捕获运行报错"></span>`;
  pillEl.addEventListener('click', () => openFeedbackModal());
  document.body.appendChild(pillEl);

  syncPillPosition();
  const topRightHud = document.getElementById('topRightHud');
  if (topRightHud && typeof MutationObserver !== 'undefined') {
    const obs = new MutationObserver(syncPillPosition);
    obs.observe(topRightHud, { attributes: true, attributeFilter: ['class'] });
  }
  setInterval(syncPillPosition, 2000);
}

if (typeof window !== 'undefined') {
  window.openFeedbackModal = openFeedbackModal;
  window.closeFeedbackModal = closeFeedbackModal;
  window.collectFeedbackSnapshot = collectGameSnapshot;

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountFloatingPill);
  } else {
    mountFloatingPill();
  }
}
