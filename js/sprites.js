// 程序化 HD 像素风艺术精灵库 (32×32 地形/建筑/作物/灵兽 · 24×32 精致角色 · 40×40 现代废墟 · 48×48 Boss/奇观 · 16×16 道具图标)
// 全纯代码离屏 Canvas 生成，imageSmoothingEnabled = false，启动缓存 60FPS 零开销！
import { registerPastoralSprites } from './pastoralSprites.js';
import { registerRanchSprites } from './ranchSprites.js';
import { registerFortressSprites } from './fortressSprites.js';
import { registerLivingWorldSprites } from './livingWorldSprites.js';
import { registerHdSprites } from './hdSprites.js';
import { registerHdBuildingsSect } from './hdBuildingsSect.js';
import { registerHdBuildingsIndustry, registerFactoryKineticBehaviors } from './hdBuildingsIndustry.js';
import { registerArsenalSprites } from './arsenalCatalog.js';
import { registerCavernArt } from './cavernArt.js';
import { APPEARANCE_SCHEMA, normalizeAppearance, encodeAppearancePortraitKey } from './portraits.js';

function makeSprite(w, h, drawFn) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.imageSmoothingEnabled = false;
  drawFn(ctx, w, h);
  return c;
}

function px(ctx, x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(Math.floor(x), Math.floor(y), Math.floor(w), Math.floor(h));
}

// 严格像素级 Bresenham 直线（绝无抗锯齿糊边）
function pxLine(ctx, x0, y0, x1, y1, color, thick = 1) {
  x0 = Math.floor(x0); y0 = Math.floor(y0);
  x1 = Math.floor(x1); y1 = Math.floor(y1);
  ctx.fillStyle = color;
  const dx = Math.abs(x1 - x0), sx = x0 < x1 ? 1 : -1;
  const dy = -Math.abs(y1 - y0), sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  while (true) {
    ctx.fillRect(x0, y0, thick, thick);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x0 += sx; }
    if (e2 <= dx) { err += dx; y0 += sy; }
  }
}

// 严格像素级填充椭圆（零模糊边缘，适合屋顶穹顶、龟甲、头盔、灵珠、树冠）
function pxEllipse(ctx, cx, cy, rx, ry, color) {
  ctx.fillStyle = color;
  const x0 = Math.floor(cx - rx), x1 = Math.ceil(cx + rx);
  const y0 = Math.floor(cy - ry), y1 = Math.ceil(cy + ry);
  const rx2 = Math.max(0.5, rx * rx);
  const ry2 = Math.max(0.5, ry * ry);
  for (let y = y0; y <= y1; y++) {
    const dy = (y + 0.5) - cy;
    const termY = (dy * dy) / ry2;
    if (termY > 1) continue;
    for (let x = x0; x <= x1; x++) {
      const dx = (x + 0.5) - cx;
      if ((dx * dx) / rx2 + termY <= 1.0) {
        ctx.fillRect(x, y, 1, 1);
      }
    }
  }
}

// 严格像素级空心椭圆环
function pxRing(ctx, cx, cy, rxOut, ryOut, rxIn, ryIn, color) {
  ctx.fillStyle = color;
  const x0 = Math.floor(cx - rxOut), x1 = Math.ceil(cx + rxOut);
  const y0 = Math.floor(cy - ryOut), y1 = Math.ceil(cy + ryOut);
  for (let y = y0; y <= y1; y++) {
    const dy = (y + 0.5) - cy;
    for (let x = x0; x <= x1; x++) {
      const dx = (x + 0.5) - cx;
      const dOut = (dx * dx) / (rxOut * rxOut) + (dy * dy) / (ryOut * ryOut);
      const dIn = (dx * dx) / (rxIn * rxIn) + (dy * dy) / (ryIn * ryIn);
      if (dOut <= 1.0 && dIn >= 1.0) ctx.fillRect(x, y, 1, 1);
    }
  }
}

function drawGrid(ctx, rows, palette, ox = 0, oy = 0) {
  for (let y = 0; y < rows.length; y++) {
    const row = rows[y];
    for (let x = 0; x < row.length; x++) {
      const ch = row[x];
      if (ch !== '.' && ch !== ' ' && palette[ch]) {
        ctx.fillStyle = palette[ch];
        ctx.fillRect(ox + x, oy + y, 1, 1);
      }
    }
  }
}

function parseHex(hex) {
  const h = String(hex || '#000000').replace('#', '');
  const full = h.length === 3 ? h.split('').map(c => c + c).join('') : h.padEnd(6, '0');
  const n = parseInt(full.slice(0, 6), 16) || 0;
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function mixHex(hexA, hexB, t = 0.5) {
  const [ar, ag, ab] = parseHex(hexA);
  const [br, bg, bb] = parseHex(hexB);
  const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));
  const r = clamp(ar + (br - ar) * t);
  const g = clamp(ag + (bg - ag) * t);
  const b = clamp(ab + (bb - ab) * t);
  return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1);
}

function flipSpriteHoriz(src) {
  return makeSprite(src.width, src.height, (ctx, w) => {
    ctx.translate(w, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(src, 0, 0);
  });
}

// 1px 精准暗色外描边，让所有前景角色、灵兽、建筑、植物在地形上立体跳脱
function applyOutline(canvas, outlineHex = '#0c111a') {
  const w = canvas.width;
  const h = canvas.height;
  const ctx = canvas.getContext('2d');
  const img = ctx.getImageData(0, 0, w, h);
  const src = new Uint8ClampedArray(img.data);
  const dst = img.data;
  const [or, og, ob] = parseHex(outlineHex);

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = (y * w + x) * 4;
      if (src[idx + 3] > 20) continue;
      const hasNeighbor =
        (x > 0 && src[(y * w + (x - 1)) * 4 + 3] >= 180) ||
        (x < w - 1 && src[(y * w + (x + 1)) * 4 + 3] >= 180) ||
        (y > 0 && src[((y - 1) * w + x) * 4 + 3] >= 180) ||
        (y < h - 1 && src[((y + 1) * w + x) * 4 + 3] >= 180);
      if (hasNeighbor) {
        dst[idx] = or;
        dst[idx + 1] = og;
        dst[idx + 2] = ob;
        dst[idx + 3] = 255;
      }
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

function makeOutlinedSprite(w, h, outlineHex, drawFn, postFn = null) {
  const c = makeSprite(w, h, drawFn);
  applyOutline(c, outlineHex);
  if (postFn) {
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    postFn(ctx, w, h);
  }
  return c;
}

function hashPx(x, y, s = 1) {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(s, 1442695041);
  n = (n ^ (n >>> 13)) * 1274126177;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

const _LINEAGE_IDS_FALLBACK = Object.freeze([
  'human', 'fox_yaoxiu', 'tiger_yaoxiu', 'dragon_born',
  'lingyu', 'xuanjia', 'juxiong', 'jiou',
]);

// 24×32 真四向高清修仙人形绘制器（支持 south/east/north/west 四向 + 八大灵裔 + 十二发冠 + 八类配饰）
function makeHDHumanoid(cfg) {
  const rawDir = cfg.dir || 'south';
  const dir = (rawDir === 'east' || rawDir === 'north' || rawDir === 'west') ? rawDir : 'south';
  if (dir === 'west') {
    const eastSpr = makeHDHumanoid({ ...cfg, dir: 'east' });
    return flipSpriteHoriz(eastSpr);
  }

  const lineage = cfg.lineage || 'human';
  const hat = cfg.hat === 'hood' ? 'hood_cowl' : (cfg.hat || 'bun');
  const hair = cfg.hair || '#1f2937';
  const hairHi = mixHex(hair, '#ffffff', 0.24);
  const hairDk = mixHex(hair, '#090d16', 0.36);
  const skin = cfg.skin || '#f3cfa8';
  const skinShade = cfg.skinShade || mixHex(skin, '#6b3e26', 0.24);
  const skinHi = mixHex(skin, '#ffffff', 0.20);
  const robe = cfg.robe || '#19665c';
  const robeMid = cfg.robeMid || robe;
  const robeDark = cfg.robeDark || mixHex(robe, '#0a0f18', 0.42);
  const trim = cfg.trim || '#e2e8f0';
  const trimHi = cfg.trimHi || '#ffffff';
  const sleeve = cfg.sleeve || robe;
  const eyeCol = cfg.eyeCol || '#111827';
  const eyeGlint = cfg.eyeGlint || null;
  const belt = cfg.belt || '#e9c46a';
  const boot = cfg.boot || '#1e293b';

  const foxFur = hair;
  const foxFurTip = '#f8fafc';
  const foxInner = '#fecdd3';
  const tigerFur = (hair === '#e2e8f0' || hair === '#f1f5f9') ? '#e2e8f0' : mixHex(hair, '#d97706', 0.36);
  const tigerStripe = '#1c1917';
  const tigerInner = '#fde68a';
  const dragonHorn = '#e9c46a';
  const dragonHornHi = '#fef3c7';
  const dragonScale = mixHex(robeMid, '#10b981', 0.36);
  const dragonScaleDk = mixHex(dragonScale, '#061a14', 0.40);
  // 太虚羽裔（青鸾感气仙翎与流云披帛）
  const featherBase = '#5cdbc8';
  const featherTip = '#f4fffd';
  const silkRibbon = '#7ef2e2';
  // 玄面游侠（玄铁暗金半面甲与沧桑玄氅）
  const maskIron = '#2b3342';
  const maskIronDk = '#151a24';
  const maskGold = '#dcaa45';
  const cloakCol = mixHex(robeDark, '#1a1f2c', 0.55);
  const cloakDk = mixHex(cloakCol, '#080a10', 0.45);
  // 昆仑巨灵（北境雪狼白裘与古巫金纹）
  const snowFur = '#edeae1';
  const snowFurHi = '#ffffff';
  const snowFurMd = '#b6bac4';
  // 天工偃甲（白玉青瓷面庞 + 墨家青铜齿轮 + 八卦灵炉）
  const porcelain = '#efe9dc';
  const porcelainShade = '#cdc6b8';
  const autoBrass = '#c08a3a';
  const autoBrassHi = '#f3d078';
  const autoCore = '#58f8ec';
  const faceSkin = lineage === 'jiou' ? porcelain : skin;
  const faceShade = lineage === 'jiou' ? porcelainShade : skinShade;

  const handCol = lineage === 'jiou' ? autoBrass : faceSkin;

  return makeOutlinedSprite(24, 32, cfg.outline || '#0a0e18', (ctx) => {
    if (dir === 'north') {
      // NORTH：真正背面视图（无眼无面，展示发冠、披风、雪狼裘、仙翎、八卦背炉与灵尾）
      if (lineage === 'lingyu') {
        px(ctx, 2, 13, 20, 2, silkRibbon);
        px(ctx, 2, 15, 2, 3, featherTip);
        px(ctx, 20, 15, 2, 3, featherTip);
      }

      px(ctx, 7, 26, 4, 4, '#1e293b');
      px(ctx, 13, 26, 4, 4, '#1e293b');
      px(ctx, 6, 28, 5, 2, boot);
      px(ctx, 13, 28, 5, 2, boot);

      px(ctx, 6, 14, 12, 12, robe);
      px(ctx, 8, 15, 8, 10, robeMid);
      px(ctx, 11, 15, 2, 10, robeDark);
      px(ctx, 7, 25, 10, 2, robeDark);
      if (lineage === 'juxiong') {
        px(ctx, 3, 14, 4, 8, sleeve);
        px(ctx, 17, 14, 4, 8, sleeve);
      } else {
        px(ctx, 4, 14, 3, 8, sleeve);
        px(ctx, 17, 14, 3, 8, sleeve);
      }
      if (lineage === 'jiou') {
        px(ctx, 4, 17, 3, 1, autoBrass);
        px(ctx, 17, 17, 3, 1, autoBrass);
      }
      px(ctx, 4, 21, 2, 2, handCol);
      px(ctx, 18, 21, 2, 2, handCol);

      px(ctx, 6, 21, 12, 2, belt);
      px(ctx, 10, 21, 4, 3, belt);
      px(ctx, 11, 22, 2, 3, trim);

      if (cfg.pauldron && lineage !== 'juxiong' && lineage !== 'xuanjia') {
        px(ctx, 3, 14, 4, 3, cfg.pauldron);
        px(ctx, 17, 14, 4, 3, cfg.pauldron);
      }

      if (lineage === 'xuanjia') {
        px(ctx, 6, 14, 12, 10, cloakDk);
        px(ctx, 7, 15, 10, 8, cloakCol);
        px(ctx, 6, 23, 12, 1, maskGold);
      } else if (lineage === 'juxiong') {
        px(ctx, 3, 13, 18, 4, snowFur);
        px(ctx, 4, 13, 16, 1, snowFurHi);
        px(ctx, 5, 17, 14, 1, snowFurMd);
      }

      if (cfg.backpack) {
        px(ctx, 6, 13, 12, 10, '#b45309');
        px(ctx, 7, 14, 10, 8, '#d97706');
        px(ctx, 8, 15, 8, 5, '#facc15');
        px(ctx, 10, 16, 4, 2, '#38f9d7');
      }
      if (cfg.ribbon && lineage !== 'lingyu') {
        pxLine(ctx, 3, 14, 5, 23, cfg.ribbon, 2);
        pxLine(ctx, 20, 14, 18, 23, cfg.ribbon, 2);
        px(ctx, 5, 14, 14, 2, cfg.ribbon);
      }
      if (cfg.scarf) {
        px(ctx, 7, 12, 10, 3, cfg.scarf);
        px(ctx, 11, 15, 3, 5, cfg.scarf);
        px(ctx, 12, 16, 1, 4, mixHex(cfg.scarf, '#ffffff', 0.22));
      }

      px(ctx, 7, 4, 10, 9, hair);
      px(ctx, 8, 12, 8, 2, faceShade);

      const drawFullBackHair = () => {
        px(ctx, 7, 4, 10, 9, hair);
        px(ctx, 8, 5, 8, 2, hairHi);
        px(ctx, 7, 11, 10, 2, hairDk);
      };

      if (hat === 'crown') {
        drawFullBackHair();
        px(ctx, 9, 1, 6, 3, '#e9c46a');
        px(ctx, 10, 1, 4, 1, '#fef08a');
        px(ctx, 6, 6, 12, 10, hair);
        px(ctx, 7, 7, 10, 2, hairHi);
        px(ctx, 7, 14, 10, 2, hairDk);
      } else if (hat === 'bun') {
        drawFullBackHair();
        px(ctx, 10, 1, 4, 3, hair);
        px(ctx, 8, 2, 8, 1, '#d4a373');
        px(ctx, 15, 2, 1, 1, '#fef08a');
      } else if (hat === 'ponytail') {
        drawFullBackHair();
        px(ctx, 10, 3, 4, 2, '#38f9d7');
        px(ctx, 11, 3, 2, 1, '#e9c46a');
        px(ctx, 9, 5, 6, 12, hair);
        px(ctx, 10, 6, 4, 2, hairHi);
        px(ctx, 10, 16, 4, 3, hairDk);
        px(ctx, 11, 19, 2, 1, hair);
      } else if (hat === 'long_loose') {
        px(ctx, 5, 3, 14, 18, hair);
        px(ctx, 7, 6, 10, 2, hairHi);
        px(ctx, 6, 13, 12, 2, hairHi);
        px(ctx, 6, 19, 12, 3, hairDk);
        px(ctx, 6, 5, 12, 1, trim);
      } else if (hat === 'twin_buns') {
        drawFullBackHair();
        px(ctx, 4, 2, 3, 4, hair);
        px(ctx, 17, 2, 3, 4, hair);
        px(ctx, 5, 5, 2, 1, '#f43f5e');
        px(ctx, 17, 5, 2, 1, '#f43f5e');
        px(ctx, 5, 6, 1, 4, '#e9c46a');
        px(ctx, 18, 6, 1, 4, '#e9c46a');
      } else if (hat === 'bamboo_hat') {
        px(ctx, 7, 8, 10, 6, hair);
        px(ctx, 10, 1, 4, 2, '#f3d5a5');
        px(ctx, 6, 3, 12, 2, '#d4a373');
        px(ctx, 2, 5, 20, 3, '#b5834d');
        px(ctx, 3, 6, 18, 1, '#e9c46a');
        px(ctx, 4, 8, 16, 1, '#7c5329');
      } else if (hat === 'hood_cowl') {
        px(ctx, 8, 2, 8, 1, robeMid);
        px(ctx, 6, 3, 12, 10, robe);
        px(ctx, 7, 4, 10, 7, robeMid);
        px(ctx, 5, 12, 14, 5, robe);
        px(ctx, 7, 16, 10, 2, robeDark);
        px(ctx, 6, 16, 12, 1, maskGold);
      } else if (hat === 'goggles') {
        drawFullBackHair();
        px(ctx, 6, 7, 12, 2, '#92400e');
        px(ctx, 11, 7, 2, 2, '#e9c46a');
      } else if (hat === 'helm') {
        px(ctx, 6, 3, 12, 7, '#94a3b8');
        px(ctx, 7, 4, 10, 1, '#e9c46a');
        px(ctx, 6, 10, 12, 3, '#475569');
        px(ctx, 11, 1, 2, 11, '#ef4444');
        px(ctx, 11, 2, 1, 8, '#fca5a5');
      } else if (hat === 'feather_crest') {
        drawFullBackHair();
        px(ctx, 10, 5, 4, 2, '#e9c46a');
        pxLine(ctx, 10, 5, 5, 1, '#f8fafc', 2);
        pxLine(ctx, 13, 5, 18, 1, '#f8fafc', 2);
        px(ctx, 5, 1, 2, 2, '#38f9d7');
        px(ctx, 17, 1, 2, 2, '#38f9d7');
      } else if (hat === 'braid_band') {
        drawFullBackHair();
        px(ctx, 6, 6, 12, 2, trim);
        px(ctx, 11, 6, 2, 2, trimHi);
        px(ctx, 8, 8, 2, 4, trim);
        px(ctx, 14, 8, 2, 4, trim);
        for (let by = 8; by <= 19; by += 2) {
          px(ctx, 10, by, 4, 2, (by % 4 === 0) ? hair : hairHi);
        }
        px(ctx, 11, 20, 2, 1, '#e9c46a');
      } else if (hat === 'shaved') {
        const stub = mixHex(faceSkin, hair, 0.34);
        px(ctx, 7, 4, 10, 8, stub);
        px(ctx, 9, 12, 6, 2, faceShade);
        px(ctx, 6, 8, 1, 3, faceShade);
        px(ctx, 17, 8, 1, 3, faceShade);
      } else if (hat === 'merchant') {
        px(ctx, 11, 1, 2, 2, '#38f9d7');
        px(ctx, 7, 2, 10, 4, '#b91c1c');
        px(ctx, 5, 5, 14, 2, '#e9c46a');
        px(ctx, 7, 7, 10, 6, hair);
      } else if (hat === 'fairy') {
        px(ctx, 9, 1, 6, 2, '#e9c46a');
        px(ctx, 5, 3, 14, 19, '#e2e8f0');
        px(ctx, 7, 6, 10, 2, '#ffffff');
        px(ctx, 6, 18, 12, 4, '#cbd5e1');
      } else {
        drawFullBackHair();
      }

      if (lineage === 'fox_yaoxiu') {
        px(ctx, 6, 2, 3, 4, foxFur); px(ctx, 7, 1, 1, 2, foxFurTip); px(ctx, 7, 3, 1, 2, hairDk);
        px(ctx, 15, 2, 3, 4, foxFur); px(ctx, 16, 1, 1, 2, foxFurTip); px(ctx, 16, 3, 1, 2, hairDk);
        px(ctx, 11, 21, 5, 4, foxFur);
        px(ctx, 14, 18, 6, 6, foxFur);
        px(ctx, 16, 15, 5, 5, foxFur);
        px(ctx, 15, 22, 4, 2, hairDk);
        px(ctx, 18, 14, 4, 4, foxFurTip);
      } else if (lineage === 'tiger_yaoxiu') {
        px(ctx, 6, 2, 3, 3, tigerStripe); px(ctx, 7, 3, 1, 1, '#f8fafc');
        px(ctx, 15, 2, 3, 3, tigerStripe); px(ctx, 16, 3, 1, 1, '#f8fafc');
        px(ctx, 11, 22, 4, 3, tigerFur);
        px(ctx, 14, 21, 3, 3, tigerStripe);
        px(ctx, 16, 19, 3, 3, tigerFur);
        px(ctx, 18, 17, 3, 3, tigerStripe);
        px(ctx, 19, 15, 2, 3, tigerFur);
        px(ctx, 20, 15, 1, 1, tigerStripe);
      } else if (lineage === 'dragon_born') {
        px(ctx, 5, 1, 2, 4, dragonHorn); px(ctx, 7, 3, 2, 2, dragonHorn); px(ctx, 5, 1, 1, 2, dragonHornHi);
        px(ctx, 17, 1, 2, 4, dragonHorn); px(ctx, 15, 3, 2, 2, dragonHorn); px(ctx, 18, 1, 1, 2, dragonHornHi);
        px(ctx, 10, 22, 4, 3, dragonScale);
        px(ctx, 13, 23, 4, 3, dragonScale);
        px(ctx, 16, 24, 4, 3, dragonScaleDk);
        px(ctx, 19, 23, 3, 2, dragonScale);
        px(ctx, 12, 22, 1, 1, dragonHorn);
        px(ctx, 15, 23, 1, 1, dragonHorn);
        px(ctx, 18, 24, 1, 1, dragonHorn);
        px(ctx, 21, 22, 1, 2, dragonHornHi);
      } else if (lineage === 'lingyu' && hat !== 'hood_cowl') {
        pxLine(ctx, 5, 8, 2, 5, featherBase, 1); px(ctx, 2, 5, 1, 1, featherTip); px(ctx, 4, 9, 2, 1, featherBase);
        pxLine(ctx, 18, 8, 21, 5, featherBase, 1); px(ctx, 21, 5, 1, 1, featherTip); px(ctx, 18, 9, 2, 1, featherBase);
      } else if (lineage === 'jiou') {
        if (hat !== 'hood_cowl' && hat !== 'bamboo_hat') {
          px(ctx, 15, 6, 3, 3, autoBrass); px(ctx, 16, 7, 1, 1, autoCore);
        }
        px(ctx, 9, 15, 6, 6, autoBrass);
        px(ctx, 10, 16, 4, 4, '#10242c');
        px(ctx, 11, 17, 2, 2, autoCore);
        px(ctx, 11, 17, 1, 1, '#ffffff');
      }
      if (cfg.monocle) {
        px(ctx, 17, 9, 1, 2, maskGold);
      }
      return;
    }

    if (dir === 'east') {
      // EAST：真正右向侧面像
      if (lineage === 'lingyu') {
        pxLine(ctx, 2, 14, 8, 14, silkRibbon, 1);
        px(ctx, 2, 15, 2, 2, featherTip);
      } else if (lineage === 'fox_yaoxiu') {
        px(ctx, 3, 18, 6, 6, foxFur);
        px(ctx, 2, 16, 5, 5, foxFur);
        px(ctx, 5, 22, 4, 2, hairDk);
        px(ctx, 1, 15, 3, 4, foxFurTip);
      } else if (lineage === 'tiger_yaoxiu') {
        px(ctx, 6, 21, 4, 3, tigerFur);
        px(ctx, 4, 19, 3, 3, tigerStripe);
        px(ctx, 2, 17, 3, 3, tigerFur);
        px(ctx, 2, 16, 2, 2, tigerStripe);
      } else if (lineage === 'dragon_born') {
        px(ctx, 5, 22, 5, 3, dragonScale);
        px(ctx, 2, 21, 4, 3, dragonScaleDk);
        px(ctx, 1, 20, 2, 2, dragonScale);
        px(ctx, 7, 21, 1, 1, dragonHorn);
        px(ctx, 4, 20, 1, 1, dragonHorn);
        px(ctx, 1, 19, 1, 2, dragonHornHi);
      } else if (lineage === 'xuanjia') {
        px(ctx, 4, 14, 4, 10, cloakDk);
        px(ctx, 5, 15, 3, 8, cloakCol);
        px(ctx, 4, 23, 4, 1, maskGold);
      }
      if (cfg.ribbon && lineage !== 'lingyu') {
        pxLine(ctx, 3, 15, 7, 23, cfg.ribbon, 2);
      }
      if (cfg.backpack) {
        px(ctx, 4, 13, 5, 9, '#b45309');
        px(ctx, 5, 14, 3, 7, '#facc15');
        px(ctx, 5, 15, 2, 2, '#38f9d7');
      }

      px(ctx, 8, 26, 4, 4, '#111827');
      px(ctx, 12, 26, 4, 4, '#1e293b');
      px(ctx, 8, 28, 4, 2, mixHex(boot, '#000000', 0.28));
      px(ctx, 12, 28, 5, 2, boot);

      const torsoX = lineage === 'juxiong' ? 7 : 8;
      const torsoW = lineage === 'juxiong' ? 10 : 9;
      px(ctx, torsoX, 14, torsoW, 12, robe);
      px(ctx, torsoX + 3, 15, torsoW - 3, 10, robeMid);
      px(ctx, torsoX + torsoW - 2, 14, 2, 12, trim);
      px(ctx, torsoX + torsoW - 1, 15, 1, 10, trimHi);
      px(ctx, torsoX, 25, torsoW, 2, robeDark);
      px(ctx, torsoX, 21, torsoW, 2, belt);
      if (cfg.jadeBelt) px(ctx, torsoX + torsoW - 2, 21, 2, 3, '#38f9d7');

      if (lineage === 'xuanjia') {
        px(ctx, 7, 14, 10, 3, cloakCol);
        px(ctx, 15, 15, 2, 2, maskGold);
      } else if (lineage === 'juxiong') {
        px(ctx, 6, 14, 11, 3, snowFur);
        px(ctx, 7, 14, 9, 1, snowFurHi);
        px(ctx, 7, 20, 10, 3, autoBrass);
        px(ctx, 14, 20, 3, 3, '#56cfa2');
      } else if (lineage === 'jiou') {
        px(ctx, 14, 16, 3, 4, autoBrass);
        px(ctx, 15, 17, 2, 2, autoCore);
      }

      // 全八大灵裔统一为清晰东方式侧颜
      px(ctx, 8, 7, 9, 7, faceSkin);
      px(ctx, 10, 13, 7, 1, faceShade);
      if (lineage === 'tiger_yaoxiu') {
        px(ctx, 16, 10, 3, 3, faceSkin);
        px(ctx, 18, 10, 1, 1, '#1c1917');
        px(ctx, 14, 11, 2, 1, tigerStripe);
      } else {
        px(ctx, 17, 10, 1, 2, faceSkin);
      }
      const sideEyeCol = lineage === 'jiou' ? '#2cc8bc' : eyeCol;
      px(ctx, 14, 9, 2, 2, sideEyeCol);
      if (eyeGlint || lineage === 'jiou') px(ctx, 15, 9, 1, 1, eyeGlint || '#ffffff');

      if (lineage === 'lingyu') {
        px(ctx, 16, 7, 1, 1, autoCore);
      } else if (lineage === 'juxiong') {
        px(ctx, 16, 7, 1, 1, maskGold);
        px(ctx, 13, 11, 2, 1, maskGold);
      } else if (lineage === 'jiou') {
        px(ctx, 16, 7, 1, 1, autoCore);
        px(ctx, 12, 12, 1, 2, maskGold);
      } else if (lineage === 'xuanjia') {
        px(ctx, 12, 11, 6, 3, maskIron);
        px(ctx, 13, 13, 4, 1, maskIronDk);
        px(ctx, 12, 11, 6, 1, maskGold);
        px(ctx, 9, 11, 3, 1, maskIronDk);
      }

      const drawSideHairCap = () => {
        px(ctx, 7, 4, 9, 4, hair);
        px(ctx, 7, 7, 4, 6, hair);
        px(ctx, 8, 5, 6, 1, hairHi);
      };

      if (hat === 'crown') {
        drawSideHairCap();
        px(ctx, 9, 1, 5, 3, '#e9c46a');
        px(ctx, 11, 1, 2, 1, '#fef08a');
        px(ctx, 5, 7, 4, 10, hair);
      } else if (hat === 'bun') {
        drawSideHairCap();
        px(ctx, 7, 1, 4, 3, hair);
        px(ctx, 5, 2, 7, 1, '#d4a373');
      } else if (hat === 'ponytail') {
        drawSideHairCap();
        px(ctx, 6, 4, 3, 2, '#38f9d7');
        px(ctx, 7, 4, 1, 1, '#e9c46a');
        px(ctx, 2, 4, 5, 10, hair);
        px(ctx, 3, 5, 3, 2, hairHi);
        px(ctx, 2, 13, 3, 3, hairDk);
      } else if (hat === 'long_loose') {
        px(ctx, 7, 3, 10, 4, hair);
        px(ctx, 8, 5, 9, 1, trim);
        px(ctx, 4, 6, 6, 15, hair);
        px(ctx, 5, 9, 4, 2, hairHi);
        px(ctx, 4, 18, 5, 3, hairDk);
      } else if (hat === 'twin_buns') {
        drawSideHairCap();
        px(ctx, 7, 2, 4, 4, hair);
        px(ctx, 8, 5, 2, 1, '#f43f5e');
        px(ctx, 6, 6, 2, 4, '#e9c46a');
      } else if (hat === 'bamboo_hat') {
        px(ctx, 7, 7, 4, 6, hair);
        px(ctx, 10, 1, 5, 2, '#f3d5a5');
        px(ctx, 6, 3, 13, 2, '#d4a373');
        px(ctx, 2, 5, 20, 2, '#b5834d');
        px(ctx, 4, 6, 17, 1, '#e9c46a');
        px(ctx, 12, 8, 1, 6, '#7c5329');
      } else if (hat === 'hood_cowl') {
        px(ctx, 7, 2, 8, 1, robeMid);
        px(ctx, 5, 3, 11, 4, robe);
        px(ctx, 15, 5, 2, 2, maskGold);
        px(ctx, 4, 6, 6, 10, robe);
        px(ctx, 5, 15, 5, 1, maskGold);
      } else if (hat === 'goggles') {
        drawSideHairCap();
        px(ctx, 7, 5, 9, 2, '#b45309');
        px(ctx, 14, 4, 4, 3, '#38bdf8');
        px(ctx, 15, 4, 2, 1, '#e0f2fe');
      } else if (hat === 'helm') {
        px(ctx, 6, 3, 11, 5, '#94a3b8');
        px(ctx, 16, 6, 2, 1, '#cbd5e1');
        px(ctx, 7, 4, 9, 1, '#e9c46a');
        px(ctx, 6, 8, 4, 4, '#475569');
        px(ctx, 3, 1, 8, 3, '#ef4444');
        px(ctx, 2, 2, 3, 2, '#dc2626');
      } else if (hat === 'feather_crest') {
        drawSideHairCap();
        px(ctx, 8, 5, 9, 1, '#e9c46a');
        pxLine(ctx, 11, 5, 3, 1, '#f8fafc', 2);
        px(ctx, 2, 1, 3, 2, '#38f9d7');
      } else if (hat === 'braid_band') {
        drawSideHairCap();
        px(ctx, 7, 5, 10, 2, trim);
        px(ctx, 6, 5, 2, 2, trimHi);
        px(ctx, 3, 7, 3, 4, trim);
        for (let by = 8; by <= 17; by += 2) {
          px(ctx, 6, by, 3, 2, (by % 4 === 0) ? hair : hairHi);
        }
      } else if (hat === 'shaved') {
        const stub = mixHex(faceSkin, hair, 0.34);
        px(ctx, 7, 4, 9, 4, stub);
        px(ctx, 10, 9, 2, 3, faceShade);
      } else if (hat === 'merchant') {
        px(ctx, 11, 1, 2, 2, '#38f9d7');
        px(ctx, 7, 2, 10, 4, '#b91c1c');
        px(ctx, 6, 5, 13, 2, '#e9c46a');
        px(ctx, 7, 7, 4, 5, hair);
      } else if (hat === 'fairy') {
        px(ctx, 10, 1, 4, 2, '#e9c46a');
        px(ctx, 7, 3, 10, 4, '#f8fafc');
        px(ctx, 4, 6, 6, 15, '#e2e8f0');
      } else {
        drawSideHairCap();
      }

      if (lineage === 'fox_yaoxiu') {
        px(ctx, 9, 1, 3, 5, foxFur);
        px(ctx, 10, 1, 1, 1, foxFurTip);
        px(ctx, 11, 2, 1, 3, foxInner);
      } else if (lineage === 'tiger_yaoxiu') {
        px(ctx, 8, 2, 3, 3, tigerFur);
        px(ctx, 8, 2, 1, 2, tigerStripe);
        px(ctx, 10, 3, 1, 1, tigerInner);
      } else if (lineage === 'dragon_born') {
        pxLine(ctx, 11, 4, 5, 1, dragonHorn, 2);
        px(ctx, 4, 1, 2, 1, dragonHornHi);
      } else if (lineage === 'lingyu' && hat !== 'hood_cowl') {
        px(ctx, 10, 9, 1, 1, maskGold);
        pxLine(ctx, 9, 9, 4, 5, featherBase, 1); px(ctx, 4, 5, 1, 1, featherTip);
        pxLine(ctx, 9, 10, 5, 9, featherBase, 1);
      } else if (lineage === 'jiou' && hat !== 'hood_cowl' && hat !== 'bamboo_hat') {
        px(ctx, 9, 7, 3, 3, autoBrass); px(ctx, 10, 8, 1, 1, autoCore);
      }

      px(ctx, 10, 15, 3, 7, sleeve);
      if (lineage === 'jiou') px(ctx, 10, 18, 3, 1, autoBrass);
      px(ctx, 11, 21, 2, 2, handCol);
      if (cfg.pauldron && lineage !== 'juxiong' && lineage !== 'xuanjia') {
        px(ctx, 9, 14, 4, 3, cfg.pauldron);
      }

      if (cfg.blush && lineage !== 'xuanjia') px(ctx, 13, 11, 2, 1, '#fda4af');
      if (cfg.lotusMark) px(ctx, 15, 7, 2, 2, '#f43f5e');
      if (cfg.scar && lineage !== 'xuanjia') pxLine(ctx, 12, 10, 14, 12, '#9f1239', 1);
      if (cfg.monocle) {
        // 墨家铜镜（小圆青铜框 + 微光镜片 + 金链）
        px(ctx, 14, 8, 3, 1, autoBrassHi); px(ctx, 14, 11, 3, 1, autoBrass);
        px(ctx, 14, 9, 1, 2, autoBrass); px(ctx, 16, 9, 1, 2, '#a8fcff');
        px(ctx, 12, 11, 2, 1, maskGold);
      }
      if (cfg.beard && lineage !== 'xuanjia' && lineage !== 'jiou') {
        const bMain = cfg.beardColor || hair;
        px(ctx, 13, 12, 4, 3, bMain);
        px(ctx, 14, 14, 3, 2, bMain);
      }
      if (cfg.scarf) {
        px(ctx, 8, 13, 9, 2, cfg.scarf);
        px(ctx, 4, 14, 5, 3, cfg.scarf);
        px(ctx, 3, 16, 3, 2, mixHex(cfg.scarf, '#ffffff', 0.18));
      }
      return;
    }

    // SOUTH：正面高清视图
    if (lineage === 'lingyu') {
      px(ctx, 2, 13, 20, 2, silkRibbon);
      px(ctx, 2, 15, 2, 3, featherTip);
      px(ctx, 20, 15, 2, 3, featherTip);
    } else if (lineage === 'fox_yaoxiu') {
      px(ctx, 17, 19, 5, 6, foxFur);
      px(ctx, 19, 17, 3, 4, foxFurTip);
      px(ctx, 17, 24, 4, 2, hairDk);
    } else if (lineage === 'tiger_yaoxiu') {
      px(ctx, 18, 20, 4, 2, tigerFur);
      px(ctx, 19, 22, 3, 2, tigerStripe);
      px(ctx, 18, 24, 3, 2, tigerFur);
    } else if (lineage === 'dragon_born') {
      px(ctx, 18, 21, 4, 4, dragonScale);
      px(ctx, 20, 20, 2, 2, dragonHorn);
      px(ctx, 19, 24, 3, 2, dragonScaleDk);
    } else if (lineage === 'xuanjia') {
      px(ctx, 3, 15, 3, 9, cloakDk);
      px(ctx, 4, 16, 2, 7, cloakCol);
      px(ctx, 18, 15, 3, 9, cloakDk);
      px(ctx, 18, 16, 2, 7, cloakCol);
    }

    if (cfg.ribbon && lineage !== 'lingyu') {
      pxLine(ctx, 2, 13, 5, 22, cfg.ribbon, 2);
      pxLine(ctx, 21, 13, 18, 22, cfg.ribbon, 2);
    }
    if (cfg.backpack) {
      px(ctx, 2, 12, 5, 10, '#d97706');
      px(ctx, 3, 13, 3, 8, '#facc15');
      px(ctx, 3, 14, 2, 2, '#38f9d7');
      px(ctx, 18, 16, 4, 5, '#f59e0b');
      px(ctx, 19, 17, 2, 3, '#fef08a');
    }

    px(ctx, 7, 26, 4, 4, '#1e293b');
    px(ctx, 13, 26, 4, 4, '#1e293b');
    px(ctx, 6, 28, 5, 2, boot);
    px(ctx, 13, 28, 5, 2, boot);

    px(ctx, 6, 14, 12, 12, robe);
    px(ctx, 7, 15, 10, 10, robeMid);
    px(ctx, 10, 14, 4, 12, trim);
    px(ctx, 11, 15, 2, 10, trimHi);
    if (lineage === 'juxiong') {
      px(ctx, 3, 14, 4, 8, sleeve);
      px(ctx, 17, 14, 4, 8, sleeve);
    } else {
      px(ctx, 4, 14, 3, 8, sleeve);
      px(ctx, 17, 14, 3, 8, sleeve);
    }
    if (lineage === 'jiou') {
      px(ctx, 4, 17, 3, 1, autoBrass);
      px(ctx, 17, 17, 3, 1, autoBrass);
    }
    if (cfg.pauldron && lineage !== 'juxiong' && lineage !== 'xuanjia') {
      px(ctx, 3, 14, 4, 3, cfg.pauldron);
      px(ctx, 17, 14, 4, 3, cfg.pauldron);
    }
    px(ctx, 4, 21, 2, 2, handCol);
    px(ctx, 18, 21, 2, 2, handCol);
    px(ctx, 6, 21, 12, 2, belt);
    if (cfg.jadeBelt) px(ctx, 11, 21, 2, 3, '#38f9d7');
    px(ctx, 7, 25, 10, 2, robeDark);

    if (lineage === 'xuanjia') {
      px(ctx, 5, 14, 14, 3, cloakCol);
      px(ctx, 8, 15, 2, 2, maskGold);
      px(ctx, 14, 15, 2, 2, maskGold);
      px(ctx, 10, 16, 4, 1, maskGold);
    } else if (lineage === 'juxiong') {
      px(ctx, 3, 14, 18, 3, snowFur);
      px(ctx, 4, 14, 16, 1, snowFurHi);
      px(ctx, 5, 17, 14, 1, snowFurMd);
      px(ctx, 6, 20, 12, 3, autoBrass);
      px(ctx, 10, 20, 4, 3, '#56cfa2');
    } else if (lineage === 'jiou') {
      px(ctx, 10, 16, 4, 4, autoBrass);
      px(ctx, 11, 17, 2, 2, autoCore);
      px(ctx, 11, 17, 1, 1, '#ffffff');
    }

    // 正面精致国风人面
    px(ctx, 7, 7, 10, 7, faceSkin);
    px(ctx, 8, 13, 8, 1, faceShade);
    const frontEyeCol = lineage === 'jiou' ? '#2cc8bc' : eyeCol;
    px(ctx, 8, 9, 2, 2, frontEyeCol);
    px(ctx, 14, 9, 2, 2, frontEyeCol);
    if (eyeGlint || lineage === 'jiou') {
      px(ctx, 8, 9, 1, 1, eyeGlint || '#ffffff');
      px(ctx, 14, 9, 1, 1, eyeGlint || '#ffffff');
    }
    if (lineage === 'tiger_yaoxiu') {
      px(ctx, 11, 7, 2, 1, tigerStripe);
      px(ctx, 7, 11, 2, 1, tigerStripe);
      px(ctx, 15, 11, 2, 1, tigerStripe);
    } else if (lineage === 'dragon_born') {
      px(ctx, 7, 12, 1, 1, dragonScale);
      px(ctx, 16, 12, 1, 1, dragonScale);
    } else if (lineage === 'lingyu') {
      px(ctx, 11, 7, 2, 1, autoCore);
    } else if (lineage === 'juxiong') {
      px(ctx, 11, 7, 2, 1, maskGold);
      px(ctx, 7, 11, 1, 1, maskGold);
      px(ctx, 16, 11, 1, 1, maskGold);
    } else if (lineage === 'jiou') {
      px(ctx, 11, 7, 2, 1, autoCore);
      px(ctx, 8, 12, 1, 2, maskGold);
      px(ctx, 15, 12, 1, 2, maskGold);
    } else if (lineage === 'xuanjia') {
      px(ctx, 8, 11, 8, 3, maskIron);
      px(ctx, 9, 13, 6, 1, maskIronDk);
      px(ctx, 8, 11, 8, 1, maskGold);
      px(ctx, 11, 10, 2, 1, maskGold);
    }

    if (hat === 'crown') {
      px(ctx, 10, 1, 4, 2, '#e9c46a');
      px(ctx, 11, 1, 2, 1, '#fef08a');
      px(ctx, 9, 3, 6, 2, hair);
      px(ctx, 7, 4, 10, 4, hair);
      px(ctx, 6, 6, 2, 6, hair);
      px(ctx, 16, 6, 2, 6, hair);
    } else if (hat === 'bun') {
      px(ctx, 10, 2, 4, 2, hair);
      px(ctx, 8, 2, 8, 1, '#d4a373');
      px(ctx, 7, 4, 10, 4, hair);
      px(ctx, 8, 5, 8, 1, hairHi);
    } else if (hat === 'helm') {
      px(ctx, 11, 1, 2, 3, '#ef4444');
      px(ctx, 8, 3, 8, 2, '#e9c46a');
      px(ctx, 6, 4, 12, 4, '#94a3b8');
      px(ctx, 7, 5, 10, 1, '#cbd5e1');
      px(ctx, 6, 7, 1, 4, hair);
      px(ctx, 17, 7, 1, 4, hair);
    } else if (hat === 'merchant') {
      px(ctx, 11, 1, 2, 2, '#38f9d7');
      px(ctx, 7, 2, 10, 4, '#b91c1c');
      px(ctx, 5, 5, 14, 2, '#e9c46a');
    } else if (hat === 'ponytail') {
      px(ctx, 10, 1, 4, 3, hair);
      px(ctx, 7, 2, 10, 2, '#38f9d7');
      px(ctx, 15, 2, 2, 2, '#e9c46a');
      px(ctx, 7, 4, 10, 4, hair);
      px(ctx, 5, 6, 3, 9, hair);
      px(ctx, 16, 6, 3, 9, hair);
      px(ctx, 17, 2, 3, 8, hair);
    } else if (hat === 'long_loose') {
      px(ctx, 8, 2, 8, 3, hair);
      px(ctx, 6, 4, 12, 4, hair);
      px(ctx, 7, 5, 10, 1, trim);
      px(ctx, 4, 6, 3, 14, hair);
      px(ctx, 17, 6, 3, 14, hair);
      px(ctx, 5, 8, 1, 4, hairHi);
      px(ctx, 18, 8, 1, 4, hairHi);
    } else if (hat === 'twin_buns') {
      px(ctx, 7, 4, 10, 4, hair);
      px(ctx, 4, 2, 3, 4, hair);
      px(ctx, 17, 2, 3, 4, hair);
      px(ctx, 5, 5, 2, 1, '#f43f5e');
      px(ctx, 17, 5, 2, 1, '#f43f5e');
      px(ctx, 5, 6, 1, 4, '#e9c46a');
      px(ctx, 18, 6, 1, 4, '#e9c46a');
    } else if (hat === 'bamboo_hat') {
      px(ctx, 6, 7, 2, 5, hair);
      px(ctx, 16, 7, 2, 5, hair);
      px(ctx, 10, 1, 4, 2, '#f3d5a5');
      px(ctx, 6, 3, 12, 2, '#d4a373');
      px(ctx, 2, 5, 20, 2, '#b5834d');
      px(ctx, 3, 6, 18, 1, '#e9c46a');
      px(ctx, 5, 7, 14, 1, '#4a3219');
    } else if (hat === 'hood_cowl') {
      px(ctx, 8, 2, 8, 1, robeMid);
      px(ctx, 6, 3, 12, 4, robe);
      px(ctx, 5, 6, 2, 8, robe);
      px(ctx, 17, 6, 2, 8, robe);
      px(ctx, 7, 6, 10, 1, maskGold);
    } else if (hat === 'fairy') {
      px(ctx, 8, 1, 8, 3, '#e2e8f0');
      px(ctx, 10, 1, 4, 2, '#e9c46a');
      px(ctx, 6, 3, 12, 5, '#f8fafc');
      px(ctx, 4, 6, 3, 14, '#e2e8f0');
      px(ctx, 17, 6, 3, 14, '#e2e8f0');
    } else if (hat === 'goggles') {
      px(ctx, 7, 3, 10, 5, hair);
      px(ctx, 6, 6, 2, 6, hair);
      px(ctx, 16, 6, 2, 6, hair);
      px(ctx, 6, 5, 12, 2, '#b45309');
      px(ctx, 7, 4, 4, 3, '#38bdf8'); px(ctx, 8, 4, 2, 1, '#e0f2fe');
      px(ctx, 13, 4, 4, 3, '#38bdf8'); px(ctx, 14, 4, 2, 1, '#e0f2fe');
    } else if (hat === 'feather_crest') {
      px(ctx, 7, 4, 10, 4, hair);
      px(ctx, 7, 6, 10, 1, '#e9c46a');
      pxLine(ctx, 9, 5, 5, 1, '#f8fafc', 2);
      pxLine(ctx, 14, 5, 18, 1, '#f8fafc', 2);
      px(ctx, 5, 1, 2, 2, '#38f9d7');
      px(ctx, 17, 1, 2, 2, '#38f9d7');
    } else if (hat === 'braid_band') {
      px(ctx, 7, 3, 10, 5, hair);
      for (let by = 7; by <= 16; by += 2) {
        px(ctx, 5, by, 2, 2, (by % 4 === 0) ? hair : hairHi);
      }
      px(ctx, 5, 17, 2, 1, '#e9c46a');
      px(ctx, 6, 5, 12, 2, trim);
      px(ctx, 11, 5, 2, 2, trimHi);
    } else if (hat === 'shaved') {
      const stub = mixHex(faceSkin, hair, 0.34);
      px(ctx, 7, 4, 10, 4, stub);
      px(ctx, 9, 4, 5, 1, skinHi);
      px(ctx, 6, 9, 1, 3, faceSkin);
      px(ctx, 17, 9, 1, 3, faceSkin);
    } else {
      px(ctx, 7, 4, 10, 4, hair);
      px(ctx, 8, 3, 8, 2, hair);
    }

    if (lineage === 'fox_yaoxiu') {
      px(ctx, 6, 2, 3, 4, foxFur); px(ctx, 7, 1, 1, 1, foxFurTip); px(ctx, 7, 3, 1, 2, foxInner);
      px(ctx, 15, 2, 3, 4, foxFur); px(ctx, 16, 1, 1, 1, foxFurTip); px(ctx, 16, 3, 1, 2, foxInner);
    } else if (lineage === 'tiger_yaoxiu') {
      px(ctx, 6, 2, 3, 3, tigerFur); px(ctx, 6, 2, 1, 2, tigerStripe); px(ctx, 7, 3, 1, 1, tigerInner);
      px(ctx, 15, 2, 3, 3, tigerFur); px(ctx, 17, 2, 1, 2, tigerStripe); px(ctx, 16, 3, 1, 1, tigerInner);
    } else if (lineage === 'dragon_born') {
      px(ctx, 5, 1, 2, 4, dragonHorn); px(ctx, 7, 3, 2, 2, dragonHorn); px(ctx, 5, 1, 1, 2, dragonHornHi);
      px(ctx, 17, 1, 2, 4, dragonHorn); px(ctx, 15, 3, 2, 2, dragonHorn); px(ctx, 18, 1, 1, 2, dragonHornHi);
    } else if (lineage === 'lingyu' && hat !== 'hood_cowl') {
      px(ctx, 5, 8, 1, 1, maskGold); pxLine(ctx, 5, 8, 2, 5, featherBase, 1); px(ctx, 2, 5, 1, 1, featherTip); px(ctx, 3, 9, 2, 1, featherBase);
      px(ctx, 18, 8, 1, 1, maskGold); pxLine(ctx, 18, 8, 21, 5, featherBase, 1); px(ctx, 21, 5, 1, 1, featherTip); px(ctx, 19, 9, 2, 1, featherBase);
    } else if (lineage === 'jiou' && hat !== 'hood_cowl' && hat !== 'bamboo_hat') {
      px(ctx, 16, 5, 3, 3, autoBrass); px(ctx, 17, 6, 1, 1, autoCore);
    }

    if (cfg.blush && lineage !== 'xuanjia') {
      px(ctx, 7, 11, 2, 1, '#fda4af');
      px(ctx, 15, 11, 2, 1, '#fda4af');
    }
    if (cfg.lotusMark) {
      px(ctx, 11, 7, 2, 2, '#f43f5e');
      px(ctx, 11, 7, 1, 1, '#fde047');
    }
    if (cfg.scar && lineage !== 'xuanjia') {
      pxLine(ctx, 14, 8, 16, 12, '#9f1239', 1);
      px(ctx, 15, 9, 1, 1, '#fda4af');
    }
    if (cfg.monocle) {
      // 墨家铜镜（小圆青铜框 + 微光镜片 + 金链）
      px(ctx, 13, 8, 4, 1, autoBrassHi); px(ctx, 13, 11, 4, 1, autoBrass);
      px(ctx, 13, 9, 1, 2, autoBrass); px(ctx, 16, 9, 1, 2, autoBrassHi);
      px(ctx, 14, 9, 1, 1, '#a8fcff'); px(ctx, 15, 10, 1, 1, '#4ae0f0');
      px(ctx, 16, 12, 1, 2, maskGold);
    }
    if (cfg.beard && lineage !== 'xuanjia' && lineage !== 'jiou') {
      const bMain = cfg.beardColor || hair;
      px(ctx, 9, 12, 6, 4, bMain);
      px(ctx, 10, 14, 4, 3, bMain);
    }
    if (cfg.scarf) {
      px(ctx, 6, 13, 12, 2, cfg.scarf);
      px(ctx, 13, 15, 3, 4, cfg.scarf);
      px(ctx, 14, 16, 1, 3, mixHex(cfg.scarf, '#ffffff', 0.20));
    }
  });
}

const _customDiscipleSpriteCache = new Map();
const MAX_CUSTOM_SPRITE_CACHE = 480;

export function getCustomDiscipleSprite(appearance, roleOrFrame = 'worker', dir = 'south') {
  if (typeof document === 'undefined') return null;
  const raw = (appearance && typeof appearance === 'object') ? appearance : {};
  const app = normalizeAppearance(raw);
  const normDir = (dir === 'east' || dir === 'north' || dir === 'west') ? dir : 'south';
  const normRole = roleOrFrame === 'soldier' ? 'soldier' : 'worker';
  const lineageFromIdx = Number.isInteger(raw.lineageIdx) ? _LINEAGE_IDS_FALLBACK[raw.lineageIdx] : null;
  const lineage = app.lineage || raw.lineage || lineageFromIdx || 'human';
  const key = `${encodeAppearancePortraitKey({ ...app, lineage })}:${normRole}:${normDir}`;
  if (_customDiscipleSpriteCache.has(key)) return _customDiscipleSpriteCache.get(key);

  const hc = APPEARANCE_SCHEMA.hairColors.find(x => x.id === app.hairColor) || APPEARANCE_SCHEMA.hairColors[0];
  const st = APPEARANCE_SCHEMA.skinTones.find(x => x.id === app.skinTone) || APPEARANCE_SCHEMA.skinTones[0];
  const ec = APPEARANCE_SCHEMA.eyeColors.find(x => x.id === app.eyeColor) || APPEARANCE_SCHEMA.eyeColors[0];
  const rc = APPEARANCE_SCHEMA.robeColors.find(x => x.id === app.robeColor) || APPEARANCE_SCHEMA.robeColors[0];

  const spr = makeHDHumanoid({
    outline: '#0a1218',
    dir: normDir,
    lineage,
    hat: app.hairStyle,
    hair: hc.spriteHex,
    skin: st.spriteSkin,
    skinShade: st.spriteShade,
    eyeCol: ec.hex,
    eyeGlint: ec.glint,
    blush: app.accessory === 'blush',
    lotusMark: app.accessory === 'lotus',
    ribbon: app.accessory === 'ribbon' ? rc.sprTrim : null,
    scarf: app.accessory === 'scarf' ? '#272c38' : null,
    beard: app.accessory === 'beard',
    beardColor: hc.spriteHex,
    monocle: app.accessory === 'monocle',
    scar: app.accessory === 'scar',
    robe: rc.sprRobe,
    robeMid: rc.sprMid,
    robeDark: rc.sprDark,
    trim: rc.sprTrim,
    trimHi: '#ffffff',
    sleeve: rc.sprSleeve,
    pauldron: normRole === 'soldier' ? '#d4a652' : null,
    belt: '#e9c46a',
    jadeBelt: app.robeColor === 'qingyun' || app.robeColor === 'moonwhite',
    boot: '#1e293b',
  });

  _customDiscipleSpriteCache.set(key, spr);
  if (_customDiscipleSpriteCache.size > MAX_CUSTOM_SPRITE_CACHE) {
    const oldest = _customDiscipleSpriteCache.keys().next().value;
    if (oldest) _customDiscipleSpriteCache.delete(oldest);
  }
  return spr;
}

export class PixelSpriteBank {
  constructor() {
    this.tiles = {};
    this.terrainEdges = {};
    this.walls = {};
    this.mountains = {};
    this.ao = {};
    this.props = {};
    this.buildings = {};
    this.crops = {};
    this.units = {};
    this.beasts = {};
    this.enemies = {};
    this.items = {};
    this.fx = {};
    this.megastructures = {};
    this.vehicleParts = {};
    this.shipModules = {};
    this._itemDataUrls = {};
    this._unitDataUrls = {};
    this._unitHumanoidConfigs = {};
    this._directionalUnitSprites = {};
    this.getCustomDiscipleSprite = getCustomDiscipleSprite;
    this._buildAll();
  }

  getDirectionalUnitSprite(unitKey, dir = 'south') {
    if (!unitKey) return null;
    const normDir = (dir === 'east' || dir === 'north' || dir === 'west') ? dir : 'south';
    const cacheKey = `${unitKey}:${normDir}`;
    if (this._directionalUnitSprites[cacheKey]) return this._directionalUnitSprites[cacheKey];
    const cfg = this._unitHumanoidConfigs[unitKey];
    if (!cfg) return this.units[unitKey] || null;
    const spr = makeHDHumanoid({ ...cfg, dir: normDir });
    this._directionalUnitSprites[cacheKey] = spr;
    return spr;
  }

  _buildAll() {
    this._buildTiles();
    this._buildTerrainEdges();
    this._buildConnectedWalls();
    this._buildMountains();
    this._buildContactAO();
    this._buildProps();
    this._buildCrops();
    this._buildBuildings();
    this._buildUnits();
    this._buildItems();
    const helpers = {
      makeSprite,
      makeOutlinedSprite,
      px,
      pxLine,
      pxEllipse,
      pxRing,
      drawGrid,
      hashPx,
    };
    registerPastoralSprites(this, helpers);
    registerRanchSprites(this, helpers);
    registerFortressSprites(this, helpers);
    registerLivingWorldSprites(this, helpers);
    registerHdSprites(this);
    registerHdBuildingsSect(this);
    registerHdBuildingsIndustry(this);
    registerFactoryKineticBehaviors();
    registerArsenalSprites(this);
    registerCavernArt(this);
    if (!this.items.leather && this.items.beast_leather) {
      this.items.leather = this.items.beast_leather;
    }
    this._buildFx();
    this._buildMegastructures();
    this._buildVehicleSprites();
  }

  // 返回 16×16 道具/工具/武器像素离屏 Canvas 精灵（供传送带、无人机与 UI 高清渲染）
  getItemSprite(key) {
    if (!key) return null;
    const alias = key === 'weapon' ? 'wood_sword'
      : key === 'pick' ? 'tool_pick'
      : key === 'axe' ? 'tool_axe'
      : key === 'hoe' ? 'tool_hoe'
      : key;
    return this.items[alias] || this.items[key] || this.vehicleParts[key] || this.shipModules[key] || this.buildings[key] || this.props[key] || null;
  }

  // 返回多格分阶段巨构精灵（stage: 1 奠基 | 2 龙骨 | 3 竣工）
  getMegastructureSprite(id, stage = 3, frame2 = 0) {
    if (!id) return null;
    const st = Math.max(1, Math.min(3, Math.round(stage || 3)));
    const f = frame2 % 2;
    if (st >= 3) {
      return this.megastructures[`${id}_s3_${f}`] || this.megastructures[`${id}_s3_0`] || this.megastructures[id] || null;
    }
    return this.megastructures[`${id}_s${st}`] || this.megastructures[id] || null;
  }

  getVehiclePartSprite(partId) {
    if (!partId) return null;
    return this.vehicleParts[partId] || this.items[partId] || this.vehicleParts.chassis || null;
  }

  getShipModuleSprite(modId) {
    if (!modId) return null;
    return this.shipModules[modId] || this.items[modId] || this.shipModules.hull || null;
  }

  // 返回角色/敌人/灵兽/Boss 像素 PNG DataURL（自动缓存，供万象录妖魔图鉴直接展示！）
  getUnitDataUrl(key) {
    if (!key) return null;
    if (this._unitDataUrls[key]) return this._unitDataUrls[key];
    const spr = this.units[key] || null;
    if (!spr) return null;
    const url = spr.toDataURL('image/png');
    this._unitDataUrls[key] = url;
    return url;
  }

  // 返回 16×16 道具/工具/武器像素 PNG DataURL（自动缓存，供 HUD 快捷栏与资源栏替换 Emoji！）
  getItemDataUrl(key) {
    if (!key) return null;
    if (this._itemDataUrls[key]) return this._itemDataUrls[key];
    const spr = this.getItemSprite(key);
    if (!spr) return null;
    const url = spr.toDataURL('image/png');
    this._itemDataUrls[key] = url;
    return url;
  }

  // =========================================================================
  // 1. HD 32×32 无缝高清有机地表瓦片（彻底消除硬质 1px 方格切线，每类 6~8 套无缝变体！）
  // =========================================================================
  _buildTiles() {
    // 1) 青绿水墨 · 宋韵灵竹草甸（8 套沉静青玉苔绿，降噪去杂花，衬托角色、灵兽与建筑主体！）
    const GRASS_BASE = '#517a54';
    const GRASS_SUB  = '#486e4b';
    const GRASS_MID  = '#5b865c';
    const GRASS_HI   = '#6d996b';
    const GRASS_TIP  = '#85b07e';
    const GRASS_ROOT = '#3b5c3e';

    for (let v = 0; v < 8; v++) {
      this.tiles[`grass_${v}`] = makeSprite(32, 32, (ctx) => {
        px(ctx, 0, 0, 32, 32, GRASS_BASE);
        // 细腻温润宣纸青绿草绒微斑（四边色相 100% 连续无缝，零方格噪点）
        for (let y = 0; y < 32; y += 2) {
          for (let x = 0; x < 32; x += 2) {
            const h = hashPx(x, y, 17 + v * 53);
            if (h < 0.14) px(ctx, x, y, 2, 2, GRASS_SUB);
            else if (h > 0.87) px(ctx, x, y, 2, 1, GRASS_MID);
          }
        }
        // 柔和缓坡浅草丘微晕（营造沉静宽阔的青绿山水留白感）
        const p1x = 6 + ((v * 7) % 15);
        const p1y = 6 + ((v * 11) % 14);
        pxEllipse(ctx, p1x, p1y, 5, 3, v % 2 === 0 ? GRASS_MID : GRASS_SUB);
        const p2x = 12 + ((v * 13) % 13);
        const p2y = 14 + ((v * 5) % 12);
        pxEllipse(ctx, p2x, p2y, 4, 2.5, v % 3 === 0 ? GRASS_SUB : GRASS_MID);

        // 1~2 簇疏朗雅致细草叶（画面留白呼吸，不与灵田作物及弟子争夺视线）
        const tuftCount = 1 + (v % 2);
        for (let t = 0; t < tuftCount; t++) {
          const tx = 6 + Math.floor(hashPx(t, v, 301) * 19);
          const ty = 6 + Math.floor(hashPx(v, t, 409) * 19);
          px(ctx, tx, ty + 2, 3, 1, GRASS_ROOT);
          px(ctx, tx, ty + 1, 1, 1, GRASS_HI);
          px(ctx, tx + 1, ty, 1, 2, GRASS_HI);
          if (t === 0 && v % 2 === 0) px(ctx, tx + 1, ty - 1, 1, 1, GRASS_TIP);
          px(ctx, tx + 2, ty + 1, 1, 1, GRASS_MID);
        }

        // 克制诗意点缀：仅稀疏三叶草、一朵素雅米白灵蕊与风化苔石（去碎点杂花！）
        if (v === 1) {
          px(ctx, 21, 19, 2, 1, GRASS_ROOT);
          px(ctx, 20, 18, 1, 1, '#446b47');
          px(ctx, 22, 18, 1, 1, '#446b47');
          px(ctx, 21, 17, 1, 1, '#7ba874');
        } else if (v === 2) {
          // 素雅米白小花（温润古宣白 + 淡金蕊，克制不刺眼）
          px(ctx, 18, 14, 1, 2, GRASS_ROOT);
          px(ctx, 17, 12, 3, 1, '#efe7cf');
          px(ctx, 18, 11, 1, 3, '#efe7cf');
          px(ctx, 18, 12, 1, 1, '#d4b158');
        } else if (v === 4) {
          // 温润风化青苔小石
          px(ctx, 11, 20, 3, 2, '#6f736c');
          px(ctx, 11, 20, 2, 1, '#92958b');
          px(ctx, 15, 22, 2, 1, '#5d615c');
        } else if (v === 7) {
          // 沉静向阳苔藓
          px(ctx, 9, 17, 3, 2, '#416644');
          px(ctx, 10, 17, 2, 1, '#689365');
        }
      });
    }

    // 2) 32×32 干/湿清晰分明的温润灵田沃土（干土 #9e754d 暖赭松土 vs 湿土 #543620 深润沃土，清晰柔和！）
    const makeTilledVariant = (wet, v) => makeSprite(32, 32, (ctx) => {
      const base   = wet ? '#543620' : '#9e754d';
      const trough = wet ? '#3a2313' : '#7f5a38';
      const crest  = wet ? '#664328' : '#b2885c';
      const speck  = wet ? '#785234' : '#c29b6e';
      px(ctx, 0, 0, 32, 32, base);
      // 4 条首尾严密衔接的水平耕垄（饱满立体松土质感，绝无单格硬切线！）
      for (let row = 0; row < 4; row++) {
        const y = row * 8;
        px(ctx, 0, y, 32, 2, trough);
        px(ctx, 0, y + 2, 32, 3, crest);
        px(ctx, 0, y + 2, 32, 1, speck);
        px(ctx, 0, y + 5, 32, 3, base);
        // 细腻泥土颗粒起伏
        for (let k = 0; k < 4; k++) {
          const sx = (k * 8 + v * 5 + row * 3) % 30;
          px(ctx, sx, y + 3, 2, 1, base);
          px(ctx, (sx + 4) % 30, y + 1, 2, 1, wet ? '#301c0e' : '#704e30');
        }
      }
      if (wet) {
        // 浇湿深润沃土专属清澈水泽微光（一眼分辨已浇透水）
        for (let k = 0; k < 3; k++) {
          const wx = 3 + ((v * 7 + k * 11) % 25);
          const wy = 2 + ((k * 8 + v * 4) % 26);
          px(ctx, wx, wy, 3, 1, 'rgba(138, 206, 224, 0.48)');
          px(ctx, wx + 1, wy, 1, 1, 'rgba(218, 240, 248, 0.70)');
        }
      } else {
        // 干松土柔和暖砂颗粒
        px(ctx, 5 + (v * 4) % 20, 10, 2, 1, '#cfb088');
        px(ctx, 19 - (v * 2) % 14, 25, 2, 1, '#8c6540');
      }
    });
    for (let v = 0; v < 6; v++) {
      this.tiles[`tilled_dry_${v}`] = makeTilledVariant(false, v);
      this.tiles[`tilled_wet_${v}`] = makeTilledVariant(true, v);
    }
    this.tiles.tilled_dry = this.tiles.tilled_dry_0;
    this.tiles.tilled_wet = this.tiles.tilled_wet_0;

    // 3) 32×32 翡翠青碧深水 (water_0..3) 与 温润碧滩浅水 (shallow_water_0..3) — 丝绸水韵，柔顺衔接！
    for (let f = 0; f < 4; f++) {
      this.tiles[`water_${f}`] = makeSprite(32, 32, (ctx) => {
        px(ctx, 0, 0, 32, 32, '#174b5e');
        const shift = f * 8;
        // 细腻柔和斜向流动水纹（沉静青碧，无横条切线）
        for (let y = 0; y < 32; y += 2) {
          for (let x = 0; x < 32; x += 2) {
            const sx = (x + shift) % 32;
            const h = hashPx(sx, y, 313);
            if (h < 0.16) px(ctx, x, y, 2, 2, '#134153');
            else if (h > 0.85) px(ctx, x, y, 2, 1, '#1e596e');
          }
        }
        // 柔和流转水下玉青焦散光斑
        for (let c = 0; c < 3; c++) {
          const cx = (c * 11 + shift + 3) % 32;
          const cy = 6 + c * 9;
          px(ctx, cx, cy, 5, 2, 'rgba(92, 184, 198, 0.12)');
          if (cx + 5 > 32) px(ctx, 0, cy, cx + 5 - 32, 2, 'rgba(92, 184, 198, 0.12)');
        }
        const drawRipple = (rx, ry, len, col, hi) => {
          for (let i = 0; i < len; i++) {
            const x = (rx + i + shift) % 32;
            const yOff = (i === 0 || i === len - 1) ? 1 : 0;
            px(ctx, x, ry + yOff, 1, 1, (i >= 2 && i <= 4 && hi) ? hi : col);
          }
        };
        drawRipple(4, 7, 7, '#287285', '#67b7c4');
        drawRipple(20, 14, 6, '#2b7d90', '#84ccd6');
        drawRipple(10, 23, 8, '#287285', '#6abbc7');
        px(ctx, (7 + f * 7) % 30, 7, 2, 1, 'rgba(218, 240, 246, 0.62)');
        px(ctx, (21 + f * 5) % 30, 23, 1, 1, 'rgba(244, 250, 252, 0.56)');
      });

      // 临岸柔顺碧青浅滩水域（色阶自然衔接深水与岸边青草）
      this.tiles[`shallow_water_${f}`] = makeSprite(32, 32, (ctx) => {
        px(ctx, 0, 0, 32, 32, '#1e5e72');
        const shift = f * 8;
        for (let y = 0; y < 32; y += 2) {
          for (let x = 0; x < 32; x += 2) {
            const sx = (x + shift) % 32;
            const h = hashPx(sx, y, 419);
            if (h < 0.16) px(ctx, x, y, 2, 2, '#195467');
            else if (h > 0.84) px(ctx, x, y, 2, 1, '#266e84');
          }
        }
        for (let c = 0; c < 4; c++) {
          const cx = (c * 9 + shift + 2) % 32;
          const cy = 4 + c * 7;
          px(ctx, cx, cy, 5, 2, 'rgba(126, 206, 214, 0.18)');
          px(ctx, (cx + 2) % 32, (cy + 1) % 32, 2, 1, 'rgba(220, 242, 246, 0.24)');
        }
        px(ctx, (4 + shift) % 28, 10, 6, 1, '#4498a8');
        px(ctx, (17 + shift) % 28, 22, 6, 1, '#52a7b5');
        px(ctx, (11 + f * 6) % 30, 15, 2, 1, 'rgba(224, 242, 248, 0.70)');
      });
    }

    // 4) 32×32 宋韵风化暖青石庭院砖（6 套断缝青石变体 — 温润石色 + 苍苔石缝，与宣纸墙面及青草浑然一体！）
    for (let v = 0; v < 6; v++) {
      this.tiles[`courtyard_${v}`] = makeSprite(32, 32, (ctx) => {
        px(ctx, 0, 0, 32, 32, '#6c7473');
        const mortar = '#5a6262';
        const hi = '#7c8482';
        const shd = '#636b6a';
        // 柔和有机石材肌理底纹
        for (let y = 0; y < 32; y += 2) {
          for (let x = 0; x < 32; x += 2) {
            const h = hashPx(x, y, 487 + v * 43);
            if (h < 0.14) px(ctx, x, y, 2, 2, shd);
            else if (h > 0.87) px(ctx, x, y, 2, 1, hi);
          }
        }
        // 非通边错落断续石缝（绝无贯穿四边的机械方格框）
        const sTop = 9 + (v % 3) * 6;
        const sBot = (sTop + 15) % 26 + 3;
        px(ctx, 3, 15, 25, 1, mortar);
        px(ctx, 4, 16, 23, 1, hi);
        px(ctx, sTop, 2, 1, 13, mortar);
        px(ctx, sTop + 1, 3, 1, 11, hi);
        px(ctx, sBot, 16, 1, 13, mortar);
        px(ctx, sBot + 1, 17, 1, 11, hi);
        // 细微暖石斑与青苔石缝点缀
        if (v === 0 || v === 3) {
          px(ctx, 6 + v * 3, 7, 5, 3, '#757d7a');
        }
        if (v === 1 || v === 3 || v === 4) {
          px(ctx, sTop - 1, 14, 3, 2, '#47684c');
          px(ctx, sTop, 15, 2, 1, '#5d815d');
        }
        if (v === 2 || v === 5) {
          px(ctx, 6 + v * 2, 22, 4, 1, mortar);
          px(ctx, 9 + v * 2, 23, 2, 1, '#47684c');
        }
      });
    }
    this.tiles.courtyard = this.tiles.courtyard_0;
    this.tiles.stone_path = this.tiles.courtyard_0;
    this.tiles.path = this.tiles.courtyard_0;

    // 5) 32×32 无缝青玉神行砖（6 套典雅温润青黛石板 + 古铜玉菱纹）
    for (let v = 0; v < 6; v++) {
      this.tiles[`stone_floor_${v}`] = makeSprite(32, 32, (ctx) => {
        px(ctx, 0, 0, 32, 32, '#5d6b72');
        const seam = '#4e5b62';
        const hi = '#6e7d85';
        for (let y = 0; y < 32; y += 2) {
          for (let x = 0; x < 32; x += 2) {
            const h = hashPx(x, y, 563 + v * 37);
            if (h < 0.14) px(ctx, x, y, 2, 2, '#55636a');
            else if (h > 0.87) px(ctx, x, y, 2, 1, hi);
          }
        }
        // 内部柔和断缝纹理（非贴边表格线）
        px(ctx, 4, 15, 24, 1, seam);
        px(ctx, 5, 16, 22, 1, hi);
        px(ctx, 15, 3, 1, 12, seam);
        px(ctx, 16, 4, 1, 11, hi);
        // 雅致古铜青玉微菱纹
        if (v === 0 || v === 3) {
          px(ctx, 14, 14, 4, 4, '#8f713d');
          px(ctx, 15, 14, 2, 4, '#bd9b55');
          px(ctx, 14, 15, 4, 2, '#bd9b55');
          px(ctx, 15, 15, 2, 2, '#62b3aa');
        }
      });
    }
    this.tiles.stone_floor = this.tiles.stone_floor_0;

    // 6) 32×32 掏山山洞凿岩地砖 (cave_stone_0..5 — 冷峻手工凿刻花岗岩洞底，专供山腹建家！)
    for (let v = 0; v < 6; v++) {
      this.tiles[`cave_stone_${v}`] = makeSprite(32, 32, (ctx) => {
        px(ctx, 0, 0, 32, 32, '#414652');
        for (let y = 0; y < 32; y += 2) {
          for (let x = 0; x < 32; x += 2) {
            const h = hashPx(x, y, 811 + v * 37);
            if (h < 0.16) px(ctx, x, y, 2, 2, '#373b46');
            else if (h > 0.85) px(ctx, x, y, 2, 1, '#4d5361');
          }
        }
        // 手工凿石平滑纹与微石粒
        px(ctx, 4 + (v * 5) % 18, 7 + (v * 3) % 14, 6, 1, '#555c6c');
        px(ctx, 10 + (v * 3) % 16, 20 + (v * 4) % 8, 5, 1, '#323640');
        if (v === 2 || v === 5) {
          px(ctx, 18, 12, 2, 1, '#64748b'); // 石英微光
        }
      });
    }
    this.tiles.cave_stone = this.tiles.cave_stone_0;

    // 7) 32×32 宋韵绛栏杉木桥（沉稳老杉木甲板 + 玄铁铆钉 + 宋韵朱砂漆栏 + 古铜望柱头）
    this.tiles.bridge = makeSprite(32, 32, (ctx) => {
      px(ctx, 0, 0, 32, 32, '#4d311d');
      for (let x = 0; x < 32; x += 6) {
        px(ctx, x, 4, 5, 24, '#7d5336');
        px(ctx, x, 4, 2, 24, '#916343');
        px(ctx, x + 4, 4, 1, 24, '#603e27');
        px(ctx, x + 2, 6, 1, 1, '#3b424d');
        px(ctx, x + 2, 25, 1, 1, '#3b424d');
      }
      px(ctx, 0, 0, 32, 4, '#66201e');
      px(ctx, 0, 1, 32, 2, '#8b2e29');
      px(ctx, 0, 1, 32, 1, '#a53b34');
      px(ctx, 0, 28, 32, 4, '#591b19');
      px(ctx, 0, 28, 32, 2, '#7d2824');
      px(ctx, 0, 28, 32, 1, '#99342e');
      for (const bx of [3, 15, 27]) {
        px(ctx, bx, 0, 3, 4, '#c29950');
        px(ctx, bx + 1, 0, 1, 2, '#e8cf8c');
        px(ctx, bx, 28, 3, 4, '#c29950');
        px(ctx, bx + 1, 28, 1, 2, '#e8cf8c');
      }
    });

    // 8) 32×32 旧世无缝柏油马路（6 套颗粒沥青变体 — 去掉上下硬横切线！）
    for (let v = 0; v < 6; v++) {
      this.tiles[`ruins_${v}`] = makeSprite(32, 32, (ctx) => {
        px(ctx, 0, 0, 32, 32, '#454c56');
        for (let y = 0; y < 32; y += 2) {
          for (let x = 0; x < 32; x += 2) {
            const h = hashPx(x, y, 77 + v * 41);
            if (h < 0.18) px(ctx, x, y, 2, 1, '#3a4049');
            else if (h > 0.84) px(ctx, x, y, 1, 1, '#545d69');
          }
        }
        // 褪色斑驳双黄标线（部分变体含清晰标线，部分斑驳磨损）
        if (v === 0 || v === 2 || v === 4) {
          px(ctx, 14, 3, 4, 10, '#b59c47');
          px(ctx, 15, 4, 2, 8, '#cfba65');
          px(ctx, 14, 19, 4, 9, '#a68d3e');
          px(ctx, 15, 20, 2, 7, '#c2ab57');
        }
        // 路面龟裂与缝隙青草
        if (v === 1 || v === 3 || v === 5) {
          const cx = 5 + v * 3;
          pxLine(ctx, cx, 7, cx + 4, 14, '#2d323a');
          pxLine(ctx, cx + 4, 14, cx + 2, 21, '#2d323a');
          if (v !== 3) {
            px(ctx, cx + 3, 14, 2, 2, '#4b734c');
            px(ctx, cx + 4, 13, 1, 1, '#6ea063');
          }
        }
      });
    }
    this.tiles.ruins = this.tiles.ruins_0;

    // 9) 32×32 旧世无缝水泥广场板（6 套柔和风化水泥板 — 去掉通长横表格缝！）
    for (let v = 0; v < 6; v++) {
      this.tiles[`ruins_plain_${v}`] = makeSprite(32, 32, (ctx) => {
        px(ctx, 0, 0, 32, 32, '#5a636d');
        for (let y = 0; y < 32; y += 2) {
          for (let x = 0; x < 32; x += 2) {
            const h = hashPx(x, y, 211 + v * 29);
            if (h < 0.15) px(ctx, x, y, 2, 2, '#515a64');
            else if (h > 0.86) px(ctx, x, y, 2, 1, '#66707c');
          }
        }
        // 断续错位风化伸缩细纹（绝无整行贯通表格线）
        const sx = 3 + (v % 3) * 4;
        px(ctx, sx, 15, 20, 1, '#4c545e');
        px(ctx, sx + 1, 16, 18, 1, '#646e7a');
        if (v % 2 === 0) px(ctx, 14 + (v % 3) * 2, 3, 1, 11, '#4c545e');
        else px(ctx, 13 + (v % 3) * 2, 17, 1, 11, '#4c545e');
        if (v === 2 || v === 5) {
          px(ctx, 14, 14, 2, 2, '#4a6b4f');
          px(ctx, 15, 13, 1, 1, '#648a63');
        }
      });
    }
    this.tiles.ruins_plain = this.tiles.ruins_plain_0;

    // 10) 32×32 旧世建筑室内素雅磨石地砖（4 套无缝柔灰水磨石 — 去掉 15×15 暗格线！）
    for (let v = 0; v < 4; v++) {
      this.tiles[`ruin_floor_${v}`] = makeSprite(32, 32, (ctx) => {
        px(ctx, 0, 0, 32, 32, '#626c78');
        for (let y = 0; y < 32; y += 2) {
          for (let x = 0; x < 32; x += 2) {
            const h = hashPx(x, y, 701 + v * 29);
            if (h < 0.16) px(ctx, x, y, 2, 2, '#59636e');
            else if (h > 0.85) px(ctx, x, y, 2, 1, '#6e7885');
          }
        }
        pxEllipse(ctx, 10 + v * 4, 12 + v * 3, 5, 3, '#6c7682');
        if (v > 0) {
          px(ctx, 6 + v * 5, 10 + v * 3, 3, 2, '#505964');
        }
      });
    }
    this.tiles.ruin_floor = this.tiles.ruin_floor_0;

    // 11) 32×32 赤岩玄铁高原荒土（6 套柔和沉稳赭岩变体 — 去碎砾噪点）
    for (let v = 0; v < 6; v++) {
      this.tiles[`mountain_${v}`] = makeSprite(32, 32, (ctx) => {
        px(ctx, 0, 0, 32, 32, '#655246');
        for (let y = 0; y < 32; y += 2) {
          for (let x = 0; x < 32; x += 2) {
            const h = hashPx(x, y, 433 + v * 47);
            if (h < 0.16) px(ctx, x, y, 2, 2, '#58473c');
            else if (h > 0.86) px(ctx, x, y, 2, 1, '#735e50');
          }
        }
        pxEllipse(ctx, 10 + (v * 5) % 14, 12 + (v * 7) % 12, 5, 3, v % 2 === 0 ? '#705b4d' : '#5b493e');
        if (v === 0 || v === 3) px(ctx, 8 + v * 3, 22 - v * 2, 3, 2, '#7d6657');
        if (v === 1 || v === 4) px(ctx, 21, 15, 2, 2, '#915636'); // 沉稳赤铁沙
      });
    }
    this.tiles.mountain = this.tiles.mountain_0;

    // 12) 32×32 幽冥荒原（6 套无缝暗紫岩土）
    for (let v = 0; v < 6; v++) {
      this.tiles[`cursed_${v}`] = makeSprite(32, 32, (ctx) => {
        px(ctx, 0, 0, 32, 32, '#322a40');
        for (let y = 0; y < 32; y += 2) {
          for (let x = 0; x < 32; x += 2) {
            const h = hashPx(x, y, 503 + v * 31);
            if (h < 0.18) px(ctx, x, y, 2, 2, '#292236');
            else if (h > 0.85) px(ctx, x, y, 2, 1, '#3d334d');
          }
        }
        pxEllipse(ctx, 14 + (v * 4) % 10, 16 + (v * 5) % 10, 5, 3, '#3b314a');
        if (v === 1 || v === 4) {
          pxLine(ctx, 18, 9, 23, 14, '#5b21b6');
          px(ctx, 20, 11, 2, 1, '#8b5cf6');
        }
      });
    }
    this.tiles.cursed = this.tiles.cursed_0;

    // 13) 32×32 昆仑寒晶无缝雪原（6 套风吹柔雪波纹）
    for (let v = 0; v < 6; v++) {
      this.tiles[`tundra_${v}`] = makeSprite(32, 32, (ctx) => {
        px(ctx, 0, 0, 32, 32, '#c2d9e8');
        for (let y = 0; y < 32; y += 2) {
          for (let x = 0; x < 32; x += 2) {
            const h = hashPx(x, y, 607 + v * 23);
            if (h < 0.15) px(ctx, x, y, 2, 2, '#b3cde0');
            else if (h > 0.85) px(ctx, x, y, 2, 1, '#d4e8f4');
          }
        }
        pxEllipse(ctx, 11 + (v * 5) % 13, 10 + (v * 6) % 12, 6, 3, '#d7eaf5');
        pxEllipse(ctx, 20 - (v * 3) % 11, 22 - (v * 4) % 9, 5, 2.5, '#b2cce0');
        if (v % 2 === 0) px(ctx, 9 + v * 3, 13, 2, 1, '#ffffff');
      });
    }
    this.tiles.tundra = this.tiles.tundra_0;

    // 13b) 32×32 沃野深润黑沃土 (rich_loam_0..5 — 青云沃野天然高肥力肥沃黑土带)
    for (let v = 0; v < 6; v++) {
      this.tiles[`rich_loam_${v}`] = makeSprite(32, 32, (ctx) => {
        px(ctx, 0, 0, 32, 32, '#455c3e');
        for (let y = 0; y < 32; y += 2) {
          for (let x = 0; x < 32; x += 2) {
            const h = hashPx(x, y, 919 + v * 37);
            if (h < 0.17) px(ctx, x, y, 2, 2, '#3b4f35');
            else if (h > 0.85) px(ctx, x, y, 2, 1, '#526e49');
          }
        }
        pxEllipse(ctx, 9 + (v * 5) % 14, 11 + (v * 7) % 12, 5.5, 3.2, '#3a4a33');
        pxEllipse(ctx, 20 - (v * 3) % 10, 21 - (v * 4) % 9, 4.5, 2.6, '#506b47');
        if (v % 2 === 0) {
          px(ctx, 12 + v * 2, 16, 2, 1, '#362e23');
          px(ctx, 13 + v * 2, 15, 1, 1, '#6f9660');
        }
      });
    }
    this.tiles.rich_loam = this.tiles.rich_loam_0;

    // 13c) 32×32 碧瘴雨林浓翠苔土 (jungle_moss_0..5 — 热带雨林深翡翠苔藓林地)
    for (let v = 0; v < 6; v++) {
      this.tiles[`jungle_moss_${v}`] = makeSprite(32, 32, (ctx) => {
        px(ctx, 0, 0, 32, 32, '#2f6147');
        for (let y = 0; y < 32; y += 2) {
          for (let x = 0; x < 32; x += 2) {
            const h = hashPx(x, y, 1021 + v * 41);
            if (h < 0.17) px(ctx, x, y, 2, 2, '#27533c');
            else if (h > 0.84) px(ctx, x, y, 2, 1, '#3a7556');
          }
        }
        pxEllipse(ctx, 10 + (v * 6) % 13, 12 + (v * 5) % 12, 5, 3, v % 2 === 0 ? '#3a7556' : '#254e38');
        // 细碎热带蕨叶与零星柔红幽兰
        const fx = 7 + (v * 5) % 18;
        const fy = 8 + (v * 7) % 16;
        px(ctx, fx, fy + 1, 3, 1, '#1d3e2d');
        px(ctx, fx, fy, 2, 1, '#4f9468');
        px(ctx, fx + 2, fy - 1, 1, 2, '#62ab79');
        if (v === 2) {
          px(ctx, 22, 19, 2, 1, '#d98f88');
          px(ctx, 23, 18, 1, 1, '#f2d3a2');
        }
      });
    }
    this.tiles.jungle_moss = this.tiles.jungle_moss_0;

    // 13d) 32×32 灵泽沼泽暗碧泥苔 (swamp_mud_0..5 — 湿润泥炭沼泽与浅水微洼)
    for (let v = 0; v < 6; v++) {
      this.tiles[`swamp_mud_${v}`] = makeSprite(32, 32, (ctx) => {
        px(ctx, 0, 0, 32, 32, '#3d5548');
        for (let y = 0; y < 32; y += 2) {
          for (let x = 0; x < 32; x += 2) {
            const h = hashPx(x, y, 1103 + v * 43);
            if (h < 0.18) px(ctx, x, y, 2, 2, '#32473c');
            else if (h > 0.85) px(ctx, x, y, 2, 1, '#4a6555');
          }
        }
        pxEllipse(ctx, 12 + (v * 4) % 10, 14 + (v * 5) % 10, 5.5, 3, '#33483f');
        if (v === 1 || v === 4) {
          // 沼泽微洼水泽反光
          pxEllipse(ctx, 18 - v * 2, 19, 4.5, 2.2, '#294e56');
          px(ctx, 17 - v * 2, 18, 2, 1, '#5d9ca6');
        }
        if (v === 0 || v === 3) {
          px(ctx, 8 + v * 3, 10, 1, 3, '#5d825a');
          px(ctx, 10 + v * 3, 11, 1, 2, '#4c6e4d');
        }
      });
    }
    this.tiles.swamp_mud = this.tiles.swamp_mud_0;

    // 13e) 32×32 暖阳疏原金草荒坡 (savanna_0..5 — 暖金枯草稀疏草原)
    for (let v = 0; v < 6; v++) {
      this.tiles[`savanna_${v}`] = makeSprite(32, 32, (ctx) => {
        px(ctx, 0, 0, 32, 32, '#96834e');
        for (let y = 0; y < 32; y += 2) {
          for (let x = 0; x < 32; x += 2) {
            const h = hashPx(x, y, 1213 + v * 31);
            if (h < 0.17) px(ctx, x, y, 2, 2, '#867342');
            else if (h > 0.85) px(ctx, x, y, 2, 1, '#a8945b');
          }
        }
        pxEllipse(ctx, 11 + (v * 5) % 12, 13 + (v * 6) % 11, 6, 3, v % 2 === 0 ? '#a49058' : '#857141');
        // 枯金草簇
        const gx = 7 + (v * 6) % 18;
        const gy = 9 + (v * 5) % 16;
        px(ctx, gx, gy + 2, 3, 1, '#6f5c34');
        px(ctx, gx, gy + 1, 1, 1, '#baa668');
        px(ctx, gx + 1, gy, 1, 2, '#c8b474');
        px(ctx, gx + 2, gy + 1, 1, 1, '#a8945b');
      });
    }
    this.tiles.savanna = this.tiles.savanna_0;

    // 13f) 32×32 赤炎大漠丝绒沙丘 (desert_sand_0..5 — 柔风波纹流沙金漠)
    for (let v = 0; v < 6; v++) {
      this.tiles[`desert_sand_${v}`] = makeSprite(32, 32, (ctx) => {
        px(ctx, 0, 0, 32, 32, '#c7a76f');
        for (let y = 0; y < 32; y += 2) {
          for (let x = 0; x < 32; x += 2) {
            const h = hashPx(x, y, 1307 + v * 29);
            if (h < 0.15) px(ctx, x, y, 2, 2, '#b99860');
            else if (h > 0.86) px(ctx, x, y, 2, 1, '#d5b780');
          }
        }
        // 优雅斜向风成沙纹（绝无硬方格线）
        const ry = 8 + (v % 3) * 7;
        px(ctx, 4, ry, 10, 1, '#dcc28d');
        px(ctx, 6, ry + 1, 10, 1, '#ad8d57');
        px(ctx, 16, (ry + 11) % 28 + 2, 11, 1, '#d8bc86');
        px(ctx, 17, (ry + 12) % 28 + 2, 9, 1, '#b0905a');
        if (v === 2 || v === 5) {
          px(ctx, 11 + v * 2, 22, 2, 1, '#9c7d4b');
        }
      });
    }
    this.tiles.desert_sand = this.tiles.desert_sand_0;

    // 13g) 32×32 丹霞赤壁风蚀岩台 (red_sandstone_0..5 — 层状赭红丹霞砂岩)
    for (let v = 0; v < 6; v++) {
      this.tiles[`red_sandstone_${v}`] = makeSprite(32, 32, (ctx) => {
        px(ctx, 0, 0, 32, 32, '#995c44');
        for (let y = 0; y < 32; y += 2) {
          for (let x = 0; x < 32; x += 2) {
            const h = hashPx(x, y, 1423 + v * 37);
            if (h < 0.17) px(ctx, x, y, 2, 2, '#874e39');
            else if (h > 0.85) px(ctx, x, y, 2, 1, '#ac6c52');
          }
        }
        // 丹霞地层横向岩纹
        const sy = 7 + (v % 3) * 8;
        px(ctx, 3, sy, 22, 2, '#ad6d53');
        px(ctx, 4, sy + 2, 20, 1, '#7c4532');
        pxEllipse(ctx, 14 + (v * 3) % 10, 22 - (v % 3) * 2, 5, 2.5, '#8c523c');
        if (v === 1 || v === 4) {
          px(ctx, 19, 12, 3, 2, '#ba7b5e');
        }
      });
    }
    this.tiles.red_sandstone = this.tiles.red_sandstone_0;

    // 13h) 32×32 松涛寒林松针苔地 (taiga_floor_0..5 — 北国针叶林褐绿松针与冷霜苔藓)
    for (let v = 0; v < 6; v++) {
      this.tiles[`taiga_floor_${v}`] = makeSprite(32, 32, (ctx) => {
        px(ctx, 0, 0, 32, 32, '#46584a');
        for (let y = 0; y < 32; y += 2) {
          for (let x = 0; x < 32; x += 2) {
            const h = hashPx(x, y, 1511 + v * 41);
            if (h < 0.17) px(ctx, x, y, 2, 2, '#3b4b3f');
            else if (h > 0.85) px(ctx, x, y, 2, 1, '#536756');
          }
        }
        pxEllipse(ctx, 10 + (v * 5) % 13, 12 + (v * 4) % 11, 5, 3, v % 2 === 0 ? '#506453' : '#3d4d40');
        // 落松针褐斑与淡青地衣
        px(ctx, 7 + v * 3, 18, 3, 1, '#6f573d');
        px(ctx, 19 - v * 2, 9 + v, 2, 1, '#7c6246');
        if (v === 1 || v === 3 || v === 5) {
          px(ctx, 14 + v * 2, 22, 3, 2, '#8da39a');
          px(ctx, 15 + v * 2, 22, 2, 1, '#a9bdb4');
        }
      });
    }
    this.tiles.taiga_floor = this.tiles.taiga_floor_0;

    // 13i) 32×32 太阴冰盖晶裂玄冰 (glacier_ice_0..5 — 半透明冰蓝裂纹极地冰原)
    for (let v = 0; v < 6; v++) {
      this.tiles[`glacier_ice_${v}`] = makeSprite(32, 32, (ctx) => {
        px(ctx, 0, 0, 32, 32, '#88b6ca');
        for (let y = 0; y < 32; y += 2) {
          for (let x = 0; x < 32; x += 2) {
            const h = hashPx(x, y, 1609 + v * 29);
            if (h < 0.16) px(ctx, x, y, 2, 2, '#78a7bc');
            else if (h > 0.85) px(ctx, x, y, 2, 1, '#a2cde0');
          }
        }
        pxEllipse(ctx, 12 + (v * 4) % 12, 11 + (v * 5) % 10, 6, 3.2, '#9ec9dc');
        // 极地冰裂晶纹与微光折射
        if (v % 2 === 0) {
          pxLine(ctx, 6 + v * 2, 8, 16 + v, 17, '#5a8ca6');
          pxLine(ctx, 7 + v * 2, 8, 17 + v, 17, '#d8f0fa');
        } else {
          pxLine(ctx, 24 - v * 2, 9, 13, 21, '#5a8ca6');
          px(ctx, 16, 15, 2, 1, '#eef9ff');
        }
      });
    }
    this.tiles.glacier_ice = this.tiles.glacier_ice_0;

    // 13j) 32×32 赤煞火山玄黑熔灰 (volcanic_ash_0..5 — 黑曜火山灰与暗红微熔裂隙)
    for (let v = 0; v < 6; v++) {
      this.tiles[`volcanic_ash_${v}`] = makeSprite(32, 32, (ctx) => {
        px(ctx, 0, 0, 32, 32, '#353238');
        for (let y = 0; y < 32; y += 2) {
          for (let x = 0; x < 32; x += 2) {
            const h = hashPx(x, y, 1709 + v * 43);
            if (h < 0.19) px(ctx, x, y, 2, 2, '#2a272d');
            else if (h > 0.85) px(ctx, x, y, 2, 1, '#433f47');
          }
        }
        pxEllipse(ctx, 13 + (v * 4) % 10, 15 + (v * 3) % 9, 5, 3, '#2d2a30');
        if (v === 1 || v === 4) {
          // 深岩暗红熔岩微裂隙
          pxLine(ctx, 10 + v * 2, 10, 16 + v, 16, '#8c3020');
          px(ctx, 13 + v, 13, 2, 1, '#d9632c');
          px(ctx, 14 + v, 13, 1, 1, '#f2b15a');
        }
      });
    }
    this.tiles.volcanic_ash = this.tiles.volcanic_ash_0;

    // 13k) 32×32 金沙仙港细腻金滩 (beach_sand_0..5 — 温暖柔和滨海细沙滩与微贝)
    for (let v = 0; v < 6; v++) {
      this.tiles[`beach_sand_${v}`] = makeSprite(32, 32, (ctx) => {
        px(ctx, 0, 0, 32, 32, '#cab88c');
        for (let y = 0; y < 32; y += 2) {
          for (let x = 0; x < 32; x += 2) {
            const h = hashPx(x, y, 1811 + v * 31);
            if (h < 0.16) px(ctx, x, y, 2, 2, '#bca87c');
            else if (h > 0.85) px(ctx, x, y, 2, 1, '#d8c89e');
          }
        }
        pxEllipse(ctx, 11 + (v * 5) % 12, 14 + (v * 4) % 10, 6, 2.8, '#d6c59b');
        if (v === 2 || v === 5) {
          px(ctx, 18 - v, 19, 2, 2, '#eae1d0');
          px(ctx, 18 - v, 20, 1, 1, '#9c8c72');
        }
      });
    }
    this.tiles.beach_sand = this.tiles.beach_sand_0;

    // 14) 32×32 地下矿洞无缝玄石地（6 套无框玄岩）
    for (let v = 0; v < 6; v++) {
      this.tiles[`cavern_${v}`] = makeSprite(32, 32, (ctx) => {
        px(ctx, 0, 0, 32, 32, '#252438');
        for (let y = 0; y < 32; y += 2) {
          for (let x = 0; x < 32; x += 2) {
            const h = hashPx(x, y, 719 + v * 37);
            if (h < 0.18) px(ctx, x, y, 2, 2, '#1d1c2d');
            else if (h > 0.85) px(ctx, x, y, 2, 1, '#313049');
          }
        }
        pxEllipse(ctx, 13 + (v * 5) % 12, 14 + (v * 4) % 11, 5, 3.5, v % 2 === 0 ? '#2f2e47' : '#1e1d2e');
        if (v === 2 || v === 5) {
          px(ctx, 11 + v * 2, 19, 2, 1, '#2ec4b6');
          px(ctx, 12 + v * 2, 19, 1, 1, '#a5f3fc');
        }
      });
    }
    this.tiles.cavern = this.tiles.cavern_0;

    // 15) 32×32 攻城战无缝石砖广场（6 套风化要塞石地 — 去掉通长横缝！）
    for (let v = 0; v < 6; v++) {
      this.tiles[`siege_stone_${v}`] = makeSprite(32, 32, (ctx) => {
        px(ctx, 0, 0, 32, 32, '#686662');
        const seam = '#56544f';
        const hi = '#78756f';
        for (let y = 0; y < 32; y += 2) {
          for (let x = 0; x < 32; x += 2) {
            const h = hashPx(x, y, 683 + v * 31);
            if (h < 0.16) px(ctx, x, y, 2, 2, '#5e5c57');
            else if (h > 0.85) px(ctx, x, y, 2, 1, hi);
          }
        }
        const ox = 2 + (v % 3) * 3;
        px(ctx, ox, 15, 22, 1, seam);
        px(ctx, ox + 1, 16, 20, 1, hi);
        px(ctx, 11 + (v % 3) * 4, 2, 1, 12, seam);
        px(ctx, (22 + (v % 3) * 4) % 28 + 2, 17, 1, 12, seam);
        px(ctx, 6 + v * 3, 7, 4, 2, hi);
        px(ctx, 18 - v * 2, 23, 4, 2, '#5d5a55');
      });
    }
    this.tiles.siege_stone = this.tiles.siege_stone_0;

    // 32×32 深空虚空星渊（紫绀星云 + 闪烁繁星微尘）
    this.tiles.void_space = makeSprite(32, 32, (ctx) => {
      px(ctx, 0, 0, 32, 32, '#070514');
      // 柔和紫青星云微缕
      for (let y = 0; y < 32; y += 2) {
        for (let x = 0; x < 32; x += 2) {
          const h = hashPx(x, y, 707);
          if (h > 0.84) px(ctx, x, y, 2, 2, '#140c2e');
          else if (h < 0.14) px(ctx, x, y, 2, 2, '#0c132b');
        }
      }
      pxEllipse(ctx, 10, 12, 7, 4, '#1b1138');
      pxEllipse(ctx, 23, 23, 6, 3.5, '#10203a');
      // 多层次星点（青星、金星、淡紫星、十字亮星）
      px(ctx, 5, 6, 1, 1, '#93c5fd');
      px(ctx, 25, 4, 1, 1, '#fde68a');
      px(ctx, 14, 25, 1, 1, '#c4b5fd');
      px(ctx, 28, 17, 1, 1, '#38f9d7');
      px(ctx, 4, 24, 1, 1, '#e2e8f0');
      px(ctx, 19, 10, 3, 1, '#7dd3fc');
      px(ctx, 20, 9, 1, 3, '#7dd3fc');
      px(ctx, 20, 10, 1, 1, '#ffffff');
    });

    // 32×32 玄金仙舰甲板（深空浮空要塞主甲板，黑金铆钉 + 青玉导能纹）
    this.tiles.space_deck = makeSprite(32, 32, (ctx) => {
      px(ctx, 0, 0, 32, 32, '#0c101d');
      px(ctx, 1, 1, 30, 30, '#182034');
      px(ctx, 2, 2, 28, 28, '#1f2942');
      // 上左高光与下右阴面
      px(ctx, 2, 2, 28, 1, '#334369');
      px(ctx, 2, 2, 1, 28, '#2b3859');
      px(ctx, 2, 29, 28, 1, '#0e1424');
      px(ctx, 29, 2, 1, 28, '#0e1424');
      // 中缝装甲线与鎏金铆钉
      px(ctx, 2, 15, 28, 2, '#111726');
      px(ctx, 15, 2, 2, 28, '#111726');
      for (const [rx, ry] of [[4, 4], [26, 4], [4, 26], [26, 26]]) {
        px(ctx, rx, ry, 2, 2, '#d9a441');
        px(ctx, rx, ry, 1, 1, '#fef08a');
      }
      // 仙工青玉电路刻线
      px(ctx, 8, 8, 5, 1, '#206b73');
      px(ctx, 19, 23, 5, 1, '#206b73');
      px(ctx, 15, 15, 2, 2, '#38f9d7');
    });

    // 32×32 虚空星光能量桥（深空攻城跨星渊光桥）
    this.tiles.energy_bridge = makeSprite(32, 32, (ctx) => {
      px(ctx, 0, 0, 32, 32, '#091526');
      px(ctx, 0, 2, 32, 28, '#0f2942');
      px(ctx, 0, 4, 32, 24, '#154463');
      // 上下发光鎏金护栏导轨
      px(ctx, 0, 1, 32, 2, '#d9a441');
      px(ctx, 0, 1, 32, 1, '#fef08a');
      px(ctx, 0, 29, 32, 2, '#d9a441');
      px(ctx, 0, 30, 32, 1, '#92400e');
      // 发光青玉能量横栅
      for (let x = 2; x < 32; x += 6) {
        px(ctx, x, 5, 3, 22, '#22d3ee');
        px(ctx, x + 1, 6, 1, 20, '#a5f3fc');
      }
      px(ctx, 0, 15, 32, 2, '#38f9d7');
    });

    // 32×32 × 4帧 赤炎熔岩护城河 (lava_moat_0..3 — 翻涌炽焰岩浆 + 暗玄武岩裂壳 + 沸腾金泡)
    for (let f = 0; f < 4; f++) {
      this.tiles[`lava_moat_${f}`] = makeSprite(32, 32, (ctx) => {
        px(ctx, 0, 0, 32, 32, '#7c1d12'); // 暗红炙热熔基底
        // 流动暗红/亮橙岩浆带
        for (let y = 0; y < 32; y += 2) {
          for (let x = 0; x < 32; x += 2) {
            const sx = (x + f * 4) % 32;
            const h = hashPx(sx, y, 911);
            if (h > 0.72) px(ctx, x, y, 2, 2, '#ea580c');
            else if (h > 0.48) px(ctx, x, y, 2, 2, '#b91c1c');
            else if (h < 0.16) px(ctx, x, y, 2, 2, '#3b1512'); // 浮动的冷却玄武岩黑壳
          }
        }
        // 炽亮橙金熔流脉络（逐帧平滑横移）
        const ox = f * 8;
        for (let i = 0; i < 3; i++) {
          const ly = 5 + i * 10;
          const lx = (ox + i * 11) % 32;
          px(ctx, lx, ly, 10, 3, '#f97316');
          px(ctx, (lx + 2) % 32, ly + 1, 6, 1, '#facc15');
          if (lx + 10 > 32) {
            px(ctx, 0, ly, lx + 10 - 32, 3, '#f97316');
          }
        }
        // 冷却黑岩浮块（衬托炙热对比度）
        pxEllipse(ctx, (8 + f * 2) % 28 + 2, 24, 5, 2.5, '#2b100e');
        pxEllipse(ctx, (22 - f * 2 + 28) % 28 + 2, 9, 4, 2, '#2b100e');
        // 4帧沸腾爆裂的白金岩浆气泡
        const b1x = 12, b1y = 14;
        const b2x = 24, b2y = 25;
        if (f === 0) {
          pxEllipse(ctx, b1x, b1y, 2, 2, '#facc15');
          px(ctx, b2x, b2y, 2, 2, '#fb923c');
        } else if (f === 1) {
          pxEllipse(ctx, b1x, b1y, 3.5, 3, '#f97316');
          pxEllipse(ctx, b1x, b1y, 2, 1.5, '#fef08a');
          px(ctx, b1x - 1, b1y - 1, 1, 1, '#ffffff');
        } else if (f === 2) {
          pxRing(ctx, b1x, b1y, 4, 3.5, 2.2, 1.8, '#facc15');
          pxEllipse(ctx, b2x, b2y, 2.5, 2, '#fde047');
        } else {
          px(ctx, b1x - 3, b1y - 2, 2, 2, '#fef08a');
          px(ctx, b1x + 2, b1y + 1, 2, 1, '#f97316');
          pxEllipse(ctx, b2x, b2y, 3.5, 3, '#facc15');
          px(ctx, b2x, b2y - 1, 2, 2, '#ffffff');
        }
      });
    }
    this.tiles.lava_moat = this.tiles.lava_moat_0;

    // 32×32 × 4帧 白骨毒煞护城河 (poison_moat_0..3 — 幽紫碧绿瘴毒泥潭 + 荧光沸泡)
    for (let f = 0; f < 4; f++) {
      this.tiles[`poison_moat_${f}`] = makeSprite(32, 32, (ctx) => {
        px(ctx, 0, 0, 32, 32, '#13241c'); // 阴森深碧毒渊底
        for (let y = 0; y < 32; y += 2) {
          for (let x = 0; x < 32; x += 2) {
            const sx = (x + f * 3) % 32;
            const h = hashPx(sx, y, 613);
            if (h > 0.74) px(ctx, x, y, 2, 2, '#1e4d2b');
            else if (h > 0.56) px(ctx, x, y, 2, 2, '#28173d'); // 幽紫魔瘴暗流
            else if (h < 0.14) px(ctx, x, y, 2, 2, '#3f6212');
          }
        }
        // 游走的荧光毒绿/魔紫漩涡纹
        const ox = f * 8;
        for (let i = 0; i < 3; i++) {
          const py0 = 6 + i * 9;
          const px0 = (ox + i * 10) % 32;
          px(ctx, px0, py0, 9, 2, i === 1 ? '#7e22ce' : '#22c55e');
          px(ctx, (px0 + 2) % 32, py0, 5, 1, i === 1 ? '#c084fc' : '#a3e635');
        }
        // 4帧毒气泡鼓起与碎裂
        const p1x = 10, p1y = 11;
        const p2x = 22, p2y = 22;
        if (f === 0) {
          pxEllipse(ctx, p1x, p1y, 2, 2, '#84cc16');
          px(ctx, p2x, p2y, 2, 2, '#a855f7');
        } else if (f === 1) {
          pxEllipse(ctx, p1x, p1y, 3.5, 3, '#4ade80');
          px(ctx, p1x - 1, p1y - 1, 2, 1, '#ecfccb');
          pxEllipse(ctx, p2x, p2y, 2.5, 2, '#c084fc');
        } else if (f === 2) {
          pxRing(ctx, p1x, p1y, 4, 3, 2.2, 1.5, '#a3e635');
          pxEllipse(ctx, p2x, p2y, 3.5, 3, '#a855f7');
          px(ctx, p2x - 1, p2y - 1, 2, 1, '#f3e8ff');
        } else {
          px(ctx, p1x - 2, p1y, 2, 2, '#bef264');
          pxRing(ctx, p2x, p2y, 4, 3, 2, 1.5, '#c084fc');
        }
      });
    }
    this.tiles.poison_moat = this.tiles.poison_moat_0;

    // 14) v3.0 三种永久改造地形（焦熔晶坑 glassed_crater / 填海灵土 reclaimed_land / 地脉裂隙 spirit_rift — 无缝4变体零硬边！）
    for (let v = 0; v < 4; v++) {
      // 14a) 焦熔晶坑 (glassed_crater — 天基光矛灼烧山脉后的黑曜玻璃化熔岩坑面 + 微弱紫橘晶纹！)
      this.tiles[`glassed_crater_${v}`] = makeSprite(32, 32, (ctx) => {
        px(ctx, 0, 0, 32, 32, '#241f2b');
        for (let y = 0; y < 32; y += 2) {
          for (let x = 0; x < 32; x += 2) {
            const h = hashPx(x, y, 911 + v * 67);
            if (h < 0.22) px(ctx, x, y, 2, 2, '#1a1621');
            else if (h > 0.84) px(ctx, x, y, 2, 2, '#332c3e');
          }
        }
        // 玻璃化环形冷却熔痕与暗红余烬细缝
        const cx = 12 + (v % 2) * 8;
        const cy = 12 + Math.floor(v / 2) * 8;
        pxRing(ctx, cx, cy, 8, 6, 6, 4.5, '#3b3347');
        pxLine(ctx, 6 + v * 2, 8, 22 - v * 2, 24, '#14111a', 2);
        pxLine(ctx, 7 + v * 2, 8, 21 - v * 2, 23, v % 2 === 0 ? '#ea580c' : '#9333ea', 1);
        // 细碎晶化反光点
        px(ctx, 9 + v * 4, 11 + (v % 2) * 6, 2, 1, '#c084fc');
        px(ctx, 21 - v * 3, 19 - (v % 2) * 4, 2, 1, '#fb923c');
        px(ctx, 14 + v * 2, 15, 1, 1, '#fef08a');
      });

      // 14b) 填海灵土 (reclaimed_land — 蒸海填土而成的新生温润沙金灵壤 + 灵盐微晶与初萌嫩草！)
      this.tiles[`reclaimed_land_${v}`] = makeSprite(32, 32, (ctx) => {
        px(ctx, 0, 0, 32, 32, '#8b7d5b');
        for (let y = 0; y < 32; y += 2) {
          for (let x = 0; x < 32; x += 2) {
            const h = hashPx(x, y, 947 + v * 73);
            if (h < 0.20) px(ctx, x, y, 2, 2, '#7a6d4e');
            else if (h > 0.82) px(ctx, x, y, 2, 2, '#9c8e6b');
          }
        }
        // 干涸水纹泥沙脉络
        pxEllipse(ctx, 10 + v * 3, 14 + (v % 2) * 5, 6, 3.5, '#9e906d');
        px(ctx, 6 + v * 2, 22 - v * 2, 8, 1, '#6f6346');
        // 灵盐微晶与新生嫩绿芽点
        px(ctx, 18 + (v % 2) * 5, 9 + v * 2, 2, 1, '#ccfbf1');
        px(ctx, 8 + v * 4, 24 - (v % 2) * 3, 2, 2, '#547e53');
        px(ctx, 9 + v * 4, 23 - (v % 2) * 3, 1, 1, '#86efac');
      });

      // 14c) 地脉裂隙 (spirit_rift — 移山碎岳显露的玄岩地脉裂谷 + 璀璨青玉灵能裂纹！)
      this.tiles[`spirit_rift_${v}`] = makeSprite(32, 32, (ctx) => {
        px(ctx, 0, 0, 32, 32, '#1b2636');
        for (let y = 0; y < 32; y += 2) {
          for (let x = 0; x < 32; x += 2) {
            const h = hashPx(x, y, 983 + v * 59);
            if (h < 0.22) px(ctx, x, y, 2, 2, '#131c29');
            else if (h > 0.84) px(ctx, x, y, 2, 2, '#273549');
          }
        }
        // 纵横发亮地脉灵隙（玄深沟壑 + 青玉脉动核心！）
        const x1 = 4 + (v % 2) * 4;
        const y1 = 6 + Math.floor(v / 2) * 5;
        const x2 = 26 - (v % 2) * 4;
        const y2 = 25 - Math.floor(v / 2) * 4;
        pxLine(ctx, x1, y1, 16, 16, '#09111c', 4);
        pxLine(ctx, 16, 16, x2, y2, '#09111c', 4);
        pxLine(ctx, x1, y1, 16, 16, '#0d9488', 2);
        pxLine(ctx, 16, 16, x2, y2, '#14b8a6', 2);
        pxLine(ctx, x1 + 1, y1, 16, 16, '#38f9d7', 1);
        pxLine(ctx, 16, 16, x2 - 1, y2, '#a5f3fc', 1);
        px(ctx, 15, 15, 3, 3, '#38f9d7');
        px(ctx, 16, 16, 1, 1, '#ffffff');
      });
    }
    this.tiles.glassed_crater = this.tiles.glassed_crater_0;
    this.tiles.reclaimed_land = this.tiles.reclaimed_land_0;
    this.tiles.spirit_rift = this.tiles.spirit_rift_0;
  }

  // =========================================================================
  // 2. HD 环境资源 (44×58 跨格古松 / 44×58 跨格国风墨竹 · 32×32 立体矿脉/浆果/灵草 · 40×40 精细现代废墟)
  // =========================================================================
  _buildProps() {
    // 44×58 跨格修长国风翠竹丛（与古松 44×58 对齐：居中偏 +2px + 4 根纤细挺拔错落竹竿 + 米白横竹节 + 舒展不对称披针形竹叶簇！）
    this.props.bamboo = makeOutlinedSprite(44, 58, '#0c1c16', (ctx) => {
      // 根部苔藓土墩与幼笋芽（+2px 居中对齐）
      pxEllipse(ctx, 22, 54, 10, 2.5, '#2b4a33');
      pxEllipse(ctx, 20, 53, 7, 1.8, '#44754d');
      // 左侧矮竹笋尖
      px(ctx, 9, 49, 3, 5, '#4d824b');
      px(ctx, 10, 46, 2, 3, '#83b56c');
      px(ctx, 10, 49, 2, 1, '#eef2c4');

      // 辅助画一根自然微倾的纤细竹竿（每 7px 带清晰米白/浅黄横竹节！）
      const drawCulm = (xBot, yBot, xTop, yTop, w, nodeStep) => {
        const len = Math.max(1, yBot - yTop);
        for (let y = yBot; y >= yTop; y--) {
          const t = (yBot - y) / len;
          const cx = Math.round(xBot + (xTop - xBot) * t);
          // 圆柱三色受光：左上暖阳亮翠、中段翡翠竹青、右下深墨竹荫
          px(ctx, cx, y, w, 1, '#1d4d38');
          if (w >= 3) {
            px(ctx, cx, y, 1, 1, '#66ad76');
            px(ctx, cx + 1, y, 1, 1, '#347a56');
          } else {
            px(ctx, cx, y, 1, 1, '#529967');
          }
          // 醒目横竹节（下暗沟 + 上米白浅黄凸环，一眼认出是竹子！）
          const dyFromBot = yBot - y;
          if (dyFromBot >= 5 && dyFromBot % nodeStep === 0 && y > yTop + 3) {
            px(ctx, cx, y + 1, w, 1, '#133526');
            px(ctx, cx - 1, y, w + 1, 1, '#e8ecb8');
            px(ctx, cx, y, Math.max(1, w - 1), 1, '#f7f8d6');
          }
        }
      };

      // 4 根高低错落、亭亭玉立的国风竹竿（+2px 居中，竿间保留通透缝隙！）
      drawCulm(14, 54, 11, 16, 3, 7);  // 左中竿（微向左舒展）
      drawCulm(20, 55, 19, 7,  3, 8);  // 主高竿（挺拔中轴）
      drawCulm(26, 54, 28, 10, 3, 7);  // 右高竿（微向右扬）
      drawCulm(31, 54, 34, 22, 2, 7);  // 远右纤竿

      // 精细披针形竹叶簇绘制器（细斜枝 + 3~5 片尖锐舒展飘逸竹叶，绝非圆墩块！）
      const drawBambooSprig = (ox, oy, dir, scale = 1) => {
        pxLine(ctx, ox, oy, ox + dir * Math.round(5 * scale), oy - Math.round(3 * scale), '#2b6146', 1);
        const bx = ox + dir * Math.round(3 * scale);
        const by = oy - Math.round(2 * scale);
        // 上扬尖叶
        pxLine(ctx, bx, by, bx + dir * Math.round(6 * scale), by - Math.round(4 * scale), '#549b6a', 2);
        pxLine(ctx, bx + dir * Math.round(4 * scale), by - Math.round(3 * scale), bx + dir * Math.round(8 * scale), by - Math.round(5 * scale), '#96d193', 1);
        // 平展中长叶（宽腹尖尾）
        pxLine(ctx, bx, by + 1, bx + dir * Math.round(7 * scale), by, '#296045', 2);
        pxLine(ctx, bx + dir * Math.round(2 * scale), by, bx + dir * Math.round(6 * scale), by - 1, '#6eb87f', 1);
        px(ctx, bx + dir * Math.round(9 * scale), by + 1, 2, 1, '#41855e');
        // 下垂优雅竹叶（国画墨竹经典撇捺笔意）
        pxLine(ctx, bx, by + 1, bx + dir * Math.round(5 * scale), by + Math.round(5 * scale), '#1c4a36', 2);
        pxLine(ctx, bx + dir * Math.round(4 * scale), by + Math.round(4 * scale), bx + dir * Math.round(7 * scale), by + Math.round(7 * scale), '#367554', 1);
        // 反向平衡小尖叶
        pxLine(ctx, bx, by, bx - dir * Math.round(4 * scale), by - Math.round(2 * scale), '#478c61', 1);
      };

      // 顶部与上中段高低错落舒展的不对称披针形竹叶冠（充分利用 44px 宽度！）
      drawBambooSprig(19, 10, -1, 1.18);
      drawBambooSprig(20, 9,   1, 1.15);
      drawBambooSprig(28, 12,  1, 1.12);
      drawBambooSprig(27, 14, -1, 0.92);
      drawBambooSprig(11, 18, -1, 1.05);
      drawBambooSprig(13, 19,  1, 0.85);
      drawBambooSprig(34, 23,  1, 0.95);
      drawBambooSprig(19, 25, -1, 0.80);
      drawBambooSprig(27, 29,  1, 0.82);
      // 不对称远端飘逸竹梢（左上轻探 + 右中舒展，强化国画风韵！）
      pxLine(ctx, 6, 15, 2, 13, '#6eb87f', 1);
      pxLine(ctx, 2, 13, 1, 16, '#367554', 1);
      pxLine(ctx, 37, 20, 42, 18, '#7cc488', 1);
      pxLine(ctx, 39, 22, 42, 25, '#347353', 1);
      // 极轻中段点缀双叶（不遮挡主体竹节）
      pxLine(ctx, 13, 35, 7, 33, '#3e845c', 1);
      pxLine(ctx, 7, 33, 4, 36, '#74ba82', 1);
      pxLine(ctx, 31, 38, 37, 36, '#2d664a', 1);
      pxLine(ctx, 37, 36, 40, 39, '#5aa170', 1);
      // 冠顶零星暖阳嫩尖
      for (const [hx, hy] of [[14, 4], [20, 3], [29, 6], [7, 12], [36, 18]]) {
        px(ctx, hx, hy, 2, 1, '#b5e3a4');
      }
    });

    // 44×58 跨格高清苍劲古松绘制器（扎实带根纹理红褐树干 + 三层不对称蓬松松针枝冠，一眼认出是真正的古树！）
    const makeAncientPine = (isSpirit = false) => makeOutlinedSprite(44, 58, isSpirit ? '#0d1c1d' : '#0c1813', (ctx) => {
      // 1) 扎实抓地老根与红褐纹理粗壮树干（7~9px 宽，清晰外露 21px，彻底告别绿柱子！）
      // 抓地粗根（左/中/右三叉盘根）
      pxLine(ctx, 19, 49, 13, 55, '#472a19', 3);
      pxLine(ctx, 19, 49, 14, 54, '#7c4c2e', 1);
      pxLine(ctx, 24, 49, 30, 55, '#3b2113', 3);
      pxLine(ctx, 24, 50, 29, 54, '#603922', 1);
      px(ctx, 16, 51, 12, 4, '#54321e');
      px(ctx, 17, 51, 5, 3, '#7e4e30');
      px(ctx, 23, 52, 4, 3, '#3a2113');

      // 主树干（y=32..53，带轻微古松自然弯曲与树皮纵裂纹理）
      px(ctx, 18, 32, 8, 21, '#5c3721');
      px(ctx, 18, 33, 2, 20, '#8d5938'); // 左上暖阳树皮亮棱
      px(ctx, 19, 34, 1, 16, '#ad744c'); // 树皮高光细线
      px(ctx, 20, 32, 3, 21, '#6b4128'); // 中间红褐树皮
      px(ctx, 24, 32, 2, 21, '#3b2214'); // 右侧沉稳树皮暗影
      // 树皮裂纹与老树节
      px(ctx, 21, 37, 1, 5, '#3f2415');
      px(ctx, 23, 43, 1, 6, '#2d180e');
      px(ctx, 20, 46, 2, 2, '#3d2213');
      px(ctx, 19, 41, 1, 3, '#4c2c1a');

      // 探出的左右粗壮枝桠（真实托起上下不对称松枝层！）
      pxLine(ctx, 19, 36, 11, 33, '#5c3721', 3);
      pxLine(ctx, 18, 35, 11, 32, '#8a5636', 1);
      pxLine(ctx, 24, 32, 33, 28, '#4a2b19', 3);
      pxLine(ctx, 24, 31, 32, 28, '#75472b', 1);
      pxLine(ctx, 21, 27, 14, 23, '#52301d', 2);

      // 松针色板（古松：暖阳翠绿左上高光 + 沉稳松绿中调 + 墨松右下深荫；灵松：清雅青玉灵叶）
      const pal = isSpirit
        ? { deep: '#123333', dark: '#1c4d4a', mid: '#2b6f66', lite: '#479988', hi: '#73c4ae', tip: '#b3ebd6' }
        : { deep: '#112920', dark: '#1b3f31', mid: '#295d45', lite: '#3f7e58', hi: '#61a36e', tip: '#95c988' };

      // 辅助画蓬松不规则松针团（锯齿感有机松针团簇，而非光滑椭圆！）
      const drawBoughPad = (blobs) => {
        // 先铺右下深墨树荫底垫
        for (const [bx, by, rx, ry] of blobs) {
          pxEllipse(ctx, bx + 1, by + 2, rx, ry, pal.deep);
          pxEllipse(ctx, bx, by + 1, rx, ry, pal.dark);
        }
        // 中层饱满松针体积
        for (const [bx, by, rx, ry] of blobs) {
          pxEllipse(ctx, bx - 0.5, by, Math.max(2, rx - 1), Math.max(1.5, ry - 0.8), pal.mid);
        }
        // 左上暖阳受光松针蓬松层
        for (const [bx, by, rx, ry] of blobs) {
          pxEllipse(ctx, bx - 1.5, by - 1.2, Math.max(2, rx - 2.2), Math.max(1.2, ry - 1.5), pal.lite);
          if (rx >= 4.5) {
            pxEllipse(ctx, bx - 2, by - 1.8, Math.max(1.5, rx - 3.5), Math.max(1, ry - 2.2), pal.hi);
          }
        }
        // 边缘锯齿感松针簇毛刺（打破几何轮廓！）
        for (const [bx, by, rx, ry] of blobs) {
          px(ctx, bx - rx - 1, by, 2, 1, pal.lite);
          px(ctx, bx + rx - 1, by + 1, 2, 1, pal.dark);
          px(ctx, bx - 2, by - ry, 2, 1, pal.tip);
          px(ctx, bx + 1, by - ry, 2, 1, pal.hi);
        }
      };

      // 2) 第一层：下层不对称舒展迎客松枝（左枝偏低舒展、右枝略高平衡）
      drawBoughPad([
        [9,  32, 6.5, 3.8],
        [15, 30, 7.0, 4.0],
        [22, 31, 6.2, 3.6],
        [30, 28, 7.2, 4.0],
        [36, 29, 5.5, 3.4],
      ]);
      // 树冠下方若隐若现的两颗小松果与暗影枝节
      px(ctx, 13, 35, 2, 3, '#6e3f23'); px(ctx, 13, 35, 1, 1, '#9c623b');
      px(ctx, 32, 32, 2, 3, '#5c331c');

      // 3) 第二层：中层丰茂苍翠松冠（向右微错开，形成生动层级）
      drawBoughPad([
        [12, 22, 6.5, 4.0],
        [19, 20, 7.8, 4.4],
        [27, 21, 7.5, 4.2],
        [33, 22, 5.4, 3.4],
        [22, 16, 6.8, 3.8],
      ]);

      // 4) 第三层：顶层凌云树冠峰（受天光直射，暖阳翠绿层次最清亮）
      drawBoughPad([
        [16, 12, 5.6, 3.4],
        [23, 11, 6.5, 3.8],
        [28, 13, 4.8, 3.0],
        [21, 7,  5.2, 3.2],
        [22, 4,  3.2, 2.0],
      ]);

      // 顶部松针细碎阳光亮斑（灵松额外点缀微光露珠）
      const highlights = [[8, 28], [14, 26], [28, 24], [11, 18], [18, 15], [25, 16], [15, 9], [20, 5], [23, 3]];
      for (const [hx, hy] of highlights) {
        px(ctx, hx, hy, 2, 1, pal.tip);
      }
      if (isSpirit) {
        for (const [sx, sy] of [[11, 29], [29, 26], [17, 18], [26, 14], [21, 8]]) {
          px(ctx, sx, sy, 2, 2, '#fef08a');
          px(ctx, sx, sy, 1, 1, '#ffffff');
        }
      }
    });

    this.props.pine = makeAncientPine(false);
    this.props.tree = this.props.pine;
    this.props.spirit_tree = makeAncientPine(true);

    // 32×32 鲜红浆果灌木丛
    const berryBush = makeOutlinedSprite(32, 32, '#0c1c12', (ctx) => {
      pxEllipse(ctx, 16, 19, 12, 8, '#1d5233');
      pxEllipse(ctx, 11, 16, 7, 6, '#276e44');
      pxEllipse(ctx, 21, 17, 7, 6, '#22613b');
      pxEllipse(ctx, 16, 13, 8, 6, '#368f58');
      pxEllipse(ctx, 14, 11, 5, 3, '#52b874');
      // 饱满闪亮红灵果
      const berries = [[8, 16], [13, 11], [19, 12], [23, 17], [15, 19], [10, 22], [20, 22], [17, 15]];
      for (const [bx, by] of berries) {
        px(ctx, bx, by, 3, 3, '#be123c');
        px(ctx, bx, by, 2, 2, '#f43f5e');
        px(ctx, bx, by, 1, 1, '#ffe4e6');
      }
    }, (ctx) => {
      pxEllipse(ctx, 16, 28, 11, 2.5, 'rgba(0,0,0,0.32)');
    });
    this.props.berry = berryBush;
    this.props.berry_bush = berryBush;

    // 32×32 发光野生灵草丛
    const wildHerb = makeOutlinedSprite(32, 32, '#091c1a', (ctx) => {
      // 扇形展开的灵草叶片
      pxLine(ctx, 16, 26, 6, 14, '#1b6b59', 3);
      pxLine(ctx, 16, 26, 24, 14, '#1b6b59', 3);
      pxLine(ctx, 16, 26, 10, 9, '#2ec4b6', 3);
      pxLine(ctx, 16, 26, 21, 9, '#2ec4b6', 3);
      pxLine(ctx, 16, 26, 15, 7, '#38f9d7', 3);
      // 金色灵草花苞
      for (const [fx, fy] of [[9, 7], [15, 5], [21, 8]]) {
        px(ctx, fx, fy, 3, 3, '#f59e0b');
        px(ctx, fx, fy, 2, 2, '#fde047');
        px(ctx, fx, fy, 1, 1, '#ffffff');
      }
    }, (ctx) => {
      pxEllipse(ctx, 16, 28, 9, 2, 'rgba(0,0,0,0.28)');
    });
    this.props.herb = wildHerb;
    this.props.wild_herb = wildHerb;

    // 32×32 立体多面矿脉（石、玄铁、赤铜、灵炭）
    const makeOre = (dark, base, mid, hi, cDark, cMain, cHi) =>
      makeOutlinedSprite(32, 32, '#0e111a', (ctx) => {
        pxEllipse(ctx, 16, 19, 12, 8.5, dark);
        pxEllipse(ctx, 15, 17, 11, 7.5, base);
        pxEllipse(ctx, 13, 14, 8, 5, mid);
        px(ctx, 9, 10, 8, 3, hi);
        // 岩石切割棱阴影
        px(ctx, 21, 15, 6, 9, dark);
        px(ctx, 7, 23, 18, 3, dark);
        // 多簇闪耀矿石晶核
        const clusters = [[7, 15, 5, 4], [15, 11, 6, 5], [20, 18, 5, 4], [11, 20, 5, 4]];
        for (const [cx, cy, cw, ch] of clusters) {
          px(ctx, cx, cy, cw, ch, cDark);
          px(ctx, cx, cy, cw - 1, ch - 1, cMain);
          px(ctx, cx + 1, cy, 2, 1, cHi);
        }
      }, (ctx) => {
        pxEllipse(ctx, 16, 28, 12, 2.5, 'rgba(0,0,0,0.34)');
      });

    this.props.stone      = makeOre('#334155', '#475569', '#64748b', '#94a3b8', '#64748b', '#cbd5e1', '#f8fafc');
    this.props.iron_ore   = makeOre('#2d2b36', '#464352', '#625e70', '#837e94', '#9a3412', '#ea7736', '#fed7aa');
    this.props.copper_ore = makeOre('#302b27', '#4a433d', '#665d54', '#85796e', '#b45309', '#f59e0b', '#fef08a');
    this.props.coal       = makeOre('#11131a', '#242733', '#363b4d', '#4c536b', '#050608', '#14161f', '#94a3b8');

    // 32×32 原灵矿（4帧沉静透亮冰玉青晶柱丛！）
    for (let f = 0; f < 4; f++) {
      const glow = f === 0 ? '#4caab8' : f === 1 ? '#64c2c4' : f === 2 ? '#9cd9db' : '#56b4bd';
      const core = f === 2 ? '#edfafa' : '#cdeeed';
      this.props[`spirit_ore_${f}`] = makeOutlinedSprite(32, 32, '#081521', (ctx) => {
        // 玄青灵石基座
        pxEllipse(ctx, 16, 22, 12, 6, '#1e293b');
        pxEllipse(ctx, 15, 20, 10, 5, '#33415c');
        pxEllipse(ctx, 14, 18, 7, 3, '#475c82');
        // 四根锐利多面发光灵晶柱
        const spires = [
          [7, 11, 4, 11], [13, 5, 6, 16], [20, 9, 5, 13], [11, 14, 4, 9],
        ];
        for (const [sx, sy, sw, sh] of spires) {
          px(ctx, sx, sy + 2, sw, sh - 2, '#0284c7');
          px(ctx, sx + 1, sy, sw - 2, 2, glow);
          px(ctx, sx, sy + 2, Math.ceil(sw / 2), sh - 3, glow);
          px(ctx, sx + 1, sy + 2, 1, Math.floor(sh * 0.6), core);
        }
        // 飘升灵能星点
        const my = (f * 2) % 6;
        px(ctx, 10, 4 + my, 2, 2, '#a5f3fc');
        px(ctx, 22, 7 - (my % 4), 2, 2, '#38f9d7');
      }, (ctx) => {
        pxEllipse(ctx, 16, 28, 12, 2.5, 'rgba(0,0,0,0.36)');
      });
    }
    this.props.spirit_ore = this.props.spirit_ore_0;

    // =========================================================================
    // 40×40 HD 现代废墟建筑 POI (清晰像素招牌 24H / 红十字 / 卷帘门 / 闪烁服务器)
    // =========================================================================

    // 1) 24H 灵能便利店 (40×40)
    this.props.ruin_mart = makeOutlinedSprite(40, 40, '#0a0e16', (ctx) => {
      // 主体混凝土外墙与立体屋顶
      px(ctx, 3, 8, 34, 28, '#475569');
      px(ctx, 5, 10, 30, 24, '#64748b');
      px(ctx, 2, 4, 36, 6, '#334155');
      px(ctx, 4, 5, 32, 2, '#94a3b8');
      // 屋顶空调外机与通风管
      px(ctx, 26, 2, 8, 4, '#cbd5e1');
      px(ctx, 27, 3, 3, 2, '#1e293b');
      px(ctx, 31, 3, 2, 2, '#475569');
      px(ctx, 6, 3, 5, 2, '#64748b');
      // 宽幅发光霓虹招牌带（含清晰 "24H" 像素字！）
      px(ctx, 3, 10, 34, 8, '#0f172a');
      px(ctx, 3, 10, 34, 1, '#22c55e');
      px(ctx, 3, 17, 34, 1, '#38f9d7');
      // 像素 "2"
      px(ctx, 7, 12, 4, 1, '#4ade80'); px(ctx, 10, 13, 1, 1, '#4ade80');
      px(ctx, 7, 14, 4, 1, '#4ade80'); px(ctx, 7, 15, 1, 1, '#4ade80'); px(ctx, 7, 16, 4, 1, '#4ade80');
      // 像素 "4"
      px(ctx, 13, 12, 1, 3, '#38f9d7'); px(ctx, 16, 12, 1, 5, '#38f9d7'); px(ctx, 13, 14, 4, 1, '#38f9d7');
      // 像素 "H"
      px(ctx, 19, 12, 1, 5, '#38f9d7'); px(ctx, 22, 12, 1, 5, '#38f9d7'); px(ctx, 19, 14, 4, 1, '#38f9d7');
      // 霓虹品牌三色条
      px(ctx, 26, 12, 8, 2, '#f97316');
      px(ctx, 26, 14, 8, 2, '#facc15');
      // 绿白条纹遮雨棚
      for (let x = 3; x < 37; x += 4) {
        px(ctx, x, 18, 2, 4, '#16a34a');
        px(ctx, x + 2, 18, 2, 4, '#f1f5f9');
      }
      px(ctx, 3, 21, 34, 1, 'rgba(0,0,0,0.28)');
      // 自动玻璃滑门
      px(ctx, 5, 22, 11, 14, '#0f172a');
      px(ctx, 6, 23, 4, 12, '#38bdf8');
      px(ctx, 11, 23, 4, 12, '#0284c7');
      px(ctx, 7, 24, 2, 3, '#bae6fd'); // 玻璃反光
      // 货架落地橱窗
      px(ctx, 18, 22, 13, 10, '#0f172a');
      px(ctx, 19, 23, 11, 8, '#1e3a5f');
      px(ctx, 20, 24, 9, 2, '#7dd3fc');
      px(ctx, 20, 26, 2, 2, '#ef4444'); px(ctx, 23, 26, 2, 2, '#22c55e'); px(ctx, 26, 26, 3, 2, '#facc15');
      px(ctx, 20, 29, 3, 2, '#fb923c'); px(ctx, 24, 29, 2, 2, '#38f9d7'); px(ctx, 27, 29, 2, 2, '#f472b6');
      // 门旁红色自动贩卖机
      px(ctx, 32, 23, 5, 12, '#b91c1c');
      px(ctx, 33, 24, 3, 5, '#e0f2fe');
      px(ctx, 33, 30, 3, 2, '#0f172a');
      // 门前台阶
      px(ctx, 3, 35, 34, 2, '#334155');
    }, (ctx) => {
      px(ctx, 3, 37, 34, 2, 'rgba(0,0,0,0.38)');
    });

    // 2) 同仁赛博药房 (40×40 — 发光屋顶大红十字 + 蓝白诊所瓷砖 + 药柜窗)
    this.props.ruin_pharm = makeOutlinedSprite(40, 40, '#0a0e16', (ctx) => {
      px(ctx, 3, 9, 34, 27, '#cbd5e1');
      px(ctx, 5, 11, 30, 23, '#e2e8f0');
      // 细瓷砖横纹
      for (let y = 15; y < 34; y += 4) px(ctx, 5, y, 30, 1, '#cbd5e1');
      px(ctx, 2, 6, 36, 4, '#334155');
      // 屋顶大型发光红十字医疗灯箱
      px(ctx, 14, 1, 12, 11, '#0f172a');
      px(ctx, 15, 2, 10, 9, '#ffffff');
      px(ctx, 18, 3, 4, 7, '#ef4444');
      px(ctx, 16, 5, 8, 3, '#ef4444');
      px(ctx, 19, 4, 1, 2, '#fecaca');
      // 蓝青霓虹药房灯带
      px(ctx, 3, 13, 34, 4, '#0369a1');
      px(ctx, 4, 14, 32, 2, '#38bdf8');
      px(ctx, 6, 14, 8, 1, '#e0f2fe');
      px(ctx, 26, 14, 8, 1, '#38f9d7');
      // 玻璃门
      px(ctx, 5, 19, 10, 16, '#1e293b');
      px(ctx, 6, 20, 8, 14, '#93c5fd');
      px(ctx, 9, 20, 2, 14, '#1e293b');
      // 药房透明橱窗与药瓶
      px(ctx, 17, 19, 18, 11, '#0f172a');
      px(ctx, 18, 20, 16, 9, '#fef2f2');
      px(ctx, 18, 24, 16, 1, '#94a3b8');
      for (const [bx, col] of [[20, '#ef4444'], [23, '#22c55e'], [26, '#3b82f6'], [29, '#a855f7'], [32, '#f59e0b']]) {
        px(ctx, bx, 21, 2, 3, col);
        px(ctx, bx, 26, 2, 3, col);
      }
      px(ctx, 3, 35, 34, 2, '#64748b');
    }, (ctx) => {
      px(ctx, 3, 37, 34, 2, 'rgba(0,0,0,0.38)');
    });

    // 3) 天工五金机电铺 (40×40 — 波纹锈铁皮 + 黄黑工程警示带 + 半拉卷帘门 + 工具箱)
    this.props.ruin_hardware = makeOutlinedSprite(40, 40, '#120d0a', (ctx) => {
      // 波纹铁皮主体
      px(ctx, 3, 8, 34, 28, '#52525b');
      for (let x = 5; x < 35; x += 3) {
        px(ctx, x, 9, 1, 26, '#6b6b78');
        px(ctx, x + 1, 9, 1, 26, '#3f3f46');
      }
      // 锈蚀斑块
      px(ctx, 4, 24, 5, 8, '#92400e');
      px(ctx, 29, 13, 6, 6, '#b45309');
      // 斜坡锈铁屋顶
      px(ctx, 2, 4, 36, 5, '#78350f');
      px(ctx, 3, 4, 34, 2, '#b45309');
      // 黄黑工程警示招牌带
      px(ctx, 3, 10, 34, 6, '#18181b');
      for (let x = 4; x < 35; x += 4) {
        px(ctx, x, 10, 2, 2, '#f59e0b');
      }
      px(ctx, 7, 13, 20, 2, '#fde047'); // 招牌灯管
      px(ctx, 30, 12, 4, 3, '#f97316'); // 工程警示灯
      px(ctx, 31, 12, 2, 1, '#fef08a');
      // 工业半拉卷帘门
      px(ctx, 7, 18, 20, 18, '#18181b');
      for (let y = 19; y < 27; y += 2) {
        px(ctx, 8, y, 18, 1, '#94a3b8');
        px(ctx, 8, y + 1, 18, 1, '#64748b');
      }
      // 门内工作台与红工具箱
      px(ctx, 10, 29, 7, 6, '#b45309');
      px(ctx, 11, 29, 5, 2, '#f59e0b');
      px(ctx, 19, 30, 5, 5, '#dc2626');
      // 门外金属油桶
      px(ctx, 29, 25, 6, 10, '#1d4ed8');
      px(ctx, 29, 27, 6, 2, '#93c5fd');
      px(ctx, 29, 32, 6, 1, '#1e3a8a');
      px(ctx, 3, 35, 34, 2, '#27272a');
    }, (ctx) => {
      px(ctx, 3, 37, 34, 2, 'rgba(0,0,0,0.38)');
    });

    // 4) 灵脉芯片研究所 (40×40 — 钛金赛博穹顶 + 卫星天线 + 闪烁服务器机柜落地窗！)
    this.props.ruin_lab = makeOutlinedSprite(40, 40, '#060b14', (ctx) => {
      // 屋顶通讯塔与灵能卫星锅
      px(ctx, 9, 1, 2, 7, '#94a3b8');
      px(ctx, 7, 2, 6, 2, '#38f9d7');
      pxEllipse(ctx, 29, 4, 4, 2.5, '#64748b');
      px(ctx, 28, 3, 2, 1, '#a78bfa');
      px(ctx, 29, 5, 2, 3, '#475569');
      // 暗钛合金科技主体
      px(ctx, 3, 8, 34, 28, '#1e293b');
      px(ctx, 5, 10, 30, 24, '#334155');
      px(ctx, 2, 7, 36, 3, '#0f172a');
      px(ctx, 4, 8, 32, 1, '#38bdf8');
      // 全息招牌灯带
      px(ctx, 5, 12, 30, 4, '#090e1a');
      px(ctx, 7, 13, 26, 2, '#0284c7');
      px(ctx, 9, 13, 14, 1, '#38f9d7');
      px(ctx, 25, 13, 6, 1, '#c084fc');
      // 气密钛金大门与刷卡机
      px(ctx, 6, 19, 8, 16, '#0f172a');
      px(ctx, 7, 20, 6, 14, '#475569');
      px(ctx, 9, 20, 2, 14, '#1e293b');
      px(ctx, 14, 25, 2, 3, '#0f172a');
      px(ctx, 14, 26, 1, 1, '#38f9d7');
      // 宽幅发光服务器机柜观察窗
      px(ctx, 17, 18, 18, 14, '#070b14');
      for (const rx of [19, 24, 29]) {
        px(ctx, rx, 19, 4, 12, '#1e293b');
        px(ctx, rx + 1, 20, 2, 1, '#38f9d7');
        px(ctx, rx + 1, 22, 2, 1, '#22c55e');
        px(ctx, rx + 1, 24, 2, 1, '#38bdf8');
        px(ctx, rx + 1, 26, 2, 1, rx === 24 ? '#c084fc' : '#38f9d7');
        px(ctx, rx + 1, 29, 2, 1, '#22c55e');
      }
      px(ctx, 3, 35, 34, 2, '#0f172a');
    }, (ctx) => {
      px(ctx, 3, 37, 34, 2, 'rgba(0,0,0,0.40)');
    });

    // 5) 已搜刮废墟 (40×40 — 断电封板、破窗与绿藤)
    this.props.ruin_looted = makeOutlinedSprite(40, 40, '#0a0d12', (ctx) => {
      px(ctx, 3, 8, 34, 28, '#363d47');
      px(ctx, 5, 10, 30, 24, '#434b57');
      px(ctx, 2, 5, 36, 4, '#272d36');
      px(ctx, 4, 11, 32, 6, '#1c2026'); // 熄灭的招牌
      // 钉死木板的门
      px(ctx, 6, 20, 10, 15, '#14171c');
      pxLine(ctx, 5, 23, 16, 25, '#785130', 2);
      pxLine(ctx, 5, 30, 16, 28, '#634125', 2);
      // 破碎黑窗
      px(ctx, 19, 20, 14, 10, '#12151a');
      px(ctx, 20, 21, 3, 3, '#2d3540');
      px(ctx, 29, 26, 3, 3, '#2d3540');
      // 攀爬绿藤
      pxLine(ctx, 31, 9, 34, 21, '#2f663d', 2);
      px(ctx, 29, 13, 3, 2, '#448c55');
      px(ctx, 33, 18, 3, 2, '#3b7a4b');
    }, (ctx) => {
      px(ctx, 3, 37, 34, 2, 'rgba(0,0,0,0.34)');
    });

    // === 32×32 可进入废墟室内搜刮家具货架 ===
    // 1) 便利店冷柜货架
    this.props.shelf_mart = makeOutlinedSprite(32, 32, '#0b1018', (ctx) => {
      px(ctx, 4, 4, 24, 24, '#334155');
      px(ctx, 6, 6, 20, 20, '#0f172a');
      px(ctx, 5, 4, 22, 3, '#22c55e'); // 霓虹绿顶灯条
      px(ctx, 7, 5, 18, 1, '#86efac');
      // 三层满载罐头饮料货架
      for (const sy of [11, 17, 23]) px(ctx, 6, sy, 20, 2, '#94a3b8');
      for (const [cx, col] of [[7, '#ef4444'], [11, '#38bdf8'], [15, '#facc15'], [19, '#22c55e'], [23, '#f97316']]) {
        px(ctx, cx, 8, 3, 3, col);
        px(ctx, cx, 14, 3, 3, col === '#ef4444' ? '#38f9d7' : col);
        px(ctx, cx, 20, 3, 3, col === '#22c55e' ? '#fb7185' : col);
      }
    }, (ctx) => { px(ctx, 4, 28, 24, 2, 'rgba(0,0,0,0.35)'); });

    // 2) 药房处方药柜
    this.props.shelf_pharm = makeOutlinedSprite(32, 32, '#0c111a', (ctx) => {
      px(ctx, 4, 4, 24, 24, '#cbd5e1');
      px(ctx, 6, 6, 20, 20, '#f8fafc');
      // 顶部红十字药标
      px(ctx, 13, 3, 6, 5, '#ffffff');
      px(ctx, 15, 4, 2, 3, '#ef4444');
      px(ctx, 14, 5, 4, 1, '#ef4444');
      // 药柜隔层与药盒药瓶
      px(ctx, 6, 13, 20, 2, '#94a3b8');
      px(ctx, 6, 20, 20, 2, '#94a3b8');
      for (const [cx, col] of [[8, '#ef4444'], [12, '#38bdf8'], [16, '#22c55e'], [20, '#a855f7']]) {
        px(ctx, cx, 9, 3, 4, col); px(ctx, cx, 9, 3, 1, '#ffffff');
        px(ctx, cx, 16, 3, 4, col);
      }
      px(ctx, 7, 23, 8, 3, '#64748b'); px(ctx, 17, 23, 8, 3, '#64748b');
    }, (ctx) => { px(ctx, 4, 28, 24, 2, 'rgba(0,0,0,0.35)'); });

    // 3) 五金工具零件架
    this.props.shelf_hardware = makeOutlinedSprite(32, 32, '#140e09', (ctx) => {
      px(ctx, 4, 4, 24, 24, '#78350f');
      px(ctx, 6, 6, 20, 20, '#1e293b');
      px(ctx, 4, 4, 24, 2, '#f59e0b');
      for (const sy of [12, 19, 25]) px(ctx, 5, sy, 22, 2, '#b45309');
      // 零件箱、赤铜线圈、弹药箱与扳手
      px(ctx, 7, 8, 6, 4, '#f59e0b'); px(ctx, 15, 7, 4, 5, '#cbd5e1'); px(ctx, 21, 8, 4, 4, '#ea580c');
      px(ctx, 7, 14, 7, 5, '#dc2626'); px(ctx, 16, 14, 8, 5, '#475569'); px(ctx, 18, 15, 4, 2, '#facc15');
      px(ctx, 7, 21, 8, 4, '#64748b'); px(ctx, 17, 21, 7, 4, '#d97706');
    }, (ctx) => { px(ctx, 4, 28, 24, 2, 'rgba(0,0,0,0.35)'); });

    // 4) 研究所晶圆服务器机柜
    this.props.shelf_lab = makeOutlinedSprite(32, 32, '#070b14', (ctx) => {
      px(ctx, 5, 3, 22, 26, '#1e293b');
      px(ctx, 7, 5, 18, 22, '#090e1a');
      px(ctx, 6, 3, 20, 2, '#38f9d7');
      // 4 层发光服务器刀片与全息晶圆屏
      for (let i = 0; i < 4; i++) {
        const sy = 7 + i * 5;
        px(ctx, 8, sy, 16, 4, '#1e293b');
        px(ctx, 9, sy + 1, 2, 2, i % 2 === 0 ? '#38f9d7' : '#22c55e');
        px(ctx, 13, sy + 1, 2, 2, i === 2 ? '#c084fc' : '#38bdf8');
        px(ctx, 17, sy + 1, 6, 1, '#38bdf8');
        px(ctx, 17, sy + 2, 4, 1, '#0ea5e9');
      }
    }, (ctx) => { px(ctx, 5, 29, 22, 2, 'rgba(0,0,0,0.38)'); });

    // 5) 已搜空的凌乱空货架
    this.props.shelf_empty = makeOutlinedSprite(32, 32, '#0c0f14', (ctx) => {
      px(ctx, 4, 5, 24, 23, '#334155');
      px(ctx, 6, 7, 20, 19, '#171b22');
      px(ctx, 6, 13, 20, 2, '#475569');
      pxLine(ctx, 6, 21, 25, 19, '#475569', 2); // 歪斜层板
      px(ctx, 9, 23, 4, 2, '#475569');
    }, (ctx) => { px(ctx, 4, 28, 24, 2, 'rgba(0,0,0,0.32)'); });

    // === 雨后草地野生小灵菇 (32×32 HD — 润泽青苔 + 琥珀翠玉三连菌簇 + 晨露闪光) ===
    const wildShroom = makeOutlinedSprite(32, 32, '#0d1914', (ctx) => {
      // 湿润青苔草墩底座
      pxEllipse(ctx, 16, 26, 9.5, 3.5, '#166534');
      pxEllipse(ctx, 16, 25, 7.5, 2.5, '#22c55e');
      // 左侧小型翠青灵菇
      px(ctx, 8, 20, 3, 6, '#e2e8f0');
      pxEllipse(ctx, 9, 19, 4.5, 2.8, '#0d9488');
      pxEllipse(ctx, 9, 18, 3, 1.8, '#38f9d7');
      px(ctx, 8, 17, 2, 1, '#ffffff');
      // 中央主灵菇（琥珀金红圆伞 + 玉白斑点）
      px(ctx, 14, 15, 4, 11, '#f8fafc');
      px(ctx, 16, 16, 2, 10, '#cbd5e1');
      pxEllipse(ctx, 16, 14, 6.5, 4.2, '#b45309');
      pxEllipse(ctx, 16, 13, 5.5, 3.2, '#f59e0b');
      pxEllipse(ctx, 15, 11, 3.5, 2, '#fde047');
      px(ctx, 12, 12, 2, 2, '#fef9c3');
      px(ctx, 18, 13, 2, 1, '#fef9c3');
      // 右侧迷你莹白小菇
      px(ctx, 21, 21, 3, 5, '#e2e8f0');
      pxEllipse(ctx, 22, 20, 3.8, 2.5, '#d97706');
      px(ctx, 21, 19, 2, 1, '#fef08a');
      // 雨后晶莹露珠光点
      px(ctx, 11, 8, 1, 1, '#bae6fd');
      px(ctx, 23, 15, 1, 1, '#a5f3fc');
    }, (ctx) => { pxEllipse(ctx, 16, 28, 9, 2, 'rgba(0,0,0,0.30)'); });
    this.props.wild_shroom = wildShroom;
    this.props.rain_shroom = wildShroom;
    this.props.mushroom = wildShroom;
    this.props.spirit_shroom = wildShroom;
  }

  // =========================================================================
  // 3. HD 32×32 四阶段精细农作物 (每种作物独特植物生长动画质感！)
  // =========================================================================
  _buildCrops() {
    // 1) 灵稻 (32×32 × 5 阶段：0 刚播金种 → 1 鲜绿嫩芽 → 2 抽茎绿叶 → 3 含苞抽穗 → 4 沉甸甸金黄饱满熟穗！)
    for (let s = 0; s < 5; s++) {
      this.crops[`rice_${s}`] = makeOutlinedSprite(32, 32, '#142410', (ctx) => {
        if (s === 0) {
          // 刚播金种：4 粒饱满圆润金黄谷种静卧土窝
          for (const [x, y] of [[8, 22], [16, 19], [23, 23], [12, 13]]) {
            pxEllipse(ctx, x, y + 1, 2.5, 1.6, '#7c5328');
            pxEllipse(ctx, x, y, 2.2, 1.6, '#e5b84b');
            px(ctx, x - 1, y - 1, 2, 1, '#fef08a');
          }
        } else if (s === 1) {
          // 鲜绿嫩芽：3 丛活泼双瓣翡翠芽苗破土而出
          for (const [x, y] of [[8, 25], [16, 22], [24, 26]]) {
            px(ctx, x, y - 4, 2, 5, '#2f8c36');
            pxEllipse(ctx, x - 2, y - 5, 2.5, 1.5, '#4ade80');
            pxEllipse(ctx, x + 3, y - 5, 2.5, 1.5, '#65d96e');
            px(ctx, x - 2, y - 6, 2, 1, '#bef264');
          }
        } else if (s === 2) {
          // 抽茎绿叶：茂盛舒展的翠绿稻苗束
          for (const [x, y] of [[7, 27], [16, 26], [24, 27]]) {
            px(ctx, x - 1, y - 13, 3, 13, '#2d7d34');
            px(ctx, x, y - 13, 1, 12, '#65c454');
            pxLine(ctx, x, y - 6, x - 5, y - 13, '#46a844', 2);
            pxLine(ctx, x + 1, y - 8, x + 5, y - 14, '#73d462', 2);
            px(ctx, x - 4, y - 13, 2, 1, '#a3e635');
          }
        } else if (s === 3) {
          // 含苞抽穗：高大翠株初抽淡青黄稻穗，清晰显示即将成熟！
          for (const x of [7, 16, 24]) {
            px(ctx, x - 1, 12, 3, 16, '#2f7f35');
            px(ctx, x, 12, 1, 15, '#59b84e');
            pxLine(ctx, x, 20, x - 5, 14, '#45a343', 2);
            pxLine(ctx, x + 1, 18, x + 5, 12, '#65c454', 2);
            // 青黄初穗
            pxEllipse(ctx, x + 1, 10, 3.0, 4.2, '#a3b833');
            pxEllipse(ctx, x + 1, 9, 2.2, 3.0, '#d9e368');
            px(ctx, x, 7, 2, 2, '#fef08a');
          }
        } else {
          // 沉甸甸金黄饱满熟穗：弯腰低垂的丰硕金穗 + 阳光高光谷粒！
          for (const x of [6, 15, 24]) {
            px(ctx, x, 14, 3, 14, '#3d8234');
            px(ctx, x + 1, 14, 1, 13, '#65b850');
            pxLine(ctx, x, 21, x - 4, 15, '#4da342', 2);
            pxLine(ctx, x + 2, 22, x + 5, 17, '#3f8a36', 2);
            // 饱满圆润金穗（双节下垂，沉甸甸丰收感！）
            pxEllipse(ctx, x + 1, 9, 4.2, 5.0, '#b87609');
            pxEllipse(ctx, x + 1, 8, 3.6, 4.2, '#f5b818');
            pxEllipse(ctx, x + 4, 12, 2.6, 3.2, '#d9930d');
            pxEllipse(ctx, x + 4, 11, 2.0, 2.4, '#facc15');
            px(ctx, x - 1, 5, 3, 3, '#fef08a');
            px(ctx, x, 5, 1, 1, '#ffffff');
          }
        }
      });
    }

    // 2) 九叶灵芝 (32×32 × 5 阶段：0 赤红菌种 → 1 萌发菌芽 → 2 单伞小芝 → 3 双层初成型 → 4 发光金边九叶灵芝皇！)
    for (let s = 0; s < 5; s++) {
      this.crops[`lingzhi_${s}`] = makeOutlinedSprite(32, 32, '#240a0e', (ctx) => {
        if (s === 0) {
          for (const [x, y] of [[9, 23], [16, 20], [23, 24]]) {
            pxEllipse(ctx, x, y, 2.8, 2.0, '#9f1239');
            pxEllipse(ctx, x, y - 0.5, 2.0, 1.4, '#fb7185');
            px(ctx, x - 1, y - 1, 1, 1, '#ffe4e6');
          }
        } else if (s === 1) {
          for (const [x, y] of [[10, 24], [21, 22]]) {
            px(ctx, x - 1, y - 3, 3, 6, '#7f1d1d');
            pxEllipse(ctx, x, y - 5, 4.2, 2.4, '#dc2626');
            px(ctx, x - 2, y - 6, 4, 1, '#fde047');
          }
        } else if (s === 2) {
          px(ctx, 14, 17, 4, 10, '#7f1d1d');
          px(ctx, 15, 17, 1, 9, '#b91c1c');
          pxEllipse(ctx, 16, 15, 8.5, 3.8, '#991b1b');
          pxEllipse(ctx, 16, 14, 7.2, 2.8, '#ef4444');
          px(ctx, 10, 13, 12, 1, '#fbbf24');
        } else if (s === 3) {
          px(ctx, 14, 16, 4, 12, '#7f1d1d');
          pxEllipse(ctx, 16, 17, 10.5, 4.2, '#991b1b');
          pxEllipse(ctx, 16, 16, 9.5, 3.2, '#dc2626');
          px(ctx, 8, 15, 16, 1, '#f59e0b');
          pxEllipse(ctx, 16, 11, 7.5, 3.2, '#dc2626');
          pxEllipse(ctx, 16, 10, 6.2, 2.2, '#f97316');
          px(ctx, 11, 9, 10, 1, '#fef08a');
        } else {
          // 饱满发光金边三层祥云灵芝皇！
          px(ctx, 13, 18, 6, 10, '#7f1d1d');
          px(ctx, 14, 18, 2, 9, '#b91c1c');
          pxEllipse(ctx, 16, 19, 12.5, 4.8, '#991b1b');
          pxEllipse(ctx, 16, 18, 11.2, 3.8, '#dc2626');
          px(ctx, 6, 17, 20, 2, '#f59e0b');
          pxEllipse(ctx, 16, 12, 10.0, 4.2, '#b91c1c');
          pxEllipse(ctx, 16, 11, 8.8, 3.2, '#ef4444');
          px(ctx, 8, 10, 16, 2, '#facc15');
          pxEllipse(ctx, 16, 6, 6.5, 3.2, '#f59e0b');
          pxEllipse(ctx, 16, 5, 5.0, 2.2, '#fef08a');
          px(ctx, 13, 4, 6, 1, '#ffffff');
          // 灵气溢光金点
          px(ctx, 5, 12, 2, 2, '#fef08a');
          px(ctx, 25, 11, 2, 2, '#fef08a');
        }
      });
    }

    // 3) 光伏灵麦 (32×32 × 5 阶段：0 青晶麦种 → 1 碧芽 → 2 抽茎 → 3 含芒青穗 → 4 晶莹发光金青麦穗！)
    for (let s = 0; s < 5; s++) {
      this.crops[`cyberwheat_${s}`] = makeOutlinedSprite(32, 32, '#071d22', (ctx) => {
        if (s === 0) {
          for (const [x, y] of [[9, 23], [16, 20], [23, 23]]) {
            pxEllipse(ctx, x, y, 2.4, 1.8, '#0d9488');
            px(ctx, x - 1, y - 1, 2, 1, '#5eead4');
          }
        } else if (s === 1) {
          for (const [x, y] of [[9, 25], [16, 23], [23, 25]]) {
            px(ctx, x, y - 6, 2, 7, '#0f766e');
            px(ctx, x - 2, y - 7, 3, 2, '#2dd4bf');
            px(ctx, x + 1, y - 7, 3, 2, '#5eead4');
          }
        } else if (s === 2) {
          for (const x of [8, 16, 23]) {
            px(ctx, x, 13, 3, 14, '#0f766e');
            px(ctx, x + 1, 13, 1, 13, '#2dd4bf');
            px(ctx, x - 1, 18, 5, 2, '#38f9d7');
          }
        } else if (s === 3) {
          for (const x of [7, 15, 23]) {
            px(ctx, x, 11, 3, 16, '#0d9488');
            pxEllipse(ctx, x + 1, 10, 3.0, 4.2, '#14b8a6');
            px(ctx, x, 8, 2, 4, '#5eead4');
            px(ctx, x - 1, 18, 5, 2, '#38bdf8');
          }
        } else {
          for (const x of [6, 15, 24]) {
            px(ctx, x, 14, 3, 14, '#0f766e');
            pxEllipse(ctx, x + 1, 9, 4.0, 5.2, '#0d9488');
            pxEllipse(ctx, x + 1, 8, 3.2, 4.4, '#38f9d7');
            px(ctx, x, 5, 2, 5, '#e0f2fe');
            px(ctx, x, 4, 2, 2, '#ffffff');
            px(ctx, x - 1, 18, 5, 2, '#facc15');
          }
        }
      });
    }

    // 4) 寒冰莲 (32×32 × 5 阶段：0 冰籽 → 1 嫩荷叶 → 2 阔莲盘 → 3 含苞冰蕾 → 4 盛放冰晶金蕊玉莲！)
    for (let s = 0; s < 5; s++) {
      this.crops[`icelotus_${s}`] = makeOutlinedSprite(32, 32, '#09182b', (ctx) => {
        if (s === 0) {
          pxEllipse(ctx, 12, 23, 2.5, 2, '#0284c7');
          pxEllipse(ctx, 20, 21, 2.5, 2, '#38bdf8');
          px(ctx, 11, 22, 1, 1, '#e0f2fe');
          px(ctx, 19, 20, 1, 1, '#ffffff');
        } else if (s === 1) {
          pxEllipse(ctx, 16, 22, 7, 3.5, '#0369a1');
          pxEllipse(ctx, 16, 21, 5.5, 2.5, '#38bdf8');
          px(ctx, 14, 20, 4, 1, '#bae6fd');
        } else if (s === 2) {
          pxEllipse(ctx, 16, 21, 11, 5, '#0369a1');
          pxEllipse(ctx, 16, 20, 9, 4, '#0ea5e9');
          pxEllipse(ctx, 16, 17, 4, 3.5, '#7dd3fc');
        } else if (s === 3) {
          pxEllipse(ctx, 16, 22, 12, 5, '#0369a1');
          pxEllipse(ctx, 16, 21, 10, 4, '#0ea5e9');
          pxEllipse(ctx, 16, 14, 5.5, 7, '#60a5fa');
          pxEllipse(ctx, 16, 13, 3.8, 5, '#e0f2fe');
        } else {
          pxEllipse(ctx, 16, 22, 13, 5.5, '#0369a1');
          pxEllipse(ctx, 16, 21, 11, 4, '#0ea5e9');
          pxEllipse(ctx, 10, 15, 5.2, 4.2, '#60a5fa');
          pxEllipse(ctx, 22, 15, 5.2, 4.2, '#60a5fa');
          pxEllipse(ctx, 16, 14, 8.5, 6.2, '#bae6fd');
          pxEllipse(ctx, 16, 12, 6.2, 5, '#f0f9ff');
          px(ctx, 14, 6, 4, 3, '#ffffff');
          pxEllipse(ctx, 16, 13, 2.8, 2.2, '#facc15');
          px(ctx, 15, 12, 2, 1, '#fef9c3');
        }
      });
    }

    // 5) 赤血灵参 (32×32 × 5 阶段)
    for (let s = 0; s < 5; s++) {
      this.crops[`bloodginseng_${s}`] = makeOutlinedSprite(32, 32, '#240712', (ctx) => {
        if (s === 0) {
          pxEllipse(ctx, 12, 23, 2.6, 2.2, '#9d174d');
          pxEllipse(ctx, 20, 21, 2.6, 2.2, '#e11d48');
          px(ctx, 11, 22, 1, 1, '#fda4af');
        } else if (s === 1) {
          px(ctx, 15, 20, 2, 7, '#15803d');
          pxEllipse(ctx, 12, 19, 3.5, 2, '#22c55e');
          pxEllipse(ctx, 20, 19, 3.5, 2, '#4ade80');
        } else if (s === 2) {
          px(ctx, 14, 18, 4, 9, '#881337');
          pxEllipse(ctx, 11, 16, 5.5, 3, '#15803d');
          pxEllipse(ctx, 21, 16, 5.5, 3, '#15803d');
          pxEllipse(ctx, 16, 14, 4.5, 3, '#4ade80');
        } else if (s === 3) {
          px(ctx, 13, 19, 6, 8, '#9f1239');
          pxEllipse(ctx, 16, 16, 11, 5, '#166534');
          pxEllipse(ctx, 16, 15, 9, 3, '#22c55e');
          pxEllipse(ctx, 16, 10, 5, 4, '#e11d48');
        } else {
          pxEllipse(ctx, 16, 23, 5.5, 4.8, '#9f1239');
          pxEllipse(ctx, 15, 22, 3.8, 3.2, '#fb7185');
          pxEllipse(ctx, 9, 16, 6, 3.5, '#15803d');
          pxEllipse(ctx, 23, 16, 6, 3.5, '#15803d');
          pxEllipse(ctx, 16, 15, 10, 3.5, '#22c55e');
          px(ctx, 10, 14, 12, 1, '#86efac');
          pxEllipse(ctx, 16, 9, 6.8, 5.2, '#be123c');
          pxEllipse(ctx, 16, 8, 5.2, 4.2, '#ff4d6d');
          px(ctx, 14, 6, 4, 2, '#ffe4e6');
          px(ctx, 15, 5, 2, 1, '#ffffff');
        }
      });
    }

    // 6) 仙桃果 (peach_fruit_0..4 — 5 阶段：桃核 → 嫩苗 → 抽枝 → 灼灼桃花 → 硕果满枝三仙桃！)
    for (let s = 0; s < 5; s++) {
      this.crops[`peach_fruit_${s}`] = makeOutlinedSprite(32, 32, '#1a0e14', (ctx) => {
        if (s === 0) {
          pxEllipse(ctx, 16, 24, 3.8, 2.5, '#92400e');
          pxEllipse(ctx, 16, 23, 2.5, 1.5, '#d97706');
        } else if (s === 1) {
          px(ctx, 15, 19, 2, 8, '#78350f');
          pxEllipse(ctx, 12, 19, 3.5, 2, '#22c55e');
          pxEllipse(ctx, 20, 18, 3.5, 2, '#4ade80');
        } else if (s === 2) {
          px(ctx, 15, 16, 3, 12, '#78350f');
          px(ctx, 15, 16, 1, 11, '#a16207');
          pxEllipse(ctx, 12, 15, 5.5, 3.5, '#16a34a');
          pxEllipse(ctx, 20, 16, 5.5, 3.5, '#22c55e');
          px(ctx, 15, 12, 3, 3, '#f472b6');
        } else if (s === 3) {
          px(ctx, 14, 15, 4, 13, '#78350f');
          px(ctx, 15, 15, 1, 12, '#b45309');
          pxEllipse(ctx, 16, 13, 10, 6.5, '#15803d');
          pxEllipse(ctx, 15, 11, 8, 5, '#22c55e');
          for (const [bx, by] of [[10, 10], [17, 7], [22, 12], [13, 15]]) {
            px(ctx, bx, by, 3, 3, '#f472b6');
            px(ctx, bx + 1, by + 1, 1, 1, '#fef08a');
          }
        } else {
          px(ctx, 14, 16, 4, 12, '#78350f');
          px(ctx, 15, 16, 1, 11, '#b45309');
          pxEllipse(ctx, 16, 13, 11.5, 7, '#166534');
          pxEllipse(ctx, 16, 11, 10, 5.5, '#22c55e');
          px(ctx, 9, 8, 12, 2, '#86efac');
          for (const [fx, fy] of [[10, 12], [22, 12], [16, 7]]) {
            pxEllipse(ctx, fx, fy, 4.2, 4.2, '#f43f5e');
            pxEllipse(ctx, fx, fy + 1, 3.3, 3.1, '#fb7185');
            pxEllipse(ctx, fx - 1, fy - 1, 2.3, 2.1, '#fde047');
            px(ctx, fx - 2, fy - 2, 1, 1, '#ffffff');
          }
          px(ctx, 6, 6, 2, 2, '#fef08a');
          px(ctx, 25, 5, 2, 2, '#fbcfe8');
        }
      });
    }

    // 7) 星辰灵花 (star_flower_0..4 — 5 阶段碧蓝星芒天界灵卉)
    for (let s = 0; s < 5; s++) {
      this.crops[`star_flower_${s}`] = makeOutlinedSprite(32, 32, '#081026', (ctx) => {
        if (s === 0) {
          pxEllipse(ctx, 12, 23, 2.2, 2, '#38bdf8');
          pxEllipse(ctx, 20, 22, 2.2, 2, '#818cf8');
          px(ctx, 12, 22, 1, 1, '#ffffff');
        } else if (s === 1) {
          px(ctx, 11, 20, 2, 7, '#0284c7');
          px(ctx, 19, 19, 2, 8, '#0284c7');
          px(ctx, 10, 19, 4, 2, '#38f9d7');
          px(ctx, 18, 18, 4, 2, '#93c5fd');
        } else if (s === 2) {
          px(ctx, 11, 15, 2, 12, '#0284c7');
          px(ctx, 19, 14, 2, 13, '#0284c7');
          px(ctx, 9, 18, 3, 2, '#38f9d7');
          px(ctx, 20, 17, 3, 2, '#38f9d7');
          px(ctx, 11, 13, 3, 3, '#93c5fd');
          px(ctx, 18, 12, 3, 3, '#c4b5fd');
        } else if (s === 3) {
          for (const [sx, sy] of [[10, 13], [16, 10], [22, 14]]) {
            px(ctx, sx, sy + 2, 2, 13, '#0369a1');
            pxEllipse(ctx, sx + 1, sy, 3.5, 4, '#3b82f6');
            px(ctx, sx, sy - 2, 2, 2, '#fde047');
          }
        } else {
          px(ctx, 15, 14, 2, 14, '#0369a1');
          px(ctx, 9, 17, 2, 11, '#0284c7');
          px(ctx, 21, 17, 2, 11, '#0284c7');
          pxEllipse(ctx, 16, 23, 8, 3, '#0d9488');
          px(ctx, 14, 4, 4, 14, '#38bdf8');
          px(ctx, 9, 9, 14, 4, '#38bdf8');
          px(ctx, 11, 6, 10, 10, '#6366f1');
          px(ctx, 13, 8, 6, 6, '#93c5fd');
          px(ctx, 14, 9, 4, 4, '#facc15');
          px(ctx, 15, 10, 2, 2, '#ffffff');
          for (const [fx, fy] of [[8, 15], [23, 15]]) {
            px(ctx, fx - 2, fy, 5, 2, '#38f9d7');
            px(ctx, fx, fy - 2, 2, 5, '#38f9d7');
            px(ctx, fx, fy, 2, 2, '#fef08a');
          }
          px(ctx, 6, 6, 2, 2, '#fef08a');
          px(ctx, 25, 7, 2, 2, '#e0f2fe');
        }
      });
    }

    // 8) 量子灵菌 (quantum_shroom_0..4 — 5 阶段灵菇群落)
    for (let s = 0; s < 5; s++) {
      this.crops[`quantum_shroom_${s}`] = makeOutlinedSprite(32, 32, '#120722', (ctx) => {
        if (s === 0) {
          pxEllipse(ctx, 12, 24, 2.5, 1.8, '#a855f7');
          pxEllipse(ctx, 20, 23, 2.5, 1.8, '#38f9d7');
        } else if (s === 1) {
          px(ctx, 10, 21, 3, 6, '#c4b5fd');
          px(ctx, 9, 20, 5, 2, '#a855f7');
          px(ctx, 19, 22, 3, 5, '#a5f3fc');
          px(ctx, 18, 21, 5, 2, '#38f9d7');
        } else if (s === 2) {
          px(ctx, 10, 17, 4, 10, '#ddd6fe');
          pxEllipse(ctx, 12, 16, 5, 3, '#9333ea');
          px(ctx, 19, 19, 3, 8, '#cffafe');
          pxEllipse(ctx, 20, 18, 4, 2.5, '#06b6d4');
        } else if (s === 3) {
          px(ctx, 14, 14, 4, 14, '#e0e7ff');
          pxEllipse(ctx, 16, 13, 8, 4.5, '#7c3aed');
          pxEllipse(ctx, 16, 12, 6, 3, '#c084fc');
          px(ctx, 8, 19, 3, 8, '#cffafe');
          pxEllipse(ctx, 9, 18, 4.5, 2.5, '#0891b2');
          px(ctx, 21, 20, 3, 7, '#ddd6fe');
          pxEllipse(ctx, 22, 19, 4, 2.5, '#a855f7');
        } else {
          px(ctx, 13, 14, 6, 14, '#e0e7ff');
          px(ctx, 14, 14, 2, 13, '#ffffff');
          px(ctx, 13, 15, 6, 2, '#38f9d7');
          pxEllipse(ctx, 16, 11, 10.5, 5.5, '#6d28d9');
          pxEllipse(ctx, 16, 9, 8.5, 4, '#a855f7');
          px(ctx, 10, 8, 4, 2, '#38f9d7');
          px(ctx, 18, 7, 4, 2, '#f0abfc');
          px(ctx, 14, 6, 3, 1, '#ffffff');
          px(ctx, 6, 20, 3, 8, '#cffafe');
          pxEllipse(ctx, 7, 19, 4.5, 2.5, '#06b6d4');
          px(ctx, 6, 18, 2, 1, '#a5f3fc');
          px(ctx, 23, 19, 3, 9, '#ede9fe');
          pxEllipse(ctx, 24, 18, 4.5, 2.5, '#c084fc');
          px(ctx, 23, 17, 2, 1, '#ffffff');
          px(ctx, 5, 9, 2, 2, '#38f9d7');
          px(ctx, 26, 8, 2, 2, '#e879f9');
          px(ctx, 15, 2, 2, 2, '#a5f3fc');
        }
      });
    }
  }

  // 动态兼容扩展作物 ID 的 32×32 五阶段回退精灵生成器
  getCropSprite(id, stage, accentColor = '#38f9d7') {
    const key = `${id}_${stage}`;
    if (this.crops[key]) return this.crops[key];
    for (let s = 0; s < 5; s++) {
      this.crops[`${id}_${s}`] = makeOutlinedSprite(32, 32, '#0e1a14', (ctx) => {
        if (s === 0) {
          pxEllipse(ctx, 11, 23, 2.5, 1.8, '#d4b483');
          pxEllipse(ctx, 20, 22, 2.5, 1.8, accentColor);
        } else if (s === 1) {
          px(ctx, 11, 19, 2, 8, '#3b9c56');
          px(ctx, 19, 19, 2, 8, '#4ade80');
          px(ctx, 9, 18, 5, 2, '#86efac');
          px(ctx, 18, 18, 5, 2, '#86efac');
        } else if (s === 2) {
          for (const x of [8, 15, 22]) {
            px(ctx, x, 14, 3, 13, '#2f8548');
            px(ctx, x - 1, 13, 5, 3, '#4ade80');
          }
        } else if (s === 3) {
          for (const x of [7, 15, 23]) {
            px(ctx, x, 12, 4, 15, '#2f8548');
            px(ctx, x - 1, 10, 6, 4, accentColor);
          }
        } else {
          for (const x of [6, 15, 24]) {
            px(ctx, x, 12, 4, 15, '#2f8548');
            pxEllipse(ctx, x + 2, 8, 4.5, 4.5, accentColor);
            px(ctx, x + 1, 6, 2, 2, '#ffffff');
          }
        }
      });
    }
    return this.crops[key];
  }

  // =========================================================================
  // 4. HD 建筑 (32×32 · 高耸32×40飞檐楼阁/风电/雷塔 · 48×48 奇观)
  // =========================================================================
  _buildBuildings() {
    // 1) 聚灵篝火 (32×32 × 4帧)
    for (let f = 0; f < 4; f++) {
      this.buildings[`campfire_${f}`] = makeOutlinedSprite(32, 32, '#1a1009', (ctx) => {
        // 环形河石炉圈
        for (const [sx, sy] of [[6, 23], [11, 25], [17, 25], [22, 23], [24, 19], [5, 19]]) {
          pxEllipse(ctx, sx, sy, 3.5, 2.5, '#475569');
          px(ctx, sx - 2, sy - 1, 3, 2, '#94a3b8');
        }
        // 交叉柴火与红热炭床
        pxLine(ctx, 8, 23, 23, 18, '#78350f', 3);
        pxLine(ctx, 23, 23, 8, 18, '#92400e', 3);
        pxEllipse(ctx, 16, 21, 7, 3, '#dc2626');
        pxEllipse(ctx, 16, 20, 5, 2, '#f97316');
        // 4帧动态跃动烈焰
        const sway = f === 1 ? -2 : f === 3 ? 2 : 0;
        const tall = (f % 2 === 0) ? 2 : 0;
        pxEllipse(ctx, 16, 15, 7, 6 + tall * 0.5, '#ea580c');
        pxEllipse(ctx, 16 + sway * 0.5, 12 - tall * 0.5, 5.5, 6 + tall * 0.5, '#f97316');
        pxEllipse(ctx, 16 + sway, 14, 4, 5, '#facc15');
        pxEllipse(ctx, 16, 16, 2.5, 3, '#fffbeb');
        // 飘升火花
        px(ctx, 15 + sway * 2, 4 - (f % 2), 2, 2, '#fde047');
        px(ctx, 18 - sway, 6 + (f % 2), 1, 1, '#fb923c');
      });
    }
    this.buildings.campfire = this.buildings.campfire_0;

    // 2) 霓虹聚灵灯 (32×40 高耸国风赛博六角宫灯柱 × 2帧)
    for (let f = 0; f < 2; f++) {
      this.buildings[`spirit_lamp_${f}`] = makeOutlinedSprite(32, 40, '#09121a', (ctx) => {
        // 石雕基座与玄铁灯杆
        px(ctx, 9, 34, 14, 4, '#334155');
        px(ctx, 10, 34, 12, 1, '#94a3b8');
        px(ctx, 11, 31, 10, 3, '#475569');
        px(ctx, 14, 17, 4, 15, '#475569');
        px(ctx, 14, 17, 2, 15, '#94a3b8');
        px(ctx, 13, 23, 6, 2, '#e9c46a'); // 金箍
        // 飞檐六角宝顶灯帽（古铜鎏金）
        px(ctx, 6, 6, 20, 3, '#8c642b');
        px(ctx, 8, 4, 16, 3, '#c7a054');
        px(ctx, 12, 2, 8, 2, '#e8d08e');
        px(ctx, 15, 0, 2, 2, '#5cd6c4');
        px(ctx, 4, 5, 3, 2, '#c7a054');
        px(ctx, 25, 5, 3, 2, '#c7a054');
        // 六角发光青玉宫灯体
        px(ctx, 8, 9, 16, 9, '#15615a');
        px(ctx, 10, 9, 12, 8, f === 0 ? '#4fd1be' : '#6ce0ce');
        px(ctx, 12, 10, 8, 5, f === 0 ? '#eefcf9' : '#c6f6ee');
        // 灯笼古铜棱框
        px(ctx, 8, 17, 16, 2, '#c7a054');
        px(ctx, 10, 9, 1, 8, '#131d26');
        px(ctx, 21, 9, 1, 8, '#131d26');
        // 绛红双穗流苏
        px(ctx, 9, 19, 2, 5, '#962e2a');
        px(ctx, 21, 19, 2, 5, '#962e2a');
        px(ctx, 9, 23, 2, 1, '#cfa858');
        px(ctx, 21, 23, 2, 1, '#cfa858');
      }, (ctx) => {
        pxEllipse(ctx, 16, 38, 8, 2, 'rgba(0,0,0,0.34)');
      });
    }
    this.buildings.spirit_lamp = this.buildings.spirit_lamp_0;

    // 3) 青瓦弟子居 (32×40 宋韵青瓦白墙弟子居：青黛飞檐、古铜金边、绛红立柱、宣纸粉墙、暖灯格窗！)
    this.buildings.bed_house = makeOutlinedSprite(32, 40, '#141216', (ctx) => {
      // 青石台基与台阶
      px(ctx, 3, 34, 26, 4, '#59656e');
      px(ctx, 4, 34, 24, 1, '#b5bdbd');
      px(ctx, 12, 35, 8, 3, '#849094');
      // 温润古宣灰白粉墙
      px(ctx, 4, 17, 24, 17, '#dcd2bf');
      px(ctx, 5, 18, 22, 15, '#ece4d3');
      // 宋韵绛红立柱 (左、右)
      px(ctx, 4, 17, 3, 17, '#872b26');
      px(ctx, 4, 17, 1, 17, '#a83c34');
      px(ctx, 25, 17, 3, 17, '#872b26');
      px(ctx, 25, 17, 1, 17, '#a83c34');
      // 正中老杉木双开门 + 古铜门环
      px(ctx, 12, 22, 8, 12, '#694022');
      px(ctx, 13, 23, 6, 11, '#946138');
      px(ctx, 15, 23, 2, 11, '#59361c');
      px(ctx, 14, 28, 1, 2, '#d4af5e');
      px(ctx, 17, 28, 1, 2, '#d4af5e');
      // 雕花暖烛窗格 (左/右)
      for (const wx of [7, 21]) {
        px(ctx, wx, 22, 4, 6, '#633418');
        px(ctx, wx + 1, 23, 2, 4, '#f2c864');
        px(ctx, wx + 1, 25, 2, 1, '#633418');
      }
      // 门檐双暖红小灯笼
      px(ctx, 10, 19, 2, 3, '#b53830'); px(ctx, 10, 20, 1, 1, '#f7d882');
      px(ctx, 20, 19, 2, 3, '#b53830'); px(ctx, 20, 20, 1, 1, '#f7d882');
      // 宋韵青黛琉璃飞檐屋顶（与莲池亭青瓦一脉相承！）
      px(ctx, 2, 13, 28, 4, '#1b3842');
      px(ctx, 4, 9, 24, 5, '#274f5b');
      px(ctx, 7, 6, 18, 4, '#366873');
      px(ctx, 10, 4, 12, 3, '#477e87');
      // 飞檐双翅翘角
      px(ctx, 0, 11, 3, 4, '#2c5864');
      px(ctx, 0, 10, 2, 2, '#c7a054');
      px(ctx, 29, 11, 3, 4, '#2c5864');
      px(ctx, 30, 10, 2, 2, '#c7a054');
      // 清晰青瓦竖楞
      for (let x = 5; x <= 26; x += 3) {
        px(ctx, x, 9, 1, 6, '#152b34');
        px(ctx, x + 1, 9, 1, 5, '#538e96');
      }
      // 古铜鎏金屋檐边与脊兽
      px(ctx, 2, 16, 28, 1, '#c7a054');
      px(ctx, 8, 3, 16, 2, '#c7a054');
      px(ctx, 8, 2, 2, 2, '#e8d08e');
      px(ctx, 22, 2, 2, 2, '#e8d08e');
    }, (ctx) => {
      px(ctx, 3, 38, 26, 2, 'rgba(0,0,0,0.38)');
    });

    // 4) 太极炼丹灶 (32×32 青铜三足八卦丹鼎 × 2帧)
    for (let f = 0; f < 2; f++) {
      this.buildings[`alchemy_stove_${f}`] = makeOutlinedSprite(32, 32, '#1a1008', (ctx) => {
        // 三足鼎腿
        px(ctx, 6, 24, 4, 6, '#78350f');
        px(ctx, 22, 24, 4, 6, '#78350f');
        px(ctx, 14, 25, 4, 5, '#92400e');
        // 圆润青铜丹炉腹
        pxEllipse(ctx, 16, 18, 11, 8, '#92400e');
        pxEllipse(ctx, 16, 17, 10, 7, '#b45309');
        px(ctx, 7, 15, 18, 2, '#e9c46a'); // 鎏金腰带
        // 双龙耳金环
        px(ctx, 2, 12, 4, 6, '#e9c46a'); px(ctx, 3, 14, 2, 2, '#1a1008');
        px(ctx, 26, 12, 4, 6, '#e9c46a'); px(ctx, 27, 14, 2, 2, '#1a1008');
        // 宝盖炉顶与仙气
        pxEllipse(ctx, 16, 9, 8, 3, '#d97706');
        px(ctx, 12, 5, 8, 3, '#e9c46a');
        px(ctx, 15, 3, 2, 2, '#fef08a');
        px(ctx, 14 + f * 3, 1, 2, 2, '#38f9d7');
        // 炉膛太极阴阳丹火
        pxEllipse(ctx, 16, 19, 5.5, 4, '#0f172a');
        px(ctx, 12, 17, 4, 4, f === 0 ? '#38f9d7' : '#22d3ee');
        px(ctx, 16, 17, 4, 4, f === 0 ? '#f43f5e' : '#fb923c');
        px(ctx, 13 + f * 4, 18, 2, 2, '#ffffff');
      });
    }
    this.buildings.alchemy_stove = this.buildings.alchemy_stove_0;

    // 5) 天工悟道书院 (32×40 重檐赛博楼阁 + 全息灵屏 × 2帧)
    for (let f = 0; f < 2; f++) {
      this.buildings[`academy_${f}`] = makeOutlinedSprite(32, 40, '#0a1120', (ctx) => {
        px(ctx, 3, 35, 26, 3, '#475569');
        px(ctx, 4, 17, 24, 18, '#1e293b');
        px(ctx, 6, 18, 20, 16, '#273549');
        // 朱红檐柱
        px(ctx, 4, 17, 2, 18, '#b91c1c');
        px(ctx, 26, 17, 2, 18, '#b91c1c');
        // 下层蓝青飞檐
        px(ctx, 1, 13, 30, 4, '#1e3a5f');
        px(ctx, 3, 10, 26, 4, '#2563eb');
        px(ctx, 1, 16, 30, 1, '#e9c46a');
        // 上层阁楼飞檐与青晶宝顶
        px(ctx, 6, 6, 20, 4, '#1d4ed8');
        px(ctx, 9, 3, 14, 3, '#38bdf8');
        px(ctx, 14, 1, 4, 2, '#e9c46a');
        px(ctx, 6, 9, 20, 1, '#e9c46a');
        // 大型全息天工符幕
        px(ctx, 7, 19, 18, 9, '#070b14');
        px(ctx, 8, 20, 16, 7, '#0c4a6e');
        px(ctx, 9 + f, 21, 12, 2, '#38f9d7');
        px(ctx, 9, 24, 9 + f * 3, 2, '#38bdf8');
        px(ctx, 10, 21, 4, 1, '#ffffff');
        // 金框书院大门
        px(ctx, 12, 29, 8, 6, '#b45309');
        px(ctx, 13, 30, 6, 5, '#fde047');
        px(ctx, 15, 30, 2, 5, '#78350f');
      }, (ctx) => {
        px(ctx, 3, 38, 26, 2, 'rgba(0,0,0,0.38)');
      });
    }
    this.buildings.academy = this.buildings.academy_0;

    // 6) 青玉洒水器 (32×32 × 2帧 — v3.4.0 温暖田园青玉莲台洒水器 + 旋转碧水细珠喷洒！)
    for (let f = 0; f < 2; f++) {
      this.buildings[`sprinkler_${f}`] = makeOutlinedSprite(32, 32, '#0c1c20', (ctx) => {
        // 温润青石圆底座
        pxEllipse(ctx, 16, 19, 10, 8, '#475569');
        pxEllipse(ctx, 16, 18, 9, 7, '#7c8b99');
        // 雕花青玉莲瓣台座
        pxEllipse(ctx, 16, 16, 8.5, 6.8, '#1b6b63');
        pxEllipse(ctx, 16, 15, 7.2, 5.6, '#2ec4b6');
        pxEllipse(ctx, 16, 14, 5.2, 4.0, '#7de8d2');
        // 四向青铜喷水嘴
        for (const [gx, gy] of [[15, 8], [15, 22], [8, 15], [22, 15]]) {
          px(ctx, gx, gy, 2, 2, '#d99b43');
          px(ctx, gx, gy, 1, 1, '#fef08a');
        }
        // 中央灵泉晶珠喷心
        pxEllipse(ctx, 16, 15, 3, 2.5, '#0284c7');
        px(ctx, 15, 13, 2, 3, '#e0f2fe');
        px(ctx, 15, 13, 1, 1, '#ffffff');
        // 双帧交替细腻水柱与水珠
        if (f === 0) {
          px(ctx, 15, 2, 2, 5, '#7dd3fc'); px(ctx, 15, 25, 2, 5, '#7dd3fc');
          px(ctx, 2, 15, 5, 2, '#7dd3fc'); px(ctx, 25, 15, 5, 2, '#7dd3fc');
          px(ctx, 15, 1, 1, 2, '#ffffff'); px(ctx, 29, 15, 2, 1, '#ffffff');
        } else {
          pxLine(ctx, 4, 4, 9, 9, '#bae6fd', 2);
          pxLine(ctx, 27, 4, 22, 9, '#bae6fd', 2);
          pxLine(ctx, 4, 27, 9, 22, '#bae6fd', 2);
          pxLine(ctx, 27, 27, 22, 22, '#bae6fd', 2);
          px(ctx, 3, 3, 2, 2, '#ffffff'); px(ctx, 27, 27, 2, 2, '#ffffff');
        }
      });
    }
    this.buildings.sprinkler = this.buildings.sprinkler_0;

    // 6b) 宗门出货箱 (32×32 — v3.4.0 蜂蜜原木玄铁箍翻盖大出货箱 + 金币徽印，每日午夜自动结算！)
    this.buildings.shipping_bin = makeOutlinedSprite(32, 32, '#211308', (ctx) => {
      // 四角稳固原木底脚
      px(ctx, 5, 25, 4, 5, '#6e401d');
      px(ctx, 23, 25, 4, 5, '#6e401d');
      // 蜂蜜原木箱体与横板木纹
      px(ctx, 4, 12, 24, 15, '#995f2e');
      px(ctx, 5, 13, 22, 13, '#c4864b');
      px(ctx, 5, 17, 22, 1, '#8c5527');
      px(ctx, 5, 21, 22, 1, '#8c5527');
      // 倾斜木质翻盖顶（带高光木棱与铰链）
      px(ctx, 3, 6, 26, 7, '#a86b36');
      px(ctx, 4, 7, 24, 5, '#dfa568');
      px(ctx, 4, 7, 24, 2, '#f2c488');
      px(ctx, 3, 12, 26, 2, '#5e3718');
      // 两侧玄铁加固竖箍与铆钉
      for (const sx of [6, 24]) {
        px(ctx, sx, 6, 2, 21, '#334155');
        px(ctx, sx, 7, 1, 19, '#64748b');
        px(ctx, sx, 9, 1, 1, '#cbd5e1');
        px(ctx, sx, 23, 1, 1, '#cbd5e1');
      }
      // 正面金铜锁扣与出货灵币徽章
      px(ctx, 13, 12, 6, 6, '#92400e');
      px(ctx, 14, 13, 4, 4, '#facc15');
      px(ctx, 15, 14, 2, 2, '#fef9c3');
      px(ctx, 15, 18, 2, 2, '#e9c46a');
    });

    // 6c) 灵泉水闸 (32×32 — v3.4.0 青石引水渠 + 蜂蜜木闸框 + 朱头拨杆，含开闸通水/关闸蓄水双态！)
    const makeSluice = (isOpen) => makeOutlinedSprite(32, 32, '#101820', (ctx) => {
      // 青石渠道左右护岸石墙
      px(ctx, 3, 6, 26, 22, '#475569');
      px(ctx, 4, 7, 24, 20, '#7c8b99');
      px(ctx, 4, 7, 24, 2, '#cbd5e1');
      // 中央水流石槽
      px(ctx, 5, 12, 22, 10, '#1e3a4c');
      if (isOpen) {
        px(ctx, 5, 13, 22, 8, '#0284c7');
        px(ctx, 5, 14, 22, 5, '#38bdf8');
        // 流动白色水纹浪丝
        px(ctx, 7, 15, 5, 1, '#e0f2fe');
        px(ctx, 15, 17, 6, 1, '#bae6fd');
        px(ctx, 21, 15, 4, 1, '#ffffff');
      } else {
        // 关闸：右侧浅滞水 + 落下木闸板截流
        px(ctx, 5, 13, 9, 8, '#0369a1');
        px(ctx, 6, 15, 5, 2, '#38bdf8');
        px(ctx, 18, 13, 9, 8, '#334155');
      }
      // 蜂蜜原木双柱闸门架
      px(ctx, 12, 5, 8, 22, '#6e401d');
      px(ctx, 13, 5, 2, 22, '#b87a42');
      px(ctx, 17, 5, 2, 22, '#995f2e');
      if (isOpen) {
        // 闸板升起露通水口
        px(ctx, 13, 5, 6, 7, '#c4864b');
        px(ctx, 13, 5, 6, 2, '#e8b578');
        px(ctx, 13, 11, 6, 1, '#475569');
      } else {
        // 闸板落底封水
        px(ctx, 13, 11, 6, 12, '#a86b36');
        px(ctx, 14, 12, 4, 10, '#c4864b');
        px(ctx, 13, 16, 6, 2, '#475569');
      }
      // 顶部手动操作拨杆（开：向右上扬；关：向左上扬，一眼分辨开关！）
      if (isOpen) {
        pxLine(ctx, 16, 6, 23, 2, '#64748b', 2);
        px(ctx, 22, 1, 3, 3, '#ef4444');
        px(ctx, 23, 1, 1, 1, '#fecaca');
      } else {
        pxLine(ctx, 16, 6, 9, 2, '#64748b', 2);
        px(ctx, 7, 1, 3, 3, '#f59e0b');
        px(ctx, 8, 1, 1, 1, '#fef08a');
      }
    });
    this.buildings.spirit_sluice_open = makeSluice(true);
    this.buildings.spirit_sluice_closed = makeSluice(false);
    this.buildings.spirit_sluice = this.buildings.spirit_sluice_open;

    // 6d) 仙酿木桶 (32×32 × 2帧 — v3.4.0 蜂蜜橡木红铜箍大酒桶 + 出酒木栓 + 醇香发酵仙雾！)
    for (let f = 0; f < 2; f++) {
      this.buildings[`ferment_barrel_${f}`] = makeOutlinedSprite(32, 32, '#21120a', (ctx) => {
        // 圆润鼓腹橡木桶身（蜂蜜木色竖板拼接）
        pxEllipse(ctx, 16, 18, 10.5, 11, '#8c5326');
        pxEllipse(ctx, 15.5, 18, 9.2, 10, '#ba7c42');
        px(ctx, 9, 10, 3, 16, '#dfa466'); // 左侧暖阳受光竖板
        px(ctx, 14, 9, 1, 18, '#7c4820');
        px(ctx, 18, 9, 1, 18, '#7c4820');
        px(ctx, 21, 10, 2, 16, '#70401b');
        // 顶盖椭圆木面
        pxEllipse(ctx, 16, 9, 8.5, 3.2, '#a36835');
        pxEllipse(ctx, 16, 8.5, 7.2, 2.2, '#e6b274');
        px(ctx, 14, 8, 4, 2, '#7c4820'); // 顶木塞
        // 上下两道红铜锻造桶箍 + 金色高光铆钉
        px(ctx, 6, 12, 20, 3, '#9a3412');
        px(ctx, 7, 12, 18, 1, '#f97316');
        px(ctx, 8, 13, 4, 1, '#facc15');
        px(ctx, 6, 22, 20, 3, '#9a3412');
        px(ctx, 7, 22, 18, 1, '#ea580c');
        px(ctx, 8, 23, 4, 1, '#facc15');
        // 正中酒标与铜质出酒龙头
        px(ctx, 13, 15, 6, 5, '#fef3c7');
        px(ctx, 14, 16, 4, 3, '#b91c1c');
        px(ctx, 15, 17, 2, 1, '#fef08a');
        px(ctx, 15, 25, 3, 3, '#d97706');
        px(ctx, 17, 26, 2, 2, '#facc15');
        // 第 2 帧飘出醇香青金酿雾微泡
        if (f === 1) {
          px(ctx, 13, 3, 2, 2, '#a7f3d0');
          px(ctx, 18, 2, 2, 2, '#fef08a');
        }
      });
    }
    this.buildings.ferment_barrel = this.buildings.ferment_barrel_0;

    // 6e) 灵植烘干架 (32×32 — v3.4.0 竹木人字晾晒架 + 整齐铺晒的金纹赤芝与捆扎灵草！)
    this.buildings.drying_rack = makeOutlinedSprite(32, 32, '#1f140a', (ctx) => {
      // 四根原木斜撑脚架
      pxLine(ctx, 6, 28, 8, 10, '#8c5529', 3);
      pxLine(ctx, 25, 28, 23, 10, '#8c5529', 3);
      px(ctx, 6, 12, 2, 16, '#c4864b');
      px(ctx, 24, 12, 2, 16, '#b0723b');
      // 两层竹编晾晒横格（下层 + 上层倾斜展面，让晒干的灵芝一目了然！）
      px(ctx, 4, 20, 24, 5, '#b88346');
      px(ctx, 5, 21, 22, 3, '#deb06d');
      px(ctx, 4, 10, 24, 7, '#a87038');
      px(ctx, 5, 11, 22, 5, '#d9a45b');
      for (let sx = 7; sx <= 25; sx += 3) {
        px(ctx, sx, 11, 1, 5, '#96602d');
        px(ctx, sx, 21, 1, 3, '#96602d');
      }
      // 上层铺晒 3 朵饱满金纹干灵芝！
      for (const lx of [9, 16, 23]) {
        pxEllipse(ctx, lx, 13, 3.2, 2.2, '#991b1b');
        pxEllipse(ctx, lx, 12.5, 2.4, 1.5, '#dc2626');
        px(ctx, lx - 2, 12, 4, 1, '#facc15');
        px(ctx, lx - 1, 11, 2, 1, '#fef08a');
      }
      // 下层垂挂晾晒的青翠干灵草束与红绳结
      for (const hx of [9, 16, 22]) {
        px(ctx, hx - 1, 21, 3, 2, '#dc2626'); // 红麻绳结
        px(ctx, hx - 2, 23, 4, 4, '#2f7f38');
        px(ctx, hx - 1, 23, 2, 4, '#65c454');
        px(ctx, hx, 25, 1, 2, '#fde047');
      }
    });

    // 7) 地脉矿井入口 (32×32 木牌楼矿架 + 幽深石井 + 矿梯 + 矿灯)
    this.buildings.mine_shaft = makeOutlinedSprite(32, 32, '#090c12', (ctx) => {
      px(ctx, 3, 6, 26, 23, '#475569');
      px(ctx, 6, 9, 20, 18, '#06080e');
      // 粗木牌楼井架
      px(ctx, 4, 4, 4, 24, '#78350f');
      px(ctx, 24, 4, 4, 24, '#78350f');
      px(ctx, 2, 2, 28, 5, '#92400e');
      px(ctx, 3, 2, 26, 2, '#b45309');
      px(ctx, 5, 4, 1, 23, '#b45309');
      // 深入矿洞木梯
      px(ctx, 11, 9, 2, 18, '#d4a373');
      px(ctx, 19, 9, 2, 18, '#d4a373');
      for (let y = 11; y <= 25; y += 4) {
        px(ctx, 13, y, 6, 2, '#e9c46a');
      }
      // 悬挂暖光矿灯
      px(ctx, 21, 7, 4, 5, '#f59e0b');
      px(ctx, 22, 8, 2, 3, '#fef08a');
      px(ctx, 22, 8, 1, 1, '#ffffff');
    });

    // 8) 青砖阵法墙 (32×32 城垛 + 发光青玉护阵符)
    this.buildings.brick_wall = makeOutlinedSprite(32, 32, '#0d1424', (ctx) => {
      px(ctx, 2, 5, 28, 25, '#64748b');
      // 顶部城垛
      for (const cx of [2, 12, 22]) {
        px(ctx, cx, 2, 8, 4, '#94a3b8');
        px(ctx, cx, 2, 8, 1, '#cbd5e1');
      }
      px(ctx, 2, 6, 28, 2, '#94a3b8');
      // 交错砖缝
      for (const y of [12, 19, 26]) px(ctx, 2, y, 28, 1, '#334155');
      px(ctx, 15, 6, 1, 6, '#334155');
      px(ctx, 8, 13, 1, 6, '#334155');
      px(ctx, 22, 13, 1, 6, '#334155');
      px(ctx, 15, 20, 1, 6, '#334155');
      // 中心八卦发光青玉阵印
      px(ctx, 12, 14, 8, 8, '#0f172a');
      px(ctx, 13, 15, 6, 6, '#14b8a6');
      px(ctx, 14, 16, 4, 4, '#38f9d7');
      px(ctx, 15, 17, 2, 2, '#ffffff');
    });

    // 9) 八卦铁刺阵 (32×32)
    this.buildings.spike_trap = makeOutlinedSprite(32, 32, '#0d1320', (ctx) => {
      px(ctx, 4, 4, 24, 24, '#1e293b');
      px(ctx, 6, 6, 20, 20, '#334155');
      for (const [sx, sy] of [[7, 7], [20, 7], [7, 20], [20, 20], [13, 13]]) {
        px(ctx, sx, sy + 2, 5, 4, '#64748b');
        px(ctx, sx + 1, sy, 3, 5, '#e2e8f0');
        px(ctx, sx + 2, sy - 1, 1, 3, '#ef4444');
      }
    });

    // 10) 连弩符篆塔 (32×32 诸葛连弩炮台)
    this.buildings.arrow_turret = makeOutlinedSprite(32, 32, '#1a1109', (ctx) => {
      px(ctx, 6, 16, 20, 14, '#64748b');
      px(ctx, 8, 18, 16, 10, '#78350f');
      px(ctx, 6, 16, 20, 2, '#94a3b8');
      // 旋转弩架与金色强弓
      px(ctx, 11, 8, 10, 10, '#b45309');
      px(ctx, 3, 10, 26, 3, '#e9c46a');
      px(ctx, 2, 12, 4, 4, '#b45309');
      px(ctx, 26, 12, 4, 4, '#b45309');
      pxLine(ctx, 5, 14, 16, 18, '#cbd5e1');
      pxLine(ctx, 27, 14, 16, 18, '#cbd5e1');
      // 上膛青玉连弩箭
      px(ctx, 15, 2, 2, 14, '#e2e8f0');
      px(ctx, 14, 2, 4, 4, '#38f9d7');
      px(ctx, 15, 1, 2, 2, '#ffffff');
    });

    // 11) 九霄雷电炮塔 (32×40 4帧特斯拉雷电高塔！)
    for (let f = 0; f < 4; f++) {
      this.buildings[`tesla_turret_${f}`] = makeOutlinedSprite(32, 40, '#09101f', (ctx) => {
        // 重钢基座与鎏金符环
        px(ctx, 5, 27, 22, 10, '#334155');
        px(ctx, 7, 29, 18, 6, '#475569');
        px(ctx, 6, 31, 20, 2, '#e9c46a');
        // 塔柱与三层赤铜感应线圈
        px(ctx, 12, 12, 8, 16, '#64748b');
        px(ctx, 13, 12, 3, 16, '#94a3b8');
        for (const cy of [15, 19, 23]) {
          px(ctx, 7, cy, 18, 2, '#f59e0b');
          px(ctx, 8, cy, 16, 1, '#fde047');
        }
        // 顶冠等离子雷球
        pxEllipse(ctx, 16, 7, 6, 5.5, '#0284c7');
        pxEllipse(ctx, 16, 7, 4.5, 4, f % 2 === 0 ? '#38f9d7' : '#38bdf8');
        pxEllipse(ctx, 15, 6, 2.5, 2, '#ffffff');
        // 4帧环绕电弧
        if (f === 0) { pxLine(ctx, 4, 6, 9, 9, '#38f9d7', 2); pxLine(ctx, 23, 10, 28, 7, '#a5f3fc', 2); }
        else if (f === 1) { pxLine(ctx, 22, 4, 28, 8, '#38f9d7', 2); pxLine(ctx, 4, 13, 9, 11, '#38bdf8', 2); }
        else if (f === 2) { pxLine(ctx, 5, 4, 10, 8, '#ffffff', 2); pxLine(ctx, 22, 13, 27, 11, '#38f9d7', 2); }
        else { pxLine(ctx, 3, 9, 9, 8, '#7dd3fc', 2); pxLine(ctx, 23, 5, 28, 9, '#ffffff', 2); }
      }, (ctx) => {
        pxEllipse(ctx, 16, 38, 11, 2, 'rgba(0,0,0,0.36)');
      });
    }
    this.buildings.tesla_turret = this.buildings.tesla_turret_0;

    // 12) 符能传送带 (32×32 × 4方向 × 4帧丝滑滚轮 + 发光青玉箭纹)
    for (let d = 0; d < 4; d++) {
      for (let f = 0; f < 4; f++) {
        this.buildings[`belt_${d}_${f}`] = makeSprite(32, 32, (ctx) => {
          px(ctx, 0, 0, 32, 32, '#141c28');
          const horiz = (d === 1 || d === 3);
          const off = f * 4;
          if (horiz) {
            px(ctx, 0, 0, 32, 4, '#0f172a');
            px(ctx, 0, 28, 32, 4, '#0f172a');
            px(ctx, 0, 1, 32, 2, '#e9c46a');
            px(ctx, 0, 29, 32, 2, '#ca8a04');
            // 护栏铆钉
            for (let rx = 3; rx < 32; rx += 8) {
              px(ctx, rx, 1, 2, 2, '#78350f');
              px(ctx, rx, 29, 2, 2, '#78350f');
            }
            px(ctx, 0, 4, 32, 24, '#1e293b');
            for (let x = 0; x < 32; x += 6) {
              const rx = d === 1 ? (x + off) % 32 : (31 - ((x + off) % 32));
              px(ctx, rx, 4, 2, 24, '#29374c');
            }
            // 双列发光青玉滚动箭纹
            for (let k = 0; k < 2; k++) {
              const base = (k * 16 + off) % 32;
              const cx = d === 1 ? base : (31 - base);
              const bk = d === 1 ? -1 : 1;
              for (let step = 0; step < 6; step++) {
                const pxX = (cx + bk * step + 32) % 32;
                const col = step < 2 ? '#38f9d7' : step < 4 ? '#14b8a6' : '#0f766e';
                px(ctx, pxX, 15 - step, 2, 2, col);
                px(ctx, pxX, 15 + step, 2, 2, col);
              }
            }
          } else {
            px(ctx, 0, 0, 4, 32, '#0f172a');
            px(ctx, 28, 0, 4, 32, '#0f172a');
            px(ctx, 1, 0, 2, 32, '#e9c46a');
            px(ctx, 29, 0, 2, 32, '#ca8a04');
            for (let ry = 3; ry < 32; ry += 8) {
              px(ctx, 1, ry, 2, 2, '#78350f');
              px(ctx, 29, ry, 2, 2, '#78350f');
            }
            px(ctx, 4, 0, 24, 32, '#1e293b');
            for (let y = 0; y < 32; y += 6) {
              const ry = d === 2 ? (y + off) % 32 : (31 - ((y + off) % 32));
              px(ctx, 4, ry, 24, 2, '#29374c');
            }
            for (let k = 0; k < 2; k++) {
              const base = (k * 16 + off) % 32;
              const cy = d === 2 ? base : (31 - base);
              const bk = d === 2 ? -1 : 1;
              for (let step = 0; step < 6; step++) {
                const pxY = (cy + bk * step + 32) % 32;
                const col = step < 2 ? '#38f9d7' : step < 4 ? '#14b8a6' : '#0f766e';
                px(ctx, 15 - step, pxY, 2, 2, col);
                px(ctx, 15 + step, pxY, 2, 2, col);
              }
            }
          }
        });
      }
    }

    // 13) 自动灵脉钻机 (32×32 × 4帧旋转钻盘)
    for (let f = 0; f < 4; f++) {
      this.buildings[`drill_${f}`] = makeOutlinedSprite(32, 32, '#0d131c', (ctx) => {
        px(ctx, 3, 3, 26, 26, '#334155');
        px(ctx, 5, 5, 22, 22, '#1e293b');
        // 四角工程金防撞块
        for (const [bx, by] of [[2, 2], [24, 2], [2, 24], [24, 24]]) {
          px(ctx, bx, by, 6, 6, '#eab308');
          px(ctx, bx + 1, by + 1, 4, 4, '#ca8a04');
          px(ctx, bx + 1, by + 1, 2, 2, '#fef08a');
        }
        // 中央旋转钻头盘
        pxEllipse(ctx, 16, 16, 9, 9, '#64748b');
        pxEllipse(ctx, 16, 16, 7, 7, '#e9c46a');
        if (f % 2 === 0) {
          px(ctx, 14, 7, 4, 18, '#1e293b');
          px(ctx, 7, 14, 18, 4, '#1e293b');
        } else {
          pxLine(ctx, 10, 10, 22, 22, '#1e293b', 3);
          pxLine(ctx, 22, 10, 10, 22, '#1e293b', 3);
        }
        pxEllipse(ctx, 16, 16, 3.5, 3.5, f % 2 === 0 ? '#38f9d7' : '#ffffff');
      });
    }
    this.buildings.drill = this.buildings.drill_0;

    // 14) 自动符篆熔炉 (32×32 × 2帧炽热炉口 + 烟囱)
    for (let f = 0; f < 2; f++) {
      this.buildings[`furnace_${f}`] = makeOutlinedSprite(32, 32, '#14100e', (ctx) => {
        px(ctx, 4, 6, 24, 24, '#57534e');
        px(ctx, 6, 8, 20, 20, '#78716c');
        // 烟囱与铜导气管
        px(ctx, 7, 2, 7, 6, '#44403c');
        px(ctx, 8, 2, 5, 2, f === 0 ? '#a8a29e' : '#d6d3d1');
        px(ctx, 20, 3, 5, 5, '#d97706');
        px(ctx, 21, 3, 3, 2, '#facc15');
        // 符文金箍
        px(ctx, 5, 10, 22, 2, '#e9c46a');
        // 铸铁拱形炽热炉口
        px(ctx, 7, 14, 18, 13, '#1c1917');
        px(ctx, 9, 16, 14, 9, '#ea580c');
        px(ctx, 10 + f, 18, 12 - f * 2, 7, '#f97316');
        px(ctx, 11, 19, 10, 5, '#fde047');
        px(ctx, 13, 21, 6, 3, '#ffffff');
      });
    }
    this.buildings.furnace = this.buildings.furnace_0;

    // 15) 天工自动装配机 (32×32 × 4帧机械臂与蓝金齿轮)
    for (let f = 0; f < 4; f++) {
      this.buildings[`assembler_${f}`] = makeOutlinedSprite(32, 32, '#091124', (ctx) => {
        px(ctx, 2, 4, 28, 26, '#1d4ed8');
        px(ctx, 4, 6, 24, 22, '#1e3a8a');
        px(ctx, 4, 4, 24, 2, '#60a5fa');
        // 玻璃制造舱
        px(ctx, 7, 8, 18, 16, '#0f172a');
        px(ctx, 9, 10, 14, 12, '#0369a1');
        // 精密旋转金齿轮
        pxEllipse(ctx, 16, 16, 5.5, 5.5, '#e9c46a');
        pxEllipse(ctx, 16, 16, 2.5, 2.5, '#0f172a');
        // 活动机械焊臂 + 激光火花
        const armX = f === 0 ? 9 : f === 1 ? 14 : f === 2 ? 19 : 13;
        px(ctx, armX, 5, 4, 9, '#cbd5e1');
        px(ctx, armX + 1, 13, 2, 2, '#38f9d7');
        px(ctx, armX, 14, 4, 1, '#ffffff');
        // 四角金铆钉
        for (const [rx, ry] of [[4, 6], [25, 6], [4, 25], [25, 25]]) px(ctx, rx, ry, 3, 3, '#e9c46a');
      });
    }
    this.buildings.assembler = this.buildings.assembler_0;

    // 16) 吸灵储物枢纽 (32×32 温暖蜂蜜原木金边宝库箱)
    // 16a) 原木储物箱 (32×32 立体杉木储物箱 — 拱顶木盖、青铜包边铁带与暗影基座)
    this.buildings.storage_chest = makeOutlinedSprite(32, 32, '#1a110a', (ctx) => {
      // 石质防潮垫脚底座
      px(ctx, 4, 26, 24, 3, '#4c4640');
      px(ctx, 5, 25, 22, 2, '#696057');
      // 箱体正面杉木横板纹理
      px(ctx, 5, 14, 22, 12, '#7c4a25');
      px(ctx, 6, 15, 20, 10, '#9e6234');
      px(ctx, 6, 18, 20, 1, '#714220');
      px(ctx, 6, 22, 20, 1, '#714220');
      // 立体拱顶木盖（受光斜坡高光）
      px(ctx, 4, 7, 24, 7, '#8a5228');
      px(ctx, 5, 8, 22, 4, '#c07f47');
      px(ctx, 6, 8, 20, 2, '#d89b60');
      // 左右乌铁加固竖带 + 铆钉
      px(ctx, 7, 7, 3, 19, '#3d454e');
      px(ctx, 22, 7, 3, 19, '#3d454e');
      px(ctx, 8, 9, 1, 1, '#9aa4b0');
      px(ctx, 23, 9, 1, 1, '#9aa4b0');
      px(ctx, 8, 23, 1, 1, '#9aa4b0');
      px(ctx, 23, 23, 1, 1, '#9aa4b0');
      // 箱盖缝隙阴线与黄铜锁扣
      px(ctx, 4, 14, 24, 1, '#2d1c10');
      px(ctx, 13, 12, 6, 6, '#b8893a');
      px(ctx, 14, 13, 4, 4, '#e9c46a');
      px(ctx, 15, 15, 2, 2, '#3a2410');
    });

    this.buildings.collector = makeOutlinedSprite(32, 32, '#1a1008', (ctx) => {
      px(ctx, 4, 6, 24, 22, '#8c5528');
      px(ctx, 6, 8, 20, 18, '#c4864b');
      px(ctx, 6, 8, 20, 4, '#dfa568');
      // 金属加固条与角包金
      px(ctx, 4, 14, 24, 4, '#e9c46a');
      for (const [cx, cy] of [[4, 6], [24, 6], [4, 24], [24, 24]]) px(ctx, cx, cy, 4, 4, '#e9c46a');
      // 吸灵青玉涡心
      pxEllipse(ctx, 16, 16, 5, 5, '#132030');
      pxEllipse(ctx, 16, 16, 3.5, 3.5, '#38f9d7');
      px(ctx, 15, 15, 2, 2, '#ffffff');
    });

    // 17) 风雷符车电桩 (32×40 × 4帧大叶片流畅旋转风车！)
    for (let f = 0; f < 4; f++) {
      this.buildings[`wind_gen_${f}`] = makeOutlinedSprite(32, 40, '#0a1220', (ctx) => {
        // 底座变压器与网格铁塔
        px(ctx, 8, 34, 16, 4, '#475569');
        px(ctx, 10, 30, 12, 4, '#b45309');
        px(ctx, 11, 31, 10, 1, '#facc15');
        px(ctx, 14, 13, 4, 18, '#cbd5e1');
        px(ctx, 16, 13, 2, 18, '#94a3b8');
        // 4帧大尺寸旋转风轮叶片 (中心 16, 13)
        const ang0 = (f * Math.PI) / 8;
        for (let b = 0; b < 4; b++) {
          const a = ang0 + (b * Math.PI) / 2;
          const x2 = Math.round(16 + Math.cos(a) * 12);
          const y2 = Math.round(13 + Math.sin(a) * 12);
          pxLine(ctx, 16, 13, x2, y2, b % 2 === 0 ? '#f0f9ff' : '#bae6fd', 3);
          pxLine(ctx, 16, 13, x2, y2, '#38bdf8', 1);
        }
        // 中央青光发电核
        pxEllipse(ctx, 16, 13, 4, 4, '#0f172a');
        pxEllipse(ctx, 16, 13, 2.5, 2.5, '#38f9d7');
        px(ctx, 15, 12, 2, 1, '#ffffff');
      }, (ctx) => {
        pxEllipse(ctx, 16, 38, 10, 2, 'rgba(0,0,0,0.34)');
      });
    }
    this.buildings.wind_gen = this.buildings.wind_gen_0;

    // 18) 光伏八卦灵阵 (32×32 × 2帧)
    for (let f = 0; f < 2; f++) {
      this.buildings[`solar_bagua_${f}`] = makeOutlinedSprite(32, 32, '#081224', (ctx) => {
        pxEllipse(ctx, 16, 16, 14, 12, '#b45309');
        pxEllipse(ctx, 16, 16, 13, 11, '#e9c46a');
        // 蓝晶光伏阵列板
        px(ctx, 5, 7, 22, 18, '#1e3a8a');
        px(ctx, 6, 8, 20, 16, '#2563eb');
        px(ctx, 15, 7, 2, 18, '#60a5fa');
        px(ctx, 5, 15, 22, 2, '#60a5fa');
        px(ctx, 10, 7, 1, 18, '#1d4ed8');
        px(ctx, 21, 7, 1, 18, '#1d4ed8');
        // 斜向高光反光带
        pxLine(ctx, 7 + f * 2, 9, 12 + f * 2, 14, '#bae6fd', 2);
        pxLine(ctx, 20 - f * 2, 18, 24 - f * 2, 22, '#bae6fd', 2);
        // 中央太极金核
        pxEllipse(ctx, 16, 16, 4.5, 4.5, '#e9c46a');
        pxEllipse(ctx, 16, 16, 2.5, 2.5, f === 0 ? '#38f9d7' : '#ffffff');
      });
    }
    this.buildings.solar_bagua = this.buildings.solar_bagua_0;

    // 19) 聚灵核聚变炉 (32×32 × 4帧)
    for (let f = 0; f < 4; f++) {
      this.buildings[`spirit_reactor_${f}`] = makeOutlinedSprite(32, 32, '#0a071c', (ctx) => {
        px(ctx, 3, 3, 26, 26, '#312e81');
        px(ctx, 5, 5, 22, 22, '#4338ca');
        for (const [cx, cy] of [[2, 2], [24, 2], [2, 24], [24, 24]]) {
          px(ctx, cx, cy, 6, 6, '#e9c46a');
          px(ctx, cx + 1, cy + 1, 4, 4, '#b45309');
        }
        pxEllipse(ctx, 16, 16, 9, 9, '#0f172a');
        const col = f === 0 ? '#06b6d4' : f === 1 ? '#38f9d7' : f === 2 ? '#a5f3fc' : '#38bdf8';
        pxEllipse(ctx, 16, 16, 7, 7, col);
        pxEllipse(ctx, 16, 16, 4.5, 4.5, f === 2 ? '#ffffff' : '#ccfbf1');
        if (f % 2 === 0) {
          px(ctx, 15, 4, 2, 3, '#38f9d7'); px(ctx, 15, 25, 2, 3, '#38f9d7');
        } else {
          px(ctx, 4, 15, 3, 2, '#38f9d7'); px(ctx, 25, 15, 3, 2, '#38f9d7');
        }
      });
    }
    this.buildings.spirit_reactor = this.buildings.spirit_reactor_0;

    // 20) 奇观·太极聚灵塔 (48×48 史诗三层飞檐青瓦金边宝塔 + 悬浮青玉太极球！)
    this.buildings.wonder_taiji = makeOutlinedSprite(48, 48, '#0a0e18', (ctx) => {
      // 白玉三重台基与阶梯
      px(ctx, 4, 39, 40, 7, '#64748b');
      px(ctx, 6, 38, 36, 4, '#cbd5e1');
      px(ctx, 18, 40, 12, 6, '#94a3b8');
      px(ctx, 19, 41, 10, 1, '#f8fafc');
      px(ctx, 19, 43, 10, 1, '#e2e8f0');
      // 第一层塔身 (粉墙 + 朱柱 + 巨型发光太极核门)
      px(ctx, 9, 28, 30, 10, '#e2e8f0');
      for (const cx of [9, 15, 31, 37]) px(ctx, cx, 28, 2, 10, '#b91c1c');
      px(ctx, 18, 29, 12, 9, '#0f172a');
      pxEllipse(ctx, 24, 33, 4.5, 4, '#38f9d7');
      px(ctx, 22, 31, 3, 2, '#ffffff');
      // 第一层宽阔飞檐青瓦
      px(ctx, 3, 24, 42, 4, '#1e3a5f');
      px(ctx, 5, 22, 38, 4, '#2c5282');
      px(ctx, 1, 22, 4, 3, '#e9c46a');
      px(ctx, 43, 22, 4, 3, '#e9c46a');
      px(ctx, 3, 27, 42, 1, '#e9c46a');
      // 第二层楼阁
      px(ctx, 13, 15, 22, 7, '#d97706');
      px(ctx, 14, 15, 3, 7, '#dc2626');
      px(ctx, 31, 15, 3, 7, '#dc2626');
      px(ctx, 20, 16, 8, 6, '#0f172a');
      px(ctx, 21, 17, 6, 4, '#38bdf8');
      px(ctx, 22, 17, 4, 2, '#e0f2fe');
      // 第二层飞檐
      px(ctx, 7, 12, 34, 3, '#1e3a5f');
      px(ctx, 9, 10, 30, 3, '#2c5282');
      px(ctx, 5, 10, 3, 3, '#e9c46a');
      px(ctx, 40, 10, 3, 3, '#e9c46a');
      px(ctx, 7, 14, 34, 1, '#e9c46a');
      // 第三层攒尖金顶 + 聚灵仙珠
      px(ctx, 14, 6, 20, 4, '#2c5282');
      px(ctx, 18, 4, 12, 3, '#e9c46a');
      px(ctx, 22, 1, 4, 4, '#38f9d7');
      px(ctx, 23, 1, 2, 2, '#ffffff');
    });

    // 21) 奇观·飞升星门 (48×48 鎏金八卦星环 + 璀璨星海虫洞)
    this.buildings.wonder_stargate = makeOutlinedSprite(48, 48, '#080818', (ctx) => {
      // 仪式祭坛底座
      px(ctx, 6, 39, 36, 7, '#334155');
      px(ctx, 10, 37, 28, 4, '#94a3b8');
      px(ctx, 14, 37, 20, 2, '#cbd5e1');
      // 巨型鎏金八卦外环
      pxRing(ctx, 24, 22, 19, 18, 12, 11, '#b45309');
      pxRing(ctx, 24, 22, 18, 17, 13, 12, '#e9c46a');
      // 8 方位青玉星门符标
      for (let k = 0; k < 8; k++) {
        const a = (k * Math.PI) / 4;
        const nx = Math.round(24 + Math.cos(a) * 15.5);
        const ny = Math.round(22 + Math.sin(a) * 14.5);
        px(ctx, nx - 2, ny - 2, 4, 4, '#0f172a');
        px(ctx, nx - 1, ny - 1, 2, 2, '#38f9d7');
      }
      // 内部漩涡星海虫洞
      pxEllipse(ctx, 24, 22, 12.5, 11.5, '#1e1b4b');
      pxEllipse(ctx, 24, 22, 10, 9.5, '#4c1d95');
      pxEllipse(ctx, 24, 22, 7.5, 7, '#7c3aed');
      pxEllipse(ctx, 24, 22, 5, 4.5, '#06b6d4');
      pxEllipse(ctx, 24, 22, 3, 2.5, '#38f9d7');
      px(ctx, 23, 21, 2, 2, '#ffffff');
      // 璀璨星点
      for (const [sx, sy] of [[16, 17], [31, 18], [19, 28], [29, 26]]) px(ctx, sx, sy, 2, 2, '#f0abfc');
    });

    // 22) 朱漆包铁城门 (32×32 — 封闭要塞重门 + 铁铆带 + 鎏金铺首门环 + 铁闸齿)
    this.buildings.fortress_gate = makeOutlinedSprite(32, 32, '#140808', (ctx) => {
      // 厚重城砖门洞外框
      px(ctx, 1, 2, 30, 28, '#475569');
      px(ctx, 1, 2, 30, 4, '#64748b');
      px(ctx, 2, 2, 28, 1, '#94a3b8');
      px(ctx, 1, 5, 4, 25, '#334155');
      px(ctx, 27, 5, 4, 25, '#334155');
      // 城门顶铁闸刺齿
      for (let x = 6; x <= 24; x += 4) {
        px(ctx, x, 5, 2, 3, '#cbd5e1');
      }
      // 双扇朱漆厚重木门
      px(ctx, 5, 7, 22, 23, '#7f1d1d');
      px(ctx, 6, 8, 9, 21, '#991b1b');
      px(ctx, 17, 8, 9, 21, '#991b1b');
      px(ctx, 15, 7, 2, 23, '#1e1010'); // 中缝
      // 三道包铁铆钉加固横带
      for (const by of [10, 18, 25]) {
        px(ctx, 5, by, 22, 3, '#334155');
        px(ctx, 5, by, 22, 1, '#64748b');
        for (let rx = 7; rx <= 23; rx += 4) {
          px(ctx, rx, by + 1, 2, 1, '#e9c46a');
        }
      }
      // 鎏金兽首衔环门扣
      px(ctx, 10, 14, 4, 4, '#e9c46a'); px(ctx, 11, 15, 2, 2, '#78350f');
      px(ctx, 18, 14, 4, 4, '#e9c46a'); px(ctx, 19, 15, 2, 2, '#78350f');
    });

    // 23) 敌方军营 (32×36 — 绯红玄黑战帐 + 猎猎黑红帅旗 + 兵戈火盆)
    this.buildings.enemy_barracks = makeOutlinedSprite(32, 36, '#140709', (ctx) => {
      // 顶部旗杆与飘扬黑红战旗
      px(ctx, 15, 1, 2, 10, '#e9c46a');
      px(ctx, 17, 2, 10, 5, '#991b1b');
      px(ctx, 17, 2, 10, 1, '#ef4444');
      px(ctx, 20, 3, 4, 3, '#18181b');
      px(ctx, 21, 4, 2, 1, '#facc15');
      // 宽阔军帐篷顶（层叠暗绯红帷幕 + 金绳）
      px(ctx, 6, 10, 20, 4, '#7f1d1d');
      px(ctx, 3, 14, 26, 6, '#991b1b');
      px(ctx, 2, 18, 28, 3, '#b91c1c');
      px(ctx, 2, 20, 28, 1, '#e9c46a');
      // 帐顶纵棱纹理
      for (const tx of [9, 15, 21]) px(ctx, tx, 11, 2, 9, '#591212');
      // 营帐下墙与拱形黑门洞
      px(ctx, 4, 21, 24, 13, '#3f1d1d');
      px(ctx, 6, 22, 20, 12, '#5c1919');
      px(ctx, 11, 23, 10, 11, '#0c080a');
      px(ctx, 12, 24, 8, 10, '#181014');
      // 门侧战枪与炽燃火盆
      px(ctx, 6, 20, 1, 13, '#cbd5e1'); px(ctx, 6, 19, 2, 2, '#e9c46a');
      px(ctx, 25, 20, 1, 13, '#cbd5e1'); px(ctx, 24, 19, 2, 2, '#e9c46a');
      px(ctx, 7, 30, 3, 3, '#f97316'); px(ctx, 8, 29, 1, 2, '#fde047');
      px(ctx, 22, 30, 3, 3, '#f97316'); px(ctx, 23, 29, 1, 2, '#fde047');
    }, (ctx) => {
      pxEllipse(ctx, 16, 34, 13, 2, 'rgba(0,0,0,0.38)');
    });

    // 24) 太初宗门大殿 (96×96 — 宋韵青绿重檐皇极主殿：柔白玉须弥座 + 宋绛朱漆八柱 + 鎏金古铜下檐 + 青玉琉璃上顶！)
    this.buildings.sect_palace = makeOutlinedSprite(96, 96, '#14100d', (ctx) => {
      // === 1. 两层温润白玉须弥座台基 + 玉石望柱护栏 + 中轴古铜金龙丹陛御阶 ===
      px(ctx, 4, 83, 88, 11, '#586269');
      px(ctx, 5, 80, 86, 6, '#889193');
      px(ctx, 6, 77, 84, 5, '#c2bdb1');
      px(ctx, 7, 76, 82, 2, '#ded9cc');
      // 须弥座压纹石缝
      for (let sx = 10; sx <= 84; sx += 8) {
        px(ctx, sx, 84, 1, 9, '#464f56');
        px(ctx, sx + 1, 84, 1, 8, '#727b80');
      }
      // 温润玉石雕栏望柱（柔和米白不刺眼）
      px(ctx, 7, 73, 28, 3, '#d5cfc2');
      px(ctx, 61, 73, 28, 3, '#d5cfc2');
      for (const bx of [7, 13, 19, 25, 32, 62, 69, 75, 81, 87]) {
        px(ctx, bx, 70, 3, 7, '#bdb7aa');
        px(ctx, bx, 69, 3, 2, '#eae5d9');
      }
      // 正中宽阔御阶与古铜鎏金盘龙丹陛
      px(ctx, 35, 76, 26, 18, '#6e777d');
      for (let st = 0; st < 6; st++) {
        px(ctx, 36, 77 + st * 3, 24, 1, '#e5e0d4');
        px(ctx, 36, 78 + st * 3, 24, 1, '#b8b3a6');
      }
      px(ctx, 43, 77, 10, 16, '#876028');
      px(ctx, 44, 78, 8, 14, '#c79f54');
      px(ctx, 46, 79, 4, 11, '#e8d08e');
      px(ctx, 47, 81, 2, 7, '#a87d39');

      // === 2. 正殿底层回廊、八根宋绛大柱、雕花暖窗与正门古金宗主宝座 ===
      px(ctx, 10, 48, 76, 28, '#d7cebc');
      px(ctx, 12, 49, 72, 26, '#e7dfd0');
      // 宋绛立柱（沉稳朱砂漆色，告别刺眼大红）
      for (const cx of [10, 20, 31, 37, 57, 63, 74, 84]) {
        px(ctx, cx, 47, 3, 29, '#7a2220');
        px(ctx, cx, 47, 1, 29, '#9e332c');
        px(ctx, cx - 1, 73, 5, 3, '#c2bdb1'); // 玉石柱础
      }
      // 左右雕花暖烛格子窗
      for (const wx of [14, 24, 67, 77]) {
        px(ctx, wx, 55, 5, 12, '#5e2b16');
        px(ctx, wx + 1, 56, 3, 10, '#d98f32');
        px(ctx, wx + 1, 57, 3, 4, '#f5d782');
        px(ctx, wx + 1, 61, 3, 1, '#6b3317');
        px(ctx, wx + 2, 56, 1, 10, '#6b3317');
      }
      // 殿前悬挂四盏暖金宫灯
      for (const lx of [22, 33, 60, 71]) {
        px(ctx, lx + 1, 48, 1, 3, '#c9a050');
        px(ctx, lx, 51, 3, 5, '#a8332c');
        px(ctx, lx + 1, 52, 1, 3, '#f7db86');
        px(ctx, lx + 1, 56, 1, 2, '#d4ad5b');
      }
      // 敞开高大正门与深邃大殿内景
      px(ctx, 39, 49, 18, 27, '#160d0b');
      px(ctx, 40, 50, 16, 25, '#271713');
      // 殿内九龙金屏与宗主宝座 + 青玉灵印
      px(ctx, 42, 53, 12, 18, '#785020');
      px(ctx, 43, 54, 10, 14, '#c79f54');
      px(ctx, 45, 55, 6, 9, '#ebd594');
      px(ctx, 46, 57, 4, 4, '#52cfbe');
      px(ctx, 47, 58, 2, 2, '#effcf9');
      px(ctx, 43, 65, 10, 6, '#8f2924');
      px(ctx, 44, 65, 8, 2, '#b33b33');
      px(ctx, 41, 61, 2, 10, '#d4ae5e');
      px(ctx, 53, 61, 2, 10, '#d4ae5e');

      // === 3. 第一层宏阔重檐古铜琉璃金瓦飞檐 + 斗拱 +「太初」墨青御匾 ===
      px(ctx, 6, 42, 84, 6, '#69471e');
      px(ctx, 9, 36, 78, 8, '#966b2e');
      px(ctx, 13, 33, 70, 5, '#b0833d');
      // 飞檐优雅起翘角（雅致古金，无霓虹亮黄）
      px(ctx, 2, 39, 8, 5, '#a87c38'); px(ctx, 1, 37, 5, 3, '#cfa858'); px(ctx, 1, 35, 3, 2, '#ebd490');
      px(ctx, 86, 39, 8, 5, '#a87c38'); px(ctx, 90, 37, 5, 3, '#cfa858'); px(ctx, 92, 35, 3, 2, '#ebd490');
      // 纵向古金琉璃瓦垄纹理
      for (let rx = 12; rx <= 82; rx += 4) {
        px(ctx, rx, 34, 1, 10, '#69471e');
        px(ctx, rx + 1, 34, 1, 9, '#d6b265');
      }
      // 古铜檐口与青绿斗拱
      px(ctx, 5, 45, 86, 2, '#cfa858');
      px(ctx, 7, 47, 82, 2, '#22474f');
      for (let dx = 11; dx <= 83; dx += 6) {
        px(ctx, dx, 47, 3, 2, '#c9a050');
      }
      // 正中悬「太初」墨青鎏金大匾
      px(ctx, 37, 42, 22, 8, '#5e3e1a');
      px(ctx, 38, 43, 20, 6, '#1a2f42');
      px(ctx, 38, 43, 20, 1, '#cfa858');
      px(ctx, 38, 48, 20, 1, '#cfa858');
      // 金色篆字笔意
      px(ctx, 41, 44, 5, 1, '#efe0a8'); px(ctx, 43, 44, 1, 4, '#efe0a8'); px(ctx, 41, 46, 2, 2, '#d4ae5e'); px(ctx, 45, 46, 2, 2, '#d4ae5e');
      px(ctx, 50, 44, 5, 4, '#d4ae5e'); px(ctx, 51, 45, 3, 2, '#1a2f42'); px(ctx, 52, 44, 1, 4, '#efe0a8');

      // === 4. 上层重阁宋绛轩廊 ===
      px(ctx, 20, 23, 56, 11, '#6e1e1c');
      px(ctx, 22, 24, 52, 9, '#8f2b26');
      for (const ux of [24, 32, 40, 47, 54, 62, 70]) {
        px(ctx, ux, 24, 2, 9, '#c9a050');
      }
      for (const uw of [27, 35, 57, 65]) {
        px(ctx, uw, 26, 4, 5, '#f0d484');
        px(ctx, uw + 1, 26, 2, 5, '#b57b30');
      }

      // === 5. 顶层青玉琉璃歇山大殿顶（呼应莲池亭青瓦）+ 古铜正脊 + 东西吻兽 + 青珠宝顶 ===
      px(ctx, 13, 18, 70, 6, '#1c3e47');
      px(ctx, 17, 13, 62, 6, '#28545b');
      px(ctx, 22, 9, 52, 5, '#3b7177');
      px(ctx, 25, 8, 46, 3, '#c7a054');
      // 顶层飞檐翘角
      px(ctx, 9, 17, 7, 5, '#9e7232'); px(ctx, 7, 15, 5, 3, '#cfa858'); px(ctx, 6, 14, 3, 2, '#ebd490');
      px(ctx, 80, 17, 7, 5, '#9e7232'); px(ctx, 84, 15, 5, 3, '#cfa858'); px(ctx, 87, 14, 3, 2, '#ebd490');
      // 顶瓦青绿瓦垄纹理
      for (let vx = 18; vx <= 76; vx += 4) {
        px(ctx, vx, 12, 1, 11, '#142e36');
        px(ctx, vx + 1, 12, 1, 10, '#559294');
      }
      px(ctx, 13, 22, 70, 2, '#cfa858');
      // 古铜鎏金正脊 + 东西吻兽 + 温润青珠宝顶
      px(ctx, 24, 6, 48, 3, '#cfa858');
      px(ctx, 26, 6, 44, 1, '#f0dfa6');
      px(ctx, 21, 3, 5, 5, '#c7a054'); px(ctx, 22, 2, 3, 3, '#ebd490');
      px(ctx, 70, 3, 5, 5, '#c7a054'); px(ctx, 71, 2, 3, 3, '#ebd490');
      px(ctx, 45, 1, 6, 6, '#4bcbb8');
      px(ctx, 46, 1, 4, 4, '#a6ece0');
      px(ctx, 47, 2, 2, 2, '#effcf9');
    });
    this.buildings.palace = this.buildings.sect_palace;

    // 24b) 天工丹坊 (64×64 — 宋韵青碧飞檐 + 绛红药阁 + 古铜紫金三足丹炉！)
    for (let f = 0; f < 2; f++) {
      this.buildings[`alchemy_hall_${f}`] = makeOutlinedSprite(64, 64, '#141214', (ctx) => {
        // 青石阶庭院台基
        px(ctx, 4, 52, 56, 10, '#4c5761');
        px(ctx, 5, 50, 54, 4, '#879194');
        px(ctx, 22, 52, 20, 10, '#626d74');
        px(ctx, 23, 53, 18, 2, '#c2bdb1');
        px(ctx, 23, 57, 18, 2, '#c2bdb1');
        // 丹坊正厅墙体 + 宋绛立柱 + 暖橙炉火格窗
        px(ctx, 8, 28, 48, 23, '#dcd2bf');
        px(ctx, 10, 29, 44, 21, '#ece4d4');
        for (const cx of [8, 19, 43, 54]) {
          px(ctx, cx, 28, 3, 23, '#822623');
          px(ctx, cx, 28, 1, 23, '#a63831');
        }
        // 左右药匣暖窗与药葫芦挂饰
        for (const wx of [12, 47]) {
          px(ctx, wx, 34, 6, 10, '#5e2b16');
          px(ctx, wx + 1, 35, 4, 8, f === 0 ? '#d98f32' : '#e6a642');
          px(ctx, wx + 1, 36, 4, 3, '#f5d782');
          px(ctx, wx + 2, 35, 1, 8, '#6b3317');
        }
        // 拱门内景 + 巍峨三足青铜鎏金炼丹巨炉！
        px(ctx, 22, 31, 20, 20, '#1a1210');
        px(ctx, 24, 32, 16, 18, '#291a14');
        // 炉底炉火
        pxEllipse(ctx, 32, 48, 5, 2, f === 0 ? '#e87928' : '#ebb646');
        pxEllipse(ctx, 32, 47, 3, 1.5, '#f7de8e');
        // 三足青铜鎏金丹炉主体
        px(ctx, 27, 45, 2, 5, '#7c4c1c');
        px(ctx, 35, 45, 2, 5, '#7c4c1c');
        pxEllipse(ctx, 32, 41, 7, 5, '#9e6b2c');
        pxEllipse(ctx, 31, 40, 5.5, 3.8, '#cfa858');
        px(ctx, 28, 35, 8, 3, '#a87d34');
        px(ctx, 30, 33, 4, 3, '#d4ae5e');
        px(ctx, 31, 39, 2, 2, f === 0 ? '#4fd1be' : '#b2f0e6'); // 炉腹灵印
        // 丹炉飘出的柔雅青玉仙烟
        px(ctx, 30 + f, 29, 2, 3, '#7ad6c6');
        px(ctx, 33 - f, 26, 2, 2, '#bee8e4');
        // 重檐青碧琉璃飞檐屋顶
        px(ctx, 3, 22, 58, 7, '#1a3f46');
        px(ctx, 7, 17, 50, 6, '#26565d');
        px(ctx, 13, 12, 38, 6, '#357075');
        px(ctx, 1, 21, 5, 4, '#c9a050'); px(ctx, 58, 21, 5, 4, '#c9a050');
        for (let vx = 8; vx <= 54; vx += 4) {
          px(ctx, vx, 17, 1, 11, '#122e34');
          px(ctx, vx + 1, 17, 1, 9, '#4c8e91');
        }
        px(ctx, 4, 27, 56, 2, '#c9a050');
        // 上层八角丹阁顶 + 古铜宝葫芦顶刹
        px(ctx, 18, 7, 28, 6, '#214d54');
        px(ctx, 22, 6, 20, 2, '#c9a050');
        px(ctx, 30, 2, 4, 5, '#d4ae5e');
        px(ctx, 31, 1, 2, 2, '#4fd1be');
        // 门楣金字「丹」牌匾
        px(ctx, 27, 26, 10, 5, '#1a2c3b');
        px(ctx, 28, 27, 8, 3, '#966b2e');
        px(ctx, 30, 27, 4, 3, '#f0dfa6');
      });
    }
    this.buildings.alchemy_hall = this.buildings.alchemy_hall_0;

    // 24c) 宗门巨仓 (64×64 — v3.3.1 真 2×2 多格厚重仓储大库：花岗岩地基 + 歇山青瓦大顶 + 铜钉双开装卸大门 + 阶前木箱玉匣！)
    this.buildings.grand_warehouse = makeOutlinedSprite(64, 64, '#12100d', (ctx) => {
      // 厚重花岗岩石砌高台地基
      px(ctx, 3, 51, 58, 11, '#475569');
      px(ctx, 4, 49, 56, 4, '#7c8b9c');
      px(ctx, 5, 49, 54, 1, '#cbd5e1');
      for (let bx = 8; bx <= 54; bx += 7) px(ctx, bx, 53, 1, 8, '#334155');
      // 柔白暖灰泥墙与温暖蜂蜜杉木梁架
      px(ctx, 6, 26, 52, 24, '#e6dcc8');
      px(ctx, 8, 27, 48, 22, '#f6efe0');
      for (const tx of [6, 17, 45, 56]) {
        px(ctx, tx, 26, 3, 24, '#875329');
        px(ctx, tx, 26, 1, 24, '#c4864b');
      }
      // 宽阔温暖蜂蜜原木铜钉双开装卸大门
      px(ctx, 20, 32, 24, 19, '#5e3819');
      px(ctx, 22, 33, 9, 17, '#a86c39');
      px(ctx, 33, 33, 9, 17, '#996030');
      px(ctx, 22, 34, 1, 15, '#d69b5e');
      // 大门铜铆钉与门环
      for (const rx of [24, 29, 35, 40]) {
        for (const ry of [36, 42, 47]) px(ctx, rx, ry, 1, 1, '#facc15');
      }
      px(ctx, 29, 41, 2, 2, '#fef08a');
      px(ctx, 33, 41, 2, 2, '#fef08a');
      // 左右高透气仓储木格窗 + 暖黄账房灯笼
      for (const wx of [10, 49]) {
        px(ctx, wx, 32, 6, 5, '#6e421f');
        px(ctx, wx + 1, 33, 4, 3, '#1e293b');
        px(ctx, wx + 2, 33, 1, 3, '#94a3b8');
      }
      for (const lx of [18, 43]) {
        px(ctx, lx, 31, 3, 4, '#d97706');
        px(ctx, lx + 1, 32, 1, 2, '#fef08a');
      }
      // 仓前装卸货垛：左侧暖蜂蜜木板货箱 + 麻袋，右侧镶玉宗门宝匣
      px(ctx, 7, 46, 10, 9, '#996030');
      px(ctx, 8, 47, 8, 7, '#cf9458');
      pxLine(ctx, 8, 47, 15, 53, '#7c4b23', 1);
      px(ctx, 13, 51, 5, 5, '#dbc092'); // 灵米麻袋
      px(ctx, 47, 47, 10, 8, '#334155');
      px(ctx, 48, 48, 8, 6, '#52657d');
      px(ctx, 47, 50, 10, 1, '#e9c46a');
      px(ctx, 51, 49, 2, 3, '#38f9d7'); // 封印玉锁
      // 巍峨青黛歇山瓦顶 + 粗实大脊 + 金角饰
      px(ctx, 2, 21, 60, 7, '#283848');
      px(ctx, 6, 15, 52, 7, '#394f63');
      px(ctx, 11, 10, 42, 6, '#4b667d');
      px(ctx, 16, 6, 32, 5, '#5d7c96');
      for (let rx = 7; rx <= 55; rx += 4) {
        px(ctx, rx, 11, 1, 15, '#1d2936');
        px(ctx, rx + 1, 11, 1, 13, '#6d8da8');
      }
      px(ctx, 2, 26, 60, 2, '#d8ae5e');
      px(ctx, 15, 5, 34, 3, '#e9c46a');
      px(ctx, 14, 4, 3, 3, '#fef08a');
      px(ctx, 47, 4, 3, 3, '#fef08a');
      // 檐下仓储匾额
      px(ctx, 26, 25, 12, 5, '#1e293b');
      px(ctx, 27, 26, 10, 3, '#92400e');
      px(ctx, 29, 27, 6, 1, '#fef08a');
    });

    // 24c-2) 宗门军械库 (64×64 — v3.5.0 2×2 多格军工重库：青瓦飞檐 + 铁灰装甲库门 + 左侧架枪台 + 右侧破城火炮微缩轮廓！)
    this.buildings.armory = makeOutlinedSprite(64, 64, '#10141c', (ctx) => {
      // 厚重玄铁包边花岗岩石砌基座与中央装卸坡道
      px(ctx, 3, 50, 58, 12, '#334155');
      px(ctx, 4, 48, 56, 4, '#64748b');
      px(ctx, 5, 48, 54, 1, '#cbd5e1');
      for (let bx = 7; bx <= 55; bx += 8) px(ctx, bx, 52, 1, 9, '#1e293b');
      // 中央石砌坡道与防滑铜条
      px(ctx, 22, 51, 20, 10, '#475569');
      px(ctx, 23, 52, 18, 8, '#64748b');
      px(ctx, 24, 54, 16, 1, '#94a3b8');
      px(ctx, 24, 57, 16, 1, '#d4a652');
      // 军械库厚实暖灰石墙 + 铁灰包钢立柱
      px(ctx, 6, 25, 52, 24, '#cbd5e1');
      px(ctx, 8, 26, 48, 22, '#e2e8f0');
      px(ctx, 8, 43, 48, 5, '#94a3b8'); // 底部防撞石裙
      for (const cx of [6, 19, 42, 55]) {
        px(ctx, cx, 25, 3, 24, '#334155');
        px(ctx, cx, 25, 1, 24, '#64748b');
        px(ctx, cx + 1, 29, 1, 1, '#e9c46a');
        px(ctx, cx + 1, 41, 1, 1, '#e9c46a');
      }
      // 中央重装铁灰装甲双开库门 + 青铜铆钉 + 灵枢青玉印锁
      px(ctx, 22, 30, 20, 20, '#1e293b');
      px(ctx, 23, 31, 8, 18, '#475569');
      px(ctx, 33, 31, 8, 18, '#3f4d61');
      px(ctx, 23, 32, 1, 16, '#94a3b8');
      px(ctx, 33, 32, 1, 16, '#64748b');
      // 库门横向加固装甲梁与铜铆钉
      for (const by of [34, 43]) {
        px(ctx, 23, by, 18, 2, '#334155');
        px(ctx, 24, by, 16, 1, '#64748b');
        for (const rx of [25, 29, 34, 38]) px(ctx, rx, by, 1, 1, '#e9c46a');
      }
      // 中央灵枢军工封印门锁
      px(ctx, 29, 37, 6, 6, '#856228');
      px(ctx, 30, 38, 4, 4, '#d4a652');
      px(ctx, 31, 39, 2, 2, '#38f9d7');
      // 门侧一对暖琥珀军营灯笼
      for (const lx of [19, 42]) {
        px(ctx, lx, 31, 3, 4, '#b45309');
        px(ctx, lx + 1, 32, 1, 2, '#fef08a');
      }
      // 左翼：露天架枪台（蜂蜜木铁架 + 3 支亮钢青玉灵能步枪 + 弹药箱）
      px(ctx, 9, 32, 9, 17, '#1e293b');
      px(ctx, 10, 33, 7, 15, '#3b291a');
      px(ctx, 9, 37, 9, 2, '#875329'); // 上枪架横木
      px(ctx, 9, 44, 9, 2, '#694326'); // 下枪托托板
      for (const gx of [10, 13, 16]) {
        px(ctx, gx, 33, 1, 8, '#cbd5e1');  // 枪管
        px(ctx, gx + 1, 35, 1, 4, '#3eb89a'); // 青玉导能轨
        px(ctx, gx, 41, 2, 4, '#a86c39');  // 木质枪托
      }
      // 阶前左侧军械弹药木箱
      px(ctx, 7, 48, 10, 8, '#78350f');
      px(ctx, 8, 49, 8, 6, '#b45309');
      px(ctx, 7, 51, 10, 1, '#d4a652');
      px(ctx, 11, 50, 2, 3, '#38f9d7');
      // 右翼：火炮库窗与台前破城火炮微缩轮廓 + 铁弹垛
      px(ctx, 46, 31, 8, 7, '#1e293b');
      px(ctx, 47, 32, 6, 5, '#334155');
      px(ctx, 48, 33, 4, 1, '#94a3b8');
      px(ctx, 48, 35, 4, 1, '#d4a652');
      // 微缩破城重炮（向右微仰炮管 + 青铜箍 + 铁木炮轮）
      px(ctx, 46, 47, 11, 4, '#334155');
      px(ctx, 47, 46, 9, 2, '#64748b');
      px(ctx, 51, 45, 7, 3, '#475569');
      px(ctx, 52, 45, 5, 1, '#cbd5e1');
      px(ctx, 50, 46, 2, 4, '#d4a652'); // 炮身铜箍
      px(ctx, 56, 45, 2, 3, '#f0cf82'); // 炮口铜环
      pxEllipse(ctx, 50, 52, 3.5, 3.5, '#1e293b');
      pxEllipse(ctx, 50, 52, 2, 2, '#92400e');
      px(ctx, 49, 51, 2, 2, '#e9c46a');
      // 炮后三枚玄铁实心炮弹
      px(ctx, 45, 53, 2, 2, '#1e293b');
      px(ctx, 47, 54, 2, 2, '#334155');
      px(ctx, 46, 52, 1, 1, '#94a3b8');
      // 巍峨青瓦飞檐大屋顶（两侧翘角飞檐 + 粗实瓦垄 + 鎏金正脊吻兽）
      px(ctx, 1, 20, 62, 6, '#233447');
      px(ctx, 5, 14, 54, 7, '#324861');
      px(ctx, 10, 9, 44, 6, '#44607d');
      px(ctx, 15, 5, 34, 5, '#597a9c');
      // 左右飞檐上翘尖角
      px(ctx, 0, 18, 4, 3, '#324861');
      px(ctx, 1, 17, 2, 2, '#d4a652');
      px(ctx, 60, 18, 4, 3, '#324861');
      px(ctx, 61, 17, 2, 2, '#d4a652');
      // 纵向青瓦垄纹理
      for (let rx = 6; rx <= 56; rx += 4) {
        px(ctx, rx, 10, 1, 15, '#1a2736');
        px(ctx, rx + 1, 10, 1, 13, '#6c90b3');
      }
      // 檐口金边与正脊双吻兽
      px(ctx, 2, 24, 60, 2, '#d4a652');
      px(ctx, 14, 4, 36, 3, '#d4a652');
      px(ctx, 16, 4, 32, 1, '#fef08a');
      px(ctx, 13, 2, 3, 4, '#e9c46a');
      px(ctx, 14, 2, 1, 2, '#fef08a');
      px(ctx, 48, 2, 3, 4, '#e9c46a');
      px(ctx, 49, 2, 1, 2, '#fef08a');
      // 檐下【军械库】玄铁金字匾额
      px(ctx, 24, 24, 16, 6, '#171b22');
      px(ctx, 25, 25, 14, 4, '#334155');
      px(ctx, 25, 25, 14, 1, '#d4a652');
      px(ctx, 27, 27, 2, 1, '#fef08a');
      px(ctx, 31, 27, 2, 1, '#38f9d7');
      px(ctx, 35, 27, 2, 1, '#fef08a');
    });

    // 24d) 灵兽牧棚 (96×64 — v3.3.1 真 3×2 多格牧场核心：左半木构暖草避雨棚 + 右半围栏牧场、清泉饮水槽与灵粮草架！)
    this.buildings.beast_pen = makeOutlinedSprite(96, 64, '#14100b', (ctx) => {
      // === 底部松软暖阳牧场土地与金黄干草垫料 ===
      px(ctx, 4, 38, 88, 22, '#966c44');
      px(ctx, 6, 40, 84, 18, '#ab7e52');
      // 牧棚内柔软金黄干草床铺
      pxEllipse(ctx, 26, 51, 17, 6, '#c9983c');
      pxEllipse(ctx, 25, 50, 14, 4.5, '#e8bc58');
      for (const [hx, hy] of [[15, 49], [21, 52], [29, 48], [34, 51], [24, 47]]) {
        px(ctx, hx, hy, 4, 1, '#fef08a');
      }
      // 右半露天围场零星草垛与可爱梅花兽蹄印
      pxEllipse(ctx, 62, 51, 8, 3.5, '#d6a648');
      px(ctx, 74, 52, 2, 2, '#6b492c'); px(ctx, 77, 50, 2, 2, '#6b492c');

      // === 右半露天牧场后围栏（温暖蜂蜜原木）===
      for (let fx = 48; fx <= 88; fx += 10) {
        px(ctx, fx, 26, 4, 16, '#9c6232');
        px(ctx, fx, 26, 1, 16, '#d99e60');
      }
      px(ctx, 48, 30, 44, 3, '#b87a42');
      px(ctx, 48, 36, 44, 3, '#a66b38');

      // === 右半清澈灵泉石饮水槽 + 丰满蜂蜜木灵草饲架 ===
      px(ctx, 52, 34, 16, 10, '#9c6232');
      px(ctx, 54, 35, 12, 7, '#d97706');
      px(ctx, 55, 34, 10, 5, '#facc15');
      px(ctx, 57, 33, 6, 2, '#fef08a');
      px(ctx, 56, 36, 2, 2, '#4ade80'); // 新鲜灵草叶
      // 青石清泉饮水槽
      px(ctx, 71, 36, 17, 10, '#64748b');
      px(ctx, 72, 37, 15, 8, '#94a3b8');
      px(ctx, 74, 38, 11, 5, '#0284c7');
      px(ctx, 75, 38, 9, 3, '#38bdf8');
      px(ctx, 76, 39, 4, 1, '#e0f2fe');

      // === 左半开放式国风蜂蜜原木牧棚 ===
      // 后壁暖杉木板墙
      px(ctx, 7, 25, 39, 24, '#7d4c26');
      px(ctx, 9, 26, 35, 22, '#996134');
      for (let bx = 13; bx <= 41; bx += 5) px(ctx, bx, 26, 1, 22, '#693d1d');
      // 粗壮蜂蜜杉木棚柱
      for (const px0 of [6, 25, 45]) {
        px(ctx, px0, 24, 4, 33, '#8f582b');
        px(ctx, px0, 24, 1, 33, '#d69b5e');
      }
      // 温暖安神驭兽风灯挂在梁下
      px(ctx, 25, 25, 4, 5, '#d97706');
      px(ctx, 26, 26, 2, 3, '#fef08a');
      // 翠绿琉璃瓦人字斜棚屋顶 + 金色檐饰
      px(ctx, 2, 18, 49, 8, '#235948');
      px(ctx, 5, 12, 43, 7, '#30755f');
      px(ctx, 10, 7, 33, 6, '#3f9175');
      for (let vx = 7; vx <= 46; vx += 4) {
        px(ctx, vx, 9, 1, 16, '#184034');
        px(ctx, vx + 1, 9, 1, 14, '#59b091');
      }
      px(ctx, 2, 24, 49, 2, '#f2cc6c');
      px(ctx, 9, 6, 35, 2, '#f2cc6c');
      // 棚顶温馨灵兽角纹牌匾
      px(ctx, 21, 21, 11, 5, '#3b2414');
      px(ctx, 23, 22, 7, 3, '#facc15');

      // === 右半露天牧场前围栏与侧栏（温暖蜂蜜原木）===
      px(ctx, 88, 28, 4, 31, '#8f582b');
      px(ctx, 88, 28, 1, 31, '#d69b5e');
      for (const fx of [48, 60, 74, 88]) {
        px(ctx, fx, 48, 4, 13, '#9c6232');
        px(ctx, fx, 48, 1, 13, '#e0a567');
      }
      px(ctx, 48, 51, 44, 3, '#c4864b');
      px(ctx, 48, 56, 44, 3, '#a86d39');
    });

    // 24e) 演武聚灵坛 (96×96 — v3.3.1 真 3×3 可踏足八角白玉演武法坛：四角青铜灵火鼎 + 中央鎏金太极八卦聚灵地阵！)
    for (let f = 0; f < 2; f++) {
      this.buildings[`spirit_arena_${f}`] = makeOutlinedSprite(96, 96, '#0e141c', (ctx) => {
        // 八角汉白玉阶梯台基（平阔大气，角色站上去犹如置身仙宗论道台！）
        px(ctx, 16, 4, 64, 88, '#475569');
        px(ctx, 4, 16, 88, 64, '#475569');
        px(ctx, 10, 10, 76, 76, '#475569');
        // 第二层浅青石台面
        px(ctx, 18, 7, 60, 82, '#94a3b8');
        px(ctx, 7, 18, 82, 60, '#94a3b8');
        px(ctx, 12, 12, 72, 72, '#94a3b8');
        // 中央光洁白玉青石地砖面
        px(ctx, 20, 10, 56, 76, '#cbd5e1');
        px(ctx, 10, 20, 76, 56, '#cbd5e1');
        px(ctx, 15, 15, 66, 66, '#dce4ee');
        // 四向白玉阶梯踏步
        px(ctx, 38, 4, 20, 6, '#e2e8f0'); px(ctx, 39, 6, 18, 1, '#64748b');
        px(ctx, 38, 86, 20, 6, '#e2e8f0'); px(ctx, 39, 89, 18, 1, '#64748b');
        px(ctx, 4, 38, 6, 20, '#e2e8f0'); px(ctx, 6, 39, 1, 18, '#64748b');
        px(ctx, 86, 38, 6, 20, '#e2e8f0'); px(ctx, 89, 39, 1, 18, '#64748b');
        // 坛面十字青金导灵渠
        px(ctx, 47, 13, 2, 70, '#7e95a8');
        px(ctx, 13, 47, 70, 2, '#7e95a8');
        // 镶嵌鎏金外环 + 八卦青玉聚灵主阵
        pxRing(ctx, 48, 48, 29, 29, 26, 26, '#c79b3b');
        pxRing(ctx, 48, 48, 25, 25, 23.5, 23.5, f === 0 ? '#2ec4b6' : '#5efae0');
        pxRing(ctx, 48, 48, 17, 17, 15.5, 15.5, '#d4a648');
        // 太极阴阳玉盘（中枢）
        pxEllipse(ctx, 48, 48, 14, 14, '#1e293b');
        for (let yy = 34; yy <= 62; yy++) {
          for (let xx = 48; xx <= 62; xx++) {
            const dx = xx - 48, dy = yy - 48;
            if (dx * dx + dy * dy <= 196) px(ctx, xx, yy, 1, 1, '#f1f5f9');
          }
        }
        pxEllipse(ctx, 48, 41, 7, 7, '#f1f5f9');
        pxEllipse(ctx, 48, 55, 7, 7, '#1e293b');
        pxEllipse(ctx, 48, 41, 2.5, 2.5, f === 0 ? '#38f9d7' : '#a5f3fc');
        pxEllipse(ctx, 48, 55, 2.5, 2.5, f === 0 ? '#facc15' : '#fef08a');
        // 八卦方位灵符刻度
        for (let k = 0; k < 8; k++) {
          const ang = (k * Math.PI) / 4;
          const gx = Math.round(48 + Math.cos(ang) * 21);
          const gy = Math.round(48 + Math.sin(ang) * 21);
          px(ctx, gx - 2, gy - 1, 4, 2, (k + f) % 2 === 0 ? '#38f9d7' : '#e9c46a');
        }
        // 北侧古风演武兵器架点缀
        px(ctx, 39, 11, 18, 2, '#6e4223');
        px(ctx, 41, 10, 2, 5, '#94a3b8');
        px(ctx, 47, 9, 2, 6, '#e9c46a');
        px(ctx, 53, 10, 2, 5, '#38f9d7');
        // 四角青铜聚灵火鼎（双帧微焰跃动！）
        for (const [bx, by] of [[15, 16], [81, 16], [15, 80], [81, 80]]) {
          px(ctx, bx - 4, by - 2, 8, 6, '#5c4024');
          px(ctx, bx - 3, by - 3, 6, 5, '#b47b38');
          px(ctx, bx - 4, by - 4, 8, 2, '#e9c46a');
          px(ctx, bx - 2, by - 7 - f, 4, 3 + f, f === 0 ? '#38f9d7' : '#7de8d2');
          px(ctx, bx - 1, by - 8 - f, 2, 2, '#fef08a');
        }
      });
    }
    this.buildings.spirit_arena = this.buildings.spirit_arena_0;

    // 24f) 聚灵阵柱 (32×32 — v3.3.1 自由结阵 1×1 玉石灵柱：青铜莲座 + 发光青玉符槽 + 悬浮聚灵晶石！)
    for (let f = 0; f < 4; f++) {
      this.buildings[`array_pillar_${f}`] = makeOutlinedSprite(32, 32, '#0a141c', (ctx) => {
        // 阶梯青石青铜底座
        px(ctx, 6, 25, 20, 5, '#334155');
        px(ctx, 8, 23, 16, 4, '#64748b');
        px(ctx, 9, 22, 14, 2, '#b47b38');
        px(ctx, 10, 22, 12, 1, '#e9c46a');
        // 雕花青白玉石柱身
        px(ctx, 11, 10, 10, 13, '#9fb6c4');
        px(ctx, 12, 10, 4, 13, '#d6e6ee');
        px(ctx, 18, 10, 3, 13, '#677e8c');
        // 柱心纵贯发光灵纹槽
        const glowMain = (f === 1 || f === 2) ? '#5efae0' : '#2ec4b6';
        px(ctx, 15, 11, 2, 11, '#0f2b36');
        px(ctx, 15, 12, 2, 9, glowMain);
        px(ctx, 15, 13 + (f % 3) * 2, 2, 2, '#ffffff');
        // 青铜莲瓣柱冠
        px(ctx, 9, 8, 14, 3, '#b47b38');
        px(ctx, 10, 8, 12, 1, '#facc15');
        // 顶部悬浮菱形聚灵晶石（四帧上下缓浮脉动）
        const bobY = (f === 1 || f === 2) ? -1 : 0;
        px(ctx, 14, 2 + bobY, 4, 6, '#2ec4b6');
        px(ctx, 13, 3 + bobY, 6, 4, glowMain);
        px(ctx, 15, 3 + bobY, 2, 3, '#ffffff');
      });
    }
    this.buildings.array_pillar = this.buildings.array_pillar_0;

    // 24g) 灵木围栏 (32×32 — 温暖蜂蜜原木牧场围栏；实际渲染优先用 16-Bitmask this.walls.wood_fence_0..15 无缝咬合！)
    this.buildings.wood_fence = makeOutlinedSprite(32, 32, '#241509', (ctx) => {
      // 双道横向榫卯蜂蜜原木横梁
      px(ctx, 1, 13, 30, 4, '#a66b38');
      px(ctx, 1, 13, 30, 1, '#e0a869');
      px(ctx, 1, 21, 30, 4, '#8f582b');
      px(ctx, 1, 21, 30, 1, '#cc9054');
      // 左右与中轴蜂蜜木立柱
      for (const cx of [3, 13, 24]) {
        px(ctx, cx, 8, 5, 21, '#8c5529');
        px(ctx, cx + 1, 8, 2, 21, '#c4864b');
        px(ctx, cx, 7, 5, 2, '#ebb97a');
        px(ctx, cx + 2, 14, 1, 1, '#472811'); // 榫钉
        px(ctx, cx + 2, 22, 1, 1, '#472811');
      }
    });

    // 24h) 灵兽食槽 (32×32 — 温暖蜂蜜原木铁箍食槽 + 饱满金黄灵谷干草 + 新鲜翠绿灵草叶！)
    this.buildings.feeding_trough = makeOutlinedSprite(32, 32, '#1f1309', (ctx) => {
      // A 字蜂蜜木腿支架
      px(ctx, 6, 21, 3, 8, '#7a4a23');
      px(ctx, 23, 21, 3, 8, '#7a4a23');
      px(ctx, 8, 25, 16, 2, '#5e3718');
      // 梯形温暖蜂蜜原木槽体
      px(ctx, 4, 13, 24, 11, '#9e6332');
      px(ctx, 5, 14, 22, 9, '#c4864b');
      px(ctx, 4, 13, 24, 2, '#e6b173');
      // 两侧玄铁加固箍
      px(ctx, 6, 13, 2, 11, '#475569'); px(ctx, 6, 14, 1, 9, '#94a3b8');
      px(ctx, 24, 13, 2, 11, '#475569'); px(ctx, 24, 14, 1, 9, '#94a3b8');
      // 槽内堆满金黄灵米谷草与青翠灵芽！
      pxEllipse(ctx, 16, 13, 10, 3.8, '#c27808');
      pxEllipse(ctx, 16, 12, 9, 3.0, '#facc15');
      pxEllipse(ctx, 15, 11, 6, 2.0, '#fef08a');
      // 零星香草绿芽点缀
      px(ctx, 10, 10, 3, 2, '#22c55e');
      px(ctx, 20, 11, 3, 2, '#4ade80');
      px(ctx, 15, 9, 2, 2, '#86efac');
    });

    // 22) 双向灵能分流器 (splitter_0..1 — 天工黑铁黄铜三通分流匣 + 交替青玉流光箭)
    for (let f = 0; f < 2; f++) {
      this.buildings[`splitter_${f}`] = makeOutlinedSprite(32, 32, '#0a0f18', (ctx) => {
        px(ctx, 2, 6, 28, 20, '#334155');
        px(ctx, 3, 7, 26, 18, '#475569');
        px(ctx, 3, 7, 26, 2, '#94a3b8');
        // 黄铜进出物料导口
        px(ctx, 12, 2, 8, 5, '#b45309'); px(ctx, 13, 3, 6, 3, '#facc15');
        px(ctx, 1, 12, 5, 8, '#b45309'); px(ctx, 2, 13, 3, 6, '#e9c46a');
        px(ctx, 26, 12, 5, 8, '#b45309'); px(ctx, 27, 13, 3, 6, '#e9c46a');
        px(ctx, 12, 25, 8, 5, '#b45309'); px(ctx, 13, 26, 6, 3, '#e9c46a');
        // 中央分流棱镜核心与左右交替发光青玉箭头
        px(ctx, 11, 11, 10, 10, '#0f172a');
        px(ctx, 12, 12, 8, 8, '#1e3a5f');
        px(ctx, 14, 14, 4, 4, '#38f9d7');
        px(ctx, 15, 15, 2, 2, '#ffffff');
        const leftCol = f === 0 ? '#38f9d7' : '#264653';
        const rightCol = f === 1 ? '#38f9d7' : '#264653';
        // 左分流箭
        px(ctx, 6, 15, 5, 2, leftCol);
        px(ctx, 7, 13, 2, 6, leftCol);
        // 右分流箭
        px(ctx, 21, 15, 5, 2, rightCol);
        px(ctx, 23, 13, 2, 6, rightCol);
        // 顶下能量脉冲点
        px(ctx, 15, 8, 2, 3, '#facc15');
        px(ctx, 15, 21, 2, 3, f === 0 ? '#facc15' : '#38f9d7');
      });
    }
    this.buildings.splitter = this.buildings.splitter_0;

    // 23) 灵能物流无人机港 (drone_hub_0..1 — 八角玄铜青玉起降停机坪 + 四角航标灯)
    for (let f = 0; f < 2; f++) {
      this.buildings[`drone_hub_${f}`] = makeOutlinedSprite(32, 32, '#08101c', (ctx) => {
        px(ctx, 3, 3, 26, 26, '#1e293b');
        px(ctx, 4, 4, 24, 24, '#334155');
        px(ctx, 5, 5, 22, 22, '#172536');
        // 金边停机圆阵
        pxRing(ctx, 16, 16, 9.5, 9.5, 7.5, 7.5, '#d9a441');
        pxRing(ctx, 16, 16, 7.5, 7.5, 6.2, 6.2, f === 0 ? '#38f9d7' : '#0ea5e9');
        // 停机坪 H/工 符印
        px(ctx, 12, 11, 2, 10, '#e9c46a');
        px(ctx, 18, 11, 2, 10, '#e9c46a');
        px(ctx, 12, 15, 8, 2, '#38f9d7');
        px(ctx, 15, 15, 2, 2, '#ffffff');
        // 四角充能航标桩（交替闪烁青金）
        const beacon = f === 0 ? '#38f9d7' : '#facc15';
        for (const [bx, by] of [[3, 3], [26, 3], [3, 26], [26, 26]]) {
          px(ctx, bx, by, 3, 3, '#b45309');
          px(ctx, bx + 1, by + 1, 2, 2, beacon);
        }
        // 北侧小型仙工通讯天线
        px(ctx, 14, 1, 4, 4, '#64748b');
        px(ctx, 15, 0, 2, 2, f === 0 ? '#ffffff' : '#38f9d7');
      });
    }
    this.buildings.drone_hub = this.buildings.drone_hub_0;

    // 24) 灵疗玉床 (med_bed_0..1 — 雕花紫檀四柱华盖 + 发光寒玉疗伤床榻)
    for (let f = 0; f < 2; f++) {
      this.buildings[`med_bed_${f}`] = makeOutlinedSprite(32, 32, '#160b0c', (ctx) => {
        // 紫檀雕花底座与四柱
        px(ctx, 3, 7, 26, 22, '#5c241b');
        px(ctx, 4, 8, 24, 20, '#7f3325');
        // 温润发光翡翠玉床面
        px(ctx, 6, 10, 20, 16, '#14b8a6');
        px(ctx, 7, 11, 18, 14, '#5eead4');
        px(ctx, 8, 12, 16, 3, '#ccfbf1'); // 玉面冷光
        // 素白丝绸软枕与朱红金边锦被
        px(ctx, 8, 11, 16, 4, '#f8fafc');
        px(ctx, 9, 12, 14, 2, '#e2e8f0');
        px(ctx, 6, 17, 20, 9, '#b91c1c');
        px(ctx, 7, 18, 18, 7, '#dc2626');
        px(ctx, 6, 17, 20, 2, '#e9c46a');
        // 顶部朱金帷幔横梁与四角床柱
        px(ctx, 2, 3, 28, 5, '#991b1b');
        px(ctx, 3, 4, 26, 3, '#e9c46a');
        px(ctx, 2, 3, 3, 26, '#6b271c');
        px(ctx, 27, 3, 3, 26, '#6b271c');
        px(ctx, 14, 4, 4, 3, '#4ade80'); // 碧玉医道灵珠
        // 浮起翠绿疗伤微粒
        px(ctx, f === 0 ? 11 : 19, f === 0 ? 14 : 13, 2, 2, '#ffffff');
        px(ctx, f === 0 ? 20 : 10, 21, 2, 2, '#86efac');
      });
    }
    this.buildings.med_bed = this.buildings.med_bed_0;

    // 25) 玄铁演武桩 (training_dummy — 青石八角座 + 缠麻木人玄铁武桩 + 朱红武穗)
    this.buildings.training_dummy = makeOutlinedSprite(32, 32, '#140e09', (ctx) => {
      // 八角青石稳重底座
      px(ctx, 7, 24, 18, 6, '#475569');
      px(ctx, 9, 23, 14, 5, '#64748b');
      px(ctx, 10, 23, 12, 2, '#94a3b8');
      // 主玄铁包木桩身
      px(ctx, 13, 6, 6, 18, '#7c4a21');
      px(ctx, 14, 6, 3, 18, '#a86932');
      // 桩顶玄铁箍与圆头
      pxEllipse(ctx, 16, 6, 4, 3.5, '#334155');
      px(ctx, 14, 4, 4, 2, '#94a3b8');
      px(ctx, 13, 8, 6, 2, '#e9c46a');
      // 缠绕麻绳防震护带与鎏金靶心
      px(ctx, 12, 13, 8, 5, '#d4b483');
      px(ctx, 12, 14, 8, 1, '#926c40');
      px(ctx, 12, 16, 8, 1, '#926c40');
      px(ctx, 14, 14, 4, 3, '#b91c1c');
      px(ctx, 15, 15, 2, 1, '#fde047');
      // 左右伸出咏春/演武木铁横臂
      px(ctx, 5, 11, 8, 3, '#6b3e1b'); px(ctx, 5, 11, 8, 1, '#b87a3d');
      px(ctx, 19, 13, 8, 3, '#6b3e1b'); px(ctx, 19, 13, 8, 1, '#b87a3d');
      px(ctx, 6, 19, 7, 2, '#475569'); // 下踢玄铁横杠
      // 飘逸朱红长武穗
      px(ctx, 20, 9, 3, 5, '#dc2626');
      px(ctx, 21, 10, 1, 4, '#fbbf24');
    });

    // 26) 自动灵阵门 (auto_door 闭合阻敌 / auto_door_open 自动放行友军)
    this.buildings.auto_door = makeOutlinedSprite(32, 32, '#08121e', (ctx) => {
      // 左右玄铁朱金灵阵门柱
      for (const px0 of [1, 24]) {
        px(ctx, px0, 2, 7, 28, '#1e293b');
        px(ctx, px0 + 1, 3, 5, 26, '#334155');
        px(ctx, px0, 3, 7, 3, '#b91c1c');
        px(ctx, px0, 5, 7, 2, '#e9c46a');
        px(ctx, px0 + 2, 9, 3, 14, '#38f9d7');
        px(ctx, px0, 26, 7, 3, '#e9c46a');
      }
      // 中间紧闭青玉八卦护盾门障
      px(ctx, 8, 5, 16, 22, '#0d5e6b');
      px(ctx, 8, 7, 16, 18, '#14b8a6');
      for (const gy of [8, 14, 20]) px(ctx, 8, gy, 16, 2, '#5eead4');
      pxRing(ctx, 16, 16, 5, 5, 3, 3, '#facc15');
      px(ctx, 15, 15, 2, 2, '#ffffff');
    });
    this.buildings.auto_door_open = makeOutlinedSprite(32, 32, '#08121e', (ctx) => {
      for (const px0 of [1, 24]) {
        px(ctx, px0, 2, 7, 28, '#1e293b');
        px(ctx, px0 + 1, 3, 5, 26, '#334155');
        px(ctx, px0, 3, 7, 3, '#15803d');
        px(ctx, px0, 5, 7, 2, '#4ade80');
        px(ctx, px0 + 2, 9, 3, 14, '#86efac');
        px(ctx, px0, 26, 7, 3, '#e9c46a');
      }
      // 敞开地面感应绿光门槛
      px(ctx, 8, 25, 16, 3, '#22c55e');
      px(ctx, 10, 26, 12, 1, '#bbf7d0');
    });

    // 27) 青石神行砖（建筑键直连高清铺地瓦片）
    this.buildings.stone_floor = this.tiles.stone_floor;

    // 28) 上古地宫宝匣 (tomb_chest 闭合珍宝微光 / tomb_chest_open 已启封 — 宋绛古铜漆匣)
    this.buildings.tomb_chest = makeOutlinedSprite(32, 32, '#1a110a', (ctx) => {
      // 绛漆古铜御制宝匣
      px(ctx, 4, 13, 24, 15, '#6b201f');
      px(ctx, 5, 14, 22, 13, '#882b28');
      // 弧形古铜拱盖
      px(ctx, 4, 7, 24, 7, '#8f6529');
      px(ctx, 5, 6, 22, 6, '#b08039');
      px(ctx, 7, 6, 18, 2, '#e8d08e');
      // 垂直鎏金包边铁箍
      for (const bx of [5, 11, 19, 25]) {
        px(ctx, bx, 6, 2, 22, '#c9a050');
        px(ctx, bx, 7, 1, 20, '#ebd490');
      }
      // 中缝溢出的青玉仙宝光芒与龙头金锁
      px(ctx, 5, 13, 22, 2, '#52cfbe');
      px(ctx, 13, 11, 6, 7, '#c9a050');
      px(ctx, 14, 12, 4, 5, '#deb868');
      px(ctx, 15, 13, 2, 2, '#52cfbe');
      px(ctx, 15, 15, 2, 1, '#1a110a');
      // 箱顶雅致星芒
      px(ctx, 8, 3, 2, 2, '#ebd490');
      px(ctx, 22, 2, 2, 2, '#6ce0ce');
    });
    this.buildings.tomb_chest_open = makeOutlinedSprite(32, 32, '#1a110a', (ctx) => {
      // 掀开的空箱盖与深邃箱膛
      px(ctx, 4, 4, 24, 8, '#7a5422');
      px(ctx, 6, 5, 20, 5, '#3b210d');
      px(ctx, 4, 14, 24, 14, '#5e1d1c');
      px(ctx, 6, 14, 20, 6, '#1a110c');
      for (const bx of [5, 25]) px(ctx, bx, 5, 2, 23, '#966b2e');
      px(ctx, 13, 19, 6, 4, '#b0833d');
    });

    // 29) 护山阵基灵柱 (spirit_pillar — 32×32 × 4帧：八卦浮雕石铜基座 + 青玉灵脉柱身 + 悬浮旋转灵晶 + 顶冠金环！)
    for (let f = 0; f < 4; f++) {
      this.buildings[`spirit_pillar_${f}`] = makeOutlinedSprite(32, 32, '#0a101d', (ctx) => {
        // 底部八角石铜浮雕台基
        px(ctx, 4, 24, 24, 6, '#334155');
        px(ctx, 6, 22, 20, 4, '#475569');
        px(ctx, 5, 24, 22, 1, '#94a3b8');  // 台基高光沿
        px(ctx, 4, 28, 24, 2, '#1e293b');  // 台基暗影底
        // 基座四角鎏金铆饰与正面八卦浮雕铜牌
        px(ctx, 5, 25, 3, 3, '#b45309');
        px(ctx, 24, 25, 3, 3, '#b45309');
        px(ctx, 6, 25, 2, 2, '#e9c46a');
        px(ctx, 24, 25, 2, 2, '#e9c46a');
        px(ctx, 12, 24, 8, 5, '#92400e');
        px(ctx, 13, 25, 6, 3, '#e9c46a');
        px(ctx, 15, 26, 2, 1, '#38f9d7');  // 基座聚灵卦芯
        // 二层青石收腰柱础
        px(ctx, 9, 20, 14, 3, '#1e293b');
        px(ctx, 10, 20, 12, 1, '#d97706');
        // 鎏金青玉雕纹主柱身
        px(ctx, 11, 12, 10, 9, '#334155');
        px(ctx, 12, 12, 8, 9, '#475569');
        px(ctx, 12, 12, 2, 9, '#94a3b8');  // 左侧受光棱
        px(ctx, 18, 12, 2, 9, '#1e293b');  // 右侧暗棱
        px(ctx, 10, 12, 12, 2, '#d97706'); // 上金箍
        px(ctx, 11, 12, 10, 1, '#facc15');
        px(ctx, 10, 19, 12, 2, '#b45309'); // 下金箍
        // 柱身中央脉动青玉灵脉槽
        const pulseCol = f === 0 ? '#14b8a6' : f === 1 ? '#38f9d7' : f === 2 ? '#a5f3fc' : '#2dd4bf';
        px(ctx, 15, 13, 2, 7, pulseCol);
        if (f === 1 || f === 2) {
          px(ctx, 15, 15, 2, 3, '#ffffff');
        }
        // 顶冠悬浮鎏金八卦金环（随帧微晃与灵符游走）
        const bob = f === 1 ? -1 : f === 3 ? 1 : 0;
        const cy = 6 + bob;
        px(ctx, 7, cy + 1, 18, 2, '#b45309');
        px(ctx, 8, cy, 16, 1, '#facc15');
        px(ctx, 10, cy + 2, 12, 1, '#e9c46a');
        // 环侧旋转金符光点
        const orbX = f === 0 ? 7 : f === 1 ? 11 : f === 2 ? 23 : 19;
        px(ctx, orbX, cy, 2, 2, '#fef08a');
        // 悬浮旋转青玉灵晶（菱形刻面随帧流转高光！）
        px(ctx, 15, cy - 4, 2, 9, '#0891b2');
        px(ctx, 14, cy - 3, 4, 7, '#06b6d4');
        px(ctx, 13, cy - 1, 6, 3, '#22d3ee');
        px(ctx, 14, cy - 2, 4, 4, '#38f9d7');
        const hiX = f === 0 ? 14 : f === 1 ? 15 : f === 2 ? 16 : 15;
        px(ctx, hiX, cy - 2, 2, 3, '#a5f3fc');
        px(ctx, hiX, cy - 2, 1, 2, '#ffffff');
        // 晶冠微星灵屑
        px(ctx, f % 2 === 0 ? 11 : 20, cy - 3, 1, 1, '#38f9d7');
        px(ctx, f % 2 === 0 ? 21 : 10, cy + 4, 1, 1, '#fde047');
      });
    }
    this.buildings.spirit_pillar = this.buildings.spirit_pillar_0;

    // 30) v2.9 镇山关楼 (pass_gatehouse — 32×32 × 4帧：玄岩拱门城基 + 朱漆飞檐箭楼 + 镇山金匾 + 摇曳关火烽盆！)
    for (let f = 0; f < 4; f++) {
      this.buildings[`pass_gatehouse_${f}`] = makeOutlinedSprite(32, 32, '#0a0f18', (ctx) => {
        // 底部厚重玄岩城台与双侧夯石城墩
        px(ctx, 2, 18, 28, 12, '#334155');
        px(ctx, 3, 18, 26, 10, '#475569');
        px(ctx, 2, 18, 28, 2, '#94a3b8');  // 城台顶石棱高光
        px(ctx, 2, 28, 28, 2, '#1e293b');  // 城基暗影
        // 城砖砌缝纹理
        px(ctx, 4, 21, 5, 1, '#334155'); px(ctx, 23, 21, 5, 1, '#334155');
        px(ctx, 3, 25, 6, 1, '#1e293b'); px(ctx, 23, 25, 6, 1, '#1e293b');
        // 中央关隘券拱城门（玄暗门洞 + 铜钉重门扇 + 青玉守关符沿）
        px(ctx, 10, 19, 12, 11, '#0f172a');
        px(ctx, 11, 18, 10, 2, '#1e293b');
        px(ctx, 11, 20, 4, 9, '#5c3317');   // 左朱铜重门
        px(ctx, 17, 20, 4, 9, '#5c3317');   // 右朱铜重门
        px(ctx, 12, 22, 1, 1, '#e9c46a'); px(ctx, 14, 22, 1, 1, '#e9c46a');
        px(ctx, 18, 22, 1, 1, '#e9c46a'); px(ctx, 20, 22, 1, 1, '#e9c46a');
        px(ctx, 12, 26, 1, 1, '#e9c46a'); px(ctx, 19, 26, 1, 1, '#e9c46a');
        // 拱门顶青玉阵法符石（随帧呼吸）
        const jadeCol = (f === 1 || f === 2) ? '#38f9d7' : '#14b8a6';
        px(ctx, 13, 19, 6, 1, jadeCol);
        px(ctx, 15, 18, 2, 2, f === 2 ? '#a5f3fc' : jadeCol);
        // 二层朱漆木构箭楼与鎏金栏楯
        px(ctx, 5, 11, 22, 7, '#7f1d1d');
        px(ctx, 6, 12, 20, 6, '#b91c1c');
        px(ctx, 6, 16, 20, 2, '#d97706');   // 鎏金回廊护栏
        px(ctx, 7, 16, 18, 1, '#facc15');
        px(ctx, 8, 13, 3, 3, '#1e293b');    // 左望敌箭窗
        px(ctx, 21, 13, 3, 3, '#1e293b');   // 右望敌箭窗
        px(ctx, 9, 14, 1, 1, '#fef08a');
        px(ctx, 22, 14, 1, 1, '#fef08a');
        // 中央黑底金字「镇山」关匾
        px(ctx, 12, 12, 8, 4, '#18181b');
        px(ctx, 12, 12, 8, 1, '#e9c46a');
        px(ctx, 13, 13, 6, 2, '#facc15');
        px(ctx, 15, 13, 2, 1, '#78350f');
        // 飞檐青瓦歇山重顶（翘角金饰！）
        px(ctx, 2, 8, 28, 4, '#1e3a5f');
        px(ctx, 4, 6, 24, 4, '#2c5282');
        px(ctx, 7, 4, 18, 3, '#3b6ea5');
        px(ctx, 10, 2, 12, 3, '#1e3a5f');
        px(ctx, 10, 2, 12, 1, '#e9c46a');   // 鎏金正脊
        px(ctx, 2, 10, 28, 1, '#e9c46a');   // 下檐金沿
        px(ctx, 1, 8, 2, 2, '#facc15');     // 左飞檐翘角
        px(ctx, 29, 8, 2, 2, '#facc15');    // 右飞檐翘角
        px(ctx, 9, 2, 2, 2, '#facc15');     // 左鸱吻
        px(ctx, 21, 2, 2, 2, '#facc15');    // 右鸱吻
        // 城垛左右双烽火盆（4帧跳动暖焰！）
        px(ctx, 3, 16, 3, 2, '#44403c');
        px(ctx, 26, 16, 3, 2, '#44403c');
        const fy = f % 2 === 0 ? 0 : -1;
        px(ctx, 3, 14 + fy, 3, 2, '#f97316');
        px(ctx, 4, 13 + fy, 1, 2, '#fef08a');
        px(ctx, 26, 14 - fy, 3, 2, '#f97316');
        px(ctx, 27, 13 - fy, 1, 2, '#fef08a');
      });
    }
    this.buildings.pass_gatehouse = this.buildings.pass_gatehouse_0;

    // 31) v2.9 警世灵钟 (warning_bell — 32×32 × 4帧：青石八角亭基 + 朱漆钟架飞檐 + 悬垂古铜青绿灵钟 + 鸣钟微晃！)
    for (let f = 0; f < 4; f++) {
      this.buildings[`warning_bell_${f}`] = makeOutlinedSprite(32, 32, '#0c0d14', (ctx) => {
        // 八角青石台基与三级石阶
        px(ctx, 4, 24, 24, 6, '#334155');
        px(ctx, 6, 22, 20, 4, '#475569');
        px(ctx, 5, 24, 22, 1, '#94a3b8');
        px(ctx, 12, 26, 8, 4, '#64748b');
        px(ctx, 12, 27, 8, 1, '#cbd5e1');
        // 双朱漆立柱与雕花横梁
        px(ctx, 7, 10, 3, 14, '#7f1d1d');
        px(ctx, 8, 10, 1, 13, '#dc2626');
        px(ctx, 22, 10, 3, 14, '#7f1d1d');
        px(ctx, 23, 10, 1, 13, '#dc2626');
        px(ctx, 6, 10, 20, 2, '#b45309');
        px(ctx, 7, 10, 18, 1, '#facc15');
        // 重檐青铜碧瓦钟亭顶 + 莲花宝刹顶
        px(ctx, 3, 7, 26, 4, '#134e4a');
        px(ctx, 5, 5, 22, 3, '#0f766e');
        px(ctx, 9, 3, 14, 3, '#14b8a6');
        px(ctx, 3, 9, 26, 1, '#e9c46a');
        px(ctx, 2, 7, 2, 2, '#facc15');
        px(ctx, 28, 7, 2, 2, '#facc15');
        px(ctx, 15, 1, 2, 3, '#facc15');
        // 悬垂古韵青铜大钟（随帧轻微左右摇摆！）
        const sw = f === 1 ? 1 : f === 3 ? -1 : 0;
        px(ctx, 15, 11, 2, 2, '#e9c46a');          // 蒲牢钟钮
        px(ctx, 13 + sw, 13, 6, 3, '#92400e');     // 钟肩
        px(ctx, 12 + sw, 15, 8, 6, '#b45309');     // 钟腹
        px(ctx, 11 + sw, 20, 10, 3, '#d97706');    // 宽厚钟口
        px(ctx, 13 + sw, 15, 2, 6, '#facc15');     // 左侧铜光高光
        px(ctx, 18 + sw, 15, 2, 6, '#78350f');     // 右侧暗铜
        // 钟身青绿铜锈八卦纹与灵脉玉环
        px(ctx, 12 + sw, 18, 8, 1, '#2dd4bf');
        px(ctx, 15 + sw, 16, 2, 2, f % 2 === 0 ? '#38f9d7' : '#fef08a');
        // 敲钟声波微芒像素
        if (f === 1 || f === 3) {
          px(ctx, 9, 19, 1, 3, '#fef08a');
          px(ctx, 22, 19, 1, 3, '#fef08a');
          px(ctx, 7, 20, 1, 2, '#38f9d7');
          px(ctx, 24, 20, 1, 2, '#38f9d7');
        }
      });
    }
    this.buildings.warning_bell = this.buildings.warning_bell_0;

    // 32) v2.9 地脉共鸣炉 (resonance_furnace — 32×32 静默青玉金 4帧 + 超频炽金焰 4帧：铜玉双态炉身 + 脉动炉芯 + 调谐铜冠！)
    for (let modeIdx = 0; modeIdx < 2; modeIdx++) {
      const overclock = modeIdx === 1;
      for (let f = 0; f < 4; f++) {
        const key = overclock ? `resonance_furnace_overclock_${f}` : `resonance_furnace_${f}`;
        this.buildings[key] = makeOutlinedSprite(32, 32, '#0d0c12', (ctx) => {
          // 玄武岩八角镇脉炉座 + 伸入山岩的铜玉导灵管道
          px(ctx, 3, 24, 26, 6, '#292524');
          px(ctx, 5, 22, 22, 5, '#44403c');
          px(ctx, 4, 24, 24, 1, '#78716c');
          px(ctx, 2, 26, 4, 3, '#b45309');  // 左导脉管
          px(ctx, 26, 26, 4, 3, '#b45309'); // 右导脉管
          const veinCol = overclock
            ? (f % 2 === 0 ? '#f97316' : '#facc15')
            : (f % 2 === 0 ? '#14b8a6' : '#38f9d7');
          px(ctx, 3, 27, 2, 1, veinCol);
          px(ctx, 27, 27, 2, 1, veinCol);
          // 厚重锻铜双环炉腹
          px(ctx, 7, 10, 18, 14, '#78350f');
          px(ctx, 8, 11, 16, 12, '#92400e');
          px(ctx, 8, 11, 3, 12, '#d97706');  // 左侧铜面反光
          px(ctx, 21, 11, 3, 12, '#451a03'); // 右侧暗面
          // 上下鎏金共振箍圈 + 青玉/赤铜镶嵌
          px(ctx, 6, 10, 20, 2, '#d97706');
          px(ctx, 7, 10, 18, 1, '#facc15');
          px(ctx, 6, 21, 20, 2, '#b45309');
          px(ctx, 7, 21, 18, 1, '#e9c46a');
          // 中央镂空共鸣炉芯视窗（静默=温润青玉金流光 / 超频=炽烈赤金熔芯！）
          px(ctx, 11, 13, 10, 7, '#0f172a');
          const coreOuter = overclock ? '#dc2626' : '#0f766e';
          const coreMid = overclock ? (f % 2 === 0 ? '#f97316' : '#fb923c') : (f % 2 === 0 ? '#14b8a6' : '#2dd4bf');
          const coreHi = overclock ? '#fef08a' : '#a5f3fc';
          px(ctx, 12, 14, 8, 5, coreOuter);
          px(ctx, 13, 14, 6, 5, coreMid);
          const pulseH = f === 1 || f === 2 ? 3 : 2;
          px(ctx, 14, 15, 4, pulseH, coreHi);
          px(ctx, 15, 16, 2, 1, '#ffffff');
          // 顶部悬浮共振调谐铜环 + 灵烟排口
          const bob = f === 1 ? -1 : f === 3 ? 1 : 0;
          px(ctx, 11, 7, 10, 3, '#44403c');
          px(ctx, 12, 6, 8, 2, '#78716c');
          px(ctx, 8, 4 + bob, 16, 2, '#d97706');
          px(ctx, 9, 4 + bob, 14, 1, '#fef08a');
          px(ctx, 14, 2 + bob, 4, 3, veinCol);
          px(ctx, 15, 2 + bob, 2, 2, '#ffffff');
          // 炉侧跃动共鸣微粒
          px(ctx, f % 2 === 0 ? 5 : 26, 14 + bob, 1, 1, coreHi);
          px(ctx, f % 2 === 0 ? 26 : 5, 18 - bob, 1, 1, veinCol);
        });
      }
    }
    this.buildings.resonance_furnace = this.buildings.resonance_furnace_0;

    // 33) v2.9 英烈功德碑 (memorial_stele — 32×32 × 4帧：石阶祭坛 + 蟠龙金冠墨玉石碑 + 篆金铭文 + 双暖祭灯 + 袅袅青烟！)
    for (let f = 0; f < 4; f++) {
      this.buildings[`memorial_stele_${f}`] = makeOutlinedSprite(32, 32, '#0a0e16', (ctx) => {
        // 阶梯青石祭坛基座
        px(ctx, 3, 25, 26, 5, '#334155');
        px(ctx, 5, 23, 22, 3, '#475569');
        px(ctx, 4, 25, 24, 1, '#94a3b8');
        px(ctx, 6, 23, 20, 1, '#cbd5e1');
        // 巍然墨玉石碑主身
        px(ctx, 10, 6, 12, 18, '#1e293b');
        px(ctx, 11, 7, 10, 16, '#334155');
        px(ctx, 11, 7, 2, 16, '#64748b');  // 左侧石棱受光
        px(ctx, 19, 7, 2, 16, '#0f172a');  // 右侧石棱暗面
        // 碑额蟠龙鎏金雕冠
        px(ctx, 9, 4, 14, 3, '#92400e');
        px(ctx, 10, 3, 12, 3, '#d97706');
        px(ctx, 12, 2, 8, 2, '#facc15');
        px(ctx, 15, 2, 2, 2, '#fef08a');
        px(ctx, 11, 5, 10, 1, '#fef08a');
        // 碑面竖行鎏金功德铭文
        px(ctx, 13, 9, 1, 2, '#e9c46a');  px(ctx, 13, 12, 1, 3, '#e9c46a'); px(ctx, 13, 16, 1, 2, '#e9c46a');
        px(ctx, 15, 9, 2, 2, '#facc15');  px(ctx, 15, 12, 2, 2, '#facc15'); px(ctx, 15, 15, 2, 3, '#e9c46a');
        px(ctx, 18, 9, 1, 3, '#e9c46a');  px(ctx, 18, 13, 1, 2, '#e9c46a'); px(ctx, 18, 16, 1, 2, '#e9c46a');
        // 碑前青铜三足香炉 + 随帧袅袅青烟
        px(ctx, 13, 21, 6, 3, '#78350f');
        px(ctx, 14, 21, 4, 2, '#d97706');
        px(ctx, 15, 20, 2, 1, '#f97316');  // 香头火星
        const sx0 = f === 0 ? 15 : f === 1 ? 16 : f === 2 ? 15 : 14;
        px(ctx, sx0, 18, 1, 2, '#cbd5e1');
        px(ctx, sx0 + (f % 2 === 0 ? 1 : -1), 16, 1, 2, '#94a3b8');
        // 碑侧双盏温暖长明祭灯（摇曳微光！）
        px(ctx, 5, 18, 3, 6, '#57534e');   // 左灯柱
        px(ctx, 24, 18, 3, 6, '#57534e');  // 右灯柱
        px(ctx, 4, 15, 5, 4, '#b45309');
        px(ctx, 23, 15, 5, 4, '#b45309');
        const flk = f % 2 === 0 ? '#fef08a' : '#facc15';
        px(ctx, 5, 16, 3, 2, '#f59e0b');
        px(ctx, 6, 16, 1, 2, flk);
        px(ctx, 24, 16, 3, 2, '#f59e0b');
        px(ctx, 25, 16, 1, 2, flk);
      });
    }
    this.buildings.memorial_stele = this.buildings.memorial_stele_0;
  }

  // 动态回退建筑精灵（兼容新增奇观或扩展建筑）
  getBuildingSprite(id, frame4 = 0, isWonder = false) {
    const f2 = frame4 % 2;
    if (this.buildings[`${id}_${frame4}`]) return this.buildings[`${id}_${frame4}`];
    if (this.buildings[`${id}_${f2}`]) return this.buildings[`${id}_${f2}`];
    if (this.buildings[id]) return this.buildings[id];

    const sz = (isWonder || String(id).startsWith('wonder_')) ? 48 : 32;
    this.buildings[id] = makeOutlinedSprite(sz, sz, '#0b101c', (ctx) => {
      if (sz === 48) {
        px(ctx, 6, 38, 36, 8, '#475569');
        px(ctx, 10, 22, 28, 16, '#b91c1c');
        px(ctx, 14, 24, 20, 12, '#e2e8f0');
        px(ctx, 4, 16, 40, 6, '#1e3a5f');
        px(ctx, 4, 21, 40, 2, '#e9c46a');
        px(ctx, 12, 8, 24, 8, '#2c5282');
        px(ctx, 20, 2, 8, 6, '#e9c46a');
        px(ctx, 20, 26, 8, 10, '#38f9d7');
      } else {
        px(ctx, 4, 10, 24, 18, '#334155');
        px(ctx, 2, 6, 28, 6, '#1e3a5f');
        px(ctx, 2, 11, 28, 2, '#e9c46a');
        px(ctx, 11, 16, 10, 10, '#38f9d7');
      }
    });
    return this.buildings[id];
  }

  // =========================================================================
  // 5. HD 角色 (24×32 高挑精致) · 山海六大灵兽 (32×32) · 史诗 Boss (48×48)
  // =========================================================================
  _buildUnits() {
    const registerDirectionalHumanoid = (key, cfg, eagerAllDirs = false) => {
      this._unitHumanoidConfigs[key] = cfg;
      const southSpr = this.getDirectionalUnitSprite(key, 'south');
      this.units[key] = southSpr;
      if (eagerAllDirs) {
        this.getDirectionalUnitSprite(key, 'east');
        this.getDirectionalUnitSprite(key, 'north');
        this.getDirectionalUnitSprite(key, 'west');
      }
      return southSpr;
    };

    // 1) 主角：国风赛博修仙掌门 (24×32 真四向回退精灵)
    registerDirectionalHumanoid('player', {
      outline: '#090d16', hat: 'crown', hair: '#111827',
      skin: '#f6d5b0', skinShade: '#ddb188', eyeCol: '#0f172a', eyeGlint: '#38f9d7',
      robe: '#152e4f', robeMid: '#1e4270', robeDark: '#0f2138',
      trim: '#e2e8f0', trimHi: '#f8fafc', sleeve: '#1a385e',
      pauldron: '#38f9d7', belt: '#e9c46a', jadeBelt: true, boot: '#1f2937',
    }, true);

    // 2) 宗门门人 (男/女弟子 24×32 真四向 + 仙子 + 旧世机甲女工匠)
    registerDirectionalHumanoid('disciple', {
      outline: '#0a1617', hat: 'bun', hair: '#1f2937',
      skin: '#f3cfa8', skinShade: '#d4ab81', eyeCol: '#111827', eyeGlint: '#ffffff',
      robe: '#19665c', robeMid: '#248276', robeDark: '#124a43',
      trim: '#e2e8f0', trimHi: '#f8fafc', sleeve: '#1d7368',
      belt: '#e9c46a', boot: '#27272a',
    }, true);

    // 2b) 青衣女剑修门人（苏清秋/白芷柔/叶轻眉等清丽女弟子）
    registerDirectionalHumanoid('disciple_female', {
      outline: '#0b181b', hat: 'ponytail', hair: '#18181b',
      skin: '#fde6d2', skinShade: '#ecc2a0', eyeCol: '#1e293b', eyeGlint: '#a5f3fc', blush: true,
      robe: '#1d7a74', robeMid: '#2ec4b6', robeDark: '#135753',
      trim: '#f8fafc', trimHi: '#ffffff', sleeve: '#5eead4',
      belt: '#e9c46a', jadeBelt: true, boot: '#1e293b',
    }, true);

    // 2c) 太虚仙子·云渺 (银发月白霓裳仙子)
    registerDirectionalHumanoid('fairy', {
      outline: '#161128', hat: 'fairy', hair: '#f1f5f9',
      skin: '#fff1e6', skinShade: '#f2ccb3', eyeCol: '#7c3aed', eyeGlint: '#f5d0fe',
      blush: true, lotusMark: true, ribbon: '#a78bfa',
      robe: '#cbd5e1', robeMid: '#f1f5f9', robeDark: '#94a3b8',
      trim: '#c084fc', trimHi: '#f5d0fe', sleeve: '#e2e8f0',
      belt: '#e9c46a', jadeBelt: true, boot: '#4c1d95',
    });

    // 2d) 旧世机甲女工匠·林霜 (青铜护目镜 + 赛博青金工装)
    registerDirectionalHumanoid('engineer_girl', {
      outline: '#0d1522', hat: 'goggles', hair: '#292524',
      skin: '#fbe0c8', skinShade: '#e0b795', eyeCol: '#0f172a', eyeGlint: '#38f9d7', blush: true,
      robe: '#1e3a5f', robeMid: '#2563eb', robeDark: '#172554',
      trim: '#e9c46a', trimHi: '#fef08a', sleeve: '#334155',
      pauldron: '#e9c46a', belt: '#b45309', jadeBelt: true, boot: '#1c1917',
    });

    // 3) 宗门精锐战兵 (24×32 真四向)
    registerDirectionalHumanoid('soldier', {
      outline: '#1a0a0a', hat: 'helm', hair: '#111827',
      skin: '#f0caa2', skinShade: '#d4a67d', eyeCol: '#111827',
      robe: '#991b1b', robeMid: '#b91c1c', robeDark: '#7f1d1d',
      trim: '#e9c46a', trimHi: '#fef08a', sleeve: '#64748b',
      pauldron: '#e9c46a', belt: '#d97706', boot: '#1e293b',
    }, true);

    // 3a) 玄铁剑修先锋 (24×32 — 重甲盾剑先锋，左手玄铁巨盾 + 右手青钢利剑)
    this.units.vanguard = makeOutlinedSprite(24, 32, '#100c14', (ctx) => {
      // 重铁战盔与朱红盔缨
      px(ctx, 11, 1, 3, 3, '#dc2626');
      px(ctx, 7, 3, 10, 5, '#475569');
      px(ctx, 8, 3, 8, 2, '#94a3b8');
      px(ctx, 7, 6, 10, 1, '#e9c46a');
      // 面甲与双眸
      px(ctx, 8, 7, 8, 6, '#f0caa2');
      px(ctx, 9, 9, 2, 2, '#111827');
      px(ctx, 14, 9, 2, 2, '#111827');
      // 玄铁鳞甲胸膛与金带
      px(ctx, 6, 13, 12, 13, '#334155');
      px(ctx, 7, 14, 10, 10, '#475569');
      px(ctx, 9, 14, 6, 8, '#991b1b');
      px(ctx, 6, 20, 12, 2, '#e9c46a');
      // 左侧厚重玄铁塔盾（包金边+青玉符）
      px(ctx, 1, 13, 7, 14, '#1e293b');
      px(ctx, 2, 14, 5, 12, '#64748b');
      px(ctx, 2, 14, 5, 2, '#e9c46a');
      px(ctx, 3, 18, 3, 4, '#b91c1c');
      px(ctx, 4, 19, 1, 2, '#38f9d7');
      // 右手扬起玄铁长剑
      px(ctx, 18, 15, 3, 6, '#475569');
      px(ctx, 19, 6, 2, 13, '#cbd5e1');
      px(ctx, 20, 6, 1, 12, '#ffffff');
      px(ctx, 18, 17, 4, 2, '#e9c46a');
      // 重甲铁靴
      px(ctx, 7, 26, 4, 4, '#1e293b');
      px(ctx, 13, 26, 4, 4, '#1e293b');
    });

    // 3b) 灵能火枪营 (24×32 — 铁边斗笠帽 + 弹药斜挎带 + 发光灵能长枪)
    this.units.rifleman = makeOutlinedSprite(24, 32, '#0a101a', (ctx) => {
      // 宽檐铜边战笠帽
      px(ctx, 10, 2, 4, 2, '#e9c46a');
      px(ctx, 6, 4, 12, 2, '#334155');
      px(ctx, 3, 6, 18, 2, '#475569');
      px(ctx, 3, 7, 18, 1, '#e9c46a');
      // 面部
      px(ctx, 8, 8, 8, 6, '#f3cfa8');
      px(ctx, 9, 10, 2, 2, '#111827');
      px(ctx, 14, 10, 2, 2, '#111827');
      // 藏青朱边火枪战袍 + 金弹带
      px(ctx, 6, 14, 12, 12, '#1e3a5f');
      px(ctx, 7, 15, 10, 10, '#274c7a');
      pxLine(ctx, 7, 15, 16, 22, '#e9c46a', 2); // 斜挎灵弹带
      px(ctx, 6, 21, 12, 2, '#b91c1c');
      // 横端灵能长火枪（指向右侧）
      px(ctx, 5, 18, 6, 3, '#78350f');  // 木枪托
      px(ctx, 10, 17, 13, 3, '#334155'); // 长枪管
      px(ctx, 11, 17, 11, 1, '#cbd5e1');
      px(ctx, 14, 18, 7, 1, '#38f9d7');  // 灵能蓄电槽
      px(ctx, 22, 17, 1, 2, '#fde047');  // 准星
      // 战靴
      px(ctx, 7, 26, 4, 4, '#1e293b');
      px(ctx, 13, 26, 4, 4, '#1e293b');
    });

    // 3c) 天工破城冲车 (32×32 — 重装覆铁顶攻城车 + 青铜龙首撞锤 + 四铁轮)
    this.units.siege_ram = makeOutlinedSprite(32, 32, '#140d08', (ctx) => {
      // 车棚斜顶防箭铁木装甲
      px(ctx, 4, 5, 19, 4, '#475569');
      px(ctx, 6, 3, 15, 3, '#64748b');
      px(ctx, 7, 3, 13, 1, '#94a3b8');
      px(ctx, 3, 9, 21, 14, '#78350f');
      px(ctx, 5, 10, 17, 12, '#92400e');
      // 车体加固铁条与金铆钉
      px(ctx, 3, 9, 21, 2, '#334155');
      px(ctx, 3, 21, 21, 2, '#334155');
      for (const rx of [6, 12, 18]) {
        px(ctx, rx, 9, 2, 14, '#475569');
        px(ctx, rx, 11, 2, 2, '#e9c46a');
        px(ctx, rx, 18, 2, 2, '#e9c46a');
      }
      // 破城青铜龙首重型撞锤（从右前伸出！）
      px(ctx, 16, 13, 11, 6, '#b45309');
      px(ctx, 16, 14, 10, 2, '#d97706');
      px(ctx, 24, 11, 6, 10, '#e9c46a'); // 鎏金青铜撞头
      px(ctx, 26, 12, 4, 8, '#fef08a');
      px(ctx, 29, 13, 2, 6, '#f97316');  // 破城火药撞尖
      px(ctx, 25, 14, 2, 2, '#ef4444');  // 龙目红光
      // 厚重铁包木战车轮
      for (const wx of [7, 19]) {
        pxEllipse(ctx, wx, 25, 4.5, 4.5, '#1e293b');
        pxEllipse(ctx, wx, 25, 3, 3, '#78350f');
        px(ctx, wx - 1, 24, 2, 2, '#e9c46a');
      }
    });

    // 3c-2) 破城火炮组 (32×32 — v3.5.0 独立重炮组：青铜玄铁重炮身 + 木铁辐条炮轮 + 炮手点火操作剪影！)
    this.units.siege_cannon = makeOutlinedSprite(32, 32, '#12100d', (ctx) => {
      // === 左侧炮手操作剪影（铁盔宗门甲士，俯身持点火药捻） ===
      // 宗门斗笠形铁盔 + 铜顶饰
      px(ctx, 4, 6, 7, 3, '#334155');
      px(ctx, 5, 5, 5, 2, '#64748b');
      px(ctx, 7, 4, 2, 2, '#e9c46a');
      // 面部与深青宗门战甲
      px(ctx, 5, 9, 5, 3, '#f0cba0');
      px(ctx, 8, 10, 1, 1, '#1e293b'); // 侧目
      px(ctx, 4, 12, 7, 9, '#2a4554');
      px(ctx, 5, 13, 5, 6, '#3eb89a'); // 青玉甲衣纹
      px(ctx, 4, 12, 7, 2, '#475569'); // 玄铁护肩
      px(ctx, 4, 17, 7, 2, '#856228'); // 铜扣腰带
      px(ctx, 7, 17, 2, 2, '#e9c46a');
      // 炮手双腿与战靴（稳立于炮尾左侧）
      px(ctx, 4, 21, 3, 6, '#1e293b');
      px(ctx, 8, 21, 3, 6, '#334155');
      px(ctx, 3, 26, 4, 2, '#475569');
      px(ctx, 8, 26, 4, 2, '#475569');
      // 炮手前伸右臂与炽热点火杆（指向炮尾引火孔）
      px(ctx, 10, 13, 4, 2, '#475569');
      px(ctx, 13, 12, 2, 2, '#f0cba0');
      pxLine(ctx, 14, 11, 17, 13, '#b45309', 1);
      px(ctx, 16, 12, 2, 2, '#f97316');
      px(ctx, 17, 12, 1, 1, '#fef08a');

      // === 后方远侧木铁炮轮（营造厚重立体纵深） ===
      pxEllipse(ctx, 22, 23, 4.5, 4.5, '#1e293b');
      pxEllipse(ctx, 22, 23, 3, 3, '#5c3310');

      // === 厚重木质炮架尾梁与加固铁箍 ===
      pxLine(ctx, 10, 24, 21, 18, '#78350f', 4);
      pxLine(ctx, 11, 23, 20, 18, '#a66f41', 2);
      px(ctx, 9, 24, 4, 3, '#334155'); // 尾驻锄铁块
      px(ctx, 16, 18, 7, 4, '#694326');
      px(ctx, 17, 17, 5, 2, '#d4a652'); // 炮耳铜轴托

      // === 青铜玄铁重炮身（微仰朝右，厚重炮尾 + 双道青铜箍 + 灵能点火槽 + 阔口炮膛） ===
      // 炮尾球形尾钮
      px(ctx, 10, 15, 3, 4, '#334155');
      px(ctx, 11, 16, 1, 2, '#94a3b8');
      // 主炮管（粗壮阶梯微仰形）
      px(ctx, 12, 13, 11, 7, '#1e293b');
      px(ctx, 13, 13, 10, 5, '#475569');
      px(ctx, 13, 13, 10, 2, '#94a3b8'); // 金属高光脊
      px(ctx, 21, 11, 9, 7, '#1e293b');
      px(ctx, 21, 12, 8, 5, '#475569');
      px(ctx, 21, 12, 8, 2, '#cbd5e1'); // 前段高光
      // 双道青铜加固炮箍
      px(ctx, 15, 13, 2, 7, '#b45309');
      px(ctx, 15, 13, 2, 3, '#e9c46a');
      px(ctx, 16, 13, 1, 2, '#fef08a');
      px(ctx, 23, 11, 2, 7, '#b45309');
      px(ctx, 23, 11, 2, 3, '#e9c46a');
      px(ctx, 24, 11, 1, 2, '#fef08a');
      // 灵能聚火引槽
      px(ctx, 18, 14, 3, 2, '#14b8a6');
      px(ctx, 19, 14, 2, 1, '#38f9d7');
      // 炮口厚重青铜阔唇与深黑膛口
      px(ctx, 28, 10, 3, 8, '#b45309');
      px(ctx, 28, 10, 2, 4, '#e9c46a');
      px(ctx, 29, 12, 2, 4, '#0f172a');

      // === 前方主木铁辐条炮轮 + 炮旁堆放玄铁炮弹 ===
      pxEllipse(ctx, 18, 24, 5.5, 5.5, '#1e293b');
      pxEllipse(ctx, 18, 24, 4.2, 4.2, '#78350f');
      pxEllipse(ctx, 18, 24, 2.8, 2.8, '#291a0d');
      // 十字轮辐与青铜轮毂
      px(ctx, 17, 20, 2, 8, '#b45309');
      px(ctx, 14, 23, 8, 2, '#b45309');
      px(ctx, 17, 23, 2, 2, '#e9c46a');
      px(ctx, 17, 23, 1, 1, '#fef08a');
      // 炮架下方 3 枚备用重炮铁弹
      px(ctx, 11, 26, 3, 3, '#1e293b');
      px(ctx, 12, 26, 1, 1, '#94a3b8');
      px(ctx, 13, 27, 2, 2, '#334155');
    });

    // 3d) 赛博机甲卫 (28×32 — 鎏金青光重装仙甲 + 双肩等离子炮 + 蓝焰推进靴)
    this.units.mecha_guard = makeOutlinedSprite(28, 32, '#080e1a', (ctx) => {
      // 双肩等离子炮荚
      px(ctx, 3, 5, 5, 6, '#334155'); px(ctx, 4, 4, 3, 2, '#38f9d7');
      px(ctx, 20, 5, 5, 6, '#334155'); px(ctx, 21, 4, 3, 2, '#38f9d7');
      // 机甲金冠战盔 + 青光电子目镜
      px(ctx, 10, 2, 8, 2, '#e9c46a');
      px(ctx, 9, 4, 10, 7, '#1e3a8a');
      px(ctx, 10, 5, 8, 2, '#38bdf8');
      px(ctx, 10, 7, 8, 2, '#0f172a');
      px(ctx, 11, 7, 6, 2, '#38f9d7'); px(ctx, 12, 7, 4, 1, '#ffffff');
      // 宽肩重装甲身躯 + 胸口聚能核
      px(ctx, 4, 11, 20, 13, '#1d4ed8');
      px(ctx, 6, 12, 16, 11, '#2563eb');
      px(ctx, 2, 11, 5, 6, '#e9c46a');  // 左金肩甲
      px(ctx, 21, 11, 5, 6, '#e9c46a'); // 右金肩甲
      px(ctx, 11, 14, 6, 5, '#0f172a');
      px(ctx, 12, 15, 4, 3, '#38f9d7'); px(ctx, 13, 15, 2, 1, '#ffffff');
      px(ctx, 7, 21, 14, 2, '#e9c46a');
      // 双臂灵能重炮手甲
      px(ctx, 2, 17, 4, 7, '#475569'); px(ctx, 2, 22, 4, 2, '#38f9d7');
      px(ctx, 22, 17, 4, 7, '#475569'); px(ctx, 22, 22, 4, 2, '#38f9d7');
      // 推进器战靴
      px(ctx, 8, 24, 5, 6, '#1e293b'); px(ctx, 8, 28, 5, 2, '#38bdf8');
      px(ctx, 15, 24, 5, 6, '#1e293b'); px(ctx, 15, 28, 5, 2, '#38bdf8');
    });

    // 4) 青云游商 NPC (24×32)
    registerDirectionalHumanoid('merchant', {
      outline: '#1c0f08', hat: 'merchant', hair: '#334155',
      skin: '#f6d5b0', skinShade: '#dba97b', eyeCol: '#111827', beard: true,
      robe: '#b4350c', robeMid: '#d9480f', robeDark: '#7c2d12',
      trim: '#e9c46a', trimHi: '#fef08a', sleeve: '#c2410c',
      belt: '#facc15', jadeBelt: true, backpack: true, boot: '#292524',
    });

    // 5) 魔宗劫修 (24×32)
    registerDirectionalHumanoid('raider', {
      outline: '#140707', hat: 'hood_cowl', hair: '#18181b',
      skin: '#d6b496', skinShade: '#b58d6b', eyeCol: '#f97316', eyeGlint: '#fef08a',
      scarf: '#dc2626', robe: '#27272a', robeMid: '#3f3f46', robeDark: '#18181b',
      trim: '#b91c1c', trimHi: '#ef4444', sleeve: '#27272a',
      pauldron: '#ea580c', belt: '#991b1b', boot: '#18181b',
    });

    // 6) 腐化魔尸 (24×32 — 腐绿皮肤 + 血迹破袍 + 前伸魔爪)
    this.units.zombie = makeOutlinedSprite(24, 32, '#0c140b', (ctx) => {
      px(ctx, 7, 5, 10, 3, '#1f2920');
      px(ctx, 7, 7, 10, 7, '#7ca365');
      px(ctx, 8, 12, 8, 2, '#5e804b');
      px(ctx, 8, 9, 2, 2, '#fde047'); // 诡异黄眼
      px(ctx, 14, 9, 2, 2, '#fde047');
      px(ctx, 10, 12, 4, 1, '#991b1b'); // 血口
      // 破烂官袍/废土服
      px(ctx, 6, 14, 12, 12, '#3d4f3a');
      px(ctx, 7, 15, 10, 10, '#4b5563');
      px(ctx, 10, 16, 4, 5, '#991b1b'); // 胸口血污
      // 前伸枯爪双臂
      px(ctx, 2, 15, 5, 3, '#4b5563'); px(ctx, 1, 16, 3, 2, '#7ca365');
      px(ctx, 17, 15, 5, 3, '#4b5563'); px(ctx, 20, 16, 3, 2, '#7ca365');
      px(ctx, 7, 26, 4, 4, '#2d3748');
      px(ctx, 13, 26, 4, 4, '#2d3748');
    });

    // 7) 血月疾行尸 (24×32 — 血红狂暴奔袭体态)
    this.units.runner_zombie = makeOutlinedSprite(24, 32, '#1c0606', (ctx) => {
      px(ctx, 8, 4, 10, 3, '#2a1010');
      px(ctx, 8, 6, 10, 7, '#8da878');
      px(ctx, 9, 8, 2, 2, '#ff1e1e');
      px(ctx, 15, 8, 2, 2, '#ff1e1e');
      px(ctx, 11, 11, 4, 2, '#991b1b');
      px(ctx, 6, 13, 12, 11, '#881337');
      px(ctx, 8, 14, 8, 9, '#be123c');
      // 狂暴飞抓
      pxLine(ctx, 7, 15, 2, 19, '#dc2626', 3);
      pxLine(ctx, 17, 15, 21, 19, '#dc2626', 3);
      pxLine(ctx, 9, 24, 5, 29, '#3f1d1d', 3);
      pxLine(ctx, 15, 24, 19, 29, '#3f1d1d', 3);
    });

    // 8) 虚空影魔 (24×32 — 飘逸幽影烟雾斗篷 + 绯红鬼眼)
    this.units.shadow_fiend = makeOutlinedSprite(24, 32, '#06020d', (ctx) => {
      pxEllipse(ctx, 12, 9, 7, 7, '#3b1c6b');
      pxEllipse(ctx, 12, 10, 5.5, 5.5, '#170b2b');
      // 霓虹猩红狭眼
      px(ctx, 8, 9, 3, 2, '#ff2e63'); px(ctx, 9, 9, 1, 1, '#ffe4e6');
      px(ctx, 13, 9, 3, 2, '#ff2e63'); px(ctx, 14, 9, 1, 1, '#ffe4e6');
      // 飘荡幽冥披风与触须
      px(ctx, 5, 13, 14, 10, '#231042');
      px(ctx, 7, 14, 10, 9, '#140826');
      px(ctx, 5, 23, 3, 5, '#3b1c6b');
      px(ctx, 10, 23, 4, 7, '#2e1065');
      px(ctx, 16, 23, 3, 5, '#3b1c6b');
      px(ctx, 11, 29, 2, 2, '#a855f7');
    });

    // 9) 地脉玄晶傀儡 (24×32 — 魁梧石甲 + 发光青晶双肩与胸核)
    this.units.cave_golem = makeOutlinedSprite(24, 32, '#090e18', (ctx) => {
      // 头部石盔与双青眸
      px(ctx, 7, 3, 10, 7, '#64748b');
      px(ctx, 8, 4, 8, 5, '#94a3b8');
      px(ctx, 9, 6, 2, 2, '#38f9d7');
      px(ctx, 13, 6, 2, 2, '#38f9d7');
      // 巨型石肩与突出晶簇
      px(ctx, 2, 9, 20, 13, '#475569');
      px(ctx, 4, 10, 16, 11, '#64748b');
      px(ctx, 2, 6, 4, 5, '#38f9d7'); px(ctx, 3, 6, 2, 2, '#ffffff');
      px(ctx, 18, 6, 4, 5, '#38f9d7'); px(ctx, 19, 6, 2, 2, '#ffffff');
      // 胸口灵晶核
      px(ctx, 9, 13, 6, 5, '#0f172a');
      px(ctx, 10, 14, 4, 3, '#38f9d7');
      px(ctx, 11, 14, 2, 1, '#ffffff');
      // 重石双拳与双腿
      px(ctx, 1, 15, 4, 8, '#334155');
      px(ctx, 19, 15, 4, 8, '#334155');
      px(ctx, 6, 22, 5, 8, '#334155');
      px(ctx, 13, 22, 5, 8, '#334155');
    });

    // =========================================================================
    // HD 32×32 山海六大灵兽 (每只均具高分辨率辨识度与光影！)
    // =========================================================================

    // 10) 九色灵鹿 (32×32 — 枝繁鎏金鹿角 + 仙气青白灵躯 + 九色飘尾)
    this.units.spirit_stag = makeOutlinedSprite(32, 32, '#0a1822', (ctx) => {
      // 鎏金分叉鹿角
      pxLine(ctx, 21, 9, 17, 2, '#e9c46a', 2);
      pxLine(ctx, 23, 9, 27, 2, '#e9c46a', 2);
      pxLine(ctx, 19, 5, 14, 4, '#fef08a', 1);
      pxLine(ctx, 25, 5, 29, 4, '#fef08a', 1);
      // 优雅脖颈与鹿首（温润瓷青灵玉色，收敛高饱和电青！）
      px(ctx, 19, 10, 6, 9, '#8bcad0');
      px(ctx, 21, 9, 7, 5, '#b8e0e4');
      px(ctx, 24, 10, 2, 2, '#13202c'); // 灵眸
      px(ctx, 27, 11, 2, 2, '#e4f2f4');
      // 灵鹿修长身躯与珍珠斑纹
      pxEllipse(ctx, 15, 18, 9, 4.5, '#68aeb8');
      pxEllipse(ctx, 15, 17, 8, 3.5, '#91ccd2');
      px(ctx, 12, 16, 2, 2, '#f4f8f8');
      px(ctx, 16, 17, 2, 2, '#e8f4f4');
      // 九色飘逸灵尾（柔樱 / 琥珀 / 青玉，和谐高雅）
      px(ctx, 3, 14, 5, 3, '#d98f9e');
      px(ctx, 2, 16, 4, 2, '#e5c16c');
      px(ctx, 4, 18, 4, 2, '#6fc2b4');
      // 四条纤细灵腿与金蹄
      for (const lx of [8, 12, 18, 22]) {
        px(ctx, lx, 21, 2, 7, '#89c4ca');
        px(ctx, lx, 27, 2, 2, '#d8b464');
      }
    });

    // 11) 玄铁蛮牛 (32×32 — 巨型弯月银钢角 + 铁甲背脊 + 烈焰怒目)
    this.units.armored_ox = makeOutlinedSprite(32, 32, '#0c1016', (ctx) => {
      // 弯月银钢双角
      pxLine(ctx, 23, 10, 19, 4, '#e2e8f0', 2);
      pxLine(ctx, 27, 10, 30, 4, '#e2e8f0', 2);
      // 魁梧玄铁战躯
      pxEllipse(ctx, 14, 17, 10, 7, '#475569');
      pxEllipse(ctx, 14, 15, 9, 5.5, '#64748b');
      // 背部玄铁护甲与金铆钉
      px(ctx, 8, 10, 12, 5, '#334155');
      px(ctx, 9, 10, 10, 2, '#94a3b8');
      px(ctx, 10, 11, 2, 2, '#e9c46a');
      px(ctx, 16, 11, 2, 2, '#e9c46a');
      // 霸气牛头 + 烈焰眼 + 金鼻环
      px(ctx, 20, 10, 9, 9, '#475569');
      px(ctx, 21, 11, 7, 6, '#64748b');
      px(ctx, 25, 13, 2, 2, '#f97316');
      px(ctx, 26, 13, 1, 1, '#fef08a');
      px(ctx, 26, 18, 3, 2, '#e9c46a'); // 金鼻环
      // 粗壮四肢
      for (const lx of [7, 11, 17, 21]) {
        px(ctx, lx, 22, 3, 6, '#334155');
        px(ctx, lx, 27, 3, 2, '#1e293b');
      }
    });

    // 12) 雷霆白虎 (32×32 — 清晰墨黑虎纹 + 雷电金鬃 + 蓝电双眸)
    this.units.thunder_tiger = makeOutlinedSprite(32, 32, '#120f17', (ctx) => {
      // 翘起电尾
      pxLine(ctx, 6, 16, 2, 10, '#fef3c7', 2);
      px(ctx, 1, 8, 3, 3, '#38bdf8');
      px(ctx, 2, 9, 1, 1, '#ffffff');
      // 矫健白虎身躯
      pxEllipse(ctx, 15, 18, 9.5, 5, '#fde68a');
      pxEllipse(ctx, 15, 17, 9, 4.5, '#fef9c3');
      // 鲜明墨黑虎纹
      for (const sx of [9, 13, 17]) {
        px(ctx, sx, 13, 2, 6, '#1e293b');
        px(ctx, sx + 1, 18, 2, 3, '#334155');
      }
      // 雷电金鬃与猛虎头
      pxEllipse(ctx, 22, 13, 5.5, 5, '#facc15');
      px(ctx, 21, 9, 7, 7, '#fef3c7');
      px(ctx, 21, 7, 2, 2, '#1e293b'); // 虎耳
      px(ctx, 26, 7, 2, 2, '#1e293b');
      px(ctx, 23, 10, 3, 1, '#1e293b'); // 王字额纹
      px(ctx, 25, 12, 2, 2, '#38bdf8'); // 雷电蓝眸
      px(ctx, 26, 12, 1, 1, '#ffffff');
      // 强健虎爪四足
      for (const lx of [8, 12, 19, 23]) {
        px(ctx, lx, 21, 3, 7, '#fef3c7');
        px(ctx, lx, 26, 3, 2, '#1e293b');
      }
    });

    // 13) 青鸾灵鹤 (32×32 — 凌空展开青碧羽翼 + 朱冠金喙 + 飘逸金尾)
    this.units.azure_phoenix = makeOutlinedSprite(32, 32, '#07181c', (ctx) => {
      // 宽阔展开的双层青翠仙翼
      pxEllipse(ctx, 7, 13, 6.5, 4, '#0d9488');
      pxEllipse(ctx, 7, 12, 5.5, 3, '#2ec4b6');
      px(ctx, 2, 10, 7, 2, '#38f9d7');
      px(ctx, 3, 9, 4, 1, '#a5f3fc');
      pxEllipse(ctx, 25, 13, 6.5, 4, '#0d9488');
      pxEllipse(ctx, 25, 12, 5.5, 3, '#2ec4b6');
      px(ctx, 23, 10, 7, 2, '#38f9d7');
      px(ctx, 25, 9, 4, 1, '#a5f3fc');
      // 优雅凤躯与头部
      pxEllipse(ctx, 16, 15, 5, 6, '#14b8a6');
      pxEllipse(ctx, 16, 14, 3.5, 4.5, '#38f9d7');
      pxEllipse(ctx, 16, 7, 4, 3.5, '#2ec4b6');
      px(ctx, 14, 3, 4, 2, '#f43f5e'); // 朱红凤冠
      px(ctx, 19, 7, 4, 2, '#facc15'); // 金喙
      px(ctx, 17, 6, 2, 2, '#0f172a');
      // 三道飘逸金红尾羽
      pxLine(ctx, 16, 20, 10, 29, '#facc15', 2);
      pxLine(ctx, 16, 20, 16, 30, '#f43f5e', 2);
      pxLine(ctx, 16, 20, 22, 29, '#facc15', 2);
      px(ctx, 15, 29, 2, 2, '#fef08a');
    });

    // 14) 玄武岩龟 (32×32 — 穹顶六角符文龟甲 + 绕尾灵蛇)
    this.units.xuanwu = makeOutlinedSprite(32, 32, '#081410', (ctx) => {
      // 盘踞龟尾的青银灵蛇
      pxLine(ctx, 6, 20, 3, 13, '#94a3b8', 2);
      px(ctx, 2, 10, 4, 3, '#cbd5e1');
      px(ctx, 3, 11, 1, 1, '#ef4444');
      // 厚重穹顶青玉龟甲
      pxEllipse(ctx, 15, 16, 10, 8, '#1b4332');
      pxEllipse(ctx, 15, 15, 9, 7, '#2d6a4f');
      // 六角青铜甲纹与发光八卦符
      px(ctx, 10, 11, 10, 2, '#e9c46a');
      px(ctx, 8, 17, 14, 2, '#143326');
      pxEllipse(ctx, 15, 15, 4, 3, '#0f172a');
      pxEllipse(ctx, 15, 15, 2.5, 2, '#38f9d7');
      px(ctx, 14, 14, 2, 1, '#ffffff');
      // 龙首龟头
      px(ctx, 23, 16, 7, 6, '#52b788');
      px(ctx, 24, 17, 5, 4, '#74c69d');
      px(ctx, 27, 17, 2, 2, '#facc15');
      // 稳健四柱腿
      for (const lx of [7, 12, 18, 22]) {
        px(ctx, lx, 22, 4, 6, '#475569');
        px(ctx, lx, 26, 4, 2, '#94a3b8');
      }
    });

    // 15) 机甲麒麟 (32×32 — 鎏金赛博战甲 + 青光能量鬃鳍 + 蓝焰喷射蹄)
    this.units.mecha_qilin = makeOutlinedSprite(32, 32, '#120e06', (ctx) => {
      // 赛博能量双角与青光鬃鳍
      pxLine(ctx, 22, 8, 19, 2, '#38f9d7', 2);
      pxLine(ctx, 25, 8, 28, 2, '#38f9d7', 2);
      px(ctx, 3, 12, 6, 3, '#38f9d7');
      px(ctx, 2, 14, 4, 2, '#a5f3fc');
      // 鎏金机甲躯干与能量导槽
      pxEllipse(ctx, 15, 17, 9.5, 5.5, '#b45309');
      pxEllipse(ctx, 15, 16, 8.5, 4.5, '#e9c46a');
      px(ctx, 9, 15, 12, 2, '#38f9d7');
      px(ctx, 13, 12, 5, 3, '#fef08a');
      // 威武机甲麒麟首 + 猩红电子目镜
      px(ctx, 20, 8, 9, 8, '#e9c46a');
      px(ctx, 21, 9, 7, 5, '#fef08a');
      px(ctx, 24, 10, 4, 2, '#ef4444');
      px(ctx, 25, 10, 2, 1, '#ffffff');
      // 机械四足与喷射等离子蓝焰
      for (const lx of [8, 12, 18, 22]) {
        px(ctx, lx, 21, 3, 6, '#e9c46a');
        px(ctx, lx, 25, 3, 2, '#38f9d7');
        px(ctx, lx + 1, 27, 2, 2, '#38bdf8');
      }
    });

    // =========================================================================
    // HD 48×48 史诗 Boss 像素精灵
    // =========================================================================

    // 16) 【Boss】青铜古煞王 (48×48)
    this.units.boss_bronze = makeOutlinedSprite(48, 48, '#060f12', (ctx) => {
      // 巨型鎏金青铜双角
      pxLine(ctx, 11, 12, 5, 2, '#e9c46a', 4);
      pxLine(ctx, 36, 12, 41, 2, '#e9c46a', 4);
      pxLine(ctx, 10, 10, 6, 3, '#fef08a', 2);
      pxLine(ctx, 36, 10, 40, 3, '#fef08a', 2);
      // 饕餮兽面巨首
      px(ctx, 12, 7, 24, 14, '#134e4a');
      px(ctx, 14, 9, 20, 10, '#1f6f68');
      px(ctx, 16, 4, 16, 4, '#e9c46a');
      px(ctx, 21, 2, 6, 3, '#fef08a');
      // 猩红魔眼与白玉獠牙
      px(ctx, 16, 11, 6, 4, '#ff2e63'); px(ctx, 18, 12, 2, 2, '#ffffff');
      px(ctx, 26, 11, 6, 4, '#ff2e63'); px(ctx, 28, 12, 2, 2, '#ffffff');
      px(ctx, 18, 17, 3, 4, '#f8fafc');
      px(ctx, 27, 17, 3, 4, '#f8fafc');
      // 魁梧青铜战甲躯干与悬浮双臂
      px(ctx, 10, 21, 28, 19, '#11423e');
      px(ctx, 12, 23, 24, 15, '#1f6f68');
      px(ctx, 2, 19, 8, 18, '#2ec4b6');
      px(ctx, 38, 19, 8, 18, '#2ec4b6');
      px(ctx, 2, 19, 8, 4, '#e9c46a');
      px(ctx, 38, 19, 8, 4, '#e9c46a');
      // 胸口血煞聚能核心
      pxEllipse(ctx, 24, 29, 6.5, 5.5, '#0f172a');
      pxEllipse(ctx, 24, 29, 4.5, 4, '#ff4d6d');
      pxEllipse(ctx, 24, 28, 2.5, 2, '#fff0f3');
      // 战裙与双足
      px(ctx, 12, 40, 8, 6, '#134e4a');
      px(ctx, 28, 40, 8, 6, '#134e4a');
      px(ctx, 12, 43, 8, 2, '#e9c46a');
      px(ctx, 28, 43, 8, 2, '#e9c46a');
    });

    // 17) 【Boss】昆仑独眼妖王 (48×48)
    this.units.boss_deerclops = makeOutlinedSprite(48, 48, '#0a1220', (ctx) => {
      // 巨型分叉寒冰鹿角
      pxLine(ctx, 14, 10, 4, 2, '#7dd3fc', 3);
      pxLine(ctx, 9, 6, 12, 1, '#e0f2fe', 2);
      pxLine(ctx, 34, 10, 43, 2, '#7dd3fc', 3);
      pxLine(ctx, 38, 6, 35, 1, '#e0f2fe', 2);
      // 狰狞雪兽巨首与独眼寒芒
      pxEllipse(ctx, 24, 13, 10, 7.5, '#94a3b8');
      pxEllipse(ctx, 24, 12, 8.5, 6, '#e2e8f0');
      pxEllipse(ctx, 24, 13, 5.5, 4, '#0f172a');
      pxEllipse(ctx, 24, 13, 4, 3, '#38bdf8');
      px(ctx, 22, 12, 4, 2, '#ffffff');
      // 魁梧雪怪毛躯与寒冰肋骨
      pxEllipse(ctx, 24, 29, 15, 11, '#94a3b8');
      pxEllipse(ctx, 24, 28, 12.5, 9.5, '#cbd5e1');
      for (const ry of [24, 28, 32]) {
        px(ctx, 16, ry, 16, 2, '#38bdf8');
        px(ctx, 18, ry, 12, 1, '#bae6fd');
      }
      // 冰晶巨臂与利爪
      px(ctx, 2, 20, 8, 19, '#64748b');
      px(ctx, 38, 20, 8, 19, '#64748b');
      px(ctx, 2, 37, 8, 5, '#38bdf8');
      px(ctx, 38, 37, 8, 5, '#38bdf8');
      px(ctx, 12, 39, 8, 7, '#64748b');
      px(ctx, 28, 39, 8, 7, '#64748b');
    });

    // 18) 【城主】宗门镇守大将 (48×48)
    this.units.boss_lord = makeOutlinedSprite(48, 48, '#140606', (ctx) => {
      // 凤翅金冠双长翎与朱红战缨
      pxLine(ctx, 16, 9, 7, 1, '#facc15', 3);
      pxLine(ctx, 32, 9, 40, 1, '#facc15', 3);
      px(ctx, 20, 1, 8, 5, '#ef4444');
      // 玄铁战盔与金目镜
      px(ctx, 14, 6, 20, 12, '#334155');
      px(ctx, 16, 6, 16, 4, '#e9c46a');
      px(ctx, 16, 12, 16, 4, '#0f172a');
      px(ctx, 18, 13, 4, 2, '#facc15');
      px(ctx, 26, 13, 4, 2, '#facc15');
      // 宽幅烈红大将披风
      px(ctx, 4, 18, 40, 23, '#7f1d1d');
      px(ctx, 6, 19, 36, 20, '#991b1b');
      // 鎏金胸甲 + 护心镜 + 虎头肩甲
      px(ctx, 12, 18, 24, 20, '#1e293b');
      px(ctx, 14, 20, 20, 16, '#b45309');
      px(ctx, 16, 21, 16, 11, '#e9c46a');
      pxEllipse(ctx, 24, 26, 4.5, 4, '#dc2626');
      px(ctx, 22, 25, 4, 2, '#fde047');
      px(ctx, 6, 18, 8, 8, '#e9c46a');
      px(ctx, 34, 18, 8, 8, '#e9c46a');
      px(ctx, 14, 38, 8, 8, '#1e293b');
      px(ctx, 26, 38, 8, 8, '#1e293b');
    });

    // 19) 【地宫古主】地脉玄晶古龙王 (48×48 盘踞寒晶东方苍龙 + 霜青晶脊 + 龙珠!)
    this.units.boss_crystal_dragon = makeOutlinedSprite(48, 48, '#060d1a', (ctx) => {
      // 后段盘踞沧青寒晶龙躯（优雅 S 形盘绕）
      pxEllipse(ctx, 26, 36, 16, 8, '#0c4a6e');
      pxEllipse(ctx, 26, 34, 14, 6, '#0284c7');
      pxEllipse(ctx, 25, 33, 11, 3.5, '#38bdf8');
      // 龙尾扫向右侧 + 冰晶尾鳍
      pxLine(ctx, 36, 35, 44, 26, '#0284c7', 4);
      pxLine(ctx, 41, 26, 45, 19, '#7dd3fc', 3);
      px(ctx, 43, 17, 3, 4, '#e0f2fe');
      // 中段昂起龙颈与龙腹金鳞
      pxEllipse(ctx, 14, 26, 7, 10, '#0369a1');
      pxEllipse(ctx, 15, 25, 5, 8, '#0ea5e9');
      for (let y = 21; y <= 33; y += 3) {
        px(ctx, 14, y, 5, 2, '#bae6fd'); // 晶莹腹甲横纹
      }
      // 锯齿状冰晶背棘（璀璨青白水晶棱）
      for (const [sx, sy] of [[6, 20], [5, 26], [8, 32], [20, 27], [30, 28], [39, 30]]) {
        px(ctx, sx, sy, 4, 4, '#38f9d7');
        px(ctx, sx + 1, sy, 2, 2, '#ffffff');
      }
      // 威严东方神龙首（宽吻、晶鳞、金色鹿角、飘逸龙须）
      pxEllipse(ctx, 23, 13, 10, 7, '#0284c7');
      pxEllipse(ctx, 24, 11, 8, 5, '#38bdf8');
      px(ctx, 28, 12, 9, 6, '#0ea5e9'); // 龙吻前探
      px(ctx, 30, 13, 6, 2, '#7dd3fc');
      px(ctx, 30, 17, 6, 2, '#ffffff'); // 獠牙晶齿
      // 分叉玄金寒玉龙角
      pxLine(ctx, 17, 8, 10, 2, '#e9c46a', 3);
      pxLine(ctx, 13, 5, 15, 1, '#fef08a', 2);
      pxLine(ctx, 24, 7, 21, 1, '#e9c46a', 3);
      pxLine(ctx, 22, 4, 26, 1, '#fef08a', 2);
      // 炽金龙目与青玉飘须
      px(ctx, 24, 11, 4, 3, '#090e16');
      px(ctx, 25, 11, 3, 2, '#facc15');
      px(ctx, 26, 11, 1, 1, '#ffffff');
      pxLine(ctx, 35, 16, 42, 14, '#a5f3fc', 1);
      pxLine(ctx, 34, 18, 40, 22, '#38f9d7', 1);
      // 双前爪合抱璀璨地脉龙珠
      px(ctx, 19, 25, 5, 5, '#7dd3fc');
      px(ctx, 29, 25, 5, 5, '#7dd3fc');
      pxEllipse(ctx, 26, 25, 4.5, 4.5, '#facc15');
      pxEllipse(ctx, 26, 25, 3, 3, '#38f9d7');
      px(ctx, 25, 23, 2, 2, '#ffffff');
    });

    // 20) 【诸天主宰】虚空星穹帝君 (48×48 紫金多重星环天道法身 + 星辰权杖 + 虚空奇点!)
    this.units.boss_cosmic_deity = makeOutlinedSprite(48, 48, '#090516', (ctx) => {
      // 外层神圣多重鎏金浑天星环
      pxRing(ctx, 24, 21, 21, 19, 18.5, 16.5, '#d97706');
      pxRing(ctx, 24, 21, 20, 18, 18.8, 16.8, '#fde047');
      pxRing(ctx, 24, 21, 15, 13.5, 13.2, 11.8, '#a855f7');
      // 星环四象亮星节点
      for (const [nx, ny] of [[24, 2], [4, 21], [44, 21], [24, 40]]) {
        px(ctx, nx - 1, ny - 1, 3, 3, '#38f9d7');
        px(ctx, nx, ny, 1, 1, '#ffffff');
      }
      // 凌空虚空紫金帝袍（星海长摆 + 金丝星纹）
      px(ctx, 14, 19, 20, 22, '#1e1b4b');
      px(ctx, 16, 20, 16, 20, '#3b0764');
      px(ctx, 19, 20, 10, 18, '#6d28d9');
      px(ctx, 22, 19, 4, 22, '#facc15'); // 帝袍鎏金中带
      px(ctx, 12, 37, 24, 5, '#312e81'); // 漂浮星云下摆
      px(ctx, 15, 39, 18, 2, '#38f9d7');
      // 广袖翻飞
      px(ctx, 7, 21, 9, 9, '#4c1d95');
      px(ctx, 32, 21, 9, 9, '#4c1d95');
      px(ctx, 7, 28, 9, 2, '#e9c46a');
      px(ctx, 32, 28, 9, 2, '#e9c46a');
      // 帝君星冠神面（三目星瞳 + 天道光冕）
      pxEllipse(ctx, 24, 13, 6, 6, '#e0e7ff');
      px(ctx, 19, 5, 10, 5, '#facc15');
      px(ctx, 21, 3, 6, 3, '#fef08a');
      px(ctx, 23, 2, 2, 3, '#38f9d7');
      px(ctx, 20, 13, 3, 2, '#38f9d7'); // 左星目
      px(ctx, 25, 13, 3, 2, '#38f9d7'); // 右星目
      px(ctx, 23, 10, 2, 2, '#facc15'); // 眉心天眼
      // 左手虚空紫炎奇点球 / 右手鎏金降维权杖
      pxEllipse(ctx, 8, 20, 4, 4, '#a855f7');
      px(ctx, 7, 19, 2, 2, '#ffffff');
      pxLine(ctx, 40, 10, 40, 34, '#facc15', 2);
      pxEllipse(ctx, 40, 10, 3.5, 3.5, '#38f9d7');
      px(ctx, 39, 9, 2, 2, '#ffffff');
    });

    // 21) 天工灵能物流无人机 (16×16 × 2帧旋转青光旋翼)
    for (let f = 0; f < 2; f++) {
      this.units[`drone_${f}`] = makeOutlinedSprite(16, 16, '#07131c', (ctx) => {
        // 四向青玉能量旋翼（两帧交替旋转残影）
        const rotW = f === 0 ? 5 : 3;
        const rotOff = f === 0 ? 0 : 1;
        px(ctx, 1 + rotOff, 3, rotW, 2, '#38f9d7');
        px(ctx, 10 + rotOff, 3, rotW, 2, '#38f9d7');
        px(ctx, 2, 4, 12, 2, '#475569'); // 机臂横梁
        // 鎏金青铜八角无人机身
        px(ctx, 4, 5, 8, 6, '#b45309');
        px(ctx, 5, 6, 6, 4, '#e9c46a');
        // 中央青白灵枢导航眼
        px(ctx, 6, 7, 4, 2, '#0ea5e9');
        px(ctx, 7, 7, 2, 2, '#ffffff');
        // 底部货物抓取双爪与微光喷口
        px(ctx, 5, 11, 2, 3, '#334155');
        px(ctx, 9, 11, 2, 3, '#334155');
        px(ctx, 7, 11, 2, 2, f === 0 ? '#38f9d7' : '#facc15');
      });
    }
    this.units.drone = this.units.drone_0;

    // 22) 六大势力地面攻城专属 48×48 Boss 精灵（彻底告别外观雷同！）
    // 22a) 玄天剑宗·剑尊独孤凌霄 (boss_siege_sword — 银白霜青剑仙道袍 + 背负寒霜重剑)
    this.units.boss_siege_sword = makeOutlinedSprite(48, 48, '#071320', (ctx) => {
      // 背负斜跨巨型寒霜灵剑
      pxLine(ctx, 38, 4, 10, 38, '#0ea5e9', 4);
      pxLine(ctx, 38, 4, 11, 37, '#bae6fd', 2);
      pxLine(ctx, 38, 4, 12, 36, '#ffffff', 1);
      px(ctx, 34, 4, 7, 3, '#e9c46a'); // 剑格金饰
      // 银白高冠与飘逸剑仙长发
      px(ctx, 20, 2, 8, 5, '#cbd5e1');
      px(ctx, 22, 1, 4, 3, '#38f9d7');
      px(ctx, 15, 6, 18, 12, '#e2e8f0');
      px(ctx, 18, 9, 12, 8, '#fde8d7'); // 冷峻剑眉面容
      px(ctx, 19, 12, 3, 2, '#0284c7'); // 寒霜双眸
      px(ctx, 26, 12, 3, 2, '#0284c7');
      px(ctx, 23, 9, 2, 2, '#38f9d7');  // 额间剑印
      // 广袖银白青边道袍 + 冰蓝内襟
      px(ctx, 6, 18, 36, 22, '#0c4a6e');
      px(ctx, 9, 19, 30, 20, '#e2e8f0');
      px(ctx, 11, 20, 26, 18, '#f8fafc');
      px(ctx, 19, 19, 10, 20, '#0284c7');
      px(ctx, 22, 19, 4, 20, '#38f9d7'); // 青玉仙带
      px(ctx, 14, 28, 20, 3, '#e9c46a'); // 鎏金束腰
      px(ctx, 6, 28, 9, 3, '#38bdf8');
      px(ctx, 33, 28, 9, 3, '#38bdf8');
      px(ctx, 14, 39, 7, 7, '#1e3a5f');
      px(ctx, 27, 39, 7, 7, '#1e3a5f');
    });

    // 22b) 墨家机关盟·天工巨像王 (boss_siege_mojia — 青铜鎏金蒸汽机甲巨人 + 灵枢独眼)
    this.units.boss_siege_mojia = makeOutlinedSprite(48, 48, '#140d06', (ctx) => {
      // 青铜拱顶机甲巨盔 + 避雷天线
      px(ctx, 23, 1, 2, 6, '#38bdf8');
      px(ctx, 22, 1, 4, 2, '#e0f2fe');
      pxEllipse(ctx, 24, 12, 10, 8, '#92400e');
      pxEllipse(ctx, 24, 11, 8, 6, '#b45309');
      px(ctx, 17, 10, 14, 5, '#0f172a');
      pxEllipse(ctx, 24, 12, 4, 2.5, '#38f9d7'); // 独眼机关光学核心
      px(ctx, 23, 11, 2, 2, '#ffffff');
      // 巨型黄铜铆钉肩甲与活塞重臂
      px(ctx, 3, 16, 11, 14, '#b45309');
      px(ctx, 4, 17, 9, 10, '#d97706');
      px(ctx, 34, 16, 11, 14, '#b45309');
      px(ctx, 35, 17, 9, 10, '#d97706');
      px(ctx, 4, 30, 8, 9, '#475569'); // 左机械巨拳
      px(ctx, 36, 30, 8, 9, '#475569'); // 右机械巨拳
      px(ctx, 5, 36, 6, 3, '#38bdf8');
      px(ctx, 37, 36, 6, 3, '#38bdf8');
      // 厚重青铜熔炉胸甲 + 鎏金齿轮胸徽
      px(ctx, 12, 18, 24, 20, '#78350f');
      px(ctx, 14, 19, 20, 17, '#b45309');
      pxRing(ctx, 24, 27, 6.5, 6.5, 4, 4, '#facc15');
      pxEllipse(ctx, 24, 27, 3.5, 3.5, '#38bdf8');
      px(ctx, 23, 26, 2, 2, '#ffffff');
      // 粗壮青铜液压双腿
      px(ctx, 13, 38, 9, 8, '#78350f');
      px(ctx, 26, 38, 9, 8, '#78350f');
      px(ctx, 14, 42, 7, 3, '#e9c46a');
      px(ctx, 27, 42, 7, 3, '#e9c46a');
    });

    // 22c) 赤炎财团·重炮督军霍铁山 (boss_siege_corp — 熔岩暗钢外骨骼 + 双肩暗金重炮 + 橘红反应炉核心)
    this.units.boss_siege_corp = makeOutlinedSprite(48, 48, '#160706', (ctx) => {
      // 炽焰熔岩披风底层
      px(ctx, 4, 18, 40, 24, '#7f1d1d');
      px(ctx, 6, 22, 36, 19, '#b91c1c');
      px(ctx, 7, 35, 34, 6, '#ea580c');
      px(ctx, 10, 38, 28, 3, '#facc15');
      // 双肩暗金重型破城炮管（醒目直指前方）
      for (const sx of [2, 36]) {
        px(ctx, sx, 8, 10, 14, '#1e293b');
        px(ctx, sx + 1, 9, 8, 11, '#475569');
        px(ctx, sx, 11, 10, 3, '#d97706'); // 暗金炮箍
        px(ctx, sx + 2, 7, 6, 3, '#f97316'); // 炮口炽热余温
        px(ctx, sx + 3, 7, 4, 2, '#fef08a');
      }
      // 赛博督军战盔与炽红电子目镜
      px(ctx, 15, 7, 18, 11, '#1e293b');
      px(ctx, 17, 7, 14, 3, '#b91c1c');
      px(ctx, 17, 12, 14, 4, '#090e16');
      px(ctx, 18, 13, 12, 2, '#f97316');
      px(ctx, 21, 13, 6, 1, '#fef08a');
      // 黑钢重甲 + 胸口橘红反应炉脉动核心
      px(ctx, 12, 18, 24, 20, '#0f172a');
      px(ctx, 14, 19, 20, 17, '#334155');
      px(ctx, 14, 19, 20, 2, '#d97706');
      pxRing(ctx, 24, 27, 6, 5.5, 4, 3.5, '#e9c46a');
      pxEllipse(ctx, 24, 27, 4, 3.5, '#ea580c');
      pxEllipse(ctx, 24, 27, 2.5, 2, '#fde047');
      px(ctx, 23, 26, 2, 1, '#ffffff');
      // 暗钢动力战靴
      px(ctx, 13, 38, 8, 8, '#1e293b');
      px(ctx, 27, 38, 8, 8, '#1e293b');
      px(ctx, 14, 43, 6, 2, '#f97316');
      px(ctx, 28, 43, 6, 2, '#f97316');
    });

    // 22d) 白骨魔尸教·尸皇冥骨老祖 (boss_siege_undead — 暗紫白骨皇冠 + 幽绿鬼火骷髅面 + 残破紫黑尸袍)
    this.units.boss_siege_undead = makeOutlinedSprite(48, 48, '#0c0416', (ctx) => {
      // 暗紫白骨尖刺王冠
      px(ctx, 15, 4, 3, 7, '#e2e8f0');
      px(ctx, 22, 1, 4, 9, '#f8fafc');
      px(ctx, 30, 4, 3, 7, '#e2e8f0');
      px(ctx, 14, 8, 20, 3, '#581c87');
      px(ctx, 23, 3, 2, 3, '#a855f7');
      // 惨白骷髅帝面 + 幽绿鬼火眼瞳
      pxEllipse(ctx, 24, 14, 7, 6, '#e2e8f0');
      px(ctx, 19, 13, 4, 3, '#090e16');
      px(ctx, 25, 13, 4, 3, '#090e16');
      px(ctx, 20, 14, 2, 2, '#4ade80');
      px(ctx, 26, 14, 2, 2, '#4ade80');
      px(ctx, 21, 18, 6, 2, '#94a3b8');
      // 残破紫黑冥袍 + 白骨肋甲
      px(ctx, 6, 20, 36, 23, '#1e1030');
      px(ctx, 9, 21, 30, 21, '#3b0764');
      px(ctx, 12, 22, 24, 17, '#240a3d');
      // 惨白肋骨胸甲
      for (const ry of [23, 27, 31]) {
        px(ctx, 15, ry, 18, 2, '#cbd5e1');
        px(ctx, 22, ry, 4, 2, '#4c1d95');
      }
      px(ctx, 22, 21, 4, 14, '#e2e8f0');
      px(ctx, 23, 25, 2, 3, '#84cc16'); // 幽毒魂核
      // 右手白骨幽冥法杖
      pxLine(ctx, 41, 10, 41, 43, '#cbd5e1', 2);
      pxEllipse(ctx, 41, 10, 4, 4, '#22c55e');
      px(ctx, 40, 9, 2, 2, '#ecfccb');
      // 破败漂浮袍摆
      px(ctx, 8, 41, 6, 5, '#581c87');
      px(ctx, 19, 41, 10, 5, '#3b0764');
      px(ctx, 34, 41, 6, 5, '#581c87');
    });

    // 22e) 青云商会·金库总管 (boss_siege_merchant — 鎏金翡翠重甲 + 聚宝金冠 + 玉柄金戟)
    this.units.boss_siege_merchant = makeOutlinedSprite(48, 48, '#161006', (ctx) => {
      // 聚宝鎏金翼冠 + 翡翠宝石
      px(ctx, 11, 5, 26, 4, '#ca8a04');
      px(ctx, 15, 2, 18, 6, '#facc15');
      px(ctx, 22, 3, 4, 4, '#10b981');
      px(ctx, 23, 4, 2, 2, '#a7f3d0');
      // 威严阔面金须
      px(ctx, 17, 9, 14, 9, '#f5d0b5');
      px(ctx, 19, 12, 3, 2, '#0f172a');
      px(ctx, 26, 12, 3, 2, '#0f172a');
      px(ctx, 18, 16, 12, 3, '#475569');
      // 朱红金边锦袍披风
      px(ctx, 5, 18, 38, 23, '#991b1b');
      px(ctx, 7, 19, 34, 20, '#047857'); // 翡翠玉锦底
      // 鎏金宝甲 + 胸前巨型玉钱徽章
      px(ctx, 12, 18, 24, 20, '#b45309');
      px(ctx, 14, 19, 20, 17, '#eab308');
      px(ctx, 15, 20, 18, 3, '#fef08a');
      pxRing(ctx, 24, 27, 5.5, 5.5, 2.5, 2.5, '#10b981');
      px(ctx, 23, 26, 2, 2, '#fef08a');
      // 右手鎏金方天画戟
      pxLine(ctx, 41, 6, 41, 43, '#b45309', 2);
      px(ctx, 38, 5, 7, 7, '#facc15');
      px(ctx, 40, 3, 3, 4, '#fef08a');
      px(ctx, 39, 12, 5, 3, '#dc2626');
      px(ctx, 14, 38, 8, 8, '#78350f');
      px(ctx, 26, 38, 8, 8, '#78350f');
    });

    // 23) v2.6 四大行为型战术新敌人 (32×32 HD — 战场与妖魔图鉴高辨识度立绘！)
    // 23a) 玄铜盾卫 (shield_sentinel — 重甲青铜角盔 + 弧面八卦金边玄铜巨盾 + 战矛)
    this.units.shield_sentinel = makeOutlinedSprite(32, 32, '#120d07', (ctx) => {
      // 右手斜举长柄青铜战矛
      pxLine(ctx, 26, 3, 24, 28, '#92400e', 2);
      px(ctx, 25, 1, 3, 5, '#cbd5e1');
      px(ctx, 26, 1, 1, 4, '#ffffff');
      // 威严青铜角盔与猩红缨饰
      px(ctx, 15, 2, 4, 3, '#dc2626');
      px(ctx, 12, 5, 10, 7, '#92400e');
      px(ctx, 13, 6, 8, 4, '#d97706');
      px(ctx, 11, 4, 2, 4, '#facc15'); // 左盔角
      px(ctx, 21, 4, 2, 4, '#facc15'); // 右盔角
      px(ctx, 14, 8, 6, 2, '#0f172a');
      px(ctx, 15, 8, 2, 1, '#fef08a');
      px(ctx, 18, 8, 2, 1, '#fef08a');
      // 厚重玄铜甲躯与双靴
      px(ctx, 12, 12, 12, 12, '#78350f');
      px(ctx, 14, 13, 8, 9, '#b45309');
      px(ctx, 14, 24, 4, 5, '#475569');
      px(ctx, 19, 24, 4, 5, '#475569');
      // 左侧巨型弧面鎏金青铜塔盾（标志性反弹盾！）
      px(ctx, 3, 9, 13, 18, '#b45309');
      px(ctx, 4, 10, 11, 16, '#d97706');
      px(ctx, 3, 9, 13, 2, '#fef08a');
      px(ctx, 3, 25, 13, 2, '#e9c46a');
      px(ctx, 5, 12, 9, 12, '#78350f');
      pxRing(ctx, 9, 18, 3.5, 4, 1.8, 2.2, '#38f9d7'); // 盾面反射青玉八卦阵
      px(ctx, 9, 17, 2, 2, '#ffffff');
    });

    // 23b) 噬灵妖祭 (qi_leech_priest — 暗紫法袍鬼面祭司 + 浮空幽紫噬灵香炉)
    this.units.qi_leech_priest = makeOutlinedSprite(32, 32, '#0c0518', (ctx) => {
      // 暗紫道冠与苍白鬼面
      px(ctx, 12, 3, 8, 4, '#581c87');
      px(ctx, 15, 1, 2, 4, '#c084fc');
      pxEllipse(ctx, 16, 10, 5, 4.5, '#e2e8f0');
      px(ctx, 13, 9, 2, 2, '#a855f7'); // 幽紫灵目
      px(ctx, 17, 9, 2, 2, '#a855f7');
      px(ctx, 15, 7, 2, 2, '#38f9d7'); // 眉心噬灵符
      // 凌空暗紫符箓广袖长袍（残破浮摆）
      px(ctx, 7, 14, 18, 13, '#3b0764');
      px(ctx, 10, 14, 12, 14, '#581c87');
      px(ctx, 14, 15, 4, 12, '#7e22ce');
      px(ctx, 15, 16, 2, 9, '#facc15'); // 中央倒悬金符带
      px(ctx, 9, 27, 4, 3, '#4c1d95');
      px(ctx, 15, 28, 3, 2, '#581c87');
      px(ctx, 20, 27, 4, 3, '#4c1d95');
      // 左侧浮空青铜噬灵香炉 + 幽紫吸灵烟缕
      pxEllipse(ctx, 5, 17, 4, 3, '#b45309');
      px(ctx, 3, 15, 5, 2, '#e9c46a');
      px(ctx, 4, 13, 3, 2, '#a855f7');
      px(ctx, 5, 9, 2, 4, '#c084fc');
      px(ctx, 4, 7, 2, 2, '#38f9d7');
    });

    // 23c) 赤煞爆傀 (volatile_golem — 裂纹焦黑火山石傀儡 + 胸口炽烈不稳定熔核)
    this.units.volatile_golem = makeOutlinedSprite(32, 32, '#180606', (ctx) => {
      // 粗犷焦黑玄武岩首与灼红双眼
      px(ctx, 11, 3, 10, 7, '#292524');
      px(ctx, 12, 4, 8, 5, '#44403c');
      px(ctx, 13, 6, 2, 2, '#facc15');
      px(ctx, 17, 6, 2, 2, '#facc15');
      px(ctx, 14, 2, 4, 2, '#ea580c'); // 头顶裂缝火苗
      // 宽厚岩浆裂缝肩臂与炽热双拳
      px(ctx, 3, 10, 7, 12, '#292524');
      px(ctx, 4, 11, 5, 9, '#44403c');
      px(ctx, 22, 10, 7, 12, '#292524');
      px(ctx, 23, 11, 5, 9, '#44403c');
      px(ctx, 4, 19, 5, 4, '#ea580c'); // 熔渣左拳
      px(ctx, 23, 19, 5, 4, '#ea580c'); // 熔渣右拳
      px(ctx, 5, 20, 3, 2, '#fde047');
      px(ctx, 24, 20, 3, 2, '#fde047');
      // 躯干玄武岩壳 + 巨型炽热熔岩不稳定核心
      px(ctx, 9, 10, 14, 14, '#1c1917');
      px(ctx, 10, 11, 12, 12, '#44403c');
      px(ctx, 11, 12, 10, 2, '#dc2626'); // 岩浆裂纹
      pxEllipse(ctx, 16, 17, 5, 4.5, '#dc2626');
      pxEllipse(ctx, 16, 17, 3.8, 3.2, '#f97316');
      pxEllipse(ctx, 16, 17, 2.2, 2, '#fef08a');
      px(ctx, 15, 16, 2, 2, '#ffffff');
      // 粗壮岩柱腿
      px(ctx, 10, 24, 5, 6, '#292524');
      px(ctx, 17, 24, 5, 6, '#292524');
      px(ctx, 11, 26, 2, 2, '#f97316');
      px(ctx, 19, 26, 2, 2, '#f97316');
    });

    // 23d) 裂影魔魅 (shadow_splitter — 双重幽影暗体 + 霓虹紫青双影刃)
    this.units.shadow_splitter = makeOutlinedSprite(32, 32, '#070210', (ctx) => {
      // 后侧重影残像（凸显分裂特质！）
      pxEllipse(ctx, 21, 13, 5, 6, '#3b0764');
      px(ctx, 20, 9, 3, 2, '#c084fc');
      // 主体幽影刺客魔躯
      pxEllipse(ctx, 14, 11, 6, 5.5, '#1e1035');
      px(ctx, 11, 9, 3, 2, '#f43f5e'); // 猩红狭目
      px(ctx, 15, 9, 3, 2, '#f43f5e');
      px(ctx, 12, 9, 1, 1, '#ffffff');
      px(ctx, 16, 9, 1, 1, '#ffffff');
      // 飘逸暗紫虚空烟雾披风
      px(ctx, 9, 15, 11, 11, '#0f0820');
      px(ctx, 11, 16, 8, 9, '#4c1d95');
      px(ctx, 13, 17, 4, 6, '#7e22ce');
      px(ctx, 8, 25, 4, 4, '#3b0764');
      px(ctx, 15, 26, 5, 4, '#581c87');
      // 左手 / 右手 弯月霓虹双幽影刃
      pxLine(ctx, 3, 10, 10, 22, '#a855f7', 2);
      pxLine(ctx, 3, 10, 9, 20, '#38f9d7', 1);
      pxLine(ctx, 28, 12, 21, 24, '#a855f7', 2);
      pxLine(ctx, 28, 12, 22, 22, '#f0abfc', 1);
    });

    // 24) v2.9 四尊 48×48 太古守护山灵专属 Boss 像素立绘（霜角天鹿 / 吞炉玄犀 / 百目遗傀 / 负泉巨螈·洄岫）
    // 24a) 霜角天鹿·北 (guardian_frost_stag — 48×48 巍峨冰晶巨鹿 + 繁枝冰晶鹿角 + 霜月灵环 + 雪白灵鬃)
    this.units.guardian_frost_stag = makeOutlinedSprite(48, 48, '#081829', (ctx) => {
      // 背后寒月冰晶光轮
      pxRing(ctx, 24, 15, 13, 10, 11, 8, '#38bdf8');
      pxRing(ctx, 24, 15, 12, 9, 11, 8, '#bae6fd');
      // 繁复分叉冰晶巨角（北关听雪谷标志性轮廓！）
      pxLine(ctx, 18, 13, 8, 3, '#0284c7', 3);
      pxLine(ctx, 18, 13, 8, 3, '#7dd3fc', 1);
      pxLine(ctx, 13, 8, 11, 2, '#bae6fd', 2);
      pxLine(ctx, 11, 9, 5, 7, '#e0f2fe', 2);
      pxLine(ctx, 30, 13, 40, 3, '#0284c7', 3);
      pxLine(ctx, 30, 13, 40, 3, '#7dd3fc', 1);
      pxLine(ctx, 35, 8, 37, 2, '#bae6fd', 2);
      pxLine(ctx, 37, 9, 43, 7, '#e0f2fe', 2);
      // 鹿角尖端闪烁冰晶星芒
      px(ctx, 7, 2, 2, 2, '#ffffff'); px(ctx, 39, 2, 2, 2, '#ffffff');
      px(ctx, 4, 6, 2, 2, '#38f9d7'); px(ctx, 42, 6, 2, 2, '#38f9d7');
      // 优雅冰霜灵鹿修长身躯与后臀
      pxEllipse(ctx, 25, 29, 13, 7.5, '#0369a1');
      pxEllipse(ctx, 24, 28, 12, 6.5, '#e0f2fe');
      pxEllipse(ctx, 22, 26, 9, 4, '#ffffff');
      // 飘逸碧青流霜颈鬃与霜玉佩饰
      px(ctx, 15, 18, 10, 11, '#bae6fd');
      px(ctx, 14, 21, 11, 6, '#38bdf8');
      px(ctx, 16, 22, 7, 4, '#67e8f9');
      px(ctx, 18, 25, 4, 3, '#facc15');   // 胸前太古鎏金雪印
      px(ctx, 19, 26, 2, 1, '#38f9d7');
      // 俊美威严鹿首与青白澄明灵眸
      pxEllipse(ctx, 23, 15, 6.5, 5, '#e0f2fe');
      px(ctx, 18, 15, 7, 4, '#f8fafc');
      px(ctx, 16, 17, 4, 2, '#bae6fd');   // 鹿吻
      px(ctx, 20, 14, 2, 2, '#0ea5e9');   // 左灵眸
      px(ctx, 20, 14, 1, 1, '#ffffff');
      px(ctx, 26, 14, 2, 2, '#0ea5e9');   // 右灵眸
      px(ctx, 26, 14, 1, 1, '#ffffff');
      px(ctx, 22, 11, 3, 2, '#38f9d7');   // 眉心太古冰纹
      // 飘拂霜尾
      pxEllipse(ctx, 38, 26, 4, 3, '#bae6fd');
      px(ctx, 39, 25, 3, 2, '#ffffff');
      // 四条挺拔修长冰玉鹿腿 + 冰霜马蹄
      px(ctx, 14, 34, 3, 10, '#7dd3fc'); px(ctx, 14, 42, 3, 3, '#0284c7');
      px(ctx, 20, 35, 3, 10, '#bae6fd'); px(ctx, 20, 43, 3, 2, '#38f9d7');
      px(ctx, 29, 34, 3, 10, '#7dd3fc'); px(ctx, 29, 42, 3, 3, '#0284c7');
      px(ctx, 34, 35, 3, 10, '#bae6fd'); px(ctx, 34, 43, 3, 2, '#38f9d7');
    });

    // 24b) 吞炉玄犀·西 (guardian_furnace_rhino — 48×48 玄铁火山巨犀 + 炽熔炉膛胸腹 + 赤焰弯角 + 背脊炼炉烟囱)
    this.units.guardian_furnace_rhino = makeOutlinedSprite(48, 48, '#160906', (ctx) => {
      // 背脊双尊锻铁炼炉烟囱与喷涌火星
      px(ctx, 18, 7, 5, 9, '#292524');
      px(ctx, 26, 8, 5, 8, '#292524');
      px(ctx, 19, 6, 3, 2, '#f97316'); px(ctx, 20, 4, 2, 2, '#fef08a');
      px(ctx, 27, 7, 3, 2, '#ea580c'); px(ctx, 28, 5, 2, 2, '#facc15');
      // 庞大厚重玄铁火山巨犀躯干
      pxEllipse(ctx, 25, 26, 16, 11, '#1c1917');
      pxEllipse(ctx, 25, 25, 14.5, 9.5, '#44403c');
      // 鎏金青铜铆接重甲护背板
      px(ctx, 14, 15, 22, 6, '#57534e');
      px(ctx, 15, 15, 20, 2, '#b45309');
      px(ctx, 16, 15, 18, 1, '#facc15');
      px(ctx, 19, 17, 2, 3, '#d97706'); px(ctx, 28, 17, 2, 3, '#d97706');
      // 胸腹炽烈吞炉熔岩肋格（内部熊熊熔炉！）
      px(ctx, 16, 23, 17, 9, '#7f1d1d');
      px(ctx, 17, 24, 15, 7, '#dc2626');
      px(ctx, 18, 25, 13, 5, '#f97316');
      px(ctx, 20, 26, 9, 3, '#fef08a');
      px(ctx, 22, 27, 5, 1, '#ffffff');
      // 熔炉外覆铁栅肋骨条
      px(ctx, 19, 23, 2, 9, '#292524');
      px(ctx, 24, 23, 2, 9, '#292524');
      px(ctx, 29, 23, 2, 9, '#292524');
      // 威猛玄犀巨首与炽红烧铁弯角
      pxEllipse(ctx, 12, 24, 7.5, 6.5, '#292524');
      pxEllipse(ctx, 12, 23, 6, 5, '#57534e');
      px(ctx, 10, 22, 3, 2, '#facc15');  // 灼热金眼
      px(ctx, 11, 22, 1, 1, '#ffffff');
      // 鼻端硕大上挑赤焰锻铁巨角
      pxLine(ctx, 8, 24, 3, 12, '#b91c1c', 4);
      pxLine(ctx, 7, 23, 3, 12, '#f97316', 2);
      pxLine(ctx, 6, 21, 3, 12, '#fef08a', 1);
      px(ctx, 9, 19, 3, 3, '#ea580c');   // 次角
      // 四条粗壮铁柱犀腿与熔岩裂蹄
      px(ctx, 11, 34, 6, 10, '#292524'); px(ctx, 11, 41, 6, 3, '#ea580c'); px(ctx, 12, 42, 4, 1, '#fde047');
      px(ctx, 19, 35, 5, 9, '#1c1917');  px(ctx, 19, 42, 5, 2, '#f97316');
      px(ctx, 29, 34, 6, 10, '#292524'); px(ctx, 29, 41, 6, 3, '#ea580c'); px(ctx, 30, 42, 4, 1, '#fde047');
      px(ctx, 36, 35, 5, 9, '#1c1917');  px(ctx, 36, 42, 5, 2, '#f97316');
    });

    // 24c) 百目遗傀·东 (guardian_hundred_eye — 48×48 古青铜浮空遗傀 + 环绕残环 + 浑身碧青金瞳百目阵！)
    this.units.guardian_hundred_eye = makeOutlinedSprite(48, 48, '#080e16', (ctx) => {
      // 外圈悬浮残破青铜齿轮铭文环
      pxRing(ctx, 24, 22, 19, 17, 16, 14, '#78350f');
      pxRing(ctx, 24, 22, 18, 16, 16.5, 14.5, '#d97706');
      // 悬浮青铜主躯与双侧浮游肩翼
      px(ctx, 14, 10, 20, 24, '#1e293b');
      px(ctx, 15, 11, 18, 22, '#334155');
      px(ctx, 16, 10, 16, 3, '#b45309');   // 顶冠青铜檐
      px(ctx, 18, 8, 12, 3, '#d97706');
      px(ctx, 5, 14, 8, 16, '#475569');    // 左浮游翼甲
      px(ctx, 6, 15, 6, 14, '#78350f');
      px(ctx, 35, 14, 8, 16, '#475569');   // 右浮游翼甲
      px(ctx, 36, 15, 6, 14, '#78350f');
      // 躯干青绿氧化铜锈纹与垂落古灵缆线
      px(ctx, 17, 34, 3, 9, '#0f766e');
      px(ctx, 23, 35, 2, 10, '#14b8a6');
      px(ctx, 28, 34, 3, 9, '#0f766e');
      px(ctx, 17, 42, 2, 2, '#38f9d7');
      px(ctx, 29, 42, 2, 2, '#facc15');
      // 正中硕大主宰天目（赤金环瞳）
      pxEllipse(ctx, 24, 19, 6, 4.5, '#090e16');
      pxEllipse(ctx, 24, 19, 5, 3.5, '#facc15');
      pxEllipse(ctx, 24, 19, 3, 2.5, '#fb7185');
      px(ctx, 23, 18, 2, 2, '#090e16');
      px(ctx, 23, 18, 1, 1, '#ffffff');
      // 遍布冠顶、胸腹、双翼与外环的数十枚发光青玉/鎏金灵目！
      const eyes = [
        [24, 10, '#38f9d7'], [18, 13, '#38f9d7'], [30, 13, '#38f9d7'],
        [18, 26, '#facc15'], [24, 27, '#38f9d7'], [30, 26, '#facc15'],
        [21, 30, '#38f9d7'], [27, 30, '#38f9d7'],
        [9, 17, '#38f9d7'],  [9, 22, '#facc15'],  [9, 26, '#38f9d7'],
        [39, 17, '#38f9d7'], [39, 22, '#facc15'], [39, 26, '#38f9d7'],
        [12, 8, '#38f9d7'],  [36, 8, '#38f9d7'],  [10, 34, '#facc15'], [38, 34, '#facc15'],
      ];
      for (const [ex, ey, ec] of eyes) {
        px(ctx, ex - 1, ey - 1, 3, 3, '#090e16');
        px(ctx, ex - 1, ey, 3, 1, ec);
        px(ctx, ex, ey - 1, 1, 3, ec);
        px(ctx, ex, ey, 1, 1, '#ffffff');
      }
    });

    // 24d) 负泉巨螈·洄岫·南 (guardian_spring_salamander — 48×48 幽蓝盘踞巨螈 + 背负翠苔飞瀑山脊 + 荧光羽鳃 + 碧波巨尾！)
    this.units.guardian_spring_salamander = makeOutlinedSprite(48, 48, '#061524', (ctx) => {
      // 盘绕后方与右侧的庞大幽蓝荧光巨尾（完整收于 48×48 框内留白描边！）
      pxEllipse(ctx, 31, 34, 10, 6.5, '#0c4a6e');
      pxEllipse(ctx, 32, 33, 8.5, 5, '#0284c7');
      pxLine(ctx, 35, 31, 41, 18, '#0369a1', 5);
      pxLine(ctx, 36, 30, 41, 18, '#38bdf8', 2);
      pxLine(ctx, 38, 26, 42, 16, '#38f9d7', 1); // 尾鳍荧光沿
      // 宽厚深海蓝巨螈主身
      pxEllipse(ctx, 21, 31, 13, 8.5, '#0c4a6e');
      pxEllipse(ctx, 21, 30, 11.5, 7, '#0369a1');
      pxEllipse(ctx, 20, 33, 9, 3.8, '#38bdf8');  // 浅蓝水光腹部
      // 背负微型翠苔山岫 + 奔流而下的灵泉飞瀑（洄岫之名由来！）
      px(ctx, 15, 15, 13, 11, '#334155');
      px(ctx, 17, 11, 9, 6, '#475569');
      px(ctx, 19, 8, 5, 4, '#64748b');
      px(ctx, 16, 14, 11, 3, '#10b981');         // 山背青苔灵林
      px(ctx, 18, 10, 7, 2, '#34d399');
      // 悬瀑灵泉从山背倾泻至螈侧水雾！
      px(ctx, 20, 12, 3, 15, '#38bdf8');
      px(ctx, 21, 12, 2, 15, '#bae6fd');
      px(ctx, 21, 13, 1, 13, '#ffffff');
      px(ctx, 18, 26, 7, 3, '#67e8f9');          // 瀑底水花灵雾
      px(ctx, 19, 27, 5, 2, '#ffffff');
      // 圆润古朴巨螈首 + 两侧荧光珊瑚羽鳃
      pxEllipse(ctx, 11, 29, 7, 5.8, '#0369a1');
      pxEllipse(ctx, 11, 28, 5.5, 4.3, '#0ea5e9');
      px(ctx, 7, 27, 2, 2, '#fef08a');           // 沉静琥珀金眸
      px(ctx, 7, 27, 1, 1, '#ffffff');
      px(ctx, 12, 27, 2, 2, '#fef08a');
      px(ctx, 12, 27, 1, 1, '#ffffff');
      // 左右霓虹青玉外羽鳃（标志性太古巨螈轮廓，完整留出左沿描边！）
      pxLine(ctx, 15, 25, 12, 18, '#38f9d7', 2);
      pxLine(ctx, 16, 26, 16, 19, '#67e8f9', 2);
      pxLine(ctx, 6, 26, 4, 20, '#38f9d7', 2);
      pxLine(ctx, 5, 29, 3, 25, '#67e8f9', 2);
      px(ctx, 12, 17, 2, 2, '#ffffff');
      px(ctx, 3, 19, 2, 2, '#ffffff');
      // 粗壮踏浪四爪
      px(ctx, 10, 36, 5, 6, '#0c4a6e'); px(ctx, 9, 40, 6, 2, '#38bdf8');
      px(ctx, 23, 37, 5, 6, '#0c4a6e'); px(ctx, 23, 41, 6, 2, '#38bdf8');
      // 身体灵泉光斑点缀
      px(ctx, 16, 31, 2, 2, '#38f9d7');
      px(ctx, 28, 32, 2, 2, '#67e8f9');
      px(ctx, 33, 34, 2, 2, '#38f9d7');
    });

    // === v4.0.0 三尊撞山跨海巨型世界泰坦 Boss (64×64 高密像素精灵，画布实绘 116×116) ===
    // 1) 移山巨猿·镇岳霸王（黑曜金甲巨臂泰坦）
    this.units.titan_mountain_ape = makeOutlinedSprite(64, 64, '#090d14', (ctx) => {
      // 巨型双臂重拳（砸山裂石）
      pxEllipse(ctx, 13, 40, 10, 15, '#292524');
      pxEllipse(ctx, 51, 40, 10, 15, '#292524');
      pxEllipse(ctx, 12, 48, 8, 7, '#57534e');
      pxEllipse(ctx, 52, 48, 8, 7, '#57534e');
      px(ctx, 7, 45, 10, 3, '#f59e0b');
      px(ctx, 47, 45, 10, 3, '#f59e0b');
      // 雄阔山岳躯干 + 鎏金石肩甲
      pxEllipse(ctx, 32, 34, 17, 18, '#1c1917');
      pxEllipse(ctx, 32, 32, 14, 14, '#44403c');
      pxEllipse(ctx, 20, 22, 9, 7, '#78716c');
      pxEllipse(ctx, 44, 22, 9, 7, '#78716c');
      px(ctx, 15, 20, 10, 3, '#eab308');
      px(ctx, 39, 20, 10, 3, '#eab308');
      // 胸口裂岳熔金核心
      pxEllipse(ctx, 32, 33, 5, 5, '#b45309');
      pxEllipse(ctx, 32, 33, 3, 3, '#fef08a');
      // 巨猿怒首 + 双弯曲金角 + 赤焰双瞳
      pxEllipse(ctx, 32, 16, 10, 9, '#292524');
      pxEllipse(ctx, 32, 18, 8, 5, '#57534e');
      pxLine(ctx, 23, 12, 16, 5, '#facc15', 3);
      pxLine(ctx, 41, 12, 48, 5, '#facc15', 3);
      px(ctx, 27, 14, 3, 2, '#ef4444'); px(ctx, 28, 14, 1, 1, '#fef08a');
      px(ctx, 34, 14, 3, 2, '#ef4444'); px(ctx, 35, 14, 1, 1, '#fef08a');
      px(ctx, 28, 20, 8, 2, '#f5f5f4');
      // 粗壮双腿
      px(ctx, 21, 49, 8, 11, '#1c1917'); px(ctx, 35, 49, 8, 11, '#1c1917');
    });

    // 2) 跨海沧龙·镇海玄鲸（深蓝碧玉翼鳍巨兽）
    this.units.titan_sea_leviathan = makeOutlinedSprite(64, 64, '#061524', (ctx) => {
      // 巨型踏浪尾鳍与侧翼
      pxEllipse(ctx, 14, 36, 12, 7, '#0c4a6e');
      pxEllipse(ctx, 50, 36, 12, 7, '#0c4a6e');
      pxLine(ctx, 8, 36, 18, 30, '#38f9d7', 2);
      pxLine(ctx, 56, 36, 46, 30, '#38f9d7', 2);
      // 沧龙修长厚重海兽躯干 + 背脊晶棘
      pxEllipse(ctx, 32, 35, 16, 19, '#0369a1');
      pxEllipse(ctx, 32, 34, 12, 15, '#0284c7');
      pxEllipse(ctx, 32, 38, 8, 11, '#bae6fd');
      for (let i = 0; i < 4; i++) {
        px(ctx, 30, 12 + i * 7, 4, 4, '#38f9d7');
        px(ctx, 31, 13 + i * 7, 2, 2, '#ffffff');
      }
      // 龙鲸巨首 + 珊瑚龙角 + 碧玉双目
      pxEllipse(ctx, 32, 17, 13, 10, '#075985');
      pxEllipse(ctx, 32, 16, 10, 7, '#0ea5e9');
      pxLine(ctx, 22, 11, 14, 4, '#67e8f9', 2);
      pxLine(ctx, 42, 11, 50, 4, '#67e8f9', 2);
      px(ctx, 25, 16, 4, 2, '#fef08a'); px(ctx, 35, 16, 4, 2, '#fef08a');
      // 浪花底纹
      pxEllipse(ctx, 32, 54, 22, 5, '#38bdf8');
      px(ctx, 16, 52, 32, 2, '#e0f2fe');
    });

    // 3) 焚天熔岩巨像·地火泰坦（黑曜石壳 + 炽白岩浆熔核）
    this.units.titan_magma_colossus = makeOutlinedSprite(64, 64, '#120709', (ctx) => {
      // 双肩火山口与巨型熔岩臂
      pxEllipse(ctx, 12, 38, 9, 14, '#1c1917');
      pxEllipse(ctx, 52, 38, 9, 14, '#1c1917');
      px(ctx, 9, 32, 5, 16, '#ea580c'); px(ctx, 10, 35, 3, 10, '#fde047');
      px(ctx, 50, 32, 5, 16, '#ea580c'); px(ctx, 51, 35, 3, 10, '#fde047');
      // 黑曜岩泰坦胸甲 + 裂隙熔岩脉络
      pxEllipse(ctx, 32, 33, 18, 19, '#18181b');
      pxEllipse(ctx, 32, 33, 14, 15, '#27272a');
      pxEllipse(ctx, 32, 32, 7, 8, '#dc2626');
      pxEllipse(ctx, 32, 32, 4, 5, '#fb923c');
      px(ctx, 30, 30, 4, 4, '#fef9c3');
      pxLine(ctx, 22, 24, 32, 32, '#f97316', 2);
      pxLine(ctx, 42, 24, 32, 32, '#f97316', 2);
      // 火山冠头颅 + 三道炎角
      pxEllipse(ctx, 32, 15, 10, 8, '#18181b');
      pxLine(ctx, 24, 10, 19, 3, '#f97316', 3);
      pxLine(ctx, 32, 9, 32, 2, '#fde047', 3);
      pxLine(ctx, 40, 10, 45, 3, '#f97316', 3);
      px(ctx, 26, 15, 4, 2, '#fef08a');
      px(ctx, 34, 15, 4, 2, '#fef08a');
      // 柱状黑曜石巨足
      px(ctx, 20, 49, 9, 11, '#18181b'); px(ctx, 22, 54, 5, 4, '#f97316');
      px(ctx, 35, 49, 9, 11, '#18181b'); px(ctx, 37, 54, 5, 4, '#f97316');
    });
  }

  // =========================================================================
  // 6. HD 16×16 精致道具/武器/工具像素图标 (用于传送带实体流动 & HUD 替换 Emoji!)
  // =========================================================================
  _buildItems() {
    const mk = (outline, fn) => makeOutlinedSprite(16, 16, outline, fn);

    // === 武器 (7把) ===
    const makeSwordIcon = (edge, core, guard, hilt, aura = null) => mk('#0a0e16', (ctx) => {
      if (aura) pxLine(ctx, 5, 11, 13, 3, aura, 3);
      pxLine(ctx, 5, 10, 13, 2, edge, 2);
      pxLine(ctx, 6, 9, 13, 2, core, 1);
      pxLine(ctx, 3, 8, 8, 13, guard, 2); // 护手
      pxLine(ctx, 2, 13, 5, 10, hilt, 2); // 剑柄
      px(ctx, 1, 13, 2, 2, '#e9c46a');    // 剑首
    });
    this.items.wood_sword    = makeSwordIcon('#a16207', '#e9c46a', '#78350f', '#5c3c24');
    this.items.steel_sword   = makeSwordIcon('#64748b', '#f8fafc', '#e9c46a', '#334155');
    this.items.flame_blade   = makeSwordIcon('#ea580c', '#fef08a', '#dc2626', '#78350f', '#f97316');
    this.items.flying_sword  = makeSwordIcon('#0d9488', '#ffffff', '#e9c46a', '#1e3a5f', '#38f9d7');
    this.items.quantum_saber = makeSwordIcon('#9333ea', '#ffffff', '#38f9d7', '#1e1b4b', '#c084fc');

    this.items.rune_pistol = mk('#0b0f18', (ctx) => {
      px(ctx, 3, 5, 11, 3, '#64748b');
      px(ctx, 4, 5, 9, 1, '#cbd5e1');
      px(ctx, 6, 6, 3, 3, '#e9c46a'); // 符文弹巢
      px(ctx, 3, 8, 4, 5, '#78350f');
      px(ctx, 2, 11, 3, 2, '#92400e');
      px(ctx, 11, 5, 2, 1, '#38f9d7');
    });
    this.items.spirit_rifle = mk('#090e18', (ctx) => {
      px(ctx, 1, 6, 14, 3, '#334155');
      px(ctx, 2, 6, 12, 1, '#94a3b8');
      px(ctx, 5, 7, 7, 2, '#38f9d7'); // 灵能导轨
      px(ctx, 7, 9, 3, 4, '#1e293b'); // 弹匣
      px(ctx, 1, 8, 3, 4, '#475569'); // 枪托
      px(ctx, 6, 4, 4, 2, '#e9c46a'); // 瞄具
    });

    // === 快捷栏工具（v3.3.1 严格区分青铜矿镐 tool_pick 与青铜伐木斧 tool_axe！）===
    // 纯青铜矿镐：对称弯弧双尖矿镐头 + 胡桃木长柄 + 淬火锐尖
    this.items.tool_pick = mk('#14100b', (ctx) => {
      // 斜向胡桃木柄
      pxLine(ctx, 3, 13, 11, 5, '#7c4720', 2);
      pxLine(ctx, 3, 12, 10, 5, '#b5733e', 1);
      // 对称弧形青铜矿镐双尖头（左上锐尖 + 中央青铜套环 + 右下锐尖）
      px(ctx, 4, 3, 3, 2, '#9a6830');
      px(ctx, 3, 4, 2, 2, '#e2e8f0'); // 左尖锐锋
      px(ctx, 6, 2, 5, 2, '#c88d42');
      px(ctx, 7, 2, 4, 1, '#f3d18a'); // 镐背高光
      px(ctx, 9, 3, 3, 3, '#8f5d28'); // 中心青铜镐眼
      px(ctx, 10, 4, 1, 1, '#e9c46a');
      px(ctx, 11, 5, 2, 5, '#c88d42');
      px(ctx, 12, 6, 1, 4, '#f3d18a');
      px(ctx, 11, 10, 2, 2, '#e2e8f0'); // 右尖锐锋
    });
    // 青铜伐木斧：宽厚单刃须斧头 + 弧形雪亮刃口 + 缠革硬木柄（与矿镐轮廓迥异，一眼分辨！）
    this.items.tool_axe = mk('#140f0a', (ctx) => {
      // 粗实木柄与护手皮缠
      pxLine(ctx, 2, 13, 10, 5, '#6e3d1c', 2);
      pxLine(ctx, 2, 12, 9, 5, '#a86734', 1);
      px(ctx, 3, 11, 2, 2, '#3b2416'); // 缠革握把
      // 宽阔下垂须斧青铜斧头
      px(ctx, 7, 2, 4, 3, '#7c4c20'); // 斧背厚墩
      px(ctx, 8, 3, 5, 5, '#b87a36'); // 宽阔青铜斧面
      px(ctx, 9, 3, 3, 4, '#dfa659'); // 斧面斜坡暖光
      px(ctx, 10, 7, 4, 3, '#a66b2c'); // 下垂斧须
      // 弧形雪亮锋利斧刃（极高辨识度！）
      px(ctx, 12, 3, 2, 2, '#f8fafc');
      px(ctx, 13, 5, 2, 4, '#e2e8f0');
      px(ctx, 12, 9, 2, 2, '#f8fafc');
      px(ctx, 13, 4, 1, 3, '#ffffff');
    });
    // 自由拼装结构件 16×16 清晰小图标（供快捷栏/营造栏高清显示）
    this.items.array_pillar = mk('#0a151c', (ctx) => {
      px(ctx, 4, 12, 8, 3, '#64748b');
      px(ctx, 5, 5, 6, 7, '#cbd5e1');
      px(ctx, 7, 6, 2, 5, '#38f9d7');
      px(ctx, 5, 4, 6, 1, '#e9c46a');
      px(ctx, 6, 1, 4, 3, '#5efae0');
      px(ctx, 7, 1, 2, 2, '#ffffff');
    });
    this.items.wood_fence = mk('#170e07', (ctx) => {
      px(ctx, 1, 6, 14, 2, '#9c6236');
      px(ctx, 1, 10, 14, 2, '#7c4b27');
      px(ctx, 2, 3, 3, 11, '#6e4020'); px(ctx, 3, 3, 1, 11, '#b87948');
      px(ctx, 11, 3, 3, 11, '#6e4020'); px(ctx, 12, 3, 1, 11, '#b87948');
    });
    this.items.feeding_trough = mk('#160f08', (ctx) => {
      px(ctx, 3, 11, 2, 3, '#52301b');
      px(ctx, 11, 11, 2, 3, '#52301b');
      px(ctx, 2, 6, 12, 6, '#8c5732');
      px(ctx, 3, 6, 1, 6, '#64748b');
      px(ctx, 12, 6, 1, 6, '#64748b');
      px(ctx, 3, 4, 10, 3, '#eab308');
      px(ctx, 5, 3, 6, 2, '#fef08a');
      px(ctx, 6, 4, 2, 1, '#4ade80');
    });
    this.items.tool_hoe = mk('#14100b', (ctx) => {
      pxLine(ctx, 3, 13, 11, 5, '#92400e', 2);
      px(ctx, 7, 2, 6, 3, '#cbd5e1');
      px(ctx, 8, 2, 4, 1, '#ffffff');
      px(ctx, 12, 4, 2, 4, '#94a3b8');
    });
    // 升阶图标仅为贴图键，不引入背包物品或额外存档 ID。
    for (const [tier, body, edge, gem] of [[2, '#456584', '#bde7fa', '#eaf9ff'], [3, '#8052b4', '#fad278', '#fdf0cc']]) {
      for (const id of ['tool_pick', 'tool_axe', 'tool_hoe']) {
        this.items[id + '_t' + tier] = mk('#101421', (ctx) => {
          pxLine(ctx, 2, 13, 11, 4, body, 2);
          pxLine(ctx, 3, 12, 10, 5, edge, 1);
          if (id === 'tool_axe') {
            px(ctx, 7, 2, 6, 5, body);
            px(ctx, 10, 5, 4, 5, body);
            px(ctx, 12, 3, 2, 2, edge);
            px(ctx, 13, 5, 2, 4, edge);
            px(ctx, 11, 9, 3, 2, edge);
          } else {
            px(ctx, 6, 2, 7, 3, body);
            px(ctx, 7, 2, 5, 1, edge);
            px(ctx, 11, 4, 2, 5, body);
            px(ctx, 12, 5, 1, 4, edge);
            if (id === 'tool_pick') {
              px(ctx, 3, 3, 4, 2, edge);
              px(ctx, 2, 5, 2, 1, gem);
              px(ctx, 11, 9, 2, 3, edge);
            }
          }
          px(ctx, 9, 4, 2, 2, gem);
          px(ctx, 3, 12, 2, 2, body);
        });
      }
    }
    this.items.tool_fish = mk('#0c1522', (ctx) => {
      pxLine(ctx, 2, 13, 11, 3, '#b45309', 2);
      pxLine(ctx, 12, 4, 12, 11, '#bae6fd', 1);
      px(ctx, 10, 11, 3, 2, '#ef4444');
      px(ctx, 11, 12, 2, 2, '#ffffff');
    });
    this.items.tranq_dart = mk('#120a1f', (ctx) => {
      pxLine(ctx, 3, 12, 12, 3, '#a855f7', 2);
      px(ctx, 11, 2, 3, 3, '#e2e8f0');
      px(ctx, 2, 11, 3, 3, '#f472b6');
      px(ctx, 7, 7, 2, 2, '#38f9d7');
    });
    this.items.belt = mk('#0c1320', (ctx) => {
      px(ctx, 2, 3, 12, 10, '#1e293b');
      px(ctx, 2, 3, 12, 2, '#e9c46a');
      px(ctx, 2, 11, 12, 2, '#ca8a04');
      pxLine(ctx, 6, 6, 9, 8, '#38f9d7', 2);
      pxLine(ctx, 6, 9, 9, 7, '#38f9d7', 2);
    });
    this.items.power = mk('#0b1624', (ctx) => {
      pxLine(ctx, 9, 2, 5, 8, '#facc15', 2);
      px(ctx, 5, 7, 6, 2, '#fef08a');
      pxLine(ctx, 10, 8, 6, 13, '#38f9d7', 2);
    });

    // === 货币与核心基础材料 ===
    // 灵石币（方孔金玉古钱）
    this.items.credits = mk('#1a1206', (ctx) => {
      pxEllipse(ctx, 8, 8, 6, 6, '#d97706');
      pxEllipse(ctx, 8, 8, 5, 5, '#facc15');
      px(ctx, 5, 4, 3, 2, '#fef9c3');
      px(ctx, 6, 6, 4, 4, '#1a1206');
      px(ctx, 7, 7, 2, 2, '#38f9d7');
    });
    // 悟道科研（蓝金玉简卷轴）
    this.items.science = mk('#091326', (ctx) => {
      px(ctx, 3, 2, 10, 12, '#1d4ed8');
      px(ctx, 4, 3, 8, 10, '#38bdf8');
      px(ctx, 3, 2, 10, 2, '#e9c46a');
      px(ctx, 3, 12, 10, 2, '#e9c46a');
      px(ctx, 5, 6, 6, 1, '#ffffff');
      px(ctx, 5, 8, 5, 1, '#a5f3fc');
      px(ctx, 5, 10, 4, 1, '#38f9d7');
    });
    this.items.wood = mk('#1a1008', (ctx) => {
      px(ctx, 2, 5, 12, 6, '#78350f');
      px(ctx, 3, 6, 10, 4, '#a16207');
      px(ctx, 3, 6, 10, 1, '#ca8a04');
      px(ctx, 11, 6, 3, 4, '#e9c46a');
      px(ctx, 12, 7, 1, 2, '#78350f');
    });
    this.items.stone = mk('#0f172a', (ctx) => {
      pxEllipse(ctx, 8, 9, 6, 4.5, '#64748b');
      pxEllipse(ctx, 7, 8, 4.5, 3.5, '#94a3b8');
      px(ctx, 5, 6, 4, 2, '#e2e8f0');
    });
    this.items.coal = mk('#05060a', (ctx) => {
      pxEllipse(ctx, 8, 8, 5.5, 5, '#1f2937');
      pxEllipse(ctx, 7, 7, 4, 3.5, '#374151');
      px(ctx, 5, 5, 2, 2, '#9ca3af');
    });
    this.items.iron_ore = mk('#11141c', (ctx) => {
      pxEllipse(ctx, 8, 8, 6, 5, '#64748b');
      px(ctx, 4, 6, 3, 3, '#ea580c'); px(ctx, 9, 5, 3, 3, '#f97316');
      px(ctx, 6, 9, 3, 2, '#fdba74');
    });
    this.items.iron = mk('#0f172a', (ctx) => {
      px(ctx, 2, 6, 12, 5, '#94a3b8');
      px(ctx, 3, 5, 10, 4, '#e2e8f0');
      px(ctx, 4, 5, 8, 2, '#ffffff');
    });
    this.items.copper_ore = mk('#1c120b', (ctx) => {
      pxEllipse(ctx, 8, 8, 6, 5, '#78716c');
      px(ctx, 4, 6, 3, 3, '#f59e0b'); px(ctx, 9, 5, 3, 3, '#fb923c');
      px(ctx, 7, 9, 3, 2, '#fef08a');
    });
    this.items.copper = mk('#1c1008', (ctx) => {
      pxRing(ctx, 8, 8, 5.5, 5.5, 2.5, 2.5, '#ea580c');
      pxRing(ctx, 8, 8, 4.5, 4.5, 3, 3, '#fb923c');
      px(ctx, 5, 4, 3, 1, '#fef08a');
    });
    this.items.spirit_ore = mk('#081521', (ctx) => {
      pxEllipse(ctx, 8, 10, 5.5, 3.5, '#334155');
      px(ctx, 6, 3, 4, 8, '#06b6d4');
      px(ctx, 7, 2, 2, 7, '#38f9d7');
      px(ctx, 7, 3, 1, 3, '#ffffff');
    });
    this.items.spirit_stone = mk('#062024', (ctx) => {
      pxEllipse(ctx, 8, 8, 5, 6, '#0d9488');
      pxEllipse(ctx, 8, 7, 4, 4.5, '#38f9d7');
      px(ctx, 6, 4, 3, 3, '#ffffff');
    });
    this.items.scrap = mk('#0f172a', (ctx) => {
      pxRing(ctx, 8, 8, 5.5, 5.5, 2.2, 2.2, '#64748b');
      px(ctx, 7, 2, 2, 12, '#94a3b8');
      px(ctx, 2, 7, 12, 2, '#94a3b8');
      px(ctx, 6, 6, 4, 4, '#334155');
    });
    this.items.chip = mk('#080d18', (ctx) => {
      for (const p of [4, 7, 10]) {
        px(ctx, p, 2, 2, 12, '#facc15');
        px(ctx, 2, p, 12, 2, '#facc15');
      }
      px(ctx, 4, 4, 8, 8, '#1e3a8a');
      px(ctx, 5, 5, 6, 6, '#2563eb');
      px(ctx, 6, 6, 4, 4, '#38f9d7');
    });
    this.items.battery = mk('#081812', (ctx) => {
      px(ctx, 6, 2, 4, 2, '#e9c46a');
      px(ctx, 4, 4, 8, 10, '#15803d');
      px(ctx, 5, 5, 6, 8, '#22c55e');
      px(ctx, 6, 6, 4, 6, '#38f9d7');
      px(ctx, 7, 7, 2, 3, '#ffffff');
    });
    this.items.ammo = mk('#1a1208', (ctx) => {
      for (const ax of [4, 9]) {
        px(ctx, ax, 3, 3, 3, '#f97316');
        px(ctx, ax, 6, 3, 7, '#eab308');
        px(ctx, ax, 6, 1, 7, '#fef08a');
      }
    });
    this.items.mech_core = mk('#120824', (ctx) => {
      pxRing(ctx, 8, 8, 6, 6, 3.5, 3.5, '#e9c46a');
      pxEllipse(ctx, 8, 8, 4, 4, '#7c3aed');
      pxEllipse(ctx, 8, 8, 2.5, 2.5, '#38f9d7');
      px(ctx, 7, 7, 2, 2, '#ffffff');
    });

    // === 种子袋 (8种，统一折叠纸袋 + 翠芽角标，与成品作物一眼可分且每种图案/底色独一无二！) ===
    const makeSeedIcon = (pouchBg, pouchHi, sealCol, drawEmblem) => mk('#17120c', (ctx) => {
      // 1) 折叠锯齿顶口与麻绳扎带（一眼识别为种子袋，绝不与成品混脸）
      px(ctx, 4, 2, 8, 2, sealCol);
      px(ctx, 5, 2, 6, 1, pouchHi);
      px(ctx, 4, 4, 8, 1, '#5c4024');
      // 2) 鼓胀种子袋主身 + 高光折边
      px(ctx, 3, 5, 10, 9, pouchBg);
      px(ctx, 4, 5, 8, 8, pouchHi);
      px(ctx, 3, 12, 10, 2, pouchBg);
      px(ctx, 4, 5, 1, 8, '#f5e6cf');
      // 3) 右上角嫩绿发芽标（种子专属视觉识别符）
      px(ctx, 11, 2, 2, 2, '#22c55e');
      px(ctx, 12, 1, 2, 1, '#86efac');
      // 4) 袋面专属作物缩微纹徽
      if (typeof drawEmblem === 'function') drawEmblem(ctx);
    });
    // 1. 灵稻种子：暖麻袋 + 金黄稻穗
    this.items.seed_rice = makeSeedIcon('#9e7445', '#d9ba86', '#b88e58', (ctx) => {
      px(ctx, 6, 10, 2, 2, '#16a34a');
      px(ctx, 7, 7, 3, 4, '#eab308');
      px(ctx, 8, 6, 2, 3, '#facc15');
      px(ctx, 9, 6, 1, 1, '#fef9c3');
    });
    // 2. 九叶芝种：宣褐袋 + 朱红金边灵芝伞
    this.items.seed_lingzhi = makeSeedIcon('#8f6544', '#cfa97c', '#a87d56', (ctx) => {
      px(ctx, 7, 10, 2, 2, '#7f1d1d');
      px(ctx, 5, 7, 6, 3, '#dc2626');
      px(ctx, 6, 6, 4, 2, '#facc15');
      px(ctx, 7, 6, 2, 1, '#fef9c3');
    });
    // 3. 光伏灵麦种：青灰科技袋 + 霓虹青闪电麦芒
    this.items.seed_cyberwheat = makeSeedIcon('#2e525c', '#4a7c88', '#38bdf8', (ctx) => {
      px(ctx, 7, 6, 3, 2, '#38f9d7');
      px(ctx, 6, 8, 4, 2, '#fde047');
      px(ctx, 6, 10, 3, 2, '#38f9d7');
      px(ctx, 8, 7, 1, 2, '#ffffff');
    });
    // 4. 寒冰莲种：冰素蓝袋 + 冰晶白莲瓣
    this.items.seed_icelotus = makeSeedIcon('#3b6285', '#7cb3d9', '#bae6fd', (ctx) => {
      px(ctx, 5, 9, 6, 2, '#0284c7');
      px(ctx, 6, 7, 4, 3, '#e0f2fe');
      px(ctx, 7, 6, 2, 2, '#ffffff');
      px(ctx, 7, 9, 2, 1, '#facc15');
    });
    // 5. 血参种子：绛红边袋 + 赤红灵参根
    this.items.seed_bloodginseng = makeSeedIcon('#7a323e', '#c97b84', '#e11d48', (ctx) => {
      px(ctx, 6, 6, 4, 2, '#22c55e');
      px(ctx, 6, 8, 4, 3, '#e11d48');
      px(ctx, 6, 11, 1, 2, '#be123c');
      px(ctx, 9, 11, 1, 2, '#be123c');
      px(ctx, 7, 8, 2, 1, '#fda4af');
    });

    // === 农作物收获物 (5种) ===
    this.items.rice = mk('#1a1808', (ctx) => {
      pxLine(ctx, 4, 13, 11, 4, '#4ade80', 2);
      pxEllipse(ctx, 10, 5, 3.5, 3, '#facc15');
      pxEllipse(ctx, 7, 8, 3, 2.5, '#eab308');
      px(ctx, 10, 4, 2, 1, '#fef9c3');
    });
    this.items.lingzhi = mk('#24090c', (ctx) => {
      px(ctx, 7, 9, 2, 5, '#7f1d1d');
      pxEllipse(ctx, 8, 7, 6, 3.5, '#dc2626');
      px(ctx, 4, 5, 8, 2, '#facc15');
      px(ctx, 6, 5, 4, 1, '#ffffff');
    });
    this.items.cyberwheat = mk('#071d22', (ctx) => {
      // 科技青金灵麦穗（斜向麦秆 + 双簇发光青金麦粒，一眼辨为灵麦而非符杖）
      pxLine(ctx, 3, 13, 11, 5, '#0f766e', 2);
      px(ctx, 8, 3, 3, 3, '#38f9d7');
      px(ctx, 10, 4, 3, 3, '#fde047');
      px(ctx, 6, 6, 3, 3, '#38f9d7');
      px(ctx, 8, 7, 3, 3, '#2dd4bf');
      px(ctx, 5, 9, 2, 2, '#facc15');
      px(ctx, 9, 4, 2, 1, '#ffffff');
      px(ctx, 11, 2, 2, 2, '#a5f3fc'); // 麦芒微光
    });
    this.items.icelotus = mk('#09182b', (ctx) => {
      pxEllipse(ctx, 8, 11, 6, 2.5, '#0ea5e9');
      pxEllipse(ctx, 8, 8, 5, 4, '#bae6fd');
      px(ctx, 6, 5, 4, 3, '#ffffff');
      px(ctx, 7, 8, 2, 2, '#facc15');
    });
    this.items.bloodginseng = mk('#240712', (ctx) => {
      // 赤血灵参（顶部三瓣翠叶 + 饱满朱红参身 + 分叉双参须，经典人参剪影！）
      px(ctx, 4, 2, 3, 2, '#22c55e');
      px(ctx, 7, 1, 2, 3, '#4ade80');
      px(ctx, 9, 2, 3, 2, '#22c55e');
      px(ctx, 6, 4, 4, 2, '#16a34a');
      px(ctx, 5, 6, 6, 5, '#be123c');
      px(ctx, 6, 6, 4, 4, '#f43f5e');
      px(ctx, 6, 7, 2, 2, '#fda4af');
      px(ctx, 4, 11, 3, 3, '#9f1239'); // 左参须
      px(ctx, 9, 11, 3, 3, '#9f1239'); // 右参须
      px(ctx, 5, 11, 1, 2, '#e11d48');
      px(ctx, 10, 11, 1, 2, '#e11d48');
    });

    // === 食物、医疗、丹药与新扩展消耗品 ===
    this.items.spirit_meal = mk('#1a120a', (ctx) => {
      pxEllipse(ctx, 8, 10, 6, 3.5, '#1e3a5f');
      px(ctx, 3, 8, 10, 2, '#e9c46a');
      pxEllipse(ctx, 8, 7, 5, 2.5, '#fef3c7');
      px(ctx, 6, 6, 4, 2, '#4ade80');
      px(ctx, 6, 3, 1, 2, '#e0f2fe'); px(ctx, 9, 2, 1, 3, '#e0f2fe');
    });
    this.items.ration = mk('#141418', (ctx) => {
      px(ctx, 4, 3, 8, 10, '#94a3b8');
      px(ctx, 4, 5, 8, 6, '#ea580c');
      px(ctx, 6, 7, 4, 2, '#fde047');
    });
    this.items.meat = mk('#240a0a', (ctx) => {
      pxEllipse(ctx, 8, 8, 6, 4.5, '#b91c1c');
      pxEllipse(ctx, 7, 7, 4.5, 3, '#ef4444');
      px(ctx, 10, 8, 3, 3, '#fef3c7');
    });
    // 灵泉锦鲤 (fish / spirit_carp — 珠白橘红丹顶锦鲤 + 飘逸分叉尾鳍 + 灵泉水滴，绝不与钓竿混用！)
    this.items.fish = mk('#0c1824', (ctx) => {
      // 左侧飘逸分叉橙白尾鳍
      px(ctx, 1, 5, 2, 3, '#fb923c');
      px(ctx, 1, 9, 2, 3, '#fb923c');
      px(ctx, 2, 6, 2, 5, '#fed7aa');
      // 背鳍与胸鳍（灵泉柔蓝白半透）
      px(ctx, 7, 3, 4, 2, '#fdba74');
      px(ctx, 7, 11, 3, 2, '#bae6fd');
      // 珠白锦鲤饱满鱼身
      pxEllipse(ctx, 9, 8, 5.2, 3.6, '#f8fafc');
      px(ctx, 5, 10, 7, 2, '#cbd5e1');
      // 经典红白锦鲤丹顶橘斑 + 金鳞光点
      px(ctx, 5, 6, 3, 3, '#f97316');
      px(ctx, 9, 5, 3, 3, '#ea580c');
      px(ctx, 10, 6, 2, 2, '#fb923c');
      px(ctx, 7, 7, 2, 1, '#fef08a');
      // 乌亮灵目与白高光
      px(ctx, 12, 7, 2, 2, '#0f172a');
      px(ctx, 12, 7, 1, 1, '#ffffff');
      // 灵泉碧水珠点缀
      px(ctx, 13, 3, 2, 2, '#38f9d7');
      px(ctx, 13, 3, 1, 1, '#ffffff');
    });
    this.items.spirit_carp = this.items.fish;
    this.items.bandage = mk('#121824', (ctx) => {
      px(ctx, 3, 4, 10, 8, '#f1f5f9');
      px(ctx, 7, 5, 2, 6, '#ef4444');
      px(ctx, 5, 7, 6, 2, '#ef4444');
    });
    this.items.antibiotic = mk('#0a1a24', (ctx) => {
      px(ctx, 3, 5, 5, 6, '#38bdf8');
      px(ctx, 8, 5, 5, 6, '#f8fafc');
      px(ctx, 4, 6, 3, 2, '#bae6fd');
    });
    this.items.pill_qi = mk('#180a26', (ctx) => {
      pxEllipse(ctx, 8, 8, 5, 5, '#9333ea');
      pxEllipse(ctx, 7, 7, 3.5, 3.5, '#c084fc');
      px(ctx, 6, 5, 2, 2, '#ffffff');
    });
    this.items.pill_foundation = mk('#241806', (ctx) => {
      pxEllipse(ctx, 8, 8, 5.5, 5.5, '#d97706');
      pxEllipse(ctx, 7, 7, 4, 4, '#facc15');
      px(ctx, 6, 5, 2, 2, '#ffffff');
    });
    this.items.pill_sanity = mk('#0a1f16', (ctx) => {
      px(ctx, 4, 6, 8, 7, '#15803d');
      px(ctx, 5, 6, 6, 2, '#86efac');
      px(ctx, 7, 3, 1, 2, '#e0f2fe');
      px(ctx, 9, 2, 1, 3, '#e0f2fe');
    });
    this.items.boss_talisman = mk('#240808', (ctx) => {
      px(ctx, 4, 2, 8, 12, '#dc2626');
      px(ctx, 5, 3, 6, 10, '#facc15');
      px(ctx, 6, 5, 4, 2, '#dc2626');
      px(ctx, 7, 7, 2, 5, '#dc2626');
    });
    this.items.cyber_noodles = mk('#121224', (ctx) => {
      px(ctx, 4, 6, 8, 8, '#1e293b');
      px(ctx, 4, 6, 8, 2, '#38f9d7');
      px(ctx, 5, 4, 6, 2, '#facc15');
      pxLine(ctx, 9, 2, 13, 5, '#e9c46a', 1);
    });
    // 青云灵酒（16×16 温润青瓷玉壶/酒葫芦 + 朱红流苏结 + 清辉高光！）
    this.items.spirit_wine = mk('#0c211e', (ctx) => {
      pxEllipse(ctx, 8, 11, 4.6, 3.6, '#1f7a6c');
      pxEllipse(ctx, 7.5, 10.5, 3.6, 2.8, '#4cc4ab');
      pxEllipse(ctx, 8, 6, 3.0, 2.3, '#2b9482');
      pxEllipse(ctx, 7.5, 5.5, 2.0, 1.5, '#7de8d2');
      px(ctx, 6, 9, 2, 3, '#d1fae5'); // 青瓷釉光
      px(ctx, 7, 2, 2, 2, '#c4864b'); // 木塞
      px(ctx, 6, 8, 4, 1, '#dc2626'); // 朱红葫芦腰绳
      px(ctx, 10, 8, 2, 3, '#ef4444'); // 红穗流苏
      px(ctx, 10, 11, 2, 1, '#facc15');
    });
    // 聚灵草木灰肥（16×16 粗麻灵肥布袋 + 红绳束口 + 溢出青金肥粉！）
    this.items.fertilizer = mk('#1c140c', (ctx) => {
      pxEllipse(ctx, 8, 10, 5.2, 4.4, '#a67c52');
      pxEllipse(ctx, 7.5, 9.5, 4.2, 3.4, '#c9a070');
      px(ctx, 6, 3, 4, 3, '#d8b482');
      px(ctx, 5, 5, 6, 2, '#dc2626'); // 红布袋束带
      px(ctx, 6, 8, 4, 4, '#64748b'); // 袋面草木灰印
      px(ctx, 7, 9, 2, 2, '#4ade80'); // 灵芽标
      // 袋口溢出肥粉与灵光点
      px(ctx, 7, 2, 2, 1, '#cbd5e1');
      px(ctx, 12, 5, 2, 2, '#86efac');
      px(ctx, 3, 6, 1, 2, '#fde047');
    });
    // 金纹干芝（16×16 醇红风干灵芝伞盖 + 醒目流金生长纹！）
    this.items.dried_lingzhi = mk('#240a0a', (ctx) => {
      px(ctx, 6, 10, 4, 5, '#7c2d12');
      px(ctx, 7, 10, 2, 4, '#b45309');
      pxEllipse(ctx, 8, 8, 6.2, 3.8, '#991b1b');
      pxEllipse(ctx, 8, 7, 5.2, 3.0, '#dc2626');
      pxEllipse(ctx, 8, 6, 3.5, 1.8, '#f59e0b');
      // 醒目金纹环带
      px(ctx, 3, 7, 10, 1, '#facc15');
      px(ctx, 5, 5, 6, 1, '#fef08a');
      px(ctx, 7, 4, 2, 1, '#ffffff');
    });
    // v3.4.0 新田园建筑 16×16 清晰小图标（供营造面板与快捷栏高清显示）
    this.items.shipping_bin = mk('#211308', (ctx) => {
      px(ctx, 2, 5, 12, 9, '#b87a42');
      px(ctx, 2, 3, 12, 4, '#e0a869');
      px(ctx, 3, 4, 1, 10, '#475569');
      px(ctx, 12, 4, 1, 10, '#475569');
      px(ctx, 6, 7, 4, 4, '#facc15');
      px(ctx, 7, 8, 2, 2, '#fef9c3');
    });
    this.items.spirit_sluice = mk('#101820', (ctx) => {
      px(ctx, 2, 4, 12, 10, '#64748b');
      px(ctx, 2, 7, 12, 4, '#38bdf8');
      px(ctx, 6, 3, 4, 11, '#b87a42');
      px(ctx, 10, 2, 3, 2, '#ef4444');
    });
    this.items.ferment_barrel = mk('#21120a', (ctx) => {
      pxEllipse(ctx, 8, 9, 5.5, 5.5, '#ba7c42');
      px(ctx, 3, 6, 10, 2, '#ea580c');
      px(ctx, 3, 11, 10, 2, '#ea580c');
      px(ctx, 6, 8, 4, 3, '#fef3c7');
      px(ctx, 7, 9, 2, 1, '#b91c1c');
    });
    this.items.drying_rack = mk('#1f140a', (ctx) => {
      px(ctx, 2, 4, 2, 10, '#a86b36');
      px(ctx, 12, 4, 2, 10, '#a86b36');
      px(ctx, 2, 5, 12, 4, '#d9a45b');
      px(ctx, 2, 10, 12, 2, '#b88346');
      px(ctx, 4, 5, 3, 2, '#dc2626'); px(ctx, 5, 5, 2, 1, '#facc15');
      px(ctx, 9, 5, 3, 2, '#dc2626'); px(ctx, 10, 5, 2, 1, '#facc15');
      px(ctx, 5, 11, 2, 3, '#4ade80'); px(ctx, 9, 11, 2, 3, '#4ade80');
    });
    this.items.iced_americano_qi = mk('#0e1520', (ctx) => {
      px(ctx, 4, 5, 8, 9, '#78350f');
      px(ctx, 4, 5, 8, 2, '#bae6fd');
      px(ctx, 9, 2, 2, 5, '#38f9d7');
    });
    this.items.mech_repair_kit = mk('#0b1626', (ctx) => {
      px(ctx, 2, 5, 12, 9, '#1d4ed8');
      px(ctx, 5, 3, 6, 2, '#e9c46a');
      px(ctx, 6, 8, 4, 3, '#38f9d7');
    });
    this.items.pill_nine_turn = mk('#241806', (ctx) => {
      pxRing(ctx, 8, 8, 6, 6, 4, 4, '#38f9d7');
      pxEllipse(ctx, 8, 8, 4, 4, '#facc15');
      px(ctx, 7, 6, 2, 2, '#ffffff');
    });

    // === 护甲与法宝 16×16 HD 像素图标（供背包仓库装备槽展示！）===
    const makeArmorIcon = (main, hi, trim, core = null) => mk('#0c1018', (ctx) => {
      px(ctx, 3, 3, 10, 10, main);
      px(ctx, 1, 4, 3, 5, main);
      px(ctx, 12, 4, 3, 5, main);
      px(ctx, 4, 4, 8, 8, hi);
      px(ctx, 6, 3, 4, 2, '#0c1018'); // 领口
      px(ctx, 6, 5, 4, 8, trim);
      px(ctx, 3, 10, 10, 2, trim);
      if (core) px(ctx, 7, 6, 2, 2, core);
    });
    this.items.cloth_robe     = makeArmorIcon('#1f5e56', '#2a7f74', '#e9c46a');
    this.items.tac_robe       = makeArmorIcon('#334155', '#475569', '#e9c46a', '#38bdf8');
    this.items.xuan_armor     = makeArmorIcon('#475569', '#94a3b8', '#e9c46a', '#f97316');
    this.items.cyber_immortal = makeArmorIcon('#1e3a8a', '#38bdf8', '#e9c46a', '#38f9d7');

    this.items.jade_pendant = mk('#071d18', (ctx) => {
      px(ctx, 7, 2, 2, 2, '#ef4444');
      pxRing(ctx, 8, 8, 5, 5, 2, 2, '#14b8a6');
      pxRing(ctx, 8, 8, 4, 4, 2.2, 2.2, '#38f9d7');
      px(ctx, 6, 5, 2, 1, '#ffffff');
      px(ctx, 7, 13, 2, 2, '#ef4444');
    });
    this.items.wind_wheels = mk('#1c0d06', (ctx) => {
      pxRing(ctx, 8, 8, 5.5, 5.5, 3, 3, '#ea580c');
      pxRing(ctx, 8, 8, 4.5, 4.5, 3, 3, '#facc15');
      px(ctx, 7, 3, 2, 10, '#fef08a');
      px(ctx, 3, 7, 10, 2, '#fef08a');
      px(ctx, 7, 7, 2, 2, '#38f9d7');
    });
    this.items.gas_mask = mk('#0d1218', (ctx) => {
      pxEllipse(ctx, 8, 7, 5, 5, '#475569');
      px(ctx, 4, 5, 3, 3, '#38bdf8');
      px(ctx, 9, 5, 3, 3, '#38bdf8');
      px(ctx, 6, 9, 4, 4, '#334155');
      px(ctx, 7, 10, 2, 2, '#38f9d7');
    });
    this.items.drone_shield = mk('#091322', (ctx) => {
      pxEllipse(ctx, 8, 8, 6, 4.5, '#e9c46a');
      pxEllipse(ctx, 8, 8, 4.5, 3, '#1e3a8a');
      pxEllipse(ctx, 8, 8, 2.5, 2, '#38f9d7');
      px(ctx, 7, 7, 2, 1, '#ffffff');
    });

    // === 军工量产兵装 16×16 HD 像素图标 (制式玄铁军备 & 破城火炮套件) ===
    this.items.war_gear = mk('#100c14', (ctx) => {
      // 斜插玄铁剑刃
      pxLine(ctx, 12, 2, 4, 12, '#cbd5e1', 2);
      pxLine(ctx, 12, 2, 5, 11, '#ffffff', 1);
      // 居中玄铁包金战盾
      px(ctx, 4, 4, 8, 8, '#334155');
      px(ctx, 5, 5, 6, 6, '#64748b');
      px(ctx, 4, 4, 8, 2, '#e9c46a');
      px(ctx, 6, 7, 4, 4, '#b91c1c');
      px(ctx, 7, 8, 2, 2, '#fde047');
    });
    this.items.siege_kit = mk('#180e08', (ctx) => {
      // 重型破城黑火药铁球弹 + 铜箍 + 点燃引信
      pxEllipse(ctx, 7, 9, 5, 5, '#1e293b');
      pxEllipse(ctx, 6, 8, 3.5, 3.5, '#475569');
      px(ctx, 4, 8, 7, 2, '#e9c46a');
      px(ctx, 5, 6, 2, 2, '#94a3b8');
      pxLine(ctx, 10, 5, 13, 2, '#d4a373', 2);
      px(ctx, 12, 1, 3, 3, '#f97316');
      px(ctx, 13, 1, 2, 2, '#fef08a');
    });

    // === v3.5.0 军械库 4 项独立军械成品 + 军械库 16×16 HD 像素图标 ===
    // 1) 制式玄铁甲 (army_armor) — 铁灰札甲双肩护铠 + 旧铜金胸扣 + 青玉护心镜
    this.items.army_armor = mk('#0d1118', (ctx) => {
      // 双肩宽厚玄铁肩甲
      px(ctx, 2, 3, 4, 5, '#475569');
      px(ctx, 10, 3, 4, 5, '#475569');
      px(ctx, 2, 3, 3, 2, '#94a3b8');
      px(ctx, 11, 3, 3, 2, '#94a3b8');
      px(ctx, 2, 6, 4, 1, '#d4a652');
      px(ctx, 10, 6, 4, 1, '#d4a652');
      // 胸甲主体与立领铜边
      px(ctx, 4, 3, 8, 10, '#334155');
      px(ctx, 5, 4, 6, 8, '#64748b');
      px(ctx, 5, 3, 6, 2, '#d4a652');
      px(ctx, 6, 3, 4, 1, '#fef08a');
      // 胸口青玉护心灵镜 + 腹甲札片纹
      px(ctx, 6, 6, 4, 3, '#1f6c5a');
      px(ctx, 7, 6, 2, 2, '#38f9d7');
      px(ctx, 5, 10, 6, 1, '#d4a652');
      px(ctx, 4, 11, 8, 3, '#1e293b');
      px(ctx, 5, 12, 2, 2, '#475569');
      px(ctx, 9, 12, 2, 2, '#475569');
      px(ctx, 7, 11, 2, 3, '#d4a652');
    });

    // 2) 灵能步枪 (army_rifle) — 经典清晰步枪剪影：蜂蜜木质肩托 + 下挂弹匣 + 玄铁长枪管 + 1px 青玉导能槽 + 铜瞄准镜
    this.items.army_rifle = mk('#0b1018', (ctx) => {
      // 左侧经典阶梯木质肩托与握把
      px(ctx, 1, 8, 3, 5, '#78350f');
      px(ctx, 2, 8, 2, 4, '#b45309');
      px(ctx, 1, 8, 3, 1, '#d97706');
      px(ctx, 4, 7, 3, 4, '#92400e');
      px(ctx, 4, 10, 2, 3, '#78350f'); // 倾斜握把
      // 玄铁机匣与长枪管（微仰指向右上，辨识度极高）
      px(ctx, 5, 6, 6, 4, '#334155');
      px(ctx, 6, 6, 5, 2, '#64748b');
      px(ctx, 10, 5, 5, 3, '#475569');
      px(ctx, 10, 5, 5, 1, '#cbd5e1');
      px(ctx, 14, 4, 1, 4, '#94a3b8'); // 枪口制退器
      // 灵能青玉能量导轨与充能窗
      px(ctx, 7, 7, 6, 1, '#38f9d7');
      px(ctx, 9, 6, 4, 1, '#14b8a6');
      // 顶部旧铜金瞄准镜与下方微弯弹匣
      px(ctx, 6, 4, 4, 2, '#b45309');
      px(ctx, 7, 4, 2, 1, '#fef08a');
      px(ctx, 8, 10, 2, 3, '#1e293b');
      px(ctx, 9, 10, 1, 3, '#64748b');
      px(ctx, 8, 12, 2, 1, '#d4a652');
    });

    // 3) 破城冲车箱 (siege_ram_crate) — 铁箍原木军械大箱 + 正面鎏金青铜撞锤徽记
    this.items.siege_ram_crate = mk('#1a1008', (ctx) => {
      // 铁包边厚重军械原木箱体
      px(ctx, 2, 3, 12, 11, '#5c3310');
      px(ctx, 3, 4, 10, 9, '#a66f41');
      px(ctx, 3, 4, 10, 2, '#cf9863');
      // 四角玄铁护角与上下加固铁带
      px(ctx, 2, 3, 12, 2, '#334155');
      px(ctx, 2, 12, 12, 2, '#334155');
      px(ctx, 2, 3, 2, 11, '#475569');
      px(ctx, 12, 3, 2, 11, '#475569');
      // 箱面中央鎏金破城冲车撞锤浮雕徽记
      px(ctx, 4, 7, 6, 3, '#78350f');
      px(ctx, 5, 7, 4, 2, '#d4a652');
      px(ctx, 9, 6, 3, 5, '#e9c46a');
      px(ctx, 10, 7, 2, 3, '#fef08a');
      px(ctx, 11, 8, 1, 1, '#f97316'); // 撞尖炽点
    });

    // 4) 破城火炮箱 (siege_cannon_crate) — 玄铁军工重炮箱 + 朱砂火器警戒条 + 铜炮徽记
    this.items.siege_cannon_crate = mk('#0f131b', (ctx) => {
      // 玄铁重装军火箱体 + 金角箍
      px(ctx, 2, 3, 12, 11, '#1e293b');
      px(ctx, 3, 4, 10, 9, '#334155');
      px(ctx, 3, 4, 10, 2, '#475569');
      // 上下朱砂火器警示条纹
      px(ctx, 3, 4, 10, 1, '#d9534f');
      px(ctx, 3, 12, 10, 1, '#b91c1c');
      // 四角旧铜金护包
      px(ctx, 2, 3, 2, 2, '#d4a652');
      px(ctx, 12, 3, 2, 2, '#d4a652');
      px(ctx, 2, 12, 2, 2, '#d4a652');
      px(ctx, 12, 12, 2, 2, '#d4a652');
      // 箱面中央微仰重炮身 + 轮徽浮雕
      pxLine(ctx, 4, 10, 11, 6, '#cbd5e1', 2);
      px(ctx, 10, 5, 2, 3, '#e9c46a');
      px(ctx, 11, 6, 1, 1, '#fef08a');
      px(ctx, 6, 9, 3, 3, '#b45309');
      px(ctx, 7, 10, 1, 1, '#f0cf82');
    });

    // 5) 宗门军械库 16×16 建造/物品图标 (armory)
    this.items.armory = mk('#10141c', (ctx) => {
      // 青瓦飞檐顶
      px(ctx, 2, 4, 12, 3, '#324861');
      px(ctx, 4, 2, 8, 3, '#597a9c');
      px(ctx, 1, 4, 2, 2, '#d4a652');
      px(ctx, 13, 4, 2, 2, '#d4a652');
      px(ctx, 4, 2, 8, 1, '#e9c46a');
      // 灰石墙 + 铁灰库门 + 青玉印锁
      px(ctx, 3, 7, 10, 7, '#cbd5e1');
      px(ctx, 3, 7, 2, 7, '#475569');
      px(ctx, 11, 7, 2, 7, '#475569');
      px(ctx, 5, 8, 6, 6, '#334155');
      px(ctx, 6, 9, 4, 4, '#64748b');
      px(ctx, 7, 10, 2, 2, '#38f9d7');
      px(ctx, 2, 13, 12, 2, '#475569');
    });

    // === 6 种可复用修仙术法卷轴 16×16 HD 像素图标 (绫罗金轴 + 元素灵印) ===
    const makeScrollIcon = (silk, silkHi, seal, glint) => mk('#16100a', (ctx) => {
      // 上下鎏金玉卷轴杆
      px(ctx, 2, 2, 12, 2, '#b45309'); px(ctx, 3, 2, 10, 1, '#fef08a');
      px(ctx, 2, 12, 12, 2, '#b45309'); px(ctx, 3, 12, 10, 1, '#e9c46a');
      px(ctx, 1, 2, 2, 2, '#38f9d7'); px(ctx, 13, 2, 2, 2, '#38f9d7');
      px(ctx, 1, 12, 2, 2, '#38f9d7'); px(ctx, 13, 12, 2, 2, '#38f9d7');
      // 展开丝绸卷面
      px(ctx, 3, 4, 10, 8, silk);
      px(ctx, 4, 4, 8, 7, silkHi);
      // 中央发光元素灵印
      px(ctx, 6, 5, 4, 6, seal);
      px(ctx, 5, 6, 6, 4, seal);
      px(ctx, 7, 6, 2, 3, glint);
    });
    this.items.scroll_fireball    = makeScrollIcon('#9a3412', '#f97316', '#facc15', '#ffffff');
    this.items.scroll_sword_rain  = makeScrollIcon('#0f766e', '#2dd4bf', '#e0f2fe', '#ffffff');
    this.items.scroll_heal_array  = makeScrollIcon('#166534', '#4ade80', '#fef08a', '#ffffff');
    this.items.scroll_lightning   = makeScrollIcon('#1e3a8a', '#3b82f6', '#fde047', '#ffffff');
    this.items.scroll_meteor      = makeScrollIcon('#7f1d1d', '#dc2626', '#fb923c', '#fef08a');
    this.items.scroll_star_domain = makeScrollIcon('#4c1d95', '#a855f7', '#38f9d7', '#ffffff');

    // === 3 种重型科技/军工武器 16×16 HD 像素图标 ===
    // 1) 天工单兵破城炮
    this.items.heavy_cannon = mk('#0c0f16', (ctx) => {
      px(ctx, 2, 5, 12, 6, '#334155');
      px(ctx, 3, 6, 10, 4, '#64748b');
      px(ctx, 3, 6, 10, 1, '#cbd5e1');
      px(ctx, 4, 5, 2, 6, '#e9c46a');
      px(ctx, 10, 5, 2, 6, '#e9c46a');
      px(ctx, 13, 5, 2, 6, '#f97316'); // 炮口炽光
      px(ctx, 14, 6, 1, 4, '#fef08a');
      px(ctx, 4, 11, 4, 3, '#78350f'); // 握把支架
    });
    // 2) 电磁轨道贯穿炮
    this.items.railgun = mk('#070d1a', (ctx) => {
      px(ctx, 1, 4, 14, 3, '#1e3a8a');
      px(ctx, 1, 9, 14, 3, '#1e3a8a');
      px(ctx, 2, 5, 13, 1, '#93c5fd');
      px(ctx, 2, 7, 13, 2, '#38f9d7'); // 中央高亮电磁加速轨
      px(ctx, 5, 7, 8, 1, '#ffffff');
      px(ctx, 1, 6, 4, 5, '#334155');
      px(ctx, 3, 11, 3, 3, '#475569');
    });
    // 3) 天基轨道离子信标
    this.items.orbital_beacon = mk('#081020', (ctx) => {
      px(ctx, 7, 1, 2, 7, '#38f9d7'); // 冲天激光束
      px(ctx, 7, 1, 1, 6, '#ffffff');
      pxEllipse(ctx, 8, 9, 5, 3, '#e9c46a');
      pxEllipse(ctx, 8, 8, 3.5, 2, '#1d4ed8');
      px(ctx, 7, 7, 2, 2, '#38f9d7');
      px(ctx, 5, 11, 6, 3, '#334155');
      px(ctx, 4, 13, 8, 2, '#64748b');
    });

    // === v2.0 扩展种子、高阶仙植、星辰材料与极品丹茶 (16×16 HD 像素图标) ===
    // 6. 蟠桃仙种：粉金锦袋 + 娇嫩蟠桃纹徽
    this.items.seed_peach = makeSeedIcon('#9e5365', '#e8b4bc', '#f43f5e', (ctx) => {
      px(ctx, 6, 6, 4, 1, '#22c55e');
      px(ctx, 5, 7, 6, 4, '#fb7185');
      px(ctx, 6, 8, 4, 3, '#f43f5e');
      px(ctx, 6, 7, 2, 2, '#fde047');
    });
    // 7. 星辰花种：深靛星纱袋 + 璀璨金心四芒星花（与寒冰莲种 100% 迥异！）
    this.items.seed_starflower = makeSeedIcon('#26285e', '#4338ca', '#818cf8', (ctx) => {
      px(ctx, 7, 6, 2, 6, '#38bdf8');
      px(ctx, 5, 8, 6, 2, '#38bdf8');
      px(ctx, 7, 8, 2, 2, '#facc15');
      px(ctx, 7, 8, 1, 1, '#ffffff');
    });
    // 8. 量子菌孢：深紫密闭孢囊袋 + 荧光紫青菌伞
    this.items.seed_quantumshroom = makeSeedIcon('#3b175e', '#6d28d9', '#c084fc', (ctx) => {
      px(ctx, 7, 10, 2, 2, '#e0e7ff');
      px(ctx, 5, 7, 6, 3, '#a855f7');
      px(ctx, 6, 6, 4, 2, '#c084fc');
      px(ctx, 6, 7, 1, 1, '#38f9d7');
      px(ctx, 9, 8, 1, 1, '#ffffff');
    });
    this.items.seed_peach_fruit    = this.items.seed_peach;
    this.items.seed_star_flower    = this.items.seed_starflower;
    this.items.seed_quantum_shroom = this.items.seed_quantumshroom;

    this.items.peach_fruit = mk('#240a10', (ctx) => {
      px(ctx, 6, 2, 5, 2, '#22c55e');
      pxEllipse(ctx, 8, 9, 5.5, 5, '#f43f5e');
      pxEllipse(ctx, 7, 8, 4, 3.5, '#fb7185');
      pxEllipse(ctx, 6, 6, 2.5, 2, '#fde047');
      px(ctx, 5, 5, 1, 1, '#ffffff');
    });
    this.items.star_flower = mk('#081228', (ctx) => {
      px(ctx, 7, 2, 2, 12, '#38bdf8');
      px(ctx, 2, 7, 12, 2, '#38bdf8');
      px(ctx, 4, 4, 8, 8, '#6366f1');
      px(ctx, 6, 6, 4, 4, '#facc15');
      px(ctx, 7, 7, 2, 2, '#ffffff');
    });
    this.items.quantum_shroom = mk('#140826', (ctx) => {
      px(ctx, 6, 9, 4, 5, '#e0e7ff');
      pxEllipse(ctx, 8, 7, 6, 4, '#7c3aed');
      pxEllipse(ctx, 8, 6, 4.5, 2.5, '#c084fc');
      px(ctx, 5, 5, 2, 2, '#38f9d7');
      px(ctx, 10, 5, 2, 2, '#ffffff');
    });
    this.items.alloy_plate = mk('#0a1020', (ctx) => {
      px(ctx, 2, 3, 12, 10, '#334155');
      px(ctx, 3, 4, 10, 8, '#64748b');
      px(ctx, 3, 4, 10, 2, '#cbd5e1');
      px(ctx, 5, 6, 6, 4, '#1e3a8a');
      px(ctx, 6, 7, 4, 2, '#38f9d7');
      px(ctx, 3, 4, 2, 2, '#facc15');
      px(ctx, 11, 10, 2, 2, '#facc15');
    });
    this.items.dragon_scale = mk('#071824', (ctx) => {
      pxEllipse(ctx, 8, 8, 5.5, 6, '#0284c7');
      pxEllipse(ctx, 8, 7, 4, 4.5, '#38bdf8');
      px(ctx, 6, 4, 4, 3, '#a5f3fc');
      px(ctx, 7, 5, 2, 2, '#ffffff');
      px(ctx, 6, 11, 4, 2, '#e9c46a');
    });
    this.items.peach_elixir = mk('#240914', (ctx) => {
      px(ctx, 6, 2, 4, 2, '#e9c46a');
      px(ctx, 7, 4, 2, 2, '#fde047');
      pxEllipse(ctx, 8, 10, 5, 4.5, '#db2777');
      pxEllipse(ctx, 8, 9, 3.5, 3, '#fb7185');
      px(ctx, 6, 7, 2, 2, '#fef08a');
    });
    this.items.star_tea = mk('#0a1526', (ctx) => {
      pxEllipse(ctx, 8, 11, 5.5, 3, '#1e3a8a');
      px(ctx, 3, 7, 10, 4, '#2563eb');
      px(ctx, 4, 7, 8, 2, '#38f9d7');
      px(ctx, 6, 3, 1, 3, '#fef08a');
      px(ctx, 9, 2, 1, 4, '#bae6fd');
      px(ctx, 7, 8, 2, 1, '#ffffff');
    });
    this.items.void_crystal = mk('#120624', (ctx) => {
      px(ctx, 6, 2, 4, 12, '#7c3aed');
      px(ctx, 4, 5, 8, 6, '#9333ea');
      px(ctx, 6, 4, 4, 7, '#c084fc');
      px(ctx, 7, 3, 2, 4, '#38f9d7');
      px(ctx, 7, 4, 1, 2, '#ffffff');
    });
    this.items.shield_core = mk('#081424', (ctx) => {
      pxRing(ctx, 8, 8, 6, 6, 4, 4, '#38bdf8');
      pxRing(ctx, 8, 8, 4.5, 4.5, 3, 3, '#e9c46a');
      pxEllipse(ctx, 8, 8, 3, 3, '#38f9d7');
      px(ctx, 7, 7, 2, 2, '#ffffff');
    });
    // 灵肉干（琥珀酱香绑绳肉脯）
    this.items.spirit_jerky = mk('#240d08', (ctx) => {
      px(ctx, 3, 4, 10, 8, '#991b1b');
      px(ctx, 4, 5, 8, 6, '#dc2626');
      px(ctx, 5, 6, 6, 2, '#fb923c');
      px(ctx, 7, 3, 2, 10, '#e9c46a'); // 扎绳
      px(ctx, 5, 5, 2, 1, '#fef08a');
    });
    // 星辰灵糕（宫廷蓝金星纹仙糕）
    this.items.star_cake = mk('#0c1226', (ctx) => {
      px(ctx, 3, 4, 10, 9, '#1e3a8a');
      px(ctx, 4, 5, 8, 7, '#3b82f6');
      px(ctx, 3, 4, 10, 2, '#e9c46a');
      px(ctx, 7, 6, 2, 5, '#fef08a');
      px(ctx, 5, 8, 6, 1, '#fef08a');
      px(ctx, 7, 8, 2, 1, '#ffffff');
    });
    // 量子灵菇煲（紫青灵菌温补陶煲）
    this.items.quantum_stew = mk('#140a24', (ctx) => {
      pxEllipse(ctx, 8, 10, 6, 4, '#334155');
      px(ctx, 3, 8, 10, 3, '#475569');
      pxEllipse(ctx, 8, 8, 5, 2.5, '#7c3aed');
      px(ctx, 5, 7, 3, 2, '#38f9d7');
      px(ctx, 9, 6, 3, 2, '#f0abfc');
      px(ctx, 6, 3, 1, 2, '#a5f3fc');
      px(ctx, 10, 2, 1, 3, '#ddd6fe');
    });
    // 玄晶龙魄丹（寒晶鎏金龙魂仙丹）
    this.items.dragon_pill = mk('#061524', (ctx) => {
      pxRing(ctx, 8, 8, 6, 6, 4.2, 4.2, '#e9c46a');
      pxEllipse(ctx, 8, 8, 4.5, 4.5, '#0284c7');
      pxEllipse(ctx, 7, 7, 3, 3, '#38f9d7');
      px(ctx, 6, 5, 2, 2, '#ffffff');
    });
    // 虚空凝神液（星穹紫晶药剂瓶）
    this.items.void_tonic = mk('#120724', (ctx) => {
      px(ctx, 6, 2, 4, 2, '#e9c46a');
      px(ctx, 7, 4, 2, 2, '#cbd5e1');
      pxEllipse(ctx, 8, 10, 5, 4.5, '#581c87');
      pxEllipse(ctx, 8, 10, 3.8, 3.2, '#a855f7');
      px(ctx, 6, 8, 4, 1, '#38f9d7');
      px(ctx, 6, 9, 2, 2, '#ffffff');
    });
    // 清心翠玉香（青玉盘香 + 袅袅青烟）
    this.items.jade_incense = mk('#081a18', (ctx) => {
      pxEllipse(ctx, 8, 11, 5.5, 3, '#b45309');
      px(ctx, 4, 10, 8, 2, '#e9c46a');
      px(ctx, 6, 6, 1, 5, '#14b8a6');
      px(ctx, 9, 5, 1, 6, '#38f9d7');
      px(ctx, 6, 3, 2, 2, '#ccfbf1');
      px(ctx, 9, 2, 2, 2, '#ffffff');
    });
    // 雨后野生小灵菇 (16×16 采集图标)
    this.items.wild_shroom = mk('#14100a', (ctx) => {
      px(ctx, 6, 9, 4, 5, '#f8fafc');
      pxEllipse(ctx, 8, 7, 5.5, 4, '#d97706');
      pxEllipse(ctx, 8, 6, 4.2, 2.6, '#f59e0b');
      px(ctx, 5, 5, 2, 2, '#fef08a');
      px(ctx, 10, 6, 2, 1, '#fef9c3');
      px(ctx, 3, 11, 3, 3, '#38f9d7');
    });
    this.items.mushroom = this.items.wild_shroom;

    // === v2.5 垂钓奇珍与四季佳节专属 16×16 HD 像素图标 ===
    // 1) 锦鲤灵龙 (dragon_koi — 朱红流金锦鲤龙身 + 金须翠鳍)
    this.items.dragon_koi = mk('#1e0808', (ctx) => {
      px(ctx, 2, 7, 4, 4, '#f59e0b');      // 飘逸金尾鳍
      px(ctx, 1, 6, 2, 2, '#fef08a');
      pxEllipse(ctx, 9, 8, 5.2, 3.6, '#dc2626'); // 朱红龙鲤躯干
      pxEllipse(ctx, 9, 7, 4.0, 2.4, '#f97316');
      px(ctx, 6, 6, 4, 2, '#fef08a');      // 鎏金龙鳞斑
      px(ctx, 8, 4, 3, 2, '#38f9d7');      // 青玉背鳍
      px(ctx, 12, 7, 2, 2, '#0f172a');     // 炯炯灵目
      px(ctx, 12, 7, 1, 1, '#ffffff');
      px(ctx, 13, 10, 2, 2, '#facc15');    // 金龙须
    });
    // 2) 沧海灵珠 (void_pearl — 碧蓝幽紫沧海秘珠 + 青金星环)
    this.items.void_pearl = mk('#070c1e', (ctx) => {
      pxRing(ctx, 8, 8, 6, 6, 4.5, 4.5, '#38f9d7');
      pxEllipse(ctx, 8, 8, 4.8, 4.8, '#1d4ed8');
      pxEllipse(ctx, 7, 7, 3.6, 3.6, '#6366f1');
      pxEllipse(ctx, 6, 6, 2.2, 2.2, '#a5f3fc');
      px(ctx, 5, 5, 2, 2, '#ffffff');
      px(ctx, 11, 11, 2, 1, '#facc15');
    });
    // 3) 祈福孔明灯 (sky_lantern — 朱金灯笼纸罩 + 暖炽心火 + 竹框底座)
    this.items.sky_lantern = mk('#1e0c06', (ctx) => {
      px(ctx, 4, 2, 8, 9, '#dc2626');
      px(ctx, 5, 3, 6, 7, '#f97316');
      px(ctx, 6, 4, 4, 5, '#facc15');
      px(ctx, 7, 6, 2, 3, '#fef9c3');      // 炽亮灯芯
      px(ctx, 4, 2, 8, 1, '#e9c46a');      // 顶金沿
      px(ctx, 5, 11, 6, 2, '#78350f');     // 竹木底框
      px(ctx, 7, 12, 2, 2, '#f97316');     // 垂落火舌
    });
    // 4) 灵桂月饼 (festival_cake — 宫廷花边金饼 + 朱砂印纹 + 翠桂嫩叶)
    this.items.festival_cake = mk('#1c1006', (ctx) => {
      pxEllipse(ctx, 8, 8, 6, 5.5, '#b45309');
      pxEllipse(ctx, 8, 8, 5, 4.5, '#d97706');
      pxEllipse(ctx, 8, 7, 4, 3.5, '#f59e0b');
      px(ctx, 6, 6, 4, 4, '#991b1b');      // 朱印团花
      px(ctx, 7, 7, 2, 2, '#fef08a');
      px(ctx, 11, 3, 3, 2, '#22c55e');     // 桂花青叶
      px(ctx, 12, 4, 1, 1, '#fde047');     // 金桂花蕊
    });
    // 5) 秘境阵芯 (realm_core — 八角鎏金天枢外框 + 紫青星渊秘境晶核)
    this.items.realm_core = mk('#12061e', (ctx) => {
      pxRing(ctx, 8, 8, 6.2, 6.2, 4.2, 4.2, '#d97706');
      pxRing(ctx, 8, 8, 5.5, 5.5, 4.5, 4.5, '#facc15');
      pxEllipse(ctx, 8, 8, 4.4, 4.4, '#6d28d9');
      pxEllipse(ctx, 8, 8, 3.0, 3.0, '#c084fc');
      px(ctx, 7, 5, 2, 6, '#38f9d7');
      px(ctx, 5, 7, 6, 2, '#38f9d7');
      px(ctx, 7, 7, 2, 2, '#ffffff');
    });
    // 6) 续阵匣 (formation_patch_box — 朱漆鎏金八卦修阵宝匣，微启盖沿涌出青玉补阵灵光！)
    this.items.formation_patch_box = mk('#1a0c06', (ctx) => {
      px(ctx, 2, 6, 12, 8, '#7c2d12');      // 红木漆匣身
      px(ctx, 3, 7, 10, 6, '#9a3412');
      px(ctx, 2, 4, 12, 3, '#b45309');      // 微启雕花匣盖
      px(ctx, 3, 4, 10, 1, '#facc15');      // 匣盖金沿
      // 缝隙涌出的青玉续阵阵光与核心灵符
      px(ctx, 3, 6, 10, 2, '#38f9d7');
      px(ctx, 5, 5, 6, 2, '#a5f3fc');
      px(ctx, 7, 5, 2, 2, '#ffffff');
      // 四角包铜金扣 + 正面八卦铜锁
      px(ctx, 2, 12, 2, 2, '#e9c46a');
      px(ctx, 12, 12, 2, 2, '#e9c46a');
      px(ctx, 6, 9, 4, 3, '#e9c46a');
      px(ctx, 7, 10, 2, 1, '#38f9d7');
    });

    // v2.9 3 枚新道具 16×16 高清像素图标（共鸣阵芯 / 山灵安魂符 / 太古山灵精魄）
    // 7) 共鸣阵芯 (resonance_core — 八角赤铜金框 + 璀璨青玉共鸣晶核 + 四向阵针)
    this.items.resonance_core = mk('#140d07', (ctx) => {
      // 四向铜金共振探针
      px(ctx, 7, 1, 2, 3, '#facc15');
      px(ctx, 7, 12, 2, 3, '#facc15');
      px(ctx, 1, 7, 3, 2, '#facc15');
      px(ctx, 12, 7, 3, 2, '#facc15');
      // 八角锻铜外框与赤铜线圈
      px(ctx, 4, 3, 8, 10, '#92400e');
      px(ctx, 3, 4, 10, 8, '#b45309');
      px(ctx, 4, 4, 8, 8, '#ea580c');
      px(ctx, 4, 4, 8, 1, '#facc15');
      // 内嵌青玉灵石晶核
      px(ctx, 5, 5, 6, 6, '#0f766e');
      px(ctx, 6, 5, 4, 6, '#14b8a6');
      px(ctx, 5, 6, 6, 4, '#38f9d7');
      px(ctx, 6, 6, 4, 4, '#a5f3fc');
      px(ctx, 7, 7, 2, 2, '#ffffff');
    });

    // 8) 山灵安魂符 (mountain_charm — 鎏金宣纸灵符 + 青墨山峰篆印 + 朱砂印泥与碧玉流苏)
    this.items.mountain_charm = mk('#1a1006', (ctx) => {
      px(ctx, 4, 1, 8, 12, '#d97706');      // 金边符框
      px(ctx, 5, 2, 6, 10, '#fef3c7');      // 温润古宣符纸
      px(ctx, 6, 3, 4, 1, '#dc2626');       // 顶部朱砂敕印
      // 符面青墨「山」形安灵篆纹
      px(ctx, 7, 5, 2, 4, '#0f766e');
      px(ctx, 5, 7, 6, 2, '#0f766e');
      px(ctx, 6, 6, 1, 2, '#38f9d7');
      px(ctx, 9, 6, 1, 2, '#38f9d7');
      px(ctx, 7, 5, 2, 1, '#38f9d7');
      // 底部朱砂小印与青玉垂穗
      px(ctx, 7, 10, 2, 2, '#e11d48');
      px(ctx, 7, 13, 2, 2, '#38f9d7');
      px(ctx, 6, 14, 1, 1, '#14b8a6');
      px(ctx, 9, 14, 1, 1, '#14b8a6');
    });

    // 9) 太古山灵精魄 (guardian_essence — 旋转翡翠碧玉金环包裹的太古山灵光核！)
    this.items.guardian_essence = mk('#061512', (ctx) => {
      pxRing(ctx, 8, 8, 6.2, 6.2, 4.4, 4.4, '#10b981');
      pxRing(ctx, 8, 8, 5.5, 5.5, 4.5, 4.5, '#facc15');
      pxEllipse(ctx, 8, 8, 4.2, 4.2, '#047857');
      pxEllipse(ctx, 8, 8, 3.2, 3.2, '#38f9d7');
      pxEllipse(ctx, 8, 8, 1.8, 1.8, '#fef08a');
      px(ctx, 7, 7, 2, 2, '#ffffff');
      px(ctx, 3, 4, 2, 1, '#a7f3d0');
      px(ctx, 11, 11, 2, 1, '#fde047');
    });

    // ===== v3.0 33 枚全新 16×16 专属像素道具图标（医疗4 / 拆解零件6 / 赛博义体8 / 武器改装5 / 战车与母舰模块10）=====
    // --- A. 深度医疗品 (4) ---
    this.items.hemostatic_bandage = mk('#1a0c0c', (ctx) => {
      px(ctx, 2, 4, 12, 8, '#e2e8f0');
      px(ctx, 3, 5, 10, 6, '#f8fafc');
      px(ctx, 4, 4, 2, 8, '#cbd5e1'); px(ctx, 10, 4, 2, 8, '#cbd5e1');
      px(ctx, 7, 5, 2, 6, '#dc2626'); px(ctx, 5, 7, 6, 2, '#dc2626'); // 止血红十字
      px(ctx, 7, 7, 2, 2, '#fecaca');
    });
    this.items.antiseptic_elixir = mk('#071814', (ctx) => {
      px(ctx, 6, 1, 4, 3, '#b45309'); px(ctx, 7, 1, 2, 1, '#facc15'); // 丹瓶金塞
      px(ctx, 5, 4, 6, 2, '#cbd5e1');
      px(ctx, 3, 6, 10, 8, '#0f766e');
      px(ctx, 4, 7, 8, 6, '#14b8a6');
      px(ctx, 5, 8, 6, 4, '#38f9d7');
      px(ctx, 5, 7, 2, 3, '#ffffff');
      px(ctx, 8, 10, 2, 2, '#a7f3d0');
    });
    this.items.bone_splint = mk('#181007', (ctx) => {
      pxLine(ctx, 3, 13, 13, 3, '#92400e', 4);
      pxLine(ctx, 3, 13, 13, 3, '#d97706', 2);
      px(ctx, 5, 8, 4, 3, '#f8fafc'); // 固定白绷带绑箍
      px(ctx, 8, 5, 4, 3, '#e2e8f0');
      px(ctx, 6, 9, 2, 1, '#94a3b8');
    });
    this.items.meridian_salve = mk('#1a0d06', (ctx) => {
      px(ctx, 3, 6, 10, 8, '#7c2d12'); // 紫檀青玉温脉膏盒
      px(ctx, 4, 7, 8, 6, '#b45309');
      px(ctx, 4, 4, 8, 3, '#e9c46a');
      px(ctx, 5, 5, 6, 2, '#f97316'); // 暖橘温脉灵膏
      px(ctx, 6, 5, 4, 1, '#fef08a');
      px(ctx, 7, 2, 2, 2, '#fb923c'); // 温热灵气缕
    });

    // --- B. 颗粒拆解零件 (6) ---
    this.items.copper_wire = mk('#1a0c05', (ctx) => {
      pxRing(ctx, 8, 8, 6, 5, 3.2, 2.5, '#b45309');
      pxRing(ctx, 8, 8, 5.2, 4.2, 3.6, 2.8, '#ea580c');
      px(ctx, 4, 5, 3, 2, '#fdba74');
      px(ctx, 11, 11, 3, 2, '#f97316'); // 露头铜线尾
    });
    this.items.circuit_board = mk('#061a10', (ctx) => {
      px(ctx, 2, 2, 12, 12, '#065f46');
      px(ctx, 3, 3, 10, 10, '#047857');
      px(ctx, 5, 5, 5, 5, '#1e293b'); // 黑色主芯片
      px(ctx, 6, 6, 3, 3, '#334155');
      px(ctx, 3, 7, 2, 1, '#facc15'); px(ctx, 10, 7, 3, 1, '#facc15'); // 金色走线
      px(ctx, 7, 3, 1, 2, '#38f9d7'); px(ctx, 7, 10, 1, 3, '#facc15');
      px(ctx, 11, 3, 2, 2, '#facc15');
    });
    this.items.steel_bearing = mk('#0c1118', (ctx) => {
      pxRing(ctx, 8, 8, 6.2, 6.2, 3.5, 3.5, '#64748b');
      pxRing(ctx, 8, 8, 5.4, 5.4, 4.2, 4.2, '#cbd5e1');
      px(ctx, 7, 3, 2, 2, '#ffffff'); px(ctx, 7, 11, 2, 2, '#94a3b8');
      px(ctx, 3, 7, 2, 2, '#e2e8f0'); px(ctx, 11, 7, 2, 2, '#e2e8f0');
    });
    this.items.servo_motor = mk('#0b101a', (ctx) => {
      px(ctx, 3, 4, 10, 9, '#334155');
      px(ctx, 4, 5, 8, 7, '#475569');
      px(ctx, 5, 2, 6, 3, '#b45309'); px(ctx, 7, 1, 2, 3, '#facc15'); // 伺服转轴
      px(ctx, 5, 7, 6, 3, '#ea580c'); // 铜绕组
      px(ctx, 6, 8, 4, 1, '#38f9d7');
    });
    this.items.power_cell = mk('#07131d', (ctx) => {
      px(ctx, 4, 3, 8, 11, '#1e293b');
      px(ctx, 5, 4, 6, 9, '#0284c7');
      px(ctx, 6, 1, 4, 2, '#facc15'); // 正极铜帽
      px(ctx, 6, 6, 4, 2, '#38f9d7');
      px(ctx, 6, 9, 4, 2, '#a5f3fc');
      px(ctx, 7, 6, 2, 4, '#ffffff');
    });
    this.items.vein_microchip = mk('#061a1c', (ctx) => {
      // 灵脉微晶芯片（八角翡翠玉晶基板 + 四向青光灵脉总线 + 鎏金角针，与普通符箓芯片一眼区分！）
      px(ctx, 3, 4, 10, 8, '#0f766e');
      px(ctx, 4, 3, 8, 10, '#0f766e');
      px(ctx, 4, 4, 8, 8, '#134e4a');
      // 十字灵脉总线
      px(ctx, 7, 2, 2, 12, '#2dd4bf');
      px(ctx, 2, 7, 12, 2, '#2dd4bf');
      // 四角鎏金接口
      px(ctx, 3, 3, 2, 2, '#facc15'); px(ctx, 11, 3, 2, 2, '#facc15');
      px(ctx, 3, 11, 2, 2, '#facc15'); px(ctx, 11, 11, 2, 2, '#facc15');
      // 中央菱形灵晶核
      px(ctx, 6, 6, 4, 4, '#38f9d7');
      px(ctx, 7, 7, 2, 2, '#ffffff');
    });

    // --- C. 8 项赛博灵枢义体芯片 ---
    const mkBionic = (coreCol, accentCol, drawInner) => mk('#080d18', (ctx) => {
      px(ctx, 2, 2, 12, 12, '#1e293b');
      px(ctx, 3, 3, 10, 10, '#334155');
      px(ctx, 2, 2, 3, 1, '#e9c46a'); px(ctx, 11, 2, 3, 1, '#e9c46a');
      px(ctx, 2, 13, 3, 1, '#e9c46a'); px(ctx, 11, 13, 3, 1, '#e9c46a');
      px(ctx, 4, 4, 8, 8, '#0f172a');
      drawInner(ctx, coreCol, accentCol);
    });
    this.items.bionic_night_eye = mkBionic('#10b981', '#38f9d7', (ctx, c, a) => {
      pxEllipse(ctx, 8, 8, 4.2, 3, c);
      pxEllipse(ctx, 8, 8, 2.2, 2.2, a);
      px(ctx, 7, 7, 2, 2, '#ffffff');
    });
    this.items.bionic_exo_tendon = mkBionic('#f97316', '#facc15', (ctx, c, a) => {
      pxLine(ctx, 5, 11, 8, 5, c, 2);
      pxLine(ctx, 8, 5, 11, 11, a, 2);
      px(ctx, 7, 4, 2, 2, '#ffffff');
    });
    this.items.bionic_em_shield = mkBionic('#0284c7', '#38bdf8', (ctx, c, a) => {
      px(ctx, 5, 4, 6, 6, c);
      px(ctx, 6, 10, 4, 2, a);
      px(ctx, 6, 5, 4, 4, a);
      px(ctx, 7, 6, 2, 2, '#ffffff');
    });
    this.items.bionic_stealth_dampener = mkBionic('#6d28d9', '#c084fc', (ctx, c, a) => {
      pxRing(ctx, 8, 8, 3.8, 3.8, 2, 2, c);
      px(ctx, 5, 8, 6, 1, a);
      px(ctx, 7, 6, 2, 4, '#38f9d7');
    });
    this.items.bionic_neural_overclock = mkBionic('#e11d48', '#facc15', (ctx, c, a) => {
      px(ctx, 7, 4, 3, 4, a);
      px(ctx, 5, 7, 6, 2, '#ffffff');
      px(ctx, 6, 9, 3, 3, c);
    });
    this.items.bionic_dantian_cell = mkBionic('#0d9488', '#fef08a', (ctx, c, a) => {
      pxEllipse(ctx, 8, 8, 3.5, 3.5, c);
      pxEllipse(ctx, 8, 8, 2, 2, a);
      px(ctx, 7, 7, 2, 2, '#ffffff');
    });
    this.items.bionic_nano_hemostat = mkBionic('#dc2626', '#fb7185', (ctx, c, a) => {
      px(ctx, 7, 4, 2, 8, c); px(ctx, 4, 7, 8, 2, c);
      px(ctx, 7, 6, 2, 4, a); px(ctx, 7, 7, 2, 2, '#ffffff');
    });
    this.items.bionic_portable_furnace = mkBionic('#ea580c', '#fde047', (ctx, c, a) => {
      px(ctx, 5, 7, 6, 5, c);
      px(ctx, 6, 5, 4, 5, a);
      px(ctx, 7, 6, 2, 3, '#ffffff');
    });

    // --- D. 5 种武器/法宝改装配件 ---
    this.items.mod_silencer = mk('#0a0e16', (ctx) => {
      px(ctx, 2, 6, 12, 4, '#334155');
      px(ctx, 3, 6, 10, 2, '#64748b');
      px(ctx, 5, 6, 1, 4, '#0f172a'); px(ctx, 8, 6, 1, 4, '#0f172a'); px(ctx, 11, 6, 1, 4, '#0f172a');
      px(ctx, 2, 7, 2, 2, '#38f9d7');
    });
    this.items.mod_ext_mag = mk('#120d08', (ctx) => {
      px(ctx, 5, 2, 6, 9, '#475569');
      px(ctx, 6, 3, 4, 7, '#64748b');
      px(ctx, 6, 10, 6, 4, '#92400e');
      px(ctx, 7, 4, 2, 5, '#facc15'); // 弹仓观察窗黄铜弹壳
    });
    this.items.mod_accel_barrel = mk('#08121e', (ctx) => {
      px(ctx, 2, 6, 12, 4, '#334155');
      px(ctx, 2, 7, 12, 2, '#38bdf8');
      px(ctx, 4, 5, 2, 6, '#d97706'); px(ctx, 8, 5, 2, 6, '#facc15'); px(ctx, 12, 6, 2, 4, '#38f9d7');
    });
    this.items.mod_rune_scope = mk('#0b0c18', (ctx) => {
      px(ctx, 3, 5, 10, 6, '#334155');
      px(ctx, 5, 6, 6, 4, '#1e293b');
      px(ctx, 2, 4, 3, 8, '#b45309'); px(ctx, 11, 4, 3, 8, '#b45309');
      px(ctx, 7, 7, 2, 2, '#fb7185'); // 符文红点准星
      px(ctx, 6, 11, 4, 2, '#64748b');
    });
    this.items.mod_qi_tassel = mk('#180a0c', (ctx) => {
      px(ctx, 6, 2, 4, 3, '#facc15'); // 聚灵金结
      px(ctx, 7, 3, 2, 2, '#38f9d7');
      px(ctx, 5, 5, 6, 3, '#dc2626'); // 朱红流苏束
      px(ctx, 4, 8, 2, 6, '#ef4444'); px(ctx, 7, 8, 2, 7, '#fb7185'); px(ctx, 10, 8, 2, 6, '#ef4444');
      px(ctx, 7, 12, 2, 2, '#38f9d7');
    });
    // scavengeMod.js 兼容别名
    this.items.mod_qi_barrel = this.items.mod_accel_barrel;
    this.items.mod_rune_sight = this.items.mod_rune_scope;
    this.items.mod_spirit_tassel = this.items.mod_qi_tassel;

    // --- E. 10 种陆行战车 / 火箭 / 巡天母舰组件道具图标 ---
    this.items.veh_chassis = mk('#0b101a', (ctx) => {
      px(ctx, 2, 3, 12, 10, '#475569');
      px(ctx, 4, 5, 8, 6, '#1e293b');
      px(ctx, 2, 3, 12, 2, '#94a3b8');
      px(ctx, 7, 4, 2, 8, '#d97706');
    });
    this.items.veh_engine = mk('#140d07', (ctx) => {
      px(ctx, 2, 4, 12, 9, '#92400e');
      px(ctx, 4, 5, 8, 7, '#b45309');
      px(ctx, 6, 6, 4, 5, '#38f9d7');
      px(ctx, 7, 7, 2, 3, '#ffffff');
      px(ctx, 4, 2, 2, 2, '#facc15'); px(ctx, 10, 2, 2, 2, '#facc15');
    });
    this.items.veh_armor = mk('#0c1018', (ctx) => {
      px(ctx, 2, 2, 12, 12, '#475569');
      px(ctx, 3, 3, 10, 10, '#64748b');
      px(ctx, 3, 3, 10, 2, '#cbd5e1');
      px(ctx, 6, 6, 4, 4, '#e9c46a');
    });
    this.items.veh_turret = mk('#140b08', (ctx) => {
      pxEllipse(ctx, 8, 10, 5, 4, '#475569');
      px(ctx, 7, 2, 2, 8, '#cbd5e1');
      px(ctx, 6, 3, 4, 2, '#38f9d7');
      px(ctx, 7, 9, 2, 2, '#facc15');
    });
    this.items.veh_cargo = mk('#170e07', (ctx) => {
      px(ctx, 2, 3, 12, 10, '#78350f');
      px(ctx, 3, 4, 10, 8, '#a16207');
      px(ctx, 3, 7, 10, 2, '#d97706');
      px(ctx, 6, 6, 4, 4, '#facc15');
    });
    this.items.rocket_stage = mk('#0a0e18', (ctx) => {
      px(ctx, 6, 1, 4, 3, '#dc2626');
      px(ctx, 5, 4, 6, 8, '#e2e8f0');
      px(ctx, 6, 4, 2, 8, '#ffffff');
      px(ctx, 5, 8, 6, 2, '#facc15');
      px(ctx, 3, 9, 2, 4, '#991b1b'); px(ctx, 11, 9, 2, 4, '#991b1b');
      px(ctx, 6, 12, 4, 3, '#f97316'); px(ctx, 7, 12, 2, 2, '#fef08a');
    });
    this.items.ship_hull_core = mk('#080d18', (ctx) => {
      px(ctx, 2, 3, 12, 10, '#1e293b');
      px(ctx, 3, 4, 10, 8, '#334155');
      px(ctx, 3, 4, 10, 2, '#94a3b8');
      px(ctx, 6, 6, 4, 4, '#e9c46a');
      px(ctx, 7, 7, 2, 2, '#38f9d7');
    });
    this.items.ship_warp_reactor = mk('#0c0620', (ctx) => {
      px(ctx, 2, 2, 12, 12, '#3b0764');
      pxRing(ctx, 8, 8, 5.2, 5.2, 3.2, 3.2, '#c084fc');
      pxEllipse(ctx, 8, 8, 2.5, 2.5, '#38f9d7');
      px(ctx, 7, 7, 2, 2, '#ffffff');
    });
    this.items.ship_shield_lance = mk('#081020', (ctx) => {
      px(ctx, 3, 2, 10, 12, '#0c4a6e');
      px(ctx, 6, 1, 4, 13, '#38bdf8');
      px(ctx, 7, 1, 2, 13, '#fef08a');
      px(ctx, 3, 6, 10, 2, '#facc15');
    });
    this.items.ship_habitat_pod = mk('#07180e', (ctx) => {
      px(ctx, 2, 3, 12, 10, '#1e3a5f');
      px(ctx, 3, 4, 10, 8, '#15803d');
      px(ctx, 4, 6, 8, 2, '#4ade80');
      px(ctx, 4, 9, 8, 2, '#86efac');
      px(ctx, 4, 4, 8, 1, '#a5f3fc');
    });
    // v3.0 config.js 全量精准键名映射（确保 110/110 ITEMS 零缺失！）
    this.items.detox_elixir = this.items.antiseptic_elixir;
    this.items.warming_salve = this.items.meridian_salve;
    this.items.bearing = this.items.steel_bearing;
    this.items.meridian_chip = this.items.vein_microchip;
    this.items.bionic_night_vision = this.items.bionic_night_eye;
    this.items.bionic_em_deflector = this.items.bionic_em_shield;
    this.items.bionic_stealth_muffler = this.items.bionic_stealth_dampener;
    this.items.rocket_module = this.items.rocket_stage;
    this.items.ship_hull = this.items.ship_hull_core;
    this.items.warp_engine = this.items.ship_warp_reactor;
    this.items.orbital_lance = this.items.ship_shield_lance;
    this.items.bio_dome = this.items.ship_habitat_pod;
  }

  // ===== v2.7 城头剑舞・月华花雨・金色长明灯专属 HD 像素特效精灵 =====
  _buildFx() {
    // 1) 金色长明灯 (16×22, 2 帧火苗摇曳 + 飞檐金顶 + 垂坠朱红流苏)
    for (let f = 0; f < 2; f++) {
      this.fx[`eternal_lantern_${f}`] = makeOutlinedSprite(16, 22, '#1c1008', (ctx) => {
        px(ctx, 7, 1, 2, 2, '#facc15');              // 顶金环
        px(ctx, 4, 3, 8, 2, '#b45309');              // 飞檐铜顶
        px(ctx, 3, 4, 10, 1, '#e9c46a');             // 翘檐金边
        px(ctx, 4, 5, 8, 9, '#d97706');              // 灯笼主罩
        px(ctx, 3, 6, 10, 7, '#f59e0b');             // 鼓腹暖金纸面
        px(ctx, 5, 6, 6, 7, '#facc15');              // 中层炽金透光
        px(ctx, 6, 7 + f, 4, 4, '#fef08a');          // 摇曳灯芯光核
        px(ctx, 7, 8 + f, 2, 2, '#ffffff');          // 炽白焰心
        px(ctx, 5, 5, 1, 9, '#92400e');              // 左细木棱
        px(ctx, 10, 5, 1, 9, '#92400e');             // 右细木棱
        px(ctx, 4, 14, 8, 2, '#b45309');             // 莲花铜底座
        px(ctx, 5, 14, 6, 1, '#fde047');
        // 底部摇曳朱红流苏
        const sw = f === 0 ? 0 : 1;
        px(ctx, 7, 16, 2, 2, '#e9c46a');
        px(ctx, 7 + sw, 18, 2, 3, '#e11d48');
        px(ctx, 6 + sw, 19, 1, 2, '#fb7185');
      });

      // 青玉莲灯变体（供云渺/林霜羁绊终章复用）
      this.fx[`eternal_lantern_jade_${f}`] = makeOutlinedSprite(16, 22, '#091820', (ctx) => {
        px(ctx, 7, 1, 2, 2, '#facc15');
        px(ctx, 4, 3, 8, 2, '#0f766e');
        px(ctx, 3, 4, 10, 1, '#e9c46a');
        px(ctx, 4, 5, 8, 9, '#0d9488');
        px(ctx, 3, 6, 10, 7, '#14b8a6');
        px(ctx, 5, 6, 6, 7, '#5eead4');
        px(ctx, 6, 7 + f, 4, 4, '#ccfbf1');
        px(ctx, 7, 8 + f, 2, 2, '#ffffff');
        px(ctx, 5, 5, 1, 9, '#115e59');
        px(ctx, 10, 5, 1, 9, '#115e59');
        px(ctx, 4, 14, 8, 2, '#b45309');
        const sw = f === 0 ? 0 : 1;
        px(ctx, 7, 16, 2, 2, '#facc15');
        px(ctx, 7 + sw, 18, 2, 3, '#38f9d7');
      });
    }

    // 2) 像素桃花瓣（3 种翻飞姿态，温润淡绯樱桃红水墨层次，绝不刺眼芭比粉）
    this.fx.peach_petal_0 = makeSprite(8, 8, (ctx) => {
      px(ctx, 2, 2, 4, 3, '#d98a9b');
      px(ctx, 1, 3, 5, 2, '#e8b5bf');
      px(ctx, 3, 2, 2, 1, '#f5dde1');
      px(ctx, 4, 4, 2, 1, '#c46c80');
    });
    this.fx.peach_petal_1 = makeSprite(8, 8, (ctx) => {
      px(ctx, 3, 1, 2, 5, '#d98a9b');
      px(ctx, 2, 2, 3, 3, '#e8b5bf');
      px(ctx, 3, 1, 1, 2, '#f5dde1');
      px(ctx, 3, 5, 2, 1, '#b85f73');
    });
    this.fx.peach_petal_2 = makeSprite(8, 8, (ctx) => {
      px(ctx, 1, 3, 6, 2, '#e8b5bf');
      px(ctx, 2, 2, 4, 3, '#d98a9b');
      px(ctx, 2, 2, 2, 1, '#f5dde1');
      px(ctx, 5, 4, 1, 1, '#c46c80');
    });

    // 3) 月华剑影飞剑轮廓 (24×8 像素化虚灵仙剑，城头剑舞漫天剑影专用)
    this.fx.sword_phantom = makeOutlinedSprite(24, 8, '#0c1628', (ctx) => {
      px(ctx, 1, 3, 3, 2, '#fb7185');   // 剑穗绯红流光
      px(ctx, 4, 3, 3, 2, '#e9c46a');   // 鎏金剑柄
      px(ctx, 7, 1, 2, 6, '#facc15');   // 剑格护手
      px(ctx, 9, 2, 11, 4, '#67e8f9');  // 青银月华剑身
      px(ctx, 9, 3, 13, 2, '#e0f2fe');  // 剑脊银辉
      px(ctx, 12, 3, 10, 1, '#ffffff'); // 炽白锋芒
      px(ctx, 20, 3, 3, 2, '#ffffff');  // 剑尖
    });

    // 4) 城头满月像素银轮 (48×48 严格像素级圆月 + 月海淡影)
    this.fx.moon_disc = makeSprite(48, 48, (ctx) => {
      pxEllipse(ctx, 24, 24, 21, 21, '#cbd5e1');
      pxEllipse(ctx, 24, 24, 20, 20, '#e2e8f0');
      pxEllipse(ctx, 23, 23, 18.5, 18.5, '#f1f5f9');
      pxEllipse(ctx, 22, 21, 15, 15, '#f8fafc');
      // 柔和像素桂影月海
      pxEllipse(ctx, 17, 18, 5, 3.5, '#dce6f2');
      pxEllipse(ctx, 29, 26, 6.5, 4.5, '#d5e0ee');
      pxEllipse(ctx, 22, 32, 4, 2.5, '#dce6f2');
      pxEllipse(ctx, 30, 15, 3, 2.5, '#e2e8f0');
      // 右下微青玉反光边与左上银白高光
      px(ctx, 15, 11, 5, 2, '#ffffff');
      px(ctx, 13, 13, 3, 2, '#ffffff');
      px(ctx, 34, 34, 3, 2, '#bae6fd');
    });

    // 5) 挖掘山体递进式裂纹贴图 (3 阶段：轻裂 / 深裂 / 临碎)
    for (let st = 0; st < 3; st++) {
      this.fx[`rock_crack_${st}`] = makeSprite(32, 32, (ctx) => {
        pxLine(ctx, 11, 8, 16, 14, '#0f131a', 1);
        pxLine(ctx, 16, 14, 14, 21, '#0f131a', 1);
        px(ctx, 15, 13, 2, 1, 'rgba(255,255,255,0.22)');
        if (st >= 1) {
          pxLine(ctx, 16, 14, 23, 11, '#0f131a', 1);
          pxLine(ctx, 16, 14, 21, 22, '#0f131a', 1);
          pxLine(ctx, 11, 8, 6, 12, '#0f131a', 1);
          px(ctx, 15, 14, 3, 2, '#090c12');
        }
        if (st >= 2) {
          pxLine(ctx, 14, 21, 8, 27, '#090c12', 1);
          pxLine(ctx, 21, 22, 27, 26, '#090c12', 1);
          pxLine(ctx, 23, 11, 27, 5, '#090c12', 1);
          pxLine(ctx, 11, 8, 13, 3, '#090c12', 1);
          px(ctx, 14, 13, 4, 4, '#090c12');
          px(ctx, 13, 19, 3, 3, '#090c12');
        }
      });
    }

    // 6) 冬季山脊顶冠薄雪覆盖蒙版
    this.fx.rock_snow_top = makeSprite(32, 32, (ctx) => {
      pxEllipse(ctx, 11, 7, 7, 3.5, 'rgba(224, 242, 254, 0.72)');
      pxEllipse(ctx, 22, 10, 6, 3, 'rgba(240, 249, 255, 0.78)');
      px(ctx, 8, 5, 6, 2, 'rgba(255, 255, 255, 0.85)');
      px(ctx, 19, 8, 5, 2, 'rgba(255, 255, 255, 0.82)');
    });
  }

  // =========================================================================
  // 1B. 预烘焙 16-Bit 生态边缘融合蒙版 & 3D 立体水岸 + 4帧呼吸浪沫线 (零运行时逐像素开销！)
  // =========================================================================
  _buildTerrainEdges() {
    // 通用有机锯齿边缘生成器（dir: 'N'|'E'|'S'|'W'，从对应边缘向瓦片内有机覆压 3~6px！）
    const makeOrganicEdge = (dir, mainCol, hiCol, rootCol, seed, depthMax = 5) => makeSprite(32, 32, (ctx) => {
      for (let i = 0; i < 32; i++) {
        const wave = Math.sin(i * 0.58 + seed) * 1.4 + Math.cos(i * 1.25 + seed * 2) * 0.9;
        const h = hashPx(i, seed, 907);
        const depth = Math.max(2, Math.min(depthMax, Math.round(2.8 + wave + (h - 0.5) * 2.2)));
        for (let d = 0; d < depth; d++) {
          const isTip = d === depth - 1;
          const isMid = d === depth - 2;
          const col = isTip ? rootCol : (isMid && h > 0.45 ? hiCol : mainCol);
          if (dir === 'N') px(ctx, i, d, 1, 1, col);
          else if (dir === 'S') px(ctx, i, 31 - d, 1, 1, col);
          else if (dir === 'W') px(ctx, d, i, 1, 1, col);
          else px(ctx, 31 - d, i, 1, 1, col);
        }
        // 1px 极淡接地阴影贴在覆压边下方
        if (dir === 'N' && depth < 31) px(ctx, i, depth, 1, 1, 'rgba(10, 18, 12, 0.22)');
        else if (dir === 'W' && depth < 31) px(ctx, depth, i, 1, 1, 'rgba(10, 18, 12, 0.16)');
      }
    });

    // 1) 草地有机毛边覆压（与宋韵青玉草甸 #517a54 100% 统一，彻底消除刀切直角与色差！）
    for (const [d, s] of [['N', 1], ['E', 2], ['S', 3], ['W', 4]]) {
      this.terrainEdges[`grass_${d}`] = makeOrganicEdge(d, '#517a54', '#659064', '#406343', s * 19, 6);
      this.terrainEdges[`tundra_${d}`] = makeOrganicEdge(d, '#c2d9e8', '#e0f2fe', '#9cb8cc', s * 29, 5);
      this.terrainEdges[`mountain_${d}`] = makeOrganicEdge(d, '#655246', '#786253', '#4f4036', s * 37, 5);
      this.terrainEdges[`cursed_${d}`] = makeOrganicEdge(d, '#322a40', '#483b5c', '#221c2c', s * 43, 5);
    }

    // 草地四角圆润外角补丁（让十字转角柔和圆润）
    for (const corner of ['NW', 'NE', 'SW', 'SE']) {
      this.terrainEdges[`grass_${corner}`] = makeSprite(32, 32, (ctx) => {
        const cx = corner.includes('W') ? 0 : 31;
        const cy = corner.includes('N') ? 0 : 31;
        pxEllipse(ctx, cx, cy, 5, 5, '#517a54');
        pxEllipse(ctx, cx, cy, 3.5, 3.5, '#608c61');
      });
    }

    // 2) 青石庭院 / 神行砖外沿精致石缘倒角 + 碎石苔藓
    for (const dir of ['N', 'E', 'S', 'W']) {
      this.terrainEdges[`curb_${dir}`] = makeSprite(32, 32, (ctx) => {
        if (dir === 'N') {
          px(ctx, 0, 0, 32, 2, '#7d8583');
          px(ctx, 0, 2, 32, 1, 'rgba(42, 50, 52, 0.28)');
        } else if (dir === 'S') {
          px(ctx, 0, 29, 32, 2, '#51595b');
          px(ctx, 0, 31, 32, 1, 'rgba(14, 20, 22, 0.32)');
        } else if (dir === 'W') {
          px(ctx, 0, 0, 2, 32, '#777f7d');
        } else {
          px(ctx, 30, 0, 2, 32, '#565e60');
        }
      });
    }

    // 3) 3D 立体泥沙水岸斜坡 + 鹅卵石 + 湿润水线暗影（草沿同步宋韵青玉草甸 #517a54，柔化河岸折角！）
    this.terrainEdges.shore_N = makeSprite(32, 32, (ctx) => {
      for (let x = 0; x < 32; x++) {
        const jitter = Math.round(Math.sin(x * 0.44) * 1.15);
        const lipH = 2 + (hashPx(x, 1, 701) > 0.60 ? 1 : 0);
        const bankH = 4 + jitter;
        px(ctx, x, 0, 1, lipH, '#517a54');
        if (hashPx(x, 2, 709) > 0.6) px(ctx, x, lipH - 1, 1, 1, '#638f63');
        px(ctx, x, lipH, 1, 2, '#917a5b');
        px(ctx, x, lipH + 2, 1, Math.max(1, bankH - 2), '#705b43');
        px(ctx, x, lipH + bankH, 1, 1, '#4c3c2c');
        px(ctx, x, lipH + bankH + 1, 1, 3, 'rgba(8, 28, 38, 0.28)');
      }
      px(ctx, 6, 4, 3, 2, '#7f8c92'); px(ctx, 6, 4, 2, 1, '#a9b4b8');
      px(ctx, 22, 5, 3, 2, '#6f7d84'); px(ctx, 22, 5, 2, 1, '#98a6ab');
    });
    this.terrainEdges.shore_S = makeSprite(32, 32, (ctx) => {
      for (let x = 0; x < 32; x++) {
        const sandH = 3 + Math.round(Math.sin(x * 0.52 + 1.2) * 0.9);
        px(ctx, x, 32 - sandH - 2, 1, 2, 'rgba(170, 148, 114, 0.30)');
        px(ctx, x, 32 - sandH, 1, sandH - 1, '#947c5d');
        px(ctx, x, 30, 1, 2, '#517a54');
      }
      px(ctx, 13, 28, 2, 2, '#7b8a90');
    });
    for (const dir of ['W', 'E']) {
      this.terrainEdges[`shore_${dir}`] = makeSprite(32, 32, (ctx) => {
        const isW = dir === 'W';
        for (let y = 0; y < 32; y++) {
          const w = 3 + Math.round(Math.sin(y * 0.46 + (isW ? 0 : 2)) * 1.1);
          if (isW) {
            px(ctx, 0, y, 2, 1, '#517a54');
            px(ctx, 2, y, Math.max(1, w - 1), 1, '#8c7557');
            px(ctx, w + 1, y, 1, 1, '#634f3a');
            px(ctx, w + 2, y, 3, 1, 'rgba(10, 30, 40, 0.22)');
          } else {
            px(ctx, 30, y, 2, 1, '#517a54');
            px(ctx, 30 - Math.max(1, w - 1), y, Math.max(1, w - 1), 1, '#877053');
            px(ctx, 30 - w, y, 1, 1, '#5d4a36');
            px(ctx, 27 - w, y, 3, 1, 'rgba(10, 30, 40, 0.18)');
          }
        }
        px(ctx, isW ? 3 : 27, 15, 2, 2, '#7f8c92');
      });
    }
    for (const corner of ['NW', 'NE', 'SW', 'SE']) {
      this.terrainEdges[`shore_${corner}`] = makeSprite(32, 32, (ctx) => {
        const cx = corner.includes('W') ? 0 : 31;
        const cy = corner.includes('N') ? 0 : 31;
        pxEllipse(ctx, cx, cy, 9.5, 9.5, 'rgba(70, 140, 155, 0.22)');
        pxEllipse(ctx, cx, cy, 7.2, 7.2, '#8b7457');
        pxEllipse(ctx, cx, cy, 4.8, 4.8, '#517a54');
      });
    }

    // 4) 4 帧缓慢呼吸流动的白色岸边浪沫线 (foam_N/E/S/W_0..3)
    for (let f = 0; f < 4; f++) {
      const breathe = f === 1 ? 1 : f === 3 ? -1 : 0;
      for (const dir of ['N', 'S', 'W', 'E']) {
        this.terrainEdges[`foam_${dir}_${f}`] = makeSprite(32, 32, (ctx) => {
          for (let i = 0; i < 32; i++) {
            const wave = Math.sin(i * 0.45 + f * 1.57);
            if (wave < -0.45) continue;
            const col = wave > 0.55 ? 'rgba(255, 255, 255, 0.78)' : 'rgba(207, 245, 254, 0.56)';
            const off = (dir === 'N' ? 8 : 5) + breathe + Math.round(wave * 0.7);
            if (dir === 'N') px(ctx, i, off, 1, 1, col);
            else if (dir === 'S') px(ctx, i, 31 - off, 1, 1, col);
            else if (dir === 'W') px(ctx, off, i, 1, 1, col);
            else px(ctx, 31 - off, i, 1, 1, col);
          }
        });
      }
    }

    // 5) 4 大天然峡谷关隘古道踏石与自然土径叠层 (pass_stone_0..3 — 零方格切线，有机嵌石古道！)
    const passLayouts = [
      [[4, 7, 10, 6], [17, 15, 9, 6], [7, 22, 8, 5]],
      [[6, 5, 9, 6], [16, 11, 10, 6], [11, 21, 9, 5]],
      [[5, 11, 9, 5], [16, 6, 8, 6], [15, 20, 10, 6]],
      [[8, 6, 8, 5], [5, 17, 10, 6], [18, 15, 9, 6]],
    ];
    for (let v = 0; v < 4; v++) {
      this.terrainEdges[`pass_stone_${v}`] = makeSprite(32, 32, (ctx) => {
        // 柔和压实古道浅土底尘（圆形羽化，绝不碰瓦片直角边框）
        pxEllipse(ctx, 16, 16, 13, 12, 'rgba(98, 92, 74, 0.22)');
        pxEllipse(ctx, 15, 17, 9, 8, 'rgba(118, 110, 90, 0.18)');
        for (const [sx, sy, sw, sh] of passLayouts[v]) {
          // 1px 柔和青苔踏石接地暗影
          px(ctx, sx + 1, sy + sh, sw - 2, 1, 'rgba(22, 28, 24, 0.30)');
          // 圆角宋韵青灰风化踏石本体（与庭院青石及青玉草甸自然融合）
          px(ctx, sx + 1, sy, sw - 2, sh, '#6f7570');
          px(ctx, sx, sy + 1, sw, sh - 2, '#6f7570');
          // 踏石受光顶面与柔和阴边
          px(ctx, sx + 1, sy, sw - 3, 2, '#828780');
          px(ctx, sx + 2, sy, sw - 5, 1, '#92968d');
          px(ctx, sx + 1, sy + sh - 1, sw - 2, 1, '#555b57');
        }
        // 零星青苔与风化碎石
        px(ctx, 4 + v * 5, 27 - v * 2, 2, 1, '#7c817a');
        px(ctx, 25 - v * 4, 5 + v * 3, 2, 2, '#4a6b4f');
      });
    }
  }

  // =========================================================================
  // 1C. 16-Bitmask 2.5D 无缝连片厚墙（青砖阵法墙 brick_wall_0..15 & 旧世残墙 ruin_wall_0..15）
  // bitmask: N=1, E=2, S=4, W=8
  // =========================================================================
  _buildConnectedWalls() {
    for (let mask = 0; mask < 16; mask++) {
      const hasN = (mask & 1) !== 0;
      const hasE = (mask & 2) !== 0;
      const hasS = (mask & 4) !== 0;
      const hasW = (mask & 8) !== 0;

      // 1) 青砖阵法厚墙 (brick_wall_0..15)：顶部亮面压顶 + 南侧 12px 2.5D 青砖灰缝厚立面 + 青玉灵符！
      this.walls[`brick_wall_${mask}`] = makeSprite(32, 32, (ctx) => {
        const capBot = hasS ? 32 : 20; // 有南邻则顶面贯穿至底；无南邻露出 12px 立体砖墙正立面！
        const leftX = hasW ? 0 : 2;
        const rightX = hasE ? 32 : 30;
        const topY = hasN ? 0 : 1;
        const w = rightX - leftX;

        // 外缘深墨描边骨架
        px(ctx, Math.max(0, leftX - 1), Math.max(0, topY - 1), Math.min(32, w + 2), Math.min(32, 32 - Math.max(0, topY - 1)), '#111827');

        // 顶部厚重青石压顶（亮面 walkway + 砖缝 + 边缘亮倒角）
        px(ctx, leftX, topY, w, capBot - topY, '#7b8a9b');
        px(ctx, leftX, topY, w, Math.min(3, capBot - topY), '#9aa9ba');
        if (!hasN) px(ctx, leftX, topY, w, 2, '#cbd5e1');
        if (!hasW) px(ctx, leftX, topY, 2, capBot - topY, '#9aa9ba');
        if (!hasE) px(ctx, rightX - 2, topY, 2, capBot - topY, '#5b6878');
        // 顶面错缝石线
        for (let y = topY + 6; y < capBot - 2; y += 7) {
          px(ctx, leftX + 1, y, Math.max(0, w - 2), 1, '#5c6978');
        }
        px(ctx, 15, topY + 1, 1, Math.max(0, capBot - topY - 2), '#647282');

        // 顶面压顶下沿暗檐（区分顶面与 2.5D 正立面！）
        if (!hasS) {
          px(ctx, leftX, 18, w, 2, '#475569');
          px(ctx, leftX, 17, w, 1, '#cbd5e1');
          // 12px 厚重 2.5D 青砖正立面（交错砖缝 + 风化微裂 + 底部接地阴影）
          px(ctx, leftX, 20, w, 11, '#586676');
          px(ctx, leftX, 20, w, 2, '#475569');
          px(ctx, leftX, 24, w, 1, '#334155');
          px(ctx, leftX, 28, w, 1, '#334155');
          for (const bx of [6, 16, 25]) {
            if (bx >= leftX + 1 && bx < rightX - 1) px(ctx, bx, 20, 1, 4, '#334155');
          }
          for (const bx of [11, 21]) {
            if (bx >= leftX + 1 && bx < rightX - 1) px(ctx, bx, 25, 1, 3, '#334155');
          }
          px(ctx, leftX, 30, w, 2, '#1e293b');
          // 正立面嵌一小枚青玉护阵符眼（端柱或孤墙突出展示）
          if (mask === 0 || (!hasE && !hasW) || (hasE && hasW && !hasN)) {
            px(ctx, 14, 22, 4, 4, '#111827');
            px(ctx, 15, 23, 2, 2, '#38f9d7');
          }
        }
        // 转角/独立墙柱顶嵌鎏金小铆饰
        if (mask === 0 || (!hasN && !hasW) || (!hasN && !hasE)) {
          px(ctx, 14, 8, 4, 4, '#b45309');
          px(ctx, 15, 9, 2, 2, '#e9c46a');
        }
      });

      // 2) 旧世残墙 (ruin_wall_0..15)：无缝混凝土女儿墙顶面 + 风化破损立面与玻璃残窗！
      this.walls[`ruin_wall_${mask}`] = makeSprite(32, 32, (ctx) => {
        const capBot = hasS ? 32 : 18;
        const leftX = hasW ? 0 : 1;
        const rightX = hasE ? 32 : 31;
        const topY = hasN ? 0 : 1;
        const w = rightX - leftX;

        px(ctx, 0, 0, 32, 32, '#1e242c');
        // 屋顶混凝土女儿墙顶面
        px(ctx, leftX, topY, w, capBot - topY, '#495464');
        if (!hasN) px(ctx, leftX, topY, w, 2, '#6d7b8f');
        if (!hasW) px(ctx, leftX, topY, 2, capBot - topY, '#5b687a');
        if (!hasE) px(ctx, rightX - 2, topY, 2, capBot - topY, '#363f4c');
        // 顶面裂痕与砾斑
        px(ctx, 7, topY + 4, 4, 2, '#3d4654');
        px(ctx, 19, topY + 7, 5, 2, '#5a6678');

        if (!hasS) {
          px(ctx, leftX, 17, w, 2, '#2a323d');
          px(ctx, leftX, 19, w, 12, '#3f4957');
          px(ctx, leftX + 1, 20, Math.max(0, w - 2), 9, '#4c5768');
          px(ctx, leftX, 30, w, 2, '#1b2129');
          // 残窗玻璃与钢筋裂纹
          if (w >= 20) {
            px(ctx, 8, 21, 16, 7, '#0f172a');
            px(ctx, 9, 22, 6, 5, '#1e3a5f');
            px(ctx, 17, 22, 6, 5, '#162c47');
            px(ctx, 10, 22, 3, 1, '#38bdf8');
            pxLine(ctx, 19, 22, 22, 26, '#090d14', 1);
          }
        }
      });

      // 3) 灵木围栏 16-Bitmask 自动咬合温暖蜂蜜原木牧场栅栏 (wood_fence_0..15)
      this.walls[`wood_fence_${mask}`] = makeOutlinedSprite(32, 32, '#241509', (ctx) => {
        // 先画向北/南延伸的纵栏横档
        if (hasN) {
          px(ctx, 14, 0, 4, 15, '#965d30');
          px(ctx, 15, 0, 1, 15, '#d69b5e');
        }
        if (hasS) {
          px(ctx, 14, 16, 4, 16, '#965d30');
          px(ctx, 15, 16, 1, 16, '#d69b5e');
        }
        // 向西/东延伸的双层蜂蜜原木横梁
        if (hasW) {
          px(ctx, 0, 13, 16, 4, '#a66b38'); px(ctx, 0, 13, 16, 1, '#e0a869');
          px(ctx, 0, 21, 16, 4, '#8f582b'); px(ctx, 0, 21, 16, 1, '#cc9054');
        }
        if (hasE) {
          px(ctx, 16, 13, 16, 4, '#a66b38'); px(ctx, 16, 13, 16, 1, '#e0a869');
          px(ctx, 16, 21, 16, 4, '#8f582b'); px(ctx, 16, 21, 16, 1, '#cc9054');
        }
        // 中心主立柱（粗壮圆头蜂蜜木桩 + 榫卯木钉）
        px(ctx, 12, 8, 8, 21, '#8c5529');
        px(ctx, 13, 8, 3, 21, '#c4864b');
        px(ctx, 12, 7, 8, 2, '#e3ad6e');
        px(ctx, 13, 7, 4, 1, '#f4cb91');
        px(ctx, 15, 14, 2, 1, '#472811');
        px(ctx, 15, 22, 2, 1, '#472811');
      });
    }
    this.tiles.ruin_wall = this.walls.ruin_wall_10;
  }

  // =========================================================================
  // 1D. 16-Bitmask 2.5D 连绵自然山体与嵌山矿脉（granite/slate/marble/iron_seam/copper_seam/crystal_seam）
  // =========================================================================
  _buildMountains() {
    const ROCK_PALETTES = {
      granite:      { cap: '#6e6862', capHi: '#8a827a', capLo: '#57514c', cliff: '#4e4844', cliffHi: '#625b55', cliffLo: '#36312e', edge: '#24201e', moss: '#4d704c', vein: null },
      slate:        { cap: '#4f5a68', capHi: '#6b788a', capLo: '#3e4754', cliff: '#38414d', cliffHi: '#4a5564', cliffLo: '#252c36', edge: '#181d24', moss: '#436954', vein: null },
      marble:       { cap: '#9ca3aa', capHi: '#bec5cc', capLo: '#818890', cliff: '#747b84', cliffHi: '#8d949d', cliffLo: '#555b63', edge: '#343940', moss: '#5c825e', vein: null },
      iron_seam:    { cap: '#525a66', capHi: '#6c7685', capLo: '#3f4651', cliff: '#3a414c', cliffHi: '#4d5664', cliffLo: '#262b33', edge: '#171b22', moss: null, vein: ['#64748b', '#cbd5e1', '#f8fafc'] },
      copper_seam:  { cap: '#6a5d54', capHi: '#847469', capLo: '#534840', cliff: '#4b4039', cliffHi: '#605249', cliffLo: '#332b26', edge: '#211c19', moss: null, vein: ['#c2410c', '#fb923c', '#fde68a', '#2dd4bf'] },
      coal_seam:    { cap: '#63615d', capHi: '#7d7a74', capLo: '#4e4c49', cliff: '#4b4945', cliffHi: '#5f5c57', cliffLo: '#33312e', edge: '#1b1917', moss: null, vein: ['#0a0c10', '#181d26', '#64748b', '#f59e0b'] },
      crystal_seam: { cap: '#4b5a6c', capHi: '#62748a', capLo: '#384454', cliff: '#323e4f', cliffHi: '#455469', cliffLo: '#202936', edge: '#141a24', moss: null, vein: ['#2c7e96', '#6bc4cc', '#d4f0f2'] },
    };

    for (const [rType, pal] of Object.entries(ROCK_PALETTES)) {
      for (let mask = 0; mask < 16; mask++) {
        const hasN = (mask & 1) !== 0;
        const hasE = (mask & 2) !== 0;
        const hasS = (mask & 4) !== 0;
        const hasW = (mask & 8) !== 0;

        this.mountains[`${rType}_${mask}`] = makeSprite(32, 32, (ctx) => {
          const capBot = hasS ? 32 : 19; // 无南邻露出 13px 厚重 2.5D 陡峭岩壁！
          const padL = hasW ? 0 : 2;
          const padR = hasE ? 0 : 2;
          const padT = hasN ? 0 : 2;

          // 1) 山体主轮廓填充（外露双转角自然圆润削切，绝非死板方块！）
          for (let y = padT; y < capBot; y++) {
            for (let x = padL; x < 32 - padR; x++) {
              // 圆角削切判断（仅对外露凸角生效）
              const cutNW = !hasN && !hasW && (x - padL + y - padT < 3);
              const cutNE = !hasN && !hasE && ((31 - padR - x) + (y - padT) < 3);
              const cutSW = !hasS && !hasW && (x - padL + (capBot - 1 - y) < 2);
              const cutSE = !hasS && !hasE && ((31 - padR - x) + (capBot - 1 - y) < 2);
              if (cutNW || cutNE || cutSW || cutSE) continue;
              const h = hashPx(x, y, 131 + mask * 17);
              let col = pal.cap;
              if (h < 0.17) col = pal.capLo;
              else if (h > 0.84) col = pal.capHi;
              ctx.fillStyle = col;
              ctx.fillRect(x, y, 1, 1);
            }
          }

          // 山顶柔和起伏层理岩石肌理
          pxEllipse(ctx, 12, Math.min(10, capBot - 6), 6, 3, pal.capHi);
          pxEllipse(ctx, 21, Math.min(14, capBot - 4), 5, 2.5, pal.capLo);
          // 岩石自然裂缝
          pxLine(ctx, 9, Math.min(8, capBot - 6), 14, Math.min(13, capBot - 3), pal.cliffLo, 1);
          pxLine(ctx, 20, Math.min(6, capBot - 7), 24, Math.min(11, capBot - 4), pal.cliffLo, 1);

          // 外露北/西/东山脊亮暗倒角与外轮廓
          if (!hasN) {
            px(ctx, padL + 2, padT, 32 - padL - padR - 4, 2, pal.capHi);
            px(ctx, padL + 3, padT - 1, 32 - padL - padR - 6, 1, pal.edge);
          }
          if (!hasW) {
            px(ctx, padL, padT + 2, 2, capBot - padT - 3, pal.capHi);
            px(ctx, padL - 1, padT + 2, 1, capBot - padT - 3, pal.edge);
          }
          if (!hasE) {
            px(ctx, 30 - padR, padT + 2, 2, capBot - padT - 3, pal.capLo);
            px(ctx, 32 - padR, padT + 2, 1, capBot - padT - 3, pal.edge);
          }

          // 隙间细微高山青苔
          if (pal.moss && (mask % 3 !== 0)) {
            px(ctx, 13, Math.min(9, capBot - 5), 3, 2, pal.moss);
            px(ctx, 14, Math.min(8, capBot - 6), 2, 1, '#689162');
          }

          // 2) 南侧裸露 13px 立体陡峭 2.5D 岩壁（y = 19..32）
          if (!hasS) {
            const cL = padL;
            const cW = 32 - padL - padR;
            // 悬崖顶沿亮唇与悬垂暗影线
            px(ctx, cL + 1, 18, Math.max(2, cW - 2), 1, pal.capHi);
            px(ctx, cL, 19, cW, 2, pal.cliffLo);
            // 分层沉积岩壁立面
            px(ctx, cL, 21, cW, 10, pal.cliff);
            px(ctx, cL, 21, cW, 2, pal.cliffHi);
            px(ctx, cL + 2, 25, Math.max(2, cW - 4), 2, pal.cliffHi);
            px(ctx, cL, 28, cW, 3, pal.cliffLo);
            // 垂直岩柱劈理缝（强立体感！）
            for (const rx of [6, 13, 20, 26]) {
              if (rx > cL + 1 && rx < cL + cW - 2) {
                px(ctx, rx, 20, 1, 10, pal.cliffLo);
                px(ctx, rx + 1, 21, 1, 8, pal.cliffHi);
              }
            }
            // 崖底深邃收边线
            px(ctx, cL, 31, cW, 1, pal.edge);
            if (!hasW) px(ctx, cL - 1, 19, 1, 12, pal.edge);
            if (!hasE) px(ctx, cL + cW, 19, 1, 12, pal.edge);
          }

          // 3) 嵌山矿脉专属闪耀脉纹（山顶 + 立体崖壁双面镶嵌，一眼辨矿！）
          if (pal.vein) {
            const [vDark, vMid, vHi, vExtra] = pal.vein;
            // 山顶脉纹
            px(ctx, 8, 7, 5, 3, vDark);
            px(ctx, 9, 7, 3, 2, vMid);
            px(ctx, 10, 7, 2, 1, vHi);
            px(ctx, 19, 11, 5, 3, vDark);
            px(ctx, 20, 12, 3, 2, vMid);
            px(ctx, 21, 12, 1, 1, vHi);
            if (vExtra) px(ctx, 12, 9, 2, 1, vExtra);
            // 崖壁显露矿簇
            if (!hasS) {
              px(ctx, 7, 23, 5, 4, vDark);
              px(ctx, 8, 24, 3, 2, vMid);
              px(ctx, 9, 24, 2, 1, vHi);
              px(ctx, 20, 22, 6, 4, vDark);
              px(ctx, 21, 23, 4, 2, vMid);
              px(ctx, 22, 23, 2, 1, vHi);
              if (rType === 'crystal_seam') {
                // 晶簇尖棱突出光泽
                px(ctx, 14, 24, 3, 5, vDark);
                px(ctx, 15, 23, 2, 5, vMid);
                px(ctx, 15, 23, 1, 2, vHi);
              } else if (rType === 'coal_seam') {
                // 乌亮灵炭块状矿层（醒目漆黑炭层 + 银灰断口光泽 + 暗金灵炭微火！）
                px(ctx, 6, 22, 7, 5, '#0a0c10');
                px(ctx, 7, 23, 5, 3, '#181d26');
                px(ctx, 8, 23, 2, 1, '#94a3b8');
                px(ctx, 14, 25, 5, 4, '#0a0c10');
                px(ctx, 15, 26, 3, 2, '#1f2633');
                px(ctx, 16, 26, 1, 1, '#f59e0b');
                px(ctx, 19, 21, 7, 5, '#0a0c10');
                px(ctx, 20, 22, 5, 3, '#181d26');
                px(ctx, 21, 22, 2, 1, '#94a3b8');
                px(ctx, 23, 24, 1, 1, '#fb923c');
              }
            }
          }
        });
      }

      // 为连绵山脉内部顶冠 (mask === 15) 预烘焙 4 套差异化无缝变体，彻底消除大片山脊重复感！
      for (let iv = 0; iv < 4; iv++) {
        this.mountains[`${rType}_15_${iv}`] = makeSprite(32, 32, (ctx) => {
          px(ctx, 0, 0, 32, 32, pal.cap);
          for (let y = 0; y < 32; y += 2) {
            for (let x = 0; x < 32; x += 2) {
              const h = hashPx(x, y, 223 + iv * 71);
              if (h < 0.16) px(ctx, x, y, 2, 2, pal.capLo);
              else if (h > 0.85) px(ctx, x, y, 2, 1, pal.capHi);
            }
          }
          // 差异化柔和岩脊起伏与风化缝
          const ox = 6 + ((iv * 7) % 14);
          const oy = 6 + ((iv * 11) % 14);
          pxEllipse(ctx, ox, oy, 6, 3.5, iv % 2 === 0 ? pal.capHi : pal.capLo);
          pxEllipse(ctx, 26 - (iv * 4), 24 - (iv * 3), 5, 3, iv % 2 === 0 ? pal.capLo : pal.capHi);
          if (iv === 1) {
            pxLine(ctx, 7, 14, 14, 19, pal.cliffLo, 1);
            pxLine(ctx, 14, 19, 19, 17, pal.cliffLo, 1);
          } else if (iv === 2) {
            pxLine(ctx, 17, 7, 23, 14, pal.cliffLo, 1);
            if (pal.moss) { px(ctx, 11, 21, 3, 2, pal.moss); px(ctx, 12, 21, 2, 1, '#689162'); }
          } else if (iv === 3) {
            pxLine(ctx, 10, 22, 17, 25, pal.cliffLo, 1);
            px(ctx, 20, 9, 4, 2, pal.capHi);
          }
          if (pal.vein) {
            const [vDark, vMid, vHi, vExtra] = pal.vein;
            const vx = 7 + iv * 4, vy = 8 + ((iv * 5) % 14);
            px(ctx, vx, vy, 5, 3, vDark);
            px(ctx, vx + 1, vy, 3, 2, vMid);
            px(ctx, vx + 2, vy, 1, 1, vHi);
            if (rType === 'coal_seam') {
              px(ctx, vx - 1, vy + 1, 7, 3, '#0a0c10');
              px(ctx, vx, vy + 1, 5, 2, '#181d26');
              px(ctx, vx + 1, vy + 1, 2, 1, '#94a3b8');
              if (vExtra) px(ctx, vx + 4, vy + 2, 1, 1, vExtra);
            }
          }
        });
      }
    }
  }

  // =========================================================================
  // 1E. 预烘焙贴地环境光遮蔽 (Contact AO) 与柔和悬崖/墙体落地阴影
  // =========================================================================
  _buildContactAO() {
    // 悬崖 / 厚墙投射到南侧草地的 11px 深邃渐隐长影
    this.ao.cliff_shadow_S = makeSprite(32, 32, (ctx) => {
      const g = ctx.createLinearGradient(0, 0, 0, 13);
      g.addColorStop(0, 'rgba(7, 12, 18, 0.46)');
      g.addColorStop(0.55, 'rgba(7, 12, 18, 0.22)');
      g.addColorStop(1, 'rgba(7, 12, 18, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 32, 13);
    });
    // 墙体/山体东侧柔和接触暗影
    this.ao.cliff_shadow_E = makeSprite(32, 32, (ctx) => {
      const g = ctx.createLinearGradient(0, 0, 8, 0);
      g.addColorStop(0, 'rgba(7, 12, 18, 0.30)');
      g.addColorStop(1, 'rgba(7, 12, 18, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 8, 32);
    });
    // 山体/墙体北西侧微弱贴地压暗 AO
    this.ao.cliff_ao_N = makeSprite(32, 32, (ctx) => {
      const g = ctx.createLinearGradient(0, 32, 0, 26);
      g.addColorStop(0, 'rgba(7, 12, 18, 0.24)');
      g.addColorStop(1, 'rgba(7, 12, 18, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 26, 32, 6);
    });
    // 建筑贴地接触阴影椭圆 (32×32 / 48×48 / 树木)
    this.ao.building_32 = makeSprite(36, 14, (ctx) => {
      pxEllipse(ctx, 18, 7, 16, 5.5, 'rgba(6, 10, 16, 0.28)');
      pxEllipse(ctx, 18, 7, 12, 3.8, 'rgba(6, 10, 16, 0.22)');
    });
    this.ao.building_48 = makeSprite(58, 18, (ctx) => {
      pxEllipse(ctx, 29, 9, 26, 7.5, 'rgba(6, 10, 16, 0.30)');
      pxEllipse(ctx, 29, 9, 20, 5.0, 'rgba(6, 10, 16, 0.22)');
    });
    this.ao.tree_ao = makeSprite(28, 12, (ctx) => {
      pxEllipse(ctx, 14, 6, 12, 4.5, 'rgba(6, 12, 10, 0.28)');
      pxEllipse(ctx, 14, 6, 8, 3.0, 'rgba(6, 12, 10, 0.20)');
    });
  }

  // =========================================================================
  // 8. v3.0 真多格分阶段巨构奇观 (96×96 3×3 / 160×96 5×3) · 3×3 星舰坠骸 · 运载火箭 · 空投舱
  // =========================================================================
  _buildMegastructures() {
    // 公共施工脚手架与警示桩绘制辅助
    const drawScaffold = (ctx, x, y, w, h, dense = false) => {
      px(ctx, x, y, 2, h, '#92400e');
      px(ctx, x + w - 2, y, 2, h, '#92400e');
      px(ctx, x, y + 2, w, 2, '#d97706');
      px(ctx, x, y + h - 4, w, 2, '#b45309');
      if (dense) {
        px(ctx, x, y + Math.floor(h / 2), w, 2, '#d97706');
        pxLine(ctx, x + 2, y + 3, x + w - 3, y + h - 4, '#f59e0b', 1);
      }
      // 四角施工灵灯
      px(ctx, x, y, 2, 2, '#facc15');
      px(ctx, x + w - 2, y, 2, 2, '#facc15');
    };

    // ----- 1) 地脉重塑天枢 (terraforming_nexus — 96×96 3×3) -----
    this.megastructures.terraforming_nexus_s1 = makeOutlinedSprite(96, 96, '#090e16', (ctx) => {
      // 八角玄岩地基与四向地脉引槽
      px(ctx, 10, 14, 76, 70, '#273244');
      px(ctx, 14, 18, 68, 62, '#3b4a61');
      px(ctx, 12, 14, 72, 3, '#94a3b8');
      px(ctx, 44, 16, 8, 66, '#0f172a');
      px(ctx, 14, 45, 68, 8, '#0f172a');
      px(ctx, 46, 18, 4, 62, '#0f766e');
      px(ctx, 16, 47, 64, 4, '#0f766e');
      pxEllipse(ctx, 48, 49, 14, 12, '#1e293b');
      pxRing(ctx, 48, 49, 13, 11, 10, 8, '#b45309');
      drawScaffold(ctx, 14, 20, 22, 56, false);
      drawScaffold(ctx, 60, 20, 22, 56, false);
    });
    this.megastructures.terraforming_nexus_s2 = makeOutlinedSprite(96, 96, '#090e16', (ctx) => {
      px(ctx, 8, 18, 80, 68, '#273244');
      px(ctx, 12, 22, 72, 60, '#3b4a61');
      px(ctx, 10, 18, 76, 3, '#94a3b8');
      // 升起的青铜鎏金八卦龙骨立柱与半成核心
      px(ctx, 20, 16, 8, 56, '#78350f'); px(ctx, 22, 16, 3, 56, '#d97706');
      px(ctx, 68, 16, 8, 56, '#78350f'); px(ctx, 70, 16, 3, 56, '#d97706');
      px(ctx, 22, 16, 52, 6, '#b45309'); px(ctx, 24, 17, 48, 2, '#facc15');
      pxRing(ctx, 48, 48, 20, 17, 16, 13, '#d97706');
      pxEllipse(ctx, 48, 48, 10, 10, '#0f766e');
      pxEllipse(ctx, 48, 48, 6, 6, '#38f9d7');
      drawScaffold(ctx, 10, 28, 16, 52, true);
      drawScaffold(ctx, 70, 28, 16, 52, true);
    });
    for (let f = 0; f < 2; f++) {
      this.megastructures[`terraforming_nexus_s3_${f}`] = makeOutlinedSprite(96, 96, '#08101c', (ctx) => {
        // 三阶宏伟黑曜青玉地脉高台
        px(ctx, 6, 60, 84, 28, '#1e293b');
        px(ctx, 10, 56, 76, 26, '#334155');
        px(ctx, 8, 60, 80, 2, '#94a3b8');
        px(ctx, 14, 56, 68, 2, '#e9c46a');
        // 四向注入大地的发光地脉钻井导管
        const glow = f === 0 ? '#38f9d7' : '#a5f3fc';
        px(ctx, 44, 62, 8, 26, '#0f172a'); px(ctx, 46, 62, 4, 26, glow);
        px(ctx, 8, 68, 26, 6, '#0f172a');  px(ctx, 8, 70, 26, 2, glow);
        px(ctx, 62, 68, 26, 6, '#0f172a'); px(ctx, 62, 70, 26, 2, glow);
        // 宏大朱铜天枢四柱 + 飞檐重檐观星阁
        px(ctx, 18, 24, 8, 38, '#7f1d1d'); px(ctx, 20, 24, 3, 38, '#dc2626');
        px(ctx, 70, 24, 8, 38, '#7f1d1d'); px(ctx, 72, 24, 3, 38, '#dc2626');
        px(ctx, 10, 18, 76, 8, '#1e3a5f');
        px(ctx, 14, 12, 68, 7, '#2c5282');
        px(ctx, 22, 7, 52, 6, '#3b6ea5');
        px(ctx, 10, 24, 76, 2, '#facc15');
        px(ctx, 7, 20, 5, 4, '#facc15'); px(ctx, 84, 20, 5, 4, '#facc15');
        // 中央悬浮旋转鎏金八卦浑天环 + 移山填海地心巨晶！
        const bob = f === 0 ? 0 : -2;
        pxRing(ctx, 48, 44 + bob, 20, 15, 17, 12, '#d97706');
        pxRing(ctx, 48, 44 + bob, 19, 14, 17.5, 12.5, '#facc15');
        pxEllipse(ctx, 48, 44 + bob, 10, 12, '#0d9488');
        pxEllipse(ctx, 48, 44 + bob, 7, 9, '#38f9d7');
        pxEllipse(ctx, 48, 43 + bob, 4, 5, '#ffffff');
        // 顶部避雷聚灵金尖塔
        px(ctx, 45, 2, 6, 8, '#facc15');
        px(ctx, 47, 1, 2, 4, '#ffffff');
      });
    }
    this.megastructures.terraforming_nexus = this.megastructures.terraforming_nexus_s3_0;

    // ----- 2) 九霄乾坤拒止巨炮 (orbital_railcannon — 96×96 3×3) -----
    this.megastructures.orbital_railcannon_s1 = makeOutlinedSprite(96, 96, '#090e16', (ctx) => {
      px(ctx, 8, 16, 80, 70, '#292524');
      px(ctx, 12, 20, 72, 62, '#44403c');
      px(ctx, 10, 16, 76, 3, '#a8a29e');
      // 巨炮反冲深沟与赤铜接地母线
      px(ctx, 24, 34, 48, 32, '#1c1917');
      px(ctx, 26, 36, 44, 28, '#334155');
      px(ctx, 14, 50, 12, 4, '#ea580c'); px(ctx, 70, 50, 12, 4, '#ea580c');
      drawScaffold(ctx, 14, 22, 20, 56, false);
      drawScaffold(ctx, 62, 22, 20, 56, false);
    });
    this.megastructures.orbital_railcannon_s2 = makeOutlinedSprite(96, 96, '#090e16', (ctx) => {
      px(ctx, 8, 26, 80, 60, '#292524');
      px(ctx, 12, 30, 72, 52, '#475569');
      // 斜指苍穹的双轨电磁炮身钢桁架
      pxLine(ctx, 26, 66, 70, 10, '#64748b', 8);
      pxLine(ctx, 36, 72, 80, 16, '#64748b', 8);
      pxLine(ctx, 31, 69, 75, 13, '#0f172a', 4);
      px(ctx, 42, 40, 14, 4, '#ea580c');
      px(ctx, 54, 24, 14, 4, '#ea580c');
      drawScaffold(ctx, 12, 32, 22, 48, true);
    });
    for (let f = 0; f < 2; f++) {
      this.megastructures[`orbital_railcannon_s3_${f}`] = makeOutlinedSprite(96, 96, '#080c16', (ctx) => {
        // 重装甲八角旋转炮台堡垒 + 朱金阵纹护盾
        px(ctx, 6, 52, 84, 36, '#1e293b');
        px(ctx, 10, 48, 76, 36, '#334155');
        px(ctx, 14, 44, 68, 12, '#475569');
        px(ctx, 10, 48, 76, 2, '#e9c46a');
        px(ctx, 14, 68, 22, 12, '#7f1d1d'); px(ctx, 16, 70, 18, 8, '#b91c1c');
        px(ctx, 60, 68, 22, 12, '#0f766e'); px(ctx, 62, 70, 18, 8, f === 0 ? '#14b8a6' : '#38f9d7');
        // 擎天双轨超导轨道炮管（45°斜刺九霄，鎏金符文电容环涌动！）
        pxLine(ctx, 22, 62, 70, 6, '#334155', 10);
        pxLine(ctx, 34, 70, 82, 14, '#334155', 10);
        pxLine(ctx, 22, 62, 70, 6, '#94a3b8', 3);
        pxLine(ctx, 34, 70, 82, 14, '#cbd5e1', 3);
        // 轨道间电浆蓄能槽
        const arcCol = f === 0 ? '#38f9d7' : '#ffffff';
        pxLine(ctx, 28, 66, 76, 10, '#0891b2', 5);
        pxLine(ctx, 28, 66, 76, 10, arcCol, 2);
        // 4 道鎏金符文电磁加速箍环
        const rings = [[34, 58], [46, 44], [58, 30], [70, 16]];
        for (let i = 0; i < rings.length; i++) {
          const [rx, ry] = rings[i];
          px(ctx, rx - 5, ry - 2, 16, 5, '#b45309');
          px(ctx, rx - 4, ry - 1, 14, 2, (i + f) % 2 === 0 ? '#fef08a' : '#38f9d7');
        }
        // 炮口高能电弧跳动
        pxEllipse(ctx, 78, 9, f === 0 ? 5 : 7, f === 0 ? 5 : 7, '#38f9d7');
        px(ctx, 77, 8, 3, 3, '#ffffff');
      });
    }
    this.megastructures.orbital_railcannon = this.megastructures.orbital_railcannon_s3_0;

    // ----- 3) 周天护界星穹塔 (planetary_dome — 96×96 3×3) -----
    this.megastructures.planetary_dome_s1 = makeOutlinedSprite(96, 96, '#090e16', (ctx) => {
      pxEllipse(ctx, 48, 54, 38, 30, '#334155');
      pxEllipse(ctx, 48, 52, 34, 26, '#475569');
      pxRing(ctx, 48, 52, 26, 20, 22, 16, '#38bdf8');
      pxEllipse(ctx, 48, 52, 10, 8, '#1e293b');
      drawScaffold(ctx, 16, 24, 18, 52, false);
      drawScaffold(ctx, 62, 24, 18, 52, false);
    });
    this.megastructures.planetary_dome_s2 = makeOutlinedSprite(96, 96, '#090e16', (ctx) => {
      pxEllipse(ctx, 48, 60, 38, 26, '#334155');
      pxEllipse(ctx, 48, 58, 32, 22, '#64748b');
      px(ctx, 42, 14, 12, 46, '#b45309');
      px(ctx, 44, 14, 8, 46, '#e9c46a');
      pxRing(ctx, 48, 28, 18, 12, 15, 9, '#38bdf8');
      drawScaffold(ctx, 20, 20, 16, 48, true);
      drawScaffold(ctx, 60, 20, 16, 48, true);
    });
    for (let f = 0; f < 2; f++) {
      this.megastructures[`planetary_dome_s3_${f}`] = makeOutlinedSprite(96, 96, '#070d1c', (ctx) => {
        // 汉白玉与鎏金周天星盘高台
        pxEllipse(ctx, 48, 68, 40, 20, '#334155');
        pxEllipse(ctx, 48, 65, 36, 17, '#cbd5e1');
        pxEllipse(ctx, 48, 64, 30, 13, '#e2e8f0');
        pxRing(ctx, 48, 64, 24, 10, 21, 8, '#38bdf8');
        // 四隅悬浮青玉棱镜副塔
        const pylons = [[16, 56], [80, 56], [24, 38], [72, 38]];
        for (const [qx, qy] of pylons) {
          px(ctx, qx - 3, qy, 6, 16, '#475569');
          px(ctx, qx - 2, qy - 5 + (f ? -1 : 0), 4, 6, '#38f9d7');
          px(ctx, qx - 1, qy - 4 + (f ? -1 : 0), 2, 3, '#ffffff');
        }
        // 中央璀璨星穹金塔身
        px(ctx, 40, 26, 16, 40, '#1e3a5f');
        px(ctx, 42, 26, 12, 38, '#38bdf8');
        px(ctx, 45, 26, 6, 38, '#e0f2fe');
        px(ctx, 38, 36, 20, 3, '#facc15');
        px(ctx, 36, 50, 24, 3, '#facc15');
        // 塔顶周天浑天星穹环 + 穹顶发生核心！
        const sR = f === 0 ? 15 : 17;
        pxRing(ctx, 48, 18, sR, 10, sR - 2.5, 7.5, '#facc15');
        pxRing(ctx, 48, 18, 11, 14, 8.5, 11.5, '#38f9d7');
        pxEllipse(ctx, 48, 18, 6, 6, '#38bdf8');
        pxEllipse(ctx, 48, 18, 3.5, 3.5, '#ffffff');
      });
    }
    this.megastructures.planetary_dome = this.megastructures.planetary_dome_s3_0;

    // ----- 4) 破穹运载火箭发射井·巡天母港 (rocket_starport — 160×96 5×3) -----
    this.megastructures.rocket_starport_s1 = makeOutlinedSprite(160, 96, '#090e16', (ctx) => {
      px(ctx, 6, 14, 148, 74, '#334155');
      px(ctx, 10, 18, 140, 66, '#475569');
      // 黄黑发射坪警示带 + 导流排气深坑
      for (let x = 12; x < 144; x += 12) {
        px(ctx, x, 18, 6, 4, '#facc15'); px(ctx, x + 6, 18, 6, 4, '#0f172a');
        px(ctx, x, 80, 6, 4, '#facc15'); px(ctx, x + 6, 80, 6, 4, '#0f172a');
      }
      px(ctx, 56, 30, 48, 40, '#0f172a');
      px(ctx, 60, 34, 40, 32, '#1e293b');
      drawScaffold(ctx, 16, 26, 26, 48, false);
      drawScaffold(ctx, 118, 26, 26, 48, false);
    });
    this.megastructures.rocket_starport_s2 = makeOutlinedSprite(160, 96, '#090e16', (ctx) => {
      px(ctx, 6, 20, 148, 68, '#334155');
      px(ctx, 10, 24, 140, 60, '#475569');
      px(ctx, 56, 34, 48, 38, '#0f172a');
      // 左侧朱红高耸脐带发射塔架（半成）
      px(ctx, 28, 6, 16, 68, '#7f1d1d');
      px(ctx, 30, 8, 12, 64, '#b91c1c');
      for (let y = 12; y < 70; y += 10) px(ctx, 28, y, 16, 2, '#facc15');
      px(ctx, 44, 24, 24, 4, '#d97706');
      // 右侧双球形液灵燃料罐
      pxEllipse(ctx, 126, 48, 13, 13, '#94a3b8');
      pxEllipse(ctx, 126, 46, 9, 9, '#cbd5e1');
      drawScaffold(ctx, 106, 34, 18, 46, true);
    });
    for (let f = 0; f < 2; f++) {
      this.megastructures[`rocket_starport_s3_${f}`] = makeOutlinedSprite(160, 96, '#080d16', (ctx) => {
        // 5×3 宏阔重工发射坪与黄黑警示边沿
        px(ctx, 4, 28, 152, 62, '#1e293b');
        px(ctx, 8, 32, 144, 54, '#475569');
        px(ctx, 8, 32, 144, 2, '#94a3b8');
        for (let x = 10; x < 146; x += 12) {
          px(ctx, x, 82, 6, 4, '#facc15'); px(ctx, x + 6, 82, 6, 4, '#0f172a');
        }
        // 中央灼烧导流发射井与四只固定夹臂
        px(ctx, 56, 40, 48, 36, '#090e16');
        px(ctx, 60, 44, 40, 28, '#1e293b');
        pxRing(ctx, 80, 58, 16, 11, 12, 8, f === 0 ? '#38f9d7' : '#facc15');
        px(ctx, 54, 54, 10, 5, '#d97706');
        px(ctx, 96, 54, 10, 5, '#d97706');
        // 左侧朱金飞檐重工脐带发射塔 + 悬臂摆杆
        px(ctx, 22, 6, 20, 72, '#7f1d1d');
        px(ctx, 25, 8, 14, 68, '#b91c1c');
        for (let y = 12; y < 74; y += 9) {
          px(ctx, 22, y, 20, 2, '#e9c46a');
          pxLine(ctx, 24, y, 40, y + 8, '#991b1b', 1);
        }
        px(ctx, 18, 4, 28, 4, '#1e3a5f');
        px(ctx, 18, 7, 28, 1, '#facc15');
        px(ctx, 31, 1, 2, 4, f === 0 ? '#ef4444' : '#fef08a'); // 塔顶航空信标
        px(ctx, 42, 18, 28, 4, '#d97706'); // 上摆臂
        px(ctx, 42, 34, 24, 4, '#b45309'); // 中摆臂
        // 右侧双青玉液灵低温球罐 + 测控雷达楼
        pxEllipse(ctx, 124, 44, 12, 12, '#0f766e');
        pxEllipse(ctx, 123, 42, 9, 9, '#38f9d7');
        px(ctx, 119, 38, 4, 3, '#ffffff');
        pxEllipse(ctx, 142, 58, 10, 10, '#b45309');
        pxEllipse(ctx, 141, 56, 7, 7, '#facc15');
        px(ctx, 106, 62, 24, 18, '#334155'); // 发射测控地堡
        px(ctx, 109, 65, 18, 5, f === 0 ? '#38f9d7' : '#a5f3fc'); // 监控屏窗
        px(ctx, 114, 54, 8, 8, '#cbd5e1');  // 跟踪雷达盘
        px(ctx, 117, 52, 2, 4, '#38f9d7');
      });
    }
    this.megastructures.rocket_starport = this.megastructures.rocket_starport_s3_0;

    // ----- 5) 破穹运载火箭 (orbital_rocket — 32×64 × 2帧，立于发射坪或喷焰冲霄！) -----
    for (let f = 0; f < 2; f++) {
      this.megastructures[`orbital_rocket_${f}`] = makeOutlinedSprite(32, 64, '#090e16', (ctx) => {
        // 鎏金青玉整流罩锥头
        px(ctx, 15, 2, 2, 4, '#facc15');
        px(ctx, 13, 5, 6, 5, '#e2e8f0');
        px(ctx, 11, 10, 10, 7, '#f8fafc');
        px(ctx, 11, 14, 10, 2, '#dc2626'); // 朱红整流罩腰带
        // 一二级雪白鎏金箭体 + 青玉灵能观察窗
        px(ctx, 10, 17, 12, 30, '#e2e8f0');
        px(ctx, 11, 17, 5, 30, '#ffffff');
        px(ctx, 18, 17, 4, 30, '#94a3b8');
        px(ctx, 10, 28, 12, 2, '#d97706');
        px(ctx, 14, 21, 4, 4, '#38f9d7');
        px(ctx, 15, 22, 2, 2, '#ffffff');
        // 双侧固体灵石助推器 + 尾翼
        px(ctx, 4, 26, 6, 22, '#cbd5e1');
        px(ctx, 5, 24, 4, 3, '#b91c1c');
        px(ctx, 22, 26, 6, 22, '#cbd5e1');
        px(ctx, 23, 24, 4, 3, '#b91c1c');
        px(ctx, 2, 44, 4, 7, '#7f1d1d');
        px(ctx, 26, 44, 4, 7, '#7f1d1d');
        // 三联引擎喷口 + 炽白青金尾焰
        px(ctx, 6, 48, 4, 3, '#334155');
        px(ctx, 13, 47, 6, 4, '#334155');
        px(ctx, 22, 48, 4, 3, '#334155');
        const fl = f === 0 ? 11 : 14;
        px(ctx, 12, 51, 8, fl, '#f97316');
        px(ctx, 14, 51, 4, fl - 2, '#fef08a');
        px(ctx, 15, 51, 2, fl - 5, '#ffffff');
        px(ctx, 6, 51, 4, fl - 4, '#38f9d7');
        px(ctx, 22, 51, 4, fl - 4, '#38f9d7');
      });
    }
    this.megastructures.orbital_rocket = this.megastructures.orbital_rocket_0;

    // ----- 6) 3×3 星舰坠骸 (crash_wreck — 96×96 × 2帧，焦土砸坑 + 断裂巨舰舰艏 + 紫青量子残核燃烟！) -----
    for (let f = 0; f < 2; f++) {
      this.megastructures[`crash_wreck_${f}`] = makeOutlinedSprite(96, 96, '#090910', (ctx) => {
        // 焦黑坠毁拖痕与灼伤岩坑
        pxEllipse(ctx, 48, 60, 42, 24, '#1c1917');
        pxEllipse(ctx, 46, 58, 36, 19, '#292524');
        // 斜插大地的断裂外星/古宗巨舰装甲残骸
        pxLine(ctx, 16, 64, 78, 22, '#334155', 22);
        pxLine(ctx, 18, 60, 76, 20, '#64748b', 12);
        pxLine(ctx, 20, 56, 74, 18, '#94a3b8', 4);
        // 撕裂的鎏金装甲肋板与暗舱缺口
        px(ctx, 30, 38, 24, 16, '#0f172a');
        px(ctx, 24, 50, 14, 6, '#b45309');
        px(ctx, 56, 30, 16, 6, '#d97706');
        // 裸露脉动的紫青星舰量子炉残核！
        pxEllipse(ctx, 42, 46, 9, 7, '#6d28d9');
        pxEllipse(ctx, 42, 46, 6, 5, f === 0 ? '#a855f7' : '#38f9d7');
        px(ctx, 41, 45, 3, 2, '#ffffff');
        // 碎裂引擎喷口与跳跃火苗/电弧
        px(ctx, 68, 16, 12, 12, '#1e293b');
        px(ctx, 70, 18, 8, 8, '#0f172a');
        px(ctx, 26, 58 + (f ? -2 : 0), 6, 7, '#f97316');
        px(ctx, 28, 57 + (f ? -2 : 0), 3, 5, '#fef08a');
        px(ctx, 58, 42 - (f ? 2 : 0), 5, 6, '#ea580c');
        px(ctx, 59, 41 - (f ? 2 : 0), 3, 4, '#facc15');
        px(ctx, 48 + f * 3, 36, 3, 2, '#38f9d7');
      });
    }
    this.megastructures.crash_wreck = this.megastructures.crash_wreck_0;

    // ----- 7) 空投登陆舱 (fx.drop_pod — 24×24) & 天外侦察器 (fx.alien_probe_0/1 — 32×32) -----
    this.fx.drop_pod = makeOutlinedSprite(24, 24, '#090c14', (ctx) => {
      px(ctx, 8, 2, 8, 4, '#f97316');
      px(ctx, 6, 5, 12, 11, '#334155');
      px(ctx, 8, 6, 8, 9, '#64748b');
      px(ctx, 10, 8, 4, 4, '#ef4444');
      px(ctx, 11, 9, 2, 2, '#fef08a');
      px(ctx, 4, 15, 16, 4, '#92400e');
      px(ctx, 6, 19, 12, 3, '#facc15');
    });
    for (let f = 0; f < 2; f++) {
      this.fx[`alien_probe_${f}`] = makeOutlinedSprite(32, 32, '#070a14', (ctx) => {
        const bob = f === 0 ? 0 : -2;
        pxRing(ctx, 16, 15 + bob, 11, 8, 8.5, 5.5, '#6d28d9');
        pxEllipse(ctx, 16, 14 + bob, 8, 8, '#1e293b');
        pxEllipse(ctx, 16, 13 + bob, 6, 6, '#334155');
        pxEllipse(ctx, 16, 14 + bob, 3.5, 3.5, f === 0 ? '#38f9d7' : '#c084fc');
        px(ctx, 15, 13 + bob, 2, 2, '#ffffff');
        px(ctx, 15, 22 + bob, 2, 7, '#0f766e');
        px(ctx, 10, 21 + bob, 2, 5, '#475569');
        px(ctx, 20, 21 + bob, 2, 5, '#475569');
      });
    }
    this.fx.alien_probe = this.fx.alien_probe_0;
  }

  // =========================================================================
  // 9. v3.0 陆行灵能战车 (16×16) & 轨道巡天母舰 (16×16) 模块化网格瓦片
  // =========================================================================
  _buildVehicleSprites() {
    const mk = (outline, fn) => makeOutlinedSprite(16, 16, outline, fn);

    // --- 陆行灵能战车组件 (this.vehicleParts) ---
    this.vehicleParts.chassis = mk('#0b101a', (ctx) => {
      px(ctx, 2, 2, 12, 12, '#334155');
      px(ctx, 3, 3, 10, 10, '#475569');
      px(ctx, 4, 4, 8, 8, '#1e293b');
      px(ctx, 2, 2, 3, 3, '#94a3b8'); px(ctx, 11, 2, 3, 3, '#94a3b8');
      px(ctx, 2, 11, 3, 3, '#94a3b8'); px(ctx, 11, 11, 3, 3, '#94a3b8');
      px(ctx, 7, 4, 2, 8, '#64748b'); px(ctx, 4, 7, 8, 2, '#64748b');
    });
    this.vehicleParts.wheel = mk('#090c12', (ctx) => {
      px(ctx, 3, 2, 10, 12, '#1c1917');
      px(ctx, 4, 3, 8, 10, '#292524');
      px(ctx, 3, 4, 10, 2, '#44403c'); px(ctx, 3, 10, 10, 2, '#44403c');
      px(ctx, 6, 5, 4, 6, '#94a3b8');
      px(ctx, 7, 7, 2, 2, '#facc15');
    });
    this.vehicleParts.hover = mk('#061824', (ctx) => {
      pxEllipse(ctx, 8, 8, 6, 6, '#0f766e');
      pxRing(ctx, 8, 8, 5.5, 5.5, 3.5, 3.5, '#38f9d7');
      pxEllipse(ctx, 8, 8, 2.5, 2.5, '#a5f3fc');
      px(ctx, 7, 7, 2, 2, '#ffffff');
    });
    this.vehicleParts.engine = mk('#140d07', (ctx) => {
      px(ctx, 2, 3, 12, 10, '#78350f');
      px(ctx, 3, 4, 10, 8, '#b45309');
      px(ctx, 5, 5, 6, 6, '#0f172a');
      px(ctx, 6, 6, 4, 4, '#38f9d7');
      px(ctx, 7, 7, 2, 2, '#ffffff');
      px(ctx, 4, 2, 2, 2, '#facc15'); px(ctx, 10, 2, 2, 2, '#facc15');
    });
    this.vehicleParts.battery = mk('#09131c', (ctx) => {
      px(ctx, 3, 3, 10, 11, '#1e293b');
      px(ctx, 4, 4, 8, 9, '#0e7490');
      px(ctx, 5, 1, 2, 2, '#facc15'); px(ctx, 9, 1, 2, 2, '#facc15');
      px(ctx, 5, 6, 6, 2, '#38f9d7'); px(ctx, 5, 9, 6, 2, '#4ade80');
    });
    this.vehicleParts.armor = mk('#0c1018', (ctx) => {
      px(ctx, 1, 1, 14, 14, '#475569');
      px(ctx, 2, 2, 12, 12, '#64748b');
      px(ctx, 2, 2, 12, 2, '#cbd5e1');
      px(ctx, 2, 12, 12, 2, '#334155');
      px(ctx, 3, 3, 1, 1, '#e9c46a'); px(ctx, 12, 3, 1, 1, '#e9c46a');
      px(ctx, 3, 12, 1, 1, '#e9c46a'); px(ctx, 12, 12, 1, 1, '#e9c46a');
      px(ctx, 6, 6, 4, 4, '#d97706');
    });
    this.vehicleParts.cockpit = mk('#08101c', (ctx) => {
      px(ctx, 2, 2, 12, 12, '#1e3a5f');
      px(ctx, 3, 3, 10, 10, '#0284c7');
      px(ctx, 4, 4, 8, 5, '#38bdf8');
      px(ctx, 5, 4, 4, 2, '#e0f2fe');
      px(ctx, 4, 10, 8, 3, '#b45309');
      px(ctx, 6, 10, 4, 2, '#facc15');
    });
    this.vehicleParts.turret = mk('#140b08', (ctx) => {
      pxEllipse(ctx, 8, 9, 5, 5, '#475569');
      pxEllipse(ctx, 8, 9, 3.5, 3.5, '#b45309');
      px(ctx, 7, 1, 2, 8, '#cbd5e1');
      px(ctx, 6, 2, 4, 2, '#38f9d7');
      px(ctx, 7, 8, 2, 2, '#facc15');
    });
    this.vehicleParts.cargo = mk('#170e07', (ctx) => {
      px(ctx, 2, 2, 12, 12, '#78350f');
      px(ctx, 3, 3, 10, 10, '#a16207');
      px(ctx, 3, 7, 10, 2, '#d97706');
      px(ctx, 7, 3, 2, 10, '#d97706');
      px(ctx, 6, 6, 4, 4, '#facc15');
    });
    this.vehicleParts.workshop = mk('#0c121a', (ctx) => {
      px(ctx, 2, 2, 12, 12, '#334155');
      px(ctx, 3, 3, 10, 10, '#0f766e');
      px(ctx, 4, 5, 8, 6, '#1e293b');
      px(ctx, 5, 6, 6, 4, '#f97316');
      px(ctx, 7, 7, 2, 2, '#fef08a');
    });
    this.vehicleParts.headlight = mk('#121008', (ctx) => {
      px(ctx, 3, 4, 10, 9, '#334155');
      px(ctx, 4, 3, 8, 6, '#facc15');
      px(ctx, 5, 4, 6, 4, '#fef08a');
      px(ctx, 6, 4, 4, 2, '#ffffff');
    });
    // 兼容别名 + vehicles.js 精确部件补齐 (tread / silent_drive / hover_array / battery_pack / cargo_box)
    this.vehicleParts.tread = mk('#090c12', (ctx) => {
      px(ctx, 2, 1, 12, 14, '#1c1917');
      px(ctx, 3, 2, 10, 12, '#44403c');
      for (let y = 2; y < 14; y += 3) px(ctx, 2, y, 12, 1, '#78716c');
      px(ctx, 6, 4, 4, 8, '#94a3b8');
      px(ctx, 7, 7, 2, 2, '#facc15');
    });
    this.vehicleParts.silent_drive = mk('#0a081c', (ctx) => {
      px(ctx, 2, 3, 12, 10, '#1e1b4b');
      px(ctx, 3, 4, 10, 8, '#4c1d95');
      px(ctx, 5, 5, 6, 6, '#38f9d7');
      px(ctx, 6, 6, 4, 4, '#a5f3fc');
      px(ctx, 7, 7, 2, 2, '#ffffff');
    });
    this.vehicleParts.frame = this.vehicleParts.chassis;
    this.vehicleParts.wheels = this.vehicleParts.wheel;
    this.vehicleParts.hover_pad = this.vehicleParts.hover;
    this.vehicleParts.hover_array = this.vehicleParts.hover;
    this.vehicleParts.spirit_engine = this.vehicleParts.engine;
    this.vehicleParts.battery_pack = this.vehicleParts.battery;
    this.vehicleParts.armor_plate = this.vehicleParts.armor;
    this.vehicleParts.driver_seat = this.vehicleParts.cockpit;
    this.vehicleParts.seat = this.vehicleParts.cockpit;
    this.vehicleParts.auto_turret = this.vehicleParts.turret;
    this.vehicleParts.cargo_bay = this.vehicleParts.cargo;
    this.vehicleParts.cargo_box = this.vehicleParts.cargo;
    this.vehicleParts.mobile_workshop = this.vehicleParts.workshop;
    this.vehicleParts.searchlight = this.vehicleParts.headlight;

    // --- 轨道巡天母舰「巡天仙舰」甲板模块 (this.shipModules) ---
    this.shipModules.hull = mk('#080d18', (ctx) => {
      px(ctx, 1, 1, 14, 14, '#1e293b');
      px(ctx, 2, 2, 12, 12, '#334155');
      px(ctx, 2, 2, 12, 2, '#94a3b8');
      px(ctx, 5, 5, 6, 6, '#475569');
      px(ctx, 3, 12, 10, 1, '#e9c46a');
    });
    this.shipModules.bridge = mk('#081020', (ctx) => {
      px(ctx, 2, 2, 12, 12, '#1e3a5f');
      px(ctx, 3, 3, 10, 10, '#2c5282');
      px(ctx, 3, 4, 10, 4, '#38f9d7');
      px(ctx, 5, 5, 6, 2, '#ffffff');
      px(ctx, 2, 11, 12, 2, '#facc15');
    });
    this.shipModules.warp_drive = mk('#0c0620', (ctx) => {
      px(ctx, 2, 2, 12, 12, '#3b0764');
      pxRing(ctx, 8, 8, 5.5, 5.5, 3.5, 3.5, '#c084fc');
      pxEllipse(ctx, 8, 8, 2.5, 2.5, '#38f9d7');
      px(ctx, 7, 7, 2, 2, '#ffffff');
    });
    this.shipModules.reactor = mk('#180a06', (ctx) => {
      px(ctx, 2, 2, 12, 12, '#7c2d12');
      pxRing(ctx, 8, 8, 5.5, 5.5, 3.5, 3.5, '#facc15');
      pxEllipse(ctx, 8, 8, 3, 3, '#f97316');
      px(ctx, 7, 7, 2, 2, '#ffffff');
    });
    this.shipModules.shield_gen = mk('#061524', (ctx) => {
      px(ctx, 2, 2, 12, 12, '#0c4a6e');
      pxRing(ctx, 8, 8, 5.5, 5.5, 3.8, 3.8, '#38bdf8');
      px(ctx, 7, 4, 2, 8, '#a5f3fc'); px(ctx, 4, 7, 8, 2, '#a5f3fc');
      px(ctx, 7, 7, 2, 2, '#ffffff');
    });
    this.shipModules.farm_bay = mk('#07180e', (ctx) => {
      px(ctx, 2, 2, 12, 12, '#14532d');
      px(ctx, 3, 3, 10, 10, '#16a34a');
      px(ctx, 4, 5, 8, 2, '#4ade80'); px(ctx, 4, 9, 8, 2, '#86efac');
      px(ctx, 3, 2, 10, 1, '#a5f3fc');
    });
    this.shipModules.cultivation_bay = mk('#120c1c', (ctx) => {
      px(ctx, 2, 2, 12, 12, '#312e81');
      pxRing(ctx, 8, 8, 5, 5, 3, 3, '#facc15');
      px(ctx, 7, 5, 2, 6, '#38f9d7');
      px(ctx, 6, 7, 4, 2, '#fef08a');
    });
    this.shipModules.orbital_lance = mk('#180810', (ctx) => {
      px(ctx, 4, 1, 8, 14, '#334155');
      px(ctx, 6, 1, 4, 14, '#dc2626');
      px(ctx, 7, 1, 2, 14, '#fef08a');
      px(ctx, 3, 5, 10, 2, '#facc15');
      px(ctx, 3, 10, 10, 2, '#38f9d7');
    });
    this.shipModules.drop_bay = mk('#140d07', (ctx) => {
      px(ctx, 2, 2, 12, 12, '#44403c');
      px(ctx, 4, 4, 8, 8, '#0f172a');
      px(ctx, 6, 5, 4, 6, '#f97316');
      px(ctx, 7, 6, 2, 4, '#fef08a');
      px(ctx, 2, 12, 12, 2, '#facc15');
    });
    // 兼容别名 + vehicles.js ORBITAL_MODULE_DEFS 精确键名
    this.shipModules.keel = this.shipModules.hull;
    this.shipModules.hull_keel = this.shipModules.hull;
    this.shipModules.command_bridge = this.shipModules.bridge;
    this.shipModules.engine = this.shipModules.warp_drive;
    this.shipModules.fusion_reactor = this.shipModules.reactor;
    this.shipModules.shield = this.shipModules.shield_gen;
    this.shipModules.eco_farm = this.shipModules.farm_bay;
    this.shipModules.eco_farm_bay = this.shipModules.farm_bay;
    this.shipModules.dojo_bay = this.shipModules.cultivation_bay;
    this.shipModules.cultivation_chamber = this.shipModules.cultivation_bay;
    this.shipModules.lance_cannon = this.shipModules.orbital_lance;
    this.shipModules.bow_orbital_lance = this.shipModules.orbital_lance;
    this.shipModules.drop_pod_bay = this.shipModules.drop_bay;
  }
}
