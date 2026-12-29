#!/usr/bin/env node
// Lingshu Era - Headless Hi-Bit Pixel Art Workbench & Mechanical Linter
// Zero external npm dependencies: Node built-ins (node:fs, node:path, node:zlib, node:url) only.

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath, pathToFileURL } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');

// Material bitmask (mirrors js/pixelKernel.js MAT contract)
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

const DLIT_LEN = Math.hypot(0.6, 0.7);
const DLIT_X = -0.6 / DLIT_LEN; // -0.6507913734559685
const DLIT_Y = -0.7 / DLIT_LEN; // -0.7592566023652966

// ============================================================================
// 1. Headless Software Canvas2D Shim (~140 lines)
// ============================================================================

const NAMED_COLORS = Object.freeze({
  transparent: [0, 0, 0, 0],
  black: [0, 0, 0, 255],
  white: [255, 255, 255, 255],
});

const _colorParseCache = new Map();

function parseCssColor(input) {
  if (!input) return [0, 0, 0, 0];
  if (typeof input !== 'string') return [0, 0, 0, 255];
  const cached = _colorParseCache.get(input);
  if (cached) return cached;
  const s = input.trim().toLowerCase();
  let out = null;
  if (NAMED_COLORS[s]) {
    out = NAMED_COLORS[s];
  } else if (s.startsWith('#')) {
    const h = s.slice(1);
    if (h.length === 3) {
      out = [
        parseInt(h[0] + h[0], 16) || 0,
        parseInt(h[1] + h[1], 16) || 0,
        parseInt(h[2] + h[2], 16) || 0,
        255,
      ];
    } else if (h.length === 4) {
      out = [
        parseInt(h[0] + h[0], 16) || 0,
        parseInt(h[1] + h[1], 16) || 0,
        parseInt(h[2] + h[2], 16) || 0,
        parseInt(h[3] + h[3], 16) || 0,
      ];
    } else if (h.length === 6) {
      out = [
        parseInt(h.slice(0, 2), 16) || 0,
        parseInt(h.slice(2, 4), 16) || 0,
        parseInt(h.slice(4, 6), 16) || 0,
        255,
      ];
    } else if (h.length === 8) {
      out = [
        parseInt(h.slice(0, 2), 16) || 0,
        parseInt(h.slice(2, 4), 16) || 0,
        parseInt(h.slice(4, 6), 16) || 0,
        parseInt(h.slice(6, 8), 16) || 0,
      ];
    }
  } else if (s.startsWith('rgb')) {
    const m = s.match(/rgba?\(\s*([0-9.]+)\s*,\s*([0-9.]+)\s*,\s*([0-9.]+)(?:\s*,\s*([0-9.]+))?\s*\)/);
    if (m) {
      const r = Math.max(0, Math.min(255, Math.round(Number(m[1]))));
      const g = Math.max(0, Math.min(255, Math.round(Number(m[2]))));
      const b = Math.max(0, Math.min(255, Math.round(Number(m[3]))));
      const a = m[4] !== undefined ? Math.max(0, Math.min(255, Math.round(Number(m[4]) * 255))) : 255;
      out = [r, g, b, a];
    }
  }
  if (!out) out = [0, 0, 0, 255];
  if (_colorParseCache.size > 4096) _colorParseCache.clear();
  _colorParseCache.set(input, out);
  return out;
}

function blendPixel(dst, off, sr, sg, sb, saByte, globalAlpha, op) {
  const sa = (saByte / 255) * globalAlpha;
  if (sa <= 0) return;
  if (op === 'lighter' || op === 'add') {
    dst[off] = Math.min(255, Math.round(dst[off] + sr * sa));
    dst[off + 1] = Math.min(255, Math.round(dst[off + 1] + sg * sa));
    dst[off + 2] = Math.min(255, Math.round(dst[off + 2] + sb * sa));
    dst[off + 3] = Math.min(255, Math.round(dst[off + 3] + sa * 255));
    return;
  }
  if (sa >= 0.9999) {
    dst[off] = sr;
    dst[off + 1] = sg;
    dst[off + 2] = sb;
    dst[off + 3] = 255;
    return;
  }
  const da = dst[off + 3] / 255;
  const outA = sa + da * (1 - sa);
  if (outA <= 0) return;
  const inv = 1 / outA;
  const invSa = 1 - sa;
  dst[off] = Math.round((sr * sa + dst[off] * da * invSa) * inv);
  dst[off + 1] = Math.round((sg * sa + dst[off + 1] * da * invSa) * inv);
  dst[off + 2] = Math.round((sb * sa + dst[off + 2] * da * invSa) * inv);
  dst[off + 3] = Math.round(outA * 255);
}

class SoftImageData {
  constructor(dataOrWidth, widthOrHeight, maybeHeight) {
    if (dataOrWidth instanceof Uint8ClampedArray) {
      this.data = dataOrWidth;
      this.width = widthOrHeight | 0;
      this.height = (maybeHeight ?? (dataOrWidth.length / (4 * this.width))) | 0;
    } else {
      this.width = Math.max(1, dataOrWidth | 0);
      this.height = Math.max(1, widthOrHeight | 0);
      this.data = new Uint8ClampedArray(this.width * this.height * 4);
    }
  }
}

class SoftLinearGradient {
  constructor(x0, y0, x1, y1) {
    this.x0 = Number(x0) || 0;
    this.y0 = Number(y0) || 0;
    this.x1 = Number(x1) || 0;
    this.y1 = Number(y1) || 0;
    this.stops = [];
  }
  addColorStop(offset, color) {
    this.stops.push({ offset: Math.max(0, Math.min(1, Number(offset) || 0)), rgba: parseCssColor(color) });
    this.stops.sort((a, b) => a.offset - b.offset);
  }
  sample(lx, ly) {
    if (this.stops.length === 0) return [0, 0, 0, 0];
    if (this.stops.length === 1) return this.stops[0].rgba;
    const dx = this.x1 - this.x0;
    const dy = this.y1 - this.y0;
    const lenSq = dx * dx + dy * dy;
    const t = lenSq > 1e-6 ? Math.max(0, Math.min(1, ((lx - this.x0) * dx + (ly - this.y0) * dy) / lenSq)) : 0;
    let a = this.stops[0];
    let b = this.stops[this.stops.length - 1];
    for (let i = 0; i < this.stops.length - 1; i++) {
      if (t >= this.stops[i].offset && t <= this.stops[i + 1].offset) {
        a = this.stops[i];
        b = this.stops[i + 1];
        break;
      }
    }
    const span = b.offset - a.offset;
    const u = span > 1e-6 ? Math.max(0, Math.min(1, (t - a.offset) / span)) : 0;
    return [
      Math.round(a.rgba[0] + (b.rgba[0] - a.rgba[0]) * u),
      Math.round(a.rgba[1] + (b.rgba[1] - a.rgba[1]) * u),
      Math.round(a.rgba[2] + (b.rgba[2] - a.rgba[2]) * u),
      Math.round(a.rgba[3] + (b.rgba[3] - a.rgba[3]) * u),
    ];
  }
}

class SoftContext2D {
  constructor(canvas) {
    this.canvas = canvas;
    this.fillStyle = '#000000';
    this.globalAlpha = 1;
    this.globalCompositeOperation = 'source-over';
    this.imageSmoothingEnabled = false;
    this._sx = 1;
    this._sy = 1;
    this._tx = 0;
    this._ty = 0;
    this._stack = [];
  }
  save() {
    this._stack.push({
      fillStyle: this.fillStyle,
      globalAlpha: this.globalAlpha,
      globalCompositeOperation: this.globalCompositeOperation,
      imageSmoothingEnabled: this.imageSmoothingEnabled,
      sx: this._sx, sy: this._sy, tx: this._tx, ty: this._ty,
    });
  }
  restore() {
    const s = this._stack.pop();
    if (!s) return;
    this.fillStyle = s.fillStyle;
    this.globalAlpha = s.globalAlpha;
    this.globalCompositeOperation = s.globalCompositeOperation;
    this.imageSmoothingEnabled = s.imageSmoothingEnabled;
    this._sx = s.sx; this._sy = s.sy; this._tx = s.tx; this._ty = s.ty;
  }
  translate(x, y) {
    this._tx += this._sx * (Number(x) || 0);
    this._ty += this._sy * (Number(y) || 0);
  }
  scale(x, y) {
    this._sx *= Number(x) || 0;
    this._sy *= Number(y) || 0;
  }
  createLinearGradient(x0, y0, x1, y1) {
    return new SoftLinearGradient(x0, y0, x1, y1);
  }
  clearRect(x, y, w, h) {
    const cw = this.canvas.width;
    const ch = this.canvas.height;
    const x0 = this._sx * x + this._tx;
    const x1 = this._sx * (x + w) + this._tx;
    const y0 = this._sy * y + this._ty;
    const y1 = this._sy * (y + h) + this._ty;
    const minX = Math.max(0, Math.floor(Math.min(x0, x1)));
    const maxX = Math.min(cw, Math.ceil(Math.max(x0, x1)));
    const minY = Math.max(0, Math.floor(Math.min(y0, y1)));
    const maxY = Math.min(ch, Math.ceil(Math.max(y0, y1)));
    const dst = this.canvas.rgba;
    for (let py = minY; py < maxY; py++) {
      let off = (py * cw + minX) * 4;
      for (let px = minX; px < maxX; px++, off += 4) {
        dst[off] = 0; dst[off + 1] = 0; dst[off + 2] = 0; dst[off + 3] = 0;
      }
    }
  }
  fillRect(x, y, w, h) {
    if (w <= 0 || h <= 0 || this.globalAlpha <= 0) return;
    const cw = this.canvas.width;
    const ch = this.canvas.height;
    const x0 = this._sx * x + this._tx;
    const x1 = this._sx * (x + w) + this._tx;
    const y0 = this._sy * y + this._ty;
    const y1 = this._sy * (y + h) + this._ty;
    const minX = Math.max(0, Math.floor(Math.min(x0, x1)));
    const maxX = Math.min(cw, Math.ceil(Math.max(x0, x1)));
    const minY = Math.max(0, Math.floor(Math.min(y0, y1)));
    const maxY = Math.min(ch, Math.ceil(Math.max(y0, y1)));
    const dst = this.canvas.rgba;
    const ga = Math.max(0, Math.min(1, Number(this.globalAlpha)));
    const op = this.globalCompositeOperation;
    if (this.fillStyle instanceof SoftLinearGradient) {
      const grad = this.fillStyle;
      const invSx = Math.abs(this._sx) > 1e-6 ? 1 / this._sx : 1;
      const invSy = Math.abs(this._sy) > 1e-6 ? 1 / this._sy : 1;
      for (let py = minY; py < maxY; py++) {
        const ly = (py + 0.5 - this._ty) * invSy;
        let off = (py * cw + minX) * 4;
        for (let px = minX; px < maxX; px++, off += 4) {
          const lx = (px + 0.5 - this._tx) * invSx;
          const [sr, sg, sb, sa] = grad.sample(lx, ly);
          blendPixel(dst, off, sr, sg, sb, sa, ga, op);
        }
      }
      return;
    }
    const [sr, sg, sb, sa] = parseCssColor(this.fillStyle);
    if (sa === 0) return;
    for (let py = minY; py < maxY; py++) {
      let off = (py * cw + minX) * 4;
      for (let px = minX; px < maxX; px++, off += 4) {
        blendPixel(dst, off, sr, sg, sb, sa, ga, op);
      }
    }
  }
  drawImage(img, ...args) {
    if (!img) return;
    const srcRgba = img._rgba || img.rgba;
    const iw = img.width | 0;
    const ih = img.height | 0;
    if (!srcRgba || iw <= 0 || ih <= 0) return;
    let sx = 0, sy = 0, sw = iw, sh = ih, dx = 0, dy = 0, dw = iw, dh = ih;
    if (args.length === 2) {
      [dx, dy] = args;
    } else if (args.length === 4) {
      [dx, dy, dw, dh] = args;
    } else if (args.length >= 8) {
      [sx, sy, sw, sh, dx, dy, dw, dh] = args;
    }
    if (dw === 0 || dh === 0 || sw <= 0 || sh <= 0) return;
    const cw = this.canvas.width;
    const ch = this.canvas.height;
    const x0 = this._sx * dx + this._tx;
    const x1 = this._sx * (dx + dw) + this._tx;
    const y0 = this._sy * dy + this._ty;
    const y1 = this._sy * (dy + dh) + this._ty;
    const minX = Math.max(0, Math.floor(Math.min(x0, x1)));
    const maxX = Math.min(cw, Math.ceil(Math.max(x0, x1)));
    const minY = Math.max(0, Math.floor(Math.min(y0, y1)));
    const maxY = Math.min(ch, Math.ceil(Math.max(y0, y1)));
    const invSx = Math.abs(this._sx) > 1e-6 ? 1 / this._sx : 1;
    const invSy = Math.abs(this._sy) > 1e-6 ? 1 / this._sy : 1;
    const dst = this.canvas.rgba;
    const ga = Math.max(0, Math.min(1, Number(this.globalAlpha)));
    const op = this.globalCompositeOperation;
    for (let py = minY; py < maxY; py++) {
      const ly = (py + 0.5 - this._ty) * invSy;
      const v = (ly - dy) / dh;
      if (v < 0 || v >= 1) continue;
      const iy = Math.floor(sy + v * sh);
      if (iy < 0 || iy >= ih) continue;
      for (let px = minX; px < maxX; px++) {
        const lx = (px + 0.5 - this._tx) * invSx;
        const u = (lx - dx) / dw;
        if (u < 0 || u >= 1) continue;
        const ix = Math.floor(sx + u * sw);
        if (ix < 0 || ix >= iw) continue;
        const sOff = (iy * iw + ix) * 4;
        const sa = srcRgba[sOff + 3];
        if (sa === 0) continue;
        blendPixel(dst, (py * cw + px) * 4, srcRgba[sOff], srcRgba[sOff + 1], srcRgba[sOff + 2], sa, ga, op);
      }
    }
  }
  createImageData(w, h) {
    return new SoftImageData(w, h);
  }
  getImageData(x, y, w, h) {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const rw = Math.max(1, Math.floor(w));
    const rh = Math.max(1, Math.floor(h));
    const out = new SoftImageData(rw, rh);
    const cw = this.canvas.width;
    const ch = this.canvas.height;
    const src = this.canvas.rgba;
    for (let row = 0; row < rh; row++) {
      const sy = iy + row;
      if (sy < 0 || sy >= ch) continue;
      for (let col = 0; col < rw; col++) {
        const sx = ix + col;
        if (sx < 0 || sx >= cw) continue;
        const sOff = (sy * cw + sx) * 4;
        const dOff = (row * rw + col) * 4;
        out.data[dOff] = src[sOff];
        out.data[dOff + 1] = src[sOff + 1];
        out.data[dOff + 2] = src[sOff + 2];
        out.data[dOff + 3] = src[sOff + 3];
      }
    }
    return out;
  }
  putImageData(imgData, dx, dy) {
    if (!imgData || !imgData.data) return;
    const ix = Math.floor(dx || 0);
    const iy = Math.floor(dy || 0);
    const sw = imgData.width | 0;
    const sh = imgData.height | 0;
    const cw = this.canvas.width;
    const ch = this.canvas.height;
    const dst = this.canvas.rgba;
    const src = imgData.data;
    if (ix === 0 && iy === 0 && sw === cw && sh === ch && src.length === dst.length) {
      dst.set(src);
      return;
    }
    for (let row = 0; row < sh; row++) {
      const ty = iy + row;
      if (ty < 0 || ty >= ch) continue;
      for (let col = 0; col < sw; col++) {
        const tx = ix + col;
        if (tx < 0 || tx >= cw) continue;
        const sOff = (row * sw + col) * 4;
        const dOff = (ty * cw + tx) * 4;
        dst[dOff] = src[sOff];
        dst[dOff + 1] = src[sOff + 1];
        dst[dOff + 2] = src[sOff + 2];
        dst[dOff + 3] = src[sOff + 3];
      }
    }
  }
}

class SoftCanvas {
  constructor(w = 300, h = 150) {
    this._width = Math.max(0, w | 0);
    this._height = Math.max(0, h | 0);
    this.rgba = new Uint8ClampedArray(this._width * this._height * 4);
    this._ctx = null;
    this._emissiveCanvas = null;
    this._emissiveRgba = null;
    this._meta = null;
  }
  get width() { return this._width; }
  set width(v) {
    const next = Math.max(0, v | 0);
    if (next === this._width) return;
    this._width = next;
    this.rgba = new Uint8ClampedArray(this._width * this._height * 4);
  }
  get height() { return this._height; }
  set height(v) {
    const next = Math.max(0, v | 0);
    if (next === this._height) return;
    this._height = next;
    this.rgba = new Uint8ClampedArray(this._width * this._height * 4);
  }
  getContext(type) {
    if (type !== '2d') return null;
    if (!this._ctx) this._ctx = new SoftContext2D(this);
    return this._ctx;
  }
  toDataURL() {
    const png = encodePngRgba(this.rgba, Math.max(1, this._width), Math.max(1, this._height));
    return `data:image/png;base64,${png.toString('base64')}`;
  }
}

export function installHeadlessCanvasShim(opts = {}) {
  globalThis.__LINGSHU_PIXEL_INSPECT__ = opts.inspect !== undefined ? Boolean(opts.inspect) : true;
  if (opts.force || typeof globalThis.ImageData === 'undefined') {
    globalThis.ImageData = SoftImageData;
  }
  if (opts.force || typeof globalThis.document === 'undefined') {
    globalThis.document = {
      hidden: false,
      createElement(tag) {
        if (String(tag).toLowerCase() === 'canvas') return new SoftCanvas(0, 0);
        return { style: {}, appendChild() {}, setAttribute() {} };
      },
      getElementById() { return null; },
      addEventListener() {},
      head: { appendChild() {} },
      body: { appendChild() {} },
    };
  }
  return { SoftCanvas, SoftContext2D, SoftImageData };
}

// ============================================================================
// 2. Utility Helpers (Hex, Glob, Profile Inference)
// ============================================================================

function rgbToHex(r, g, b) {
  return '#' + ((1 << 24) | ((r & 255) << 16) | ((g & 255) << 8) | (b & 255)).toString(16).slice(1);
}

function luma(r, g, b) {
  return (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
}

function dInfAt(rgba, iA, iB) {
  const oA = iA * 4;
  const oB = iB * 4;
  return Math.max(
    Math.abs(rgba[oA] - rgba[oB]),
    Math.abs(rgba[oA + 1] - rgba[oB + 1]),
    Math.abs(rgba[oA + 2] - rgba[oB + 2])
  );
}

function globToRegex(pattern) {
  const escaped = pattern.replace(/[.+^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*').replace(/\?/g, '.');
  return new RegExp(`^${escaped}$`, 'i');
}

function compileGlobMatcher(globStr) {
  if (!globStr || globStr === '*') return () => true;
  const parts = String(globStr).split(',').map(s => s.trim()).filter(Boolean);
  if (parts.length === 0) return () => true;
  const regexes = parts.map(p => globToRegex(p.includes(':') || p.includes('*') ? p : `*${p}*`));
  return (id) => regexes.some(re => re.test(id));
}

export function inferProfile(id, width = 64, height = 64) {
  const s = String(id || '');
  const colon = s.indexOf(':');
  const cat = colon >= 0 ? s.slice(0, colon) : '';
  if (cat === 'tiles' || cat === 'terrainEdges') return 'tile';
  if (cat === 'items') return 'icon32';
  if (cat === 'buildings' || cat === 'walls' || cat === 'megastructures') return 'building';
  if (cat === 'units' || cat === 'beasts' || cat === 'enemies' || cat === 'chibi' || cat === 'portrait') return 'character';
  if (cat === 'props' || cat === 'crops' || cat === 'mountains' || cat === 'fx' || cat === 'ao' || cat === 'vehicleParts' || cat === 'shipModules') return 'prop';
  if (width === 32 && height === 32) return 'icon32';
  return 'prop';
}

// ============================================================================
// 3. Mechanical Linter Suite (Spec v2: #37 + #38 + #41)
// ============================================================================

function countEmissivePixels(emissiveRgba, mat, count) {
  let n = 0;
  let firstIdx = -1;
  if (emissiveRgba && emissiveRgba.length >= count * 4) {
    for (let i = 0; i < count; i++) {
      if (emissiveRgba[i * 4 + 3] > 0) {
        if (firstIdx < 0) firstIdx = i;
        n++;
      }
    }
    return { count: n, firstIdx };
  }
  if (mat && mat.length >= count) {
    for (let i = 0; i < count; i++) {
      if ((mat[i] & MAT.EMISSIVE) !== 0) {
        if (firstIdx < 0) firstIdx = i;
        n++;
      }
    }
  }
  return { count: n, firstIdx };
}

function isCheckerboardDither(rgba, mask, w, h, x, y, idx) {
  let sameParity = 0;
  const parityOffsets = [
    [-2, 0], [2, 0], [0, -2], [0, 2],
    [-1, -1], [1, -1], [-1, 1], [1, 1],
  ];
  for (let k = 0; k < parityOffsets.length; k++) {
    const nx = x + parityOffsets[k][0];
    const ny = y + parityOffsets[k][1];
    if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
    const nIdx = ny * w + nx;
    if (!mask[nIdx]) continue;
    if (dInfAt(rgba, idx, nIdx) <= 12) sameParity++;
  }
  if (sameParity < 2) return false;
  // Check whether 4-neighbors share a second distinct color
  const n4 = [(y - 1) * w + x, (y + 1) * w + x, y * w + (x - 1), y * w + (x + 1)];
  let agreeMax = 0;
  for (let i = 0; i < 4; i++) {
    let agree = 0;
    for (let j = 0; j < 4; j++) {
      if (dInfAt(rgba, n4[i], n4[j]) <= 16) agree++;
    }
    if (agree > agreeMax) agreeMax = agree;
  }
  return agreeMax >= 3;
}

export function lintRgbaAsset(rgba, width, height, opts = {}) {
  const w = width | 0;
  const h = height | 0;
  const total = w * h;
  const id = String(opts.id || 'asset');
  const profile = opts.profile || inferProfile(id, w, h);
  const isPortrait = id.startsWith('portrait:') || opts.isPortrait === true;
  const part = opts.part || opts.meta?.part || null;
  const mat = opts.mat || opts.meta?.mat || null;
  const emissiveRgba = opts.emissiveRgba || null;
  const maxCoordsPerRule = Math.max(1, opts.maxCoordsPerRule ?? 3);

  const mask = new Uint8Array(total);
  const contour = new Uint8Array(total);
  const lum = new Float32Array(total);

  let opaquePx = 0;
  let minX = w, maxX = -1, minY = h, maxY = -1;
  let sumX = 0, sumY = 0;
  let firstTransparent = -1;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      const off = idx * 4;
      if (rgba[off + 3] >= 128) {
        mask[idx] = 1;
        opaquePx++;
        sumX += x;
        sumY += y;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
        lum[idx] = luma(rgba[off], rgba[off + 1], rgba[off + 2]);
      } else if (firstTransparent < 0) {
        firstTransparent = idx;
      }
    }
  }

  let contourPx = 0;
  let interiorPx = 0;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      if (!mask[idx]) continue;
      const isEdge =
        x === 0 || x === w - 1 || y === 0 || y === h - 1 ||
        !mask[idx - 1] || !mask[idx + 1] || !mask[idx - w] || !mask[idx + w];
      if (isEdge) {
        contour[idx] = 1;
        contourPx++;
      } else {
        interiorPx++;
      }
    }
  }

  const issues = [];
  const pushIssue = (severity, rule, x, y, metric, hint) => {
    let hex = null;
    if (x !== null && y !== null && x >= 0 && x < w && y >= 0 && y < h) {
      const off = (y * w + x) * 4;
      hex = rgbToHex(rgba[off], rgba[off + 1], rgba[off + 2]);
    }
    issues.push({ id, profile, severity, rule, x, y, hex, metric, hint });
  };

  const emissiveInfo = countEmissivePixels(emissiveRgba, mat, total);
  const emissivePx = emissiveInfo.count;

  // Rule 6a: EMISSIVE_FORBIDDEN on items:* / tiles:* / icon32 / tile
  const emissiveForbidden =
    profile === 'icon32' || profile === 'tile' || id.startsWith('items:') || id.startsWith('tiles:');
  if (emissiveForbidden && emissivePx > 0) {
    const ex = emissiveInfo.firstIdx >= 0 ? emissiveInfo.firstIdx % w : 0;
    const ey = emissiveInfo.firstIdx >= 0 ? Math.floor(emissiveInfo.firstIdx / w) : 0;
    pushIssue(
      'FAIL',
      'EMISSIVE_FORBIDDEN',
      ex,
      ey,
      `emissivePx=${emissivePx}`,
      'items:* and tiles:* must have zero emissive pixels; use MAT.SPARKLE for non-emissive glints'
    );
  }

  if (opaquePx === 0) {
    pushIssue('FAIL', 'BASELINE', 0, 0, 'opaquePx=0', 'sprite is completely transparent');
    return {
      id, profile, width: w, height: h, pass: false, failCount: issues.length, warnCount: 0,
      metrics: {
        opaquePx: 0, interiorPx: 0, contourPx: 0, emissivePx,
        orphanCount: 0, orphanRatio: 0, lCornerCount: 0, extLRatio: 0,
        lightScore: null, pillowShading: false, pillowDeltaCore: 0, pillowDeltaSym: 0,
        botPad: h, topPad: h, leftPad: w, rightPad: w,
        minX: -1, maxX: -1, minY: -1, maxY: -1, bottomMidOffset: 0, cogX: 0, cogY: 0,
      },
      issues,
    };
  }

  const botPad = (h - 1) - maxY;
  const topPad = minY;
  const leftPad = minX;
  const rightPad = (w - 1) - maxX;
  const cogX = sumX / opaquePx;
  const cogY = sumY / opaquePx;

  // Bottom-4-row horizontal center alignment
  let bMinX = w, bMaxX = -1;
  const bStartY = Math.max(minY, maxY - 3);
  for (let y = bStartY; y <= maxY; y++) {
    for (let x = minX; x <= maxX; x++) {
      if (mask[y * w + x]) {
        if (x < bMinX) bMinX = x;
        if (x > bMaxX) bMaxX = x;
      }
    }
  }
  const bottomMidX = bMaxX >= bMinX ? (bMinX + bMaxX) * 0.5 : cogX;
  const bottomMidOffset = bottomMidX - (w - 1) * 0.5;
  // Nearest opaque pixel on baseline row maxY so BASELINE coordinates always land on a real pixel
  let baselinePxX = Math.max(0, Math.min(w - 1, Math.round(bottomMidX)));
  if (!mask[maxY * w + baselinePxX]) {
    let bestDist = w + 1;
    for (let x = minX; x <= maxX; x++) {
      if (mask[maxY * w + x]) {
        const d = Math.abs(x - bottomMidX);
        if (d < bestDist) { bestDist = d; baselinePxX = x; }
      }
    }
  }

  // --------------------------------------------------------------------------
  // Rule 1: ORPHAN_PX
  // --------------------------------------------------------------------------
  const immuneMask = MAT.SPARKLE | MAT.EMISSIVE | MAT.DITHER | MAT.STAMP_LOCK;
  const orphans = [];
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const idx = y * w + x;
      if (!mask[idx] || contour[idx]) continue;
      if (mat && (mat[idx] & immuneMask) !== 0) continue;
      if (isCheckerboardDither(rgba, mask, w, h, x, y, idx)) continue;
      let minD = 255;
      let hasClose = false;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nIdx = (y + dy) * w + (x + dx);
          if (!mask[nIdx]) continue;
          const d = dInfAt(rgba, idx, nIdx);
          if (d < minD) minD = d;
          if (d <= 28) { hasClose = true; break; }
        }
        if (hasClose) break;
      }
      if (!hasClose) {
        orphans.push({ x, y, minD });
      }
    }
  }
  const orphanRatio = orphans.length / Math.max(1, interiorPx);
  const isSmallIcon = profile === 'icon32' || (w <= 32 && h <= 32 && profile !== 'tile');
  const orphanWarn = isSmallIcon ? 0.035 : 0.018;
  const orphanFail = isSmallIcon ? 0.060 : 0.035;
  if (orphanRatio > orphanWarn) {
    const sev = orphanRatio > orphanFail ? 'FAIL' : 'WARN';
    orphans.sort((a, b) => b.minD - a.minD);
    const take = Math.min(maxCoordsPerRule, orphans.length);
    for (let i = 0; i < take; i++) {
      const o = orphans[i];
      pushIssue(
        sev,
        'ORPHAN_PX',
        o.x,
        o.y,
        `orphanRatio=${orphanRatio.toFixed(4)} (${orphans.length}/${Math.max(1, interiorPx)}), minDInf=${o.minD}`,
        'merge isolated interior pixel into neighbor cluster, or tag intentional glints with MAT.SPARKLE / MAT.DITHER'
      );
    }
  }

  // --------------------------------------------------------------------------
  // Rule 2: L_CORNER (TrueExteriorLDouble convex-apex test)
  // --------------------------------------------------------------------------
  const lCorners = [];
  if (profile !== 'tile') {
    const inM = (x, y) => x >= 0 && x < w && y >= 0 && y < h && mask[y * w + x] === 1;
    const inD4 = (x, y) => x >= 0 && x < w && y >= 0 && y < h && contour[y * w + x] === 1;
    const inInt = (x, y) => x >= 0 && x < w && y >= 0 && y < h && mask[y * w + x] === 1 && contour[y * w + x] === 0;
    const quads = [[-1, -1], [1, -1], [-1, 1], [1, 1]];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        if (!contour[y * w + x]) continue;
        for (let q = 0; q < 4; q++) {
          const sx = quads[q][0];
          const sy = quads[q][1];
          // (i) both orthogonal inward-side neighbors are on contour d4M
          if (!inD4(x + sx, y) || !inD4(x, y + sy)) continue;
          // (ii) convex apex test: all 3 exterior-side neighbors are outside M
          if (inM(x - sx, y) || inM(x, y - sy) || inM(x - sx, y - sy)) continue;
          // (iii) diagonal inward pixel is strictly interior AND not a 90-degree orthogonal box corner
          if (!inInt(x + sx, y + sy)) continue;
          if (inD4(x + 2 * sx, y) && inD4(x, y + 2 * sy)) continue;
          lCorners.push({ x, y });
          break;
        }
      }
    }
  }
  const extLRatio = lCorners.length / Math.max(1, contourPx);
  const lWarn = profile === 'building' ? 0.025 : 0.015;
  const lFail = profile === 'building' ? 0.050 : 0.035;
  if (profile !== 'tile' && extLRatio > lWarn) {
    const sev = extLRatio > lFail ? 'FAIL' : 'WARN';
    const take = Math.min(maxCoordsPerRule, lCorners.length);
    for (let i = 0; i < take; i++) {
      const c = lCorners[i];
      pushIssue(
        sev,
        'L_CORNER',
        c.x,
        c.y,
        `extLRatio=${extLRatio.toFixed(4)} (${lCorners.length}/${Math.max(1, contourPx)})`,
        'prune exterior L-double pixel or rasterize 1px strokes with surf.line(..., { pp: true })'
      );
    }
  }

  // --------------------------------------------------------------------------
  // Rule 3: LIGHT_DIR & PILLOW_SHADING
  // --------------------------------------------------------------------------
  let lightScore = null;
  let pillowShading = false;
  let pillowDeltaCore = 0;
  let pillowDeltaSym = 0;

  if (profile !== 'tile') {
    const lightMask = new Uint8Array(total);
    let lightEligiblePx = 0;
    const distinctParts = new Set();
    for (let i = 0; i < total; i++) {
      if (!mask[i] || contour[i]) continue;
      if (mat && (mat[i] & (MAT.EMISSIVE | MAT.SPARKLE)) !== 0) continue;
      lightMask[i] = 1;
      lightEligiblePx++;
      if (part) distinctParts.add(part[i]);
    }
    const usePartClusters = !!(part && distinctParts.size >= 2);

    if (lightEligiblePx >= 16) {
      // 3a) Within-albedo flood-fill clusters & luminance dipole alignment
      const visited = new Uint8Array(total);
      const queue = new Int32Array(total);
      let sNum = 0;
      let sDen = 0;
      let worstDot = 2;
      let worstCx = Math.round(cogX);
      let worstCy = Math.round(cogY);

      for (let i = 0; i < total; i++) {
        if (!lightMask[i] || visited[i]) continue;
        let head = 0;
        let tail = 0;
        queue[tail++] = i;
        visited[i] = 1;
        while (head < tail) {
          const cur = queue[head++];
          const cx = cur % w;
          const cy = (cur - cx) / w;
          const dirs = [
            cx > 0 ? cur - 1 : -1,
            cx < w - 1 ? cur + 1 : -1,
            cy > 0 ? cur - w : -1,
            cy < h - 1 ? cur + w : -1,
          ];
          for (let d = 0; d < 4; d++) {
            const nxt = dirs[d];
            if (nxt < 0 || visited[nxt] || !lightMask[nxt]) continue;
            if (usePartClusters) {
              if (part[nxt] !== part[cur]) continue;
            } else {
              if (dInfAt(rgba, cur, nxt) > 42) continue;
            }
            visited[nxt] = 1;
            queue[tail++] = nxt;
          }
        }
        const n = tail;
        if (n < 16) continue;
        let mX = 0, mY = 0, mL = 0;
        for (let k = 0; k < n; k++) {
          const pIdx = queue[k];
          const px = pIdx % w;
          const py = (pIdx - px) / w;
          mX += px;
          mY += py;
          mL += lum[pIdx];
        }
        mX /= n; mY /= n; mL /= n;
        let varL = 0;
        for (let k = 0; k < n; k++) {
          const dL = lum[queue[k]] - mL;
          varL += dL * dL;
        }
        const stdL = Math.sqrt(varL / n);
        if (stdL < 0.025) continue;

        let vx = 0, vy = 0, sumAbs = 0;
        for (let k = 0; k < n; k++) {
          const pIdx = queue[k];
          const px = pIdx % w;
          const py = (pIdx - px) / w;
          const dL = lum[pIdx] - mL;
          vx += dL * (px - mX);
          vy += dL * (py - mY);
          sumAbs += Math.abs(dL);
        }
        const denom = sumAbs * Math.sqrt(n / Math.PI);
        if (denom <= 1e-6) continue;
        vx /= denom;
        vy /= denom;
        const vNorm = Math.hypot(vx, vy);
        if (vNorm <= 1e-6) continue;
        const dotVal = vx * DLIT_X + vy * DLIT_Y;
        const cosVal = dotVal / vNorm;
        sNum += n * dotVal;
        sDen += n * vNorm;
        if (cosVal < worstDot) {
          worstDot = cosVal;
          worstCx = Math.max(0, Math.min(w - 1, Math.round(mX)));
          worstCy = Math.max(0, Math.min(h - 1, Math.round(mY)));
        }
      }

      if (sDen > 1e-6) {
        lightScore = sNum / (sDen + 1e-6);
        if (lightScore < -0.05) {
          pushIssue(
            'FAIL',
            'LIGHT_DIR',
            worstCx,
            worstCy,
            `S_dir=${lightScore.toFixed(3)} (< -0.05)`,
            'lighting inverted vs top-left key (-0.6,-0.7); shift bright stops top-left and shadows bottom-right'
          );
        } else if (lightScore < 0.15) {
          pushIssue(
            'WARN',
            'LIGHT_DIR',
            worstCx,
            worstCy,
            `S_dir=${lightScore.toFixed(3)} (< 0.15)`,
            'weak top-left directional key (-0.6,-0.7); strengthen upper-left highlight and lower-right shadow'
          );
        }
      }

      // 3b) Pillow-shading detector via distance transform from d4M & outward normal Sobel
      const dist = new Int16Array(total);
      dist.fill(-1);
      const bfs = new Int32Array(total);
      let bHead = 0, bTail = 0;
      for (let i = 0; i < total; i++) {
        if (contour[i]) {
          dist[i] = 0;
          bfs[bTail++] = i;
        }
      }
      while (bHead < bTail) {
        const cur = bfs[bHead++];
        const cd = dist[cur];
        const cx = cur % w;
        const cy = (cur - cx) / w;
        const nd = cd + 1;
        if (cx > 0 && mask[cur - 1] && dist[cur - 1] < 0) { dist[cur - 1] = nd; bfs[bTail++] = cur - 1; }
        if (cx < w - 1 && mask[cur + 1] && dist[cur + 1] < 0) { dist[cur + 1] = nd; bfs[bTail++] = cur + 1; }
        if (cy > 0 && mask[cur - w] && dist[cur - w] < 0) { dist[cur - w] = nd; bfs[bTail++] = cur - w; }
        if (cy < h - 1 && mask[cur + w] && dist[cur + w] < 0) { dist[cur + w] = nd; bfs[bTail++] = cur + w; }
      }

      let sumTL = 0, cntTL = 0;
      let sumBR = 0, cntBR = 0;
      let sumCore = 0, cntCore = 0;
      let coreSumX = 0, coreSumY = 0;

      const distAt = (x, y) => (x < 0 || x >= w || y < 0 || y >= h) ? -1 : dist[y * w + x];

      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          const idx = y * w + x;
          if (!lightMask[idx]) continue;
          const d = dist[idx];
          if (d >= 4) {
            sumCore += lum[idx];
            cntCore++;
            coreSumX += x;
            coreSumY += y;
          } else if (d >= 1 && d <= 3) {
            // Outward normal is -grad(dist)
            const gx =
              (distAt(x + 1, y - 1) + 2 * distAt(x + 1, y) + distAt(x + 1, y + 1)) -
              (distAt(x - 1, y - 1) + 2 * distAt(x - 1, y) + distAt(x - 1, y + 1));
            const gy =
              (distAt(x - 1, y + 1) + 2 * distAt(x, y + 1) + distAt(x + 1, y + 1)) -
              (distAt(x - 1, y - 1) + 2 * distAt(x, y - 1) + distAt(x + 1, y - 1));
            const gLen = Math.hypot(gx, gy);
            if (gLen <= 1e-6) continue;
            const nx = -gx / gLen;
            const ny = -gy / gLen;
            const align = nx * DLIT_X + ny * DLIT_Y;
            if (align >= 0.35) {
              sumTL += lum[idx];
              cntTL++;
            } else if (align <= -0.35) {
              sumBR += lum[idx];
              cntBR++;
            }
          }
        }
      }

      if (cntTL >= 8 && cntBR >= 8 && cntCore >= 8) {
        const meanTL = sumTL / cntTL;
        const meanBR = sumBR / cntBR;
        const meanCore = sumCore / cntCore;
        pillowDeltaCore = meanCore - meanTL;
        pillowDeltaSym = Math.abs(meanTL - meanBR);
        if (pillowDeltaCore > 0.07 && pillowDeltaSym < 0.025) {
          pillowShading = true;
          pushIssue(
            'FAIL',
            'PILLOW_SHADING',
            Math.round(coreSumX / cntCore),
            Math.round(coreSumY / cntCore),
            `core-B_TL=${pillowDeltaCore.toFixed(3)} (>0.07), |B_TL-B_BR|=${pillowDeltaSym.toFixed(3)} (<0.025)`,
            'bright center ringed by symmetric dark edges (pillow shading); offset highlight band toward top-left (-0.6,-0.7)'
          );
        }
      }
    }
  }

  // --------------------------------------------------------------------------
  // Rule 4: BASELINE & BORDER_CLIP
  // --------------------------------------------------------------------------
  if (profile === 'tile') {
    if (botPad !== 0 || opaquePx !== total) {
      const tx = firstTransparent >= 0 ? firstTransparent % w : 0;
      const ty = firstTransparent >= 0 ? Math.floor(firstTransparent / w) : h - 1;
      pushIssue(
        'FAIL',
        'BASELINE',
        tx,
        ty,
        `opaque=${opaquePx}/${total}, botPad=${botPad}`,
        'tile must be 100% opaque edge-to-edge with botPad=0'
      );
    }
  } else if (profile === 'icon32') {
    const maxBoundX = w - 2;
    const maxBoundY = h - 2;
    if (minX < 1 || maxX > maxBoundX || minY < 1 || maxY > maxBoundY) {
      let clipX = minX < 1 ? 0 : (maxX > maxBoundX ? w - 1 : minX);
      let clipY = minY < 1 ? 0 : (maxY > maxBoundY ? h - 1 : minY);
      // Locate an actual opaque pixel on the offending edge
      outer: for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
          if ((x === 0 || x === w - 1 || y === 0 || y === h - 1) && mask[y * w + x]) {
            clipX = x; clipY = y;
            break outer;
          }
        }
      }
      pushIssue(
        'FAIL',
        'BORDER_CLIP',
        clipX,
        clipY,
        `bbox=[${minX}..${maxX}]x[${minY}..${maxY}], allowed=[1..${maxBoundX}]x[1..${maxBoundY}]`,
        `keep icon32 silhouette inside [1..${maxBoundX}]x[1..${maxBoundY}] so 1px Sel-Out is never clipped`
      );
    }
  } else if (profile === 'building') {
    if (botPad === 0) {
      pushIssue(
        'FAIL',
        'BORDER_CLIP',
        baselinePxX,
        maxY,
        `botPad=0 (expected [1..4])`,
        'building touches bottom edge (botPad=0); reserve 1..4px bottom margin for ground Sel-Out'
      );
    } else if (botPad > 4) {
      pushIssue(
        'FAIL',
        'BASELINE',
        baselinePxX,
        maxY,
        `botPad=${botPad} (expected [1..4])`,
        `building floats ${botPad}px above bottom edge; shift base downward into botPad [1..4]`
      );
    }
  } else if ((profile === 'prop' || profile === 'character') && !isPortrait) {
    if (botPad === 0) {
      pushIssue(
        'FAIL',
        'BORDER_CLIP',
        baselinePxX,
        maxY,
        `botPad=0 (expected [2..8])`,
        'sprite touches bottom canvas border; reserve 2..8px bottom margin'
      );
    } else if (botPad < 2 || botPad > 8) {
      pushIssue(
        'FAIL',
        'BASELINE',
        baselinePxX,
        maxY,
        `botPad=${botPad} (expected [2..8])`,
        `adjust vertical grounding so botPad lies in [2..8]`
      );
    }
    if (Math.abs(bottomMidOffset) > 4.0) {
      pushIssue(
        'FAIL',
        'BASELINE',
        baselinePxX,
        maxY,
        `bottom4MidOffset=${bottomMidOffset.toFixed(2)}px (limit +/-4.0px)`,
        'center bottom-4-row footprint horizontally within 4px of sprite midline'
      );
    }
  }

  let failCount = 0;
  let warnCount = 0;
  for (const iss of issues) {
    if (iss.severity === 'FAIL') failCount++;
    else warnCount++;
  }

  return {
    id,
    profile,
    width: w,
    height: h,
    pass: failCount === 0,
    failCount,
    warnCount,
    metrics: {
      opaquePx,
      interiorPx,
      contourPx,
      emissivePx,
      orphanCount: orphans.length,
      orphanRatio: Number(orphanRatio.toFixed(5)),
      lCornerCount: lCorners.length,
      extLRatio: Number(extLRatio.toFixed(5)),
      lightScore: lightScore === null ? null : Number(lightScore.toFixed(4)),
      pillowShading,
      pillowDeltaCore: Number(pillowDeltaCore.toFixed(4)),
      pillowDeltaSym: Number(pillowDeltaSym.toFixed(4)),
      botPad,
      topPad,
      leftPad,
      rightPad,
      minX,
      maxX,
      minY,
      maxY,
      bottomMidOffset: Number(bottomMidOffset.toFixed(2)),
      cogX: Number(cogX.toFixed(2)),
      cogY: Number(cogY.toFixed(2)),
    },
    issues,
  };
}

// ============================================================================
// Rule 5: LOOP_COG Multi-Frame Animation Stability
// ============================================================================

function computeFrameBodyStats(rgba, w, h) {
  const total = w * h;
  const mask = new Uint8Array(total);
  for (let i = 0; i < total; i++) {
    if (rgba[i * 4 + 3] >= 128) mask[i] = 1;
  }
  // 8-connected components so detached sparks/motes (area <= 12px) can be excluded
  const compId = new Int32Array(total);
  compId.fill(-1);
  const compAreas = [];
  const queue = new Int32Array(total);
  let nextComp = 0;
  for (let i = 0; i < total; i++) {
    if (!mask[i] || compId[i] >= 0) continue;
    const cid = nextComp++;
    let head = 0, tail = 0;
    queue[tail++] = i;
    compId[i] = cid;
    while (head < tail) {
      const cur = queue[head++];
      const cx = cur % w;
      const cy = (cur - cx) / w;
      for (let dy = -1; dy <= 1; dy++) {
        const ny = cy + dy;
        if (ny < 0 || ny >= h) continue;
        for (let dx = -1; dx <= 1; dx++) {
          if (dx === 0 && dy === 0) continue;
          const nx = cx + dx;
          if (nx < 0 || nx >= w) continue;
          const nIdx = ny * w + nx;
          if (mask[nIdx] && compId[nIdx] < 0) {
            compId[nIdx] = cid;
            queue[tail++] = nIdx;
          }
        }
      }
    }
    compAreas.push(tail);
  }

  let hasLarge = false;
  for (let c = 0; c < compAreas.length; c++) {
    if (compAreas[c] > 12) { hasLarge = true; break; }
  }

  let sumX = 0, sumY = 0, cnt = 0;
  let minY = h, maxY = -1;
  for (let i = 0; i < total; i++) {
    const cid = compId[i];
    if (cid < 0) continue;
    if (hasLarge && compAreas[cid] <= 12) continue;
    const x = i % w;
    const y = (i - x) / w;
    sumX += x;
    sumY += y;
    cnt++;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }

  if (cnt === 0) {
    return { valid: false, cogX: 0, cogY: 0, baseCogX: 0, baseCogY: 0, minY: 0, maxY: 0 };
  }

  const baseCutY = minY + (maxY - minY) * 0.75;
  let bSumX = 0, bSumY = 0, bCnt = 0;
  for (let i = 0; i < total; i++) {
    const cid = compId[i];
    if (cid < 0) continue;
    if (hasLarge && compAreas[cid] <= 12) continue;
    const x = i % w;
    const y = (i - x) / w;
    if (y >= baseCutY) {
      bSumX += x;
      bSumY += y;
      bCnt++;
    }
  }
  return {
    valid: true,
    cogX: sumX / cnt,
    cogY: sumY / cnt,
    baseCogX: bCnt > 0 ? bSumX / bCnt : sumX / cnt,
    baseCogY: bCnt > 0 ? bSumY / bCnt : sumY / cnt,
    minY,
    maxY,
  };
}

export function lintAnimationLoop(frames, opts = {}) {
  const groupId = String(opts.groupId || 'loop');
  const profile = opts.profile || inferProfile(groupId, frames[0]?.width || 64, frames[0]?.height || 64);
  const k = frames.length;
  const issues = [];

  if (k < 2 || /(^|:)belt[_0-9]*/i.test(groupId)) {
    return {
      groupId, profile, frameCount: k, pass: true, failCount: 0, warnCount: 0,
      metrics: { baseDrift: 0, wrapStep: 0, maxJerk: 0, maxStep: 0, baselineShift: 0 },
      issues,
    };
  }

  const stats = frames.map(f => computeFrameBodyStats(f.rgba, f.width, f.height));
  if (stats.some(s => !s.valid)) {
    issues.push({
      id: groupId, profile, severity: 'FAIL', rule: 'LOOP_COG', x: 0, y: 0, hex: null,
      metric: 'empty frame in loop', hint: 'ensure every animation frame contains opaque pixels',
    });
    return {
      groupId, profile, frameCount: k, pass: false, failCount: 1, warnCount: 0,
      metrics: { baseDrift: 0, wrapStep: 0, maxJerk: 0, maxStep: 0, baselineShift: 0 },
      issues,
    };
  }

  let baseDrift = 0;
  let worstBaseFrame = 0;
  for (let t = 0; t < k; t++) {
    const nxt = (t + 1) % k;
    const d = Math.hypot(stats[nxt].baseCogX - stats[t].baseCogX, stats[nxt].baseCogY - stats[t].baseCogY);
    if (d > baseDrift) {
      baseDrift = d;
      worstBaseFrame = nxt;
    }
  }

  const wrapStep = Math.hypot(stats[0].cogX - stats[k - 1].cogX, stats[0].cogY - stats[k - 1].cogY);
  let maxStep = 0;
  for (let t = 0; t < k - 1; t++) {
    const d = Math.hypot(stats[t + 1].cogX - stats[t].cogX, stats[t + 1].cogY - stats[t].cogY);
    if (d > maxStep) maxStep = d;
  }
  let maxJerk = 0;
  let worstJerkFrame = 0;
  for (let t = 0; t < k; t++) {
    const prev = (t - 1 + k) % k;
    const nxt = (t + 1) % k;
    const jx = stats[nxt].cogX - 2 * stats[t].cogX + stats[prev].cogX;
    const jy = stats[nxt].cogY - 2 * stats[t].cogY + stats[prev].cogY;
    const j = Math.hypot(jx, jy);
    if (j > maxJerk) {
      maxJerk = j;
      worstJerkFrame = t;
    }
  }

  let minMaxY = Infinity;
  let maxMaxY = -Infinity;
  for (let t = 0; t < k; t++) {
    if (stats[t].maxY < minMaxY) minMaxY = stats[t].maxY;
    if (stats[t].maxY > maxMaxY) maxMaxY = stats[t].maxY;
  }
  const baselineShift = maxMaxY - minMaxY;

  const isActive =
    opts.loopKind === 'active' ||
    profile === 'character' ||
    /(_wf|walk|run|drill|swing|attack|beast)/i.test(groupId);
  const isStaticBase = !isActive && (profile === 'building' || profile === 'prop');

  if (isStaticBase && baseDrift > 0.35) {
    const sev = baseDrift > 0.75 ? 'FAIL' : 'WARN';
    issues.push({
      id: `${groupId}_${worstBaseFrame}`,
      profile,
      severity: sev,
      rule: 'LOOP_COG',
      x: Math.round(stats[worstBaseFrame].baseCogX),
      y: Math.round(stats[worstBaseFrame].baseCogY),
      hex: null,
      metric: `baseDrift=${baseDrift.toFixed(2)}px (WARN>0.35, FAIL>0.75)`,
      hint: 'lock bottom-quarter plinth/base geometry identically across all animation frames',
    });
  }

  if (isActive) {
    const wrapLimit = 1.25 * maxStep + 0.5;
    if (wrapStep > wrapLimit || baselineShift > 2) {
      issues.push({
        id: `${groupId}_${k - 1}->0`,
        profile,
        severity: 'FAIL',
        rule: 'LOOP_COG',
        x: Math.round(stats[0].cogX),
        y: Math.round(stats[0].maxY),
        hex: null,
        metric: `J_wrap=${wrapStep.toFixed(2)}px (limit ${wrapLimit.toFixed(2)}), baselineShift=${baselineShift}px`,
        hint: 'smooth cycle wrap transition and keep foot baseline shift <= 2px across frames',
      });
    }
  } else {
    if (wrapStep > 2.2 || maxJerk > 3.2) {
      issues.push({
        id: `${groupId}_${worstJerkFrame}`,
        profile,
        severity: 'FAIL',
        rule: 'LOOP_COG',
        x: Math.round(stats[worstJerkFrame].cogX),
        y: Math.round(stats[worstJerkFrame].cogY),
        hex: null,
        metric: `J_wrap=${wrapStep.toFixed(2)}px (>2.2), J_max=${maxJerk.toFixed(2)}px (>3.2)`,
        hint: 'balance periodic motion around a steady center of mass across the cycle wrap',
      });
    }
  }

  let failCount = 0;
  let warnCount = 0;
  for (const iss of issues) {
    if (iss.severity === 'FAIL') failCount++;
    else warnCount++;
  }
  return {
    groupId,
    profile,
    frameCount: k,
    pass: failCount === 0,
    failCount,
    warnCount,
    metrics: {
      baseDrift: Number(baseDrift.toFixed(3)),
      wrapStep: Number(wrapStep.toFixed(3)),
      maxJerk: Number(maxJerk.toFixed(3)),
      maxStep: Number(maxStep.toFixed(3)),
      baselineShift,
    },
    issues,
  };
}

// ============================================================================
// 4. ASCII Pixel Grid Formatter (--grid)
// ============================================================================

const ASCII_SYMBOLS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789@#$%&*+=~^:;<>';

function formatMatFlags(m) {
  if (m === 0) return 'SOLID';
  const tags = [];
  if (m & MAT.EMISSIVE) tags.push('EMISSIVE');
  if (m & MAT.SPARKLE) tags.push('SPARKLE');
  if (m & MAT.NO_OUTLINE) tags.push('NO_OUTLINE');
  if (m & MAT.ORGANIC) tags.push('ORGANIC');
  if (m & MAT.CRYSTAL) tags.push('CRYSTAL');
  if (m & MAT.METAL) tags.push('METAL');
  if (m & MAT.DITHER) tags.push('DITHER');
  if (m & MAT.STAMP_LOCK) tags.push('STAMP_LOCK');
  return tags.join('|');
}

export function formatAsciiGrid(asset, opts = {}) {
  const { id = 'asset', width: w, height: h, drawW = w, drawH = h, rgba, emissiveRgba = null, part = null, mat = null } = asset;
  const layer = opts.layer || 'color';

  let x0 = 0, y0 = 0, cw = w, ch = h;
  if (opts.crop) {
    x0 = Math.max(0, opts.crop.x | 0);
    y0 = Math.max(0, opts.crop.y | 0);
    cw = Math.max(1, Math.min(w - x0, opts.crop.w | 0));
    ch = Math.max(1, Math.min(h - y0, opts.crop.h | 0));
  } else if (opts.at) {
    const rad = Math.max(1, opts.radius ?? 6);
    x0 = Math.max(0, (opts.at.x | 0) - rad);
    y0 = Math.max(0, (opts.at.y | 0) - rad);
    const x1 = Math.min(w - 1, (opts.at.x | 0) + rad);
    const y1 = Math.min(h - 1, (opts.at.y | 0) + rad);
    cw = Math.max(1, x1 - x0 + 1);
    ch = Math.max(1, y1 - y0 + 1);
  }

  const markMap = new Map();
  const markNotes = [];
  if (opts.mark) {
    if (opts.at) {
      const tx = opts.at.x | 0;
      const ty = opts.at.y | 0;
      if (tx >= x0 && tx < x0 + cw && ty >= y0 && ty < y0 + ch) {
        const off = (ty * w + tx) * 4;
        const hex = rgbToHex(rgba[off], rgba[off + 1], rgba[off + 2]);
        markMap.set(`${tx},${ty}`, '*');
        markNotes.push(`* target (${tx},${ty}) ${hex} a=${rgba[off + 3]}`);
      }
    }
    const lintRes = lintRgbaAsset(rgba, w, h, { id, profile: opts.profile, part, mat, emissiveRgba, maxCoordsPerRule: 24 });
    for (const iss of lintRes.issues) {
      if (iss.x === null || iss.y === null) continue;
      if (iss.x < x0 || iss.x >= x0 + cw || iss.y < y0 || iss.y >= y0 + ch) continue;
      const key = `${iss.x},${iss.y}`;
      const sym = iss.severity === 'FAIL' ? '!' : '?';
      if (!markMap.has(key)) markMap.set(key, sym);
      markNotes.push(`${sym} ${iss.rule} (${iss.x},${iss.y}) ${iss.hex || ''} - ${iss.hint}`);
    }
  }

  const keyToSym = new Map();
  const legend = [];
  const getSym = (key, label) => {
    let s = keyToSym.get(key);
    if (!s) {
      s = legend.length < ASCII_SYMBOLS.length ? ASCII_SYMBOLS[legend.length] : '#';
      keyToSym.set(key, s);
      legend.push(`${s}=${label}`);
    }
    return s;
  };

  const lines = [];
  lines.push(`[GRID] ${id} (${w}x${h}, draw ${drawW}x${drawH}, layer=${layer}, window=${x0},${y0} ${cw}x${ch})`);

  // Coordinate ruler
  let tens = '     ';
  let ones = '     ';
  for (let x = x0; x < x0 + cw; x++) {
    tens += String(Math.floor(x / 10) % 10);
    ones += String(x % 10);
  }
  lines.push(tens);
  lines.push(ones);
  lines.push('    +' + '-'.repeat(cw));

  for (let y = y0; y < y0 + ch; y++) {
    let row = String(y).padStart(3, ' ') + ' |';
    for (let x = x0; x < x0 + cw; x++) {
      const mSym = markMap.get(`${x},${y}`);
      if (mSym) {
        row += mSym;
        continue;
      }
      const idx = y * w + x;
      const off = idx * 4;
      if (layer === 'part') {
        if (!part || rgba[off + 3] === 0) { row += '.'; continue; }
        const pVal = part[idx];
        row += getSym(`p:${pVal}`, `part_${pVal}`);
      } else if (layer === 'mat') {
        if (!mat || rgba[off + 3] === 0) { row += '.'; continue; }
        const mVal = mat[idx];
        row += getSym(`m:${mVal}`, formatMatFlags(mVal));
      } else if (layer === 'emissive') {
        if (!emissiveRgba || emissiveRgba[off + 3] === 0) { row += '.'; continue; }
        const hex = rgbToHex(emissiveRgba[off], emissiveRgba[off + 1], emissiveRgba[off + 2]);
        row += getSym(`e:${hex}`, `${hex}(a=${emissiveRgba[off + 3]})`);
      } else {
        const a = rgba[off + 3];
        if (a === 0) { row += '.'; continue; }
        const hex = rgbToHex(rgba[off], rgba[off + 1], rgba[off + 2]);
        const label = a < 255 ? `${hex}(a=${a})` : hex;
        row += getSym(`c:${label}`, label);
      }
    }
    lines.push(row);
  }

  if (legend.length > 0) {
    lines.push(`Legend (.=transparent): ${legend.join('  ')}`);
  } else {
    lines.push('Legend: (empty / no metadata layer attached)');
  }
  if (markNotes.length > 0) {
    lines.push('Marks:');
    for (const n of markNotes.slice(0, 12)) lines.push(`  ${n}`);
  }
  return lines.join('\n');
}

// ============================================================================
// 5. Pure-Node PNG Encoder (node:zlib + CRC32) & Contact Sheet Renderer
// ============================================================================

const CRC32_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[i] = c >>> 0;
  }
  return t;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC32_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function encodePngRgba(rgba, width, height) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = width * 4;
  const raw = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const rOff = y * (stride + 1);
    raw[rOff] = 0; // filter None
    const sOff = y * stride;
    for (let i = 0; i < stride; i++) {
      raw[rOff + 1 + i] = rgba[sOff + i];
    }
  }
  const compressed = zlib.deflateSync(raw, { level: 6 });
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', compressed),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

// Crisp 3x5 bitmap font (each glyph is 5 rows of 3 bits)
const FONT_3X5 = Object.freeze({
  '0': [0b111, 0b101, 0b101, 0b101, 0b111],
  '1': [0b010, 0b110, 0b010, 0b010, 0b111],
  '2': [0b111, 0b001, 0b111, 0b100, 0b111],
  '3': [0b111, 0b001, 0b111, 0b001, 0b111],
  '4': [0b101, 0b101, 0b111, 0b001, 0b001],
  '5': [0b111, 0b100, 0b111, 0b001, 0b111],
  '6': [0b111, 0b100, 0b111, 0b101, 0b111],
  '7': [0b111, 0b001, 0b010, 0b010, 0b010],
  '8': [0b111, 0b101, 0b111, 0b101, 0b111],
  '9': [0b111, 0b101, 0b111, 0b001, 0b111],
  'A': [0b010, 0b101, 0b111, 0b101, 0b101],
  'B': [0b110, 0b101, 0b110, 0b101, 0b110],
  'C': [0b111, 0b100, 0b100, 0b100, 0b111],
  'D': [0b110, 0b101, 0b101, 0b101, 0b110],
  'E': [0b111, 0b100, 0b110, 0b100, 0b111],
  'F': [0b111, 0b100, 0b110, 0b100, 0b100],
  'G': [0b111, 0b100, 0b101, 0b101, 0b111],
  'H': [0b101, 0b101, 0b111, 0b101, 0b101],
  'I': [0b111, 0b010, 0b010, 0b010, 0b111],
  'J': [0b001, 0b001, 0b001, 0b101, 0b111],
  'K': [0b101, 0b101, 0b110, 0b101, 0b101],
  'L': [0b100, 0b100, 0b100, 0b100, 0b111],
  'M': [0b101, 0b111, 0b111, 0b101, 0b101],
  'N': [0b111, 0b101, 0b101, 0b101, 0b101],
  'O': [0b111, 0b101, 0b101, 0b101, 0b111],
  'P': [0b111, 0b101, 0b111, 0b100, 0b100],
  'Q': [0b111, 0b101, 0b101, 0b111, 0b001],
  'R': [0b110, 0b101, 0b110, 0b101, 0b101],
  'S': [0b111, 0b100, 0b111, 0b001, 0b111],
  'T': [0b111, 0b010, 0b010, 0b010, 0b010],
  'U': [0b101, 0b101, 0b101, 0b101, 0b111],
  'V': [0b101, 0b101, 0b101, 0b101, 0b010],
  'W': [0b101, 0b101, 0b111, 0b111, 0b101],
  'X': [0b101, 0b101, 0b010, 0b101, 0b101],
  'Y': [0b101, 0b101, 0b010, 0b010, 0b010],
  'Z': [0b111, 0b001, 0b010, 0b100, 0b111],
  ':': [0b000, 0b010, 0b000, 0b010, 0b000],
  '_': [0b000, 0b000, 0b000, 0b000, 0b111],
  '-': [0b000, 0b000, 0b111, 0b000, 0b000],
  '+': [0b000, 0b010, 0b111, 0b010, 0b000],
  '=': [0b000, 0b111, 0b000, 0b111, 0b000],
  ',': [0b000, 0b000, 0b000, 0b010, 0b100],
  '.': [0b000, 0b000, 0b000, 0b000, 0b010],
  '/': [0b001, 0b001, 0b010, 0b100, 0b100],
  '(': [0b010, 0b100, 0b100, 0b100, 0b010],
  ')': [0b010, 0b001, 0b001, 0b001, 0b010],
  ' ': [0b000, 0b000, 0b000, 0b000, 0b000],
});

function drawBitmapText(dst, dw, dh, text, ox, oy, color, pxScale = 2) {
  const s = String(text || '').toUpperCase();
  const [cr, cg, cb] = color;
  let cx = ox;
  for (let i = 0; i < s.length; i++) {
    const glyph = FONT_3X5[s[i]] || FONT_3X5[' '];
    for (let gy = 0; gy < 5; gy++) {
      const rowBits = glyph[gy];
      for (let gx = 0; gx < 3; gx++) {
        if ((rowBits & (1 << (2 - gx))) === 0) continue;
        for (let sy = 0; sy < pxScale; sy++) {
          const py = oy + gy * pxScale + sy;
          if (py < 0 || py >= dh) continue;
          for (let sx = 0; sx < pxScale; sx++) {
            const px = cx + gx * pxScale + sx;
            if (px < 0 || px >= dw) continue;
            const off = (py * dw + px) * 4;
            dst[off] = cr; dst[off + 1] = cg; dst[off + 2] = cb; dst[off + 3] = 255;
          }
        }
      }
    }
    cx += 4 * pxScale;
  }
}

function fillSheetRect(dst, dw, dh, rx, ry, rw, rh, r, g, b, a = 255) {
  const x0 = Math.max(0, rx | 0);
  const y0 = Math.max(0, ry | 0);
  const x1 = Math.min(dw, (rx + rw) | 0);
  const y1 = Math.min(dh, (ry + rh) | 0);
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const off = (y * dw + x) * 4;
      if (a >= 255) {
        dst[off] = r; dst[off + 1] = g; dst[off + 2] = b; dst[off + 3] = 255;
      } else {
        blendPixel(dst, off, r, g, b, a, 1, 'source-over');
      }
    }
  }
}

function fillBackground(dst, dw, dh, rx, ry, rw, rh, bgMode) {
  const x0 = Math.max(0, rx | 0);
  const y0 = Math.max(0, ry | 0);
  const x1 = Math.min(dw, (rx + rw) | 0);
  const y1 = Math.min(dh, (ry + rh) | 0);
  for (let y = y0; y < y1; y++) {
    for (let x = x0; x < x1; x++) {
      const off = (y * dw + x) * 4;
      if (bgMode === 'checker') {
        const light = (((x - x0) >> 3) + ((y - y0) >> 3)) % 2 === 0;
        const v = light ? 204 : 150;
        dst[off] = v; dst[off + 1] = v + 4; dst[off + 2] = v + 10; dst[off + 3] = 255;
      } else if (bgMode === 'emissive') {
        dst[off] = 9; dst[off + 1] = 13; dst[off + 2] = 22; dst[off + 3] = 255;
      } else {
        // Day meadow #517a54 (subtle 8px weave for ground depth)
        const weave = ((((x - x0) >> 2) ^ ((y - y0) >> 2)) & 3) === 0;
        dst[off] = weave ? 77 : 81;
        dst[off + 1] = weave ? 116 : 122;
        dst[off + 2] = weave ? 80 : 84;
        dst[off + 3] = 255;
      }
    }
  }
}

function blitScaledNearest(dst, dw, dh, srcRgba, sw, sh, ox, oy, scale, alphaMul = 1) {
  for (let sy = 0; sy < sh; sy++) {
    for (let sx = 0; sx < sw; sx++) {
      const sOff = (sy * sw + sx) * 4;
      const sa = srcRgba[sOff + 3];
      if (sa === 0) continue;
      const sr = srcRgba[sOff];
      const sg = srcRgba[sOff + 1];
      const sb = srcRgba[sOff + 2];
      for (let dy = 0; dy < scale; dy++) {
        const py = oy + sy * scale + dy;
        if (py < 0 || py >= dh) continue;
        for (let dx = 0; dx < scale; dx++) {
          const px = ox + sx * scale + dx;
          if (px < 0 || px >= dw) continue;
          blendPixel(dst, (py * dw + px) * 4, sr, sg, sb, sa, alphaMul, 'source-over');
        }
      }
    }
  }
}

export function renderContactSheetPng(assets, opts = {}) {
  if (!Array.isArray(assets) || assets.length === 0) {
    throw new Error('renderContactSheetPng requires at least one asset');
  }
  const scale = Math.max(2, Math.min(8, Number(opts.scale) || 4));
  const bgs = Array.isArray(opts.backgrounds) && opts.backgrounds.length > 0
    ? opts.backgrounds
    : ['day', 'night', 'checker'];
  const showEmissive = opts.emissive !== false;
  const includeEmissiveMaskCol = opts.emissive === true && assets.some(a => !!a.emissiveRgba);
  const cols = includeEmissiveMaskCol ? [...bgs, 'emissive'] : [...bgs];

  let maxW = 32;
  let maxH = 32;
  for (const a of assets) {
    if (a.width > maxW) maxW = a.width;
    if (a.height > maxH) maxH = a.height;
  }

  const pad = 10;
  const labelW = 240;
  const cellW = maxW + pad + maxW * scale + pad * 2;
  const cellH = Math.max(48, maxH * scale + pad * 2);
  const headerH = 30;
  const totalW = pad + labelW + cols.length * (cellW + pad);
  const totalH = headerH + pad + assets.length * (cellH + pad);

  const buf = new Uint8ClampedArray(totalW * totalH * 4);
  // Dark Song-slate framing background
  fillSheetRect(buf, totalW, totalH, 0, 0, totalW, totalH, 18, 22, 30, 255);
  fillSheetRect(buf, totalW, totalH, 0, 0, totalW, headerH, 26, 32, 44, 255);

  drawBitmapText(buf, totalW, totalH, 'ASSET / DIMS', pad + 6, 10, [226, 232, 240], 2);
  for (let c = 0; c < cols.length; c++) {
    const cx = pad + labelW + c * (cellW + pad);
    const title = cols[c] === 'emissive'
      ? `EMISSIVE MASK (1X + ${scale}X)`
      : `${cols[c].toUpperCase()} (1X + ${scale}X)`;
    drawBitmapText(buf, totalW, totalH, title, cx + 6, 10, [245, 208, 120], 2);
  }

  for (let r = 0; r < assets.length; r++) {
    const a = assets[r];
    const ry = headerH + pad + r * (cellH + pad);
    // Label card
    fillSheetRect(buf, totalW, totalH, pad, ry, labelW - pad, cellH, 24, 30, 40, 255);
    const shortId = a.id.length > 26 ? a.id.slice(0, 26) : a.id;
    drawBitmapText(buf, totalW, totalH, shortId, pad + 6, ry + 10, [235, 242, 250], 2);
    drawBitmapText(
      buf, totalW, totalH,
      `${a.width}X${a.height} DRW ${a.drawW || a.width}X${a.drawH || a.height}`,
      pad + 6, ry + 26, [148, 163, 184], 2
    );
    const emInfo = countEmissivePixels(a.emissiveRgba, a.mat, a.width * a.height);
    if (emInfo.count > 0) {
      drawBitmapText(buf, totalW, totalH, `EMISSIVE ${emInfo.count}PX`, pad + 6, ry + 42, [125, 230, 220], 2);
    }

    for (let c = 0; c < cols.length; c++) {
      const mode = cols[c];
      const cx = pad + labelW + c * (cellW + pad);
      fillBackground(buf, totalW, totalH, cx, ry, cellW, cellH, mode);

      const ox1 = cx + pad + Math.floor((maxW - a.width) / 2);
      const oy1 = ry + Math.floor((cellH - a.height) / 2);
      const oxS = cx + pad + maxW + pad + Math.floor((maxW * scale - a.width * scale) / 2);
      const oyS = ry + Math.floor((cellH - a.height * scale) / 2);

      if (mode === 'emissive') {
        if (a.emissiveRgba) {
          blitScaledNearest(buf, totalW, totalH, a.emissiveRgba, a.width, a.height, ox1, oy1, 1, 1);
          blitScaledNearest(buf, totalW, totalH, a.emissiveRgba, a.width, a.height, oxS, oyS, scale, 1);
        }
      } else {
        blitScaledNearest(buf, totalW, totalH, a.rgba, a.width, a.height, ox1, oy1, 1, 1);
        blitScaledNearest(buf, totalW, totalH, a.rgba, a.width, a.height, oxS, oyS, scale, 1);
        if (mode === 'night') {
          // Exact Spec v2 (#39/#40/#41) night shroud: rgba(10,19,36,0.74)
          fillSheetRect(buf, totalW, totalH, cx, ry, cellW, cellH, 10, 19, 36, Math.round(0.74 * 255));
          // Exact Spec v2 (#39/#40/#41) chroma-preserving emissive composite: source-over alpha=0.92
          if (showEmissive && a.emissiveRgba) {
            blitScaledNearest(buf, totalW, totalH, a.emissiveRgba, a.width, a.height, ox1, oy1, 1, 0.92);
            blitScaledNearest(buf, totalW, totalH, a.emissiveRgba, a.width, a.height, oxS, oyS, scale, 0.92);
          }
        }
      }
    }
  }

  return encodePngRgba(buf, totalW, totalH);
}

// ============================================================================
// 6. Asset Registry Loader (PixelSpriteBank + 4-Dir Character Showcase)
// ============================================================================

const BANK_CATEGORIES = [
  'buildings', 'props', 'items', 'tiles', 'terrainEdges', 'walls', 'mountains',
  'ao', 'crops', 'units', 'beasts', 'enemies', 'fx', 'megastructures',
  'vehicleParts', 'shipModules',
];

const SHOWCASE_ARCHETYPES = [
  { id: 'story_cloud',  entity: { uniqueNpc:'taixu_fairy' } },
  { id: 'story_bridge', entity: { uniqueNpc:'lin_shuang' } },
  { id: 'story_market', entity: { uniqueNpc:'shen_wanshan' } },
  { id: 'human',        entity: { id: 'sc_human',   name: '林青墨', role: 'scholar', gender: 'M', appearanceSeed: 'sc_human_01',   appearance: { lineage: 'human',        gender: 'M', outfitIdx: 0 } } },
  { id: 'fox_yaoxiu',   entity: { id: 'sc_fox',     name: '苏灵璃', role: 'healer',  gender: 'F', appearanceSeed: 'sc_fox_02',     appearance: { lineage: 'fox_yaoxiu',   gender: 'F', outfitIdx: 13 } } },
  { id: 'tiger_yaoxiu', entity: { id: 'sc_tiger',   name: '白烈虎', role: 'soldier', gender: 'M', appearanceSeed: 'sc_tiger_03',   appearance: { lineage: 'tiger_yaoxiu', gender: 'M', outfitIdx: 3 } } },
  { id: 'dragon_born',  entity: { id: 'sc_dragon',  name: '沧玄龙', role: 'soldier', gender: 'M', appearanceSeed: 'sc_dragon_04',  appearance: { lineage: 'dragon_born',  gender: 'M', outfitIdx: 19 } } },
  { id: 'lingyu',       entity: { id: 'sc_lingyu',  name: '青鸾羽', role: 'scholar', gender: 'F', appearanceSeed: 'sc_lingyu_05',  appearance: { lineage: 'lingyu',       gender: 'F', outfitIdx: 10 } } },
  { id: 'xuanjia',      entity: { id: 'sc_xuanjia', name: '墨守誓', role: 'soldier', gender: 'M', appearanceSeed: 'sc_xuanjia_06', appearance: { lineage: 'xuanjia',      gender: 'M', outfitIdx: 11 } } },
  { id: 'juxiong',      entity: { id: 'sc_juxiong', name: '昆仑岳', role: 'soldier', gender: 'M', appearanceSeed: 'sc_juxiong_07', appearance: { lineage: 'juxiong',      gender: 'M', outfitIdx: 8 } } },
  { id: 'jiou',         entity: { id: 'sc_jiou',    name: '天工玖', role: 'artisan', gender: 'M', appearanceSeed: 'sc_jiou_08',    appearance: { lineage: 'jiou',         gender: 'M', outfitIdx: 12 } } },
];

const SHOWCASE_DIRS = ['south', 'east', 'north', 'west'];

function extractCanvasAsset(id, canvas) {
  const rgba = canvas._rgba || canvas.rgba || canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height).data;
  const emissiveRgba =
    canvas._emissiveRgba ||
    canvas._emissiveCanvas?._rgba ||
    canvas._emissiveCanvas?.rgba ||
    null;
  const part = canvas._meta?.part || null;
  const mat = canvas._meta?.mat || null;
  return {
    id,
    width: canvas.width,
    height: canvas.height,
    drawW: canvas.drawW || canvas.width,
    drawH: canvas.drawH || canvas.height,
    hdScale: canvas.hdScale || (canvas.width / Math.max(1, canvas.drawW || canvas.width)),
    rgba,
    emissiveRgba,
    part,
    mat,
  };
}

async function loadAssetCatalog(globStr = '*') {
  installHeadlessCanvasShim();
  const matches = compileGlobMatcher(globStr);

  const wantsChar =
    globStr === '*' ||
    /(chibi|portrait)/i.test(globStr) ||
    !globStr.includes(':');
  const wantsBank =
    globStr === '*' ||
    !(/^(chibi|portrait):/i.test(globStr) && !globStr.includes(','));

  const entries = [];

  if (wantsBank) {
    const spritesUrl = pathToFileURL(path.join(ROOT_DIR, 'js', 'sprites.js')).href;
    const { PixelSpriteBank } = await import(spritesUrl);
    const bank = new PixelSpriteBank();
    for (const cat of BANK_CATEGORIES) {
      const group = bank[cat];
      if (!group || typeof group !== 'object') continue;
      const keys = Object.keys(group).sort();
      for (const key of keys) {
        const val = group[key];
        if (!val || typeof val !== 'object' || !(val.width > 0) || !(val.height > 0)) continue;
        const id = `${cat}:${key}`;
        if (!matches(id)) continue;
        const asset = extractCanvasAsset(id, val);
        entries.push({
          id,
          width: asset.width,
          height: asset.height,
          drawW: asset.drawW,
          drawH: asset.drawH,
          profile: inferProfile(id, asset.width, asset.height),
          emissivePx: countEmissivePixels(asset.emissiveRgba, asset.mat, asset.width * asset.height).count,
          materialize: () => asset,
        });
      }
    }
  }

  if (wantsChar) {
    const charUrl = pathToFileURL(path.join(ROOT_DIR, 'js', 'characterAppearance.js')).href;
    const { renderAppearanceSurface, ensureEntityAppearance, founderPerson, MAP_SPRITE_W, MAP_SPRITE_H, MAP_DRAW_W, MAP_DRAW_H } = await import(charUrl);
    const { DUTY_IDS } = await import(new URL('dutyArt.js',charUrl));
    const workers = DUTY_IDS.map(duty => ({ id:'duty_'+duty, duty, entity:{
      id:'work_01',name:'卫南枝',role:'worker',age:26,gender:'F',appearanceSeed:'work_shift_1',
    }}));
    const founders = ['su_qingqiu','chen_mobai','gu_changfeng'].map(key => ({
      id:'founder_'+key, entity:founderPerson(key),
    }));
    const guard = { id:'guard_post', entity:{ id:'npc_ironforge_city_guard_1', name:'卫长·晏平',
      role:'guard', spriteKey:'npc_guard', isGuard:true, gender:'M', age:58, townId:'ironforge_city', appearanceSeed:4001,
      appearance:{lineage:'human',gender:'M',bodyIdx:6,hairStyle:'helm',outfitIdx:17,featIdx:4},
    }};
    // 直接取游戏中两户店主的同一份造型，防止肖像和街景各自漂移。
    const { styleResident } = await import(new URL('townResidents.js', charUrl));
    const { TOWN_STALLS } = await import(new URL('townFavors.js', charUrl));
    const yard={ seed:12761, tiles:[[{x:0,y:0,ground:'grass'}]], w:1,h:1,width:1,height:1 };
    const vendors=Object.keys(TOWN_STALLS).flatMap(townId=>[0,1].map(i=>({
      id:'vendor_'+townId+'_c'+i,
      entity:styleResident({id:'npc_'+townId+'_c'+i,townId,x:16,y:16,
        role:'citizen',spriteKey:'npc_villager'},i+1,yard),
    })));
    for (const arch of [...SHOWCASE_ARCHETYPES,...founders,guard,...workers,...vendors]) {
      ensureEntityAppearance(arch.entity);
      for (const dir of SHOWCASE_DIRS) {
        for (let wf = 0; wf < 4; wf++) {
          const id = `chibi:${arch.id}_${dir}_wf${wf}`;
          if (!matches(id)) continue;
          let cached = null;
          entries.push({
            id,
            width: MAP_SPRITE_W,
            height: MAP_SPRITE_H,
            drawW: MAP_DRAW_W,
            drawH: MAP_DRAW_H,
            profile: 'character',
            emissivePx: 0,
            materialize: () => {
              if (!cached) {
                const walk = !arch.duty || arch.duty==='bundle' || arch.duty==='crate';
                const { rgba, part, mat } = renderAppearanceSurface(arch.entity, 'map', dir, walk ? wf : 0, 0, arch.duty, wf);
                cached = {
                  id, width: MAP_SPRITE_W, height: MAP_SPRITE_H,
                  drawW: MAP_DRAW_W, drawH: MAP_DRAW_H, hdScale: 2,
                  rgba, emissiveRgba: null, part, mat,
                };
              }
              return cached;
            },
          });
        }
        if (arch.duty) continue;
        const pid = `portrait:${arch.id}_${dir}`;
        if (matches(pid)) {
          let cachedP = null;
          entries.push({
            id: pid,
            width: 128,
            height: 128,
            drawW: 64,
            drawH: 64,
            profile: 'character',
            emissivePx: 0,
            materialize: () => {
              if (!cachedP) {
                const { rgba, part, mat } = renderAppearanceSurface(arch.entity, 'portrait', dir, 0);
                cachedP = {
                  id: pid, width: 128, height: 128,
                  drawW: 64, drawH: 64, hdScale: 2,
                  rgba, emissiveRgba: null, part, mat,
                };
              }
              return cachedP;
            },
          });
        }
      }
    }
  }

  return entries;
}

function groupAnimationFrames(materializedAssets) {
  const groups = new Map();
  for (const a of materializedAssets) {
    // Match trailing _<digit> or _wf<digit>
    const m = a.id.match(/^(.+?)_(wf)?(\d+)$/);
    if (!m) continue;
    const base = m[2] ? `${m[1]}_wf` : m[1];
    const idx = parseInt(m[3], 10);
    if (!groups.has(base)) groups.set(base, []);
    groups.get(base).push({ idx, asset: a });
  }
  const result = [];
  for (const [groupId, list] of groups.entries()) {
    list.sort((a, b) => a.idx - b.idx);
    // Require contiguous 0..N-1 with at least 2 frames
    if (list.length < 2 || list[0].idx !== 0) continue;
    let contiguous = true;
    for (let i = 0; i < list.length; i++) {
      if (list[i].idx !== i) { contiguous = false; break; }
    }
    if (!contiguous) continue;
    result.push({ groupId, frames: list.map(item => item.asset) });
  }
  return result;
}

// ============================================================================
// 7. CLI Argument Parser & Entrypoint
// ============================================================================

function parseArgs(argv) {
  const opts = {
    mode: null,
    target: null,
    profile: null,
    strict: false,
    json: false,
    maxIssues: 8,
    crop: null,
    at: null,
    radius: 6,
    layer: 'color',
    mark: false,
    out: null,
    scale: 4,
    bg: ['day', 'night', 'checker'],
    emissive: false,
  };
  for (let i = 0; i < argv.length; i++) {
    let arg = argv[i];
    let inlineVal = null;
    const eq = arg.indexOf('=');
    if (arg.startsWith('--') && eq > 0) {
      inlineVal = arg.slice(eq + 1);
      arg = arg.slice(0, eq);
    }
    const nextVal = () => (inlineVal !== null ? inlineVal : (argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : null));

    if (arg === '--list') {
      opts.mode = 'list';
      opts.target = nextVal() || '*';
    } else if (arg === '--lint') {
      opts.mode = 'lint';
      opts.target = nextVal() || '*';
    } else if (arg === '--grid') {
      opts.mode = 'grid';
      opts.target = nextVal();
    } else if (arg === '--sheet') {
      opts.mode = 'sheet';
      opts.target = nextVal() || '*';
    } else if (arg === '--profile') {
      opts.profile = nextVal();
    } else if (arg === '--strict') {
      opts.strict = true;
    } else if (arg === '--json') {
      opts.json = true;
    } else if (arg === '--max-issues') {
      opts.maxIssues = Math.max(1, parseInt(nextVal() || '8', 10) || 8);
    } else if (arg === '--crop') {
      const v = String(nextVal() || '').split(',').map(Number);
      if (v.length === 4 && v.every(Number.isFinite)) opts.crop = { x: v[0], y: v[1], w: v[2], h: v[3] };
    } else if (arg === '--at') {
      const v = String(nextVal() || '').split(',').map(Number);
      if (v.length === 2 && v.every(Number.isFinite)) opts.at = { x: v[0], y: v[1] };
    } else if (arg === '--radius') {
      opts.radius = Math.max(1, parseInt(nextVal() || '6', 10) || 6);
    } else if (arg === '--layer') {
      opts.layer = nextVal() || 'color';
    } else if (arg === '--mark') {
      opts.mark = true;
    } else if (arg === '--out') {
      opts.out = nextVal();
    } else if (arg === '--scale') {
      opts.scale = Math.max(2, parseInt(nextVal() || '4', 10) || 4);
    } else if (arg === '--bg') {
      const raw = String(nextVal() || 'day,night,checker');
      opts.bg = raw.split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
    } else if (arg === '--emissive') {
      opts.emissive = true;
    } else if (arg === '--help' || arg === '-h') {
      opts.mode = 'help';
    }
  }
  return opts;
}

function printHelp() {
  console.log([
    'Lingshu Era Pixel Workbench (tools/pixel_workbench.mjs)',
    'Usage:',
    '  node tools/pixel_workbench.mjs --list [glob]',
    '  node tools/pixel_workbench.mjs --lint [glob] [--profile tile|building|prop|character|icon32] [--strict] [--json] [--max-issues=8]',
    '  node tools/pixel_workbench.mjs --grid <cat:key> [--crop x,y,w,h | --at x,y --radius 6] [--layer color|part|mat|emissive] [--mark]',
    '  node tools/pixel_workbench.mjs --sheet [glob] --out <path.png> [--scale 4] [--bg day,night,checker] [--emissive]',
  ].join('\n'));
}

async function runCli(argv) {
  const opts = parseArgs(argv);
  if (!opts.mode || opts.mode === 'help') {
    printHelp();
    return 0;
  }

  if (opts.mode === 'list') {
    const entries = await loadAssetCatalog(opts.target);
    if (opts.json) {
      console.log(JSON.stringify(entries.map(({ materialize, ...rest }) => rest), null, 2));
      return 0;
    }
    console.log(`${'ID'.padEnd(36)} ${'PX'.padEnd(9)} ${'DRAW'.padEnd(9)} ${'PROFILE'.padEnd(10)} EMISSIVE_PX`);
    console.log('-'.repeat(78));
    let totalEm = 0;
    for (const e of entries) {
      if (e.emissivePx > 0) totalEm++;
      console.log(
        `${e.id.padEnd(36)} ${`${e.width}x${e.height}`.padEnd(9)} ${`${e.drawW}x${e.drawH}`.padEnd(9)} ${e.profile.padEnd(10)} ${e.emissivePx}`
      );
    }
    console.log(`\n[INFO] Matched ${entries.length} assets (${totalEm} with emissive pixels).`);
    return 0;
  }

  if (opts.mode === 'grid') {
    if (!opts.target) {
      console.error('[FAIL] --grid requires an asset id such as buildings:campfire_0 or chibi:human_south_wf0');
      return 1;
    }
    const entries = await loadAssetCatalog(opts.target);
    const exact = entries.find(e => e.id.toLowerCase() === opts.target.toLowerCase()) || entries[0];
    if (!exact) {
      console.error(`[FAIL] Asset not found: ${opts.target}`);
      return 1;
    }
    const asset = exact.materialize();
    console.log(formatAsciiGrid(asset, {
      crop: opts.crop,
      at: opts.at,
      radius: opts.radius,
      layer: opts.layer,
      mark: opts.mark,
      profile: opts.profile,
    }));
    return 0;
  }

  if (opts.mode === 'sheet') {
    if (!opts.out) {
      console.error('[FAIL] --sheet requires --out <path.png>');
      return 1;
    }
    const entries = await loadAssetCatalog(opts.target);
    if (entries.length === 0) {
      console.error(`[FAIL] No assets matched glob: ${opts.target}`);
      return 1;
    }
    const assets = entries.map(e => e.materialize());
    const pngBuf = renderContactSheetPng(assets, {
      scale: opts.scale,
      backgrounds: opts.bg,
      emissive: opts.emissive,
    });
    const outPath = path.isAbsolute(opts.out) ? opts.out : path.resolve(ROOT_DIR, opts.out);
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    fs.writeFileSync(outPath, pngBuf);
    console.log(`[PASS] Wrote contact sheet (${assets.length} assets, ${pngBuf.length} bytes) -> ${outPath}`);
    return 0;
  }

  if (opts.mode === 'lint') {
    const entries = await loadAssetCatalog(opts.target);
    if (entries.length === 0) {
      console.error(`[FAIL] No assets matched glob: ${opts.target}`);
      return 1;
    }

    const materialized = entries.map(e => e.materialize());
    const assetResults = [];
    let totalFails = 0;
    let totalWarns = 0;
    let emissiveFrameCount = 0;
    let emissiveVramBytes = 0;

    for (const a of materialized) {
      const res = lintRgbaAsset(a.rgba, a.width, a.height, {
        id: a.id,
        profile: opts.profile || undefined,
        part: a.part,
        mat: a.mat,
        emissiveRgba: a.emissiveRgba,
        maxCoordsPerRule: Math.min(3, opts.maxIssues),
      });
      assetResults.push(res);
      totalFails += res.failCount;
      totalWarns += res.warnCount;
      if (res.metrics.emissivePx > 0) {
        emissiveFrameCount++;
        emissiveVramBytes += a.width * a.height * 4;
      }
    }

    // Rule 5: Multi-frame animation loops
    const loopGroups = groupAnimationFrames(materialized);
    const loopResults = [];
    for (const g of loopGroups) {
      const lr = lintAnimationLoop(g.frames, { groupId: g.groupId, profile: opts.profile || undefined });
      loopResults.push(lr);
      totalFails += lr.failCount;
      totalWarns += lr.warnCount;
    }

    // Rule 6b: Global emissive VRAM & frame budget
    const emissiveVramMb = emissiveVramBytes / (1024 * 1024);
    const budgetIssues = [];
    if (emissiveFrameCount > 32 || emissiveVramMb > 0.4) {
      budgetIssues.push({
        id: 'budget:emissive',
        profile: 'global',
        severity: 'FAIL',
        rule: 'EMISSIVE_BUDGET',
        x: null,
        y: null,
        hex: null,
        metric: `frames=${emissiveFrameCount} (>32), vram=${emissiveVramMb.toFixed(3)}MB (>0.400MB)`,
        hint: 'keep world emissive frames <= 32 and emissive VRAM <= 0.4 MB; reserve MAT.EMISSIVE for true light sources',
      });
      totalFails++;
    } else if (emissiveFrameCount > 24) {
      budgetIssues.push({
        id: 'budget:emissive',
        profile: 'global',
        severity: 'WARN',
        rule: 'EMISSIVE_BUDGET',
        x: null,
        y: null,
        hex: null,
        metric: `frames=${emissiveFrameCount} (>24), vram=${emissiveVramMb.toFixed(3)}MB`,
        hint: 'approaching 32-frame emissive cap; avoid allocating emissive canvases for non-luminous sprites',
      });
      totalWarns++;
    }

    if (opts.json) {
      console.log(JSON.stringify({
        summary: {
          matched: assetResults.length,
          loops: loopResults.length,
          passed: assetResults.filter(r => r.pass).length,
          failCount: totalFails,
          warnCount: totalWarns,
        },
        budget: {
          emissiveFrameCount,
          emissiveVramMb: Number(emissiveVramMb.toFixed(4)),
          issues: budgetIssues,
        },
        assets: assetResults,
        loops: loopResults,
      }, null, 2));
    } else {
      const statusTag = totalFails > 0 ? '[FAIL]' : (totalWarns > 0 ? '[WARN]' : '[PASS]');
      console.log(
        `${statusTag} Linted ${assetResults.length} assets, ${loopResults.length} loops | ` +
        `FAIL=${totalFails} WARN=${totalWarns} | Emissive=${emissiveFrameCount} frames (${emissiveVramMb.toFixed(3)} MB)`
      );
      for (const r of assetResults) {
        if (r.issues.length === 0) {
          if (assetResults.length <= 20) {
            const sDirStr = r.metrics.lightScore === null ? 'n/a' : r.metrics.lightScore.toFixed(2);
            console.log(
              `  [PASS] ${r.id} (${r.profile}, ${r.width}x${r.height}) ` +
              `orphan=${r.metrics.orphanRatio.toFixed(3)} L=${r.metrics.extLRatio.toFixed(3)} ` +
              `S_dir=${sDirStr} botPad=${r.metrics.botPad} em=${r.metrics.emissivePx}`
            );
          }
          continue;
        }
        const tag = r.failCount > 0 ? '[FAIL]' : '[WARN]';
        console.log(`  ${tag} ${r.id} (${r.profile}, ${r.width}x${r.height}) - ${r.failCount} FAIL, ${r.warnCount} WARN`);
        const shown = r.issues.slice(0, opts.maxIssues);
        for (const iss of shown) {
          const coord = iss.x !== null && iss.y !== null ? `(${iss.x},${iss.y})` : '(global)';
          const hexPart = iss.hex ? ` ${iss.hex}` : '';
          console.log(`    ${iss.severity} ${iss.rule} ${coord}${hexPart} [${iss.metric}] -> ${iss.hint}`);
        }
        if (r.issues.length > shown.length) {
          console.log(`    ... +${r.issues.length - shown.length} more issues (use --max-issues to expand)`);
        }
      }
      for (const lr of loopResults) {
        if (lr.issues.length === 0) {
          if (loopResults.length <= 20) {
            console.log(
              `  [PASS] LOOP ${lr.groupId} (${lr.frameCount}f) baseDrift=${lr.metrics.baseDrift.toFixed(2)}px ` +
              `wrap=${lr.metrics.wrapStep.toFixed(2)}px jerk=${lr.metrics.maxJerk.toFixed(2)}px`
            );
          }
          continue;
        }
        const tag = lr.failCount > 0 ? '[FAIL]' : '[WARN]';
        console.log(`  ${tag} LOOP ${lr.groupId} (${lr.frameCount}f)`);
        for (const iss of lr.issues) {
          console.log(`    ${iss.severity} ${iss.rule} (${iss.x},${iss.y}) [${iss.metric}] -> ${iss.hint}`);
        }
      }
      for (const bi of budgetIssues) {
        console.log(`  [${bi.severity}] ${bi.rule} [${bi.metric}] -> ${bi.hint}`);
      }
    }

    return (opts.strict && totalFails > 0) ? 1 : 0;
  }

  return 0;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);
if (isMain) {
  runCli(process.argv.slice(2))
    .then(code => { process.exitCode = code; })
    .catch(err => {
      console.error('[FAIL]', err && err.stack ? err.stack : err);
      process.exitCode = 1;
    });
}
