// 山门月夜。按景深绘制固定画层，逐帧只合成流云、星灯和飞花。
import { createSurface } from './pixelKernel.js';

const W = 850, H = 480, MOON_X = 523, MOON_Y = 131, R = 71;
const TAU = Math.PI * 2;
const clamp = x => Math.max(0, Math.min(1, x));
const rgba = (r, g, b, a = 255) =>
  ((a << 24) | (b << 16) | (g << 8) | r) >>> 0;

function randomSource(seed) {
  return () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  };
}

function shade(a, b, t, alpha = 255) {
  t = clamp(t);
  return rgba(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t, alpha);
}

function halo(s, x, y, r, c, opacity) {
  for (let j = -r; j <= r; ++j) {
    for (let i = -r; i <= r; ++i) {
      const v = 1 - (i * i + j * j) / (r * r);
      const a = opacity * v * v;
      if (v > 0 && a >= 1) s.px(x + i, y + j, rgba(c[0], c[1], c[2], a));
    }
  }
}

// 折线两侧的山岩和枝干均在艺术像素网格上栅格化。
function polygon(s, points, col) {
  const rows = points.map(p => p[1]);
  for (let y = Math.max(0, Math.ceil(Math.min(...rows))); y <= Math.min(s.h - 1, Math.max(...rows)); y++) {
    const xs = [];
    for (let j = 0, k = points.length - 1; j < points.length; k = j++) {
      const [x0, y0] = points[k], [x1, y1] = points[j];
      if ((y0 > y) !== (y1 > y)) xs.push(Math.round(x0 + (x1 - x0) * (y - y0) / (y1 - y0)));
    }
    xs.sort((a, b) => a - b);
    for (let j = 0; j + 1 < xs.length; j += 2) s.rect(xs[j], y, xs[j + 1] - xs[j] + 1, 1, col);
  }
}

function sky(s, rng) {
  const high = [13, 27, 55], mid = [47, 105, 132], horizon = [250, 191, 149];
  for (let y = 0; y < H; y++) {
    const t = clamp(y / 158);
    const v = clamp((y - 144) / 130);
    const c = high.map((n, i) => n + (mid[i] - n) * t + (horizon[i] - mid[i]) * v);
    for (let x = 0; x < W; x++) {
      const d = Math.hypot(x - MOON_X, y - MOON_Y);
      const lit = Math.exp(-d * d / 30400);
      const shimmer = (rng() - 0.5) * 3;
      const shadow = 0.45 + 0.55 * clamp(x / 366);
      s.u32[y * W + x] = rgba(
        Math.min(255, (c[0] + lit * 164 + shimmer) * shadow),
        Math.min(255, (c[1] + lit * 117 + shimmer) * shadow),
        Math.min(255, (c[2] + lit * 67 + shimmer) * shadow)
      );
    }
  }
  for (let i = 0; i < 670; i++) {
    const x = rng() * W, y = rng() ** 1.6 * 182;
    const ink = rgba(244, 241, 207, 32 + rng() * 175);
    if (i % 21 === 2) {
      halo(s, x, y, 5, [83, 208, 255], 55);
      s.rect(x - 1, y, 3, 1, ink).rect(x, y - 1, 1, 3, ink);
    }
    s.px(x, y, ink);
  }
  for (let i = 0; i < 3; i++) {
    const radius = R + [11, 31, 35][i];
    for (let n = 0; n < 820; n++) {
      const a = n / 820 * TAU;
      if (i === 2 && n % 10) continue;
      const x = MOON_X + Math.cos(a) * radius, y = MOON_Y + Math.sin(a) * radius;
      s.px(x, y, ['#ffe4b675', '#ffdda747', '#fff3cfaa'][i]);
      if (i === 1 && !(n % 205)) {
        s.disc(x, y, 3, 3, '#ffe1a5').disc(x, y, 2, 2, '#845f50').px(x, y, '#fff9da');
      }
    }
  }
  halo(s, MOON_X, MOON_Y, R + 25, [255, 213, 123], 185);
  for (let y = -R; y <= R; y++) {
    const r = Math.round(Math.sqrt(R * R - y * y));
    s.rect(MOON_X - r, MOON_Y + y, r * 2 + 1, 1, shade([255, 253, 222], [255, 209, 133], (y / R + 1) / 2));
  }
  // 淡淡的月海，轮廓在云层后仍可读。
  for (let i = 0; i < 72; i++) {
    const a = rng() * TAU, r = rng() ** 0.4 * (R - 11);
    const x = MOON_X + r * Math.cos(a), y = MOON_Y + r * Math.sin(a);
    s.disc(x, y, rng() * 10 + 1, rng() * 5 + 1, '#dd945511');
  }
}

// 层叠云头的上沿受月光照亮，下沿拉长成雾带。
function cloud(s, rng, x, y, w, h, col, rim) {
  for (let i = 0; i < 17; i++) {
    const dx = (rng() - 0.5) * w;
    const r = (1 - Math.abs(dx) * 1.7 / w) * h * (0.42 + rng() * 0.7);
    const cy = y - r * 0.44 + rng() * h * 0.17;
    for (let j = -Math.floor(r); j < r * 0.8; j++) {
      const width = Math.round(Math.sqrt(r * r - j * j) * 1.87);
      s.rect(x + dx - width, cy + j, width * 2, 1, j < -r + 1.5 ? rim : col);
    }
  }
  for (let i = 0; i < 14; i++) {
    const width = (0.14 + rng() * 0.68) * w;
    s.rect(x - width / 2 + (rng() - 0.5) * w * 0.8, y + (rng() - 0.5) * h * 0.84, width, 1 + rng() * 2, i === 1 ? rim : col);
  }
}

function crags(s, rng, line, top, base, bottom, detail) {
  let index = 1, rough = 0;
  for (let x = line[0][0]; x <= line.at(-1)[0]; x++) {
    if (x > line[index][0]) index++;
    const [x0, y0] = line[index - 1], [x1, y1] = line[index];
    rough = rough * 0.8 + (rng() - 0.5) * detail;
    const y = Math.round(y0 + (x - x0) / (x1 - x0) * (y1 - y0) + rough);
    const fac = Math.sin(x * 0.33) + Math.sin(x * 0.76) * 0.45 + Math.sin(x * 0.083) * 1.7;
    const light = ((x0 > MOON_X) === (y1 < y0) ? 0.14 : 0) + fac * 0.055;
    for (let j = y; j <= bottom; j++) {
      const fade = (j - y) / Math.max(5, bottom - y);
      s.px(x, j, shade(top, base, fade + (light + 0.09 * rng()) * (1 - fade)));
    }
    if (light > 0.17) s.rect(x, y, 1, 1 + rng() * 5, '#ffe4bc44');
  }
}

// 主殿与远处山寺共用瓦当、斗拱和挑角，按景深减去小于一像素的细节。
function pavilion(s, x, y, half, levels, far = false) {
  const ink = far ? '#294655' : '#142339';
  const roof = far ? '#375967' : '#24465a';
  const lit = far ? '#a8896d' : '#efae6a';
  const wood = far ? '#4a4f59' : '#753b36';
  const lamp = far ? '#ffd292' : '#ffbf58';
  const pitch = Math.max(2, Math.round(half * 0.15));
  let floor = y;
  for (let i = 0; i < levels; i++) {
    const w = Math.round(half * (1 - 0.43 * i / levels));
    const rw = Math.round(w * 0.56), h = Math.round(w * 0.38);
    const eave = floor - h;
    const ridge = eave - Math.round(w * (i === levels - 1 ? 0.55 : 0.36));
    s.rect(x - rw, eave, 2 * rw + 1, h, ink);
    s.rect(x - rw + 1, eave + 1, rw + 1, h - 2, wood);
    for (let u = -rw + 2; u < rw - pitch + 2; u += pitch) {
      const gx = x + u, winW = pitch - 2;
      s.rect(gx, eave + 3, winW, h - 5, u > 0 ? '#ed7a31' : lamp);
      if (pitch >= 5) {
        s.rect(gx, eave + 3, winW, 2, '#e3742c');
        s.rect(gx, eave + 5, 1, h - 7, '#fff2b8');
        s.rect(gx, floor - 5, pitch, 1, wood);
        s.rect(gx + Math.floor(pitch / 2), eave + 3, 1, h - 5, '#843f27');
      }
      s.rect(gx - 1, eave + 1, 1, h, u < 0 ? '#c26437' : '#752e24');
    }
    const deck = Math.round(w * 0.74);
    s.rect(x - deck, floor, deck * 2 + 1, 3, ink);
    s.rect(x - deck, floor, deck + 2, 1, lit);
    for (let u = -deck; u <= deck; u += 4) s.rect(x + u, floor - 3, 1, 4, ink);
    s.rect(x - deck, floor - 2, deck * 2, 1, ink);
    for (let u = -w; u <= w; u++) {
      const v = Math.abs(u) / w;
      const a = Math.round(ridge + (eave - ridge) * (1 - (1 - v) ** 2) * 0.81 - w * v ** 6 * 0.16);
      const b = Math.round(eave - w * v ** 5 * 0.25);
      const edge = u < 0 && (v < 0.66 || u % 3 !== 0);
      s.rect(x + u, a, 1, b - a + 2, edge ? roof : ink);
      if (u % 3 === 0 && !far) s.rect(x + u, a, 1, b - a, u < 0 ? '#48727c' : '#2c4d60');
      s.px(x + u, a, edge ? lit : '#709095').px(x + u, b, v > 0.37 ? '#bc6d39' : lit);
      if (u % 3 === 0) s.px(x + u, b + 1, ink);
    }
    for (const side of [-1, 1]) {
      const tip = x + side * w, ty = Math.round(eave - w * 0.25);
      s.line(tip, ty, tip + side * 2, ty - 5, ink).px(tip + side * 2, ty - 5, lit);
      if (w > 22) {
        s.rect(tip - side * 4, ty + 1, 1, 7, ink);
        s.rect(tip - side * 4, ty + 8, 1, 3, '#d75a38');
        s.disc(tip - side * 4, ty + 7, 1.6, 2, lamp);
        halo(s, tip - side * 4, ty + 7, 7, [255, 121, 37], 95);
      }
    }
    if (i + 1 === levels) {
      s.rect(x - 1, ridge - pitch * 2, 3, pitch * 2 + 2, ink);
      s.rect(x, ridge - pitch * 4, 1, pitch * 4, lit);
      for (let j = 1; j <= 3; j++) s.rect(x - 2, ridge - pitch * j, 5, 1, ink);
      s.px(x, ridge - pitch * 4, '#fff4bf');
    }
    floor = eave - Math.round(w * 0.29);
  }
}

function pine(s, rng, x, y, h, dark, light) {
  const lean = h * (rng() - 0.6) * 0.38;
  s.line(x, y, x + lean, y - h, dark, { w: Math.max(1, h / 14) });
  for (let i = 0; i < 10; i++) {
    const reach = rng() * h * (0.36 - i * 0.027);
    const dy = h * (0.36 + i * 0.07);
    const end = x + (i % 2 ? -reach : reach) + lean * dy / h;
    s.line(x + lean * dy / h, y - dy + reach * 0.6, end, y - dy, dark);
    for (let j = 0; j < 5; j++) {
      const a = end + (rng() - 0.5) * h * 0.18, b = y - dy - rng() * 3;
      const w = 1 + h * 0.09 * rng();
      s.disc(a, b, w, 1 + w * 0.4, dark).rect(a - w, b - w * 0.4, w, 1, light);
    }
  }
}

function cliff(s, rng, ridge, floor, near = false) {
  const top = near ? [9, 23, 37] : [19, 43, 61], base = near ? [12, 24, 38] : [76, 127, 137];
  crags(s, rng, ridge, top, base, floor, near ? 4 : 2.5);
  for (let i = 1; i < ridge.length; i++) {
    const [x0, y0] = ridge[i - 1], [x1, y1] = ridge[i];
    for (let x = x0; x < x1; x += 1 + Math.floor(rng() * 4)) {
      const y = Math.round(y0 + (y1 - y0) * (x - x0) / (x1 - x0));
      const len = (floor - y) * rng() * 0.95;
      const w = 1 + Math.floor(rng() * 6);
      const edge = near ? '#35505788' : '#5a848888';
      polygon(s, [[x, y], [x + w, y], [x + w + 2, y + len * 0.45], [x - 3, y + len]],
        rng() > 0.62 ? edge : '#0c20364d');
      s.rect(x, y + 1, 1, len * 0.45, '#0b142555');
      if (rng() > 0.6) s.line(x, y + 3, x + w, y + len / 3, '#ccebd526');
      s.disc(x, y - 1, w * 1.6, 2 + rng() * 4, near ? '#122d35' : '#204454');
      s.rect(x - w, y - 3, w, 1, rng() < 0.16 ? '#cd8551' : '#598a7e');
    }
  }
}

function span(s, x, y, w, rise) {
  for (let i = 0; i <= w; i++) {
    const a = i / w * 2 - 1;
    const py = Math.round(y - rise * (1 - a * a));
    s.rect(x + i, py, 1, 3 + (a ** 8) * rise * 2, '#192f41');
    s.px(x + i, py, '#ebac66').px(x + i, py - 4, '#213145');
    if (i % 4 === 0) s.rect(x + i, py - 5, 1, 5, '#182c39');
    if (i % 20 === 0) {
      s.rect(x + i, py - 10, 1, 10, '#291d24');
      s.rect(x + i - 1, py - 11, 3, 4, '#ffb657');
      halo(s, x + i, py - 9, 6, [249, 136, 67], 130);
    }
  }
}

const FALLS = [[597, 266, 7], [607, 268, 3], [726, 237, 13], [743, 238, 4]];
function mountainRange(s, rng) {
  for (const [x, y, w, h] of [[80, 47, 184, 12], [275, 99, 239, 17], [746, 65, 199, 13], [439, 144, 132, 4], [640, 160, 180, 7], [330, 179, 237, 12]]) {
    cloud(s, rng, x, y, w, h, '#515d7957', '#eecd9e66');
  }
  crags(s, rng, [[0, 165], [224, 141], [308, 193], [371, 123], [382, 147], [398, 137], [419, 202], [463, 213], [476, 196], [498, 238], [571, 205], [590, 147], [602, 164], [649, 120], [672, 124], [701, 176], [757, 102], [850, 160]],
    [77, 95, 121], [251, 194, 156], 289, 3.8);
  for (const [x, y, w, h] of [[384, 179, 167, 8], [534, 221, 195, 10], [628, 202, 129, 5]]) {
    cloud(s, rng, x, y, w, h, '#ffcf9f39', '#ffe4ad83');
  }
  crags(s, rng, [[0, 183], [138, 103], [282, 192], [303, 158], [345, 204], [357, 168], [381, 207], [412, 257], [435, 203], [445, 218], [453, 213], [470, 242], [486, 238], [518, 289], [572, 237], [588, 251], [641, 182], [767, 213], [850, 141]],
    [32, 62, 86], [184, 194, 181], 315, 4.5);
  pavilion(s, 437, 206, 11, 3, true);
  for (let i = 0; i < 90; i++) {
    const x = 335 + rng() * 146, y = 254 + rng() * 48;
    s.rect(x, y, 1 + rng() * 3, 1, '#ffcc83');
  }
  cloud(s, rng, 385, 259, 229, 10, '#a4c7c34d', '#fce3b454');
  cloud(s, rng, 504, 290, 260, 7, '#f8d9ae68', '#fee5c282');
  // 江心的碎金从远处开始变宽，近岸倒影偏冷。
  for (let y = 313; y < H; y++) {
    const t = (y - 313) / 160;
    s.rect(0, y, W, 1, shade([144, 178, 175], [16, 56, 81], t * 1.38));
    for (let i = 0; i < 94; i++) {
      const x = 315 + rng() * 495;
      const light = Math.abs(x - 515 + t * 37) < rng() ** 1.6 * (25 + t * 93);
      s.rect(x, y, 1 + rng() * (4 + t * 15), 1, light ? (i % 4 === 0 ? '#fff2b8dc' : '#ffc37e8e') : (i % 2 ? '#19365129' : '#c1edeb20'));
    }
  }
  cliff(s, rng, [[0, 167], [228, 177], [287, 195], [326, 227], [342, 249], [378, 254], [395, 278], [419, 283], [427, 310], [468, 323]], 331);
  for (let i = 0; i < 14; i++) pine(s, rng, 311 + rng() * 74, 260, 14 + rng() * 44, '#193c50', '#628f8c');
  pavilion(s, 405, 286, 17, 2, true);
  pavilion(s, 369, 256, 23, 3, true);
  cliff(s, rng, [[511, 331], [539, 298], [551, 288], [586, 299], [590, 266], [608, 265], [624, 241], [659, 240], [686, 229], [703, 247], [714, 231], [763, 232], [790, 197], [850, 180]], 358);
  for (const [x, y, w] of FALLS) {
    for (let i = 0; i < w; i++) {
      s.rect(x + i, y, 1, 354 - y, i % 5 ? '#87c5c4aa' : '#d6eedacc');
      s.rect(x + i, y, 1, rng() * 42, '#faf1ca96');
    }
    s.disc(x + w / 2, 354, w + 7, 4, '#c9e7d283');
  }
  for (const [x, y, h] of [[580, 299, 39], [615, 254, 32], [619, 250, 51], [675, 244, 23], [690, 247, 41], [708, 251, 30], [748, 233, 38], [825, 224, 75], [543, 303, 18]]) {
    pine(s, rng, x, y, h, '#133446', '#4a8887');
  }
  span(s, 557, 295, 40, 11);
  span(s, 688, 240, 80, 17);
  pavilion(s, 778, 216, 29, 3);
  pavilion(s, 654, 239, 47, 5);
  pavilion(s, 704, 247, 28, 2);
  pavilion(s, 610, 263, 23, 1);
  pavilion(s, 566, 297, 18, 1);
  for (let i = 0; i < 23; ++i) {
    const x = 581 + i * 1.1, y = 295 - i * 1.32;
    s.rect(x, y, 10, 2, '#253946').rect(x, y, 8, 1, '#d28f5a');
    if (i % 5 === 0) s.rect(x - 1, y - 5, 1, 7, '#261f2b').rect(x - 1, y - 6, 2, 2, '#ffd892');
  }
  cloud(s, rng, 695, 323, 280, 16, '#7fc1c744', '#c7e7ce62');
  cloud(s, rng, 608, 360, 168, 7, '#a1c4c373', '#bfdedc44');
  cloud(s, rng, 372, 321, 161, 11, '#6aabae73', '#d3e3ca46');
}

function blossomBough(s, rng) {
  const ink = '#101528';
  const branches = [[870, 351, 765, 374, 652, 268], [835, 474, 823, 314, 731, 324],
    [775, 348, 731, 283, 657, 304], [811, 317, 780, 226, 755, 250],
    [871, 36, 766, 114, 721, 71], [768, 86, 758, 40, 684, 38], [827, 72, 797, 141, 745, 131]];
  for (const [x, y, a, b, ex, ey] of branches) {
    let ox = x, oy = y;
    for (let i = 1; i <= 47; i++) {
      const t = i / 47, u = 1 - t;
      const nx = u * u * x + 2 * u * t * a + t * t * ex + Math.sin(i * 0.5) * 2;
      const ny = u * u * y + 2 * u * t * b + t * t * ey;
      s.line(ox, oy, nx, ny, ink, { w: 1 + Math.round(u * 13) });
      if (i % 6 === 5) {
        const dx = 8 + rng() * 36, dy = (rng() - 0.73) * 49;
        s.curve(nx, ny, nx - 3, ny + dy, nx - dx, ny + dy, ink);
        for (let j = 0; j < 18; j++) {
          const px = nx - dx + (rng() - 0.5) * 35, py = ny + dy + (rng() - 0.5) * 17;
          const r = 1 + rng() * 5;
          s.disc(px, py, r * 1.36, r, ['#2e223b', '#642e47', '#883649', '#b74b50'][j % 4]);
          for (let k = 0; k < 6; k++) {
            const color = k === 0 ? '#ffbe86' : k === 1 ? '#f58b72' : '#d7585c';
            s.rect(px + (rng() - 0.74) * r * 3.4, py - rng() * r, 1 + rng() * 3, 1 + rng(), color);
          }
        }
      }
      ox = nx;
      oy = ny;
    }
  }
}

function foreground(s, rng) {
  cliff(s, rng, [[0, 277], [76, 270], [121, 334], [266, 336], [306, 394], [359, 385], [410, 400], [443, 390], [475, 397], [477, 425], [430, 465], [424, 480]], H, true);
  cliff(s, rng, [[532, 480], [568, 452], [608, 448], [686, 409], [726, 402], [762, 345], [850, 316]], H, true);
  for (let i = 0; i < 21; i++) pine(s, rng, 85 + i * 14, 395, 34 + rng() * 150, '#102536', '#204357');
  pine(s, rng, 763, 358, 146, '#0f2330', '#385569');
  pine(s, rng, 692, 414, 98, '#122932', '#587a78');
  blossomBough(s, rng);
  for (let i = 0; i < 780; i++) {
    const x = rng() * W, y = H - rng() * (12 + Math.abs(x - MOON_X) * 0.25);
    if (x > 419 && x < 590) continue;
    const dx = rng() * 9, dy = 4 + rng() * 19;
    s.line(x, y, x - dx, y - dy, i % 4 ? '#071825' : '#24444a');
    if (i % 5 === 1) s.rect(x - dx, y - dy, 2, 2, i % 3 === 1 ? '#db7747' : '#ffbc80');
  }
  // 崖上负剑人。背光的发髻、袍袖、剑鞘与两条绶带。
  const ink = '#111426', rim = '#ffca7f';
  s.disc(438, 354, 5, 7, ink).disc(438, 347, 3, 3, ink);
  s.line(434, 346, 443, 349, rim).px(443, 353, rim);
  s.line(432, 365, 425, 394, ink, { w: 4 }).line(438, 369, 442, 391, ink, { w: 4 });
  polygon(s, [[433, 357], [441, 358], [446, 364], [451, 378], [445, 380], [444, 388], [425, 391], [413, 386], [424, 373], [422, 375], [423, 366]], ink);
  polygon(s, [[434, 360], [442, 360], [448, 376], [441, 374], [443, 385], [420, 387], [428, 371], [425, 371]], '#427380');
  polygon(s, [[438, 360], [441, 361], [448, 376], [444, 376], [439, 366], [442, 384], [429, 386]], '#bcd5c5');
  s.line(441, 360, 449, 376, rim).line(441, 375, 444, 386, rim);
  for (let i = 0; i < 4; i++) s.curve(436 + i, 353, 431 + i, 367, 411 + i, 370 + i, ink);
  s.line(446, 353, 419, 385, ink, { w: 2 }).line(438, 359, 444, 364, rim);
  s.rect(428, 357, 13, 2, '#bc3927');
  for (let j = 0; j < 2; j++) {
    s.curve(432, 357 + j, 410, 344 + j, 401, 353 + j, '#d54938');
    s.curve(401, 353 + j, 393, 357, 377, 352, '#e15e42');
  }
  s.curve(431, 358, 409, 351, 394, 365, '#ab352b');
}

function buildScroll() {
  const rng = randomSource(32732);
  const art = createSurface(W, H);
  sky(art, rng);
  mountainRange(art, rng);
  const front = createSurface(W, H);
  foreground(front, rng);
  const fog = createSurface(280, 40);
  cloud(fog, rng, 140, 28, 167, 14, '#c2f3f329', '#fdefc233');
  const light = createSurface(17, 17);
  halo(light, 8, 8, 8, [255, 139, 54], 99);
  light.rect(7, 7, 3, 3, '#fb9941').rect(8, 7, 1, 2, '#fffad5');
  const petal = createSurface(5, 4);
  petal.line(0, 3, 3, 0, '#ec8671', { w: 2 }).line(0, 3, 3, 0, '#fec093');
  const ripple = createSurface(9, 1);
  ripple.rect(0, 0, 9, 1, '#fff6c8');
  return { art: art.toCanvas(), front: front.toCanvas(), fog: fog.toCanvas(), light: light.toCanvas(),
    petal: petal.toCanvas(), ripple: ripple.toCanvas(),
    specks: Array.from({ length: 76 }, () => [rng(), rng(), rng()]),
  };
}

export function createMountainScroll() {
  const scene = buildScroll();
  const frame = createSurface(W, H).toCanvas();
  const ctx = frame.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  let t = 0, since = 0, oldWidth = 0, oldHeight = 0;
  const reduce = globalThis.matchMedia?.('(prefers-reduced-motion: reduce)');
  return function drawScroll(renderer, dt, lowFx) {
    since += dt;
    const w = window.innerWidth, h = window.innerHeight;
    if (w === oldWidth && h === oldHeight && (reduce?.matches || since < (lowFx ? 1 / 12 : 1 / 30))) return false;
    if (oldWidth !== w || oldHeight !== h) renderer.resize();
    oldWidth = w;
    oldHeight = h;
    t += since;
    since = 0;
    ctx.drawImage(scene.art, 0, 0);
    for (let j = 0; j < 3; j++) {
      ctx.globalAlpha = 0.49;
      ctx.drawImage(scene.fog, Math.round(222 + j * 129 + Math.sin(t * 0.12 + j) * 54), [216, 289, 334][j]);
    }
    for (let i = 0; i < 49; i++) {
      const [a, b, c] = scene.specks[i];
      const [x, y, size] = FALLS[i % FALLS.length];
      ctx.globalAlpha = (Math.cos(t * 2 + a * 22) * 0.4 + 0.48) * 0.72;
      const py = (b + t * 0.7) % 1;
      ctx.drawImage(scene.ripple, Math.round(x + a * size), Math.round(y + (344 - y) * py), 1, 2 + Math.round(py * 8));
      ctx.drawImage(scene.ripple, Math.round(461 + a * 105), Math.round(316 + b * 132 + Math.sin(t + a * 9)), 2 + Math.round(c * 9), 1);
    }
    ctx.globalAlpha = 1;
    ctx.drawImage(scene.front, 0, 0);
    for (let i = 0; i < scene.specks.length; i++) {
      const [a, b, c] = scene.specks[i];
      const drifting = i < 33;
      const x = drifting ? 322 + a * 492 + 7 * Math.sin(t * 0.5 + c * TAU) : 838 - ((b * 468 + t * (18 + a * 17)) % 468);
      const y = drifting ? 478 - ((b * 268 + t * (3 + c * 10)) % 268) : (a * H + t * (9 + b * 15)) % H;
      ctx.globalAlpha = drifting ? clamp((y - 210) / 78) * (0.64 + Math.sin(t + b * 8) * 0.35) : 0.9;
      const size = drifting ? Math.round(5 + c * 12) : Math.round(2 + c * 3);
      ctx.drawImage(drifting ? scene.light : scene.petal, Math.round(x), Math.round(y + 7 * Math.sin(x * 0.05 + b * TAU)), size, size);
    }
    ctx.globalAlpha = 1;
    const out = renderer.ctx, cw = out.canvas.width, ch = out.canvas.height;
    const scale = Math.max(ch / H, Math.min(cw / W, ch / 407));
    // 窄屏向主殿取景，超宽屏把暗区留给左侧菜单。
    const dx = Math.round(Math.max(0, cw - W * scale) + Math.min(0, cw - W * scale) * 0.72);
    out.save();
    out.setTransform(1, 0, 0, 1, 0, 0);
    out.imageSmoothingEnabled = false;
    if (dx > 0) out.drawImage(frame, 0, 0, 1, H, 0, 0, dx, ch);
    out.drawImage(frame, dx, Math.round((ch - H * scale) * 0.44), Math.ceil(W * scale), Math.ceil(H * scale));
    out.restore();
    return true;
  };
}
