// 近轨实景。铁镍岩、铜壳、灵晶与虚空结晶共用矿物标色，石皮采用不同剖面。
import { MAT, ramp, createSurface } from './pixelKernel.js';
import { registerFrontArt } from './spaceFrontArt.js';
import { registerFleetArt } from './spaceFleetArt.js';
import { art, box, face, stroke, gem, metal, noiseSource, ink, stone, ice, gold, bronze, jade, crystal } from './pixelCraft.js';

const slate = ramp('#59667b'), dusk = ramp('#394760'), blue = ramp('#357099');
const teal = ramp('#258a91'), chalk = ramp('#c8dccf'), violet = ramp('#ac65cf');
const oreTypes = {
  iron: [slate, chalk, 321], copper: [ramp('#946252'), ramp('#ec9151'), 417],
  spirit: [ramp('#306881'), crystal, 165], void: [ramp('#53446e'), violet, 591],
};
const cache = new Map();

function geode(kind) {
  const [p, ore, seed] = oreTypes[kind];
  const rand = noiseSource(seed);
  return art(120, 120, s => {
    // 不同块面共享径向接缝，亮面向左上，保留腹侧暗色冷反光。
    const outer = [], inside = [];
    const count = 16;
    for (let i = 0; i < count; i++) {
      const a = i * Math.PI * 2 / count;
      const r = i === 4 ? 54 : 43 + rand() * 11;
      const u = 25 + rand() * 12;
      outer.push([60 + Math.round(Math.cos(a) * r), 60 + Math.round(Math.sin(a) * r)]);
      inside.push([50 + Math.round(Math.cos(a) * u), 50 + Math.round(Math.sin(a) * u)]);
    }
    face(s, outer.flat(), p.dk);
    for (let i = 0; i < count; i++) {
      const b = (i + 1) % count;
      const a = (i + 0.5) * Math.PI * 2 / count;
      const key = -0.6 * Math.cos(a) - 0.7 * Math.sin(a);
      face(s, [...outer[i], ...outer[b], ...inside[b], ...inside[i]], key > 0.72 ? p.lt : key > 0 ? p.b : key > -0.62 ? p.md : p.dk);
      face(s, [...outer[b], ...inside[b], ...inside[i]], key > 0.8 ? p.hi : key > 0.14 ? p.lt : key > -0.25 ? p.b : p.md);
    }
    face(s, inside.flat(), p.b);
    face(s, [22, 46, 48, 27, 81, 38, 87, 57, 49, 85, 35, 66], p.md);
    face(s, [23, 42, 49, 25, 68, 35, 43, 40, 31, 56], p.lt);
    for (let k = 0; k < 20; k++) {
      const a = rand() * Math.PI * 2, r = 27 + rand() * 12;
      const x = 56 + Math.round(Math.cos(a) * r), y = 58 + Math.round(Math.sin(a) * r);
      const w = 2 + Math.floor(rand() * 5);
      const high = x + y < 96;
      s.disc(x, y, w, w - 1, high ? p.hi : p.b, 2);
      s.disc(x - 1, y - 1, w, w - 1, high ? p.b : p.md, 2);
      s.disc(x - 1, y - 2, w - 1, w - 2, high ? p.md : p.dk, 2);
    }
    stroke(s, [27, 79, 40, 61, 51, 64, 62, 46, 71, 48, 90, 29], p.dk, 10, 3);
    stroke(s, [27, 79, 40, 61, 51, 64, 62, 46, 71, 48, 90, 29], ore.b, 6, 3, MAT.CRYSTAL);
    for (const [x, y, w] of [[41, 68, 7], [72, 48, 11], [55, 56, 12], [82, 66, 4], [29, 54, 4]]) {
      const h = kind === 'iron' ? w : kind === 'copper' ? w * 1.35 : w * 2;
      face(s, [x - w, y - 2, x - 4, y - h, x + 3, y - h - 3, x + w, y - 4, x + w - 4, y + w, x - w, y + 5], ore.md, 4, MAT.CRYSTAL);
      face(s, [x - w, y - 2, x - 4, y - h, x + 3, y - h - 3, x + 2, y + 3, x - w, y + 5], ore.b, 4, MAT.CRYSTAL);
      face(s, [x - w, y - 2, x - 4, y - h, x + 3, y - h - 3, x - 1, y - 3], ore.lt, 4, MAT.CRYSTAL);
      s.line(x - w, y - 1, x - 4, y - h, ore.hi, 4, MAT.SPARKLE, 2);
    }
  });
}

function harbor() {
  // 八段封闭环与四座伸缩机库，内环的飞檐和金色多层塔冠承接地面建筑。
  return art(608, 608, s => {
    const arm = (a, pts, col, part) => {
      const u = Math.cos(a), v = Math.sin(a);
      const xy = [];
      for (let i = 0; i < pts.length; i += 2) {
        xy.push(Math.round(304 + pts[i] * u - pts[i + 1] * v), Math.round(304 + pts[i] * v + pts[i + 1] * u));
      }
      face(s, xy, col, part, metal);
    };
    for (let i = 0; i < 8; i++) {
      const a = Math.PI * i / 4, even = i % 2 === 0;
      for (const [w, col] of [[even ? 36 : 17, ink.dk], [even ? 31 : 13, blue.b], [even ? 26 : 8, dusk.b]]) {
        arm(a, [42, -w, 249, -w, 249, w, 42, w], col, 1);
      }
      if (even) {
        for (const r of [94, 124, 154, 184]) {
          arm(a, [r, -29, r + 13, -29, r + 20, 28, r + 7, 28], blue.md, 2);
          arm(a, [r, -29, r + 5, -29, r + 12, 28, r + 7, 28], slate.lt, 2);
        }
      }
      arm(a, [65, -4, 261, -4, 261, 4, 65, 4], ink.md, 3);
      for (let r = 100; r < 219; r += 17) arm(a, [r, -2, r + 8, -2, r + 8, 2, r, 2], ice.hi, 4);
    }
    for (let i = 0; i < 8; i++) {
      const a = Math.PI * (i + 0.5) / 4;
      for (const [r, inset, col] of [[258, 206, ink.dk], [254, 208, gold.md], [249, 211, slate.b], [245, 213, blue.md], [237, 218, dusk.dk]]) {
        const w = r * 0.415, m = inset * 0.415;
        arm(a, [r, -w, r, w, inset, m, inset, -m], col, 5);
      }
      for (let k = -9; k <= 9; k++) {
        const edge = k * 9;
        arm(a, [228, edge, 233, edge, 233, edge + 6, 228, edge + 6], k % 3 ? ice.lt : gold.hi, 6);
        arm(a, [218, edge, 221, edge, 221, edge + 6, 218, edge + 6], teal.b, 6);
      }
      for (const sign of [-1, 1]) {
        const v = sign * 45;
        arm(a, [210, v - 12, 252, v - 10, 252, v + 10, 210, v + 12], blue.b, 6);
        arm(a, [210, v - 7, 252, v - 5, 252, v + 5, 210, v + 7], gold.b, 6);
      }
    }
    for (let i = 0; i < 8; i++) {
      const a = Math.PI * i / 4;
      const x = 304 + Math.round(Math.cos(a) * 266);
      const y = 304 + Math.round(Math.sin(a) * 266);
      const p = i % 2 ? bronze : teal;
      for (const [r, c] of [[31, ink.dk], [28, stone.b], [24, blue.dk], [18, p.b], [14, p.md]]) {
        s.disc(x - Math.floor((31 - r) / 6), y - Math.floor((31 - r) / 5), r, r, c, 7, metal);
      }
      gem(s, x - 4, y - 6, 10, i % 2 ? gold : crystal, 8, false);
      if (i % 2) continue;
      for (const side of [-1, 1]) {
        const d = side * 40;
        arm(a, [206, d, 266, d, 266, d + 28 * side, 206, d + 28 * side], slate.lt, 8);
        for (let b = 209; b < 263; b += 9) {
          arm(a, [b, d + 2 * side, b + 7, d + 2 * side, b + 7, d + 26 * side, b, d + 26 * side], blue.b, 8);
          arm(a, [b, d + 3 * side, b + 5, d + 3 * side, b + 5, d + 11 * side, b, d + 11 * side], teal.b, 8);
        }
      }
    }
    for (const [x, y, r, c] of [[304, 306, 101, ink.dk], [304, 300, 98, slate.b], [304, 298, 94, bronze.b],
      [304, 298, 90, ink.md], [304, 295, 76, teal.b], [304, 293, 70, slate.md], [304, 289, 66, blue.b]]) {
      s.disc(x, y, r, r, c, 9, metal);
    }
    for (let i = 0; i < 48; i++) {
      const a = Math.PI * i / 24;
      arm(a, [79, -3, 86, -3, 86, 3, 79, 3], i % 3 ? crystal.lt : gold.lt, 10);
    }
    for (let j = 0; j < 3; j++) {
      const r = 63 - j * 12, y = 334 - j * 33;
      box(s, 314 - r, y - 7, r * 2 - 20, 25, bronze, 11, metal);
      for (let u = 318 - r; u < 295 + r; u += 9) box(s, u, y - 4, 6, 14, j === 2 ? ice : gold, 11);
      face(s, [300 - r, y - 10, 304, y - 42, 308 + r, y - 10, 304, y + 1], blue.dk, 12);
      for (let k = -r; k < r; k += 5) {
        s.line(304 + Math.round(k / 4), y - 37, 304 + k, y - 6 - Math.round(k * k / r / 10), k < 0 ? jade.b : teal.md, 12, metal, 4);
      }
      stroke(s, [299 - r, y - 19, 312 - r, y - 9, 304, y - 4, 296 + r, y - 9, 309 + r, y - 19], gold.lt, 3, 13, metal);
    }
    gem(s, 304, 228, 11, gold, 14, false);
  });
}

// 深空作业设施。所有结构按两倍世界像素铸造，灯条按轨道本地光照直接显示。
const rust = ramp('#ba6537'), cloud = ramp('#99b4bf');
const panel = (s,x,y,w,h,p=slate,part=1) => box(s,x,y,w,h,p,part,metal,Math.min(3,Math.floor(h/3)));
function strut(s,path,p=slate,w=7,part=1) {
  stroke(s,path,ink.dk,w+4,part,metal);
  stroke(s,path,p.md,w,part,metal);
  const top=path.map(v=>v-1);
  stroke(s,top,p.b,w-2,part,metal);
  stroke(s,top,p.lt,1,part,metal);
}
function port(s,x,y,r,p,part=2) {
  for (const [offset,dr,c] of [[0,0,ink.dk],[-1,2,p.md],[-2,3,p.b],[-2,5,ink.b]]) {
    s.disc(x+offset,y+offset,r-dr,r-dr,c,part,metal);
  }
  gem(s,x-2,y-2,r-5,p,part,false);
}
function veinRig() {
  return art(260,196,s=>{
    const rim=[31,123,36,65,75,47,92,32,159,26,218,73,236,122,201,154,147,181,74,169];
    face(s,rim,ink.dk);
    face(s,[33,121,39,67,101,48,172,62,201,101,186,152,142,167,76,166],stone.md);
    face(s,[39,67,75,47,90,56,56,100,34,110],stone.lt);
    face(s,[62,133,141,98,185,134,120,152,75,160],slate.b);
    face(s,[173,56,212,76,223,115,189,108],stone.b);
    for (const [x,y,w] of [[49,127,9],[66,146,11],[118,156,7],[169,139,10],[184,83,11],[71,70,7]]) {
      gem(s,x,y,w,violet,1,false);
    }
    for (const [x,y,side] of [[33,28,-1],[229,28,1],[33,153,-1],[229,153,1]]) {
      const dy=y<80?1:-1;
      strut(s,[129,92,x-43*side,y+23*dy,x,y],gold,18,2);
      strut(s,[x,y,x-30*side,y+40*dy,x-57*side,y+41*dy],slate,7,3);
      panel(s,x-18,y-13,36,26,rust,3);
      panel(s,x-16,y-10,32,17,ink,3);
      for(let j=-10;j<=10;j+=5) stroke(s,[x+j-2,y+3,x+j+2,y-7],gold.b,3,4,metal);
      panel(s,x-8,y-20,16,8,slate,4);
    }
    for (const side of [-1,1]) {
      const x=130+side*79;
      panel(s,x-18,61,36,63,dusk,4);
      panel(s,x-15,64,30,56,rust,4);
      panel(s,x-9,69,18,43,ink,5);
      for (let i=0;i<6;i++) panel(s,x-6,71+i*7,12,5,i<3?gold:bronze,5);
      for (const y of [57,125]) port(s,x,y,10,gold,6);
    }
    for(const [r,c] of [[64,ink.dk],[60,bronze.md],[56,slate.b],[52,ink.b],[49,ink.dk]]) {
      s.disc(130,92,r,r,c,7,metal);
    }
    for(let i=0;i<20;i++) {
      const a=i*Math.PI/10;
      const x=128+Math.round(Math.cos(a)*55), y=90+Math.round(Math.sin(a)*55);
      panel(s,x-3,y-3,7,7,i%5===0?ice:gold,8);
    }
    panel(s,97,16,66,29,slate,9);
    panel(s,101,18,57,19,ink,10);
    for(let i=0;i<6;i++) panel(s,104+9*i,20,7,13,i<4?jade:gold,10);
    panel(s,109,154,42,29,dusk,9);
    panel(s,101,173,58,16,bronze,10);
    for(let k=0;k<5;k++) panel(s,106+10*k,176,8,8,jade,11);
    panel(s,99,138,62,21,dusk,9);
    panel(s,104,141,51,15,gold,10);
    for(let k=0;k<4;k++) stroke(s,[109+11*k,151,114+11*k,144],ink.b,5,10,metal);
  });
}

function drillRotor() {
  return art(96,96,s=>{
    for (let i=0;i<8;i++) {
      const a=i*Math.PI/4, c=Math.cos(a), v=Math.sin(a);
      const arm=(coords,p)=>{
        const pts=[];
        for(let j=0;j<coords.length;j+=2) {
          pts.push(48+Math.round(coords[j]*c-coords[j+1]*v),48+Math.round(coords[j]*v+coords[j+1]*c));
        }
        face(s,pts,p,2,metal);
      };
      arm([8,-4,32,-14,44,-9,41,4,31,11,16,3],rust.md);
      arm([11,-5,34,-12,43,-8,37,-1,21,3],gold.b);
      arm([21,-7,34,-12,41,-9,37,-6,25,-3],gold.lt);
    }
    port(s,48,48,21,bronze,3);
    port(s,47,47,13,ice,4);
  });
}

function powerPod() {
  return art(172,100,s=>{
    for(const y of [18,78]) {
      strut(s,[14,y+1,28,y+3,41,y+8,120,y+8,144,y],slate,8,1);
      strut(s,[106,49,141,y,158,y],rust,6,1);
    }
    panel(s,18,27,136,57,slate,2);
    panel(s,32,21,115,52,dusk,2);
    panel(s,48,24,79,48,ink,2);
    for(let i=0;i<7;i++) {
      const x=50+i*10;
      panel(s,x,27,9,42,blue,3);
      panel(s,x+1,30,6,27,crystal,3);
      s.rect(x+1,33,6,5,ice.hi,3,MAT.SPARKLE);
    }
    for(const x of [22,39,70,99,123,139]) {
      const h=x===70||x===99?55:66, y=h===55?21:16;
      panel(s,x,y,11,h,slate,4);
      panel(s,x+1,y+2,8,12,cloud,4);
      panel(s,x+1,y+h-13,8,8,bronze,4);
      if(h>55) panel(s,x+2,y+19,6,29,rust,4);
    }
    for (const x of [10,151]) {
      panel(s,x,32,14,40,cloud,5);
      port(s,x+6,50,10,ice,5);
    }
    panel(s,37,69,93,12,slate,6);
    for(let i=0;i<7;i++) panel(s,42+i*12,72,8,5,i===2||i===3?jade:bronze,7);
    for (const x of [28,121]) {
      panel(s,x,8,23,13,gold,7);
      panel(s,x,78,23,13,gold,7);
    }
  });
}

function freightGate() {
  return art(280,190,s=>{
    for (const dir of [-1,1]) {
      const y=95+dir*60;
      strut(s,[56,95,87,y,146,y,209,y+dir*15,247,y+dir*15],teal,14,1);
      strut(s,[48,95,73,y-dir*13,168,y-dir*13,216,y+dir*2,255,y+dir*2],cloud,10,2);
      panel(s,118,y-14,42,29,teal,2);
      panel(s,115,y+dir*22-7,50,15,cloud,3);
      for (let k=0;k<4;k++) panel(s,119+11*k,y+dir*22-5,8,9,teal,4);
      panel(s,84,y-9,85,18,slate,3);
      for(let i=0;i<6;i++) panel(s,88+i*13,y-6,10,12,i<4?jade:teal,3);
      panel(s,194,y-12,66,25,blue,3);
      panel(s,205,y-8,51,16,ink,4);
      for(let i=0;i<4;i++) {
        const x=216+i*10;
        stroke(s,[x,y-5,x-5,y,x,y+5],jade.lt,3,4,metal);
      }
      port(s,196,y,13,crystal,5);
    }
    panel(s,20,38,42,111,dusk,4);
    for(const y of [40,83,126]) {
      panel(s,10,y,48,21,slate,4);
      panel(s,13,y+2,42,11,cloud,5);
      panel(s,16,y+3,15,6,jade,5);
    }
    panel(s,53,48,34,97,blue,6);
    panel(s,63,58,22,74,ink,7);
    for(let i=0;i<9;i++) panel(s,65,62+i*7,17,5,i===4?gold:teal,8);
    for(const y of [49,139]) port(s,57,y,16,bronze,8);
    port(s,46,94,21,crystal,9);
    port(s,45,93,13,jade,10);
  });
}

function freighter() {
  return art(232,118,s=>{
    for (const y of [23,81]) {
      panel(s,20,y-7,51,31,dusk,1);
      panel(s,10,y-4,23,27,slate,2);
      panel(s,7,y,10,19,teal,2);
      s.rect(7,y+3,4,11,ice.hi,2,MAT.SPARKLE);
      panel(s,26,y-4,36,17,blue,3);
      for(let i=0;i<4;i++) panel(s,28+i*7,y-2,5,11,teal,3);
    }
    face(s,[26,32,54,16,171,16,203,35,226,58,209,84,179,98,59,99,24,83],ink.dk,3,metal);
    face(s,[27,33,58,18,169,18,196,35,222,58,191,83,61,89,30,76],slate.b,3,metal);
    for(const y of [16,84]) {
      panel(s,51,y,130,15,dusk,4);
      panel(s,54,y+1,115,8,cloud,4);
      for(let j=0;j<4;j++) panel(s,62+j*29,y+1,13,6,rust,4);
    }
    for (let i=0;i<4;i++) {
      const x=60+i*28,p=i===2?teal:i%2?rust:gold;
      panel(s,x,27,27,59,p,5);
      for(let j=0;j<4;j++) panel(s,x+3+j*5,32,4,47,p,6);
      panel(s,x+1,30,23,5,cloud,7);
      panel(s,x+1,70,23,7,slate,7);
      panel(s,x+6,60,12,7,ink,7);
      s.rect(x+8,61,5,2,ice.b,8,metal);
    }
    face(s,[174,16,196,28,224,52,218,63,185,80,169,72,169,29],cloud.b,8,metal);
    face(s,[174,17,198,32,215,46,190,42,170,49],chalk.b,8,metal);
    face(s,[190,39,209,45,217,54,193,64,182,57],ink.b,9,metal);
    face(s,[190,41,207,47,214,53,195,56,184,55],teal.b,10,metal);
    stroke(s,[189,43,206,48,211,52],jade.lt,3,10,metal);
    stroke(s,[175,69,185,76,214,62],bronze.b,4,10,metal);
    panel(s,33,22,25,65,cloud,8);
    panel(s,30,29,23,45,slate,9);
    port(s,42,51,16,teal,10);
    for (const y of [9,91]) panel(s,64,y,40,13,cloud,10);
    panel(s,92,94,48,17,dusk,10);
    panel(s,96,97,40,11,cloud,10);
    for(let k=0;k<4;k++) panel(s,101+8*k,97,5,8,teal,11);
    panel(s,42,6,6,22,bronze,11);
    gem(s,44,6,4,jade,11,false);
  });
}

function magneticMine() {
  return art(92,92,s=>{
    for (let i=0;i<8;i++) {
      const a=i*Math.PI/4, c=Math.cos(a), v=Math.sin(a);
      const x=46+Math.round(c*33),y=46+Math.round(v*33);
      strut(s,[46,46,x,y],slate,8,1);
      port(s,x,y,9,rust,2);
      gem(s,x-1,y-1,4,gold,3,false);
    }
    port(s,46,46,27,slate,4);
    const heart=ramp('#e33d50');
    port(s,45,45,20,heart,5);
    for (const [a,b] of [[35,33],[56,33],[35,58],[56,58]]) panel(s,a,b,3,5,gold,6);
    panel(s,42,35,6,14,chalk,7);
    panel(s,42,51,6,5,gold,7);
  });
}

const fieldBuilders={drill:veinRig,rotor:drillRotor,pod:powerPod,gate:freightGate,freighter,mine:magneticMine};

export function orbitSprite(id) {
  if (!cache.has(id)) cache.set(id,Object.hasOwn(fieldBuilders,id)?fieldBuilders[id]():id==='harbor'?harbor():geode(id));
  return cache.get(id);
}

export function registerOrbitArt(bank) {
  if (!bank.shipModules) return;
  registerFrontArt(bank);
  registerFleetArt(bank);
  for (const id of ['harbor', ...Object.keys(oreTypes), ...Object.keys(fieldBuilders)]) bank.shipModules['orbit_' + id] = orbitSprite(id);
}

// 像素天空与天体均在首次进入对应航区时绘制一次。星点由战斗层另行推进。
const skies = {
  asteroid_belt: { id: 37, tint: [86, 49, 42], sun: [240, 151, 84], x: 0.87, y: 0.24, r: 0.23, ring: true },
  derelict_graveyard: { id: 18, tint: [41, 54, 89], sun: [118, 177, 233], x: 0.14, y: 0.78, r: 0.38, eclipse: true },
  trade_starport: { id: 25, tint: [19, 60, 71], sun: [113, 220, 213], x: 0.29, y: 1.38, r: 0.95, sea: true },
  blockade_fleet: { id: 42, tint: [76, 30, 58], sun: [235, 120, 127], x: 0.87, y: 0.72, r: 0.31, burning: true },
};

function field(random) {
  const grid = Float32Array.from({ length: 256 * 256 }, random);
  return (x, y) => {
    const a = Math.floor(x), b = Math.floor(y), u = x - a, v = y - b;
    const i = (a & 255) + (b & 255) * 256;
    const t = u * u * (3 - 2 * u), k = v * v * (3 - 2 * v);
    return (grid[i] * (1 - t) + grid[(i + 1) & 65535] * t) * (1 - k) +
      (grid[(i + 256) & 65535] * (1 - t) + grid[(i + 257) & 65535] * t) * k;
  };
}
const clip = v => Math.max(0, Math.min(255, Math.round(v)));
const rgb = (a, b, c) => (clip(a) | (clip(b) << 8) | (clip(c) << 16) | 0xff000000) >>> 0;

function makeSky(def) {
  const rng = noiseSource(def.id * 503), noise = field(rng);
  const w = 512, h = 320, sky = createSurface(w, h), tint = def.tint;
  for (let y = 0; y < h; ++y) {
    for (let x = 0; x < w; ++x) {
      const n1 = noise(x / 82, y / 60);
      const n2 = noise(x / 19 + n1 * 6, y / 22 - n1);
      const n3 = noise(x / 6 + n2, y / 7);
      const center = h * 0.4 + (x - 222) * (def.eclipse ? 0.48 : -0.32) + 60 * n1;
      const near = Math.max(0, 1 - Math.abs(y - center) / 140);
      const fog = Math.round((n1 * 0.48 + n2 * 0.32 + n3 * 0.2) * near * near * 21) / 22;
      const dust = rng() * 1.8;
      sky.px(x, y, rgb(6 + tint[0] * fog + dust, 11 + tint[1] * fog + dust, 25 + tint[2] * fog + n1 * 7 + dust));
    }
  }
  for (let k = 0; k < 970; k++) {
    const x = Math.floor(rng() * w), y = Math.floor(rng() * h);
    const v = rng() * 89 + 33;
    sky.px(x, y, rgb(v, v * 1.15, v * 1.5));
    if (k % 71 === 0) {
      sky.line(x - 2, y, x + 2, y, '#355174');
      sky.line(x, y - 2, x, y + 2, '#475b85');
      sky.px(x, y, '#fff3d6');
    }
  }
  return sky.toCanvas();
}

function makePlanet(def) {
  const rng = noiseSource(def.id * 71), noise = field(rng);
  const r = def.sea ? 230 : 116, extent = def.ring ? 242 : r + 34;
  const dim = extent * 2, art = createSurface(dim, dim), sun = def.sun;
  if (def.ring) {
    for (let k = 0; k < 11000; k++) {
      const angle = rng() * Math.PI * 2, u = rng();
      if (u > 0.7 && u < 0.78) continue;
      const d = r * (1.25 + u * 0.74);
      const x = d * Math.cos(angle), y = d * Math.sin(angle) * 0.27;
      const lum = (0.24 + rng() * 0.58) * (u > 0.82 ? 0.6 : 1);
      art.px(Math.round(extent + x * 0.93 + y * 0.36), Math.round(extent - x * 0.36 + y * 0.93),
        rgb(sun[0] * lum, sun[1] * lum, sun[2] * lum));
    }
  }
  for (let py = -r - 24; py <= r + 24; py++) {
    for (let px = -r - 24; px <= r + 24; px++) {
      const x = px / r, y = py / r, rho = Math.sqrt(x * x + y * y);
      const z = Math.sqrt(Math.max(0, 1 - rho * rho));
      const dir = -x * 0.60 - y * 0.70 + z * (def.eclipse ? -1.15 : 0.13);
      const a = Math.max(0, Math.min(1, dir));
      if (rho > 1) {
        const lum = Math.exp(-0.23 * (rho - 1) * r) * (0.2 + a * 0.8);
        if (lum > 0.05) art.px(px + extent, py + extent, rgb(...sun) & 0xffffff | (clip(180 * lum) << 24));
        continue;
      }
      const u = x * 0.89 + y * 0.44 + 1, v = y * 0.89 - x * 0.44 + 1;
      const land = noise(u * 5, v * 6) * 0.6 + noise(u * 12 + z, v * 13) * 0.25 + noise(x * 38, y * 36) * 0.15;
      const haze = noise(u * 8, v * 19 + land * 3);
      const surf = def.ring ? 0.53 + 0.15 * Math.cos((y + 1 + x * 0.12 + z * 0.08 + haze * 0.016) * 36) + 0.26 * land : land;
      const rim = Math.pow(1 - z, 3);
      const lit = Math.floor((a * (0.6 + surf * 0.5) + rim * 0.45) * 11) / 11;
      const north = def.sea && land > 0.51;
      const cloud = Math.max(0, haze - 0.73) * (def.sea ? 2.1 : 0.64) * a;
      let cr = 10 + sun[0] * lit * (north ? 0.62 : 0.92) + cloud * 155;
      let cg = 16 + sun[1] * lit * (north ? 0.81 : 0.64) + cloud * 164;
      let cb = 39 + sun[2] * lit * (north ? 0.58 : 0.89) + cloud * 160;
      if (def.burning && Math.abs(land - 0.56) < 0.01) { cr += 132; cg += 48; cb += 8; }
      if (north && dir < 0.45 && land < 0.54 && rng() < 0.22) { cr += 160; cg += 113; cb += 10; }
      if (rho > 0.986 && dir > 0) { cr += 106; cg += 122; cb += 118; }
      art.px(px + extent, py + extent, rgb(cr, cg, cb));
    }
  }
  return art.toCanvas();
}

export function renderOrbitSky(ctx, width, height, sb) {
  const d = skies[sb.spaceZoneId];
  if (!d) return false;
  d.sky ??= makeSky(d);
  d.globe ??= makePlanet(d);
  const dx = sb.camera.x - 1700, dy = sb.camera.y - 1100;
  const k = Math.max((width + 100) / d.sky.width, (height + 100) / d.sky.height);
  const w = Math.ceil(k * d.sky.width), h = Math.ceil(k * d.sky.height);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(d.sky, Math.round((width - w) / 2 - dx * 0.023), Math.round((height - h) / 2 - dy * 0.023), w, h);
  const half = Math.round(height * d.r * (d.ring ? 242 / 116 : d.sea ? 264 / 230 : 150 / 116));
  ctx.globalAlpha = 0.72;
  ctx.drawImage(d.globe, Math.round(width * d.x - half - dx * 0.069), Math.round(height * d.y - half - dy * 0.069), half * 2, half * 2);
  ctx.restore();
  return true;
}
