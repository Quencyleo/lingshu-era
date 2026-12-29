// 药石、茶饮与行囊器具。物品底色和高光均直写像素，亮斑不产生夜间光层。
import { MAT, ramp } from './pixelKernel.js';
import { art, face, stroke, box, gem, organic, metal, ink, bronze, jade, ice, gold, timber, ember, stone } from './pixelCraft.js';

export function apothecaryIcons(kit) {
  const { bulb, leaf, glaze, spot, servingBowl, iron, cobalt, red, peach, mint, copper, orange, cream, berry,
    maize, grape, garlic, frost, spring, petal, earth, indigo, leafGreen } = kit;
  const out = {};

  // 金丹有九个封印和镂空莲托，丹心上的白斑是釉面反射。
  out.pill_nine_turn = s => {
    for(const [x,y] of [[7,25],[25,25],[16,28]]) stroke(s,[16,22,x,y],gold.md,3,1,metal);
    s.disc(16,23,10,4,bronze.dk,1,metal);
    s.disc(16,22,10,4,gold.b,1,metal);
    s.disc(16,21,9,3,berry.md,1,metal);
    bulb(s,16,13,10.8,10.8,orange,2);
    bulb(s,15,12,9.4,9.4,maize,2);
    bulb(s,14,11,5.7,5.7,cream,2);
    stroke(s,[8,14,12,17,19,16,24,11],orange.md,2,3,metal);
    stroke(s,[8,13,12,16,19,15,24,10],maize.hi,1,3,metal);
    for(const [x,y] of [[10,9],[15,7],[20,8],[22,12],[18,15],[13,15],[13,12],[16,10],[18,12]]) {
      s.rect(x-1,y-1,2,2,orange.md,4);
      s.px(x-1,y-1,maize.b,4,MAT.SPARKLE);
    }
    spot(s,10,7,'#fffef1',4);
    for(const x of [4,9,23,28]) leaf(s,16,25,x,x===9||x===23?17:15,2.6,gold,5,x>16?1.6:-1.6);
    gem(s,16,24,3,jade,6,false);
  };
  out.dragon_pill = s => {
    bulb(s,15,17,10,10,indigo,1);
    bulb(s,14,15,8,8,grape,1);
    stroke(s,[8,18,14,11,13,15,19,11,14,20,15,16],petal.lt,1,2);
    spot(s,10,10,ice.hi,3);
    for(const [x,y,tx,ty] of [[12,25,3,25],[20,23,16,29],[24,20,25,26],[24,14,29,19],[20,10,27,7]]) {
      leaf(s,x,y,tx,ty,2.4,gold,3);
    }
    const body=[6,22,11,25,18,24,24,19,23,11,19,8];
    stroke(s,body,mint.dk,6,4,metal);
    stroke(s,[6,21,11,24,18,23,23,18,22,10,19,7],mint.b,4,4,metal);
    stroke(s,[6,20,11,23,18,22,22,18,21,10],mint.lt,1,4,metal);
    for(const [x,y] of [[12,25],[16,24],[20,22],[23,19],[23,15]]) s.line(x-1,y-1,x+1,y,mint.hi,5);
    stroke(s,[17,8,20,4,24,3],gold.lt,2,6,metal);
    stroke(s,[14,8,15,4,18,3],gold.b,2,6,metal);
    face(s,[6,6,11,6,15,4,21,7,21,12,15,9,7,11],mint.b,7);
    face(s,[6,6,11,6,15,4,19,6,14,6,7,8],mint.hi,7);
    s.rect(12,6,4,2,ink.dk,7);
    s.rect(12,6,2,1,maize.hi,7);
    stroke(s,[10,9,5,11,3,15],gold.lt,1,8);
  };
  out.dried_lingzhi = s => {
    for(const [x,y,l] of [[14,9,0],[13,15,-1],[17,19,1]]) {
      stroke(s,[x,y,x+l*2,y+5,x+6,y+7],timber.md,4,1,organic);
      stroke(s,[x-1,y,x+l*2-1,y+5,x+4,y+8],copper.lt,2,1,organic);
      for(const [j,w,p] of [[3,11,timber],[1,11,earth],[-1,10,gold],[-2,8,copper],[-3,5,berry]]) {
        bulb(s,x,y+j,w,w*.44,p,2,0,l);
      }
      stroke(s,[x-7,y,x-2,y-3,x+4,y-3],maize.hi,1,3);
    }
    stroke(s,[23,10,18,14,16,22,12,26],red.md,3,4,organic);
    stroke(s,[22,10,17,14,15,22,12,25],red.lt,1,4,organic);
  };

  function stopper(s,x,p) {
    box(s,x-3,3,7,5,earth,5,organic);
    s.disc(x,3,3,1,earth.lt,5);
    box(s,x-5,6,11,3,p,6,metal,1);
    s.line(x-4,7,x-2,7,p.hi,6);
  }
  out.peach_elixir = s => {
    bulb(s,14,10,6,6,peach,1);
    bulb(s,14,20,10.8,9.1,petal,1,-.05);
    bulb(s,12,17,6,5,peach,2);
    spot(s,9,15,cream.hi);
    stopper(s,14,gold);
    stroke(s,[8,12,13,14,21,12],red.md,3,7,organic);
    stroke(s,[9,11,13,13,21,11,26,17],maize.lt,1,7,metal);
    leaf(s,21,11,28,5,2.8,spring,8,-.7);
    leaf(s,20,11,29,12,2.4,mint,8,-.6);
    stroke(s,[26,17,27,23,25,26],berry.md,3,9,organic);
    s.rect(25,17,3,2,gold.hi,10);
    for(const [x,y] of [[14,17],[18,20],[17,24],[12,24],[10,20]]) bulb(s,x,y,2,2,cream,11);
    bulb(s,14,21,2,2,maize,12);
  };
  out.void_tonic = s => {
    glaze(s,16,6,[4,4,4,3,3,4,5,7,8,9,9,10,10,11,11,12,12,12,12,11,10,9,7,5],ice,1);
    glaze(s,16,13,[4,7,8,8,9,9,10,10,11,11,11,11,10,9,7,5],indigo,2);
    face(s,[7,20,11,17,18,18,24,16,26,22,24,25,12,27],grape.md,3);
    stroke(s,[9,19,14,19,19,17,23,16],frost.b,1,3,MAT.CRYSTAL);
    stroke(s,[7,22,13,23,22,21,26,19],petal.b,1,3,MAT.CRYSTAL);
    for(const [x,y] of [[16,19],[21,23],[12,15]]) gem(s,x,y,1,ice,4,false);
    s.line(9,16,7,20,ice.hi,4,MAT.SPARKLE);
    stopper(s,16,iron);
    stroke(s,[11,11,16,12,22,10,25,13],gold.b,2,7,metal);
    gem(s,25,14,2,grape,8,false);
  };
  out.star_tea = s => {
    s.disc(16,25,12,4,indigo.md,1);
    s.disc(16,24,12,4,ice.hi,1);
    s.disc(16,24,10,3,cobalt.b,1);
    servingBowl(s,indigo,frost);
    stroke(s,[5,18,10,20,18,21,25,19],gold.lt,1,6,metal);
    gem(s,16,23,2,ice,7,false);
    for (const [x,y] of [[8,14],[12,12],[18,15],[22,12]]) s.rect(x,y,2,1,ice.hi,8);
    for (const [x,y] of [[10,4],[17,7],[23,3]]) {
      s.line(x,y-1,x,y+2,frost.b,8);
      s.line(x-1,y,x+1,y,ice.hi,8,MAT.SPARKLE);
    }
    stroke(s,[10,13,16,11,23,13],indigo.b,1,9);
    gem(s,16,12,3,gold,10,false);
  };
  out.pill_sanity = s => {
    glaze(s,14,11,[11,11,11,11,11,11,11,11,11,10,10,9,9,8,7,6,7,7,6],mint,1);
    s.disc(14,11,11,5,garlic.hi,2);
    s.disc(14,11,10,4,spring.md,3);
    s.disc(14,12,9,3,spring.b,3);
    stroke(s,[5,20,10,22,18,22,23,20],mint.hi,1,4);
    stroke(s,[9,25,14,26,19,25],cream.lt,1,4);
    s.rect(6,16,2,3,ice.hi,4,MAT.SPARKLE);
    leaf(s,16,12,26,3,3.6,spring,5,-.6);
    leaf(s,17,13,29,12,2.8,leafGreen,6,-1);
    leaf(s,13,11,9,3,2.1,mint,7,-.2);
    s.line(8,12,12,13,cream.lt,8);
  };
  out.jade_incense = s => {
    for(const [x,y,tip] of [[12,19,6],[18,18,20],[15,18,13]]) {
      s.line(x,y,tip,4,earth.dk,1,organic,3);
      s.line(x-1,y,tip-1,5,earth.b,1);
      s.rect(tip-1,3,3,2,red.b,2);
      s.rect(tip-1,2,2,1,maize.lt,2);
    }
    for (const x of [7,24]) box(s,x,23,3,6,bronze,3,metal,1);
    stroke(s,[8,22,3,19,3,14,8,15,12,20,22,20,26,14,28,14,28,19,23,22],gold.b,3,4,metal);
    glaze(s,16,15,[9,10,10,10,11,11,11,10,10,9,8,7,5],jade,5);
    s.disc(16,16,10,3,bronze.b,6,metal);
    s.disc(16,16,8,2,earth.dk,6);
    s.disc(15,15,6,1,earth.lt,6);
    for(const x of [8,12,20,24]) s.line(x,20,x,23,jade.hi,7);
    gem(s,16,23,3,gold,8,false);
  };
  out.sky_lantern = s => {
    glaze(s,16,3,[7,9,10,11,11,11,11,11,11,11,11,10,10,10,9,9,8,8,8,7,7,7],red,1);
    face(s,[8,6,19,5,18,23,12,23],orange.b,2,organic);
    face(s,[9,6,14,6,14,22,12,22],maize.lt,3);
    for (const [x,tx] of [[7,10],[17,16],[24,22]]) s.line(x,5,tx,23,copper.md,4);
    s.disc(16,5,9,3,peach.b,5);
    s.disc(15,4,8,2,orange.lt,5);
    s.disc(16,23,7,3,gold.md,6,metal);
    s.disc(16,23,6,2,berry.md,6);
    s.line(10,23,16,28,gold.b,7);
    s.line(22,23,16,28,gold.b,7);
    bulb(s,16,24,2,4,maize,8,-.4);
    s.rect(15,28,3,2,red.b,8);
  };

  out.bandage = s => {
    face(s,[7,15,17,15,29,20,28,26,18,28,8,23],iron.md,1,organic);
    face(s,[10,14,20,15,29,19,27,24,18,26,8,22],garlic.lt,1,organic);
    stroke(s,[16,22,23,22,26,20],garlic.md,1,1);
    for (let i=0; i<=9; i++) {
      s.disc(20-i,13+Math.floor(i/2),8,9,iron.md,2,organic);
      s.disc(20-i,12+Math.floor(i/2),8,9,garlic.b,2,organic);
      s.disc(19-i,10+Math.floor(i/2),7,7,garlic.lt,2,organic);
      if(i%3===0) s.line(18-i,4+Math.floor(i/2),23-i,5+Math.floor(i/2),garlic.hi,2);
    }
    s.disc(11,17,9,10,garlic.hi,3);
    s.disc(11,17,8,9,iron.lt,3);
    s.disc(11,17,7,8,garlic.lt,3);
    s.disc(11,17,4,5,iron.b,3);
    s.disc(12,16,3,4,ink.md,3);
    s.line(6,14,9,11,garlic.hi,3);
    stroke(s,[16,6,21,9,23,14,22,19],berry.b,4,4,organic);
    s.rect(17,7,6,2,red.b,4);
    s.rect(20,11,3,4,red.lt,4);
    for(const i of [0,3]) {
      stroke(s,[5+i,20,7+i,23-i,10+i,24-i],iron.lt,1,5);
      s.line(15+i,7,18+i,9,cream.hi,5);
    }
  };
  out.antibiotic = s => {
    box(s,9,5,16,3,iron,1,metal,1);
    glaze(s,17,6,[6,6,6,7,8,9,9,9,9,9,9,9,9,9,9,9,9,9,9,8,7,6],cobalt,2);
    box(s,10,2,14,5,ice,3,metal,1);
    for(const x of [13,16,19,22]) s.line(x,3,x,5,iron.b,3);
    s.rect(9,13,17,10,iron.lt,4);
    s.rect(10,13,13,10,garlic.hi,4);
    s.rect(18,14,3,8,mint.b,5);
    s.rect(16,16,7,3,mint.b,5);
    s.rect(11,9,2,3,ice.hi,5,MAT.SPARKLE);
    for(const [n,color] of [[8,iron.md],[7,ice.lt],[5,ice.hi]]) s.line(6,25,13,20,color,6,organic,n);
    s.line(6,25,9,23,cobalt.b,7,organic,7);
    s.line(5,24,8,22,frost.lt,7,organic,3);
    s.line(6,23,8,22,ice.hi,7,MAT.SPARKLE);
  };
  out.antiseptic_elixir = s => {
    leaf(s,10,21,3,7,4,leafGreen,1,-1);
    leaf(s,14,19,13,3,4.8,spring,1,-1);
    leaf(s,16,18,26,6,4.6,mint,1,-1);
    s.disc(16,23,13,6,copper.dk,2);
    s.disc(16,21,13,6,gold.b,2);
    s.disc(16,21,12,5,cream.hi,2);
    for(const [x,y,r] of [[16,13,6],[10,19,6],[21,20,6]]) {
      bulb(s,x,y,r,r,mint,3);
      bulb(s,x-1,y-1,r-2,r-2,jade,3);
      s.rect(x-1,y-4,2,7,cream.hi,4);
      s.rect(x-3,y-2,6,2,cream.hi,4);
    }
  };
  out.bone_splint = s => {
    for(const [x,y] of [[5,21],[11,24],[17,26]]) {
      stroke(s,[x,y,x+9,y-16],timber.dk,6,1,organic);
      stroke(s,[x,y-1,x+9,y-16],earth.b,5,1,organic);
      s.line(x-1,y-1,x+8,y-16,earth.lt,2);
      s.line(x+2,y-1,x+8,y-11,timber.md,2);
    }
    for(const [x,y] of [[11,7],[6,15]]) {
      stroke(s,[x,y,x+12,y+7],iron.md,5,3);
      stroke(s,[x,y-1,x+12,y+6],garlic.lt,4,3);
      s.line(x,y-2,x+11,y+4,garlic.hi,3);
      box(s,x+5,y+1,5,5,iron,4,metal,1);
      s.rect(x+6,y+2,2,2,gold.lt,4);
    }
  };
  out.ammo = s => {
    for(const [x,y] of [[23,2],[15,4],[7,7]]) {
      face(s,[x,y,x+2,y+3,x+2,y+7,x+3,y+9,x+3,y+21,x-3,y+21,x-3,y+9,x-2,y+7,x-2,y+3],bronze.md,1,metal);
      face(s,[x,y,x+1,y+2,x+1,y+9,x-2,y+9,x-2,y+3],copper.b,2,metal);
      s.line(x-1,y+3,x-1,y+6,copper.hi,2,metal);
      box(s,x-3,y+8,7,13,gold,3,metal,1);
      s.line(x-1,y+10,x-1,y+18,maize.hi,3,metal);
      s.line(x-3,y+18,x+3,y+18,bronze.md,3,metal);
      s.rect(x-3,y+20,7,2,bronze.dk,3,metal);
      s.line(x-3,y+20,x+1,y+20,gold.lt,3,metal);
      gem(s,x,y+13,2,jade,4,false);
    }
  };
  return out;
}

// 双螭抱焰炉。主界面投料时所见丹炉与地表建筑共用，炉火以炭芯明暗表现。
export function makeAlchemyStove(frame = 0) {
  const verdigris = ramp('#377e75',{warm:'#cde5a8',cool:'#10152e',contrast:1.4});
  const copper = ramp('#b86b3d',{warm:'#ffe69c',cool:'#251528',contrast:1.6});
  return art(64,88,s=>{
    const ring=(x,y,rx,ry,p,part)=>{
      s.disc(x,y+2,rx,ry,p.dk,part,metal);
      s.disc(x,y,rx,ry,p.b,part,metal);
      s.disc(x-2,y-1,rx-2,ry-1,p.lt,part,metal);
      s.disc(x,y,rx-3,ry-2,p.md,part,metal);
    };
    const turn=(y,rows,p,part)=>{
      for(let j=0;j<rows.length;j++) {
        const r=rows[j],prev=rows[Math.max(0,j-1)];
        for(let i=-r;i<=r;i++) {
          const q=i/r, value=-q*.7+(r-prev)*.14-(j/rows.length-.3)*.4;
          const c=value>.74?p.hi:value>.33?p.lt:value>-.11?p.b:value>-.5?p.md:p.dk;
          s.px(32+i,y+j,c,part,metal);
        }
      }
    };
    face(s,[3,70,10,64,54,64,61,70,61,80,55,85,9,85,3,80],ink.dk,1,metal);
    face(s,[3,69,10,64,54,64,61,69,61,78,54,82,10,82,3,78],stone.md,1,metal);
    face(s,[3,69,10,63,54,63,61,69,54,76,10,76],stone.b,1,metal);
    stroke(s,[5,69,11,64,44,64],stone.lt,2,1);
    stroke(s,[4,72,11,78,54,78,60,73],bronze.md,2,2,metal);
    s.line(10,77,31,77,bronze.lt,2);
    for(const x of [7,47]) box(s,x,71,10,8,bronze,3,metal);
    ring(32,68,21,7,copper,4);
    s.disc(32,68,16,5,ink.dk,4,metal);
    const phase=frame & 3, dx=[0,-1,0,1][phase], top=[39,40,41,40][phase];
    for (const [x,base] of [[21,6],[27,11],[32,14],[38,8],[43,10]]) {
      const h=base+[0,2,0,-2][(phase+x)&3];
      face(s,[x-4,68,x-3,65,x+1-dx,68-h,x+1,64,x+4,62,x+4,68],ember.md,5);
      face(s,[x-3,69,x,68-h*.6,x+3,69],ember.b,5);
      s.line(x-1,68,x,65,ember.lt,5,MAT.SPARKLE,2);
    }
    s.disc(32,69,9,2,ember.lt,5);
    s.line(27,69,35,69,ember.hi,5,MAT.SPARKLE);
    for(const d of [-1,1]) {
      const a=32+14*d,b=32+17*d,p=d<0?bronze:copper;
      stroke(s,[a,52,b,66,b+d*3,71],p.dk,8,6,metal);
      stroke(s,[a-1,52,b-1,66,b+d*3-1,71],p.b,5,6,metal);
      s.line(a-2,56,b-2,68,p.lt,6,metal);
      box(s,b-4,66,8,4,gold,6,metal,1);
      const path=[32+d*15,30,32+d*23,26,32+d*28,29,32+d*27,39,32+d*18,47];
      stroke(s,path,p.dk,6,7,metal);
      stroke(s,path.map((v,i)=>i%2?v-1:v-1),p.b,4,7,metal);
      stroke(s,path.map((v,i)=>i%2?v-2:v-2),p.lt,1,7,metal);
      stroke(s,[32+d*24,27,32+d*26,20,32+d*22,17],gold.b,3,7,metal);
      s.line(32+d*25,27,32+d*26,22,gold.hi,7,metal);
      gem(s,32+d*26,30,3,jade,8,false);
    }
    turn(26,[13,14,15,16,17,18,19,20,21,21,21,21,22,22,22,22,22,22,22,22,21,21,21,20,20,19,18,17,16,15,13,10,6],verdigris,9);
    ring(32,30,20,6,bronze,10);
    for(const d of [-1,1]) {
      const p=d<0?gold:bronze;
      stroke(s,[32+d*20,38,32+d*18,43,32+d*12,46,32+d*9,44,32+d*11,41,32+d*15,42],p.md,3,11,metal);
      stroke(s,[32+d*20,37,32+d*18,42,32+d*12,45,32+d*9,43,32+d*11,40,32+d*15,41],p.lt,1,11,metal);
      stroke(s,[32+d*19,48,32+d*13,52,32+d*7,52],p.b,2,11,metal);
      gem(s,32+d*15,48,2,copper,11,false);
    }
    ring(32,45,9,9,bronze,12);
    s.disc(32,45,7,7,ink.dk,13,metal);
    // 炉膛内火舌轮转，火光在铜圈下沿反射，鼎身和炉底保持不动。
    face(s,[27,48,27,43+dx,30,46,30+dx,top+2,33+dx,top,33,44,36,42-dx,37,47,34,50,30,50],ember.b,14);
    face(s,[30,48,32+dx,top+4,35,48,33,50,31,50],ember.hi,14,MAT.SPARKLE);
    s.line(29+dx,51,34+dx,51,phase===2?copper.lt:ember.lt,14,metal);
    s.px(36-dx,46+dx,ember.hi,14,MAT.SPARKLE);
    box(s,27,56,11,5,bronze,15,metal);
    gem(s,32,59,4,jade,15,false);
    turn(15,[4,8,11,13,14,15,15,15,16,17,17,18,18,18],verdigris,16);
    for(const d of [-1,1]) {
      for (const i of [5,10]) {
        stroke(s,[32+d*i,18+i*.45,32+d*(i+2),27],d<0?bronze.lt:bronze.md,2,17,metal);
      }
    }
    stroke(s,[14,27,22,30,41,30,50,27],gold.b,3,18,metal);
    s.line(16,26,27,29,gold.hi,18,metal);
    ring(32,16,9,3,bronze,19);
    gem(s,32,10,6,jade,20,false);
    for(const d of [-1,1]) stroke(s,[32+d*7,7,32+d*6,12,32+d*2,15],gold.b,2,21,metal);
    s.rect(29,7,3,2,ice.hi,22,MAT.SPARKLE);
  },'building');
}
