// 六城战场装置与归属旗。以相同地脚定位，机关状态由战局覆写。
import { art, face, box, stroke, gem, rivet, bronze, jade, gold, stone, timber, ink, ice, ember, crystal, metal } from './pixelCraft.js';
import { MAT, ramp } from './pixelKernel.js';

const plum = ramp('#944dbc'), red = ramp('#b53430');
const spoke = (x,y,r,i) => [Math.round(x + r * Math.cos(i * Math.PI / 4)), Math.round(y + r * Math.sin(i * Math.PI / 4))];
function octagon(s, x, y, r, p, part, thick) {
  const pts = [];
  for (let n = 0; n < 9; n++) pts.push(...spoke(x, y, r, n + 0.5));
  stroke(s, pts, p.dk, thick + 2, part, metal);
  stroke(s, pts, p.b, thick, part, metal);
  stroke(s, pts.slice(8, 16), p.lt, 2, part, metal);
  stroke(s, pts.slice(10, 14), p.hi, 1, part, metal);
}

// 上窄下宽的榫座，上表面占三像素。所有器械落在同一地脚，避免高低跳动。
function plinth(s, trim = jade) {
  face(s, [6,69,14,60,48,60,58,68,58,73,8,73], stone.dk, 1);
  box(s, 9,65,46,7, stone, 1);
  box(s, 12,60,40,7, bronze, 2, metal);
  box(s, 16,55,32,7, stone, 3);
  for (const x of [14,44]) {
    box(s, x,58,6,10, trim, 4, metal);
    rivet(s, x + 2,63,gold,4);
  }
  stroke(s, [21,64,31,64,34,66,42,66], bronze.dk, 1, 2);
}
function wheel(s) {
  plinth(s, jade);
  for (const x of [17,42]) box(s, x,36,6,23,timber,5);
  for (let i = 0; i < 8; i++) {
    const [x,y] = spoke(32,33,23,i);
    stroke(s,[32,33,x,y],timber.md,5,6);
    stroke(s,[31,32,x-1,y-1],bronze.lt,2,6,metal);
    box(s,x-4,y-4,9,9,jade,7,metal);
    rivet(s,x,y,gold,7);
  }
  octagon(s,32,33,20,bronze,8,4);
  octagon(s,32,33,11,timber,9,3);
  gem(s,32,33,9,gold,10,false);
  gem(s,32,33,6,jade,11,false);
  for (const x of [5,9,48,53]) {
    const y = 63 - (x % 5);
    stroke(s,[x,y-5,x+2,y-3,x+3,y],ice.b,2,12);
    s.rect(x,y-5,2,2,ice.hi,12);
  }
}
function sword(s) {
  plinth(s,ice);
  face(s,[14,59,19,48,39,45,51,52,51,60],stone.md,5);
  face(s,[14,58,19,48,39,45,32,53],stone.lt,5);
  stroke(s,[17,55,30,49,34,53,40,52],stone.dk,1,5);
  face(s,[25,23,39,23,36,45,32,52,28,45],ice.md,6,metal);
  face(s,[25,23,32,23,32,51,28,44],ice.hi,6,metal);
  stroke(s,[31,25,31,45],jade.b,2,6,metal);
  box(s,29,5,6,17,jade,7);
  for (let y = 9; y < 20; y += 4) stroke(s,[29,y,33,y-2],gold.lt,1,7,metal);
  gem(s,32,7,5,gold,8,false);
  face(s,[11,16,21,19,31,17,45,20,54,16,49,24,41,25,32,28,19,24],bronze.md,9,metal);
  stroke(s,[12,17,19,20,31,18,45,21,53,17],gold.lt,3,9,metal);
  gem(s,32,22,6,gold,10,false);
  gem(s,32,22,4,jade,11,false);
  stroke(s,[45,23,46,29,51,33,49,43],red.b,3,12);
  stroke(s,[45,23,46,29,51,33],ember.lt,1,12);
  box(s,47,34,6,4,gold,13,metal);
}
function coil(s) {
  plinth(s,crystal);
  box(s,24,33,16,24,ink,5);
  for (const x of [10,46]) {
    box(s,x,25,8,33,bronze,6,metal);
    for (const y of [31,37,43]) box(s,x-2,y,12,5,crystal,7,metal);
    gem(s,x+4,21,6,gold,8,false);
    gem(s,x+4,21,4,ice,8,false);
  }
  for (let y=35;y<55;y+=7) box(s,19,y,26,5,bronze,9,metal);
  gem(s,32,21,15,crystal,10,false);
  gem(s,32,20,9,ice,11,false);
  gem(s,32,19,5,plum,12,false);
  stroke(s,[8,17,15,13,17,16,25,12],ice.lt,2,13,MAT.CRYSTAL);
  stroke(s,[41,13,44,17,51,11,52,15,57,16],ice.hi,2,13,MAT.CRYSTAL);
}
function valve(s) {
  plinth(s,ember);
  for (const x of [9,45]) {
    box(s,x,24,10,35,ink,5,metal);
    box(s,x-2,20,14,7,bronze,6,metal);
    box(s,x-2,53,14,7,bronze,6,metal);
    for (let i = 0; i < 3; i++) box(s,x+2+i,14-i*5,5-i,5,stone,7);
  }
  box(s,18,12,28,45,bronze,8,metal);
  box(s,21,16,22,16,ink,9,metal);
  for (let n = 0; n < 5; n++) {
    s.rect(23+n*4,20,2,6,n<3?jade.lt:ember.lt,9);
  }
  stroke(s,[32,29,36,23],gold.hi,2,9);
  box(s,20,30,24,26,ink,9);
  for (let i = 0; i < 4; i++) stroke(s,[32,43,...spoke(32,43,14,i*2+1)], red.lt,4,10,metal);
  octagon(s,32,43,15,red,11,5);
  gem(s,32,43,6,gold,12,false);
  rivet(s,32,43,bronze,13);
}
function censer(s) {
  plinth(s,plum);
  for (const x of [18,40]) box(s,x,44,6,14,gold,5,metal);
  stroke(s,[20,38,6,33,8,24,14,28,12,31],bronze.b,4,6,metal);
  stroke(s,[44,38,58,33,56,24,50,28,52,31],bronze.b,4,6,metal);
  face(s,[11,31,53,31,49,46,42,52,22,52,15,46],plum.md,7,metal);
  face(s,[11,31,32,31,28,49,19,46],plum.b,7,metal);
  box(s,12,30,40,6,gold,8,metal);
  box(s,21,49,22,5,bronze,8,metal);
  gem(s,32,42,7,gold,9,false);
  gem(s,32,42,4,plum,10,false);
  for (const x of [21,43]) rivet(s,x,40,gold,9);
  face(s,[22,30,16,19,24,22,23,9,30,14,37,4,36,17,45,12,42,24,48,21,43,30],plum.lt,11,MAT.CRYSTAL);
  face(s,[26,30,22,23,30,26,31,17,35,23,40,19,37,30],ice.hi,12,MAT.CRYSTAL);
}
function star(s) {
  plinth(s,ice);
  octagon(s,32,32,23,jade,5,3);
  stroke(s,[8,23,25,29,50,46,55,46,52,39],gold.b,3,6,metal);
  for (let i=0;i<4;i++) {
    const [x,y] = spoke(32,32,23,i*2+1);
    gem(s,x,y,4,gold,7,false);
  }
  for (let i = 0; i < 4; i++) {
    const point = n => spoke(32,32,10,i*2+n);
    const tip = spoke(32,32,26,i*2);
    face(s,[32,32,...point(-1),...tip],ice.hi,8,MAT.CRYSTAL);
    face(s,[32,32,...point(1),...tip],ice.b,8,MAT.CRYSTAL);
  }
  gem(s,32,32,10,gold,9,false);
  gem(s,32,32,7,jade,10,false);
  gem(s,32,31,3,ice,11,false);
}
function pennant(s) {
  box(s,9,65,46,8,stone,1);
  box(s,13,61,38,6,bronze,2,metal);
  gem(s,42,62,7,jade,3,false);
  box(s,19,9,7,56,timber,3);
  for (const y of [13,39,49,56]) box(s,18,y,9,5,bronze,4,metal);
  gem(s,22,9,6,gold,5,false);
  face(s,[23,15,36,11,49,14,57,11,53,24,58,35,46,38,36,35,23,40],jade.md,6);
  face(s,[23,15,36,11,40,34,23,40],jade.b,6);
  face(s,[49,14,57,11,53,24,58,35,48,37],jade.b,6);
  stroke(s,[23,15,36,11,49,14,56,12],gold.lt,2,6);
  stroke(s,[24,39,37,34,48,37,57,35],gold.b,2,6);
  gem(s,38,24,8,gold,7,false);
  gem(s,38,23,4,ice,8,false);
  stroke(s,[18,16,12,22,14,36,7,41],red.b,4,9);
  stroke(s,[17,16,11,22,13,36,7,41],gold.lt,1,9);
}
function coffer(s) {
  box(s,7,62,50,9,timber,1);
  box(s,10,37,45,29,timber,2);
  for (let y=44; y<66; y+=6) stroke(s,[11,y,53,y],timber.md,1,2);
  for (const x of [14,45]) box(s,x,38,6,30,bronze,3,metal);
  box(s,7,31,50,12,jade,4,metal);
  for (const x of [10,49]) for (const y of [34,39,65]) rivet(s,x,y,gold,5);
  box(s,23,36,18,16,gold,6,metal);
  gem(s,32,44,6,jade,7,false);
  box(s,18,17,29,14,timber,8);
  box(s,23,12,18,6,bronze,9,metal);
  for (let i = 0; i < 4; i++) box(s,20+i*6,18,5,12,i<2?ice:gold,10);
}
export function registerSiegeArt(bank) {
  if (!bank.props) return;
  for (const [key, paint] of Object.entries({wheel, sword, coil, valve, censer, star, pennant, coffer})) {
    bank.props['siege_' + key] = art(64,80,paint);
  }
}
