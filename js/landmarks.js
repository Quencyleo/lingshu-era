// 《灵枢纪元》九州奇观景致 + 驻地剧情 NPC + 终极大道主线「多元宇宙之主」
// ---------------------------------------------------------------------------------
// · 7 座高清像素奇观（离屏像素画布预渲染 · imageSmoothingEnabled=false · 2x 整数放大绘制）
// · 无状态程序化粒子：桃花飘落 / 剑冢符文 / 灵泉萤火 / 霓虹闪烁 / 冰晶微光 / 地火余烬 / 幽冥紫雾
// · 驻地剧情 NPC（太虚仙子·云渺 / 旧世机甲工匠·林霜）+ 国风立绘对话（./portraits.js 安全动态加载）
// · 终极大道六重天：残火初醒 → 开宗立派 → 筑基破境 → 天工兴邦 → 逐鹿星海 → 多元宇宙之主 → 永恒自由纪元
// ---------------------------------------------------------------------------------
import { TILE_SIZE, REALMS } from './config.js';
import { createDisciple } from './entities.js';
import * as World from './world.js';
import {
  getWonderSanctuarySummary,
  upgradeWonderSanctuary,
  triggerWonderRite,
  teleportToWonder,
} from './worldDepthAndAi.js';

// ============================== 立绘对话模块（安全动态加载） ==============================
let _portraits = null;
let _portraitsState = 'loading'; // 'loading' | 'ok' | 'fail'
const _portraitsPromise = import('./portraits.js')
  .then((m) => { _portraits = m; _portraitsState = 'ok'; return m; })
  .catch((err) => { _portraitsState = 'fail'; console.warn('[landmarks] portraits.js 未就绪，已降级为提示框对话：', err?.message || err); return null; });

function _stripText(s) {
  return String(Array.isArray(s) ? s.join(' ') : (s || '')).replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

// 剧情文本约定：'<br><br>' 分页（点击翻页），'<br>' 换行；其余标签剥离（对话框以纯文本 + pre-wrap 呈现）
function toPages(text) {
  if (Array.isArray(text)) return text.map((t) => toPages(t)).flat();
  return String(text ?? '')
    .split(/<br\s*\/?>\s*<br\s*\/?>/i)
    .map((pg) => pg.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').trim())
    .filter(Boolean);
}

function openDialogue(game, opts) {
  if (_portraitsState === 'loading') {
    _portraitsPromise.then(() => openDialogue(game, opts));
    return true;
  }
  const fn = _portraits?.openNpcDialogue;
  if (typeof fn === 'function') {
    try {
      const pages = toPages(opts?.text);
      fn(game, { ...opts, text: pages.length ? pages : ['……'] });
      return true;
    } catch (e) { console.warn('[landmarks] openNpcDialogue 出错，降级为提示：', e); }
  }
  // 降级：提示框 + 日志，并自动执行标记 auto 的首选项（如赐福领取）
  const plain = _stripText(opts?.text);
  game?.toast?.(`${opts?.name || '奇观'}：${plain.length > 64 ? plain.slice(0, 64) + '…' : plain}`, 'good');
  game?.addLog?.(`💬 【${opts?.name || '奇观'}】${plain}`, 'gold');
  const auto = (opts?.choices || []).find((c) => c && c.auto);
  if (auto) { try { auto.onClick?.(); } catch (e) { console.warn(e); } }
  return false;
}

function closeDialogue() {
  try { _portraits?.closeNpcDialogue?.(); } catch (_) {}
}

// 选项回调中衔接下一段对话（延迟一帧，避免与对话框自身的关闭逻辑竞争）
function chain(fn) {
  return () => setTimeout(() => { try { fn(); } catch (e) { console.warn(e); } }, 40);
}

// ============================== 像素绘制工具 ==============================
const SCALE = 2; // 奇观 2x 整数放大，保持像素锐利

function mk(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  return [c, g];
}

function rng(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 无状态伪随机（粒子用）
function h1(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function px(g, x, y, c, w = 1, h = 1) {
  if (!c) return;
  g.fillStyle = c;
  g.fillRect(Math.floor(x), Math.floor(y), w, h);
}

function rect(g, x, y, w, h, c) { px(g, x, y, c, w, h); }

function line(g, x0, y0, x1, y1, color, w = 1) {
  x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0), sx = x0 < x1 ? 1 : -1;
  const dy = -Math.abs(y1 - y0), sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  let i = 0;
  for (;;) {
    const c = typeof color === 'function' ? color(x0, y0, i++) : color;
    if (c) { g.fillStyle = c; g.fillRect(x0 - (w >> 1), y0 - (w >> 1), w, w); }
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
}

function ellipse(g, cx, cy, rx, ry, colorFn) {
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const nx = (x + 0.5 - cx) / rx;
      const ny = (y + 0.5 - cy) / ry;
      const d = nx * nx + ny * ny;
      if (d <= 1) {
        const c = typeof colorFn === 'function' ? colorFn(x, y, nx, ny, d) : colorFn;
        if (c) { g.fillStyle = c; g.fillRect(x, y, 1, 1); }
      }
    }
  }
}

function hexRgb(hex) {
  const h = hex.replace('#', '');
  const v = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
}

// 像素描边：为所有贴邻实心像素的透明像素补一圈深色轮廓
function outline(c, hex) {
  const g = c.getContext('2d');
  const w = c.width, h = c.height;
  const img = g.getImageData(0, 0, w, h);
  const d = img.data;
  const src = new Uint8ClampedArray(d);
  const [r, gg, b] = hexRgb(hex);
  const solid = (x, y) => x >= 0 && y >= 0 && x < w && y < h && src[(y * w + x) * 4 + 3] >= 160;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (src[i + 3] >= 100) continue;
      if (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1)) {
        d[i] = r; d[i + 1] = gg; d[i + 2] = b; d[i + 3] = 255;
      }
    }
  }
  g.putImageData(img, 0, 0);
}

function softShadow(g, cx, cy, rx, ry, color = 'rgba(8,10,14,0.30)') {
  ellipse(g, cx, cy, rx, ry, color);
}

// ============================== 奇观像素画 ==============================

// 1) 千年灵桃古树 (64×64)
function buildPeachTree() {
  const [c, g] = mk(64, 64);
  const r = rng(1101);
  softShadow(g, 32, 59, 27, 4.5);

  // 盘根虬结
  const bark = (x, y) => { const v = r(); return v < 0.15 ? '#3a2214' : v < 0.55 ? '#6b4329' : '#7d5133'; };
  line(g, 29, 56, 17, 61, bark, 3);
  line(g, 35, 56, 47, 61, bark, 3);
  line(g, 31, 57, 25, 62, bark, 2);
  line(g, 33, 57, 39, 62, bark, 2);

  // 古树主干（基部宽、蜿蜒向上）
  for (let y = 30; y <= 59; y++) {
    const hw = 3.2 + (y - 30) * 0.17;
    const cx = 32 + Math.sin(y * 0.24) * 1.6;
    for (let x = Math.floor(cx - hw); x <= Math.ceil(cx + hw); x++) {
      const t = (x - (cx - hw)) / (2 * hw);
      let col = t < 0.22 ? '#9a6a45' : t < 0.68 ? '#6b4329' : '#432818';
      if (r() < 0.13) col = '#2f1b10';
      px(g, x, y, col);
    }
  }
  // 树洞与年轮疤
  ellipse(g, 31, 47, 1.6, 2.4, '#1c0f08');
  px(g, 34, 40, '#2f1b10'); px(g, 34, 41, '#2f1b10'); px(g, 29, 37, '#9a6a45');

  // 枝桠
  const branch = (x, y) => (r() < 0.3 ? '#432818' : '#6b4329');
  line(g, 31, 38, 15, 26, branch, 3);
  line(g, 33, 36, 49, 24, branch, 3);
  line(g, 32, 34, 30, 16, branch, 2);
  line(g, 22, 31, 12, 33, branch, 2);
  line(g, 42, 30, 53, 32, branch, 2);

  // 粉霞树冠（后层暗 → 前层亮，左上受光）
  const blobs = [
    [32, 24, 15, 11, -0.25], [15, 28, 10, 8, -0.15], [49, 28, 10, 8, -0.15],
    [22, 16, 11, 9, 0.05], [42, 16, 11, 9, 0.05], [32, 11, 11, 8, 0.15],
    [20, 30, 8, 6, 0.0], [44, 31, 8, 6, 0.0], [32, 30, 10, 6, 0.08],
  ];
  for (const [bx, by, rx, ry, bias] of blobs) {
    ellipse(g, bx, by, rx, ry, (x, y, nx, ny) => {
      const l = -(nx * 0.55 + ny * 0.85) * 0.6 + bias + (r() - 0.5) * 0.35;
      if (l > 0.5) return '#fde2ef';
      if (l > 0.18) return '#f9a8d4';
      if (l > -0.22) return '#f472b6';
      if (l > -0.55) return '#db2777';
      return '#9d174d';
    });
  }
  // 桃花簇（五瓣小花）
  for (let i = 0; i < 46; i++) {
    const b = blobs[Math.floor(r() * blobs.length)];
    const a = r() * Math.PI * 2, rr = Math.sqrt(r()) * 0.85;
    const x = Math.round(b[0] + Math.cos(a) * b[2] * rr);
    const y = Math.round(b[1] + Math.sin(a) * b[3] * rr);
    const petal = r() < 0.5 ? '#fff0f6' : '#fecdd3';
    px(g, x - 1, y, petal); px(g, x + 1, y, petal); px(g, x, y - 1, petal); px(g, x, y + 1, petal);
    px(g, x, y, '#facc15');
  }

  outline(c, '#2a0f1a');

  // 红绸祈愿带（描边之后绘制，保持轻盈）
  const ribbons = [[13, 34, 8], [22, 37, 9], [41, 37, 8], [51, 33, 7], [30, 36, 6]];
  for (const [rx, ry, len] of ribbons) {
    px(g, rx, ry - 1, '#facc15'); px(g, rx + 1, ry - 1, '#e9c46a');
    for (let k = 0; k < len; k++) {
      const wob = Math.round(Math.sin(k * 0.9 + rx) * 0.8);
      px(g, rx + wob, ry + k, '#f87171');
      px(g, rx + 1 + wob, ry + k, k > len - 3 ? '#991b1b' : '#dc2626');
    }
    rect(g, rx - 1 + Math.round(Math.sin(len * 0.9 + rx) * 0.8), ry + len, 3, 2, '#fde68a');
  }
  // 落英缤纷满地
  for (let i = 0; i < 34; i++) {
    const a = r() * Math.PI * 2, rr = Math.sqrt(r());
    px(g, 32 + Math.cos(a) * 24 * rr, 59 + Math.sin(a) * 3.6 * rr, r() < 0.5 ? '#f9a8d4' : '#fbcfe8');
  }
  return { canvas: c, w: 64, h: 64 };
}

// 2) 上古青铜剑冢 (64×64)
function buildSwordTomb() {
  const [c, g] = mk(64, 64);
  const r = rng(2202);
  softShadow(g, 32, 58, 29, 5);

  // 断刃林立（后排）
  const rusty = (x, y) => (r() < 0.3 ? '#7c5a3a' : '#8b9096');
  line(g, 8, 59, 13, 45, rusty, 2); line(g, 11, 47, 15, 46, '#3f2a1d', 1);
  line(g, 56, 60, 50, 47, rusty, 2); line(g, 48, 49, 52, 48, '#3f2a1d', 1);

  // 双层苔痕石台
  const stoneTier = (x0, y0, w, h, seedOff) => {
    for (let y = y0; y < y0 + h; y++) {
      for (let x = x0; x < x0 + w; x++) {
        let col;
        if (y <= y0 + 1) col = r() < 0.5 ? '#b5aea6' : '#a8a29e';
        else col = r() < 0.18 ? '#6b6560' : '#837c75';
        const row = Math.floor((y - y0 - 2) / 4);
        if (y > y0 + 1 && ((y - y0 - 2) % 4 === 3 || (x - x0 + row * 5 + seedOff) % 9 === 0)) col = '#57534e';
        if (x === x0 + w - 1 || x === x0 + w - 2) col = '#5c5650';
        px(g, x, y, col);
      }
    }
    // 苔藓与垂苔
    for (let x = x0; x < x0 + w; x++) {
      if (r() < 0.5) px(g, x, y0, r() < 0.5 ? '#65a30d' : '#4d7c0f');
      if (r() < 0.32) px(g, x, y0 + 1, '#4d7c0f');
      if (r() < 0.14) { const dl = 1 + Math.floor(r() * 3); rect(g, x, y0 + 2, 1, dl, '#3f6212'); }
    }
  };
  stoneTier(9, 48, 46, 12, 0);
  stoneTier(17, 40, 30, 8, 3);

  // 台身刻纹（暗青古篆）
  for (let i = 0; i < 6; i++) {
    const gx = 13 + i * 7, gy = 52;
    for (let k = 0; k < 5; k++) if (r() < 0.6) px(g, gx + Math.floor(r() * 3), gy + Math.floor(r() * 5), '#0e7490');
  }
  // 剑入石之裂痕
  line(g, 32, 40, 24, 45, '#3a3632'); line(g, 32, 40, 41, 46, '#3a3632'); line(g, 31, 41, 29, 47, '#3a3632');

  // 镇岳巨剑：剑身（翠铜双色 + 中脊血槽 + 铜绿锈斑 + 崩口）
  const bladeCols = ['#2a6a59', '#3d8b76', '#5fb39a', '#8fd6bf', '#2f6f5e', '#8fd6bf', '#4fa38a', '#3d8b76', '#24594b'];
  for (let y = 14; y <= 41; y++) {
    for (let i = 0; i < 9; i++) {
      let col = bladeCols[i];
      if (r() < 0.07) col = r() < 0.5 ? '#a16207' : '#7c5a1a';
      if ((i === 0 || i === 8) && r() < 0.06) continue; // 崩口
      px(g, 28 + i, y, col);
    }
  }
  px(g, 31, 18, '#e6fff7'); px(g, 31, 19, '#e6fff7'); px(g, 33, 24, '#c8f5e6');
  // 剑格（青铜云纹 + 镶青玉）
  rect(g, 20, 10, 25, 4, '#b7791f');
  rect(g, 20, 10, 25, 1, '#f2c96b');
  rect(g, 20, 13, 25, 1, '#7c4a12');
  px(g, 19, 9, '#b7791f'); px(g, 18, 8, '#f2c96b'); px(g, 45, 9, '#b7791f'); px(g, 46, 8, '#f2c96b');
  rect(g, 30, 11, 5, 2, '#22d3ee'); px(g, 31, 11, '#cffafe');
  // 剑柄（缠绳 + 金箍）
  for (let y = 3; y <= 9; y++) {
    for (let x = 30; x <= 34; x++) px(g, x, y, (x + y) % 2 === 0 ? '#5c3d2a' : '#3f2a1d');
  }
  rect(g, 30, 5, 5, 1, '#e9c46a'); rect(g, 30, 8, 5, 1, '#e9c46a');
  // 剑首玉环
  rect(g, 29, 0, 7, 3, '#e9c46a'); px(g, 32, 1, '#22d3ee'); px(g, 29, 0, null);

  // 镇锁铁链（自剑格垂落至台角）
  for (let t = 0; t <= 1.0001; t += 0.045) {
    const sag = Math.sin(t * Math.PI) * 5;
    const ax = 20 + (11 - 20) * t, ay = 12 + (48 - 12) * t + sag * 0.4;
    const bx = 44 + (53 - 44) * t, by = 12 + (48 - 12) * t + sag * 0.4;
    const k = Math.round(t * 22) % 2 === 0;
    px(g, ax - sag * 0.6, ay, k ? '#d1d5db' : '#6b7280');
    px(g, bx + sag * 0.6, by, k ? '#d1d5db' : '#6b7280');
  }

  // 前排断刃
  line(g, 16, 62, 20, 53, rusty, 2); line(g, 18, 55, 22, 55, '#3f2a1d');
  line(g, 48, 62, 45, 54, rusty, 2); line(g, 43, 56, 47, 56, '#3f2a1d');

  outline(c, '#141a17');
  return { canvas: c, w: 64, h: 64 };
}

// 3) 碧玉灵泉仙亭 (80×56)
function buildJadePavilion() {
  const [c, g] = mk(80, 56);
  const r = rng(3303);

  // 灵泉莲池（青石池沿 + 波光）
  ellipse(g, 40, 47, 39.5, 8.8, (x, y, nx, ny) => (ny < 0 ? '#d1d5db' : '#9ca3af'));
  ellipse(g, 40, 47.4, 37.5, 7.4, (x, y, nx, ny) => {
    if (ny < -0.45) return '#155e75';
    if (r() < 0.06) return '#67c7e0';
    return ny < 0.2 ? '#1e7fa0' : '#2391b5';
  });
  for (let i = 0; i < 12; i++) {
    const x = 8 + r() * 64, y = 44 + r() * 8;
    rect(g, x, y, 2 + Math.floor(r() * 2), 1, '#a5e9f5');
  }
  // 莲叶与莲花
  const pads = [[10, 48], [20, 52], [31, 50], [50, 53], [61, 50], [71, 47], [66, 53], [15, 44]];
  pads.forEach(([lx, ly], i) => {
    ellipse(g, lx, ly, 3.2, 1.6, (x, y, nx) => (nx < -0.2 ? '#48bb78' : '#2f855a'));
    px(g, lx + 1, ly, '#1f5f3f');
    if (i % 2 === 0) {
      px(g, lx - 1, ly - 2, '#f472b6'); px(g, lx, ly - 3, '#fbcfe8'); px(g, lx + 1, ly - 2, '#f472b6');
      px(g, lx, ly - 2, '#ec4899'); px(g, lx, ly - 1, '#fde047');
    }
  });

  // 汉白玉台基
  rect(g, 13, 36, 54, 6, '#c7ccd3');
  rect(g, 13, 36, 54, 1, '#f3f4f6');
  rect(g, 13, 41, 54, 1, '#8b929c');
  for (let x = 15; x < 66; x += 7) rect(g, x, 37, 1, 4, '#a3aab4');
  rect(g, 34, 42, 12, 2, '#d1d5db'); rect(g, 34, 44, 12, 1, '#9ca3af');

  // 亭内幽影
  rect(g, 18, 20, 45, 13, '#3b1d1d');
  rect(g, 18, 20, 45, 2, '#2a1212');
  // 内悬古琴案剪影
  rect(g, 33, 29, 14, 2, '#5b2a1a'); rect(g, 34, 31, 1, 2, '#4a2214'); rect(g, 45, 31, 1, 2, '#4a2214');

  // 朱漆立柱
  for (const pxx of [18, 29, 49, 60]) {
    rect(g, pxx, 20, 3, 16, '#dc2626');
    rect(g, pxx, 20, 1, 16, '#f87171');
    rect(g, pxx + 2, 20, 1, 16, '#7f1d1d');
    rect(g, pxx - 1, 34, 5, 2, '#e9c46a');
  }
  // 白玉栏杆
  rect(g, 14, 32, 52, 1, '#f3f4f6');
  rect(g, 14, 35, 52, 1, '#d1d5db');
  for (let x = 15; x < 66; x += 3) {
    if ([18, 19, 20, 29, 30, 31, 49, 50, 51, 60, 61, 62].includes(x)) continue;
    rect(g, x, 33, 1, 2, '#e5e7eb');
  }

  // 下檐（碧玉琉璃瓦 · 飞檐翘角）
  for (let y = 12; y <= 20; y++) {
    const t = (y - 12) / 8;
    const x0 = Math.round(20 - t * 14), x1 = Math.round(60 + t * 14);
    for (let x = x0; x <= x1; x++) {
      let col = (x % 3 === 0) ? '#2bb5a0' : (x % 3 === 1 ? '#14806f' : '#0f5f5a');
      if (y === 12) col = '#5eead4';
      if (y >= 19) col = '#0b4a45';
      px(g, x, y, col);
    }
  }
  rect(g, 5, 21, 71, 1, '#e9c46a');
  rect(g, 6, 22, 69, 1, '#b7791f');
  // 翘角
  px(g, 4, 20, '#14806f'); px(g, 3, 19, '#2bb5a0'); px(g, 2, 17, '#e9c46a'); px(g, 3, 18, '#5eead4');
  px(g, 76, 20, '#14806f'); px(g, 77, 19, '#2bb5a0'); px(g, 78, 17, '#e9c46a'); px(g, 77, 18, '#5eead4');
  // 斗拱
  for (let x = 18; x < 63; x += 4) { px(g, x, 23, '#dc2626'); px(g, x + 1, 23, '#e9c46a'); }

  // 上层亭身 + 匾额
  rect(g, 27, 8, 26, 5, '#b91c1c');
  rect(g, 27, 8, 26, 1, '#7f1d1d');
  rect(g, 34, 9, 12, 3, '#1f2937');
  rect(g, 34, 9, 12, 1, '#e9c46a');
  for (let x = 36; x <= 44; x += 2) px(g, x, 10, '#fde68a');

  // 上檐
  for (let y = 3; y <= 8; y++) {
    const t = (y - 3) / 5;
    const x0 = Math.round(31 - t * 10), x1 = Math.round(49 + t * 10);
    for (let x = x0; x <= x1; x++) {
      let col = (x % 3 === 0) ? '#2bb5a0' : (x % 3 === 1 ? '#14806f' : '#0f5f5a');
      if (y === 3) col = '#5eead4';
      if (y === 8) col = '#0b4a45';
      px(g, x, y, col);
    }
  }
  rect(g, 21, 9, 6, 1, '#e9c46a'); rect(g, 53, 9, 6, 1, '#e9c46a');
  px(g, 20, 7, '#2bb5a0'); px(g, 19, 6, '#e9c46a'); px(g, 60, 7, '#2bb5a0'); px(g, 61, 6, '#e9c46a');
  // 宝顶金葫芦
  rect(g, 39, 1, 3, 2, '#e9c46a'); px(g, 40, 0, '#fde68a'); px(g, 39, 1, '#f2c96b');

  outline(c, '#1a1010');

  // 红灯笼（描边后绘制）
  const lanterns = [[8, 23], [72, 23], [21, 10], [59, 10]];
  for (const [lx, ly] of lanterns) {
    px(g, lx, ly, '#78350f');
    rect(g, lx - 1, ly + 1, 3, 1, '#e9c46a');
    rect(g, lx - 1, ly + 2, 3, 3, '#ef4444');
    px(g, lx, ly + 3, '#fecaca');
    rect(g, lx - 1, ly + 5, 3, 1, '#e9c46a');
    px(g, lx, ly + 6, '#facc15');
  }
  return { canvas: c, w: 80, h: 56, lanterns: lanterns.map(([x, y]) => [x, y + 3]) };
}

// 4) 旧世高铁残桥 (80×56)
function buildRailOverpass() {
  const [c, g] = mk(80, 56);
  const r = rng(4404);
  softShadow(g, 34, 53, 34, 3.5);

  // 承台立柱
  const pillar = (x0) => {
    for (let y = 25; y <= 54; y++) {
      for (let x = x0; x < x0 + 10; x++) {
        const t = (x - x0) / 9;
        let col = t < 0.2 ? '#c4c9cf' : t < 0.75 ? '#9ca3af' : '#6b7280';
        if (r() < 0.06) col = '#57534e';
        px(g, x, y, col);
      }
    }
    for (let k = 0; k < 4; k++) { const sx = x0 + 1 + Math.floor(r() * 8); rect(g, sx, 26, 1, 4 + Math.floor(r() * 10), '#78716c'); }
    line(g, x0 + 3, 34, x0 + 6, 39, '#4b5563'); line(g, x0 + 6, 39, x0 + 4, 44, '#4b5563');
    for (let x = x0; x < x0 + 10; x++) { if (r() < 0.6) px(g, x, 54, '#4d7c0f'); if (r() < 0.35) px(g, x, 53, '#65a30d'); }
  };
  pillar(9); pillar(41);

  // 桥面（右端断裂 + 外露钢筋）
  for (let y = 18; y <= 25; y++) {
    const end = 58 + Math.floor(r() * 5) - (y > 22 ? 2 : 0);
    for (let x = 0; x <= end; x++) {
      let col = y === 18 ? '#e4e4e7' : y === 25 ? '#52525b' : y === 24 ? '#71717a' : '#a1a1aa';
      if (y > 18 && y < 24 && x % 10 === 0) col = '#71717a';
      if (r() < 0.04) col = '#78716c';
      px(g, x, y, col);
    }
  }
  line(g, 60, 20, 67, 16, '#9a3412'); line(g, 59, 23, 66, 25, '#b45309'); line(g, 61, 21, 69, 21, '#9a3412');
  px(g, 67, 16, '#c2410c'); px(g, 69, 21, '#c2410c');

  // 坍落的高速列车车厢（流线车头在左）
  for (let y = 5; y <= 17; y++) {
    const t = (y - 5) / 12;
    const left = 3 + Math.round(15 * (1 - t) * (1 - t));
    for (let x = left; x <= 55; x++) {
      let col;
      if (y === 5 || x === left) col = '#f8fafc';
      else if (y <= 11) col = '#e5e7eb';
      else if (y <= 15) col = '#cbd5e1';
      else col = '#94a3b8';
      if (y === 13 || y === 14) col = y === 13 ? '#22d3ee' : '#0891b2';
      if (r() < 0.05) col = r() < 0.5 ? '#b45309' : '#9a3412';
      px(g, x, y, col);
    }
  }
  // 驾驶舱风挡
  for (let y = 7; y <= 10; y++) { const t = (y - 5) / 12; const left = 3 + Math.round(15 * (1 - t) * (1 - t)); rect(g, left + 1, y, 5, 1, '#1e293b'); }
  px(g, 13, 7, '#7dd3fc'); px(g, 12, 8, '#bae6fd');
  // 车窗（部分破碎）+ 锈迹流淌
  for (let wx = 22; wx <= 50; wx += 6) {
    rect(g, wx, 8, 4, 3, '#1e293b');
    if (r() < 0.6) px(g, wx, 8, '#7dd3fc');
    if (r() < 0.35) { px(g, wx + 3, 10, '#e5e7eb'); px(g, wx + 2, 9, '#475569'); }
    if (r() < 0.7) rect(g, wx + 1 + Math.floor(r() * 2), 11, 1, 2 + Math.floor(r() * 3), '#b45309');
  }
  // 车顶苔痕 + 转向架
  for (let x = 12; x <= 55; x++) if (r() < 0.3) px(g, x, 5, '#4d7c0f');
  rect(g, 12, 17, 8, 1, '#27272a'); rect(g, 42, 17, 8, 1, '#27272a');
  // 尾端断裂风挡
  rect(g, 55, 6, 2, 11, '#475569'); px(g, 57, 9, '#334155'); px(g, 57, 12, '#334155');

  // 藤蔓垂落
  for (let i = 0; i < 16; i++) {
    const vx = 2 + Math.floor(r() * 56);
    const len = 3 + Math.floor(r() * 11);
    for (let k = 0; k < len; k++) {
      px(g, vx + (k % 4 === 3 ? 1 : 0), 26 + k, k % 3 === 0 ? '#65a30d' : '#3f7d32');
    }
    px(g, vx + 1, 26 + len, '#84cc16');
  }

  // 旧世全息广告牌
  rect(g, 66, 37, 3, 18, '#52525b'); rect(g, 66, 37, 1, 18, '#71717a');
  rect(g, 57, 24, 23, 14, '#3f3f46');
  rect(g, 58, 25, 21, 12, '#0b1220');
  rect(g, 57, 24, 23, 1, '#71717a');
  // 暗淡残字（底稿）
  const glyphs = [[60, 27], [64, 27], [68, 27], [72, 27], [60, 32], [64, 32], [70, 32]];
  for (const [gx, gy] of glyphs) for (let k = 0; k < 6; k++) px(g, gx + Math.floor(r() * 3), gy + Math.floor(r() * 3), '#155e75');

  // 地面瓦砾
  for (let i = 0; i < 14; i++) rect(g, r() * 76, 51 + r() * 4, 1 + Math.floor(r() * 3), 1 + Math.floor(r() * 2), r() < 0.5 ? '#78716c' : '#a8a29e');

  outline(c, '#111318');
  return { canvas: c, w: 80, h: 56, board: { x: 58, y: 25, w: 21, h: 12 }, rebar: [[67, 16], [69, 21], [66, 25]] };
}

// 5) 昆仑寒玉冰晶柱 (64×72)
function crystalSpire(g, r, cx, topY, baseY, halfW, tilt) {
  for (let y = topY; y <= baseY; y++) {
    const t = (y - topY) / Math.max(1, baseY - topY);
    const hw = halfW * Math.min(1, t / 0.2);
    const ccx = cx + tilt * (baseY - y);
    const x0 = Math.round(ccx - hw), x1 = Math.round(ccx + hw);
    for (let x = x0; x <= x1; x++) {
      const u = (x - x0) / Math.max(1, x1 - x0);
      let col;
      if (u < 0.28) col = 'rgba(224,251,255,0.94)';
      else if (u < 0.52) col = 'rgba(103,232,249,0.92)';
      else if (u < 0.8) col = 'rgba(34,211,238,0.92)';
      else col = 'rgba(14,116,144,0.95)';
      if (Math.abs(u - 0.4) < 0.07) col = 'rgba(240,254,255,0.98)';
      if (r() < 0.03) col = 'rgba(255,255,255,1)';
      px(g, x, y, col);
    }
  }
}

function buildFrostMonolith() {
  const [c, g] = mk(64, 72);
  const r = rng(5505);
  softShadow(g, 32, 66, 28, 5, 'rgba(10,30,50,0.32)');

  // 雪岩底座（后半）
  ellipse(g, 32, 64, 26, 6.5, (x, y, nx, ny) => (ny < -0.2 ? '#ffffff' : ny < 0.4 ? '#e2e8f0' : '#cbd5e1'));
  for (let i = 0; i < 6; i++) ellipse(g, 12 + r() * 40, 63 + r() * 4, 2.5, 1.6, (x, y, nx) => (nx < 0 ? '#64748b' : '#475569'));

  crystalSpire(g, r, 20, 30, 64, 5, -0.25);
  crystalSpire(g, r, 45, 36, 64, 4.5, 0.22);
  crystalSpire(g, r, 32, 2, 65, 8.5, 0);
  crystalSpire(g, r, 26, 48, 66, 3, -0.4);
  crystalSpire(g, r, 39, 50, 66, 3, 0.35);

  // 晶柱内封存的太阴寒莲与冰纹符箓
  const lx = 31, ly = 30;
  px(g, lx, ly - 2, '#f0abfc'); px(g, lx - 1, ly - 1, '#e9d5ff'); px(g, lx + 1, ly - 1, '#e9d5ff');
  px(g, lx - 2, ly, '#c4b5fd'); px(g, lx, ly, '#ffffff'); px(g, lx + 2, ly, '#c4b5fd'); px(g, lx, ly + 1, '#a5f3fc');
  line(g, 30, 14, 33, 20, 'rgba(255,255,255,0.75)'); line(g, 33, 20, 31, 24, 'rgba(255,255,255,0.75)');
  line(g, 29, 40, 34, 46, 'rgba(14,116,144,0.9)');

  // 前方雪堆掩埋晶根
  ellipse(g, 32, 67, 24, 3.6, (x, y, nx, ny) => (ny < 0 ? '#f8fafc' : '#dbe4ee'));
  for (let i = 0; i < 10; i++) px(g, 10 + r() * 44, 64 + r() * 5, '#94a3b8');

  outline(c, '#0b2530');
  return { canvas: c, w: 64, h: 72 };
}

// 6) 赤炎太极炼炉遗迹 (64×64)
function buildVolcanoForge() {
  const [c, g] = mk(64, 64);
  const r = rng(6606);
  softShadow(g, 32, 60, 30, 4.5, 'rgba(20,6,2,0.35)');

  // 八角玄武岩炉台
  for (let y = 45; y <= 61; y++) {
    const cut = y < 49 ? 49 - y : y > 57 ? y - 57 : 0;
    for (let x = 5 + cut; x <= 58 - cut; x++) {
      let col = y <= 49 ? (r() < 0.5 ? '#57534e' : '#625c57') : (r() < 0.2 ? '#1c1917' : '#292524');
      if (y > 49 && (y - 50) % 4 === 0) col = '#3a3431';
      if (y > 49 && (x + Math.floor((y - 50) / 4) * 4) % 9 === 0) col = '#3a3431';
      px(g, x, y, col);
    }
  }
  // 台面八卦刻纹
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    const tx = 32 + Math.cos(a) * 20, ty = 47.5 + Math.sin(a) * 1.6;
    rect(g, tx - 1, ty, 3, 1, '#a16207');
  }
  // 熔岩脉络
  for (let v = 0; v < 6; v++) {
    let x = 8 + r() * 48, y = 50 + r() * 3;
    for (let s = 0; s < 9; s++) {
      px(g, x, y, s % 3 === 0 ? '#fde047' : '#f97316');
      x += (r() - 0.5) * 3; y += r() * 1.4;
      if (y > 61) break;
    }
  }
  // 两侧岩浆池
  for (const [lx, ly] of [[6, 60], [58, 59]]) {
    ellipse(g, lx, ly, 6, 2.4, '#1c1917');
    ellipse(g, lx, ly, 4.6, 1.6, (x, y, nx) => (Math.abs(nx) < 0.4 ? '#fde047' : '#f97316'));
  }

  // 三足青铜古鼎
  for (const lx of [17, 30, 43]) {
    rect(g, lx, 40, 4, 8, '#7c4a12'); rect(g, lx, 40, 1, 8, '#b7791f');
    rect(g, lx - 1, 46, 6, 2, '#5c3a0e');
  }
  ellipse(g, 32, 31, 19, 12.5, (x, y, nx) => {
    if (y < 22) return null;
    let col = nx < -0.55 ? '#f2c96b' : nx < -0.1 ? '#b7791f' : nx < 0.5 ? '#8a5a17' : '#5c3a0e';
    if (r() < 0.06) col = '#3f7d5e';
    return col;
  });
  // 鼎腰云雷纹带
  for (let x = 15; x <= 49; x++) px(g, x, 26, x % 3 === 0 ? '#fde68a' : '#7c4a12');
  // 八卦三爻
  const trigram = (tx, ty, pattern) => {
    pattern.forEach((broken, i) => {
      if (broken) { rect(g, tx, ty + i * 2, 2, 1, '#fde68a'); rect(g, tx + 3, ty + i * 2, 2, 1, '#fde68a'); }
      else rect(g, tx, ty + i * 2, 5, 1, '#fde68a');
    });
  };
  trigram(17, 30, [0, 0, 0]);
  trigram(42, 30, [1, 1, 1]);
  // 太极
  ellipse(g, 32, 33, 4.6, 4.6, (x, y, nx, ny) => {
    const top = ny < 0;
    let light = nx < 0;
    const d1 = (nx) ** 2 + (ny + 0.5) ** 2, d2 = (nx) ** 2 + (ny - 0.5) ** 2;
    if (d1 < 0.25) light = false;
    if (d2 < 0.25) light = true;
    void top;
    return light ? '#f8fafc' : '#1c1917';
  });
  px(g, 32, 31, '#f8fafc'); px(g, 32, 35, '#1c1917');
  // 鼎口沿 + 双耳
  rect(g, 12, 20, 41, 3, '#b7791f');
  rect(g, 12, 20, 41, 1, '#f2c96b');
  rect(g, 12, 22, 41, 1, '#7c4a12');
  for (const ex of [14, 46]) {
    rect(g, ex, 12, 5, 8, '#b7791f');
    rect(g, ex + 1, 14, 3, 5, null);
    g.clearRect(ex + 1, 14, 3, 5);
    rect(g, ex, 12, 5, 1, '#f2c96b');
  }
  // 鼎内熔金
  ellipse(g, 32, 20.5, 18, 1.8, (x, y, nx) => (Math.abs(nx) < 0.55 ? '#fef08a' : '#f97316'));

  outline(c, '#120a05');
  return { canvas: c, w: 64, h: 64, mouth: { x: 32, y: 20 } };
}

// 7) 幽冥古神石碑 (64×72)
function buildAbyssStele() {
  const [c, g] = mk(64, 72);
  const r = rng(7707);
  softShadow(g, 32, 68, 29, 4.5, 'rgba(40,10,60,0.38)');

  // 两层碑座
  const tier = (x0, y0, w, h) => {
    for (let y = y0; y < y0 + h; y++) for (let x = x0; x < x0 + w; x++) {
      let col = y === y0 ? '#4a4466' : (r() < 0.15 ? '#24203a' : '#2e2a45');
      if (x === x0 || x === x0 + w - 1) col = '#1d1a2e';
      px(g, x, y, col);
    }
  };
  tier(8, 62, 48, 8);
  tier(13, 55, 38, 7);
  // 紫焰裂纹
  line(g, 14, 69, 20, 64, '#a855f7'); line(g, 49, 68, 44, 63, '#a855f7'); line(g, 26, 61, 30, 57, '#7e22ce');
  // 紫晶簇
  for (const [kx, ky, hh] of [[9, 62, 6], [12, 62, 4], [54, 62, 7], [51, 62, 4]]) {
    for (let k = 0; k < hh; k++) { px(g, kx, ky - k, k > hh - 3 ? '#e9d5ff' : '#a855f7'); if (k < hh - 2) px(g, kx + 1, ky - k, '#6b21a8'); }
  }

  // 碑身（黑曜石）
  for (let y = 13; y <= 55; y++) for (let x = 19; x <= 45; x++) {
    let col = x <= 20 ? '#4c4570' : x >= 44 ? '#120f1f' : (r() < 0.08 ? '#272240' : '#1f1b30');
    px(g, x, y, col);
  }
  // 内框
  rect(g, 22, 16, 21, 1, '#3a3358'); rect(g, 22, 53, 21, 1, '#3a3358');
  rect(g, 22, 16, 1, 38, '#3a3358'); rect(g, 42, 16, 1, 38, '#3a3358');
  // 三列古神篆文（记录坐标供脉动高亮）
  const glyphPx = [];
  for (const colX of [25, 31, 37]) {
    for (let gy = 19; gy <= 49; gy += 6) {
      for (let k = 0; k < 7; k++) {
        const gx = colX + Math.floor(r() * 4), yy = gy + Math.floor(r() * 4);
        px(g, gx, yy, '#8a6a12');
        glyphPx.push([gx, yy]);
      }
    }
  }
  // 螭首碑冠
  for (let y = 2; y <= 14; y++) {
    const hw = 15 * Math.sqrt(Math.max(0, 1 - ((14 - y) / 12.5) ** 2));
    for (let x = Math.round(32 - hw); x <= Math.round(32 + hw); x++) {
      const t = (x - (32 - hw)) / Math.max(1, 2 * hw);
      let col = t < 0.2 ? '#5b5480' : t > 0.82 ? '#17132a' : '#2e2a45';
      if ((x + y * 2) % 7 === 0 && y > 4) col = '#5b5480';
      px(g, x, y, col);
    }
  }
  // 盘龙纹 + 冥瞳
  line(g, 20, 12, 26, 6, '#6d64a0'); line(g, 26, 6, 30, 9, '#6d64a0');
  line(g, 44, 12, 38, 6, '#6d64a0'); line(g, 38, 6, 34, 9, '#6d64a0');
  ellipse(g, 32, 8.5, 2.6, 2.6, '#d4a017');
  ellipse(g, 32, 8.5, 1.6, 1.6, '#c084fc');
  px(g, 31, 8, '#f5d0fe');

  outline(c, '#07050d');
  return { canvas: c, w: 64, h: 72, glyphs: glyphPx, eye: { x: 32, y: 8 } };
}

// 驻地 NPC 兜底像素小人（24×32；优先使用 game.sprites.units 中的 fairy / engineer_girl）
function buildNpcFallback(kind) {
  const [c, g] = mk(24, 32);
  const fairy = kind === 'taixu_fairy';
  const hair = fairy ? '#f1f5f9' : '#292524';
  const hairS = fairy ? '#cbd5e1' : '#1c1917';
  const robe = fairy ? '#e2e8f0' : '#1e3a5f';
  const robeS = fairy ? '#a5b4fc' : '#172554';
  const trim = fairy ? '#c084fc' : '#e9c46a';
  // 头发后层
  rect(g, 7, 3, 10, 9, hair);
  if (fairy) { rect(g, 6, 8, 2, 14, hair); rect(g, 16, 8, 2, 14, hair); rect(g, 6, 18, 2, 4, hairS); rect(g, 16, 18, 2, 4, hairS); }
  // 脸
  rect(g, 8, 6, 8, 7, '#fde6d2');
  rect(g, 8, 12, 8, 1, '#ecc2a0');
  px(g, 10, 9, fairy ? '#7c3aed' : '#0f172a'); px(g, 13, 9, fairy ? '#7c3aed' : '#0f172a');
  px(g, 10, 8, '#ffffff'); px(g, 13, 8, '#ffffff');
  px(g, 9, 11, '#fda4af'); px(g, 14, 11, '#fda4af');
  // 刘海
  rect(g, 7, 3, 10, 3, hair); px(g, 8, 6, hair); px(g, 15, 6, hairS);
  if (fairy) { px(g, 11, 6, '#ef4444'); px(g, 12, 6, '#ef4444'); rect(g, 15, 2, 3, 2, '#e9c46a'); }
  else { rect(g, 7, 4, 10, 2, '#b45309'); rect(g, 8, 4, 3, 2, '#38f9d7'); rect(g, 13, 4, 3, 2, '#38f9d7'); }
  // 衣身
  for (let y = 13; y <= 28; y++) {
    const spread = fairy ? Math.floor((y - 13) / 3) : Math.floor((y - 13) / 6);
    rect(g, 7 - spread, y, 10 + spread * 2, 1, y > 24 ? robeS : robe);
  }
  rect(g, 11, 13, 2, 9, trim);
  rect(g, 7, 19, 10, 1, fairy ? '#e9c46a' : '#b45309');
  rect(g, 5, 14, 2, 8, robeS); rect(g, 17, 14, 2, 8, robeS);
  rect(g, 5, 21, 2, 2, '#fde6d2'); rect(g, 17, 21, 2, 2, '#fde6d2');
  rect(g, 8, 29, 3, 2, fairy ? '#4c1d95' : '#1c1917'); rect(g, 13, 29, 3, 2, fairy ? '#4c1d95' : '#1c1917');
  if (!fairy) { rect(g, 17, 16, 3, 1, '#38f9d7'); px(g, 19, 15, '#38f9d7'); }
  if (fairy) { line(g, 3, 16, 6, 26, '#a78bfa'); line(g, 20, 16, 18, 27, '#a78bfa'); }
  outline(c, fairy ? '#161128' : '#0d1522');
  return c;
}

const _spriteCache = {};
const BUILDERS = {
  peach_tree: buildPeachTree,
  sword_tomb: buildSwordTomb,
  jade_pavilion: buildJadePavilion,
  rail_overpass: buildRailOverpass,
  frost_monolith: buildFrostMonolith,
  volcano_forge: buildVolcanoForge,
  abyss_stele: buildAbyssStele,
};

export function getLandmarkSprite(id) {
  if (_spriteCache[id]) return _spriteCache[id];
  const b = BUILDERS[id];
  if (!b || typeof document === 'undefined') return null;
  try { _spriteCache[id] = b(); } catch (e) { console.warn('[landmarks] sprite build failed', id, e); _spriteCache[id] = null; }
  return _spriteCache[id];
}

const _npcCache = {};
function getNpcSprite(game, npc) {
  const bank = game?.sprites?.units || game?.renderer?.sprites?.units;
  if (bank && bank[npc.spriteKey]) return bank[npc.spriteKey];
  if (!_npcCache[npc.portraitKey] && typeof document !== 'undefined') _npcCache[npc.portraitKey] = buildNpcFallback(npc.portraitKey);
  return _npcCache[npc.portraitKey] || null;
}

// ============================== 奇观定义 ==============================
export const LANDMARK_DEFS = [
  {
    id: 'peach_tree', name: '千年灵桃古树', icon: '🌸', biome: 'bamboo', pref: [-9, -9],
    blurb: '灵竹青原深处的千年桃树，灵气复苏自它的第一朵花开始。',
    tagColor: '#f9a8d4', glow: '249,168,212',
    npc: { portraitKey: 'taixu_fairy', spriteKey: 'fairy', name: '太虚仙子·云渺', title: '太虚天外 · 守桃仙子', sealText: '太虚', ox: 44, oy: 6, aura: '192,132,252' },
  },
  {
    id: 'sword_tomb', name: '上古青铜剑冢', icon: '🗡️', biome: 'mountain', pref: [-16, 8],
    blurb: '巨剑「镇岳」插于苔石之上，断刃环伺，青色剑纹悬空不散。',
    tagColor: '#67e8f9', glow: '103,232,249',
    speaker: { portraitKey: 'elder', name: '剑冢残念', title: '上古无名剑尊', sealText: '剑冢' },
  },
  {
    id: 'jade_pavilion', name: '碧玉灵泉仙亭', icon: '🏮', biome: 'river', pref: [8, 9],
    blurb: '灵泉河畔的重檐碧瓦仙亭，红灯映水，莲开满池。',
    tagColor: '#5eead4', glow: '94,234,212',
    speaker: { portraitKey: 'player', name: '', title: '碧玉灵泉仙亭 · 凭栏小憩', sealText: '灵泉' },
  },
  {
    id: 'rail_overpass', name: '旧世高铁残桥', icon: '🚄', biome: 'ruins', pref: [19, -9],
    blurb: '崩塌前的高速铁路高架，一节锈蚀车厢仍横卧桥上，广告牌忽明忽灭。',
    tagColor: '#38f9d7', glow: '56,249,215',
    npc: { portraitKey: 'lin_shuang', spriteKey: 'engineer_girl', name: '旧世机甲工匠·林霜', title: '旧世高铁机甲维修班', sealText: '天工', ox: -50, oy: 8, aura: '56,249,215' },
  },
  {
    id: 'frost_monolith', name: '昆仑寒玉冰晶柱', icon: '❄️', biome: 'tundra', pref: [-6, -21],
    blurb: '北境冻原上拔地而起的寒玉晶柱，柱心封存着一朵千年寒冰莲。',
    tagColor: '#a5f3fc', glow: '165,243,252',
    speaker: { portraitKey: 'player', name: '', title: '昆仑寒玉冰晶柱 · 抚柱静观', sealText: '寒玉' },
  },
  {
    id: 'volcano_forge', name: '赤炎太极炼炉遗迹', icon: '🔥', biome: 'mountain', pref: [-22, -4],
    blurb: '西岭熔岩之上的八卦古鼎，地火千年不熄，鼎中熔金翻涌。',
    tagColor: '#fb923c', glow: '251,146,60',
    speaker: { portraitKey: 'player', name: '', title: '赤炎太极炼炉 · 炉前取材', sealText: '赤炎' },
  },
  {
    id: 'abyss_stele', name: '幽冥古神石碑', icon: '🗿', biome: 'cursed', pref: [6, 22],
    blurb: '南疆咒土上的黑曜古碑，金篆与紫焰交替脉动，刻着关于多元宇宙的警示。',
    tagColor: '#c084fc', glow: '192,132,252',
    speaker: { portraitKey: 'boss_lord', name: '幽冥古神·残响', title: '诸天陨落者的遗言', sealText: '幽冥' },
  },
];

const DEF_BY_ID = Object.fromEntries(LANDMARK_DEFS.map((d) => [d.id, d]));
const BIOME_LABELS = {
  bamboo: '灵竹青原',
  mountain: '西岭玄山',
  river: '灵泉河畔',
  ruins: '旧世废墟',
  tundra: '北境冻原',
  cursed: '幽冥咒土',
};
const COMPASS_16 = [
  { dir: '正东', arrow: '→' },
  { dir: '东南偏东', arrow: '↘' },
  { dir: '东南', arrow: '↘' },
  { dir: '东南偏南', arrow: '↘' },
  { dir: '正南', arrow: '↓' },
  { dir: '西南偏南', arrow: '↙' },
  { dir: '西南', arrow: '↙' },
  { dir: '西南偏西', arrow: '↙' },
  { dir: '正西', arrow: '←' },
  { dir: '西北偏西', arrow: '↖' },
  { dir: '西北', arrow: '↖' },
  { dir: '西北偏北', arrow: '↖' },
  { dir: '正北', arrow: '↑' },
  { dir: '东北偏北', arrow: '↗' },
  { dir: '东北', arrow: '↗' },
  { dir: '东北偏东', arrow: '↗' },
];
const SPRITE_DIMS = {
  peach_tree: [64, 64], sword_tomb: [64, 64], jade_pavilion: [80, 56], rail_overpass: [80, 56],
  frost_monolith: [64, 72], volcano_forge: [64, 64], abyss_stele: [64, 72],
};

export function getLandmarkDef(id) { return DEF_BY_ID[id] || null; }

/** 十六方位罗盘解算（+x 东，+y 南） */
export function getCompassDirection16(dx, dy) {
  if (!Number.isFinite(dx) || !Number.isFinite(dy) || (dx === 0 && dy === 0)) {
    return { dir: '近在咫尺', arrow: '✦', index: -1 };
  }
  const deg = ((Math.atan2(dy, dx) * 180) / Math.PI + 360) % 360;
  const idx = Math.floor(((deg + 11.25) % 360) / 22.5) % 16;
  return { ...COMPASS_16[idx], index: idx };
}

/** 计算指定奇观相对掌门当前位置的动态方位与距离指引（例如：方位：东南偏东 · 约 38 格） */
export function getLandmarkDirectionHint(game, lmOrId) {
  const world = game?.worlds?.surface || null;
  const list = Array.isArray(world?.landmarks) ? world.landmarks : [];
  let lm = typeof lmOrId === 'string' ? list.find((item) => item && item.id === lmOrId) : lmOrId;
  const def = DEF_BY_ID[typeof lmOrId === 'string' ? lmOrId : lm?.id];
  if (!def) return null;

  const spawnX = Number.isFinite(world?.spawnX) ? world.spawnX : 44;
  const spawnY = Number.isFinite(world?.spawnY) ? world.spawnY : 44;
  if (!lm) {
    const tx = spawnX + def.pref[0];
    const ty = spawnY + def.pref[1];
    lm = { id: def.id, tx, ty, x: tx * TILE_SIZE + 16, y: ty * TILE_SIZE + 16, discovered: false, lastBlessKey: null, npcRecruited: false };
  }
  const lx = Number.isFinite(lm.x) ? lm.x : (Number.isFinite(lm.tx) ? lm.tx * TILE_SIZE + 16 : (spawnX + def.pref[0]) * TILE_SIZE + 16);
  const ly = Number.isFinite(lm.y) ? lm.y : (Number.isFinite(lm.ty) ? lm.ty * TILE_SIZE + 16 : (spawnY + def.pref[1]) * TILE_SIZE + 16);

  const p = game?.player;
  const refX = p && Number.isFinite(p.x) ? p.x : spawnX * TILE_SIZE + 16;
  const refY = p && Number.isFinite(p.y) ? p.y : spawnY * TILE_SIZE + 16;
  const dx = lx - refX;
  const dy = ly - refY;
  const distPx = Math.hypot(dx, dy);
  const distTiles = Math.max(0, Math.round(distPx / TILE_SIZE));
  const comp = getCompassDirection16(dx, dy);
  const compassText = distTiles <= 3 ? '方位：近在咫尺' : `方位：${comp.dir} · 约 ${distTiles} 格`;
  const biomeName = BIOME_LABELS[def.biome] || '九州灵域';

  return {
    id: def.id,
    name: def.name,
    icon: def.icon,
    biome: def.biome,
    biomeName,
    discovered: !!lm.discovered,
    blessedToday: lm.lastBlessKey === dayKey(game),
    dir: distTiles <= 3 ? '近在咫尺' : comp.dir,
    arrow: distTiles <= 3 ? '✦' : comp.arrow,
    distTiles,
    compassText,
    hintText: compassText,
    tx: Number.isFinite(lm.tx) ? lm.tx : Math.floor(lx / TILE_SIZE),
    ty: Number.isFinite(lm.ty) ? lm.ty : Math.floor(ly / TILE_SIZE),
    blurb: def.blurb,
    tagColor: def.tagColor,
    npcName: def.npc && !lm.npcRecruited ? def.npc.name : null,
    npcRecruited: !!lm.npcRecruited,
  };
}

/** 汇总九州七大奇观探索进度与全部未发现奇观的动态罗盘方位指引 */
export function getLandmarkExplorationGuide(game) {
  const world = game?.worlds?.surface || null;
  const list = Array.isArray(world?.landmarks) && world.landmarks.length
    ? world.landmarks
    : LANDMARK_DEFS.map((d) => d.id);
  const items = list.map((entry) => getLandmarkDirectionHint(game, entry)).filter(Boolean);
  const discoveredCount = items.filter((it) => it.discovered).length;
  const total = items.length || LANDMARK_DEFS.length;
  const undiscovered = items
    .filter((it) => !it.discovered)
    .sort((a, b) => a.distTiles - b.distTiles);
  const nearestUndiscovered = undiscovered[0] || null;
  const allDiscovered = total > 0 && discoveredCount >= total;
  const summaryText = allDiscovered
    ? '🏞️ 九州七大奇观已尽数踏遍'
    : nearestUndiscovered
      ? `🧭 最近未探奇观（${nearestUndiscovered.biomeName}）· ${nearestUndiscovered.compassText}`
      : '';
  return {
    discoveredCount,
    total,
    allDiscovered,
    nearestUndiscovered,
    undiscovered,
    items,
    summaryText,
  };
}

// ============================== 世界生成 ==============================
function footprintOf(id, tx, ty) {
  const [w, h] = SPRITE_DIMS[id] || [64, 64];
  const halfW = Math.ceil((w * SCALE) / 2 / TILE_SIZE);
  const hTiles = Math.ceil((h * SCALE) / TILE_SIZE);
  return { x0: tx - halfW, x1: tx + halfW, y0: ty - hTiles + 1, y1: ty + 1 };
}

function _siteOk(world, def, tx, ty, placed) {
  const W = world.width, H = world.height;
  const fp = footprintOf(def.id, tx, ty);
  if (fp.x0 < 1 || fp.y0 < 1 || fp.x1 >= W - 1 || fp.y1 >= H - 1) return false;
  const base = world.tiles[ty]?.[tx];
  if (!base || base.ground === 'water' || base.isBridge || base.isCourtyard || base.building || base.ruin || base.tilled) return false;
  if (def.biome === 'river') {
    let nearWater = false;
    for (let k = 1; k <= 2; k++) if (world.tiles[ty + k]?.[tx]?.ground === 'water') nearWater = true;
    if (!nearWater) return false;
  } else if (base.biome !== def.biome) {
    return false;
  }
  for (let y = fp.y0; y <= fp.y1; y++) {
    for (let x = fp.x0; x <= fp.x1; x++) {
      const t = world.tiles[y]?.[x];
      if (!t) return false;
      if (t.building || t.ruin || t.isCourtyard || t.tilled) return false;
      if (def.biome !== 'river' && t.ground === 'water' && y <= ty) return false;
    }
  }
  for (const o of placed) if (Math.hypot(o.tx - tx, o.ty - ty) < 7) return false;
  return true;
}

function _getTileAt(world, x, y) {
  if (!world) return null;
  if (typeof World.getTile === 'function') {
    const t = World.getTile(world, x, y, false);
    if (t) return t;
  }
  return world.tiles?.[y]?.[x] || null;
}

function _clearTileRock(tile) {
  if (!tile) return;
  if (typeof World.clearMountainRock === 'function') {
    World.clearMountainRock(tile);
  } else {
    tile.rock = null;
    if (tile.resource?.isMountainRock) tile.resource = null;
  }
}

function _clearSite(world, id, tx, ty) {
  if (!world || !Number.isFinite(tx) || !Number.isFinite(ty)) return;
  const cx = Math.floor(tx);
  const cy = Math.floor(ty);
  const fp = footprintOf(id, cx, cy);
  for (let y = fp.y0; y <= fp.y1; y++) {
    for (let x = fp.x0; x <= fp.x1; x++) {
      const t = _getTileAt(world, x, y);
      if (!t) continue;
      // MT-01 / MT-07：统一调用 World.clearMountainRock 彻底清岩（绝不覆写玩家已建建筑！）
      _clearTileRock(t);
      if (t.building) continue;
      // 景观区内清除遮挡的林木岩石与零散杂物（保留水面与玩家建筑/灵田）
      if (t.resource) t.resource = null;
      if (t.ruin) t.ruin = null;
    }
  }
  // 3×3 观景平台：彻底清岩、清空障碍并标记（绝不覆写玩家建筑）
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      const t = _getTileAt(world, cx + dx, cy + dy);
      if (!t || t.ground === 'water') continue;
      _clearTileRock(t);
      if (!t.building) {
        t.resource = null;
        t.ruin = null;
      }
      t.landmark = id;
    }
  }
}

/**
 * 纯地形奇观清岩回放（供 world.js hydrateWorld 在基底地形重建后、应用 modifiedTiles 前确定性调用）：
 * 仅对已保存奇观的占地与 3×3 观景平台执行清岩/平地，绝不改动发现度/赐福/NPC 进度，亦绝不覆写玩家已建建筑！
 */
export function replayLandmarkTerrainFootprints(world, savedLandmarks = null) {
  if (!world) return 0;
  const list = Array.isArray(savedLandmarks)
    ? savedLandmarks
    : (Array.isArray(world.landmarks) ? world.landmarks : []);
  if (!list.length) return 0;
  let replayed = 0;
  for (const lm of list) {
    if (!lm || typeof lm.id !== 'string' || !DEF_BY_ID[lm.id]) continue;
    const tx = Number(lm.tx);
    const ty = Number(lm.ty);
    if (!Number.isFinite(tx) || !Number.isFinite(ty)) continue;
    _clearSite(world, lm.id, Math.floor(tx), Math.floor(ty));
    replayed += 1;
  }
  return replayed;
}

function _makeLandmarkRecord(def, tx, ty) {
  return {
    id: def.id,
    name: def.name,
    icon: def.icon,
    tx, ty,
    x: tx * TILE_SIZE + 16,
    y: ty * TILE_SIZE + 16,
    discovered: false,
    visits: 0,
    lastBlessKey: null,
    loreIdx: 0,
    npcRecruited: false,
    hasNpc: !!def.npc,
  };
}

/**
 * 在表世界生成 7 座奇观并挂载到 world.landmarks（幂等：已存在则仅补全字段）。
 * @param {object} world createSurfaceWorld() 的返回值
 * @param {{force?: boolean}} [opts]
 * @returns {Array} world.landmarks
 */
export function generateWorldLandmarks(world, opts = {}) {
  if (!world || !Array.isArray(world.tiles) || !world.width) return [];
  if (Array.isArray(world.landmarks) && world.landmarks.length && !opts.force) {
    for (const lm of world.landmarks) {
      const def = DEF_BY_ID[lm.id];
      if (!def) continue;
      lm.x = lm.tx * TILE_SIZE + 16; lm.y = lm.ty * TILE_SIZE + 16;
      lm.name = def.name; lm.icon = def.icon; lm.hasNpc = !!def.npc;
      if (typeof lm.visits !== 'number') lm.visits = 0;
    }
    replayLandmarkTerrainFootprints(world, world.landmarks);
    return world.landmarks;
  }
  const cx = Number.isFinite(world.spawnX) ? world.spawnX : Math.floor(world.width / 2);
  const cy = Number.isFinite(world.spawnY) ? world.spawnY : Math.floor(world.height / 2);
  const placed = [];
  for (const def of LANDMARK_DEFS) {
    const px0 = cx + def.pref[0], py0 = cy + def.pref[1];
    let site = null;
    for (let rad = 0; rad <= 9 && !site; rad++) {
      for (let dy = -rad; dy <= rad && !site; dy++) {
        for (let dx = -rad; dx <= rad && !site; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== rad) continue;
          if (_siteOk(world, def, px0 + dx, py0 + dy, placed)) site = [px0 + dx, py0 + dy];
        }
      }
    }
    if (!site) {
      // 兜底：夹紧到地图范围，并确保基座不在水面
      let fx = Math.max(4, Math.min(world.width - 5, px0));
      let fy = Math.max(6, Math.min(world.height - 3, py0));
      for (let k = 0; k < 6 && world.tiles[fy]?.[fx]?.ground === 'water'; k++) fy -= 1;
      site = [fx, fy];
    }
    _clearSite(world, def.id, site[0], site[1]);
    placed.push(_makeLandmarkRecord(def, site[0], site[1]));
  }
  world.landmarks = placed;
  return placed;
}

// ============================== 查找与提示 ==============================
function npcPos(lm) {
  const def = DEF_BY_ID[lm.id];
  if (!def?.npc || lm.npcRecruited) return null;
  return { x: lm.x + def.npc.ox, y: lm.y + def.npc.oy };
}

/** 返回距离 (px,py) 最近、且在 maxDist 像素内的奇观（同时计入驻地 NPC 的位置），否则 null */
export function findNearestLandmark(world, px, py, maxDist = 92) {
  const list = world?.landmarks;
  if (!Array.isArray(list) || !list.length) return null;
  let best = null, bestD = maxDist;
  for (const lm of list) {
    let d = Math.hypot(px - lm.x, py - lm.y);
    const np = npcPos(lm);
    if (np) d = Math.min(d, Math.hypot(px - np.x, py - np.y));
    if (d <= bestD) { bestD = d; best = lm; }
  }
  return best;
}

/** HUD 交互提示文本，例如 "[F] 与太虚仙子·云渺交谈" */
export function getLandmarkPromptLabel(lm) {
  const def = DEF_BY_ID[lm?.id];
  if (!def) return '';
  if (def.npc && !lm.npcRecruited) return `[F] 与${def.npc.name}交谈`;
  return `[F] 观景·${def.name}`;
}

// ============================== 渲染 ==============================
function glow(ctx, x, y, r, rgb, a) {
  if (a <= 0.003) return;
  const gr = ctx.createRadialGradient(x, y, 0, x, y, r);
  gr.addColorStop(0, `rgba(${rgb},${a.toFixed(3)})`);
  gr.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = gr;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

const RUNES = [
  [0b01110, 0b10101, 0b11111, 0b00100, 0b01010],
  [0b00100, 0b11111, 0b00100, 0b01110, 0b10001],
  [0b10001, 0b01010, 0b00100, 0b01010, 0b10001],
  [0b11111, 0b00100, 0b01110, 0b00100, 0b11111],
  [0b01010, 0b11111, 0b01010, 0b11111, 0b01010],
  [0b00100, 0b01010, 0b10001, 0b01010, 0b00100],
];
function drawRune(ctx, x, y, idx, color) {
  const rows = RUNES[idx % RUNES.length];
  ctx.fillStyle = color;
  for (let ry = 0; ry < 5; ry++) for (let rx = 0; rx < 5; rx++) {
    if (rows[ry] & (1 << (4 - rx))) ctx.fillRect(Math.floor(x) + rx, Math.floor(y) + ry, 1, 1);
  }
}

function drawSparkle(ctx, x, y, s, color) {
  ctx.fillStyle = color;
  const X = Math.floor(x), Y = Math.floor(y);
  ctx.fillRect(X, Y, 2, 2);
  if (s > 0.5) { ctx.fillRect(X - 2, Y, 1, 2); ctx.fillRect(X + 3, Y, 1, 2); ctx.fillRect(X, Y - 2, 2, 1); ctx.fillRect(X, Y + 3, 2, 1); }
}

function drawMiniSword(ctx, x, y, angle, front) {
  ctx.save();
  ctx.translate(Math.floor(x), Math.floor(y));
  ctx.rotate(angle);
  const a = front ? 0.96 : 0.48;
  // 剑气微光晕
  ctx.globalAlpha = a * 0.35;
  ctx.fillStyle = '#22d3ee';
  ctx.fillRect(-6, -2, 14, 4);
  // 剑锋与剑身
  ctx.globalAlpha = a;
  ctx.fillStyle = '#67e8f9';
  ctx.fillRect(-4, -1, 10, 2);
  ctx.fillStyle = '#ecfeff';
  ctx.fillRect(-2, -1, 9, 1);
  ctx.fillRect(6, 0, 2, 1);
  // 鎏金剑格与短柄
  ctx.fillStyle = '#fde047';
  ctx.fillRect(-5, -2, 2, 4);
  ctx.fillStyle = '#92400e';
  ctx.fillRect(-7, -1, 2, 2);
  // 剑尾流光残影
  ctx.globalAlpha = a * 0.55;
  ctx.fillStyle = '#a5f3fc';
  ctx.fillRect(-10, 0, 3, 1);
  ctx.restore();
}

function drawPixelRipple(ctx, cx, cy, rx, ry, color, alpha) {
  if (alpha <= 0.02 || rx < 2 || ry < 1) return;
  ctx.save();
  ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
  ctx.fillStyle = color;
  const steps = Math.max(14, Math.min(36, Math.round((rx + ry) * 1.4)));
  for (let i = 0; i < steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    const pxX = Math.floor(cx + Math.cos(a) * rx);
    const pxY = Math.floor(cy + Math.sin(a) * ry);
    ctx.fillRect(pxX, pxY, 2, 1);
  }
  ctx.restore();
}

function drawPixelLightning(ctx, x0, y0, x1, y1, seed, color) {
  const mx1 = x0 + (x1 - x0) * 0.35 + (h1(seed * 3.1) - 0.5) * 10;
  const my1 = y0 + (y1 - y0) * 0.35 + (h1(seed * 5.7) - 0.5) * 8;
  const mx2 = x0 + (x1 - x0) * 0.70 + (h1(seed * 7.3) - 0.5) * 10;
  const my2 = y0 + (y1 - y0) * 0.70 + (h1(seed * 9.1) - 0.5) * 8;
  const pts = [[x0, y0], [mx1, my1], [mx2, my2], [x1, y1]];
  ctx.fillStyle = color;
  for (let s = 0; s < pts.length - 1; s++) {
    const [ax, ay] = pts[s], [bx, by] = pts[s + 1];
    const n = Math.max(3, Math.ceil(Math.hypot(bx - ax, by - ay) / 2));
    for (let k = 0; k <= n; k++) {
      const t = k / n;
      ctx.fillRect(Math.floor(ax + (bx - ax) * t), Math.floor(ay + (by - ay) * t), 2, 2);
    }
  }
}

function drawDiamondCrystal(ctx, x, y, size, color, coreColor) {
  const X = Math.floor(x), Y = Math.floor(y);
  ctx.fillStyle = color;
  if (size <= 1) {
    ctx.fillRect(X, Y - 1, 1, 3);
    ctx.fillRect(X - 1, Y, 3, 1);
    ctx.fillStyle = coreColor;
    ctx.fillRect(X, Y, 1, 1);
  } else {
    ctx.fillRect(X, Y - 2, 2, 6);
    ctx.fillRect(X - 1, Y - 1, 4, 4);
    ctx.fillRect(X - 2, Y, 6, 2);
    ctx.fillStyle = coreColor;
    ctx.fillRect(X, Y, 2, 2);
  }
}

function drawFx(ctx, lm, spr, ox, oy, elapsed) {
  const id = lm.id;
  const S = SCALE;
  const W = spr.w * S, H = spr.h * S;
  const seed = lm.tx * 31 + lm.ty * 17;
  ctx.save();
  if (id === 'peach_tree') {
    // 桃林粉霞与金色灵脉暖光双层氛围
    const breath = 0.5 + 0.5 * Math.sin(elapsed * 1.6);
    glow(ctx, ox + W / 2, oy + H * 0.34, 86, '249,168,212', 0.11 + 0.05 * breath);
    glow(ctx, ox + W / 2, oy + H * 0.78, 56, '253,224,71', 0.07 + 0.04 * Math.sin(elapsed * 2.1 + 1));

    // 持续飘落粉色像素桃花瓣（24 片，风中翻飞落英）
    for (let i = 0; i < 24; i++) {
      const T = 3.8 + h1(seed + i) * 3.4;
      const t = ((elapsed + h1(seed + i * 7) * T) % T) / T;
      const sx = ox + 10 + h1(seed + i * 3) * (W - 20);
      const sy = oy + 14 + h1(seed + i * 5) * 56;
      const breeze = Math.sin(elapsed * 0.9 + i * 0.4) * 5;
      const x = sx + Math.sin(t * 6.8 + i) * 10 + t * 28 + breeze;
      const y = sy + t * (H - (sy - oy) - 2);
      const a = t < 0.1 ? t * 10 : t > 0.84 ? (1 - t) / 0.16 : 0.95;
      ctx.globalAlpha = Math.max(0, Math.min(1, a));
      ctx.fillStyle = i % 4 === 0 ? '#fff1f2' : i % 3 === 0 ? '#fdf2f8' : i % 2 === 0 ? '#f9a8d4' : '#f472b6';
      const flip = Math.floor(t * 15 + i) % 3;
      if (flip === 0) ctx.fillRect(Math.floor(x), Math.floor(y), 3, 2);
      else if (flip === 1) ctx.fillRect(Math.floor(x), Math.floor(y), 2, 3);
      else ctx.fillRect(Math.floor(x), Math.floor(y), 2, 2);
    }

    // 升腾的金色灵气微粒（自树根与祈愿红绸袅袅上浮）
    for (let i = 0; i < 14; i++) {
      const T = 3.4 + h1(seed + i * 19) * 2.8;
      const t = ((elapsed + h1(seed + i * 23) * T) % T) / T;
      const x = ox + W * 0.18 + h1(seed + i * 29) * (W * 0.64) + Math.sin(t * 5.2 + i * 1.7) * 7;
      const y = oy + H - 8 - t * (H * 0.86);
      const fade = Math.sin(t * Math.PI);
      const tw = 0.6 + 0.4 * Math.sin(elapsed * 5.5 + i * 2.1);
      ctx.globalAlpha = Math.max(0, Math.min(1, fade * tw));
      glow(ctx, x, y, 7, '253,224,71', fade * tw * 0.32);
      if (i % 3 === 0) {
        drawSparkle(ctx, x, y, tw, '#fef08a');
      } else {
        ctx.fillStyle = i % 2 === 0 ? '#fde047' : '#fef9c3';
        ctx.fillRect(Math.floor(x), Math.floor(y), 2, 2);
      }
    }
    ctx.globalAlpha = 1;
  } else if (id === 'sword_tomb') {
    const bx = ox + 32 * S, by = oy + 28 * S;
    const pulse = 0.5 + 0.5 * Math.sin(elapsed * 2.2);
    glow(ctx, bx, by, 76, '103,232,249', 0.13 + 0.07 * pulse);
    glow(ctx, bx, by + 34, 52, '34,211,238', 0.08 + 0.05 * pulse);

    // 镇岳巨剑剑身流光扫过
    const sweep = (elapsed * 36) % 92;
    if (sweep < 56) {
      ctx.fillStyle = 'rgba(236,254,255,0.68)';
      ctx.fillRect(ox + 30 * S, oy + 14 * S + Math.floor(sweep), 4 * S, 3);
    }

    // 残剑周围缓慢升腾的青白剑气火花（16 缕）
    for (let i = 0; i < 16; i++) {
      const T = 2.8 + h1(seed + i * 11) * 2.4;
      const t = ((elapsed + h1(seed + i * 17) * T) % T) / T;
      const x = ox + 12 + h1(seed + i * 7) * (W - 24) + Math.sin(t * 4.5 + i) * 4;
      const y = oy + H - 10 - t * (H * 0.78);
      const fade = Math.sin(t * Math.PI);
      ctx.globalAlpha = Math.max(0, Math.min(1, fade * 0.92));
      if (i % 3 === 0) {
        // 细长竖向青白剑气丝
        ctx.fillStyle = '#a5f3fc';
        ctx.fillRect(Math.floor(x), Math.floor(y), 1, 5);
        ctx.fillStyle = '#ecfeff';
        ctx.fillRect(Math.floor(x), Math.floor(y), 1, 2);
      } else {
        ctx.fillStyle = i % 2 === 0 ? '#ecfeff' : '#67e8f9';
        ctx.fillRect(Math.floor(x), Math.floor(y), 2, 2);
      }
    }

    // 环绕巨剑的 4 柄微光小剑 + 4 枚古篆符文（立体前后遮挡感）
    for (let i = 0; i < 4; i++) {
      const a = elapsed * 1.15 + i * (Math.PI / 2);
      const rx = bx + Math.cos(a) * 46;
      const ry = by - 2 + Math.sin(a) * 14 + Math.sin(elapsed * 2.6 + i * 1.4) * 3;
      const front = Math.sin(a) >= 0;
      const tangent = Math.atan2(Math.cos(a) * 14, -Math.sin(a) * 46);
      drawMiniSword(ctx, rx, ry, tangent, front);
    }
    for (let i = 0; i < 4; i++) {
      const a = -elapsed * 0.75 + i * (Math.PI / 2) + 0.4;
      const rx = bx + Math.cos(a) * 34 - 2;
      const ry = by - 14 + Math.sin(a) * 10 + Math.sin(elapsed * 2 + i) * 2;
      const front = Math.sin(a) > 0;
      const al = front ? 0.92 : 0.42;
      ctx.globalAlpha = al * 0.32;
      ctx.fillStyle = '#22d3ee'; ctx.fillRect(Math.floor(rx) - 1, Math.floor(ry) - 1, 7, 7);
      ctx.globalAlpha = al;
      drawRune(ctx, rx, ry, i + seed, front ? '#a5f3fc' : '#22d3ee');
    }
    ctx.globalAlpha = 1;
  } else if (id === 'jade_pavilion') {
    // 四盏红灯笼暖光 + 池面红灯倒影微晃
    for (const [lx, ly] of spr.lanterns || []) {
      const fl = 0.76 + 0.24 * Math.sin(elapsed * 5.3 + lx) + (h1(Math.floor(elapsed * 9) + lx) - 0.5) * 0.12;
      glow(ctx, ox + lx * S + 1, oy + ly * S + 1, 24, '248,113,113', 0.34 * fl);
      glow(ctx, ox + lx * S + 1, oy + ly * S + 1, 8, '254,240,138', 0.52 * fl);
      // 池中倒影水光
      if (ly > 20) {
        const refY = oy + 49 * S;
        const wob = Math.sin(elapsed * 3.4 + lx) * 2;
        ctx.fillStyle = `rgba(248,113,113,${(0.28 * fl).toFixed(2)})`;
        ctx.fillRect(Math.floor(ox + lx * S - 3 + wob), Math.floor(refY), 8, 2);
        ctx.fillStyle = `rgba(254,240,138,${(0.22 * fl).toFixed(2)})`;
        ctx.fillRect(Math.floor(ox + lx * S - 1 - wob), Math.floor(refY + 3), 4, 1);
      }
    }

    // 池面周期性绽放淡青水纹涟漪（5 处错峰扩散）
    const ripplePts = [[22, 47], [40, 49], [58, 46], [31, 51], [49, 45]];
    ripplePts.forEach(([rpx, rpy], i) => {
      const T = 3.2 + (i % 3) * 0.7;
      const t = ((elapsed + i * 0.85) % T) / T;
      const rx = 3 + t * 18;
      const ry = 1.2 + t * 5.2;
      const alpha = (1 - t) * (t < 0.12 ? t / 0.12 : 0.72);
      drawPixelRipple(ctx, ox + rpx * S, oy + rpy * S, rx, ry, '#a5f3fc', alpha);
      if (t > 0.25) {
        const t2 = t - 0.25;
        drawPixelRipple(ctx, ox + rpx * S, oy + rpy * S, 2 + t2 * 14, 1 + t2 * 4, '#e0f2fe', (1 - t) * 0.45);
      }
    });

    // 池面飘浮的淡青萤光雾气（4 缕柔和雾带）
    for (let i = 0; i < 4; i++) {
      const mx = ox + W * 0.5 + Math.sin(elapsed * 0.42 + i * 1.6) * (W * 0.28);
      const my = oy + H * 0.80 + Math.cos(elapsed * 0.65 + i * 1.1) * 5;
      const ma = 0.08 + 0.05 * Math.sin(elapsed * 1.4 + i * 1.9);
      glow(ctx, mx, my, 28 + (i % 2) * 8, i % 2 === 0 ? '94,234,212' : '165,243,252', ma);
    }

    // 池面星点波光
    for (let i = 0; i < 12; i++) {
      const tw = Math.sin(elapsed * 3.2 + i * 1.7);
      if (tw < 0.35) continue;
      const x = ox + (10 + h1(seed + i) * 60) * S, y = oy + (43 + h1(seed + i * 9) * 9) * S;
      ctx.fillStyle = `rgba(224,251,255,${((tw - 0.35) * 1.1).toFixed(2)})`;
      ctx.fillRect(Math.floor(x), Math.floor(y), 2, 1);
    }

    // 灵泉萤火（9 点流萤）
    for (let i = 0; i < 9; i++) {
      const x = ox + W / 2 + Math.sin(elapsed * (0.55 + (i % 3) * 0.12) + i * 2.1) * (W * 0.42);
      const y = oy + H * 0.64 + Math.cos(elapsed * 0.9 + i * 1.3) * 19;
      const a = 0.45 + 0.5 * Math.sin(elapsed * 4.2 + i * 1.5);
      glow(ctx, x, y, 8, i % 2 === 0 ? '190,242,100' : '94,234,212', a * 0.46);
      ctx.fillStyle = i % 2 === 0 ? `rgba(236,252,203,${a.toFixed(2)})` : `rgba(165,243,252,${a.toFixed(2)})`;
      ctx.fillRect(Math.floor(x), Math.floor(y), 2, 2);
    }
  } else if (id === 'rail_overpass') {
    const b = spr.board;
    // 桥头破损霓虹灯牌高频微闪 + 偶发故障熄灭与色差撕裂
    const fastTick = Math.floor(elapsed * 22);
    const hf = h1(fastTick + seed);
    const burstCycle = (elapsed * 0.65 + h1(seed + 9)) % 2.4;
    const inGlitchBurst = burstCycle < 0.38;
    const on = inGlitchBurst ? hf > 0.42 : hf > 0.08;

    if (b) {
      const bx = ox + b.x * S, by = oy + b.y * S;
      const bw = b.w * S, bh = b.h * S;
      if (on) {
        const intensity = inGlitchBurst ? (0.45 + hf * 0.55) : (0.85 + 0.15 * Math.sin(elapsed * 28));
        glow(ctx, bx + bw * 0.5, by + bh * 0.5, 52, '56,249,215', 0.25 * intensity);
        // 桥下霓虹余光映射
        glow(ctx, bx + bw * 0.5, oy + H - 6, 36, '34,211,238', 0.10 * intensity);

        const jitterX = inGlitchBurst && hf > 0.72 ? (hf > 0.86 ? 2 : -2) : 0;
        const lines = ['灵枢', '高铁', '欢迎乘坐'];
        const txt = lines[Math.floor(elapsed / 2.6) % lines.length];
        ctx.font = 'bold 8px Microsoft YaHei';
        ctx.textAlign = 'center';
        if (inGlitchBurst && jitterX !== 0) {
          ctx.fillStyle = 'rgba(244,114,182,0.85)';
          ctx.fillText(txt, bx + b.w - jitterX, by + 11);
        }
        ctx.fillStyle = hf > 0.88 ? '#ffffff' : '#67e8f9';
        ctx.fillText(txt, bx + b.w + jitterX, by + 11);

        // 故障水平扫描条纹
        ctx.fillStyle = 'rgba(103,232,249,0.88)';
        const scroll = (elapsed * 24) % (bw - 6);
        ctx.fillRect(Math.floor(bx + 3 + scroll), Math.floor(by + bh - 6), 6, 2);
        ctx.fillStyle = 'rgba(244,114,182,0.78)';
        ctx.fillRect(Math.floor(bx + 2), Math.floor(by + 14), bw - 4, 1);
        if (inGlitchBurst) {
          const tearY = by + 2 + Math.floor(hf * (bh - 5));
          ctx.fillStyle = 'rgba(236,254,255,0.72)';
          ctx.fillRect(bx + 1, tearY, bw - 2, 1);
        }
      }

      // 霓虹灯牌断线角故障电弧 & 溅射电火花
      const sparkOriginX = bx + 2;
      const sparkOriginY = by + bh - 2;
      if (inGlitchBurst && hf > 0.52) {
        glow(ctx, sparkOriginX, sparkOriginY, 18, '56,249,215', 0.45);
        drawPixelLightning(ctx, sparkOriginX, sparkOriginY, sparkOriginX - 10, sparkOriginY + 12, fastTick, '#ecfeff');
      }
      for (let i = 0; i < 8; i++) {
        const T = 0.95 + h1(seed + i * 13) * 0.9;
        const t = ((elapsed + h1(seed + i * 19) * T) % T) / T;
        if (t > 0.58) continue;
        const vx = -14 + (h1(seed + i * 29 + Math.floor(elapsed / T)) - 0.3) * 28;
        const vy = -18 - h1(seed + i * 31) * 22;
        const x = sparkOriginX + vx * t;
        const y = sparkOriginY + vy * t + 145 * t * t;
        ctx.fillStyle = t < 0.16 ? '#ffffff' : t < 0.34 ? '#67e8f9' : '#fb923c';
        ctx.fillRect(Math.floor(x), Math.floor(y), 2, 2);
      }
    }

    // 断桥外露钢筋周期性电火花溅落
    for (let idx = 0; idx < (spr.rebar || []).length; idx++) {
      const [rx, ry] = spr.rebar[idx];
      const oxR = ox + rx * S, oyR = oy + ry * S;
      const cycle = (elapsed * 1.05 + h1(rx + seed + idx * 5)) % 1.45;
      if (cycle < 0.16) {
        glow(ctx, oxR, oyR, 12, '254,240,138', 0.5);
        drawPixelLightning(ctx, oxR, oyR, oxR + 8, oyR + 6, fastTick + idx * 7, '#fef08a');
      }
      for (let k = 0; k < 2; k++) {
        const t = (cycle + k * 0.12) % 1.45;
        if (t > 0.55) continue;
        const dir = k === 0 ? 1 : -0.6;
        const x = oxR + dir * t * 18;
        const y = oyR - t * 10 + t * t * 115;
        ctx.fillStyle = t < 0.18 ? '#ffffff' : t < 0.34 ? '#fef08a' : '#fb923c';
        ctx.fillRect(Math.floor(x), Math.floor(y), 2, 2);
      }
    }
  } else if (id === 'frost_monolith') {
    const cxP = ox + 32 * S;
    const tipY = oy + 6;
    const pulse = 0.5 + 0.5 * Math.sin(elapsed * 1.4);
    glow(ctx, cxP, oy + H * 0.45, 76, '165,243,252', 0.15 + 0.06 * pulse);
    glow(ctx, cxP, tipY + 4, 44, '52,211,153', 0.14 + 0.08 * Math.sin(elapsed * 1.9));

    // 柱顶向天际升起的半透明极光光幕（青绿 / 冰蓝 / 淡紫流动帘幕）
    for (let col = -4; col <= 4; col++) {
      const sway = Math.sin(elapsed * 1.7 + col * 0.7) * 5;
      const colX = Math.floor(cxP + col * 5 + sway);
      const colH = 38 + Math.round(Math.sin(elapsed * 2.1 + col * 1.2) * 14) + (4 - Math.abs(col)) * 7;
      const gr = ctx.createLinearGradient(colX, tipY + 6, colX, tipY - colH);
      const rgb = Math.abs(col) <= 1 ? '103,232,249' : (col % 2 === 0 ? '52,211,153' : '192,132,252');
      const baseA = (0.28 - Math.abs(col) * 0.045) * (0.8 + 0.2 * pulse);
      gr.addColorStop(0, `rgba(${rgb},${Math.max(0.03, baseA).toFixed(3)})`);
      gr.addColorStop(0.55, `rgba(${rgb},${Math.max(0.01, baseA * 0.55).toFixed(3)})`);
      gr.addColorStop(1, `rgba(${rgb},0)`);
      ctx.fillStyle = gr;
      ctx.fillRect(colX - 2, tipY - colH, 5, colH + 8);
    }

    // 晶柱流光上升
    const band = (elapsed * 42) % (H + 40) - 20;
    if (band > 6 && band < H - 16) {
      ctx.fillStyle = 'rgba(255,255,255,0.44)';
      ctx.fillRect(Math.floor(cxP - 12), Math.floor(oy + H - band), 24, 3);
    }

    // 柱顶向天际缓缓升腾的半透明极光冰晶微粒（20 颗棱晶与雪星）
    for (let i = 0; i < 20; i++) {
      const T = 3.2 + h1(i + seed * 2) * 2.8;
      const t = ((elapsed + h1(i * 11 + seed) * T) % T) / T;
      const spread = (h1(seed + i * 13) - 0.5) * (28 + t * 24);
      const x = cxP + spread + Math.sin(t * 4.5 + i * 1.3) * 6;
      const startY = i < 12 ? (tipY + 18 - h1(i * 5) * 16) : (oy + H - 24);
      const rise = i < 12 ? 68 : (H * 0.85 + 24);
      const y = startY - t * rise;
      const fade = Math.sin(t * Math.PI);
      const col = i % 3 === 0 ? '103,232,249' : i % 3 === 1 ? '110,231,183' : '216,180,254';
      ctx.globalAlpha = Math.max(0, Math.min(1, fade * 0.82));
      if (i % 4 === 0) {
        drawDiamondCrystal(ctx, x, y, 2, `rgba(${col},0.78)`, 'rgba(255,255,255,0.95)');
      } else if (i % 2 === 0) {
        drawDiamondCrystal(ctx, x, y, 1, `rgba(${col},0.82)`, '#ffffff');
      } else {
        ctx.fillStyle = `rgba(${col},0.85)`;
        ctx.fillRect(Math.floor(x), Math.floor(y), 2, 2);
      }
    }
    ctx.globalAlpha = 1;

    // 晶面星芒闪烁
    for (let i = 0; i < 14; i++) {
      const tw = 0.5 + 0.5 * Math.sin(elapsed * (2 + h1(i + seed) * 2) + i * 2.3);
      if (tw < 0.35) continue;
      const x = ox + 10 + h1(seed + i * 4) * (W - 20);
      const y = oy + 6 + h1(seed + i * 6) * (H - 30);
      drawSparkle(ctx, x, y, tw, `rgba(240,253,255,${tw.toFixed(2)})`);
    }
  } else if (id === 'volcano_forge') {
    const mx = ox + (spr.mouth?.x || 32) * S, my = oy + (spr.mouth?.y || 20) * S;
    const taijiY = oy + 33 * S;
    const pulse = 0.72 + 0.28 * Math.sin(elapsed * 3.1);
    glow(ctx, mx, my, 86, '249,115,22', 0.24 * pulse);
    glow(ctx, mx, my + 72, 74, '239,68,68', 0.12 * pulse);

    // 鼎腹太极热浪微光（旋转阴阳双弧微粒 + 金红脉动光环）
    glow(ctx, mx, taijiY, 24, '253,224,71', 0.18 + 0.10 * Math.sin(elapsed * 2.8));
    for (let k = 0; k < 2; k++) {
      const a = elapsed * 1.8 + k * Math.PI;
      const tx = mx + Math.cos(a) * 12;
      const ty = taijiY + Math.sin(a) * 12;
      ctx.fillStyle = k === 0 ? 'rgba(254,249,195,0.92)' : 'rgba(251,146,60,0.90)';
      ctx.fillRect(Math.floor(tx) - 1, Math.floor(ty) - 1, 3, 3);
      const tx2 = mx + Math.cos(a - 0.35) * 12;
      const ty2 = taijiY + Math.sin(a - 0.35) * 12;
      ctx.fillStyle = k === 0 ? 'rgba(253,224,71,0.55)' : 'rgba(239,68,68,0.55)';
      ctx.fillRect(Math.floor(tx2), Math.floor(ty2), 2, 2);
    }

    // 炉口升腾的太极热浪波纹（扭曲空气微光带）
    for (let i = 0; i < 4; i++) {
      const T = 2.0 + i * 0.35;
      const t = ((elapsed + i * 0.5) % T) / T;
      const wy = my - 10 - t * 62;
      const half = 24 - t * 8;
      const alpha = Math.sin(t * Math.PI) * 0.30;
      ctx.fillStyle = i % 2 === 0 ? `rgba(254,215,170,${alpha.toFixed(2)})` : `rgba(253,186,116,${alpha.toFixed(2)})`;
      for (let seg = -4; seg <= 4; seg++) {
        const sx = mx + (seg / 4) * half;
        const sy = wy + Math.sin(elapsed * 7 + seg * 1.1 + i) * 2.5;
        ctx.fillRect(Math.floor(sx), Math.floor(sy), 4, 2);
      }
    }

    // 鼎口尖锐跃动火舌
    for (let i = 0; i < 7; i++) {
      const fx = mx - 30 + i * 10;
      const fh = 9 + Math.abs(Math.sin(elapsed * 6.4 + i * 1.7)) * 16 + h1(Math.floor(elapsed * 12) + i) * 4;
      const sway = Math.round(Math.sin(elapsed * 8 + i) * 1.5);
      ctx.fillStyle = '#dc2626';
      ctx.fillRect(Math.floor(fx), Math.floor(my - fh * 0.72), 6, Math.ceil(fh * 0.72));
      ctx.fillRect(Math.floor(fx + 1 + sway), Math.floor(my - fh), 4, Math.ceil(fh * 0.38));
      ctx.fillStyle = '#f97316';
      ctx.fillRect(Math.floor(fx + 1), Math.floor(my - fh * 0.68), 4, Math.ceil(fh * 0.68));
      ctx.fillStyle = '#fef08a';
      ctx.fillRect(Math.floor(fx + 2), Math.floor(my - fh * 0.42), 2, Math.ceil(fh * 0.42));
    }

    // 炉口持续喷涌的炽热火星（24 颗，弧线喷射 + 渐暗余烬）
    for (let i = 0; i < 24; i++) {
      const T = 1.6 + h1(i + seed) * 1.8;
      const t = ((elapsed + h1(i * 5 + 1) * T) % T) / T;
      const vx = (h1(i * 3 + seed) - 0.5) * 76;
      const x = mx + vx * (0.35 + t * 0.75) + Math.sin(t * 9 + i) * 5;
      const y = my - 6 - t * (82 + h1(i * 11) * 34) + (i % 4 === 0 ? t * t * 28 : 0);
      ctx.fillStyle = t < 0.22 ? '#fef9c3' : t < 0.52 ? '#fde047' : t < 0.8 ? '#f97316' : '#dc2626';
      ctx.globalAlpha = Math.max(0, 1 - t * 0.82);
      const sz = t < 0.35 && i % 3 === 0 ? 3 : 2;
      ctx.fillRect(Math.floor(x), Math.floor(y), sz, sz);
    }
    ctx.globalAlpha = 1;
  } else if (id === 'abyss_stele') {
    const breath = 0.5 + 0.5 * Math.sin(elapsed * 1.85);
    const shift = 0.5 + 0.5 * Math.sin(elapsed * 0.95); // 紫 ↔ 青 呼吸交替
    const auraRgb = shift > 0.5 ? '147,51,234' : '34,211,238';
    glow(ctx, ox + W / 2, oy + H * 0.45, 88, auraRgb, 0.13 + 0.11 * breath);
    glow(ctx, ox + W / 2, oy + H * 0.85, 58, '168,85,247', 0.10 + 0.06 * (1 - shift));

    // 碑身古神符文周期性紫青呼吸闪烁（逐行波浪流转）
    for (const [gx, gy] of spr.glyphs || []) {
      const wave = 0.5 + 0.5 * Math.sin(elapsed * 2.4 - gy * 0.16);
      const cyanMix = 0.5 + 0.5 * Math.sin(elapsed * 1.15 - gy * 0.08 + gx * 0.05);
      const rC = Math.round(192 * (1 - cyanMix) + 34 * cyanMix);
      const gC = Math.round(132 * (1 - cyanMix) + 211 * cyanMix);
      const bC = Math.round(252 * (1 - cyanMix) + 238 * cyanMix);
      const a = 0.24 + wave * 0.72;
      ctx.fillStyle = wave > 0.93 ? `rgba(250,204,21,${a.toFixed(2)})` : `rgba(${rC},${gC},${bC},${a.toFixed(2)})`;
      ctx.fillRect(ox + gx * S, oy + gy * S, S, S);
    }

    // 螭首冥瞳紫青呼吸凝视
    if (spr.eye) {
      const ex = ox + spr.eye.x * S + 1, ey = oy + spr.eye.y * S + 1;
      glow(ctx, ex, ey, 18, shift > 0.45 ? '216,180,254' : '103,232,249', 0.36 + breath * 0.48);
      ctx.fillStyle = shift > 0.45 ? '#f5d0fe' : '#a5f3fc';
      ctx.fillRect(Math.floor(ex - 1), Math.floor(ey - 1), 2, 2);
    }

    // 飘散幽魂光点（16 缕紫青幽火螺旋与飘散魂点）
    for (let i = 0; i < 16; i++) {
      const T = 3.6 + h1(i + seed) * 2.6;
      const t = ((elapsed + h1(i * 7 + 3) * T) % T) / T;
      const spiral = i < 10;
      let x, y;
      if (spiral) {
        const a = t * Math.PI * 3.2 + i * 1.1;
        const rad = 26 + (i % 3) * 8 + t * 14;
        x = ox + W / 2 + Math.cos(a) * rad;
        y = oy + H - 18 - t * (H - 12);
      } else {
        const dirX = (h1(seed + i * 19) - 0.5) * 96;
        x = ox + W / 2 + dirX * (0.25 + t * 0.85) + Math.sin(t * 6 + i) * 6;
        y = oy + H * 0.65 - t * (H * 0.72);
      }
      const fade = Math.sin(t * Math.PI);
      const isCyan = i % 3 === 0;
      glow(ctx, x + 1, y + 1, 7, isCyan ? '34,211,238' : '192,132,252', fade * 0.36);
      ctx.globalAlpha = Math.max(0, Math.min(1, fade * 0.94));
      ctx.fillStyle = isCyan ? '#22d3ee' : (i % 2 ? '#c084fc' : '#9333ea');
      ctx.fillRect(Math.floor(x), Math.floor(y), 3, 3);
      ctx.fillStyle = isCyan ? '#ecfeff' : '#f5d0fe';
      ctx.fillRect(Math.floor(x) + 1, Math.floor(y) + 1, 1, 1);
      // 微弱魂尾
      ctx.globalAlpha = fade * 0.45;
      ctx.fillStyle = isCyan ? '#67e8f9' : '#a855f7';
      ctx.fillRect(Math.floor(x) + 1, Math.floor(y) + 3, 1, 2);
    }
    ctx.globalAlpha = 1;
  }
  ctx.restore();
}

function drawTag(ctx, x, y, label, near, color) {
  ctx.font = 'bold 9px Microsoft YaHei';
  ctx.textAlign = 'center';
  const tw = Math.ceil(ctx.measureText(label).width) + 12;
  const pxX = Math.floor(x - tw / 2), pxY = Math.floor(y);
  ctx.fillStyle = near ? 'rgba(18,26,24,0.94)' : 'rgba(24,18,14,0.86)';
  ctx.fillRect(pxX, pxY, tw, 13);
  ctx.strokeStyle = near ? '#57c4ad' : '#d8ae5e';
  ctx.lineWidth = 1;
  ctx.strokeRect(pxX + 0.5, pxY + 0.5, tw - 1, 12);
  // 角花
  ctx.fillStyle = color;
  ctx.fillRect(pxX + 1, pxY + 1, 2, 2); ctx.fillRect(pxX + tw - 3, pxY + 1, 2, 2);
  ctx.fillStyle = near ? '#7de8d2' : '#f3e8d2';
  ctx.fillText(label, Math.floor(x), pxY + 10);
}

function drawResidentNpc(ctx, game, lm, def, elapsed, near) {
  const np = npcPos(lm);
  if (!np) return;
  const npc = def.npc;
  const pulse = 0.5 + 0.5 * Math.sin(elapsed * 2.6);
  // 灵光底环 + 光晕
  glow(ctx, np.x, np.y + 4, 30, npc.aura, 0.16 + pulse * 0.14);
  ctx.fillStyle = 'rgba(8,10,14,0.30)';
  ctx.fillRect(Math.floor(np.x - 9), Math.floor(np.y + 9), 18, 3);
  ctx.strokeStyle = `rgba(${npc.aura},${(0.40 + pulse * 0.4).toFixed(2)})`;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.ellipse(np.x, np.y + 10, 14, 5, 0, 0, Math.PI * 2);
  ctx.stroke();
  // 上浮灵尘
  for (let i = 0; i < 5; i++) {
    const t = ((elapsed * 0.45 + i / 5) % 1);
    const x = np.x + Math.sin(i * 2.4 + elapsed) * 12;
    const y = np.y + 8 - t * 40;
    ctx.fillStyle = `rgba(${npc.aura},${(Math.sin(t * Math.PI) * 0.9).toFixed(2)})`;
    ctx.fillRect(Math.floor(x), Math.floor(y), 2, 2);
  }
  const spr = getNpcSprite(game, npc);
  const bob = Math.round(Math.sin(elapsed * 2.2 + lm.tx) * 1.5);
  if (spr) {
    ctx.save();
    if (npc.ox > 0) { // 面向奇观
      ctx.translate(Math.floor(np.x), 0); ctx.scale(-1, 1); ctx.translate(-Math.floor(np.x), 0);
    }
    ctx.drawImage(spr, Math.floor(np.x - 13), Math.floor(np.y - 24 + bob), 26, 34);
    ctx.restore();
  }
  drawTag(ctx, np.x, np.y - 40 + bob, near ? `[F] ${npc.name}` : npc.name, near, `rgb(${npc.aura})`);
}

/**
 * 绘制可视范围内的奇观（需在世界坐标变换下调用，即与地块/建筑相同的 ctx 变换）。
 * @param {CanvasRenderingContext2D} ctx
 * @param {object} world 含 world.landmarks
 * @param {number} minTx @param {number} maxTx @param {number} minTy @param {number} maxTy 可视地块范围
 * @param {number} elapsed 秒
 * @param {object} [game] 可选：传入 game 以启用玩家靠近高亮与 game.sprites 中的仙子/工匠立绘小人
 */
export function drawLandmarks(ctx, world, minTx, maxTx, minTy, maxTy, elapsed = 0, game = null) {
  const list = world?.landmarks;
  if (!ctx || !Array.isArray(list) || !list.length) return;
  const player = game?.player || null;
  const nearest = player ? findNearestLandmark(world, player.x, player.y, 92) : null;
  const prevSmooth = ctx.imageSmoothingEnabled;
  ctx.imageSmoothingEnabled = false;
  for (const lm of list) {
    const def = DEF_BY_ID[lm.id];
    if (!def) continue;
    const fp = footprintOf(lm.id, lm.tx, lm.ty);
    if (fp.x1 + 2 < minTx || fp.x0 - 2 > maxTx || fp.y1 + 2 < minTy || fp.y0 - 4 > maxTy) continue;
    const spr = getLandmarkSprite(lm.id);
    if (!spr) continue;
    const W = spr.w * SCALE, H = spr.h * SCALE;
    const ox = Math.floor(lm.x - W / 2);
    const oy = Math.floor(lm.ty * TILE_SIZE + 30 - H);
    const near = nearest === lm;

    // 靠近时脚下玉光
    if (near) glow(ctx, lm.x, lm.y + 10, 60, def.glow, 0.18 + 0.08 * Math.sin(elapsed * 3));
    ctx.drawImage(spr.canvas, ox, oy, W, H);
    drawFx(ctx, lm, spr, ox, oy, elapsed);

    // 奇观名牌
    const bob = Math.floor(Math.sin(elapsed * 2.4 + lm.tx) * 1.5);
    const npcHere = def.npc && !lm.npcRecruited;
    const label = near && !npcHere ? `[F] ${def.icon} ${def.name}` : `${def.icon} ${def.name}${lm.discovered ? '' : ' ·未探'}`;
    drawTag(ctx, lm.x, oy - 8 + bob, label, near && !npcHere, def.tagColor);

    if (npcHere) drawResidentNpc(ctx, game, lm, def, elapsed, near);
  }
  ctx.imageSmoothingEnabled = prevSmooth;
}

// ============================== 奇观交互与剧情对话 ==============================
const ITEM_NAMES = {
  credits: '灵币', science: '科研', chip: '符篆芯片', icelotus: '寒冰莲', iron: '精铁锭', spirit_stone: '纯化灵石',
  pill_foundation: '筑基灵丹', battery: '灵能电池', mech_core: '天工机甲核', pill_nine_turn: '九转金丹', rice: '灵稻',
  seed_rice: '灵稻种', pill_qi: '聚气丹',
};

function dayKey(game) { return `${game?.year || 1}-${game?.day || 1}`; }

function ensureLandmarkStats(game) {
  if (!game.stats || typeof game.stats !== 'object') game.stats = {};
  if (typeof game.stats.landmarksDiscovered !== 'number') game.stats.landmarksDiscovered = 0;
  if (typeof game.stats.landmarkVisits !== 'number') game.stats.landmarkVisits = 0;
  return game.stats;
}

function playSfx(game, name) { try { game?.audio?.play?.(name); } catch (_) {} }

// 统一结算奖励，返回 "＋60 气血 · ＋35 修为" 摘要
function grant(game, g = {}) {
  const p = game.player || {};
  const parts = [];
  if (g.hp) { const b = p.hp || 0; p.hp = Math.min(p.maxHp || 999, b + g.hp); parts.push(`+${Math.max(0, Math.round(p.hp - b))} 气血`); }
  if (g.sanity) {
    const b = p.sanity ?? 100;
    p.sanity = Math.max(0, Math.min(100, b + g.sanity));
    const dv = Math.round(p.sanity - b);
    parts.push(`${dv >= 0 ? '+' : ''}${dv} 道心`);
  }
  if (g.qi) { const b = p.qi || 0; p.qi = Math.min(p.maxQi || 100, b + g.qi); parts.push(`+${Math.max(0, Math.round(p.qi - b))} 灵气`); }
  if (g.cult) { p.cult = (p.cult || 0) + g.cult; parts.push(`+${g.cult} 修为`); }
  if (g.daoPoints) { p.daoPoints = (p.daoPoints || 0) + g.daoPoints; parts.push(`+${g.daoPoints} 道果`); }
  for (const [k, v] of Object.entries(g.items || {})) {
    if (!v) continue;
    if (typeof game.addItem === 'function') game.addItem(k, v);
    else { game.inv = game.inv || {}; game.inv[k] = (game.inv[k] || 0) + v; }
    parts.push(`+${v} ${ITEM_NAMES[k] || k}`);
  }
  if (p && Number.isFinite(p.x)) {
    try {
      game.spawnFloat?.(p.x, p.y - 30, parts.slice(0, 2).join(' '), g.color || '#fde68a');
      game.spawnParticles?.(p.x, p.y, g.color || '#fde68a', 14);
    } catch (_) {}
  }
  try { game.ui?.updateHud?.(); } catch (_) {}
  return parts.join(' · ');
}

function isCh3Reached(game) {
  return !!game?.tutorialDone || (Number(game?.tutorialStep) || 0) >= 2;
}

function speakerOf(game, def) {
  if (def.npc) return { portraitKey: def.npc.portraitKey, name: def.npc.name, title: def.npc.title, sealText: def.npc.sealText };
  const s = { ...def.speaker };
  if (s.portraitKey === 'player') s.name = game?.player?.name || '掌门';
  return s;
}

function say(game, def, text, choices) {
  const sp = speakerOf(game, def);
  const baseChoices = Array.isArray(choices) && choices.length ? choices.slice() : [{ label: '告辞', style: 'ghost', onClick: () => closeDialogue() }];
  let finalText = text;
  if (game && def?.id) {
    try {
      const ws = getWonderSanctuarySummary(game, def.id);
      if (ws) {
        const extra = [];
        if (ws.nextTier) {
          extra.push({
            label: `修缮圣境阵枢 · 晋升 ${ws.nextTier} 阶（需 ${ws.nextUpgradeCostText || '宗门珍材'}）`,
            style: 'primary',
            onClick: () => {
              upgradeWonderSanctuary(game, def.id);
              closeDialogue();
            },
          });
        }
        if (ws.tier >= 1) {
          extra.push({
            label: ws.riteReady
              ? `发动奇观秘仪【${ws.riteName}】`
              : `奇观秘仪【${ws.riteName}】（冷却 ${Math.ceil(ws.riteCooldown || 0)}s）`,
            style: ws.riteReady ? 'primary' : 'ghost',
            onClick: () => {
              triggerWonderRite(game, def.id);
              closeDialogue();
            },
          });
          extra.push({
            label: '灵脉传送返回【太初本宗】',
            style: 'secondary',
            onClick: () => {
              teleportToWonder(game, 'sect_home');
              closeDialogue();
            },
          });
        }
        if (extra.length > 0) {
          const leaveIdx = baseChoices.findIndex(c => c && (c.style === 'ghost' || /告辞|离开/.test(c.label || '')));
          if (leaveIdx >= 0) baseChoices.splice(leaveIdx, 0, ...extra);
          else baseChoices.push(...extra);
        }
      }
    } catch (_) {}
  }
  return openDialogue(game, { ...sp, text: finalText, choices: baseChoices });
}

const leave = (label = '告辞') => ({ label, style: 'ghost', onClick: () => closeDialogue() });

// —— 各奇观剧情 ——
const FAIRY_LORE = [
  '我本是太虚天外一缕游云，看过十万星河生灭。可这一世，偏偏想留下来看看——凡人能否以一簇篝火，点亮整片多元宇宙。',
  '树上的红绸，是旧世之人留下的心愿：「愿家人平安」「愿明天还有电」「愿春天回来」……春天回来了，写字的人，却大多不在了。',
  '九州之外有星海，星海之外有大千，大千之外，还有万重多元宇宙。掌门若有一日立于诸界之巅，可还记得这棵桃树？',
  '修行不在一朝，宗门不在一人。善待你的门人吧——他们才是你最坚固的道基。',
  '此树每开一次花，九州便多一分灵气。你每救下一个人，这世间便多一分春天。',
];

function interactPeach(game, lm, def, first) {
  const today = dayKey(game);
  const can = lm.lastBlessKey !== today;
  const bless = () => {
    if (lm.lastBlessKey === today) return;
    lm.lastBlessKey = today;
    const sum = grant(game, { hp: 60, sanity: 40, cult: 35, color: '#f9a8d4' });
    playSfx(game, 'coin');
    game.toast?.(`🌸 桃露赐福：${sum}`, 'good');
    game.addLog?.(`🌸 太虚仙子·云渺以千年桃露为掌门洗尘：${sum}`, 'gold');
  };
  const loreChoice = {
    label: '请仙子讲讲往事', style: 'secondary',
    onClick: chain(() => {
      const line = FAIRY_LORE[lm.loreIdx % FAIRY_LORE.length];
      lm.loreIdx += 1;
      say(game, def, line, [
        { label: '再听一段', style: 'secondary', onClick: chain(() => interactPeach(game, lm, def, false)) },
        leave('拜别仙子'),
      ]);
    }),
  };
  let text;
  if (first) {
    text = '掌门可知，此树已守望九州一千三百年。旧世崩塌那夜，万木俱焚，唯它于灰烬中重新抽芽——灵气复苏，便是从这一树桃花开始的。<br>我名云渺，暂居于此。若你倦了，便来树下坐坐。';
  } else if (can) {
    text = '桃露凝于晨光，一日只得一盏。掌门风尘仆仆，且饮此露，洗去一身尘心。';
  } else {
    text = '今日的桃露已经尽了。明日卯时，花心会再结一滴——我替你留着。';
  }
  const choices = [];
  if (can) choices.push({ label: '🌸 承接桃露赐福（气血/道心/+35修为）', style: 'primary', auto: true, onClick: chain(() => { bless(); }) });
  if (!game.wonderBuffs?.springCanopy) {
    choices.push({
      label: '🌿 激活【灵桃护山春风阵】（全宗门人心情恒 +15 · 灵植生机勃发）',
      style: 'gold',
      onClick: chain(() => {
        game.wonderBuffs = game.wonderBuffs || {};
        game.wonderBuffs.springCanopy = true;
        for (const d of game.disciples || []) if (typeof d.mood === 'number') d.mood = Math.min(100, d.mood + 15);
        playSfx(game, 'gong');
        game.toast?.('🌸 已激活奇观【灵桃护山春风阵】：全宗门人沐浴桃风，心情与农耕生机永久提升！', 'good');
      }),
    });
  }
  const guide = getLandmarkExplorationGuide(game);
  if (!guide.allDiscovered) {
    choices.push({
      label: '🧭 询问其余奇观方位', style: 'secondary',
      onClick: chain(() => {
        const gNow = getLandmarkExplorationGuide(game);
        const lines = gNow.undiscovered.map((u) => `· 未知灵境（${u.biomeName}）${u.arrow} ${u.compassText}`).join('<br>');
        say(game, def, `九州天地灵脉彼此相牵，我替你感应到尚有 ${gNow.undiscovered.length} 处奇观未曾踏足：<br>${lines}`, [leave('多谢仙子指路')]);
      }),
    });
  }
  choices.push(loreChoice, leave('拜别仙子'));
  say(game, def, text, choices);
}

function interactSword(game, lm, def, first) {
  const today = dayKey(game);
  const can = lm.lastBlessKey !== today;
  const p = game.player || {};
  const meditate = () => {
    if (lm.lastBlessKey === today) return;
    lm.lastBlessKey = today;
    p.swordComprehension = (p.swordComprehension || 0) + 1;
    const insight = p.swordComprehension % 3 === 0;
    const sum = grant(game, { cult: 55, daoPoints: insight ? 1 : 0, color: '#67e8f9' });
    playSfx(game, insight ? 'gong' : 'coin');
    game.toast?.(`🗡️ 剑冢悟剑：${sum}${insight ? '（剑意大成，顿悟一枚道果！）' : `（剑意感悟 ${p.swordComprehension % 3}/3）`}`, 'good');
    game.addLog?.(`🗡️ 掌门于上古青铜剑冢前静坐，聆听「镇岳」剑鸣：${sum}`, 'gold');
  };
  const text = first
    ? '「吾剑名镇岳，曾斩落三千星辰，终亦折于熵寂。」<br>「后来者，坐下吧——听剑鸣，便是听天地之心。」'
    : can
      ? '「剑可折，道不可屈。四周断刃，皆是不肯低头之人所留。坐下，再听一次吾之剑鸣。」'
      : '「剑意需沉淀。今日已悟，明日再来。」';
  const choices = [];
  if (can) choices.push({ label: '🧘 盘膝悟剑（+55 修为 · 剑意感悟）', style: 'primary', auto: true, onClick: chain(() => { meditate(); }) });
  if (!game.wonderBuffs?.swordArray) {
    choices.push({
      label: '⚔️ 共鸣【镇岳万剑古阵】（永久激活全宗暴击率 +12%）',
      style: 'gold',
      onClick: chain(() => {
        game.wonderBuffs = game.wonderBuffs || {};
        game.wonderBuffs.swordArray = true;
        playSfx(game, 'gong');
        game.toast?.('🗡️ 古剑齐鸣！【镇岳万剑古阵】已长驻护佑：掌门暴击率永久 +12%！', 'good');
      }),
    });
  }
  choices.push({
    label: '🗡️ 叩碑唤请【古剑残魂】试剑切磋（高额掉落精铁与灵石）',
    style: 'secondary',
    onClick: chain(() => {
      closeDialogue();
      if (Array.isArray(game.enemies?.surface)) {
        game.enemies.surface.push({
          id: `sword_phantom_${Date.now()}`, netId: `sword_phantom_${Date.now()}`,
          typeId: 'iron_halberdier', name: '镇岳古剑护法灵',
          x: lm.x + 76, y: lm.y + 32, hp: 320, maxHp: 320, dmg: 26, def: 12, speed: 84,
          behavior: 'shield_wall', aggro: true, phase: 1, facing: 0, vx: 0, vy: 0, atkCd: 0.5,
          burnTimer: 0, slowTimer: 0, frostSlowTimer: 0, stunTimer: 0, hitFlash: 0, kbVx: 0, kbVy: 0,
          fromEvent: true,
        });
        game.toast?.('🗡️ 【镇岳古剑护法灵】已现身碑前，请掌门出招试剑！', 'warn');
      }
    }),
  });
  choices.push(leave('抱拳告退'));
  say(game, def, text, choices);
}

function interactPavilion(game, lm, def, first) {
  const today = dayKey(game);
  const can = lm.lastBlessKey !== today;
  const rest = () => {
    if (lm.lastBlessKey === today) return;
    lm.lastBlessKey = today;
    const p = game.player || {};
    const need = 100 - (p.sanity ?? 100);
    const sum = grant(game, { sanity: Math.max(0, need), qi: p.maxQi || 100, items: { science: 20 }, color: '#5eead4' });
    for (const d of game.disciples || []) if (typeof d.mood === 'number') d.mood = Math.min(100, d.mood + 25);
    playSfx(game, 'coin');
    game.toast?.(`🏮 凭栏小憩：道心澄明、灵气充盈，灵感涌现！门人心境 +25（${sum}）`, 'good');
    game.addLog?.('🏮 碧玉灵泉仙亭：泉声泠泠，红灯映水。掌门道心澄明，灵感如泉涌。', 'gold');
  };
  const text = first
    ? '泉声泠泠，红灯映水，满池莲花开得正好……谁能想到，在这崩塌的旧世与蔓延的尸潮之间，还藏着这样一处安静的地方。<br>或许，修行本就该有这样的停顿。'
    : can
      ? '亭下灵泉依旧，风过檐角，铜铃轻响。坐一会儿吧。'
      : '今日已在此歇过。心既已静，便该回去做事了。';
  const choices = [];
  if (can) choices.push({ label: '🍵 凭栏小憩（道心回满 · 灵感 +20科研）', style: 'primary', auto: true, onClick: chain(() => { rest(); }) });
  choices.push(leave('起身离去'));
  say(game, def, text, choices);
}

function recruitLinShuang(game, lm, def) {
  if (lm.npcRecruited) return false;
  if ((game.disciples || []).some((d) => d && d.name === '林霜')) { lm.npcRecruited = true; return false; }
  const np = npcPos(lm) || { x: lm.x, y: lm.y };
  const d = createDisciple(np.x, np.y, 'worker', '林霜');
  d.bg = '旧世高铁机甲工程师';
  d.trait = { id: 'genius', name: '天工鬼才', sciMult: 1.8, workMult: 1.3, desc: '旧世机甲天才：科研与制造 +80%、干活 +30%' };
  d.level = 3;
  d.maxHp = 130; d.hp = 130;
  d.mood = 95;
  d.portraitKey = 'lin_shuang';
  d.uniqueNpc = 'lin_shuang';
  game.disciples = game.disciples || [];
  game.disciples.push(d);
  lm.npcRecruited = true;
  try { game.spawnParticles?.(np.x, np.y, '#38f9d7', 22); } catch (_) {}
  playSfx(game, 'gong');
  game.toast?.('🌟 旧世机甲工匠【林霜】正式拜入山门！（独特天赋：天工鬼才 · 科研 +80%）', 'good');
  game.addLog?.('🌟 林霜背起工具箱走出高铁残桥：「旧世的科技，不该跟着旧世一起埋掉。」——天才门人加入宗门！', 'gold');
  try { game.ui?.updateHud?.(); } catch (_) {}
  return true;
}

function interactRail(game, lm, def, first) {
  const today = dayKey(game);
  const can = lm.lastBlessKey !== today;
  if (lm.npcRecruited) {
    // 林霜已入宗：残桥维修台仍可每日拾取少量资料
    const sp = { portraitKey: 'player', name: game?.player?.name || '掌门', title: '旧世高铁残桥 · 维修台', sealText: '天工' };
    const choices = [];
    if (can) choices.push({
      label: '🖥️ 检索维修台残存资料（+15 科研）', style: 'primary', auto: true,
      onClick: chain(() => {
        if (lm.lastBlessKey === today) return;
        lm.lastBlessKey = today;
        const sum = grant(game, { items: { science: 15 }, color: '#38f9d7' });
        game.toast?.(`🖥️ 旧世维修台：${sum}`, 'good');
        }),
    });
    choices.push(leave('离开'));
    openDialogue(game, { ...sp, text: can ? '林霜留下的维修台仍在嗡嗡运转，屏幕上滚动着崩塌前的线路图与灵能参数。' : '维修台屏幕上闪过一行字：「今日数据已同步。——林霜」', choices });
    return;
  }
  const gift = () => {
    if (lm.lastBlessKey === today) return;
    lm.lastBlessKey = today;
    const sum = grant(game, { items: { science: 40, chip: 2 }, color: '#38f9d7' });
    playSfx(game, 'coin');
    game.toast?.(`🚄 林霜的旧世研究资料：${sum}`, 'good');
    game.addLog?.(`🚄 林霜从列车黑匣子里抢救出旧世研究资料：${sum}`, 'gold');
  };
  const text = first
    ? '喂！别踩那根电缆——还连着备用电池呢。<br>我叫林霜，崩塌前在高铁机甲维修班。这座桥？以前每天有三百趟车从上面经过，时速四百公里。现在嘛，只剩我和这节车厢了。'
    : can
      ? '又来啦？正好，我刚从车厢黑匣子里导出一批旧世研究资料，还有两枚完好的符篆芯片——你们修仙的人起名字真奇怪，芯片就芯片嘛。'
      : '今天的资料已经给你啦。我还得把这节车厢的灵能核心拆出来……明天再来？';
  const choices = [];
  if (can) choices.push({ label: '📦 接收旧世研究资料（+40 科研 · +2 符篆芯片）', style: 'primary', auto: true, onClick: chain(() => { gift(); }) });
  choices.push({
    label: isCh3Reached(game) ? '🤝 邀请林霜加入宗门' : '🤝 邀请林霜加入宗门（完成第三章后可招募）',
    style: isCh3Reached(game) ? 'gold' : 'secondary',
    onClick: chain(() => {
      if (!isCh3Reached(game)) {
        say(game, def, '想拉我入伙？先让你的宗门像点样子吧——至少，得先搜刮过旧世废墟，证明你们不怕那些东西。', [leave('改日再来')]);
        return;
      }
      say(game, def, '你那个宗门……有工坊吗？有传送带吗？有人能听懂「电磁轨道」四个字吗？<br>……好吧，算我一个。旧世的科技，不该跟着旧世一起埋掉。', [
        { label: '🌟 欢迎入门！', style: 'primary', onClick: chain(() => { recruitLinShuang(game, lm, def); closeDialogue(); }) },
        leave('再考虑一下'),
      ]);
    }),
  });
  choices.push({
    label: game.wonderBuffs?.railFreight ? '🚄 磁浮货运专线运转中（每日自动输运铁铜矿与灵币入库）' : '🛤️ 投入 20 精铁 + 12 赤铜修复【旧世磁浮货运专线】（每日自动送矿入仓）',
    style: 'gold',
    onClick: chain(() => {
      if (game.wonderBuffs?.railFreight) {
        game.toast?.('🚄 旧世磁浮货运专线正全速运转，每日黎明自动将矿石与灵币送达宗门仓库！', 'info');
        return;
      }
      if ((game.inv?.iron || 0) < 20 || (game.inv?.copper || 0) < 12) {
        game.toast?.('修复磁浮货运专线需 20 精铁锭与 12 赤铜锭！', 'warn');
        return;
      }
      game.inv.iron -= 20;
      game.inv.copper -= 12;
      game.wonderBuffs = game.wonderBuffs || {};
      game.wonderBuffs.railFreight = true;
      lm.railRepaired = true;
      playSfx(game, 'gong');
      game.toast?.('🚄 【旧世磁浮货运专线】修复通车！今后每日黎明自动向宗门输送铁矿、铜矿与商贸灵币！', 'good');
      closeDialogue();
    }),
  });
  choices.push({
    label: '询问旧世往事', style: 'secondary',
    onClick: chain(() => say(game, def, '崩塌那天，整条线路的灵能读数一起爆表。列车自动制动，停在了这里。乘客都疏散了……我留下来，是因为总得有人记得这些机器是怎么运转的。', [leave('谢谢你，林霜')])),
  });
  choices.push(leave('告辞'));
  say(game, def, text, choices);
}

function interactFrost(game, lm, def, first) {
  const today = dayKey(game);
  const can = lm.lastBlessKey !== today;
  const touch = () => {
    if (lm.lastBlessKey === today) return;
    lm.lastBlessKey = today;
    const sum = grant(game, { cult: 30, items: { icelotus: 1 }, color: '#a5f3fc' });
    playSfx(game, 'coin');
    game.toast?.(`❄️ 寒玉凝莲：${sum}`, 'good');
    game.addLog?.(`❄️ 昆仑寒玉冰晶柱寒气凝成一朵寒冰莲，飘落掌心：${sum}`, 'gold');
  };
  const text = first
    ? '触手冰寒彻骨。晶柱深处，竟封存着一朵千年寒冰莲——每当有人以掌心灵气相触，寒玉便会凝出一朵新的莲花。<br>传说这是昆仑太阴剑阁留在九州的最后一块玉。'
    : can
      ? '晶柱之上流光缓缓上行，寒莲的影子在冰层里轻轻摇曳。'
      : '晶柱今日已凝过莲花，寒光沉静，似在休憩。';
  const choices = [];
  if (can) choices.push({ label: '✋ 以灵气抚柱（+寒冰莲 · +30 修为）', style: 'primary', auto: true, onClick: chain(() => { touch(); }) });
  choices.push({
    label: '🌧️ 引动太阴甘霖祈雨（立即降下灵雨并自动浇透全宗灵田！）',
    style: 'gold',
    onClick: chain(() => {
      game.weather = 'spirit_rain';
      game.weatherTimer = 140;
      const sw = game.worlds?.surface;
      let wateredCnt = 0;
      if (sw?._tilledCoords instanceof Set) {
        for (const k of sw._tilledCoords) {
          const [tx, ty] = k.split(',').map(Number);
          const row = sw.tiles?.[ty];
          const t = row ? row[tx] : sw.chunks?.get(`${Math.floor(tx / 16)},${Math.floor(ty / 16)}`)?.tiles?.[((ty % 16) + 16) % 16]?.[((tx % 16) + 16) % 16];
          if (t && t.tilled) { t.watered = true; wateredCnt++; }
        }
      }
      playSfx(game, 'gong');
      game.toast?.(`🌧️ 寒玉通天，灵雨倾盆！已唤来太阴灵雨并瞬间润泽 ${wateredCnt} 块灵田！`, 'good');
      closeDialogue();
    }),
  });
  choices.push(leave('离开'));
  say(game, def, text, choices);
}

function interactForge(game, lm, def, first) {
  const today = dayKey(game);
  const can = lm.lastBlessKey !== today;
  const harvest = () => {
    if (lm.lastBlessKey === today) return;
    lm.lastBlessKey = today;
    const sum = grant(game, { items: { iron: 6, spirit_stone: 3 }, color: '#fb923c' });
    playSfx(game, 'coin');
    game.toast?.(`🔥 炉前取材：${sum}`, 'good');
    game.addLog?.(`🔥 赤炎太极炼炉地火翻涌，掌门自鼎中淘得：${sum}`, 'gold');
  };
  const text = first
    ? '炉膛深处地火翻涌，八卦炉纹一明一灭。上古炼器师在此铸过多少神兵，已无从知晓——但鼎中熔金千年未冷，每日都会析出精铁与灵晶。'
    : can
      ? '鼎口火舌吞吐，熔金之中又析出一层新的精铁与灵晶。'
      : '今日的精华已被取尽，熔金需要时间重新沉淀。';
  const choices = [];
  if (can) choices.push({ label: '⚒️ 自鼎中淘取（+6 精铁锭 · +3 纯化灵石）', style: 'primary', auto: true, onClick: chain(() => { harvest(); }) });
  choices.push({
    label: '🔥 借千年地火重铸当前主武器（耗 4 灵石 · 必晋〔仙品/洪荒〕神兵词条！）',
    style: 'gold',
    onClick: chain(() => {
      const wid = game.player?.weapon;
      if (!wid) return;
      if ((game.inv?.spirit_stone || 0) < 4) {
        game.toast?.('地火淬兵需投入 4 枚纯化灵石引燃太极炉心！', 'warn');
        return;
      }
      game.inv.spirit_stone -= 4;
      game.equipAffixes = game.equipAffixes || {};
      const isPrim = Math.random() < 0.38;
      const affixPool = ['thunder_chain', 'vampiric', 'armor_pierce', 'crit_fury', 'swift_wind'];
      const pickAffix = affixPool[Math.floor(Math.random() * affixPool.length)];
      game.equipAffixes[wid] = {
        rarity: isPrim ? 'primordial' : 'immortal',
        affixId: pickAffix,
        bonusMult: isPrim ? 1.65 : 1.38,
        rolls: (game.equipAffixes[wid]?.rolls || 0) + 1,
      };
      playSfx(game, 'gong');
      game.toast?.(`🔥 太极古炉神火冲霄！当前兵器晋升【${isPrim ? '洪荒 1.65×' : '仙品 1.38×'}】并铭刻上古战斗词条！`, 'good');
      closeDialogue();
    }),
  });
  if (!game.wonderBuffs?.volcanoPower) {
    choices.push({
      label: '⚡ 铺设地脉导灵阵（永久为宗门无线输送 +45kW 地火灵能电力！）',
      style: 'secondary',
      onClick: chain(() => {
        game.wonderBuffs = game.wonderBuffs || {};
        game.wonderBuffs.volcanoPower = true;
        playSfx(game, 'gong');
        game.toast?.('⚡ 已将赤炎太极炼炉接入宗门地脉电网，全宗发电量永久 +45kW！', 'good');
        closeDialogue();
      }),
    });
  }
  choices.push(leave('离开'));
  say(game, def, text, choices);
}

function interactStele(game, lm, def, first) {
  const today = dayKey(game);
  const can = lm.lastBlessKey !== today;
  const status = getUltimateQuestStatus(game);
  const prophecy = status.stages.map((s) => `${s.done ? '✅' : s.current ? '▶️' : '⬜'} ${s.name}`).join('　');
  const read = () => {
    if (lm.lastBlessKey === today) return;
    lm.lastBlessKey = today;
    const sum = grant(game, { cult: 45, sanity: -12, color: '#c084fc' });
    playSfx(game, 'gong');
    game.toast?.(`🗿 参悟古神碑文：${sum}（凝视深渊者，深渊亦凝视之）`, 'warn');
    game.addLog?.(`🗿 幽冥古神石碑的金篆灼入识海：${sum}`, 'gold');
  };
  const text = first
    ? '「……后来者，汝可知九州之外尚有星海？星海之外，大千宇宙；大千之外，多元无尽。万界之主，皆曾立于此碑之前，亦皆陨于熵寂。」<br>「欲为多元宇宙之主者，须历六重天劫：残火、开宗、破境、天工、星海、多元。」'
    : `「汝之大道，行至何处？」<br>${prophecy}`;
  const choices = [];
  if (can) choices.push({ label: '👁️ 参悟碑文（+45 修为 · −12 道心）', style: 'danger', auto: true, onClick: chain(() => { read(); }) });
  choices.push({
    label: '📜 查看「终极大道」与奇观方位', style: 'secondary',
    onClick: chain(() => {
      const st = getUltimateQuestStatus(game);
      const lines = st.stages.map((s) => `${s.done ? '✅' : s.current ? '▶️' : '⬜'} 【${s.name}】${s.desc}${s.current ? `（${s.progressText}）` : ''}`).join('<br>');
      const lmLines = st.landmarks.allDiscovered
        ? '🏞️ 九州七大奇观已尽数踏遍。'
        : st.landmarks.undiscovered.map((u) => `🧭 未知奇观（${u.biomeName}）${u.arrow} ${u.compassText}`).join('<br>');
      say(game, def, `「${ULTIMATE_TITLE}」<br>${lines}<br><br>【九州奇观感应 · ${st.landmarks.discoveredCount}/${st.landmarks.total}】<br>${lmLines}`, [leave('退后一步')]);
    }),
  });
  choices.push(leave('退后一步'));
  say(game, def, text, choices);
}

const HANDLERS = {
  peach_tree: interactPeach,
  sword_tomb: interactSword,
  jade_pavilion: interactPavilion,
  rail_overpass: interactRail,
  frost_monolith: interactFrost,
  volcano_forge: interactForge,
  abyss_stele: interactStele,
};

/**
 * 与奇观互动：首次发现奖励 + 每日赐福 + 国风立绘对话（portraits.js 不可用时降级为提示并自动领取赐福）。
 * @returns {boolean} 是否成功触发
 */
export function interactLandmark(game, lm) {
  if (!game || !lm) return false;
  const def = DEF_BY_ID[lm.id];
  const handler = HANDLERS[lm.id];
  if (!def || !handler) return false;
  const stats = ensureLandmarkStats(game);
  const first = !lm.discovered;
  lm.visits = (lm.visits || 0) + 1;
  stats.landmarkVisits += 1;
  if (first) {
    lm.discovered = true;
    const world = game.worlds?.surface;
    const total = Array.isArray(world?.landmarks) ? world.landmarks.length : LANDMARK_DEFS.length;
    const found = Array.isArray(world?.landmarks) ? world.landmarks.filter((l) => l.discovered).length : stats.landmarksDiscovered + 1;
    stats.landmarksDiscovered = Math.max(stats.landmarksDiscovered + 1, found);
    const sum = grant(game, { items: { science: 12 }, color: def.tagColor });
    playSfx(game, 'gong');
    game.toast?.(`${def.icon} 发现九州奇观【${def.name}】！（${stats.landmarksDiscovered}/${total}，${sum}）`, 'good');
    game.addLog?.(`${def.icon} 奇观图录：发现【${def.name}】——${def.blurb}`, 'gold');
    if (stats.landmarksDiscovered >= total && !game.stats.allLandmarksRewarded) {
      game.stats.allLandmarksRewarded = true;
      const bonus = grant(game, { daoPoints: 1, items: { credits: 300 }, color: '#facc15' });
      game.toast?.(`🏞️ 九州奇观尽览！天地馈赠：${bonus}`, 'good');
      game.addLog?.(`🏞️ 掌门踏遍九州七大奇观，胸中自有山河：${bonus}`, 'gold');
    }
  }
  try { handler(game, lm, def, first); } catch (e) { console.warn('[landmarks] interact failed', e); return false; }
  return true;
}

// ============================== 终极大道：多元宇宙之主 ==============================
export const ULTIMATE_TITLE = '终极大道：多元宇宙之主';

function _countTilled(game) {
  const w = game?.worlds?.surface;
  if (!w) return 0;
  // 优先使用 world.js 维护的 O(1) 增量索引，彻底杜绝首播前每帧扫描 9,216 格！
  if (w._tilledCoords instanceof Set) return w._tilledCoords.size;
  if (w._cropCoords instanceof Set) return 4 + w._cropCoords.size;
  if (typeof w._cachedTilledCount === 'number') return w._cachedTilledCount;
  if (!Array.isArray(w.tiles)) return 0;
  let n = 0;
  for (const row of w.tiles) for (const t of row) if (t && t.tilled) n++;
  w._cachedTilledCount = n;
  return n;
}

function _multiverseConquests(game) {
  const layers = game.cosmos?.layers;
  if (!layers || typeof layers !== 'object') return 0;
  let n = 0;
  for (const [k, nodes] of Object.entries(layers)) {
    if (Number(k) < 6 || !Array.isArray(nodes)) continue;
    n += nodes.filter((nd) => nd && nd.faction === 'player' && !nd.isHome).length;
  }
  return n;
}

export const ULTIMATE_STAGES = [
  {
    id: 'ember', idx: 1, name: '残火初醒', icon: '🔥',
    desc: '开垦灵田或度过初夜',
    reward: { credits: 60, seed_rice: 4, rice: 4 },
    check(game) {
      const w = game?.worlds?.surface;
      const cropsIndexed = w?._cropCoords instanceof Set ? w._cropCoords.size : 0;
      const planted = Math.max(game.stats?.cropsPlanted || 0, cropsIndexed);
      const day = game.day || 1;
      const year = game.year || 1;
      const extraTilled = planted > 0 || day > 1 || year > 1 ? 0 : Math.max(0, _countTilled(game) - 4);
      const done = planted > 0 || extraTilled > 0 || day >= 2 || year > 1;
      return { done, pct: done ? 1 : Math.min(0.95, (game.timeOfDay || 8) / 24), text: `播种 ${Math.min(1, planted)}/1 · 第 ${day} 日` };
    },
    lore: '荒原上的一簇残火没有熄灭。你翻开了第一垄灵田，也熬过了第一个漫漫长夜——在这崩塌的世界里，这已是了不起的开始。',
  },
  {
    id: 'sect', idx: 2, name: '开宗立派', icon: '🏯',
    desc: '迎来首批门人（宗门团队 ≥ 2 人），累计赚取 ≥ 200 灵币',
    reward: { credits: 150, science: 40, spirit_stone: 6 },
    check(game, st, catchUp) {
      const team = 1 + (Array.isArray(game.disciples) ? game.disciples.length : 0);
      const earned = Math.floor(st.earned || 0);
      const coinOk = earned >= 200 || (catchUp && (game.inv?.credits || 0) >= 200);
      const done = team >= 2 && coinOk;
      return { done, pct: (Math.min(1, team / 2) + Math.min(1, earned / 200)) / 2, text: `团队 ${Math.min(team, 2)}/2 · 累计灵币 ${Math.min(earned, 200)}/200` };
    },
    lore: '有人循着你的篝火而来，有人愿意称你一声「掌门」。山门虽小，宗旗已立——从今往后，你不再是一个人。',
  },
  {
    id: 'foundation', idx: 3, name: '筑基破境', icon: '⚡',
    desc: '修为突破至筑基期以上，或解锁 ≥ 2 项大道功法',
    reward: { pill_foundation: 1, spirit_stone: 15, daoPoints: 1 },
    check(game) {
      const realm = game.player?.realm || 0;
      const skills = Array.isArray(game.player?.daoSkills) ? game.player.daoSkills.length : 0;
      const done = realm >= 3 || skills >= 2;
      const realmName = REALMS?.[realm]?.name || `第${realm + 1}境`;
      return { done, pct: Math.max(Math.min(1, realm / 3), Math.min(1, skills / 2)), text: `境界 ${realmName} · 功法 ${Math.min(skills, 2)}/2` };
    },
    lore: '灵气在经脉中奔涌如江河，道基已成。凡胎褪去，你第一次听见了天地呼吸的声音。',
  },
  {
    id: 'tiangong', idx: 4, name: '天工兴邦', icon: '⚙️',
    desc: '文明演进至第四纪·灵能电气纪，电网发电 ≥ 60kW',
    reward: { chip: 8, battery: 6, credits: 500 },
    check(game) {
      const era = game.era || 0;
      const gen = Math.round(game.power?.gen || 0);
      const done = era >= 3 && gen >= 60;
      return { done, pct: (Math.min(1, era / 3) + Math.min(1, gen / 60)) / 2, text: `纪元 ${Math.min(era + 1, 4)}/4 · 发电 ${Math.min(gen, 60)}/60kW` };
    },
    lore: '八卦光伏接引日光，九霄雷塔照彻长夜。旧世的科技与上古的道纹在你手中合二为一——万灯通明，天工兴邦。',
  },
  {
    id: 'starsea', idx: 5, name: '逐鹿星海', icon: '🪐',
    desc: '破界升维，跨出九州大陆进入星球/星系/星河疆域（升维至第 2 重尺度）',
    reward: { mech_core: 2, credits: 1500, science: 400 },
    check(game) {
      const ms = game.cosmos?.maxScale || 0;
      return { done: ms >= 2, pct: Math.min(1, ms / 2), text: `疆域尺度 ${Math.min(ms, 2)}/2` };
    },
    lore: '九州已在脚下，沧澜灵星在身后旋转。舰队掠过行星环，宗旗插上异星的山巅——星海，从此是你的猎场。',
  },
  {
    id: 'multiverse', idx: 6, name: '多元宇宙之主', icon: '👑',
    desc: '突破大千宇宙迈入多元宇宙（尺度 ≥ 6），并征服至少 1 座外部位面主宰',
    reward: { credits: 100000, mech_core: 10, pill_nine_turn: 3, daoPoints: 3 },
    check(game) {
      const ms = game.cosmos?.maxScale || 0;
      const conq = _multiverseConquests(game);
      const done = ms >= 6 && conq >= 1;
      return { done, pct: (Math.min(1, ms / 6) * 0.7 + Math.min(1, conq) * 0.3), text: `维度 ${Math.min(ms, 6)}/6 · 外部位面 ${Math.min(conq, 1)}/1` };
    },
    lore: '万重宇宙的星辰为你低垂。',
  },
];

// 主线状态以表世界为锚（world.ultimateQuest 随存档一并保存；开新档自动重置），game.ultimateQuest 为其引用
const _boundWorlds = typeof WeakSet !== 'undefined' ? new WeakSet() : null;
function ensureUltimateState(game) {
  const w = game.worlds?.surface || null;
  let st = w ? w.ultimateQuest : game.ultimateQuest;
  if (!st || typeof st !== 'object') {
    st = {
      stage: 0, completed: [], earned: 0,
      lastCredits: game.inv?.credits || 0,
      fresh: true, lastEval: -999, victory: false, eternal: false,
    };
    if (w) w.ultimateQuest = st;
  }
  if (w && _boundWorlds && !_boundWorlds.has(w)) {
    _boundWorlds.add(w);
    game.ultimateVictory = !!st.victory;
    game.eternalFreeEra = !!st.eternal || (game.ultimateVictory && st.stage >= ULTIMATE_STAGES.length);
  }
  if (game.ultimateVictory && !st.victory) st.victory = true;
  if (game.eternalFreeEra && !st.eternal) st.eternal = true;
  game.ultimateQuest = st;
  if (!Array.isArray(st.completed)) st.completed = [];
  if (typeof st.stage !== 'number') st.stage = st.completed.length;
  if (typeof st.earned !== 'number') st.earned = 0;
  if (typeof st.lastCredits !== 'number') st.lastCredits = game.inv?.credits || 0;
  return st;
}

/** 只读：终极主线进度快照（供 HUD / 任务条 / 石碑展示） */
export function getUltimateQuestStatus(game) {
  const st = game ? ensureUltimateState(game) : { stage: 0, completed: [], earned: 0 };
  const stages = ULTIMATE_STAGES.map((s, i) => {
    const done = i < st.stage;
    const current = i === st.stage && !game?.ultimateVictory;
    let prog = { pct: done ? 1 : 0, text: done ? '已达成' : '' };
    if (current && game) { try { prog = s.check(game, st, false); } catch (_) {} }
    return { id: s.id, idx: s.idx, name: s.name, icon: s.icon, desc: s.desc, done, current, pct: done ? 1 : (prog.pct || 0), progressText: done ? '已达成' : (prog.text || '') };
  });
  const cur = stages[st.stage] || null;
  const landmarks = getLandmarkExplorationGuide(game);
  return {
    title: ULTIMATE_TITLE,
    stageIndex: st.stage,
    total: ULTIMATE_STAGES.length,
    current: cur,
    stages,
    landmarks,
    victory: !!game?.ultimateVictory,
    eternalFreeEra: !!game?.eternalFreeEra,
    summary: game?.ultimateVictory
      ? '👑 多元宇宙之主 · 永恒自由纪元'
      : cur ? `${cur.icon} ${cur.idx}/6 ${cur.name}：${cur.progressText}` : '',
  };
}

// ============================== 终极任务与奇观探索面板 ==============================
function _escHtml(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function _ensurePanelStyle() {
  if (typeof document === 'undefined' || document.getElementById('lslm-panel-style')) return;
  const st = document.createElement('style');
  st.id = 'lslm-panel-style';
  st.textContent = `
.lslm-panel{color:#f3e8d2;font-family:"Microsoft YaHei","PingFang SC",sans-serif;display:flex;flex-direction:column;gap:14px}
.lslm-sec{background:linear-gradient(180deg,rgba(36,26,18,.92),rgba(22,16,12,.94));border:1px solid #8a6835;border-radius:6px;padding:12px 14px;box-shadow:inset 0 0 0 1px rgba(233,196,106,.12)}
.lslm-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap;margin-bottom:10px}
.lslm-title{font-size:15px;font-weight:700;color:#f6d98e;letter-spacing:.5px}
.lslm-badge{font-size:11.5px;padding:2px 9px;border-radius:10px;background:rgba(216,174,94,.16);border:1px solid #c09348;color:#fde68a}
.lslm-badge.jade{background:rgba(87,196,173,.16);border-color:#57c4ad;color:#7de8d2}
.lslm-bar{height:6px;border-radius:3px;background:rgba(12,9,7,.75);border:1px solid rgba(192,147,72,.38);overflow:hidden;margin-bottom:10px}
.lslm-bar>i{display:block;height:100%;background:linear-gradient(90deg,#c09348,#fde047,#57c4ad)}
.lslm-stages{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
@media (max-width:740px){.lslm-stages{grid-template-columns:repeat(2,minmax(0,1fr))}}
@media (max-width:480px){.lslm-stages{grid-template-columns:1fr}}
.lslm-stage{background:rgba(16,12,9,.72);border:1px solid rgba(138,104,53,.45);border-radius:5px;padding:8px 10px}
.lslm-stage.done{border-color:rgba(87,196,173,.65);background:rgba(18,34,30,.55)}
.lslm-stage.cur{border-color:#f6d98e;background:rgba(52,38,18,.68);box-shadow:0 0 10px rgba(246,217,142,.16)}
.lslm-st-top{display:flex;align-items:center;justify-content:space-between;gap:6px;font-size:12.5px;font-weight:700;color:#f8ecd2}
.lslm-st-desc{font-size:11.5px;color:#c9b89c;margin-top:3px;line-height:1.45}
.lslm-st-prog{font-size:11px;color:#7de8d2;margin-top:4px}
.lslm-compass-banner{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;padding:7px 11px;margin-bottom:10px;border-radius:5px;background:linear-gradient(90deg,rgba(24,52,48,.78),rgba(34,26,16,.78));border:1px solid rgba(87,196,173,.6);font-size:12px;color:#c6f6eb}
.lslm-compass-banner b{color:#fde68a}
.lslm-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(225px,1fr));gap:9px}
.lslm-card{background:rgba(18,13,10,.78);border:1px solid rgba(138,104,53,.52);border-radius:5px;padding:9px 11px;display:flex;flex-direction:column;gap:5px}
.lslm-card.found{border-color:rgba(216,174,94,.72)}
.lslm-card.unfound{border-style:dashed;border-color:rgba(87,196,173,.55);background:rgba(16,22,24,.76)}
.lslm-c-top{display:flex;align-items:center;justify-content:space-between;gap:6px}
.lslm-c-name{font-size:13px;font-weight:700;color:#f6e8cc}
.lslm-card.unfound .lslm-c-name{color:#a8dadc}
.lslm-c-biome{font-size:10.5px;padding:1px 6px;border-radius:8px;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.14);color:#d7c6aa;white-space:nowrap}
.lslm-c-blurb{font-size:11.5px;color:#c2b093;line-height:1.45}
.lslm-c-compass{display:inline-flex;align-items:center;gap:5px;font-size:11.5px;font-weight:700;padding:3px 8px;border-radius:4px;background:rgba(87,196,173,.16);border:1px solid rgba(87,196,173,.55);color:#7de8d2;width:fit-content}
.lslm-card.found .lslm-c-compass{background:rgba(216,174,94,.12);border-color:rgba(216,174,94,.42);color:#e9c46a;font-weight:500}
.lslm-c-foot{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;font-size:11px;color:#a8967a;margin-top:auto;padding-top:2px}
.lslm-c-bless{color:#86efac}
`;
  document.head.appendChild(st);
}

/**
 * 渲染完整的「终极大道 + 九州奇观探索图录」面板（含未发现奇观的动态方位与距离指引）。
 * @param {HTMLElement|string|null} container 容器元素或选择器（传 null 时返回新建元素）
 * @param {object} game 游戏主实例
 * @returns {HTMLElement|null}
 */
export function renderUltimateQuestPanel(container, game) {
  if (typeof document === 'undefined') return null;
  _ensurePanelStyle();
  const host = typeof container === 'string' ? document.querySelector(container) : container;
  const g = game || (typeof window !== 'undefined' ? window.game : null);
  const ult = getUltimateQuestStatus(g);
  const guide = ult.landmarks || getLandmarkExplorationGuide(g);

  const stageDoneCount = ult.stages.filter((s) => s.done).length;
  const overallPct = Math.round(
    ((stageDoneCount + (ult.current ? (ult.current.pct || 0) : 0)) / Math.max(1, ult.total)) * 100
  );

  const root = document.createElement('div');
  root.className = 'lslm-panel';

  // 1) 终极大道六重天区块
  const ultSec = document.createElement('div');
  ultSec.className = 'lslm-sec';
  ultSec.innerHTML = `
    <div class="lslm-head">
      <div class="lslm-title">👑 ${_escHtml(ult.title)}</div>
      <div class="lslm-badge">${ult.victory ? '👑 已加冕 · 永恒自由纪元' : `第 ${Math.min(ult.stageIndex + 1, ult.total)} / ${ult.total} 重天`}</div>
    </div>
    <div class="lslm-bar"><i style="width:${ult.victory ? 100 : Math.min(100, overallPct)}%"></i></div>
    <div class="lslm-stages">
      ${ult.stages.map((s) => {
        const cls = s.done ? 'done' : s.current ? 'cur' : '';
        const stTag = s.done ? '✓ 已达成' : s.current ? '✦ 进行中' : '待开启';
        const rw = rewardText(ULTIMATE_STAGES[s.idx - 1]?.reward);
        return `
          <div class="lslm-stage ${cls}">
            <div class="lslm-st-top">
              <span>${s.icon} ${s.idx}. ${_escHtml(s.name)}</span>
              <span style="font-size:10.5px;color:${s.done ? '#7de8d2' : s.current ? '#fde68a' : '#8b7b65'}">${stTag}</span>
            </div>
            <div class="lslm-st-desc">${_escHtml(s.desc)}</div>
            <div class="lslm-st-prog">${_escHtml(s.progressText || (rw ? `馈赠：${rw}` : ''))}</div>
          </div>`;
      }).join('')}
    </div>
  `;
  root.appendChild(ultSec);

  // 2) 九州奇观探索图录（含未发现奇观实时罗盘方位与距离指引）
  const lmSec = document.createElement('div');
  lmSec.className = 'lslm-sec';
  const lmPct = Math.round((guide.discoveredCount / Math.max(1, guide.total)) * 100);
  const bannerHtml = guide.allDiscovered
    ? `<div class="lslm-compass-banner"><span>🏞️ <b>九州七大奇观已尽数踏遍！</b>每日仍可重游领取赐福与灵材。</span><span>7 / 7</span></div>`
    : guide.nearestUndiscovered
      ? `<div class="lslm-compass-banner"><span>🧭 最近未探奇观（<b>${_escHtml(guide.nearestUndiscovered.biomeName)}</b>）：<b>${guide.nearestUndiscovered.arrow} ${_escHtml(guide.nearestUndiscovered.compassText)}</b></span><span>尚余 ${guide.undiscovered.length} 处</span></div>`
      : '';

  lmSec.innerHTML = `
    <div class="lslm-head">
      <div class="lslm-title">🗺️ 九州奇观探索图录</div>
      <div class="lslm-badge jade">已探访 ${guide.discoveredCount} / ${guide.total} 处（${lmPct}%）</div>
    </div>
    ${bannerHtml}
    <div class="lslm-grid">
      ${guide.items.map((it) => {
        if (it.discovered) {
          const blessLabel = it.blessedToday ? '✓ 今日已参访' : '✨ 今日可领赐福';
          const npcTag = it.npcName ? ` · 驻地：${_escHtml(it.npcName)}` : '';
          return `
            <div class="lslm-card found">
              <div class="lslm-c-top">
                <span class="lslm-c-name">${it.icon} ${_escHtml(it.name)}</span>
                <span class="lslm-c-biome">${_escHtml(it.biomeName)}</span>
              </div>
              <div class="lslm-c-blurb">${_escHtml(it.blurb)}</div>
              <div class="lslm-c-foot">
                <span class="lslm-c-compass">${it.arrow} ${_escHtml(it.compassText)}</span>
                <span class="${it.blessedToday ? '' : 'lslm-c-bless'}">${blessLabel}${npcTag}</span>
              </div>
            </div>`;
        }
        return `
          <div class="lslm-card unfound">
            <div class="lslm-c-top">
              <span class="lslm-c-name">❓ 未知奇观</span>
              <span class="lslm-c-biome">${_escHtml(it.biomeName)}</span>
            </div>
            <div class="lslm-c-blurb">灵脉异象在此隐现，循罗盘指引前往一探究竟。</div>
            <div class="lslm-c-foot">
              <span class="lslm-c-compass">🧭 ${it.arrow} ${_escHtml(it.compassText)}</span>
              <span>未发现</span>
            </div>
          </div>`;
      }).join('')}
    </div>
  `;
  root.appendChild(lmSec);

  if (host) {
    host.innerHTML = '';
    host.appendChild(root);
  }
  return root;
}

function rewardText(reward) {
  return Object.entries(reward || {}).map(([k, v]) => (k === 'daoPoints' ? `+${v} 道果` : `+${v} ${ITEM_NAMES[k] || k}`)).join(' · ');
}

function _applyStageReward(game, stage) {
  const { daoPoints, ...items } = stage.reward || {};
  for (const [k, v] of Object.entries(items)) {
    if (typeof game.addItem === 'function') game.addItem(k, v);
    else { game.inv = game.inv || {}; game.inv[k] = (game.inv[k] || 0) + v; }
  }
  if (daoPoints && game.player) game.player.daoPoints = (game.player.daoPoints || 0) + daoPoints;
}

const FAIRY_SPEAKER = { portraitKey: 'taixu_fairy', name: '太虚仙子·云渺', sealText: '大道' };

function _announceStage(game, stage, nextStage) {
  const rw = rewardText(stage.reward);
  playSfx(game, 'gong');
  game.addLog?.(`「${ULTIMATE_TITLE}」第${stage.idx}重天【${stage.name}】圆满：${stage.lore}（${rw}）`, 'gold');
  const nextHint = nextStage ? `<br><br>下一重天：<b>【${nextStage.name}】</b>——${nextStage.desc}。` : '';
  game.ui?.showMilestone?.(`大道${stage.idx}重 · ${stage.name}`, () => openDialogue(game, {
    ...FAIRY_SPEAKER,
    title: `终极大道 · 第${stage.idx}重天`,
    text: `【${stage.name}】<br>${stage.lore}<br><br>天道馈赠：${rw}${nextHint}`,
    choices: [{ label: '继续前行', style: 'primary', onClick: () => closeDialogue() }],
  }));
}

function _crownVictory(game) {
  game.ultimateVictory = true;
  if (game.ultimateQuest) game.ultimateQuest.victory = true;
  game.ultimateVictoryAt = { year: game.year || 1, day: game.day || 1 };
  playSfx(game, 'gong');
  setTimeout(() => playSfx(game, 'gong'), 650);
  const name = game.player?.name || '掌门';
  const sect = game.sectName || '本宗';
  const rw = rewardText(ULTIMATE_STAGES[5].reward);
  // 加冕立即生效，关闭或错过卷轴均不影响结局与存档。
  game.eternalFreeEra = true;
  game.ultimateQuest.eternal = true;
  game.addLog?.(`万界同贺：${sect}掌门 ${name} 征服外部位面，加冕【多元宇宙之主】！（${rw}）`, 'gold');
  const p = game.player;
  if (p && Number.isFinite(p.x)) {
    try { for (const c of ['#facc15', '#c084fc', '#38f9d7', '#f9a8d4']) game.spawnParticles?.(p.x, p.y, c, 18); } catch (_) {}
  }
  const recap = () => {
    const s = game.stats || {};
    const ms = game.cosmos?.maxScale || 0;
    openDialogue(game, {
      ...FAIRY_SPEAKER,
      title: '回望来路',
      text: `第 ${game.year || 1} 年 · 第 ${game.day || 1} 日<br>门人 ${(game.disciples || []).length} 位 · 斩敌 ${s.kills || 0} · 收获灵植 ${s.cropsHarvested || 0} · 探访奇观 ${s.landmarksDiscovered || 0} 处<br>疆域：第 ${Math.max(0, ms - 5)} 重多元宇宙<br><br>从一簇残火到万界王座，每一步，我都看着。`,
      choices: [{ label: '再赴山河', style: 'gold', onClick: closeDialogue }],
    });
  };
  game.ui?.showMilestone?.('加冕 · 万界归心', () => openDialogue(game, {
    ...FAIRY_SPEAKER,
    title: '加冕：多元宇宙之主！',
    sealText: '加冕',
    text: `从荒原上的一簇残火，到万重宇宙的星辰王座——${name}，你做到了。<br>九州、星海、大千、多元……诸界的灯火，今夜皆为你而明。<br>自此再无疆界，再无终章。天地任你纵横，岁月任你书写。<br><br>天道加冕之礼：${rw}`,
    choices: [
      { label: '畅游永恒自由纪元', style: 'gold', onClick: closeDialogue },
      { label: '回望来路', style: 'secondary', onClick: chain(recap) },
    ],
  }));
}

/**
 * 评估终极主线进度（建议每 0.5~1 秒或每次 HUD 刷新调用；内部自带 0.5s 节流，可传 {force:true}）。
 * 按顺序推进六重天；完成第 6 重时设置 game.ultimateVictory = true、鸣钟并投递加冕卷轴。
 * 首次在已有存档上调用时会静默补记已满足的阶段（避免重复发奖）。
 * @returns {object} getUltimateQuestStatus(game) 快照 + { newlyCompleted: string[] }
 */
export function evaluateUltimateQuest(game, opts = {}) {
  if (!game || !game.player || !game.worlds) return { ...getUltimateQuestStatus(null), newlyCompleted: [] };
  const st = ensureUltimateState(game);
  const now = Number(game.elapsed) || 0;
  const tutStep = Number(game.tutorialStep) || 0;

  // 实时记录引导第 1 章活跃时间戳（用于首章完成后 1.5s 连播保护期，防止 0.5s 节流跨越首章边界误弹窗）
  if (!game.tutorialDone && tutStep <= 0) {
    st.ch1ActiveSeen = true;
    st.ch1LastActiveAt = now;
  } else if (!game.tutorialDone && tutStep === 1 && !st.ch1ActiveSeen && st.ch1GraceStartAt === undefined) {
    st.ch1GraceStartAt = now;
  }

  // 0.5s 节流期内直接复用缓存快照，避免每帧重复计算或扫描！
  if (!opts.force && !st.fresh && now - (st.lastEval || 0) < 0.5 && now >= (st.lastEval || 0)) {
    const snap = st._cachedStatus || getUltimateQuestStatus(game);
    st._cachedStatus = snap;
    return { ...snap, newlyCompleted: [] };
  }
  st.lastEval = now;

  // 累计赚取灵币（仅统计增量）
  const credits = Number(game.inv?.credits) || 0;
  if (credits > st.lastCredits) st.earned += credits - st.lastCredits;
  st.lastCredits = credits;

  const newly = [];
  if (game.ultimateVictory) {
    st.fresh = false;
    const snap = getUltimateQuestStatus(game);
    st._cachedStatus = snap;
    return { ...snap, newlyCompleted: newly };
  }

  // 引导首章期间及刚跨过首章后的 1.5s 保护期内，保持静默不打断连续播种心流
  const inGuidedCh1 = !game.tutorialDone && tutStep <= 0;
  const graceAnchor = st.ch1ActiveSeen ? (st.ch1LastActiveAt || 0) : (st.ch1GraceStartAt ?? -999);
  const inCh1Grace = !game.tutorialDone && tutStep === 1 && now - graceAnchor < 1.5;
  if (!inGuidedCh1 && !inCh1Grace && st.emberDeferredNotice) {
    st.emberDeferredNotice = false;
    const next = ULTIMATE_STAGES[st.stage];
    _announceStage(game, ULTIMATE_STAGES[0], next);
  }

  // 仅在"旧存档首次接入"时静默补记（新开局第 1 日不补记，保证首阶段正常发奖）
  const catchUp = !!st.fresh && ((Number(game.day) || 1) > 1 || (Number(game.year) || 1) > 1);
  st.fresh = false;
  let guard = 0;
  while (st.stage < ULTIMATE_STAGES.length && guard++ < 8) {
    const stage = ULTIMATE_STAGES[st.stage];
    let res;
    try { res = stage.check(game, st, catchUp); } catch (e) { res = { done: false }; }
    if (!res?.done) break;
    st.completed.push(stage.id);
    st.stage += 1;
    newly.push(stage.id);
    if (catchUp) continue; // 存档补记：不重复发奖、不弹窗
    _applyStageReward(game, stage);
    st.lastCredits = Number(game.inv?.credits) || 0; // 奖励不计入"赚取"
    if (stage.id === 'multiverse') { _crownVictory(game); break; }
    // 引导首章期间或刚完成首章的 1.5s 保护期内，第 1 重「残火初醒」静默推进，绝不弹出大型对话窗打断连续播种
    if (stage.id === 'ember' && (inGuidedCh1 || inCh1Grace)) {
      st.emberDeferredNotice = true;
      const rw = rewardText(stage.reward);
      game.addLog?.(`「${ULTIMATE_TITLE}」第 1 重【残火初醒】悄然点亮（${rw}），待首章完成后自然衔接。`, 'gold');
      break;
    }
    const next = ULTIMATE_STAGES[st.stage];
    _announceStage(game, stage, next);
    break; // 每次评估最多宣告一个阶段，下一阶段在下次评估时再宣告
  }
  if (catchUp && st.stage >= ULTIMATE_STAGES.length && !game.ultimateVictory) {
    game.ultimateVictory = true; // 旧档已满足全部条件：静默加冕
    st.victory = true;
    game.eternalFreeEra = st.eternal = true;
  }
  const snap = getUltimateQuestStatus(game);
  st._cachedStatus = snap;
  return { ...snap, newlyCompleted: newly };
}
