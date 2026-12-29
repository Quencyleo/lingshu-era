// 远行、衣甲及设施的随身小像。手绘图标与场景建筑分离，热栏上固定可辨的角度和轮廓。
import { MAT, ramp } from './pixelKernel.js';
import { art, face, stroke, box, rivet, gem, bronze, timber, ink, stone, jade, lacquer, gold, water, ice, ember, crystal, metal, organic } from './pixelCraft.js';

const paint = {};
const linen = ramp('#c8b692', {warm:'#fffdd9',cool:'#503d53',contrast:1.55});
const steel = ramp('#7991ad', {warm:'#f5ffff',cool:'#14162a',contrast:1.64});
const indigo = ramp('#575aab', {warm:'#cedcff',cool:'#190f40',contrast:1.52});
const vermilion = ramp('#cf3e35', {warm:'#ffe38c',cool:'#431331',contrast:1.47});
const reed = ramp('#6ba54a', {warm:'#ffff98',cool:'#0d333d',contrast:1.57});
const amber = ramp('#e59630', {warm:'#fffcb2',cool:'#721c24',contrast:1.54});
const shine = MAT.SPARKLE;

// 装饰层随外部图集加载，不替换已经注册好的高清收藏。
export function registerFieldKitArt(bank) {
  if (!bank?.items || typeof document === 'undefined') return;
  for (const [id, draw] of Object.entries(paint)) {
    const src = bank.items[id];
    if (src?.width === 32 && src.height === 32 && src.drawW === 16 && src.drawH === 16) continue;
    bank.items[id] = art(32, 32, draw, 'icon32');
  }
  if (bank.props) for (const status of ['open','sold','working','ready']) {
    bank.props['trade_sign_'+status] ??= tradeSign(status);
  }
}

function bar(s, pts, p, w=4, id=1) {
  const edge=pts.map((v,i)=>i%2?v-1:v);
  stroke(s,pts,p.dk,w,id,metal);
  stroke(s,edge,p.b,Math.max(1,w-1),id,metal);
  stroke(s,edge.map((v,i)=>i%2?v-1:v),p.lt,1,id,metal);
}

function round(s,x,y,r,p,id=1,core) {
  s.disc(x,y,r,r,p.dk,id,metal);
  s.disc(x-1,y-1,r-1,r-1,p.b,id,metal);
  s.disc(x-1,y-2,r-2,r-2,p.lt,id,metal);
  if (core) s.disc(x,y,r-2,r-2,core,id,metal);
  s.line(x-2,y-r+1,x,y-r,p.hi,id,shine);
}

function fins(s,x,y,p,id) {
  face(s,[x,y,x-5,y-2,x-9,y-7,x-4,y-6,x-2,y-10,x,y-5,x+3,y-9,x+3,y-4,x+2,y-2],p.md,id,organic);
  face(s,[x,y-1,x-4,y-3,x-7,y-6,x-2,y-5,x-2,y-8,x,y-5,x+2,y-7,x+1,y-3],p.lt,id,organic);
  stroke(s,[x-5,y-5,x,y-2,x-1,y-5],p.hi,1,id,organic);
}

// 街坊垂招。柜台中心挂真实商品小像，外圈挂绳、铜扣和下坠由此处绘制。
function tradeSign(state) {
  const sold=state==='sold', ready=state==='ready', wait=state==='working';
  const rim=sold?steel:ready?jade:gold;
  return art(48,64,s=>{
    for (const side of [-1,1]) {
      const x=24+side*12;
      stroke(s,[24,4,x,14,x,24],timber.dk,4,1);
      stroke(s,[23,3,x-1,13,x-1,20],rim.lt,1,1,metal);
    }
    round(s,24,5,4,bronze,2,ink.md);
    rivet(s,23,5,rim,2);
    if (ready) {
      // 绸结向下垂开，远看也能认出成单。
      for (const d of [-1,1]) {
        const x=24+12*d;
        face(s,[24,42,x,43,x+d*6,59,x-d,56,x-4*d,60],jade.dk,3);
        face(s,[23,43,x,43,x+d*4,56,x,53,x-4*d,59],jade.b,3);
        stroke(s,[x-2*d,44,x+2*d,53],jade.lt,2,3);
        stroke(s,[x-4*d,46,x-2*d,53],gold.lt,1,3,metal);
      }
    }
    round(s,24,30,21,sold?stone:timber,4);
    round(s,24,29,19,rim,5);
    s.disc(24,29,17,17,ink.dk,5);
    s.disc(24,30,16,16,ink.md,5);
    s.disc(24,31,15,14,ready?jade.dk:ink.b,5);
    for (const x of [4,44]) {
      box(s,x-2,24,5,11,bronze,6,metal,1);
      rivet(s,x,28,rim,6);
    }
    if (wait) {
      box(s,16,45,16,16,bronze,7,metal);
      box(s,18,46,12,14,ink,7);
      face(s,[19,48,29,48,24,54],linen.lt,8);
      face(s,[19,58,24,52,29,58],gold.b,8);
      s.rect(22,50,4,2,amber.b,8);
      s.rect(23,52,2,4,gold.hi,8,shine);
    } else if (sold) {
      // 铜锁。露出锁舌的亮边，减少闭市时的杂色。
      stroke(s,[20,52,20,47,22,45,26,45,28,47,28,52],steel.dk,5,7,metal);
      stroke(s,[19,51,19,46,22,44,26,44,27,47,27,51],steel.lt,2,7,metal);
      box(s,16,49,16,11,timber,8);
      box(s,18,50,12,8,bronze,8,metal,1);
      s.disc(24,53,2,2,ink.dk,8);
      s.rect(23,53,2,4,ink.dk,8);
    } else if (ready) {
      round(s,24,51,8,gold,7,ink.dk);
      stroke(s,[20,51,23,54,28,48],jade.hi,2,8,shine);
    } else {
      face(s,[18,59,20,49,28,49,30,59,25,58,23,60,22,58],vermilion.dk,6);
      face(s,[19,58,20,50,26,50,28,58,23,56],vermilion.b,6);
      s.rect(21,51,2,5,vermilion.lt,6);
      box(s,19,47,10,5,gold,7,metal,1);
      gem(s,24,49,3,vermilion,8,false);
    }
  });
}

paint.tool_fish=s=>{
  stroke(s,[23,5,25,9,26,16,25,21],ice.lt,1,1,metal);
  stroke(s,[4,27,9,19,15,11,20,6,24,5],timber.dk,3,2);
  stroke(s,[5,25,9,18,15,10,19,6,24,4],amber.b,2,2);
  stroke(s,[6,23,10,16,17,8,21,5,24,4],gold.lt,1,2);
  for(const [x,y] of [[11,15],[15,10],[19,6],[23,4]]) {
    s.line(x-1,y,x+1,y+2,vermilion.md,2,metal);
    s.px(x-1,y,linen.hi,2,shine);
  }
  bar(s,[5,27,10,20],timber,5,3);
  for(const [x,y] of [[5,25],[7,22],[9,19]]) s.line(x-1,y,x+2,y+2,bronze.lt,3,metal);
  round(s,13,22,5,bronze,4,ink.md);
  gem(s,13,21,2,jade,4,false);
  stroke(s,[25,24,25,27,22,28,21,25],steel.lt,1,5,metal);
  s.disc(25,20,3,4,vermilion.b,5);
  s.rect(22,20,7,2,linen.hi,5);
  s.rect(23,17,2,2,ember.hi,5,shine);
};

paint.belt=s=>{
  const loop=[7,24,7,22,18,9,23,8];
  stroke(s,loop,ink.dk,10,1,metal);
  for (const [x,y] of [[8,23],[14,17],[21,10]]) round(s,x,y,5,steel,2,ink.md);
  stroke(s,[5,20,17,6,21,5,26,7,27,11,15,25,10,27,6,25],bronze.md,4,3,metal);
  face(s,[4,19,16,5,21,4,25,7,13,23,8,23],ink.b,4,metal);
  for(let i=0;i<5;i++) {
    const x=5+i*3,y=19-i*3;
    s.line(x,y,x+6,y+2,steel.b,4,metal,2);
    s.line(x,y-1,x+5,y+1,steel.lt,4,metal);
  }
  bar(s,[4,19,16,5,21,5],bronze,3,5);
  bar(s,[6,24,12,25,26,9],bronze,3,5);
  for (const [x,y] of [[8,17],[13,12]]) {
    stroke(s,[x,y,x+6,y,x+5,y+4],jade.md,3,6,metal);
    stroke(s,[x,y-1,x+6,y-1,x+5,y+3],jade.hi,2,6,shine);
  }
  rivet(s,25,10,gold,7);
  rivet(s,8,25,gold,7);
};

paint.power=s=>{
  round(s,16,16,12,bronze,1,ink.b);
  for(const [x,y] of [[6,13],[13,25],[25,18],[19,6]]) rivet(s,x,y,jade,2);
  face(s,[19,3,24,4,18,13,24,14,11,29,7,28,14,18,8,18],amber.md,3,metal);
  face(s,[18,3,22,3,16,13,23,13,8,28,13,17,7,17],gold.lt,4,metal);
  face(s,[18,3,20,3,14,14,20,14,8,17],gold.hi,4,shine);
};

function robe(s,combat=false) {
  const p=combat?steel:linen, trim=combat?vermilion:indigo;
  for (const d of [-1,1]) {
    const x=d<0?3:21;
    face(s,[x+3,8,x+8,7,x+8,20,x+5,23,x,21],p.md,1,organic);
    face(s,[x+3,8,x+7,8,x+5,19,x,18],d<0?p.b:p.md,1,organic);
    s.line(x+3,9,x+1,17,d<0?p.hi:p.lt,1);
    s.line(x,19,x+6,21,trim.b,1,organic,2);
  }
  face(s,[10,6,20,5,23,9,21,17,24,27,17,29,7,27,10,17,8,9],p.md,2,organic);
  face(s,[9,7,16,8,19,14,19,26,9,26,11,18],p.b,2,organic);
  face(s,[10,7,16,11,12,14],p.lt,3);
  for(const x of [11,15,20]) s.line(x,20,x-2,26,p.lt,3);
  face(s,[11,5,15,3,20,5,16,14],ink.md,4);
  stroke(s,[11,6,14,13,18,16],trim.md,4,4);
  stroke(s,[19,5,16,11,11,17],trim.b,4,5);
  stroke(s,[19,4,16,10,10,16],trim.lt,1,5);
  s.line(11,5,14,10,linen.hi,5);
  if(combat) {
    for(const [x,w] of [[9,5],[16,6]]) {
      box(s,x,11,w,7,ink,6,metal,1);
      s.rect(x+1,13,w-2,2,bronze.b,6,metal);
      box(s,x,19,w,5,steel,6,metal,1);
    }
    stroke(s,[6,10,8,7,12,6],steel.lt,3,6,metal);
    stroke(s,[20,6,24,8,26,10],steel.b,3,6,metal);
  }
  box(s,9,16,13,4,combat?timber:indigo,7,metal,1);
  rivet(s,14,17,gold,8);
  if(!combat) {
    stroke(s,[13,18,18,21,16,26],trim.b,2,8);
    s.line(14,19,17,20,trim.lt,8);
  }
}
paint.cloth_robe=s=>robe(s);
paint.tac_robe=s=>robe(s,true);

function armor(s,rig=false) {
  const trim=rig?jade:gold, p=rig?steel:ink;
  face(s,[10,4,14,7,18,7,22,4,24,9,21,20,24,25,16,29,7,25,10,20,7,9],p.dk,2,metal);
  for (const d of [-1,1]) {
    const q=(...a)=>a.map((v,i)=>i%2?v:16+d*v);
    const base=d<0?p.lt:p.b;
    if(rig) {
      face(s,q(4,13,7,4,10,3,11,12,7,18),steel.b,3,metal);
      stroke(s,q(7,10,9,4,10,10),trim.lt,2,4,metal);
    }
    for(let y=23;y>=11;y-=4) {
      face(s,q(0,y,5,y-3,7,y+1,1,y+5,0,y+4),base,4,metal);
      stroke(s,q(0,y+4,6,y+1),p.dk,2,4,metal);
      stroke(s,q(0,y+3,6,y),rig?trim.b:bronze.lt,1,4,metal);
    }
    face(s,q(5,8,9,5,12,8,13,14,8,16,5,12),p.md,5,metal);
    face(s,q(5,8,9,5,12,8,10,12,6,12),base,5,metal);
    stroke(s,q(5,8,9,6,12,8),trim.lt,2,5,metal);
    stroke(s,q(7,14,12,12),trim.b,2,5,metal);
    s.px(16+9*d,8,trim.hi,5,shine);
  }
  stroke(s,[10,5,16,11,21,5],trim.b,3,6,metal);
  stroke(s,[10,4,16,10,21,4],trim.hi,1,6,metal);
  gem(s,16,14,4,rig?ice:vermilion,7,false);
  box(s,10,19,12,3,bronze,8,metal,1);
  rivet(s,16,20,trim,9);
}
paint.xuan_armor=s=>armor(s);
paint.cyber_immortal=s=>armor(s,true);

paint.jade_pendant=s=>{
  stroke(s,[10,8,12,4,17,3,20,5,19,8,16,11],vermilion.b,2,1);
  for(const x of [13,16,19]) s.line(16,21,x,28,vermilion.b,1,organic,2);
  s.line(16,22,15,28,ember.lt,1);
  round(s,15,15,9,jade,2,ink.b);
  s.disc(15,15,6,6,jade.md,3,metal);
  s.disc(14,14,5,5,jade.b,3,metal);
  s.disc(15,15,3,3,jade.dk,4);
  s.disc(15,16,2,2,ice.hi,5,shine);
  stroke(s,[9,14,10,10,14,9],jade.hi,1,6,shine);
  stroke(s,[19,10,21,13,19,18,16,19],jade.lt,2,6,metal);
  rivet(s,15,7,gold,6);
  rivet(s,16,23,gold,6);
  gem(s,16,25,2,bronze,7,false);
};

paint.wind_wheels=s=>{
  for(const [x,y] of [[20,11],[11,20]]) {
    face(s,[x-7,y+1,x-6,y-4,x-9,y-8,x-6,y-7,x,y-4,x+4,y-5,x+8,y],vermilion.b,1);
    stroke(s,[x-7,y-6,x-3,y-3,x+4,y-3],amber.lt,2,1,shine);
    round(s,x,y,8,amber,2,vermilion.md);
    for(const [i,j] of [[5,1],[-5,-1],[1,-5],[-1,5]]) s.line(x,y,x+i,y+j,gold.lt,3,metal,2);
    round(s,x,y,4,bronze,4,ink.md);
    gem(s,x,y,2,ice,5,false);
  }
};

paint.gas_mask=s=>{
  stroke(s,[6,18,5,10,9,5,15,4,22,5,26,10,25,19],timber.md,4,1);
  face(s,[6,10,10,6,20,6,24,10,22,22,15,28,9,22],reed.md,2,organic);
  for(const x of [10,21]) {
    round(s,x,13,6,steel,3,ink.md);
    s.disc(x,13,3,3,water.md,4,metal);
    s.line(x-2,14,x+1,11,ice.lt,4,shine,2);
    s.px(x+1,14,jade.lt,4,shine);
  }
  face(s,[12,17,16,14,20,17,19,24,12,24],ink.b,5,metal);
  for(const x of [8,23]) {
    round(s,x,22,5,reed,6,ink.md);
    for(let y=20;y<=24;y+=2)s.line(x-2,y,x+2,y,reed.lt,7,metal);
  }
  round(s,16,24,4,steel,8,ink.md);
  rivet(s,16,24,bronze,9);
};

paint.drone_shield=s=>{
  for (const [x,y,d] of [[7,8,-1],[24,8,1],[7,23,-1],[24,23,1]]) {
    bar(s,[15,16,x,y],steel,4);
    round(s,x,y,5,ink,2,jade.b);
    s.line(x-3,y+d,x+3,y-d,ice.hi,3,shine,2);
    rivet(s,x,y,bronze,4);
  }
  face(s,[16,4,24,9,23,20,16,27,8,20,7,9],bronze.b,5,metal);
  face(s,[16,6,22,10,21,19,16,24,10,19,9,10],jade.md,6,metal);
  face(s,[16,6,16,23,10,19,9,10],jade.lt,6,metal);
  stroke(s,[10,11,16,8,21,11],ice.hi,1,7,shine);
  gem(s,16,14,4,indigo,8,false);
};

paint.cloud_boots=s=>{
  for(const [x,y,p] of [[11,4,indigo],[3,10,water]]) {
    const q=(...a)=>a.map((v,i)=>v+(i%2?y:x));
    face(s,q(2,1,12,1,11,9,17,12,18,16,13,18,1,17,0,13),ink.md,1,metal);
    face(s,q(2,1,10,1,9,10,16,12,16,14,1,14),p.b,2,metal);
    face(s,q(3,3,7,4,5,12,2,13),p.lt,2,metal);
    stroke(s,q(1,15,14,16,17,14),bronze.b,2,3,metal);
    box(s,x+1,y,11,4,gold,3,metal,1);
    stroke(s,q(6,11,1,7,1,4,8,8,10,6),ice.lt,2,4,metal);
    stroke(s,q(1,4,5,7,6,6),ice.hi,1,4,shine);
    gem(s,x+8,y+10,2,jade,5,false);
  }
};

paint.return_mirror=s=>{
  bar(s,[6,26,15,18],bronze,6,1);
  stroke(s,[4,27,6,28,8,27],gold.b,2,2,metal);
  round(s,18,13,11,gold,3,bronze.md);
  round(s,18,13,8,water,4,indigo.b);
  face(s,[11,13,16,7,22,7,13,17],ice.lt,5,shine);
  stroke(s,[15,18,22,11],ice.b,2,5,shine);
  stroke(s,[13,16,20,8],ice.hi,1,5,shine);
  for (const [x,y] of [[18,4],[27,13],[18,22],[9,13]]) rivet(s,x,y,bronze,6);
  gem(s,11,21,3,jade,7,false);
};

paint.grappling_hook=s=>{
  round(s,11,20,8,timber,1,ink.dk);
  round(s,11,20,6,amber,2,timber.md);
  round(s,11,20,4,timber,3,ink.dk);
  bar(s,[10,26,17,26,20,23,20,17],bronze,3,4);
  stroke(s,[11,9,16,8,24,16,25,21],steel.md,5,5,metal);
  stroke(s,[10,9,16,7,24,15,25,22],steel.lt,2,5,metal);
  stroke(s,[14,19,25,7],steel.b,4,6,metal);
  stroke(s,[13,18,24,6],ice.lt,1,6,shine);
  for (const a of [[6,11,12,5,13,12],[22,21,29,19,24,27],[20,4,28,3,26,11]]) {
    face(s,a,steel.b,7,metal);
    s.line(...a.slice(0,4),ice.hi,7,shine);
  }
  rivet(s,20,12,gold,8);
};

function caps(s, wild) {
  for(const [x,y,r,p] of [[21,17,8,wild?vermilion:bronze],[12,11,10,wild?amber:linen]]) {
    face(s,[x-3,y,x+3,y,x+5,26,x+2,28,x-4,28,x-5,25],linen.md,1,organic);
    s.line(x-2,y+2,x-3,25,linen.b,2,organic,4);
    s.line(x-3,y+5,x-4,24,linen.hi,2,organic);
    s.disc(x,y,r,r-2,p.md,3,organic);
    s.disc(x-1,y-1,r-1,r-3,p.b,3,organic);
    s.disc(x-3,y-3,4,2,p.lt,3,organic);
    s.disc(x,y+3,r,3,bronze.md,4,organic);
    s.disc(x,y+4,r-2,2,linen.b,4,organic);
    for(const dx of [-5,-2,2,5]) s.line(x+dx,y+4,x+dx/2,y+5,linen.lt,4,organic);
    s.line(x-6,y-3,x-3,y-5,p.hi,5,shine,2);
    if(wild) for(const dx of [-4,1,5]) s.rect(x+dx,y-(dx===1?4:1),2,2,linen.hi,5,shine);
  }
  stroke(s,[20,27,23,25,27,24],reed.lt,3,6,organic);
  s.line(19,27,22,22,reed.b,6,organic,2);
}
paint.wild_shroom=s=>caps(s,true);
paint.mushroom=s=>caps(s,false);

// 院墙在热栏上分别保留双横木和交叉梁，食槽用实物区分盛放物。
function fence(s,rail) {
  const trim=rail?steel:bronze;
  if(rail) {
    bar(s,[6,12,24,24],timber,5);
    bar(s,[6,24,24,12],timber,5);
  } else {
    for(const y of [12,21]) box(s,3,y,26,5,timber,2,organic,1);
  }
  for(const x of rail?[4,22]:[5,14,22]) {
    const y=rail?6:x===14?6:9;
    box(s,x,y,6,28-y,timber,3,organic,1);
    face(s,[x-1,y,x+2,y-4,x+6,y,x+6,y+2,x,y+2],trim.b,4,metal);
    stroke(s,[x,y,x+2,y-3,x+4,y-1],trim.lt,1,4,metal);
    s.line(x+2,y+3,x+2,24,timber.md,5,organic);
    for(const h of [13,22]) {
      s.line(x,h,x+5,h,trim.md,5,metal,2);
      rivet(s,x+2,h,trim,6);
    }
  }
}
paint.wood_fence=s=>fence(s,false);
paint.ranch_fence=s=>fence(s,true);

function trough(s,hay) {
  for(const x of [6,21]) box(s,x,19,5,9,timber,1);
  face(s,[3,14,7,9,24,9,28,14,25,24,6,24],timber.md,2,organic);
  stroke(s,[4,14,7,10,24,10,28,14],timber.lt,3,3,organic);
  s.disc(16,13,10,3,ink.dk,4);
  if(hay) {
    for (const [x,y] of [[6,13],[11,9],[17,10],[24,12]]) {
      stroke(s,[x-3,y,x,y-3,x+3,y],amber.b,3,5,organic);
      s.line(x-1,y-3,x+2,14,gold.lt,5,organic,2);
    }
    fins(s,20,14,reed,5);
  } else {
    s.disc(15,13,10,2,water.b,5,organic);
    s.line(8,13,13,13,ice.hi,5,shine);
    gem(s,17,10,5,jade,6,false);
  }
  box(s,3,14,26,4,timber,7,organic,1);
  box(s,6,18,19,4,timber,7,organic,1);
  for(const x of [7,22]) {
    box(s,x,14,3,10,hay?bronze:steel,8,metal,1);
    rivet(s,x+1,16,hay?bronze:steel,9);
  }
  if(!hay) gem(s,16,19,3,jade,9,false);
}
paint.feeding_trough=s=>trough(s,false);
paint.feed_trough=s=>trough(s,true);

paint.pen_marker=s=>{
  box(s,13,3,6,26,timber,1,organic,1);
  bar(s,[6,12,11,18],timber,4,1);
  box(s,4,6,24,16,bronze,2,metal,2);
  box(s,6,8,20,12,timber,3,organic,1);
  s.disc(15,16,4,3,linen.b,4);
  for (const [x,y] of [[9,13],[13,11],[17,11],[21,13]]) s.disc(x,y,1,2,linen.hi,4);
  s.line(14,14,16,14,linen.hi,4);
  for(const x of [6,25]) rivet(s,x,8,steel,5);
  fins(s,23,28,reed,6);
};

paint.shipping_bin=s=>{
  box(s,5,5,22,14,timber,1,organic);
  box(s,7,7,18,9,ink,2,metal);
  s.line(10,8,10,14,timber.md,2);
  box(s,8,9,10,7,linen,3,organic,1);
  s.rect(12,9,2,7,vermilion.b,3);
  s.disc(22,14,4,4,amber.b,3,organic);
  stroke(s,[22,11,22,8,25,8],reed.lt,2,4,organic);
  box(s,3,14,26,14,timber,5,organic);
  for(const y of [18,23]) s.line(5,y,26,y,timber.md,5);
  for(const x of [5,23]) {
    box(s,x,14,3,14,bronze,6,metal,1);
    rivet(s,x+1,17,gold,7);
  }
  stroke(s,[11,20,16,16,21,20],jade.lt,2,7,metal);
  s.line(16,17,16,24,jade.hi,7,metal,3);
};

paint.spirit_sluice=s=>{
  const sea=[3,24,8,19,12,18,22,18,28,25,22,28,10,28];
  face(s,sea,water.md,1);
  for(const x of [5,22]) box(s,x,6,5,19,stone,2,metal);
  for(let y=8;y<=17;y+=4)box(s,9,y,14,5,timber,3,organic,1);
  box(s,4,5,24,5,bronze,4,metal,1);
  box(s,14,4,4,13,steel,5,metal,1);
  round(s,16,9,6,bronze,6,jade.md);
  gem(s,16,9,3,jade,7,false);
  face(s,[10,19,21,19,22,23,27,26,18,28,7,26],water.b,8);
  for(const x of [11,16,19])stroke(s,[x,19,x-1,23,x+1,25],ice.lt,2,8,shine);
  s.line(8,25,12,25,ice.hi,8,shine);
  s.line(19,27,22,26,jade.hi,8,shine);
};

function keg(s,old) {
  const p=old?timber:bronze, strap=old?steel:gold;
  s.disc(16,24,10,4,p.dk,1,organic);
  for(let y=7;y<=24;y++) {
    const r=11-Math.floor(Math.abs(y-15)/4);
    s.line(16-r,y,16+r,y,p.md,2,organic);
    s.line(17-r,y,17,y,p.b,2,organic);
    s.line(19-r,y,21-r,y,p.lt,2,organic);
  }
  for(const x of [8,13,18,22])s.line(x,10,x,25,p.md,2);
  for(const y of [12,22]) {
    s.disc(16,y,11,3,strap.md,3,metal);
    s.disc(16,y-1,11,3,p.b,3);
    s.line(7,y,12,y+2,strap.lt,3,metal,2);
    rivet(s,16,y+2,strap,4);
  }
  s.disc(16,8,10,5,strap.b,5,metal);
  s.disc(16,7,8,3,old?timber.dk:vermilion.b,6);
  s.line(10,6,15,5,strap.hi,6,shine);
  if(old) {
    s.line(11,8,19,6,timber.b,7,organic,2);
    s.line(14,9,21,7,timber.lt,7);
    gem(s,16,18,3,linen,8,false);
  } else {
    round(s,16,18,5,bronze,7,ink.md);
    bar(s,[15,19,12,21,12,24],gold,3,8);
    s.disc(12,27,1,2,amber.lt,9,shine);
    stroke(s,[18,6,21,4,25,4],reed.lt,2,7,organic);
  }
}
paint.ferment_barrel=s=>keg(s,true);
paint.artisan_keg=s=>keg(s,false);

paint.artisan_jar=s=>{
  s.disc(16,18,11,11,indigo.dk,1,organic);
  s.disc(15,17,10,10,water.md,2,organic);
  s.disc(13,17,8,9,jade.md,3,organic);
  stroke(s,[8,18,9,15,11,14],jade.lt,2,3,shine);
  box(s,10,25,12,4,bronze,4,metal,1);
  face(s,[13,16,19,16,21,21,16,24,11,21],linen.b,5);
  stroke(s,[15,18,17,19,15,21],vermilion.b,2,5);
  face(s,[7,8,10,4,21,4,26,12,21,11,20,15,11,12,6,14],lacquer.b,6,organic);
  s.disc(16,6,8,3,vermilion.b,7,organic);
  s.line(10,5,15,4,ember.lt,7,shine);
  stroke(s,[8,9,13,10,23,9],gold.b,2,8);
  s.line(12,10,10,13,linen.hi,8);
};

paint.drying_rack=s=>{
  for(const x of [8,23]) {
    bar(s,[x,8,x+4,25],timber,3,1);
    bar(s,[x-3,27,x+1,6],timber,4,2);
  }
  bar(s,[5,10,26,10],timber,4,3);
  s.line(5,21,24,21,bronze.b,4,organic,2);
  for(const [x,p,n] of [[10,vermilion,10],[15,amber,13],[20,reed,9]]) {
    stroke(s,[x,7,x+1,9,x,13],linen.lt,1,5);
    face(s,[x-2,12,x+1,12,x+2,10+n,x,11+n,x-2,9+n],p.b,6,organic);
    s.line(x-1,13,x,8+n,p.lt,6,organic);
    s.px(x,13,p.hi,6,shine);
  }
  for(const x of [8,23]) rivet(s,x,9,bronze,7);
};

paint.scarecrow_ward=s=>{
  bar(s,[16,14,16,28],timber,3,1);
  bar(s,[4,15,28,16],timber,3,1);
  for(const x of [7,23]) {
    s.line(x,14,x+1,19,amber.b,2,organic,3);
    s.line(x-1,18,x,20,linen.lt,2,organic);
  }
  face(s,[10,13,19,12,23,15,21,24,17,22,13,25,8,22],indigo.b,3,organic);
  stroke(s,[10,14,15,18,21,13],linen.b,2,3);
  s.line(11,20,20,19,bronze.lt,3,metal,2);
  s.disc(16,10,6,6,amber.b,4,organic);
  s.disc(15,10,5,5,linen.b,4,organic);
  for(const x of [13,18]) s.rect(x,10,2,2,ink.dk,5);
  face(s,[5,8,11,5,13,3,18,3,23,6,27,9,17,10,6,9],timber.b,6,organic);
  stroke(s,[6,8,14,4,19,4],amber.lt,2,6,organic);
  s.line(11,6,21,6,vermilion.b,6);
  stroke(s,[16,15,22,17,26,14],vermilion.b,3,7,organic);
  s.line(19,16,23,16,ember.lt,7,shine);
};

// 三种灌溉器分别用一字铜管、分叉喷淋头、玉晶分水冠。
function sprinkler(s,level) {
  const p=[bronze,steel,jade][level];
  s.disc(16,25,9,4,ink.md,1,metal);
  s.disc(16,24,8,3,p.b,1,metal);
  s.line(9,24,13,26,p.lt,1,metal);
  box(s,12,10,8,15,p,2,metal);
  box(s,11,20,10,4,bronze,3,metal,1);
  for (const d of [-1,1]) {
    if(level) {
      bar(s,[16,19,16+d*7,18,16+d*8,14],p,4,3);
      s.line(16+d*8,13,16+d*10,13,water.lt,4,shine);
      s.line(16+d*10,13,16+d*12,16,ice.b,4,shine,1,{pp:true});
    }
    const q=level===2?6:10;
    bar(s,[16,13,16+d*6,q+1],p,4,5);
    s.line(16+d*6,q,16+d*9,q-2,ice.b,6,shine,1,{pp:true});
    s.px(16+d*9,q-1,ice.b,6,shine);
    s.line(16+d*9,q-2,16+d*12,q+1,ice.lt,6,shine,1,{pp:true});
    s.px(16+d*11,q,ice.hi,6,shine);
    s.line(16+d*12,q+3,16+d*12,q+5,water.lt,6,metal);
    s.line(16+d*10,level?19:16,16+d*10,level?20:18,ice.lt,6,shine);
  }
  round(s,16,12,5,p,7,ink.md);
  if(level===2) gem(s,16,9,6,jade,8,false);
  else rivet(s,16,12,level?gold:steel,8);
}
paint.sprinkler_basic=s=>sprinkler(s,0);
paint.sprinkler_quality=s=>sprinkler(s,1);
paint.sprinkler_jade=s=>sprinkler(s,2);

paint.artisan_press=s=>{
  box(s,4,23,24,5,timber,1,organic);
  for (const x of [5,23])box(s,x,8,4,18,timber,2,organic,1);
  box(s,13,3,6,13,steel,3,metal);
  for(let y=5;y<16;y+=3)s.line(13,y,18,y-1,steel.md,3,metal);
  box(s,4,7,24,5,bronze,4,metal,1);
  bar(s,[10,5,23,5],steel,3,5);
  for(const x of [9,23])rivet(s,x,5,bronze,6);
  box(s,10,17,12,7,amber,6,organic,1);
  s.line(11,18,19,18,gold.lt,6,shine);
  box(s,9,14,14,4,timber,7,organic,1);
  s.line(16,21,24,21,bronze.lt,8,metal,2);
  s.disc(25,25,2,3,gold.lt,9,metal);
  s.px(24,24,linen.hi,9,shine);
};

paint.bee_house=s=>{
  for(const x of [6,21])box(s,x,21,5,7,timber,1);
  for(let y=10;y<24;y+=5)box(s,5,y,21,5,amber,2,organic,1);
  s.rect(18,11,7,12,bronze.md,3);
  for(const y of [14,19])s.line(17,y,24,y,timber.md,3);
  face(s,[3,10,9,5,19,5,28,10,28,12,3,12],timber.b,4);
  face(s,[3,10,10,4,16,4,22,10],lacquer.b,5);
  s.line(4,9,11,4,ember.lt,5,shine);
  s.line(6,11,25,11,gold.lt,5,metal);
  box(s,10,19,8,5,ink,6,metal,1);
  box(s,7,23,14,3,timber,7,organic,1);
  for(const [x,y] of [[20,15],[24,13]])s.disc(x,y,3,3,ice.lt,8,organic);
  s.disc(22,18,5,3,amber.lt,9,organic);
  for(const x of [19,22,25])s.line(x,16,x,20,ink.dk,10,organic,2);
};

paint.seed_extractor=s=>{
  box(s,4,18,24,9,timber,1);
  box(s,7,12,18,10,bronze,2,metal);
  face(s,[4,6,25,6,21,15,10,15],steel.md,3,metal);
  face(s,[6,6,17,6,16,14,10,14],steel.lt,4,metal);
  box(s,4,6,22,4,bronze,5,metal,1);
  for(const x of [10,14,18]) s.disc(x,6,2,2,amber.lt,5,organic);
  round(s,21,18,7,steel,6,ink.md);
  for(const [x,y] of [[21,13],[26,18],[21,23],[16,18]])s.line(x,y,21,18,steel.lt,7,metal,2);
  rivet(s,21,18,gold,8);
  s.rect(6,19,8,5,ink.dk,9);
  for(const [x,y] of [[9,22],[12,25],[6,27]]) {
    s.disc(x,y,2,2,amber.b,10,organic);
    s.line(x-1,y,x,y-1,linen.hi,10,shine);
  }
};

paint.array_pillar=s=>{
  for(const [x,y,w]of [[6,24,20],[8,21,16]])box(s,x,y,w,5,stone,1,metal);
  box(s,11,10,10,13,bronze,2,metal);
  s.rect(13,10,6,12,jade.md,3,metal);
  s.line(14,12,14,20,jade.hi,3,shine);
  box(s,8,10,16,4,gold,4,metal);
  for(const d of [-1,1])bar(s,[16+5*d,12,16+9*d,10,16+9*d,7],bronze,4,5);
  gem(s,16,8,5,jade,6,false);
  gem(s,16,18,3,ice,7,false);
  box(s,10,23,12,3,bronze,8,metal,1);
};

paint.lightning_collector=s=>{
  box(s,7,23,18,5,ink,1,metal);
  bar(s,[16,26,16,7],steel,6,2);
  for(let y=12;y<=22;y+=4)box(s,9,y,14,4,bronze,3,metal,1);
  for(const d of [-1,1]) {
    stroke(s,[16+d*3,11,16+d*6,8,16+d*6,5],steel.lt,3,4,metal);
    stroke(s,[16+d*9,7,16+d*8,12,16+d*12,11,16+d*10,19],gold.lt,2,4,shine);
  }
  box(s,14,3,4,10,steel,5,metal,1);
  gem(s,16,8,3,ice,6,false);
  gem(s,16,21,3,amber,7,false);
};

paint.armory=s=>{
  for(const [x,y] of [[8,7],[16,4],[24,6]]) {
    bar(s,[x,26,x,y+4],timber,3,1);
    face(s,[x-4,y+6,x,y-1,x+4,y+6,x,y+9],steel.md,2,metal);
    face(s,[x-4,y+6,x,y-1,x,y+9],ice.lt,3,metal);
    box(s,x-3,y+7,7,3,bronze,4,metal,1);
  }
  box(s,3,22,26,6,timber,5,organic);
  box(s,3,15,26,5,timber,5,organic);
  for(const x of [6,23])box(s,x,14,4,14,bronze,6,metal,1);
  face(s,[10,16,16,13,22,16,21,24,16,29,11,25],gold.b,7,metal);
  face(s,[11,17,16,15,20,17,19,24,16,27,12,23],lacquer.b,8,metal);
  gem(s,16,20,3,gold,9,false);
};

function bench(s) {
  for(const x of [5,22])box(s,x,17,5,11,timber,1,organic,1);
  box(s,3,14,26,7,timber,2,organic,1);
  box(s,4,11,24,6,bronze,3,organic,1);
  s.line(5,16,26,16,linen.lt,3,organic);
  for(const x of [7,24])rivet(s,x,19,bronze,4);
}

paint.butcher_table=s=>{
  bench(s);
  s.disc(12,13,7,4,vermilion.md,5,organic);
  s.disc(12,12,6,3,vermilion.b,6,organic);
  s.disc(11,11,3,2,linen.lt,7,organic);
  bar(s,[21,10,27,5],timber,4,8);
  face(s,[13,9,21,6,24,10,18,17],steel.b,9,metal);
  stroke(s,[14,9,21,6],ice.hi,1,10,shine);
  stroke(s,[18,16,23,11],ice.lt,2,10,metal);
  rivet(s,17,10,ink,11);
};

paint.dining_table=s=>{
  bench(s);
  for(const x of [8,23]) {
    s.disc(x,12,4,3,water.md,5);
    s.disc(x,11,4,2,ice.hi,6);
    s.disc(x,10,3,2,linen.lt,7);
  }
  s.disc(16,14,7,4,ink.b,8);
  s.disc(15,13,6,3,ice.lt,9);
  for(const [x,p] of [[12,reed],[15,vermilion],[18,amber]])s.disc(x,x===15?11:12,2,2,p.b,10,organic);
  for(const x of [13,17])stroke(s,[x,8,x-1,6,x+1,4],linen.lt,1,11,shine);
};

paint.spiral_stair=s=>{
  box(s,13,4,6,23,bronze,1,metal);
  const stairs=[[3,25,15],[6,22,14],[11,19,15],[16,16,13],[14,13,12],[9,10,12],[4,7,12]];
  for (const [x,y,w] of stairs) {
    box(s,x,y,w,5,stone,2,metal,1);
    s.line(x+1,y,x+4,y,ice.lt,2,shine);
  }
  stroke(s,[4,23,8,20,22,17,27,13,24,10],bronze.lt,2,3,metal);
  for(const x of [6,13])box(s,x,3,3,5,bronze,4,metal,1);
  s.line(6,3,15,3,gold.lt,5,metal);
};

function fire(s,x,y) {
  face(s,[x-5,y,x-5,y-7,x-2,y-5,x,y-11,x+2,y-5,x+5,y-7,x+5,y,x,y+1],vermilion.b,6);
  face(s,[x-4,y,x-3,y-5,x-1,y-3,x+1,y-7,x+4,y],ember.lt,7);
  face(s,[x-2,y,x,y-4,x+2,y],gold.hi,8,shine);
}

function stoneFoot(s) {
  box(s,5,13,22,12,ink,1,metal);
  for(const [x,y,w] of [[4,20,9],[19,20,9],[6,16,11],[17,16,9],[3,24,13],[16,24,13]])box(s,x,y,w,5,stone,2,metal,1);
}

paint.magma_smelter=s=>{
  stoneFoot(s);
  box(s,10,4,12,14,ink,3,metal);
  box(s,8,3,16,5,bronze,4,metal);
  for(const x of [11,15,19])s.line(x,9,x,12,ember.lt,4,shine);
  box(s,5,13,22,5,bronze,4,metal,1);
  s.disc(16,21,8,6,ink.dk,5);
  fire(s,16,26);
  s.line(11,27,21,27,amber.lt,9,metal);
};

paint.magma_forge=s=>{
  stoneFoot(s);
  face(s,[3,10,12,12,13,8,28,8,26,14,21,16,23,19,12,19,14,16,7,15],steel.md,3,metal);
  stroke(s,[3,10,13,12,14,9,28,9],steel.lt,2,4,metal);
  s.line(17,10,22,10,ice.hi,4,shine);
  fire(s,12,26);
  bar(s,[19,17,13,6],timber,4,9);
  stroke(s,[9,9,17,6],ink.b,7,10,metal);
  stroke(s,[7,7,17,4],steel.lt,2,11,metal);
  rivet(s,12,7,gold,12);
};

paint.mech_lever=s=>{
  box(s,4,19,24,9,bronze,1,metal);
  box(s,6,18,20,7,steel,2,metal);
  s.rect(8,20,15,3,ink.dk,3,metal);
  bar(s,[12,21,21,8],steel,5,4);
  round(s,12,21,4,bronze,5,ink.b);
  rivet(s,12,21,gold,6);
  round(s,22,8,6,vermilion,7);
  s.line(18,7,21,4,linen.hi,7,shine);
  for(const x of [6,25])rivet(s,x,25,steel,8);
};

paint.drawbridge=s=>{
  for(const x of [4,21]) {
    box(s,x,6,7,17,stone,1,metal);
    box(s,x-1,4,9,6,steel,2,metal);
    s.rect(x+2,7,2,4,ink.dk,3);
  }
  face(s,[8,15,23,15,28,28,3,28],timber.md,4,organic);
  for(let i=0;i<4;i++)box(s,8-i,15+i*3,16+i*2,4,timber,4,organic,1);
  for(const d of [-1,1]) {
    const x=16+9*d;
    s.line(x,9,16+d*12,26,ink.md,5,metal,2);
    for(let y=9;y<=26;y+=4)rivet(s,x+Math.round((y-9)/6)*d,y,bronze,6);
  }
  stroke(s,[13,20,16,17,19,20],jade.lt,2,7,metal);
};

paint.cage_trap=s=>{
  box(s,5,9,21,16,ink,1,metal);
  for(const x of [5,11,16,22])s.line(x,11,x,23,steel.md,1,metal,2);
  s.disc(15,19,6,5,vermilion.b,2,organic);
  s.disc(12,18,3,2,linen.lt,3,organic);
  for(const x of [4,9,15,21,26])box(s,x,9,3,17,steel,4,metal,1);
  box(s,3,23,26,5,bronze,5,metal,1);
  box(s,3,7,26,4,steel,5,metal,1);
  stroke(s,[10,8,13,4,18,4,21,8],bronze.b,3,6,metal);
  s.line(13,3,18,3,gold.lt,6,metal);
  box(s,13,19,7,7,bronze,7,metal,1);
  s.rect(15,21,2,3,ink.md,8,metal);
};

paint.weapon_trap=s=>{
  box(s,4,17,24,11,timber,1,organic);
  for(const x of [7,16,25]) {
    bar(s,[x,21,x,9],timber,3,2);
    face(s,[x-4,13,x,4,x+4,13,x,11],steel.b,3,metal);
    s.line(x-3,12,x,4,ice.hi,3,shine);
  }
  for(let i=0;i<8;i++) {
    const a=i*Math.PI/4, x=Math.round(16+9*Math.cos(a)), y=Math.round(19+9*Math.sin(a));
    s.line(x,y,16,19,steel.lt,4,metal,3);
  }
  round(s,16,19,8,steel,5,ink.md);
  round(s,16,19,5,bronze,6,vermilion.md);
  rivet(s,16,19,gold,7);
};

paint.tavern_counter=s=>{
  bench(s);
  box(s,4,19,24,8,timber,5,organic,1);
  for(const x of [6,12,18,24])s.line(x,19,x,26,bronze.lt,5,metal);
  for (const [x,y,p] of [[9,9,jade],[15,11,vermilion],[22,8,water]]) {
    s.rect(x-1,y-5,3,8,p.md,6,metal);
    s.line(x-1,y-5,x+1,y-5,gold.lt,6,metal,2);
    s.disc(x,y+2,3,4,p.b,6,metal);
    s.line(x-1,y,x-2,y+3,p.hi,6,shine);
  }
  s.disc(16,21,5,5,linen.b,7);
  stroke(s,[13,19,18,19,17,23,14,23,15,18],vermilion.b,1,8);
};

function climate(s,hot) {
  const p=hot?bronze:steel;
  for(const x of [7,20])box(s,x,22,5,6,ink,1,metal,1);
  box(s,5,7,22,18,p,2,metal);
  box(s,7,9,18,13,ink,3,metal,1);
  if(hot) {
    box(s,17,3,8,5,steel,4,metal,1);
    fire(s,16,21);
    for(const x of [10,15,20])s.line(x,15,x,22,bronze.md,9,metal);
  } else {
    round(s,16,15,8,water,4,ink.b);
    for (const [x,y] of [[16,10],[21,15],[16,20],[11,15]]) {
      s.line(x,y,16,15,ice.b,5,metal,3);
      s.px(x,y,ice.hi,5,shine);
    }
    gem(s,16,15,3,jade,6,false);
    for(const x of [8,14,20])s.line(x,4,x+3,4,ice.lt,7,shine);
  }
  for(const x of [7,24])rivet(s,x,22,p,10);
}
paint.heater=s=>climate(s,true);
paint.cooler=s=>climate(s,false);

paint.prison_bed=s=>{
  for(const x of [4,22])box(s,x,16,5,11,timber,1,organic);
  box(s,4,9,9,13,ink,2,metal);
  box(s,4,15,24,8,timber,3,organic);
  box(s,6,12,20,7,steel,4,organic);
  s.line(12,13,24,13,steel.lt,4);
  box(s,5,11,8,6,linen,5,organic);
  for(const x of [6,12,18,24])box(s,x,6,3,17,steel,6,metal,1);
  box(s,4,5,24,4,ink,7,metal,1);
  box(s,3,21,26,4,ink,7,metal,1);
  for (const x of [6,25])rivet(s,x,7,bronze,8);
  box(s,15,17,7,7,bronze,8,metal,1);
  s.rect(18,19,2,3,ink.dk,9);
};
