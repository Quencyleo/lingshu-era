// 弩台和引雷塔。固定的砌石、斗拱和绞盘承受上部机构的重量。
import { art, box, face, stroke, gem, rivet, bronze, gold, stone, ice,
  ink, lacquer, water, timber, ember, metal } from './pixelCraft.js';

function bastion(s,electric) {
  const p=electric?water:lacquer;
  box(s,4,86,56,8,stone,1);
  box(s,7,83,50,6,ink,2);
  // 砌缝上下错开；右腰背光，左缘两块嵌铜角石。
  for(let row=0;row<4;row++) {
    const y=55+row*7, lo=11-row, hi=53+row;
    for(let x=lo,i=0;x<hi;i++){
      const w=Math.min(i===0&&row%2?9:15,hi-x);
      if(w<3){s.rect(x,y,w,7,ink.md,2);break;}
      box(s,x,y,w,7,stone,3+(i+row)%2,0,1);
      if(x>38||!row)s.rect(x,y+1,w,5,stone.md,3);
      if(i===0)s.rect(x+1,y+1,Math.min(6,w-1),2,stone.lt,3);
      x+=w;
    }
  }
  for(const d of [-1,1]){
    const x=d<0?11:46;
    box(s,x,60,7,26,d<0?timber:bronze,5,metal);
    for(const y of [64,78]){
      box(s,x-1,y-2,9,6,bronze,6,metal);
      rivet(s,x+3,y,gold,6);
    }
    s.rect(x+1,68,3,8,d<0?p.lt:p.b,6);
    const k=d<0?5:48;
    box(s,k,84,11,9,stone,4);
    rivet(s,k+5,88,bronze,5);
  }
  face(s,[20,52,44,52,41,76,32,84,23,76],p.dk,7);
  face(s,[22,53,42,53,39,74,32,81,25,74],p.b,7);
  stroke(s,[23,57,26,73,32,79,38,73,41,57],gold.lt,1,7,metal);
  box(s,26,58,13,15,ink,8);
  if(electric)gem(s,32,66,6,ice,9,false);
  else for(let i=0;i<3;i++){
    const x=28+i*4;
    s.rect(x,61,2,9,bronze.b,9,metal);
    s.rect(x,61,1,7,gold.lt,9,metal);
  }
  // 屋角上挑，檐下悬两块短穗。
  for(const x of [6,51]){
    box(s,x+2,54,2,9,gold,6,metal,1);
    box(s,x,60,6,6,p,6,0,1);
    s.rect(x,60,5,2,gold.lt,6,metal);
    s.rect(x+1,66,3,4,p.md,6);
  }
  box(s,10,48,44,10,timber,10);
  for(let x=14;x<54;x+=9) box(s,x-2,52,5,8,bronze,10,metal,1);
  face(s,[4,43,14,46,20,40,44,40,50,46,60,43,57,54,7,54],ink.dk,11);
  for(let i=-6;i<=6;i++){
    const x=32+i*4,b=Math.max(0,Math.abs(i)-4);
    stroke(s,[32+i*3,43,x,51-b*2],water.md,4,11,metal);
    stroke(s,[31+i*3,43,x-1,50-b*2],i<2?water.b:water.dk,1,11);
  }
  stroke(s,[4,45,9,52,55,52,60,45],bronze.md,3,12,metal);
  stroke(s,[4,43,9,51,55,51,60,43],gold.lt,1,12,metal);
  for(const x of [5,59])rivet(s,x,44,gold,13);
  box(s,20,35,24,11,ink,14,metal);
  box(s,22,32,19,12,bronze,15,metal);
  for(let x=25;x<=39;x+=4)s.rect(x,37,2,6,bronze.dk,16);
  s.disc(32,34,16,5,ink.dk,16,metal);
  s.disc(32,32,16,5,bronze.b,16,metal);
  s.disc(31,31,14,4,bronze.lt,16,metal);
}

function arbalest(s,dir,kick) {
  // 营旗固定在弩床后方，不随弓架旋转。
  box(s,12,4,4,43,bronze,1,metal,1);
  face(s,[3,5,13,5,13,21,4,24,7,15],lacquer.md,2);
  face(s,[3,5,13,5,13,18,5,20,7,14],lacquer.lt,2);
  stroke(s,[4,6,12,6,12,18],gold.lt,1,3,metal);
  s.rect(8,8,3,8,gold.b,4,metal);
  rivet(s,14,3,gold,4);
  bastion(s,false);
  // 以短轴投影合成每一个方向；落弦与装填时，弓梢、弦扣和中轴分别位移。
  const a=dir*Math.PI/4,c=Math.cos(a),t=Math.sin(a),r=kick===1?4:kick===2?2:0;
  const at=(u,v,h=0)=>[Math.round(32+(u-r)*c-v*t),Math.round(27+((u-r)*t+v*c)*.715-h)];
  const beam=(points,p,w,z)=>stroke(s,points,p,w,z,metal);
  const rear=at(-15,0),head=at(16,0);
  beam([...rear,...head],ink.dk,11,18);
  beam([...rear,...head],timber.b,8,18);
  beam([...at(-15,-2,1),...at(16,-2,1)],timber.lt,2,18);
  beam([...rear,...head],bronze.dk,3,19);
  for(const side of [-1,1]){
    const end=at(kick===1?3:-4,side*25,1);
    beam([...end,...at(kick===1?5:kick===2?-4:-13,0,1)],ink.dk,3,19);
    beam([...end,...at(kick===1?5:kick===2?-4:-13,0,2)],gold.hi,1,19);
    const limb=[...at(9,0),...at(8,side*11),...at(4,side*18),...end];
    beam(limb,ink.dk,7,20);
    beam(limb,stone.b,5,20);
    beam(limb.map((v,i)=>v-(i%2)),side<0?ice.hi:stone.lt,2,20);
    for(const [x,y] of [at(8,side*10),end]){
      box(s,x-2,y-3,5,6,bronze,21,metal,1);
      rivet(s,x,y,gold,22);
    }
  }
  gem(s,...at(9,0,1),5,bronze,23,false);
  if(kick===0){
    beam([...at(-12,0,2),...at(23,0,2)],ink.dk,5,24);
    beam([...at(-12,0,3),...at(23,0,3)],gold.lt,2,24);
    face(s,[...at(15,-5,3),...at(26,0,3),...at(15,5,3),...at(17,0,3)],ice.lt,25,metal);
    beam([...at(17,0,4),...at(25,0,4)],ice.hi,1,25);
    for(const d of [-1,1])beam([...at(-15,5*d,3),...at(-7,0,3)],lacquer.lt,3,25);
  }else{
    const [x,y]=at(-6,0,2);
    box(s,x-3,y-4,7,8,bronze,25,metal);
    rivet(s,x,y,gold,25);
  }
}

function thunder(s,f){
  bastion(s,true);
  for(const x of [14,50]){
    box(s,x-3,17,7,23,ink,17,metal);
    for(let i=0;i<3;i++)box(s,x-4,20+6*i,9,4,bronze,18,metal,1);
    gem(s,x,17,4,f<0?stone:ice,19,false);
  }
  box(s,27,13,10,24,water,20,metal);
  for(let y=32;y>13;y-=6){
    s.disc(32,y,11,4,bronze.dk,21,metal);
    s.disc(32,y-1,11,3,bronze.lt,21,metal);
    s.disc(32,y-2,8,2,water.dk,21,metal);
    if(f>=0)s.rect(25+(f+y)%5,y-2,7,1,ice.hi,21,metal);
  }
  if(f>=0)for(const d of [-1,1]){
    const a=f%2?7:4;
    const points=[32+18*d,15,32+13*d,11+a,32+14*d,3+a,32+8*d,12-a,32,10];
    stroke(s,points,ice.b,3,22);
    stroke(s,points,ice.hi,1,23);
  }
  gem(s,32,f%2===1?11:10,8,f<0?stone:ice,24,false);
  stroke(s,[22,12,24,17,32,20,40,17,42,12],bronze.b,3,25,metal);
  stroke(s,[22,11,24,16,32,19,40,16,42,11],gold.lt,1,25,metal);
}
function quarrel(s,hot){
  const p=hot?ember:ice;
  s.rect(3,6,29,5,ink.dk,1);
  for(const d of [-1,1]){
    stroke(s,[2,8+5*d,7,8+5*d,14,8],hot?ember.b:lacquer.lt,3,2);
    stroke(s,[2,8+5*d,7,8+5*d,14,8],gold.lt,1,2);
  }
  s.rect(4,7,27,2,gold.lt,3,metal);
  face(s,[25,2,36,7,36,10,25,15,28,8],p.b,4,metal);
  face(s,[25,2,36,7,36,9,28,9],p.lt,4,metal);
  s.rect(28,7,7,2,p.hi,4,metal);
}
// 装在胸墙的十二个箭槽，四发一组。装填量独立于朝向和击发姿势。
function cassette(s,n) {
  box(s,3,5,46,12,ink,1,metal,2);
  box(s,4,4,44,10,bronze,2,metal,2);
  s.rect(6,6,40,8,ink.dk,3,metal);
  for(let i=0;i<12;i++){
    const x=7+i*3+Math.floor(i/4)*2;
    if(i===4||i===8)s.rect(x-3,5,2,10,bronze.b,4,metal);
    s.rect(x,7,2,6,i<n?ember.b:ink.b,5,metal);
    s.rect(x,7,2,3,i<n?gold.lt:stone.md,5,metal);
    if(i<n)s.rect(x,7,2,1,gold.hi,5,metal);
  }
}
export function registerDefenseArt(bank) {
  const b=bank?.buildings;
  if(!b||typeof document==='undefined')return;
  for(let d=0;d<8;d++)for(let k=0;k<3;k++)
    b['arbalest_'+d+'_'+k]=art(64,96,s=>arbalest(s,d,k),'building');
  b.arrow_turret=b.arbalest_2_0;
  for(let f=0;f<4;f++)b['tesla_turret_'+f]=art(64,96,s=>thunder(s,f),'building');
  b.tesla_turret=b.tesla_turret_0;
  b.tesla_turret_idle=art(64,96,s=>thunder(s,-1),'building');
  if(bank.props)for(let n=0;n<=12;n++)
    bank.props['bolt_case_n'+n]=art(52,20,s=>cassette(s,n));
  if(bank.props)for(let f=1;f<=2;f++)bank.props['quarrel_'+f]=art(40,20,s=>quarrel(s,f===2));
}

export function arbalestFrame(b,boosted){
  const d=Number.isInteger(b.boltFacing)?b.boltFacing&7:2;
  const age=(b.hostile?1.25:boosted?.75:.9)-(b.cd||0);
  return 'arbalest_'+d+'_'+(age<.145?1:age<.39?2:0);
}
// 射界用配置中的实际世界半径。瞄准时留空中心，避免遮挡地面施法标记。
export function drawSentryRange(ctx,x,y,r,thunder,powered,preview) {
  if(!(r>0&&Number.isFinite(x)&&Number.isFinite(y)))return;
  const c=!powered?'#c5b5ac':thunder?'#80e5ff':'#ffd788';
  ctx.save();
  ctx.strokeStyle=c;
  ctx.fillStyle=c;
  ctx.globalAlpha=preview?.07:.035;
  ctx.beginPath();
  ctx.arc(x,y,r,0,2*Math.PI);
  ctx.arc(x,y,r-14,0,2*Math.PI,true);
  ctx.fill();
  ctx.globalAlpha=powered?.76:.46;
  ctx.lineWidth=1;
  ctx.setLineDash(powered?[8,4]:[2,6]);
  ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  for(let i=0;i<32;i++){
    const dx=Math.cos(Math.PI*i/16),dy=Math.sin(Math.PI*i/16);
    const inner=r-(i%4?4:10);
    ctx.moveTo(x+dx*inner,y+dy*inner);
    ctx.lineTo(x+dx*(r+1),y+dy*(r+1));
  }
  ctx.stroke();
  ctx.restore();
}
export function drawBolt(ctx,bank,pr) {
  const s=bank.props?.['quarrel_'+pr.turretBolt];
  if(!s)return false;
  ctx.save();
  const age=(pr.from==='enemy'?.95:.7)-pr.life;
  ctx.translate(pr.x,pr.y-Math.round(19*Math.max(0,1-age*8)));
  ctx.rotate(Math.atan2(pr.vy,pr.vx));
  ctx.drawImage(s,-15,-4,20,10);
  ctx.restore();
  return true;
}
