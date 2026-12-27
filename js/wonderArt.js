// 古迹操作台与修缮构件均使用半格精度的表面材质。亮面留给高光，不占夜间发光缓存。
import { COURTS, buildSanctuary, registerCourtEffects } from './sanctuaryArt.js';
import { MAT, ramp } from './pixelKernel.js';
import { art, box, face, stroke, gem, rivet, bronze, jade, gold, stone, timber, ink, ice, ember, crystal,
  water, lacquer, organic, metal, noiseSource } from './pixelCraft.js';

const moss = ramp('#658855');
const rose = ramp('#ed8caa');

// 三层叠石托住镶铜基座，切角前沿露出齿口，向右下投下遮蔽。
function shoe(s,p=bronze,cracked=false) {
  face(s,[4,47,12,39,49,39,60,45,60,54,52,59,12,59,4,55],ink.dk,1);
  face(s,[7,47,55,47,55,55,48,58,13,58,7,54],stone.md,1);
  face(s,[5,46,11,40,51,40,57,46,52,52,10,52],stone.b,1);
  stroke(s,[6,46,11,41,47,41],stone.hi,1,1);
  stroke(s,[7,48,12,52,48,52],stone.lt,1,1);
  for (const x of [13,41]) {
    box(s,x,48,9,7,p,2,metal);
    rivet(s,x+4,51,gold,2);
  }
  s.box25D(11,41,40,7,4,p,2,metal,{rivets:true});
  gem(s,31,50,4,cracked?stone:jade,3,false);
  if (cracked) {
    stroke(s,[16,42,19,44,16,48,21,50],ink.md,2,5);
    for (let i=0;i<5;i++) s.disc(9+i*3,54-i%3,2,2,moss.md,5,organic);
  }
}

function apron(s,rebuilt) {
  for (let row=0;row<3;row++) {
    const start=row%2 ? -4 : 4;
    for (let i=0;i<8;i++) {
      const x=Math.max(6,start+i*24), y=11+row*13;
      const width=Math.min(184-x,22);
      if (width<5) continue;
      s.box25D(x,y,width,12,5,stone,1);
      if ((row+i)%3===1) {
        s.rect(x+3,y+4,Math.min(width-4,9),1,stone.lt,1);
        if (!rebuilt) stroke(s,[x+4,y,x+2,y+5,x+5,y+7,x+2,y+11],ink.md,1,2);
      }
    }
  }
  for (let y=0;y<2;y++) {
    s.box25D(62-y*7,43+y*9,68+y*14,8,4,stone,3);
    for (const x of [66-y*7,118+y*7]) box(s,x,42+y*9,8,9,bronze,4,metal);
  }
  for (const x of [21,87,153]) {
    const p=rebuilt ? gold : bronze;
    box(s,x,35,18,10,p,4,metal);
    stroke(s,[x-13,40,x+29,40],p.lt,2,4,metal);
    gem(s,x+9,40,4,rebuilt ? jade : stone,5,false);
  }
}

const monuments=new Map();

export function wonderMonument(id,restored=false) {
  const key=id+(restored?'_restored':'_ruin');
  if (!monuments.has(key)) {
    const canvas= id==='rail_overpass' ? art(320,224,s=>viaduct(s,restored))
      : id==='peach_tree' ? art(256,256,s=>ancientTree(s,restored)) : buildSanctuary(id,restored);
    if (!canvas) return null;
    monuments.set(key,{canvas,w:canvas.drawW/2,h:canvas.drawH/2});
  }
  return monuments.get(key);
}

export function registerWonderArt(bank) {
  const props=bank.props ??= {};
  props.wonder_ledger=art(424,264,ledger);
  registerCourtEffects(props);
  for(const id of COURTS)for(const restored of [false,true])
    props['court_'+id+(restored?'_restored':'_ruin')]=wonderMonument(id,restored).canvas;
  for (let n=0;n<5;n++) {
    const key=['ore','grain','herb','riders','head'][n];
    props['wonder_car_'+key]=art(n===4?72:46,62,s=>carriage(s,n));
  }
  for (const restored of [false,true]) {
    props['wonder_peach_'+(restored?'restored':'ruin')]=wonderMonument('peach_tree',restored).canvas;
    props['wonder_rail_'+(restored?'restored':'ruin')]=wonderMonument('rail_overpass',restored).canvas;
    props['wonder_rail_'+(restored?'pier':'buffer')]=art(72,144,s=>railExtension(s,restored));
  }
  for (const [name,p] of [['ready',jade],['idle',stone],['focus',gold]]) {
    props['wonder_dial_'+name]=art(72,40,s=>dial(s,p));
    props['wonder_pip_'+name]=art(16,16,s=>gem(s,8,8,4,p,1,false));
  }
  const mechanisms={peach_tree:graft,sword_tomb:chime,jade_pavilion:sluice,rail_overpass:switchyard,
    frost_monolith:mirror,volcano_forge:foundry,abyss_stele:rubbing};
  props.wonder_pointer=art(24,24,s=>{
    face(s,[3,5,12,9,20,5,20,11,12,19,3,11],gold.md,1,metal);
    face(s,[3,4,12,8,20,4,20,8,12,15,3,8],gold.lt,1,metal);
    stroke(s,[4,4,12,8,19,4],gold.hi,2,1,metal);
  });
  for (const [name,draw] of Object.entries(mechanisms)) {
    for (let i=0;i<3;i++) for (let frame=0;frame<=3;frame++) {
      props['wonder_'+name+'_'+i+'_'+frame]=art(64,64,s=>draw(s,i,frame));
    }
  }
  for (const restored of [0,1]) {
    props['wonder_apron_'+restored]=art(192,68,s=>apron(s,restored));
  }
}

function wheel(s,x,y,r,angle,p,part) {
  s.disc(x+1,y+2,r,r,p.dk,part,metal);
  s.disc(x,y,r,r,p.lt,part,metal);
  s.disc(x,y,r-2,r-2,p.md,part,metal);
  s.disc(x,y,r-4,r-4,ink.md,part,metal);
  for (let i=0;i<6;i++) {
    const a=angle+i*Math.PI/3;
    const dx=Math.round(Math.cos(a)*(r-1)),dy=Math.round(Math.sin(a)*(r-1));
    stroke(s,[x,y,x+dx,y+dy],p.b,2,part,metal);
    stroke(s,[x,y-1,x+dx,y+dy-1],p.lt,1,part,metal);
  }
  s.disc(x,y,4,4,bronze.md,part,metal);
  rivet(s,x,y,gold,part);
}

// 桃圃的活枝缠在木架上。随接穗生长逐节伸高，冬枝只剩断头的绑绳。
function graft(s,i,f) {
  shoe(s,timber,false);
  const x=31+(i-1)*3, top=18-f*2;
  for (const px of [10,45]) box(s,px,12,6,32,timber,5,organic);
  s.box25D(8,9,46,4,2,timber,5);
  for (const px of [10,45]) box(s,px,4,6,11,bronze,5,metal);
  const post=i===2 ? 43 : 18;
  box(s,post,12,5,32,timber,6,organic);
  box(s,post-1,10,7,5,bronze,6,metal);
  stroke(s,[post+2,18,x,23,x+4,30],bronze.lt,2,6,organic);
  s.disc(31,40,17,5,ink.md,7);
  stroke(s,[30,40,x+2,34,x-1,26,x+2,top],timber.dk,6,7,organic);
  stroke(s,[29,39,x,34,x-3,26,x,top],timber.lt,2,7,organic);
  for (const sign of [-1,1]) {
    const tx=x+sign*(9+i),ty=top+4+(sign>0 ? 1:5);
    stroke(s,[x,31,tx,ty+3,tx+3*sign,ty],timber.b,3,7,organic);
    if (!f) { s.disc(tx,ty,5,3,timber.b,8,organic); continue; }
    s.disc(tx,ty,7,4,moss.md,8,organic);
    s.disc(tx-2,ty-2,5,3,moss.lt,8,organic);
    if (f>1 || sign===-1) {
      const py=ty-3;
      for (const [dx,dy] of [[-4,0],[3,0],[0,3],[1,-3]]) {
        s.disc(tx+dx+1,py+dy+1,4,3,rose.md,9,organic);
        s.disc(tx+dx,py+dy,4,3,rose.lt,9,organic);
      }
      s.disc(tx,py,2,2,gold.lt,9,organic);
      s.px(tx-1,py-1,gold.hi,9,MAT.SPARKLE);
    }
  }
  if (f===3) {
    s.disc(x,top,7,6,rose.md,10,organic);
    s.disc(x-1,top-2,6,4,rose.lt,10,organic);
    s.disc(x-4,top-3,3,2,rose.hi,10,organic);
    s.disc(x+4,top-5,4,2,moss.lt,10,organic);
  }
  for (let k=0;k<3;k++) stroke(s,[x-4,30+k*2,x+4,28+k*2],k===1 ? gold.hi:lacquer.lt,1,11,organic);
  s.box25D(16,38,31,6,2,timber,12);
  for (const px of [18,39]) box(s,px,38,5,8,bronze,12,metal);
  for (let k=0;k<4;k++) s.disc(12+k*3,53-k%3,2,2,moss.md,13,organic);
}

function chime(s,i,f) {
  shoe(s,ink,!f);
  for (const x of [10,46]) {
    box(s,x,11,7,35,lacquer,6);
    for (const y of [14,37]) box(s,x-1,y,9,4,bronze,7,metal);
  }
  s.box25D(6,7,51,5,3,bronze,8,metal,{rivets:true});
  const x=31+(f ? 2-f : -2), y=14+i*2, p=f?gold:stone;
  box(s,28,11,7,11,p,9,metal);
  face(s,[x-12,38,x-9,y+4,x-5,y,x+6,y,x+10,y+5,x+12,38],p.md,10,metal);
  face(s,[x-11,37,x-8,y+4,x-5,y+1,x+2,y+1,x+6,37],p.b,10,metal);
  stroke(s,[x-9,34,x-6,y+5,x-2,y+2],p.lt,3,10,metal);
  s.disc(x,38,14,4,p.lt,10,metal);
  s.disc(x+1,40,13,3,ink.dk,10);
  s.disc(x,41,3,4,p.b,11,metal);
  stroke(s,[x-8,y+6,x+9,y+6],p.dk,1,10,metal);
  gem(s,x,29,4,f?[ember,jade,crystal][f-1]:stone,12,false);
  if (f) {
    const dx=f===1?7:f===3?-5:1;
    stroke(s,[45+dx,27,53,40],timber.dk,3,13,organic);
    stroke(s,[45+dx,26,53,39],timber.lt,1,13,organic);
    s.disc(45+dx,26,4,4,lacquer.b,13);
    s.disc(43+dx,24,2,2,lacquer.hi,13);
  } else stroke(s,[27,21,30,25,28,29,32,37],ink.md,2,13);
}

function sluice(s,i,f) {
  shoe(s,stone,!f);
  if (i===1) {
    box(s,28,7,7,40,timber,6);
    wheel(s,31,26,18,f*0.28,f?bronze:stone,7);
    s.box25D(10,41,43,4,2,stone,8);
    if (f>1) {
      for (let j=0;j<3;j++) {
        stroke(s,[42+j*2,32,44+j*2,38,41+j,43],j===1 ? crystal.hi:water.b,2,9);
      }
    }
    return;
  }
  const r=i===0?20:16;
  const top=i===0?21:26;
  box(s,12,10,7,33,bronze,6,metal);
  s.box25D(12,8,19,6,3,bronze,6,metal);
  box(s,26,12,7,8,bronze,6,metal);
  s.disc(31,40,r,7,stone.md,7);
  s.rect(31-r,top,2*r+1,40-top,stone.md,7);
  s.rect(31-r,top,Math.round(r*1.45),40-top,stone.b,7);
  box(s,30-r,top+5,2*r+3,4,bronze,8,metal);
  s.disc(31,top,r+1,7,stone.lt,9);
  s.disc(31,top,r-3,5,ink.md,9);
  if (f) {
    s.disc(31,top+4-f,r-5,Math.max(1,f+1),water.b,9);
    s.rect(22,top+4-f,14,1,water.hi,9,MAT.SPARKLE);
    if (f===2) stroke(s,[30,19,30,top+1],water.lt,3,10);
  }
  box(s,25,top+6,12,37-top,ink,11);
  for (let k=0;k<3;k++) s.rect(28,39-k*3,6,2,k<f?crystal.lt:ink.lt,12);
}

function switchyard(s,i,f) {
  shoe(s,ink,!f);
  const p=i===0 ? lacquer:i===1 ? jade:bronze;
  for (let k=0;k<4;k++) {
    const x=12+k*10;
    s.box25D(x,27,7,15,3,timber,6);
  }
  for (const y of [30,40]) box(s,6,y,51,4,stone,7,metal);
  box(s,44,6,5,32,ink,8,metal);
  s.box25D(39,5,15,15,3,ink,8,metal);
  s.disc(46,12,4,4,f ? jade.lt:ember.b,8,MAT.SPARKLE);
  s.disc(45,11,2,2,f ? jade.hi:ember.lt,8,MAT.SPARKLE);
  const x=7+f*4;
  for (const dx of [7,23]) {
    s.disc(x+dx,38,5,5,ink.dk,10,metal);
    s.disc(x+dx,37,3,3,stone.lt,10,metal);
  }
  s.box25D(x,23,30,11,4,f?p:stone,11,metal,{rivets:true});
  if (i===1) {
    s.box25D(x+2,16,22,9,4,jade,12,metal);
    s.rect(x+4,22,16,4,ink.md,12);
    for (let n=0;n<3;n++) s.rect(x+5+n*5,22,3,3,water.lt,12);
  } else if (!i) {
    for (let k=0;k<4;k++) s.disc(x+6+k*5,24-(k%2)*2,5,4,ink.lt,12);
  } else {
    for (let k=0;k<2;k++) s.box25D(x+4+k*11,17,10,7,3,timber,12);
  }
  stroke(s,[9,43,7+f*5,33],gold.lt,3,13,metal);
}

function mirror(s,i,f) {
  shoe(s,ice,!f);
  box(s,27,29,9,15,bronze,6,metal);
  s.box25D(18,39,27,5,2,stone,6);
  const y=23+(i%2)*2, x=31+(i-1)*2;
  s.disc(x+1,y+1,18,18,bronze.md,7,metal);
  s.disc(x,y,18,18,bronze.lt,7,metal);
  s.disc(x,y,15,15,ice.md,7,MAT.CRYSTAL);
  s.disc(x-1,y-1,13,13,f?water.b:stone.md,7,MAT.CRYSTAL);
  face(s,[x-12,y-3,x-4,y-12,x+5,y-10,x-10,y+6],f?ice.lt:stone.b,7,MAT.CRYSTAL);
  for (let j=0;j<4;j++) {
    const dx=[0,17,0,-17][j],dy=[-17,0,17,0][j];
    gem(s,x+dx,y+dy,3,f?ice:stone,8,false);
  }
  for (let j=0;j<3;j++) {
    const left=x-10+j*8,len=f ? f*3+2+j%2 : 3;
    face(s,[left,y+9,left+3,y+9-len,left+7,y+9,left+3,y+13],ice.b,9,MAT.CRYSTAL);
    stroke(s,[left+1,y+8,left+3,y+10-len],ice.hi,2,9,MAT.CRYSTAL);
  }
  if (!f) stroke(s,[x+9,11,x,21,x+5,23,x-7,33],ink.md,2,10);
}

function foundry(s,i,f) {
  shoe(s,bronze,!f);
  if (i===0) {
    box(s,10,12,6,32,timber,6);
    const y=15+f*2;
    for (let j=0;j<4;j++) {
      const h=Math.floor((40-y)/4), ay=y+j*h;
      s.box25D(15,ay,27,h-1,2,j%2?timber:lacquer,7);
    }
    s.box25D(10,y-4,36,5,3,bronze,8,metal,{rivets:true});
    stroke(s,[41,36,49,36,54,31],bronze.md,6,8,metal);
    stroke(s,[41,34,48,34,53,30],bronze.lt,2,8,metal);
    if (f>1) gem(s,53,25,3,ember,10,false);
  } else if (i===1) {
    box(s,11,8,9,34,timber,6);
    box(s,9,5,13,9,bronze,7,metal);
    const y=16+3*f;
    stroke(s,[15,17,41,y],timber.md,7,7);
    stroke(s,[15,16,41,y-1],timber.lt,2,7);
    s.box25D(31,y-7,18,11,3,stone,8,metal,{rivets:true});
    s.box25D(22,36,29,7,3,ink,9,metal);
    s.box25D(28,33,18,3,2,f?ember:stone,10,metal);
    if (f===3) for (const [x,k] of [[21,28],[53,24],[54,33]]) stroke(s,[x,k,x+2,k+2],ember.lt,1,11,MAT.SPARKLE);
  } else {
    s.disc(31,41,17,5,timber.dk,6);
    s.rect(14,24,35,18,timber.b,6);
    for (const y of [29,38]) box(s,13,y,37,5,ink,7,metal);
    s.disc(31,24,18,6,timber.lt,8);
    s.disc(31,25,15,4,water.md,8);
    s.rect(17,25,25,2,water.lt,8);
    stroke(s,[36,23,46,9],f===3?ice.b:ember.b,6,9,metal);
    stroke(s,[35,22,45,8],f===3?ice.hi:ember.hi,2,9,metal);
    for (let j=0;j<f;j++) stroke(s,[20+5*j,21,18+5*j,15,22+5*j,10],ice.lt,2,9,MAT.SPARKLE);
  }
}

function rubbing(s,i,f) {
  const plum=ramp('#8b69bd'), paper=ramp('#ead9af');
  shoe(s,stone,!f);
  const post=i===1?6:10;
  face(s,[14,43,14,post+7,23,post,42,post,49,post+7,49,43],ink.md,6);
  stroke(s,[16,41,16,post+8,24,post+2,40,post+2],stone.b,3,6);
  s.box25D(18,post+5,27,34-post,2,f?plum:ink,7);
  s.rect(21,post+9,21,31-post,f?paper.b:stone.md,8);
  const color=f?plum.dk:ink.b;
  if (i===0) {
    stroke(s,[24,28,24,35,38,35,38,28],color,3,9);
    stroke(s,[31,23,31,35],color,3,9);
  } else if (i===1) {
    for (const x of [25,31,37]) stroke(s,[x,21,x,31,x-2,35],color,3,9);
  } else {
    stroke(s,[23,36,26,31,26,23,37,23,37,36,34,36],color,3,9);
    for (const y of [28,32]) stroke(s,[26,y,37,y],color,2,9);
  }
  const y=post+6+f*2;
  s.box25D(15,y,34,4,2,bronze,10,metal);
  for (const x of [12,46]) box(s,x,y-1,5,8,gold,10,metal);
  if (f) gem(s,31,44,5,plum,11,false);
}

function ledger(s) {
  // 深墨夹板，顶端留镶嵌位置，装置和目标值由实景界面按当前存档填入。
  const outer=[5,24,23,6,398,6,417,24,417,237,398,256,24,256,5,237];
  face(s,outer,ink.dk,1);
  stroke(s,[...outer,5,24],bronze.md,5,1,metal);
  stroke(s,[6,229,6,24,23,6,397,6],bronze.lt,3,1,metal);
  stroke(s,[13,224,13,27,26,14,392,14,409,28,409,231,392,247,28,247,13,232],ink.b,2,1);
  for (const x of [23,400]) for (const y of [24,236]) {
    gem(s,x,y,7,bronze,2,false);
  }
  for (const y of [63,171]) {
    stroke(s,[30,y,390,y],ink.b,2,2);
    for (const x of [30,390]) gem(s,x,y,4,bronze,2,false);
  }
  for (const x of [92,163,234,305]) {
    stroke(s,[x,73,x,160],ink.md,2,2);
  }
}

function dial(s,p) {
  face(s,[4,11,9,6,61,6,67,12,67,29,61,34,10,34,4,29],ink.dk,1);
  stroke(s,[4,27,4,11,9,6,61,6,67,12,67,29,61,34,10,34,4,29],p.b,2,2,metal);
  stroke(s,[8,13,12,9,56,9],p.hi,1,2,metal);
  for (const x of [8,63]) rivet(s,x,21,p,3);
}

// 高架桥在旧世公路肩部落墩。桥端与延伸节的轨面、翼缘和枕木统一按轨顶基准定位。
const cream=ramp('#dcdecc');
const oxide=ramp('#985039');
const railAlloy=ramp('#4d757c');

function sleepers(s,x,y,w,repair) {
  s.box25D(x,y,w,8,9,stone,6,metal);
  s.rect(x,y+5,w,8,ink.md,6);
  for (let a=x+3;a<x+w-2;a+=9) {
    box(s,a-2,y+1,5,12,repair?railAlloy:timber,6,metal,1);
  }
  for (const b of [0,10]) {
    box(s,x,y+b,w,4,repair?stone:bronze,7,metal,1);
    s.rect(x,y+b,w,1,stone.hi,7,metal);
  }
  box(s,x,y+16,w,5,repair?railAlloy:oxide,7,metal,1);
  s.rect(x+1,y+21,w-1,9,ink.md,7);
  for (let a=x+1;a<x+w-2;a+=16) {
    const b=Math.min(x+w-2,a+15);
    stroke(s,[a,y+28,Math.floor((a+b)/2),y+20,b,y+28],repair?railAlloy.lt:oxide.b,3,8,metal);
    rivet(s,a,y+28,bronze,8);
  }
  box(s,x,y+29,w,5,repair?railAlloy:oxide,8,metal);
  for (let a=x+3;a<x+w-10;a+=24) {
    s.rect(a,y+18,8,2,repair?jade.hi:gold.b,8,MAT.SPARKLE);
  }
}

function pier(s,x,y,w,repair) {
  s.box25D(x-w-9,y-20,2*w+18,12,8,stone,1);
  for (const dx of [-w-4,w-2]) box(s,x+dx,y-16,7,12,ink,2,metal);
  face(s,[x-w,y-13,x-w+4,y-68,x+w-4,y-68,x+w,y-13],stone.md,2);
  face(s,[x-w,y-13,x-w+4,y-68,x+1,y-68,x+w-8,y-13],stone.b,2);
  stroke(s,[x-w+1,y-14,x-w+5,y-61],stone.lt,2,2);
  box(s,x-w+5,y-59,Math.max(8,2*w-14),43,ink,3,metal);
  box(s,x-w+7,y-55,Math.max(5,2*w-18),34,railAlloy,3,metal);
  for (let n=0;n<3;n++) {
    const y0=y-30-n*5;
    stroke(s,[x-w+7,y0,x-2,y0+3,x+w-11,y0],repair?jade.lt:bronze.b,2,3,metal);
  }
  for (const dy of [65,22]) box(s,x-w-2,y-dy,2*w+4,6,stone,4,metal);
  s.box25D(x-w-8,y-82,2*w+16,14,7,stone,5);
  if (!repair) {
    stroke(s,[x+w-7,y-58,x+w-3,y-48,x+w-10,y-42,x+w-4,y-34],ink.md,2,4);
    for (let j=0;j<5;j++) {
      s.disc(x+w+j-2,y-7-j%3,4,3,j%2?moss.b:moss.md,5,organic);
    }
  }
}

function viaduct(s,repair) {
  const p=repair?railAlloy:oxide;
  // 抛物线吊索与拱肋。下部开口留给车站下方通行的人。
  for (const x of [49,272]) {
    const dir=x<160?1:-1;
    box(s,x-5,19,10,93,p,1,metal);
    for (let j=0;j<5;j++) {
      const y=30+14*j;
      stroke(s,[x-2,y,x+3,y+9],p.lt,2,1,metal);
      s.rect(x-5,y+10,10,3,p.md,1,metal);
    }
    s.box25D(x-8,14,16,7,5,bronze,2,metal);
    gem(s,x,12,5,repair?jade:stone,3,false);
    box(s,x-9,83,18,20,p,2,metal);
    if (repair || dir>0) {
      for (let j=0;j<3;j++) {
        const end=x+dir*(38+31*j);
        stroke(s,[x,24+j*6,end,106],ink.b,3,3,metal);
        stroke(s,[x-1,23+j*6,end-1,105],stone.lt,1,3,metal);
      }
    } else {
      stroke(s,[x,26,x-9,49,x-16,73,x-24,86,x-22,94],ink.b,3,3,metal);
      stroke(s,[x-3,26,x-12,47,x-17,69,x-24,85],stone.lt,1,3,metal);
    }
  }
  stroke(s,[6,27,49,22,98,29,154,32,204,29,repair?272:219,repair?22:43],stone.md,2,3,metal);
  if (repair) stroke(s,[272,22,314,27],stone.md,2,3,metal);
  for (const x of [49,272]) {
    pier(s,x,218,23,repair);
    const dir=x<160?1:-1;
    const arch=[x+dir*7,188,x+dir*45,153,x+dir*81,141,160,137];
    if (repair || dir>0) {
      stroke(s,arch,ink.b,15,5,metal);
      stroke(s,arch,p.b,10,5,metal);
      stroke(s,arch,p.lt,2,5,metal);
      for (const d of [28,44,60]) box(s,x+dir*d-3,128,6,53-Math.round(d*0.58),p,5,metal);
    }
  }
  if (repair) {
    sleepers(s,3,104,314,true);
    box(s,146,127,28,22,bronze,9,metal);
    gem(s,160,137,9,jade,10,false);
  } else {
    sleepers(s,3,104,222,false);
    sleepers(s,260,104,57,false);
    for (let i=0;i<3;i++) {
      stroke(s,[221,105+i*8,232+i*2,112+i*10,237,115+i*11],p.lt,2,9,metal);
      stroke(s,[260,110+i*8,249,112+i*9,245,121+i*13],p.b,2,9,metal);
    }
    for (const x of [176,182,188,199,211,260,266]) {
      const y=144+Math.abs(184-x)%27;
      stroke(s,[x,131,x+2,y,x-2,y+9],moss.md,2,9,organic);
      for (let i=0;i<3;i++) s.disc(x-1+i*2,y+i*3,3,2,i%2?moss.b:moss.lt,9,organic);
    }
  }
  for (const x of [28,287]) {
    s.box25D(x-9,133,18,20,4,ink,9,metal);
    for (let i=0;i<2;i++) {
      const lit=repair===!!i;
      s.disc(x,143+i*9,5,4,!lit?ink.dk:i?jade.b:ember.b,10,metal);
      if (lit) s.disc(x-1,142+i*9,3,2,i?jade.hi:gold.hi,10,MAT.SPARKLE);
    }
  }
}

function railExtension(s,supported) {
  if (supported) pier(s,36,138,16,true);
  else {
    // 端部的旧制缓冲器与护栏。
    s.box25D(25,113,22,16,9,stone,1);
    box(s,31,49,9,75,ink,2,metal);
    stroke(s,[19,41,35,69,52,39],railAlloy.b,5,3,metal);
    for (let j=0;j<4;j++) box(s,30,86+j*5,11,3,j%2?gold:ink,3,metal);
  }
  sleepers(s,3,24,66,true);
}

// 四款车厢在编组时按站序直接换位。车头单独绘制，复通后与货厢一起运行。
function carriage(s,n) {
  const engine=n===4;
  const p=[stone,bronze,lacquer,jade,cream][n];
  const w=s.w;
  for (const x of [12,w-13]) {
    s.disc(x,49,6,6,ink.dk,1,metal);
    s.disc(x,49,4,4,stone.md,1,metal);
    rivet(s,x,48,stone,1);
  }
  box(s,3,41,w-6,7,ink,2,metal);
  if (engine) {
    stroke(s,[18,20,34,11,25,5,42,5],stone.lt,3,3,metal);
    s.box25D(13,16,28,6,4,railAlloy,3,metal);
    face(s,[5,38,5,24,13,17,40,17,62,32,67,41,63,44,8,44],cream.b,4,metal);
    stroke(s,[6,35,6,24,14,18,38,18,53,27],cream.hi,2,4,metal);
    face(s,[34,20,42,20,59,32,38,32],ink.b,5,metal);
    stroke(s,[39,21,44,29,51,29],ice.lt,2,5,metal);
    stroke(s,[6,35,33,35,39,39,63,39],railAlloy.b,4,5,metal);
    for (let j=0;j<4;j++) s.rect(9+j*5,23,3,9,ink.md,5);
    s.rect(56,35,8,2,gold.hi,5,MAT.SPARKLE);
  } else {
    if (n===0) {
      for (let j=0;j<6;j++) {
        const x=11+j*5,y=29-j%3*3;
        s.disc(x,y,6,6,ink.b,4);
        s.disc(x-1,y-2,4,3,stone.b,4);
      }
    } else if (n===1) {
      for (let j=0;j<3;j++) {
        const x=12+j*10,y=27-j%2*4;
        s.disc(x,y,7,10,timber.md,4,organic);
        s.disc(x-1,y-2,6,9,bronze.lt,4,organic);
        s.rect(x-4,y-9,7,2,timber.md,4,organic);
      }
    } else if (n===2) {
      s.box25D(7,16,31,16,4,cream,4,metal);
      s.rect(10,23,24,7,jade.md,5);
      gem(s,22,26,7,jade,5,false);
    } else {
      s.box25D(5,16,35,18,5,cream,4,metal);
      for (const x of [8,18,28]) {
        box(s,x,22,9,10,ink,5,metal,1);
        s.rect(x+1,23,6,5,water.lt,5);
        s.rect(x+1,23,2,3,water.hi,5);
      }
    }
    s.box25D(5,32,35,9,3,p,6,metal);
    for (const x of [8,31]) box(s,x,33,5,11,railAlloy,7,metal,1);
    rivet(s,22,39,cream,7);
  }
}

// 老树的根、主轴、横枝各自有扭转方向。枝端的花叶以扇形簇生，枝条间留出透天的罅隙。
const bark=ramp('#865041');
const blossom=ramp('#f296a2');
const petalShade=ramp('#ad4e69');

function bough(s,path,p=4) {
  for (let i=3;i<path.length;i+=3) {
    const [x,y,r,tx,ty,tr]=path.slice(i-3,i+3);
    const length=Math.hypot(tx-x,ty-y);
    for (let j=0;j<=length;j++) {
      const t=j/length;
      const ax=Math.round(x+t*(tx-x)),ay=Math.round(y+t*(ty-y)),d=r+t*(tr-r);
      s.disc(ax,ay,d,d,bark.dk,p,organic);
      s.disc(ax-1,ay-1,d*0.90,d*0.86,bark.md,p,organic);
      s.disc(ax-d*0.38,ay-d*0.39,d*0.52,d*0.45,bark.b,p,organic);
      if (d>4) s.disc(ax-d*0.62,ay-d*0.63,d*0.20,d*0.19,bark.lt,p,organic);
    }
  }
}

function bloomCluster(s,x,y,r,p,part,seed) {
  const rng=noiseSource(seed);
  // 顺着朝光面生长的横向花簇。近处的五瓣花以色块成组，暗面不撒白噪点。
  const pads=[];
  for (let i=0;i<13;i++) {
    const f=i/12*Math.PI*2;
    const u=Math.round(x+Math.cos(f)*r*(0.73+rng()*0.16));
    const v=Math.round(y+Math.sin(f)*r*(0.31+rng()*0.18));
    const w=Math.round(r*(0.31+rng()*0.23));
    pads.push([u,v,w,Math.round(w*0.72)]);
  }
  pads.push([x,y,r,Math.round(r*0.48)]);
  for (const [u,v,w,h] of pads) s.disc(u+1,v+3,w,h,p.dk,part,organic);
  for (const [u,v,w,h] of pads) s.disc(u,v+1,w,h,p.md,part,organic);
  for (const [u,v,w,h] of pads) {
    if (v>=y+4 && u>x && rng()>0.38) continue;
    s.disc(u-2,v-2,w*0.83,h*0.82,p.b,part,organic);
    s.disc(u-4,v-4,w*0.52,h*0.51,p.lt,part,organic);
  }
  for (let i=0;i<r*1.6;i++) {
    const a=rng()*Math.PI*2,d=Math.sqrt(rng());
    const u=Math.round(x+d*Math.cos(a)*r*1.12),v=Math.round(y+d*Math.sin(a)*r*0.68);
    const lit=v+(u-x)*0.33<y;
    const c=lit ? (rng()>0.55?p.hi:p.lt) : (rng()>0.52?p.b:p.md);
    s.disc(u-2,v,3,2,c,part,organic);
    s.disc(u,v-3,2,3,c,part,organic);
    s.disc(u+2,v,2,2,c,part,organic);
    if (i%3===0) s.rect(u-1,v-1,2,2,lit?gold.hi:p.lt,part,organic);
  }
}

function votive(s,x,y,length,lit,lantern) {
  const yy=y+length;
  stroke(s,[x,y,x+1,yy],bronze.b,2,12,organic);
  if (lantern) {
    s.disc(x,yy+6,10,11,lacquer.md,13,organic);
    s.disc(x-2,yy+5,8,10,lit?ember.b:lacquer.b,13,organic);
    s.disc(x-3,yy+4,5,8,lit?gold.lt:lacquer.lt,13,organic);
    for (const y1 of [yy-5,yy+15]) box(s,x-6,y1,13,4,bronze,14,metal,1);
    for (let i=0;i<4;i++) stroke(s,[x,yy+18,x-5+i*2,yy+27+i%2*2],lacquer.lt,1,14,organic);
  } else {
    box(s,x-4,yy,10,17,lit?lacquer:timber,13,organic);
    for (let j=0;j<3;j++) s.rect(x-1,yy+3+j*4,3+j%2*2,2,lit?gold.lt:timber.hi,13);
    stroke(s,[x,yy+16,x+1,yy+21,x-4,yy+26],lit?lacquer.lt:bronze.md,2,14,organic);
  }
}

function ancientTree(s,restored) {
  const rng=noiseSource(39781);
  // 八角围堰与许愿台，石缝有浅苔，树根越出围堰。
  const rim=[38,211,68,194,181,194,211,213,195,233,171,244,78,244,43,231];
  face(s,[...rim.map((n,i)=>i%2?n+6:n)],stone.md,1);
  face(s,rim,stone.b,1);
  stroke(s,[39,211,68,194,181,194,210,213],stone.lt,4,1);
  face(s,[48,214,72,199,175,199,202,214,189,228,168,238,82,238,52,227],moss.md,1,organic);
  for (let i=0;i<36;i++) {
    const x=56+Math.floor(rng()*130),y=208+Math.floor(rng()*18);
    s.disc(x,y,5,3,i%2?moss.b:moss.lt,1,organic);
  }
  for (const x of [48,195]) {
    s.box25D(x-9,211,24,13,5,stone,2);
    box(s,x-5,188,16,29,lacquer,2);
    s.box25D(x-10,184,26,8,4,bronze,2,metal);
    gem(s,x+3,190,5,restored?jade:stone,3,false);
  }
  stroke(s,[50,203,92,211,153,213,198,203],lacquer.b,5,3);
  stroke(s,[50,202,92,210,153,212,198,202],lacquer.lt,1,3);
  for (const [x,y,r] of [[62,210,4],[178,208,3],[180,233,4],[144,241,5],[82,239,4],[49,229,3]]) {
    bough(s,[120,196,19,125+(x-125)*0.55,y-11,11,x,y,r],4);
  }
  bough(s,[117,207,27,123,183,25,111,157,24,114,138,22,131,115,20,147,97,16,133,72,13,112,47,8,99,22,3],5);
  bough(s,[123,140,19,90,121,15,74,97,10,77,66,6,53,53,2],6);
  bough(s,[92,122,14,68,126,10,43,121,6,29,96,2],6);
  bough(s,[139,105,15,179,104,11,194,90,7,195,65,5,218,53,2],6);
  bough(s,[134,135,13,161,141,10,196,130,7,217,129,4,239,107,2],6);
  bough(s,[129,69,9,151,52,7,168,22,2],6);
  stroke(s,[120,205,130,179,120,164,110,152,114,133,140,108,150,87],bark.md,4,7,organic);
  stroke(s,[113,204,122,184,116,169,104,155,106,133,130,109],timber.lt,2,7,organic);
  stroke(s,[101,191,103,179,96,158,99,144],bark.lt,3,7,organic);
  s.disc(125,145,9,13,bark.lt,7,organic);
  s.disc(127,146,8,11,bark.md,7,organic);
  s.disc(130,145,5,8,bark.dk,7,organic);
  for (let n=0;n<3;n++) {
    stroke(s,[93,163+n*4,112,171+n*4,132,169+n*4,139,165+n*4],n===1?gold.b:bronze.lt,4,8,organic);
  }
  gem(s,115,176,8,restored?jade:gold,9,false);
  for (const path of [
    [106,184,100,197,93,210,76,220,62,222],
    [112,198,109,212,102,218,93,223,80,237],
    [116,207,118,220,129,229,138,234],
    [136,180,128,195,132,205,142,215,160,216,170,223],
    [135,189,136,201,144,207,158,210,169,214],
  ]) {
    stroke(s,path,bark.b,4,9,organic);
    stroke(s,path.map((v,i)=>i%2?v-1:v-2),bark.lt,2,9,organic);
  }
  for (let k=0;k<4;k++) {
    s.disc(109+k*5,217+k%2*4,4,3,k%2?moss.b:moss.md,9,organic);
  }
  for (let k=0;k<10;k++) {
    s.disc(k*4+50,127-k%3*2,4,3,k%2?moss.b:moss.lt,9,organic);
  }
  const growth=[
    [89,70,32],[144,76,40],[185,62,29],[51,103,24],[138,104,20],[166,93,20],
    [73,54,26],[111,31,33],[151,37,30],[195,72,32],[68,88,25],[104,65,24],
    [32,112,18],[87,107,21],[179,119,18],[216,115,21],
  ];
  for (let i=0;i<growth.length;i++) {
    const [x,y,r]=growth[i];
    const p=i<6 ? petalShade : i%3===0 ? rose : blossom;
    if (!restored && [9,14,15].includes(i)) continue;
    bloomCluster(s,x,y,r,p,10+(i>6?1:0),253+i*347);
  }
  for (const [x,y,len,lantern] of [[38,119,19,true],[78,121,25,false],[168,137,21,false],[204,129,12,true]]) {
    if (!restored && lantern) continue;
    votive(s,x,y,len,restored,lantern);
  }
  if (restored) {
    votive(s,57,125,14,true,false);
    votive(s,190,129,15,true,false);
    for (const [x,y] of [[29,118],[83,99],[161,52],[137,75],[187,86],[229,119]]) {
      s.disc(x,y+3,9,7,lacquer.md,14,organic);
      s.disc(x-4,y,6,7,lacquer.lt,14,organic);
      s.disc(x+4,y+1,5,7,lacquer.b,14,organic);
      face(s,[x-7,y+4,x+7,y+4,x,y+12],lacquer.lt,14,organic);
      s.disc(x-4,y-2,4,4,blossom.hi,14,organic);
      stroke(s,[x+1,y-3,x+3,y,x+1,y+5],lacquer.md,1,14,organic);
      face(s,[x,y-4,x+6,y-12,x+15,y-11,x+11,y-5,x+3,y-3],moss.b,14,organic);
      stroke(s,[x+1,y-4,x+10,y-10],moss.lt,2,14,organic);
    }
  } else {
    stroke(s,[184,97,202,95,220,79,224,66],bark.md,4,14,organic);
    stroke(s,[218,81,232,82,238,76],bark.md,3,14,organic);
    stroke(s,[210,126,221,124,230,110,229,98],bark.b,3,14,organic);
    s.disc(230,98,3,3,rose.b,14,organic);
  }
}
