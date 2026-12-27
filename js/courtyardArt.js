// 山门建筑共享斗拱、筒瓦与须弥台。屋身以落脚面为准，檐口两端上卷，背光面压低一阶。
import { MAT, ramp, makeHdSprite } from './pixelKernel.js';
import { face, stroke, box, gem, rivet, noiseSource, metal, organic,
  ink, stone, timber, jade, gold } from './pixelCraft.js';

const glaze = ['#102331','#163746','#235060','#31646c','#40817c','#60a399','#8fc6ad'];
const blue = ['#1f263b','#253451','#334868','#49617b','#63849b','#7d9fae','#b1d0cd'];
const tile = ['#28393d','#314343','#46554e','#5d7362','#78876a','#92ad78','#bacb99'];
export const roofTiles = { glaze, blue, tile };
const base = ramp('#9d9a87',{warm:'#f8dfb0',cool:'#24354b'});
const clay = ramp('#86422b',{warm:'#f7b15c',cool:'#311727'});
const pine = ramp('#436e58',{warm:'#a3c062',cool:'#0c2935'});
const brass = ramp('#bb8b4b',{warm:'#ffe09a',cool:'#472637'});
const rose = ramp('#ad3331',{warm:'#f18a42',cool:'#341a31'});
const celadon = ramp('#448483',{warm:'#b2ecd3',cool:'#112435'});
const ash = ramp('#695657',{warm:'#d99651',cool:'#152039'});
const locked = MAT.STAMP_LOCK | MAT.SOLID;
const make=(w,h,paint)=>makeHdSprite(w,h,w/2,h/2,paint,{profile:'building',emissive:false});
const color=(p,n)=>p[Math.max(0,Math.min(6,n))];

function beam(s,x,y,w,h,p,j){
  s.rect(x,y,w,h,p.dk,j);
  s.rect(x,y,w-1,h-2,p.b,j);
  s.rect(x,y,w-1,1,p.lt,j);
  s.rect(x,y,1,h-1,p.lt,j);
}
function cap(s,x,y,w,p,j) {
  beam(s,x,y,w,5,p,j);
  s.rect(x+1,y-2,w-2,3,p.lt,j);
  s.rect(x+2,y-2,Math.round(w*.48),1,p.hi,j);
}
function post(s,x,y,h,r,j,p=rose){
  s.rect(x-r,y,r*2,h,p.dk,j);
  s.rect(x-r,y,r*2-2,h-2,p.md,j);
  s.rect(x-r+1,y+3,r,h-6,p.b,j);
  s.rect(x-r+1,y+7,Math.max(1,r>>1),h-14,p.lt,j);
  s.rect(x-r,y+h-10,2*r-1,3,brass.b,j);
  s.rect(x-r,y+h-10,r,1,brass.hi,j);
  cap(s,x-r-2,y+h-6,2*r+5,base,j+1);
  for(let i=0;i<3;i++){
    const a=r+5-2*i;
    beam(s,x-a,y+3*i,2*a,4,i===1?brass:p,j+1);
  }
}
function lattice(s,x,y,w,h,j,cool=false) {
  const tint=cool?['#264955','#3f747d','#8cb6ac']:['#995033','#eda047','#ffdf85'];
  s.rect(x-2,y-2,w+4,h+4,clay.dk,j);
  s.rect(x,y,w,h,tint[1],j);
  s.rect(x,y,w,Math.max(4,h>>2),tint[0],j);
  s.rect(x,y+(h>>1),w-2,h-(h>>1),tint[2],j);
  for(let u=4;u<w-1;u+=5)s.rect(x+u,y,2,h,clay.md,j+1);
  const d=h>20?8:6;
  for(let v=d-2;v<h-1;v+=d)s.rect(x,y+v,w,2,clay.md,j+1);
  beam(s,x-3,y+h,w+6,4,clay,j+1);
}
function wall(s,x,y,w,h,j){
  s.rect(x,y,w,h,'#23192b',j);
  for(let dx=0;dx<w-4;dx+=6){
    const p=dx%12?clay.md:ash.md;
    s.rect(x+dx,y+Math.floor(h*.42),5,Math.floor(h*.58),p,j);
  }
  beam(s,x-2,y+h-6,w+4,6,clay,j);
}
function finial(s,x,y,dir,j) {
  const a=[x,y,x+dir*6,y-3,x+dir*10,y-10,x+dir*12,y-11];
  stroke(s,a,clay.dk,5,j);
  stroke(s,a,brass.b,3,j+1,metal);
  stroke(s,[x,y-2,x+dir*6,y-5,x+dir*9,y-10],brass.lt,1,j+1,locked);
  s.rect(x+dir*10-1,y-12,4,3,brass.lt,j+1,metal);
  s.px(x+dir*10-1,y-12,gold.hi,j+1,locked);
}

// 歇山顶的筒瓦随坡面向下张开，檐角下的梁头在同一曲线上。
export function roof(s,cx,y,half,h,lift,p,j,ornate=true) {
  const rib=half>54?7:6;
  const upper=Math.round(half*(ornate ? .62 : .55));
  const rng=noiseSource(5053+cx+h);
  const end=(d)=>Math.round(y+h-lift*(d/half)**4);
  for(let x=cx-half;x<cx+half;x++){
    const d=Math.abs(x-cx),a=Math.max(0,d-upper)/(half-upper);
    const start=Math.floor(y+(h-lift)*a);
    const bottom=end(d);
    s.rect(x,bottom,1,8,p[0],j);
    s.px(x,bottom+2,brass.md,j);
    if((x+3)%rib<3)s.rect(x,bottom+5,1,4,clay.b,j);
    if((x+4)%rib<2)s.px(x,bottom+5,brass.lt,j);
    for(let b=start;b<=bottom;b++){
      const t=(b-y)/h;
      const span=upper+(half-upper)*t;
      const u=Math.floor((x-cx)*half/span+half*2);
      const seam=u%rib;
      const course=(b-y+Math.floor(2*d/half))%8;
      const right=x>cx+half*.62;
      let k=3-(right?1:0)+(t>.62?1:0);
      if(x<cx-half*.5 && t<.62)k++;
      if(seam===1)k++;
      else if(seam===0 || seam===rib-1)k--;
      if(course<2 && seam>2)k--;
      if(course===2 && seam<=2)k++;
      if(t<.15)k--;
      if(rng()<.055 && k>2)k--;
      s.px(x,b,color(p,k),j+1);
    }
    s.px(x,bottom-2,p[5],j+1);
    s.rect(x,bottom,1,2,ornate?brass.b:p[2],j+1);
  }
  for(let x=cx-half+3;x<cx+half-1;x+=rib){
    const b=end(Math.abs(x-cx));
    s.disc(x,b+1,2,2,p[1],j+2);
    s.rect(x-1,b,2,2,p[5],j+2);
  }
  for(const dir of [-1,1]){
    const x=cx+dir*(half-2),u=cx+dir*upper;
    const a=[u,y,x,end(half)];
    stroke(s,a,p[0],6,j+2);
    stroke(s,a,ornate?brass.b:p[4],4,j+3,ornate?metal:0);
    stroke(s,[u,y-2,x,end(half)-2],ornate?brass.lt:p[6],1,j+3,locked);
    if(ornate){
      finial(s,x-12*dir,end(half)+3,dir,j+4);
      for(const off of [0,.33,.66]){
        const bx=Math.round(u+(x-u)*off), by=Math.round(y+(h-lift)*off);
        s.disc(bx,by,3,3,brass.md,j+5,metal);
        s.rect(bx-1,by-2,3,2,brass.lt,j+5,metal);
      }
    }
  }
  beam(s,cx-upper-3,y-3,2*upper+6,7,palette(p),j+5);
  s.rect(cx-upper-3,y-4,2*upper+4,2,ornate?brass.lt:p[5],j+5);
  for(let x=cx-upper;x<cx+upper;x+=9)s.rect(x,y-2,2,4,p[1],j+5);
  if(ornate)for(const side of [-1,1])finial(s,cx+side*(upper-2),y,side,j+6);
}
function palette(p){return {dk:p[0],md:p[1],b:p[3],lt:p[5],hi:p[6]};}

export function terrace(s,cx,y,w,h,landing,steps){
  const l=cx-w/2,r=cx+w/2;
  face(s,[l,y+h-14,l+5,y+4,r-4,y+4,r,y+h-14,r-4,y+h,l+5,y+h],stone.dk,1);
  s.rect(l+2,y+9,w-4,h-12,base.md,1);
  s.rect(l+3,y+8,w-6,h-14,base.b,2);
  const rng=noiseSource(w*19);
  for(let i=0;i<26;i++){
    const x=l+4+Math.floor(rng()*(w-16)),v=y+6+Math.floor(rng()*(h-12));
    s.rect(x,v,1+Math.floor(rng()*7),1,rng()>.5?base.lt:base.md,2);
  }
  face(s,[l+7,y,r-7,y,r,y+11,l,y+11],base.lt,2);
  beam(s,l+1,y+10,w-2,6,base,3);
  for(let x=l+9;x<r-5;x+=15){
    s.rect(x,y+16,2,Math.max(2,h-21),base.md,3);
    s.rect(x+2,y+16,1,Math.max(2,h-22),base.lt,3);
  }
  beam(s,l+2,y+h-7,w-4,5,base,3);
  const dh=Math.floor((h+3)/steps);
  for(let k=0;k<steps;k++){
    const half=Math.floor(landing/2)+k;
    const yy=y+3+k*dh;
    beam(s,cx-half,yy,2*half,dh+1,base,4);
    s.rect(cx-half,yy,2*half-2,Math.min(3,dh-2),base.lt,4);
    s.rect(cx-half,yy,half-1,1,base.hi,4);
  }
  for(const side of [-1,1]){
    const near=cx+side*(landing/2+2), far=cx+side*(landing/2+steps+4);
    stroke(s,[near,y+6,far,y+6+(steps-1)*dh],base.dk,7,5);
    stroke(s,[near,y+5,far,y+4+(steps-1)*dh],brass.b,4,5);
    stroke(s,[near-1,y+4,far-1,y+4+(steps-1)*dh],brass.lt,2,5);
  }
}
function balustrade(s,x,y,w,segments,j){
  const step=Math.floor(w/segments);
  for(let i=0;i<segments;i++){
    const u=x+step*i;
    s.rect(u,y+5,step,6,base.md,j);
    for(let k=2;k<step;k+=4)s.rect(u+k,y+4,2,8,base.lt,j);
  }
  beam(s,x-2,y,w+4,4,base,j+1);
  beam(s,x-2,y+10,w+4,4,base,j+1);
  for(let i=0;i<=segments;i++){
    const u=x+i*step;
    box(s,u-3,y-3,6,19,base,j+2);
    s.rect(u-4,y-3,8,3,base.dk,j+3);
    s.disc(u,y-5,4,3,base.lt,j+3);
    s.rect(u-2,y-7,3,2,base.hi,j+3);
  }
}

function lamp(s,x,y,p,j){
  s.rect(x-1,y-5,2,8,brass.b,j);
  s.rect(x-1,y+10,2,9,p.b,j);
  s.rect(x-2,y+17,4,3,p.lt,j);
  s.disc(x,y+6,6,7,p.md,j+1);
  s.disc(x-1,y+5,5,6,p.b,j+1);
  s.rect(x-3,y+1,6,9,'#f98d3a',j+1);
  s.rect(x-3,y+1,3,8,'#ffda66',j+1);
  s.rect(x-2,y+2,2,4,'#fff6ad',j+1,locked);
  for(const k of [-2,11])beam(s,x-4,y+k,9,3,brass,j+2);
}

function shrub(s,x,y,j){
  s.disc(x+1,y+2,10,4,stone.dk,j);
  box(s,x-6,y-7,13,10,celadon,j+1);
  beam(s,x-8,y-9,16,5,celadon,j+1);
  s.line(x,y-8,x-2,y-19,clay.b,j+1,0,3);
  for(const [u,v,r] of [[0,-17,9],[5,-13,7],[-6,-15,6],[-1,-21,7]]){
    s.disc(x+u,y+v,r,5,pine.dk,j+2,organic);
    s.disc(x+u-1,y+v-2,r-1,4,pine.b,j+2,organic);
    s.rect(x+u-4,y+v-5,5,2,pine.lt,j+2,organic);
    s.px(x+u-3,y+v-5,pine.hi,j+2,organic);
  }
}
function lion(s,x,y,j,side){
  cap(s,x-9,y-4,19,base,j);
  box(s,x-8,y-12,17,9,base,j+1);
  s.disc(x,y-18,8,8,brass.md,j+2,metal);
  for(const k of [-1,1]){
    box(s,x+4*k-3,y-18,6,6,brass,j+3,metal);
    s.disc(x+6*k,y-28,4,5,brass.b,j+3,metal);
    s.rect(x+6*k-2,y-33,3,2,brass.hi,j+3,metal);
  }
  s.disc(x-side,y-25,8,7,brass.b,j+4,metal);
  for(const k of [-1,1]) {
    s.rect(x+3*k-2-side,y-26,4,3,brass.dk,j+4,locked);
    s.px(x+3*k-1-side,y-26,jade.lt,j+4,locked);
    s.rect(x+3*k-2-side,y-29,4,2,brass.lt,j+4,metal);
  }
  s.disc(x-side*2,y-22,4,3,brass.lt,j+4,metal);
  s.rect(x-side*2-1,y-24,3,2,brass.md,j+4,locked);
  gem(s,x-side,y-30,3,celadon,j+5,false);
}

function palace(s) {
  terrace(s,96,151,180,39,40,6);
  wall(s,21,65,150,90,6);
  // 进深的门廊与格栅帘，不把整片墙刷成单色。
  for(let i=0;i<6;i++){
    const x=27+24*i;
    if(i===2 || i===3)continue;
    lattice(s,x,108,16,26,8);
    box(s,x-1,138,18,12,rose,9);
    s.rect(x+3,141,9,4,ash.md,10);
  }
  for(const side of [-1,1]){
    const u=side<0?75:98;
    box(s,u,104,20,49,rose,9);
    box(s,u+3,108,14,25,clay,10);
    s.rect(u+5,110,10,20,'#532d2c',10);
    for(let x=u+6;x<u+16;x+=4)s.rect(x,110,1,19,brass.b,10);
    for(let y=111;y<129;y+=5)s.rect(u+5,y,10,1,brass.b,10);
    s.rect(u+4,138,12,10,rose.md,10);
    rivet(s,96+side*6,135,gold,12);
  }
  for(const x of [22,47,71,121,145,170])post(s,x,94,62,5,11);
  beam(s,16,91,160,8,rose,13);
  s.rect(18,94,154,2,brass.b,13);
  for(const x of [22,47,71,121,145,170]) {
    stroke(s,[x-9,96,x,104,x+9,96],celadon.b,3,14);
    s.rect(x-3,98,6,5,brass.b,15);
  }
  roof(s,96,53,90,34,14,glaze,16);
  // 二层立面和收窄的脊顶。
  wall(s,46,33,100,29,23);
  for(let i=0;i<5;i++)lattice(s,50+i*20,43,12,12,24,true);
  for(const x of [46,66,86,106,126,146])s.rect(x-2,39,4,19,rose.b,26);
  beam(s,41,55,110,6,rose,27);
  roof(s,96,17,73,22,13,glaze,28);
  for(const x of [47,145])lamp(s,x,108,rose,37);
  beam(s,74,88,44,18,brass,40);
  s.rect(77,90,38,12,glaze[1],41);
  for(const x of [83,109])stroke(s,[x-3,97,x,94,x+3,97,x,99,x-3,97],brass.lt,1,42,locked);
  gem(s,96,96,6,jade,43,false);
  gem(s,96,12,7,jade,44,false);
  for(const side of [-1,1]){
    balustrade(s,side<0?14:128,157,50,3,46);
    lion(s,96+side*35,176,52,side);
    shrub(s,96+side*76,176,59);
  }
}

function cauldron(s,x,y,j,f){
  for(const a of [-1,1]){
    const h=x+a*13;
    stroke(s,[h,y-9,x+a*21,y-13,x+a*22,y-23,x+a*16,y-23,x+a*16,y-17],brass.dk,6,j);
    stroke(s,[h-1,y-10,x+a*21-1,y-14,x+a*22-1,y-24,x+a*16-1,y-24,x+a*16-1,y-17],brass.lt,2,j+1,metal);
    stroke(s,[x+a*7,y+5,x+a*12,y+13,x+a*15,y+13],brass.md,6,j,metal);
    stroke(s,[x+a*7-1,y+4,x+a*12-1,y+11,x+a*15,y+11],brass.lt,2,j+1,metal);
  }
  s.disc(x,y-5,16,14,celadon.dk,j+2,metal);
  s.disc(x-1,y-7,15,13,celadon.md,j+2,metal);
  s.disc(x-3,y-8,12,10,celadon.b,j+2,metal);
  s.rect(x-11,y-11,6,5,celadon.lt,j+2,metal);
  beam(s,x-17,y-17,34,5,brass,j+3);
  s.disc(x,y-16,16,5,brass.md,j+3,metal);
  s.disc(x,y-19,13,5,celadon.b,j+4,metal);
  s.rect(x-9,y-21,9,2,celadon.lt,j+4,locked);
  cap(s,x-5,y-26,11,brass,j+4);
  gem(s,x,y-29,4,jade,j+5,false);
  // 炉身透孔与侧面云纹。
  s.rect(x-11,y-4,21,10,brass.md,j+4);
  s.rect(x-9,y-3,17,8,'#6a2723',j+4);
  for(let i=0;i<3;i++){
    const h=3+(i+f)%3;
    s.rect(x+i*5-7,y+3-h,4,h+1,'#ec5826',j+5);
    s.rect(x+i*5-7,y+5-h,3,h-1,'#ffc640',j+5);
  }
  s.rect(x-5,y+3,8,1,'#fff8a9',j+5,locked);
  gem(s,x,y-8,4,brass,j+5,false);
}
function hall(s,f) {
  terrace(s,64,105,120,22,28,4);
  wall(s,17,37,94,68,6);
  for(const x of [22,91])lattice(s,x,66,15,28,7);
  for(const x of [16,39,89,112])post(s,x,49,60,4,9,clay);
  beam(s,11,48,106,7,rose,10);
  for(const x of [16,39,89,112])gem(s,x,58,4,brass,11,false);
  roof(s,64,20,59,26,12,tile,12);
  s.disc(64,13,7,6,brass.b,20,metal);
  s.disc(64,9,4,5,brass.lt,21,metal);
  s.rect(61,6,3,3,brass.hi,22,metal);
  for(const x of [26,102])lamp(s,x,57,rose,24);
  cauldron(s,64,93,29,f);
  for(const x of [15,113])shrub(s,x,114,38);
  // 入炉灵气在檐下向两侧弯曲。
  for(let i=0;i<3;i++){
    const u=48+i*8+2*f,v=68-i*5-f;
    s.disc(u,v,3,2,celadon.lt,45,MAT.CRYSTAL);
    s.px(u-1,v-1,jade.hi,45,locked);
  }
}

export function registerCourtyardArt(bank) {
  if(!bank?.buildings || typeof document==='undefined')return;
  const b=bank.buildings;
  b.palace=b.sect_palace=make(192,200,palace);
  b.sect_palace.lamplights=[[47,113],[145,113]];
  for(let f=0;f<2;f++) {
    const frame=b['alchemy_hall_'+f]=make(128,136,s=>hall(s,f));
    frame.lamplights=[[26,62],[102,62],[64,94]];
  }
  b.alchemy_hall=b.alchemy_hall_0;
}
