// 玩家卷轴。施法和持卷瞄准共享落点与选敌规则，所有时钟使用模拟秒。
import { MAT, ramp } from './pixelKernel.js';
import { art, face, stroke, gem, metal, ink, jade, lacquer, ice, gold, ember } from './pixelCraft.js';

const tau=2*Math.PI;
const violet=ramp('#9e64d8');
const RAIN='scroll_sword_rain';
const HEAL='scroll_heal_array';
const STORM='scroll_lightning';
const FIRE='scroll_fireball';
const STONE='scroll_meteor';
const STAR='scroll_star_domain';

const SPECS=Object.freeze({
  [FIRE]:{range:387, speed:430, radius:76, mark:'blaze', cue:'点地引爆 · 灼烧接神雷'},
  [RAIN]:{range:405.6, speed:520, count:8, step:.15, mark:'jade', cue:'扇射穿敌 · 冲刺回剑'},
  [HEAL]:{self:true,radius:280,mark:'leaf',cue:'回春止血 · 神雷结盾'},
  [STORM]:{range:336,radius:160,reach:420,count:5,mark:'volt',cue:'就近落雷 · 灼烧破甲'},
  [STONE]:{range:420,radius:140,delay:.35,mark:'blaze',cue:'预判落点 · 破门灼地'},
  [STAR]:{self:true,range:459,speed:540,radius:280,count:16,step:tau/16,mark:'star',cue:'近身震荡 · 十六剑穿阵'},
});

export function scrollPattern(id) {
  return Object.hasOwn(SPECS,id)?SPECS[id]:null;
}

export function scrollPoint(p,id,x,y) {
  const spec=scrollPattern(id);
  if (!spec || !p) return null;
  const dx=Number.isFinite(x)?x-p.x:Math.cos(p.facing||0)*180;
  const dy=Number.isFinite(y)?y-p.y:Math.sin(p.facing||0)*180;
  const d=Math.hypot(dx,dy), angle=d>.01?Math.atan2(dy,dx):p.facing||0;
  const reach=spec.self?0:Math.min(spec.range,Math.max(0,d));
  return {id,spec,angle,reach,x:p.x+Math.cos(angle)*reach,y:p.y+Math.sin(angle)*reach,
    clipped:!spec.self && d>spec.range+.5};
}

export function swordAngle(aim,i) {
  return aim.angle+(i-(aim.id===RAIN?(aim.spec.count-1)/2:0))*aim.spec.step;
}

// 先选云下距离准星最近的五个活目标，再由同一组对象做命中提示和伤害。
export function thunderTargets(p,aim,enemies) {
  const {radius,reach,count}=aim.spec;
  const hits=[];
  for (const en of enemies) {
    if (!(en?.hp>0) || en._burrowed || en._riftDespawnPending || en.dropPodTimer>0) continue;
    const dist=(en.x-aim.x)**2+(en.y-aim.y)**2;
    if (dist>radius*radius || (en.x-p.x)**2+(en.y-p.y)**2>reach*reach) continue;
    let i=hits.length;
    while(i>0 && hits[i-1].dist>dist) i--;
    if (i>=count) continue;
    hits.splice(i,0,{dist,en});
    if (hits.length>count) hits.pop();
  }
  return hits.map(h=>h.en);
}

export function scrollPrompt(g,aim) {
  const p=g.player;
  if (aim.blocked) return aim.blocked;
  const cd=Math.max(0,p.scrollCd||0);
  if (aim.id===RAIN && g._swordRainLayer===(g.activeLayer||'surface') && !g._swordRecallUsedForCast && g.swordRainWindow>0) {
    return '冲刺回剑  '+g.swordRainWindow.toFixed(1)+' 秒';
  }
  const shield=Math.max(0,g.healArrayWindow||0);
  if ((aim.id===HEAL || aim.id===STORM) && shield>0 && !(g._thunderShieldComboCd>0)) {
    return (cd>0?'调息 '+cd.toFixed(1)+'  ·  ':'')+'神雷结盾 '+shield.toFixed(1)+' 秒';
  }
  if (cd>0) return '调息  '+cd.toFixed(1)+' 秒';
  if (aim.insufficient) return '灵气不足  '+Math.floor(p.qi)+' / '+aim.cost;
  if (aim.id===STORM && aim.targets?.length) {
    const burn=aim.targets.some(t=>t.burnTimer>0);
    return (burn?'雷火破甲':'神雷锁定')+'  '+aim.targets.length+' / '+aim.spec.count;
  }
  if (aim.clipped && aim.id!==RAIN) return '已到最远落点';
  return aim.spec.cue;
}
const tones={blaze:ember,jade,leaf:jade,volt:gold,star:violet};
function seal(s,key) {
  const p=tones[key];
  if (key==='leaf') {
    face(s,[15,22,7,20,3,9,10,11,16,19],jade.b,1);
    face(s,[16,21,24,18,28,8,21,11,16,18],jade.md,1);
    stroke(s,[4,10,10,12,15,20],jade.hi,2);
    stroke(s,[27,9,22,12,18,19],jade.lt,2);
    stroke(s,[16,26,13,18,16,6,19,18,16,26],gold.lt,3,2);
    stroke(s,[13,17,16,5,16,21],gold.hi,2,2);
    return;
  }
  if (key==='volt') {
    face(s,[15,3,24,3,17,13,25,13,8,29,13,18,5,18],gold.b,1,metal);
    stroke(s,[20,4,9,16,21,15,10,26],gold.lt,3,1,metal);
    stroke(s,[16,4,6,16,12,16],gold.hi,3,2,metal);
    stroke(s,[14,21,22,14,14,14],gold.md,2,2,metal);
    stroke(s,[13,24,20,18],gold.md,2,2,metal);
    stroke(s,[19,5,12,14,19,14],ice.hi,2,2,MAT.SPARKLE);
    return;
  }
  if(key==='star') {
    for(let i=0;i<4;i++) {
      const a=i*tau/4;
      const q=(x,y)=>[16+Math.round(x*Math.cos(a)-y*Math.sin(a)),16+Math.round(x*Math.sin(a)+y*Math.cos(a))];
      face(s,[...q(0,-13),...q(6,-4),...q(0,0),...q(-6,-4)],i===1||i===2?p.md:p.lt,1,metal);
      stroke(s,[...q(0,-11),...q(-3,-4)],i===1||i===2?p.b:p.hi,2,1,metal);
    }
    gem(s,16,16,6,ice,2,false);
    return;
  }
  if (key==='jade') {
    face(s,[3,11,11,4,22,4,28,16,21,28,11,28,3,21,12,23,20,16,12,9],jade.md,1,metal);
    stroke(s,[4,11,12,5,20,5,27,16],jade.lt,3,1,metal);
    stroke(s,[5,10,12,5,17,5],ice.hi,2,1,MAT.SPARKLE);
    stroke(s,[14,11,19,16,14,21],ice.b,3,1,metal);
    gem(s,7,16,3,gold,2,false);
    return;
  }
  face(s,[10,27,6,21,8,12,11,15,15,4,19,12,23,9,26,21,21,27],lacquer.b,1,metal);
  face(s,[9,24,9,15,12,18,15,6,19,18,23,14,23,22,18,27,12,27],ember.b,2,metal);
  face(s,[10,22,15,12,16,19,20,18,20,24,15,27],gold.lt,2,metal);
  stroke(s,[23,11,22,21,17,25],ember.md,2,2);
  stroke(s,[8,13,10,19,15,8,14,17],gold.lt,3,2);
  stroke(s,[11,19,14,13,13,22],gold.hi,2,2,MAT.SPARKLE);
}

function comet(s) {
  face(s,[4,26,3,19,11,8,11,14,19,5,16,13,28,3,24,13,28,11,23,20,12,29],lacquer.md,1);
  face(s,[5,23,7,17,10,12,9,17,15,10,15,15,26,6,19,17,26,14,14,26],ember.b,1);
  stroke(s,[11,22,13,15,15,18,23,10],gold.b,3,1);
  stroke(s,[16,22,20,18,24,17],ember.b,2,1);
  stroke(s,[6,19,11,11,11,15,18,8],gold.hi,2,2,MAT.SPARKLE);
  stroke(s,[18,14,25,7],gold.lt,2,2,MAT.SPARKLE);
  face(s,[4,19,11,14,18,17,18,24,12,28,6,26],ink.b,2,metal);
  face(s,[4,20,11,14,17,17,14,20,10,21,5,25],lacquer.b,2,metal);
  stroke(s,[4,21,8,16,13,15,16,17],gold.lt,2,2,MAT.SPARKLE);
  stroke(s,[10,17,12,21,9,23,13,27],ember.b,2,2,metal);
  stroke(s,[6,19,10,17,12,21],gold.hi,1,2,MAT.SPARKLE);
  s.line(14,24,17,22,ember.md,2,metal,2);
}

function blade(s,p) {
  face(s,[3,29,7,19,20,7,25,12,13,25],p.md,1,metal);
  face(s,[3,29,7,20,20,7,23,9],p.lt,1,metal);
  stroke(s,[6,23,20,8,23,9],ice.hi,2,2,MAT.SPARKLE);
  stroke(s,[5,27,20,12],ice.b,2,2,metal);
  stroke(s,[21,11,26,5],ink.dk,6,2,metal);
  stroke(s,[21,11,26,5],p.b,3,2,metal);
  stroke(s,[14,5,20,8,24,12,27,18],gold.dk,3,2,metal);
  stroke(s,[14,5,20,8,24,12],gold.lt,3,2,metal);
  stroke(s,[14,5,20,7,24,11],gold.hi,1,3,MAT.SPARKLE);
  gem(s,26,5,2,gold,3,false);
  stroke(s,[6,22,14,14,19,10],ice.hi,2,3,MAT.SPARKLE);
  stroke(s,[21,13,13,23],p.dk,2,3,metal);
}

// 每枚弧片采用同一透光金线与色边，两侧留缝，指引范围时不遮住阵中的敌我。
function band(s,p) {
  face(s,[3,14,7,11,14,10,25,12,29,14,24,18,8,17],ink.md,1,metal);
  face(s,[3,13,7,11,14,10,25,12,29,14,25,15,12,13,6,15],p.lt,2,metal);
  stroke(s,[6,15,12,14,23,15,26,15],p.b,2,2,metal);
  stroke(s,[5,13,8,11,16,11,21,12],p.hi,2,2,MAT.SPARKLE);
  stroke(s,[5,14,8,13,12,13],ice.hi,2,2,MAT.SPARKLE);
  s.line(8,14,12,14,ice.hi,2,MAT.SPARKLE);
  stroke(s,[20,15,25,16,28,14],p.dk,2,2,metal);
  stroke(s,[21,13,26,14],p.b,2,2,metal);
  stroke(s,[9,19,14,18,25,20],p.dk,2,2,metal);
  gem(s,15,16,4,ink,2,false);
  gem(s,15,15,3,p,3,false);
  s.line(14,12,14,16,p.hi,3,MAT.SPARKLE);
  if (p===violet) {
    stroke(s,[4,13,9,11,12,11],ice.hi,1,3,metal);
    stroke(s,[18,17,24,17,27,15],ink.dk,2,3,metal);
    s.line(13,14,13,16,ice.lt,3,metal);
  }
}

export function registerScrollArt(bank) {
  for (const key of Object.keys(tones)) bank.items['seal_'+key]=art(32,32,s=>seal(s,key),'icon32');
  for (const key of ['blaze','volt','leaf','star']) bank.items['band_'+key]=art(32,32,s=>band(s,tones[key]),'icon32');
  bank.items.seal_comet=art(32,32,comet,'icon32');
  bank.items.seal_rain=art(32,32,s=>blade(s,jade),'icon32');
  bank.items.seal_domain=art(32,32,s=>blade(s,violet),'icon32');
}

function icon(ctx,sprite,x,y,size) {
  if (sprite) ctx.drawImage(sprite,Math.round(x-size/2),Math.round(y-size/2),size,size);
}

function orbit(ctx,sprite,x,y,r,count,size,offset=0) {
  for(let i=0;i<count;i++) {
    const a=i*tau/count+offset;
    icon(ctx,sprite,x+Math.cos(a)*r,y+Math.sin(a)*r,size);
  }
}

function rangeBand(ctx,sprite,x,y,r,count,phase=0,clip=null) {
  if (!sprite || r<18) return;
  const step=tau/count;
  const width=Math.min(36,Math.round(step*r*.86));
  for (let i=0;i<count;i++) {
    const angle=(i+.5)*step+phase;
    const cx=x+r*Math.cos(angle), cy=y+r*Math.sin(angle);
    if (clip && (cx-clip.x)**2+(cy-clip.y)**2>clip.r**2) continue;
    ctx.save();
    ctx.translate(Math.round(cx),Math.round(cy));
    ctx.rotate(angle+Math.PI/2);
    ctx.drawImage(sprite,-width/2,-5,width,10);
    ctx.restore();
  }
}

export function drawScrollSight(ctx,sprites,p,aim) {
  const {id,spec,angle}=aim;
  const {x,y}=aim.impact || aim;
  const items=sprites.items;
  const mark=items['seal_'+spec.mark];
  if (!mark) return;
  ctx.save();
  const alpha=(aim.blocked || aim.insufficient || p.scrollCd>0) ? .34 : .9;
  ctx.globalAlpha=alpha;
  if (id===RAIN) {
    for(let i=0;i<spec.count;i++) {
      const a=swordAngle(aim,i);
      for(const r of [82,166,260,360]) {
        ctx.globalAlpha=alpha*(r===166?1:.68);
        ctx.save();
        ctx.translate(Math.round(p.x+r*Math.cos(a)),Math.round(p.y+r*Math.sin(a)));
        ctx.rotate(a);
        icon(ctx,mark,0,0,r===166?13:9);
        ctx.restore();
      }
    }
  } else {
    const band=items['band_'+spec.mark];
    ctx.globalAlpha=alpha*.84;
    if (id===STORM) {
      rangeBand(ctx,band,x,y,spec.radius,32,0,{x:p.x,y:p.y,r:spec.reach});
      if (aim.reach+spec.radius>spec.reach) rangeBand(ctx,band,p.x,p.y,spec.reach,80,angle,{x,y,r:spec.radius});
    } else {
      const n=spec.self?48:id===FIRE?16:28;
      rangeBand(ctx,band,x,y,spec.radius,n,id===STAR?angle:0);
      orbit(ctx,mark,x,y,spec.radius,id===STAR?16:spec.self?8:4,12,id===STAR?angle:0);
    }
    if (!spec.self) {
      const d=Math.hypot(x-p.x,y-p.y);
      for(let r=45;r<d-24;r+=40) icon(ctx,mark,p.x+r*Math.cos(angle),p.y+r*Math.sin(angle),8);
    }
    ctx.globalAlpha=alpha;
    if (id===FIRE || id===STONE) icon(ctx,id===FIRE?mark:items.seal_comet,x,y,21);
    if (id===STORM) {
      for(const e of aim.targets) {
        icon(ctx,e.burnTimer>0?items.seal_blaze:mark,e.x,e.y+8,18);
      }
    }
    if (id===HEAL) {
      for(const a of aim.targets) icon(ctx,mark,a.x,a.y+8,15);
    }
    if (id===STAR) orbit(ctx,mark,x,y,85,spec.count,9,angle);
  }
  ctx.restore();
}

export function drawScrollShot(ctx,sprites,pr,game) {
  const {scripture:id,x,y}=pr;
  if (!id || pr.from!=='player') return false;
  if (pr.scrollLayer!==(game.activeLayer || 'surface')) return true;
  const items=sprites.items;
  if (id===STONE) {
    const spec=SPECS[id], fraction=Math.max(0,pr.life/spec.delay);
    ctx.save();
    ctx.globalAlpha=.86;
    rangeBand(ctx,items.band_blaze,x,y,spec.radius,28);
    orbit(ctx,items.seal_blaze,x,y,spec.radius,4,11);
    orbit(ctx,items.seal_blaze,x,y,Math.max(16,spec.radius*fraction),6,10);
    ctx.globalAlpha=1;
    icon(ctx,items.seal_comet,x+139*fraction,y-264*fraction,64);
    ctx.restore();
    return true;
  }
  if (id===FIRE) {
    icon(ctx,items.seal_blaze,x-pr.vx*.031,y-pr.vy*.031,14);
    icon(ctx,items.seal_blaze,x,y,27);
    return true;
  }
  if (id===RAIN || id===STAR) {
    ctx.save();
    ctx.translate(Math.round(x),Math.round(y));
    ctx.rotate(Math.atan2(pr.vy,pr.vx)-3*Math.PI/4);
    icon(ctx,id===RAIN?items.seal_rain:items.seal_domain,0,0,24);
    ctx.restore();
    return true;
  }
  return false;
}

export function drawScrollPrompt(ctx,sprites,g,aim,width,height) {
  const {x,y}=g.mouse;
  if (!Number.isFinite(x) || !Number.isFinite(y)) return;
  ctx.save();
  const caution=aim.blocked || aim.insufficient;
  const text=scrollPrompt(g,aim);
  const size=Math.round(13*Math.max(.88,Math.min(1.4,g.a11y?.fontScale || 1)));
  ctx.font='bold '+size+'px "Microsoft YaHei", sans-serif';
  ctx.textBaseline='middle';
  ctx.textAlign='center';
  const w=Math.min(width-42,ctx.measureText(text).width+8);
  const cx=Math.round(width*.5);
  const cy=Math.max(90,Math.round(height-(Math.abs(x-cx)<w && y>height-148?161:105)));
  ctx.strokeStyle='rgba(12,19,29,.96)';
  ctx.lineWidth=3.2;
  ctx.lineJoin='round';
  ctx.strokeText(text,cx,cy,w);
  ctx.fillStyle=caution?'#ffb49b':'#fff1b5';
  ctx.fillText(text,cx,cy,w);
  icon(ctx,sprites.items[aim.id],cx-w/2-11,cy,20);
  ctx.restore();
}
