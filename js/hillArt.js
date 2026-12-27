// 八枚玉印与测星台。色面单独切割，日夜借用地表光照，夜间指引另走界面层。
import { ramp } from './pixelKernel.js';
import { art,box,face,stroke,rivet,gem,bronze,stone,ink,jade,gold,metal } from './pixelCraft.js';
import { SIGILS,hillPoint,hillReading } from './hillSigils.js';

const jadeStone=ramp('#577379',{warm:'#bae0c7',cool:'#281e3d'});
const dark=ramp('#2b4149',{warm:'#89bea5',cool:'#150d24'});
const linen=ramp('#efe6be');
const colors=['#efa52d','#49c4e0','#e84d2d','#75b75d','#639ae8','#f779aa','#907ce6','#e7c063'];
const tones=colors.map(c=>ramp(c,{warm:'#fff4c7',cool:'#342040'}));

function medallion(s,i) {
  const p=tones[i];
  const outline=(a,c,w=1,k=6)=>stroke(s,a,c,w,k,metal);
  const facet=(a,c,k=6)=>face(s,a,c,k,metal);
  // 边沿铜箍，内圈错开一格留下向光的切面。
  s.disc(16,16,13,13,bronze.dk,1,metal);
  s.disc(15,15,12,12,gold.b,1,metal);
  s.disc(16,16,11,11,p.md,1,metal);
  s.disc(16,16,10,10,ink.md,1,metal);
  outline([4,15,5,10,10,5,15,4],gold.hi,1,2);
  for(const [x,y] of [[16,4],[28,16],[16,28],[4,16]])rivet(s,x,y,gold,3);
  if(i===0) {
    outline([12,25,14,18,19,12,20,8],gold.b,2);
    for(let j=0;j<3;j++){
      const x=12+j*2,y=19-j*4;
      facet([x,y,x-3,y-1,x-4,y-5,x,y-3,x+1,y-1],p.b);
      facet([x+1,y+2,x+4,y-1,x+9,y-1,x+6,y+2],p.lt);
      outline([x-3,y-4,x-1,y-2],gold.lt);
    }
    gem(s,19,9,3,gold,7,false);
    outline([10,22,17,23],jade.lt,2,8);
  } else if(i===1) {
    facet([16,6,22,15,21,19,17,21,12,20,10,16],p.md);
    facet([16,6,19,16,15,20,11,17],p.b);
    outline([15,10,12,15,13,17],p.hi);
    outline([7,18,9,21,15,23,22,22,25,19],p.lt,2);
    outline([10,23,14,25,19,25],jade.lt);
  } else if(i===2) {
    facet([9,16,13,10,14,15,18,5,20,13,23,11,22,20,18,24,12,23],p.md);
    facet([10,17,13,13,14,17,18,8,21,18,17,23,13,22],p.b);
    facet([12,20,14,17,15,19,18,13,19,20,16,24],gold.lt);
    outline([16,24,16,20],gold.hi,2,8);
  } else if(i===3) {
    outline([7,16,11,12,17,12,19,10,16,9,14,10],p.b,2);
    outline([8,17,19,15,22,13,24,14,23,17,21,17],p.lt,2);
    outline([10,20,16,18,20,20,19,23,16,23],p.b,2);
    outline([8,16,12,15,16,15],linen.lt);
  } else if(i===4) {
    facet([7,12,14,13,16,16,21,10,25,9,22,16,17,20,13,19],p.b);
    facet([7,12,15,13,16,16,11,15],linen.b);
    facet([16,16,20,10,25,9,22,12,16,19],p.hi);
    outline([10,21,15,18,20,16,22,18],p.lt,2);
    outline([10,24,15,22,20,22],p.b,1);
  } else if(i===5) {
    for(const d of [-1,1]){
      facet([16,22,16+d*5,21,16+d*10,14,16+d*5,15,16+d*4,10,16,14],p.b);
      outline([16+d*6,18,16+d*9,15],p.lt,2);
    }
    facet([16,7,20,15,16,22,12,15],p.lt);
    facet([16,11,16,19,13,15],p.hi);
    outline([8,20,12,23,20,23,23,20],jade.b,2);
    gem(s,16,20,3,gold,8,false);
  } else if(i===6) {
    const points=[[9,11],[13,10],[16,13],[15,17],[20,16],[23,19],[19,22],[15,17]];
    outline(points.flat(),p.b,2);
    for(const [x,y] of points.slice(0,-1)){
      s.disc(x,y,1,1,p.lt,7);
      s.px(x,y,linen.hi,7);
    }
    gem(s,20,10,2,gold,8,false);
  } else {
    box(s,10,13,4,10,p,6,metal);
    box(s,18,13,4,10,p,6,metal);
    facet([6,12,12,11,16,7,20,11,26,12,23,15,9,15],p.b,7);
    outline([7,12,12,11,16,8,20,11,25,12],gold.hi,1,8);
    gem(s,16,15,3,jade,9,false);
    outline([9,23,22,23],p.lt,2,10);
  }
}

function dais(s,p) {
  // 两层花岗岩台基与青铜日晷，八角铆钉固定外圈。
  const ring=(y,rx,ry,c,k)=>s.disc(48,y,rx,ry,c,k,metal);
  for(const [y,rx,ry,c,k] of [[48,42,19,ink.dk,1],[45,42,19,stone.md,1],[41,42,19,stone.b,1],
      [40,41,18,stone.lt,1],[40,39,17,jadeStone.b,1],[42,33,14,dark.md,2],[38,33,14,bronze.md,2],
      [36,33,14,bronze.b,2],[36,31,13,gold.lt,2],[36,30,12,dark.b,2],[36,24,9,p.md,2],[35,20,8,dark.md,2]])ring(y,rx,ry,c,k);
  for(let j=0;j<12;j++){
    const a=j*Math.PI/6,x=Math.round(Math.cos(a)*28),y=Math.round(Math.sin(a)*11);
    s.rect(47+x,35+y,3,2,j%3===0?p.lt:bronze.lt,4,metal);
  }
  for(let j=0;j<4;j++){
    const x=[16,26,70,80][j],y=[33,48,48,33][j];
    box(s,x-5,y+5,11,6,jadeStone,5);
    box(s,x-4,y-3,9,10,bronze,6,metal);
    box(s,x-5,y-5,11,5,gold,7,metal);
    gem(s,x,y-7,5,p,8,false);
    rivet(s,x,y+4,bronze,8);
  }
  for(let j=0;j<3;j++){
    const w=22+j*5;
    box(s,48-(w>>1),54+j*4,w,5,jadeStone,9+j);
  }
  gem(s,48,54,4,p,13,false);
  for(let i=0;i<6;i++){
    const x=35+i*5;
    const y=36-Math.round(Math.sin(Math.PI*i/5)*7);
    s.rect(x,y,2,2,p.lt,14);
  }
}

function lantern(s,p,on) {
  s.disc(32,46,28,13,dark.dk,1);
  s.disc(32,43,28,13,jadeStone.b,1);
  s.disc(32,42,27,13,jadeStone.lt,1);
  s.disc(32,43,26,11,dark.md,1);
  for(const d of [-1,1]){
    const x=32+20*d;
    box(s,x-4,39,8,7,bronze,2,metal);
    gem(s,x,37,4,on?p:jadeStone,3,false);
  }
  s.disc(32,42,15,6,on?p.b:stone.md,4);
  s.disc(32,40,13,6,ink.b,4);
  box(s,24,33,16,7,gold,6,metal);
  face(s,[21,17,43,17,39,34,24,34],on?p.lt:dark.lt,7);
  for(const x of [22,28,35,41])stroke(s,[x,16,Math.round(32+(x-32)*.72),34],bronze.md,2,8,metal);
  box(s,19,14,26,5,bronze,9,metal);
  face(s,[17,14,23,12,32,5,41,12,47,14],dark.lt,10,metal);
  stroke(s,[17,13,23,11,32,5,42,12,46,13],gold.lt,2,11,metal);
  gem(s,32,24,6,on?gold:jadeStone,12,false);
  if(on) {
    s.rect(29,22,4,6,p.hi,13);
    s.rect(27,24,9,2,gold.hi,13);
  }
}
export function registerHills(bank) {
  if(!bank?.items||!bank?.props||typeof document==='undefined')return;
  for(const [i,d] of SIGILS.entries()){
    bank.items[d.icon]=art(32,32,s=>medallion(s,i),'icon32');
    bank.props['hill_'+d.icon]=art(96,72,s=>dais(s,tones[i]));
    bank.props['lamp_'+d.icon]=art(64,64,s=>lantern(s,tones[i],true));
  }
  bank.props.lamp_ash=art(64,64,s=>lantern(s,jadeStone,false));
}

function halo(ctx,point,size,color,start=0,part=1,w=1) {
  ctx.beginPath();
  ctx.ellipse(point.x,point.y+3,size,size*.54,0,start,start+Math.PI*2*part);
  ctx.strokeStyle=color;
  ctx.lineWidth=w;
  ctx.stroke();
}
const north=-Math.PI*.5;

export function drawHills(ctx,g,bank,front=false) {
  const t=g.hillSigils?.target;
  if(!t||g.activeLayer!=='surface')return;
  const center=hillPoint(t,4);
  const cam=g.camera;
  if(!cam||Math.abs(center.x-cam.x)>1760||Math.abs(center.y-cam.y)>1190)return;
  const r=hillReading(g);
  if(!r)return;
  const c=r.def.color,icon=bank.items[r.def.icon];
  const bob=Math.round(2*Math.sin(r.age*3));
  ctx.save();
  ctx.imageSmoothingEnabled=false;
  if(!front) {
    ctx.lineCap='round';
    if(r.running){
      for(let dir=0;dir<4;dir++){
        const pt=hillPoint(t,dir);
        ctx.beginPath();ctx.moveTo(center.x,center.y);ctx.lineTo(pt.x,pt.y);
        ctx.lineWidth=4;ctx.strokeStyle='#101a2ea1';ctx.stroke();
        ctx.lineWidth=1.5;ctx.strokeStyle=dir===r.lit?c:'#bcc5a877';ctx.stroke();
      }
      for(let dir=0;dir<4;dir++){
        const pt=hillPoint(t,dir);
        const lit=dir===r.lit;
        const tile=bank.props[lit?'lamp_'+r.def.icon:'lamp_ash'];
        if(tile)ctx.drawImage(tile,pt.x-16,pt.y-23,32,32);
        if(lit)halo(ctx,pt,22,c,0,1,2);
      }
    }
    const dais=bank.props['hill_'+r.def.icon];
    if(dais)ctx.drawImage(dais,center.x-24,center.y-21,48,36);
  }else{
    if(r.lit>=0) {
      const pt=hillPoint(t,r.lit);
      const size=r.lit===4?24:19;
      const y=pt.y-size-16+bob;
      halo(ctx,pt,r.pulse&&!r.ready?Math.round(34-18*r.phase):size,
        !r.ready?'#f6925d':'#fff1ae',r.age*1.9,.27,2);
      halo(ctx,pt,size,r.ready?c:'#df7047',r.age*1.9+Math.PI,.27,2);
      if(icon)ctx.drawImage(icon,pt.x-12,y-12,24,24);
    }
    if(r.running&&r.hold>0&&r.ready){
      const pt=hillPoint(t,r.goalDir);
      if(Math.hypot(g.player.x-pt.x,g.player.y-pt.y)<=22){
        halo(ctx,pt,21,ink.dk,north,1,4);
        halo(ctx,pt,21,'#fff3b8',north,Math.min(1,r.hold),3);
      }
    }
  }
  ctx.restore();
}
