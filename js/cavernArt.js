// 地宫工位与现场指引。机关在世界坐标绘制，角色从前景通过。
import { art, face, box, gem, rivet, stroke, bronze, gold, stone, jade, ice, water, ink,
  lacquer, timber, ember, metal } from './pixelCraft.js';
import { MAT, ramp } from './pixelKernel.js';
import { TILE_SIZE } from './config.js';
import { CHAMBER_IDS, SHAFT_SIGNS, cavernTrial, activeStation } from './cavernTrials.js';

const rose=ramp('#db809a'),slate=ramp('#395366');
const jewel=(s,x,y,r,p,part=12)=>gem(s,x,y,r,p,part,false);
function frame(s,x,y,w,h,p,part=1) {
  box(s,x,y,w,h,p,part,metal);
  for (const dx of [3,w-4]) rivet(s,x+dx,y+2,gold,part);
}
function mount(s,p=bronze) {
  face(s,[6,50,13,41,51,41,58,50,56,58,8,58],slate.dk);
  box(s,8,50,48,7,stone);
  frame(s,11,46,42,7,p,2);
  box(s,15,42,34,6,slate,3);
  for (const x of [16,43]) box(s,x,45,5,9,gold,4,metal);
  gem(s,32,49,4,jade,5,false);
}
function floor(s,p,inside,kind) {
  const shape=[5,24,17,12,47,12,58,24,58,39,47,54,17,54,5,39,5,24];
  face(s,shape,slate.dk);
  stroke(s,shape,p.dk,4,2,metal);
  stroke(s,shape.slice(0,10),p.b,2,2,metal);
  stroke(s,[5,24,17,12,38,12],p.lt,2,2,metal);
  for (const x of [11,53]) rivet(s,x,32,p,3);
  const mid=[13,31,31,18,51,31,31,44,13,31];
  face(s,mid,inside.md,4);
  stroke(s,mid,p.b,2,4,metal);
  stroke(s,mid.slice(0,6),p.lt,2,4,metal);
  if (kind==='seal') {
    stroke(s,[20,31,31,24,42,31,31,38,20,31],gold.hi,3,5,metal);
    jewel(s,31,31,4,ember);
  } else if (kind==='pool') {
    for (const [x,y] of [[23,29],[32,35],[29,23]]) s.line(x,y,x+7,y,ice.lt,5,MAT.SPARKLE);
    s.rect(30,26,3,2,ice.hi,6,MAT.SPARKLE);
  } else jewel(s,31,31,3,inside);
}
function guardian(s) {
  mount(s,jade);
  for (const x of [17,37]) {
    box(s,x,33,10,13,jade,5);
    box(s,x-2,42,14,5,ice,6);
    for (let i=1;i<4;i++) s.line(x-1+i*3,43,x-1+i*3,45,slate.md,6);
  }
  face(s,[10,23,14,9,23,16,30,10,42,11,49,6,52,20,55,32,47,41,20,40,9,33],jade.dk,6);
  for (const [x,y,r] of [[16,25,8],[46,28,9],[21,15,8],[42,16,8],[31,13,10],[15,33,6],[47,35,6]]) {
    gem(s,x,y,r,jade,7,false);
    stroke(s,[x-r+2,y,x,y-r+2,x+4,y-r+5],x<34?ice.lt:jade.b,2,7);
    s.rect(x-1,y-2,4,3,slate.md,7);
  }
  face(s,[16,22,27,15,40,16,48,23,42,36,35,43,25,42,19,35],jade.b,8);
  face(s,[31,18,42,18,48,23,40,37,32,38],jade.md,8);
  for (const d of [-1,1]) {
    const x=31+d*10;
    stroke(s,[31+d*3,26,x,22,x+d*3,20],slate.dk,5,9);
    stroke(s,[31+d*3,23,x,19,x+d*3,18],gold.lt,3,9,metal);
    s.rect(x-2,24,5,3,gold.hi,10,MAT.SPARKLE);
    face(s,[x-2,32,x+3,32,x,39],ice.hi,10);
  }
  box(s,23,29,17,6,slate,10);
  stroke(s,[27,37,31,39,36,37],ice.lt,2,10);
  jewel(s,31,15,5,gold);
}
function reflector(s,back) {
  mount(s);
  for (const x of [13,45]) {
    box(s,x,21,6,25,bronze,5,metal);
    jewel(s,x+3,22,5,jade);
  }
  const frame=[9,29,15,14,26,8,39,8,49,13,55,27,52,37,43,44,21,44,11,37,9,29];
  face(s,frame,slate.dk,6);
  stroke(s,frame,bronze.b,3,7,metal);
  stroke(s,frame.slice(0,12),gold.lt,2,7,metal);
  const path=back?[12,10,51,43]:[12,43,51,10];
  stroke(s,path,bronze.dk,12,8,metal);
  stroke(s,path,ice.b,8,9,metal);
  stroke(s,path,ice.hi,4,9,metal);
  for (const i of [0,2]) jewel(s,path[i],path[i+1],5,gold);
  s.rect(29,25,5,3,ice.hi,10,MAT.SPARKLE);
}
function lamp(s) {
  mount(s,bronze);
  for (const x of [15,43]) {
    box(s,x,17,6,29,gold,6,metal);
    box(s,x-2,27,10,4,slate,7);
  }
  face(s,[18,19,32,11,46,19,42,36,32,43,20,36],ember.md,8);
  jewel(s,32,27,12,ember);
  jewel(s,32,26,8,gold,13);
  face(s,[6,17,16,16,31,6,49,15,57,15,49,21,15,21],jade.b,14,metal);
  stroke(s,[6,16,17,15,31,6,49,14,57,14],jade.hi,2,14,metal);
  stroke(s,[14,19,48,19],gold.lt,2,14,metal);
  jewel(s,31,8,4,gold,15);
}
function basin(s) {
  mount(s,water);
  const rim=[7,25,17,19,48,19,56,25,52,38,43,46,19,46,10,38];
  face(s,rim,bronze.md,6,metal);
  face(s,[8,26,14,30,34,31,32,45,18,44,11,37],bronze.b,7,metal);
  stroke(s,[10,35,20,40,41,40,53,34],gold.lt,2,7,metal);
  face(s,[7,25,15,20,47,20,56,25,46,31,15,31],water.b,8);
  stroke(s,[7,25,16,19,48,19,56,25,46,32,16,32,7,25],gold.lt,2,9,metal);
  stroke(s,[17,26,23,24,29,26,38,25],ice.lt,2,9,MAT.SPARKLE);
  jewel(s,31,39,5,ice);
}
function lotus(s) {
  for (const [x,y,w] of [[7,36,16],[36,37,17],[19,43,21]]) {
    face(s,[x,y,x+w,y-6,x+w+6,y+6,x+5,y+10],jade.md,1);
    stroke(s,[x,y,x+w-1,y-5,x+w+4,y+4],jade.lt,2,1);
  }
  let part=2;
  for (const [x,y,r,p] of [[10,21,7,rose],[52,21,7,rose],[21,14,8,ice],[42,15,8,ice],[31,6,8,rose],[30,21,6,ice]]) {
    part++;
    face(s,[30,46,x-r,y+13,x,y,x+r,y+13,34,45],p.md,part);
    face(s,[31,44,x-r,y+13,x,y,x+1,y+16],x<35?p.lt:p.b,part);
    stroke(s,[x-r,y+12,x,y,x+5,y+8],x<35?p.hi:p.lt,2,part);
  }
  jewel(s,28,38,6,gold);
  for (const [x,y] of [[11,50],[46,51],[32,55]]) s.line(x,y,x+7,y,water.md,1);
}
function kiln(s) {
  mount(s,lacquer);
  for (const x of [7,42]) {
    frame(s,x,25,14,14,bronze,4);
    box(s,x+3,28,8,7,ink,5);
  }
  const curve=[15,24,19,22,45,22,50,30,46,43,39,48,22,46,14,37,15,24];
  face(s,curve,lacquer.md,6,metal);
  face(s,[15,24,26,22,35,23,33,45,23,46,14,37],lacquer.b,7,metal);
  stroke(s,curve.slice(6,16),bronze.b,3,8,metal);
  frame(s,13,20,39,6,bronze,8);
  face(s,[14,19,24,11,39,11,50,19],slate.b,9,metal);
  stroke(s,[14,19,24,11,39,11],gold.lt,2,9,metal);
  jewel(s,31,9,5,ember);
  face(s,[21,40,23,32,29,28,38,30,42,39,37,42,26,42],ink.dk,10);
  face(s,[23,39,24,33,27,36,32,28,35,36,39,33,37,41,27,41],ember.b,10);
  stroke(s,[26,39,30,35,33,39,36,38],gold.lt,3,11,MAT.SPARKLE);
  for (const x of [20,44]) rivet(s,x,28,gold,11);
}
function wind(s) {
  mount(s,timber);
  frame(s,12,33,38,12,bronze,5);
  for (let y=17;y<37;y+=5) {
    const x=Math.floor((y-17)/3)+13;
    box(s,x,y,51-x,6,lacquer,6);
    s.line(x,y,x+12,y,ember.lt,6);
    box(s,x+5,y,4,4,bronze,7,metal);
  }
  stroke(s,[7,13,52,19],timber.dk,8,8);
  stroke(s,[7,12,52,18],gold.b,5,8,metal);
  for (const x of [11,44]) rivet(s,x,12+Math.floor(x/7),gold,9);
  jewel(s,32,25,9,ember);
  stroke(s,[27,25,37,25],gold.hi,3,13);
  stroke(s,[32,20,32,30],gold.hi,3,13);
}
function spout(s) {
  basin(s);
  frame(s,11,6,12,21,bronze,10);
  frame(s,10,5,27,10,bronze,11);
  box(s,27,10,12,6,jade,12,metal);
  stroke(s,[31,16,31,27,39,27],water.lt,5,13);
  s.line(30,16,30,25,ice.hi,14,MAT.SPARKLE);
  s.line(27,39,35,39,ice.hi,14,MAT.SPARKLE,2);
}
function dragon(s) {
  mount(s,jade);
  for (const d of [-1,1]) {
    const x=32+16*d;
    const horns=[x,23,x+3*d,15,x+9*d,7,x+7*d,19,x+11*d,18,x+5*d,26];
    face(s,horns,bronze.b,5,metal);
    stroke(s,horns.slice(0,6),gold.lt,2,5,metal);
  }
  face(s,[12,25,23,14,43,14,53,25,44,34,41,44,31,49,22,43,20,36],slate.b,6,metal);
  face(s,[32,16,23,14,13,24,25,42,31,47],jade.b,7,metal);
  for (const d of [-1,1]) {
    const x=32+12*d;
    stroke(s,[32+3*d,27,x,22,x+5*d,21],ink.dk,6,8);
    stroke(s,[32+3*d,24,x,19,x+5*d,18],gold.lt,3,8,metal);
    stroke(s,[32+6*d,27,x,25],ice.hi,2,9,MAT.SPARKLE);
    const silk=[32+6*d,36,x+6*d,33,x+10*d,41,x+11*d,34];
    stroke(s,silk,bronze.b,3,10,metal);
    stroke(s,silk,gold.lt,1,10,metal);
    s.rect(30+5*d,34,4,3,ink.dk,11);
  }
  jewel(s,32,15,7,ice);
  jewel(s,32,44,6,gold);
}
function bracket(s,p) {
  for (const i of [-1,1]) for (const j of [-1,1]) {
    const x=32+i*25,y=32+j*23;
    const l=[x-i*11,y,x,y,x,y-j*10];
    stroke(s,l,p.dk,6,1,metal);
    stroke(s,l,p.lt,4,1,metal);
    stroke(s,l,p.hi,1,1,MAT.SPARKLE);
    jewel(s,x,y,3,p,2);
  }
}
function arrow(s) {
  const v=[6,26,30,26,30,8,56,31,30,55,30,37,6,37];
  face(s,v,bronze.dk,1,metal);
  face(s,[8,27,33,27,33,13,53,30,33,48,33,33,8,33],gold.b,2,metal);
  face(s,[8,32,31,32,49,33,33,48,33,33,8,33],gold.md,2,metal);
  stroke(s,[9,28,33,28,33,14,51,30],gold.hi,2,2,metal);
  stroke(s,[20,29,29,29,36,31],ice.hi,2,3,MAT.SPARKLE);
}
function reset(s) {
  floor(s,stone,slate,'plate');
  const arc=[43,33,41,38,34,41,25,39,21,34,21,28,26,23,37,23,41,27];
  stroke(s,arc,ink.dk,6,8);
  stroke(s,arc,ice.b,4,8,metal);
  stroke(s,arc.slice(6),ice.hi,1,8,metal);
  face(s,[34,29,44,20,45,31],ice.lt,9,metal);
}
const artDefs={
  guardian,reset,mirror:s=>reflector(s,false),reverse:s=>reflector(s,true),
  lamp,lotus,basin,kiln,wind,spout,dragon,
  plate:s=>floor(s,bronze,slate,'plate'),seal:s=>floor(s,gold,bronze,'seal'),
  pool:s=>floor(s,jade,water,'pool'),arrow,
  active:s=>bracket(s,gold),choice:s=>bracket(s,jade),
};
export function registerCavernArt(bank) {
  for (const [id,paint] of Object.entries(artDefs)) bank.props['crypt_'+id]=art(64,64,paint);
}

const S=TILE_SIZE;
const at=(v,n)=>[v.x+(n%5-2)*S,v.y+(Math.floor(n/5)-2)*S];
// 每次状态切换仅缓存上一姿势。读档、换层或补齐多步同步时直接呈现终态。
const lastPose=new WeakMap();
function motion(world,v,t,lowFx) {
  if (lowFx||!Number.isFinite(t)) return null;
  let all=lastPose.get(world);
  if (!all) { all={};lastPose.set(world,all); }
  let pose=all[v.id];
  if (!pose || pose.state.rev!==v.state.rev || pose.seen>t || t-pose.seen>.5) {
    const smooth=pose && pose.state.rev+1===v.state.rev && pose.state.cycle===v.state.cycle &&
      pose.seen<=t && t-pose.seen<=.5;
    pose=all[v.id]={state:v.state,prev:smooth?pose.state:null,start:t,seen:t};
  }
  pose.seen=t;
  const u=(t-pose.start)/.28;
  return pose.prev && u<1?{prev:pose.prev,t:1-(1-u)**2}:null;
}
export function drawCavernTrials(ctx,g,bank,time,renderer,lights) {
  if (g.activeLayer!=='cavern'||!bank?.props||!g.player) return;
  const pulse=.5+.5*Math.sin(time*4);
  const zoom=g.camera?.zoom||1,p=g.player;
  const camX=renderer?._frameCamX,camY=renderer?._frameCamY;
  const hx=132+renderer?._viewW/(2*zoom),hy=132+renderer?._viewH/(2*zoom);
  ctx.save();
  ctx.imageSmoothingEnabled=false;
  ctx.textAlign='center';
  ctx.lineJoin='round';
  const stamp=(key,x,y,alpha=1,size=32)=>{
    const img=bank.props['crypt_'+key];
    if (!img) return;
    const a=Math.round(x-size/2),b=Math.round(y-size/2);
    ctx.globalAlpha=alpha;
    ctx.drawImage(img,a,b,size,size);
    ctx.globalAlpha=1;
  };
  const caption=(msg,x,y,color='#ffedbb',size=11)=>{
    ctx.font='bold '+size+'px sans-serif';
    ctx.strokeStyle='#10101c';
    ctx.lineWidth=3;
    ctx.strokeText(msg,x,y);
    ctx.fillStyle=color;
    ctx.fillText(msg,x,y);
  };
  const arrow=(x,y,ang,size=21)=>{
    ctx.save();
    ctx.translate(x,y);
    ctx.rotate(ang);
    stamp('arrow',0,0,.9,size);
    ctx.restore();
  };
  const cable=(v,cells,color,width,flow=false)=>{
    if (cells.length<2) return;
    ctx.beginPath();
    ctx.moveTo(...at(v,cells[0]));
    for(let i=1;i<cells.length;i++) ctx.lineTo(...at(v,cells[i]));
    ctx.lineWidth=width+2;
    ctx.strokeStyle='#1a2133';
    ctx.stroke();
    ctx.lineWidth=width;
    ctx.strokeStyle=color;
    ctx.stroke();
    if (flow) {
      ctx.save();
      ctx.setLineDash([4,10]);
      ctx.lineDashOffset=-Math.floor(time*22);
      ctx.strokeStyle='#faffec';
      ctx.lineWidth=1.5;
      ctx.stroke();
      ctx.restore();
    }
  };
  const item=(id,x,y,size=18,alpha=1)=>{
    const img=bank.items?.[id];
    if (!img) return;
    ctx.globalAlpha=alpha;
    ctx.drawImage(img,Math.round(x-size/2),Math.round(y-size/2),size,size);
    ctx.globalAlpha=1;
  };
  const w=g.worlds.cavern;
  const sx=(w.spawnX+.5)*S,sy=(w.spawnY+.5)*S;
  if (Math.hypot(p.x-sx,p.y-sy)<S*5 && w.tombChambers?.length) {
    for (const [id,dx,dy] of SHAFT_SIGNS) {
      const x=sx+dx*S,y=sy+dy*S,a=Math.atan2(dy,dx);
      const v=cavernTrial(g,id);
      if (!v) continue;
      stamp(v.icon,x,y,v.wait||v.complete ? .45 : 1,26);
      arrow(x+18*Math.cos(a),y+18*Math.sin(a),a,14);
      if (v.state.cycle) stamp('seal',x+10,y+6,.95,15);
      caption(v.name.slice(0,2),x,y-15,'#f4dfb8',10);
    }
  }
  for (const id of CHAMBER_IDS) {
    const v=cavernTrial(g,id);
    if (!v||Math.abs(v.x-camX)>hx||Math.abs(v.y-camY)>hy) continue;
    const {x,y,state:a}=v,close=Math.hypot(p.x-x,p.y-y)<5.5*S;
    if (!v.tile.building) stamp('seal',x,y);
    const hot=activeStation(v,p),m=motion(w,v,time,renderer?._a11y?.lowFx);
    const put=(name,cell,alpha=1,size=32)=>stamp(name,...at(v,cell),alpha,size);
    if (id==='vault') {
      for (const d of [-1,1]) {
        stamp('lamp',x+101*d,y-63,.95,29);
        lights?.push({x:x+83*d,y:y-62,r:120,color:'rgba(255,191,89,0.48)'});
      }
      if (close) caption('龙坛 · '+v.hint,x,y-61,'#fff2bd',10);
    } else if (close) {
      lights?.push({x,y:y-110,r:118,color:'rgba(215,211,179,0.35)'});
      caption(v.name,x,y-111);
      caption(v.hint,x,y-96,v.solved?'#ffde8d':'#9bf2e4',10);
      if (!v.wait && id!=='vault') {
        const rewards=Object.keys(v.goods);
        rewards.forEach((k,i)=>item(k,x+(i-(rewards.length-1)/2)*21,y-132));
      }
    }
    if (v.wait||v.complete) {
      stamp(v.icon,x,y-22,.68,24);
      continue;
    }
    lights?.push({x,y,r:128,color:'rgba(148,204,218,0.30)'});
    if (id==='west') {
      cable(v,[...v.tiles,v.tiles[0]],'#d39251',3);
      for (const n of v.tiles) put(n===v.goal?'seal':'plate',n,n===v.goal?1:.76,n===v.goal?32:24);
      const [gx,gy]=at(v,a.stone);
      const [bx,by]=m?at(v,m.prev.stone):[gx,gy];
      if (m && Math.hypot(gx-bx,gy-by)===S) {
        stamp('guardian',bx+(gx-bx)*m.t,by+(gy-by)*m.t-2*Math.sin(m.t*Math.PI));
      } else put('guardian',a.stone);
      for (const action of v.actions) if (!action.reset&&!action.claim) {
        const [ax,ay]=at(v,action.cell),[bx,by]=at(v,a.stone);
        const dir=Math.atan2(by-ay,bx-ax);
        arrow(ax+3*pulse*Math.cos(dir),ay+3*pulse*Math.sin(dir),dir);
      }
    } else if (id==='east') {
      cable(v,[1,3,23,21,1],'#856047',2);
      put('lamp',10);
      put('lamp',14,v.solved?1:.43);
      cable(v,v.ray,v.upper?'#7cf0f5':'#ffb15b',4,true);
      v.tiles.forEach((n,i)=>{
        const turning=m && ((a.mask^m.prev.mask)&(1<<i));
        put(((turning&&m.t<.4?m.prev.mask:a.mask)>>i)&1?'reverse':'mirror',n);
        if (turning) {
          const [mx,my]=at(v,n);
          ctx.beginPath();
          ctx.arc(mx,my,16,m.t*Math.PI,m.t*Math.PI+2);
          ctx.lineWidth=2;
          ctx.strokeStyle='#ffe59a';
          ctx.stroke();
        }
      });
      item('vein_microchip',x,y-2*S,22,v.upper?1:.58);
      item('alloy_plate',x,y+2*S,22,v.upper ? .58 : 1);
    } else if (id==='spring') {
      for (const n of v.tiles) put(a.trail.includes(n)?'pool':'plate',n,1,29);
      cable(v,a.trail,'#2daedb',5,true);
      if (m && m.prev.trail.length && m.prev.trail.length+1===a.trail.length) {
        const [x0,y0]=at(v,m.prev.trail.at(-1)),[x1,y1]=at(v,a.trail.at(-1));
        stamp('pool',x0+(x1-x0)*m.t,y0+(y1-y0)*m.t,1,15);
      }
      put('spout',1);
      put('basin',19,v.filled===2?1:.58);
      for (const n of v.seals) put('lotus',n,1,a.trail.includes(n)?29:22);
    } else if (id==='kiln') {
      cable(v,[16,6,8,18],'#d88d48',3);
      if (m && a.heat>m.prev.heat) cable(v,[16,6,7],'#ffce52',4,true);
      else if (m && a.heat<m.prev.heat) cable(v,[18,8,7],'#8cdeff',4,true);
      put('kiln',7,1,38);
      put('wind',16);
      put('spout',18);
      caption('+3',x-S,y+S+22,'#ffae64');
      caption('−2',x+S,y+S+22,'#91f4f0');
      const heat=m?Math.round(m.prev.heat+(a.heat-m.prev.heat)*m.t):a.heat;
      for (let h=1;h<=7;h++) {
        const px=x+(h-4)*18;
        stamp(h<=heat?'seal':'plate',px,y-2*S,1,19);
        if (h===v.targets[a.mark]) arrow(px,y-2*S-14,Math.PI/2,14);
      }
      lights?.push({x,y:y-S,r:50+a.heat*7,color:'rgba(255,126,58,0.35)'});
    } else {
      stamp('dragon',x,y-34,v.solved?1:.92,36);
      for(let j=0;j<4;j++) stamp(j<v.seals?'seal':'plate',x+(j-1.5)*22,y+25,1,22);
    }
    for (const a of v.actions) {
      if (a.reset) put('reset',a.cell,.88,24);
      if ((a.reset||a.undo) && hot!==a) continue;
      const ready=hot===a || a.claim;
      put(ready?'active':'choice',a.cell,ready ? .97 : .5+.12*pulse,ready?37:31);
    }
    if (hot?.claim || (v.solved&&!v.guarded)) arrow(x,y-23-3*pulse,Math.PI/2,18);
  }
  ctx.restore();
}
