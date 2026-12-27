// 山野原画，枝、叶和采集材料各有独立轮廓。变体由世界坐标决定，读档与倾倒时保持一致。
import { MAT, PALETTES, ramp } from './pixelKernel.js';
import { art, face, stroke, organic, glow, noiseSource, box, metal, bronze, jade, ice, ink, stone, gold, timber, lacquer } from './pixelCraft.js';

const fir = { hi: '#bad982', lt: '#82b360', b: '#468654', md: '#236153', dk: '#143f42' };
const bambooLeaf = { hi: '#daf18a', lt: '#aaca5c', b: '#68a94f', md: '#348261', dk: '#1d5350' };
const cedar = { hi: '#abd480', lt: '#76af79', b: '#438a74', md: '#1f635e', dk: '#193944' };
const blossom = { hi: '#fff3cd', lt: '#ffcdba', b: '#ec9291', md: '#c45b70', dk: '#823c62' };
const bark = { hi: '#dfb466', lt: '#b28351', b: '#86563d', md: '#5e3e36', dk: '#382938' };
const bluelime = { hi: '#e9ffba', lt: '#93edaf', b: '#47b7a3', md: '#2a788b', dk: '#264166' };
const snow = { hi: '#fffcdb', lt: '#dbf1ea', b: '#a5cfdb', md: '#5b929d', dk: '#275361' };

function leaf(s, x, y, dx, dy, width, color, part, mat = organic) {
  const l = Math.hypot(dx, dy) || 1;
  const ax = -dy * width / l, ay = dx * width / l;
  face(s, [x, y, x + dx * 0.43 + ax, y + dy * 0.43 + ay,
    x + dx, y + dy, x + dx * 0.57 - ax, y + dy * 0.57 - ay], color, part, mat);
  s.line(x, y, x + dx, y + dy, color, part, mat);
}

// 叠压的短针叶簇。每枝有独立的伸展方向、冷背光和一小段向阳梢。
function plume(s, x, y, rx, ry, p, rnd, part, brightness = 0) {
  const stops = [p.hi, p.lt, p.b, p.md, p.dk];
  const cap = n => stops[Math.max(0, Math.min(4, n))];
  s.disc(x, y, rx * 0.84, ry * 0.77, p.dk, part, organic);
  for (let row = 3; row >= 0; row--) {
    const w = rx * [0.61, 0.84, 1, 0.86][row];
    for (let i = w - 3; i >= 3 - w; i -= 2.7 + rnd() * 2.9) {
      const ex = x + i, ey = y + (row - 1.7) * ry * 0.44 + (i * i / (w * w) - 0.5) * 2 + rnd() * 2;
      const light = Math.floor(row + 0.71 + brightness + i / w * 0.92 + rnd() * 0.98);
      const d = i / w * 6;
      const radius = 3 + rnd() * 2.1;
      s.disc(ex, ey, radius, radius * 0.69, cap(light + 1), part, organic);
      s.disc(ex - 1, ey - 1, radius, radius * 0.63, cap(light), part, organic);
      for (let k = 0; k < 3; k++) {
        const tx = ex - 3 + k * 2;
        const top = ey - rnd() * 2;
        leaf(s, tx, top + 1, d + k - 1, row > 1 ? 2 + rnd() * 3 : -1 - rnd() * 2,
          1.4, cap(light + (k === 0 ? -1 : 0)), part);
      }
    }
  }
}

function bough(s, path, r, part = 1) {
  stroke(s, path, bark.dk, r + 2, part, organic);
  const shift = path.map(v => v - 1);
  stroke(s, shift, bark.b, r, part, organic);
  if (r > 2) stroke(s, shift.map(v => v - 1), bark.lt, 1, part, organic);
}

function foot(s, x, y, p, rnd) {
  for (const dir of [-1, 1]) {
    bough(s, [x, y - 14, x + dir * 8, y - 6, x + dir * 20, y - 3], 5);
    bough(s, [x - 4, y - 15, x + dir * 4, y - 5, x + dir * 8, y - 1], 4);
    for (let i = 0; i < 9; i++) {
      const bx = x + dir * (9 + rnd() * 12);
      leaf(s, bx, y - 2, dir * rnd() * 6, -3 - rnd() * 6, 1.5,
        [p.dk, p.md, p.b, p.md][i % 4], 3);
    }
  }
}

function pine(variant, frost = false) {
  const p = frost ? snow : (variant === 1 ? fir : cedar);
  const rnd = noiseSource(721 + variant);
  return art(112, 148, s => {
    const skew = [-5, 6, 1][variant];
    bough(s, [55, 137, 59, 109, 51, 91, 55 + skew, 72, 54, 51, 57 + skew, 16], 8);
    bough(s, [53, 137, 58, 109, 53, 94], 12);
    stroke(s, [49, 138, 54, 109, 49, 95, 51 + skew, 76], bark.lt, 2, 1, organic);
    stroke(s, [56, 124, 59, 106, 55, 98], bark.md, 3, 1, organic);
    foot(s, 55, 142, p, rnd);
    for (let i = 0; i < 8; i++) {
      const y = 105 - i * 9.65;
      const dx = ((i + variant) % 2 === 0 ? 1 : -1);
      const reach = (32 - i * 2.45) * dx;
      const x = 55 + skew * i / 9;
      bough(s, [x, y, x + reach * 0.4, y - 9, x + reach * 0.94, y - 12, x + reach, y - 18], 4);
      const rx = (20 - i * 0.82);
      plume(s, x + reach, y - 18, rx, 10, p, rnd, i + 5, 0.3 - i * 0.16 + dx * 0.14);
      plume(s, x + reach * 0.63, y - 25, rx * 0.97, 9, p, rnd, i + 5, -i * 0.12);
      if (i % 2 === 0) plume(s, x + reach * 0.14, y - 14, rx, 9, p, rnd, i + 5, 0.65 - i * 0.1);
    }
    plume(s, 55 + skew, 15, 15, 9, p, rnd, 14, -1.1);
  });
}

function broadleaf(p, variant, luminous = false) {
  const rnd = noiseSource(1527 + variant * 765);
  return art(132, 152, s => {
    const x = 66, y = 146;
    const lean = variant === 0 ? 4 : -5;
    bough(s, [x, y - 7, x - 4, 117, x + lean, 98, 58, 78, 64, 45], 13);
    bough(s, [x - 1, 121, x - 3, 111, x + lean, 95, 85, 87, 98, 61], 8);
    bough(s, [x + lean, 105, 37, 90, 27, 64], 7);
    bough(s, [x - 3, 124, 51, 101, 48, 78], 5);
    stroke(s, [63, 141, 57, 118, 59, 109, 63, 103, 59, 94], bark.lt, 2, 1, organic);
    stroke(s, [66, 117, 67, 110, 74, 102], bark.md, 3, 1, organic);
    foot(s, x, y, p, rnd);
    const clouds = [[96, 82, 21, 11], [79, 68, 26, 20], [29, 78, 21, 13], [101, 57, 24, 17],
      [56, 51, 39, 33], [32, 53, 26, 22], [65, 27, 26, 18], [89, 39, 26, 17],
      [61, 80, 27, 17], [32, 64, 18, 15], [69, 56, 28, 19], [50, 33, 27, 19]];
    let part = 2;
    for (const [cx, cy, w, h] of clouds) {
      const ox = cx + Math.floor(rnd() * 4) - 2;
      const oy = cy + Math.floor(rnd() * 6) - 3;
      plume(s, ox, oy, w, h, p, rnd, ++part, (cy - 56) / 46 + (cx - 74) / 66);
      if (luminous || p === blossom) for (let i = 0; i < 6; i++) {
        const fx = Math.round(ox + (rnd() - 0.5) * w * 1.38);
        const fy = Math.round(oy + (rnd() - 0.28) * h);
        flower(s, fx, fy, p, part, luminous);
      }
    }
  });
}

function flower(s, x, y, p, part, lit = false) {
  s.disc(x, y, 3, 2, p.md, part, organic);
  s.rect(x - 2, y - 1, 5, 2, p.lt, part, organic);
  s.rect(x - 1, y - 2, 2, 5, p.hi, part, organic);
  s.px(x, y, lit ? ice.hi : gold.lt, part, MAT.SPARKLE);
}

function bamboo(variant) {
  const rnd = noiseSource(8306 + variant * 319);
  const p = [bambooLeaf, fir, cedar][variant];
  return art(112, 146, s => {
    const stems = [[43, 15, -9, 4], [71, 42, 13, 4], [33, 45, -11, 5], [63, 24, 6, 6], [54, 9, 2, 6]];
    let part = 1;
    for (const [base, peak, tilt, thick] of stems) {
      const height = peak + Math.floor(rnd() * 6);
      const lean = tilt + (variant - 1) * 5;
      const X = y => Math.round(base + lean * (139 - y) / (139 - height));
      part++;
      for (let y = height; y <= 138; y++) {
        const x = X(y), t = (y - height) / (139 - height);
        const w = Math.round(thick * (0.7 + 0.4 * t));
        const stops = [p.hi, p.lt, p.b, p.md, p.dk];
        const d = Math.min(2, Math.floor(t * 1.85 + (part < 4 ? 0.7 : 0)));
        s.rect(x - 2, y, w, 1, stops[d + 2], part, organic);
        s.rect(x - 2, y, w - 2, 1, stops[d + 1], part, organic);
        s.px(x - 2, y, stops[d], part, organic);
        s.px(x + w - 3, y, p.dk, part, organic);
        if ((138 - y + part * 7) % 19 === 0) {
          s.rect(x - 3, y, w + 2, 2, p.dk, part, organic);
          s.rect(x - 3, y, w, 1, stops[d], part, organic);
          y++;
        }
      }
      for (let k = 0; k < 5; k++) {
        const sign = (k + part + variant) % 2 ? -1 : 1;
        const by = height + 9 + k * 16;
        const bx = X(by), reach = Math.min(sign < 0 ? bx - 5 : 107 - bx, 16 + rnd() * 22);
        const tx = bx + sign * reach * 0.68, ty = by - 8 - rnd() * 6;
        stroke(s, [bx, by, (bx + tx) / 2, ty + 3, tx, ty], p.md, 2, part, organic);
        const light = (by < 55 && part > 3 ? 0 : by > 89 ? 2 : 1) + (sign > 0 ? 1 : 0);
        const tones = [p.hi, p.lt, p.b, p.md, p.dk];
        for (let n = 0; n <= 9; n++) {
          const u = n / 10, up = n % 3 === 0;
          const sx = bx + sign * reach * (0.23 + 0.043 * n);
          const sy = by + (ty - by) * (0.43 + u * 0.57);
          const dx = sign * Math.min(12 + rnd() * 6, reach * 0.33) * (0.42 + rnd() * 0.75);
          const dy = up ? -Math.min(8, sy - 4) : 3 + rnd() * (n % 2 ? 12 : 6);
          const v = Math.min(4, light + (up ? 0 : n % 2 ? 2 : 1));
          leaf(s, sx, sy, dx, dy, 1.4 + rnd() * 1.2, tones[v], part + 8);
        }
      }
    }
    for (const dir of [-1, 1]) {
      for (let i = 0; i < 14; i++) {
        const bx = 55 + dir * (rnd() * 21);
        leaf(s, bx, 139, dir * rnd() * 11, -5 - rnd() * 11, 1.6, [p.md, p.b, p.dk][i % 3], 16);
      }
    }
  });
}

function herbs() {
  return art(64, 64, s => {
    const p = bluelime;
    s.disc(33, 55, 16, 4, cedar.dk, 1, organic);
    for (const [x, y, w] of [[12, 24, 4], [24, 20, 5], [43, 19, 5], [55, 31, 5], [55, 44, 5], [8, 38, 6]]) {
      leaf(s, 31, 55, x - 31, y - 55, w, x < 32 ? p.b : p.md, 2);
      s.line(x, y, 31, 52, p.lt, 2, organic);
    }
    for (const [x, y] of [[19, 21], [33, 11], [45, 22]]) {
      s.line(32, 50, x, y, p.md, 3, organic, 3);
      s.line(31, 48, x - 1, y, p.lt, 3, organic);
      s.disc(x, y + 1, 6, 6, '#bd6235', 4, organic);
      for (const [dx, dy] of [[-4, 0], [3, -1], [0, 3], [-1, -4]]) {
        s.disc(x + dx, y + dy, 3, 3, dx + dy > 0 ? gold.b : gold.lt, 4, organic);
      }
      s.disc(x - 1, y, 3, 2, gold.hi, 4, MAT.SPARKLE);
    }
    for (const [x, y] of [[18, 41], [31, 32], [42, 39], [49, 50], [12, 47]]) {
      leaf(s, 32, 57, x - 32, y - 57, 5, p.b, 5);
      s.line(32, 55, x, y, p.lt, 5, organic, 2);
    }
  });
}

function berries() {
  return art(64, 64, s => {
    const rnd = noiseSource(2026);
    s.disc(32, 55, 18, 4, fir.dk, 1, organic);
    for (const [x, y] of [[34, 26], [48, 34], [18, 38], [34, 44]]) {
      plume(s, x, y, 14, 12, fir, rnd, 2, (y - 36) / 10);
    }
    for (const [x, y] of [[30, 20], [42, 29], [20, 33], [29, 44], [46, 45]]) {
      for (const [dx, dy] of [[1, 4], [5, 0], [-2, -1]]) {
        s.disc(x + dx, y + dy, 3.4, 3.5, lacquer.md, 3, organic);
        s.disc(x + dx - 1, y + dy - 1, 2.8, 2.7, '#ed5643', 3, organic);
        s.rect(x + dx - 2, y + dy - 2, 2, 1, '#ffedbe', 3, MAT.SPARKLE);
      }
      leaf(s, x, y - 3, -9, -5, 2, fir.lt, 4);
    }
  });
}

const agaric = { hi: '#ffefa8', lt: '#ffbe67', b: '#d96536', md: '#a2343d', dk: '#682744' };
function mushrooms(p, tall) {
  const w = tall ? 96 : 64, h = tall ? 116 : 64;
  return art(w, h, s => {
    s.disc(w / 2, h - 8, w * 0.30, 3, cedar.dk, 1, organic);
    const fungi = tall ? [[46, 6, 39, 103], [72, 51, 19, 55], [24, 74, 15, 32]] :
      [[37, 15, 18, 39], [17, 31, 11, 27], [48, 40, 10, 18]];
    for (const [x, y, r, ht] of fungi) {
      const base = y + ht, neck = y + r * 0.7, half = Math.round(r * 0.35);
      face(s, [x - half - 4, base, x - half + 1, base - 8, x - half + 2, neck, x + half, neck,
        x + half, base - 6, x + half + 4, base], '#765068', 1, organic);
      face(s, [x - half - 2, base - 2, x - half + 1, neck + 3, x + half * 0.5, neck + 3, x + 2, base - 4], '#c38a76', 1, organic);
      s.line(x - half + 2, neck + 3, x - half, base - 4, '#f6d799', 1, organic, 2);
      if (tall && r > 30) {
        for (let i = 0; i < 5; i++) {
          s.curve(x - 10 + i * 5, base - 8, x - 4 + i * 4, base - 16, x - 8 + i * 4, neck + 13,
            i % 2 ? '#b3766e' : '#d79f81', 1, organic);
        }
        s.disc(x, neck + r * 0.45, half + 3, 5, p.dk, 1, organic);
        s.disc(x - 1, neck + r * 0.43, half + 3, 4, p.b, 1, organic);
      }
      s.disc(x, neck, r, r * 0.34, p.dk, 2, organic);
      for (let i = -r + 5; i < r; i += 4) {
        s.line(x + i, neck, x + i * 0.5, neck + r * 0.28, p.lt, 2, organic);
      }
      for (let i = 0; i < r * 0.72; i++) {
        const a = i / (r * 0.78);
        const rx = Math.round(r * Math.sqrt(1 - (a - 1) ** 2));
        s.rect(x - rx, y + i, rx * 2 + 1, 1, p.md, 3, organic);
        s.rect(x - rx, y + i, Math.round(rx * (1.77 - a * 0.43)), 1, p.b, 3, organic);
        if (i < r * 0.54) s.rect(x - rx, y + i, Math.round(rx * (1.4 - a * 1.49)), 1, p.lt, 3, organic);
      }
      for (const [a, b] of [[-0.52, 0.36], [-0.16, 0.19], [-0.22, 0.5], [0.4, 0.33]]) {
        s.disc(x + r * a, y + r * b, Math.max(1, r * 0.10), Math.max(1, r * 0.07), p.hi, 3, tall ? glow : MAT.SPARKLE);
      }
    }
    for (let i = 0; i < 12; i++) leaf(s, w / 2 - 15 + i * 3, h - 6, i - 6, -4 - i % 3 * 2, 1.5, i % 2 ? cedar.md : cedar.dk, 4);
  });
}

function spring() {
  return art(80, 64, s => {
    const p = PALETTES.water;
    const rock = (x, y, r) => {
      const a = [x - r, y, x - r + 3, y - r + 2, x + 3, y - r, x + r, y - 4, x + r, y + 4, x, y + 7, x - r + 3, y + 4];
      face(s, a, stone.dk, 1);
      face(s, [x - r, y, x - r + 3, y - r + 2, x + 3, y - r, x + 1, y + 2, x - r + 2, y + 4], stone.b, 1);
      face(s, [x - r, y, x - r + 3, y - r + 2, x + 3, y - r, x + 1, y - 6], stone.lt, 1);
      s.line(x - r + 2, y - r + 2, x + 2, y - r, stone.hi, 1);
    };
    rock(21, 30, 14); rock(43, 24, 18); rock(63, 33, 12);
    s.disc(40, 40, 33, 13, p.md, 3);
    s.disc(40, 39, 31, 11, p.b, 3);
    s.disc(36, 37, 26, 8, jade.b, 3);
    s.rect(17, 36, 14, 2, p.lt, 3);
    s.rect(27, 39, 8, 1, p.hi, 3);
    s.rect(43, 33, 13, 1, p.lt, 3);
    rock(11, 44, 8); rock(22, 50, 8); rock(34, 53, 7);
    rock(47, 52, 7); rock(61, 49, 9); rock(70, 42, 6);
  });
}

export function registerLandscapeArt(bank) {
  const a = bank.props;
  a.pine = pine(0);
  a.pine_west = pine(1);
  a.pine_east = pine(2);
  a.frost_pine = pine(0, true);
  a.bamboo = bamboo(0);
  a.bamboo_west = bamboo(1);
  a.bamboo_east = bamboo(2);
  a.tree = a.oak = broadleaf(fir, 0);
  a.spirit_tree = broadleaf(bluelime, 1, true);
  a.blossom_tree = broadleaf(blossom, 2);
  a.berry = a.berry_bush = berries();
  a.herb = a.wild_herb = herbs();
  a.mushroom = a.wild_shroom = mushrooms(agaric, false);
  a.rain_shroom = mushrooms(ramp('#9286cf'), false);
  a.spirit_shroom = mushrooms(bluelime, false);
  a.fungus_tree = mushrooms(bluelime, true);
  a.hot_spring_rock = spring();
  for (const kind of Object.keys(relicFinishes)) {
    a['shelf_' + kind] = shelf(kind);
    a['ruin_' + (kind === 'empty' ? 'looted' : kind)] = ruin(kind);
  }
}

export function treeSprite(props, type, tx, ty) {
  if (type !== 'bamboo' && type !== 'pine') return props?.[type];
  const index = ((Math.imul(tx, 1274126177) ^ Math.imul(ty, 18719)) >>> 5) % 3;
  return (index && props?.[type + (index === 1 ? '_east' : '_west')]) || props?.[type];
}

const relicFinishes = { mart: fir, pharm: lacquer, hardware: bronze, lab: jade, empty: stone };

function sundries(s, x, y, p, kind) {
  if (kind === 'hardware') {
    box(s, x, y - 8, 13, 8, bronze, 3, metal);
    s.rect(x + 2, y - 5, 9, 2, ink.md, 3);
    stroke(s, [x + 3, y - 9, x + 4, y - 11, x + 9, y - 11, x + 10, y - 9], stone.lt, 2, 3);
  } else if (kind === 'lab') {
    box(s, x + 1, y - 13, 12, 13, ink, 4, metal);
    s.rect(x + 3, y - 10, 8, 5, jade.md, 4);
    s.rect(x + 4, y - 9, 3, 3, jade.lt, 4, MAT.SPARKLE);
    s.rect(x + 3, y - 4, 8, 1, stone.b, 4);
  } else {
    for (let k = 0; k < 2; k++) {
      const ox = x + k * 7, ht = 8 + k * 2;
      box(s, ox, y - ht, 6, ht, k ? p : stone, 5);
      s.rect(ox + 1, y - ht - 2, 4, 2, p.lt, 5);
      s.rect(ox + 1, y - ht + 3, 4, 3, k ? stone.hi : p.b, 5);
    }
  }
}

function shelf(kind) {
  const p = relicFinishes[kind];
  return art(64, 64, s => {
    box(s, 7, 10, 50, 48, ink, 1, metal);
    s.rect(8, 12, 47, 43, ink.md, 1);
    for (let n = 0; n < 3; n++) {
      const y = 21 + n * 16;
      s.rect(9, y - 2, 46, 3, stone.b, 2, metal);
      if (kind !== 'empty') {
        for (let i = 0; i < 3; i++) if ((i + n * 3 + kind.length) % 5) {
          sundries(s, 11 + i * 15, y, p, kind);
        }
      }
      box(s, 7, y, 50, 4, n === 0 ? p : stone, 6, metal);
    }
    box(s, 6, 7, 5, 51, stone, 7, metal);
    box(s, 53, 7, 5, 51, ink, 7, metal);
    box(s, 5, 5, 54, 5, p, 8, metal);
    s.rect(6, 4, 51, 2, stone.hi, 8, metal);
    if (kind === 'empty') {
      stroke(s, [14, 13, 26, 28, 23, 35, 34, 50], ink.b, 2);
      s.rect(12, 11, 18, 2, stone.b, 8);
      s.rect(15, 49, 8, 4, timber.md, 8);
    }
  });
}

function ruin(kind) {
  const p = relicFinishes[kind], bare = kind === 'empty';
  return art(80, 80, s => {
    // 残墙、斜雨棚和斑驳砖脚。阴影由向内凹的窗口与残垣投下。
    box(s, 6, 67, 68, 8, ink, 1);
    box(s, 10, 31, 60, 37, stone, 2);
    box(s, 15, 39, 49, 27, ink, 3);
    s.rect(16, 40, 46, 24, ink.md, 3);
    for (let i = 0; i < 6; i++) {
      s.rect(10, 39 + 4 * i, 5, 1, stone.md, 3);
      s.rect(64, 39 + 4 * i, 6, 1, stone.md, 3);
    }
    if (!bare) {
      sundries(s, 21, 62, p, kind); sundries(s, 37, 62, p, kind);
      box(s, 15, 63, 46, 6, timber, 4);
      box(s, 49, 38, 13, 27, ink, 5, metal);
      s.rect(51, 40, 9, 13, p.md, 5);
      s.rect(52, 41, 2, 8, p.lt, 5);
      s.rect(50, 55, 3, 2, gold.lt, 5);
    }
    for (const [x, y, w] of [[11, 11, 19], [29, 16, 9], [45, 18, 21]]) box(s, x, y, w, 16, stone, 2);
    box(s, 13, 14, 52, 13, p, 6, metal);
    face(s, [6, 37, 13, 23, 65, 23, 72, 37], p.b, 7);
    for (let i = 0; i < 8; i++) {
      const x = 8 + 8 * i, ux = 13 + i * 6.5;
      face(s, [x, 36, ux, 23, ux + 5, 23, x + 6, 36], !bare && (i % 2) ? '#d2bf87' : p.lt, 7);
    }
    s.rect(7, 35, 65, 4, p.md, 7);
    s.rect(7, 35, 61, 1, p.hi, 7);
    if (!bare) {
      s.disc(25, 17, 11, 10, ink.md, 8);
      s.disc(24, 15, 10, 9, p.b, 8);
      if (kind === 'pharm') {
        s.rect(17, 13, 14, 5, '#feeacb', 8);
        s.rect(22, 9, 4, 13, '#feeacb', 8);
      } else if (kind === 'mart') {
        s.rect(18, 14, 12, 7, gold.lt, 8);
        s.rect(21, 10, 6, 4, gold.lt, 8);
        s.rect(22, 11, 4, 4, fir.b, 8);
      } else if (kind === 'lab') {
        s.disc(24, 16, 5, 5, jade.md, 8);
        s.rect(22, 9, 4, 8, ice.hi, 8);
        s.rect(21, 15, 6, 4, jade.lt, 8, glow);
      } else {
        s.line(19, 20, 27, 12, '#fff3cb', 8, metal, 4);
        s.disc(27, 12, 4, 4, '#fff3cb', 8);
        s.rect(27, 8, 4, 5, p.b, 8);
      }
      s.rect(39, 18, 15, 2, p.hi, 8);
      s.rect(56, 18, 4, 2, p.hi, 8, MAT.SPARKLE);
    } else {
      stroke(s, [36, 16, 26, 26, 30, 32, 22, 40], ink.b, 4, 6);
      stroke(s, [22, 45, 55, 63], timber.b, 6, 8);
      stroke(s, [22, 43, 55, 61], timber.lt, 1, 8);
      stroke(s, [54, 41, 19, 63], timber.md, 6, 8);
      stroke(s, [54, 39, 19, 61], timber.b, 1, 8);
    }
    box(s, 49, 66, 14, 6, stone, 9);
    box(s, 59, 63, 11, 7, ink, 9);
    const rnd = noiseSource(kind.length * 2);
    for (let i = 0; i < 10; i++) {
      const x = 52 + i * 2;
      const y = 15 + Math.floor(rnd() * 10);
      s.line(x, y, x - 3, y + 8, fir.md, 10, organic, 3);
      s.disc(x - 2, y, 4, 2, fir.b, 10, organic);
      s.disc(x - 3, y - 1, 3, 1, fir.lt, 10, organic);
    }
  });
}
