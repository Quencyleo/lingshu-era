// 天工机械。所有动画按原占地底边绘制，不改变物流坐标与判定。
import { MAT, ramp } from './pixelKernel.js';
import { art, box, face, stroke, rivet, gem, gold, ink, bronze, stone, jade, ice, ember, metal } from './pixelCraft.js';

const steel = ramp('#526f85', { warm:'#d9f1f1', cool:'#121a30', contrast:1.12 });
const enamel = ramp('#286f73', { warm:'#acead0', cool:'#091932', contrast:1.07 });
const porcelain = ramp('#a5bcc4', { warm:'#fff3d8', cool:'#243655', contrast:1.05 });
const copper = ramp('#c16132', { warm:'#ffe2ac', cool:'#421b22' });
const brick = ramp('#ad4331', { warm:'#ffc283', cool:'#351628' });
const smoke = ramp('#77818f');
const DIRECTION_X = [0,1,0,-1], DIRECTION_Y = [-1,0,1,0];
const spark = MAT.SPARKLE;
const turn = Math.PI * 2;

// 顶面和两侧立面分件，下层板边留出连续暗缝。不同部件复用同一入射光向。
function slab(s,x,y,w,h,depth,p,part,cut=4) {
  const right = x+w-1, bottom = y+h-1;
  face(s,[x,y,x+cut,y-depth,right-cut,y-depth,right,y,right,bottom-cut+2,right-cut+2,bottom,x+cut-2,bottom,x,bottom-cut+2],p.dk,part,metal);
  face(s,[x,y,x+cut,y-depth,right-cut,y-depth,right,y],p.lt,part,metal);
  face(s,[x,y,x+cut,y-depth,x+cut+6,y-depth,x+6,y],p.hi,part,metal);
  face(s,[x,y,right,y,right-3,bottom-2,x+3,bottom-2],p.md,part,metal);
  s.rect(x+2,y+1,w-7,Math.max(1,h-4),p.b,part,metal);
  s.line(x,y,right-3,y,p.lt,part,metal);
  s.line(x,y,x+Math.floor(w*0.45),y,p.hi,part,metal);
  s.line(x+1,y+1,x+2,bottom-2,p.lt,part,metal);
  s.line(right-2,y,right-4,bottom-2,p.md,part,metal);
}
function bearing(s,x,y,r,p,part) {
  s.disc(x+1,y+1,r+1,r+1,ink.dk,part,metal);
  s.disc(x,y,r,r,p.md,part,metal);
  s.disc(x-1,y-1,r-1,r-1,p.lt,part,metal);
  s.disc(x,y,r-2,r-2,p.b,part,metal);
  if (r>=5) s.disc(x,y,r-3,r-3,p.dk,part,metal);
  s.rect(x-2,y-r,3,1,p.hi,part,metal);
  rivet(s,x,y,gold,part);
}
function flywheel(s,x,y,r,phase,p,part) {
  bearing(s,x,y,r,p,part);
  const point = (a,dist) => [x+Math.round(Math.cos(a)*dist),y+Math.round(Math.sin(a)*dist)];
  for (let i=0;i<4;i++) {
    const a = phase + i * Math.PI / 2;
    const [cx,cy] = point(a,r-2);
    s.line(x,y,cx,cy,p.b,part,metal,2);
    s.line(x-1,y-1,cx-1,cy-1,p.lt,part,metal);
  }
  s.disc(x,y,3,3,p.b,part,metal);
  const [hx,hy] = point(phase,r-3);
  rivet(s,hx,hy,porcelain,part);
  rivet(s,x,y,p,part);
}
function tube(s,pts,p,part,w=5) {
  stroke(s,pts,p.dk,w+2,part,metal);
  stroke(s,pts,p.b,w,part,metal);
  stroke(s,pts.map(x=>x-1),p.lt,Math.max(1,w-3),part,metal);
}
function shaft(s,x,y,w,h,p,part) {
  const cx=x+Math.floor(w/2);
  s.disc(cx,y+h,w/2,2,p.dk,part,metal);
  s.rect(x,y,w,h,p.md,part,metal);
  s.rect(x,y,Math.floor(w*0.65),h,p.b,part,metal);
  s.rect(x+1,y,Math.max(1,Math.floor(w/5)),h,p.lt,part,metal);
  s.rect(x+2,y,1,Math.ceil(h/2),p.hi,part,metal);
  s.rect(x+w-2,y,2,h,p.dk,part,metal);
  s.disc(cx,y,w/2,2,p.lt,part,metal);
  s.disc(cx,y,w/2-2,1,p.b,part,metal);
}
function foot(s,y,p,live) {
  // 四角承重垫、铸铁底盘和嵌入式信号窗。右侧露出背光面，避免平面贴纸感。
  for (const x of [6,42]) {
    slab(s,x,y-8,16,9,4,ink,1);
    s.rect(x+2,y-4,11,2,steel.md,1,metal);
  }
  slab(s,4,y-15,56,12,8,steel,2,5);
  s.rect(9,y-12,45,6,steel.dk,2,metal);
  for (const x of [6,48]) {
    slab(s,x,y-13,10,10,4,p,3,3);
    rivet(s,x+4,y-9,bronze,3);
  }
  for (let x=18;x<47;x+=4) s.line(x,y-11,x+1,y-7,steel.b,2,metal,2);
  box(s,24,y-12,16,7,ink,4,metal);
  s.rect(26,y-10,12,2, live?jade.md:steel.md,4);
  if (live) {
    s.rect(26,y-10,8,2,jade.lt,4,spark);
    s.rect(26,y-10,3,1,jade.hi,4,spark);
  }
}

// 旋转拨盘。平面铜环位于格心，挡片绕过正在输送的货物。
function splitter(s,frame,live) {
  slab(s,4,19,56,42,13,steel,1,9);
  for(const x of [7,43]) {
    slab(s,x,54,14,10,4,enamel,2);
    rivet(s,x+6,58,bronze,2);
  }
  face(s,[6,25,15,14,49,14,58,25,58,47,49,57,15,57,6,47],ink.dk,3,metal);
  for(let d=0;d<4;d++) {
    const dx=DIRECTION_X[d],dy=DIRECTION_Y[d];
    for(const side of [-1,1]) {
      const x=32-side*dy*8, y=36+side*dx*8;
      stroke(s,[x,y,x+dx*26,y+dy*24],steel.b,5,4,metal);
      stroke(s,[x-1,y-1,x+dx*26-1,y+dy*24-1],porcelain.lt,1,4,metal);
    }
  }
  s.disc(32,39,22,19,steel.dk,5,metal);
  s.disc(32,36,22,19,bronze.md,5,metal);
  s.disc(31,35,21,18,gold.lt,5,metal);
  s.disc(32,36,18,16,ink.md,6,metal);
  const phase = live ? frame*turn/32 : 0;
  for(let n=0;n<8;n++){
    const a=phase+n*turn/8;
    const x=Math.round(32+14*Math.cos(a)), y=Math.round(36+12*Math.sin(a));
    bearing(s,x,y,4,n%2 ? steel : enamel,7);
  }
  s.disc(32,36,11,10,ink.dk,8,metal);
  s.disc(31,35,10,9,enamel.b,8,metal);
  gem(s,32,35,7,live?jade:steel,9,false);
}

// 吸灵仓的抓斗垂直开合，收到货物时先抬升，再把木匣放进内仓。
function collector(s,frame,live) {
  foot(s,87,enamel,live);
  slab(s,8,37,48,35,9,enamel,5);
  for(let x=12;x<55;x+=7) {
    box(s,x,39,6,30,x===47?bronze:copper,6,metal);
    s.rect(x+2,43,1,21,copper.md,6);
  }
  for(const x of [7,48]) {
    shaft(s,x,28,9,39,steel,7);
    for(const y of [31,57]) box(s,x-2,y,13,7,bronze,8,metal);
    rivet(s,x+4,60,gold,8);
  }
  slab(s,6,42,52,7,10,steel,9);
  s.disc(32,39,19,6,ink.dk,10);
  s.disc(32,41,15,3,steel.md,10);
  const lift=live?[0,6,10,9,4,-1,-4,-4][frame]:7;
  const gap=!live || frame>=5?3:0;
  // 吊索由顶梁绞盘收放。
  for(const x of [26,38]) {
    s.rect(x,10,2,17-lift,ink.dk,11);
    s.rect(x,10,1,17-lift,bronze.lt,11,metal);
  }
  if(live && frame<6) {
    const y=Math.min(32,29-lift);
    box(s,22,y,20,12,copper,12);
    for(const x of [25,36]) box(s,x,y,4,12,bronze,13,metal);
    s.rect(29,y+2,7,3,gold.lt,14,metal);
  }
  const fore=24-lift;
  for (const side of [-1,1]) {
    const x=32+side*(12+gap);
    tube(s,[32+side*6,fore,x,fore+4,x,Math.min(39,fore+11),x-side*3,Math.min(40,fore+12)],bronze,15,3);
  }
  slab(s,21,fore,22,7,3,steel,16);
  rivet(s,25,fore+3,gold,16);
  rivet(s,38,fore+3,gold,16);
  slab(s,12,10,40,9,5,enamel,17);
  for (const x of [17,46]) flywheel(s,x,13,6,(x===17?1:-1)*frame*turn/8,bronze,18);
  box(s,20,48,24,22,ink,19,metal);
  gem(s,32,58,11,bronze,20,false);
  gem(s,32,58,8,live?jade:enamel,21,false);
  stroke(s,[28,57,32,61,36,57],live?ice.hi:jade.lt,2,21,metal);
}

function outlet(info,game,ctx,dir) {
  const image=game?.sprites?.props?.['machine_vent_'+dir];
  if (!image) return;
  const x=info.centerX + DIRECTION_X[dir]*12;
  const y=info.centerY + DIRECTION_Y[dir]*12;
  ctx.drawImage(image,x-5,y-5,10,10);
}
export function drawSplitter(ctx,game,info) {
  if(!ctx || !info?.building || !game?.sprites) return;
  const d=(info.building.dir??1)&3;
  const cargo=info.tile?.beltItem;
  const back=((cargo?.fromDir??d)+2)&3;
  // 表示优先试探的端口，最终出料仍由物流模拟按余量与堵塞情况裁决。
  const exits=[(d+3)&3,(d+1)&3,d].filter(k=>k!==back);
  const next=(info.building.splitIdx||0)%exits.length;
  const prev=ctx.globalAlpha;
  for (let i=0;i<exits.length;i++) {
    ctx.globalAlpha=prev*(i===next ? 1:0.45);
    outlet(info,game,ctx,exits[i]);
  }
  ctx.globalAlpha=prev;
  if(cargo) paintCargo(ctx,game.sprites,cargo.item,info.centerX,info.centerY);
}
export function drawReceived(ctx,game,info) {
  const seal=game?.sprites?.props?.machine_received;
  const b=info?.building;
  if (!ctx || !seal || !b || info.lowFx || b.opStatus!=='running' || !(b.activeGlow>3)) return;
  const t=Math.min(1,4-b.activeGlow);
  const alpha=ctx.globalAlpha;
  ctx.globalAlpha=alpha*(1-t*t);
  ctx.drawImage(seal,info.centerX-5,info.py-12-Math.round(10*t),10,10);
  ctx.globalAlpha=alpha;
}

// 传送链的履片以 16 像素为一节，四帧正好前进一节。按世界光向重算横纵轨的平面高光。
// 搭接式链板。沿输送方向作画，朝上的侧面始终受左上方照明。
function belt(s,d,f,live) {
  const horizontal=(d&1)===1, sign=d===1||d===2?1:-1;
  const patch=(u,v,w,h,c,part=1)=>{
    const lo=Math.max(3,u),hi=Math.min(61,u+w);
    if(hi<=lo)return;
    if(horizontal)s.rect(lo,v,hi-lo,h,c,part,metal);
    else s.rect(v,lo,h,hi-lo,c,part,metal);
  };
  patch(3,8,58,48,ink.dk);
  patch(3,13,58,35,steel.dk);
  // 支座与横向主轴。链条向前时每节跨过四个相位。
  for(const u of [9,42]) {
    patch(u,5,14,55,ink.dk);
    patch(u+2,55,10,4,steel.md);
    patch(u+2,55,6,3,steel.b);
    patch(u+3,6,9,3,bronze.md);
  }
  for(let i=-1;i<6;i++){
    const u=i*16+sign*f*4;
    patch(u,14,15,33,ink.md,2);
    patch(u,15,2,31,steel.md,2);
    patch(u+1,17,1,24,steel.b,2);
    patch(u+3,18,10,1,enamel.md,2);
    patch(u+3,22,8,2,ink.b,2);
    patch(u+3,26,7,1,steel.dk,2);
    patch(u+3,39,10,1,ink.b,2);
    patch(u+3,43,10,2,ink.dk,2);
    for(const v of [16,41]) {
      patch(u+4,v,8,4,steel.dk,3);
      patch(u+4,v,6,2,bronze.md,3);
      patch(u+5,v,3,1,bronze.lt,3);
    }
  }
  // 单块铜燕尾，方向固定，滚轮与侧链表现运动，避免货物被花纹吞没。
  for(let j=-7;j<=7;j++) {
    const u=30+sign*(4-Math.abs(j));
    patch(u,31+j,5,1,ink.dk,4);
    patch(u,30+j,4,1,live?bronze.md:steel.md,4);
    patch(u,30+j,2,1,live?(j<0?gold.lt:bronze.b):steel.b,4);
  }
  for(const v of [8,46]){
    const p=v===8?steel:enamel;
    patch(3,v,58,10,ink.dk,5);
    patch(3,v,58,6,p.md,5);
    patch(3,v,58,3,p.b,5);
    patch(3,v,58,1,p.lt,5);
    patch(3,v+5,58,2,steel.dk,5);
    patch(23,v+2,18,4,ink.dk,5);
    patch(25,v+3,14,1,live?jade.b:steel.md,5);
    if(live)patch(26+(sign>0?f:3-f)*3,v+3,3,2,jade.lt,5);
    for(const u of [12,45]){
      const x=horizontal?u+3:v+3,y=horizontal?v+3:u+3;
      bearing(s,x,y,5,bronze,6);
      const spin=(f*sign+4)&3;
      s.rect(x+DIRECTION_X[spin]*3,y+DIRECTION_Y[spin]*3,2,2,gold.lt,6,metal);
    }
  }
}

// 只有真正相连的端口才铺过缝轴，孤立端保留可见的地面。
function coupling(s,vertical) {
  const p=(x,y,w,h,c,k=1)=>vertical?s.rect(y,x,h,w,c,k,metal):s.rect(x,y,w,h,c,k,metal);
  p(4,8,12,48,ink.dk);
  p(6,12,8,38,ink.md);
  p(6,17,6,28,steel.md,2);
  p(6,17,2,26,steel.b,2);
  p(7,18,1,16,steel.lt,2);
  p(9,23,2,17,steel.dk,2);
  for(const j of [8,46]){
    p(3,j,14,9,ink.dk,3);
    p(3,j,14,6,steel.md,3);
    p(3,j,14,2,steel.b,3);
    p(6,j-1,8,9,bronze.md,4);
    p(6,j-1,8,2,bronze.lt,4);
    p(8,j+1,4,4,ink.md,4);
    p(8,j+1,3,2,porcelain.b,4);
  }
}
function signal(s,stopped) {
  const p=stopped?copper:steel;
  box(s,4,4,16,14,ink,1,metal);
  box(s,5,5,14,11,p,2,metal);
  for(const x of [8,13]){
    s.rect(x,7,3,7,p.dk,3,metal);
    s.rect(x,7,2,6,stopped?gold.lt:porcelain.lt,3,metal);
  }
}

function vent(s,d) {
  box(s,3,4,14,13,ink,1,metal);
  box(s,4,4,12,11,bronze,2,metal);
  box(s,5,5,10,9,steel,3,metal);
  const x = DIRECTION_X[d], y = DIRECTION_Y[d];
  const pts = [9-x*2-y*3,9-y*2+x*3,9+x*2,9+y*2,9-x*2+y*3,9-y*2-x*3];
  stroke(s,pts,ink.dk,4,4);
  stroke(s,pts,gold.lt,2,4,metal);
}

const machines = ['drill','furnace','assembler','collector','splitter'];
export function isWorkshopMachine(id) {
  return machines.includes(id);
}
export function machineWorking(b,powered,tile=null) {
  if (b.id === 'splitter') return !!(powered && tile?.beltItem);
  if (b.id === 'collector') return !!(powered && b.opStatus !== 'no_power' && b.activeGlow > 0);
  if (!powered || (b.opStatus && b.opStatus !== 'running') || b.production?.readyOutput || b.readyOutput) return false;
  return !!(b.opStatus === 'running' || b.inputItem || b.hasMat || b.production?.activeJob || b.workProgress>0);
}
export function machineSprite(bank,b,elapsed,working,lowFx) {
  const id=b.id;
  if(!working) return bank[id+'_idle'] || bank[id];
  // 钻头每批三次冲击，装配臂每批四次对位。冶炼期间炉火独立跳动。
  const driven = (id==='drill' || id==='assembler') && Number.isFinite(b.workProgress);
  const t = id==='collector' ? (4-b.activeGlow)*6 : driven ? b.workProgress*(id==='drill'?24:32) : elapsed*8;
  const frame = Math.floor(t) & (lowFx?6:7);
  return bank[id+'_'+frame] || bank[id];
}
export function registerMachineArt(bank) {
  const b=bank.buildings;
  const jobs = { drill:[104,drill], furnace:[98,furnace], assembler:[90,assembler], collector:[92,collector], splitter:[68,splitter] };
  for (const id of machines) {
    const [height,paint] = jobs[id];
    for(let frame=0;frame<8;frame++) b[id+'_'+frame]=art(64,height,s=>paint(s,frame,true),'building');
    b[id+'_idle']=art(64,height,s=>paint(s,0,false),'building');
    b[id]=b[id+'_3'];
  }
  for(let d=0;d<4;d++) {
    const name = 'belt_'+d+'_';
    for(let f=0;f<4;f++) b[name+f]=art(64,64,s=>belt(s,d,f,true),'building');
    b[name+'idle']=art(64,64,s=>belt(s,d,0,false),'building');
    for (const input of [(d+1)&3,(d+3)&3]) {
      const turnKey = 'belt_curve_'+input+'_'+d+'_';
      for (let f=0;f<4;f++) b[turnKey+f]=art(64,64,s=>elbow(s,input,d,f,true),'building');
      b[turnKey+'idle']=art(64,64,s=>elbow(s,input,d,0,false),'building');
    }
    if (bank.props) bank.props['machine_vent_'+d]=art(20,20,s=>vent(s,d));
  }
  b.belt=b.belt_1_0;
  if (bank.props) {
    bank.props.machine_join_h=art(20,64,s=>coupling(s,false));
    bank.props.machine_join_v=art(64,20,s=>coupling(s,true));
    bank.props.machine_blocked=art(24,22,s=>signal(s,true));
    bank.props.machine_unpowered=art(24,22,s=>signal(s,false));
  }
  if (bank.props) bank.props.machine_received=art(20,20,s=>{
    gem(s,10,9,7,jade,1,false);
    stroke(s,[6,9,9,12,14,6],gold.hi,2,2,metal);
  });
  if (bank.props) bank.props.machine_shadow=art(32,20,s=>{
    s.disc(16,11,12,4,'rgba(8,16,27,0.30)',1,MAT.NO_OUTLINE);
    s.disc(16,11,9,3,'rgba(8,16,27,0.64)',1,MAT.NO_OUTLINE);
  });
}
export function drawOutputVent(ctx,game,info) {
  const b=info?.building;
  if(!ctx || !b || b.blueprint) return;
  outlet(info,game,ctx,(b.dir??1)&3);
}

// 转角以实际进料方向和出料方向为两条切线。货物沿半径半格的圆弧转向，端点和直段共用位置。
function elbow(s,input,d,frame,live) {
  const ix=DIRECTION_X[input], iy=DIRECTION_Y[input];
  const ox=DIRECTION_X[d], oy=DIRECTION_Y[d];
  const cx=31.5*(1+ox-ix), cy=31.5*(1+oy-iy);
  // 铸钢底架托住弧形滚台，拐角外露的检修盘盖带铜销。
  slab(s,4,10,56,50,5,steel,1,6);
  box(s,8,11,48,45,ink,2,metal);
  const latchX=cx<32?51:12, latchY=cy<32?51:12;
  bearing(s,latchX,latchY,6,bronze,3);
  for (let y=3;y<=60;y++) for (let x=3;x<=60;x++) {
    const dx=x-cx,dy=y-cy;
    const r=Math.hypot(dx,dy);
    if (r<7 || r>57) continue;
    const angle=Math.atan2(dx*ix+dy*iy,-dx*ox-dy*oy);
    const u=angle*96/Math.PI;
    const edge=Math.abs(r-32);
    const seam=(Math.floor(u)-frame*4+16)%16;
    const light=x+y<=61;
    let col;
    if(edge>24) col=ink.dk;
    else if(edge>22) col=light?porcelain.lt:steel.b;
    else if(edge>17) {
      const socket=Math.round(u)%24;
      col=socket<2?bronze.dk:socket<4?(light?gold.lt:bronze.b):socket<7?(light?bronze.b:bronze.md):(light?steel.b:steel.md);
    } else if(edge>15) col=live?enamel.b:steel.md;
    else {
      const chevron=Math.floor(u)+Math.floor(edge*.75);
      if(edge<8&&chevron>=25&&chevron<29) col=live?(chevron===25?gold.lt:bronze.b):steel.b;
      else if(edge>13||seam===15)col=ink.dk;
      else if(seam<=1)col=light?steel.b:steel.md;
      else col=edge>10?(light?steel.md:ink.dk):(light?ink.b:ink.md);
    }
    // 底盘、两侧铜链、滚轮分别受光。弯道会遮住内侧的下缘。
    const part=edge>22?4:edge>15?5:edge>13?6:7;
    s.px(x,y,col,part,metal);
  }
}
function validDirection(d) {
  return Number.isInteger(d) && d>=0 && d<4;
}
export function beltInlet(world,tile,d,readTile) {
  if(validDirection(tile.beltItem?.fromDir)) return tile.beltItem.fromDir;
  // 空带只看已加载的上游，不为镜头外的物流网络生成新区块。多端汇入时不猜测货源。
  if (!readTile) return d;
  let feed=-1;
  for (let i=0;i<3;i++) {
    const side = (d + (i===2?3:i)) & 3;
    const prev = readTile(world,tile.x-DIRECTION_X[side],tile.y-DIRECTION_Y[side],false)?.building;
    if(!prev || prev.blueprint || prev.hostile) continue;
    const heading = prev.dir??1;
    if (prev.id==='splitter' ? side!==((heading+2)&3) :
        (prev.id==='belt' || (prev.id!=='collector' && isWorkshopMachine(prev.id)) || prev.id==='resonance_furnace') && heading===side) {
      if (side===d || feed>=0) return d;
      feed=side;
    }
  }
  return feed<0 ? d : feed;
}
export function cargoOffset(input,d,progress) {
  const t=Math.min(1,Math.max(0,Number(progress)||0));
  const dx=DIRECTION_X[d],dy=DIRECTION_Y[d];
  if(!validDirection(input) || input===d) return [(t-0.5)*32*dx,(t-0.5)*32*dy];
  if ((input&1)===(d&1)) {
    const dist=16*Math.abs(1-2*t);
    return [dx*dist,dy*dist];
  }
  const a=t*Math.PI*0.5;
  const outgoing=16*(1-Math.cos(a)),incoming=16*(Math.sin(a)-1);
  return [dx*outgoing+DIRECTION_X[input]*incoming,dy*outgoing+DIRECTION_Y[input]*incoming];
}
function paintCargo(ctx,bank,item,x,y) {
  const sprite=bank.getItemSprite?.(item) || bank.items?.[item] || bank.items?.iron_ore;
  if(!sprite) return;
  const shadow=bank.props?.machine_shadow;
  if(shadow) ctx.drawImage(shadow,x-8,y+1,16,10);
  ctx.drawImage(sprite,x-8,y-9,16,16);
}
const receivers=new Set(['collector','grand_warehouse','warehouse_grand','armory','storage_chest','arrow_turret']);
const directional=new Set(['belt','splitter','furnace','resonance_furnace','assembler','ferment_barrel','drying_rack']);
// 先铺设机座，随后按接头、货载两次合成。可防止朝东或朝南的货载被下一格画面盖掉。
export function drawBelt(ctx,bank,world,tile,px,py,distance,live,readTile,batch) {
  const d=(tile.building.dir??1)&3;
  const input=beltInlet(world,tile,d,readTile);
  const turn=(input&1)!==(d&1),cargo=tile.beltItem;
  const phase=Math.floor(distance*(turn?12:16))&3;
  const strip=turn ? 'belt_curve_'+input+'_'+d+'_' : 'belt_'+d+'_';
  const blocked=cargo?.blocked===true;
  const sprite=bank.buildings[strip+(live&&!blocked?phase:'idle')] || bank.buildings['belt_'+d+'_0'];
  if(sprite)ctx.drawImage(sprite,px,py,32,32);
  if(batch&&readTile){
    const dx=DIRECTION_X[d],dy=DIRECTION_Y[d];
    const next=readTile(world,tile.x+dx,tile.y+dy,false)?.building;
    if(next&&!next.blueprint&&!next.hostile&&!next.isBlueprint&&!next.townOwned&&(
      receivers.has(next.id)||(directional.has(next.id)&&(next.dir??1)!==((d+2)&3))
    )){
      const link=bank.props?.[dx?'machine_join_h':'machine_join_v'];
      if(link)batch.links.push(link,px+(dx?11+dx*16:0),py+(dy?11+dy*16:0));
    }
    if(!live||blocked){
      const flag=bank.props?.[!live?'machine_unpowered':'machine_blocked'];
      if(flag)batch.flags.push(flag,px+10,py+20);
    }
  }
  if(!cargo)return;
  const [x,y]=cargoOffset(input,d,cargo.progress);
  const left=px+16+Math.round(x),top=py+16+Math.round(y);
  if(batch)batch.cargo.push(cargo.item,left,top);
  else paintCargo(ctx,bank,cargo.item,left,top);
}
export function finishBelts(ctx,bank,{links,cargo,flags}) {
  for(let i=0;i<links.length;i+=3) {
    const img=links[i];
    ctx.drawImage(img,links[i+1],links[i+2],img.drawW,img.drawH);
  }
  for(let i=0;i<cargo.length;i+=3)paintCargo(ctx,bank,cargo[i],cargo[i+1],cargo[i+2]);
  for(let i=0;i<flags.length;i+=3)ctx.drawImage(flags[i],flags[i+1],flags[i+2],12,11);
}

function drill(s,frame,live) {
  const phase = frame*turn/8;
  const drop = live ? Math.round((1-Math.cos(phase))*5.5) : 0;
  foot(s,99,bronze,live);
  s.disc(32,80,19,6,porcelain.md,5,metal);
  s.disc(32,80,17,5,ink.dk,5);
  s.disc(32,81,13,3,steel.dk,5);
  s.disc(31,80,10,3,'#0d121a',5);
  tube(s,[8,71,8,36,17,28,20,18],copper,5,4);
  tube(s,[47,29,55,37,55,59],enamel,5,3);
  box(s,5,45,8,8,bronze,6,metal);
  // 背面的交叉梁和双轨。
  for(const d of [-1,1]){
    tube(s,[32+20*d,74,32-12*d,34],steel,6,3);
    tube(s,[32+20*d,76,32+8*d,14],d===-1?steel:ink,7,7);
    stroke(s,[32+16*d,73,32+8*d,28],bronze.lt,2,7,metal);
    slab(s,d===-1?5:45,69,14,12,6,steel,8,3);
    rivet(s,32+20*d,74,bronze,9);
  }
  // 传动箱上盖和嵌铜的青钢飞檐。
  slab(s,20,8,24,10,4,bronze,9);
  for(let i=0;i<4;i++) s.rect(24+i*5,8,3,6,bronze.dk,9,metal);
  face(s,[7,11,15,15,24,11,41,11,50,15,57,11,53,22,43,25,19,25,11,21],enamel.md,10,metal);
  face(s,[7,11,15,15,24,11,41,11,48,15,57,11,51,18,43,20,16,20,11,17],enamel.b,10,metal);
  stroke(s,[8,12,15,15,24,11,41,11,49,15,56,12],gold.lt,2,10,metal);
  stroke(s,[12,20,18,22,44,22,53,19],bronze.b,2,10,metal);
  for(const x of [17,22,39,44]) s.rect(x,15,2,4,enamel.lt,10,metal);
  gem(s,32,18,6,gold,11,false);
  gem(s,32,18,4,live?jade:steel,12,false);
  // 镍钢缸杆、铸铜夹头。
  shaft(s,27,26,10,17+drop,porcelain,13);
  shaft(s,23,27,18,11,bronze,14);
  for (const y of [28,34]) slab(s,21,y,22,5,2,copper,15,3);
  for (const side of [-1,1]) {
    const x = 32+side*17;
    flywheel(s,x,31,10,side*phase+Math.PI/2,side<0?bronze:copper,16);
    const wristX = x+Math.round(Math.cos(side*phase-Math.PI/2)*6);
    const wristY = 31+Math.round(Math.sin(side*phase-Math.PI/2)*6);
    tube(s,[wristX,wristY,32+side*8,45+drop],porcelain,17,3);
    rivet(s,wristX,wristY,bronze,18);
  }
  const crown = 43+drop;
  slab(s,20,crown,24,8,4,steel,18);
  for(const x of [24,38]) rivet(s,x,crown+3,gold,19);
  s.rect(29,crown+1,6,4,live?jade.lt:steel.md,19,metal);
  // 螺旋沟槽的亮边与暗面随转向连续滚动，尖端始终对准沉井中心。
  for (let i=0;i<22;i++) {
    const y = crown+8+i;
    const r = Math.max(1,Math.round(8-i*0.31));
    for (let dx=-r;dx<=r;dx++) {
      const t = dx/r;
      const twist = (i+Math.round(t*2)+8-frame)%8;
      const col = twist>=6 ? steel.dk : twist>=4 ? steel.md : twist<2
        ? (t<0?porcelain.hi:porcelain.b) : (t< -0.5?gold.lt:t<0.25?bronze.b:bronze.md);
      s.px(32+dx,y,col,20,metal);
    }
  }
  if(live && frame>=3 && frame<=6) grit(s,32,79,frame*2,21);
}

// 双连杆装配臂。肘部位置由肩轴、腕点和两节定长摇臂反解，回程时让开工作面。
function arm(s,side,x,y,part) {
  const sx = 32+side*17, sy = 48;
  const dx = x-sx, dy = y-sy;
  const dist = Math.max(1,Math.hypot(dx,dy));
  const bend = Math.sqrt(Math.max(0,12*12-dist*dist/4));
  const ex = Math.round((x+sx)/2 - side*dy*bend/dist);
  const ey = Math.round((y+sy)/2 + side*dx*bend/dist);
  tube(s,[sx,sy,ex,ey],enamel,part,8);
  tube(s,[ex,ey,x,y],bronze,part+1,6);
  stroke(s,[ex-side,ey-2,x+side,y-2],gold.lt,2,part+1,metal);
  bearing(s,sx,sy,6,steel,part+2);
  bearing(s,ex,ey,5,bronze,part+2);
  box(s,x-3,y,7,8,porcelain,part+3,metal);
  bearing(s,x,y,4,enamel,part+4);
  face(s,[x-3,y+7,x+3,y+7,x+1,y+13,x-1,y+13],copper.md,part+5,metal);
  s.rect(x-1,y+8,2,5,gold.lt,part+5,metal);
}
function assembler(s,frame,live) {
  foot(s,85,enamel,live);
  // 后背铜制液压总管、散热鳍与悬吊式压力表。
  tube(s,[10,57,10,27,17,18,47,18,54,27,54,56],copper,5,4);
  for(const x of [15,41]) {
    shaft(s,x,14,8,43,steel,6);
    for (const y of [17,23,29]) box(s,x-1,y,10,4,porcelain,7,metal);
  }
  slab(s,14,10,36,11,5,enamel,8,5);
  for (let x=18;x<=45;x+=4) s.rect(x,12,2,6,enamel.dk,8,metal);
  bearing(s,32,17,9,gold,9);
  s.disc(32,17,6,6,'#e9e0be',10);
  const gauge = live ? Math.round(3-Math.cos(frame*turn/8)*2) : -4;
  s.line(32,18,32+gauge,14,brick.b,10,0,2);
  rivet(s,32,18,steel,10);
  // 带侧向滑轨的转盘，焊点照亮邻近工件。
  slab(s,7,62,50,11,12,steel,11);
  for(const x of [9,45]) {
    shaft(s,x,48,10,15,enamel,12);
    box(s,x-2,59,14,9,bronze,13,metal);
    rivet(s,x+4,63,porcelain,14);
  }
  s.disc(32,62,17,8,ink.dk,15);
  s.disc(32,59,17,7,bronze.md,15,metal);
  s.disc(32,57,16,6,porcelain.lt,15,metal);
  s.disc(32,57,14,5,ink.b,15,metal);
  if(live) {
    const offset = Math.round(3*Math.sin(frame*turn/8));
    slab(s,24+offset,54,16,7,3,copper,16,3);
    box(s,26+offset,53,11,5,enamel,17,metal);
    s.rect(27+offset,54,7,2,jade.lt,17,spark);
  }
  const approach = live ? [10,8,6,4,5,7,9,11][frame] : 12;
  for(const side of [-1,1]) {
    const x = 32+side*approach+(live ? Math.round(3*Math.sin(frame*turn/8)) : 0);
    const y = 35+(live ? [0,1,4,5,5,4,2,0][frame] : -1);
    arm(s,side,x,y,side<0 ? 18:24);
    if (live && frame>=1 && frame<=6) {
      s.line(x,y+11,x-side,55,ice.b,31,MAT.CRYSTAL,3);
      s.line(x,y+11,x-side,55,ice.hi,31,spark);
      s.disc(x-side,54,2,2,gold.hi,31,spark);
    }
  }
  if (live && frame>=2 && frame<=5) grit(s,32,55,frame,32,true);
}

// 三段风炉。左侧铸壳风箱鼓风，右侧排气；焰舌在炉膛弧口内摆动，不越过石拱。
function furnace(s,frame,live) {
  foot(s,93,copper,live);
  const f = live ? frame : 0;
  const air = live ? Math.round(2-2*Math.cos(f*turn/8)) : 0;
  // 两段烟道与铆接抱箍。
  shaft(s,44,22,11,38,steel,5);
  slab(s,41,22,17,8,4,bronze,6,3);
  s.disc(49,20,6,2,ink.dk,7);
  if (live) for(let i=0;i<3;i++) {
    const shift = (f+i*3)%8;
    const x=49+Math.round(shift*0.7+Math.sin(shift*1.4));
    const y=17-Math.round(shift*1.5);
    s.disc(x,y,2+shift*0.33,2,shift<3?smoke.dk:smoke.md,8,MAT.ORGANIC);
    s.disc(x-1,y-1,1+shift*0.28,1,smoke.b,8,MAT.ORGANIC);
  }
  if (live) {
    const x=54+Math.round(Math.sin(f*turn/8)*2);
    s.disc(x,6,4,2,smoke.md,8,MAT.ORGANIC);
    s.disc(x-1,5,3,1,smoke.lt,8,MAT.ORGANIC);
  }
  for(const y of [31,46]) box(s,43,y,13,5,copper,9,metal);
  // 钟形炉冠，铜架和砖缝绕圆柱曲面展开。
  shaft(s,22,19,18,15,steel,10);
  slab(s,18,18,26,7,4,copper,11);
  for (let x=23;x<40;x+=4) s.rect(x,25,2,8,live?ember.b:steel.dk,11);
  for(let y=29;y<=74;y++) {
    const r=Math.min(21,10+Math.floor((y-29)*0.92));
    for(let dx=-r;dx<=r;dx++) {
      const u=dx/r;
      const depth=Math.round(3*Math.sqrt(1-u*u));
      const row=y-depth;
      const grout=row%7===0 || ((dx+40+Math.floor(row/7)*5)%11===0);
      const c=grout ? (u>0.4 ? brick.dk : brick.md) : u< -0.65 ? brick.lt : u<0.2 ? brick.b : u<0.72 ? brick.md : brick.dk;
      s.px(31+dx,y,c,12);
    }
  }
  for(const y of [37,49,71]) {
    const r = y===37 ? 18:22;
    for(let x=-r;x<=r;x++) {
      const lip=y+Math.round(3*Math.sqrt(1-(x/r)**2));
      const p=y===49 ? bronze:steel;
      s.rect(31+x,lip,1,6,p.dk,13,metal);
      s.rect(31+x,lip,1,4,x<-6?p.lt:x<9?p.b:p.md,13,metal);
      s.px(31+x,lip,x<0?p.hi:p.lt,13,metal);
    }
    for(const x of [16,46]) rivet(s,x,y+3,gold,14);
  }
  // 左风箱的折板在曲轴驱动下压缩，外露铜管绕过炉肩。
  tube(s,[9,64,9,42,16,34,22,34],bronze,15,4);
  box(s,5,58,12,20,ink,16,metal);
  for (let i=0;i<4;i++) box(s,5,55+air+i*4-Math.round(i*air/4),12,4,copper,17,metal);
  slab(s,4,52+air,14,6,3,steel,18,3);
  flywheel(s,51,66,7,turn*f/8,bronze,18);
  // 炉门拱券上下错缝，拱顶有锁石，炉膛内设铁栅。
  for(let i=0;i<=13;i++){
    const dx=Math.round(Math.sqrt(Math.max(0,13*13-(13-i)**2)));
    const y=49+i;
    s.rect(31-dx,y,dx*2+1,1,stone.md,19);
    s.rect(31-dx,y,dx+3,1,stone.lt,19);
    if(i>4) {
      const iw=Math.round(Math.sqrt(Math.max(0,9*9-(13-i)**2)));
      s.rect(31-iw,y,iw*2+1,1,ink.dk,20);
    }
  }
  for(const x of [18,41]) box(s,x,62,5,13,x<30?stone:steel,19);
  s.rect(23,62,18,12,ink.dk,20);
  box(s,27,47,9,8,bronze,21,metal);
  rivet(s,31,50,gold,22);
  if(live) {
    const flicker=[0,3,1,5,2,1,4,2];
    for(const [i,x] of [26,30,34,38].entries()){
      const high = (i===0 || i===3 ? 65:61) - flicker[(i*2+f)%8];
      const sway = Math.round(2*Math.sin((i+f)*turn/8));
      face(s,[x-3,74,x-2,64,x+sway,high,x+3,69,x+3,74],ember.b,23,spark);
      face(s,[x-2,74,x+sway,high+3,x+2,74],gold.lt,24,spark);
    }
    s.disc(32,71,8,3,'#ffefae',25,spark);
  }
  for(const x of [26,37]) s.line(x,65,x,73,steel.dk,26,metal,2);
  slab(s,17,76,29,6,3,steel,27);
  if(live) {
    s.rect(23,74,16,2,'#ff8b32',28,spark);
    s.rect(26,74,8,1,gold.hi,28,spark);
  }
}
function grit(s,x,y,frame,part,hot=false) {
  for(let i=0;i<5;i++) {
    const t = (frame + i*3) % 8 / 8;
    const d = i % 2 === 0 ? -1 : 1;
    const px = x + Math.round((3+t*(7+i))*d);
    const py = y - Math.round(Math.sin(t*Math.PI)*(4+i*2));
    s.rect(px,py,2,2,hot ? ember.lt : bronze.b,part,spark);
    s.px(px,py,hot ? gold.hi : gold.lt,part,spark);
  }
}
