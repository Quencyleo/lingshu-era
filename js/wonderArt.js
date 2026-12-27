// 古迹操作台与修缮构件均使用半格精度的表面材质。亮面留给高光，不占夜间发光缓存。
import { MAT, ramp } from './pixelKernel.js';
import { art, box, face, stroke, gem, rivet, bronze, jade, gold, stone, timber, ink, ice, ember, crystal,
  water, lacquer, organic, metal } from './pixelCraft.js';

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

export function registerWonderArt(bank) {
  const props=bank.props ??= {};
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
