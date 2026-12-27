// 敌城战损。首次退兵后的整日可再战，随后守军、城防分批补齐。
// 仅记录亲手打穿的工事和初始守军。任务开门、增援与主将不在名册内。
import { INITIAL_SETTLEMENTS, TILE_SIZE } from './config.js';
import { hasSimulationAuthority, registerNetCommand, dispatchNetCommand } from './coreRegistry.js';
import { registerModuleState } from './saveMigrator.js';
import { spendPersonalGoods, accessibleUnits } from './coreOverhaul.js';
import { hasOperationalArmory } from './armory.js';
import { markTileDirty } from './world.js';

const cities = INITIAL_SETTLEMENTS.map(st=>st.id).filter(id=>id!=='capital');
const day = g=>Math.max(1,g.day|0);
const uint = (n,limit)=>Number.isSafeInteger(n) ? Math.min(limit,Math.max(0,n)) : 0;
const room = (g,id)=>g.settlements?.find(st=>st.id===id);
const rival = st=>!!st && st.faction!=='player' && !st._capturedByPlayer;
const tile = (w,k)=>w.tiles[Math.floor(k/44)]?.[k%44];
const allowed = n=>Number.isInteger(n) && n>0 && n<44*30;
const MAX_LOST=8, MAX_BROKEN=24, CAMP_DAYS=3;
export const COST=Object.freeze({war_gear:1,ration:2});
export const price='军备 ×1、罐头 ×2';
export const benefit='延后修补三日，再战时援兵晚到二十息';

function tidy(raw) {
  if (!raw || !Number.isSafeInteger(raw.next) || raw.next<1 || raw.next>1e8) return null;
  const broken = Array.isArray(raw.broken) ? [...new Set(raw.broken.filter(allowed))].slice(0,MAX_BROKEN) : [];
  const lost=uint(raw.lost,MAX_LOST);
  if (!lost && !broken.length) return null;
  return {lost,broken,next:raw.next,until:uint(raw.until,raw.next-1),seq:uint(raw.seq,1e9)};
}

// 查询不会推进时钟。接连进出战区或读档，不会免费延长封锁。
export function report(game,id) {
  if (!cities.includes(id) || !rival(room(game,id))) return null;
  const p=tidy(game.siegeFront?.[id]);
  if (!p) return null;
  const repaired=Math.max(0,1+day(game)-p.next);
  p.lost=Math.max(0,p.lost-2*repaired);
  p.broken.length=Math.max(0,p.broken.length-3*repaired);
  p.next+=repaired;
  return p.lost||p.broken.length ? p : null;
}
export const summary=p=>'守军缺 '+p.lost+' 人 · 工事缺 '+p.broken.length+' 处';
export function exportFront(game) {
  const state={};
  for (const id of cities) {
    const p=report(game,id);
    if (p) state[id]=p;
  }
  return state;
}
export function hydrate(game,data) {
  game.siegeFront={};
  for(const id of cities) {
    const p=tidy(data?.[id]);
    if (p && rival(room(game,id))) game.siegeFront[id]=p;
  }
}
registerModuleState('siege_front',{
  version:1,defaultState:()=>({}),hydrate,
  serialize(game) {
    // 战区存盘会把掌门送回出征前的位置；用同样的战果做只读投影。
    const state=exportFront(game), world=game.worlds?.siege;
    const plan=retreatPlan(game,world);
    if (plan) state[world.operation.id]=plan;
    return state;
  }
},{source:'siegeFront'});

export function open(game,world) {
  const s=world.operation;
  if (!s || !rival(world.settlement)) return;
  const brief=report(game,s.id);
  const f=s.front={brief,camp:!!brief && brief.until>=day(game),roster:[],carried:0};
  if (!brief) return;
  for (const k of s.defenses) {
    const t=tile(world,k), b=t?.building;
    if (!b?.hostile) continue;
    if (brief.broken.includes(k)) {
      t.building=null;
      markTileDirty(world,t);
    } else if (f.camp && b.id==='enemy_barracks') b.spawnCd+=20;
  }
}

export function deploy(world,enemies) {
  const f=world.operation?.front;
  if (!f) return;
  const roster=enemies.filter(e=>!e.isBoss && e.hp>0);
  // 无论驻军如何变动，保留最少两名本地护卫和主将。
  f.capacity=Math.max(0,Math.min(MAX_LOST,roster.length-2));
  const count=Math.min(f.brief?.lost||0,f.capacity);
  for (const e of roster.splice(roster.length-count,count)) enemies.splice(enemies.indexOf(e),1);
  f.roster=roster;
}

const fallen=e=>e.hp<=0 || e.dead;
const losses=f=>Math.min(MAX_LOST,f.carried+f.roster.filter(fallen).length);
const keyOf=e=>e.netId==null ? null : String(e.netId);
export function snapshot(s,game,world) {
  const f=s.front;
  if (!f) return null;
  return {lost:losses(f),capacity:f.capacity,roster:f.roster.filter(e=>!fallen(e)).map(keyOf).filter(Boolean),
    stood:[...s.stoodDown],camp:f.camp,withdrawal:game && retreatPlan(game,world)};
}
export function mirror(s,raw) {
  if (!s.front || !raw) return;
  const f=s.front;
  f.carried=uint(raw.lost,MAX_LOST);
  f.capacity=uint(raw.capacity,MAX_LOST);
  f.pending=new Set(Array.isArray(raw.roster) ? raw.roster.slice(0,24).filter(k=>typeof k==='string') : []);
  f.camp=raw.camp===true;
  if (Array.isArray(raw.stood)) s.stoodDown=new Set(raw.stood.filter(k=>s.defenses.includes(k)));
}
export function promote(game) {
  if (!hasSimulationAuthority(game)) return;
  const f=game.worlds?.siege?.operation?.front;
  if (game.activeLayer==='siege') {
    // 在场者继续本局，仅恢复阵亡名册；到实际退兵时才结算。
    if (!f?.pending) return;
    f.roster=(game.enemies?.siege||[]).filter(e=>!e.isBoss && e.hp>0 && f.pending.has(keyOf(e)));
    delete f.pending;
    return;
  }
  // 不在场的接任者不具备战区实体，按最近快照收兵。只接管损失，不发战利品。
  const mirror=game._campaignMirror, id=mirror?.id;
  if (!cities.includes(id) || !rival(room(game,id))) return;
  const plan=tidy(mirror.front?.withdrawal);
  if (!plan || plan.seq!==(report(game,id)?.seq||0)+1) return;
  (game.siegeFront??={})[id]=plan;
  game.addLog?.(room(game,id).name+'前军收兵 · '+summary(plan)+'。','gold');
}

function retreatPlan(game,world) {
  const s=world?.operation,f=s?.front;
  if (!f || f.closed || !hasSimulationAuthority(game) || game.activeLayer!=='siege' ||
      game.worlds?.siege!==world || world.victoryClaimed || !rival(world.settlement)) return null;
  const old=f.brief;
  const broken=s.defenses.filter(k=>!s.stoodDown.has(k) && !tile(world,k)?.building &&
    !old?.broken.includes(k));
  const lost=Math.min(losses(f),Math.max(0,(f.capacity||0)-(old?.lost||0)));
  if (!lost && !broken.length) return null;
  const today=day(game), until=old?.until||0;
  return tidy({lost:lost+(old?.lost||0),broken:[...broken,...(old?.broken||[])],
    next:Math.max(today+2,until+1,old?.next||0),until,seq:(old?.seq||0)+1});
}

export function withdraw(game,world) {
  const plan=retreatPlan(game,world);
  if (!plan) return '';
  const s=world.operation;
  s.front.closed=true;
  (game.siegeFront??={})[s.id]=plan;
  const message=world.settlement.name+' · '+summary(plan)+'，第 '+plan.next+' 日起修补。';
  game.addLog?.(message+'可在星图设围营。','gold');
  return message;
}

export function reason(game,id,p=report(game,id)) {
  if (!hasSimulationAuthority(game)) return '由房主调遣援兵';
  if (!p || game.activeLayer!=='surface' || !(game.player?.hp>0) || game.player.downed || game.player.dead)
    return '回到地表后设营';
  if (p.until>=day(game)) return '围营已在前线';
  if (!hasOperationalArmory(game).hasArmory) return '先建宗门军械库';
  if (Object.entries(COST).some(([key,n])=>accessibleUnits(game,key)<n)) return '携带或靠仓备齐'+price;
  return '';
}
registerNetCommand('siege:encamp',{
  domain:'siege',syncChannel:'siege_campaign',allowGuest:false,
  executeHost(game,input,ctx) {
    if (!hasSimulationAuthority(game) || ctx?.isRemoteGuest) return {ok:false,reason:'host_only'};
    const p=report(game,input?.id);
    if(!p || input.day!==day(game) || input.seq!==p.seq) return {ok:false,reason:'stale'};
    const locked=reason(game,input.id,p);
    if (locked || !spendPersonalGoods(game,COST)) return {ok:false,reason:locked||'insufficient_stock'};
    p.until=day(game)+CAMP_DAYS;
    p.next+=CAMP_DAYS;
    p.seq++;
    game.siegeFront[input.id]=p;
    game.toast?.('围营已立，第 '+p.next+' 日起敌军才能修补。','good');
    return {ok:true};
  },
});
export function encamp(game,id,seq,today) {
  return dispatchNetCommand(game,'siege:encamp',{id,seq,day:today});
}

export function draw(game,world,stamp) {
  const f=world.operation?.front;
  if (!f?.brief) return;
  for (const k of f.brief.broken) {
    const t=tile(world,k);
    if (t && !t.building) stamp('town_ruin',t.x,t.y,.45);
  }
  if (!f.camp) return;
  const fade=Math.hypot(game.player.x/TILE_SIZE-4,game.player.y/TILE_SIZE-13)<1.65 ? .48 : 1;
  stamp('quarter_shade',3.6,12.7,.9*fade);
  stamp('quarter_tent',3.6,12.5,fade);
  stamp('pennant',2.65,12.65,fade);
  stamp('quarter_swords',4.4,12.7,fade);
  stamp('quarter_cart',2.56,13.48,fade);
}
