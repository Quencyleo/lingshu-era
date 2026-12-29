import { recordDiscipleFirst } from './sectLives.js';
import { KITCHEN_MENU } from './kitchenCatalog.js';
import { hasSimulationAuthority, registerNetCommand, registerSyncChannel, dispatchNetCommand } from './coreRegistry.js';
import { registerModuleState } from './saveMigrator.js';

import { TILE_SIZE, ITEMS, CROPS, SEASONS } from './config.js';
import { storedUnits, storageRoom, reconcilePocketAndStorage, isCampStorage } from './coreOverhaul.js';
import { consumeLedgerStock, exchangeStock, ensureEconomyState, recordProduction } from './farmEconomy.js';
import { getTile, forEachBuildingTile, forEachTilledTile, isTileSolid } from './world.js';
import { releaseOwnerReservations, isStewarding, RICE_FLOOR } from './sandboxFusion.js';
import { needsIrrigation, householdCrop, trainingPlot } from './farming.js';
import { getScarecrowYieldBonus } from './artisanMachines.js';

const source = { source:'kitchen' };
const ids = Object.keys(KITCHEN_MENU);
const edible = ['mess_porridge','mess_dairy','mess_broth','spirit_meal','rice','fish','ration','meat'];
export const SEEDING_OPTIONS = Object.freeze({
  bags:'只用种袋', save:'余粮留种', winter:'冬麦轮作', manual:'留空手播',
});
export const PANTRY_OPTIONS = Object.freeze({
  staples:'只吃常备粮', wild:'野菜救急', harvest:'蔬果与灵麦救急',
});
export const WILD_STAPLES = Object.freeze(['wild_leek','wild_plum_berry','wild_bamboo_shoot','wild_hazelnut','snow_yam']);
export const FIELD_STAPLES = Object.freeze(['turnip_jade','green_bean','spring_potato','golden_corn','crimson_tomato',
  'honey_yam','autumn_bokchoy','winter_root','cyberwheat']);
export const DONATIONS = Object.freeze(['seed_rice','seed_cyberwheat','rice','ration','spirit_meal','meat']);
const relief=[...WILD_STAPLES,...FIELD_STAPLES];
const produce = [...new Set([...edible,...ids,...relief,...DONATIONS,...Object.values(KITCHEN_MENU).flatMap(m => Object.keys(m.cost))])];
const orders = [0,1,4,8];
export const MEAL_RULES = {
  regular: ['家常','先吃熟食，精力低先分薯泥，羊酪羹留给伤员。'],
  frugal: ['节用','优先蛋粥与基础口粮，留住薯泥、羊酪羹和灵米仙膳。'],
  nursing: ['养伤','重伤门人在饥饿前也能领羊酪羹，其他人吃家常饭。'],
};
export const MARCH_MENU = ['none','mess_flatbread','mess_medicine'];
const shifts = new WeakMap();
const mirror = new WeakMap();
const idOf = d => typeof d?.lifeId === 'string' && d.lifeId ? d.lifeId : String(d?.id ?? '');
const member = d => d && d.hp > 0 && !d.dead && !d.downed && !d.away && !d.onExpedition &&
  !d.isSiegeEngine && !d.isTemporary && !d._temporaryAlly && !d._isAllyReinforcement && !d.isAllyReinforcement;
const cut = (v,n=80) => typeof v==='string' ? v.slice(0,n) : '';
const count = (n,max=1000000) => Number.isSafeInteger(n) && n>0 ? Math.min(n,max) : 0;
const clamp = (n,max=100) => Number.isFinite(n) ? Math.max(0,Math.min(max,n)) : 0;
const dayOf = g => count(g.day) || 1;
const known = v => typeof v === 'string' && Object.hasOwn(KITCHEN_MENU,v);
const fail = reason => ({ ok:false,reason });
const station = b => b && !b.blueprint && !b.hostile && !b.townOwned && !b.isPart && !b.isSubTile &&
  !(b.hp<=0) && ['campfire','alchemy_stove','alchemy_hall'].includes(b.id);
const emptyHarvest = () => ({ plots:0,units:0,last:null,days:[] });
const empty = () => ({ harvest:emptyHarvest(),rev:0, diet:'regular', reserve:0, seeding:'bags', pantry:'staples', grainGoal:16, march:'none', orders:[], log:[], run:'', kits:[] });
const wallet = g => ({ day:dayOf(g), inv:g.inv, farmEconomy:ensureEconomyState(g) });

// 门人收成只作入库实绩。掌门手采、访客代收和无人机均不进入此表，也不触发奖励。
const cropId = id => typeof id==='string' && Object.hasOwn(CROPS,id);
function readHarvest(raw,today) {
  const out=emptyHarvest();
  if (!raw || !Array.isArray(raw.days)) return out;
  out.plots=count(raw.plots,1e9);
  out.units=count(raw.units,1e9);
  const last=raw.last;
  if (count(last?.day) && last.day<=today && cropId(last.item) && count(last.qty))
    out.last={name:cut(last.name,24),day:last.day,item:last.item,qty:count(last.qty)};
  for (const source of raw.days.slice(0,7)) {
    const day=count(source?.day);
    if (!Array.isArray(source?.items) || !day || day>today || today-day>=7 || out.days.some(d=>d.day===day)) continue;
    const items=[];
    for (const pair of source.items.slice(0,32)) {
      if (!Array.isArray(pair) || !cropId(pair[0]) || !count(pair[1]) || items.some(i=>i[0]===pair[0])) continue;
      items.push([pair[0],count(pair[1])]);
    }
    if (items.length && count(source.plots)) out.days.push({day,plots:count(source.plots),items});
  }
  return out;
}
export function noteFieldDelivery(g,batch,tile=null) {
  if (!hasSimulationAuthority(g) || !batch?.ok || batch.source!=='farm' || batch.ground ||
      batch.actorId==='player' || !cropId(batch.itemId) || !count(batch.quantity)) return;
  // 旧档没有采收人，或有重号门人时仍累计公田收成，个人经历不能猜归属。
  const matches=batch.actorId!=null && batch.actorId!=='disciple' ? g.disciples?.filter(d=>d.id===batch.actorId) : null;
  if (!matches?.length && batch.actorId!=='disciple') return;
  const worker=matches?.length===1 ? matches[0] : null;
  const k=g.kitchen??=empty(),r=k.harvest??=emptyHarvest(),day=dayOf(g);
  let line=r.days.find(x=>x.day===day);
  if (!line) {
    line={day,plots:0,items:[]};
    r.days=[line,...r.days.filter(x=>x.day<day && day-x.day<7)].slice(0,7);
  }
  const item=batch.itemId, qty=batch.quantity;
  line.plots++;
  const stored=line.items.find(i=>i[0]===item);
  if (stored) stored[1]+=qty;
  else line.items.push([item,qty]);
  r.plots++;
  r.units+=qty;
  r.last={name:cut(worker?.name,24),day,item,qty};
  if (worker) recordDiscipleFirst(g,worker,'crop',item,qty,tile);
}

function clean(raw,today) {
  const k=empty();
  k.harvest=readHarvest(raw?.harvest,today);
  k.rev=count(raw?.rev,1e9);
  if (Object.hasOwn(MEAL_RULES,raw?.diet)) k.diet=raw.diet;
  if ([0,4,8,16].includes(raw?.reserve)) k.reserve=raw.reserve;
  if ([16,32,64].includes(raw?.grainGoal)) k.grainGoal=raw.grainGoal;
  if (MARCH_MENU.includes(raw?.march)) k.march=raw.march;
  if (typeof raw?.seeding==='string' && Object.hasOwn(SEEDING_OPTIONS,raw.seeding)) k.seeding=raw.seeding;
  if (typeof raw?.pantry==='string' && Object.hasOwn(PANTRY_OPTIONS,raw.pantry)) k.pantry=raw.pantry;
  if (Array.isArray(raw?.orders)) for (const o of raw.orders.slice(0,ids.length)) {
    if (!known(o?.id) || !o.target || !orders.includes(o.target) || k.orders.some(x=>x.id===o.id)) continue;
    k.orders.push({id:o.id,target:o.target,progress:clamp(o.progress,KITCHEN_MENU[o.id].sec),
      station:cut(o.station), chef:cut(o.chef) });
  }
  if (Array.isArray(raw?.log)) for (const r of raw.log.slice(0,6)) {
    if (!['cook','serve','issue','eat','return'].includes(r?.action) || !produce.includes(r.item)) continue;
    k.log.push({ item:r.item,action:r.action,n:count(r.n,120),name:cut(r.name,24),day:count(r.day) });
  }
  k.run=cut(raw?.run,128);
  if (k.run && Array.isArray(raw?.kits)) for (const r of raw.kits.slice(0,120)) {
    if (!known(r?.item) || KITCHEN_MENU[r.item].route!=='march' || !cut(r.who) ||
        k.kits.some(x=>x.who===r.who) || !['legacy','crafted','market'].includes(r.source)) continue;
    k.kits.push({ item:r.item,who:cut(r.who),source:r.source,
      quality:r.source!=='legacy' && ['gold','silver'].includes(r.quality) ? r.quality : 'normal',
      harvestedDay:r.source==='legacy' ? 0 : count(r.harvestedDay) || 1 });
  }
  return k;
}
registerModuleState('kitchen', {
  version:1, defaultState:empty, serialize:g=>clean(g.kitchen,dayOf(g)),
  hydrate(g,data) { g.kitchen=clean(data,dayOf(g)); shifts.delete(g); mirror.delete(g); },
},source);

function note(g,action,item,n,actor) {
  const k=g.kitchen;
  k.log.unshift({action,item,n,name:cut(actor?.name,24),day:dayOf(g)});
  if (k.log.length>6) k.log.length=6;
  if (actor && g.activeLayer==='surface') {
    g.spawnFloat?.(actor.x,actor.y-25,KITCHEN_MENU[item]?.name || ITEMS[item]?.name || '用餐',
      action==='cook' ? '#f4c178' : '#94ddbc');
  }
}

function validate(_g,p) {
  if (!Number.isSafeInteger(p?.rev) || p.rev<0) return false;
  if (p.op==='diet') return typeof p.value==='string' && Object.hasOwn(MEAL_RULES,p.value);
  if (p.op==='march') return MARCH_MENU.includes(p.value);
  if (p.op==='reserve') return [0,4,8,16].includes(p.value);
  if (p.op==='grainGoal') return [16,32,64].includes(p.value);
  if (p.op==='seeding') return typeof p.value==='string' && Object.hasOwn(SEEDING_OPTIONS,p.value);
  if (p.op==='pantry') return typeof p.value==='string' && Object.hasOwn(PANTRY_OPTIONS,p.value);
  return p.op==='order' && known(p.id) && orders.includes(p.value);
}
registerNetCommand('kitchen:plan', {
  domain:'colony', syncChannel:'kitchen', allowGuest:false,
  validate,
  executeHost(g,p,ctx) {
    if (!hasSimulationAuthority(g) || ctx?.isRemoteGuest) return fail('host_only');
    if (!validate(g,p)) return fail('invalid');
    const k=g.kitchen ??= empty();
    if (p.rev!==k.rev) return fail('stale');
    if (p.op==='order') {
      const old=k.orders.find(o=>o.id===p.id);
      if (!p.value) k.orders=k.orders.filter(o=>o.id!==p.id);
      else if (old) old.target=p.value;
      else k.orders.push({id:p.id,target:p.value,progress:0,station:'',chef:''});
    } else k[p.op]=p.value;
    k.rev++;
    shifts.delete(g);
    return { ok:true,rev:k.rev };
  },
},source);
export function kitchenPlan(g,op,value,id,rev=g.kitchen?.rev || 0) {
  return dispatchNetCommand(g,'kitchen:plan',{op,value,...(id ? {id} : {}),rev});
}

function mealValue(id) {
  return KITCHEN_MENU[id]?.hunger ?? ITEMS[id]?.hunger ?? 0;
}
function reserveMenu(k) {
  return k.pantry==='harvest' ? relief : k.pantry==='wild' ? WILD_STAPLES : [];
}
// 喂饭、缺粮预警和田粮页按同一份留稻与应急策略估算，不把伤员专用的汤算给全员。
export const homeDiner=d=>member(d) && (!d.layer || d.layer==='surface');
export function diningRoster(g) {
  return (g.disciples||[]).filter(homeDiner);
}
export function rationForecast(g,k=g.kitchen||empty(),people=diningRoster(g)) {
  const needs=people.reduce((n,d)=>n+.28*96*(Number(d.trait?.hungerMult)>0 ? d.trait.hungerMult : 1),0);
  const home=k.diet==='frugal'?['mess_porridge','rice','fish','ration','meat']:edible.filter(id=>id!=='mess_broth');
  const food=home.reduce((n,id)=>n+Math.max(0,storedUnits(g,id)-(id==='rice'?(k.reserve||0):0))*mealValue(id),0);
  const extra=reserveMenu(k).reduce((n,id)=>n+storedUnits(g,id)*mealValue(id),0);
  return {days:needs?Math.floor(food/needs*10):0,extra:needs?Math.floor(extra/needs*10):0};
}

function deliver(g,d,id,away=false) {
  const dish=KITCHEN_MENU[id], needs=d.needs;
  const base=away ? d.hunger : needs?.hunger ?? d.hunger;
  const hunger=mealValue(id);
  d.hunger=clamp((base||0)+hunger);
  if (needs) {
    needs.hunger=d.hunger;
    if (dish?.rest) needs.rest=clamp((needs.rest??70)+dish.rest);
    if (dish?.joy) needs.recreation=clamp((needs.recreation??70)+dish.joy);
  }
  if (dish?.hp && d.maxHp) d.hp=Math.min(d.maxHp,d.hp+dish.hp);
  if (dish) {
    d.bubble={text:away ? '拆开'+dish.name+'，接着走。' :
      id==='mess_broth' ? '一碗热羹，身上暖和多了。' :
      id==='mess_dairy' ? '奶香里还有豆子的清甜。' : '刚出锅的粥最香。',timer:2.6};
  }
}

// 只动仓内实存；不调用玩家服食、修为增益或任务产出接口。
export function serveHomeMeal(g,d) {
  if (!hasSimulationAuthority(g) || !g.inv || !homeDiner(d) || (g.activeLayer && g.activeLayer!=='surface')) return false;
  const hunger=d.needs?.hunger ?? d.hunger ?? 100;
  const k=g.kitchen ??= empty();
  const injury=d.hp < .65*d.maxHp;
  const early=k.diet==='nursing' && injury && hunger<=54;
  if (hunger>28 && !early) return false;
  const menu=hunger>28 ? ['mess_broth'] : k.diet==='frugal' ? ['mess_porridge','rice','fish','ration','meat'] :
    [...(injury ? ['mess_broth'] : []),...(d.needs?.rest<48 ? ['mess_dairy','mess_porridge'] :
      ['mess_porridge','mess_dairy']),'spirit_meal','rice','fish','ration','meat'];
  // 救急只在常备粮耗尽且饱食接近见底时启用。稀有食材、行军包与掌门口袋不在名单内。
  if (hunger<=12) menu.push(...reserveMenu(k));
  for (const item of menu) {
    if (storedUnits(g,item) <= (item==='rice' ? k.reserve : 0)) continue;
    if (!consumeLedgerStock(wallet(g),item,1).ok) continue;
    deliver(g,d,item);
    note(g,'serve',item,1,d);
    // 先结算这一餐。食物只在这里扣一次，小憩被急务中断不会重新发饭。
    if (d.role!=='soldier' && !d.drafted && !retired(d)) d.mealBreak=1.65;
    reconcilePocketAndStorage(g);
    g.syncBackpack?.();
    return true;
  }
  return false;
}


// 按真实参战名单配给，每份都从原批次中取出。开包后即注销；未开包的随队退仓。
// 保存投影会退出战场，因而把待退物资存在本机扩展段，不将可兑付记录广播给队友。
function deployed(g,d) {
  return member(d) && d._siegeDeployed && d.layer==='siege' && g.worlds?.siege?.returnUnits?.has(d) &&
    !['siege_ram','siege_cannon'].includes(d.unitClass) && !!idOf(d);
}
export function issueMarchMeals(g,army) {
  if (!hasSimulationAuthority(g) || g.activeLayer!=='siege' || !g.siegeBattleId || !Array.isArray(army)) return 0;
  const k=g.kitchen, run=cut(g.siegeBattleId,128);
  if (!k || !run || k.run===run || k.kits.length || KITCHEN_MENU[k.march]?.route!=='march') return 0;
  const fighters=new Set();
  for (const d of army) if (deployed(g,d) && g.disciples?.includes(d)) fighters.add(idOf(d));
  const n=Math.min(120,fighters.size,storedUnits(g,k.march));
  if (!n) return 0;
  const paid=consumeLedgerStock(wallet(g),k.march,n);
  if (!paid.ok) return 0;
  const people=fighters.values();
  k.run=run;
  for (const lot of paid.batches) for (let i=0;i<lot.quantity;i++) {
    k.kits.push({who:people.next().value,item:k.march,source:lot.source,quality:lot.quality,harvestedDay:lot.harvestedDay});
  }
  note(g,'issue',k.march,n);
  reconcilePocketAndStorage(g);
  g.syncBackpack?.();
  g.addLog?.('行军 · 发给参战门人'+KITCHEN_MENU[k.march].name+' ×'+n+'，余粮退仓。','note');
  return n;
}
export function serveAwayMeal(g,d) {
  if (!hasSimulationAuthority(g) || g.activeLayer!=='siege' || !deployed(g,d)) return false;
  const k=g.kitchen;
  if (!k?.kits?.length || k.run!==cut(g.siegeBattleId,128)) return false;
  const i=k.kits.findIndex(r=>r.who===idOf(d));
  if (i<0) return false;
  const item=k.kits[i].item;
  const injury=d.hp <= d.maxHp*(item==='mess_medicine' ? .58 : .42);
  if (!injury && d.hunger>(item==='mess_medicine' ? 20 : 40)) return false;
  k.kits.splice(i,1);
  deliver(g,d,item,true);
  note(g,'eat',item,1,d);
  g.spawnFloat?.(d.x,d.y-24,KITCHEN_MENU[item].name,'#eed682');
  return true;
}
export function clearMarchMeals(g) {
  if (!hasSimulationAuthority(g) || !g.kitchen?.kits?.length || g.activeLayer!=='surface') return 0;
  const k=g.kitchen, tx=wallet(g);
  const available=storageRoom(g);
  if (!available) return 0;
  let n=0;
  const item=k.kits[0].item;
  while (k.kits.length && n<available) {
    const r=k.kits[0];
    const put=recordProduction(tx,{ itemId:r.item,quantity:1,source:r.source,quality:r.quality,
      harvestedDay:Math.min(dayOf(g),r.harvestedDay) });
    if (!put.ok) break;
    k.kits.shift();
    n++;
  }
  if (n) {
    note(g,'return',item,n);
    reconcilePocketAndStorage(g);
    g.syncBackpack?.();
    g.addLog?.('撤营 · 未开封的'+KITCHEN_MENU[item].name+'退仓 ×'+n,'good');
  }
  return n;
}


// 一口锅一次只占一名司厨。门人休息、出勤或遇险会暂停火候，材料留到出锅时原子核销。
const skill = d => count(d.skills?.cooking,20);
const priority = d => count(d.colonyWorkPriorities?.cook,4);
const cookRate = d => 1+skill(d)*.025;
const retired = d => d._haulCarrying || d.holdPosition || d.moveTarget || d.activeOrder || d.tacticalOrder ||
  d.siegeOrder || d.draftOrder || d.mentalBreak || d.mentalState?.active || d._podLanding;
function canCook(g,d) {
  if (!member(d) || d.role==='soldier' || d.drafted || d.inSiege || !priority(d) || retired(d) ||
      d.hp<d.maxHp*.5 || d.needs?.hunger<18 || d.needs?.rest<16 || d.layer && d.layer!=='surface') return false;
  if (['sleep','joy'].includes(d.schedule?.[Math.floor(g.timeOfDay ?? 12)%24])) return false;
  if (['rescue','bed'].includes(d._aiTask?.kind) ||
    ['haul_to_stockpile','extinguish'].includes(d._aiTask?.zoneTask?.action || d.activeZoneTask?.action)) return false;
  if (d.workPriorities?.doctor>0 && g.disciples.some(a=>member(a) && a.hp<a.maxHp*.4 &&
      Math.hypot(a.x-d.x,a.y-d.y)<320)) return false;
  return true;
}
function need(g,k,o) {
  if (o.target>1 && storedUnits(g,o.id)>=o.target) return '已备足';
  for (const [id,n] of Object.entries(KITCHEN_MENU[o.id].cost)) {
    const have=storedUnits(g,id);
    if (have<n) return '缺'+ITEMS[id].name;
    if (id==='rice' && have-n<k.reserve) return '保留稻种';
  }
  return '';
}
// 与取仓半径一致。遗迹或野外的火堆不能隔空消耗仓货。
function hearths(g) {
  const w=g.worlds?.surface;
  if (!w) return [];
  const result=[], stores=[{x:w.spawnX,y:w.spawnY}];
  forEachBuildingTile(w,t=>{
    const b=t.building;
    if (isCampStorage(b)) stores.push(t);
    if (!station(b)) return;
    const {x,y}=t;
    result.push({x,y,kind:t.building.id,
      key:t.building.id+'@'+x+','+y, px:(x+.5)*TILE_SIZE, py:(y+.5)*TILE_SIZE });
  });
  return result.filter(t=>stores.some(s=>Math.hypot(t.x-s.x,t.y-s.y)<=7));
}
function route(g,d,h) {
  const near=[];
  for (const [dx,dy] of [[0,0],[0,1],[1,0],[0,-1],[-1,0]]) {
    if (isTileSolid(g.worlds.surface,h.x+dx,h.y+dy)) continue;
    const x=h.px+dx*TILE_SIZE,y=h.py+dy*TILE_SIZE;
    const distance=Math.hypot(d.x-x,d.y-y);
    if (distance<=32*TILE_SIZE) near.push({h,x,y,distance});
  }
  return near.sort((a,b)=>a.distance-b.distance)[0];
}
function rank(a,b) {
  return priority(a)-priority(b) || skill(b)-skill(a);
}

export function planShift(g,dt,watch) {
  if (!hasSimulationAuthority(g) || g.activeLayer!=='surface' || !g.kitchen || g.paused) return;
  const k=g.kitchen;
  if (!k.orders.length && !k.kits.length) { shifts.delete(g); return; }
  let rt=shifts.get(g);
  if (!rt || rt.k!==k) {
    rt={k,timer:0,active:null,blocked:null,delay:0};
    shifts.set(g,rt);
  }
  rt.timer-=dt;
  rt.delay-=dt;
  if (rt.timer>0) return;
  rt.timer=.7;
  if (k.kits.length) clearMarchMeals(g);
  const busy=rt.active;
  rt.active=null;
  const ready=k.orders.filter(o=>!need(g,k,o));
  if (!ready.length) return;
  const workers=g.disciples.filter(d=>d!==watch && canCook(g,d)).sort(rank);
  const fires=hearths(g);
  if (!workers.length || !fires.length) return;
  for (const order of ready) {
    const menu=KITCHEN_MENU[order.id];
    for (const d of workers) {
      const choices=[];
      for (const h of fires) {
        if ((menu.stove && h.kind==='campfire') || (rt.delay>0 && rt.blocked===h.key)) continue;
        const walk=route(g,d,h);
        if (walk) choices.push(walk);
      }
      const best=choices.find(w=>w.h.key===order.station) || choices.sort((a,b)=>a.distance-b.distance)[0];
      if (!best) continue;
      if (order.station!==best.h.key) order.progress=0;
      order.station=best.h.key;
      order.chef=idOf(d);
      if (busy?.d===d && busy.order===order && busy.h.key===order.station) rt.active=busy;
      else rt.active={d,order,...best,last:Infinity,stuck:0};
      return;
    }
  }
}
export function runCookDuty(g,d,dt,stepToDuty,speed) {
  const rt=shifts.get(g), active=rt?.active;
  if (!active || active.d!==d || rt.k!==g.kitchen || !hasSimulationAuthority(g) || g.paused ||
      g.activeLayer!=='surface' || !canCook(g,d) || !(dt>0) || !Number.isFinite(dt)) return false;
  const {h,order}=active, k=rt.k, menu=KITCHEN_MENU[order.id];
  const tile=getTile(g.worlds.surface,h.x,h.y,false);
  if (!k.orders.includes(order) || !station(tile?.building) || h.kind!==tile.building.id || need(g,k,order)) {
    rt.active=null;
    return false;
  }
  if (d._aiTask || d.activeZoneTask) {
    releaseOwnerReservations(g,d.id);
    d._aiTask=d.activeZoneTask=null;
  }
  const distance=Math.hypot(d.x-h.px,d.y-h.py);
  if (distance>40) {
    const left=Math.hypot(d.x-active.x,d.y-active.y);
    if (left<active.last-2) { active.last=left; active.stuck=0; }
    else active.stuck+=dt;
    if (active.stuck>=6) {
      rt.blocked=h.key;
      rt.delay=12;
      rt.active=null;
      return false;
    }
    d.state='赶往伙房';
    stepToDuty(g,g.worlds.surface,d,active.x,active.y,dt*speed);
    return true;
  }
  d.state='掌勺 · '+menu.name;
  d.facing=Math.atan2(h.py-d.y,h.px-d.x);
  d.facingDir=Math.abs(h.px-d.x)>Math.abs(h.py-d.y) ? (h.px>d.x?'east':'west') : (h.py>d.y?'south':'north');
  const before=order.progress;
  order.progress=Math.min(menu.sec,order.progress+Math.min(.25,dt)*cookRate(d));
  if (Math.floor(before/2)!==Math.floor(order.progress/2)) g.spawnParticles?.(h.px,h.py-8,'#f2dab5',3);
  if (order.progress+1e-7<menu.sec) return true;
  if (!hearths(g).some(t=>t.key===h.key)) { rt.active=null; return false; }
  // 每锅成品更少，使用原料腾出的仓位。禁止走快捷制作、自动补料或成倍产出。
  const paid=exchangeStock(wallet(g),menu.cost,{ [order.id]:menu.portions });
  rt.active=null;
  rt.timer=.3;
  if (!paid.ok) { rt.timer=4; return false; }
  order.progress=0;
  k.orders.splice(k.orders.indexOf(order),1);
  if (order.target>1) k.orders.push(order);
  else k.rev++;
  note(g,'cook',order.id,menu.portions,d);
  recordDiscipleFirst(g,d,'cook',order.id,menu.portions,h);
  reconcilePocketAndStorage(g);
  g.syncBackpack?.();
  d.bubble={ text:menu.name+'出锅，趁热！',timer:3 };
  g.spawnFloat?.(h.px,h.py-30,'入仓 +'+menu.portions,'#b7edaf');
  g.addLog?.('伙房 · '+d.name+'做成'+menu.name+' ×'+menu.portions+'，已入仓。','good');
  return true;
}


// 客机只看已开单、可用原料与进度。授权、库存和退仓记录均留在原主机。
// 只统计宗门近郊 18 格，远方旧庄园不算作当下可依靠的口粮。价格、成长和掉落不参与估算。
function fieldReport(g,k) {
  const people=diningRoster(g);
  const team=people.filter(d=>!d.drafted && !d.mentalState?.active && !(d.role==='soldier' && g.squadOrder==='follow') &&
    (d.colonyWorkPriorities?.grow ?? d.workPriorities?.farm ?? (d.jobs?.farm?2:0))>0);
  const report={
    plots:0,ripe:0,planted:0,warded:0,water:[],beds:[],workers:team.length,people:people.length,
    ...rationForecast(g,k,people),
    winter:SEASONS[g.seasonIdx]?.id==='winter',crop:householdCrop(g)||'',
    reserve:Math.max(k.reserve,RICE_FLOOR), steward:isStewarding(g), room:g.coreOverhaul ? Math.max(0,storageRoom(g)) : 0,
    hasTech:!!g.unlockedTechs?.includes('agriculture'),
    guide:g.tutorialDone===false && !(g.tutorialStep>=1),
  };
  const w=g.worlds?.surface;
  if (w) forEachTilledTile(w,t=>{
    if ((t.x-w.spawnX)**2+(t.y-w.spawnY)**2>18**2 || t.building || t.resource || t.rock) return;
    report.plots++;
    if (getScarecrowYieldBonus(w,t.x,t.y)) report.warded++;
    if (report.beds.length<12) {
      const c=t.crop, state=trainingPlot(g,t)?'lesson':!c?'empty':c.growth>=c.maxGrowth?'ripe':
        needsIrrigation(t)?'dry':t.draining?'drain':'growing';
      const progress=c?Math.floor(clamp(100*c.growth/c.maxGrowth)):0;
      report.beds.push([t.x-w.spawnX,t.y-w.spawnY,c?.id||'',state,progress]);
    }
    if (!t.crop) return;
    report.planted++;
    if (t.crop.growth>=t.crop.maxGrowth) report.ripe++;
    else if (needsIrrigation(t)) report.water.push([t.x-w.spawnX,t.y-w.spawnY]);
  });
  report.dry=report.water.length;
  report.water=report.water.slice(0,4);
  return report;
}
function safeField(raw) {
  if (!raw || !Array.isArray(raw.water)) return null;
  const f={crop:['rice','cyberwheat'].includes(raw.crop)?raw.crop:''};
  for (const k of ['people','workers','days','extra','plots','planted','dry','ripe','warded','reserve','room']) f[k]=count(raw[k]);
  for (const k of ['winter','steward','hasTech','guide']) f[k]=raw[k]===true;
  f.beds=Array.isArray(raw.beds)?raw.beds.slice(0,12).filter(row=>Array.isArray(row)&&row.length===5&&
    row.slice(0,2).every(n=>Number.isInteger(n)&&Math.abs(n)<=18)&&(row[2]===''||typeof row[2]==='string'&&Object.hasOwn(CROPS,row[2]))&&
    ['lesson','empty','ripe','dry','drain','growing'].includes(row[3])&&Number.isInteger(row[4])&&row[4]>=0&&row[4]<=100):[];
  f.water=raw.water.slice(0,4).filter(pair=>Array.isArray(pair) && pair.length===2 && pair.every(n=>Number.isInteger(n)&&Math.abs(n)<=18));
  return f;
}
function overview(g) {
  const k=g.kitchen || empty(), rt=shifts.get(g), active=rt?.k===k ? rt.active : null;
  const duties=(g.disciples||[]).filter(d=>member(d) && d.role!=='soldier' && priority(d)>0);
  const chefs=duties.filter(d=>canCook(g,d)).sort(rank);
  const cook=active?.d || chefs[0] || duties[0];
  const fires=hearths(g);
  return {
    day:dayOf(g), rev:k.rev, harvest:readHarvest(k.harvest,dayOf(g)), diet:k.diet, reserve:k.reserve, march:k.march,
    pantry:k.pantry,seeding:k.seeding,grainGoal:k.grainGoal,field:fieldReport(g,k),
    orders:k.orders.map(o=>({id:o.id,target:o.target,progress:Math.floor(o.progress*10)/10})),
    log:k.log.slice(0,3), pending:k.kits.length, home:g.activeLayer==='surface',
    active:active?.order.id || '', cook:cut(cook?.name,24), skill:skill(cook || {}), available:chefs.length,
    staff:duties.length, fires:fires.length, stoves:fires.filter(h=>h.kind!=='campfire').length,
    stock:Object.fromEntries(produce.map(id=>[id,storedUnits(g,id)])),
    blocked:!!(rt?.delay>0),
  };
}
registerSyncChannel('kitchen', {
  intervalSec:1.5,
  serializeHost:overview,
  hydrateGuest(g,data) {
    if (hasSimulationAuthority(g) || !Array.isArray(data?.orders)) return;
    const k=clean(data,count(data.day));
    mirror.set(g,{ day:count(data.day), rev:k.rev, harvest:k.harvest, diet:k.diet, reserve:k.reserve, march:k.march,
      orders:k.orders, log:k.log, pending:count(data.pending,120), home:!!data.home,
      pantry:k.pantry,seeding:k.seeding,grainGoal:k.grainGoal,field:safeField(data.field),
      active:known(data.active)?data.active:'', cook:cut(data.cook,24), skill:count(data.skill,20),
      available:count(data.available,120), staff:count(data.staff,120), fires:count(data.fires),
      stoves:count(data.stoves), stock:Object.fromEntries(produce.map(id=>[id,count(data.stock?.[id])])),
      blocked:!!data.blocked });
  },
  onHostMigrate(g,isNowHost) {
    const v=mirror.get(g);
    if (v?.harvest && isNowHost) (g.kitchen??=empty()).harvest=readHarvest(v.harvest,dayOf(g));
    mirror.delete(g);
    shifts.delete(g);
  },
},source);

export function kitchenView(g) {
  if (!hasSimulationAuthority(g)) return mirror.get(g) || null;
  const info=overview(g);
  const rt=shifts.get(g);
  const actor=rt?.active?.d || (g.disciples||[]).filter(d=>canCook(g,d)).sort(rank)[0];
  if (actor) info.portrait={ name:actor.name, id:actor.id, role:actor.role, appearance:actor.appearance };
  return info;
}
