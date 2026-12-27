import { KITCHEN_MENU } from './kitchenCatalog.js';

import { cropBaseline } from './farming.js';
import { ITEMS, CROPS, RECIPES } from './config.js';
import { hasSimulationAuthority, dispatchNetCommand } from './coreRegistry.js';
import { isPlayerNearStorage } from './coreOverhaul.js';
import { kitchenView, kitchenPlan, MEAL_RULES, MARCH_MENU, SEEDING_OPTIONS, PANTRY_OPTIONS,
  WILD_STAPLES, FIELD_STAPLES, DONATIONS } from './kitchen.js';
import { watchSignal, provision } from './nightWatch.js';
import { reliefView, settleRelief } from './grainRelief.js';

const names = Object.keys(KITCHEN_MENU);
const routes = { home:'门人家常', watch:'守山夜饭', march:'行军口粮' };
const events = {cook:'出锅',serve:'分餐',issue:'随军',eat:'开包',return:'退仓'};
const seasons = {spring:'春',summer:'夏',autumn:'秋',winter:'冬'};
const source = {
  spirit_egg:'家鸡 · 养至成年，母鸡在牧栏内产蛋。留公鸡配对，备草料可加快产出。',
  spirit_milk:'奶牛 · 成年母牛产奶，围栏内留一对繁育，冬季提前备草。',
  wild_truffle:'黑毛野猪 · 成年后持续拱出松露，也可在野外采集。',
  goat_milk:'山羊 · 成年母羊产奶，送乳酪榨油机压制。',
  duck_egg:'绿头鸭 · 成年母鸭产蛋，鲜蛋煨羹，制酱可包药膳。',
  meat:'兽尸 · 狩猎或牧场出栏后，在屠宰台分解。小、中、大兽尸出肉 2、4、6 份。',
  artisan_goat_cheese:'山羊奶送乳酪榨油机，42 秒出一块羊奶酪。',
  artisan_duck_mayo:'鸭蛋送乳酪榨油机，35 秒出一份鸭蛋酱。',
  artisan_pickles:'当季蔬菜送腌制坛，36 秒出一份腌菜。',
};
function origin(id) {
  if (CROPS[id]) {
    const c=CROPS[id], base=cropBaseline(id);
    const yieldText=base.min===base.max ? base.min : base.min+'–'+base.max;
    return c.seasons.map(s=>seasons[s]).join('、')+'季播种，约 '+base.seconds+' 秒初熟，基础产量 '+yieldText+' 份。';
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

function kitchenHeader(ui,v,lock,fields) {
  const face=v.portrait && ui._getPortraitUrlForDir?.(v.portrait,'south');
  const title=v.cook ? esc(v.cook)+' · 烹饪 '+v.skill : '尚无司厨';
  const active=KITCHEN_MENU[v.active];
  const msg=active ? '正在准备'+active.name : v.staff?
    '可出勤 '+v.available+' / '+v.staff+' · 依烹饪优先级轮班' : '在分工中启用烹饪';
  return '<header>'+(face ? '<img class="k-face" alt="" src="'+esc(face)+'">' : '')+
    '<div><strong>'+title+'</strong><small>'+msg+'</small></div>'+
    '<div class="k-stoves"><strong>篝火 '+(v.fires-v.stoves)+' · 丹灶 '+v.stoves+'</strong><small>仓旁七格 · 出锅扣料</small></div>'+
    '<button type="button" data-pane="fields" aria-pressed="'+fields+'">'+
    (fields?'返回菜谱':'田粮'+(v.field?.people?' · '+v.field.days/10+' 日':''))+'</button>'+
    (lock ? '<small>由房主安排</small>' :
      '<button type="button" data-go="work">分工</button><button type="button" data-go="schedule">作息</button>')+'</header>';
}

function reliefBanner(ui,r,lock) {
  if (!r) return '';
  const q=r.quote;
  const button=(op,id,label,enabled=true)=>'<button type="button" data-relief="'+op+'" '+
    (lock || !r.home || !enabled ? 'disabled':'')+'>'+img(ui,id,'k-small')+label+'</button>';
  const amount=(r.days+r.extra)/10;
  const status=r.weak ? r.weak+' 人虚弱 · 采矿、伐木、营造、对敌 −20%' : r.hungry ? r.hungry+' 人饥饿 · 半日后减力' :
    '宗门口粮 · '+amount+' 日';
  const advice=r.home && (r.weak || r.hungry) && amount>=1 ? '已备粮，开饭后逐渐恢复' :
    r.ill ? r.ill+' 人正在耗血 · 务农照常' : r.weak ? '饱食归零满一日后耗血 · 进食可恢复' :
    r.freed && r.short ? '田粮可调低留稻 · 现留 '+r.freed :
    r.short ? '野菜入仓可救急，采收不减力' : '仅从宗门仓还粮';
  let choices='', terms='';
  if (r.short && (r.wild || r.crops)) choices+=r.crops ? button('harvest','turnip_jade','蔬果救急') : button('wild','wild_leek','野菜救急');
  if (r.debt) {
    terms='第 '+q.day+' 日借 '+q.n+' 罐 · 还稻留底 '+r.reserve;
    choices+=button('rice','rice','还稻 '+q.rice,r.spare>=q.rice)+button('wood','wood','还木 '+r.woodDue,r.wood>=r.woodDue);
  } else if (!r.home) terms='回到地表可向粮船求援';
  else if (r.full) terms='宗门仓已满，腾出仓位可赊粮';
  else if (r.next>r.day) terms='已还清 · 粮船第 '+r.next+' 日再来';
  else if (q.n) {
    terms=(q.market?'百舸米市免运费':'青云粮船')+' · 还稻 '+q.rice+' 或木 '+r.woodDue;
    choices+=button('borrow','ration','赊 '+q.n+' 罐');
  }
  const line=r.debt ? '可还稻 '+r.spare+' · 存木 '+r.wood : q.n ? (q.n<r.n?'本次可卸 '+q.n+' 罐':'每人一罐')+'，三日一船' : '';
  return '<aside class="k-relief" aria-label="山门赊粮">'+img(ui,r.weak?'mess_porridge':'rice')+
    '<div><strong>'+status+'</strong><small>'+advice+'</small></div>'+
    (terms?'<div class="k-terms"><strong>'+terms+'</strong><small>'+line+'</small></div>':'')+
    (choices?'<div class="k-aid">'+choices+'</div>':'')+'</aside>';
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

function fieldDeliveries(ui,v,open) {
  const r=v.harvest;
  if (!r?.plots) return '';
  const days=r.days.slice().sort((a,b)=>b.day-a.day);
  const total=d=>d.items.reduce((n,p)=>n+p[1],0);
  const recent=days.reduce((n,d)=>n+total(d),0);
  const max=Math.max(1,...days.map(total));
  const latest=r.last, icon=latest?img(ui,latest.item,'k-small'):'';
  const detail=latest?'第 '+latest.day+' 日 · '+esc(latest.name||'门人')+' 入仓 '+
    ITEMS[latest.item].name+' ×'+latest.qty:'';
  const lead='<button type="button" class="k-yield" data-pane="harvest" aria-expanded="'+open+'">'+
    '<strong>门人近七日 · '+recent+' 份</strong><span>'+icon+detail+'</span><b>'+(open?'返回田务':'收成簿')+'</b></button>';
  if (!open) return lead;
  const rows=days.map(d=>{
    const n=total(d);
    const goods=d.items.map(([id,qty])=>'<span>'+img(ui,id,'k-small')+ITEMS[id].name+' ×'+qty+'</span>').join('');
    return '<li><strong>第 '+d.day+' 日</strong><div><small>'+d.plots+' 畦 · '+n+' 份</small>'+
      '<meter min="0" max="'+max+'" value="'+n+'" aria-label="当日入仓份数"></meter></div><div>'+goods+'</div></li>';
  }).join('');
  return lead+'<div class="k-receipts"><strong>门人累计入仓 '+r.plots+' 畦 · '+r.units+' 份</strong>'+
    '<small>只记门人实际收进仓库的作物，不含手采与无人机。粮食领用后仍留有收成记录。</small>'+
    (rows?'<ol>'+rows+'</ol>':'<small>近七日尚无新收成。</small>')+'</div>';
}
function fieldOptions(ui,v,lock,report) {
  const f=v.field;
  if (!f) return '<small>等待田粮清单。</small>';
  const g=ui.game, near=!lock && v.home && isPlayerNearStorage(g).ok;
  const metric=(icon,title,value,note,warn=false)=>'<div>'+img(ui,icon)+
    '<span><small>'+title+'</small><strong'+(warn?' class="k-low"':'')+'>'+value+'</strong><small>'+note+'</small></span></div>';
  const dir=([x,y])=>(x<0?'西'+(-x):x?'东'+x:'')+(y<0?'北'+(-y):y?'南'+y:'');
  const summary='<div class="k-fields">'+
    metric('mess_porridge','门人 '+f.people+' 人','约 '+f.days/10+' 日','另有救急 '+f.extra/10+' 日',f.days<2)+
    metric('rice','在田 '+f.planted+' / '+f.plots,'待收 '+f.ripe+' 畦','稻草人护田 '+f.warded+' 畦')+
    metric('fert_retain','农人 '+f.workers+' 位','缺水 '+f.dry+' 畦',f.dry?'山门'+dir(f.water[0]||[0,0]):'近郊 18 格',!f.workers||f.dry>0)+
    metric('seed_rice','仓内余种','灵稻 '+v.stock.seed_rice+' 袋','灵麦 '+v.stock.seed_cyberwheat+' 袋',!f.winter&&!v.stock.seed_rice)+
    '</div>';
  const receipts=fieldDeliveries(ui,v,report);
  if (receipts && report) return summary+receipts;
  const select=(name,caption,options)=>choice(name,caption,v[name],Object.entries(options),lock);
  const manual=v.seeding==='manual';
  const plan=v.seeding==='winter'||v.seeding==='save';
  const save=!manual&&(plan||f.steward);
  const target=Math.max(f.reserve+4,v.grainGoal);
  const goal=plan?choice('grainGoal','备至',v.grainGoal,[16,32,64].map(n=>[n,Math.max(f.reserve+4,n)+' 份']),lock):'';
  const beds=(f.beds||[]).map(([x,y,crop,condition,progress])=>{
    const labels={lesson:'掌门练习',empty:'空田',ripe:'待收',dry:'缺水',drain:'排水',growing:'生长'};
    const icon=crop||'seed_rice';
    const title=(crop?CROPS[crop].name+' ':'')+labels[condition];
    return '<div class="k-bed k-'+condition+'">'+img(ui,icon)+
      '<span><strong>'+title+'</strong><small>'+dir([x,y])+(crop?' · '+progress+'%':'')+'</small>'+
      '<progress value="'+progress+'" max="100" aria-label="'+title+'"></progress></span></div>';
  }).join('');
  const info=f.guide?'先亲手完成播种引导。': !f.workers?'请在分工中启用种植，至少一位农人优先务农。':
    !f.plots?'先持锄在山门附近开田。':f.ripe && f.room<2?'仓库已满，留足一整畦收成的仓位。':
    !f.crop?'空田留给掌门。已划种植区仍按指定作物播种。':
    f.winter && f.crop==='rice'?'冬季露天田不能播稻。可改冬麦轮作，或建温室。':
    f.crop==='cyberwheat'?'冬季用一袋灵麦种一畦，春季改回灵稻。':
    plan && !v.stock.seed_rice && v.stock.rice>=target?'仓内灵稻已备足，跌至 '+target+' 份以下才再留种。':
    save?'优先种袋。缺种时两份灵稻续一畦，仓内至少剩 '+f.reserve+' 份。':
    '每畦用一袋仓内稻种。用尽后停播，可改余粮留种。';
  const rescue=v.pantry==='harvest'?[...WILD_STAPLES,...FIELD_STAPLES]:v.pantry==='wild'?WILD_STAPLES:[];
  const relief=rescue.filter(k=>v.stock[k]).map(k=>img(ui,k,'k-small')+ITEMS[k].name+' ×'+v.stock[k]).join('　');
  const field='<div class="k-field-policy"><strong>未划区田地</strong>'+
    '<div class="k-policy">'+select('seeding','续种',SEEDING_OPTIONS)+
    choice('reserve','留稻',v.reserve,[0,4,8,16].map(n=>[n,n+' 份']),lock)+goal+'</div>'+
    '<small class="k-current">'+info+'</small>'+
    '<small>稻草人守护八格，每畦多收一份。'+(f.hasTech?'接仓的种子提取机可自动补种，':'研习农业可造种子提取机，')+
    '一份灵稻制两袋种。</small><div class="k-policy">'+select('pantry','缺粮',PANTRY_OPTIONS)+'</div>'+
    '<small>'+(rescue.length?'断粮且饱食不高于 12 时，按食材实际饱食分配。'+
    (v.pantry==='harvest'?'冬麦也会分给门人。':'只用野采。'):'只分配常备粮。留稻不用于分餐、做饭或自动投料。')+
    '</small><small>'+(relief||'估算按当前门人消耗，不含在田作物、行军餐与掌门行囊。')+'</small></div>';
  const handoff=lock?'':'<div class="k-supply"><button type="button" data-supply="camp" aria-pressed="'+!!g.campShare+'">'+
    img(ui,'rice','k-small')+(g.campShare?'回营交仓 · 开':'回营交仓 · 关')+'</button><small>随身留稻 6、冬麦 3、两种粮种各 2、绷带 2。自定整备单更多时按清单留。只在地表仓边交付余量。</small></div>';
  const gifts=DONATIONS.map(id=>{
    const have=lock?0:g.coreOverhaul?.pocket?.[id]||0,qty=Math.min(id.startsWith('seed_')?4:1,have,f.room);
    return '<div>'+img(ui,id)+'<span><strong>'+ITEMS[id].name+'</strong><small>仓 '+v.stock[id]+
      (lock?'':' · 随身 '+have)+'</small></span>'+(lock?'':'<button type="button" data-store="'+id+'" data-count="'+qty+'" '+
      (near && qty?'':'disabled')+'>'+(qty?'交 '+qty:'入仓')+'</button>')+'</div>';
  }).join('');
  return summary+receipts+'<div class="k-field-body">'+field+'<div class="k-field-policy"><strong>掌门交粮 · 余仓 '+f.room+' 件</strong>'+
    handoff+'<div class="k-donations">'+gifts+'</div><small>'+
    (lock?'仅房主能调拨粮种。':!near?'回营或靠近储物设施再交粮。':'从自己的行囊交到宗门仓，种袋一次最多交四袋。')+
    '</small></div></div>'+(beds?'<div class="k-beds" tabindex="0" aria-label="近郊田块距山门与长势">'+beds+'</div>':'');
}

export function renderKitchen(ui,body) {
  const g=ui.game;
  const el=document.createElement('section');
  el.className='sect-kitchen';
  el.setAttribute('aria-label','伙房');
  body.appendChild(el);
  let id=names.includes(ui._kitchenItem) ? ui._kitchenItem : names[0];
  let key='', version=-1, last='', fields=false,report=false, relief=null;
  function paint(force=false) {
    const v=kitchenView(g);
    if (!v) { el.textContent='正在等候伙房清单。'; return; }
    relief=reliefView(g);
    const token=JSON.stringify([v,relief,watchSignal(g)?.dish,watchSignal(g)?.day]);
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
    const bedLeft=el.querySelector('.k-beds')?.scrollLeft||0;
    const left=old?.scrollLeft||0, top=old?.scrollTop||0;
    el.innerHTML='<style>'+STYLE+'</style>'+kitchenHeader(ui,v,lock,fields)+reliefBanner(ui,relief,lock)+
      (fields ? fieldOptions(ui,v,lock,report) :
        '<div class="k-body">'+menuList(ui,v,id)+mealOptions(ui,v,id,key,lock)+'</div>'+controls(v,lock))+
      log(ui,v)+'<div role="status"></div>';
    const menu=el.querySelector('.k-menu'), beds=el.querySelector('.k-beds');
    if (beds) beds.scrollLeft=bedLeft;
    if (menu) {menu.scrollLeft=left;menu.scrollTop=top;}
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
    if (data.relief && relief && hasSimulationAuthority(g)) {
      const op=data.relief;
      const res=op==='wild'||op==='harvest' ? kitchenPlan(g,'pantry',op,null,version) : settleRelief(g,op,relief);
      acknowledge(res);
      if (res?.ok && res.msg) el.querySelector('[role="status"]').textContent=res.msg;
      return;
    }
    if (data.pane==='fields') {fields=!fields;report=false;paint(true);return;}
    if (data.pane==='harvest' && fields) {report=!report;paint(true);return;}
    if (data.supply==='camp' && hasSimulationAuthority(g)) {
      const res=dispatchNetCommand(g,'pouch:camp_share',{on:!g.campShare});
      acknowledge(res);
      if(res?.ok)el.querySelector('[role="status"]').textContent=!g.campShare?'已停止回营交仓':
        res.moved?'本次已交仓 '+res.moved+' 件':'下次有余量和仓位时自动交仓。';
      return;
    }
    if (data.store && fields && hasSimulationAuthority(g) && DONATIONS.includes(data.store)) {
      const qty=Number(data.count);
      const res=dispatchNetCommand(g,'pouch:move',{itemId:data.store,direction:'to_warehouse',qty});
      if (res?.ok) g.syncBackpack?.();
      acknowledge(res);
      if (res?.ok) el.querySelector('[role="status"]').textContent=ITEMS[data.store].name+'入仓 ×'+res.moved;
      return;
    }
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
    if (field) acknowledge(kitchenPlan(g,field,field==='reserve'||field==='grainGoal'?Number(e.target.value):e.target.value,null,version));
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
.sect-kitchen .k-relief{display:flex;align-items:center;gap:5px 10px;flex-wrap:wrap;padding:4px 8px;margin:-4px 0 8px;border-left:2px solid #cba467;background:linear-gradient(90deg,#8d603342,#22383255);font-size:13px}
.sect-kitchen .k-relief strong{color:var(--gold)}
.sect-kitchen .k-relief .k-terms{margin-left:auto;text-align:right}
.sect-kitchen .k-aid,.sect-kitchen .k-aid button{display:flex;align-items:center;gap:4px;flex-wrap:wrap}
.sect-kitchen .k-aid button{padding:5px 8px;font-size:13px}
.sect-kitchen .k-aid .k-icon{width:22px;height:22px}
@media(max-width:1100px){.sect-kitchen .k-relief{gap:4px 7px;padding:3px 4px}.sect-kitchen .k-relief>:first-child{display:none}.sect-kitchen .k-aid button{padding:4px 5px}}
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
.sect-kitchen button.k-yield{display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;width:100%;padding:4px 10px;border-width:0 0 1px;border-radius:0;background:#152630;font-size:13px}
.sect-kitchen .k-yield strong,.sect-kitchen .k-receipts strong{color:var(--gold)}
.sect-kitchen .k-yield b{color:var(--mint)}
.sect-kitchen .k-yield span,.sect-kitchen .k-receipts span{display:inline-flex;align-items:center;gap:6px}
.sect-kitchen .k-receipts{padding:10px}
.sect-kitchen .k-receipts ol{margin:10px 0 0;padding:0;list-style:none}
.sect-kitchen .k-receipts li{display:grid;grid-template-columns:65px 100px 1fr;align-items:center;gap:10px;padding:4px 0;border-top:1px solid var(--rule);font-size:13px}
.sect-kitchen .k-receipts meter{width:100%;height:10px;display:block}
.sect-kitchen .k-receipts span{margin-right:15px}
.sect-kitchen .k-fields,.sect-kitchen .k-field-body,.sect-kitchen .k-donations{display:grid;gap:8px}
.sect-kitchen .k-beds{display:flex;gap:8px;padding:8px 0 12px;overflow-x:auto}
.sect-kitchen .k-bed{flex:1;min-width:172px;display:flex;align-items:center;gap:10px;border-left:2px solid #598d82;padding:4px 10px}
.sect-kitchen .k-bed span{flex:1}
.sect-kitchen .k-bed progress{width:100%;display:block;height:5px;margin-top:4px}
.sect-kitchen .k-bed.k-dry{color:#ffb593;border-color:#ffb593}
.sect-kitchen .k-bed.k-empty img{opacity:.55}
.sect-kitchen .k-bed.k-ripe{color:var(--gold);border-color:var(--gold)}
@media(max-height:690px){.sect-kitchen .k-beds{padding:2px 0}.sect-kitchen .k-bed{padding:0 6px}.sect-kitchen .k-bed strong{font-size:12px}}
.sect-kitchen .k-fields{grid-template-columns:repeat(4,minmax(0,1fr));background:linear-gradient(90deg,#122c31,#17283d);padding:10px}
.sect-kitchen .k-fields>div,.sect-kitchen .k-donations>div{display:flex;gap:8px;align-items:center;min-width:0}
.sect-kitchen .k-fields strong{font-size:17px;color:var(--mint)}
.sect-kitchen .k-fields .k-low{color:#ffb593}
.sect-kitchen .k-field-body{grid-template-columns:minmax(0,.92fr) minmax(0,1.08fr);margin:8px 0}
.sect-kitchen .k-field-policy{padding:12px 14px;background:#111e2d}
.sect-kitchen .k-field-policy>strong{color:var(--gold)}
.sect-kitchen .k-field-policy .k-policy{border:0;padding:0;margin:10px 0}
.sect-kitchen .k-field-policy small{margin-top:4px}
.sect-kitchen .k-current{color:var(--mint)}
.sect-kitchen .k-supply{display:flex;align-items:center;gap:10px;margin-top:8px}
.sect-kitchen .k-supply button{display:flex;align-items:center;white-space:nowrap;gap:4px;padding:5px 8px}
.sect-kitchen .k-supply button[aria-pressed=true]{color:var(--mint);border-color:#71c99c;background:#143d35}
.sect-kitchen .k-donations{grid-template-columns:repeat(auto-fit,minmax(160px,1fr));margin:10px 0}
.sect-kitchen .k-donations>div{border-top:1px solid var(--rule);padding:6px 0}
.sect-kitchen .k-donations .k-icon{height:32px;width:32px}
.sect-kitchen .k-donations span{font-size:13px;flex:1}
.sect-kitchen .k-donations button{font-size:12px;white-space:nowrap;padding:5px}
@media(max-width:930px){
.sect-kitchen .k-fields{grid-template-columns:repeat(2,1fr)}
.sect-kitchen .k-field-body{grid-template-columns:1fr}
}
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
