import { KITCHEN_MENU } from './kitchenCatalog.js';

import { ITEMS, CROPS, RECIPES } from './config.js';
import { hasSimulationAuthority } from './coreRegistry.js';
import { kitchenView, kitchenPlan, MEAL_RULES, MARCH_MENU } from './kitchen.js';
import { watchSignal, provision } from './nightWatch.js';

const names = Object.keys(KITCHEN_MENU);
const routes = { home:'门人家常', watch:'守山夜饭', march:'行军口粮' };
const events = {cook:'出锅',serve:'分餐',issue:'随军',eat:'开包',return:'退仓'};
const seasons = {spring:'春',summer:'夏',autumn:'秋',winter:'冬'};
const source = {
  spirit_egg:'家鸡 · 养至成年，保持有草有食，每个产蛋周期收一枚。',
  spirit_milk:'奶牛 · 成年产奶，围栏内留一对繁育，冬季提前备草。',
  wild_truffle:'黑毛野猪 · 成年后持续拱出松露，也可在野外采集。',
  goat_milk:'山羊 · 成年产奶，送乳酪榨油机压制。',
  duck_egg:'绿头鸭 · 成年产蛋，鲜蛋煨羹，制酱可包药膳。',
  meat:'兽尸 · 狩猎或牧场出栏后，在屠宰台分解。小、中、大兽尸出肉 2、4、6 份。',
  artisan_goat_cheese:'山羊奶送乳酪榨油机，42 秒出一块羊奶酪。',
  artisan_duck_mayo:'鸭蛋送乳酪榨油机，35 秒出一份鸭蛋酱。',
  artisan_pickles:'当季蔬菜送腌制坛，36 秒出一份腌菜。',
};
function origin(id) {
  if (CROPS[id]) {
    const c=CROPS[id];
    return c.seasons.map(s=>seasons[s]).join('、')+'季播种，约 '+c.growTime+' 秒成熟，基础产量 '+c.yieldMin+'–'+c.yieldMax+'。';
  }
  const hand=RECIPES.find(r=>r.id==='craft_'+id);
  return (source[id] || '在仓库中备好原料。')+(hand ? ' 也可手制，需'+
    Object.entries(hand.in).map(([k,n])=>ITEMS[k].name+' ×'+n).join('、')+'。' : '');
}
const esc = v => String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
  .replaceAll('"','&quot;').replaceAll("'",'&#39;');
const fmt=(v)=>Math.floor(v*10)/10;
const img=(ui,id,css='')=>ui._pxIconHtml(id,'','k-icon '+css);
const targetName=n=>n===1?'一锅':n?'补至 '+n:'停做';
const choice=(key,name,active,values,lock)=>'<label>'+name+'<select data-control="'+key+'" '+lock+'>'+
   values.map(([v,title])=>'<option value="'+v+'" '+(active===v?'selected':'')+'>'+title+'</option>').join('')+'</select></label>';

function status(v,id) {
  const meal=KITCHEN_MENU[id];
  if (!v.home) return '回营再开灶';
  const order=v.orders.find(o=>o.id===id);
  if (order?.target>1 && v.stock[id]>=order.target) return '已备足';
  if (meal.stove && !v.stoves) return '需丹灶或丹堂';
  if (!v.fires) return '仓旁七格内建篝火';
  if (!v.staff) return '分工中启用烹饪';
  for (const [k,n] of Object.entries(meal.cost)) {
    if (v.stock[k]<n) return '缺'+ITEMS[k].name;
    if (k==='rice' && v.stock[k]-n<v.reserve) return '稻米低于留粮线';
  }
  if (id===v.active) return order?.progress ? '烹煮中' : '司厨在路上';
  if (!v.available) return '司厨休息或正在忙';
  if (v.blocked) return '灶前需留路';
  return order ? (v.active?'等空灶':'等待司厨') : '原料齐备';
}

function kitchenHeader(ui,v,lock) {
  const face=v.portrait && ui._getPortraitUrlForDir?.(v.portrait,'south');
  const title=v.cook ? esc(v.cook)+' · 烹饪 '+v.skill : '尚无司厨';
  const active=KITCHEN_MENU[v.active];
  const msg=active ? '正在准备'+active.name : v.staff?
    '可出勤 '+v.available+' / '+v.staff+' · 依烹饪优先级轮班' : '在分工中启用烹饪';
  return '<header>'+(face ? '<img class="k-face" alt="" src="'+esc(face)+'">' : '')+
    '<div><strong>'+title+'</strong><small>'+msg+'</small></div>'+
    '<div class="k-stoves"><strong>篝火 '+(v.fires-v.stoves)+' · 丹灶 '+v.stoves+'</strong><small>仓旁七格 · 出锅扣料</small></div>'+
    (lock ? '<small>由房主安排</small>' :
      '<button type="button" data-go="work">分工</button><button type="button" data-go="schedule">作息</button>')+'</header>';
}

function menuList(ui,v,current) {
  return '<div class="k-menu" role="group" aria-label="选择菜品">'+names.map(id=>{
    const m=KITCHEN_MENU[id], order=v.orders.find(o=>o.id===id);
    const state=order ? targetName(order.target)+' · '+status(v,id) : routes[m.route];
    return '<button type="button" data-dish="'+id+'" aria-pressed="'+(id===current)+'">'+img(ui,id)+
      '<span><strong>'+m.name+'</strong><small>'+state+'</small></span>'+
      '<b aria-label="仓内'+v.stock[id]+'份">'+v.stock[id]+'</b></button>';
  }).join('')+'</div>';
}

function mealOptions(ui,v,id,key,lock) {
  const m=KITCHEN_MENU[id], order=v.orders.find(o=>o.id===id);
  const stats='饱食 +'+m.hunger+' · 气血 +'+m.hp+(m.rest?' · 精力 +'+m.rest+' · 雅趣 +'+m.joy:'');
  const stock=Object.entries(m.cost).map(([k,n])=>{
    const have=v.stock[k];
    const reserve=k==='rice' && v.reserve ? v.reserve : 0;
    return '<button type="button" data-material="'+k+'" aria-pressed="'+(k===key)+'" '+
      'title="'+esc(origin(k))+'" class="'+(have<n+reserve?'k-short':'')+'">'+img(ui,k)+'<strong>'+ITEMS[k].name+
      '</strong><small>仓 '+have+' / 需 '+n+(reserve?' · 留 '+reserve:'')+'</small></button>';
  }).join('');
  const steps=[1,4,8,0].map(n=>'<button type="button" data-target="'+n+'" aria-pressed="'+
    (n===(order?.target || 0))+'" '+lock+'>'+targetName(n)+'</button>').join('');
  const time=order?.progress || 0;
  let route='';
  if (m.route==='watch') {
    const signal=watchSignal(ui.game);
    const ready=signal?.crew && !signal.dish && v.stock[id]>=2;
    route='<div class="k-use">整锅守山 · 每波气血 +32 · 减伤 24%'+
      (ready && !lock ? '<button type="button" data-send="watch">今夜供餐 ×2</button>' :
        signal?.dish ? ' · 今夜已备餐' : ' · 血月预警后可用')+'</div>';
  }
  if (m.route==='march') {
    const hint=id==='mess_medicine'?'血量 ≤58% 或饱食 ≤20':'血量 ≤42% 或饱食 ≤40';
    route='<div class="k-use">'+hint+' 时开包 · 未拆退仓'+
      (v.march===id?' · 已选用':'<button type="button" data-send="march" '+lock+'>选为军粮</button>')+'</div>';
  }
  return '<div class="k-detail"><div class="k-product">'+img(ui,id,'k-main')+
    '<div><strong>'+m.name+' ×'+m.portions+'</strong><small>'+(m.stove?'丹灶':'篝火或丹灶')+' · 基础 '+m.sec+
    ' 秒</small><span>'+stats+'</span></div></div>'+
    '<div class="k-materials" role="group" aria-label="查看原料来源">'+stock+'</div>'+
    '<div class="k-origin"><b>'+ITEMS[key].name+'</b> · '+esc(origin(key))+'</div>'+
    '<div class="k-ready"><strong>'+status(v,id)+'</strong><progress aria-label="火候" value="'+time+
      '" max="'+m.sec+'"></progress><span>'+fmt(time)+' / '+m.sec+'</span></div>'+
    '<div class="k-steps" role="group" aria-label="设置烹饪量">'+steps+'</div>'+route+
    (m.route==='home'?'<small>'+m.desc+'</small>':'')+'</div>';
}
function controls(v,lock) {
  const diet=Object.entries(MEAL_RULES).map(([k,[label]])=>[k,label]);
  return '<div class="k-policy">'+choice('diet','分餐',v.diet,diet,lock)+
    choice('reserve','留稻',v.reserve,[0,4,8,16].map(n=>[n,n+' 份']),lock)+
    choice('march','出征',v.march,MARCH_MENU.map(k=>[k,ITEMS[k]?.name || '不配给']),lock)+
    '<small>'+MEAL_RULES[v.diet][1]+'</small></div>';
}

function log(ui,v) {
  const pending=v.pending ? (v.home?'待退仓 ':'随军未拆 ')+v.pending+' 份':'';
  return '<div class="k-log"><b>'+pending+'</b>'+v.log.map(r=>'<span>'+img(ui,r.item,'k-small')+
    ' 第'+r.day+'日 '+esc(r.name)+' '+events[r.action]+' ×'+r.n+'</span>').join('')+'</div>';
}

export function renderKitchen(ui,body) {
  const g=ui.game;
  const el=document.createElement('section');
  el.className='sect-kitchen';
  el.setAttribute('aria-label','伙房');
  body.appendChild(el);
  let id=names.includes(ui._kitchenItem) ? ui._kitchenItem : names[0];
  let key='', version=-1, last='';
  function paint(force=false) {
    const v=kitchenView(g);
    if (!v) { el.textContent='正在等候伙房清单。'; return; }
    const token=JSON.stringify([v,watchSignal(g)?.dish,watchSignal(g)?.day]);
    if (!force && token===last) return;
    last=token;
    version=v.rev;
    if (!key) {
      const cost=KITCHEN_MENU[id].cost;
      const inputs=Object.keys(cost);
      key=inputs.find(k=>v.stock[k]<cost[k]+(k==='rice'?v.reserve:0)) || inputs[0];
    }
    const lock=hasSimulationAuthority(g) ? '' : 'disabled';
    const focus=el.contains(document.activeElement) && document.activeElement;
    const pos=focus ? Object.entries(focus.dataset)[0] : null;
    const old=el.querySelector('.k-menu');
    const left=old?.scrollLeft||0, top=old?.scrollTop||0;
    el.innerHTML='<style>'+STYLE+'</style>'+kitchenHeader(ui,v,lock)+
      '<div class="k-body">'+menuList(ui,v,id)+mealOptions(ui,v,id,key,lock)+'</div>'+
      controls(v,lock)+log(ui,v)+'<div role="status"></div>';
    const menu=el.querySelector('.k-menu');
    menu.scrollLeft=left;
    menu.scrollTop=top;
    if (pos) {
      const element=[...el.querySelectorAll('button,select')].find(n=>n.dataset[pos[0]]===pos[1]);
      element?.focus({preventScroll:true});
    }
  }
  function acknowledge(result) {
    paint(true);
    const line=el.querySelector('[role="status"]');
    if (line) line.textContent=result?.ok ? '已更新伙房安排' : '安排或仓货已变，请核对后再试。';
  }
  el.addEventListener('click',e=>{
    const btn=e.target.closest('button');
    if (!btn || btn.disabled) return;
    const data=btn.dataset;
    if (data.go) return ui.openModal('colony',data.go);
    if (data.dish) {
      id=ui._kitchenItem=data.dish;
      key='';
      paint(true);
    } else if (data.material) {
      key=data.material;
      paint(true);
    } else if (data.target!==undefined) {
      acknowledge(kitchenPlan(g,'order',Number(data.target),id,version));
    } else if (data.send==='march') {
      acknowledge(kitchenPlan(g,'march',id,null,version));
    } else if (data.send==='watch') {
      acknowledge(provision(g,'mess_watch'));
    }
  });
  el.addEventListener('change',e=>{
    const field=e.target.dataset.control;
    if (field) acknowledge(kitchenPlan(g,field,field==='reserve'?Number(e.target.value):e.target.value,null,version));
  });
  paint(true);
  if (g.multiplayer?.connected && el.isConnected) {
    const refresh=()=>{
      if (!el.isConnected || ui.currentModal!=='colony' || ui.currentTab!=='kitchen') return;
      if (!el.contains(document.activeElement) || document.activeElement?.tagName!=='SELECT') paint();
      setTimeout(refresh,1400);
    };
    setTimeout(refresh,1400);
  }
}

const STYLE=`
.sect-kitchen{color:#f1e5ce;font-size:14px;line-height:1.45;--mint:#9ee4cb;--gold:#f6cd80;--rule:#3e565b;--muted:#b4c6c8}
.sect-kitchen *{box-sizing:border-box}
.sect-kitchen header,.sect-kitchen .k-ready,.sect-kitchen .k-product,.sect-kitchen .k-policy,.sect-kitchen .k-log,.sect-kitchen .k-use{display:flex;align-items:center;gap:12px}
.sect-kitchen img{image-rendering:pixelated}
.sect-kitchen strong,.sect-kitchen small{display:block}
.sect-kitchen small,.sect-kitchen .k-log{font-size:12px;color:var(--muted)}
.sect-kitchen button,.sect-kitchen select{font:inherit;line-height:1.4;color:inherit;background:#19252c;border:1px solid var(--rule);border-radius:5px;padding:6px 11px;cursor:pointer}
.sect-kitchen button:disabled,.sect-kitchen select:disabled{opacity:.57;cursor:default}
.sect-kitchen button:hover:not(:disabled),.sect-kitchen button[aria-pressed=true]{color:var(--mint);background:#213f3c;border-color:#6caa97}
.sect-kitchen button:focus-visible,.sect-kitchen select:focus-visible{outline:2px solid var(--gold);outline-offset:-1px}
.sect-kitchen header{border-bottom:1px solid var(--rule);padding:0 0 8px;margin-bottom:9px}
.sect-kitchen .k-face{width:48px;height:48px;border-radius:50%;box-shadow:0 0 0 1px #8f7d58}
.sect-kitchen .k-stoves{margin-left:auto;text-align:right}
.sect-kitchen .k-body{display:grid;grid-template-columns:clamp(182px,22%,240px) minmax(0,1fr);gap:16px}
.sect-kitchen .k-menu{display:flex;flex-direction:column;gap:4px;overflow:auto}
.sect-kitchen .k-menu button{display:flex;align-items:center;gap:10px;padding:5px 8px;text-align:left;border-color:transparent}
.sect-kitchen .k-menu b{margin-left:auto;color:var(--gold);font-size:16px}
.sect-kitchen .k-icon{width:40px;height:40px;object-fit:contain;flex:none}
.sect-kitchen .k-menu button[aria-pressed=true]{border-color:#669489}
.sect-kitchen .k-detail{display:flex;flex-direction:column;justify-content:center;gap:9px;padding:6px 16px;background:radial-gradient(ellipse at top,#2b3f428f,transparent 75%);text-align:center}
.sect-kitchen .k-main{width:84px;height:84px}
.sect-kitchen .k-product{justify-content:center;text-align:left}
.sect-kitchen .k-product strong{font-size:20px;color:var(--gold)}
.sect-kitchen .k-product span,.sect-kitchen .k-ready,.sect-kitchen .k-origin,.sect-kitchen .k-use{font-size:13px;color:var(--muted)}
.sect-kitchen .k-origin b,.sect-kitchen .k-log b{color:var(--gold)}
.sect-kitchen .k-materials,.sect-kitchen .k-steps{display:flex;gap:8px;flex-wrap:wrap;justify-content:center}
.sect-kitchen .k-materials button{min-width:min(18%,108px);border-color:transparent;background:none;padding:3px 8px}
.sect-kitchen .k-materials .k-short small{color:#ffaf90}
.sect-kitchen .k-materials button[aria-pressed=true]{border-bottom:2px solid var(--gold);border-radius:2px;color:var(--gold)}
.sect-kitchen .k-materials .k-icon{display:block;margin:0 auto}
.sect-kitchen .k-ready,.sect-kitchen .k-use{justify-content:center}
.sect-kitchen .k-ready strong,.sect-kitchen .k-use{color:var(--mint)}
.sect-kitchen progress{accent-color:var(--mint);height:8px;width:min(45%,290px)}
.sect-kitchen .k-steps button{min-width:17%}
.sect-kitchen .k-policy{margin:10px 0 6px;padding-top:10px;border-top:1px solid var(--rule);flex-wrap:wrap}
.sect-kitchen .k-policy label{font-size:13px;white-space:nowrap}
.sect-kitchen .k-policy select{margin-left:6px;color:var(--mint);padding:5px}
.sect-kitchen .k-policy option{background:#17272d;color:#f4e4c6}
.sect-kitchen .k-policy small{flex:1 1 165px}
.sect-kitchen .k-log{flex-wrap:wrap;gap:6px 16px;min-height:24px}
.sect-kitchen .k-small{width:24px;height:24px;vertical-align:middle}
.sect-kitchen [role=status]{font-size:12px;color:var(--mint)}
@media(max-height:690px){
.sect-kitchen .k-detail{gap:5px;padding:2px}
.sect-kitchen .k-icon{width:32px;height:32px}
.sect-kitchen .k-main{width:60px;height:60px}
.sect-kitchen .k-small{width:18px;height:18px}
.sect-kitchen .k-menu button{padding:2px 7px}
.sect-kitchen .k-face{width:40px;height:40px}
}
@media(max-width:770px){
.sect-kitchen .k-body{grid-template-columns:minmax(0,1fr);gap:8px}
.sect-kitchen .k-menu{flex-direction:row}
.sect-kitchen .k-menu button{flex:none}
.sect-kitchen header{gap:6px;flex-wrap:wrap}
.sect-kitchen .k-detail{padding:3px}
.sect-kitchen .k-materials{gap:2px}
.sect-kitchen .k-use{flex-wrap:wrap}
}
`;
