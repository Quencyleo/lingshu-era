// 卷轴可由轴色、缀饰和卷心纹样辨认。灵核记号沿用掉落本身的色谱。
import { MAT, ramp, PALETTES } from './pixelKernel.js';
import { art, face, stroke, box, gem, metal, ink, jade, lacquer, ice, gold, ember, water } from './pixelCraft.js';

const violet=ramp('#9966ed'), paper=ramp('#fee3a5'), green=PALETTES.foliage;
const cut=(s,x,y,r,p)=>gem(s,x,y,r,p,3,false);
const SCROLLS={
  fireball:[ember,lacquer],
  sword_rain:[ice,jade],
  heal_array:[jade,green],
  lightning:[gold,water],
  meteor:[gold,lacquer],
  star_domain:[ice,violet],
};

function scroll(s,id) {
  const [thread,silk]=SCROLLS[id];
  // 迎光卷边，背光的轴和流苏各自压住一侧，卷心为深染的丝帛。
  face(s,[8,5,24,5,24,13,26,23,23,27,7,26,5,17],paper.md,1);
  face(s,[8,6,24,6,23,14,24,23,7,23,5,17],paper.b,1);
  face(s,[9,6,23,6,22,14,23,23,8,23,7,17],silk.md,1);
  face(s,[8,6,22,6,21,12,8,19,7,16],silk.b,1);
  stroke(s,[9,8,8,17,9,22],thread.lt,1,1);
  stroke(s,[22,9,21,15,22,22],paper.md,1,1);
  for(const [x,y] of [[4,4],[5,23]]) {
    box(s,x-1,y+1,24,3,ink,2,metal,1);
    box(s,x+2,y,18,5,silk,2,metal,1);
    for(const end of [x+1,x+19]) box(s,end,y,3,5,gold,2,metal,1);
    s.rect(x+5,y+1,10,1,paper.lt,2,0);
  }
  stroke(s,[26,6,27,14,25,17],gold.md,2,2);
  cut(s,26,13,2,gold);
  stroke(s,[25,16,25,20,28,20,27,16],silk.b,2,2);
  s.line(25,16,25,20,thread.lt,3,0);
  if(id==='fireball') {
    face(s,[10,19,10,14,12,15,15,8,16,13,19,11,20,18,17,22,13,22],ember.b,3);
    face(s,[11,18,15,12,15,16,17,14,18,19,14,21],gold.lt,3);
    cut(s,14,18,2,paper);
  } else if (id==='sword_rain') {
    for(const k of [-1,1]) {
      stroke(s,[15+4*k,11,15+3*k,15,15+2*k,18],ice.b,2,2,metal);
      stroke(s,[15+4*k,11,15+3*k,14],ice.hi,1,2,metal);
    }
    face(s,[14,11,16,11,16,19,15,22,14,19],ice.hi,3,metal);
    s.line(12,12,18,12,gold.lt,3,metal);
    s.line(15,10,15,11,gold.hi,3,metal);
  } else if (id==='heal_array') {
    for(const k of [-1,1]) {
      face(s,[15,20,10+5*(k+1),17,10+5*(k+1),12,15,15],jade.lt,3);
      stroke(s,[15,20,15+4*k,16,15+5*k,13],jade.hi,1,3);
      stroke(s,[15,21,15+4*k,21,15+5*k,20],gold.b,1,3);
    }
    cut(s,15,14,4,gold);
    cut(s,15,13,2,paper);
  } else if (id==='lightning') {
    face(s,[16,9,20,9,16,14,20,14,11,22,14,17,10,17],gold.b,2,metal);
    stroke(s,[17,10,12,16,17,15,12,21],gold.hi,2,3,metal);
    stroke(s,[16,10,12,15,14,15],ice.hi,1,3,MAT.SPARKLE);
  } else if (id==='meteor') {
    face(s,[10,17,19,9,18,14,21,12,16,21],ember.b,2);
    stroke(s,[11,16,17,11,14,16,19,14],gold.b,2,2,metal);
    cut(s,13,18,4,ink);
    cut(s,13,18,3,ember);
    cut(s,13,18,2,gold);
    s.line(10,16,14,12,paper.hi,3,MAT.SPARKLE);
  } else {
    stroke(s,[10,16,12,12,18,12,20,16,18,19,12,19,10,16],violet.lt,2,2,metal);
    cut(s,15,15,4,ice);
    s.line(15,10,15,21,paper.hi,3,MAT.SPARKLE);
    s.line(10,15,20,15,paper.hi,3,MAT.SPARKLE);
    s.line(15,12,15,17,ice.hi,3,MAT.SPARKLE);
  }
}

function crown(s,key) {
  const band=key==='frost'?ice:key==='dragon'?violet:gold;
  for(const k of [-1,1]) {
    const side=(points)=>points.map((u,i)=>i%2?u:16+u*k);
    const main=k===-1?band.lt:band.b;
    if (key==='bronze') {
      face(s,side([2,10,8,9,12,4,11,11,5,14]),main,2,metal);
      stroke(s,side([1,12,9,12,12,8]),jade.b,2,2,metal);
      stroke(s,side([4,10,9,9,12,5]),gold.hi,1,2,metal);
      face(s,side([12,13,13,13,13,18,11,16]),gold.b,2,metal);
    } else if(key==='frost') {
      face(s,side([2,12,5,4,8,13]),main,2,metal);
      stroke(s,side([4,12,12,8,10,13,6,14]),k<0?ice.lt:water.md,2,2,metal);
      stroke(s,side([11,11,7,12,5,7]),k<0?ice.hi:ice.b,1,2,metal);
      cut(s,16+11*k,17,2,k<0?ice:water);
    } else {
      face(s,side([1,13,5,6,13,4,9,8,13,8,7,15]),main,2,metal);
      stroke(s,side([5,13,8,9,12,8]),violet.hi,1,2,metal);
      stroke(s,side([3,11,7,6,11,5]),gold.lt,2,2,metal);
      stroke(s,side([9,15,12,13,12,17]),ember.b,2,2,metal);
    }
    stroke(s,side([3,26,10,25,12,22]),band.b,2,2,metal);
    stroke(s,side([5,25,10,24,11,23]),band.hi,1,2,MAT.SPARKLE);
  }
  cut(s,16,10,5,ink);
  cut(s,16,10,4,band);
  cut(s,16,10,2,key==='dragon'?ember:jade);
  cut(s,16,26,2,band);
}

export function registerSpoilArt(bank) {
  for(const key of Object.keys(SCROLLS)) bank.items['scroll_'+key]=art(32,32,s=>scroll(s,key),'icon32');
  for(const key of ['bronze','frost','dragon']) bank.items['crown_'+key]=art(32,32,s=>crown(s,key),'icon32');
}

const CRESTS=Object.freeze({
  boss_core_bronze:'crown_bronze',
  boss_core_frost:'crown_frost',
  boss_core_dragon:'crown_dragon',
});

export function isTrophy(drop) {
  const id=drop.itemId;
  return !!drop.trophySource || Object.hasOwn(CRESTS,id)
    || (typeof id==='string' && id.startsWith('scroll_') && Object.hasOwn(SCROLLS,id.slice(7)));
}

// 仅依赖已渲染的坐标，客户端的落点动画与本地真实抛物线均可复用。
export function drawTrophy(ctx,renderer,game,drop,sprite,x,y,moving) {
  const crest=Object.hasOwn(CRESTS,drop.itemId) && renderer.sprites.items[CRESTS[drop.itemId]];
  const sz=crest && !moving?22:20;
  if (crest && !moving) ctx.drawImage(crest,x-19,y-33,38,38);
  ctx.drawImage(sprite,x-sz/2,y-sz+2,sz,sz);
  if (moving || !game.mouse) return;
  const d=(game.mouse.worldX-x)**2+(game.mouse.worldY-y+sz/2-2)**2;
  if (d<144 && d<(renderer._hoverTrophy?.d??Infinity)) renderer._hoverTrophy={drop,d};
}

export function drawTrophyHint(ctx,game,hint,width,height) {
  const {x:mx,y:my}=game.mouse;
  if (!hint || !Number.isFinite(mx) || !Number.isFinite(my)) return;
  const size=Math.round(14*Math.min(1.5,Math.max(.85,game.a11y?.fontScale || 1)));
  ctx.save();
  ctx.textAlign='center';
  ctx.textBaseline='middle';
  ctx.strokeStyle='rgba(10,18,29,.94)';
  ctx.lineWidth=3.5;
  ctx.lineJoin='round';
  ctx.font='bold '+size+'px "Microsoft YaHei", sans-serif';
  const span=Math.min(width-24,Math.max(ctx.measureText(hint.title).width,ctx.measureText(hint.line).width)+6);
  const upper=my<365;
  const nearQuest=upper && mx<span/2+242;
  const left=nearQuest?Math.max(234,mx+30):mx-span/2;
  const x=Math.round(Math.min(width-span/2-10,Math.max(span/2+10,left+span/2)));
  const offset=nearQuest?-34:my>140+size*2?-48-size:45;
  const y=Math.round(Math.min(height-96-size,Math.max(112,my+offset)));
  ctx.strokeText(hint.title,x,y,span);
  ctx.fillStyle='#ffe4a4';
  ctx.fillText(hint.title,x,y,span);
  if (hint.line) {
    const y2=y+size+5;
    ctx.font='bold '+(size-1)+'px "Microsoft YaHei", sans-serif';
    ctx.strokeText(hint.line,x,y2,span);
    ctx.fillStyle='#e1fff5';
    ctx.fillText(hint.line,x,y2,span);
  }
  ctx.restore();
}
