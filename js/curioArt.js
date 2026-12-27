// 古物、晶石与机关器件。所有孔洞、绳结、铆接和切面均按成品轮廓落像素。
import { MAT } from './pixelKernel.js';
import { face, stroke, box, gem, rivet, organic, metal, ink, bronze, jade, ice, gold, timber } from './pixelCraft.js';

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
  return out;
}
