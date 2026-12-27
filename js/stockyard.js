// 院内货堆和回收航线。只认原物，不创建第二份待领取的副本。
import { ITEMS, TILE_SIZE } from './config.js';
import { hasSimulationAuthority } from './coreRegistry.js';

const GATHER_RADIUS = 2.25 * TILE_SIZE;
export const RECOVERY_TILES = 15;
const LIFT_LIMIT = 18;

function atRest(d,delay) {
  return !!d && !d.settled && !d.collected && !d.magnetizing && !d.visualOnly && !d.coopDropId
    && Number.isFinite(d.x) && Number.isFinite(d.y) && !d.z && !d.vz
    && Number.isSafeInteger(d.qty) && d.qty>0 && Object.hasOwn(ITEMS,d.itemId)
    && d.age>=Math.max(delay,d.pickupDelay || 0) && !(d._claimedBy && d.age < d._claimUntil);
}

// 大量物品在同一格同时爆出时共用一次落地弹跳，保留最晚可拾取时间。
export function shareBurst(drops,d) {
  if (d.visualOnly || d.coopDropId || d.harvest || !Number.isSafeInteger(d.qty)) return null;
  for (let i=drops.length-1;i>=Math.max(0,drops.length-24);i--) {
    const p=drops[i];
    if (!p || p.itemId!==d.itemId || p.layer!==d.layer || p.riftId!==d.riftId || p.harvest ||
      p.visualOnly || p.coopDropId || p.magnetizing || p.collected || p.settled || p._claimedBy ||
      p.age>0.2 || Math.floor(d.x/TILE_SIZE)!==Math.floor(p.x/TILE_SIZE) ||
      Math.floor(d.y/TILE_SIZE)!==Math.floor(p.y/TILE_SIZE) || !Number.isSafeInteger(p.qty+d.qty)) continue;
    p.qty+=d.qty;
    p.pickupDelay=Math.max(p.pickupDelay||0,(p.age||0)+(d.pickupDelay||0));
    return p;
  }
  return null;
}

// 可见掉落停稳一段时间后才扎堆。保留锚点、品质、采收日期、所在层和秘境归属。
export function stackGroundGoods(game) {
  if (!hasSimulationAuthority(game)) return;
  const drops=game.lootDrops;
  const bins=new Map();
  let keep=0;
  for (const d of drops) {
    if (!d || d.settled || d.collected) continue;
    if (!atRest(d,8)) { drops[keep++]=d; continue; }
    const key=[d.layer || 'surface',d.riftId,d.itemId,d.harvest?.quality,d.harvest?.harvestedDay].join('|');
    const bx=Math.floor(d.x/GATHER_RADIUS),by=Math.floor(d.y/GATHER_RADIUS);
    let dest, nearest=GATHER_RADIUS*GATHER_RADIUS;
    for(let j=by-1;j<=by+1;j++) for(let i=bx-1;i<=bx+1;i++) {
      const bin=bins.get(key+'|'+i+','+j);
      if (!bin) continue;
      for (const pile of bin) {
        const r=(pile.x-d.x)**2+(pile.y-d.y)**2;
        if (r<=nearest && Number.isSafeInteger(pile.qty+d.qty)) { dest=pile; nearest=r; }
      }
    }
    if (dest) {
      dest.qty+=d.qty;
      d.settled=true;
      continue;
    }
    const cell=key+'|'+bx+','+by;
    if (!bins.has(cell)) bins.set(cell,[]);
    bins.get(cell).push(d);
    drops[keep++]=d;
  }
  drops.length=keep;
}

function recoverable(d) {
  return atRest(d,5) && !d.riftId && (!d.layer || d.layer==='surface') && !d._netSynced
    && ITEMS[d.itemId].cat!=='currency';
}

export function recoveryGroundJobs(game) {
  if (!hasSimulationAuthority(game) || !Array.isArray(game.lootDrops)) return [];
  return game.lootDrops.filter(recoverable).map(drop=>({
    x:Math.floor(drop.x/TILE_SIZE),y:Math.floor(drop.y/TILE_SIZE),drop,
  }));
}

// 预约不锁住玩家和门人。抵达时复核原物和仓容，提前拾走或仓满都空返。
export function liftGroundGoods(game,job,capacity) {
  const d=job.drop;
  if (!hasSimulationAuthority(game) || !recoverable(d) || !game.lootDrops?.includes(d) ||
    Math.floor(d.x/TILE_SIZE)!==job.tx || Math.floor(d.y/TILE_SIZE)!==job.ty ||
    d.itemId!==job.expectedItem || !Number.isSafeInteger(job.expectedCount) || job.expectedCount<=0) return null;
  const count=Math.min(d.qty,capacity,LIFT_LIMIT,job.expectedCount);
  if (!Number.isSafeInteger(count) || count<=0) return null;
  d.qty-=count;
  if (!d.qty) {
    d.settled=true;
    game.lootDrops.splice(game.lootDrops.indexOf(d),1);
  }
  game.spawnFloat?.(d.x,d.y-18,'吊运 '+count,'#b2ecda');
  return {item:d.itemId,count,source:d.harvest?'farm':'salvage',industrial:false,
    quality:d.harvest?.quality,harvestedDay:d.harvest?.harvestedDay,alreadyCredited:false};
}
