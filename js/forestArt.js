// 四时林木。先画根盘与枝干，按背枝、侧枝、迎光梢分簇上色。
import { MAT } from './pixelKernel.js';
import { art, face, stroke, organic, noiseSource, bronze, metal, gold } from './pixelCraft.js';

const pine=['#dded97','#aaca6e','#67a95d','#387f59','#265f55','#194447','#152f38'];
const fir=['#d1eca3','#95cd85','#5baa74','#3b896c','#256859','#184951','#183341'];
const ice=['#fff9d9','#dcf0eb','#abd9e2','#77b2c5','#447e9d','#315575','#243952'];
const cane=['#f2f191','#c7dc68','#90c357','#5c9e51','#388052','#205a49','#183e42'];
const bark=['#f6cb77','#d79a52','#ac6f3d','#854c36','#603638','#492b32','#2f2530'];
const moss=['#dfec96','#aec95b','#76aa49','#538547','#376449','#23483c','#1b3637'];
const oak=['#fbf4a3','#d1de6f','#99bf52','#66a14d','#40764d','#2d5548','#203842'];
const maple=['#e8f699','#b2d96e','#73b656','#469558','#316c4d','#284f47','#203940'];
const red=['#ffe79e','#ffbd61','#ec8145','#d65438','#a5373a','#752e3d','#472b38'];
const ochre=['#fff3b3','#f6d566','#e8a242','#bd7239','#914039','#6b383b','#452d3a'];
const blossom=['#fff8de','#ffe5bc','#ffb6a0','#ed868c','#c75776','#873b61','#492f49'];
const spirit=['#eeffbc','#bdf3a1','#82dca4','#51b6a3','#318392','#2a5773','#223e5d'];
const round=Math.round;
const tone=(p,i)=>p[Math.max(0,Math.min(6,i))];
function twig(s,pts,w,p=bark,part=1) {
  stroke(s,pts,p[6],w,part,organic);
  const by=(u,v)=>pts.map((a,i)=>i%2?a+v:a+u);
  stroke(s,by(-1,-1),p[4],Math.max(1,w-2),part,organic);
  if (w<4) return;
  stroke(s,by(-Math.floor(w*.21),-1),p[3],Math.max(1,round(w*.55)),part,organic);
  stroke(s,by(-Math.floor(w*.29),-Math.floor(w*.18)),p[2],Math.max(1,round(w*.23)),part,organic);
}
function trunk(s,x,y,topX,topY,old,lean) {
  const start=old?23:16, side=lean>0?1:-1;
  const line=[x,y-6,x+2,y-29,x+lean,y-44,x+side*2,y-61,topX,topY];
  s.disc(x,y-1,old?27:21,4,moss[6],1,organic);
  twig(s,line,start);
  twig(s,[x+2,y-21,x-5,y-8,x-19,y-3,x-21,y-1],old?9:6);
  twig(s,[x-1,y-15,x+11,y-5,x+17,y-5,x+22,y-1],old?9:6);
  twig(s,[x+3,y-24,x-2,y-16,x+1,y-7,x-4,y-1],old?11:8);
  stroke(s,[x-4,y-29,x-4,y-21,x-10,y-15,x-16,y-9],bark[2],2,1,organic);
  stroke(s,[x-1,y-26,x+2,y-35,x+lean-1,y-41,x+lean-3,y-49],bark[5],2,1,organic);
  stroke(s,[x+5,y-28,x+6,y-23,x+3,y-18,x+6,y-14],bark[5],1,1,organic);
  stroke(s,[x-9,y-5,x-15,y-5,x-18,y-3],bark[1],1,1,organic);
  stroke(s,[x-1,y-19,x-2,y-12,x-2,y-8],bark[1],2,1,organic);
  const knot=old?5:3;
  s.disc(x+lean-2,y-43,knot,knot+3,bark[2],1,organic);
  s.disc(x+lean-1,y-44,knot-1,knot+1,bark[5],1,organic);
  stroke(s,[x+lean-1,y-40,x+lean+2,y-43,x+lean+2,y-46],bark[3],1,1,organic);
  const rnd=noiseSource(x*y);
  for(let i=0;i<9;i++) {
    const bx=x+round((i%2?1:-1)*(11+rnd()*13)), by=y-1-round(rnd()*6);
    s.disc(bx,by,4,2,moss[5],2,organic);
    s.disc(bx-1,by-2,3,1,moss[3],2,organic);
    stroke(s,[bx-3,by-2,bx-3,by-5,bx-5,by-8],moss[1],1,2,organic);
  }
  if (old) {
    for (const [u,v] of [[-9,33],[-10,28],[-14,19],[-11,16],[6,55]]) {
      const bx=x+u,by=y-v;
      s.disc(bx,by,5,2,bark[5],4,organic);
      s.disc(bx-1,by-1,5,2,bark[1],4,organic);
      s.disc(bx-2,by-2,3,1,bark[0],4,organic);
    }
  }
}

// 松针组以亮梢、暗腹和悬垂针束造出锯齿边，枝片间留缝。
function spray(s,x,y,w,h,p,rnd,part,shade=0,snow=false) {
  const half=w/2, dir=x<s.w/2?-1:1;
  const band=(k,u=0)=>tone(p,shade+k+u);
  for(let i=0;i<w;i++) {
    const dx=i-half, u=Math.abs(dx)/half;
    const by=y+u*h*.34+Math.sin(i*.24)*1.5+dir*dx*.08, hh=(1-u*u)*h;
    const base=round(by+hh*.42), top=round(by-hh*.5);
    s.rect(x+round(dx),top,1,base-top+1,band(5),part,organic);
    if (i%2===0) {
      const dy=round(rnd()*4), reach=2+round(rnd()*4);
      const a=x+round(dx);
      stroke(s,[a,base-3,a+dir*reach,base+dy],band(5,dy>2?1:0),2,part,organic);
    }
  }
  for(let row=2;row>=0;row--) {
    for(let i=0;i<Math.ceil(w/4);i++) {
      const u=i/(Math.ceil(w/4)-1)-.5, dx=u*(w-5);
      const by=y+Math.abs(u)*h*.45+Math.sin(i*.79)*1.3+dir*dx*.08;
      const base=round(by+(.2+row*.23)*h-(1-u*u*4)*h*.55);
      const a=round(x+dx),b=base+round(rnd()*2);
      const shadeX=(u>.16?1:0)+(rnd()<.18?1:0);
      const r=round(3+rnd()*3);
      face(s,[a-5,b+3,a-3,b-3,a+2,b-5,a+5,b-2,a+r,b+1,a+1,b+3],band(2+row,shadeX),part,organic);
      stroke(s,[a+dir*2,b-2,a+dir*(r+2),b-r],band(1+row,shadeX),2,part,organic);
      if (row===0 && shadeX===0) stroke(s,[a-4,b,a-2,b-3,a+1,b-4],band(0),2,part,organic);
      if (snow && row===0) {
        s.disc(a,b-3,5,3,ice[2+shadeX],part,organic);
        s.disc(a-1,b-5,4,2,ice[shadeX],part,organic);
      }
    }
  }
}

function conifer(v,old=false,snow=false) {
  const p=v===1?pine:fir,rnd=noiseSource(1189+v*92+(old?43:0));
  const W=old?148:124,H=old?174:152,x=W/2,y=H-9, lean=[-6,7,2][v];
  return art(W,H,s=>{
    const clusters=[
      [22,51,49,18,2],[-26,57,45,19,1],[19,70,53,22,1],
      [-20,81,52,19,0],[16,94,48,20,1],[-13,102,43,20,0],
      [12,115,32,17,1],[0,121,35,19,0],
    ];
    if (old) {
      clusters[0]=[34,49,55,21,2];
      clusters[1]=[-36,66,48,19,1];
      clusters.push([4,136,44,20,0]);
    }
    const buds=clusters.map(([u,vv,w,h,d],i)=>{
      const ox=u+(i<5?0:lean/2)+round((rnd()-.5)*7);
      const oy=vv+(old?round(vv*.06):0)+round((rnd()-.5)*6);
      return [x+ox,y-oy,w,h,d];
    });
    for(let k=0;k<buds.length-1;k++){
      const [bx,by]=buds[k];
      spray(s,bx,by+6,round(buds[k][2]*.86),15,p,rnd,24+k,2,false);
    }
    trunk(s,x,y,x+lean,old?28:27,old,lean);
    for(let i=0;i<buds.length;i++){
      const [bx,by,w,h,d]=buds[i],dir=bx>x?1:-1,baseX=x+round(lean*i/buds.length);
      if (i<buds.length-1) {
        twig(s,[baseX,by+17,baseX+dir*7,by+12,bx-dir*7,by+10,bx,by-1],old?8:6,bark,2);
        if (i%2===0) twig(s,[bx-dir*6,by+10,bx+dir*6,by+9,bx+dir*13,by-1],4,bark,2);
      }
      spray(s,bx,by,w,h,p,rnd,i+4,d,snow);
    }
    spray(s,x-4,y-56,26,13,p,rnd,20,1,snow);
    if (!snow) for (const i of [1,4]) {
      const [bx,by]=buds[i];
      for (let n=0;n<2;n++) {
        s.disc(bx+n*5,by+12+n*3,2,4,bark[5],22,organic);
        s.rect(bx-1+n*5,by+10+n*3,2,4,bark[1+n],22,organic);
      }
    }
  });
}


// 阔叶冠按明暗两侧先铺大块，再压出相互遮掩的短叶群。
function cluster(s,x,y,w,h,p,rnd,part,shade,flowers=false) {
  const light=(n,delta=0)=>tone(p,n+shade+delta);
  s.disc(x,y,w-2,h-3,light(4),part,organic);
  for(let i=0;i<18;i++){
    const a=i*Math.PI/9;
    const k=.74+.12*rnd();
    const bx=round(x+w*k*Math.cos(a)), by=round(y+h*k*Math.sin(a));
    s.disc(bx,by,5+round(rnd()*3),3+round(rnd()*3),light(4,by>y-1?1:0),part,organic);
    if (i%3!==0) stroke(s,[bx,by+2,bx-4,by+5,bx-6,by+4],light(4),2,part,organic);
  }
  for(let i=3;i>=0;i--) {
    const top=y+round((i-1.8)*h*.42);
    const spread=round(w*[.65,.85,.98,.78][i]);
    for(let dx=spread;dx>=-spread;dx-=6){
      const bx=x+dx+round((rnd()-.5)*3),by=top+round((rnd()-.5)*6);
      const dark=(dx>0?1:0)+(rnd()<.26?1:0);
      const width=5+round(rnd()*4), value=i+1;
      s.disc(bx,by+1,width,4,light(value,dark),part,organic);
      s.disc(bx-1,by-2,width-1,3,light(value-1,dark),part,organic);
      if (i<3 && rnd()<.64) {
        s.rect(bx-6,by-3,4,2,light(value-2,dark),part,organic);
        s.rect(bx-4,by-5,3,2,light(value-2,dark),part,organic);
      }
      if (i>0 && rnd()<.55) stroke(s,[bx+5,by-1,bx+3,by+3,bx-1,by+5],light(value+1,dark),2,part,organic);
    }
  }
  if (flowers) for(let i=0;i<6;i++){
    const bx=round(x+w*(rnd()-.5)*1.55);
    const by=round(y+h*(rnd()-.4));
    const lit=p===spirit;
    s.disc(bx,by+1,3,2,p[5],part,organic);
    s.rect(bx-2,by-1,5,2,p[1],part,organic);
    s.rect(bx-1,by-2,2,5,p[0],part,organic);
    s.px(bx,by,lit?ice[0]:gold.hi,part,MAT.SPARKLE);
  }
}
function hardwood(p,old=false,v=0) {
  const W=old?156:138,H=old?166:150,x=W/2,y=H-10;
  const rnd=noiseSource(827+v*399);
  const bloom=p===blossom || p===spirit;
  return art(W,H,s=>{
    const nodes=[
      [23,65,26,20,2],[-29,71,24,18,1],[35,85,21,21,1],
      [-32,94,23,19,0],[17,105,24,20,1],[-3,115,24,16,0],
      [2,70,28,18,1],[21,86,18,14,1],[-13,89,27,19,0],
      [-39,68,17,13,1],[2,103,22,14,0],
    ];
    const b=nodes.map(([u,dy,w,h,k])=>[
      x+round(u*(old?1.14:1)+(rnd()-.5)*5),
      y-round(dy*(old?1.1:1)+(rnd()-.5)*6),w,h,k,
    ]);
    for(let i=0;i<6;i++) {
      const [bx,by,w,h]=b[i];
      cluster(s,bx,by,w,h,p,rnd,i+20,2);
    }
    trunk(s,x,y,x-6,y-101,old,old?-5:4);
    for(let i=0;i<6;i++) {
      const [bx,by]=b[i], dir=bx>x?1:-1;
      twig(s,[x,y-36,x+dir*(10+i),y-54,bx-dir*6,by+15,bx,by],old?10:7);
      twig(s,[bx-dir*6,by+15,bx+dir*11,by+7,bx+dir*13,by-10],4);
    }
    for (let i=0;i<b.length;i++) {
      const [bx,by,w,h,k]=b[i];
      cluster(s,bx,by-5,w,h,p,rnd,5+i,k,bloom);
    }
    if (old) {
      for(const [dx,length] of [[-36,17],[-32,23],[28,13],[17,10]]) {
        const bx=x+dx,by=y-62;
        stroke(s,[bx,by,bx+1,by+8,bx-2,by+length],p[4],2,3,organic);
        for(let k=0;k<length-2;k+=5){
          s.disc(bx+(k%2?1:-2),by+k,3,2,p[3],3,organic);
          s.rect(bx-2,by+k-1,2,1,p[1],3,organic);
        }
      }
    }
  });
}

function palm() {
  const p=cane;
  return art(128,154,s=>{
    trunk(s,64,145,73,57,false,-3);
    for(let n=0;n<10;n++) {
      const x=64+round(n*.96),y=117-n*7;
      stroke(s,[x-7,y-1,x-3,y+2,x+5,y+1,x+6,y-2],bark[5],2,1,organic);
      stroke(s,[x-6,y-2,x-3,y,x+3,y],bark[1],2,1,organic);
    }
    const sprays=[[-39,-34],[-58,-6],[2,-44],[31,-36],[43,-10],[-58,15],[42,11],[-31,29],[13,38]];
    const x=71,y=56;
    for(let j=0;j<sprays.length;j++) {
      const [dx,dy]=sprays[j],dir=dx<0?-1:1;
      const curve=t=>[x+round(dx*t),y+round(dy*t-Math.sin(Math.PI*t)*19)];
      for(let i=0;i<14;i++) {
        const [bx,by]=curve(i/14);
        const d=(j<4?0:1)+(dir>0?1:0);
        const bend=4+round((i%3===2?8:14)*Math.sin(Math.PI*i/14));
        stroke(s,[bx,by,bx-dir*3,by+round(.62*bend),bx-dir,by+bend],tone(p,d+3),4,j+5,organic);
        stroke(s,[bx,by,bx+dir*3,by+5,bx+dir*4,by+bend-3],tone(p,d+2),3,j+5,organic);
        if (i%2===0) stroke(s,[bx-1,by,bx+dir*2,by+5],tone(p,d+1),2,j+5,organic);
        if (i%3===1) stroke(s,[bx,by+1,bx-dir*4,by+round(bend*.55),bx-dir*3,by+bend+1],tone(p,d+4),2,j+5,organic);
        stroke(s,[bx,by,...curve((i+1)/14)],tone(p,d),2,j+5,organic);
      }
    }
    for(const [bx,by] of [[61,65],[76,65],[68,69]]) {
      s.disc(bx,by,5,6,bark[4],18,organic);
      s.disc(bx-1,by-2,4,4,bark[2],18,organic);
      s.disc(bx-3,by-3,2,2,bark[0],18,organic);
    }
  });
}



// 断面纹理的偏心生长轮与皮层共享断口色，避免带环光晕。
function rings(s,x,y,rx,ry,part,p=bark) {
  s.disc(x,y+1,rx,ry,p[5],part,organic);
  s.disc(x,y,rx,ry,p[2],part,organic);
  s.disc(x-1,y-1,rx-1,ry-1,p[0],part,organic);
  if(rx>=5 && ry>=4) {
    s.disc(x,y-1,rx-3,ry-2,p[1],part,organic);
    s.disc(x,y-1,rx-4,ry-3,p[0],part,organic);
  }
  s.disc(x+1,y-1,Math.max(1,round(rx*.24)),Math.max(1,round(ry*.32)),p[2],part,organic);
  stroke(s,[x+round(rx*.54),y,x+rx-1,y+1],p[3],1,part,organic);
}

function stump(cutBamboo) {
  return art(64,42,s=>{
    s.disc(32,34,24,4,moss[6],1,organic);
    if (cutBamboo) {
      for (const [x,y,skew] of [[16,20,-3],[30,12,1],[45,18,4],[38,25,2],[23,23,-1]]) {
        twig(s,[x,34,x+skew,y],9,cane);
        s.rect(x-4,29,9,2,cane[5],1,organic);
        s.rect(x-4,28,8,1,cane[1],1,organic);
        s.disc(x+skew,y,5,3,cane[1],2,organic);
        s.disc(x+skew,y,3,2,cane[6],2,organic);
      }
    } else {
      twig(s,[31,26,15,31,8,32],8);
      twig(s,[32,27,44,30,54,33],8);
      face(s,[18,14,46,12,46,25,50,34,39,35,30,38,20,34,11,35,17,24],bark[5],2,organic);
      face(s,[18,14,40,12,42,26,46,33,38,31,33,35,23,34,13,33,18,26],bark[3],2,organic);
      stroke(s,[21,19,20,29,16,32],bark[1],3,2,organic);
      stroke(s,[27,22,25,29,25,33],bark[5],2,2,organic);
      stroke(s,[32,20,33,27,31,34],bark[2],3,2,organic);
      stroke(s,[36,19,35,25,38,31],bark[4],2,2,organic);
      rings(s,32,14,15,7,3);
      stroke(s,[23,8,25,11,28,12],bark[4],1,3,organic);
    }
    for(const x of [9,11,49,52]){
      s.disc(x,33,4,2,moss[4],4,organic);
      stroke(s,[x,33,x-1,29,x-3,27],moss[1],2,4,organic);
    }
  });
}
function sapling(kind,big) {
  const h=big?76:50, y=h-10, rnd=noiseSource(312+h);
  return art(64,h,s=>{
    s.disc(31,y+1,20,4,moss[5],1,organic);
    s.disc(32,y-3,16,3,bark[3],1,organic);
    s.disc(29,y-4,11,2,bark[1],1,organic);
    if (kind==='cane') {
      for (const [x,dy,lean] of [[24,7,-6],[41,14,5],[31,0,3]]) {
        const top=9+dy;
        twig(s,[x,y,x+lean,top],big?6:7,cane);
        for(let by=y-7;by>top;by-=11) {
          const bx=x+round(lean*(y-by)/(y-top));
          s.rect(bx-4,by,8,2,cane[4],2,organic);
          s.rect(bx-4,by,7,1,cane[1],2,organic);
          const dir=by%2===0?-1:1;
          face(s,[bx,by,bx+dir*9,by-9,bx+dir*12,by-6,bx+dir*7,by-2],cane[2],2,organic);
          stroke(s,[bx,by,bx+dir*11,by-7],cane[1],1,2,organic);
        }
      }
    } else {
      twig(s,[32,y,32,y-12,28,round(y*.48),34,10],5);
      const top=big?4:2;
      for(let n=0;n<top;n++) {
        const dir=n%2===0?-1:1;
        const by=round(y-14-n*10),bx=31+dir*(11-n*2);
        twig(s,[31,by+5,bx,by-2],3);
        if (kind==='pine') spray(s,bx,by,21,10,pine,rnd,n+3,1);
        else {
          face(s,[bx-dir*5,by+5,bx-dir*4,by-4,bx+dir*2,by-8,bx+dir*11,by-7,bx+dir*9,by+1,bx+dir*3,by+4],oak[3],n+3,organic);
          stroke(s,[bx-dir*4,by+2,bx+dir*7,by-6],oak[1],3,n+3,organic);
        }
      }
      if (kind==='pine') spray(s,34,14,19,10,pine,rnd,12,0);
      else {
        s.disc(32,15,7,5,oak[2],10,organic);
        s.disc(28,11,6,4,oak[1],10,organic);
        s.disc(37,10,5,5,oak[2],10,organic);
        s.rect(33,8,5,2,oak[0],10,organic);
      }
    }
    s.disc(31,y,14,3,moss[4],12,organic);
    for(let n=0;n<8;n++){
      const x=round(15+rnd()*32);
      stroke(s,[x,y+2,x-1,y-3,x-4,y-5-round(rnd()*4)],tone(moss,n%4+1),2,12,organic);
    }
  });
}
function notch(dir,stage) {
  return art(28,20,s=>{
    const x=round(13.5-dir*[4,6,8][stage])-(dir<0?1:0), y=10,w=6+stage*5,h=3+stage;
    const shape=(u,v)=>[x,y-v,x+dir*round(u*.33),y-v+1,x+dir*u,y,x+dir*round(u*.5),y+v,x-dir,y+v];
    face(s,shape(w,h+2),bark[6],1,organic);
    face(s,shape(w-1,h),bark[3],1,organic);
    const end=x+dir*(w-2);
    face(s,[x,y,x+dir*3,y-1,end,y,x+dir*round(w*.42),y+h,x,y+h],bark[0],1,organic);
    stroke(s,[x,y+1,end,y],bark[2],1,1,organic);
    if (stage>0) stroke(s,[end-dir*2,y+1,end,y-3,end+dir*2,y-6],bark[5],1,1,organic);
  });
}
function cup(full) {
  return art(64,48,s=>{
    stroke(s,[8,12,19,16,35,15,39,12],bark[5],5,1,organic);
    stroke(s,[8,11,19,15,35,14,39,11],bark[0],2,1,organic);
    stroke(s,[20,13,27,17,35,18],bronze.dk,5,2,metal);
    stroke(s,[20,12,27,16,34,17],bronze.hi,2,2,metal);
    stroke(s,[21,14,32,20,40,29],bronze.dk,2,2,metal);
    stroke(s,[20,14,22,25,24,30],bronze.b,2,2,metal);
    face(s,[21,26,42,26,39,40,35,42,26,41,24,38],bronze.dk,3,metal);
    face(s,[22,26,38,26,36,39,26,39],bronze.b,3,metal);
    s.rect(25,29,3,9,bronze.lt,3,metal);
    s.rect(26,37,10,2,bronze.md,3,metal);
    s.disc(31,26,11,4,bronze.lt,3,metal);
    s.disc(31,25,9,3,full?gold.b:bronze.dk,4,organic);
    if (full) {
      s.disc(30,24,8,2,gold.lt,4,organic);
      s.rect(27,23,6,2,gold.hi,4,organic);
      stroke(s,[35,26,35,31,34,33],gold.b,3,4,organic);
      s.rect(34,25,1,6,gold.hi,4,organic);
      s.disc(35,34,2,3,gold.lt,4,organic);
    } else {
      s.disc(34,20,2,3,gold.b,4,organic);
      s.rect(33,19,1,2,gold.hi,4,organic);
    }
  });
}
function logPile(n) {
  return art(56,42,s=>{
    function log(x,y,dx,dy,part) {
      const bx=x+dx, by=y+dy;
      twig(s,[x,y,bx,by],13);
      stroke(s,[x-1,y-4,bx-1,by-4],bark[1],3,part,organic);
      stroke(s,[x+3,y-2,x+round(dx*.41),y+round(dy*.49),bx,by-1],bark[4],2,part,organic);
      stroke(s,[bx-9,by+6,bx-1,by+3],bark[2],2,part,organic);
      rings(s,x,y,7,7,part+1);
    }
    if (n<2) {
      log(13,24,28,-10,2);
      twig(s,[32,19,32,29,29,35],5);
      stroke(s,[30,21,30,28,28,34],bark[1],2,2,organic);
    }
    else {
      log(10,23,27,-10,2);
      log(25,28,21,-9,4);
      if (n>2) log(15,17,24,-8,6);
    }
  });
}
function remnant(leaf) {
  return art(18,14,s=>{
    const p=leaf?maple:bark;
    face(s,[2,9,4,5,10,3,15,4,13,8,7,10],p[3],1,organic);
    stroke(s,[3,9,8,6,14,4],p[1],2,1,organic);
    s.rect(5,5,4,2,p[0],1,organic);
  });
}

export function registerForestArt(bank) {
  const a=bank.props;
  a.pine=conifer(0);
  a.pine_west=conifer(1);
  a.pine_east=conifer(2);
  a.frost_pine=conifer(0,false,true);
  a.woodland_elder=conifer(1,true);
  a.woodland_ice=conifer(2,true,true);
  a.palm_tree=palm();
  a.tree=hardwood(maple,false,1);
  a.oak=hardwood(oak);
  a.blossom_tree=hardwood(blossom,false,2);
  a.spirit_tree=hardwood(spirit,true,2);
  // 花瓣保留日间高光。林间萤火共用一张小掩码，不为整幅树冠分配夜光层。
  a.spirit_mote=art(16,16,s=>{
    const glow=MAT.EMISSIVE|MAT.SPARKLE;
    s.disc(7,8,4,4,spirit[5],1,MAT.SPARKLE);
    s.disc(7,7,3,3,spirit[2],1,MAT.SPARKLE);
    s.rect(5,6,4,4,spirit[1],1,glow);
    s.rect(6,5,2,6,ice[0],1,glow);
    s.rect(4,7,6,2,ice[0],1,glow);
  });
  a.woodland_maple=hardwood(red,false,1);
  a.woodland_oak=hardwood(ochre);
  a.woodland_grand=hardwood(oak,true);
  a.woodland_grand_autumn=hardwood(ochre,true);
  a.woodland_stump=stump(false);
  a.woodland_cane=stump(true);
  for (const kind of ['pine','leaf','cane']) {
    a['woodland_bud_'+kind]=sapling(kind,false);
    a['woodland_sapling_'+kind]=sapling(kind,true);
  }
  a.woodland_cup_full=cup(true);
  a.woodland_cup_empty=cup(false);
  for (let i=0;i<3;i++) {
    a['woodland_cut_left_'+('abc'[i])]=notch(1,i);
    a['woodland_cut_right_'+('abc'[i])]=notch(-1,i);
    a['woodland_log_'+('abc'[i])]=logPile(i+1);
  }
  a.woodland_leaf=remnant(true);
  a.woodland_chip=remnant(false);
}
