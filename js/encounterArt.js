// 山海诸相。轮廓、肢体关节与施法姿态在像素层绘制；头角、甲片、足部均有独立受光面。
import { MAT, PALETTES, ramp } from './pixelKernel.js';
import { art, face, stroke, box, gem, organic, metal,
  stone, timber, jade, ink, lacquer, ice, bronze, gold, ember, water } from './pixelCraft.js';

const moss = PALETTES.foliage;
const plum = ramp('#7750ab'), wine = ramp('#9c3459'), bone = ramp('#dfc9a6'), jadeBlack = ramp('#355d61');
const masks = {
  zombie: ['corpse', moss, ember], runner_zombie: ['corpse', wine, gold],
  shadow_fiend: ['wisp', plum, ember], shadow_splitter: ['wisp', jadeBlack, jade],
  frost_wraith: ['wisp', water, ice], void_stalker: ['prowler', plum, gold],
  raider: ['warrior', wine, gold], shield_sentinel: ['warrior', bronze, jade],
  qi_leech_priest: ['warrior', plum, jade], iron_halberdier: ['warrior', stone, gold],
  flame_gunner: ['warrior', lacquer, ember],
  cave_golem: ['stone', stone, jade], volatile_golem: ['stone', lacquer, ember],
  cavern_spider: ['bug', plum, ember], magma_crab: ['bug', lacquer, ember],
  burrow_scorpion: ['bug', timber, gold],
  boss_bronze: ['stone', bronze, jade], boss_deerclops: ['antler', ice, wine],
  boss_lord: ['warrior', ink, gold], boss_crystal_dragon: ['dragon', water, jade],
  boss_cosmic_deity: ['deity', plum, gold], forgotten_beast: ['prowler', jadeBlack, wine],
  guardian_frost_stag: ['antler', water, ice], guardian_furnace_rhino: ['rhino', stone, ember],
  guardian_hundred_eye: ['deity', jadeBlack, gold], guardian_spring_salamander: ['spring', jade, ice],
  titan_mountain_ape: ['ape', timber, gold], titan_sea_leviathan: ['dragon', jadeBlack, ice],
  titan_magma_colossus: ['stone', ink, ember],
};

// 巡弋步态在显示层按位移采样。被击、蓄力和技能阶段归还原本的战斗姿势。
const strideStates = new WeakMap();
const strideFrames = new Map();
const small = id => Object.hasOwn(masks,id) && !/^(boss_|guardian_|titan_|forgotten_beast$)/.test(id);
function stepFrame(id,step) {
  const key=id+'_'+step;
  let frame=strideFrames.get(key);
  if (!frame) {
    frame=art(64,64,s=>paintEnemy(s,id,0,step),'character');
    strideFrames.set(key,frame);
  }
  return frame;
}
export function encounterStride(en, elapsed, hints, rigActive=false) {
  if (!en || !small(en.typeId) || !Number.isFinite(elapsed)) return null;
  const {x,y}=en;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return null;
  let state=strideStates.get(en);
  if (!state || state.id!==en.typeId || elapsed<state.time || elapsed-state.time>.4) {
    state={ id:en.typeId,x,y,time:elapsed,dist:0,last:-Infinity };
    strideStates.set(en,state);
  }
  const d=Math.hypot(x-state.x,y-state.y);
  state.x=x; state.y=y; state.time=elapsed;
  if (rigActive || en._tell || en.stunTimer>0 || en.frozen || en.frozenTimer>0 || en.lungeTelegraph>0 ||
      en.lungeFlash || en._burrowed || hints?.burrowed || hints?.parts?.some(p=>p.timer>0) ||
      en.hitFlash>0 || en.hitFlashTimer>0 || d>48) {
    state.last=-Infinity;
    return null;
  }
  if (d>.01) {
    state.last=elapsed;
    state.dist+=d;
  }
  if (elapsed-state.last>.105) return null;
  const form=masks[en.typeId][0];
  const span=form==='bug'?17 : form==='stone'?30 : form==='wisp'?34 : en.typeId==='runner_zombie'?27:21;
  return stepFrame(en.typeId,Math.floor(state.dist*8/span)%8);
}

function paintEnemy(s, id, stride, step=null) {
  const [form, p, q] = masks[id];
  const walking=step!==null;
  const swing=walking ? [1,.75,0,-.75,-1,-.75,0,.75][step] : stride?1:-1;
  const sway=walking ? [0,1,2,1,0,-1,-2,-1][step] : 0;
  const drop=walking ? [1,2,1,0,1,2,1,0][step] : 0;
  const trail=walking ? [-2,0,2,3,2,0,-2,-3][step] : 0;
  let dx=0, dy=0;
  const z = s.w / 64, scale = n => Math.round(n * z);
  const shift = (n,i) => scale(n+(i%2 ? dy : dx));
  const poly = (a, c, part = 1, mat = organic) => face(s, a.map(shift), c, part, mat);
  const line = (a, c, n = 1, part = 1, mat = organic) => stroke(s, a.map(shift), c, scale(n), part, mat);
  const oval = (x,y,w,h,c,part=1) => s.disc(scale(x+dx),scale(y+dy),scale(w),scale(h),c,part,organic);
  const rect = (x,y,w,h,c,part=1) => s.rect(scale(x+dx),scale(y+dy),scale(w),scale(h),c,part);
  const plate = (x,y,w,h,c,part=2) => box(s,scale(x+dx),scale(y+dy),scale(w),scale(h),c,part,metal,scale(2));
  const jewel = (x,y,r,c,part=4) => gem(s,scale(x+dx),scale(y+dy),scale(r),c,part,false);
  const eye = (x,y,r,c=q) => {
    oval(x,y,r+1,r+1,ink.dk,5);
    oval(x,y,r,r,c.b,5);
    rect(x-1,y-r,2,2*r,c.hi,5);
  };
  const tusk = (x,y,a,b,w,c=bone) => {
    poly([x-w,y,x,y-w,a,b,x+w,y+w],c.md,3);
    poly([x-w,y,x,y-w,a,b,x,y+1],c.lt,3);
    line([x-w,y,a,b],c.hi,1,3);
  };
  const facet = (x,y,w,h,c,part=2) => {
    poly([x-w,y-h/2,x-w/3,y-h,x+w/2,y-h,x+w,y-h/3,x+w-1,y+h/2,x+w/3,y+h,x-w/2,y+h,x-w,y+2],c.md,part,metal);
    poly([x-w,y-h/2,x-w/3,y-h,x+w/2,y-h,x+w,y-h/3,x,y+1,x-w,y+2],c.b,part,metal);
    poly([x-w,y-h/2,x-w/3,y-h,x+w/2,y-h,x,y-h/2,x-w,y+2],c.lt,part,metal);
    line([x-w,y-h/2,x-w/3,y-h,x,y-h],c.hi,1,part,metal);
  };
  const arm = (pts,c,weight=5,k=2) => {
    line(pts,c.dk,weight+2,k);
    line(pts,c.b,weight,k);
    line(pts.map((v,i)=>v-(i%2 ? 2 : 1)),c.lt,Math.max(1,weight-3),k);
  };
  const sides = [-1,1];
  const left = swing;
  const feet = (gap, c, wide=6) => {
    for (const j of sides) {
      if (walking) {
        const phase=(step+(j===1?0:4))%8;
        const lift=[0,0,0,0,0,2,3,2][phase];
        const reach=[2,1,0,-1,-2,-2,-1,1][phase];
        const ankle=32+j*(gap+reach);
        const knee=ankle+Math.round(j*(lift*.55-1));
        const bootY=57-lift;
        const leg=lift?ink:c;
        arm([32+sway+j*(gap-3),37+drop,knee,46+drop-2*lift,ankle,bootY-1],leg,6);
        facet(ankle,bootY,wide,4,c);
        for (let a=-1;a<=1;a++) rect(ankle+a*3-1,bootY+1,2,2,c.lt,3);
        continue;
      }
      const x = 32+j*gap;
      arm([32+j*(gap-2),39,x-j*2,47+left*j,x,54],c,6);
      const base = z > 2 ? 58 : (z > 1.9 ? 55 : 54) + j*left;
      facet(x,base,wide,4,c);
      for (let a=-1; a<=1; a++) rect(x+a*3-1,base+1,2,2,c.lt,3);
    }
    if (walking) {
      dx=sway;
      dy=drop;
    }
  };
  const horns = (y,c,antlers) => {
    for (const j of sides) {
      arm([32+j*8,y,32+j*15,y-6,32+j*19,y-15],c,3);
      tusk(32+j*19,y-14,32+j*21,y-22,2,c);
      if (!antlers) continue;
      for (const k of [0,1]) {
        arm([32+j*(13+k*4),y-6-k*6,32+j*(10+k*5),y-11-k*5],c,2);
        tusk(32+j*(10+k*5),y-11-k*5,32+j*(8+k*4),y-16-k*5,1,c);
      }
      tusk(32+j*16,y-9,32+j*26,y-15,2,c);
    }
  };
  if (form === 'corpse') {
    const sprint = id === 'runner_zombie', lean = sprint ? 4 : 0;
    feet(sprint ? 10 : 7, ink, 5);
    poly([22,26,36,24,41,32,44,46,36,43,29,49,24,42,19,44],p.md);
    poly([22,26,36,24,37,36,28,41,21,38],p.b);
    for (const j of sides) {
      const x = 32+j*17-sway, y = 35+j*(sprint ? 8 : 4)*left;
      const drag=walking ? j*trail : 0;
      arm([32+j*8,30,x+drag,y+3,x+j*5,y-4],p,4);
      for (let k=-1;k<2;k++) tusk(x+j*5+k*2,y-4,x+j*5+k*3,y-9+k,1);
    }
    for (let i=0;i<3;i++) line([24,32+i*3,29,34+i*3,35,31+i*3],bone.lt,1,3);
    const x = 31+lean+(walking ? Math.round(trail*.5) : 0), y = 19+stride;
    oval(x,y,12,11,p.md,3);
    oval(x-2,y-2,10,9,p.b,3);
    line([x-11,y-3,x-6,y-9,x+3,y-10],p.lt,2,3);
    poly([x-12,y-4,x-11,y-13,x-5,y-10,x-3,y-15,x+3,y-10,x+10,y-12,x+12,y-6,x+3,y-6,x-1,y-2],ink.b,4);
    rect(x-6,y+5,12,4,ink.dk,4);
    for (const i of [-4,-1,3]) rect(x+i,y+5,2,i===-1?1:3,bone.b,5);
    eye(x-5,y,3); eye(x+5,y,2);
    if (sprint) {
      for (let k=0;k<3;k++) tusk(x-9+k*5,y-7,x-15+k*6,y-15,3,lacquer);
      line([x-10,y+6,x-17,y+3,x-26,y-2-left],lacquer.lt,3,5);
    } else {
      rect(x-4,y-10,6,11,bronze.lt,5);
      line([x,y-9,x-2,y-6,x+1,y-4,x-1,y-2],lacquer.b,1,5);
    }
  } else if (form === 'wisp') {
    dx=Math.round(sway*.5);
    const frost = id === 'frost_wraith', split = id === 'shadow_splitter';
    for (const j of sides) {
      const off = j*left*(walking?4:1);
      poly([32,24,32+j*22,13+off,32+j*16,29,32+j*25,24,32+j*20,39,32+j*24,48,32+j*9,42],p.md);
      line([32+j*19,20+off,32+j*13,31,32+j*20,29],p.lt,2);
      if (split) eye(32+j*18,34,3);
      else jewel(32+j*21-sway,40+off*(walking?1.5:3),4,q);
    }
    poly([20,23,44,24,46,41,39+trail,48,43+trail,53,35+trail,52,31+trail,59,23+trail,50,19,41],p.b,2);
    poly([27,26,39,24,44,37,36,44,37,48,32,52,27,39],p.dk,2);
    oval(32,21+stride,13,14,p.md,3);
    oval(31,24+stride,10,9,ink.dk,3);
    line([19,23+stride,23,11+stride,31,7+stride,41,13+stride],p.lt,3,3);
    for (const j of sides) {
      tusk(32+j*9,14,32+j*(frost?11:19),4,3,frost?ice:p);
      line([32+j*3,25,32+j*8,22],q.lt,2,5);
    }
    if (frost) jewel(32,12,5,ice);
    else eye(32,37,4);
    line([27+trail,49,31+trail,56,36+trail,50],p.lt,1,3);
  } else if (form === 'warrior') {
    const staff = id === 'qi_leech_priest', gun = id === 'flame_gunner', lord = id === 'boss_lord';
    const shield = id === 'shield_sentinel' || id === 'iron_halberdier';
    feet(8,ink);
    poly([18,28,46,26,51+trail,53,35+trail,48,18+trail,52,11+trail,walking?54:56],p.md);
    line([17,30,13+trail,53,24+trail,48],p.lt,1);
    facet(31,35,13,13,p);
    for (let i=0;i<4;i++) {
      const y=32+i*4;
      line([21,y,31,y+3,42,y],p.dk,2,3);
      line([21,y-1,31,y+2,42,y-1],i===2 ? gold.lt : p.lt,1,3);
    }
    for (const j of sides) {
      arm([32+j*10,32,32+j*17-sway,41+left*j*(walking?4:1)],ink,5);
      facet(32+j*13,31,7,6,p,3);
      if (lord) tusk(32+j*16,31,32+j*23,22,3,gold);
    }
    const y=20+stride;
    oval(31,y,12,12,ink.dk,3);
    line([22,y,26,y+1,37,y,40,y-1],q.lt,2,4);
    rect(30,y-2,3,7,bronze.md,4);
    if (staff || id === 'raider') {
      poly([15,y,20,11,30,4,40,9,46,y,32,y-6],p.b,4);
      line([15,y,20,11,30,4,40,9],p.lt,2,4);
      line([22,y+5,32,y+8,41,y+4],p.b,3,4);
    } else {
      plate(19,y-10,25,8,p,4);
      plate(17,y-5,29,4,bronze,5);
      if (lord) for (let j=-2;j<=2;j++) tusk(31+j*5,11,31+j*6,4+Math.abs(j),2,gold);
      else line([30,y-8,30,6,35,4,41,6],lacquer.lt,3,5);
    }
    jewel(31,y-5,3,q,5);
    if (gun) {
      dx-=sway; dy+=walking ? Math.round(left*2) : 0;
      plate(9,31,39,11,ink,5);
      plate(7,29,7,15,bronze,5);
      plate(20,33,26,6,timber,5);
      jewel(16,35,4,ember,5);
      line([28,30,33,26,35,30],bronze.lt,2,5);
    } else {
      if (walking) dx-=Math.max(0,sway);
      const x=52, dy=left*2;
      arm([x,49+dy,x,16+dy],timber,3,4);
      if (staff) {
        oval(x,13+dy,7,7,bronze.md,4);
        jewel(x,12+dy,5,jade,5);
        line([x-5,14+dy,x-8,20+dy,x-7,25+dy],gold.lt,1,5);
      } else {
        tusk(x,20+dy,x+3,5+dy,3,lord?gold:ice);
        if (lord || id === 'iron_halberdier') {
          poly([48,14+dy,59,13+dy,59,7+dy,61,19+dy,56,25+dy,56,19+dy,47,21+dy],stone.lt,5,metal);
          line([48,16+dy,57,16+dy,57,21+dy],bronze.b,2,5);
        }
      }
    }
    if (shield) {
      dx-=sway; dy+=walking ? Math.round(left*2) : 0;
      facet(18,39,13,15,p,5);
      line([7,32,18,27,29,32,28,44,18,51,8,44,7,32],bronze.lt,2,5,metal);
      jewel(18,38,7,bronze,6);
      jewel(18,37,4,q,7);
    }
  }
  else if (form === 'bug') {
    const tail = id === 'burrow_scorpion', spider = id === 'cavern_spider';
    if (tail) {
      for (const [x, y] of [[39,35],[45,31],[49,25],[49,18],[45,12],[39,9],[32,9]]) facet(x,y,5,5,bronze);
      tusk(29,10,21-left,20,4,ember);
    }
    if (spider) {
      oval(32,28,14,16,ink.b);
      oval(29,25,12,12,p.b);
      jewel(30,23,6,wine);
    }
    for (const j of sides) {
      for (let k=0;k<4;k++) {
        if (walking) {
          // 前后两对足反相，相邻足错开一拍，近侧触地足保持实际高度。
          const phase=(step+(j===1?4:0)+[3,6,2,0][k])%8;
          const lift=[0,0,0,0,0,2,3,2][phase];
          const reach=[1,1,0,-1,-2,-1,0,1][phase];
          const y=28+k*6, x=32+j*(22-k*2+reach), end=42+k*5-lift;
          arm([32+sway+j*10,y+4+drop,x,y-6-2*lift,x+j*4,end-5],p,3);
          tusk(x+j*4,end-5,x+j*6,end+1,2,ink);
          continue;
        }
        const y=28+k*6, x=32+j*(22-k*2), end=42+k*5+j*left*(k%2?1:-1);
        arm([32+j*10,y+4,x,y-6,x+j*4,end-5],p,3);
        tusk(x+j*4,end-5,x+j*6,end+1,2,ink);
      }
      if (!spider) {
        const x=32+j*19, y=(tail ? 28 : 22)+j*left*2;
        facet(x,y,8,8,p,3);
        tusk(x+j*4,y-5,x+j*6,y-15,3,q);
        tusk(x-j*3,y-4,x+j*1,y-12,3,p);
      }
    }
    dx=sway; dy=drop;
    facet(32,40,spider ? 13 : 17,12,p);
    if (!tail&&!spider) {
      for (let i=-2;i<=2;i++) tusk(32+i*5,31,32+i*6,15+Math.abs(i)*4,3,ink);
      line([21,35,28,29,32,35,39,28,43,34],ember.b,2,4);
    }
    for (const j of sides) {
      eye(32+j*7,42,3);
      if (spider) { eye(32+j*3,37,2); eye(32+j*10,36,2); }
      tusk(32+j*4,48,32+j*3,55,2);
    }
  } else if (form === 'stone' || form === 'ape') {
    const ape = form === 'ape', bronzeKing = id === 'boss_bronze', lava = id === 'titan_magma_colossus';
    feet(10,p,8);
    if (ape) {
      poly([6,36,8,18,18,10,43,9,56,18,58,40,49,47,38,43,12,44],p.md);
      for (let i=0;i<6;i++) tusk(14+i*7,19,11+i*7,10-i%3*2,4,moss);
    }
    for (const j of sides) {
      facet(32+j*18,29,8,7,p);
      const swingY=walking ? j*left*3-drop : j*left*2;
      facet(32+j*22-sway,38+swingY/2,6,8,p);
      facet(32+j*21-sway,47+swingY,8,7,ape ? bone : p);
      for (let k=-1;k<=1;k++) rect(31+j*21+k*4-sway,46+swingY,2,5,ape ? p.md : p.dk,4);
      if (!ape) {
        tusk(32+j*17,25,32+j*23,14+j*left,4,q);
        line([32+j*25,36,32+j*20,40,32+j*23,42],q.lt,2,3);
      }
    }
    facet(32,33,14,13,p,3);
    if (ape) {
      for (const j of sides) {
        tusk(32+j*8,25,32+j*12,38,4,bone);
        tusk(32+j*5,30,32+j*7,41,3,timber);
      }
      facet(32,21,11,10,bone,4);
      oval(32,28,9,5,ink.dk,4);
      oval(32,30,5,2,wine.md,4);
      for (let i=-1;i<=1;i++) rect(31+i*3,23,2,2,bone.lt,5);
      for (const j of sides) { eye(32+j*6,19,2,ember); tusk(32+j*6,29,32+j*4,24,2); }
      line([26,22,31,20,37,22],timber.b,2,5);
    } else {
      jewel(32,35,9,p,4);
      jewel(32,35,6,q,5);
      facet(32,19,10,8,p,4);
      if (bronzeKing) {
        for (let i=-2;i<=2;i++) tusk(32+i*4,14,32+i*5,4+Math.abs(i),2,gold);
        for (const j of sides) { eye(32+j*5,19,3); line([32+j*7,22,32+j*10,27,32+j*5,32],bronze.lt,2,5); }
      } else {
        if (lava) {
          for (let k=0;k<4;k++) tusk(25+k*5,14,24+k*6,4+k%2*2,3,ember);
          line([10,31,17,28,20,33,26,34],q.b,2,4);
          line([48,25,53,32,47,36],q.lt,2,4);
        } else if (id === 'cave_golem') {
          for (let k=0;k<3;k++) jewel(24+k*7,13+(k%2)*-4,5,jade,4);
        } else {
          line([32,13,36,7,41,7],timber.b,3,5);
          jewel(42,7,4,ember,5);
        }
        eye(32,20,4);
      }
    }
  } else if (form === 'deity') {
    const hundred = id === 'guardian_hundred_eye';
    for (let k=0;k<14;k++) {
      const a = k*Math.PI/7 + left*0.025;
      const x=32+Math.cos(a)*25, y=30+Math.sin(a)*24;
      if (hundred) eye(x,y,3,k%2?jade:gold);
      else jewel(x,y,k%2 ? 3 : 4,k%2 ? ice : gold);
    }
    for (const j of sides) {
      arm([32+j*6,29,32+j*13,36,32+j*18,24+j*left*2],p,4);
      jewel(32+j*17,24+j*left*2,5,q);
      poly([32+j*7,26,32+j*16,52,32+j*9,44,32+j*8,55,32+j*3,51,32,58,31,30],p.md);
      line([32+j*8,29,32+j*14,49,32+j*8,44],p.lt,1,3);
    }
    facet(32,31,11,11,p,4);
    facet(32,19,10,9,p,4);
    if (hundred) { eye(32,18,6); for (let k=-1;k<=1;k++) eye(32+k*6,30,2,jade); }
    else {
      for (let k=-2;k<=2;k++) tusk(32+k*4,14,32+k*4,5+Math.abs(k)*2,2,gold);
      line([24,19,31,21,40,18],q.lt,2,5);
      jewel(32,32,5,ice,5);
    }
    jewel(32,52,7,q,6);
  } else if (form === 'dragon' || form === 'prowler') {
    const serpent = form === 'dragon', deep = id === 'forgotten_beast';
    if (serpent) {
      arm([25,40,17,33,12,25,17,16,32,12,46,17,50,31,44,41],p,11);
      for (let i=0;i<7;i++) {
        const x=9+i*7, y=15+Math.round((i-3)**2*1.7);
        if (id === 'boss_crystal_dragon') jewel(x,y,6,q);
        else tusk(x,y,x+3,Math.max(4,y-11),3,ice);
      }
      for (const j of sides) {
        poly([32+j*13,29,32+j*27,14,32+j*24,27,32+j*29,25,32+j*19,38],p.b,2);
        line([32+j*15,28,32+j*25,19,32+j*20,31],q.lt,1,3);
      }
    } else {
      feet(12,p);
      for (const j of sides) {
        const strideY=walking?Math.min(0,j*left*5):j*left;
        arm([32+j*8,32,32+j*19,35+strideY,32+j*22-sway,48+strideY],p,6);
        for (let k=-1;k<=1;k++) tusk(32+j*22+k*3-sway,47+strideY,32+j*22+k*3-sway,54+strideY,2);
        if (deep) {
          arm([32+j*8,30,32+j*21,22,32+j*22,10,32+j*15,8],p,4);
          eye(32+j*15,8,4);
        } else tusk(32+j*12,25,32+j*23,9,5,plum);
      }
    }
    facet(32,37,16,11,p,4);
    const y=29+stride;
    for (const j of sides) {
      tusk(32+j*7,y-4,32+j*14,y-17,4,serpent?gold:p);
      line([32+j*9,y+5,32+j*19,y-2,32+j*12,y+9],p.lt,3,4);
    }
    facet(32,y,12,10,p,4);
    if (serpent) {
      const jaw=z>2 ? 58 : 55;
      poly([19,35,32,33,45,35,43,jaw-2,32,jaw+1,21,jaw-2],p.md,4);
      poly([21,37,32,35,43,37,40,jaw-3,32,jaw,24,jaw-3],ink.dk,4);
      oval(32,jaw-5,7,4,wine.md,4);
      line([27,jaw-6,31,jaw-8,36,jaw-7],wine.lt,1,4);
      for (let i=0;i<4;i++) tusk(26+i*4,jaw-3,26+i*4,jaw-8+i%2,1,bone);
      facet(32,jaw,10,4,p,5);
      for (const j of sides) {
        tusk(32+j*7,39,32+j*6,48,2);
        line([32+j*8,38,32+j*19,43,32+j*26,39+j*left],gold.lt,1,5);
      }
    } else rect(24,38,16,5,ink.dk,4);
    for (const j of sides) {
      eye(32+j*7,y,3);
      if (!serpent) tusk(32+j*6,37,32+j*5,44,2);
    }
    if (deep) eye(32,y-6,4,ember);
    else jewel(32,y-5,3,q);
  } else {
    const elk=form==='antler', rhino=form==='rhino', single=id==='boss_deerclops';
    feet(elk ? 9 : 12,p);
    if (elk) horns(26,single ? bronze : ice,true);
    if (!elk && !rhino) arm([41,43,51,37,54,23,47,18,43,21+left],p,6);
    facet(32,39,elk ? 13 : 19,11,p,3);
    if (rhino) {
      for (let k=-2;k<=2;k++) {
        const x=32+k*8; plate(x-3,15+Math.abs(k)*2,7,14,ink);
        rect(x-1,16+Math.abs(k)*2,2,8,ember.b,3);
        jewel(x,12+Math.abs(k)*2+left,4,ember);
      }
    }
    const y=elk ? 31+stride : 36+stride;
    for (const j of sides) {
      if (elk || rhino) tusk(32+j*10,y-5,32+j*21,y-10,4,p);
      else for (let k=-1;k<=1;k++) {
        const x=32+j*(20+2*(1-Math.abs(k)));
        arm([32+j*8,y,x,y+k*10+j*left],water,3);
        jewel(x,y+k*10+j*left,3,q);
      }
    }
    facet(32,y,elk?11:15,10,p,4);
    if (single) eye(32,y,6,ember);
    else for (const j of sides) eye(32+j*(elk?6:9),y-1,3);
    facet(32,y+9,elk?6:10,5,elk ? bone : p,5);
    if (rhino) tusk(32,y+7,30,y-13,5,bronze);
    else if (!elk) line([27,y+6,33,y+8,40,y+5],ink.dk,1,5);
    if (elk) jewel(32,y+15,3,q,5);
  }
}

export function registerEncounterArt(bank) {
  for (const [id] of Object.entries(masks)) {
    if (globalThis.__LINGSHU_PIXEL_INSPECT__ && small(id)) {
      for(let i=0;i<8;i++) bank.units['stride_'+id+'_'+i]=stepFrame(id,i);
    }
    const titan = id.startsWith('titan_');
    const size = titan ? 224 : id.startsWith('guardian_') ? 124 : id.startsWith('boss_') || id === 'forgotten_beast' ? 112 : 64;
    for (let i=0; i<2; i++) {
      const sprite = art(size,size,s => paintEnemy(s,id,i),'character');
      bank.units[id+'_'+i] = sprite;
      if (i === 0) {
        bank.units[id] = sprite;
        if (bank.enemies) bank.enemies[id] = sprite;
      }
    }
  }
}
