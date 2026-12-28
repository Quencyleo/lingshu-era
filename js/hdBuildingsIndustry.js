// 《灵枢纪元》2x Hi-Bit (hdScale=2) 重工立体自动化产线、城防要塞建筑与实时机械动效层
// 仅依赖像素绘制、独立机械图集和行为注册表，模拟状态由渲染入口传入。
// 光照与接地规范：统一左上天光 (-0.6, -0.7)，建筑接地留白 botPad ∈ [1..4]，多帧底座零漂移，自发光严格控制在 4 帧以内

import { PALETTES, MAT, ramp, makeHdSprite } from './pixelKernel.js';
import * as CoreRegistry from './coreRegistry.js';
import { box as plate, rivet, stroke as rail, face as cut } from './pixelCraft.js';
import { registerMachineArt, drawOutputVent, drawSplitter, drawReceived } from './machineArt.js';

const IRON = ramp('#4d5b6e', { warm: '#cad8e8', cool: '#151a28', contrast: 1.08 });
const SLATE = ramp('#3b4556', { warm: '#9eb0c4', cool: '#121522', contrast: 1.06 });
const OBSIDIAN = ramp('#2f3146', { warm: '#8c92b5', cool: '#100d1e', contrast: 1.12 });
const COPPER = ramp('#b56535', { warm: '#ffd9a8', cool: '#381916', contrast: 1.08 });
const OAK = ramp('#7c4e2b', { warm: '#e8bd88', cool: '#2a1612', contrast: 1.05 });
const DARK_WOOD = ramp('#563520', { warm: '#c48f60', cool: '#1f100e', contrast: 1.05 });
const PLASTER = ramp('#cfc7b6', { warm: '#fff6e4', cool: '#5e5854', contrast: 0.92 });
const ROOF_SLATE = ramp('#3f5860', { warm: '#9cc0c6', cool: '#16222c', contrast: 1.05 });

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
  registerWorksView(bank.buildings);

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

  // 1–6 井架、风炉、装配臂、带转角的传送链、拨盘和吸灵仓。
  registerMachineArt(bank);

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

  if (!bank.buildings.wind_gen_dormant) {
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
  }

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
  registerBehaviorOnce('collector', { renderOverlay: drawReceived });
  registerBehaviorOnce('splitter', { renderOverlay: drawSplitter });

  // 压杆、火焰和焊臂已与机架烘焙在同一张工作帧上，出口随玩家调整的方向转动。
  for (const id of ['drill','furnace','assembler']) registerBehaviorOnce(id, { renderOverlay: drawOutputVent });

  // 地脉熔冶台保留独立热流。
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

  registerBehaviorOnce('magma_smelter', { renderOverlay: renderSmelterOverlay(true) });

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

// 一格一个生产单元。白瓷漆机壳 / 深色作业面 / 琥珀色活动件 / 青色通电。
// 统一留出一圈装配缝，成排摆放时也能看清哪一格在加工。
function registerWorksView(out) {
  const shell = {hi:'#fcffef',lt:'#e3e8dc',b:'#bbc8c6',md:'#819296',dk:'#475761'};
  const iron = {hi:'#a4b6bf',lt:'#8095a1',b:'#526573',md:'#394856',dk:'#212d3b'};
  const ochre = {hi:'#ffe4a0',lt:'#f7c254',b:'#e69835',md:'#995325',dk:'#492f29'};
  const cyan = {hi:'#dcfff7',lt:'#7de7df',b:'#45bfbf',md:'#236473',dk:'#173f53'};
  const steel = MAT.METAL;
  function joint(s,x,y,r,part) {
    s.disc(x,y,r,r,iron.dk,part,steel);
    s.disc(x-1,y-1,r-1,r-1,shell.b,part,steel);
    s.disc(x-1,y-1,r-2,r-2,shell.lt,part,steel);
    s.disc(x,y,Math.max(1,r-4),Math.max(1,r-4),iron.md,part,steel);
  }
  function warning(s,x,y,n) {
    s.rect(x,y,n*7+3,5,iron.dk,7);
    for(let i=0;i<n;i++){
      const a=x+7*i;
      cut(s,[a+3,y,a+6,y,a+3,y+4,a,y+4],ochre.lt,7,steel);
    }
  }
  function pan(s,f) {
    for(const x of [6,46]) plate(s,x,52,12,9,iron,1,steel);
    plate(s,3,10,58,49,iron,2,steel);
    plate(s,3,6,58,48,shell,3,steel);
    plate(s,8,9,48,40,iron,4,steel);
    s.rect(11,12,41,34,'#253541',4);
    s.rect(13,14,39,32,'#384854',4);
    for(const x of [6,57])for(const y of [10,48])rivet(s,x,y,iron,5);
    plate(s,17,51,30,8,iron,5,steel);
    s.rect(21,53,13,2,iron.dk,6);
    s.rect(21,53,f>0?4+f*2:2,2,f>0?cyan.lt:iron.lt,6,steel);
    s.rect(39,53,4,2,f?cyan.hi:ochre.b,6,steel);
    warning(s,6,52,1);warning(s,48,52,1);
  }
  function robot(s,f){
    pan(s,f);
    for (const x of [13,45]) {
      plate(s,x,15,5,29,iron,8,steel);
      s.rect(x+1,16,1,24,shell.b,8);
    }
    for(const y of [23,34])plate(s,20,y,22,4,iron,9,steel);
    plate(s,23,26,17,10,iron,10,steel);
    plate(s,27,26,10,8,cyan,11,steel);
    plate(s,6,33,13,14,iron,12,steel);
    joint(s,13,39,7,13);
    const x=[19,18,23,29,21][f],y=[17,15,16,19,17][f];
    const tip=[34,37,35,31,31][f],end=[23,22,26,28,25][f];
    function arm(points,part,p){
      rail(s,points,iron.dk,10,part,steel);
      rail(s,points,p.md,8,part,steel);
      rail(s,points,p.b,6,part,steel);
      rail(s,points.map(v=>v-1),p.lt,3,part,steel);
    }
    arm([13,38,x,y],14,ochre);
    arm([x,y,tip,end],15,shell);
    joint(s,x,y,6,16);
    joint(s,tip,end,4,17);
    rail(s,[tip-3,end+2,tip-5,end+6,tip-1,end+8],ochre.lt,2,18,steel);
    if(f===3)s.disc(32,34,2,2,cyan.hi,19,MAT.SPARKLE);
    plate(s,40,4,16,10,shell,20,steel);
    for(let i=0;i<4;i++)s.rect(43+i*3,6,1,5,iron.md,20);
  }
  function lab(s,f){
    pan(s,f);
    for(const x of [12,29,46])plate(s,x,7,6,14,iron,8,steel);
    plate(s,7,3,50,18,shell,9,steel);
    s.rect(10,6,43,11,cyan.dk,10);
    for(let i=0;i<12;i++){
      const h=1+Math.round(5*(.5+.5*Math.sin(i*1.6+f)));
      s.rect(13+i*2,15-h,1,h,f?cyan.lt:cyan.b,11,steel);
    }
    for(let i=0;i<3;i++)s.rect(41,8+i*3,[9,6,8][i],1,cyan.b,11);
    plate(s,11,21,41,6,shell,12,steel);
    plate(s,16,31,22,12,shell,13,steel);
    for(let k=0;k<3;k++)for(let j=0;j<6;j++)s.rect(18+j*3,33+k*3,2,2,iron.b,14);
    plate(s,40,30,9,12,iron,14,steel);
    s.disc(44,34,3,3,cyan.b,15,steel);s.px(43,33,cyan.hi,15,steel);
    plate(s,5,36,9,11,ochre,16,steel);
    s.rect(7,37,4,4,shell.lt,16);
  }
  function drone(s,f){
    pan(s,f);
    s.disc(32,28,20,17,iron.dk,8);
    s.disc(32,28,18,15,f?cyan.b:iron.lt,8);
    s.disc(32,28,16,13,iron.md,8);
    for(const a of [0,1,2,3]){
      const radians=a*Math.PI/2+f*.35;
      const x=32+Math.round(Math.cos(radians)*18),y=28+Math.round(Math.sin(radians)*15);
      s.disc(x,y,2,2,shell.hi,9,steel);
    }
    for(const i of [-1,1])for(const j of [-1,1]){
      const x=32+i*10,y=28+j*8;
      rail(s,[32,28,x,y],shell.b,3,10,steel);
      joint(s,x,y,5,11);
    }
    plate(s,26,20,13,16,shell,12,steel);
    plate(s,28,22,9,7,cyan,13,steel);
    s.rect(29,31,6,2,ochre.b,14,steel);
    warning(s,7,6,2);warning(s,40,6,2);
  }
  function kiln(s,f){
    pan(s,f);
    for(const x of [10,41]){
      plate(s,x,4,13,12,iron,8,steel);
      for(let j=0;j<3;j++)s.rect(x+2,6+j*3,8,1,iron.dk,9);
    }
    plate(s,9,16,46,29,iron,10,steel);
    plate(s,12,14,40,28,shell,11,steel);
    s.rect(16,19,31,18,'#472d30',12);
    s.rect(18,21,27,13,f?'#db5124':'#6e4637',12);
    for(let i=0;i<7;i++){
      const h=f?5+((i*5+f*3)%7):3;
      s.rect(19+i*4,34-h,2,h,f?'#ffb032':'#a35b34',13);
      if(f)s.rect(19+i*4,30,2,4,'#ffe58d',13,MAT.SPARKLE);
    }
    warning(s,17,41,4);
    for(const x of [5,53])for(let i=0;i<3;i++)plate(s,x,20+i*7,6,5,ochre,14,steel);
  }
  function drill(s,f){
    pan(s,f);
    s.disc(32,37,16,10,iron.dk,8);
    s.disc(32,38,11,6,'#101e26',8);
    for(const x of [12,46]){
      plate(s,x,10,6,33,shell,9,steel);
      plate(s,x-2,34,10,10,ochre,10,steel);
    }
    const d=[0,1,4,7,3][f];
    cut(s,[24,18+d,40,18+d,35,33+d,31,38+d,27,32+d],iron.lt,11,steel);
    for(let i=0;i<4;i++)rail(s,[24+i,23+i*3+d,39-i,20+i*3+d],iron.dk,2,12,steel);
    plate(s,14,6+d,36,15,iron,13,steel);
    plate(s,21,4+d,22,15,ochre,14,steel);
    for(let x=24;x<39;x+=4)s.rect(x,7+d,2,8,iron.md,14);
    warning(s,19,46,3);
  }
  // 核心和炉膛共用检修底盘，轮廓不同：环形磁阱 / 横向电极和两侧感应线圈。
  function torus(s,f){
    pan(s,f);
    for(const x of [7,46])for(const y of [7,38]){
      plate(s,x,y,11,12,shell,8,steel);
      rivet(s,x+5,y+5,iron,9);
    }
    for(const [r,p] of [[24,iron.dk],[22,iron.b],[21,shell.lt],[18,shell.md],[17,iron.dk],[15,f?cyan.b:iron.b],[13,cyan.dk]])
      s.disc(32,28,r,r-2,p,10,steel);
    for(let j=0;j<8;j++){
      const a=j*Math.PI/4, x=32+Math.round(19*Math.cos(a)),y=28+Math.round(17*Math.sin(a));
      const lateral=(j&2)===0;
      plate(s,x-3,y-3,lateral?8:7,lateral?7:8,j%2?iron:shell,11,steel);
      s.rect(x-1,y-1,3,2,j%2?ochre.lt:iron.b,12,steel);
      const b=a+f*Math.PI/16;
      if(f)s.disc(32+Math.round(14*Math.cos(b)),28+Math.round(12*Math.sin(b)),1,1,cyan.hi,12);
    }
    s.disc(32,28,10,10,iron.dk,13);
    s.disc(32,27,9,9,f?'#198cb5':iron.b,14);
    s.disc(31,26,8,8,f?'#3ccbe2':iron.lt,14);
    s.disc(30,25,6,6,f?'#8bf5ff':shell.b,14);
    s.disc(29,24,4,3,f?cyan.hi:shell.lt,14);
    s.rect(26,21,4,2,shell.hi,14,MAT.SPARKLE);
    warning(s,5,4,2);warning(s,42,4,2);
  }
  function induction(s,f,hot=false){
    const p=hot?ochre:cyan;
    pan(s,f);
    plate(s,6,5,52,13,shell,8,steel);
    for(const x of [10,43]){
      plate(s,x,4,11,45,iron,9,steel);
      for(let j=0;j<5;j++){
        plate(s,x-1,12+j*6,13,6,ochre,10,steel);
        s.rect(x+2,13+j*6,3,2,ochre.hi,10);
      }
    }
    plate(s,21,5,22,44,iron,11,steel);
    s.rect(24,12,16,29,iron.dk,11);
    for(const y of [8,36]){
      plate(s,22,y,20,11,shell,12,steel);
      for(let j=0;j<4;j++)s.rect(25+j*4,y+1,2,6,iron.md,12);
    }
    for(const y of [17,34])s.rect(26,y,12,3,p.b,13,steel);
    s.rect(26,20,12,14,hot?'#7d3925':cyan.dk,14);
    for(let i=0;i<6;i++){
      const d=(f?Math.round(2*Math.cos(i*1.3+f*1.57)):0);
      s.rect(26+2*i,24+d,2,6,f?p.lt:p.md,14);
      if(f)s.rect(26+2*i,26+d,2,2,p.hi,14,MAT.SPARKLE);
    }
    warning(s,20,4,3);
    for(const x of [9,48])plate(s,x,43,7,6,shell,15,steel);
  }
  function solar(s){
    plate(s,9,38,46,23,iron,1,steel);
    plate(s,4,7,56,46,shell,2,steel);
    for(let i=0;i<3;i++)for(let j=0;j<4;j++){
      const x=7+j*13,y=10+i*13;
      s.rect(x,y,12,12,'#193955',3);
      s.rect(x,y,11,11,j<2?'#3264a2':'#295284',3);
      for(let k=1;k<11;k+=3)s.rect(x,y+k,11,1,'#4984bc',3);
      s.rect(x+4,y,1,11,'#77acc4',3);s.rect(x+5,y,1,11,'#517fa8',3);
    }
    plate(s,24,51,16,7,iron,4,steel);s.rect(27,53,8,1,cyan.lt,5);
  }
  for(const [id,paint] of Object.entries({
    assembler:robot, hi_tech_research_bench:lab, drone_hub:drone, furnace:kiln, drill, solar_bagua:solar,
    spirit_reactor:torus, resonance_furnace:induction, resonance_furnace_overclock:(s,f)=>induction(s,f,true)
  })){
    for(let f=0;f<=(paint===solar?0:4);f++)out['light_'+id+'_'+f]=mkBuilding(64,64,s=>paint(s,f));
  }
}
