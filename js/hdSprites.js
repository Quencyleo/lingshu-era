// 《灵枢纪元》v6.0.0 Milestone 2B —— 2x 高密像素（64×64 ~ 128×152）2.5D 立体建筑、动态自动化、分层林木与植物级作物引擎
// 彻底终结“格子上贴张纸”与放大模糊感：
//   · 所有立式机械与房屋采用 64×88 / 64×96 / 128×152 离屏高密画布，带 drawW / drawH 向上自然探出格子顶部 12~18px！
//   · 自动化机械（传送带/分流器/矿脉钻机/高炉/自动装配机/反应堆/巨仓）具备立体石基座、铆钉铁架、往复钻头、喷火炉膛、焊接机械臂！
//   · 林木采用 96×128（世界尺寸 48×64）盘根树干 + 5 层体积树冠明暗团簇；全作物采用 64×72 四阶段真实植物形态！

import { CROPS } from './config.js';

function makeHdCanvas(pxW, pxH, drawW, drawH, drawFn) {
  const c = document.createElement('canvas');
  c.width = pxW;
  c.height = pxH;
  c.drawW = drawW;
  c.drawH = drawH;
  c.hdScale = pxW / Math.max(1, drawW);
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  drawFn(ctx, pxW, pxH);
  // 1px 高密柔和深色描边（仅描外轮廓透明邻域，令高密像素在任意地表上立体锐利！）
  const img = ctx.getImageData(0, 0, pxW, pxH);
  const src = new Uint8ClampedArray(img.data);
  const dst = img.data;
  for (let y = 1; y < pxH - 1; y++) {
    for (let x = 1; x < pxW - 1; x++) {
      const idx = (y * pxW + x) * 4;
      if (src[idx + 3] > 0) continue;
      if (
        src[((y - 1) * pxW + x) * 4 + 3] > 180 ||
        src[((y + 1) * pxW + x) * 4 + 3] > 180 ||
        src[(y * pxW + x - 1) * 4 + 3] > 180 ||
        src[(y * pxW + x + 1) * 4 + 3] > 180
      ) {
        dst[idx] = 16;
        dst[idx + 1] = 20;
        dst[idx + 2] = 26;
        dst[idx + 3] = 225;
      }
    }
  }
  ctx.putImageData(img, 0, 0);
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
}
