// 仓储和物流设施。仓门、栈台、料架与标尺直接显示宗门总仓的储量变化。
import { ramp } from './pixelKernel.js';
import { art, box, face, stroke, gem, rivet, timber, jade, ink, stone, bronze, gold, lacquer, metal, organic } from './pixelCraft.js';
import { roof, roofTiles, terrace } from './courtyardArt.js';

const canvas=ramp('#e0bc7b',{warm:'#fff1b5',cool:'#453144'});
const beam=ramp('#8b4d2b',{warm:'#f4b867',cool:'#341e2b'});
const steel=ramp('#536b77',{warm:'#badfdb',cool:'#1b2030'});
const sail=ramp('#d2c999',{warm:'#fff8cb',cool:'#304660'});
const cord=ramp('#734534');
const sign=ramp('#bf472c');
const teal=ramp('#31767c');
const building=(w,h,paint)=>art(w,h,paint,'building');

function board(s,x,y,w,h,p,k) {
  box(s,x,y,w,h,p,k);
  for(let j=y+3;j<y+h-1;j+=4) {
    s.rect(x+2,j,w-4,1,p.md,k);
    if (j+1<y+h-1) s.rect(x+3,j+1,Math.max(2,Math.floor(w/2)),1,p.lt,k);
  }
}

function crate(s,x,y,k,p=timber) {
  face(s,[x,y,x+4,y-5,x+15,y-5,x+18,y,x+18,y+12,x,y+12],p.dk,k);
  s.rect(x+1,y,15,11,p.b,k);
  face(s,[x,y,x+4,y-5,x+14,y-5,x+16,y],p.lt,k);
  stroke(s,[x+4,y+9,x+12,y+1],p.md,2,k);
  for(const u of [x+2,x+12]) {
    s.rect(u,y,2,11,bronze.md,k,metal);
    s.rect(u,y,1,7,bronze.lt,k,metal);
    s.rect(u,y+1,2,1,bronze.hi,k,metal);
  }
  s.rect(x+1,y,15,1,p.hi,k);
}
function sack(s,x,y,k) {
  s.disc(x,y,8,6,canvas.dk,k,organic);
  s.disc(x-1,y-1,7,5,canvas.b,k,organic);
  s.disc(x-3,y-3,4,2,canvas.lt,k,organic);
  s.rect(x-3,y-9,6,4,canvas.md,k,organic);
  s.rect(x-3,y-9,5,2,canvas.lt,k,organic);
  s.rect(x-3,y-6,7,2,cord.md,k);
  stroke(s,[x+3,y-3,x+5,y,x+4,y+3],canvas.md,1,k);
  s.rect(x-2,y,4,3,sign.b,k);
}
function lantern(s,x,y,k) {
  s.rect(x-1,y-10,2,28,bronze.md,k,metal);
  s.disc(x,y,6,8,sign.dk,k);
  s.disc(x-1,y,5,7,sign.lt,k);
  s.rect(x-2,y-6,3,12,canvas.hi,k);
  s.rect(x-4,y+7,8,2,gold.b,k,metal);
  s.rect(x-4,y-9,8,2,gold.b,k,metal);
  s.rect(x-1,y+11,3,7,sign.b,k);
}

function storehouse(s,tier) {
  terrace(s,64,142,124,28,40,4);
  // 夯土外墙和三开间桁架。
  s.rect(11,54,106,89,ink.dk,6);
  for (const x of [11,89]) {
    board(s,x,72,28,70,beam,7);
    box(s,x+4,78,20,27,steel,8,metal);
    for(let j=0;j<4;j++) s.rect(x+7,81+j*6,13,3,ink.md,8);
    s.rect(x+13,79,2,24,bronze.b,8);
  }
  for(const x of [10,36,84,111]){
    box(s,x,68,8,76,beam,9);
    box(s,x-1,130,10,12,stone,10);
    for(const u of [91,124]) box(s,x-1,u,10,4,bronze,10,metal);
  }
  // 仓内立架与前后两列货箱。
  for(let j=0;j<3;j++) {
    const y=100+j*21;
    for(let i=0;i<2;i++) {
      if ((2-j)*2+i>=tier*2) continue;
      if(i===1 && j%2) sack(s,73,y-6,11+j);
      else crate(s,46+i*19,y-12,11+j,i?timber:beam);
    }
    box(s,43,y,42,4,beam,14+j);
  }
  for(let j=0;j<6;j++) {
    const y=53+j*6;
    board(s,42,y,44,6,teal,18);
  }
  for (const x of [26,101]) {
    box(s,x-8,105,16,24,beam,19);
    for(let i=0;i<4;i++) s.rect(x-5,124-i*5,10,3,i<tier?(tier===4?gold.lt:jade.lt):ink.md,19);
  }
  box(s,8,65,112,10,beam,20);
  for(const x of [13,36,82,105]) {
    box(s,x,62,10,20,bronze,20,metal);
    rivet(s,x+4,77,bronze,21);
  }
  roof(s,64,22,61,43,14,roofTiles.blue,22);
  box(s,42,53,44,22,bronze,24,metal);
  box(s,45,55,38,17,teal,24);
  // 屋脊的米穗纹漆匾。
  for (const d of [-1,1]) {
    stroke(s,[64,69,64+6*d,64,64+9*d,59],gold.b,2,25);
    for(let j=0;j<3;j++)s.disc(64+(4+j*4)*d,66-j*3,2,1,gold.lt,25);
  }
  s.rect(63,58,2,9,gold.hi,25);
  for(const x of [16,111])lantern(s,x,84,26);
  if(tier>=2)crate(s,11,139,27);
  if(tier>=3){sack(s,33,142,28);crate(s,88,139,28,beam);}
  if(tier===4){crate(s,15,125,29,beam);sack(s,106,130,29);sack(s,110,144,30);}
}
function chest(s,tier) {
  // 两道铜箍，削角箱盖和榫接箱板。
  box(s,4,56,56,8,beam,1);
  for (const x of [7,45])box(s,x,60,11,5,steel,2,metal);
  board(s,5,31,54,28,timber,3);
  s.rect(54,32,5,25,beam.md,3);
  face(s,[4,33,4,25,12,11,51,11,59,25,59,33],beam.md,4);
  face(s,[5,27,12,11,50,11,56,27],timber.lt,4);
  for(let j=0;j<3;j++)s.rect(10-j,15+j*5,42+j,2,timber.b,4);
  s.rect(6,28,51,4,timber.b,4);
  s.rect(4,32,55,3,beam.dk,5);
  for(const x of [10,45]) {
    for(const [y,h] of [[26,6],[35,23]])box(s,x,y,7,h,bronze,6,metal);
    const dx=x<20?3:-2;
    stroke(s,[x+3,26,x+dx+3,11],bronze.b,6,6,metal);
    stroke(s,[x+1,26,x+dx+1,11],gold.lt,2,6,metal);
    for(const j of [29,38,54])rivet(s,x+3,j,bronze,7);
  }
  box(s,25,27,14,15,steel,8,metal);
  gem(s,32,34,6,gold,9,false);
  s.rect(31,33,2,5,ink.dk,10);
  box(s,19,44,25,8,ink,10);
  for(let j=0;j<4;j++)s.rect(21+j*5,46,4,3,j<tier?(tier===4?gold.lt:jade.lt):steel.b,10);
}

function hub(s,t) {
  const live=t>=0;
  // 叠层起降台，黄铜悬架拉起两列磁轨。
  box(s,3,76,58,22,steel,1,metal);
  box(s,6,93,52,5,ink,2,metal);
  for(const x of [4,44])box(s,x,91,16,10,steel,3,metal);
  box(s,8,33,47,50,ink,4,metal);
  face(s,[7,35,13,22,50,22,56,35,56,73,48,82,15,82,7,73],steel.b,5,metal);
  box(s,16,30,32,48,teal,6,metal);
  for(let i=0;i<9;i++){
    s.rect(18,33+i*5,28,2,ink.md,6);
    s.rect(18,35+i*5,13,1,steel.b,6);
  }
  for(const d of [-1,1]) {
    const x=32+17*d;
    box(s,x-4,34,8,43,bronze,7,metal);
    s.rect(x-2,35,4,40,ink.b,7);
    for(let i=0;i<6;i++) {
      const y=39+6*i;
      stroke(s,[x-2*d,y,x+1*d,y-2],live&&i===(7-t)%7?jade.hi:steel.lt,2,7);
    }
    box(s,x-9,25,17,11,steel,8,metal);
    box(s,x-5,16,10,13,ink,9,metal);
    box(s,x-4,17,8,8,live?jade:bronze,9,metal);
    if(live) s.rect(x-3,20,6,3,Math.abs(t-3)<=1?jade.hi:jade.lt,9);
    box(s,x-6,71,12,15,steel,10,metal);
    rivet(s,x,76,gold,11);
  }
  const Q=live?jade:steel;
  for(const r of [16,10,5]){
    s.disc(32,55,r,r-3,Q.lt,12,metal);
    s.disc(32,55,r-2,r-4,ink.b,12);
  }
  gem(s,32,55,6,Q,13,false);
  const a=Math.PI*t/4;
  if(live)s.disc(32+Math.round(14*Math.cos(a)),55+Math.round(11*Math.sin(a)),3,2,gold.hi,14);
  for(const x of [24,40])box(s,x-3,29,6,6,Q,14,metal);
  for(let j=0;j<8;j++)s.rect(17+4*j,86,2,6,live && j===t?jade.hi:ink.b,15);
  box(s,29,6,6,24,steel,16,metal);
  gem(s,32,10,6,live?jade:bronze,17,false);
}
function courier(s,f) {
  const rot=f*Math.PI/4;
  // 旋翼两侧反向旋转，铜环保护桨叶。
  for(const d of [-1,1]) {
    const x=30+d*17;
    s.disc(x,15,12,11,ink.dk,1,metal);
    s.disc(x-1,14,11,10,bronze.lt,1,metal);
    s.disc(x,15,10,9,steel.b,1,metal);
    s.disc(x,15,8,7,ink.b,1,metal);
    const dx=Math.round(Math.cos(rot)*8),dy=Math.round(Math.sin(rot)*7)*d;
    stroke(s,[x+dx,15+dy,x-dx,15-dy],jade.lt,3,2,metal);
    rivet(s,x,15,gold,3);
    stroke(s,[x,26,30+d*6,27,30+d*8,32,30+d*12,32],steel.md,3,4,metal);
    stroke(s,[x-1,25,30+d*6,26],steel.lt,2,4,metal);
  }
  box(s,21,10,18,18,teal,5,metal);
  gem(s,30,14,9,bronze,6,false);
  gem(s,30,14,6,jade,6,false);
  box(s,24,22,12,5,ink,7,metal);
  s.rect(26,23,8,2,jade.hi,7);
  s.rect(28,28,4,6,gold.md,8,metal);
  s.rect(27,33,6,2,gold.lt,8,metal);
}
function windmill(s,f) {
  // 石砌门洞、瓦檐和带绞盘的木风架，四片透风帆在主轴上逐格转动。
  const x=54,y=55;
  // A static rear mast and wind pennant keep the silhouette grounded through a full revolution.
  stroke(s,[66,68,67,6],beam.dk,4,1);
  stroke(s,[65,68,66,6],beam.lt,1,1);
  face(s,[68,6,87,10,81,12,86,16,68,13],lacquer.b,1);
  stroke(s,[69,6,84,9],gold.lt,1,1);
  gem(s,67,5,3,gold,2,false);
  box(s,24,125,60,26,stone,1);
  box(s,27,147,54,6,steel,2);
  box(s,28,98,51,42,beam,3);
  board(s,34,101,40,37,timber,4);
  box(s,43,110,21,33,ink,5);
  board(s,45,112,17,31,teal,6);
  for(const u of [116,133])s.rect(45,u,16,3,bronze.b,7,metal);
  rivet(s,56,125,gold,7);
  for(const u of [33,70])box(s,u,93,7,48,beam,8);
  for(let j=0;j<3;j++)box(s,41-j*2,141+j*4,25+j*4,4,stone,9+j);
  for (const d of [-1,1]) {
    const X=x+18*d;
    stroke(s,[X,94,x+9*d,45],ink.dk,9,12);
    stroke(s,[X-1,93,x+9*d-1,45],beam.b,7,12);
    stroke(s,[X-2,93,x+9*d-2,45],beam.lt,2,12);
    stroke(s,[X,94,x-11*d,63],beam.md,6,12);
  }
  roof(s,x,84,33,17,5,roofTiles.glaze,13,false);
  s.disc(x,y+4,19,19,ink.dk,14,metal);
  box(s,x-15,y-12,30,31,bronze,15,metal);
  for (let j=0;j<4;j++) {
    const a=(j/2+f/12)*Math.PI;
    const co=Math.cos(a),si=Math.sin(a);
    const pt=(u,v)=>[x+Math.round(co*u-si*v),y+Math.round(si*u+co*v)];
    const q=16+j;
    const corners=(...vs)=>vs.flatMap(([u,v])=>pt(u,v));
    const p=j%2?sail:canvas;
    face(s,corners([12,-1],[46,-14],[49,5],[23,7]),beam.dk,q);
    face(s,corners([12,-1],[45,-13],[47,4],[23,5]),p.b,q);
    face(s,corners([14,-1],[45,-13],[46,-9],[21,1]),p.lt,q);
    for(let i=0;i<5;i++) {
      const u=22+i*5;
      stroke(s,[...pt(u,5),...pt(u-1,5-Math.round(u*0.36))],p.md,2,q);
      stroke(s,[...pt(u-1,5),...pt(u-2,6-Math.round(u*0.36))],p.hi,1,q);
    }
    stroke(s,corners([7,0],[49,0]),beam.b,4,q);
    stroke(s,corners([7,-1],[49,-1]),bronze.lt,2,q);
    stroke(s,corners([41,-10],[43,4]),j%2?lacquer.b:teal.b,3,q);
    stroke(s,corners([14,0],[45,-13],[48,4]),beam.md,2,q);
    stroke(s,corners([14,-1],[45,-14]),p.hi,1,q);
    for(const u of [18,37,47])rivet(s,...pt(u,0),bronze,q);
  }
  s.disc(x,y,11,11,ink.md,22,metal);
  s.disc(x-1,y-1,10,10,gold.lt,22,metal);
  s.disc(x,y,9,9,bronze.md,22,metal);
  gem(s,x,y,8,jade,23,false);
}

function quarters(s) {
  terrace(s,44,88,76,22,26,3);
  board(s,13,38,63,49,timber,7);
  for(const x of [12,31,54,71]) {
    box(s,x,44,6,45,beam,8);
    box(s,x-1,80,8,9,stone,9);
  }
  for(const x of [18,58]){
    box(s,x,52,12,20,bronze,10);
    s.rect(x+2,54,8,15,canvas.lt,11);
    for(const k of [56,63])s.rect(x+1,k,10,2,timber.md,11);
    s.rect(x+5,53,2,16,timber.md,11);
  }
  box(s,35,54,19,33,ink,12);
  board(s,38,56,14,32,beam,13);
  box(s,38,54,14,11,teal,14);
  rivet(s,48,72,gold,15);
  box(s,9,41,69,8,beam,16);
  roof(s,44,16,41,25,7,roofTiles.glaze,17,false);
  lantern(s,63,51,18);
  // 门侧晒架与草药篮。
  for(const x of [8,25])box(s,x,78,4,17,timber,20);
  box(s,7,76,22,4,timber,21);
  for(const x of [12,19]) {
    s.rect(x,78,6,12,canvas.b,22);
    s.rect(x,78,5,11,x===12?sail.lt:teal.lt,22);
    s.rect(x,86,5,2,x===12?sign.b:teal.b,22);
  }
  s.disc(66,90,9,7,teal.md,23);
  for(let k=0;k<5;k++)s.disc(58+k*4,85-Math.floor(Math.sin(k*.8)*5),3,5,k%2?jade.b:jade.lt,24,organic);
  board(s,56,87,20,9,timber,25);
}
function study(s,frame) {
  for(const x of [10,59])box(s,x,53,10,32,beam,2);
  board(s,11,65,57,13,beam,3);
  for (const x of [17,39]) {
    box(s,x,67,21,8,timber,4);
    rivet(s,x+11,70,gold,5);
  }
  board(s,11,27,58,29,beam,6);
  for(let i=0;i<6;i++){
    const h=[17,15,21,17,18,16][i],X=15+i*5;
    box(s,X,37-h,5,h,[lacquer,teal,canvas][i%3],7+i);
    s.rect(X,41-h,4,2,sail.hi,7+i);
  }
  box(s,8,36,64,5,bronze,14);
  face(s,[4,59,14,42,66,42,75,59,75,67,5,67],beam.dk,15);
  face(s,[4,59,14,42,66,42,75,59],timber.b,15);
  s.rect(5,59,70,3,bronze.lt,15);
  // 摊开的手卷和墨迹。
  face(s,[17,45,51,45,48,58,11,58],sail.lt,17);
  for(let i=0;i<7;i++)s.rect(20+i*4,47,2,i%2?6:9,i===1?sign.b:beam.md,17);
  stroke(s,[19,43,12,58],canvas.b,5,18);
  stroke(s,[17,43,10,58],canvas.hi,2,18);
  stroke(s,[53,44,49,59],sail.b,4,18);
  s.disc(62,55,7,4,ink.b,19);
  s.disc(62,54,5,2,teal.lt,19);
  const X=56,Y=24;
  box(s,X-8,Y+7,17,6,bronze,21,metal);
  for(const [dx,dy,w,h] of [[0,-1,12,12],[0,-1,10,10]])s.disc(X+dx,Y+dy,w,h,w===12?gold.lt:ink.b,22,metal);
  for(let i=0;i<6;i++){
    const a=(i+frame*.25)*Math.PI/3;
    s.disc(X+Math.round(Math.cos(a)*8),Y-1+Math.round(Math.sin(a)*8),1,1,jade.lt,22);
  }
  gem(s,X,Y-1,6,jade,23,false);
  const x=31+frame*3;
  stroke(s,[x,52,x+11,23],ink.b,3,24);
  stroke(s,[x+2,46,x+10,25],gold.lt,1,24);
  s.rect(x+9,22,4,6,sign.b,24);
}
export function registerStockyardArt(bank) {
  const b=bank?.buildings,u=bank?.units;
  if (!b || !u || typeof document==='undefined') return;
  for(let i=0;i<5;i++) {
    const wh=b['grand_warehouse_'+i]=building(128,176,s=>storehouse(s,i));
    wh.lamplights=[[16,84],[111,84]];
    b['storage_chest_'+i]=building(64,68,s=>chest(s,i));
  }
  b.storage_chest=b.storage_chest_2;
  b.grand_warehouse=b.grand_warehouse_3;
  b.bed_house=building(88,118,quarters);
  b.bed_house.lamplights=[[63,51]];
  b.drone_hub_dormant=building(64,104,s=>hub(s,-1));
  for(let i=0;i<8;i++) b['drone_hub_'+i]=building(64,104,s=>hub(s,i));
  b.drone_hub=b.drone_hub_0;
  for(let i=0;i<12;i++) b['wind_gen_'+i]=building(108,156,s=>windmill(s,i));
  b.wind_gen=b.wind_gen_dormant=b.wind_gen_1;
  for(let i=0;i<4;i++) {
    b['research_bench_'+i]=building(80,88,s=>study(s,i));
    u['drone_'+i]=art(60,38,s=>courier(s,i),'character');
  }
  b.research_bench=b.research_bench_0;
  u.drone=u.drone_0;
  u.drone_sling=art(40,36,s=>{
    for(const d of [-1,1]) {
      stroke(s,[20,3,20+16*d,22],ink.dk,3,1);
      stroke(s,[20,3,20+16*d,22],gold.b,1,1);
      box(s,17+15*d,19,6,11,bronze,3);
    }
    box(s,3,26,34,6,steel,5);
    s.rect(8,26,23,2,teal.lt,5);
    rivet(s,8,28,gold,6);
    rivet(s,31,28,gold,6);
  },'prop');
}
