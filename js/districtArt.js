// 六城地面沿街区连续布置。穿城旧道、沿河阶石和内庭使用不同工法。
import { makeHdSprite, MAT } from './pixelKernel.js';
import { noiseSource } from './pixelCraft.js';

const base = MAT.NO_OUTLINE | MAT.DITHER;
const palettes = {
  wharf:  ['#394c4d','#536260','#636f69','#777f73','#869080','#96a08c','#b3b697'],
  timber: ['#443a38','#5e4840','#715949','#8a6c51','#977858','#b08b64','#caa578'],
  jade:   ['#425962','#58737a','#6f8b8a','#89a29a','#9eb4a5','#b2c2af','#ccd1b9'],
  clay:   ['#4c3937','#64463c','#7e5644','#93654a','#a87353','#c58d5e','#d9ae79'],
  slate:  ['#282735','#383746','#494859','#555663','#62636b','#7a7a80','#9d9891'],
  dial:   ['#293b40','#394e50','#4c615d','#586e66','#657c6f','#8e916f','#b79e6a'],
  hull:   ['#202836','#2d3b52','#3d5067','#4b6176','#60768a','#778e9f','#a1b6b7'],
};
const brass=['#5d4934','#85613c','#b4854e','#d3ac69'];
const rust=['#412e2e','#5b3c34','#875339','#b87446'];
const bronze=['#30423e','#4e6a5d','#709080','#97ae89'];
const ice=['#224457','#37647d','#6093aa','#8ed5d4'];

function stud(s,x,y,p) {
  s.rect(x-2,y-1,5,4,p[0],2,base);
  s.rect(x-1,y-2,3,4,p[2],2,base);
  s.rect(x-1,y-2,2,2,p[3],2,base);
  s.px(x+1,y+1,p[1],2,base);
}

function rosette(s,x,y,p,r) {
  for(let i=0;i<4;i++){
    const a=i===0?1:i===2?-1:0,b=i===1?1:i===3?-1:0;
    const at=(u,v)=>[x+a*u-b*v,y+b*u+a*v];
    for(const d of [0,1]){
      const c=p[d?2:0];
      for(const side of [-1,1]){
        s.line(...at(3,side*(4+d)),...at(r-2,side),c,2,base);
      }
      s.line(...at(0,r+2+d),...at(r+2+d,0),p[d?1:0],2,base);
    }
    s.line(...at(r-3,0),...at(r-7,0),p[3],2,base);
  }
  stud(s,x,y,p);
}

// 错缝青石、剑台大理石、锻坊陶砖和墓道石棺盖板。
function stone(s,kind,v,rng) {
  const p=palettes[kind], crypt=kind==='slate', white=kind==='jade';
  const lane=v>=10;
  const bh=white?32:crypt?32:16;
  const bw=white?64:crypt?32:kind==='wharf'?32:16;
  const offset=(v&1)?5:9;
  for(let y=0;y<64;y++)for(let x=0;x<64;x++){
    const row=Math.floor((y+7)/bh);
    const u=(x+(row%2)*Math.floor(bw/2)+7)%bw, k=(y+7)%bh;
    const left=Math.min(u,bw-u-1),top=Math.min(k,bh-k-1);
    const corner=left+top;
    const ix=Math.floor((x+(row%2)*Math.floor(bw/2)+7)/bw);
    const tint=(ix*17+row*7+offset+v)%13;
    const med=lane?4:3;
    let tone=med;
    if(tint<3) tone--;
    else if(tint>10) tone++;
    const crack=crypt?3:1;
    if(!k || !u || corner<=crack) tone=crypt?0:1;
    else if(k===bh-1 || u===bw-1) tone=Math.max(1,tone-1);
    else if(k===1 || (u===1 && k<bh-4)) tone=Math.min(5,tone+1);
    else if(white && Math.abs((u+2*k+(v+row)*6)%49-8)<1.5 && rng()<.68) tone=Math.max(2,tone-1);
    else if(crypt && (u===4 || k===5 || k===bh-6 || u===bw-5) && corner>10 && left>3 && top>4) tone=2;
    else if(kind==='clay' && (ix+row+v)%5===0 && top>2 && left>2) tone=2;
    s.px(x,y,p[tone],1,base);
  }
  if(v<10 && v%3===1) {
    let x=14+Math.floor(rng()*29),y=8+Math.floor(rng()*23);
    for(let i=0;i<5;i++){
      const dx=Math.round(rng()*8)-5,dy=Math.round(rng()*4)+1;
      s.line(x+1,y,x+dx+1,y+dy,p[4],2,base);
      s.line(x,y,x+dx,y+dy,p[1],2,base);
      if(i===1) s.line(x,y,x+7,y-3,p[2],2,base);
      x+=dx;y+=dy;
    }
  }
  if(kind==='wharf' && v<10) {
    // 青苔顺着石缝生长，旧港不铺满同一种底色。
    for(let patch=0;patch<((v%3)+1);patch++){
      const x=9+Math.floor(rng()*42),y=9+Math.floor(rng()*4)*16;
      for(let j=0;j<12;j++){
        const a=x+Math.floor(rng()*15)-7,b=y+Math.floor((rng()+rng())*4)-4;
        s.rect(a,b,Math.ceil(rng()*4),1+(j%2),['#526650','#687955','#889058','#4e6356'][j%4],2,base);
      }
    }
  }
}

function boards(s,v,rng) {
  const p=palettes.timber;
  for(let i=0;i<4;i++){
    const y=i*16,beg=(i%2)*32+15,mid=i===1?2:3;
    s.rect(0,y,64,16,p[0],1,base);
    s.rect(0,y+1,64,13,p[mid],1,base);
    s.rect(0,y+1,64,2,p[4],1,base);
    s.rect(0,y+14,64,1,p[1],1,base);
    for(let k=0;k<10;k++){
      const x=Math.floor(rng()*48),h=y+3+Math.floor(rng()*10);
      s.rect(x,h,4+Math.floor(rng()*12),1,p[mid + (k%2?1:-1)],1,base);
    }
    s.rect(beg,y+1,2,14,p[1],1,base);
    for(const x of [beg-4,beg+4]){
      s.rect(x,y+6,2,2,p[0],1,base);
      s.px(x,y+6,p[5],1,base);
    }
  }
  if(v===3){
    s.rect(6,0,6,64,'#594b3f',2,base);
    stud(s,9,9,bronze);stud(s,9,53,bronze);
  }
}

// 机关城走斜向齿槽，天宫用带倒角的舱板与并行导轨。
function plate(s,kind,v){
  const gear=kind==='dial',p=palettes[kind],rim=gear?brass:ice;
  for(let y=0;y<64;y++)for(let x=0;x<64;x++){
    const u=gear?(x+y+16)%64:x,k=gear?(64+x-y+16)%64:y;
    const dx=Math.min(u,63-u),dy=Math.min(k,63-k);
    const d=gear?Math.min(dx,dy):Math.min(dx,dy,dx+dy-8);
    let tone=3;
    if(d<1)tone=0;
    else if(d<3)tone=(u+k<65)?4:1;
    else if(d===4 || d===11)tone=2;
    else if(d<11)tone=(v%3===2)?2:3;
    else if(!gear && Math.min(dx,dy)>15)tone=v%4===1?2:3;
    else if(gear && Math.min(dx,dy)>19 && v%3===2)tone=4;
    s.px(x,y,p[tone],1,base);
  }
  if(gear){
    for(const x of [16,48])for(const y of [16,48]) {
      if((x+y===64) !== (v%4===0))stud(s,x,y,rim);
    }
    if(v%5===0){
      for(let i=0;i<7;i++){
        const x=13+i*4;
        s.line(x,31,x+9,22,p[1],2,base);
      }
    }
  }else{
    for(const x of [9,54])for(const y of [9,54])stud(s,x,y,p);
    const x=v%2===0?8:53;
    s.rect(x,21,3,22,p[0],2,base);
    s.rect(x+1,22,1,15,rim[v%3===2?3:2],2,base);
    if(v%3===1)for(let y=22;y<=41;y+=4) {
      s.rect(22,y,20,2,p[0],2,base);
      s.rect(22,y+2,20,1,p[4],2,base);
    }
  }
}

function draw(s,kind,v){
  const rng=noiseSource(481097+v*67+kind.charCodeAt(1)*239);
  const p=palettes[kind];
  if(kind==='timber')boards(s,v,rng);
  else if(kind==='dial' || kind==='hull')plate(s,kind,v);
  else stone(s,kind,v,rng);
  for(let j=0;j<(kind==='slate'?42:23);j++){
    const x=1+Math.floor(rng()*56),y=2+Math.floor(rng()*60);
    const len=j%5+1;
    s.rect(x,y,len,1,p[j%3?2:4],2,base);
    if(!(j%5))s.rect(x+2,y-1,2,1,p[4],2,base);
  }
  if(v>=10){
    const rim=kind==='hull'?ice:kind==='jade'?bronze:kind==='clay'?rust:brass;
    if(v===12)rosette(s,32,32,rim,20);
    if(v===11 || v===13){
      const across=v===11;
      for(const side of [4,55]){
        for(let i=0;i<5;i++){
          const u=side+i;
          s.rect(across?0:u,across?u:0,across?64:1,across?1:64,rim[[0,3,2,1,0][i]],2,base);
        }
      }
      if(kind==='clay'){
        s.rect(10,12,44,40,p[1],2,base);
        for(let y=14;y<51;y+=6){
          s.rect(12,y,40,4,'#493433',2,base);
          s.rect(12,y+4,40,1,p[4],2,base);
        }
      }
    }
  }
}

// 依靠真实坐标延续地纹，路口与中轴线的饰件不参与散点抽取。
export function districtPaving(theme,x,y,g,hash) {
  if(g==='meadow')return 'grass_'+(hash%64);
  if(g!=='siege_stone' && g!=='stone_floor' && g!=='space_deck')return '';
  let kind;
  switch(theme){
    case 'merchant': {
      if(x<19 || (y>=12 && y<=16 && (x<24 || x>35)))return 'street_timber_'+(hash%4);
      kind='wharf';break;
    }
    case 'sword': kind='jade';break;
    case 'corp': kind='clay';break;
    case 'mojia': kind='dial';break;
    case 'undead': kind='slate';break;
    default: kind='hull';
  }
  let variant=(hash>>>3)%10;
  const cross=theme==='merchant'?y===10||y===19:theme==='sword'?y===8||y===21:y===14;
  const spine=theme==='merchant'?x===28:theme==='corp'?x===27:x===29;
  if(cross && spine)variant=12;
  else if(cross)variant=11;
  else if(spine)variant=13;
  else if((theme==='merchant'?y===9||y===20:theme==='sword'?x>=28:Math.abs(y-14)<3) && (hash&3)!==0)variant=10;
  return 'street_'+kind+'_'+variant;
}

export function registerDistrictArt(bank) {
  if (!bank?.tiles || typeof document==='undefined') return;
  for(const kind of Object.keys(palettes)){
    for(let v=0;v<(kind==='timber'?4:14);v++){
      bank.tiles['street_'+kind+'_'+v]=makeHdSprite(64,64,32,32,s=>draw(s,kind,v),{profile:'tile'});
    }
  }
}
