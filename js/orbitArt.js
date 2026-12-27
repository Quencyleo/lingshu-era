// 近轨实景。铁镍岩、铜壳、灵晶与虚空结晶共用矿物标色，石皮采用不同剖面。
import { MAT, ramp, createSurface } from './pixelKernel.js';
import { art, box, face, stroke, gem, metal, noiseSource, ink, stone, ice, gold, bronze, jade, crystal } from './pixelCraft.js';

const slate = ramp('#59667b'), dusk = ramp('#394760'), blue = ramp('#357099');
const teal = ramp('#258a91'), chalk = ramp('#c8dccf'), violet = ramp('#ac65cf');
const oreTypes = {
  iron: [slate, chalk, 321], copper: [ramp('#946252'), ramp('#ec9151'), 417],
  spirit: [ramp('#306881'), crystal, 165], void: [ramp('#53446e'), violet, 591],
};
const cache = new Map();

function geode(kind) {
  const [p, ore, seed] = oreTypes[kind];
  const rand = noiseSource(seed);
  return art(120, 120, s => {
    // 不同块面共享径向接缝，亮面向左上，保留腹侧暗色冷反光。
    const outer = [], inside = [];
    const count = 16;
    for (let i = 0; i < count; i++) {
      const a = i * Math.PI * 2 / count;
      const r = i === 4 ? 54 : 43 + rand() * 11;
      const u = 25 + rand() * 12;
      outer.push([60 + Math.round(Math.cos(a) * r), 60 + Math.round(Math.sin(a) * r)]);
      inside.push([50 + Math.round(Math.cos(a) * u), 50 + Math.round(Math.sin(a) * u)]);
    }
    face(s, outer.flat(), p.dk);
    for (let i = 0; i < count; i++) {
      const b = (i + 1) % count;
      const a = (i + 0.5) * Math.PI * 2 / count;
      const key = -0.6 * Math.cos(a) - 0.7 * Math.sin(a);
      face(s, [...outer[i], ...outer[b], ...inside[b], ...inside[i]], key > 0.72 ? p.lt : key > 0 ? p.b : key > -0.62 ? p.md : p.dk);
      face(s, [...outer[b], ...inside[b], ...inside[i]], key > 0.8 ? p.hi : key > 0.14 ? p.lt : key > -0.25 ? p.b : p.md);
    }
    face(s, inside.flat(), p.b);
    face(s, [22, 46, 48, 27, 81, 38, 87, 57, 49, 85, 35, 66], p.md);
    face(s, [23, 42, 49, 25, 68, 35, 43, 40, 31, 56], p.lt);
    for (let k = 0; k < 20; k++) {
      const a = rand() * Math.PI * 2, r = 27 + rand() * 12;
      const x = 56 + Math.round(Math.cos(a) * r), y = 58 + Math.round(Math.sin(a) * r);
      const w = 2 + Math.floor(rand() * 5);
      const high = x + y < 96;
      s.disc(x, y, w, w - 1, high ? p.hi : p.b, 2);
      s.disc(x - 1, y - 1, w, w - 1, high ? p.b : p.md, 2);
      s.disc(x - 1, y - 2, w - 1, w - 2, high ? p.md : p.dk, 2);
    }
    stroke(s, [27, 79, 40, 61, 51, 64, 62, 46, 71, 48, 90, 29], p.dk, 10, 3);
    stroke(s, [27, 79, 40, 61, 51, 64, 62, 46, 71, 48, 90, 29], ore.b, 6, 3, MAT.CRYSTAL);
    for (const [x, y, w] of [[41, 68, 7], [72, 48, 11], [55, 56, 12], [82, 66, 4], [29, 54, 4]]) {
      const h = kind === 'iron' ? w : kind === 'copper' ? w * 1.35 : w * 2;
      face(s, [x - w, y - 2, x - 4, y - h, x + 3, y - h - 3, x + w, y - 4, x + w - 4, y + w, x - w, y + 5], ore.md, 4, MAT.CRYSTAL);
      face(s, [x - w, y - 2, x - 4, y - h, x + 3, y - h - 3, x + 2, y + 3, x - w, y + 5], ore.b, 4, MAT.CRYSTAL);
      face(s, [x - w, y - 2, x - 4, y - h, x + 3, y - h - 3, x - 1, y - 3], ore.lt, 4, MAT.CRYSTAL);
      s.line(x - w, y - 1, x - 4, y - h, ore.hi, 4, MAT.SPARKLE, 2);
    }
  });
}

function harbor() {
  // 八段封闭环与四座伸缩机库，内环的飞檐和金色多层塔冠承接地面建筑。
  return art(608, 608, s => {
    const arm = (a, pts, col, part) => {
      const u = Math.cos(a), v = Math.sin(a);
      const xy = [];
      for (let i = 0; i < pts.length; i += 2) {
        xy.push(Math.round(304 + pts[i] * u - pts[i + 1] * v), Math.round(304 + pts[i] * v + pts[i + 1] * u));
      }
      face(s, xy, col, part, metal);
    };
    for (let i = 0; i < 8; i++) {
      const a = Math.PI * i / 4, even = i % 2 === 0;
      for (const [w, col] of [[even ? 36 : 17, ink.dk], [even ? 31 : 13, blue.b], [even ? 26 : 8, dusk.b]]) {
        arm(a, [42, -w, 249, -w, 249, w, 42, w], col, 1);
      }
      if (even) {
        for (const r of [94, 124, 154, 184]) {
          arm(a, [r, -29, r + 13, -29, r + 20, 28, r + 7, 28], blue.md, 2);
          arm(a, [r, -29, r + 5, -29, r + 12, 28, r + 7, 28], slate.lt, 2);
        }
      }
      arm(a, [65, -4, 261, -4, 261, 4, 65, 4], ink.md, 3);
      for (let r = 100; r < 219; r += 17) arm(a, [r, -2, r + 8, -2, r + 8, 2, r, 2], ice.hi, 4);
    }
    for (let i = 0; i < 8; i++) {
      const a = Math.PI * (i + 0.5) / 4;
      for (const [r, inset, col] of [[258, 206, ink.dk], [254, 208, gold.md], [249, 211, slate.b], [245, 213, blue.md], [237, 218, dusk.dk]]) {
        const w = r * 0.415, m = inset * 0.415;
        arm(a, [r, -w, r, w, inset, m, inset, -m], col, 5);
      }
      for (let k = -9; k <= 9; k++) {
        const edge = k * 9;
        arm(a, [228, edge, 233, edge, 233, edge + 6, 228, edge + 6], k % 3 ? ice.lt : gold.hi, 6);
        arm(a, [218, edge, 221, edge, 221, edge + 6, 218, edge + 6], teal.b, 6);
      }
      for (const sign of [-1, 1]) {
        const v = sign * 45;
        arm(a, [210, v - 12, 252, v - 10, 252, v + 10, 210, v + 12], blue.b, 6);
        arm(a, [210, v - 7, 252, v - 5, 252, v + 5, 210, v + 7], gold.b, 6);
      }
    }
    for (let i = 0; i < 8; i++) {
      const a = Math.PI * i / 4;
      const x = 304 + Math.round(Math.cos(a) * 266);
      const y = 304 + Math.round(Math.sin(a) * 266);
      const p = i % 2 ? bronze : teal;
      for (const [r, c] of [[31, ink.dk], [28, stone.b], [24, blue.dk], [18, p.b], [14, p.md]]) {
        s.disc(x - Math.floor((31 - r) / 6), y - Math.floor((31 - r) / 5), r, r, c, 7, metal);
      }
      gem(s, x - 4, y - 6, 10, i % 2 ? gold : crystal, 8, false);
      if (i % 2) continue;
      for (const side of [-1, 1]) {
        const d = side * 40;
        arm(a, [206, d, 266, d, 266, d + 28 * side, 206, d + 28 * side], slate.lt, 8);
        for (let b = 209; b < 263; b += 9) {
          arm(a, [b, d + 2 * side, b + 7, d + 2 * side, b + 7, d + 26 * side, b, d + 26 * side], blue.b, 8);
          arm(a, [b, d + 3 * side, b + 5, d + 3 * side, b + 5, d + 11 * side, b, d + 11 * side], teal.b, 8);
        }
      }
    }
    for (const [x, y, r, c] of [[304, 306, 101, ink.dk], [304, 300, 98, slate.b], [304, 298, 94, bronze.b],
      [304, 298, 90, ink.md], [304, 295, 76, teal.b], [304, 293, 70, slate.md], [304, 289, 66, blue.b]]) {
      s.disc(x, y, r, r, c, 9, metal);
    }
    for (let i = 0; i < 48; i++) {
      const a = Math.PI * i / 24;
      arm(a, [79, -3, 86, -3, 86, 3, 79, 3], i % 3 ? crystal.lt : gold.lt, 10);
    }
    for (let j = 0; j < 3; j++) {
      const r = 63 - j * 12, y = 334 - j * 33;
      box(s, 314 - r, y - 7, r * 2 - 20, 25, bronze, 11, metal);
      for (let u = 318 - r; u < 295 + r; u += 9) box(s, u, y - 4, 6, 14, j === 2 ? ice : gold, 11);
      face(s, [300 - r, y - 10, 304, y - 42, 308 + r, y - 10, 304, y + 1], blue.dk, 12);
      for (let k = -r; k < r; k += 5) {
        s.line(304 + Math.round(k / 4), y - 37, 304 + k, y - 6 - Math.round(k * k / r / 10), k < 0 ? jade.b : teal.md, 12, metal, 4);
      }
      stroke(s, [299 - r, y - 19, 312 - r, y - 9, 304, y - 4, 296 + r, y - 9, 309 + r, y - 19], gold.lt, 3, 13, metal);
    }
    gem(s, 304, 228, 11, gold, 14, false);
  });
}

export function orbitSprite(id) {
  if (!cache.has(id)) cache.set(id, id === 'harbor' ? harbor() : geode(id));
  return cache.get(id);
}

export function registerOrbitArt(bank) {
  if (!bank.shipModules) return;
  for (const id of ['harbor', ...Object.keys(oreTypes)]) bank.shipModules['orbit_' + id] = orbitSprite(id);
}

// 像素天空与天体均在首次进入对应航区时绘制一次。星点由战斗层另行推进。
const skies = {
  asteroid_belt: { id: 37, tint: [86, 49, 42], sun: [240, 151, 84], x: 0.87, y: 0.24, r: 0.23, ring: true },
  derelict_graveyard: { id: 18, tint: [41, 54, 89], sun: [118, 177, 233], x: 0.14, y: 0.78, r: 0.38, eclipse: true },
  trade_starport: { id: 25, tint: [19, 60, 71], sun: [113, 220, 213], x: 0.29, y: 1.38, r: 0.95, sea: true },
  blockade_fleet: { id: 42, tint: [76, 30, 58], sun: [235, 120, 127], x: 0.87, y: 0.72, r: 0.31, burning: true },
};

function field(random) {
  const grid = Float32Array.from({ length: 256 * 256 }, random);
  return (x, y) => {
    const a = Math.floor(x), b = Math.floor(y), u = x - a, v = y - b;
    const i = (a & 255) + (b & 255) * 256;
    const t = u * u * (3 - 2 * u), k = v * v * (3 - 2 * v);
    return (grid[i] * (1 - t) + grid[(i + 1) & 65535] * t) * (1 - k) +
      (grid[(i + 256) & 65535] * (1 - t) + grid[(i + 257) & 65535] * t) * k;
  };
}
const clip = v => Math.max(0, Math.min(255, Math.round(v)));
const rgb = (a, b, c) => (clip(a) | (clip(b) << 8) | (clip(c) << 16) | 0xff000000) >>> 0;

function makeSky(def) {
  const rng = noiseSource(def.id * 503), noise = field(rng);
  const w = 512, h = 320, sky = createSurface(w, h), tint = def.tint;
  for (let y = 0; y < h; ++y) {
    for (let x = 0; x < w; ++x) {
      const n1 = noise(x / 82, y / 60);
      const n2 = noise(x / 19 + n1 * 6, y / 22 - n1);
      const n3 = noise(x / 6 + n2, y / 7);
      const center = h * 0.4 + (x - 222) * (def.eclipse ? 0.48 : -0.32) + 60 * n1;
      const near = Math.max(0, 1 - Math.abs(y - center) / 140);
      const fog = Math.round((n1 * 0.48 + n2 * 0.32 + n3 * 0.2) * near * near * 21) / 22;
      const dust = rng() * 1.8;
      sky.px(x, y, rgb(6 + tint[0] * fog + dust, 11 + tint[1] * fog + dust, 25 + tint[2] * fog + n1 * 7 + dust));
    }
  }
  for (let k = 0; k < 970; k++) {
    const x = Math.floor(rng() * w), y = Math.floor(rng() * h);
    const v = rng() * 89 + 33;
    sky.px(x, y, rgb(v, v * 1.15, v * 1.5));
    if (k % 71 === 0) {
      sky.line(x - 2, y, x + 2, y, '#355174');
      sky.line(x, y - 2, x, y + 2, '#475b85');
      sky.px(x, y, '#fff3d6');
    }
  }
  return sky.toCanvas();
}

function makePlanet(def) {
  const rng = noiseSource(def.id * 71), noise = field(rng);
  const r = def.sea ? 230 : 116, extent = def.ring ? 242 : r + 34;
  const dim = extent * 2, art = createSurface(dim, dim), sun = def.sun;
  if (def.ring) {
    for (let k = 0; k < 11000; k++) {
      const angle = rng() * Math.PI * 2, u = rng();
      if (u > 0.7 && u < 0.78) continue;
      const d = r * (1.25 + u * 0.74);
      const x = d * Math.cos(angle), y = d * Math.sin(angle) * 0.27;
      const lum = (0.24 + rng() * 0.58) * (u > 0.82 ? 0.6 : 1);
      art.px(Math.round(extent + x * 0.93 + y * 0.36), Math.round(extent - x * 0.36 + y * 0.93),
        rgb(sun[0] * lum, sun[1] * lum, sun[2] * lum));
    }
  }
  for (let py = -r - 24; py <= r + 24; py++) {
    for (let px = -r - 24; px <= r + 24; px++) {
      const x = px / r, y = py / r, rho = Math.sqrt(x * x + y * y);
      const z = Math.sqrt(Math.max(0, 1 - rho * rho));
      const dir = -x * 0.60 - y * 0.70 + z * (def.eclipse ? -1.15 : 0.13);
      const a = Math.max(0, Math.min(1, dir));
      if (rho > 1) {
        const lum = Math.exp(-0.23 * (rho - 1) * r) * (0.2 + a * 0.8);
        if (lum > 0.05) art.px(px + extent, py + extent, rgb(...sun) & 0xffffff | (clip(180 * lum) << 24));
        continue;
      }
      const u = x * 0.89 + y * 0.44 + 1, v = y * 0.89 - x * 0.44 + 1;
      const land = noise(u * 5, v * 6) * 0.6 + noise(u * 12 + z, v * 13) * 0.25 + noise(x * 38, y * 36) * 0.15;
      const haze = noise(u * 8, v * 19 + land * 3);
      const surf = def.ring ? 0.53 + 0.15 * Math.cos((y + 1 + x * 0.12 + z * 0.08 + haze * 0.016) * 36) + 0.26 * land : land;
      const rim = Math.pow(1 - z, 3);
      const lit = Math.floor((a * (0.6 + surf * 0.5) + rim * 0.45) * 11) / 11;
      const north = def.sea && land > 0.51;
      const cloud = Math.max(0, haze - 0.73) * (def.sea ? 2.1 : 0.64) * a;
      let cr = 10 + sun[0] * lit * (north ? 0.62 : 0.92) + cloud * 155;
      let cg = 16 + sun[1] * lit * (north ? 0.81 : 0.64) + cloud * 164;
      let cb = 39 + sun[2] * lit * (north ? 0.58 : 0.89) + cloud * 160;
      if (def.burning && Math.abs(land - 0.56) < 0.01) { cr += 132; cg += 48; cb += 8; }
      if (north && dir < 0.45 && land < 0.54 && rng() < 0.22) { cr += 160; cg += 113; cb += 10; }
      if (rho > 0.986 && dir > 0) { cr += 106; cg += 122; cb += 118; }
      art.px(px + extent, py + extent, rgb(cr, cg, cb));
    }
  }
  return art.toCanvas();
}

export function renderOrbitSky(ctx, width, height, sb) {
  const d = skies[sb.spaceZoneId];
  if (!d) return false;
  d.sky ??= makeSky(d);
  d.globe ??= makePlanet(d);
  const dx = sb.camera.x - 1700, dy = sb.camera.y - 1100;
  const k = Math.max((width + 100) / d.sky.width, (height + 100) / d.sky.height);
  const w = Math.ceil(k * d.sky.width), h = Math.ceil(k * d.sky.height);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(d.sky, Math.round((width - w) / 2 - dx * 0.023), Math.round((height - h) / 2 - dy * 0.023), w, h);
  const half = Math.round(height * d.r * (d.ring ? 242 / 116 : d.sea ? 264 / 230 : 150 / 116));
  ctx.globalAlpha = 0.72;
  ctx.drawImage(d.globe, Math.round(width * d.x - half - dx * 0.069), Math.round(height * d.y - half - dy * 0.069), half * 2, half * 2);
  ctx.restore();
  return true;
}
