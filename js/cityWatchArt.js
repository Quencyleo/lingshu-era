// 领内公所。屋檐、柜台、巡防车和驻岗人物分层，街巷仍依实格通行。
import { art, box, face, stroke, gem, rivet, bronze, jade, gold, stone, timber, ink, ice, ember, crystal, metal } from './pixelCraft.js';
import { ramp } from './pixelKernel.js';
const flax=ramp('#ddce99',{warm:'#fffbe0',cool:'#30152a'});
const tile=ramp('#397282',{warm:'#d0f9ee',cool:'#151936'});
const plum=ramp('#823f85',{warm:'#ffd8fb',cool:'#211b37'});
const red=ramp('#b2412d',{warm:'#ffdfa1',cool:'#381921'});
const steel=ramp('#475974',{warm:'#d4f1fe',cool:'#101428'});

const liveries={
  qingyun:[tile,bronze,flax], xuantian:[jade,ice,stone],
  mojia:[bronze,steel,crystal], chiyan:[red,steel,ember],
  baigu:[plum,stone,jade], cybertianting:[ice,tile,crystal],
};
function foundation(s,p) {
  s.box25D(10,107,92,12,4,stone,1);
  s.box25D(8,103,96,10,5,p,2);
  s.box25D(32,115,48,7,3,stone,3);
  for(const x of [13,89]) box(s,x,103,9,17,bronze,4,metal);
}
function hood(s,p,edge) {
  face(s,[13,50,20,25,93,25,101,50,94,55,18,55],edge.md,10,metal);
  for(let x=18;x<=82;x+=16) {
    const a=25+Math.round((x-18)*.84);
    face(s,[a,27,a+11,27,x+14,47,x,47],p.b,11,metal);
    stroke(s,[a,28,x+1,44,x+13,44],p.lt,2,11,metal);
    s.rect(x+2,48,10,4,p.lt,12,metal);
  }
  box(s,19,21,76,7,p,13,metal);
  for(const a of [22,78]) box(s,a,17,12,14,edge,14,metal);
}
function bowl(s,x,y,p,k) {
  face(s,[x-12,y-5,x+13,y-5,x+8,y+6,x-8,y+6],p.md,k);
  face(s,[x-11,y-4,x+4,y-4,x+2,y+5,x-8,y+5],p.b,k);
  stroke(s,[x-10,y-1,x+8,y-1],p.lt,2,k);
  s.disc(x,y-5,13,4,p.lt,k+1);
  s.disc(x,y-6,10,3,flax.b,k+1);
  for(const a of [-6,2,6]) s.rect(x+a,y-7,3,2,flax.hi,k+1);
}
function streetStall(s,id,parts) {
  const {eaves,post,lattice,lantern,jar,smoke,cog}=parts;
  const [p,band,signal]=liveries[id];
  const shop=id==='mojia'||id==='chiyan',sky=id==='cybertianting';
  foundation(s,band);
  s.box25D(19,47,74,58,5,shop||sky?steel:timber,5);
  box(s,26,53,60,45,ink,6);
  for(const x of [14,90]) post(s,x,40,65,shop||sky?steel:timber);
  for(const x of [29,63]) lattice(s,x,56,20,22,7,signal);
  if(shop) {
    for(const x of [22,77]) {
      box(s,x,7,14,30,steel,8,metal);
      for(const y of [6,14]) box(s,x-2,y,18,6,bronze,9,metal);
    }
    hood(s,p,band);
    s.box25D(15,86,81,19,6,steel,15);
    for(const x of [21,41,62,79]) rivet(s,x,98,gold,16);
    if(id==='mojia') {
      box(s,21,51,12,36,bronze,17,metal);
      stroke(s,[28,57,41,68,54,58,70,68],gold.b,4,18,metal);
      cog(s,29,62,10,0,steel,19);
      cog(s,52,73,16,1,bronze,23);
      cog(s,79,65,12,0,tile,27);
      box(s,54,94,38,8,tile,31,metal);
      for(let x=58;x<90;x+=6) s.rect(x,96,3,3,ice.lt,31,metal);
    } else {
      for(const x of [22,56]) {
        s.box25D(x,59,31,32,5,bronze,17);
        box(s,x+4,70,23,22,steel,18,metal);
        for(const y of [73,80,87]) s.rect(x+8,y,14,3,ember.lt,19,metal);
        for(const a of [3,13,23]) {
          box(s,x+a,59,6,12,red,20,metal);
          box(s,x+a,55,6,6,gold,21,metal);
        }
      }
      for(const x of [27,51,75]) stroke(s,[x,102,x+12,89],gold.b,5,22);
    }
  } else if(sky) {
    face(s,[7,48,21,14,89,14,105,48,94,53,17,53],steel.md,12,metal);
    face(s,[7,42,21,14,89,14,105,42,92,49,17,49],ice.b,13,metal);
    stroke(s,[10,41,22,16,88,16],ice.hi,3,14,metal);
    stroke(s,[13,43,97,43],jade.lt,4,14,metal);
    gem(s,56,31,16,steel,15,false);
    gem(s,56,31,12,crystal,16,false);
    for(const x of [24,49,74]) {
      box(s,x,57,15,42,tile,17,metal);
      box(s,x+2,61,11,30,ice,18,metal);
      for(const y of [62,77,90]) box(s,x-2,y,19,5,steel,19,metal);
    }
    s.box25D(17,93,78,13,7,steel,20);
    for(const x of [21,46,71]) s.rect(x,100,18,3,ice.lt,21,metal);
  } else {
    eaves(s,7,22,98,25,p,12,band);
    s.box25D(16,83,80,23,5,timber,19);
    for(let x=22;x<94;x+=12) box(s,x,91,10,13,p,20);
    if(id==='baigu') {
      for(const x of [32,52,72]) for(const y of [62,75,88]) {
        box(s,x,y,18,12,plum,21);
        box(s,x+3,y+2,8,6,flax,22);
        rivet(s,x+14,y+5,gold,23);
      }
      jar(s,22,91,13,jade,24);
      for(const a of [-5,0,7]) stroke(s,[22,78,22+a,62],jade.lt,3,25);
    } else {
      jar(s,40,70,16,id==='qingyun'?steel:jade,21);
      if(id==='qingyun') {
        stroke(s,[21,68,17,65,17,72,27,72],bronze.lt,3,22,metal);
        box(s,23,60,35,5,steel,23,metal);
        smoke(s,48,59,0,24);
      } else {
        stroke(s,[28,69,18,58,13,58],jade.lt,6,22);
        stroke(s,[49,63,67,61,68,73,52,78],gold.b,4,22);
        gem(s,40,52,5,gold,23,false);
      }
      bowl(s,65,79,flax,25);
      bowl(s,82,91,ice,27);
    }
    lantern(s,92,67,0,30);
  }
}

function bell(s,x,y,p) {
  const path=[x-21,y-12,x-11,y-20,x+10,y-20,x+21,y-12,x+21,y+10,x+10,y+20,
    x-11,y+20,x-21,y+10,x-21,y-12];
  stroke(s,path,ink.dk,5,31,metal);
  s.disc(x,y,21,20,bronze.b,32,metal);
  s.disc(x,y-1,18,17,gold.b,33,metal);
  s.disc(x,y,13,13,bronze.md,34,metal);
  s.disc(x,y,10,10,p.b,35,metal);
  s.disc(x-2,y-3,6,6,p.lt,35,metal);
  stroke(s,path.slice(0,8),gold.hi,2,36,metal);
  s.rect(x-5,y-7,5,2,p.hi,36,metal);
}
function watchtower(s,id,parts) {
  const [p,trim,symbol]=liveries[id];
  const {eaves,lattice,post,cog,lantern}=parts;
  const forge=id==='mojia'||id==='chiyan',sky=id==='cybertianting',shrine=id==='baigu';
  foundation(s,steel);
  const masonry=forge||sky?steel:shrine?stone:timber;
  for(const x of [23,80]) post(s,x,25,78,masonry);
  for(const side of [-1,1]) {
    const a=56+32*side;
    stroke(s,[a,59,56,97],masonry.md,8,6,metal);
    stroke(s,[a-2,57,55,94],masonry.lt,2,6,metal);
  }
  box(s,13,55,87,11,masonry,7,metal);
  s.box25D(23,32,66,21,6,p,8);
  if(forge) {
    hood(s,p,trim);
    for(const x of [21,77]) {
      box(s,x,7,14,18,steel,14,metal);
      box(s,x-1,5,16,6,p,15,metal);
    }
    if(id==='mojia') {
      cog(s,55,31,15,0,steel,16);
      gem(s,55,31,8,crystal,20,false);
      for(const x of [13,87]) {
        box(s,x,62,12,39,bronze,21,metal);
        box(s,x+3,66,6,29,crystal,22,metal);
        for(const y of [69,78,87]) box(s,x-2,y,16,4,steel,23,metal);
      }
    } else {
      for(const x of [29,66]) {
        box(s,x,8,17,40,ink,15,metal);
        box(s,x+3,9,8,38,steel,16,metal);
        box(s,x-2,6,21,9,steel,17,metal);
        s.rect(x+1,8,15,4,ink.dk,18);
        s.rect(x+1,8,7,2,ember.lt,19);
        box(s,x-3,36,23,8,bronze,20,metal);
      }
      for(const x of [10,80]) {
        box(s,x,78,20,29,steel,21,metal);
        for(const y of [81,90,99]) s.rect(x+3,y,14,3,ember.lt,22,metal);
      }
    }
  } else if(sky) {
    for(const side of [-1,1]) {
      const x=56+side*30;
      face(s,[x-7,96,x-7,47,x,9,x+10,47,x+10,96],p.b,10,metal);
      stroke(s,[x-4,88,x-4,44,x,16],ice.hi,3,11,metal);
      box(s,x-10,39,21,7,tile,12,metal);
      stroke(s,[x+side*5,65,x+side*14,56,x+side*14,36],ice.lt,4,13,metal);
    }
    box(s,20,49,73,13,steel,14,metal);
    s.rect(27,52,58,3,ice.hi,15,metal);
    for(const y of [32,54,79]) gem(s,56,y,13,y===32?crystal:jade,16,false);
    stroke(s,[49,31,56,8,63,31],ice.hi,4,17,metal);
    for(const x of [27,66]) box(s,x,94,19,11,tile,18,metal);
  } else {
    for(const x of [26,63]) lattice(s,x,38,21,14,10,symbol);
    eaves(s,10,17,92,15,p,15,trim);
    if(shrine) {
      for(const x of [12,88]) {
        box(s,x,53,13,54,steel,22);
        for(const y of [57,77,97]) box(s,x-3,y,19,6,stone,23);
        gem(s,x+6,67,8,plum,24,false);
      }
    } else {
      for(const x of [15,95]) {
        lantern(s,x,59,0,22);
        stroke(s,[x,79,x,100],p.b,4,25);
        box(s,x-3,93,7,9,trim,26,metal);
      }
    }
  }
  if(sky) {
    box(s,38,62,37,43,tile,28,metal);
    gem(s,56,81,16,ice,29,false);
    gem(s,56,81,11,crystal,30,false);
  } else {
    for(const x of [42,70]) stroke(s,[x,62,x,72],gold.b,3,30,metal);
    bell(s,56,83,symbol);
    stroke(s,[75,85,93,107],timber.lt,5,37);
    box(s,69,78,13,12,red,38);
  }
  if(shrine) stroke(s,[71,62,78,51,86,51],jade.lt,2,39);
}

function spoke(s,x,y,f) {
  s.disc(x,y,11,11,ink.md,8,metal);
  s.disc(x-1,y-1,9,9,bronze.b,9,metal);
  s.disc(x-1,y-1,7,7,ink.b,10);
  const arms=f?[[5,5],[5,-5]]:[[0,8],[8,0]];
  for(const [dx,dy] of arms) stroke(s,[x-dx,y-dy,x+dx,y+dy],timber.lt,2,11);
  gem(s,x,y,3,gold,12,false);
}
function wagon(s,dir,f) {
  const side=dir==='west'||dir==='east';
  const tip=dir==='west'?5:68, hitch=side?tip:36;
  const roof=side?tile:steel;
  if(side) {
    stroke(s,[hitch,42,36,46],timber.md,7,1);
    stroke(s,[hitch,40,36,44],gold.lt,2,1);
  } else if(dir==='north') {
    for(const x of [25,46]) box(s,x,4,5,23,bronze,1,metal);
  }
  const left=side?dir==='west'?17:12:13;
  box(s,left+1,12,45,39,steel,2);
  for(const u of [left+4,left+24]) box(s,u,18,19,28,timber,3);
  box(s,left-2,40,51,10,bronze,4,metal);
  s.rect(left,47,48,2,steel.md,4,metal);
  for(const x of [left+4,left+35]) box(s,x,15,7,30,gold,5,metal);
  face(s,[left-3,23,left+4,9,left+39,9,left+48,23,left+46,32,left,32],roof.b,6);
  for(const a of [4,19,34]) {
    stroke(s,[left+a+1,11,left+a-3,28],roof.lt,3,6);
    box(s,left+a-4,27,15,5,flax,7);
  }
  if(side) {
    spoke(s,left+8,49,f);
    spoke(s,left+36,49,f);
  } else {
    for(const x of [9,54]) {
      box(s,x,32,10,29,ink,8,metal);
      for(let y=34+f*3;y<=56;y+=6) s.rect(x+1,y,8,3,stone.b,9,metal);
    }
    if(dir==='south') for(const x of [25,46]) box(s,x,44,5,18,timber,10);
  }
  gem(s,left+22,34,7,bronze,13,false);
  gem(s,left+22,34,4,ember,14,false);
}
function sigil(s,dir) {
  const dx=dir==='east'?1:dir==='west'?-1:0;
  const dy=dir==='south'?1:dir==='north'?-1:0;
  for(const n of [-4,4]) {
    const dots=[16+dx*(n-4)+dy*8,17+dy*(n-4)-dx*8,16+dx*(n+3),17+dy*(n+3),
      16+dx*(n-4)-dy*8,17+dy*(n-4)+dx*8];
    stroke(s,dots,steel.dk,6,1);
    stroke(s,dots,gold.b,3,2);
    stroke(s,dots.map(v=>v-1),gold.hi,dy>0?2:1,3);
  }
}
export function registerWatchArt(scene,parts) {
  for(const id of Object.keys(liveries)) {
    scene['siege_hall_'+id+'_1']=art(112,128,s=>streetStall(s,id,parts));
    scene['siege_hall_'+id+'_2']=art(112,128,s=>watchtower(s,id,parts));
  }
  for(const [key,p] of [['glass',jade],['iron',steel]]) {
    scene['siege_'+key]=art(16,16,s=>box(s,2,4,12,9,p,1,metal));
  }
  for(const dir of ['north','south','east','west']) {
    scene['siege_trail_'+dir]=art(32,32,s=>sigil(s,dir));
    for(let f=0;f<2;f++) scene['siege_wagon_'+dir+'_'+f]=art(74,66,s=>wagon(s,dir,f));
  }
}
