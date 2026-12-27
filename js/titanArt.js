// 山负古松，海藏星斗，熔炉以熔岩为骨。每帧以关节位置重建形体、鬃毛、鳍骨与裂隙。
import { MAT, PALETTES, ramp } from './pixelKernel.js';
import { art, face, stroke, gold, bronze, jade, lacquer, metal, organic, gem, noiseSource } from './pixelCraft.js';

const white = ramp('#dcd2b3'), fur = ramp('#79523a'), hide = ramp('#452f34'), granite = ramp('#756d60');
const magma = ramp('#493645'), crust = ramp('#70535c'), deep = ramp('#21435e'), fin = ramp('#268d9b');
const foam = ramp('#9ce9df'), bone = ramp('#f3dea3'), coal = '#24172a', ruby = '#fb4929', sun = '#fff396';
const {foliage} = PALETTES;
const BOTH = [-1,1];

function plate(s,x,y,rx,ry,p,k,m=0) {
  const cut = Math.max(3, Math.min(Math.floor(rx*0.45),Math.floor(ry*0.5)));
  const a=x-rx,b=y-ry,c=x+rx,d=y+ry;
  face(s,[a,b+cut,a+cut,b,c-cut,b,c,b+cut,c,d-cut,c-cut,d,a+cut,d,a,d-cut],p.dk,k,m);
  face(s,[a,b+cut,a+cut,b,c-cut,b,c-2,b+cut,c-3,d-cut,c-cut-2,d-3,a+cut,d-3,a,d-cut],p.md,k,m);
  face(s,[a,b+cut,a+cut,b,c-cut,b,c-cut,b+ry,c-cut-5,d-cut,a+cut,d-cut,a,d-cut-4],p.b,k,m);
  face(s,[a,b+cut,a+cut,b,c-cut,b,c-cut-4,b+4,a+cut+1,b+5,a+2,b+ry],p.lt,k,m);
  stroke(s,[a+2,b+cut,a+cut+1,b+1,x-2,b+1],p.hi,2,k,m);
}

function bevel(s,points,p,k,mat=0) {
  face(s,points,p.dk,k,mat);
  const [x,y,a,b,c,d,e,f,g,h]=points;
  face(s,[x,y,a,b,c,d,e,f,(x+g)>>1,h-3],p.md,k,mat);
  face(s,[x,y,a,b,c,d,Math.round((e+x)*0.5),f-1],p.b,k,mat);
  face(s,[x,y,a,b,c,d,a+2,b+5,x+3,y+6],p.lt,k,mat);
  stroke(s,[x,y,a,b],p.hi,2,k,mat);
}

// 以根部和尖端定义角、岩笋和羽片，脊面受光统一朝左上。
function spike(s,x,y,r,u,v,p,k,m=0) {
  const a=Math.atan2(v-y,u-x),dx=Math.round(Math.sin(a)*r),dy=Math.round(-Math.cos(a)*r);
  const l=x+dx,t=y+dy,j=x-dx,b=y-dy;
  const mx=Math.round((x*3+u)*0.25),my=Math.round((y*3+v)*0.25);
  const bright=l*0.6+t*0.7<j*0.6+b*0.7;
  face(s,[l,t,u,v,j,b,x,y],p.dk,k,m);
  face(s,[l,t,u,v,mx,my,x,y],bright?p.lt:p.md,k,m);
  face(s,[j,b,u,v,mx,my,x,y],bright?p.md:p.lt,k,m);
  stroke(s,[bright?l:j,bright?t:b,u,v],p.hi,1,k,m);
}

function taper(s,x,y,tx,ty,w,p,k) {
  stroke(s,[x,y,tx,ty],p.dk,w+2,k,organic);
  stroke(s,[x-1,y-2,tx-1,ty-1],p.b,w-1,k,organic);
  stroke(s,[x-Math.floor(w/3),y-2,tx-Math.floor(w/3),ty-2],p.lt,2,k,organic);
}

function bracer(s,x,y,rx,ry,k,p=bronze) {
  plate(s,x,y,rx,ry,p,k,metal);
  for(const d of BOTH) {
    const j=x+d;
    stroke(s,[j+5*d,y-ry+4,j+12*d,y-1,j+18*d,y-ry+4,j+(rx-3)*d,y-2],p.dk,4,k,metal);
    stroke(s,[j+5*d,y-ry+3,j+12*d,y-2,j+18*d,y-ry+3,j+(rx-3)*d,y-3],d<0?p.hi:p.lt,2,k,metal);
    s.disc(j+(rx-8)*d,y+4,2,2,p.dk,k,metal);
    s.disc(j+(rx-8)*d-1,y+3,1,1,p.hi,k,metal);
  }
  gem(s,x,y,8,gold,k+1,false);
  gem(s,x,y,4,jade,k+2,false);
}

function foot(s,x,y,k,p,nail) {
  plate(s,x,y-20,28,18,p,k);
  for (let i=-2;i<=2;i++) {
    const a=x+i*12,b=y-11-Math.abs(i)*3;
    plate(s,a,b,8,11,p,k+i+4);
    face(s,[a-5,b+2,a,b-1,a+5,b+1,a+4,b+8,a-5,b+8],nail.md,k+i+4);
    face(s,[a-5,b+2,a,b-1,a+4,b+1,a+1,b+5,a-5,b+6],nail.b,k+i+4);
    s.rect(a-4,b+2,4,2,nail.lt,k+i+4);
  }
}

function pine(s,x,y,side) {
  stroke(s,[x,y,x-2*side,y-13,x+10*side,y-20,x+13*side,y-33],fur.dk,5,9);
  stroke(s,[x-2,y,x-3*side,y-14,x+9*side,y-21],fur.lt,2,9);
  for (const [a,b,r] of [[1,16,14],[-8,23,9],[9,30,14],[18,34,9],[7,37,8]]) {
    const X=x+a*side,Y=y-b;
    s.disc(X,Y,r,5,foliage.dk,10,organic);
    s.disc(X-1,Y-2,r-1,4,foliage.md,10,organic);
    s.disc(X-4,Y-4,r-5,3,foliage.b,10,organic);
    s.rect(X-r+1,Y-5,6,2,foliage.lt,10,organic);
  }
}

function ape(s,t) {
  const {breathe:y,spread:a,lift,roar,step}=t;
  const rng=noiseSource(193);
  // 背负悬崖，金色绳结压住腰腹。
  for (const d of BOTH) {
    const px=144+56*d;
    for (let j=0;j<4;j++) {
      const x=px+(j-1)*16*d,v=([43,29,56,61][j]+y+(d>0?6:0));
      bevel(s,[x-24,103+y,x-13,v+7,x+8,v,x+20,v+22,x+22,128+y],granite,j+2);
      for(let i=0;i<7;i++) {
        const n=Math.floor(rng()*23)-10;
        s.rect(x+n,v+10+Math.floor(rng()*25),2,5+Math.floor(rng()*12),i%2?granite.lt:granite.md,3);
      }
    }
    pine(s,144+78*d,y+60+(d>0?7:0),d);
    const z=144+d*37;
    plate(s,z,224+step*d,36,42,hide,12);
    bracer(s,z,248,29,11,14);
    foot(s,z,284,17,fur,granite);
  }
  s.disc(144,153+y,70,85,hide.dk,25,organic);
  for (const d of BOTH) {
    const x=144+d*31;
    s.disc(x,147+y,40,49,fur.md,26,organic);
    s.disc(x-4,141+y,35,45,fur.b,26,organic);
    for(let j=0;j<3;j++) {
      const Y=166+y+j*11;
      stroke(s,[144+d*6,Y,144+d*20,Y+6,144+d*45,Y-2],hide.md,4,27,organic);
      stroke(s,[144+d*6,Y-2,144+d*20,Y+3,144+d*42,Y-4],fur.lt,2,27,organic);
    }
  }
  bracer(s,144,207+y,56,13,29);
  for(let j=-1;j<=1;j++) {
    const x=144+j*22,v=218+y;
    face(s,[x-12,v,x+11,v,x+8,v+28,x,v+33,x-10,v+30],lacquer.md,32+j);
    stroke(s,[x-8,v,x-7,v+25,x,v+28,x+5,v+25],gold.b,2,32+j);
    stroke(s,[x,v+4,x+2,v+23],lacquer.lt,3,32+j);
  }
  for(const d of BOTH) {
    const x=144+d*(93+a),top=127+y;
    const cx=x+d*4,cy=220-lift+d*step;
    // 抬肩、翻腕和捶地分开运动。
    taper(s,144+70*d,top,x,cy-31,54,fur,38);
    s.disc(x,top-3,43,45,fur.dk,39,organic);
    for(let i=0;i<9;i++) {
      const n=(i-4)*8;
      spike(s,x+n,top-18+Math.floor(n*n/80),11,x+n+7*d,top+23+Math.floor(n*n/100)+i%3*6, i%2?fur:hide,39,organic);
    }
    for(let i=0;i<3;i++) {
      const xx=x-6*d+i*6*d,yy=top-29+i*12-Math.floor(lift/8);
      bevel(s,[xx-34,yy+8,xx-12,yy-12,xx+16,yy-7,xx+32,yy+11,xx+25,yy+22],i===1?granite:bronze,40+i,metal);
    }
    gem(s,x-4,top-13,11,gold,44,false);
    gem(s,x-4,top-13,6,jade,45,false);
    plate(s,cx,cy,33,31,hide,50);
    bracer(s,cx,cy-34,35,16,51,gold);
    for (let i=0;i<4;i++) {
      const X=cx-24+i*16, Y=cy+12+Math.round(Math.sin(i)*4);
      plate(s,X,Y,9,17,fur,55+i);
      plate(s,X,Y+9,6,5,granite,55+i);
      s.rect(X-5,Y-4,8,2,hide.md,55+i);
    }
    plate(s,cx-26*d,cy-1,12,17,fur,60);
    stroke(s,[cx-31*d,cy-3,cx-23*d,cy-2],hide.b,2,60);
  }

  // 双鬓外张，眉弓压眼，露齿和下颌随咆哮改变。
  const f=91+y-Math.floor(lift/8);
  for(const d of BOTH) {
    s.disc(144+d*47,f+4,17,20,bronze.dk,63,organic);
    s.disc(144+d*48,f+1,13,14,bronze.lt,63,organic);
    s.disc(144+d*49,f+3,8,10,lacquer.md,63,organic);
    s.disc(144+d*50,f+23,7,9,gold.b,64,metal);
    s.disc(143+d*50,f+20,4,6,gold.dk,64,metal);
    for(let j=0;j<7;j++) {
      const X=144+(25+Math.floor(Math.sin(j*0.45)*18))*d;
      const Y=f-36+j*11;
      spike(s,X,Y,14,X+d*(20-j)+d*a,Y+23+j*2,j%3===1?white:bone,65+j,organic);
    }
    for(let j=0;j<4;j++) spike(s,144+(j*9+3)*d,f-28,9,144+(j*16+4)*d,f-68+j*4,white,74,organic);
  }
  s.disc(144,f+5,45,49,hide.dk,75,organic);
  s.disc(142,f,41,45,lacquer.md,75,organic);
  for (const d of BOTH) {
    let j=144+d*21;
    s.disc(j,f+8,18,13,coal,76);
    s.disc(j,f+8,12,6,ruby,76);
    s.disc(j-d*2,f+8,6,6,gold.lt,76);
    s.rect(j-d*3-2,f+3,3,10,coal,76);
    s.rect(j-d*3-3,f+4,3,3,white.hi,76);
    const b=f-(roar>4?3:0);
    face(s,[144,b+3,144+22*d,b-17,144+50*d,b-21,144+31*d,b+1,144+10*d,b+9],white.md,77,organic);
    stroke(s,[144+4*d,b+1,144+24*d,b-14,144+d*47,b-20],white.hi,5,77,organic);
    stroke(s,[144+17*d,b+15,144+32*d,b+20,144+40*d,b+14],lacquer.lt,3,77);
  }
  stroke(s,[100,f-23,123,f-18,144,f-11,165,f-18,188,f-23],bronze.dk,12,78,metal);
  stroke(s,[100,f-26,123,f-21,144,f-14,165,f-21,188,f-26],gold.lt,5,78,metal);
  gem(s,144,f-20,15,gold,79,false);
  gem(s,144,f-20,10,jade,80,false);
  const jaw=f+32+roar;
  s.disc(144,jaw+1,32,22,hide.md,81,organic);
  s.disc(144,f+28,31,17,fur.lt,82,organic);
  s.disc(144,jaw,24,8+roar,coal,83,organic);
  s.disc(144,jaw+5+roar,16,4,lacquer.lt,83);
  for(const d of BOTH) {
    spike(s,144+d*18,f+29,5,144+d*20,f+48+roar,bone,84);
    spike(s,144+d*12,jaw+6+roar,4,144+d*10,jaw-2,bone,84);
    s.disc(144+d*7,f+20,10,7,hide.dk,85,organic);
    s.disc(144+d*6,f+22,4,3,coal,85);
  }
  s.rect(139,f+14,10,3,fur.hi,85);
}

function fluke(s,x,y,sweep,part) {
  for(const side of BOTH) {
    const tx=x+side*76,ty=y-47-sweep*side;
    face(s,[x,y,x+27*side,y-45,tx-22*side,ty,tx,ty-5,tx-11*side,ty+28,x+43*side,y+4,x+24*side,y+7],deep.dk,part,organic);
    face(s,[x+4*side,y-2,x+27*side,y-45,tx-18*side,ty,tx,ty-5,tx-17*side,ty+11,x+40*side,y-5],fin.b,part,organic);
    stroke(s,[x+2*side,y,x+27*side,y-45,tx-18*side,ty,tx,ty-5],foam.lt,4,part);
    for(let n=1;n<=5;n++) {
      stroke(s,[x+9*side,y-1,x+(18+7*n)*side,y-17-n*5],n%2?fin.md:fin.lt,2,part);
    }
  }
}

function leviathan(s,t) {
  const {breathe:y,spread:a,lift,roar,step}=t;
  const roll=step*3, finLift=lift-8;
  // 尾部从背后绕向右上。鳍根、末梢与脊骨保留不同的相位。
  const X=159+roll;
  fluke(s,X,81+step,step,2);
  for(let j=0;j<=26;j++) {
    const f=j/26,A=4.18-f*3.12;
    const x=Math.round(188+51*Math.cos(A)+roll*(1-f));
    const v=Math.round(117+55*Math.sin(A));
    const r=17+Math.floor(f*30);
    s.disc(x,v,r,r,deep.dk,3,organic);
    s.disc(x-4,v-3,r-5,r-4,deep.b,3,organic);
    s.disc(x-7,v-4,r-8,r-7,fin.md,3,organic);
    if(j%3===0) {
      const dx=Math.round(r*Math.cos(A)),dy=Math.round(r*Math.sin(A));
      spike(s,x+dx,v+dy,9,x+Math.round(dx*1.5)-6,v+Math.round(dy*1.5)-7,foam,4,organic);
      s.disc(x+Math.floor(dx/2),v+Math.floor(dy/2),3,3,foam.lt,4,organic);
    }
  }
  // 一对展开的深海胸鳍，以蓝灰骨条撑开透青的鳍膜。
  for(const d of BOTH) {
    const x=144+d*60,Y=174+y;
    const tip=144+133*d,V=235-finLift+step*d;
    face(s,[x,Y-25,x+45*d,Y-9,tip,V-24,tip-3*d,V,tip-35*d,V-8,x+47*d,V+8,x+21*d,V-14,x,Y+21],deep.dk,6,organic);
    face(s,[x,Y-23,x+43*d,Y-9,tip-4*d,V-21,tip-5*d,V-5,tip-34*d,V-15,x+48*d,V+2,x+22*d,V-18],fin.b,6,organic);
    for(let j=0;j<6;j++) {
      const tx=tip-d*(j*7+4),ty=V-7+Math.floor(Math.sin(j*1.6)*6);
      stroke(s,[x,Y-13,x+(40-j*3)*d,Y+13,tx,ty],j%2?fin.md:fin.lt,3,6,organic);
    }
    stroke(s,[x,Y-22,x+41*d,Y-10,tip-6*d,V-20],foam.b,4,7,organic);
    for(let k=0;k<3;k++)s.disc(x+(35+8*k)*d,Y+k*7,3,2,foam.hi,7);
  }
  const h=154+y-Math.floor(lift/6);
  s.disc(144,h,98,73,deep.dk,9,organic);
  s.disc(140,h-6,92,66,deep.b,9,organic);
  s.disc(128,h-13,78,57,fin.b,9,organic);
  for(const d of BOTH) {
    // 额角像一对分枝古珊瑚，后方留有天空剪影。
    const x=144+d*52;
    const pts=[x,h-38,x+19*d,h-72,x+34*d,h-81,x+47*d,h-111,x+58*d,h-124];
    stroke(s,pts,deep.dk,15,10);
    stroke(s,pts,bronze.b,10,10);
    stroke(s,pts.map(v=>v-2),bone.lt,4,10);
    for(const [u,v,w,q] of [[20,-73,14,-107],[45,-102,69,-110],[17,-65,50,-68]]) {
      spike(s,x+u*d,h+v,7,x+w*d,h+q,bone,10);
    }
    for(let j=0;j<4;j++) {
      const Y=h-35+j*15;
      spike(s,x+23*d,Y,12,x+(62+j*4)*d,Y-24+step+j*10,fin,11+j,organic);
      s.disc(x+33*d,Y-3,4,3,foam.lt,11+j);
    }
  }
  // 背脊覆瓦状鳞片。额心嵌一轮潮珠，颊下悬着成对的鳃须。
  for(let row=0;row<5;row++) {
    const n=2+row;
    for(let j=-n;j<=n;j++) {
      const x=144+j*12,H=h-70+row*12+Math.floor(j*j*0.82);
      const p=j<0?fin:deep;
      face(s,[x-10,H,x,H-6,x+10,H,x+7,H+7,x,H+12,x-8,H+6],p.md,18+row,organic);
      stroke(s,[x-8,H,x,H-5,x+7,H],p.lt,3,18+row,organic);
      if ((row+j)%3===0) s.rect(x-3,H,4,3,foam.lt,18+row);
    }
  }
  for(const d of BOTH) {
    const x=144+54*d;
    s.disc(x,h+6,26,22,deep.dk,24,organic);
    s.disc(x,h+5,19,14,fin.b,24,organic);
    s.disc(x-1,h+5,14,12,foam.lt,24,organic);
    s.disc(x-2*d,h+6,10,11,gold.lt,25);
    s.disc(x-3*d,h+6,4,10,deep.dk,25);
    s.rect(x-7,h-1,5,4,foam.hi,25);
    stroke(s,[x-24*d,h+1,x+6*d,h-9,x+32*d,h-26],deep.dk,10,26);
    stroke(s,[x-24*d,h-3,x+6*d,h-13,x+32*d,h-28],foam.b,6,26);
    spike(s,x+16*d,h+17,9,x+44*d,h+35,foam,26);
  }
  gem(s,144,h-15,20,bronze,28,false);
  gem(s,144,h-15,15,jade,29,false);
  s.disc(141,h-20,4,4,foam.hi,29);
  const jaw=h+68+roar;
  s.disc(144,jaw,66,31,deep.dk,30,organic);
  s.disc(142,jaw-2,62,28,foam.b,30,organic);
  for(let i=-5;i<=5;i++) {
    stroke(s,[144+i*11,jaw-3,144+i*9,jaw+19-Math.floor(i*i*0.48)],fin.md,2,30);
  }
  face(s,[75,h+37,94,h+16,143,h+17,195,h+13,213,h+37,199,jaw,175,jaw+14,113,jaw+14,89,jaw],deep.dk,31);
  s.disc(144,jaw,33,9,lacquer.md,31);
  for(const d of BOTH) {
    for(let i=0;i<5;i++) {
      const x=144+d*(11+11*i);
      spike(s,x,h+44-2*i,5,x-2*d,h+56-2*i+(i===4?16:0),bone,32);
      spike(s,x,jaw+9-2*i,4,x+1*d,jaw-2-2*i,bone,32);
    }
    s.disc(144+29*d,h+27,40,20,deep.b,33,organic);
    s.disc(141+29*d,h+24,36,16,fin.b,33,organic);
    s.disc(144+13*d,h+24,9,4,deep.dk,33);
    stroke(s,[144+3*d,h+31,144+39*d,h+38,144+61*d,h+34],foam.b,4,33);
    const whisker=[144+d*47,h+34,144+d*81,h+34,144+d*97,h+56,144+d*91,h+87,144+d*(117+a),h+100-step];
    stroke(s,whisker,deep.dk,6,34,organic);
    stroke(s,whisker,foam.lt,3,34,organic);
  }
  // 颏下两束卷涡与悬珠，长须末端保留落脚基线。
  for (const d of BOTH) {
    const x=144+22*d;
    stroke(s,[x,jaw+19,x-3*d,253,x+6*d,271],gold.md,3,35,metal);
    gem(s,x+6*d,271,10,gold,36,false);
    gem(s,x+6*d,271,6,jade,37,false);
  }
}

function fissure(s,pts,k,r=5) {
  stroke(s,pts,coal,r+4,k);
  stroke(s,pts,ruby,r+1,k);
  stroke(s,pts,'#ffad37',Math.max(1,r-2),k);
  const n=pts.length;
  stroke(s,pts.slice(n-4),sun,1,k);
}

function vent(s,x,y,w,k,r) {
  const mat=MAT.CRYSTAL;
  face(s,[x-w,y+8,x-w+6,y-24,x-8,y-36,x+w,y-19,x+w+2,y+20,x+5,y+32],magma.dk,k,mat);
  face(s,[x-w,y+8,x-w+6,y-24,x-8,y-36,x+6,y-9,x+3,y+23],crust.md,k,mat);
  stroke(s,[x-w,y-2,x-w+6,y-24,x-9,y-35],crust.lt,3,k,mat);
  s.disc(x,y-22,w-4,10,coal,k);
  s.disc(x-2,y-22,w-9,6,ruby,k);
  for (let j=0;j<5;j++) {
    const u=x+(j-2)*6, v=y-46-((j*11+r*6)%33);
    face(s,[u-6,y-22,u-8,v+13,u+4,v,u+1,v+12,u+7,y-26,u+3,y-19],j%2?'#ff782b':ruby,k);
    face(s,[u-4,y-23,u+2,v+13,u+3,y-24],j%2?sun:'#ff9020',k);
    if(j%2===0) s.rect(u+10,v-6,3,5,sun,k);
  }
  fissure(s,[x-10,y-16,x-9,y-1,x+1,y+5,x-2,y+19],k);
}

function colossus(s,t) {
  const {breathe:y,lift,spread:a,step,frame,roar}=t;
  // 悬浮的残碎光轮，缚住背部熔炉。
  const h=136+y-Math.floor(lift/9);
  for (let j=0;j<24;j++) {
    const A=j*Math.PI/16+Math.PI*0.78, B=A+0.17;
    const u=Math.round(144+109*Math.cos(A)),v=Math.round(h+108*Math.sin(A));
    const x=Math.round(144+109*Math.cos(B)),b=Math.round(h+108*Math.sin(B));
    stroke(s,[u,v,x,b],magma.dk,14,1,metal);
    stroke(s,[u-1,v-2,x-1,b-2],bronze.b,9,1,metal);
    stroke(s,[u-1,v-2,x-1,b-2],j%2?ruby:gold.lt,3,1,metal);
    if (j%3===0) gem(s,x,b,10,crust,2,false);
  }
  for (const d of BOTH) {
    const x=144+42*d;
    taper(s,x,190+y,x+d*4,256,51,magma,4);
    for (let i=0;i<3;i++) {
      const Y=203+y+18*i;
      bevel(s,[x-28,Y-5,x-12,Y-12,x+25,Y-4,x+21,Y+14,x-4,Y+24],i===2?crust:magma,6+i);
      fissure(s,[x-14*d,Y+6,x+4*d,Y+10,x+16*d,Y+6],6+i,3);
    }
    foot(s,x,284,10,magma,bronze);
    const x1=144+78*d;
    vent(s,x1,h-52,32,20,frame);
    for (let i=0;i<4;i++) {
      const u=x1+(i-1)*13*d,V=h-21+Math.floor(i*3);
      spike(s,u,V,15,u+(15+i*4)*d,V-50+step-i*5,i%2?magma:crust,22+i,MAT.CRYSTAL);
      fissure(s,[u+10*d,V-25,u+4*d,V-4,u+8*d,V+6],22+i,2);
    }
  }
  plate(s,144,h+19,66,66,magma,27);
  for(const d of BOTH) {
    for(let j=0;j<4;j++) {
      const x=144+(64-3*j)*d,b=h-26+j*25;
      const points=[x+13*d,b,x-6*d,b-10,x-50*d,b+2,x-34*d,b+26,x-14*d,b+21];
      bevel(s,points,j%2?crust:magma,28+j,metal);
      stroke(s,[x+11*d,b-1,x-5*d,b-10,x-46*d,b+2],bronze.lt,3,28+j);
      fissure(s,[x-45*d,b+14,x-22*d,b+7,x-19*d,b+15,x+6*d,b+3],28+j,3);
    }
    const x=144+d*(97+a),Y=h+72-lift+step*d;
    taper(s,144+87*d,h-6,x,Y,52,magma,35);
    plate(s,x,h-5,33,34,crust,36,MAT.METAL);
    gem(s,x,h-6,23,bronze,37,false);
    gem(s,x,h-6,17,magma,38,false);
    gem(s,x,h-6,10,PALETTES.ember,39,false);
    s.disc(x,Y,32,35,ruby,40);
    for (let j=0;j<3;j++) {
      const u=x+d*(j-1)*12,V=Y-27+Math.floor(j*2);
      bevel(s,[u-d*12,V,u,V-24,u+d*12,V-30,u+d*16,V+10,u,V+26],crust,42+j);
      fissure(s,[u,V-9,u+d*2,V+6,u-d*2,V+11],42+j,2);
    }
    for (let j=0;j<4;j++) {
      const u=x-25+j*17,V=Y+14+Math.abs(2-j)*3;
      plate(s,u,V,9,22,magma,46+j,MAT.CRYSTAL);
      stroke(s,[u-7,V-10,u+3,V-13,u+6,V-9],crust.hi,2,46+j);
      stroke(s,[u-7,V+8,u+1,V+4,u+6,V+9],ruby,2,46+j);
      plate(s,u,V+14,6,5,bronze,46+j,metal);
    }
    plate(s,x-25*d,Y-4,11,18,crust,51);
    stroke(s,[x-28*d,Y-16,x-33*d,Y+4],gold.b,2,51);
  }

  const heart=h+33;
  for(let j=0;j<12;j++) {
    const u=Math.PI*j/6,x=Math.round(144+33*Math.cos(u)),b=Math.round(heart+33*Math.sin(u));
    gem(s,x,b,12,j%3?crust:bronze,52,false);
  }
  s.disc(144,heart,29,30,coal,53);
  s.disc(144,heart,24,25,ruby,54);
  s.disc(142,heart-1,17+a,18+a,'#ff972e',54);
  gem(s,143,heart-2,14,PALETTES.ember,55,false);
  gem(s,143,heart-2,7,gold,56,false);
  s.rect(140,heart-7,6,10,sun,56);
  // 头盔分层开合，面具只留一线熔金。
  const v=h-56;
  plate(s,144,v+10,35,40,magma,58,metal);
  for(const d of BOTH) {
    const x=144+26*d;
    spike(s,x,v-9,12,x+13*d,v-52,bronze,59,metal);
    spike(s,144+13*d,v-22,9,144+17*d,v-60,magma,59,metal);
    bevel(s,[144+3*d,v-25,x+10*d,v-19,x+14*d,v-4,x,v+11,144+d*7,v+12],crust,60,metal);
    stroke(s,[144+d*4,v+9,x+6*d,v-2],gold.b,4,61,metal);
    stroke(s,[144+d*6,v+13,x+5*d,v+2],ruby,5,62);
    stroke(s,[144+d*9,v+12,x-4*d,v+7],sun,3,62);
    const z=x+Math.floor(roar/3)*d;
    spike(s,z,v+16,12,144+9*d,v+43+roar,magma,63,metal);
    stroke(s,[z-8*d,v+16,144+5*d,v+25+roar],bronze.lt,2,64);
    for(let j=0;j<3;j++) s.rect(144+(5+j*5)*d,v+22+j*2,2,8+roar,ruby,65);
  }
  gem(s,144,v-15,16,bronze,66,false);
  gem(s,144,v-15,10,PALETTES.ember,67,false);
  spike(s,144,v-1,8,144,v+25,bronze,68,metal);
}

const painters = {titan_mountain_ape:ape,titan_sea_leviathan:leviathan,titan_magma_colossus:colossus};
const poses = [
  [0,0,0,0,0],[-3,1,3,0,2],[-5,2,4,1,0],[-2,0,1,0,-2],
  [-5,2,20,4,2],[-7,4,43,9,-1],[3,0,-9,5,3],[6,-2,-12,0,-2],
].map(([breathe,spread,lift,roar,step],frame)=>({frame,breathe,spread,lift,roar,step}));

export function registerTitanArt(bank) {
  for (const [id,paint] of Object.entries(painters)) {
    for (const pose of poses) {
      const key=id+'_'+pose.frame;
      const make=()=>art(288,288,s=>paint(s,pose),'character');
      if (!pose.frame || globalThis.__LINGSHU_PIXEL_INSPECT__) {
        bank.units[key]=make();
      } else {
        let sprite;
        Object.defineProperty(bank.units,key,{enumerable:true,configurable:true,get(){return sprite ??= make();}});
      }
    }
    bank.units[id]=bank.units[id+'_0'];
    if (bank.enemies) bank.enemies[id]=bank.units[id];
  }
}

export function titanPose(en,clock,hints,rigActive) {
  if (en.chargeState==='charging' || en.bossPattern?.state==='active' || rigActive) return 6;
  if (en.terrainRecover>0.48 || en.bossPattern?.staggerTimer>0) return 7;
  const tell = en.terrainStrike || en.bossPattern?.telegraph || en.pendingImpacts?.[0] || hints?.parts?.[0];
  if (en.chargeState==='windup') return en.chargeTimer>en.chargeMax*0.58?4:5;
  if (tell?.timer>0) return tell.timer>tell.maxTimer*0.56?4:5;
  return Math.floor(clock*3.1)%4;
}
