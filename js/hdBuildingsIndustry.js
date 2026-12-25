// 《灵枢纪元》2x Hi-Bit (hdScale=2) 重工立体自动化产线、城防要塞建筑与实时机械动效层
// 严格遵循 Tier-0 叶子模块依赖约束：仅引入 ./pixelKernel.js 与 ./coreRegistry.js
// 光照与接地规范：统一左上天光 (-0.6, -0.7)，建筑接地留白 botPad ∈ [1..4]，多帧底座零漂移，自发光严格控制在 4 帧以内

import { PALETTES, MAT, ramp, makeHdSprite } from './pixelKernel.js';
import * as CoreRegistry from './coreRegistry.js';

const IRON = ramp('#4d5b6e', { warm: '#cad8e8', cool: '#151a28', contrast: 1.08 });
const SLATE = ramp('#3b4556', { warm: '#9eb0c4', cool: '#121522', contrast: 1.06 });
const OBSIDIAN = ramp('#2f3146', { warm: '#8c92b5', cool: '#100d1e', contrast: 1.12 });
const COPPER = ramp('#b56535', { warm: '#ffd9a8', cool: '#381916', contrast: 1.08 });
const OAK = ramp('#7c4e2b', { warm: '#e8bd88', cool: '#2a1612', contrast: 1.05 });
const DARK_WOOD = ramp('#563520', { warm: '#c48f60', cool: '#1f100e', contrast: 1.05 });
const PLASTER = ramp('#cfc7b6', { warm: '#fff6e4', cool: '#5e5854', contrast: 0.92 });
const ROOF_SLATE = ramp('#3f5860', { warm: '#9cc0c6', cool: '#16222c', contrast: 1.05 });

const DIR_DX = [0, 1, 0, -1];
const DIR_DY = [-1, 0, 1, 0];

function mkBuilding(pxW, pxH, drawFn, extraOpts = null) {
  const opts = extraOpts ? { profile: 'building', ...extraOpts } : { profile: 'building' };
  return makeHdSprite(pxW, pxH, pxW >> 1, pxH >> 1, drawFn, opts);
}

// 2.5D 重铸石铁须弥底座（y + depth + h = H - 3 => 描边后 botPad = 2，左上高光倒角 + 四角青铜锚栓）
function drawHeavyPlinth(s, x, y, w, h, depth, palMain = PALETTES.stone, palBolt = PALETTES.bronze, partId = 1, mat = MAT.SOLID) {
  s.box25D(x, y, w, h, depth, palMain, partId, mat);
  // 侧面切角支撑垫脚，强化重型机械落地咬合感
  const fy = y + depth;
  s.rect(x - 1, fy + Math.max(1, h - 4), 2, Math.min(4, h), palMain.lt, partId, mat);
  s.rect(x + w - 1, fy + Math.max(1, h - 4), 2, Math.min(4, h), palMain.dk, partId, mat);
  // 正面内凹减重槽
  if (w >= 24 && h >= 7) {
    const gw = w - 14;
    s.rect(x + 7, fy + 3, gw, h - 5, palMain.md, partId, mat);
    s.rect(x + 7, fy + 3, gw, 1, palMain.dk, partId, mat);
    s.rect(x + 7, fy + h - 3, gw - 1, 1, palMain.b, partId, mat);
  }
  // 四角青铜地脚螺栓（STAMP_LOCK 免除孤立点误判）
  const bm = MAT.METAL | MAT.STAMP_LOCK;
  if (w >= 16 && h >= 5) {
    const lx = x + 3;
    const rx = x + w - 6;
    s.rect(lx, y + 1, 2, 2, palBolt.lt, partId, bm);
    s.px(lx, y + 1, palBolt.hi, partId, bm);
    s.rect(rx, y + 1, 2, 2, palBolt.b, partId, bm);
    s.rect(lx, fy + 2, 3, 2, palBolt.b, partId, bm);
    s.px(lx, fy + 2, palBolt.hi, partId, bm);
    s.rect(rx, fy + 2, 3, 2, palBolt.md, partId, bm);
    s.px(rx, fy + 2, palBolt.lt, partId, bm);
  }
}

// 2.5D 圆柱/鼓腹炉体光栅器（遵循左上 (-0.6, -0.7) 朗伯漫反射 + 高光脊，带立体椭圆顶盖）
function drawCylinder25D(s, x, y, w, h, capRy, pal, partId = 2, mat = MAT.SOLID) {
  const ix = Math.round(x);
  const iy = Math.round(y);
  const iw = Math.max(4, Math.round(w));
  const ih = Math.max(4, Math.round(h));
  const spanX = Math.max(1, iw - 1);
  const spanY = Math.max(1, ih - 1);
  for (let dy = 0; dy < ih; dy++) {
    const yn = dy / spanY;
    for (let dx = 0; dx < iw; dx++) {
      const xn = dx / spanX;
      const shade = xn * 0.72 + yn * 0.28;
      let col;
      if (xn >= 0.08 && xn <= 0.26 && yn < 0.62) col = pal.hi;
      else if (shade < 0.34) col = pal.lt;
      else if (shade < 0.58) col = pal.b;
      else if (shade < 0.80) col = pal.md;
      else col = pal.dk;
      s.px(ix + dx, iy + dy, col, partId, mat);
    }
  }
  if (capRy > 0) {
    const cx = ix + (iw - 1) * 0.5;
    const rx = iw * 0.5;
    s.disc(cx, iy, rx, capRy, pal.b, partId, mat);
    s.disc(cx - rx * 0.16, iy - capRy * 0.18, rx * 0.78, capRy * 0.74, pal.lt, partId, mat);
    s.disc(cx - rx * 0.28, iy - capRy * 0.28, Math.max(1.5, rx * 0.44), Math.max(1.2, capRy * 0.42), pal.hi, partId, mat);
  }
}

// 2.5D 立体齿圈铜轮（左上齿峰高光，右下齿谷沉暗，支持多帧相位旋转）
function drawGear25D(s, cx, cy, r, phase, pal = PALETTES.bronze, partId = 5) {
  const m = MAT.METAL | MAT.STAMP_LOCK;
  const teeth = 8;
  for (let i = 0; i < teeth; i++) {
    const ang = (i * Math.PI * 2) / teeth + phase;
    const tx = Math.round(cx + Math.cos(ang) * (r + 1.1));
    const ty = Math.round(cy + Math.sin(ang) * (r + 1.1));
    const isTL = (tx - cx) * -0.6 + (ty - cy) * -0.7 >= 0;
    s.rect(tx - 1, ty - 1, 2, 2, isTL ? pal.hi : pal.dk, partId, m);
  }
  s.disc(cx + 0.4, cy + 0.5, r, r, pal.dk, partId, MAT.METAL);
  s.disc(cx, cy, r - 0.5, r - 0.5, pal.b, partId, MAT.METAL);
  s.disc(cx - r * 0.22, cy - r * 0.22, Math.max(1.6, r * 0.62), Math.max(1.6, r * 0.62), pal.lt, partId, MAT.METAL);
  s.disc(cx - r * 0.32, cy - r * 0.32, Math.max(1.1, r * 0.32), Math.max(1.1, r * 0.32), pal.hi, partId, MAT.METAL);
  s.disc(cx, cy, Math.max(1.5, r * 0.46), Math.max(1.5, r * 0.46), PALETTES.ink.dk, partId, m);
  // 十字辐条随帧旋转
  for (let k = 0; k < 2; k++) {
    const a = phase + k * (Math.PI * 0.5);
    const dx = Math.cos(a) * (r - 1.2);
    const dy = Math.sin(a) * (r - 1.2);
    s.line(cx - dx, cy - dy, cx + dx, cy + dy, pal.lt, partId, m, 1);
  }
  s.rect(Math.round(cx) - 1, Math.round(cy) - 1, 2, 2, pal.hi, partId, m);
}

// 2.5D 石砌拱券门洞（带半圆楔石门楣、深邃门膛与内侧暗壁厚度，严格限制在 y <= botY 绝不下凸越界）
function drawStoneArch(s, cx, botY, archW, archH, stonePal = PALETTES.stone, partId = 3) {
  const halfW = archW >> 1;
  const x0 = cx - halfW;
  const y0 = botY - archH + 1;
  const r = halfW;
  const springY = Math.min(botY - 2, y0 + r);

  // 下半垂直门洞外框
  s.rect(x0 - 3, springY, archW + 6, botY - springY + 1, stonePal.md, partId, MAT.SOLID);
  s.rect(x0 - 3, springY, 3, botY - springY + 1, stonePal.lt, partId, MAT.SOLID);

  // 上半圆拱券楔石（仅绘制 dy <= 0 的上半圆，杜绝向下越过 botY）
  const rOut = r + 3;
  for (let dy = -rOut; dy <= 0; dy++) {
    const py = springY + dy;
    for (let dx = -rOut; dx <= rOut; dx++) {
      const d2 = (dx * dx) / (rOut * rOut + 0.1) + (dy * dy) / ((r + 2) * (r + 2) + 0.1);
      if (d2 <= 1) {
        const isTL = dx <= 1 && dy <= -1;
        s.px(cx + dx, py, isTL ? stonePal.lt : stonePal.md, partId, MAT.SOLID);
      }
    }
  }
  s.rect(cx - 2, springY - r - 3, 5, 4, stonePal.hi, partId, MAT.SOLID);

  // 门洞深渊内膛 + 左侧受光内壁厚度（凸显墙体非纸片！）
  s.rect(x0, springY, archW, botY - springY + 1, PALETTES.ink.dk, partId, MAT.SOLID);
  for (let dy = -(r - 1); dy <= 0; dy++) {
    const py = springY + dy;
    for (let dx = -r; dx <= r; dx++) {
      if ((dx * dx) / (r * r + 0.1) + (dy * dy) / ((r - 1) * (r - 1) + 0.1) <= 1) {
        s.px(cx + dx, py, dx < -r + 3 ? stonePal.dk : PALETTES.ink.dk, partId, MAT.SOLID);
      }
    }
  }
  s.rect(x0, springY, 3, botY - springY + 1, stonePal.dk, partId, MAT.SOLID);
}

export function registerHdBuildingsIndustry(bank) {
  if (!bank || !bank.buildings || typeof document === 'undefined') return;

  const ST = PALETTES.stone;
  const IK = PALETTES.ink;
  const BZ = PALETTES.bronze;
  const GD = PALETTES.gold;
  const JD = PALETTES.jade;
  const CR = PALETTES.crystal;
  const EM = PALETTES.ember;
  const WD = PALETTES.timber;
  const TC = PALETTES.terracotta;
  const LQ = PALETTES.lacquer;

  // =========================================================================
  // PART A-1: 重工 2.5D 动态自动化与工业机械
  // =========================================================================

  // 1) 重型 2.5D 护栏履带传送带：belt + belt_0_0..3 (N), belt_1_0..3 (E), belt_2_0..3 (S), belt_3_0..3 (W)
  // 尺寸 64x64 (draw 32x32)，绘制域严格收在 [3..60]x[3..60] -> Sel-Out 后 [2..61]x[2..61] (botPad=2)
  for (let dir = 0; dir < 4; dir++) {
    const horiz = dir === 1 || dir === 3;
    const sign = (dir === 1 || dir === 2) ? 1 : -1;
    for (let f = 0; f < 4; f++) {
      bank.buildings[`belt_${dir}_${f}`] = mkBuilding(64, 64, (s) => {
        if (horiz) {
          // 底部铸铁横梁支脚（锚定 y=55..60，营造悬架厚度而非贴地纸片）
          for (const lx of [8, 28, 48]) {
            s.rect(lx, 54, 8, 7, IK.dk, 1, MAT.METAL);
            s.rect(lx, 54, 3, 6, SLATE.md, 1, MAT.METAL);
            s.rect(lx + 1, 58, 2, 2, BZ.b, 1, MAT.METAL | MAT.STAMP_LOCK);
          }
          // 后排（上方）受光高护栏：顶面雪亮 + 正立面青铜铆钉 + 青玉导轨线
          s.box25D(3, 4, 58, 6, 4, IRON, 2, MAT.METAL);
          s.rect(4, 5, 54, 2, IRON.hi, 2, MAT.METAL);
          s.rect(4, 13, 56, 2, JD.lt, 2, MAT.CRYSTAL);
          for (let rx = 8; rx <= 52; rx += 14) {
            s.rect(rx, 9, 3, 2, BZ.hi, 2, MAT.METAL | MAT.STAMP_LOCK);
          }

          // 深凹辊筒履带槽（左上微亮石板灰过渡至右下深墨槽底）
          s.rect(3, 15, 58, 30, IK.dk, 3, MAT.SOLID);
          s.rect(4, 16, 56, 14, SLATE.md, 3, MAT.SOLID);
          s.rect(4, 30, 56, 14, SLATE.dk, 3, MAT.SOLID);

          // 4 帧推进黄铜/精钢人字形防滑辊筒（严格裁剪在 x ∈ [5..58]）
          const phase = ((f * 4 * sign) % 16 + 16) % 16;
          for (let base = phase - 16; base < 64; base += 16) {
            for (let dy = -11; dy <= 11; dy++) {
              const chev = Math.floor((11 - Math.abs(dy)) * 0.42) * sign;
              const rx = base + chev;
              const py = 30 + dy;
              if (rx >= 5 && rx <= 57) {
                const isUpper = dy <= 0;
                s.px(rx, py, isUpper ? IRON.lt : IRON.md, 4, MAT.METAL);
                if (rx + 1 <= 57) s.px(rx + 1, py, isUpper ? IRON.hi : SLATE.dk, 4, MAT.METAL);
              }
              // 中央黄铜推进导向脊
              if (Math.abs(dy) <= 5) {
                const bx = rx + sign * 3;
                if (bx >= 5 && bx <= 57) {
                  s.px(bx, py, dy <= 0 ? BZ.hi : BZ.b, 4, MAT.METAL);
                  if (bx + 1 <= 57) s.px(bx + 1, py, dy <= 0 ? GD.lt : BZ.md, 4, MAT.METAL);
                }
              }
            }
          }

          // 前排（下方）厚重侧裙板护栏：2.5D 立面厚度（顶沿微亮、下立面深沉压暗）
          s.rect(3, 45, 58, 2, JD.md, 5, MAT.CRYSTAL);
          s.rect(3, 47, 58, 3, IRON.lt, 5, MAT.METAL);
          s.rect(3, 47, 36, 1, IRON.hi, 5, MAT.METAL);
          s.rect(3, 50, 58, 6, SLATE.md, 5, MAT.METAL);
          s.rect(24, 51, 37, 5, SLATE.dk, 5, MAT.METAL);
          s.rect(3, 55, 58, 2, IK.dk, 5, MAT.METAL);
          for (let rx = 8; rx <= 52; rx += 14) {
            s.rect(rx, 51, 3, 2, BZ.b, 5, MAT.METAL | MAT.STAMP_LOCK);
            s.px(rx, 51, BZ.lt, 5, MAT.METAL | MAT.STAMP_LOCK);
          }
        } else {
          // 纵向传送带：底部端辊悬架支脚（锚定 y=55..60，与横向传送带保持一致的 2.5D 离地厚重感）
          s.rect(5, 54, 11, 7, SLATE.md, 1, MAT.METAL);
          s.rect(6, 58, 3, 2, BZ.lt, 1, MAT.METAL | MAT.STAMP_LOCK);
          s.rect(48, 54, 11, 7, IK.dk, 1, MAT.METAL);
          s.rect(54, 58, 3, 2, BZ.md, 1, MAT.METAL | MAT.STAMP_LOCK);
          // 前沿端轴横梁
          s.rect(16, 54, 32, 4, SLATE.dk, 1, MAT.METAL);
          s.rect(16, 54, 16, 1, IRON.b, 1, MAT.METAL);

          // 左侧受光高护栏（x=4..15，宽厚 2.5D 钢梁，上半高光下半渐暗）
          s.box25D(4, 3, 11, 48, 4, IRON, 2, MAT.METAL);
          s.rect(5, 4, 4, 34, IRON.hi, 2, MAT.METAL);
          s.rect(15, 4, 2, 51, JD.lt, 2, MAT.CRYSTAL);
          for (let ry = 9; ry <= 49; ry += 14) {
            s.rect(7, ry, 3, 2, BZ.hi, 2, MAT.METAL | MAT.STAMP_LOCK);
          }

          // 中央深凹纵向履带槽（左亮右暗、上亮下暗）
          s.rect(17, 4, 30, 50, IK.dk, 3, MAT.SOLID);
          s.rect(18, 5, 14, 28, SLATE.md, 3, MAT.SOLID);
          s.rect(18, 33, 14, 20, SLATE.dk, 3, MAT.SOLID);
          s.rect(32, 5, 14, 48, IK.b, 3, MAT.SOLID);

          // 4 帧纵向推进人字形黄铜/精钢辊筒（严格裁剪在 y ∈ [5..52]）
          const phase = ((f * 4 * sign) % 16 + 16) % 16;
          for (let base = phase - 16; base < 60; base += 16) {
            for (let dx = -11; dx <= 11; dx++) {
              const chev = Math.floor((11 - Math.abs(dx)) * 0.42) * sign;
              const ry = base + chev;
              const px = 32 + dx;
              if (ry >= 5 && ry <= 52) {
                const isLeft = dx <= 0;
                s.px(px, ry, isLeft ? IRON.lt : IRON.md, 4, MAT.METAL);
                if (ry + 1 <= 52) s.px(px, ry + 1, isLeft ? IRON.hi : SLATE.dk, 4, MAT.METAL);
              }
              if (Math.abs(dx) <= 5) {
                const by = ry + sign * 3;
                if (by >= 5 && by <= 52) {
                  s.px(px, by, dx <= 0 ? BZ.hi : BZ.b, 4, MAT.METAL);
                  if (by + 1 <= 52) s.px(px, by + 1, dx <= 0 ? GD.lt : BZ.md, 4, MAT.METAL);
                }
              }
            }
          }

          // 右侧背光厚重护栏与侧裙立面（x=47..59，压暗背光面强化左上天光方向性）
          s.rect(47, 4, 2, 51, JD.md, 5, MAT.CRYSTAL);
          s.box25D(49, 4, 11, 48, 3, SLATE, 5, MAT.METAL);
          s.rect(54, 8, 6, 47, IK.dk, 5, MAT.METAL);
          for (let ry = 9; ry <= 49; ry += 14) {
            s.rect(51, ry, 3, 2, BZ.md, 5, MAT.METAL | MAT.STAMP_LOCK);
            s.px(51, ry, BZ.lt, 5, MAT.METAL | MAT.STAMP_LOCK);
          }
        }
      });
    }
  }
  bank.buildings.belt = bank.buildings.belt_1_0;

  // 2) 重型四足龙门钻机：drill + drill_0..3 (64x76, draw 32x38)
  // 锁定顶部避雷导轨尖 (minY=3) 与底部四足石铁矿井基座 (maxY=72 => botPad=2)
  for (let f = 0; f < 4; f++) {
    const plunge = [0, 3, 6, 3][f];
    const gearPhase = (f * Math.PI) / 4;
    bank.buildings[`drill_${f}`] = mkBuilding(64, 76, (s) => {
      // Part 1: 锁定重型青石玄铁基座与中央深邃矿井护圈 (y=57..72)
      drawHeavyPlinth(s, 6, 57, 52, 11, 5, ST, BZ, 1, MAT.SOLID);
      s.disc(32, 61, 13, 4.5, IK.dk, 1, MAT.SOLID);
      s.disc(31, 60.5, 11, 3.5, SLATE.dk, 1, MAT.METAL);
      s.disc(32, 61.5, 8.5, 2.8, '#090b12', 1, MAT.SOLID);
      // 四角铸铁锚定斜支脚（完全固定在每一帧）
      s.box25D(7, 50, 8, 12, 3, IRON, 1, MAT.METAL);
      s.box25D(49, 50, 8, 12, 3, SLATE, 1, MAT.METAL);

      // Part 2: 四足斜撑重型铸铁龙门架
      for (let y = 18; y <= 52; y++) {
        const t = (y - 18) / 34;
        const lx = Math.round(16 - t * 6);
        const rx = Math.round(43 + t * 6);
        s.rect(lx, y, 5, 1, IRON.lt, 2, MAT.METAL);
        s.px(lx, y, IRON.hi, 2, MAT.METAL);
        s.px(lx + 4, y, IRON.md, 2, MAT.METAL);
        s.rect(rx, y, 5, 1, SLATE.b, 2, MAT.METAL);
        s.px(rx, y, SLATE.lt, 2, MAT.METAL);
        s.rect(rx + 3, y, 2, 1, IK.dk, 2, MAT.METAL);
      }
      // 中层青铜加固横梁
      s.box25D(12, 36, 40, 5, 2, BZ, 2, MAT.METAL, { rivets: true, rivetPal: GD });

      // Part 3: 顶部重工天轮传动机箱 + 锁定高度的避雷灵针 (y=4..20)
      s.rect(31, 4, 2, 4, BZ.hi, 3, MAT.METAL | MAT.STAMP_LOCK);
      s.box25D(13, 8, 38, 10, 4, IRON, 3, MAT.METAL, { rivets: true });
      s.rect(20, 14, 24, 5, IK.dk, 3, MAT.SOLID);
      s.rect(22, 15, 10, 3, JD.lt, 3, MAT.CRYSTAL);
      s.rect(22, 15, 5, 1, JD.hi, 3, MAT.CRYSTAL);

      // Part 4: 左右双联啮合青铜驱动齿轮
      drawGear25D(s, 17, 24, 5.5, gearPhase, BZ, 4);
      drawGear25D(s, 47, 24, 5.5, -gearPhase + 0.35, COPPER, 4);

      // Part 5: 往复青铜液压缸与旋转螺旋钨钢钻头（掘进矿坑）
      s.box25D(26, 20, 12, 12 + plunge, 2, BZ, 5, MAT.METAL);
      s.rect(29, 22, 3, 10 + plunge, JD.hi, 5, MAT.CRYSTAL);
      const bitStart = 34 + plunge;
      for (let by = bitStart; by <= 61; by++) {
        const depthT = (62 - by) / Math.max(1, 62 - bitStart);
        const halfW = Math.max(2, Math.round(1.5 + depthT * 5.2));
        const twist = ((by + f * 2) % 6) < 3;
        for (let dx = -halfW; dx <= halfW; dx++) {
          const xn = (dx + halfW) / Math.max(1, halfW * 2);
          let col;
          if (twist) {
            col = xn < 0.35 ? ST.hi : (xn < 0.68 ? IRON.lt : IRON.md);
          } else {
            col = xn < 0.35 ? BZ.lt : (xn < 0.68 ? SLATE.b : IK.dk);
          }
          s.px(32 + dx, by, col, 5, MAT.METAL);
        }
      }
    });
  }
  bank.buildings.drill = bank.buildings.drill_0;

  // 3) 宋韵石铁阶梯烟囱鼓风高炉：furnace + furnace_0, furnace_1 (64x76, draw 32x38)
  for (let f = 0; f < 2; f++) {
    bank.buildings[`furnace_${f}`] = mkBuilding(64, 76, (s) => {
      // Part 1: 锁定厚重青石耐火炉基 (y=58..72 => botPad=2)
      drawHeavyPlinth(s, 6, 58, 52, 10, 5, ST, BZ, 1, MAT.SOLID);

      // Part 2: 右后方阶梯式排烟高烟囱（锁定高度 y=4..34）
      s.box25D(39, 10, 14, 26, 3, SLATE, 2, MAT.SOLID);
      s.box25D(38, 4, 16, 5, 3, IRON, 2, MAT.METAL);
      s.rect(41, 5, 10, 2, f === 1 ? EM.b : IK.dk, 2, MAT.SOLID);

      // Part 3: 左侧木革青铜鼓风风箱（立体斜撑与铜管进风口）
      s.box25D(4, 42, 12, 15, 4, DARK_WOOD, 3, MAT.SOLID);
      s.rect(5, 49, 10, 3, BZ.b, 3, MAT.METAL);
      s.rect(5, 49, 5, 1, BZ.hi, 3, MAT.METAL);
      s.rect(14, 51, 5, 4, COPPER.b, 3, MAT.METAL);
      s.rect(14, 51, 4, 1, COPPER.hi, 3, MAT.METAL);

      // Part 4: 厚重阶梯收分石砖与青铜箍高炉主体
      drawCylinder25D(s, 14, 26, 36, 34, 5, TC, 4, MAT.SOLID);
      drawCylinder25D(s, 18, 16, 28, 12, 4, ST, 4, MAT.SOLID);
      // 双道铆钉玄铁束炉箍带
      for (const hy of [27, 42]) {
        s.rect(13, hy, 38, 4, IRON.md, 5, MAT.METAL);
        s.rect(13, hy, 20, 2, IRON.hi, 5, MAT.METAL);
        s.rect(33, hy + 2, 18, 2, IK.dk, 5, MAT.METAL);
        for (let rx = 16; rx <= 46; rx += 10) {
          s.rect(rx, hy + 1, 2, 2, BZ.hi, 5, MAT.METAL | MAT.STAMP_LOCK);
        }
      }

      // Part 6: 正面拱券铸铁炉栅门与两帧呼吸熔金炉膛（独立 part 避免破坏炉体顶左梯度）
      drawStoneArch(s, 32, 59, 18, 16, IRON, 6);
      if (f === 1) {
        s.disc(32, 54, 7.2, 6.0, EM.md, 7, MAT.SOLID);
        s.disc(31.2, 53.2, 5.4, 4.6, EM.b, 7, MAT.SOLID);
        s.disc(30.5, 52.4, 3.6, 3.0, EM.lt, 7, MAT.SPARKLE);
        s.rect(29, 51, 3, 2, EM.hi, 7, MAT.SPARKLE);
      } else {
        s.disc(32, 55, 6.5, 4.8, LQ.dk, 7, MAT.SOLID);
        s.disc(31.2, 54.4, 4.5, 3.4, EM.md, 7, MAT.SOLID);
        s.rect(29, 53, 3, 2, EM.b, 7, MAT.SPARKLE);
      }
      // 铸铁护火栅栏
      for (const gx of [27, 31, 35]) {
        s.rect(gx, 47, 2, 12, IK.dk, 6, MAT.METAL | MAT.STAMP_LOCK);
        s.px(gx, 47, IRON.lt, 6, MAT.METAL | MAT.STAMP_LOCK);
      }
    });
  }
  bank.buildings.furnace = bank.buildings.furnace_0;

  // 4) 墨家天工精密龙门装配冲压台：assembler + assembler_0..3 (64x76, draw 32x38)
  for (let f = 0; f < 4; f++) {
    const armShift = [0, 3, 5, 2][f];
    const pressDrop = [0, 2, 4, 1][f];
    bank.buildings[`assembler_${f}`] = mkBuilding(64, 76, (s) => {
      // Part 1: 锁定重型铸铁基座与双传动铜轮舱 (y=56..72 => botPad=2)
      drawHeavyPlinth(s, 5, 56, 54, 12, 5, SLATE, BZ, 1, MAT.METAL);
      drawGear25D(s, 17, 65, 4.2, (f * Math.PI) / 4, BZ, 1);
      drawGear25D(s, 47, 65, 4.2, -(f * Math.PI) / 4, BZ, 1);

      // Part 2: 2.5D 精密锻压工作台与待装配金铜构件
      s.box25D(7, 41, 50, 12, 6, IRON, 2, MAT.METAL, { rivets: true });
      s.rect(18, 43, 28, 3, IK.dk, 2, MAT.SOLID);
      s.box25D(25, 39, 14, 4, 3, BZ, 3, MAT.METAL);

      // Part 3: 左右立柱与顶梁天工龙门架（锁定高度 y=5..43）
      s.box25D(8, 12, 8, 30, 3, IRON, 3, MAT.METAL);
      s.box25D(48, 12, 8, 30, 3, SLATE, 3, MAT.METAL);
      s.box25D(6, 5, 52, 7, 4, IRON, 4, MAT.METAL, { rivets: true, rivetPal: BZ });
      // 背板青玉阵图屏
      s.rect(18, 17, 28, 15, IK.dk, 3, MAT.SOLID);
      s.rect(20, 19, 24, 11, JD.dk, 3, MAT.CRYSTAL);
      s.rect(21, 20, 14, 2, JD.hi, 3, MAT.CRYSTAL);
      s.rect(21, 24, 18, 1, JD.lt, 3, MAT.CRYSTAL);

      // Part 5: 中央升降青玉聚能棱镜压头 + 左右双关节青铜机械臂
      s.box25D(28, 13, 8, 6 + pressDrop, 2, BZ, 5, MAT.METAL);
      s.rect(29, 20 + pressDrop, 6, 5, CR.b, 5, MAT.CRYSTAL);
      s.rect(29, 20 + pressDrop, 3, 3, CR.hi, 5, MAT.CRYSTAL);

      // 左关节臂（受光亮青铜）
      s.rect(14, 15, 4, 11, BZ.lt, 5, MAT.METAL);
      s.px(14, 15, BZ.hi, 5, MAT.METAL);
      s.rect(15, 25, 6 + armShift, 4, GD.lt, 5, MAT.METAL);
      s.rect(19 + armShift, 28, 3, 9, IRON.hi, 5, MAT.METAL);

      // 右关节臂（过渡青铜）
      s.rect(46, 15, 4, 11, BZ.b, 5, MAT.METAL);
      s.rect(43 - armShift, 25, 6 + armShift, 4, BZ.lt, 5, MAT.METAL);
      s.rect(42 - armShift, 28, 3, 9, IRON.lt, 5, MAT.METAL);

      if (f === 1 || f === 2) {
        s.rect(31, 37, 2, 2, '#ffffff', 6, MAT.SPARKLE);
        s.px(29, 36, CR.hi, 6, MAT.SPARKLE);
      }
    });
  }
  bank.buildings.assembler = bank.buildings.assembler_0;

  // 5) 重型双滑道机械分流器：splitter + splitter_0, splitter_1 (64x72, draw 32x36)
  for (let f = 0; f < 2; f++) {
    bank.buildings[`splitter_${f}`] = mkBuilding(64, 72, (s) => {
      // Part 1: 锁定重石玄铁基座 (y=53..68 => botPad=2)
      drawHeavyPlinth(s, 5, 53, 54, 11, 5, ST, BZ, 1, MAT.SOLID);

      // Part 2: 2.5D 双通道装甲分流机箱
      s.box25D(7, 21, 50, 29, 8, IRON, 2, MAT.METAL, { rivets: true });
      // 中央隔板立柱与左右深凹出料滑道口
      s.rect(11, 38, 17, 17, IK.dk, 3, MAT.SOLID);
      s.rect(36, 38, 17, 17, IK.dk, 3, MAT.SOLID);
      s.box25D(10, 34, 19, 3, 2, BZ, 3, MAT.METAL);
      s.box25D(35, 34, 19, 3, 2, COPPER, 3, MAT.METAL);
      // 滑道内斜面辊筒微光
      s.rect(13, 47, 13, 4, SLATE.md, 3, MAT.METAL);
      s.rect(38, 47, 13, 4, SLATE.dk, 3, MAT.METAL);

      // Part 4: 顶部斜坡铆钉顶盖与旋转黄铜拨道闸门（左右切换，幅度克制使质心极稳）
      s.box25D(10, 10, 44, 8, 6, SLATE, 4, MAT.METAL);
      s.rect(12, 11, 32, 2, IRON.hi, 4, MAT.METAL);
      drawGear25D(s, 32, 16, 4.8, f * 0.4, BZ, 5);
      // 左右翻折黄铜分流拨翼 + 对应青玉状态晶窗
      if (f === 0) {
        s.box25D(16, 22, 12, 4, 2, GD, 5, MAT.METAL);
        s.rect(37, 23, 10, 3, BZ.dk, 5, MAT.METAL);
        s.rect(16, 30, 7, 3, JD.hi, 6, MAT.CRYSTAL);
        s.rect(41, 30, 7, 3, SLATE.dk, 6, MAT.SOLID);
      } else {
        s.rect(17, 23, 10, 3, BZ.md, 5, MAT.METAL);
        s.box25D(36, 22, 12, 4, 2, GD, 5, MAT.METAL);
        s.rect(16, 30, 7, 3, SLATE.md, 6, MAT.SOLID);
        s.rect(41, 30, 7, 3, JD.hi, 6, MAT.CRYSTAL);
      }
    });
  }
  bank.buildings.splitter = bank.buildings.splitter_0;

  // 6) 磁吸聚灵集物枢纽：collector (64x72, draw 32x36)
  bank.buildings.collector = mkBuilding(64, 72, (s) => {
    // Part 1: 锁定青石玄铁基座 (y=53..68 => botPad=2)
    drawHeavyPlinth(s, 6, 53, 52, 11, 5, ST, BZ, 1, MAT.SOLID);

    // Part 2: 乌木包铁重型转运仓身 + 侧面齿轮传动箱
    s.box25D(9, 25, 44, 26, 6, OAK, 2, MAT.SOLID);
    s.box25D(49, 31, 9, 18, 4, IRON, 2, MAT.METAL);
    drawGear25D(s, 54, 41, 3.6, 0.2, BZ, 3);
    // 四道玄铁包角立柱
    s.rect(9, 31, 5, 25, IRON.lt, 3, MAT.METAL);
    s.rect(9, 31, 2, 24, IRON.hi, 3, MAT.METAL);
    s.rect(48, 31, 5, 25, SLATE.md, 3, MAT.METAL);

    // Part 4: 顶部倒梯形磁吸漏斗口 + 机械抓臂旋转底座（与 Part B 实时机械臂精准衔接！）
    s.box25D(7, 11, 48, 9, 7, IRON, 4, MAT.METAL, { rivets: true, rivetPal: BZ });
    s.rect(13, 13, 36, 4, IK.dk, 4, MAT.SOLID);
    s.box25D(26, 8, 12, 4, 3, BZ, 5, MAT.METAL);

    // Part 5: 正面青玉磁吸旋涡核心
    s.disc(31, 43, 10.5, 10.5, IK.dk, 5, MAT.SOLID);
    s.disc(31, 43, 8.5, 8.5, BZ.md, 5, MAT.METAL);
    s.disc(30.6, 42.6, 6.6, 6.6, JD.md, 6, MAT.CRYSTAL);
    s.disc(30.0, 42.0, 4.4, 4.4, JD.lt, 6, MAT.CRYSTAL);
    s.disc(29.4, 41.4, 2.2, 2.2, JD.hi, 6, MAT.CRYSTAL);
    s.px(28, 40, '#ffffff', 6, MAT.SPARKLE);
  });

  // 7) 八角精钢青玉无人机停机坪：drone_hub + drone_hub_0, drone_hub_1 (64x76, draw 32x38)
  for (let f = 0; f < 2; f++) {
    bank.buildings[`drone_hub_${f}`] = mkBuilding(64, 76, (s) => {
      // Part 1: 锁定重型承重石铁基座与支撑液压柱 (y=56..72 => botPad=2)
      drawHeavyPlinth(s, 6, 56, 52, 12, 5, ST, BZ, 1, MAT.SOLID);
      s.box25D(12, 44, 10, 14, 2, IRON, 1, MAT.METAL);
      s.box25D(42, 44, 10, 14, 2, SLATE, 1, MAT.METAL);
      s.rect(25, 47, 14, 10, IK.dk, 1, MAT.SOLID);

      // Part 2: 高架 2.5D 八角精钢起降甲板（带左上亮斜边与右下厚裙边）
      for (let y = 21; y <= 46; y++) {
        let cut = 0;
        if (y < 27) cut = 27 - y;
        else if (y > 40) cut = y - 40;
        const x0 = 5 + cut;
        const x1 = 58 - cut;
        const span = Math.max(1, x1 - x0);
        for (let x = x0; x <= x1; x++) {
          const xn = (x - x0) / span;
          const yn = (y - 21) / 25;
          let col;
          if (y >= 43) {
            col = xn < 0.38 ? IRON.b : (xn < 0.72 ? SLATE.md : IK.dk);
          } else if (y <= 23 || x <= x0 + 2) {
            col = IRON.hi;
          } else {
            const sh = xn * 0.58 + yn * 0.42;
            col = sh < 0.34 ? IRON.lt : (sh < 0.68 ? SLATE.b : SLATE.md);
          }
          s.px(x, y, col, 2, MAT.METAL);
        }
      }
      // 起降坪青玉导引环与十字标线
      s.disc(34, 32, 13, 7.5, IK.dk, 3, MAT.SOLID);
      s.disc(34, 32, 11, 6.2, JD.dk, 3, MAT.CRYSTAL);
      s.disc(34, 32, 8.8, 4.8, SLATE.b, 3, MAT.METAL);
      s.rect(28, 31, 12, 2, GD.lt, 3, MAT.METAL);

      // Part 4: 左后方高耸黄铜雷达塔架与双帧转向抛物面碟形天线（锁定顶高 y=5）
      s.rect(14, 5, 2, 3, BZ.hi, 4, MAT.METAL | MAT.STAMP_LOCK);
      s.box25D(11, 12, 8, 13, 2, IRON, 4, MAT.METAL);
      if (f === 0) {
        s.disc(15, 10, 6.2, 4.2, BZ.b, 4, MAT.METAL);
        s.disc(13.8, 9.2, 4.4, 2.8, GD.hi, 4, MAT.METAL);
        s.rect(17, 8, 3, 2, JD.hi, 4, MAT.CRYSTAL);
      } else {
        s.disc(15, 10, 5.2, 4.2, BZ.md, 4, MAT.METAL);
        s.disc(16.2, 9.4, 3.8, 2.8, GD.lt, 4, MAT.METAL);
        s.rect(12, 8, 3, 2, JD.hi, 4, MAT.CRYSTAL);
      }

      // Part 5: 停泊在甲板中央的四旋翼货运灵机
      s.box25D(30, 27, 8, 5, 3, BZ, 5, MAT.METAL);
      s.rect(32, 28, 4, 2, JD.hi, 5, MAT.CRYSTAL);
      for (const [rx, ry, bright] of [[25, 26, true], [41, 26, false], [25, 34, true], [41, 34, false]]) {
        s.disc(rx + 1, ry + 1, 3.2, 1.8, bright ? IRON.hi : SLATE.md, 5, MAT.METAL);
        s.px(rx + 1, ry + 1, BZ.hi, 5, MAT.METAL | MAT.STAMP_LOCK);
      }
    });
  }
  bank.buildings.drone_hub = bank.buildings.drone_hub_0;

  // 8) 地脉共鸣等离子熔炉：resonance_furnace + resonance_furnace_0..3 + resonance_furnace_overclock_0..3 (64x80, draw 32x40)
  // 自发光预算严格执行：仅 resonance_furnace_0 与 resonance_furnace_overclock_0 启用 MAT.EMISSIVE（共 2 帧）！
  const drawResonanceFurnace = (s, f, isOverclock, allowEmissive) => {
    const corePal = isOverclock ? EM : JD;
    const ribPal = isOverclock ? GD : BZ;
    const pulse = [0, 1, 2, 1][f];
    const coreMat = allowEmissive ? (MAT.CRYSTAL | MAT.EMISSIVE) : MAT.CRYSTAL;

    // Part 1: 锁定黑曜石青铜八角重底座 (y=60..76 => botPad=2)
    drawHeavyPlinth(s, 5, 60, 54, 12, 5, OBSIDIAN, ribPal, 1, MAT.SOLID);
    // 左右地脉导流弯管
    s.box25D(4, 46, 8, 15, 3, ribPal, 1, MAT.METAL);
    s.box25D(52, 46, 8, 15, 3, COPPER, 1, MAT.METAL);

    // Part 2: 黑曜石高压约束炉腔 + 顶部冠冕排压口（锁定高度 y=5..60）
    drawCylinder25D(s, 13, 18, 38, 43, 6, OBSIDIAN, 2, MAT.SOLID);
    s.box25D(20, 7, 24, 9, 4, IRON, 2, MAT.METAL);
    s.rect(25, 5, 14, 3, ribPal.lt, 2, MAT.METAL);
    s.rect(26, 5, 7, 1, ribPal.hi, 2, MAT.METAL);

    // Part 3: 四根弧形青铜约束肋骨（左上肋骨高光，右下肋骨压暗）
    for (const [rx, palRib, isLeft] of [[14, ribPal, true], [22, ribPal, true], [39, COPPER, false], [46, COPPER, false]]) {
      s.rect(rx, 20, 4, 38, isLeft ? palRib.lt : palRib.md, 3, MAT.METAL);
      s.rect(rx, 20, 2, 24, isLeft ? palRib.hi : palRib.b, 3, MAT.METAL);
      s.rect(rx + 2, 38, 2, 20, palRib.dk, 3, MAT.METAL);
    }
    s.rect(12, 24, 40, 3, ribPal.b, 3, MAT.METAL);
    s.rect(12, 24, 22, 1, ribPal.hi, 3, MAT.METAL);
    s.rect(12, 51, 40, 3, ribPal.md, 3, MAT.METAL);

    // Part 4: 中央拘束观察窗与脉动地脉等离子核
    s.disc(32, 38, 10.5, 12.5, IK.dk, 4, MAT.SOLID);
    s.disc(32, 38, 8.2 + pulse * 0.4, 10.0 + pulse * 0.4, corePal.dk, 5, MAT.CRYSTAL);
    s.disc(31.5, 37.5, 6.4 + pulse * 0.4, 8.0 + pulse * 0.4, corePal.b, 5, coreMat);
    s.disc(30.8, 36.6, 4.4 + pulse * 0.3, 5.5 + pulse * 0.3, corePal.lt, 5, coreMat);
    s.disc(30.2, 35.8, 2.4, 3.0, corePal.hi, 5, coreMat);
    s.rect(29, 34, 2, 2, '#ffffff', 5, MAT.SPARKLE);
  };

  for (let f = 0; f < 4; f++) {
    bank.buildings[`resonance_furnace_${f}`] = mkBuilding(
      64, 80,
      (s) => drawResonanceFurnace(s, f, false, f === 0),
      f === 0 ? { emissiveHue: 'cool' } : { emissive: false }
    );
    bank.buildings[`resonance_furnace_overclock_${f}`] = mkBuilding(
      64, 80,
      (s) => drawResonanceFurnace(s, f, true, f === 0),
      f === 0 ? { emissiveHue: 'warm' } : { emissive: false }
    );
  }
  bank.buildings.resonance_furnace = mkBuilding(
    64, 80,
    (s) => drawResonanceFurnace(s, 0, false, false),
    { emissive: false }
  );

  // 9) 御风灵能风车发电机：wind_gen + wind_gen_0..3 (64x88, draw 32x44)
  // 4 翼符文风叶按 22.5° (π/8) 步进，第 4 帧无缝衔接 90° 对称位；顶部避雷针锁定 minY=3 保证底座 baseDrift=0.00px！
  for (let f = 0; f < 4; f++) {
    const baseAngle = (f * Math.PI) / 8;
    bank.buildings[`wind_gen_${f}`] = mkBuilding(64, 88, (s) => {
      // Part 1: 锁定青石青铜发电线圈基座 (y=68..84 => botPad=2)
      drawHeavyPlinth(s, 8, 68, 48, 12, 5, ST, BZ, 1, MAT.SOLID);
      s.box25D(16, 58, 32, 10, 4, IRON, 1, MAT.METAL, { rivets: true, rivetPal: BZ });
      // 铜线发电机定子包
      drawCylinder25D(s, 22, 60, 20, 9, 2, COPPER, 1, MAT.METAL);

      // Part 2: 高耸收分木铜桁架塔身（自顶部避雷塔尖 y=4 连贯延伸至底座 y=59，无任何悬空断节，同时锁定 minY=3）
      s.rect(31, 4, 2, 6, GD.hi, 2, MAT.METAL | MAT.STAMP_LOCK);
      s.box25D(28, 9, 8, 17, 2, IRON, 2, MAT.METAL);
      for (let y = 26; y <= 59; y++) {
        const t = (y - 26) / 33;
        const hw = Math.round(4 + t * 5.5);
        s.rect(32 - hw, y, 4, 1, WD.lt, 2, MAT.SOLID);
        s.px(32 - hw, y, WD.hi, 2, MAT.SOLID);
        s.rect(32 + hw - 3, y, 4, 1, WD.md, 2, MAT.SOLID);
        s.px(32 + hw, y, WD.dk, 2, MAT.SOLID);
        if (y % 8 === 0) {
          s.rect(32 - hw, y, hw * 2 + 1, 2, BZ.b, 2, MAT.METAL);
          s.rect(32 - hw, y, hw, 1, BZ.hi, 2, MAT.METAL);
        }
      }

      // Part 3: 4 帧平滑旋转的四翼木骨符文帆叶（逆向坐标投影光栅化：任意旋转角零摩尔纹孔洞、零孤立像素！）
      const cx = 32;
      const cy = 28;
      for (let k = 0; k < 4; k++) {
        const ang = baseAngle + (k * Math.PI) / 2;
        const ux = Math.cos(ang);
        const uy = Math.sin(ang);
        const px = -uy;
        const py = ux;
        const isLit = (ux * -0.6 + uy * -0.7) >= -0.05;
        const sailPal = isLit ? PLASTER : ST;
        const sparCol = isLit ? WD.lt : WD.md;
        const sparHi = isLit ? WD.hi : WD.b;

        for (let sy = 4; sy <= 53; sy++) {
          const dy = sy - cy;
          for (let sx = 4; sx <= 60; sx++) {
            const dx = sx - cx;
            const u = dx * ux + dy * uy;
            if (u < 4.2 || u > 22.0) continue;
            const v = dx * px + dy * py;
            const maxW = u > 19.2 ? 3.4 : 4.6;
            if (v >= -1.5 && v <= 0.9) {
              // 宽实木主翼梁（与帆面同属风轮部件 part 3，对后方塔架 part 2 投射清晰 Part-AO，消除斜角阶梯暗噪点）
              s.px(sx, sy, v < -0.25 ? sparHi : sparCol, 3, MAT.SOLID);
            } else if (v > 0.9 && v <= maxW) {
              // 紧绷帆布与青玉御风符纹带（STAMP_LOCK 保护精细横纹）
              const isRune = u >= 12.0 && u <= 15.0 && v >= 1.6 && v <= maxW - 0.5;
              if (isRune) {
                s.px(sx, sy, isLit ? JD.lt : JD.b, 3, MAT.CRYSTAL | MAT.STAMP_LOCK);
              } else {
                const col = v < 2.6 ? sailPal.hi : (isLit ? sailPal.lt : sailPal.b);
                s.px(sx, sy, col, 3, MAT.SOLID);
              }
            }
          }
        }
      }

      // Part 5: 轮毂青铜整流罩与青玉轴心
      s.disc(cx + 0.5, cy + 0.5, 5.2, 5.2, BZ.dk, 5, MAT.METAL);
      s.disc(cx, cy, 4.4, 4.4, BZ.b, 5, MAT.METAL);
      s.disc(cx - 1, cy - 1, 2.8, 2.8, GD.hi, 5, MAT.METAL);
      s.rect(cx - 1, cy - 1, 2, 2, JD.hi, 5, MAT.CRYSTAL);
    });
  }
  bank.buildings.wind_gen = bank.buildings.wind_gen_0;

  // 10) 高阶聚灵环反应堆：spirit_reactor + spirit_reactor_0..3 (64x84, draw 32x42)
  // 自发光预算：仅 spirit_reactor_0 启用 MAT.EMISSIVE（第 3 帧自发光）！
  const drawSpiritReactor = (s, f, allowEmissive) => {
    const phase = (f * Math.PI) / 8;
    const coreMat = allowEmissive ? (MAT.CRYSTAL | MAT.EMISSIVE) : MAT.CRYSTAL;

    // Part 1: 锁定重型八角玄铁青石屏蔽底座 (y=63..80 => botPad=2)
    drawHeavyPlinth(s, 5, 63, 54, 13, 5, IRON, BZ, 1, MAT.METAL);
    s.box25D(12, 55, 40, 8, 4, SLATE, 1, MAT.METAL, { rivets: true, rivetPal: GD });

    // Part 2: 一体贯通的门式青铜磁约束龙门轭架 + 顶部镇灵冠（左右立柱与顶梁严密咬合，锁定顶高 y=4）
    s.rect(30, 4, 4, 3, GD.hi, 2, MAT.METAL | MAT.STAMP_LOCK);
    s.box25D(11, 11, 42, 6, 3, IRON, 2, MAT.METAL, { rivets: true, rivetPal: BZ });
    s.box25D(22, 6, 20, 6, 3, BZ, 2, MAT.METAL);
    for (const [px0, palYoke, isLeft] of [[9, BZ, true], [47, COPPER, false]]) {
      s.box25D(px0, 16, 8, 39, 3, palYoke, 2, MAT.METAL);
      if (isLeft) s.rect(px0 + 1, 19, 3, 32, GD.hi, 2, MAT.METAL);
    }
    // 反应腔深色背衬
    s.disc(32, 36, 15, 15, IK.dk, 2, MAT.SOLID);

    // Part 3: 4 帧旋转聚灵青玉托卡马克能量环（椭圆环 + 4 颗公转聚灵节点）
    for (let deg = 0; deg < 360; deg += 5) {
      const rad = (deg * Math.PI) / 180;
      const rx = 32 + Math.cos(rad) * 14.5;
      const ry = 36 + Math.sin(rad) * 9.5;
      const isTL = (Math.cos(rad) * -0.6 + Math.sin(rad) * -0.7) >= 0;
      s.rect(Math.round(rx) - 1, Math.round(ry) - 1, 3, 2, isTL ? JD.lt : JD.md, 3, MAT.CRYSTAL);
    }
    for (let k = 0; k < 4; k++) {
      const ang = phase * 2 + (k * Math.PI) / 2;
      const nx = Math.round(32 + Math.cos(ang) * 14.5);
      const ny = Math.round(36 + Math.sin(ang) * 9.5);
      s.disc(nx, ny, 2.4, 2.4, GD.hi, 4, MAT.METAL);
      s.px(nx, ny, '#ffffff', 4, MAT.SPARKLE);
    }

    // Part 5: 悬浮聚变真元灵核
    s.disc(32, 36, 7.2, 7.2, CR.md, 5, MAT.CRYSTAL);
    s.disc(31.4, 35.4, 5.4, 5.4, JD.lt, 5, coreMat);
    s.disc(30.6, 34.6, 3.2, 3.2, CR.hi, 5, coreMat);
    s.rect(29, 33, 2, 2, '#ffffff', 5, MAT.SPARKLE);
  };

  for (let f = 0; f < 4; f++) {
    bank.buildings[`spirit_reactor_${f}`] = mkBuilding(
      64, 84,
      (s) => drawSpiritReactor(s, f, f === 0),
      f === 0 ? { emissiveHue: 'cool' } : { emissive: false }
    );
  }
  bank.buildings.spirit_reactor = mkBuilding(64, 84, (s) => drawSpiritReactor(s, 0, false), { emissive: false });

  // 11) 上古鎏金青铜宝匣：tomb_chest & tomb_chest_open (64x64, draw 32x32, 修复悬空 -> botPad=2, 强左上受光)
  bank.buildings.tomb_chest = mkBuilding(64, 64, (s) => {
    // Part 1: 稳重落地的青石垫座与四角鎏金兽足（y=50..60 => Sel-Out 61 => botPad=2！）
    drawHeavyPlinth(s, 7, 50, 50, 7, 4, ST, GD, 1, MAT.SOLID);

    // Part 2: 朱漆鎏金厚重箱体
    s.box25D(9, 28, 46, 21, 5, LQ, 2, MAT.SOLID);
    // 四道鎏金青铜包箍带（左两道明亮高光，右两道沉稳压暗）
    for (const [bx, isLeft] of [[11, true], [21, true], [39, false], [49, false]]) {
      s.rect(bx, 18, 4, 35, isLeft ? GD.lt : BZ.md, 3, MAT.METAL);
      s.rect(bx, 18, 2, 22, isLeft ? GD.hi : BZ.lt, 3, MAT.METAL);
      s.rect(bx + 2, 36, 2, 17, BZ.dk, 3, MAT.METAL);
    }

    // Part 3: 2.5D 弧顶鎏金宝盖（顶左大片暖金受光面，右下背光青铜暗坡）
    s.box25D(8, 16, 48, 8, 7, BZ, 3, MAT.METAL);
    s.rect(10, 14, 44, 4, BZ.lt, 3, MAT.METAL);
    s.rect(10, 14, 28, 3, GD.hi, 3, MAT.METAL);
    s.rect(38, 15, 16, 4, BZ.md, 3, MAT.METAL);

    // Part 4: 中央青玉嵌金兽首锁牌
    s.box25D(26, 27, 12, 11, 2, GD, 4, MAT.METAL);
    s.rect(29, 31, 6, 5, JD.b, 5, MAT.CRYSTAL);
    s.rect(29, 31, 3, 3, JD.hi, 5, MAT.CRYSTAL);
    s.px(29, 31, '#ffffff', 5, MAT.SPARKLE);
  });

  bank.buildings.tomb_chest_open = mkBuilding(64, 64, (s) => {
    // Part 1: 同一接地青石垫座 (y=50..60 => botPad=2)
    drawHeavyPlinth(s, 7, 50, 50, 7, 4, ST, GD, 1, MAT.SOLID);

    // Part 2: 向后掀开的弧形箱盖（左上亮金外缘，内衬暗檀木）
    s.box25D(9, 7, 46, 14, 5, BZ, 2, MAT.METAL);
    s.rect(12, 13, 40, 10, DARK_WOOD.dk, 2, MAT.SOLID);
    s.rect(10, 8, 28, 3, GD.hi, 2, MAT.METAL);

    // Part 3: 敞开箱膛与满溢金锭灵玉宝藏
    s.box25D(9, 29, 46, 21, 4, LQ, 3, MAT.SOLID);
    s.rect(12, 26, 40, 10, IK.dk, 3, MAT.SOLID);
    // 膛内金元宝与青玉简
    s.box25D(15, 27, 10, 4, 3, GD, 4, MAT.METAL);
    s.box25D(27, 26, 11, 5, 3, JD, 4, MAT.CRYSTAL);
    s.box25D(39, 28, 9, 4, 2, GD, 4, MAT.METAL);
    s.px(17, 27, '#ffffff', 4, MAT.SPARKLE);
    s.px(29, 26, '#ffffff', 4, MAT.SPARKLE);

    for (const [bx, isLeft] of [[11, true], [49, false]]) {
      s.rect(bx, 29, 4, 24, isLeft ? GD.lt : BZ.md, 4, MAT.METAL);
      if (isLeft) s.rect(bx, 29, 2, 16, GD.hi, 4, MAT.METAL);
    }
    s.box25D(27, 36, 10, 7, 2, BZ, 4, MAT.METAL);
  });

  // =========================================================================
  // PART A-2: 16 座城防要塞、机关与军械库建筑
  // =========================================================================

  // 12) 青砖阵法女墙：brick_wall (64x68, draw 32x34)
  bank.buildings.brick_wall = mkBuilding(64, 68, (s) => {
    // 底部斜坡护脚条石 (y=52..64 => botPad=2)
    drawHeavyPlinth(s, 4, 52, 56, 9, 4, ST, BZ, 1, MAT.SOLID);

    // 厚实青砖墙体 + 错缝灰浆砖层（左亮右暗）
    s.box25D(5, 20, 54, 30, 7, ST, 2, MAT.SOLID);
    for (let row = 0; row < 4; row++) {
      const ry = 31 + row * 6;
      s.rect(7, ry, 50, 1, ST.dk, 2, MAT.SOLID);
      const off = (row % 2) * 8;
      for (let bx = 13 + off; bx <= 50; bx += 16) {
        s.rect(bx, ry - 5, 1, 5, ST.md, 2, MAT.SOLID);
      }
    }

    // 顶部三座立体雉堞垛口
    for (const [mx, palM] of [[5, ST], [25, ST], [45, SLATE]]) {
      s.box25D(mx, 10, 14, 8, 5, palM, 3, MAT.SOLID);
    }

    // 正面青铜镶框护城青玉阵纹壁饰
    s.box25D(25, 34, 14, 12, 2, BZ, 4, MAT.METAL);
    s.rect(28, 38, 8, 6, JD.b, 5, MAT.CRYSTAL);
    s.rect(28, 38, 4, 3, JD.hi, 5, MAT.CRYSTAL);
  });

  // 13) 机关自动闸门：auto_door + auto_door_open (64x72, draw 32x36)
  const drawAutoDoorFrame = (s) => {
    // 门槛导轨地梁 (y=58..68 => botPad=2)
    s.box25D(4, 58, 56, 7, 4, SLATE, 1, MAT.METAL);
    s.rect(14, 60, 36, 2, IK.dk, 1, MAT.SOLID);
    // 左右重型青铜包铁门柱
    s.box25D(4, 12, 12, 46, 4, IRON, 3, MAT.METAL, { rivets: true, rivetPal: BZ });
    s.box25D(48, 12, 12, 46, 4, SLATE, 3, MAT.METAL, { rivets: true, rivetPal: BZ });
    // 顶部重型横楣过梁
    s.box25D(3, 6, 58, 8, 5, BZ, 4, MAT.METAL, { rivets: true, rivetPal: GD });
    s.rect(26, 12, 12, 3, JD.lt, 5, MAT.CRYSTAL);
    s.rect(26, 12, 6, 2, JD.hi, 5, MAT.CRYSTAL);
  };

  bank.buildings.auto_door = mkBuilding(64, 72, (s) => {
    // 闭合双扇重装符文闸门板
    s.box25D(15, 17, 17, 42, 2, IRON, 2, MAT.METAL);
    s.box25D(32, 17, 17, 42, 2, SLATE, 2, MAT.METAL);
    // 中缝咬合青铜齿锁与青玉符印
    s.rect(31, 19, 2, 40, IK.dk, 2, MAT.SOLID);
    s.box25D(26, 32, 12, 12, 2, BZ, 2, MAT.METAL);
    s.rect(29, 36, 6, 6, JD.b, 2, MAT.CRYSTAL);
    s.rect(29, 36, 3, 3, JD.hi, 2, MAT.CRYSTAL);
    drawAutoDoorFrame(s);
  });

  bank.buildings.auto_door_open = mkBuilding(64, 72, (s) => {
    // 门扇缩入两侧门柱，仅露 4px 金属门缘，中央畅通露出地面导槽
    s.rect(16, 19, 4, 39, IRON.lt, 2, MAT.METAL);
    s.rect(44, 19, 4, 39, SLATE.dk, 2, MAT.METAL);
    s.rect(20, 56, 24, 5, ST.md, 1, MAT.SOLID);
    s.rect(20, 56, 14, 2, ST.lt, 1, MAT.SOLID);
    drawAutoDoorFrame(s);
  });

  // 14) 玄铁地刺陷阱：spike_trap (64x64, draw 32x32, botPad=2)
  bank.buildings.spike_trap = mkBuilding(64, 64, (s) => {
    // 八角沉降铸铁底盘（y=10..60 => Sel-Out 61 => botPad=2）
    for (let y = 10; y <= 60; y++) {
      let cut = 0;
      if (y < 18) cut = 18 - y;
      else if (y > 52) cut = y - 52;
      const x0 = 5 + cut;
      const x1 = 58 - cut;
      const span = Math.max(1, x1 - x0);
      for (let x = x0; x <= x1; x++) {
        const xn = (x - x0) / span;
        const yn = (y - 10) / 50;
        let col;
        if (y >= 57) {
          col = xn < 0.4 ? IRON.b : IK.dk;
        } else if (y <= 13 || x <= x0 + 3) {
          col = (xn + yn) < 0.85 ? IRON.hi : IRON.lt;
        } else if (x >= x1 - 3) {
          col = SLATE.dk;
        } else {
          col = (xn * 0.55 + yn * 0.45) < 0.48 ? SLATE.b : SLATE.dk;
        }
        s.px(x, y, col, 1, MAT.METAL);
      }
    }
    // 四边青铜铆钉
    for (const [rx, ry, hi] of [[15, 13, true], [47, 13, false], [15, 54, true], [47, 54, false]]) {
      s.rect(rx, ry, 3, 2, hi ? BZ.hi : BZ.md, 2, MAT.METAL | MAT.STAMP_LOCK);
    }

    // 3x3 阵列寒光棱锥钢刺（左棱雪白高光，右棱深墨背光，底部黑洞刺孔）
    const cols = [19, 32, 45];
    const rows = [23, 36, 49];
    for (let rIdx = 0; rIdx < 3; rIdx++) {
      for (let cIdx = 0; cIdx < 3; cIdx++) {
        const sx = cols[cIdx];
        const sy = rows[rIdx];
        s.disc(sx, sy + 1, 4.2, 2.4, IK.dk, 2, MAT.SOLID);
        for (let h = 0; h < 10; h++) {
          const hw = Math.max(0, Math.floor((9 - h) * 0.36));
          const py = sy - h;
          for (let dx = -hw; dx <= hw; dx++) {
            const col = dx < 0 ? CR.hi : (dx === 0 ? IRON.hi : IRON.md);
            s.px(sx + dx, py, col, 3, MAT.METAL);
          }
        }
        s.px(sx, sy - 10, '#ffffff', 3, MAT.SPARKLE);
      }
    }
  });

  // 15) 墨家连弩箭塔：arrow_turret (64x76, draw 32x38)
  bank.buildings.arrow_turret = mkBuilding(64, 76, (s) => {
    // Part 1: 收分条石箭楼墩台 (y=42..72 => botPad=2)
    drawHeavyPlinth(s, 6, 58, 52, 10, 5, ST, BZ, 1, MAT.SOLID);
    s.box25D(10, 36, 44, 20, 5, ST, 2, MAT.SOLID, { rivets: true, rivetPal: IRON });
    // 墩台射孔与玄铁束腰
    s.rect(20, 46, 4, 8, IK.dk, 2, MAT.SOLID);
    s.rect(40, 46, 4, 8, IK.dk, 2, MAT.SOLID);
    s.rect(10, 42, 44, 3, IRON.md, 2, MAT.METAL);
    s.rect(10, 42, 24, 1, IRON.hi, 2, MAT.METAL);

    // Part 3: 旋转青铜齿盘与多矢连发木匣床弩（朝左上-前方昂首）
    drawGear25D(s, 32, 35, 8, 0.2, BZ, 3);
    // 复合铁胎弓臂（左右张开）
    s.curve(8, 24, 18, 13, 30, 18, IRON.hi, { part: 4, mat: MAT.METAL, r: 3 });
    s.curve(34, 18, 46, 13, 56, 24, IRON.b, { part: 4, mat: MAT.METAL, r: 3 });
    s.line(9, 25, 32, 29, PLASTER.hi, 4, MAT.SOLID, 1);
    s.line(55, 25, 32, 29, PLASTER.b, 4, MAT.SOLID, 1);

    // 中央连发箭匣与三支寒铁破甲弩矢
    s.box25D(25, 14, 14, 16, 4, OAK, 5, MAT.SOLID);
    s.rect(26, 15, 12, 2, BZ.hi, 5, MAT.METAL);
    for (const ax of [28, 32, 36]) {
      s.rect(ax - 1, 6, 2, 10, IRON.lt, 6, MAT.METAL);
      s.px(ax - 1, 5, '#ffffff', 6, MAT.SPARKLE);
    }
  });

  // 16) 紫电引雷塔：tesla_turret + tesla_turret_0..3 (64x84, draw 32x42)
  // 自发光预算第 4 帧（最后一帧）：仅 tesla_turret_0 使用 MAT.EMISSIVE！
  const drawTeslaTurret = (s, f, allowEmissive) => {
    const orbMat = allowEmissive ? (MAT.CRYSTAL | MAT.EMISSIVE) : MAT.CRYSTAL;

    // Part 1: 锁定重型八角绝缘青石玄铁基座 (y=62..80 => botPad=2)
    drawHeavyPlinth(s, 6, 62, 52, 14, 5, ST, BZ, 1, MAT.SOLID);
    s.box25D(13, 52, 38, 10, 4, IRON, 1, MAT.METAL, { rivets: true, rivetPal: COPPER });

    // Part 2: 左右双联青玉电容柱
    for (const [cx0, isLeft] of [[11, true], [47, false]]) {
      s.box25D(cx0, 30, 6, 23, 2, isLeft ? JD : CR, 2, MAT.CRYSTAL);
      s.rect(cx0 - 1, 38, 8, 3, BZ.b, 2, MAT.METAL);
    }

    // Part 3: 中央塔芯与三级紫铜感应线圈环
    drawCylinder25D(s, 23, 22, 18, 32, 3, SLATE, 3, MAT.METAL);
    for (const [cy0, cw] of [[44, 28], [35, 24], [26, 20]]) {
      const x0 = 32 - (cw >> 1);
      s.box25D(x0, cy0, cw, 4, 2, COPPER, 4, MAT.METAL);
    }

    // Part 5: 塔顶引雷青铜托盘与雷灵放电球（锁定顶针 minY=3）
    s.rect(31, 3, 2, 5, GD.hi, 5, MAT.METAL | MAT.STAMP_LOCK);
    s.disc(32, 21, 9, 3.2, BZ.b, 5, MAT.METAL);
    s.disc(32, 14, 7.2, 7.2, CR.md, 5, MAT.CRYSTAL);
    s.disc(31.2, 13.2, 5.4, 5.4, CR.lt, 5, orbMat);
    s.disc(30.4, 12.4, 3.2, 3.2, CR.hi, 5, orbMat);
    s.rect(29, 11, 2, 2, '#ffffff', 5, MAT.SPARKLE);

    // 4 帧跳动电弧（连接放电球与左右青玉电容柱，对称平衡保持 COG 稳定）
    const arcY = [20, 17, 22, 18][f];
    s.line(25, 14, 14, 29, CR.hi, 6, MAT.SPARKLE, 1);
    s.line(14, 29, 19, arcY, '#ffffff', 6, MAT.SPARKLE, 1);
    s.line(39, 14, 50, 29, CR.lt, 6, MAT.SPARKLE, 1);
    s.line(50, 29, 45, 39 - arcY, CR.hi, 6, MAT.SPARKLE, 1);
  };

  for (let f = 0; f < 4; f++) {
    bank.buildings[`tesla_turret_${f}`] = mkBuilding(
      64, 84,
      (s) => drawTeslaTurret(s, f, f === 0),
      f === 0 ? { emissiveHue: 'cool' } : { emissive: false }
    );
  }
  bank.buildings.tesla_turret = mkBuilding(64, 84, (s) => drawTeslaTurret(s, 0, false), { emissive: false });

  // 17) 蟠龙护山阵基灵柱：spirit_pillar + spirit_pillar_0..3 (64x84, draw 32x42，纯 MAT.CRYSTAL 零自发光)
  for (let f = 0; f < 4; f++) {
    const bob = [0, -1, 0, 1][f];
    bank.buildings[`spirit_pillar_${f}`] = mkBuilding(64, 84, (s) => {
      // Part 1: 锁定汉白青石莲花须弥座 (y=62..80 => botPad=2)
      drawHeavyPlinth(s, 7, 64, 50, 12, 5, ST, GD, 1, MAT.SOLID);
      s.box25D(14, 56, 36, 8, 4, PLASTER, 1, MAT.SOLID);

      // Part 2: 高耸青石雕花八角阵柱 + 盘旋鎏金龙纹浮雕
      drawCylinder25D(s, 21, 24, 22, 34, 4, ST, 2, MAT.SOLID);
      s.box25D(18, 21, 28, 5, 3, BZ, 3, MAT.METAL);
      // 螺旋蟠龙金纹
      for (let y = 27; y <= 53; y++) {
        const wave = Math.sin((y - 27) * 0.34);
        const dx = Math.round(wave * 8);
        const gx = 32 + dx;
        const col = dx <= 0 ? GD.hi : (dx <= 4 ? GD.lt : BZ.md);
        s.rect(gx - 1, y, 3, 2, col, 3, MAT.METAL);
      }

      // Part 4: 锁定顶高的金冠护针 (minY=3) + 悬浮呼吸多面青玉阵眼晶石
      s.rect(31, 3, 2, 3, GD.hi, 4, MAT.METAL | MAT.STAMP_LOCK);
      const cy = 13 + bob;
      for (let dy = -6; dy <= 6; dy++) {
        const hw = Math.max(1, 6 - Math.abs(dy));
        for (let dx = -hw; dx <= hw; dx++) {
          const col = (dx <= 0 && dy <= 0) ? JD.hi : (dx <= 1 ? JD.lt : (dy > 2 ? JD.dk : JD.b));
          s.px(32 + dx, cy + dy, col, 4, MAT.CRYSTAL);
        }
      }
      // 环绕符文星点
      const orbX = [20, 32, 44, 32][f];
      const orbY = [14, 19, 14, 8][f];
      s.rect(orbX - 1, orbY, 2, 2, GD.hi, 5, MAT.SPARKLE);
    }, { emissive: false });
  }
  bank.buildings.spirit_pillar = bank.buildings.spirit_pillar_0;

  // 18) 镇山雄关箭楼：pass_gatehouse + pass_gatehouse_0..3 (64x84, draw 32x42)
  for (let f = 0; f < 4; f++) {
    const wave = [0, 1, 0, -1][f];
    bank.buildings[`pass_gatehouse_${f}`] = mkBuilding(64, 84, (s) => {
      // Part 1: 锁定险隘巨石城台与玄铁包钉拱门 (y=46..80 => botPad=2)
      drawHeavyPlinth(s, 4, 65, 56, 11, 5, ST, BZ, 1, MAT.SOLID);
      s.box25D(6, 42, 52, 23, 5, ST, 1, MAT.SOLID);
      drawStoneArch(s, 32, 79, 18, 22, SLATE, 2);
      // 拱门内半阖朱漆铁钉城门
      s.rect(24, 62, 7, 17, LQ.md, 2, MAT.SOLID);
      s.rect(33, 62, 7, 17, LQ.dk, 2, MAT.SOLID);
      s.rect(26, 66, 2, 2, GD.hi, 2, MAT.METAL | MAT.STAMP_LOCK);
      s.rect(36, 66, 2, 2, GD.lt, 2, MAT.METAL | MAT.STAMP_LOCK);

      // Part 3: 二层朱柱谯楼与重檐歇山青瓦顶
      s.box25D(13, 25, 38, 16, 3, LQ, 3, MAT.SOLID);
      s.rect(19, 30, 8, 7, GD.lt, 3, MAT.SOLID);
      s.rect(37, 30, 8, 7, BZ.b, 3, MAT.SOLID);
      s.roof25D(6, 20, 52, 10, ROOF_SLATE, 4, MAT.SOLID, { eaveFlare: 3 });
      s.roof25D(12, 8, 40, 11, ROOF_SLATE, 5, MAT.SOLID, { eaveFlare: 3 });
      // 锁定最高正脊鸱吻 (minY=4)
      s.rect(18, 6, 28, 3, GD.b, 5, MAT.METAL);
      s.rect(18, 6, 16, 1, GD.hi, 5, MAT.METAL);
      s.rect(16, 4, 3, 4, GD.hi, 5, MAT.METAL | MAT.STAMP_LOCK);
      s.rect(45, 4, 3, 4, BZ.lt, 5, MAT.METAL | MAT.STAMP_LOCK);

      // Part 6: 左右双战旗随山风猎猎飘动
      s.rect(8, 10, 2, 14, BZ.lt, 6, MAT.METAL);
      s.rect(10, 11 + (wave > 0 ? 1 : 0), 6, 4, LQ.lt, 6, MAT.SOLID);
      s.px(11, 12, GD.hi, 6, MAT.SPARKLE);

      s.rect(54, 10, 2, 14, BZ.b, 6, MAT.METAL);
      s.rect(48, 11 + (wave < 0 ? 1 : 0), 6, 4, LQ.b, 6, MAT.SOLID);
      s.px(52, 12, GD.lt, 6, MAT.SPARKLE);
    });
  }
  bank.buildings.pass_gatehouse = bank.buildings.pass_gatehouse_0;

  // 19) 警世灵钟亭：warning_bell + warning_bell_0..3 (64x76, draw 32x38)
  for (let f = 0; f < 4; f++) {
    const swing = [0, -2, 0, 2][f];
    bank.buildings[`warning_bell_${f}`] = mkBuilding(64, 76, (s) => {
      // Part 1: 锁定青石高台基座 (y=58..72 => botPad=2)
      drawHeavyPlinth(s, 7, 58, 50, 10, 5, ST, BZ, 1, MAT.SOLID);

      // Part 2: 四柱朱漆杉木钟架
      s.rect(13, 22, 5, 38, LQ.b, 2, MAT.SOLID);
      s.rect(13, 22, 2, 36, LQ.hi, 2, MAT.SOLID);
      s.rect(46, 22, 5, 38, LQ.dk, 2, MAT.SOLID);
      s.rect(46, 22, 2, 36, LQ.md, 2, MAT.SOLID);
      s.box25D(12, 22, 40, 4, 2, WD, 2, MAT.SOLID);

      // Part 3: 宋式飞檐青瓦亭顶（锁定宝顶 minY=4）
      s.roof25D(7, 8, 50, 14, ROOF_SLATE, 3, MAT.SOLID, { eaveFlare: 4 });
      s.rect(30, 4, 4, 4, GD.hi, 3, MAT.METAL | MAT.STAMP_LOCK);

      // Part 4: 悬吊铸造大青铜警钟（随帧微幅钟摆 [0, -2, 0, 2]）
      const bx = 32 + swing;
      s.rect(31, 24, 2, 5, IRON.lt, 4, MAT.METAL);
      s.rect(bx - 3, 28, 6, 4, GD.lt, 4, MAT.METAL);
      drawCylinder25D(s, bx - 8, 32, 16, 16, 3, BZ, 4, MAT.METAL);
      // 钟裙外侈厚边与夔龙金纹带
      s.box25D(bx - 10, 46, 20, 4, 2, GD, 4, MAT.METAL);
      s.rect(bx - 8, 39, 16, 2, GD.hi, 4, MAT.METAL);
      s.disc(bx, 51, 2.5, 2.0, BZ.dk, 4, MAT.METAL);
    });
  }
  bank.buildings.warning_bell = bank.buildings.warning_bell_0;

  // 20) 要塞朱漆铁钉重门：fortress_gate (64x80, draw 32x40)
  bank.buildings.fortress_gate = mkBuilding(64, 80, (s) => {
    // 巨石城垣与雉堞垛墙 (y=8..76 => botPad=2)
    drawHeavyPlinth(s, 3, 62, 58, 10, 5, ST, IRON, 1, MAT.SOLID);
    s.box25D(4, 16, 56, 46, 6, SLATE, 2, MAT.SOLID);
    for (const mx of [4, 24, 46]) {
      s.box25D(mx, 7, 14, 8, 4, ST, 3, MAT.SOLID);
    }

    // 拱形玄铁门框与双扇朱漆金钉要塞大门
    drawStoneArch(s, 32, 75, 28, 44, IRON, 3);
    s.rect(19, 38, 12, 37, LQ.b, 4, MAT.SOLID);
    s.rect(19, 38, 5, 36, LQ.lt, 4, MAT.SOLID);
    s.rect(33, 38, 12, 37, LQ.md, 4, MAT.SOLID);
    s.rect(39, 38, 6, 37, LQ.dk, 4, MAT.SOLID);
    s.disc(32, 38, 13, 8, LQ.b, 4, MAT.SOLID);
    s.rect(31, 30, 2, 45, IK.dk, 4, MAT.SOLID);

    // 九宫鎏金门钉与青铜兽首铺首衔环
    for (const gy of [42, 50, 62]) {
      for (const gx of [22, 27]) s.rect(gx, gy, 2, 2, GD.hi, 5, MAT.METAL | MAT.STAMP_LOCK);
      for (const gx of [36, 41]) s.rect(gx, gy, 2, 2, BZ.lt, 5, MAT.METAL | MAT.STAMP_LOCK);
    }
    s.disc(27, 56, 2.6, 2.6, GD.lt, 5, MAT.METAL);
    s.disc(37, 56, 2.6, 2.6, BZ.b, 5, MAT.METAL);
    // 拱顶青铜饕餮镇门兽印
    s.box25D(28, 22, 8, 7, 2, BZ, 5, MAT.METAL);
  });

  // 21) 敌军黑铁兵营帐幕：enemy_barracks (64x76, draw 32x38)
  bank.buildings.enemy_barracks = mkBuilding(64, 76, (s) => {
    // 粗犷暗石夯土台基 (y=58..72 => botPad=2)
    drawHeavyPlinth(s, 5, 58, 54, 10, 5, OBSIDIAN, IRON, 1, MAT.SOLID);

    // 黑铁焦木军帐墙体与暗黑门洞
    s.box25D(9, 28, 46, 29, 4, DARK_WOOD, 2, MAT.SOLID);
    s.rect(25, 38, 14, 21, IK.dk, 2, MAT.SOLID);
    s.rect(24, 36, 16, 3, IRON.lt, 3, MAT.METAL);

    // 狼牙铁刺黑石板坡顶 + 赤色兵幡
    s.roof25D(5, 11, 54, 19, OBSIDIAN, 3, MAT.METAL, { eaveFlare: 3 });
    for (const sx of [10, 21, 32, 43, 52]) {
      s.rect(sx, 7, 2, 5, sx <= 32 ? IRON.hi : SLATE.md, 4, MAT.METAL | MAT.STAMP_LOCK);
    }
    s.rect(13, 4, 2, 10, IRON.lt, 4, MAT.METAL);
    s.rect(15, 5, 7, 5, LQ.lt, 4, MAT.SOLID);

    // 门侧圆铁盾与长戟兵器架
    s.disc(16, 48, 5.2, 5.2, IRON.b, 5, MAT.METAL);
    s.disc(15.2, 47.2, 3.4, 3.4, LQ.b, 5, MAT.SOLID);
    s.rect(15, 47, 2, 2, BZ.hi, 5, MAT.METAL | MAT.STAMP_LOCK);

    s.box25D(42, 49, 12, 8, 2, DARK_WOOD, 5, MAT.SOLID);
    for (const wx of [44, 48, 52]) {
      s.rect(wx, 34, 2, 16, WD.lt, 5, MAT.SOLID);
      s.rect(wx, 30, 2, 5, IRON.hi, 5, MAT.METAL | MAT.STAMP_LOCK);
    }
  });

  // 22) 机关齿轮地闸拉杆：mech_lever & mech_lever_on (64x68, draw 32x34)
  const drawMechLever = (s, isOn) => {
    // 锚定铸铁齿轮箱底座 (y=46..64 => botPad=2)
    drawHeavyPlinth(s, 10, 47, 44, 13, 5, IRON, BZ, 1, MAT.METAL);
    s.box25D(18, 38, 28, 10, 5, SLATE, 2, MAT.METAL, { rivets: true, rivetPal: BZ });
    // 顶部咬合黄铜半圆齿扇槽
    s.disc(32, 39, 9, 5, BZ.b, 3, MAT.METAL);
    s.disc(30.5, 38, 6, 3.5, GD.hi, 3, MAT.METAL);
    s.rect(24, 38, 16, 3, IK.dk, 3, MAT.SOLID);

    // 正面状态指示灵晶（左闭锁朱红 vs 右开启翠玉）
    const gemPal = isOn ? JD : LQ;
    s.box25D(26, 51, 12, 7, 2, BZ, 3, MAT.METAL);
    s.rect(28, 54, 8, 4, gemPal.b, 4, MAT.CRYSTAL);
    s.rect(28, 54, 4, 2, gemPal.hi, 4, MAT.CRYSTAL);

    // 粗实精钢扳手杆与圆球握把
    const tipX = isOn ? 47 : 17;
    s.line(32, 38, tipX, 13, SLATE.dk, 5, MAT.METAL, 5);
    s.line(31, 38, tipX - 1, 13, IRON.hi, 5, MAT.METAL, 3);
    s.disc(tipX, 12, 6.2, 6.2, gemPal.dk, 6, MAT.CRYSTAL);
    s.disc(tipX - 0.8, 11.2, 4.8, 4.8, gemPal.b, 6, MAT.CRYSTAL);
    s.disc(tipX - 1.8, 10.2, 2.8, 2.8, gemPal.hi, 6, MAT.CRYSTAL);
    s.px(tipX - 2, 9, '#ffffff', 6, MAT.SPARKLE);
  };
  bank.buildings.mech_lever = mkBuilding(64, 68, (s) => drawMechLever(s, false));
  bank.buildings.mech_lever_on = mkBuilding(64, 68, (s) => drawMechLever(s, true));

  // 23) 重铁落笼机关：cage_trap (64x68, draw 32x34)
  bank.buildings.cage_trap = mkBuilding(64, 68, (s) => {
    // 底部八角弹簧触发铁盘 (y=49..64 => botPad=2)
    drawHeavyPlinth(s, 7, 49, 50, 11, 5, SLATE, BZ, 1, MAT.METAL);
    // 中央青铜青玉踏板触发器
    s.disc(32, 51, 13, 4.5, BZ.b, 2, MAT.METAL);
    s.disc(31, 50.5, 9, 3.2, JD.b, 2, MAT.CRYSTAL);
    s.disc(29.5, 50, 4.5, 1.8, JD.hi, 2, MAT.CRYSTAL);

    // 立体玄铁栅栏囚笼（后排暗铁条 + 前排高光精钢栅柱 + 顶部弹簧锁扣顶盖）
    for (const bx of [15, 25, 39, 49]) {
      s.rect(bx, 18, 3, 33, SLATE.dk, 2, MAT.METAL);
    }
    for (const [fx, isLeft] of [[11, true], [21, true], [31, true], [41, false], [50, false]]) {
      s.rect(fx, 16, 3, 38, isLeft ? IRON.lt : IRON.b, 3, MAT.METAL);
      if (isLeft) s.rect(fx, 16, 1, 32, IRON.hi, 3, MAT.METAL);
      else s.rect(fx + 2, 18, 1, 36, IK.dk, 3, MAT.METAL);
    }
    // 笼顶重铸铁框与吊环弹簧机关
    s.box25D(9, 11, 46, 5, 4, IRON, 4, MAT.METAL, { rivets: true, rivetPal: BZ });
    s.box25D(26, 6, 12, 5, 2, BZ, 5, MAT.METAL);
  });

  // 24) 旋刃双弩地机：weapon_trap (64x68, draw 32x34)
  bank.buildings.weapon_trap = mkBuilding(64, 68, (s) => {
    // 低矮厚重青铜铸铁机关地台 (y=42..64 => botPad=2)
    drawHeavyPlinth(s, 5, 44, 54, 14, 7, IRON, BZ, 1, MAT.METAL);
    // 左右双锯槽黑缝
    s.rect(11, 38, 16, 14, IK.dk, 2, MAT.SOLID);
    s.rect(37, 38, 16, 14, IK.dk, 2, MAT.SOLID);

    // 左右双片寒钢圆形锯齿旋刃（半探出地槽）
    for (const [sx, isLeft] of [[19, true], [45, false]]) {
      for (let i = 0; i < 10; i++) {
        const ang = (i * Math.PI * 2) / 10;
        const tx = Math.round(sx + Math.cos(ang) * 9.5);
        const ty = Math.round(35 + Math.sin(ang) * 8.5);
        if (ty <= 48) {
          s.rect(tx - 1, ty - 1, 2, 2, (isLeft || tx < sx) ? '#ffffff' : IRON.lt, 3, MAT.METAL | MAT.STAMP_LOCK);
        }
      }
      s.disc(sx, 35, 8.2, 7.2, isLeft ? IRON.hi : IRON.lt, 3, MAT.METAL);
      s.disc(sx + 0.8, 35.6, 5.5, 4.8, SLATE.b, 3, MAT.METAL);
      s.disc(sx, 35, 2.5, 2.2, BZ.hi, 3, MAT.METAL);
    }

    // 中央青铜双联伏地弩轨与待发钢簇
    s.box25D(27, 22, 10, 26, 3, BZ, 4, MAT.METAL);
    s.curve(14, 28, 32, 19, 50, 28, COPPER.hi, { part: 4, mat: MAT.METAL, r: 2 });
    s.rect(29, 14, 2, 12, IRON.hi, 5, MAT.METAL);
    s.rect(33, 14, 2, 12, IRON.lt, 5, MAT.METAL);
    s.px(29, 13, '#ffffff', 5, MAT.SPARKLE);
    s.px(33, 13, '#ffffff', 5, MAT.SPARKLE);
  });

  // 25) 2x1 铁索重橡木城壕吊桥：drawbridge & drawbridge_raised (128x76, draw 64x38)
  const drawBridgePiers = (s, isRaised) => {
    const gemPal = isRaised ? LQ : JD;
    // 左右双座青石玄铁绞盘桥头墩（锚定 y=18..72 => botPad=2）
    for (const [px0, isLeft] of [[4, true], [108, false]]) {
      drawHeavyPlinth(s, px0, 56, 16, 12, 5, ST, BZ, 4, MAT.SOLID);
      s.box25D(px0 + 1, 20, 14, 36, 4, isLeft ? IRON : SLATE, 4, MAT.METAL, { rivets: true, rivetPal: BZ });
      drawGear25D(s, px0 + 8, 32, 4.8, isRaised ? 0.4 : 0, BZ, 5);
      s.rect(px0 + 5, 45, 6, 4, gemPal.b, 5, MAT.CRYSTAL);
      s.rect(px0 + 5, 45, 3, 2, gemPal.hi, 5, MAT.CRYSTAL);
    }
  };

  bank.buildings.drawbridge = mkBuilding(128, 76, (s) => {
    // 放平的重型包铁橡木桥面甲板 (x=18..110, y=34..72 => botPad=2)
    s.box25D(18, 60, 92, 9, 4, IRON, 1, MAT.METAL);
    s.box25D(18, 32, 92, 6, 4, IRON, 2, MAT.METAL);
    // 9 块厚实纵铺橡木桥板（左上受光暖木，右下沉稳暗木）
    for (let i = 0; i < 9; i++) {
      const bx = 20 + i * 10;
      const palW = i < 4 ? WD : OAK;
      s.rect(bx, 38, 9, 24, i < 5 ? palW.lt : palW.b, 2, MAT.SOLID);
      s.rect(bx, 38, 3, 16, palW.hi, 2, MAT.SOLID);
      s.rect(bx + 7, 42, 2, 20, palW.dk, 2, MAT.SOLID);
      s.rect(bx + 9, 38, 1, 24, IK.dk, 2, MAT.SOLID);
    }
    // 桥面通行黄铜导向纹与悬垂粗铁链
    for (const cx0 of [42, 64, 86]) {
      s.rect(cx0 - 2, 48, 5, 3, GD.hi, 3, MAT.METAL | MAT.STAMP_LOCK);
    }
    s.curve(16, 26, 42, 37, 64, 34, IRON.hi, { part: 3, mat: MAT.METAL, r: 2 });
    s.curve(64, 34, 86, 37, 112, 26, SLATE.lt, { part: 3, mat: MAT.METAL, r: 2 });
    drawBridgePiers(s, false);
  });

  bank.buildings.drawbridge_raised = mkBuilding(128, 76, (s) => {
    // 吊起竖立的重装铁甲橡木拒马巨盾墙 (x=20..108, y=8..72 => botPad=2)
    s.box25D(20, 58, 88, 10, 5, SLATE, 1, MAT.METAL);
    s.box25D(20, 8, 88, 50, 5, IRON, 2, MAT.METAL, { rivets: true, rivetPal: BZ });
    for (let i = 0; i < 8; i++) {
      const px0 = 23 + i * 10.5;
      const ix = Math.round(px0);
      s.rect(ix, 15, 9, 43, i < 4 ? DARK_WOOD.b : DARK_WOOD.md, 2, MAT.SOLID);
      s.rect(ix, 15, 3, 30, i < 4 ? OAK.lt : DARK_WOOD.b, 2, MAT.SOLID);
    }
    // 交叉玄铁斜撑与中央鎏金镇关禁行盾徽
    s.line(24, 16, 104, 56, BZ.lt, 3, MAT.METAL, 3);
    s.line(104, 16, 24, 56, BZ.b, 3, MAT.METAL, 3);
    s.box25D(54, 26, 20, 18, 3, GD, 3, MAT.METAL);
    s.rect(58, 31, 12, 10, LQ.b, 3, MAT.SOLID);
    s.rect(58, 31, 6, 5, LQ.hi, 3, MAT.SOLID);
    // 绷紧的粗铁绞链
    s.line(15, 25, 24, 11, IRON.hi, 5, MAT.METAL, 2);
    s.line(113, 25, 104, 11, IRON.lt, 5, MAT.METAL, 2);
    drawBridgePiers(s, true);
  });

  // 26) 2x1 宋韵飞檐宏伟城门楼：town_gatehouse (128x76, draw 64x38)
  bank.buildings.town_gatehouse = mkBuilding(128, 76, (s) => {
    // Part 1: 宽阔收分条石城墙墩台（x=4..124, y=34..72 => botPad=2）
    drawHeavyPlinth(s, 4, 59, 120, 9, 5, ST, BZ, 1, MAT.SOLID);
    s.box25D(6, 33, 116, 26, 5, ST, 2, MAT.SOLID);
    // 城砖横缝纹理
    for (const ry of [43, 50, 56]) {
      s.rect(8, ry, 36, 1, ST.dk, 2, MAT.SOLID);
      s.rect(84, ry, 36, 1, ST.dk, 2, MAT.SOLID);
    }
    // 左右城台雉堞女墙
    for (const mx of [6, 20, 96, 110]) {
      s.box25D(mx, 27, 12, 6, 3, ST, 3, MAT.SOLID);
    }

    // 中央宽阔拱券城门通道与半开朱漆大门
    drawStoneArch(s, 64, 72, 34, 30, SLATE, 3);
    s.rect(48, 50, 9, 22, LQ.b, 3, MAT.SOLID);
    s.rect(48, 50, 4, 21, LQ.lt, 3, MAT.SOLID);
    s.rect(71, 50, 9, 22, LQ.dk, 3, MAT.SOLID);
    s.rect(57, 65, 14, 7, ST.md, 1, MAT.SOLID);

    // Part 4: 城上宋式朱柱谯楼与飞檐青瓦庑殿顶
    s.box25D(28, 18, 72, 15, 3, LQ, 4, MAT.SOLID);
    for (const wx of [35, 81]) {
      s.rect(wx, 23, 12, 7, GD.lt, 4, MAT.SOLID);
      s.rect(wx + 2, 24, 8, 5, GD.hi, 4, MAT.SOLID);
    }
    // 檐下双朱红暖灯笼
    for (const lx of [26, 98]) {
      s.rect(lx, 21, 4, 6, LQ.lt, 5, MAT.SOLID);
      s.rect(lx + 1, 22, 2, 4, GD.hi, 5, MAT.SPARKLE);
    }
    s.roof25D(20, 6, 88, 15, ROOF_SLATE, 5, MAT.SOLID, { eaveFlare: 5 });
    s.rect(34, 4, 60, 3, GD.b, 6, MAT.METAL);
    s.rect(34, 4, 34, 1, GD.hi, 6, MAT.METAL);
    // 中央描金城门匾额
    s.box25D(54, 18, 20, 7, 2, GD, 6, MAT.METAL);
    s.rect(56, 21, 16, 4, IK.dk, 6, MAT.SOLID);
    s.rect(59, 22, 10, 2, GD.hi, 6, MAT.METAL | MAT.STAMP_LOCK);
  });

  // 27) 2x2 宗门军械库：armory (128x136, draw 64x68)
  bank.buildings.armory = mkBuilding(128, 136, (s) => {
    // Part 1: 宽阔青石须弥武库高台基与正面石阶 (x=5..123, y=106..132 => botPad=2)
    drawHeavyPlinth(s, 5, 108, 118, 18, 7, ST, BZ, 1, MAT.SOLID);
    // 中央三级宽石阶
    s.box25D(46, 114, 36, 15, 4, PLASTER, 2, MAT.SOLID);
    for (const sy of [121, 126, 130]) {
      s.rect(48, sy, 32, 2, ST.hi, 2, MAT.SOLID);
    }

    // Part 2: 2.5D 重装青砖白墙朱柱军械主殿墙体 (y=52..108)
    s.box25D(11, 52, 106, 54, 6, ST, 2, MAT.SOLID);
    s.rect(17, 60, 94, 44, PLASTER.b, 2, MAT.SOLID);
    s.rect(17, 60, 44, 36, PLASTER.lt, 2, MAT.SOLID);
    // 四根粗壮朱漆包铜立柱
    for (const [px0, isLeft] of [[13, true], [41, true], [81, false], [109, false]]) {
      s.rect(px0, 54, 6, 52, isLeft ? LQ.b : LQ.md, 3, MAT.SOLID);
      s.rect(px0, 54, 2, 48, isLeft ? LQ.hi : LQ.lt, 3, MAT.SOLID);
      s.rect(px0, 99, 6, 7, BZ.b, 3, MAT.METAL);
    }

    // 中央敞开武库大门：露出内部玄甲架、铁砧与炉火微光
    drawStoneArch(s, 64, 106, 28, 36, IRON, 3);
    // 殿内玄甲胸铠陈列架
    s.box25D(59, 83, 10, 11, 2, BZ, 4, MAT.METAL);
    s.rect(61, 78, 6, 5, IRON.hi, 4, MAT.METAL);
    s.rect(53, 94, 8, 8, EM.b, 4, MAT.SOLID);
    s.rect(54, 95, 4, 3, EM.hi, 4, MAT.SPARKLE);

    // 左厢前廊：立式神兵长戟架与鎏金圆盾陈列
    s.box25D(18, 88, 22, 16, 4, DARK_WOOD, 4, MAT.SOLID);
    for (const [hx, tall] of [[21, 66], [26, 63], [31, 65], [36, 67]]) {
      s.rect(hx, tall + 8, 2, 22, WD.lt, 5, MAT.SOLID);
      s.rect(hx - 1, tall, 3, 8, IRON.hi, 5, MAT.METAL);
      s.px(hx, tall - 1, '#ffffff', 5, MAT.SPARKLE);
    }
    s.disc(25, 97, 5.5, 5.5, BZ.b, 5, MAT.METAL);
    s.disc(24.2, 96.2, 3.6, 3.6, GD.hi, 5, MAT.METAL);
    s.disc(35, 98, 5.0, 5.0, IRON.lt, 5, MAT.METAL);

    // 右厢前廊：铁箍军火弹药箱堆叠与火药铜桶
    s.box25D(88, 88, 18, 14, 4, OAK, 4, MAT.SOLID, { rivets: true, rivetPal: IRON });
    s.box25D(91, 76, 13, 10, 4, WD, 5, MAT.SOLID, { rivets: true, rivetPal: BZ });
    drawCylinder25D(s, 104, 89, 10, 15, 3, COPPER, 5, MAT.METAL);

    // Part 6: 宏伟重檐宋式歇山青灰铁瓦大屋顶 (y=6..58)
    s.roof25D(5, 34, 118, 24, ROOF_SLATE, 6, MAT.SOLID, { eaveFlare: 6, tileStep: 5 });
    s.roof25D(17, 10, 94, 25, ROOF_SLATE, 7, MAT.SOLID, { eaveFlare: 5, tileStep: 5 });
    // 正脊鎏金吻兽与「军械武库」金框匾额
    s.rect(28, 7, 72, 4, GD.b, 8, MAT.METAL);
    s.rect(28, 7, 42, 2, GD.hi, 8, MAT.METAL);
    s.rect(25, 5, 4, 6, GD.hi, 8, MAT.METAL | MAT.STAMP_LOCK);
    s.rect(99, 5, 4, 6, BZ.lt, 8, MAT.METAL | MAT.STAMP_LOCK);

    s.box25D(48, 46, 32, 12, 3, GD, 8, MAT.METAL);
    s.rect(51, 50, 26, 7, IK.dk, 8, MAT.SOLID);
    for (const gx of [54, 60, 66, 72]) {
      s.rect(gx, 52, 3, 3, GD.hi, 8, MAT.METAL | MAT.STAMP_LOCK);
    }
  });
}

// ===========================================================================
// PART B: 实时 2.5D 机械动效覆层 (CoreRegistry.registerBuildingBehavior)
// ===========================================================================

function normOverlayInfo(info, game) {
  const b = (info && info.building) ? info.building : {};
  const tx = Number.isFinite(info?.tx) ? info.tx : (Number.isFinite(info?.tile?.x) ? info.tile.x : 0);
  const ty = Number.isFinite(info?.ty) ? info.ty : (Number.isFinite(info?.tile?.y) ? info.tile.y : 0);
  const fpW = Number.isFinite(info?.fpW) && info.fpW > 0 ? info.fpW : 32;
  const fpH = Number.isFinite(info?.fpH) && info.fpH > 0 ? info.fpH : 32;
  const px = Number.isFinite(info?.px) ? info.px : tx * 32;
  const py = Number.isFinite(info?.py) ? info.py : ty * 32;
  const centerX = Number.isFinite(info?.centerX) ? info.centerX : (px + fpW * 0.5);
  const centerY = Number.isFinite(info?.centerY) ? info.centerY : (py + fpH * 0.5);
  const footBottomY = Number.isFinite(info?.footBottomY) ? info.footBottomY : (py + fpH);
  const elapsed = Number.isFinite(info?.elapsed) ? info.elapsed : (Number.isFinite(game?.elapsed) ? game.elapsed : 0);
  const poweredOn = info?.poweredOn !== undefined ? Boolean(info.poweredOn) : ((game?.power?.ratio ?? 1) >= 0.25);
  const lowFx = Boolean(info?.lowFx || game?.a11y?.lowFx);
  return { b, tx, ty, px, py, fpW, fpH, centerX, centerY, footBottomY, elapsed, poweredOn, lowFx };
}

// 兼容无头像素画布与浏览器 Canvas2D 的 0.5px 步进机械连杆像素绘制器
function fillPixelArmSegment(ctx, x0, y0, x1, y1, thickness, colShadow, colBody, colHi) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const steps = Math.max(2, Math.ceil(Math.hypot(dx, dy) * 2));
  const half = thickness * 0.5;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const sx = Math.round((x0 + dx * t) * 2) * 0.5;
    const sy = Math.round((y0 + dy * t) * 2) * 0.5;
    ctx.fillStyle = colShadow;
    ctx.fillRect(sx - half, sy - half + 0.5, thickness + 0.5, thickness + 0.5);
    ctx.fillStyle = colBody;
    ctx.fillRect(sx - half, sy - half, thickness, thickness);
    ctx.fillStyle = colHi;
    ctx.fillRect(sx - half, sy - half, Math.max(0.5, thickness * 0.5), Math.max(0.5, thickness * 0.5));
  }
}

function registerBehaviorOnce(id, spec) {
  if (CoreRegistry.hasBuildingBehavior(id)) return;
  CoreRegistry.registerBuildingBehavior(id, spec, { source: 'hdBuildingsIndustry' });
}

export function registerFactoryKineticBehaviors() {
  // 1) collector: 屋顶双段关节青铜青玉机械抓臂（平滑往复抓取并发光夹持资源灵块）
  registerBehaviorOnce('collector', {
    renderOverlay(ctx, game, info) {
      if (!ctx) return;
      const { b, tx, ty, py, centerX, elapsed, poweredOn, lowFx } = normOverlayInfo(info, game);
      const active = poweredOn && b.opStatus !== 'no_power';
      const dir = (Number.isInteger(b.dir) ? b.dir : 1) & 3;
      const outDx = DIR_DX[dir];
      const outDy = DIR_DY[dir];

      const pivotX = centerX;
      const pivotY = py + 6.5;
      const swing = active ? Math.sin(elapsed * 3.8 + tx * 0.7 + ty * 0.5) : -0.45;
      // 抓臂在进料方向 (-out) 与卸料仓口 (+out) 之间呈 2.5D 拱弧摆动
      const reachX = outDx !== 0 ? (outDx * swing * 10.5) : (swing * 3.0);
      const reachY = outDy !== 0 ? (outDy * swing * 9.5) : (Math.abs(swing) * 2.0);
      const lift = 5.5 + (1 - Math.abs(swing)) * 3.2;

      const clawX = pivotX + reachX;
      const clawY = pivotY + 4.5 + reachY - (1 - Math.abs(swing)) * 1.5;
      const elbowX = (pivotX + clawX) * 0.5 - outDy * 2.5;
      const elbowY = Math.min(pivotY, clawY) - lift;

      // 旋转云台底座
      ctx.fillStyle = '#141824';
      ctx.fillRect(pivotX - 3, pivotY - 2, 6, 4);
      ctx.fillStyle = '#cfa356';
      ctx.fillRect(pivotX - 2.5, pivotY - 1.5, 5, 2.5);
      ctx.fillStyle = '#fff5b8';
      ctx.fillRect(pivotX - 2.5, pivotY - 1.5, 2.5, 1);

      // 第一段大臂 + 第二段小臂
      fillPixelArmSegment(ctx, pivotX, pivotY, elbowX, elbowY, 2.0, '#1e2234', '#a07234', '#f2d896');
      fillPixelArmSegment(ctx, elbowX, elbowY, clawX, clawY, 1.5, '#1e2234', '#43b8a6', '#d8fcf4');

      // 肘部青玉液压铰链
      ctx.fillStyle = '#110c1e';
      ctx.fillRect(elbowX - 1.5, elbowY - 1.5, 3, 3);
      ctx.fillStyle = '#8ee8d8';
      ctx.fillRect(elbowX - 1, elbowY - 1, 2, 2);

      // 末端机械双爪与夹持的发光矿晶块
      const carrying = active && swing > -0.35;
      ctx.fillStyle = '#b8c6d4';
      ctx.fillRect(clawX - 2.5, clawY - 1, 1.5, 2.5);
      ctx.fillRect(clawX + 1.0, clawY - 1, 1.5, 2.5);
      if (carrying) {
        ctx.fillStyle = '#227c7a';
        ctx.fillRect(clawX - 1.5, clawY - 0.5, 3, 3);
        ctx.fillStyle = (b.activeGlow || 0) > 0 ? '#fde047' : '#8ee8d8';
        ctx.fillRect(clawX - 1, clawY, 2, 2);
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(clawX - 1, clawY, 1, 1);
        if (!lowFx && swing > 0.65) {
          ctx.fillStyle = '#d8fcf4';
          ctx.fillRect(clawX - 0.5, clawY + 3, 1, 1);
        }
      }
    },
  });

  // 2) drill: 往复冲击活塞连杆 + 钻头飞溅矿屑火花
  registerBehaviorOnce('drill', {
    renderOverlay(ctx, game, info) {
      if (!ctx) return;
      const { b, tx, ty, py, centerX, footBottomY, elapsed, poweredOn, lowFx } = normOverlayInfo(info, game);
      const active = poweredOn && b.opStatus !== 'no_ore' && b.opStatus !== 'no_power';
      const stroke = active ? (0.5 + 0.5 * Math.sin(elapsed * 12.0 + tx * 1.3)) * 3.5 : 0;

      // 往复双联精钢活塞杆与横轭横梁
      const yokeY = Math.round((py + 8.5 + stroke) * 2) * 0.5;
      ctx.fillStyle = '#1e2234';
      ctx.fillRect(centerX - 5.5, yokeY - 0.5, 11, 2.5);
      ctx.fillStyle = '#cfa356';
      ctx.fillRect(centerX - 5, yokeY, 10, 1.5);
      ctx.fillStyle = '#fff5b8';
      ctx.fillRect(centerX - 5, yokeY, 5, 1);
      ctx.fillStyle = '#b8c6d4';
      ctx.fillRect(centerX - 4, py + 6, 1.5, stroke + 2.5);
      ctx.fillRect(centerX + 2.5, py + 6, 1.5, stroke + 2.5);

      // 掘进碎矿飞屑与火星（lowFx 自动跳过）
      if (active && !lowFx) {
        const pitY = footBottomY - 6;
        for (let i = 0; i < 4; i++) {
          const ph = (elapsed * 4.6 + i * 0.25 + tx * 0.17 + ty * 0.11) % 1;
          const dirS = (i % 2 === 0) ? -1 : 1;
          const spread = 3.5 + (i >> 1) * 3.2;
          const sx = Math.round(centerX + dirS * ph * spread);
          const sy = Math.round(pitY - Math.sin(ph * Math.PI) * (4.5 + (i % 2) * 2) + ph * 1.5);
          ctx.fillStyle = i % 2 === 0 ? '#fde047' : '#8ee8d8';
          ctx.fillRect(sx, sy, 1.5, 1.5);
        }
      }
    },
  });

  // 3) furnace & magma_smelter: 炉膛呼吸赤金火光 + 烟囱升腾像素轻烟与火星微粒
  const renderSmelterOverlay = (isMagma) => function renderSmelter(ctx, game, info) {
    if (!ctx) return;
    const { b, tx, ty, px, py, centerX, footBottomY, elapsed, poweredOn, lowFx } = normOverlayInfo(info, game);
    const hasExplicitIdle = b.opStatus === 'idle' || b.opStatus === 'no_power';
    const isWorking = !hasExplicitIdle && (
      b.opStatus === 'running' ||
      Boolean(b.inputItem) ||
      (Number(b.workProgress) > 0.01) ||
      isMagma ||
      (b.opStatus === undefined && b.inputItem === undefined && poweredOn)
    );
    if (!isWorking) return;

    const pulse = 0.5 + 0.5 * Math.sin(elapsed * (isMagma ? 7.4 : 5.6) + tx * 0.9 + ty * 0.6);
    const prevAlpha = ctx.globalAlpha;

    // 炉口温暖呼吸余烬光斑
    const hearthY = footBottomY - (isMagma ? 8 : 9.5);
    ctx.globalAlpha = prevAlpha * (0.28 + pulse * 0.28);
    ctx.fillStyle = isMagma ? '#dc2626' : '#f97316';
    ctx.fillRect(centerX - 4.5, hearthY - 3, 9, 6);
    ctx.globalAlpha = prevAlpha * (0.45 + pulse * 0.35);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(centerX - 2.5, hearthY - 1.5, 5, 3);
    ctx.globalAlpha = prevAlpha;

    if (lowFx) return;

    // 烟囱口升腾像素轻烟与赤金火星
    const stackX = isMagma ? centerX : (px + 23);
    const stackY = py - (isMagma ? 1 : 4);
    for (let i = 0; i < 3; i++) {
      const t = (elapsed * 0.95 + i * 0.33 + tx * 0.21) % 1;
      const driftX = Math.sin(t * 4.2 + i) * 2.2 + t * 2.4;
      const riseY = t * 13;
      const sz = t < 0.4 ? 2 : 3;
      ctx.globalAlpha = prevAlpha * Math.max(0.08, (1 - t) * 0.46);
      ctx.fillStyle = isMagma ? '#57534e' : '#94a3b8';
      ctx.fillRect(Math.round(stackX + driftX), Math.round(stackY - riseY), sz, sz);
    }
    const ePhase = (elapsed * 1.9 + ty * 0.37) % 1;
    ctx.globalAlpha = prevAlpha * (1 - ePhase * 0.75);
    ctx.fillStyle = ePhase < 0.5 ? '#fff9c4' : '#f97316';
    ctx.fillRect(
      Math.round(stackX + Math.sin(ePhase * 6.0) * 1.8),
      Math.round(stackY - ePhase * 10),
      1.5,
      1.5
    );
    ctx.globalAlpha = prevAlpha;
  };

  registerBehaviorOnce('furnace', { renderOverlay: renderSmelterOverlay(false) });
  registerBehaviorOnce('magma_smelter', { renderOverlay: renderSmelterOverlay(true) });

  // 4) assembler: 旋转像素黄铜齿轮 + 横向扫掠符文激光雕刻光束
  registerBehaviorOnce('assembler', {
    renderOverlay(ctx, game, info) {
      if (!ctx) return;
      const { b, tx, ty, px, py, centerX, elapsed, poweredOn, lowFx } = normOverlayInfo(info, game);
      const explicitIdle = b.opStatus === 'idle' || b.opStatus === 'no_power';
      const working = poweredOn && !explicitIdle && (
        Boolean(b.hasMat) ||
        (Number(b.workProgress) > 0.01) ||
        b.opStatus === 'running' ||
        (b.opStatus === undefined && b.workProgress === undefined)
      );

      // 龙门左上角实时旋转像素黄铜齿轮
      const gx = px + 8;
      const gy = py + 5;
      const rotStep = Math.floor(elapsed * (working ? 10 : (poweredOn ? 2 : 0))) & 3;
      ctx.fillStyle = '#3f2618';
      ctx.fillRect(gx - 2.5, gy - 2.5, 5, 5);
      ctx.fillStyle = '#cfa356';
      ctx.fillRect(gx - 2, gy - 2, 4, 4);
      ctx.fillStyle = '#fff5b8';
      if ((rotStep & 1) === 0) {
        ctx.fillRect(gx - 3, gy - 0.5, 6, 1);
        ctx.fillRect(gx - 0.5, gy - 3, 1, 6);
      } else {
        ctx.fillRect(gx - 2.5, gy - 2.5, 1.5, 1.5);
        ctx.fillRect(gx + 1, gy - 2.5, 1.5, 1.5);
        ctx.fillRect(gx - 2.5, gy + 1, 1.5, 1.5);
        ctx.fillRect(gx + 1, gy + 1, 1.5, 1.5);
      }
      ctx.fillStyle = '#110c1e';
      ctx.fillRect(gx - 0.5, gy - 0.5, 1, 1);

      if (!working) return;

      // 横向往复符文激光雕刻头与青金刻蚀光束
      const sweep = Math.sin(elapsed * 6.4 + tx * 0.8 + ty * 0.5) * 4.5;
      const headX = Math.round((centerX + sweep) * 2) * 0.5;
      const beamTopY = py + 6.5;
      const workY = py + 16.5;

      ctx.fillStyle = '#f2d896';
      ctx.fillRect(headX - 1.5, beamTopY - 1, 3, 2);
      ctx.fillStyle = 'rgba(67, 184, 166, 0.55)';
      ctx.fillRect(headX - 1, beamTopY + 1, 2, workY - beamTopY - 1);
      ctx.fillStyle = '#d8fcf4';
      ctx.fillRect(headX - 0.5, beamTopY + 1, 1, workY - beamTopY - 1);
      // 焦点炽白金芒与跳动焊花
      ctx.fillStyle = '#fde047';
      ctx.fillRect(headX - 1.5, workY - 1, 3, 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(headX - 0.5, workY - 0.5, 1, 1);

      if (!lowFx) {
        const sp = (elapsed * 9 + tx) % 1;
        ctx.fillStyle = sp < 0.5 ? '#8ee8d8' : '#fde047';
        ctx.fillRect(Math.round(headX + (sp - 0.5) * 6), Math.round(workY - 2 - sp * 2.5), 1, 1);
      }
    },
  });

  // 5) splitter: 实时左右分流指示灯（青玉通行 / 琥珀待命）与拨道滑块
  registerBehaviorOnce('splitter', {
    renderOverlay(ctx, game, info) {
      if (!ctx) return;
      const { b, tx, py, centerX, elapsed, poweredOn } = normOverlayInfo(info, game);
      const activeSide = Number.isInteger(b.splitIdx)
        ? (b.splitIdx & 1)
        : (Math.floor(elapsed * 2.6 + tx) & 1);

      const leftX = centerX - 7.5;
      const rightX = centerX + 4.5;
      const ledY = py + 11.5;

      // 黑色灯框
      ctx.fillStyle = '#110c1e';
      ctx.fillRect(leftX - 0.5, ledY - 0.5, 4, 3);
      ctx.fillRect(rightX - 0.5, ledY - 0.5, 4, 3);

      if (!poweredOn) {
        ctx.fillStyle = '#991b1b';
        ctx.fillRect(leftX, ledY, 3, 2);
        ctx.fillRect(rightX, ledY, 3, 2);
        return;
      }

      // 活跃通道亮青玉，待命通道暖琥珀
      ctx.fillStyle = activeSide === 0 ? '#43b8a6' : '#a07234';
      ctx.fillRect(leftX, ledY, 3, 2);
      ctx.fillStyle = activeSide === 0 ? '#d8fcf4' : '#f2d896';
      ctx.fillRect(leftX, ledY, 1.5, 1);

      ctx.fillStyle = activeSide === 1 ? '#43b8a6' : '#a07234';
      ctx.fillRect(rightX, ledY, 3, 2);
      ctx.fillStyle = activeSide === 1 ? '#d8fcf4' : '#f2d896';
      ctx.fillRect(rightX, ledY, 1.5, 1);

      // 顶部滑移分流铜栓
      const gateX = activeSide === 0 ? (centerX - 5) : (centerX + 2);
      ctx.fillStyle = '#fff5b8';
      ctx.fillRect(gateX, py + 7.5, 3, 1.5);
    },
  });

  // 6) drone_hub: 旋转雷达扫描扇区弧光 + 柔和悬浮起降信标
  registerBehaviorOnce('drone_hub', {
    renderOverlay(ctx, game, info) {
      if (!ctx) return;
      const { tx, ty, px, py, centerX, elapsed, poweredOn, lowFx } = normOverlayInfo(info, game);
      if (!poweredOn) return;

      const radarX = px + 7.5;
      const radarY = py + 2.0;
      const ang = elapsed * 2.5 + tx * 0.6;
      const prevAlpha = ctx.globalAlpha;

      // 雷达扫描扇形光弧（兼容标准 Canvas2D arc 与纯软件像素画布回退）
      if (!lowFx) {
        if (typeof ctx.beginPath === 'function' && typeof ctx.arc === 'function' && typeof ctx.fill === 'function') {
          ctx.globalAlpha = prevAlpha * 0.24;
          ctx.fillStyle = '#8ee8d8';
          ctx.beginPath();
          if (typeof ctx.moveTo === 'function') ctx.moveTo(radarX, radarY);
          ctx.arc(radarX, radarY, 9.5, ang - 0.36, ang + 0.36);
          if (typeof ctx.closePath === 'function') ctx.closePath();
          ctx.fill();
          ctx.globalAlpha = prevAlpha;
        } else {
          ctx.globalAlpha = prevAlpha * 0.35;
          ctx.fillStyle = '#8ee8d8';
          for (let r = 2; r <= 8; r += 2) {
            ctx.fillRect(radarX + Math.cos(ang) * r - 0.5, radarY + Math.sin(ang) * r - 0.5, 1.5, 1.5);
          }
          ctx.globalAlpha = prevAlpha;
        }
      }

      // 雷达旋转馈源指针
      const tipX = radarX + Math.cos(ang) * 4.5;
      const tipY = radarY + Math.sin(ang) * 3.2;
      fillPixelArmSegment(ctx, radarX, radarY, tipX, tipY, 1.0, '#1e2234', '#f2d896', '#ffffff');

      // 柔和上下浮动的青玉起降引导信标
      const bob = Math.sin(elapsed * 3.6 + ty * 0.8) * 1.6;
      const bx = centerX + 1;
      const by = Math.round((py + 8.5 + bob) * 2) * 0.5;
      ctx.fillStyle = '#227c7a';
      ctx.fillRect(bx - 1.5, by - 1.5, 3, 3);
      ctx.fillStyle = '#d8fcf4';
      ctx.fillRect(bx - 1, by - 1, 2, 2);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(bx - 0.5, by - 0.5, 1, 1);
    },
  });
}
