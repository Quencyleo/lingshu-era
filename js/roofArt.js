// Woodwork, fitted roofs and the lifeboat use two art pixels per world pixel.
import { art, face, stroke, box, rivet, gem, noiseSource, ink, lacquer, timber, bronze, stone, jade, gold, metal, organic, glow } from './pixelCraft.js';
import { MAT } from './pixelKernel.js';

const tea={dk:'#2d2025',md:'#5a3630',b:'#945337',lt:'#ba7343',hi:'#e8ae65'};
const pine={dk:'#172831',md:'#28434a',b:'#345f60',lt:'#5c8c82',hi:'#a9c6a3'};
const clay={dk:'#311e2c',md:'#613238',b:'#91483c',lt:'#bc644b',hi:'#eea165'};
const sea={dk:'#162739',md:'#203e52',b:'#25596a',lt:'#3b8187',hi:'#87cdc0'};
const iron={dk:'#172131',md:'#283344',b:'#3f5365',lt:'#637989',hi:'#aec2c7'};
const exposed=MAT.NO_OUTLINE | MAT.ORGANIC;

function post(s,x,y,h,part) {
  box(s,x-1,y+h-9,11,9,stone,part,0);
  box(s,x,y,9,h-8,tea,part,organic,2);
  s.rect(x+2,y+4,1,h-16,timber.md,part,organic);
  s.rect(x+5,y+9,1,h-20,tea.lt,part,organic);
  for(const at of [y+4,y+h-15]) {
    box(s,x-1,at,11,5,ink,part+1,metal,1);
    rivet(s,x+3,at+2,bronze,part+1);
  }
}

// A shoulder stops at a visible post when there is no adjoining wall.
function woodWall(mask) {
  const n=mask&1,e=mask&2,v=mask&4,w=mask&8;
  return art(64,v?84:82,s=>{
    const side=n||v;
    const left=w?0:side?19:4, right=e?63:side?45:59;
    if (side) {
      const from=n?0:22, to=v?82:61;
      s.rect(21,from,24,to-from,tea.dk,1,exposed);
      s.rect(23,from,16,to-from,tea.b,1,exposed);
      for(let y=from;y<to;y+=12) {
        s.rect(23,y,16,9,tea.lt,1,exposed);
        s.rect(23,y+1,12,1,tea.hi,1,exposed);
        s.rect(39,y,4,10,tea.md,1,exposed);
      }
      s.rect(29,from,4,to-from,pine.md,1,exposed);
      s.rect(29,from,1,to-from,pine.hi,1,exposed);
    }
    if (!side || w || e) {
      const width=right-left+1;
      s.rect(left,26,width,46,tea.dk,2,exposed);
      for(let x=left;x<=right-4;x+=10) {
        const span=Math.min(9,right-x+1);
        s.rect(x,32,span,35,x%3===0?timber.b:tea.b,2,organic);
        s.rect(x,33,2,30,tea.lt,2,organic);
        s.rect(x+3,39+x%6,1,12,tea.md,2,organic);
      }
      for(let y of [28,60,67]) {
        const p=y===67?stone:tea;
        s.rect(left,y,width,6,p.dk,3,exposed);
        s.rect(left,y,width,4,p.md,3,exposed);
        s.rect(left,y,width,1,p.lt,3,exposed);
      }
      if (width>43) {
        stroke(s,[left+7,58,right-7,35],tea.md,6,4,organic);
        stroke(s,[left+7,56,right-7,33],timber.lt,2,4,organic);
      }
      if(!w || !side) post(s,Math.max(1,left+1),22,56,5);
      if(!e || !side) post(s,Math.min(54,right-9),22,56,6);
      if(side) post(s,27,16,62,7);
      eave(s,left,18,width,pine);
    } else {
      post(s,27,21,57,3);
      eave(s,16,14,33,pine);
    }
    if(v) {
      s.rect(21,57,24,25,tea.dk,8,exposed);
      for (let y=59;y<82;y+=8) {
        s.rect(21,y,20,Math.min(82-y,7),tea.b,8,exposed);
        s.rect(21,y,17,2,tea.lt,8,exposed);
      }
      s.rect(27,56,7,26,pine.md,9,exposed);
      s.rect(28,57,2,25,pine.lt,9,exposed);
    }
  },'building');
}

function eave(s,x,y,w,p) {
  s.rect(x,y,w,13,p.dk,11,exposed);
  for (let k=0;k<w;k+=8) {
    const span=Math.min(w-k,8);
    s.rect(x+k,y,span,9,p.b,11,exposed);
    s.rect(x+k,y,Math.min(span,3),9,p.lt,11,exposed);
    s.rect(x+k,y,span,1,p.hi,11,exposed);
    if(span>=6) {
      s.rect(x+k+2,y+9,5,2,p.md,11,exposed);
      s.px(x+k+2,y+9,p.hi,11);
    }
  }
}

function latticeDoor(open) {
  return art(64,86,s=>{
    box(s,6,72,52,9,stone,1);
    s.rect(13,75,36,2,stone.lt,1);
    if (!open) {
      s.rect(13,25,38,49,tea.dk,2);
      for(const x of [14,33]) {
        box(s,x,27,17,46,tea,3,organic,2);
        s.rect(x+2,32,13,19,'#263739',3);
        for(let k=3;k<=13;k+=5) s.rect(x+k,32,1,19,timber.lt,3);
        for(let k=34;k<51;k+=7) s.rect(x+2,k,13,2,timber.b,3);
        s.rect(x+3,57,11,12,tea.md,3);
        s.rect(x+4,59,8,9,tea.b,3);
      }
      box(s,25,53,14,5,bronze,4,metal,1);
      gem(s,32,55,3,jade,5,false);
    } else {
      for(const x of [13,46]) box(s,x,28,5,45,tea,2,organic,1);
    }
    for(const x of [4,51]) post(s,x,24,55,x===4?6:8);
    box(s,2,16,60,12,tea,9,organic);
    eave(s,0,10,64,pine);
    box(s,18,20,28,12,bronze,12,metal,1);
    s.rect(20,21,23,9,pine.dk,12);
    gem(s,32,25,4,jade,13,false);
    for(const x of [6,57]) {
      s.rect(x-1,22,2,11,bronze.md,14);
      s.disc(x,36,5,7,lacquer.md,14);
      s.disc(x-1,35,4,6,lacquer.lt,14);
      s.rect(x-2,32,2,6,gold.hi,14,glow);
      s.rect(x-3,29,7,2,bronze.lt,14);
      s.rect(x-3,42,7,2,bronze.b,14);
      s.rect(x,44,2,5,lacquer.lt,14);
    }
  },'building');
}

function lifeboat() {
  return art(64,80,s=>{
    for(const side of [-1,1]) {
      const a=32+side*17,b=32+side*29;
      face(s,[a,16,b,24,b,54,a,67],iron.dk,1,metal);
      face(s,[a,15,b-side*2,26,b-side*2,45,a,52],side<0?sea.lt:sea.b,1,metal);
      stroke(s,[a,23,b-side*4,31,b-side*4,44],bronze.lt,2,1,metal);
      box(s,side<0?5:50,48,9,15,bronze,2,metal);
    }
    face(s,[16,7,45,7,54,32,50,57,38,72,25,72,13,58,9,31],iron.dk,3,metal);
    face(s,[17,10,44,10,51,34,46,56,38,66,25,66,15,55,11,31],sea.md,3,metal);
    face(s,[18,11,29,11,27,61,16,53,13,33],sea.lt,3,metal);
    face(s,[31,11,43,11,47,32,41,56,32,63],sea.b,3,metal);
    box(s,14,5,35,9,bronze,4,metal);
    box(s,20,2,21,5,iron,5,metal);
    s.rect(21,3,18,2,jade.lt,5,glow);
    for (const [r,c] of [[16,iron.dk],[14,bronze.lt],[12,bronze.md],[10,sea.dk],[8,jade.md]]) s.disc(31,33,r,r,c,6,metal);
    s.disc(29,31,6,5,jade.b,6,MAT.CRYSTAL);
    stroke(s,[25,32,28,28,32,28],jade.hi,2,6,glow);
    for(const x of [16,44]) rivet(s,x,33,bronze,6);
    stroke(s,[15,51,27,63,36,63,48,51],bronze.lt,3,7,metal);
    stroke(s,[21,51,31,58,41,51],gold.lt,2,7,metal);
    box(s,24,66,16,6,iron,8,metal);
  });
}

function floorboards(industrial) {
  return art(64,64,s=>{
    const p=industrial?iron:tea;
    const rnd=noiseSource(571);
    s.rect(0,0,64,64,p.dk,1,exposed);
    const h=industrial?32:16;
    for(let y=0;y<64;y+=h) {
      const x0=(y/h)%2?-14:0;
      for(let x=x0;x<64;x+=industrial?32:48) {
        const w=industrial?31:47;
        s.rect(x,y,w,h-1,p.md,1,exposed);
        s.rect(x,y,w,2,p.b,1,exposed);
        s.rect(x,y,1,h-1,p.b,1,exposed);
        for(let k=0;k<7;k++) {
          s.rect(x+Math.floor(rnd()*17),y+2+Math.floor(rnd()*(h-4)),3+Math.floor(rnd()*9),1,rnd()>.45?p.b:p.dk,1,exposed);
        }
        for(const i of [4,w-4]) {
          s.px(x+i,y+5,p.lt,1,exposed);
          s.px(x+i+1,y+7,p.dk,1,exposed);
        }
        if(industrial) for(let k=0;k<5;k++) s.rect(x+5+k*4,y+11,2,10,p.dk,1,exposed);
      }
    }
  },'tile');
}

function finial(s,x,y,dir,p) {
  const X=i=>x+dir*i;
  face(s,[X(-20),y+2,X(-15),y-4,x,y-7,X(3),y-18,X(7),y-15,X(9),y-6,X(6),y+4,X(-18),y+9],p.dk,9,metal);
  stroke(s,[X(-18),y+2,X(-3),y-2,X(5),y-8,X(4),y-14],bronze.b,6,9,metal);
  stroke(s,[X(-16),y,X(-2),y-4,X(4),y-9,X(3),y-14],bronze.hi,2,9,metal);
  gem(s,x,y,4,p===clay?gold:jade,10,false);
}

function roofTile(s,x,y,len,p,light,seed) {
  // Curved channel and a glazed roll, with a shadow cast onto the next row.
  s.rect(x,y,10,len,p.md,1);
  s.rect(x,y+1,9,len-3,light?p.b:p.md,1);
  s.rect(x+1,y+1,3,len-2,light?p.lt:p.b,1);
  s.rect(x+4,y+2,1,len-2,p.dk,1);
  s.rect(x+1,y+len-3,7,1,light?p.lt:p.b,1);
  s.rect(x+1,y+len-2,3,2,p.md,1);
  if(seed%7<3) s.rect(x+1,y+2,1,3,light?p.hi:p.lt,1);
}

// Tile rows descend from the single ridge. The upturned corners are part of
// the structure, so they stay aligned on both small and expanded houses.
function hallRoof(type) {
  const p=type==='cellar'?clay:type==='alchemy'?sea:pine;
  const w=336, h=224, mid=w/2;
  const wave=(x,n)=>Math.round(n*Math.pow(Math.min(1,Math.abs(x-mid)/(mid-8)),3));
  return art(w,h,s=>{
    for(let x=10;x<w-10;x++) {
      const y=201-wave(x,23);
      s.rect(x,y-39,1,53,tea.dk,2);
      s.rect(x,y-3,1,9,tea.b,2);
      s.rect(x,y,1,2,timber.hi,2);
      if ((x+1)%20<8) s.rect(x,y+5,1,11,tea.md,2);
    }
    for(let x=20;x<w-18;x+=20) {
      const y=206-wave(x,23);
      box(s,x-3,y,8,7,tea,3,organic,1);
      rivet(s,x,y+2,bronze,3);
    }
    // Far side, centre pitch and both hip planes.
    for(let j=0;j<14;j++) {
      const from=68-Math.round(j*4.36),to=w-from;
      const top=30+12*j;
      const sheen=5+Math.round(18*j/13);
      for (let x=from;x<to;x++) s.rect(x,top-wave(x,sheen),1,15,p.dk,1);
      for(let x=8;x<=w-18;x+=10) {
        if(x<from-1||x+8>to+1) continue;
        const hip=Math.min(x,w-x-10)-from;
        const shine=(j>=3 && (hip>=12 || x<mid)) || (j<3 && x<mid);
        roofTile(s,x,top-wave(x+4,sheen),15,p,shine,((x*7+j*53)>>>1));
      }
      for(const side of [1,-1]) {
        const rx=side===1?from:w-from-2;
        const ry=top-wave(rx,sheen);
        stroke(s,[rx+side*3,ry,rx-side*2,ry+13],p.md,7,4,metal);
        stroke(s,[rx+side*2,ry-1,rx-side*3,ry+12],side>0?p.hi:p.lt,2,4,metal);
        if (j%3===1) rivet(s,rx,ry+5,bronze,4);
      }
    }
    for(let x=9;x<w-9;x++) {
      const y=196-wave(x,23);
      s.rect(x,y,1,8,p.dk,5);
      s.rect(x,y+1,1,2,p.lt,5);
      if(x%10===2||x%10===3) s.rect(x,y+2,1,4,bronze.b,5);
    }
    for(let x=47;x<w-47;x++) {
      const y=34-wave(x,13);
      s.rect(x,y,1,20,p.dk,6);
      s.rect(x,y,1,12,p.b,6);
      s.rect(x,y,1,2,p.hi,6);
      s.rect(x,y+11,1,3,bronze.b,6);
      if (x%12<3) s.rect(x,y+1,1,10,p.lt,6);
      if (x%24<9) s.rect(x,y+13,1,4,p.md,6);
    }
    for (const [x,y,dir] of [[49,32,-1],[w-49,32,1],[11,178,-1],[w-11,178,1]]) finial(s,x,y,dir,p);
    for(const x of [73,w-73]) {
      box(s,x-4,26,9,19,bronze,11,metal,1);
      gem(s,x,34,5,p===clay?gold:jade,12,false);
    }
    // Oval attic vent and a raised eyebrow in the roof, never a UI badge.
    const y=142;
    face(s,[mid-43,y+35,mid,y-24,mid+43,y+35],tea.dk,12,organic);
    face(s,[mid-36,y+32,mid,y-14,mid+34,y+32],tea.b,12,organic);
    stroke(s,[mid-47,y+24,mid-31,y+15,mid,y-24,mid+31,y+15,mid+47,y+24],p.dk,13,13,metal);
    stroke(s,[mid-47,y+21,mid-31,y+12,mid,y-27,mid+31,y+12,mid+47,y+21],p.lt,5,13,metal);
    stroke(s,[mid-48,y+20,mid-32,y+11,mid,y-29,mid+27,y+5],p.hi,2,13,metal);
    box(s,mid-40,y+31,80,6,tea,14);
    for (const [r,c] of [[16,tea.dk],[14,bronze.lt],[12,p.dk],[9,type==='cellar'?gold.b:jade.b]]) s.disc(mid,y+15,r,r,c,15,metal);
    for(let dx=-6;dx<=6;dx+=6) s.rect(mid+dx-1,y+7,2,17,tea.md,15);
    for(let dy of [12,18]) s.rect(mid-10,y+dy,21,2,tea.md,15);
    s.px(mid-4,y+10,gold.hi,15,MAT.SPARKLE);
    gem(s,mid,y-28,6,p===clay?gold:jade,16,false);
    if(type==='alchemy') {
      for (const x of [mid-13,mid+13]) box(s,x-3,19,7,21,bronze,17,metal,1);
      s.disc(mid,28,14,12,bronze.md,18,metal);
      s.disc(mid-2,26,12,10,bronze.lt,18,metal);
      s.disc(mid,12,8,8,bronze.b,18,metal);
      s.disc(mid-2,10,5,5,bronze.hi,18,metal);
      gem(s,mid,27,6,jade,19,false);
    } else {
      box(s,mid-24,34,48,14,tea,18,organic);
      for(const x of [mid-17,mid,mid+17]) gem(s,x,40,5,p===clay?gold:jade,19,false);
    }
  });
}

function factoryRoof() {
  return art(336,224,s=>{
    box(s,9,38,318,179,iron,1,metal,5);
    for(let j=0;j<3;j++) {
      const x=15+102*j;
      box(s,x,42,100,153,iron,2,metal,4);
      for(let i=0;i<8;i++) {
        const ox=x+4+i*11;
        s.rect(ox,45,8,141,iron.md,2,metal);
        s.rect(ox,45,3,141,iron.lt,2,metal);
        s.rect(ox,46,1,138,iron.hi,2,metal);
      }
      for (let y of [58,121]) {
        box(s,x+10,y,78,36,iron,3,metal,3);
        for(let i=0;i<4;i++) {
          const ox=x+14+i*18;
          s.rect(ox,y+5,15,25,sea.md,4,MAT.CRYSTAL);
          s.rect(ox,y+5,15,16,sea.b,4,MAT.CRYSTAL);
          s.rect(ox,y+5,15,4,jade.b,4,MAT.CRYSTAL);
          stroke(s,[ox+2,y+18,ox+12,y+8],sea.hi,2,4,MAT.CRYSTAL);
          s.rect(ox,y+15,15,2,iron.md,4,metal);
        }
      }
      for(let y of [39,101,182]) {
        box(s,x-2,y,102,8,iron,5,metal,2);
        for(let dx of [3,30,65,92]) rivet(s,x+dx,y+3,bronze,5);
      }
      box(s,x+9,196,82,15,ink,6,metal);
      for(let k=0;k<12;k++) s.rect(x+13+k*6,199,3,9,iron.lt,6,metal);
    }
    for(let x of [12,114,216,318]) {
      box(s,x,34,8,162,bronze,7,metal,2);
      for(let y of [48,106,169,191]) box(s,x-2,y,12,6,iron,8,metal,1);
    }
    for(const [x,y] of [[68,16],[266,7]]) {
      box(s,x-23,y+55,46,13,iron,9,metal,2);
      box(s,x-17,y+7,34,51,iron,10,metal,4);
      s.rect(x-12,y+12,5,40,iron.lt,10,metal);
      s.rect(x+8,y+12,8,40,iron.md,10,metal);
      for(const dy of [11,27,49]) box(s,x-18,y+dy,36,7,bronze,11,metal,2);
      for(const [r,c] of [[22,iron.dk],[20,iron.lt],[15,ink.dk],[11,ink.md]]) s.disc(x,y+8,r,Math.round(r*.56),c,12,metal);
      for(let k=-2;k<3;k++) s.rect(x+4*k,y+4,2,8,iron.b,12,metal);
    }
    for(let k=0;k<6;k++) s.rect(132+k*14,201,8,2,gold.lt,14,MAT.SPARKLE);
  });
}

function paperWindow(type) {
  const steel=type==='industry',rim=steel?iron:tea,facing=type==='alchemy'?sea:type==='cellar'?clay:steel?iron:pine;
  const pane=steel?'#529a9f':type==='alchemy'?'#6db8b6':'#f2c377';
  return art(64,82,s=>{
    s.rect(0,19,64,55,rim.dk,1,exposed);
    s.rect(0,32,64,33,rim.b,1,exposed);
    box(s,0,67,64,9,stone,2,0,2);
    box(s,2,61,60,7,rim,3,organic,1);
    for(let x=6;x<60;x+=18) {
      box(s,x,31,17,31,rim,4,steel?metal:organic,1);
      s.rect(x+1,33,14,25,ink.md,5);
      s.rect(x+2,35,12,21,pane,5,MAT.CRYSTAL);
      s.rect(x+2,35,12,4,steel?sea.md:bronze.b,5);
      for(let i=0;i<3;i++) {
        s.rect(x+2,41+i*6,12,1,rim.md,5);
        s.px(x+4,42+i*6,steel?jade.hi:gold.hi,5,glow);
      }
      if(steel) stroke(s,[x+3,51,x+11,43],sea.hi,2,6,MAT.CRYSTAL);
      else {
        s.rect(x+7,34,2,23,rim.md,6);
        s.rect(x+1,49,14,2,rim.md,6);
        s.rect(x+1,55,14,3,rim.b,6);
      }
    }
    for(const x of [2,53]) post(s,x,24,54,7);
    box(s,0,57,64,6,rim,9,steel?metal:organic,1);
    for(const x of [10,29,48]) rivet(s,x+3,60,bronze,10);
    eave(s,0,18,64,facing);
    if(!steel) {
      for(const x of [8,25,42]) {
        const y=27+(x===25?0:2);
        s.rect(x,y,14,10,facing.dk,12);
        s.rect(x+1,y,12,8,facing.b,12);
        s.rect(x+1,y+7,12,1,bronze.lt,12,metal);
        s.rect(x+6,y+2,2,3,bronze.hi,12);
      }
    }
  },'building');
}

function cellarSign(type) {
  return art(48,62,s=>{
    const p=type==='cellar'?clay:type==='alchemy'?sea:iron;
    box(s,3,6,41,6,tea,1);
    for(let x of [11,34]) s.rect(x,9,2,13,bronze.lt,2,metal);
    face(s,[5,19,41,19,41,48,23,54,5,48],bronze.md,3,metal);
    face(s,[6,19,40,19,40,46,23,52,6,46],bronze.hi,3,metal);
    face(s,[8,21,38,21,38,45,23,50,8,45],p.dk,3,organic);
    face(s,[9,22,36,22,36,43,23,48,9,43],p.b,3,organic);
    if(type==='cellar') {
      s.disc(23,37,9,8,bronze.hi,4,organic);
      s.rect(18,27,10,7,bronze.hi,4,organic);
      box(s,15,25,16,4,lacquer,5,organic,1);
      gem(s,23,37,4,clay,5,false);
    } else if(type==='alchemy') {
      s.disc(23,38,9,7,bronze.hi,4,metal);
      s.disc(23,29,5,6,gold.lt,4,metal);
      s.rect(19,33,10,2,bronze.md,4,metal);
      s.rect(21,22,4,4,gold.hi,4,metal);
    } else {
      for(const [x,y] of [[20,23],[20,38],[11,31],[28,31]]) s.rect(x,y,7,7,bronze.lt,4,metal);
      for(const [r,c] of [[9,gold.lt],[6,iron.md],[3,jade.lt]]) s.disc(23,34,r,r,c,4,metal);
    }
    rivet(s,9,9,bronze,6);
    rivet(s,36,9,bronze,6);
    s.rect(22,52,3,6,lacquer.lt,7,organic);
  });
}

// 屋脊上的十二刻铜盘由工位真实进度点亮，盘中留给实际成品。
function workDial(lit) {
  return art(60,64,s=>{
    const full=lit===12, rim=full?gold:bronze;
    face(s,[18,45,41,45,35,52,30,61,24,52],tea.dk,1,organic);
    face(s,[21,47,38,47,30,58],rim.b,1,metal);
    for(const [radius,color] of [[27,tea.dk],[26,rim.md],[25,rim.lt],[24,ink.md],[19,rim.b],[18,ink.dk]]) {
      s.disc(30,29,radius,radius,color,2,metal);
    }
    // 左上沿压出一面斜切高光，右下沿沉入檐影。
    for(let y=3;y<=55;y++) for(let x=4;x<=56;x++) {
      const d=(x-30)**2+(y-29)**2;
      const a=(x-30)*.6+(y-29)*.7;
      if(d<=26*26 && d>=23*23) s.px(x,y,a<-13?rim.hi:a<-4?rim.lt:a<8?rim.b:rim.md,3,metal);
      else if(d<=17*17 && a<-1) s.px(x,y,a<-9?iron.b:iron.md,3,metal);
    }
    stroke(s,[7,23,12,13,19,7,28,4],rim.hi,2,3,metal);
    for(let step=0;step<12;step++) {
      const a=(step/6-.5)*Math.PI;
      const x=Math.round(30+22*Math.cos(a)),y=Math.round(29+22*Math.sin(a));
      const on=step<lit;
      s.disc(x,y,2,2,on?(full?gold.lt:jade.lt):iron.b,4,metal);
      if(on) s.px(x-1,y-1,full?gold.hi:jade.hi,4,MAT.SPARKLE);
    }
    if(full) gem(s,30,54,4,jade,5,false);
  });
}

function chimneySteam(step) {
  return art(48,60,s=>{
    const dx=[0,1,0,-1][step];
    const dy=[-1,0,1,0][step];
    for(const [x,y,w,h] of [[24,49,5,7],[22,41,6,8],[25,33,8,6],[28+dx,25+dy,9,7],[33+dx,13+dy,10,6]]) {
      s.disc(x,y,w,h,iron.lt,2,exposed);
      s.disc(x-1,y-1,w-1,h-1,iron.hi,2,exposed);
      s.rect(x-2,y-3,4,2,'#eee6cb',2,exposed);
    }
    s.rect(40+dx,5+step,3,3,iron.hi,3,exposed);
  });
}

export function registerRoomArt(bank) {
  const b=bank.buildings, p=bank.props ??= {};
  bank.tiles ??= {};
  for(let i=0;i<16;i++) b['wood_wall_joint_'+i+'a']=woodWall(i);
  b.wood_wall=b.wood_wall_joint_0a;
  b.wood_door=latticeDoor(false);
  b.wood_door_open=latticeDoor(true);
  bank.tiles.room_timber=floorboards(false);
  bank.tiles.room_steel=floorboards(true);
  p.room_cellar=hallRoof('cellar');
  p.room_alchemy=hallRoof('alchemy');
  p.room_lodge=hallRoof('lodge');
  p.room_industry=factoryRoof();
  p.room_lifeboat=lifeboat();
  for(let i=0;i<=12;i++) p['room_dial_'+i]=workDial(i);
  for(let i=0;i<4;i++) p['room_steam_'+i]=chimneySteam(i);
  for(const style of ['cellar','alchemy','industry','lodge']) {
    b['room_window_'+style]=paperWindow(style);
    if(style!=='lodge') p['room_sign_'+style]=cellarSign(style);
  }
}

// Preserve the ridge cap, the gable window and both eaves. Extra spans are
// filled from undecorated bands in the original sheet at native texel size.
function strips(size, base, anchors) {
  if (size===base) return [[0,base,0,base]];
  const sections=[];
  let cursor=0,output=0;
  for(const [lo,hi] of anchors) {
    if (lo>cursor) {
      sections.push([cursor,lo-cursor,output,lo-cursor]);
      output+=lo-cursor;
    }
    let left=hi-lo+(size-base)/anchors.length;
    while(left>0) {
      const n=Math.min(hi-lo,left);
      sections.push([lo,n,output,n]);
      output+=n;
      left-=n;
    }
    cursor=hi;
  }
  sections.push([cursor,base-cursor,output,base-cursor]);
  return sections;
}

const cuts=new WeakMap();
function cutRoom(room) {
  let cut=cuts.get(room);
  if(cut) return cut;
  const w=room.width, h=room.height;
  const xs=strips((w+2)*64+16,336,[[80,120],[216,256]]);
  const ys=strips((h+1)*64+32,224,[[57,88]]);
  const shape=[];
  if (room.area!==w*h) {
    // Contour of an L-shaped or shared room. Grow the actual floor cells
    // onto their own beams only. Never cover the empty part of the bounds.
    for(const t of room.tiles) {
      const x=t.x*32, y=t.y*32;
      shape.push([x-16,y-22,64,60]);
    }
  }
  cut={xs,ys,shape,x:(room.minX-1)*32-4,y:(room.minY-1)*32-13};
  cuts.set(room,cut);
  return cut;
}

export function roomCutaway(game,r,world) {
  if(game.showRoomInteriors || game.buildSelection || game.activeZoneTool ||
      game.activeOrderTool || game.zoneDrag || game.boxSelect || game.colonyHud?.state?.logisticsOverlay) return true;
  const near=(x,y)=>x>=r.minX-1 && x<=r.maxX+1 && y>=r.minY-1 && y<=r.maxY+1;
  if(game.hoverTile && near(game.hoverTile.tx,game.hoverTile.ty)) return true;
  const inside=u=>u && !u.dead && !u.away && !u.onExpedition &&
    near(Math.floor(u.x/32),Math.floor(u.y/32));
  if(inside(game.player) || game.multiplayer?.remotePlayers?.some(inside)) return true;
  if(game.getCurrentEnemies?.()?.some(inside) || game.disciples?.some(inside)) return true;
  // An open job or loot on the floor may need a direct click.
  return !!world._roomByTile && !!game.lootDrops?.some(d=>d?.layer==='surface' &&
    !d.settled && !d.visualOnly && world._roomByTile.get?.(Math.floor(d.x/32)+','+Math.floor(d.y/32))===r);
}

export function drawRoomCovers(ctx,props,covered,signals,items,clock=0,still=false) {
  if(!covered?.size) return;
  ctx.save();
  ctx.imageSmoothingEnabled=false;
  for (const room of covered) {
    const key=room.specialty || 'lodge';
    const src=props?.['room_'+key];
    if(!src) continue;
    const {x,y,xs,ys,shape}=cutRoom(room);
    if (shape.length) {
      ctx.save();
      ctx.beginPath();
      for (const [l,t,w,h] of shape) ctx.rect(l,t,w,h);
      ctx.clip();
    }
    for(const [sy,sh,dy,dh] of ys) for(const [sx,sw,dx,dw] of xs) {
      ctx.drawImage(src,sx,sy,sw,sh,x+dx/2,y+dy/2,dw/2,dh/2);
    }
    if (shape.length) ctx.restore();
    const work=signals?.get(room);
    if (!work) continue;
    if (key==='industry' && !shape.length && !still && work.some(v=>v.fire)) {
      for (let i=0;i<2;i++) {
        const puff=props['room_steam_'+((Math.floor(clock*4)+i*2)&3)];
        if (!puff) continue;
        ctx.globalAlpha=.52;
        ctx.drawImage(puff,x+(i?room.width*32+25:22),y+(i?-20:-16),24,30);
        ctx.globalAlpha=1;
      }
    }
    for(const {x:tx,y:ty,item,tick} of work) {
      const dial=props['room_dial_'+tick];
      if (!dial || !item || !items?.[item]) continue;
      const dx=tx*32+1,dy=ty*32-15;
      ctx.drawImage(dial,dx,dy,30,32);
      ctx.drawImage(items[item],dx+7,dy+6,16,16);
    }
  }
  ctx.restore();
}

export function roomWallSkin(world,covered,x,y,base,bank) {
  const index=world._roomByTile;
  if(!(index instanceof Map)) return base;
  const front=index.get(x+','+(y-1));
  if(front?.sheltered) return bank['room_window_'+(front.specialty||'lodge')] || base;
  if(covered?.size) {
    for (let i=x-1;i<=x+1;i++) {
      const rear=index.get(i+','+(y+1));
      if (rear && covered.has(rear) && rear.minY===y+1 && rear.area===rear.width*rear.height) return null;
    }
  }
  const back=index.get(x+','+(y+1));
  return back?.sheltered ? bank['room_window_'+(back.specialty||'lodge')] || base : base;
}

// Extend floorboards to the inside face of the wall, not the edge of the
// navigable tile. Clip all four sides from the actual room, even at recesses.
export function floorJoins(ctx,world,room,floor) {
  const index=world._roomByTile;
  if(!(index instanceof Map)) return;
  for(const t of room.tiles) {
    const x=t.x*32,y=t.y*32;
    const a=index.get((t.x-1)+','+t.y)!==room?16:0;
    const b=index.get((t.x+1)+','+t.y)!==room?16:0;
    const c=index.get(t.x+','+(t.y-1))!==room?6:0;
    const d=index.get(t.x+','+(t.y+1))!==room?14:0;
    if(a) ctx.drawImage(floor,32,0,32,64,x-a,y,a,32);
    if(b) ctx.drawImage(floor,0,0,32,64,x+32,y,b,32);
    for(const dir of [-1,1]) {
      const h=dir<0?c:d;
      if(!h) continue;
      const top=dir<0?y-h:y+32, sy=dir<0?64-2*h:0;
      ctx.drawImage(floor,0,sy,64,2*h,x,top,32,h);
      if(a) ctx.drawImage(floor,32,sy,32,2*h,x-a,top,a,h);
      if(b) ctx.drawImage(floor,0,sy,32,2*h,x+32,top,b,h);
    }
  }
}

export function drawDoorSign(ctx,world,bank,x,y) {
  const room=world._roomByTile?.get?.(x+','+(y-1));
  if (!room?.specialty) return;
  const sign=bank['room_sign_'+room.specialty];
  if (!sign) return;
  ctx.drawImage(sign,x*32+27,y*32-4,24,31);
}
