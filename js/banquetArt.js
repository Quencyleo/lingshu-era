// 鱼货与仙膳。鱼鳞贴合弯曲的躯干，菜品用真实食材的色阶绘制。
import { MAT } from './pixelKernel.js';
import { face, stroke, box, gem, organic, metal, ink, bronze, ice, gold, timber } from './pixelCraft.js';

export function banquetIcons(kit) {
  const { bulb, leaf, glaze, spot, servingBowl, iron, cobalt, red, peach, mint, copper, orange, cream, berry,
    maize, grape, garlic, frost, spring, petal, earth, indigo, leafGreen, plum } = kit;
  const out = {};

  function eye(s,x,y) {
    s.disc(x,y,2.2,2.2,cream.hi,6);
    s.disc(x,y,1.75,1.75,ink.dk,6);
    s.px(x-1,y-1,ice.hi,6,MAT.SPARKLE);
  }
  // 吻端到尾柄的中线与背腹独立采样。宽身鲤、流线型海鱼、带甲鲟形态各异。
  function fish(id,p,fin,depth,bend,drop,start,cap,style) {
    out[id] = s => {
      const length=24-start;
      const mid=t=>17+drop*(t-.5)-Math.sin(t*Math.PI)*bend;
      const tip=Math.round(mid(1)), fork=style==='fork'||style==='swift';
      const tail=style==='cloud'?10:fork?9:6;
      face(s,[20,tip,29,tip-tail,28,tip-(fork?5:2),26,tip,29,tip+tail,21,tip+2],fin.md,1,organic);
      face(s,[21,tip,29,tip-tail,26,tip,28,tip+tail],fin.b,1,organic);
      s.line(22,tip,28,tip-tail+1,fin.lt,1,organic);
      s.line(23,tip+1,27,tip+tail-2,fin.lt,1,organic);
      const y=Math.round(mid(.45)-depth*.75);
      if(style==='cloud') {
        for (const x of [10,13,16,19]) leaf(s,x,y+3,x+6,y-1,2.2,fin,1,-1.3);
        leaf(s,14,19,26,27,3,fin,1,1.5);
      } else {
        face(s,[10,y+1,14,y-cap,15,y-cap+1,20,y+4],fin.md,1,organic);
        stroke(s,[10,y+1,14,y-cap,15,y-cap+2],fin.lt,1,1,organic);
        if(style==='spine'||style==='swift') {
          for(const x of [14,16,18]) s.line(x,y-cap+2,x+1,y+4,fin.b,1,organic,2);
        }
      }
      leaf(s,13,18,18,Math.round(mid(.55)+depth+2),2.3,fin,1);
      for(let x=start;x<=24;x++) {
        const t=(x-start)/length;
        const reach=1.25+(depth-1)*Math.pow(Math.sin(t*Math.PI),.64)*(1.27-.65*t);
        const cy=mid(t), up=cy-reach, bottom=cy+reach;
        for(let yy=Math.ceil(up);yy<=bottom;yy++) {
          const v=(yy-cy)/reach;
          let c=v<-.73?p.lt:v<-.46&&t<.66?p.hi:v<-.15?p.lt:v<.20?p.b:v<.52?p.md:v<.78?iron.b:iron.md;
          if (v<-.55 && t>.55) c=p.dk;
          if ((style==='swift'||style==='fork') && v<-.32 && t>.48) c=p.md;
          if (style==='spots' && x%4===0 && v>-.72&&v<.19) c=orange.b;
          if (style==='spine' && (x-1)%4<2 && v>-.68&&v<.22) c=p.md;
          if (style==='salmon' && v>-.21&&v<.39) c=peach.md;
          if (t>.25&&t<.79&&v>-.56&&v<.48&&(x+yy*2)%5===0&&yy%2===0) c=p.hi;
          s.px(x,yy,c,2,organic);
        }
      }
      const cheek=Math.round(mid(.29)), jaw=Math.round(mid(.08));
      stroke(s,[start+6,cheek-2,start+7,cheek+2,start+5,cheek+4],p.md,1,3,organic);
      s.line(start,jaw+1,start+2,jaw+2,ink.md,3,organic);
      leaf(s,start+7,cheek+1,start+13,cheek+Math.floor(depth*.7),2.1,fin,4,-.7);
      eye(s,start+3,jaw-2);
      s.line(start+5,cheek-4,start+8,cheek-4,p.hi,3,MAT.SPARKLE);
      if(style==='whisker') stroke(s,[8,15,12,13,16,12],iron.lt,2,4);
      if(style==='armor') {
        face(s,[23,tip-1,29,tip-6,27,tip,29,tip+6,23,tip+2],cobalt.b,2,organic);
        s.line(23,tip,28,tip-4,cobalt.lt,2,organic);
        s.line(23,tip+1,28,tip+4,cobalt.md,2,organic);
      }
      if(style==='armor') {
        for(let i=0;i<4;i++) {
          const a=9+4*i, b=Math.round(mid(.3+i*.15)-4+i*.65);
          face(s,[a-2,b+2,a-1,b-2,a+2,b-1,a+2,b+2],ice.b,5);
          s.rect(a-1,b-1,2,3,ice.hi,5);
          s.line(a+1,b,a+2,b+1,cobalt.md,5);
        }
      } else if(style==='swift') {
        stroke(s,[3,17,start+2,jaw-1],iron.b,3,5,organic);
        s.line(2,16,start+1,jaw-2,ice.hi,5);
      } else if(style==='cloud'||style==='whisker') {
        stroke(s,[start+2,jaw+1,4,jaw+5,5,jaw+8,10,jaw+9],fin.lt,1,5,organic);
        stroke(s,[start,jaw+1,3,jaw+2,3,jaw+6],fin.lt,1,5,organic);
        if(style==='cloud') {
          stroke(s,[start+3,jaw-4,8,6,11,4],gold.b,2,5,metal);
          stroke(s,[10,11,14,6,18,4],gold.lt,2,5,metal);
        }
      }
    };
  }
  fish('fish_crucian',iron,iron,7,.3,-6,3,3,'round');
  fish('fish_bass',mint,cobalt,6,2,5,3,5,'spine');
  fish('fish_carp',maize,orange,8,2,-3,3,4,'spots');
  fish('fish_salmon',red,copper,6,1,-5,3,3,'salmon');
  fish('fish_sturgeon',cobalt,cobalt,5,1,-4,2,3,'armor');
  fish('fish_catfish',indigo,ink,6,1,-2,5,2,'whisker');
  fish('fish_tuna',cobalt,iron,7,.5,-4,3,5,'fork');
  fish('fish_swordfish',indigo,cobalt,4,1,-3,9,8,'swift');
  fish('fish',cream,red,6,3,-7,3,4,'spots');
  fish('dragon_koi',orange,maize,7,1,-4,4,3,'cloud');
  fish('fish_legend_dragon',frost,grape,6,1,4,4,3,'cloud');

  out.fish_puffer = s => {
    leaf(s,22,16,29,10,2.6,maize,1);
    leaf(s,22,16,29,21,2.4,maize,1);
    for(let k=0;k<15;k++) {
      const a=k*Math.PI*2/15;
      leaf(s,15,16,Math.round(15+13*Math.cos(a)),Math.round(16+13*Math.sin(a)),2.2,earth,1);
    }
    bulb(s,15,16,11,11,maize,2);
    bulb(s,14,20,10,7,cream,3);
    leaf(s,17,17,24,15,2.6,orange,4);
    bulb(s,5,17,2,2,peach,4);
    for(const [x,y] of [[12,8],[17,9],[15,12],[20,12]]) s.rect(x,y,2,2,earth.md,4);
    eye(s,9,13);
  };
  out.fish_eel = s => {
    const spine=[6,21,9,24,17,23,21,18,17,14,10,14,8,10,12,7,21,7,26,10];
    stroke(s,spine,ink.md,6,1,organic);
    stroke(s,spine,indigo.b,4,1,organic);
    stroke(s,[6,20,10,22,17,21,19,17],maize.b,1,1,organic);
    stroke(s,[18,12,11,12,8,9,12,5,20,5],frost.lt,2,1,organic);
    bulb(s,8,23,6,4,indigo,2);
    s.line(4,25,9,26,maize.b,3,organic);
    face(s,[24,8,29,10,27,17,25,13],maize.b,3);
    eye(s,6,22);
  };
  function claw(s,x,y,f,p) {
    bulb(s,x,y,3.2,4,p,2,-.18,f);
    face(s,[x-3*f,y,x-f,y-6,x+f,y-6,x,y-1],p.lt,3);
    face(s,[x,y-1,x+3*f,y-5,x+3*f,y],p.b,3);
    s.line(x-f,y-1,x+f,y-4,p.md,4);
  }
  out.fish_crab = s => {
    for (const f of [-1,1]) {
      for(const n of [0,3,6]) {
        const l=[16+6*f,16+n,16+(11-n*.5)*f,16+n,16+(13-n*.5)*f,20+n];
        stroke(s,l,red.md,2,1,organic);
        s.line(l[0],l[1]-1,l[2],l[3]-1,orange.b,1);
      }
      stroke(s,[16+5*f,16,16+10*f,13,16+10*f,10],red.b,3,1,organic);
      claw(s,16+10*f,10,f,orange);
    }
    bulb(s,16,18,9,7,red,4,.1);
    bulb(s,15,17,7,4,orange,4);
    eye(s,12,13);eye(s,20,13);
    spot(s,14,16,maize.lt);
  };
  function shrimp(s,big) {
    const p=big?red:peach;
    if(big) {
      stroke(s,[9,15,6,12,6,9,15,16,23,11,24,10],red.b,3,1);
      claw(s,6,9,-1,red);
      claw(s,24,9,1,red);
      leaf(s,20,22,29,24,3.4,copper,3);
      leaf(s,20,22,25,29,3.5,copper,3);
    } else {
      stroke(s,[12,11,6,9,4,6,7,4,16,5],peach.lt,1,2);
      stroke(s,[9,14,4,16,2,20],orange.b,1,2);
      leaf(s,13,24,5,20,2.4,peach,3);
      leaf(s,13,24,4,27,2.4,copper,3);
    }
    const ring=big?[[21,22],[20,20],[18,18],[17,16]]:[[13,25],[17,24],[21,23],[24,21],[24,17],[22,14],[19,12]];
    for(const [x,y] of ring) {
      bulb(s,x,y,big?5:3.7,big?4:3.3,p,4);
      s.line(x-2,y-1,x,y-2,cream.b,4);
    }
    for(const x of [10,13,16]) stroke(s,[x,15,x+1,18,x-1,20],copper.b,1,4,organic);
    bulb(s,13,big?14:12,7,5,p,5);
    if(big) {
      stroke(s,[12,14,10,8,14,4,17,4],red.lt,1,6);
      stroke(s,[13,13,17,8,18,3],peach.lt,1,6);
    }
    eye(s,10,big?14:12);
  }
  out.fish_lobster=s=>shrimp(s,true);
  out.fish_shrimp=s=>shrimp(s,false);
  out.fish_clam=s=>{
    bulb(s,18,12,10,9,plum,1,-.12);
    bulb(s,18,12,8,7,petal,1);
    for(const x of [12,16,19,23]) s.line(16,18,x,7,cream.lt,2);
    bulb(s,14,22,12,6,plum,3);
    s.disc(14,20,12,5,garlic.b,4);
    s.disc(14,20,10,4,grape.md,4);
    s.disc(13,21,9,3,petal.b,4);
    bulb(s,14,17,5,5,ice,5);
    spot(s,12,14,ice.hi,2);
    s.line(7,24,14,25,cream.lt,6);
  };
  out.fish_sea_cucumber=s=>{
    for(const [x,y] of [[9,21],[13,18],[17,15],[22,13]]) bulb(s,x,y,6.8,7.1,ink,1);
    for(const [x,y] of [[4,18],[8,16],[12,12],[16,10],[20,9],[24,11],[25,16],[20,19],[15,21],[9,23]]) {
      face(s,[x-1,y+2,x,y-4,x+3,y+1],grape.md,2);
      s.line(x,y-3,x,y,petal.b,2);
    }
    stroke(s,[9,25,16,22,23,18],grape.b,1,3);
    s.line(12,16,18,13,grape.lt,3);
  };

  function platter(s,p=ice) {
    s.disc(16,21,13,6,p.md,1);
    s.disc(16,19,13,6,p.b,1);
    s.disc(16,18,13,6,p.hi,1);
    s.disc(16,18,11,5,p.md,2);
    s.disc(16,19,10,4,p.lt,2);
    s.line(9,23,14,24,p.hi,2);
  }
  function steam(s,x=10) {
    for(const [a,b] of [[x,9],[x+6,7]]) {
      stroke(s,[a,b,a-1,b-2,a+1,b-4],garlic.hi,2,1,organic);
    }
  }
  function crumbs(s,p=cream) {
    for(const [x,y] of [[9,14],[12,10],[16,11],[21,12],[23,15],[14,16],[18,14]]) {
      s.line(x-1,y,x,y-1,p.hi,7);
      s.px(x,y+1,p.md,7);
    }
  }
  out.spirit_jerky=s=>{
    for(const [x,y] of [[8,13],[13,17],[18,22]]) {
      face(s,[x-5,y+4,x+4,y-10,x+10,y-8,x+3,y+6,x-3,y+7],berry.dk,1,organic);
      face(s,[x-5,y+2,x+4,y-10,x+10,y-8,x+3,y+4,x-3,y+6],copper.md,1,organic);
      stroke(s,[x-4,y+3,x+4,y-9,x+8,y-8],orange.lt,1,2,organic);
      s.line(x,y+2,x+6,y-7,peach.b,2);
      s.line(x+1,y+4,x+7,y-5,red.md,2);
    }
    stroke(s,[9,10,23,20,22,22],gold.md,4,3,organic);
    stroke(s,[10,9,23,19],maize.lt,2,3,organic);
    leaf(s,21,17,28,6,2.3,spring,4);
  };
  out.star_cake=s=>{
    platter(s,mint);
    for (const [x,y] of [[15,10],[21,17],[10,18]]) {
      bulb(s,x,y,7,6.8,cream,3,-.1);
      bulb(s,x+1,y-3,6,4,peach,3,-.2);
      stroke(s,[x+1,y-7,x+3,y-4,x+2,y],berry.md,1,3);
      s.rect(x-3,y-5,3,2,cream.hi,3);
      leaf(s,x+3,y+4,x+7,y-2,2.5,leafGreen,4,.6);
    }
  };
  out.quantum_stew=s=>{
    steam(s,13);
    servingBowl(s,grape,indigo,13);
    for(const [x,y,p] of [[8,12,petal],[19,10,mint],[14,15,grape]]) {
      bulb(s,x,y,2,3,cream,5);
      bulb(s,x,y-3,4,3,p,6,.2);
      spot(s,x-2,y-4,ice.hi,2);
    }
    gem(s,22,15,2,maize,7,false);
    gem(s,11,15,1,ice,7,false);
    s.line(13,23,19,23,gold.b,8);
  };
  out.cyber_noodles=s=>{
    glaze(s,15,12,[12,12,12,12,12,11,11,11,11,10,10,10,10,9,9,9,9,8],red,1);
    s.disc(15,12,12,5,cream.hi,2);
    s.disc(15,12,11,4,copper.md,2);
    for (const y of [19,24]) stroke(s,[6,y,11,y+2,20,y+2,25,y],maize.lt,1,3);
    stroke(s,[8,23,13,20,17,23,22,20],cream.hi,2,3);
    for(const [x,y] of [[7,13],[13,14],[19,12]]) stroke(s,[x,y,x+2,y-3,x+4,y,x+5,y-2],maize.lt,2,4);
    for(const y of [4,7]) stroke(s,[11,y+2,20,y,28,y-1],timber.b,2,5);
    for(const x of [12,15,18]) stroke(s,[x+1,13,x,8,x+1,6],maize.b,2,6);
    s.line(11,5,18,4,maize.hi,6);
    leaf(s,8,12,5,6,2,leafGreen,6);
  };
  out.iced_americano_qi=s=>{
    glaze(s,15,7,[10,10,10,10,10,9,9,9,9,9,9,9,9,8,8,8,8,8,8,8,8,8,7],ice,1);
    glaze(s,15,10,[9,9,8,8,8,8,8,8,8,7,7,7,7,7,7,7,7,7,6],timber,2);
    s.disc(15,9,11,5,ice.hi,3);
    s.disc(15,9,10,4,earth.b,4);
    s.disc(15,9,9,3,timber.md,4);
    stroke(s,[18,9,21,3,26,3],mint.b,2,5);
    for(const [x,y] of [[8,7],[12,9],[18,12],[10,15]]) {
      box(s,x,y,5,4,ice,6,0,1);
      s.line(x+1,y+1,x+3,y+1,frost.lt,6);
    }
    s.line(7,13,9,25,ice.hi,7,MAT.SPARKLE);
    s.line(10,25,18,25,earth.b,7);
  };
  out.festival_cake=s=>{
    platter(s,grape);
    s.disc(16,15,11,9,earth.md,3);
    for(let i=0;i<12;i++) {
      const a=i*Math.PI/6, x=16+Math.round(9*Math.cos(a)), y=13+Math.round(7*Math.sin(a));
      bulb(s,x,y+2,3.3,5,earth,4);
      bulb(s,x,y-1,3.3,3,maize,4);
    }
    s.disc(16,12,10,7,orange.md,5);
    s.disc(16,11,9,6,maize.b,5);
    for(const [x,y] of [[16,6],[10,11],[22,11],[16,16]]) leaf(s,16,11,x,y,2,orange,6);
    bulb(s,16,11,3,2,red,7);
    spot(s,11,7,cream.hi,2);
  };
  out.fortress_ale=s=>{
    stroke(s,[20,11,26,11,28,15,26,21,21,24],bronze.md,3,1,metal);
    stroke(s,[20,10,26,10,28,14],gold.lt,1,1,metal);
    glaze(s,13,7,[9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,9,8,6],earth,2);
    for(const x of [7,12,17]) s.line(x,13,x,25,earth.md,3);
    for(const y of [11,23]) {
      stroke(s,[5,y,10,y+2,16,y+2,21,y],iron.md,3,4,metal);
      s.line(7,y,13,y+1,ice.hi,4);
    }
    for(const [x,y,r] of [[8,8,5],[13,7,5],[19,9,4],[8,12,3],[17,11,3],[7,15,2]]) bulb(s,x,y,r,r,cream,5);
    s.rect(13,17,2,3,maize.lt,6);
  };
  out.dish_fried_egg=s=>{
    platter(s,cobalt);
    for(const [x,y,w] of [[9,16,6],[13,12,6],[21,13,7],[18,17,6],[11,19,5]]) {
      bulb(s,x,y,w,w*.7,cream,3);
      s.disc(x,y-1,w-1,w*.62,garlic.hi,3);
    }
    bulb(s,16,13,6,5,orange,4);
    bulb(s,15,12,5,4,maize,5);
    spot(s,13,10,maize.hi);
    for(const [x,y] of [[6,13],[10,17],[14,19],[22,10],[23,16]]) s.line(x,y,x+1,y-1,mint.md,6,organic,2);
  };
  out.dish_cheese_potato=s=>{
    platter(s,iron);
    bulb(s,15,16,12,8,earth,3,-.2,-2);
    bulb(s,15,13,11,6,maize,4,-.1,-2);
    stroke(s,[6,13,8,15,9,19,11,15,15,17,19,15,22,17,25,13],maize.lt,3,4);
    for(const [x,y] of [[8,13],[16,11],[20,14],[23,10]]) s.rect(x,y,3,2,orange.md,5);
    leaf(s,15,11,9,5,2.4,leafGreen,6);
    leaf(s,14,11,21,4,3,spring,6);
  };
  out.dish_berry_cake=s=>{
    platter(s,petal);
    for (const y of [19,15,11]) {
      s.disc(15,y,11,5,earth.md,2);
      s.disc(15,y-2,11,5,cream.b,3);
      s.disc(15,y-3,10,4,earth.b,3);
      s.line(7,y,11,y+2,cream.hi,4);
    }
    stroke(s,[11,8,18,12,20,16,22,13],orange.md,2,4);
    for(const [x,y] of [[11,7],[19,6],[12,12]]) {
      bulb(s,x,y,4,4,red,5,.23);
      s.rect(x-2,y-1,2,1,cream.lt,6);
      s.rect(x-1,y-4,3,2,mint.b,6);
    }
  };

  out.dish_veggie_soup=s=>{
    steam(s);
    servingBowl(s,garlic,orange,13);
    bulb(s,10,15,4,3,red,6);
    for(const [x,y] of [[17,13],[23,15]]) box(s,x-2,y-3,6,5,cream,6,organic,1);
    leaf(s,15,15,10,6,2.6,spring,6);
    leaf(s,15,15,19,6,2.4,mint,6);
    stroke(s,[10,22,15,23,21,22],mint.b,1,6);
  };
  out.dish_pumpkin_stew=s=>{
    steam(s,14);
    bulb(s,16,18,13,10,orange,2,0,0,9);
    s.disc(16,14,12,6,maize.hi,3);
    s.disc(16,14,11,5,orange.md,4);
    s.disc(16,15,10,4,maize.b,4);
    stroke(s,[18,12,13,12,10,15,14,17,20,16,18,14,15,14],cream.hi,1,5);
    leaf(s,20,12,24,5,2.5,spring,6);
    s.rect(7,19,2,3,maize.lt,6);
  };
  out.dish_glazed_yam=s=>{
    leaf(s,21,22,5,24,5,mint,1);
    leaf(s,21,23,29,9,4,leafGreen,1);
    for(const [x,y] of [[19,13],[12,19]]) {
      bulb(s,x,y,7,10,plum,2,.04,-3);
      bulb(s,x-1,y-1,6.1,9,berry,3,.08,-3);
      bulb(s,x-2,y-1,4.7,7.1,orange,3,.07,-3);
      stroke(s,[x+1,y-6,x-2,y-4,x+1,y-2,x-4,y,x-2,y+2,x-4,y+4],maize.lt,2,4);
      spot(s,x-1,y-6,cream.hi,2);
    }
  };
  out.dish_steamed_fish=s=>{
    platter(s,mint);
    steam(s,13);
    for(const x of [9,14,19]) s.line(x,19,x+5,10,maize.b,3,organic,3);
    face(s,[18,13,26,8,25,13,28,16,20,16],iron.b,4);
    bulb(s,14,15,10,5,iron,4);
    bulb(s,15,14,8,4,cream,5);
    for(const x of [11,15,19]) {
      s.line(x,15,x+2,12,earth.b,5);
      s.line(x,14,x+1,11,cream.hi,5);
    }
    eye(s,7,15);
    leaf(s,11,13,16,7,1.5,spring,6);
    s.line(16,13,20,10,red.b,6);
  };
  out.dish_truffle_risotto=s=>{
    servingBowl(s,grape,earth,13);
    bulb(s,15,12,10,6,cream,6);
    crumbs(s);
    for(const [x,y] of [[9,13],[18,9],[20,15]]) {
      bulb(s,x,y,4,2.7,timber,8);
      s.line(x-2,y-1,x,y-1,cream.lt,8);
      s.line(x+1,y,x+2,y-1,earth.b,8);
    }
    leaf(s,13,11,7,6,2.5,mint,9);
    leaf(s,13,11,16,3,2.2,spring,9);
    stroke(s,[11,22,16,23,21,22],gold.b,1,10);
  };
  out.dish_fruit_pie=s=>{
    platter(s,petal);
    s.disc(16,16,13,9,earth.md,3);
    s.disc(16,14,13,8,maize.lt,4);
    s.disc(16,14,11,7,berry.md,4);
    for(const [x,y] of [[11,11],[20,10],[15,13],[9,16],[21,16],[15,18]]) bulb(s,x,y,3,2,red,4);
    for(const [x,y,dx,dy] of [[7,17,16,7],[12,20,23,8],[19,20,26,13],[6,12,17,21],[9,9,23,19],[15,7,26,14]]) {
      s.line(x,y,dx,dy,earth.b,5,organic,2);
      s.line(x,y-1,dx,dy-1,maize.lt,5);
    }
    for(const [x,y] of [[12,7],[17,6]]) bulb(s,x,y,3,3,red,6);
    leaf(s,16,7,22,3,2,leafGreen,7);
  };
  out.dish_ginger_tea=s=>{
    steam(s,12);
    stroke(s,[20,13,26,11,28,15,26,20,21,21],earth.md,3,1);
    glaze(s,13,12,[10,10,10,10,10,10,10,10,9,9,8,8,7,6,6,5,5],copper,2);
    s.disc(13,12,10,5,cream.hi,3);
    s.disc(13,12,9,4,copper.md,3);
    s.disc(13,13,8,3,orange.b,3);
    s.line(7,20,14,22,cream.b,4);
    for(const [x,y] of [[9,12],[15,14]]) {
      bulb(s,x,y,3,2,maize,5);
      s.line(x-2,y,x,y,cream.hi,5);
    }
    leaf(s,17,12,23,5,2,red,6,.7);
    s.line(22,6,22,3,mint.b,7);
  };
  out.dish_seafood_platter=s=>{
    servingBowl(s,cobalt,copper,13);
    claw(s,8,10,-1,orange);
    claw(s,23,10,1,red);
    for(const x of [12,16,20]) bulb(s,x,14-(x%3),4,4,peach,5);
    for(const [x,y] of [[7,14],[15,8],[21,16]]) {
      bulb(s,x,y,4,2.4,ink,6);
      bulb(s,x,y-1,3,1.6,cream,6);
    }
    leaf(s,12,14,15,6,1.7,spring,7);
    s.line(11,22,19,22,gold.b,7);
  };
  out.dish_lavish_feast=s=>{
    platter(s,gold);
    glaze(s,16,14,[13,13,13,12,12,12,11,11,10,9,8,7,6,6,5,5],berry,2);
    s.disc(16,14,13,6,gold.lt,4);
    s.disc(16,13,12,5,berry.dk,4);
    for(const [x,y,p] of [[9,10,grape],[23,12,frost],[17,10,maize],[13,14,cream],[19,14,red]]) {
      bulb(s,x,y,4,4,p,5);
      spot(s,x-2,y-2,p.hi,2);
    }
    leaf(s,10,14,4,5,2.3,mint,6);
    leaf(s,20,12,27,4,2.7,spring,6);
    gem(s,15,7,4,grape,7,false);
    stroke(s,[6,20,13,22,19,22,26,20],gold.lt,1,8);
    gem(s,16,24,3,maize,8,false);
  };
  out.summer_lotus_seed=s=>{
    leaf(s,17,21,4,6,6,mint,1,-1);
    leaf(s,16,20,26,3,4,spring,1);
    bulb(s,18,15,10,7,leafGreen,2);
    s.disc(18,13,10,6,spring.lt,3);
    for(const [x,y] of [[13,13],[18,10],[22,12],[18,15],[23,16]]) bulb(s,x,y,2,2,leafGreen,4);
    for(const [x,y] of [[8,20],[15,24],[25,22]]) {
      bulb(s,x,y,4,5,cream,5,.1,1);
      s.line(x-1,y-2,x,y-3,spring.md,6);
    }
  };
  out.plump_shroom=s=>{
    bulb(s,16,22,7,7,garlic,2,-.18);
    bulb(s,15,14,13,8,earth,3,-.2);
    bulb(s,15,11,12,9,grape,4,-.17);
    s.disc(15,16,12,3,plum.dk,5);
    s.disc(14,17,10,2,cream.b,6);
    for(const [x,y] of [[8,10],[14,7],[19,11]]) bulb(s,x,y,2.3,1.8,petal,7);
    s.line(13,21,13,25,cream.hi,7);
    leaf(s,11,27,5,22,2.3,leafGreen,8);
  };

  // 胴体按整副猎获表现。小兽保留长耳，中兽绑腿，大兽可见角与厚颈。
  function gameBundle(s,size,p) {
    const x=16,y=18,r=8+size*2;
    for(const d of [-1,1]) {
      stroke(s,[x+5*d,17,x+9*d,22,x+7*d,26],p.md,4,1,organic);
      bulb(s,x+7*d,26,2.5,2,ink,1);
    }
    bulb(s,x,y,r,6+size,p,2);
    bulb(s,x+2,y+2,r-3,4+size,cream,3);
    if(size<2) {
      leaf(s,10,15,3,6,2.6,p,4);
      leaf(s,10,14,10,size?6:2,2.8,p,4);
    } else {
      stroke(s,[7,14,4,8,5,4],earth.b,3,4,organic);
      stroke(s,[12,13,16,6,15,3],earth.b,3,4,organic);
      s.line(15,7,20,5,earth.lt,4,organic,2);
    }
    bulb(s,9,15,6,5,p,5);
    bulb(s,6,18,3,2,cream,5);
    s.line(7,15,10,16,ink.dk,6);
    s.rect(3,17,2,2,ink.dk,6);
    for(const a of [15,22]) {
      stroke(s,[a,11-size,a+2,14,a+1,24+size],copper.md,3,7,organic);
      stroke(s,[a,11-size,a+1,14,a,22+size],maize.lt,1,7);
    }
    stroke(s,[16,13,22,13],earth.b,2,8);
  }
  out.carcass_small=s=>gameBundle(s,0,garlic);
  out.carcass_medium=s=>gameBundle(s,1,earth);
  out.carcass_large=s=>gameBundle(s,2,iron);
  out.rabbit_foot=s=>{
    for(const [x,y,p] of [[14,16,garlic],[20,18,cream],[11,21,garlic]]) bulb(s,x,y,7.8,7,p,2);
    for(const [x,y] of [[6,16],[10,11],[18,12],[20,16],[12,19]]) stroke(s,[x,y+3,x,y,x+2,y-1],cream.hi,1,3);
    stroke(s,[9,24,17,18,21,12],berry.md,3,4);
    stroke(s,[9,23,17,17,20,12],red.lt,1,4);
    leaf(s,20,13,15,4,2.7,red,5);
    leaf(s,20,13,26,5,3,red,5);
    gem(s,20,12,2,gold,6,false);
  };
  return out;
}
