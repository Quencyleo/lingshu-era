// 共用像素造型。所有坐标均为原画像素，最终轮廓与材质交由内核处理。
import { makeHdSprite, MAT, PALETTES } from './pixelKernel.js';

export const { bronze, timber, ink, stone, jade, lacquer, gold, water, ice, ember, crystal } = PALETTES;
export const organic = MAT.ORGANIC;
export const metal = MAT.METAL;
export const glow = MAT.SPARKLE | MAT.EMISSIVE;

export function noiseSource(seed) {
  let n = seed >>> 0;
  return () => {
    n = (Math.imul(n, 1664525) + 1013904223) >>> 0;
    return n / 4294967296;
  };
}

export function art(w, h, paint, profile = 'prop') {
  return makeHdSprite(w, h, w / 2, h / 2, paint, { profile, clusterEdges: true });
}

// 在整数格点中心采样，以左闭右开边界避免相邻斜面间的亮缝。
export function face(s, pts, color, part = 1, mat = 0) {
  let lo = s.h, hi = -1;
  for (let k = 1; k < pts.length; k += 2) {
    lo = Math.min(lo, pts[k]);
    hi = Math.max(hi, pts[k]);
  }
  const cuts = [];
  for (let y = Math.max(0, Math.ceil(lo)); y <= hi && y < s.h; y++) {
    cuts.length = 0;
    for (let a = pts.length - 2, b = 0; b < pts.length; a = b, b += 2) {
      const ya = pts[a + 1], yb = pts[b + 1];
      if ((ya > y) === (yb > y)) continue;
      cuts.push(pts[a] + (pts[b] - pts[a]) * (y - ya) / (yb - ya));
    }
    cuts.sort((a, b) => a - b);
    for (let k = 1; k < cuts.length; k += 2) {
      const x = Math.ceil(cuts[k - 1]);
      s.rect(x, y, Math.floor(cuts[k]) - x + 1, 1, color, part, mat);
    }
  }
}

export function stroke(s, pts, color, width = 1, part = 1, mat = 0) {
  for (let i = 2; i < pts.length; i += 2) {
    s.line(pts[i - 2], pts[i - 1], pts[i], pts[i + 1], color, part, mat, width);
  }
}

export function box(s, x, y, w, h, p = stone, part = 1, mat = 0, bevel = 2) {
  s.rect(x, y, w, h, p.dk, part, mat);
  s.rect(x, y, w - 1, h - 1, p.md, part, mat);
  s.rect(x, y, w - bevel, h - bevel, p.b, part, mat);
  s.rect(x, y, w - bevel, 1, p.lt, part, mat);
  s.rect(x, y, 1, h - bevel, p.lt, part, mat);
  s.rect(x, y, Math.max(1, Math.floor(w / 3)), 1, p.hi, part, mat);
}

export function rivet(s, x, y, p = bronze, part = 1) {
  s.rect(x - 1, y - 1, 3, 3, p.dk, part, metal);
  s.rect(x - 1, y - 1, 2, 2, p.b, part, metal);
  s.px(x - 1, y - 1, p.hi, part, metal);
}

export function gem(s, x, y, r, p = jade, part = 1, shine = true) {
  face(s, [x - r, y, x, y - r - 1, x + r, y, x, y + r + 1], p.md, part, MAT.CRYSTAL);
  face(s, [x - r, y, x, y - r - 1, x + r, y], p.lt, part, MAT.CRYSTAL);
  face(s, [x - r, y, x, y - 1, x, y + r], p.b, part, MAT.CRYSTAL);
  s.line(x - 1, y, x, y - 2, p.hi, part, shine ? glow : MAT.SPARKLE);
}
