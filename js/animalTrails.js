// Walking routes for tracking quarry and bringing tame stock back through explored land.
import { BUILDINGS, TILE_SIZE as S } from './config.js';
import { getTile, isTileSolid } from './world.js';

const tile = v => Math.floor(v / S);
const center = v => (v + .5) * S;
const cardinals = [[0,1],[1,0],[0,-1],[-1,0]];

// One bounded search per route, never per frame. Adjacent goals may be used for blocked targets.
export function surfacePath(world, from, to, { near = 0, limit = 4800, stock = false, gates = null } = {}) {
  if (!world || ![from?.x,from?.y,to?.x,to?.y].every(Number.isFinite)) return null;
  const sx=tile(from.x), sy=tile(from.y), tx=tile(to.x), ty=tile(to.y);
  const d = (x,y) => Math.abs(x-tx)+Math.abs(y-ty);
  if (d(sx,sy) <= near) return [];
  const heap=[], best=new Map();
  function push(x,y,parent,cost) {
    const key=x+','+y;
    if (best.has(key) && best.get(key)<=cost) return;
    if (parent) {
      const t=getTile(world,x,y,false);
      if (!t || isTileSolid(world,x,y)) return;
      // A loose animal cannot cross a stock fence. A led animal can use its keeper's pass.
      if (stock && t.building && !t.building.blueprint && BUILDINGS[t.building.id]?.blocksAnimals && !gates?.has(key)) return;
    }
    const n={x,y,parent,cost,score:cost*100+d(x,y)*101,key};
    best.set(key,cost);
    let i=heap.length;
    while (i) {
      const j=(i-1)>>1;
      if (heap[j].score<=n.score) break;
      heap[i]=heap[j]; i=j;
    }
    heap[i]=n;
  }
  push(sx,sy,null,0);
  for (let visited=0; heap.length && visited<limit; visited++) {
    const n=heap[0], tail=heap.pop();
    if (heap.length) {
      let i=0;
      while (i*2+1<heap.length) {
        let j=i*2+1;
        if (j+1<heap.length && heap[j+1].score<heap[j].score) j++;
        if (heap[j].score>=tail.score) break;
        heap[i]=heap[j]; i=j;
      }
      heap[i]=tail;
    }
    if (n.cost!==best.get(n.key)) continue;
    if (d(n.x,n.y)<=near) {
      const points=[];
      for (let p=n;p.parent;p=p.parent) points.push({x:center(p.x),y:center(p.y)});
      return points;
    }
    for (const [u,v] of cardinals) push(n.x+u,n.y+v,n,n.cost+1);
  }
  return null;
}

const guides=new WeakMap();

// Follow the contour of a bank or wall. A straight arrow is misleading here: the next
// four paw prints often have to point away from the animal to get to a bridge.
export function trailSteps(game,target) {
  const w=game.worlds?.surface, p=game.player;
  if (!w || !p || !target || game.activeLayer!=='surface') return [];
  let state=guides.get(game);
  const now=game.simElapsed ?? game.elapsed ?? 0;
  const tx=tile(target.x), ty=tile(target.y);
  const moved=!state || Math.abs(state.tx-tx)+Math.abs(state.ty-ty)>2;
  if (state?.path) {
    while (state.path.length) {
      const next=state.path.at(-1);
      if (tile(next.x)!==tile(p.x) || tile(next.y)!==tile(p.y)) break;
      state.path.pop();
    }
  }
  const next=state?.path?.at(-1);
  const offTrail=next && Math.abs(tile(next.x)-tile(p.x))+Math.abs(tile(next.y)-tile(p.y))>1;
  if (!state || state.world!==w || target!==state.target || state.version!==w._buildingVersion ||
      ((moved || offTrail || !next) && now>=state.until) || now<state.time) {
    const path=surfacePath(w,p,target,{near:1});
    state={world:w,target,tx,ty,path,version:w._buildingVersion,time:now,until:now+(path?.length ? .3 : 1.4)};
    guides.set(game,state);
  }
  if (!state.path?.length) return [];
  const marks=[];
  let sx=p.x, sy=p.y, gap=39;
  for (let i=state.path.length-1;i>=0 && marks.length<4;i--) {
    const {x,y}=state.path[i], len=Math.hypot(x-sx,y-sy);
    if (len>2*S || isTileSolid(w,tile(x),tile(y))) break;
    const angle=Math.atan2(y-sy,x-sx);
    while (gap<=len && marks.length<4) {
      const shift=marks.length%2 ? 4 : -4;
      const mx=sx+Math.cos(angle)*gap-Math.sin(angle)*shift;
      const my=sy+Math.sin(angle)*gap+Math.cos(angle)*shift;
      if (!isTileSolid(w,tile(mx),tile(my))) marks.push({x:Math.round(mx),y:Math.round(my),angle});
      gap+=22;
    }
    gap-=len;
    sx=x; sy=y;
  }
  return marks;
}
