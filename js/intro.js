// 灵枢纪元：万象宗门 — 开局 0.5s 直进实战极简水墨标题 + 可选 12 秒水墨像素序章回看
// 默认「开始游戏」绝不锁屏、不弹长篇文字墙：直接落地地图可操作，仅在屏幕中上方轻现 1.8 秒水墨淡入标题后自动散去；
// 同时完整保留 openPrologueReplay(game) 供玩家在标题页或设置内随时主动回看完整 12 秒电影感开场序章。

import { getPortraitDataUrl } from './portraits.js';

let activePrologue = null;
let activeQuickBanner = null;

const QUICK_BANNER_CSS = `
.ls-quick-title-banner{
  position:fixed;left:50%;top:15vh;transform:translate(-50%,-8px);z-index:8400;
  pointer-events:none;user-select:none;text-align:center;
  padding:14px 38px 13px;min-width:300px;max-width:86vw;
  font-family:var(--font-cn,var(--font-serif,"Noto Serif SC","Songti SC","SimSun",serif));
  background:radial-gradient(ellipse at 50% 50%,rgba(14,18,22,.82) 0%,rgba(14,18,22,.52) 62%,rgba(14,18,22,0) 100%);
  opacity:0;animation:lsQuickTitleFade var(--ls-qt-dur,1.8s) cubic-bezier(.22,.61,.36,1) forwards;
}
.ls-quick-title-eyebrow{
  font-size:11px;letter-spacing:6px;color:#8ef0d8;opacity:.88;margin-bottom:4px;
  text-shadow:0 1px 4px rgba(0,0,0,.85);
}
.ls-quick-title-main{
  font-size:clamp(22px,3.2vw,32px);font-weight:900;letter-spacing:6px;color:#fbe6b2;
  text-shadow:0 2px 0 #1b1008,0 0 18px rgba(251,191,36,.42),0 4px 16px rgba(0,0,0,.85);
  white-space:nowrap;
}
.ls-quick-title-rule{
  width:180px;height:2px;margin:7px auto 6px;
  background:linear-gradient(90deg,transparent 0%,#d8a24a 28%,#fef08a 50%,#d8a24a 72%,transparent 100%);
}
.ls-quick-title-sub{
  font-size:12px;letter-spacing:2.5px;color:rgba(241,245,249,.86);
  text-shadow:0 1px 6px rgba(0,0,0,.92);
}
@keyframes lsQuickTitleFade{
  0%{opacity:0;transform:translate(-50%,-12px) scale(.97);}
  17%{opacity:1;transform:translate(-50%,0) scale(1);}
  72%{opacity:1;transform:translate(-50%,0) scale(1);}
  100%{opacity:0;transform:translate(-50%,-6px) scale(1.01);}
}
`;

function ensureQuickBannerStyle() {
  if (typeof document === 'undefined' || document.getElementById('ls-quick-intro-style')) return;
  const st = document.createElement('style');
  st.id = 'ls-quick-intro-style';
  st.textContent = QUICK_BANNER_CSS;
  document.head.appendChild(st);
}

function dismissQuickBanner() {
  if (!activeQuickBanner) return;
  const cur = activeQuickBanner;
  activeQuickBanner = null;
  if (cur.doneTimer) clearTimeout(cur.doneTimer);
  if (cur.removeTimer) clearTimeout(cur.removeTimer);
  try { cur.el?.remove(); } catch (_) {}
}

function buildSkyline(w, h) {
  const towers = [];
  let x = -12;
  let idx = 0;
  while (x < w + 24) {
    const tw = 26 + ((idx * 37) % 42);
    const th = Math.round(h * (0.20 + ((idx * 29) % 28) / 100));
    const wins = [];
    const cols = Math.max(2, Math.floor((tw - 8) / 8));
    const rows = Math.max(3, Math.floor((th - 16) / 11));
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const hash = ((idx + 1) * 73 + r * 19 + c * 41) % 100;
        if (hash < 62) {
          wins.push({
            rx: 5 + c * 8,
            ry: 10 + r * 11,
            col: hash % 3 === 0 ? '#38f9d7' : (hash % 3 === 1 ? '#fbbf24' : '#f472b6'),
            extinguishAt: 0.35 + ((hash * 31 + r * 7 + c * 13) % 100) / 100 * 3.1,
          });
        }
      }
    }
    towers.push({ x, w: tw, h: th, wins });
    x += tw - 3;
    idx++;
  }
  return towers;
}

function buildStars(count, w, h) {
  const stars = [];
  for (let i = 0; i < count; i++) {
    stars.push({
      x: ((i * 197 + 53) % 1000) / 1000 * w,
      y: ((i * 313 + 29) % 1000) / 1000 * (h * 0.65),
      s: i % 5 === 0 ? 3 : 2,
      ph: (i * 1.37) % (Math.PI * 2),
    });
  }
  return stars;
}

function buildSparks(count) {
  const arr = [];
  for (let i = 0; i < count; i++) {
    arr.push({
      seed: i * 1.73,
      ox: ((i * 47) % 44) - 22,
      speed: 22 + (i % 7) * 9,
      size: i % 3 === 0 ? 3 : 2,
      col: i % 4 === 0 ? '#fde047' : (i % 2 === 0 ? '#fb923c' : '#57c4ad'),
    });
  }
  return arr;
}

/** 仅当全屏 12 秒序章回看正在播映时返回 true；默认开局极简浮标绝不阻塞模拟与操作。 */
export function isPrologueActive() {
  return !!activePrologue;
}

/** 跳过并清理当前正在播映的全屏序章或极简浮标。 */
export function skipOpeningPrologue() {
  if (activePrologue) activePrologue.finish(true);
  dismissQuickBanner();
}

/**
 * 极简非阻塞水墨淡入开场标题（0.5s 内即刻可操作，1.8s 后自动散去，零锁屏、零文字墙）。
 * @param {object|null} game - LingShuGame 实例
 * @param {object} [opts] - { title?, subtitle?, eyebrow?, durationMs? }
 */
export function showQuickTitleBanner(game = null, opts = {}) {
  dismissQuickBanner();
  if (typeof document === 'undefined' || !document.body) return { skip: () => {} };
  ensureQuickBannerStyle();

  const durMs = Math.max(900, Math.min(3500, Number(opts.durationMs) || 1800));
  const titleText = String(opts.title || '灵枢纪元 · 残火初醒');
  const eyebrowText = String(opts.eyebrow || '✦ 灵 枢 历 元 年 ✦');
  const subText = String(opts.subtitle || 'WASD 移动 · 左键挥剑砍箱 · 空格闪避');

  const el = document.createElement('div');
  el.id = 'lsQuickTitleBanner';
  el.className = 'ls-quick-title-banner';
  el.style.setProperty('--ls-qt-dur', `${(durMs / 1000).toFixed(2)}s`);
  el.setAttribute('aria-live', 'polite');

  const eye = document.createElement('div');
  eye.className = 'ls-quick-title-eyebrow';
  eye.textContent = eyebrowText;
  const main = document.createElement('div');
  main.className = 'ls-quick-title-main';
  main.textContent = titleText;
  const rule = document.createElement('div');
  rule.className = 'ls-quick-title-rule';
  const sub = document.createElement('div');
  sub.className = 'ls-quick-title-sub';
  sub.textContent = subText;

  el.appendChild(eye);
  el.appendChild(main);
  el.appendChild(rule);
  el.appendChild(sub);
  document.body.appendChild(el);

  try { game?.audio?.play?.('gong'); } catch (_) {}

  const entry = {
    el,
    doneTimer: null,
    removeTimer: setTimeout(() => {
      if (activeQuickBanner === entry) dismissQuickBanner();
    }, durMs + 60),
  };
  activeQuickBanner = entry;
  return { skip: () => dismissQuickBanner() };
}

/**
 * 完整 12 秒水墨像素电影感开场序章（供标题页/设置/调试台主动回看，可按 Esc / 空格 / 点击随时跳过）。
 * @param {object} game - LingShuGame 实例
 * @param {Function|null} [onDone] - 播放完成或跳过时的单次回调
 * @param {object} [opts] - { duration?: number }
 */
export function openPrologueReplay(game, onDone = null, opts = {}) {
  if (activePrologue) {
    activePrologue.finish(true);
  }
  dismissQuickBanner();

  const TOTAL_DUR = Number.isFinite(opts.duration) && opts.duration > 2 ? opts.duration : 12.0;
  const reducedFlash = !!game?.a11y?.reducedFlash;

  const overlay = document.createElement('div');
  overlay.id = 'lsIntroOverlay';
  overlay.className = 'ls-intro-overlay';

  const canvas = document.createElement('canvas');
  canvas.className = 'ls-intro-canvas';
  overlay.appendChild(canvas);

  const stage = document.createElement('div');
  stage.className = 'ls-intro-stage';

  const portraitWrap = document.createElement('div');
  portraitWrap.className = 'ls-intro-portrait-wrap';
  const portraitUrl = (() => {
    try { return getPortraitDataUrl('taixu_fairy'); } catch (_) { return ''; }
  })();
  portraitWrap.innerHTML = `
    <div class="ls-intro-portrait-frame">
      ${portraitUrl ? `<img src="${portraitUrl}" alt="太虚仙子·云渺" draggable="false" />` : '<span>🌙</span>'}
    </div>
    <div class="ls-intro-speaker">太虚仙子 · 云渺</div>
  `;
  stage.appendChild(portraitWrap);

  const captionBox = document.createElement('div');
  captionBox.className = 'ls-intro-caption';
  stage.appendChild(captionBox);

  const subCaption = document.createElement('div');
  subCaption.className = 'ls-intro-subcaption';
  stage.appendChild(subCaption);

  overlay.appendChild(stage);

  const progTrack = document.createElement('div');
  progTrack.className = 'ls-intro-progress';
  const progFill = document.createElement('div');
  progFill.className = 'ls-intro-progress-fill';
  progTrack.appendChild(progFill);
  overlay.appendChild(progTrack);

  const skipBtn = document.createElement('button');
  skipBtn.type = 'button';
  skipBtn.id = 'btnSkipIntroPrologue';
  skipBtn.className = 'ls-intro-skip';
  skipBtn.textContent = '跳过序章 [Esc / 空格 / 点击]';
  overlay.appendChild(skipBtn);

  document.body.appendChild(overlay);

  const ctx = canvas.getContext('2d');
  let W = 0, H = 0;
  let towers = [];
  let stars = [];
  const sparks = buildSparks(34);

  const resize = () => {
    W = canvas.width = window.innerWidth || 1280;
    H = canvas.height = window.innerHeight || 720;
    ctx.imageSmoothingEnabled = false;
    towers = buildSkyline(W, H);
    stars = buildStars(64, W, H);
  };
  resize();

  let t = 0;
  let lastNow = performance.now();
  let rafId = null;
  let finished = false;
  let beatAudioPlayed = [false, false, false];

  const finish = () => {
    if (finished) return;
    finished = true;
    if (rafId !== null) cancelAnimationFrame(rafId);
    window.removeEventListener('resize', resize);
    window.removeEventListener('keydown', onKeyDown, true);
    overlay.remove();
    if (activePrologue && activePrologue.overlay === overlay) {
      activePrologue = null;
    }
    if (typeof onDone === 'function') {
      try { onDone(); } catch (_) {}
    }
  };

  const onKeyDown = (e) => {
    if (e.code === 'Escape' || e.code === 'Space' || e.code === 'Enter') {
      e.preventDefault();
      e.stopImmediatePropagation();
      finish();
    }
  };

  skipBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    finish();
  });
  overlay.addEventListener('click', () => {
    if (t >= 0.35) finish();
  });
  window.addEventListener('keydown', onKeyDown, true);
  window.addEventListener('resize', resize);

  const drawCampfireScene = (alpha, localT) => {
    if (alpha <= 0.01) return;
    ctx.save();
    ctx.globalAlpha = alpha;

    ctx.fillStyle = '#0e171b';
    ctx.beginPath();
    ctx.moveTo(0, H * 0.72);
    for (let x = 0; x <= W; x += 64) {
      const ridge = Math.sin(x * 0.0055) * 34 + Math.cos(x * 0.013) * 16;
      ctx.lineTo(x, H * 0.64 + ridge);
    }
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#14110d';
    ctx.fillRect(0, Math.round(H * 0.74), W, Math.round(H * 0.26));

    const bambooXs = [W * 0.16, W * 0.21, W * 0.78, W * 0.84];
    for (let i = 0; i < bambooXs.length; i++) {
      const bx = Math.round(bambooXs[i]);
      const sway = Math.round(Math.sin(localT * 1.8 + i) * 3);
      ctx.fillStyle = '#1b352c';
      for (let seg = 0; seg < 7; seg++) {
        ctx.fillRect(bx + Math.round(sway * seg * 0.18), Math.round(H * 0.74 - seg * 18), 4, 15);
      }
    }

    const fx = Math.round(W * 0.5);
    const fy = Math.round(H * 0.76);
    const pulse = reducedFlash ? 1 : (0.94 + Math.sin(localT * 7.5) * 0.06);
    const glowR = Math.round(170 * pulse);
    const grad = ctx.createRadialGradient(fx, fy - 8, 8, fx, fy - 8, glowR);
    grad.addColorStop(0, 'rgba(255, 214, 102, 0.52)');
    grad.addColorStop(0.42, 'rgba(249, 115, 22, 0.20)');
    grad.addColorStop(1, 'rgba(249, 115, 22, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(fx - glowR, fy - glowR, glowR * 2, glowR * 2);

    ctx.fillStyle = '#475569';
    for (let i = -3; i <= 3; i++) {
      ctx.fillRect(fx + i * 7 - 2, fy + 4 + (Math.abs(i) === 3 ? -2 : 0), 5, 4);
    }
    ctx.fillStyle = '#5c3a21';
    ctx.fillRect(fx - 12, fy, 24, 5);
    ctx.fillStyle = '#3b2413';
    ctx.fillRect(fx - 8, fy - 2, 16, 4);

    const flick = Math.round(Math.sin(localT * 11) * 3);
    ctx.fillStyle = '#ea580c';
    ctx.fillRect(fx - 10, fy - 14 - Math.abs(flick), 20, 15 + Math.abs(flick));
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(fx - 7, fy - 20 - flick, 14, 16 + flick);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(fx - 4, fy - 13, 8, 10);

    for (const sp of sparks) {
      const cycle = (localT * sp.speed + sp.seed * 24) % 210;
      const sx = Math.round(fx + sp.ox + Math.sin(localT * 2.4 + sp.seed) * 14);
      const sy = Math.round(fy - 12 - cycle);
      const a = Math.max(0, 1 - cycle / 210);
      ctx.fillStyle = sp.col;
      ctx.globalAlpha = alpha * a * 0.85;
      ctx.fillRect(sx, sy, sp.size, sp.size);
    }
    ctx.restore();
  };

  const renderFrame = (now) => {
    if (finished) return;
    const dt = Math.min(0.05, Math.max(0, (now - lastNow) / 1000));
    lastNow = now;
    t += dt;

    const progress = Math.min(1, t / TOTAL_DUR);
    progFill.style.width = `${(progress * 100).toFixed(2)}%`;

    if (!beatAudioPlayed[0] && t >= 0.15) {
      beatAudioPlayed[0] = true;
      try { game?.audio?.play?.('magic'); } catch (_) {}
    }
    if (!beatAudioPlayed[1] && t >= 3.6) {
      beatAudioPlayed[1] = true;
      try { game?.audio?.play?.('realm_portal'); } catch (_) {}
    }
    if (!beatAudioPlayed[2] && t >= 6.8) {
      beatAudioPlayed[2] = true;
      try { game?.audio?.play?.('gong'); } catch (_) {}
    }

    const endFade = t > (TOTAL_DUR - 1.6) ? Math.max(0, (TOTAL_DUR - t) / 1.6) : 1;
    overlay.style.opacity = String(endFade);

    const skyGrad = ctx.createLinearGradient(0, 0, 0, H);
    if (t < 6.8) {
      skyGrad.addColorStop(0, '#05070c');
      skyGrad.addColorStop(0.65, '#0b1019');
      skyGrad.addColorStop(1, '#12151f');
    } else {
      const k = Math.min(1, (t - 6.8) / 3.4);
      skyGrad.addColorStop(0, '#070a12');
      skyGrad.addColorStop(0.58, k > 0.5 ? '#161b24' : '#0f131d');
      skyGrad.addColorStop(1, '#1e1610');
    }
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, W, H);

    for (const st of stars) {
      const tw = 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(t * 2.2 + st.ph));
      ctx.fillStyle = `rgba(226, 232, 240, ${tw.toFixed(2)})`;
      ctx.fillRect(Math.round(st.x), Math.round(st.y), st.s, st.s);
    }

    if (t < 4.8) {
      const cityAlpha = t < 3.6 ? 1 : Math.max(0, 1 - (t - 3.6) / 1.2);
      ctx.save();
      ctx.globalAlpha = cityAlpha;
      const baseY = Math.round(H * 0.80);
      ctx.fillStyle = '#07090f';
      ctx.fillRect(0, baseY, W, H - baseY);
      for (const tw of towers) {
        const ty = baseY - tw.h;
        ctx.fillStyle = '#0d121d';
        ctx.fillRect(tw.x, ty, tw.w, tw.h);
        ctx.fillStyle = '#182133';
        ctx.fillRect(tw.x, ty, tw.w, 2);
        for (const win of tw.wins) {
          if (t < win.extinguishAt) {
            const flicker = (win.extinguishAt - t < 0.22 && !reducedFlash)
              ? (((Math.floor(t * 30) % 2) === 0) ? 0.3 : 1)
              : 0.9;
            ctx.fillStyle = win.col;
            ctx.globalAlpha = cityAlpha * flicker;
            ctx.fillRect(tw.x + win.rx, ty + win.ry, 4, 5);
          } else {
            ctx.fillStyle = '#131926';
            ctx.globalAlpha = cityAlpha * 0.7;
            ctx.fillRect(tw.x + win.rx, ty + win.ry, 4, 5);
          }
        }
        ctx.globalAlpha = cityAlpha;
      }
      ctx.restore();
    }

    if (t >= 3.3 && t < 7.2) {
      const mLocal = t - 3.3;
      const meteors = [
        { delay: 0.0, x0: W * 0.78, y0: -20, dx: -320, dy: 240, col: '#38f9d7' },
        { delay: 0.55, x0: W * 0.62, y0: -30, dx: -290, dy: 250, col: '#fde047' },
        { delay: 1.15, x0: W * 0.90, y0: 20, dx: -360, dy: 230, col: '#c084fc' },
        { delay: 1.75, x0: W * 0.50, y0: -20, dx: -260, dy: 240, col: '#57c4ad' },
      ];
      for (const m of meteors) {
        const mt = mLocal - m.delay;
        if (mt < 0 || mt > 1.7) continue;
        const p = Math.min(1, mt / 1.35);
        const mx = m.x0 + m.dx * p;
        const my = m.y0 + m.dy * p;
        const tailFade = Math.max(0, 1 - Math.max(0, mt - 1.1) / 0.6);
        ctx.save();
        ctx.globalAlpha = tailFade;
        ctx.strokeStyle = m.col;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(mx, my);
        ctx.lineTo(mx - m.dx * 0.24, my - m.dy * 0.24);
        ctx.stroke();
        ctx.fillStyle = '#fff';
        ctx.fillRect(Math.round(mx - 3), Math.round(my - 3), 6, 6);
        ctx.restore();
      }
      const qiAlpha = Math.min(1, mLocal / 1.2) * (t < 6.4 ? 1 : Math.max(0, (7.2 - t) / 0.8));
      ctx.save();
      for (let i = 0; i < 28; i++) {
        const qx = ((i * 89 + 31) % 100) / 100 * W;
        const qy = H - ((mLocal * (48 + (i % 5) * 14) + i * 37) % (H * 0.78));
        ctx.fillStyle = i % 2 === 0 ? '#57c4ad' : '#e6bc66';
        ctx.globalAlpha = qiAlpha * 0.65;
        ctx.fillRect(Math.round(qx), Math.round(qy), 3, 3);
      }
      ctx.restore();
    }

    if (t >= 5.8) {
      const campAlpha = Math.min(1, (t - 5.8) / 1.3);
      drawCampfireScene(campAlpha, t - 5.8);
    }

    if (t < 3.5) {
      portraitWrap.classList.remove('visible');
      captionBox.textContent = '旧纪元的万家霓虹，在一夜之间逐盏熄灭。';
      subCaption.textContent = '芯片文明倾覆，余烬漫天';
      captionBox.style.opacity = String(Math.min(1, t / 0.7) * (t > 2.9 ? Math.max(0, (3.5 - t) / 0.6) : 1));
      subCaption.style.opacity = captionBox.style.opacity;
    } else if (t < 6.8) {
      portraitWrap.classList.remove('visible');
      const lt = t - 3.5;
      captionBox.textContent = '天陨星火，灵脉重醒；枯土之下，尚存一线生机。';
      subCaption.textContent = '灵枢历元年 · 灵竹青原';
      captionBox.style.opacity = String(Math.min(1, lt / 0.7) * (lt > 2.7 ? Math.max(0, (3.3 - lt) / 0.6) : 1));
      subCaption.style.opacity = captionBox.style.opacity;
    } else {
      portraitWrap.classList.add('visible');
      const lt = t - 6.8;
      const fullQuote = '「旧世已灭，替后来的人，留一盏灯。」';
      const shownLen = Math.min(fullQuote.length, Math.floor(lt * 10.5));
      captionBox.textContent = fullQuote.slice(0, Math.max(1, shownLen));
      subCaption.textContent = '一粒灵稻 · 一簇残火 · 万象宗门由此启程';
      captionBox.style.opacity = String(Math.min(1, lt / 0.5));
      subCaption.style.opacity = String(Math.min(1, Math.max(0, (lt - 1.1) / 0.8)));
    }

    if (t >= TOTAL_DUR) {
      finish();
      return;
    }
    rafId = requestAnimationFrame(renderFrame);
  };

  activePrologue = { overlay, finish };
  rafId = requestAnimationFrame(renderFrame);
  return { skip: finish };
}

/**
 * 开局入口（v3.1.0 极速直进实战版）：
 * - 新开局进入地图（game.running === true 且未指定 opts.full / opts.replay）时：
 *   绝不锁屏、不播阻塞式 12 秒长片、不弹四页长文弹窗！直接 0.5s 内落地可玩，仅在画面中上方浮现 1.8s 极简水墨标题「灵枢纪元 · 残火初醒」后自然消散。
 * - 若在标题页主动点击观看序章（!game?.running）或显式传入 { full: true } / { replay: true }，则播放完整 12 秒电影感序章（亦等价于 openPrologueReplay）。
 */
export function playOpeningPrologue(game, onDone = null, opts = {}) {
  const wantFull = Boolean(opts?.full || opts?.replay || !game?.running);
  if (wantFull) {
    return openPrologueReplay(game, onDone, opts);
  }

  // 默认新开局：0 阻塞直进实战 + 1.8s 极简水墨标题浮现
  const handle = showQuickTitleBanner(game, {
    title: opts.title || '灵枢纪元 · 残火初醒',
    eyebrow: opts.eyebrow || `✦ ${game?.sectName || '太初天工宗'} · 启程 ✦`,
    subtitle: opts.subtitle || 'WASD 移动 · 左键挥剑砍箱 · 空格闪避',
    durationMs: Number.isFinite(opts.durationMs) ? opts.durationMs : 1800,
  });

  // 彻底拦截旧版阻塞式两页序章文字墙（openOpeningDialogue），改为一句极简行动提示；
  // 其他非阻塞回调（如外部 UI 同步/测试回调）在 0.5s 内正常回调。
  const isLegacyBlockingDialogue = typeof onDone === 'function' && onDone.name === 'openOpeningDialogue';
  if (isLegacyBlockingDialogue) {
    try {
      game?.toast?.('🔥 残火初醒！WASD 移动，左键挥剑开箱/播种，空格灵气闪避！', 'good');
    } catch (_) {}
  } else if (typeof onDone === 'function') {
    const cur = activeQuickBanner;
    const timer = setTimeout(() => {
      try { onDone(); } catch (_) {}
    }, 450);
    if (cur) cur.doneTimer = timer;
  }

  return handle;
}
