// 战场之外仍有地貌。按四乘四地块的连续高程场取样，边界不生成可互动地块。
import { MAT, makeHdSprite } from './pixelKernel.js';
import { noiseSource } from './pixelCraft.js';

const landscapes = {
  merchant: ['#0c2638','#113447','#164154','#1d5060','#256271','#357883','#629b9d','#a6c4af'],
  sword:    ['#14202e','#203040','#2c4555','#405768','#536c78','#688694','#93aab2','#cad7d2'],
  mojia:    ['#101e23','#172c2c','#213839','#284840','#39594a','#496c50','#68865a','#99a76f'],
  corp:     ['#241927','#342333','#472e35','#593937','#77483a','#95583f','#b87653','#df9f6b'],
  undead:   ['#181627','#242035','#302b45','#3f3654','#4b4766','#5c5570','#787582','#8aaba0'],
  tianting: ['#151332','#231d4a','#2b2d5e','#343967','#434777','#625783','#806f9f','#ceaaa5'],
};
const side = 256;
const index = (x, y) => ((y & 255) << 8) | (x & 255);

// 低频高程确定连成片的山脊或水流，细波纹只影响山体的明暗面。
function heightField(type) {
  const sea = type === 'merchant', sky = type === 'tianting';
  const field = new Float32Array(side * side);
  const rand = noiseSource(2357 + Object.keys(landscapes).indexOf(type) * 637);
  for (let octave = 0; octave < 5; octave++) {
    const nx = 4 << octave;
    const ny = Math.min(128, (sea ? 16 : sky ? 8 : 4) << octave);
    const cells = Float32Array.from({ length: nx * ny }, rand);
    const weight = [0.58,0.26,0.13,0.07,0.035][octave];
    for (let y = 0; y < side; y++) {
      const fy = y * ny / side;
      const y0 = Math.floor(fy);
      const y1 = (y0 + 1) % ny;
      const t = fy - y0, v = t * t * (3 - t);
      const off = sea ? Math.sin(y * Math.PI / 32) * 5 : (sky ? y : 0);
      for (let x = 0; x < side; x++) {
        const fx = (x + side + off) * nx / side;
        const xi = Math.floor(fx), x0 = xi % nx, x1 = (x0 + 1) % nx;
        const p = fx - xi, u = p * p * (3 - 2 * p);
        const a = cells[y0 * nx + x0] * (1 - u) + cells[y0 * nx + x1] * u;
        const b = cells[y1 * nx + x0] * (1 - u) + cells[y1 * nx + x1] * u;
        field[index(x,y)] += weight * (a * (1 - v) + b * v);
      }
    }
  }
  return field;
}

function exterior(s, theme, field, ox, oy) {
  const tones = landscapes[theme];
  const sea = theme === 'merchant', sky = theme === 'tianting';
  const pine = theme === 'mojia';
  for (let y=0; y<64; y++) {
    for (let x=0; x<64; x++) {
      const X=x+ox, Y=y+oy;
      const z = field[index(X,Y)];
      const ls = field[index(X+2,Y+3)] - field[index(X-2,Y-3)];
      const detail = field[index(X+1,Y+1)] - field[index(X-1,Y-1)];
      let level;
      if (sea) {
        const ripple = field[index(X+43,Y+92)];
        level = 1 + Math.floor(z * 3.7);
        if (ls > .01 && detail > .027 && ripple > .52) level++;
        if (ls > .03 && detail > .06 && ripple > .65) level += 2;
      } else if (sky) {
        const spark = (Math.imul(X + Y * 71, 51767) ^ Math.imul(Y + X * 29, 26419)) >>> 0;
        level = (spark % 643 < 2) ? 7 : Math.floor(1.7 + z * z * 5.8 + ls * 5);
      } else {
        const contour = z * (pine ? 14 : 6);
        const f = contour - Math.floor(contour);
        const rim = f < .18 && ls > 0.014 ? 1 : f > .72 && ls < -.014 ? -1 : 0;
        level = Math.floor(1 + z * 3.9 + ls * 15 + detail * 11 + rim);
      }
      s.px(x,y,tones[Math.max(0, Math.min(7,level))],1,MAT.NO_OUTLINE | MAT.DITHER);
    }
  }
}

export function registerVergeArt(bank) {
  if (!bank?.tiles || typeof document === 'undefined') return;
  for (const theme of Object.keys(landscapes)) {
    const field = heightField(theme);
    for (let i=0;i<16;i++) {
      bank.tiles['verge_' + theme + '_' + i] = makeHdSprite(64,64,32,32,
        s => exterior(s,theme,field,(i % 4) * 64, (i >> 2) * 64), {profile:'tile'});
    }
  }
}

// 只缓存当前城的图样，跑图时不保留六组大画布。
const mats = new WeakMap();
function getMat(bank, theme) {
  const prev = mats.get(bank);
  if (prev?.theme === theme) return prev.canvas;
  if (typeof document === 'undefined' || !bank.tiles['verge_' + theme + '_0']) return null;
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = side;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  for (let i=0;i<16;i++) ctx.drawImage(bank.tiles['verge_' + theme + '_' + i],(i%4)*64,(i>>2)*64);
  mats.set(bank,{theme,canvas});
  return canvas;
}

export function drawOutlands(ctx, bank, world, view) {
  if (world?.layerType !== 'siege' || world.isSpaceSiege) return;
  const {width,height,eff,tx,ty} = view;
  const r = Math.round(tx + world.width * 32 * eff);
  const b = Math.round(ty + world.height * 32 * eff);
  if (tx <= 0 && ty <= 0 && r >= width && b >= height) return;
  const theme = Object.hasOwn(landscapes,world.siegeTheme) ? world.siegeTheme : 'merchant';
  const canvas = getMat(bank,theme);
  if (!canvas) return;
  // 物理像素边界与区块对齐。裁去场内全部区域，透明水面与发光层不重复上色。
  ctx.save();
  ctx.setTransform(1,0,0,1,0,0);
  ctx.imageSmoothingEnabled = false;
  ctx.beginPath();
  ctx.rect(0,0,width,height);
  ctx.rect(tx,ty,r-tx,b-ty);
  ctx.clip('evenodd');
  const pitch = 128 * eff;
  const startX = Math.floor(-tx / pitch);
  const startY = Math.floor(-ty / pitch);
  for (let i = startY; ty + i * pitch < height; i++) {
    const y0 = Math.round(ty + i * pitch), y1 = Math.round(ty + (i+1)*pitch);
    for (let j = startX; tx + j * pitch < width; j++) {
      const x0 = Math.round(tx + j * pitch), x1 = Math.round(tx + (j+1)*pitch);
      if (y0 >= ty && y1 <= b && x0 >= tx && x1 <= r) continue;
      ctx.drawImage(canvas,x0,y0,x1-x0,y1-y0);
    }
  }
  // 场边低崖叠影，向外逐层变浅，提示活动边界。
  for (const [width, color] of [[28,'#10142e24'],[14,'#0d152942'],[7,'#0b152a60'],[2,'#b2b88f9f']]) {
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(2,Math.round(width * eff));
    ctx.strokeRect(tx,ty,r-tx,b-ty);
  }
  ctx.restore();
}

// 规划模式最远能把边线移到视野中线。亲身模式在边缘给人物留出操作空间。
export function containSiegeCamera(cam, world, viewportW, viewportH, planning) {
  if (world?.layerType !== 'siege') return;
  const bound = (n, extent, screen, gutter) => {
    const inset = planning ? 0 : Math.min(extent * .5, Math.max(0, screen * .5 - gutter) / cam.zoom);
    return Math.min(extent-inset,Math.max(inset,n));
  };
  cam.x = bound(cam.x, world.width * 32, viewportW, Math.min(190, viewportW * .17));
  cam.y = bound(cam.y, world.height * 32, viewportH, Math.min(132, viewportH * .2));
}
