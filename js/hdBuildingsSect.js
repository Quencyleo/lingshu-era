// 《灵枢纪元》宗门、生存、奇观、市井与农牧 2x Hi-Bit 高密像素建筑图集
// 规范：
//   1. 统一 2x 像素密度（hdScale = 2，drawW = pxW / 2，drawH = pxH / 2），100% 基于 PixelSurface 构建
//   2. 严格服从左上主光源 (-0.6, -0.7)，亮阶置左上、暗阶归右下，杜绝枕形对称阴影
//   3. 建筑接地留白 botPad 严格落于 [1..4]（绘制底行 y = pxH - 4，经 1px Sel-Out 后 maxY = pxH - 3 -> botPad = 2）
//   4. 严格自发光预算：全文件仅 spirit_lamp、wonder_taiji、wonder_stargate 三座建筑启用稀疏 MAT.EMISSIVE

import { registerTramArt } from './tramArt.js';
import { registerRoomArt } from './roofArt.js';
import { box as joinery, stroke as brush, face as panel, gem as inlay } from './pixelCraft.js';
import { registerCourtyardArt } from './courtyardArt.js';
import { PALETTES, MAT, ramp, makeHdSprite } from './pixelKernel.js';

const ST = PALETTES.stone;
const IK = PALETTES.ink;
const TM = PALETTES.timber;
const TC = PALETTES.terracotta;
const JD = PALETTES.jade;
const BZ = PALETTES.bronze;
const GD = PALETTES.gold;
const EM = PALETTES.ember;
const FL = PALETTES.foliage;
const WT = PALETTES.water;
const IC = PALETTES.ice;
const LQ = PALETTES.lacquer;
const CR = PALETTES.crystal;

// 预打包宋韵营造专属 5 阶色相偏移色板（模块级一次性冻结，零运行期解析开销）
const MARBLE     = ramp('#dbd5c7', { warm: '#fffaf0', cool: '#5c6473' });
const DARK_WOOD  = ramp('#633b20', { warm: '#cfa06e', cool: '#1e1016' });
const BAMBOO     = ramp('#84ad58', { warm: '#e6f5b5', cool: '#233f29' });
const STRAW      = ramp('#cfa658', { warm: '#fff3bd', cool: '#593e1c' });
const ROOF_TEAL  = ramp('#356a70', { warm: '#8ed4d1', cool: '#122634' });
const ROOF_SLATE = ramp('#465a6e', { warm: '#9eb6cc', cool: '#182030' });
const COPPER     = ramp('#b85d38', { warm: '#f7b983', cool: '#3d191c' });
const OBSIDIAN   = ramp('#302b3d', { warm: '#7a7291', cool: '#0f0b1a' });
const SILK_CREAM = ramp('#e6dac0', { warm: '#fff8e8', cool: '#6e5e49' });
const PURPLE_QI  = ramp('#7848e8', { warm: '#ebd9ff', cool: '#220f4c' });
const MEAT       = ramp('#b34038', { warm: '#f49c8e', cool: '#45121a' });

const LOCK_SOLID   = MAT.SOLID | MAT.STAMP_LOCK;
const LOCK_METAL   = MAT.METAL | MAT.STAMP_LOCK;
const LOCK_CRYSTAL = MAT.CRYSTAL | MAT.STAMP_LOCK;
const LOCK_ORGANIC = MAT.ORGANIC | MAT.STAMP_LOCK;

function mkBld(pxW, pxH, drawFn, extraOpts = null) {
  const opts = extraOpts ? { profile: 'building', ...extraOpts } : { profile: 'building' };
  return makeHdSprite(pxW, pxH, pxW >> 1, pxH >> 1, drawFn, opts);
}

// 2.5D 竖立圆柱体（直接写入预打包 uint32 缓冲，零函数调用开销，严格左上受光梯度）
function drawCylinderV(s, x, y, w, h, topRy, pal, partBody = 2, partTop = 3, mat = MAT.SOLID) {
  const ix = Math.round(x);
  const iy = Math.round(y);
  const iw = Math.max(4, Math.round(w));
  const ih = Math.max(4, Math.round(h));
  const invW = 1 / Math.max(1, iw - 1);
  const invH = 1 / Math.max(1, ih - 1);
  const sw = s.w, sh = s.h;
  const u32 = s.u32, partBuf = s.part, matBuf = s.mat;
  const pB = partBody & 255, m = mat & 255;

  for (let dy = 0; dy < ih; dy++) {
    const py = iy + dy;
    if (py < 0 || py >= sh) continue;
    const yn = dy * invH * 0.34;
    const arcCut = (dy === ih - 1 && iw >= 10) ? 2 : ((dy === ih - 2 && iw >= 14) ? 1 : 0);
    const dx0 = Math.max(arcCut, -ix);
    const dx1 = Math.min(iw - arcCut, sw - ix);
    const rowOff = py * sw + ix;
    for (let dx = dx0; dx < dx1; dx++) {
      const shade = dx * invW * 0.66 + yn;
      const idx = rowOff + dx;
      u32[idx] = shade < 0.22 ? pal.hi : (shade < 0.42 ? pal.lt : (shade < 0.64 ? pal.b : (shade < 0.82 ? pal.md : pal.dk)));
      partBuf[idx] = pB;
      matBuf[idx] = m;
    }
  }
  if (topRy > 0) {
    const cx = ix + (iw - 1) * 0.5;
    const rx = iw * 0.5 - 0.3;
    s.disc(cx, iy + 0.5, rx, topRy, pal.md, partTop, mat);
    s.disc(cx - 0.4, iy + 0.2, Math.max(1.5, rx - 0.8), Math.max(1, topRy - 0.4), pal.b, partTop, mat);
    s.disc(cx - rx * 0.22, iy - topRy * 0.15, Math.max(1.2, rx * 0.64), Math.max(0.8, topRy * 0.58), pal.lt, partTop, mat);
    s.disc(cx - rx * 0.34, iy - topRy * 0.26, Math.max(1, rx * 0.36), Math.max(0.6, topRy * 0.34), pal.hi, partTop, mat);
  }
}

// 2.5D 横卧圆桶体（左上受光桶背 -> 右下暗腹 + 左侧椭圆受光端盖）
function drawCylinderH(s, x, y, w, h, pal, partBody = 2, partCap = 3, mat = MAT.SOLID) {
  const ix = Math.round(x);
  const iy = Math.round(y);
  const iw = Math.max(6, Math.round(w));
  const ih = Math.max(6, Math.round(h));
  const invW = 1 / Math.max(1, iw - 1);
  const invH = 1 / Math.max(1, ih - 1);
  const sw = s.w, sh = s.h;
  const u32 = s.u32, partBuf = s.part, matBuf = s.mat;
  const pB = partBody & 255, m = mat & 255;

  for (let dy = 0; dy < ih; dy++) {
    const py = iy + dy;
    if (py < 0 || py >= sh) continue;
    const yn = dy * invH;
    const xPad = Math.sin(yn * Math.PI) < 0.35 ? 1 : 0;
    const dx0 = Math.max(xPad, -ix);
    const dx1 = Math.min(iw - xPad, sw - ix);
    const rowOff = py * sw + ix;
    const yTerm = yn * 0.68;
    for (let dx = dx0; dx < dx1; dx++) {
      const shade = yTerm + dx * invW * 0.32;
      const idx = rowOff + dx;
      u32[idx] = shade < 0.22 ? pal.hi : (shade < 0.42 ? pal.lt : (shade < 0.64 ? pal.b : (shade < 0.82 ? pal.md : pal.dk)));
      partBuf[idx] = pB;
      matBuf[idx] = m;
    }
  }
  const cy = iy + (ih - 1) * 0.5;
  const ry = ih * 0.48;
  s.disc(ix + 3, cy, 3.6, ry, pal.b, partCap, mat);
  s.disc(ix + 2.4, cy - 1, 2.5, ry * 0.68, pal.lt, partCap, mat);
  s.disc(ix + 2.0, cy - 2, 1.5, ry * 0.36, pal.hi, partCap, mat);
}

// 2.5D 倒角八角形雕石须弥台座（精确控制底行 maxY = topY + topH + frontH - 1）
function drawOctagonPlinth(s, cx, topY, halfW, topH, frontH, pal, partTop = 1, partFront = 2, mat = MAT.SOLID) {
  const icx = Math.round(cx);
  const iy0 = Math.round(topY);
  const hw = Math.max(6, Math.round(halfW));
  const th = Math.max(3, Math.round(topH));
  const fh = Math.max(3, Math.round(frontH));
  const cham = Math.max(2, Math.round(Math.min(hw * 0.32, th * 0.75)));
  const sw = s.w, sh = s.h;
  const u32 = s.u32, partBuf = s.part, matBuf = s.mat;
  const pT = partTop & 255, pF = partFront & 255, m = mat & 255;

  for (let dy = 0; dy < th; dy++) {
    const py = iy0 + dy;
    if (py < 0 || py >= sh) continue;
    let cut = 0;
    if (dy < cham) cut = cham - dy;
    else if (dy >= th - cham) cut = dy - (th - cham - 1);
    const x0 = icx - hw + cut;
    const x1 = icx + hw - cut;
    const invSpan = 0.54 / Math.max(1, x1 - x0);
    const yn = dy / Math.max(1, th - 1);
    const yTerm = yn * 0.46;
    const xs = Math.max(0, x0), xe = Math.min(sw - 1, x1);
    const rowOff = py * sw;
    for (let px = xs; px <= xe; px++) {
      const shade = (px - x0) * invSpan + yTerm;
      const idx = rowOff + px;
      u32[idx] = (dy === 0 || (px <= x0 + 1 && yn < 0.65) || shade < 0.34) ? pal.hi : (shade < 0.66 ? pal.lt : pal.b);
      partBuf[idx] = pT;
      matBuf[idx] = m;
    }
  }

  const fy0 = iy0 + th;
  const leftSplit = icx - hw + cham + 2;
  const rightSplit = icx + hw - cham - 2;
  for (let dy = 0; dy < fh; dy++) {
    const py = fy0 + dy;
    if (py < 0 || py >= sh) continue;
    const yn = dy / Math.max(1, fh - 1);
    const cut = dy === fh - 1 ? Math.min(2, cham) : 0;
    const xs = Math.max(0, icx - hw + cut);
    const xe = Math.min(sw - 1, icx + hw - cut);
    const rowOff = py * sw;
    for (let px = xs; px <= xe; px++) {
      let col;
      if (dy === fh - 1) col = px < leftSplit ? pal.md : pal.dk;
      else if (px < leftSplit) col = yn < 0.45 ? pal.lt : pal.b;
      else if (px <= rightSplit) col = yn < 0.25 ? pal.b : (yn < 0.72 ? pal.md : pal.dk);
      else col = yn < 0.35 ? pal.md : pal.dk;
      const idx = rowOff + px;
      u32[idx] = col;
      partBuf[idx] = pF;
      matBuf[idx] = m;
    }
  }
}

// 顶视角/斜俯视 2.5D 八角大型石坛（直接写入 typed array，极速零分配）
function fillOctagonFlat(s, x, y, w, h, cham, pal, partId, mat = MAT.SOLID) {
  const ix = Math.round(x);
  const iy = Math.round(y);
  const iw = Math.round(w);
  const ih = Math.round(h);
  const c = Math.max(2, Math.round(cham));
  const invW = 0.52 / Math.max(1, iw - 1);
  const invH = 0.48 / Math.max(1, ih - 1);
  const sw = s.w, sh = s.h;
  const u32 = s.u32, partBuf = s.part, matBuf = s.mat;
  const p = partId & 255, m = mat & 255;

  for (let dy = 0; dy < ih; dy++) {
    const py = iy + dy;
    if (py < 0 || py >= sh) continue;
    let cut = 0;
    if (dy < c) cut = c - dy;
    else if (dy >= ih - c) cut = dy - (ih - c - 1);
    const x0 = ix + cut;
    const x1 = ix + iw - 1 - cut;
    const xs = Math.max(0, x0), xe = Math.min(sw - 1, x1);
    const yTerm = dy * invH;
    const rowOff = py * sw;
    for (let px = xs; px <= xe; px++) {
      const shade = (px - ix) * invW + yTerm;
      const idx = rowOff + px;
      u32[idx] = ((dy <= 1 || px <= x0 + 1) && shade < 0.55) || shade < 0.30
        ? pal.hi
        : (shade < 0.56 ? pal.lt : (shade < 0.80 ? pal.b : pal.md));
      partBuf[idx] = p;
      matBuf[idx] = m;
    }
  }
}

// 宋式琉璃屋脊与双端鸱吻翘角（严格内收防止触边）
function crownSongRidge(s, x, y, w, roofH, ridgePal, partRidge) {
  const rx = Math.round(x) + 3;
  const rw = Math.max(6, Math.round(w) - 6);
  const ry = Math.round(y);
  s.rect(rx, ry - 1, rw, 2, ridgePal.b, partRidge, MAT.METAL);
  s.rect(rx + 1, ry - 1, Math.max(2, Math.round(rw * 0.68)), 1, ridgePal.hi, partRidge, MAT.METAL);
  // 左右鸱吻脊兽
  s.rect(rx - 1, ry - 3, 3, 3, ridgePal.lt, partRidge, LOCK_METAL);
  s.px(rx - 1, ry - 3, ridgePal.hi, partRidge, LOCK_METAL);
  s.rect(rx + rw - 2, ry - 3, 3, 3, ridgePal.md, partRidge, LOCK_METAL);
  s.px(rx + rw - 2, ry - 3, ridgePal.lt, partRidge, LOCK_METAL);
  // 左右飞檐金饰角
  const ey = ry + roofH - 3;
  s.rect(Math.max(2, Math.round(x) - 1), ey, 3, 2, ridgePal.lt, partRidge, LOCK_METAL);
  s.rect(Math.min(s.w - 5, Math.round(x + w) - 2), ey, 3, 2, ridgePal.md, partRidge, LOCK_METAL);
}

export function registerHdBuildingsSect(bank) {
  if (!bank || !bank.buildings || typeof document === 'undefined') return;
  const B = bank.buildings;
  registerScholarsCourt(B);
  registerRoomArt(bank);

  // 清理旧版 1x 子帧残留，确保 getBuildingSprite(id, frame) 直通新版 2x Hi-Bit 资产
  delete B.spirit_lamp_0;
  delete B.spirit_lamp_1;
  delete B.academy_0;
  delete B.academy_1;

  // =========================================================================
  // 一、1x1 宗门、生存、奇观、市井与农牧建筑（37 座主建筑 + 动态帧）
  // =========================================================================

  // 1. spirit_lamp — 宋韵青铜青玉霓虹聚灵宫灯（EMISSIVE #1/3）
  B.spirit_lamp = mkBld(64, 76, (s) => {
    // 八角青石须弥底座 (maxY=72 -> Sel-Out 73 -> botPad=2)
    drawOctagonPlinth(s, 32, 57, 16, 6, 10, ST, 1, 2, MAT.SOLID);
    s.box25D(22, 52, 20, 4, 3, BZ, 3, MAT.METAL);
    // 修长青铜鎏金灯柱与中腰宝箍
    drawCylinderV(s, 29, 31, 6, 22, 0, IK, 4, 4, MAT.METAL);
    s.box25D(27, 41, 10, 3, 2, GD, 5, MAT.METAL);
    // 灯托莲瓣座与绛红双流苏
    s.box25D(20, 27, 24, 3, 2, BZ, 6, MAT.METAL);
    s.rect(20, 30, 3, 8, LQ.lt, 7, LOCK_SOLID);
    s.rect(21, 30, 2, 8, LQ.md, 7, LOCK_SOLID);
    s.px(20, 38, GD.hi, 7, LOCK_METAL);
    s.rect(41, 30, 3, 8, LQ.md, 7, LOCK_SOLID);
    s.rect(42, 30, 2, 8, LQ.dk, 7, LOCK_SOLID);
    s.px(42, 38, GD.b, 7, LOCK_METAL);
    // 六角宫灯青铜镂空框与自发光青玉灵芯（MAT.EMISSIVE #1/3）
    s.rect(21, 15, 22, 12, IK.md, 8, MAT.METAL);
    s.rect(21, 15, 3, 12, BZ.lt, 8, MAT.METAL);
    s.rect(40, 15, 3, 12, BZ.dk, 8, MAT.METAL);
    s.rect(24, 16, 16, 10, JD.b, 9, MAT.EMISSIVE);
    s.disc(32, 21, 6.5, 4.5, JD.lt, 9, MAT.EMISSIVE);
    s.disc(31, 20, 3.8, 2.8, JD.hi, 9, MAT.EMISSIVE);
    s.rect(31, 15, 2, 12, BZ.b, 8, LOCK_METAL);
    // 六角飞檐鎏金宝盖与青玉顶珠
    s.roof25D(15, 7, 34, 9, ROOF_TEAL, 10, MAT.SOLID, { eaveFlare: 4, tileStep: 4, partRidge: 11 });
    s.disc(32, 5, 2.6, 2.4, GD.lt, 11, MAT.METAL);
    s.px(31, 4, GD.hi, 11, LOCK_METAL);
  }, { emissiveHue: 'cyan' });

  // 2. array_pillar + array_pillar_0..3 — 4 帧脉动青玉符文方尖阵柱（锁死底座与总高，0 自发光）
  for (let f = 0; f < 4; f++) {
    B[`array_pillar_${f}`] = mkBld(64, 80, (s) => {
      // 底部八角石台 + 青铜覆莲座（4 帧完全一致，maxY=76 -> botPad=2）
      drawOctagonPlinth(s, 32, 60, 19, 6, 11, ST, 1, 2, MAT.SOLID);
      s.box25D(19, 54, 26, 5, 3, BZ, 3, MAT.METAL, { rivets: true, rivetPal: GD });
      // 汉白玉与青玉方尖碑柱身（part 4，左上亮白玉、右下青灰影）
      for (let y = 16; y <= 54; y++) {
        const t = (y - 16) / 38;
        const hw = Math.round(5 + t * 3.5);
        const x0 = 32 - hw;
        const x1 = 32 + hw;
        const span = Math.max(1, x1 - x0);
        for (let x = x0; x <= x1; x++) {
          const xn = (x - x0) / span;
          const shade = xn * 0.64 + t * 0.36;
          let col;
          if (shade < 0.24) col = MARBLE.hi;
          else if (shade < 0.48) col = MARBLE.lt;
          else if (shade < 0.72) col = ST.lt;
          else col = ST.md;
          s.px(x, y, col, 4, MAT.SOLID);
        }
      }
      // 碑顶固定方尖石刹冠（锁定 minY=5 在 4 帧完全恒定，确保 baseCutY 零漂移！）
      for (let dy = 0; dy < 11; dy++) {
        const y = 5 + dy;
        const hw = Math.max(1, Math.round((dy / 10) * 5));
        for (let x = 32 - hw; x <= 32 + hw; x++) {
          const isLeft = x <= 32;
          s.px(x, y, isLeft ? (dy < 5 ? JD.hi : JD.lt) : (dy < 5 ? JD.b : JD.md), 5, MAT.CRYSTAL);
        }
      }
      // 上下青铜锁灵金箍
      s.box25D(24, 20, 16, 3, 2, GD, 6, MAT.METAL);
      s.box25D(22, 47, 20, 3, 2, GD, 6, MAT.METAL);
      // 柱心 4 帧流转青玉晶石符纹槽（纯 MAT.CRYSTAL + MAT.STAMP_LOCK，0 EMISSIVE）
      const runePal = (f === 1 || f === 2) ? CR : JD;
      s.rect(30, 25, 4, 21, JD.dk, 7, LOCK_CRYSTAL);
      s.rect(30, 26, 3, 19, runePal.b, 7, LOCK_CRYSTAL);
      s.rect(30, 26, 2, 12, runePal.lt, 7, LOCK_CRYSTAL);
      const pulseY = 27 + f * 4;
      s.rect(30, pulseY, 3, 4, JD.hi, 7, LOCK_CRYSTAL);
      s.px(30, pulseY, '#ffffff', 7, MAT.SPARKLE);
      // 左右对称微浮灵屑（面积 <= 4px，不改变主体重心）
      const my = (f % 2 === 0) ? 0 : -2;
      s.rect(18, 28 + my, 2, 2, JD.hi, 8, MAT.SPARKLE);
      s.rect(44, 32 - my, 2, 2, CR.hi, 8, MAT.SPARKLE);
    });
  }
  B.array_pillar = B.array_pillar_0;

  // 3. academy — 天工悟道书院（二阶宋式博古书架 + 竹简卷轴 + 青瓷砚台 + 黄铜浑天仪）
  B.academy = mkBld(64, 72, (s) => {
    // 青石阶台底座 (y=53..68 -> maxY=68 -> botPad=2)
    s.box25D(6, 53, 52, 12, 4, ST, 1, MAT.SOLID);
    // 后排高耸宋式博古藏书木架（part 2..3）
    s.box25D(9, 10, 46, 26, 4, DARK_WOOD, 2, MAT.SOLID);
    s.rect(12, 15, 18, 8, IK.dk, 2, MAT.SOLID);
    s.rect(34, 15, 18, 8, IK.dk, 2, MAT.SOLID);
    s.rect(12, 25, 18, 8, IK.dk, 2, MAT.SOLID);
    s.rect(34, 25, 18, 8, IK.dk, 2, MAT.SOLID);
    // 书格内整齐叠放的竹简与青缃典籍（stamp 锁定细节）
    s.stamp([
      'bbggccrr..yybbgg',
      'bbggccrr..yybbgg',
      'ddmmttkk..mmddmm',
    ], {
      b: JD.lt, d: JD.md, g: BAMBOO.lt, m: BAMBOO.md,
      c: SILK_CREAM.hi, t: SILK_CREAM.b, r: LQ.lt, k: LQ.md, y: GD.lt,
    }, 13, 18, 3, MAT.SOLID);
    s.stamp([
      'yyccbbgg..rrccyy',
      'yyccbbgg..rrccyy',
      'mmttddmm..kkttmm',
    ], {
      b: JD.lt, d: JD.md, g: BAMBOO.lt, m: BAMBOO.md,
      c: SILK_CREAM.hi, t: SILK_CREAM.b, r: LQ.lt, k: LQ.md, y: GD.lt,
    }, 35, 18, 3, MAT.SOLID);
    s.stamp([
      'ssss..pppp..bbbb',
      'ssss..pppp..bbbb',
    ], { s: STRAW.lt, p: SILK_CREAM.lt, b: JD.b }, 13, 28, 3, MAT.SOLID);
    // 顶部书院匾额金饰
    s.box25D(23, 7, 18, 4, 2, LQ, 4, MAT.SOLID);
    s.rect(26, 9, 12, 2, GD.hi, 4, LOCK_METAL);

    // 前排宽厚讲学大书案（part 5）
    s.rect(10, 44, 5, 16, TM.b, 5, MAT.SOLID);
    s.rect(10, 44, 2, 16, TM.lt, 5, MAT.SOLID);
    s.rect(49, 44, 5, 16, TM.dk, 5, MAT.SOLID);
    s.box25D(7, 32, 50, 13, 7, TM, 6, MAT.SOLID);
    // 案前朱漆垂帷与金云纹
    s.box25D(22, 43, 20, 13, 2, LQ, 7, MAT.SOLID);
    s.rect(27, 48, 10, 4, GD.lt, 7, LOCK_METAL);
    s.rect(27, 48, 5, 2, GD.hi, 7, LOCK_METAL);

    // 桌面左侧：成摞竹简书卷与展开宣纸经卷（part 8）
    s.box25D(11, 29, 11, 4, 3, STRAW, 8, MAT.SOLID);
    s.rect(13, 30, 7, 1, LQ.b, 8, LOCK_SOLID);
    s.rect(23, 33, 13, 6, SILK_CREAM.hi, 8, MAT.SOLID);
    s.rect(25, 35, 9, 1, IK.b, 8, LOCK_SOLID);
    s.rect(25, 37, 7, 1, JD.md, 8, LOCK_SOLID);
    // 桌面中左：温润青瓷砚台与墨池（part 9）
    s.box25D(14, 35, 7, 3, 3, JD, 9, MAT.CRYSTAL);
    s.rect(16, 36, 3, 2, IK.dk, 9, LOCK_SOLID);

    // 桌面右侧：精工黄铜浑天仪（底座 + 交错双铜环 + 青玉天枢核，part 10）
    s.rect(43, 35, 8, 3, BZ.md, 10, MAT.METAL);
    s.rect(46, 31, 2, 5, BZ.b, 10, MAT.METAL);
    s.disc(47, 26, 6.2, 6.2, BZ.md, 10, MAT.METAL);
    s.disc(46.5, 25.5, 5.0, 5.0, BZ.lt, 10, MAT.METAL);
    s.disc(47, 26, 3.6, 3.6, IK.dk, 2, MAT.SOLID);
    s.line(42, 23, 52, 29, GD.hi, { part: 10, mat: LOCK_METAL, w: 1, pp: true });
    s.line(42, 29, 52, 23, BZ.lt, { part: 10, mat: LOCK_METAL, w: 1, pp: true });
    s.disc(46.8, 25.8, 2.0, 2.0, JD.hi, 11, LOCK_CRYSTAL);
  });

  registerTramArt(bank);

  // 5. stone_floor — 64x64 青石神行方砖（雕花青玉风纹嵌饰，严格保持 botPad=2 通过建筑质检！）
  B.stone_floor = mkBld(64, 64, (s) => {
    // 2.5D 厚切青石板地砖 (y=8..60, depth=44, front=9 -> 8+44+9=61 -> y=8..60 -> Sel-Out 61 -> botPad=2)
    s.box25D(5, 8, 54, 8, 45, ST, 1, MAT.SOLID);
    // 砖面十字错缝浅刻石槽（左上高光倒角 + 右下暗槽）
    s.rect(7, 30, 50, 1, ST.md, 1, LOCK_SOLID);
    s.rect(7, 31, 46, 1, ST.hi, 1, LOCK_SOLID);
    s.rect(31, 10, 1, 20, ST.md, 1, LOCK_SOLID);
    s.rect(32, 10, 1, 19, ST.hi, 1, LOCK_SOLID);
    // 四角青铜镇地锚钉
    for (const [rx, ry] of [[9, 12], [52, 12], [9, 48], [52, 48]]) {
      s.rect(rx, ry, 3, 2, BZ.b, 2, LOCK_METAL);
      s.px(rx, ry, BZ.hi, 2, LOCK_METAL);
    }
    // 中央神行青玉菱形云风阵印（part 3，纯 MAT.CRYSTAL，左上亮青玉、右下深碧）
    s.stamp([
      '.....hhh.....',
      '....hlllb....',
      '...hll.bbb...',
      '..hll.H.bbb..',
      '.hll.HHH.bbd.',
      'hll.HHbmd.bbd',
      '.llb.bmd.bdd.',
      '..bbb.d.bdd..',
      '...bbb.bdd...',
      '....bbddd....',
      '.....ddd.....',
    ], {
      h: [JD.hi, MAT.CRYSTAL],
      H: [CR.hi, MAT.CRYSTAL],
      l: [JD.lt, MAT.CRYSTAL],
      b: [JD.b, MAT.CRYSTAL],
      m: [JD.md, MAT.CRYSTAL],
      d: [JD.dk, MAT.CRYSTAL],
    }, 25, 25, 3, MAT.CRYSTAL);
  });

  // 6. med_bed + med_bed_0, med_bed_1 — 紫檀寒玉灵疗榻（丝绸药枕 + 朱锦衾 + 艾灸铜香炉，锁死底座）
  for (let f = 0; f < 2; f++) {
    B[`med_bed_${f}`] = mkBld(64, 72, (s) => {
      // 后排紫檀雕花围屏栏杆（固定顶高 y=18，part 1）
      s.box25D(8, 18, 40, 14, 3, DARK_WOOD, 1, MAT.SOLID);
      s.rect(12, 23, 32, 6, TM.b, 1, MAT.SOLID);
      s.rect(12, 23, 20, 2, TM.lt, 1, MAT.SOLID);
      // 灵疗榻主床架与四足（落底 y=68 -> botPad=2，双帧 100% 锁定，part 2）
      s.rect(8, 52, 5, 17, DARK_WOOD.b, 2, MAT.SOLID);
      s.rect(8, 52, 2, 17, DARK_WOOD.lt, 2, MAT.SOLID);
      s.rect(43, 52, 5, 17, DARK_WOOD.dk, 2, MAT.SOLID);
      s.box25D(7, 32, 42, 11, 14, DARK_WOOD, 2, MAT.SOLID, { rivets: true, rivetPal: GD });

      // 床面温润青白寒玉疗伤板（part 3）
      s.box25D(10, 33, 36, 2, 11, JD, 3, MAT.CRYSTAL);
      // 左侧素绢草本软枕（part 4）
      s.box25D(11, 31, 9, 4, 9, SILK_CREAM, 4, MAT.SOLID);
      s.rect(14, 33, 3, 5, FL.b, 4, LOCK_ORGANIC);
      // 右侧朱砂金边锦衾（part 5）
      s.box25D(24, 33, 21, 3, 11, LQ, 5, MAT.SOLID);
      s.rect(24, 33, 2, 11, GD.lt, 5, LOCK_METAL);
      s.rect(24, 33, 2, 5, GD.hi, 5, LOCK_METAL);

      // 床侧地面三足青铜艾灸温脉香炉（落底 y=68，part 6）
      s.rect(52, 62, 2, 7, BZ.b, 6, MAT.METAL);
      s.rect(57, 62, 2, 7, BZ.dk, 6, MAT.METAL);
      drawCylinderV(s, 51, 51, 9, 12, 2.5, BZ, 6, 7, MAT.METAL);
      s.rect(53, 50, 4, 2, EM.lt, 7, LOCK_SOLID);
      // 双帧袅袅回春药气微粒（MAT.SPARKLE <= 4px，不扰动底盘重心）
      const lift = f === 0 ? 0 : -2;
      s.rect(54, 43 + lift, 2, 2, JD.hi, 8, MAT.SPARKLE);
      s.px(56, 38 - lift, FL.hi, 8, MAT.SPARKLE);
      s.px(28 + f * 3, 28, JD.hi, 8, MAT.SPARKLE);
    });
  }
  B.med_bed = B.med_bed_0;

  // 7. training_dummy — 铁梨木演武木人桩（八角镇石座 + 铜箍击打带 + 草靶绑带）
  B.training_dummy = mkBld(64, 72, (s) => {
    // 八角青石配重底座 (maxY=68 -> botPad=2)
    drawOctagonPlinth(s, 32, 54, 17, 6, 9, ST, 1, 2, MAT.SOLID);
    s.box25D(25, 51, 14, 4, 3, IK, 3, MAT.METAL);

    // 左后横伸桩臂与低位扫堂腿铁木弯臂（part 4）
    s.box25D(12, 25, 16, 3, 3, TM, 4, MAT.SOLID);
    s.box25D(15, 43, 13, 3, 2, IK, 4, MAT.METAL);

    // 粗壮铁梨木主桩柱（y=10..52，part 5..6）
    drawCylinderV(s, 27, 10, 10, 43, 3, DARK_WOOD, 5, 6, MAT.SOLID);
    // 上下双道铆钉青铜防裂击打箍（part 7）
    s.box25D(26, 16, 12, 3, 2, BZ, 7, MAT.METAL);
    s.box25D(26, 39, 12, 3, 2, BZ, 7, MAT.METAL);

    // 中胸厚缠金麦草绳护靶与朱砂靶心（part 8）
    drawCylinderV(s, 25, 23, 14, 14, 2, STRAW, 8, 8, MAT.ORGANIC);
    for (let ry = 26; ry <= 34; ry += 3) {
      s.rect(26, ry, 12, 1, STRAW.md, 8, LOCK_ORGANIC);
    }
    s.disc(31, 30, 3.0, 3.0, LQ.b, 9, LOCK_SOLID);
    s.px(30, 29, GD.hi, 9, LOCK_METAL);

    // 右前斜伸迎手木桩臂与垂挂朱红武穗（part 10）
    s.box25D(36, 28, 16, 3, 3, DARK_WOOD, 10, MAT.SOLID);
    s.rect(47, 34, 3, 6, LQ.b, 10, LOCK_SOLID);
    s.px(47, 34, GD.hi, 10, LOCK_METAL);
  });

  // 8. memorial_stele + memorial_stele_0..3 — 赑屃驮碑英烈功德碑（4 帧金铭微烁与香烟，锁死底座与碑顶）
  for (let f = 0; f < 4; f++) {
    B[`memorial_stele_${f}`] = mkBld(64, 80, (s) => {
      // 底层青石祭台（落底 y=76 -> botPad=2，4 帧恒定，part 1）
      s.box25D(8, 62, 48, 10, 5, ST, 1, MAT.SOLID);
      // 雕石赑屃神龟碑座（龟甲左亮右暗 + 左前昂首碑兽头，part 2..3）
      s.disc(33, 57, 15, 7, ST.md, 2, MAT.SOLID);
      s.disc(31, 55, 13, 5.5, ST.b, 2, MAT.SOLID);
      s.disc(28, 53, 8.5, 3.8, ST.lt, 2, MAT.SOLID);
      s.disc(26, 52, 4.5, 2.0, ST.hi, 2, MAT.SOLID);
      s.box25D(12, 52, 8, 6, 4, ST, 3, MAT.SOLID);
      s.px(13, 54, GD.hi, 3, LOCK_METAL);

      // 厚重玄墨石碑身（part 4）与蟠龙螭首碑冠（锁定顶高 minY=6，part 5）
      s.box25D(20, 14, 24, 37, 4, IK, 4, MAT.SOLID);
      s.disc(32, 13, 13, 7, ST.md, 5, MAT.SOLID);
      s.disc(30, 11, 10, 5, ST.lt, 5, MAT.SOLID);
      s.disc(27, 9, 5.5, 2.8, ST.hi, 5, MAT.SOLID);
      // 碑额鎏金篆牌
      s.box25D(27, 11, 10, 5, 2, GD, 6, MAT.METAL);

      // 碑心三列竖排鎏金功德铭文（stamp 永久保真）
      s.stamp([
        'G..g..m',
        'g..G..d',
        '...g...',
        'G..G..m',
        'g.....d',
        'G..g..m',
        'g..G...',
        '...g..d',
        'G..m..m',
        'g..d..d',
      ], {
        G: [GD.hi, MAT.METAL],
        g: [GD.lt, MAT.METAL],
        m: [GD.b, MAT.METAL],
        d: [BZ.b, MAT.METAL],
      }, 28, 22, 7, MAT.METAL);

      // 碑前青铜小香炉与 4 帧轻飘香烟 + 铭文流金星点
      s.box25D(28, 59, 8, 4, 2, BZ, 8, MAT.METAL);
      s.rect(31, 58, 2, 1, EM.hi, 8, LOCK_SOLID);
      const sx = 31 + (f === 1 ? 1 : (f === 3 ? -1 : 0));
      s.px(sx, 55 - (f % 2), SILK_CREAM.hi, 9, MAT.SPARKLE);
      s.px(32 - (sx - 31), 52 - (f % 2), ST.hi, 9, MAT.SPARKLE);
      s.px(28 + (f % 3) * 3, 24 + f * 3, '#ffffff', 9, MAT.SPARKLE);
    });
  }
  B.memorial_stele = B.memorial_stele_0;

  // 9. wonder_taiji — 64x88 奇观·太极聚灵宝塔（三层八角飞檐青绿琉璃塔 + 自发光太极青玉刹珠，EMISSIVE #2/3）
  B.wonder_taiji = mkBld(64, 88, (s) => {
    // 汉白玉八角重台须弥座与正中御阶 (maxY=84 -> botPad=2)
    drawOctagonPlinth(s, 32, 68, 26, 7, 10, MARBLE, 1, 2, MAT.SOLID);
    s.box25D(25, 73, 14, 9, 3, ST, 3, MAT.SOLID);
    s.rect(27, 75, 10, 1, MARBLE.hi, 3, LOCK_SOLID);
    s.rect(27, 78, 10, 1, MARBLE.lt, 3, LOCK_SOLID);

    // 一层八角朱柱粉墙塔身与拱门
    s.box25D(15, 53, 34, 15, 3, MARBLE, 4, MAT.SOLID);
    for (const px0 of [15, 23, 39, 46]) {
      s.rect(px0, 56, 3, 14, px0 < 32 ? LQ.lt : LQ.md, 4, LOCK_SOLID);
    }
    s.rect(28, 59, 8, 11, IK.dk, 5, MAT.SOLID);
    s.rect(29, 60, 6, 9, JD.md, 5, LOCK_CRYSTAL);
    s.rect(29, 60, 3, 5, JD.hi, 5, LOCK_CRYSTAL);
    // 一层青绿琉璃宽阔飞檐
    s.roof25D(8, 43, 48, 12, ROOF_TEAL, 6, MAT.SOLID, { eaveFlare: 5, tileStep: 4, partRidge: 7 });
    crownSongRidge(s, 8, 43, 48, 12, GD, 7);

    // 二层阁身与重檐
    s.box25D(19, 34, 26, 10, 2, MARBLE, 8, MAT.SOLID);
    for (const px0 of [19, 42]) {
      s.rect(px0, 36, 3, 8, px0 < 32 ? LQ.lt : LQ.md, 8, LOCK_SOLID);
    }
    s.rect(29, 37, 6, 7, IK.dk, 8, MAT.SOLID);
    s.rect(30, 38, 4, 5, JD.lt, 8, LOCK_CRYSTAL);
    s.roof25D(13, 25, 38, 10, ROOF_TEAL, 9, MAT.SOLID, { eaveFlare: 4, tileStep: 4, partRidge: 10 });
    crownSongRidge(s, 13, 25, 38, 10, GD, 10);

    // 三层八角攒尖琉璃顶与黄金相轮塔刹
    s.box25D(23, 19, 18, 7, 2, LQ, 11, MAT.SOLID);
    s.roof25D(17, 11, 30, 9, ROOF_TEAL, 12, MAT.SOLID, { eaveFlare: 4, tileStep: 4, partRidge: 13 });
    s.rect(30, 9, 4, 3, GD.lt, 13, MAT.METAL);
    // 塔顶悬浮自发光太极青玉灵珠（MAT.EMISSIVE #2/3）
    s.disc(32, 6, 4.2, 4.2, JD.b, 14, MAT.EMISSIVE);
    s.disc(31.2, 5.2, 2.8, 2.8, JD.lt, 14, MAT.EMISSIVE);
    s.disc(30.6, 4.6, 1.6, 1.6, JD.hi, 14, MAT.EMISSIVE);
  }, { emissiveHue: 'cyan' });

  // 10. wonder_stargate — 64x88 奇观·飞升星门（青铜白玉登仙坛 + 八卦青玉金环 + 自发光太虚星门核，EMISSIVE #3/3）
  B.wonder_stargate = mkBld(64, 88, (s) => {
    // 双层汉白玉与青石登仙台阶祭坛 (maxY=84 -> botPad=2)
    drawOctagonPlinth(s, 32, 69, 27, 6, 10, ST, 1, 2, MAT.SOLID);
    drawOctagonPlinth(s, 32, 61, 21, 5, 6, MARBLE, 3, 4, MAT.SOLID);
    // 中轴登仙玉阶
    s.box25D(25, 71, 14, 10, 4, MARBLE, 5, MAT.SOLID);
    // 左右镇坛青铜龙柱托座
    s.box25D(10, 46, 8, 18, 3, BZ, 6, MAT.METAL);
    s.box25D(46, 46, 8, 18, 3, BZ, 7, MAT.METAL);

    // 巍峨青铜鎏金八卦巨型星环（外半径 23，内孔半径 15，严格左上高光右下暗铜，part 8）
    const cx = 32, cy = 34;
    for (let y = 9; y <= 59; y++) {
      for (let x = 7; x <= 57; x++) {
        const dx = x - cx;
        const dy = y - cy;
        const r = Math.hypot(dx, dy);
        if (r < 14.5 || r > 23.2) continue;
        const light = (-dx * 0.65 - dy * 0.76) / 23.2;
        const isInnerRim = r < 16.4;
        const pal = isInnerRim ? GD : BZ;
        let col;
        if (light > 0.45) col = pal.hi;
        else if (light > 0.12) col = pal.lt;
        else if (light > -0.22) col = pal.b;
        else if (light > -0.55) col = pal.md;
        else col = pal.dk;
        s.px(x, y, col, 8, MAT.METAL);
      }
    }
    // 星环八方位镶嵌青玉卦石（MAT.CRYSTAL，非自发光）
    for (let k = 0; k < 8; k++) {
      const ang = (k * Math.PI) / 4;
      const gx = Math.round(cx + Math.cos(ang) * 19);
      const gy = Math.round(cy + Math.sin(ang) * 19);
      s.rect(gx - 1, gy - 1, 3, 3, k >= 3 && k <= 6 ? JD.hi : JD.b, 9, LOCK_CRYSTAL);
    }

    // 星门中央太虚虫洞自发光星璇核心（MAT.EMISSIVE #3/3）
    s.disc(cx, cy, 14.2, 14.2, PURPLE_QI.dk, 10, MAT.SOLID);
    s.disc(cx, cy, 11.8, 11.8, PURPLE_QI.b, 11, MAT.EMISSIVE);
    s.disc(cx - 0.5, cy - 0.5, 9.0, 9.0, JD.b, 11, MAT.EMISSIVE);
    s.disc(cx - 1.0, cy - 1.0, 6.2, 6.2, JD.lt, 11, MAT.EMISSIVE);
    s.disc(cx - 1.4, cy - 1.4, 3.4, 3.4, CR.hi, 11, MAT.EMISSIVE);
  }, { emissiveHue: 'cyan' });

  // 11. spiral_stair — 八角雕石盘旋地宫石阶（向幽暗深渊螺旋下行）
  B.spiral_stair = mkBld(64, 72, (s) => {
    // 八角厚重青石井栏护墙 (maxY=68 -> botPad=2)
    drawOctagonPlinth(s, 32, 22, 26, 30, 17, ST, 1, 2, MAT.SOLID);
    // 中央深邃八角地宫竖井深渊（part 3）
    s.disc(32, 36, 19, 11.5, IK.dk, 3, MAT.SOLID);
    s.disc(32, 34, 18, 10.5, '#090712', 3, MAT.SOLID);

    // 顺时针逐级盘旋下沉的扇形青石踏步（由左上亮阶向右下渐入幽暗，part 4）
    const steps = [
      [16, 30, 13, 4, ST.hi, ST.lt],
      [19, 25, 13, 4, ST.lt, ST.b],
      [27, 23, 13, 4, ST.lt, ST.b],
      [35, 26, 12, 4, ST.b,  ST.md],
      [37, 31, 12, 4, ST.md, ST.dk],
      [34, 36, 11, 4, IK.b,  IK.md],
      [26, 39, 10, 3, IK.md, IK.dk],
    ];
    for (const [sx, sy, sw, sh, cTop, cSide] of steps) {
      s.rect(sx, sy, sw, sh, cSide, 4, LOCK_SOLID);
      s.rect(sx, sy, sw - 1, Math.max(1, sh - 2), cTop, 4, LOCK_SOLID);
    }
    // 盘旋中轴雕花青石中心柱（part 5）
    drawCylinderV(s, 29, 22, 6, 21, 2, ST, 5, 6, MAT.SOLID);
    // 四角青铜镇井柱头
    for (const [px0, py0] of [[10, 26], [51, 26], [14, 46], [47, 46]]) {
      s.box25D(px0, py0, 4, 4, 2, BZ, 7, MAT.METAL);
    }
  });

  // 12. magma_smelter — 黑曜青铜地热熔矿炉（炽热熔岩炉栅，0 自发光）
  B.magma_smelter = mkBld(64, 76, (s) => {
    // 黑曜玄岩八角重基座 (maxY=72 -> botPad=2)
    drawOctagonPlinth(s, 32, 56, 23, 7, 10, OBSIDIAN, 1, 2, MAT.SOLID);
    // 后上双赤铜排烟短管（part 3）
    drawCylinderV(s, 17, 10, 8, 14, 2, COPPER, 3, 4, MAT.METAL);
    drawCylinderV(s, 39, 12, 8, 12, 2, COPPER, 3, 4, MAT.METAL);

    // 浑厚黑曜石坩埚主炉身与双道青铜铆箍（part 5..7）
    drawCylinderV(s, 13, 20, 38, 39, 6, OBSIDIAN, 5, 6, MAT.SOLID);
    s.box25D(12, 27, 40, 4, 2, BZ, 7, MAT.METAL, { rivets: true, rivetPal: GD });
    s.box25D(12, 48, 40, 4, 2, BZ, 7, MAT.METAL, { rivets: true, rivetPal: GD });
    // 顶部坩埚熔池金红炽浆（0 EMISSIVE，纯高饱和色阶）
    s.disc(32, 20, 12, 3.5, EM.md, 8, MAT.SOLID);
    s.disc(31, 19.6, 8.5, 2.4, EM.lt, 8, MAT.SOLID);
    s.disc(30, 19.4, 4.5, 1.3, EM.hi, 8, LOCK_SOLID);

    // 正面青铜炉框与炽热地火炉栅（part 9..10）
    s.box25D(20, 34, 24, 15, 2, BZ, 9, MAT.METAL);
    s.rect(23, 38, 18, 10, EM.dk, 10, MAT.SOLID);
    s.rect(23, 38, 15, 8, EM.b, 10, MAT.SOLID);
    s.rect(24, 39, 11, 5, EM.lt, 10, MAT.SOLID);
    s.rect(24, 39, 6, 3, EM.hi, 10, LOCK_SOLID);
    // 玄铁竖炉栅条
    for (const gx of [26, 30, 34, 38]) {
      s.rect(gx, 38, 2, 10, IK.dk, 9, LOCK_METAL);
    }
    // 底部前伸流金出渣嘴
    s.box25D(28, 57, 8, 6, 3, BZ, 11, MAT.METAL);
    s.rect(30, 58, 4, 3, EM.lt, 11, LOCK_SOLID);
  });

  // 13. town_well — 八角青石庭院古井（宋式青瓦四阿井亭顶 + 辘轳绳桶）
  B.town_well = mkBld(64, 76, (s) => {
    // 底部八角雕花青石井台与厚重井圈 (maxY=72 -> botPad=2)
    drawOctagonPlinth(s, 32, 58, 24, 6, 9, ST, 1, 2, MAT.SOLID);
    drawOctagonPlinth(s, 32, 43, 18, 8, 11, MARBLE, 3, 4, MAT.SOLID);
    // 井口澄澈碧泉水面（左上水光高光、右下深潭，part 5）
    s.disc(32, 47, 13, 4.5, WT.dk, 5, MAT.SOLID);
    s.disc(31, 46.6, 10.5, 3.5, WT.b, 5, MAT.SOLID);
    s.disc(28.5, 46.0, 6.5, 2.0, WT.lt, 5, MAT.SOLID);
    s.rect(25, 45, 5, 1, WT.hi, 5, LOCK_SOLID);

    // 左右朱漆木亭立柱（part 6）
    s.rect(14, 21, 4, 26, TM.b, 6, MAT.SOLID);
    s.rect(14, 21, 2, 26, TM.lt, 6, MAT.SOLID);
    s.rect(46, 21, 4, 26, DARK_WOOD.md, 6, MAT.SOLID);

    // 井架横轴麻绳辘轳、摇把与悬垂杉木水桶（part 7..8）
    drawCylinderH(s, 23, 29, 18, 6, TM, 7, 7, MAT.SOLID);
    s.rect(18, 31, 5, 2, IK.lt, 7, LOCK_METAL);
    s.rect(41, 31, 5, 2, IK.md, 7, LOCK_METAL);
    s.rect(44, 31, 2, 6, BZ.b, 7, LOCK_METAL);
    for (let rx = 27; rx <= 36; rx += 2) {
      s.rect(rx, 29, 1, 6, STRAW.lt, 7, LOCK_SOLID);
    }
    s.rect(31, 35, 2, 5, STRAW.b, 7, LOCK_SOLID);
    drawCylinderV(s, 28, 39, 8, 7, 1.5, DARK_WOOD, 8, 8, MAT.SOLID);
    s.rect(28, 41, 8, 1, BZ.lt, 8, LOCK_METAL);

    // 宋韵青黛筒瓦四阿井亭飞檐顶（part 9..10）
    s.roof25D(8, 9, 48, 14, ROOF_SLATE, 9, MAT.SOLID, { eaveFlare: 4, tileStep: 4, partRidge: 10 });
    crownSongRidge(s, 8, 9, 48, 14, BZ, 10);
  });

  // 14. town_banner — 宗门市井旌旗（抱鼓石旗座 + 朱漆高旗杆 + 绛红金纹宋式牙旗）
  B.town_banner = mkBld(64, 84, (s) => {
    // 雕花抱鼓青石旗座 (maxY=80 -> botPad=2)
    s.box25D(12, 66, 30, 10, 5, ST, 1, MAT.SOLID);
    s.box25D(18, 59, 18, 7, 3, MARBLE, 2, MAT.SOLID);
    // 拔地高耸朱漆旗杆与黄铜矛尖宝顶（x=25..29, y=5..60，part 3..4）
    drawCylinderV(s, 25, 11, 5, 50, 0, DARK_WOOD, 3, 3, MAT.SOLID);
    s.rect(25, 11, 2, 48, LQ.lt, 3, LOCK_SOLID);
    s.box25D(23, 38, 9, 3, 2, BZ, 4, MAT.METAL);
    s.stamp([
      '.H.',
      'HLb',
      'HLb',
      '.Lb',
    ], { H: GD.hi, L: GD.lt, b: BZ.md }, 26, 5, 4, MAT.METAL);

    // 横挑青铜旗桁与垂挂飘拂的宋绛金边大旌旗（part 5..7）
    s.box25D(23, 13, 31, 3, 2, BZ, 5, MAT.METAL);
    for (let dy = 0; dy < 36; dy++) {
      const py = 17 + dy;
      const wave = Math.round(Math.sin(dy * 0.22) * 1.5);
      const x0 = 29 + wave;
      const w = dy > 29 ? Math.max(6, 22 - (dy - 29) * 2) : 22;
      const yn = dy / 35;
      for (let dx = 0; dx < w; dx++) {
        const xn = dx / Math.max(1, w - 1);
        const isBorder = dx <= 1 || dx >= w - 2 || dy <= 1 || dy >= 33;
        if (isBorder) {
          const gCol = (xn * 0.5 + yn * 0.5) < 0.45 ? GD.hi : ((xn * 0.5 + yn * 0.5) < 0.75 ? GD.lt : GD.b);
          s.px(x0 + dx, py, gCol, 6, MAT.METAL);
        } else {
          const shade = xn * 0.55 + yn * 0.45;
          const lCol = shade < 0.28 ? LQ.hi : (shade < 0.56 ? LQ.lt : (shade < 0.80 ? LQ.b : LQ.md));
          s.px(x0 + dx, py, lCol, 7, MAT.SOLID);
        }
      }
    }
    // 旗心金线云纹宗徽（stamp 锁定）
    s.stamp([
      '..HHH..',
      '.HL.Lb.',
      'HL.H.Lb',
      'HL...Lb',
      '.Lbbbd.',
      '..bdd..',
    ], { H: GD.hi, L: GD.lt, b: GD.b, d: BZ.md }, 36, 26, 8, MAT.METAL);
  });

  // 15. heater — 墨家黄铜赤铜电暖炉（炽暖铜盘管护栅，0 自发光）
  B.heater = mkBld(64, 72, (s) => {
    // 玄铁隔热底座与铆钉支脚 (maxY=68 -> botPad=2)
    s.box25D(11, 56, 42, 9, 4, IK, 1, MAT.METAL, { rivets: true, rivetPal: BZ });
    // 厚重赤铜与黄铜机身圆拱柜（part 2..3）
    s.box25D(13, 21, 38, 34, 6, COPPER, 2, MAT.METAL);
    s.box25D(15, 16, 34, 5, 4, BZ, 3, MAT.METAL);
    // 两侧陶瓷绝缘散热柱（part 4）
    drawCylinderV(s, 8, 30, 5, 22, 1.5, MARBLE, 4, 4, MAT.SOLID);
    drawCylinderV(s, 51, 30, 5, 22, 1.5, ST, 4, 4, MAT.SOLID);

    // 顶盖黄铜温控压力圆表
    s.disc(32, 22, 4.2, 4.2, BZ.md, 5, MAT.METAL);
    s.disc(31.5, 21.5, 3.0, 3.0, SILK_CREAM.hi, 5, MAT.SOLID);
    s.line(31, 22, 33, 20, LQ.b, { part: 5, mat: LOCK_SOLID, w: 1, pp: true });

    // 正中暖金铜丝发热盘管腔与青铜护网横格（0 EMISSIVE，part 6..7）
    s.rect(18, 29, 28, 23, IK.dk, 6, MAT.SOLID);
    for (let cy = 32; cy <= 48; cy += 4) {
      const isUpper = cy <= 38;
      s.rect(20, cy, 24, 2, isUpper ? EM.lt : EM.b, 7, LOCK_SOLID);
      s.rect(20, cy, 13, 1, isUpper ? EM.hi : EM.lt, 7, LOCK_SOLID);
    }
    // 竖向青铜防烫护栏条
    for (const gx of [22, 28, 35, 41]) {
      s.rect(gx, 29, 2, 23, gx < 32 ? BZ.lt : BZ.md, 6, LOCK_METAL);
    }
  });

  // 16. cooler — 青瓷精钢凝霜冷气柜（赤铜散热鳍片 + 寒冰蓝导风百叶，0 自发光）
  B.cooler = mkBld(64, 72, (s) => {
    // 精钢稳固底座 (maxY=68 -> botPad=2)
    s.box25D(10, 56, 44, 9, 4, IK, 1, MAT.METAL, { rivets: true, rivetPal: ST });
    // 青瓷与冷钢双拼冷凝主机箱（part 2..3）
    s.box25D(12, 16, 40, 38, 6, ST, 2, MAT.METAL);
    s.box25D(15, 13, 34, 4, 3, JD, 3, MAT.CRYSTAL);

    // 两侧外露赤铜热交换散热鳍片（part 4）
    for (let fy = 24; fy <= 50; fy += 4) {
      s.rect(8, fy, 4, 2, COPPER.lt, 4, LOCK_METAL);
      s.rect(52, fy, 4, 2, COPPER.md, 4, LOCK_METAL);
    }

    // 上部凝霜寒玉阵盘视窗（part 5）
    s.disc(32, 29, 7.2, 7.2, IK.dk, 5, MAT.METAL);
    s.disc(31.6, 28.6, 5.6, 5.6, IC.b, 5, MAT.CRYSTAL);
    s.disc(30.6, 27.6, 3.6, 3.6, IC.lt, 5, MAT.CRYSTAL);
    s.rect(29, 26, 3, 2, IC.hi, 5, LOCK_CRYSTAL);

    // 下部双排寒冰蓝冷风导流百叶窗（0 EMISSIVE，part 6）
    s.rect(17, 40, 30, 14, IK.dk, 6, MAT.SOLID);
    for (let vy = 42; vy <= 51; vy += 3) {
      s.rect(19, vy, 11, 2, vy <= 45 ? IC.hi : IC.lt, 6, LOCK_CRYSTAL);
      s.rect(34, vy, 11, 2, vy <= 45 ? IC.lt : IC.b, 6, LOCK_CRYSTAL);
    }
  });

  // 17. prison_bed — 包铁重木囚榻（草席麻枕 + 铸铁脚镣铁环）
  B.prison_bed = mkBld(64, 68, (s) => {
    // 后侧低矮重木靠头横档（part 1）
    s.box25D(7, 23, 10, 18, 3, DARK_WOOD, 1, MAT.SOLID);
    // 粗犷包铁实木囚床框架与四条方腿（落底 y=64 -> botPad=2，part 2..3）
    s.rect(8, 48, 6, 17, DARK_WOOD.b, 2, MAT.SOLID);
    s.rect(8, 48, 2, 17, DARK_WOOD.lt, 2, MAT.SOLID);
    s.rect(50, 48, 6, 17, DARK_WOOD.dk, 2, MAT.SOLID);
    s.box25D(7, 33, 50, 10, 11, DARK_WOOD, 2, MAT.SOLID);
    // 四角玄铁包箍与铆钉（part 3）
    for (const bx of [7, 29, 51]) {
      s.rect(bx, 33, 5, 21, bx < 30 ? IK.lt : IK.md, 3, MAT.METAL);
      s.px(bx + 1, 46, ST.hi, 3, LOCK_METAL);
    }
    // 粗麻草席垫与旧草枕（part 4..5）
    s.box25D(12, 34, 41, 2, 8, STRAW, 4, MAT.ORGANIC);
    s.box25D(12, 31, 8, 3, 7, SILK_CREAM, 5, MAT.SOLID);

    // 床尾铸铁镣铐锁链与地面铁环（落底 y=64，part 6）
    s.rect(45, 51, 2, 8, IK.lt, 6, LOCK_METAL);
    s.disc(46, 61, 4.2, 3.0, IK.md, 6, MAT.METAL);
    s.disc(45.5, 60.5, 3.0, 2.0, ST.lt, 6, MAT.METAL);
    s.rect(45, 60, 2, 2, IK.dk, 6, LOCK_SOLID);
  });

  // 18. wood_fence — 宋式榫卯杉木围栏（青石柱础 + 三立柱 + 双穿枋横梁）
  B.wood_fence = mkBld(64, 68, (s) => {
    // 三座青石防潮柱础 (落底 y=64 -> botPad=2，part 1)
    for (const px0 of [7, 28, 49]) {
      s.box25D(px0, 56, 8, 6, 3, ST, 1, MAT.SOLID);
    }
    // 上下双道贯穿榫卯杉木横梁（part 2）
    s.box25D(4, 29, 56, 5, 3, TM, 2, MAT.SOLID);
    s.box25D(4, 44, 56, 5, 3, TM, 2, MAT.SOLID);
    // 三根倒角杉木立柱与方锥柱帽（左亮右稳，part 3..4）
    for (const [px0, pal] of [[8, TM], [29, TM], [50, DARK_WOOD]]) {
      s.box25D(px0, 17, 6, 38, 4, pal, 3, MAT.SOLID);
      s.box25D(px0 - 1, 14, 8, 3, 3, pal, 4, MAT.SOLID);
      // 榫头木销钉
      s.rect(px0 + 2, 33, 2, 2, DARK_WOOD.dk, 3, LOCK_SOLID);
      s.rect(px0 + 2, 48, 2, 2, DARK_WOOD.dk, 3, LOCK_SOLID);
    }
  });

  // 19. ranch_fence — 粗犷牧场原木横栏（带皮圆木桩 + 麻绳绑扎双劈木横杠）
  B.ranch_fence = mkBld(64, 68, (s) => {
    // 接地碎石护根与双粗圆木桩 (落底 y=64 -> botPad=2，part 1..2)
    s.box25D(9, 58, 10, 5, 2, ST, 1, MAT.SOLID);
    s.box25D(45, 58, 10, 5, 2, ST, 1, MAT.SOLID);
    drawCylinderV(s, 10, 16, 8, 45, 2.5, DARK_WOOD, 2, 3, MAT.SOLID);
    drawCylinderV(s, 46, 18, 8, 43, 2.5, DARK_WOOD, 2, 3, MAT.SOLID);

    // 上下双道粗劈原木横杠 + 斜撑木杆（part 4）
    s.line(17, 52, 46, 31, DARK_WOOD.b, { part: 4, mat: MAT.SOLID, w: 3 });
    s.line(17, 51, 45, 30, TM.lt, { part: 4, mat: MAT.SOLID, w: 1, pp: true });
    s.box25D(5, 26, 54, 5, 3, TM, 5, MAT.SOLID);
    s.box25D(5, 43, 54, 5, 3, TM, 5, MAT.SOLID);

    // 交叉麻绳绑扎结（part 6）
    for (const lx of [11, 47]) {
      for (const ly of [28, 45]) {
        s.rect(lx, ly, 6, 4, STRAW.b, 6, LOCK_ORGANIC);
        s.rect(lx, ly, 4, 2, STRAW.hi, 6, LOCK_ORGANIC);
      }
    }
  });

  // 20. feeding_trough — 雕木铁箍灵兽食槽（满盛金黄灵谷与鲜绿灵芽）
  B.feeding_trough = mkBld(64, 68, (s) => {
    // 左右厚实玄铁包脚木支架 (落底 y=64 -> botPad=2，part 1)
    s.box25D(9, 51, 8, 11, 3, DARK_WOOD, 1, MAT.SOLID);
    s.box25D(47, 51, 8, 11, 3, DARK_WOOD, 1, MAT.SOLID);
    s.rect(9, 61, 8, 4, IK.md, 1, MAT.METAL);
    s.rect(47, 61, 8, 4, IK.dk, 1, MAT.METAL);

    // 宽厚杉木食槽箱体与双道玄铁加固箍（part 2..3）
    s.box25D(6, 29, 52, 16, 10, TM, 2, MAT.SOLID, { rivets: true, rivetPal: BZ });
    s.rect(13, 29, 4, 26, IK.b, 3, MAT.METAL);
    s.rect(13, 29, 2, 26, ST.lt, 3, MAT.METAL);
    s.rect(47, 29, 4, 26, IK.md, 3, MAT.METAL);

    // 槽内堆满的金黄灵米谷粒（左上暖金高光、右下琥珀暗影，part 4）
    s.rect(10, 31, 44, 6, GD.md, 4, MAT.ORGANIC);
    s.disc(23, 32, 11, 4.2, GD.lt, 4, MAT.ORGANIC);
    s.disc(38, 33, 12, 4.0, GD.b, 4, MAT.ORGANIC);
    s.disc(29, 30.5, 11, 3.8, GD.lt, 4, MAT.ORGANIC);
    s.disc(22, 29.5, 7, 2.5, GD.hi, 4, MAT.ORGANIC);
    // 点缀新鲜翠绿灵草嫩叶（part 5）
    s.rect(17, 28, 4, 2, FL.hi, 5, LOCK_ORGANIC);
    s.rect(34, 30, 5, 2, FL.lt, 5, LOCK_ORGANIC);
    s.rect(43, 32, 4, 2, FL.b, 5, LOCK_ORGANIC);
  });

  // 21. feed_trough — 牧场长木干草饲槽（交叉木架 + 木格栅栏 + 蓬松金黄牧草）
  B.feed_trough = mkBld(64, 68, (s) => {
    // 左右 X 型交叉原木支腿 (落底 y=64 -> botPad=2，part 1)
    s.box25D(7, 53, 10, 9, 3, DARK_WOOD, 1, MAT.SOLID);
    s.box25D(47, 53, 10, 9, 3, DARK_WOOD, 1, MAT.SOLID);
    s.box25D(15, 55, 34, 4, 2, DARK_WOOD, 1, MAT.SOLID);

    // 质朴长木饲草槽底箱（part 2）
    s.box25D(5, 36, 54, 12, 7, DARK_WOOD, 2, MAT.SOLID);
    // 槽内满溢蓬松金黄干牧草垛（使用 canopy 生成自然左上受光草团簇，part 3）
    s.canopy([
      [18, 31, 9, 6],
      [31, 29, 11, 7],
      [45, 32, 9, 6],
      [25, 26, 8, 5],
      [38, 27, 8, 5],
    ], STRAW, 3, MAT.ORGANIC);

    // 前排斜插木栅饲草挡条（part 4）
    s.box25D(6, 26, 52, 3, 2, TM, 4, MAT.SOLID);
    for (let rx = 11; rx <= 51; rx += 8) {
      s.rect(rx, 29, 3, 13, rx < 32 ? TM.lt : TM.md, 4, LOCK_SOLID);
    }
  });

  // 22. sprinkler + sprinkler_0, sprinkler_1 — 青玉旋转洒水器（十字黄铜喷嘴 + 双帧水珠，锁死底座与顶高）
  for (let f = 0; f < 2; f++) {
    B[`sprinkler_${f}`] = mkBld(64, 68, (s) => {
      // 八角青石底盘 + 雕花青玉莲台 (落底 y=64 -> botPad=2，双帧恒定)
      drawOctagonPlinth(s, 32, 48, 19, 7, 10, ST, 1, 2, MAT.SOLID);
      drawOctagonPlinth(s, 32, 39, 13, 6, 6, JD, 3, 4, MAT.CRYSTAL);
      // 中央立管与固定顶冠青玉宝珠（锁定 minY=16 恒定！）
      drawCylinderV(s, 29, 22, 6, 19, 2, BZ, 5, 5, MAT.METAL);
      s.disc(32, 19, 3.8, 3.5, JD.b, 6, MAT.CRYSTAL);
      s.disc(31.2, 18.2, 2.2, 2.0, JD.hi, 6, MAT.CRYSTAL);

      // 四向旋转黄铜喷臂（f=0 正十字，f=1 斜十字，part 7）
      if (f === 0) {
        s.box25D(17, 27, 30, 3, 2, GD, 7, MAT.METAL);
        s.box25D(30, 23, 4, 11, 2, GD, 7, MAT.METAL);
        // 飞溅清泉水珠（MAT.SPARKLE）
        for (const [wx, wy] of [[10, 26], [13, 24], [51, 26], [48, 24], [31, 19], [31, 37]]) {
          s.rect(wx, wy, 2, 2, WT.hi, 8, MAT.SPARKLE);
        }
      } else {
        s.line(20, 24, 44, 34, GD.lt, { part: 7, mat: LOCK_METAL, w: 3 });
        s.line(20, 34, 44, 24, GD.b, { part: 7, mat: LOCK_METAL, w: 3 });
        for (const [wx, wy] of [[13, 21], [49, 21], [14, 36], [48, 36], [24, 20], [39, 20]]) {
          s.rect(wx, wy, 2, 2, IC.hi, 8, MAT.SPARKLE);
        }
      }
    });
  }
  B.sprinkler = B.sprinkler_0;

  // 23. sprinkler_basic — 基础赤铜生铁四向田间洒水器
  B.sprinkler_basic = mkBld(64, 68, (s) => {
    // 铸铁十字接地法兰座 (maxY=64 -> botPad=2)
    drawOctagonPlinth(s, 32, 51, 15, 6, 8, IK, 1, 2, MAT.METAL);
    s.box25D(25, 46, 14, 5, 3, ST, 3, MAT.METAL);
    // 赤铜竖直供水立管与黄铜阀箍（part 4..5）
    drawCylinderV(s, 29, 24, 6, 23, 2, COPPER, 4, 4, MAT.METAL);
    s.box25D(27, 35, 10, 3, 2, BZ, 5, LOCK_METAL);
    // 紧凑四向赤铜喷嘴头（part 6）
    s.box25D(19, 25, 26, 3, 3, COPPER, 6, LOCK_METAL);
    s.box25D(30, 21, 4, 10, 3, BZ, 6, LOCK_METAL);
    s.rect(18, 26, 2, 2, WT.hi, 7, LOCK_CRYSTAL);
    s.rect(44, 26, 2, 2, WT.lt, 7, LOCK_CRYSTAL);
  });

  // 24. sprinkler_quality — 八角鎏金青铜八向精良洒水器
  B.sprinkler_quality = mkBld(64, 68, (s) => {
    // 八角青石与青铜双层稳固底座 (maxY=64 -> botPad=2)
    drawOctagonPlinth(s, 32, 49, 18, 6, 10, ST, 1, 2, MAT.SOLID);
    drawOctagonPlinth(s, 32, 41, 13, 5, 6, BZ, 3, 4, MAT.METAL);
    // 鎏金稳压球腔与立柱（part 5..6）
    drawCylinderV(s, 28, 24, 8, 18, 2.5, BZ, 5, 5, MAT.METAL);
    s.disc(32, 25, 8.5, 5.5, GD.b, 6, MAT.METAL);
    s.disc(31, 24, 6.0, 3.8, GD.lt, 6, MAT.METAL);
    s.disc(29.8, 23, 3.2, 2.0, GD.hi, 6, MAT.METAL);
    // 八向放射鎏金青铜喷管嘴 + 中央青玉稳压芯（part 7..8）
    s.box25D(16, 23, 32, 3, 2, GD, 7, MAT.METAL);
    s.box25D(30, 17, 4, 14, 2, GD, 7, MAT.METAL);
    s.line(20, 19, 44, 31, BZ.lt, { part: 7, mat: LOCK_METAL, w: 2 });
    s.line(20, 31, 44, 19, BZ.b, { part: 7, mat: LOCK_METAL, w: 2 });
    s.disc(32, 24, 3.2, 2.4, JD.lt, 8, LOCK_CRYSTAL);
    s.px(31, 23, JD.hi, 8, LOCK_CRYSTAL);
  });

  // 25. sprinkler_jade — 御制羊脂白玉鎏金广域灵阵洒水器
  B.sprinkler_jade = mkBld(64, 72, (s) => {
    // 汉白玉雕莲八角基座 + 鎏金阵盘圈 (maxY=68 -> botPad=2)
    drawOctagonPlinth(s, 32, 52, 21, 7, 10, MARBLE, 1, 2, MAT.SOLID);
    drawOctagonPlinth(s, 32, 43, 15, 5, 7, GD, 3, 4, MAT.METAL);
    // 翡翠青玉中柱与双层浮雕玉盘（part 5..6）
    drawCylinderV(s, 27, 23, 10, 21, 3, JD, 5, 5, MAT.CRYSTAL);
    drawOctagonPlinth(s, 32, 26, 16, 5, 4, MARBLE, 6, 7, MAT.SOLID);
    // 八方金龙吐水喷首（part 8）
    for (const [nx, ny, isBright] of [
      [13, 27, true], [47, 27, false], [30, 20, true], [30, 33, false],
      [17, 22, true], [43, 22, false], [17, 32, true], [43, 32, false],
    ]) {
      s.rect(nx, ny, 4, 3, isBright ? GD.hi : GD.b, 8, LOCK_METAL);
      s.px(nx + 1, ny + 1, WT.hi, 8, LOCK_CRYSTAL);
    }
    // 冠顶灵泉冰晶宝珠（纯 MAT.CRYSTAL，0 EMISSIVE）
    s.disc(32, 16, 5.5, 5.5, CR.b, 9, MAT.CRYSTAL);
    s.disc(31, 15, 3.8, 3.8, CR.lt, 9, MAT.CRYSTAL);
    s.disc(30, 14, 2.0, 2.0, CR.hi, 9, MAT.CRYSTAL);
  });

  // 26. shipping_bin — 包铁杉木宗门出货大箱（斜翻木盖 + 铁铰链 + 金币商印）
  B.shipping_bin = mkBld(64, 72, (s) => {
    // 底部防潮垫木与青石角砖 (maxY=68 -> botPad=2)
    s.box25D(8, 59, 48, 6, 4, DARK_WOOD, 1, MAT.SOLID);
    // 厚实蜂蜜杉木大货箱身与横板接缝（part 2）
    s.box25D(8, 31, 48, 26, 5, TM, 2, MAT.SOLID);
    s.rect(10, 42, 44, 1, DARK_WOOD.md, 2, LOCK_SOLID);
    s.rect(10, 49, 44, 1, DARK_WOOD.md, 2, LOCK_SOLID);
    // 2.5D 微倾厚木铰链翻盖（part 3）
    s.box25D(6, 18, 52, 7, 10, TM, 3, MAT.SOLID);
    // 左右双道乌铁加固包边竖箍与银亮铆钉（part 4）
    for (const [bx, isLeft] of [[12, true], [46, false]]) {
      s.rect(bx, 18, 6, 44, isLeft ? IK.lt : IK.md, 4, MAT.METAL);
      s.rect(bx, 18, 2, 44, isLeft ? ST.hi : IK.b, 4, MAT.METAL);
      for (const ry of [22, 39, 55]) {
        s.rect(bx + 2, ry, 2, 2, ST.hi, 4, LOCK_METAL);
      }
    }
    // 正中朱底鎏金宗门商贸铜钱大徽印（part 5）
    s.box25D(26, 30, 12, 12, 2, LQ, 5, MAT.SOLID);
    s.disc(32, 37, 4.2, 4.2, GD.b, 6, MAT.METAL);
    s.disc(31.5, 36.5, 3.0, 3.0, GD.hi, 6, MAT.METAL);
    s.rect(31, 36, 2, 2, LQ.dk, 6, LOCK_SOLID);
  });

  // 27. spirit_sluice + spirit_sluice_open, spirit_sluice_closed — 花岗岩青铜轮灵渠水闸（升闸通水 / 落闸截流双态）
  const buildSpiritSluice = (isOpen) => mkBld(64, 72, (s) => {
    // 左右花岗岩护岸石墩基座 (落底 y=68 -> botPad=2，part 1..2)
    s.box25D(6, 30, 15, 29, 10, ST, 1, MAT.SOLID);
    s.box25D(43, 30, 15, 29, 10, ST, 2, MAT.SOLID);
    // 中央花岗岩水渠底槽（落底 y=68，part 3）
    s.box25D(21, 52, 22, 12, 5, ST, 3, MAT.SOLID);

    if (isOpen) {
      // 开闸态：充沛碧蓝渠水奔涌贯通 + 浪花白沫（part 4）
      s.box25D(21, 41, 22, 15, 8, WT, 4, MAT.SOLID);
      s.rect(23, 44, 7, 2, WT.hi, 4, LOCK_SOLID);
      s.rect(32, 48, 8, 2, IC.hi, 4, LOCK_SOLID);
      s.rect(25, 54, 12, 2, WT.hi, 4, LOCK_SOLID);
    } else {
      // 关闸态：后方高位蓄水，前方湿润浅石渠底（part 4）
      s.rect(21, 34, 22, 8, WT.md, 4, MAT.SOLID);
      s.rect(22, 34, 12, 3, WT.lt, 4, MAT.SOLID);
      s.rect(21, 49, 22, 6, IK.b, 3, MAT.SOLID);
    }

    // 跨越水渠的榫卯重木龙门闸架（part 5）
    s.box25D(15, 14, 6, 26, 3, DARK_WOOD, 5, MAT.SOLID);
    s.box25D(43, 14, 6, 26, 3, DARK_WOOD, 5, MAT.SOLID);
    s.box25D(13, 10, 38, 5, 3, TM, 5, MAT.SOLID);

    // 青铜铆钉水闸板（开闸高悬露流道，关闸严密落底封渠，part 6）
    const gateY = isOpen ? 18 : 30;
    const gateH = isOpen ? 13 : 24;
    s.box25D(22, gateY, 20, gateH, 2, BZ, 6, MAT.METAL, { rivets: true, rivetPal: GD });
    s.rect(31, 14, 2, gateY - 12, IK.lt, 6, LOCK_METAL); // 螺杆丝杠

    // 顶部青铜辐条启闭手轮（part 7）
    s.disc(32, 9, 5.5, 3.2, BZ.md, 7, MAT.METAL);
    s.disc(31.5, 8.6, 4.0, 2.2, GD.lt, 7, MAT.METAL);
    s.rect(27, 8, 10, 1, GD.hi, 7, LOCK_METAL);
  });
  B.spirit_sluice_open = buildSpiritSluice(true);
  B.spirit_sluice_closed = buildSpiritSluice(false);
  B.spirit_sluice = B.spirit_sluice_open;

  // 28. ferment_barrel + ferment_barrel_0, ferment_barrel_1 — 橡木铜箍仙酿大酒桶（红纸「酒」字封签 + 顶部微泡脉动，锁死底座）
  for (let f = 0; f < 2; f++) {
    B[`ferment_barrel_${f}`] = mkBld(64, 72, (s) => {
      // 十字厚木防潮桶托座 (落底 y=68 -> botPad=2，双帧恒定，part 1)
      s.box25D(13, 58, 38, 7, 4, DARK_WOOD, 1, MAT.SOLID);
      // 饱满橡木竖板酒桶身与固定桶沿顶高（y=15..60，part 2..3）
      drawCylinderV(s, 15, 16, 34, 44, 5.5, TM, 2, 3, MAT.SOLID);
      for (const sx of [21, 28, 36, 43]) {
        s.rect(sx, 20, 1, 39, DARK_WOOD.md, 2, LOCK_SOLID);
      }
      // 桶顶固定木立栓（锁定 minY=10 恒定！）
      s.box25D(40, 10, 4, 6, 2, DARK_WOOD, 4, MAT.SOLID);

      // 上下双道宽幅铆钉黄铜桶箍（part 5）
      s.box25D(14, 23, 36, 4, 2, BZ, 5, MAT.METAL, { rivets: true, rivetPal: GD });
      s.box25D(14, 48, 36, 4, 2, BZ, 5, MAT.METAL, { rivets: true, rivetPal: GD });

      // 桶腹朱砂方斗红纸「酒」字封签（stamp 精细点画，part 6）
      s.stamp([
        '....rRr....',
        '...rRRRr...',
        '..rRwwwRr..',
        '.rRw.w.wRr.',
        'rRww.www.Rr',
        '.rRw.www.r.',
        '..rRw.w.r..',
        '...rRrrr...',
        '....rrr....',
      ], {
        R: LQ.lt, r: LQ.md, w: SILK_CREAM.hi,
      }, 26, 31, 6, MAT.SOLID);

      // 底部黄铜出酒龙头与双帧桶口醇香酵泡微脉冲（part 7..8）
      s.box25D(30, 54, 4, 5, 2, GD, 7, MAT.METAL);
      const foamR = f === 0 ? 3.5 : 5.2;
      s.disc(29, 15, foamR, foamR * 0.55, SILK_CREAM.lt, 8, MAT.ORGANIC);
      s.disc(28.5, 14.6, foamR * 0.65, foamR * 0.38, SILK_CREAM.hi, 8, MAT.ORGANIC);
      if (f === 1) {
        s.rect(25, 11, 2, 2, GD.hi, 8, MAT.SPARKLE);
        s.px(33, 12, SILK_CREAM.hi, 8, MAT.SPARKLE);
      }
    });
  }
  B.ferment_barrel = B.ferment_barrel_0;

  // 29. drying_rack — 竹木人字晾晒架（悬晒金黄灵草束与风干腊肉条）
  B.drying_rack = mkBld(64, 72, (s) => {
    // 后排人字青竹斜腿与底托石 (落底 y=68 -> botPad=2，part 1)
    s.box25D(8, 61, 10, 5, 3, ST, 1, MAT.SOLID);
    s.box25D(46, 61, 10, 5, 3, ST, 1, MAT.SOLID);
    s.line(15, 62, 20, 14, DARK_WOOD.md, { part: 2, mat: MAT.SOLID, w: 3 });
    s.line(49, 62, 44, 14, DARK_WOOD.dk, { part: 2, mat: MAT.SOLID, w: 3 });

    // 上下双层青竹晾晒横竿（part 3）
    s.box25D(9, 16, 46, 3, 2, BAMBOO, 3, MAT.SOLID);
    s.box25D(10, 38, 44, 3, 2, BAMBOO, 3, MAT.SOLID);

    // 上层垂挂 4 束金黄灵菊灵草束（part 4）
    for (const hx of [17, 26, 35, 44]) {
      s.rect(hx + 1, 20, 2, 2, LQ.lt, 4, LOCK_SOLID);
      s.rect(hx, 22, 4, 5, FL.b, 4, LOCK_ORGANIC);
      s.rect(hx, 22, 2, 4, FL.lt, 4, LOCK_ORGANIC);
      s.disc(hx + 1.5, 29, 2.8, 3.2, GD.b, 4, LOCK_ORGANIC);
      s.disc(hx + 1.0, 28.5, 1.8, 2.2, GD.hi, 4, LOCK_ORGANIC);
    }
    // 下层垂挂 4 条宋风醇香风干腊肉脯（part 5）
    for (const mx of [18, 27, 36, 44]) {
      s.rect(mx + 1, 42, 1, 3, STRAW.hi, 5, LOCK_SOLID);
      s.rect(mx, 45, 4, 12, MEAT.md, 5, LOCK_ORGANIC);
      s.rect(mx, 45, 2, 10, MEAT.lt, 5, LOCK_ORGANIC);
      s.rect(mx, 48, 2, 3, SILK_CREAM.lt, 5, LOCK_ORGANIC);
    }

    // 前排人字杉木主立腿（落底 y=64..68，part 6）
    s.line(11, 63, 18, 13, TM.b, { part: 6, mat: LOCK_SOLID, w: 3 });
    s.line(10, 63, 17, 13, TM.hi, { part: 6, mat: LOCK_SOLID, w: 1, pp: true });
    s.line(52, 63, 45, 13, DARK_WOOD.b, { part: 6, mat: LOCK_SOLID, w: 3 });
  });

  // 30. scarecrow_ward — 竹笠蓑衣镇田符箓稻草人
  B.scarecrow_ward = mkBld(64, 76, (s) => {
    // 镇田青石土墩底座与主木桩 (落底 y=72 -> botPad=2，part 1..2)
    drawOctagonPlinth(s, 32, 60, 14, 5, 8, ST, 1, 2, MAT.SOLID);
    drawCylinderV(s, 30, 22, 5, 42, 0, DARK_WOOD, 3, 3, MAT.SOLID);
    // 横挑青竹双臂竿（part 4）
    s.box25D(10, 29, 44, 3, 2, BAMBOO, 4, MAT.SOLID);

    // 层叠蓬松金麦秸草蓑衣披风（左上亮金麦、右下深草影，part 5）
    for (let dy = 0; dy < 24; dy++) {
      const py = 28 + dy;
      const hw = Math.round(7 + (dy / 23) * 8);
      const yn = dy / 23;
      for (let x = 32 - hw; x <= 32 + hw; x++) {
        const xn = (x - (32 - hw)) / Math.max(1, hw * 2);
        const rib = ((x + dy) % 3 === 0) ? 0.08 : 0;
        const shade = xn * 0.62 + yn * 0.38 + rib;
        const col = shade < 0.26 ? STRAW.hi : (shade < 0.50 ? STRAW.lt : (shade < 0.75 ? STRAW.b : STRAW.md));
        s.px(x, py, col, 5, MAT.ORGANIC);
      }
    }
    // 腰间朱红草绳束带
    s.rect(23, 40, 18, 2, LQ.b, 5, LOCK_SOLID);
    s.rect(23, 40, 9, 1, LQ.hi, 5, LOCK_SOLID);

    // 粗麻布圆头与宽檐宋式编织竹斗笠（part 6..7）
    s.disc(32, 22, 5.5, 5.2, SILK_CREAM.b, 6, MAT.SOLID);
    s.disc(30.8, 21, 3.5, 3.2, SILK_CREAM.hi, 6, MAT.SOLID);
    s.roof25D(13, 8, 38, 12, STRAW, 7, MAT.ORGANIC, { eaveFlare: 5, tileStep: 3, partRidge: 7 });

    // 左右双臂与额前悬垂的黄纸朱砂驱鸟灵符（stamp 锁定，part 8）
    const wardRows = ['yYy', 'yRy', 'yYy', 'yRy', 'yyy'];
    const wardMap = { Y: GD.hi, y: GD.lt, R: LQ.b };
    s.stamp(wardRows, wardMap, 12, 34, 8, MAT.SOLID);
    s.stamp(wardRows, wardMap, 49, 34, 8, MAT.SOLID);
    s.stamp(['yYy', 'yRy', 'yYy'], wardMap, 31, 20, 8, MAT.SOLID);
  });

  // 31. artisan_keg — 卧式精酿橡木酒桶（木鞍托架 + 三道黄铜箍 + 铜酒嘴）
  B.artisan_keg = mkBld(64, 68, (s) => {
    // 厚重铁梨木凹槽鞍形托架 (落底 y=64 -> botPad=2，part 1)
    s.box25D(12, 47, 10, 14, 4, DARK_WOOD, 1, MAT.SOLID);
    s.box25D(42, 47, 10, 14, 4, DARK_WOOD, 1, MAT.SOLID);
    s.box25D(16, 54, 32, 5, 3, DARK_WOOD, 1, MAT.SOLID);

    // 横卧鼓腹橡木酿酒桶身（左上桶背受光、右下收暗，part 2..3）
    drawCylinderH(s, 10, 21, 44, 28, TM, 2, 3, MAT.SOLID);
    // 三道竖向铆钉黄铜桶箍（part 4）
    for (const hx of [16, 31, 46]) {
      s.rect(hx, 21, 3, 28, BZ.b, 4, MAT.METAL);
      s.rect(hx, 21, 3, 9, GD.hi, 4, MAT.METAL);
      s.rect(hx, 30, 2, 8, BZ.lt, 4, MAT.METAL);
      s.rect(hx, 44, 3, 5, BZ.dk, 4, MAT.METAL);
    }
    // 桶顶排气红木塞与左侧端面黄铜出酒龙头 + 接酒青瓷小盏（part 5..6）
    s.box25D(30, 16, 5, 4, 2, LQ, 5, MAT.SOLID);
    s.box25D(6, 35, 6, 4, 2, GD, 5, MAT.METAL);
    s.box25D(5, 57, 8, 5, 3, JD, 6, MAT.CRYSTAL);
  });

  // 32. artisan_jar — 宋釉陶土酱菜酵坛（草编垫圈 + 翠绿荷叶封口红绳）
  B.artisan_jar = mkBld(64, 68, (s) => {
    // 底部防滑草编圆垫圈 (落底 y=64 -> botPad=2，part 1)
    drawOctagonPlinth(s, 32, 53, 16, 5, 7, STRAW, 1, 2, MAT.ORGANIC);

    // 浑圆饱满褐红釉陶大酱坛（逐行塑形鼓腹 + 左上釉面高光斑，part 3）
    for (let dy = 0; dy < 35; dy++) {
      const py = 23 + dy;
      const t = dy / 34;
      const profile = Math.sin(Math.pow(t, 0.75) * Math.PI * 0.92);
      const hw = Math.round(9 + profile * 9);
      const x0 = 32 - hw;
      const x1 = 32 + hw;
      const span = Math.max(1, x1 - x0);
      for (let x = x0; x <= x1; x++) {
        const xn = (x - x0) / span;
        const shade = xn * 0.65 + t * 0.35;
        let col;
        if (shade < 0.20) col = TC.hi;
        else if (shade < 0.40) col = TC.lt;
        else if (shade < 0.64) col = TC.b;
        else if (shade < 0.84) col = TC.md;
        else col = TC.dk;
        s.px(x, py, col, 3, MAT.SOLID);
      }
    }
    // 釉面左上亮泽瓷光点与肩部水波刻纹
    s.rect(21, 31, 3, 6, '#fff2e2', 3, LOCK_SOLID);
    for (let wx = 19; wx <= 43; wx += 4) {
      s.rect(wx, 34, 2, 1, DARK_WOOD.dk, 3, LOCK_SOLID);
    }

    // 坛颈朱红麻绳束口与鲜绿荷叶包盖（part 4..5）
    s.canopy([
      [32, 20, 13, 5],
      [25, 22, 7, 3.5],
      [39, 22, 7, 3.5],
    ], FL, 4, MAT.ORGANIC);
    s.rect(22, 23, 20, 3, LQ.b, 5, LOCK_SOLID);
    s.rect(22, 23, 10, 2, LQ.hi, 5, LOCK_SOLID);
  });

  // 33. artisan_press — 榫卯木架青铜螺旋压榨机（灵油与乳酪压榨工坊）
  B.artisan_press = mkBld(64, 72, (s) => {
    // 厚重青石压榨接油底座 (落底 y=68 -> botPad=2，part 1)
    s.box25D(9, 53, 46, 11, 5, ST, 1, MAT.SOLID);
    // 左右龙门重木立柱与顶梁（part 2..3）
    s.box25D(12, 15, 7, 40, 3, DARK_WOOD, 2, MAT.SOLID);
    s.box25D(45, 15, 7, 40, 3, DARK_WOOD, 2, MAT.SOLID);
    s.box25D(10, 11, 44, 6, 4, TM, 3, MAT.SOLID, { rivets: true, rivetPal: BZ });

    // 中央青铜螺旋丝杠、双柄绞杆与重压铜盘（part 4）
    drawCylinderV(s, 30, 8, 4, 24, 1, BZ, 4, 4, MAT.METAL);
    for (let sy = 19; sy <= 29; sy += 3) {
      s.rect(30, sy, 4, 1, GD.hi, 4, LOCK_METAL);
    }
    s.box25D(18, 8, 28, 2, 2, GD, 4, MAT.METAL);
    s.box25D(22, 30, 20, 4, 3, BZ, 4, MAT.METAL);

    // 橡木栅格压榨滤笼（内透金黄乳酪/灵油膏质，part 5）
    drawCylinderV(s, 21, 35, 22, 19, 0, TM, 5, 5, MAT.SOLID);
    for (let gx = 24; gx <= 40; gx += 4) {
      s.rect(gx, 37, 2, 15, GD.lt, 5, LOCK_SOLID);
    }
    s.rect(20, 38, 24, 2, IK.b, 5, LOCK_METAL);
    s.rect(20, 49, 24, 2, IK.md, 5, LOCK_METAL);

    // 前方黄铜流油嘴与盛满金黄灵油的青瓷接钵（part 6）
    s.rect(30, 56, 4, 4, BZ.lt, 6, LOCK_METAL);
    s.rect(31, 60, 2, 4, GD.hi, 6, LOCK_SOLID);
    s.box25D(26, 61, 12, 5, 3, JD, 6, MAT.CRYSTAL);
  });

  // 34. bee_house — 双层六角木构灵蜂箱（金麦茅草飞檐顶 + 鎏金巢门）
  B.bee_house = mkBld(64, 72, (s) => {
    // 四足防蚁高脚木台架 (落底 y=68 -> botPad=2，part 1)
    s.rect(17, 52, 5, 17, DARK_WOOD.b, 1, MAT.SOLID);
    s.rect(17, 52, 2, 17, DARK_WOOD.lt, 1, MAT.SOLID);
    s.rect(42, 52, 5, 17, DARK_WOOD.dk, 1, MAT.SOLID);
    s.box25D(14, 48, 36, 5, 4, DARK_WOOD, 1, MAT.SOLID);

    // 双层六角蜂蜜杉木蜂箱体（part 2..5）
    drawOctagonPlinth(s, 32, 34, 15, 5, 11, TM, 2, 3, MAT.SOLID);
    drawOctagonPlinth(s, 32, 22, 14, 5, 10, TM, 4, 5, MAT.SOLID);
    // 鎏金踏蜂板与巢门洞、垂滴灵蜜
    s.box25D(24, 44, 16, 2, 2, GD, 6, MAT.METAL);
    s.rect(28, 41, 8, 3, IK.dk, 6, LOCK_SOLID);
    s.rect(26, 43, 3, 2, GD.hi, 6, LOCK_SOLID);

    // 厚实金麦茅草坡屋顶（part 7）
    s.roof25D(12, 9, 40, 15, STRAW, 7, MAT.ORGANIC, { eaveFlare: 4, tileStep: 3, partRidge: 7 });
    // 巢边盘旋的两只小金蜂（stamp 锁定）
    s.stamp(['w.', 'gk'], { w: IC.hi, g: GD.hi, k: IK.dk }, 12, 32, 8, MAT.SOLID);
    s.stamp(['.w', 'kg'], { w: IC.hi, g: GD.hi, k: IK.dk }, 49, 27, 8, MAT.SOLID);
  });

  // 35. lightning_collector — 避雷引雷蓄电灵塔（青石瓷瓶绝缘基座 + 双赤铜青玉电容线圈 + 引雷高尖针）
  B.lightning_collector = mkBld(64, 84, (s) => {
    // 厚重青石接地绝缘台座 + 白瓷绝缘裙瓶 (落底 y=80 -> botPad=2)
    drawOctagonPlinth(s, 32, 64, 22, 7, 10, ST, 1, 2, MAT.SOLID);
    s.box25D(18, 57, 28, 6, 4, MARBLE, 3, MAT.SOLID);

    // 左右对称赤铜与青玉莱顿蓄雷电容柱（part 4..5）
    for (const [cx0, isLeft] of [[15, true], [41, false]]) {
      drawCylinderV(s, cx0, 38, 8, 20, 2, JD, 4, 4, MAT.CRYSTAL);
      for (let cy = 41; cy <= 53; cy += 4) {
        s.rect(cx0 - 1, cy, 10, 2, isLeft ? COPPER.lt : COPPER.md, 5, LOCK_METAL);
      }
    }

    // 中央赤铜盘管主塔柱与三层感应金环（part 6..7）
    drawCylinderV(s, 27, 24, 10, 34, 2.5, IK, 6, 6, MAT.METAL);
    for (const ry of [28, 37, 46]) {
      s.box25D(23, ry, 18, 3, 2, COPPER, 7, MAT.METAL);
    }
    // 顶部青玉聚雷晶球与三叉鎏金引雷尖针（y=4..24，0 EMISSIVE，part 8..9）
    s.disc(32, 20, 5.2, 5.2, CR.b, 8, MAT.CRYSTAL);
    s.disc(31, 19, 3.4, 3.4, CR.hi, 8, MAT.CRYSTAL);
    s.rect(31, 4, 2, 13, GD.hi, 9, LOCK_METAL);
    s.rect(32, 5, 1, 12, BZ.b, 9, LOCK_METAL);
    s.line(31, 12, 26, 7, GD.lt, { part: 9, mat: LOCK_METAL, w: 1, pp: true });
    s.line(32, 12, 37, 7, BZ.lt, { part: 9, mat: LOCK_METAL, w: 1, pp: true });
  });

  // 36. seed_extractor — 墨家黄铜灵种萃取机（黄铜进料斗 + 手轮啮合齿轮 + 灵种分选滑槽盘）
  B.seed_extractor = mkBld(64, 72, (s) => {
    // 榫卯重木与铸铁底座台架 (落底 y=68 -> botPad=2，part 1..2)
    s.box25D(9, 55, 46, 10, 4, DARK_WOOD, 1, MAT.SOLID);
    s.box25D(14, 27, 32, 26, 5, TM, 2, MAT.SOLID, { rivets: true, rivetPal: BZ });

    // 顶部倒梯形宽口黄铜进料漏斗（内盛金穗与青灵果，part 3..4）
    for (let dy = 0; dy < 13; dy++) {
      const py = 14 + dy;
      const hw = Math.round(14 - (dy / 12) * 6);
      const span = Math.max(1, hw * 2);
      for (let x = 30 - hw; x <= 30 + hw; x++) {
        const xn = (x - (30 - hw)) / span;
        const shade = xn * 0.65 + (dy / 12) * 0.35;
        const col = shade < 0.25 ? GD.hi : (shade < 0.50 ? BZ.lt : (shade < 0.78 ? BZ.b : BZ.md));
        s.px(x, py, col, 3, MAT.METAL);
      }
    }
    s.disc(30, 14, 11, 2.8, FL.b, 4, MAT.ORGANIC);
    s.disc(27, 13.5, 6, 1.8, GD.hi, 4, MAT.ORGANIC);

    // 右侧外挂啮合黄铜大齿轮与铸铁摇柄手轮（part 5）
    s.disc(48, 37, 7.5, 7.5, BZ.md, 5, MAT.METAL);
    s.disc(47.3, 36.3, 5.5, 5.5, GD.lt, 5, MAT.METAL);
    s.disc(48, 37, 2.2, 2.2, IK.dk, 5, MAT.METAL);
    s.rect(53, 36, 4, 2, BZ.lt, 5, LOCK_METAL);

    // 正面倾斜分选木托盘（满盛金种与青玉灵种，part 6）
    s.box25D(17, 45, 26, 8, 6, DARK_WOOD, 6, MAT.SOLID);
    s.stamp([
      'GGgg..JJjj',
      'ggbb..jjdd',
    ], { G: GD.hi, g: GD.lt, b: GD.b, J: JD.hi, j: JD.lt, d: JD.b }, 21, 47, 7, MAT.SOLID);
  });

  // 37. pen_marker — 牧场界桩木牌（雕兽木匾 + 盘绕套索麻绳 + 牧铃）
  B.pen_marker = mkBld(64, 72, (s) => {
    // 镇地青石圈与盘绕金麻套索绳圈 (落底 y=68 -> botPad=2，part 1..2)
    drawOctagonPlinth(s, 28, 56, 15, 5, 8, ST, 1, 2, MAT.SOLID);
    s.disc(34, 57, 9, 3.8, STRAW.b, 3, MAT.ORGANIC);
    s.disc(32.5, 56, 6.5, 2.6, STRAW.lt, 3, MAT.ORGANIC);
    s.rect(28, 55, 5, 1, STRAW.hi, 3, LOCK_ORGANIC);

    // 粗壮杉木主立桩与横挑悬牌梁（part 4..5）
    s.box25D(24, 11, 7, 46, 3, TM, 4, MAT.SOLID);
    s.box25D(21, 16, 31, 4, 3, DARK_WOOD, 5, MAT.SOLID);
    // 横梁尾端垂挂小铜牧铃
    s.rect(48, 22, 3, 3, GD.lt, 5, LOCK_METAL);
    s.px(48, 22, GD.hi, 5, LOCK_METAL);

    // 悬吊青铜包边雕兽木牌匾（stamp 镌刻鎏金灵鹿角兽首纹，part 6..7）
    s.rect(34, 22, 2, 4, IK.lt, 6, LOCK_METAL);
    s.rect(44, 22, 2, 4, IK.md, 6, LOCK_METAL);
    s.box25D(31, 25, 18, 15, 2, DARK_WOOD, 6, MAT.SOLID, { rivets: true, rivetPal: BZ });
    s.stamp([
      'H.....L',
      '.HH.LL.',
      '..HHH..',
      '.HLLLb.',
      '..LbL..',
      '...b...',
    ], { H: GD.hi, L: GD.lt, b: BZ.b }, 37, 30, 7, MAT.METAL);
  });

  // =========================================================================
  // 二、多格复合大型建筑（10 座：2x1 × 5、2x2 × 2、3x2 × 1、3x3 × 2）
  // =========================================================================

  // 38. butcher_table (2x1: 128x76 -> 64x38) — 重木庖厨屠宰案（厚墩砧板 + 铁钩刀架 + 青石净水盆）
  B.butcher_table = mkBld(128, 76, (s) => {
    // 后侧包铁原木悬挂刀肉架（y=10..42，part 1..2）
    s.box25D(12, 12, 5, 34, 2, DARK_WOOD, 1, MAT.SOLID);
    s.box25D(68, 12, 5, 34, 2, DARK_WOOD, 1, MAT.SOLID);
    s.box25D(10, 9, 65, 4, 2, TM, 1, MAT.SOLID);
    s.rect(17, 15, 51, 2, IK.lt, 2, LOCK_METAL);
    // 铁钩悬挂的精钢斩骨刀与两块鲜嫩兽腿肉（part 2..3）
    for (const hx of [23, 38, 53]) {
      s.rect(hx, 16, 2, 4, ST.hi, 2, LOCK_METAL);
    }
    s.box25D(20, 20, 9, 13, 2, MEAT, 3, MAT.ORGANIC);
    s.rect(22, 22, 4, 2, SILK_CREAM.hi, 3, LOCK_ORGANIC);
    s.box25D(35, 20, 9, 12, 2, MEAT, 3, MAT.ORGANIC);
    // 悬挂宽背钢刀
    s.rect(52, 20, 5, 9, ST.lt, 2, LOCK_METAL);
    s.rect(52, 20, 2, 9, ST.hi, 2, LOCK_METAL);

    // 左侧宽厚硬木屠宰主案台与粗壮桌腿 (落底 y=72 -> botPad=2，part 4..6)
    for (const [lx, pal] of [[10, TM], [42, TM], [72, DARK_WOOD]]) {
      s.box25D(lx, 51, 7, 19, 3, pal, 4, MAT.SOLID);
    }
    s.box25D(16, 61, 57, 4, 2, DARK_WOOD, 4, MAT.SOLID);
    s.box25D(8, 33, 73, 12, 11, TM, 5, MAT.SOLID, { rivets: true, rivetPal: IK });
    // 案面加厚圆形硬木剁肉墩、鲜肉块与斜插斩骨宽刀（part 6..7）
    drawCylinderV(s, 21, 29, 22, 8, 3.5, STRAW, 6, 6, MAT.SOLID);
    s.box25D(49, 33, 14, 4, 5, MEAT, 7, MAT.ORGANIC);
    s.rect(34, 24, 9, 6, ST.hi, 7, LOCK_METAL);
    s.rect(43, 25, 5, 2, DARK_WOOD.b, 7, LOCK_SOLID);

    // 右侧雕凿青石净手洗肉水盆架（落底 y=72 -> botPad=2，part 8..9）
    drawOctagonPlinth(s, 103, 47, 17, 8, 18, ST, 8, 9, MAT.SOLID);
    drawOctagonPlinth(s, 103, 35, 19, 9, 10, ST, 10, 11, MAT.SOLID);
    s.disc(103, 39, 13, 4.2, WT.b, 12, MAT.SOLID);
    s.disc(100, 38.2, 8, 2.5, WT.lt, 12, MAT.SOLID);
    s.rect(96, 37, 6, 1, WT.hi, 12, LOCK_SOLID);
  });

  // 39. tavern_counter (2x1: 128x76 -> 64x38) — 宋风酒肆朱漆柜台（青瓷酒坛 + 酒盏 + 黄铜算盘）
  B.tavern_counter = mkBld(128, 76, (s) => {
    // 贯穿底部的青石踏阶底座 (落底 y=72 -> botPad=2，part 1)
    s.box25D(6, 59, 116, 10, 4, ST, 1, MAT.SOLID);

    // L 型宋式紫檀框朱漆雕花酒柜主体（part 2..4）
    s.box25D(8, 29, 112, 24, 11, DARK_WOOD, 2, MAT.SOLID);
    // 正面三幅朱砂漆镶金格芯板
    for (const px0 of [14, 48, 82]) {
      s.box25D(px0, 43, 28, 13, 1, LQ, 3, MAT.SOLID);
      s.rect(px0 + 3, 46, 22, 1, GD.lt, 3, LOCK_METAL);
    }
    // 左侧回折高护栏台头
    s.box25D(8, 21, 24, 10, 9, DARK_WOOD, 4, MAT.SOLID);

    // 柜面上陈列的双尊红布封口青瓷佳酿酒坛（part 5..6）
    for (const jx of [13, 36]) {
      drawCylinderV(s, jx, 14, 11, 13, 2.5, JD, 5, 5, MAT.CRYSTAL);
      s.disc(jx + 5, 13, 4.8, 2.0, LQ.lt, 6, MAT.SOLID);
      s.rect(jx + 3, 20, 5, 4, SILK_CREAM.hi, 6, LOCK_SOLID);
    }
    // 白瓷酒壶与三只品酒小盏（part 7）
    drawCylinderV(s, 58, 23, 7, 9, 2, MARBLE, 7, 7, MAT.SOLID);
    for (const cx0 of [69, 75, 81]) {
      s.box25D(cx0, 28, 4, 3, 2, MARBLE, 7, MAT.SOLID);
      s.px(cx0 + 1, 28, JD.lt, 7, LOCK_CRYSTAL);
    }
    // 右侧掌柜黄铜框算盘与账册（stamp 刻画算珠，part 8）
    s.box25D(91, 27, 15, 3, 7, DARK_WOOD, 8, MAT.SOLID);
    s.stamp([
      'gGgGgGgGg',
      'b.b.b.b.b',
      'ggggggggg',
      'G.G.G.G.G',
      'gGgGgGgGg',
    ], { G: GD.hi, g: GD.b, b: IK.dk }, 94, 28, 8, MAT.METAL);
    s.box25D(108, 27, 9, 3, 6, JD, 9, MAT.SOLID);
  });

  // 40. market_stall (2x1: 128x76 -> 64x38) — 宋韵市井商铺摊位（赭红素白条纹布篷 + 药篓 + 锦缎绸匹）
  B.market_stall = mkBld(128, 76, (s) => {
    // 后排立柱与主木货柜台 (落底 y=72 -> botPad=2，part 1..2)
    s.rect(12, 24, 5, 46, DARK_WOOD.b, 1, MAT.SOLID);
    s.rect(111, 24, 5, 46, DARK_WOOD.dk, 1, MAT.SOLID);
    s.box25D(26, 41, 76, 22, 10, TM, 2, MAT.SOLID);
    // 前排支撑木柱（落底 y=72，part 3）
    s.box25D(24, 25, 5, 45, 3, TM, 3, MAT.SOLID);
    s.box25D(99, 25, 5, 45, 3, DARK_WOOD, 3, MAT.SOLID);

    // 柜台左外侧与右外侧竹编满载灵草果篓（part 4..5）
    drawCylinderV(s, 7, 50, 15, 19, 3.5, STRAW, 4, 4, MAT.ORGANIC);
    s.canopy([[14, 48, 7, 4], [12, 46, 4, 2.5]], FL, 5, MAT.ORGANIC);
    drawCylinderV(s, 106, 51, 15, 18, 3.5, BAMBOO, 4, 4, MAT.ORGANIC);
    s.canopy([[113, 49, 6.5, 4]], TC, 5, MAT.ORGANIC);

    // 货台桌面陈列的三匹华美宋锦绸缎卷（翡翠锦、朱砂绫、织金缎，part 6..8）
    drawCylinderH(s, 34, 37, 17, 7, JD, 6, 6, MAT.SOLID);
    drawCylinderH(s, 55, 37, 17, 7, LQ, 7, 7, MAT.SOLID);
    drawCylinderH(s, 76, 37, 17, 7, GD, 8, 8, MAT.SOLID);

    // 顶部赭红与素绢相间条纹斜坡遮阳布篷 + 垂边挂穗（y=6..27，遵循左上天光衰减，part 9..10）
    for (let dy = 0; dy < 17; dy++) {
      const py = 6 + dy;
      const t = dy / 16;
      const x0 = 10 - Math.round(t * 4);
      const x1 = 118 + Math.round(t * 4);
      const span = Math.max(1, x1 - x0);
      for (let x = x0; x <= x1; x++) {
        const stripe = Math.floor((x - x0) / 9) % 2 === 0;
        const P = stripe ? TC : SILK_CREAM;
        const xn = (x - x0) / span;
        const shade = xn * 0.52 + t * 0.48;
        const col = shade < 0.28 ? P.hi : (shade < 0.58 ? P.lt : (shade < 0.82 ? P.b : P.md));
        s.px(x, py, col, stripe ? 9 : 10, MAT.SOLID);
      }
    }
    // 布篷波浪垂帘边
    for (let x = 6; x <= 120; x += 6) {
      const stripe = Math.floor((x - 6) / 9) % 2 === 0;
      s.rect(x, 23, 4, 3, stripe ? TC.md : SILK_CREAM.md, 9, LOCK_SOLID);
    }
  });

  // 41. harbor_boat (2x1: 128x76 -> 64x38) — 宋制内河乌篷木帆船（弧形船身 + 竹编舱棚 + 收拢硬帆）
  B.harbor_boat = mkBld(128, 76, (s) => {
    // 船底碧水波纹托座 (落底 y=72 -> botPad=2，part 1)
    s.disc(64, 65, 52, 7.2, WT.md, 1, MAT.SOLID);
    s.disc(61, 64, 46, 5.8, WT.b, 1, MAT.SOLID);
    s.disc(50, 62.5, 28, 3.6, WT.lt, 1, MAT.SOLID);
    s.rect(26, 63, 16, 1, WT.hi, 1, LOCK_SOLID);
    s.rect(74, 67, 18, 1, WT.hi, 1, LOCK_SOLID);

    // 优雅微翘首尾的宋式杉木尖头平底船身（y=38..64，part 2..3）
    for (let dy = 0; dy < 25; dy++) {
      const py = 39 + dy;
      const t = dy / 24;
      const bowLift = dy < 8 ? (8 - dy) * 1.4 : 0;
      const hullShrink = t > 0.45 ? Math.round((t - 0.45) * 32) : 0;
      const x0 = Math.max(4, Math.round(7 + hullShrink - bowLift * 0.4));
      const x1 = Math.min(123, Math.round(121 - hullShrink + bowLift * 0.4));
      const span = Math.max(1, x1 - x0);
      const isPlankSeam = (dy % 5 === 0) && dy > 2;
      for (let x = x0; x <= x1; x++) {
        const xn = (x - x0) / span;
        const shade = xn * 0.56 + t * 0.44 + (isPlankSeam ? 0.14 : 0);
        let col;
        if (dy <= 1 && xn < 0.72) col = TM.hi;
        else if (shade < 0.28) col = TM.hi;
        else if (shade < 0.50) col = TM.lt;
        else if (shade < 0.72) col = TM.b;
        else if (shade < 0.88) col = DARK_WOOD.b;
        else col = DARK_WOOD.dk;
        s.px(x, py, col, 2, MAT.SOLID);
      }
    }
    // 甲板内舱口与船首盘绳、铜风灯
    s.rect(20, 41, 86, 4, DARK_WOOD.md, 3, MAT.SOLID);
    s.disc(19, 41, 4.5, 2.2, STRAW.lt, 3, MAT.ORGANIC);
    s.rect(13, 35, 3, 4, GD.hi, 3, LOCK_METAL);

    // 船中拱形青竹乌篷客舱与暖木格窗（part 4..5）
    s.box25D(44, 30, 42, 13, 4, DARK_WOOD, 4, MAT.SOLID);
    s.roof25D(41, 22, 48, 11, ROOF_SLATE, 5, MAT.SOLID, { eaveFlare: 3, tileStep: 4, partRidge: 5 });
    for (const wx of [51, 67]) {
      s.rect(wx, 35, 8, 5, GD.lt, 4, LOCK_SOLID);
      s.rect(wx + 3, 35, 2, 5, DARK_WOOD.dk, 4, LOCK_SOLID);
    }

    // 船桅与整齐收拢绑扎的素绢硬帆竹桁（y=5..38，part 6..7）
    s.rect(35, 5, 3, 37, DARK_WOOD.b, 6, MAT.SOLID);
    s.rect(35, 5, 1, 37, TM.lt, 6, MAT.SOLID);
    s.box25D(22, 11, 30, 6, 3, SILK_CREAM, 7, MAT.SOLID);
    s.rect(21, 10, 32, 2, BAMBOO.lt, 7, LOCK_SOLID);
    s.rect(21, 17, 32, 2, BAMBOO.b, 7, LOCK_SOLID);
    for (const rx of [28, 36, 44]) {
      s.rect(rx, 11, 1, 6, LQ.b, 7, LOCK_SOLID);
    }
  });

  // 42. dining_table (2x1: 128x76 -> 64x38) — 宋式朱漆长宴桌（青白瓷碗筷 + 青瓷茶壶 + 前后长条凳）
  B.dining_table = mkBld(128, 76, (s) => {
    // 后排长条木坐凳（part 1）
    s.box25D(18, 22, 92, 8, 5, DARK_WOOD, 1, MAT.SOLID);

    // 中央修长紫檀朱漆宴饮大桌（part 2..4）
    for (const [lx, pal] of [[15, DARK_WOOD], [61, DARK_WOOD], [107, DARK_WOOD]]) {
      s.rect(lx, 44, 6, 22, lx < 64 ? pal.b : pal.dk, 2, MAT.SOLID);
    }
    s.box25D(12, 27, 104, 10, 14, DARK_WOOD, 3, MAT.SOLID);
    // 贯穿桌心的宋锦朱砂织金桌旗（part 4）
    s.rect(16, 32, 96, 5, LQ.b, 4, MAT.SOLID);
    s.rect(16, 32, 54, 2, LQ.lt, 4, MAT.SOLID);
    s.rect(16, 31, 96, 1, GD.lt, 4, LOCK_METAL);
    s.rect(16, 37, 96, 1, GD.b, 4, LOCK_METAL);

    // 桌面四席青花白瓷饭碗、竹箸与中央青瓷执壶佳肴（part 5..6）
    for (const bx of [24, 46, 76, 98]) {
      s.disc(bx, 34, 4.2, 2.8, MARBLE.b, 5, MAT.SOLID);
      s.disc(bx - 0.6, 33.4, 3.0, 1.8, MARBLE.hi, 5, MAT.SOLID);
      s.rect(bx + 5, 31, 1, 6, BAMBOO.lt, 5, LOCK_SOLID);
    }
    // 中席鎏金托盘与温润青瓷茶壶
    s.disc(64, 34, 7.5, 4.2, BZ.b, 6, MAT.METAL);
    drawCylinderV(s, 60, 25, 8, 9, 2, JD, 6, 6, MAT.CRYSTAL);
    s.px(62, 24, GD.hi, 6, LOCK_METAL);

    // 前排接地长条实木坐凳 (落底 y=72 -> botPad=2，part 7)
    for (const lx of [22, 61, 100]) {
      s.box25D(lx, 61, 6, 9, 3, TM, 7, MAT.SOLID);
    }
    s.box25D(18, 52, 92, 6, 6, TM, 8, MAT.SOLID);
  });

  // 44. magma_forge (2x2: 128x136 -> 64x68) — 2x2 地火重锻铸造工坊（熔岩导流槽 + 双青铜风箱 + 重型铁砧 + 巨岩高烟囱，0 自发光）
  B.magma_forge = mkBld(128, 136, (s) => {
    // 2x2 厚重黑曜玄岩与青石工业铸造台基 (落底 y=132 -> botPad=2，part 1..2)
    s.box25D(6, 98, 116, 23, 12, OBSIDIAN, 1, MAT.SOLID, { rivets: true, rivetPal: BZ });
    s.box25D(10, 74, 108, 16, 18, ST, 2, MAT.SOLID);

    // 左后拔地高耸的石砌玄铁箍排烟巨囱（y=8..78，part 3..4）
    s.box25D(14, 14, 28, 62, 6, OBSIDIAN, 3, MAT.SOLID);
    s.box25D(12, 9, 32, 6, 4, IK, 4, MAT.METAL);
    s.box25D(13, 38, 30, 4, 2, BZ, 4, MAT.METAL);
    s.box25D(13, 58, 30, 4, 2, BZ, 4, MAT.METAL);
    s.disc(28, 11, 10, 2.5, EM.b, 4, MAT.SOLID);
    s.disc(26, 10.6, 5, 1.4, EM.hi, 4, LOCK_SOLID);

    // 中央穹顶地火熔铁母炉与向前贯通的炽金熔岩导流明槽（0 EMISSIVE，part 5..7）
    drawCylinderV(s, 42, 30, 42, 50, 7, OBSIDIAN, 5, 6, MAT.SOLID);
    s.box25D(40, 42, 46, 5, 2, BZ, 6, MAT.METAL, { rivets: true, rivetPal: GD });
    // 拱形炽热出铁口
    s.rect(54, 58, 18, 20, IK.dk, 7, MAT.SOLID);
    s.disc(63, 68, 7, 8, EM.b, 7, MAT.SOLID);
    s.disc(62, 67, 4.5, 5.5, EM.lt, 7, MAT.SOLID);
    s.disc(61, 66, 2.5, 3.0, EM.hi, 7, LOCK_SOLID);
    // 熔岩流金石槽与前端铸锭模具（part 8）
    s.box25D(53, 76, 20, 18, 12, OBSIDIAN, 8, MAT.SOLID);
    s.rect(58, 76, 10, 18, EM.b, 9, MAT.SOLID);
    s.rect(58, 76, 6, 15, EM.lt, 9, MAT.SOLID);
    s.rect(59, 76, 3, 10, EM.hi, 9, LOCK_SOLID);
    s.box25D(51, 98, 24, 10, 5, IK, 8, MAT.METAL);
    s.rect(55, 100, 16, 3, EM.hi, 9, LOCK_SOLID);

    // 右侧并列双座大型皮革青铜鼓风箱（part 10..11）
    for (const by of [44, 68]) {
      s.box25D(88, by, 26, 14, 7, DARK_WOOD, 10, MAT.SOLID);
      s.box25D(90, by - 2, 22, 4, 5, BZ, 11, MAT.METAL);
      s.rect(82, by + 8, 8, 4, COPPER.lt, 11, LOCK_METAL);
    }

    // 左前锻造甲板：重型双角精钢铁砧、铁锤与淬火木桶（part 12..14）
    s.box25D(18, 92, 16, 12, 5, DARK_WOOD, 12, MAT.SOLID);
    s.box25D(15, 84, 22, 7, 5, IK, 13, MAT.METAL);
    s.rect(11, 86, 5, 4, ST.hi, 13, LOCK_METAL);
    s.rect(16, 84, 16, 2, ST.hi, 13, LOCK_METAL);
    // 淬火冷水木桶
    drawCylinderV(s, 37, 92, 12, 15, 3, DARK_WOOD, 14, 14, MAT.SOLID);
    s.disc(43, 92.5, 4.2, 1.8, WT.lt, 14, LOCK_SOLID);
  });

  // 45. beast_pen (3x2: 192x136 -> 96x68) — 3x2 宋风青瓦灵兽牧苑（左半木构草阁蓄草楼 + 右半围栏牧场与饮水桶槽）
  B.beast_pen = mkBld(192, 136, (s) => {
    // 全域牧场夯土与青石围边地基 (落底 y=132 -> botPad=2，part 1)
    s.box25D(6, 84, 180, 12, 37, STRAW, 1, MAT.SOLID);
    s.box25D(6, 118, 92, 11, 4, ST, 2, MAT.SOLID);

    // 右半区后排与侧边宋式榫卯原木牧场后围栏（x=96..184，part 3）
    for (let fx = 102; fx <= 178; fx += 19) {
      s.box25D(fx, 56, 6, 30, 3, DARK_WOOD, 3, MAT.SOLID);
    }
    s.box25D(96, 63, 88, 4, 2, TM, 3, MAT.SOLID);
    s.box25D(96, 75, 88, 4, 2, TM, 3, MAT.SOLID);

    // 右半区牧场设施：橡木储水桶 + 青石清泉饮水槽 + 满盛灵谷干草饲槽（part 4..6）
    drawCylinderV(s, 106, 72, 18, 25, 4, DARK_WOOD, 4, 4, MAT.SOLID);
    s.rect(106, 79, 18, 2, BZ.lt, 4, LOCK_METAL);
    s.rect(106, 90, 18, 2, BZ.b, 4, LOCK_METAL);
    s.disc(115, 72.5, 6.8, 2.5, WT.lt, 4, LOCK_SOLID);

    s.box25D(127, 83, 28, 11, 7, ST, 5, MAT.SOLID);
    s.rect(130, 85, 22, 5, WT.b, 5, MAT.SOLID);
    s.rect(130, 85, 13, 2, WT.hi, 5, LOCK_SOLID);

    s.box25D(157, 88, 22, 12, 7, TM, 6, MAT.SOLID);
    s.canopy([[165, 87, 7, 4], [172, 88, 6, 3.5]], GD, 6, MAT.ORGANIC);

    // 左半区宽敞木构遮雨牧棚（x=8..98，杉木板壁 + 四根粗木立柱 + 二层储草阁楼 + 青绿琉璃瓦顶，part 7..12）
    s.box25D(12, 52, 82, 54, 4, DARK_WOOD, 7, MAT.SOLID);
    // 棚内松软金黄干草卧铺
    s.canopy([
      [34, 98, 15, 6],
      [54, 99, 16, 6],
      [72, 100, 13, 5],
    ], STRAW, 8, MAT.ORGANIC);
    for (const [px0, pal] of [[12, TM], [38, TM], [66, TM], [90, DARK_WOOD]]) {
      s.box25D(px0, 52, 6, 66, 3, pal, 9, MAT.SOLID);
    }
    // 二层敞口储草阁楼与成捆金黄草垛（part 10）
    s.box25D(26, 36, 54, 18, 3, TM, 10, MAT.SOLID);
    s.rect(34, 40, 38, 13, IK.dk, 10, MAT.SOLID);
    s.box25D(37, 43, 14, 8, 2, STRAW, 11, MAT.ORGANIC);
    s.box25D(53, 44, 15, 7, 2, STRAW, 11, MAT.ORGANIC);

    // 翠绿琉璃瓦宋式悬山牧棚大屋顶（y=12..54，part 12..13）
    s.roof25D(6, 14, 94, 26, ROOF_TEAL, 12, MAT.SOLID, { eaveFlare: 5, tileStep: 5, partRidge: 13 });
    crownSongRidge(s, 6, 14, 94, 26, GD, 13);

    // 右半区前排接地原木牧场围栏（落底 y=132 -> botPad=2，part 14）
    for (const fx of [100, 126, 152, 178]) {
      s.box25D(fx, 100, 6, 29, 4, TM, 14, MAT.SOLID);
    }
    s.box25D(98, 107, 86, 4, 3, TM, 14, MAT.SOLID);
    s.box25D(98, 119, 86, 4, 3, DARK_WOOD, 14, MAT.SOLID);
  });

  registerCourtyardArt(bank);

  // 47. spirit_arena + spirit_arena_0, spirit_arena_1 (3x3: 192x200 -> 96x100) — 八角演武聚灵巨坛（阴阳太极青白玉阵盘 + 四角青铜龙纹火鼎，锁死底座与北侧兵器架）
  for (let f = 0; f < 2; f++) {
    B[`spirit_arena_${f}`] = mkBld(192, 200, (s) => {
      // 八角双层青石与汉白玉演武巨台（落底 y=196 -> botPad=2，双帧 100% 锁定，part 1..3）
      // 底层厚重青石立面裙座 (y=30..196)
      fillOctagonFlat(s, 8, 30, 176, 167, 38, ST, 1, MAT.SOLID);
      for (let x = 44; x <= 148; x++) {
        s.rect(x, 186, 1, 11, x < 86 ? ST.md : IK.md, 1, MAT.SOLID);
      }
      // 上层平整汉白玉八角演武坛面 (y=24..184)
      fillOctagonFlat(s, 14, 24, 164, 160, 34, MARBLE, 2, MAT.SOLID);

      // 四方汉白玉登坛石阶（南阶落底 y=196，北阶附演武兵器架锁定 minY=10，part 3..4）
      s.box25D(72, 180, 48, 12, 5, MARBLE, 3, MAT.SOLID);
      for (let sy = 185; sy <= 194; sy += 3) {
        s.rect(75, sy, 42, 1, ST.b, 3, LOCK_SOLID);
      }
      s.box25D(72, 18, 48, 6, 4, MARBLE, 4, MAT.SOLID);
      s.box25D(6, 86, 10, 28, 4, MARBLE, 4, MAT.SOLID);
      s.box25D(176, 86, 10, 28, 4, ST, 4, MAT.SOLID);
      // 北阶演武兵器木架（锁定 minY=10 恒定！）
      s.box25D(76, 13, 40, 6, 2, DARK_WOOD, 4, MAT.SOLID);
      for (const wx of [82, 91, 100, 109]) {
        s.rect(wx, 10, 2, 10, wx < 96 ? ST.hi : GD.lt, 4, LOCK_METAL);
      }

      // 坛心青铜鎏金八卦外阵环（中心 96, 104，外径 rx=52, ry=44，直接写入 typed array）
      const acx = 96, acy = 104;
      const u32 = s.u32, partBuf = s.part, matBuf = s.mat, sw = s.w;
      for (let dy = -45; dy <= 45; dy++) {
        const rowOff = (acy + dy) * sw + acx;
        const y2 = (dy / 44) * (dy / 44);
        for (let dx = -53; dx <= 53; dx++) {
          const r2 = (dx / 52) * (dx / 52) + y2;
          if (r2 < 0.64 || r2 > 1.0) continue;
          const light = (-dx * 0.65 - dy * 0.76) / 52;
          const idx = rowOff + dx;
          u32[idx] = light > 0.38 ? GD.hi : (light > 0.08 ? GD.lt : (light > -0.25 ? BZ.b : BZ.md));
          partBuf[idx] = 5;
          matBuf[idx] = MAT.METAL;
        }
      }

      // 阴阳双鱼太极玉阵盘（阳鱼 part 6 羊脂白玉，阴鱼 part 7 翡翠苍玉，各自独立服从左上受光！）
      for (let dy = -35; dy <= 35; dy++) {
        const rowOff = (acy + dy) * sw + acx;
        const ny = dy / 34;
        const ny2 = ny * ny;
        const nyTop2 = (ny + 0.5) * (ny + 0.5);
        const nyBot2 = (ny - 0.5) * (ny - 0.5);
        const yShade = (ny + 1) * 0.22;
        for (let dx = -42; dx <= 42; dx++) {
          const nx = dx / 41;
          const nx2 = nx * nx;
          if (nx2 + ny2 > 1) continue;

          const dTop = nx2 + nyTop2;
          const dBot = nx2 + nyBot2;
          let isYang;
          if (dTop <= 0.04) isYang = false;
          else if (dBot <= 0.04) isYang = true;
          else if (dTop < 0.25) isYang = true;
          else if (dBot < 0.25) isYang = false;
          else isYang = nx < 0;

          const shade = (nx + 1) * 0.28 + yShade;
          const idx = rowOff + dx;
          if (isYang) {
            u32[idx] = shade < 0.32 ? MARBLE.hi : (shade < 0.66 ? MARBLE.lt : MARBLE.b);
            partBuf[idx] = 6;
          } else {
            u32[idx] = shade < 0.32 ? JD.lt : (shade < 0.64 ? JD.b : (shade < 0.85 ? JD.md : JD.dk));
            partBuf[idx] = 7;
          }
          matBuf[idx] = MAT.CRYSTAL;
        }
      }

      // 四角镇坛青铜蟠龙灵火巨鼎（底部前排鼎座固定不动，仅鼎口微火轻跳，0 EMISSIVE，part 8..9）
      const braziers = [
        [34, 46, true],
        [158, 46, true],
        [34, 156, false],
        [158, 156, false],
      ];
      for (const [bx, by, allowFlame] of braziers) {
        drawOctagonPlinth(s, bx, by + 4, 10, 4, 7, IK, 8, 8, MAT.METAL);
        drawCylinderV(s, bx - 8, by - 6, 16, 12, 3.5, BZ, 9, 9, MAT.METAL);
        s.rect(bx - 10, by - 4, 3, 6, GD.lt, 9, LOCK_METAL);
        s.rect(bx + 7, by - 4, 3, 6, BZ.md, 9, LOCK_METAL);
        // 鼎内青玉金焰（南侧两鼎火焰高度完全固定以确保底部 1/4 零重心漂移；北侧两鼎双帧呼吸跃动！）
        const lift = (allowFlame && f === 1) ? 2 : 0;
        s.disc(bx, by - 7 - lift * 0.5, 5.0, 2.5 + lift * 0.4, JD.b, 10, LOCK_CRYSTAL);
        s.disc(bx - 0.5, by - 8 - lift, 3.0, 2.0 + lift * 0.4, JD.hi, 10, LOCK_CRYSTAL);
        s.px(bx - 1, by - 10 - lift, GD.hi, 10, MAT.SPARKLE);
      }
    });
  }
  B.spirit_arena = B.spirit_arena_0;
}

// 修行器具：案是案，鼎是鼎。以榫接、压边、金属耳和瓷釉区别器物，
// 只在丹坊的北边保留一排出檐，不用一座屋顶盖住整个工作面。
function registerScholarsCourt(out) {
  const wood={hi:'#f4b66c',lt:'#ce8254',b:'#97492c',md:'#682f22',dk:'#381f20'};
  const blue={hi:'#b4e4d1',lt:'#68b4a2',b:'#377a73',md:'#22535a',dk:'#192f3a'};
  const brass={hi:'#ffdf94',lt:'#ecb863',b:'#b17337',md:'#72422c',dk:'#452b26'};
  const pale={hi:'#fff8cf',lt:'#f7e6bd',b:'#d7cca5',md:'#91836e',dk:'#4d4541'};
  const red={hi:'#ffad6b',lt:'#ea6638',b:'#bf352b',md:'#892635',dk:'#411823'};
  const jade={hi:'#e8fff3',lt:'#91ffda',b:'#45bd9c',md:'#257573',dk:'#17404a'};
  function taper(s,c,y,w,h,p,part){
    const l=c-w,r=c+w;
    panel(s,[l+2,y,r-2,y,r,y+h-1,l,y+h-1],p.md,part);
    s.rect(l+3,y,2*w-6,h-2,p.b,part);
    s.rect(l+3,y,2*w-6,2,p.lt,part);
    s.rect(l+3,y,2,h-3,p.hi,part);
  }
  function eaves(s,x,y,w,h) {
    for(let i=0;i<w;i++){
      const edge=Math.abs(2*i/(w-1)-1);
      const top=y+Math.round(4*(1-edge**4));
      const height=h-Math.round(4*edge**4);
      s.rect(x+i,top,1,height,[blue.md,blue.b,blue.b,blue.lt,blue.b,blue.dk][i%6],22);
      s.rect(x+i,top+height,1,2,brass.lt,23,LOCK_METAL);
      s.rect(x+i,top+height+2,1,2,wood.dk,23);
    }
    crownSongRidge(s,x+2,y+3,w-4,h,brass,24);
  }
  function urn(s,c,y,p,k) {
    s.disc(c,y+5,5,2,wood.dk,k);
    s.disc(c,y,5,6,p.md,k+1);
    s.disc(c-1,y-1,4,5,p.b,k+1);
    s.disc(c-2,y-2,2,3,p.lt,k+1);
    s.rect(c-3,y-7,7,3,p.dk,k+2);s.rect(c-3,y-7,6,1,p.hi,k+2);
    s.rect(c-1,y-6,2,2,red.lt,k+2);
  }
  function lamp(s,x,y,k){
    s.rect(x-1,y-9,2,22,brass.md,k);
    s.disc(x,y,6,7,red.md,k);
    s.disc(x-1,y-1,5,6,red.b,k+1);
    s.disc(x-1,y,3,6,red.lt,k+1);
    s.rect(x-2,y-5,2,9,'#ffe28a',k+1,MAT.SPARKLE);
    s.rect(x-3,y-7,6,2,brass.lt,k+2);s.rect(x-3,y+6,6,2,brass.b,k+2);
    s.rect(x-1,y+9,3,5,red.b,k+2);
  }
  function desk(s) {
    for(const x of [6,50]){
      joinery(s,x,25,8,36,wood,1);
      joinery(s,x-1,54,10,5,brass,2,LOCK_METAL);
    }
    joinery(s,4,14,56,37,wood,3);
    s.rect(7,16,50,29,'#ab5b37',3);
    for(let i=0;i<4;i++)s.rect(7,19+i*7,49,1,'#874129',3);
    for(const x of [5,48]){
      brush(s,[x,44,x,39,x+8,39,x+8,42,x+4,42],brass.lt,1,4,LOCK_METAL);
      s.rect(x,47,9,1,brass.b,5);
    }
    // 青瓷笔筒，中间的绢轴，右侧端砚和朱印。
    s.rect(18,20,21,18,pale.lt,6);
    for(const x of [15,38]){
      s.rect(x+1,16,2,27,brass.dk,7);
      s.rect(x,18,4,23,pale.b,8);s.rect(x,18,2,21,pale.hi,8);
    }
    for(let j=0;j<4;j++){
      const x=34-4*j;
      s.rect(x,23,1,5+j,IK.b,9);s.rect(x,31,1,3-j,wood.md,9);
    }
    s.rect(22,32,3,3,red.b,9);
    joinery(s,45,30,10,9,IK,10);
    s.disc(49,34,3,2,'#111e26',11);
    brush(s,[42,37,53,23],brass.lt,2,12);
    for(const j of [-1,0,1])brush(s,[10,20,10+j*4,6+j],j?brass.lt:pale.hi,2,12);
    urn(s,10,22,blue,13);
    for(let i=0;i<3;i++){
      joinery(s,39+i,17-i*4,17,7,i===1?red:blue,16+i);
      s.rect(41+i,19-i*4,9,2,pale.lt,16+i);
    }
  }
  function burner(s,c,y){
    for(const d of [-1,1]){
      const x=c+d*12;
      brush(s,[x,y+6,x+d*2,y+19,x+d*4,y+20],brass.md,5,6);
      brush(s,[x-1,y+8,x+d*2-1,y+19],brass.lt,2,6,LOCK_METAL);
      brush(s,[x,y-5,c+d*23,y-14,c+d*24,y-3,c+d*16,y+4],brass.dk,6,7);
      brush(s,[x,y-6,c+d*23,y-15,c+d*24,y-4,c+d*16,y+3],brass.lt,3,7,LOCK_METAL);
    }
    s.disc(c,y,19,15,brass.dk,8);
    s.disc(c-1,y-1,18,14,blue.md,8);
    s.disc(c-3,y-3,16,12,blue.b,8);
    s.disc(c-10,y-5,5,6,blue.lt,8);
    for(let i=-16;i<=16;i++){
      const bend=Math.round(4-i*i/67);
      s.rect(c+i,y+bend+3,1,2,brass.b,9,LOCK_METAL);
      s.rect(c+i,y+bend-6,1,2,brass.lt,9,LOCK_METAL);
    }
    for(let i=-2;i<=2;i++){
      const x=c+i*6,cy=y+2-Math.abs(i);
      brush(s,[x-3,cy,x,cy+3,x+3,cy],brass.lt,1,10);
    }
    inlay(s,c,y+2,4,jade,12,false);
    s.disc(c,y-9,19,6,brass.b,13,LOCK_METAL);
    s.disc(c,y-11,18,5,brass.lt,13,LOCK_METAL);
    s.disc(c,y-12,15,4,brass.dk,14);
    s.disc(c,y-12,12,3,'#f98b32',14);s.disc(c-2,y-13,7,2,'#ffdd73',14,MAT.SPARKLE);
    s.disc(c,y-17,13,5,blue.dk,15);
    s.disc(c-1,y-18,12,5,blue.b,15);
    s.disc(c-4,y-19,7,3,blue.lt,15);
    s.disc(c,y-23,6,2,brass.lt,16,LOCK_METAL);
    inlay(s,c,y-26,4,jade,17,false);
  }
  function stove(s){
    fillOctagonFlat(s,5,35,54,26,7,ST,1);
    fillOctagonFlat(s,6,33,52,23,7,DARK_WOOD,2);
    s.disc(32,46,21,8,wood.dk,3);
    s.disc(32,49,10,5,red.lt,4);
    s.disc(32,48,6,4,'#ffe68c',4,MAT.SPARKLE);
    burner(s,32,35);
  }
  function monument(s){
    fillOctagonFlat(s,8,41,48,20,6,ST,1);
    fillOctagonFlat(s,12,38,40,16,4,ROOF_TEAL,2);
    taper(s,32,28,13,20,ST,3);
    joinery(s,21,10,22,31,wood,6);
    joinery(s,24,13,16,29,brass,7,LOCK_METAL);
    s.rect(26,15,11,25,blue.dk,8);
    brush(s,[31,18,28,25,31,34,35,25,31,18],jade.b,2,9);
    inlay(s,31,25,4,jade,10,false);
    for(const x of [14,49])lamp(s,x,27,11);
    eaves(s,6,4,52,11);
  }
  // 立于阵眼的抱鼓石柱。莲瓣托起一枚玉璧，内圈的符点随供能状态亮起。
  function ward(s,f){
    const p=f?jade:blue;
    fillOctagonFlat(s,8,43,48,18,6,ST,1);
    fillOctagonFlat(s,10,40,44,14,6,ROOF_TEAL,2);
    fillOctagonFlat(s,14,38,36,12,4,BZ,3,LOCK_METAL);
    s.disc(32,42,14,6,wood.dk,4);
    taper(s,32,24,9,22,blue,5);
    for(const x of [22,39])joinery(s,x,24,4,20,brass,6,LOCK_METAL);
    for(let d of [-1,1]){
      panel(s,[32,44,32+d*18,33,32+d*15,42,32+d*10,47,32,47],blue.lt,7);
      brush(s,[32+d*16,35,32+d*10,44,32,46],brass.lt,2,8,LOCK_METAL);
    }
    for(const [r,color] of [[16,brass.dk],[15,brass.lt],[14,blue.dk],[12,blue.lt],[10,blue.b],[8,brass.lt],[7,blue.dk]])
      s.disc(32,20,r,r,color,9);
    for(let j=0;j<8;j++){
      const a=j*Math.PI/4,x=32+Math.round(11*Math.cos(a)),y=20+Math.round(11*Math.sin(a));
      s.disc(x,y,1,2,f&&j%4===f-1?p.hi:p.lt,10);
    }
    inlay(s,32,20,5,p,11,false);
    inlay(s,32,42,3,p,12,false);
    for(const x of [15,49]){
      s.rect(x-1,19,2,9,brass.lt,13,LOCK_METAL);
      s.disc(x,28,2,2,brass.hi,13);
      s.rect(x-1,30,3,5,red.b,13);
    }
  }
  function gallery(s) {
    joinery(s,7,34,114,88,ST,1);
    for(let j=0;j<4;j++)for(let i=0;i<5;i++)
      joinery(s,10+i*22,40+j*19,21,18,(i+j)%2?wood:TM,2);
    joinery(s,13,17,102,27,wood,4);
    for(let x=17;x<111;x+=14) {
      s.rect(x,22,11,18,'#f6cd85',5);
      for(const j of [2,7])s.rect(x+j,21,1,19,wood.md,5);
      s.rect(x,28,11,1,wood.md,5);
    }
    for(const x of [11,92]){
      joinery(s,x,43,25,56,wood,6);
      for(let i=0;i<2;i++)for(let j=0;j<4;j++){
        joinery(s,x+2+11*i,47+j*11,10,10,TM,7);
        s.rect(x+5+11*i,51+j*11,4,2,brass.lt,8,LOCK_METAL);
      }
      urn(s,x+6,46,pale,10);urn(s,x+18,45,blue,10);
    }
    joinery(s,38,47,52,66,red,4);
    joinery(s,41,50,46,60,brass,5);
    s.rect(43,52,41,55,red.md,5);
    s.disc(64,81,25,19,wood.dk,6);s.disc(64,79,23,17,brass.b,6);s.disc(64,78,21,16,blue.md,6);
    burner(s,64,68);
    for(const x of [13,103]){
      taper(s,x+5,79,5,32,wood,17);joinery(s,x-1,100,13,12,ST,18);
      lamp(s,x+5,84,19);
    }
    eaves(s,5,5,118,17);
    joinery(s,48,23,32,13,brass,25,LOCK_METAL);
    s.rect(50,25,27,8,blue.dk,26);
    for(const x of [56,64,72])inlay(s,x,29,2,brass,27,false);
    for(let j=0;j<3;j++)joinery(s,41-j*2,111+j*5,46+j*4,5,ST,28);
    for(const x of [26,101])lamp(s,x,29,29);
  }
  function court(s){
    fillOctagonFlat(s,6,11,180,178,43,ST,1);
    fillOctagonFlat(s,6,6,180,176,43,ROOF_TEAL,2);
    fillOctagonFlat(s,10,10,172,168,41,BZ,3,LOCK_METAL);
    fillOctagonFlat(s,12,12,168,164,40,ST,4);
    for(let k=0;k<8;k++){
      const a=k*Math.PI/4,dx=Math.cos(a),dy=Math.sin(a);
      brush(s,[96+dx*56,95+dy*56,96+dx*85,95+dy*82].map(Math.round),ST.dk,2,4);
    }
    for(const [r,c] of [[76,blue.dk],[73,brass.lt],[71,blue.md],[51,brass.b],[49,blue.dk],[44,brass.lt],[42,blue.b],[38,ST.dk]])
      s.disc(96,94,r,r-2,c,5,LOCK_METAL);
    // 乾、巽、坎、艮、坤、震、离、兑；分爻只在该爻正中断开。
    const signs=[7,6,2,4,0,1,5,3];
    for(let k=0;k<8;k++){
      const a=k*Math.PI/4-Math.PI/2,dx=Math.cos(a),dy=Math.sin(a);
      const pt=(r,u)=>[Math.round(96+r*dx-u*dy),Math.round(94+(r-1)*dy+u*dx)];
      for(let j=0;j<3;j++){
        const r=55+j*5;
        const segments=(signs[k]&(1<<j))?[[-11,11]]:[[-11,-3],[3,11]];
        for(const [u,v] of segments)brush(s,[...pt(r,u),...pt(r,v)],'#fed98f',3,6,LOCK_METAL);
      }
      inlay(s,...pt(46,0),3,jade,7,false);
    }
    s.disc(96,94,35,35,'#192e37',8);
    for(let dy=-34;dy<=34;dy++){
      const len=Math.floor(Math.sqrt(35*35-dy*dy));
      s.rect(96-len,94+dy,len+1,1,'#ebdeb9',8);
    }
    s.disc(96,77,17,17,'#ebdeb9',8);s.disc(96,111,17,17,'#192e37',8);
    s.disc(96,77,6,6,'#192e37',9);s.disc(96,111,6,6,'#ebdeb9',9);
    for(const x of [30,162])for(const y of [30,158]){
      fillOctagonFlat(s,x-13,y-7,26,21,5,ST,10);
      taper(s,x,y-13,9,17,wood,11);
      lamp(s,x,y-15,12);
      eaves(s,x-13,y-26,26,6);
    }
    for(let j=0;j<3;j++)joinery(s,72-j*3,175+j*5,48+j*6,4,ST,16);
  }
  for(const [id,w,fn] of [['research_bench',64,desk],['alchemy_stove',64,stove],['array_pillar',64,monument],['alchemy_hall',128,gallery],['spirit_arena',192,court]]){
    const sprite=out['light_'+id+'_0']=mkBld(w,w,fn);
    if(id==='alchemy_hall')sprite.lamplights=[[26,29],[101,29],[18,84],[108,84]];
    if(id==='array_pillar')sprite.lamplights=[[14,27],[49,27]];
  }
  for(let f=0;f<=4;f++){
    out['light_spirit_pillar_'+f]=mkBld(64,64,s=>ward(s,f));
  }
}
