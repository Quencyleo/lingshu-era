// 三座近地前哨的舰装与战术标记。运行时与星港使用同一套图。
import { ramp, MAT } from './pixelKernel.js';
import { art, box, face, stroke, rivet, gem, metal, ink, ice, bronze, gold, jade } from './pixelCraft.js';
import { FRONTS, snareDuration, snareRadius, snareHull } from './spaceFront.js';

const slate=ramp('#51657f'), deep=ramp('#37485f'), pearl=ramp('#c0ccd6'), rust=ramp('#ca5f43');
const beam=ramp('#6b66d5'), glass=ramp('#20989b'), ultramarine=ramp('#365bad'), ruby=ramp('#dd375b');
const cache=new Map();
const spark=MAT.SPARKLE;

function prism(s,x,y,w,h,p,part) {
  const cut=Math.min(6,Math.floor(Math.min(w,h)/3));
  const points=(a,b,c,d)=>[a+cut,b,c-cut,b,c,b+cut,c,d-cut,c-cut,d,a+cut,d,a,d-cut,a,b+cut];
  face(s,points(x,y,x+w,y+h),p.dk,part,metal);
  face(s,points(x+1,y+1,x+w-1,y+h-3),p.md,part,metal);
  face(s,points(x+1,y+1,x+w-3,y+h-6),p.b,part,metal);
  stroke(s,[x+1,y+h-cut-2,x+1,y+cut,x+cut,y+1,x+w-cut,y+1],p.lt,2,part,metal);
  s.rect(x+cut+1,y+1,Math.max(1,Math.floor(w/3)),2,p.hi,part,metal);
}

function radial(x,y,r,a,ys=1) {
  return [Math.round(x+Math.cos(a)*r),Math.round(y+Math.sin(a)*r*ys)];
}
function halo(s,x,y,r,p,part,n=12) {
  for(let i=0;i<n;i++) {
    const a=(i+0.04)*2*Math.PI/n,b=(i+0.96)*2*Math.PI/n;
    const ring=(u,v,d,c)=>face(s,[
      ...radial(x,y+d,u,a,0.8),...radial(x,y+d,u,b,0.8),
      ...radial(x,y+d,v,b,0.8),...radial(x,y+d,v,a,0.8)],c,part,metal);
    ring(r,r-12,7,p.dk);
    ring(r,r-12,4,p.md);
    ring(r,r-12,0,Math.cos(a)+Math.sin(a)>0?p.md:p.b);
    ring(r-2,r-5,0,Math.cos(a)+Math.sin(a)>0?p.b:p.hi);
    const [tx,ty]=radial(x,y,r-9,a+Math.PI/n,0.8);
    s.rect(tx-1,ty-1,3,2,i%3===0?gold.hi:p.lt,part,spark);
  }
}

function core(s,x,y,r,p,part) {
  halo(s,x,y,r,slate,part,8);
  halo(s,x,y-4,r-6,p,part+1,8);
  gem(s,x,y-8,r-12,p,part+2,false);
  gem(s,x-2,y-11,Math.max(3,r-20),ice,part+3,false);
}

function mirror() {
  return art(224,184,s=>{
    for(let i=0;i<8;i++) {
      const a=i*Math.PI/4;
      const convert=(u,v)=>[112+Math.round(Math.cos(a)*u-Math.sin(a)*v),91+Math.round(0.81*(Math.sin(a)*u+Math.cos(a)*v))];
      const blade=(u,v,w,d,c)=>face(s,[...convert(u,v),...convert(w,v),...convert(w,d),...convert(u,d)],c,1,metal);
      blade(13,-7,93,7,deep.md);
      blade(24,-5,93,-1,slate.lt);
      blade(64,-20,103,20,bronze.dk);
      blade(65,-20,102,17,gold.b);
      blade(66,-18,100,16,ultramarine.dk);
      for(let x=67;x<100;x+=8) for(let y=-17;y<16;y+=7) {
        blade(x,y,x+6,y+5,Math.sin(a)+Math.cos(a)>0?ultramarine.md:ultramarine.b);
        blade(x,y,x+6,y+1,y===-10?ice.lt:ultramarine.lt);
      }
      blade(64,-20,102,-18,gold.hi);
      blade(74,-2,105,2,gold.b);
      const [px,py]=convert(62,0);
      rivet(s,px,py,gold,2);
    }
    halo(s,112,91,61,pearl,3,16);
    halo(s,112,92,49,bronze,4);
    for (const [x,y] of [[63,91],[161,91],[112,50],[112,132]]) {
      prism(s,x-10,y-14,20,29,deep,5);
      gem(s,x,y-4,7,gold,6,false);
    }
    core(s,112,91,36,gold,7);
  });
}

function forge() {
  return art(224,186,s=>{
    for (const y of [37,137]) {
      prism(s,14,y-11,157,28,deep,1);
      for (let i=0;i<6;i++) {
        const x=55+i*20;
        box(s,x,y-4,13,14,i%3===0?rust:slate,2,metal);
        s.rect(x+3,y,7,2,ice.lt,2,spark);
      }
    }
    prism(s,26,21,45,142,slate,3);
    for(let i=0;i<5;i++) {
      prism(s,16,28+i*26,20,23,pearl,4);
      box(s,21,32+i*26,10,11,glass,4,metal);
    }
    prism(s,42,31,20,124,bronze,5);
    for(let i=0;i<11;i++) s.rect(47,39+10*i,10,4,deep.dk,5,metal);
    for (let row=0;row<2;row++) {
      const y=row?127:13;
      prism(s,61,y,126,40,pearl,6);
      prism(s,87,y+4,84,23,glass,7);
      for(let i=0;i<4;i++) box(s,94+i*18,y+9,12,8,i===2?gold:deep,7,metal);
      prism(s,163,y+6,42,45,rust,8);
      prism(s,172,y+11,28,29,slate,8);
      for(let i=0;i<3;i++) s.rect(178,y+16+i*6,14,2,ice.hi,8,spark);
    }
    for(const x of [91,139,178]) {
      prism(s,x-10,54,20,20,slate,9);
      prism(s,x-10,108,20,24,slate,9);
      s.rect(x-6,67,12,5,glass.lt,9,spark);
      s.rect(x-6,109,12,4,glass.hi,9,spark);
    }
    prism(s,22,149,50,30,rust,9);
    prism(s,31,153,28,21,slate,9);
    for(let i=0;i<2;i++) s.rect(37,158+i*6,14,2,ice.hi,9,spark);
    prism(s,46,59,50,66,deep,10);
    core(s,74,92,30,jade,11);
    stroke(s,[106,89,135,89,140,94,165,94],jade.lt,3,12,spark);
    for(const x of [112,140,167]) gem(s,x,91,6,jade,13,false);
  });
}

function lance() {
  return art(236,190,s=>{
    for (const k of [-1,1]) {
      const fin=(a,b,c)=>face(s,[24,95+k*22,38,95+k*a,75,95+k*b,122,95+k*c,83,95+k*14],k<0?pearl.b:slate.md,1,metal);
      fin(77,86,39);
      stroke(s,[32,95+k*32,43,95+k*69,71,95+k*73,103,95+k*38],beam.md,11,2,metal);
      stroke(s,[34,95+k*33,44,95+k*69,71,95+k*72],k<0?ice.hi:beam.lt,2,2,metal);
      for(let i=0;i<4;i++) gem(s,53+i*12,95+k*(61-i*7),5,beam,3,false);
    }
    prism(s,14,60,122,69,deep,3);
    for(let i=0;i<2;i++) {
      const y=i?109:50;
      prism(s,64,y,138,31,slate,4);
      prism(s,101,y+4,116,23,pearl,5);
      prism(s,186,y+4,41,22,bronze,6);
      for(let j=0;j<4;j++) box(s,110+j*18,y+8,10,12,beam,7,metal);
      s.rect(112,i?y+1:y+25,108,4,ice.hi,7,spark);
    }
    for(let i=0;i<4;i++) {
      const x=94+i*22;
      stroke(s,[x,92,x+10,87,x+17,95,x+10,103,x,98],beam.lt,4,8,metal);
      s.rect(x+9,88,3,6,ice.hi,8,spark);
    }
    for(const k of [-1,1]) {
      face(s,[89,95+k*38,140,95+k*47,172,95+k*86,134,95+k*69],slate.md,8,metal);
      stroke(s,[109,95+k*44,138,95+k*52,161,95+k*77],k<0?beam.lt:beam.b,5,8,metal);
      gem(s,138,95+k*56,5,beam,8,false);
    }
    core(s,62,95,37,beam,9);
    prism(s,9,73,20,38,gold,14);
    s.rect(10,80,6,18,beam.hi,14,spark);
  });
}

function drone(relief) {
  return art(82,66,s=>{
    const m=relief?jade:ruby;
    for(const y of [11,44]) {
      prism(s,10,y,45,14,slate,1);
      box(s,7,y+1,20,10,m,2,metal);
      s.rect(6,y+2,3,6,m.hi,2,spark);
    }
    for (const y of [10,47]) prism(s,37,y,36,11,m,2);
    face(s,[18,23,45,12,72,33,48,54,18,43],deep.md,3,metal);
    face(s,[17,23,45,11,72,30,22,37],pearl.b,3,metal);
    stroke(s,[18,23,45,11,68,27],ice.hi,2,3,metal);
    gem(s,41,33,13,m,4,false);
    box(s,57,27,18,12,m,4,metal);
  });
}
function siege() {
  return art(132,86,s=>{
    for(const k of [-1,1]) {
      face(s,[25,43,8,43+k*36,45,43+k*31,96,43+k*14],slate.md,1,metal);
      face(s,[12,43+k*31,45,43+k*27,78,43+k*15,23,43+k*17],ruby.b,2,metal);
      stroke(s,[14,43+k*31,45,43+k*27,76,43+k*16],k<0?rust.hi:ruby.lt,2,2,metal);
    }
    for(const k of [-1,1]) {
      face(s,[65,43+k*11,104,43+k*17,122,43+k*36,90,43+k*27],deep.b,2,metal);
      stroke(s,[78,43+k*16,104,43+k*20,114,43+k*30],bronze.lt,3,2,metal);
    }
    prism(s,19,24,72,40,deep,3);
    for(let i=0;i<4;i++) prism(s,31+i*12,26,10,33,bronze,4);
    face(s,[75,22,110,28,126,43,108,59,73,63],ruby.md,5,metal);
    face(s,[75,22,110,28,126,43,82,39],ruby.lt,5,metal);
    gem(s,91,43,12,rust,6,false);
    box(s,10,33,17,21,rust,6,metal);
    s.rect(7,36,5,11,gold.hi,6,spark);
  });
}
function shard() {
  return art(74,38,s=>{
    face(s,[8,16,15,5,45,7,60,14,40,31,15,29],glass.md,1,metal);
    stroke(s,[9,13,16,5,42,8],ice.hi,3,1,metal);
    face(s,[6,19,21,10,47,10,68,19,42,26,18,26],glass.md,1,metal);
    face(s,[14,18,27,10,47,10,68,19],ice.b,1,metal);
    face(s,[18,19,30,15,56,16,68,19],ice.hi,1,spark);
    stroke(s,[12,6,28,19,12,31],gold.b,3,2,metal);
    stroke(s,[20,22,39,28,59,31],jade.md,3,2,metal);
    gem(s,21,18,6,jade,3,false);
  });
}

function snare() {
  return art(94,94,s=>{
    for(let i=0;i<4;i++) {
      const a=i*Math.PI/2;
      const at=(x,y)=>[47+Math.round(x*Math.cos(a)-y*Math.sin(a)),47+Math.round(x*Math.sin(a)+y*Math.cos(a))];
      const upper=i<2;
      face(s,[...at(-13,-19),...at(-11,-37),...at(0,-42),...at(13,-35),...at(14,-17)],deep.md,1,metal);
      face(s,[...at(-10,-27),...at(-7,-36),...at(0,-40),...at(10,-34),...at(8,-28)],upper?bronze.lt:bronze.b,2,metal);
      stroke(s,[...at(-7,-27),...at(0,-32),...at(8,-26)],ruby.lt,4,2,metal);
      face(s,[...at(-35,-30),...at(-33,-13),...at(-11,-20),...at(-18,-37)],slate.dk,3,metal);
      face(s,[...at(-36,-34),...at(-34,-17),...at(-17,-19),...at(-20,-34)],upper?rust.b:rust.dk,4,metal);
      stroke(s,[...at(-33,-21),...at(-33,-31),...at(-22,-31)],upper?gold.hi:rust.lt,3,4,metal);
      gem(s,...at(-26,-24),4,ruby,5,false);
    }
    core(s,47,51,27,ruby,6);
    stroke(s,[38,42,47,34,56,42],gold.lt,2,10,spark);
    s.rect(44,39,5,14,ice.hi,10,spark);
  });
}

const builders={mirror,forge,lance,siege,snare,drone:()=>drone(false),medic:()=>drone(true),shard};
export function frontSprite(id) {
  if (!cache.has(id)) cache.set(id,builders[id]());
  return cache.get(id);
}
export function registerFrontArt(bank) {
  if (bank.items) for (const [key,id] of Object.entries(seals)) bank.items['orbit_'+id]=swordBadge(key);
  for(const id of Object.keys(builders)) bank.shipModules['front_'+id]=frontSprite(id);
}

const line=(c,a,b,color,width,dash=[])=>{
  c.setLineDash(dash); c.beginPath(); c.moveTo(a.x,a.y); c.lineTo(b.x,b.y);
  c.strokeStyle=color; c.lineWidth=width; c.stroke();
  c.setLineDash([]);
};
function ring(c,p,r,color,width,portion=1) {
  c.beginPath(); c.arc(p.x,p.y,r,-Math.PI/2,Math.PI*(2*portion-0.5));
  c.strokeStyle=color; c.lineWidth=width; c.stroke();
}
function stamp(ctx,key,point,a=0,scale=1) {
  const sprite=frontSprite(key);
  const w=Math.round(sprite.width*scale/2), h=Math.round(sprite.height*scale/2);
  ctx.save();
  ctx.translate(Math.round(point.x),Math.round(point.y));
  ctx.rotate(a);
  ctx.drawImage(sprite,-Math.round(w/2),-Math.round(h/2),w,h);
  ctx.restore();
}
export function renderFront(ctx,sb) {
  const hero=sb.flagship,guard=hero.swordGuard;
  if (guard) {
    ctx.save();
    ctx.imageSmoothingEnabled=false;
    ring(ctx,hero,80,'#78f2e68c',1.5,guard.time/guard.duration);
    for(let i=0;i<guard.count;i++) {
      const a=guard.angle+i*2*Math.PI/guard.count;
      stamp(ctx,'shard',{x:hero.x+Math.cos(a)*63,y:hero.y+Math.sin(a)*63},a+Math.PI/2);
    }
    ctx.restore();
  }
  const f=sb.front;
  if (!f) return;
  ctx.save();
  ctx.imageSmoothingEnabled=false;
  ctx.lineJoin='round';
  ctx.textAlign='center';
  ctx.font='600 12px sans-serif';
  const red='#ff807f',teal='#69f1ce', gold='#fcd572', pulse=0.5+0.5*Math.sin(f.time*5);
  for(const p of f.stations) {
    const foe=p.status==='hostile', color=foe?red:teal, off=p.status==='ruin';
    if (off) {
      ctx.globalAlpha=0.31;
      stamp(ctx,p.id,p,-0.23);
      ctx.globalAlpha=1;
      continue;
    }
    if (foe) {
      line(ctx,p,sb.boss,'#ec577259',3,[9,8]);
      ctx.setLineDash([8,6]);
      ring(ctx,p,110,'#65ead0ab',2);
      ctx.setLineDash([]);
      if (f.capturing) ring(ctx,p,110,teal,5,f.progress);
      else if (f.approach) line(ctx,sb.flagship,p,'#b9fdd5a8',2,[6,7]);
      if (p.id==='mirror' && p.cooldown<1) ring(ctx,p,152,red,2+3*pulse);
      if (p.wave>0) {
        ring(ctx,p,p.wave,'#ff664745',28);
        ring(ctx,p,p.wave,red,4);
        ring(ctx,p,p.wave+5,gold,1);
      }
    }
    if (p.id==='lance' && (p.ray>0 || (foe && p.cooldown<=1.5))) {
      const end=foe?{x:p.x+Math.cos(p.angle)*4300,y:p.y+Math.sin(p.angle)*4300}:sb.boss;
      line(ctx,p,end,foe?'#ff405b36':'#3deab644',foe?56:16);
      line(ctx,p,end,color,p.ray>0?27:3,p.ray>0?[]:[12,8]);
      if (p.ray>0) line(ctx,p,end,'#fffedd',8);
    }
    stamp(ctx,p.id,p,p.id==='lance'?p.angle:p.id==='mirror'?f.time*0.09:0);
    if (p.flash>0) ring(ctx,p,52,'#fff5cf',4);
    ring(ctx,p,60,'#03172bc9',7);
    ring(ctx,p,60,color,4,p.hp/p.maxHp);
    const label=f.id==='watch'?'◆'.repeat(p.hp):FRONTS[p.id].name+(foe?' · 敌':' · 援');
    ctx.lineWidth=3; ctx.strokeStyle='#030e1e'; ctx.strokeText(label,p.x,p.y+80);
    ctx.fillStyle=color; ctx.fillText(label,p.x,p.y+80);
  }
  for(const p of f.pods) {
    if (p.hp<=0) continue;
    if (p.kind==='snare') {
      const target=sb.coop && !sb.coop.isRunHost ? sb.coop.hostFlagship || hero : hero;
      const danger=Math.hypot(target.x-p.x,target.y-p.y)<=snareRadius;
      const color=danger?red:gold;
      const remain=Math.min(1,Math.max(0,p.eta/snareDuration));
      ctx.setLineDash([14,8]);
      ring(ctx,p,snareRadius,danger?'#ff7454d6':'#e9bf747f',2);
      ctx.setLineDash([]);
      ring(ctx,p,snareRadius,'#ff513218',12);
      if (danger) line(ctx,p,target,'#fd776781',2,[6,6]);
      stamp(ctx,p.kind,p,f.time*.75);
      ring(ctx,p,26,'#07141dfe',6);
      ring(ctx,p,26,red,3,p.hp/snareHull(f.level));
      ring(ctx,p,34,gold,2+pulse,remain);
      const msg='锁舰雷 '+(Math.max(1,Math.ceil(p.eta*10))/10).toFixed(1);
      ctx.lineWidth=3; ctx.strokeStyle='#07141d'; ctx.strokeText(msg,p.x,p.y+51);
      ctx.fillStyle=color; ctx.fillText(msg,p.x,p.y+51);
      continue;
    }
    const enemy=p.kind!=='medic';
    const target=p.kind==='siege'?f.stations[p.target]:enemy?sb.boss:sb.flagship;
    line(ctx,p,target,enemy?'#ff7c7c94':'#69f1ce78',1.5,[6,6]);
    stamp(ctx,p.kind,p,p.angle);
    if (enemy) ring(ctx,p,p.kind==='siege'?30:22,red,1+pulse);
  }
  ctx.restore();
}

export function frontRadar(ctx,sb,sx,sy) {
  if (!sb.front) return;
  ctx.save();
  for (const p of [...sb.front.stations,...sb.front.pods]) {
    if (p.hp<=0) continue;
    const color=p.status==='friendly'||p.kind==='medic'?'#68efcc':p.kind?'#ff8f94':'#ffd254';
    const mark={x:sx(p.x),y:sy(p.y)};
    ring(ctx,mark,p.kind?2:4,color,1.5);
  }
  ctx.restore();
}

const seals={Lmb:'twins',F:'guard',Rmb:'edge'};
const sealCache=new Map();
function seal(s,id) {
  const blade=(x,y,u,v,p,n)=>{
    const dx=u-x,dy=v-y,d=Math.hypot(dx,dy),a=-dy/d,b=dx/d;
    const pt=(r,w)=>[Math.round(x+r*dx+a*w),Math.round(y+r*dy+b*w)];
    face(s,[...pt(0,-3),...pt(0.78,-2),u,v,...pt(0.8,3),...pt(0,3)],p.md,n,metal);
    face(s,[...pt(0,-2),...pt(0.76,-2),u,v,...pt(0,0)],p.lt,n,metal);
    stroke(s,[...pt(0,-1),...pt(0.83,-1)],p.hi,1,n,spark);
    const span=id==='guard'?2:4;
    stroke(s,[...pt(0,-span),...pt(0,span)],gold.b,2,n,metal);
    gem(s,x,y,2,gold,n,false);
  };
  if (id==='twins') {
    blade(6,19,20,3,ice,1);
    blade(14,25,28,9,jade,2);
  } else if (id==='guard') {
    for(let i=0;i<6;i++) {
      const a=i*Math.PI/3;
      const [x,y]=radial(15.5,15.5,9,a), [u,v]=radial(15.5,15.5,12,a+0.87);
      blade(x,y,u,v,i%2?ice:jade,i+1);
    }
    gem(s,16,16,5,jade,8,false);
  } else {
    stroke(s,[4,14,14,10,25,7,11,16],beam.b,2,1,metal);
    stroke(s,[17,25,24,17,26,9],ice.lt,2,1,metal);
    blade(9,23,28,5,ice,2);
    stroke(s,[4,24,10,21,7,27],gold.lt,2,3,metal);
  }
}
export function swordBadge(key) {
  const id=seals[key];
  if (!id) return null;
  if (!sealCache.has(id)) sealCache.set(id,art(32,32,s=>seal(s,id),'icon32'));
  return sealCache.get(id);
}
