// 草坡与旧石道共用格顶点。相邻地块读取同一对端点，明暗斑块和石板都能跨过区块边界。
import { makeHdSprite, MAT } from './pixelKernel.js';
import { noiseSource, stroke } from './pixelCraft.js';

// 将低位的地块变化扩散到高位，防止顶点强度出现重复斜纹。
function vertex(h) {
  return Math.imul(h ^ (h >>> 15), 0x85ebca6b) >>> 31;
}

// 从西北开始，低四位依次表示西北、东北、西南、东南。高位只改变内部细节。
export function groundPattern(x, y, hash, nw, road = false) {
  const mask = vertex(nw) | (vertex(hash(x + 1, y)) << 1)
    | (vertex(hash(x, y + 1)) << 2) | (vertex(hash(x + 1, y + 1)) << 3);
  if (road) return mask | (nw & 16);
  const roll = (nw >>> 19) & 63;
  // 大片开阔地留给角色和设施，野花只在部分草丛露头。
  const cover = roll < 29 ? 0 : roll < 47 ? 1 : roll < 60 ? 2 : 3;
  return mask | (cover << 4);
}

const plant = MAT.ORGANIC;
const turf = ['#396450', '#406b50', '#467152', '#4b7753', '#507c52', '#588252', '#5e8650', '#688d51', '#749455'];
const cool = ['#315944', '#386b4d', '#49885d', '#69a068', '#92bb74'];
const fresh = ['#345d41', '#467442', '#669447', '#8bad54', '#aec967'];
const straw = ['#505e3a', '#718343', '#92a158', '#b9bb68', '#d8d288'];
const petals = [
  ['#855a48', '#d6975a', '#f1cb79'],
  ['#705764', '#c47b76', '#eda886'],
  ['#536481', '#8197bc', '#b8c7d3'],
  ['#736c46', '#b2b581', '#e4dda5'],
];

const smooth = t => t * t * (3 - 2 * t);
const mix = (a, b, t) => a + (b - a) * t;
const clamp = (n, min, max) => Math.max(min, Math.min(max, n));

// 沿边的控制点仅依赖该边两端的状态，向内时才混入独立的草坡起伏。
function groundField(v) {
  const nw = v & 1, ne = v >> 1 & 1, sw = v >> 2 & 1, se = v >> 3 & 1;
  const nodes = new Float32Array(81);
  const interior = noiseSource(74231 + v * 431);
  const north = noiseSource(329 + nw * 372 + ne * 547);
  const south = noiseSource(329 + sw * 372 + se * 547);
  const west = noiseSource(865 + nw * 256 + sw * 997);
  const east = noiseSource(865 + ne * 256 + se * 997);
  for (let j = 0; j <= 8; j++) {
    for (let i = 0; i <= 8; i++) {
      const u = smooth(i / 8), t = smooth(j / 8);
      const lit = mix(mix(nw, ne, u), mix(sw, se, u), t);
      const r = i === 0 ? west : i === 8 ? east : j === 0 ? north : j === 8 ? south : interior;
      const jitter = (i % 8 || j % 8) ? (r() - 0.5) * 2.8 : 0;
      nodes[j * 9 + i] = 2.25 + lit * 3.5 + jitter;
    }
  }
  return nodes;
}

function meadowBase(s, v) {
  const grid = groundField(v);
  const tones = new Uint8Array(4096);
  for (let y = 0; y < 64; y++) {
    const b = y * 8 / 63, j = Math.min(7, Math.floor(b)), t = smooth(b - j);
    for (let x = 0; x < 64; x++) {
      const a = x * 8 / 63, i = Math.min(7, Math.floor(a)), u = smooth(a - i);
      const n = j * 9 + i;
      const tone = Math.round(mix(mix(grid[n], grid[n + 1], u), mix(grid[n + 9], grid[n + 10], u), t));
      tones[y * 64 + x] = tone;
      s.px(x, y, turf[tone], 1, plant);
    }
  }
  return (x, y, d = 0) => turf[clamp(tones[y * 64 + x] + d, 0, turf.length - 1)];
}

// 叶束根部的影子投向右下，叶尖朝左上受光。斜叶宽短，抽穗时才加细梗。
function tuft(s, x, y, p, h, slant, seed) {
  s.disc(x + 1, y, h * 0.74, 1.55, p[0], 2, plant);
  const ys = y - Math.floor(h * 0.6);
  stroke(s, [x - 1,y, x - 2,ys + 2, x - 5,ys], p[1], 2, 3, plant);
  stroke(s, [x - 1,y - 2, x - 3,ys, x - 5,ys - 1], p[3], 1, 3, plant);
  stroke(s, [x + 1,y, x + 3,ys + 2, x + 5,ys + 1], p[2], 2, 3, plant);
  s.line(x + 2, ys + 1, x + 5, ys, p[3], 3, plant);
  stroke(s, [x,y - 1, x,ys, x + slant,y - h], p[2], 2, 3, plant);
  s.line(x - 1, ys + 1, x + slant - 1, y - h, p[3], 3, plant);
  if (seed) {
    s.line(x, y - h, x - 2, y - h - 3, p[3], 4, plant, 2);
    s.line(x - 2, y - h - 3, x - 3, y - h - 3, p[4], 4, plant);
  }
}

function clover(s, x, y, p) {
  s.disc(x + 1, y + 1, 5.4, 2, p[0], 2, plant);
  for (const [dx, dy] of [[0,-4],[-3,-1],[3,-1]]) {
    s.disc(x + dx, y + dy, 2.5, 2, p[1], 3, plant);
    s.disc(x + dx, y + dy - 1, 2.25, 1.6, p[2], 3, plant);
    s.rect(x + dx - 1, y + dy - 2, 2, 1, p[3], 3, plant);
  }
  s.rect(x - 1, y - 2, 2, 2, p[3], 3, plant);
}

function bloom(s, x, y, colors, h) {
  const top = y - h;
  s.line(x + 1, y, x, top, cool[0], 3, plant, 2);
  s.line(x - 1, y - 1, x - 3, y - 3, fresh[2], 3, plant, 2);
  s.line(x + 1, y - 2, x + 3, y - 4, cool[3], 3, plant, 2);
  s.rect(x - 2, top, 5, 3, colors[0], 4, plant);
  s.rect(x - 3, top - 1, 6, 2, colors[1], 4, plant);
  s.rect(x - 1, top - 3, 2, 5, colors[1], 4, plant);
  s.rect(x - 2, top - 2, 2, 2, colors[2], 4, plant);
  s.rect(x, top, 2, 1, '#dcaf57', 4, plant);
}

function meadow(s, v) {
  const cover = v >> 4;
  const color = meadowBase(s, v);
  const rnd = noiseSource(997 * v + 44313);
  const roll = n => Math.floor(rnd() * n);
  // 细节按团生长。每团只占几笔，避免均匀撒点和规则行列。
  for (let m = 0; m < 9 + cover * 2; m++) {
    const cx = 4 + roll(55), cy = 4 + roll(55);
    const d = rnd() < 0.45 ? -1 : 1;
    for (let i = 0; i < 4; i++) {
      const x = clamp(cx + roll(15) - 7, 2, 57), y = clamp(cy + roll(9) - 4, 3, 61);
      const w = 2 + roll(4);
      s.rect(x, y, w, 1 + roll(2), color(x, y, d), 1, plant);
      if (i === 0) s.rect(x + 1, y - 1, 2, 1, color(x, y, d * 2), 1, plant);
    }
  }
  const cx = 14 + roll(36), cy = 19 + roll(31);
  if (cover === 0) {
    if (v % 3 === 1) tuft(s, cx, cy, cool, 5, -1, false);
    return;
  }
  const p = (v & 3) === 0 ? cool : fresh;
  const n = cover === 1 ? 2 : 4;
  for (let i = 0; i < n; i++) {
    const x = clamp(cx + roll(33) - 16, 8, 55);
    const y = clamp(cy + roll(21) - 10, 15, 59);
    if (i === 1 && (v & 1)) clover(s, x, y, cool);
    else if (i === 2 && v % 3 === 1) tuft(s, x, y, straw, 9, 0, true);
    else tuft(s, x, y, i % 3 === 0 ? cool : p, 5 + roll(5), roll(5) - 2, false);
  }
  if (cover === 3) {
    const colors = petals[(v ^ (v >> 2)) & 3];
    bloom(s, cx - 6, cy + 2, colors, 7);
    bloom(s, cx + 2, cy, colors, 10);
    if (v & 2) bloom(s, cx + 7, cy + 6, colors, 6);
  }
}

// 青石毛边、迎光倒角、石面和背光石根分层。石板较草皮略暖，避免地面与机械钢甲同色。
const slabs = [
  ['#465655', '#5c6866', '#737d78', '#838a80', '#92998b'],
  ['#455254', '#566365', '#6b7776', '#7a8480', '#8d9690'],
  ['#505950', '#676d63', '#7e8273', '#8b8e7e', '#a1a18d'],
  ['#455452', '#59665e', '#6d7a6c', '#7b8876', '#8c9786'],
];
const mortar = '#415351';
const moss = ['#3f604d', '#56764d', '#6c8b56', '#93a561'];

// 跨边石缝的落点只取决于共享端点。内部石板有长短、错肩和轻微倾斜。
function pavements(v) {
  const n = v & 3, s = (v >> 2) & 3;
  const w = (v & 1) | ((v >> 1) & 2), e = (v >> 1 & 1) | ((v >> 2) & 2);
  const rnd = noiseSource(22189 + 1343 * v);
  const roll = max => Math.floor(rnd() * max);
  const edges = [[7,24,39,54], [10,22,40,55], [7,26,42,57], [9,25,38,54]];
  const times = [0,0,0,0];
  const bed = [];
  for (let j = 0; j < 4; j++) {
    const h = new Uint8Array(64);
    const bend = roll(5) - 2;
    for (let x = 0; x < 64; x++) {
      const u = x / 63;
      h[x] = Math.round(mix(edges[w][j], edges[e][j], smooth(u)) + bend * 4 * u * (1 - u));
    }
    bed.push(h);
  }
  const ends = [[12,42],[18,48],[11,33,51],[8,39]];
  const cuts = [
    ends[n], [21 + roll(9), 48 + roll(8)],
    v & 1 ? [10 + roll(7), 31 + roll(7), 52 + roll(5)] : [8 + roll(7), 34 + roll(7)],
    v & 4 ? [21 + roll(6), 47 + roll(8)] : [16 + roll(7), 41 + roll(10)], ends[s],
  ];
  const faceTones = [];
  for (let j = 0; j < 5; j++) {
    const colors = [], key = j === 0 ? n : s;
    for (let i = 0; i <= cuts[j].length; i++) {
      const left = i === 0, right = i === cuts[j].length;
      let tone;
      if (j === 0 || j === 4) {
        tone = left ? (key & 1) : right ? (key >> 1) : (key + i) % 4;
      } else {
        tone = left || right ? ((left ? w : e) + j) % 4 : roll(4);
      }
      colors.push(slabs[tone]);
    }
    faceTones.push(colors);
  }
  for (let j = 0; j < 4; j++) times[j] = roll(5) - 2;
  return { bed, cuts, faceTones, times };
}

function pavement(s, v) {
  const { bed, cuts, faceTones, times } = pavements(v);
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      let j = 0;
      while (j < 4 && y >= bed[j][x]) j++;
      const north = j === 0 ? -8 : bed[j-1][x];
      const south = j === 4 ? 72 : bed[j][x];
      const top = y - north, bottom = south - 1 - y;
      const tilt = j === 0 || j === 4 ? 0 : Math.round(times[j] * ((top + 0.5) / (south - north) - 0.5));
      const row = cuts[j];
      let i = 0;
      while (i < row.length && x >= row[i] + tilt) i++;
      const left = i === 0 ? 16 : x - row[i-1] - tilt;
      const right = i === row.length ? 16 : row[i] + tilt - x - 1;
      const p = faceTones[j][i];
      const corner = Math.min(left, right) + Math.min(top, bottom);
      let c = p[2];
      if (left === 0 || top === 0 || corner <= 2) c = mortar;
      else if (right === 0 || bottom === 0 || corner === 3) c = p[1];
      else if (top === 1 || left === 1) c = p[4];
      else if (top === 2 || left === 2 || (top === 3 && x > 3 && x < 60 && right >= 11)) c = p[3];
      s.px(x, y, c, j + 1, MAT.SOLID);
    }
  }
  const rnd = noiseSource(78599 + 1009 * v);
  const roll = max => Math.floor(rnd() * max);
  for (let m = 0; m < 6; m++) {
    const j = 1 + roll(3);
    const col = roll(cuts[j].length - 1) + 1;
    const l = cuts[j][col - 1], r = cuts[j][col];
    const x = l + 4 + roll(r - l - 11);
    const y = Math.floor((bed[j-1][x] + bed[j][x]) / 2);
    const p = faceTones[j][col];
    s.rect(x, y, 3 + roll(4), 1, p[3], 6);
    s.rect(x + 2, y - 1, 2, 1, p[3], 6);
  }
  if (v % 3 === 1) {
    const x = cuts[2][0], y = bed[1][x];
    stroke(s, [x,y, x + 5,y + 3, x + 5,y + 6, x + 9,y + 9], slabs[0][1], 1, 7);
    s.line(x + 5,y + 6,x + 9,y + 5,slabs[0][1],7);
  }
  // 接缝中的苔衣，偶见草茎和被风吹落的金叶。
  const count = v > 15 ? 3 : 1;
  for (let i = 0; i < count; i++) {
    const j = roll(4), row = cuts[j + 1];
    const x = row[roll(row.length)], y = bed[j][x];
    s.disc(x, y, 4.5, 1.6, moss[0], 8, plant);
    s.rect(x - 3, y - 1, 4, 2, moss[1], 8, plant);
    s.rect(x - 2, y - 2, 2, 1, moss[2], 8, plant);
    s.rect(x + 2, y, 3, 1, moss[2], 8, plant);
    if (v % 5 === 0 && i === 0) {
      s.line(x, y, x - 1, y - 4, moss[2], 8, plant, 2);
      s.line(x, y - 1, x + 3, y - 3, moss[3], 8, plant);
    }
  }
  if (v % 7 === 1) {
    const x = 14 + roll(30), y = 14 + roll(34);
    s.line(x, y, x + 4, y - 2, '#645f49', 9, plant, 3);
    s.line(x - 1, y - 1, x + 4, y - 3, '#af8950', 9, plant, 2);
    s.line(x, y - 2, x + 3, y - 4, '#c8a660', 9, plant);
  }
}

export function registerMeadowArt(bank) {
  if (!bank?.tiles || typeof document === 'undefined') return;
  for (let v = 0; v < 64; v++) {
    bank.tiles[`grass_${v}`] = makeHdSprite(64, 64, 32, 32, s => meadow(s, v), { profile: 'tile' });
  }
  for (let v = 0; v < 32; v++) {
    bank.tiles[`courtyard_${v}`] = makeHdSprite(64, 64, 32, 32, s => pavement(s, v), { profile: 'tile' });
  }
  bank.tiles.courtyard = bank.tiles.stone_path = bank.tiles.path = bank.tiles.courtyard_0;
}
