// 船坞、村舍与天工设施。底座对齐建筑占地，起重链与舷灯不改变锚点。
import { MAT, PALETTES, ramp } from './pixelKernel.js';
import { art, face, stroke, box, rivet, gem, metal, bronze, timber, jade, stone, ink, gold, ice, lacquer, crystal } from './pixelCraft.js';

const blue = { hi: '#c0e2e4', lt: '#749cac', b: '#48617c', md: '#2e3957', dk: '#192539' };
const tile = { hi: '#bbdfb2', lt: '#689e8c', b: '#3d756f', md: '#214957', dk: '#16273c' };
const sun = { hi: '#ffffcd', lt: '#ffe181', b: '#e29438', md: '#a05232', dk: '#592833' };
const wall = { hi: '#fff2cc', lt: '#e4d4aa', b: '#ccb490', md: '#89756b', dk: '#4f4344' };
const porcelain = { hi: '#fff9db', lt: '#d4e9da', b: '#a7c9cd', md: '#59849d', dk: '#304459' };

function footing(s, x, y, w, h, p = stone) {
  box(s, x, y, w, h, p, 1, metal, 4);
  s.rect(x + 2, y + h - 9, w - 4, 5, p.md, 1, metal);
  for (let i = x + 4; i < x + w - 8; i += 12) {
    s.rect(i, y + h - 8, 3, 4, p.dk, 1);
    s.rect(i + 3, y + h - 8, 1, 3, p.b, 1);
  }
  s.rect(x, y + h - 10, w - 3, 2, p.b, 1);
  s.rect(x, y + h - 11, Math.round(w * 0.62), 1, p.lt, 1);
}

function roof(s, x, y, width, h, part) {
  const curve = t => h - Math.round(9 * t ** 5);
  const cx = x + width / 2;
  const hw = width / 2;
  // 歇山瓦片依屋脊向檐角展开，中央下垂，两端反翘。
  for (let col = 0; col < width; col++) {
    const t = (col - hw) / hw;
    const top = Math.round(y + h * (0.88 * Math.max(0, Math.abs(t) - 0.51) / 0.49));
    const end = y + curve(Math.abs(t));
    const side = t < -0.5 ? tile.lt : t > 0.5 ? tile.md : tile.b;
    if (end > top) s.rect(x + col, top, 1, end - top, side, part);
    s.rect(x + col, end, 1, 6, tile.dk, part);
    s.px(x + col, end + 1, bronze.b, part);
    s.px(x + col, end, tile.lt, part);
    if (col % 5 === 1) s.rect(x + col, end + 2, 2, 2, tile.b, part);
  }
  for (let i = -hw + 4; i < hw; i += 5) {
    const t = Math.abs(i / hw), sx = cx + i * 0.51;
    const bottom = y + curve(t);
    const mx = (sx + cx + i) / 2;
    s.curve(sx, y, mx, bottom - h * 0.24, cx + i, bottom, tile.md, part, 0, 2);
    s.curve(sx - 1, y, mx - 1, bottom - h * 0.24, cx + i - 1, bottom, i < 0 ? tile.hi : tile.lt, part);
  }
  box(s, cx - hw * 0.58, y - 3, hw * 1.16, 6, tile, part);
  for (const dir of [-1, 1]) {
    const wing = [cx + dir * hw * 0.49, y, cx + dir * hw * 0.61, y - 3, cx + dir * hw * 0.64, y - 8];
    stroke(s, wing, tile.dk, 5, part);
    stroke(s, wing.map(a => a - 1), bronze.lt, 2, part, metal);
    const lip = [cx + dir * (hw - 13), y + h - 3, cx + dir * (hw - 6), y + h - 7, cx + dir * hw, y + h - 12];
    stroke(s, lip, tile.md, 4, part);
    stroke(s, lip.map(a => a - 1), bronze.lt, 1, part, metal);
  }
}

function lantern(s, x, y) {
  s.line(x, y - 8, x, y + 12, bronze.md, 8);
  s.disc(x, y, 4, 6, lacquer.md, 8);
  s.disc(x - 1, y, 3, 5, '#ed7042', 8);
  s.rect(x - 2, y - 3, 2, 6, sun.lt, 8, MAT.SPARKLE);
  s.rect(x - 2, y - 6, 5, 2, bronze.b, 8);
  s.rect(x - 2, y + 5, 5, 1, gold.b, 8);
}

function crate(s, x, y, n) {
  box(s, x, y, n, n, timber, 4);
  s.line(x + 1, y + n - 3, x + n - 2, y + 1, timber.lt, 4, 0, 2);
  s.rect(x, y, n, 3, timber.lt, 4);
  for (const i of [2, n - 4]) s.rect(x + i, y, 2, n, bronze.md, 4);
}

function house(warehouse) {
  const w = warehouse ? 128 : 72, h = warehouse ? 152 : 94;
  return art(w, h, s => {
    const c = w / 2, floor = h - 14, top = warehouse ? 83 : 30;
    footing(s, 7, floor - 4, w - 14, 14, ink);
    box(s, 10, top, w - 20, floor - top, wall, 2);
    s.rect(11, top, w - 22, 16, wall.md, 2);
    s.rect(12, floor - 4, w - 24, 4, timber.md, 2);
    for (const side of [-1, 1]) {
      const wx = side < 0 ? 17 : w - (warehouse ? 40 : 27);
      const ww = warehouse ? 23 : 10;
      box(s, wx, floor - 28, ww, 19, timber, 3);
      s.rect(wx + 1, floor - 27, ww - 3, 15, sun.lt, 3);
      for (let j = 4; j < ww; j += 4) s.rect(wx + j, floor - 28, 1, 17, timber.md, 3);
      s.rect(wx, floor - 22, ww, 2, timber.b, 3);
      const idx = side < 0 ? 10 : w - 15;
      box(s, idx, top + 3, 6, floor - top - 1, lacquer, 4);
      box(s, idx - 1, floor - 4, 8, 7, stone, 4);
    }
    const door = warehouse ? 22 : 8;
    box(s, c - door - 2, floor - 32, door * 2 + 4, 34, timber, 3);
    s.rect(c - door, floor - 30, door * 2, 31, ink.md, 3);
    if (warehouse) {
      for (const [x, y, n] of [[49, 113, 14], [44, 124, 14], [59, 119, 18], [74, 126, 12], [87, 122, 16]]) crate(s, x, y, n);
      for (const x of [26, 35, 109]) {
        s.disc(x, 132, 6, 8, timber.md, 5);
        s.disc(x - 1, 131, 5, 7, bronze.lt, 5);
        s.rect(x - 2, 121, 4, 4, bronze.b, 5);
        s.rect(x - 3, 124, 6, 1, timber.md, 5);
      }
      roof(s, 21, 15, 86, 34, 6);
      box(s, 28, 50, 72, 29, timber, 6);
      for (let x = 35; x < 94; x += 7) s.rect(x, 55, 4, 12, ink.md, 6);
      roof(s, 5, 63, 118, 26, 7);
      for (const x of [20, 107]) lantern(s, x, 103);
      box(s, 49, 90, 30, 14, bronze, 7);
      s.rect(51, 92, 25, 9, tile.dk, 7);
      gem(s, 63, 96, 4, gold, 7, false);
    } else {
      box(s, c - 7, floor - 29, 14, 29, timber, 4);
      s.rect(c - 5, floor - 25, 9, 9, sun.lt, 4);
      s.rect(c - 1, floor - 25, 2, 9, timber.md, 4);
      s.rect(c - 5, floor - 21, 9, 1, timber.md, 4);
      rivet(s, c + 3, floor - 11);
      roof(s, 5, 14, w - 10, 26, 7);
      lantern(s, 16, 52);
      box(s, c - 12, floor, 24, 4, stone, 8);
      box(s, c - 15, floor + 4, 30, 4, ink, 8);
      for (const ox of [51, 57]) s.disc(ox, floor - 3, 6, 5, tile.md, 8);
      s.disc(51, floor - 6, 6, 4, tile.lt, 8);
    }
  }, 'building');
}

function solar(f) {
  return art(64, 80, s => {
    footing(s, 8, 58, 48, 18, ink);
    for (const x of [16, 40]) box(s, x, 32, 9, 30, blue, 2, metal);
    const hex = [5, 45, 11, 15, 22, 8, 46, 8, 54, 17, 59, 45, 52, 54, 12, 54];
    face(s, hex.map((v, i) => i % 2 ? v + 5 : v), blue.dk, 3, metal);
    face(s, hex, bronze.lt, 3, metal);
    for (let i = 0; i < 5; i++) {
      const a = 10 + i * 8, b = a + 7, hw = 16 + i * 2;
      for (let j = -3; j < 3; j++) {
        const x = 32 + j * hw / 3, dx = 32 + (j + 1) * hw / 3 - 1;
        const tone = (j + i + f + 2) % 6 === 0;
        face(s, [x, a, dx, a, dx + 1, b, x - 1, b], i < 2 ? '#498ec3' : '#2c5689', 3, MAT.CRYSTAL);
        s.line(x, a, dx, a, tone ? ice.hi : ice.md, 3, MAT.CRYSTAL);
        s.line(x, a + 1, x - 1, b, blue.md, 3);
      }
    }
    s.disc(32, 33, 11, 9, blue.dk, 4, metal);
    s.disc(31, 32, 10, 8, bronze.b, 4, metal);
    gem(s, 31, 32, 6, crystal, 4, false);
    s.rect(15, 51, 32, 3, bronze.md, 4, metal);
  }, 'building');
}

const liveries = {
  swift_corvette: jade, mining_barge: sun, torpedo_frigate: ramp('#6169c2'), sword_cruiser: ice,
  aegis_carrier: ramp('#288699'), dreadnought_titan: PALETTES.terracotta,
};
const hulls = new Map();

// 舰艏朝东。坞内总装、图纸与实战护航读取同一副骨架。
function hull(s, id, x, y) {
  const p = liveries[id];
  const barge = id === 'mining_barge', titan = id === 'dreadnought_titan', carrier = id === 'aegis_carrier';
  const lance = id === 'sword_cruiser', tubes = id === 'torpedo_frigate';
  const wide = titan || barge || carrier;
  const wing = carrier ? 32 : wide ? 26 : tubes ? 20 : 17;
  const panel = (pts, tone, part = 5) =>
    face(s, pts.map((v, i) => i % 2 ? v + y : v + x), tone, part, metal);
  const pod = (a, b, w, h, color, part = 5) => box(s, a + x, b + y, w, h, color, part, metal);
  const emitter = (a, b, r) => gem(s, x + a, y + b, r, crystal, 9, false);
  panel([-48, -14, -22, -22, 33, -12, 50, 0, 25, 13, -30, 18, -48, 9], blue.dk, 1);
  for (const d of [-1, 1]) {
    const yy = d * wing, shade = d < 0 ? blue : ink;
    // 折翼、对接臂、护板有独立上表面与腹面。
    panel([-32, 0, -54, yy * 1.18, -30, yy * 1.34, 18, yy * 0.63, 33, 0], shade.md, 2);
    panel([-36, 0, -54, yy * 1.18, -32, yy * 1.28, 25, 0], d < 0 ? p.lt : p.md, 2);
    if (barge) {
      pod(-45, yy - 9, 81, 18, shade, 3);
      for (let i = 0; i < 3; i++) {
        pod(-36 + i * 20, yy - 9, 17, 17, sun, 4);
        for (const a of [0, 4, 8]) pod(-32 + i * 20 + a, yy - 7, 2, 12, bronze, 4);
      }
      pod(24, yy - 4, 32, 10, blue, 4);
      pod(47, yy - 9, 8, 17, bronze, 5);
      panel([53, yy + d * 7, 65, yy + d * 4, 59, yy - d * 12, 53, yy - d * 4], stone.lt);
      emitter(57, yy, 4);
    } else if (carrier) {
      pod(-48, yy - 10, 90, 20, shade, 3);
      pod(-43, yy - 7, 82, 13, ink, 3);
      for (let i = -41; i < 38; i += 8) s.rect(x + i, y + yy - 1, 4, 2, gold.lt, 4, MAT.SPARKLE);
      s.rect(x - 42, y + yy - 7, 77, 2, p.lt, 4, metal);
      for (const a of [-27, -7]) panel([a, yy - 6, a + 14, yy, a, yy + 6, a + 3, yy], porcelain.lt);
    } else if (tubes || titan) {
      pod(-42, yy - 9, 71, 18, shade);
      for (let k = 0; k < 2; k++) {
        const by = yy - 8 + k * 8;
        pod(-25, by, 63 - k * 6, 8, p, 5);
        pod(32, by + 1, titan ? 25 : 13, 6, stone, 6);
        pod(42, by + 1, 4, 6, bronze, 6);
        for (let a = -17; a < 27; a += 10) pod(a, by, 2, 7, shade, 6);
      }
    } else {
      const tail = lance ? -60 : -48;
      panel([tail, yy * 2, -13, yy * 1.55, 30, d * 6, -19, d * 6], shade.b, 3);
      panel([tail, yy * 2, -13, yy * 1.55, 18, d * 9, -19, yy], d < 0 ? porcelain.hi : blue.b, 3);
      panel([tail + 3, yy * 1.96, -8, yy * 1.32, 6, yy, -33, yy * 1.4], d < 0 ? p.b : blue.b, 3);
      if (lance) {
        panel([-45, yy, 45, yy * 0.72, 65, yy * 0.5, 8, yy * 0.5], d < 0 ? ice.lt : blue.b, 3);
        pod(7, yy * 0.60 - 1, 41, 2, bronze, 6);
      } else pod(-14, yy - 2, 55, 5, blue, 5);
      // 前翼上的导光矛与后掠尾翼形成开叉轮廓。
      const apex = lance ? 58 : 46;
      panel([2, yy * 0.55, apex - 7, yy * 1.7, apex, yy * 2, 16, yy * 1.44], shade.b, 4);
      panel([1, yy * 0.75, apex, yy * 2, 14, yy * 1.1], d < 0 ? p.hi : blue.b, 4);
      s.line(x + 19, y + yy * 1.2, x + apex - 3, y + yy * 1.9, bronze.lt, 6, metal, 2);
      emitter(18, yy, 3);
    }
    const motor = d * (wide ? wing : 11);
    pod(-56, motor - 6, 17, 13, blue, 6);
    pod(-59, motor - 5, 5, 11, jade, 6);
    s.rect(x - 61, y + motor - 3, 3, 7, ice.lt, 6, MAT.SPARKLE);
    for (const a of [-52, -47, -42]) pod(a, motor - 6, 2, 12, bronze, 6);
  }
  const bow = barge ? 20 : carrier ? 33 : tubes ? 30 : 64, r = wide ? 17 : 11;
  panel([-39, -r, 16, -r, bow, -2, bow, 3, 14, r, -39, r], blue.md, 7);
  panel([-39, -r, 16, -r, bow, -2, 17, 3, -36, 1], titan ? p.b : porcelain.lt, 7);
  panel([-39, -r, 16, -r, bow - 2, -3, 8, -7, -35, -7], titan ? p.lt : porcelain.hi, 7);
  panel([-10, -4, 33, -2, bow, 0, 13, 4, -8, 4], p.b, 7);
  panel([-32, -9, -3, -11, 15, -4, -2, 8, -33, 7], blue.b, 8);
  panel([-30, -7, -5, -9, 12, -4, -5, 1, -30, 1], p.lt, 8);
  pod(-31, -4, 17, 9, ink, 8);
  emitter(-22, -1, 5);
  for (let i = -10; i < 7; i += 4) s.rect(x + i, y - 6, 2, 3, ice.hi, 8, MAT.SPARKLE);
  if (barge || carrier) {
    pod(-6, -14, 33, 28, blue, 8);
    pod(-3, -11, 25, 22, barge ? sun : blue, 8);
    for (let off = 0; off < 3; off++) {
      pod(3 + off * 6, -9, 4, 17, ink, 9);
      s.rect(x + 4 + off * 6, y - 8, 2, 6, p.lt, 9, MAT.SPARKLE);
    }
    if (barge) {
      pod(26, -14, 8, 29, bronze, 8);
      emitter(31, 0, 6);
    } else {
      for (const d of [-1, 1]) {
        panel([13, d * 4, 50, d * 6, 42, d * 17, 17, d * 15], blue.lt, 9);
        pod(29, d * 10 - 2, 13, 4, p, 9);
      }
    }
  }
  if (lance) {
    // 聚光脊背顺光分段，剑尖由亮转暗。
    panel([-6, -6, 23, -8, 61, -3, 35, 1, -6, 2], blue.b, 10);
    panel([-6, -6, 23, -8, 49, -4, 8, -2], ice.lt, 10);
    panel([-6, -6, 23, -8, 11, -5, -6, -3], porcelain.hi, 10);
    for (const a of [4, 14, 24]) pod(a, -9, 3, 10, bronze, 11);
    for (const d of [-1, 1]) {
      const from = d * 19;
      panel([-51, from, -24, from - 4, -11, from + 3, -35, from + 5], blue.md, 11);
      panel([-51, from, -24, from - 4, -17, from, -35, from + 1], blue.lt, 11);
      pod(-45, from - 2, 13, 5, bronze, 12);
    }
  }
  if (tubes) {
    for (const d of [-1, 1]) {
      panel([22, d * 15, 48, d * 15, 61, d * 22, 32, d * 26], p.lt, 8);
      pod(16, d * 15 - 2, 36, 5, stone, 8);
      emitter(45, d * 15, 3);
    }
  }
  if (titan) {
    for (const d of [-1, 1]) {
      pod(-43, d * 17 - 5, 42, 9, bronze, 7);
      for (const a of [-41, -26, -11]) {
        s.disc(x + a, y + d * 17, 6, 6, blue.md, 8, metal);
        s.disc(x + a - 1, y + d * 17 - 1, 5, 5, blue.b, 8, metal);
        pod(a, d * 17 - 3, 10, 4, bronze, 8);
      }
    }
    pod(8, -4, 57, 9, bronze, 8);
    s.rect(x + 10, y - 2, 56, 3, sun.hi, 9, MAT.SPARKLE);
    for (const a of [14, 25, 36]) pod(a, -6, 4, 12, p, 9);
  }
}

export function shipArt(id) {
  if (!Object.hasOwn(liveries, id)) id = 'swift_corvette';
  const h = id === 'aegis_carrier' ? 100 : id === 'torpedo_frigate' ? 70 : 82;
  if (!hulls.has(id)) hulls.set(id, art(144, h, s => hull(s, id, 72, h / 2), 'world'));
  return hulls.get(id);
}

const parked = new Map();
export function drydockSprite(id, frame) {
  if (!Object.hasOwn(liveries, id)) return null;
  const key = id + '_' + frame;
  if (!parked.has(key)) parked.set(key, shipyard(frame, id));
  return parked.get(key);
}

function shipyard(f, id) {
  return art(192, 216, s => {
    footing(s, 6, 60, 180, 152, ink);
    for (const x of [12, 166]) box(s, x, 52, 14, 140, blue, 2, metal);
    box(s, 27, 67, 138, 121, blue, 2, metal);
    s.rect(32, 72, 128, 110, blue.dk, 2);
    for (let k = 0; k < 8; k++) {
      box(s, 33 + k * 16, 78, 7, 98, ink, 2, metal);
      box(s, 42 + k * 15, 191, 10, 7, k % 2 ? bronze : ink, 2, metal);
    }
    for (const y of [82, 155]) box(s, 28, y, 136, 7, bronze, 3, metal);
    for (const x of [15, 160]) {
      box(s, x, 23, 17, 134, blue, 4, metal);
      for (let y = 35; y < 151; y += 17) {
        s.rect(x + 3, y, 10, 13, ink.md, 4);
        s.line(x + 3, y, x + 12, y + 12, bronze.lt, 4, metal, 3);
      }
      box(s, x - 5, 149, 26, 29, blue, 5, metal);
      box(s, x - 1, 152, 18, 10, ink, 5);
      s.rect(x + 2, 154, 11, 4, jade.lt, 5, MAT.SPARKLE);
      for (let i = 0; i < 3; i++) s.rect(x + i * 6, 166, 3, 4, blue.md, 6);
    }
    box(s, 11, 14, 170, 20, blue, 6, metal);
    for (let i = 0; i < 9; i++) {
      const x = 18 + i * 17;
      s.rect(x, 17, 16, 13, ink.md, 6);
      s.line(x, 17, x + 13, 29, bronze.lt, 6, metal, 3);
      s.line(x + 13, 17, x, 29, bronze.b, 6, metal, 2);
    }
    box(s, 16, 11, 160, 6, bronze, 6, metal);
    if (id) hull(s, id, 96, 118);
    else {
      for (const x of [43, 64, 85, 106, 127]) {
        box(s, x, 94, 12, 45, blue, 6, metal);
        box(s, x + 2, 96, 8, 8, bronze, 6, metal);
      }
      box(s, 41, 111, 106, 11, stone, 7, metal);
      box(s, 51, 112, 84, 5, wall, 8, metal);
    }
    const x = 86 + [0, 7, 14, 7][f];
    box(s, x - 12, 9, 24, 32, wall, 9, metal);
    box(s, x - 8, 16, 16, 11, blue, 9, metal);
    for (const d of [-1, 1]) {
      const yy = 83 + [0, 4, 8, 4][f];
      s.line(x + d * 5, 38, x + d * 5, yy, stone.lt, 9, metal, 2);
      s.line(x + d * 5, yy, x + d * 13, yy + 9, bronze.b, 9, metal, 4);
    }
    for (const y of [72, 101, 129, 184]) for (const x of [13, 168]) {
      s.rect(x, y, 11, 3, y <= 110 ? ice.lt : jade.b, 10, MAT.SPARKLE);
    }
  }, 'building');
}

function orbitalPlatform(lift) {
  return art(192, 224, s => {
    const p = lift ? crystal : sun;
    // 八角基座与维修栈桥
    footing(s, 24, 184, 144, 36, ink);
    for (const [dy, tone] of [[21, ink.md], [14, blue.b], [8, blue.md], [0, blue.lt]]) {
      face(s, [9, 144 + dy, 43, 111 + dy, 148, 111 + dy, 183, 144 + dy,
        183, 168 + dy, 149, 197 + dy, 43, 197 + dy, 9, 168 + dy], tone, 2, metal);
    }
    for (const side of [-1, 1]) {
      for (let i = 0; i < 6; i++) {
        s.rect(94 + side * (15 + i * 10), 199, 5, 4, p.b, 2, MAT.SPARKLE);
      }
    }
    for (const [r, col] of [[75, ink.md], [67, bronze.b], [63, blue.md], [54, p.lt], [49, ink.md]]) {
      s.disc(96, 155, r, r * 0.46, col, 3, metal);
    }
    for (let i = 0; i < 12; i++) {
      const a = i * Math.PI / 6;
      const x = Math.round(96 + Math.cos(a) * 65), y = Math.round(155 + Math.sin(a) * 29);
      box(s, x - 4, y - 4, 10, 9, blue, 3, metal);
      rivet(s, x, y, bronze, 3);
    }
    if (lift) {
      for (const d of [-1, 1]) {
        for (const r of [3, 8, 19]) s.line(96 + d * r, 20, 96 + d * 68, 155, blue.md, 3, metal, 2);
        face(s, [96 + d * 40, 160, 96 + d * 17, 30, 96 + d * 8, 18, 96 + d * 8, 164], d < 0 ? porcelain.b : blue.b, 4, metal);
        s.line(96 + d * 34, 159, 96 + d * 14, 25, blue.md, 4, metal, 4);
        s.line(96 + d * 24, 149, 96 + d * 12, 29, bronze.lt, 4, metal, 3);
      }
      box(s, 85, 12, 22, 155, blue, 5, metal);
      s.rect(88, 13, 13, 151, p.b, 5, MAT.CRYSTAL);
      s.rect(91, 7, 6, 153, p.lt, 5, MAT.SPARKLE);
      s.rect(92, 5, 2, 132, p.hi, 5, MAT.SPARKLE);
      for (const [cy, r] of [[36, 22], [66, 28], [110, 35], [143, 42]]) {
        for (const [dy, tone] of [[6, blue.dk], [3, bronze.b], [0, porcelain.b]]) {
          s.disc(96, cy + dy, r, 8, tone, 6, metal);
        }
        s.disc(96, cy - 2, r - 4, 5, blue.md, 6, metal);
        s.rect(88, cy - 10, 13, 9, p.b, 6, MAT.CRYSTAL);
        s.rect(91, cy - 10, 5, 11, p.lt, 6, MAT.SPARKLE);
        for (let x = 96 - r + 9; x < 96 + r - 5; x += 8) s.rect(x, cy + 8, 4, 2, p.lt, 6, MAT.SPARKLE);
      }
      box(s, 85, 78, 21, 25, porcelain, 7, metal);
      box(s, 88, 85, 15, 12, blue, 7);
      s.rect(90, 86, 11, 5, p.lt, 7, MAT.SPARKLE);
    } else {
      for (const d of [-1, 1]) {
        box(s, 85 + 32 * d, 91, 22, 69, bronze, 3, metal);
        box(s, 90 + 32 * d, 106, 11, 43, ink, 3, metal);
        s.rect(93 + d * 32, 117, 4, 26, sun.b, 3);
      }
      for (let i = 0; i < 16; i++) {
        const point = (a, r) => [96 + Math.cos(a) * r, 81 + Math.sin(a) * r * 0.86];
        const a = i * Math.PI / 8, off = Math.PI / 19;
        const shade = Math.sin(a) + Math.cos(a);
        const edge = point(a, 85);
        const facet = [...point(a - off, 46), ...point(a - off, 70), ...edge, ...point(a + off, 70), ...point(a + off, 46)];
        face(s, facet.map((v, j) => j % 2 ? v + 7 : v), bronze.dk, 4, metal);
        face(s, facet, shade < 0 ? sun.lt : bronze.b, 4, metal);
        face(s, [...point(a - off, 46), ...edge, ...point(a + off, 70), ...point(a + off, 46)], shade < 0.2 ? sun.b : sun.md, 4, metal);
        stroke(s, [...point(a, 47), ...point(a, 75)], sun.lt, 2, 4);
      }
      for (const [r, col] of [[58, blue.md], [54, bronze.lt], [48, blue.dk], [40, bronze.b], [35, sun.lt], [32, sun.md]]) {
        s.disc(96, 81, r, r * 0.86, col, 5, metal);
      }
      for (let k = 0; k < 16; k++) {
        const a = k * Math.PI / 8;
        gem(s, 96 + 46 * Math.cos(a), 81 + 39 * Math.sin(a), 4, k % 4 ? bronze : crystal, 6, false);
      }
      s.disc(94, 78, 29, 25, sun.b, 6);
      s.disc(90, 74, 23, 20, sun.lt, 6);
      s.disc(87, 71, 15, 14, sun.hi, 6, MAT.SPARKLE);
      s.curve(53, 111, 98, 60, 139, 48, gold.hi, 7, MAT.SPARKLE, 3);
    }
    box(s, 65, 177, 62, 23, blue, 8, metal);
    for (let i = 0; i < 5; i++) box(s, 85 - i * 3, 185 + i * 6, 22 + i * 6, 6, i === 0 ? stone : ink, 8, metal);
  }, 'building');
}

// 青灰石垒。通接的墙段没有独立边柱，转角沿相邻墙头延伸石盖与砖脚。
const granite = { hi:'#c5c5af', lt:'#929e96', b:'#6f7c7e', md:'#515c69', dk:'#303848' };
const shale = { hi:'#aeb8b4', lt:'#869397', b:'#5e6d76', md:'#414e60', dk:'#283243' };

function stoneCourse(s, l, r, y, h, joints, part, top = false) {
  for (let j = 1; j < joints.length; j++) {
    // 交错砌缝处把同一块石材延伸到相邻格，避免出现从上到下的整齐竖线。
    const wrap = y === 10 || y === 39 || y === 54;
    const before = wrap && l === 0 && j === 1;
    const after = wrap && r === 64 && j === joints.length - 1;
    const x = before ? -4 : Math.max(l, joints[j - 1]);
    const w = (after ? 69 : Math.min(r, joints[j])) - x;
    if (w < 2) continue;
    const p = before || after ? shale : (j + y) % 3 === 0 ? granite : shale;
    const cut = Math.min(2, w - 1);
    s.rect(x, y, w, h, p.dk, part);
    s.rect(x, y + 1, w - 1, h - 2, top ? p.lt : p.b, part);
    s.rect(x + 1, y, w - cut, 1, top ? p.hi : p.lt, part);
    s.rect(x, y + 1, 1, h - 3, p.lt, part);
    s.rect(x + w - 2, y + 1, 1, h - 2, p.md, part);
    s.rect(x + 1, y + h - 2, w - 2, 1, top ? p.b : p.md, part);
    if (w >= 13) {
      s.rect(x + 2, y + 1, Math.floor(w / 3), 1, top ? p.hi : p.lt, part);
      s.rect(x + w - 8, y + h - 4, 6, 2, top ? p.b : p.md, part);
      s.rect(x + w - 11, y + h - 3, 5, 1, top ? p.b : p.md, part);
    }
  }
}

function wallMoss(s, x, y, part) {
  const m = PALETTES.foliage;
  s.rect(x, y, 8, 2, m.dk, part, MAT.ORGANIC);
  s.rect(x + 2, y, 3, 4, m.md, part, MAT.ORGANIC);
  s.rect(x - 2, y - 1, 7, 2, m.b, part, MAT.ORGANIC);
  s.rect(x, y - 2, 3, 2, m.lt, part, MAT.ORGANIC);
  s.rect(x + 6, y - 1, 3, 1, m.b, part, MAT.ORGANIC);
}

function stoneWall(mask) {
  const n = mask & 1, e = mask & 2, south = mask & 4, w = mask & 8;
  const l = w ? 0 : 12, r = e ? 64 : 52;
  return art(64, 64, s => {
    const width = r - l;
    const rows = [[0,19,42,64],[0,8,31,53,64],[0,24,45,64]];
    // 阴面石阶错缝，两端按相邻格延伸至画布边缘。
    s.rect(l, 15, width, 47, ink.md, 1);
    for (let j = 0; j < 3; j++) stoneCourse(s, l, r, 31 + j * 8, 8, rows[j], 1);
    s.rect(l, 30, width, 4, shale.dk, 1);
    s.rect(l, 54, width, 7, ink.b, 1);
    stoneCourse(s, l, r, 54, 6, [0,15,39,64], 1);
    s.rect(l, 60, width, 2, ink.md, 1);
    if (!w) s.rect(l, 28, 2, 27, granite.lt, 1);
    if (!e) s.rect(r - 5, 28, 5, 30, shale.md, 1);
    // 墙脊覆石和前沿压条。
    s.rect(l, 9, width, 22, shale.dk, 2);
    stoneCourse(s, l, r, 10, 10, [0,14,43,64], 2, true);
    stoneCourse(s, l, r, 20, 9, [0,26,52,64], 2, true);
    s.rect(l, 29, width, 2, shale.md, 2);
    if (n || south) {
      const y0 = n ? 0 : 10, y1 = south ? 62 : 28;
      s.rect(12, y0, 40, y1 - y0, shale.dk, 3);
      for (let y = 0; y < y1; y += 8) {
        if (y + 8 <= y0) continue;
        const left = 12, right = 52;
        const yStart = Math.max(y, y0), h = Math.min(y1, y + 8) - yStart;
        if (h >= 4) stoneCourse(s, left, right, yStart, h, [12,32,52], 3);
      }
      for (let y = 0; y < y1; y += 16) {
        const a = Math.max(y, y0), h = Math.min(y1, y + 16) - a;
        if (h >= 4) stoneCourse(s, 17, 47, a, h, y % 32 ? [17,47] : [17,31,47], 4, true);
      }
      for (const side of [12,46]) {
        if (side === 12 ? w : e) {
          s.rect(side, 10, 6, 14, granite.lt, 4);
          s.rect(side, 24, 6, 3, granite.b, 4);
        }
        for (let y = n ? 1 : 28; y < y1 - 8; y += 16) {
          if ((side === 12 ? w : e) && y > 8 && y < 28) continue;
          box(s, side, y, 6, 10, granite, 5);
        }
      }
    }
    if (!south) {
      // 暗槽与拱石前额。槽口向下，避免与发光器械混淆。
      s.rect(27, 30, 10, 17, shale.dk, 4);
      s.rect(29, 31, 5, 13, ink.md, 4);
      s.rect(31, 31, 3, 12, ink.dk, 4);
      s.rect(27, 46, 10, 2, granite.lt, 4);
      box(s, 25, 26, 14, 6, granite, 5);
      s.rect(30, 28, 4, 3, bronze.b, 5, metal);
      s.rect(30, 28, 3, 1, bronze.lt, 5, metal);
      wallMoss(s, 18, 52, 5);
    }
    for (const x of [5,39]) {
      if (n && (x === 5 ? !w : !e)) continue;
      const start = Math.max(l, x), end = Math.min(r, x + 19);
      if (end - start < 8) continue;
      box(s, start, 6, end - start, 11, shale, 5);
      s.rect(start, 6, end - start - 1, 4, granite.lt, 5);
      s.rect(start, 6, end - start - 2, 1, granite.hi, 5);
      s.rect(start + 2, 10, end - start - 4, 2, granite.b, 5);
    }
    if (e) wallMoss(s, 51, 24, 6);
    else if (n) wallMoss(s, 34, 18, 6);
  }, 'building');
}

// 风庄。风轮按四分之一圈对称，四帧各推进 22.5 度。帆骨、榫带与帆面共用局部坐标。
const linen = { hi:'#fff7dd', lt:'#f2daaa', b:'#e6c48c', md:'#9a754d', dk:'#634538' };
const weathered = { hi:'#c6b998', lt:'#a39578', b:'#857663', md:'#5e504a', dk:'#393038' };

function windSail(s, angle, damage) {
  const ux = Math.cos(angle), uy = Math.sin(angle);
  const pt = (r, width) => [31.5 + ux * r - uy * width, 33 + uy * r + ux * width];
  const light = ux * 0.6 + uy * 0.7;
  const fabric = damage ? weathered : linen;
  const spar = damage ? weathered : timber;
  const edge = damage ? shale : tile;
  const tip = damage === 1 ? 11 : damage === 2 ? 20 : 28;
  const beam = [...pt(3,0), ...pt(tip,0)];
  stroke(s, beam, spar.dk, 4, 8);
  stroke(s, beam, light > 0 ? spar.b : spar.lt, 2, 8);
  if (damage === 1) {
    stroke(s, [...pt(7,-1), ...pt(tip + 2,-1)], spar.hi, 1, 8);
    stroke(s, [...pt(8,1), ...pt(tip + 3,4)], spar.b, 2, 8);
    return;
  }
  const tail = damage === 2
    ? [...pt(13,5), ...pt(18,6), ...pt(16,3), ...pt(19,2)]
    : damage === 3
      ? [...pt(21,9), ...pt(19,6), ...pt(24,8), ...pt(22,4), ...pt(26,6), ...pt(27,2)]
      : [...pt(23,9), ...pt(27,7), ...pt(27,0)];
  const shape = [...pt(8,1), ...pt(11,5), ...pt(15,8), ...tail];
  face(s, shape.map(n => n + 1), spar.dk, 8);
  face(s, shape, light > 0 ? fabric.b : fabric.lt, 8);
  // 帆向外张，布纹沿风压方向起伏，补强横肋与边带随帆转动。
  const end = damage === 2 ? 15 : damage ? 21 : 26;
  stroke(s, [...pt(10,2), ...pt(end,2)], fabric.hi, 2, 8, MAT.ORGANIC);
  stroke(s, [...pt(13,6), ...pt(end - 1,7)], fabric.md, 1, 8, MAT.ORGANIC);
  if (damage !== 2) {
    const outer = damage ? 19 : 24;
    stroke(s, [...pt(outer,1), ...pt(outer - 1,8)], edge.b, 4, 8);
    stroke(s, [...pt(outer - 1,1), ...pt(outer - 2,7)], edge.lt, 1, 8);
  }
  for (let j = 0; j < 4; j++) {
    const r = 11 + j * 5;
    if (r > end) break;
    stroke(s, [...pt(r,0), ...pt(r - 1, j === 0 ? 4 : 8)], spar.b, 1, 8);
  }
  stroke(s, [...pt(8,-1), ...pt(tip,-1)], light > 0 ? spar.lt : spar.hi, 1, 8);
  stroke(s, [...pt(8,-1), ...pt(8,2)], damage ? bronze.md : bronze.lt, 2, 8, metal);
}

function windTower(s, dormant) {
  const wood = dormant ? weathered : timber;
  const roofColor = dormant ? shale : tile;
  const metalColor = dormant ? shale : bronze;
  const plaster = dormant ? weathered : timber;
  // 石台、两边抵住塔身的木桩和铁箍。
  footing(s, 7, 80, 50, 13, shale);
  for (const d of [-1, 1]) {
    const x = 32 + d * 19;
    box(s, x - 4, 76, 9, 10, granite, 2);
    stroke(s, [x,77, 32 + d * 13,55], wood.dk, 7, 2);
    stroke(s, [x - 1,76, 31 + d * 13,55], d < 0 ? wood.lt : wood.b, 4, 2);
    s.rect(x - 4, 71, 8, 3, metalColor.md, 2, metal);
    s.rect(x - 3, 71, 5, 1, metalColor.lt, 2, metal);
  }
  face(s, [15,82, 22,30, 42,30, 49,82], wood.dk, 3);
  face(s, [17,80, 24,32, 39,32, 43,80], plaster.b, 3);
  face(s, [18,80, 24,32, 30,32, 27,80], plaster.lt, 3);
  face(s, [40,32, 46,80, 40,80, 37,32], plaster.md, 3);
  for (const d of [-1,1]) {
    s.line(32 + d * 10, 31, 32 + d * 15, 81, wood.md, 3, 0, 3);
    s.line(31 + d * 10, 32, 31 + d * 15, 79, d < 0 ? wood.hi : wood.lt, 3);
  }
  box(s, 19, 39, 26, 5, wood, 3);
  stroke(s, [20,54, 40,42], wood.md, 2, 3);
  stroke(s, [42,54, 23,42], wood.b, 2, 3);
  // 脊尖和轻翘的青瓦檐。
  s.line(32, 6, 32, 22, metalColor.b, 4, metal, 3);
  s.line(31, 5, 31, 17, metalColor.hi, 4, metal);
  if (!dormant) gem(s,32,8,3,gold,4,false);
  face(s,[13,34, 26,16, 37,16, 50,34, 47,39, 17,39], roofColor.dk, 4);
  face(s,[13,34, 26,16, 37,16, 50,34, 27,36], roofColor.b, 4);
  face(s,[13,34, 26,16, 31,16, 24,34], roofColor.lt, 4);
  for (const y of [34,59]) {
    const half = y === 34 ? 19 : 22;
    if (y === 59) {
      face(s, [10,59, 19,52, 44,52, 54,59, 47,62, 17,62], roofColor.b, 5);
      for (let i = -3; i <= 3; i++) {
        s.line(32 + i * 4,53,32 + i * 6,59,roofColor.lt,5);
      }
    }
    const ends = [32 - half, y - 3, 37 - half, y, 27 + half, y, 32 + half, y - 3];
    stroke(s, ends, roofColor.dk, 4, 5);
    stroke(s, ends.map(n => n - 1), metalColor.lt, 1, 5);
  }
  // 松木机房下层的铜绕组、观察窗与绝缘子。
  box(s, 21, 63, 22, 21, wood, 6);
  box(s, 23, 65, 18, 16, ink, 6);
  box(s, 26, 67, 12, 13, metalColor, 6, metal);
  for (let j = 0; j < 3; j++) {
    const y = 68 + j * 4;
    s.rect(25, y, 14, 3, dormant ? shale.md : '#ac5b38', 6, metal);
    s.rect(26, y, 9, 1, dormant ? shale.lt : '#f9bb72', 6, metal);
  }
  for (const x of [19,44]) {
    s.rect(x, 64, 3, 14, metalColor.md, 6, metal);
    s.rect(x, 66, 3, 5, dormant ? ink.b : jade.lt, 6, MAT.SPARKLE);
  }
  box(s, 20, 83, 24, 5, metalColor, 6, metal);
  box(s, 17, 88, 30, 5, granite, 6);
}

function windmill(frame, dormant = false) {
  return art(64, 96, s => {
    windTower(s, dormant);
    const start = dormant ? -0.71 : (frame - 0.5) * Math.PI / 8;
    for (let i = 0; i < 4; i++) {
      windSail(s, start + Math.PI * 0.5 * i, dormant ? [1,2,1,3][i] : 0);
    }
    const axis = dormant ? shale : bronze;
    s.disc(32,34,7,7,ink.md,9,metal);
    s.disc(31.5,33,6.5,6,axis.b,9,metal);
    stroke(s,[26,32, 28,29, 34,28, 36,30],axis.hi,2,9,metal);
    s.disc(32,33,4.5,4.5,ink.md,9,metal);
    gem(s,32,33,3,dormant ? shale : jade,10,false);
    if (dormant) {
      // 缺叶、坠落的帆骨、脱落的皮带与攀上基座的苔藓。
      s.curve(34,35,57,49,46,64,ink.md,10,0,2);
      stroke(s,[5,89, 18,79, 24,78],timber.dk,5,10);
      stroke(s,[5,88, 17,79, 24,77],weathered.lt,3,10);
      stroke(s,[5,85, 12,86, 19,90],weathered.b,3,10);
      stroke(s,[33,36, 30,42, 32,48],bronze.md,2,10);
      wallMoss(s,10,82,11);
      wallMoss(s,43,78,11);
      wallMoss(s,31,88,11);
    }
  }, 'building');
}

export function registerPortArt(bank) {
  const b = bank.buildings;
  for (let mask = 0; mask < 16; mask++) b['stone_wall_link_' + mask + 'a'] = stoneWall(mask);
  b.stone_wall = b.stone_wall_link_10a;
  for (let frame = 0; frame < 4; frame++) b['wind_gen_' + frame] = windmill(frame);
  b.wind_gen = b.wind_gen_0;
  b.wind_gen_dormant = windmill(0, true);
  b.grand_warehouse = house(true);
  b.bed_house = house(false);
  for (let f = 0; f < 2; f++) b['solar_bagua_' + f] = solar(f);
  b.solar_bagua = b.solar_bagua_0;
  for (let f = 0; f < 4; f++) b['surface_shipyard_' + f] = shipyard(f);
  b.surface_shipyard = b.surface_shipyard_0;
  b.planetary_dyson_relay = orbitalPlatform(false);
  b.orbital_elevator_base = orbitalPlatform(true);
  if (bank.shipModules) for (const id of Object.keys(liveries)) bank.shipModules['hull_' + id] = shipArt(id);
}
