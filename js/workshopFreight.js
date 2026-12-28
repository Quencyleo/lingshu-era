// 一只原木箱可以挂一块货签。货签只指向原有宗门仓的一种实物，不另外记库存。
// 机运只预订一趟航程；抵达后由原农艺时钟核对并结算。途中读档、改单、
// 拆机港或撤单都不需要复制货物或凭空退款。
import { ITEMS, TILE_SIZE } from './config.js';
import { STOCK_REACH, storedUnits } from './coreOverhaul.js';
import { hasSimulationAuthority } from './coreRegistry.js';
import { getTile } from './world.js';

export const keyOf = t => t.x + ',' + t.y;
const within = (a,b) => (a.x-b.x)**2 + (a.y-b.y)**2 <= STOCK_REACH.drone_hub**2;
const dist = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
const signed = new WeakMap();
export const validBinKey = s => typeof s==='string' && /^-?\d{1,7},-?\d{1,7}$/.test(s);
export const isChest = b => b?.id==='storage_chest' && !b.hostile && !b.townOwned && !b.isPart &&
  !b.blueprint && !b.isBlueprint && !b.dormant && !b.ancient && b.completed!==false && !(b.hp<=0);

export function binAt(g,t) {
  if (!isChest(t?.building)) return null;
  const label=g.orchardWorks?.bins?.[keyOf(t)];
  if (!label) return null;
  if (!signed.has(label)) signed.set(label,t.building);
  return signed.get(label)===t.building ? label.item : null;
}

export function markBin(g,t,item) {
  const s=g.orchardWorks;
  const bins=s.bins??={};
  if (item) {
    bins[keyOf(t)]={item};
    signed.set(bins[keyOf(t)],t.building);
  } else delete bins[keyOf(t)];
  s.rev++;
}

export function binLocked(g,key) {
  return Object.values(g.orchardWorks?.lines||{}).some(l=>l.plan?.bin===key);
}

export function snapshotBins(g) {
  const bins=[];
  for (const [k,label] of Object.entries(g.orchardWorks?.bins||{})) {
    const [x,y]=k.split(',').map(Number);
    const t=getTile(g.worlds?.surface??g.world,x,y,false);
    if (!t || binAt(g,t)) bins.push([k,label.item]);
  }
  return bins;
}

export function readBins(rows) {
  const bins={};
  if (Array.isArray(rows)) for (const r of rows.slice(0,128)) {
    if (!Array.isArray(r) || !validBinKey(r[0]) || typeof r[1]!=='string' || !Object.hasOwn(ITEMS,r[1])) continue;
    bins[r[0]]={item:r[1]};
  }
  return bins;
}

// 机港半径要同时覆盖工位与成品箱；优先到实体仓点提货，没有第二只箱时由机港仓口发料。
export function route(g,t,key,nodes) {
  if (!validBinKey(key)) return null;
  const [x,y]=key.split(',').map(Number);
  const box=getTile(g.worlds?.surface??g.world,x,y,false);
  if (!isChest(box?.building)) return null;
  let hub=null;
  for (const n of nodes) {
    if (n.id!=='drone_hub' || !within(t,n) || !within(box,n)) continue;
    if (!hub || dist(n,t)<dist(hub,t)) hub=n;
  }
  if (!hub) return null;
  let from=null;
  for (const n of nodes) {
    if (n.id==='drone_hub' || n.id==='camp' || keyOf(n)===key || !within(n,hub) ||
        g.orchardWorks?.bins?.[keyOf(n)]) continue;
    if (!from || dist(n,t)<dist(from,t)) from=n;
  }
  return {hub,box,from:from||hub};
}

export function routes(g,t,nodes) {
  return nodes.filter(n=>n.id==='storage_chest' && dist(n,t)<=2*STOCK_REACH.drone_hub)
    .map(n=>route(g,t,keyOf(n),nodes)).filter(Boolean)
    .sort((a,b)=>dist(a.box,t)-dist(b.box,t));
}

export function release(d) {
  delete d.workshopTrip;
  d.state='idle';
  d.waitTimer=.6;
  d.vx=d.vy=0;
}

// 每轮先收成，再投料。一次只给每台机器派一架，只有抵达且仍满足条件时才允许结算。
export function flightDesk(g) {
  const fleet=g.logisticsDrones||[];
  const pending=new Map(), idle=new Map();
  for (const d of fleet) {
    if (d.workshopTrip) pending.set(d.workshopTrip.station,d);
    else if (d.state==='idle' && !d.carryItem && !d.manifest) {
      if (!idle.has(d.hubKey)) idle.set(d.hubKey,[]);
      idle.get(d.hubKey).push(d);
    }
  }
  return {
    reserved:new Set(),
    arrived(t,link,delivery,item) {
      const station=keyOf(t), hub=keyOf(link.hub);
      const a=delivery?t:link.from, b=delivery?link.box:t;
      const ticket=[hub,keyOf(a),keyOf(b),item,delivery].join(':');
      const old=pending.get(station);
      if (old) {
        pending.delete(station);
        if (old.workshopTrip.ticket===ticket) {
          if (old.workshopTrip.stage!==2) {
            this.reserved.add(station);
            return false;
          }
          release(old);
          return true;
        }
        release(old);
      }
      const d=idle.get(hub)?.pop();
      if (d) {
        this.reserved.add(station);
        d.state='workshop';
        d.workshopTrip={ticket,station,item,delivery,stage:0,
          x:(b.x+.5)*TILE_SIZE,y:(b.y+.5)*TILE_SIZE};
        d.targetX=(a.x+.5)*TILE_SIZE;
        d.targetY=(a.y+.5)*TILE_SIZE;
      }
      return false;
    },
    finish() { for (const d of pending.values()) release(d); },
  };
}

// 工业系统原有的飞行速度、供电门槛与两个机位。stage 0 空载去取，1 吊运，2 到站等验收。
export function fly(g,d,speed,dt) {
  const trip=d.workshopTrip;
  if (!trip || !hasSimulationAuthority(g)) return release(d);
  if (trip.stage===2) return;
  const dx=d.targetX-d.x,dy=d.targetY-d.y,len=Math.hypot(dx,dy);
  if (len>speed*dt && len>.01) {
    d.vx=speed*dx/len; d.vy=speed*dy/len;
    d.x+=d.vx*dt; d.y+=d.vy*dt;
    return;
  }
  d.x=d.targetX; d.y=d.targetY; d.vx=d.vy=0;
  trip.stage++;
  d.targetX=trip.x; d.targetY=trip.y;
}

export function binCount(g,t) {
  const id=binAt(g,t);
  if (!id || !hasSimulationAuthority(g)) return null;
  return storedUnits(g,id);
}
