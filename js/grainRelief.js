// 山门借粮只经宗门仓。预警和田粮页同算库存，作物未进仓前不提前抵扣。
import { registerModuleState } from './saveMigrator.js';
import { registerSyncChannel, registerNetCommand, dispatchNetCommand, hasSimulationAuthority as host } from './coreRegistry.js';
import { storedUnits, warehouseCounts, ensureCoreOverhaulState } from './coreOverhaul.js';
import { recordProduction, consumeLedgerStock, ensureEconomyState } from './farmEconomy.js';
import { RICE_FLOOR } from './sandboxFusion.js';
import { ensureDiscipleLifeId } from './kinship.js';
import { homeDiner, diningRoster, rationForecast, WILD_STAPLES, FIELD_STAPLES } from './kitchen.js';

const source={source:'grain_relief'};
const DAY=96, LOW=12, WEAK=DAY/2, RECOVERY=12;
const MAX_CANS=12, COOLDOWN=3;
const clock=new WeakMap(), mirror=new WeakMap();
const whole=(n,max=1e6)=>Number.isSafeInteger(n) && n>0 ? Math.min(max,n) : 0;
const sec=(n,max)=>Number.isFinite(n) ? Math.max(0,Math.min(n,max)) : 0;
const today=g=>whole(g.day)||1;
const fail=reason=>({ok:false,reason});
const empty=()=>({rev:0,alert:0,loan:null,next:0,stress:Object.create(null)});
const claim=(day,n,market)=>({day,n,market,rice:n+(market ? 0 : Math.ceil(n/3))});
const safeId=id=>typeof id==='string' && id.length>0 && id.length<=96 && !Object.hasOwn(Object.prototype,id) && id!=='toJSON' && id!=='prototype';

function clean(raw,now=1e6) {
  const r=empty(), q=raw?.loan;
  r.rev=whole(raw?.rev,1e9);
  r.alert=whole(raw?.alert,2);
  r.next=whole(raw?.next,now+COOLDOWN);
  if (whole(q?.n,MAX_CANS) && whole(q.day)) {
    r.loan=claim(whole(q.day,now),whole(q.n,MAX_CANS),q.market===true);
    r.next=Math.max(r.next,r.loan.day+COOLDOWN);
  }
  for (const [key,mark] of Object.entries(raw?.stress||{}).slice(0,120)) {
    if (!safeId(key)) continue;
    const low=sec(mark?.low,WEAK);
    if (low) r.stress[key]={low,zero:sec(mark.zero,DAY),rest:sec(mark.rest,RECOVERY)};
  }
  return r;
}

registerModuleState('grain_relief',{
  version:1,defaultState:empty,serialize:g=>clean(g.grainRelief),
  hydrate(g,raw) {
    g.grainRelief=clean(raw,today(g));
    clock.delete(g);
    mirror.delete(g);
  },
},source);

export function foodWeak(g,d) {
  return !!d?.lifeId && g.grainRelief?.stress?.[d.lifeId]?.low>=WEAK;
}

// 归零一整日后才伤气血。留在自动求医线，防止全员弃农占床；重伤者不会因此被抬血。
export function stepFoodStress(g,d,dt,before=d.hunger,rate=.28) {
  if (g.activeLayer!=='surface' || !host(g) || !homeDiner(d) || !Number.isFinite(dt) || dt<=0) return;
  if (d.hunger>LOW) {
    const marks=g.grainRelief?.stress, mark=marks?.[d.lifeId];
    if (!mark) return;
    mark.zero=0;
    mark.rest+=dt;
    if (mark.low<WEAK || mark.rest>=RECOVERY) delete marks[d.lifeId];
    return;
  }
  const key=ensureDiscipleLifeId(d);
  if (!safeId(key)) return;
  const marks=(g.grainRelief??=empty()).stress;
  const mark=marks[key]??={low:0,zero:0,rest:0};
  const elapsed=limit=>Math.max(0,dt-Math.max(0,before-limit)/rate);
  const weak=mark.low>=WEAK;
  mark.low=Math.min(WEAK,mark.low+elapsed(LOW));
  mark.rest=0;
  if (!weak && mark.low>=WEAK) {
    clock.delete(g);
    if (!d.bubble) d.bubble={text:'手上没力气了，先找些吃的。',timer:3.2};
  }
  const zero=d.hunger>0 ? 0 : mark.zero+elapsed(0);
  mark.zero=Math.min(zero,DAY);
  if (zero>DAY && d.maxHp>0 && d.hp>Math.max(1,d.maxHp*.65)) {
    d.hp=Math.max(1,d.maxHp*.65,d.hp-d.maxHp*.35*(zero-DAY)/DAY);
  }
}

function marketOpen(g) {
  const town=g.settlements?.find(s=>s.id==='qingyun'), row=g.siegeCampaign?.qingyun;
  return !!((town?.faction==='player' || town?._capturedByPlayer) && row?.mode==='annex' && row.level &&
    (row.office?.built & 1) && row.office.active===1);
}

// 只读计算剩余库位。旧档 stored 可能未刷新，直接按总账扣除随身部分，不搬动任何物资。
function freeSpace(g) {
  const stored=Object.create(null);
  for (const id of Object.keys(g.inv||{})) stored[id]=storedUnits(g,id);
  const wh=warehouseCounts(g,{stored});
  return Math.max(0,wh.maxUnits-wh.usedUnits);
}

function inventory(g,book) {
  const day=today(g), people=diningRoster(g), n=people.length;
  const {days,extra}=rationForecast(g,g.kitchen||undefined,people);
  const weak=people.filter(d=>foodWeak(g,d)).length;
  const hungry=people.filter(d=>(d.needs?.hunger ?? d.hunger ?? 100)<=LOW).length;
  const ill=people.filter(d=>book.stress[d.lifeId]?.zero>=DAY && d.hp>Math.max(1,d.maxHp*.65)).length;
  const short=n>0 && days+extra<10;
  const warn=short && people.some(d=>(d.needs?.hunger ?? d.hunger ?? 100)<=55);
  const reserve=Math.max(RICE_FLOOR,g.kitchen?.reserve||0);
  const spare=Math.max(0,storedUnits(g,'rice')-reserve);
  const wild=g.kitchen?.pantry!=='harvest' && g.kitchen?.pantry!=='wild' &&
    WILD_STAPLES.some(id=>storedUnits(g,id));
  const crops=g.kitchen?.pantry!=='harvest' && FIELD_STAPLES.some(id=>storedUnits(g,id));
  const home=g.activeLayer==='surface';
  const canAsk=home && short && !book.loan && day>=book.next;
  const free=canAsk ? freeSpace(g) : 0;
  return {day,n,days,extra,short,warn,hungry,weak,ill,home,market:marketOpen(g),
    freed:Math.min(storedUnits(g,'rice'),g.kitchen?.reserve||0),reserve,spare,
    wood:storedUnits(g,'wood'), wild:!!wild, crops:!!crops,
    full:canAsk && !free, units:Math.min(n,MAX_CANS,free)};
}

function report(book,info) {
  if (!book.loan && !info.short && !info.weak && !info.hungry) return null;
  const quote=book.loan || claim(info.day,info.units,info.market);
  return {...info,rev:book.rev,next:book.next,debt:!!book.loan,quote,woodDue:quote.rice*5};
}

export function reliefView(g) {
  if (!host(g)) return mirror.get(g)?.view || null;
  const book=g.grainRelief||empty();
  return report(book,inventory(g,book));
}

export function watchProvisioning(g,dt) {
  if (!host(g) || !g.running || g.activeLayer!=='surface' || !g.inv) return;
  const book=g.grainRelief??=empty();
  const t=clock.get(g);
  if (t?.book===book && (t.remaining-=dt)>0) return;
  clock.set(g,{book,remaining:5});
  const survivors=new Set((g.disciples||[]).filter(d=>d?.hp>0 && !d.dead).map(d=>d.lifeId));
  for (const id of Object.keys(book.stress)) if (!survivors.has(id)) delete book.stress[id];
  const v=inventory(g,book);
  if (!v.n || (!v.weak && v.days+v.extra>=20)) book.alert=0;
  const level=v.weak ? 2 : v.warn ? 1 : 0;
  if (level<=book.alert) return;
  book.alert=level;
  const tip=v.wild || v.crops ? '仓里有蔬果，可启用救急' : v.freed ? '可在田粮页下调留稻' :
    v.full ? '腾出仓位再赊粮' : v.units ? '可赊罐头过渡' : '采野菜入仓，启用蔬果救急';
  const msg=(level===2 ? '门人挨饿半日，采矿、伐木、营造和对敌减力。' :
    v.days+v.extra ? '可分的口粮已不足一日。' : '仓里已无可分的口粮。')+'门人 · 伙房，'+tip+'。';
  g.toast?.(msg,'warn');
  g.addLog?.(msg,'warn');
}

// 保留房主的账契；接任时不复制前任的钱包或重新发放已经入仓的粮。
registerSyncChannel('grain_relief',{
  intervalSec:2,
  serializeHost(g) {
    const book=clean(g.grainRelief);
    return {book,info:inventory(g,book)};
  },
  hydrateGuest(g,data,meta) {
    if (host(g) || !data?.book || !data.info || !whole(data.info.day)) return;
    const book=clean(data.book,whole(data.info.day));
    const prev=mirror.get(g);
    if (!meta?.fromSnapshot && prev && book.rev<prev.book.rev) return;
    const v=data.info, info={units:whole(v.units,MAX_CANS)};
    for (const k of ['day','n','days','extra','hungry','weak','ill','freed','reserve','spare','wood']) info[k]=whole(v[k]);
    for (const k of ['short','warn','home','market','wild','crops','full']) info[k]=v[k]===true;
    mirror.set(g,{book,view:report(book,info)});
  },
  onHostMigrate(g,isNowHost) {
    const snapshot=mirror.get(g);
    if (isNowHost && snapshot) g.grainRelief=snapshot.book;
    mirror.delete(g);
    clock.delete(g);
  },
},source);

function valid(_g,p) {
  return p && ['borrow','rice','wood'].includes(p.op) && Number.isSafeInteger(p.rev) && p.rev>=0 &&
    p.day>0 && p.day===whole(p.day) && p.n>0 && p.n===whole(p.n,MAX_CANS) && typeof p.market==='boolean';
}

registerNetCommand('kitchen:relief',{
  domain:'colony', syncChannel:'grain_relief',allowGuest:false,validate:valid,
  executeHost(g,p,ctx) {
    if (!host(g) || ctx?.isRemoteGuest) return fail('host_only');
    if (!valid(g,p)) return fail('invalid');
    if (!g.inv || g.activeLayer!=='surface') return fail('away');
    const book=g.grainRelief||empty(), v=inventory(g,book), borrow=p.op==='borrow';
    if (book.rev!==p.rev || p.day!==v.day) return fail('stale');
    if (borrow) {
      if (book.loan) return fail('unpaid');
      if (!v.short) return fail('not_needed');
      if (v.day<book.next) return fail('cooldown');
      if (!v.units) return fail('warehouse_full');
      if (p.market!==v.market || p.n!==v.units) return fail('stale');
    } else {
      const q=book.loan;
      if (!q || q.market!==p.market || q.n!==p.n) return fail('stale');
      if (p.op==='rice' ? q.rice>v.spare : q.rice*5>v.wood) return fail('insufficient_stock');
    }
    const item=borrow ? 'ration' : p.op;
    const qty=borrow ? v.units : book.loan.rice*(item==='rice' ? 1 : 5);
    const wallet={inv:g.inv,day:v.day,farmEconomy:ensureEconomyState(g)};
    const tx=borrow ? recordProduction(wallet,{itemId:item,quantity:qty,source:'market'}) :
      consumeLedgerStock(wallet,item,qty);
    if (!tx.ok) return tx;
    const stored=ensureCoreOverhaulState(g).stored;
    const left=storedUnits(g,item);
    if (left) stored[item]=left;
    else delete stored[item];
    if (borrow) {
      book.loan=claim(v.day,v.units,v.market);
      book.next=v.day+COOLDOWN;
    } else book.loan=null;
    book.rev++;
    g.grainRelief=book;
    const msg=borrow ? '粮船送到罐头 ×'+qty+'。收获后还灵稻 ×'+book.loan.rice+' 或灵木 ×'+book.loan.rice*5+'。' :
      '已从宗门仓交还'+(item==='rice'?'灵稻':'灵木')+' ×'+qty+'，借粮两清。';
    g.syncBackpack?.();
    g.addLog?.(msg,'good');
    return {ok:true,item,qty,msg};
  },
},source);

export function settleRelief(g,op,view=reliefView(g)) {
  if (!host(g)) return fail('host_only');
  if (!view) return fail('not_needed');
  if (!view.home) return fail('away');
  if (op==='borrow') {
    if (view.full) return fail('warehouse_full');
    if (view.debt) return fail('unpaid');
    if (view.next>view.day) return fail('cooldown');
    if (!view.units) return fail('not_needed');
  }
  const {rev,day,quote:{n,market}}=view;
  return dispatchNetCommand(g,'kitchen:relief',{op,rev,day,n,market});
}
