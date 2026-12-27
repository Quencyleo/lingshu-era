// 卷扬塔、矿桶和窄轨。塔楼在一格基础上向上伸展，底座与轨距在所有帧保持不变。
import { MAT } from './pixelKernel.js';
import { art,face,stroke,box,rivet,bronze,timber,ink,stone,jade,ice,metal } from './pixelCraft.js';

function drum(s,x,y,r,t,part) {
  s.disc(x+1,y+2,r+1,r+1,ink.dk,part,metal);
  s.disc(x,y,r,r,bronze.b,part,metal);
  s.disc(x,y,r-2,r-2,bronze.dk,part,metal);
  s.disc(x,y,r-4,r-4,ink.md,part,metal);
  for(let i=0;i<6;i++){
    const a=t+i*Math.PI/3;
    const u=Math.round(x+Math.cos(a)*(r-2)),v=Math.round(y+Math.sin(a)*(r-2));
    s.line(x,y,u,v,bronze.b,part,metal,2);
    s.px(u,v,bronze.lt,part,metal);
  }
  s.line(x-r+2,y-5,x-6,y-r+2,bronze.hi,part,metal);
  s.disc(x,y,4,4,bronze.md,part+1,metal);
  s.disc(x-1,y-1,3,3,bronze.lt,part+1,metal);
  rivet(s,x,y,stone,part+1);
}
function timberPeg(s,x,y,h,part) {
  box(s,x,y,10,h,timber,part);
  s.rect(x+2,y+4,1,h-9,timber.lt,part);
  for(let k=7;k<h-3;k+=17){
    s.rect(x+5,y+k,1,8,timber.md,part);
    s.rect(x+2,y+k-2,3,2,timber.b,part);
  }
  for(const v of [y+3,y+h-9]){
    box(s,x-1,v,12,7,ink,part+1,metal);rivet(s,x+4,v+3,bronze,part+1);
  }
}
function headframe(s,i,active) {
  const t=i*Math.PI/4;
  // 由凿刻方石与垛岩包住深井。轨道从真实井口伸至拱内，前沿压一排铆钉。
  face(s,[3,81,16,57,34,42,64,40,90,66,94,90,88,104,10,104],ink.dk,1);
  for(let k=0;k<4;k++){
    const y=61+k*10,m=13-3*k;
    box(s,m,y,24,12,stone,2);
    box(s,96-m-26,y,24,12,ink,2);
    s.rect(m+4,y+5,11,2,stone.md,2);
    s.rect(77-m,y+3,9,1,stone.md,2);
  }
  face(s,[22,99,22,64,30,51,42,45,60,45,73,60,73,99],ink.dk,3);
  face(s,[23,100,28,85,43,75,58,75,72,97],ink.b,3);
  face(s,[29,94,33,65,38,58,57,58,63,65,64,94],'#181822',3);
  for(let j=0;j<4;j++){
    const h=77+7*j;
    box(s,34-j*2,h,28+j*4,4,timber,4);
  }
  for(const side of [-1,1]){
    const x1=48+side*8,x2=48+side*14;
    stroke(s,[x1,75,x2,107],ink.dk,6,4,metal);
    stroke(s,[x1-1,76,x2-1,106],stone.lt,3,4,metal);
    stroke(s,[x1-2,77,x2-2,106],ice.hi,1,4,metal);
  }
  box(s,5,96,19,10,stone,4);
  box(s,71,96,19,10,stone,4);
  // 两根钢索和吊桶必须同步升降。待机时停在下止点。
  const drop=active?Math.round(10+Math.cos(t)*11):22;
  for(const x of [41,52]){
    s.rect(x,18,2,36+drop,stone.md,4,metal);
    s.rect(x,18,1,36+drop,bronze.lt,4,metal);
  }
  const y=48+drop;
  stroke(s,[37,y+3,46,y-6,56,y+3],stone.lt,2,5,metal);
  for(const x of [39,46,51])s.disc(x,y+2,4,4,active?ice.b:stone.md,6,metal);
  face(s,[34,y,58,y,55,y+14,37,y+14],bronze.dk,6,metal);
  face(s,[34,y+1,56,y+1,53,y+12,37,y+12],bronze.b,6,metal);
  s.rect(40,y+1,6,11,bronze.lt,6,metal);
  for(const z of [0,8])box(s,34+z/4,y+z,25-z/2,4,stone,7,metal,1);
  for(const x of [15,69])timberPeg(s,x,25,71,8);
  stroke(s,[21,34,41,9,65,9,72,34],timber.dk,10,9);
  stroke(s,[20,33,41,8,65,8,72,33],timber.lt,6,9);
  for(const x of [26,60])timberPeg(s,x,18,39,9);
  box(s,11,31,74,9,timber,11);
  box(s,14,43,68,11,timber,11);
  s.rect(16,49,59,2,timber.md,11);
  for(const x of [20,30,58,68])rivet(s,x,34,bronze,12);
  for(const x of [18,65])box(s,x,43,9,11,ink,12,metal);
  // 挂瓦折檐与暗红护板
  face(s,[7,36,12,24,26,16,69,16,82,27,89,36,77,39,20,39],ink.dk,12);
  face(s,[8,33,21,17,69,17,86,34,67,36,21,36],'#335965',12);
  for(let x=14;x<83;x+=5){
    const u=32+Math.round((x-32)*.75);
    stroke(s,[u,17,x,34],ink.md,3,12);
    stroke(s,[u-1,17,x-1,33],'#568892',1,12);
  }
  stroke(s,[6,31,15,36,74,36,89,31],bronze.lt,2,13);
  box(s,18,15,56,5,ink,13,metal);
  for(const x of [16,71])box(s,x,12,6,8,bronze,14,metal);
  drum(s,48,20,16,t/3,15);
  box(s,74,62,14,28,ink,12,metal);
  for(let j=0;j<4;j++)box(s,75,66+j*6,11,3,stone,13,metal,1);
  drum(s,17,80,10,-t/3,13);
  for(const x of [19,70]){
    s.rect(x+2,42,2,15,ink.dk,13);
    box(s,x-2,54,10,14,bronze,14,metal);
    s.rect(x,56,6,9,'#f6a642',14,MAT.SPARKLE);
    s.rect(x+1,57,3,6,'#fff0a7',14,MAT.SPARKLE);
    s.rect(x-3,52,12,3,ink.md,15);
    s.rect(x-2,65,11,3,ink.md,15);
  }
  if(active){
    s.rect(37,45,19,5,ink.dk,15,metal);
    for(let z=0;z<4;z++)s.rect(38+4*z,46,3,3,z===i%4?jade.hi:jade.b,15,MAT.SPARKLE);
  }
}

// 标准轨距 20 画素。四组直轨和弯道按已铺好的路径衔接。
function track(s,mask) {
  const board=(horiz,x,y)=>{
    box(s,x,y,horiz?7:34,horiz?34:7,timber,1,0,1);
    if(horiz)s.rect(x+3,y+5,1,19,timber.md,1);
    else s.rect(x+5,y+3,19,1,timber.md,1);
  };
  if(mask&1)for(const y of [0,14,27])board(false,15,y);
  if(mask&4)for(const y of [33,45,56])board(false,15,y);
  if(mask&2)for(const x of [33,45,56])board(true,x,15);
  if(mask&8)for(const x of [0,14,27])board(true,x,15);
  const bar=pts=>{
    stroke(s,pts,ink.dk,6,2,metal);
    stroke(s,pts,stone.b,4,2,metal);
    stroke(s,pts.map(k=>k-1),stone.hi,1,2,metal);
  };
  const straight=mask===10||mask===5||!(mask&(mask-1));
  if(straight){
    for(const v of [22,42]){
      if(mask&5)bar([v,mask&1?0:30,v,mask&4?63:33]);
      else bar([mask&8?0:30,v,mask&2?63:33,v]);
    }
  }else{
    const ex=mask&2?64:0,ey=mask&4?64:0;
    const dx=mask&2?-1:1,dy=mask&4?-1:1;
    for(const r of [22,42]){
      const path=[];
      for(let n=0;n<=10;n++){
        const a=n*Math.PI/20;
        path.push(ex+dx*Math.round(r*Math.cos(a)),ey+dy*Math.round(r*Math.sin(a)));
      }
      bar(path);
    }
  }
  // 弯道接缝留一段直轨，避免转角过早收窄。
  if(!straight && mask&1)for(const x of [22,42])bar([x,0,x,4]);
  if(!straight && mask&8)for(const y of [22,42])bar([0,y,4,y]);
  for(const v of [22,42]){
    if(mask&1)rivet(s,v,3,bronze,3);
    if(mask&2)rivet(s,58,v,bronze,3);
    if(mask&4)rivet(s,v,58,bronze,3);
    if(mask&8)rivet(s,3,v,bronze,3);
  }
}
function trolley(s,vertical,f) {
  const x=vertical?8:3,w=48-2*x;
  s.disc(24,38,w/2+1,4,ink.dk,1);
  for(const u of [x+6,x+w-7]){
    s.disc(u,35,6,6,ink.dk,2,metal);
    s.disc(u,34,5,5,stone.b,2,metal);
    s.disc(u-1,33,3,3,ink.b,2,metal);
    const a=f*Math.PI/2;
    s.px(u+Math.round(3*Math.cos(a)),34+Math.round(3*Math.sin(a)),bronze.hi,2,metal);
    rivet(s,u,34,bronze,3);
  }
  box(s,x+1,26,w-2,8,ink,3,metal);
  face(s,[x,10,x+w,10,x+w-4,29,x+w-8,32,x+6,32,x+3,29],stone.dk,4,metal);
  face(s,[x,12,x+w-2,12,x+w-6,29,x+5,29],bronze.md,4,metal);
  face(s,[x+1,13,x+w-5,13,x+w-7,27,x+4,27],bronze.b,4,metal);
  for(const u of [x+6,x+w-10])box(s,u,17,4,14,ink,5,metal,1);
  box(s,x,7,w,13,stone,6,metal,1);
  s.rect(x+2,9,w-5,8,ink.dk,6,metal);
  s.rect(x+4,11,w-9,6,ink.md,6,metal);
  for(const u of [x+7,x+w-9])rivet(s,u,23,bronze,7);
  s.rect(21,23,6,3,jade.lt,7,MAT.SPARKLE);
}
export function registerTramArt(bank){
  const b=bank.buildings;
  if(!b||!bank.props)return;
  for(let i=-1;i<8;i++){
    const spr=art(96,114,s=>headframe(s,Math.max(0,i),i>=0),'building');
    spr.lamplights=[[22,60],[73,60]];
    b[i<0?'mine_shaft':'hoist_'+i]=spr;
  }
  for(const mask of [1,2,3,4,5,6,8,9,10,12])b['tram_rail_v'+mask]=art(64,mask&4?70:mask===1?40:52,s=>track(s,mask),'building');
  for(const vertical of [true,false])for(let i=0;i<4;i++){
    bank.props['trolley_'+(vertical?'ns':'ew')+'_'+i]=art(48,46,s=>trolley(s,vertical,i));
  }
}
const offset=(a,b)=>a.tx<b.tx?2:a.tx>b.tx?8:a.ty<b.ty?4:1;
export function drawRail(ctx,bank,points,ghost=false){
  if(!points||points.length<2)return;
  if(ghost){ctx.save();ctx.globalAlpha=.55;}
  for(let i=0;i<points.length;i++){
    const p=points[i];
    const mask=(i?offset(p,points[i-1]):0)|(i+1<points.length?offset(p,points[i+1]):0);
    const track=bank.buildings['tram_rail_v'+mask];
    if(track)ctx.drawImage(track,p.tx*32,p.ty*32,track.drawW,track.drawH);
  }
  if(ghost)ctx.restore();
}
export function drawTrolley(ctx,bank,line,lights) {
  const {points,progress:q}=line;
  const i=Math.min(points.length-2,Math.floor(q));
  const t=q-i,a=points[i],b=points[i+1];
  const x=Math.round((a.tx+(b.tx-a.tx)*t)*32+16);
  const y=Math.round((a.ty+(b.ty-a.ty)*t)*32+16);
  const spr=bank.props['trolley_'+(a.tx===b.tx?'ns':'ew')+'_'+(Math.floor(q*8)%4)];
  if(spr)ctx.drawImage(spr,x-12,y-15,24,23);
  const item=bank.items[line.type];
  if(line.loaded&&item)ctx.drawImage(item,x-8,y-17,16,16);
  lights.push({x,y:y-8,r:38,color:'rgba(255,194,106,0.13)'});
}
