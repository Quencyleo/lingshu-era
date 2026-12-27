// 舰上挂架、损伤、武器弹道。船坞预览、主舰和护航单位共用同一组装配坐标。
import { MAT, ramp } from './pixelKernel.js';
import { art, box, face, stroke, gem, rivet, metal, gold, ink, jade, ice, bronze } from './pixelCraft.js';
import { shipArt } from './portArt.js';
import { frontSprite } from './spaceFrontArt.js';
import { HELMS, droneAngle, aimGuide } from './spaceFleet.js';

const steel=ramp('#627b9a'), ivory=ramp('#c0d6df'), deep=ramp('#36435e');
const cobalt=ramp('#3b76c8'), purple=ramp('#9266d5'), red=ramp('#cb5139'), spark=MAT.SPARKLE;
const cache=new Map();
const plate=(s,x,y,w,h,p,part)=>box(s,x,y,w,h,p,part,metal,2);
const line=(s,pts,p,n=2,part=2)=>stroke(s,pts,p,n,part,metal);

function inlet(s,x,y) {
  face(s,[x,y+2,x+9,y,x+23,y+2,x+23,y+9,x+9,y+13,x,y+11],deep.md,1,metal);
  plate(s,x+6,y+1,18,10,steel,2);
  plate(s,x+11,y,4,12,bronze,3);
  s.rect(x,y+3,6,7,jade.b,2,metal);
  s.rect(x,y+4,3,4,ice.hi,2,spark);
  s.rect(x+16,y+3,7,2,ivory.lt,2,metal);
}
function boost() {
  return art(50,36,s=>{
    face(s,[7,8,36,9,44,18,36,27,7,28],deep.md,1,metal);
    inlet(s,5,4);
    inlet(s,5,19);
    plate(s,23,23,15,8,steel,1);
    face(s,[20,16,29,5,43,12,46,17,29,28],cobalt.md,3,metal);
    face(s,[19,16,29,5,43,12,33,15],jade.b,3,metal);
    line(s,[20,16,30,6,42,12],ice.lt);
    gem(s,32,16,7,jade,4,false);
  });
}
function screen() {
  return art(64,28,s=>{
    face(s,[4,10,17,4,48,4,58,12,55,19,44,24,16,24,5,19],deep.md,1,metal);
    for (const x of [6,19,32,45]) {
      face(s,[x,10,x+5,5,x+12,6,x+14,13,x+7,22,x,18],cobalt.md,2,metal);
      face(s,[x,10,x+5,5,x+12,6,x+14,13,x+4,14],steel.b,2,metal);
      line(s,[x+1,10,x+5,6,x+12,7],ice.lt,2,2);
      line(s,[x+2,16,x+6,21,x+12,15],bronze.b,2,2);
    }
    gem(s,32,13,8,gold,3,false);
    gem(s,32,13,4,ice,4,false);
  });
}
function relay() {
  return art(56,32,s=>{
    for (const y of [5,18]) {
      plate(s,8,y,36,9,deep,1);
      plate(s,29,y+1,20,6,steel,2);
      plate(s,41,y,5,8,purple,3);
      s.rect(47,y+2,4,4,purple.lt,3,spark);
      s.line(12,y+1,38,y+1,ivory.lt,2,metal);
    }
    plate(s,15,8,18,16,purple,3);
    for(const x of [18,24,30]) s.rect(x,10,2,11,ivory.lt,3,metal);
    gem(s,12,15,9,bronze,4,false);
    gem(s,12,15,6,purple,5,false);
  });
}
function drone() {
  return art(48,38,s=>{
    face(s,[7,4,25,9,34,17,29,23,8,33,13,20],deep.b,1,metal);
    face(s,[7,4,25,9,34,17,17,14],ivory.b,1,metal);
    face(s,[11,32,30,30,36,27,32,23,24,21],purple.md,2,metal);
    line(s,[18,30,33,26],bronze.b);
    line(s,[7,5,24,10,33,17],ice.lt);
    plate(s,6,14,17,10,purple,2);
    face(s,[18,12,41,18,29,24,15,23],steel.b,2,metal);
    face(s,[18,12,42,18,17,18],ivory.lt,2,metal);
    gem(s,24,17,6,purple,3,false);
    s.rect(4,16,5,5,jade.hi,2,spark);
  });
}
function torpedo() {
  return art(52,24,s=>{
    face(s,[8,4,22,6,27,12,20,19,7,20,12,12],red.md,1,metal);
    line(s,[8,4,21,6],red.lt);
    plate(s,8,8,29,9,steel,2);
    s.line(13,9,34,9,ivory.hi,2,metal);
    face(s,[30,6,41,7,47,12,40,17,30,17],red.b,3,metal);
    face(s,[30,6,41,7,46,12,31,11],gold.lt,3,metal);
    s.rect(4,10,9,4,gold.hi,3,spark);
    s.rect(24,7,3,10,gold.b,3,metal);
  });
}
function drill() {
  return art(54,28,s=>{
    face(s,[8,9,16,5,28,5,38,8,48,12,48,15,37,22,28,23,14,21,8,17],bronze.md,1,metal);
    face(s,[10,11,26,5,33,7,46,12,24,13],gold.lt,1,metal);
    for(let i=0;i<3;i++) {
      const x=12+i*9;
      line(s,[x,5+i,x+6,13,x,21-i],bronze.dk,4,2);
      line(s,[x,6+i,x+5,13,x,20-i],gold.b,2,2);
      line(s,[x+1,6+i,x+4,11],gold.hi,2,2);
    }
    s.rect(8,12,13,3,ice.hi,3,spark);
  });
}
function bolt(long, hue) {
  const n=long?82:42,h=long?26:20,m=h/2;
  return art(n,h,s=>{
    face(s,[4,m-2,10,5,n-13,5,n-5,m-2,n-5,m+2,n-13,h-5,10,h-5,4,m+2],hue.dk,1,metal);
    face(s,[5,m-2,11,6,n-14,6,n-7,m-1,n-19,m+1,5,m+1],hue.b,1,metal);
    s.rect(10,6,n-25,3,hue.lt,1,metal);
    s.rect(11,6,Math.floor(n*.4),2,hue.hi,1,metal);
    if (long) {
      for (const x of [30,39,48]) {
        line(s,[x,m-8,x+5,m,x,m+8],bronze.b,3,2);
        line(s,[x,m-8,x+4,m-1],gold.lt,2,2);
      }
    }
    s.rect(9,m-1,n-18,2,ice.hi,3,spark);
    s.rect(n-14,m-2,5,3,hue.lt,3,metal);
  });
}
function scar() {
  return art(38,26,s=>{
    face(s,[6,10,10,6,26,6,31,10,31,13,26,20,22,20,18,18,11,20,8,16],deep.dk,1,metal);
    line(s,[8,11,10,7,15,9,17,8],bronze.lt,3,1);
    line(s,[12,18,18,16,26,18],ink.dk,3,1);
    line(s,[8,7,16,13,25,7],red.b,3);
    line(s,[13,11,15,14,24,16],gold.b);
    s.rect(14,10,4,4,gold.hi,3,spark);
    rivet(s,23,11,red,3);
  });
}
const sightParts={aim:jade,lock:gold,limit:red,lead:ice};
function sight(key) {
  const p=sightParts[key], outer=key==='lock', lead=key==='lead';
  const n=lead?34:64;
  return art(n,n,s=>{
    for (let i=0;i<4;i++) {
      const xy=(x,y)=>{
        const [u,v]=i===0?[x,y]:i===1?[63-y,x]:i===2?[63-x,63-y]:[y,63-x];
        return lead?[u-15,v-15]:[u,v];
      };
      if (outer) {
        line(s,[...xy(11,21),...xy(11,11),...xy(21,11)],p.b,5,1);
        line(s,[...xy(10,20),...xy(10,10),...xy(21,10)],p.hi,2,1);
      } else if (lead) {
        line(s,[...xy(23,32),...xy(32,23)],p.b,4,1);
        line(s,[...xy(23,31),...xy(31,23)],ice.hi,2,1);
      } else {
        line(s,[...xy(20,18),...xy(25,15),...xy(38,15),...xy(43,18)],p.b,4,1);
        line(s,[...xy(31,5),...xy(31,19)],p.lt,4,2);
        line(s,[...xy(31,7),...xy(31,17)],ice.hi,2,2);
      }
    }
    if (key==='limit') line(s,[21,42,42,21],red.lt,4,3);
    else if (!lead) {
      s.rect(28,28,8,8,p.b,3,metal);
      s.rect(30,30,4,4,ice.hi,3,spark);
    }
  });
}

const canons=new Map();
export function gunBadge(id) {
  if (!canons.has(id)) canons.set(id,art(32,32,s=>{
    const rail=(x,y,w,h,c,k)=>{
      const at=(a,b)=>[x+a+b,y-a+b];
      face(s,[...at(0,-w),...at(h-4,-w),...at(h,0),...at(h-4,w),...at(0,w)],c.md,k,metal);
      face(s,[...at(0,-w),...at(h-4,-w),...at(h,0),...at(0,0)],c.lt,k,metal);
      line(s,[...at(1,0),...at(h-3,0)],c.hi,1,k);
      line(s,[...at(0,-w),...at(0,w)],bronze.b,2,k);
      line(s,[...at(1,-w),...at(1,w)],gold.lt,1,k);
    };
    const tender=(x,y,c,k)=>{
      face(s,[x-4,y+2,x-4,y-4,x+4,y-5,x+3,y+4,x-1,y+4],c.md,k,metal);
      line(s,[x-3,y,x+3,y-4,x+1,y+3],c.lt,2,k);
      gem(s,x,y,2,ice,k,false);
      s.rect(x-3,y+2,2,1,jade.lt,k,spark);
    };
    if (id==='swift_corvette') {
      rail(6,20,2,16,jade,1);
      rail(13,26,2,15,ice,2);
      line(s,[4,26,7,23,9,26],jade.lt,2,3);
    } else if (id==='mining_barge') {
      rail(10,22,5,17,bronze,1);
      for(let i=0;i<3;i++) {
        const x=9+i*5,y=12-i*4;
        line(s,[x,y,x+1,y+9-i,x+9-i,y+9-i],gold.lt,2,2);
      }
      line(s,[5,20,12,27],steel.lt,3,3);
    } else if (id==='torpedo_frigate') {
      face(s,[6,11,17,11,21,25,6,24],red.b,1,metal);
      line(s,[6,11,6,21,18,25],red.lt,2,1);
      rail(10,21,4,16,ivory,2);
      face(s,[16,6,27,4,25,14],red.b,3,metal);
      line(s,[17,6,26,5],red.lt,2,3);
      s.rect(5,23,3,4,gold.lt,4,spark);
    } else if (id==='sword_cruiser') {
      rail(5,17,1,12,purple,1);
      rail(14,26,1,12,purple,2);
      rail(8,22,2,18,ice,3);
      line(s,[5,18,12,26],gold.b,2,4);
      gem(s,9,22,3,jade,5,false);
    } else if (id==='aegis_carrier') {
      tender(8,11,cobalt,1);
      tender(20,20,purple,2);
      tender(22,8,ice,3);
      line(s,[6,24,10,20],purple.lt,2,4);
    } else {
      rail(10,21,5,15,steel,1);
      rail(14,17,2,13,gold,2);
      line(s,[4,18,8,14,16,23,12,27],bronze.lt,3,3);
      line(s,[11,10,19,19],bronze.lt,2,3);
      gem(s,9,21,4,gold,4,false);
    }
  },'icon32'));
  return canons.get(id);
}

const painters={boost,screen,relay,drone,torpedo,drill,scar,pulse:()=>bolt(false,jade),lance:()=>bolt(true,gold),echo:()=>bolt(false,purple)};
for (const key of Object.keys(sightParts)) painters[key]=()=>sight(key);
export function fleetSprite(id) {
  if (!Object.hasOwn(painters,id)) return null;
  if (!cache.has(id)) cache.set(id,painters[id]());
  return cache.get(id);
}
export function registerFleetArt(bank) {
  if (bank.items) for (const key of Object.keys(HELMS)) bank.items['cannon_'+key]=gunBadge(key);
  for(const id of Object.keys(painters)) bank.shipModules['fleet_'+id]=fleetSprite(id);
}

function stamp(ctx,sprite,x,y,scale=0.5) {
  const w=Math.round(sprite.width*scale), h=Math.round(sprite.height*scale);
  ctx.drawImage(sprite,Math.round(x-w/2),Math.round(y-h/2),w,h);
}
function socket(id) {
  return id==='mining_barge' || id==='dreadnought_titan' ? 26
    : id==='aegis_carrier' ? 31 : id==='torpedo_frigate' ? 21 : 16;
}
export function drawFittedHull(ctx,id,mount,hpRatio=1,width=76,thrust=0,hit=0) {
  const hull=shipArt(id);
  const scale=width/hull.width, y=socket(id)*scale;
  ctx.save();
  ctx.imageSmoothingEnabled=false;
  if (thrust>0) {
    const jet=fleetSprite('pulse');
    const nozzle=id==='swift_corvette' || id==='sword_cruiser'||id==='torpedo_frigate'?11:socket(id);
    for(const side of [-1,1]) stamp(ctx,jet,-75*scale,side*nozzle*scale,scale*thrust);
  }
  stamp(ctx,hull,0,0,scale);
  if (mount==='boost') stamp(ctx,fleetSprite(mount),-49*scale,0,scale);
  if (mount==='relay' || mount==='screen') {
    for (const side of [-1,1]) {
      const screen=mount==='screen';
      stamp(ctx,fleetSprite(mount),(screen?-7:17)*scale,y*side,scale*(screen ? .92 : .78));
    }
  }
  if (hit>0) {
    ctx.save();
    ctx.globalAlpha=Math.min(.92,hit*6);
    stamp(ctx,fleetSprite('scar'),4*scale,0,scale*1.5);
    ctx.restore();
  }
  if (hpRatio<.72) stamp(ctx,fleetSprite('scar'),-16*scale,-y*.62,scale);
  if (hpRatio<.34) stamp(ctx,fleetSprite('scar'),17*scale,y*.67,scale*1.12);
  ctx.restore();
}

export function drawCommandVessel(ctx,actor,elapsed) {
  const h=actor.helm;
  if (!h) return false;
  const angle=actor.angle || 0;
  const count=h.id==='aegis_carrier'?4:(h.blades||0);
  for(let i=0;i<count;i++) {
    const wing=h.id==='aegis_carrier';
    const t=wing?droneAngle(elapsed,i):elapsed*2+i*Math.PI*2/count;
    const radius=wing?43:53;
    ctx.save();
    ctx.imageSmoothingEnabled=false;
    ctx.translate(Math.round(Math.cos(t)*radius),Math.round(Math.sin(t)*radius));
    ctx.rotate(wing?angle:t+Math.PI/2);
    stamp(ctx,wing?fleetSprite('drone'):frontSprite('shard'),0,0,wing ? .41 : .35);
    ctx.restore();
  }
  ctx.save();
  ctx.rotate(angle);
  const active=h.wake>0 || Math.hypot(actor.vx||0,actor.vy||0)>160;
  const jet=(active?1.12:.58)+Math.sin(elapsed*24)*.09;
  if (actor.invuln>0) ctx.globalAlpha=.83;
  drawFittedHull(ctx,h.id,actor.mount||h.mount,actor.hp/actor.maxHp,80,jet,actor.hitFlash);
  if (h.id==='dreadnought_titan' && elapsed-h.pulse<.14) stamp(ctx,fleetSprite('lance'),43,0,.44);
  if (h.id==='mining_barge' && h.focus>0) {
    for (const side of [-1,1]) stamp(ctx,fleetSprite('drill'),35+8*h.focus,side*13,.35);
  }
  ctx.restore();
  return true;
}

export function drawAim(ctx,sb) {
  const guide=aimGuide(sb), f=sb.flagship, x=Math.round(sb.mouseScreenX),y=Math.round(sb.mouseScreenY);
  const beam=f.starBeam.state!=='idle';
  ctx.save();
  ctx.imageSmoothingEnabled=false;
  if (guide.target) {
    const dx=x-sb.mouseWorldX,dy=y-sb.mouseWorldY;
    const tx=Math.round(guide.target.x+dx),ty=Math.round(guide.target.y+dy);
    if (guide.lead) {
      const gx=Math.round(guide.lead.x+dx),gy=Math.round(guide.lead.y+dy);
      ctx.setLineDash([3,4]);
      ctx.strokeStyle='#91e3f6b5';
      ctx.lineWidth=1.5;
      ctx.beginPath();ctx.moveTo(tx,ty);ctx.lineTo(gx,gy);ctx.stroke();
      ctx.setLineDash([]);
      stamp(ctx,fleetSprite('lead'),gx,gy,.61);
    } else if (Math.hypot(tx-x,ty-y)>22) {
      ctx.globalAlpha=.82;
      stamp(ctx,fleetSprite('lock'),tx,ty,.72);
      ctx.globalAlpha=1;
    }
  }
  stamp(ctx,fleetSprite(guide.key),x,y,beam ? .74 : .5);
  if (!beam && f.primaryPeriod>.17 && f.fireCd>0) {
    const progress=Math.max(0,1-f.fireCd/f.primaryPeriod);
    ctx.beginPath();
    ctx.arc(x,y,17,-Math.PI*.5,Math.PI*(2*progress-.5));
    ctx.strokeStyle=guide.key==='limit'?'#ff9983':'#f9d583';
    ctx.lineWidth=2;
    ctx.stroke();
  }
  ctx.restore();
}

export function drawFleetRound(ctx,shot) {
  if (!shot.art) return false;
  const sprite=fleetSprite(shot.art==='relay'?'echo':shot.art);
  if (!sprite) return false;
  ctx.imageSmoothingEnabled=false;
  ctx.rotate(shot.angle);
  stamp(ctx,sprite,0,0,shot.art==='lance' ? .68 : .48);
  return true;
}
