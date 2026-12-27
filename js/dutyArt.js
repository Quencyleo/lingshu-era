// 只记录角色最近一次实际动作和上屏位置。读档、换人自动丢弃，不写世界、背包或角色存档。
import { MAT, ramp } from './pixelKernel.js';
import { box,face,stroke,rivet,bronze,timber,ink,jade,gold,water,ice,ember,metal,organic } from './pixelCraft.js';

export const DUTY_IDS=Object.freeze(['plant','reap','water','axe','pick','hammer','bundle','crate',
  'study','meal','cook','rest','talk','watch']);
const pulses=new WeakMap();
const strides=new WeakMap();
const cardinal=(dx,dy)=>Math.abs(dx)>Math.abs(dy)?(dx>0?'east':'west'):(dy>0?'south':'north');
const hit=new Set(['axe','pick','hammer']);
const handsFull=new Set(['crate','bundle']);
const wave=[0,1,2,3,2,1];
const hitBeat=[2,3,0,1];
const stoopBeat=[1,2,3,0];

// 采收和播种通常在同一模拟帧内结束，必须在地块仍有对应作业时留住短暂姿势。
export function noteDuty(g,d,id,tile=null) {
  if (!d || !DUTY_IDS.includes(id)) return;
  const dx=tile?tile.x*32+16-d.x:0,dy=tile?tile.y*32+16-d.y:0;
  pulses.set(d,{g,id,time:g.elapsed||0,x:d.x,y:d.y,
    span:id==='meal'?2.5:Math.min(1.3,Math.max(.58,d.workTimer||.8)),
    dir:Math.hypot(dx,dy)>1?cardinal(dx,dy):''});
}

function sampleStride(g,d,time) {
  let r=strides.get(d);
  if (!r || r.g!==g || r.layer!==g.activeLayer || time<r.t || time-r.t>.45) {
    const offset=String(d.id||d.name||'').split('').reduce((n,c)=>(n*31+c.charCodeAt(0))&255,0);
    r={g,layer:g.activeLayer,t:time,x:d.x,y:d.y,path:0,until:-1,dir:'',offset:offset/41};
    strides.set(d,r);
  }
  const dx=d.x-r.x,dy=d.y-r.y,delta=Math.hypot(dx,dy);
  // 传送、整队、换层不会伪造飞快的脚步。前后脚每走过半格交替一次。
  if (delta>54 || delta>Math.max(12,(time-r.t)*270)) {r.until=-1;r.path=0;}
  else if (delta>.012) {
    r.path=(r.path+delta)%32;
    r.dir=cardinal(dx,dy);
    r.until=time+.085;
  }
  r.t=time;r.x=d.x;r.y=d.y;
  return r;
}

const busy=/^(激战|征召|狩猎|搀扶|惊慌|避敌|空弹|退守|崩溃|坚守|救护|牵引|前往牵引|演武|急救)/;
export function discipleMotion(g,d,elapsed,lowFx=false,combat=false) {
  const t=Number.isFinite(g.elapsed)?g.elapsed:elapsed||0;
  const r=sampleStride(g,d,t);
  const moving=r.until>=t;
  let dir=moving?r.dir:'';
  const cur=d.state||'';
  const step=moving ? (Math.floor(r.path/8)+1)&3 : 0;
  if (combat || g.activeLayer!=='surface' || d.drafted || d.downed || d.dead || d.hp<=0 ||
      d.moveTarget || d.draftOrder || d.siegeOrder || d.tacticalOrder || d.mentalState?.active || busy.test(cur)) {
    pulses.delete(d);
    return {dir,step,id:'',phase:0};
  }
  let id='',phase=0;
  const note=pulses.get(d);
  if (note && (note.g!==g || t<note.time || t>=note.time+note.span ||
      (note.id!=='meal' && Math.hypot(d.x-note.x,d.y-note.y)>9))) pulses.delete(d);
  const p=pulses.get(d);
  if (d._haulCarrying?.qty>0) {
    id=/^(wood|bamboo|timber|plank|spirit_wood)$/.test(d._haulCarrying.itemId)?'bundle':'crate';
    phase=step;
  } else if (cur==='捧碗用饭' && d.mealBreak>0) {
    id='meal';
    phase=wave[Math.max(0,Math.floor((1.65-d.mealBreak)*6))%6];
  } else if (p) {
    id=p.id;
    if (p.dir) dir=p.dir;
    const progress=Math.min(3,Math.floor(4*(t-p.time)/p.span));
    phase=id==='meal'?wave[Math.floor((t-p.time)*4)%6]:(hit.has(id)?hitBeat:stoopBeat)[progress];
  } else if (!moving) {
    const task=d._aiTask;
    const dx=task?.tx*32+16-d.x,dy=task?.ty*32+16-d.y;
    const range=Math.hypot(dx,dy);
    if (cur.startsWith('掌勺')) id='cook';
    else if (cur==='同门谈心' || cur.startsWith('等候 ·')) id='talk';
    else if (cur==='同门传习') id='study';
    else if (cur==='独自静坐' || cur==='追思故人' || d.sleeping) id='rest';
    else if (cur==='宗门休整' && (d._scheduleMode==='sleep' || d.needs?.rest<30)) id='rest';
    else if (/^[上下]夜巡守$/.test(cur)) id='watch';
    else if (task?.kind==='research' && range<60 && /^(研习|潜心悟道科研)/.test(cur)) id='study';
    else if (task?.kind==='campfire' && range<60 && cur==='篝火夜话') id=d._scheduleMode==='sleep'?'rest':'talk';
    if (id && range>2 && (cur==='篝火夜话'||task?.kind==='research' && /^(研习|潜心悟道科研)/.test(cur))) dir=cardinal(dx,dy);
    phase=wave[Math.floor((t+r.offset)*(id==='rest' ? .82 : id==='cook' ? 5 : 2.7))%6];
  }
  if (lowFx) phase=handsFull.has(id)?0:2;
  return {dir,step,id,phase};
}

// 屈膝下沉上身，双脚仍锚在地面。手腕和用具共用同一握点。
export function dutyMetrics(m,id,phase) {
  const sink=id==='rest'?12:id==='talk'?7:id==='plant'||id==='reap'?[3,6,10,7][phase]:
    id==='water'?[2,3,5,4][phase]:hit.has(id)?[0,1,4,2][phase]:handsFull.has(id)?2:0;
  const dy=Math.max(0,Math.min(sink,55-m.bodyTop));
  m.lean=id==='plant'||id==='reap'?[1,3,5,2][phase]:hit.has(id)?[-1,1,3,1][phase]:id==='study'||id==='rest'?1:0;
  m.bodyTop+=dy;
  m.headY+=dy;
  m.chinY+=dy;
  m.waistY=Math.min(63,m.waistY+dy);
  if (id==='rest'||id==='talk') {
    m.hwHem+=4;
    m.hemY=71;
  }
  return m;
}

const steel=ramp('#7189a5',{cool:'#1d2143'});
const cord=ramp('#c28143',{cool:'#361e29'});
const silk=ramp('#bd4140',{cool:'#381833'});
const leaf=ramp('#75aa46',{cool:'#204242'});
const ivory=ramp('#f1e5c4',{cool:'#6c5b6c'});
const celadon=ramp('#92d0ca',{cool:'#182d54'});
const bright=MAT.SPARKLE|MAT.STAMP_LOCK;

function arm(s,P,m,side,d,x,y,near) {
  const shX=32+(side?(near?-side*2:side*5)+side*m.lean:d*(m.hwSh-.8));
  const shY=m.bodyTop+2;
  const radius=Math.max(2.5,Math.min(4,m.slR));
  const elbowX=side?shX+(x-shX)*.27:shX+Math.min(4,Math.abs(x-shX)*.44+1)*d;
  const elbowY=Math.min(65,shY+Math.max(6,(y-shY)*.78));
  const a=[shX,shY,elbowX,elbowY,x,y];
  const base=P.robe;
  stroke(s,a,base.dk,radius*2+2,80,organic);
  stroke(s,a,near?base.b:base.md,2*radius,80,organic);
  stroke(s,[shX-1,shY-1,elbowX-1,elbowY-1,x-1,y-1],near?base.lt:base.b,radius*.8,80,organic);
  const dx=x-elbowX,dy=y-elbowY,len=Math.max(1,Math.hypot(dx,dy));
  const ux=dy/len*radius, uy=-dx/len*radius;
  const u=x-dx*2/len,v=y-dy*2/len;
  s.line(u-ux,v-uy,u+ux,v+uy,P.trim.md,81,organic,3);
  s.line(u-ux-1,v-uy-1,u+ux-1,v+uy-1,P.trim.hi,81,organic,1);
}

function hand(s,P,x,y) {
  const pal=P.lin==='jiou'?bronze:P.outDef.armor?steel:P.sk;
  s.disc(x,y,2.55,2.45,pal.md,99,organic);
  s.disc(x-.45,y-.35,2,1.94,pal.b,99,organic);
  s.disc(x-.74,y-.85,1.32,1,pal.hi,99,organic);
}

function strike(s,id,x,y,d,p) {
  const a=[.04,.78,1.95,1.13][p],c=Math.cos(a),v=Math.sin(a);
  const pt=(u,w)=>[x+d*(c*u+v*w),y+u*v-w*c];
  const r=id==='hammer'?9:11;
  const up=(u,w)=>pt(u,r+w);
  stroke(s,[...pt(0,-5),...up(0,2)],timber.dk,5,82,organic);
  stroke(s,[...pt(0,-5),...up(0,2)],timber.b,3,82,organic);
  stroke(s,[...pt(-1,2),...up(-1,1)],cord.lt,2,82,organic);
  stroke(s,[...pt(0,-5),...pt(0,-3)],silk.md,5,83,organic);
  if(id==='axe'){
    face(s,[...up(-3,-2),...up(-3,2),...up(2,2),...up(7,5),...up(8,1),...up(7,-5),...up(2,-2)],steel.dk,84,metal);
    face(s,[...up(-2,-1),...up(-2,2),...up(2,2),...up(6,4),...up(7,1),...up(6,-4),...up(2,-1)],steel.b,84,metal);
    stroke(s,[...up(7,5),...up(8,1),...up(7,-4)],ice.lt,3,85,metal);
    stroke(s,[...up(-2,2),...up(2,2),...up(7,5)],steel.lt,1,85,metal);
  } else if(id==='pick') {
    stroke(s,[...up(-7,-4),...up(-4,-1),...up(0,0),...up(5,-1),...up(8,-4)],steel.dk,4,84,metal);
    stroke(s,[...up(-8,-4),...up(-4,0),...up(0,1),...up(5,0),...up(9,-4)],steel.b,3,84,metal);
    stroke(s,[...up(-9,-5),...up(-4,1),...up(0,2),...up(5,1),...up(10,-5)],ice.lt,1,85,metal);
  } else {
    face(s,[...up(-4,3),...up(6,3),...up(6,-4),...up(-4,-4)],bronze.dk,84,metal);
    face(s,[...up(-4,3),...up(4,3),...up(4,-3),...up(-4,-3)],bronze.b,84,metal);
    stroke(s,[...up(-4,3),...up(6,3)],gold.lt,2,85,metal);
    stroke(s,[...up(6,3),...up(6,-3)],steel.lt,2,85,metal);
  }
  rivet(s,...up(0,0),gold,86);
}

function carry(s,x,y,bundle) {
  if (bundle) {
    // 同向劈开的三根边材，左侧端木见年轮，麻绳压住切面。
    for (const [dx,dy] of [[-1,0],[2,-6],[-2,-12]]) {
      const ax=x-15+dx,ay=y+dy;
      const bx=x+16+dx,by=y+dy-4;
      stroke(s,[ax,ay,bx,by],timber.dk,7,82,organic);
      stroke(s,[ax,ay-1,bx,by-1],timber.b,5,82,organic);
      stroke(s,[ax,ay-2,bx-1,by-2],cord.lt,2,82,organic);
      s.disc(ax,ay,3,3,cord.dk,83,organic);
      s.disc(ax,ay,2.3,2.4,cord.lt,83,organic);
      s.px(ax,ay,timber.md,83,organic);
    }
    for(const dx of [-9,7]){
      stroke(s,[x+dx,y-16,x+dx+2,y-9,x+dx,y+1],cord.dk,4,84,organic);
      stroke(s,[x+dx,y-17,x+dx+2,y-9,x+dx,y],gold.b,2,84,organic);
    }
  } else {
    box(s,x-14,y-12,29,15,timber,82,organic,2);
    for (let i=0;i<3;i++){
      s.rect(x-12,y-9+i*4,25,1,timber.dk,83,organic);
      s.rect(x-12,y-8+i*4,12,1,timber.lt,83,organic);
    }
    for(const dx of [-11,8]) {
      box(s,x+dx,y-13,4,16,steel,84,metal,1);
      rivet(s,x+dx+2,y-10,bronze,85);
    }
    box(s,x-3,y-9,7,7,silk,85,organic,1);
    s.rect(x-1,y-7,2,3,ivory.lt,86,organic);
  }
}

function dish(s,x,y,d,p,cooking) {
  const r=cooking?10:8;
  const pal=cooking?ink:celadon;
  s.disc(x,y+1,r,6,pal.dk,83,organic);
  s.disc(x-.5,y,r-.4,5,pal.b,84,organic);
  s.disc(x-3,y+1,2,3,pal.lt,84,organic);
  s.disc(x,y-1,r,2.8,pal.hi,85,organic);
  s.disc(x,y-1,r-1,1.8,cooking?ember.b:ivory.b,86,organic);
  s.rect(x-2,y-2,3,2,leaf.b,87,organic);
  s.rect(x+2,y-1,2,1,cooking?gold.lt:silk.b,87,organic);
  const u=x+d*[3,2,-1,-2][p],v=y-2-(cooking?0:[0,4,8,3][p]);
  if (cooking) {
    stroke(s,[u,v,x+d*(10-p),y-11],timber.md,3,88,organic);
    stroke(s,[u,v-1,x+d*(10-p),y-12],cord.lt,1,88,organic);
    s.disc(u,v,3,2,steel.lt,89,metal);
  } else {
    for(const j of [-1,1])s.line(u,v+j,x+10*d,y-7+j,cord.dk,88,organic);
    if (p) s.disc(u,v,2,1.6,ivory.lt,89,organic);
  }
}

function leaves(s,x,y,d,p,reap) {
  if (reap) {
    for (let i=-2;i<=2;i++) {
      const u=x+i*3,v=y-12+Math.abs(i)*2;
      stroke(s,[x,y+3,x+i,y-6,u,v],leaf.b,2,83,organic);
      s.disc(u,v,1.8,3,gold.b,84,organic);
      s.disc(u-.5,v-1,1,2,gold.lt,84,organic);
    }
    s.rect(x-3,y-4,7,2,silk.md,85,organic);
  } else {
    const u=x+d*(1+p),v=y-9;
    stroke(s,[x,y+1,u,v],leaf.md,3,83,organic);
    for(const j of [-1,1]){
      face(s,[u,v+3,u+j*2,v,u+j*7,v-2,u+j*6,v+2,u+j*3,v+4],leaf.b,84,organic);
      stroke(s,[u,v+3,u+j*4,v],leaf.lt,1,84,organic);
    }
    s.disc(x,y+1,4,2.8,timber.dk,85,organic);
    s.disc(x-1,y,3,1.4,timber.b,85,organic);
  }
}

function kettle(s,x,y,d,p) {
  const tip=x+d*13,ty=y-7+[0,3,7,4][p];
  stroke(s,[x-4,y-4,x-4,y-9,x+4,y-9,x+4,y-4],bronze.md,3,82,metal);
  stroke(s,[x-4,y-6,x-4,y-10,x+4,y-10],gold.b,1,83,metal);
  stroke(s,[x,y+1,tip,ty],steel.dk,5,84,metal);
  stroke(s,[x,y,tip,ty-1],celadon.b,3,84,metal);
  box(s,x-6,y-6,13,11,celadon,85,metal);
  s.rect(x-6,y-5,12,2,bronze.b,86,metal);
  s.rect(x-6,y-6,6,1,gold.lt,86,metal);
  if (p>0) {
    for(let i=0;i<p+1;i++) {
      const u=tip+d*(1+i),v=ty+3+i*2;
      s.disc(u,v,1,1.8,water.b,87,organic);
      s.px(u,v-1,ice.hi,87,bright);
    }
  }
}

function book(s,x,y,p) {
  for (const d of [-1,1]) {
    face(s,[x,y-4,x+d*10,y-7,x+d*11,y+5,x,y+7],jade.dk,82,organic);
    face(s,[x,y-5,x+d*9,y-8,x+d*10,y+3,x,y+5],d<0?ivory.lt:ivory.b,83,organic);
    for (let n=0;n<3;n++) s.line(x+d*2,y-3+n*3,x+d*(7-n),y-4+n*3,ink.md,84,organic);
  }
  const dx=[-8,-5,2,7][p];
  face(s,[x,y-5,x+dx,y-10,x+dx,y+1,x,y+5],ivory.hi,85,organic);
  s.line(x,y-4,x,y+4,cord.b,85,organic);
}

function lamp(s,x,y,p) {
  const u=x+[-2,-1,1,2][p],v=y+8;
  stroke(s,[x,y,u,v],gold.b,2,82,metal);
  stroke(s,[u,v+6,u+(-1+p),v+10],silk.b,3,83,organic);
  s.disc(u,v,6,7,silk.dk,84,organic);
  s.disc(u-.7,v-.4,5,6,silk.b,84,organic);
  s.disc(u-1,v-1,3,4,ember.b,85,organic);
  s.disc(u-1,v-2,1,3,gold.lt,85,organic);
  for (const d of [-1,1]) box(s,u-4,v+d*6-1,9,3,bronze,86,metal,1);
}

function sit(s,P,side) {
  for (const d of [-1,1]) {
    const x=32+d*(side?7:10),y=68+(side && d===side?-2:1);
    s.disc(x,y,9,5,P.robe.dk,82,organic);
    s.disc(x,y-1,8,4,P.robe.b,83,organic);
    s.disc(x-2,y-2,5,2,P.robe.lt,83,organic);
    stroke(s,[x-d*2,y+3,x+d*5,y+2],P.trim.b,1,84,organic);
  }
}

export function paintDuty(s,P,m,dir,id,p) {
  const side=dir==='east'?1:dir==='west'?-1:0,back=dir==='north';
  const d=side || (back?1:-1),x0=32, y0=m.bodyTop;
  const sitDown=id==='rest'||id==='talk';
  if (sitDown) sit(s,P,side);
  const cx=x0+(side?side*9:back?d*10:0);
  let x=cx,y=m.waistY+1;
  let a=[x0+d*(side?8:m.hwSh+2),Math.min(65,y0+13)];
  let b=[x0-d*(side?-5:m.hwSh+1),Math.min(65,y0+14)];
  const load=handsFull.has(id);
  if (hit.has(id)) {
    a=[x0+d*[15,14,14,15][p],Math.min(53,y0+[2,8,14,11][p])];
  } else if (load) {
    x=x0+side*7;
    y=Math.min(64,m.waistY+8);
    a=[x+(side?3:10)*d,y];b=[x-10*d,y-1];
    if (back) {
      carry(s,x,y,id==='bundle');
      for(const sign of [-1,1]) {
        stroke(s,[x0+sign*8,y0+1,x0+sign*13,y-7,x0+sign*13,y+3],cord.dk,4,92,organic);
        stroke(s,[x0+sign*8,y0+1,x0+sign*13,y-7,x0+sign*13,y+2],cord.b,2,92,organic);
        rivet(s,x0+sign*13,y-6,bronze,93);
      }
      return;
    }
  } else if (id==='water') {
    x=x0+d*(side?14:12);y=Math.min(56,y0+13);
    a=[x,y-8];b=[x-5*d,y];
  } else if (id==='plant'||id==='reap') {
    x=x0+d*(side?17:12);y=Math.min(65,y0+14);
    a=[x,y-2];b=[x0+(side?side*9:-d*9),y0+9];
  } else if (id==='meal'||id==='cook') {
    x=cx;y=y0+10-(id==='meal'?[0,2,4,2][p]:0);
    a=[x+d*(id==='cook'?8-p:8),y-6];b=[x-5*d,y+2];
  } else if (id==='study'){
    y=y0+10;
    a=[x+d*9,y+2];b=[x-d*9,y+2];
  } else if (id==='watch') {
    a=[x0+14*d,Math.min(48,y0+6)];
  } else if (id==='talk') {
    a=[x0+d*(side?13:10),y0+[10,6,1,4][p]];b=[cx-5*d,62];
  } else if (id==='rest') {
    a=[cx+4*d,63-(p>1?1:0)];b=[cx-d*4,63];
  }
  // 北向除背负物资外在躯干绘制前完成，长发与后衣会自然遮住手中物件。
  if (!side || !load) arm(s,P,m,side,-d,...b,false);
  if (!load || !side) arm(s,P,m,side,d,...a,true);
  if (hit.has(id)) strike(s,id,...a,d,p);
  else if (load) carry(s,x,y,id==='bundle');
  else if (id==='water') kettle(s,x,y,d,p);
  else if (id==='plant'||id==='reap') leaves(s,x,y,d,p,id==='reap');
  else if (id==='meal'||id==='cook') dish(s,x,y,d,p,id==='cook');
  else if (id==='study') book(s,x,y,p);
  else if (id==='watch') lamp(s,...a,p);
  else if (id==='talk') {
    s.disc(...b,4,3,celadon.md,85,organic);
    s.disc(b[0],b[1]-2,4,1.4,ivory.lt,86,organic);
    s.disc(b[0],b[1]-2,3,.8,bronze.md,86,organic);
  }
  if (load && side) arm(s,P,m,side,d,...a,true);
  if(!side || !load) hand(s,P,...b);
  hand(s,P,...a);
}
