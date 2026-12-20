// 灵枢纪元：万象宗门 — 12 秒水墨像素电影感开场序章（可按 Esc / 空格 / 点击随时跳过）
import { getPortraitDataUrl } from './portraits.js';

let activePrologue = null;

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

export function isPrologueActive() {
  return !!activePrologue;
}

export function skipOpeningPrologue() {
  if (activePrologue) activePrologue.finish(true);
}

/**
 * 播放 12 秒水墨像素开场序章。
 * @param {object} game - LingShuGame 实例
 * @param {Function|null} onDone - 播放完成或跳过时的单次回调
 * @param {object} opts - { duration?: number }
 */
export function playOpeningPrologue(game, onDone = null, opts = {}) {
  if (activePrologue) {
    activePrologue.finish(true);
  }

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
    // 0.35s 之后任意点击即可跳过，避免与启动按钮点击同帧误跳过
    if (t >= 0.35) finish();
  });
  window.addEventListener('keydown', onKeyDown, true);
  window.addEventListener('resize', resize);

  const drawCampfireScene = (alpha, localT) => {
    if (alpha <= 0.01) return;
    ctx.save();
    ctx.globalAlpha = alpha;

    // 远山青墨剪影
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

    // 荒原地面
    ctx.fillStyle = '#14110d';
    ctx.fillRect(0, Math.round(H * 0.74), W, Math.round(H * 0.26));

    // 几株风中像素灵竹剪影
    const bambooXs = [W * 0.16, W * 0.21, W * 0.78, W * 0.84];
    for (let i = 0; i < bambooXs.length; i++) {
      const bx = Math.round(bambooXs[i]);
      const sway = Math.round(Math.sin(localT * 1.8 + i) * 3);
      ctx.fillStyle = '#1b352c';
      for (let seg = 0; seg < 7; seg++) {
        ctx.fillRect(bx + Math.round(sway * seg * 0.18), Math.round(H * 0.74 - seg * 18), 4, 15);
      }
    }

    // 中心荒原残火与暖金光晕池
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

    // 石圈与交叉焦木
    ctx.fillStyle = '#475569';
    for (let i = -3; i <= 3; i++) {
      ctx.fillRect(fx + i * 7 - 2, fy + 4 + (Math.abs(i) === 3 ? -2 : 0), 5, 4);
    }
    ctx.fillStyle = '#5c3a21';
    ctx.fillRect(fx - 12, fy, 24, 5);
    ctx.fillStyle = '#3b2413';
    ctx.fillRect(fx - 8, fy - 2, 16, 4);

    // 跳动的像素三层火焰
    const flick = Math.round(Math.sin(localT * 11) * 3);
    ctx.fillStyle = '#ea580c';
    ctx.fillRect(fx - 10, fy - 14 - Math.abs(flick), 20, 15 + Math.abs(flick));
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(fx - 7, fy - 20 - flick, 14, 16 + flick);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(fx - 4, fy - 13, 8, 10);

    // 暖橘与灵青火星升腾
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

    // 节点轻音效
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

    // 淡出幕尾（10.4s -> 12.0s 平滑融入实机首帧）
    const endFade = t > (TOTAL_DUR - 1.6) ? Math.max(0, (TOTAL_DUR - t) / 1.6) : 1;
    overlay.style.opacity = String(endFade);

    // 天幕渐变背景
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

    // 星尘
    for (const st of stars) {
      const tw = 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(t * 2.2 + st.ph));
      ctx.fillStyle = `rgba(226, 232, 240, ${tw.toFixed(2)})`;
      ctx.fillRect(Math.round(st.x), Math.round(st.y), st.s, st.s);
    }

    // Beat 1 (0–4.4s): 旧世万家霓虹灯火逐盏熄灭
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

    // Beat 2 (3.3–7.0s): 天陨星火 · 灵脉复苏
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
      // 灵脉青金粒子自大地升腾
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

    // Beat 3 & 4 (6.0–12.0s): 荒原残火与竹林渐显
    if (t >= 5.8) {
      const campAlpha = Math.min(1, (t - 5.8) / 1.3);
      drawCampfireScene(campAlpha, t - 5.8);
    }

    // 文案与云渺立绘编排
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
