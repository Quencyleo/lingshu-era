// 远行整备。行囊和仓存是同一个人的两处货位，整备只改位置，不会增减总库存或改写品质账。
import { ITEMS } from './config.js';
import { registerModuleState } from './saveMigrator.js';
import { registerNetCommand, dispatchNetCommand, hasSimulationAuthority } from './coreRegistry.js';
import { ensureCoreOverhaulState, getPocketUsage, getWarehouseCapacity, isPlayerNearStorage, moveCargo } from './coreOverhaul.js';

const kits=Object.freeze({
  field:['开荒',{seed_rice:6,seed_lingzhi:3,wood:10,stone:4,bandage:2,ration:1}],
  mine:['探矿',{copper:6,wood:12,stone:6,bandage:3,ration:2,spirit_meal:1,pill_qi:2}],
  patrol:['巡猎',{tranq_dart:8,ammo:24,bandage:3,antibiotic:1,spirit_meal:2,meat:2}],
  siege:['远征',{ammo:64,bandage:6,pill_qi:4,antibiotic:2,ration:4,spirit_meal:2,wood:10,stone:4}],
  personal:['自定',null],
});
function clean(raw) {
  const set=Object.create(null);
  let n=0;
  for(const [id,q] of Object.entries(raw || {})) {
    if (!Object.hasOwn(ITEMS,id) || ITEMS[id].cat==='currency' || !Number.isSafeInteger(q) || q<=0) continue;
    set[id]=Math.min(q,860);
    if (++n>=36) break;
  }
  return set;
}
registerModuleState('field_pack',{
  version:1,defaultState:()=>({list:{}}),
  serialize:g=>({list:clean(g.fieldPack),campShare:g.campShare===true}),
  hydrate(g,data){g.fieldPack=clean(data?.list);g.campShare=data?.campShare===true;unloading.delete(g);},
},{source:'fieldPack'});

// 首次交粮按留用线入仓。主动取出的货物在下次离营前保留，之后只交付新收获。
const unloading=new WeakMap();
export const CAMP_RESERVE=Object.freeze({rice:6,bandage:2,cyberwheat:3,seed_rice:2,seed_cyberwheat:2});
const cargo=Object.keys(CAMP_RESERVE);
export function handInAtCamp(g,dt) {
  if(!g?.campShare || !hasSimulationAuthority(g) || !g.coreOverhaul || !g.inv)return 0;
  if(g.activeLayer!=='surface' || !g.worlds?.surface || !g.player || g.player.downed || g.player.hp<=0){
    unloading.delete(g);return 0;
  }
  let rec=unloading.get(g);
  if(!rec)unloading.set(g,rec={rest:0,arrived:false,held:{},total:{},owed:{}});
  rec.rest-=dt;
  if(rec.rest>0)return 0;
  rec.rest=1.5;
  if(!isPlayerNearStorage(g).ok){rec.arrived=false;return 0;}
  const pocket=g.coreOverhaul.pocket;
  let units=0;
  const tags=[];
  for(const id of cargo) {
    const amount=pocket[id]||0;
    const reserve=Math.max(CAMP_RESERVE[id],g.fieldPack?.[id]||0);
    const extra=Math.max(0,amount-reserve);
    const gain=Math.max(0,Math.min(amount-(rec.held[id]||0),(g.inv[id]||0)-(rec.total[id]||0)));
    const due=rec.arrived?Math.min(extra,(rec.owed[id]||0)+gain):extra;
    const n=due>0?moveCargo(g,{itemId:id,direction:'to_warehouse',qty:due}).moved||0:0;
    rec.held[id]=pocket[id]||0;
    rec.total[id]=g.inv[id]||0;
    rec.owed[id]=due-n;
    if(n){units+=n;tags.push(ITEMS[id].name+' ×'+n);}
  }
  if(units){
    g.syncBackpack?.();
    if(!rec.arrived || units>=8)g.addLog?.('回营交仓 · '+tags.join('，'),'good');
    g.spawnFloat?.(g.player.x,g.player.y-34,'入仓 +'+units,'#b2f2b1');
  }
  rec.arrived=true;
  return units;
}
registerNetCommand('pouch:camp_share',{
  actorLocal:true,allowWhilePaused:true,
  executeHost(g,p){
    if(!hasSimulationAuthority(g))return {ok:false,reason:'host_only'};
    if(typeof p?.on!=='boolean'||p.on===!!g.campShare)return {ok:false,reason:'changed'};
    g.campShare=p.on;
    unloading.delete(g);
    return {ok:true,moved:handInAtCamp(g,0)};
  },
},{source:'fieldPack'});

export function previewPack(g,key) {
  if (!Object.hasOwn(kits,key)) return {ok:false,reason:'unknown'};
  const size=getPocketUsage(g),wh=getWarehouseCapacity(g);
  const {pocket,stored}=ensureCoreOverhaulState(g);
  const list=clean(kits[key][1] || g.fieldPack);
  const rows=[];
  const next=Object.create(null);
  let slots=0,weight=0,missing=0,fetch=0;
  for (const [id,q] of Object.entries(list)) {
    const held=pocket[id] || 0, available=held+(stored[id] || 0);
    const n=Math.min(q,available);
    rows.push({id,q,n});
    if(n) {
      next[id]=n;
      slots++;
      weight+=n;
      fetch+=Math.max(0,n-held);
    }
    missing+=q-n;
  }
  const deposit=size.usedUnits+fetch-weight;
  const overflow=wh.usedUnits+deposit-fetch-wh.maxUnits;
  const reason=size.craftPending ? 'craft_pending' : !rows.length ? 'empty' : !isPlayerNearStorage(g).ok ? 'too_far' :
    !weight ? 'unavailable' : weight>size.maxUnits || slots>size.maxSlots ? 'too_heavy' :
    overflow>0 && weight<size.usedUnits ? 'warehouse_full' : !deposit && !fetch ? 'same' : '';
  return {ok:!reason,reason,rows,next,slots,weight,missing,fetch,deposit,overflow};
}

registerNetCommand('pouch:remember',{actorLocal:true,executeHost:g=>{
  const size=getPocketUsage(g);
  if (size.craftPending || !size.usedUnits) return {ok:false,reason:size.craftPending?'craft_pending':'empty'};
  g.fieldPack=clean(g.coreOverhaul.pocket);
  return {ok:true};
}});
registerNetCommand('pouch:prepare',{actorLocal:true,executeHost:(g,{key}={})=>{
  const plan=previewPack(g,key);
  if (!plan.ok) return {ok:false,reason:plan.reason};
  g.coreOverhaul.pocket=plan.next;
  getPocketUsage(g);
  g.syncBackpack?.();
  return {ok:true,deposit:plan.deposit,fetch:plan.fetch,missing:plan.missing};
}});

function hint(plan) {
  const message={
    craft_pending:'制作结算后再整备',empty:'先记下当前行囊',same:'已按单装好',unavailable:'仓里暂无所需物资',
    too_far:'请到仓旁整备',warehouse_full:'仓位还差 '+plan.overflow+' 件',too_heavy:'行囊装不下',
  };
  return message[plan.reason] || '归仓 '+plan.deposit+' · 装入 '+plan.fetch;
}

// 快速预览按单收起其余物品、按实有库存补齐，不从任何其他玩家钱包取货。
export function showPackPlans(ui,root,icon) {
  const g=ui.game;
  const key=Object.hasOwn(kits,ui._packKey)?ui._packKey:'field';
  const plan=previewPack(g,key);
  const strip=document.createElement('div');
  strip.className='ls-kit';
  const choices=document.createElement('div');
  choices.className='ls-kit-index';
  const list=document.createElement('div');
  list.className='ls-kit-needs';
  const result=document.createElement('div');
  result.className='ls-kit-submit';
  const btn=(parent,text,fn)=>{
    const b=document.createElement('button');
    b.type='button';b.textContent=text;
    b.addEventListener('click',fn);
    parent.append(b);
    return b;
  };
  for(const [id,[label]] of Object.entries(kits)) {
    const b=btn(choices,label,()=>{ui._packKey=id;showPackPlans(ui,root,icon);});
    b.setAttribute('aria-pressed',id===key?'true':'false');
  }
  const save=btn(choices,'记下当前',()=>{
    const r=dispatchNetCommand(g,'pouch:remember',{});
    if(!r?.ok){g.toast?.('行囊里还没有物资。','warn');return;}
    ui._packKey='personal';
    showPackPlans(ui,root,icon);
    g.toast?.('已把随身种类和数量记在自定清单。','good');
  });
  save.title='以目前行囊的实际物资和数量更新自定清单';
  if(!plan.rows.length) list.textContent='按需要装好行囊，再记下当前物资。';
  for(const {id,q,n} of plan.rows) {
    const tag=document.createElement('span');
    tag.className=n<q?'short':'';
    const name=ITEMS[id].name;
    tag.title=name+' · 计划 '+q+' 件，现可装 '+n+' 件';
    const src=icon(g,id);
    if(src) {
      const img=document.createElement('img');
      img.src=src;img.alt=name;img.draggable=false;tag.append(img);
    } else tag.append(name);
    tag.append(n<q?n+'/'+q:String(q));
    list.append(tag);
  }
  const desc=document.createElement('span');
  desc.textContent=hint(plan);
  result.append(desc);
  const active=btn(result,plan.missing?'按现货整备':'按单整备',()=>{
    const r=dispatchNetCommand(g,'pouch:prepare',{key});
    if(!r?.ok) {showPackPlans(ui,root,icon);return;}
    g.toast?.('已归仓 '+r.deposit+' 件，装入 '+r.fetch+' 件'+(r.missing?'，尚缺 '+r.missing+' 件':''),'good');
    ui.renderModal?.();
    ui.updateHud?.();
  });
  active.title='将清单以外的物资和多余数量放回仓库，再按清单补齐。缺货项只装现有数量。';
  active.disabled=!plan.ok;
  strip.append(choices,list,result);
  root.replaceChildren(strip);
}
