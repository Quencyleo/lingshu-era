// 井下岩台分为相接的顶面、向南的断层与独立开采的矿簇。四邻仅查询已加载地块。
import { makeHdSprite, MAT } from './pixelKernel.js';
import { face, stroke, noiseSource, art } from './pixelCraft.js';

const tile=fn=>makeHdSprite(64,64,32,32,fn,{profile:'tile'});
const p=['#1a1e32','#252a40','#32374e','#424c63','#505e78','#677995','#8a9eb2','#a2b6bd'];
const floor=['#24283a','#2d3247','#333b51','#38435a','#405066','#586779'];
const lichen=['#244350','#2c595d','#437e78','#77a991'];
const ores={
  iron_ore:  ['#304461','#476286','#6890b4','#92c0d6','#d2f0f1','#ffffea'],
  copper_ore:['#4e2a34','#863b32','#bf553a','#ee8746','#ffbe65','#ffe69c'],
  coal:      ['#101222','#171b2d','#282739','#42384d','#8c849f','#c5bbcc'],
  spirit_ore:['#164a5d','#147279','#16a29c','#32e4d6','#99fff0','#f0ffff'],
};
const bit=(b,r)=>b+Math.floor(r()*3)-1;

function scatter(s,x,y,a,r,colors,part=1){
  // 嵌入岩屑的平坦小石片，只有迎光的左上折边有亮线。
  const h=2+Math.floor(a*.45),d=Math.ceil(a*.6);
  face(s,[x-a,y+1,x-d,y-h,x+1,y-h-1,x+a,y-2,x+a,y+2,x,y+4,x-a,y+2],colors[0],part);
  face(s,[x-a,y,x-d,y-h,x+1,y-h-1,x+a,y-2,x+1,y+1],colors[2],part);
  stroke(s,[x-a,y,x-d,y-h,x+1,y-h-1],colors[3],1,part);
  if(r()>.5)s.rect(x+a+2,y+2,2,1,colors[2],part);
}
function paleGrowth(s,x,y,r,part=1) {
  for(let i=0;i<7;i++){
    const u=x+Math.round(16*r()),v=y+Math.round(6*r());
    s.rect(u,v,3+Math.floor(r()*4),3,lichen[0],part,MAT.ORGANIC);
    s.rect(u,v-1,3+Math.floor(r()*3),2,lichen[1],part,MAT.ORGANIC);
    s.rect(u,v-2,1+Math.round(r()*2),1,lichen[r()>.8?3:2],part,MAT.ORGANIC);
  }
}
function stoneDust(s,v){
  const r=noiseSource(34925+v*883);
  s.rect(0,0,64,64,floor[2]);
  for(let k=0;k<12;k++){
    const x=Math.floor(r()*66)-4,y=Math.floor(r()*62),w=Math.round(3+r()*11);
    face(s,[x,y+2,x+3,y,x+w,y-1,x+w+2,y+1,x+w-1,y+3,x+3,y+4],floor[r()>.5?3:1]);
  }
  for(let i=0;i<34;i++)s.rect(Math.floor(r()*64),Math.floor(r()*64),i%4+1,i%2+1,floor[i%5===0?4:i%2?3:1]);
  if(v%5===4) {
    const x=9+Math.floor(r()*8),y=30+Math.floor(r()*17);
    stroke(s,[x,y-1,x+9,y-6,x+21,y-5,x+27,y-12,x+34,y-13,x+43,y-24],floor[4]);
    stroke(s,[x,y,x+9,y-5,x+21,y-4,x+27,y-11,x+34,y-12,x+42,y-22],floor[0],2);
    stroke(s,[x+20,y-3,x+23,y+3,x+21,y+9],floor[1]);
  }
  if(v%6===2||v%6===0){
    const x=10+Math.round(r()*27),y=6+Math.round(r()*31);
    for(let i=0;i<3;i++)scatter(s,x+Math.round(r()*8)+6*i,y+6*i,2+Math.floor(r()*4),r,[floor[1],floor[1],floor[3],floor[5]]);
  } else if(v===7||v===17)paleGrowth(s,7+Math.round(30*r()),16+Math.round(28*r()),r);
  if(v===18) {
    // 雨水冲刷出的螺旋化石
    let x=38,y=35;
    for(let k=0;k<24;k++){
      const a=k*.47,R=1+k*.75;
      const u=Math.round(36+R*Math.cos(a)),v0=Math.round(33+R*.76*Math.sin(a));
      stroke(s,[x,y,u,v0],floor[4],3);s.rect(u,v0,2,1,floor[5]);x=u;y=v0;
    }
  }
}
function threshold(s,v,mask) {
  const r=noiseSource(v*2781+2385);
  s.rect(0,0,64,64,p[1]);
  const slab=(x,y,w,h)=>{
    s.rect(x+1,y+1,w-2,h-3,p[3]);s.rect(x+2,y+2,w-5,h-6,r()<.4?'#56647b':'#52627a');
    s.rect(x+2,y+1,w-5,1,p[5]);s.rect(x+1,y+2,1,h-5,p[5]);
    for(let i=0;i<6;i++)s.rect(x+2+Math.floor(r()*(w-10)),y+3+Math.floor(r()*(h-8)),2+Math.floor(r()*5),1,r()>.5?p[3]:'#637087');
  };
  slab(0,0,23,32);slab(23,0,41,32);slab(0,32,42,32);slab(42,32,22,32);
  if(v===1)stroke(s,[30,2,31,7,38,14,35,21,39,28,39,32,35,40,35,46],p[2]);
  // 门室旧铜包边依照实际通路连续转角。
  for(let side=0;side<4;side++)if(mask&(1<<side)){
    const bar=(i,j,w,h,c)=>{
      if(side===0)s.rect(i,j,w,h,c);
      if(side===1)s.rect(64-j-h,i,h,w,c);
      if(side===2)s.rect(i,64-j-h,w,h,c);
      if(side===3)s.rect(j,i,h,w,c);
    };
    bar(0,0,64,10,p[1]);bar(0,1,64,7,'#2f535e');
    bar(0,1,64,1,'#9c8358');bar(0,8,64,1,'#9b7e52');
    for(let t=0;t<64;t+=16){
      bar(t+2,3,10,3,'#233741');bar(t+3,3,6,1,'#547775');
      bar(t+12,4,3,3,p[1]);bar(t+12,3,3,3,'#c29960');bar(t+12,3,2,1,'#e2c986');
    }
  }
}

// 表面一格 64 画素，向上伸出 16 画素。相邻块在同一高度交接，掘去邻块即露出新断面。
function outcrop(s,mask,v){
  const r=noiseSource(v*98147+mask*140103+38039);
  const n=mask&1,e=mask&2,south=mask&4,w=mask&8;
  const left=w?0:2+Math.floor(r()*5),right=e?63:58+Math.floor(r()*4);
  const a=n?0:6+Math.floor(r()*9),b=south?78:43+Math.floor(8*r());
  const x0=w?0:left+3,x1=e?63:right-3;
  const crest=[left,a+(n?0:15),w?0:left+8,a+(n?0:4),20,a,36,a+(n?0:2),48,a,right,a+(n?0:13)];
  const rim=[left,south?80:43,x0+6,b-2,21,b+1,38,b-3,x1-6,b+2,right,south?80:43];
  // 分层断面沿向阳面偏亮，保留崩落的右缘。
  if(!south){
    face(s,[3,65,61,65,57,74,49,77,14,77,6,74],p[0],1,MAT.NO_OUTLINE);
    face(s,[left,30,right,30,right,66,x1-3,73,35,77,x0+7,73,left,67],p[0],1,MAT.NO_OUTLINE);
    face(s,[left,30,right-1,30,right-1,63,x1-3,70,33,73,x0+6,70,left,64],p[2],1);
    for(let i=0;i<4;i++){
      const x=left+Math.round((right-left)*i/4),d=Math.round((right-left)/4);
      const h=Math.round(61+10*r());
      face(s,[x,34,x+d,34,x+d-2,h-1,x+4,h+3,x,h-4],p[i%2?3:4],2);
      face(s,[x+d-5,43,x+d,39,x+d-2,h-1,x+5,h+3,x+d-6,h-6],p[2],2);
      stroke(s,[x+1,45,x+1,h-7,x+4,h-3],p[i===3?3:5],1,2);
      stroke(s,[x,53,x+5,55,x+d-2,52],p[1],2,2);
      s.rect(x+1,56,d-7,1,p[4],2);
    }
  }
  // 南邻的顶面延伸至本格下缘，不画重复的接合线。
  if(south)for(let i=1;i<rim.length;i+=2)rim[i]=80;
  const top=[...crest];
  for(let i=rim.length-2;i>=0;i-=2)top.push(rim[i],rim[i+1]);
  face(s,top,p[4],3,MAT.NO_OUTLINE);
  if(!n)stroke(s,crest,p[6],2,3);
  if(!south){
    stroke(s,rim,p[1],3,3);
    const light=rim.map((k,i)=>i%2?k-3:k);
    stroke(s,light,p[5],2,3);
  }
  if(!w){
    const y0=n?0:a+13,y1=south?77:42;
    face(s,[left,y0,left+5,y0+6,left+6,y1-6,left+1,y1+2],p[5],3);
    stroke(s,[left,y0,left+1,y1],p[6],2,3);
  }
  if(!e)face(s,[right-10,a+6,right,a+(n?0:12),right,south?80:44,right-9,b-7,right-4,29],p[2],3);
  for(let i=0;i<9;i++){
    const x0=6+Math.floor(36*r()),y0=a+6+Math.floor((b-a-12)*r()),len=5+Math.round(r()*14);
    face(s,[x0,y0,x0+4,y0-3,x0+len,y0-3,x0+len-5,y0+1,x0+2,y0+2],r()>.5?'#596882':p[3],3);
  }
  const j=9+Math.floor(r()*21),k=a+Math.floor((b-a)*.32);
  const cut=[j,k-5,j+3,k+3,j+10,k+6,j+16,k+4,j+25,k+9];
  stroke(s,cut.map((t,i)=>i%2?t-1:t),p[5],2,3);
  stroke(s,cut,p[2],1,3);
  if(v===0||v===3){
    const x=12+Math.floor(20*r()),y=k+Math.round(11*r());
    face(s,[x-2,y+4,x+6,y-8,x+19,y-6,x+22,y,x+17,y+8,x+3,y+11],p[2],4);
    face(s,[x-2,y+3,x+6,y-8,x+19,y-6,x+22,y,x+12,y+4],p[5],4);
    stroke(s,[x-2,y+3,x+6,y-8,x+16,y-6],p[6],1,4);
    stroke(s,[x+1,y+4,x+6,y+7,x+12,y+5],p[3],2,4);
  }
  if(v===2||((mask+v)%9===1))paleGrowth(s,10+Math.floor(r()*23),south?45:26,r,5);
  if(!south){
    for(let i=0;i<3;i++)scatter(s,10+Math.floor(12*r())+15*i,69+Math.round(r()*3),2+Math.round(r()*4),r,[p[0],p[1],p[3],p[5]],6);
  }
}
function ore(s,type,v){
  const c=ores[type],r=noiseSource(112+v*9707),crystal=type==='spirit_ore',coal=type==='coal';
  const mat=crystal?MAT.CRYSTAL:coal?0:MAT.METAL;
  const cx=28+Math.floor(10*r()),y=51+Math.round(5*r());
  face(s,[1,53,9,34,cx,22,50,27,63,45,60,57,46,64,21,67,5,62],p[0],1);
  face(s,[1,51,10,33,cx,22,50,27,61,45,58,54,44,61,21,64,5,58],p[3],2);
  face(s,[1,51,10,33,cx,22,50,27,58,39,cx,50,15,47],p[5],2);
  stroke(s,[1,51,10,33,cx,22,50,27],p[6],2,2);
  stroke(s,[5,57,10,60,23,59,37,54,49,57,60,49],p[1],3,2);
  const shard=(x,y,w,h,slant,part)=>{
    const u=x+slant,t=y-h;
    const f=coal?3:crystal?Math.round(w*.9):Math.round(w*.54);
    face(s,[x-w,y-4,u-w+2,t+f,u+2,t,u+w-1,t+f,x+w,y-5,x+2,y+4],c[1],part,mat);
    face(s,[x-w,y-4,u-w+2,t+f,u+2,t,x-1,y-2,x+2,y+3],c[3],part,mat);
    face(s,[u-w+2,t+f,u+2,t,u+w-1,t+f,u+1,t+f+3],c[4],part,mat);
    face(s,[x-1,y-3,u+1,t+f+3,u+w-1,t+f,x+Math.floor(w/2),y-7],c[2],part,mat);
    stroke(s,[x-w,y-6,u-w+2,t+f,u+1,t],c[4],1,part,mat);
    if(!coal)stroke(s,[u,t+f+4,x-1,y-5],c[3],1,part,mat);
    s.rect(u-2,t+1,4,2,c[5],part,MAT.SPARKLE);
    if(w>=9)stroke(s,[u-w+2,t+f+4,u+1,t+f+8,u+w-2,t+f+4],c[coal?1:3],1,part);
  };
  const lift=crystal?11:coal?-3:4;
  shard(cx-9,y-13,9,bit(19,r)+lift,-6,3);
  shard(cx+8,y-10,10,bit(17,r)+lift,7,4);
  shard(cx,y-8,crystal?8:12,bit(27,r)+lift,v%2?-3:4,5);
  shard(cx-14,y-3,7,13+(v===1?8:2),-5,6);
  shard(cx+12,y,7,16+v%2*7,5,7);
  shard(cx-3,y+3,6,10,-4,8);
  for(let i=0;i<4;i++)scatter(s,8+Math.round(10*r())+i*12,56+Math.round(6*r()),2+Math.round(r()*3),r,i===1||i===3?c:[p[0],p[1],p[3],p[5]],9);
}

// 断口只切去外侧直角尖点，接缝像素与晶面内部不动。
function fracture(s) {
  const {w,h,u32}=s,cut=[];
  for(let y=1;y<h-1;y++)for(let x=1;x<w-1;x++){
    const i=y*w+x;
    if(!u32[i])continue;
    const a=u32[i-1]?1:0,b=u32[i+1]?1:0,c=u32[i-w]?1:0,d=u32[i+w]?1:0;
    if(a+b!==1||c+d!==1)continue;
    const dx=b-a,dy=(d-c)*w;
    if(u32[i+dx+dy]&&!u32[i-dx-dy]&&!u32[i+dx-dy]&&!u32[i-dx+dy])cut.push(i);
  }
  for(const i of cut)s.u32[i]=s.mat[i]=s.part[i]=0;
}
export function registerStrataArt(bank) {
  if(!bank?.tiles||!bank?.props||typeof document==='undefined')return;
  for(let i=0;i<23;i++)bank.tiles['cavefloor_'+i]=tile(s=>stoneDust(s,i));
  for(let mask=0;mask<16;mask++){
    for(let v=0;v<3;v++)bank.tiles['threshold_'+mask+'v'+v]=tile(s=>threshold(s,v,mask));
    for(let v=0;v<4;v++)bank.props['seam_stone_'+mask+'v'+v]=art(64,84,s=>{outcrop(s,mask,v);fracture(s);});
  }
  for(const type of Object.keys(ores))for(let v=0;v<4;v++)
    bank.props['seam_'+type+'_v'+v]=art(64,72,s=>{ore(s,type,v);fracture(s);});
}
export function cavernFloor(bank,hash,ground,n,e,s,w) {
  if(ground==='cavern')return bank['cavefloor_'+hash%23];
  const mask=(n?.ground!=='siege_stone'?1:0)|(e?.ground!=='siege_stone'?2:0)|
    (s?.ground!=='siege_stone'?4:0)|(w?.ground!=='siege_stone'?8:0);
  return bank['threshold_'+mask+'v'+hash%3];
}
export function strata(bank,type,world,x,y,hash,get) {
  if(type!=='stone')return Object.hasOwn(ores,type)?bank['seam_'+type+'_v'+(hash&3)]:null;
  const mask=(get(world,x,y-1,false)?.resource?.type==='stone'?1:0)|
    (get(world,x+1,y,false)?.resource?.type==='stone'?2:0)|
    (get(world,x,y+1,false)?.resource?.type==='stone'?4:0)|
    (get(world,x-1,y,false)?.resource?.type==='stone'?8:0);
  return bank['seam_stone_'+mask+'v'+(hash&3)];
}
