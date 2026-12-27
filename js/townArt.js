// 五镇街坊。屋内、屋外分开绘制，地砖与前檐由场景按人物位置分别合成。
import { MAT, ramp } from './pixelKernel.js';
import { art, box, face, stroke, gem, rivet, bronze, jade, gold, stone, timber, ink, ice, ember, crystal,
  water, lacquer, organic, metal, noiseSource } from './pixelCraft.js';
import { roof, terrace, roofTiles } from './courtyardArt.js';

const clay=ramp('#ac563b');
const plaster=ramp('#d0bc90');
const pine=ramp('#487352');
const plank=ramp('#a77850');
const deep=ramp('#35525a');
const cobalt=ramp('#446486');
const wine=ramp('#913f45');
const sail=ramp('#e3d6b0');
const snow=ramp('#ddebf2');

const halls={
  farmstead:[3,'yard'],inn:[4,'yard'],brewery:[3,'yard'],kitchen:[4,'yard'],
  brick:[3,'iron'],canteen:[4,'iron'],kilns:[7,'iron'],assembly:[6,'iron'],warehouse:[3,'iron'],
  garden:[3,'leaf'],dispensary:[5,'leaf'],apothecary:[3,'leaf'],drying:[3,'leaf'],
  cabin:[3,'snow'],lodge:[4,'snow'],
  wharf:[3,'sea'],netloft:[3,'sea'],dock:[3,'sea'],taphouse:[4,'sea'],
};

export function registerTownArt(bank) {
  const props=bank.props ??= {};
  const put=(key,w,h,paint)=>{ props['street_'+key]=art(w,h,paint); };
  for (const kind of Object.keys(vendors)) put('stall_'+kind,160,124,s=>stall(s,kind));
  put('curtain',94,60,curtain);
  put('merchant',244,186,s=>boat(s,true));
  put('fishing',244,186,s=>boat(s,false));
  put('crane',184,168,quayCrane);
  put('steam',40,40,steam);
  put('seawall',192,64,quayStones);
  put('beacon',104,168,breakwaterBeacon);
  put('buoy',44,48,buoy);
  for (const kind of ['loft','dormer','horns','vent','watch','stove']) put('cap_'+kind,132,96,s=>roofDressing(s,kind));
  for (const kind of ['leaf','yard','snow','iron','rail','board']) {
    const count=kind==='leaf'||kind==='yard'||kind==='snow'?3:1;
    for(let i=0;i<count;i++) put('path_'+kind+['a','b','c'][i],64,64,s=>paving(s,kind,i));
  }
  for (const kind of ['herbs','bee','snow','food']) put('plot_'+kind,192,96,s=>plot(s,kind));
  put('lamp',64,128,lampPost);
  put('hedge',128,64,hedge);
  for (const kind of ['north','south','west','east','lotus']) put('pool_'+kind,64,64,s=>springStone(s,kind));
  for (const kind of ['fort','arsenal']) put('yard_'+kind,192,120,s=>court(s,kind==='fort'));
  for (const kind of ['snowgate','ironbar']) put('yard_'+kind,224,160,s=>lintel(s,kind==='snowgate'));
  for (const kind of fixtures) put('prop_'+kind,96,96,s=>fixture(s,kind));
  for (const kind of ['honey','hunt','weave','ship']) put('post_'+kind,48,80,s=>post(s,kind));
  for (const [kind,[span,style]] of Object.entries(halls)) {
    const w=span*64+12,h=224;
    put('front_'+kind,w,h,s=>front(s,w,h,kind,style));
    put('room_'+kind,w,h,s=>room(s,w,h,kind,style));
  }
}

function lantern(s,x,y,part=17,p=wine) {
  box(s,x-3,y-16,6,9,bronze,part,metal);
  s.disc(x+1,y+1,10,12,p.md,part,organic);
  s.disc(x-1,y-1,9,11,p.b,part,organic);
  s.disc(x-2,y,6,10,ember.b,part,organic);
  s.disc(x-3,y-2,4,8,gold.lt,part,organic);
  for (const dy of [-12,10]) box(s,x-7,y+dy,14,4,bronze,part,metal,1);
  for (const off of [-3,0,3]) stroke(s,[x,y+13,x+off,y+23],p.lt,2,part,organic);
}

function pane(s,x,y,w,h,p,part=6) {
  box(s,x,y,w,h,p,part);
  s.rect(x+3,y+3,w-6,h-6,p.dk,part);
  s.rect(x+5,y+5,w-10,h-10,bronze.lt,part);
  s.rect(x+5,y+5,w-10,Math.floor(h*0.32),bronze.b,part);
  for (let i=x+11;i<x+w-6;i+=8) s.rect(i,y+4,2,h-9,p.md,part);
  for (const j of [8,h-10]) s.rect(x+3,y+j,w-6,2,p.md,part);
  box(s,x-2,y+h-3,w+4,6,p,part);
}

function flowerBox(s,x,y,n=4,part=21) {
  for (let i=0;i<n;i++) {
    const xx=x+i*8,yy=y-(i*5)%7;
    const p=i%2 ? jade:pine;
    s.disc(xx-3,yy+2,5,4,p.md,part,organic);
    s.disc(xx-2,yy,5,3,p.b,part,organic);
    s.disc(xx+2,yy-2,3,5,p.lt,part,organic);
    s.disc(xx-1,yy-4,3,2,i%3?lacquer.lt:gold.hi,part,organic);
  }
  s.box25D(x-7,y+1,n*8+6,8,2,clay,part);
  for (let i=0;i<n;i++) s.rect(x+i*8-4,y+4,2,4,clay.lt,part,organic);
}

function cask(s,x,y,p=timber,part=9) {
  s.disc(x,y+11,11,5,p.md,part);
  s.rect(x-11,y-8,23,20,p.b,part);
  s.rect(x+6,y-8,6,20,p.md,part);
  for (let i=-8;i<8;i+=5) s.rect(x+i,y-7,1,18,p.lt,part);
  for (const dy of [-6,6]) box(s,x-12,y+dy,25,5,ink,part,metal,1);
  s.disc(x,y-8,11,5,p.lt,part);
  s.disc(x,y-8,8,3,p.b,part);
  s.rect(x-3,y-9,6,2,p.md,part);
}

function crock(s,x,y,p,part) {
  s.disc(x+1,y+1,9,10,p.dk,part);
  s.disc(x,y-1,8,9,p.b,part);
  s.disc(x-3,y-4,4,5,p.lt,part);
  s.rect(x-4,y-7,2,4,p.hi,part);
  box(s,x-6,y-12,12,5,plank,part,organic,1);
  s.rect(x-6,y-7,13,2,lacquer.lt,part,organic);
}

function crate(s,x,y,w=30,part=8) {
  s.box25D(x,y,w,20,7,plank,part,organic);
  for (const xx of [x+3,x+w-7]) box(s,xx,y,4,27,bronze,part,metal,1);
  stroke(s,[x+5,y+23,x+w-6,y+8],timber.dk,5,part,organic);
  stroke(s,[x+5,y+22,x+w-6,y+7],plank.lt,3,part,organic);
  for (const yy of [y+8,y+23]) for (const xx of [x+4,x+w-6]) rivet(s,xx,yy,bronze,part);
}

function stack(s,x,y,h,industrial=false,part=4) {
  const p=industrial?ink:clay;
  const half=industrial ? 12:8;
  box(s,x-half,y,2*half,h,p,part,metal);
  s.rect(x-half+2,y+3,3,h-6,p.lt,part,metal);
  s.rect(x+3,y+4,half-3,h-4,p.md,part,metal);
  for (let j=y+6;j<y+h-5;j+=industrial?20:10) {
    box(s,x-half-1,j,2*half+2,5,industrial?bronze:p,part,metal,1);
    if (industrial) s.rect(x-half+1,j+6,half+3,6,clay.b,part,metal);
  }
  s.box25D(x-half-3,y-3,2*half+6,7,5,stone,part);
  s.rect(x-half+1,y-2,2*half-2,3,p.dk,part);
}

function plankWall(s,x,y,w,h,p,part,brick=false) {
  const rng=noiseSource(x+w*17);
  box(s,x,y,w,h,p,part);
  if (brick) {
    for (let j=0;j<h-6;j+=9) {
      s.rect(x+1,y+j+7,w-2,1,p.md,part);
      for (let i=2+(j%2)*9;i<w-4;i+=18) {
        s.rect(x+i,y+j,1,7,p.md,part);
        if (rng()<0.5) s.rect(x+i+2,y+j,Math.min(12,w-i-3),2,p.lt,part);
      }
    }
  } else {
    for (let j=y+2;j<y+h-7;j+=8) {
      s.rect(x+1,j+5,w-2,2,p.md,part);
      s.rect(x+2,j,w-5,1,p.lt,part);
      for (let i=0;i<3;i++) {
        const u=x+3+Math.floor((w-22)*rng());
        s.rect(u,j+2,Math.floor(rng()*12)+3,1,p.md,part);
      }
    }
  }
}

function steelRoof(s,cx,w,h,kind) {
  const last=h-90;
  const n=kind==='kilns'?3:kind==='assembly'?2:1;
  const panel=Math.floor((w-18)/n);
  for (let i=0;i<n;i++) {
    const l=9+i*panel,r=l+panel-2;
    const tower=kind==='kilns' || kind==='brick' && i===0;
    const x=l+Math.round(panel*(kind==='brick'?.70:.63));
    const y=kind==='kilns'?22+i%2*14:h-203;
    if (tower) {
      stack(s,x,y,last-y-14,true);
      if (kind==='kilns') stack(s,x-30,y+18,last-y-18,true);
    }
    const t=last-(n>1?83:66);
    if (n>1) {
      face(s,[l+2,last-3,l+2,t,r-3,last-16,r-4,last],ink.b,7,metal);
      box(s,l+3,t+11,19,50,stone,7,metal);
      for (let j=0;j<4;j++) s.rect(l+7,t+15+j*10,10,7,j%2?bronze.lt:gold.lt,7);
      face(s,[l+22,t+12,r-2,last-31,r-2,last,l+22,last],deep.b,7,metal);
      stroke(s,[l+1,t+3,l+20,t+3,r-3,last-31],deep.md,9,7,metal);
      stroke(s,[l+1,t,l+20,t,r-3,last-34],deep.lt,4,7,metal);
      for (let j=l+26;j<r-5;j+=8) {
        const yy=t+4+Math.round((j-l-22)/(panel-24)*(last-35-t));
        s.rect(j,yy,2,last-yy,deep.md,7,metal);
        s.rect(j+2,yy,2,last-yy,deep.lt,7,metal);
      }
    } else {
      const roofColors=kind==='warehouse'?roofTiles.blue:roofTiles.glaze;
      roof(s,cx,t+5,Math.floor(w/2)-10,61,4,roofColors,6,false);
      s.box25D(cx-34,t-5,68,20,8,ink,13,metal,{rivets:true});
      for (let j=0;j<7;j++) box(s,cx-25+j*8,t+6,5,11,stone,14,metal,1);
      box(s,cx-34,t+21,68,6,bronze,14,metal);
    }
  }
  box(s,6,last-4,w-12,14,ink,14,metal);
  for (let i=14;i<w-18;i+=19) {
    stroke(s,[i,last+5,i+7,last-2],bronze.lt,4,14,metal);
    rivet(s,i+11,last+3,stone,14);
  }
}

function snowRoof(s,cx,w,h,kind) {
  const base=h-87;
  const half=(w-20)/2;
  stack(s,cx+Math.round(w*0.28),h-190,104,false);
  face(s,[9,base,cx-26,base-94,cx+26,base-94,w-9,base],cobalt.md,7,metal);
  for(let i=0;i<8;i++) {
    const y=base-i*11;
    const a=Math.round(half-(i+1)*(half-26)/8);
    const left=cx-a,right=cx+a;
    face(s,[left-7,y,left,y-13,right,y-13,right+7,y],i%2?cobalt.b:deep.b,7);
    stroke(s,[left-6,y-1,right+6,y-1],ice.md,2,7);
    for (let x=left+8+i%2*8;x<right-3;x+=15) s.rect(x,y-12,1,10,cobalt.md,7);
    if (i%3===0) stroke(s,[left-7,y-3,left+4,y-12,right,y-12],snow.b,5,8);
  }
  const edge=[6,base+1,cx-25,base-93,cx+25,base-93,w-7,base+1];
  stroke(s,edge,ink.md,10,9);
  stroke(s,edge,ice.b,7,9);
  stroke(s,[7,base-2,cx-26,base-98,cx+26,base-98,w-6,base-2],snow.hi,5,9);
  box(s,5,base-2,w-10,10,plank,11);
  for (let i=13;i<w-12;i+=7) {
    const tail=i%4*3;
    s.disc(i,base-4,8,5+tail*0.24,ice.lt,12);
    s.disc(i-1,base-6,8,4,snow.hi,12);
    if (i%3===2) face(s,[i-2,base,i+3,base,i,base+10+tail],ice.lt,12,MAT.CRYSTAL);
  }
  const r=kind==='lodge'?42:30;
  face(s,[cx-r,base-5,cx,base-r-21,cx+r,base-5],timber.b,13);
  stroke(s,[cx-r-3,base-4,cx,base-r-26,cx+r+3,base-4],plank.dk,10,13);
  stroke(s,[cx-r-4,base-7,cx,base-r-30,cx+r+4,base-7],snow.lt,6,13);
  pane(s,cx-11,base-r,22,r-4,ink,14);
}

const seaTile=['#462733','#6b3035','#893e35','#ad553d','#c76948','#ea9260','#f5bd83'];
function raisedRoof(s,cx,w,h,kind,style) {
  const leaf=style==='leaf',sea=style==='sea';
  const tall=['inn','dispensary','taphouse'].includes(kind);
  if (kind==='kitchen' || kind==='apothecary') stack(s,cx+49,h-201,99);
  if (sea) {
    const pole=cx-40,top=h-212;
    box(s,pole,top,5,91,timber,5);
    face(s,[pole+3,top+3,pole+49,top+9,pole+33,top+15,pole+48,top+26,pole+5,top+23],deep.b,5,organic);
    stroke(s,[pole+9,top+13,pole+24,top+17,pole+34,top+12],sail.lt,2,5,organic);
  }
  if (tall) {
    const top=h-196;
    s.box25D(cx-45,top,90,44,5,timber,5);
    for (const dx of [-35,-10,15]) pane(s,cx+dx,top+8,21,34,leaf?pine:timber,5);
    roof(s,cx,top-5,68,23,5,sea?seaTile:leaf?roofTiles.glaze:roofTiles.blue,6,!sea);
  }
  const upper=h-(tall?158:171);
  const p=leaf?roofTiles.glaze:sea?seaTile:kind==='inn'?roofTiles.blue:roofTiles.tile;
  roof(s,cx,upper,Math.floor(w/2)-8,h-98-upper,leaf?16:sea?5:11,p,9,leaf || kind==='inn');
  if (!tall && !sea) {
    // 瓦垄沿坡面展开。朝阳的上沿反光，檐下背光，局部覆满苔斑。
    const top=Math.floor((w/2-8)*(leaf?.62:.55));
    for (let i=-top+2;i<0;i+=5) {
      const t=Math.round(i*(w/2-9)/top);
      const yy=upper+8+Math.abs(i%3);
      stroke(s,[cx+i,yy,cx+Math.round((t+i)/2),yy+29],p[5],2,10);
      s.rect(cx+i,yy,3,2,p[6],10);
    }
    stroke(s,[cx+8,h-111,cx+64,h-114,cx+81,h-118],p[2],4,10);
    if (kind==='farmstead' || kind==='garden') {
      pane(s,cx-51,upper+11,42,26,kind==='garden'?pine:timber,17);
      roof(s,cx-30,upper+4,30,12,3,p,18,false);
      if (leaf) flowerBox(s,cx-45,upper+34,4,23);
    }
  }
  if (leaf) {
    for (const dir of [-1,1]) {
      for (let k=0;k<8;k++) {
        const x=cx+dir*(w/2-20-k*5),y=h-109+Math.floor(6*Math.sin(k/2));
        const length=10+Math.floor(13*Math.cos(k));
        s.line(x,y,x+2,y+length,pine.md,16,organic,2);
        for (let j=0;j<=length;j+=5) s.disc(x+2+j%2,y+j,3,2,k%2?pine.b:pine.lt,16,organic);
      }
    }
  }
}

function shield(s,x,y,kind) {
  const p=['inn','taphouse','lodge','canteen'].includes(kind)?wine:deep;
  face(s,[x-16,y-11,x+16,y-11,x+16,y+8,x+10,y+14,x-10,y+14,x-16,y+8],bronze.md,17,metal);
  box(s,x-14,y-9,28,20,p,17,metal);
  const c=gold.hi;
  if (p===wine || kind==='brewery' || kind==='kitchen') {
    stroke(s,[x-8,y-1,x+7,y-1,x+5,y+5,x-6,y+5,x-8,y-1],c,2,18);
    stroke(s,[x-1,y-7,x+1,y-5,x,y-3],gold.lt,2,18);
    stroke(s,[x+6,y-5,x+9,y-7],gold.lt,2,18);
  } else if (['dispensary','apothecary','drying'].includes(kind)) {
    face(s,[x-8,y+5,x-8,y,x-3,y-5,x+7,y-6,x+5,y+1,x,y+5],jade.lt,18);
    stroke(s,[x-8,y+5,x+3,y-3],pine.md,2,18);
  } else if (['wharf','netloft','dock'].includes(kind)) {
    stroke(s,[x-8,y+1,x-4,y+5,x+4,y+5,x+8,y+1],c,2,18);
    stroke(s,[x,y-6,x,y+5],c,2,18);
    stroke(s,[x-5,y-2,x+5,y-2],c,2,18);
  } else {
    gem(s,x,y,7,kind==='kilns'?ember:jade,18,false);
  }
}

function front(s,w,h,kind,style) {
  const cx=w/2, left=17, right=w-17;
  const heavy=style==='iron', sea=style==='sea', snowbound=style==='snow';
  const beam=heavy?ink:sea?deep:style==='leaf'?pine:kind==='inn'?wine:timber;
  const wall=heavy?stone:sea?sail:snowbound?timber:plaster;
  terrace(s,cx,h-40,w-26,27,54,3);
  plankWall(s,left,h-117,w-34,85,wall,3,heavy || sea);
  const bottom=h-34;
  for (const d of [-1,1]) {
    const lx=d<0?left+6:cx+31;
    const amount=Math.max(1,Math.floor((cx-36)/40));
    const gap=Math.floor((cx-55)/amount);
    for (let i=0;i<amount;i++) {
      const x=lx+i*gap;
      pane(s,x,h-81,gap-3,32,beam,4);
      if (style==='leaf' || kind==='farmstead' && d<0) flowerBox(s,x+8,h-48,Math.floor((gap-10)/8),5);
    }
    for (const edge of [d<0?left:right-9,cx+d*25-4]) {
      box(s,edge,h-103,9,70,beam,4,heavy?metal:0);
      box(s,edge-3,bottom-12,15,13,stone,5);
      box(s,edge-2,h-91,13,7,bronze,5,metal);
    }
  }
  s.rect(cx-21,h-96,42,60,ink.md,5);
  s.rect(cx-18,h-83,36,45,ink.dk,5);
  for (let d=0;d<4;d++) {
    s.rect(cx-18,h-53+4*d,36,3,d%2?beam.b:beam.md,5);
  }
  for (const x of [cx-22,cx+11]) {
    box(s,x,h-84,11,46,beam,5);
    rivet(s,x+5,h-60,bronze,5);
  }
  box(s,left-4,h-102,w-26,12,beam,5);
  if (sea || style==='yard') {
    const a=sea?cobalt:wine;
    for (let i=0;i<4;i++) {
      const y=h-87+(i%3);
      box(s,cx-20+i*10,y,10,15,a,6,organic,1);
      s.rect(cx-18+i*10,y+10,6,2,sail.lt,6);
    }
  }
  if (heavy) steelRoof(s,cx,w,h,kind);
  else if (snowbound) snowRoof(s,cx,w,h,kind);
  else raisedRoof(s,cx,w,h,kind,style);
  if (!['farmstead','garden','brick','cabin'].includes(kind)) shield(s,cx,h-93,kind);
  if (sea) {
    for (let k=0;k<3;k++) {
      const x=left+7+k*7;
      stroke(s,[x,h-80,x+14,h-58,x+5,h-46],sail.lt,1,18,organic);
      stroke(s,[x+17,h-80,x+3,h-58,x+12,h-46],sail.b,1,18,organic);
    }
  }
  if (kind==='brewery'||kind==='warehouse'||kind==='dock'||kind==='netloft'||kind==='taphouse') {
    cask(s,right-13,h-34);
    crate(s,left-6,h-45,29,19);
  }
  if (kind==='brick' || kind==='lodge' || kind==='cabin') {
    for (let j=0;j<2;j++) for (let i=0;i<3-j;i++) {
      const x=right-34+i*10+j*5,y=h-25-j*8;
      s.disc(x,y,6,5,timber.md,19);
      s.disc(x-1,y-1,4,4,plank.lt,19);
      s.disc(x-2,y-1,2,2,plank.b,19);
    }
  }
  const noble=['inn','taphouse','lodge','canteen','dispensary','kilns','assembly'].includes(kind);
  for (const d of noble ? [-1,1]:[-1]) lantern(s,cx+d*32,h-75,23,sea?deep:wine);
}

function bread(s,x,y,part) {
  for (let k=0;k<4;k++) {
    s.disc(x+k*6,y,5,5,bronze.b,part);
    s.disc(x+k*6,y-2,4,3,gold.lt,part);
    s.rect(x+k*6-2,y-4,4,1,plaster.hi,part);
  }
}

function shelf(s,x,y,width,style,kind) {
  box(s,x,y,width,48,timber,4);
  s.rect(x+4,y+4,width-8,40,timber.dk,4);
  for (let j=0;j<2;j++) {
    const yy=y+j*21+3;
    if (kind==='dispensary' || kind==='apothecary') {
      for (let i=0;i<Math.floor((width-7)/15);i++) {
        box(s,x+4+i*15,yy,14,19,plank,5);
        s.rect(x+8+i*15,yy+6,6,5,plaster.lt,5);
        rivet(s,x+10+i*15,yy+13,bronze,5);
      }
    } else if (style==='iron') {
      for (let i=0;i<Math.floor((width-8)/13);i++) {
        const px=x+9+i*13;
        box(s,px-3,yy+3,8,15,i%2?bronze:stone,5,metal);
        s.rect(px-2,yy+5,6,8,ink.md,5);
        rivet(s,px,yy+12,bronze,5);
      }
    } else {
      for (let i=0;i<Math.floor((width-6)/21);i++) {
        const px=x+13+i*21;
        crock(s,px,yy+10,[jade,sail,wine,cobalt][(j+i)%4],5);
      }
    }
    box(s,x+1,yy+18,width-2,5,plank,5);
  }
}

function bed(s,x,y,p) {
  s.box25D(x,y,41,43,18,timber,8);
  box(s,x+2,y+2,37,48,sail,9,organic);
  box(s,x+6,y+4,27,13,snow,10,organic);
  box(s,x+3,y+19,36,32,p,11,organic);
  for (const dx of [5,34]) s.rect(x+dx,y+20,2,28,p.lt,11);
  stroke(s,[x+6,y+34,x+21,y+26,x+34,y+34,x+21,y+42,x+6,y+34],p.lt,2,11,organic);
  box(s,x-1,y+51,43,7,timber,12);
  for (const dx of [2,34]) box(s,x+dx,y+56,5,8,timber,12);
}

function room(s,w,h,kind,style) {
  const cx=w/2,stonework=style==='iron', p=stonework?stone:style==='leaf'?pine:timber;
  const floor=stonework?stone:plank;
  terrace(s,cx,h-40,w-26,27,54,3);
  plankWall(s,14,h-143,w-28,112,floor,2,stonework);
  plankWall(s,18,h-182,w-36,70,p,3,stonework);
  const household=['farmstead','garden','brick','wharf','cabin'].includes(kind);
  if (household) {
    pane(s,29,h-170,53,40,p);
    shelf(s,cx+4,h-171,cx-30,style,kind);
    const fabric=style==='snow'?wine:style==='sea'?cobalt:style==='leaf'?jade:style==='iron'?ink:clay;
    bed(s,34,h-121,fabric);
    s.box25D(w-81,h-118,48,16,18,timber,10);
    crock(s,w-66,h-119,jade,11);
    s.disc(w-46,h-108,8,4,sail.lt,11);
    s.disc(w-46,h-108,6,3,wine.b,11);
    box(s,w-68,h-79,20,17,plank,11);
    box(s,cx-8,h-83,29,34,fabric,11,organic);
    for (const b of [0,24]) s.rect(cx-5,h-81+b,23,3,plaster.lt,11,organic);
  } else if (kind==='warehouse' || kind==='netloft' || kind==='dock') {
    pane(s,35,h-171,w-70,42,p);
    for (let j=0;j<3;j++) {
      crate(s,25,h-127+j*25,39,10+j);
      if (j!==1) crate(s,w-65,h-107+j*16,34,10+j);
    }
    cask(s,75,h-115);
    cask(s,119,h-107);
  } else {
    const shelfW=Math.floor((w-56)/2);
    shelf(s,24,h-170,shelfW,style,kind);
    shelf(s,cx+4,h-170,shelfW,style,kind);
    if (kind==='brewery') {
      for (const x of [39,67,139,166]) cask(s,x,h-98);
      for (const x of [47,157]) cask(s,x,h-74);
    }
    if (kind==='drying' || kind==='apothecary' || kind==='dispensary') {
      for (const x of [26,w-63]) flowerBox(s,x+6,h-93,4,12);
    }
    if (kind==='dispensary') {
      crock(s,cx-64,h-78,deep,13);
      crock(s,cx-44,h-78,clay,13);
    }
    if (kind==='kilns' || kind==='assembly') {
      for (let i=0;i<3;i++) box(s,cx-36+i*25,h-167,12,43,bronze,13,metal);
    }
    if (kind==='kitchen' || kind==='inn') {
      s.box25D(30,h-111,37,12,14,timber,12);
      bread(s,38,h-110,13);
    }
  }
  for (const x of [11,w-30]) {
    box(s,x,h-170,19,139,p,14);
    for (const off of [0,63,118]) box(s,x-2,h-166+off,23,11,bronze,14,metal);
  }
  box(s,12,h-182,w-24,10,p,15);
  lantern(s,34,h-149,16);
}

function cogwheel(s,x,y,r,part=12) {
  s.disc(x+2,y+2,r,r,ink.dk,part,metal);
  s.disc(x,y,r,r,bronze.b,part,metal);
  s.disc(x,y,r-4,r-4,ink.md,part,metal);
  for (let k=0;k<8;k++) {
    const a=k*Math.PI/4,dx=Math.round(Math.cos(a)*(r-2)),dy=Math.round(Math.sin(a)*(r-2));
    stroke(s,[x,y,x+dx,y+dy],bronze.lt,2,part,metal);
  }
  s.disc(x,y,5,5,bronze.md,part,metal);
  rivet(s,x,y,gold,part);
}

function trinkets(s,x,y,kind,part=7) {
  if (kind==='grain') {
    for (let b=0;b<2;b++) {
      const u=x+9+b*19,v=y-9+b*3;
      s.disc(u,v+3,10,11,timber.md,part,organic);
      s.disc(u-1,v,9,10,bronze.lt,part,organic);
      s.rect(u-7,v-5,14,3,timber.b,part);
      s.disc(u-2,v-10,6,3,sail.hi,part);
    }
  } else if (kind==='silk' || kind==='furs') {
    const fabrics=kind==='silk'?[cobalt,wine,jade]:[plank,snow,clay];
    for (let i=0;i<3;i++) {
      const p=fabrics[i],xx=x+i*10;
      box(s,xx,y-16,12,19,p,part,organic,1);
      s.disc(xx+5,y-15,6,4,p.lt,part,organic);
      s.disc(xx+5,y-15,3,2,p.md,part,organic);
      s.rect(xx+1,y-6,9,2,gold.lt,part,organic);
      if (kind==='furs') for(let k=0;k<3;k++) s.rect(xx+2+k*3,y-1,2,5+k%2*3,p.b,part,organic);
    }
  } else if (kind==='fruit') {
    s.disc(x+14,y,19,6,timber.md,part);
    for(let i=0;i<7;i++) {
      const u=x+(i<4 ? i*9:5+(i-4)*9),v=y-(i<4?2:9);
      const p=[wine,ember,pine,lacquer][(i*3)%4];
      s.disc(u,v,6,6,p.b,part,organic);
      s.disc(u-1,v-2,4,3,p.lt,part,organic);
      s.rect(u-1,v-6,4,3,pine.lt,part,organic);
    }
    box(s,x-3,y+2,34,5,bronze,part);
  } else if (kind==='tea') {
    crock(s,x+7,y-6,deep,part);
    for(let j=0;j<2;j++) {
      const u=x+23+j*12;
      s.disc(u,y-1,6,5,sail.lt,part);
      s.disc(u,y-4,6,3,sail.hi,part);
      s.disc(u,y-4,4,2,timber.md,part);
    }
  } else if (kind==='herbs') {
    for (let j=0;j<3;j++) {
      const xx=x+j*10,yy=y-j%2*4;
      stroke(s,[xx,yy+4,xx+5,yy-14],pine.md,3,part,organic);
      for (let i=0;i<5;i++) {
        const u=xx+i%2*6+1,v=yy-i*4;
        s.disc(u,v,4,3,i%2?pine.b:pine.lt,part,organic);
      }
      s.disc(xx+6,yy-16,4,4,j%2?wine.lt:gold.lt,part,organic);
      s.rect(xx-1,yy-4,8,3,wine.b,part,organic);
    }
  } else if (kind==='blades') {
    for (let i=0;i<3;i++) {
      const xx=x+i*11;
      stroke(s,[xx,y-3,xx+9,y-22],stone.md,6,part,metal);
      stroke(s,[xx-1,y-3,xx+8,y-22],ice.lt,3,part,metal);
      stroke(s,[xx-4,y-6,xx+8,y-2],bronze.lt,3,part,metal);
      stroke(s,[xx+1,y-3,xx-2,y+5],clay.b,4,part);
    }
  } else if (kind==='parts') {
    cogwheel(s,x+10,y-7,12,part);
    for (let j=0;j<3;j++) s.box25D(x+20,y-4-j*6,17,5,3,stone,part+1,metal);
  } else if (kind==='catch') {
    for (let i=0;i<2;i++) {
      const xx=x+4*i,yy=y-i*11;
      const p=i?cobalt:water;
      s.disc(xx+9,yy,13,6,p.b,part);
      face(s,[xx+16,yy,xx+28,yy-6,xx+28,yy+5],p.md,part);
      s.rect(xx,yy+2,17,2,sail.hi,part);
      s.rect(xx,yy-2,3,3,ink.dk,part);
      s.rect(xx+7,yy-3,9,2,p.lt,part);
    }
  }
}

const vendors={
  grain:[bronze,plank],silk:[wine,jade],fruit:[pine,bronze],tea:[deep,plaster],
  blades:[ink,wine],parts:[ink,bronze],herbs:[pine,jade],furs:[cobalt,stone],catch:[deep,cobalt],
};

function stall(s,kind) {
  const [p,q]=vendors[kind];
  const stand=kind==='parts' || kind==='blades'?ink:plank;
  s.box25D(13,97,134,13,8,stand,1);
  box(s,16,43,128,54,stand,2);
  s.rect(22,48,116,48,stand.dk,2);
  for (let x=25;x<135;x+=9) s.rect(x,54,2,40,stand.md,2);
  for (const x of [12,138]) {
    box(s,x,33,10,77,stand,3);
    box(s,x-2,90,14,19,bronze,3,metal);
  }
  s.box25D(13,73,134,29,8,stand,4);
  box(s,19,88,122,19,p,4,organic);
  for (let a=0;a<3;a++) {
    trinkets(s,30+a*36,76,kind,5);
    s.rect(26+a*41,94,22,3,sail.b,6);
  }
  for (let k=0;k<10;k++) {
    const col=k%2?kind==='silk'||kind==='parts'?q:sail:p;
    const x=5+15*k,top=20+12*k;
    face(s,[x,43,top,16,top+12,16,x+15,43,x+15,51,x+8,56,x,51],col.md,7,organic);
    face(s,[x+1,42,top,16,top+12,16,x+14,42],col.b,7,organic);
    stroke(s,[x+2,41,top+1,17,top+10,17],col.lt,2,7,organic);
    stroke(s,[x+1,44,x+13,44],col.lt,2,7,organic);
  }
  box(s,18,12,124,6,bronze,8,metal);
  if (kind==='catch' || kind==='furs') {
    for(let i=0;i<6;i++) {
      const x=27+i*18;
      stroke(s,[x,52,x,61+i%3*2],timber.lt,2,9,organic);
      s.disc(x,61+i%3*2,3,4,kind==='catch'?ice.lt:sail.lt,9,organic);
    }
  }
  lantern(s,140,62,10);
}

// 日落后半落竹帘，侧窗仍留给夜归的旅客。
function curtain(s) {
  for (let y=6;y<47;y+=5) {
    box(s,5,y,83,6,timber,1,organic,1);
    s.rect(6,y+1,81,1,plank.lt,1);
  }
  for (const x of [13,75]) box(s,x,6,4,44,bronze,2);
  box(s,3,47,86,6,plank,3);
  box(s,34,13,23,31,wine,4);
  stroke(s,[39,25,47,18,53,25,45,34,39,25],bronze.lt,2,4,metal);
}

function post(s,seal) {
  box(s,10,20,5,50,timber,1);
  s.box25D(5,62,38,9,4,stone,2);
  stroke(s,[14,57,27,63],plank.lt,3,2);
  for (let j=0;j<3;j++) s.disc(27+j*5,62-j%2*3,4,4,j%2?pine.lt:pine.b,2,organic);
  box(s,6,8,35,6,bronze,2,metal);
  stroke(s,[11,26,25,13],plank.lt,3,2);
  box(s,15,15,26,39,deep,3,organic);
  box(s,16,17,24,31,wine,3,organic);
  for (const x of [17,31]) face(s,[x,48,x+8,48,x+4,60],wine.b,3,organic);
  if (seal==='honey') {
    for (const [x,y] of [[24,28],[32,28],[28,36]]) {
      stroke(s,[x-4,y,x-2,y-4,x+2,y-4,x+4,y,x+2,y+4,x-2,y+4,x-4,y],gold.lt,2,4);
    }
  } else if (seal==='ship') {
    stroke(s,[20,35,28,40,36,35],gold.lt,2,4);
    stroke(s,[28,23,28,40],gold.lt,2,4);
    stroke(s,[22,30,34,30],gold.lt,2,4);
    s.disc(28,25,3,3,gold.lt,4);
    s.disc(28,25,1,1,wine.b,4);
  } else if (seal==='hunt') {
    for (const d of [-1,1]) {
      stroke(s,[28,41,28+2*d,32,28+6*d,28,28+7*d,21],gold.lt,2,4);
      stroke(s,[28+5*d,29,28+4*d,24],gold.lt,2,4);
    }
  } else if (seal==='weave') {
    for (const x of [22,26,30,34]) stroke(s,[x,24,x,40],gold.lt,1,4);
    stroke(s,[20,26,36,26,20,37,36,37],gold.lt,2,4);
  }
}

const fixtures=['frame','baskets','coop','pots','bench','cogs','coal','barrels','cart','weapons','herbs',
  'kettle','logs','sled','nets','cargo','sentry','target','loom','books','racks','dryfish'];

function fixture(s,kind) {
  // 石枕、木楔和脚踏板不穿过路面。兽皮、粮筐与晒架放在院墙外侧。
  const forge=['cogs','coal','weapons','sentry','target'].includes(kind);
  const p=forge?ink:timber;
  if (['bench','loom','herbs','weapons','logs','sentry','target','kettle','books'].includes(kind)) {
    for (const x of [18,64]) s.box25D(x,75,14,10,5,stone,1);
  } else {
    s.box25D(14,69,68,14,7,forge?stone:plank,1);
    for (const x of [20,70]) box(s,x,70,6,18,bronze,2,metal);
  }
  if (['frame','dryfish','nets','loom','racks','herbs'].includes(kind)) {
    for (const x of [17,72]) box(s,x,25,7,56,p,2,organic);
    s.box25D(12,25,72,5,3,p,3);
    for (const x of [16,72]) box(s,x,20,8,9,bronze,3);
  }
  switch(kind) {
    case 'frame':
    case 'racks': {
      for (let k=0;k<3;k++) {
        const x=24+k*16,h=k===1?38:30;
        const q=kind==='frame'?[jade,sail,wine][k]:[clay,deep,plaster][k];
        box(s,x,25,15,h,q,4,organic);
        s.rect(x+3,27,2,h-6,q.lt,4);
        s.rect(x+2,23,3,6,timber.lt,4);
        s.rect(x+1,21+h,12,2,sail.hi,4);
      }
      crock(s,31,69,deep,6);crock(s,52,67,clay,6);
      break;
    }
    case 'nets':
    case 'dryfish': {
      for (let k=0;k<7;k++) {
        const x=24+k*7;
        stroke(s,[x,30,x+6,42,x,57,x+4,69],plaster.lt,1,5,organic);
        stroke(s,[x+6,30,x,42,x+6,57,x+2,69],plaster.b,1,5,organic);
        if (kind==='dryfish' && !(k%2)) {
          s.disc(x+3,47,5,11,water.b,6);
          s.disc(x+1,47,3,9,sail.lt,6);
          face(s,[x+4,54,x-1,63,x+10,62],cobalt.b,6);
        }
      }
      s.disc(25,68,11,10,wine.lt,7);
      s.disc(26,68,6,6,plank.md,7);
      for (const i of [14,32]) s.rect(i,65,5,5,sail.hi,7);
      break;
    }
    case 'loom': {
      for(let j=0;j<15;j++) {
        const x=26+3*j;
        s.line(x,28,x,65,j%3?plaster.lt:wine.lt,4,organic,2);
      }
      box(s,19,47,58,8,timber,5);
      box(s,14,64,68,15,plank,5);
      box(s,24,62,44,18,cobalt,6,organic);
      for(let k=0;k<6;k++) gem(s,28+7*k,71,3,k%2?sail:gold,7,false);
      break;
    }
    case 'herbs': {
      for (const x of [26,43,60]) {
        stroke(s,[x+3,24,x+2,38],bronze.lt,2,6);
        for (let i=0;i<5;i++) {
          s.disc(x+i%2*7,36+i*4,6,4,i%2?pine.lt:pine.b,7,organic);
        }
        s.rect(x-3,38,13,3,wine.b,8);
      }
      s.box25D(12,67,72,10,6,plank,7);
      for (const x of [21,44]) flowerBox(s,x,65,3,8);
      break;
    }
    case 'baskets':
    case 'coop':
    case 'pots':
    case 'books': {
      s.box25D(13,58,70,16,8,plank,4);
      if (kind==='pots') {
        crock(s,29,52,clay,5);crock(s,51,48,deep,5);flowerBox(s,64,54,2,6);
        crock(s,34,69,wine,7);
      } else if (kind==='books') {
        for (let j=0;j<6;j++) s.box25D(20+2*(j%2),54-4*j,29,3,3,j%2?cobalt:plaster,5);
        s.disc(67,54,8,5,ink.md,5);
        stroke(s,[64,52,69,21],bronze.b,3,6);
        s.disc(69,21,3,5,snow.b,7);
      } else {
        trinkets(s,24,53,kind==='baskets'?'fruit':'grain',5);
        trinkets(s,53,55,'grain',5);
        for (const x of [20,58]) {
          s.disc(x+3,68,12,10,timber.b,6);
          s.disc(x+3,63,12,6,bronze.lt,6);
          s.disc(x+3,63,9,4,plaster.b,6);
          for (let k=0;k<4;k++) s.rect(x-6+k*5,68,2,7,bronze.lt,6);
        }
      }
      break;
    }
    case 'kettle': {
      s.box25D(15,63,66,13,6,stone,2);
      s.rect(27,68,41,11,ink.dk,3);
      for (let i=0;i<6;i++) s.disc(32+6*i,71,4,3,i%2?ember.b:gold.lt,3,MAT.SPARKLE);
      s.disc(47,51,22,18,deep.md,4,metal);
      s.disc(44,47,18,16,deep.b,4,metal);
      stroke(s,[28,56,17,47,14,38,9,37],deep.lt,5,5,metal);
      stroke(s,[29,40,22,28,32,15,58,15,68,32,64,42],timber.b,4,5,metal);
      s.disc(45,36,17,5,bronze.b,6,metal);
      rivet(s,45,31,gold,6);
      break;
    }
    case 'bench': {
      for(const x of [21,67]) box(s,x,45,8,36,timber,3);
      s.box25D(12,55,73,9,9,timber,4);
      box(s,13,38,70,13,plank,4);
      for(const x of [22,69]) rivet(s,x,43,bronze,4);
      s.disc(59,59,6,5,sail.b,5);
      s.disc(59,56,6,3,bronze.md,5);
      break;
    }
    case 'cart':
    case 'sled': {
      const run=kind==='sled';
      if (run) {
        for(const y of [72,82]) stroke(s,[8,y-5,15,y,81,y,88,y-7],ink.b,4,3,metal);
      }
      crate(s,22,41,43,4);
      crate(s,34,26,35,5);
      for (const x of [27,58]) box(s,x,42,6,33,bronze,5);
      stroke(s,[14,70,76,70,88,59],plank.lt,4,6);
      if (!run) for (const x of [23,68]) cogwheel(s,x,72,14,7);
      break;
    }
    case 'logs':
    case 'coal': {
      s.box25D(13,64,68,12,8,forge?stone:timber,3);
      for (let j=0;j<4;j++) for (let i=0;i<4-j;i++) {
        const x=23+8*j+i*16,y=63-14*j;
        if (!forge) {
          s.disc(x,y,9,9,timber.md,5);
          s.disc(x-2,y-2,7,7,plank.lt,5);
          s.disc(x-2,y-2,4,4,timber.b,5);
          s.rect(x-4,y-4,4,3,timber.lt,5);
        } else {
          face(s,[x-8,y+7,x-8,y-3,x,y-10,x+7,y-4,x+9,y+4],ink.b,5);
          face(s,[x-8,y-3,x,y-10,x+6,y-4,x-2,y+1],stone.b,5);
        }
      }
      for(const x of [14,76]) box(s,x,48,6,29,bronze,6,metal);
      break;
    }
    case 'cogs':
    case 'weapons': {
      for(const x of [20,66]) box(s,x,34,9,46,ink,3,metal);
      s.box25D(12,29,72,8,5,p,4,metal);
      box(s,13,64,70,13,p,4);
      if(kind==='weapons') {
        for (let j=0;j<4;j++) {
          const x=26+14*j;
          stroke(s,[x,72,x+7,15],timber.lt,3,5,organic);
          face(s,[x+2,25,x+8,9,x+12,23,x+7,29],stone.b,6,metal);
          stroke(s,[x+3,25,x+8,10],ice.lt,2,6,metal);
          box(s,x+1,27,12,5,wine,6);
        }
      } else {
        cogwheel(s,35,38,22,5);
        cogwheel(s,65,57,15,6);
      }
      break;
    }
    case 'barrels':
    case 'cargo': {
      if (kind==='cargo') {
        crate(s,21,31,42);crate(s,15,56,31);crate(s,47,55,35);
      } else {
        cask(s,35,46);cask(s,57,50);cask(s,27,66);cask(s,68,65);
        for (let j=0;j<3;j++) s.disc(45+j*4,69,4,4,j%2?jade.b:gold.b,9);
      }
      break;
    }
    case 'target': {
      stroke(s,[20,79,48,30,73,79],timber.b,6,3);
      s.disc(48,40,26,25,timber.md,4);
      for(let j=0;j<5;j++) s.disc(47,38,24-5*j,23-5*j,j%2?sail.b:wine.lt,5);
      stroke(s,[51,41,74,21],timber.dk,3,6);
      stroke(s,[51,40,74,20],timber.lt,1,6);
      break;
    }
    case 'sentry': {
      s.box25D(16,60,64,16,10,stone,2);
      for (const x of [20,61]) box(s,x,26,15,40,ink,3,metal);
      s.box25D(12,31,72,17,4,ink,4,metal,{rivets:true});
      box(s,25,14,46,19,stone,5,metal);
      box(s,30,22,36,7,ink,5);
      for(const x of [37,55]) s.rect(x,24,6,3,ember.lt,6,MAT.SPARKLE);
      for(const x of [17,66]) box(s,x,12,13,25,stone,6,metal);
      gem(s,48,43,7,bronze,7,false);
      break;
    }
  }
}

function paving(s,kind,k) {
  const rnd=noiseSource(5761+k*33);
  if(kind==='iron') {
    s.box25D(8,7,48,40,10,ink,1,metal,{rivets:true});
    for (let i=0;i<7;i++) {
      box(s,13,15+5*i,38,3,stone,2,metal,1);
      s.rect(41,16+5*i,11,2,ink.md,2,metal);
    }
    for (const x of [8,47]) {
      for (let j=0;j<3;j++) stroke(s,[x,52,x+4,48+j*2],bronze.lt,2,2,metal);
    }
  } else if (kind==='rail') {
    for(let i=0;i<4;i++) box(s,6,6+15*i,52,7,timber,1,metal,1);
    for (const x of [15,44]) {
      box(s,x,3,6,57,stone,3,metal);
      for(let i=0;i<4;i++) rivet(s,x+2,9+15*i,bronze,4);
    }
  } else if (kind==='board') {
    for(let i=0;i<4;i++) {
      const x=5+14*i;
      box(s,x,5,13,54,i%2?plank:timber,2);
      for(let j=0;j<2;j++) {
        const y=13+22*j;
        s.rect(x+2+j*3,y,1,13,timber.lt,2);
        rivet(s,x+7,10+j*42,bronze,3);
      }
    }
  } else {
    const p=kind==='snow'?snow:kind==='leaf'?stone:plaster;
    for (let j=0;j<3;j++) {
      const x=5+Math.floor(rnd()*8),w=39+Math.floor(rnd()*10),y=7+j*17+Math.floor(rnd()*3);
      const a=[x,y+5,x+6,y,x+w-5,y+2,x+w,y+7,x+w-5,y+12,x+6,y+13];
      face(s,a.map((n,i)=>i%2?n+2:n),kind==='snow'?ice.md:p.dk,1);
      face(s,a,j===2?p.md:p.b,1);
      stroke(s,[x+1,y+5,x+6,y+1,x+w-6,y+3],p.lt,2,1);
      if(k===j) {
        s.rect(x+7,y+5,11,2,p.lt,1);
        s.rect(x+w-17,y+8,10,2,p.md,1);
      }
      if (kind==='leaf') s.disc(x+1,y+6,4,3,j%2?pine.b:pine.lt,2,organic);
      if (kind==='snow') s.disc(x+13+j%2*11,y+6,4,6,ice.b,2,organic);
    }
  }
}

function plot(s,style) {
  const flower=style==='herbs', bees=style==='bee';
  const p=style==='snow'?snow:flower?pine:timber;
  face(s,[8,35,20,27,173,27,184,41,184,84,176,89,13,89,7,79],p.md,1);
  s.box25D(8,32,176,48,8,p,1);
  s.rect(14,40,164,36,timber.md,2,organic);
  for (let k=0;k<4;k++) s.rect(15,41+k*9,163,4,timber.dk,2,organic);
  for(let i=0;i<8;i++) {
    const x=20+21*i;
    box(s,x,12,7,33,p,3);
    face(s,[x-1,13,x+4,6,x+8,13],p.lt,3);
    rivet(s,x+3,23,bronze,3);
  }
  box(s,13,21,165,6,p,3);
  if (style==='snow') {
    for (let x=16;x<177;x+=9) s.disc(x,21,7,4,snow.hi,4);
    for (let i=0;i<3;i++) {
      const x=35+54*i;
      for (const y of [45,58]) {
        crate(s,x-14,y,28,5);
        s.disc(x,y,15,5,snow.b,6);
      }
    }
  } else {
    const rnd=noiseSource(flower?833:509);
    for(let j=0;j<2;j++) for(let k=0;k<12;k++) {
      const x=19+k*13+j*5, y=49+j*18+Math.floor(rnd()*6);
      const leaf=k%2&&flower?jade:pine;
      s.disc(x,y+3,7,3,leaf.dk,5,organic);
      s.disc(x-3,y-1,5,6,leaf.b,5,organic);
      s.disc(x+4,y-3,6,5,leaf.lt,5,organic);
      s.disc(x,y-6,3,6,leaf.b,5,organic);
      const c=bees?gold:flower?k%2?cobalt:wine:k%2?ember:bronze;
      s.disc(x,y-5,4,4,c.b,6,organic);
      s.disc(x-1,y-6,3,2,c.lt,6,organic);
      s.px(x-1,y-7,gold.hi,6,MAT.SPARKLE);
    }
  }
  box(s,7,75,177,12,p,7);
  for(const x of [8,166]) box(s,x,69,17,20,p,7);
}

function lampPost(s) {
  s.box25D(12,93,39,19,10,stone,1);
  s.box25D(17,82,28,16,7,stone,1);
  box(s,26,26,11,62,timber,2,organic);
  for (const y of [31,65,80]) box(s,23,y,17,6,bronze,2,metal);
  box(s,15,23,34,41,ink,3);
  s.rect(19,27,26,33,bronze.lt,3);
  s.rect(20,30,12,26,gold.lt,3);
  lantern(s,32,42,4);
  for(const x of [19,42]) box(s,x,26,4,35,ink,5);
  roof(s,32,9,27,15,3,roofTiles.blue,6,false);
}

function hedge(s) {
  const rnd=noiseSource(8714);
  s.box25D(6,31,116,17,8,stone,1);
  for (let k=0;k<11;k++) {
    const x=12+k*10,y=26+Math.floor(rnd()*8);
    s.disc(x,y,8,13,pine.md,2,organic);
    s.disc(x-1,y-4,7,10,pine.b,2,organic);
    s.disc(x-3,y-8,4,6,pine.lt,2,organic);
    if (k%2) s.disc(x-2,y-9,3,2,k%3?sail.hi:wine.lt,3,organic);
  }
  box(s,5,41,118,10,stone,4);
  for(const x of [7,106]) box(s,x,28,15,29,stone,4);
}

function springStone(s,kind) {
  const tall=kind==='north'||kind==='south';
  const side=kind==='west' || kind==='east';
  const rnd=noiseSource(tall?122:735);
  if (!tall && !side) {
    for(let i=0;i<4;i++) {
      const x=17+Math.floor(rnd()*31),y=30+Math.floor(rnd()*23);
      s.disc(x,y+1,10,5,pine.md,1,organic);
      s.disc(x-1,y-1,10,5,pine.b,1,organic);
      s.line(x-5,y-3,x+4,y-3,pine.lt,1,organic);
    }
    s.disc(35,55,10,3,pine.b,1,organic);
    for (const [x,y] of [[22,29],[43,43]]) {
      for (const dx of [-6,-2,2,6]) {
        const v=y+Math.abs(dx)*0.7;
        s.disc(x+dx,v,4,5,wine.lt,2,organic);
        s.disc(x+dx-1,v-2,3,4,sail.lt,2,organic);
      }
      s.disc(x,y+5,4,2,gold.lt,3,organic);
    }
    return;
  }
  for(let i=0;i<5;i++) {
    const x=tall?12+i*10:28+Math.floor(rnd()*6), y=tall?37+Math.floor(rnd()*6):11+i*9;
    const rx=Math.floor(6+rnd()*5),ry=Math.floor(6+rnd()*4);
    s.disc(x+1,y+2,rx+1,ry+1,stone.dk,1);
    s.disc(x,y,rx,ry,stone.b,1);
    s.disc(x-1,y-2,rx-2,ry-3,stone.lt,1);
    if(i%2===0) s.disc(x-1,y-2,rx-4,ry-4,pine.b,1,organic);
  }
  s.disc(32,53,9,6,stone.dk,2);
  s.disc(31,50,9,6,stone.b,2);
  s.disc(28,47,5,3,stone.lt,2);
  if (kind==='north'||kind==='west') {
    for(let i=0;i<4;i++) {
      const x=23+i*5,y=tall?38:48;
      s.line(x,y,x+i-1,y-12-i*3,pine.lt,2,organic,2);
      s.disc(x+i-2,y-11-i*3,4,2,pine.b,2,organic);
    }
  }
}

function court(s,fort) {
  const p=fort?cobalt:ink;
  terrace(s,96,86,174,24,56,3);
  for(const x of [15,141]) {
    s.box25D(x,37,36,47,16,stone,5);
    for (let i=0;i<4;i++) box(s,x+2,52+i*10,31,4,p,6);
    box(s,x+2,22,32,43,p,6);
    box(s,x+6,27,24,32,ink,6);
    stroke(s,[x+8,49,x+18,55,x+27,49],bronze.lt,2,7);
    if (fort) {
      s.disc(x+16,21,18,5,ice.lt,7);
      s.disc(x+14,19,16,4,snow.hi,7);
    } else {
      cogwheel(s,x+17,33,11,7);
    }
  }
}

function lintel(s,wintry) {
  const p=wintry?cobalt:ink;
  for (const x of [16,158]) {
    s.box25D(x,56,49,84,12,stone,2);
    for (let i=0;i<4;i++) box(s,x+2,79+i*18,45,5,p,3);
    s.box25D(x-3,54,55,12,8,p,4,metal);
    for (const j of [0,36]) box(s,x-2+j,43,16,24,stone,5);
    lantern(s,x+21,97,6);
  }
  s.box25D(28,54,166,25,8,p,7,metal,{rivets:true});
  roof(s,112,23,87,32,10,wintry?roofTiles.blue:roofTiles.glaze,8,true);
  if (wintry) for(let i=0;i<14;i++) s.disc(37+11*i,49,10,4,snow.hi,16);
  shield(s,112,76,'gate');
}

// 港内同一个水线锚点装配货舢和钓舟，帆骨顺着桅杆收束。
function boat(s,cargo) {
  const hull=cargo?timber:deep;
  const band=cargo?wine:cobalt;
  const spar=(a,b,c,d,n,p=timber,part=4)=>{
    stroke(s,[a,b,c,d],p.dk,n+2,part);
    stroke(s,[a-1,b-1,c-1,d-1],p.lt,n,part);
  };
  const rig=(x,y,a,b,p=plaster,part=3)=>stroke(s,[x,y,a,b],p.b,2,part,organic);
  const x=cargo?124:102;
  // Rear lines and the boom. Both ships have different fore-and-aft profiles.
  spar(x,14,x,142,6);
  spar(15,115,72,139,3);
  rig(18,114,x,19);
  rig(x,16,210,134);
  rig(x+3,33,199,130);
  box(s,x-6,16,13,6,bronze,4,metal,1);
  face(s,[x+2,10,x+24,7,x+48,13,x+32,17,x+42,23,x+23,17,x+2,19],cargo?deep.b:wine.b,5,organic);
  stroke(s,[x+3,10,x+25,8,x+40,12],cargo?jade.lt:ember.lt,2,5,organic);
  if (cargo) {
    // Five curved panels on the high battened sail.
    const ribs=[[109,31,149,22],[88,44,163,33],[78,59,168,49],[72,76,168,68],[64,92,162,88],[69,110,153,113]];
    for (let i=0;i<5;i++) {
      const [a,b,c,d]=ribs[i],[e,f,g,h]=ribs[i+1];
      face(s,[a,b,c,d,g,h,e,f],i%2?wine.b:clay.b,6,organic);
      face(s,[a,b,x,b-5,x,f-3,e,f],i%2?clay.b:clay.lt,6,organic);
      face(s,[c-14,d+2,c,d,g,h,g-19,h],wine.md,6,organic);
      stroke(s,[a+4,b+4,c-15,d+4],plaster.b,2,6,organic);
      spar(a,b,c,d,1,timber,7);
    }
    spar(68,110,155,113,2,timber,7);
    spar(x,27,x,120,2,plank,7);
    stroke(s,[109,31,78,59,64,92,69,110],bronze.lt,2,7);
    face(s,[137,57,149,68,137,81,127,68],sail.lt,8,organic);
    face(s,[137,62,143,68,137,75,132,68],wine.b,8,organic);
    // A reefed second sail behind the wheelhouse.
    spar(196,55,196,129,4,timber,5);
    face(s,[182,65,207,55,221,88,213,107,179,97],clay.b,6,organic);
    for(let k=0;k<4;k++) spar(181,66+10*k,208+k*4,56+k*13,1,timber,7);
    rig(196,55,233,129);
  } else {
    // A lateen foresail, clearing the drying rack astern.
    face(s,[25,112,98,28,92,97],sail.b,6,organic);
    face(s,[25,112,91,43,60,97],sail.lt,6,organic);
    face(s,[25,112,91,89,93,98],cobalt.b,6,organic);
    for(let k=0;k<3;k++) rig(49+k*13,86-k*15,60+k*12,102-k*3,plaster,7);
    face(s,[108,31,180,100,111,112],ice.b,7,organic);
    face(s,[112,40,157,91,120,99],sail.lt,7,organic);
    face(s,[146,69,180,100,163,103],water.md,8,organic);
    spar(102,26,184,101,2,plank,8);
    spar(109,111,182,101,3,plank,8);
    for(let d=0;d<3;d++) rig(140+d*9,75+d*8,132+d*8,89+d*4,water,9);
    for(const v of [182,218]) spar(v,90,v,132,3,plank,9);
    spar(173,92,225,92,3,timber,9);
    for(let j=0;j<5;j++) {
      const u=185+j*7;
      rig(u,94,u,109,plaster,10);
      s.disc(u,110+j%2*4,3,7,ice.b,10,organic);
      s.rect(u,107,2,7,snow.lt,10,organic);
    }
  }
  // Tiered walkways, cabin, deck cargo, mooring line.
  face(s,[11,124,47,132,191,130,231,120,220,143,202,156,51,155,24,142],hull.lt,11);
  for (let i=0;i<4;i++) stroke(s,[31+i*4,130+i*5,70,136+i*4,189,135+i*4,219,125+i*6],hull.md,1,12);
  const cabin=cargo?158:77;
  plankWall(s,cabin-26,108,59,35,cargo?plank:cobalt,12);
  pane(s,cabin-19,110,31,25,deep,13);
  roof(s,cabin+4,100,38,12,4,cargo?roofTiles.blue:roofTiles.glaze,14,false);
  box(s,cabin+18,113,8,28,hull,15);
  if(cargo) {
    crate(s,47,109,31,15);
    crate(s,80,113,30,15);
    cask(s,117,128,plank,15);
  } else {
    cask(s,126,126,timber,14);
    cask(s,152,126,timber,14);
    s.disc(186,131,15,11,plank.b,15,organic);
    for (let i=0;i<3;i++) s.disc(181+i*5,125,3,8,i===2?cobalt.lt:ice.lt,16,organic);
  }
  const sheer=[9,120,37,134,77,139,171,139,205,134,233,120];
  face(s,[...sheer,219,150,194,169,55,169,30,151],hull.b,17);
  face(s,[30,141,68,154,167,154,210,145,195,169,55,169],hull.md,17);
  for(let i=0;i<3;i++) stroke(s,[23+i*12,136+i*9,67,146+i*8,174,146+i*8,222-i*10,136+i*10],hull.lt,1,17);
  stroke(s,sheer,hull.dk,7,18);
  stroke(s,[10,118,37,132,77,137,171,137,205,132,232,118],band.lt,4,18);
  stroke(s,[10,116,37,130,77,135,171,135,205,130,232,116],bronze.lt,2,18);
  for(let i=0;i<6;i++) {
    const c=45+31*i, d=i===0||i===5?144:151;
    s.disc(c,d,6,6,bronze.b,19,metal);
    s.disc(c,d,4,4,ink.dk,19,metal);
    s.rect(c-3,d-3,4,2,ice.b,19);
  }
  if(!cargo) {
    for(let k=0;k<5;k++) {
      rig(140+k*8,140,162+k*8,160,plaster,20);
      rig(162+k*8,140,140+k*8,160,sail,20);
    }
    for(let i=0;i<4;i++) s.disc(146+i*12,140,4,4,i%2?ember.b:sail.lt,21,organic);
  }
  const lampX=cargo?32:214;
  box(s,lampX+8,92,5,43,timber,20);
  box(s,lampX-5,92,19,5,timber,20);
  lantern(s,lampX,110,21,cargo?wine:cobalt);
  // Shadow and scattered foam are part of the waterline, never luminous.
  stroke(s,[44,165,67,172,177,172,206,165],deep.md,6,22,organic);
  stroke(s,[30,167,53,172,79,175,145,175,185,173,213,166],water.b,4,22,organic);
  for(const [a,b,len] of [[19,162,12],[43,170,17],[75,174,28],[118,174,11],[176,171,19],[206,163,15]]) {
    s.rect(a,b,len,2,ice.lt,23,organic);
    s.rect(a-7,b-3,4,2,water.lt,23,organic);
  }
  s.rect(71,177,102,2,deep.b,22,organic);
}

function quayCrane(s) {
  const brace=(a,b,c,d)=>{
    stroke(s,[a,b,c,d],timber.md,13,4);
    stroke(s,[a-2,b-1,c-2,d-1],plank.b,9,4);
    stroke(s,[a-5,b-1,c-5,d-1],plank.lt,2,4);
  };
  // The load hangs over the water, leaving the planked center walk open.
  s.box25D(62,133,55,16,13,timber,2);
  for(const x of [65,103]) box(s,x,132,10,30,ink,3,metal);
  brace(82,147,82,24);
  brace(82,113,142,58);
  brace(45,58,160,31);
  brace(80,95,53,56);
  for (let i=0;i<2;i++) stroke(s,[80,21+i*4,153,31+i*3],plaster.lt,2,5);
  box(s,68,17,24,9,bronze,6,metal);
  box(s,69,49,22,15,ink,6,metal);
  for (let i=0;i<3;i++) s.rect(70,51+i*4,20,2,plaster.b,7,organic);
  stroke(s,[81,109,160,32,162,81],sail.b,2,6,organic);
  stroke(s,[160,33,155,80],plaster.lt,2,6,organic);
  for(const [x,y,r] of [[157,33,9],[84,111,17]]) cogwheel(s,x,y,r,7);
  stroke(s,[133,107,158,79,177,107],sail.b,3,8,organic);
  crate(s,135,102,43,10);
  for (const x of [143,160]) box(s,x,102,5,27,plaster,11,organic,1);
  lantern(s,52,75,11);
  cask(s,103,132,plank,12);
}

function steam(s) {
  for (const [x,y,r] of [[18,27,8],[27,20,6],[11,20,7],[21,16,9],[28,9,4]]) {
    s.disc(x,y,r,r,ice.md,1,MAT.NO_OUTLINE);
    s.disc(x-1,y-2,r-1,r-2,snow.b,1,MAT.NO_OUTLINE);
    s.disc(x-2,y-3,Math.max(2,r-4),2,snow.hi,1,MAT.NO_OUTLINE);
  }
}

function roofDressing(s,kind) {
  const loft=kind==='loft', solar=kind==='dormer', fans=kind==='vent';
  if (loft || solar) {
    // A glazed conservatory with drying flowers, or a family loft over the eaves.
    const frame=loft?timber:pine;
    plankWall(s,21,40,90,48,frame,3);
    for (const x of [28,55,82]) pane(s,x,45,23,33,frame,4);
    roof(s,66,26,57,23,6,loft?roofTiles.blue:roofTiles.glaze,5,true);
    if (solar) flowerBox(s,36,79,9,7);
    else {
      for (const x of [24,45,66,87,102]) box(s,x,72,7,17,timber,8);
      box(s,19,71,94,6,plank,8);
      box(s,19,83,94,7,plank,8);
    }
  } else if (fans) {
    for(const [x,y] of [[36,11],[59,27]]) {
      stack(s,x,y,69-y,false,4);
    }
    s.box25D(18,52,96,28,8,ink,6,metal,{rivets:true});
    for(let i=0;i<2;i++) {
      const x=44+i*44;
      s.disc(x,65,19,19,stone.b,7,metal);
      s.disc(x,65,16,16,deep.md,7,metal);
      cogwheel(s,x,65,15,8);
    }
    box(s,14,84,104,6,bronze,9,metal);
  } else if (kind==='horns') {
    for(const d of [-1,1]) {
      for(let i=0;i<2;i++) {
        const q=i?plaster.lt:timber.md;
        const line=(pts,width)=>stroke(s,pts.flatMap(([x,y])=>[66+d*x,y-i]),q,width,3,organic);
        line([[10,79],[43,66],[56,47],[53,32]],7-i*3);
        line([[39,67],[35,43],[40,32]],6-i*3);
        line([[34,56],[25,46],[23,29]],6-i*3);
      }
    }
    face(s,[45,57,66,48,87,57,81,80,66,89,51,80],bronze.b,5,metal);
    face(s,[50,60,66,54,82,60,77,78,66,85,55,78],wine.b,5);
    gem(s,66,69,10,ice,6,false);
  } else if (kind==='watch') {
    stroke(s,[31,67,76,9,108,65],timber.b,4,3);
    box(s,63,8,7,68,timber,4);
    face(s,[68,10,115,12,101,18,115,25,69,23],wine.b,5,organic);
    stroke(s,[77,16,87,19,94,15],sail.lt,2,6,organic);
    plankWall(s,23,57,86,31,deep,7);
    for (let i=0;i<6;i++) box(s,25+i*15,54,6,31,plank,8);
    box(s,20,53,92,7,sail,8);
    box(s,19,83,94,7,plank,8);
    lantern(s,65,63,10,deep);
  } else {
    stack(s,66,12,72,false,6);
    s.box25D(45,73,42,10,7,stone,8);
    box(s,48,84,36,6,timber,8);
  }
}

function quayStones(s) {
  const rnd=noiseSource(336);
  for (let i=0;i<9;i++) {
    const x=14+i*20,y=42+Math.floor(rnd()*8);
    s.disc(x,y,11,5,deep.md,1,organic);
    s.rect(x-4,y+2,8,2,i%2?ice.b:water.b,2,organic);
  }
  for (let j=0;j<2;j++) for (let i=0;i<8;i++) {
    const x=18+i*22+j*3,y=19+j*16+Math.floor(rnd()*7),r=9+Math.floor(rnd()*5);
    const p=i%3===0?deep:stone;
    const block=[x-r,y-4,x-4,y-9,x+8,y-7,x+r,y+4,x+6,y+11,x-r+2,y+8];
    face(s,block,p.md,3+j);
    face(s,[x-r,y-4,x-4,y-9,x+8,y-7,x+6,y+1,x-4,y+3,x-r+2,y+8],p.b,3+j);
    stroke(s,[x-r+2,y-4,x-4,y-8,x+5,y-6],p.lt,2,3+j);
    stroke(s,[x-r+2,y+8,x+5,y+11,x+r,y+5],ink.md,2,3+j);
  }
  for(let i=0;i<4;i++) {
    const x=19+49*i;
    box(s,x-4,9,11,29,plank,6);
    s.disc(x+1,9,6,3,plank.lt,7);
    box(s,x-6,20,15,5,ink,7,metal,1);
    if(i<3) stroke(s,[x+6,18,x+24,25,x+46,18],plaster.lt,2,7,organic);
  }
  stroke(s,[44,56,69,54,122,54,147,56],water.b,2,8,organic);
  for (const x of [50,125]) s.rect(x,58,17,2,ice.b,8,organic);
}

function breakwaterBeacon(s) {
  for(let y=0;y<3;y++) {
    const x=11+y*5;
    s.box25D(x,146-y*12,104-2*x,10,6,y===1?deep:stone,1,metal);
  }
  for(let i=0;i<5;i++) {
    const x=25+i*2, y=113-i*14, p=i%2?wine:sail;
    face(s,[x,y+15,x+3,y,100-x,y,103-x,y+15],p.b,2);
    face(s,[61,y,100-x,y,103-x,y+15,61,y+15],p.md,2);
    stroke(s,[x+3,y+13,x+5,y+2,60,y+2],p.lt,3,2);
  }
  for (const y of [84,106]) {
    box(s,42,y,11,14,ink,3);
    s.rect(44,y+2,5,9,bronze.lt,3);
  }
  s.box25D(21,53,62,12,6,deep,4,metal);
  for(let x=25;x<=80;x+=11) rivet(s,x,63,bronze,4);
  s.box25D(30,27,44,21,7,bronze,5,metal);
  for (let i=0;i<3;i++) {
    const x=33+13*i;
    box(s,x,32,11,20,ink,6);
    s.rect(x+2,33,7,16,gold.lt,6);
    s.rect(x+2,35,4,9,sail.hi,6);
  }
  stroke(s,[28,50,28,33,76,33,76,50],bronze.b,3,7,metal);
  box(s,47,5,10,16,bronze,7,metal);
  roof(s,52,16,32,15,4,seaTile,8,false);
}

function buoy(s) {
  s.disc(22,36,16,6,deep.md,1,organic);
  s.disc(21,34,16,5,water.b,1,organic);
  s.disc(22,29,12,9,wine.md,3);
  s.disc(21,26,10,8,clay.lt,3);
  stroke(s,[11,25,20,27,32,25],sail.lt,3,3);
  box(s,20,9,4,11,bronze,4,metal,1);
  gem(s,22,9,4,gold,4,false);
  for(const x of [6,25]) s.rect(x,37,12,2,ice.lt,5,organic);
}
