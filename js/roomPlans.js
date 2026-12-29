// A plan contains the same individual walls, doors and stations as free
// construction. No virtual occupants, room flags or saved bonus counters.
import { BUILDINGS, TILE_SIZE } from './config.js';
import { registerNetCommand, dispatchNetCommand, hasSimulationAuthority, matchesGuestEscrow } from './coreRegistry.js';
import { accessibleUnits, isPlayerNearStorage, spendPersonalGoods } from './coreOverhaul.js';
import { sanitizeCustomBlueprint, rotateBlueprint, placeCustomBlueprint, validateCustomBlueprintPlacement } from './blueprints.js';
import { getTile, isTileSolid, hasBuildingPart } from './world.js';

const templates = [
  ['cellar','曲香酒坊','artisan_keg','举起灵稻右键投料。酒成后右键取酒，或按住 Shift 右键封坛。封闭酒坊提速 25%。',
    ['#####','#K..#','#...#','##+##']],
  ['alchemy','炼丹房','alchemy_stove','门内留空，炼丹灶单独成室。丹药工单提速 30%。',
    ['#####','#.A.#','#...#','#...#','##+##']],
  ['industry','工业车间','furnace','炉旁接风雷电桩，预留扩建位。熔炼与装配提速 30%。',
    ['#####.', '#..F#W', '#...#.', '##+##.']],
  ['bedroom','弟子厢房','med_bed','可通行的双人卧房，休息回复加快 45%。',
    ['#####','#B.B#','#...#','##+##']],
];
const key = { '#':'wood_wall', '+':'wood_door', K:'artisan_keg', A:'alchemy_stove', F:'furnace', W:'wind_gen', B:'med_bed' };
const plans = new Map();
export const ROOM_PLANS = templates.map(([type,name,station,desc,rows])=>{
  const items=[];
  rows.forEach((row,dy)=>[...row].forEach((sym,dx)=>{
    if (key[sym]) items.push({id:key[sym],dx,dy,dir:1});
  }));
  const bp=sanitizeCustomBlueprint({id:'room_'+type,name,items,createdAt:1});
  if (!bp || bp.items.length!==items.length) throw new Error('房舍样式缺少构件 '+name);
  plans.set(bp.id,bp);
  return { ...bp, id:'__custom_bp__:'+bp.id, station, desc, cost:bp.totalCost, rows };
});

export function roomPlan(id,turn=0) {
  if (!plans.has(id) || !Number.isInteger(turn) || turn<0 || turn>3) return null;
  let bp=plans.get(id);
  for(let i=0;i<turn;i++) bp=rotateBlueprint(bp);
  return bp;
}

function validate(game,p,ctx,sample=null) {
  const bp=sample || roomPlan(p?.id,p?.turn);
  if (!bp || !Number.isSafeInteger(p.tx) || !Number.isSafeInteger(p.ty)) return {ok:false,reason:'房舍样式或位置无效'};
  const remote=ctx?.isRemoteGuest;
  const actor=remote ? game.multiplayer?.remotePlayers?.find(r=>r.playerId===ctx.actorId) : game.player;
  const x=remote ? actor?.targetX ?? actor?.x : actor?.x;
  const y=remote ? actor?.targetY ?? actor?.y : actor?.y;
  if (!actor || !Number.isFinite(x) || !Number.isFinite(y) || actor.dead || actor.hp<=0 ||
      (remote && actor.layer && actor.layer!=='surface') || game.activeLayer!=='surface') {
    return {ok:false,reason:'请在地表营造'};
  }
  if (Math.max(Math.abs(p.tx-x/TILE_SIZE),Math.abs(p.ty-y/TILE_SIZE))>26) {
    return {ok:false,reason:'请靠近工地再规划'};
  }
  if (game.isUnlocked && !game.isUnlocked('build')) return {ok:false,reason:'请先解锁营造'};
  if (bp.items.some(it=>BUILDINGS[it.id]?.reqTech && !game.hasTech?.(BUILDINGS[it.id].reqTech) &&
      (remote || !game._devGodMode))) return {ok:false,reason:'请先研究所需工艺'};
  return {ok:true};
}

export function checkRoomSite(game,bp,x,y) {
  const surface=game.worlds.surface;
  // An obstacle at the threshold must not silently turn a new building
  // into a sealed box. Spare interior cells are reserved for circulation.
  const door=bp.items.find(i=>i.id==='wood_door');
  const [dx,dy]=[[0,1],[-1,0],[0,-1],[1,0]][bp.rotation];
  const entry=getTile(surface,x+door.dx+dx,y+door.dy+dy,true);
  if (!entry || entry.rock || entry.resource || entry.ruin || entry.supplyCrate ||
      isTileSolid(surface,entry.x,entry.y,false) || ['water','deep_water','lava','void'].includes(entry.ground)) {
    return {ok:false,reason:'门外需留一格通道',gx:x+door.dx,gy:y+door.dy};
  }
  for (let i=1;i<bp.width-1;i++) for(let j=1;j<bp.height-1;j++) {
    if (bp.items.some(t=>t.dx===i && t.dy===j)) continue;
    const t=getTile(surface,x+i,y+j,true);
    if (!t || t.rock || t.resource || t.crop || t.ruin || t.supplyCrate ||
        (hasBuildingPart(t) && t.building?.id!=='stone_floor') ||
        isTileSolid(surface,x+i,y+j,false) || ['water','deep_water','lava','void'].includes(t.ground)) {
      return {ok:false,reason:'屋内需留过道',gx:x+i,gy:y+j};
    }
  }
  const local=[game.player,...(game.disciples||[])];
  const remote=game.multiplayer?.remotePlayers || [];
  const onSite=u=>u && !u.dead && !u.away && !u.onExpedition && !(u.hp<=0) && (!u.layer || u.layer==='surface');
  for (const it of bp.items) {
    if (!BUILDINGS[it.id].solid) continue;
    const gx=x+it.dx,gy=y+it.dy;
    const hit=(px,py)=>Math.floor(px/TILE_SIZE)===gx && Math.floor(py/TILE_SIZE)===gy;
    if (local.some(u=>onSite(u) && hit(u.x,u.y)) ||
        remote.some(u=>onSite(u) && hit(u.targetX??u.x,u.targetY??u.y))) {
      return {ok:false,reason:'工地下有人',gx,gy};
    }
  }
  return {ok:true};
}

// 使用与实际下单相同的落点、通道和随身数量。预览不扣账，不生成远处地形。
export function previewRoomPlan(game,bp,tx,ty) {
  const anchor=validate(game,{tx,ty},null,bp);
  if (!anchor.ok) return {...anchor,blocked:anchor.reason,cells:[],missing:[],blueprint:bp};
  const quote=Object.create(game);
  if (game.multiplayer?.connected && !game.multiplayer.isHost) quote._devGodMode=false;
  if (game.coreOverhaul && !quote._devGodMode && !isPlayerNearStorage(game).ok) {
    quote.inv={};
    for (const id of Object.keys(bp.totalCost)) {
      quote.inv[id]=Math.min(Math.floor(game.inv[id]||0),game.coreOverhaul.pocket?.[id]||0);
    }
  }
  const check=validateCustomBlueprintPlacement(quote,bp,tx,ty);
  const site=checkRoomSite(game,bp,tx,ty);
  if (!site.ok) {
    check.ok=false;
    check.blocked=check.reason=site.reason;
    const blocked=check.cells.find(cell=>cell.gx===site.gx&&cell.gy===site.gy);
    if (blocked) blocked.valid=blocked.ok=false;
    else check.obstacle=site;
  }
  return check;
}

registerNetCommand('rooms:plan',{
  domain:'colony', rateLimitMs:180, validate,
  prepareGuestEscrow(game,p) {
    const bp=roomPlan(p?.id,p?.turn);
    if(!bp) return {ok:false,reason:'房舍样式无效'};
    return {ok:true,items:bp.totalCost,fieldCost:true};
  },
  executeHost(game,p,ctx) {
    if (!hasSimulationAuthority(game)) return {ok:false,reason:'host_only'};
    const valid=validate(game,p,ctx);
    if (!valid.ok) return valid;
    const bp=roomPlan(p.id,p.turn);
    const guest=!!ctx?.isRemoteGuest;
    if (guest && !matchesGuestEscrow(p,bp.totalCost)) return {ok:false,reason:'escrow_mismatch'};
    const site=checkRoomSite(game,bp,p.tx,p.ty);
    if (!site.ok) return site;
    const free=!guest && !!game._devGodMode;
    const quote=Object.create(game);
    // Never touch the host wallet to place a paid guest plan. Only the host
    // template determines component IDs, orientation, cost and footprints.
    quote.inv={...bp.totalCost};
    quote._devGodMode=free;
    quote.controlMode=free?'rpg':'colony';
    quote.toast=()=>{};
    if (!free && !guest) {
      for (const id of Object.keys(quote.inv)) quote.inv[id]=accessibleUnits(game,id);
    }
    const result=placeCustomBlueprint(quote,bp,p.tx,p.ty,()=>guest || free || spendPersonalGoods(game,bp.totalCost));
    if (!result.ok) return {ok:false,reason:result.reason};
    game._refreshMultiBlockStructures?.(game.worlds.surface,{announceNew:true});
    return {ok:true,placed:result.placed,blueprints:result.blueprints};
  },
  applyAck(game,result) {
    if (result.ok) game.syncBackpack?.();
  },
});

export function orderRoomPlan(game,bp,tx,ty) {
  return dispatchNetCommand(game,'rooms:plan',{id:bp.id,turn:bp.rotation,tx,ty});
}
