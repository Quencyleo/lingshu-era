// 作物收获物与生产原料。像素坐标沿用 icon32，内部造型保留两格空白，由内核补上选择性描边。
import { apothecaryIcons } from './apothecaryArt.js';
import { banquetIcons } from './banquetArt.js';
import { curioIcons } from './curioArt.js';
import { CROPS, ITEMS } from './config.js';
import { ramp, MAT, PALETTES } from './pixelKernel.js';
import { art, face, stroke, box, rivet, gem, organic, metal, timber, stone, gold, ice, jade, bronze, crystal } from './pixelCraft.js';

const painters = {};

// 五阶色随材质分开调。蔬果受光偏蜜黄，背光向紫红、蓝青过渡。
const leafGreen = ramp('#61aa43', { warm: '#faef76', cool: '#0b3846', contrast: 1.46 });
const spring = ramp('#99c83d', { warm: '#fff67c', cool: '#14513e', contrast: 1.52 });
const mint = ramp('#3aaf7d', { warm: '#e6ffa5', cool: '#0b2542', contrast: 1.4 });
const cream = ramp('#eedaad', { warm: '#ffffff', cool: '#5c3753', contrast: 1.44 });
const garlic = ramp('#e9dfd1', { warm: '#fffdf1', cool: '#744783', contrast: 1.45 });
const red = ramp('#e43d45', { warm: '#ffd36f', cool: '#440c44', contrast: 1.39 });
const berry = ramp('#c62958', { warm: '#ffc5b2', cool: '#361341', contrast: 1.46 });
const peach = ramp('#fa7b75', { warm: '#fff6ae', cool: '#8b1652', contrast: 1.55 });
const orange = ramp('#f08323', { warm: '#fff37c', cool: '#86212a', contrast: 1.41 });
const earth = ramp('#c7864a', { warm: '#ffec8e', cool: '#67293e', contrast: 1.33 });
const grape = ramp('#954abb', { warm: '#ffbfee', cool: '#20154b', contrast: 1.38 });
const indigo = ramp('#4a6bcc', { warm: '#bbfaff', cool: '#180c45', contrast: 1.48 });
const plum = ramp('#932f76', { warm: '#ffc6bb', cool: '#3c0c43', contrast: 1.37 });
const frost = ramp('#66dbec', { warm: '#f8ffff', cool: '#362979', contrast: 1.36 });
const maize = ramp('#f4bd29', { warm: '#fffac2', cool: '#a7330d', contrast: 1.6 });
const petal = ramp('#f986ae', { warm: '#fff2df', cool: '#831b4f', contrast: 1.5 });
const shine = MAT.SPARKLE;

// 果肉、花瓣和根茎按轮廓逐行取样。底部收尖、弯曲与分瓣改变实际剪影。
function bulb(s, x, y, rx, ry, p, part, taper = 0, lean = 0, ribs = 0) {
  for (let j = Math.ceil(y - ry); j <= y + ry; j++) {
    const v = (j - y) / ry;
    const mid = x + v * lean;
    const width = rx * (1 - taper * v);
    const reach = width * Math.sqrt(Math.max(0, 1 - v * v));
    for (let i = Math.ceil(mid - reach); i <= mid + reach; i++) {
      const u = (i - mid) / width;
      const n = Math.sqrt(Math.max(0, 1 - u * u - v * v));
      const segments = ribs ? Math.sin(Math.asin(Math.max(-1, Math.min(u, 1))) * ribs) * 0.28 : 0;
      const light = -u * 0.62 - v * 0.68 - (1 - n) * 0.29 + segments;
      const color = light > 0.58 ? p.hi : light > 0.20 ? p.lt : light > -0.32 ? p.b : light > -0.74 ? p.md : p.dk;
      s.px(i, j, color, part, organic);
    }
  }
}

// 叶缘与叶脉共享弯曲中轴，向光半片高一档，背光半片与叶根压暗。
function leaf(s, x, y, tx, ty, width, pal, part, bend = 0) {
  const dx = tx - x, dy = ty - y, len = Math.hypot(dx, dy);
  const nx = -dy / len, ny = dx / len;
  const lightSide = (nx * 0.6 + ny * 0.7) > 0 ? -1 : 1;
  const reach = Math.ceil(width + Math.abs(bend));
  for (let j = Math.min(y, ty) - reach; j <= Math.max(y, ty) + reach; j++) {
    for (let i = Math.min(x, tx) - reach; i <= Math.max(x, tx) + reach; i++) {
      const t = ((i - x) * dx + (j - y) * dy) / (len * len);
      if (t < 0 || t > 1) continue;
      const wave = Math.sin(Math.PI * t);
      const across = ((i - x) * nx + (j - y) * ny - bend * wave) * lightSide;
      const r = 0.36 + width * Math.pow(wave, 0.84);
      if (Math.abs(across) > r) continue;
      const c = t < 0.15 ? pal.dk : across > 0.45 ? (across > r - 1.1 ? pal.hi : pal.lt)
        : across < -0.45 ? (across < -r + 1.1 ? pal.md : pal.b) : pal.md;
      s.px(i, j, c, part, organic);
    }
  }
}

function spot(s, x, y, color = '#fffbe0', length = 3) {
  s.rect(x, y, length, 1, color, 10, shine);
  s.px(x - 1, y + 1, color, 10, shine);
}

function sprig(s, x, y, p = leafGreen) {
  stroke(s, [x,y, x-1,y-4, x+1,y-7], timber.dk, 3, 1, organic);
  stroke(s, [x-1,y-1, x-2,y-4, x,y-7], timber.lt, 1, 1, organic);
  leaf(s, x, y-2, x+10, y-6, 3.2, p, 2, -0.5);
}

function calyx(s, x, y, p = leafGreen) {
  face(s, [x-9,y+2, x-4,y, x-6,y-3, x-1,y-1, x,y-4, x+2,y-1, x+6,y-2,
    x+4,y+1, x+9,y+4, x+3,y+3, x+2,y+7, x-1,y+3, x-7,y+5, x-4,y+2], p.dk, 5, organic);
  leaf(s, x, y, x-8, y+2, 1.7, p, 6);
  leaf(s, x, y, x+7, y+3, 1.6, p, 7);
  leaf(s, x, y, x+1, y+5, 1.4, p, 8);
  s.rect(x-1, y-4, 3, 5, p.md, 9, organic);
  s.line(x-1, y, x-1, y-4, p.hi, 9, organic);
}

function grain(s, x, y, p, part, tilt) {
  bulb(s, x, y, 1.8, 2.5, p, part, 0.08, tilt);
  s.rect(x-1, y-1, 2, 1, p.hi, part, organic);
}

painters.rice = s => {
  leaf(s, 8, 27, 6, 9, 2.7, leafGreen, 1, 2);
  leaf(s, 9, 26, 27, 17, 3.1, spring, 2, -2);
  for (const [x, y, n] of [[17,5,3],[25,8,4],[12,9,5]]) {
    stroke(s, [x,y, x-1,y+6, 8,27], gold.dk, 2, n, organic);
    stroke(s, [x-1,y, x-2,y+6, 7,27], maize.lt, 1, n, organic);
    grain(s, x, y, maize, n, 0.9);
    for (let j = 0; j < 3; j++) {
      grain(s, x-3-j, y+3+j*3, gold, n, 0.7);
      grain(s, x+1-j, y+4+j*3, maize, n, -1);
    }
  }
  stroke(s,[6,21, 13,25],berry.dk,4,8,organic);
  stroke(s,[6,20, 13,24],red.lt,2,8,organic);
  s.rect(8,21,3,2,cream.hi,8,shine);
};

painters.cyberwheat = s => {
  leaf(s, 6, 27, 5, 10, 3.5, mint, 1, 3);
  leaf(s, 8, 27, 27, 22, 3.5, frost, 2, -2);
  stroke(s,[6,27, 25,5], jade.dk,4,3,metal);
  stroke(s,[5,27, 24,4], gold.lt,2,3,metal);
  for (let n = 0; n < 4; n++) {
    const x = 10+n*4, y = 21-n*4;
    for (const d of [-1,1]) {
      const u = x + d*3, v = y+d*3;
      const p = d < 0 ? frost : indigo;
      face(s, [u-3,v-1, u-1,v-4, u+3,v-4, u+2,v+1, u-2,v+2], p.dk, n+4, MAT.CRYSTAL);
      face(s, [u-3,v-1, u-1,v-4, u+3,v-4, u,v], p.lt, n+4, MAT.CRYSTAL);
      s.line(u-1,v-3,u+1,v-3,'#f5fff9',n+4,shine);
    }
  }
  s.disc(25,5,2.6,2.6,gold.b,8,metal);
  spot(s,24,4,cream.hi,2);
};

painters.icelotus = s => {
  for (const sign of [-1, 1]) {
    leaf(s, 16,26,16+sign*13,23,2.7,jade,1,-sign);
    leaf(s, 16,24,16+sign*10,7,3.6,ice,2,0);
  }
  leaf(s, 16,23,15,3,5.6,frost,3);
  for (const sign of [-1,1]) {
    leaf(s, 16,25,16+sign*13,13,4.1,ice,sign+5,sign*2);
  }
  bulb(s,15.5,17.5,4.5,3.4,maize,7);
  for (let n = -1; n <= 1; n++) s.rect(15+n*3,15-Math.abs(n),2,2,cream.hi,7,shine);
  leaf(s,16,26,9,18,3.6,frost,8);
  leaf(s,16,26,23,18,3.6,ice,9);
};

painters.bloodginseng = s => {
  for (const [tx,ty] of [[6,4],[14,3],[26,4]]) leaf(s,16,12,tx,ty,2.4,leafGreen,1);
  for (const [x,y] of [[12,7],[17,5],[21,9]]) bulb(s,x,y,2.6,2.4,berry,2);
  stroke(s,[12,17, 10,21, 5,23, 4,26],red.md,3,3,organic);
  stroke(s,[12,17, 9,21, 5,23],red.lt,1,3,organic);
  stroke(s,[15,19, 16,23, 13,28],red.b,3,4,organic);
  stroke(s,[18,18, 22,23, 20,28],berry.b,2,5,organic);
  stroke(s,[18,14, 25,14, 27,19],earth.b,2,5,organic);
  bulb(s,15,15,5.2,7.4,red,6,0.25,-1.6);
  stroke(s,[12,12, 16,14, 20,14],berry.md,1,7,organic);
  stroke(s,[11,16, 14,17, 18,17],berry.md,1,7,organic);
  spot(s,13,10,'#ffc572');
};

painters.peach_fruit = s => {
  sprig(s,15,11);
  leaf(s,14,10,4,5,2.9,mint,2);
  bulb(s,12,17,8.9,10.1,peach,3,0.14,2);
  bulb(s,19,18,8.8,10.0,peach,4,0.17,-1.8);
  stroke(s,[16,11, 14,15, 14,18, 16,21],berry.b,1,4,organic);
  spot(s,8,11);
  s.rect(17,24,5,2,berry.b,5,organic);
};

function blossom(s, cx, cy, radius, count, petals, core, firstPart = 1) {
  for (let n = 0; n < count; n++) {
    const a = n * (2*Math.PI / count);
    const tx = Math.round(cx + radius * Math.sin(a));
    const ty = Math.round(cy - radius * Math.cos(a));
    leaf(s, cx, cy, tx, ty, radius * (count > 7 ? 0.19 : 0.29), petals, firstPart+n, 0.85);
  }
  bulb(s,cx,cy,radius*0.40,radius*0.38,core,firstPart+count);
}

painters.star_flower = s => {
  stroke(s,[7,27, 13,24, 18,15],mint.md,3,1,organic);
  leaf(s,10,26,4,16,3.2,leafGreen,2);
  leaf(s,13,23,26,24,2.5,mint,3,1.0);
  blossom(s,17,14,12,5,indigo,maize,4);
  for (let n = 0; n < 5; n++) {
    const a = n*2*Math.PI/5;
    const dx = Math.round(8*Math.sin(a)), dy = Math.round(-8*Math.cos(a));
    s.line(17,14,17+dx,14+dy,frost.hi,9,shine);
  }
  bulb(s,17,14,3.8,3.8,maize,10);
  spot(s,16,12);
};

painters.quantum_shroom = s => {
  bulb(s,17,22,4.4,6.6,garlic,1,-0.24,1.2);
  s.rect(13,19,8,2,grape.md,1,organic);
  bulb(s,16,15,12.9,4.8,indigo,2);
  for (let n = -2; n <= 2; n++) s.line(16+n*2,16,16+n*4,18,frost.b,2,organic);
  for (let j = 4; j <= 16; j++) {
    const dy = (j-16)/12.6;
    const radius = Math.round(13*Math.sqrt(1 - dy*dy));
    for (let i=16-radius; i<=16+radius; i++) {
      const score = (i-16)*0.7 + (j-11)*0.9;
      const col = j===16 ? grape.dk : (score < -7 ? grape.hi : score < -1 ? grape.lt : score < 5 ? grape.b : grape.md);
      s.px(i,j,col,3,organic);
    }
  }
  for (const [x,y,r] of [[10,10,2.7],[18,7,2],[22,13,2],[15,13,1.3]]) {
    s.disc(x,y,r,r-0.3,indigo.md,4,MAT.CRYSTAL);
    s.disc(x-0.5,y-0.5,r-0.5,r-0.9,frost.lt,4,MAT.CRYSTAL);
    s.px(x-1,y-1,'#ffffff',4,shine);
  }
};

painters.turnip_jade = s => {
  for (const [x,y,n] of [[6,5,1],[16,3,2],[26,6,3]]) {
    leaf(s,16,14,x,y,3.0,n===2?spring:leafGreen,n,0.7);
  }
  stroke(s,[17,24, 17,27, 13,29],cream.md,1,4,organic);
  bulb(s,16,18,8.8,8.9,garlic,5,0.35,-0.4);
  face(s,[9,14, 11,11, 16,9, 22,11, 24,14, 20,13, 16,14, 12,13],spring.lt,6,organic);
  s.rect(11,18,4,1,cream.md,5,organic);
  s.rect(18,22,3,1,cream.md,5,organic);
  spot(s,11,15);
};

painters.green_bean = s => {
  for (const [x,y,n] of [[8,5,1],[13,12,5]]) {
    const p = n===1 ? spring : mint;
    stroke(s, [x-2,y-2,x+1,y+2,x,y+6,x+1,y+10,x+5,y+14,x+8,y+15],p.dk,3,n,organic);
    const pts = [[x+1,y+2],[x,y+6],[x+1,y+10],[x+4,y+13],[x+8,y+15]];
    for (let j=0; j<pts.length; j++) {
      const [u,v]=pts[j];
      bulb(s,u,v,3.45-j*0.16,3.6-j*0.18,p,n+j);
      s.rect(u-1,v-1,2,2,p.hi,n+j,organic);
    }
    stroke(s,[x+8,y+15,x+13,y+15],p.md,2,n+6,organic);
    stroke(s,[x+1,y, x-2,y-2, x-4,y-1],leafGreen.md,2,n+7,organic);
  }
  leaf(s,12,9,24,4,3.2,leafGreen,14,0.5);
  leaf(s,15,10,28,14,2.9,spring,15,-1);
};

painters.cauliflower_jade = s => {
  leaf(s,15,26,4,13,4.5,leafGreen,1,-1);
  leaf(s,16,27,27,10,4.3,mint,2,0.3);
  for (const [n,[x,y,r]] of [[17,9,6.1],[10,14,5.4],[22,14,5.4],[15,17,6.8]].entries()) {
    bulb(s,x,y,r,r*0.91,cream,3+n);
    for (const [dx,dy] of [[-3,-1],[-1,-3],[2,-2]]) bulb(s,x+dx,y+dy,2.6,2.3,cream,3+n);
  }
  leaf(s,16,27,3,17,4.0,spring,8,-1.8);
  leaf(s,16,27,27,15,4.4,leafGreen,9,0.1);
  leaf(s,16,28,13,19,3.0,mint,10);
};

painters.spring_berry = s => {
  bulb(s,15.7,17,10.6,11.6,red,1,0.32,0.5);
  for (const [x,y] of [[8,14],[13,13],[18,14],[23,14],[11,18],[16,17],[21,18],[14,21],[19,22],[16,25]]) {
    s.rect(x,y,2,2,berry.md,2,organic);
    s.rect(x,y-1,1,2,maize.hi,2,shine);
  }
  calyx(s,16,7,spring);
  spot(s,8,11);
};

painters.spring_potato = s => {
  bulb(s,20,13,8.3,8.7,earth,1,-0.15,-1.3);
  bulb(s,13,20,9.9,7.6,earth,2,-0.09,-1.9);
  for (const [x,y] of [[19,8],[24,12],[6,19],[12,16],[17,21],[10,23]]) {
    s.rect(x,y,2,2,timber.md,3,organic);
    s.rect(x,y+2,2,1,earth.hi,3,organic);
  }
  leaf(s,14,9,7,4,2.6,spring,4);
  leaf(s,15,9,16,3,2.0,leafGreen,5);
};

painters.jade_garlic = s => {
  stroke(s,[15,17,15,8,19,4],cream.md,5,1,organic);
  stroke(s,[14,15,14,8,18,4],cream.lt,2,1,organic);
  for (const [n,[x,y,w,h,tilt]] of [[10,18,6.7,7.9,-1.8],[22,18,6.6,8.1,1.7],[16,19,6.5,9.2,0.7]].entries()) {
    bulb(s,x,y,w,h,garlic,2+n,-0.18,tilt);
    stroke(s,[x-2,y-4, x-3,y, x-3,y+3],'#fffde9',1,2+n,shine);
  }
  for (let x=11;x<22;x+=2) s.line(x,26,x-1,28,cream.md,6,organic);
};

painters.sun_melon = s => {
  sprig(s,15,11);
  bulb(s,15.5,17,11.9,11.9,leafGreen,3,0.0,0,14);
  for (const q of [-1,0,1]) {
    s.curve(15+q*4,7,10+q*11,15,15+q*4,26,spring.hi, { part: 3, mat: organic, r: 0.65 });
  }
  spot(s,10,11);
  // 切开的橙肉瓜瓣保留一道白瓤。
  face(s,[10,16, 29,18, 28,24, 25,28, 17,29, 13,25],mint.dk,5,organic);
  face(s,[10,16, 29,18, 26,24, 22,27, 17,26, 13,23],cream.hi,6,organic);
  face(s,[11,16, 28,18, 25,23, 21,25, 16,24, 13,21],orange.lt,7,organic);
  s.rect(17,18,6,2,earth.md,7,organic);
  s.rect(18,18,3,1,maize.hi,7,shine);
};

painters.flame_pepper = s => {
  stroke(s,[21,11,24,7,22,4,18,4],leafGreen.dk,4,1,organic);
  stroke(s,[20,11,23,7,21,4,18,4],spring.lt,2,1,organic);
  face(s,[3,27, 9,23, 12,19, 14,13, 18,9, 23,8, 28,12, 27,17, 23,22, 15,26, 8,28],berry.dk,2,organic);
  face(s,[3,27, 8,23, 11,19, 13,12, 18,8, 24,9, 27,12, 25,17, 20,22, 12,26],red.b,2,organic);
  face(s,[8,23, 13,13, 18,9, 23,9, 18,12, 14,20],red.lt,2,organic);
  stroke(s,[17,12,14,16,13,19],peach.hi,2,2,shine);
  face(s,[14,10, 17,7, 23,7, 27,10, 27,14, 23,11, 21,13, 19,10],leafGreen.md,3,organic);
  s.rect(17,8,5,2,spring.lt,3,organic);
};

function berries(s, fruits, p, star = false) {
  for (const [n, [x,y,r]] of fruits.entries()) {
    bulb(s,x,y,r,r,p,n+3);
    spot(s,x-Math.floor(r/2),y-Math.floor(r/2),p.hi,2);
    if (star) {
      const cx=x+(n===0?3:n===1?-2:1), cy=y+(n===0?-2:2);
      s.rect(cx-1,cy-1,3,2,p.md,3+n,organic);
      s.rect(cx,cy-2,1,4,p.dk,3+n,organic);
      s.line(cx-1,cy,cx+1,cy,p.dk,3+n,organic);
    }
  }
}

painters.star_blueberry = s => {
  leaf(s,15,11,5,5,3.8,mint,1,0.55);
  leaf(s,15,12,21,3,3.2,leafGreen,2,1);
  berries(s,[[21,14,7.3],[10,16,7],[17,22,7.2]],indigo,true);
};

painters.golden_corn = s => {
  // 斜穗逐粒排列，内侧这片叶包在玉米粒表面。
  leaf(s,8,27,7,12,3.1,leafGreen,1,1.6);
  face(s,[5,22, 9,13, 18,4, 24,3, 28,8, 26,16, 14,26, 8,26],orange.md,2,organic);
  for (let row=0; row<6; row++) {
    for (let col=0; col<4; col++) {
      if (row===0 && (col===0 || col===3)) continue;
      const u = 19 - row*2.3 + col*2.3;
      const v = 3.8 + row*2.4 + col*2.4;
      const p = col<3?maize:orange;
      bulb(s,u,v,1.85,1.85,p,3+row);
      s.px(u-0.5,v-0.5,p.hi,3+row,shine);
    }
  }
  leaf(s,7,26,13,9,3.1,spring,10,-1.4);
  leaf(s,6,27,26,17,3.7,leafGreen,11,2.0);
  stroke(s,[5,28, 7,25, 10,24],mint.md,3,12,organic);
  s.rect(5,25,3,2,spring.lt,12,organic);
};

painters.crimson_tomato = s => {
  bulb(s,16,18,12.9,10.4,red,1,0.04,0,12);
  bulb(s,14,18,6.8,10.1,red,2,0.10,0.8);
  calyx(s,16,9,leafGreen);
  stroke(s,[16,8, 18,4, 22,4],leafGreen.md,3,9,organic);
  s.rect(18,3,3,1,spring.hi,9,organic);
  spot(s,8,14,'#fff2c4',4);
  s.rect(5,16,2,2,peach.hi,9,shine);
};

painters.sun_flower = s => {
  leaf(s,16,25,5,28,3.0,leafGreen,1,0.8);
  leaf(s,15,26,26,24,2.8,spring,2,0.8);
  stroke(s,[15,28, 17,21],mint.md,3,3,organic);
  blossom(s,16,15,12.7,14,maize,earth,3);
  bulb(s,16,15,6.35,6.35,timber,20);
  for (let y=-4; y<=4; y+=2) for (let x=-4; x<=4; x+=3) {
    if (x*x+y*y>20) continue;
    s.rect(x+16+((y>>1)&1),15+y,1,2,x+y<-2?earth.lt:timber.dk,20,organic);
  }
};

// 弧形瓜棱由五个葫芦瓣叠成，深色瓣根保留体积。
painters.jade_pumpkin = s => {
  stroke(s,[15,13, 15,7, 20,4],leafGreen.dk,5,1,organic);
  stroke(s,[14,12, 14,7, 19,4],spring.lt,2,1,organic);
  leaf(s,16,8,6,4,2.9,leafGreen,2);
  for (const [n,dx] of [-8,8,-4,4,0].entries()) {
    const height = 10.5 - Math.abs(dx)*0.30;
    const x = 16+dx;
    bulb(s,x,18,5.25,height,orange,3+n,-0.03,0.1);
    if (n>=2) stroke(s,[x-3,12, x-5,16, x-4,21, x-3,23],orange.md,1,3+n,organic);
    stroke(s,[x-1,12, x-2,14, x-2,18],dx>0?orange.lt:maize.hi,1,3+n,organic);
  }
  s.rect(12,8,7,2,leafGreen.md,8,organic);
  s.rect(12,8,4,1,spring.hi,8,organic);
};

painters.purple_eggplant = s => {
  stroke(s,[21,10, 22,5, 19,4],leafGreen.md,4,1,organic);
  stroke(s,[21,9, 21,5, 18,4],spring.lt,1,1,organic);
  bulb(s,15,18,8.4,11.0,grape,2,-0.26,-5.9);
  stroke(s,[6,21, 8,18, 12,15, 15,11],grape.hi,2,3,organic);
  spot(s,9,17,'#fce0ff',3);
  leaf(s,21,8,13,12,2.1,spring,4);
  leaf(s,20,8,24,15,2.0,leafGreen,5);
  leaf(s,20,8,18,13,1.8,leafGreen,6);
};

painters.frost_cranberry = s => {
  stroke(s,[8,19, 13,10, 25,5],timber.b,3,1,organic);
  leaf(s,16,10,6,5,3.1,mint,1,-0.5);
  leaf(s,18,9,27,12,2.4,leafGreen,2,0.4);
  berries(s,[[10,16,5.3],[19,15,4.7],[23,22,5],[13,23,5.8]],berry);
  for (const [x,y] of [[8,12],[18,11],[11,19],[21,18]]) {
    s.rect(x,y,4,2,ice.hi,8,shine);
    s.px(x-1,y+2,ice.b,8,shine);
  }
};

painters.violet_grape = s => {
  stroke(s,[14,11, 16,6, 22,4],timber.md,3,1,organic);
  leaf(s,15,9,4,4,4.2,leafGreen,1);
  leaf(s,16,8,26,6,2.6,spring,2);
  berries(s,[[15,25,4.2],[10,19,5],[21,18,5],[8,12,4.8],[23,12,4.8],[15,10,5],[16,17,5.4]],grape);
  stroke(s,[10,6, 13,6, 15,8],leafGreen.md,2,11,organic);
};

painters.honey_yam = s => {
  face(s,[3,23, 9,16, 10,12, 17,7, 27,5, 25,12, 26,17, 18,24, 8,27, 4,27],plum.md,1,organic);
  bulb(s,15,16,8.0,11.6,plum,2,-0.08,-7);
  stroke(s,[9,18, 10,14, 15,10, 18,9],peach.lt,2,3,organic);
  s.line(14,11,17,13,berry.md,3,organic);
  s.line(10,19,13,20,berry.md,3,organic);
  bulb(s,21,21,7.1,7.1,plum,4);
  bulb(s,21,20,6.4,5.5,maize,5);
  bulb(s,21,20,4.4,3.6,orange,6);
  spot(s,18,17,cream.hi);
};

painters.autumn_bokchoy = s => {
  for (const [n,[x,y]] of [[5,10],[12,6],[20,8],[25,12]].entries()) {
    const p = [leafGreen,mint,spring,leafGreen][n];
    bulb(s,x+(n===0?2:0),y+1,4.3,4.9,p,n+1,0.03,x<16?1.2:-1.0);
    leaf(s,17,27,x,y+1,3,p,5+n);
  }
  bulb(s,15.5,23,6.3,5.6,cream,10,-0.1);
  for (const [n,[x,y]] of [[6,15],[25,15],[15,12]].entries()) {
    stroke(s,[15,26, x,y],n===2?cream.hi:cream.lt,4,11+n,organic);
    stroke(s,[17,23, x+1,y],spring.b,1,11+n,organic);
  }
  leaf(s,16,19,8,9,3,spring,14);
  leaf(s,16,20,21,7,3,leafGreen,15);
};

painters.winter_root = s => {
  stroke(s,[12,10, 9,6, 5,6],jade.dk,3,1,organic);
  stroke(s,[15,11, 19,6, 21,3],ice.md,3,1,organic);
  leaf(s,12,11,12,3,2.2,frost,2);
  stroke(s,[10,16, 6,21, 6,26],cream.md,3,3,organic);
  stroke(s,[19,18, 23,23, 27,23],earth.lt,3,4,organic);
  bulb(s,15,17,6.8,10.9,cream,5,0.32,3.4);
  for (let y=13; y<24; y+=4) {
    const x=11+Math.round((y-13)*0.6);
    s.line(x,y,x+5,y-2,earth.md,5,organic);
  }
  s.rect(8,9,10,2,ice.hi,6,MAT.CRYSTAL);
  s.rect(8,11,5,2,ice.b,6,MAT.CRYSTAL);
  s.line(18,26,23,28,earth.b,6,organic,2);
};

painters.frost_plum = s => {
  stroke(s,[7,16, 14,9, 20,8, 26,5],timber.dk,3,1,organic);
  leaf(s,17,10,7,4,2.9,mint,2,-0.5);
  bulb(s,13,18,10.1,10.2,berry,3,0.08,-0.6);
  s.curve(11,10,17,17,11,25,berry.md,{part:3,mat:organic,r:0.7});
  spot(s,7,14,petal.hi);
  blossom(s,23,11,6,5,petal,maize,4);
  s.rect(5,11,5,2,ice.hi,9,shine);
  s.rect(9,10,4,2,ice.lt,9,shine);
  s.rect(18,5,4,2,ice.hi,9,shine);
};

painters.ancient_immortal_fruit = s => {
  sprig(s,14,10,mint);
  leaf(s,12,11,5,4,2.6,indigo,2);
  bulb(s,15.5,17.6,10.6,10.8,crystal,3,-0.14);
  // 三重金线围着青蓝色的果芯，呼应连续三个生长季。
  for (const [n,[x,y]] of [[8,11],[21,12],[15,23]].entries()) {
    stroke(s,[x-1,y, x,y-1, x+2,y, x+1,y+2, x-2,y+2], n===0 ? gold.hi : maize.lt,1,5+n,metal);
  }
  face(s,[11,16,16,12,20,16,16,21],jade.dk,8,MAT.CRYSTAL);
  face(s,[12,16,16,13,18,16,16,20],gold.lt,8,metal);
  spot(s,10,9);
  s.rect(14,15,3,2,ice.hi,8,shine);
};

painters.void_starfruit = s => {
  const pts = [[16,3],[20,11],[29,12],[22,18],[24,28],[16,23],[7,28],[9,18],[3,12],[12,11]];
  face(s, pts.flat(), orange.md,1,organic);
  for (let n = 0; n < pts.length; n++) {
    const top = pts[n][1] < 17;
    const c = n%2 ? (top ? maize.hi : maize.b) : (top ? gold.b : orange.b);
    face(s,[...pts[n],...pts[(n+1)%10],16,16],c,n+2,MAT.CRYSTAL);
  }
  bulb(s,16,16,4,4,orange,13);
  s.rect(15,13,2,6,'#fffbd4',14,shine);
  s.rect(13,15,6,2,'#fffbd4',14,shine);
  s.rect(9,13,2,2,cream.hi,14,shine);
};

painters.spirit_tea_leaf = s => {
  stroke(s,[7,27, 15,18, 21,7],jade.dk,3,1,organic);
  stroke(s,[6,27, 14,17],spring.hi,1,1,organic);
  leaf(s,13,20,5,6,4.5,leafGreen,2,-0.5);
  leaf(s,15,17,22,3,4.4,spring,3,-1.8);
  leaf(s,12,21,28,13,4.9,mint,4,0.8);
  stroke(s,[13,21,19,18,25,16],spring.hi,1,5,organic);
  s.line(11,15,7,10,leafGreen.hi,2,organic);
  s.rect(20,15,2,2,ice.hi,5,shine);
  s.rect(19,17,3,1,ice.b,5,MAT.CRYSTAL);
};

painters.sweet_gem_berry = s => {
  leaf(s,15,10,8,4,2.7,mint,1);
  leaf(s,15,10,24,4,2.7,spring,2);
  face(s,[5,13, 12,8, 22,8, 28,16, 23,24, 16,29, 8,24],plum.dk,3,MAT.CRYSTAL);
  const facets = [
    [petal.hi,5,13,12,8,16,9,13,16], [peach.lt,16,9,22,8,24,13,13,16],
    [orange.b,22,8,28,16,24,20,23,12], [berry.lt,5,13,13,16,14,23,8,24],
    [grape.b,8,24,14,22,16,28], [indigo.b,14,22,22,24,16,28],
    [jade.b,23,13,28,16,22,24,20,20], [petal.lt,13,16,23,12,20,20,14,22],
    [frost.lt,14,22,20,20,22,24],
  ];
  for (const [color,...points] of facets) face(s,points,color,3,MAT.CRYSTAL);
  s.rect(9,11,2,7,ice.hi,4,shine);
  s.rect(7,13,6,2,ice.hi,4,shine);
  s.rect(19,11,3,1,cream.hi,4,shine);
};

// 灵木以斜切年轮和青皮辨认，青石、原矿按断面大小留出原石与矿脉两层。
function log(s, x, y, p, ring, part) {
  const axis = [x+12,y-8];
  s.disc(...axis,5.3,4.4,p.dk,part,organic);
  face(s,[x-3,y-4, x+10,y-12, x+16,y-8, x+15,y-4, x+2,y+5, x-4,y+3],p.md,part,organic);
  face(s,[x-4,y-3, x+10,y-12, x+14,y-11, x+15,y-8, x+2,y+2],p.b,part,organic);
  stroke(s,[x,y-3, x+8,y-9, x+12,y-10],p.lt,2,part,organic);
  stroke(s,[x+5,y, x+9,y-4, x+13,y-6],p.dk,1,part,organic);
  s.disc(x,y,5.1,4.9,p.dk,part,organic);
  s.disc(x,y-0.5,4.3,4.1,ring.lt,part+1,organic);
  s.disc(x,y,3.0,2.7,ring.md,part+1,organic);
  s.disc(x-0.5,y,2.3,1.6,ring.b,part+1,organic);
  s.rect(x,y-1,1,2,ring.dk,part+1,organic);
  s.line(x+2,y+2,x+3,y+1,ring.md,part+1,organic);
  s.rect(x-3,y-3,3,1,ring.hi,part+1,organic);
}

painters.wood = s => {
  log(s,8,20,timber,earth,1);
  log(s,12,24,timber,earth,3);
  log(s,9,15,timber,earth,5);
  leaf(s,18,12,24,6,2.1,leafGreen,7,-0.3);
};

painters.cavern_fungus_wood = s => {
  log(s,12,23,grape,garlic,1);
  log(s,9,16,indigo,garlic,3);
  bulb(s,21,10,5.5,5.6,grape,5);
  bulb(s,17,9,4,3,frost,6);
  s.rect(19,8,2,2,ice.hi,6,shine);
};

function crag(s, x, y, r, p, part, mat = 0) {
  function plane(color, pts) {
    const coords = pts.map((n,i) => Math.round((i%2 ? y : x) + n*r/10));
    face(s,coords,color,part,mat);
  }
  plane(p.dk, [-10,1,-7,-6,0,-9,7,-7,10,1,8,6,2,9,-7,7]);
  plane(p.md, [-4,1,4,-3,8,-4,10,1,6,6,-1,7]);
  plane(p.b, [-10,1,-7,-6,1,-5,4,0,-3,6,-8,5]);
  plane(p.lt, [-7,-6,0,-9,7,-7,4,-2,-4,0,-10,1]);
  plane(p.hi, [-7,-6,0,-9,4,-8,-4,-5,-9,-1]);
}

painters.stone = s => {
  crag(s,13,14,10,stone,1);
  crag(s,21,21,8,stone,2);
  crag(s,8,24,5,stone,3);
  s.line(14,8,12,11,stone.md,1);
};

painters.coal = s => {
  const c = PALETTES.ink;
  crag(s,18,12,9,c,1);
  crag(s,9,19,7,c,2);
  crag(s,21,22,7,c,3);
  for (const [x,y] of [[14,8],[5,17],[18,19]]) s.line(x,y,x+3,y-1,stone.lt,4,shine);
};

function ore(s, p, rock) {
  crag(s,15,17,12,rock,1);
  face(s,[6,19,10,13,14,15,19,9,25,12,21,17,18,18,16,23,9,25],p.dk,2,metal);
  crag(s,21,11,6,p,3,metal);
  crag(s,13,16,5,p,4,metal);
  crag(s,22,22,6,rock,5);
  crag(s,9,23,5,p,6,metal);
  spot(s,19,8,p.hi);
  spot(s,10,14,p.hi);
}

const iron = ramp('#7897a8',{ warm:'#e8f8ff',cool:'#222136',contrast:1.52 });
const copper = ramp('#e17b43',{ warm:'#fff89d',cool:'#65263a',contrast:1.46 });
const cobalt = ramp('#3d8eb9',{ warm:'#e7ffff',cool:'#23204f',contrast:1.52 });
painters.iron_ore = s => ore(s,iron,PALETTES.ink);
painters.copper_ore = s => {
  crag(s,13,13,10,stone,1);
  crag(s,18,12,7,copper,2,metal);
  crag(s,21,20,8,stone,3);
  crag(s,9,20,6,copper,4,metal);
  crag(s,17,22,6,copper,5,metal);
  spot(s,16,8);
  spot(s,7,17);
};

painters.adamantine_ore = s => {
  crag(s,16,18,12,PALETTES.ink,1);
  shard(s,12,20,5,17,1,gold,2);
  shard(s,18,22,4,13,6,maize,3);
  crag(s,10,22,7,iron,4);
  crag(s,18,24,4,gold,5,metal);
};

function ingot(s, x, y, p, part) {
  face(s,[x,y, x+11,y-7, x+21,y-4, x+23,y+3, x+11,y+10, x-2,y+6],p.dk,part,metal);
  face(s,[x+1,y, x+11,y-7, x+21,y-4, x+11,y+3],p.lt,part,metal);
  face(s,[x+1,y, x+4,y-2, x+14,y+1, x+11,y+3],p.hi,part,metal);
  face(s,[x,y, x+11,y+3, x+11,y+9, x-2,y+6],p.b,part,metal);
  face(s,[x+11,y+3, x+21,y-4, x+22,y+1, x+11,y+8],p.md,part,metal);
  s.line(x,y,x+10,y+3,p.hi,part,shine);
}

painters.iron = s => {
  ingot(s,5,19,iron,1);
  ingot(s,5,12,iron,2);
  s.line(14,10,18,8,iron.md,2,metal);
  s.line(15,11,19,9,iron.b,2,metal);
};
painters.adamantine_bar = s => {
  ingot(s,5,19,bronze,1);
  ingot(s,5,12,gold,2);
  s.rect(14,6,2,6,'#fffde7',3,shine);
  s.rect(12,8,6,2,'#fffde7',3,shine);
};

painters.copper = s => {
  // 赤铜线绕在双边木线轴上，短引线落在右侧。
  s.disc(14,23,10.2,4.5,timber.dk,1,organic);
  s.disc(14,21,10.2,4.5,timber.b,1,organic);
  s.rect(6,8,17,15,copper.dk,2,metal);
  for (let j=21;j>=9;j-=3) {
    s.disc(14,j,8.6,3.7,copper.md,2,metal);
    s.disc(14,j-1,8.6,3.5,copper.b,2,metal);
    s.line(7,j,12,j+2,copper.hi,2,shine);
    s.rect(14,j+2,5,1,copper.lt,2,metal);
  }
  s.disc(14,8,10.5,4.7,timber.md,3,organic);
  s.disc(14,7,10.2,4.5,timber.lt,3,organic);
  s.disc(14,7,4.5,2.3,timber.dk,3,organic);
  stroke(s,[20,18,26,20,27,25,24,27],copper.b,3,4,metal);
  stroke(s,[20,17,26,19,27,23],copper.hi,1,4,shine);
};

function shard(s, x, y, r, h, lean, p, part) {
  const top = x + lean;
  face(s, [top,y-h, top+r,y-h+4, x+r,y-2, x,y, x-r,y-2, top-r,y-h+4], p.md, part, MAT.CRYSTAL);
  face(s, [top,y-h, top-r,y-h+4, x-r,y-2, x,y, top,y-h+6], p.lt, part, MAT.CRYSTAL);
  face(s, [top,y-h, top+r,y-h+4, top,y-h+6, top-r,y-h+4], p.hi, part, MAT.CRYSTAL);
  face(s, [top,y-h, top+r,y-h+4, top,y-h+6], p.b, part, MAT.CRYSTAL);
  s.line(top-r+1,y-h+4,x-r+1,y-4,p.hi,part,shine);
}

function geode(s, shell, x, radius) {
  crag(s,x,17,radius,shell,1);
  crag(s,20,20,8,shell,2);
  face(s,[7,15,13,11,21,12,25,17,23,24,14,26,9,23],PALETTES.ink.dk,3);
}

painters.geode_earth = s => {
  geode(s,earth,15,12);
  shard(s,18,24,3,14,4,maize,4);
  shard(s,14,24,3,16,-3,copper,5);
  shard(s,17,25,3,11,0,maize,6);
  s.rect(10,21,2,2,copper.hi,7,shine);
};

painters.geode_frozen = s => {
  geode(s,cobalt,15,11);
  shard(s,18,23,4,20,-2,ice,4);
  shard(s,12,22,3,11,-5,frost,5);
  shard(s,21,25,3,12,5,frost,6);
  shard(s,14,26,3,11,0,ice,7);
};

painters.geode_magma = s => {
  geode(s,PALETTES.ink,16,13);
  face(s,[7,15,14,12,17,16,23,12,25,19,21,24,15,25,9,23],red.md,4,MAT.CRYSTAL);
  for (const [i,[x,y]] of [[12,18],[21,16],[18,21]].entries()) {
    crag(s,x,y,4,PALETTES.ember,i+5,MAT.CRYSTAL);
  }
  stroke(s,[11,16,14,10,10,8,12,6],orange.b,2,8,MAT.CRYSTAL);
  stroke(s,[21,21,24,23,23,25],maize.b,2,9,MAT.CRYSTAL);
};

painters.geode_omni = s => {
  geode(s,grape,17,11);
  shard(s,14,24,4,17,-7,peach,4);
  shard(s,18,23,4,15,6,mint,5);
  shard(s,16,26,4,18,0,indigo,6);
  s.rect(13,15,6,2,cream.hi,7,shine);
  s.rect(15,13,2,6,cream.hi,7,shine);
};
painters.void_crystal = s => {
  shard(s,14,27,5,17,-6,indigo,1);
  shard(s,19,26,4,15,6,grape,2);
  shard(s,15,29,6,26,1,grape,3);
  face(s,[11,16,17,11,20,16,15,23],indigo.md,4,MAT.CRYSTAL);
  s.rect(14,13,2,7,ice.lt,5,shine);
  s.rect(12,15,6,2,ice.hi,5,shine);
};

painters.dragon_scale = s => {
  for (const [n,[x,y,p]] of [[10,14,crystal],[21,14,jade],[16,21,cobalt]].entries()) {
    const k = n + 1;
    face(s,[x-6,y-3,x-3,y-8,x+4,y-8,x+7,y-3,x+6,y+2,x,y+8,x-5,y+3],p.dk,k,metal);
    face(s,[x-6,y-3,x-3,y-8,x+4,y-8,x+5,y-2,x,y+6],p.b,k,metal);
    face(s,[x-6,y-3,x-3,y-8,x+1,y-8,x,y+4],p.lt,k,metal);
    stroke(s,[x-4,y-5, x-3,y-7, x,y-7],p.hi,1,k,shine);
    stroke(s,[x-4,y+1, x,y+5, x+4,y+1],gold.lt,1,k,metal);
  }
};

function wheel(s, x, y, r, p, part) {
  for (let j = -r; j <= r; j++) for (let i = -r; i <= r; i++) {
    const dist = Math.hypot(i, j);
    const tooth = Math.cos(Math.atan2(j,i)*10) >= -0.12;
    if (dist > r - (tooth ? 0 : 2.1)) continue;
    const light = (-0.62*i-0.71*j)/r;
    const c = dist < r*0.30 ? PALETTES.ink.dk : dist < r*0.45 ? (light>0 ? p.md : p.lt)
      : dist < r*0.65 ? (light>0 ? p.lt : p.b)
      : light > 0.45 ? p.hi : light > 0 ? p.b : light > -0.52 ? p.md : p.dk;
    s.px(x+i,y+j,c,part,metal);
  }
}

painters.mechanism_gear = s => {
  stroke(s,[9,22,22,9],iron.dk,7,1,metal);
  stroke(s,[9,21,21,9],iron.lt,4,1,metal);
  wheel(s,21,10,7,copper,2);
  wheel(s,12,19,9,gold,3);
};

painters.scrap = s => {
  face(s,[3,12,11,6,17,10,23,5,28,12,24,15,27,20,14,27,7,24],iron.md,1,metal);
  face(s,[3,12,11,6,17,10,13,18,6,20],iron.lt,1,metal);
  face(s,[17,10,23,5,26,11,24,15],copper.b,2,metal);
  stroke(s,[6,14, 12,10, 15,12, 17,20],copper.md,3,3,metal);
  stroke(s,[5,13, 12,9, 16,12],copper.lt,1,3,metal);
  wheel(s,21,20,7,stone,4);
  s.rect(9,20,4,3,bronze.hi,5,metal);
};

painters.chip = s => {
  for (let x=7; x<=24; x+=4) {
    s.rect(x,3,2,26,gold.b,1,metal);
    s.rect(3,x,26,2,gold.lt,1,metal);
  }
  s.rect(5,5,22,22,jade.dk,2,metal);
  s.rect(6,6,19,18,jade.md,2,metal);
  s.rect(6,6,18,2,jade.hi,2,metal);
  s.rect(6,8,2,15,jade.lt,2,metal);
  s.rect(9,9,14,14,PALETTES.ink.dk,3,metal);
  stroke(s,[12,12, 19,12, 19,15, 14,15, 14,19, 18,19],gold.lt,2,4,metal);
  s.rect(11,11,3,3,ice.hi,5,shine);
};

painters.battery = s => {
  s.rect(12,3,8,4,bronze.b,1,metal);
  s.rect(12,3,5,2,bronze.hi,1,metal);
  s.rect(7,8,18,17,iron.dk,2,metal);
  s.rect(8,8,14,17,iron.b,2,metal);
  s.rect(9,8,3,17,iron.hi,2,metal);
  for (const y of [6,23]) {
    s.rect(6,y,20,5,PALETTES.ink.md,3,metal);
    s.rect(6,y,18,2,bronze.lt,3,metal);
    s.rect(8,y,5,2,gold.hi,3,metal);
  }
  s.rect(12,11,10,12,jade.dk,4,metal);
  for (const y of [12,16,20]) {
    s.rect(13,y,8,2,mint.b,5,MAT.CRYSTAL);
    s.rect(13,y,5,1,jade.hi,5,shine);
  }
};

painters.alloy_plate = s => {
  for (let n=0; n<3; n++) {
    const y = 19 - n*4;
    face(s,[3,y,16,y-7,29,y-2,29,y+2,16,y+9,3,y+4],cobalt.dk,n+1,metal);
    face(s,[3,y,16,y-7,29,y-2,16,y+5],iron.lt,n+1,metal);
    face(s,[3,y,16,y+5,16,y+8,3,y+3],iron.md,n+1,metal);
    s.line(3,y,16,y-7,ice.hi,n+1,shine);
  }
  face(s,[8,10,17,6,24,9,15,13],cobalt.md,5,metal);
  stroke(s,[11,10,17,7,21,9],ice.hi,1,5,shine);
};

painters.mech_core = s => {
  wheel(s,16,16,13,bronze,1);
  s.disc(16,16,9,9,PALETTES.ink.dk,2,metal);
  s.disc(16,16,7.5,7.5,iron.b,2,metal);
  s.disc(16,16,6,6,crystal.md,3,MAT.CRYSTAL);
  s.disc(15,15,5,5,frost.b,3,MAT.CRYSTAL);
  spot(s,13,13);
  s.rect(15,14,2,5,ice.hi,4,shine);
  for (const [x,y] of [[8,9],[22,9],[8,22],[22,22]]) s.rect(x,y,2,2,gold.hi,5,metal);
};

painters.shield_core = s => {
  face(s,[5,7, 16,3, 27,7, 26,20, 16,29, 6,20],iron.dk,1,metal);
  face(s,[5,7, 16,3, 26,7, 24,19, 16,26, 7,19],ice.b,2,metal);
  face(s,[5,7, 16,3, 16,26, 7,19],iron.hi,2,metal);
  face(s,[8,9, 16,6, 23,9, 22,18, 16,24, 9,18],indigo.md,3,metal);
  shard(s,16,22,5,14,0,crystal,4);
};

painters.realm_core = s => {
  face(s,[16,3,29,15,16,29,3,15],grape.dk,1,metal);
  face(s,[16,3,29,15,16,25,3,15],grape.lt,1,metal);
  face(s,[16,6,26,15,16,24,6,15],indigo.dk,2,MAT.CRYSTAL);
  shard(s,16,24,5,16,0,grape,3);
  for (const [x,y] of [[8,7],[22,7],[7,21],[22,21]]) {
    s.disc(x,y,2.5,2.5,gold.md,4,metal);
    s.disc(x-0.5,y-0.5,1.8,1.8,maize.hi,4,metal);
  }
};

painters.resonance_core = s => {
  for (const [n,[x,y]] of [[7,11],[16,6],[25,11]].entries()) {
    s.rect(x-3,y,7,25-y,bronze.dk,1+n,metal);
    s.rect(x-3,y,4,22-y,bronze.b,1+n,metal);
    s.rect(x-3,y,2,21-y,bronze.hi,1+n,metal);
    s.disc(x,y,3.6,2.8,gold.lt,1+n,metal);
    s.disc(x,y,2,1.5,ice.hi,1+n,shine);
  }
  s.rect(4,22,24,5,iron.dk,5,metal);
  s.rect(4,22,21,2,iron.lt,5,metal);
  shard(s,16,28,5,14,0,crystal,6);
};

painters.guardian_essence = s => {
  face(s,[6,18,12,10,12,16,20,3,20,12,25,9,27,20,24,25,15,29,8,26],jade.md,1,MAT.CRYSTAL);
  face(s,[7,18,12,10,12,16,20,3,18,15,11,24,7,22],jade.lt,1,MAT.CRYSTAL);
  bulb(s,16,21,6.5,6.5,mint,2);
  leaf(s,16,25,15,13,3.2,spring,3,0.4);
  s.rect(12,16,3,3,cream.hi,4,shine);
  s.rect(5,8,2,3,frost.hi,5,shine);
};

painters.void_pearl = s => {
  bulb(s,16,15,10.5,10.5,indigo,1);
  s.disc(11,10,3.8,2.7,ice.hi,2,shine);
  s.disc(19,20,2.8,1.8,grape.lt,2,MAT.CRYSTAL);
  for (const d of [-1,1]) {
    const x = 16+d*12;
    face(s,[x,15,x-d*6,21,16,24,16,28,x-d*4,26],gold.md,3,metal);
    s.line(x,15,x-d*5,22,gold.lt,3,metal,2);
  }
  s.rect(11,26,10,3,bronze.md,4,metal);
  s.rect(11,26,8,1,gold.hi,4,shine);
};

painters.beast_leather = s => {
  face(s,[4,7,9,4,15,8,22,4,28,8,23,14,24,19,29,24,23,28,16,24,8,28,3,24,8,18,8,13],timber.dk,1,organic);
  face(s,[4,7,9,4,15,8,22,4,28,8,21,14,22,19,27,23,22,26,16,22,8,26,3,24,8,18,8,13],earth.lt,1,organic);
  face(s,[9,8,16,10,23,7,20,13,21,20,23,23,16,20,10,23,11,17],timber.b,2,organic);
  for (let x=11;x<=17;x+=3) stroke(s,[x,12,x+1,16,x+3,18],timber.md,1,2,organic);
};

painters.leather = s => {
  face(s,[4,12,19,4,27,8,28,17,23,23,11,29,4,25],timber.dk,1,organic);
  face(s,[5,12,20,4,27,8,28,15,23,19,10,26,4,23],earth.md,1,organic);
  stroke(s,[6,13,21,5,25,6],earth.hi,3,1,organic);
  stroke(s,[7,16,22,8,26,9],earth.b,4,1,organic);
  stroke(s,[14,8,18,10,21,16,20,22],berry.dk,5,2,organic);
  stroke(s,[13,7,17,9,20,15,19,21],red.b,3,2,organic);
  s.rect(16,10,4,3,maize.hi,3,metal);
  bulb(s,9,19,6.6,7.5,earth,4);
  s.disc(9,19,5.1,5.6,timber.dk,4,organic);
  stroke(s,[5,16,8,15,11,17,12,20,10,22,8,22,7,19],earth.lt,2,4,organic);
};

painters.cicada_shell = s => {
  for (const d of [-1,1]) {
    stroke(s,[16+d*5,11,16+d*11,8,16+d*9,4],earth.md,2,1,organic);
    stroke(s,[16+d*4,14,16+d*11,16,16+d*13,21],earth.b,2,1,organic);
    stroke(s,[16+d*4,17,16+d*9,22,16+d*10,27],earth.md,2,1,organic);
  }
  bulb(s,16,18,6,10,earth,2,0.3);
  for (let y=17;y<26;y+=3) {
    const r = 5 - (y-17)/3;
    stroke(s,[16-r,y,16,y+2,16+r,y],timber.dk,1,2,organic);
  }
  bulb(s,16,10,8,5.5,earth,3);
  for(const d of [-1,1]) {
    bulb(s,16+d*6,8,2.6,3,maize,4);
    leaf(s,16+d*3,11,16+d*6,22,2.2,earth,5,-0.7*d);
  }
  stroke(s,[15,6,17,10,15,13,16,16],timber.dk,2,6,organic);
};

painters.tree_sap = s => {
  bulb(s,15,19,9.8,10,maize,1,-0.35,-1);
  face(s,[7,15,18,2,20,10,23,14,15,18],maize.b,1,organic);
  face(s,[7,15,18,2,14,13,9,18],maize.hi,1,organic);
  s.disc(11,16,2.2,3.8,cream.hi,2,shine);
  s.disc(18,23,3,1.8,maize.lt,2,shine);
  bulb(s,25,7,2.6,4,maize,3,-0.35,-1);
};

painters.oak_resin = s => {
  leaf(s,12,22,4,6,5,leafGreen,1,-1);
  leaf(s,14,24,28,11,5,mint,2,1);
  bulb(s,16,16,8.6,9,orange,3,-0.2,1);
  bulb(s,9,21,6,5,maize,4);
  bulb(s,20,22,6,5,orange,5);
  for (const [x,y] of [[12,10],[6,19],[18,20]]) spot(s,x,y);
  stroke(s,[5,25,11,28,21,27,27,23],earth.dk,3,6,organic);
  stroke(s,[5,24,11,27,21,26,27,22],earth.lt,1,6,organic);
};

painters.maple_syrup = s => {
  // 左侧小壶耳，熬浓糖浆沿瓶肩下沉。枫叶蜡印与同色蜂蜜、橡脂区分。
  stroke(s,[11,10,7,9,4,11,4,14,8,17],cobalt.dk,5,1,organic);
  stroke(s,[11,10,7,9,4,11,4,14,8,17],ice.lt,2,1,organic);
  s.line(6,8,9,8,cream.hi,1,shine);
  glaze(s,17,5,[5,5,5,4,4,5,7,9,10,11,11,11,11,11,11,11,11,11,11,11,11,10,9,8,6],frost,2);
  glaze(s,17,13,[8,9,10,10,10,10,10,10,10,10,10,10,9,9,8,7],orange,3);
  s.disc(17,14,9,2,maize.b,3,organic);
  s.rect(12,2,11,5,timber.dk,4);
  s.rect(13,2,6,5,earth.b,4);
  s.disc(17,3,5,1,earth.lt,4);
  s.disc(17,7,6,2,red.dk,5);
  s.disc(17,6,6,2,red.b,5);
  s.line(13,5,16,5,peach.hi,5,shine);
  s.line(14,9,14,11,cream.hi,6,shine);
  s.line(8,17,8,23,ice.hi,6,shine);
  spot(s,10,14);
  s.disc(18,21,7,6,cream.b,6);
  face(s,[18,15,20,19,23,17,22,21,25,21,20,24,17,24,11,21,14,21,13,17,16,19],red.b,7,organic);
  stroke(s,[19,17,18,23,18,26],red.md,1,7,organic);
};
painters.pine_tar = s => {
  for (let i=0;i<6;i++) leaf(s,12,15,3+i*3,i%2?3:6,1.8,i%2?mint:leafGreen,1);
  bulb(s,17,19,10,9.8,cobalt,2);
  s.rect(9,12,17,5,timber.dk,3,organic);
  s.rect(9,12,12,3,earth.lt,3,organic);
  s.disc(17,11,9,4,earth.b,3,organic);
  s.disc(17,11,7.7,3,leafGreen.dk,4,organic);
  s.disc(15,10,4,1.5,mint.b,4,organic);
  stroke(s,[18,11,20,14,21,19],mint.dk,4,4,organic);
  stroke(s,[17,11,19,14,20,17],mint.b,2,4,organic);
  spot(s,10,18);
};

painters.duck_feather = s => {
  leaf(s,7,24,28,3,7,mint,1,-2);
  leaf(s,6,25,16,15,4,cream,2,-0.7);
  for (let i=0;i<3;i++) {
    stroke(s,[10+i*3,11-i*3,11+i*3,15-i*3],mint.md,1,1,organic);
    stroke(s,[17+i*3,21-i*3,20+i*3,22-i*3],mint.dk,1,1,organic);
  }
  stroke(s,[4,28,14,16,25,6],cream.b,2,3,organic);
  stroke(s,[3,27,13,15,24,6],cream.hi,1,3,organic);
};

painters.spirit_wool = s => {
  for (const [i,[x,y,r]] of [[11,18,8],[20,18,8],[10,12,6],[17,10,7],[23,14,6],[16,19,8],[8,18,5],[22,20,5]].entries()) {
    bulb(s,x,y,r,r,i%3===0?garlic:cream,i+1);
  }
  stroke(s,[12,17,14,15,18,15,20,18,18,21,15,21,14,19],cream.md,2,9,organic);
  stroke(s,[12,16,14,14,18,14],cream.hi,2,9,organic);
};

painters.artisan_cloth = s => {
  for (let j=0;j<2;j++) {
    const y=14-j*7,p=j?indigo:cobalt;
    face(s,[3,y+6,18,y-3,29,y+3,29,y+9,16,y+15,3,y+10],p.dk,j+1,organic);
    face(s,[3,y+5,18,y-3,29,y+3,16,y+10],p.b,j+1,organic);
    stroke(s,[4,y+6,16,y+10,28,y+4],p.lt,2,j+1,organic);
    stroke(s,[16,y+12,26,y+7,28,y+8],p.md,2,j+1,organic);
  }
  stroke(s,[9,9,22,15,22,25],gold.md,4,3,organic);
  stroke(s,[8,8,21,14,21,24],gold.lt,2,3,organic);
  stroke(s,[14,7,17,5,21,8,18,10,14,7],ice.hi,1,4,organic);
};

painters.beast_bone = s => {
  for(const [x,y] of [[18,8],[24,14],[8,18],[14,24]]) bulb(s,x,y,5,5,cream,1);
  s.line(10,22,22,10,cream.md,9,2,organic);
  s.line(9,21,21,9,cream.b,7,2,organic);
  s.line(8,20,20,8,cream.lt,4,2,organic);
  s.line(7,19,19,7,cream.hi,2,2,organic);
  spot(s,6,16);
  spot(s,16,6);
};

// 蛋壳的雀斑、芦叶和金色裂纹，单看轮廓也能区分三类蛋。
function hatchEgg(s, shell, kind) {
  const duck=kind==='duck', rare=kind==='gold';
  if (duck) {
    leaf(s,18,26,5,11,3.6,mint,1,-2);
    leaf(s,22,25,4,19,3.3,spring,1,-1);
  } else {
    stroke(s,[4,20,11,26,20,27,28,21],earth.md,3,1,organic);
    stroke(s,[4,19,10,23,19,25,27,20],maize.lt,1,1,organic);
  }
  const x=duck ? 18 : 16;
  bulb(s,x,15,duck?9:8.7,11.7,shell,2,-.24,duck?-1:1);
  for(const [i,j] of [[-5,5],[1,-5],[4,-3],[-3,8],[5,3],[3,6]]) {
    s.rect(x+i,15+j,j===6?2:1,1,duck?mint.md:rare?maize.md:earth.b,2,organic);
  }
  if (rare) {
    stroke(s,[11,13,14,16,17,12,21,16,24,12],maize.hi,2,2,organic);
    s.rect(25,4,1,6,cream.hi,3,shine);
    s.rect(23,6,5,2,maize.hi,3,shine);
  }
  spot(s,x-4,9);
  stroke(s,[5,23,10,26,20,28,27,24],duck?mint.b:earth.b,2,3,organic);
  stroke(s,[6,23,10,25,17,26],duck?spring.lt:cream.lt,1,3,organic);
}
painters.spirit_egg=s=>hatchEgg(s,cream,'hen');
painters.gold_spirit_egg=s=>hatchEgg(s,maize,'gold');
painters.duck_egg=s=>hatchEgg(s,ramp('#88cfba'),'duck');

// 鲜奶装瓷壶，羊奶扎草绳，大罐另加铜箍与提耳。
function milkFlask(s,p,band,large=false,goat=false) {
  const w=large?11:8, x=15;
  if(!large) {
    stroke(s,[20,11,25,10,27,14,25,20,20,22],p.md,4,1,metal);
    stroke(s,[20,10,25,10,26,14,24,19,21,21],p.lt,2,1,metal);
  }
  s.rect(10,5,11,10,p.md,2,organic);
  s.rect(11,5,7,10,p.lt,2,organic);
  bulb(s,x,19,w,9.8,p,2,-.12);
  s.disc(x,25,w-2,3,p.md,2,organic);
  s.disc(x,23,w-1,4,p.b,2,organic);
  s.rect(x-w+2,15,3,8,p.lt,2,organic);
  s.disc(x,7,7,3,band.md,3,organic);
  s.disc(x,6,7,3,band.b,3,organic);
  s.disc(x,5,5,2,cream.hi,3,organic);
  s.line(10,6,13,6,band.lt,3,organic);
  stroke(s,[x-w+1,17,12,19,20,19,x+w-1,17],band.b,4,4,organic);
  stroke(s,[x-w+1,16,12,18,20,18,x+w-1,16],band.lt,1,4,organic);
  if (large) {
    stroke(s,[4,17,4,10,8,6],bronze.md,3,5,metal);
    stroke(s,[26,17,26,10,22,6],bronze.md,3,5,metal);
    stroke(s,[5,24,10,26,21,26,25,24],bronze.b,2,5,metal);
  }
  if(goat) {
    leaf(s,18,10,27,5,2.5,spring,6,-1);
    stroke(s,[20,9,22,16,20,18],earth.b,2,6,organic);
  }
  bulb(s,15,19,2.4,3.2,cream,7,-.4,0);
  spot(s,x-w+4,13);
}
painters.spirit_milk=s=>milkFlask(s,garlic,indigo);
painters.goat_milk=s=>milkFlask(s,cream,mint,false,true);
painters.large_spirit_milk=s=>milkFlask(s,garlic,red,true);
painters.wild_truffle=s=>{
  const brown=ramp('#77505a',{cool:'#221931',warm:'#eccb96',contrast:1.42});
  leaf(s,13,19,6,4,3.6,spring,1,-1);
  leaf(s,13,19,23,5,4,leafGreen,1,-2);
  bulb(s,12,16,9,8,brown,2,.16,-1,8);
  for (const [x,y,r] of [[7,12,3],[11,10,3],[16,11,3],[6,17,3],[10,15,2],[14,17,3],[10,21,4],[6,21,2],[15,21,2]]) {
    bulb(s,x,y,r,r-.15,brown,3,0,0,4);
  }
  bulb(s,20,21,8.5,7,brown,4,.1);
  bulb(s,20,20,7,5.5,earth,5);
  s.disc(20,20,6.5,5,brown.b,6,organic);
  stroke(s,[14,19,18,17,20,20,24,19,25,21],cream.b,1,6,organic);
  stroke(s,[19,24,17,21,20,20,22,16],earth.lt,1,6,organic);
  stroke(s,[22,24,21,22,24,21],cream.b,1,6,organic);
};
painters.meat=s=>{
  const steak=[4,15,8,10,14,9,18,7,24,8,28,13,28,18,24,22,17,22,12,25,7,24,3,20];
  const drop=d=>steak.map((n,i)=>n+(i%2?d:0));
  face(s,drop(3),plum.dk,1,organic);
  face(s,drop(2),berry.md,1,organic);
  face(s,drop(1),peach.md,1,organic);
  face(s,steak,cream.b,2,organic);
  face(s,[5,16,9,11,14,11,17,13,15,18,12,22,7,22,5,20],red.b,3,organic);
  face(s,[16,11,20,8,24,10,27,14,25,19,18,20,16,18,19,13],berry.b,3,organic);
  stroke(s,[6,17,9,13,13,12],peach.lt,2,3,organic);
  stroke(s,[18,11,22,10,25,13],peach.b,1,3,organic);
  stroke(s,[9,21,12,16,16,14],peach.hi,1,3,organic);
  bulb(s,22,15,3.5,3,cream,4);
  s.disc(22,15,1.5,1.5,red.md,5,organic);
  leaf(s,5,13,15,4,2.3,spring,6,1);
  leaf(s,5,13,4,6,1.5,leafGreen,6);
};
function curedCheese(s,p,wax,goat) {
  face(s,[4,14,18,7,27,11,27,22,19,26,4,22],wax.md,1,organic);
  face(s,[4,15,20,19,20,24,4,21],p.b,2,organic);
  face(s,[20,18,27,12,27,21,20,24],wax.b,2,organic);
  face(s,[3,13,17,6,23,7,28,11,20,19,4,15],p.lt,3,organic);
  stroke(s,[3,13,19,18,27,11],p.hi,1,3,organic);
  for(const [x,y,w] of [[12,12,2],[19,10,2],[19,15,1],[8,18,1],[15,20,2]]) {
    s.disc(x,y,w,w*.7,p.md,3,organic);
    s.line(x-w,y,x,y-1,wax.md,3,organic);
  }
  if (goat) {
    leaf(s,13,11,23,4,2,mint,4,-1);
    leaf(s,13,11,10,5,1.8,spring,4);
    s.line(15,8,19,7,mint.dk,4,organic);
  }
}
painters.artisan_goat_cheese=s=>curedCheese(s,cream,earth,true);
painters.artisan_cheese=s=>curedCheese(s,maize,orange,false);
function preserveJar(s,filling,cap,kind) {
  const pickles=kind==='pickles';
  const w=pickles?10:9;
  bulb(s,16,18,w,11,frost,1);
  s.rect(16-w,13,w*2,10,ice.md,1);
  s.rect(17-w,13,w*2-2,11,filling.b,2,organic);
  s.disc(16,13,w-1,4,filling.lt,2,organic);
  s.disc(16,23,w-1,4,filling.b,2,organic);
  if (pickles) {
    for(const [x,y,tilt,p] of [[20,19,-2,mint],[12,20,2,spring],[16,17,-1,leafGreen]]) {
      bulb(s,x,y,3.1,6,p,3,0,tilt);
      s.line(x+tilt,y+4,x-tilt-1,y-4,p.lt,3,organic);
      s.px(x+1,y,p.dk,3);
    }
    s.disc(21,23,3,2,red.b,4,organic);
  } else {
    s.disc(16,19,7,5,cap.b,3,organic);
    bulb(s,16,19,3.4,4,kind==='duck'?mint:cream,4,-.24);
    spot(s,15,17);
  }
  s.rect(8,5,17,5,cap.md,5,organic);
  s.rect(9,5,12,5,cap.b,5,organic);
  s.disc(16,5,8,2,cap.lt,5,organic);
  stroke(s,[8,8,13,10,21,10,25,8],cream.b,2,6,organic);
  if(pickles) leaf(s,24,8,29,14,2.1,red,7,1);
  s.rect(18-w,14,1,7,ice.hi,8,shine);
  s.rect(19-w,13,1,3,cream.hi,8,shine);
  spot(s,11,5);
}
painters.artisan_pickles=s=>preserveJar(s,leafGreen,red,'pickles');
painters.artisan_mayo=s=>preserveJar(s,cream,orange,'hen');
painters.artisan_duck_mayo=s=>preserveJar(s,maize,mint,'duck');

// 伙房六味：青瓷、木托、铜锅、陶钵、荷叶包与竹食盒，各有不同器形。
function servingBowl(s,p,broth,w=12) {
  s.disc(16,25,6.2,2.6,p.dk,2);
  s.disc(15,24,5.5,2.6,p.lt,2);
  face(s,[16-w,13,16+w,13,14+w,20,21,25,11,25,18-w,20],p.md,3);
  face(s,[16-w,13,21,14,19,24,11,24,18-w,20],p.b,3);
  face(s,[17-w,13,14,15,14,23,11,22,19-w,19],p.lt,3);
  s.disc(16,14,w,6.2,p.hi,4);
  s.disc(16,14,w-1,5,p.dk,4);
  s.disc(16,14.5,w-1.5,4.4,broth.b,5,organic);
  s.disc(14,14,w-4,3.5,broth.lt,5,organic);
  stroke(s,[18-w,18,11,21,21,21,14+w,18],p.dk,1,4);
  s.line(10,20,13,20,p.hi,4,shine);
}
painters.mess_porridge = s => {
  servingBowl(s,frost,cream);
  for (const [x,y] of [[9,14],[12,11],[16,13],[20,11],[20,16],[13,16]]) {
    s.disc(x,y,2.7,1.4,maize.b,6,organic);
    s.line(x-1,y-1,x+1,y-1,maize.hi,6,organic);
  }
  s.line(20,14,26,5,timber.dk,7,organic,3);
  s.line(20,13,26,5,timber.lt,7,organic);
  s.disc(19,14,3,1.5,timber.md,7);
  s.disc(18,13,2,1,cream.hi,7);
  leaf(s,12,13,8,8,1.8,spring,8);
  leaf(s,12,13,15,8,1.4,mint,8);
  s.rect(16,16,2,1,mint.md,8,organic);
  stroke(s,[9,5,8,4,9,2],ice.lt,1,8);
  stroke(s,[17,7,16,5,17,3],cream.hi,1,8);
};
painters.mess_dairy = s => {
  s.disc(16,19,13.4,7.2,timber.dk,1,organic);
  s.disc(16,17,13.3,7,timber.lt,1,organic);
  s.disc(16,17,11.6,5.6,timber.md,1,organic);
  leaf(s,20,20,4,15,3.1,spring,2,2);
  leaf(s,18,21,27,13,3,mint,2,-2);
  bulb(s,16,15,9,6,maize,3,-.18);
  bulb(s,16,12,7,5,cream,4,-.2);
  bulb(s,15,9,4,4,cream,5,-.26,-.8);
  stroke(s,[10,13,16,14,22,11],earth.b,1,5,organic);
  stroke(s,[10,14,17,15,22,12],garlic.hi,1,5,organic);
  for (const [x,y] of [[17,8],[12,12],[18,16],[22,16],[11,18]]) bulb(s,x,y,1.5,1.3,spring,6);
  spot(s,14,8);
};
painters.mess_broth = s => {
  for (const x of [6,25]) {
    s.disc(x,15,4,3.5,gold.b,2,metal);
    s.disc(x,15,2,1.6,bronze.dk,2,metal);
    s.rect(x-1,12,3,1,gold.hi,2,metal);
  }
  servingBowl(s,bronze,earth,10);
  for (const [x,y] of [[12,13],[19,12],[17,16]]) {
    s.disc(x,y,3.3,2.5,plum.dk,5,organic);
    s.line(x-2,y-1,x+1,y+1,earth.lt,5,organic);
    s.line(x,y-1,x+2,y,earth.b,5,organic);
  }
  leaf(s,14,11,9,6,1.8,mint,6);
  leaf(s,14,11,16,4,1.8,spring,6,1);
  s.line(12,21,20,21,gold.hi,7,metal);
  s.disc(16,23,1.9,2,gold.b,7,metal);
  s.disc(16,22,1.2,1.3,jade.hi,7,metal);
};
painters.mess_watch = s => {
  servingBowl(s,red,orange,11);
  for (const [x,y] of [[12,13],[20,11]]) {
    s.disc(x,y,4.4,3.5,cream.b,6,organic);
    s.disc(x-.4,y-.5,4,3,cream.hi,6,organic);
    s.disc(x,y,2.5,2.2,orange.b,7,organic);
    s.disc(x-.5,y-.5,1.7,1.5,maize.hi,7,organic);
  }
  stroke(s,[15,18,18,15,23,15],berry.dk,2,8,organic);
  stroke(s,[15,17,18,14,22,14],red.lt,1,8,organic);
  s.rect(12,21,9,2,gold.lt,8,metal);
  s.rect(15,20,3,4,maize.hi,8,metal);
  leaf(s,13,10,10,4,1.4,mint,9);
  leaf(s,14,10,18,4,1.4,spring,9);
};
painters.mess_flatbread = s => {
  face(s,[3,19,10,8,21,5,28,14,23,24,14,28,4,25],mint.dk,1,organic);
  face(s,[4,19,10,11,23,8,27,15,19,24,8,24],mint.b,1,organic);
  face(s,[5,19,18,8,28,16,22,23,10,25],earth.md,2,organic);
  face(s,[5,18,18,7,28,14,21,21,9,23],cream.lt,3,organic);
  stroke(s,[7,20,13,21,20,19,26,14],red.md,3,4,organic);
  stroke(s,[7,19,13,20,20,18,25,14],spring.b,2,5,organic);
  face(s,[4,16,13,7,23,5,27,12,19,17,9,19],earth.b,6,organic);
  face(s,[4,15,14,6,22,5,26,11,17,16,9,17],maize.lt,6,organic);
  for(const [x,y] of [[9,14],[14,10],[19,8],[17,14],[21,12],[12,15]]) s.line(x,y,x+1,y,earth.b,7,organic);
  stroke(s,[9,10,14,15,17,24],mint.dk,3,7,organic);
  stroke(s,[9,10,14,15,17,24],spring.lt,1,7,organic);
  leaf(s,14,16,7,12,2,spring,8,-1);
};
painters.mess_medicine = s => {
  face(s,[3,12,15,6,28,11,28,22,15,28,3,22],timber.dk,1,organic);
  face(s,[4,13,15,16,15,26,4,21],timber.lt,2,organic);
  face(s,[16,16,27,13,27,21,16,26],timber.b,2,organic);
  stroke(s,[4,18,15,23,27,18],earth.dk,2,2,organic);
  stroke(s,[4,17,15,22,27,17],gold.lt,1,2,metal);
  face(s,[3,11,15,5,28,10,28,14,15,20,3,14],timber.lt,3,organic);
  face(s,[4,11,15,6,27,11,15,18],cream.hi,4,organic);
  for (const [x,y] of [[10,12],[14,14],[19,15],[22,11]]) {
    s.disc(x,y,2.6,2,earth.md,5,organic);
    s.line(x-1,y-1,x+1,y-1,red.lt,5,organic);
  }
  leaf(s,13,13,6,8,1.8,spring,6);
  leaf(s,14,14,8,11,1.6,mint,6);
  s.line(14,13,18,8,timber.dk,7,organic,3);
  s.disc(18,8,5.5,4.1,cream.lt,8,organic);
  s.disc(18,7,5,3.4,red.md,8,organic);
  s.disc(17,6,3,2,orange.b,8,organic);
  s.line(15,6,17,5,maize.hi,8,organic);
  s.rect(13,19,5,5,red.b,8);
  s.rect(15,20,1,3,cream.hi,8);
  s.rect(14,21,3,1,cream.hi,8);
};

// 青云交易用物。沿器肩、腹、足分段走釉色，窖藏酒坛压宽，另加泥封与提绳。
function glaze(s,mid,first,widths,p,part) {
  for (const [i,w] of widths.entries()) {
    const prev=widths[i-1]??0, slope=(prev-w)/4;
    for(let x=-w;x<=w;x++) {
      const u=x/w, value=-u*.78-slope-Math.max(0,(i/widths.length-.64)*1.25);
      const c=value>.98?p.hi:value>.38?p.lt:value>-.11?p.b:value>-.62?p.md:p.dk;
      s.px(mid+x,first+i,c,part,organic);
    }
  }
}
painters.spirit_wine=s=>{
  glaze(s,14,4,[5,5,4,4,4,4,5,6,8,9,10,10,11,11,11,11,10,10,9,8,7,6,5,6,6,5],mint,1);
  stroke(s,[4,16,7,15,11,15,16,16,20,16,24,15],mint.hi,1,1);
  stroke(s,[6,23,11,25,19,25,23,22],jade.b,2,1);
  s.line(9,27,18,27,mint.lt,1);
  s.rect(11,2,7,3,earth.b,2,organic);
  s.rect(11,2,4,2,cream.b,2,organic);
  s.disc(14,5,6,2,mint.dk,2);
  s.disc(14,4,6,1,mint.lt,2);
  s.line(9,4,12,4,cream.hi,3,shine);
  // 酒绳右结，斜落两根丝穗。
  stroke(s,[9,8,12,9,18,9,22,7,26,8,27,10,23,10,20,8],berry.dk,3,3,organic);
  stroke(s,[10,7,13,8,18,8,22,6,25,7,27,9,22,9,20,7],red.b,2,3,organic);
  face(s,[19,9,24,9,29,16,26,16,27,19,22,16,21,12],red.b,3,organic);
  stroke(s,[20,10,23,12,25,16],peach.lt,1,3);
  bulb(s,20,8,2.2,2,gold,4);
  // 罐腹留白作一笔云水。
  stroke(s,[8,21,10,20,15,20,16,18,14,17,12,18,12,21,16,22,20,21],cream.hi,1,5);
  spot(s,9,13);
  s.rect(6,17,1,3,cream.hi,6,shine);
};

painters.artisan_aged_wine=s=>{
  const dark=ramp('#6d4050',{cool:'#10112a',warm:'#e3a760',contrast:1.5});
  glaze(s,16,8,[7,9,10,11,12,12,13,13,13,13,13,13,12,12,11,10,10,9,9,9,8,7],dark,1);
  stroke(s,[4,13,8,15,16,16,23,15,28,13],earth.b,2,2,organic);
  stroke(s,[7,23,11,25,21,25,26,23],earth.md,2,2,organic);
  stroke(s,[9,26,14,27,22,26],earth.b,1,3);
  for (const a of [-1,1]) {
    stroke(s,[16+a*5,7,16+a*10,14,16+a*10,21,16+a*6,26],earth.dk,3,2,organic);
    stroke(s,[15+a*5,7,15+a*10,14,15+a*10,21,15+a*6,26],a<0?cream.b:earth.b,1,2,organic);
  }
  face(s,[5,9,9,4,14,2,19,2,23,4,27,10,23,9,22,11,16,9,12,11,9,9],red.md,4,organic);
  s.disc(16,5,7,3,red.b,4,organic);
  stroke(s,[9,5,12,3,17,3],peach.lt,2,5);
  stroke(s,[8,7,14,8,20,8,24,7],earth.dk,3,5);
  stroke(s,[9,7,14,7,21,7,23,6],maize.lt,1,5);
  face(s,[8,18,15,11,23,18,16,26],gold.b,6);
  face(s,[9,18,15,12,22,18,16,25],red.b,7);
  face(s,[15,12,22,18,16,25,17,18],berry.md,7);
  stroke(s,[13,18,15,15,18,18,15,21,13,18],cream.lt,1,8,shine);
  spot(s,9,11);
};

painters.artisan_flower_honey=s=>{
  // 八棱琉璃罐。蜜勺靠右架在罐沿，琥珀色蜜滴和后侧的花瓣分开。
  stroke(s,[17,13,27,4],timber.dk,4,1,organic);
  stroke(s,[17,12,26,4],earth.lt,2,1,organic);
  for(const [x,y] of [[21,7],[23,6],[24,4]]) {
    stroke(s,[x-1,y-1,x+3,y+3],earth.md,2,2,organic);
    stroke(s,[x,y,x+2,y+2],maize.lt,1,2,shine);
  }
  glaze(s,14,9,[8,9,10,10,11,11,11,11,11,11,11,11,11,11,11,10,10,9,8,6,4],ice,3);
  glaze(s,14,12,[8,9,9,9,9,9,9,9,9,9,9,9,9,8,7,6],orange,4);
  s.rect(7,15,12,9,maize.b,4,organic);
  s.disc(14,15,9,3,maize.lt,4,organic);
  s.disc(14,13,8,2,orange.lt,4,organic);
  face(s,[6,20,9,18,12,19,12,25,10,26,7,24],maize.lt,4);
  s.disc(14,9,9,3,bronze.dk,5);
  s.disc(14,8,9,3,gold.b,5);
  s.disc(14,7,8,2,earth.md,6);
  s.disc(13,7,7,1,maize.lt,6);
  stroke(s,[16,9,20,10,23,11,25,16],orange.md,4,7,organic);
  stroke(s,[16,8,20,9,23,10,25,15],maize.b,2,7,organic);
  bulb(s,26,17,2.5,3,maize,7,-.28);
  for(const [x,y] of [[14,16],[18,19],[17,23],[12,23],[10,19]]) bulb(s,x,y,2.25,2.25,cream,8);
  bulb(s,14,20,2.4,2.4,orange,9);
  s.rect(5,14,1,7,cream.hi,10,shine);
  spot(s,8,13);
  spot(s,9,7);
};

painters.fert_quality=s=>{
  bulb(s,15,20,11.8,9.1,earth,1,.23,-1,6);
  face(s,[4,18,11,9,8,4,14,6,15,2,19,6,24,4,20,10,27,20,15,24],cream.md,1,organic);
  face(s,[6,17,12,9,10,5,15,7,15,3,18,9,13,18,14,25,7,24],cream.b,2,organic);
  stroke(s,[10,10,16,11,22,9],timber.dk,4,3,organic);
  stroke(s,[10,9,16,10,21,8,25,10,23,14],maize.b,2,3,organic);
  s.disc(14,20,7,6,mint.dk,4,organic);
  s.disc(14,19,7,6,mint.b,4,organic);
  leaf(s,13,21,19,15,2.4,spring,5,-.3);
  leaf(s,14,21,9,17,2,spring,5,.3);
  s.line(14,20,14,23,cream.b,6);
  for(const [x,y] of [[24,23],[27,26],[22,27],[20,25]]) bulb(s,x,y,2.1,1.8,maize,7);
  spot(s,10,13);
};

// 百草药谷。盏托、药盒和葫芦分别采用敞口、透视错开的盖子和两节圆腹。
painters.artisan_green_tea=s=>{
  s.disc(15,23,12,5,indigo.dk,1);
  s.disc(15,22,12,4,garlic.b,1);
  s.disc(15,22,9,3,mint.md,1);
  glaze(s,15,11,[12,12,12,12,12,11,11,10,9,8,6,5,5,4],garlic,2);
  stroke(s,[5,17,10,20,19,20,25,17],cobalt.b,2,3);
  stroke(s,[6,18,10,21,19,21,24,18],cream.hi,1,3);
  s.disc(15,11,12,5,ice.md,3);
  s.disc(15,10,12,5,garlic.hi,3);
  s.disc(15,10,10,4,leafGreen.dk,4,organic);
  s.disc(15,11,9,3,spring.b,4,organic);
  s.disc(11,10,4,1,spring.hi,4,organic);
  leaf(s,15,12,10,9,1.4,leafGreen,5,1);
  leaf(s,14,12,20,9,1.4,mint,5,.7);
  leaf(s,21,10,20,3,2.2,leafGreen,6,-1);
  leaf(s,21,10,29,6,2.5,spring,6,-.6);
  spot(s,8,7);
  s.rect(6,14,2,2,cream.hi,7,shine);
};
painters.meridian_salve=s=>{
  stroke(s,[8,17,15,5,20,4,26,7,27,14,25,20],bronze.dk,4,1,metal);
  bulb(s,20,11,8,8,copper,1);
  s.disc(20,11,6,6,red.md,2);
  stroke(s,[20,6,17,11,20,15,23,11,20,6],maize.b,1,2);
  glaze(s,13,17,[10,10,10,10,10,10,10,9,9,7,5,2],bronze,3);
  stroke(s,[4,22,8,24,17,24,22,22],jade.md,3,4);
  stroke(s,[5,21,8,23,17,23,21,21],mint.lt,1,4);
  s.disc(13,17,10,5,gold.b,5,metal);
  s.disc(13,16,9,4,copper.dk,5);
  s.disc(13,17,8,3,mint.b,6,organic);
  stroke(s,[7,17,10,15,16,15,18,17,14,18,12,17,14,16],mint.hi,2,6);
  leaf(s,10,17,4,10,2,mint,7,1);
  spot(s,16,6);
  spot(s,6,14);
};
painters.pill_foundation=s=>{
  bulb(s,13,21,9,8,copper,1,-.04,-1,3);
  bulb(s,15,10,5.9,6.2,earth,1,-.16,-.4,2);
  s.rect(14,3,5,3,timber.dk,2);
  s.rect(16,2,4,2,cream.md,2);
  stroke(s,[8,14,13,16,18,15,22,10,25,12,20,15,26,18],berry.dk,3,3);
  stroke(s,[8,13,13,15,18,14,22,9,25,11,20,14,26,17],red.b,2,3);
  stroke(s,[9,22,10,19,15,19,17,22,15,25,10,25,9,22],maize.b,2,3);
  s.disc(13,22,2,2,maize.lt,3);
  bulb(s,24,23,5.2,5.3,grape,5);
  stroke(s,[20,24,24,24,26,21,28,21],petal.lt,1,5,shine);
  spot(s,23,20);
  spot(s,13,8);
  spot(s,7,19);
};

// 北境织坊与猎棚。卷起的纱布露出内芯；寒角的骨身由粗向细收束。
painters.hemostatic_bandage=s=>{
  face(s,[5,13,19,13,23,21,29,22,27,29,17,28,11,23],cream.md,1,organic);
  face(s,[6,13,18,13,23,20,28,21,26,27,19,26,11,22],cream.lt,1,organic);
  stroke(s,[24,21,22,26],red.b,3,2,organic);
  glaze(s,12,10,[9,9,9,9,9,9,9,9,9,9,9,8,6,4],garlic,3);
  stroke(s,[4,15,8,17,15,17,20,15],red.b,5,4,organic);
  stroke(s,[5,14,10,16,15,16,19,14],peach.b,1,4);
  stroke(s,[9,15,12,18,15,16],berry.md,2,5,organic);
  stroke(s,[10,15,12,17,14,16],cream.lt,1,5,organic);
  s.disc(12,10,9,5,cream.b,6,organic);
  s.disc(12,9,9,5,garlic.hi,6,organic);
  s.disc(12,9,6.7,3.3,garlic.md,6);
  s.disc(12,9,5.4,2.7,cream.lt,6);
  s.disc(12,9,3.3,1.7,timber.dk,6);
  s.line(10,10,14,10,earth.b,6);
};
painters.tranq_dart=s=>{
  // 两支镖错开重心，后镖带蓝羽，前镖铜针带药囊。
  for(const [dx,dy,p] of [[0,0,cobalt],[5,5,mint]]) {
    const a=[6+dx,19+dy,18+dx,7+dy];
    stroke(s,a,iron.dk,4,1,metal);
    stroke(s,[6+dx,18+dy,17+dx,7+dy],cream.lt,2,1,metal);
    face(s,[3+dx,24+dy,6+dx,15+dy,11+dx,18+dy],iron.md,2,metal);
    face(s,[3+dx,23+dy,6+dx,15+dy,8+dx,17+dy],ice.hi,2,metal);
    face(s,[13+dx,10+dy,14+dx,4+dy,23+dx,2+dy,23+dx,10+dy,16+dx,13+dy],p.md,3,organic);
    face(s,[13+dx,10+dy,14+dx,4+dy,23+dx,2+dy],p.lt,3,organic);
    stroke(s,[13+dx,12+dy,22+dx,3+dy],p.hi,1,3);
    stroke(s,[10+dx,11+dy,14+dx,15+dy],copper.md,3,4,metal);
    stroke(s,[9+dx,11+dy,13+dx,15+dy],gold.lt,1,4,metal);
  }
  bulb(s,25,22,3,5,mint,5,-.34,-.6);
  spot(s,24,21);
};
painters.hay_bundle=s=>{
  for(const [x,y] of [[8,21],[19,19],[13,12]]) {
    face(s,[x-5,y-2,x+4,y-8,x+9,y-6,x+10,y+2,x+3,y+7,x-4,y+6],earth.md,1,organic);
    for(let j=0;j<6;j++) {
      const y0=y-7+j*2;
      stroke(s,[x+8+j%2,y0+1,x+3,y0,x-4,y0+5],j<3 ? maize.lt:earth.b,2,2,organic);
      s.line(x+2,y0+1,x+7,y0+1,j<3?maize.b:earth.md,2,organic);
    }
    stroke(s,[x,y-5,x+7,y-4,x+7,y+4],leafGreen.md,3,3,organic);
    stroke(s,[x-1,y-5,x+6,y-4,x+6,y+5],mint.b,1,3,organic);
    bulb(s,x,y+2,5.7,5.9,maize,4);
    stroke(s,[x-4,y+4,x-4,y,x-1,y-2,x+3,y,x+3,y+4,x,y+5,x-2,y+3,x,y],earth.b,1,5,organic);
  }
};
painters.boss_summon_frost=s=>{
  const path=[[5,4,1],[7,10,2],[11,14,3],[16,16,4],[20,15,5],[23,12,6],[23,9,6]];
  for(let j=1;j<path.length;j++) {
    const [x,y,w]=path[j], [xx,yy]=path[j-1];
    stroke(s,[xx,yy,x,y],indigo.dk,w*2,1,organic);
    stroke(s,[xx-1,yy-1,x-1,y-1],cobalt.b,w*1.5,2,organic);
    stroke(s,[xx-1,yy-2,x-1,y-2],ice.hi,w*.62,3,organic);
  }
  stroke(s,[11,14,11,23,15,26,19,24,22,19],earth.b,2,1);
  stroke(s,[10,13,10,22,14,25,18,23,21,18],cream.lt,1,1);
  stroke(s,[11,11,8,17,12,20],copper.b,3,3,metal);
  stroke(s,[12,11,9,16,10,17],gold.lt,1,3,metal);
  s.disc(23,8,6,5,gold.md,4,metal);
  s.disc(22,7,6,4,maize.lt,4,metal);
  s.disc(22,7,5,3,indigo.dk,4);
  s.disc(22,8,3,1,cobalt.md,5);
  face(s,[20,12,24,16,20,23,16,17],gold.b,6,metal);
  face(s,[20,13,23,16,20,22,17,17],frost.b,6,crystal);
  stroke(s,[18,17,20,14,20,18],ice.hi,1,6,shine);
  bulb(s,14,26,2.3,3,frost,7,-.2);
};

// 铁炉堡。轴承保留透空的轴孔，滚珠在两圈钢边之间，右下露出外圈的厚度。
painters.steel_bearing=s=>{
  for(let k=3;k>=0;k--) {
    for(let y=-11;y<=11;y++) for(let x=-13;x<=13;x++) {
      const r=Math.hypot(x,y*1.19);
      if(r>13.1 || r<5) continue;
      const v=(-.6*x-.7*y)/r;
      const c=k>0 ? (v>.35?iron.b:v>-.06?iron.md:iron.dk) : r<6.6 ?
        (v>.2?cream.hi:iron.lt) : r<10.9 ? PALETTES.ink.dk :
        v>.54?iron.hi:v>0?iron.lt:v>-.55?iron.b:iron.md;
      s.px(16+x,14+y+k,c,1,metal);
    }
  }
  for(let k=0;k<10;k++) {
    const a=k*Math.PI/5;
    const x=Math.round(16+9*Math.cos(a)), y=Math.round(14+7.3*Math.sin(a));
    bulb(s,x,y,1.9,1.9,k<5?copper:gold,2);
    s.px(x-1,y-1,cream.hi,3,shine);
  }
  spot(s,10,6);
};
painters.mech_repair_kit=s=>{
  stroke(s,[9,12,9,6,12,4,19,4,22,6,22,12],iron.dk,4,1,metal);
  stroke(s,[8,10,8,6,11,3,19,3,22,6,22,11],iron.lt,1,1,metal);
  box(s,4,10,24,17,iron,2,metal);
  box(s,3,8,26,8,red,3,metal);
  box(s,4,17,23,8,red,4,metal);
  s.rect(6,16,19,2,PALETTES.ink.dk,4,metal);
  for (const x of [6,22]) {
    box(s,x,11,4,8,gold,5,metal);
    s.rect(x+1,15,2,2,timber.dk,5);
    s.line(x,22,x,24,iron.dk,5);
  }
  // 扳手开口朝左上，柄尾带圆眼。
  stroke(s,[10,24,20,14],iron.dk,5,6,metal);
  stroke(s,[10,23,20,13],iron.hi,3,6,metal);
  stroke(s,[16,13,17,11,21,15,24,14],iron.b,4,7,metal);
  stroke(s,[16,12,16,10,21,14,23,13],ice.hi,2,7,metal);
  face(s,[19,9,23,9,23,12,21,12],red.md,7);
  s.disc(10,23,3,3,cream.lt,7,metal);
  s.disc(10,23,1,1,iron.dk,7,metal);
};
painters.servo_motor=s=>{
  const wire=[26,12,28,15,27,23,23,26,17,26];
  stroke(s,wire,PALETTES.ink.dk,3,1,organic);
  stroke(s,wire,red.b,1,1,organic);
  box(s,13,24,8,5,cream,2,metal);
  for (let k=0;k<10;k++) {
    const x=20-k, y=11+k;
    const p=k===0 || k>=8?iron:copper;
    s.disc(x,y,8,8,p.md,3,metal);
    s.disc(x-1,y-1,7,7,p.b,3,metal);
    stroke(s,[x-7,y,x-5,y-5,x,y-7,x+4,y-6],k%2?p.hi:p.md,2,3,metal);
  }
  for(let j=0;j<=6;j+=2) {
    stroke(s,[21-j,6+j,25-j,10+j,25-j,15+j],copper.md,1,3,metal);
    s.line(24-j,11+j,24-j,14+j,copper.b,3,metal);
  }
  s.disc(11,20,8,8,iron.dk,4,metal);
  s.disc(10,19,7,7,iron.lt,4,metal);
  s.disc(10,20,5,5,cobalt.dk,4,metal);
  s.disc(10,20,4,4,iron.b,5,metal);
  stroke(s,[10,20,5,25],PALETTES.ink.dk,5,6,metal);
  stroke(s,[9,19,4,24],ice.lt,2,7,metal);
  rivet(s,5,25,gold,8);
  spot(s,8,14);
};

// 赤炎港。板上走线刻进翠色基板，蓄电池用双管护框，货舱和动力舱采用不同安装轮廓。
painters.circuit_board=s=>{
  face(s,[4,8,24,4,28,7,28,24,6,28,3,25],jade.dk,1,metal);
  face(s,[3,6,25,3,25,22,3,25],mint.md,1);
  stroke(s,[3,25,3,6,25,3],mint.hi,1,2);
  for(let i=0;i<4;i++) {
    const x=6+i*5;
    stroke(s,[x,7,x,9,x+3,12,x+3,16,x,19,x,23],maize.lt,1,3,metal);
    rivet(s,x,8-Math.floor(i/2),gold,3);
    box(s,x,24-Math.floor(i/2),3,5,gold,3,metal);
  }
  for (let y=12;y<=17;y+=3) s.line(5,y+1,24,y-1,cream.b,3,metal);
  box(s,9,9,11,11,PALETTES.ink,4,metal);
  face(s,[11,14,14,10,18,14,14,18],cobalt.lt,5,metal);
  face(s,[12,14,14,12,16,14,14,16],ice.hi,5,shine);
  rivet(s,6,21,copper,6);
  rivet(s,22,19,copper,6);
};
painters.power_cell=s=>{
  stroke(s,[8,8,9,4,12,3,18,3,22,5,23,10],copper.md,3,1,metal);
  stroke(s,[8,7,9,4,12,3,18,3,22,5,22,9],gold.lt,1,1,metal);
  for (const x of [15,5]) {
    const y=x===5?9:6;
    box(s,x+3,y-3,5,4,gold,2,metal);
    box(s,x,y,11,20,iron,3,metal);
    box(s,x+1,y+3,9,14,cobalt,4,metal);
    s.rect(x+3,y+4,2,11,ice.hi,4,shine);
    for (const j of [0,15]) {
      box(s,x-1,y+j,13,5,indigo,5,metal);
      s.rect(x,y+j+1,4,1,ice.lt,6,metal);
    }
  }
  gem(s,16,17,5,gold,7,false);
  gem(s,16,17,3,ice,8,false);
};

painters.veh_cargo=s=>{
  for(const x of [7,22]) {
    s.disc(x,25,4,4,PALETTES.ink.dk,1,metal);
    s.disc(x,25,2.3,2.3,iron.b,1,metal);
    s.px(x-1,24,ice.hi,1,metal);
  }
  face(s,[3,10,11,4,29,4,21,11],earth.lt,2,organic);
  face(s,[21,10,29,4,29,20,21,25],timber.md,3,organic);
  box(s,3,10,19,15,earth,4,organic);
  for(const y of [14,18,22]) {
    s.line(5,y,20,y,timber.md,4,organic);
    s.line(22,y,28,y-4,timber.dk,4,organic);
  }
  for(const x of [4,18]) {
    stroke(s,[x,23,x,10,x+7,5],iron.dk,3,5,metal);
    stroke(s,[x,22,x,10,x+7,5],iron.lt,1,5,metal);
    rivet(s,x,12,gold,6);
    rivet(s,x,21,iron,6);
  }
  for(const x of [7,22]) rivet(s,x,26,iron,5);
  stroke(s,[24,9,24,21],cobalt.md,3,5,metal);
  stroke(s,[23,8,23,21],ice.lt,1,5,metal);
  box(s,8,10,8,11,cobalt,6,metal);
  stroke(s,[9,15,11,13,14,15],cream.lt,1,7);
  s.line(11,14,11,17,cream.hi,7);
};
painters.veh_engine=s=>{
  // 动力舱两侧的散热管绕过晶石，飞轮与侧排气管让正面不再是货箱。
  box(s,7,11,19,14,iron,1,metal);
  for(const d of [-1,1]) {
    const x=16+d*8;
    stroke(s,[x,6,x,14,x+d*3,17,x+d*3,22,x,24],iron.dk,4,2,metal);
    stroke(s,[x-1,5,x-1,14,x+d*3-1,17,x+d*3-1,21],iron.hi,1,2,metal);
    for(const i of [0,1]) {
      const dx=x-d*i*4;
      stroke(s,[dx,8,dx,13,16+d*3,18],copper.dk,4,3,metal);
      stroke(s,[dx-1,7,dx-1,13,15+d*3,18],copper.lt,2,3,metal);
    }
    box(s,x-4,6,8,5,iron,4,metal);
    box(s,x-3,3,6,5,cobalt,4,metal);
  }
  gem(s,16,11,6,cobalt,5,false);
  gem(s,16,11,4,ice,5,false);
  box(s,8,17,16,8,bronze,6,metal);
  wheel(s,16,22,7,iron,7);
  s.disc(16,22,2.5,2.5,copper.b,8,metal);
  rivet(s,16,22,gold,8);
};

// 农艺工坊。保湿肥用扎口蓝布与水滴，速生肥用紫纸筒与新芽，草木灰用敞口箩筐。
painters.fert_retain=s=>{
  glaze(s,14,8,[6,6,7,8,9,10,10,11,11,11,11,12,12,12,12,12,11,11,10,9,8],indigo,1);
  face(s,[6,16,10,10,6,5,12,4,15,2,18,5,22,4,18,10,22,15,16,12,13,18,10,13],frost.md,2,organic);
  face(s,[7,6,13,5,15,3,16,8,12,9,9,14,10,9],ice.lt,2,organic);
  stroke(s,[8,8,12,9,18,9,21,7,25,7,26,10,24,12,20,9,24,16],earth.dk,3,3,organic);
  stroke(s,[7,8,12,9,18,9,21,7,25,7,26,10,24,11,20,9,24,16],maize.b,1,3,organic);
  s.line(9,8,14,8,cream.hi,3);
  stroke(s,[6,23,8,16,9,15],frost.lt,1,3);
  face(s,[14,12,18,17,19,21,17,24,13,25,10,23,9,20,11,16],ice.hi,4,organic);
  face(s,[14,14,18,19,17,22,14,24,10,21,11,18],frost.b,4,organic);
  stroke(s,[16,18,17,20,15,22,13,22],indigo.b,1,4);
  spot(s,12,18);
  for(const [x,y] of [[24,22],[21,26],[27,26]]) {
    bulb(s,x,y,2.4,2.6,frost,5,-.18);
    s.px(x-1,y-1,ice.hi,6,shine);
  }
};
painters.fert_speed=s=>{
  glaze(s,14,5,[9,9,8,8,8,8,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,8,7],plum,1);
  s.disc(14,5,9,3,grape.lt,1,organic);
  s.disc(14,5,7,2,plum.dk,1,organic);
  s.disc(14,5,5,1,plum.b,1,organic);
  for(const y of [8,23]){
    stroke(s,[6,y,11,y+2,18,y+2,22,y],earth.dk,3,2,organic);
    stroke(s,[6,y-1,11,y+1,18,y+1,22,y-1],maize.b,2,2,organic);
    s.line(8,y,13,y+1,cream.hi,2);
  }
  face(s,[7,16,14,11,20,16,14,23],cream.b,3,organic);
  face(s,[9,17,14,13,19,17,14,21],mint.md,3,organic);
  stroke(s,[12,18,14,15,16,18],spring.hi,1,4);
  s.line(14,16,14,19,cream.hi,4);
  stroke(s,[21,23,24,15,23,9],leafGreen.dk,2,5,organic);
  leaf(s,23,14,28,6,2.2,spring,6,.45);
  leaf(s,23,12,18,6,2.1,mint,6,.6);
  for(const [x,y] of [[24,22],[26,25],[21,27]]) bulb(s,x,y,2.6,2.1,spring,7);
};
painters.fertilizer=s=>{
  glaze(s,16,13,[13,13,13,12,12,12,11,11,11,10,10,9,9,8,8],earth,1);
  for(let j=0;j<3;j++) {
    const y=14+j*4, w=12-j;
    stroke(s,[16-w,y,10,y+3,20,y+4,16+w,y],timber.dk,2,2,organic);
    stroke(s,[16-w,y-1,10,y+2,20,y+3,16+w,y-1],maize.b,1,2);
  }
  for(const x of [7,13,20,25]) {
    const a=Math.sign(16-x)*2;
    stroke(s,[x,15,x+a,26],timber.md,2,3);
    s.line(x-1,16,x+a-1,25,cream.b,3);
  }
  s.disc(16,13,13,5,earth.lt,4,organic);
  s.disc(16,13,11,4,timber.dk,4,organic);
  bulb(s,15,12,10,4,stone,5,-.2);
  for(const [x,y] of [[9,11],[12,9],[21,12],[15,13],[17,10]]) bulb(s,x,y,2.5,2,stone,5);
  leaf(s,16,11,8,4,2.5,leafGreen,6);
  leaf(s,16,11,25,3,3,spring,6,.5);
  s.line(16,10,15,14,mint.dk,6);
};
function distillate(s,honey) {
  const p=honey?maize:mint;
  const body=honey?[8,9,10,11,11,11,11,11,11,11,11,11,11,11,10,9,7]:[4,5,7,8,9,9,9,9,9,9,9,9,9,8,7,6,6];
  glaze(s,14,5,honey?[6,7,7,7,7,7,7,8]:[4,4,3,3,3,3,3,4],frost,1);
  glaze(s,14,13,body,ice,1);
  glaze(s,14,14,body.slice(1,-1).map(w=>w-1),honey?orange:maize,2);
  s.disc(14,15,honey?8:5,2,maize.lt,2);
  s.rect(10,2,9,5,earth.md,3,organic);
  s.rect(10,2,6,4,earth.b,3,organic);
  s.disc(14,3,4,1,cream.b,3,organic);
  const w=honey?7:4;
  s.disc(14,7,w+1,2,p.dk,3,organic);
  s.disc(14,6,w+1,2,p.b,3,organic);
  s.line(15-w,5,14,5,cream.hi,3,shine);
  s.rect(17-w,9,1,4,cream.hi,4,shine);
  s.rect(honey?5:7,17,1,6,ice.hi,4,shine);
  spot(s,honey?7:9,15);
  if(honey) {
    for(const [x,y] of [[13,19],[17,22],[13,25]]) {
      const f=(w,h)=>[x-w,y-1,x,y-h,x+w,y-1,x+w,y+1,x,y+h,x-w,y+1];
      face(s,f(3,3),maize.hi,5,organic);
      face(s,f(2,2),orange.md,5,organic);
    }
    stroke(s,[21,25,27,4],timber.dk,3,6,organic);
    stroke(s,[20,24,26,4],earth.lt,1,6);
    for(let i=0;i<4;i++) {
      s.line(20+i,24-i*2,26+i,26-i*2,timber.dk,7);
      s.line(20+i,23-i*2,26+i,25-i*2,maize.b,7);
    }
  } else {
    leaf(s,16,10,26,7,2.7,leafGreen,5);
    leaf(s,17,10,24,14,2.2,spring,5);
    bulb(s,23,23,6.2,5.5,timber,6,0,0,7);
    for(const [x,y] of [[19,21],[23,19],[23,24],[27,22]]) bulb(s,x,y,2,2,timber,7);
    bulb(s,18,26,4.5,3,cream,8,.2,1,6);
    s.line(15,25,19,27,earth.md,8);
  }
}
painters.wild_honey=s=>distillate(s,true);
painters.artisan_truffle_oil=s=>distillate(s,false);

// 熬煮、酿造与晾晒成品。开口杯、纸封、长颈瓶与竹匾在小画面中靠剪影区分。
painters.artisan_jam=s=>{
  glaze(s,16,9,[6,8,9,10,10,11,11,11,11,11,11,11,11,11,11,11,10,9,8,7,6],frost,1);
  glaze(s,16,11,[7,8,9,9,10,10,10,10,10,10,10,10,10,10,10,9,8,7],berry,2);
  for(const [x,y] of [[10,16],[19,14],[23,22],[12,24],[18,22]]) bulb(s,x,y,3,2.7,red,3);
  s.disc(16,19,7,6,cream.b,4);
  bulb(s,16,20,4,3.8,berry,4);
  leaf(s,15,17,20,14,1.3,leafGreen,5);
  spot(s,14,18);
  face(s,[5,14,7,7,8,5,15,3,23,4,26,7,29,14,25,13,23,16,20,12,15,14,11,12,9,15],red.md,6,organic);
  face(s,[5,13,8,5,15,3,23,4,25,7,22,12,17,10,14,13,10,9],red.b,6,organic);
  s.disc(16,5,8,2,peach.b,6);
  for(const x of [9,14,19,24]) s.line(x,6,x-1,11,cream.lt,7);
  s.line(8,7,24,7,cream.b,7);
  stroke(s,[8,8,15,10,21,10,25,8],earth.md,2,7);
  stroke(s,[8,8,14,9,21,9,25,7],maize.lt,1,7);
  s.rect(7,16,1,6,ice.hi,8,shine);
  spot(s,11,4);
};
painters.artisan_juice=s=>{
  stroke(s,[17,16,22,4,28,4],red.dk,3,1,organic);
  stroke(s,[17,16,22,3,28,3],red.lt,2,1,organic);
  glaze(s,15,10,[10,10,10,10,10,10,10,10,10,10,9,9,9,9,9,8,8,8,8,7],frost,2);
  glaze(s,15,13,[8,8,8,8,8,8,8,8,8,8,7,7,7,7,6],orange,3);
  s.disc(15,12,9,4,maize.lt,3);
  s.line(14,10,19,12,cream.hi,4);
  s.line(18,15,22,12,maize.hi,4);
  stroke(s,[6,11,10,14,16,15,21,14,24,11],ice.hi,1,4);
  s.rect(8,16,1,6,cream.hi,5,shine);
  s.rect(9,17,1,3,maize.hi,5,shine);
  for(const [x,y] of [[14,20],[18,17],[20,23],[11,23]]) s.disc(x,y,1,1,maize.lt,5);
  bulb(s,9,9,7,6,orange,6);
  s.disc(9,8,6,5,maize.hi,6);
  s.disc(9,8,5,4,orange.b,6);
  for(const [x,y] of [[5,6],[9,4],[14,7],[11,12],[6,11]]) s.line(9,8,x,y,cream.hi,7);
  leaf(s,11,8,17,3,1.6,mint,7);
};
painters.artisan_fruit_wine=s=>{
  glaze(s,14,4,[4,4,4,3,3,3,3,3,4,6,7,8,8,8,8,8,8,8,8,8,8,8,8,8,7,6],grape,1);
  s.rect(11,2,7,4,earth.md,2,organic);
  s.rect(11,2,4,4,earth.b,2,organic);
  s.disc(14,5,5,2,plum.dk,2,organic);
  s.disc(14,4,5,1,berry.b,2,organic);
  s.line(10,4,14,4,cream.hi,2);
  s.rect(12,7,1,5,garlic.hi,3,shine);
  spot(s,9,14);
  s.rect(7,17,1,6,ice.hi,3,shine);
  face(s,[9,17,19,15,20,22,17,25,11,24],maize.b,4);
  face(s,[9,17,17,16,18,22,16,24,11,23],cream.b,4);
  leaf(s,12,22,16,17,1.5,berry,5);
  leaf(s,23,19,28,11,2.3,mint,5,-.5);
  leaf(s,23,19,19,11,2,spring,5);
  berries(s,[[21,21,3.6],[26,21,3.5],[23,25,3.2],[21,27,2.3]],grape);
};
painters.artisan_coffee=s=>{
  s.disc(15,23,13,5,timber.dk,1);
  s.disc(15,22,13,5,cream.b,1);
  s.disc(15,22,11,4,earth.b,1);
  stroke(s,[20,13,24,11,27,12,27,17,25,19,20,20],earth.dk,4,2);
  stroke(s,[20,12,24,10,27,11,27,16,25,18,20,19],cream.lt,2,2);
  glaze(s,13,11,[10,10,10,10,10,10,9,9,8,8,7,6,6,5],cream,3);
  stroke(s,[5,17,11,20,17,20,22,17],earth.md,2,4);
  stroke(s,[5,16,11,19,17,19,22,16],maize.b,1,4);
  s.disc(13,11,10,5,garlic.hi,4,organic);
  s.disc(13,11,9,4,timber.dk,4,organic);
  s.disc(13,12,8,3,earth.md,4,organic);
  stroke(s,[8,11,10,12,16,12,18,10,15,9,12,10],cream.b,1,5);
  for(const x of [10,16]) stroke(s,[x,8,x-1,6,x+1,4,x,2],cream.b,1,5,organic);
  for(const [x,y,j] of [[20,26,2],[25,24,-1]]) {
    bulb(s,x,y,3.4,3.2,timber,6,.05,j);
    stroke(s,[x-j,y-2,x+1,y,x+j,y+2],timber.dk,1,7,organic);
  }
};
painters.artisan_caviar=s=>{
  s.disc(17,10,11,7,gold.dk,1);
  s.disc(17,9,11,7,gold.b,1);
  s.disc(17,9,9,5,bronze.md,1);
  s.disc(17,9,8,4,gold.lt,1);
  face(s,[11,8,14,6,18,7,20,9,23,7,23,12,20,10,16,11,13,10],cobalt.md,2);
  s.px(14,8,ice.hi,2);
  glaze(s,15,17,[12,12,12,12,12,12,12,12,12,11,10,8],cobalt,3);
  stroke(s,[3,23,8,26,15,27,22,26,27,23],gold.b,2,4);
  s.disc(15,17,12,6,gold.lt,4);
  s.disc(15,17,11,5,indigo.dk,4);
  for(const [x,y] of [[9,15],[14,14],[18,14],[22,16],[7,17],[12,17],[17,17],[21,19],[10,19],[15,20]]) {
    bulb(s,x,y,2.5,2.2,cobalt,5);
    s.px(x-1,y-1,ice.hi,5,shine);
  }
};
painters.artisan_dried_fruit=s=>{
  s.disc(16,19,13,10,timber.dk,1);
  s.disc(16,18,13,10,earth.b,1);
  s.disc(16,17,12,9,maize.md,1);
  s.disc(16,17,10,8,earth.md,1);
  for(const [x,y,tx,ty] of [[4,19,5,22],[7,24,9,26],[13,26,16,28],[19,25,22,27],[24,22,26,24],[26,18,28,20]]) {
    s.line(x,y,tx,ty,cream.b,2,organic);
  }
  for(const [x,y,p,j] of [[10,13,red,1],[15,9,orange,0],[20,12,plum,-2],[23,16,orange,1],[11,18,orange,-1],[17,19,red,1]]) {
    bulb(s,x,y,4.6,4.8,p,3,0,j,4);
    s.disc(x,y-1,3,3,maize.lt,4,organic);
    s.disc(x,y-1,2,2,p.lt,4,organic);
    s.disc(x,y-1,1,1,p.md,4,organic);
    s.line(x-2,y+2,x,y+2,cream.b,5,organic);
  }
  leaf(s,21,20,27,10,2,leafGreen,6);
};

// 季节色封签。正面以作物本身的 2:1 样本印刷，底绳从左到右是春夏秋冬四结。
const sowSeasons={spring:mint,summer:red,autumn:orange,winter:frost};
function seedPacket(s,crop,stamp) {
  const seasons=crop.seasons||[];
  const p=sowSeasons[seasons[0]]||leafGreen;
  face(s,[5,5,25,5,27,25,26,28,8,29,4,27],timber.dk,1,organic);
  face(s,[5,5,23,5,25,26,20,28,6,28,4,24],earth.b,1,organic);
  face(s,[5,6,22,6,23,24,19,26,5,25],cream.b,1,organic);
  face(s,[6,8,13,9,8,21,9,24,5,24],cream.lt,1,organic);
  face(s,[22,7,24,7,26,22,23,18,21,25,20,17],cream.md,2,organic);
  stroke(s,[23,10,23,16,25,20],earth.md,1,2);
  s.line(8,25,21,25,cream.hi,2);
  face(s,[4,2,23,2,27,6,24,9,8,9,4,7],p.md,3,organic);
  face(s,[4,2,22,2,25,6,21,7,7,7,4,5],p.b,3,organic);
  s.line(6,3,20,3,p.lt,3);
  s.line(7,6,20,6,p.dk,3);
  s.line(6,5,8,5,cream.hi,3);
  bulb(s,14,6,3.1,2.1,maize,4);
  s.line(14,6,16,5,earth.md,4);
  // 浅色根茎在素纸上用青底衬托。
  if (['winter_root','jade_garlic','turnip_jade','cauliflower_jade'].includes(crop.id)) {
    s.disc(14,16,7.5,7.5,mint.md,4,organic);
  }
  for(let y=0;y<16;y++) for(let x=0;x<16;x++) {
    const k=4*((y*2+1)*32+x*2+1);
    if(stamp[k+3]<170) continue;
    const col=(0xff000000 | stamp[k+2]<<16 | stamp[k+1]<<8 | stamp[k])>>>0;
    s.px(x+6,y+8,col,5,organic);
  }
  for(const [i,season] of Object.keys(sowSeasons).entries()) {
    const x=7+4*i;
    s.rect(x,25,3,3,timber.md,6,organic);
    if(!seasons.includes(season)) continue;
    const tint=sowSeasons[season];
    s.rect(x,24,3,3,tint.b,6,organic);
    s.line(x,24,x+1,24,tint.hi,6);
  }
  for(const [x,y,j] of [[24,23,-1],[21,27,1],[27,26,-1]]) {
    bulb(s,x,y,2,2.4,maize,7,.13,j);
    s.line(x-j,y-1,x+j,y+1,earth.b,7);
  }
}

// 九味山野食材。菌伞的褶、坚果的蒂和剥开的荚肉保留在手掌大小的轮廓里。
painters.wild_plum_berry=s=>{
  stroke(s,[9,21,12,14,22,5],earth.dk,3,1,organic);
  leaf(s,15,11,4,5,3.5,mint,2,.6);
  leaf(s,15,12,27,3,3.6,leafGreen,2,.2);
  berries(s,[[13,15,6],[22,16,6],[18,23,5],[8,21,5]],plum,true);
};
painters.wild_hazelnut=s=>{
  leaf(s,15,11,26,3,3.5,spring,1);
  leaf(s,17,11,6,4,3.4,leafGreen,1);
  for(const [x,y,j] of [[19,15,2],[11,20,-2]]) {
    bulb(s,x,y,8.2,8.8,timber,2,-.21,j,5);
    bulb(s,x,y+4,7.1,3.8,earth,3,-.05,.4,5);
    s.line(x-3,y+3,x+3,y+5,cream.lt,3);
    stroke(s,[x-5,y-2,x-4,y-4,x-1,y-6],earth.hi,1,4);
  }
};
painters.crystal_winter_berry=s=>{
  shard(s,18,21,5,19,2,frost,1);
  shard(s,24,24,4,15,1,ice,2);
  leaf(s,15,14,4,5,3.6,mint,3,.5);
  berries(s,[[10,15,6],[19,17,6],[13,22,6]],indigo);
  for(const [x,y] of [[8,13],[18,14],[12,20]]) {
    s.line(x-2,y,x+2,y,ice.hi,6,shine);
    s.line(x,y-2,x,y+2,ice.hi,6,shine);
  }
};
painters.wild_bamboo_shoot=s=>{
  bulb(s,15,18,9,11,maize,1,-.36,-3,4);
  leaf(s,18,11,23,2,1.9,mint,2);
  leaf(s,18,12,15,3,1.9,spring,2);
  leaf(s,17,14,26,6,2.1,leafGreen,3);
  for(const [x,y,p] of [[17,9,maize],[15,14,earth],[14,19,timber]]) {
    face(s,[x-7,y-2,x+1,y+4,x+9,y,x+8,y+7,x+4,y+9,x-6,y+7],p.md,3,organic);
    face(s,[x-7,y-2,x+2,y+5,x+8,y+2,x+2,y+8,x-5,y+7],p.b,3,organic);
    stroke(s,[x-6,y,x+1,y+5,x+7,y+2],p.hi,1,4);
  }
  s.disc(12,25,8,4,cream.b,5);
  s.disc(12,25,6,2,earth.b,5);
  s.disc(12,25,4,1,cream.lt,5);
};
painters.wild_leek=s=>{
  for(const [j,[x,y,p,k]] of [[9,5,mint,-3],[13,3,leafGreen,.5],[19,2,mint,-1],[25,4,spring,1],[29,9,mint,-2],[28,15,spring,0]].entries()){
    stroke(s,[5+j,26,11+j,20,14+j,13],cream.b,3,1+j,organic);
    leaf(s,11+j,21,x,y,2.4,p,7+j,k);
    s.line(5+j,27,4+j,28,earth.lt,13);
  }
  stroke(s,[11,15,18,20],berry.md,4,14);
  stroke(s,[11,14,18,19],red.lt,2,14);
  s.line(12,15,15,17,peach.lt,15);
};
painters.wild_chanterelle=s=>{
  for(const [x,y,r] of [[11,13,8],[20,9,9]]) {
    bulb(s,x-1,20,3.8,y===13?9:8,cream,1,-.12,-1.9,3);
    face(s,[x-r,y,x-r+3,y-4,x+r,y,x+3,y+10,x-2,y+11,x-4,y+6],orange.b,2,organic);
    for(const dx of [-6,-3,0,3,6]) s.line(x+dx,y-1,x+Math.round(dx*.5),y+7,maize.lt,3);
    bulb(s,x,y,r,5,maize,4);
    s.disc(x,y-1,r-2,3,orange.md,4);
    s.disc(x,y-2,r-3,2,orange.b,4);
    spot(s,x-5,y-3);
  }
  leaf(s,14,29,23,23,1.7,leafGreen,5);
};
painters.wild_morel=s=>{
  for(const [x,y,r,h] of [[21,13,6,9],[11,11,7,9]]) {
    bulb(s,x,21,4.2,7.8,garlic,1,-.1,-1,3);
    bulb(s,x,y,r,h,earth,2,-.24,.5);
    for(const [dx,dy] of [[0,-5],[-3,-1],[2,0],[-1,4],[4,4]]) {
      const u=x+dx,v=y+dy;
      bulb(s,u,v,2,2.6,timber,3,.15,-.5);
      s.line(u-1,v,u,v+1,timber.dk,4);
      s.line(u-2,v+2,u,v+3,earth.lt,4);
    }
  }
  leaf(s,18,26,28,21,2.4,mint,5);
};
painters.snow_yam=s=>{
  leaf(s,21,12,12,4,2,mint,1);
  leaf(s,20,12,25,3,2,ice,2);
  bulb(s,15,18,8,11,garlic,2,-.03,-6,4);
  for(const [x,y] of [[13,13],[18,9],[22,14],[19,19],[9,21],[14,24]]) {
    s.line(x,y,x+2,y+1,cream.md,3);
    s.px(x-1,y,cream.hi,3);
  }
  bulb(s,22,23,6,5,ice,4,.1,-1);
  s.disc(22,22,5,4,cream.hi,5);
  s.disc(22,22,2,2,cream.b,5);
};
painters.fish_roe=s=>{
  leaf(s,6,23,26,5,7,leafGreen,1,1);
  leaf(s,4,23,26,19,6,mint,2,1);
  for(const [x,y,r] of [[11,12,4],[17,9,4],[23,14,4],[18,16,4],[8,18,4],[13,19,4],[20,22,4],[14,24,3]]) {
    bulb(s,x,y,r,r,red,3);
    s.disc(x,y,r-1,r-1,orange.b,4);
    s.disc(x+1,y+1,1,1,berry.b,4);
    spot(s,x-1,y-2,maize.hi,2);
  }
};

// 田粮调拨。罐头有折边、拉环、红纸腰封，仙膳为青瓷足碗配整块烤肉和葱叶。
painters.ration=s=>{
  glaze(s,16,6,[10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,10,11,11,10,8,6],iron,1);
  s.disc(16,6,11,4,iron.b,1,metal);
  s.disc(16,5,10,3,iron.hi,1,metal);
  s.disc(16,5,8,2,iron.md,1,metal);
  s.disc(16,5,7,1,iron.lt,1,metal);
  s.disc(13,5,4,2,cobalt.dk,2,metal);
  s.disc(13,4,3,1,ice.hi,2,metal);
  s.line(12,4,14,4,iron.md,2);
  s.rect(6,11,21,13,berry.md,3,organic);
  s.rect(7,11,14,13,red.b,3,organic);
  s.rect(8,10,2,15,peach.lt,3,organic);
  stroke(s,[6,9,12,11,20,11,26,9],cream.b,1,3);
  stroke(s,[6,23,12,25,20,25,26,23],maize.b,1,3);
  s.disc(16,18,7,5,maize.lt,4);
  s.disc(16,18,6,4,cream.hi,4);
  face(s,[11,18,14,16,18,17,21,15,20,18,21,20,17,19,14,20],cobalt.md,5);
  s.px(13,18,ice.hi,5);
  stroke(s,[6,25,12,27,20,27,26,25],iron.dk,1,6);
  s.line(9,26,14,27,ice.hi,6,shine);
};
painters.spirit_meal=s=>{
  glaze(s,16,15,[13,13,12,12,11,11,10,9,8,7,6,5,6,6,5],mint,1);
  s.disc(16,15,13,6,ice.md,2);
  s.disc(16,14,13,6,garlic.hi,2);
  s.disc(16,14,11,5,jade.md,2);
  stroke(s,[6,21,10,23,16,24,22,23,26,21],cream.b,1,3);
  stroke(s,[9,26,15,27,21,26],gold.lt,1,3);
  for(const [x,y,r] of [[10,12,5],[17,8,5],[21,13,6],[13,13,6]]) bulb(s,x,y,r,r-1,cream,4);
  for(const [x,y] of [[7,11],[11,10],[12,13],[15,6],[18,7],[22,11],[23,15],[16,16]]) {
    s.line(x-1,y,x+1,y-1,cream.hi,5,shine);
  }
  leaf(s,12,17,4,7,2.4,leafGreen,6);
  leaf(s,11,18,7,4,2,spring,6);
  for(const x of [14,18,22]) {
    bulb(s,x,14,2.4,4.2,red,7,0,-2);
    s.line(x,11,x-1,14,orange.lt,7);
  }
  s.rect(6,18,2,2,ice.hi,8,shine);
};

// 相同的釉、叶脉、金属和食材沿用原料的材质。图签与掉落共用这一套原画。
const kit = { bulb, leaf, glaze, spot, servingBowl, crag, wheel, shard, blossom, iron, cobalt, red, peach,
  mint, copper, orange, cream, berry, maize, grape, garlic, frost, spring, petal, earth, indigo, leafGreen, plum };
Object.assign(painters, apothecaryIcons(kit), banquetIcons(kit), curioIcons(kit));

export function registerProduceArt(bank) {
  if (!bank?.items || typeof document === 'undefined') return;
  const upgrades = new Map();
  for (const [id, paint] of Object.entries(painters)) {
    const old = bank.items[id];
    if (old?.hdScale === 2 && old.width === 32 && old.height === 32) continue;
    const sprite = art(32, 32, paint, 'icon32');
    sprite.isHarvestIcon = true;
    if (old?.width === 16 && old.height === 16) upgrades.set(old, sprite);
    bank.items[id] = sprite;
  }
  for(const [id,item] of Object.entries(ITEMS)) {
    if(!item.crop || !CROPS[item.crop] || bank.items[id]?.hdScale===2) continue;
    const crop=CROPS[item.crop], source=bank.items[crop.yieldItem||crop.id];
    if(source?.width!==32||source.height!==32) continue;
    const stamp=source._rgba||source.getContext?.('2d')?.getImageData?.(0,0,32,32)?.data;
    if(!stamp?.length) continue;
    const sprite=art(32,32,s=>seedPacket(s,crop,stamp),'icon32');
    sprite.isHarvestIcon=true;
    if (bank.items[id]?.width === 16 && bank.items[id].height === 16) upgrades.set(bank.items[id],sprite);
    bank.items[id]=sprite;
  }
  // 旧存档的同物异名共享原画引用，只替换指向本次低清原件的别名。
  if (upgrades.size) for (const [id, sprite] of Object.entries(bank.items)) {
    if (!Object.hasOwn(ITEMS,id) && upgrades.has(sprite)) bank.items[id] = upgrades.get(sprite);
  }
  // 已有的灵芝、灵矿、灵石保留原始绘制，在地面同样直接显示透明剪影。
  for (const id of ['lingzhi', 'spirit_ore', 'spirit_stone']) {
    const sprite = bank.items[id];
    if (sprite?.hdScale === 2 && !Object.isFrozen(sprite)) sprite.isHarvestIcon = true;
  }
}
