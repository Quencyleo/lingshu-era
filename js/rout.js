// 劫掠队进入山门后有明确的撤退时间，和血月、关隘、奇遇护送的胜负互不干扰。
import { TILE_SIZE } from './config.js';
import { hasSimulationAuthority } from './coreRegistry.js';

function clock(game) {
  return (Math.max(1,game.day || 1)-1)*24+(game.timeOfDay || 0);
}
export function joinSortie(game,en) {
  en.sortieEnd=clock(game)+8;
  en.aggro=true;
}

export function turnForHome(game,en,center) {
  if (!en.sortieEnd || !center || clock(game)<en.sortieEnd) return false;
  if (en.aggro) {
    en.aggro=false;
    en._tell=null;
    en.targetBeastId=null;
    game.spawnFloat?.(en.x,en.y-28,'撤离','#b5c5cd');
  }
  en.facing=Math.atan2(en.y-center.y,en.x-center.x);
  en.vx=86*Math.cos(en.facing);
  en.vy=86*Math.sin(en.facing);
  en.state='撤往山外';
  return true;
}

function distant(game,x,y) {
  if (game.activeLayer==='surface' && game.player &&
      Math.hypot(game.player.x-x,game.player.y-y)<TILE_SIZE*19) return false;
  const peers=game.multiplayer?.remotePlayersById;
  if (peers) for (const peer of peers instanceof Map?peers.values():Object.values(peers)) {
    if (peer && (!peer.layer || peer.layer==='surface') && Math.hypot(peer.x-x,peer.y-y)<TILE_SIZE*19) return false;
  }
  return true;
}

// 离场者不触发死亡、掉落和军功。旧档若累积大量无主残兵，也只收拢视野外、满血的普通野怪。
export function recallStrays(game,isWild) {
  const list=game.enemies?.surface;
  if (!Array.isArray(list) || !hasSimulationAuthority(game)) return 0;
  const now=clock(game);
  let wild=0,retired=0;
  for(let i=list.length-1;i>=0;i--) {
    const e=list[i];
    if (!e || e.hp<=0 || e.isBoss || e.isGuardian || e.captured || e.downed || e.isElite) continue;
    const routed=e.sortieEnd && now>=e.sortieEnd;
    if (!routed && (!isWild(e,game) || ++wild<=30 || e.hp<e.maxHp || e._tell)) continue;
    if (!distant(game,e.x,e.y)) continue;
    list.splice(i,1);
    retired++;
  }
  return retired;
}
