// 投影和实景共用同一座工程。图纸、施工、停机与运转使用固定地脚、左上受光。
import { MAT, ramp } from './pixelKernel.js';
import { art, box, face, stroke, gem, rivet, metal, organic, noiseSource,
  ink, stone, bronze, gold, jade, ice, ember, crystal } from './pixelCraft.js';

const steel=ramp('#627890'),chalk=ramp('#becad1'),mint=ramp('#51d1bd');
const navy=ramp('#30465e'),verdigris=ramp('#32717e'),rust=ramp('#98473d');
const honey=ramp('#d29336'),pine=ramp('#44715a'),amethyst=ramp('#8f72bb');
const cuts=ramp('#493e43');
const twoPi=Math.PI*2;

function arc(s,x,y,a,b,start,end,color,n,part,angle=0) {
  const u=Math.cos(angle),v=Math.sin(angle);
  const count=Math.max(4,Math.ceil((end-start)*Math.max(a,b)*0.42));
  let x0,y0;
  for (let i=0;i<=count;i++) {
    const t=start+(end-start)*i/count;
    const px=Math.round(x+a*Math.cos(t)*u-b*Math.sin(t)*v);
    const py=Math.round(y+b*Math.sin(t)*u+a*Math.cos(t)*v);
    if(i) s.line(x0,y0,px,py,color,part,metal,n);
    x0=px; y0=py;
  }
}

function drum(s,x,y,a,b,h,p,part) {
  s.disc(x,y+h,a,b,p.dk,part,metal);
  s.rect(x-a,y,2*a+1,h,p.md,part,metal);
  s.disc(x,y+h-3,a,b,p.md,part,metal);
  for(let i=-a+2;i<=a-2;i++) {
    const offset=Math.round(b*Math.sqrt(1-i*i/(a*a)));
    const col=i<a*.24?i%13===0?p.md:i<-a*.32&&i>-a*.6?p.lt:p.b:p.md;
    s.rect(x+i,y+offset,1,h-2,col,part,metal);
  }
  s.disc(x,y,a,b,p.b,part,metal);
  arc(s,x,y,a-1,b-1,Math.PI*.7,Math.PI*1.9,p.lt,2,part);
  arc(s,x,y,a-1,b-1,0,Math.PI*.7,p.md,2,part);
}

function cautions(s,x,y,w,part) {
  box(s,x,y,w,9,navy,part,metal,1);
  for(let k=2;k<w-6;k+=10) {
    stroke(s,[x+k,y+6,x+k+5,y+1],honey.b,4,part,metal);
    stroke(s,[x+k+1,y+5,x+k+4,y+2],honey.lt,1,part,metal);
  }
}

function strut(s,x,y,w,h,p,part) {
  const l=x+3,r=x+w-4;
  for(let i=0;i<h-13;i+=20) {
    const b=y+Math.min(i+20,h-2);
    stroke(s,[l,y+i,r,b,l,b,r,y+i],p.md,4,part,metal);
    stroke(s,[l,y+i,r,b],p.lt,2,part,metal);
    box(s,l,y+i,w-6,4,p,part,metal,1);
  }
  for(const a of [x,x+w-6]) box(s,a,y,6,h,p,part,metal,1);
  for (const a of [x+3,x+w-3]) for (let i=4;i<h;i+=20) rivet(s,a,y+i,bronze,part);
}

function deck(s,w,p) {
  const c=w/2;
  face(s,[6,109,31,83,w-31,83,w-6,109,w-6,163,w-27,182,27,182,6,163],ink.md,1,metal);
  for(const x of [16,w-49]) box(s,x,151,33,32,steel,2,metal);
  box(s,31,156,w-62,27,navy,3,metal);
  box(s,36,174,w-72,5,steel,4,metal);
  for(let i=42;i<w-42;i+=9) {
    if (Math.abs(i-c)<28) continue;
    box(s,i,159,6,14,steel,4,metal,1);
    rivet(s,i+3,164,bronze,5);
  }
  face(s,[6,102,31,77,w-31,77,w-6,102,w-6,144,w-26,160,26,160,6,144],steel.md,5,metal);
  face(s,[7,102,32,77,w-31,77,w-7,102,w-7,135,w-27,153,27,153,7,135],steel.b,6,metal);
  stroke(s,[8,134,8,102,32,78,w-32,78,w-9,102],chalk.b,3,6,metal);
  stroke(s,[21,132,21,110,40,91,w-40,91,w-21,110,w-21,132,w-39,146,39,146,21,132],navy.md,4,6,metal);
  for(let i=32;i<w-24;i+=16) {
    if (Math.abs(i-c)<25) continue;
    s.rect(i,111,2,32,steel.md,6,metal);
    rivet(s,i+4,140,chalk,6);
  }
  for(const x of [13,w-47]) {
    s.box25D(x,126,34,29,15,p,7,metal,{rivets:true});
    box(s,x+3,141,28,12,ink,8,metal);
    for(let k=0;k<4;k++) s.rect(x+7+5*k,144,3,5,steel.b,8,metal);
    s.rect(x+3,134,27,2,p.lt,8,metal);
    cautions(s,x,156,34,9);
  }
  for(let i=0;i<4;i++) s.box25D(c-18-i*2,155+8*i,36+i*4,5,4,steel,9,metal);
  for (const d of [-1,1]) stroke(s,[c+19*d,154,c+25*d,183],bronze.lt,3,9,metal);
}

function buildFrame(s,w,kind,stage) {
  const c=w/2,p=kind==='terraforming_nexus'?verdigris:kind==='planetary_dome'?crystal:kind==='rocket_starport'?rust:honey;
  deck(s,w,steel);
  if(stage===1) {
    for(const x of [c-39,c+21]) s.box25D(x,93,18,29,8,ink,10,metal,{rivets:true});
    for(let i=0;i<4;i++) {
      const a=i*1.57+0.78,x=Math.round(c+42*Math.cos(a)),y=Math.round(116+24*Math.sin(a));
      box(s,x-6,y-23,12,26,ink,10,metal);
      box(s,x-7,y-20,14,7,bronze,10,metal);
      s.rect(x-4,y-21,8,3,ember.lt,11,metal);
    }
    drum(s,c,109,31,17,12,navy,11);
    s.disc(c,108,23,12,ink.md,12,metal);
    stroke(s,[c-17,107,c+17,107],p.b,4,13,metal);
    stroke(s,[c,98,c,117],p.lt,4,13,metal);
  } else {
    const span=kind==='rocket_starport'?62:48;
    const cap=kind==='orbital_railcannon'?68:47;
    for (const x of [c-span,c+span-16]) strut(s,x,cap,17,136-cap,steel,10);
    drum(s,c,122,44,22,16,p,11);
    drum(s,c,113,30,14,13,navy,12);
    for (const x of [c-17,c+8]) {
      box(s,x,cap+13,10,99-cap,steel,13,metal);
      box(s,x+2,cap+18,4,84-cap,p,14,metal,1);
    }
    s.box25D(c-span-4,cap,span*2+8,10,9,honey,15,metal);
    cautions(s,c-span+4,cap+8,span*2-8,16);
    box(s,c-10,cap-15,20,15,navy,16,metal);
    box(s,c-8,cap-11,10,9,ice,17,metal);
  }
  // 可拆卸的铜色吊塔。塔臂下的吊钩对应当期安装位。
  const top=stage===1?55:16;
  strut(s,17,top+11,25,117-top,honey,18);
  s.box25D(10,top,91,8,8,honey,19,metal,{rivets:true});
  box(s,14,top-7,23,9,navy,19,metal);
  stroke(s,[34,top-6,98,top],steel.b,2,19,metal);
  for(const a of [74,81]) s.rect(a,top+14,2,21,steel.lt,20,metal);
  box(s,72,top+32,13,8,bronze,21,metal);
  stroke(s,[78,top+38,78,top+45,82,top+47,87,top+44],chalk.b,3,21,metal);
  for(const x of [14,w-43]) {
    s.box25D(x,122,28,18,8,bronze,21,metal,{rivets:true});
    cautions(s,x-2,131,32,22);
  }
}

function nexus(s,f) {
  const alive=f>=0,p=alive?jade:steel;
  deck(s,192,verdigris);
  // 双层日晷，内圈绕着缩景山河运行。
  const tilt=-0.18;
  for (const [r,t] of [[71,57],[61,48]]) {
    arc(s,96,85,r,t,Math.PI,2*Math.PI,ink.md,11,10,tilt);
    arc(s,96,84,r,t,Math.PI,2*Math.PI,bronze.b,7,10,tilt);
    arc(s,96,83,r,t,Math.PI,1.69*Math.PI,gold.lt,2,10,tilt);
    for(let i=0;i<12;i++) {
      const a=Math.PI+i*Math.PI/12, x=Math.round(96+Math.cos(a)*r+Math.sin(a)*t*.18);
      const y=Math.round(85+Math.sin(a)*t-Math.cos(a)*r*.18);
      if(i%3===0) gem(s,x,y,6,p,11,false);
      else rivet(s,x,y,bronze,11);
    }
  }
  drum(s,96,130,64,28,21,navy,12);
  drum(s,96,120,62,29,12,bronze,13);
  drum(s,96,112,55,24,14,verdigris,14);
  s.disc(96,111,48,19,p.md,15,metal);
  s.disc(94,110,46,16,p.b,15,metal);
  for(let i=0;i<3;i++){
    const x=[69,120,95][i],y=[106,108,116][i],h=[44,45,75][i];
    face(s,[x-25,y,x-19,y-10,x-13,y-h+22,x-6,y-h+12,x,y-h,x+9,y-h+18,x+13,y-23,x+22,y],pine.md,16+i,organic);
    face(s,[x-25,y,x-14,y-h+22,x,y-h,x-1,y-12,x-8,y-2],p.b,16+i,organic);
    stroke(s,[x-14,y-h+23,x-3,y-h+9,x-7,y-19],pine.lt,4,16+i,organic);
    for(let k=0;k<3;k++){
      const yy=y-k*10-4;
      stroke(s,[x-21+k*3,yy-4,x-7,yy,x+7,yy-1,x+16-k*3,yy-6],pine.dk,5,17+i,organic);
      stroke(s,[x-20+k*3,yy-5,x-7,yy-1,x+5,yy-2],pine.lt,3,17+i,organic);
    }
  }
  if (alive) {
    for(let k=0;k<5;k++) {
      const x=92+2*k;
      stroke(s,[x,92,x+1,111,x+7,126],k%2?ice.b:mint.lt,2,20,organic);
      s.rect(x,99+4*((k+f)%4),2,5,ice.hi,20,organic);
    }
    for(let i=0;i<4;i++) s.disc(91+5*i,127+(f+i)%3,5,2,i%2?ice.b:mint.lt,21,organic);
  }
  for (const d of [-1,1]) {
    const x=96+d*61;
    drum(s,x,122,13,6,17,bronze,22);
    drum(s,x,91,8,4,31,navy,22);
    box(s,x-3,96,6,20,p,23,metal,1);
    gem(s,x,88,10,p,23,false);
  }
  for(let i=0;i<7;i++) {
    const a=0.37+i*0.40;
    const x=Math.round(96+52*Math.cos(a)),y=Math.round(123+31*Math.sin(a));
    box(s,x-5,y-7,10,15,navy,24,metal);
    box(s,x-3,y-5,6,8,alive?(i+f)%3===0?ice:jade:stone,25,metal,1);
  }
  gem(s,96,155,12,p,26,false);
}

function railgun(s,f) {
  deck(s,192,navy);
  drum(s,91,125,65,30,24,steel,10);
  drum(s,91,116,58,26,15,navy,11);
  for (let i=0;i<12;i++) {
    const t=i*Math.PI/6;
    const x=Math.round(91+49*Math.cos(t)),y=Math.round(116+20*Math.sin(t));
    s.box25D(x-6,y-6,12,9,6,bronze,12,metal,{rivets:true});
  }
  for (let i=0;i<3;i++) {
    const x=21+i*18;
    drum(s,x,78-i*4,9,6,36,steel,13);
    box(s,x-6,83-i*4,6,21,ink,14,metal);
    for(let a=0;a<3;a++) s.rect(x-5,85-i*4+a*6,4,3,f<0?stone.md:f===a%2?ice.lt:jade.b,14,metal);
  }
  // 两列电极与绝缘垫片，炮管沿对角线指向东上方。
  const P=(x,y)=>[Math.round(66+x*.70+y*.72),Math.round(114-x*.72+y*.70)];
  const bar=(a,b,c,d,col,n,part)=>stroke(s,[...P(a,b),...P(c,d)],col,n,part,metal);
  bar(1,0,122,0,ink.md,42,15);
  bar(0,0,124,0,steel.b,35,15);
  bar(2,0,127,0,ink.dk,18,16);
  bar(12,0,132,0,f<0?steel.md:mint.b,8,16);
  if (f>=0) bar(40+f*28,0,61+f*28,0,ice.hi,4,16);
  for (const side of [-1,1]) {
    const y=side*16;
    bar(25,y,126,y,navy.md,14,17);
    bar(23,y-1,124,y-1,chalk.b,11,17);
    bar(24,y-5,126,y-5,chalk.hi,3,17);
    for (let j=0;j<5;j++) {
      const x=44+17*j;
      bar(x,y-7,x,y+7,bronze.md,9,18);
      bar(x+2,y-5,x+2,y+5,honey.lt,3,18);
    }
    bar(121,y-9,121,y+8,ink.md,17,19);
    bar(124,y-8,124,y+7,steel.lt,11,19);
    bar(125,y-5,125,y+4,f<0?steel.md:jade.lt,4,19);
  }
  bar(-7,-1,39,-1,ink.md,56,20);
  bar(-6,-4,37,-4,steel.b,45,20);
  bar(-5,-17,40,-17,chalk.b,8,20);
  bar(25,-24,25,19,navy.b,12,21);
  bar(26,-19,26,14,honey.b,6,21);
  s.disc(80,124,27,26,navy.md,22,metal);
  s.disc(77,121,23,23,honey.b,22,metal);
  s.disc(77,121,18,18,ink.b,22,metal);
  s.disc(77,121,14,14,steel.b,23,metal);
  gem(s,77,121,10,f<0?stone:f===1?ice:jade,24,false);
  for (const x of [105,132]) {
    s.box25D(x,119,22,22,12,navy,25,metal,{rivets:true});
    for(let i=0;i<4;i++) s.rect(x+4,128+i*4,13,2,i===f?mint.lt:steel.b,26,metal);
  }
}

function dome(s,f) {
  deck(s,192,steel);
  const core=f<0?stone:ice;
  drum(s,96,126,63,25,26,navy,10);
  drum(s,96,117,61,25,14,steel,11);
  drum(s,96,110,51,21,12,bronze,12);
  arc(s,96,104,69,78,Math.PI,twoPi,navy.md,14,13);
  arc(s,96,103,69,78,Math.PI,twoPi,core.b,8,13);
  arc(s,96,102,69,78,Math.PI,Math.PI*1.57,chalk.hi,3,13);
  for(let i=0;i<9;i++){
    const a=Math.PI+i*Math.PI/8;
    const x=Math.round(96+69*Math.cos(a)),y=Math.round(104+78*Math.sin(a));
    s.disc(x,y,6,6,bronze.b,14,metal);
    gem(s,x,y,4,i%2===f?jade:core,15,false);
  }
  drum(s,96,105,37,14,20,navy,15);
  s.disc(96,82,36,37,navy.md,16,metal);
  s.disc(95,80,32,34,core.md,16,metal);
  s.disc(93,76,28,29,core.b,16,MAT.CRYSTAL);
  s.disc(86,67,19,16,core.lt,16,MAT.CRYSTAL);
  for (let i=0;i<4;i++) {
    const x=74+i*9;
    stroke(s,[x,73-i*2,x+1,63-i*2,x+7,57-i*2],core.hi,2,17,MAT.CRYSTAL);
  }
  for (let i=0;i<2;i++) {
    const theta=(i?1:-1)*(0.45+Math.max(0,f)*0.09);
    arc(s,96,82,52,20,0,Math.PI,navy.md,8,18,theta);
    arc(s,96,80,52,20,0,Math.PI,bronze.lt,4,18,theta);
  }
  gem(s,96,83,16,core,19,false);
  for (const d of [-1,1]) {
    const x=96+d*57;
    s.box25D(x-11,83,22,52,12,steel,20,metal,{rivets:true});
    box(s,x-5,89,10,45,navy,21,metal);
    box(s,x-3,94,6,33,core,21,metal,1);
    drum(s,x,79,13,6,10,bronze,22);
    gem(s,x,72,11,core,22,false);
  }
  for(let i=-2;i<=2;i++) {
    const x=96+23*i,y=142-i*i*3;
    s.box25D(x-9,y-6,19,18,6,navy,23,metal);
    box(s,x-5,y-1,11,12,core,24,metal);
  }
  gem(s,96,19,12,core,24,false);
}

function gantry(s,f) {
  deck(s,320,navy);
  const light=f<0?steel:mint;
  for(const x of [18,264]) {
    drum(s,x+19,69,18,10,56,chalk,11);
    for(const y of [72,98]) drum(s,x+19,y,19,8,7,rust,12);
    drum(s,x+19,55,11,5,15,steel,13);
    box(s,x+14,47,10,9,bronze,14,metal);
    box(s,x+10,84,9,14,navy,14,metal);
    s.rect(x+12,86,4,8,light.lt,14,metal);
  }
  for(const x of [67,217]) {
    const left=x<160,top=left?11:37;
    strut(s,x,top+16,36,121-top,left?rust:steel,15);
    s.box25D(x-7,top,50,13,11,navy,16,metal,{rivets:true});
    for(let i=0;i<4;i++) box(s,x+1+i*9,top+5,6,11,i%2===f?ice:light,17,metal,1);
    box(s,x+3,top-6,7,8,bronze,17,metal);
    for(let j=0;j<(left?3:2);j++){
      const y=top+27+32*j;
      const start=left?x+30:x-32;
      s.box25D(start,y,39,8,6,steel,18,metal);
      stroke(s,[x+12,y+31,start+(left?36:2),y+14],steel.md,5,18,metal);
      cautions(s,start,y+4,40,19);
    }
    s.box25D(x-11,113,57,26,9,steel,19,metal,{rivets:true});
    box(s,x-5,120,45,12,navy,20,metal);
    for(let i=0;i<6;i++) s.rect(x-2+i*7,122,4,6,i%3===f?light.lt:steel.lt,21,metal);
  }
  for(const d of [-1,1]) {
    const x=160+d*41;
    stroke(s,[x+d*64,132,x+d*63,146,x,146,x,136],navy.md,8,22,metal);
    stroke(s,[x+d*64,132,x+d*63,144,x,144,x,136],bronze.lt,4,22,metal);
  }
  drum(s,160,135,53,21,17,navy,23);
  drum(s,160,126,46,18,10,steel,24);
  s.disc(160,125,34,12,ink.dk,25,metal);
  arc(s,160,125,40,15,0,twoPi,bronze.b,4,25);
  for(let i=0;i<16;i++){
    const a=i*Math.PI/8;
    const x=Math.round(160+39*Math.cos(a)),y=Math.round(125+15*Math.sin(a));
    s.disc(x,y,2,2,f===i%2?ice.lt:light.b,26,metal);
  }
  for(const x of [76,194]) {
    s.box25D(x,140,50,21,12,navy,27,metal,{rivets:true});
    box(s,x+3,141,44,13,steel,28,metal);
    for(let i=0;i<3;i++) s.rect(x+6+i*13,144,10,6,i%2===f?light.lt:light.b,29,metal);
    for(let j=0;j<6;j++) box(s,x+4+j*7,157,5,11,steel,29,metal,1);
  }
}

function rocket(s,f) {
  for (const d of [-1,1]) {
    const x=32+d*18;
    face(s,[x,42,x+7,55,x+7,91,x+13*d,107,x-7,104,x-7,57],rust.md,1,metal);
    drum(s,x,57,7,4,44,chalk,2);
    face(s,[x-7,57,x-4,47,x,42,x+6,55,x+7,58],rust.b,2,metal);
    s.rect(x-5,64,4,26,chalk.hi,2,metal);
    s.rect(x-6,88,12,7,rust.lt,2,metal);
    box(s,x-6,98,13,11,steel,3,metal);
    s.rect(x-4,106,8,3,f?gold.lt:ember.b,3,metal);
  }
  face(s,[20,37,25,16,32,5,39,16,44,37],chalk.md,5,metal);
  face(s,[20,37,25,16,32,5,35,27,34,38],chalk.lt,5,metal);
  drum(s,32,33,12,4,64,chalk,6);
  box(s,20,31,25,7,rust,7,metal);
  box(s,20,63,25,5,bronze,7,metal);
  for(let i=0;i<3;i++) s.rect(23+i*7,72,3,13,steel.md,7,metal);
  s.disc(32,49,8,8,navy.md,8,metal);
  gem(s,32,49,6,ice,9,false);
  for(let j=0;j<3;j++) box(s,21+j,89+6*j,23-2*j,7,navy,9,metal);
  face(s,[25,106,39,106,44,118,20,118],steel.b,10,metal);
  s.rect(24,110,4,7,chalk.b,10,metal);
  box(s,20,116,24,8,ink,11,metal);
  s.rect(22,118,20,3,f===1?gold.lt:ember.b,11,metal);
}

function wreck(s,f) {
  const random=noiseSource(611);
  for(let i=0;i<5;i++) s.disc(96,141-i,89-i*6,46-i*5,i===0?cuts.md:i===1?cuts.b:cuts.dk,1,organic);
  for (let k=0;k<36;k++) {
    const a=k*twoPi/36;
    const x=Math.round(96+83*Math.cos(a)),y=Math.round(136+39*Math.sin(a));
    s.disc(x,y,3+Math.floor(random()*5),3+Math.floor(random()*3),x<94&&y<147?steel.b:cuts.md,2,organic);
  }
  face(s,[20,138,59,60,75,73,78,49,107,72,145,16,176,27,161,83,111,126,91,147,53,146],navy.md,4,metal);
  face(s,[25,125,54,60,72,78,91,66,101,83,45,134],steel.b,5,metal);
  stroke(s,[35,122,54,64,68,82,96,76],steel.lt,4,5,metal);
  face(s,[26,121,54,54,63,70,56,104],chalk.b,6,metal);
  stroke(s,[25,119,54,54,62,68],chalk.lt,4,6,metal);
  face(s,[84,96,146,19,169,28,148,74,117,99,110,85,98,117],chalk.b,6,metal);
  stroke(s,[98,81,142,26,155,24],chalk.hi,4,6,metal);
  stroke(s,[126,47,153,65],rust.b,8,6,metal);
  stroke(s,[135,37,157,52],navy.md,4,6,metal);
  face(s,[123,79,172,103,166,133,105,122],navy.md,7,metal);
  stroke(s,[124,81,168,106,166,130],steel.lt,4,7,metal);
  for (let i=0;i<4;i++) stroke(s,[119+i*9,89+i*5,113+i*10,115+i*3],navy.b,4,7,metal);
  for(const [x,y,r] of [[87,110,24],[50,133,14],[149,35,12]]) {
    s.disc(x,y,r,r,ink.md,8,metal);
    arc(s,x,y,r-3,r-3,0,twoPi,steel.b,4,9);
    gem(s,x,y,r-8,f?amethyst:crystal,10,false);
  }
  for(const [x,y] of [[29,136],[107,92],[123,132],[64,96]]) {
    const v=f?2:0;
    face(s,[x-7,y,x-9,y-15-v,x-2,y-11,x+4,y-27+v,x+10,y-8,x+6,y],ember.b,13,organic);
    s.disc(x+1,y-6,4,7,gold.lt,14,organic);
    s.rect(x+3,y-20-v,3,5,ember.lt,14,organic);
  }
  for(const [x,y] of [[48,155],[135,152],[115,163],[69,160]]) {
    s.box25D(x,y,14,8,5,navy,15,metal,{rivets:true});
    box(s,x+3,y,8,5,steel,16,metal,1);
  }
}

function spacePort(s,level) {
  const accent=level===3?honey:level===2?mint:steel;
  const cx=112,cy=79;
  for(const side of [-1,1]) {
    const x=cx+side*70;
    box(s,Math.min(cx,x),cy-5,72,11,navy,2,metal);
    box(s,x-7,cy-24,15,48,bronze,2,metal);
    for (const row of [-1,1]) {
      const y=cy+row*29;
      box(s,x-34,y-11,68,22,steel,4,metal);
      for (let i=0;i<8;i++) {
        const u=x-31+8*i;
        box(s,u,y-9,7,18,navy,5,metal,1);
        s.rect(u+1,y-6,4,11,i%2?crystal.b:ice.md,6,metal);
        s.rect(u+1,y-1,4,1,crystal.lt,6,metal);
      }
    }
    drum(s,x,cy-11,13,6,24,steel,7);
    gem(s,x,cy,8,accent,8,false);
  }
  for(const d of [-1,1]) {
    const y=cy+38*d;
    box(s,cx-8,Math.min(cy,y)-3,16,44,steel,9,metal);
    box(s,cx-27,y-6,54,13,accent,10,metal);
    for(const x of [cx-24,cx+14]) box(s,x,y-11,11,24,navy,10,metal);
  }
  if(level>=2) {
    arc(s,cx,cy,57,54,0,twoPi,navy.md,17,11);
    arc(s,cx,cy-1,57,54,0,twoPi,steel.lt,11,12);
    arc(s,cx,cy,57,54,0,twoPi,accent.b,6,13);
    for(let i=0;i<12;i++) {
      const a=i*Math.PI/6;
      const x=Math.round(cx+57*Math.cos(a)),y=Math.round(cy+54*Math.sin(a));
      s.disc(x,y,7,7,navy.b,14,metal);
      gem(s,x,y,5,ice,15,false);
    }
  }
  if(level>=3) {
    for (const side of [-1,1]) for(const d of [-1,1]){
      const x=cx+side*39,y=cy+d*39;
      stroke(s,[x,y,x+side*15,y+d*24],steel.md,9,16,metal);
      stroke(s,[x-2,y,x+side*15-2,y+d*24],chalk.lt,4,16,metal);
      s.disc(x,y,12,12,navy.md,17,metal);
      gem(s,x,y,9,honey,18,false);
    }
  }
  box(s,cx-6,7,12,42,steel,18,metal);
  box(s,cx-7,116,14,38,steel,18,metal);
  for(const y of [8,27,126,145]) box(s,cx-10,y,20,7,accent,19,metal);
  s.disc(cx,cy,33,33,ink.dk,20,metal);
  arc(s,cx,cy,30,30,0,twoPi,bronze.b,6,21);
  arc(s,cx,cy,22,22,0,twoPi,accent.b,4,21);
  gem(s,cx,cy,17,mint,22,false);
  for (const side of [-1,1]) for(const d of [-1,1]){
    s.box25D(cx+side*22-5,cy+d*22-8,11,11,6,chalk,23,metal);
  }
}

export function registerPlanetWorks(bank) {
  const b=bank.megastructures??={};
  const props=bank.props??={};
  const kinds={terraforming_nexus:nexus,planetary_dome:dome,orbital_railcannon:railgun,rocket_starport:gantry};
  for(const [id,paint] of Object.entries(kinds)) {
    const w=id==='rocket_starport'?320:192;
    for (const stage of [1,2]) b[id+'_s'+stage]=art(w,192,s=>buildFrame(s,w,id,stage),'building');
    for (const f of [-1,0,1]) b[id+(f<0?'_idle':'_s3_'+f)]=art(w,192,s=>paint(s,f),'building');
    b[id]=b[id+'_s3_0'];
  }
  for(const f of [0,1]) {
    b['orbital_rocket_'+f]=art(64,128,s=>rocket(s,f),'building');
    b['crash_wreck_'+f]=art(192,192,s=>wreck(s,f),'building');
  }
  b.orbital_rocket=b.orbital_rocket_0;
  b.crash_wreck=b.crash_wreck_0;
  for(let i=1;i<=3;i++) props['orbitalPier_'+['anchor','ring','fort'][i-1]]=art(224,160,s=>spacePort(s,i));
}
