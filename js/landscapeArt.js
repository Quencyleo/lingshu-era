// 山野原画，枝、叶和采集材料各有独立轮廓。变体由世界坐标决定，读档与倾倒时保持一致。
import { BUILDINGS, TILE_SIZE, getBuildingFootprint } from './config.js';
import { registerForestArt } from './forestArt.js';
import { MAT, PALETTES, ramp } from './pixelKernel.js';
import { art, face, stroke, organic, glow, noiseSource, box, metal, bronze, jade, ice, ink, stone, gold, timber, lacquer } from './pixelCraft.js';

const fir = { hi: '#bad982', lt: '#82b360', b: '#468654', md: '#236153', dk: '#143f42' };
const bambooLeaf = { hi: '#daf18a', lt: '#aaca5c', b: '#68a94f', md: '#348261', dk: '#1d5350' };
const cedar = { hi: '#abd480', lt: '#76af79', b: '#438a74', md: '#1f635e', dk: '#193944' };
const bluelime = { hi: '#e9ffba', lt: '#93edaf', b: '#47b7a3', md: '#2a788b', dk: '#264166' };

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
  registerForestArt(bank);
  a.bamboo = bamboo(0);
  a.bamboo_west = bamboo(1);
  a.bamboo_east = bamboo(2);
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

export function treeSprite(props, type, tx, ty, season = 0, old = false) {
  const fall=season===2, winter=season===3;
  let name='';
  if (type==='pine') name=old?(winter?'woodland_ice':'woodland_elder'):winter?'frost_pine':'';
  if (type==='frost_pine' && old) name='woodland_ice';
  if (type==='oak') name=old?(fall?'woodland_grand_autumn':'woodland_grand'):fall?'woodland_oak':'';
  if (type==='tree') name=old?(fall?'woodland_grand_autumn':'woodland_grand'):fall?'woodland_maple':'';
  if (name && props?.[name]) return props[name];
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

// 澄光是原地表的一种画法。只读当前帧的角色、日照和已经加载的格子，
// 不生成地图，不参与模拟随机序列，不向存档或同步包添加字段。
const bounded = n => Math.min(1, Math.max(0, n));
const fieldLooks = new WeakMap();
const LOOK_KEY = 'lingshu_field_light_v1';

function viewSwitch(doc) {
  let view = fieldLooks.get(doc);
  if (view) return view;
  const host = doc.defaultView;
  const requested = new URLSearchParams(host.location.search).get('view');
  let saved;
  try { saved = host.localStorage?.getItem(LOOK_KEY); } catch { /* 禁用本地存储时仍可切换本次画面。 */ }
  view = { enabled: requested === 'light' || (requested !== 'original' && saved === 'light') };
  fieldLooks.set(doc, view);
  const btn = doc.createElement('button');
  btn.id = 'switchFieldLight';
  btn.type = 'button';
  btn.className = 'clock-icon-btn';
  btn.setAttribute('aria-keyshortcuts', 'F7');
  const sync = () => {
    btn.textContent = view.enabled ? '澄光 F7' : '原画 F7';
    btn.title = view.enabled ? '澄光 · 切回原画 [F7]' : '原画 · 开启澄光 [F7]';
    btn.setAttribute('aria-label', btn.title);
    btn.setAttribute('aria-pressed', String(view.enabled));
    btn.classList.toggle('active', view.enabled);
    if (!btn.isConnected) doc.querySelector('#clockPlaque .clock-util-group')?.prepend(btn);
  };
  const toggle = () => {
    view.enabled = !view.enabled;
    try { host.localStorage?.setItem(LOOK_KEY, view.enabled ? 'light' : 'original'); } catch { /* 仅本机偏好 */ }
    sync();
  };
  btn.addEventListener('click', e => { toggle(); if (e.detail) btn.blur(); });
  host.addEventListener('keydown', e => {
    if (e.code !== 'F7' || e.defaultPrevented || e.ctrlKey || e.shiftKey || e.metaKey || e.altKey ||
        e.target?.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target?.tagName)) return;
    if (!host.game?.running) return;
    e.preventDefault();
    if (!e.repeat) toggle();
  });
  sync();
  return view;
}

// Sprite alpha is kept intact. Only the light, shadow and rim masks are cached.
// No readback from the game framebuffer and no change to the sprite bank.
function tintMask(doc, source, mode) {
  const c = doc.createElement('canvas');
  const w = c.width = source.width, h = c.height = source.height;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(source, 0, 0);
  ctx.globalCompositeOperation = 'source-in';
  if (mode === 'shadow') ctx.fillStyle = '#071d27';
  else {
    const light = ctx.createLinearGradient(w * .24, 0, w * .68, h * .86);
    light.addColorStop(0, mode === 'moon' ? '#85edff' : '#fff5a6');
    light.addColorStop(.33, mode === 'moon' ? '#508fce80' : '#ffc4705e');
    light.addColorStop(.62, '#20577109');
    light.addColorStop(1, '#14304294');
    ctx.fillStyle = light;
  }
  ctx.fillRect(0, 0, w, h);
  if (mode === 'rim') {
    ctx.globalCompositeOperation = 'destination-out';
    ctx.drawImage(source, 2, 2);
  }
  return c;
}

function makeGleam() {
  return art(32, 32, s => {
    face(s, [15,2,18,12,29,15,18,18,15,29,12,18,2,15,12,12], '#efbd62', 1, MAT.NO_OUTLINE);
    face(s, [15,8,18,14,22,15,17,17,15,24,13,17,7,15,13,13], '#fffac1', 2, MAT.NO_OUTLINE);
  });
}

// 同一座建筑从营造栏到落地共用帧选择。图纸方向和炉档来自图纸自身，
// 材质画布由图集持有，缩略图仅按实际画布缓存，切换画风或重载图集无需清表。
export function buildingPreview(sprites, id, light, state, w, h) {
  if (!sprites) return null;
  const bank = sprites.buildings || {};
  if (id === 'belt') return bank['belt_' + (state?.dir ?? 1) + '_0'] || bank.belt_1_0 || bank.belt;
  const hot = id === 'resonance_furnace' && (state?.furnaceMode === 'overclock' || state?.mode === 'overclock' || state?.overclocked);
  const key = hot ? 'resonance_furnace_overclock' : id;
  if (light?.active && !state?.hostile && !state?.townOwned) {
    if (!w || !h) {
      const fp = getBuildingFootprint(id);
      w = (state?.bWidth || fp.w) * TILE_SIZE;
      h = (state?.bHeight || fp.h) * TILE_SIZE;
    }
    const variant = light.fixture(bank, key, w, h);
    if (variant) return variant;
  }
  return (state?.dormant && bank[key + '_dormant']) || bank[key + '_idle'] || bank[key + '_0'] ||
    bank[key] || sprites.getBuildingSprite?.(id, 0, BUILDINGS[id]?.cat === 'wonder') || bank[id];
}

const buildingImages = new WeakMap();
export function buildingThumbnail(game, id, state) {
  if (!BUILDINGS[id]) return '';
  const light = game?.renderer?._fieldLight;
  const spr = buildingPreview(game?.sprites, id, light, state || (id === 'belt' ? {dir: game?.buildDir} : null));
  if (!spr?.toDataURL) return '';
  let image = buildingImages.get(spr);
  if (!image) {
    try { image = spr.toDataURL('image/png'); } catch { return ''; }
    if (image) buildingImages.set(spr, image);
  }
  return image || '';
}

export class FieldLight {
  constructor(doc) {
    this.doc = doc;
    this.view = viewSwitch(doc);
    this.masks = new WeakMap();
    this.active = false;
  }

  begin(g, cam, time, solar, lowFx, reducedFlash) {
    this.active = Boolean(this.view.enabled && g.running && g.player && g.activeLayer === 'surface');
    this.field = null;
    if (!this.active) return;
    this.lite = lowFx;
    this.cam = cam;
    this.time = reducedFlash || lowFx ? 0 : time;
    const hour = g.timeOfDay ?? 12;
    this.sun = bounded(Math.min(hour - 5, 19.6 - hour) / 1.7);
    this.gold = this.sun * bounded((Math.abs(hour - 12) - .35) / 4);
    this.cloud = g.weather?.rain || g.weather?.snow || g.bloodMoon ? .28 : 1;
    this.slope = this.sun < .35 ? .35 : solar.dx * .103;
    this.drop = this.sun < .35 ? .29 : .24 + this.gold * .33;
    this.gleam ??= makeGleam();
  }

  // Share the exact same footprint test for the build ghost, construction and finished device.
  fixture(bank, id, w, h, phase = 0) {
    if (!this.active) return null;
    const key = 'light_' + id + '_';
    const spr = bank[key + phase] || (phase && bank[key + '0']);
    return spr && spr.drawW === w && spr.drawH === h ? spr : null;
  }

  mask(s, key) {
    let masks = this.masks.get(s);
    if (!masks) { masks = {}; this.masks.set(s, masks); }
    return masks[key] ??= tintMask(this.doc, s, key);
  }

  ground(ctx, trees, p, bounds) {
    if (!this.active || this.lite) return;
    ctx.save();
    try {
      ctx.globalAlpha = (.13 + .13 * this.sun) * this.cloud;
      for (const t of trees) {
        const spr = t.rSpr, w = spr.drawW || spr.width, h = spr.drawH || spr.height;
        const x = t.px + 16, y = t.py + 30;
        const wind = .018 * Math.sin(this.time * 1.45 + t.tx * .64 + t.ty);
        if (bounds) {
          const dx = (this.slope - wind) * h;
          if (x + w / 2 + Math.max(0, dx) < bounds.left || x - w / 2 + Math.min(0, dx) > bounds.right ||
              y > bounds.bottom || y + h * this.drop < bounds.top) continue;
        }
        const shade = this.mask(spr, 'shadow');
        ctx.save();
        ctx.translate(x, y);
        ctx.transform(1, 0, -this.slope + wind, -this.drop, 0, 0);
        ctx.drawImage(shade, -w / 2, -h, w, h);
        ctx.restore();
      }
      if (p && !p.stealth && !p.downed) {
        const r = this.sun > .3 ? 76 : 105;
        const aura = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r);
        aura.addColorStop(0, this.sun > .3 ? '#ffeb94' : '#ffcb78');
        aura.addColorStop(.42, this.sun > .3 ? '#ffd97762' : '#f2b15e66');
        aura.addColorStop(1, '#dbb67800');
        ctx.globalAlpha = .34 - this.sun * .14;
        ctx.fillStyle = aura;
        ctx.fillRect(p.x - r, p.y - r, r * 2, r * 2);
      }
    } finally { ctx.restore(); }
  }

  // Sparkles stay on actual water tiles and do not alter the ripple timer.
  ripple(ctx, tx, ty) {
    if (!this.active || this.lite) return;
    const phase = ((tx * 17 + ty * 131) % 19 + 19) % 19;
    const glow = Math.sin(tx * 1.4 + ty * .28 + this.time * 1.7);
    if (glow < .28) return;
    ctx.save();
    ctx.globalAlpha = (.06 + .6 * glow * glow) * this.cloud;
    ctx.drawImage(this.gleam, tx * 32 + 8 + phase * .5, ty * 32 + 12 - phase * .4, 9, 8);
    ctx.restore();
  }

  trees(ctx, x, y, w, h, source, visibility) {
    if (!this.active || this.lite || visibility < 1) return;
    const mask = this.mask(source, this.sun < .42 ? 'moon' : 'day');
    ctx.save();
    ctx.globalAlpha = (.21 + this.gold * .14 + (1 - this.sun) * .13) * this.cloud;
    ctx.drawImage(mask, x, y, w, h);
    ctx.restore();
  }

  person(ctx, spr, x, y, w, h) {
    if (!this.active || this.lite || !spr) return;
    ctx.save();
    ctx.globalAlpha *= .63;
    ctx.drawImage(this.mask(spr, 'rim'), x, y, w, h);
    ctx.restore();
  }

  // A small interrupted jade ring makes the controlled character distinct from allies.
  locate(ctx, p, y) {
    if (!this.active || p.downed || p.stealth) return;
    ctx.save();
    ctx.translate(Math.round(p.x * 2) / 2, Math.round(y * 2) / 2);
    ctx.scale(1, .39);
    for (let n = 0; n < 3; n++) {
      const a = n * Math.PI * 2 / 3 + this.time * .28;
      ctx.beginPath();
      ctx.arc(0, 0, 17, a, a + 1.82);
      ctx.strokeStyle = '#123e3dc4'; ctx.lineWidth = 2.5; ctx.stroke();
      ctx.strokeStyle = n === 1 ? '#ffda87' : '#8cfbe0'; ctx.lineWidth = 1.2; ctx.stroke();
    }
    ctx.restore();
  }

  // Only a tile the regular renderer has seen and the chapter has highlighted can be a suggestion.
  row(x, y, p) {
    if (!this.active || !p) return;
    const d2 = (p.x - x) ** 2 + (p.y - y) ** 2;
    if (!this.field || d2 < this.field.d2) this.field = { x, y, d2 };
  }

  // Work in logical screen pixels. World positions use the renderer's own
  // snapped transform, including camera shake. Never write a game coordinate.
  finish(ctx, g, W, H, eff, dx, dy, dpr) {
    if (!this.active) return;
    const p = g.player, z = eff / dpr;
    const X = x => Math.round((x * eff + dx) / dpr);
    const Y = y => Math.round((y * eff + dy) / dpr);
    const x = X(p.x), y = Y(p.y);
    ctx.save();
    try {
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (!this.lite) this.sky(ctx, W, H, x, y, g);
      if (g.controlMode !== 'rpg' || p.stealth || p.downed || g.ui?.currentModal ||
          g.activeEvent || g.npcDialogueOpen || g.fishingMini?.active || g.multiplayer?.connected ||
          g.multiplayer?.roomCode || g.ui?.radialWheelOpen || g.buildMode || g.buildSelection || g.boxSelect) return;
      const baseline = y - Math.round((p.mountId || p.swordFlight ? 39 : 29) * z) - 14;
      if (!p.atkCd && !p.actionAnim && !p.hitFlash && !p.chargeTime) {
        this.tag(ctx, x, baseline, '掌门  ' + String(p.name || '').slice(0, 10), '#fff0b0', true);
      }
      if (this.field && !g.tutorialDone && g.tutorialProgress?.id === 'ch1_farm' && !g.mouse?.down) {
        const f = this.field, u = X(f.x), v = Y(f.y), t = g.tutorialProgress;
        const seed = g.backpackSlots?.[g.activeHotbar]?.id === 'seed_rice';
        const k = g.backpackSlots?.findIndex(s => s?.id === 'seed_rice');
        const label = seed ? '左键播种   ' + t.cur + '/' + t.target :
          k >= 0 && k < 10 ? '按 ' + ((k + 1) % 10) + ' 选灵稻种' : '这里可以播种';
        if (u > 77 && u < W - 77 && v > 80 && v < H - 88 && f.d2 > 26 * 26) {
          const top = Math.round(v - z * 16 - 22 + 2 * Math.sin(this.time * 2));
          this.tag(ctx, u, top, label, '#ffdc88', false);
        }
      }
    } finally { ctx.restore(); }
  }

  tag(ctx, x, y, text, color, hero, below=false) {
    ctx.font = (hero ? '600 14px' : '600 13px') + ' "Microsoft YaHei",sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const r = Math.ceil(ctx.measureText(text).width / 2) + 10;
    ctx.beginPath();
    ctx.moveTo(x-r+5,y-12);
    if (below) { ctx.lineTo(x-4,y-12); ctx.lineTo(x,y-16); ctx.lineTo(x+4,y-12); }
    ctx.lineTo(x+r-5,y-12); ctx.lineTo(x+r,y-7);
    ctx.lineTo(x+r,y+6); ctx.lineTo(x+r-5,y+11);
    if (!below) { ctx.lineTo(x+4,y+11); ctx.lineTo(x,y+15); ctx.lineTo(x-4,y+11); }
    ctx.lineTo(x-r+5,y+11);
    ctx.lineTo(x-r,y+6); ctx.lineTo(x-r,y-7); ctx.closePath();
    ctx.fillStyle = hero ? '#0e2929eb' : '#342519e6'; ctx.fill();
    ctx.strokeStyle = hero ? '#77d4b9dd' : '#ffcf70dd'; ctx.lineWidth = 1; ctx.stroke();
    ctx.fillStyle = color; ctx.fillText(text, x, y);
  }

  sky(ctx, W, H, x, y, g) {
    const night = 1 - this.sun;
    const near = Math.max(50, Math.min(W, H) * .14);
    const shade = ctx.createRadialGradient(x, y, near, x, y, Math.max(W,H) * .63);
    shade.addColorStop(0, '#0b283800');
    shade.addColorStop(.56, night > .48 ? '#0c1a3a39' : '#14313c15');
    shade.addColorStop(1, night > .48 ? '#05112b80' : '#12294468');
    ctx.fillStyle = shade; ctx.fillRect(0, 0, W, H);
    if (g.bloodMoon || g.weather?.rain || g.weather?.snow) return;
    const t = this.time;
    const side = this.slope >= 0 ? 1 : -1;
    const az = Math.min(W*.54, H*.58) * side;
    const span = Math.max(W,H);
    const light = ctx.createRadialGradient(side > 0 ? 0 : W, 0, 4, side > 0 ? 0 : W, 0, span * .95);
    light.addColorStop(0, night > .5 ? '#498de583' : '#ffd48b9e');
    light.addColorStop(.58, night > .5 ? '#308bc41a' : '#ffc47224');
    light.addColorStop(1, '#ffddb700');
    ctx.globalAlpha = .48 + this.gold * .45;
    ctx.fillStyle = light; ctx.fillRect(0, 0, W, H);
    // Parallax sun shafts with a slow drift. No world RNG, framebuffer filters or blurs.
    const width = Math.max(420, W*.74);
    const shift = (this.cam.x * .37 - this.cam.y * az / H * .37) % width;
    const beams = ctx.createLinearGradient(0, 0, 0, H);
    beams.addColorStop(0, night > .5 ? '#70c6f6' : '#fff3bd');
    beams.addColorStop(.47, night > .5 ? '#76a8ef6c' : '#fff7cf78');
    beams.addColorStop(1, '#fff9e100');
    ctx.fillStyle = beams;
    for (let j = -2; j < 4; j++) {
      const anchor = j * width - shift + Math.sin(t*.18 + j) * 23;
      for (let b = 0; b < 4; b++) {
        const a = anchor + [0, .11, .19, .47][b] * width;
        const size = [.083, .022, .16, .05][b] * width;
        if (a + Math.max(az,0) + size*2 < 0 || a + Math.min(az,0) - size > W) continue;
        ctx.globalAlpha = (.021 + this.gold * .035 + night * .008) * (b === 2 ? .64 : 1);
        ctx.beginPath(); ctx.moveTo(a, 0); ctx.lineTo(a + size, 0);
        ctx.lineTo(a + az + size * 1.4, H); ctx.lineTo(a + az - size * .2, H);
        ctx.closePath(); ctx.fill();
      }
    }
    if (night > 0 && !g.player.stealth) {
      const lamp = ctx.createRadialGradient(x, y-12, 1, x, y-8, 128);
      lamp.addColorStop(0, '#ffe8a427');
      lamp.addColorStop(.5, '#ffc67412');
      lamp.addColorStop(1, '#ffcb8500');
      ctx.globalAlpha = night;
      ctx.fillStyle = lamp; ctx.fillRect(x-132,y-145,264,276);
    }
    ctx.globalAlpha = 1;
  }
}
