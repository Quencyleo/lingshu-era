// 《灵枢纪元》高空 3D 可旋转立体星球大地图渲染与交互引擎
// 100% 零外部依赖 · 512×256 三维球面无缝等距柱状像素贴图烘焙 · 预计算单位球 LUT 极速正交投影（< 3ms / 60~120 FPS）
// 支持 360° 惯性拖拽旋转、滚轮平滑缩放、晨昏线与夜面万家灯火、自转像素云层、大气边缘辉光、大圆航路商队与全据点拾取。

import { INITIAL_SETTLEMENTS, FACTIONS } from './config.js';

export const DEG2RAD = Math.PI / 180;
export const RAD2DEG = 180 / Math.PI;
export const PLANET_TEX_W = 512;
export const PLANET_TEX_H = 256;
export const PLANET_RADIUS_KM = 6371;

const TWO_PI = Math.PI * 2;
const HALF_PI = Math.PI * 0.5;
const INV_TWO_PI = 1 / TWO_PI;

// 预计算八分圆 atan(t) -> 512 像素经度偏移查找表（每 45° = 64 像素，彻底消除热循环多项式！）
const ATAN_LUT_LEN = 512;
const ATAN_COL_LUT = new Uint8Array(ATAN_LUT_LEN + 1);
for (let i = 0; i <= ATAN_LUT_LEN; i++) {
  ATAN_COL_LUT[i] = Math.round((Math.atan(i / ATAN_LUT_LEN) / TWO_PI) * PLANET_TEX_W);
}

// 预计算 wy∈[-1, 1] -> 512×256 贴图行号 iv∈[0, 255] 的 2049 项查找表（彻底消除热循环内 Math.sqrt/asin！）
const ASIN_ROW_LUT_LEN = 2048;
const ASIN_ROW_LUT = new Uint8Array(ASIN_ROW_LUT_LEN + 1);
for (let i = 0; i <= ASIN_ROW_LUT_LEN; i++) {
  const wy = (i / ASIN_ROW_LUT_LEN) * 2 - 1;
  const latRad = Math.asin(wy < -1 ? -1 : (wy > 1 ? 1 : wy));
  let iv = Math.floor((0.5 - latRad / Math.PI) * PLANET_TEX_H);
  if (iv < 0) iv = 0;
  else if (iv >= PLANET_TEX_H) iv = PLANET_TEX_H - 1;
  ASIN_ROW_LUT[i] = iv;
}

// 预计算浑天仪经纬网格的单位球三维顶点（渲染期纯矩阵乘，0 次 Math.sin/cos！）
const GRATICULE_RINGS = (() => {
  const rings = [];
  const pushRing = (pts, isEquator) => {
    const arr = new Float32Array(pts.length * 3);
    for (let i = 0; i < pts.length; i++) {
      arr[i * 3] = pts[i].x;
      arr[i * 3 + 1] = pts[i].y;
      arr[i * 3 + 2] = pts[i].z;
    }
    rings.push({ verts: arr, count: pts.length, isEquator });
  };
  for (let lat = -60; lat <= 60; lat += 30) {
    const pts = [];
    const lr = lat * DEG2RAD;
    const cl = Math.cos(lr);
    const sl = Math.sin(lr);
    for (let lon = -180; lon <= 180; lon += 15) {
      const r = lon * DEG2RAD;
      pts.push({ x: cl * Math.sin(r), y: sl, z: cl * Math.cos(r) });
    }
    pushRing(pts, lat === 0);
  }
  for (let lon = -180; lon < 180; lon += 45) {
    const pts = [];
    const r = lon * DEG2RAD;
    const sr = Math.sin(r);
    const cr = Math.cos(r);
    for (let lat = -80; lat <= 80; lat += 10) {
      const lr = lat * DEG2RAD;
      const cl = Math.cos(lr);
      pts.push({ x: cl * sr, y: Math.sin(lr), z: cl * cr });
    }
    pushRing(pts, false);
  }
  return rings;
})();

// 地貌枚举（用于纹理烘焙、表面悬停温度/生态与距离查询）
export const GLOBE_BIOMES = Object.freeze({
  DEEP_OCEAN: 0,
  OCEAN: 1,
  COAST: 2,
  BEACH: 3,
  PLAINS: 4,
  FOREST: 5,
  BAMBOO_VALLEY: 6,
  SAVANNA: 7,
  DESERT: 8,
  HIGHLAND: 9,
  MOUNTAIN: 10,
  SNOW_PEAK: 11,
  TUNDRA: 12,
  POLAR_ICE: 13,
  BADLANDS: 14,
  RIVER: 15,
});

const BIOME_META = Object.freeze([
  { id: 'deep_ocean',    name: '沧溟深海',   isLand: false, baseTemp: 6,   color: '#1b4568', specialty: '玄海灵潮' },
  { id: 'ocean',         name: '碧波灵海',   isLand: false, baseTemp: 14,  color: '#255f88', specialty: '深海灵鱼' },
  { id: 'coast',         name: '浅海珊瑚礁', isLand: false, baseTemp: 19,  color: '#3c89ad', specialty: '海盐与珍珠' },
  { id: 'beach',         name: '金沙海岸',   isLand: true,  baseTemp: 23,  color: '#d8c28d', specialty: '灵沙与贝玉' },
  { id: 'plains',        name: '青云沃野',   isLand: true,  baseTemp: 21,  color: '#679a56', specialty: '灵稻与牧草' },
  { id: 'forest',        name: '翡翠林海',   isLand: true,  baseTemp: 17,  color: '#487942', specialty: '古松与灵芝' },
  { id: 'bamboo_valley', name: '墨竹灵谷',   isLand: true,  baseTemp: 19,  color: '#568d54', specialty: '青冥翠竹与灵茶' },
  { id: 'savanna',       name: '暖阳疏原',   isLand: true,  baseTemp: 27,  color: '#b4a259', specialty: '异兽牧群' },
  { id: 'desert',        name: '赤炎大漠',   isLand: true,  baseTemp: 35,  color: '#d4b073', specialty: '赤铜与熔核砂' },
  { id: 'highland',      name: '青石丘陵',   isLand: true,  baseTemp: 13,  color: '#7f8c5c', specialty: '玄铁矿脉' },
  { id: 'mountain',      name: '连绵崇山',   isLand: true,  baseTemp: 4,   color: '#827c72', specialty: '花岗岩与灵晶' },
  { id: 'snow_peak',     name: '昆仑雪峰',   isLand: true,  baseTemp: -10, color: '#e6eef3', specialty: '玄冰髓与晶脉' },
  { id: 'tundra',        name: '北境冻原',   isLand: true,  baseTemp: -6,  color: '#9db4b2', specialty: '寒铁与冰莲' },
  { id: 'polar_ice',     name: '极地冰盖',   isLand: true,  baseTemp: -24, color: '#ddebf2', specialty: '太阴玄冰' },
  { id: 'badlands',      name: '赤煞荒原',   isLand: true,  baseTemp: 24,  color: '#755b52', specialty: '黑曜石与残骸' },
  { id: 'river',         name: '大川灵河',   isLand: false, baseTemp: 18,  color: '#3f92b8', specialty: '灵泉锦鲤' },
]);

const PASS_GLOBE_OFFSETS = Object.freeze([
  { id: 'pass_north', passKey: 'north', name: '北关·听雪关', dLon: 0,    dLat: 7.4,  specialty: '北境防线' },
  { id: 'pass_south', passKey: 'south', name: '南关·渡云关', dLon: 0,    dLat: -7.2, specialty: '南疆商道' },
  { id: 'pass_west',  passKey: 'west',  name: '西关·铸岳关', dLon: -8.6, dLat: 0.4,  specialty: '西岭矿道' },
  { id: 'pass_east',  passKey: 'east',  name: '东关·归墟关', dLon: 8.6,  dLat: -0.3, specialty: '东海隘口' },
]);

const DEFAULT_ANCIENT_RUINS = Object.freeze([
  { id: 'ruin_kunlun',    name: '昆仑古剑冢',   lon: -48,  lat: 48,  specialty: '上古剑意残碑' },
  { id: 'ruin_penglai',   name: '蓬莱沉没仙港', lon: 68,   lat: 16,  specialty: '旧世灵能残舰' },
  { id: 'ruin_xitian',    name: '西漠机械禅塔', lon: -112, lat: 14,  specialty: '量子舍利遗芯' },
  { id: 'ruin_nanming',   name: '南溟归墟祭坛', lon: 124,  lat: -28, specialty: '沧溟古兽遗骨' },
  { id: 'ruin_beiji',     name: '极北星枢观测站', lon: 158, lat: 60, specialty: '星图坐标碑' },
  { id: 'ruin_chidao',    name: '赤道方舟残骸', lon: -155, lat: -14, specialty: '星舰合金核心' },
]);

// ============================================================================
//  快速数学与无缝 3D 球面噪声工具
// ============================================================================

function clamp(v, lo, hi) {
  return v < lo ? lo : (v > hi ? hi : v);
}

export function wrapLon(lonDeg) {
  if (!Number.isFinite(lonDeg)) return 0;
  let a = ((lonDeg + 180) % 360 + 360) % 360 - 180;
  if (a === -180 && lonDeg > 0) a = 180;
  return a;
}

export function clampLat(latDeg) {
  if (!Number.isFinite(latDeg)) return 0;
  return clamp(latDeg, -85, 85);
}

function shortestLonDelta(fromDeg, toDeg) {
  let d = ((toDeg - fromDeg + 540) % 360) - 180;
  return d;
}

function packABGR(r, g, b, a = 255) {
  return ((a & 255) << 24) | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255);
}

function hash3i(ix, iy, iz, seed) {
  let n = Math.imul(ix | 0, 374761393)
    + Math.imul(iy | 0, 668265263)
    + Math.imul(iz | 0, 2147483647)
    + Math.imul(seed | 0, 1597334677);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) * 2.3283064365386963e-10; // [0, 1)
}

function valueNoise3D(x, y, z, seed) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = x - ix;
  const fy = y - iy;
  const fz = z - iz;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const uz = fz * fz * (3 - 2 * fz);

  const n000 = hash3i(ix,     iy,     iz,     seed);
  const n100 = hash3i(ix + 1, iy,     iz,     seed);
  const n010 = hash3i(ix,     iy + 1, iz,     seed);
  const n110 = hash3i(ix + 1, iy + 1, iz,     seed);
  const n001 = hash3i(ix,     iy,     iz + 1, seed);
  const n101 = hash3i(ix + 1, iy,     iz + 1, seed);
  const n011 = hash3i(ix,     iy + 1, iz + 1, seed);
  const n111 = hash3i(ix + 1, iy + 1, iz + 1, seed);

  const x00 = n000 + (n100 - n000) * ux;
  const x10 = n010 + (n110 - n010) * ux;
  const x01 = n001 + (n101 - n001) * ux;
  const x11 = n011 + (n111 - n011) * ux;
  const y0 = x00 + (x10 - x00) * uy;
  const y1 = x01 + (x11 - x01) * uy;
  return y0 + (y1 - y0) * uz;
}

function fbm3D(x, y, z, seed, octaves = 5) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let freq = 1;
  for (let o = 0; o < octaves; o++) {
    sum += valueNoise3D(x * freq, y * freq, z * freq, seed + o * 1013) * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.03;
  }
  return sum / norm;
}

function ridged3D(x, y, z, seed, octaves = 4) {
  let sum = 0;
  let amp = 0.5;
  let norm = 0;
  let freq = 1;
  for (let o = 0; o < octaves; o++) {
    const n = valueNoise3D(x * freq, y * freq, z * freq, seed + o * 2029);
    const r = 1 - Math.abs(n * 2 - 1);
    sum += r * r * amp;
    norm += amp;
    amp *= 0.5;
    freq *= 2.07;
  }
  return sum / norm;
}

function isPlainObject(v) {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

// ============================================================================
//  经纬度球面投影与大圆航路公共工具（导出）
// ============================================================================

/**
 * 经纬度（度）转单位球右手笛卡尔坐标（+Z 朝本初子午线 0°，+X 朝东经 90°，+Y 朝北极）。
 */
export function lonLatToCartesian(lonDeg, latDeg) {
  const lon = (Number(lonDeg) || 0) * DEG2RAD;
  const lat = clamp(Number(latDeg) || 0, -90, 90) * DEG2RAD;
  const cosLat = Math.cos(lat);
  return {
    x: cosLat * Math.sin(lon),
    y: Math.sin(lat),
    z: cosLat * Math.cos(lon),
  };
}

/**
 * 单位球笛卡尔坐标转经纬度（度）。
 */
export function cartesianToLonLat(x, y, z) {
  const len = Math.hypot(x, y, z) || 1;
  const ny = clamp(y / len, -1, 1);
  return {
    lon: Math.atan2(x / len, z / len) * RAD2DEG,
    lat: Math.asin(ny) * RAD2DEG,
  };
}

/**
 * 正交球面投影：将球面 (lonDeg, latDeg) 投影到屏幕坐标 (x, y)，并给出深度 z 与前半球可见性。
 * @param {number} altitude 可选海拔抬升比例（如 0.04 表示离地表 4% 半径高度的航线弧顶）
 */
export function projectLonLat(lonDeg, latDeg, viewLonDeg, viewLatDeg, cx, cy, radius, altitude = 0) {
  const dLon = ((Number(lonDeg) || 0) - (Number(viewLonDeg) || 0)) * DEG2RAD;
  const lat = clamp(Number(latDeg) || 0, -90, 90) * DEG2RAD;
  const vLat = clamp(Number(viewLatDeg) || 0, -89.9, 89.9) * DEG2RAD;

  const sinLat = Math.sin(lat);
  const cosLat = Math.cos(lat);
  const sinVLat = Math.sin(vLat);
  const cosVLat = Math.cos(vLat);
  const sinDLon = Math.sin(dLon);
  const cosDLon = Math.cos(dLon);

  const rx = cosLat * sinDLon;
  const ry = sinLat * cosVLat - cosLat * cosDLon * sinVLat;
  const rz = sinLat * sinVLat + cosLat * cosDLon * cosVLat;

  const scaleR = radius * (1 + (Number(altitude) || 0));
  const horizonLimit = altitude > 0 ? -Math.sqrt(Math.max(0, 1 - 1 / ((1 + altitude) * (1 + altitude)))) : 0;
  const visible = rz >= horizonLimit;
  const horizonAlpha = rz <= horizonLimit ? 0 : clamp((rz - horizonLimit) / 0.22, 0, 1);

  return {
    x: cx + rx * scaleR,
    y: cy - ry * scaleR,
    z: rz,
    depth: rz,
    visible,
    horizonAlpha,
  };
}

/**
 * 屏幕坐标逆投影回球面经纬度（点击/悬停任意地球表面拾取）。
 */
export function unprojectScreenPoint(sx, sy, viewLonDeg, viewLatDeg, cx, cy, radius) {
  if (!(radius > 0)) return { inside: false, lon: 0, lat: 0, x: 0, y: 0, z: 0 };
  const nx = (sx - cx) / radius;
  const ny = (cy - sy) / radius; // 屏幕 Y 向下，球面北极 Y 向上
  const r2 = nx * nx + ny * ny;
  if (r2 > 1) {
    return { inside: false, lon: 0, lat: 0, x: nx, y: ny, z: 0 };
  }
  const nz = Math.sqrt(Math.max(0, 1 - r2));

  const vLon = (Number(viewLonDeg) || 0) * DEG2RAD;
  const vLat = clamp(Number(viewLatDeg) || 0, -89.9, 89.9) * DEG2RAD;
  const sinVLat = Math.sin(vLat);
  const cosVLat = Math.cos(vLat);
  const sinVLon = Math.sin(vLon);
  const cosVLon = Math.cos(vLon);

  // 先绕 X 轴旋转 +vLat（把观察中心抬到纬度 vLat）
  const y1 = ny * cosVLat + nz * sinVLat;
  const z1 = -ny * sinVLat + nz * cosVLat;
  // 再绕 Y 轴旋转 +vLon（把本初子午线旋至经度 vLon）
  const wx = nx * cosVLon + z1 * sinVLon;
  const wy = y1;
  const wz = -nx * sinVLon + z1 * cosVLon;

  const { lon, lat } = cartesianToLonLat(wx, wy, wz);
  return { inside: true, lon: wrapLon(lon), lat: clamp(lat, -90, 90), x: wx, y: wy, z: wz };
}

/**
 * 球面大圆距离（Haversine，单位 km）。
 */
export function greatCircleDistanceKm(lon1, lat1, lon2, lat2, planetRadiusKm = PLANET_RADIUS_KM) {
  const p1 = (Number(lat1) || 0) * DEG2RAD;
  const p2 = (Number(lat2) || 0) * DEG2RAD;
  const dp = p2 - p1;
  const dl = ((Number(lon2) || 0) - (Number(lon1) || 0)) * DEG2RAD;
  const a = Math.sin(dp * 0.5) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl * 0.5) ** 2;
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(Math.max(0, 1 - a)));
  return planetRadiusKm * c;
}

/**
 * 沿两经纬度间的球面大圆测地线均匀采样（供商队轨迹与势力航路绘制）。
 */
export function sampleGreatCircle(lon1, lat1, lon2, lat2, segments = 24) {
  const n = Math.max(2, Math.min(96, segments | 0));
  const a = lonLatToCartesian(lon1, lat1);
  const b = lonLatToCartesian(lon2, lat2);
  const dot = clamp(a.x * b.x + a.y * b.y + a.z * b.z, -1, 1);
  const omega = Math.acos(dot);
  const out = [];

  if (omega < 1e-5) {
    for (let i = 0; i <= n; i++) {
      out.push({ lon: wrapLon(lon1), lat: clamp(lat1, -90, 90), t: i / n });
    }
    return out;
  }

  const invSin = 1 / Math.sin(omega);
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const w0 = Math.sin((1 - t) * omega) * invSin;
    const w1 = Math.sin(t * omega) * invSin;
    const x = a.x * w0 + b.x * w1;
    const y = a.y * w0 + b.y * w1;
    const z = a.z * w0 + b.z * w1;
    const ll = cartesianToLonLat(x, y, z);
    out.push({ lon: wrapLon(ll.lon), lat: ll.lat, t, x, y, z });
  }
  return out;
}

/**
 * 将九州 2D 城池/星域节点坐标确定性映射到星球经纬度 (lon, lat)。
 * 本宗位于北纬 24°、东经 0° 的温带沃土核心，6 大势力城池错落环布整个大陆板块。
 */
export function mapSettlementToLonLat(node, index = 0, total = 7) {
  if (node && Number.isFinite(Number(node.lon)) && Number.isFinite(Number(node.lat))) {
    return { lon: wrapLon(Number(node.lon)), lat: clampLat(Number(node.lat)) };
  }
  if (node && node.id === 'capital') {
    return { lon: 0, lat: 24 };
  }
  const nx = Number(node?.x);
  const ny = Number(node?.y);
  if (Number.isFinite(nx) && Number.isFinite(ny)) {
    // 传统九州图范围为 x∈[0,620], y∈[0,560]，本宗约 (260, 280)
    const lon = wrapLon((nx - 260) * 0.28);
    const lat = clampLat(24 - (ny - 280) * 0.24);
    return { lon, lat };
  }
  // 兜底环形分布
  const angle = (index / Math.max(1, total)) * TWO_PI;
  return {
    lon: wrapLon(Math.cos(angle) * 65),
    lat: clampLat(Math.sin(angle) * 42 + 8),
  };
}

// ============================================================================
//  512×256 确定性三维球面无缝星球贴图烘焙（纯 TypedArray，支持浏览器与 Node）
// ============================================================================

export function bakePlanetTexture(seed = 2026, landAnchors = [], opts = {}) {
  const W = opts.width || PLANET_TEX_W;
  const H = opts.height || PLANET_TEX_H;
  const s = (Math.floor(Number(seed)) || 2026) >>> 0;

  const albedoU32 = new Uint32Array(W * H);
  const biomeIds = new Uint8Array(W * H);
  const elevation = new Uint8Array(W * H);
  const nightLights = new Uint8Array(W * H);
  const clouds = new Uint8Array(W * H);

  // 预计算各城池/宗门在单位球上的地貌塑形锚点与夜面灯火核（精准将各城置于契合的温润河谷/丘陵/大漠，绝不堆成雪顶！）
  const anchors = [];
  if (Array.isArray(landAnchors)) {
    for (let i = 0; i < landAnchors.length; i++) {
      const a = landAnchors[i];
      if (!a || !Number.isFinite(a.lon) || !Number.isFinite(a.lat)) continue;
      const p = lonLatToCartesian(a.lon, a.lat);
      const isLush = a.kind === 'capital' || a.faction === 'merchant' || a.id === 'qingyun';
      const isHighland = a.faction === 'sword' || a.faction === 'mojia' || a.faction === 'tianting';
      const targetH = a.targetH ?? (isLush ? 0.565 : (isHighland ? 0.675 : 0.58));
      anchors.push({
        x: p.x,
        y: p.y,
        z: p.z,
        targetH,
        blendStrength: a.blendStrength ?? (a.kind === 'capital' ? 0.88 : (a.kind === 'settlement' ? 0.82 : 0.52)),
        radiusCos: Math.cos((a.radiusDeg ?? (a.kind === 'capital' ? 18 : 13)) * DEG2RAD),
        lightStrength: a.lightStrength ?? (a.kind === 'capital' ? 1.0 : (a.kind === 'settlement' ? 0.85 : 0.20)),
        lightRadiusCos: Math.cos((a.lightRadiusDeg ?? (a.kind === 'capital' ? 5.2 : 3.8)) * DEG2RAD),
        lush: isLush,
        badlands: a.faction === 'undead',
        arid: a.faction === 'corp',
      });
    }
  }

  // 预计算像素行纬度三角函数（仅 256 次）
  const rowSinLat = new Float32Array(H);
  const rowCosLat = new Float32Array(H);
  const rowAbsLat = new Float32Array(H);
  for (let iy = 0; iy < H; iy++) {
    const lat = (0.5 - (iy + 0.5) / H) * Math.PI; // 北极 +π/2 -> 南极 -π/2
    rowSinLat[iy] = Math.sin(lat);
    rowCosLat[iy] = Math.cos(lat);
    rowAbsLat[iy] = Math.abs(lat) / HALF_PI; // 0 赤道 -> 1 极点
  }
  const colSinLon = new Float32Array(W);
  const colCosLon = new Float32Array(W);
  for (let ix = 0; ix < W; ix++) {
    const lon = ((ix + 0.5) / W - 0.5) * TWO_PI; // -π -> +π
    colSinLon[ix] = Math.sin(lon);
    colCosLon[ix] = Math.cos(lon);
  }

  const seaLevel = 0.465;

  for (let iy = 0; iy < H; iy++) {
    const sy = rowSinLat[iy];
    const cosLat = rowCosLat[iy];
    const absLat = rowAbsLat[iy];
    const rowOff = iy * W;

    for (let ix = 0; ix < W; ix++) {
      const sx = cosLat * colSinLon[ix];
      const sz = cosLat * colCosLon[ix];
      const idx = rowOff + ix;

      // 1) 3D 球面大陆板块 + 山脉脊线 + 湿度场（100% 跨 ±180° 与两极无缝！）
      const cont = fbm3D(sx * 1.95 + 11.3, sy * 1.95 - 4.7, sz * 1.95 + 7.1, s, 5);
      const detail = fbm3D(sx * 6.4 - 3.1, sy * 6.4 + 9.2, sz * 6.4 - 5.4, s + 911, 3);
      const ridge = ridged3D(sx * 3.8 + 2.4, sy * 3.8 + 6.1, sz * 3.8 - 8.2, s + 4099, 4);
      const moist = fbm3D(sx * 2.7 - 8.5, sy * 2.7 + 3.3, sz * 2.7 + 12.1, s + 7919, 4);
      const riverBand = Math.abs(fbm3D(sx * 4.5 + 1.2, sy * 4.5 - 7.8, sz * 4.5 + 3.6, s + 13331, 3) - 0.5);

      let h = cont * 0.78 + detail * 0.14 + ridge * 0.15 - 0.05;

      // 锚点大陆塑形（平滑将海洋托起为大陆、将过高雪峰压平为肥沃盆地/丘陵）& 夜面灯火
      let badlandInfluence = 0;
      let aridInfluence = 0;
      let lushInfluence = 0;
      let lightVal = 0;
      for (let a = 0; a < anchors.length; a++) {
        const an = anchors[a];
        const dot = sx * an.x + sy * an.y + sz * an.z;
        if (dot > an.radiusCos) {
          const t = (dot - an.radiusCos) / (1 - an.radiusCos);
          const smooth = t * t * (3 - 2 * t);
          const w = smooth * an.blendStrength;
          h = h * (1 - w) + an.targetH * w;
          if (an.lush && smooth > lushInfluence) lushInfluence = smooth;
          if (an.badlands && smooth > badlandInfluence) badlandInfluence = smooth;
          if (an.arid && smooth > aridInfluence) aridInfluence = smooth;
        }
        if (an.lightStrength > 0 && dot > an.lightRadiusCos) {
          const lt = (dot - an.lightRadiusCos) / (1 - an.lightRadiusCos);
          const twinkleNoise = hash3i(ix, iy, a + 17, s + 5153);
          const urban = lt * lt * an.lightStrength * (lt > 0.52 ? 1.0 : (twinkleNoise > 0.56 ? 0.78 : 0.08));
          if (urban > lightVal) lightVal = urban;
        }
      }
      const effMoist = lushInfluence > 0.15
        ? Math.max(moist, 0.54 + lushInfluence * 0.14)
        : (aridInfluence > 0.25 ? Math.min(moist, 0.34) : moist);

      // 2) 云层（带纬向信风拉伸的 3D 球面云带）
      const cloudN = fbm3D(sx * 2.6 + 19.4, sy * 4.2 - 11.2, sz * 2.6 + 5.8, s + 22111, 4);
      const cloudMask = clamp((cloudN - 0.54) / 0.24, 0, 1);
      clouds[idx] = Math.round(cloudMask * 255);

      // 3) 地貌分类 + 温暖明快田园像素调色板（含微妙像素颗粒与海岸层次）
      const micro = (hash3i(ix, iy, 3, s + 311) - 0.5) * 14;
      const polarThreshold = 0.76 - detail * 0.14;
      let bId = GLOBE_BIOMES.OCEAN;
      let r = 36;
      let g = 95;
      let b = 136;

      const elevNorm = clamp((h - seaLevel) / (1 - seaLevel), 0, 1);
      elevation[idx] = h <= seaLevel ? 0 : Math.min(255, Math.max(1, Math.round(elevNorm * 255)));

      if (absLat > polarThreshold + 0.08) {
        // 南北极地冰盖
        bId = GLOBE_BIOMES.POLAR_ICE;
        const iceTone = detail * 18;
        r = 216 + iceTone;
        g = 232 + iceTone * 0.9;
        b = 242 + iceTone * 0.5;
        elevation[idx] = Math.max(elevation[idx], 22);
      } else if (h <= seaLevel) {
        // 海洋（深海 -> 碧波 -> 浅海珊瑚礁 + 细微水平像素波纹）
        const depth = (seaLevel - h) / seaLevel;
        const wave = ((ix + ((iy & 1) ? 3 : 0)) & 7) === 0 && detail > 0.52 ? 9 : 0;
        if (depth < 0.09) {
          bId = GLOBE_BIOMES.COAST;
          r = 56 + wave + micro * 0.35;
          g = 138 + wave + micro * 0.4;
          b = 172 + wave + micro * 0.35;
        } else if (depth < 0.26) {
          bId = GLOBE_BIOMES.OCEAN;
          r = 35 + wave * 0.7 + micro * 0.25;
          g = 96 + wave * 0.8 + micro * 0.3;
          b = 138 + wave * 0.7 + micro * 0.3;
        } else {
          bId = GLOBE_BIOMES.DEEP_OCEAN;
          r = 24 + micro * 0.2;
          g = 67 + micro * 0.25;
          b = 104 + micro * 0.25;
        }
        lightVal = 0; // 海面无城市灯火
      } else {
        // 陆地：河流切割 -> 极地冻原 -> 高山雪峰 -> 温带林海/田园/沙漠/荒原
        const isRiver = riverBand < 0.0115 && elevNorm > 0.03 && elevNorm < 0.46 && effMoist > 0.38 && absLat < 0.68 && lushInfluence < 0.72;
        if (isRiver) {
          bId = GLOBE_BIOMES.RIVER;
          r = 62 + micro * 0.3;
          g = 148 + micro * 0.35;
          b = 186 + micro * 0.35;
        } else if (elevNorm > 0.76 || (elevNorm > 0.60 && absLat > 0.54)) {
          bId = GLOBE_BIOMES.SNOW_PEAK;
          r = 224 + micro * 0.5;
          g = 234 + micro * 0.5;
          b = 240 + micro * 0.4;
        } else if (elevNorm > 0.52 || (ridge > 0.74 && elevNorm > 0.32 && lushInfluence < 0.35)) {
          bId = GLOBE_BIOMES.MOUNTAIN;
          const rockShade = elevNorm * 26;
          r = 118 + rockShade + micro * 0.7;
          g = 112 + rockShade * 0.95 + micro * 0.7;
          b = 104 + rockShade * 0.9 + micro * 0.6;
        } else if (absLat > polarThreshold - 0.04) {
          bId = GLOBE_BIOMES.TUNDRA;
          r = 152 + micro * 0.6;
          g = 178 + micro * 0.6;
          b = 174 + micro * 0.5;
        } else if (elevNorm < 0.045) {
          bId = GLOBE_BIOMES.BEACH;
          r = 216 + micro * 0.5;
          g = 194 + micro * 0.5;
          b = 141 + micro * 0.5;
        } else if (badlandInfluence > 0.42) {
          bId = GLOBE_BIOMES.BADLANDS;
          r = 118 + micro * 0.6;
          g = 88 + micro * 0.5;
          b = 80 + micro * 0.5;
        } else if ((absLat < 0.27 && effMoist < 0.44) || aridInfluence > 0.45) {
          bId = GLOBE_BIOMES.DESERT;
          r = 212 + micro * 0.65;
          g = 176 + micro * 0.6;
          b = 115 + micro * 0.55;
        } else if (absLat < 0.36 && effMoist < 0.52 && lushInfluence < 0.3) {
          bId = GLOBE_BIOMES.SAVANNA;
          r = 176 + micro * 0.6;
          g = 162 + micro * 0.6;
          b = 88 + micro * 0.5;
        } else if (elevNorm > 0.36) {
          bId = GLOBE_BIOMES.HIGHLAND;
          r = 122 + micro * 0.65;
          g = 138 + micro * 0.65;
          b = 90 + micro * 0.55;
        } else if (effMoist > 0.62 && lushInfluence < 0.55) {
          bId = GLOBE_BIOMES.FOREST;
          r = 70 + micro * 0.55;
          g = 122 + micro * 0.65;
          b = 64 + micro * 0.5;
        } else if (effMoist > 0.51 && absLat < 0.48) {
          bId = GLOBE_BIOMES.BAMBOO_VALLEY;
          r = 84 + micro * 0.55;
          g = 144 + micro * 0.65;
          b = 82 + micro * 0.5;
        } else {
          // 温暖明快春日田园绿（与 v3.3.1 青云谷一脉相承！）
          bId = GLOBE_BIOMES.PLAINS;
          r = 100 + micro * 0.6;
          g = 152 + micro * 0.65;
          b = 84 + micro * 0.55;
        }

        // 山坡微浮雕阴影（沿西向太阳斜率提亮/压暗，增强立体像素地貌质感！）
        const hill = (ridge - 0.45) * 18;
        r += hill;
        g += hill * 0.95;
        b += hill * 0.85;
      }

      biomeIds[idx] = bId;
      albedoU32[idx] = packABGR(
        clamp(Math.round(r), 0, 255),
        clamp(Math.round(g), 0, 255),
        clamp(Math.round(b), 0, 255),
        255,
      );
      nightLights[idx] = Math.min(255, Math.round(clamp(lightVal, 0, 1) * 255));
    }
  }

  // 在浏览器环境同步生成一张可直览的 512×256 等距柱状画布（便于调试或缩略图复用）
  let canvas = null;
  if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
    try {
      canvas = document.createElement('canvas');
      canvas.width = W;
      canvas.height = H;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        const img = ctx.createImageData(W, H);
        new Uint32Array(img.data.buffer).set(albedoU32);
        ctx.putImageData(img, 0, 0);
      }
    } catch (_) {
      canvas = null;
    }
  }

  return {
    width: W,
    height: H,
    seed: s,
    albedoU32,
    biomeIds,
    elevation,
    nightLights,
    clouds,
    canvas,
  };
}

/**
 * 查询烘焙星球指定经纬度的地貌、温度与海拔信息。
 */
export function samplePlanetBiome(baked, lonDeg, latDeg) {
  if (!baked || !baked.biomeIds) {
    return { biomeId: 'plains', biomeName: '青云沃野', tempC: 20, elevation: 120, isLand: true, color: '#679a56', specialty: '灵稻与牧草' };
  }
  const W = baked.width || PLANET_TEX_W;
  const H = baked.height || PLANET_TEX_H;
  const lon = wrapLon(lonDeg);
  const lat = clamp(Number(latDeg) || 0, -90, 90);
  const ix = Math.floor(((lon + 180) / 360) * W) & (W - 1);
  const iy = clamp(Math.floor(((90 - lat) / 180) * H), 0, H - 1);
  const idx = iy * W + ix;
  const bCode = baked.biomeIds[idx] || 0;
  const elevRaw = baked.elevation[idx] || 0;
  const meta = BIOME_META[bCode] || BIOME_META[GLOBE_BIOMES.PLAINS];
  const latCool = Math.abs(lat) * 0.34;
  const elevCool = (elevRaw / 255) * 22;
  const tempC = Math.round(meta.baseTemp + 10 - latCool - elevCool);
  return {
    biomeCode: bCode,
    biomeId: meta.id,
    biomeName: meta.name,
    tempC,
    elevation: Math.round(elevRaw * 24), // 米
    isLand: meta.isLand,
    color: meta.color,
    specialty: meta.specialty,
  };
}

// ============================================================================
//  预计算单位球像素查找表（LUT）：每帧仅扫描圆盘内有效像素，零 Math.sqrt/alloc
// ============================================================================

function buildSphereLut(size) {
  const s = Math.max(64, Math.min(320, size | 0));
  const half = s * 0.5;
  const invR = 1 / (half - 1.2);

  // 先计数圆盘内像素数
  let count = 0;
  for (let py = 0; py < s; py++) {
    const ny = (half - (py + 0.5)) * invR;
    const ny2 = ny * ny;
    for (let px = 0; px < s; px++) {
      const nx = ((px + 0.5) - half) * invR;
      if (nx * nx + ny2 <= 1.0) count++;
    }
  }

  const pixelIdx = new Int32Array(count);
  const nxArr = new Float32Array(count);
  const nyArr = new Float32Array(count);
  const nzArr = new Float32Array(count);
  const rimArr = new Float32Array(count);

  let k = 0;
  for (let py = 0; py < s; py++) {
    const ny = (half - (py + 0.5)) * invR;
    const ny2 = ny * ny;
    const rowOff = py * s;
    for (let px = 0; px < s; px++) {
      const nx = ((px + 0.5) - half) * invR;
      const r2 = nx * nx + ny2;
      if (r2 <= 1.0) {
        const nz = Math.sqrt(Math.max(0, 1.0 - r2));
        pixelIdx[k] = rowOff + px;
        nxArr[k] = nx;
        nyArr[k] = ny;
        nzArr[k] = nz;
        const invZ = 1 - nz;
        rimArr[k] = invZ * invZ * Math.sqrt(invZ); // 平滑大气边缘菲涅尔因子
        k++;
      }
    }
  }

  return { size: s, count, pixelIdx, nxArr, nyArr, nzArr, rimArr };
}

// ============================================================================
//  PlanetGlobeView：高空 3D 可旋转立体星球视图主类
// ============================================================================

export class PlanetGlobeView {
  constructor(opts = {}) {
    this.canvas = null;
    this.ctx = null;
    this.game = null;

    this.width = Math.max(240, Number(opts.width) || 620);
    this.height = Math.max(240, Number(opts.height) || 560);
    this.dpr = 1;
    this.cx = this.width * 0.5;
    this.cy = this.height * 0.5;
    this.baseRadius = Math.min(this.width, this.height) * 0.39;

    // 相机旋转角（度）与惯性速度
    this.viewLon = 0;
    this.viewLat = 24;
    this.velLon = 0;
    this.velLat = 0;
    this.zoom = 1.0;
    this.minZoom = Number(opts.minZoom) || 0.72;
    this.maxZoom = Number(opts.maxZoom) || 2.35;

    // 自动平滑对焦目标
    this._focusTarget = null;
    this.autoRotateSpeed = opts.autoRotateSpeed !== undefined ? Number(opts.autoRotateSpeed) : 2.2; // 度/秒（未交互时柔和自转，拖拽后暂停片刻）
    this._idleTimer = 0;
    this._elapsed = 0;
    this.cloudAngle = 0;
    this.showGrid = opts.showGrid !== false;
    this.showClouds = opts.showClouds !== false;
    this.showDayNight = opts.showDayNight !== false;

    // 像素球离屏缓冲（152×152 高清像素球 + 双 LUT 查找表实现 < 2ms 极致 60~120 FPS！）
    this.sphereRes = Math.max(120, Math.min(256, Number(opts.sphereRes) || 152));
    this._lut = buildSphereLut(this.sphereRes);
    this._sphereCanvas = null;
    this._sphereCtx = null;
    this._sphereImageData = null;
    this._sphereU32 = null;
    this._textWidthCache = new Map();

    // 预烘焙大气外发光贴图（尺寸变化时重建一次，运行期 0 次 createRadialGradient！）
    this._haloCanvas = null;
    this._haloRadius = 0;

    // 烘焙星球 512×256 贴图
    this.seed = null;
    this.baked = null;

    // 星空粒子（固定数组，零 GC）
    this._stars = [];

    // 同步后的实时地标、航路与商队
    this.markers = [];
    this._projectedMarkers = [];
    this.arcs = [];
    this.selectedMarkerId = null;
    this.hoveredMarker = null;
    this.hoveredSurface = null;
    this._pointerX = -1;
    this._pointerY = -1;
    this._homeLon = 0;
    this._homeLat = 24;

    // 指针交互状态
    this._dragging = false;
    this._dragMoved = false;
    this._dragStartX = 0;
    this._dragStartY = 0;
    this._lastDragX = 0;
    this._lastDragY = 0;
    this._lastDragTime = 0;
    this._unbindPointer = null;

    // 性能统计
    this._frameCount = 0;
    this._lastRenderMs = 0;
    this._avgRenderMs = 0;
    this._maxRenderMs = 0;
    this._destroyed = false;
  }

  /**
   * 初始化 3D 星球渲染引擎并按世界种子一次性烘焙 512×256 无缝球面贴图。
   */
  init(canvas, game = null) {
    this._destroyed = false;
    this.canvas = canvas || null;
    this.ctx = (canvas && typeof canvas.getContext === 'function') ? canvas.getContext('2d') : null;
    this.game = game || null;

    if (canvas && Number(canvas.width) > 0 && Number(canvas.height) > 0) {
      this.setSize(canvas.width, canvas.height, 1);
    } else {
      this.setSize(this.width, this.height, 1);
    }

    this._ensureSphereBuffer();
    this._ensureHaloBuffer(this.getCurrentRadius());
    this._buildStars(140, this._extractSeed(game));
    this.syncWorldData(game);
    this._ensureBakedPlanet(this._extractSeed(game));
    this.focusLonLat(this._homeLon, this._homeLat, { instant: true });
    return this;
  }

  _extractSeed(game) {
    const raw = game?.worlds?.surface?.seed ?? game?.seed ?? game?.worldSeed ?? 2026;
    return (Math.floor(Number(raw)) || 2026) >>> 0;
  }

  _ensureSphereBuffer() {
    const s = this.sphereRes;
    if (this._sphereU32 && this._sphereU32.length === s * s) return;

    if (typeof document !== 'undefined' && typeof document.createElement === 'function') {
      try {
        const c = document.createElement('canvas');
        c.width = s;
        c.height = s;
        const ctx = c.getContext('2d');
        if (ctx) {
          const img = ctx.createImageData(s, s);
          this._sphereCanvas = c;
          this._sphereCtx = ctx;
          this._sphereImageData = img;
          this._sphereU32 = new Uint32Array(img.data.buffer);
          return;
        }
      } catch (_) {}
    }
    // 无 DOM（Node 基准测试）模式：纯内存 Uint32Array 缓冲区
    this._sphereCanvas = null;
    this._sphereCtx = null;
    this._sphereImageData = null;
    this._sphereU32 = new Uint32Array(s * s);
  }

  _ensureHaloBuffer(radius) {
    const r = Math.max(40, Math.round(radius));
    if (this._haloCanvas && Math.abs(this._haloRadius - r) <= 2) return;
    if (typeof document === 'undefined' || typeof document.createElement !== 'function') return;

    const pad = Math.round(r * 0.28);
    const size = (r + pad) * 2;
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');
    if (!ctx) return;

    const mid = size * 0.5;
    const grad = ctx.createRadialGradient(mid, mid, r * 0.88, mid, mid, r + pad);
    grad.addColorStop(0.0, 'rgba(96, 198, 255, 0.34)');
    grad.addColorStop(0.32, 'rgba(72, 174, 248, 0.20)');
    grad.addColorStop(0.68, 'rgba(56, 130, 224, 0.06)');
    grad.addColorStop(1.0, 'rgba(30, 80, 180, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    this._haloCanvas = c;
    this._haloRadius = r;
  }

  _buildStars(count, seed) {
    this._stars.length = 0;
    let st = (seed ^ 0x9e3779b9) >>> 0;
    const rand = () => {
      st = (Math.imul(st, 1664525) + 1013904223) >>> 0;
      return st / 4294967296;
    };
    const tints = ['#e2eeff', '#fff4d6', '#cfe8ff', '#ffdca8', '#dbeafe'];
    for (let i = 0; i < count; i++) {
      this._stars.push({
        u: rand(),
        v: rand(),
        size: rand() > 0.82 ? 2 : 1,
        phase: rand() * TWO_PI,
        speed: 0.9 + rand() * 2.1,
        alpha: 0.28 + rand() * 0.56,
        color: tints[i % tints.length],
      });
    }
  }

  _ensureBakedPlanet(seed) {
    if (this.baked && this.seed === seed) return;
    this.seed = seed;
    const anchors = this.markers
      .filter((m) => m.kind === 'capital' || m.kind === 'settlement' || m.kind === 'ruin')
      .map((m) => ({
        id: m.id,
        lon: m.lon,
        lat: m.lat,
        kind: m.kind,
        faction: m.faction,
        radiusDeg: m.kind === 'capital' ? 20 : (m.kind === 'settlement' ? 14 : 8),
        lightStrength: m.kind === 'capital' ? 1.0 : (m.kind === 'settlement' ? clamp((m.pop || 240) / 420, 0.45, 1.0) : 0.15),
      }));
    this.baked = bakePlanetTexture(seed, anchors);
  }

  /**
   * 调整视图尺寸与画布分辨率。
   */
  setSize(w, h, dpr = 1) {
    const nw = Math.max(200, Math.floor(Number(w) || this.width || 620));
    const nh = Math.max(200, Math.floor(Number(h) || this.height || 560));
    const safeDpr = clamp(Number(dpr) || 1, 1, 2);

    this.width = nw;
    this.height = nh;
    this.dpr = safeDpr;
    this.cx = nw * 0.5;
    this.cy = nh * 0.5;
    this.baseRadius = Math.min(nw, nh) * 0.385;

    if (this.canvas) {
      const targetW = Math.round(nw * safeDpr);
      const targetH = Math.round(nh * safeDpr);
      if (this.canvas.width !== targetW) this.canvas.width = targetW;
      if (this.canvas.height !== targetH) this.canvas.height = targetH;
    }
    return this;
  }

  getCurrentRadius() {
    return this.baseRadius * this.zoom;
  }

  setZoom(nextZoom) {
    this.zoom = clamp(Number(nextZoom) || 1, this.minZoom, this.maxZoom);
    return this.zoom;
  }

  /**
   * 平滑旋转镜头对准指定经纬度（最短跨 ±180° 路径）；传 `{ instant: true }` 则立即落位。
   */
  focusLonLat(lonDeg, latDeg, opts = {}) {
    const tLon = wrapLon(lonDeg);
    const tLat = clampLat(latDeg);
    const tZoom = opts.zoom !== undefined ? clamp(Number(opts.zoom), this.minZoom, this.maxZoom) : null;
    this.velLon = 0;
    this.velLat = 0;
    this._idleTimer = 0;

    if (opts.instant) {
      this.viewLon = tLon;
      this.viewLat = tLat;
      if (tZoom !== null) this.zoom = tZoom;
      this._focusTarget = null;
      return;
    }
    this._focusTarget = { lon: tLon, lat: tLat, zoom: tZoom };
  }

  focusMarker(markerId, opts = {}) {
    const m = this.markers.find((x) => x.id === markerId);
    if (!m) return false;
    this.selectedMarkerId = m.id;
    this.focusLonLat(m.lon, m.lat, opts);
    return true;
  }

  /**
   * 从实时 `game` 状态同步宗门、6 大势力城池、四大关隘、古遗迹与商队/战线大圆航路。
   */
  syncWorldData(game) {
    this.game = game || this.game;
    const g = this.game;
    const markers = [];
    const arcs = [];

    // 1) 城池与宗门（优先取实时 game.settlements，缺省回退 config.js INITIAL_SETTLEMENTS）
    const rawSettlements = (Array.isArray(g?.settlements) && g.settlements.length > 0)
      ? g.settlements.filter(isPlainObject)
      : INITIAL_SETTLEMENTS;

    let homeLon = 0;
    let homeLat = 24;
    const markerById = new Map();

    for (let i = 0; i < rawSettlements.length; i++) {
      const st = rawSettlements[i];
      const ll = mapSettlementToLonLat(st, i, rawSettlements.length);
      const isCapital = st.id === 'capital' || (i === 0 && st.faction === 'player');
      if (isCapital) {
        homeLon = ll.lon;
        homeLat = ll.lat;
      }
      const fMeta = FACTIONS[st.faction] || null;
      const name = isCapital ? (g?.sectName || st.name || '太初本宗') : (st.name || '无名城池');
      const m = {
        id: String(st.id || `settlement_${i}`),
        kind: isCapital ? 'capital' : 'settlement',
        name,
        faction: st.faction || 'neutral',
        factionName: st.faction === 'player' ? (g?.sectName || '我方宗门') : (fMeta?.name || st.factionName || '独立势力'),
        color: st.faction === 'player' ? '#38f9d7' : (st.color || fMeta?.color || '#e9c46a'),
        lon: ll.lon,
        lat: ll.lat,
        pop: Number(st.pop) || 120,
        garrison: Number(st.garrison) || 12,
        relation: Number.isFinite(Number(st.relation)) ? Number(st.relation) : (st.faction === 'player' ? 100 : 0),
        specialty: st.specialty || '灵脉资源',
        hitRadius: isCapital ? 17 : 13,
        rawNode: st,
      };
      markers.push(m);
      markerById.set(m.id, m);
    }

    this._homeLon = homeLon;
    this._homeLat = homeLat;

    // 2) 四大关隘（环绕本宗盆地四方）
    const worldPasses = g?.worlds?.surface?.passes;
    for (let i = 0; i < PASS_GLOBE_OFFSETS.length; i++) {
      const po = PASS_GLOBE_OFFSETS[i];
      const passObj = isPlainObject(worldPasses) ? worldPasses[po.passKey] : null;
      markers.push({
        id: po.id,
        kind: 'pass',
        name: passObj?.name || po.name,
        faction: 'player',
        factionName: g?.sectName || '宗门关隘',
        color: '#86efac',
        lon: wrapLon(homeLon + po.dLon),
        lat: clampLat(homeLat + po.dLat),
        relation: 100,
        specialty: po.specialty,
        hitRadius: 9,
        rawNode: passObj || po,
      });
    }

    // 3) 古遗迹 / 全球奇观探索点
    const worldLandmarks = Array.isArray(g?.worlds?.surface?.landmarks)
      ? g.worlds.surface.landmarks.filter(isPlainObject)
      : [];
    if (worldLandmarks.length > 0) {
      const spawnX = Number(g.worlds.surface.spawnX) || 44;
      const spawnY = Number(g.worlds.surface.spawnY) || 44;
      for (let i = 0; i < Math.min(worldLandmarks.length, 7); i++) {
        const lm = worldLandmarks[i];
        const dx = (Number(lm.tx ?? lm.x) || spawnX) - spawnX;
        const dy = (Number(lm.ty ?? lm.y) || spawnY) - spawnY;
        markers.push({
          id: `landmark_${lm.id || i}`,
          kind: 'ruin',
          name: lm.name || '上古奇观',
          faction: 'neutral',
          factionName: '天地奇观',
          color: '#f5d0fe',
          lon: wrapLon(homeLon + clamp(dx * 0.48, -32, 32)),
          lat: clampLat(homeLat - clamp(dy * 0.42, -26, 26)),
          relation: 0,
          specialty: lm.desc || '太古灵脉遗迹',
          hitRadius: 10,
          rawNode: lm,
        });
      }
    }
    for (let i = 0; i < DEFAULT_ANCIENT_RUINS.length; i++) {
      const ru = DEFAULT_ANCIENT_RUINS[i];
      markers.push({
        id: ru.id,
        kind: 'ruin',
        name: ru.name,
        faction: 'neutral',
        factionName: '上古遗迹',
        color: '#c4b5fd',
        lon: ru.lon,
        lat: ru.lat,
        relation: 0,
        specialty: ru.specialty,
        hitRadius: 10,
        rawNode: ru,
      });
    }

    // 4) 大圆航路与商队/远征轨迹
    const capitalMarker = markers.find((m) => m.kind === 'capital') || markers[0];
    if (capitalMarker) {
      for (let i = 0; i < markers.length; i++) {
        const m = markers[i];
        if (m.kind !== 'settlement') continue;
        if (m.faction === 'player' || m.relation >= 15) {
          arcs.push({
            id: `trade_${m.id}`,
            kind: 'trade',
            fromLon: capitalMarker.lon,
            fromLat: capitalMarker.lat,
            toLon: m.lon,
            toLat: m.lat,
            color: m.faction === 'player' ? '#38f9d7' : '#e2b458',
            label: m.faction === 'player' ? '宗门灵脉航线' : `商贸航路 · ${m.name}`,
            speed: 0.08 + (i % 3) * 0.025,
            phase: (i * 0.27) % 1,
            altitude: 0.055,
            points: sampleGreatCircle(capitalMarker.lon, capitalMarker.lat, m.lon, m.lat, 24),
          });
        } else if (m.relation <= -45) {
          arcs.push({
            id: `threat_${m.id}`,
            kind: 'war',
            fromLon: m.lon,
            fromLat: m.lat,
            toLon: capitalMarker.lon,
            toLat: capitalMarker.lat,
            color: '#ef4444',
            label: `敌对动向 · ${m.name}`,
            speed: 0.06,
            phase: (i * 0.41) % 1,
            altitude: 0.045,
            points: sampleGreatCircle(m.lon, m.lat, capitalMarker.lon, capitalMarker.lat, 20),
          });
        }
      }
    }

    // 若存在实时活跃商队或远征队列（game.caravans / game.visitingCaravan / game.expeditions），追加实体商队高亮弧线
    if (Array.isArray(g?.caravans)) {
      for (let i = 0; i < g.caravans.length; i++) {
        const cv = g.caravans[i];
        if (!isPlainObject(cv)) continue;
        const fromM = markerById.get(cv.fromId) || capitalMarker;
        const toM = markerById.get(cv.toId) || markers[1];
        if (!fromM || !toM) continue;
        arcs.push({
          id: `caravan_${cv.id || i}`,
          kind: 'caravan',
          fromLon: fromM.lon,
          fromLat: fromM.lat,
          toLon: toM.lon,
          toLat: toM.lat,
          color: '#fde047',
          label: cv.name || '行进商队',
          progress: Number.isFinite(Number(cv.progress)) ? clamp(Number(cv.progress), 0, 1) : null,
          speed: 0.12,
          phase: (i * 0.33) % 1,
          altitude: 0.07,
          points: sampleGreatCircle(fromM.lon, fromM.lat, toM.lon, toM.lat, 24),
        });
      }
    } else if (isPlainObject(g?.visitingCaravan) && g.visitingCaravan.active && capitalMarker) {
      const qy = markerById.get('qingyun') || markers.find((m) => m.kind === 'settlement');
      if (qy) {
        arcs.push({
          id: 'visiting_caravan',
          kind: 'caravan',
          fromLon: qy.lon,
          fromLat: qy.lat,
          toLon: capitalMarker.lon,
          toLat: capitalMarker.lat,
          color: '#fde047',
          label: g.visitingCaravan.factionName || '来访商队',
          speed: 0.14,
          phase: 0.35,
          altitude: 0.075,
          points: sampleGreatCircle(qy.lon, qy.lat, capitalMarker.lon, capitalMarker.lat, 24),
        });
      }
    }

    this.markers = markers;
    this.arcs = arcs;
  }

  /**
   * 命中检测：优先拾取前半球可见的宗门/势力城池/关隘/遗迹标记，其次逆投影拾取球面任意经纬度地貌。
   */
  hitTest(mx, my) {
    const radius = this.getCurrentRadius();
    const x = Number(mx);
    const y = Number(my);
    if (!Number.isFinite(x) || !Number.isFinite(y)) {
      return { hit: false, kind: 'space', marker: null };
    }

    // 1) 优先按最近深度/屏幕距离匹配前半球可见标记
    let bestMarker = null;
    let bestProj = null;
    let bestScore = Infinity;

    for (let i = 0; i < this.markers.length; i++) {
      const m = this.markers[i];
      const proj = projectLonLat(m.lon, m.lat, this.viewLon, this.viewLat, this.cx, this.cy, radius, 0);
      if (!proj.visible || proj.z < 0.06) continue;
      const dx = x - proj.x;
      const dy = y - proj.y;
      const dist = Math.hypot(dx, dy);
      const hitR = (m.hitRadius || 12) + 4;
      if (dist <= hitR) {
        // 宗门与城池优先于细小关隘
        const priorityBias = m.kind === 'capital' ? -4 : (m.kind === 'settlement' ? -2 : 0);
        const score = dist + priorityBias - proj.z * 2;
        if (score < bestScore) {
          bestScore = score;
          bestMarker = m;
          bestProj = proj;
        }
      }
    }

    if (bestMarker && bestProj) {
      const biome = samplePlanetBiome(this.baked, bestMarker.lon, bestMarker.lat);
      const distKm = greatCircleDistanceKm(this._homeLon, this._homeLat, bestMarker.lon, bestMarker.lat);
      return {
        hit: true,
        kind: 'marker',
        markerKind: bestMarker.kind,
        id: bestMarker.id,
        marker: bestMarker,
        node: bestMarker.rawNode || null,
        lon: bestMarker.lon,
        lat: bestMarker.lat,
        screenX: bestProj.x,
        screenY: bestProj.y,
        biome,
        tempC: biome.tempC,
        distanceKm: Math.round(distKm),
        distanceLi: Math.round(distKm * 2),
      };
    }

    // 2) 逆投影拾取球面任意经纬度点
    const surf = unprojectScreenPoint(x, y, this.viewLon, this.viewLat, this.cx, this.cy, radius);
    if (surf.inside) {
      const biome = samplePlanetBiome(this.baked, surf.lon, surf.lat);
      const distKm = greatCircleDistanceKm(this._homeLon, this._homeLat, surf.lon, surf.lat);
      return {
        hit: true,
        kind: 'surface',
        marker: null,
        node: null,
        lon: Number(surf.lon.toFixed(2)),
        lat: Number(surf.lat.toFixed(2)),
        screenX: x,
        screenY: y,
        biome,
        tempC: biome.tempC,
        elevation: biome.elevation,
        isLand: biome.isLand,
        distanceKm: Math.round(distKm),
        distanceLi: Math.round(distKm * 2),
      };
    }

    return { hit: false, kind: 'space', marker: null, node: null };
  }

  /**
   * 绑定完整交互事件：左键拖拽 360° 惯性旋转、滚轮平滑缩放、悬停高亮与点击回调。
   * 返回解绑函数（destroy() 亦会自动调用）。
   */
  bindPointerEvents(canvas, callbacks = {}) {
    if (this._unbindPointer) {
      this._unbindPointer();
      this._unbindPointer = null;
    }
    const target = canvas || this.canvas;
    if (!target || typeof target.addEventListener !== 'function') {
      return () => {};
    }

    const toLocal = (ev) => {
      const rect = typeof target.getBoundingClientRect === 'function'
        ? target.getBoundingClientRect()
        : { left: 0, top: 0, width: this.width, height: this.height };
      const scaleX = rect.width > 0 ? this.width / rect.width : 1;
      const scaleY = rect.height > 0 ? this.height / rect.height : 1;
      return {
        x: (ev.clientX - rect.left) * scaleX,
        y: (ev.clientY - rect.top) * scaleY,
      };
    };

    const onPointerDown = (ev) => {
      if (ev.button !== undefined && ev.button !== 0) return;
      const pt = toLocal(ev);
      this._dragging = true;
      this._dragMoved = false;
      this._dragStartX = pt.x;
      this._dragStartY = pt.y;
      this._lastDragX = pt.x;
      this._lastDragY = pt.y;
      this._lastDragTime = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
      this.velLon = 0;
      this.velLat = 0;
      this._focusTarget = null;
      this._idleTimer = 0;
      if (target.style) target.style.cursor = 'grabbing';
      if (typeof target.setPointerCapture === 'function' && ev.pointerId !== undefined) {
        try { target.setPointerCapture(ev.pointerId); } catch (_) {}
      }
    };

    const onPointerMove = (ev) => {
      const pt = toLocal(ev);
      this._pointerX = pt.x;
      this._pointerY = pt.y;

      if (this._dragging) {
        const dx = pt.x - this._lastDragX;
        const dy = pt.y - this._lastDragY;
        const totalDist = Math.hypot(pt.x - this._dragStartX, pt.y - this._dragStartY);
        if (totalDist >= 5) this._dragMoved = true;

        const now = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
        const dtSec = Math.max(0.004, Math.min(0.1, (now - this._lastDragTime) * 0.001));
        const degPerPx = RAD2DEG / Math.max(40, this.getCurrentRadius());

        const dLon = -dx * degPerPx;
        const dLat = dy * degPerPx;
        this.viewLon = wrapLon(this.viewLon + dLon);
        this.viewLat = clampLat(this.viewLat + dLat);

        // 平滑记录角速度以驱动松手后的自然惯性阻尼
        const instVelLon = clamp(dLon / dtSec, -260, 260);
        const instVelLat = clamp(dLat / dtSec, -180, 180);
        this.velLon = this.velLon * 0.45 + instVelLon * 0.55;
        this.velLat = this.velLat * 0.45 + instVelLat * 0.55;

        this._lastDragX = pt.x;
        this._lastDragY = pt.y;
        this._lastDragTime = now;
        this._idleTimer = 0;
        return;
      }

      const hit = this.hitTest(pt.x, pt.y);
      this.hoveredMarker = hit.kind === 'marker' ? hit : null;
      this.hoveredSurface = hit.kind === 'surface' ? hit : null;
      if (target.style) {
        target.style.cursor = hit.kind === 'marker' ? 'pointer' : (hit.kind === 'surface' ? 'grab' : 'default');
      }
      callbacks.onHover?.(hit);
    };

    const onPointerUp = (ev) => {
      if (!this._dragging) return;
      const pt = toLocal(ev);
      const wasClick = !this._dragMoved;
      this._dragging = false;
      if (typeof target.releasePointerCapture === 'function' && ev.pointerId !== undefined) {
        try { target.releasePointerCapture(ev.pointerId); } catch (_) {}
      }

      const hit = this.hitTest(pt.x, pt.y);
      this.hoveredMarker = hit.kind === 'marker' ? hit : null;
      this.hoveredSurface = hit.kind === 'surface' ? hit : null;
      if (target.style) {
        target.style.cursor = hit.kind === 'marker' ? 'pointer' : (hit.kind === 'surface' ? 'grab' : 'default');
      }

      if (wasClick && hit.hit) {
        this.velLon = 0;
        this.velLat = 0;
        if (hit.kind === 'marker') {
          this.selectedMarkerId = hit.id;
          this.focusLonLat(hit.lon, hit.lat);
          callbacks.onSelect?.(hit);
          callbacks.onMarkerClick?.(hit);
          if (hit.markerKind === 'capital') {
            callbacks.onReturnToGround?.(hit);
          } else if (hit.markerKind === 'settlement') {
            callbacks.onSettlementClick?.(hit.node, hit);
          }
        } else if (hit.kind === 'surface') {
          callbacks.onSelect?.(hit);
          callbacks.onSurfaceClick?.(hit);
        }
      }
    };

    const onPointerLeave = () => {
      this._pointerX = -1;
      this._pointerY = -1;
      this.hoveredMarker = null;
      this.hoveredSurface = null;
      if (!this._dragging && target.style) target.style.cursor = 'default';
      callbacks.onHover?.({ hit: false, kind: 'space', marker: null });
    };

    const onWheel = (ev) => {
      if (typeof ev.preventDefault === 'function') ev.preventDefault();
      const factor = ev.deltaY > 0 ? 0.90 : 1.11;
      this.setZoom(this.zoom * factor);
      this._idleTimer = 0;
      callbacks.onZoom?.(this.zoom);
    };

    const onDblClick = (ev) => {
      const pt = toLocal(ev);
      const hit = this.hitTest(pt.x, pt.y);
      if (!hit.hit) return;
      if (hit.kind === 'marker' && hit.markerKind === 'capital') {
        callbacks.onReturnToGround?.(hit);
        return;
      }
      this.focusLonLat(hit.lon, hit.lat, { zoom: Math.min(this.maxZoom, Math.max(1.45, this.zoom * 1.25)) });
      callbacks.onDoubleClick?.(hit);
    };

    target.addEventListener('pointerdown', onPointerDown);
    target.addEventListener('pointermove', onPointerMove);
    target.addEventListener('pointerup', onPointerUp);
    target.addEventListener('pointercancel', onPointerUp);
    target.addEventListener('pointerleave', onPointerLeave);
    target.addEventListener('wheel', onWheel, { passive: false });
    target.addEventListener('dblclick', onDblClick);

    const unbind = () => {
      target.removeEventListener('pointerdown', onPointerDown);
      target.removeEventListener('pointermove', onPointerMove);
      target.removeEventListener('pointerup', onPointerUp);
      target.removeEventListener('pointercancel', onPointerUp);
      target.removeEventListener('pointerleave', onPointerLeave);
      target.removeEventListener('wheel', onWheel);
      target.removeEventListener('dblclick', onDblClick);
      if (target.style) target.style.cursor = '';
    };
    this._unbindPointer = unbind;
    return unbind;
  }

  // ============================================================================
  //  核心 3D 球面逐像素光栅化（预计算 LUT + 3×3 旋转矩阵 + 晨昏线 + 云层 + 夜火）
  // ============================================================================

  _renderSphereBuffer(sunDirX, sunDirY, sunDirZ) {
    const baked = this.baked;
    const lut = this._lut;
    const outU32 = this._sphereU32;
    if (!baked || !lut || !outU32) return;

    const texW = baked.width;
    const maskW = texW - 1;
    const albedoU32 = baked.albedoU32;
    const biomeIds = baked.biomeIds;
    const nightLights = baked.nightLights;
    const clouds = baked.clouds;

    const vLon = this.viewLon * DEG2RAD;
    const vLat = this.viewLat * DEG2RAD;
    const sinVLon = Math.sin(vLon);
    const cosVLon = Math.cos(vLon);
    const sinVLat = Math.sin(vLat);
    const cosVLat = Math.cos(vLat);

    // 相机空间 (nx, ny, nz) -> 星球固定系 (wx, wy, wz) 的正交旋转矩阵
    const r00 = cosVLon;
    const r01 = -sinVLat * sinVLon;
    const r02 = cosVLat * sinVLon;
    const r11 = cosVLat;
    const r12 = sinVLat;
    const r20 = -sinVLon;
    const r21 = -sinVLat * cosVLon;
    const r22 = cosVLat * cosVLon;

    // 预计算太阳光与半程向量（海洋日光镜面反射）
    const viewDirX = r02;
    const viewDirY = r12;
    const viewDirZ = r22;
    let hx = sunDirX + viewDirX;
    let hy = sunDirY + viewDirY;
    let hz = sunDirZ + viewDirZ;
    const hLen = Math.hypot(hx, hy, hz) || 1;
    hx /= hLen;
    hy /= hLen;
    hz /= hLen;

    const cloudShift = Math.floor(this.cloudAngle * texW) & maskW;
    const useClouds = this.showClouds;
    const useDayNight = this.showDayNight;
    const lightPulse = 0.90 + Math.sin(this._elapsed * 3.2) * 0.10;

    const count = lut.count;
    const pixelIdx = lut.pixelIdx;
    const nxArr = lut.nxArr;
    const nyArr = lut.nyArr;
    const nzArr = lut.nzArr;
    const rimArr = lut.rimArr;

    // 仅写入圆盘内有效像素：全内联零函数调用、零 Math.sqrt、零 Math.sin！
    for (let k = 0; k < count; k++) {
      const nx = nxArr[k];
      const ny = nyArr[k];
      const nz = nzArr[k];

      const wx = r00 * nx + r01 * ny + r02 * nz;
      const wy = r11 * ny + r12 * nz;
      const wz = r20 * nx + r21 * ny + r22 * nz;

      // 八分圆 ATAN_COL_LUT 极速经度查表（0 多项式、0 浮点缩放！）
      const ax = wz < 0 ? -wz : wz;
      const ay = wx < 0 ? -wx : wx;
      let colOff = 0;
      if (ax >= ay) {
        if (ax > 1e-7) colOff = ATAN_COL_LUT[((ay / ax) * 512) | 0];
      } else {
        colOff = 128 - ATAN_COL_LUT[((ax / ay) * 512) | 0];
      }
      if (wz < 0) colOff = 256 - colOff;
      if (wx < 0) colOff = -colOff;
      const iu = (colOff + 256) & maskW;

      let rowIdx = ((wy + 1) * 1024) | 0;
      if (rowIdx < 0) rowIdx = 0;
      else if (rowIdx > ASIN_ROW_LUT_LEN) rowIdx = ASIN_ROW_LUT_LEN;
      const iv = ASIN_ROW_LUT[rowIdx];

      const tIdx = iv * texW + iu;
      const col = albedoU32[tIdx];
      const cr = col & 255;
      const cg = (col >>> 8) & 255;
      const cb = (col >>> 16) & 255;

      // 光照：太阳漫反射 + 温柔晨昏琥珀带 + 夜面深蓝暗调
      const ndotl = wx * sunDirX + wy * sunDirY + wz * sunDirZ;
      let shadeR = 1.0;
      let shadeG = 1.0;
      let shadeB = 1.0;
      let nightFactor = 0;

      if (useDayNight) {
        if (ndotl >= 0.14) {
          const d = 0.34 + ndotl * 0.70;
          shadeR = d * 1.02;
          shadeG = d;
          shadeB = d * 0.96;
        } else if (ndotl > -0.18) {
          const t = (ndotl + 0.18) * 3.125;
          const twilight = 4 * t * (1 - t); // 零 Math.sin 平滑日落红霞曲线
          const base = 0.15 + t * 0.32;
          shadeR = base + twilight * 0.26;
          shadeG = base + twilight * 0.10;
          shadeB = base + 0.08 - twilight * 0.04;
          nightFactor = (1 - t) * (1 - t);
        } else {
          shadeR = 0.14;
          shadeG = 0.18;
          shadeB = 0.30;
          nightFactor = 1.0;
        }
      } else {
        const d = 0.45 + (nz > 0 ? nz * 0.60 : 0);
        shadeR = d;
        shadeG = d;
        shadeB = d;
      }

      // 海洋微弱日光高光反射
      const bCode = biomeIds[tIdx];
      let spec = 0;
      if (ndotl > 0.04 && (bCode <= 2 || bCode === 15)) {
        const ndoth = wx * hx + wy * hy + wz * hz;
        if (ndoth > 0.74) {
          const s2 = (ndoth - 0.74) * 3.846;
          spec = s2 * s2 * s2 * 52 * ndotl;
        }
      }

      let r = cr * shadeR + spec * 1.05;
      let g = cg * shadeG + spec;
      let b = cb * shadeB + spec * 0.90;

      // 夜面万家灯火（宗门与大城在夜侧闪烁温暖金辉！）
      if (nightFactor > 0.05) {
        const nl = nightLights[tIdx];
        if (nl > 4) {
          const glow = (nl * 0.0039215686) * nightFactor * lightPulse;
          r += 255 * glow;
          g += 196 * glow;
          b += 92 * glow;
        }
      }

      // 慢速自转半透明像素云层
      if (useClouds) {
        const cu = (iu - cloudShift) & maskW;
        const cVal = clouds[iv * texW + cu];
        if (cVal > 14) {
          const ca = cVal * 0.0023;
          let cLit = 0.95;
          if (useDayNight) {
            cLit = ndotl * 0.85 + 0.38;
            if (cLit < 0.18) cLit = 0.18;
            else if (cLit > 1.04) cLit = 1.04;
          }
          const invCa = 1 - ca;
          r = r * invCa + 246 * cLit * ca;
          g = g * invCa + 249 * cLit * ca;
          b = b * invCa + 255 * (cLit + 0.04) * ca;
        }
      }

      // 蔚蓝大气菲涅尔边缘辉光（柔和克制，不烧白向阳大陆边缘）
      const rim = rimArr[k];
      if (rim > 0.01) {
        let dayRim = 0.82;
        if (useDayNight) {
          dayRim = ndotl * 0.65 + 0.42;
          if (dayRim < 0.14) dayRim = 0.14;
          else if (dayRim > 0.92) dayRim = 0.92;
        }
        const ra = rim * 0.68 * dayRim;
        r += 72 * ra;
        g += 176 * ra;
        b += 248 * ra;
      }

      const ri = r > 255 ? 255 : (r < 0 ? 0 : r | 0);
      const gi = g > 255 ? 255 : (g < 0 ? 0 : g | 0);
      const bi = b > 255 ? 255 : (b < 0 ? 0 : b | 0);
      outU32[pixelIdx[k]] = (0xff000000 | (bi << 16) | (gi << 8) | ri) >>> 0;
    }

    if (this._sphereCtx && this._sphereImageData) {
      this._sphereCtx.putImageData(this._sphereImageData, 0, 0);
    }
  }

  // ============================================================================
  //  主渲染循环（60~120 FPS，全零系统 Emoji，纯像素/哑光国风星仪美学）
  // ============================================================================

  render(game = null, dt = 0.016) {
    if (this._destroyed) return null;
    const tStart = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    const safeDt = clamp(Number(dt) || 0.016, 0.001, 0.1);
    this._elapsed += safeDt;

    if (game) {
      this.game = game;
      const nextSeed = this._extractSeed(game);
      if (this._frameCount % 20 === 0 || this.markers.length === 0) {
        this.syncWorldData(game);
      }
      if (!this.baked || this.seed !== nextSeed) {
        this._ensureBakedPlanet(nextSeed);
      }
    } else if (!this.baked) {
      this.syncWorldData(null);
      this._ensureBakedPlanet(2026);
    }

    this._ensureSphereBuffer();

    // 1) 更新镜头对焦插值、拖拽惯性阻尼与云层漂移
    if (this._focusTarget) {
      const k = 1 - Math.exp(-safeDt * 8.5);
      const dLon = shortestLonDelta(this.viewLon, this._focusTarget.lon);
      const dLat = this._focusTarget.lat - this.viewLat;
      this.viewLon = wrapLon(this.viewLon + dLon * k);
      this.viewLat = clampLat(this.viewLat + dLat * k);
      if (this._focusTarget.zoom !== null) {
        this.zoom += (this._focusTarget.zoom - this.zoom) * k;
      }
      if (Math.abs(dLon) < 0.08 && Math.abs(dLat) < 0.08) {
        this.viewLon = this._focusTarget.lon;
        this.viewLat = this._focusTarget.lat;
        if (this._focusTarget.zoom !== null) this.zoom = this._focusTarget.zoom;
        this._focusTarget = null;
      }
    } else if (!this._dragging) {
      if (Math.abs(this.velLon) > 0.05 || Math.abs(this.velLat) > 0.05) {
        const damp = Math.exp(-safeDt * 4.4);
        this.viewLon = wrapLon(this.viewLon + this.velLon * safeDt);
        this.viewLat = clampLat(this.viewLat + this.velLat * safeDt);
        this.velLon *= damp;
        this.velLat *= damp;
      } else {
        this.velLon = 0;
        this.velLat = 0;
        this._idleTimer += safeDt;
        if (this.autoRotateSpeed !== 0 && this._idleTimer > 2.2 && !this.hoveredMarker) {
          this.viewLon = wrapLon(this.viewLon + this.autoRotateSpeed * safeDt);
        }
      }
    }

    // 像素云层柔和东移
    this.cloudAngle = (this.cloudAngle + safeDt * 0.0055) % 1;

    // 2) 依据游戏时间（timeOfDay）计算太阳光照方向（白天九州迎阳，黄昏晨昏线掠过宗门，入夜宗门灯火亮起！）
    const tod = Number.isFinite(Number(this.game?.timeOfDay)) ? Number(this.game.timeOfDay) : 13.5;
    const sunLonRad = ((12 - tod) * 15 + 22) * DEG2RAD;
    const sunLatRad = 18 * DEG2RAD;
    const sunX = Math.cos(sunLatRad) * Math.sin(sunLonRad);
    const sunY = Math.sin(sunLatRad);
    const sunZ = Math.cos(sunLatRad) * Math.cos(sunLonRad);

    // 3) 极速 3D 球面像素光栅化
    this._renderSphereBuffer(sunX, sunY, sunZ);

    // 4) 合成至目标 Canvas2D（无 DOM 时跳过 2D 绘制仅测光栅化性能）
    const ctx = this.ctx;
    if (ctx) {
      const W = this.width;
      const H = this.height;
      const radius = this.getCurrentRadius();

      ctx.save();
      if (this.dpr !== 1) ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
      else ctx.setTransform(1, 0, 0, 1, 0, 0);

      // 4A) 深空玄夜底色与微星背景（随旋转轻柔视差）
      ctx.fillStyle = '#070c16';
      ctx.fillRect(0, 0, W, H);
      this._drawStarfield(ctx, W, H);

      // 4B) 预烘焙蔚蓝大气边缘辉光（0 次每帧 createRadialGradient！）
      this._ensureHaloBuffer(radius);
      if (this._haloCanvas) {
        const hs = this._haloCanvas.width;
        ctx.drawImage(this._haloCanvas, Math.round(this.cx - hs * 0.5), Math.round(this.cy - hs * 0.5));
      }

      // 4C) 绘制 3D 像素星球主体（锐利像素风，零亚像素模糊）
      if (this._sphereCanvas) {
        ctx.imageSmoothingEnabled = false;
        const d = Math.round(radius * 2);
        ctx.drawImage(this._sphereCanvas, Math.round(this.cx - d * 0.5), Math.round(this.cy - d * 0.5), d, d);
      }

      // 4D) 克制的古代浑天仪经纬微线
      if (this.showGrid) {
        this._drawGraticule(ctx, radius);
      }

      // 4E) 球面大圆航路与移动商队
      this._drawGreatCircleArcs(ctx, radius);

      // 4F) 宗门、势力城池、关隘与遗迹球面标点（按深度由远及近排序）
      this._drawMarkers(ctx, radius);

      // 4G) 悬停据点/经纬度信息卡与精简罗盘指引
      this._drawCompassAndHint(ctx, W, H);
      this._drawHoverTooltip(ctx, W, H);

      ctx.restore();
    }

    const tEnd = (typeof performance !== 'undefined' && performance.now) ? performance.now() : Date.now();
    const ms = Math.max(0, tEnd - tStart);
    this._frameCount += 1;
    this._lastRenderMs = ms;
    if (this._frameCount === 1) {
      this._avgRenderMs = ms;
      this._maxRenderMs = ms;
    } else {
      const alpha = Math.min(0.1, 1 / this._frameCount);
      this._avgRenderMs = this._avgRenderMs * (1 - alpha) + ms * alpha;
      if (ms > this._maxRenderMs) this._maxRenderMs = ms;
    }

    return this.getStats();
  }

  _drawStarfield(ctx, W, H) {
    const offX = ((this.viewLon / 360) * 140) % W;
    const offY = ((this.viewLat / 180) * 80) % H;
    const stars = this._stars;
    // 按 2 组微色批绘星空（将 140 次状态切换压至 2 次，零卡顿！）
    ctx.fillStyle = '#dbeafe';
    ctx.globalAlpha = 0.52;
    for (let i = 0; i < stars.length; i += 2) {
      const st = stars[i];
      let sx = (st.u * W - offX) % W;
      let sy = (st.v * H + offY) % H;
      if (sx < 0) sx += W;
      if (sy < 0) sy += H;
      ctx.fillRect(sx | 0, sy | 0, st.size, st.size);
    }
    ctx.fillStyle = '#fff4d6';
    ctx.globalAlpha = 0.44 + 0.14 * Math.sin(this._elapsed * 2.1);
    for (let i = 1; i < stars.length; i += 2) {
      const st = stars[i];
      let sx = (st.u * W - offX) % W;
      let sy = (st.v * H + offY) % H;
      if (sx < 0) sx += W;
      if (sy < 0) sy += H;
      ctx.fillRect(sx | 0, sy | 0, st.size, st.size);
    }
    ctx.globalAlpha = 1;
  }

  _drawGraticule(ctx, radius) {
    const vLon = this.viewLon * DEG2RAD;
    const vLat = this.viewLat * DEG2RAD;
    const sinVLon = Math.sin(vLon);
    const cosVLon = Math.cos(vLon);
    const sinVLat = Math.sin(vLat);
    const cosVLat = Math.cos(vLat);

    // 世界系 -> 相机系转置矩阵（仅 2 次 sin/cos，零循环内三角调用！）
    const m00 = cosVLon;
    const m02 = -sinVLon;
    const m10 = -sinVLat * sinVLon;
    const m11 = cosVLat;
    const m12 = -sinVLat * cosVLon;
    const m20 = cosVLat * sinVLon;
    const m21 = sinVLat;
    const m22 = cosVLat * cosVLon;
    const sr = radius * 1.002;
    const cx = this.cx;
    const cy = this.cy;

    ctx.save();
    ctx.lineWidth = 1;
    for (let ri = 0; ri < GRATICULE_RINGS.length; ri++) {
      const ring = GRATICULE_RINGS[ri];
      const verts = ring.verts;
      ctx.strokeStyle = ring.isEquator ? 'rgba(226, 180, 88, 0.17)' : 'rgba(148, 197, 232, 0.10)';
      ctx.beginPath();
      let drawing = false;
      for (let i = 0; i < ring.count; i++) {
        const o = i * 3;
        const wx = verts[o];
        const wy = verts[o + 1];
        const wz = verts[o + 2];
        const rz = m20 * wx + m21 * wy + m22 * wz;
        if (rz >= 0.02) {
          const sx = cx + (m00 * wx + m02 * wz) * sr;
          const sy = cy - (m10 * wx + m11 * wy + m12 * wz) * sr;
          if (!drawing) { ctx.moveTo(sx, sy); drawing = true; }
          else ctx.lineTo(sx, sy);
        } else {
          drawing = false;
        }
      }
      ctx.stroke();
    }

    // 星球外侧极细浑天青金环
    ctx.strokeStyle = 'rgba(116, 196, 245, 0.32)';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.arc(cx, cy, radius + 1.5, 0, TWO_PI);
    ctx.stroke();
    ctx.restore();
  }

  _drawGreatCircleArcs(ctx, radius) {
    if (!this.arcs.length) return;
    const vLon = this.viewLon * DEG2RAD;
    const vLat = this.viewLat * DEG2RAD;
    const sinVLon = Math.sin(vLon);
    const cosVLon = Math.cos(vLon);
    const sinVLat = Math.sin(vLat);
    const cosVLat = Math.cos(vLat);
    const m00 = cosVLon;
    const m02 = -sinVLon;
    const m10 = -sinVLat * sinVLon;
    const m11 = cosVLat;
    const m12 = -sinVLat * cosVLon;
    const m20 = cosVLat * sinVLon;
    const m21 = sinVLat;
    const m22 = cosVLat * cosVLon;
    const cx = this.cx;
    const cy = this.cy;

    ctx.save();
    for (let i = 0; i < this.arcs.length; i++) {
      const arc = this.arcs[i];
      const pts = arc.points;
      if (!pts || pts.length < 2) continue;
      const isWar = arc.kind === 'war';
      const isCaravan = arc.kind === 'caravan';
      const alt = arc.altitude || 0.05;

      ctx.strokeStyle = arc.color || '#e2b458';
      ctx.lineWidth = isCaravan ? 2.0 : (isWar ? 1.6 : 1.35);
      ctx.globalAlpha = isCaravan ? 0.85 : (isWar ? 0.65 : 0.55);
      ctx.setLineDash(isWar ? [5, 4] : (isCaravan ? [] : [4, 4]));
      ctx.lineDashOffset = -this._elapsed * (isWar ? 18 : 12);

      ctx.beginPath();
      let drawing = false;
      for (let j = 0; j < pts.length; j++) {
        const pt = pts[j];
        const lift = 4 * pt.t * (1 - pt.t) * alt;
        const rz = m20 * pt.x + m21 * pt.y + m22 * pt.z;
        if (rz >= -0.05) {
          const sr = radius * (1 + lift);
          const sx = cx + (m00 * pt.x + m02 * pt.z) * sr;
          const sy = cy - (m10 * pt.x + m11 * pt.y + m12 * pt.z) * sr;
          if (!drawing) { ctx.moveTo(sx, sy); drawing = true; }
          else ctx.lineTo(sx, sy);
        } else {
          drawing = false;
        }
      }
      ctx.stroke();

      // 沿大圆弧线行进的商队 / 远征流光点
      const prog = arc.progress !== null && arc.progress !== undefined
        ? arc.progress
        : ((this._elapsed * (arc.speed || 0.09) + (arc.phase || 0)) % 1);
      const fIdx = prog * (pts.length - 1);
      const i0 = Math.min(pts.length - 2, Math.floor(fIdx));
      const frac = fIdx - i0;
      const p0 = pts[i0];
      const p1 = pts[i0 + 1];
      const px = p0.x + (p1.x - p0.x) * frac;
      const py = p0.y + (p1.y - p0.y) * frac;
      const pz = p0.z + (p1.z - p0.z) * frac;
      const rz = m20 * px + m21 * py + m22 * pz;
      if (rz > 0.04) {
        const lift = 4 * prog * (1 - prog) * alt;
        const sr = radius * (1 + lift);
        const sx = cx + (m00 * px + m02 * pz) * sr;
        const sy = cy - (m10 * px + m11 * py + m12 * pz) * sr;
        ctx.setLineDash([]);
        ctx.globalAlpha = clamp(rz / 0.22, 0, 1);
        ctx.fillStyle = isWar ? '#fca5a5' : '#fef08a';
        ctx.beginPath();
        ctx.arc(sx, sy, isCaravan ? 3.5 : 2.5, 0, TWO_PI);
        ctx.fill();
        ctx.strokeStyle = '#0f172a';
        ctx.lineWidth = 1;
        ctx.stroke();
      }
    }
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
    ctx.restore();
  }

  _drawMarkers(ctx, radius) {
    const projected = this._projectedMarkers;
    projected.length = 0;

    for (let i = 0; i < this.markers.length; i++) {
      const m = this.markers[i];
      const proj = projectLonLat(m.lon, m.lat, this.viewLon, this.viewLat, this.cx, this.cy, radius, 0.006);
      if (!proj.visible || proj.z < 0.04) continue;
      projected.push({ m, proj });
    }
    projected.sort((a, b) => a.proj.z - b.proj.z);

    const pulse = 0.5 + 0.5 * Math.sin(this._elapsed * 4.2);

    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    for (let i = 0; i < projected.length; i++) {
      const { m, proj } = projected[i];
      const isHovered = this.hoveredMarker?.id === m.id;
      const isSelected = this.selectedMarkerId === m.id;
      const alpha = proj.horizonAlpha;
      const x = Math.round(proj.x);
      const y = Math.round(proj.y);

      ctx.globalAlpha = alpha;

      if (m.kind === 'capital') {
        // 己方本宗：醒目金玉星标 + 呼吸光圈
        const ringR = 11 + pulse * 4 + (isHovered || isSelected ? 2 : 0);
        ctx.strokeStyle = 'rgba(248, 212, 108, 0.65)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(x, y, ringR, 0, TWO_PI);
        ctx.stroke();

        // 像素八角金玉印
        ctx.fillStyle = '#0c1522';
        ctx.beginPath();
        ctx.arc(x, y, 8, 0, TWO_PI);
        ctx.fill();
        ctx.fillStyle = '#f5c754';
        ctx.beginPath();
        ctx.moveTo(x, y - 7);
        ctx.lineTo(x + 6, y);
        ctx.lineTo(x, y + 7);
        ctx.lineTo(x - 6, y);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#38f9d7';
        ctx.fillRect(x - 2, y - 2, 4, 4);

        this._drawMarkerLabel(ctx, x, y + 15, m.name, '#fde68a', '#101826', true);
      } else if (m.kind === 'settlement') {
        const r = isHovered || isSelected ? 6.5 : 5;
        if (isHovered || isSelected) {
          ctx.strokeStyle = '#fde68a';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(x, y, r + 4.5, 0, TWO_PI);
          ctx.stroke();
        }
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(x - r - 1, y - r - 1, (r + 1) * 2, (r + 1) * 2);
        ctx.fillStyle = m.color || '#e9c46a';
        ctx.fillRect(x - r, y - r, r * 2, r * 2);
        // 己方已统御城池内嵌青玉心
        if (m.faction === 'player') {
          ctx.fillStyle = '#ecfeff';
          ctx.fillRect(x - 2, y - 2, 4, 4);
        }
        if (proj.z > 0.25 || isHovered || isSelected) {
          this._drawMarkerLabel(ctx, x, y + 13, m.name, isHovered ? '#fef3c7' : '#e2e8f0', 'rgba(13, 19, 30, 0.84)', false);
        }
      } else if (m.kind === 'pass') {
        // 四关隘：仅缩放较近或悬停时显示名称，平常绘精巧翠绿关堡小菱形
        const s = isHovered ? 4.5 : 3;
        ctx.fillStyle = '#0f172a';
        ctx.beginPath();
        ctx.moveTo(x, y - s - 1);
        ctx.lineTo(x + s + 1, y);
        ctx.lineTo(x, y + s + 1);
        ctx.lineTo(x - s - 1, y);
        ctx.closePath();
        ctx.fill();
        ctx.fillStyle = '#86efac';
        ctx.beginPath();
        ctx.moveTo(x, y - s);
        ctx.lineTo(x + s, y);
        ctx.lineTo(x, y + s);
        ctx.lineTo(x - s, y);
        ctx.closePath();
        ctx.fill();
        if (this.zoom >= 1.25 || isHovered || isSelected) {
          this._drawMarkerLabel(ctx, x, y + 10, m.name, '#bbf7d0', 'rgba(12, 20, 24, 0.78)', false);
        }
      } else {
        // 古遗迹 / 奇观：淡紫微星菱印
        const s = isHovered ? 5 : 3.5;
        ctx.strokeStyle = m.color || '#c4b5fd';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(x, y - s);
        ctx.lineTo(x + s, y);
        ctx.lineTo(x, y + s);
        ctx.lineTo(x - s, y);
        ctx.closePath();
        ctx.stroke();
        ctx.fillStyle = isHovered ? '#f5d0fe' : 'rgba(196, 181, 253, 0.55)';
        ctx.fill();
        if (this.zoom >= 1.3 || isHovered || isSelected) {
          this._drawMarkerLabel(ctx, x, y + 11, m.name, '#e9d5ff', 'rgba(18, 16, 30, 0.80)', false);
        }
      }
    }

    ctx.globalAlpha = 1;
    ctx.restore();
  }

  _measureCached(ctx, font, text) {
    const key = `${font}|${text}`;
    let w = this._textWidthCache.get(key);
    if (w === undefined) {
      ctx.font = font;
      w = Math.ceil(ctx.measureText(text).width);
      if (this._textWidthCache.size > 256) this._textWidthCache.clear();
      this._textWidthCache.set(key, w);
    }
    return w;
  }

  _drawMarkerLabel(ctx, x, y, text, fg, bg, bold = false) {
    const font = `${bold ? 'bold 11px' : '10px'} "Microsoft YaHei", "PingFang SC", sans-serif`;
    const padX = 5;
    const tw = this._measureCached(ctx, font, text);
    ctx.font = font;
    const boxW = tw + padX * 2;
    const boxH = bold ? 16 : 14;
    const bx = Math.round(x - boxW * 0.5);
    const by = Math.round(y - boxH * 0.5);

    ctx.fillStyle = bg;
    ctx.fillRect(bx, by, boxW, boxH);
    if (bold) {
      ctx.strokeStyle = 'rgba(226, 180, 88, 0.75)';
      ctx.lineWidth = 1;
      ctx.strokeRect(bx + 0.5, by + 0.5, boxW - 1, boxH - 1);
    }
    ctx.fillStyle = fg;
    ctx.fillText(text, x, y + 0.5);
  }

  _drawCompassAndHint(ctx, W, H) {
    ctx.save();
    // 左上角极简经纬度与尺度胶囊
    const lonStr = `${Math.abs(this.viewLon).toFixed(1)}°${this.viewLon >= 0 ? 'E' : 'W'}`;
    const latStr = `${Math.abs(this.viewLat).toFixed(1)}°${this.viewLat >= 0 ? 'N' : 'S'}`;
    const badge = `沧澜灵星 · ${latStr} ${lonStr} · ${this.zoom.toFixed(2)}×`;
    ctx.font = '11px "Microsoft YaHei", sans-serif';
    const bw = Math.ceil(ctx.measureText(badge).width) + 18;
    ctx.fillStyle = 'rgba(14, 20, 30, 0.78)';
    ctx.fillRect(10, 10, bw, 22);
    ctx.strokeStyle = 'rgba(226, 180, 88, 0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(10.5, 10.5, bw - 1, 21);
    ctx.fillStyle = '#e2e8f0';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillText(badge, 19, 21.5);

    // 右上角简明罗盘（北极指向提示）
    const cx = W - 26;
    const cy = 26;
    ctx.fillStyle = 'rgba(14, 20, 30, 0.78)';
    ctx.beginPath();
    ctx.arc(cx, cy, 15, 0, TWO_PI);
    ctx.fill();
    ctx.strokeStyle = 'rgba(226, 180, 88, 0.45)';
    ctx.stroke();
    ctx.fillStyle = '#e2b458';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 11);
    ctx.lineTo(cx + 3, cy - 3);
    ctx.lineTo(cx - 3, cy - 3);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 9px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('北', cx, cy + 5.5);

    // 底部操作微提示
    const hint = '左键拖拽 360° 旋转 · 滚轮缩放 · 点击城池查看/商队/出征 · 点击本宗返回地面';
    ctx.font = '10.5px "Microsoft YaHei", sans-serif';
    const hw = Math.ceil(ctx.measureText(hint).width) + 20;
    const hx = Math.round((W - hw) * 0.5);
    const hy = H - 28;
    ctx.fillStyle = 'rgba(12, 17, 26, 0.76)';
    ctx.fillRect(hx, hy, hw, 20);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.25)';
    ctx.strokeRect(hx + 0.5, hy + 0.5, hw - 1, 19);
    ctx.fillStyle = '#94a3b8';
    ctx.textAlign = 'center';
    ctx.fillText(hint, W * 0.5, hy + 10.5);
    ctx.restore();
  }

  _drawHoverTooltip(ctx, W, H) {
    const hm = this.hoveredMarker;
    const hs = this.hoveredSurface;
    if (!hm && !hs) return;

    const lines = [];
    let title = '';
    let accent = '#e2b458';

    if (hm) {
      const m = hm.marker;
      title = m.name;
      accent = m.color || '#e2b458';
      const relStr = m.faction === 'player'
        ? '己方统御'
        : (m.relation >= 30 ? `友好 (${m.relation})` : (m.relation <= -30 ? `敌对 (${m.relation})` : `中立 (${m.relation})`));
      lines.push(`势力：${m.factionName} · ${relStr}`);
      lines.push(`地貌：${hm.biome.biomeName} · ${hm.tempC}°C · 距本宗 ${hm.distanceLi} 里`);
      lines.push(`特产：${m.specialty}`);
      if (m.kind === 'capital') lines.push('左键点击返回地面方格世界');
      else if (m.kind === 'settlement') lines.push('左键点击查看详情 / 商队 / 出征');
    } else if (hs) {
      title = hs.biome.biomeName;
      accent = hs.biome.color || '#38bdf8';
      const lonStr = `${Math.abs(hs.lon).toFixed(1)}°${hs.lon >= 0 ? 'E' : 'W'}`;
      const latStr = `${Math.abs(hs.lat).toFixed(1)}°${hs.lat >= 0 ? 'N' : 'S'}`;
      lines.push(`坐标：${latStr} ${lonStr} · 距本宗 ${hs.distanceLi} 里`);
      lines.push(`气温：${hs.tempC}°C · 海拔 ${hs.elevation}m`);
      lines.push(`物产：${hs.biome.specialty}`);
    }

    ctx.save();
    ctx.font = 'bold 12px "Microsoft YaHei", sans-serif';
    let maxW = ctx.measureText(title).width;
    ctx.font = '10.5px "Microsoft YaHei", sans-serif';
    for (let i = 0; i < lines.length; i++) {
      const lw = ctx.measureText(lines[i]).width;
      if (lw > maxW) maxW = lw;
    }

    const boxW = Math.ceil(maxW) + 22;
    const boxH = 26 + lines.length * 16 + 6;
    let tx = (this._pointerX >= 0 ? this._pointerX : (hm?.screenX ?? W * 0.5)) + 26;
    let ty = (this._pointerY >= 0 ? this._pointerY : (hm?.screenY ?? H * 0.5)) - 22;
    if (tx + boxW > W - 10) tx = Math.max(10, tx - boxW - 44);
    if (ty + boxH > H - 34) ty = Math.max(38, H - 34 - boxH);
    if (ty < 38) ty = 38;

    ctx.fillStyle = 'rgba(18, 24, 34, 0.93)';
    ctx.fillRect(tx, ty, boxW, boxH);
    ctx.fillStyle = accent;
    ctx.fillRect(tx, ty, 3, boxH);
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(tx + 0.5, ty + 0.5, boxW - 1, boxH - 1);

    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 12px "Microsoft YaHei", sans-serif';
    ctx.fillText(title, tx + 11, ty + 14);

    ctx.fillStyle = '#cbd5e1';
    ctx.font = '10.5px "Microsoft YaHei", sans-serif';
    for (let i = 0; i < lines.length; i++) {
      ctx.fillText(lines[i], tx + 11, ty + 32 + i * 16);
    }
    ctx.restore();
  }

  getStats() {
    return {
      frameCount: this._frameCount,
      lastRenderMs: Number(this._lastRenderMs.toFixed(3)),
      avgRenderMs: Number(this._avgRenderMs.toFixed(3)),
      maxRenderMs: Number(this._maxRenderMs.toFixed(3)),
      sphereRes: this.sphereRes,
      lutPixels: this._lut ? this._lut.count : 0,
      markerCount: this.markers.length,
      arcCount: this.arcs.length,
      viewLon: Number(this.viewLon.toFixed(2)),
      viewLat: Number(this.viewLat.toFixed(2)),
      zoom: Number(this.zoom.toFixed(3)),
      seed: this.seed,
      destroyed: this._destroyed,
    };
  }

  destroy() {
    if (this._destroyed) return;
    this._destroyed = true;
    if (this._unbindPointer) {
      try { this._unbindPointer(); } catch (_) {}
      this._unbindPointer = null;
    }
    this._sphereCanvas = null;
    this._sphereCtx = null;
    this._sphereImageData = null;
    this._sphereU32 = null;
    this._haloCanvas = null;
    this.baked = null;
    this.markers.length = 0;
    this._projectedMarkers.length = 0;
    this.arcs.length = 0;
    this._stars.length = 0;
    this.canvas = null;
    this.ctx = null;
    this.game = null;
  }
}

export default PlanetGlobeView;
