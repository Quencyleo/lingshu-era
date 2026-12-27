// 《灵枢纪元》Hi-Bit 2× 高密像素软件光栅内核（100% 零 DOM 核心，浏览器与无头 Node 同构运行）
// 职责：
//   1. 宋韵仙侠 5 阶色相偏移色板（PALETTES）与动态色阶生成器（ramp），全量预打包为小端 0xAABBGGRR uint32
//   2. 单字节材质掩码（MAT）与零 GC 静态复用 256×256 临时缓冲池（SCRATCH_U32 / SNAP_U32 / PART / MAT）
//   3. PixelSurface 像素图元（含笔触期 L-Corner 裁剪、2.5D 建筑块/飞檐瓦顶、有机树冠团簇、锁定印章）
//   4. 单遍融合 finish()：受保护内部 De-Orphan -> 非对称 Part-AO + 左上天光边缘 -> 材质感知 Hue-Shifted Sel-Out -> 稀疏自发光蒙版

const DEFAULT_ARENA_CAP = 256 * 256; // 65536 px，覆盖 192×224 大型建筑无额外分配
let _arenaCap = DEFAULT_ARENA_CAP;
let _scratchBuf = new ArrayBuffer(_arenaCap * 4);
let SCRATCH_U32 = new Uint32Array(_scratchBuf);
let _snapBuf = new ArrayBuffer(_arenaCap * 4);
let SNAP_U32 = new Uint32Array(_snapBuf);
let SCRATCH_PART = new Uint8Array(_arenaCap);
let SCRATCH_MAT = new Uint8Array(_arenaCap);
let _arenaBusy = false;

function ensureArena(pixelCount) {
  if (pixelCount <= _arenaCap) return;
  let nextCap = _arenaCap;
  while (nextCap < pixelCount) nextCap *= 2;
  _arenaCap = nextCap;
  _scratchBuf = new ArrayBuffer(_arenaCap * 4);
  SCRATCH_U32 = new Uint32Array(_scratchBuf);
  _snapBuf = new ArrayBuffer(_arenaCap * 4);
  SNAP_U32 = new Uint32Array(_snapBuf);
  SCRATCH_PART = new Uint8Array(_arenaCap);
  SCRATCH_MAT = new Uint8Array(_arenaCap);
}

function clampByte(v) {
  return v <= 0 ? 0 : (v >= 255 ? 255 : (v + 0.5) | 0);
}

function packRGBA(r, g, b, a = 255) {
  return (((a & 255) << 24) | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255)) >>> 0;
}

const _colorCache = new Map();
const MAX_COLOR_CACHE = 2048;

function parseColorToU32(col) {
  if (col === null || col === undefined) return 0;
  if (typeof col === 'number') return col >>> 0;
  if (typeof col !== 'string') return 0;
  const cached = _colorCache.get(col);
  if (cached !== undefined) return cached;

  let out = 0;
  const s = col.trim();
  if (s.length > 0 && s !== 'transparent') {
    if (s.charCodeAt(0) === 35) { // '#'
      const hex = s.slice(1);
      if (hex.length === 3) {
        const r = parseInt(hex[0], 16) * 17;
        const g = parseInt(hex[1], 16) * 17;
        const b = parseInt(hex[2], 16) * 17;
        out = packRGBA(r, g, b, 255);
      } else if (hex.length === 4) {
        const r = parseInt(hex[0], 16) * 17;
        const g = parseInt(hex[1], 16) * 17;
        const b = parseInt(hex[2], 16) * 17;
        const a = parseInt(hex[3], 16) * 17;
        out = packRGBA(r, g, b, a);
      } else if (hex.length === 6) {
        const n = parseInt(hex, 16);
        out = packRGBA((n >>> 16) & 255, (n >>> 8) & 255, n & 255, 255);
      } else if (hex.length === 8) {
        const n = parseInt(hex, 16);
        out = packRGBA((n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255);
      }
    } else if (s.startsWith('rgb')) {
      const m = s.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/i);
      if (m) {
        const r = clampByte(Number(m[1]));
        const g = clampByte(Number(m[2]));
        const b = clampByte(Number(m[3]));
        const a = m[4] !== undefined ? clampByte(Number(m[4]) * 255) : 255;
        out = packRGBA(r, g, b, a);
      }
    }
  }

  if (_colorCache.size >= MAX_COLOR_CACHE) _colorCache.clear();
  _colorCache.set(col, out);
  return out;
}

function mixU32(baseU32, tr, tg, tb, t, outAlpha) {
  const r = baseU32 & 255;
  const g = (baseU32 >>> 8) & 255;
  const b = (baseU32 >>> 16) & 255;
  const inv = 1 - t;
  const nr = (r * inv + tr * t + 0.5) | 0;
  const ng = (g * inv + tg * t + 0.5) | 0;
  const nb = (b * inv + tb * t + 0.5) | 0;
  return packRGBA(nr, ng, nb, outAlpha !== undefined ? outAlpha : (baseU32 >>> 24));
}

function selOutColor(nr, ng, nb, darkT, inkR, inkG, inkB, inkT, alpha) {
  const d = 1 - darkT;
  const dr = nr * d;
  const dg = ng * d;
  const db = nb * d;
  const inv = 1 - inkT;
  const or = (dr * inv + inkR * inkT + 0.5) | 0;
  const og = (dg * inv + inkG * inkT + 0.5) | 0;
  const ob = (db * inv + inkB * inkT + 0.5) | 0;
  return packRGBA(or, og, ob, alpha);
}

function freezePal(hi, lt, b, md, dk) {
  return Object.freeze({
    hi: parseColorToU32(hi),
    lt: parseColorToU32(lt),
    b: parseColorToU32(b),
    md: parseColorToU32(md),
    dk: parseColorToU32(dk),
  });
}

// 1-byte 材质位掩码（零额外内存）
export const MAT = Object.freeze({
  SOLID: 0,
  EMISSIVE: 1,
  SPARKLE: 2,
  NO_OUTLINE: 4,
  ORGANIC: 8,
  CRYSTAL: 16,
  METAL: 32,
  DITHER: 64,
  STAMP_LOCK: 128,
});

// 宋韵仙侠 5 阶色相偏移色板（高光偏暖金、暗部偏宋墨靛紫，预打包 0xAABBGGRR uint32）
export const PALETTES = Object.freeze({
  ink:        freezePal('#6b758c', '#4b556b', '#30384c', '#1e2234', '#110c1e'),
  stone:      freezePal('#b8c6d4', '#8ea0b2', '#647588', '#425064', '#263042'),
  timber:     freezePal('#deb27e', '#bc8652', '#925e34', '#663c22', '#3d2218'),
  terracotta: freezePal('#e89d76', '#cb714d', '#a44b34', '#742e28', '#471a20'),
  jade:       freezePal('#d8fcf4', '#8ee8d8', '#43b8a6', '#227c7a', '#124652'),
  bronze:     freezePal('#f2d896', '#cfa356', '#a07234', '#6e4722', '#3f2618'),
  gold:       freezePal('#fff5b8', '#f8d568', '#daa02c', '#a6681c', '#693a16'),
  ember:      freezePal('#fff9c4', '#fde047', '#f97316', '#dc2626', '#991b1b'),
  foliage:    freezePal('#a3d48c', '#72b068', '#488450', '#2b5b3e', '#18382c'),
  water:      freezePal('#c4f2f8', '#76cedc', '#3d9ab2', '#226984', '#143e58'),
  ice:        freezePal('#f2fdff', '#bceefc', '#78cbe8', '#4292be', '#225884'),
  lacquer:    freezePal('#f28b82', '#cf4844', '#9e262b', '#6b1622', '#3d0c1a'),
  crystal:    freezePal('#f0ffff', '#9ae2e4', '#4cb8c8', '#1d7e9e', '#0d4a6e'),
});

// 动态构建 5 阶色相偏移色板（默认亮部向暖宣金 #fff2d6 偏移，暗部向宋靛紫 #1c1236 偏移）
export function ramp(baseHex, opts = null) {
  const baseU = parseColorToU32(baseHex);
  const alpha = opts && opts.alpha !== undefined ? clampByte(opts.alpha) : ((baseU >>> 24) || 255);
  const warmU = opts && opts.warm ? parseColorToU32(opts.warm) : 0xffd6f2ff; // #fff2d6
  const coolU = opts && opts.cool ? parseColorToU32(opts.cool) : 0xff36121c; // #1c1236
  const contrast = (opts && Number.isFinite(opts.contrast)) ? opts.contrast : 1;
  const hiT = Math.min(0.82, 0.48 * contrast);
  const ltT = Math.min(0.55, 0.22 * contrast);
  const mdT = Math.min(0.60, 0.30 * contrast);
  const dkT = Math.min(0.82, 0.56 * contrast);

  const wr = warmU & 255, wg = (warmU >>> 8) & 255, wb = (warmU >>> 16) & 255;
  const cr = coolU & 255, cg = (coolU >>> 8) & 255, cb = (coolU >>> 16) & 255;

  return Object.freeze({
    hi: mixU32(baseU, wr, wg, wb, hiT, alpha),
    lt: mixU32(baseU, wr, wg, wb, ltT, alpha),
    b:  packRGBA(baseU & 255, (baseU >>> 8) & 255, (baseU >>> 16) & 255, alpha),
    md: mixU32(baseU, cr, cg, cb, mdT, alpha),
    dk: mixU32(baseU, cr, cg, cb, dkT, alpha),
  });
}

function resolvePalette(pal) {
  if (!pal) return PALETTES.stone;
  if (typeof pal === 'string') return PALETTES[pal] || ramp(pal);
  return {
    hi: parseColorToU32(pal.hi ?? pal.lt ?? pal.b),
    lt: parseColorToU32(pal.lt ?? pal.b),
    b:  parseColorToU32(pal.b),
    md: parseColorToU32(pal.md ?? pal.dk ?? pal.b),
    dk: parseColorToU32(pal.dk ?? pal.md ?? pal.b),
  };
}

// 笔触期 L-Corner 裁剪（仅用于 1px 线段与曲线，绝不破坏合成后的精绘眼眸/铆钉细节）
function pruneStrokeLCorners(pts) {
  const n = pts.length;
  if (n < 3) return pts;
  const out = [pts[0]];
  let i = 1;
  while (i < n - 1) {
    const prev = out[out.length - 1];
    const next = pts[i + 1];
    if (Math.abs(next[0] - prev[0]) === 1 && Math.abs(next[1] - prev[1]) === 1) {
      i += 1;
      continue;
    }
    out.push(pts[i]);
    i += 1;
  }
  out.push(pts[n - 1]);
  return out;
}

const DEORPHAN_IMMUNE = MAT.EMISSIVE | MAT.SPARKLE | MAT.DITHER | MAT.STAMP_LOCK;
const N8_DX = [-1, 0, 1, -1, 1, -1, 0, 1];
const N8_DY = [-1, -1, -1, 0, 0, 1, 1, 1];

export class PixelSurface {
  constructor(w, h, opts = null) {
    const iw = Math.max(1, w | 0);
    const ih = Math.max(1, h | 0);
    const len = iw * ih;
    const usePooled = Boolean(opts && (opts._ownedPool || (opts.pooled && !_arenaBusy)));

    this.w = iw;
    this.h = ih;
    this.len = len;
    this._pooled = usePooled;
    this._emissiveRgba = null;
    this.emissivePx = 0;
    this._finished = false;

    if (usePooled) {
      ensureArena(len);
      this.u32 = SCRATCH_U32.subarray(0, len);
      this.rgba = new Uint8ClampedArray(_scratchBuf, 0, len * 4);
      this.part = SCRATCH_PART.subarray(0, len);
      this.mat = SCRATCH_MAT.subarray(0, len);
      this.u32.fill(0);
      this.part.fill(0);
      this.mat.fill(0);
    } else {
      const buf = new ArrayBuffer(len * 4);
      this.u32 = new Uint32Array(buf);
      this.rgba = new Uint8ClampedArray(buf);
      this.part = new Uint8Array(len);
      this.mat = new Uint8Array(len);
    }
  }

  clear() {
    this.u32.fill(0);
    this.part.fill(0);
    this.mat.fill(0);
    this._emissiveRgba = null;
    this.emissivePx = 0;
    this._finished = false;
    return this;
  }

  _plot(ix, iy, u, part, mat) {
    const w = this.w;
    if (ix < 0 || ix >= w || iy < 0 || iy >= this.h) return;
    const idx = iy * w + ix;
    const sa = u >>> 24;
    if (sa === 255) {
      this.u32[idx] = u;
      this.part[idx] = part;
      this.mat[idx] = mat;
      return;
    }
    if (sa === 0) {
      this.u32[idx] = 0;
      this.part[idx] = 0;
      this.mat[idx] = 0;
      return;
    }
    const dst = this.u32[idx];
    const da = dst >>> 24;
    if (da === 0) {
      this.u32[idx] = u;
      if (sa >= 128) {
        this.part[idx] = part;
        this.mat[idx] = mat;
      }
      return;
    }
    const fa = sa / 255;
    const inv = (1 - fa) * (da / 255);
    const outA = fa + inv;
    if (outA <= 0) return;
    const sr = u & 255, sg = (u >>> 8) & 255, sb = (u >>> 16) & 255;
    const dr = dst & 255, dg = (dst >>> 8) & 255, db = (dst >>> 16) & 255;
    const nr = ((sr * fa + dr * inv) / outA + 0.5) | 0;
    const ng = ((sg * fa + dg * inv) / outA + 0.5) | 0;
    const nb = ((sb * fa + db * inv) / outA + 0.5) | 0;
    this.u32[idx] = packRGBA(nr, ng, nb, (outA * 255 + 0.5) | 0);
    if (sa >= 128 || da < 128) {
      this.part[idx] = part;
      this.mat[idx] = mat;
    }
  }

  px(x, y, col, part = 1, mat = MAT.SOLID) {
    if (col === null || col === undefined) return this;
    const u = parseColorToU32(col);
    this._plot(Math.round(x), Math.round(y), u, part & 255, mat & 255);
    return this;
  }

  rect(x, y, rw, rh, col, part = 1, mat = MAT.SOLID) {
    if (col === null || col === undefined || rw <= 0 || rh <= 0) return this;
    const u = parseColorToU32(col);
    const x0 = Math.max(0, Math.round(x));
    const y0 = Math.max(0, Math.round(y));
    const x1 = Math.min(this.w, Math.round(x) + Math.round(rw));
    const y1 = Math.min(this.h, Math.round(y) + Math.round(rh));
    if (x0 >= x1 || y0 >= y1) return this;

    const p = part & 255;
    const m = mat & 255;
    const sa = u >>> 24;
    if (sa === 255) {
      const u32 = this.u32;
      const partBuf = this.part;
      const matBuf = this.mat;
      const w = this.w;
      for (let yy = y0; yy < y1; yy++) {
        let idx = yy * w + x0;
        const end = yy * w + x1;
        while (idx < end) {
          u32[idx] = u;
          partBuf[idx] = p;
          matBuf[idx] = m;
          idx++;
        }
      }
    } else {
      for (let yy = y0; yy < y1; yy++) {
        for (let xx = x0; xx < x1; xx++) {
          this._plot(xx, yy, u, p, m);
        }
      }
    }
    return this;
  }

  disc(cx, cy, rx, ry, col, part = 1, mat = MAT.SOLID) {
    if (col === null || col === undefined || rx <= 0) return this;
    const ryy = (ry !== undefined && ry !== null) ? ry : rx;
    if (ryy <= 0) return this;
    const u = parseColorToU32(col);
    const p = part & 255;
    const m = mat & 255;
    const sa = u >>> 24;
    const invRx2 = 1 / (rx * rx + 0.01);
    const invRy2 = 1 / (ryy * ryy + 0.01);
    const dyMax = Math.ceil(ryy);
    const dxMax = Math.ceil(rx);
    const icx = cx;
    const icy = cy;
    const w = this.w;
    const h = this.h;
    const u32 = this.u32;
    const partBuf = this.part;
    const matBuf = this.mat;

    for (let dy = -dyMax; dy <= dyMax; dy++) {
      const iy = Math.round(icy + dy);
      if (iy < 0 || iy >= h) continue;
      const yTerm = dy * dy * invRy2;
      if (yTerm > 1) continue;
      const row = iy * w;
      for (let dx = -dxMax; dx <= dxMax; dx++) {
        if (dx * dx * invRx2 + yTerm > 1) continue;
        const ix = Math.round(icx + dx);
        if (ix < 0 || ix >= w) continue;
        if (sa === 255) {
          const idx = row + ix;
          u32[idx] = u;
          partBuf[idx] = p;
          matBuf[idx] = m;
        } else {
          this._plot(ix, iy, u, p, m);
        }
      }
    }
    return this;
  }

  line(x0, y0, x1, y1, col, optsOrPart = null, matArg = MAT.SOLID, wArg = 1) {
    if (col === null || col === undefined) return this;
    let part = 1;
    let mat = MAT.SOLID;
    let width = 1;
    let pp = true;
    if (typeof optsOrPart === 'number') {
      part = optsOrPart;
      mat = matArg;
      width = wArg;
    } else if (optsOrPart && typeof optsOrPart === 'object') {
      if (optsOrPart.part !== undefined) part = optsOrPart.part;
      if (optsOrPart.mat !== undefined) mat = optsOrPart.mat;
      if (optsOrPart.w !== undefined) width = optsOrPart.w;
      else if (optsOrPart.width !== undefined) width = optsOrPart.width;
      if (optsOrPart.pp !== undefined) pp = optsOrPart.pp;
    }
    const u = parseColorToU32(col);
    const p = part & 255;
    const m = mat & 255;

    let ix0 = Math.round(x0), iy0 = Math.round(y0);
    const ix1 = Math.round(x1), iy1 = Math.round(y1);
    const dx = Math.abs(ix1 - ix0);
    const dy = Math.abs(iy1 - iy0);
    const sx = ix0 < ix1 ? 1 : -1;
    const sy = iy0 < iy1 ? 1 : -1;
    let err = dx - dy;

    const pts = [];
    while (true) {
      pts.push([ix0, iy0]);
      if (ix0 === ix1 && iy0 === iy1) break;
      const e2 = err << 1;
      if (e2 > -dy) { err -= dy; ix0 += sx; }
      if (e2 < dx) { err += dx; iy0 += sy; }
    }

    if (width <= 1) {
      const stroke = pp !== false ? pruneStrokeLCorners(pts) : pts;
      for (let i = 0; i < stroke.length; i++) {
        this._plot(stroke[i][0], stroke[i][1], u, p, m);
      }
    } else {
      const off = Math.floor(width * 0.5);
      for (let i = 0; i < pts.length; i++) {
        const px = pts[i][0], py = pts[i][1];
        if (width >= 3) {
          this.disc(px, py, width * 0.5, width * 0.5, u, p, m);
        } else {
          this.rect(px - off, py - off, width, width, u, p, m);
        }
      }
    }
    return this;
  }

  curve(x0, y0, cx, cy, x1, y1, col, optsOrPart = null, matArg = MAT.SOLID, rArg = 1) {
    if (col === null || col === undefined) return this;
    let part = 1;
    let mat = MAT.SOLID;
    let radius = 1;
    let pp = true;
    if (typeof optsOrPart === 'number') {
      part = optsOrPart;
      mat = matArg;
      radius = rArg;
    } else if (optsOrPart && typeof optsOrPart === 'object') {
      if (optsOrPart.part !== undefined) part = optsOrPart.part;
      if (optsOrPart.mat !== undefined) mat = optsOrPart.mat;
      if (optsOrPart.r !== undefined) radius = optsOrPart.r;
      else if (optsOrPart.radius !== undefined) radius = optsOrPart.radius;
      else if (optsOrPart.w !== undefined) radius = optsOrPart.w;
      if (optsOrPart.pp !== undefined) pp = optsOrPart.pp;
    }
    const u = parseColorToU32(col);
    const p = part & 255;
    const m = mat & 255;
    const approxLen = Math.hypot(cx - x0, cy - y0) + Math.hypot(x1 - cx, y1 - cy);
    const steps = Math.max(8, Math.ceil(approxLen * 2.5));
    const pts = [];
    let lastX = 1e9, lastY = 1e9;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const it = 1 - t;
      const px = Math.round(it * it * x0 + 2 * it * t * cx + t * t * x1);
      const py = Math.round(it * it * y0 + 2 * it * t * cy + t * t * y1);
      if (px !== lastX || py !== lastY) {
        pts.push([px, py]);
        lastX = px;
        lastY = py;
      }
    }

    if (radius <= 1) {
      const stroke = pp !== false ? pruneStrokeLCorners(pts) : pts;
      for (let i = 0; i < stroke.length; i++) {
        this._plot(stroke[i][0], stroke[i][1], u, p, m);
      }
    } else {
      const rr = radius * 0.5;
      for (let i = 0; i < pts.length; i++) {
        this.disc(pts[i][0], pts[i][1], rr, rr, u, p, m);
      }
    }
    return this;
  }

  // 有机多层体积树冠团簇（左上天光受光冠面 + 右下叶荫层，杜绝散碎杂点）
  canopy(clusters, pal, part = 1, mat = MAT.ORGANIC) {
    if (!Array.isArray(clusters) || clusters.length === 0) return this;
    const P = resolvePalette(pal || PALETTES.foliage);
    const p = part & 255;
    const m = mat & 255;
    const norm = clusters.map((c) => Array.isArray(c)
      ? { x: c[0], y: c[1], rx: c[2], ry: c[3] ?? c[2] * 0.78 }
      : { x: c.x, y: c.y, rx: c.rx, ry: c.ry ?? c.rx * 0.78 });

    // 1) 底层深荫团簇（向右下微移，营造浓密底影）
    for (let i = 0; i < norm.length; i++) {
      const c = norm[i];
      this.disc(c.x + 1, c.y + 2, c.rx, c.ry, P.dk, p, m);
    }
    // 2) 中暗过渡层
    for (let i = 0; i < norm.length; i++) {
      const c = norm[i];
      this.disc(c.x + 0.5, c.y + 1, c.rx * 0.96, c.ry * 0.94, P.md, p, m);
    }
    // 3) 主体叶团
    for (let i = 0; i < norm.length; i++) {
      const c = norm[i];
      this.disc(c.x - 0.5, c.y - 0.5, c.rx * 0.88, c.ry * 0.84, P.b, p, m);
    }
    // 4) 左上暖阳冠面
    for (let i = 0; i < norm.length; i++) {
      const c = norm[i];
      this.disc(c.x - c.rx * 0.20, c.y - c.ry * 0.26, c.rx * 0.70, c.ry * 0.62, P.lt, p, m);
    }
    // 5) 顶部受光叶冠亮脊
    for (let i = 0; i < norm.length; i++) {
      const c = norm[i];
      this.disc(c.x - c.rx * 0.30, c.y - c.ry * 0.36, Math.max(2, c.rx * 0.42), Math.max(1.5, c.ry * 0.34), P.hi, p, m);
    }
    return this;
  }

  // 2.5D 立体建筑/台座/案台方块（顶面受光 + 正立面光影过渡 + 底边锚定 + 可选青铜铆钉）
  box25D(x, y, w, h, depth, pal, part = 1, mat = MAT.SOLID, opts = null) {
    const P = resolvePalette(pal);
    const ix = Math.round(x), iy = Math.round(y);
    const iw = Math.max(2, Math.round(w));
    const ih = Math.max(1, Math.round(h));
    const id = Math.max(0, Math.round(depth));
    const pTop = (opts && opts.partTop !== undefined) ? opts.partTop : part;
    const pFront = (opts && opts.partFront !== undefined) ? opts.partFront : part;
    const m = mat & 255;

    // 顶面（受屏幕左上天光照亮）
    if (id > 0) {
      this.rect(ix, iy, iw, id, P.lt, pTop, m);
      this.rect(ix, iy, iw, 1, P.hi, pTop, m);
      this.rect(ix, iy, Math.min(2, iw), id, P.hi, pTop, m);
      if (id >= 3) {
        this.rect(ix + iw - 2, iy + 1, 2, id - 1, P.b, pTop, m);
      }
      if (!(opts && opts.noFrontLip) && id >= 2) {
        this.rect(ix + 1, iy + id - 1, iw - 2, 1, (opts && opts.softLip) ? P.b : P.hi, pTop, m);
      }
    }

    // 正立面（左亮右暗、底边深色锚定）
    const fy = iy + id;
    this.rect(ix, fy, iw, ih, P.b, pFront, m);
    if (ih >= 3 && id > 0 && !(opts && opts.noUnderLip)) {
      this.rect(ix, fy, iw, 1, P.md, pFront, m);
    }
    if (iw >= 6) {
      this.rect(ix, fy + (id > 0 ? 1 : 0), 2, Math.max(1, ih - (id > 0 ? 1 : 0)), P.lt, pFront, m);
      this.rect(ix + iw - 2, fy, 2, ih, P.md, pFront, m);
    }
    if (ih >= 4) {
      this.rect(ix, fy + ih - 2, iw, 2, P.dk, pFront, m);
    } else if (ih >= 2) {
      this.rect(ix, fy + ih - 1, iw, 1, P.dk, pFront, m);
    }

    // 可选四角锚栓铆钉
    if (opts && opts.rivets && iw >= 14 && ih >= 6) {
      const rPal = opts.rivetPal ? resolvePalette(opts.rivetPal) : PALETTES.bronze;
      const rm = MAT.METAL | MAT.STAMP_LOCK;
      for (const rx of [ix + 3, ix + iw - 6]) {
        this.rect(rx, fy + 2, 3, 2, rPal.b, pFront, rm);
        this.px(rx, fy + 2, rPal.hi, pFront, rm);
      }
    }
    return this;
  }

  // 2.5D 宋式飞檐瓦顶（微翘檐角 + 筒瓦纵棱 + 脊梁高光 + 左上受光渐变）
  roof25D(x, y, w, h, pal, part = 1, mat = MAT.SOLID, opts = null) {
    const P = resolvePalette(pal || PALETTES.terracotta);
    const ix = Math.round(x), iy = Math.round(y);
    const iw = Math.max(8, Math.round(w));
    const ih = Math.max(4, Math.round(h));
    const flare = (opts && opts.eaveFlare !== undefined) ? opts.eaveFlare : 3;
    const tileStep = Math.max(3, (opts && opts.tileStep) || 4);
    const p = part & 255;
    const m = mat & 255;
    const sw = this.w;
    const sh = this.h;
    const u32 = this.u32;
    const partBuf = this.part;
    const matBuf = this.mat;

    for (let ry = 0; ry < ih; ry++) {
      const py = iy + ry;
      if (py < 0 || py >= sh) continue;
      const t = ih > 1 ? ry / (ih - 1) : 1;
      const inset = Math.round(flare * (1 - t) * (1 - t));
      const rowX0 = ix + inset;
      const rowX1 = ix + iw - inset;
      const rowW = Math.max(2, rowX1 - rowX0);
      const invRowWm1 = 1 / (rowW - 1);
      const isBand = ry > 1 && ry < ih - 2 && (ry % 5 === 0);
      const xStart = rowX0 < 0 ? 0 : rowX0;
      const xEnd = rowX1 > sw ? sw : rowX1;
      const rowOff = py * sw;
      const tShade = t * 0.48;

      for (let rx = xStart; rx < xEnd; rx++) {
        const xn = (rx - rowX0) * invRowWm1;
        const shade = xn * 0.52 + tShade;
        const ribPhase = ((rx - ix) % tileStep + tileStep) % tileStep;
        let col;
        if (ry === 0) {
          col = xn < 0.65 ? P.hi : P.lt;
        } else if (ry === ih - 1) {
          col = P.dk;
        } else if (isBand) {
          col = shade < 0.45 ? P.b : P.md;
        } else if (ribPhase === 0) {
          col = shade < 0.38 ? P.hi : (shade < 0.72 ? P.lt : P.b);
        } else if (ribPhase === tileStep - 1) {
          col = shade < 0.40 ? P.b : (shade < 0.76 ? P.md : P.dk);
        } else {
          col = shade < 0.30 ? P.lt : (shade < 0.62 ? P.b : P.md);
        }
        if ((col >>> 24) === 255) {
          const idx = rowOff + rx;
          u32[idx] = col;
          partBuf[idx] = p;
          matBuf[idx] = m;
        } else {
          this._plot(rx, py, col, p, m);
        }
      }
    }

    // 屋脊收边与微翘翼角
    if (!(opts && opts.noRidge)) {
      const rPart = (opts && opts.partRidge !== undefined) ? opts.partRidge : p;
      this.rect(ix + flare, iy, Math.max(2, iw - flare * 2), 2, P.lt, rPart, m);
      this.rect(ix + flare + 1, iy, Math.max(1, iw - flare * 2 - 2), 1, P.hi, rPart, m);
    }
    if (flare > 0 && ih >= 5) {
      this._plot(ix - 1, iy + ih - 3, P.lt, p, m);
      this._plot(ix - 1, iy + ih - 2, P.b, p, m);
      this._plot(ix + iw, iy + ih - 3, P.b, p, m);
      this._plot(ix + iw, iy + ih - 2, P.dk, p, m);
    }
    return this;
  }

  // ASCII 像素印章（自动附带 MAT.STAMP_LOCK，受 De-Orphan 永久保护）
  stamp(rows, palMap, ox = 0, oy = 0, part = 1, mat = MAT.SOLID) {
    if (!Array.isArray(rows) || !palMap) return this;
    const baseOx = Math.round(ox);
    const baseOy = Math.round(oy);
    const defaultPart = part & 255;
    const defaultMat = (mat | MAT.STAMP_LOCK) & 255;

    for (let r = 0; r < rows.length; r++) {
      const line = rows[r];
      if (!line) continue;
      for (let c = 0; c < line.length; c++) {
        const ch = line[c];
        if (ch === '.' || ch === ' ') continue;
        const entry = palMap[ch];
        if (entry === undefined || entry === null) continue;
        let col = entry;
        let p = defaultPart;
        let m = defaultMat;
        if (Array.isArray(entry)) {
          col = entry[0];
          if (entry[1] !== undefined) m = (entry[1] | MAT.STAMP_LOCK) & 255;
          if (entry[2] !== undefined) p = entry[2] & 255;
        } else if (typeof entry === 'object') {
          col = entry.col ?? entry.color;
          if (entry.mat !== undefined) m = (entry.mat | MAT.STAMP_LOCK) & 255;
          if (entry.part !== undefined) p = entry.part & 255;
        }
        const u = parseColorToU32(col);
        if ((u >>> 24) === 0) continue;
        this._plot(baseOx + c, baseOy + r, u, p, m);
      }
    }
    return this;
  }

  // 单遍融合后期处理：De-Orphan -> Part-AO + 天光边缘 -> 材质感知 Sel-Out + 稀疏自发光提取
  finish(opts = null) {
    const w = this.w;
    const h = this.h;
    const len = this.len;
    const u32 = this.u32;
    const partBuf = this.part;
    const matBuf = this.mat;

    const profile = (opts && opts.profile) || ((w === 32 && h === 32) ? 'icon32' : 'world');
    const isIcon32 = profile === 'icon32';
    const isTile = profile === 'tile';
    const doDeOrphan = (opts && opts.deOrphan !== undefined) ? Boolean(opts.deOrphan) : !isTile;
    const doPartAO = (opts && opts.partAO !== undefined) ? Boolean(opts.partAO) : (!isIcon32 && !isTile);
    const doRim = (opts && opts.rimLight !== undefined) ? Boolean(opts.rimLight) : (!isIcon32 && !isTile);
    const doSelOut = (opts && opts.selOut !== undefined) ? Boolean(opts.selOut) : !isTile;
    const allowEmissive = (!isIcon32 && !isTile) && ((opts && opts.emissive !== undefined) ? Boolean(opts.emissive) : true);
    const emissiveHue = (opts && opts.emissiveHue) || 'auto';

    ensureArena(len);
    const snap = SNAP_U32;

    // 0) 预快照到静态 SNAP_U32 并一次性求得紧密非透明包围盒与自发光计数
    snap.set(u32, 0);
    let minX = w, maxX = -1, minY = h, maxY = -1;
    // Only the first and last opaque texels of each row affect the bounds.
    // Count emissive texels during shading, including when a halo precedes its source.
    let emissiveCount = 0;
    for (let y = 0; y < h; y++) {
      const row = y * w;
      let left = 0;
      while (left < w && (snap[row + left] >>> 24) < 160) left++;
      if (left === w) continue;
      let right = w - 1;
      while (right > left && (snap[row + right] >>> 24) < 160) right--;
      if (left < minX) minX = left;
      if (right > maxX) maxX = right;
      if (y < minY) minY = y;
      maxY = y;
    }
    if (maxY < 0) {
      this._emissiveRgba = null;
      this.emissivePx = 0;
      this._finished = true;
      return this;
    }

    // 1) 受保护内部 De-Orphan（仅扫描紧密包围盒内层，最先运行以保护 AO/Rim/Sel-Out）
    let deOrphanChanged = false;
    if (doDeOrphan && w >= 3 && h >= 3) {
      const oy0 = minY > 1 ? minY : 1;
      const oy1 = maxY < h - 1 ? maxY : h - 2;
      const ox0 = minX > 1 ? minX : 1;
      const ox1 = maxX < w - 1 ? maxX : w - 2;
      for (let y = oy0; y <= oy1; y++) {
        const row = y * w;
        for (let x = ox0; x <= ox1; x++) {
          const idx = row + x;
          const v = snap[idx];
          if ((v >>> 24) < 160 || snap[idx - 1] === v || snap[idx + 1] === v) continue;
          if ((matBuf[idx] & DEORPHAN_IMMUNE) !== 0) continue;

          // 超快路径：任意 4 邻域同色则 dInf=0 必非孤立杂点（跳过 >95% 像素）
          const vL = snap[idx - 1];
          const vR = snap[idx + 1];
          const vU = snap[idx - w];
          const vD = snap[idx + w];
          if (vU === v || vD === v) continue;
          if ((vL >>> 24) < 160 || (vR >>> 24) < 160 || (vU >>> 24) < 160 || (vD >>> 24) < 160) continue;

          const r = v & 255;
          const g = (v >>> 8) & 255;
          const b = (v >>> 16) & 255;

          let hasSimilar = false;
          let candCol = 0;
          let candPart = 0;
          let votes = 0;
          for (let k = 0; k < 8; k++) {
            const ni = (y + N8_DY[k]) * w + (x + N8_DX[k]);
            const nv = snap[ni];
            if ((nv >>> 24) < 160) continue;
            const dr = r - (nv & 255);
            const dg = g - ((nv >>> 8) & 255);
            const db = b - ((nv >>> 16) & 255);
            if ((dr < 0 ? -dr : dr) <= 24 && (dg < 0 ? -dg : dg) <= 24 && (db < 0 ? -db : db) <= 24) {
              hasSimilar = true;
              break;
            }
            const np = partBuf[ni];
            if (votes === 0) {
              candCol = nv;
              candPart = np;
              votes = 1;
            } else if (nv === candCol && np === candPart) {
              votes++;
            } else {
              votes--;
            }
          }
          if (hasSimilar || votes === 0) continue;

          let exactCount = 0;
          for (let k = 0; k < 8; k++) {
            const ni = (y + N8_DY[k]) * w + (x + N8_DX[k]);
            if (snap[ni] === candCol && partBuf[ni] === candPart) exactCount++;
          }
          if (exactCount >= 5) {
            u32[idx] = candCol;
            partBuf[idx] = candPart;
            deOrphanChanged = true;
          }
        }
      }
      if (deOrphanChanged) snap.set(u32, 0);
    }

    // 仅当存在自发光像素时才分配稀疏自发光缓冲，0 浪费！
    let emBuf = null;
    let emU32 = null;

    const invHm1 = h > 1 ? 1 / (h - 1) : 0;
    const groundY = maxY - 4;
    const wm1 = w - 1;
    const hm1 = h - 1;
    // 仅扫描向外扩 1px 的紧密包围盒，跳过全部空白边距且覆盖完整 0..w-1, 0..h-1 边界！
    const sy0 = minY > 0 ? minY - 1 : 0;
    const sy1 = maxY < hm1 ? maxY + 1 : hm1;
    const sx0 = minX > 0 ? minX - 1 : 0;
    const sx1 = maxX < wm1 ? maxX + 1 : wm1;

    // 2) 单遍融合着色与描边（全边界 0..w-1, 0..h-1 无裁剪，内部像素与空白背景零额外分支！）
    for (let y = sy0; y <= sy1; y++) {
      const row = y * w;
      const yNorm = y * invHm1;
      const isGround = y >= groundY;
      const isTop = yNorm <= 0.30;
      const hasU = y > 0;
      const hasD = y < hm1;

      for (let x = sx0; x <= sx1; x++) {
        const idx = row + x;
        const v = snap[idx];
        const a = v >>> 24;

        if (a >= 160) {
          const m = matBuf[idx];
          if (m & MAT.EMISSIVE) {
            if (allowEmissive) {
              emissiveCount++;
              if (!emU32) {
                emBuf = new Uint8ClampedArray(len * 4);
                emU32 = new Uint32Array(emBuf.buffer);
              }
              emU32[idx] = v;
            }
            continue;
          }
          if ((m & (MAT.NO_OUTLINE | MAT.SPARKLE)) !== 0 || (!doPartAO && !doRim)) continue;

          const vL = x > 0 ? snap[idx - 1] : 0;
          const vR = x < wm1 ? snap[idx + 1] : 0;
          const vU = hasU ? snap[idx - w] : 0;
          const vD = hasD ? snap[idx + w] : 0;
          const aL = vL >>> 24;
          const aR = vR >>> 24;
          const aU = vU >>> 24;
          const aD = vD >>> 24;
          const pId = partBuf[idx];

          const interiorOpaque = aL >= 160 && aR >= 160 && aU >= 160 && aD >= 160;
          if (
            interiorOpaque &&
            partBuf[idx - 1] === pId &&
            partBuf[idx + 1] === pId &&
            partBuf[idx - w] === pId &&
            partBuf[idx + w] === pId
          ) {
            continue;
          }

          let r = v & 255;
          let g = (v >>> 8) & 255;
          let b = (v >>> 16) & 255;
          let dirty = false;

          // 2A) 非对称 1px Part-AO（仅低 ID 遮挡侧压暗，杜绝双像素黑沟）
          if (doPartAO && pId > 0) {
            const occL = aL >= 160 && partBuf[idx - 1] > pId && !(matBuf[idx - 1] & (MAT.EMISSIVE | MAT.SPARKLE | MAT.NO_OUTLINE));
            const occR = aR >= 160 && partBuf[idx + 1] > pId && !(matBuf[idx + 1] & (MAT.EMISSIVE | MAT.SPARKLE | MAT.NO_OUTLINE));
            const occU = aU >= 160 && partBuf[idx - w] > pId && !(matBuf[idx - w] & (MAT.EMISSIVE | MAT.SPARKLE | MAT.NO_OUTLINE));
            const occD = aD >= 160 && partBuf[idx + w] > pId && !(matBuf[idx + w] & (MAT.EMISSIVE | MAT.SPARKLE | MAT.NO_OUTLINE));
            if (occL || occR || occU || occD) {
              let aoT, ar, ag, ab;
              if (m & MAT.CRYSTAL) {
                aoT = 0.32; ar = 12; ag = 74; ab = 110;
              } else if (m & MAT.METAL) {
                aoT = 0.58; ar = 15; ag = 23; ab = 42;
              } else if (m & MAT.ORGANIC) {
                aoT = 0.42; ar = 17; ag = 12; ab = 30;
              } else {
                aoT = 0.52; ar = 17; ag = 12; ab = 30;
              }
              const inv = 1 - aoT;
              r = (r * inv + ar * aoT + 0.5) | 0;
              g = (g * inv + ag * aoT + 0.5) | 0;
              b = (b * inv + ab * aoT + 0.5) | 0;
              dirty = true;
            } else if (m & MAT.CRYSTAL) {
              const ridgeL = aL >= 160 && partBuf[idx - 1] > 0 && partBuf[idx - 1] < pId;
              const ridgeU = aU >= 160 && partBuf[idx - w] > 0 && partBuf[idx - w] < pId;
              if (ridgeL || ridgeU) {
                r = (r * 0.80 + 224 * 0.20 + 0.5) | 0;
                g = (g * 0.80 + 242 * 0.20 + 0.5) | 0;
                b = (b * 0.80 + 254 * 0.20 + 0.5) | 0;
                dirty = true;
              }
            }
          }

          // 2B) 统一屏幕左上天光边缘（Rim）与右下微暗锚定（Anchor）
          if (doRim && !interiorOpaque) {
            const eL = aL < 20;
            const eR = aR < 20;
            const eU = aU < 20;
            const eD = aD < 20;
            const eUL = (x === 0 || y === 0) ? true : ((snap[idx - w - 1] >>> 24) < 20);
            if (eL || (eU && eUL)) {
              const rimT = (m & MAT.METAL) ? 0.24 : 0.14;
              const inv = 1 - rimT;
              const rr = (m & MAT.CRYSTAL) ? 224 : 255;
              const rg = (m & MAT.CRYSTAL) ? 242 : 248;
              const rb = (m & MAT.CRYSTAL) ? 254 : 224;
              r = (r * inv + rr * rimT + 0.5) | 0;
              g = (g * inv + rg * rimT + 0.5) | 0;
              b = (b * inv + rb * rimT + 0.5) | 0;
              dirty = true;
            } else if (eR || eD) {
              const ankT = 0.15;
              const inv = 1 - ankT;
              const kr = (m & MAT.CRYSTAL) ? 12 : 11;
              const kg = (m & MAT.CRYSTAL) ? 62 : 9;
              const kb = (m & MAT.CRYSTAL) ? 96 : 20;
              r = (r * inv + kr * ankT + 0.5) | 0;
              g = (g * inv + kg * ankT + 0.5) | 0;
              b = (b * inv + kb * ankT + 0.5) | 0;
              dirty = true;
            }
          }

          if (dirty) u32[idx] = packRGBA(r, g, b, a);
        } else if (a < 20 && doSelOut) {
          const vD = hasD ? snap[idx + w] : 0;
          const vR = x < wm1 ? snap[idx + 1] : 0;
          const vL = x > 0 ? snap[idx - 1] : 0;
          const vU = hasU ? snap[idx - w] : 0;
          if ((vD | vR | vL | vU) === 0) continue;

          let hitCol = 0;
          let hitMat = 0;
          let found = false;
          let emHitCol = 0;
          let emFound = false;

          if ((vD >>> 24) >= 160) {
            const nm = matBuf[idx + w];
            if (!(nm & (MAT.NO_OUTLINE | MAT.SPARKLE))) {
              if (nm & MAT.EMISSIVE) { emHitCol = vD; emFound = true; }
              else { hitCol = vD; hitMat = nm; found = true; }
            }
          }
          if (!found && (vR >>> 24) >= 160) {
            const nm = matBuf[idx + 1];
            if (!(nm & (MAT.NO_OUTLINE | MAT.SPARKLE))) {
              if (nm & MAT.EMISSIVE) { if (!emFound) { emHitCol = vR; emFound = true; } }
              else { hitCol = vR; hitMat = nm; found = true; }
            }
          }
          if (!found && (vL >>> 24) >= 160) {
            const nm = matBuf[idx - 1];
            if (!(nm & (MAT.NO_OUTLINE | MAT.SPARKLE))) {
              if (nm & MAT.EMISSIVE) { if (!emFound) { emHitCol = vL; emFound = true; } }
              else { hitCol = vL; hitMat = nm; found = true; }
            }
          }
          if (!found && (vU >>> 24) >= 160) {
            const nm = matBuf[idx - w];
            if (!(nm & (MAT.NO_OUTLINE | MAT.SPARKLE))) {
              if (nm & MAT.EMISSIVE) { if (!emFound) { emHitCol = vU; emFound = true; } }
              else { hitCol = vU; hitMat = nm; found = true; }
            }
          }

          if (!found && !emFound) continue;

          if (!found && emFound) {
            const nr = emHitCol & 255;
            const ng = (emHitCol >>> 8) & 255;
            const nb = (emHitCol >>> 16) & 255;
            const isWarm = emissiveHue === 'warm' || (emissiveHue === 'auto' && nr >= nb + 20);
            const ar = isWarm ? 153 : 14;
            const ag = isWarm ? 27 : 116;
            const ab = isWarm ? 27 : 144;
            const auraU = mixU32(emHitCol, ar, ag, ab, 0.55, 165);
            u32[idx] = auraU;
            if (allowEmissive) {
              if (!emU32) {
                emBuf = new Uint8ClampedArray(len * 4);
                emU32 = new Uint32Array(emBuf.buffer);
              }
              emU32[idx] = packRGBA(auraU & 255, (auraU >>> 8) & 255, (auraU >>> 16) & 255, 130);
            }
            continue;
          }

          const nr = hitCol & 255;
          const ng = (hitCol >>> 8) & 255;
          const nb = (hitCol >>> 16) & 255;

          if (isIcon32) {
            u32[idx] = selOutColor(nr, ng, nb, 0.62, 12, 15, 20, 0.52, 255);
          } else if (hitMat & MAT.CRYSTAL) {
            const dT = yNorm < 0.35 ? 0.32 : 0.42;
            const iT = yNorm < 0.35 ? 0.22 : 0.40;
            u32[idx] = selOutColor(nr, ng, nb, dT, 10, 46, 68, iT, 230);
          } else if (isGround) {
            u32[idx] = selOutColor(nr, ng, nb, 0.68, 17, 12, 30, 0.62, 252);
          } else if (isTop) {
            u32[idx] = selOutColor(nr, ng, nb, 0.48, 17, 12, 30, 0.34, 240);
          } else {
            u32[idx] = selOutColor(nr, ng, nb, 0.56, 17, 12, 30, 0.45, 245);
          }
        }
      }
    }

    // 复杂树冠、铆接面等在部件遮蔽后仍可能产生孤立色点。只在全不透明
    // 的内部归并到相近的原有色阶，保留轮廓、断光、刻印和稀疏自发光。
    if (opts?.clusterEdges && !isTile) {
      snap.set(u32, 0);
      for (let y = 1; y < h - 1; y++) {
        inner: for (let x = 1; x < w - 1; x++) {
          const i = y * w + x, v = snap[i];
          if ((v >>> 24) !== 255 || matBuf[i] & DEORPHAN_IMMUNE ||
              snap[i - 1] === v || snap[i + 1] === v || snap[i - w] === v || snap[i + w] === v) continue;
          let best = 256, nearest = v;
          for (let k = 0; k < 8; k++) {
            const j = i + N8_DY[k] * w + N8_DX[k], other = snap[j];
            if ((other >>> 24) < 160) continue inner;
            const diff = Math.max(Math.abs((v & 255) - (other & 255)),
              Math.abs((v >>> 8 & 255) - (other >>> 8 & 255)), Math.abs((v >>> 16 & 255) - (other >>> 16 & 255)));
            if (diff <= 27) continue inner;
            if ((other >>> 24) !== 255 || (matBuf[j] & DEORPHAN_IMMUNE)) continue;
            const score = diff + (partBuf[j] === partBuf[i] ? 0 : 22);
            if (score < best) { best = score; nearest = other; }
          }
          u32[i] = nearest;
        }
      }
    }
    this._emissiveRgba = emBuf;
    this.emissivePx = emissiveCount;
    this._finished = true;
    return this;
  }

  toCanvas(drawW, drawH) {
    return blitSurfaceToCanvas(this, drawW, drawH);
  }
}

export function createSurface(w, h, opts = null) {
  return new PixelSurface(w, h, opts);
}

// 兼容存量 Canvas2D 资产的就地 Hue-Shifted Sel-Out（全边界 0..w-1, 0..h-1，复用共享 SNAP_U32 零 GC）
export function applySelOutRGBA(rgba, w, h, opts = null) {
  const iw = w | 0;
  const ih = h | 0;
  const len = iw * ih;
  if (!rgba || len <= 0) return rgba;

  ensureArena(len);
  const snap = SNAP_U32;
  const isIcon32 = (opts && opts.profile === 'icon32') || (!opts && iw === 32 && ih === 32);
  const aligned = (rgba.byteOffset & 3) === 0;
  const dstU32 = aligned ? new Uint32Array(rgba.buffer, rgba.byteOffset, len) : null;

  let maxY = 0;
  if (dstU32) {
    snap.set(dstU32, 0);
    for (let y = ih - 1; y >= 0; y--) {
      const row = y * iw;
      let foundRow = false;
      for (let x = 0; x < iw; x++) {
        if ((snap[row + x] >>> 24) >= 180) {
          maxY = y;
          foundRow = true;
          break;
        }
      }
      if (foundRow) break;
    }
  } else {
    for (let y = 0; y < ih; y++) {
      const row = y * iw;
      for (let x = 0; x < iw; x++) {
        const i = row + x;
        const bi = i << 2;
        const a = rgba[bi + 3];
        snap[i] = packRGBA(rgba[bi], rgba[bi + 1], rgba[bi + 2], a);
        if (a >= 180) maxY = y;
      }
    }
  }

  const invHm1 = ih > 1 ? 1 / (ih - 1) : 0;
  const groundY = maxY - 4;
  const wm1 = iw - 1;
  const hm1 = ih - 1;

  for (let y = 0; y < ih; y++) {
    const row = y * iw;
    const yNorm = y * invHm1;
    const isGround = y >= groundY;
    const isTop = yNorm <= 0.30;
    const hasU = y > 0;
    const hasD = y < hm1;
    for (let x = 0; x < iw; x++) {
      const idx = row + x;
      const cur = snap[idx];
      if (cur !== 0 && (cur >>> 24) >= 20) continue;

      const vD = hasD ? snap[idx + iw] : 0;
      const vR = x < wm1 ? snap[idx + 1] : 0;
      const vL = x > 0 ? snap[idx - 1] : 0;
      const vU = hasU ? snap[idx - iw] : 0;
      if ((vD | vR | vL | vU) === 0) continue;

      let hitCol = 0;
      if ((vD >>> 24) >= 180) hitCol = vD;
      else if ((vR >>> 24) >= 180) hitCol = vR;
      else if ((vL >>> 24) >= 180) hitCol = vL;
      else if ((vU >>> 24) >= 180) hitCol = vU;
      else continue;

      const nr = hitCol & 255;
      const ng = (hitCol >>> 8) & 255;
      const nb = (hitCol >>> 16) & 255;
      let outU;
      if (isIcon32) {
        outU = selOutColor(nr, ng, nb, 0.62, 12, 15, 20, 0.52, 255);
      } else if (isGround) {
        outU = selOutColor(nr, ng, nb, 0.68, 17, 12, 30, 0.62, 252);
      } else if (isTop) {
        outU = selOutColor(nr, ng, nb, 0.48, 17, 12, 30, 0.34, 240);
      } else {
        outU = selOutColor(nr, ng, nb, 0.56, 17, 12, 30, 0.45, 245);
      }

      if (dstU32) {
        dstU32[idx] = outU;
      } else {
        const bi = idx << 2;
        rgba[bi] = outU & 255;
        rgba[bi + 1] = (outU >>> 8) & 255;
        rgba[bi + 2] = (outU >>> 16) & 255;
        rgba[bi + 3] = outU >>> 24;
      }
    }
  }
  return rgba;
}

// 唯一 DOM 触点：将 PixelSurface 写入 Canvas 并按需挂载稀疏 _emissiveCanvas 与无头质检元数据
export function blitSurfaceToCanvas(surface, drawW, drawH) {
  const c = document.createElement('canvas');
  c.width = surface.w;
  c.height = surface.h;
  c.drawW = drawW || surface.w;
  c.drawH = drawH || surface.h;
  c.hdScale = surface.w / Math.max(1, c.drawW);

  const inspect = globalThis.__LINGSHU_PIXEL_INSPECT__ === true;
  const ctx = c.getContext('2d', inspect ? { willReadFrequently: true } : undefined);
  ctx.imageSmoothingEnabled = false;
  const img = ctx.createImageData(surface.w, surface.h);
  img.data.set(surface.rgba);
  ctx.putImageData(img, 0, 0);

  if (surface.emissivePx > 0 && surface._emissiveRgba) {
    const ec = document.createElement('canvas');
    ec.width = surface.w;
    ec.height = surface.h;
    ec.drawW = c.drawW;
    ec.drawH = c.drawH;
    ec.hdScale = c.hdScale;
    const ectx = ec.getContext('2d', inspect ? { willReadFrequently: true } : undefined);
    ectx.imageSmoothingEnabled = false;
    const eimg = ectx.createImageData(surface.w, surface.h);
    eimg.data.set(surface._emissiveRgba);
    ectx.putImageData(eimg, 0, 0);
    c._emissiveCanvas = ec;
  } else {
    c._emissiveCanvas = null;
  }

  if (inspect) {
    c._meta = {
      part: surface.part.slice(),
      mat: surface.mat.slice(),
    };
    c._rgba = surface.rgba.slice();
    c._emissiveRgba = surface._emissiveRgba ? surface._emissiveRgba.slice() : null;
  }
  return c;
}

// 同步零 GC 精灵工厂：借用静态 256×256 缓冲池绘制、finish() 后即刻输出 Canvas
export function makeHdSprite(pxW, pxH, drawW, drawH, drawFn, finishOpts = null) {
  const canPool = !_arenaBusy;
  if (canPool) _arenaBusy = true;
  try {
    const surf = new PixelSurface(pxW, pxH, { _ownedPool: canPool });
    if (typeof drawFn === 'function') {
      drawFn(surf, pxW, pxH);
    }
    if (!surf._finished && !(finishOpts && finishOpts.skipFinish)) {
      surf.finish(finishOpts);
    }
    return blitSurfaceToCanvas(surf, drawW, drawH);
  } finally {
    if (canPool) _arenaBusy = false;
  }
}
