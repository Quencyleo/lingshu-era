// 五镇行会。现货按户每日一份，合做共用一个档期，备料在店、付货在手。
// 预约不锁玩家物资，取货时才一次验资；断线、换主、暂时背满都不遗失投入。
import { dispatchNetCommand, hasSimulationAuthority, registerSyncChannel } from './coreRegistry.js';
import { registerModuleState } from './saveMigrator.js';
import { ITEMS, RECIPES, TECHS, TILE_SIZE } from './config.js';
import { getTile } from './world.js';
import { canPocketAccept, reconcilePocketAndStorage } from './coreOverhaul.js';
import { ensureEconomyState, exchangeStock, recordProduction } from './farmEconomy.js';

function goods(item, qty, cost) {
  return Object.freeze({ item, qty, cost: Object.freeze(cost) });
}
function stall(place, skill, career, hours, quick, joint) {
  return Object.freeze({ place, skill, career, hours, quick, joint });
}
export const TOWN_STALLS = Object.freeze({
  qingyun_town: [
    stall('井东蜂房','农艺大师','master_agronomist',5,
      goods('artisan_flower_honey',1,{ sun_flower:2, tree_sap:4 }),
      goods('fert_quality',6,{ artisan_flower_honey:1, pine_tar:1, sun_flower:1 })),
    stall('古井酒坊','灵膳庖厨','spirit_chef',18,
      goods('spirit_wine',1,{ rice:4 }),
      goods('artisan_aged_wine',1,{ spirit_wine:1, artisan_flower_honey:1, rice:3 })),
  ],
  ironforge_city: [
    stall('北街铆坊','古矿勘探员','ancient_prospector',6,
      goods('steel_bearing',2,{ iron:2, scrap:1 }),
      goods('mech_repair_kit',1,{ steel_bearing:2, battery:1, iron:1, scrap:3 })),
    stall('炉边机铺','机械技师','mech_engineer',9,
      goods('mechanism_gear',2,{ golden_corn:1, iron:1, scrap:1 }),
      goods('servo_motor',2,{ mechanism_gear:2, copper:2, iron:2 })),
  ],
  herb_valley: [
    stall('泉畔药圃','外科医师','field_surgeon',14,
      goods('pill_qi',1,{ lingzhi:1, spirit_stone:1 }),
      goods('pill_foundation',1,{ pill_qi:1, bloodginseng:1, icelotus:1, spirit_stone:4 })),
    stall('雾谷茶灶','丹道司炉','alchemy_furnace_master',5,
      goods('artisan_green_tea',1,{ spirit_tea_leaf:3 }),
      goods('meridian_salve',4,{ artisan_green_tea:1, artisan_flower_honey:1, lingzhi:1 })),
  ],
  frost_citadel: [
    stall('林边猎棚','御兽灵师','beast_tamer',7,
      goods('tranq_dart',2,{ hay_bundle:3, beast_bone:2 }),
      goods('boss_summon_frost',1,{ tranq_dart:2, beast_bone:2, spirit_stone:2, icelotus:1 })),
    stall('北门织坊','边军斥候','frontier_scout',6,
      goods('artisan_cloth',1,{ spirit_wool:2, beast_leather:1 }),
      goods('hemostatic_bandage',7,{ artisan_cloth:1, lingzhi:1 })),
  ],
  ember_port: [
    stall('外港船台','古舰修缮师','starship_wright',12,
      goods('circuit_board',2,{ wood:6, iron:1, pine_tar:1 }),
      goods('veh_cargo',1,{ circuit_board:2, steel_bearing:2, wood:8 })),
    stall('码头验货台','星港领航员','starport_navigator',10,
      goods('power_cell',1,{ copper:2, scrap:2 }),
      goods('veh_engine',1,{ power_cell:1, servo_motor:1, iron:2, spirit_stone:1 })),
  ],
});
const towns = Object.keys(TOWN_STALLS);
for (const list of Object.values(TOWN_STALLS)) Object.freeze(list);
const validTown = id => typeof id === 'string' && Object.hasOwn(TOWN_STALLS,id);
const source = { source:'townFavors' };
const cmd = 'town_favors:serve';
const titanIds = ['titan_mountain_ape','titan_sea_leviathan','titan_magma_colossus'];
const count = n => Number.isSafeInteger(n) && n > 0 && n < 1e12 ? n : 0;
const dayOf = g => count(g?.day) || 1;
const minute = g => (dayOf(g)-1)*1440 + Math.min(1439, Math.max(0, Math.floor((Number(g.timeOfDay)||0)*60)));
const clock = t => '第' + (1+Math.floor(t/1440)) + '日 ' + String(Math.floor(t/60)%24).padStart(2,'0') + ':' + String(t%60).padStart(2,'0');
const fail = (reason, extra) => ({ ok:false, reason, ...extra });
const resident = (g,id) => g?.townNpcs?.find(n=>n?.id===id);
export const slotOf = n => n?.id === 'npc_'+n?.townId+'_c0' ? 0 : n?.id === 'npc_'+n?.townId+'_c1' ? 1 : -1;
const isLeader = n => n?.isLeader && n.id === 'npc_'+n.townId+'_leader';

function record(raw) {
  const row = { rev:count(raw?.rev), sold:[count(raw?.sold?.[0]),count(raw?.sold?.[1])],
    last:count(raw?.last), booked:null, sponsor:null };
  if (row.sold.every(Boolean)) {
    if ([0,1].includes(raw?.sponsor) && row.last) row.sponsor=raw.sponsor;
    if ([0,1].includes(raw?.booked?.slot) && count(raw.booked.ready)) {
      row.booked={ slot:raw.booked.slot, ready:raw.booked.ready };
    }
  }
  return row;
}
function clean(raw) {
  const out = {};
  for (const id of towns) if (raw?.[id]) out[id] = record(raw[id]);
  return out;
}
registerModuleState('town_favors',{
  version:1, defaultState:()=>({}), serialize:g=>clean(g.townFavors),
  hydrate(g,v) { g.townFavors=clean(v); },
},source);

registerSyncChannel('town_favors',{
  intervalSec:2,
  serializeHost(g) {
    return { towns:clean(g.townFavors), bounties:titanIds.map(id=>
      g.stats?.titanBountiesClaimed?.[id] ? 2 : g.stats?.titansDefeated?.[id] ? 1 : 0) };
  },
  hydrateGuest(g,v) {
    if (!v?.towns || !Array.isArray(v.bounties)) return;
    const open=g.ui?.currentModal==='town_service' && g.ui?._activeTownNpc?.townId;
    const prev=townLedger(g,open)?.rev;
    g.townFavors=clean(v.towns);
    g.stats ??= {};
    const killed = g.stats.titansDefeated ??= {}, claimed = g.stats.titanBountiesClaimed ??= {};
    for (const [i,id] of titanIds.entries()) {
      if (v.bounties[i]===1 || v.bounties[i]===2) killed[id]=true;
      else delete killed[id];
      if (v.bounties[i]===2) claimed[id]=true;
      else delete claimed[id];
    }
    if (open && prev!==townLedger(g,open)?.rev) g.ui.renderModal?.();
  },
},source);

export function townLedger(g,id) {
  if (!validTown(id)) return null;
  const r = record(g?.townFavors?.[id]), pair = TOWN_STALLS[id];
  return { ...r, familiar:r.sold.every(Boolean), trade:pair[r.sponsor] || null,
    ready:!!r.booked && minute(g)>=r.booked.ready,
    readyLabel:r.booked ? clock(r.booked.ready) : '', used:r.last===dayOf(g) };
}
// 垂招和指路预览只读同一份街坊账。挂牌轮换不检查行囊、不扣原料，也不能代办交货。
export function townShopSign(g,npc,row=null) {
  const slot=slotOf(npc);
  if (slot<0 || npc.role!=='citizen' || !validTown(npc.townId)) return null;
  const shop=TOWN_STALLS[npc.townId][slot];
  row??=townLedger(g,npc.townId);
  const booked=row.booked?.slot===slot;
  const offer=booked ? shop.joint : shop.quick;
  const state=booked ? (row.ready ? 'ready' : 'working') : row.sold[slot]>=dayOf(g) ? 'sold' : 'open';
  const status=state==='working' ? row.readyLabel+'交货' : state==='ready' ? '可交料取货' :
    state==='sold' ? '明日补货' : '现货';
  return {place:shop.place,offer,itemName:ITEMS[offer.item]?.name,state,status,frame:'trade_sign_'+state};
}

export function townHiring(g,npc) {
  const specialist = townLedger(g,npc?.townId)?.trade;
  const price = Math.max(30, Number(npc?.recruitCost) || 60);
  return { cost:specialist ? Math.max(30,Math.ceil(price*0.85)) : price, specialist };
}

// 取自原始镇民站位的偏移，进场时记录在镇民上，漂移巡街不会挪动摊位。
const counters = {
  qingyun_town:[[6,6,'bee_house'],[0,-6,'tavern_counter']],
  ironforge_city:[[-7,-7,'furnace'],[-6,-4,'assembler']],
  herb_valley:[[-6,-5,'alchemy_stove'],[-3,-5,'alchemy_stove']],
  frost_citadel:[[-7,-6,'cabin'],[4,-6,'cabin']],
  ember_port:[[-5,6,'harbor_boat'],[-4,2,'cart']],
};
export function attachTownCounter(npc,world) {
  const slot=slotOf(npc);
  if (slot < 0 || !validTown(npc.townId)) return;
  const [x,y,id]=counters[npc.townId][slot];
  const town=world?.towns?.find(t=>t.id===npc.townId);
  if (town) npc.counter={ tx:town.cx+x, ty:town.cy+y, id };
}

export function counterDistance(g,npc,x,y) {
  const c=npc?.counter, world=g?.worlds?.surface;
  if (!c || !world) return Infinity;
  const dist = Math.hypot(x-(c.tx+0.5)*TILE_SIZE,y-(c.ty+0.5)*TILE_SIZE);
  if (dist > 2*TILE_SIZE) return Infinity;
  if (c.id==='cabin' || c.id==='cart') {
    const town=world.towns?.find(t=>t.id===npc.townId);
    const parts=town?.district?.[c.id==='cart'?'details':'halls'];
    return parts?.some(p=>p.kind===c.id && town.cx+p.x===c.tx && town.cy+p.y===c.ty) ? dist : Infinity;
  }
  const b = getTile(world,c.tx,c.ty,false)?.building;
  return b?.townOwned && b.id===c.id && !b.blueprint && !b.hostile ? dist : Infinity;
}
function near(g,n,ctx) {
  const remote=ctx?.isRemoteGuest;
  const p=remote ? g.multiplayer?.remotePlayers?.find(r=>r.playerId===ctx.actorId) : g.player;
  if (!p || (remote ? p.layer : g.activeLayer)!=='surface' || p.downed || p.hp<=0 || (remote && !(p.hp>0))) return false;
  const x=remote ? (p.targetX ?? p.x) : p.x, y=remote ? (p.targetY ?? p.y) : p.y;
  // 主客机各自巡街，房主校验同一摊位、当值人物位置或其固定小范围巡街区。
  return Number.isFinite(x) && Number.isFinite(y) &&
    (Math.hypot(x-n.x,y-n.y)<=112 || counterDistance(g,n,x,y)<=2*TILE_SIZE ||
      (remote && Math.hypot(x-n.homeX,y-n.homeY)<= (isLeader(n)?124:154)));
}
function lock(g,offer) {
  const recipe=RECIPES.find(r=>r.out?.[offer.item]>0);
  if (!recipe || g?._devGodMode) return '';
  if (recipe.reqTech && !g.hasTech?.(recipe.reqTech)) {
    return '先研究'+(TECHS.find(t=>t.id===recipe.reqTech)?.name || '前置科技');
  }
  if (recipe.minUnlock && !g.isUnlocked?.(recipe.minUnlock)) {
    return '先解锁'+({ anatomy_med:'医术', ground_vehicle:'地面载具', scavenge_mod:'拾荒改造' }[recipe.minUnlock] || '对应工艺');
  }
  return '';
}
export const carried = (g,id) => Math.min(count(g?.inv?.[id]),g.coreOverhaul ? count(g.coreOverhaul.pocket?.[id]) : Infinity);

function checkPocket(g,offer) {
  const pocket={ ...g.coreOverhaul?.pocket };
  const inv={ ...g.inv };
  for (const [id,qty] of Object.entries(offer.cost)) {
    if (carried(g,id)<qty) return fail('missing_goods',{ missing:id });
    inv[id]-=qty;
    if (g.coreOverhaul) pocket[id]-=qty;
  }
  if (!Number.isSafeInteger((inv[offer.item] || 0)+offer.qty)) return fail('inventory_overflow');
  if (g.coreOverhaul) {
    const copy={ inv, coreOverhaul:{ ...g.coreOverhaul,pocket,stored:{} }, _disableBackpackCap:g._disableBackpackCap };
    if (canPocketAccept(copy,offer.item,offer.qty).acceptedQty!==offer.qty) return fail('pack_full');
  }
  return { ok:true };
}

export function preview(g,n,action,ctx) {
  if (!n || !validTown(n.townId) || !near(g,n,ctx)) return fail('out_of_range');
  const row=townLedger(g,n.townId);
  if (isLeader(n)) {
    let fee=0;
    if (action==='hire') fee=townHiring(g,n).cost;
    else if (action==='heal') fee=count(n.healCost);
    else if (action!=='bounty') return fail('invalid_action');
    return { ok:true, items:fee ? {credits:fee} : undefined, n, row };
  }
  const slot=slotOf(n), shop=TOWN_STALLS[n.townId][slot];
  if (!shop || n.role!=='citizen') return fail('invalid_stall');
  if (action==='quick') {
    if (row.sold[slot]>=dayOf(g)) return fail('sold_out');
  } else if (action==='reserve' || action==='collect') {
    if (!row.familiar) return fail('not_introduced');
    if (row.used) return fail('next_day');
    if (action==='reserve' && row.booked &&
        (row.booked.slot===slot || minute(g)<row.booked.ready+1440)) return fail('occupied');
    if (action==='collect' && (row.booked?.slot!==slot || !row.ready)) return fail('not_ready');
  } else return fail('invalid_action');
  const offer=action==='quick'?shop.quick:shop.joint;
  const locked=lock(g,offer);
  if (locked) return fail('locked',{ detail:locked });
  const charge=action!=='reserve';
  if (charge && !ctx?.isRemoteGuest) {
    const check=checkPocket(g,offer);
    if (!check.ok) return check;
  }
  return { ok:true, n,row,shop,slot,offer, items:charge ? offer.cost : undefined, pocketOnly:charge };
}
export function servicePayload(g,n,action,titan) {
  return { npcId:n?.id, action, rev:townLedger(g,n?.townId)?.rev || 0, ...(titan ? {titan} : {}) };
}

export function validateService(g,p,ctx) {
  if (typeof p?.npcId!=='string' || p.npcId.length>80 || !Number.isSafeInteger(p.rev) ||
    (p.action==='bounty' && !titanIds.includes(p.titan))) return fail('invalid_action');
  const n=resident(g,p.npcId);
  if (!n || townLedger(g,n.townId)?.rev!==p.rev) return fail('stale_order');
  const check=preview(g,n,p.action,ctx);
  return check.ok ? {ok:true} : check;
}
export function serviceEscrow(g,p,ctx) {
  const q=preview(g,resident(g,p?.npcId),p?.action,ctx);
  if (!q.ok) return q;
  return { ok:true, items:q.items, pocketOnly:q.pocketOnly };
}

// 先在暂存账本中做完所有扣料和验货，失败不改原账。成品是店家供货，不能冒充自种批次。
function exchange(g,offer,guest) {
  if (!guest) {
    const preflight=checkPocket(g,offer);
    if (!preflight.ok) return preflight;
  }
  const ledger=ensureEconomyState(g);
  const wallet={ inv:{...g.inv}, farmEconomy:{...ledger,ledger:ledger.ledger.map(row=>({...row}))}, day:dayOf(g) };
  const spent=exchangeStock(wallet,offer.cost);
  if (!spent.ok) return spent;
  const gain=recordProduction(wallet,{itemId:offer.item,quantity:offer.qty,source:'market',quality:'normal'});
  if (!gain.ok) return gain;
  ledger.nextBatch=wallet.farmEconomy.nextBatch;
  ledger.ledger=wallet.farmEconomy.ledger;
  const bag=guest ? null : g.coreOverhaul?.pocket;
  for (const [id,n] of Object.entries(offer.cost)) {
    g.inv[id]=wallet.inv[id];
    if (bag) bag[id]-=n;
  }
  g.inv[offer.item]=wallet.inv[offer.item];
  if (bag) {
    bag[offer.item]=(bag[offer.item]||0)+offer.qty;
    reconcilePocketAndStorage(g);
  }
  return { ok:true, item:offer.item, qty:offer.qty };
}

export function serveTown(g,p,ctx,services) {
  if (!hasSimulationAuthority(g)) return fail('host_only');
  const check=validateService(g,p,ctx);
  if (!check.ok) return check;
  const n=resident(g,p.npcId), town=n.townId;
  const row=record(g.townFavors?.[town]);
  const slot=slotOf(n), shop=TOWN_STALLS[town][slot];
  const remote=!!ctx?.isRemoteGuest;
  let result;
  if (p.action==='quick' || p.action==='collect') {
    const offer=p.action==='quick'?shop.quick:shop.joint;
    result=exchange(g,offer,remote);
    if (!result.ok) return result;
    if (p.action==='quick') row.sold[slot]=dayOf(g);
    else { row.last=dayOf(g); row.sponsor=slot; row.booked=null; }
  } else if (p.action==='reserve') {
    row.booked={ slot,ready:minute(g)+shop.hours*60 };
    result={ ok:true, ready:row.booked.ready };
  } else if (p.action==='heal') {
    result=services.performTownHeal(g,n,{silent:true});
  } else if (p.action==='hire') {
    const hired=services.performTownRecruit(g,n,{silent:true});
    result=hired.ok ? {ok:true, hired:hired.disciple.name} : hired;
  } else if (p.action==='bounty') {
    result=services.claimTitanBounty(g,p.titan,{silent:true});
    if (!result.ok) return fail('bounty_unavailable');
  }
  if (!result?.ok) return result;
  row.rev++;
  (g.townFavors ??= {})[town]=row;
  return { ...result, action:p.action, npcId:n.id, rev:row.rev, order:record(row) };
}

export function acknowledgeTown(g,r,p) {
  if (!r?.ok || r.npcId!==p?.npcId || r.action!==p.action || r.rev!==p.rev+1) return;
  const id=resident(g,p.npcId)?.townId;
  if (validTown(id) && r.order?.rev===r.rev && r.rev>townLedger(g,id).rev) {
    (g.townFavors ??= {})[id]=record(r.order);
  }
  if (r.action==='bounty' && titanIds.includes(p.titan)) {
    g.stats ??= {};
    (g.stats.titanBountiesClaimed ??= {})[p.titan]=true;
  }
  if (r.action==='heal' && g.player) {
    Object.assign(g.player,{ hp:g.player.maxHp, qi:g.player.maxQi, sanity:100, bleeding:0, infected:0 });
  } else if (r.item && g.coreOverhaul) {
    // 物品总量已由确认包入账。等待时若另有拾取占满背包，余量保留在仓储账。
    const pocket=g.coreOverhaul.pocket;
    const room=canPocketAccept(g,r.item,r.qty).acceptedQty;
    if (room>0) pocket[r.item]=(pocket[r.item]||0)+room;
    reconcilePocketAndStorage(g);
    if (room<r.qty) g.toast?.('行囊已满，余下货物已转存','warn');
  }
  notify(g,r);
}

const reasons={
  next_day:'明日才有新档期', occupied:'本镇已接另一份合做单', not_introduced:'先和两户各做一次买卖',
  bounty_unavailable:'暂无可领赏金', not_ready:'还未到交货时辰', sold_out:'今日已售罄',
  pack_full:'行囊装不下，先腾出位置', stale_order:'订单已变，请重新查看', out_of_range:'请回到人物或摊位旁',
  inventory_overflow:'物品数量超限', no_credits:'随身灵币不足', rate_limited:'慢些，正在核账',
  timeout:'未接到回音，请稍后再来', host_only:'请等待房主连接', insufficient_items:'随身材料不足',
};
export function reasonLabel(r) {
  if (r.detail) return r.detail;
  if (r.missing) return '还缺'+(ITEMS[r.missing]?.name || '随身材料');
  return reasons[r.reason] || '未能成交，请稍后再试';
}
function notify(g,r) {
  const text=r.hired ? r.hired+'已入宗门' : r.ready ? '已约好，'+clock(r.ready)+'来取货' :
    r.credits ? '领赏 +'+r.credits+' 灵币' : r.item ? '收到'+ITEMS[r.item]?.name+' ×'+r.qty : '休整完毕';
  g.syncBackpack?.();
  g.audio?.play?.(r.hired?'build':'gong');
  g.toast?.(text,'good');
  if (g.player && r.item) g.spawnFloat?.(g.player.x,g.player.y-25,'+'+r.qty+' '+ITEMS[r.item]?.name,'#a7f3d0');
  if (g.player && r.action==='heal') g.spawnParticles?.(g.player.x,g.player.y,'#4ade80',16);
  g.ui?.updateHud?.();
  if (g.ui?.currentModal==='town_service') g.ui.renderModal?.();
}
export function submitService(g,p) {
  const onAck=r=>{
    if (r.ok) return;
    g.toast?.(reasonLabel(r),'warn');
    if (g.ui?.currentModal==='town_service') g.ui.renderModal?.();
  };
  const r=dispatchNetCommand(g,cmd,p,{onAck});
  if (r.pending) g.toast?.('正在等店家核账','info');
  else if (r.ok) notify(g,r);
  else onAck(r);
  return r;
}
