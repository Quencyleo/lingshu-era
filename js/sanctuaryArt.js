// 五处古迹的修缮前后。地基不变，构件随各自机关复位。
import { MAT, ramp } from './pixelKernel.js';
import { art, face, stroke, box, rivet, gem, noiseSource, ink, timber, stone,
  bronze, jade, gold, water, ice, ember, crystal, lacquer, organic, metal } from './pixelCraft.js';
import { roof, roofTiles } from './courtyardArt.js';

const patina=ramp('#36757b',{warm:'#c0edcc',cool:'#15233a'});
const moon=ramp('#b7cbcb',{warm:'#ffffea',cool:'#394362'});
const slate=ramp('#555365',{warm:'#ced6ca',cool:'#0f1427'});
const night=ramp('#493655',{warm:'#c297db',cool:'#090e23'});
const bloom=ramp('#da6c8e',{warm:'#fff4df',cool:'#6e2853'});
const leaf=ramp('#648853',{warm:'#d8eda5',cool:'#112731'});
const snow=ramp('#c4eef2',{warm:'#fffff1',cool:'#49669a'});
const steel=ramp('#748998',{warm:'#f5edcc',cool:'#232334'});
const tinge=ramp('#875bba',{warm:'#ffe8fc',cool:'#18143b'});
const tau=Math.PI*2;
const cut=MAT.CRYSTAL;

function orb(s,x,y,r,p,k,mat=metal) {
  s.disc(x,y+1,r,r,p.dk,k,mat);
  s.disc(x,y,r-1,r-1,p.md,k,mat);
  s.disc(x-1,y-1,r-2,r-2,p.b,k,mat);
  s.disc(x-2,y-2,Math.ceil(r*.45),Math.ceil(r*.4),p.lt,k,mat);
  s.rect(x-3,y-3,3,2,p.hi,k,mat);
}
function collar(s,c,y,w,h,p,k) {
  const a=c-w/2;
  box(s,a,y,w,h,p,k,metal);
  s.rect(a+2,y+2,w-4,1,p.md,k,metal);
  s.rect(a+3,y+3,Math.floor(w*.37),1,p.lt,k,metal);
  for(let x=a+5;x<a+w-2;x+=11)rivet(s,x,y+Math.floor(h/2),p,k);
}
function chain(s,x,y,u,v,slack,k,p=bronze) {
  const count=Math.max(2,Math.round(Math.hypot(x-u,y-v)/6));
  let lastX=x,lastY=y;
  for(let i=0;i<=count;i++){
    const f=i/count;
    const a=Math.round(x+(u-x)*f),b=Math.round(y+(v-y)*f+4*f*(1-f)*slack);
    s.line(lastX,lastY,a,b,p.md,k,metal,4);
    s.line(lastX-1,lastY,a-1,b,p.lt,k,metal,1);
    lastX=a;lastY=b;
  }
  for(let i=0;i<=count;i++){
    const f=i/count;
    const a=Math.round(x+(u-x)*f),b=Math.round(y+(v-y)*f+4*f*(1-f)*slack);
    s.disc(a,b,4,5,ink.dk,k,metal);
    s.disc(a,b,3,4,p.md,k,metal);
    s.disc(a-1,b-1,2,3,p.b,k,metal);
    s.rect(a-2,b-3,3,2,p.lt,k,metal);
    if(i%2===0)s.rect(a-1,b-2,2,4,ink.md,k,metal);
  }
}
function terrace(s,c,y,w,h,p,k) {
  const a=c-w/2,b=c+w/2,foot=y+h;
  face(s,[a,y+8,a+13,y,b-13,y,b,y+8,b,foot-8,b-14,foot,a+14,foot,a,foot-8],p.dk,k);
  face(s,[a+2,y+9,b-2,y+9,b-2,foot-10,b-15,foot-3,a+15,foot-3,a+2,foot-10],p.md,k);
  face(s,[a,y+7,a+14,y,b-14,y,b,y+7,b-14,y+14,a+14,y+14],p.b,k);
  stroke(s,[a+2,y+7,a+14,y+1,b-15,y+1],p.lt,2,k);
  stroke(s,[a+2,y+8,a+14,y+14,c+7,y+14],p.lt,2,k);
  for(let x=a+17;x<b-15;x+=16){
    s.rect(x,y+15,2,h-17,p.dk,k);
    s.rect(x+2,y+16,9,2,p.b,k);
    s.rect(x+2,y+16,2,h-20,p.b,k);
  }
}
function rock(s,x,y,w,h,p,k,seed) {
  const q=noiseSource(seed), l=x-Math.floor(w/2), r=x+Math.floor(w/2);
  const a=x-Math.floor(w*.25),b=x+Math.floor(w*.21),u=y-h;
  face(s,[l,y-4,l+3,u+h*.43,a,u+3,b,u,r-3,u+h*.35,r,y-5,b,y,a,y],p.dk,k);
  face(s,[l+1,y-6,l+4,u+h*.43,a,u+4,b,u+2,r-4,u+h*.35,b,y-3,a,y-2],p.md,k);
  face(s,[l+3,u+h*.43,a,u+3,b,u+1,x,u+h*.63,a+1,y-5,l+4,y-7],p.b,k);
  face(s,[l+3,u+h*.43,a,u+2,b,u,x,u+h*.3],p.lt,k);
  stroke(s,[l+4,u+h*.42,a,u+2,x-2,u+2],p.hi,1,k);
  for(let i=0;i<w/6;i++){
    const t=Math.floor(q()*w*.48);
    s.rect(a+t,Math.floor(u+h*.47+q()*h*.25),2+(i%4),1,i%3?p.md:p.lt,k);
  }
}
function lotus(s,x,y,r,p,k) {
  for(const d of [-1,1]){
    face(s,[x,y,x+d*r,y-r*.8,x+d*r*.75,y-r*.22,x+d*r*.4,y+2],p.md,k,organic);
    face(s,[x,y-2,x+d*r,y-r*.8,x+d*r*.4,y-2],p.lt,k,organic);
  }
  gem(s,x,y-Math.floor(r*.5),Math.ceil(r*.55),p,k+1,false);
  s.rect(x-2,y-2,5,2,gold.lt,k+1);
}

function temple(s,live) {
  const c=160,rand=noiseSource(23);
  s.disc(c,189,152,31,slate.dk,1);
  s.disc(c,185,151,30,moon.b,1);
  s.disc(c,184,146,28,slate.md,1);
  s.disc(c,186,144,26,water.md,2);
  s.disc(c-12,187,131,22,water.b,2);
  for(let i=0;i<75;i++){
    const x=32+(rand()*235|0),y=181+(rand()*24|0);
    if(Math.hypot((x-c)/142,(y-185)/24)<.91)
      s.rect(x,y,3+(rand()*12|0),1,i%3?water.lt:water.md,2);
  }
  for(const d of [-1,1])for(let i=0;i<5;i++){
    const x=c+d*(65+i*16),y=202-(i>2?10:0)+(i%2)*3;
    s.disc(x,y,10,4,leaf.md,3,organic);s.disc(x-1,y-1,9,3,leaf.lt,3,organic);
    if(live||i===2)lotus(s,x,y-2,7,bloom,4);
  }
  terrace(s,c,151,236,36,moon,6);
  for(let i=0;i<4;i++)box(s,134-i*3,170+i*6,52+i*6,7,i===2?stone:moon,7);
  // 透廊、背扇、浮水玉轮。修复后水道流到前池。
  box(s,70,85,180,71,timber,8);
  for(let i=0;i<8;i++){
    const x=73+i*22;
    box(s,x,93,20,60,i%2?lacquer:timber,9);
    box(s,x+3,99,14,43,live?gold:slate,10);
    for(let h=0;h<6;h++)s.rect(x+3,104+6*h,14,2,timber.dk,10);
    s.rect(x+9,100,2,41,timber.md,10);
    gem(s,x+10,147,3,bronze,11,false);
  }
  box(s,124,92,72,64,ink,12);
  s.disc(c,130,27,27,bronze.md,13,metal);
  s.disc(c-1,128,26,26,gold.lt,13,metal);
  s.disc(c,129,22,22,patina.md,13,metal);
  s.disc(c,129,18,18,water.dk,13);
  if(live) {
    s.disc(c,127,16,15,water.b,14);
    lotus(s,c,136,16,bloom,15);
    for(const d of [-1,1]){
      stroke(s,[c+8*d,147,c+8*d,165,c+20*d,176,c+20*d,195],water.md,6,16);
      stroke(s,[c+8*d-1,147,c+8*d-1,165,c+20*d-1,176,c+20*d-1,195],ice.lt,2,16);
      s.disc(c+20*d,196,10,2,ice.b,16);
    }
  }else {
    stroke(s,[146,114,155,122,153,130,165,138,168,149],ink.dk,4,14);
    rock(s,c,159,30,19,stone,15,76);
  }
  for(const x of [63,113,207,257]){
    box(s,x-7,90,14,72,lacquer,17);
    s.rect(x-3,109,2,40,ember.b,17);
    collar(s,x,148,18,9,bronze,18);
    collar(s,x,102,20,9,gold,18);
  }
  for(const start of [48,195]){
    for(let i=0;i<7;i++){
      const x=start+i*12;
      if(!live&&x===84)continue;
      box(s,x,145,7,22,i%3?stone:moon,19);
      orb(s,x+3,145,4,i%3?moon:gold,20);
    }
    box(s,start-3,150,86,6,moon,21);
    box(s,start-3,161,86,6,stone,21);
  }
  // 重檐歇山，檐下斗拱逐跳出挑。
  for(let x=48;x<280;x+=22){
    box(s,x-4,92,14,11,lacquer,22);
    box(s,x-8,90,22,7,timber,22);
    rivet(s,x+2,97,gold,22);
  }
  roof(s,c,60,143,34,20,roofTiles.glaze,24);
  box(s,95,43,130,23,lacquer,31);
  for(let x=100;x<222;x+=13)box(s,x,45,8,19,live?gold:timber,32);
  roof(s,c,24,104,29,18,roofTiles.glaze,34);
  collar(s,c,15,46,9,bronze,42);
  gem(s,c,12,8,live?jade:gold,43,false);
  for(const x of [40,93,227,280]){
    const t=x===40||x===280?88:100;
    s.rect(x-1,t,2,15,bronze.b,44);
    if(!live&&x>160)continue;
    s.disc(x,t+19,9,12,lacquer.md,45);
    s.disc(x-1,t+18,8,11,live?ember.b:lacquer.b,45);
    s.rect(x-4,t+10,3,16,live?gold.lt:lacquer.lt,45);
    for(const y of [t+7,t+27])box(s,x-6,y,13,4,gold,46,metal,1);
    s.rect(x-1,t+30,3,10,lacquer.lt,46);
  }
  if(!live)for(const x of [30,58,209,223,254]){
    for(let i=0;i<5;i++){
      const a=x+Math.floor(rand()*13), y=90+Math.floor(rand()*7);
      s.disc(a,y,6,4,leaf.md,47,organic);
      s.disc(a-1,y-1,5,2,leaf.b,47,organic);
      stroke(s,[a,y+1,a+2,y+9,a,y+10+i*2],leaf.md,2,47,organic);
    }
  }
}

function blade(s,x,y,d,k) {
  const q=x+d;
  face(s,[q-7,y+4,q+6,y+2,x+4,y+55,x,y+62,x-3,y+57],steel.dk,k,metal);
  face(s,[q-5,y+6,q+2,y+5,x,y+57,x-2,y+51],steel.lt,k,metal);
  stroke(s,[q-4,y+8,x-1,y+44],steel.hi,2,k,metal);
  stroke(s,[q,y+6,q+Math.sign(d)*3,y-14],timber.b,5,k+1);
  stroke(s,[q-12,y-2,q-7,y+4,q+8,y+2,q+12,y-4],bronze.md,5,k+1,metal);
  stroke(s,[q-11,y-3,q-6,y+1,q+7,y,q+12,y-5],gold.lt,2,k+1,metal);
  orb(s,q+Math.sign(d)*3,y-16,4,gold,k+2);
}
function sword(s,live) {
  const c=128,r=noiseSource(113);
  for(let i=0;i<13;i++){
    const x=28+i*16;
    blade(s,x,130+Math.floor(r()*44),Math.floor((x-c)*.18),1+i*3);
  }
  terrace(s,c,199,222,51,slate,41);
  terrace(s,c,178,196,41,stone,42);
  for(const d of [-1,1]){
    const post=c+d*85;
    rock(s,post,211,49,65,slate,43,11);
    box(s,post-11,108,22,81,patina,44);
    collar(s,post,115,28,12,bronze,45);
    collar(s,post,179,32,13,bronze,45);
    gem(s,post,107,12,live?ice:patina,46,false);
    chain(s,post,133,c+d*41,80,live?12:33,47,steel);
    chain(s,post,140,c+d*22,155,live?5:16,48);
  }
  // 宽刃双血槽，铜锈保留在脊线两侧，净刃后露出完整云雷纹。
  const p=live?ice:patina;
  face(s,[94,70,162,70,161,112,149,169,128,214,108,168,95,108],ink.dk,49,metal);
  face(s,[98,72,158,72,155,113,146,166,128,208,110,163,99,111],patina.md,50,metal);
  face(s,[97,72,128,74,128,206,109,166,98,111],patina.b,50,metal);
  face(s,[98,75,106,75,113,150,128,207,109,164,98,111],p.lt,51,metal);
  face(s,[150,76,158,75,156,112,148,162,128,207,143,154],p.b,51,metal);
  stroke(s,[99,75,100,108,111,164,128,206],p.hi,2,51,metal);
  face(s,[121,79,136,79,132,151,128,179,124,151],p.md,52,metal);
  face(s,[122,79,128,79,128,176,124,151],p.lt,52,metal);
  if(live){
    for(let i=0;i<4;i++){
      const y=94+i*15;
      gem(s,c,y,6,gold,53,false);
      for(const d of [-1,1])stroke(s,[c+d*4,y,c+d*11,y-5,c+d*11,y-10],gold.lt,2,54,metal);
    }
  }else for(let i=0;i<32;i++){
    const x=111+Math.floor(r()*32),y=88+Math.floor(r()*62);
    s.rect(x,y,2+Math.floor(r()*6),3,i%2?patina.md:bronze.md,55,metal);
  }
  // 镇岳剑首以复合铜环压住两翼兽面。
  box(s,118,22,20,44,timber,56);
  for(let i=0;i<6;i++)stroke(s,[119,29+i*5,135,33+i*5],i%2?bronze.b:lacquer.lt,3,57,metal);
  orb(s,c,22,18,bronze,58);
  orb(s,c,21,11,ink,58);
  gem(s,c,20,9,live?jade:patina,59,false);
  for(const d of [-1,1]){
    const xy=[c,72,c+33*d,67,c+48*d,56,c+65*d,44,c+57*d,68,c+34*d,83,c+26*d,79,c,91];
    face(s,xy,bronze.dk,60,metal);
    stroke(s,xy.slice(0,8),bronze.b,9,60,metal);
    stroke(s,[c,66,c+31*d,62,c+47*d,51,c+65*d,41],gold.lt,3,60,metal);
    orb(s,c+d*41,68,12,bronze,61);
    gem(s,c+41*d,67,7,p,62,false);
  }
  gem(s,c,73,24,gold,63,false);
  gem(s,c,73,17,patina,64,false);
  gem(s,c,73,10,live?ice:jade,65,false);
  for(let i=0;i<9;i++){
    const x=30+24*i;
    rock(s,x,222+Math.round(r()*12),46,24+Math.floor(r()*20),i%2?slate:stone,66+i,i+80);
    if(!live)for(let j=0;j<5;j++){
      const a=x+Math.floor(r()*23)-10,b=205+Math.floor(r()*18);
      s.disc(a,b,5,3,leaf.md,75,organic);s.rect(a-3,b-2,5,2,leaf.b,75,organic);
    }
  }
  collar(s,c,223,82,16,bronze,76);
  for(let i=0;i<3;i++)gem(s,c+(i-1)*22,229,6,live?ice:patina,77,false);
}
function prism(s,x,y,d,w,h,p,k) {
  const u=x+d,v=y-h;
  face(s,[x-w,y-10,u-w,v+24,u,v,u+w,v+27,x+w,y-13,x,y],p.dk,k,cut);
  face(s,[x-w+2,y-14,u-w+2,v+25,u,v+2,u+5,v+28,x+2,y-8],p.b,k,cut);
  face(s,[x+2,y-8,u+4,v+25,u+w-2,v+28,x+w-2,y-15],p.md,k,cut);
  face(s,[u-w+1,v+25,u,v+1,u+5,v+28],p.hi,k,cut);
  face(s,[u,v+1,u+w-1,v+28,u+5,v+28],p.lt,k,cut);
  face(s,[x-w+2,y-14,u-w+2,v+25,u-w+6,v+25,x-w+8,y-16],p.lt,k,cut);
  stroke(s,[u+3,v+26,x+1,y-10],p.lt,2,k,cut);
  for(let q=0;q<4;q++){
    const f=.25+q*.16,a=u+Math.floor((x-u)*f),b=v+Math.floor(h*f);
    face(s,[a-w+3,b-4,a+3,b+7,a+w-2,b-7,a+4,b+11],q%2?p.b:p.lt,k,cut);
  }
}
function winter(s,live) {
  const c=128;
  terrace(s,c,245,228,36,steel,1);
  terrace(s,c,227,198,37,snow,2);
  for(const d of [-1,1]){
    prism(s,c+36*d,233,39*d,23,135,steel,3);
    prism(s,c+68*d,247,34*d,16,105,ice,4);
    prism(s,c+36*d,247,38*d,24,90,snow,5);
  }
  const p=live?ice:steel;
  prism(s,c,244,0,49,237,p,6);
  face(s,[86,41,c,9,127,38,104,79],snow.lt,7,cut);
  face(s,[94,50,c,90,c,211,95,180],live?water.b:ice.md,7,cut);
  face(s,[128,77,157,55,160,179,128,211],water.md,7,cut);
  // 古观象者的两只夹臂将天镜托到花芯高度。
  for(const d of [-1,1]){
    const pts=[c+d*59,208,c+d*68,167,c+d*68,105,c+d*46,74];
    stroke(s,pts,ink.dk,12,8,metal);
    stroke(s,pts,bronze.b,8,8,metal);
    stroke(s,pts.map(z=>z-2),gold.lt,2,8,metal);
    orb(s,c+d*68,137,13,bronze,9);
    gem(s,c+d*68,136,8,live?ice:steel,10,false);
    orb(s,c+d*46,74,8,gold,9);
  }
  s.disc(c,137,55,55,bronze.dk,11,metal);
  s.disc(c-1,135,53,53,gold.lt,11,metal);
  s.disc(c,136,49,49,patina.md,11,metal);
  s.disc(c,136,45,45,water.dk,11);
  for(let i=0;i<20;i++){
    const a=i*tau/20;
    rivet(s,Math.round(c+50*Math.cos(a)),Math.round(136+50*Math.sin(a)),gold,12);
  }
  for(let i=0;i<12;i++){
    const a=i*tau/12;
    const at=(r,q)=>[Math.round(c+r*Math.cos(a+q)),Math.round(136+r*Math.sin(a+q))];
    const petal=live||i%3===0?ice:steel;
    const end=at(live?40:28,0),l=at(20,-.27),r=at(21,.27);
    face(s,[c,136,...l,...end,...r],petal.md,13+i,cut);
    face(s,[c,136,...l,...end],petal.lt,13+i,cut);
    stroke(s,[...l,...end],petal.hi,2,13+i,cut);
  }
  orb(s,c,136,15,live?gold:steel,26,cut);
  gem(s,c,136,10,live?jade:ice,27,false);
  if(!live){
    stroke(s,[85,106,110,122,122,145,108,151,114,173,101,188],snow.b,4,28,cut);
    stroke(s,[110,122,120,124,118,113],snow.lt,2,28,cut);
  }
  for(let i=0;i<7;i++){
    const x=47+27*i;
    rock(s,x,252,41,31+i%2*10,snow,29+i,77+i);
    prism(s,x,241,(i-3)*6,10,38+i%2*15,live?ice:steel,36+i);
  }
  collar(s,c,252,118,12,steel,45);
  for(let i=0;i<5;i++)gem(s,c+(i-2)*21,257,5,live?gold:snow,46,false);
}

function flame(s,x,y,w,h,p,k) {
  for(let i=0;i<3;i++){
    const r=Math.max(2,w-i*3),z=y-h+Math.floor(i*h*.26);
    face(s,[x-r,y-4,x-r,y-Math.floor((y-z)*.53),x-r/2,z+6,x+r/3,z,
      x+r/5,z+(y-z)*.4,x+r*.7,z+(y-z)*.3,x+r,y-8,x+r/2,y,x-r/2,y],
      [p.md,p.b,p.lt][i],k);
  }
  s.rect(x-2,y-8,5,7,p.hi,k,MAT.SPARKLE);
}
function trigram(s,x,y,n,k) {
  for(let j=0;j<3;j++){
    s.rect(x-8,y+j*5,17,4,bronze.dk,k,metal);
    s.rect(x-8,y+j*5,16,2,gold.lt,k,metal);
    if(n&(1<<j))s.rect(x-1,y+j*5,3,4,ink.md,k,metal);
  }
}
function forge(s,live) {
  const c=128,p=live?ember:lacquer;
  s.disc(c,213,122,37,ink.dk,1);
  s.disc(c-2,211,119,34,slate.md,1);
  for(let i=0;i<24;i++){
    const a=i*tau/24;
    const x=c+Math.floor(110*Math.cos(a)),y=215+Math.floor(26*Math.sin(a));
    rock(s,x,y,26,18+(i%3)*4,slate,2+i%6,89+i);
  }
  s.disc(c,214,95,21,p.md,9);
  s.disc(c-2,212,89,18,p.b,9);
  for(let i=0;i<13;i++)s.rect(57+i*11,211+(i%4)*3,8+i%3,2,i%2?gold.lt:ember.md,9);
  for(const d of [-1,1]){
    const x=c+d*62;
    stroke(s,[x,155,x+d*7,194,x+d*19,215],ink.dk,27,10,metal);
    stroke(s,[x-4,155,x+d*7-4,194,x+d*19-4,215],bronze.md,16,10,metal);
    stroke(s,[x-8,163,x+d*7-8,194,x+d*19-8,209],bronze.lt,4,10,metal);
    collar(s,x+d*17,207,36,13,bronze,11);
    // 耳以回纹相扣，断耳修复后再接上左右的引火链。
    const grip=[c+d*56,114,c+d*92,109,c+d*106,90,c+d*106,42,c+d*85,42,c+d*85,69];
    if(!live&&d>0)grip.splice(6,6,c+d*106,72);
    stroke(s,grip,ink.dk,18,12,metal);
    stroke(s,grip,bronze.b,13,12,metal);
    stroke(s,grip.map(n=>n-3),gold.lt,3,12,metal);
    if(live)chain(s,c+d*94,45,c+d*32,69,23,13);
    orb(s,c+d*105,85,11,bronze,14);
    gem(s,c+d*105,85,6,p,15,false);
  }
  face(s,[40,89,216,89,209,153,182,186,147,199,104,199,76,183,48,151],ink.dk,16,metal);
  face(s,[45,92,209,92,203,150,178,179,145,194,106,193,80,178,53,148],bronze.md,16,metal);
  face(s,[45,94,136,94,123,191,92,180,63,156,53,137],bronze.b,16,metal);
  face(s,[52,105,74,110,81,153,65,148],bronze.lt,16,metal);
  for(let i=0;i<11;i++){
    const x=55+14*i;
    const d=Math.abs(x-c)/74;
    const y=183-Math.round(d*d*40);
    stroke(s,[x,101,x+Math.floor((c-x)*.17),y],i<5?bronze.lt:bronze.dk,2,17,metal);
  }
  collar(s,c,85,190,19,bronze,18);
  s.disc(c,82,97,24,bronze.dk,19,metal);
  s.disc(c-2,79,95,22,bronze.lt,19,metal);
  s.disc(c,79,87,18,ink.dk,19);
  s.disc(c,84,78,13,p.md,19);
  s.disc(c,85,67,10,p.b,19);
  for(let i=0;i<9;i++){
    const x=67+i*15;
    if(live||i%2===1)flame(s,x,83+(i%2)*4,12,(live?37:24)-(i%3)*4-Math.abs(4-i)*2,p,20+i);
  }
  for(let i=0;i<19;i++){
    const x=62+i*7;
    s.rect(x,83+(i*3)%7,5,2,i%3?gold.b:ember.lt,30,metal);
  }
  for(const d of [-1,1]){
    for(let i=0;i<3;i++){
      const x=c+d*(37+10*i),y=35+i*9;
      gem(s,x,y,3,i%2?gold:p,30,false);
    }
  }
  orb(s,c,148,51,bronze,31);
  s.disc(c,147,46,46,ink.md,32);
  for(let i=0;i<8;i++){
    const a=(i-2)*tau/8;
    trigram(s,c+Math.round(36*Math.cos(a)),141+Math.round(35*Math.sin(a)),i,33+i);
  }
  s.disc(c,148,26,26,gold.b,42,metal);
  s.disc(c,148,23,23,ink.dk,43);
  for(let y=-22;y<=22;y++)for(let x=-22;x<=22;x++){
    if(Math.hypot(x,y)>22)continue;
    if((x<0&&Math.hypot(x,y-11)>11)||Math.hypot(x,y+11)<11)
      s.px(c+x,148+y,live?gold.lt:steel.b,43);
  }
  s.disc(c,137,4,4,ink.md,44);
  s.disc(c,159,4,4,live?gold.hi:steel.lt,44);
  for(let i=0;i<6;i++)rock(s,48+i*32,(i===2||i===3)?250:245,42,16+(i%3)*5,slate,45+i,i);
  if(live)for(let i=0;i<3;i++){
    box(s,95+23*i,229,21,10,gold,52,metal);
    s.rect(99+23*i,232,9,2,bronze.b,52,metal);
  }
}
function shrine(s,live) {
  const c=128,p=live?tinge:night;
  // 断环立于两根锁柱后，复原后环内的星相逐一亮起。
  for(let i=0;i<32;i++){
    if(!live&&[3,4,9,13,18,21,22,28].includes(i))continue;
    const a=i*tau/32;
    const at=(r,b=0)=>[c+Math.round(Math.cos(a+b)*r),120+Math.round(Math.sin(a+b)*r)];
    face(s,[...at(112,-.089),...at(112,.089),...at(90,.089),...at(90,-.089)],night.dk,1+i,metal);
    face(s,[...at(111,-.084),...at(111,.084),...at(95,.084),...at(95,-.084)],i<11?night.md:night.b,1+i,metal);
    stroke(s,[...at(109,-.08),...at(109,.08)],i>15?bronze.lt:bronze.b,2,1+i,metal);
    gem(s,...at(100),i%4?3:7,live?(i%4?tinge:gold):slate,33,false);
  }
  terrace(s,c,237,232,45,night,34);
  terrace(s,c,212,204,45,slate,35);
  for(const d of [-1,1]){
    const x=c+89*d;
    box(s,x-14,145,28,84,night,36);
    collar(s,x,138,40,14,bronze,37);
    collar(s,x,208,38,17,bronze,37);
    for(let i=0;i<3;i++)gem(s,x,162+i*15,5,p,38,false);
    flame(s,x,138,13,live?42:20,p,39);
    chain(s,x,159,c+d*36,76,live?10:32,40,steel);
  }
  face(s,[65,225,70,54,103,28,128,16,153,28,186,54,192,225],night.dk,41);
  face(s,[69,221,74,55,105,32,c,19,150,31,182,54,186,221],night.b,41);
  face(s,[160,72,182,55,186,221,160,207],night.md,41);
  face(s,[69,219,74,55,101,33,94,201],slate.b,41);
  stroke(s,[70,205,76,56,105,31,c,20,152,33],steel.lt,3,41);
  box(s,85,68,86,150,ink,42);
  for(const x of [78,169]){
    box(s,x,73,10,141,bronze,43,metal);
    for(let y=82;y<211;y+=15)gem(s,x+5,y,4,p,44,false);
  }
  // 篆面八列断续为石刻，中心嵌有嵌金长瞳。
  for(let i=0;i<8;i++)for(let j=0;j<7;j++){
    const x=93+i*9,y=108+j*14;
    const seed=(i*13+j*17)%23;
    stroke(s,[x,y,x+6,y,x+6,y+3,x+2,y+3,x+2,y+8],live?gold.b:bronze.md,1,45);
    if(seed%3)s.rect(x+5,y+5,2,5,seed%2?p.lt:p.b,45);
    if(seed%2)s.rect(x+2,y+8,5,1,live?gold.lt:bronze.b,45);
  }
  for(const d of [-1,1]){
    const pts=[c,104,c+41*d,96,c+63*d,68,c+72*d,36,c+50*d,52,c+29*d,51,c+14*d,31,c,20];
    face(s,pts,bronze.md,46,metal);
    stroke(s,[c,102,c+40*d,94,c+60*d,68,c+70*d,39],gold.b,5,46,metal);
    stroke(s,[c,84,c+35*d,68,c+55*d,62,c+69*d,39],gold.lt,3,46,metal);
  }
  orb(s,c,79,42,night,47);
  orb(s,c,78,34,bronze,48);
  s.disc(c,77,31,30,ink.dk,49);
  if(live){
    face(s,[98,77,113,63,128,60,143,63,158,77,144,90,128,93,112,90],tinge.lt,50,cut);
    orb(s,c,76,16,tinge,51,cut);
    gem(s,c,77,11,ink,52,false);
    s.rect(c-2,66,4,21,gold.lt,53,cut);
    s.rect(c-8,68,6,5,moon.hi,53,MAT.SPARKLE);
  }else {
    stroke(s,[100,73,114,80,128,82,142,80,156,73],bronze.lt,3,50,metal);
    stroke(s,[110,53,123,70,121,76,127,88,119,99],night.b,4,51);
  }
  for(let i=0;i<3;i++){
    const x=102+26*i;
    gem(s,x,158,20,night,54,false);
    gem(s,x,158,14,live?tinge:bronze,55,false);
    gem(s,x,158,7,live?gold:ink,56,false);
  }
  collar(s,c,214,146,21,bronze,57);
  for(let i=0;i<3;i++)box(s,81-i*5,236+i*12,94+i*10,13,night,58);
  for(let j=0;j<9;j++)gem(s,c-48+j*12,220,4,p,59,false);
  for(const d of [-1,1])for(let i=0;i<3;i++){
    const x=c+d*(69+i*14);
    rock(s,x,265-i*5,31,20+i*5,slate,60+i,4+i);
    prism(s,x,258-i*5,d*12,9,40+i*9,p,64+i);
  }
}

const sites={
  jade_pavilion:[320,224,temple],
  sword_tomb:[256,256,sword],
  frost_monolith:[256,288,winter],
  volcano_forge:[256,256,forge],
  abyss_stele:[256,288,shrine],
};
export const COURTS=Object.freeze(Object.keys(sites));
export function buildSanctuary(id,restored) {
  if(!Object.hasOwn(sites,id))return null;
  const [w,h,paint]=sites[id];
  return art(w,h,s=>paint(s,restored));
}

// 带状焰根受炉口约束，焰尖和内焰有相位差，地面投影固定。
function forgeFire(s,f){
  const t=f*tau/8;
  for(let i=0;i<9;i++){
    const x=27+14*i,y=74-Math.abs(i-4);
    const h=i===4?66:51-5*Math.abs(i-4)+Math.round(8*Math.sin(t+i*2.3)+6*Math.sin(t*2+i));
    const a=Math.round(Math.cos(t+i)*6), b=Math.round(Math.sin(t*2+i*2)*6);
    for(let j=0;j<4;j++){
      const rad=12-j*2,tip=y-Math.round(h*[1,.91,.7,.38][j]);
      const l=x-rad,r=x+rad,u=x+a+(j===0?b:0);
      const col=[gold.lt,ember.b,ember.md,lacquer.md][j];
      const mid=Math.min(59,Math.round((y+tip)/2));
      face(s,[l,y-6,l-1,mid+3,l+4,mid+6,u-3,tip+7,u,tip,u+5,mid-5,
        r-2,mid-6+b,r+1,mid+4,r-2,y-1,x,y],col,i+1);
    }
    const v=y-Math.floor(h*.6);
    stroke(s,[x-5,y-10,x-6,Math.floor((y+v)/2),x-5+a,v],ember.lt,2,i+1);
    s.rect(x-5+a,v-3,3,4,gold.hi,18,MAT.SPARKLE);
  }
  s.disc(83,71,76,12,lacquer.md,19);
  s.disc(83,68,73,10,ember.b,19);
  s.disc(83,67,70,8,ember.lt,19);
  for(let i=0;i<14;i++){
    const x=19+i*10;
    s.rect(x,63+(i*5)%7,7,2,i%2?gold.hi:ember.b,19,MAT.SPARKLE);
  }
  for(let i=0;i<12;i++){
    const x=13+i*12,y=35-Math.round(15*Math.sin(i*2.3+t)+5*Math.cos(i+t));
    s.rect(x,y,2+(i%2),4,i%3?gold.b:ember.lt,20,MAT.SPARKLE);
  }
}
export function registerCourtEffects(props) {
  const make=(id,w,h,fn)=>{
    const a=art(w,h,fn);
    a._courtEffect=true;
    props['court_fx_'+id]=a;
  };
  for(let f=0;f<8;f++)make('forge_'+f,168,90,s=>forgeFire(s,f));
  make('blade',20,46,s=>{
    face(s,[6,30,6,12,10,3,14,12,14,30],patina.md,1,metal);
    face(s,[6,29,6,12,10,3,10,29],ice.lt,1,metal);
    s.rect(7,12,1,16,ice.hi,1,metal);
    s.rect(8,30,4,11,bronze.md,2,metal);
    s.rect(8,31,1,9,bronze.lt,2,metal);
    box(s,2,29,16,5,gold,3,metal,1);
    gem(s,10,31,3,jade,4,false);
  });
  make('petal',16,16,s=>{
    face(s,[4,4,9,3,13,7,9,12,6,11],bloom.b,2,organic);
    s.rect(5,5,5,2,bloom.lt,2,organic);
    s.rect(8,9,3,3,bloom.md,2,organic);
  });
  make('wake',38,16,s=>{
    stroke(s,[4,6,9,4,23,4,32,6],ice.lt,2,1);
    stroke(s,[4,8,11,10,24,11,32,9],water.b,2,1);
  });
  for(const [key,p] of [['ice',ice],['dream',tinge],['cinder',ember],['bell',gold]]){
    make(key,16,18,s=>{
      gem(s,8,9,5,p,1,false);
      s.rect(8,5,1,4,p.hi,1,MAT.SPARKLE);
    });
  }
}

// 旧建筑的绘制原点一单位等于两世界像素。所有锚点沿用同一投影。
export function drawCourtEffects(ctx,lm,spr,ox,oy,time,g) {
  const props=g?.sprites?.props;
  if(!props||g?.a11y?.lowFx)return;
  const live=!!g.worlds?.surface?.wonderWorks?.[lm.id]?.grade;
  const x=ox+spr.w, y=oy, phase=lm.ty+lm.tx*37;
  const reset=ctx.globalAlpha;
  const paint=(id,dx,dy,alpha=1,angle=0)=>{
    const t=props['court_fx_'+id];
    if(!t||alpha<=0)return;
    ctx.globalAlpha=reset*Math.min(1,alpha);
    const mx=Math.round(x+dx),my=Math.round(y+dy);
    if(angle){
      ctx.save();ctx.translate(mx,my);ctx.rotate(angle);
      ctx.drawImage(t,-Math.floor(t.drawW/2),-Math.floor(t.drawH/2),t.drawW,t.drawH);
      ctx.restore();
    }else ctx.drawImage(t,mx-Math.floor(t.drawW/2),my-Math.floor(t.drawH/2),t.drawW,t.drawH);
  };
  const mote=(id,dx,dy,t,w,h,i)=>{
    paint(id,dx+w*Math.sin(i*7+t*3),dy-h*t,Math.sin(t*Math.PI)*.9);
  };
  if(lm.id==='sword_tomb'){
    for(let i=0;i<(live?6:3);i++){
      const a=time*(live?1.32:.65)+tau*i/(live?6:3);
      paint('blade',Math.cos(a)*51,63+Math.sin(a)*15+Math.sin(a*4)*2,
        (Math.sin(a)+1)*.28+.38,.36*Math.cos(a));
    }
  }else if(lm.id==='jade_pavilion'){
    for(let i=0;i<5;i++){
      const t=(i*.2+time*.36)%1;
      paint('wake',-36+18*i+4*t,93+i%3*3+5*t,Math.sin(t*Math.PI)*.73);
    }
    if(live)for(const d of [-1,1]){
      const t=time*1.6%1;
      paint('ice',d*(4+6*t),76+21*t,.68*Math.sin(t*Math.PI));
      paint('bell',60*d,53,.42+.16*Math.cos(time*3+d));
    }
  }else if(lm.id==='volcano_forge'){
    if(live)paint('forge_'+(g.a11y?.reducedFlash?0:(Math.floor(time*10)&7)),0,19);
    for(let i=0;i<(live?12:5);i++){
      const t=(time*(.62+.09*(i%3))+i*.61)%1;
      mote('cinder',Math.cos(i*2.3)*31,40,t,6,live?50:32,i);
    }
  }else if(lm.id==='frost_monolith'){
    for(let i=0;i<12;i++){
      const t=(time*(.15+.02*(i%3))+i*.77)%1;
      mote('ice',Math.cos(i+phase)*47,3,t,9,-112,i);
    }
  }else if(lm.id==='abyss_stele'){
    for(let i=0;i<8;i++){
      const a=time*.56+tau*i/8;
      if(live)paint(i%2?'dream':'bell',Math.cos(a)*52,60+Math.sin(a)*52,.64);
      const t=(time*.51+.27*i)%1;
      mote('dream',i%2?-44:44,68,t,5,live?48:28,i);
    }
  }else if(lm.id==='peach_tree'){
    for(let i=0;i<21;i++){
      const t=(time/(3.2+i%4)+i*.471)%1;
      paint('petal',44*Math.cos(i*11+phase)+12*Math.sin(i*4+t*4),19+92*t,Math.sin(Math.PI*t)*.91,time*.44+i);
    }
  }
  ctx.globalAlpha=reset;
}
