// 《灵枢纪元》· 灵枢绘卷 —— NPC 64×64 高清像素半身立绘 + 国风古木羊皮纸对话框
// 全程序化逐像素手绘：多阶色相偏移明暗、动漫像素星眸高光、发丝光环、交领汉服、发簪步摇、水墨祥云背景。
// 零外部美术依赖，零 index.html / style.css 改动：对话框自带作用域样式，首次调用时挂载到 document.body。

import { CROPS } from './config.js';
import { grantDiscipleXp } from './kinship.js';
import { founderPerson, getCharacterPortraitCanvas } from './characterAppearance.js';
import { companionPerson } from './companionArt.js';

const S = 64;          // 立绘逻辑分辨率
const AX = 31.5;       // 左右对称轴
const T_SKIN = 1, T_HAIRF = 2, T_HAIRB = 3, T_CLOTH = 4, T_EYE = 5, T_ACC = 6, T_NECK = 7;

// ───────────────────────── 色彩工具 ─────────────────────────
const _cc = new Map();
function rgb(c) {
  if (Array.isArray(c)) return c;
  let v = _cc.get(c);
  if (v) return v;
  let h = String(c).replace('#', '');
  if (h.length === 3) h = h.split('').map(ch => ch + ch).join('');
  v = [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
  _cc.set(c, v);
  return v;
}
function hex(a) {
  return '#' + a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
}
function mix(a, b, t) {
  const A = rgb(a), B = rgb(b);
  return hex([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t]);
}
const darken = (c, t) => mix(c, '#000000', t);
// 色相偏移色阶：暗部偏冷紫，亮部偏暖金 —— 像素画质感的关键
function ramp(base, cool = '#1c1236', warm = '#fff2d6') {
  return {
    hi: mix(base, warm, 0.5), lt: mix(base, warm, 0.22), b: base,
    md: mix(base, cool, 0.3), dk: mix(base, cool, 0.55), xd: mix(base, cool, 0.76),
  };
}
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const bayer = (x, y) => (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16;

function hashStr(s) {
  let h = 2166136261 >>> 0;
  for (const ch of String(s)) { h ^= ch.codePointAt(0); h = Math.imul(h, 16777619) >>> 0; }
  return h >>> 0;
}
function mulberry(seed) {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ───────────────────────── 像素图层 ─────────────────────────
class Layer {
  constructor() { this.d = new Float32Array(S * S * 4); this.t = new Uint8Array(S * S); }
  p(x, y, c, a = 1, tag = 0) {
    x = Math.round(x); y = Math.round(y);
    if (!c || a <= 0 || x < 0 || y < 0 || x >= S || y >= S) return;
    const i = (y * S + x) * 4, d = this.d, col = rgb(c);
    if (a >= 1) { d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = 1; }
    else {
      const oa = d[i + 3], na = a + oa * (1 - a);
      d[i] = (col[0] * a + d[i] * oa * (1 - a)) / na;
      d[i + 1] = (col[1] * a + d[i + 1] * oa * (1 - a)) / na;
      d[i + 2] = (col[2] * a + d[i + 2] * oa * (1 - a)) / na;
      d[i + 3] = na;
    }
    if (tag) this.t[y * S + x] = tag;
  }
  s(x, y, c, a = 1, tag = 0) { this.p(x, y, c, a, tag); this.p(63 - x, y, c, a, tag); }
  A(x, y) { return (x < 0 || y < 0 || x >= S || y >= S) ? 0 : this.d[(y * S + x) * 4 + 3]; }
  T(x, y) { return (x < 0 || y < 0 || x >= S || y >= S) ? 0 : this.t[y * S + x]; }
  C(x, y) { const i = (y * S + x) * 4; return [this.d[i], this.d[i + 1], this.d[i + 2]]; }
  rect(x, y, w, h, c, a = 1, tag = 0) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.p(x + i, y + j, c, a, tag); }
  line(x0, y0, x1, y1, c, a = 1, tag = 0) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (let n = 0; n < 256; n++) {
      this.p(x0, y0, c, a, tag);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }
  ell(cx, cy, rx, ry, c, a = 1, tag = 0) {
    for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
      for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
        const u = (x - cx) / rx, v = (y - cy) / ry;
        if (u * u + v * v > 1) continue;
        this.p(x, y, typeof c === 'function' ? c(x, y, u, v) : c, a, tag);
      }
    }
  }
  fill(fn, tag = 0) {
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const c = fn(x, y); if (c) this.p(x, y, c, 1, tag); }
  }
  over(o) {
    for (let k = 0; k < S * S; k++) {
      const a = o.d[k * 4 + 3];
      if (a <= 0) continue;
      this.p(k % S, (k / S) | 0, [o.d[k * 4], o.d[k * 4 + 1], o.d[k * 4 + 2]], a);
    }
  }
  flipX() {
    const nd = new Float32Array(S * S * 4);
    const nt = new Uint8Array(S * S);
    for (let y = 0; y < S; y++) {
      for (let x = 0; x < S; x++) {
        const sx = S - 1 - x;
        const di = (y * S + x) * 4, si = (y * S + sx) * 4;
        nd[di] = this.d[si]; nd[di + 1] = this.d[si + 1]; nd[di + 2] = this.d[si + 2]; nd[di + 3] = this.d[si + 3];
        nt[y * S + x] = this.t[y * S + sx];
      }
    }
    this.d = nd;
    this.t = nt;
  }
}

// ───────────────────────── 背景：水墨云山 ─────────────────────────
function mountains(L, col, rnd, base, amp, inkA) {
  const p1 = rnd() * 6, p2 = rnd() * 6, f1 = 0.08 + rnd() * 0.05, f2 = 0.2 + rnd() * 0.08;
  const edge = darken(col, 0.25);
  for (let x = 0; x < S; x++) {
    const ridge = base - amp * (0.65 * Math.abs(Math.sin(x * f1 + p1)) + 0.35 * Math.sin(x * f2 + p2));
    for (let y = Math.max(0, Math.ceil(ridge)); y < S; y++) {
      const depth = y - ridge;
      const a = inkA * Math.max(0.2, 1 - depth / 15);
      const q = Math.floor(a * 4 + bayer(x, y)) / 4;
      if (q <= 0) continue;
      const c = depth < 1.2 ? edge : (((x * 13) % 7 === 0 && depth < 6) ? edge : col);
      L.p(x, y, c, Math.min(1, q));
    }
  }
}
function cloud(L, cx, cy, w, col, hi, a = 1) {
  const n = Math.max(2, Math.round(w / 5));
  for (let pass = 0; pass < 2; pass++) {
    const c = pass === 0 ? hi : col, off = pass === 0 ? -1 : 0;
    for (let i = 0; i < n; i++) {
      const ox = cx - w / 2 + (i + 0.5) * w / n, r = 2.4 + (i % 2) * 1.3, oy = cy - (i % 2) * 1.5;
      L.ell(ox, oy + off, r + 0.6, r, c, a);
    }
    L.rect(Math.round(cx - w / 2), cy + off, Math.round(w), 2, c, a);
  }
  // 祥云卷尾
  const lx = Math.round(cx - w / 2) - 1;
  [[0, 0], [-1, 1], [-1, 2], [0, 3], [1, 3], [2, 2]].forEach(([dx, dy]) => L.p(lx + dx, cy - 1 + dy, hi, a));
}
function sparkle(L, x, y, c, big = false, a = 1) {
  L.p(x, y, '#ffffff', a);
  L.p(x - 1, y, c, 0.8 * a); L.p(x + 1, y, c, 0.8 * a); L.p(x, y - 1, c, 0.8 * a); L.p(x, y + 1, c, 0.8 * a);
  if (big) { L.p(x - 2, y, c, 0.35 * a); L.p(x + 2, y, c, 0.35 * a); L.p(x, y - 2, c, 0.35 * a); L.p(x, y + 2, c, 0.35 * a); }
}
function glow(L, x, y, r, c, a) {
  for (let yy = Math.floor(y - r); yy <= Math.ceil(y + r); yy++) {
    for (let xx = Math.floor(x - r); xx <= Math.ceil(x + r); xx++) {
      const k = 1 - Math.hypot(xx - x, yy - y) / r;
      if (k > 0) L.p(xx, yy, c, (Math.ceil(k * 3) / 3) * a);
    }
  }
}

function drawBg(L, th, rnd) {
  const stops = [];
  for (let i = 0; i <= 8; i++) {
    const u = i / 8;
    stops.push(u < 0.5 ? mix(th.sky[0], th.sky[1], u * 2) : mix(th.sky[1], th.sky[2], (u - 0.5) * 2));
  }
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const f = (y / 63) * 8, i = Math.floor(f), fr = f - i;
      L.p(x, y, fr > bayer(x, y) ? stops[Math.min(8, i + 1)] : stops[i]);
    }
  }
  if (th.halo) {
    const [hc, ha, hr] = th.halo;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const k = Math.max(0, 1 - Math.hypot(x - AX, y - 27) / hr) * ha;
      const q = Math.floor(k * 6 + bayer(x, y)) / 6;
      if (q > 0) L.p(x, y, hc, q);
    }
  }
  if (th.orb) {
    const o = th.orb;
    L.ell(o.x, o.y, o.r + 1.5, o.r + 1.5, o.c, 0.25);
    L.ell(o.x, o.y, o.r, o.r, (x, y, u, v) => (u + v < -0.7 ? mix(o.c, '#ffffff', 0.5) : (u + v > 0.8 ? darken(o.c, 0.12) : o.c)), o.a ?? 1);
  }
  if (th.pre) th.pre(L, rnd);
  if (th.far) mountains(L, th.far, rnd, th.farY ?? 38, 7, 0.75);
  if (th.mist) for (let y = 44; y < 52; y++) for (let x = 0; x < S; x++) if (bayer(x, y) < 0.55 - Math.abs(y - 48) * 0.1) L.p(x, y, th.mist, 0.55);
  if (th.near) mountains(L, th.near, rnd, th.nearY ?? 50, 6, 0.95);
  if (th.clouds) {
    const [cc, ch] = th.clouds;
    cloud(L, 9 + rnd() * 6, 18 + rnd() * 6, 12, cc, ch, 0.85);
    cloud(L, 50 + rnd() * 6, 30 + rnd() * 8, 14, cc, ch, 0.8);
    cloud(L, 6 + rnd() * 6, 42 + rnd() * 4, 10, cc, ch, 0.7);
  }
  const n = th.count ?? 16;
  for (let i = 0; i < n; i++) {
    const x = Math.floor(rnd() * S), y = Math.floor(rnd() * 44), r = rnd();
    switch (th.particles) {
      case 'stars': if (r > 0.8) sparkle(L, x, y, th.pc, r > 0.93); else L.p(x, y, r > 0.4 ? '#ffffff' : th.pc, 0.5 + r * 0.5); break;
      case 'leaves': L.p(x, y, th.pc); L.p(x + 1, y - 1, th.pc); L.p(x + 2, y - 1, mix(th.pc, '#ffffff', 0.3)); break;
      case 'petals': L.p(x, y, th.pc); L.p(x + 1, y, mix(th.pc, '#ffffff', 0.45)); break;
      case 'embers': L.p(x, y + 14, r > 0.5 ? '#ffd27a' : th.pc, 0.9); if (r > 0.75) L.p(x, y + 13, th.pc, 0.4); break;
      case 'coins': if (r > 0.5) { L.ell(x, y, 1.6, 1.6, '#f2c24e'); L.p(x, y, '#7a4a10'); L.p(x - 1, y - 1, '#fff2b0'); } else L.p(x, y, '#ffe9a0', 0.8); break;
      case 'sparks': L.p(x, y, r > 0.5 ? th.pc : '#ffb34a', 0.85); break;
      case 'snow': L.p(x, y + 8, '#ffffff', 0.55 + r * 0.4); if (r > 0.7) { L.p(x + 1, y + 8, '#dcecff', 0.5); L.p(x, y + 9, '#dcecff', 0.5); } break;
      case 'ghost': glow(L, x, y + 10, 2.2, r > 0.5 ? '#4aff9a' : '#b07aff', 0.45); L.p(x, y + 10, r > 0.5 ? '#c8ffe0' : '#e8d0ff', 0.9); break;
      default: L.p(x, y, th.pc || '#ffffff', 0.6);
    }
  }
  if (th.post) th.post(L, rnd);
}

// ───────────────────────── 人体部件 ─────────────────────────
const SKIN = {
  fair: { hi: '#fff3ea', b: '#fbdccb', md: '#eab19e', dk: '#c88078', blush: '#f37a86' },
  warm: { hi: '#fde8d6', b: '#f3cfb4', md: '#dba68b', dk: '#b27664', blush: '#e8806f' },
  tan: { hi: '#f4d0ae', b: '#e2b08b', md: '#c38b69', dk: '#93604b', blush: '#d4705e' },
  rosy: { hi: '#fff1e8', b: '#f9d7c3', md: '#e7ad98', dk: '#c07e70', blush: '#f06a78' },
  pale: { hi: '#f7e9e4', b: '#e9d0c8', md: '#c6a2a4', dk: '#8a687a', blush: '#c25a6c' },
  celadon: { hi: '#e6f8f4', b: '#b9dfd8', md: '#84b5ad', dk: '#4c7e78', blush: '#68c2ba' },
  terracotta: { hi: '#f4bcac', b: '#d98a76', md: '#ab6150', dk: '#783a2f', blush: '#e46254' },
  bronze_mech: { hi: '#ece2d2', b: '#c6b49a', md: '#968268', dk: '#62503c', blush: '#5ce8f0' },
};

function faceW(y, f) {
  const t = y - f.top;
  if (t < 0 || y > f.chin) return 0;
  if (t === 0) return f.w - 3;
  if (t === 1) return f.w - 1;
  const js = f.chin - f.jaw;
  if (y <= js) return f.w;
  const k = (y - js) / f.jaw;
  return Math.max(1, Math.round(f.w * Math.pow(1 - Math.pow(k, f.jp || 1.8), 0.7)));
}
function drawFace(L, f, sk) {
  for (let y = f.top; y <= f.chin; y++) {
    const w = faceW(y, f);
    if (!w) continue;
    for (let x = 32 - w; x <= 31 + w; x++) {
      const dr = 31 + w - x, dl = x - (32 - w);
      let c = sk.b;
      if (dr <= 1 || y >= f.chin - 1) c = sk.md;
      else if (dr <= 3 && y > f.chin - f.jaw + 1) c = sk.md;
      else if (dl === 1 && y > f.top + 9 && y < f.chin - 3) c = sk.hi;
      else if (dl === 3 && y >= (f.eye ?? 29) + 4 && y <= (f.eye ?? 29) + 5) c = sk.hi;  // 颧骨高光
      L.p(x, y, c, 1, T_SKIN);
    }
  }
}
function drawNeck(L, f, sk, bottom = 52) {
  for (let y = f.chin - 5; y <= bottom; y++) for (let x = 27; x <= 36; x++) L.p(x, y, x >= 34 ? sk.md : sk.b, 1, T_NECK);
}
function neckShade(L, sk) {
  for (let y = 1; y < S; y++) for (let x = 20; x < 44; x++) {
    if (L.T(x, y) !== T_NECK) continue;
    if (L.T(x, y - 1) === T_SKIN) L.p(x, y, sk.dk, 1, T_NECK);
    else if (L.T(x, y - 2) === T_SKIN) L.p(x, y, sk.md, 1, T_NECK);
    else if (L.T(x - 1, y) === T_SKIN || L.T(x + 1, y) === T_SKIN) L.p(x, y, sk.md, 1, T_NECK);
  }
}
function drawEars(L, f, sk) {
  const E = f.eye ?? 29, x0 = 32 - f.w - 1;
  for (let y = E; y <= E + 4; y++) {
    L.p(x0, y, y === E + 2 ? sk.md : sk.b, 1, T_SKIN);
    L.p(63 - x0, y, sk.md, 1, T_SKIN);
    if (y > E && y < E + 4) { L.p(x0 - 1, y, sk.b, 1, T_SKIN); L.p(64 - x0, y, sk.dk, 1, T_SKIN); }
  }
}
function blush(L, sk, E = 29, a = 0.45) {
  for (const [x, y, k] of [[24, E + 6, 1], [25, E + 6, 1], [26, E + 6, 0.8], [25, E + 7, 0.5], [23, E + 6, 0.5]]) L.s(x, y, sk.blush, a * k);
}
function nose(L, sk, type = 'f', E = 29) {
  if (type === 'f') { L.p(32, E + 6, sk.md); L.p(31, E + 5, sk.hi, 0.7); }
  else { L.p(32, E + 5, sk.md); L.p(32, E + 6, sk.dk); L.p(31, E + 4, sk.hi); L.p(33, E + 6, sk.md, 0.6); }
}
function mouth(L, type, sk, y = 38) {
  const lip = mix(sk.dk, '#c03050', 0.4), dk = mix(sk.dk, '#3a0c1c', 0.45);
  switch (type) {
    case 'soft': L.p(31, y, lip); L.p(32, y, lip); L.p(31, y + 1, mix(sk.b, '#f08090', 0.25)); L.p(32, y + 1, mix(sk.b, '#f08090', 0.25)); break;
    case 'smile': L.p(30, y - 1, dk); L.p(31, y, dk); L.p(32, y, dk); L.p(33, y - 1, dk); break;
    case 'smirk': L.p(30, y, lip); L.p(31, y, dk); L.p(32, y, dk); L.p(33, y - 1, dk); L.p(34, y - 1, lip, 0.5); break;
    case 'stern': for (let x = 30; x <= 33; x++) L.p(x, y, dk); L.p(31, y + 1, sk.md, 0.6); L.p(32, y + 1, sk.md, 0.6); break;
    case 'grin':
      for (let x = 30; x <= 33; x++) L.p(x, y - 1, dk);
      L.p(29, y - 2, dk); L.p(34, y - 2, dk);
      L.p(30, y, dk); L.p(31, y, '#b8404c'); L.p(32, y, '#b8404c'); L.p(33, y, dk);
      L.p(31, y + 1, dk); L.p(32, y + 1, dk); break;
    default: break;
  }
}

// 眼睛：左眼模板（x 23..29），右眼镜像；字符映射到调色板
const EYE = {
  fem: ['L......', '.LLLLLl', '.LDHDDw', '.wIPPIw', '.siPhis', '..lggl.'],
  male: ['.......', '..LLLLl', '.LDHDDw', '.wIPPIs', '..lIil.', '.......'],
  sharp: ['.......', 'LLLLLLl', '.LDHDDw', '.wIPPIs', '..lgil.', '.......'],
  slit: ['.......', 'LLLLLLl', '.LDDHDw', '.wIPIIs', '..lggl.', '.......'],
  smile: ['.......', '.......', '..LLL..', '.L...L.', '.......', '.......'],
  kind: ['.......', '.......', '.LLLLL.', '..lDPl.', '.......', '.......'],
};
function eyePal(iris, lash, skin) {
  const R = ramp(iris, '#120820', '#fff8e8');
  return {
    L: lash, l: mix(lash, skin, 0.45), w: '#fbf8f6', s: '#dbd0dc',
    D: R.dk, I: R.b, i: R.lt, g: R.hi, P: mix(iris, '#000000', 0.74), H: '#ffffff', h: mix(R.hi, '#ffffff', 0.55),
  };
}
function drawEyes(L, pat, E, pal) {
  for (let r = 0; r < pat.length; r++) for (let c = 0; c < 7; c++) {
    const ch = pat[r][c];
    if (ch === '.') continue;
    const x = 23 + c, y = E - 1 + r;
    L.p(x, y, pal[ch], 1, T_EYE);
    L.p(63 - x, y, pal[ch], 1, T_EYE);
  }
}
const BROW = {
  fem: [[24, 26], [25, 25], [26, 25], [27, 25], [28, 25], [29, 26]],
  bold: [[24, 25], [25, 24], [26, 24], [27, 24], [28, 25], [29, 25], [26, 25], [27, 25]],
  sword: [[29, 26], [29, 25], [28, 25], [28, 26], [27, 25], [27, 24], [26, 24], [25, 24], [25, 23], [24, 23], [23, 23]],
  angry: [[29, 27], [29, 26], [28, 26], [28, 25], [27, 25], [27, 26], [26, 24], [26, 25], [25, 24], [24, 23], [23, 23]],
  gentle: [[24, 26], [25, 25], [26, 25], [27, 24], [28, 25], [29, 25], [28, 24]],
  thick: [[23, 26], [24, 25], [25, 25], [26, 25], [27, 25], [28, 26], [24, 26], [25, 26], [26, 26], [27, 26]],
};
function drawBrows(L, pts, c, dy = 0) { for (const [x, y] of pts) { L.p(x, y + dy, c, 1, T_EYE); L.p(63 - x, y + dy, c, 1, T_EYE); } }

// ───────────────────────── 头发 ─────────────────────────
function hairFront(L, H) {
  const pal = H.pal, cy = H.cy ?? 24, rx = H.rx ?? 14, ry = H.ry ?? 13, faceHalf = H.faceHalf ?? 10.5;
  const prof = x => {
    let b1 = H.base ?? 19, b2 = -99;
    for (const [lx, ty, sl] of H.locks) {
      const v = ty - Math.abs(x - lx) * (sl ?? 1.6);
      if (v > b1) { b2 = b1; b1 = v; } else if (v > b2) b2 = v;
    }
    const ad = Math.abs(x - AX);
    if (ad > faceHalf) {
      const side = H.sideLen - Math.max(0, ad - (rx - 2.5)) * 2.2;
      if (side > b1) { b2 = -99; b1 = side; }
    }
    return [b1, b2];
  };
  for (let x = 0; x < S; x++) {
    const [b1, b2] = prof(x);
    for (let y = 0; y < S; y++) {
      if (y >= b1) break;
      const nx = (x - AX) / rx, ny = (y - cy) / ry, ad = Math.abs(x - AX);
      const inE = nx * nx + ny * ny <= 1;
      if (!(inE || (y >= cy && ad <= rx - 0.5))) continue;
      let c = pal.b;
      const ring = cy - ry * 0.62 + nx * nx * ry * 0.32;
      if (nx > 0.42) c = pal.md;
      if (nx < -0.55 && ny < 0.25) c = pal.lt;
      const dy = y - ring;
      if (Math.abs(dy) < 0.85 && (x + 1) % 5 !== 0 && nx < 0.75 && nx > -0.9) c = pal.hi;
      else if (Math.abs(dy) < 1.6 && nx < 0.6 && nx > -0.85 && c !== pal.md) c = pal.lt;
      if (y < ring - 1 && (x * 2 + y) % 7 === 0) c = pal.md;
      if (b1 - y <= 1.2) c = pal.md;
      if (b2 > -90 && Math.abs(b1 - b2) < 2.2 && b1 - y < 5 && y > cy - 7) c = pal.dk;
      if (nx * nx + ny * ny > 0.86 && nx > 0.2 && ny < 0.3) c = pal.dk;
      L.p(x, y, c, 1, T_HAIRF);
    }
  }
}
function castShadow(L, sk, hair) {
  for (let y = S - 1; y >= 1; y--) for (let x = 0; x < S; x++) {
    if (L.T(x, y) === T_SKIN && L.T(x, y - 1) === T_HAIRF) { L.p(x, y, sk.md, 1); L.p(x, y - 1, hair.dk, 1); }
  }
}
function hairBack(L, pal, inside) {
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    if (!inside(x, y)) continue;
    const xx = x + Math.round(Math.sin(y * 0.22) * 1.3);
    const s = (xx * 7 + ((y / 4) | 0)) % 6;
    let c = pal.md;
    if (s === 0) c = pal.dk; else if (s === 3 && y % 5 !== 0) c = pal.b;
    if (x > AX + 9) c = s === 0 ? pal.xd : pal.dk;
    if (x < AX - 11 && s === 2) c = pal.lt;
    L.p(x, y, c, 1, T_HAIRB);
  }
}
const longHair = (hw0, flare, end, top = 11) => (x, y) => {
  if (y < top || y > end) return false;
  const ad = Math.abs(x - AX);
  if (y < 24) { const ny = (y - 24) / 13; return (ad / (hw0 + 0.5)) ** 2 + ny * ny <= 1; }
  const hw = hw0 + (y - 24) * flare + Math.sin(y * 0.45 + (x < AX ? 0 : 1.7)) * 0.8;
  if (ad > hw) return false;
  if (y > end - 3 && ((x * 7) % 5) < (y - (end - 3)) * 1.6) return false;
  return true;
};
function strand(L, pal, x0, y0, len, dir, w0 = 3, wave = 1.5) {
  for (let i = 0; i <= len; i++) {
    const k = i / len, y = y0 + i;
    const xc = x0 + dir * (Math.sin(k * Math.PI * 0.9) * wave + k * 1.2);
    const w = Math.max(1, Math.round(w0 * (1 - k * 0.6)));
    const xs = Math.round(xc - (w - 1) / 2 + (dir > 0 ? 0.01 : -0.01));
    for (let j = 0; j < w; j++) {
      let c = pal.b;
      if (j === 0) c = dir < 0 ? pal.lt : pal.b;
      if (j === w - 1 && w > 1) c = dir < 0 ? pal.md : pal.dk;
      if (k > 0.86) c = pal.md;
      if (i % 7 === 3 && j === 0) c = pal.hi;
      L.p(xs + j, y, c, 1, T_HAIRF);
    }
  }
}

// ───────────────────────── 衣着 ─────────────────────────
const BODY_HW = [9, 13, 16, 18, 20, 21, 22, 23, 24, 24, 25, 25, 26, 26, 26, 27, 27, 27, 27, 28];
function bodyHW(t, extra) { return BODY_HW[Math.min(t, BODY_HW.length - 1)] + extra; }
function drawBody(L, b) {
  const top = b.top ?? 46, R = b.robe, T = b.trim, I = b.inner, extra = b.wide ?? 0;
  const crossT = 12 / (0.78 + 0.66);
  for (let y = top; y < S; y++) {
    const t = y - top, hw = bodyHW(t, extra);
    for (let x = 32 - hw; x <= 31 + hw; x++) {
      const ex = x - AX, ax = Math.abs(ex);
      let ct = 0;
      while (ct < t && bodyHW(ct, extra) < ax + 0.5) ct++;
      const fromTop = t - ct;
      let c = R.b;
      if (fromTop <= 0 && ax > 5) c = R.hi; else if (fromTop <= 2 && ax > 6) c = R.lt;
      if (ex > hw - 2.5) c = R.md;
      if (ex > hw - 1.5) c = R.dk;
      if (ex < -hw + 1.5) c = R.md;
      if (t > 7 && Math.abs(ax - (hw - 6.5)) < 0.5) c = ex > 0 ? R.dk : R.md;
      if (t > 9 && (x * 3 + y) % 9 === 0 && ax < hw - 8 && ax > 8) c = R.md;
      if (b.style === 'cross') {
        const O = AX + 6 - t * 0.78, U = AX - 6 + t * 0.66, dO = x - O, dU = U - x;
        if (dO >= -0.5 && dO < 2.5) {
          c = dO < 0.5 ? T.hi : dO < 1.5 ? T.b : T.md;
          if (b.pattern && dO >= 0.5 && dO < 1.5 && (y % 3 === 0)) c = T.hi;
        } else if (t < crossT && dU >= -0.5 && dU < 2.5) {
          c = dU < 0.5 ? T.lt : dU < 1.5 ? T.b : T.md;
          if (b.pattern && dU >= 0.5 && dU < 1.5 && (y % 3 === 0)) c = T.lt;
        } else if (t < crossT && x > U && x < O) {
          if (x - U < 2.2 || O - x < 2.2) c = (O - x < 2.2) ? I.md : I.b;
          else if (L.T(x, y) === T_NECK && y < top + 5) continue;
          else c = I.dk;
        } else if (t >= crossT && dO >= -1.5 && dO < -0.5) c = R.md;
      }
      L.p(x, y, c, 1, T_CLOTH);
    }
  }
  if (b.style === 'mandarin') {
    for (let y = top - 2; y <= top + 1; y++) for (let x = 26; x <= 37; x++) {
      L.p(x, y, y === top - 2 ? T.hi : (x > 33 ? T.md : T.b), 1, T_CLOTH);
    }
    for (let x = 30; x <= 33; x++) L.p(x, top + 1, I.b, 1, T_CLOTH);
    // 斜襟
    const pts = [];
    for (let t = 0; t < 8; t++) pts.push([32 + t, top + 2 + t]);
    for (let y = top + 10; y < S; y++) pts.push([40, y]);
    for (const [x, y] of pts) { L.p(x, y, T.b, 1, T_CLOTH); L.p(x + 1, y, T.md, 1, T_CLOTH); L.p(x - 1, y, R.dk, 1, T_CLOTH); }
    // 盘扣
    for (const [x, y] of [[34, top + 4], [37, top + 7], [40, top + 11], [40, top + 15]]) {
      L.p(x - 2, y, T.md, 1, T_ACC); L.p(x - 1, y, T.hi, 1, T_ACC); L.p(x, y, T.lt, 1, T_ACC); L.p(x + 1, y, T.hi, 1, T_ACC); L.p(x + 2, y, T.md, 1, T_ACC);
      L.p(x, y - 1, T.b, 1, T_ACC); L.p(x, y + 1, T.dk, 1, T_ACC);
    }
  }
}
function pauldrons(L, M, opt) {
  for (const side of [-1, 1]) {
    const cx = AX + side * opt.dx;
    for (let k = 2; k >= 0; k--) {
      const cy = opt.top + k * 3, rx = opt.rx - k * 0.8, ry = opt.ry - k * 0.5;
      L.ell(cx, cy, rx, ry, (x, y, u, v) => {
        let c = M.b;
        if (v < -0.55) c = M.hi; else if (v < -0.2) c = M.lt;
        if (v > 0.6) c = M.dk; else if (v > 0.3) c = M.md;
        if (side > 0 && u > 0.25 && v > -0.3) c = v > 0.3 ? M.xd : M.dk;
        if (side < 0 && u < -0.7) c = M.md;
        if (opt.edge && u * u + v * v > 0.7 && v > 0.15) c = (side > 0 && u > 0.3) ? opt.edge.md : opt.edge.b;
        return c;
      }, 1, T_CLOTH);
    }
    L.p(cx - side * 2, opt.top - opt.ry + 2, opt.rivet || '#f0c860', 1, T_ACC);
    L.p(cx + side * 3, opt.top - opt.ry + 3, opt.rivet || '#f0c860', 1, T_ACC);
  }
}
function scalePlate(L, M, top, hwFn, ridge) {
  for (let y = top; y < S; y++) {
    const hw = hwFn(y);
    for (let x = Math.ceil(AX - hw); x <= Math.floor(AX + hw); x++) {
      const band = Math.floor((y - top) / 3), off = band % 2 ? 2 : 0, ry = (y - top) % 3, cx = (x + off) % 4;
      let c = M.b;
      if (ry === 0) c = cx === 0 ? M.md : M.lt;
      else if (ry === 2) c = M.md;
      if (cx === 0 && ry === 1) c = M.dk;
      if (x > AX + hw - 2) c = M.dk;
      if (ridge && (x === 31 || x === 32)) c = x === 31 ? M.hi : M.lt;
      L.p(x, y, c, 1, T_CLOTH);
    }
  }
}
function finishChar(C, rim, rimA) {
  const src = C.d.slice();
  const a = (x, y) => (x < 0 || y < 0 || x >= S || y >= S) ? 1 : src[(y * S + x) * 4 + 3];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    if (a(x, y) < 0.5) continue;
    if (a(x - 1, y) < 0.5 || (a(x, y - 1) < 0.5 && a(x - 1, y - 1) < 0.5)) C.p(x, y, rim, rimA);
  }
  const adds = [];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    if (a(x, y) >= 0.5) continue;
    for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= S || ny >= S || src[(ny * S + nx) * 4 + 3] < 0.5) continue;
      const i = (ny * S + nx) * 4;
      adds.push([x, y, mix(darken([src[i], src[i + 1], src[i + 2]], 0.55), '#120a16', 0.5)]);
      break;
    }
  }
  for (const [x, y, c] of adds) C.p(x, y, c, 1);
}

// ───────────────────────── 角色绘制 ─────────────────────────
const F_STD = { top: 17, chin: 42, w: 11, jaw: 8, jp: 1.7, eye: 29 };
const GOLD = ramp('#dcaa45', '#4a1e08', '#fff4bc');
const JADE = ramp('#56cfa2', '#0a3a3a', '#e8fff4');

function drawPlayer(L, F) {
  const hair = ramp('#283050', '#05050e', '#b4ccff'), sk = SKIN.warm;
  const f = { top: 17, chin: 42, w: 11, jaw: 7, jp: 2.4, eye: 29 };
  hairBack(L, hair, longHair(12.5, 0.12, 58));
  drawNeck(L, f, sk);
  drawBody(L, { style: 'cross', robe: ramp('#25394c', '#060918', '#9fd4ff'), trim: GOLD, inner: ramp('#eef0f6', '#4a5a7a', '#ffffff'), pattern: true });
  // 肩头描金云纹
  for (const [dx, dy] of [[0, 0], [1, -1], [2, -1], [3, 0], [3, 1], [2, 2], [1, 1]]) { L.s(12 + dx, 52 + dy, GOLD.b, 0.9, T_ACC); }
  L.s(9, 57, GOLD.md, 0.8); L.s(10, 58, GOLD.b, 0.8);
  drawEars(L, f, sk);
  drawFace(L, f, sk);
  neckShade(L, sk);
  drawBrows(L, BROW.sword, hair.xd);
  drawEyes(L, EYE.male, 29, eyePal('#3f82dd', '#100c1c', sk.b));
  L.s(27, 31, '#cfe6ff'); // 星眸二次高光
  nose(L, sk, 'm'); mouth(L, 'smirk', sk);
  hairFront(L, { pal: hair, locks: [[21, 36, 1.1], [23.5, 31, 1.5], [26.5, 25, 1.9], [29.5, 22, 2.2], [34, 22.5, 2.2], [37, 26, 1.9], [40, 31, 1.5], [42.5, 36, 1.1]], base: 19, sideLen: 30 });
  castShadow(L, sk, hair);
  strand(L, hair, 21, 22, 22, -1, 2, 1.2);
  strand(L, hair, 42, 22, 22, 1, 2, 1.2);
  // 发髻 + 玉冠 + 金簪
  L.ell(AX, 10, 5, 3.6, (x, y, u, v) => (v < -0.4 && u < 0.3 ? hair.lt : u > 0.4 ? hair.md : hair.b), 1, T_HAIRF);
  const rows = { 4: [30, 33], 5: [29, 34], 6: [28, 35], 7: [28, 35], 8: [28, 35], 9: [28, 35] };
  for (const [yy, [a, b]] of Object.entries(rows)) for (let x = a; x <= b; x++) {
    const y = +yy;
    L.p(x, y, y === 4 ? JADE.hi : x <= 29 ? JADE.lt : x >= 34 ? JADE.md : JADE.b, 1, T_ACC);
  }
  L.p(31, 6, GOLD.hi, 1, T_ACC); L.p(32, 6, GOLD.b, 1, T_ACC); L.p(31, 7, GOLD.b, 1, T_ACC); L.p(32, 7, GOLD.md, 1, T_ACC);
  for (let x = 27; x <= 36; x++) { L.p(x, 10, x < 31 ? GOLD.hi : GOLD.b, 1, T_ACC); L.p(x, 11, GOLD.md, 1, T_ACC); }
  L.line(20, 8, 43, 8, GOLD.b, 1, T_ACC); L.line(21, 9, 42, 9, GOLD.dk, 1, T_ACC);
  L.p(19, 8, '#f6f2ff', 1, T_ACC); L.p(44, 8, GOLD.hi, 1, T_ACC); L.p(19, 9, '#c8c0e0', 1, T_ACC);
  sparkle(F, 46, 10, '#ffe9a0'); sparkle(F, 14, 16, '#bcd8ff');
}

function drawSu(L, F) {
  const hair = ramp('#1e1b2c', '#05040c', '#a9cbe8'), sk = SKIN.fair;
  // 背后剑柄
  for (let i = 0; i <= 12; i++) {
    const x = 7 + i * 0.6, y = 33 + i;
    L.p(x, y, i % 2 ? '#2c3646' : '#4a5a70', 1, T_ACC); L.p(x + 1, y, '#1a2230', 1, T_ACC);
  }
  for (let x = 10; x <= 17; x++) L.p(x, 46, x < 13 ? GOLD.hi : GOLD.md, 1, T_ACC);
  L.ell(7, 32, 1.4, 1.4, JADE.b, 1, T_ACC);
  L.line(6, 33, 4, 43, JADE.md, 1, T_ACC); L.line(7, 34, 6, 42, JADE.lt, 1, T_ACC);
  // 高马尾
  hairBack(L, hair, (x, y) => {
    if (y < 6 || y > 58) return false;
    const k = (y - 6) / 52, xc = 45 + Math.sin(k * 2.8) * 6 + k * 3, w = 7.5 * (1 - k * 0.8) + 1.2;
    return Math.abs(x - xc) <= w / 2;
  });
  hairBack(L, hair, longHair(12.5, 0.04, 45));
  drawNeck(L, F_STD, sk);
  drawBody(L, { style: 'cross', robe: ramp('#e2f1ec', '#2c4a60', '#ffffff'), trim: ramp('#3a9c7a', '#08262a', '#c8ffe2'), inner: ramp('#ffffff', '#6a7a98', '#ffffff') });
  drawFace(L, F_STD, sk);
  neckShade(L, sk);
  drawBrows(L, BROW.fem, mix(hair.b, sk.md, 0.25));
  drawEyes(L, EYE.fem, 29, eyePal('#3f8e9c', '#1a1222', sk.b));
  blush(L, sk); nose(L, sk, 'f'); mouth(L, 'soft', sk);
  hairFront(L, { pal: hair, locks: [[21, 34, 1.2], [23.5, 30, 1.5], [26.5, 27, 1.7], [29.5, 25, 1.9], [32.5, 27, 1.8], [35.5, 25, 1.8], [38.5, 29, 1.6], [41.5, 33, 1.3]], base: 19, sideLen: 40 });
  castShadow(L, sk, hair);
  strand(L, hair, 20, 23, 30, -1, 3, 1.6);
  strand(L, hair, 43, 23, 27, 1, 3, 1.4);
  // 翠色发带 + 飘带
  L.rect(41, 8, 4, 3, '#3fae86', 1, T_ACC); L.p(41, 8, '#9ff0cc', 1, T_ACC); L.p(44, 10, '#1f6a56', 1, T_ACC);
  for (let i = 0; i < 14; i++) {
    L.p(45 + i, 10 + i * 0.7 + Math.sin(i * 0.8) * 1.2, i % 3 ? '#46b58c' : '#8fe8c4', 1, T_ACC);
    L.p(45 + i * 0.8, 12 + i * 1.1 + Math.sin(i * 0.7 + 1) * 1.2, i % 3 ? '#2f8a6c' : '#6fd8ac', 1, T_ACC);
  }
  // 翡翠玉簪
  L.line(34, 14, 47, 6, JADE.b, 1, T_ACC); L.line(35, 15, 47, 7, JADE.dk, 1, T_ACC);
  L.ell(48, 5, 1.5, 1.5, '#f6fbff', 1, T_ACC); L.p(48, 5, '#ffffff', 1, T_ACC); L.p(49, 6, '#b8c8e0', 1, T_ACC);
  L.line(48, 7, 48, 10, GOLD.b, 1, T_ACC); L.p(48, 11, JADE.lt, 1, T_ACC); L.p(48, 12, JADE.md, 1, T_ACC);
  sparkle(F, 50, 4, '#c8ffe8');
}

function drawFairy(L, F) {
  const hair = ramp('#e6e8f4', '#4a3f8f', '#ffffff'), sk = SKIN.fair;
  // 披帛
  for (let x = 0; x < S; x++) {
    const y = 47 - 10 * Math.sin(Math.PI * x / 63) + Math.sin(x * 0.3) * 1.2;
    L.p(x, y, '#f6d8ff', 0.95, T_ACC); L.p(x, y + 1, '#e2b4f4', 0.95, T_ACC); L.p(x, y + 2, '#b88ad8', 0.9, T_ACC);
  }
  hairBack(L, hair, longHair(14, 0.17, 63));
  drawNeck(L, F_STD, sk);
  drawBody(L, { style: 'cross', robe: ramp('#eef1fb', '#4a4a9a', '#ffffff'), trim: ramp('#b9a4f0', '#2a1a5a', '#ffffff'), inner: ramp('#ffffff', '#7a7ab0', '#ffffff'), pattern: true });
  drawFace(L, F_STD, sk);
  neckShade(L, sk);
  drawBrows(L, BROW.fem, mix(hair.dk, sk.md, 0.3));
  drawEyes(L, EYE.fem, 29, eyePal('#9a5ae0', '#2a1438', sk.b));
  L.s(28, 32, '#ffe8ff');
  blush(L, sk, 29, 0.4); nose(L, sk, 'f'); mouth(L, 'soft', sk);
  hairFront(L, { pal: hair, locks: [[21, 34, 1.2], [24, 30, 1.6], [27, 26, 1.9], [29.8, 23, 2.4], [33.2, 23, 2.4], [36, 26, 1.9], [39, 30, 1.6], [42, 34, 1.2]], base: 19, sideLen: 42 });
  castShadow(L, sk, hair);
  strand(L, hair, 20, 22, 38, -1, 3, 2.0);
  strand(L, hair, 43, 22, 36, 1, 3, 2.0);
  // 朱砂莲花印
  for (const [x, y, c] of [[31, 21, '#ff7a80'], [32, 21, '#ff5a66'], [31, 22, '#e01e3c'], [32, 22, '#c8142e'], [30, 23, '#e01e3c'], [33, 23, '#c8142e'], [31, 23, '#b01030'], [32, 23, '#b01030']]) L.p(x, y, c, 1, T_ACC);
  // 新月冠
  for (const [x, y] of [[28, 9], [29, 10], [30, 11], [31, 11], [32, 11], [33, 11], [34, 10], [35, 9]]) L.p(x, y, x < 31 ? GOLD.hi : GOLD.b, 1, T_ACC);
  L.p(31, 9, '#c89aff', 1, T_ACC); L.p(32, 9, '#8a4ad8', 1, T_ACC); L.p(31, 10, '#a86af0', 1, T_ACC); L.p(32, 10, '#6a2ab8', 1, T_ACC);
  // 金步摇
  L.ell(19.5, 14, 2.4, 2, GOLD.b, 1, T_ACC); L.p(19, 13, GOLD.hi, 1, T_ACC); L.p(20, 14, '#e03050', 1, T_ACC); L.p(21, 15, GOLD.md, 1, T_ACC);
  for (const [x, len] of [[18, 9], [21, 7]]) {
    for (let i = 1; i <= len; i++) L.p(x, 15 + i, i % 2 ? GOLD.b : GOLD.dk, 1, T_ACC);
    L.p(x, 16 + len, '#fff0f8', 1, T_ACC); L.p(x, 17 + len, '#f08ab8', 1, T_ACC);
  }
  sparkle(F, 12, 10, '#e8c8ff', true); sparkle(F, 50, 18, '#ffffff'); sparkle(F, 54, 40, '#e8c8ff'); sparkle(F, 8, 30, '#ffffff');
  glow(F, 31.5, 22, 2.5, '#ff4a6a', 0.35);
}

function drawLinShuang(L, F) {
  const hair = ramp('#2c2f45', '#07080f', '#86ecff'), sk = SKIN.fair;
  hairBack(L, hair, (x, y) => y >= 12 && y <= 41 - ((x * 3) % 2) && Math.abs(x - AX) <= 14.2 && (y > 20 || ((x - AX) / 14.5) ** 2 + ((y - 24) / 13) ** 2 <= 1));
  drawNeck(L, F_STD, sk);
  const robe = ramp('#1d5c69', '#06141e', '#8ff0e8');
  drawBody(L, { style: 'mandarin', robe, trim: GOLD, inner: ramp('#183a44') });
  // 工具背带
  for (let i = 0; i <= 34; i++) { const x = 9 + i, y = 49 + i * 0.42; L.p(x, y, '#8a5630', 1, T_ACC); L.p(x, y + 1, '#5a3418', 1, T_ACC); }
  L.rect(21, 53, 3, 3, GOLD.b, 1, T_ACC); L.p(22, 54, GOLD.dk, 1, T_ACC); L.p(21, 53, GOLD.hi, 1, T_ACC);
  // 青光接缝
  L.line(10, 53, 19, 49, '#5ff4ff', 0.75, T_ACC); L.line(53, 53, 44, 49, '#5ff4ff', 0.6, T_ACC);
  drawFace(L, F_STD, sk);
  neckShade(L, sk);
  drawBrows(L, BROW.bold, mix(hair.b, sk.md, 0.2));
  drawEyes(L, EYE.fem, 29, eyePal('#e39a2a', '#1a1018', sk.b));
  blush(L, sk, 29, 0.32); nose(L, sk, 'f'); mouth(L, 'smirk', sk);
  L.p(24, 36, '#7a6e78', 0.45); L.p(25, 37, '#7a6e78', 0.35); // 机油小污渍
  hairFront(L, { pal: hair, locks: [[21, 33, 1.2], [23.5, 29, 1.5], [26.5, 26, 1.6], [30, 24.5, 1.5], [33.5, 26.5, 1.4], [36.5, 28, 1.4], [39.5, 31, 1.3], [42, 34, 1.2]], base: 19, sideLen: 40 });
  castShadow(L, sk, hair);
  strand(L, hair, 20, 24, 15, -1, 3, 0.6);
  strand(L, hair, 43, 24, 14, 1, 3, 0.6);
  // 青铜护目镜（额挂）
  for (let x = 17; x <= 46; x++) {
    const y = Math.round(16 + ((x - AX) / 14) ** 2 * 3);
    L.p(x, y, '#6a4a30', 1, T_ACC); L.p(x, y + 1, '#3e2818', 1, T_ACC);
  }
  const BR = ramp('#c08a3a', '#3a1a08', '#fff0c0'), GL = ramp('#2fc4dc', '#06283a', '#e8ffff');
  for (const cx of [25.5, 37.5]) {
    L.ell(cx, 15, 4.3, 3.8, (x, y, u, v) => (u + v < -0.5 ? BR.hi : u + v > 0.6 ? BR.md : BR.b), 1, T_ACC);
    L.ell(cx, 15, 2.8, 2.4, (x, y, u, v) => (u + v < -0.6 ? GL.hi : u + v > 0.5 ? GL.dk : GL.b), 1, T_ACC);
    L.p(cx - 1.4, 14, '#ffffff', 1, T_ACC);
  }
  L.rect(30, 14, 4, 2, BR.md, 1, T_ACC); L.p(30, 14, BR.hi, 1, T_ACC);
  // 赛博耳麦
  const MT = ramp('#3a4252', '#080a14', '#c8d8f0');
  L.ell(45, 31, 2.7, 3.5, (x, y, u, v) => (u + v < -0.4 ? MT.lt : u + v > 0.5 ? MT.dk : MT.b), 1, T_ACC);
  L.ell(45, 31, 1.1, 1.8, '#6ff8ff', 1, T_ACC); L.p(45, 30, '#ffffff', 1, T_ACC);
  L.line(45, 27, 44, 19, MT.md, 1, T_ACC);
  L.line(44, 34, 41, 37, MT.b, 1, T_ACC); L.line(41, 37, 37, 38, MT.b, 1, T_ACC);
  L.p(36, 38, '#7ff8ff', 1, T_ACC);
  glow(F, 45, 31, 5, '#5ff4ff', 0.3); glow(F, 36, 38, 2.5, '#5ff4ff', 0.35);
  sparkle(F, 22, 13, '#ffffff');
}

function drawShen(L, F) {
  const hair = ramp('#2c2528', '#0a0608', '#b8a8a8'), sk = SKIN.warm;
  const f = { top: 18, chin: 44, w: 13, jaw: 9, jp: 2.1, eye: 30 };
  const BC = ramp('#6a2a3e', '#1a0610', '#ffb4a4');
  // 帽翅（耳后垂带）
  L.rect(15, 18, 3, 13, BC.md, 1, T_ACC); L.rect(46, 18, 3, 13, BC.dk, 1, T_ACC);
  L.p(15, 18, BC.lt, 1, T_ACC);
  drawNeck(L, f, sk, 52);
  drawBody(L, { top: 47, wide: 2, style: 'cross', robe: ramp('#b8342a', '#3a0610', '#ffd4a0'), trim: GOLD, inner: ramp('#f8ecd8', '#7a5a40', '#ffffff'), pattern: true });
  // 铜钱暗纹
  for (const [x, y] of [[12, 56], [20, 61], [44, 60], [52, 55], [8, 62], [56, 62]]) {
    L.ell(x, y, 1.6, 1.6, GOLD.md, 0.75, T_ACC); L.p(x, y, '#7a1a14', 0.9, T_ACC);
  }
  // 翡翠玉佩
  L.line(38, 50, 40, 53, '#d0303a', 1, T_ACC);
  L.ell(40, 56, 3, 3, (x, y, u, v) => (u + v < -0.6 ? JADE.hi : u + v > 0.6 ? JADE.dk : JADE.b), 1, T_ACC);
  L.p(40, 56, '#1a3a30', 1, T_ACC);
  for (let x = 39; x <= 41; x++) L.line(x, 59, x + (x - 40), 63, x === 40 ? '#e04048' : '#a01a24', 1, T_ACC);
  drawEars(L, f, sk);
  drawFace(L, f, sk);
  neckShade(L, sk);
  drawBrows(L, BROW.thick, hair.dk, 1);
  drawEyes(L, EYE.smile, 30, eyePal('#3a2418', '#2a1410', sk.b));
  L.ell(24.5, 37, 2.6, 1.3, sk.blush, 0.45); L.ell(39.5, 37, 2.6, 1.3, sk.blush, 0.45);
  nose(L, sk, 'm', 30);
  for (const [x, y] of [[29, 38], [30, 38], [28, 39], [27, 40]]) L.s(x, y, hair.b);
  mouth(L, 'grin', sk, 41);
  for (const [x, y] of [[31, 43], [32, 43], [31, 44], [32, 44], [31, 45]]) L.p(x, y, hair.b);
  hairFront(L, { pal: hair, rx: 15, faceHalf: 12.5, locks: [], base: 19, sideLen: 32 });
  castShadow(L, sk, hair);
  // 员外锦缎帽
  for (let y = 5; y <= 21; y++) {
    const hw = y < 8 ? 10 + (y - 5) * 1.6 : 15.5;
    for (let x = Math.ceil(AX - hw); x <= Math.floor(AX + hw); x++) {
      const ex = x - AX;
      let c = BC.b;
      if (y <= 6) c = BC.lt;
      if (ex > hw - 3) c = BC.dk; else if (ex > 5) c = BC.md;
      if (ex < -hw + 2) c = BC.lt;
      if ((x + y) % 6 === 0 || (x - y + 60) % 6 === 0) c = mix(c, GOLD.b, 0.55);
      if (x === 31 || x === 32) c = x === 31 ? BC.md : BC.dk;
      if (y >= 19) c = y === 19 ? GOLD.hi : (ex > 6 ? GOLD.md : GOLD.b);
      L.p(x, y, c, 1, T_ACC);
    }
  }
  L.ell(AX, 18.5, 2.2, 1.8, (x, y, u, v) => (u + v < -0.4 ? JADE.hi : u + v > 0.5 ? JADE.dk : JADE.b), 1, T_ACC);
  L.p(31, 18, '#ffffff', 1, T_ACC);
  glow(F, 40, 56, 4, '#7affc8', 0.18); sparkle(F, 47, 18, '#fff2b0');
}

function drawChen(L, F) {
  const hair = ramp('#2b2329', '#08050c', '#cbb4a4'), sk = SKIN.warm;
  const f = { top: 17, chin: 42, w: 11, jaw: 8, jp: 2.0, eye: 29 };
  // 发带飘尾
  for (let i = 0; i < 28; i++) {
    L.p(44 + i * 0.45 + Math.sin(i * 0.4) * 1.5, 15 + i, i % 4 ? '#eef0f0' : '#ffffff', 1, T_ACC);
    L.p(45 + i * 0.3 + Math.sin(i * 0.4 + 1) * 1.5, 16 + i * 1.05, '#c4c8d0', 1, T_ACC);
  }
  hairBack(L, hair, longHair(13, 0.1, 60));
  drawNeck(L, f, sk);
  drawBody(L, { style: 'cross', robe: ramp('#eef2ec', '#36504a', '#ffffff'), trim: ramp('#5c8a74', '#0c2018', '#d8ffe8'), inner: ramp('#ffffff', '#6a7a80', '#ffffff') });
  // 青竹纹
  const BB = ramp('#6aa070', '#0a2a18', '#d8ffd0');
  for (let y = 50; y < S; y++) { L.p(47, y, y % 4 === 0 ? BB.dk : BB.b, 0.85, T_ACC); L.p(48, y, y % 4 === 0 ? BB.dk : BB.md, 0.85, T_ACC); }
  for (const [x, y] of [[49, 51], [50, 50], [51, 50], [49, 55], [50, 54], [52, 54], [45, 58], [44, 57], [43, 57]]) L.p(x, y, BB.b, 0.85, T_ACC);
  drawFace(L, f, sk);
  neckShade(L, sk);
  drawBrows(L, BROW.gentle, hair.dk);
  drawEyes(L, EYE.male, 29, eyePal('#8a5a3c', '#1a1014', sk.b));
  nose(L, sk, 'm'); mouth(L, 'smile', sk);
  hairFront(L, { pal: hair, locks: [[21, 35, 1.2], [24, 30, 1.6], [27, 26, 1.8], [30, 23, 2.1], [33.5, 24, 2.1], [36.5, 27, 1.8], [39.5, 31, 1.5], [42.5, 35, 1.2]], base: 19, sideLen: 36 });
  castShadow(L, sk, hair);
  strand(L, hair, 21, 22, 24, -1, 2, 1.0);
  strand(L, hair, 42, 22, 24, 1, 2, 1.0);
  // 小髻 + 木簪
  L.ell(AX, 10, 4, 3, (x, y, u, v) => (v < -0.3 && u < 0.2 ? hair.lt : u > 0.4 ? hair.md : hair.b), 1, T_HAIRF);
  L.line(24, 11, 39, 8, '#a8743a', 1, T_ACC); L.p(23, 11, '#e8d8b0', 1, T_ACC);
  // 白发带
  for (let x = 17; x <= 46; x++) {
    const y = Math.round(13 + ((x - AX) / 14) ** 2 * 6);
    if (L.T(x, y) !== T_HAIRF && L.T(x, y + 1) !== T_HAIRF) continue;
    L.p(x, y, x > 40 ? '#d8dce0' : '#f8f8f4', 1, T_ACC); L.p(x, y + 1, '#c4c8d0', 1, T_ACC);
  }
  // 玉扇半遮
  const px = 20, py = 64, a0 = -2.75, a1 = -0.55, ribs = 9;
  for (let y = 40; y < S; y++) for (let x = 0; x < 44; x++) {
    const r = Math.hypot(x - px, y - py), ang = Math.atan2(y - py, x - px);
    if (r < 4 || r > 17.5 || ang < a0 || ang > a1) continue;
    const ri = Math.floor((ang - a0) / ((a1 - a0) / ribs));
    let c = ri % 2 ? '#dcefe2' : '#c9e3d3';
    const edgeAng = Math.abs(((ang - a0) / ((a1 - a0) / ribs)) % 1);
    if (edgeAng < 0.14) c = '#6a9f84';
    if (r > 15.8) c = r > 16.8 ? '#2f7a58' : '#5fc394';
    else if (r > 7 && r < 14.5 && y > py - 13 + Math.abs(Math.sin(x * 0.45)) * 4 && y < py - 6) c = mix(c, '#3a4a46', 0.6);
    if (r < 6.5) c = r < 5.5 ? '#3f8f6a' : '#6a9f84';
    L.p(x, y, c, 1, T_ACC);
  }
  L.ell(21, 60, 3.4, 2.6, (x, y, u, v) => (u < -0.3 ? sk.hi : u > 0.4 ? sk.md : sk.b), 1, T_SKIN);
  L.rect(14, 62, 12, 2, '#e4ebe6', 1, T_CLOTH); L.line(14, 62, 25, 62, '#5c8a74', 1, T_CLOTH);
  sparkle(F, 10, 44, '#d8ffe8');
}

function drawGu(L, F) {
  const hair = ramp('#18171f', '#040308', '#a8b0c8'), sk = SKIN.tan;
  const f = { top: 17, chin: 42, w: 11, jaw: 6, jp: 3.0, eye: 29 };
  const RED = ramp('#b0242c', '#2a0408', '#ffa080'), IRON = ramp('#464e60', '#0a0c18', '#d0dcf0');
  // 红披风
  for (let y = 41; y < S; y++) {
    const hw = 19 + (y - 41) * 0.6;
    for (let x = Math.ceil(AX - hw); x <= Math.floor(AX + hw); x++) L.p(x, y, (x * 5 + (y >> 2)) % 7 === 0 ? RED.dk : (x > AX ? RED.md : RED.b), 1, T_CLOTH);
  }
  // 抹额飘带
  for (let i = 0; i < 16; i++) {
    L.p(44 + i, 20 + i * 0.4 + Math.sin(i * 0.7) * 1.2, i % 3 ? RED.b : RED.lt, 1, T_ACC);
    L.p(44 + i * 0.85, 22 + i * 0.75 + Math.sin(i * 0.6 + 1) * 1.2, RED.md, 1, T_ACC);
  }
  hairBack(L, hair, longHair(13.5, 0.02, 40));
  drawNeck(L, f, sk);
  drawBody(L, { style: 'cross', robe: ramp('#2a2d38', '#06070e', '#a0a8c0'), trim: RED, inner: ramp('#d8d4cc') });
  scalePlate(L, IRON, 50, y => 9.5 + (y - 50) * 0.3, true);
  for (let y = 45; y <= 48; y++) for (let x = 25; x <= 38; x++) L.p(x, y, y === 45 ? IRON.hi : x > 35 ? IRON.dk : IRON.b, 1, T_CLOTH);
  pauldrons(L, IRON, { dx: 19, top: 49, rx: 10, ry: 5.5 });
  // 红缨
  for (const side of [-1, 1]) {
    const bx = Math.round(AX + side * 19);
    for (let i = -2; i <= 2; i++) L.line(bx + i, 43, bx + i + side * 2, 47 + ((i + 2) % 3), [RED.b, RED.lt, RED.dk][(i + 2) % 3], 1, T_ACC);
    L.p(bx, 42, GOLD.hi, 1, T_ACC); L.p(bx + 1, 42, GOLD.b, 1, T_ACC);
  }
  drawEars(L, f, sk);
  drawFace(L, f, sk);
  neckShade(L, sk);
  drawBrows(L, BROW.angry, hair.xd);
  drawEyes(L, EYE.sharp, 29, eyePal('#7f8fa6', '#0c0a10', sk.b));
  nose(L, sk, 'm'); mouth(L, 'stern', sk);
  L.line(23, 33, 26, 37, mix(sk.dk, '#a83a3a', 0.45)); L.p(24, 33, sk.hi); // 战损小疤
  hairFront(L, { pal: hair, locks: [[21, 32, 1.3], [24, 27, 1.6], [27, 23, 1.7], [33, 22, 2], [36, 25, 1.6], [39, 28, 1.5], [42, 32, 1.2]], base: 19, sideLen: 28 });
  castShadow(L, sk, hair);
  // 发髻 + 玄铁发冠
  L.ell(AX, 9, 4.5, 3.4, (x, y, u, v) => (v < -0.3 && u < 0.2 ? hair.lt : u > 0.4 ? hair.md : hair.b), 1, T_HAIRF);
  for (let x = 27; x <= 36; x++) { L.p(x, 10, x < 31 ? IRON.hi : IRON.b, 1, T_ACC); L.p(x, 11, IRON.md, 1, T_ACC); }
  L.p(31, 10, '#e83030', 1, T_ACC); L.p(32, 10, '#a01018', 1, T_ACC);
  // 赤红抹额
  for (let x = 19; x <= 44; x++) {
    const y = Math.round(19 + ((x - AX) / 14) ** 2 * 2);
    L.p(x, y, x < 30 ? RED.lt : RED.b, 1, T_ACC); L.p(x, y + 1, RED.b, 1, T_ACC); L.p(x, y + 2, RED.dk, 1, T_ACC);
  }
  L.rect(30, 19, 4, 3, IRON.b, 1, T_ACC); L.p(30, 19, IRON.hi, 1, T_ACC); L.p(31, 20, GOLD.hi, 1, T_ACC); L.p(32, 20, GOLD.b, 1, T_ACC);
  L.line(34, 22, 32, 28, hair.b, 1, T_HAIRF); L.line(35, 22, 34, 25, hair.lt, 1, T_HAIRF);
}

function drawElder(L, F) {
  const hair = ramp('#eeeef2', '#5a5a7a', '#ffffff'), sk = SKIN.rosy;
  const f = { top: 17, chin: 41, w: 11, jaw: 8, jp: 1.9, eye: 29 };
  hairBack(L, hair, longHair(13, 0.08, 56));
  drawNeck(L, f, sk);
  drawBody(L, { style: 'cross', robe: ramp('#3a5878', '#0a1428', '#b4dcff'), trim: ramp('#e8dcc0', '#4a3a20', '#ffffff'), inner: ramp('#ffffff', '#7a8aa0', '#ffffff'), pattern: true });
  drawEars(L, f, sk);
  drawFace(L, f, sk);
  neckShade(L, sk);
  L.line(28, 21, 35, 21, sk.md, 0.7); L.line(29, 23, 34, 23, sk.md, 0.5);
  L.s(22, 30, sk.md, 0.7); L.s(22, 32, sk.md, 0.6);
  drawEyes(L, EYE.kind, 29, eyePal('#5a3a2a', '#3a2622', sk.b));
  drawBrows(L, [[29, 25], [28, 25], [27, 25], [26, 25], [25, 25], [24, 26], [23, 26], [22, 27], [22, 28], [21, 29], [21, 30], [27, 24], [26, 24], [25, 24]], hair.b);
  drawBrows(L, [[24, 27], [23, 27], [22, 29], [21, 31]], hair.md);
  blush(L, sk, 29, 0.55);
  nose(L, sk, 'm'); L.p(31, 35, sk.md, 0.6);
  hairFront(L, { pal: hair, locks: [[21, 30, 1.3], [23, 27, 1.5], [40, 27, 1.5], [42, 30, 1.3]], base: 19, sideLen: 29 });
  castShadow(L, sk, hair);
  // 长须
  for (let y = 38; y < S; y++) {
    const hw = 7.5 - (y - 38) * 0.2 + Math.sin(y * 0.6) * 0.6, xc = AX + Math.sin(y * 0.15) * 1.2;
    for (let x = Math.ceil(xc - hw); x <= Math.floor(xc + hw); x++) {
      if (y > S - 3 && (x * 5) % 3 === 0) continue;
      let c = hair.b;
      if ((x * 3 + (y >> 2)) % 4 === 0) c = hair.md;
      if (x > xc + hw - 2) c = hair.md;
      if (x < xc - hw + 1.5) c = hair.hi;
      L.p(x, y, c, 1, T_HAIRF);
    }
  }
  const must = { 36: [29, 34], 37: [26, 37], 38: [24, 39], 39: [23, 40] };
  for (const [yy, [a, b]] of Object.entries(must)) for (let x = a; x <= b; x++) {
    const y = +yy;
    if (y >= 38 && x > a + 3 && x < b - 3) continue;
    L.p(x, y, y === 36 ? hair.hi : (x > AX + 3 ? hair.md : hair.b), 1, T_HAIRF);
  }
  // 发髻 + 太极道冠 + 木簪
  L.ell(AX, 10, 5, 3.5, (x, y, u, v) => (v < -0.3 && u < 0.2 ? hair.hi : u > 0.4 ? hair.md : hair.b), 1, T_HAIRF);
  for (let x = 26; x <= 37; x++) { L.p(x, 10, GOLD.b, 1, T_ACC); L.p(x, 11, '#3a2a20', 1, T_ACC); L.p(x, 12, '#2a1c14', 1, T_ACC); }
  L.ell(AX, 6.5, 4.6, 4.6, (x, y, u, v) => (u + v < -0.4 ? GOLD.hi : GOLD.md), 1, T_ACC);
  L.ell(AX, 6.5, 3.6, 3.6, (x, y, u, v) => {
    const a1 = u * u + (v + 0.5) ** 2, a2 = u * u + (v - 0.5) ** 2;
    if (a1 < 0.25) return a1 < 0.03 ? '#1a1a22' : '#f4f4f0';
    if (a2 < 0.25) return a2 < 0.03 ? '#f4f4f0' : '#1a1a22';
    return u < 0 ? '#f4f4f0' : '#1a1a22';
  }, 1, T_ACC);
  L.line(21, 11, 42, 9, '#a8743a', 1, T_ACC); L.p(20, 11, '#e8d8b0', 1, T_ACC); L.p(43, 9, '#e8d8b0', 1, T_ACC);
  sparkle(F, 44, 6, '#fff2c0');
}

function drawBoss(L, F) {
  const hair = ramp('#16111c', '#030206', '#ff6a5a'), sk = SKIN.pale;
  const f = { top: 17, chin: 42, w: 11, jaw: 6, jp: 2.8, eye: 29 };
  const ARM = ramp('#2a2430', '#060308', '#c4acd4'), BZ = ramp('#a8842e', '#2a1606', '#ffe9a0'), CR = ramp('#5a0e16', '#12020a', '#ff7a50');
  // 帝王高领披风
  for (let y = 40; y < S; y++) {
    const hw = 21 + (y - 40) * 0.6;
    for (let x = Math.ceil(AX - hw); x <= Math.floor(AX + hw); x++) L.p(x, y, (x * 5 + (y >> 2)) % 7 === 0 ? CR.dk : (x > AX ? CR.md : CR.b), 1, T_CLOTH);
  }
  for (let y = 28; y <= 50; y++) {
    const outer = 13 + (50 - y) * 0.42;
    for (const side of [-1, 1]) for (let d = 12; d <= outer; d++) {
      const x = Math.round(AX + side * d);
      L.p(x, y, d > outer - 1 ? GOLD.b : (side > 0 ? CR.md : CR.b), 1, T_CLOTH);
    }
  }
  hairBack(L, hair, longHair(14.5, 0.2, 63));
  drawNeck(L, f, sk);
  drawBody(L, { style: 'cross', robe: ARM, trim: GOLD, inner: ramp('#3a1018'), pattern: true });
  // 龙纹胸甲
  for (let y = 50; y < S; y++) {
    const hw = 11 + (y - 50) * 0.3;
    for (let x = Math.ceil(AX - hw); x <= Math.floor(AX + hw); x++) {
      let c = (y - 50) % 4 === 0 ? ARM.lt : (x > AX + 4 ? ARM.md : ARM.b);
      if (x > AX + hw - 1.5) c = ARM.dk;
      L.p(x, y, c, 1, T_CLOTH);
    }
  }
  for (let x = 22; x <= 41; x++) {
    const y = Math.round(57 + 3 * Math.sin((x - 22) * 0.48));
    L.p(x, y, GOLD.hi, 1, T_ACC); L.p(x, y + 1, GOLD.md, 1, T_ACC);
    if (x % 3 === 0) L.p(x, y - 1, GOLD.b, 1, T_ACC);
  }
  L.rect(41, 55, 3, 3, GOLD.b, 1, T_ACC); L.p(42, 56, '#ff3a26', 1, T_ACC); L.p(44, 55, GOLD.hi, 1, T_ACC);
  for (let y = 44; y <= 48; y++) for (let x = 25; x <= 38; x++) L.p(x, y, y === 44 ? GOLD.hi : y === 48 ? GOLD.md : (x > 35 ? ARM.md : ARM.b), 1, T_CLOTH);
  pauldrons(L, ARM, { dx: 20, top: 49, rx: 11, ry: 6.5, edge: GOLD });
  for (const side of [-1, 1]) {
    for (let i = 0; i < 9; i++) {
      const y = 44 - i, w = Math.max(0, 2.5 - i * 0.28);
      for (let d = -w; d <= w; d++) L.p(AX + side * (18 + i * 0.7) + d, y, d < 0 ? BZ.hi : BZ.md, 1, T_ACC);
    }
  }
  drawFace(L, f, sk);
  neckShade(L, sk);
  for (let x = 23; x <= 29; x++) { L.s(x, 27, mix(sk.md, '#4a1a3a', 0.45), 0.7); L.s(x, 26, mix(sk.md, '#4a1a3a', 0.4), 0.35); }
  drawBrows(L, BROW.angry, hair.xd);
  drawEyes(L, EYE.slit, 29, eyePal('#ff3a26', '#0a0408', sk.b));
  nose(L, sk, 'm'); mouth(L, 'stern', sk);
  hairFront(L, { pal: hair, locks: [[21, 34, 1.2], [23.5, 30, 1.5], [26.5, 25, 1.8], [37, 25, 1.8], [40, 30, 1.5], [42.5, 34, 1.2]], base: 19, sideLen: 34 });
  castShadow(L, sk, hair);
  strand(L, hair, 20, 22, 28, -1, 3, 1.4);
  strand(L, hair, 43, 22, 28, 1, 3, 1.4);
  // 暗金青铜帝冠
  for (let x = 18; x <= 45; x++) {
    const yb = Math.round(18 + ((x - AX) / 14) ** 2 * 3);
    for (let y = yb - 3; y <= yb; y++) {
      let c = y === yb - 3 ? BZ.hi : y === yb ? BZ.dk : (x > 38 ? BZ.md : BZ.b);
      if (y === yb - 2 && x % 4 === 0) c = BZ.dk;
      L.p(x, y, c, 1, T_ACC);
    }
  }
  for (let y = 1; y <= 15; y++) {
    const hw = (y - 1) / 14 * 4.6;
    for (let x = Math.ceil(AX - hw); x <= Math.floor(AX + hw); x++) L.p(x, y, x < AX - hw + 1 ? BZ.hi : x > AX + 1 ? BZ.md : BZ.b, 1, T_ACC);
  }
  for (const side of [-1, 1]) {
    for (let t = 0; t <= 1.0001; t += 0.05) {
      const x = AX + side * (11 + t * 9), y = 15 - t * 11 + t * t * 2;
      L.p(x, y, BZ.b, 1, T_ACC); if (t < 0.6) L.p(x, y + 1, BZ.md, 1, T_ACC);
    }
    for (let y = 8; y <= 15; y++) { const w = (y - 8) / 7 * 1.8; for (let d = -w; d <= w; d++) L.p(AX + side * 6 + d, y, BZ.lt, 1, T_ACC); }
    const bx = side < 0 ? 18 : 45;
    for (let y = 19; y <= 30; y++) L.p(bx, y, y % 2 ? GOLD.b : '#c02a2a', 1, T_ACC);
  }
  L.ell(AX, 12, 1.8, 2.3, (x, y, u, v) => (u + v < -0.3 ? '#ff9a8a' : '#d81e1e'), 1, T_ACC);
  glow(F, 26.5, 31, 4, '#ff3a26', 0.35); glow(F, 36.5, 31, 4, '#ff3a26', 0.35); glow(F, AX, 12, 4, '#ff4a2a', 0.4);
  sparkle(F, 22, 31, '#ffb08a'); sparkle(F, 41, 31, '#ffb08a');
}

// ───────────────────────── 九州六大势力领袖 ─────────────────────────
function gear(L, cx, cy, r, R, teeth = 8, a = 1, tag = 0, rot = 0) {
  const ro = r + 1.3;
  for (let y = Math.floor(cy - ro); y <= Math.ceil(cy + ro); y++) for (let x = Math.floor(cx - ro); x <= Math.ceil(cx + ro); x++) {
    const dx = x - cx, dy = y - cy, d = Math.hypot(dx, dy), th = Math.atan2(dy, dx) + rot;
    const edge = r + (Math.cos(th * teeth) > 0.25 ? 1.3 : 0);
    if (d > edge || d < r * 0.38) continue;
    const u = dx / ro, v = dy / ro;
    let c = u + v < -0.5 ? R.hi : u + v > 0.55 ? R.md : R.b;
    if (d < r * 0.38 + 1) c = R.dk;
    L.p(x, y, c, a, tag);
  }
}
function topknot(L, hair, y = 10, rx = 4.5, ry = 3.4) {
  L.ell(AX, y, rx, ry, (x, yy, u, v) => (v < -0.3 && u < 0.2 ? hair.lt : u > 0.4 ? hair.md : hair.b), 1, T_HAIRF);
}

function drawDugu(L, F) {
  const hair = ramp('#d8e2f2', '#263868', '#ffffff'), sk = SKIN.fair;
  const f = { top: 17, chin: 42, w: 11, jaw: 7, jp: 2.6, eye: 29 };
  const STEEL = ramp('#bfe0ff', '#162850', '#ffffff'), SV = ramp('#e6eef8', '#384a7c', '#ffffff'), FROST = ramp('#4ca4f0', '#0a1c42', '#e4f6ff');
  // 背后悬浮本命飞剑（冷锋寒芒 + 剑穗）
  for (let i = 0; i <= 28; i++) {
    const x = 48 + i * 0.42, y = 40 - i * 1.3;
    L.p(x - 1, y, '#8ad8ff', 0.45);
    L.p(x, y, i > 24 ? '#ffffff' : STEEL.hi, 1, T_ACC);
    L.p(x + 1, y, i > 24 ? STEEL.lt : STEEL.b, 1, T_ACC);
    L.p(x + 2, y, STEEL.dk, 0.9, T_ACC);
  }
  L.line(43, 41, 53, 38, SV.hi, 1, T_ACC); L.line(43, 42, 53, 39, FROST.md, 1, T_ACC);
  L.p(48, 40, '#7ff4ff', 1, T_ACC);
  for (let i = 0; i < 6; i++) L.p(47 - i * 0.35, 43 + i, i % 2 ? '#1e2c4a' : '#4a648a', 1, T_ACC);
  L.ell(45, 49, 1.3, 1.3, FROST.lt, 1, T_ACC);
  // 左侧远景伴生小剑影
  for (let i = 0; i < 14; i++) { L.p(11 - i * 0.3, 38 - i * 1.1, '#bfeaff', 0.7); L.p(12 - i * 0.3, 38 - i * 1.1, '#4ca4f0', 0.45); }
  L.line(9, 39, 14, 37, '#8ad8ff', 0.75);
  hairBack(L, hair, longHair(13, 0.13, 60));
  drawNeck(L, f, sk);
  drawBody(L, { style: 'cross', robe: ramp('#eef4fc', '#243a6c', '#ffffff'), trim: FROST, inner: ramp('#182a4e', '#080f22', '#70a8e0'), pattern: true });
  for (const [dx, dy] of [[0, 0], [1, -1], [2, -1], [3, 0], [3, 1], [2, 2], [1, 1]]) L.s(12 + dx, 53 + dy, FROST.b, 0.9, T_ACC);
  drawEars(L, f, sk);
  drawFace(L, f, sk);
  neckShade(L, sk);
  drawBrows(L, BROW.sword, '#384e78');
  drawEyes(L, EYE.sharp, 29, eyePal('#4ab8ff', '#14203c', sk.b));
  L.s(27, 31, '#dff4ff');
  nose(L, sk, 'm'); mouth(L, 'stern', sk);
  // 中分长刘海，露出凌厉剑眉与额间剑印
  hairFront(L, { pal: hair, locks: [[21, 35, 1.2], [23.5, 30, 1.6], [26, 24.5, 2.2], [37.5, 24.5, 2.2], [40, 30, 1.6], [42.5, 35, 1.2]], base: 18, sideLen: 34 });
  castShadow(L, sk, hair);
  strand(L, hair, 21, 22, 30, -1, 2, 1.4);
  strand(L, hair, 42, 22, 30, 1, 2, 1.4);
  // 霜蓝剑纹额印（清晰无遮挡）
  L.p(31, 20, '#e4f8ff', 1, T_ACC); L.p(32, 20, '#8ad8ff', 1, T_ACC);
  L.p(31, 21, '#5ab8ff', 1, T_ACC); L.p(32, 21, '#2a78c8', 1, T_ACC);
  L.p(31, 22, '#4aa8ff', 1, T_ACC); L.p(32, 22, '#1e5aa8', 1, T_ACC);
  L.p(31, 23, '#8ad8ff', 1, T_ACC);
  // 发髻 + 寒银剑冠
  topknot(L, hair);
  const rows = { 4: [30, 33], 5: [29, 34], 6: [28, 35], 7: [28, 35], 8: [28, 35], 9: [28, 35] };
  for (const [yy, [a, b]] of Object.entries(rows)) for (let x = a; x <= b; x++) {
    const y = +yy;
    L.p(x, y, y === 4 ? SV.hi : x <= 29 ? SV.lt : x >= 34 ? SV.md : SV.b, 1, T_ACC);
  }
  L.p(31, 6, '#dff6ff', 1, T_ACC); L.p(32, 6, '#5ab8ff', 1, T_ACC); L.p(31, 7, '#5ab8ff', 1, T_ACC); L.p(32, 7, '#2a78c8', 1, T_ACC);
  for (let x = 27; x <= 36; x++) { L.p(x, 10, x < 31 ? SV.hi : SV.b, 1, T_ACC); L.p(x, 11, SV.dk, 1, T_ACC); }
  L.line(19, 8, 44, 8, SV.lt, 1, T_ACC); L.line(20, 9, 43, 9, SV.dk, 1, T_ACC);
  for (let i = 0; i < 9; i++) glow(F, 48 + i * 1.45, 39 - i * 4.4, 3.2, '#7ad8ff', 0.22);
  sparkle(F, 59, 4, '#dff4ff', true); sparkle(F, 10, 14, '#bfe6ff');
}

function drawMo(L, F) {
  const hair = ramp('#3a3638', '#0a0808', '#d0c8c0'), sk = SKIN.warm;
  const f = { top: 17, chin: 42, w: 11, jaw: 7, jp: 2.2, eye: 29 };
  const ROBE = ramp('#3a2c1c', '#0a0604', '#e8c890'), BR = ramp('#c08a3a', '#3a1a08', '#fff0c0');
  const grey = mix(hair.b, '#b8b8b8', 0.45);
  hairBack(L, hair, longHair(12.5, 0.05, 44));
  drawNeck(L, f, sk);
  drawBody(L, { style: 'cross', robe: ROBE, trim: GOLD, inner: ramp('#e8dcc0', '#5a4a30', '#ffffff'), pattern: true });
  gear(L, 16, 56, 2.6, BR, 8, 1, T_ACC);
  // 胸前机关图卷
  L.rect(41, 55, 9, 6, '#e8dcb8', 1, T_ACC); L.rect(41, 55, 9, 1, '#a8885a', 1, T_ACC); L.rect(41, 60, 9, 1, '#a8885a', 1, T_ACC);
  L.line(43, 57, 47, 57, '#3a5a8a', 1, T_ACC); L.line(45, 56, 45, 59, '#3a5a8a', 1, T_ACC); L.p(48, 58, '#3a5a8a', 1, T_ACC);
  drawEars(L, f, sk);
  drawFace(L, f, sk);
  neckShade(L, sk);
  L.s(22, 30, sk.md, 0.7); L.s(22, 32, sk.md, 0.5); L.line(28, 21, 35, 21, sk.md, 0.5);
  drawBrows(L, BROW.thick, grey);
  drawEyes(L, EYE.male, 29, eyePal('#c89a4a', '#1a1210', sk.b));
  nose(L, sk, 'm');
  L.p(31, 39, mix(sk.dk, '#3a0c1c', 0.4)); L.p(32, 39, mix(sk.dk, '#3a0c1c', 0.4));
  const must = { 37: [29, 34], 38: [27, 30] };
  for (const [yy, [a, b]] of Object.entries(must)) for (let x = a; x <= b; x++) { L.p(x, +yy, x < 31 ? grey : hair.md); L.p(63 - x, +yy, hair.md); }
  for (let y = 40; y <= 45; y++) { const hw = y < 43 ? 2 : y < 45 ? 1 : 0.5; for (let x = Math.ceil(AX - hw); x <= Math.floor(AX + hw); x++) L.p(x, y, x < AX ? grey : hair.md, 1, T_HAIRF); }
  hairFront(L, { pal: hair, locks: [[21, 33, 1.3], [24, 28, 1.6], [27, 24, 1.8], [36, 24, 1.8], [39, 28, 1.6], [42, 33, 1.3]], base: 19, sideLen: 30 });
  for (let y = 0; y < 40; y++) for (let x = 0; x < S; x++) if (L.T(x, y) === T_HAIRF && (x * 5 + y * 3) % 11 === 0) L.p(x, y, hair.hi, 0.75);
  castShadow(L, sk, hair);
  topknot(L, hair);
  gear(L, AX, 8, 3.4, BR, 8, 1, T_ACC);
  L.line(23, 11, 40, 9, '#a8743a', 1, T_ACC);
  // 青铜机械单片镜 + 调焦旋钮
  L.ell(36.5, 30.5, 3.9, 3.7, (x, y, u, v) => {
    const r = u * u + v * v;
    if (r > 0.6) return u + v < -0.4 ? BR.hi : u + v > 0.5 ? BR.dk : BR.b;
    return null;
  }, 1, T_ACC);
  L.ell(36.5, 30.5, 2.6, 2.4, '#7ff0ff', 0.24, T_ACC);
  L.p(35, 29, '#ffffff', 1, T_ACC);
  L.p(41, 30, BR.hi, 1, T_ACC); L.p(41, 31, BR.dk, 1, T_ACC);
  for (let i = 0; i < 12; i++) L.p(40 + i * 0.25 + Math.sin(i * 0.5), 34 + i, i % 2 ? GOLD.b : GOLD.dk, 1, T_ACC);
  sparkle(F, 34, 28, '#c8fcff');
}

function drawHuo(L, F) {
  const hair = ramp('#8a8a92', '#1a1a24', '#ffffff'), sk = SKIN.tan;
  const f = { top: 17, chin: 43, w: 12, jaw: 6, jp: 3.2, eye: 29 };
  const RED = ramp('#c42a2a', '#2a0408', '#ffb090'), SUIT = ramp('#2a2a32', '#05050a', '#a0a0b8'), MT = ramp('#4a4e58', '#0a0c14', '#d0d8e8');
  hairBack(L, hair, (x, y) => y >= 12 && y <= 30 && ((x - AX) / 13.5) ** 2 + ((y - 24) / 12.5) ** 2 <= 1.15);
  drawNeck(L, f, sk);
  drawBody(L, { style: 'mandarin', robe: SUIT, trim: RED, inner: ramp('#1a1a20') });
  pauldrons(L, RED, { dx: 19, top: 51, rx: 9.5, ry: 5 });
  // 赤红战术外骨骼护颈
  for (let y = 43; y <= 49; y++) {
    const hw = 9 + (y - 43) * 0.55;
    for (let x = Math.ceil(AX - hw); x <= Math.floor(AX + hw); x++) {
      let c = y === 43 ? RED.hi : x > AX + hw - 2 ? RED.dk : (x > AX + 3 ? RED.md : RED.b);
      if (y >= 47 && (x + y) % 6 < 2) c = '#1a1a20';
      if (y === 45 && [26, 28, 35, 37].includes(x)) c = '#ffb040';
      L.p(x, y, c, 1, T_CLOTH);
    }
  }
  for (const x of [26, 28, 35, 37]) glow(F, x, 45, 2, '#ff9a30', 0.35);
  drawEars(L, f, sk);
  drawFace(L, f, sk);
  neckShade(L, sk);
  for (let y = 36; y <= 43; y++) for (let x = 20; x < 44; x++) {
    if (L.T(x, y) === T_SKIN && (x + y) % 2 === 0 && (Math.abs(x - AX) > 3 || y >= 41)) L.p(x, y, '#5a5058', 0.3);
  }
  drawBrows(L, BROW.angry, hair.md);
  drawEyes(L, EYE.sharp, 29, eyePal('#d8a040', '#1a1010', sk.b));
  // 赛博义眼（观者左）
  for (let y = 27; y <= 33; y++) for (let x = 22; x <= 29; x++) {
    const edge = y === 27 || y === 33 || x === 22 || x === 29;
    L.p(x, y, edge ? (x + y < 52 ? MT.lt : MT.dk) : '#14161e', 1, T_ACC);
  }
  L.ell(25.5, 30, 1.7, 1.5, '#ff2a2a', 1, T_ACC); L.p(25, 29, '#ffd0c0', 1, T_ACC); L.line(23, 32, 28, 32, '#ff6a6a', 0.6, T_ACC);
  L.line(21, 31, 20, 33, MT.b, 1, T_ACC);
  L.line(38, 33, 41, 37, mix(sk.dk, '#a83a3a', 0.55)); L.p(39, 33, sk.hi, 0.7);
  nose(L, sk, 'm'); mouth(L, 'stern', sk, 39);
  // 发光雪茄（斜伸出颊侧，火头炽亮 + 袅袅青烟）
  L.line(34, 39, 43, 42, '#6a3818', 1, T_ACC); L.line(34, 40, 42, 43, '#381a0a', 1, T_ACC);
  L.p(37, 40, GOLD.hi, 1, T_ACC); L.p(37, 41, GOLD.b, 1, T_ACC);
  L.p(43, 42, '#ff4810', 1, T_ACC); L.p(43, 43, '#b82808', 1, T_ACC); L.p(44, 42, '#ffe08a', 1, T_ACC); L.p(44, 43, '#ff6a18', 1, T_ACC);
  glow(F, 44, 42.5, 3.8, '#ff7a20', 0.52);
  for (let i = 0; i < 14; i++) {
    const sx = 45 + Math.sin(i * 0.65) * 1.8 + i * 0.35, sy = 40 - i * 1.25;
    F.p(sx, sy, '#dcd6d0', 0.52 - i * 0.032);
    if (i > 2 && i < 11) F.p(sx + 1, sy, '#a89e98', 0.32 - i * 0.02);
  }
  hairFront(L, { pal: hair, locks: [], base: 18, sideLen: 25, rx: 13.5, ry: 12.5 });
  castShadow(L, sk, hair);
  sparkle(F, 13, 47, '#ffd08a');
}

function drawMinggu(L, F) {
  const hair = ramp('#2a1a36', '#05020a', '#a888d8');
  const sk = { hi: '#e2e8da', b: '#c6cebe', md: '#99a292', dk: '#5e6658', blush: '#7a5a8a' };
  const f = { top: 17, chin: 42, w: 10, jaw: 9, jp: 1.5, eye: 29 };
  const SH = ramp('#3a2448', '#06020c', '#c8a0e8'), BONE = ramp('#e8e0c8', '#4a3a2a', '#ffffff');
  const inHood = (x, y) => ((x - AX) / 17.5) ** 2 + ((y - 25) / 17) ** 2 <= 1 || (y >= 25 && y <= 52 && Math.abs(x - AX) <= 17.5 + (y - 25) * 0.18 - ((x * 7 + y) % 5 === 0 && y > 46 ? 1 : 0));
  L.fill((x, y) => inHood(x, y) ? ((x * 5 + (y >> 2)) % 7 === 0 ? SH.xd : (x > AX ? SH.dk : SH.md)) : null, T_CLOTH);
  hairBack(L, hair, longHair(12, 0.12, 58));
  drawNeck(L, f, sk);
  drawBody(L, { style: 'cross', robe: SH, trim: ramp('#7a2a3a', '#12020a', '#ff8a8a'), inner: ramp('#1a0c14') });
  // 白骨念珠
  for (let x = 16; x <= 47; x += 3) {
    const y = 50 + 6 * (1 - ((x - AX) / 16) ** 2);
    if (Math.abs(x - AX) < 3) continue;
    L.ell(x, y, 1.2, 1.2, (xx, yy, u, v) => (u + v < 0 ? BONE.lt : BONE.md), 1, T_ACC);
  }
  const skull = ['.BBB.', 'BkBkB', 'BBBBB', '.BkB.'];
  skull.forEach((row, r) => [...row].forEach((ch, c) => { if (ch !== '.') L.p(29 + c, 55 + r, ch === 'k' ? '#1a0a14' : (c < 2 ? BONE.lt : BONE.b), 1, T_ACC); }));
  drawFace(L, f, sk);
  neckShade(L, sk);
  for (let y = 27; y <= 34; y++) for (let x = 22; x <= 29; x++) L.s(x, y, '#4a2a5a', 0.3);
  L.s(25, 36, sk.md); L.s(25, 37, sk.md); L.s(24, 37, sk.md, 0.6);
  drawBrows(L, BROW.angry, hair.b);
  drawEyes(L, EYE.slit, 29, eyePal('#4aff9a', '#0a0410', sk.b));
  nose(L, sk, 'm'); mouth(L, 'smirk', sk);
  L.p(31, 39, '#f4f0e0'); L.p(33, 39, '#f4f0e0');
  hairFront(L, { pal: hair, rx: 13, locks: [[22, 34, 1.1], [25, 30, 1.4], [28.5, 24, 2], [35, 24, 2], [38, 30, 1.4], [41, 34, 1.1]], base: 19, sideLen: 40 });
  castShadow(L, sk, hair);
  strand(L, hair, 21, 22, 34, -1, 2, 0.8); strand(L, hair, 42, 22, 34, 1, 2, 0.8);
  strand(L, hair, 23, 26, 26, -1, 1, 0.5); strand(L, hair, 40, 26, 24, 1, 1, 0.5);
  // 兜帽前檐
  L.fill((x, y) => {
    if (y > 44) return null;
    const o = ((x - AX) / 17.5) ** 2 + ((y - 25) / 17) ** 2, i = ((x - AX) / 14) ** 2 + ((y - 27) / 15.5) ** 2;
    if (o > 1 || i <= 1) return null;
    const ex = x - AX;
    return y < 14 ? SH.lt : ex > 8 ? SH.dk : ex < -8 ? SH.b : SH.md;
  }, T_CLOTH);
  // 白骨冠（高耸獠骨尖角 + 冥火骷髅）
  for (let x = 18; x <= 45; x++) {
    const y = Math.round(12 + ((x - AX) / 14) ** 2 * 2);
    L.p(x, y, x % 2 ? BONE.lt : BONE.b, 1, T_ACC); L.p(x, y + 1, BONE.dk, 1, T_ACC);
  }
  for (const [bx, h] of [[19, 6], [24, 9], [39, 9], [44, 6]]) {
    for (let i = 0; i < h; i++) {
      const lean = bx < AX ? -i * 0.14 : i * 0.14;
      L.p(bx + lean, 11 - i, i > h - 3 ? BONE.hi : BONE.lt, 1, T_ACC);
      if (i < h - 2) L.p(bx + lean + 1, 11 - i, BONE.md, 1, T_ACC);
    }
  }
  ['.BBBB.', 'BBBBBB', 'BgBBgB', 'BBBBBB', '.BkkB.'].forEach((row, r) => [...row].forEach((ch, c) => {
    if (ch === '.') return;
    L.p(29 + c, 3 + r, ch === 'g' ? '#5effa8' : ch === 'k' ? '#24101c' : (c < 3 ? BONE.hi : BONE.b), 1, T_ACC);
  }));
  // 破损斗篷边角 + 幽魂飘雾
  for (const [tx, ty] of [[14, 52], [17, 56], [46, 55], [49, 51]]) { L.p(tx, ty, SH.xd, 1, T_CLOTH); L.p(tx, ty + 1, SH.dk, 0.8, T_CLOTH); }
  glow(F, 26.5, 31, 4.2, '#5effa8', 0.4); glow(F, 36.5, 31, 4.2, '#5effa8', 0.4);
  glow(F, 26.5, 31, 7.5, '#b068ff', 0.18); glow(F, 36.5, 31, 7.5, '#b068ff', 0.18);
  glow(F, 30, 5, 2.2, '#5effa8', 0.45); glow(F, 33, 5, 2.2, '#5effa8', 0.45);
  sparkle(F, 9, 44, '#5effa8'); sparkle(F, 55, 40, '#b068ff');
}

function drawTaiyi(L, F) {
  const G = ramp('#e8b840', '#3a1a06', '#fff6c8'), CY = '#5ff8ff', JD = '#5affc8';
  const mask = { hi: G.hi, b: G.b, md: G.md, dk: G.dk, blush: G.b };
  const f = { top: 17, chin: 42, w: 11, jaw: 8, jp: 1.9, eye: 29 };
  const ROBE = ramp('#16203a', '#02040c', '#8ab8ff'), MT = ramp('#2a3448', '#04060e', '#b8d0f0');
  L.ell(AX, 24, 13.6, 13.2, (x, y, u, v) => (u > 0.4 ? MT.dk : u < -0.5 ? MT.lt : MT.b), 1, T_HAIRB);
  for (let y = 24; y <= 38; y++) { L.p(19, y, MT.lt, 1, T_ACC); L.p(18, y, MT.b, 1, T_ACC); L.p(44, y, MT.md, 1, T_ACC); L.p(45, y, MT.dk, 1, T_ACC); }
  L.line(18, 26, 18, 36, CY, 0.8, T_ACC); L.line(45, 26, 45, 36, CY, 0.8, T_ACC);
  drawNeck(L, f, { hi: MT.hi, b: MT.b, md: MT.md, dk: MT.dk });
  drawBody(L, { style: 'cross', robe: ROBE, trim: G, inner: ramp('#0a1420'), pattern: true });
  pauldrons(L, G, { dx: 18, top: 49, rx: 8, ry: 4.5 });
  for (const s of [1, -1]) {
    const X = x => (s > 0 ? x : 63 - x);
    L.line(X(12), 56, X(17), 58, CY, 0.75, T_ACC); L.line(X(17), 58, X(17), 63, CY, 0.75, T_ACC); L.p(X(12), 56, '#ffffff', 1, T_ACC);
  }
  L.ell(AX, 58, 2.8, 2.8, G.md, 1, T_ACC); L.ell(AX, 58, 1.8, 1.8, CY, 1, T_ACC); L.p(31, 57, '#ffffff', 1, T_ACC);
  glow(F, AX, 58, 5, CY, 0.35);
  drawFace(L, f, mask);
  neckShade(L, { hi: MT.hi, b: MT.b, md: MT.md, dk: MT.dk });
  // 帝尊金面棱角切削阴影 + 翡翠天目
  for (let y = 34; y <= 41; y++) { L.s(22, y, G.dk, 0.7); L.s(23, y, G.md, 0.55); }
  L.line(23, 27, 29, 28, G.dk); L.line(40, 27, 34, 28, G.dk);
  for (let x = 24; x <= 29; x++) { L.s(x, 28, G.xd); L.s(x, 30, CY); L.s(x, 26, G.md); }
  for (let x = 25; x <= 28; x++) L.s(x, 31, '#28b8dc');
  L.s(23, 29, CY); L.s(26, 30, '#ffffff'); L.s(27, 30, '#ffffff');
  for (let y = 31; y <= 35; y++) L.p(31, y, G.hi); for (let y = 33; y <= 35; y++) L.p(32, y, G.md);
  L.p(31, 36, G.dk); L.p(32, 36, G.dk);
  L.line(29, 39, 34, 39, G.xd); L.p(31, 40, G.md); L.p(32, 40, G.md);
  for (const s of [1, -1]) {
    const X = x => (s > 0 ? x : 63 - x);
    L.line(X(25), 33, X(25), 36, CY, 0.85); L.line(X(25), 36, X(27), 38, CY, 0.85); L.p(X(27), 38, '#ffffff');
  }
  for (const [x, y, c] of [[31, 21, JD], [32, 21, JD], [30, 22, JD], [31, 22, '#ffffff'], [32, 22, '#ffffff'], [33, 22, JD], [31, 23, JD], [32, 23, JD]]) L.p(x, y, c, 1, T_ACC);
  // 冕冠 + 两侧分垂珠旒（保留额心通透威严）
  for (let y = 12; y <= 18; y++) {
    const hw = 12 - (18 - y) * 0.2;
    for (let x = Math.ceil(AX - hw); x <= Math.floor(AX + hw); x++) {
      let c = x > AX + hw - 2 ? G.md : x < AX - hw + 1.5 ? G.hi : G.b;
      if (y === 15 && (x % 5) !== 0) c = CY;
      if (y === 18) c = G.dk;
      L.p(x, y, c, 1, T_ACC);
    }
  }
  L.ell(AX, 15, 1.8, 1.6, JD, 1, T_ACC); L.p(31, 14, '#ffffff', 1, T_ACC);
  for (let x = 14; x <= 49; x++) {
    const lift = (x < 17 || x > 46) ? 1 : 0;
    L.p(x, 9 - lift, G.hi, 1, T_ACC); L.p(x, 10 - lift, MT.b, 1, T_ACC); L.p(x, 11 - lift, G.md, 1, T_ACC);
  }
  for (const [x, len] of [[15, 17], [18, 14], [21, 9], [42, 9], [45, 14], [48, 17]]) {
    for (let i = 0; i < len; i++) L.p(x, 12 + i, i % 2 ? CY : G.hi, 0.9, T_ACC);
  }
  glow(F, 26.5, 30, 4.2, CY, 0.42); glow(F, 36.5, 30, 4.2, CY, 0.42); glow(F, AX, 22, 3.2, JD, 0.48); glow(F, AX, 15, 3, JD, 0.32);
  sparkle(F, 10, 20, CY); sparkle(F, 53, 24, JD);
}

// ───────────────────────── 立绘定义 ─────────────────────────
function lightning(L, x0, rnd, col) {
  let x = x0, y = 0;
  while (y < 36) {
    const nx = x + (rnd() - 0.5) * 7, ny = y + 3 + rnd() * 4;
    L.line(x + 1, y, nx + 1, ny, col, 0.35); L.line(x, y, nx, ny, '#ffffff', 0.95);
    x = nx; y = ny;
  }
}
const PORTRAITS = {
  player: {
    draw: drawPlayer, rim: '#a8c8ff', rimA: 0.35,
    bg: { sky: ['#0d1230', '#1f3060', '#41598a'], halo: ['#ffd88a', 0.35, 26], far: '#2a3a68', near: '#121a34', mist: '#8aa0d0', clouds: ['#5a6ea8', '#a8bcf0'], particles: 'stars', pc: '#ffe08a', count: 22 },
  },
  su_qingqiu: {
    draw: drawSu, rim: '#ffffff', rimA: 0.3,
    bg: { sky: ['#d4ece2', '#9ccab8', '#5a9686'], halo: ['#ffffff', 0.35, 24], far: '#78aa9c', near: '#3a6a60', mist: '#e8f6f0', clouds: ['#eef8f4', '#ffffff'], particles: 'leaves', pc: '#2f6e52', count: 12 },
  },
  taixu_fairy: {
    draw: drawFairy, rim: '#f0d8ff', rimA: 0.4,
    bg: { sky: ['#120a2e', '#2e1a5c', '#5e3c90'], halo: ['#e0c0ff', 0.4, 28], orb: { x: 51, y: 12, r: 7, c: '#f4eeff' }, far: '#3a2a6a', near: '#1e1440', mist: '#a888d8', clouds: ['#6a4ea8', '#c8b0f0'], particles: 'stars', pc: '#e0c8ff', count: 30 },
  },
  lin_shuang: {
    draw: drawLinShuang, rim: '#7ff4ff', rimA: 0.35,
    bg: {
      sky: ['#0e1c24', '#16343e', '#1f4c56'], halo: ['#4fe8ff', 0.22, 26], particles: 'sparks', pc: '#5ff4ff', count: 16,
      pre: (L) => {
        const c = '#1f5a64';
        for (let y = 2; y < 24; y++) for (let x = 42; x < 63; x++) {
          const dx = x - 52, dy = y - 12, r = Math.hypot(dx, dy), th = Math.atan2(dy, dx);
          const R = 6.5 + (Math.cos(th * 8) > 0.2 ? 1.6 : 0);
          if (r <= R && r > 2.4) L.p(x, y, r > R - 1 ? '#2f7a86' : c, 0.9);
        }
        for (const [x0, y0, x1, y1] of [[2, 40, 12, 40], [12, 40, 12, 52], [4, 8, 4, 20], [4, 20, 14, 20], [50, 34, 62, 34], [56, 34, 56, 46]]) {
          L.line(x0, y0, x1, y1, '#3fd8f0', 0.45); L.p(x1, y1, '#9ffcff', 0.9);
        }
        for (let y = 26; y <= 32; y++) for (let x = 50; x <= 61; x++) if (y === 26 || y === 32 || x === 50 || x === 61) L.p(x, y, '#5ff4ff', 0.55); else if (y % 2 === 0 && x < 50 + (y * 3) % 10) L.p(x, y, '#5ff4ff', 0.3);
      },
    },
  },
  shen_wanshan: {
    draw: drawShen, rim: '#ffe0a0', rimA: 0.35,
    bg: {
      sky: ['#3a1a0e', '#7a3a16', '#c47c2c'], halo: ['#ffd27a', 0.4, 28], particles: 'coins', count: 14, clouds: ['#a85a24', '#e8a050'],
      post: (L) => {
        for (const [lx, ly] of [[6, 6], [57, 4]]) {
          L.line(lx, 0, lx, ly - 4, '#2a1408'); L.rect(lx - 2, ly - 4, 5, 1, GOLD.md);
          L.ell(lx, ly, 3.2, 3.8, (x, y, u, v) => (u < -0.3 ? '#ff6a4a' : u > 0.4 ? '#a8141c' : '#e02a2a'));
          L.rect(lx - 2, ly + 4, 5, 1, GOLD.md); L.line(lx, ly + 5, lx, ly + 8, '#ffcc4a');
          glow(L, lx, ly, 7, '#ffb04a', 0.25);
        }
      },
    },
  },
  chen_mobai: {
    draw: drawChen, rim: '#ffffff', rimA: 0.25,
    bg: {
      sky: ['#f3eee2', '#ddd6c4', '#b4c0b0'], far: '#8a9a94', near: '#4a5a58', mist: '#f4f0e6', particles: 'leaves', pc: '#4a6a50', count: 10,
      pre: (L) => {
        for (const bx of [3, 59]) {
          for (let y = 0; y < S; y++) { L.p(bx, y, y % 9 === 0 ? '#3a5a40' : '#5a7a5a', 0.7); L.p(bx + 1, y, y % 9 === 0 ? '#3a5a40' : '#6a8a6a', 0.5); }
          for (let i = 0; i < 5; i++) { const y = 6 + i * 12, dir = bx < 32 ? 1 : -1; L.line(bx, y, bx + dir * 5, y - 2, '#4a6a4a', 0.65); L.line(bx, y + 1, bx + dir * 4, y + 3, '#5a7a5a', 0.55); }
        }
      },
    },
  },
  gu_changfeng: {
    draw: drawGu, rim: '#ffb080', rimA: 0.35,
    bg: {
      sky: ['#2a0c12', '#7a2418', '#d8642a'], orb: { x: 32, y: 34, r: 15, c: '#ffb060', a: 0.45 }, far: '#4a1a1a', near: '#200a0c', mist: '#c8603a', particles: 'embers', pc: '#ff7a2a', count: 18,
      post: (L) => {
        L.line(57, 4, 57, 44, '#1a0a08'); L.line(58, 4, 58, 44, '#3a1a10');
        for (let y = 5; y < 15; y++) for (let x = 59; x < 64; x++) if (!(x > 61 && (y + x) % 3 === 0)) L.p(x, y, y < 7 ? '#d83a30' : '#a8202a', 0.9);
      },
    },
  },
  elder: {
    draw: drawElder, rim: '#fff8e0', rimA: 0.3,
    bg: {
      sky: ['#efe6c8', '#b8d0c2', '#5f8f8c'], halo: ['#fff6d8', 0.4, 26], orb: { x: 51, y: 13, r: 5, c: '#e8503a' }, far: '#7aa098', near: '#3a5a5a', mist: '#f0f0e0', clouds: ['#f6f6ee', '#ffffff'], particles: 'petals', pc: '#f6f6ee', count: 6,
      post: (L) => {
        for (const [cx, cy, s] of [[11, 9, 1], [20, 15, 0.7]]) {
          const pts = s > 0.8 ? [[-4, -2], [-3, -1], [-2, 0], [-1, 0], [0, 1], [1, 0], [2, 0], [3, -1], [4, -2]] : [[-3, -1], [-2, 0], [-1, 0], [0, 1], [1, 0], [2, 0], [3, -1]];
          pts.forEach(([dx, dy], i) => L.p(cx + dx, cy + dy, i === 0 || i === pts.length - 1 ? '#1a1a22' : '#ffffff'));
          L.p(cx, cy + 2, '#ffffff'); L.p(cx + 1, cy + 2, '#e03030');
        }
      },
    },
  },
  boss_lord: {
    draw: drawBoss, rim: '#ff6a4a', rimA: 0.4,
    bg: {
      sky: ['#08040a', '#2e0a14', '#6a1418'], halo: ['#ff3a1a', 0.3, 30], far: '#2a0a10', near: '#120408', particles: 'embers', pc: '#ff4a2a', count: 22,
      pre: (L, rnd) => {
        for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
          const r = Math.hypot(x - AX, y - 26);
          if (r > 24 && r < 26.5) L.p(x, y, r < 25 ? '#ffb07a' : '#ff4a2a', 0.75);
        }
        lightning(L, 7, rnd, '#c8a8ff'); lightning(L, 56, rnd, '#c8a8ff');
      },
    },
  },
};

// ───────────────────────── 第四境 · 山河有忆（《南关一夜》守关老将 & 太古山灵使者） ─────────────────────────
function drawPassVeteran(L, F) {
  const hair = ramp('#6c727e', '#141822', '#e4eaf4'), sk = SKIN.tan;
  const f = { top: 17, chin: 43, w: 11, jaw: 6, jp: 3.1, eye: 29 };
  const IRON = ramp('#3e4652', '#0a0d14', '#c2d0e4'), BZ = ramp('#b4863c', '#341a08', '#ffe8a8'), CLOAK = ramp('#6b2422', '#1a0608', '#e88a68');
  // 背后战损披风 + 渡云关提灯支架
  for (let y = 41; y < S; y++) {
    const hw = 20 + (y - 41) * 0.58;
    for (let x = Math.ceil(AX - hw); x <= Math.floor(AX + hw); x++) {
      L.p(x, y, (x * 5 + (y >> 2)) % 7 === 0 ? CLOAK.dk : (x > AX ? CLOAK.md : CLOAK.b), 1, T_CLOTH);
    }
  }
  hairBack(L, hair, longHair(13, 0.04, 42));
  drawNeck(L, f, sk);
  drawBody(L, { style: 'cross', robe: ramp('#2a3038', '#07090e', '#9aa8bc'), trim: BZ, inner: ramp('#d2c8b4') });
  // 鳞甲胸甲 + 战袍赤带
  scalePlate(L, IRON, 50, y => 10 + (y - 50) * 0.3, true);
  for (let i = 0; i <= 26; i++) {
    const x = 18 + i, y = 49 + Math.round(i * 0.55);
    L.p(x, y, CLOAK.lt, 1, T_ACC); L.p(x, y + 1, CLOAK.b, 1, T_ACC); L.p(x, y + 2, CLOAK.dk, 1, T_ACC);
  }
  for (let y = 45; y <= 48; y++) for (let x = 25; x <= 38; x++) L.p(x, y, y === 45 ? BZ.hi : x > 35 ? IRON.dk : IRON.b, 1, T_CLOTH);
  pauldrons(L, IRON, { dx: 19, top: 49, rx: 10, ry: 5.5, edge: BZ, rivet: '#ffe08a' });
  drawEars(L, f, sk);
  drawFace(L, f, sk);
  neckShade(L, sk);
  // 岁月风霜额纹与眼尾纹
  L.line(27, 21, 36, 21, sk.md, 0.65); L.line(29, 23, 34, 23, sk.md, 0.45);
  L.s(22, 31, sk.md, 0.65);
  // 纵贯右眉颊旧战疤
  L.line(37, 24, 39, 27, mix(sk.dk, '#8f302c', 0.5));
  L.line(38, 33, 40, 37, mix(sk.dk, '#8f302c', 0.55));
  L.p(39, 33, sk.hi, 0.6);
  drawBrows(L, BROW.angry, hair.md);
  drawEyes(L, EYE.sharp, 29, eyePal('#c48a34', '#120c0e', sk.b));
  nose(L, sk, 'm');
  mouth(L, 'stern', sk, 39);
  // 铁灰短须胡茬（精准留出 y=39 嘴部空间，说话动画清晰自然）
  const must = { 37: [28, 35], 38: [26, 29] };
  for (const [yy, [a, b]] of Object.entries(must)) for (let x = a; x <= b; x++) {
    L.p(x, +yy, x < 31 ? hair.lt : hair.b, 1, T_HAIRF);
    if (+yy === 38) L.p(63 - x, +yy, hair.md, 1, T_HAIRF);
  }
  for (let y = 41; y <= 45; y++) {
    const hw = y <= 42 ? 6 : y === 43 ? 4.5 : y === 44 ? 3 : 1.5;
    for (let x = Math.ceil(AX - hw); x <= Math.floor(AX + hw); x++) {
      L.p(x, y, (x + y) % 3 === 0 ? hair.hi : x > AX + 2 ? hair.dk : hair.b, 1, T_HAIRF);
    }
  }
  hairFront(L, { pal: hair, locks: [[21, 32, 1.3], [24, 27, 1.6], [27, 23, 1.8], [36, 23, 1.8], [39, 27, 1.6], [42, 32, 1.3]], base: 18, sideLen: 29 });
  for (let y = 0; y < 38; y++) for (let x = 0; x < S; x++) if (L.T(x, y) === T_HAIRF && (x * 7 + y * 5) % 13 === 0) L.p(x, y, hair.hi, 0.8);
  castShadow(L, sk, hair);
  // 玄铁镇关兜鍪额冠 + 战损赤缨
  topknot(L, hair, 10, 4.6, 3.3);
  for (let x = 25; x <= 38; x++) { L.p(x, 10, x < 31 ? IRON.hi : IRON.b, 1, T_ACC); L.p(x, 11, IRON.md, 1, T_ACC); }
  for (let x = 19; x <= 44; x++) {
    const y = Math.round(18 + ((x - AX) / 14) ** 2 * 2.2);
    L.p(x, y, x < 30 ? IRON.lt : IRON.b, 1, T_ACC);
    L.p(x, y + 1, x % 4 === 0 ? BZ.b : IRON.md, 1, T_ACC);
    L.p(x, y + 2, IRON.dk, 1, T_ACC);
  }
  L.rect(30, 17, 4, 4, BZ.b, 1, T_ACC); L.p(30, 17, BZ.hi, 1, T_ACC); L.p(31, 18, '#ffb84a', 1, T_ACC); L.p(32, 18, '#d06a1e', 1, T_ACC);
  // 飘扬赤红兜鍪缨羽
  for (let i = 0; i < 12; i++) {
    L.p(32 + i * 0.9, 6 - Math.sin(i * 0.45) * 1.5 + i * 0.3, i % 2 ? CLOAK.lt : CLOAK.b, 1, T_ACC);
    L.p(33 + i * 0.75, 7 + i * 0.35, CLOAK.dk, 0.9, T_ACC);
  }
  // 左侧城头烽火提灯暖辉 + 雨丝反光
  glow(F, 8, 30, 9, '#ff9838', 0.28);
  sparkle(F, 8, 28, '#ffe49e');
  for (let i = 0; i < 8; i++) {
    const rx = 5 + i * 8, ry = (i * 9) % 44;
    F.line(rx, ry, rx - 2, ry + 5, '#b8d8f8', 0.24);
  }
}

function drawMountainEnvoy(L, F) {
  const hair = ramp('#4ecab4', '#0b2c3c', '#e6fffb'), sk = SKIN.fair;
  const ROBE = ramp('#dcf4ee', '#1d4a58', '#ffffff'), JADE2 = ramp('#28a894', '#06262e', '#d6fff4');
  // 飘浮水灵披帛（半透明碧泉流带）
  for (let x = 0; x < S; x++) {
    const y = 46 - 9 * Math.sin(Math.PI * x / 63) + Math.sin(x * 0.32) * 1.3;
    L.p(x, y, '#c8fff6', 0.92, T_ACC);
    L.p(x, y + 1, '#6ef2de', 0.88, T_ACC);
    L.p(x, y + 2, '#28a49c', 0.8, T_ACC);
  }
  hairBack(L, hair, longHair(14.2, 0.16, 63));
  drawNeck(L, F_STD, sk);
  drawBody(L, { style: 'cross', robe: ROBE, trim: JADE2, inner: ramp('#f6fffc', '#588a90', '#ffffff'), pattern: true });
  // 肩头山海波纹金绣
  for (const [dx, dy] of [[0, 1], [1, 0], [2, 0], [3, 1], [4, 0], [5, 0]]) L.s(11 + dx, 54 + dy, GOLD.b, 0.85, T_ACC);
  L.ell(AX, 55, 2.2, 2.2, '#4ef8e4', 1, T_ACC); L.p(31, 54, '#ffffff', 1, T_ACC);
  drawEars(L, F_STD, sk);
  drawFace(L, F_STD, sk);
  neckShade(L, sk);
  // 颊侧细腻浅青水鳞印（呼应负泉巨螈·洄岫之灵脉）
  L.s(22, 35, '#6ee8d8', 0.65); L.s(23, 36, '#38c8bc', 0.55); L.s(22, 37, '#9ffaf0', 0.5);
  drawBrows(L, BROW.fem, mix(hair.dk, sk.md, 0.25));
  drawEyes(L, EYE.fem, 29, eyePal('#28d8c4', '#0f202c', sk.b));
  L.s(28, 32, '#fff4b8'); // 灵眸星金副高光
  blush(L, sk, 29, 0.28); nose(L, sk, 'f'); mouth(L, 'soft', sk);
  hairFront(L, { pal: hair, locks: [[21, 35, 1.2], [23.8, 30, 1.6], [26.8, 26, 1.9], [29.6, 22.5, 2.3], [33.4, 22.5, 2.3], [36.2, 26, 1.9], [39.2, 30, 1.6], [42, 35, 1.2]], base: 18, sideLen: 43 });
  castShadow(L, sk, hair);
  strand(L, hair, 20, 22, 37, -1, 3, 1.9);
  strand(L, hair, 43, 22, 37, 1, 3, 1.9);
  // 额心暗泉菱晶灵印
  for (const [x, y, c] of [[31, 20, '#d8fffb'], [32, 20, '#88f8ee'], [30, 21, '#58e8dc'], [31, 21, '#ffffff'], [32, 21, '#88f8ee'], [33, 21, '#28b8b0'], [31, 22, '#28c8bc'], [32, 22, '#189898'], [31, 23, '#58e8dc']]) {
    L.p(x, y, c, 1, T_ACC);
  }
  // 碧玉珊瑚灵角冠（左右分叉太古灵角 + 悬浮灵水珠）
  const ANTLER = ramp('#7cf6e4', '#0c4850', '#ffffff');
  for (const side of [-1, 1]) {
    const bx = AX + side * 9;
    for (let i = 0; i <= 11; i++) {
      const x = bx + side * (i * 0.65 + Math.sin(i * 0.4) * 0.8), y = 14 - i;
      L.p(x, y, i > 8 ? ANTLER.hi : side < 0 ? ANTLER.lt : ANTLER.b, 1, T_ACC);
      L.p(x + side, y, ANTLER.md, 0.9, T_ACC);
    }
    // 侧分叉
    for (let j = 0; j < 5; j++) {
      L.p(bx + side * (3 + j * 0.4), 9 - j, ANTLER.hi, 1, T_ACC);
      L.p(bx + side * (7 + j * 0.7), 6 - j * 0.6, ANTLER.lt, 1, T_ACC);
    }
  }
  // 眉心金环灵冠
  for (let x = 25; x <= 38; x++) L.p(x, 12, x < 31 ? GOLD.hi : GOLD.b, 1, T_ACC);
  L.ell(AX, 10.5, 2, 2, '#6ef8ea', 1, T_ACC); L.p(31, 10, '#ffffff', 1, T_ACC);
  glow(F, AX, 21, 3.2, '#5ff8ea', 0.42);
  glow(F, AX, 10.5, 4, '#6ef8ea', 0.35);
  sparkle(F, 13, 8, '#a8fff6', true); sparkle(F, 50, 9, '#a8fff6'); sparkle(F, 9, 34, '#6ef8ea'); sparkle(F, 54, 38, '#fff4b8');
}

Object.assign(PORTRAITS, {
  dugu_lingxiao: {
    draw: drawDugu, rim: '#d0ecff', rimA: 0.4,
    bg: {
      sky: ['#0b1730', '#1d3a68', '#6496c4'], halo: ['#bfe4ff', 0.3, 26], far: '#3a5a88', near: '#182848', mist: '#d0e6ff', clouds: ['#5a7ab0', '#c0d8f8'], particles: 'snow', count: 26,
      post: (L) => { for (const c of [-30, -6, 20]) for (let i = 0; i < 12; i++) L.p(i * 1.4 + (c + 30) * 0.9, c + 34 - i * 0.9 + 14, '#c8ecff', 0.35); },
    },
  },
  mo_hengtian: {
    draw: drawMo, rim: '#ffe0a0', rimA: 0.3,
    bg: {
      sky: ['#0c1828', '#163050', '#24486e'], halo: ['#8ac8ff', 0.2, 26], particles: 'sparks', pc: '#ffd08a', count: 12,
      pre: (L) => {
        for (let i = 0; i < S; i += 8) { L.line(i, 0, i, 63, '#5a8ac0', 0.18); L.line(0, i, 63, i, '#5a8ac0', 0.18); }
        L.ell(11, 14, 7, 7, (x, y, u, v) => (u * u + v * v > 0.8 ? '#a8d0ff' : null), 0.45);
        L.line(2, 14, 20, 14, '#a8d0ff', 0.4); L.line(11, 5, 11, 23, '#a8d0ff', 0.4);
        const BRB = ramp('#a8782e', '#2a1206', '#ffe0a0');
        gear(L, 53, 12, 8, BRB, 10, 0.9); gear(L, 59, 26, 4.5, BRB, 7, 0.85, 0, 0.3); gear(L, 6, 44, 6, BRB, 9, 0.8);
      },
    },
  },
  huo_tieshan: {
    draw: drawHuo, rim: '#ffb070', rimA: 0.35,
    bg: {
      sky: ['#140804', '#4a1a0a', '#b84a18'], halo: ['#ff8a3a', 0.3, 28], near: '#1a0a06', nearY: 54, particles: 'embers', pc: '#ff8a2a', count: 26,
      pre: (L) => {
        for (const [x0, w, top] of [[3, 6, 16], [54, 7, 8], [47, 4, 22]]) {
          L.rect(x0, top, w, 64 - top, '#1e0e08'); L.rect(x0 - 1, top, w + 2, 2, '#3a1a0e'); L.rect(x0, top + 6, w, 1, '#ff6a20', 0.5);
          for (let i = 0; i < 6; i++) L.ell(x0 + w / 2 + i * 1.5, top - 3 - i * 3, 2.5 + i * 0.4, 2, '#5a4a48', 0.35 - i * 0.04);
        }
        for (let y = 56; y < S; y++) for (let x = 0; x < S; x++) if (bayer(x, y) < (y - 55) / 10) L.p(x, y, '#ff7a2a', 0.35);
      },
    },
  },
  minggu_laozu: {
    draw: drawMinggu, rim: '#b07aff', rimA: 0.35,
    bg: {
      sky: ['#08030c', '#22081a', '#3a0a16'], orb: { x: 31.5, y: 22, r: 19, c: '#b81a24', a: 0.9 }, far: '#1a0610', near: '#0a0206', mist: '#5a2a4a', particles: 'ghost', count: 10,
      post: (L) => {
        for (const [x, y, r] of [[22, 12, 2], [43, 16, 3], [26, 34, 2.5], [40, 32, 1.5]]) L.ell(x, y, r, r, '#8a1018', 0.5);
        for (const [x, h] of [[6, 7], [12, 5], [52, 6], [58, 8]]) { L.rect(x, 56 - h, 2, h + 8, '#140408'); L.rect(x - 1, 58 - h, 4, 1, '#140408'); }
      },
    },
  },
  taiyi_zero: {
    draw: drawTaiyi, rim: '#7ffcff', rimA: 0.35,
    bg: {
      sky: ['#020a14', '#06283a', '#0e4a5e'], particles: 'sparks', pc: '#5ff8ff', count: 18,
      pre: (L) => {
        for (let y = 0; y < S; y += 6) L.line(0, y, 63, y, '#5ff8ff', 0.07);
        for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
          const r = Math.hypot(x - AX, y - 22), th = Math.atan2(y - 22, x - AX);
          if (r > 20.6 && r < 22.4) L.p(x, y, '#5affc8', 0.85);
          else if (r > 18.5 && r <= 20.6 && Math.abs(((th / (Math.PI / 12)) % 1 + 1) % 1 - 0.5) > 0.42) L.p(x, y, '#5affc8', 0.7);
          else if (r > 16.4 && r < 17.2 && (x + y) % 2 === 0) L.p(x, y, '#5ff8ff', 0.45);
        }
        for (let k = 0; k < 6; k++) {
          const a = -0.12 - k * 0.24, len = 18 + k * 2.2;
          const x0 = AX + 12, y0 = 47, x1 = x0 + Math.cos(a) * len, y1 = y0 + Math.sin(a) * len;
          for (const m of [false, true]) {
            const X = x => (m ? 63 - x : x);
            L.line(X(x0), y0, X(x1), y1, '#5ff8ff', 0.7);
            L.line(X(x1), y1, X(x1 + 3), y1, '#5ff8ff', 0.55);
            L.p(X(x1 + 3), y1, '#ffffff'); L.p(X(x1), y1, '#ffe08a');
          }
        }
      },
    },
  },
  pass_veteran: {
    draw: drawPassVeteran, rim: '#ffbe78', rimA: 0.34,
    bg: {
      sky: ['#0b101d', '#1b263c', '#334058'], halo: ['#ff9438', 0.26, 26], far: '#1c2436', near: '#101420', mist: '#7c92b0', particles: 'embers', pc: '#ff9638', count: 14,
      pre: (L) => {
        // 远处渡云关石墙垛口剪影
        L.rect(0, 38, 16, 26, '#141a28'); L.rect(48, 36, 16, 28, '#141a28');
        for (let x = 0; x < 16; x += 4) L.rect(x, 35, 2, 3, '#1e283c');
        for (let x = 48; x < 64; x += 4) L.rect(x, 33, 2, 3, '#1e283c');
        // 左侧烽火提灯
        L.line(8, 0, 8, 25, '#261a12');
        L.rect(6, 25, 5, 1, '#b4863c');
        L.rect(6, 26, 5, 6, '#e86820'); L.rect(7, 27, 3, 4, '#ffe288'); L.p(8, 28, '#ffffff');
        L.rect(6, 32, 5, 1, '#7a4a18');
        glow(L, 8, 29, 10, '#ff8828', 0.35);
      },
      post: (L) => {
        for (let i = 0; i < 16; i++) {
          const x = (i * 9 + 3) % 64, y = (i * 11 + 2) % 42;
          L.line(x, y, x - 2, y + 6, '#a6c8ec', 0.22);
        }
      },
    },
  },
  mountain_envoy: {
    draw: drawMountainEnvoy, rim: '#98fff4', rimA: 0.4,
    bg: {
      sky: ['#071822', '#0f3846', '#1e666e'], halo: ['#6ef8ea', 0.34, 28], far: '#144450', near: '#0b2630', mist: '#8ef6ec', clouds: ['#2a747c', '#88ece2'], particles: 'stars', pc: '#8ef8ee', count: 22,
      pre: (L) => {
        // 幽蓝山腹灵瀑丝幕
        for (const [wx, w] of [[5, 5], [53, 6]]) {
          for (let y = 0; y < S; y++) for (let dx = 0; dx < w; dx++) {
            const shimmer = ((y + dx * 3) % 5 === 0) ? '#c8fff8' : '#32a8ac';
            L.p(wx + dx, y, shimmer, dx === 0 || dx === w - 1 ? 0.25 : 0.45);
          }
        }
      },
    },
  },
});

export const PORTRAIT_META = {
  player: { name: '林玄机', title: '太初宗主', seal: '宗主' },
  su_qingqiu: { name: '苏清秋', title: '首席剑修', seal: '清秋' },
  taixu_fairy: { name: '云渺', title: '太虚仙子', seal: '太虚' },
  lin_shuang: { name: '林霜', title: '旧世机甲匠师', seal: '天工' },
  shen_wanshan: { name: '沈万山', title: '青云商会大掌柜', seal: '万山' },
  chen_mobai: { name: '陈墨白', title: '丹道书生', seal: '墨白' },
  gu_changfeng: { name: '顾长风', title: '镇岳剑将', seal: '长风' },
  elder: { name: '天机老道', title: '天机阁主', seal: '天机' },
  boss_lord: { name: '诸天镇守帝君', title: '城主', seal: '帝君' },
  dugu_lingxiao: { name: '独孤凌霄', title: '玄天剑宗·剑尊', seal: '剑尊' },
  mo_hengtian: { name: '墨衡天', title: '墨家机关盟·钜子', seal: '钜子' },
  huo_tieshan: { name: '霍铁山', title: '赤炎能源财团·董事长', seal: '赤炎' },
  minggu_laozu: { name: '冥骨老祖', title: '白骨魔尸教·尸皇', seal: '尸皇' },
  taiyi_zero: { name: '太一零号', title: '赛博南天门·主脑天帝', seal: '太一' },
  pass_veteran: { name: '秦镇山', title: '渡云关守关老将', seal: '镇关' },
  mountain_envoy: { name: '洄岫灵使', title: '太古山灵使者', seal: '山灵' },
};
export const PORTRAIT_KEYS = Object.keys(PORTRAITS);

const FEMALE_NAMES = new Set(['苏清秋', '白芷柔', '叶轻眉', '唐小棠', '程灵素', '林霜', '柳如烟', '花映雪', '江月白', '云霓', '沈璃', '谢清欢',
  '江晚吟', '萧明月', '慕容雪', '洛云裳', '宋知微', '夏侯霜', '裴青衣', '云澈溪', '黎九歌', '南宫瑾', '云渺']);
const FEMALE_CHARS = '柔眉棠素霜烟雪霓璃欢裳婉媛娘姝妹仙姬瑶琳莹芷兰蕙薇月吟歌溪黛蓉萍琴秋瑶舒澜月';

export const PORTRAIT_DIRS = Object.freeze(['south', 'east', 'north', 'west']);

function normalizePortraitDir(dir) {
  return PORTRAIT_DIRS.includes(dir) ? dir : 'south';
}

export const APPEARANCE_SCHEMA = Object.freeze({
  lineages: Object.freeze([
    Object.freeze({ id: 'human',        name: '九州凡裔', tag: '五行道体，气脉均衡的正统九州修士' }),
    Object.freeze({ id: 'fox_yaoxiu',   name: '青丘狐裔', tag: '山海灵狐双耳与蓬松白尖狐尾，身法灵动' }),
    Object.freeze({ id: 'tiger_yaoxiu', name: '白虎战裔', tag: '庚金战魄，虎耳额间王纹与猛虎长尾' }),
    Object.freeze({ id: 'dragon_born',  name: '苍龙灵裔', tag: '沧溟龙脉，额生玉珊瑚龙角与细鳞龙尾' }),
    Object.freeze({ id: 'lingyu',       name: '太虚羽裔', tag: '感气仙翎，耳畔青鸾灵羽与太虚流云披帛' }),
    Object.freeze({ id: 'xuanjia',      name: '玄面游侠', tag: '暗金兽面，玄铁饕餮半面甲与沧桑玄氅' }),
    Object.freeze({ id: 'juxiong',      name: '昆仑巨灵', tag: '古巫金身，昆仑古巫体修金纹与北境雪狼兽裘披肩' }),
    Object.freeze({ id: 'jiou',         name: '天工偃甲', tag: '墨家灵躯，白玉青瓷面庞与青铜齿轮八卦灵炉' }),
  ]),
  genders: Object.freeze([
    Object.freeze({ id: 'female', name: '女' }),
    Object.freeze({ id: 'male', name: '男' }),
  ]),
  hairStyles: Object.freeze([
    Object.freeze({ id: 'bun',           name: '道髻木簪' }),
    Object.freeze({ id: 'ponytail',      name: '高马尾玉簪' }),
    Object.freeze({ id: 'crown',         name: '金玉仙冠' }),
    Object.freeze({ id: 'long_loose',    name: '披肩长发' }),
    Object.freeze({ id: 'twin_buns',     name: '双环仙髻' }),
    Object.freeze({ id: 'bamboo_hat',    name: '烟雨斗笠' }),
    Object.freeze({ id: 'hood_cowl',     name: '星渊兜帽' }),
    Object.freeze({ id: 'goggles',       name: '天工护目镜' }),
    Object.freeze({ id: 'helm',          name: '玄铁战冠' }),
    Object.freeze({ id: 'feather_crest', name: '翎羽星冠' }),
    Object.freeze({ id: 'braid_band',    name: '游侠束额辫' }),
    Object.freeze({ id: 'shaved',        name: '净发素顶' }),
  ]),
  hairColors: Object.freeze([
    Object.freeze({ id: 'ink',         name: '玄墨', hex: '#232838', shade: '#070810', hi: '#a4b8dc', spriteHex: '#1f2937' }),
    Object.freeze({ id: 'chestnut',    name: '檀褐', hex: '#54382c', shade: '#160b07', hi: '#d6b094', spriteHex: '#4a3228' }),
    Object.freeze({ id: 'silver',      name: '霜银', hex: '#dce2f0', shade: '#4c5478', hi: '#ffffff', spriteHex: '#e2e8f0' }),
    Object.freeze({ id: 'azure',       name: '沧蓝', hex: '#2d5488', shade: '#081226', hi: '#9fd4ff', spriteHex: '#2563eb' }),
    Object.freeze({ id: 'crimson',     name: '赤霞', hex: '#8c2832', shade: '#22060a', hi: '#ffb4b8', spriteHex: '#991b1b' }),
    Object.freeze({ id: 'gold',        name: '金砂', hex: '#b88934', shade: '#362008', hi: '#fff0b4', spriteHex: '#ca8a04' }),
    Object.freeze({ id: 'jade_green',  name: '翠竹', hex: '#246b56', shade: '#071e18', hi: '#9bf0d4', spriteHex: '#15803d' }),
    Object.freeze({ id: 'star_violet', name: '星紫', hex: '#5b3c88', shade: '#160a2a', hi: '#e2c8ff', spriteHex: '#7e22ce' }),
  ]),
  skinTones: Object.freeze([
    Object.freeze({ id: 'fair',        name: '凝脂', swatch: '#fbdccb', spriteSkin: '#fde6d2', spriteShade: '#ecc2a0' }),
    Object.freeze({ id: 'warm',        name: '暖玉', swatch: '#f3cfb4', spriteSkin: '#f3cfa8', spriteShade: '#d4ab81' }),
    Object.freeze({ id: 'rosy',        name: '桃花', swatch: '#f9d7c3', spriteSkin: '#fbe0d0', spriteShade: '#dfa896' }),
    Object.freeze({ id: 'tan',         name: '麦铜', swatch: '#e2b08b', spriteSkin: '#e2b08b', spriteShade: '#c38b69' }),
    Object.freeze({ id: 'pale',        name: '冷月', swatch: '#e9d0c8', spriteSkin: '#f1e4de', spriteShade: '#c8aeb0' }),
    Object.freeze({ id: 'celadon',     name: '青岚', swatch: '#b9dfd8', spriteSkin: '#bfe3dc', spriteShade: '#84b5ad' }),
    Object.freeze({ id: 'terracotta',  name: '赤砂', swatch: '#d98a76', spriteSkin: '#dc8e7a', spriteShade: '#ab6150' }),
    Object.freeze({ id: 'bronze_mech', name: '白玉瓷', swatch: '#efe9dc', spriteSkin: '#efe9dc', spriteShade: '#cdc6b8' }),
  ]),
  eyeStyles: Object.freeze([
    Object.freeze({ id: 'gentle', name: '温润' }),
    Object.freeze({ id: 'sharp',  name: '剑眸' }),
    Object.freeze({ id: 'kind',   name: '恬淡' }),
    Object.freeze({ id: 'smile',  name: '笑眼' }),
  ]),
  eyeColors: Object.freeze([
    Object.freeze({ id: 'obsidian', name: '墨瞳', hex: '#343c52', glint: '#e2e8f0' }),
    Object.freeze({ id: 'jade',     name: '碧翠', hex: '#2f9e82', glint: '#a7f3d0' }),
    Object.freeze({ id: 'amber',    name: '琥珀', hex: '#d4943a', glint: '#fef08a' }),
    Object.freeze({ id: 'azure',    name: '苍蓝', hex: '#3f82dd', glint: '#bae6fd' }),
    Object.freeze({ id: 'violet',   name: '紫微', hex: '#8b5cf6', glint: '#f5d0fe' }),
    Object.freeze({ id: 'crimson',  name: '朱瞳', hex: '#d94854', glint: '#fecdd3' }),
  ]),
  robeColors: Object.freeze([
    Object.freeze({
      id: 'qingyun', name: '青云碧', swatch: '#1d7a74',
      robe: '#267d72', shade: '#092626', hi: '#a8f4e4', trim: '#dfeee8', trimShade: '#365854',
      bgSky: ['#102624', '#1d4640', '#38766c'], rim: '#a8f8e8',
      sprRobe: '#19665c', sprMid: '#289688', sprDark: '#11463f', sprTrim: '#e2e8f0', sprSleeve: '#227c70',
    }),
    Object.freeze({
      id: 'taichu', name: '太初玄蓝', swatch: '#1e4270',
      robe: '#253d5c', shade: '#070c1c', hi: '#9fd4ff', trim: '#dcaa45', trimShade: '#4a1e08',
      bgSky: ['#0d132c', '#1c2d56', '#365282'], rim: '#a8c8ff',
      sprRobe: '#152e4f', sprMid: '#21487a', sprDark: '#0e1f36', sprTrim: '#e9c46a', sprSleeve: '#1c3d66',
    }),
    Object.freeze({
      id: 'moonwhite', name: '月白霓裳', swatch: '#dce6f0',
      robe: '#e6edf5', shade: '#3c5068', hi: '#ffffff', trim: '#4ea892', trimShade: '#0b2c2a',
      bgSky: ['#1a2634', '#334e62', '#5c8496'], rim: '#ffffff',
      sprRobe: '#cbd5e1', sprMid: '#f1f5f9', sprDark: '#94a3b8', sprTrim: '#3eb89a', sprSleeve: '#e2e8f0',
    }),
    Object.freeze({
      id: 'crimson', name: '赤阳朱衣', swatch: '#992226',
      robe: '#9e262b', shade: '#2c060a', hi: '#ffb298', trim: '#dcaa45', trimShade: '#4a1e08',
      bgSky: ['#260c10', '#581a18', '#983c28'], rim: '#ffb890',
      sprRobe: '#881b20', sprMid: '#b91c1c', sprDark: '#5c1014', sprTrim: '#e9c46a', sprSleeve: '#7f1d1d',
    }),
    Object.freeze({
      id: 'violet', name: '紫霄云袍', swatch: '#583288',
      robe: '#543284', shade: '#160a2c', hi: '#e2c6ff', trim: '#cbb8f4', trimShade: '#2c1a5c',
      bgSky: ['#120a28', '#2a1854', '#503486'], rim: '#ecd8ff',
      sprRobe: '#4c1d95', sprMid: '#6d28d9', sprDark: '#311068', sprTrim: '#e9d5ff', sprSleeve: '#5b21b6',
    }),
    Object.freeze({
      id: 'inkgold', name: '玄夜描金', swatch: '#282d3a',
      robe: '#292e3b', shade: '#080a12', hi: '#9aa6c0', trim: '#dcaa45', trimShade: '#4a1e08',
      bgSky: ['#0f1218', '#1e2430', '#384254'], rim: '#ffe0a0',
      sprRobe: '#1f2430', sprMid: '#333b4d', sprDark: '#12151d', sprTrim: '#d4a652', sprSleeve: '#282f3d',
    }),
    Object.freeze({
      id: 'sand_ranger', name: '荒原游侠', swatch: '#96734d',
      robe: '#8b6b4a', shade: '#2a1b0e', hi: '#e8cfa8', trim: '#4e3724', trimShade: '#170e07',
      bgSky: ['#23170d', '#4f351f', '#8c653e'], rim: '#f3d9a8',
      sprRobe: '#7c5e3e', sprMid: '#9a7752', sprDark: '#4a3520', sprTrim: '#d4a652', sprSleeve: '#6b4f33',
    }),
    Object.freeze({
      id: 'star_marshal', name: '星舰白金', swatch: '#dbe4ee',
      robe: '#dfe7f0', shade: '#374458', hi: '#ffffff', trim: '#dcaa45', trimShade: '#4a1e08',
      bgSky: ['#0d1424', '#1d2d4a', '#3c557a'], rim: '#fff1c4',
      sprRobe: '#cbd5e1', sprMid: '#eef3f8', sprDark: '#64748b', sprTrim: '#d4a652', sprSleeve: '#dce4ee',
    }),
  ]),
  accessories: Object.freeze([
    Object.freeze({ id: 'none',    name: '素面' }),
    Object.freeze({ id: 'lotus',   name: '朱砂莲印' }),
    Object.freeze({ id: 'blush',   name: '桃花绯颊' }),
    Object.freeze({ id: 'ribbon',  name: '流云披帛' }),
    Object.freeze({ id: 'scarf',   name: '玄色护巾' }),
    Object.freeze({ id: 'beard',   name: '仙风长须' }),
    Object.freeze({ id: 'monocle', name: '墨家铜镜' }),
    Object.freeze({ id: 'scar',    name: '剑痕战疤' }),
  ]),
});

const _APP_VALID = {
  lineage: new Set(APPEARANCE_SCHEMA.lineages.map(x => x.id)),
  gender: new Set(APPEARANCE_SCHEMA.genders.map(x => x.id)),
  hairStyle: new Set(APPEARANCE_SCHEMA.hairStyles.map(x => x.id)),
  hairColor: new Set(APPEARANCE_SCHEMA.hairColors.map(x => x.id)),
  skinTone: new Set(APPEARANCE_SCHEMA.skinTones.map(x => x.id)),
  eyeStyle: new Set(APPEARANCE_SCHEMA.eyeStyles.map(x => x.id)),
  eyeColor: new Set(APPEARANCE_SCHEMA.eyeColors.map(x => x.id)),
  robeColor: new Set(APPEARANCE_SCHEMA.robeColors.map(x => x.id)),
  accessory: new Set(APPEARANCE_SCHEMA.accessories.map(x => x.id)),
};

export function inferGenderFromName(name) {
  const s = String(name || '').trim();
  if (!s) return 'female';
  if (FEMALE_NAMES.has(s) || [...s.slice(1)].some(ch => FEMALE_CHARS.includes(ch))) return 'female';
  return 'male';
}

export function normalizeAppearance(raw, fallbackName = '') {
  const src = (raw && typeof raw === 'object') ? raw : {};
  const fallbackGender = inferGenderFromName(fallbackName);
  const lineage = _APP_VALID.lineage.has(src.lineage) ? src.lineage : 'human';
  const gender = _APP_VALID.gender.has(src.gender) ? src.gender : fallbackGender;
  const defHair = gender === 'female' ? 'ponytail' : 'bun';
  const defSkin = lineage === 'lingyu' ? 'celadon'
    : (lineage === 'jiou' ? 'bronze_mech'
      : (gender === 'female' ? 'fair' : 'warm'));
  return {
    lineage,
    gender,
    hairStyle: _APP_VALID.hairStyle.has(src.hairStyle) ? src.hairStyle : defHair,
    hairColor: _APP_VALID.hairColor.has(src.hairColor) ? src.hairColor : 'ink',
    skinTone: _APP_VALID.skinTone.has(src.skinTone) ? src.skinTone : defSkin,
    eyeStyle: _APP_VALID.eyeStyle.has(src.eyeStyle) ? src.eyeStyle : 'gentle',
    eyeColor: _APP_VALID.eyeColor.has(src.eyeColor) ? src.eyeColor : 'obsidian',
    robeColor: _APP_VALID.robeColor.has(src.robeColor) ? src.robeColor : 'qingyun',
    accessory: _APP_VALID.accessory.has(src.accessory) ? src.accessory : 'none',
  };
}

const _EXOTIC_LINEAGES = ['fox_yaoxiu', 'tiger_yaoxiu', 'dragon_born', 'lingyu', 'xuanjia', 'juxiong', 'jiou'];

export function rollRandomAppearance(seed = Date.now(), genderHint = null, lineageHint = null) {
  const rnd = mulberry((Number(seed) || 1) >>> 0);
  const pickId = arr => arr[Math.floor(rnd() * arr.length)].id;
  const pickOf = arr => arr[Math.floor(rnd() * arr.length)];
  const lineage = _APP_VALID.lineage.has(lineageHint)
    ? lineageHint
    : (rnd() < 0.55 ? 'human' : pickOf(_EXOTIC_LINEAGES));
  const gender = _APP_VALID.gender.has(genderHint)
    ? genderHint
    : (rnd() < 0.5 ? 'female' : 'male');

  let hairPool, colorPool, skinPool, robePool, eyeColorPool, accPool;
  if (lineage === 'fox_yaoxiu') {
    hairPool = gender === 'female'
      ? ['long_loose', 'ponytail', 'twin_buns', 'crown', 'feather_crest', 'braid_band']
      : ['long_loose', 'ponytail', 'bun', 'crown', 'braid_band', 'bamboo_hat'];
    colorPool = ['silver', 'crimson', 'gold', 'ink', 'chestnut', 'star_violet'];
    skinPool = ['fair', 'rosy', 'warm', 'pale'];
    robePool = ['crimson', 'moonwhite', 'violet', 'qingyun', 'star_marshal'];
    eyeColorPool = ['amber', 'crimson', 'violet', 'jade', 'azure'];
    accPool = ['none', 'blush', 'lotus', 'ribbon', 'scarf', 'none'];
  } else if (lineage === 'tiger_yaoxiu') {
    hairPool = ['ponytail', 'braid_band', 'helm', 'bun', 'long_loose', 'bamboo_hat', 'feather_crest'];
    colorPool = ['gold', 'silver', 'chestnut', 'ink', 'crimson'];
    skinPool = ['warm', 'tan', 'fair', 'terracotta'];
    robePool = ['crimson', 'sand_ranger', 'inkgold', 'taichu', 'qingyun'];
    eyeColorPool = ['amber', 'crimson', 'jade', 'obsidian'];
    accPool = ['none', 'scar', 'scarf', 'monocle', 'ribbon', 'none'];
  } else if (lineage === 'dragon_born') {
    hairPool = ['crown', 'long_loose', 'bun', 'ponytail', 'feather_crest', 'helm', 'hood_cowl'];
    colorPool = ['jade_green', 'azure', 'silver', 'ink', 'gold', 'star_violet'];
    skinPool = ['fair', 'pale', 'celadon', 'warm'];
    robePool = ['taichu', 'qingyun', 'star_marshal', 'violet', 'inkgold'];
    eyeColorPool = ['jade', 'amber', 'azure', 'crimson', 'violet'];
    accPool = ['none', 'lotus', 'ribbon', 'scar', 'scarf', 'none'];
  } else if (lineage === 'lingyu') {
    hairPool = ['long_loose', 'ponytail', 'crown', 'feather_crest', 'twin_buns', 'bun', 'hood_cowl'];
    colorPool = ['silver', 'azure', 'jade_green', 'ink', 'star_violet', 'gold'];
    skinPool = ['fair', 'pale', 'celadon', 'fair'];
    robePool = ['moonwhite', 'qingyun', 'violet', 'star_marshal', 'taichu'];
    eyeColorPool = ['jade', 'azure', 'violet', 'amber'];
    accPool = ['none', 'ribbon', 'lotus', 'blush', 'monocle', 'none'];
  } else if (lineage === 'xuanjia') {
    hairPool = ['ponytail', 'bun', 'bamboo_hat', 'hood_cowl', 'braid_band', 'crown', 'long_loose'];
    colorPool = ['ink', 'silver', 'chestnut', 'azure', 'crimson'];
    skinPool = ['warm', 'tan', 'fair', 'pale'];
    robePool = ['inkgold', 'sand_ranger', 'taichu', 'crimson', 'qingyun'];
    eyeColorPool = ['amber', 'azure', 'jade', 'crimson', 'obsidian'];
    accPool = ['none', 'scarf', 'monocle', 'none'];
  } else if (lineage === 'juxiong') {
    hairPool = ['braid_band', 'ponytail', 'bun', 'long_loose', 'bamboo_hat', 'crown', 'helm'];
    colorPool = ['ink', 'chestnut', 'silver', 'gold', 'crimson'];
    skinPool = ['warm', 'tan', 'fair', 'terracotta'];
    robePool = ['sand_ranger', 'inkgold', 'crimson', 'taichu', 'qingyun'];
    eyeColorPool = ['amber', 'obsidian', 'jade', 'crimson'];
    accPool = ['none', 'scar', 'scarf', 'beard', 'none'];
  } else if (lineage === 'jiou') {
    hairPool = ['long_loose', 'ponytail', 'bun', 'crown', 'goggles', 'braid_band', 'bamboo_hat'];
    colorPool = ['silver', 'ink', 'azure', 'jade_green', 'gold'];
    skinPool = ['bronze_mech', 'pale', 'bronze_mech'];
    robePool = ['star_marshal', 'moonwhite', 'taichu', 'qingyun', 'inkgold'];
    eyeColorPool = ['jade', 'azure', 'amber', 'violet', 'crimson'];
    accPool = ['none', 'monocle', 'ribbon', 'scarf', 'none'];
  } else {
    hairPool = gender === 'female'
      ? ['ponytail', 'long_loose', 'twin_buns', 'bun', 'crown', 'feather_crest', 'braid_band', 'bamboo_hat', 'hood_cowl', 'goggles']
      : ['bun', 'crown', 'helm', 'long_loose', 'braid_band', 'bamboo_hat', 'hood_cowl', 'goggles', 'ponytail', 'shaved'];
    colorPool = rnd() < 0.42 ? ['ink'] : APPEARANCE_SCHEMA.hairColors.map(x => x.id);
    skinPool = ['fair', 'warm', 'rosy', 'tan', 'pale'];
    robePool = APPEARANCE_SCHEMA.robeColors.map(x => x.id);
    eyeColorPool = APPEARANCE_SCHEMA.eyeColors.map(x => x.id);
    accPool = gender === 'female'
      ? ['none', 'none', 'blush', 'lotus', 'ribbon', 'scarf', 'monocle', 'scar']
      : ['none', 'none', 'scarf', 'beard', 'scar', 'monocle', 'ribbon', 'lotus'];
  }

  return normalizeAppearance({
    lineage,
    gender,
    hairStyle: pickOf(hairPool),
    hairColor: pickOf(colorPool),
    skinTone: pickOf(skinPool),
    eyeStyle: pickId(APPEARANCE_SCHEMA.eyeStyles),
    eyeColor: pickOf(eyeColorPool),
    robeColor: pickOf(robePool),
    accessory: pickOf(accPool),
  });
}

export function encodeAppearancePortraitKey(app) {
  const a = normalizeAppearance(app);
  return `app:v2:${a.lineage}|${a.gender}|${a.hairStyle}|${a.hairColor}|${a.skinTone}|${a.eyeStyle}|${a.eyeColor}|${a.robeColor}|${a.accessory}`;
}

export function decodeAppearancePortraitKey(key) {
  if (typeof key !== 'string' || !key.startsWith('app:')) return null;
  if (key.startsWith('app:v2:')) {
    const parts = key.slice(7).split('|');
    if (parts.length < 9) return null;
    return normalizeAppearance({
      lineage: parts[0],
      gender: parts[1],
      hairStyle: parts[2],
      hairColor: parts[3],
      skinTone: parts[4],
      eyeStyle: parts[5],
      eyeColor: parts[6],
      robeColor: parts[7],
      accessory: parts[8],
    });
  }
  const parts = key.slice(4).split('|');
  if (parts.length < 8) return null;
  return normalizeAppearance({
    lineage: 'human',
    gender: parts[0],
    hairStyle: parts[1],
    hairColor: parts[2],
    skinTone: parts[3],
    eyeStyle: parts[4],
    eyeColor: parts[5],
    robeColor: parts[6],
    accessory: parts[7],
  });
}

function getAppearanceLookup(list, id) {
  return list.find(x => x.id === id) || list[0];
}

// ───────────────────────── 8大灵裔 × 12发冠 × 8配饰 · 真四向 64×64 程序化立绘 ─────────────────────────
function buildCustomPortraitPalettes(rawApp) {
  const app = normalizeAppearance(rawApp);
  const isFem = app.gender === 'female';
  const hcDef = getAppearanceLookup(APPEARANCE_SCHEMA.hairColors, app.hairColor);
  const ecDef = getAppearanceLookup(APPEARANCE_SCHEMA.eyeColors, app.eyeColor);
  const rcDef = getAppearanceLookup(APPEARANCE_SCHEMA.robeColors, app.robeColor);
  const hair = ramp(hcDef.hex, hcDef.shade, hcDef.hi);
  const sk = SKIN[app.skinTone] || SKIN.fair;
  const robe = ramp(rcDef.robe, rcDef.shade, rcDef.hi);
  const trim = ramp(rcDef.trim, rcDef.trimShade, '#ffffff');
  const inner = ramp('#f2f4f8', '#526078', '#ffffff');
  const iron = ramp('#4a5468', '#0a0e18', '#d6e2f6');
  const maskIron = ramp('#2b3342', '#0a0d16', '#9cb2cc');
  const cape = ramp(mix(rcDef.robe, '#1b202d', 0.55), '#080910', mix(rcDef.trim, '#c8d4e8', 0.35));
  const bamboo = ramp('#c89c54', '#38200a', '#fff0be');
  const bronze = ramp('#c08a3a', '#3a1a08', '#fff0c0');
  const tigerFur = app.hairColor === 'ink'
    ? ramp('#d89c4a', '#3b1e08', '#fff0c4')
    : hair;
  const snowFur = ramp('#edeae1', '#4d5361', '#ffffff');
  const horn = app.hairColor === 'crimson'
    ? ramp('#dc604a', '#3c0c12', '#ffe0b4')
    : ((app.hairColor === 'azure' || app.hairColor === 'star_violet')
      ? ramp('#64d4f0', '#0a2e50', '#f0ffff')
      : ramp('#5fd8a6', '#0c3e36', '#f2fff6'));
  const feather = ramp(mix('#62e0ce', ecDef.hex, 0.18), '#114456', '#f4fffd');
  const porcelain = { hi: '#ffffff', b: '#efe9dc', md: '#d2ccc0', dk: '#9a948a', blush: '#aadcd4' };
  const jiouIris = ecDef.id === 'obsidian' ? '#2cc8bc' : mix(ecDef.hex, '#52f0e0', 0.25);
  const plume = ramp(mix(rcDef.trim, ecDef.hex, 0.45), rcDef.trimShade, ecDef.glint);
  return {
    app, isFem, hcDef, ecDef, rcDef, hair, sk, robe, trim, inner,
    iron, maskIron, cape, bamboo, bronze, tigerFur, snowFur, horn, feather, porcelain, jiouIris, plume,
  };
}

// ── 通用配件工具：狐尾/虎尾/龙尾/青鸾耳羽/玄铁半面甲/雪狼裘/八卦灵炉/斗笠/柔弧兜帽/墨家铜镜 ──
function samplePolyline(pts, step = 1.2) {
  const out = [];
  if (!pts || pts.length === 0) return out;
  out.push(pts[0]);
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
    const dist = Math.hypot(x1 - x0, y1 - y0);
    const n = Math.max(1, Math.ceil(dist / step));
    for (let j = 1; j <= n; j++) {
      const t = j / n;
      out.push([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t]);
    }
  }
  return out;
}

function drawTailCurve(L, pts, r0, r1, colFn) {
  const dense = samplePolyline(pts, 1.1);
  for (let i = 0; i < dense.length; i++) {
    const k = dense.length > 1 ? i / (dense.length - 1) : 0;
    const [cx, cy] = dense[i];
    const r = r0 + (r1 - r0) * k;
    L.ell(cx, cy, r, r * 0.92, (x, y, u, v) => colFn(x, y, u, v, k, i, dense.length), 1, T_ACC);
  }
}

function drawFoxTail(L, P, pts, r0, r1) {
  const { hair } = P;
  const tip = mix(hair.hi, '#fff8ec', 0.72);
  const tipMd = mix(hair.lt, '#f6e4cc', 0.55);
  drawTailCurve(L, pts, r0, r1, (x, y, u, v, k) => {
    if (k > 0.74) return (u + v < 0.18) ? tip : tipMd;
    if (u + v < -0.45) return hair.hi;
    if (u + v < 0.12) return hair.lt;
    if (u + v > 0.55) return hair.dk;
    return hair.b;
  });
}

function drawTigerTail(L, P, pts, r0, r1) {
  const fur = P.tigerFur;
  const stripe = darken(fur.xd, 0.45);
  drawTailCurve(L, pts, r0, r1, (x, y, u, v, k, i) => {
    const band = Math.floor(k * 9) % 2 === 1 && k > 0.08 && k < 0.92;
    if (band) return u + v < -0.2 ? mix(stripe, fur.md, 0.35) : stripe;
    if (u + v < -0.35) return fur.lt;
    if (u + v > 0.45) return fur.dk;
    return fur.b;
  });
}

function drawDragonTail(L, P, pts, r0, r1) {
  const { horn } = P;
  drawTailCurve(L, pts, r0, r1, (x, y, u, v, k, i) => {
    if (v < -0.58 && (i % 4 < 2)) return GOLD.hi;
    if ((x + y) % 4 === 0 && k > 0.1) return horn.md;
    if (u + v < -0.3) return horn.lt;
    if (u + v > 0.45) return horn.dk;
    return horn.b;
  });
}

function drawCustomFeatherPlume(L, x0, y0, x1, y1, arch, wMax, pal, tipCol) {
  const steps = Math.max(12, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * 1.4));
  const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy) || 1;
  let nx = -dy / len, ny = dx / len;
  if (ny > 0) { nx = -nx; ny = -ny; }
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const cx = x0 + dx * t + nx * Math.sin(t * Math.PI) * arch;
    const cy = y0 + dy * t + ny * Math.sin(t * Math.PI) * arch;
    const halfW = wMax * Math.sin(Math.pow(t, 0.72) * Math.PI * 0.92) + (1 - t) * 0.45;
    for (let s = -halfW; s <= halfW; s += 0.6) {
      let c = pal.b;
      if (t > 0.78) c = tipCol;
      else if (s > halfW * 0.35) c = pal.hi;
      else if (s > -halfW * 0.15) c = t < 0.25 ? GOLD.hi : pal.lt;
      else if (s < -halfW * 0.45) c = pal.dk;
      else c = pal.md;
      L.p(cx + nx * s, cy + ny * s, c, 1, T_ACC);
    }
    if (t > 0.08 && t < 0.76) L.p(cx, cy, t < 0.26 ? GOLD.hi : '#e8fffb', 0.85, T_ACC);
  }
}

function drawCustomLingyuPlumes(L, F, P, dir) {
  const { feather } = P;
  const tipCol = '#f6fffd';
  if (dir === 'east') {
    drawCustomFeatherPlume(L, 27, 27, 12, 16, 2.0, 1.85, feather, tipCol);
    drawCustomFeatherPlume(L, 26, 29, 10, 23, 1.4, 1.6, feather, tipCol);
    drawCustomFeatherPlume(L, 25, 31, 14, 29, 0.9, 1.25, feather, tipCol);
    L.ell(27.5, 29, 1.7, 2.2, (x, y, u, v) => (u + v < -0.3 ? GOLD.hi : u > 0.35 ? GOLD.dk : GOLD.b), 1, T_ACC);
    L.p(28, 29, '#98fff4', 1, T_ACC);
    sparkle(F, 12, 16, '#9ffcf0');
    return;
  }
  for (const side of [-1, 1]) {
    const bx = AX + side * 12.2;
    drawCustomFeatherPlume(L, bx, 27, bx + side * 10.2, 15.5, 1.8, 1.8, feather, tipCol);
    drawCustomFeatherPlume(L, bx, 29, bx + side * 11.2, 22.5, 1.3, 1.55, feather, tipCol);
    drawCustomFeatherPlume(L, bx, 31, bx + side * 8.2, 29, 0.8, 1.2, feather, tipCol);
    L.ell(bx, 28.5, 1.5, 2.0, (x, y, u, v) => (u + v < -0.3 ? GOLD.hi : u > 0.35 ? GOLD.dk : GOLD.b), 1, T_ACC);
    L.p(bx - side * 0.4, 28.5, '#98fff4', 1, T_ACC);
  }
  sparkle(F, 10, 15, '#9ffcf0');
  sparkle(F, 53, 15, '#9ffcf0');
}

function drawCustomXuanjiaHalfMask(L, P, dir, f = F_STD) {
  const { maskIron } = P;
  if (dir === 'east') {
    for (let y = 32; y <= 42; y++) {
      const xL = y <= 35 ? 29 + Math.floor((y - 32) * 0.5) : 31 + Math.floor((y - 35) * 0.8);
      const xR = y === 32 ? 42 : (y === 33 ? 43 : (y === 34 ? 44 : (y <= 38 ? 42 : 41 - Math.floor((y - 38) * 0.6))));
      for (let x = xL; x <= xR; x++) {
        const topY = x >= 41 ? 32 : (x >= 34 ? 33.8 : 32.5);
        if (y < topY) continue;
        let c = y < topY + 1.15 ? (x > 36 ? GOLD.hi : GOLD.b) : (x >= xR - 1 ? maskIron.hi : (x <= xL + 1 || y >= 41 ? maskIron.xd : (x < 34 ? maskIron.dk : maskIron.b)));
        L.p(x, y, c, 1, T_ACC);
      }
    }
    for (const [x, y, c] of [[34, 36, GOLD.b], [35, 37, GOLD.hi], [37, 37, GOLD.b], [38, 36, GOLD.hi], [35, 39, GOLD.md], [37, 40, GOLD.b]]) L.p(x, y, c, 0.95, T_ACC);
    L.line(23, 33, 29, 33, maskIron.dk, 0.95, T_ACC);
    L.p(28, 33, GOLD.b, 1, T_ACC);
    return;
  }
  for (let y = 31; y <= f.chin + 1; y++) {
    const hw = y <= f.chin ? Math.min(f.w, faceW(y, f) + 1) : Math.max(3, faceW(f.chin, f) - 1);
    for (let x = 32 - hw; x <= 31 + hw; x++) {
      const ex = x - AX, ax = Math.abs(ex);
      const topY = ax <= 2.0 ? 31 + ax * 0.8 : (ax <= 8.5 ? 33.8 - Math.max(0, ax - 7.0) * 0.9 : 32.0);
      if (y < topY) continue;
      let c;
      if (y < topY + 1.15) c = ex < 2 ? GOLD.hi : GOLD.b;
      else if (ax <= 1.2) c = ex < 0 ? maskIron.hi : maskIron.dk;
      else if (ex < -hw + 2.2) c = maskIron.lt;
      else if (ex > hw - 2.2 || y >= f.chin) c = maskIron.xd;
      else if (ex > 3) c = maskIron.dk;
      else if (ex < -3) c = maskIron.b;
      else c = maskIron.md;
      L.p(x, y, c, 1, T_ACC);
    }
  }
  for (const [x, y, c] of [[25, 36, GOLD.hi], [26, 37, GOLD.b], [27, 37, GOLD.hi], [28, 36, GOLD.b], [26, 39, GOLD.b], [27, 40, GOLD.md], [28, 40, GOLD.hi], [30, 41, GOLD.b]]) L.s(x, y, c, 0.95, T_ACC);
  for (let x = 29; x <= 34; x++) L.p(x, 38, '#0b0e16', 1, T_ACC);
  L.p(31, 32, GOLD.hi, 1, T_ACC); L.p(32, 32, GOLD.b, 1, T_ACC);
  L.s(20, 32, maskIron.dk, 0.95, T_ACC); L.s(21, 32, GOLD.md, 0.9, T_ACC);
}

function drawCustomKunlunMantle(L, P, dir) {
  const { snowFur, bronze } = P;
  if (dir === 'east') {
    for (let x = 13; x <= 42; x++) {
      const tuft = Math.round(Math.sin(x * 0.95) * 1.6 + ((x * 5) % 3) * 0.7);
      const yTop = 43 + (x > 36 ? Math.floor((x - 36) * 0.5) : 0);
      const yBot = 51 + tuft - (x < 17 ? (17 - x) : 0);
      for (let y = yTop; y <= yBot; y++) L.p(x, y, y <= yTop + 1 ? snowFur.hi : (y >= yBot - 1 || x < 18 ? snowFur.md : snowFur.b), 1, T_ACC);
    }
    for (let y = 58; y <= 62; y++) for (let x = 18; x <= 47; x++) L.p(x, y, y === 58 ? GOLD.hi : (y === 62 ? bronze.dk : bronze.b), 1, T_ACC);
    L.rect(36, 59, 5, 3, JADE.b, 1, T_ACC); L.p(37, 59, JADE.hi, 1, T_ACC);
    return;
  }
  if (dir === 'north') {
    for (let x = 6; x <= 57; x++) {
      const ex = x - AX, ax = Math.abs(ex), tuft = Math.round(Math.sin(x * 0.85) * 1.8 + ((x * 7) % 3) * 0.7);
      const yTop = 43 + Math.max(0, Math.floor((ax - 14) * 0.35)), yBot = 53 + tuft - Math.max(0, Math.floor((ax - 20) * 0.6));
      for (let y = yTop; y <= yBot; y++) L.p(x, y, y <= yTop + 1 ? snowFur.hi : (y >= yBot - 1 || ex > 10 ? snowFur.md : snowFur.b), 1, T_ACC);
    }
    return;
  }
  for (let y = 58; y <= 62; y++) {
    const hw = bodyHW(y - 46, 3) - 1;
    for (let x = Math.ceil(AX - hw); x <= Math.floor(AX + hw); x++) L.p(x, y, y === 58 ? GOLD.hi : (y === 62 ? bronze.dk : bronze.b), 1, T_ACC);
  }
  L.rect(28, 58, 8, 5, GOLD.b, 1, T_ACC); L.rect(29, 59, 6, 3, JADE.b, 1, T_ACC); L.p(30, 59, JADE.hi, 1, T_ACC);
  for (let x = 6; x <= 57; x++) {
    const ex = x - AX, ax = Math.abs(ex);
    if (ax < 6.5) continue;
    const tuft = Math.round(Math.sin(x * 0.9) * 1.8 + ((x * 5) % 3) * 0.7);
    const yTop = 43 + Math.max(0, Math.floor((ax - 16) * 0.35)), yBot = 52 + tuft - Math.max(0, Math.floor((ax - 20) * 0.55));
    for (let y = yTop; y <= yBot; y++) L.p(x, y, y <= yTop + 1 ? snowFur.hi : (y >= yBot - 1 || ex > 14 ? snowFur.md : snowFur.b), 1, T_ACC);
  }
  L.s(24, 48, GOLD.hi, 1, T_ACC); L.s(25, 48, bronze.b, 1, T_ACC);
}

function drawBraidSegment(L, hair, cx, y0, len, w = 3) {
  for (let i = 0; i < len; i++) {
    const y = y0 + i;
    const phase = Math.floor(i / 3) % 2;
    const pinch = (i % 3 === 2) ? 1 : 0;
    const hw = Math.max(1, (w - pinch) / 2);
    for (let x = Math.round(cx - hw); x <= Math.round(cx + hw); x++) {
      let c = hair.b;
      if (x < cx - hw + 0.8) c = phase ? hair.lt : hair.b;
      else if (x > cx + hw - 0.8) c = phase ? hair.dk : hair.md;
      else if (i % 3 === 0) c = hair.hi;
      L.p(x, y, c, 1, T_HAIRF);
    }
    if (i === len - 3 || i === Math.floor(len * 0.55)) {
      for (let x = Math.round(cx - hw); x <= Math.round(cx + hw); x++) L.p(x, y, x < cx ? GOLD.hi : GOLD.md, 1, T_ACC);
    }
  }
}

function drawBambooHatCone(L, P, dir) {
  const { bamboo, trim } = P;
  const ax = dir === 'east' ? 31 : AX;
  const topY = 4, rimY = 18;
  // 斗笠后垂飘带
  if (dir === 'north') {
    for (let i = 0; i < 22; i++) {
      L.p(28 - Math.sin(i * 0.35) * 1.4, 20 + i, i % 3 ? trim.b : trim.lt, 0.95, T_ACC);
      L.p(35 + Math.sin(i * 0.35 + 1) * 1.4, 20 + i, i % 3 ? trim.md : trim.b, 0.95, T_ACC);
    }
  } else if (dir === 'east') {
    for (let i = 0; i < 20; i++) {
      L.p(14 - i * 0.35 + Math.sin(i * 0.45) * 1.2, 20 + i, i % 3 ? trim.b : trim.lt, 0.92, T_ACC);
      L.p(15 - i * 0.35 + Math.sin(i * 0.45) * 1.2, 21 + i, trim.md, 0.85, T_ACC);
    }
  }
  // 斗笠暗底沿（正面与侧面压出眉梢阴影）
  if (dir !== 'north') {
    const hwUnder = dir === 'east' ? 20 : 21;
    for (let x = Math.round(ax - hwUnder); x <= Math.round(ax + hwUnder); x++) {
      L.p(x, rimY + 1, bamboo.xd, 1, T_ACC);
      if (Math.abs(x - ax) < hwUnder - 4) L.p(x, rimY + 2, darken(bamboo.xd, 0.35), 0.72, T_ACC);
    }
  }
  // 笠身编织竹纹
  for (let y = topY; y <= rimY; y++) {
    const k = (y - topY) / (rimY - topY);
    const hw = Math.round(2.5 + Math.pow(k, 0.88) * 24.5);
    const curve = y >= rimY - 2 ? (y - (rimY - 2)) : 0;
    for (let x = Math.round(ax - hw); x <= Math.round(ax + hw); x++) {
      const ex = (x - ax) / Math.max(1, hw);
      let c = bamboo.b;
      if (ex < -0.45) c = bamboo.lt;
      else if (ex > 0.5) c = bamboo.dk;
      else if (ex > 0.15) c = bamboo.md;
      // 径向竹骨与同心编纹
      const rib = Math.abs(((ex * 6 + 6) % 1) - 0.5);
      if (rib < 0.09 && k > 0.18) c = ex > 0.1 ? bamboo.xd : bamboo.md;
      if ((y % 3 === 0) && ((x + y) % 2 === 0)) c = ex < 0 ? bamboo.hi : bamboo.b;
      if (y === rimY) c = ex < 0 ? bamboo.md : bamboo.xd;
      const py = y + (Math.abs(ex) > 0.72 ? curve : 0);
      L.p(x, py, c, 1, T_ACC);
    }
  }
  // 笠顶金箍帽结
  L.ell(ax, topY, 3.2, 1.8, (x, y, u, v) => (u + v < -0.2 ? GOLD.hi : u > 0.3 ? GOLD.dk : GOLD.b), 1, T_ACC);
}

function drawFeatherCrest(L, F, P, dir) {
  const { plume, ecDef } = P;
  if (dir === 'east') {
    for (let x = 22; x <= 40; x++) {
      const y = Math.round(17 + ((x - 31) / 10) ** 2 * 1.4);
      L.p(x, y, x > 33 ? GOLD.hi : GOLD.b, 1, T_ACC);
      L.p(x, y + 1, GOLD.dk, 1, T_ACC);
    }
    L.p(39, 17, ecDef.glint, 1, T_ACC);
    L.p(40, 17, '#ffffff', 1, T_ACC);
    const plumes = [
      [35, 14, 21, 3], [33, 14, 16, 6], [30, 14, 13, 10], [27, 15, 11, 14],
    ];
    for (const [x0, y0, x1, y1] of plumes) {
      for (let i = 0; i <= 14; i++) {
        const t = i / 14;
        const x = x0 + (x1 - x0) * t;
        const y = y0 + (y1 - y0) * t - Math.sin(t * Math.PI) * 2.5;
        L.p(x, y, t > 0.7 ? plume.hi : (t < 0.3 ? GOLD.b : plume.b), 1, T_ACC);
        L.p(x, y + 1, plume.md, 1, T_ACC);
      }
    }
    sparkle(F, 22, 4, ecDef.glint);
    return;
  }
  // 正面或背面 5 羽扇形星冠
  for (let x = 20; x <= 43; x++) {
    const y = Math.round(16 + ((x - AX) / 12) ** 2 * 2);
    L.p(x, y, x < AX ? GOLD.hi : GOLD.b, 1, T_ACC);
    L.p(x, y + 1, GOLD.dk, 1, T_ACC);
  }
  L.ell(AX, 15.5, 1.8, 1.6, ecDef.hex, 1, T_ACC);
  L.p(31, 15, '#ffffff', 1, T_ACC);
  const fanAngles = [-1.05, -0.52, 0, 0.52, 1.05];
  for (let fi = 0; fi < fanAngles.length; fi++) {
    const ang = fanAngles[fi];
    const len = fi === 2 ? 12 : (fi === 1 || fi === 3 ? 11 : 9.5);
    for (let i = 0; i <= len; i++) {
      const t = i / len;
      const x = AX + Math.sin(ang) * i * 1.15;
      const y = 14 - Math.cos(ang) * i;
      const c = t > 0.72 ? plume.hi : (t > 0.35 ? plume.lt : (fi === 2 ? GOLD.hi : plume.b));
      L.p(x, y, c, 1, T_ACC);
      L.p(x + (ang < 0 ? -1 : 1), y + 0.5, plume.md, 0.92, T_ACC);
    }
  }
  sparkle(F, AX, 2, ecDef.glint);
}

function drawMohistMonocleSouth(L, F, P) {
  // 墨家铜镜（承袭墨衡天圆形古铜单片镜 + 细金耳链，零科幻方框）
  const { bronze } = P;
  L.ell(36.5, 30.5, 3.8, 3.6, (x, y, u, v) => {
    const r = u * u + v * v;
    if (r > 0.58) return u + v < -0.4 ? bronze.hi : u + v > 0.5 ? bronze.dk : bronze.b;
    return null;
  }, 1, T_ACC);
  L.ell(36.5, 30.5, 2.6, 2.4, '#7ff0ff', 0.25, T_ACC);
  L.p(35, 29, '#ffffff', 1, T_ACC);
  L.p(36, 28, '#d8ffff', 0.65, T_ACC);
  L.p(41, 30, bronze.hi, 1, T_ACC);
  L.p(41, 31, bronze.dk, 1, T_ACC);
  for (let i = 0; i < 12; i++) L.p(40 + i * 0.24 + Math.sin(i * 0.5) * 0.8, 34 + i, i % 2 ? GOLD.hi : GOLD.b, 1, T_ACC);
  sparkle(F, 34, 28, '#c8fcff');
}

function drawMohistMonocleEast(L, F, P) {
  const { bronze } = P;
  L.ell(38.0, 30.3, 2.7, 3.4, (x, y, u, v) => {
    const r = u * u + v * v;
    if (r > 0.54) return u + v < -0.35 ? bronze.hi : u + v > 0.45 ? bronze.dk : bronze.b;
    return null;
  }, 1, T_ACC);
  L.ell(38.0, 30.3, 1.8, 2.3, '#7ff0ff', 0.26, T_ACC);
  L.p(39, 29, '#ffffff', 1, T_ACC);
  L.p(35, 30, bronze.hi, 1, T_ACC);
  for (let i = 0; i <= 8; i++) {
    const t = i / 8;
    L.p(35 - t * 7.5, 32 + Math.sin(t * Math.PI) * 3.8, i % 2 ? GOLD.hi : GOLD.b, 1, T_ACC);
  }
  for (let i = 0; i < 8; i++) L.p(28 + Math.sin(i * 0.4) * 0.6, 35 + i, i % 2 ? GOLD.b : GOLD.dk, 0.9, T_ACC);
  sparkle(F, 40, 28, '#c8fcff');
}

// ── 正面（south）绘制 ──
function drawCustomPortraitSouth(L, F, P) {
  const { app, isFem, ecDef, rcDef, hair, sk, robe, trim, inner, iron, cape, bronze, tigerFur, horn, porcelain, jiouIris } = P;
  const lin = app.lineage;
  const isXuanjia = lin === 'xuanjia';
  const isKunlun = lin === 'juxiong';
  const isJiou = lin === 'jiou';
  const isLingyu = lin === 'lingyu';
  const faceSk = isJiou ? porcelain : sk;
  const f = isKunlun
    ? { top: 16, chin: 43, w: 12, jaw: 6, jp: 3.1, eye: 29 }
    : (isFem ? F_STD : { top: 17, chin: 42, w: 11, jaw: 7, jp: 2.2, eye: 29 });

  // 1) 背后披帛 / 披风 / 灵尾 / 柔弧兜帽后片
  if (app.accessory === 'ribbon' || isLingyu) {
    const rHi = isLingyu ? '#e8fffb' : mix(rcDef.trim, '#ffffff', 0.45);
    const rMd = isLingyu ? '#7ef2e2' : mix(rcDef.trim, '#d8d0ff', 0.25);
    const rDk = isLingyu ? '#2fa8a4' : mix(rcDef.trim, rcDef.shade, 0.4);
    for (let x = 2; x < S - 2; x++) {
      const y = 46 - 9.5 * Math.sin(Math.PI * (x - 2) / 59) + Math.sin(x * 0.28) * 1.2;
      L.p(x, y, rHi, 0.92, T_ACC);
      L.p(x, y + 1, rMd, 0.88, T_ACC);
      L.p(x, y + 2, rDk, 0.78, T_ACC);
    }
  }
  if (isXuanjia) {
    for (let y = 42; y < S; y++) {
      const hw = 19 + (y - 42) * 0.65;
      for (let x = Math.ceil(AX - hw); x <= Math.floor(AX + hw); x++) {
        const pleat = Math.sin((x - AX) * 0.45);
        L.p(x, y, pleat < -0.5 ? cape.dk : (x > AX ? cape.md : cape.b), 1, T_CLOTH);
      }
    }
  }
  if (lin === 'fox_yaoxiu') {
    drawFoxTail(L, P, [[46, 61], [49, 57], [53, 52], [56, 46], [57, 40], [55, 35], [52, 33]], 5.8, 3.6);
  } else if (lin === 'tiger_yaoxiu') {
    drawTigerTail(L, P, [[46, 61], [50, 57], [54, 52], [56, 46], [56, 40], [53, 36]], 3.2, 2.3);
  } else if (lin === 'dragon_born') {
    drawDragonTail(L, P, [[46, 61], [51, 56], [55, 50], [57, 44], [55, 38], [52, 35]], 3.4, 2.0);
  }
  if (app.hairStyle === 'hood_cowl') {
    const inHood = (x, y) => ((x - AX) / 17.5) ** 2 + ((y - 25.2) / 16.5) ** 2 <= 1
      || (y >= 25 && y <= 51 && Math.abs(x - AX) <= 17.5 + (y - 25) * 0.14);
    L.fill((x, y) => inHood(x, y) ? (Math.sin((x - AX) * 0.55) > 0.55 ? robe.xd : (x > AX ? robe.dk : robe.md)) : null, T_CLOTH);
  }

  // 2) 后发层（全八大灵裔均可保留国风发式）
  const hasOrganicHair = app.hairStyle !== 'shaved';
  if (hasOrganicHair) {
    if (app.hairStyle === 'ponytail') {
      hairBack(L, hair, (x, y) => {
        if (y < 6 || y > 58) return false;
        const k = (y - 6) / 52, xc = 45 + Math.sin(k * 2.8) * 5.5 + k * 2.8, w = 7.4 * (1 - k * 0.78) + 1.2;
        return Math.abs(x - xc) <= w / 2;
      });
      hairBack(L, hair, longHair(12.5, 0.05, 45));
    } else if (app.hairStyle === 'long_loose') {
      hairBack(L, hair, longHair(13.8, 0.16, 63));
    } else if (app.hairStyle === 'goggles') {
      hairBack(L, hair, (x, y) => y >= 12 && y <= 41 - ((x * 3) % 2) && Math.abs(x - AX) <= 14.0 && (y > 20 || ((x - AX) / 14.4) ** 2 + ((y - 24) / 13) ** 2 <= 1));
    } else if (app.hairStyle === 'helm') {
      const RED = ramp('#b0242c', '#2a0408', '#ffa080');
      for (let i = 0; i < 15; i++) {
        L.p(44 + i, 20 + i * 0.4 + Math.sin(i * 0.7) * 1.1, i % 3 ? RED.b : RED.lt, 1, T_ACC);
        L.p(44 + i * 0.85, 22 + i * 0.7 + Math.sin(i * 0.6 + 1) * 1.1, RED.md, 1, T_ACC);
      }
      hairBack(L, hair, longHair(13.0, 0.03, 41));
    } else if (app.hairStyle === 'crown' || app.hairStyle === 'feather_crest') {
      hairBack(L, hair, longHair(12.8, 0.11, isFem ? 60 : 54));
    } else if (app.hairStyle === 'twin_buns') {
      hairBack(L, hair, longHair(12.4, 0.06, 46));
    } else {
      hairBack(L, hair, longHair(12.6, 0.08, isFem ? 52 : 44));
    }
  }

  // 3) 颈部与道袍身躯
  if (isKunlun) {
    for (let y = f.chin - 5; y <= 52; y++) for (let x = 25; x <= 38; x++) L.p(x, y, x >= 35 ? faceSk.md : faceSk.b, 1, T_NECK);
  } else {
    drawNeck(L, f, faceSk);
  }
  if (isJiou) {
    for (let x = 28; x <= 35; x++) L.p(x, 44, GOLD.md, 0.78, T_ACC);
  }

  const bodyStyle = (app.hairStyle === 'goggles' || isJiou) ? 'mandarin' : 'cross';
  drawBody(L, {
    style: bodyStyle,
    wide: isKunlun ? 3 : 0,
    robe,
    trim,
    inner,
    pattern: app.hairStyle === 'crown' || app.robeColor === 'inkgold' || app.robeColor === 'star_marshal' || isLingyu,
  });

  if (app.hairStyle === 'helm' && !isKunlun) {
    pauldrons(L, iron, { dx: 19, top: 49, rx: 9.5, ry: 5.0 });
  }
  if (isXuanjia) {
    for (let y = 45; y <= 50; y++) {
      const hw = 13 + (y - 45) * 1.6;
      for (let x = Math.ceil(AX - hw); x <= Math.floor(AX + hw); x++) {
        if (Math.abs(x - AX) < 6.5 - (y - 45) * 0.25) continue;
        L.p(x, y, y === 45 ? cape.lt : (x > AX + 8 ? cape.dk : cape.b), 1, T_CLOTH);
      }
    }
    for (const cx of [23.5, 39.5]) {
      L.ell(cx, 50, 2.2, 2.2, (x, y, u, v) => (u + v < -0.3 ? GOLD.hi : u > 0.35 ? bronze.dk : bronze.b), 1, T_ACC);
      L.p(cx, 50, '#fff4c4', 1, T_ACC);
    }
    for (let x = 26; x <= 37; x++) L.p(x, 50 + Math.round(Math.sin(((x - 26) / 11) * Math.PI) * 2.2), x % 2 ? GOLD.hi : GOLD.b, 1, T_ACC);
  }
  if (isKunlun) drawCustomKunlunMantle(L, P, 'south');
  if (isJiou) {
    L.line(21, 52, 27, 55, GOLD.b, 0.85, T_ACC);
    L.line(42, 52, 36, 55, GOLD.md, 0.85, T_ACC);
    gear(L, AX, 56, 4.0, bronze, 8, 1, T_ACC, 0.4);
    L.ell(AX, 56, 2.7, 2.7, '#10242c', 1, T_ACC);
    L.ell(AX, 56, 2.1, 2.1, jiouIris, 1, T_ACC);
    L.ell(AX, 56, 1.1, 1.1, '#d8fffb', 1, T_ACC);
    L.p(31, 55, '#ffffff', 1, T_ACC);
    glow(F, AX, 56, 4.8, ecDef.glint, 0.36);
  }

  if (app.accessory === 'scarf') {
    const SC = ramp('#282e3b', '#080a10', '#8c99b0');
    for (let y = 43; y <= 50; y++) {
      const hw = 10 + (y - 43) * 0.9;
      for (let x = Math.ceil(AX - hw); x <= Math.floor(AX + hw); x++) {
        const stripe = y === 46 ? mix(SC.b, rcDef.trim, 0.45) : (x > AX + 4 ? SC.dk : (y === 43 ? SC.lt : SC.b));
        L.p(x, y, stripe, 1, T_ACC);
      }
    }
  }

  // 4) 头部与精致国风五官（全八大灵裔统一为宋韵人面）
  const hasTopBeastEars = lin === 'fox_yaoxiu' || lin === 'tiger_yaoxiu';
  if (!hasTopBeastEars && (!isFem || app.hairStyle === 'helm' || app.hairStyle === 'bun' || app.hairStyle === 'shaved' || isKunlun || isXuanjia)) {
    drawEars(L, f, faceSk);
  }
  if (app.hairStyle === 'shaved') {
    L.ell(AX, 23, 11.2, 10.5, (x, y, u, v) => (u < -0.45 && v < 0 ? faceSk.hi : u > 0.45 ? faceSk.md : faceSk.b), 1, T_SKIN);
  }
  drawFace(L, f, faceSk);
  neckShade(L, faceSk);

  if (lin === 'tiger_yaoxiu') {
    const st = darken(tigerFur.xd, 0.4);
    for (let x = 29; x <= 34; x++) { L.p(x, 19, st, 0.92, T_ACC); L.p(x, 23, st, 0.92, T_ACC); }
    for (let x = 30; x <= 33; x++) L.p(x, 21, st, 0.92, T_ACC);
    for (let y = 19; y <= 23; y++) { L.p(31, y, st, 0.95, T_ACC); L.p(32, y, st, 0.95, T_ACC); }
    L.s(22, 34, st, 0.75, T_ACC); L.s(23, 34, st, 0.65, T_ACC);
    L.s(22, 36, st, 0.75, T_ACC); L.s(24, 36, st, 0.55, T_ACC);
  } else if (lin === 'dragon_born') {
    L.s(22, 34, horn.hi, 0.8, T_ACC); L.s(23, 35, horn.b, 0.75, T_ACC); L.s(22, 36, horn.lt, 0.7, T_ACC);
  } else if (isLingyu) {
    for (const [x, y, c] of [[31, 20, '#d8fffb'], [32, 20, '#88f8ee'], [30, 21, '#58e8dc'], [31, 21, '#ffffff'], [32, 21, '#a8fff6'], [33, 21, '#28b8b0'], [31, 22, '#28c8bc'], [32, 22, '#189898'], [31, 23, '#6ef8ea']]) L.p(x, y, c, 1, T_ACC);
    glow(F, AX, 21.5, 2.8, '#6ef8ea', 0.36);
  } else if (isKunlun) {
    for (const [x, y, c] of [[31, 19, '#fff2a8'], [32, 19, GOLD.hi], [31, 20, GOLD.hi], [32, 20, GOLD.b], [29, 20, GOLD.hi], [34, 20, GOLD.b], [30, 21, GOLD.hi], [31, 21, '#ffffff'], [32, 21, '#fff2a8'], [33, 21, GOLD.b], [31, 22, GOLD.b], [32, 22, GOLD.md], [30, 23, GOLD.b], [31, 23, GOLD.hi], [32, 23, GOLD.b], [33, 23, GOLD.md]]) L.p(x, y, c, 0.95, T_ACC);
    for (const [x, y, c] of [[22, 34, GOLD.hi], [23, 35, GOLD.hi], [24, 35, GOLD.b], [25, 34, GOLD.md], [23, 37, GOLD.b], [24, 37, GOLD.md], [26, 43, GOLD.b], [26, 44, GOLD.hi], [26, 45, GOLD.b], [26, 46, GOLD.md]]) L.s(x, y, c, 0.9, T_ACC);
    glow(F, AX, 21, 2.8, '#ffd866', 0.26);
  } else if (isJiou) {
    for (const [x, y] of [[22, 33], [23, 35], [24, 37], [25, 39], [26, 40]]) { L.s(x, y, GOLD.b, 0.78, T_ACC); L.s(x + 1, y, '#8f897f', 0.42, T_ACC); }
    L.p(31, 19, GOLD.hi, 1, T_ACC); L.p(32, 19, GOLD.b, 1, T_ACC);
    L.p(31, 20, '#9ffcf0', 1, T_ACC); L.p(32, 20, '#38e8d8', 1, T_ACC);
    L.p(31, 21, '#ffffff', 1, T_ACC); L.p(32, 21, '#6ff8ec', 1, T_ACC);
    L.p(31, 22, '#24b8b0', 1, T_ACC); L.p(32, 22, '#188888', 1, T_ACC);
    glow(F, AX, 21, 2.6, '#58f4e8', 0.34);
  }

  const browPts = isXuanjia ? BROW.sword
    : (isKunlun ? BROW.thick
      : (app.eyeStyle === 'sharp' ? BROW.sword
        : (app.eyeStyle === 'kind' ? BROW.gentle
          : (isFem ? BROW.fem : BROW.bold))));
  const browCol = isFem ? mix(hair.dk, faceSk.md, 0.25) : hair.xd;
  drawBrows(L, browPts, browCol);

  const eyePat = isXuanjia ? EYE.sharp
    : (app.eyeStyle === 'sharp' ? EYE.sharp
      : (app.eyeStyle === 'kind' ? EYE.kind
        : (app.eyeStyle === 'smile' ? EYE.smile
          : (isFem ? EYE.fem : EYE.male))));
  const lashCol = isFem ? '#1a1222' : '#100c1c';
  drawEyes(L, eyePat, 29, eyePal(isJiou ? jiouIris : ecDef.hex, lashCol, faceSk.b));
  if (app.eyeStyle === 'gentle' || app.eyeStyle === 'sharp' || isXuanjia || isJiou) {
    L.s(27, 31, isXuanjia ? mix(ecDef.glint, '#ffe896', 0.45) : ecDef.glint, 0.85);
  }
  if (isJiou) {
    glow(F, 26.5, 31, 3.0, '#6ef8ec', 0.24);
    glow(F, 36.5, 31, 3.0, '#6ef8ec', 0.24);
  }
  if (lin === 'fox_yaoxiu') {
    L.s(22, 29, '#c83448', 0.85, T_ACC);
    L.s(23, 30, '#e04a5a', 0.55, T_ACC);
  }
  if ((app.accessory === 'blush' || isFem) && !isXuanjia) {
    blush(L, faceSk, 29, app.accessory === 'blush' ? 0.56 : (isJiou ? 0.22 : 0.26));
  }
  nose(L, faceSk, isFem ? 'f' : 'm');
  if (!isXuanjia) {
    const mouthType = app.eyeStyle === 'smile' ? 'smile'
      : ((app.eyeStyle === 'sharp' || isKunlun) ? (isFem ? 'smirk' : 'stern')
        : (isFem ? 'soft' : 'smirk'));
    mouth(L, mouthType, faceSk);
  }

  if (app.accessory === 'scar') {
    const scCol = mix(faceSk.dk, '#9c262a', 0.62);
    L.line(23, 24, 25, 27, scCol, 0.95, T_ACC);
    if (!isXuanjia) { L.line(22, 33, 27, 38, scCol, 0.95, T_ACC); L.p(23, 33, faceSk.hi, 0.75, T_ACC); }
  }
  if (app.accessory === 'lotus') {
    const ly = (lin === 'tiger_yaoxiu' || isKunlun || isLingyu || isJiou) ? 25 : 21;
    for (const [x, y, c] of [[31, ly, '#ff7a80'], [32, ly, '#ff5a66'], [31, ly + 1, '#e01e3c'], [32, ly + 1, '#c8142e'], [30, ly + 2, '#e01e3c'], [33, ly + 2, '#c8142e'], [31, ly + 2, '#b01030'], [32, ly + 2, '#b01030']]) {
      L.p(x, y, c, 1, T_ACC);
    }
    glow(F, 31.5, ly + 1, 2.4, '#ff4a6a', 0.32);
  }
  if (app.accessory === 'beard' && !isXuanjia) {
    for (let y = 39; y < 56; y++) {
      const hw = Math.max(1.5, 6.2 - (y - 39) * 0.24);
      for (let x = Math.ceil(AX - hw); x <= Math.floor(AX + hw); x++) {
        let c = hair.b;
        if ((x * 3 + (y >> 1)) % 4 === 0) c = hair.md;
        if (x > AX + hw - 1.5) c = hair.dk;
        if (x < AX - hw + 1.5) c = hair.lt;
        L.p(x, y, c, 1, T_HAIRF);
      }
    }
    for (const [yy, a, b] of [[37, 28, 35], [38, 26, 37]]) {
      for (let x = a; x <= b; x++) L.p(x, yy, x > AX + 2 ? hair.md : hair.b, 1, T_HAIRF);
    }
  }

  // 玄面游侠暗金玄铁半面甲
  if (isXuanjia) drawCustomXuanjiaHalfMask(L, P, 'south', f);

  // 5) 前发刘海与垂鬓
  if (hasOrganicHair) {
    const locks = isFem
      ? [[21, 34, 1.2], [23.5, 30, 1.5], [26.5, 27, 1.7], [29.5, 24.5, 1.9], [32.8, 26, 1.8], [35.8, 25, 1.8], [38.8, 29, 1.6], [41.8, 33, 1.3]]
      : [[21, 34, 1.1], [24, 29, 1.5], [27, 25, 1.8], [30, 22.5, 2.1], [34, 23, 2.1], [37, 26, 1.8], [40, 30, 1.5], [42.5, 34, 1.1]];
    const sideLen = app.hairStyle === 'long_loose' ? 42
      : (app.hairStyle === 'ponytail' ? 39
        : (app.hairStyle === 'goggles' ? 37 : (isFem ? 36 : 29)));
    const keepForeheadClear = lin === 'tiger_yaoxiu' || isKunlun || isLingyu || isJiou;
    const frontLocks = keepForeheadClear ? locks.filter(([lx]) => lx < 27.5 || lx > 35.5) : locks;
    hairFront(L, { pal: hair, locks: frontLocks, base: 18, sideLen });
    castShadow(L, faceSk, hair);
    if (app.hairStyle === 'braid_band') {
      drawBraidSegment(L, hair, 19.5, 22, 28, 3);
      drawBraidSegment(L, hair, 43.5, 22, 28, 3);
    } else if (app.hairStyle === 'long_loose' || app.hairStyle === 'ponytail' || app.hairStyle === 'twin_buns' || isFem) {
      const sLen = app.hairStyle === 'long_loose' ? 34 : 26;
      strand(L, hair, 20, 23, sLen, -1, 2.5, 1.5);
      strand(L, hair, 43, 23, sLen - 2, 1, 2.5, 1.4);
    } else if (app.hairStyle === 'crown' || app.hairStyle === 'bun' || app.hairStyle === 'feather_crest') {
      strand(L, hair, 21, 22, 20, -1, 2, 1.0);
      strand(L, hair, 42, 22, 20, 1, 2, 1.0);
    }
  }

  // 墨家铜镜盖在鬓发之上
  if (app.accessory === 'monocle') {
    drawMohistMonocleSouth(L, F, P);
  }

  // 6) 灵裔耳羽 / 墨家青铜齿轮饰 / 兽耳龙角
  if (isLingyu && app.hairStyle !== 'hood_cowl') {
    drawCustomLingyuPlumes(L, F, P, 'south');
  } else if (isJiou && app.hairStyle !== 'hood_cowl' && app.hairStyle !== 'bamboo_hat') {
    gear(L, 43, 19.5, 2.8, bronze, 8, 1, T_ACC, 0.25);
    L.p(43, 19.5, '#7ff8ee', 1, T_ACC);
    sparkle(F, 45, 17, '#c8fcff');
  } else if (lin === 'fox_yaoxiu' && app.hairStyle !== 'bamboo_hat') {
    const innerEar = mix(sk.hi, '#ffd4d0', 0.55);
    for (const side of [-1, 1]) {
      for (let i = 0; i <= 11; i++) {
        const y = 17 - i, cx = AX + side * (8.5 + i * 0.45), w = Math.max(0.6, (1 - i / 12.2) * 3.8);
        for (let dx = -w; dx <= w; dx++) {
          const isInner = i > 1 && i < 8 && Math.abs(dx) < w * 0.52;
          L.p(Math.round(cx + dx), y, isInner ? innerEar : (i >= 9 ? hair.dk : (dx * side < 0 ? hair.lt : hair.b)), 1, T_ACC);
        }
      }
      L.p(AX + side * 9, 15, '#fff8f0', 0.9, T_ACC);
    }
  } else if (lin === 'tiger_yaoxiu' && app.hairStyle !== 'bamboo_hat') {
    const innerEar = mix(sk.hi, '#ffd8c4', 0.5);
    const st = darken(tigerFur.xd, 0.45);
    for (const side of [-1, 1]) {
      const cx = AX + side * 10.5;
      L.ell(cx, 13, 3.8, 3.6, (x, y, u, v) => (v < -0.35 && Math.abs(u) < 0.35 ? st : (u + v < -0.3 ? tigerFur.lt : (u > 0.35 ? tigerFur.dk : tigerFur.b))), 1, T_ACC);
      L.ell(cx - side * 0.4, 13.8, 1.9, 1.9, innerEar, 1, T_ACC);
    }
  } else if (lin === 'dragon_born' && app.hairStyle !== 'bamboo_hat') {
    for (const side of [-1, 1]) {
      const bx = AX + side * 7.8;
      L.ell(bx, 15.5, 2.2, 1.4, GOLD.b, 1, T_ACC); L.p(bx - side, 15, GOLD.hi, 1, T_ACC);
      for (let i = 0; i <= 12; i++) {
        const t = i / 12, x = bx + side * (t * 8.5 + Math.sin(t * Math.PI) * 2.2), y = 14.5 - i * 0.95;
        const w = Math.max(0.6, (1 - t * 0.72) * 1.9);
        for (let d = -w; d <= w; d++) L.p(x + d, y, d < 0 ? horn.hi : (t > 0.7 ? horn.lt : horn.b), 1, T_ACC);
      }
      for (let j = 0; j < 5; j++) L.p(bx + side * (5 + j * 0.25), 9 - j, j > 2 ? horn.hi : horn.lt, 1, T_ACC);
    }
    sparkle(F, 15, 4, horn.hi); sparkle(F, 48, 4, horn.hi);
  }

  // 7) 12种发冠与头饰
  if (app.hairStyle === 'bamboo_hat') {
    drawBambooHatCone(L, P, 'south');
  } else if (app.hairStyle === 'hood_cowl') {
    L.fill((x, y) => {
      if (y < 8 || y > 48) return null;
      const ex = x - AX;
      const o = (ex / 17.6) ** 2 + ((y - 25.2) / 16.6) ** 2;
      const i = (ex / 13.4) ** 2 + ((y - 27.6) / 14.8) ** 2;
      if (o > 1 || i <= 1) return null;
      if (i <= 1.15) return y < 22 ? GOLD.hi : GOLD.b;
      return y < 14 ? robe.lt : (ex > 9 ? robe.dk : (ex < -9 ? robe.b : robe.md));
    }, T_CLOTH);
  } else if (app.hairStyle === 'feather_crest') {
    drawFeatherCrest(L, F, P, 'south');
  } else if (app.hairStyle === 'goggles') {
    for (let x = 17; x <= 46; x++) {
      const y = Math.round(16 + ((x - AX) / 14) ** 2 * 3);
      L.p(x, y, '#6a4a30', 1, T_ACC); L.p(x, y + 1, '#3e2818', 1, T_ACC);
    }
    const GL = ramp('#2fc4dc', '#06283a', '#e8ffff');
    for (const cx of [25.5, 37.5]) {
      L.ell(cx, 15, 4.2, 3.6, (x, y, u, v) => (u + v < -0.5 ? bronze.hi : u + v > 0.6 ? bronze.md : bronze.b), 1, T_ACC);
      L.ell(cx, 15, 2.7, 2.3, (x, y, u, v) => (u + v < -0.6 ? GL.hi : u + v > 0.5 ? GL.dk : GL.b), 1, T_ACC);
      L.p(cx - 1.3, 14, '#ffffff', 1, T_ACC);
    }
    L.rect(30, 14, 4, 2, bronze.md, 1, T_ACC);
    sparkle(F, 22, 13, '#ffffff');
  } else if (app.hairStyle === 'crown') {
    L.ell(AX, 10, 5, 3.6, (x, y, u, v) => (v < -0.4 && u < 0.3 ? hair.lt : u > 0.4 ? hair.md : hair.b), 1, T_HAIRF);
    const rows = { 4: [30, 33], 5: [29, 34], 6: [28, 35], 7: [28, 35], 8: [28, 35], 9: [28, 35] };
    for (const [yy, [a, b]] of Object.entries(rows)) for (let x = a; x <= b; x++) {
      const y = +yy;
      L.p(x, y, y === 4 ? JADE.hi : x <= 29 ? JADE.lt : x >= 34 ? JADE.md : JADE.b, 1, T_ACC);
    }
    L.p(31, 6, GOLD.hi, 1, T_ACC); L.p(32, 6, GOLD.b, 1, T_ACC);
    for (let x = 27; x <= 36; x++) { L.p(x, 10, x < 31 ? GOLD.hi : GOLD.b, 1, T_ACC); L.p(x, 11, GOLD.md, 1, T_ACC); }
    L.line(21, 8, 42, 8, GOLD.b, 1, T_ACC); L.line(22, 9, 41, 9, GOLD.dk, 1, T_ACC);
    sparkle(F, 45, 9, '#ffe9a0');
  } else if (app.hairStyle === 'helm') {
    const RED = ramp('#b0242c', '#2a0408', '#ffa080');
    L.ell(AX, 9, 4.4, 3.3, (x, y, u, v) => (v < -0.3 && u < 0.2 ? hair.lt : u > 0.4 ? hair.md : hair.b), 1, T_HAIRF);
    for (let x = 27; x <= 36; x++) { L.p(x, 10, x < 31 ? iron.hi : iron.b, 1, T_ACC); L.p(x, 11, iron.md, 1, T_ACC); }
    L.p(31, 5, RED.hi, 1, T_ACC); L.p(32, 5, RED.lt, 1, T_ACC);
    L.p(31, 6, RED.lt, 1, T_ACC); L.p(32, 6, RED.b, 1, T_ACC); L.p(31, 7, RED.b, 1, T_ACC); L.p(32, 7, RED.dk, 1, T_ACC);
    for (let x = 19; x <= 44; x++) {
      const y = Math.round(19 + ((x - AX) / 14) ** 2 * 2);
      L.p(x, y, x < 30 ? RED.lt : RED.b, 1, T_ACC); L.p(x, y + 1, RED.b, 1, T_ACC); L.p(x, y + 2, RED.dk, 1, T_ACC);
    }
    L.rect(30, 19, 4, 3, iron.b, 1, T_ACC); L.p(31, 20, GOLD.hi, 1, T_ACC); L.p(32, 20, GOLD.b, 1, T_ACC);
  } else if (app.hairStyle === 'twin_buns') {
    for (const side of [-1, 1]) {
      const cx = AX + side * 14;
      L.ell(cx, 13.5, 4.4, 4.6, (x, y, u, v) => (u * u + v * v < 0.22 ? hair.xd : (u + v < -0.35 ? hair.hi : (u > 0.35 ? hair.dk : hair.b))), 1, T_HAIRF);
      const rx = Math.round(cx - side * 3);
      L.rect(rx - 1, 16, 3, 2, trim.hi, 1, T_ACC);
      for (let i = 0; i < 8; i++) L.p(rx + side * (i * 0.25), 18 + i, i % 2 ? trim.b : trim.md, 1, T_ACC);
      L.p(rx + side * 2, 26, GOLD.hi, 1, T_ACC);
    }
  } else if (app.hairStyle === 'braid_band') {
    for (let x = 19; x <= 44; x++) {
      const y = Math.round(17 + ((x - AX) / 14) ** 2 * 2.2);
      L.p(x, y, x < AX ? trim.hi : trim.b, 1, T_ACC);
      L.p(x, y + 1, trim.md, 1, T_ACC);
    }
    L.p(31, 17, GOLD.hi, 1, T_ACC); L.p(32, 17, GOLD.b, 1, T_ACC);
  } else if (app.hairStyle === 'bun') {
    L.ell(AX, 10, 4.4, 3.2, (x, y, u, v) => (v < -0.35 && u < 0.25 ? hair.lt : u > 0.4 ? hair.md : hair.b), 1, T_HAIRF);
    L.line(23, 11, 40, 8, '#a8743a', 1, T_ACC);
    L.p(22, 11, '#f4e4bc', 1, T_ACC);
    L.p(41, 8, JADE.lt, 1, T_ACC);
  } else if (app.hairStyle === 'ponytail') {
    L.rect(41, 8, 4, 3, '#3fae86', 1, T_ACC);
    L.p(41, 8, '#9ff0cc', 1, T_ACC);
    L.p(44, 10, '#1f6a56', 1, T_ACC);
    L.line(34, 14, 47, 6, JADE.b, 1, T_ACC);
    L.line(35, 15, 47, 7, JADE.dk, 1, T_ACC);
    L.ell(48, 5, 1.4, 1.4, '#f6fbff', 1, T_ACC);
    L.line(48, 7, 48, 10, GOLD.b, 1, T_ACC);
    L.p(48, 11, JADE.lt, 1, T_ACC);
    sparkle(F, 50, 4, '#c8ffe8');
  } else if (app.hairStyle === 'long_loose') {
    for (let x = 19; x <= 44; x++) {
      const y = Math.round(14 + ((x - AX) / 14) ** 2 * 4);
      if (L.T(x, y) !== T_HAIRF && L.T(x, y + 1) !== T_HAIRF) continue;
      L.p(x, y, x < 32 ? trim.hi : trim.b, 1, T_ACC);
      L.p(x, y + 1, trim.md, 1, T_ACC);
    }
    L.p(31, 14, GOLD.hi, 1, T_ACC); L.p(32, 14, GOLD.b, 1, T_ACC);
    sparkle(F, 15, 16, rcDef.rim);
  }
}

// ── 侧面（east：朝右；west 通过对 east 水平翻转生成）绘制 ──
function drawBodyEast(L, P, extra = 0) {
  const { robe, trim, inner, app } = P;
  const top = 46;
  const mandarin = app.hairStyle === 'goggles' || app.lineage === 'jiou';
  for (let y = top; y < S; y++) {
    const t = y - top;
    const xL = Math.max(8, Math.round(23 - Math.min(11, t * 0.72) - extra));
    const xR = Math.min(54, Math.round(36 + Math.min(11, t * 0.68) + extra));
    for (let x = xL; x <= xR; x++) {
      let c = robe.b;
      if (t <= 1) c = robe.hi;
      else if (x < xL + 2) c = robe.dk;
      else if (x < xL + 4) c = robe.md;
      else if (x > xR - 2) c = robe.lt;
      // 侧身袖褶弧线
      const sleeveC = 28 - t * 0.12;
      if (t > 4 && Math.abs(x - sleeveC) < 1.0) c = robe.md;
      if (t > 4 && Math.abs(x - (sleeveC - 4.5)) < 0.8) c = robe.dk;
      // 前襟交领斜边（位于右侧胸口）
      if (!mandarin) {
        const collarX = xR - 3.5 - t * 0.25;
        if (x >= collarX - 1 && x <= collarX + 1.4) {
          c = x < collarX ? trim.hi : (x < collarX + 0.7 ? trim.b : trim.md);
        } else if (x > collarX + 1.4 && t < 8) {
          c = inner.b;
        }
      }
      L.p(x, y, c, 1, T_CLOTH);
    }
  }
  if (mandarin) {
    for (let y = top - 2; y <= top + 1; y++) for (let x = 26; x <= 37; x++) {
      L.p(x, y, y === top - 2 ? trim.hi : (x < 29 ? trim.md : trim.b), 1, T_CLOTH);
    }
  }
}

function drawFaceEast(L, sk, isFem, isBear, bearMuz) {
  // 侧面头部轮廓（朝右 x+）
  for (let y = 13; y <= 42; y++) {
    let xL, xR;
    if (y < 18) {
      const k = (18 - y) / 5.5;
      xL = Math.round(20 + k * k * 5.5);
      xR = Math.round(40 - k * k * 4.5);
    } else if (y <= 25) {
      xL = 19;
      xR = 40 + (y >= 24 ? 1 : 0);
    } else if (y <= 27) {
      // 眉骨微凸
      xL = 19;
      xR = 41 + (isBear ? 1 : 0);
    } else if (y <= 30) {
      // 眼窝微收
      xL = 20;
      xR = 40 + (isBear ? 1 : 0);
    } else if (y <= 35) {
      // 鼻梁与鼻尖
      xL = 21 + Math.floor((y - 30) * 0.45);
      if (isBear) {
        xR = y <= 32 ? 44 : 47;
      } else {
        xR = y === 31 ? 41 : (y === 32 ? 42 : (y === 33 ? 43 : (y === 34 ? (isFem ? 43 : 44) : 42)));
      }
    } else if (y <= 39) {
      // 人中与唇线
      xL = 23 + Math.floor((y - 35) * 0.85);
      xR = isBear ? (y <= 38 ? 46 : 44) : (y === 37 ? 42 : 41);
    } else {
      // 下颌与下巴
      const k = y - 39;
      xL = 26 + k * 2;
      xR = (isBear ? 43 : 41) - Math.floor(k * 0.8);
    }
    for (let x = xL; x <= xR; x++) {
      let c = sk.b;
      if (x >= xR - 1 && y >= 19 && y <= 40) c = sk.hi;
      else if (x <= xL + 2 || y >= 41) c = sk.md;
      else if (y >= 39 && x < xR - 3) c = sk.md;
      if (isBear && x >= 39 && y >= 31 && y <= 39) {
        c = (y <= 32 || x >= xR - 1) ? bearMuz.hi : (y >= 38 ? bearMuz.md : bearMuz.b);
      }
      L.p(x, y, c, 1, T_SKIN);
    }
  }
}

function drawEyeEast(L, eyeStyle, ecDef, lash, sk, E = 29) {
  const pal = eyePal(ecDef.hex, lash, sk.b);
  if (eyeStyle === 'smile') {
    L.p(35, E + 2, lash, 1, T_EYE); L.p(36, E + 1, lash, 1, T_EYE); L.p(37, E + 1, lash, 1, T_EYE); L.p(38, E + 1, lash, 1, T_EYE); L.p(39, E + 2, lash, 1, T_EYE);
    return;
  }
  if (eyeStyle === 'kind') {
    for (let x = 35; x <= 39; x++) L.p(x, E + 1, lash, 1, T_EYE);
    L.p(37, E + 2, pal.D, 1, T_EYE); L.p(38, E + 2, pal.P, 1, T_EYE);
    return;
  }
  // 侧面星眸（宽 4px 高 4px，睫毛向右延伸）
  for (let x = 35; x <= 40; x++) L.p(x, E, lash, 1, T_EYE);
  L.p(35, E + 1, pal.w, 1, T_EYE); L.p(36, E + 1, pal.w, 1, T_EYE); L.p(37, E + 1, pal.D, 1, T_EYE); L.p(38, E + 1, pal.H, 1, T_EYE); L.p(39, E + 1, pal.D, 1, T_EYE);
  L.p(35, E + 2, pal.s, 1, T_EYE); L.p(36, E + 2, pal.I, 1, T_EYE); L.p(37, E + 2, pal.P, 1, T_EYE); L.p(38, E + 2, pal.I, 1, T_EYE); L.p(39, E + 2, pal.i, 1, T_EYE);
  L.p(36, E + 3, pal.l, 1, T_EYE); L.p(37, E + 3, pal.g, 1, T_EYE); L.p(38, E + 3, pal.g, 1, T_EYE);
}

function drawCustomPortraitEast(L, F, P) {
  const { app, isFem, ecDef, rcDef, hair, sk, robe, trim, iron, cape, bronze, tigerFur, horn, porcelain, jiouIris } = P;
  const lin = app.lineage;
  const isXuanjia = lin === 'xuanjia';
  const isKunlun = lin === 'juxiong';
  const isJiou = lin === 'jiou';
  const isLingyu = lin === 'lingyu';
  const faceSk = isJiou ? porcelain : sk;
  const hasOrganicHair = app.hairStyle !== 'shaved';

  // 1) 背后远侧尾/披帛/披风
  if (app.accessory === 'ribbon' || isLingyu) {
    const rHi = isLingyu ? '#e8fffb' : mix(rcDef.trim, '#ffffff', 0.45);
    const rMd = isLingyu ? '#7ef2e2' : mix(rcDef.trim, '#d8d0ff', 0.25);
    for (let i = 0; i <= 26; i++) {
      const x = 4 + i * 1.0;
      const y = 46 - Math.sin((i / 26) * Math.PI) * 10 + Math.cos(i * 0.35) * 1.2;
      L.p(x, y, rHi, 0.92, T_ACC); L.p(x, y + 1, rMd, 0.88, T_ACC);
    }
  }
  if (isXuanjia) {
    for (let y = 44; y < S; y++) {
      const t = y - 44, xL = Math.max(5, Math.round(18 - t * 0.65)), xR = Math.round(27 - t * 0.12);
      for (let x = xL; x <= xR; x++) L.p(x, y, x === xL ? GOLD.md : ((x * 4 + (y >> 2)) % 6 === 0 ? cape.dk : cape.b), 1, T_CLOTH);
    }
  }
  if (lin === 'fox_yaoxiu') {
    drawFoxTail(L, P, [[20, 61], [15, 57], [11, 51], [8, 44], [7, 37], [9, 31], [13, 28]], 6.2, 3.8);
  } else if (lin === 'tiger_yaoxiu') {
    drawTigerTail(L, P, [[20, 61], [15, 57], [11, 51], [8, 45], [8, 39], [11, 34]], 3.4, 2.3);
  } else if (lin === 'dragon_born') {
    drawDragonTail(L, P, [[20, 61], [14, 56], [10, 50], [8, 43], [10, 37], [13, 34]], 3.5, 2.1);
  }

  if (app.hairStyle === 'twin_buns') L.ell(35, 11, 3.5, 3.5, (x, y, u, v) => (u + v < 0 ? hair.md : hair.dk), 1, T_HAIRB);
  if (lin === 'fox_yaoxiu' && app.hairStyle !== 'bamboo_hat') {
    for (let i = 0; i <= 8; i++) L.p(33 + i * 0.45, 15 - i, hair.dk, 1, T_ACC);
    for (let i = 0; i <= 7; i++) L.p(34 + i * 0.45, 15 - i, hair.md, 1, T_ACC);
  } else if (lin === 'dragon_born' && app.hairStyle !== 'bamboo_hat') {
    for (let i = 0; i <= 10; i++) L.p(36 - i * 1.1, 14 - i * 0.8, horn.dk, 1, T_ACC);
  }

  // 2) 后发层
  if (app.hairStyle === 'hood_cowl') {
    L.fill((x, y) => {
      if (y < 10 || y > 51) return null;
      const inDome = ((x - 28.2) / 16.0) ** 2 + ((y - 25.0) / 15.2) ** 2 <= 1;
      const inTail = y >= 22 && y <= 50 && x >= Math.round(13 + Math.max(0, y - 34) * 0.2) && x <= 32;
      return (inDome || inTail) ? (x < 18 ? robe.dk : (x < 24 ? robe.md : robe.xd)) : null;
    }, T_CLOTH);
  } else if (hasOrganicHair) {
    if (app.hairStyle === 'ponytail') {
      for (let i = 0; i <= 44; i++) {
        const k = i / 44, y = 12 + i, xc = 20 - Math.sin(k * 2.4) * 8 - k * 5, w = 7.8 * (1 - k * 0.72) + 1.4;
        for (let x = Math.round(xc - w / 2); x <= Math.round(xc + w / 2); x++) L.p(x, y, x < xc - w * 0.25 ? hair.dk : (x > xc + w * 0.2 ? hair.lt : hair.b), 1, T_HAIRB);
      }
    } else if (app.hairStyle === 'long_loose' || app.hairStyle === 'crown' || app.hairStyle === 'feather_crest') {
      const endY = app.hairStyle === 'long_loose' ? 63 : 56;
      for (let y = 12; y <= endY; y++) {
        const topRound = y < 22 ? Math.round(((22 - y) / 10) ** 2 * 6) : 0;
        const flare = Math.max(0, (y - 24) * 0.14);
        const xL = Math.round(15 + topRound - flare + Math.sin(y * 0.28) * 1.1);
        const xR = Math.round(29 - (y < 16 ? (16 - y) : 0));
        for (let x = xL; x <= xR; x++) L.p(x, y, x < xL + 2 ? hair.dk : ((x + (y >> 2)) % 5 === 0 ? hair.md : hair.b), 1, T_HAIRB);
      }
    } else if (app.hairStyle === 'helm') {
      const RED = ramp('#b0242c', '#2a0408', '#ffa080');
      for (let i = 0; i < 15; i++) {
        L.p(19 - i, 19 + i * 0.45 + Math.sin(i * 0.65) * 1.3, i % 3 ? RED.lt : RED.b, 1, T_ACC);
        L.p(19 - i * 0.85, 21 + i * 0.75 + Math.sin(i * 0.6) * 1.1, RED.md, 1, T_ACC);
      }
    }
  }

  // 3) 侧身颈部与衣袍
  for (let y = 38; y <= 50; y++) for (let x = isKunlun ? 24 : 25; x <= (isKunlun ? 35 : 34); x++) L.p(x, y, x <= 27 ? faceSk.md : faceSk.b, 1, T_NECK);
  drawBodyEast(L, P, isKunlun ? 2 : 0);

  if (app.hairStyle === 'helm' && !isKunlun) L.ell(28, 52, 7.6, 4.8, (x, y, u, v) => (v < -0.45 ? iron.hi : v > 0.5 ? iron.dk : iron.b), 1, T_CLOTH);
  if (isXuanjia) {
    for (let y = 44; y <= 49; y++) for (let x = 21 - Math.floor((y - 44) * 0.6); x <= 38 + Math.floor((y - 44) * 0.3); x++) L.p(x, y, y === 44 ? cape.lt : cape.b, 1, T_CLOTH);
    L.ell(37, 50, 2.3, 2.3, (x, y, u, v) => (u + v < -0.3 ? GOLD.hi : u > 0.35 ? bronze.dk : bronze.b), 1, T_ACC);
  }
  if (isKunlun) drawCustomKunlunMantle(L, P, 'east');
  if (isJiou) {
    L.ell(41, 56, 3.0, 3.8, (x, y, u, v) => (u + v < -0.3 ? bronze.hi : u > 0.35 ? bronze.dk : bronze.b), 1, T_ACC);
    L.ell(42, 56, 1.7, 2.3, jiouIris, 1, T_ACC); L.p(43, 55, '#ffffff', 1, T_ACC);
    glow(F, 42, 56, 4.0, ecDef.glint, 0.34);
  }
  if (app.accessory === 'scarf') {
    const SC = ramp('#282e3b', '#080a10', '#8c99b0');
    for (let y = 43; y <= 49; y++) for (let x = 22; x <= 37; x++) L.p(x, y, y === 46 ? mix(SC.b, rcDef.trim, 0.45) : (y === 43 ? SC.lt : SC.b), 1, T_ACC);
    for (let i = 0; i < 12; i++) L.rect(21 - i, 47 + Math.round(i * 0.65), 3, 2, i % 3 ? SC.b : SC.dk, 1, T_ACC);
  }

  // 4) 侧面头颅与面容（全八大灵裔统一为宋韵精绘侧颜）
  drawFaceEast(L, faceSk, isFem && !isKunlun, false, null);
  for (let x = 25; x <= 34; x++) { L.p(x, 42, faceSk.dk, 1, T_NECK); L.p(x, 43, faceSk.md, 1, T_NECK); }
  if (lin !== 'fox_yaoxiu' && lin !== 'tiger_yaoxiu') {
    L.ell(27.5, 31.5, 2.1, 3.0, (x, y, u) => (u < -0.2 ? faceSk.md : faceSk.b), 1, T_SKIN);
    L.p(27, 31, faceSk.dk, 0.8, T_SKIN);
  }
  const browCol = isFem ? mix(hair.dk, faceSk.md, 0.25) : hair.xd;
  L.line(34, 26, 40, (app.eyeStyle === 'sharp' || isXuanjia) ? 27 : 26, browCol, 1, T_EYE);
  if (!isFem || isKunlun) L.line(35, 25, 39, 25, browCol, 0.85, T_EYE);
  drawEyeEast(L, isXuanjia ? 'sharp' : app.eyeStyle, isJiou ? { hex: jiouIris, glint: ecDef.glint } : ecDef, isFem ? '#1a1222' : '#100c1c', faceSk, 29);
  if (isJiou) glow(F, 38, 30, 3.0, '#6ef8ec', 0.24);
  if (!isXuanjia) {
    const lipDk = mix(faceSk.dk, '#481020', 0.45);
    L.line(38, 38, 41, app.eyeStyle === 'smile' ? 37 : 38, lipDk, 1, T_SKIN);
  }
  if ((app.accessory === 'blush' || isFem) && !isXuanjia) {
    for (const [x, y, a] of [[34, 34, 0.45], [35, 34, 0.55], [36, 34, 0.4], [35, 35, 0.35]]) L.p(x, y, faceSk.blush, a * (app.accessory === 'blush' ? 1.2 : 0.6));
  }
  if (lin === 'tiger_yaoxiu') {
    const st = darken(tigerFur.xd, 0.4);
    L.line(38, 20, 40, 20, st, 0.9, T_ACC); L.line(38, 22, 40, 22, st, 0.9, T_ACC);
    L.line(32, 34, 35, 34, st, 0.72, T_ACC); L.line(32, 36, 34, 36, st, 0.65, T_ACC);
  } else if (lin === 'dragon_born') {
    L.p(32, 34, horn.hi, 0.85, T_ACC); L.p(33, 35, horn.b, 0.75, T_ACC); L.p(32, 36, horn.lt, 0.7, T_ACC);
  } else if (lin === 'fox_yaoxiu') {
    L.p(34, 29, '#c83448', 0.85, T_ACC);
  } else if (isLingyu) {
    L.p(40, 21, '#ffffff', 1, T_ACC); L.p(39, 21, '#6ef8ea', 0.95, T_ACC); L.p(40, 22, '#28c8bc', 0.95, T_ACC);
    glow(F, 40, 21.5, 2.4, '#6ef8ea', 0.34);
  } else if (isKunlun) {
    L.p(39, 20, GOLD.hi, 0.95, T_ACC); L.p(40, 21, '#fff0a4', 0.95, T_ACC); L.p(39, 22, GOLD.b, 0.9, T_ACC);
    L.line(32, 34, 36, 35, GOLD.hi, 0.9, T_ACC); L.line(33, 36, 36, 36, GOLD.b, 0.8, T_ACC);
    L.line(29, 43, 30, 46, GOLD.b, 0.85, T_ACC);
  } else if (isJiou) {
    for (const [x, y] of [[29, 32], [30, 34], [31, 36], [33, 38], [35, 39]]) L.p(x, y, GOLD.b, 0.78, T_ACC);
    L.p(40, 21, '#ffffff', 1, T_ACC); L.p(39, 21, '#38e8d8', 1, T_ACC); L.p(40, 20, GOLD.hi, 0.9, T_ACC);
  }
  if (app.accessory === 'scar' && !isXuanjia) {
    const scCol = mix(faceSk.dk, '#9c262a', 0.62);
    L.line(33, 32, 38, 37, scCol, 0.95, T_ACC); L.p(34, 32, faceSk.hi, 0.75, T_ACC);
  }
  if (app.accessory === 'lotus') {
    L.p(40, 21, '#ff6a76', 1, T_ACC); L.p(41, 22, '#d81a34', 1, T_ACC); L.p(40, 22, '#e0243e', 1, T_ACC);
    glow(F, 40.5, 22, 2.2, '#ff4a6a', 0.32);
  }
  if (app.accessory === 'beard' && !isXuanjia) {
    for (let y = 37; y <= 53; y++) {
      const k = (y - 37) / 16, x0 = Math.round(35 + k * 2), x1 = Math.round(43 - k * 3.5);
      for (let x = x0; x <= x1; x++) L.p(x, y, x === x1 ? hair.lt : (x === x0 ? hair.dk : hair.b), 1, T_HAIRF);
    }
  }
  if (isXuanjia) drawCustomXuanjiaHalfMask(L, P, 'east');

  // 5) 侧面头发
  if (hasOrganicHair) {
    for (let y = 11; y <= 39; y++) {
      for (let x = 16; x <= 42; x++) {
        const nx = (x - 29.0) / 13.0, ny = (y - 23.5) / 12.8;
        if (nx * nx + ny * ny > 1) continue;
        if ((x > 29 && y > 22) || (x > 24 && y > 32) || (x > 36 && y > 20)) continue;
        let c = hair.b;
        const ringY = 16.5 + (nx * nx) * 2.5;
        if (Math.abs(y - ringY) < 0.85 && x > 21 && x < 37 && x % 4 !== 0) c = hair.hi;
        else if (x < 20) c = hair.dk;
        else if (y < 18 && x < 36) c = hair.lt;
        L.p(x, y, c, 1, T_HAIRF);
      }
    }
    for (const [bx, by, len] of [[35, 16, 8], [38, 17, 7], [40, 18, 6]]) {
      for (let i = 0; i < len; i++) L.p(bx + i * 0.45, by + i, i < 2 ? hair.lt : (i === len - 1 ? hair.md : hair.b), 1, T_HAIRF);
    }
    if (app.hairStyle === 'braid_band') drawBraidSegment(L, hair, 22, 22, 31, 3.5);
    else strand(L, hair, 29, 21, (app.hairStyle === 'long_loose' || app.hairStyle === 'ponytail') ? 24 : 16, -1, 2.8, 1.0);
  }

  if (app.accessory === 'monocle') drawMohistMonocleEast(L, F, P);

  // 6) 灵裔耳羽 / 青铜齿轮饰 / 兽耳龙角
  if (isLingyu && app.hairStyle !== 'hood_cowl') {
    drawCustomLingyuPlumes(L, F, P, 'east');
  } else if (isJiou && app.hairStyle !== 'hood_cowl' && app.hairStyle !== 'bamboo_hat') {
    gear(L, 26.5, 22, 3.0, bronze, 8, 1, T_ACC, 0.25);
    L.p(26.5, 22, '#7ff8ee', 1, T_ACC);
  } else if (lin === 'fox_yaoxiu' && app.hairStyle !== 'bamboo_hat') {
    const innerEar = mix(sk.hi, '#ffd4d0', 0.55);
    for (let i = 0; i <= 11; i++) {
      const y = 17 - i, cx = 29 - i * 0.28, w = Math.max(0.7, (1 - i / 12) * 3.6);
      for (let dx = -w; dx <= w; dx++) L.p(Math.round(cx + dx), y, (dx > 0 && i > 1 && i < 8) ? innerEar : (dx < -w * 0.3 ? hair.dk : hair.b), 1, T_ACC);
    }
  } else if (lin === 'tiger_yaoxiu' && app.hairStyle !== 'bamboo_hat') {
    const innerEar = mix(sk.hi, '#ffd8c4', 0.5), st = darken(tigerFur.xd, 0.45);
    L.ell(28, 13.5, 3.8, 3.5, (x, y, u, v) => (v < -0.35 ? st : (u < 0 ? tigerFur.dk : tigerFur.lt)), 1, T_ACC);
    L.ell(29, 14, 1.8, 1.8, innerEar, 1, T_ACC);
  } else if (lin === 'dragon_born' && app.hairStyle !== 'bamboo_hat') {
    L.ell(35, 16, 2.2, 1.5, GOLD.b, 1, T_ACC);
    for (let i = 0; i <= 14; i++) {
      const t = i / 14, x = 34.5 - t * 17.5, y = 15 - t * 10.5 - Math.sin(t * Math.PI) * 2.2, w = Math.max(0.7, (1 - t * 0.7) * 1.9);
      for (let d = -w; d <= w; d++) L.p(x, y + d, d < 0 ? horn.hi : horn.b, 1, T_ACC);
    }
    for (let j = 0; j < 5; j++) L.p(26 - j * 0.4, 9 - j, horn.hi, 1, T_ACC);
    sparkle(F, 17, 4, horn.hi);
  }

  // 7) 侧面 12 种发冠与头饰
  if (app.hairStyle === 'bamboo_hat') {
    drawBambooHatCone(L, P, 'east');
  } else if (app.hairStyle === 'hood_cowl') {
    L.fill((x, y) => {
      if (y < 9 || y > 50) return null;
      const drape = y > 24 ? Math.min(2.6, (y - 24) * 0.12) : 0;
      const o = ((x - (28.0 - drape * 0.4)) / (16.2 + drape * 0.3)) ** 2 + ((y - 25.0) / 15.2) ** 2;
      const i = ((x - 35.0) / 10.4) ** 2 + ((y - 29.0) / 11.8) ** 2;
      if (o > 1 || i <= 1 || (x > 33 && y > 23 && y < 44)) return null;
      if (i <= 1.22 && x >= 24) return GOLD.hi;
      return y < 14 ? robe.lt : (x < 20 ? robe.dk : robe.b);
    }, T_CLOTH);
    for (let x = 27; x <= 42; x++) {
      const y = Math.round(13 + ((x - 27) / 15) ** 1.65 * 7);
      L.p(x, y, GOLD.hi, 1, T_CLOTH); L.p(x, y - 1, robe.lt, 1, T_CLOTH);
    }
  } else if (app.hairStyle === 'feather_crest') {
    drawFeatherCrest(L, F, P, 'east');
  } else if (app.hairStyle === 'goggles') {
    for (let x = 17; x <= 39; x++) { const y = Math.round(17 + Math.sin((x - 17) * 0.14) * 1.2); L.p(x, y, '#6a4a30', 1, T_ACC); L.p(x, y + 1, '#3e2818', 1, T_ACC); }
    L.rect(25, 17, 3, 2, bronze.hi, 1, T_ACC);
    const GL = ramp('#2fc4dc', '#06283a', '#e8ffff');
    L.ell(39.5, 16, 3.4, 3.6, (x, y, u, v) => (u + v < -0.4 ? bronze.hi : bronze.b), 1, T_ACC);
    L.ell(40.2, 16, 2.0, 2.3, (x, y, u) => (u < 0 ? GL.b : GL.hi), 1, T_ACC);
    L.p(41, 15, '#ffffff', 1, T_ACC);
  } else if (app.hairStyle === 'crown') {
    L.ell(27, 10, 4.4, 3.4, (x, y, u, v) => (v < -0.3 ? hair.lt : hair.b), 1, T_HAIRF);
    for (let y = 5; y <= 10; y++) for (let x = 25; x <= 31; x++) L.p(x, y, y === 5 ? JADE.hi : (x >= 30 ? JADE.lt : JADE.b), 1, T_ACC);
    L.line(21, 9, 36, 8, GOLD.hi, 1, T_ACC); L.line(21, 10, 36, 9, GOLD.dk, 1, T_ACC);
    sparkle(F, 35, 7, '#ffe9a0');
  } else if (app.hairStyle === 'helm') {
    const RED = ramp('#b0242c', '#2a0408', '#ffa080');
    L.ell(27, 9.5, 4.2, 3.2, hair.b, 1, T_HAIRF);
    for (let x = 18; x <= 40; x++) { L.p(x, 19, RED.lt, 1, T_ACC); L.p(x, 20, RED.b, 1, T_ACC); L.p(x, 21, RED.dk, 1, T_ACC); }
    L.rect(38, 19, 3, 3, iron.hi, 1, T_ACC); L.p(39, 20, GOLD.hi, 1, T_ACC);
    for (let x = 24; x <= 32; x++) { L.p(x, 10, iron.hi, 1, T_ACC); L.p(x, 11, iron.md, 1, T_ACC); }
    for (let i = 0; i < 6; i++) L.p(28 - i, 7 - (i < 2 ? 1 : 0) + Math.floor(i / 3), RED.lt, 1, T_ACC);
  } else if (app.hairStyle === 'twin_buns') {
    L.ell(23, 13.5, 4.4, 4.6, (x, y, u, v) => (u * u + v * v < 0.22 ? hair.xd : (u + v < -0.35 ? hair.hi : (u < -0.35 ? hair.dk : hair.b))), 1, T_HAIRF);
    L.rect(22, 17, 3, 2, trim.hi, 1, T_ACC);
    for (let i = 0; i < 9; i++) L.p(22 - i * 0.2, 19 + i, i % 2 ? trim.b : trim.md, 1, T_ACC);
  } else if (app.hairStyle === 'braid_band') {
    for (let x = 18; x <= 40; x++) { L.p(x, 18, trim.hi, 1, T_ACC); L.p(x, 19, trim.md, 1, T_ACC); }
    for (let i = 0; i < 10; i++) L.p(17 - i, 19 + i * 0.6, i % 2 ? trim.lt : trim.b, 1, T_ACC);
  } else if (app.hairStyle === 'bun') {
    L.ell(25.5, 10.5, 4.4, 3.4, (x, y, u, v) => (v < -0.3 ? hair.lt : hair.b), 1, T_HAIRF);
    L.line(18, 12, 33, 8, '#a8743a', 1, T_ACC); L.p(17, 12, '#f4e4bc', 1, T_ACC); L.p(34, 8, JADE.lt, 1, T_ACC);
  } else if (app.hairStyle === 'ponytail') {
    L.rect(19, 11, 4, 3, '#3fae86', 1, T_ACC); L.p(20, 11, '#9ff0cc', 1, T_ACC);
    L.line(16, 10, 27, 15, JADE.b, 1, T_ACC); L.p(15, 9, '#ffffff', 1, T_ACC);
  }
}

// ── 背面（north：完全无五官，展现背影/发冠/披风/尾羽/双垂灵冠）绘制 ──
function drawBodyNorth(L, P, extra = 0) {
  const { robe, trim, app } = P;
  const top = 46;
  for (let y = top; y < S; y++) {
    const t = y - top, hw = bodyHW(t, extra);
    for (let x = 32 - hw; x <= 31 + hw; x++) {
      const ex = x - AX, ax = Math.abs(ex);
      let c = robe.b;
      if (t <= 1 && ax > 5) c = robe.hi;
      else if (t <= 3 && ax > 6) c = robe.lt;
      if (ex > hw - 2.5) c = robe.dk;
      else if (ex > hw - 5) c = robe.md;
      else if (ex < -hw + 2) c = robe.md;
      // 背面中脊缝与肩胛衣褶
      if (x === 31 || x === 32) c = x === 31 ? robe.md : robe.dk;
      if (t > 5 && Math.abs(ax - (hw - 7)) < 0.6) c = ex > 0 ? robe.dk : robe.md;
      L.p(x, y, c, 1, T_CLOTH);
    }
  }
  // 后领包边（高领围脖，完全不同于正面交领开襟）
  for (let y = top - 2; y <= top + 1; y++) {
    const hw = 7 + (y - (top - 2));
    for (let x = Math.ceil(AX - hw); x <= Math.floor(AX + hw); x++) {
      L.p(x, y, y === top - 2 ? trim.hi : (x > AX + 2 ? trim.md : trim.b), 1, T_CLOTH);
    }
  }
  // 背面肩头云纹暗绣
  if (app.robeColor === 'inkgold' || app.robeColor === 'star_marshal' || app.hairStyle === 'crown') {
    for (const [dx, dy] of [[0, 0], [1, -1], [2, -1], [3, 0], [2, 1]]) L.s(22 + dx, 54 + dy, trim.b, 0.78, T_ACC);
  }
}

function drawCustomPortraitNorth(L, F, P) {
  const { app, isFem, ecDef, rcDef, hair, sk, robe, trim, iron, cape, bronze, tigerFur, horn, porcelain, jiouIris } = P;
  const lin = app.lineage;
  const isXuanjia = lin === 'xuanjia';
  const isKunlun = lin === 'juxiong';
  const isJiou = lin === 'jiou';
  const isLingyu = lin === 'lingyu';
  const faceSk = isJiou ? porcelain : sk;
  const hasOrganicHair = app.hairStyle !== 'shaved';

  // 1) 背后流云披帛
  if (app.accessory === 'ribbon' || isLingyu) {
    const rHi = isLingyu ? '#e8fffb' : mix(rcDef.trim, '#ffffff', 0.45);
    const rMd = isLingyu ? '#7ef2e2' : mix(rcDef.trim, '#d8d0ff', 0.25);
    for (let x = 2; x < S - 2; x++) {
      const y = 46 - 9.5 * Math.sin(Math.PI * (x - 2) / 59) + Math.sin(x * 0.28) * 1.2;
      L.p(x, y, rHi, 0.92, T_ACC); L.p(x, y + 1, rMd, 0.88, T_ACC);
    }
  }

  // 2) 后颈与后背身躯
  for (let y = 37; y <= 48; y++) for (let x = isKunlun ? 26 : 27; x <= (isKunlun ? 37 : 36); x++) L.p(x, y, x >= 34 ? faceSk.dk : faceSk.b, 1, T_NECK);
  drawBodyNorth(L, P, isKunlun ? 3 : 0);

  if (isXuanjia) {
    for (let y = 45; y < S; y++) {
      const t = y - 45, hw = 18 + t * 0.6;
      for (let x = Math.ceil(AX - hw); x <= Math.floor(AX + hw); x++) {
        const ex = x - AX, pleat = Math.sin(ex * (0.48 - t * 0.005));
        L.p(x, y, Math.abs(ex) > hw - 1.5 ? GOLD.md : (pleat < -0.58 ? cape.dk : (pleat < -0.1 ? cape.md : cape.b)), 1, T_CLOTH);
      }
    }
    for (let y = 43; y <= 47; y++) {
      const hw = 13 + (y - 43) * 1.4;
      for (let x = Math.ceil(AX - hw); x <= Math.floor(AX + hw); x++) L.p(x, y, y === 43 ? cape.lt : (x > AX + 4 ? cape.dk : cape.b), 1, T_CLOTH);
    }
  } else if (app.hairStyle === 'helm' && !isKunlun) {
    pauldrons(L, iron, { dx: 19, top: 49, rx: 9.5, ry: 4.8 });
  }
  if (isKunlun) drawCustomKunlunMantle(L, P, 'north');
  if (app.accessory === 'lotus') {
    L.p(31, 46, '#e01e3c', 1, T_ACC); L.p(32, 46, '#ff6a76', 1, T_ACC);
    L.p(31, 47, '#b01030', 1, T_ACC); L.p(32, 47, '#e01e3c', 1, T_ACC);
  }
  if (app.accessory === 'scarf') {
    const SC = ramp('#282e3b', '#080a10', '#8c99b0');
    for (let y = 43; y <= 49; y++) {
      const hw = 10 + (y - 43) * 0.7;
      for (let x = Math.ceil(AX - hw); x <= Math.floor(AX + hw); x++) L.p(x, y, y === 46 ? mix(SC.b, rcDef.trim, 0.45) : (x > AX + 3 ? SC.dk : SC.b), 1, T_ACC);
    }
    for (let y = 49; y <= 60; y++) {
      L.rect(27, y, 3, 1, y % 4 === 0 ? SC.md : SC.b, 1, T_ACC);
      L.rect(34, y, 3, 1, y % 4 === 0 ? SC.dk : SC.md, 1, T_ACC);
    }
  }

  // 3) 后脑颅廓（无任何五官！）
  if (lin !== 'fox_yaoxiu' && lin !== 'tiger_yaoxiu') {
    drawEars(L, { eye: 29, w: 11 }, faceSk);
    if (app.accessory === 'monocle') {
      L.p(19, 31, GOLD.hi, 1, T_ACC); L.p(19, 32, GOLD.b, 1, T_ACC); L.p(20, 33, GOLD.md, 0.9, T_ACC);
    }
  }
  if (app.hairStyle === 'shaved') {
    L.ell(AX, 26, 11.2, 13.8, (x, y, u, v) => (u < -0.45 && v < 0.1 ? faceSk.hi : u > 0.45 ? faceSk.md : faceSk.b), 1, T_SKIN);
  }

  // 4) 背面满铺头发与 12 种发冠
  if (app.hairStyle === 'hood_cowl') {
    for (let y = 9; y <= 52; y++) {
      let hw;
      if (y < 25) hw = Math.round(17.5 * Math.sqrt(Math.max(0.08, 1 - ((25 - y) / 16.4) ** 2)));
      else if (y <= 40) hw = 17;
      else { const k = (y - 40) / 12; hw = Math.max(4, Math.round(17 * Math.sqrt(Math.max(0.04, 1 - k * k * 0.92)))); }
      for (let x = Math.ceil(AX - hw); x <= Math.floor(AX + hw); x++) {
        const ex = x - AX, fold = Math.sin(ex * 0.5);
        let c = robe.b;
        if (ex < -hw + 2.5 || y < 13) c = robe.lt;
        else if (ex > hw - 2.5) c = robe.dk;
        else if (fold < -0.6) c = robe.dk;
        else if (fold < -0.1) c = robe.md;
        if (y >= 50 || (y >= 42 && Math.abs(ex) > hw - 1.3)) c = GOLD.b;
        L.p(x, y, c, 1, T_CLOTH);
      }
    }
  } else {
    if (hasOrganicHair) {
      const isLong = app.hairStyle === 'long_loose' || app.hairStyle === 'crown' || app.hairStyle === 'feather_crest';
      const backEnd = isLong ? 63 : (app.hairStyle === 'goggles' ? 40 : (isFem ? 46 : 41));
      hairBack(L, hair, longHair(13.2, isLong ? 0.16 : 0.04, backEnd, 11));
      for (let x = 21; x <= 42; x++) {
        const nx = (x - AX) / 12, y = Math.round(18 + nx * nx * 3);
        if (x % 4 !== 0) L.p(x, y, hair.hi, 0.85, T_HAIRF);
      }
    }

    if (isLingyu) {
      drawCustomLingyuPlumes(L, F, P, 'north');
    } else if (isJiou && app.hairStyle !== 'bamboo_hat') {
      gear(L, 41, 19, 3.0, bronze, 8, 1, T_ACC, 0.2); L.p(41, 19, '#7ff8ee', 1, T_ACC);
    } else if (lin === 'fox_yaoxiu' && app.hairStyle !== 'bamboo_hat') {
      for (const side of [-1, 1]) for (let i = 0; i <= 11; i++) {
        const y = 17 - i, cx = AX + side * (8.5 + i * 0.45), w = Math.max(0.6, (1 - i / 12.2) * 3.8);
        for (let dx = -w; dx <= w; dx++) L.p(Math.round(cx + dx), y, i >= 9 ? hair.dk : (dx * side < 0 ? hair.lt : hair.b), 1, T_ACC);
      }
    } else if (lin === 'tiger_yaoxiu' && app.hairStyle !== 'bamboo_hat') {
      const st = darken(tigerFur.xd, 0.45);
      for (const side of [-1, 1]) L.ell(AX + side * 10.5, 13, 3.8, 3.6, (x, y, u, v) => (Math.abs(v) < 0.25 ? st : (u < 0 ? tigerFur.lt : tigerFur.dk)), 1, T_ACC);
    } else if (lin === 'dragon_born' && app.hairStyle !== 'bamboo_hat') {
      for (const side of [-1, 1]) {
        const bx = AX + side * 7.8;
        L.ell(bx, 15.5, 2.2, 1.4, GOLD.md, 1, T_ACC);
        for (let i = 0; i <= 12; i++) {
          const t = i / 12, x = bx + side * (t * 8.5 + Math.sin(t * Math.PI) * 2.2), y = 14.5 - i * 0.95, w = Math.max(0.6, (1 - t * 0.72) * 1.9);
          for (let d = -w; d <= w; d++) L.p(x + d, y, d < 0 ? horn.lt : horn.md, 1, T_ACC);
        }
      }
    }

    if (app.hairStyle === 'bamboo_hat') {
      drawBambooHatCone(L, P, 'north');
    } else if (app.hairStyle === 'feather_crest') {
      drawFeatherCrest(L, F, P, 'north');
    } else if (app.hairStyle === 'ponytail') {
      L.rect(28, 13, 8, 3, '#3fae86', 1, T_ACC);
      L.line(22, 14, 41, 11, JADE.b, 1, T_ACC); L.p(42, 11, '#ffffff', 1, T_ACC);
      for (let y = 15; y <= 60; y++) {
        const k = (y - 15) / 45, hw = 5.6 + Math.sin(k * Math.PI) * 3.2 - k * 2.4, sway = Math.sin(k * 3.2) * 1.5;
        for (let x = Math.round(AX + sway - hw); x <= Math.round(AX + sway + hw); x++) {
          const ex = x - (AX + sway);
          L.p(x, y, y === 20 && Math.abs(ex) < hw * 0.7 ? hair.hi : (ex < -hw + 2 ? hair.lt : (ex > hw - 2 ? hair.dk : hair.b)), 1, T_HAIRF);
        }
      }
    } else if (app.hairStyle === 'bun') {
      L.ell(AX, 13, 5.4, 4.4, (x, y, u, v) => (v < -0.35 ? hair.hi : (u > 0.35 ? hair.dk : hair.b)), 1, T_HAIRF);
      L.line(21, 14, 42, 11, '#a8743a', 1, T_ACC); L.p(20, 14, '#f4e4bc', 1, T_ACC); L.p(43, 11, JADE.lt, 1, T_ACC);
    } else if (app.hairStyle === 'crown') {
      L.ell(AX, 11, 5.2, 3.8, hair.b, 1, T_HAIRF);
      for (let y = 5; y <= 11; y++) for (let x = 28; x <= 35; x++) L.p(x, y, y === 5 ? JADE.hi : (x > 33 ? JADE.dk : JADE.b), 1, T_ACC);
      L.line(21, 9, 42, 9, GOLD.b, 1, T_ACC);
    } else if (app.hairStyle === 'twin_buns') {
      for (const side of [-1, 1]) {
        const cx = AX + side * 14;
        L.ell(cx, 14, 4.6, 4.8, (x, y, u, v) => (u * u + v * v < 0.22 ? hair.xd : (u + v < -0.3 ? hair.hi : hair.b)), 1, T_HAIRF);
        const rx = Math.round(cx - side * 2);
        L.rect(rx - 1, 18, 3, 2, trim.hi, 1, T_ACC);
        for (let i = 0; i < 12; i++) L.p(rx + side * (i * 0.15), 20 + i, i % 2 ? trim.b : trim.md, 1, T_ACC);
      }
    } else if (app.hairStyle === 'goggles') {
      for (let x = 19; x <= 44; x++) { L.p(x, 18, '#6a4a30', 1, T_ACC); L.p(x, 19, '#3e2818', 1, T_ACC); }
      L.rect(29, 17, 6, 4, bronze.b, 1, T_ACC); L.rect(30, 18, 4, 2, bronze.hi, 1, T_ACC);
    } else if (app.hairStyle === 'helm') {
      const RED = ramp('#b0242c', '#2a0408', '#ffa080');
      for (let x = 27; x <= 36; x++) { L.p(x, 10, iron.hi, 1, T_ACC); L.p(x, 11, iron.md, 1, T_ACC); }
      L.rect(30, 5, 4, 4, RED.b, 1, T_ACC);
      for (let x = 19; x <= 44; x++) { L.p(x, 19, RED.lt, 1, T_ACC); L.p(x, 20, RED.b, 1, T_ACC); L.p(x, 21, RED.dk, 1, T_ACC); }
      L.rect(30, 19, 4, 3, RED.hi, 1, T_ACC);
      for (let i = 0; i < 18; i++) {
        L.p(29 - i * 0.25 + Math.sin(i * 0.4) * 1.1, 22 + i, RED.b, 1, T_ACC);
        L.p(34 + i * 0.25 + Math.sin(i * 0.4 + 1) * 1.1, 22 + i, RED.md, 1, T_ACC);
      }
    } else if (app.hairStyle === 'braid_band') {
      for (let x = 19; x <= 44; x++) { L.p(x, 18, trim.b, 1, T_ACC); L.p(x, 19, trim.md, 1, T_ACC); }
      L.rect(30, 17, 4, 3, trim.hi, 1, T_ACC);
      drawBraidSegment(L, hair, AX, 19, 40, 4.4);
    } else if (app.hairStyle === 'long_loose') {
      for (let x = 20; x <= 43; x++) { L.p(x, 21, trim.b, 1, T_ACC); L.p(x, 22, trim.md, 1, T_ACC); }
      L.rect(30, 20, 4, 3, GOLD.hi, 1, T_ACC);
    }
  }

  // 5) 背面灵裔尾羽 / 天工八卦背炉星环
  if (isJiou) {
    gear(L, AX, 55, 4.6, bronze, 8, 1, T_ACC, 0.2);
    L.ell(AX, 55, 3.0, 3.0, '#10242c', 1, T_ACC);
    L.ell(AX, 55, 2.3, 2.3, jiouIris, 1, T_ACC);
    L.ell(AX, 55, 1.1, 1.1, '#d8fffb', 1, T_ACC);
    L.p(31, 54, '#ffffff', 1, T_ACC);
    glow(F, AX, 55, 5.2, ecDef.glint, 0.38);
  } else if (lin === 'fox_yaoxiu') {
    drawFoxTail(L, P, [[31, 62], [36, 59], [41, 55], [44, 49], [43, 43], [38, 39], [33, 40]], 6.8, 4.2);
  } else if (lin === 'tiger_yaoxiu') {
    drawTigerTail(L, P, [[31, 62], [37, 60], [42, 56], [45, 51], [44, 46], [39, 44]], 3.6, 2.5);
  } else if (lin === 'dragon_born') {
    drawDragonTail(L, P, [[31, 62], [38, 59], [43, 54], [45, 49], [42, 44], [37, 43]], 3.8, 2.2);
  }
}

function drawCustomDisciplePortrait(L, F, rawApp, dir = 'south') {
  const P = buildCustomPortraitPalettes(rawApp);
  const d = normalizePortraitDir(dir);
  if (d === 'north') {
    drawCustomPortraitNorth(L, F, P);
  } else if (d === 'east' || d === 'west') {
    drawCustomPortraitEast(L, F, P);
  } else {
    drawCustomPortraitSouth(L, F, P);
  }
}

const figurePortraits = new Map([
  ...['taixu_fairy','lin_shuang','shen_wanshan'].map(k => [k,companionPerson(k)]),
  ...['su_qingqiu','chen_mobai','gu_changfeng'].map(k => [k,founderPerson(k)]),
]);

function resolveKey(key) {
  if (typeof key === 'string' && key.startsWith('app:')) {
    const parsed = decodeAppearancePortraitKey(key);
    if (parsed) return encodeAppearancePortraitKey(parsed);
  }
  if (key && PORTRAITS[key]) return key;
  const alias = { qingqiu: 'su_qingqiu', su: 'su_qingqiu', fairy: 'taixu_fairy', yunmiao: 'taixu_fairy', linshuang: 'lin_shuang', merchant: 'shen_wanshan', shen: 'shen_wanshan', chen: 'chen_mobai', scholar: 'chen_mobai', gu: 'gu_changfeng', general: 'gu_changfeng', soldier: 'gu_changfeng', boss: 'boss_lord', lord: 'boss_lord', city_lord: 'boss_lord', daoist: 'elder', old: 'elder',
    sword: 'dugu_lingxiao', xuantian: 'dugu_lingxiao', dugu: 'dugu_lingxiao', mojia: 'mo_hengtian', mo: 'mo_hengtian', corp: 'huo_tieshan', chiyan: 'huo_tieshan', huo: 'huo_tieshan',
    undead: 'minggu_laozu', baigu: 'minggu_laozu', minggu: 'minggu_laozu', tianting: 'taiyi_zero', cybertianting: 'taiyi_zero', taiyi: 'taiyi_zero', qingyun: 'shen_wanshan',
    veteran: 'pass_veteran', pass_commander: 'pass_veteran', qin_zhenshan: 'pass_veteran', old_general: 'pass_veteran', south_pass: 'pass_veteran', '秦镇山': 'pass_veteran', '守关老将': 'pass_veteran',
    envoy: 'mountain_envoy', guardian: 'mountain_envoy', guardian_envoy: 'mountain_envoy', huixiu: 'mountain_envoy', salamander: 'mountain_envoy',
    guardian_spring_salamander: 'mountain_envoy', guardian_frost_stag: 'mountain_envoy', guardian_furnace_rhino: 'mountain_envoy', guardian_hundred_eye: 'mountain_envoy',
    '山灵使者': 'mountain_envoy', '洄岫': 'mountain_envoy', '洄岫灵使': 'mountain_envoy' };
  if (key && Object.hasOwn(alias, key)) return alias[key];
  return key === 'player' ? 'player' : 'su_qingqiu';
}

/** 渲染 64×64 立绘为 RGBA 像素（纯计算，无需 DOM，支持四方向 south/east/north/west）。 */
export function renderPortraitRGBA(key, dir = 'south') {
  const k = resolveKey(key);
  const d = normalizePortraitDir(dir);
  const customApp = decodeAppearancePortraitKey(k);
  const rnd = mulberry(hashStr(k));
  const B = new Layer(), C = new Layer(), F = new Layer();
  if (customApp) {
    const rcDef = getAppearanceLookup(APPEARANCE_SCHEMA.robeColors, customApp.robeColor);
    const customBg = {
      sky: rcDef.bgSky,
      halo: [rcDef.rim, 0.28, 25],
      far: mix(rcDef.bgSky[1], '#0e141c', 0.35),
      near: mix(rcDef.bgSky[0], '#06080c', 0.45),
      mist: mix(rcDef.bgSky[2], '#eef4f8', 0.32),
      particles: customApp.robeColor === 'crimson' ? 'embers'
        : ((customApp.robeColor === 'violet' || customApp.robeColor === 'star_marshal' || customApp.lineage === 'lingyu' || customApp.lineage === 'jiou') ? 'stars' : 'leaves'),
      pc: rcDef.rim,
      count: 10,
    };
    drawBg(B, customBg, rnd);
    drawCustomDisciplePortrait(C, F, customApp, d);
    if (d === 'west') {
      C.flipX();
      F.flipX();
    }
    finishChar(C, rcDef.rim, 0.34);
  } else {
    const def = PORTRAITS[k];
    drawBg(B, def.bg, rnd);
    def.draw(C, F, rnd);
    if (d === 'west') {
      C.flipX();
      F.flipX();
    }
    finishChar(C, def.rim, def.rimA);
  }
  B.over(C);
  B.over(F);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dist = Math.hypot((x - AX) / 32, (y - AX) / 32);
    if (dist > 0.95) { const q = Math.floor((dist - 0.95) * 5 * 4 + bayer(x, y)) / 4; if (q > 0) B.p(x, y, '#0a0608', Math.min(0.55, q * 0.35)); }
  }
  const out = new Uint8ClampedArray(S * S * 4);
  for (let i = 0; i < S * S; i++) {
    out[i * 4] = B.d[i * 4]; out[i * 4 + 1] = B.d[i * 4 + 1]; out[i * 4 + 2] = B.d[i * 4 + 2]; out[i * 4 + 3] = 255;
  }
  return out;
}

const _canvasCache = new Map();
const _urlCache = new Map();
const MAX_CUSTOM_PORTRAIT_CACHE = 480;

function _evictOldCustomCache(map) {
  let customCount = 0;
  for (const existingKey of map.keys()) {
    if (existingKey.startsWith('app:')) customCount++;
  }
  if (customCount <= MAX_CUSTOM_PORTRAIT_CACHE) return;
  for (const existingKey of map.keys()) {
    if (existingKey.startsWith('app:')) {
      map.delete(existingKey);
      customCount--;
      if (customCount <= MAX_CUSTOM_PORTRAIT_CACHE) break;
    }
  }
}

/** 获取立绘离屏 64×64 canvas（缓存，按 `${k}:${dir}` 索引）。 */
export function getPortraitCanvas(key, dir = 'south') {
  const k = resolveKey(key);
  const d = normalizePortraitDir(dir);
  const ck = `${k}:${d}`;
  if (_canvasCache.has(ck)) return _canvasCache.get(ck);
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = S; cv.height = S;
  const ctx = cv.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  try {
    ctx.putImageData(new ImageData(renderPortraitRGBA(k, d), S, S), 0, 0);
  } catch (e) {
    console.warn('[portraits] render failed', ck, e);
    ctx.fillStyle = '#2a1a10'; ctx.fillRect(0, 0, S, S);
  }
  _canvasCache.set(ck, cv);
  _evictOldCustomCache(_canvasCache);
  return cv;
}

/** 获取立绘 PNG dataURL（缓存，未知 key 回退到 su_qingqiu）。 */
export function getPortraitDataUrl(key, dir = 'south') {
  const k = resolveKey(key);
  const d = normalizePortraitDir(dir);
  const ck = `${k}:${d}`;
  if (_urlCache.has(ck)) return _urlCache.get(ck);
  const figure = figurePortraits.get(k);
  const cv = figure ? getCharacterPortraitCanvas(figure, { dir:d }) : getPortraitCanvas(k, d);
  if (!cv) return '';
  const url = cv.toDataURL('image/png');
  _urlCache.set(ck, url);
  _evictOldCustomCache(_urlCache);
  return url;
}

/** 预热全部立绘缓存。 */
export function preloadPortraits() { PORTRAIT_KEYS.forEach(k => getPortraitDataUrl(k)); }

// ───────────────────────── 64×64 灵动微表情动画引擎 ─────────────────────────
export const PORTRAIT_MOODS = ['neutral', 'joy', 'sad', 'angry', 'battle', 'blush'];

const PORTRAIT_ANIM_SPEC = {
  player:        { skin: SKIN.warm, lash: '#100c1c', brow: '#090a14', eyeY: 29, mouthY: 38, eyeType: 'male' },
  su_qingqiu:    { skin: SKIN.fair, lash: '#1a1222', brow: '#3a3044', eyeY: 29, mouthY: 38, eyeType: 'fem' },
  taixu_fairy:   { skin: SKIN.fair, lash: '#2a1438', brow: '#64588a', eyeY: 29, mouthY: 38, eyeType: 'fem' },
  lin_shuang:    { skin: SKIN.fair, lash: '#1a1018', brow: '#38344a', eyeY: 29, mouthY: 38, eyeType: 'fem' },
  shen_wanshan:  { skin: SKIN.warm, lash: '#2a1410', brow: '#1e161a', eyeY: 30, mouthY: 41, eyeType: 'smile' },
  chen_mobai:    { skin: SKIN.warm, lash: '#1a1014', brow: '#1e161c', eyeY: 29, mouthY: 38, eyeType: 'male' },
  gu_changfeng:  { skin: SKIN.tan,  lash: '#0c0a10', brow: '#100e16', eyeY: 29, mouthY: 38, eyeType: 'sharp' },
  elder:         { skin: SKIN.rosy, lash: '#3a2622', brow: '#eeeef2', eyeY: 29, mouthY: 38, eyeType: 'kind', hasBeard: true },
  boss_lord:     { skin: SKIN.pale, lash: '#0a0408', brow: '#0a0610', eyeY: 29, mouthY: 38, eyeType: 'slit', glowEye: '#ff3a26' },
  dugu_lingxiao: { skin: SKIN.fair, lash: '#14203c', brow: '#384e78', eyeY: 29, mouthY: 38, eyeType: 'sharp' },
  mo_hengtian:   { skin: SKIN.warm, lash: '#1a1210', brow: '#585254', eyeY: 29, mouthY: 39, eyeType: 'male', monocleRight: true },
  huo_tieshan:   { skin: SKIN.tan,  lash: '#1a1010', brow: '#5a5a64', eyeY: 29, mouthY: 39, eyeType: 'sharp', cyberLeftEye: true, hasCigar: true },
  minggu_laozu:  { skin: { hi: '#e2e8da', b: '#c6cebe', md: '#99a292', dk: '#5e6658', blush: '#7a5a8a' }, lash: '#0a0410', brow: '#2a1a36', eyeY: 29, mouthY: 38, eyeType: 'slit', glowEye: '#5effa8' },
  taiyi_zero:    { skin: { hi: '#fff0b0', b: '#e8b840', md: '#b47820', dk: '#78440e', blush: '#ffd060' }, lash: '#78440e', brow: '#78440e', eyeY: 29, mouthY: 39, isMask: true },
  pass_veteran:  { skin: SKIN.tan,  lash: '#120c0e', brow: '#4c5260', eyeY: 29, mouthY: 39, eyeType: 'sharp' },
  mountain_envoy:{ skin: SKIN.fair, lash: '#0f202c', brow: '#227470', eyeY: 29, mouthY: 38, eyeType: 'fem', glowEye: '#40e8d0' },
};

function normalizeMood(raw) {
  if (!raw || typeof raw !== 'string') return null;
  const s = raw.trim().toLowerCase();
  if (PORTRAIT_MOODS.includes(s)) return s;
  const map = {
    happy: 'joy', smile: 'joy', cheerful: 'joy', festive: 'joy',
    cry: 'sad', sorrow: 'sad', melancholy: 'sad', mourn: 'sad',
    mad: 'angry', rage: 'angry', furious: 'angry', hostile: 'angry',
    combat: 'battle', fight: 'battle', fierce: 'battle', war: 'battle', serious: 'battle',
    shy: 'blush', love: 'blush', romance: 'blush', affectionate: 'blush',
  };
  return Object.hasOwn(map, s) ? map[s] : null;
}

/** 根据显式情感标签或中文修仙对话语境自动推断 5 种动态微表情（neutral/joy/sad/angry/battle/blush）。 */
export function detectPortraitMood(text, opts = {}) {
  const explicit = normalizeMood(opts?.emotion || opts?.mood || opts?.expression);
  if (explicit) return explicit;
  const t = String(text || '');
  const title = String(opts?.title || '') + ' ' + String(opts?.actBadge || '');
  const full = `${title} ${t}`;

  // 1. 桃花微醺红晕（道侣/仙侣/心动/耳尖红/同心结）
  if (/眼眶泛红|耳尖.{0,4}红|红透|微醺|害羞|脸红|心动|道侣|仙侣|额头抵在|勾住你的小指|桃花为媒|同心结|青丝同心|与君余生|寸步不离|共赴往后余生|红了眼眶/.test(full)) {
    return 'blush';
  }
  // 2. 剑眉怒纹（斥责/敌意/挑衅/暴怒）
  if (/放肆|狂妄|找死|休想|滚开|可恶|背叛|震怒|血债|挑衅|肥羊|灭门|敢尔|大逆不道|受死/.test(full)) {
    return 'angry';
  }
  // 3. 凌厉战意金瞳（剑舞/出鞘/论剑/决战/血月/斩妖）
  if (/秋水出鞘|剑舞|剑锋|论剑|切磋|一决高下|战意|迎战|血月|总攻|攻城|斩碎|胆寒|破界|星主|杀敌|讨伐|拔剑|三百回合|超频|出鞘/.test(full)) {
    return 'battle';
  }
  // 4. 垂眉微泪光（追忆旧世废墟/孤守/寂寞/遗憾/逝去）
  if (/躲了三十七天|不敢出声|崩塌那夜|万木俱焚|旧世已灭|孤守|寂寞|哭了|遗憾|难过|悲伤|逝去|灰烬里|残骸|失速脱轨|没能等到|叹了口气/.test(full)) {
    return 'sad';
  }
  // 5. 弯眼笑意与绯红（欢笑/丰收/佳节/团圆/喝彩/喜气）
  if (opts?.festivalTheme || /哈哈|笑了|欢颜|笑语|笑得|丰收|喜气|团圆|干杯|痛快|恭贺|拜早年|好彩头|吉运|笑意|满仓|长明灯已点亮|点灯/.test(full)) {
    return 'joy';
  }
  return 'neutral';
}

function px(ctx, x, y, color, a = 1) {
  if (!color || a <= 0) return;
  const ix = Math.round(x), iy = Math.round(y);
  if (ix < 0 || iy < 0 || ix >= S || iy >= S) return;
  ctx.globalAlpha = a;
  ctx.fillStyle = color;
  ctx.fillRect(ix, iy, 1, 1);
}
function pxSym(ctx, x, y, color, a = 1) {
  px(ctx, x, y, color, a);
  px(ctx, 63 - x, y, color, a);
}
function fillSkinRect(ctx, x0, y0, w, h, sk, mirror = true) {
  const paint = (rx, ry) => {
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const xx = rx + i;
      const col = xx >= 40 ? sk.md : sk.b;
      px(ctx, xx, ry + j, col, 1);
    }
  };
  paint(x0, y0);
  if (mirror) paint(64 - x0 - w, y0);
}
function redrawMoMonocle(ctx, dy = 0) {
  const BR = ramp('#c08a3a', '#3a1a08', '#fff0c0');
  const cx = 36.5, cy = 30.5 + dy;
  for (let y = Math.floor(cy - 4); y <= Math.ceil(cy + 4); y++) {
    for (let x = Math.floor(cx - 4); x <= Math.ceil(cx + 4); x++) {
      const u = (x - cx) / 3.9, v = (y - cy) / 3.7, r = u * u + v * v;
      if (r > 1) continue;
      if (r > 0.6) px(ctx, x, y, u + v < -0.4 ? BR.hi : u + v > 0.5 ? BR.dk : BR.b, 1);
      else px(ctx, x, y, '#7ff0ff', 0.22);
    }
  }
  px(ctx, 35, 29 + dy, '#ffffff', 0.95);
  px(ctx, 41, 30 + dy, BR.hi, 1);
  px(ctx, 41, 31 + dy, BR.dk, 1);
}

function redrawMohistMonocleOverlay(ctx, dy = 0) {
  // 墨家铜镜动态动画覆层（圆形青铜单镜，与墨衡天同源）
  redrawMoMonocle(ctx, dy);
}

/**
 * 将 64×64 灵动微表情动画帧绘制到指定 2D Canvas 上下文（零污染底层缓存）。
 * @param {CanvasRenderingContext2D} ctx
 * @param {string} key 立绘 key
 * @param {{ mood?: string, blink?: number, talkPhase?: number, breath?: number, time?: number, lowFx?: boolean, dir?: string }} [anim]
 */
export function renderPortraitFrame(ctx, key, anim = {}) {
  if (!ctx) return;
  // 门人和城镇人物用本人外观。眨眼、口型先于发丝、胡须和面甲绘制，
  // 避免旧模板重画五官，或把嘴唇画到面甲上。
  const k = resolveKey(key);
  const character = anim.character || figurePortraits.get(k);
  if (character) {
    const image = getCharacterPortraitCanvas(character, { dir: anim.dir || 'south', animation: anim });
    if (image) {
      const w = ctx.canvas?.width || image.width;
      const h = ctx.canvas?.height || image.height;
      const lift = !anim.lowFx && Math.sin((anim.time || 0) * 2.05) > 0.55 ? 1 : 0;
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(image, 0, -lift, w, h);
      if (lift) ctx.drawImage(image, 0, image.height - 1, image.width, 1, 0, h - 1, w, 1);
      ctx.restore();
      return;
    }
  }
  const dir = normalizePortraitDir(anim.dir || 'south');
  const base = getPortraitCanvas(k, dir);
  if (!base) return;
  const customApp = decodeAppearancePortraitKey(k);
  let spec = PORTRAIT_ANIM_SPEC[k];
  if (!spec && customApp) {
    const P = buildCustomPortraitPalettes(customApp);
    const lin = customApp.lineage;
    const isFem = customApp.gender === 'female';
    if (lin === 'xuanjia') {
      spec = {
        skin: P.sk,
        lash: '#100c1c',
        brow: P.hair.xd,
        eyeY: 29,
        mouthY: 38,
        eyeType: 'sharp',
        hasBeard: true, // 半面甲覆盖口部，保持玄铁雕面完整
        mohistMonocleRight: customApp.accessory === 'monocle',
        ecDef: P.ecDef,
      };
    } else if (lin === 'jiou') {
      spec = {
        skin: P.porcelain,
        lash: isFem ? '#1a1222' : '#100c1c',
        brow: P.hair.dk,
        eyeY: 29,
        mouthY: 38,
        eyeType: customApp.eyeStyle === 'sharp' ? 'sharp' : (customApp.eyeStyle === 'kind' ? 'kind' : (customApp.eyeStyle === 'smile' ? 'smile' : (isFem ? 'fem' : 'male'))),
        hasBeard: false,
        mohistMonocleRight: customApp.accessory === 'monocle',
        ecDef: P.ecDef,
      };
    } else {
      spec = {
        skin: P.sk,
        lash: isFem ? '#1a1222' : '#100c1c',
        brow: P.hair.dk,
        eyeY: 29,
        mouthY: 38,
        eyeType: customApp.eyeStyle === 'sharp' ? 'sharp' : (customApp.eyeStyle === 'kind' ? 'kind' : (customApp.eyeStyle === 'smile' ? 'smile' : (isFem ? 'fem' : 'male'))),
        hasBeard: customApp.accessory === 'beard',
        mohistMonocleRight: customApp.accessory === 'monocle',
        ecDef: P.ecDef,
      };
    }
  }
  if (!spec) spec = PORTRAIT_ANIM_SPEC.su_qingqiu;
  const sk = spec.skin;
  const mood = normalizeMood(anim.mood) || 'neutral';
  const blink = Number(anim.blink) || 0; // 0: 睁眼, 0.5: 半闭, 1: 闭眼
  const talk = Number(anim.talkPhase) || 0; // 0: 闭口, 1: 微张, 2: 张口
  const t = Number(anim.time) || 0;
  const lowFx = Boolean(anim.lowFx);

  // 1) 绘制基础 64×64 像素立绘 + 细腻 1px 呼吸起伏（胸肩先微抬，巅峰轻抬头部，无 1px 黑缝）
  const breath = Number.isFinite(anim.breath) ? anim.breath : Math.sin(t * 2.05);
  const chestUp = (!lowFx && breath > 0.38) ? 1 : 0;
  const headUp = (!lowFx && breath > 0.78) ? 1 : 0;
  const dy = -headUp;

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, S, S);
  // 背景与头颈
  ctx.drawImage(base, 0, 0, S, 46, 0, dy, S, 46);
  if (dy < 0) ctx.drawImage(base, 0, 0, S, 1, 0, 0, S, 1);
  // 颈部衔接带（防止 headUp 与 chestUp 相差 1px 时出现缝隙）
  ctx.drawImage(base, 0, 45, S, 2, 0, 45 - chestUp, S, 2);
  // 胸肩衣襟区
  ctx.drawImage(base, 0, 46, S, S - 46, 0, 46 - chestUp, S, S - 46);
  if (chestUp > 0) ctx.drawImage(base, 0, S - 1, S, 1, 0, S - 1, S, 1);

  // 非正面方向仅保留自然呼吸动画，避免正面五官叠加错位
  if (dir !== 'south') {
    ctx.restore();
    return;
  }

  const E = spec.eyeY + dy;
  const my = spec.mouthY + dy;

  // 2a) 太一零号（全息帝尊面具）专属动态视窗
  if (spec.isMask) {
    const pulse = 0.55 + 0.45 * Math.sin(t * 5.2);
    if (blink >= 0.8) {
      for (let x = 23; x <= 29; x++) { pxSym(ctx, x, E + 1, sk.dk, 1); pxSym(ctx, x, E + 2, sk.md, 1); }
      for (let x = 24; x <= 28; x++) pxSym(ctx, x, E + 1, '#a8fcff', 0.9);
    } else if (mood === 'joy') {
      for (let x = 23; x <= 29; x++) { pxSym(ctx, x, E + 1, sk.dk, 0.9); pxSym(ctx, x, E + 2, sk.b, 0.9); }
      for (const [x, y] of [[24, E + 2], [25, E + 1], [26, E + 1], [27, E + 1], [28, E + 1], [29, E + 2]]) pxSym(ctx, x, y, '#7ffcff', 1);
    } else if (mood === 'battle' || mood === 'angry') {
      const col = mood === 'battle' ? '#ffe066' : '#ff5848';
      for (let x = 23; x <= 29; x++) pxSym(ctx, x, E + 1, col, 1);
      pxSym(ctx, 26, E + 1, '#ffffff', 1);
      pxSym(ctx, 27, E + 1, '#ffffff', 1);
      px(ctx, 31, 22 + dy, col, 1); px(ctx, 32, 22 + dy, col, 1);
    } else if (mood === 'sad') {
      pxSym(ctx, 25, E + 2, '#9ee8ff', 0.9); pxSym(ctx, 24, E + 3, '#5ff8ff', 0.55 + 0.35 * pulse);
    } else if (mood === 'blush') {
      for (let x = 23; x <= 27; x++) pxSym(ctx, x, E + 5, '#ff8eb0', 0.35);
      pxSym(ctx, 26, E + 1, '#ffffff', 1);
    }
    if (talk > 0) {
      const glowA = talk === 2 ? 0.95 : 0.65;
      for (let x = 30; x <= 33; x++) px(ctx, x, my, '#7ffcff', glowA);
      px(ctx, 31, 22 + dy, '#ffffff', glowA); px(ctx, 32, 22 + dy, '#ffffff', glowA);
      for (let y = 33; y <= 36; y++) pxSym(ctx, 25, y + dy, '#9ffeff', glowA);
    }
    ctx.restore();
    return;
  }

  // 2b) 天工偃甲旧式机关兼容（发光双目与胸核脉动）
  if (spec.isAutomaton) {
    const pulse = 0.6 + 0.4 * Math.sin(t * 4.8);
    const baseOpt = mood === 'battle' ? '#ffe066' : (mood === 'angry' ? '#ff5848' : (spec.opticCol || '#3f82dd'));
    const hiOpt = mood === 'battle' ? '#fff8c4' : (mood === 'angry' ? '#ffb8b0' : (spec.opticHi || '#bae6fd'));
    if (blink >= 0.8) {
      for (let y = E - 1; y <= E + 3; y++) for (let x = 23; x <= 29; x++) pxSym(ctx, x, y, '#141824', 1);
      for (let x = 24; x <= 28; x++) pxSym(ctx, x, E + 1, hiOpt, 0.85);
    } else if (mood === 'joy') {
      for (let y = E - 1; y <= E + 3; y++) for (let x = 23; x <= 29; x++) pxSym(ctx, x, y, '#141824', 1);
      for (const [x, y] of [[24, E + 2], [25, E + 1], [26, E + 1], [27, E + 1], [28, E + 2]]) pxSym(ctx, x, y, hiOpt, 1);
    } else if (mood === 'battle' || mood === 'angry') {
      for (let x = 24; x <= 28; x++) { pxSym(ctx, x, E, baseOpt, 1); pxSym(ctx, x, E + 1, hiOpt, 1); }
      pxSym(ctx, 26, E + 1, '#ffffff', 1);
    } else if (mood === 'blush') {
      for (let x = 23; x <= 27; x++) pxSym(ctx, x, E + 5, '#ff88b0', 0.42);
    }
    if (spec.mohistMonocleRight) redrawMohistMonocleOverlay(ctx, dy, spec.ecDef);
    if (talk > 0) {
      const a = talk === 2 ? 0.95 : 0.62;
      for (let x = 29; x <= 34; x++) px(ctx, x, my, hiOpt, a);
      px(ctx, 31, 54 - chestUp, '#ffffff', a);
      px(ctx, 32, 55 - chestUp, hiOpt, a * pulse);
    }
    ctx.restore();
    return;
  }

  // 3) 生物双眸：动态微表情 + 自然眨眼
  const skipLeft = Boolean(spec.cyberLeftEye);
  const paintEyeMask = (clearLeft, clearRight) => {
    if (clearLeft && !skipLeft) {
      fillSkinRect(ctx, 24, E, 6, 5, sk, false);
      if (spec.eyeType === 'fem') px(ctx, 23, E - 1, sk.b, 1);
    }
    if (clearRight) {
      fillSkinRect(ctx, 34, E, 6, 5, sk, false);
      if (spec.eyeType === 'fem') px(ctx, 40, E - 1, sk.md, 1);
    }
  };

  if (blink >= 0.85) {
    if (spec.eyeType === 'smile') {
      // 沈万山：原本已是笑眼，眨眼做亲切眯眼微动
      fillSkinRect(ctx, 23, E + 1, 7, 3, sk, true);
      for (const [x, y] of [[24, E + 2], [25, E + 1], [26, E + 1], [27, E + 1], [28, E + 2]]) pxSym(ctx, x, y, spec.lash, 1);
    } else {
      paintEyeMask(true, true);
      const drawClosed = (left) => {
        const pts = [[24, E + 2], [25, E + 3], [26, E + 3], [27, E + 3], [28, E + 3], [29, E + 2]];
        for (const [x, y] of pts) {
          const rx = left ? x : 63 - x;
          px(ctx, rx, y, spec.lash, 1);
          if (y === E + 3) px(ctx, rx, y - 1, sk.md, 0.55);
        }
      };
      if (!skipLeft) drawClosed(true);
      drawClosed(false);
    }
    if (skipLeft) {
      // 霍铁山左侧红光义眼眨眼时激光微暗脉冲
      px(ctx, 25, E + 1, '#9a1418', 1); px(ctx, 26, E + 1, '#ff4040', 0.85);
    }
  } else if (blink >= 0.35 && spec.eyeType !== 'smile') {
    // 25ms 半闭过渡帧，让眨眼如手绘逐帧般丝滑
    if (!skipLeft) {
      fillSkinRect(ctx, 24, E, 6, 2, sk, false);
      for (let x = 24; x <= 29; x++) px(ctx, x, E + 2, spec.lash, 1);
    }
    fillSkinRect(ctx, 34, E, 6, 2, sk, false);
    for (let x = 34; x <= 39; x++) px(ctx, x, E + 2, spec.lash, 1);
  } else {
    // 睁眼状态叠加 5 种动态微表情
    if (mood === 'joy') {
      if (spec.eyeType !== 'smile') {
        paintEyeMask(true, true);
        const arc = [[24, E + 2], [25, E + 1], [26, E + 1], [27, E + 1], [28, E + 1], [29, E + 2]];
        for (const [x, y] of arc) {
          if (!skipLeft) px(ctx, x, y, spec.lash, 1);
          px(ctx, 63 - x, y, spec.lash, 1);
        }
        // 笑眼卧蚕高光
        if (!skipLeft) { px(ctx, 25, E + 3, sk.hi, 0.7); px(ctx, 26, E + 3, sk.hi, 0.7); }
        px(ctx, 37, E + 3, sk.hi, 0.7); px(ctx, 38, E + 3, sk.hi, 0.7);
      }
      // 温暖笑意绯红
      for (const [x, y, a] of [[23, E + 5, 0.45], [24, E + 5, 0.6], [25, E + 5, 0.6], [26, E + 5, 0.45], [24, E + 6, 0.4], [25, E + 6, 0.4]]) {
        pxSym(ctx, x, y, sk.blush, a);
      }
      if (!lowFx) {
        const spA = 0.55 + 0.45 * Math.sin(t * 5.0);
        px(ctx, 13, 15 + dy, '#fff6c8', spA);
        px(ctx, 12, 15 + dy, '#ffd97d', spA * 0.65); px(ctx, 14, 15 + dy, '#ffd97d', spA * 0.65);
        px(ctx, 13, 14 + dy, '#ffd97d', spA * 0.65); px(ctx, 13, 16 + dy, '#ffd97d', spA * 0.65);
      }
    } else if (mood === 'sad') {
      // 垂眉微蹙（内抬外垂）
      const sadBrow = [[24, E - 3], [25, E - 3], [26, E - 4], [27, E - 4], [28, E - 5], [29, E - 5]];
      for (const [x, y] of sadBrow) pxSym(ctx, x, y, spec.brow, 0.85);
      // 眼眶微泪光 + 晶莹泪珠闪烁
      const tearPulse = 0.65 + 0.35 * Math.sin(t * 3.4);
      const tearPts = [[25, E + 3, '#c8f0ff', 0.85], [26, E + 3, '#ffffff', tearPulse], [27, E + 3, '#8ad8ff', 0.8], [28, E + 3, '#c8f0ff', 0.65]];
      for (const [x, y, col, a] of tearPts) {
        if (!skipLeft) px(ctx, x, y, col, a);
        px(ctx, 63 - x, y, col, a);
      }
      const dropY = E + 4 + (Math.floor(t * 1.4) % 2);
      if (!skipLeft) px(ctx, 24, dropY, '#dff8ff', 0.72 * tearPulse);
      px(ctx, 39, dropY, '#dff8ff', 0.72 * tearPulse);
    } else if (mood === 'angry') {
      // 剑眉怒纹 + 眉心折痕
      const angryBrow = [[23, E - 5], [24, E - 4], [25, E - 4], [26, E - 3], [27, E - 3], [28, E - 2], [29, E - 1]];
      for (const [x, y] of angryBrow) pxSym(ctx, x, y, spec.brow, 0.95);
      px(ctx, 30, E - 2, sk.md, 0.7); px(ctx, 33, E - 2, sk.md, 0.7);
      px(ctx, 31, E - 2, sk.dk, 0.75); px(ctx, 32, E - 2, sk.dk, 0.75);
      // 上眼睑压低 1px 显威压怒视
      if (spec.eyeType !== 'smile') {
        for (let x = 24; x <= 29; x++) {
          if (!skipLeft) px(ctx, x, E + 1, spec.lash, 0.92);
          px(ctx, 63 - x, E + 1, spec.lash, 0.92);
        }
      }
      // 额侧细腻像素怒纹（脉动微红金）
      if (!lowFx) {
        const va = 0.75 + 0.25 * Math.sin(t * 7.5);
        for (const [dx, dy2] of [[0, 0], [1, 1], [3, 0], [2, 1], [0, 3], [1, 2], [3, 3], [2, 2]]) {
          px(ctx, 13 + dx, 14 + dy + dy2, '#e83848', va);
        }
      }
    } else if (mood === 'battle') {
      // 凌厉剑眉 + 战意金瞳（双目泛起锐利金芒与星点高光）
      const battleBrow = [[23, E - 5], [24, E - 4], [25, E - 4], [26, E - 3], [27, E - 3], [28, E - 2], [29, E - 2]];
      for (const [x, y] of battleBrow) pxSym(ctx, x, y, spec.brow, 0.92);
      const aura = 0.7 + 0.3 * Math.sin(t * 6.5);
      if (spec.eyeType !== 'smile') {
        const paintGoldEye = (left) => {
          const sx = (x) => (left ? x : 63 - x);
          for (let x = 24; x <= 29; x++) px(ctx, sx(x), E, spec.lash, 0.95);
          px(ctx, sx(25), E + 1, '#ffd040', 0.95); px(ctx, sx(26), E + 1, '#fff6a8', 1); px(ctx, sx(27), E + 1, '#ffaa18', 0.95);
          px(ctx, sx(25), E + 2, '#ffaa18', 0.95); px(ctx, sx(26), E + 2, '#ffffff', 1); px(ctx, sx(27), E + 2, '#ffe066', 1);
          px(ctx, sx(26), E + 3, '#ffd040', 0.85); px(ctx, sx(27), E + 3, '#ff9810', 0.75);
          if (!lowFx) {
            px(ctx, sx(24), E + 2, '#ffe066', 0.45 * aura);
            px(ctx, sx(28), E + 2, '#ffe066', 0.45 * aura);
          }
        };
        if (!skipLeft) paintGoldEye(true);
        paintGoldEye(false);
      }
      // 飘升战意剑芒金星粒子
      if (!lowFx) {
        for (let i = 0; i < 3; i++) {
          const sy = ((54 - ((t * 24 + i * 19) % 44)) | 0);
          const sx = i === 0 ? 7 : i === 1 ? 56 : 11;
          px(ctx, sx, sy, i === 1 ? '#7ff4ff' : '#ffe066', 0.85);
          px(ctx, sx, sy + 1, i === 1 ? '#38bdf8' : '#ffaa22', 0.45);
        }
      }
    } else if (mood === 'blush') {
      // 桃花微醺红晕：双颊暖粉渐层 + 经典像素红晕斜纹 + 眸中星辉 + 飘落桃花瓣
      for (let y = E + 5; y <= E + 7; y++) {
        for (let x = 22; x <= 27; x++) {
          const edge = (x === 22 || x === 27 || y === E + 7);
          pxSym(ctx, x, y, '#ff6e8e', edge ? 0.28 : 0.48);
        }
      }
      // 经典 1px 斜线羞涩红晕纹 ///
      for (const [x, y] of [[23, E + 6], [24, E + 5], [25, E + 6], [26, E + 5]]) {
        pxSym(ctx, x, y, '#ff4c78', 0.68);
      }
      px(ctx, 31, E + 5, '#ff7a98', 0.32); px(ctx, 32, E + 5, '#ff7a98', 0.32);
      // 眸中水润星辉高光
      const starA = 0.72 + 0.28 * Math.sin(t * 4.2);
      if (spec.eyeType !== 'smile') {
        if (!skipLeft) { px(ctx, 25, E + 1, '#ffffff', 1); px(ctx, 28, E + 2, '#ffe4f2', starA); }
        px(ctx, 38, E + 1, '#ffffff', 1); px(ctx, 35, E + 2, '#ffe4f2', starA);
      }
      // 飘浮像素桃花瓣
      if (!lowFx) {
        const p1y = (6 + Math.floor((t * 7) % 36));
        const p1x = 9 + Math.round(Math.sin(t * 2.1) * 2);
        px(ctx, p1x, p1y, '#ffb3cc', 0.9); px(ctx, p1x + 1, p1y, '#ffe4f0', 0.85);
        const p2y = (14 + Math.floor((t * 5.5 + 18) % 34));
        const p2x = 53 + Math.round(Math.cos(t * 1.9) * 2);
        px(ctx, p2x, p2y, '#ff9ec2', 0.85); px(ctx, p2x - 1, p2y + 1, '#ffdce8', 0.8);
      }
    }
  }

  // 墨衡天右侧青铜单片镜 & 墨家铜镜覆层回绘（保证眨眼与微表情永不抹去镜框与镜片反光）
  if (spec.monocleRight) redrawMoMonocle(ctx, dy);
  if (spec.mohistMonocleRight) redrawMohistMonocleOverlay(ctx, dy);

  // 4) 台词口型动画与微表情嘴型
  const lipDk = mix(sk.dk, '#481020', 0.5);
  const mouthBg = spec.mouthSkin || sk.b;
  const mouthIn = k === 'minggu_laozu' ? '#3a2234' : '#7a2232';
  const mouthHi = k === 'minggu_laozu' ? '#6a4864' : '#c85868';
  if (spec.hasBeard) {
    // 天机老道：白须掩口，说话时胡须下方微露开口动效
    if (talk > 0) {
      px(ctx, 31, my, '#4a2626', talk === 2 ? 0.85 : 0.55);
      px(ctx, 32, my, '#4a2626', talk === 2 ? 0.85 : 0.55);
      if (talk === 2) { px(ctx, 31, my + 1, '#7a3a3a', 0.65); px(ctx, 32, my + 1, '#7a3a3a', 0.65); }
    }
  } else if (talk > 0) {
    // 打字机同步口型：先抹平局部嘴周肤色再绘微张/张口
    for (let x = 30; x <= 33; x++) { px(ctx, x, my, mouthBg, 1); px(ctx, x, my + 1, mouthBg, 1); }
    if (talk === 1) {
      px(ctx, 30, my, lipDk, 0.65); px(ctx, 33, my, lipDk, 0.65);
      px(ctx, 31, my, mouthIn, 0.95); px(ctx, 32, my, mouthIn, 0.95);
      px(ctx, 31, my + 1, mouthHi, 0.65); px(ctx, 32, my + 1, mouthHi, 0.65);
    } else {
      px(ctx, 30, my, lipDk, 0.85); px(ctx, 33, my, lipDk, 0.85);
      px(ctx, 31, my, mouthIn, 1); px(ctx, 32, my, mouthIn, 1);
      px(ctx, 31, my + 1, mouthHi, 0.92); px(ctx, 32, my + 1, mouthHi, 0.92);
      px(ctx, 30, my + 1, lipDk, 0.5); px(ctx, 33, my + 1, lipDk, 0.5);
    }
    if (spec.hasCigar) {
      // 霍铁山开口时雪茄火头炽亮脉动
      px(ctx, 43, 42 + dy, '#ff6818', 1);
      px(ctx, 44, 42 + dy, '#fff2a8', 1);
    }
  } else if (mood === 'joy' && spec.eyeType !== 'smile') {
    for (let x = 30; x <= 33; x++) { px(ctx, x, my, mouthBg, 1); px(ctx, x, my + 1, mouthBg, 1); }
    px(ctx, 30, my - 1, lipDk, 0.85); px(ctx, 33, my - 1, lipDk, 0.85);
    px(ctx, 31, my, lipDk, 0.95); px(ctx, 32, my, lipDk, 0.95);
    px(ctx, 31, my + 1, mouthHi, 0.55); px(ctx, 32, my + 1, mouthHi, 0.55);
  } else if (mood === 'sad') {
    for (let x = 30; x <= 33; x++) { px(ctx, x, my, mouthBg, 1); px(ctx, x, my + 1, mouthBg, 1); }
    px(ctx, 31, my, lipDk, 0.85); px(ctx, 32, my, lipDk, 0.85);
    px(ctx, 30, my + 1, lipDk, 0.55); px(ctx, 33, my + 1, lipDk, 0.55);
  } else if (mood === 'angry') {
    for (let x = 30; x <= 33; x++) px(ctx, x, my, lipDk, 0.95);
  } else if (mood === 'battle') {
    px(ctx, 30, my, lipDk, 0.7); px(ctx, 31, my, lipDk, 0.95); px(ctx, 32, my, lipDk, 0.95); px(ctx, 33, my - 1, lipDk, 0.95);
  } else if (mood === 'blush') {
    px(ctx, 31, my, mix(sk.dk, '#d0385c', 0.55), 0.95); px(ctx, 32, my, mix(sk.dk, '#d0385c', 0.55), 0.95);
    px(ctx, 33, my - 1, mix(sk.dk, '#d0385c', 0.45), 0.65);
  }

  ctx.restore();
}

// ─── 单共享 RAF 调度器 + WeakMap 防重复挂载 + 可见性/后台自动休眠 ───
const _mountedCanvases = new WeakMap();
const _activeShowcaseEntries = new Set();
let _sharedShowcaseRafId = 0;
let _visListenerBound = false;

function _nowMs() {
  return (typeof performance !== 'undefined' && typeof performance.now === 'function') ? performance.now() : Date.now();
}

function _isCanvasVisible(canvas) {
  if (!canvas || !canvas.isConnected) return false;
  if (typeof document !== 'undefined' && document.hidden) return false;
  if (canvas.offsetParent !== null) return true;
  // fixed 定位元素 offsetParent 也为 null，额外校验 display/visibility 与包围盒
  try {
    if (typeof getComputedStyle === 'function') {
      const cs = getComputedStyle(canvas);
      if (cs && cs.position === 'fixed' && cs.display !== 'none' && cs.visibility !== 'hidden') {
        const r = typeof canvas.getBoundingClientRect === 'function' ? canvas.getBoundingClientRect() : null;
        return !r || (r.width > 0 && r.height > 0);
      }
    }
  } catch (_) { /* 静默 */ }
  return false;
}

function _stopSharedShowcaseRaf() {
  if (_sharedShowcaseRafId && typeof cancelAnimationFrame === 'function') {
    cancelAnimationFrame(_sharedShowcaseRafId);
  }
  _sharedShowcaseRafId = 0;
}

function _removeShowcaseEntry(entry) {
  if (!entry) return;
  entry.stopped = true;
  _activeShowcaseEntries.delete(entry);
  if (entry.canvas) {
    _mountedCanvases.delete(entry.canvas);
    try { delete entry.canvas.dataset.portraitMounted; } catch (_) {}
  }
  if (_activeShowcaseEntries.size === 0) _stopSharedShowcaseRaf();
}

function _sharedShowcaseTick(now) {
  _sharedShowcaseRafId = 0;
  if (typeof document !== 'undefined' && document.hidden) return;
  const ts = now || _nowMs();
  for (const entry of [..._activeShowcaseEntries]) {
    if (entry.stopped) {
      _activeShowcaseEntries.delete(entry);
      continue;
    }
    if (entry.autoDisconnect && !_isCanvasVisible(entry.canvas)) {
      _removeShowcaseEntry(entry);
      continue;
    }
    entry.paint(ts);
  }
  if (_activeShowcaseEntries.size > 0 && typeof requestAnimationFrame === 'function') {
    _sharedShowcaseRafId = requestAnimationFrame(_sharedShowcaseTick);
  }
}

function _scheduleSharedShowcaseRaf() {
  if (_sharedShowcaseRafId || _activeShowcaseEntries.size === 0) return;
  if (typeof document !== 'undefined' && document.hidden) return;
  if (typeof requestAnimationFrame === 'function') {
    _sharedShowcaseRafId = requestAnimationFrame(_sharedShowcaseTick);
  }
}

function _ensureVisibilityListener() {
  if (_visListenerBound || typeof document === 'undefined' || typeof document.addEventListener !== 'function') return;
  _visListenerBound = true;
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      _stopSharedShowcaseRaf();
      stopPortraitAnim();
    } else {
      if (_activeShowcaseEntries.size > 0) _scheduleSharedShowcaseRaf();
      if (state && !state.rafId) startPortraitAnim();
    }
  });
}

/**
 * 停止并清理全部（或指定容器内）展示窗动画立绘，确保关闭 `[P]`/`[M]` 弹窗后残留 RAF 严格为 0。
 * @param {ParentNode|null} [root] 可选容器；不传则清空全部活跃展示窗立绘
 */
export function stopAllShowcasePortraits(root = null) {
  if (!root) {
    for (const entry of [..._activeShowcaseEntries]) _removeShowcaseEntry(entry);
    _activeShowcaseEntries.clear();
    _stopSharedShowcaseRaf();
    return 0;
  }
  for (const entry of [..._activeShowcaseEntries]) {
    const inside = !entry.canvas || !entry.canvas.isConnected || (typeof root.contains === 'function' && root.contains(entry.canvas));
    if (inside) _removeShowcaseEntry(entry);
  }
  if (_activeShowcaseEntries.size === 0) _stopSharedShowcaseRaf();
  return _activeShowcaseEntries.size;
}

/** 查询当前共享调度器中活跃的展示窗动画立绘数量（供自检与性能监控）。 */
export function getActiveShowcasePortraitCount() {
  return _activeShowcaseEntries.size;
}

/**
 * 为任意展示窗 `<canvas>` / `<img>` / 容器挂载实时 64×64 灵动动画立绘。
 * 使用 WeakMap 绑定 Canvas 严格防重复挂载，统一走单共享 RAF 调度器；画布脱离 DOM、隐藏或标签页后台时自动停止/暂停。
 */
export function mountAnimatedPortrait(target, key, opts = {}) {
  if (!target || typeof document === 'undefined') return null;
  _ensureVisibilityListener();

  let canvas = target;
  if (target.tagName !== 'CANVAS') {
    if (target.tagName !== 'IMG' && target.firstElementChild?.tagName === 'CANVAS') {
      const prev = _mountedCanvases.get(target.firstElementChild);
      if (prev) _removeShowcaseEntry(prev);
    }
    canvas = document.createElement('canvas');
    canvas.width = S;
    canvas.height = S;
    canvas.style.imageRendering = 'pixelated';
    if (target.tagName === 'IMG') {
      canvas.className = target.className;
      if (target.style.cssText) canvas.style.cssText = target.style.cssText;
      canvas.style.imageRendering = 'pixelated';
      if (target.width && !canvas.style.width) canvas.style.width = `${target.width}px`;
      if (target.height && !canvas.style.height) canvas.style.height = `${target.height}px`;
      if (target.dataset?.animatedPortrait) canvas.dataset.animatedPortrait = target.dataset.animatedPortrait;
      if (target.dataset?.portraitMood) canvas.dataset.portraitMood = target.dataset.portraitMood;
      canvas.setAttribute('aria-label', target.alt || '立绘');
      target.parentNode?.replaceChild(canvas, target);
    } else {
      target.innerHTML = '';
      target.appendChild(canvas);
    }
  } else {
    // WeakMap 严格防重复挂载：若同一 canvas 已绑定，直接原地更新参数并复用唯一句柄
    const existing = _mountedCanvases.get(canvas);
    if (existing && !existing.stopped) {
      existing.key = resolveKey(key);
      if (canvas.dataset?.animatedPortrait) canvas.dataset.animatedPortrait = existing.key;
      if (opts.mood !== undefined || opts.emotion !== undefined) {
        existing.mood = normalizeMood(opts.mood || opts.emotion) || 'neutral';
      }
      if (opts.talking !== undefined) existing.talking = Boolean(opts.talking);
      if (opts.lowFx !== undefined) existing.lowFx = Boolean(opts.lowFx);
      existing.paint(_nowMs());
      _activeShowcaseEntries.add(existing);
      _scheduleSharedShowcaseRaf();
      return existing.handle;
    }
    canvas.width = S;
    canvas.height = S;
    canvas.style.imageRendering = 'pixelated';
  }

  const ctx = canvas.getContext('2d');
  const startMs = _nowMs();
  const entry = {
    canvas,
    ctx,
    key: resolveKey(key),
    mood: normalizeMood(opts.mood || opts.emotion) || 'neutral',
    talking: Boolean(opts.talking),
    lowFx: Boolean(opts.lowFx),
    autoDisconnect: opts.autoDisconnect !== false,
    stopped: false,
    startMs,
    nextBlinkMs: startMs + 3000 + Math.random() * 2000, // 3~5 秒自然眨眼间隔
    blinkEndMs: 0,
    paint(now) {
      const t = (now - entry.startMs) / 1000;
      let blink = 0;
      if (now >= entry.nextBlinkMs && entry.blinkEndMs === 0) {
        entry.blinkEndMs = now + 170; // 25ms 半闭 + 120ms 全闭 + 25ms 半开
      }
      if (entry.blinkEndMs > 0) {
        const elapsed = now - (entry.blinkEndMs - 170);
        if (elapsed >= 170) {
          entry.blinkEndMs = 0;
          entry.nextBlinkMs = now + 3000 + Math.random() * 2000;
          blink = 0;
        } else if (elapsed < 25 || elapsed > 145) {
          blink = 0.5;
        } else {
          blink = 1;
        }
      }
      const talkPhase = entry.talking ? ([1, 2, 1, 0][Math.floor(now / 90) % 4]) : 0;
      renderPortraitFrame(entry.ctx, entry.key, { mood: entry.mood, blink, talkPhase, time: t, lowFx: entry.lowFx });
      canvas.dataset.portraitKey = entry.key;
      canvas.dataset.mood = entry.mood;
      canvas.dataset.blinking = blink >= 0.85 ? '1' : '0';
      canvas.dataset.talking = talkPhase > 0 ? '1' : '0';
    },
    handle: null,
  };

  entry.handle = {
    canvas,
    setKey(nextKey) {
      entry.key = resolveKey(nextKey);
      if (canvas.dataset?.animatedPortrait) canvas.dataset.animatedPortrait = entry.key;
      entry.paint(_nowMs());
    },
    setMood(nextMood) { entry.mood = normalizeMood(nextMood) || 'neutral'; entry.paint(_nowMs()); },
    setTalking(flag) { entry.talking = Boolean(flag); entry.paint(_nowMs()); },
    setLowFx(flag) { entry.lowFx = Boolean(flag); entry.paint(_nowMs()); },
    renderNow() { entry.paint(_nowMs()); },
    stop() { _removeShowcaseEntry(entry); },
  };

  _mountedCanvases.set(canvas, entry);
  canvas.dataset.portraitMounted = '1';
  entry.paint(startMs);
  _activeShowcaseEntries.add(entry);
  _scheduleSharedShowcaseRaf();
  return entry.handle;
}

/** 扫描容器内带有 `data-animated-portrait="key"` 的立绘元素并自动升级为实时动画立绘（WeakMap 去重，绝不重复挂载）。 */
export function animateShowcasePortraits(root = document, opts = {}) {
  if (!root || typeof root.querySelectorAll !== 'function') return [];
  const handles = [];
  root.querySelectorAll('[data-animated-portrait]').forEach((el) => {
    if (el.tagName === 'CANVAS') {
      const existing = _mountedCanvases.get(el);
      if (existing && !existing.stopped) {
        handles.push(existing.handle);
        return;
      }
    }
    const key = el.dataset.animatedPortrait;
    const mood = el.dataset.portraitMood || opts.mood || 'neutral';
    const h = mountAnimatedPortrait(el, key, { ...opts, mood });
    if (h) handles.push(h);
  });
  return handles;
}

// ───────────────────────── 门人 → 立绘映射 ─────────────────────────
const EXACT_KEYS = {
  '苏清秋': 'su_qingqiu', '林霜': 'lin_shuang', '云渺': 'taixu_fairy', '云霓': 'taixu_fairy', '太虚仙子': 'taixu_fairy',
  '陈墨白': 'chen_mobai', '顾长风': 'gu_changfeng', '林玄机': 'player', '沈万山': 'shen_wanshan', '天机老道': 'elder',
  '独孤凌霄': 'dugu_lingxiao', '墨衡天': 'mo_hengtian', '霍铁山': 'huo_tieshan', '冥骨老祖': 'minggu_laozu', '太一零号': 'taiyi_zero',
  '秦镇山': 'pass_veteran', '守关老将': 'pass_veteran', '洄岫灵使': 'mountain_envoy', '山灵使者': 'mountain_envoy',
};

/** 依据门人自定义外形 / 姓名 / 出身 / 职务，挑选或生成立绘 key。 */
export function getPortraitKeyForDisciple(disciple) {
  if (!disciple) return 'su_qingqiu';
  const d = typeof disciple === 'string' ? { name: disciple } : disciple;
  if (d.appearance && typeof d.appearance === 'object') {
    return encodeAppearancePortraitKey(normalizeAppearance(d.appearance, d.name));
  }
  if (d.portraitKey && (PORTRAITS[d.portraitKey] || decodeAppearancePortraitKey(d.portraitKey))) return d.portraitKey;
  const name = String(d.name || ''), bg = String(d.bg || d.background || ''), role = String(d.role || d.unitClass || '');
  if (EXACT_KEYS[name]) return EXACT_KEYS[name];
  const g = String(d.gender || '');
  const female = g === 'female' || g === '女' ||
    (g !== 'male' && g !== '男' && (FEMALE_NAMES.has(name) || [...name.slice(1)].some(ch => FEMALE_CHARS.includes(ch))));
  const h = hashStr(name || bg);
  if (female) {
    if (/工程师|钳工|电工|程序员|架构师|地勤|机关|木雕|拾荒|赛博|机甲/.test(bg)) return 'lin_shuang';
    if (/道士|乐手|风水|炼丹|教授|仙|御兽/.test(bg)) return 'taixu_fairy';
    if (/剑修|特种兵|护士/.test(bg) || role === 'soldier') return 'su_qingqiu';
    return ['su_qingqiu', 'lin_shuang', 'taixu_fairy'][h % 3];
  }
  if (role === 'soldier' || /vanguard|rifleman|mecha/.test(role) || /特种兵|剑修|地勤|班长|烧烤/.test(bg)) return 'gu_changfeng';
  if (/老|散修|风水|道士|酿酒/.test(bg)) return 'elder';
  if (/古玩|夜市|商/.test(bg)) return 'shen_wanshan';
  if (/教授|药童|丹|乐手|鉴赏|硕士|护士|木雕|程序员|架构师|工程师|农学|饲养/.test(bg)) return 'chen_mobai';
  return ['chen_mobai', 'gu_changfeng', 'chen_mobai', 'elder'][h % 4];
}

// ───────────────────────── 国风古木羊皮纸对话框 ─────────────────────────
const DLG_CSS = `
.lsxd-root{position:fixed;inset:0;z-index:9000;display:none;align-items:flex-end;justify-content:center;padding:0 2vw 4.5vh;pointer-events:auto;font-family:var(--font-cn,var(--font-serif,"Noto Serif SC","Songti SC","SimSun",serif));}
.lsxd-root.open{display:flex;}
.lsxd-backdrop{position:absolute;inset:0;background:radial-gradient(ellipse at 50% 100%,rgba(10,6,4,.55),rgba(10,6,4,.2) 70%);}
.lsxd-box{position:relative;width:min(940px,96vw);display:grid;grid-template-columns:168px 1fr;gap:18px;padding:18px 22px 16px 18px;color:#3a2414;
 background:repeating-linear-gradient(90deg,rgba(0,0,0,.09) 0 2px,transparent 2px 9px),repeating-linear-gradient(0deg,rgba(255,220,170,.04) 0 1px,transparent 1px 5px),linear-gradient(180deg,#5c3722 0%,#3f2515 55%,#2b170b 100%);
 border:4px solid #1a0d06;box-shadow:inset 0 0 0 2px #c08c3e,inset 0 0 0 4px #2a170b,inset 0 0 0 6px #7a5426,0 8px 0 rgba(0,0,0,.4),0 18px 44px rgba(0,0,0,.65);
 image-rendering:pixelated;animation:lsxdIn .26s steps(5) both;}
.lsxd-box::before,.lsxd-box::after{content:"";position:absolute;width:22px;height:22px;border:4px solid #e2b24e;pointer-events:none;filter:drop-shadow(0 2px 0 #2a170b);}
.lsxd-box::before{left:6px;top:6px;border-right:none;border-bottom:none;}
.lsxd-box::after{right:6px;bottom:6px;border-left:none;border-top:none;}
@keyframes lsxdIn{from{opacity:0;transform:translateY(24px)}to{opacity:1;transform:none}}
.lsxd-left{position:relative;display:flex;flex-direction:column;align-items:center;gap:8px;}
.lsxd-frame{position:relative;width:140px;height:140px;padding:4px;background:linear-gradient(135deg,#ffe08a 0%,#c4882e 30%,#7a4a14 52%,#e8b852 74%,#8a5a1a 100%);
 box-shadow:inset 0 0 0 2px #3a230c,0 0 0 2px #1a0d06,0 4px 0 #120804,0 0 18px rgba(255,200,100,.18);}
.lsxd-frame::before{content:"";position:absolute;inset:-6px;border:2px dashed rgba(226,178,78,.55);pointer-events:none;}
.lsxd-frame img,.lsxd-frame canvas.lsxd-portrait{display:block;width:128px;height:128px;margin:2px;image-rendering:pixelated;image-rendering:crisp-edges;border:0;outline:2px solid #2a170b;background:#1a100a;}
.lsxd-seal{position:absolute;right:-10px;top:96px;writing-mode:vertical-rl;background:#b3262a;color:#fff1de;font-weight:900;font-size:15px;letter-spacing:3px;padding:7px 4px;border:2px solid #6e1014;box-shadow:inset 0 0 0 2px #e65a4e,0 3px 0 rgba(0,0,0,.45);transform:rotate(-4deg);text-shadow:0 1px 0 #6e1014;line-height:1;}
.lsxd-plate{font-size:12px;color:#f6dca0;background:linear-gradient(#2a170b,#1a0d06);border:1px solid #c08c3e;padding:2px 10px;letter-spacing:2px;max-width:150px;text-align:center;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;}
.lsxd-main{position:relative;display:flex;flex-direction:column;min-height:184px;padding:12px 18px 26px;
 background:radial-gradient(ellipse at 30% 20%,#fbefd2 0%,#f0dcae 55%,#e2c48c 100%);border:2px solid #8a5a2a;box-shadow:inset 0 0 0 2px #f8e8c0,inset 0 0 22px rgba(120,70,20,.35),0 3px 0 #1a0d06;}
.lsxd-main::after{content:"";position:absolute;inset:0;pointer-events:none;background:repeating-linear-gradient(0deg,rgba(120,80,30,.05) 0 1px,transparent 1px 4px);}
.lsxd-head{display:flex;align-items:baseline;gap:10px;padding-bottom:6px;margin-bottom:8px;border-bottom:2px solid transparent;border-image:linear-gradient(90deg,#8a5a2a,#d8a848 40%,transparent) 1;}
.lsxd-name{font-size:22px;font-weight:900;color:#5a2a10;letter-spacing:2px;text-shadow:0 1px 0 #fff6d8,0 2px 0 rgba(140,80,20,.35);}
.lsxd-title{font-size:12px;color:#f6dca0;background:#3a2414;padding:2px 8px;border:1px solid #b8863a;letter-spacing:1px;}
.lsxd-text{flex:1;font-size:17px;line-height:1.8;white-space:pre-wrap;word-break:break-word;min-height:3.6em;cursor:pointer;color:#3a2414;position:relative;z-index:1;}
.lsxd-caret{display:inline-block;margin-left:4px;color:#b3262a;animation:lsxdBlink .9s steps(2) infinite;}
@keyframes lsxdBlink{50%{opacity:0}}
.lsxd-choices{display:flex;flex-wrap:wrap;gap:9px;margin-top:10px;position:relative;z-index:1;}
.lsxd-btn{font:inherit;font-size:15px;cursor:pointer;color:#3a2010;padding:7px 14px 6px;background:linear-gradient(#f6e4b6,#dcbc7c);border:2px solid #5a3818;box-shadow:0 3px 0 #5a3818,inset 0 0 0 1px #fff4d0;letter-spacing:1px;transition:transform .06s,filter .1s;}
.lsxd-btn:hover{filter:brightness(1.08);transform:translateY(-1px);}
.lsxd-btn:active{transform:translateY(2px);box-shadow:0 1px 0 #5a3818,inset 0 0 0 1px #fff4d0;}
.lsxd-btn:disabled{filter:grayscale(.8) brightness(.9);cursor:not-allowed;transform:none;}
.lsxd-btn .lsxd-k{display:inline-block;min-width:16px;margin-right:6px;font-size:11px;color:#f6dca0;background:#5a3818;padding:0 4px;}
.lsxd-btn.primary{background:linear-gradient(#5cc09a,#2f8a6a);color:#f4fff8;border-color:#0f3a2c;box-shadow:0 3px 0 #0f3a2c,inset 0 0 0 1px #a8f0d0;}
.lsxd-btn.danger{background:linear-gradient(#e0584e,#a82028);color:#fff0e8;border-color:#4a0a0e;box-shadow:0 3px 0 #4a0a0e,inset 0 0 0 1px #ff9a8a;}
.lsxd-btn.gold{background:linear-gradient(#ffe08a,#d0962e);color:#3a1a04;border-color:#5a3008;box-shadow:0 3px 0 #5a3008,inset 0 0 0 1px #fff4c0;}
.lsxd-btn.rose{background:linear-gradient(#f78fb3,#c44569);color:#fff5f8;border-color:#5a1228;box-shadow:0 3px 0 #5a1228,inset 0 0 0 1px #ffd6e6;}
.lsxd-btn.ghost{background:rgba(90,56,24,.12);box-shadow:0 2px 0 rgba(90,56,24,.5);}
.lsxd-act{margin-left:auto;font-size:11px;color:#ffe9b0;background:linear-gradient(90deg,#5a2248,#2c1e4a);border:1px solid #e6b85c;padding:2px 9px;letter-spacing:2px;box-shadow:0 1px 0 rgba(0,0,0,.35);}
.lsxd-hint{position:absolute;right:12px;bottom:4px;font-size:11px;color:rgba(90,56,24,.65);letter-spacing:1px;z-index:1;}
.lsxd-close{position:absolute;right:-12px;top:-12px;width:30px;height:30px;border-radius:50%;cursor:pointer;font:900 15px/1 sans-serif;color:#fff1de;background:radial-gradient(circle at 35% 30%,#e65a4e,#a01a20);border:2px solid #4a0a0e;box-shadow:0 3px 0 rgba(0,0,0,.45),inset 0 0 0 2px rgba(255,160,140,.4);z-index:2;}
.lsxd-close:hover{filter:brightness(1.15);}
.lsxd-box.lsxd-festival{background:repeating-linear-gradient(90deg,rgba(0,0,0,.08) 0 2px,transparent 2px 9px),linear-gradient(180deg,#6e241c 0%,#4a1812 58%,#2f0f0c 100%);
 box-shadow:inset 0 0 0 2px #f2be54,inset 0 0 0 4px #3b120e,inset 0 0 0 6px #a83c28,0 0 32px rgba(255,176,72,.35),0 18px 44px rgba(0,0,0,.68);}
.lsxd-box.lsxd-festival .lsxd-frame{box-shadow:inset 0 0 0 2px #3a230c,0 0 0 2px #1a0d06,0 4px 0 #120804,0 0 26px rgba(255,204,96,.42);}
.lsxd-box.lsxd-festival .lsxd-title{background:#8a1f24;border-color:#f2be54;color:#fff3d0;}
.lsxd-box.lsxd-bond{background:repeating-linear-gradient(90deg,rgba(255,255,255,.03) 0 2px,transparent 2px 10px),linear-gradient(180deg,#251d42 0%,#1a1533 55%,#120e24 100%);
 box-shadow:inset 0 0 0 2px #f2c97d,inset 0 0 0 4px #1d1536,inset 0 0 0 6px #8f63b8,0 0 40px rgba(244,168,210,.32),0 18px 48px rgba(0,0,0,.74);}
.lsxd-box.lsxd-bond::before,.lsxd-box.lsxd-bond::after{border-color:#ffdba0;filter:drop-shadow(0 0 4px rgba(255,190,220,.55));}
.lsxd-box.lsxd-bond .lsxd-frame{background:linear-gradient(135deg,#fff0c8 0%,#e5a95c 28%,#8d5284 52%,#f4c686 76%,#6d4482 100%);
 box-shadow:inset 0 0 0 2px #261638,0 0 0 2px #10091c,0 4px 0 #090510,0 0 30px rgba(248,184,220,.48);}
.lsxd-box.lsxd-bond .lsxd-main{background:radial-gradient(ellipse at 25% 15%,#fff7e8 0%,#f7e7ce 58%,#ebd2b2 100%);border-color:#9e6b48;
 box-shadow:inset 0 0 0 2px #fff4dc,inset 0 0 26px rgba(145,78,108,.22),0 3px 0 #10091c;}
.lsxd-box.lsxd-bond .lsxd-title{background:#52224a;border-color:#f2c97d;color:#fff3dc;}
.lsxd-box.lsxd-bond .lsxd-seal{background:#b82c4e;border-color:#681028;box-shadow:inset 0 0 0 2px #f27a98,0 3px 0 rgba(0,0,0,.45);}
.lsxd-box.lsxd-storm{background:repeating-linear-gradient(90deg,rgba(255,255,255,.03) 0 2px,transparent 2px 10px),linear-gradient(180deg,#1b2638 0%,#121a28 58%,#0b101a 100%);
 box-shadow:inset 0 0 0 2px #d9a04e,inset 0 0 0 4px #101824,inset 0 0 0 6px #3a607a,0 0 38px rgba(72,196,216,.28),0 18px 46px rgba(0,0,0,.74);}
.lsxd-box.lsxd-storm::before,.lsxd-box.lsxd-storm::after{border-color:#f0be6a;filter:drop-shadow(0 0 4px rgba(100,220,235,.45));}
.lsxd-box.lsxd-storm .lsxd-frame{background:linear-gradient(135deg,#f6d288 0%,#7a623c 32%,#1f4e5a 55%,#d4a450 78%,#162c3c 100%);
 box-shadow:inset 0 0 0 2px #142230,0 0 0 2px #090e16,0 4px 0 #060a10,0 0 26px rgba(96,232,216,.34);}
.lsxd-box.lsxd-storm .lsxd-title{background:#183a48;border-color:#78e6d8;color:#e6fffb;}
.lsxd-box.lsxd-storm .lsxd-seal{background:#9e2a24;border-color:#52100e;box-shadow:inset 0 0 0 2px #ea7048,0 3px 0 rgba(0,0,0,.48);}
@media (max-width:680px){.lsxd-box{grid-template-columns:1fr;gap:10px;}.lsxd-left{flex-direction:row;}.lsxd-frame{width:108px;height:108px;}.lsxd-frame img,.lsxd-frame canvas.lsxd-portrait{width:96px;height:96px;}.lsxd-seal{position:static;transform:none;}.lsxd-text{font-size:15px;}}
`;

let dlg = null;
let state = null;
let _dialogueIdSeq = 0;
let _sessionAbortEpoch = 0;

function captureSessionSnapshot(game, opts = {}) {
  return {
    abortEpoch: _sessionAbortEpoch,
    gameRef: game || null,
    sessionGen: (game && Number.isFinite(game._sessionGen)) ? game._sessionGen : null,
    worldSurfaceRef: game?.worlds?.surface || null,
    playerRef: game?.player || null,
    saveSlot: game?.currentSaveSlot ?? game?._activeSaveSlot ?? null,
    validateSession: typeof opts?.validateSession === 'function' ? opts.validateSession : null,
  };
}

function isSessionSnapshotValid(snap, liveGame = null) {
  if (!snap) return true;
  if (snap.abortEpoch !== _sessionAbortEpoch) return false;
  const g = liveGame || snap.gameRef;
  if (snap.gameRef && g && g !== snap.gameRef) return false;
  if (g) {
    if (snap.sessionGen !== null && g._sessionGen !== snap.sessionGen) return false;
    if (snap.worldSurfaceRef !== null && g.worlds?.surface !== snap.worldSurfaceRef) return false;
    if (snap.playerRef !== null && g.player !== snap.playerRef) return false;
    if (snap.saveSlot !== null && (g.currentSaveSlot ?? g._activeSaveSlot ?? null) !== snap.saveSlot) return false;
    if (snap.validateSession) {
      try { if (!snap.validateSession(g)) return false; } catch (_) { return false; }
    }
  }
  return true;
}

/** 强制废止所有已打开或未决的对话会话令牌（新开局/读档时由 closeDialogue 自动触发）。 */
export function invalidateDialogueSession(game = null) {
  _sessionAbortEpoch++;
  if (game) game.npcDialogueOpen = false;
  return _sessionAbortEpoch;
}

function ensureDom() {
  if (dlg || typeof document === 'undefined') return dlg;
  if (!document.getElementById('lsxd-style')) {
    const st = document.createElement('style');
    st.id = 'lsxd-style';
    st.textContent = DLG_CSS;
    document.head.appendChild(st);
  }
  const root = document.createElement('div');
  root.className = 'lsxd-root';
  root.id = 'lsxdNpcDialogue';
  root.setAttribute('role', 'dialog');
  root.setAttribute('aria-modal', 'true');
  root.innerHTML = `
    <div class="lsxd-backdrop"></div>
    <div class="lsxd-box">
      <button class="lsxd-close" title="关闭 (ESC)" aria-label="关闭">✕</button>
      <div class="lsxd-left">
        <div class="lsxd-frame"><canvas class="lsxd-portrait" width="64" height="64" aria-label="立绘"></canvas></div>
        <div class="lsxd-seal"></div>
        <div class="lsxd-plate"></div>
      </div>
      <div class="lsxd-main">
        <div class="lsxd-head"><span class="lsxd-name"></span><span class="lsxd-title"></span><span class="lsxd-act" style="display:none"></span></div>
        <div class="lsxd-text"></div>
        <div class="lsxd-choices"></div>
        <div class="lsxd-hint">点击 / 空格 继续 · ESC 关闭</div>
      </div>
    </div>`;
  document.body.appendChild(root);
  dlg = {
    root, box: root.querySelector('.lsxd-box'), canvas: root.querySelector('.lsxd-portrait'), img: root.querySelector('.lsxd-portrait'),
    ctx: root.querySelector('.lsxd-portrait').getContext('2d'),
    seal: root.querySelector('.lsxd-seal'),
    plate: root.querySelector('.lsxd-plate'), name: root.querySelector('.lsxd-name'), title: root.querySelector('.lsxd-title'),
    act: root.querySelector('.lsxd-act'),
    text: root.querySelector('.lsxd-text'), choices: root.querySelector('.lsxd-choices'), close: root.querySelector('.lsxd-close'),
  };
  dlg.close.addEventListener('click', e => { e.stopPropagation(); dismiss(); });
  dlg.text.addEventListener('click', e => { e.stopPropagation(); advance(); });
  root.querySelector('.lsxd-backdrop').addEventListener('click', e => { e.stopPropagation(); advance(); });
  root.addEventListener('mousedown', e => e.stopPropagation());
  root.addEventListener('wheel', e => e.stopPropagation(), { passive: true });
  root.addEventListener('contextmenu', e => { e.preventDefault(); e.stopPropagation(); });
  window.addEventListener('keydown', onKey, true);
  return dlg;
}

function onKey(e) {
  if (!state) return;
  const k = e.key;
  if (/^F\d+$/.test(k) || e.ctrlKey || e.metaKey || e.altKey) return;
  e.stopPropagation();
  if (k === 'Escape') { e.preventDefault(); dismiss(); return; }
  if (k === ' ' || k === 'Enter') { e.preventDefault(); advance(); return; }
  if (/^[1-9]$/.test(k) && state.idx >= state.pages.length - 1) {
    if (e.repeat || e.isComposing) return;
    if (state.typing) finishPage();
    const btn = dlg.choices.querySelectorAll('button')[+k - 1];
    if (btn && !btn.disabled) { e.preventDefault(); btn.click(); }
  }
}

function clearTimer() { if (state && state.timer) { clearInterval(state.timer); state.timer = null; } }

function stopPortraitAnim() {
  if (state && state.rafId) {
    if (typeof cancelAnimationFrame === 'function') cancelAnimationFrame(state.rafId);
    state.rafId = 0;
  }
}

function paintDialoguePortrait(now) {
  if (!state || !dlg?.ctx) return;
  const t = (now - state.animStart) / 1000;
  let blink = 0;
  if (now >= state.nextBlinkAt && state.blinkEndAt === 0) {
    state.blinkEndAt = now + 170; // 25ms 半闭 + 120ms 全闭 + 25ms 半开
  }
  if (state.blinkEndAt > 0) {
    const elapsed = now - (state.blinkEndAt - 170);
    if (elapsed >= 170) {
      state.blinkEndAt = 0;
      state.nextBlinkAt = now + 3000 + Math.random() * 2000;
      blink = 0;
    } else if (elapsed < 25 || elapsed > 145) {
      blink = 0.5;
    } else {
      blink = 1;
    }
  }
  const activeTalk = Boolean(state.typing && !state.talkPaused);
  const talkPhase = activeTalk ? ([1, 2, 1, 0][Math.floor(now / 85) % 4]) : 0;
  const lowFx = Boolean(state.game?.a11y?.lowFx || state.game?.a11y?.reducedFlash);
  renderPortraitFrame(dlg.ctx, state.key, { mood: state.mood, blink, talkPhase, time: t, lowFx, character: state.character });
  if (dlg.canvas) {
    dlg.canvas.dataset.portraitKey = state.key;
    dlg.canvas.dataset.mood = state.mood;
    dlg.canvas.dataset.blinking = blink >= 0.85 ? '1' : '0';
    dlg.canvas.dataset.talking = talkPhase > 0 ? '1' : '0';
  }
}

function startPortraitAnim() {
  stopPortraitAnim();
  if (!state) return;
  _ensureVisibilityListener();
  const now0 = _nowMs();
  if (!state.animStart) state.animStart = now0;
  if (!state.nextBlinkAt) state.nextBlinkAt = now0 + 3000 + Math.random() * 2000;
  state.blinkEndAt = 0;
  paintDialoguePortrait(now0);
  if (typeof document !== 'undefined' && document.hidden) return;
  const loop = (now) => {
    if (!state) return;
    if (typeof document !== 'undefined' && document.hidden) { state.rafId = 0; return; }
    paintDialoguePortrait(now || _nowMs());
    if (typeof requestAnimationFrame === 'function') state.rafId = requestAnimationFrame(loop);
  };
  if (typeof requestAnimationFrame === 'function') state.rafId = requestAnimationFrame(loop);
}

function updateMoodForCurrentPage() {
  if (!state) return;
  const txt = String(state.pages[state.idx] ?? '');
  const perPage = Array.isArray(state.opts?.emotions) ? state.opts.emotions[state.idx] : null;
  const pageOpts = perPage ? { ...state.opts, emotion: perPage } : state.opts;
  state.mood = state.forcedMood || detectPortraitMood(txt, pageOpts);
  paintDialoguePortrait(typeof performance !== 'undefined' ? performance.now() : Date.now());
}

/** 运行时手动切换当前打开对话框的动态微表情。 */
export function setDialogueMood(mood) {
  if (!state) return;
  state.forcedMood = normalizeMood(mood);
  updateMoodForCurrentPage();
}

function typePage() {
  clearTimer();
  const txt = String(state.pages[state.idx] ?? '');
  state.typing = true;
  state.talkPaused = false;
  state.shown = 0;
  updateMoodForCurrentPage();
  dlg.choices.innerHTML = '';
  dlg.text.textContent = '';
  if (state.opts.instantChoices && state.idx === state.pages.length - 1) { finishPage(); return; }
  let hold = 0;
  state.timer = setInterval(() => {
    if (!state) return;
    if (hold > 0) {
      hold--;
      state.talkPaused = true;
      return;
    }
    state.talkPaused = false;
    state.shown++;
    const ch = txt[state.shown - 1];
    dlg.text.textContent = txt.slice(0, state.shown);
    if ('，。！？；：…—、'.includes(ch)) {
      hold = ch === '，' || ch === '、' ? 3 : 6;
      state.talkPaused = true;
    }
    if (state.shown >= txt.length) finishPage();
  }, state.speed);
}

function finishPage() {
  if (!state) return;
  clearTimer();
  const txt = String(state.pages[state.idx] ?? '');
  state.typing = false;
  state.talkPaused = true;
  dlg.text.textContent = txt;
  paintDialoguePortrait(typeof performance !== 'undefined' ? performance.now() : Date.now());
  const last = state.idx >= state.pages.length - 1;
  if (!last) {
    const caret = document.createElement('span');
    caret.className = 'lsxd-caret';
    caret.textContent = '▼';
    dlg.text.appendChild(caret);
  } else {
    renderChoices();
  }
}

function advance() {
  if (!state) return;
  if (state.typing) { finishPage(); return; }
  if (state.idx < state.pages.length - 1) { state.idx++; typePage(); return; }
  const btns = dlg.choices.querySelectorAll('button');
  if (btns.length === 1 && !btns[0].disabled) btns[0].click();
}

function renderChoices() {
  const list = (state.opts.choices && state.opts.choices.length) ? state.opts.choices : [{ label: '告辞', style: 'ghost' }];
  const capturedDialogId = state.dialogueId;
  dlg.choices.innerHTML = '';
  list.forEach((ch, i) => {
    if (!ch) return;
    const b = document.createElement('button');
    b.className = 'lsxd-btn' + (ch.style ? ' ' + ch.style : '');
    b.innerHTML = `<span class="lsxd-k">${i + 1}</span>`;
    b.appendChild(document.createTextNode(String(ch.label ?? '……')));
    if (ch.disabled) b.disabled = true;
    if (ch.hint) b.title = ch.hint;
    b.addEventListener('click', e => { e.stopPropagation(); choose(ch, capturedDialogId); });
    dlg.choices.appendChild(b);
  });
}

function choose(ch, expectedDialogId = null) {
  if (!state) return;
  if (expectedDialogId !== null && state.dialogueId !== expectedDialogId) return;
  const game = state.game;
  const snap = state.sessionSnap;
  // 会话令牌校验：若期间发生新开局/读档/跨槽切档，立即关闭并彻底丢弃陈旧回调！
  if (!isSessionSnapshotValid(snap, game)) {
    closeNpcDialogue();
    return;
  }
  try { game?.audio?.play?.('click'); } catch (e) { /* 静默 */ }
  if (ch.keepOpen) { try { ch.onClick?.(game, api); } catch (e) { console.error('[dialogue] choice error', e); } return; }
  const hadHandler = typeof ch.onClick === 'function';
  const onClose = state.opts.onClose;
  closeNpcDialogue();
  if (!isSessionSnapshotValid(snap, game)) return;
  if (hadHandler) { try { ch.onClick(game); } catch (e) { console.error('[dialogue] choice error', e); } }
  else if (typeof onClose === 'function') { try { onClose(game); } catch (e) { console.error(e); } }
}

function dismiss() {
  if (!state) return;
  const { game, opts, sessionSnap } = state;
  closeNpcDialogue();
  if (!isSessionSnapshotValid(sessionSnap, game)) return;
  if (typeof opts.onClose === 'function') { try { opts.onClose(game); } catch (e) { console.error(e); } }
}

const api = {
  close: () => closeNpcDialogue(),
  setText: (t) => { if (!state) return; state.pages = Array.isArray(t) ? t : [String(t)]; state.idx = 0; typePage(); },
  setMood: (m) => setDialogueMood(m),
  isOpen: () => !!state,
};

/**
 * 打开 NPC 立绘对话框。
 * opts = { portraitKey, name, title, sealText, text (string | string[] 多页), choices: [{ label, style, onClick, keepOpen, disabled, hint }], onClose, speed, disciple, emotion, emotions }
 */
export function openNpcDialogue(game, opts = {}) {
  if (!ensureDom()) return null;
  clearTimer();
  stopPortraitAnim();
  const key = resolveKey(opts.portraitKey || (opts.disciple ? getPortraitKeyForDisciple(opts.disciple) : 'su_qingqiu'));
  const meta = PORTRAIT_META[key] || {};
  const name = opts.name || meta.name || '无名氏';
  const title = opts.title ?? meta.title ?? '';
  const seal = String(opts.sealText || meta.seal || name.slice(0, 2)).slice(0, 4);
  const figure = figurePortraits.get(key);
  const present = figure && name === figure.name
    ? game?.disciples?.find(d => d?.name === name && d.appearance && d.hp > 0) : null;
  const character = opts.character || (opts.disciple?.appearance ? opts.disciple : present || figure);
  const size = character ? S * 2 : S;
  if (dlg.canvas.width !== size) {
    dlg.canvas.width = size;
    dlg.canvas.height = size;
  }
  dlg.canvas.setAttribute('aria-label', name);
  dlg.name.textContent = name;
  dlg.title.textContent = title;
  dlg.title.style.display = title ? '' : 'none';
  if (dlg.act) {
    const actText = opts.actBadge ? String(opts.actBadge) : '';
    dlg.act.textContent = actText;
    dlg.act.style.display = actText ? '' : 'none';
  }
  dlg.seal.textContent = seal;
  dlg.plate.textContent = name;
  const pages = (Array.isArray(opts.text) ? opts.text : [opts.text ?? '……']).map(t => String(t ?? ''));
  const dialogueId = ++_dialogueIdSeq;
  const sessionSnap = opts._sessionSnap || captureSessionSnapshot(game, opts);
  state = {
    game, opts, key, dialogueId, sessionSnap, character,
    pages: pages.length ? pages : ['……'],
    idx: 0, typing: false, talkPaused: false, timer: null, shown: 0,
    speed: Math.max(8, opts.speed || 26),
    mood: 'neutral', forcedMood: normalizeMood(opts.emotion || opts.mood || opts.expression),
    rafId: 0, animStart: 0, nextBlinkAt: 0, blinkEndAt: 0,
  };
  dlg.root.classList.add('open');
  dlg.box.classList.toggle('lsxd-festival', !!opts.festivalTheme);
  dlg.box.classList.toggle('lsxd-bond', !!opts.bondTheme);
  dlg.box.classList.toggle('lsxd-storm', !!opts.stormTheme);
  dlg.box.style.animation = 'none';
  void dlg.box.offsetWidth;
  dlg.box.style.animation = '';
  if (game) game.npcDialogueOpen = true;
  startPortraitAnim();
  typePage();
  return api;
}

/** 关闭对话框（无回调）。 */
export function closeNpcDialogue() {
  const game = state?.game;
  clearTimer();
  stopPortraitAnim();
  state = null;
  if (dlg) {
    dlg.root.classList.remove('open');
    dlg.box.classList.remove('lsxd-festival');
    dlg.box.classList.remove('lsxd-bond');
    dlg.box.classList.remove('lsxd-storm');
    if (dlg.act) { dlg.act.textContent = ''; dlg.act.style.display = 'none'; }
    dlg.choices.innerHTML = '';
  }
  if (game) game.npcDialogueOpen = false;
}

/**
 * 强关当前对话并递增全局会话中止令牌（供新开局/读档/跨槽切换调用，彻底丢弃任何陈旧回调）。
 * @param {object|null} [game] 可选游戏实例（确保其 npcDialogueOpen 置 false）
 */
export function closeDialogue(game = null) {
  _sessionAbortEpoch++;
  closeNpcDialogue();
  if (game) game.npcDialogueOpen = false;
}

export function isNpcDialogueOpen() { return !!state; }

// ───────────────────────── 四季仙侠佳节 · 专属立绘剧情与许愿 ─────────────────────────
const SEASON_ORDER = ['spring', 'summer', 'autumn', 'winter'];

function resolveFestivalId(game, festivalId) {
  let raw = festivalId;
  if (raw && typeof raw === 'object') raw = raw.id || raw.season || raw.festivalId;
  if (typeof raw === 'number' && Number.isFinite(raw)) return SEASON_ORDER[((Math.floor(raw) % 4) + 4) % 4];
  if (typeof raw === 'string') {
    const s = raw.trim().toLowerCase();
    if (SEASON_ORDER.includes(s)) return s;
    if (s.includes('春') || s.includes('peach') || s.includes('tao')) return 'spring';
    if (s.includes('夏') || s.includes('fire') || s.includes('dan') || s.includes('forge')) return 'summer';
    if (s.includes('秋') || s.includes('moon') || s.includes('lantern') || s.includes('star')) return 'autumn';
    if (s.includes('冬') || s.includes('snow') || s.includes('year') || s.includes('eve')) return 'winter';
  }
  const active = game?.festivalActive;
  if (active && typeof active === 'object') {
    const aid = String(active.id || active.season || '').toLowerCase();
    if (SEASON_ORDER.includes(aid)) return aid;
  }
  return SEASON_ORDER[((Number(game?.seasonIdx || 0) % 4) + 4) % 4];
}

function safeAddItem(game, id, qty) {
  if (!game || !qty) return;
  if (typeof game.addItem === 'function') {
    try { game.addItem(id, qty); return; } catch (e) { /* 回退直写 */ }
  }
  if (!game.inv) game.inv = {};
  game.inv[id] = (game.inv[id] || 0) + qty;
}

function boostLoadedCrops(game, ratio = 0.65) {
  let count = 0;
  try {
    const world = game?.worlds?.surface;
    if (!world) return 0;
    const visit = (t) => {
      if (!t || !t.crop) return;
      const cid = t.crop.id;
      const cropDef = (cid && Object.hasOwn(CROPS, cid)) ? CROPS[cid] : null;
      const growTime = Math.max(1, Number(cropDef?.growTime) || 40);
      const cur = Number(t.crop.growth) || 0;
      if (cur < growTime) {
        t.crop.growth = Math.min(growTime, cur + growTime * ratio);
        if (t.ground === 'tilled') t.ground = 'tilled_wet';
        count++;
      }
    };
    if (world.chunks instanceof Map) {
      for (const ch of world.chunks.values()) {
        const tiles = ch?.tiles;
        if (!tiles) continue;
        for (let i = 0; i < tiles.length; i++) {
          const row = tiles[i];
          if (Array.isArray(row)) { for (let j = 0; j < row.length; j++) visit(row[j]); }
          else visit(row);
        }
      }
    } else if (Array.isArray(world.tiles)) {
      for (let i = 0; i < world.tiles.length; i++) visit(world.tiles[i]);
    }
  } catch (e) { /* 忽略世界遍历异常 */ }
  return count;
}

/** 放飞佳节孔明灯与庆祝烟花粒子，物理字段与 strategy.js syncFestivalState 1:1 对齐。 */
export function launchFestivalLanterns(game, count = 14, colors = ['#ffb84d', '#ff7b54', '#ffd97d', '#ff9ecd']) {
  if (!game) return;
  const px = game.player?.x ?? 704;
  const py = game.player?.y ?? 704;
  if (typeof game.spawnFestivalLanterns === 'function') {
    try { game.spawnFestivalLanterns(count); } catch (e) { /* 继续补齐基础粒子 */ }
  }
  // 激活 renderer.js 的佳节像素孔明灯与彩色菊花烟花爆发层
  game._festivalLanternBurst = Math.max(game._festivalLanternBurst || 0, 14);
  if (!Array.isArray(game.skyLanterns)) game.skyLanterns = [];
  const cap = 48;
  for (let i = 0; i < count; i++) {
    if (game.skyLanterns.length >= cap) game.skyLanterns.shift();
    const col = colors[i % colors.length];
    const maxLife = 10 + Math.random() * 6;
    game.skyLanterns.push({
      x: px + (Math.random() - 0.5) * 440,
      y: py + (Math.random() - 0.25) * 220,
      vx: (Math.random() - 0.5) * 14,
      vy: -(20 + Math.random() * 18), // 世界坐标 + 负 vy，与 strategy.js syncFestivalState 与 renderer.js 投影 100% 统一
      wobble: Math.random() * Math.PI * 2,
      phase: Math.random() * Math.PI * 2,
      color: col,
      size: 6 + Math.floor(Math.random() * 4),
      life: maxLife,
      maxLife,
    });
  }
  for (let b = 0; b < Math.min(4, Math.max(2, Math.round(count / 4))); b++) {
    const fx = px + (Math.random() - 0.5) * 260;
    const fy = py - 50 - Math.random() * 100;
    const col = colors[(b * 2) % colors.length];
    game.effects?.push({ type: 'firework', x: fx, y: fy, color: col, radius: 46 + Math.random() * 22, life: 1.05, maxLife: 1.05 });
    try {
      game.spawnParticles?.(fx, fy, col, 10, { flutter: true, vyBias: -48, speed: 1.35, size: 3 });
    } catch (e) { /* 静默 */ }
  }
  try {
    game.spawnParticles?.(px, py - 18, '#ffd97d', 12, { flutter: true, vyBias: -60, speed: 1.15, size: 3 });
    game.audio?.play?.('firework');
    game.audio?.play?.('gong');
  } catch (e) { /* 静默 */ }
}

export const FESTIVAL_DIALOGUES = {
  spring: {
    id: 'spring',
    festivalName: '灵桃祈福节',
    portraitKey: 'taixu_fairy',
    hostName: '云渺',
    hostTitle: '太虚仙子 · 灵桃祈福节',
    sealText: '祈春',
    colors: ['#ff9ec7', '#ffd97d', '#c8a6ff', '#8ef5c8'],
    intro: (sect) => [
      `「${sect}十里灵桃一夜尽开，东风携紫气漫过山门石阶。掌门，今岁『灵桃祈福节』已至——云渺特采太虚星露一盏，随漫山桃瓣来赴此约。」`,
      `「古仙遗礼，春祈一念则岁丰年顺。漫天祈福孔明灯已随青丝备齐，请掌门择一桩开春大愿，与云渺一同放飞九霄吧。」`,
    ],
    revisit: (sect, wishLabel) =>
      `「春风尚暖，桃林间仍有余香绕梁。方才掌门已为${sect}许下【${wishLabel}】，今岁灵脉自当顺遂。可要再与云渺同放几盏孔明灯，赏这春夜灯河？」`,
    wishes: [
      {
        id: 'harvest',
        label: '祈愿灵田大丰收',
        shortName: '灵桃丰穰大愿',
        style: 'primary',
        hint: '灵种+仙膳+催熟灵田+全宗门耕作吉运 1.5×',
        items: { seed_lingzhi: 4, seed_rice: 6, spirit_meal: 2, festival_cake: 2, sky_lantern: 3 },
        cropBoost: 0.65,
        cult: 40,
        buff: { name: '灵桃丰穰吉运', farmMult: 1.5, cultMult: 1.25, factoryMult: 1.25 },
        lanterns: 14,
        reply: (sect) => `「太虚星露已洒满阡陌，灵禾闻风抽穗！愿今岁${sect}仓廪丰实、十里灵稻飘香。这几盏孔明灯与灵桂月饼，掌门且收好。」`,
        toast: '灵桃祈福生效：灵田即刻汲露催熟，全宗门耕作吉运 1.5×！',
      },
      {
        id: 'forge',
        label: '祈愿神兵淬炼福运',
        shortName: '太虚淬兵大愿',
        style: 'gold',
        hint: '精铁+灵石+灵石币+淬炼福运+65修为',
        items: { iron: 8, spirit_stone: 4, credits: 60, festival_cake: 2, sky_lantern: 3 },
        cult: 65,
        reforgeLuck: 1,
        restorePlayer: true,
        buff: { name: '太虚淬兵吉运', reforgeLuck: 1, farmMult: 1.2, cultMult: 1.5, factoryMult: 1.35 },
        lanterns: 14,
        reply: () => `「太虚星辉已附炉火！掌门今日若往【装备炼丹】以灵火淬炼神兵，必有星辰福运相助，早得仙品洪荒之器。」`,
        toast: '太虚淬兵福运降临：获赠精铁×8、纯化灵石×4，神兵淬炼吉运大涨！',
      },
      {
        id: 'harmony',
        label: '祈愿全宗门道心大涨',
        shortName: '春山道心大愿',
        style: 'primary',
        hint: '全体门人心情+30回满血饱+90修为+25科研',
        items: { science: 25, festival_cake: 2, sky_lantern: 4 },
        cult: 90,
        discipleMood: 30,
        discipleXp: 55,
        restorePlayer: true,
        buff: { name: '春山道心长明', farmMult: 1.3, cultMult: 1.5, factoryMult: 1.3, moodBonus: 25 },
        lanterns: 16,
        reply: () => `「看那十六盏春灯映亮星海——山门内外笑语盈庭。道心既明，纵前路万重风霜，亦无所惧。」`,
        toast: '春山道心大涨：全宗门人心情 +30、掌门修为 +90，祈福孔明灯腾空而起！',
      },
    ],
  },

  summer: {
    id: 'summer',
    festivalName: '丹火炼器会',
    portraitKey: 'su_qingqiu',
    hostName: '苏清秋',
    hostTitle: '首席剑修 · 丹火炼器会',
    sealText: '丹火',
    colors: ['#ff7847', '#ffd166', '#56f0b8', '#ff9f43'],
    intro: (sect) => [
      `「掌门快看！山前丹炉与天工熔炉火势正旺，晚霞把半个演武场都映成赤金色了！我刚温好一壶冰镇灵桃露，就等您来主持今岁${sect}的『丹火炼器会』呢！」`,
      `「盛夏阳气最烈，正是淬剑炼丹、锤炼筋骨的绝佳时节。同门都把竹骨孔明灯叠好了，掌门想先为宗门许下哪一道盛夏宏愿？」`,
    ],
    revisit: (sect, wishLabel) =>
      `「丹炉余焰犹温，晚风吹在剑穗上可凉快啦！方才掌门已经许下【${wishLabel}】，大伙儿干劲十足呢。要不要再放几盏丹火孔明灯助兴？」`,
    wishes: [
      {
        id: 'forge',
        label: '祈愿神兵淬炼福运',
        shortName: '赤焰淬剑大愿',
        style: 'gold',
        hint: '精铁×10+精铜×6+灵石×5+聚气丹×2+淬炼福运',
        items: { iron: 10, copper: 6, spirit_stone: 5, pill_qi: 2, festival_cake: 2, sky_lantern: 3 },
        cult: 80,
        reforgeLuck: 1,
        restorePlayer: true,
        buff: { name: '丹火淬兵吉运', reforgeLuck: 1, farmMult: 1.25, cultMult: 1.5, factoryMult: 1.5 },
        lanterns: 15,
        reply: () => `「好气魄！我这就把丹火再催旺三分——这批精铁灵石掌门拿去淬炼神兵，定叫诸天强敌见剑胆寒！」`,
        toast: '丹火炼器吉运加持：获精铁×10、精铜×6、灵石×5，淬兵福运暴涨！',
      },
      {
        id: 'harvest',
        label: '祈愿灵田盛夏丰收',
        shortName: '芒种灵田大愿',
        style: 'primary',
        hint: '灵芝种×5+赛博灵麦种×3+仙膳×3+催熟灵田',
        items: { seed_lingzhi: 5, seed_cyberwheat: 3, spirit_meal: 3, festival_cake: 2, sky_lantern: 3 },
        cropBoost: 0.65,
        cult: 45,
        buff: { name: '盛夏灵穰吉运', farmMult: 1.6, cultMult: 1.25, factoryMult: 1.25 },
        lanterns: 14,
        reply: () => `「夏雨润灵禾，穗浪正饱！等这一季灵谷收完，清秋亲自下厨给全宗门炖一大锅热气腾腾的灵米仙膳！」`,
        toast: '盛夏丰收祈愿达成：灵田催熟抽穗，赐稀有灵种与仙膳！',
      },
      {
        id: 'harmony',
        label: '祈愿全宗门道心大涨',
        shortName: '剑火同心大愿',
        style: 'primary',
        hint: '全宗门心情+32回满血饱+经验+70+掌门修为+95',
        items: { credits: 80, festival_cake: 2, sky_lantern: 4 },
        cult: 95,
        discipleMood: 32,
        discipleXp: 70,
        restorePlayer: true,
        buff: { name: '剑火同心吉运', farmMult: 1.3, cultMult: 1.5, factoryMult: 1.35, moodBonus: 28 },
        lanterns: 16,
        reply: (sect) => `「灯火映剑影，同门皆欢颜——有掌门在前领路，${sect}的每一个夏天都滚烫炽热！」`,
        toast: '剑火同心生效：全宗门人心情 +32、实战经验 +70，丹火烟花照亮夜空！',
      },
    ],
  },

  autumn: {
    id: 'autumn',
    festivalName: '中秋星灯夜',
    portraitKey: 'lin_shuang',
    hostName: '林霜',
    hostTitle: '旧世机甲匠师 · 中秋星灯夜',
    sealText: '星灯',
    colors: ['#5ff4ff', '#ffd166', '#ffb347', '#c084fc'],
    intro: (sect) => [
      `「掌门别盯产线啦，快抬头看今晚这轮满月！我偷偷把旧世全息灵阵嵌进了古法竹骨灯里，再配一笼刚出屉的灵桂月饼——这才是咱们${sect}『中秋星灯夜』的排面！」`,
      `「桂香混着松脂味飘满整个山谷，连最板正的巡逻弟兄都笑开了花。快把您的中秋祈愿刻进头号星灯吧，我倒数三声一起放飞！」`,
    ],
    revisit: (sect, wishLabel) =>
      `「月色正好，全息星灯还在云层里划光轨呢！掌门方才许下的【${wishLabel}】我已经记进宗门星历啦。要不要再点一轮天工花灯？」`,
    wishes: [
      {
        id: 'harmony',
        label: '祈愿全宗门道心大涨',
        shortName: '月圆同心大愿',
        style: 'primary',
        hint: '全宗门心情+35回满血饱+100修为+35科研+月饼×3',
        items: { science: 35, festival_cake: 3, sky_lantern: 4 },
        cult: 100,
        discipleMood: 35,
        discipleXp: 75,
        restorePlayer: true,
        buff: { name: '中秋月圆吉运', farmMult: 1.35, cultMult: 1.5, factoryMult: 1.5, moodBonus: 30 },
        lanterns: 18,
        reply: () => `「三、二、一——发射！哇，全息星灯把云海都染成琉璃色了！今晚全宗门都会记住这份团圆暖意呢！」`,
        toast: '中秋星灯升空：全宗门心情 +35、掌门修为 +100、悟道科研 +35！',
      },
      {
        id: 'forge',
        label: '祈愿神兵淬炼与天工福运',
        shortName: '天工星辉大愿',
        style: 'gold',
        hint: '科研×45+精铁×8+精铜×8+灵石×4+淬炼与产线福运',
        items: { science: 45, iron: 8, copper: 8, spirit_stone: 4, festival_cake: 2, sky_lantern: 3 },
        cult: 75,
        reforgeLuck: 1,
        restorePlayer: true,
        buff: { name: '天工星辉吉运', reforgeLuck: 1, farmMult: 1.25, cultMult: 1.35, factoryMult: 1.6 },
        lanterns: 15,
        reply: () => `「天工算力与月华同频！今晚无论是去淬炼洪荒词条神兵，还是拉满自动产线，保证一路绿灯顺风顺水！」`,
        toast: '天工星辉吉运达成：科研 +45、冶炼军材入库，淬兵与产线吉运双增！',
      },
      {
        id: 'harvest',
        label: '祈愿秋收万斛·灵田丰收',
        shortName: '金秋万斛大愿',
        style: 'primary',
        hint: '灵石币×120+稀有灵种+仙膳×3+催熟灵田',
        items: { credits: 120, seed_lingzhi: 4, seed_cyberwheat: 3, spirit_meal: 3, festival_cake: 2, sky_lantern: 3 },
        cropBoost: 0.65,
        cult: 50,
        buff: { name: '金秋丰收吉运', farmMult: 1.6, cultMult: 1.25, factoryMult: 1.3 },
        lanterns: 14,
        reply: () => `「秋风过处稻浪如金！我顺手把灵泉灌溉阵列调到最优频率，明早保准满仓大丰收！」`,
        toast: '金秋丰收生效：灵田大幅催熟，获灵石币×120 与稀有灵种仙膳！',
      },
    ],
  },

  winter: {
    id: 'winter',
    festivalName: '岁末守岁宴',
    portraitKey: 'shen_wanshan',
    hostName: '沈万山',
    hostTitle: '青云商会大掌柜 · 岁末守岁宴',
    sealText: '守岁',
    colors: ['#ff4d4d', '#ffd166', '#ff9f43', '#ffeaa7'],
    intro: (sect) => [
      `「哈哈哈哈！瑞雪兆丰年，老沈给掌门拜早年啦！瞧外面大雪纷飞，大殿里头炭火通红、灵桂佳酿飘香——今晚『岁末守岁宴』，咱们收起算盘，只话情谊！」`,
      `「这一年来，${sect}从荒原一点残火一路兴盛到如今气象，老沈看在眼里、佩服在心里。乘着守岁钟声，掌门请择一桩开年大吉愿，老沈亲手为您点响头一挂天工焰火！」`,
    ],
    revisit: (sect, wishLabel) =>
      `「外头瑞雪飘得正密，屋里热酒刚温好！方才掌门已为${sect}求得【${wishLabel}】，来年定是红红火火！来，要不要再放一轮迎春孔明灯？」`,
    wishes: [
      {
        id: 'harvest',
        label: '祈愿瑞雪兆丰·财源灵田齐盛',
        shortName: '瑞雪兆丰大愿',
        style: 'gold',
        hint: '灵石币×180+灵芝种×5+仙膳×4+催熟灵田',
        items: { credits: 180, seed_lingzhi: 5, spirit_meal: 4, festival_cake: 2, sky_lantern: 3 },
        cropBoost: 0.65,
        cult: 55,
        buff: { name: '瑞雪兆丰吉运', farmMult: 1.6, cultMult: 1.3, factoryMult: 1.35 },
        lanterns: 16,
        reply: (sect) => `「好彩头！瑞雪盖灵田，来岁粮满仓、金满库，青云商路必随${sect}红火万年！」`,
        toast: '瑞雪兆丰大吉：贺岁灵石币 +180、灵田催熟、全宗门丰收吉运 1.6×！',
      },
      {
        id: 'forge',
        label: '祈愿岁火铸兵·神兵淬炼福运',
        shortName: '岁火铸兵大愿',
        style: 'gold',
        hint: '精铁×12+纯化灵石×6+聚气丹×2+淬炼福运+90修为',
        items: { iron: 12, spirit_stone: 6, pill_qi: 2, festival_cake: 2, sky_lantern: 3 },
        cult: 90,
        reforgeLuck: 1,
        restorePlayer: true,
        buff: { name: '岁火铸兵吉运', reforgeLuck: 1, farmMult: 1.3, cultMult: 1.5, factoryMult: 1.5 },
        lanterns: 16,
        reply: () => `「岁末红炉最旺兵魂！这批上等精铁与纯化灵石权作老沈的贺岁礼，祝掌门开年便淬出震古烁今的洪荒神兵！」`,
        toast: '岁火铸兵吉运生效：获精铁×12、灵石×6，神兵淬炼福运加持！',
      },
      {
        id: 'harmony',
        label: '祈愿阖宗安泰·道心万古长青',
        shortName: '阖宗安泰大愿',
        style: 'primary',
        hint: '全宗门心情拉满+经验+85+掌门全满修为+120+90币',
        items: { credits: 90, festival_cake: 3, sky_lantern: 4 },
        cult: 120,
        discipleMood: 40,
        discipleXp: 85,
        restorePlayer: true,
        buff: { name: '守岁道心长青', farmMult: 1.4, cultMult: 1.6, factoryMult: 1.4, moodBonus: 35 },
        lanterns: 20,
        reply: (sect) => `「爆竹声声辞旧岁，孔明灯暖照人心！愿${sect}岁岁常欢愉，万载道统长青不灭！」`,
        toast: '守岁阖宗安泰：全体门人心情拉满、掌门修为 +120，漫天红金烟花齐放！',
      },
    ],
  },
};

function getFestivalClaimKey(game, id) {
  return `y${game?.year || 1}_${id || 'spring'}_d${game?.day || 1}`;
}

function getFestivalClaimedWish(game, script, claimKey) {
  if (!game || !claimKey) return null;
  let raw = null;
  if (game.festivalClaimed) {
    if (Array.isArray(game.festivalClaimed)) {
      if (game.festivalClaimed.includes(claimKey)) raw = true;
    } else if (typeof game.festivalClaimed === 'object' && Object.hasOwn(game.festivalClaimed, claimKey) && game.festivalClaimed[claimKey]) {
      raw = game.festivalClaimed[claimKey];
    }
  }
  if (!raw && game.festivalWishClaimed && typeof game.festivalWishClaimed === 'object' && Object.hasOwn(game.festivalWishClaimed, claimKey)) {
    raw = game.festivalWishClaimed[claimKey];
  }
  if (!raw) return null;
  return script.wishes.find(w => w.id === raw)?.shortName
    || (typeof raw === 'string' ? raw : `${script.festivalName}吉愿`);
}

function openFestivalRevisitDialogue(game, script, prevWish) {
  const sect = game?.sectName || '太初本宗';
  return openNpcDialogue(game, {
    portraitKey: script.portraitKey,
    name: script.hostName,
    title: script.hostTitle,
    sealText: script.sealText,
    festivalTheme: true,
    text: script.revisit(sect, prevWish),
    choices: [
      {
        label: '放飞祈福孔明灯',
        style: 'gold',
        onClick: (g) => {
          launchFestivalLanterns(g, 10, script.colors);
          try {
            g?.toast?.(`十盏祈福孔明灯升空，${script.festivalName}灯火璀璨！`, 'good');
          } catch (e) { /* 静默 */ }
        },
      },
      { label: '共赏佳节，稍后再叙', style: 'ghost' },
    ],
  });
}

function applyFestivalWish(game, script, wish, claimKey) {
  const liveKey = getFestivalClaimKey(game, script.id);
  const already = getFestivalClaimedWish(game, script, claimKey) || getFestivalClaimedWish(game, script, liveKey);
  if (already) {
    try {
      game?.toast?.(`本季【${script.festivalName}】赐福已领取（${already}），不可重复领取！`, 'warn');
    } catch (e) { /* 静默 */ }
    openFestivalRevisitDialogue(game, script, already);
    return;
  }
  const sect = game?.sectName || '太初本宗';
  // 1. 发放物品
  for (const [itemId, qty] of Object.entries(wish.items || {})) safeAddItem(game, itemId, qty);
  // 2. 掌门修为与状态
  if (game?.player) {
    if (wish.cult) game.player.cult = (game.player.cult || 0) + wish.cult;
    if (wish.restorePlayer) {
      game.player.hp = game.player.maxHp || game.player.hp || 130;
      game.player.qi = game.player.maxQi || game.player.qi || 100;
      game.player.sanity = 100;
      game.player.hunger = 100;
    }
  }
  // 3. 门人心情、补给与历练（严格跳过已阵亡门人与临时盟友援军，杜绝死而复生或误刷加成）
  const dMood = wish.discipleMood || 25;
  if (Array.isArray(game?.disciples)) {
    for (const d of game.disciples) {
      if (!d || d.dead || (typeof d.hp === 'number' && d.hp <= 0) || d._isAllyReinforcement) continue;
      d.mood = Math.min(100, (d.mood ?? 80) + dMood);
      if (wish.discipleMood) {
        d.hunger = 100;
        d.hp = d.maxHp || d.hp || 100;
      }
      if (wish.discipleXp) grantDiscipleXp(d, wish.discipleXp, game);
    }
  }
  // 4. 灵田即时催熟（按 CROPS[id].growTime 真实推进 65%）
  const grown = wish.cropBoost ? boostLoadedCrops(game, wish.cropBoost) : 0;
  // 5. 佳节增益与淬炼福运标记（100% 对齐 strategy.js getFestivalMultipliers 与 festivalClaimed 存档格式）
  if (game) {
    const day = game.day || 1;
    const b = wish.buff || {};
    const cropMult = b.cropMult || b.farmMult || 1.5;
    const reforgeLuck = b.reforgeLuck ? 0.45 : 0.25;
    game.festivalBuff = {
      id: script.id,
      festivalId: script.id,
      festivalName: script.festivalName,
      name: b.name || script.festivalName,
      wishId: wish.id,
      wishLabel: wish.shortName,
      day,
      expiresDay: day + 2,
      cropMult,
      farmMult: cropMult,
      cultMult: b.cultMult || 1.5,
      factoryMult: b.factoryMult || 1.5,
      reforgeLuck,
      ...(b.moodBonus ? { moodBonus: b.moodBonus } : {}),
    };
    if (wish.reforgeLuck) game.festivalReforgeLuck = (game.festivalReforgeLuck || 0) + 1;
    if (!game.festivalWishClaimed || typeof game.festivalWishClaimed !== 'object') game.festivalWishClaimed = {};
    game.festivalWishClaimed[claimKey] = wish.shortName;
    if (liveKey !== claimKey) game.festivalWishClaimed[liveKey] = wish.shortName;
    if (Array.isArray(game.festivalClaimed)) {
      const m = {};
      for (const k of game.festivalClaimed) if (typeof k === 'string') m[k] = true;
      game.festivalClaimed = m;
    } else if (!game.festivalClaimed || typeof game.festivalClaimed !== 'object') {
      game.festivalClaimed = {};
    }
    game.festivalClaimed[claimKey] = wish.id;
    if (liveKey !== claimKey) game.festivalClaimed[liveKey] = wish.id;
    if (game.festivalActive && typeof game.festivalActive === 'object') {
      game.festivalActive.claimed = true;
      game.festivalActive.wished = true;
      game.festivalActive.wishId = wish.id;
      game.festivalActive.wishLabel = wish.shortName;
    }
  }
  // 6. 放飞孔明灯、烟花、漂浮字与纪事日志
  launchFestivalLanterns(game, wish.lanterns || 14, script.colors);
  try {
    const px = game?.player?.x ?? 704, py = game?.player?.y ?? 704;
    game?.spawnFloat?.(px, py - 28, `${wish.shortName}达成！`, '#ffd97d');
    const extraGrow = grown > 0 ? `（${grown} 株灵田即刻抽穗！）` : '';
    game?.toast?.(`${wish.toast}${extraGrow}`, 'good');
    game?.addLog?.(`【${script.festivalName}】${script.hostName}与掌门共放孔明灯，许下【${wish.shortName}】，全宗门喜气洋洋！`, 'gold');
    game?.ui?.refreshAll?.();
  } catch (e) { /* 静默 */ }

  // 7. 弹出佳节主持人温馨回礼结语
  openNpcDialogue(game, {
    portraitKey: script.portraitKey,
    name: script.hostName,
    title: script.hostTitle,
    sealText: script.sealText,
    festivalTheme: true,
    text: wish.reply(sect),
    choices: [
      {
        label: '再放飞一盏孔明灯',
        style: 'gold',
        keepOpen: true,
        onClick: (g) => {
          launchFestivalLanterns(g, 8, script.colors);
          try { g?.toast?.(`祈福孔明灯冉冉升入夜空，映亮${sect}山门！`, 'good'); } catch (e) { /* 静默 */ }
        },
      },
      { label: '同庆佳节，告辞', style: 'primary' },
    ],
  });
}

/**
 * 打开四季仙侠佳节专属立绘剧情与许愿对话。
 * @param {object} game 游戏实例
 * @param {'spring'|'summer'|'autumn'|'winter'|number|object} [festivalId] 佳节标识，缺省自动按当前季节/佳节判定
 */
export function openFestivalDialogue(game, festivalId) {
  const id = resolveFestivalId(game, festivalId);
  const script = FESTIVAL_DIALOGUES[id] || FESTIVAL_DIALOGUES.spring;
  const sect = game?.sectName || '太初本宗';
  const claimKey = getFestivalClaimKey(game, id);
  const prevWish = getFestivalClaimedWish(game, script, claimKey);

  if (prevWish) return openFestivalRevisitDialogue(game, script, prevWish);

  const festSession = captureSessionSnapshot(game);
  return openNpcDialogue(game, {
    portraitKey: script.portraitKey,
    name: script.hostName,
    title: script.hostTitle,
    sealText: script.sealText,
    festivalTheme: true,
    _sessionSnap: festSession,
    text: script.intro(sect),
    choices: script.wishes.map((w) => ({
      label: w.label,
      style: w.style,
      hint: w.hint,
      onClick: (g) => {
        if (!isSessionSnapshotValid(festSession, g)) return;
        applyFestivalWish(g, script, w, claimKey);
      },
    })),
  });
}

// ───────────────────────── 第四境 · 山河有忆：《南关一夜》与太古山灵高潮演出 ─────────────────────────
const GUARDIAN_LORE_META = {
  guardian_frost_stag: {
    name: '霜角天鹿·灵使', title: '听雪谷太古守护山灵', seal: '霜角', basin: '北山·听雪谷',
    intro: [
      '「寒霜掠过听雪谷的松针，一尊踏雪而来的玉角灵影停在断崖之上——它的鹿角间凝着千年冰晶，双眸沉静却透着微愠。」',
      '「山脉有息，冰雪有纪。凡人连日破岩开采、灵炉轰鸣，惊醒了北山沉眠的霜脉。今日到此，汝欲与听雪谷结下何种因果？」',
    ],
  },
  guardian_furnace_rhino: {
    name: '吞炉玄犀·灵使', title: '铸岳岭太古守护山灵', seal: '吞炉', basin: '西山·铸岳岭',
    intro: [
      '「西岭赤岩震颤，熔流般的灵光在洞壁间奔涌！吞炉玄犀的灵使自赤铁雾霭中现身，周身散发着古炉炙热之气。」',
      '「你们在铸岳山腹凿出的矿道与超频共鸣炉，正抽干古岳地火！若无敬畏之心，西山铁脉必将反噬其主——给出你的抉择吧。」',
    ],
  },
  guardian_hundred_eye: {
    name: '百目遗傀·灵使', title: '归墟道太古守护山灵', seal: '百目', basin: '东山·归墟道',
    intro: [
      '「东山归墟断壁间，百道青铜灵纹依次亮起，古老机关与地脉共鸣化作一缕清冷灵影，静静审视着眼前的宗门掌门。」',
      '「旧世遗脉与古山灵气交织千年，如今因汝等掘开东关岩廊而重见天日。是借此缔约共生，还是强行镇压掠夺？」',
    ],
  },
  guardian_spring_salamander: {
    name: '洄岫灵使', title: '渡云泽负泉巨螈·太古山灵', seal: '洄岫', basin: '南山·渡云泽',
    intro: [
      '「南山石壁裂开幽蓝水雾，千年暗泉轰然倒涌！负泉巨螈·洄岫的灵使踏浪而出，碧发如瀑，额间水晶灵印泛起寒芒。」',
      '「山腹暗泉滋养渡云泽千载，如今却被凿山与灵炉震得灵脉失衡。掌门，你亲手凿开的每一寸山河，此刻都在等待你的回应。」',
    ],
  },
};

/**
 * 弹出《南关一夜》多幕沉浸高潮演出对话框（供 PassSiege.triggerNightOfSouthPass 直接调用）。
 * 自动联动 64×64 动态眨眼与 5 种微表情（守关老将秦镇山/驻关守将 × 洄岫灵使），提供三大命运抉择：
 * `'hold_open'`（死守渡口迎难民 → 归灯誓）、`'seal_gate'`（急封灵门保城防）、`'pacify_spring'`（鸣钟安抚洄岫引泉解围 → 敬山礼）。
 * @param {object} game 游戏实例
 * @param {{ commander?: object, passName?: string, refugeeCount?: number, hasWarningBell?: boolean, hasMountainCharm?: boolean, onChoice?: (choiceId: string, game: object) => any, resolveChoice?: (choiceId: string, game: object) => any, onClose?: (game: object) => void, skipEpilogue?: boolean }} [opts]
 */
export function openSouthPassNightDialogue(game, opts = {}) {
  const sect = game?.sectName || '太初本宗';
  const passName = opts.passName || '南关·渡云关';
  const refugees = Math.max(1, Math.floor(Number(opts.refugeeCount) || 18));
  const cmd = opts.commander && typeof opts.commander === 'object' ? opts.commander : null;
  const cmdKey = cmd ? resolveKey(cmd.portraitKey || getPortraitKeyForDisciple(cmd)) : 'pass_veteran';
  const cmdName = cmd?.name || '秦镇山';
  const cmdTitle = cmd ? `${passName}守将` : '渡云关守关老将';
  const cmdSeal = cmd ? String(cmd.name || '镇关').slice(0, 2) : '镇关';
  const hasBell = Boolean(opts.hasWarningBell);
  const hasCharm = Boolean(opts.hasMountainCharm || (game?.inv?.mountain_charm || 0) > 0);
  const handleChoice = typeof opts.onChoice === 'function'
    ? opts.onChoice
    : (typeof opts.resolveChoice === 'function' ? opts.resolveChoice : null);
  const southSession = captureSessionSnapshot(game, opts);

  const playSound = (s) => { try { game?.audio?.play?.(s); } catch (_) { /* 静默 */ } };

  const runResolution = (choiceId) => {
    // 严格会话令牌校验：跨槽读档或新开局后彻底丢弃陈旧《南关一夜》回调！
    if (!isSessionSnapshotValid(southSession, game)) {
      closeNpcDialogue();
      return { ok: false, stale: true, reason: 'stale_session' };
    }
    let result = null;
    if (handleChoice) {
      try { result = handleChoice(choiceId, game); } catch (e) { console.error('[portraits] SouthPass choice error', e); }
    } else if (typeof game?.resolveSouthPassChoice === 'function') {
      try { result = game.resolveSouthPassChoice(choiceId); } catch (e) { console.error('[portraits] SouthPass fallback error', e); }
    }
    if (!isSessionSnapshotValid(southSession, game)) {
      closeNpcDialogue();
      return { ok: false, stale: true, reason: 'stale_session' };
    }
    if (result && result.ok === false) return result;
    if (opts.skipEpilogue) return result;

    if (choiceId === 'hold_open') {
      playSound('gong');
      launchFestivalLanterns(game, 10, ['#ffd166', '#ff9f43', '#6ef7e8']);
      openNpcDialogue(game, {
        portraitKey: cmdKey,
        character: cmd?.appearance ? cmd : null,
        name: cmdName,
        title: `${passName}守将 · 归灯誓`,
        sealText: cmdSeal,
        stormTheme: true,
        _sessionSnap: southSession,
        actBadge: '✦ 终局 · 归灯誓 ✦',
        emotion: 'battle',
        text: [
          `「好！老夫等的就是掌门这句话——传令下去，渡口吊桥绝不落下半寸，城楼烽灯全数点亮！」`,
          `暴雨夜色中，${refugees} 名流离难民踩着泥泞火光涌入${sect}山谷，而 ${cmdName} 挺枪立于关门之前以身作盾。那一夜之后，宗门上下皆传颂【归灯誓】——此关永铭守将之名！`,
        ],
        onClose: opts.onClose,
        choices: [{ label: '铭记南关一夜，守望此灯', style: 'gold' }],
      });
    } else if (choiceId === 'seal_gate') {
      playSound('warning_bell');
      openNpcDialogue(game, {
        portraitKey: cmdKey,
        character: cmd?.appearance ? cmd : null,
        name: cmdName,
        title: `${passName}守将 · 铁壁固守`,
        sealText: cmdSeal,
        stormTheme: true,
        _sessionSnap: southSession,
        actBadge: '✦ 终局 · 铁壁关 ✦',
        emotion: 'sad',
        text: [
          `「……末将领命。玄铁重门即刻落锁，护关阵盾全功率开启！」`,
          `沉重的千斤闸轰然合拢，城防稳若磐石、敌军撞得头破血流。雨声掩盖了关外渐远的哭喊，${cmdName} 抚着冰冷的城砖长叹一声——守住了关墙，却也在山河记忆里刻下一道沉重伤痕。`,
        ],
        onClose: opts.onClose,
        choices: [{ label: '收敛心神，整顿关防', style: 'ghost' }],
      });
    } else {
      playSound('warning_bell');
      launchFestivalLanterns(game, 12, ['#6ef8ea', '#ffd97d', '#8ef5c8']);
      openNpcDialogue(game, {
        portraitKey: 'mountain_envoy',
        name: '洄岫灵使',
        title: '渡云泽太古山灵 · 敬山礼',
        sealText: '洄岫',
        stormTheme: true,
        _sessionSnap: southSession,
        actBadge: '✦ 终局 · 敬山礼 ✦',
        emotion: 'joy',
        text: [
          `悠远厚重的青铜警世钟声穿透雨幕，与暗泉灵潮产生清越共鸣！洄岫灵使眉间怒意渐渐化作澄澈碧光，抬手引动山腹灵泉奔涌而出，化作一道磅礴水幕冲溃趁夜来犯的敌阵！`,
          `「你们没有忘记倾听山河的呼吸。今夜渡云关人灵两安，此泉愿为${sect}守望南疆——凡行【敬山礼】者，山水必不相负。」`,
        ],
        onClose: opts.onClose,
        choices: [{ label: '谢过洄岫灵使，山水同契', style: 'primary' }],
      });
    }
    return result;
  };

  const openAct3 = () => {
    if (!isSessionSnapshotValid(southSession, game)) { closeNpcDialogue(); return null; }
    const pacifyNote = (hasBell || hasCharm)
      ? '（已备警世灵钟/安魂符，安抚洄岫引暗泉冲溃敌阵，凝聚【敬山礼】！）'
      : '（鸣钟致敬山灵平息暗泉之怒、借势退敌，凝聚【敬山礼】）';
    return openNpcDialogue(game, {
      portraitKey: cmdKey,
      character: cmd?.appearance ? cmd : null,
      name: cmdName,
      title: `${cmdTitle} · 南关抉择`,
      sealText: cmdSeal,
      stormTheme: true,
      _sessionSnap: southSession,
      actBadge: '✦ 第三幕 · 南关定夺 ✦',
      emotion: 'battle',
      text: [
        `「掌门！暗泉漫过石阶，敌军前锋距渡口只剩半箭之地，关外还有 ${refugees} 名扶老携幼的难民在拍打关门！」`,
        `「是死守渡口放他们入谷、是立时落闸保全城防，还是鸣钟安抚太古山灵洄岫借泉解围——${passName}今夜的命运，全听掌门一声令下！」`,
      ],
      onClose: opts.onClose,
      choices: [
        {
          label: '死守渡口·开闸迎难民入谷',
          style: 'gold',
          hint: '护民守关，凝聚【归灯誓】传世传统，以血肉守住南关灯火',
          onClick: () => runResolution('hold_open'),
        },
        {
          label: '急封灵门·全力保全城防',
          style: 'danger',
          hint: '立刻闭关保城防完整，将敌军挡于关外',
          onClick: () => runResolution('seal_gate'),
        },
        {
          label: '鸣钟安抚洄岫·引暗泉解围',
          style: 'primary',
          hint: pacifyNote,
          onClick: () => runResolution('pacify_spring'),
        },
      ],
    });
  };

  const openAct2 = () => {
    if (!isSessionSnapshotValid(southSession, game)) { closeNpcDialogue(); return null; }
    playSound('guardian_roar');
    return openNpcDialogue(game, {
      portraitKey: 'mountain_envoy',
      name: '洄岫灵使',
      title: '渡云泽负泉巨螈 · 太古山灵使者',
      sealText: '山灵',
      stormTheme: true,
      _sessionSnap: southSession,
      actBadge: '✦ 第二幕 · 暗泉苏醒 ✦',
      emotions: ['sad', 'angry'],
      text: [
        `南关石壁轰然震鸣，一道幽蓝水幕冲天而起！雾气深处，头生碧玉灵角的「洄岫灵使」踏浪浮现，空灵嗓音在山谷间回荡：`,
        `「凿山开脉、灵炉震地，惊扰沉眠渡云泽千年的暗泉灵脉……凡人，你们既亲手凿开山腹，今夜便须承受山河的反响！若无诚意回应，暗泉灵潮必将吞没此关！」`,
      ],
      onClose: opts.onClose,
      choices: [
        {
          label: '回到关楼，与守将定夺南关命运',
          style: 'gold',
          onClick: () => openAct3(),
        },
      ],
    });
  };

  playSound('warning_bell');
  return openNpcDialogue(game, {
    portraitKey: cmdKey,
    character: cmd?.appearance ? cmd : null,
    name: cmdName,
    title: `${cmdTitle} · 《南关一夜》`,
    sealText: cmdSeal,
    stormTheme: true,
    _sessionSnap: southSession,
    actBadge: '✦ 第一幕 · 暴雨临关 ✦',
    emotions: ['angry', 'sad'],
    text: [
      `暴雨倾盆，夜色压城！${passName}城楼烽火在狂风中明灭不定，${cmdName} 披着湿透的玄铁残甲大步迎上石阶，铁声铿然：`,
      `「报掌门！南山腹地暗泉突发异动，震裂了半段山崖；更糟的是，敌军趁夜色掩护逼近关口，关外还涌来 ${refugees} 名避祸的流民百姓——这关楼脚下，连山灵都醒了！」`,
    ],
    onClose: opts.onClose,
    choices: [
      {
        label: '登临南关城楼，俯察暗泉异动',
        style: 'primary',
        onClick: () => openAct2(),
      },
    ],
  });
}

/**
 * 弹出太古守护山灵遭遇与四结局决议对话（供 Ecology / UI 调用）。
 * 支持 `'pact'`（缔约）、`'appease'`（安抚）、`'guide'`（迁引）、`'slay'`（镇杀）。
 * @param {object} game 游戏实例
 * @param {{ guardianId?: string, guardianName?: string, basinName?: string, disturbance?: number, hasCharm?: boolean, onResolve?: (action: string, game: object) => any, onClose?: (game: object) => void }} [opts]
 */
export function openGuardianEncounterDialogue(game, opts = {}) {
  const gid = opts.guardianId || 'guardian_spring_salamander';
  const meta = Object.hasOwn(GUARDIAN_LORE_META, gid) ? GUARDIAN_LORE_META[gid] : GUARDIAN_LORE_META.guardian_spring_salamander;
  const hasCharm = Boolean(opts.hasCharm || (game?.inv?.mountain_charm || 0) > 0);
  const dist = Number.isFinite(Number(opts.disturbance)) ? Math.round(Number(opts.disturbance)) : null;
  const distLine = dist !== null ? `（当前流域扰动度：${dist}/100${hasCharm ? ' · 已携带【山灵安魂符】' : ''}）` : '';
  const pages = [...meta.intro];
  if (distLine) pages[pages.length - 1] = `${pages[pages.length - 1]}\n${distLine}`;
  const resolveFn = typeof opts.onResolve === 'function' ? opts.onResolve : null;
  const guardSession = captureSessionSnapshot(game, opts);

  const safeResolve = (action, g) => {
    if (!isSessionSnapshotValid(guardSession, g)) {
      closeNpcDialogue();
      return { ok: false, stale: true, reason: 'stale_session' };
    }
    return resolveFn?.(action, g);
  };

  try { game?.audio?.play?.('guardian_roar'); } catch (_) {}

  return openNpcDialogue(game, {
    portraitKey: 'mountain_envoy',
    name: opts.guardianName ? `${opts.guardianName}·灵使` : meta.name,
    title: opts.basinName ? `${opts.basinName} · 太古守护山灵` : meta.title,
    sealText: meta.seal,
    stormTheme: true,
    _sessionSnap: guardSession,
    actBadge: '✦ 山灵现世 · 四道抉择 ✦',
    emotions: ['sad', 'battle'],
    text: pages,
    onClose: opts.onClose,
    choices: [
      {
        label: hasCharm ? '献安魂符·缔结山灵之契' : '诚心缔结山灵之契',
        style: 'primary',
        hint: '与太古山灵立契共生，获得永久流域灵脉恩泽',
        onClick: (g) => safeResolve('pact', g),
      },
      {
        label: '鸣钟安抚·请山灵归眠',
        style: 'gold',
        hint: '大幅降低流域扰动，平息山灵怒意并凝聚【敬山礼】',
        onClick: (g) => safeResolve('appease', g),
      },
      {
        label: '疏导地脉·礼送山灵迁引',
        style: 'ghost',
        hint: '引流暗泉地脉为山灵另辟清幽灵境，兼顾开发与生态',
        onClick: (g) => safeResolve('guide', g),
      },
      {
        label: '拔剑镇杀·夺取太古精魄',
        style: 'danger',
        hint: '与太古守护山灵决战，胜后夺取稀珍【太古山灵精魄】',
        onClick: (g) => safeResolve('slay', g),
      },
    ],
  });
}
