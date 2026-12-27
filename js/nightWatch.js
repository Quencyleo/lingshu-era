// Blood moon watch. A single supply order provisioned by one player covers the
// whole night. Orders are paid on the actor's side and consumed once on the host.
import { registerModuleState } from './saveMigrator.js';
import { dispatchNetCommand, registerNetCommand, registerSyncChannel, hasSimulationAuthority, matchesGuestEscrow } from './coreRegistry.js';
import { accessibleUnits, spendPersonalGoods, storedUnits, reconcilePocketAndStorage } from './coreOverhaul.js';
import { consumeLedgerStock } from './farmEconomy.js';

const dishes = Object.freeze({
  rice: { qty:4, label:'粥', heal:12, reduction:.12 },
  spirit_meal: { qty:2, label:'膳', heal:24, reduction:.24 },
  mess_watch: { qty:2, label:'羹', heal:32, reduction:.24, warehouse:true },
});
function clean(raw) {
  return {
    day: Number.isSafeInteger(raw?.day) && raw.day>0 ? raw.day : 0,
    dish: Object.hasOwn(dishes, raw?.dish) ? raw.dish : null,
    served: Math.max(0,Math.min(3,Math.trunc(Number(raw?.served)||0))),
  };
}
registerModuleState('night_watch', {
  version:1, defaultState:()=>clean(null), serialize:g=>clean(g.nightWatch),
  hydrate(g,state) { g.nightWatch=clean(state); g._watchSignal=null; },
}, {source:'nightWatch'});

function isHomeGuard(d) {
  return d?.hp>0 && !d.dead && !d.away && !d.onExpedition && !d.inSiege && !d.isSiegeEngine && !d._isAllyReinforcement;
}

export function watchSignal(g) {
  if (!hasSimulationAuthority(g)) return g._watchSignal || null;
  const bm=g.bloodMoonWave;
  const active=!!bm?.active;
  const warning=Math.max(0,Number(g.bloodMoonWarning)||0);
  if (!active && !warning) return null;
  const day=active ? bm.day : g.day;
  return {
    day, crew:(g.disciples||[]).filter(isHomeGuard).length, warning:Math.ceil(warning), wave:active?bm.wave:0,
    dir:active?bm.dirKey:null, count:active?bm.remaining:0,
    prep:active?Math.ceil(bm.prepTimer || 0):0,
    dish:g.nightWatch?.day===day ? g.nightWatch.dish : null,
  };
}
registerSyncChannel('night_watch', {
  intervalSec:.6,
  serializeHost(g) { return { signal:watchSignal(g), stock:clean(g.nightWatch) }; },
  hydrateGuest(g,data) {
    if (hasSimulationAuthority(g)) return;
    g.nightWatch=clean(data?.stock);
    g._watchSignal=Number.isSafeInteger(data?.signal?.day)?data.signal:null;
  },
  onHostMigrate(g) { g._watchSignal=null; },
}, {source:'nightWatch'});

export function serveWatch(g) {
  if (!hasSimulationAuthority(g)) return;
  const bm=g.bloodMoonWave, order=g.nightWatch;
  if (!bm?.active || !order?.dish || order.day!==bm.day || order.served>=bm.wave) return;
  order.served=bm.wave;
  const dish=dishes[order.dish];
  for (const d of (g.disciples||[])) {
    if (!isHomeGuard(d)) continue;
    const heal=Math.min(dish.heal,Math.max(0,(d.maxHp||d.hp)-d.hp));
    if (heal>0) {
      d.hp+=heal;
      if (g.activeLayer==='surface') g.spawnFloat?.(d.x,d.y-22,'+'+Math.ceil(heal),'#abe8b4');
    }
  }
}

export function watchProtection(g,target,dmg) {
  if (!g.bloodMoonWave?.active || g.nightWatch?.day!==g.bloodMoonWave.day ||
      !g.nightWatch?.dish || g.activeLayer!=='surface' || !isHomeGuard(target) || !g.disciples?.includes(target) || dmg<=0) return dmg;
  return Math.max(1,Math.round(dmg*(1-dishes[g.nightWatch.dish].reduction)));
}
const getCost=id=>({ [id]:dishes[id].qty });
registerNetCommand('watch:supply', {
  domain:'defense', syncChannel:'night_watch', rateLimitMs:120,
  validate(_g,p) { return Number.isSafeInteger(p?.day) && Object.hasOwn(dishes,p?.dish); },
  prepareGuestEscrow(_g,p) {
    if (dishes[p.dish]?.warehouse) return {ok:false,reason:'host_only'};
    return {items:getCost(p.dish),fieldCost:true};
  },
  executeHost(g,p,ctx) {
    if (!hasSimulationAuthority(g)) return {ok:false,reason:'host_only'};
    const signal=watchSignal(g);
    if (!signal?.crew || signal.day!==p.day || signal.dish || !Object.hasOwn(dishes,p.dish)) return {ok:false,reason:'closed'};
    const cost=getCost(p.dish);
    if (dishes[p.dish].warehouse) {
      if (ctx.isRemoteGuest) return {ok:false,reason:'host_only'};
      if (storedUnits(g,p.dish)<cost[p.dish] || !consumeLedgerStock(g,p.dish,cost[p.dish]).ok) {
        return {ok:false,reason:'stock'};
      }
      reconcilePocketAndStorage(g);
    } else if (ctx.isRemoteGuest ? !matchesGuestEscrow(p,cost) : !spendPersonalGoods(g,cost)) {
      return {ok:false,reason:'stock'};
    }
    g.nightWatch=clean(p);
    g.nightWatch.served=0;
    if (g.bloodMoonWave?.phase==='fighting') serveWatch(g);
    g.addLog?.('今夜已备守山餐。每波迎敌时门人回气血，整夜减伤。','good');
    return {ok:true,day:p.day,dish:p.dish};
  },
  applyAck(g,r,p) {
    if (r.ok && g._watchSignal?.day===p.day) g._watchSignal.dish=p.dish;
  },
}, {source:'nightWatch'});

export function provision(g,dish) {
  const current=watchSignal(g);
  if (!current?.crew || !Object.hasOwn(dishes,dish)) return {ok:false,reason:'closed'};
  return dispatchNetCommand(g,'watch:supply',{dish,day:current.day});
}

// Normal first-year attacks teach movement and one new threat at a time.
// Advanced settlements, veterans and later waves use the full encounter table.
export function muster(g,bm) {
  if (g.ngPlus?.cycle || g.era>=2 || g.player?.realm>=3 || !Number.isInteger(bm.day)) return null;
  const rank=Math.floor(Math.max(0,bm.day-4)/4);
  if (rank>3) return null;
  const wave=Math.min(3,Math.max(1,bm.wave));
  const count=wave+1+rank+Math.min(2,Math.floor((g.disciples||[]).filter(d=>d?.hp>0&&!d.dead).length/5));
  const named=['runner_zombie','raider','shield_sentinel','shadow_splitter'];
  const pool=Array(count).fill('zombie');
  if (wave>=2) pool[count-1]='runner_zombie';
  if (wave>=3) pool[0]=named[rank];
  if (rank>1) pool[1]='runner_zombie';
  return {count,pool};
}

export function renderWatch(ui,host,signal) {
  let el=host.querySelector('.night-rations');
  if (!signal) { el?.remove(); return; }
  const g=ui.game;
  if (!el) {
    el=document.createElement('div');
    el.className='night-rations';
    host.appendChild(el);
  }
  const inventory=Object.keys(dishes).map(k=>dishes[k].warehouse ?
    hasSimulationAuthority(g) && storedUnits(g,k)>=dishes[k].qty : accessibleUnits(g,k)>=dishes[k].qty);
  const key=[signal.day,signal.crew,signal.dish,signal.wave,signal.dir,...inventory].join('/');
  if (el.dataset.order===key) return;
  el.dataset.order=key;
  el.replaceChildren();
  if (signal.wave) {
    const waves=document.createElement('div');
    waves.className='watch-phases';
    waves.setAttribute('aria-label','守山进度');
    for(let i=1;i<=3;i++) {
      const seg=document.createElement('i');
      seg.className=i<signal.wave?'cleared':i===signal.wave?'live':'';
      waves.appendChild(seg);
    }
    el.appendChild(waves);
  }
  if (!signal.crew) return;
  if (signal.dish && Object.hasOwn(dishes,signal.dish)) {
    const d=dishes[signal.dish];
    const status=document.createElement('span');
    status.innerHTML=ui._pxIconHtml(signal.dish,18)+' 每波 +'+d.heal+' · 减伤 '+Math.round(d.reduction*100)+'%';
    el.appendChild(status);
    return;
  }
  for (const [i,[id,d]] of Object.entries(dishes).entries()) {
    if (d.warehouse && !inventory[i]) continue;
    const btn=document.createElement('button');
    btn.type='button';
    btn.title='留守门人 '+signal.crew+' 人，每波恢复 '+d.heal+' 气血，至退潮减伤 '+Math.round(d.reduction*100)+'%。'+(d.warehouse ? '只取仓内参香咸蛋羹。' : '守山餐任选一种。');
    btn.disabled=!inventory[i];
    btn.innerHTML=ui._pxIconHtml(id,20)+' 备'+d.label+' ×'+d.qty;
    btn.addEventListener('click',()=>{
      const r=provision(g,id);
      if (!r.ok) g.toast?.('物资不足或同门已经备餐。','warn');
      else g.audio?.play?.('click');
      el.dataset.order='';
    });
    el.appendChild(btn);
  }
}
