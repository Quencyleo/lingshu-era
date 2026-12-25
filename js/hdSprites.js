// 《灵枢纪元》v6.0.0 Milestone 2B —— 2x 高密像素（64×64 ~ 128×152）2.5D 立体建筑、动态自动化、分层林木与植物级作物引擎
// 彻底终结“格子上贴张纸”与放大模糊感：
//   · 所有立式机械与房屋采用 64×88 / 64×96 / 128×152 离屏高密画布，带 drawW / drawH 向上自然探出格子顶部 12~18px！
//   · 自动化机械（传送带/分流器/矿脉钻机/高炉/自动装配机/反应堆/巨仓）具备立体石基座、铆钉铁架、往复钻头、喷火炉膛、焊接机械臂！
//   · 林木采用 96×128（世界尺寸 48×64）盘根树干 + 5 层体积树冠明暗团簇；全作物采用 64×72 四阶段真实植物形态！

import { CROPS } from './config.js';
import { PALETTES, MAT, ramp, makeHdSprite, applySelOutRGBA } from './pixelKernel.js';

function makeHdCanvas(pxW, pxH, drawW, drawH, drawFn) {
  const c = document.createElement('canvas');
  c.width = pxW;
  c.height = pxH;
  c.drawW = drawW;
  c.drawH = drawH;
  c.hdScale = pxW / Math.max(1, drawW);
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = false;
  drawFn(ctx, pxW, pxH);
  // 全边界 0..w-1, 0..h-1 色相偏移选色描边（Hue-Shifted Sel-Out，复用静态 SNAP_U32 零 GC）
  const img = ctx.getImageData(0, 0, pxW, pxH);
  applySelOutRGBA(img.data, pxW, pxH);
  ctx.putImageData(img, 0, 0);
  c._emissiveCanvas = null;
  return c;
}

function r(ctx, x, y, w, h, col) {
  if (!col || w <= 0 || h <= 0) return;
  ctx.fillStyle = col;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

function disc(ctx, cx, cy, rx, ry, col) {
  if (!col) return;
  ctx.fillStyle = col;
  for (let dy = -Math.ceil(ry); dy <= Math.ceil(ry); dy++) {
    for (let dx = -Math.ceil(rx); dx <= Math.ceil(rx); dx++) {
      if ((dx * dx) / (rx * rx + 0.01) + (dy * dy) / (ry * ry + 0.01) <= 1) {
        ctx.fillRect(Math.round(cx + dx), Math.round(cy + dy), 1, 1);
      }
    }
  }
}

function hexMix(a, b, t) {
  const pa = String(a || '#66aa66').replace('#', '');
  const pb = String(b || '#000000').replace('#', '');
  const fa = pa.length === 3 ? pa.split('').map(c => c + c).join('') : pa;
  const fb = pb.length === 3 ? pb.split('').map(c => c + c).join('') : pb;
  const ch = (s, i) => parseInt(s.slice(i, i + 2), 16) || 0;
  const cl = v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${cl(ch(fa, 0) + (ch(fb, 0) - ch(fa, 0)) * t)}${cl(ch(fa, 2) + (ch(fb, 2) - ch(fa, 2)) * t)}${cl(ch(fa, 4) + (ch(fb, 4) - ch(fa, 4)) * t)}`;
}

// 通用 2.5D 重工青石+玄铁底座（带倒角高光与四角铆钉）
function drawPlinth64(ctx, topY, w = 52, h = 14) {
  const x0 = Math.round((64 - w) / 2);
  r(ctx, x0, topY, w, h, '#272c35');
  r(ctx, x0 + 2, topY + 1, w - 4, 3, '#64748b');
  r(ctx, x0 + 2, topY + 4, w - 4, h - 6, '#3f4754');
  r(ctx, x0 + 2, topY + h - 3, w - 4, 2, '#181c22');
  // 四角青铜锚栓
  for (const bx of [x0 + 4, x0 + w - 7]) {
    r(ctx, bx, topY + 2, 3, 3, '#d97706');
    r(ctx, bx, topY + 2, 2, 1, '#fde68a');
    r(ctx, bx, topY + h - 6, 3, 3, '#92400e');
  }
}

export function registerHdSprites(bank) {
  if (!bank || typeof document === 'undefined') return;

  // =========================================================================
  // 1. 立体动态自动化机械（彻底告别平面纸片！）
  // =========================================================================

  // 1A) 64×64 -> 32×32 重工立体护栏传送带（4 方向 × 4 帧平滑滚动辊筒 + 铆钉高边梁 + 灵纹导轨）
  // dir: 0=上, 1=右, 2=下, 3=左
  for (let dir = 0; dir < 4; dir++) {
    const horiz = dir === 1 || dir === 3;
    const sign = (dir === 1 || dir === 2) ? 1 : -1;
    for (let f = 0; f < 4; f++) {
      const c = document.createElement('canvas');
      c.width = 64; c.height = 64; c.drawW = 32; c.drawH = 32;
      const ctx = c.getContext('2d');
      ctx.imageSmoothingEnabled = false;

      if (horiz) {
        // 上下立体铸铁高护栏（带受光顶面、立面厚度与青铜铆钉）
        r(ctx, 0, 4, 64, 11, '#1e242d');
        r(ctx, 0, 5, 64, 4, '#64748b');
        r(ctx, 0, 9, 64, 4, '#334155');
        r(ctx, 0, 49, 64, 11, '#1e242d');
        r(ctx, 0, 50, 64, 4, '#64748b');
        r(ctx, 0, 54, 64, 5, '#27303d');
        // 灵能青玉导流嵌线
        r(ctx, 0, 13, 64, 2, '#14b8a6');
        r(ctx, 0, 49, 64, 2, '#14b8a6');
        for (let rx = 6; rx < 64; rx += 16) {
          r(ctx, rx, 6, 3, 2, '#eab308');
          r(ctx, rx, 51, 3, 2, '#eab308');
        }
        // 深凹橡胶/精铁履带槽底
        r(ctx, 0, 15, 64, 34, '#14181f');
        r(ctx, 0, 17, 64, 30, '#222934');
        // 4帧动态滚动履带防滑横条 + 方向V型金纹
        const phase = ((f * 4 * sign) % 16 + 16) % 16;
        for (let gx = phase - 16; gx < 68; gx += 16) {
          r(ctx, gx, 18, 5, 28, '#394454');
          r(ctx, gx + 1, 18, 2, 28, '#526075');
          // 醒目V型铜箭头
          const tip = sign > 0 ? gx + 8 : gx - 3;
          r(ctx, tip, 29, 4, 6, '#d97706');
          r(ctx, tip - sign * 3, 24, 3, 5, '#b45309');
          r(ctx, tip - sign * 3, 35, 3, 5, '#b45309');
          r(ctx, tip + (sign > 0 ? 2 : 0), 30, 2, 4, '#fde68a');
        }
      } else {
        // 左右立体铸铁高护栏
        r(ctx, 4, 0, 11, 64, '#1e242d');
        r(ctx, 5, 0, 4, 64, '#64748b');
        r(ctx, 9, 0, 4, 64, '#334155');
        r(ctx, 49, 0, 11, 64, '#1e242d');
        r(ctx, 50, 0, 4, 64, '#64748b');
        r(ctx, 54, 0, 5, 64, '#27303d');
        r(ctx, 13, 0, 2, 64, '#14b8a6');
        r(ctx, 49, 0, 2, 64, '#14b8a6');
        for (let ry = 6; ry < 64; ry += 16) {
          r(ctx, 6, ry, 2, 3, '#eab308');
          r(ctx, 51, ry, 2, 3, '#eab308');
        }
        r(ctx, 15, 0, 34, 64, '#14181f');
        r(ctx, 17, 0, 30, 64, '#222934');
        const phase = ((f * 4 * sign) % 16 + 16) % 16;
        for (let gy = phase - 16; gy < 68; gy += 16) {
          r(ctx, 18, gy, 28, 5, '#394454');
          r(ctx, 18, gy + 1, 28, 2, '#526075');
          const tip = sign > 0 ? gy + 8 : gy - 3;
          r(ctx, 29, tip, 6, 4, '#d97706');
          r(ctx, 24, tip - sign * 3, 5, 3, '#b45309');
          r(ctx, 35, tip - sign * 3, 5, 3, '#b45309');
          r(ctx, 30, tip + (sign > 0 ? 2 : 0), 4, 2, '#fde68a');
        }
      }
      bank.buildings[`belt_${dir}_${f}`] = c;
    }
  }

  // 1B) 64×78 -> 32×39 立体机械分流闸门楼 (splitter_0..1)
  for (let f = 0; f < 2; f++) {
    bank.buildings[`splitter_${f}`] = makeHdCanvas(64, 78, 32, 39, (ctx) => {
      drawPlinth64(ctx, 60, 56, 15);
      // 立体钢壳分流机箱（带正面双拱形出料洞口 + 顶盖斜坡）
      r(ctx, 7, 22, 50, 40, '#27303f');
      r(ctx, 9, 24, 46, 36, '#3b475c');
      // 顶部 2.5D 斜盖与黄铜边条
      r(ctx, 6, 14, 52, 12, '#4b5a73');
      r(ctx, 8, 15, 48, 5, '#7c8da8');
      r(ctx, 6, 25, 52, 3, '#b45309');
      r(ctx, 8, 25, 48, 1, '#fbbf24');
      // 左右双分流出料黑洞门 + 摆动拨杆
      r(ctx, 12, 42, 16, 16, '#0f131a');
      r(ctx, 36, 42, 16, 16, '#0f131a');
      r(ctx, 12, 40, 16, 3, '#94a3b8');
      r(ctx, 36, 40, 16, 3, '#94a3b8');
      // 顶部摆动青铜分流摆臂与双状态指示灯
      disc(ctx, 32, 19, 8, 5, '#1e293b');
      disc(ctx, 32, 19, 5, 3, '#d97706');
      r(ctx, f === 0 ? 18 : 38, 18, 8, 3, '#fde047');
      r(ctx, 16, 31, 6, 5, f === 0 ? '#2dd4bf' : '#334155');
      r(ctx, 42, 31, 6, 5, f === 1 ? '#2dd4bf' : '#334155');
    });
  }
  bank.buildings.splitter = bank.buildings.splitter_0;

  // 1C) 64×96 -> 32×48 高耸龙门灵能钻机 (drill_0..3 — A字重型钢木井架 + 旋转飞轮 + 4帧上下往复螺旋钨钢钻头 + 迸射矿花)
  for (let f = 0; f < 4; f++) {
    const plunge = [0, 4, 8, 3][f];
    bank.buildings[`drill_${f}`] = makeHdCanvas(64, 96, 32, 48, (ctx) => {
      drawPlinth64(ctx, 78, 54, 15);
      // 底部井口护圈与矿渣碎块
      disc(ctx, 32, 83, 15, 6, '#141820');
      disc(ctx, 32, 83, 11, 4, '#090c10');
      // 左右重型斜撑龙门井架（高耸出格顶 16px！）
      for (let y = 16; y < 78; y++) {
        const spread = Math.floor((y - 16) * 0.28);
        r(ctx, 20 - spread, y, 6, 2, '#3b4351');
        r(ctx, 21 - spread, y, 3, 2, '#64748b');
        r(ctx, 38 + spread, y, 6, 2, '#2d3440');
        r(ctx, 39 + spread, y, 3, 2, '#526075');
      }
      // 横向钢梁与交叉拉杆
      r(ctx, 14, 38, 36, 5, '#78350f');
      r(ctx, 15, 39, 34, 2, '#b45309');
      r(ctx, 10, 58, 44, 5, '#334155');
      r(ctx, 11, 59, 42, 2, '#64748b');
      // 顶部天轮机箱与旋转黄铜大齿轮
      r(ctx, 16, 8, 32, 14, '#1e293b');
      r(ctx, 18, 10, 28, 10, '#334155');
      r(ctx, 18, 10, 28, 3, '#94a3b8');
      disc(ctx, 46, 22, 8, 8, '#92400e');
      disc(ctx, 46, 22, 6, 6, '#eab308');
      // 齿轮十字辐条随帧转动
      if (f % 2 === 0) {
        r(ctx, 45, 16, 2, 12, '#78350f');
        r(ctx, 40, 21, 12, 2, '#78350f');
      } else {
        for (let d = -4; d <= 4; d++) {
          r(ctx, 46 + d, 22 + d, 2, 2, '#78350f');
          r(ctx, 46 + d, 22 - d, 2, 2, '#78350f');
        }
      }
      // 中心灵能液压缸 + 往复下砸螺旋钻杆
      r(ctx, 27, 22, 10, 20 + plunge, '#0f766e');
      r(ctx, 29, 22, 4, 20 + plunge, '#2dd4bf');
      const bitTop = 42 + plunge;
      for (let by = bitTop; by < 83; by++) {
        const taper = Math.max(2, Math.floor((85 - by) * 0.24));
        const stripe = ((by + f * 3) % 7) < 3;
        r(ctx, 32 - taper, by, taper * 2, 1, stripe ? '#cbd5e1' : '#475569');
        r(ctx, 32 - Math.max(1, taper - 2), by, 2, 1, '#ffffff');
      }
      // 钻头触底迸射火星碎石
      if (f === 1 || f === 2) {
        r(ctx, 19, 77, 3, 3, '#fde047');
        r(ctx, 43, 76, 3, 3, '#fb923c');
        r(ctx, 24, 72, 2, 2, '#38f9d7');
        r(ctx, 39, 71, 2, 2, '#fef08a');
      }
    });
  }
  bank.buildings.drill = bank.buildings.drill_0;

  // 1D) 64×96 -> 32×48 宋韵重工穹顶鼓风高炉 (furnace_0..1 — 石砌炉基 + 拱顶红砖铁箍炉身 + 熊熊烈焰炉门 + 鼓风风箱 + 冒火星高烟囱)
  for (let f = 0; f < 2; f++) {
    bank.buildings[`furnace_${f}`] = makeHdCanvas(64, 96, 32, 48, (ctx) => {
      drawPlinth64(ctx, 78, 56, 15);
      // 侧面皮革黄铜鼓风箱
      r(ctx, 4, 54, 10, 22, '#5c3a21');
      r(ctx, 5, 56, 8, 18, '#854d27');
      r(ctx, 4, 62, 10, 3, '#eab308');
      // 后侧高耸排烟砖囱
      r(ctx, 40, 6, 13, 34, '#44403c');
      r(ctx, 42, 8, 8, 30, '#57534e');
      r(ctx, 39, 6, 15, 4, '#292524');
      // 烟囱口呼吸火光与轻烟
      if (f === 1) {
        disc(ctx, 46, 4, 5, 3, '#fb923c');
        r(ctx, 44, 1, 3, 2, '#fde047');
      } else {
        disc(ctx, 46, 4, 4, 2, '#78716c');
      }
      // 主体穹顶耐火砖高炉 + 双道玄铁箍带
      disc(ctx, 30, 42, 20, 18, '#5c2b22');
      r(ctx, 10, 40, 40, 39, '#4a221b');
      r(ctx, 13, 38, 34, 39, '#6e3328');
      r(ctx, 16, 34, 12, 40, '#823d30');
      // 玄铁箍圈与铆钉
      r(ctx, 10, 43, 40, 4, '#272c35');
      r(ctx, 10, 60, 40, 4, '#272c35');
      for (let rx = 14; rx <= 44; rx += 8) {
        r(ctx, rx, 44, 2, 2, '#94a3b8');
        r(ctx, rx, 61, 2, 2, '#94a3b8');
      }
      // 正面拱形铸铁炉膛门 + 跳动熔金赤焰 + 出铁流槽
      r(ctx, 19, 50, 22, 24, '#18181b');
      disc(ctx, 30, 51, 11, 7, '#18181b');
      if (f === 1) {
        disc(ctx, 30, 61, 8, 9, '#ea580c');
        disc(ctx, 30, 63, 6, 7, '#facc15');
        disc(ctx, 30, 65, 3, 4, '#ffffff');
        // 前方铁水浇铸槽微光
        r(ctx, 27, 73, 6, 7, '#f97316');
        r(ctx, 29, 74, 2, 6, '#fef08a');
      } else {
        disc(ctx, 30, 64, 7, 6, '#9a3412');
        disc(ctx, 30, 66, 4, 4, '#f97316');
      }
      // 炉门铁栅栏
      for (let gx = 23; gx <= 36; gx += 4) {
        r(ctx, gx, 54, 2, 18, '#27272a');
      }
    });
  }
  bank.buildings.furnace = bank.buildings.furnace_0;

  // 1E) 64×90 -> 32×45 立体龙门自动装配工坊 (assembler_0..3 — 重石工作台 + 发光阵图屏 + 双齿轮 + 4帧挥动符文焊接机械臂)
  for (let f = 0; f < 4; f++) {
    const armShift = [0, 4, 7, 3][f];
    bank.buildings[`assembler_${f}`] = makeHdCanvas(64, 90, 32, 45, (ctx) => {
      drawPlinth64(ctx, 72, 56, 15);
      // 立体深石锻造装配台面
      r(ctx, 8, 48, 48, 25, '#1e293b');
      r(ctx, 10, 50, 44, 21, '#334155');
      r(ctx, 8, 44, 48, 6, '#64748b');
      r(ctx, 10, 45, 44, 3, '#94a3b8');
      // 背面立式天工阵图显示屏与立柱
      r(ctx, 10, 14, 7, 32, '#334155');
      r(ctx, 47, 14, 7, 32, '#334155');
      r(ctx, 8, 10, 48, 7, '#475569');
      r(ctx, 10, 11, 44, 3, '#94a3b8');
      // 中央青玉蓝图光幕
      r(ctx, 19, 19, 26, 16, '#0f172a');
      r(ctx, 21, 21, 22, 12, '#0d9488');
      r(ctx, 23, 23, 18, 2, '#99f6e4');
      r(ctx, 23, 27, 12, 2, '#5eead4');
      // 台面待加工工件 + 左右摆动双机械臂
      r(ctx, 25, 42, 14, 5, '#b45309');
      r(ctx, 27, 43, 10, 3, '#fbbf24');
      // 左机械臂
      r(ctx, 13, 16, 4, 16, '#d97706');
      r(ctx, 14 + armShift, 30, 8, 4, '#f59e0b');
      r(ctx, 20 + armShift, 33, 3, 9, '#cbd5e1');
      // 右机械臂
      r(ctx, 47, 16, 4, 16, '#d97706');
      r(ctx, 42 - armShift, 30, 8, 4, '#f59e0b');
      r(ctx, 41 - armShift, 33, 3, 9, '#cbd5e1');
      // 焊接电弧闪光
      if (f === 1 || f === 2) {
        disc(ctx, 32, 42, 5, 4, '#38bdf8');
        disc(ctx, 32, 42, 2.5, 2.5, '#ffffff');
      }
      // 前面板传动双铜轮
      disc(ctx, 18, 60, 5, 5, '#b45309');
      disc(ctx, 18, 60, 3, 3, '#fbbf24');
      disc(ctx, 46, 60, 5, 5, '#b45309');
      disc(ctx, 46, 60, 3, 3, '#fbbf24');
    });
  }
  bank.buildings.assembler = bank.buildings.assembler_0;

  // 1F) 64×74 -> 32×37 高清立体杉木储物箱 (storage_chest) & 64×78 -> 32×39 吸灵储物枢纽 (collector)
  bank.buildings.storage_chest = makeHdCanvas(64, 74, 32, 37, (ctx) => {
    drawPlinth64(ctx, 58, 52, 13);
    // 杉木厚箱身与横板木纹
    r(ctx, 9, 31, 46, 28, '#5c3419');
    r(ctx, 11, 33, 42, 24, '#8c522a');
    r(ctx, 11, 39, 42, 2, '#5c3419');
    r(ctx, 11, 46, 42, 2, '#5c3419');
    r(ctx, 11, 52, 42, 2, '#5c3419');
    // 立体弧顶木箱盖
    r(ctx, 8, 17, 48, 14, '#734220');
    r(ctx, 10, 19, 44, 9, '#b57340');
    r(ctx, 12, 20, 40, 4, '#d4945e');
    // 双道乌铁包边带与铆钉
    for (const bx of [15, 43]) {
      r(ctx, bx, 17, 6, 42, '#333b45');
      r(ctx, bx + 1, 18, 3, 40, '#525e6e');
      for (const by of [21, 36, 52]) r(ctx, bx + 2, by, 2, 2, '#cbd5e1');
    }
    r(ctx, 8, 31, 48, 2, '#1f1209');
    // 中央鎏金大锁牌
    r(ctx, 27, 27, 10, 11, '#92400e');
    r(ctx, 28, 28, 8, 9, '#eab308');
    r(ctx, 29, 29, 6, 3, '#fef08a');
    r(ctx, 31, 32, 2, 4, '#271709');
  });

  bank.buildings.collector = makeHdCanvas(64, 78, 32, 39, (ctx) => {
    drawPlinth64(ctx, 62, 54, 13);
    r(ctx, 9, 24, 46, 39, '#5b371c');
    r(ctx, 11, 26, 42, 35, '#8a552e');
    r(ctx, 8, 15, 48, 11, '#334155');
    r(ctx, 10, 16, 44, 5, '#64748b');
    // 四角包金与中央青玉吸灵漏斗涡心
    for (const [cx0, cy0] of [[9, 24], [49, 24], [9, 57], [49, 57]]) {
      r(ctx, cx0, cy0, 6, 6, '#d97706');
      r(ctx, cx0 + 1, cy0 + 1, 4, 2, '#fde68a');
    }
    disc(ctx, 32, 43, 12, 12, '#0f172a');
    disc(ctx, 32, 43, 9, 9, '#0d9488');
    disc(ctx, 32, 43, 5, 5, '#5eead4');
    disc(ctx, 30, 41, 2, 2, '#ffffff');
  });

  // 1G) 128×152 -> 64×76 (2×2 多格) 宋韵飞檐宗门巨仓 (grand_warehouse — 青石高台、朱漆木柱、重檐青瓦、敞门可见货箱粮袋与暖灯！)
  bank.buildings.grand_warehouse = makeHdCanvas(128, 152, 64, 76, (ctx) => {
    // 宽阔青石须弥台基 + 正面三级石阶
    r(ctx, 6, 120, 116, 26, '#3f464d');
    r(ctx, 8, 122, 112, 5, '#828c94');
    r(ctx, 8, 127, 112, 16, '#576069');
    r(ctx, 48, 126, 32, 20, '#6e7780');
    for (let sy = 128; sy <= 142; sy += 5) r(ctx, 50, sy, 28, 3, '#9aa3ab');

    // 白粉厚墙与四根宋制朱砂立柱
    r(ctx, 14, 66, 100, 56, '#cfc8ba');
    r(ctx, 16, 68, 96, 52, '#e3ddd0');
    for (const px0 of [16, 40, 82, 106]) {
      r(ctx, px0, 64, 6, 58, '#6e211f');
      r(ctx, px0 + 1, 64, 3, 58, '#96302d');
    }

    // 中央双开大仓门（半敞露出内部堆积如山的木箱、麻袋与铜锭！）
    r(ctx, 47, 74, 34, 48, '#1c1512');
    // 仓内木箱与粮袋细节
    r(ctx, 50, 98, 13, 13, '#9a5b25');
    r(ctx, 51, 99, 11, 4, '#d4945e');
    r(ctx, 64, 101, 13, 11, '#b59e7a');
    r(ctx, 56, 87, 14, 12, '#b45309');
    r(ctx, 58, 88, 10, 4, '#fbbf24');
    // 左右厚木门扇 + 鎏金门钉
    r(ctx, 46, 74, 8, 48, '#5c3419');
    r(ctx, 74, 74, 8, 48, '#5c3419');
    for (let dy = 80; dy <= 112; dy += 8) {
      r(ctx, 50, dy, 2, 2, '#facc15');
      r(ctx, 76, dy, 2, 2, '#facc15');
    }
    // 两侧透气木格花窗 + 檐下双暖灯笼
    for (const wx of [24, 90]) {
      r(ctx, wx, 80, 12, 16, '#4a3222');
      r(ctx, wx + 2, 82, 8, 12, '#d99b52');
      r(ctx, wx + 5, 82, 2, 12, '#4a3222');
      r(ctx, wx + 2, 87, 8, 2, '#4a3222');
    }
    for (const lx of [37, 91]) {
      r(ctx, lx, 68, 5, 7, '#dc2626');
      r(ctx, lx + 1, 69, 3, 5, '#fde047');
    }

    // 宏伟宋韵歇山青绿琉璃瓦大屋顶（带纵向瓦垄、正脊吻兽与飞檐翘角！）
    for (let ry = 0; ry < 46; ry++) {
      const expand = Math.floor(ry * 0.72);
      const w = 64 + expand * 2;
      const x0 = 64 - Math.floor(w / 2);
      const y = 22 + ry;
      const baseCol = ry < 6 ? '#2d3b3e' : (ry % 6 === 0 ? '#364f52' : '#46696c');
      r(ctx, x0, y, w, 1, baseCol);
      // 纵向筒瓦纹理
      for (let tx = x0 + 4; tx < x0 + w - 4; tx += 7) {
        r(ctx, tx, y, 3, 1, '#5c8588');
      }
    }
    // 正脊与两端鸱吻翘角 + 牌匾「万象巨仓」金匾
    r(ctx, 28, 18, 72, 6, '#273336');
    r(ctx, 30, 19, 68, 3, '#c8a464');
    r(ctx, 24, 14, 5, 8, '#d4a652');
    r(ctx, 99, 14, 5, 8, '#d4a652');
    r(ctx, 50, 58, 28, 10, '#1e1b18');
    r(ctx, 52, 60, 24, 6, '#d4a652');
  });

  // 1H) 64×90 -> 32×45 宋韵白墙青瓦弟子居 (bed_house) & 64×88 -> 32×44 三足青铜丹鼎炉 (alchemy_stove)
  bank.buildings.bed_house = makeHdCanvas(64, 90, 32, 45, (ctx) => {
    r(ctx, 6, 72, 52, 15, '#4b5259');
    r(ctx, 8, 73, 48, 3, '#88929b');
    // 白粉山墙 + 檀木柱框 + 暖光纸格窗
    r(ctx, 10, 40, 44, 33, '#dfd9cc');
    r(ctx, 10, 40, 4, 33, '#5c3a21');
    r(ctx, 50, 40, 4, 33, '#5c3a21');
    r(ctx, 26, 48, 12, 25, '#6b3e23');
    r(ctx, 28, 50, 8, 21, '#8c5230');
    // 暖黄窗棂透光
    r(ctx, 15, 49, 9, 11, '#5c3a21');
    r(ctx, 16, 50, 7, 9, '#f59e0b');
    r(ctx, 17, 51, 5, 7, '#fef08a');
    r(ctx, 40, 49, 9, 11, '#5c3a21');
    r(ctx, 41, 50, 7, 9, '#f59e0b');
    r(ctx, 42, 51, 5, 7, '#fef08a');
    // 立体青瓦坡顶与飞檐
    for (let ry = 0; ry < 26; ry++) {
      const w = 32 + Math.floor(ry * 1.15);
      const x0 = 32 - Math.floor(w / 2);
      const y = 16 + ry;
      r(ctx, x0, y, w, 1, ry % 5 === 0 ? '#32454a' : '#48636a');
      for (let tx = x0 + 3; tx < x0 + w - 3; tx += 6) r(ctx, tx, y, 2, 1, '#62838c');
    }
    r(ctx, 15, 13, 34, 4, '#273538');
    r(ctx, 17, 14, 30, 2, '#c8a464');
  });

  bank.buildings.alchemy_stove = makeHdCanvas(64, 88, 32, 44, (ctx) => {
    drawPlinth64(ctx, 70, 50, 14);
    // 底部八卦丹火炭盆
    disc(ctx, 32, 70, 15, 5, '#451a03');
    disc(ctx, 32, 70, 10, 3.5, '#f97316');
    disc(ctx, 32, 70, 5, 2, '#fef08a');
    // 三足青铜丹鼎：鼎足 + 浑圆鼎腹 + 双龙耳 + 宝珠鼎盖
    r(ctx, 16, 56, 5, 15, '#2b4c47');
    r(ctx, 43, 56, 5, 15, '#2b4c47');
    r(ctx, 30, 59, 5, 14, '#1f3834');
    // 双耳
    r(ctx, 8, 30, 7, 16, '#3b6e67');
    r(ctx, 10, 33, 3, 10, '#14181f');
    r(ctx, 49, 30, 7, 16, '#3b6e67');
    r(ctx, 51, 33, 3, 10, '#14181f');
    // 鼎腹与饕餮金纹
    disc(ctx, 32, 44, 18, 17, '#2d5953');
    disc(ctx, 30, 42, 14, 13, '#3f7a72');
    r(ctx, 15, 42, 34, 4, '#c8a464');
    r(ctx, 17, 43, 30, 2, '#fde68a');
    // 炉膛丹火灵窗
    disc(ctx, 32, 50, 5, 5, '#18181b');
    disc(ctx, 32, 50, 3.5, 3.5, '#fb923c');
    r(ctx, 31, 49, 2, 2, '#ffffff');
    // 鼎盖与紫翠丹气
    disc(ctx, 32, 26, 13, 5, '#3b6e67');
    disc(ctx, 32, 20, 4, 4, '#eab308');
    disc(ctx, 29, 11, 3, 3, '#c084fc');
    disc(ctx, 35, 7, 2.5, 2.5, '#5eead4');
  });

  // 1I) 64×78 -> 32×39 八卦晶硅光伏阵 (solar_bagua) & 64×100 -> 32×50 太虚聚变反应堆 (spirit_reactor_0..3)
  bank.buildings.solar_bagua = makeHdCanvas(64, 78, 32, 39, (ctx) => {
    drawPlinth64(ctx, 62, 48, 12);
    r(ctx, 28, 48, 8, 15, '#475569');
    // 倾斜八角深蓝单晶硅阵列板 + 银栅线与高光反光带
    for (let y = 14; y < 52; y++) {
      const cut = y < 22 ? (22 - y) : (y > 43 ? (y - 43) : 0);
      r(ctx, 7 + cut, y, 50 - cut * 2, 1, '#b45309');
      if (y >= 16 && y < 50) {
        r(ctx, 9 + cut, y, 46 - cut * 2, 1, '#1e3a8a');
      }
    }
    for (let gx = 16; gx <= 48; gx += 8) r(ctx, gx, 17, 1, 32, '#60a5fa');
    for (let gy = 22; gy <= 44; gy += 7) r(ctx, 11, gy, 42, 1, '#60a5fa');
    // 斜向镜面高光与中央太极灵核
    for (let d = 0; d < 18; d++) r(ctx, 14 + d, 18 + d, 4, 2, '#93c5fd');
    disc(ctx, 32, 33, 6, 5, '#eab308');
    disc(ctx, 32, 33, 3.5, 3, '#38f9d7');
  });

  for (let f = 0; f < 4; f++) {
    bank.buildings[`spirit_reactor_${f}`] = makeHdCanvas(64, 100, 32, 50, (ctx) => {
      drawPlinth64(ctx, 82, 56, 15);
      // 四周冷却重装护柱
      r(ctx, 10, 32, 9, 50, '#334155');
      r(ctx, 12, 34, 4, 46, '#64748b');
      r(ctx, 45, 32, 9, 50, '#334155');
      r(ctx, 47, 34, 4, 46, '#64748b');
      // 中央高能透明约束腔 + 脉动青金等离子太阳
      r(ctx, 20, 22, 24, 60, '#0f172a');
      r(ctx, 22, 24, 20, 56, '#134e4a');
      const coreR = 8 + (f % 2) * 2;
      disc(ctx, 32, 52, coreR + 2, coreR + 5, '#06b6d4');
      disc(ctx, 32, 52, coreR - 1, coreR + 1, '#5eead4');
      disc(ctx, 32, 52, 4, 6, '#ffffff');
      // 环绕磁约束金环
      const ringY = 36 + f * 8;
      r(ctx, 17, ringY, 30, 4, '#eab308');
      r(ctx, 19, ringY + 1, 26, 2, '#fef08a');
      // 顶部聚变穹冠
      disc(ctx, 32, 20, 16, 8, '#334155');
      disc(ctx, 32, 18, 11, 5, '#64748b');
      disc(ctx, 32, 15, 5, 3, '#38f9d7');
    });
  }
  bank.buildings.spirit_reactor = bank.buildings.spirit_reactor_0;

  // =========================================================================
  // 2. 96×128 -> 48×64 跨格高密体积树冠林木（盘根树干 + 5层明暗叶片簇，彻底告别模糊团块！）
  // =========================================================================
  const buildVolumetricTree = (opts) => makeHdCanvas(96, 128, 48, 64, (ctx) => {
    const { trunkBase, trunkHi, trunkDk, leafBase, leafHi, leafSun, leafShadow, blossomCol, snowTop } = opts;
    // 盘根抓地树根与主干纹理
    r(ctx, 41, 72, 14, 48, trunkDk);
    r(ctx, 43, 72, 10, 47, trunkBase);
    r(ctx, 44, 74, 4, 43, trunkHi);
    // 左右张开抓地树根
    r(ctx, 34, 114, 9, 6, trunkDk);
    r(ctx, 36, 115, 7, 4, trunkBase);
    r(ctx, 53, 114, 10, 6, trunkDk);
    r(ctx, 54, 115, 7, 4, trunkBase);
    // 分叉侧枝
    r(ctx, 31, 68, 12, 5, trunkDk);
    r(ctx, 53, 64, 12, 5, trunkBase);
    // 树皮节疤
    r(ctx, 47, 92, 3, 5, trunkDk);
    r(ctx, 44, 103, 2, 4, trunkDk);

    // 后层深暗体积底冠
    const clusters = [
      [48, 56, 33, 24],
      [27, 64, 20, 16],
      [69, 62, 20, 16],
      [34, 40, 22, 18],
      [62, 42, 21, 17],
      [48, 26, 20, 16],
    ];
    for (const [cx, cy, rx, ry] of clusters) {
      disc(ctx, cx, cy + 4, rx, ry, leafShadow);
    }
    for (const [cx, cy, rx, ry] of clusters) {
      disc(ctx, cx, cy, rx - 2, ry - 2, leafBase);
    }
    // 受光上缘高光叶片簇（刻画细密像素叶片锯齿质感！）
    for (const [cx, cy, rx, ry] of clusters) {
      disc(ctx, cx - 2, cy - 4, rx * 0.68, ry * 0.60, leafHi);
      disc(ctx, cx - 4, cy - 7, rx * 0.38, ry * 0.34, leafSun);
      // 边缘细碎像素叶片点缀
      for (let a = 0; a < 10; a++) {
        const ang = a * 0.63 + cx * 0.1;
        const lx = cx + Math.cos(ang) * (rx - 2);
        const ly = cy + Math.sin(ang) * (ry - 2);
        r(ctx, lx, ly, 3, 2, Math.sin(ang) < 0 ? leafHi : leafShadow);
      }
    }
    if (snowTop) {
      for (const [cx, cy, rx, ry] of clusters) {
        disc(ctx, cx - 1, cy - ry * 0.45, rx * 0.62, ry * 0.32, '#e2e8f0');
        disc(ctx, cx - 2, cy - ry * 0.52, rx * 0.42, ry * 0.20, '#ffffff');
      }
    }
    if (blossomCol) {
      for (let i = 0; i < 28; i++) {
        const bx = 20 + ((i * 23) % 56);
        const by = 18 + ((i * 17) % 54);
        r(ctx, bx, by, 3, 3, blossomCol);
        r(ctx, bx + 1, by, 1, 1, '#ffffff');
      }
    }
  });

  // 苍劲多层松树 (pine / frost_pine)
  const buildHdPine = (frost = false) => makeHdCanvas(92, 128, 46, 64, (ctx) => {
    r(ctx, 41, 78, 10, 44, '#3b2314');
    r(ctx, 43, 78, 6, 43, '#5c3720');
    r(ctx, 44, 80, 2, 40, '#7c4d2f');
    r(ctx, 36, 117, 7, 5, '#3b2314');
    r(ctx, 49, 117, 7, 5, '#3b2314');
    // 四层宝塔形苍松针叶冠
    const tiers = [
      [46, 82, 34, 13],
      [46, 63, 29, 13],
      [46, 45, 23, 12],
      [46, 28, 16, 12],
      [46, 15, 9, 9],
    ];
    for (const [cx, cy, rx, ry] of tiers) {
      disc(ctx, cx, cy + 3, rx, ry, frost ? '#1e3a4c' : '#17332b');
      disc(ctx, cx, cy, rx - 2, ry - 1, frost ? '#2c586e' : '#264f42');
      disc(ctx, cx - 2, cy - 3, rx * 0.68, ry * 0.58, frost ? '#48829e' : '#3a7561');
      if (frost) {
        disc(ctx, cx - 1, cy - 4, rx * 0.56, ry * 0.36, '#e2e8f0');
        disc(ctx, cx - 2, cy - 5, rx * 0.34, ry * 0.22, '#ffffff');
      } else {
        disc(ctx, cx - 3, cy - 4, rx * 0.36, ry * 0.32, '#579c80');
      }
    }
  });

  // 潇洒高节翠竹簇 (bamboo: 88×124 -> 44×62，3竿错落有致竹节+潇湘竹叶簇)
  const hdBamboo = makeHdCanvas(88, 124, 44, 62, (ctx) => {
    const stalks = [
      { x: 32, lean: -0.05, top: 22, w: 5 },
      { x: 44, lean: 0.02, top: 12, w: 6 },
      { x: 55, lean: 0.07, top: 28, w: 5 },
    ];
    for (const st of stalks) {
      for (let y = st.top; y < 118; y++) {
        const sx = Math.round(st.x + (118 - y) * st.lean);
        const isNode = (y % 13) === 0;
        if (isNode) {
          r(ctx, sx - 1, y, st.w + 2, 2, '#1f4732');
          r(ctx, sx, y - 1, st.w, 1, '#a7f3d0');
        } else {
          r(ctx, sx, y, st.w, 1, '#2d6a4f');
          r(ctx, sx + 1, y, Math.max(1, st.w - 3), 1, '#52b788');
          r(ctx, sx + 1, y, 1, 1, '#95d5b2');
        }
      }
    }
    // 错落有致的潇湘竹叶披拂羽簇
    const leafClusters = [
      [44, 18, 18, 10], [28, 30, 16, 9], [60, 34, 16, 9],
      [35, 48, 17, 9], [54, 52, 16, 8], [25, 64, 13, 7], [62, 68, 13, 7],
    ];
    for (const [cx, cy, rx, ry] of leafClusters) {
      disc(ctx, cx, cy + 2, rx, ry, '#1b4332');
      disc(ctx, cx, cy, rx - 2, ry - 1, '#40916c');
      disc(ctx, cx - 2, cy - 2, rx * 0.6, ry * 0.55, '#74c69d');
      // 细尖竹叶斜锋
      for (let k = -2; k <= 2; k++) {
        r(ctx, cx + k * 5, cy + ry - 1, 2, 5, '#2d6a4f');
        r(ctx, cx + k * 5 - 1, cy + ry + 1, 2, 4, '#52b788');
      }
    }
  });

  bank.props.pine = buildHdPine(false);
  bank.props.frost_pine = buildHdPine(true);
  bank.props.bamboo = hdBamboo;
  bank.props.tree = buildVolumetricTree({
    trunkBase: '#6b4428', trunkHi: '#8f5e3b', trunkDk: '#3d2514',
    leafShadow: '#1b3b2b', leafBase: '#2d6245', leafHi: '#498c64', leafSun: '#74b888',
  });
  bank.props.oak = bank.props.tree;
  bank.props.spirit_tree = buildVolumetricTree({
    trunkBase: '#5b4636', trunkHi: '#826752', trunkDk: '#33261d',
    leafShadow: '#133b48', leafBase: '#1d6b78', leafHi: '#2ec4b6', leafSun: '#99f6e4',
    blossomCol: '#fef08a',
  });
  bank.props.blossom_tree = buildVolumetricTree({
    trunkBase: '#593728', trunkHi: '#7d503d', trunkDk: '#361f16',
    leafShadow: '#6b2847', leafBase: '#ad4973', leafHi: '#e879a6', leafSun: '#fbcfe8',
    blossomCol: '#fff1f2',
  });

  // =========================================================================
  // 3. 64×64 -> 32×32 高清植物级四阶段灵田作物（告别色块，每株作物根茎叶穗清晰可辨！）
  // =========================================================================
  const buildBotanicalCropStages = (cropId, cDef) => {
    const mainCol = cDef?.color || '#eab308';
    const hiCol = hexMix(mainCol, '#ffffff', 0.42);
    const dkCol = hexMix(mainCol, '#1a120b', 0.42);
    const isGrain = /rice|wheat|corn|grain|oat|barley|millet/i.test(cropId) || /稻|麦|粟|黍|谷/.test(cDef?.name || '');
    const isShroomOrHerb = /lingzhi|shroom|ginseng|herb|orchid|lotus/i.test(cropId) || /芝|菇|菌|莲|参|草|兰/.test(cDef?.name || '');
    const isFiber = /cotton|hemp|flax/i.test(cropId) || /棉|麻/.test(cDef?.name || '');

    for (let st = 0; st <= 3; st++) {
      const c = makeHdCanvas(64, 64, 32, 32, (ctx) => {
        // 湿润培土小垄底座
        disc(ctx, 32, 55, 16, 4, '#3b2616');
        disc(ctx, 32, 54, 13, 3, '#543721');

        if (st === 0) {
          // 阶段 0：嫩绿双叶新芽（3簇小苗）
          for (const sx of [20, 32, 44]) {
            r(ctx, sx, 46, 2, 8, '#3f7d38');
            r(ctx, sx - 4, 44, 4, 3, '#65a30d');
            r(ctx, sx + 2, 43, 4, 3, '#84cc16');
          }
        } else if (st === 1) {
          // 阶段 1：抽茎分叶旺盛期
          for (const [sx, h] of [[19, 18], [32, 24], [45, 19]]) {
            r(ctx, sx, 54 - h, 3, h, '#2d6a4f');
            disc(ctx, sx - 5, 54 - h * 0.65, 6, 3, '#40916c');
            disc(ctx, sx + 6, 54 - h * 0.75, 6, 3, '#52b788');
            disc(ctx, sx, 54 - h, 4, 3, '#74c69d');
          }
        } else if (st === 2) {
          // 阶段 2：孕穗/含苞期（显露特征花蕾色泽）
          for (const [sx, h] of [[18, 26], [32, 32], [46, 27]]) {
            r(ctx, sx, 54 - h, 3, h, '#2d6a4f');
            disc(ctx, sx - 6, 54 - h * 0.55, 7, 3.5, '#40916c');
            disc(ctx, sx + 7, 54 - h * 0.65, 7, 3.5, '#52b788');
            disc(ctx, sx, 54 - h - 2, 5, 4, mainCol);
            r(ctx, sx - 1, 54 - h - 3, 2, 2, hiCol);
          }
        } else {
          // 阶段 3：饱满成熟期（按谷穗/灵芝莲花/棉铃/硕果四种专有植物形态精绘！）
          if (isGrain) {
            for (const [sx, h, dir] of [[17, 34, -1], [27, 38, -1], [37, 39, 1], [47, 33, 1]]) {
              r(ctx, sx, 54 - h + 8, 2, h - 8, '#4d7c0f');
              r(ctx, sx - 4, 42, 4, 2, '#65a30d');
              // 沉甸甸弯垂饱满金谷穗
              for (let k = 0; k < 6; k++) {
                const gx = sx + dir * (k * 2);
                const gy = (54 - h + 4) + Math.floor(k * k * 0.45);
                disc(ctx, gx, gy, 3.2, 2.4, dkCol);
                disc(ctx, gx, gy - 1, 2.4, 1.8, mainCol);
                r(ctx, gx - 1, gy - 1, 2, 1, hiCol);
              }
            }
          } else if (isShroomOrHerb) {
            // 层叠云纹灵芝伞盖 / 盛放晶莲花瓣
            r(ctx, 29, 34, 6, 20, '#78350f');
            disc(ctx, 22, 44, 12, 5, '#2d6a4f');
            disc(ctx, 42, 44, 12, 5, '#40916c');
            disc(ctx, 32, 28, 17, 10, dkCol);
            disc(ctx, 32, 26, 14, 8, mainCol);
            disc(ctx, 32, 24, 9, 5, hiCol);
            disc(ctx, 21, 36, 9, 5, mainCol);
            disc(ctx, 21, 35, 6, 3, hiCol);
            disc(ctx, 44, 37, 8, 5, mainCol);
            disc(ctx, 44, 36, 5, 3, hiCol);
          } else if (isFiber) {
            // 蓬松雪白/金丝饱满棉铃簇
            for (const [sx, sy] of [[20, 32], [32, 22], [44, 31], [27, 39], [39, 40]]) {
              r(ctx, sx - 1, sy + 4, 3, 54 - sy - 4, '#365314');
              disc(ctx, sx, sy, 7, 6, '#cbd5e1');
              disc(ctx, sx - 1, sy - 1, 5.5, 4.5, '#ffffff');
              r(ctx, sx - 2, sy + 4, 5, 2, '#78350f');
            }
          } else {
            // 繁茂枝叶挂满饱满灵果/瓜菜
            disc(ctx, 32, 34, 19, 14, '#1b4332');
            disc(ctx, 32, 31, 16, 12, '#2d6a4f');
            disc(ctx, 30, 28, 12, 8, '#52b788');
            for (const [fx, fy] of [[22, 33], [33, 27], [42, 35], [27, 42], [38, 43]]) {
              disc(ctx, fx, fy, 5.2, 5.2, dkCol);
              disc(ctx, fx, fy - 0.5, 4.2, 4.2, mainCol);
              r(ctx, fx - 2, fy - 2, 2, 2, hiCol);
            }
          }
        }
      });
      bank.crops[`${cropId}_${st}`] = c;
      if (st === 3 && bank.crops[`${cropId}_4`]) {
        bank.crops[`${cropId}_4`] = c;
      }
    }
  };

  for (const [cropId, cDef] of Object.entries(CROPS || {})) {
    buildBotanicalCropStages(cropId, cDef);
  }

  // =========================================================================
  // 4. v6.0.0 Milestone 6: 192×216 -> 96×108 (3×3) 地表航天与行星级立体巨构贴图
  // =========================================================================
  // 4A) 星舰建造干船坞 (surface_shipyard)：重型玄钢船坞基台 + 两侧龙门吊架 + 船坞中央清晰可见停泊在建的青金星际战舰舰体！
  for (let f = 0; f < 4; f++) {
    bank.buildings[`surface_shipyard_${f}`] = makeHdCanvas(192, 216, 96, 108, (ctx) => {
      // 3×3 厚重金属船坞甲板地基
      r(ctx, 8, 56, 176, 152, '#0f172a');
      r(ctx, 12, 60, 168, 140, '#1e293b');
      r(ctx, 12, 194, 168, 12, '#090d16');
      // 黄黑警示甲板导引边线
      for (let sx = 16; sx < 172; sx += 16) {
        r(ctx, sx, 62, 8, 4, '#eab308');
        r(ctx, sx, 190, 8, 4, '#eab308');
      }
      // 中央深凹干船坞泊槽 + 电磁支撑龙骨托架
      r(ctx, 30, 74, 132, 108, '#090e1a');
      for (let gx = 42; gx <= 146; gx += 26) {
        r(ctx, gx, 76, 6, 104, '#334155');
      }
      // 泊槽内清晰可见的流线型青金星际战舰（舰尾双推进器 + 装甲主船身 + 双翼脉冲炮 + 发光舰桥！）
      r(ctx, 34, 118, 14, 20, '#0284c7');
      r(ctx, 30, 122, 8, 12, f % 2 === 0 ? '#38f9d7' : '#ffffff');
      // 战舰双翼
      r(ctx, 64, 92, 46, 72, '#0f766e');
      r(ctx, 70, 96, 38, 64, '#14b8a6');
      // 主舰身与金色脊线
      r(ctx, 44, 110, 106, 36, '#1e293b');
      r(ctx, 48, 114, 102, 28, '#0284c7');
      r(ctx, 56, 123, 96, 10, '#67e8f9');
      r(ctx, 60, 126, 92, 4, '#facc15');
      // 锐利破空舰首
      r(ctx, 148, 120, 14, 16, '#38bdf8');
      r(ctx, 158, 124, 8, 8, '#fef08a');
      // 跨越船坞上空的双柱重型天车龙门吊架 + 移动焊接电弧火花
      r(ctx, 20, 22, 12, 168, '#475569');
      r(ctx, 22, 24, 5, 164, '#94a3b8');
      r(ctx, 160, 22, 12, 168, '#475569');
      r(ctx, 162, 24, 5, 164, '#94a3b8');
      // 顶部横梁桁架
      r(ctx, 16, 20, 160, 14, '#334155');
      r(ctx, 18, 22, 156, 5, '#eab308');
      const craneX = 56 + f * 22;
      r(ctx, craneX, 34, 16, 24, '#f59e0b');
      r(ctx, craneX + 6, 58, 4, 56, '#38f9d7');
      disc(ctx, craneX + 8, 116, 6 + (f % 2) * 3, 6, '#fef08a');
    });
  }
  bank.buildings.surface_shipyard = bank.buildings.surface_shipyard_0;

  // 4B) 天梯星港基座 (orbital_elevator_base)：八角电磁锚定基盘 + 直冲苍穹的高能轨道导引光缆塔！
  bank.buildings.orbital_elevator_base = makeHdCanvas(192, 224, 96, 112, (ctx) => {
    disc(ctx, 96, 156, 84, 52, '#0f172a');
    disc(ctx, 96, 150, 78, 46, '#334155');
    disc(ctx, 96, 146, 64, 38, '#1e293b');
    // 四角斜向电磁锚固巨臂
    for (const [ax, ay] of [[26, 118], [150, 118], [26, 174], [150, 174]]) {
      r(ctx, ax, ay, 18, 24, '#475569');
      r(ctx, ax + 3, ay + 3, 12, 6, '#eab308');
    }
    // 中央通天电磁加速井与直贯天穹的星港缆柱
    r(ctx, 74, 6, 44, 146, '#1e293b');
    r(ctx, 80, 4, 32, 146, '#334155');
    r(ctx, 88, 0, 16, 150, '#06b6d4');
    r(ctx, 92, 0, 8, 150, '#e0f2fe');
    for (let ry = 18; ry <= 130; ry += 28) {
      r(ctx, 68, ry, 56, 7, '#eab308');
      r(ctx, 72, ry + 2, 48, 3, '#fef08a');
    }
  });

  // 4C) 行星戴森受能巨阵 (planetary_dyson_relay)：在地表清晰可见的行星级金青日冕聚能天盘！
  bank.buildings.planetary_dyson_relay = makeHdCanvas(192, 216, 96, 108, (ctx) => {
    disc(ctx, 96, 148, 86, 54, '#17130a');
    disc(ctx, 96, 142, 80, 48, '#78350f');
    disc(ctx, 96, 138, 70, 42, '#eab308');
    disc(ctx, 96, 138, 56, 33, '#0f172a');
    disc(ctx, 96, 138, 38, 22, '#0284c7');
    disc(ctx, 96, 138, 20, 12, '#38f9d7');
    disc(ctx, 96, 138, 9, 6, '#ffffff');
    // 三座环抱聚能金塔与接天戴森金光束
    for (const [tx, ty] of [[28, 86], [148, 86], [88, 52]]) {
      r(ctx, tx, ty, 16, 58, '#334155');
      r(ctx, tx + 3, ty - 6, 10, 12, '#facc15');
    }
    r(ctx, 88, 0, 16, 138, 'rgba(250,204,21,0.45)');
    r(ctx, 93, 0, 6, 138, '#fef08a');
  });

  // =========================================================================
  // 5. v6.2.0 局内画风统一 2× HD 宋风生态地表、河岸桥面、开局采集物、营地建筑与山海灵兽
  //    所有贴图严格采用 64×64 / 64×68 高密画布（drawW=32），与 64×80 Q 版小人及 96×128 宋风古松
  //    保持同一套像素密度、左上天光与温和宋韵青玉色系！
  // =========================================================================
  const makeSeamlessHd64 = (drawFn) => {
    const c = document.createElement('canvas');
    c.width = 64;
    c.height = 64;
    c.drawW = 32;
    c.drawH = 32;
    c.hdScale = 2;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    drawFn(ctx, 64, 64);
    return c;
  };
  const pxHash = (x, y, s = 0) => {
    let n = Math.imul(x + 37, 374761393) + Math.imul(y + 17, 668265263) + Math.imul(s + 13, 1442695041);
    n = (n ^ (n >>> 13)) >>> 0;
    n = Math.imul(n, 1274126177) >>> 0;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  };
  const strokeLine = (ctx, x0, y0, x1, y1, col, w = 2) => {
    const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
    ctx.fillStyle = col;
    const off = Math.floor(w / 2);
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      ctx.fillRect(Math.round(x0 + (x1 - x0) * t) - off, Math.round(y0 + (y1 - y0) * t) - off, w, w);
    }
  };

  // -------------------------------------------------------------------------
  // 5A) 64×64 无接缝宋韵青玉草甸 (grass_0..7)、2.5D 杉木浮桥 (bridge) 与弧形鹅卵石河岸/浪沫
  // -------------------------------------------------------------------------
  if (bank.tiles) {
    const G_BASE = '#517a54';
    const G_SUB  = '#4a714d';
    const G_DEEP = '#416544';
    const G_MID  = '#5a855b';
    const G_HI   = '#6c986a';
    const G_TIP  = '#85b07e';
    const G_ROOT = '#3a5a3d';

    for (let v = 0; v < 8; v++) {
      bank.tiles[`grass_${v}`] = makeSeamlessHd64((ctx) => {
        r(ctx, 0, 0, 64, 64, G_BASE);
        // 柔和有机微苔藓/草坡缓变斑块（严禁贴边以免出现格线！）
        const p1x = 16 + ((v * 11) % 30);
        const p1y = 16 + ((v * 17) % 30);
        disc(ctx, p1x, p1y, 11, 7, v % 2 === 0 ? G_MID : G_SUB);
        const p2x = 18 + ((v * 23 + 13) % 28);
        const p2y = 18 + ((v * 13 + 9) % 28);
        disc(ctx, p2x, p2y, 9, 5.5, v % 3 === 0 ? G_SUB : G_MID);
        // 细密 1px 宋画手绘草丝微肌理（低对比、高雅克制，绝无 2×2 粗黑块）
        for (let y = 1; y < 63; y += 2) {
          for (let x = 1; x < 63; x += 2) {
            const h = pxHash(x, y, v * 53 + 7);
            if (h < 0.09) r(ctx, x, y, 2, 1, G_SUB);
            else if (h < 0.13) r(ctx, x, y, 1, 1, G_DEEP);
            else if (h > 0.90) r(ctx, x, y, 2, 1, G_MID);
          }
        }
        // 3~4 簇纤细 2× HD 三叶柔草簇（1px 弧形叶尖 + 根部淡影）
        const tuftCount = 3 + (v % 2);
        for (let t = 0; t < tuftCount; t++) {
          const tx = 8 + Math.floor(pxHash(t * 7, v, 31) * 46);
          const ty = 10 + Math.floor(pxHash(t * 11, v, 59) * 44);
          r(ctx, tx - 1, ty + 3, 6, 1, G_ROOT);
          // 左斜草叶
          r(ctx, tx, ty + 1, 1, 2, G_MID);
          r(ctx, tx - 1, ty, 1, 1, G_HI);
          // 中竖主草叶
          r(ctx, tx + 2, ty - 1, 1, 4, G_HI);
          r(ctx, tx + 2, ty - 2, 1, 1, G_TIP);
          // 右斜草叶
          r(ctx, tx + 4, ty + 1, 1, 2, G_MID);
          r(ctx, tx + 5, ty, 1, 1, G_HI);
        }
        // 仅部分变体点缀 1~2 朵极雅致微型白/鹅黄/淡青小山花或青石子
        if (v === 2 || v === 5) {
          const fx = v === 2 ? 42 : 18;
          const fy = v === 2 ? 22 : 44;
          r(ctx, fx, fy + 2, 2, 1, G_ROOT);
          r(ctx, fx - 1, fy, 3, 1, '#f4f0dc');
          r(ctx, fx, fy - 1, 1, 3, '#f4f0dc');
          r(ctx, fx, fy, 1, 1, v === 2 ? '#e9c46a' : '#9ee5d2');
        } else if (v === 7) {
          r(ctx, 36, 38, 3, 2, '#62736d');
          r(ctx, 36, 38, 2, 1, '#8fa19a');
        }
      });
    }

    // 2.5D 宋风古杉木栈桥 (64×64 -> 32×32)
    bank.tiles.bridge = makeSeamlessHd64((ctx) => {
      // 桥下微暗水影衬底
      r(ctx, 0, 0, 64, 64, '#243a40');
      // 8 块错落古杉木板（带倒角木缝、左上暖阳木纹与铁钉！）
      for (let i = 0; i < 8; i++) {
        const y0 = i * 8;
        const warm = i % 2 === 0;
        r(ctx, 4, y0, 56, 7, warm ? '#986c43' : '#8c623b');
        r(ctx, 4, y0, 56, 2, warm ? '#b58759' : '#a97b4f');
        r(ctx, 4, y0 + 5, 56, 2, '#6b492b');
        r(ctx, 4, y0 + 7, 56, 1, '#312114');
        // 细木纹与两侧玄铁钉头
        r(ctx, 14 + (i * 9) % 24, y0 + 2, 14, 1, warm ? '#a5784d' : '#7b5533');
        r(ctx, 8, y0 + 2, 2, 2, '#3a2d22');
        r(ctx, 54, y0 + 2, 2, 2, '#3a2d22');
      }
      // 左右雕木扶手护栏与古铜柱头
      for (const sx of [0, 58]) {
        r(ctx, sx, 0, 6, 64, '#5c3c21');
        r(ctx, sx + 1, 0, 3, 64, '#8a5d37');
        r(ctx, sx + 1, 0, 1, 64, '#c29463');
        for (const py of [4, 36]) {
          r(ctx, sx, py, 6, 8, '#4a2e18');
          r(ctx, sx + 1, py + 1, 4, 4, '#c9a050');
          r(ctx, sx + 1, py + 1, 2, 2, '#f5e1a4');
        }
      }
    });

    // 4 帧 2× HD 丝绸翡翠青碧深水 (water_0..3) 与 温润碧滩浅水 (shallow_water_0..3) — 1px 细腻水纹与流转玉青光斑，零 2×2 粗方格！
    for (let f = 0; f < 4; f++) {
      const shift = f * 16;
      bank.tiles[`water_${f}`] = makeSeamlessHd64((ctx) => {
        r(ctx, 0, 0, 64, 64, '#174b5e');
        for (let y = 0; y < 64; y += 2) {
          for (let x = 0; x < 64; x += 2) {
            const sx = (x + shift) % 64;
            const h = pxHash(sx, y, 313);
            if (h < 0.14) r(ctx, x, y, 2, 1, '#144254');
            else if (h > 0.86) r(ctx, x, y, 2, 1, '#1e586d');
          }
        }
        for (let c = 0; c < 4; c++) {
          const cx = (c * 17 + shift + 5) % 64;
          const cy = 7 + c * 15;
          const w1 = 9;
          r(ctx, cx, cy, Math.min(w1, 64 - cx), 2, 'rgba(92, 184, 198, 0.11)');
          if (cx + w1 > 64) r(ctx, 0, cy, cx + w1 - 64, 2, 'rgba(92, 184, 198, 0.11)');
          r(ctx, (cx + 2) % 64, cy, 4, 1, 'rgba(176, 228, 236, 0.14)');
        }
        // 纤细 1px 流动微澜波线
        for (let w = 0; w < 3; w++) {
          const wx = (w * 21 + shift + 3) % 64;
          const wy = 14 + w * 18;
          for (let dx = 0; dx < 8; dx++) {
            const dy = (dx === 2 || dx === 3 || dx === 4) ? -1 : 0;
            r(ctx, (wx + dx) % 64, wy + dy, 1, 1, 'rgba(128, 206, 218, 0.22)');
          }
        }
      });

      bank.tiles[`shallow_water_${f}`] = makeSeamlessHd64((ctx) => {
        r(ctx, 0, 0, 64, 64, '#1e5e72');
        for (let y = 0; y < 64; y += 2) {
          for (let x = 0; x < 64; x += 2) {
            const sx = (x + shift) % 64;
            const h = pxHash(sx, y, 419);
            if (h < 0.13) r(ctx, x, y, 2, 1, '#195467');
            else if (h > 0.85) r(ctx, x, y, 2, 1, '#266d83');
          }
        }
        for (let c = 0; c < 5; c++) {
          const cx = (c * 13 + shift + 4) % 64;
          const cy = 5 + c * 12;
          const w1 = 9;
          r(ctx, cx, cy, Math.min(w1, 64 - cx), 2, 'rgba(126, 206, 214, 0.16)');
          if (cx + w1 > 64) r(ctx, 0, cy, cx + w1 - 64, 2, 'rgba(126, 206, 214, 0.16)');
          r(ctx, (cx + 3) % 64, (cy + 1) % 64, 3, 1, 'rgba(220, 242, 246, 0.22)');
        }
        for (let w = 0; w < 3; w++) {
          const wx = (w * 22 + shift + 8) % 64;
          const wy = 19 + w * 17;
          for (let dx = 0; dx < 9; dx++) {
            const dy = (dx >= 2 && dx <= 5) ? -1 : 0;
            r(ctx, (wx + dx) % 64, wy + dy, 1, 1, 'rgba(168, 228, 236, 0.30)');
          }
        }
      });
    }
  }

  // 2× HD 有机鹅卵石与青草垂沿河岸 (shore_N/S/E/W/NW/NE/SW/SE) + 4帧丝滑白沫 (foam_*)
  if (bank.terrainEdges) {
    bank.terrainEdges.shore_N = makeSeamlessHd64((ctx) => {
      for (let x = 0; x < 64; x++) {
        const wave = Math.sin(x * 0.22) * 2.2 + Math.sin(x * 0.51) * 0.9;
        const lipH = Math.round(4 + Math.sin(x * 0.35) * 1.1);
        const bankH = Math.max(4, Math.round(8 + wave));
        r(ctx, x, 0, 1, lipH, '#517a54');
        r(ctx, x, lipH - 1, 1, 1, x % 3 === 0 ? '#699468' : '#3f6342');
        r(ctx, x, lipH, 1, 3, '#978061');
        r(ctx, x, lipH + 3, 1, Math.max(1, bankH - 3), '#735e45');
        r(ctx, x, lipH + bankH, 1, 2, '#4d3d2c');
        r(ctx, x, lipH + bankH + 2, 1, 5, 'rgba(8, 28, 38, 0.24)');
      }
      // 圆润河岸鹅卵石（2× HD 高光与水线暗底）
      for (const [px0, py0, rx0, ry0] of [[12, 8, 4, 2.5], [29, 10, 3, 2], [45, 9, 4.5, 2.5]]) {
        disc(ctx, px0, py0 + 1, rx0, ry0, '#505c63');
        disc(ctx, px0, py0, rx0 - 0.5, ry0 - 0.5, '#7f8c92');
        r(ctx, px0 - 2, py0 - 1, 3, 1, '#b5c1c5');
      }
    });
    bank.terrainEdges.shore_S = makeSeamlessHd64((ctx) => {
      for (let x = 0; x < 64; x++) {
        const sandH = Math.round(6 + Math.sin(x * 0.26 + 1.2) * 1.8);
        r(ctx, x, 64 - sandH - 4, 1, 4, 'rgba(170, 148, 114, 0.26)');
        r(ctx, x, 64 - sandH, 1, sandH - 3, '#967e5f');
        r(ctx, x, 61, 1, 3, '#517a54');
        if (x % 4 === 0) r(ctx, x, 60, 1, 1, '#689367');
      }
      disc(ctx, 26, 56, 3.2, 2, '#7b8a90');
      r(ctx, 24, 55, 2, 1, '#aebac0');
    });
    for (const dir of ['W', 'E']) {
      bank.terrainEdges[`shore_${dir}`] = makeSeamlessHd64((ctx) => {
        const isW = dir === 'W';
        for (let y = 0; y < 64; y++) {
          const w = Math.round(6 + Math.sin(y * 0.23 + (isW ? 0 : 2)) * 2.1);
          if (isW) {
            r(ctx, 0, y, 4, 1, '#517a54');
            if (y % 3 === 0) r(ctx, 3, y, 1, 1, '#689367');
            r(ctx, 4, y, Math.max(2, w - 2), 1, '#8f785a');
            r(ctx, w + 2, y, 2, 1, '#624e39');
            r(ctx, w + 4, y, 5, 1, 'rgba(10, 30, 40, 0.20)');
          } else {
            r(ctx, 60, y, 4, 1, '#517a54');
            if (y % 3 === 0) r(ctx, 60, y, 1, 1, '#689367');
            r(ctx, 60 - Math.max(2, w - 2), y, Math.max(2, w - 2), 1, '#897255');
            r(ctx, 58 - w, y, 2, 1, '#5c4935');
            r(ctx, 53 - w, y, 5, 1, 'rgba(10, 30, 40, 0.17)');
          }
        }
        disc(ctx, isW ? 7 : 56, 30, 2.8, 3.2, '#7f8c92');
        r(ctx, isW ? 6 : 55, 28, 2, 1, '#b5c1c5');
      });
    }
    for (const corner of ['NW', 'NE', 'SW', 'SE']) {
      bank.terrainEdges[`shore_${corner}`] = makeSeamlessHd64((ctx) => {
        const cx = corner.includes('W') ? 0 : 63;
        const cy = corner.includes('N') ? 0 : 63;
        disc(ctx, cx, cy, 19, 19, 'rgba(62, 134, 148, 0.20)');
        disc(ctx, cx, cy, 14.5, 14.5, '#8c7558');
        disc(ctx, cx, cy, 10, 10, '#517a54');
      });
    }
    for (let f = 0; f < 4; f++) {
      const breathe = f === 1 ? 1.5 : f === 3 ? -1.5 : 0;
      for (const dir of ['N', 'S', 'W', 'E']) {
        bank.terrainEdges[`foam_${dir}_${f}`] = makeSeamlessHd64((ctx) => {
          for (let i = 0; i < 64; i++) {
            const wave = Math.sin(i * 0.22 + f * 1.57);
            if (wave < -0.40) continue;
            const col = wave > 0.55 ? 'rgba(248, 252, 255, 0.72)' : 'rgba(202, 240, 248, 0.48)';
            const off = Math.round((dir === 'N' ? 16 : 10) + breathe + wave * 1.4);
            if (dir === 'N') r(ctx, i, off, 1, 1, col);
            else if (dir === 'S') r(ctx, i, 63 - off, 1, 1, col);
            else if (dir === 'W') r(ctx, off, i, 1, 1, col);
            else r(ctx, 63 - off, i, 1, 1, col);
          }
        });
      }
    }
  }

  // -------------------------------------------------------------------------
  // 5B) 2× HD 开局采集灌木、灵草与多面矿脉 (64×64 -> 32×32)
  // -------------------------------------------------------------------------
  if (bank.props) {
    // 鲜红灵果灌木丛 (berry / berry_bush)
    const hdBerryBush = makeHdCanvas(64, 64, 32, 32, (ctx) => {
      // 底层荫蔽茂密灌丛
      disc(ctx, 32, 41, 23, 15, '#174229');
      disc(ctx, 21, 35, 14, 11, '#205a38');
      disc(ctx, 43, 36, 14, 11, '#1d5132');
      disc(ctx, 32, 30, 17, 12, '#2b7447');
      // 左上暖阳叶团簇 + 细叶锯齿
      disc(ctx, 24, 26, 11, 8, '#3d945c');
      disc(ctx, 39, 28, 10, 7, '#348350');
      disc(ctx, 28, 21, 9, 5.5, '#54b072');
      r(ctx, 22, 18, 6, 2, '#73ca8c');
      r(ctx, 13, 31, 4, 2, '#3d945c');
      r(ctx, 47, 32, 4, 2, '#205a38');
      // 9 颗圆润光泽朱红灵果（暗蒂+绛红+亮红+高光点）
      const berries = [[16, 33], [24, 23], [36, 24], [45, 34], [30, 36], [20, 42], [40, 43], [33, 29], [27, 45]];
      for (const [bx, by] of berries) {
        r(ctx, bx - 1, by + 3, 6, 2, '#133621');
        disc(ctx, bx + 2, by + 2, 3.2, 3.0, '#9f1239');
        disc(ctx, bx + 1.5, by + 1.5, 2.3, 2.1, '#e11d48');
        r(ctx, bx, by, 2, 2, '#fb7185');
        r(ctx, bx, by, 1, 1, '#fff1f2');
      }
    });
    bank.props.berry = hdBerryBush;
    bank.props.berry_bush = hdBerryBush;

    // 野生清灵草丛 (herb / wild_herb)
    const hdWildHerb = makeHdCanvas(64, 64, 32, 32, (ctx) => {
      // 根部泥土小簇
      disc(ctx, 32, 52, 12, 4, '#24473a');
      // 7 支优雅弧形翡翠灵草叶片
      strokeLine(ctx, 32, 52, 12, 30, '#16584b', 4);
      strokeLine(ctx, 32, 52, 52, 31, '#16584b', 4);
      strokeLine(ctx, 32, 52, 18, 20, '#228c7b', 4);
      strokeLine(ctx, 32, 52, 46, 21, '#228c7b', 4);
      strokeLine(ctx, 32, 52, 26, 15, '#35b8a4', 4);
      strokeLine(ctx, 32, 52, 39, 16, '#35b8a4', 4);
      strokeLine(ctx, 32, 52, 32, 13, '#57dec9', 4);
      // 叶片左上高光中脉
      strokeLine(ctx, 31, 48, 19, 22, '#6ce6d2', 1);
      strokeLine(ctx, 32, 48, 32, 15, '#a8f7ea', 1);
      strokeLine(ctx, 33, 48, 45, 23, '#6ce6d2', 1);
      // 3 朵流金莹白灵草花苞
      for (const [fx, fy] of [[18, 17], [32, 11], [45, 18]]) {
        disc(ctx, fx, fy, 4.2, 4.2, '#d97706');
        disc(ctx, fx, fy - 0.5, 3.0, 3.0, '#facc15');
        r(ctx, fx - 1, fy - 2, 2, 2, '#fef9c3');
        r(ctx, fx - 1, fy - 2, 1, 1, '#ffffff');
      }
    });
    bank.props.herb = hdWildHerb;
    bank.props.wild_herb = hdWildHerb;

    // 2.5D 多面凿刻岩石与金属矿脉 (stone / iron_ore / copper_ore / coal)
    const makeHdOre64 = (dark, base, mid, hi, cDark, cMain, cHi) =>
      makeHdCanvas(64, 64, 32, 32, (ctx) => {
        // 多面体大矿岩轮廓与左上受光斜切面
        disc(ctx, 32, 40, 23, 16, dark);
        disc(ctx, 30, 36, 21, 14, base);
        disc(ctx, 25, 30, 15, 9.5, mid);
        r(ctx, 16, 22, 18, 5, hi);
        r(ctx, 20, 20, 12, 3, hi);
        // 右下斧劈凿面暗影与石缝
        r(ctx, 40, 32, 12, 16, dark);
        r(ctx, 15, 48, 34, 5, dark);
        strokeLine(ctx, 34, 24, 42, 46, dark, 2);
        // 4 簇立体晶矿嵌脉（暗槽+主矿+亮棱+高光点）
        const seams = [[14, 31, 9, 7], [29, 23, 11, 8], [40, 36, 9, 7], [22, 41, 10, 7]];
        for (const [sx, sy, sw, sh] of seams) {
          r(ctx, sx, sy, sw, sh, cDark);
          r(ctx, sx + 1, sy + 1, sw - 2, sh - 2, cMain);
          r(ctx, sx + 1, sy + 1, Math.max(2, sw - 4), 2, cHi);
          r(ctx, sx + 2, sy + 1, 2, 1, '#ffffff');
        }
      });

    bank.props.stone      = makeHdOre64('#2e3a4a', '#465468', '#64748b', '#94a3b8', '#526278', '#cbd5e1', '#f8fafc');
    bank.props.iron_ore   = makeHdOre64('#282632', '#423f50', '#5d596e', '#827c94', '#8c2d10', '#e07234', '#fed7aa');
    bank.props.copper_ore = makeHdOre64('#2b2622', '#463f39', '#635950', '#877a6e', '#a14808', '#f09a1a', '#fef08a');
    bank.props.coal       = makeHdOre64('#11141c', '#222633', '#353a4d', '#4f5770', '#06070a', '#161924', '#94a3b8');

    // 4 帧冰玉青晶原灵矿 (spirit_ore_0..3 & spirit_ore，基于 PixelSurface：晶体材质 + 夜间青玉自发光脉络 + 零黑边灵气微粒)
    const drawCrystalSpire = (s, cx, botY, halfW, height, leanX, partId, emCol, emHi) => {
      const pal = PALETTES.crystal;
      const topY = botY - height;
      for (let dy = 0; dy < height; dy++) {
        const t = dy / Math.max(1, height - 1);
        const y = topY + dy;
        // 顶部 22% 尖锥收束，主体为微张六棱柱，底部平滑嵌入岩座
        const widthRatio = t < 0.24 ? (0.18 + (t / 0.24) * 0.82) : (1.0 - (t - 0.24) * 0.08);
        const curHalf = Math.max(1, Math.round(halfW * widthRatio));
        const rowCx = Math.round(cx + leanX * (1 - t));
        const x0 = rowCx - curHalf;
        const x1 = rowCx + curHalf;
        const span = Math.max(1, x1 - x0);
        for (let x = x0; x <= x1; x++) {
          const xn = (x - x0) / span;
          let col;
          if (dy < 3 && xn < 0.65) col = pal.hi;
          else if (xn < 0.28) col = t < 0.65 ? pal.hi : pal.lt;
          else if (xn < 0.56) col = t < 0.72 ? pal.lt : pal.b;
          else if (xn < 0.82) col = t < 0.78 ? pal.b : pal.md;
          else col = t < 0.55 ? pal.md : pal.dk;
          s.px(x, y, col, partId, MAT.CRYSTAL);
        }
      }
      // 内部灵气发光脉纹（严格居于晶柱内部，MAT.EMISSIVE 夜间透亮不发白）
      const veinH = Math.max(6, Math.floor(height * 0.56));
      const veinTop = topY + Math.max(4, Math.floor(height * 0.20));
      for (let dy = 0; dy < veinH; dy++) {
        const t = (veinTop + dy - topY) / Math.max(1, height - 1);
        const vx = Math.round(cx + leanX * (1 - t)) - 1;
        s.px(vx, veinTop + dy, dy < Math.floor(veinH * 0.45) ? emHi : emCol, 7, MAT.EMISSIVE);
        if (halfW >= 5 && dy > 1 && dy < veinH - 2) {
          s.px(vx + 1, veinTop + dy, emCol, 7, MAT.EMISSIVE);
        }
      }
    };

    const oreEmMain = ['#38d9dc', '#5eece6', '#8cf7f2', '#52e4e0'];
    const oreEmCore = ['#b8faf8', '#d6ffff', '#f4ffff', '#cefefe'];
    for (let f = 0; f < 4; f++) {
      bank.props[`spirit_ore_${f}`] = makeHdSprite(64, 64, 32, 32, (s) => {
        const ST = PALETTES.stone;
        const INK = PALETTES.ink;
        // 1) 稳固静止的宋青玄石基座（4 帧像素完全一致，底缘 y=58，描边后 botPad=4，居中稳定！）
        s.disc(32, 50, 21, 8.5, INK.dk, 1, MAT.SOLID);
        s.disc(31, 48, 19.5, 7.5, ST.dk, 1, MAT.SOLID);
        s.disc(29, 45, 17, 6.2, ST.md, 1, MAT.SOLID);
        s.disc(26, 42, 13, 4.5, ST.b, 2, MAT.SOLID);
        s.rect(16, 40, 14, 3, ST.lt, 2, MAT.SOLID);
        s.rect(18, 39, 9, 2, ST.hi, 2, MAT.SOLID);
        // 岩座右下凿面暗块与稳固接地底边
        s.rect(38, 45, 11, 7, INK.md, 1, MAT.SOLID);
        s.rect(17, 55, 30, 3, INK.dk, 1, MAT.SOLID);

        // 2) 四簇错落多面冰玉晶柱（MAT.CRYSTAL 青靛折光描边 + 内部折光棱线）
        const emC = oreEmMain[f];
        const emH = oreEmCore[f];
        drawCrystalSpire(s, 17, 47, 4.5, 22, -2, 3, emC, emH);
        drawCrystalSpire(s, 45, 48, 5, 25, 2, 4, emC, emH);
        drawCrystalSpire(s, 31, 49, 6.5, 37, -1, 5, emC, emH);
        drawCrystalSpire(s, 23, 52, 4, 17, -1, 6, emC, emH);

        // 岩座中段 2 道细微自发光灵脉裂隙
        s.line(25, 51, 30, 52, emC, { part: 7, mat: MAT.EMISSIVE, w: 1 });
        s.line(36, 49, 41, 51, emC, { part: 7, mat: MAT.EMISSIVE, w: 1 });

        // 3) 4 帧轻盈升腾的青白灵气微粒（MAT.SPARKLE：绝无黑烟描边，不占用自发光通道）
        const bobA = [0, -2, -3, -1][f];
        const bobB = [-2, -3, -1, 0][f];
        s.rect(12, 17 + bobA, 2, 2, '#9ae2e4', 8, MAT.SPARKLE);
        s.px(12, 17 + bobA, '#f0ffff', 8, MAT.SPARKLE);
        s.rect(49, 15 + bobB, 2, 2, '#6ce6e2', 8, MAT.SPARKLE);
        s.px(49, 15 + bobB, '#f0ffff', 8, MAT.SPARKLE);
        s.px(39, 9 + bobA, '#d8fcf4', 8, MAT.SPARKLE);
      }, { profile: 'prop', emissiveHue: 'cyan' });
    }
    bank.props.spirit_ore = bank.props.spirit_ore_0;
  }

  // -------------------------------------------------------------------------
  // 5C) 2× HD 开局营地建筑：4 帧营火、宋绛地宫宝匣与榫卯工匠案台
  // -------------------------------------------------------------------------
  if (bank.buildings) {
    // 4 帧营地篝火 (campfire_0..3 & campfire，基于 PixelSurface：静态石灶接地 botPad=2 + 暖红光晕无黑烟火焰 + 飞跃火星)
    const fireSway = [0, 1.4, 0, -1.4];
    const fireLift = [0, 1.0, 1.6, 1.0];
    const sparkOffsets = [
      [[24, 14], [40, 18], [32, 10]],
      [[25, 11], [39, 15], [34, 8]],
      [[27, 13], [38, 12], [31, 9]],
      [[25, 16], [41, 16], [30, 11]],
    ];
    for (let f = 0; f < 4; f++) {
      bank.buildings[`campfire_${f}`] = makeHdSprite(64, 64, 32, 32, (s) => {
        const ST = PALETTES.stone;
        const WD = PALETTES.timber;
        const EM = PALETTES.ember;
        const INK = PALETTES.ink;

        // 1) 静态灰烬炭床（4 帧像素完全一致，底部 1/4 重心漂移 0.00px）
        s.disc(32, 46, 17, 8.2, INK.dk, 1, MAT.SOLID);
        s.disc(32, 45, 13, 5.8, '#3a1b16', 1, MAT.SOLID);
        s.disc(32, 44, 9, 3.8, EM.dk, 5, MAT.EMISSIVE);

        // 2) 后排 3 块圆润宋青石灶围石
        const backStones = [[16, 39, 6.2, 4.2], [32, 36, 7, 4.2], [48, 39, 6.2, 4.2]];
        for (const [sx, sy, rx, ry] of backStones) {
          s.disc(sx, sy + 1, rx, ry, ST.dk, 2, MAT.SOLID);
          s.disc(sx - 0.5, sy, rx - 0.8, ry - 0.7, ST.md, 2, MAT.SOLID);
          s.disc(sx - 1.2, sy - 0.8, rx - 2.2, ry - 1.5, ST.b, 2, MAT.SOLID);
          s.rect(sx - 3, sy - 2, 4, 2, ST.lt, 2, MAT.SOLID);
        }

        // 3) 交叉松木柴薪（清晰左上受光木纹 + 右下暗面）
        s.line(18, 47, 45, 39, WD.dk, { part: 3, mat: MAT.SOLID, w: 6 });
        s.line(18, 46, 44, 38, WD.md, { part: 3, mat: MAT.SOLID, w: 4 });
        s.line(19, 45, 43, 37, WD.lt, { part: 3, mat: MAT.SOLID, w: 2 });
        s.line(19, 39, 45, 47, WD.dk, { part: 3, mat: MAT.SOLID, w: 6 });
        s.line(19, 38, 44, 46, WD.b, { part: 3, mat: MAT.SOLID, w: 4 });
        s.line(20, 37, 42, 44, WD.hi, { part: 3, mat: MAT.SOLID, w: 1 });
        s.disc(18, 46, 2.5, 2.5, WD.lt, 3, MAT.SOLID);
        s.px(17, 45, WD.hi, 3, MAT.SOLID);
        s.disc(45, 46, 2.5, 2.5, WD.md, 3, MAT.SOLID);

        // 4) 前排 5 块稳固接地石灶（最底 y=59，描边后 maxY=60 -> botPad=3，底部 1/4 全静零漂移！）
        const frontStones = [
          [12, 47, 6.2, 4.4],
          [20, 53, 6.6, 4.4],
          [32, 55, 7.6, 4.2],
          [44, 53, 6.6, 4.4],
          [52, 47, 6.2, 4.4],
        ];
        for (const [sx, sy, rx, ry] of frontStones) {
          s.disc(sx, sy + 1, rx, ry, ST.dk, 4, MAT.SOLID);
          s.disc(sx - 0.5, sy, rx - 0.8, ry - 0.8, ST.md, 4, MAT.SOLID);
          s.disc(sx - 1.2, sy - 0.8, rx - 2.0, ry - 1.6, ST.b, 4, MAT.SOLID);
          s.rect(sx - 3, sy - 2, 5, 2, ST.lt, 4, MAT.SOLID);
          s.rect(sx - 3, sy - 2, 2, 1, ST.hi, 4, MAT.SOLID);
        }

        // 5) 4 帧跃动宋金朱炎火焰（MAT.EMISSIVE：底座 y<=45 不侵扰前排石灶底部 1/4！）
        const sw = fireSway[f];
        const lf = fireLift[f];
        s.disc(32 + sw * 0.25, 39, 9.5, 6.8, EM.md, 5, MAT.EMISSIVE);
        s.disc(32 + sw * 0.55, 32 - lf * 0.4, 7.8, 9.6 + lf * 0.35, EM.md, 5, MAT.EMISSIVE);
        s.disc(32 + sw, 23 - lf, 3.8, 5.8, EM.b, 5, MAT.EMISSIVE);
        s.disc(26 + sw * 0.35, 34, 3.8, 5.8, EM.b, 5, MAT.EMISSIVE);
        s.disc(38 + sw * 0.45, 34 - lf * 0.2, 3.6, 5.6, EM.b, 5, MAT.EMISSIVE);
        s.disc(32 + sw * 0.65, 33 - lf * 0.25, 5.8, 7.6, EM.b, 5, MAT.EMISSIVE);
        s.disc(31.5 + sw * 0.55, 35 - lf * 0.15, 4.4, 5.8, EM.lt, 5, MAT.EMISSIVE);
        s.disc(31.5 + sw * 0.35, 38, 2.8, 3.4, EM.hi, 5, MAT.EMISSIVE);

        // 6) 飞跃火星（MAT.SPARKLE：绝不套黑圈！）
        const spks = sparkOffsets[f];
        s.rect(spks[0][0], spks[0][1], 2, 2, EM.lt, 6, MAT.SPARKLE);
        s.px(spks[0][0], spks[0][1], EM.hi, 6, MAT.SPARKLE);
        s.rect(spks[1][0], spks[1][1], 2, 2, EM.b, 6, MAT.SPARKLE);
        s.px(spks[2][0], spks[2][1], EM.hi, 6, MAT.SPARKLE);
      }, { profile: 'building', emissiveHue: 'warm' });
    }
    bank.buildings.campfire = bank.buildings.campfire_0;

    // 宋绛古铜宝匣 (tomb_chest & tomb_chest_open)
    bank.buildings.tomb_chest = makeHdCanvas(64, 64, 32, 32, (ctx) => {
      // 绛漆箱身
      r(ctx, 9, 26, 46, 28, '#581919');
      r(ctx, 11, 28, 42, 24, '#7e2624');
      r(ctx, 11, 28, 42, 4, '#9a3632');
      // 弧顶古铜拱盖
      r(ctx, 8, 15, 48, 13, '#7c5622');
      r(ctx, 10, 13, 44, 12, '#a67632');
      r(ctx, 13, 13, 38, 4, '#d9b56c');
      r(ctx, 18, 14, 24, 2, '#f4e0a8');
      // 四道垂直鎏金包铁箍与铆钉
      for (const bx of [11, 22, 38, 49]) {
        r(ctx, bx, 13, 4, 41, '#b88e42');
        r(ctx, bx + 1, 13, 2, 41, '#e6c87a');
      }
      // 中央青玉嵌金锁扣
      r(ctx, 27, 23, 10, 11, '#5c3c16');
      r(ctx, 28, 24, 8, 9, '#e0bc66');
      r(ctx, 30, 26, 4, 5, '#4ac4b2');
      r(ctx, 31, 27, 2, 2, '#ccf7f0');
    });
    bank.buildings.tomb_chest_open = makeHdCanvas(64, 64, 32, 32, (ctx) => {
      // 敞开拱盖与深暗箱膛
      r(ctx, 9, 9, 46, 15, '#765020');
      r(ctx, 12, 11, 40, 10, '#361f0e');
      r(ctx, 9, 28, 46, 26, '#581919');
      r(ctx, 11, 30, 42, 22, '#742321');
      r(ctx, 12, 28, 40, 11, '#1a110d');
      for (const bx of [11, 49]) {
        r(ctx, bx, 10, 4, 44, '#9e7535');
        r(ctx, bx + 1, 10, 1, 44, '#d4b064');
      }
      r(ctx, 27, 37, 10, 7, '#a87d38');
      r(ctx, 29, 39, 6, 3, '#3b240f');
    });

    // 2× HD 宋式榫卯天工案台 (workbench, 64×68 -> 32×34，基于 PixelSurface：修复悬空 botPad=7 -> botPad=2，box25D 立体案身 + stamp 蓝图工具)
    bank.buildings.workbench = makeHdSprite(64, 68, 32, 34, (s) => {
      const WD = PALETTES.timber;
      const WD_DK = ramp('#633b20');
      const BR = PALETTES.bronze;
      const GD = PALETTES.gold;
      const ST = PALETTES.stone;
      const JD = PALETTES.jade;

      // 1) 后排实木桌腿与底层榫卯置物横板（part=1，居于前腿与桌面之后）
      s.rect(13, 39, 5, 21, WD_DK.md, 1, MAT.SOLID);
      s.rect(46, 39, 5, 21, WD_DK.dk, 1, MAT.SOLID);
      s.box25D(12, 48, 40, 4, 4, WD_DK, 1, MAT.SOLID, { softLip: true });
      // 下层置物板上的备料杉木枋与陶胶罐
      s.box25D(17, 44, 14, 3, 2, WD, 1, MAT.SOLID, { noUnderLip: true });
      s.box25D(37, 43, 7, 4, 2, PALETTES.terracotta, 1, MAT.SOLID, { noUnderLip: true });

      // 2) 前排粗实榫卯双桌腿与横枨（稳稳落脚至 y=64，描边后 maxY=65 -> botPad=2！）
      for (const [lx, isLeft] of [[8, true], [50, false]]) {
        s.rect(lx, 37, 6, 28, isLeft ? WD.b : WD.md, 2, MAT.SOLID);
        s.rect(lx, 37, 2, 27, isLeft ? WD.lt : WD.b, 2, MAT.SOLID);
        s.rect(lx + 4, 37, 2, 28, WD.dk, 2, MAT.SOLID);
        // 青铜包脚锚箍（稳重接地）
        s.rect(lx, 61, 6, 4, BR.md, 2, MAT.METAL);
        s.rect(lx, 61, 3, 2, BR.lt, 2, MAT.METAL);
        s.rect(lx, 64, 6, 1, BR.dk, 2, MAT.METAL);
      }
      // 贯穿前腿的稳固榫卯横梁
      s.box25D(14, 53, 36, 4, 2, WD, 2, MAT.SOLID, { softLip: true });

      // 3) 宽厚 2.5D 杉木天工案面与正面工具抽屉箱（part=3，盖过桌腿形成自然 Part-AO 暗缝）
      s.box25D(5, 16, 54, 11, 16, WD, 3, MAT.SOLID);
      // 桌面木板拼缝纹理（克制低对比）
      s.rect(7, 21, 50, 1, WD.b, 3, MAT.SOLID);
      s.rect(7, 27, 50, 1, WD.b, 3, MAT.SOLID);
      // 正面嵌入式木抽屉与鎏金青铜拉环（part=4）
      s.rect(20, 34, 24, 6, WD.dk, 3, MAT.SOLID);
      s.rect(21, 35, 22, 4, WD.md, 3, MAT.SOLID);
      s.rect(21, 35, 22, 1, WD.b, 3, MAT.SOLID);
      s.rect(29, 36, 6, 2, GD.b, 4, MAT.METAL);
      s.rect(30, 36, 3, 1, GD.hi, 4, MAT.METAL);
      // 两侧青铜榫头角码
      s.rect(7, 34, 4, 5, BR.b, 4, MAT.METAL);
      s.rect(7, 34, 2, 2, BR.hi, 4, MAT.METAL);
      s.rect(53, 34, 4, 5, BR.md, 4, MAT.METAL);

      // 4) 展开的宋式青蓝天工图纸卷轴（stamp 自动锁定 MAT.STAMP_LOCK，1px 制图线永久保真！）
      s.stamp([
        'gppppppppppppppppg',
        'gpwwwwwwwwwwwwwwpg',
        'gpwwbbbwwbbwwwrrpg',
        'gpwwbwwbwwwwwwrrpg',
        'gpwwbbbbwwcccccwpg',
        'gpwwwwwbwwcwwwcwpg',
        'gpwbbbbbwwcccccwpg',
        'gpwwwwwwwwwwwwwwpg',
        'gddddddddddddddddg',
      ], {
        g: [BR.b, MAT.METAL],
        p: '#f4ecd6',
        w: '#e6dcc0',
        d: '#c9bc9a',
        b: '#2563eb',
        c: '#0d9488',
        r: '#c23434',
      }, 10, 19, 5, MAT.SOLID);

      // 5) 桌面右侧精工工具群：精钢刻刀/曲尺 + 硬木木槌 + 温润青玉灵料（非自发光）
      s.stamp([
        '....sssss...mmmm',
        '..sssshhh...mllm',
        '.ssbb.......mmmm',
        'sbb..........ww.',
        '.............ww.',
        '....tttt.....ww.',
        '...tlltt.....ww.',
        '...ttttd........',
      ], {
        s: [ST.hi, MAT.METAL],
        h: [ST.lt, MAT.METAL],
        b: [ST.md, MAT.METAL],
        m: [WD.md, MAT.SOLID],
        l: [WD.hi, MAT.SOLID],
        w: [WD.b, MAT.SOLID],
        t: [JD.b, MAT.CRYSTAL],
        d: [JD.dk, MAT.CRYSTAL],
      }, 34, 19, 6, MAT.SOLID);
      // 青玉坯料左上高光微棱
      s.rect(38, 25, 3, 1, JD.hi, 7, MAT.CRYSTAL);
    }, { profile: 'building' });
  }

  // -------------------------------------------------------------------------
  // 5D) 2× HD 山海灵兽与荒野畜牧群像 (64×64 -> 32×32，写入 units + beasts)
  // -------------------------------------------------------------------------
  if (bank.units) {
    if (!bank.beasts) bank.beasts = {};
    const setHdBeast = (id, drawFn) => {
      const c = makeHdCanvas(64, 64, 32, 32, drawFn);
      bank.units[id] = c;
      bank.beasts[id] = c;
    };

    // 九色灵鹿 (spirit_stag)
    setHdBeast('spirit_stag', (ctx) => {
      // 鎏金分叉鹿角（柔雅古金，双杈分明）
      strokeLine(ctx, 41, 18, 34, 5, '#d4a652', 3);
      strokeLine(ctx, 45, 18, 52, 5, '#e8c46a', 3);
      strokeLine(ctx, 37, 11, 29, 9, '#f6e2a1', 2);
      strokeLine(ctx, 48, 11, 56, 9, '#f6e2a1', 2);
      // 九色丝绸感飘逸灵尾（柔樱/琥珀/青玉三色渐层）
      disc(ctx, 11, 31, 7, 4.5, '#d48797');
      disc(ctx, 8, 34, 6, 3.5, '#e2bc6b');
      disc(ctx, 12, 37, 6.5, 3.5, '#63bfb0');
      // 纤细四足与鎏金蹄
      for (const [lx, shade] of [[18, '#6ca9b0'], [24, '#8ac4ca'], [36, '#6ca9b0'], [42, '#8ac4ca']]) {
        r(ctx, lx, 40, 4, 15, shade);
        r(ctx, lx, 54, 4, 4, '#cfa858');
        r(ctx, lx, 54, 2, 2, '#f4e0a0');
      }
      // 瓷青灵玉修长身躯与珍珠梅花斑
      disc(ctx, 30, 36, 17, 9, '#5e9ea8');
      disc(ctx, 30, 34, 15.5, 7.2, '#88c4ca');
      disc(ctx, 28, 32, 11, 4.5, '#a8dade');
      for (const [dx, dy] of [[22, 33], [28, 35], [34, 32], [25, 37]]) {
        r(ctx, dx, dy, 3, 2, '#eff9fa');
      }
      // 优雅修长颈项与灵鹿首 + 温润黑眸高光
      r(ctx, 38, 20, 10, 17, '#7ebbc2');
      r(ctx, 39, 20, 6, 15, '#9ed4d9');
      disc(ctx, 46, 21, 8, 5.5, '#aadce0');
      r(ctx, 51, 21, 5, 4, '#d8f0f2');
      r(ctx, 55, 22, 2, 2, '#283640'); // 湿润鼻尖
      r(ctx, 46, 19, 3, 3, '#14202c'); // 灵眸
      r(ctx, 46, 19, 1, 1, '#ffffff');
    });

    // 山林玉兔 (wild_rabbit)
    setHdBeast('wild_rabbit', (ctx) => {
      // 蓬松棉球尾
      disc(ctx, 14, 43, 5.5, 5.5, '#d8e2ec');
      disc(ctx, 13, 42, 4, 4, '#ffffff');
      // 高竖长耳与柔粉耳廓
      disc(ctx, 36, 18, 3.8, 10, '#dde5ee');
      disc(ctx, 36, 19, 1.8, 7, '#f8a5b5');
      disc(ctx, 43, 16, 3.8, 10.5, '#ffffff');
      disc(ctx, 43, 17, 1.8, 7.5, '#f8a5b5');
      // 浑圆白绒身躯与蹲坐后腿
      disc(ctx, 28, 42, 13, 10.5, '#cbd5e1');
      disc(ctx, 28, 40, 11.5, 9, '#f4f7fa');
      disc(ctx, 23, 46, 7.5, 6, '#e2e8f0');
      disc(ctx, 26, 36, 8, 4.5, '#ffffff');
      // 圆萌兔首、红宝石灵眸与粉鼻
      disc(ctx, 42, 32, 9, 8, '#e2e8f0');
      disc(ctx, 42, 30, 7.8, 6.8, '#ffffff');
      r(ctx, 44, 28, 3, 3, '#dc2626');
      r(ctx, 44, 28, 1, 1, '#ffffff');
      r(ctx, 49, 32, 3, 2, '#f472b6');
      // 前后软绒小爪
      r(ctx, 20, 52, 10, 4, '#eef2f6');
      r(ctx, 37, 50, 8, 6, '#ffffff');
    });

    // 青云灵鸡 (spirit_chicken)
    setHdBeast('spirit_chicken', (ctx) => {
      // 上翘青玉白羽灵尾
      disc(ctx, 16, 28, 9, 6, '#0f766e');
      disc(ctx, 14, 26, 7.5, 4.5, '#3eb89a');
      r(ctx, 10, 22, 8, 3, '#8be8cf');
      // 细爪
      for (const lx of [26, 36]) {
        r(ctx, lx, 46, 3, 10, '#d97706');
        r(ctx, lx - 2, 54, 7, 2, '#f59e0b');
      }
      // 圆润雪白鸡身与层次折叠翼
      disc(ctx, 30, 38, 14.5, 10.5, '#cbd5e1');
      disc(ctx, 30, 36, 13, 8.8, '#f8fafc');
      disc(ctx, 28, 38, 8.5, 5.2, '#dde5ee');
      r(ctx, 22, 36, 10, 2, '#94a3b8');
      // 昂首脖颈、锯齿朱冠、肉垂与金喙
      disc(ctx, 42, 27, 8, 8.5, '#e2e8f0');
      disc(ctx, 42, 25, 6.8, 7.2, '#ffffff');
      r(ctx, 38, 14, 4, 6, '#dc2626');
      r(ctx, 42, 12, 4, 8, '#ef4444');
      r(ctx, 46, 16, 3, 5, '#dc2626');
      r(ctx, 46, 30, 3, 5, '#ef4444');
      r(ctx, 49, 24, 6, 4, '#f59e0b');
      r(ctx, 49, 24, 4, 2, '#fde047');
      r(ctx, 44, 24, 3, 3, '#0f172a');
      r(ctx, 44, 24, 1, 1, '#ffffff');
    });

    // 碧波青鸭 (spirit_duck)
    setHdBeast('spirit_duck', (ctx) => {
      for (const lx of [24, 34]) {
        r(ctx, lx, 48, 3, 8, '#ea580c');
        r(ctx, lx - 2, 54, 9, 2, '#f97316');
      }
      r(ctx, 10, 32, 8, 6, '#64748b');
      disc(ctx, 28, 40, 16, 9.5, '#94a3b8');
      disc(ctx, 28, 38, 14, 7.5, '#e2e8f0');
      r(ctx, 20, 42, 18, 4, '#f8fafc');
      // 翠羽翼斑
      disc(ctx, 26, 38, 8.5, 4.5, '#0f766e');
      r(ctx, 20, 36, 10, 3, '#3eb89a');
      r(ctx, 22, 36, 6, 1, '#8be8cf');
      // 洁白颈环与孔雀青头
      r(ctx, 38, 30, 10, 3, '#ffffff');
      disc(ctx, 42, 22, 8.5, 7.5, '#0f766e');
      disc(ctx, 42, 20, 6.5, 5.5, '#14b8a6');
      r(ctx, 38, 17, 6, 3, '#5eead4');
      r(ctx, 49, 22, 9, 5, '#d97706');
      r(ctx, 49, 22, 8, 3, '#facc15');
      r(ctx, 44, 20, 3, 3, '#0c0f14');
      r(ctx, 44, 20, 1, 1, '#ffffff');
    });

    // 玄铁蛮牛 (armored_ox)
    setHdBeast('armored_ox', (ctx) => {
      strokeLine(ctx, 45, 20, 37, 8, '#cbd5e1', 4);
      strokeLine(ctx, 53, 20, 59, 8, '#f1f5f9', 4);
      for (const lx of [14, 22, 34, 42]) {
        r(ctx, lx, 44, 6, 12, '#334155');
        r(ctx, lx, 53, 6, 4, '#141a24');
      }
      disc(ctx, 28, 34, 20, 14, '#3e4a5c');
      disc(ctx, 28, 31, 18, 11, '#5a687c');
      // 背甲与青铜铆钉
      r(ctx, 16, 20, 24, 10, '#2c3544');
      r(ctx, 18, 20, 20, 3, '#94a3b8');
      r(ctx, 20, 23, 4, 4, '#d4a652');
      r(ctx, 32, 23, 4, 4, '#d4a652');
      // 牛头+金鼻环+烈焰目
      r(ctx, 40, 20, 18, 18, '#475569');
      r(ctx, 42, 22, 14, 12, '#64748b');
      r(ctx, 49, 26, 4, 3, '#f97316');
      r(ctx, 51, 26, 2, 2, '#fef08a');
      r(ctx, 51, 36, 6, 4, '#e9c46a');
      r(ctx, 53, 37, 2, 2, '#475569');
    });

    // 雷霆白虎 (thunder_tiger)
    setHdBeast('thunder_tiger', (ctx) => {
      strokeLine(ctx, 12, 32, 5, 19, '#fef3c7', 4);
      disc(ctx, 5, 17, 4, 4, '#38bdf8');
      r(ctx, 4, 16, 2, 2, '#ffffff');
      for (const lx of [16, 24, 38, 46]) {
        r(ctx, lx, 42, 6, 14, '#f5e8bc');
        r(ctx, lx, 52, 6, 4, '#1e293b');
      }
      disc(ctx, 30, 36, 19, 10, '#f3d98b');
      disc(ctx, 30, 34, 17.5, 8.5, '#fef6d2');
      for (const sx of [18, 26, 34]) {
        r(ctx, sx, 26, 4, 12, '#1e293b');
        r(ctx, sx + 2, 36, 3, 6, '#334155');
      }
      disc(ctx, 44, 26, 11, 10, '#e8b938');
      disc(ctx, 46, 25, 8.5, 7.5, '#fef3c7');
      r(ctx, 41, 15, 4, 4, '#1e293b');
      r(ctx, 50, 15, 4, 4, '#1e293b');
      r(ctx, 45, 20, 6, 2, '#1e293b');
      r(ctx, 49, 24, 4, 3, '#38bdf8');
      r(ctx, 50, 24, 2, 2, '#ffffff');
    });

    // 黑鬃玄猪 (wild_boar)
    setHdBeast('wild_boar', (ctx) => {
      r(ctx, 8, 32, 6, 3, '#44403c');
      for (const lx of [14, 22, 34, 42]) {
        r(ctx, lx, 45, 6, 10, '#292524');
        r(ctx, lx, 53, 6, 4, '#0c0f14');
      }
      disc(ctx, 28, 36, 18.5, 13, '#292524');
      disc(ctx, 28, 34, 16.5, 10.5, '#44403c');
      disc(ctx, 26, 31, 11.5, 6.5, '#5b5651');
      for (const mx of [16, 22, 28, 34, 40]) {
        r(ctx, mx, 19, 4, 8, '#1c1917');
        r(ctx, mx, 19, 2, 4, '#78716c');
      }
      disc(ctx, 44, 36, 10.5, 9, '#3f3b38');
      r(ctx, 40, 24, 5, 6, '#292524');
      r(ctx, 51, 34, 8, 8, '#a67b6d');
      r(ctx, 55, 36, 2, 3, '#44403c');
      r(ctx, 44, 32, 3, 3, '#ef4444');
      r(ctx, 45, 32, 1, 1, '#fef08a');
      r(ctx, 49, 40, 6, 4, '#e2e8f0');
      r(ctx, 53, 33, 4, 9, '#ffffff');
    });

    // 雪绒灵羊 (spirit_sheep)
    setHdBeast('spirit_sheep', (ctx) => {
      for (const lx of [16, 24, 34, 40]) {
        r(ctx, lx, 45, 4, 11, '#334155');
        r(ctx, lx, 54, 4, 3, '#0f172a');
      }
      for (const [cx, cy, rx0, ry0] of [
        [20, 34, 11, 10.5], [32, 32, 12.5, 11.5], [26, 42, 11.5, 8.5],
        [38, 38, 10, 9.2], [16, 40, 7.5, 7.2], [30, 24, 9.2, 7.2],
      ]) {
        disc(ctx, cx, cy, rx0, ry0, '#cbd5e1');
        disc(ctx, cx, cy - 1.5, rx0 - 2, ry0 - 2, '#f8fafc');
      }
      disc(ctx, 28, 30, 10, 6.5, '#ffffff');
      disc(ctx, 48, 32, 8.5, 7.5, '#334155');
      disc(ctx, 50, 32, 6.5, 6, '#475569');
      r(ctx, 40, 30, 6, 8, '#1e293b');
      disc(ctx, 48, 24, 6, 3.5, '#ffffff');
      r(ctx, 50, 30, 4, 3, '#f8fafc');
      r(ctx, 52, 31, 2, 2, '#0c0f14');
    });
  }

  // -------------------------------------------------------------------------
  // 5E) 32×32 高密 Hi-Bit 物品与分阶工具图标 (bank.items, drawW=16, drawH=16, hdScale=2)
  //     严格遵循 icon32 规范：零 Part-AO / 零 Rim / 1px 清晰 Sel-Out / [1..30] 留白 / 零自发光蒙版
  //     键名严格避开 registerArsenalSprites 中的 ARSENAL_WEAPONS 武器表
  // -------------------------------------------------------------------------
  if (bank.items) {
    const mkIcon32 = (fn) => makeHdSprite(32, 32, 16, 16, fn, { profile: 'icon32' });

    // 1) 原灵矿图标 (bank.items.spirit_ore)
    bank.items.spirit_ore = mkIcon32((s) => {
      const ST = PALETTES.stone;
      const CR = PALETTES.crystal;
      const INK = PALETTES.ink;
      // 底层暗青玄石矿母岩（y=18..28，左上受光右下暗）
      s.disc(16, 23, 10, 5.2, INK.dk, 1, MAT.SOLID);
      s.disc(15.5, 22, 9.2, 4.4, ST.dk, 1, MAT.SOLID);
      s.disc(14, 20.5, 7.2, 3.2, ST.md, 1, MAT.SOLID);
      s.rect(9, 19, 8, 2, ST.lt, 1, MAT.SOLID);
      s.rect(10, 18, 5, 1, ST.hi, 1, MAT.SOLID);

      // 三簇尖锐青玉晶柱（纯 MAT.CRYSTAL，绝不使用 MAT.EMISSIVE）
      const spire = (cx, botY, hw, h, lean) => {
        const topY = botY - h;
        for (let dy = 0; dy < h; dy++) {
          const t = dy / Math.max(1, h - 1);
          const y = topY + dy;
          const wr = t < 0.28 ? (0.22 + (t / 0.28) * 0.78) : 1;
          const ch = Math.max(1, Math.round(hw * wr));
          const rcx = Math.round(cx + lean * (1 - t));
          const x0 = rcx - ch;
          const x1 = rcx + ch;
          const span = Math.max(1, x1 - x0);
          for (let x = x0; x <= x1; x++) {
            const xn = (x - x0) / span;
            let col;
            if (dy <= 2 && xn <= 0.65) col = CR.hi;
            else if (xn <= 0.32) col = t < 0.72 ? CR.hi : CR.lt;
            else if (xn <= 0.62) col = t < 0.75 ? CR.lt : CR.b;
            else col = t < 0.68 ? CR.md : CR.dk;
            s.px(x, y, col, 2, MAT.CRYSTAL);
          }
        }
      };
      spire(10, 22, 2.4, 11, -1);
      spire(22, 23, 2.4, 13, 1);
      spire(16, 23, 3.4, 19, 0);
      // 晶体顶部高光星芒点（MAT.SPARKLE）
      s.px(15, 6, '#ffffff', 3, MAT.SPARKLE);
      s.px(9, 13, '#ffffff', 3, MAT.SPARKLE);
    });

    // 2) 青木长剑图标 (bank.items.wood_sword)
    bank.items.wood_sword = mkIcon32((s) => {
      const WD = PALETTES.timber;
      const BR = PALETTES.bronze;
      const GD = PALETTES.gold;
      // 剑首古铜配重与缠革木柄（左下）
      s.rect(4, 24, 4, 4, BR.dk, 1, MAT.METAL);
      s.rect(4, 24, 3, 2, BR.lt, 1, MAT.METAL);
      s.px(4, 24, GD.hi, 1, MAT.METAL);
      for (let i = 0; i < 6; i++) {
        const gx = 6 + i;
        const gy = 24 - i;
        s.rect(gx, gy - 1, 2, 2, i % 2 === 0 ? WD.dk : WD.md, 1, MAT.SOLID);
        s.px(gx, gy - 1, WD.b, 1, MAT.SOLID);
      }
      // 宋式青铜云纹护手
      for (let k = -4; k <= 4; k++) {
        const hx = 12 + k;
        const hy = 19 + k;
        s.rect(hx - 1, hy - 1, 2, 2, k <= 0 ? BR.lt : BR.md, 2, MAT.METAL);
        if (k < 0) s.px(hx - 1, hy - 1, GD.hi, 2, MAT.METAL);
        if (k > 1) s.px(hx, hy, BR.dk, 2, MAT.METAL);
      }
      s.rect(11, 18, 2, 2, GD.hi, 2, MAT.METAL);
      // 斜向开锋杉木阔刃（左上雪亮受光脊 + 中央血槽 + 右下斜暗刃）
      for (let i = 0; i < 14; i++) {
        const bx = 13 + i;
        const by = 18 - i;
        s.px(bx - 1, by - 1, i > 9 ? WD.hi : WD.lt, 3, MAT.SOLID);
        s.px(bx, by - 1, WD.hi, 3, MAT.SOLID);
        s.px(bx, by, WD.b, 3, MAT.SOLID);
        s.px(bx + 1, by, WD.md, 3, MAT.SOLID);
        s.px(bx + 1, by + 1, WD.dk, 3, MAT.SOLID);
      }
      // 利落锋利剑尖
      s.px(26, 4, WD.hi, 3, MAT.SOLID);
      s.px(27, 4, WD.lt, 3, MAT.SOLID);
      s.px(27, 5, WD.b, 3, MAT.SOLID);
      s.px(26, 5, '#fff6dc', 3, MAT.SPARKLE);
    });

    // 3) 灵石图标 (bank.items.spirit_stone)
    bank.items.spirit_stone = mkIcon32((s) => {
      const JD = PALETTES.jade;
      // 六边形多面切工青玉灵石（严格留在 x=7..24, y=3..28）
      for (let y = 3; y <= 28; y++) {
        let hw;
        if (y < 9) hw = 1.5 + ((y - 3) / 6) * 7.5;
        else if (y <= 21) hw = 9;
        else hw = 1.5 + ((28 - y) / 7) * 7.5;
        const x0 = Math.round(15.5 - hw);
        const x1 = Math.round(15.5 + hw);
        const span = Math.max(1, x1 - x0);
        for (let x = x0; x <= x1; x++) {
          const xn = (x - x0) / span;
          const yn = (y - 3) / 25;
          let col;
          if (y <= 8) {
            col = xn < 0.55 ? JD.hi : (xn < 0.80 ? JD.lt : JD.b);
          } else if (y >= 22) {
            col = xn < 0.40 ? JD.b : (xn < 0.72 ? JD.md : JD.dk);
          } else if (x <= x0 + 3) {
            col = yn < 0.58 ? JD.hi : JD.lt;
          } else if (x >= x1 - 3) {
            col = yn < 0.45 ? JD.md : JD.dk;
          } else {
            // 中央切面台面（左上亮斜光带 + 温润青玉心）
            const diag = xn * 0.65 + yn * 0.55;
            if (diag < 0.46) col = JD.hi;
            else if (diag < 0.68) col = JD.lt;
            else if (diag < 0.88) col = JD.b;
            else col = JD.md;
          }
          s.px(x, y, col, 1, MAT.CRYSTAL);
        }
      }
      // 切面左上棱镜星芒高光
      s.rect(11, 7, 3, 2, '#ffffff', 2, MAT.SPARKLE);
      s.px(10, 9, '#f0ffff', 2, MAT.SPARKLE);
    });

    // 4) 赤霞灵芝图标 (bank.items.lingzhi)
    bank.items.lingzhi = mkIcon32((s) => {
      const LQ = PALETTES.lacquer;
      const GD = PALETTES.gold;
      const WD = PALETTES.timber;
      // 弯曲古木色灵芝茎梗（左下偏中落底 y=28）
      for (let y = 16; y <= 28; y++) {
        const t = (y - 16) / 12;
        const cx = Math.round(16 - Math.sin(t * 1.4) * 2.5);
        s.px(cx - 2, y, WD.lt, 1, MAT.ORGANIC);
        s.px(cx - 1, y, LQ.md, 1, MAT.ORGANIC);
        s.px(cx, y, LQ.dk, 1, MAT.ORGANIC);
        s.px(cx + 1, y, WD.dk, 1, MAT.ORGANIC);
      }
      // 侧生小云耳（增加宋画灵芝层叠感）
      s.disc(9, 17, 4.5, 2.8, LQ.dk, 2, MAT.ORGANIC);
      s.disc(8.5, 16, 4.0, 2.2, LQ.b, 2, MAT.ORGANIC);
      s.rect(5, 14, 5, 2, GD.lt, 2, MAT.ORGANIC);

      // 主灵芝如意云盖（底部暗菌褶 -> 朱砂漆面 -> 鎏金祥云镶边）
      s.disc(16, 15, 11.2, 5.2, LQ.dk, 3, MAT.ORGANIC);
      s.disc(16, 13, 11.0, 5.4, LQ.md, 3, MAT.ORGANIC);
      s.disc(15.5, 11.5, 10.2, 4.8, LQ.b, 3, MAT.ORGANIC);
      s.disc(14, 10, 8.2, 3.6, LQ.lt, 3, MAT.ORGANIC);
      s.disc(12.5, 8.8, 5.2, 2.2, LQ.hi, 3, MAT.ORGANIC);
      // 如意云盖外圈鎏金卷边（左上最亮，右下收暗）
      s.curve(5, 13, 12, 4, 24, 9, GD.lt, { part: 4, mat: MAT.ORGANIC, r: 2 });
      s.curve(6, 11, 13, 5, 21, 7, GD.hi, { part: 4, mat: MAT.ORGANIC, r: 1 });
      s.px(10, 7, '#fff9db', 4, MAT.SPARKLE);
      s.px(11, 7, '#fff9db', 4, MAT.SPARKLE);
    });

    // 5) 聚气丹图标 (bank.items.pill_qi)
    bank.items.pill_qi = mkIcon32((s) => {
      const AM = ramp('#9333ea', { warm: '#f5d0fe', cool: '#2e1065' });
      const GD = PALETTES.gold;
      const JD = PALETTES.jade;
      // 宋式莲瓣鎏金丹托（y=21..27）
      s.disc(16, 23.5, 9.5, 3.5, GD.dk, 1, MAT.METAL);
      s.disc(15.5, 22.5, 9.0, 3.0, GD.md, 1, MAT.METAL);
      s.disc(15, 21.5, 8.2, 2.2, GD.b, 1, MAT.METAL);
      s.rect(8, 20, 8, 2, GD.lt, 1, MAT.METAL);
      s.rect(9, 20, 4, 1, GD.hi, 1, MAT.METAL);

      // 圆润紫韵聚气灵丹（左上清透珠光 + 右下深紫收暗）
      s.disc(16, 14, 8.8, 8.8, AM.dk, 2, MAT.SOLID);
      s.disc(15.3, 13.3, 7.8, 7.8, AM.md, 2, MAT.SOLID);
      s.disc(14.6, 12.6, 6.8, 6.8, AM.b, 2, MAT.SOLID);
      s.disc(13.6, 11.4, 5.2, 5.0, AM.lt, 2, MAT.SOLID);
      s.disc(12.5, 10.0, 3.2, 2.8, AM.hi, 2, MAT.SOLID);
      // 丹身环绕青玉灵纹细带（低噪连贯弧线）
      s.curve(9, 15, 15, 18, 23, 13, JD.lt, { part: 3, mat: MAT.CRYSTAL, r: 1 });
      s.curve(10, 14, 15, 16, 21, 12, JD.hi, { part: 3, mat: MAT.CRYSTAL, r: 1 });
      // 左上丹珠星月高光点
      s.rect(11, 8, 2, 2, '#ffffff', 3, MAT.SPARKLE);
      s.px(10, 10, '#fdf4ff', 3, MAT.SPARKLE);
    });

    // 6) 三类分阶神兵工具（tool_pick / tool_axe / tool_hoe 全覆盖 _t0..t3 + 基础键指向 _t0）
    const TOOL_TIERS = [
      // t0: 青铜初器
      { haft: PALETTES.timber, head: PALETTES.bronze, edge: PALETTES.stone, wrap: ramp('#5c341d'), gem: null },
      // t1: 精炼青铜
      { haft: ramp('#6f4224'), head: PALETTES.bronze, edge: ramp('#cbd5e1'), wrap: PALETTES.lacquer, gem: PALETTES.gold.hi },
      // t2: 玄铁重器
      { haft: PALETTES.ink, head: ramp('#4a769c', { warm: '#d8f3ff', cool: '#172542' }), edge: PALETTES.ice, wrap: PALETTES.bronze, gem: PALETTES.jade.hi },
      // t3: 紫金灵器
      { haft: ramp('#5e348a', { warm: '#f3d8ff', cool: '#1e1038' }), head: ramp('#8b4fd9', { warm: '#fef08a', cool: '#2a124d' }), edge: PALETTES.gold, wrap: PALETTES.gold, gem: '#ffffff' },
    ];

    const drawDiagonalHaft = (s, T, x0, y0, x1, y1) => {
      const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
      for (let i = 0; i <= steps; i++) {
        const t = i / Math.max(1, steps);
        const hx = Math.round(x0 + (x1 - x0) * t);
        const hy = Math.round(y0 + (y1 - y0) * t);
        const isWrap = i >= 2 && i <= 5;
        const P = isWrap ? T.wrap : T.haft;
        s.px(hx - 1, hy - 1, P.lt, 1, MAT.SOLID);
        s.px(hx, hy - 1, P.hi, 1, MAT.SOLID);
        s.px(hx, hy, P.b, 1, MAT.SOLID);
        s.px(hx + 1, hy, P.md, 1, MAT.SOLID);
        s.px(hx + 1, hy + 1, P.dk, 1, MAT.SOLID);
      }
      // 尾端铜/金箍帽（双像素连贯高光，无孤立噪点）
      s.rect(x0 - 1, y0 - 1, 3, 3, T.wrap.md, 1, MAT.METAL);
      s.rect(x0 - 1, y0 - 1, 2, 1, T.wrap.lt, 1, MAT.METAL);
    };

    const makeToolIcon32 = (kind, tierIdx) => mkIcon32((s) => {
      const T = TOOL_TIERS[tierIdx] || TOOL_TIERS[0];
      const HD = T.head;
      const ED = T.edge;

      if (kind === 'pick') {
        // 斜向长柄 + 对称弯弧双尖矿镐头（逐像素解析弧带：零交错孤立噪点、严格左上受光！）
        drawDiagonalHaft(s, T, 5, 26, 21, 10);
        // 以 (12, 21) 为圆心的四分之一弯弧矿镐头（外半径 15.8、内半径 11.4，两端收尖至 (7,7) 与 (25,25)）
        for (let y = 5; y <= 26; y++) {
          for (let x = 5; x <= 26; x++) {
            const dx = x - 11.5;
            const dy = y - 21.5;
            const dist = Math.hypot(dx, dy);
            const ang = Math.atan2(dy, dx); // 左上约 -1.85 rad，右下约 +0.25 rad
            if (ang < -1.86 || ang > 0.26) continue;
            const t = (ang + 1.86) / 2.12; // 0 = 左上尖，0.5 = 镐眼，1 = 右下尖
            const taper = Math.sin(t * Math.PI);
            const halfW = 0.65 + taper * 1.95;
            const rCenter = 14.2 - taper * 0.4;
            const off = dist - rCenter;
            if (Math.abs(off) > halfW) continue;

            // 外缘左上受光最亮，内缘右下收暗；左右两尖段无缝过渡为淬火亮锋
            let col;
            if (t < 0.22) {
              col = off >= 0 ? ED.hi : ED.lt;
            } else if (t > 0.78) {
              col = off >= 0.2 ? ED.lt : (off >= -0.6 ? HD.b : HD.md);
            } else if (off >= halfW * 0.25) {
              col = t < 0.55 ? HD.hi : HD.lt;
            } else if (off >= -halfW * 0.30) {
              col = t < 0.60 ? HD.lt : HD.b;
            } else {
              col = t < 0.50 ? HD.b : HD.md;
            }
            s.px(x, y, col, 2, MAT.METAL);
          }
        }
        // 中心重铸镐眼套环（整齐 5×5 色块团簇）
        s.rect(17, 9, 5, 5, HD.md, 3, MAT.METAL);
        s.rect(17, 9, 4, 2, HD.hi, 3, MAT.METAL);
        s.rect(17, 11, 3, 2, HD.lt, 3, MAT.METAL);
        if (T.gem) {
          s.rect(18, 10, 2, 2, T.gem, 3, MAT.SPARKLE);
        }
      } else if (kind === 'axe') {
        // 斜向硬木柄 + 宽阔弧刃须斧（左上斧背与上刃最亮，右下斧须自然收暗，严格服从左上天光！）
        drawDiagonalHaft(s, T, 5, 26, 20, 11);
        s.rect(13, 6, 5, 6, HD.lt, 2, MAT.METAL);
        s.rect(13, 6, 4, 3, HD.hi, 2, MAT.METAL);
        s.rect(13, 10, 4, 2, HD.b, 2, MAT.METAL);
        for (let y = 6; y <= 23; y++) {
          const t = (y - 6) / 17;
          const xStart = y < 13 ? 16 : Math.round(16 + (t - 0.4) * 5.5);
          const xEnd = Math.round(23 + Math.sin(t * Math.PI) * 4.0);
          const span = Math.max(1, xEnd - xStart);
          for (let x = xStart; x <= xEnd; x++) {
            const xn = (x - xStart) / span;
            const distFromEdge = xEnd - x;
            const lightVal = (1 - t) * 0.65 + (1 - xn) * 0.35;
            let col;
            if (distFromEdge <= 1) {
              // 锋利刃口遵循左上到右下光照过渡（上刃耀白，下刃沉稳青灰）
              col = t < 0.42 ? ED.hi : (t < 0.72 ? ED.lt : ED.md);
            } else if (lightVal > 0.68) {
              col = HD.hi;
            } else if (lightVal > 0.48) {
              col = HD.lt;
            } else if (lightVal > 0.28) {
              col = HD.b;
            } else if (lightVal > 0.14) {
              col = HD.md;
            } else {
              col = HD.dk;
            }
            s.px(x, y, col, 2, MAT.METAL);
          }
        }
        // 上刃星芒高光与宝石灵核
        s.rect(24, 8, 2, 2, '#ffffff', 3, MAT.SPARKLE);
        if (T.gem) {
          s.rect(18, 10, 2, 2, T.gem, 3, MAT.SPARKLE);
        }
      } else {
        // 农耕翻土灵锄（左上横肩受天光最亮，向下垂弧阔锄板由上而下、由左而右渐变收暗！）
        drawDiagonalHaft(s, T, 5, 26, 21, 10);
        // 顶部宽厚横梁锄肩（x=11..24, y=5..10，左上亮脊）
        s.rect(11, 5, 13, 5, HD.b, 2, MAT.METAL);
        s.rect(11, 5, 12, 3, HD.lt, 2, MAT.METAL);
        s.rect(11, 5, 10, 2, ED.hi, 2, MAT.METAL);
        s.rect(12, 9, 12, 1, HD.dk, 2, MAT.METAL);
        // 垂直向下微弧阔锄板（x=20..26, y=9..23，严格保持左上亮、右下暗光影梯度！）
        for (let y = 9; y <= 23; y++) {
          const t = (y - 9) / 14;
          const x0 = Math.round(20 + t * 1.4);
          const x1 = Math.round(25 + Math.sin(t * Math.PI * 0.7) * 1.2);
          const span = Math.max(1, x1 - x0);
          for (let x = x0; x <= x1; x++) {
            const xn = (x - x0) / span;
            const shade = t * 0.68 + xn * 0.32;
            let col;
            if (shade < 0.25) col = ED.hi;
            else if (shade < 0.45) col = HD.hi;
            else if (shade < 0.65) col = HD.lt;
            else if (shade < 0.82) col = HD.b;
            else col = HD.dk;
            s.px(x, y, col, 2, MAT.METAL);
          }
        }
        // 锄肩左上高光星点与灵核
        s.rect(13, 6, 2, 1, '#ffffff', 3, MAT.SPARKLE);
        if (T.gem) {
          s.rect(17, 7, 2, 2, T.gem, 3, MAT.SPARKLE);
        }
      }
    });

    for (let t = 0; t < 4; t++) {
      bank.items[`tool_pick_t${t}`] = makeToolIcon32('pick', t);
      bank.items[`tool_axe_t${t}`] = makeToolIcon32('axe', t);
      bank.items[`tool_hoe_t${t}`] = makeToolIcon32('hoe', t);
    }
    bank.items.tool_pick = bank.items.tool_pick_t0;
    bank.items.tool_axe = bank.items.tool_axe_t0;
    bank.items.tool_hoe = bank.items.tool_hoe_t0;

    // 7) 三阶科研设施 Hi-Bit 64x72 精灵（遵循左上光照 (-0.6,-0.7)、botPad=3、零枕形阴影）
    const TM = PALETTES.timber;
    const ST = PALETTES.stone;
    const BZ = PALETTES.bronze;
    const GD = PALETTES.gold;
    const JD = PALETTES.jade;
    const IK = PALETTES.ink;
    const PA = ramp('#e6d9bc', { warm: '#fff6e0', cool: '#6c5a42' });

    // 一阶：太初研习台（宋式木石书案 + 展开灵图卷轴 + 砚台铜罗盘 + 书简，无自发光）
    bank.buildings.research_bench = makeHdSprite(64, 72, 32, 36, (s) => {
      // 底层青石地台 (part 1, botPad=3 -> y=68)
      s.box25D(8, 53, 48, 12, 4, ST, 1, MAT.SOLID);
      // 四柱木案腿与横枨 (part 2)
      s.rect(11, 42, 5, 17, TM.b, 2, MAT.SOLID);
      s.rect(11, 42, 2, 17, TM.lt, 2, MAT.SOLID);
      s.rect(48, 42, 5, 17, TM.dk, 2, MAT.SOLID);
      s.rect(15, 48, 34, 4, TM.md, 2, MAT.SOLID);
      // 厚实榆木案面（左上受天光偏暖亮，右下偏暗）(part 3)
      s.box25D(7, 30, 50, 16, 6, TM, 3, MAT.SOLID);
      s.rect(9, 31, 44, 2, TM.hi, 3, MAT.SOLID);
      // 展开的宣纸星图卷轴 (part 4)
      s.rect(14, 29, 24, 12, PA.b, 4, MAT.SOLID);
      s.rect(14, 29, 20, 4, PA.hi, 4, MAT.SOLID);
      s.rect(14, 38, 24, 3, PA.md, 4, MAT.SOLID);
      // 卷轴青铜轴头与星轨墨线
      s.rect(12, 28, 3, 14, BZ.lt, 5, MAT.METAL);
      s.rect(37, 28, 3, 14, BZ.md, 5, MAT.METAL);
      s.line(17, 32, 26, 36, JD.md, 5, MAT.SOLID, { w: 1, pp: true });
      s.line(26, 36, 34, 32, JD.b, 5, MAT.SOLID, { w: 1, pp: true });
      s.rect(25, 35, 2, 2, GD.hi, 5, MAT.SPARKLE);
      // 右侧黄铜浑仪罗盘 + 砚台书简 (part 6)
      s.disc(46, 32, 5.2, 5.2, BZ.md, 6, MAT.METAL);
      s.disc(45.2, 31.2, 4.0, 4.0, BZ.lt, 6, MAT.METAL);
      s.disc(45.5, 31.5, 2.2, 2.2, JD.lt, 6, MAT.CRYSTAL);
      s.px(44, 30, '#ffffff', 6, MAT.SPARKLE);
      // 案前朱漆垂帘铭牌
      s.rect(24, 44, 16, 11, PALETTES.lacquer.md, 7, MAT.SOLID);
      s.rect(25, 44, 12, 3, PALETTES.lacquer.lt, 7, MAT.SOLID);
      s.rect(29, 47, 6, 4, GD.lt, 7, MAT.METAL);
    }, { profile: 'building' });

    // 三阶：星枢精密研究台（玄铁精钢主控台 + 双侧仪表盘 + 悬浮青玉全息星棱，稀疏自发光）
    const PL = ramp('#4c6a84', { warm: '#b8d7f0', cool: '#182436' });
    bank.buildings.hi_tech_research_bench = makeHdSprite(64, 72, 32, 36, (s) => {
      // 重型玄铁八角底座 (part 1, botPad=3 -> y=68)
      s.box25D(6, 51, 52, 13, 4, IK, 1, MAT.METAL);
      s.rect(8, 52, 44, 2, PL.lt, 1, MAT.METAL);
      // 精密机箱主体与左右散热栅格 (part 2)
      s.box25D(8, 32, 48, 24, 6, PL, 2, MAT.METAL);
      s.rect(10, 33, 40, 3, PL.hi, 2, MAT.METAL);
      // 左右金色铜管导管 (part 3)
      s.rect(9, 40, 6, 12, BZ.b, 3, MAT.METAL);
      s.rect(9, 40, 3, 12, BZ.hi, 3, MAT.METAL);
      s.rect(49, 40, 6, 12, BZ.dk, 3, MAT.METAL);
      // 控制台微亮屏幕与键盘区 (part 4)
      s.rect(18, 41, 28, 9, IK.dk, 4, MAT.SOLID);
      s.rect(20, 43, 10, 4, JD.b, 4, MAT.EMISSIVE);
      s.rect(34, 43, 8, 2, GD.lt, 4, MAT.EMISSIVE);
      // 中央悬浮全息青玉星棱与双轨仪环 (part 5)
      s.box25D(22, 26, 20, 8, 3, BZ, 5, MAT.METAL);
      s.disc(32, 17, 7.2, 9.2, JD.b, 6, MAT.CRYSTAL | MAT.EMISSIVE);
      s.disc(31, 15.5, 5.0, 6.6, JD.lt, 6, MAT.CRYSTAL | MAT.EMISSIVE);
      s.disc(30, 14, 2.8, 3.6, JD.hi, 6, MAT.CRYSTAL | MAT.EMISSIVE);
      s.rect(29, 12, 2, 2, '#ffffff', 6, MAT.SPARKLE);
      // 仪环斜弧（顶部左亮右暗）
      s.curve(18, 22, 32, 10, 46, 22, GD.lt, { part: 7, mat: MAT.METAL, r: 1 });
      s.curve(20, 23, 32, 28, 44, 23, BZ.b, { part: 7, mat: MAT.METAL, r: 1 });
    }, { profile: 'building' });
  }
}
