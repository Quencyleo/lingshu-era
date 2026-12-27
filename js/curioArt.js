// 古物、晶石与机关器件。所有孔洞、绳结、铆接和切面均按成品轮廓落像素。
import { MAT } from './pixelKernel.js';
import { face, stroke, box, gem, organic, metal, ink, bronze, jade, ice, gold, timber } from './pixelCraft.js';

export function curioIcons(kit) {
  const { bulb, leaf, glaze, spot, crag, wheel, shard, iron, cobalt, red, peach, mint, copper, orange,
    cream, berry, maize, grape, garlic, frost, spring, earth, indigo } = kit;
  const out = {};
  function medal(s,x,y,r,p,part) {
    s.disc(x,y+1,r,r,p.dk,part,metal);
    s.disc(x,y,r,r,p.b,part,metal);
    s.disc(x-1,y-1,r-1,r-1,p.lt,part,metal);
    s.disc(x,y,r-2,r-2,p.md,part,metal);
    s.disc(x+1,y+1,r-3,r-3,p.b,part,metal);
    stroke(s,[x-r+1,y-3,x-4,y-r+2,x,y-r+1],p.hi,1,part,MAT.SPARKLE);
  }
  out.credits=s=>{
    for(const y of [24,20,16,12]) {
      glaze(s,20,y-2,[7,8,8,8,7,6,4],gold,1);
      s.disc(20,y-2,8,3,maize.lt,1,metal);
      s.disc(20,y-2,6,2,copper.b,1,metal);
      s.line(14,y,16,y+1,cream.hi,1);
    }
    medal(s,12,17,10,gold,2);
    gem(s,12,17,5,jade,3,false);
  };
  out.science=s=>{
    for (const f of [-1,1]) {
      const path=[16,11,16+f*7,8,16+f*13,9,16+f*13,25,16+f*7,24,16,27];
      face(s,path,indigo.md,1);
      face(s,path.map((v,i)=>i%2?v-2:v),garlic.b,2);
      face(s,[16,10,16+f*6,6,16+f*11,7,16+f*11,21,16+f*7,20,16,24],cream.lt,2);
      for(const y of [14,17,20]) s.line(16+f*4,y,16+f*9,y-2,earth.b,3);
    }
    s.line(16,14,16,23,timber.md,3);
    gem(s,16,9,6,cobalt,4,false);
    gem(s,16,8,3,ice,5,false);
  };
  out.formation_patch_box=s=>{
    box(s,4,10,24,17,cobalt,1,metal);
    face(s,[4,10,10,5,25,5,28,10],iron.lt,2,metal);
    for(const y of [11,23]) box(s,3,y,26,4,bronze,3,metal,1);
    for(const x of [4,24]) box(s,x,11,4,14,gold,4,metal,1);
    medal(s,16,17,8,gold,5);
    s.disc(16,17,6,6,ink.md,5);
    gem(s,16,17,4,mint,6,false);
    stroke(s,[10,17,16,11,22,17,16,23,10,17],jade.lt,1,7);
  };
  out.mountain_charm=s=>{
    stroke(s,[8,11,6,16,4,22,5,27],red.md,4,1);
    stroke(s,[9,17,13,23,14,28],red.b,3,1);
    face(s,[6,3,24,3,28,25,12,29],earth.md,2,organic);
    face(s,[6,3,22,3,26,24,11,27],maize.lt,2,organic);
    face(s,[6,3,22,3,24,14,8,17],cream.lt,2,organic);
    stroke(s,[10,11,14,10,13,7,18,7,14,13,20,12,17,17,20,20],red.b,2,3);
    s.line(13,21,23,19,berry.b,3);
    s.line(9,4,23,4,copper.md,4);
    gem(s,8,6,2,jade,5,false);
  };
  out.copper_wire=s=>{
    stroke(s,[10,19,18,26,26,24,28,18],copper.md,3,1,metal);
    stroke(s,[10,18,18,25,26,23,28,17],copper.lt,1,1,metal);
    for (let i=0;i<5;i++) {
      const x=19-i*2,y=11+i*2;
      s.disc(x,y,8.8,8.8,copper.dk,2,metal);
      s.disc(x-1,y-1,8,8,copper.b,2,metal);
      s.disc(x,y,6.6,6.6,bronze.md,2,metal);
      stroke(s,[x-7,y-3,x-4,y-7,x,y-8],maize.hi,1,3,MAT.SPARKLE);
    }
    s.disc(11,19,5,5,ink.md,4);
    stroke(s,[8,22,12,23,15,20],copper.lt,1,4);
    stroke(s,[17,23,19,20,21,18,25,17],mint.b,3,5,organic);
  };
  out.vein_microchip=s=>{
    for(const x of [8,13,18,23]) {
      s.rect(x,3,3,26,bronze.b,1,metal);
      s.rect(x,3,2,25,bronze.lt,1,metal);
      s.rect(3,x,26,3,bronze.b,1,metal);
      s.rect(3,x,25,2,bronze.lt,1,metal);
    }
    box(s,5,5,22,22,mint,2,metal);
    box(s,7,7,18,18,ink,3,metal);
    for(const f of [-1,1]) {
      stroke(s,[16+f*8,10,16+f*5,10,16+f*5,15],jade.lt,1,4);
      stroke(s,[16+f*8,21,16+f*5,21,16+f*5,17],jade.b,1,4);
    }
    gem(s,16,16,6,grape,5,false);
    gem(s,15,15,3,frost,6,false);
  };

  // 切割方式决定主轮廓与折射面，不以单纯变色代替矿种差异。
  function facets(s,p,points,cx,cy) {
    const tone=[p.hi,p.lt,p.b,p.md,p.dk];
    const n=points.length/2;
    const table=points.map((a,i)=>Math.round(a*.49+(i%2?cy:cx)*.51));
    for(let k=0;k<n;k++) {
      const i=2*k,j=(i+2)%points.length;
      const band=[points[i],points[i+1],points[j],points[j+1],table[j],table[j+1],table[i],table[i+1]];
      const light=.6*(cx-(points[i]+points[j])*.5)+.7*(cy-(points[i+1]+points[j+1])*.5);
      const shade=light>5?0:light>1?1:light>-2?2:3;
      face(s,band,tone[shade],1,MAT.CRYSTAL);
      face(s,[...band.slice(0,4),table[j],table[j+1]],tone[shade+1],1,MAT.CRYSTAL);
    }
    for(let k=0;k<n;k++) {
      const i=2*k;
      const c=points[i+1]<cy&&points[i]<=cx?p.hi:points[i]<cx?p.b:p.md;
      s.line(points[i],points[i+1],table[i],table[i+1],c,2,MAT.CRYSTAL);
    }
    face(s,table,p.b,2,MAT.CRYSTAL);
    stroke(s,table.slice(6),p.md,1,2,MAT.CRYSTAL);
    s.rect(table[2],table[3]+1,3,2,'#fff9e9',3,MAT.SPARKLE);
    stroke(s,table.slice(0,6),p.hi,1,2,MAT.SPARKLE);
    s.line(cx-3,cy+1,cx,cy-2,p.lt,2,MAT.SPARKLE,2);
  }
  out.gem_amethyst=s=>facets(s,grape,[5,12,11,4,21,4,27,12,23,24,16,29,9,24],15,13);
  out.gem_emerald=s=>facets(s,mint,[6,9,11,3,21,3,26,9,26,23,21,28,11,28,6,23],14,13);
  out.gem_ruby=s=>facets(s,red,[3,13,9,6,16,4,23,5,29,13,25,21,19,26,10,24,5,20],15,13);
  out.gem_aquamarine=s=>{
    shard(s,13,27,7,24,-2,frost,1);
    shard(s,19,29,5,19,5,cobalt,2);
    stroke(s,[13,21,16,17,19,16],ice.hi,1,3,MAT.SPARKLE);
  };
  out.gem_topaz=s=>facets(s,maize,[9,10,16,2,23,9,27,18,23,25,16,29,7,25,5,19],15,15);
  out.gem_diamond=s=>{
    facets(s,ice,[3,13,10,5,22,5,29,13,16,29],15,12);
    face(s,[3,13,16,29,11,13],frost.b,3,MAT.CRYSTAL);
    face(s,[28,13,16,29,21,13],cobalt.b,3,MAT.CRYSTAL);
    face(s,[11,13,21,13,16,28],ice.lt,3,MAT.CRYSTAL);
    s.line(4,13,27,13,ice.hi,3);
    s.line(11,12,16,25,ice.hi,3,MAT.SPARKLE);
  };
  out.artifact_shard=s=>{
    shard(s,15,29,7,27,-5,indigo,1);
    shard(s,20,27,4,19,5,grape,2);
    stroke(s,[7,10,11,14,10,19,17,17,15,24],frost.lt,2,3);
    gem(s,16,17,3,gold,4,false);
  };
  out.relic_ancient_bone=s=>{
    stroke(s,[9,23,22,9],earth.md,9,1,organic);
    stroke(s,[8,22,21,8],cream.b,6,1,organic);
    stroke(s,[7,21,20,7],cream.hi,2,1,organic);
    for(const [x,y] of [[7,20],[12,25],[19,7],[25,11]]) bulb(s,x,y,4.6,4.4,cream,2);
    stroke(s,[13,16,16,16,16,19],earth.md,1,3);
    s.line(18,11,19,12,earth.b,3);
  };
  out.relic_jade_pendant=s=>{
    stroke(s,[10,18,10,24,15,28,21,24,23,28],berry.md,3,1);
    stroke(s,[10,19,10,23,15,27,19,24],red.b,1,1);
    for(let i=0;i<32;i++) {
      const a=.16*Math.PI+i*.057*Math.PI,x=15+Math.cos(a)*8,y=14+Math.sin(a)*8;
      bulb(s,Math.round(x),Math.round(y),4,4,mint,2);
    }
    for (let y=3;y<=25;y++) for (let x=3;x<=27;x++) {
      const r=Math.hypot(x-15,y-14);
      if(r<4.8||r>10.8) continue;
      const l=-.6*(x-15)-.7*(y-14);
      s.px(x,y,l>5?jade.hi:l>1?jade.lt:l>-4?jade.b:mint.md,3,MAT.CRYSTAL);
    }
    gem(s,23,15,3,gold,4,false);
  };
  out.relic_bronze_mirror=s=>{
    medal(s,16,15,13,bronze,1);
    s.disc(16,15,10,10,mint.md,2,metal);
    for(let k=0;k<8;k++) {
      const a=Math.PI*k/4;
      const x=16+Math.round(8*Math.sin(a)),y=15+Math.round(8*Math.cos(a));
      s.line(x-1,y,x+1,y,gold.lt,2);
      s.line(x,y+1,x+1,y+1,gold.b,2);
    }
    s.disc(16,15,6,6,bronze.lt,3,metal);
    bulb(s,16,15,5,5,iron,4);
    spot(s,13,12,ice.hi);
  };
  out.relic_star_compass=s=>{
    medal(s,16,15,12,iron,1);
    s.disc(16,15,10,10,ink.b,2,metal);
    stroke(s,[8,15,16,7,24,15,16,23,8,15],gold.b,1,2);
    face(s,[6,24,13,13,26,5,19,17],red.b,3,metal);
    face(s,[6,24,13,13,26,5,16,15],cream.hi,3,metal);
    gem(s,16,15,3,jade,4,false);
    face(s,[19,24,25,21,27,25,20,29],iron.md,5,metal);
    s.line(19,24,24,22,ice.hi,5);
  };
  out.relic_dynasty_coin=s=>{
    medal(s,15,15,13,copper,1);
    box(s,10,10,11,11,gold,2,metal);
    s.rect(12,12,7,7,ink.md,2,metal);
    s.rect(13,13,6,6,ink.dk,2);
    for (const [x,y] of [[13,6],[21,13],[13,22],[5,13]]) {
      s.line(x,y,x+3,y,copper.hi,3);
      s.line(x+1,y,x+1,y+3,copper.lt,3);
      s.line(x,y+2,x+2,y+2,copper.lt,3);
    }
    s.rect(20,22,3,2,mint.b,4);
    s.rect(22,20,2,2,mint.md,4);
  };
  out.relic_gold_seal=s=>{
    box(s,5,16,22,12,berry,1,organic);
    box(s,5,15,22,10,gold,2,metal);
    face(s,[5,15,10,10,24,10,27,15],maize.lt,2,metal);
    for(const x of [8,13,18,23]) s.line(x,18,x,22,bronze.md,2);
    bulb(s,17,10,7,6,gold,3);
    bulb(s,12,8,5,5,maize,3);
    box(s,6,8,8,4,gold,4,metal,1);
    s.rect(10,6,2,2,ink.md,5);
    gem(s,16,20,3,mint,6,false);
  };
  out.relic_scroll_shard=s=>{
    stroke(s,[9,12,18,9,26,11,24,16,26,22,11,20],red.md,4,1);
    for(const [x,y,h] of [[4,7,18],[9,4,22],[14,8,19],[19,6,16],[24,10,12]]) {
      box(s,x,y,5,h,jade,2,metal,1);
      for(let i=5;i<h-2;i+=4) s.line(x+1,y+i,x+2,y+i-1,mint.dk,3);
      s.rect(x,y+2,5,2,maize.b,3);
    }
    stroke(s,[10,17,14,16,18,11,23,9],cream.hi,1,4);
    s.rect(8,18,3,2,gold.b,4);
  };
  out.relic_ancient_seed_fossil=s=>{
    crag(s,16,15,13,earth,1);
    s.disc(16,16,9,8,timber.dk,2);
    s.disc(16,16,8,7,earth.md,2);
    leaf(s,12,21,17,13,4.2,maize,3);
    leaf(s,16,15,13,10,2.8,cream,4);
    leaf(s,17,15,23,10,2.6,orange,4);
    s.line(10,20,15,15,cream.hi,4);
    stroke(s,[7,22,12,25,17,25],earth.b,2,5);
  };
  out.trapped_cage=s=>{
    box(s,3,11,26,17,timber,1,organic);
    box(s,4,12,24,14,ink,2,metal);
    face(s,[3,11,9,5,23,5,28,11],iron.lt,3,metal);
    for(const x of [3,9,15,21,26]) box(s,x,11,3,16,iron,4,metal,1);
    for(const y of [10,24]) box(s,3,y,26,4,bronze,5,metal,1);
    stroke(s,[12,6,13,3,19,3,20,6],iron.b,2,6,metal);
    box(s,13,15,7,7,gold,7,metal,1);
    s.rect(15,17,2,3,ink.md,7);
  };

  // 战备物资以军需品形制呈现，枪械为缩略图，不接管角色武器画布。
  function armor(s,gear) {
    face(s,[8,7,12,6,16,9,20,6,24,7,27,14,23,16,24,26,16,29,8,26,9,16,5,14],ink.b,1,metal);
    for(const d of [-1,1]) {
      const x=16+d*8,p=d<0?iron:cobalt;
      bulb(s,x,10,5,4,p,2);
      s.line(x-4,12,x+4,12,gold.b,3,metal);
      for(const y of [14,18,22]) {
        const xx=16+d*(y===14?8:7);
        face(s,[16,y-2,xx,y-4,xx,y+1,16,y+4],p.b,4,metal);
        s.line(16,y-1,xx,y-3,d<0?p.hi:p.lt,5);
      }
    }
    stroke(s,[10,6,16,11,22,6],gold.b,2,6,metal);
    gem(s,16,15,3,gear?maize:jade,7,false);
    box(s,9,24,15,3,bronze,8,metal,1);
    if(gear) {
      stroke(s,[6,26,24,7],ink.md,5,9,metal);
      stroke(s,[6,25,24,6],iron.b,3,9,metal);
      s.line(7,23,24,5,ice.hi,9);
      stroke(s,[4,18,13,27],bronze.b,3,10,metal);
      gem(s,8,22,2,red,11,false);
    }
  }
  out.war_gear=s=>armor(s,true);
  out.army_armor=s=>armor(s,false);
  out.army_rifle=s=>{
    stroke(s,[5,24,14,15,25,5],ink.md,5,1,metal);
    stroke(s,[5,23,14,14,25,4],iron.b,3,2,metal);
    stroke(s,[6,26,8,20,12,16],earth.md,5,3,organic);
    s.line(4,24,13,15,earth.lt,3);
    stroke(s,[10,16,14,11,20,9],iron.md,5,4,metal);
    stroke(s,[9,15,15,10,19,8],ice.lt,2,5,metal);
    stroke(s,[15,16,20,21,24,21],cobalt.md,5,6,metal);
    stroke(s,[16,15,21,19,24,19],jade.b,2,7,metal);
    stroke(s,[13,19,15,22],timber.md,4,8);
    s.line(20,5,25,10,iron.b,9,metal,3);
    s.line(22,4,27,9,copper.b,9,metal,3);
    gem(s,16,13,2,jade,10,false);
    s.line(11,9,16,4,ink.b,11,metal,4);
    s.line(10,8,15,3,iron.lt,11,metal,2);
  };
  function cannon(s,x,y) {
    stroke(s,[x,y,x+11,y-8],ink.md,9,2,metal);
    stroke(s,[x-1,y-1,x+10,y-9],iron.b,6,3,metal);
    s.line(x-2,y-3,x+9,y-11,ice.hi,4);
    for(const i of [1,8]) s.line(x-1+i,y-4-i*.65,x+3+i,y+2-i*.65,gold.b,4,metal,2);
    s.disc(x+11,y-8,3,4,iron.lt,5);
    s.disc(x+12,y-8,2,3,ink.md,5);
  }
  out.siege_kit=s=>{
    box(s,4,18,20,7,timber,1,organic);
    cannon(s,11,17);
    wheel(s,11,21,7,bronze,6);
    bulb(s,23,23,5,5,iron,7);
    stroke(s,[24,19,23,16,27,15],copper.b,2,8);
  };
  function crate(s,artillery) {
    box(s,3,13,26,15,earth,1,organic);
    for(const y of [17,21,25]) s.line(4,y,26,y,timber.md,2);
    for(const x of [5,23]) box(s,x,13,4,15,iron,3,metal,1);
    if(artillery) cannon(s,12,14);
    else {
      s.line(6,13,23,9,timber.md,4,organic,9);
      s.line(6,11,23,7,earth.b,4,organic,4);
      s.line(7,9,21,6,cream.b,4);
      box(s,20,4,6,11,iron,5,metal,1);
      face(s,[24,4,29,8,29,10,24,15],iron.b,6,metal);
    }
    box(s,3,14,26,4,bronze,7,metal,1);
    if(artillery) bulb(s,16,21,4,4,ink,8);
    else stroke(s,[13,24,16,19,19,24],ice.lt,2,8,metal);
    for(const x of [6,24]) s.rect(x,15,2,2,cream.hi,9,metal);
  }
  out.siege_ram_crate=s=>crate(s,false);
  out.siege_cannon_crate=s=>crate(s,true);

  function implant(id,p,etch) {
    out['bionic_'+id]=s=>{
      for(const n of [9,14,19]) {
        s.rect(n,3,4,26,bronze.b,1,metal);
        s.rect(n,3,3,25,bronze.lt,1,metal);
        s.rect(3,n,26,4,bronze.b,1,metal);
        s.rect(3,n,25,3,bronze.lt,1,metal);
      }
      face(s,[5,9,9,5,23,5,27,9,27,23,23,27,9,27,5,23],iron.md,2,metal);
      face(s,[5,9,9,5,23,5,26,8,26,22,22,26,9,26,5,22],p.b,2,metal);
      box(s,7,7,18,18,ink,3,metal,1);
      stroke(s,[7,20,7,9,9,7,18,7],p.hi,1,4);
      etch(s,p);
    };
  }
  implant('night_eye',mint,(s,p)=>{
    face(s,[8,16,12,12,16,10,21,12,24,16,21,20,16,22,12,20],ice.lt,5,metal);
    bulb(s,16,16,5,5,p,6);
    s.disc(16,16,2,3,ink.dk,7);
    s.rect(14,13,2,2,ice.hi,8);
  });
  implant('exo_tendon',orange,(s,p)=>{
    stroke(s,[11,11,14,16,11,20],p.b,4,5,metal);
    stroke(s,[20,11,17,16,20,20],p.lt,4,5,metal);
    s.line(10,10,20,10,cream.hi,6,metal,2);
    s.line(10,21,20,21,gold.b,6,metal,2);
    s.rect(14,14,4,4,iron.lt,7);
  });
  implant('em_shield',cobalt,(s,p)=>{
    face(s,[10,12,16,9,22,12,21,18,16,23,11,18],p.lt,5,metal);
    face(s,[16,10,21,12,20,18,16,22],p.md,5,metal);
    stroke(s,[11,12,16,10,21,12],ice.hi,1,6);
    gem(s,16,16,3,frost,7,false);
  });
  implant('stealth_dampener',grape,(s,p)=>{
    face(s,[9,14,12,14,16,10,16,22,12,18,9,18],p.lt,5);
    stroke(s,[18,14,19,16,18,18],p.b,2,6);
    s.line(11,22,22,10,ice.lt,7,metal,2);
  });
  implant('neural_overclock',red,(s,p)=>{
    for(const [x,y] of [[12,13],[19,12],[18,19],[12,18]]) bulb(s,x,y,4.1,3.5,p,5);
    stroke(s,[16,9,14,15,18,16,15,22],maize.lt,2,6);
  });
  implant('dantian_cell',jade,(s,p)=>{
    box(s,11,11,10,11,p,5,metal,1);
    box(s,13,9,6,3,gold,5,metal,1);
    stroke(s,[17,13,14,16,17,16,14,20],cream.hi,2,6);
  });
  implant('nano_hemostat',berry,(s,p)=>{
    s.disc(16,16,7,7,p.b,5);
    s.rect(14,11,4,10,cream.hi,6);
    s.rect(11,14,10,4,cream.hi,6);
  });
  implant('portable_furnace',copper,(s,p)=>{
    face(s,[11,21,9,16,13,17,13,9,17,12,20,16,21,12,22,18,19,22],p.b,5);
    bulb(s,16,18,3,4,maize,6,-.3);
    s.line(11,22,21,22,iron.lt,6);
  });

  function barrel(s,long) {
    stroke(s,[8,23,22,9],ink.b,12,1,metal);
    stroke(s,[7,22,21,8],iron.b,9,2,metal);
    stroke(s,[6,20,19,7],iron.lt,3,3,metal);
    for(const i of [0,4,8,12]) {
      s.line(5+i,20-i,12+i,27-i,long?cobalt.md:ink.b,4,metal,2);
      s.line(5+i,20-i,8+i,23-i,long?frost.lt:iron.b,4);
    }
    s.disc(23,9,6,6,long?copper.b:iron.lt,5,metal);
    s.disc(24,9,4,4,ink.md,5,metal);
    if(long) gem(s,23,9,2,jade,6,false);
  }
  out.mod_silencer=s=>barrel(s,false);
  out.mod_accel_barrel=s=>barrel(s,true);
  out.mod_ext_mag=s=>{
    face(s,[4,10,16,3,24,12,29,23,20,29,13,18],ink.md,1,metal);
    face(s,[4,10,14,5,21,12,26,23,20,27,13,18],iron.b,2,metal);
    for(const x of [9,13]) stroke(s,[x,11,x+6,16,x+12,25],iron.md,3,3,metal);
    s.line(6,12,16,6,bronze.b,4,metal,3);
    s.line(5,10,16,4,maize.lt,4,metal,2);
    stroke(s,[16,25,20,28,28,23],ink.b,3,5,metal);
    for(const [x,y] of [[14,13],[17,17],[20,21]]) s.rect(x,y,3,2,jade.lt,6);
  };
  out.mod_rune_scope=s=>{
    stroke(s,[8,21,22,9],ink.md,10,1,metal);
    stroke(s,[7,20,21,8],iron.b,6,2,metal);
    s.line(5,15,15,25,bronze.b,3,metal,4);
    s.line(12,10,22,20,iron.md,3,metal,4);
    medal(s,21,10,8,gold,4);
    bulb(s,21,10,6,6,mint,5);
    s.line(16,10,26,10,ink.md,6);
    s.line(21,5,21,15,ink.md,6);
    spot(s,18,7,ice.hi,2);
    s.disc(8,21,6,6,iron.b,7);
    bulb(s,8,21,4,4,cobalt,8);
  };
  out.mod_qi_tassel=s=>{
    stroke(s,[14,12,16,6,22,3,26,7,23,12,15,14],red.b,3,1,organic);
    for(const [x,y,p] of [[6,24,berry],[8,27,red],[11,29,orange],[16,28,berry],[19,26,red]]) {
      leaf(s,14,15,x,y,2.9,p,2,1.5);
    }
    medal(s,15,12,6,gold,3);
    gem(s,15,12,4,mint,4,false);
    box(s,10,16,9,4,bronze,5,metal,1);
  };

  out.veh_chassis=s=>{
    for(const x of [4,21]) {
      box(s,x,6,7,21,ink,1,metal);
      for (let y=7;y<26;y+=4) s.rect(x,y,6,2,iron.md,2,metal);
    }
    box(s,8,9,16,16,iron,3,metal);
    box(s,10,11,12,10,ink,4,metal);
    for(const y of [12,17]) s.line(11,y,19,y,iron.b,5,metal,2);
    for(const x of [9,20]) box(s,x,9,3,16,copper,6,metal,1);
    s.line(12,23,19,23,jade.b,7);
  };
  out.veh_armor=s=>{
    for(const y of [12,7]) {
      const p=y===7?iron:ink;
      face(s,[3,y+5,14,y-3,28,y+3,28,y+10,18,y+16,3,y+11],p.dk,1,metal);
      face(s,[3,y+5,14,y-3,28,y+3,18,y+12],p.b,2,metal);
      face(s,[3,y+5,14,y-3,19,y-1,8,y+6],p.lt,2,metal);
      face(s,[3,y+5,18,y+12,18,y+15,3,y+9],p.md,3,metal);
    }
    stroke(s,[11,10,16,7,23,10,18,14,11,10],gold.lt,1,4);
    gem(s,17,10,2,jade,5,false);
  };
  out.veh_turret=s=>{
    s.disc(16,23,13,5,ink.md,1,metal);
    s.disc(16,21,13,5,iron.b,1,metal);
    glaze(s,15,10,[3,6,8,9,10,10,10,10,11,11,11,11,11,9,6],cobalt,2);
    box(s,7,16,8,4,ink,3,metal);
    s.line(8,17,12,17,ice.lt,3);
    stroke(s,[17,14,26,5],ink.md,7,4,metal);
    s.line(16,14,25,5,iron.lt,4,metal,3);
    s.disc(26,5,3,3,iron.b,5,metal);
    s.disc(27,5,2,2,ink.dk,5,metal);
    s.line(9,23,21,23,bronze.b,6,metal,2);
  };
  out.rocket_module=s=>{
    face(s,[11,13,6,19,4,28,12,24,20,24,28,28,26,19,21,13],red.md,1,metal);
    face(s,[11,13,6,19,4,28,12,23],peach.b,1,metal);
    box(s,10,23,13,7,iron,2,metal,2);
    glaze(s,16,3,[1,2,3,4,5,5,6,6,6,6,6,6,6,6,6,6,6,6,6,6,6],ice,3);
    face(s,[11,8,16,2,21,8],red.b,4,metal);
    s.line(13,6,15,4,peach.lt,5);
    s.disc(16,13,4,4,iron.md,5,metal);
    bulb(s,16,13,3,3,cobalt,6);
    box(s,10,20,13,4,copper,7,metal,1);
    s.rect(13,26,6,3,orange.b,8);
  };
  out.ship_hull=s=>{
    face(s,[3,23,6,14,13,11,16,3,20,11,26,13,29,23,21,27,11,27],ink.b,1,metal);
    for (const d of [-1,1]) {
      const x=16+12*d,p=d<0?iron:cobalt;
      face(s,[16,4,16+5*d,10,x,15,x,22,16+4*d,18,16,28],p.b,2,metal);
      stroke(s,[16,5,16+6*d,12,x,15],p.hi,1,3);
      box(s,16+7*d-2,17,5,8,iron,4,metal,1);
      s.rect(16+7*d-1,22,3,3,frost.b,4);
    }
    box(s,13,10,7,16,iron,5,metal);
    gem(s,16,15,3,mint,6,false);
  };
  out.warp_engine=s=>{
    wheel(s,16,16,13,iron,1);
    s.disc(16,16,10,10,ink.md,2,metal);
    for(let i=0;i<6;i++) {
      const a=i*Math.PI/3,x=Math.round(16+Math.cos(a)*9),y=Math.round(16+Math.sin(a)*9);
      bulb(s,x,y,3,3,grape,3);
    }
    bulb(s,16,16,6,6,indigo,4);
    gem(s,16,15,4,frost,5,false);
    s.line(10,10,16,8,ice.hi,6);
  };
  out.orbital_lance=s=>{
    face(s,[4,17,10,13,23,6,28,16,18,25,11,25],indigo.md,1,metal);
    stroke(s,[6,26,15,17,26,5],iron.md,5,2,metal);
    stroke(s,[5,25,14,16,25,4],ice.lt,3,3,metal);
    for(const n of [0,5]) {
      const y=14+n,x=8-n;
      stroke(s,[x,y,x+3,y-4,x+12,y+6,x+9,y+8],gold.b,3,4,metal);
      s.line(x+2,y-4,x+5,y-1,cream.hi,5);
    }
    gem(s,16,15,4,jade,6,false);
  };
  out.bio_dome=s=>{
    box(s,4,20,24,7,iron,1,metal);
    bulb(s,16,15,12,12,frost,2);
    s.disc(16,20,11,5,mint.md,3);
    bulb(s,16,20,10,4,mint,3);
    stroke(s,[16,22,16,14,12,11],earth.md,2,4);
    leaf(s,16,17,22,9,3.7,spring,5,-.7);
    leaf(s,15,16,8,11,2.7,mint,5,.8);
    stroke(s,[6,21,12,23,19,23,26,21],iron.lt,2,6,metal);
    for(const x of [10,15,20]) s.rect(x,24,2,2,cream.hi,6);
    stroke(s,[7,12,9,8,13,6],ice.hi,2,7,MAT.SPARKLE);
  };
  return out;
}
