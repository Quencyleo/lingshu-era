// 工业屏障只取普通用电分完后的余量；阵法的蓄盾、命中、存档仍归 formation。
// 本地防区由电网按建筑索引重算，客机仅投影房主的有效防区。坐标均取格心。
import { TILE_SIZE } from './config.js';
import { hasSimulationAuthority } from './coreRegistry.js';

export const GLOBAL_TOWERS=3;
const R=5*TILE_SIZE, reserve=24;
const fields=new WeakMap();
const row=(x,y)=>({x:(x+.5)*TILE_SIZE,y:(y+.5)*TILE_SIZE,tx:x,ty:y});
export function linkFields(g,cores,guns) {
  if(!hasSimulationAuthority(g)) return;
  const p=g.power, sites=[];
  if(cores.length && guns.length && p.defenseRatio>=1 && p.surplus>=reserve) {
    const nodes=new Set(guns.map(t=>t.x+','+t.y));
    // 固定接线次序；拆塔、断电不遗留一份独立的永久护盾。
    cores.sort((a,b)=>a.y-b.y||a.x-b.x);
    for(const t of cores) {
      if((sites.length+1)*reserve>p.surplus) break;
      for(let j=-4;j<=4;j++) {
        let linked=false;
        for(let i=-4;i<=4;i++) if(i*i+j*j<=16 && nodes.has((t.x+i)+','+(t.y+j))) {
          sites.push(row(t.x,t.y));
          linked=true;
          break;
        }
        if(linked) break;
      }
    }
  }
  fields.set(p,sites);
}

const previews=new WeakMap();
export function fieldSites(g) {
  if(hasSimulationAuthority(g)) return fields.get(g.power)||[];
  const peer=previews.get(g);
  return peer && peer.world===g.worlds?.surface && peer.room===g.multiplayer?.roomId ? peer.sites : [];
}
export function previewFields(g,rows=[]) {
  if(!Array.isArray(rows)||rows.length>64||rows.some(r=>!Array.isArray(r)||r.length!==2||
      !r.every(v=>Number.isInteger(v)&&Math.abs(v)<=1000000))) return false;
  previews.set(g,{world:g.worlds?.surface, room:g.multiplayer?.roomId, sites:rows.map(r=>row(...r))});
  return true;
}
export function clearFields(g){previews.delete(g);}

// 只拦从外向内的轻弹，绝不穿过更早命中的地形或角色。无耗盾副本或跨端扣款。
export function screenBolt(g,pr,x,y,endT,intersect) {
  if(g.activeLayer!=='surface'||pr.from!=='enemy'||pr.splash||pr.dmg>40||!(pr.dmg>0)) return false;
  let best;
  for(const field of fieldSites(g)) {
    const dx=pr.x-field.x,dy=pr.y-field.y;
    if(dx*dx+dy*dy<R*R || dx*(x-pr.x)+dy*(y-pr.y)>=0) continue;
    const hit=intersect(pr.x,pr.y,x,y,field.x,field.y,R);
    if(hit && hit.t<=endT && (!best||hit.t<best.t)) best=hit;
  }
  if(!best) return false;
  g.spawnParticles?.(best.x,best.y,'#73ebfc',7);
  g.spawnFloat?.(best.x,best.y-8,'力场拦截','#b1f9ff');
  return true;
}

export function drawGrid(ctx,g,minX,minY,maxX,maxY) {
  if(g.activeLayer!=='surface') return;
  const phase=(g.simElapsed||0)*.45;
  for(const f of fieldSites(g)) {
    if(f.tx+5<minX||f.tx-5>maxX||f.ty+5<minY||f.ty-5>maxY) continue;
    ctx.save();
    ctx.translate(f.x,f.y);
    const tint=ctx.createRadialGradient(0,0,R*.74,0,0,R);
    tint.addColorStop(0,'rgba(61,210,255,0)');
    tint.addColorStop(1,'rgba(61,210,255,.19)');
    ctx.fillStyle=tint;
    ctx.beginPath();ctx.arc(0,0,R,0,Math.PI*2);ctx.fill();
    ctx.lineWidth=2.5;ctx.strokeStyle='rgba(8,61,108,.65)';ctx.stroke();
    ctx.lineWidth=1;ctx.strokeStyle='#a3f5ff';ctx.stroke();
    for(let i=0;i<8;i++){
      const a=i*Math.PI/4;
      ctx.beginPath();ctx.arc(0,0,R-4,a+.03,a+.73);
      ctx.strokeStyle='rgba(77,216,255,.7)';ctx.lineWidth=2;ctx.stroke();
      ctx.beginPath();ctx.arc(0,0,R-4,a+.05+phase,a+.14+phase);
      ctx.strokeStyle='#e0ffff';ctx.lineWidth=2;ctx.stroke();
    }
    ctx.restore();
  }
}

// 复用护山系统的实时盾池；三塔未满供时仍可用余盾保护各自半径。
export function globalCover(g,pd) {
  return !!(pd?.domeCount>=GLOBAL_TOWERS && pd.shield>0 && g.power?.gen>0 &&
    (g.power.defenseRatio??g.power.formationRatio)>=1);
}
