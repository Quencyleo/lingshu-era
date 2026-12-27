// 水色沿岸线距离过渡；每帧包含岸、砾与浪，缩放时不会透出底层暗缝。
import { makeHdSprite, MAT } from './pixelKernel.js';
import { noiseSource } from './pixelCraft.js';

const floor = MAT.NO_OUTLINE | MAT.DITHER;
const tile = paint => makeHdSprite(64,64,32,32,paint,{profile:'tile'});
const TAU = Math.PI * 2;
const wet = t => t?.ground === 'water' && !t.isBridge && !t.isEnergyBridge;
const land = t => t && !wet(t) && t.ground !== 'void_space' && !t.isBridge && !t.isEnergyBridge;
const maskOf = (n,e,s,w,p) => (p(n)?1:0) | (p(e)?2:0) | (p(s)?4:0) | (p(w)?8:0);

export function bridgeEdgeMask(n,e,s,w) {
  return maskOf(n,e,s,w,t => wet(t) || t?.ground === 'poison_moat' || t?.ground === 'lava_moat');
}

export function riverEdgeMask(grid,i) {
  const mask = maskOf(grid[i-18],grid[i+1],grid[i+18],grid[i-1],land);
  if (mask) return mask;
  // 陆角外侧一小段浅滩，不把斜对岸整格染成浅水。
  if (land(grid[i-19])) return 16;
  if (land(grid[i-17])) return 17;
  if (land(grid[i+19])) return 18;
  if (land(grid[i+17])) return 19;
  return 0;
}

const water = ['#133546','#153b4d','#184252','#194858','#1d5262','#205e6b','#276b72','#317b7e','#438d88','#64a599'];
const wash = ['#75b5ac','#8ec9b4','#cde3cb'];
const bank = ['#30433c','#435644','#536a48','#66804e','#839557'];
const earth = ['#2d4041','#494941','#695d4b','#897456','#a48b61'];
const gravel = ['#343f45','#4b5450','#68736a','#91937a','#c2b18b'];

function coast(v, dir) {
  return Float32Array.from({length:64},(_,i)=>{
    const t = TAU * i / 63;
    return 7 + Math.sin(t * 2) * 1.4 + Math.sin(t * 5) * .6 + Math.sin(t * .5) *
      (Math.sin(t + v * 1.83 + dir * .4) * 4 + Math.cos(t * 3 + v) * 1.4);
  });
}

// 两个岸面相交时弯入水中，避免每个拐角都是截然相同的直角。
function softMin(a,b) {
  const bend = Math.max(0, 1-Math.abs(a-b)/24);
  return Math.min(a,b) - bend*bend*6;
}

function shoreField(mask,v) {
  const data = new Float32Array(4096);
  const north=coast(v,0), east=coast(v,1), south=coast(v,2), west=coast(v,3);
  for (let y=0;y<64;y++) for (let x=0;x<64;x++) {
    let d=128;
    if (mask<16) {
      if (mask&1) d = y-north[x]-2;
      if (mask&4) d = Math.min(d,64-y-south[x]);
      if (mask&2) d = softMin(d,63-x-east[y]);
      if (mask&8) d = softMin(d,x-west[y]);
    } else {
      const dx=mask===16 || mask===19 ? x:63-x;
      const dy=mask===16 || mask===17 ? y:63-y;
      d=Math.sqrt(dx*dx+dy*dy)-7;
    }
    data[y*64+x]=d;
  }
  return data;
}

function ripples(frame,v) {
  const lines = new Float32Array(4096);
  const phase = frame * Math.PI / 2;
  for (let y=0;y<64;y++) {
    const u = y / 64 * TAU;
    const flow = Math.sin(u*5 + phase)*.35;
    for (let x=0;x<64;x++) {
      const t = x / 64 * TAU;
      const turn = Math.sin(u*.5)*Math.sin(t*.5);
      const crest = Math.sin(t + 5*u + Math.sin(t*2+phase)*.85 + phase);
      const wake = Math.sin(2*t - 9*u + flow + v*turn*4);
      const cross = Math.cos(3*t + u*17 + Math.cos(t - phase));
      lines[y*64+x] = crest*.54 + wake*.28 + cross*.18 + Math.sin(v*2 + u*3 + t*2 + phase)*turn*.3;
    }
  }
  return lines;
}

function pebble(s,x,y,rx,ry) {
  s.disc(x+1,y+1,rx+1,ry,earth[0],2,floor);
  s.disc(x,y,rx,ry,gravel[1],2,floor);
  s.disc(x-1,y-1,rx-.5,ry-.5,gravel[2],2,floor);
  s.rect(x-rx+1,y-ry,rx,1,gravel[4],2,floor);
}
function leaves(s,x,y) {
  s.disc(x,y,5,2,'#275449',3,floor);
  for (const [dx,h] of [[-4,5],[1,10],[3,6]]) {
    s.line(x,y-1,x+dx,y-h,'#344d35',3,floor,3);
    s.line(x-1,y-2,x+dx-1,y-h-1,'#7d984c',3,floor);
    s.px(x+dx-1,y-h-1,'#cacc75',3,floor);
  }
  s.line(x+1,y-9,x+2,y-12,'#cb9550',3,floor,2);
}

function waterTile(s,mask,v,dist,wave) {
  const random=noiseSource(3123+v*613+mask*431);
  for (let y=0;y<64;y++) for (let x=0;x<64;x++) {
    const k=y*64+x, w=wave[k], d=dist[k];
    let color;
    if (d>=0) {
      // 弧形近岸浅滩加细碎回流，远处只留少量趋水平方向的反光。
      const shelf = Math.max(0,1-d/30);
      const step = Math.max(0,Math.min(9, Math.floor(2.6+5.7*shelf*shelf+w*1.35)));
      color=water[step];
      if (d<2.3) color=water[2];
      else if (Math.abs(d-4.2-1.2*w) < .72 && w>-.14) color=wash[w>.57?2:1];
      else if (w>.76 && wave[k-64]<w && x>2 && x<61) color=water[Math.min(9,step+2)];
    } else if (d> -4) {
      const n=random();
      color=d>-.85 ? earth[0] : d>-2 ? earth[1] : n<.05 ? earth[4] : earth[2];
    } else {
      color=d> -5 ? bank[1] : d> -6 ? bank[4] : bank[3];
      if (random()<.16) color=bank[2];
    }
    s.px(x,y,color,1,floor);
  }
  if (!mask || mask>=16) return;
  const seed=noiseSource(mask*47+v*2397);
  const seen=[];
  for (let n=0;n<120;n++) {
    const x=5+Math.floor(seed()*54), y=4+Math.floor(seed()*56);
    const d=dist[y*64+x];
    if (Math.abs(d) > 2 || seen.some(p=>Math.abs(p.x-x)+Math.abs(p.y-y)<11)) continue;
    if (seen.length===0 && v===2 && y>13) leaves(s,x,y+1);
    else pebble(s,x,y,2+Math.floor(seed()*3),2+Math.floor(seed()*2));
    seen.push({x,y});
    if (seen.length>3) break;
  }
}

function bridge(s,mask,v) {
  const alongX = !!(mask&5);
  const rnd=noiseSource(2346+v*477);
  const rows=[0,11,22,32,43,53,64];
  const boards = [
    ['#664332','#8e6141','#a47149','#c7905c','#e3b873'],
    ['#634435','#82583d','#926545','#ab7950','#cea06e'],
    ['#66483d','#8d6148','#9a7050','#bb8a5c','#d5b67f'],
  ];
  for (let strip=0;strip<6;strip++) {
    const pal=boards[Math.floor(rnd()*3)];
    const grain = Math.floor(rnd()*32);
    for (let t=0;t<64;t++) {
      const knot=Math.abs(t-grain-11);
      const gap=Math.floor(1.6*Math.sin(t*.18+grain))+(knot<7?1:0);
      for (let y=rows[strip];y<rows[strip+1];y++) {
        const q=y-rows[strip], end=rows[strip+1]-y;
        let col=pal[2];
        if (!q) col='#432f2b';
        else if (q===1) col=pal[4];
        else if (end===1) col=pal[0];
        else if (end===2) col=pal[1];
        else if (q<3 || (q===5+gap && knot<19)) col=pal[3];
        else if ((t+grain)%27<15 && q===6+gap) col=pal[1];
        if (t===1 || t===62) col=pal[1];
        if ((t===6 || t===56) && q===4) col='#49403b';
        s.px(alongX?y:t,alongX?t:y,col,1,floor);
      }
    }
  }
  for (let bit=1;bit<=8;bit*=2) {
    if (!(mask&bit)) continue;
    const across = bit===1 || bit===4;
    const start = bit===1 || bit===8 ? 0 : 57;
    for (let off=0;off<6;off++) {
      const tone=['#986946','#edbd76','#c18c54','#a27048','#875434','#593a2b'][off];
      s.rect(across?0:start+off,across?start+off:0,across?64:1,across?1:64,tone,2,floor);
    }
    for (const t of [11,52]) {
      const x=across?t:start,y=across?start:t;
      s.rect(x,y,7,7,'#392e2a',3,floor);
      s.rect(x,y,6,6,'#745034',3,floor);
      s.rect(x,y,6,3,'#ce9558',3,floor);
      s.rect(x+1,y+1,3,2,'#f7d591',3,floor);
    }
  }
}

export function registerWaterways(bank) {
  if (!bank?.tiles || typeof document==='undefined') return;
  bank.riverTiles=[];
  const waves=Array.from({length:3},(_,v)=>[0,1,2,3].map(f=>ripples(f,v)));
  for (let mask=0;mask<20;mask++) {
    for (let v=0;v<(mask<16?3:1);v++) {
      const dist=shoreField(mask,v);
      const frames=bank.riverTiles[mask*3+v]=[];
      for (let frame=0;frame<4;frame++) {
        const spr=tile(s=>waterTile(s,mask,v,dist,waves[v][frame]));
        frames.push(spr);
        bank.tiles['river_'+mask+'v'+v+'_'+frame]=spr;
        if (mask===0 && v===0) bank.tiles['water_'+frame]=bank.tiles['shallow_water_'+frame]=spr;
      }
      if (mask<16) bank.tiles['planks_'+mask+'v'+v]=tile(s=>bridge(s,mask,v));
    }
  }
  bank.tiles.bridge=bank.tiles.planks_10v0;
}
