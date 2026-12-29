// 农艺工位沿用地表实体。手投、取货与自动排单共用同一套权威操作。
import { cropBaseline } from './farming.js';
import { ARTISAN_MACHINE_RULES, BUILDINGS, CROPS, ITEMS, TILE_SIZE } from './config.js';
import { dispatchNetCommand, hasSimulationAuthority } from './coreRegistry.js';
import { storedUnits, storageRoom } from './coreOverhaul.js';
import { getArtisanMachineStatus, artisanSeconds, caskChoice } from './artisanMachines.js';
import * as Works from './orchardWorks.js';
import * as Freight from './workshopFreight.js';
import { held } from './workshopHands.js';

const messages={
  no_route:'需同一座通电机港覆盖工位与原木储物箱，半径十二格', wrong_bin:'请换一只空箱或同类成品筐',
  machine_busy:'还有一批在做，先交货再改投料', invalid_machine:'农机已拆除或不属于宗门',
  out_of_range:'请靠近这台农机', pack_full:'行囊放不下，成品仍留在设备里',
  warehouse_full:'仓满，成品仍留在设备里', no_warehouse:'仓路已断，接回仓库再取货',
  insufficient_stock:'行囊没有这份原料', stale:'工位已更新，请重新选单', no_flower:'近旁还没有开花的授粉植株',
  reserved:'这批成品已留给投料人或宗门仓库', host_only:'仓库排单仅限房主', limit:'在用工位已达上限',
  not_ready:'这批还没做好', invalid_input:'这台设备不接此料', rate_limited:'请稍候再试',
};
const name=id=>ITEMS[id]?.name || '物料';
const fmt=n=>Math.max(0,Math.floor(Number(n)||0));

function finish(g,x,y,r) {
  const wx=(x+.5)*TILE_SIZE,wy=(y+.5)*TILE_SIZE;
  if (!r.ok) g.toast?.(messages[r.reason] || '操作未成功','warn');
  else if (r.itemId) {
    if (g.stats) (g.stats.pastoralDiscovered ??= {})[r.itemId]=true;
    const tag=r.quality==='gold'?'金星·':r.quality==='silver'?'银星·':'';
    const label=tag+name(r.itemId)+' ×'+r.count;
    g.audio?.play?.('harvest');
    g.triggerPlayerAction?.('plant',wx,wy);
    g.spawnParticles?.(wx,wy-6,r.quality==='gold'?'#fde047':'#38f9d7',10,{gravity:170,vyBias:-85,size:2});
    g.spawnFloat?.(wx,wy-14,label,'#abd9c0');
    g.toast?.((r.toStore?'入仓':'收取')+' · '+label,'good');
  } else if (r.outputId) {
    g.audio?.play?.('plant');
    g.triggerPlayerAction?.('plant',wx,wy);
    const seconds=r.seconds??r.duration;
    g.spawnFloat?.(wx,wy-14,name(r.outputId)+' · '+seconds+'秒','#80e9de');
    g.toast?.('已开始加工'+name(r.outputId)+'，约 '+seconds+' 秒','good');
  } else {
    g.toast?.(r.stopped?'不再续单，剩余成品请手动取出':r.bin?'已派机运单 · 成品送到筐内入仓':'排单已记下，接仓后自动补货','good');
  }
  g.ui?.renderHotbar?.();
  g.ui?.updateHud?.();
  if (g.ui?.currentModal==='orchard') g.ui.renderModal?.();
  return r;
}
export function request(g,t,cmd,args={},after) {
  const {x,y}=t;
  const view=g.ui?._orchard;
  const onAck=r=>{
    // 单人模式打开工位会暂停。成功投料后收起自己的工位，不能误关别处新开的面板。
    if (r?.ok && (cmd==='artisan:load'||cmd==='artisan:seal') && view && g.ui?._orchard===view &&
        g.ui.currentModal==='orchard' && view.x===x && view.y===y) g.ui.closeModal?.();
    const result=finish(g,x,y,r);
    after?.(result);
    return result;
  };
  const res=dispatchNetCommand(g,cmd,{tx:x,ty:y,...args},{onAck});
  if (!res.pending) return onAck(res);
  return res;
}

// 查看工位不消耗快捷栏物品，只有主动投料才扣除。
export function interact(g,t,x=t?.x,y=t?.y) {
  const tile=Works.machineAt(g.worlds?.surface,x,y);
  if (!tile || g.activeLayer!=='surface') return {ok:false,reason:'invalid_machine'};
  const b=tile.building;
  const line=Works.lineOf(g,tile);
  const active=g.getActiveSlot?.();
  if (g.ui?.openModal) {
    g.ui._orchard={x,y,id:b.id,pinned:!!(line?.plan||b.artisan),bin:line?.plan?.bin||'', selected:line?.plan?.input || b.artisan?.inputId || held(g) || active?.id,
      mix:line?.plan?.mix || b.artisan?.duration===Works.CROSS_TIME, target:line?.plan?.target ?? 4, keep:line?.plan?.keep ?? 2};
    g.ui.openModal('orchard',null,{bypassLock:true});
  }
  return {ok:true,action:'status',status:getArtisanMachineStatus(g,x,y)};
}

const style=`
#modalBackdrop .scroll-shell:has(.ow-pane){width:min(820px,96vw);height:auto}
#modalBackdrop .scroll-shell:has(.ow-pane) :is(#scrollFolderTabs,.modal-codex-btn){display:none}
#modalWindow:has(.ow-pane){height:auto;max-height:89vh}
#modalBody:has(> .ow-pane){padding:0;overflow:auto;min-height:0}
.ow-pane{--muted:#bed2dc;--jade:#86e4c1;--gold:#f7d394;--line:#d3ae6238;color:var(--muted);font-size:13px;line-height:1.5;container-type:inline-size}
.ow-pane *{box-sizing:border-box}
.ow-pane b{color:var(--gold)}
.ow-pane summary{color:var(--jade);cursor:pointer;padding:6px 0}
.ow-pane .ow-options[open] summary{padding-bottom:9px}
.ow-pane .ow-filter{display:flex;align-items:center;justify-content:space-between;gap:8px}
.ow-pane .ow-filter button{font-size:12px;min-height:28px}
.ow-pane .ow-forecast[hidden]{display:none}
.ow-pane h3{font-size:17px;line-height:1.4;margin:0;color:var(--gold)}
.ow-pane small{font-size:12px;display:block}
.ow-pane button{cursor:pointer;line-height:1.4;height:auto;min-height:34px}
.ow-pane select{border:1px solid #a2c7b276;background:#102335;color:#e6f3f3;padding:4px;min-height:32px}
.ow-pane button:disabled{cursor:default;opacity:.56}
.ow-pane :focus-visible{outline:2px solid var(--gold);outline-offset:2px}
.ow-pane img{image-rendering:pixelated;object-fit:contain;width:40px;height:40px;flex:none;user-select:none}
.ow-pane img.ow-machine{width:78px;height:78px}
.ow-pane img.ow-item{width:56px;height:56px}
.ow-pane .ow-hero{display:flex;align-items:center;gap:14px;padding:10px 14px;background:linear-gradient(120deg,#203b40,#112638);border-bottom:1px solid var(--line)}
.ow-pane .ow-flow.ow-chain{display:grid;grid-template-columns:1fr auto 1fr auto 1fr;align-items:center;gap:3px;padding:8px 4px}
.ow-pane .ow-chain .ow-time{white-space:normal;max-width:52px;text-align:center;color:#a6d6bf}
.ow-pane .ow-chain .ow-good{min-width:0;font-size:12px}
.ow-pane .ow-chain .ow-item{width:42px;height:42px}
.ow-pane .ow-hero .ow-seal{border-color:#79bb9d;color:#b3edc7}
@media(max-width:740px){.ow-pane .ow-hero{flex-wrap:wrap}.ow-pane .ow-hero .ow-copy{flex:1 0 60%}}
.ow-pane .ow-copy{min-width:0;flex:1}
.ow-pane .ow-meter{height:6px;background:#081820;margin:6px 0 4px;overflow:hidden}
.ow-pane .ow-meter i{display:block;background:linear-gradient(90deg,#499e93,#aaeec9);height:100%}
.ow-pane .ow-green{color:var(--jade)}
.ow-pane .ow-warn{color:#ffb49d}
.ow-pane .ow-panes{display:grid;grid-template-columns:1.05fr 1fr;gap:14px;padding:12px;background:#101b2b}
.ow-pane .ow-panes>div{min-width:0}
.ow-pane .ow-switch{display:flex;gap:8px;flex-wrap:wrap;align-items:center}
.ow-pane .ow-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(68px,1fr));gap:5px;max-height:248px;overflow-y:auto;padding:6px 3px}
.ow-pane .ow-material{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:1px;padding:4px;border:1px solid transparent;background:#193047;color:var(--muted);font-size:12px}
.ow-pane .ow-material img{width:32px;height:32px}
.ow-pane .ow-material:hover,.ow-pane .ow-material[aria-pressed=true]{border-color:var(--gold);background:#314248;color:white}
.ow-pane .ow-options{padding:8px 0;border-top:1px solid var(--line);margin-top:8px}
.ow-pane .ow-options label{display:inline-flex;align-items:center;gap:5px;flex-wrap:wrap}
.ow-pane .ow-flow{display:flex;align-items:center;justify-content:space-around;gap:8px;padding:5px 0}
.ow-pane .ow-good{max-width:120px;display:flex;flex-direction:column;align-items:center;text-align:center}
.ow-pane .ow-time{display:flex;flex-direction:column;align-items:center;gap:3px;min-width:64px}
.ow-pane .ow-time:after{display:block;content:'';background:var(--jade);width:100%;height:8px;clip-path:polygon(0 37%,76% 37%,76% 0,100% 50%,76% 100%,76% 63%,0 63%)}
.ow-pane .ow-bees{padding:6px 0;display:flex;gap:10px;align-items:center;flex-wrap:wrap}
.ow-pane .ow-stock{display:flex;align-items:center;gap:10px;justify-content:space-between;flex-wrap:wrap;background:#122334;border-top:1px solid var(--line);padding:8px 13px}
.ow-pane .ow-forecast{display:flex;align-items:center;gap:10px;flex-wrap:wrap;padding:12px 18px;background:linear-gradient(90deg,#111b28,#18313d);border-top:1px solid var(--line)}
.ow-pane .ow-forecast>div{display:flex;align-items:center;gap:9px;flex:1;min-width:100px}
.ow-pane .ow-forecast img{width:40px;height:40px}
.ow-pane .ow-forecast span{font-size:12px}
.ow-pane .ow-forecast strong{display:block;font-size:15px;color:var(--jade)}
@media(max-height:705px){.ow-pane .ow-forecast{padding:6px 12px}.ow-pane .ow-forecast img,.ow-pane .ow-forecast span>small{display:none}
.ow-pane .ow-forecast strong{font-size:12px}.ow-pane img.ow-machine{height:64px;width:64px}.ow-pane .ow-grid{max-height:192px}}
@container(max-width:690px){.ow-pane .ow-panes{grid-template-columns:1fr;gap:8px;padding:9px}.ow-pane .ow-grid{max-height:176px}
.ow-pane .ow-hero{flex-wrap:wrap;gap:9px;padding:8px}.ow-pane img.ow-machine{height:58px;width:58px}.ow-pane .ow-hero .ow-copy{min-width:150px}}
`;
function el(p,tag,cls,text) {
  const node=document.createElement(tag);
  if (cls) node.className=cls;
  if (text) node.textContent=text;
  p.append(node);
  return node;
}
function button(parent,cls,text,run,disabled=false) {
  const node=el(parent,'button',cls,text);
  node.type='button';
  node.disabled=disabled;
  node.addEventListener('click',()=>{
    if (node.disabled) return;
    const result=run();
    if (result?.pending) {node.disabled=true;node.textContent='正在核对';}
  });
  return node;
}
function pic(g,p,id,cls='') {
  const bank=g.sprites;
  const url=bank?.buildings?.[id]?.toDataURL?.()||bank?.getItemDataUrl?.(id);
  if (!url) return;
  const img=el(p,'img',cls);
  img.alt='';img.draggable=false;img.src=url;
}
function select(p,state,key,title,choices) {
  const label=el(p,'label','',title);
  const list=el(label,'select');
  for (const value of choices) {
    const option=el(list,'option','',String(value));
    option.value=String(value);
    option.selected=value===state[key];
  }
  list.addEventListener('change',()=>{state[key]=Number(list.value);});
}
const carried=(g,id)=>g.coreOverhaul ? Math.min(fmt(g.coreOverhaul.pocket[id]),fmt(g.inv[id])) : fmt(g.inv[id]);
const uses={
  star_blueberry:'蓝莓果胶吸水，施在旱地减缓蒸发。',
  purple_eggplant:'茄粕沤成速生肥，催芽抢收以免误季。',
  frost_plum:'梅渣制成优质肥，能抵消一次缺水降级。冬天别把花全摘光，蜂群也靠它越冬。',
};
const seasons={spring:'春',summer:'夏',autumn:'秋',winter:'冬'};
const icons={camp:'宗门本营',storage_chest:'储物箱',grand_warehouse:'大仓库',warehouse_grand:'大仓库',drone_hub:'无人机港'};
function currentOffer(g,id,state) {
  const all=Object.keys(ITEMS).filter(k=>Works.resolveArtisanRecipe(id,k));
  const count=k=>carried(g,k)+storedUnits(g,k);
  const rank=k=>carried(g,k)>0?2:count(k)>0?1:0;
  all.sort((a,b)=>rank(b)-rank(a));
  const available=all.filter(k=>count(k)>0);
  const choices=state.showAll?all:available.length?available:all.slice(0,3);
  if (!choices.includes(state.selected)) {
    if (all.includes(state.selected) && (state.pinned || state.showAll)) choices.unshift(state.selected);
    else state.selected=choices[0];
  }
  if (state.mix && !Works.resolveArtisanRecipe(id,state.selected,true)) state.mix=false;
  return choices;
}
function showRecipe(g,ui,stage,controls,t,state,active) {
  const id=t.building.id;
  const all=currentOffer(g,id,state), item=state.selected;
  const hybrid=Works.resolveArtisanRecipe(id,item,true);
  const recipe=Works.resolveArtisanRecipe(id,item,state.mix);
  const output=recipe.outputId;
  const refresh=(key,mix)=>{
    state.selected=key;state.mix=mix;
    ui.renderModal();
    const btn=document.querySelector('.ow-material[aria-pressed="true"]');
    if (btn) btn.focus({preventScroll:true});
    const grid=btn?.parentElement;
    if (grid && grid.scrollHeight>grid.clientHeight) {
      const r=btn.getBoundingClientRect(), box=grid.getBoundingClientRect();
      if (r.bottom>box.bottom) grid.scrollTop+=r.bottom-box.bottom+4;
    }
  };
  const filter=el(stage,'div','ow-filter');
  const available=all.some(k=>carried(g,k)+storedUnits(g,k)>0);
  el(filter,'b','',state.showAll?'全部原料':available?'现有原料':'试试这些原料');
  button(filter,'btn-secondary',state.showAll?'收起':'全部配方',()=>{
    state.showAll=!state.showAll;
    ui.renderModal();
  });
  const grid=el(stage,'div','ow-grid');
  for (const k of all) {
    const btn=button(grid,'ow-material','',()=>refresh(k,false));
    btn.setAttribute('aria-pressed',String(item===k));
    const p=carried(g,k),w=storedUnits(g,k);
    pic(g,btn,k);
    el(btn,'span','',name(k));
    el(btn,'small',p?'ow-green':'',p?'随身 '+p:w?'仓中 '+w:'未备');
    btn.title=name(k)+' 可制 '+name(Works.resolveArtisanRecipe(id,k).outputId);
  }
  if (id==='seed_extractor') el(stage,'small','','借花育种 · 太古仙果、虚空星果、七彩晶果');
  else el(stage,'small','',BUILDINGS[id].desc);
  if (hybrid) {
    const modes=el(controls,'div','ow-switch');
    for(const [mix,title] of [[false,'原种'],[true,'借花育种']]) {
      const btn=button(modes,mix===state.mix?'btn-primary btn-gold':'btn-secondary',title,()=>refresh(item,mix));
      btn.setAttribute('aria-pressed',String(mix===state.mix));
    }
  }
  const flow=el(controls,'div','ow-flow');
  const src=el(flow,'div','ow-good');
  pic(g,src,item,'ow-item');
  el(src,'b','',name(item)+' ×1');
  const secs=artisanSeconds(g.worlds.surface,id,t.x,t.y,recipe.duration);
  el(flow,'small','ow-time',secs+' 秒');
  const dest=el(flow,'div','ow-good');
  pic(g,dest,output,'ow-item');
  el(dest,'b','',name(output)+' ×'+recipe.outputCount);
  const age=Works.resolveArtisanRecipe(id,output);
  if (age?.outputId==='artisan_aged_wine' && id==='artisan_keg') {
    el(flow,'small','ow-time','再封坛 '+artisanSeconds(g.worlds.surface,id,t.x,t.y,age.duration)+' 秒');
    const aged=el(flow,'div','ow-good');
    pic(g,aged,age.outputId,'ow-item');
    el(aged,'b','',name(age.outputId));
    aged.title=ITEMS[age.outputId].desc;
    flow.classList.add('ow-chain');
  }
  const flowering=!recipe.flower || Works.blossoms(g.worlds.surface,t).has(recipe.flower);
  if (recipe.flower) {
    const box=el(controls,'div','ow-bees');
    pic(g,box,recipe.flower);
    el(box,'small',flowering?'ow-green':'ow-warn',(flowering?'可授粉':'尚缺花粉')+' · 五格内的'+name(recipe.flower)+'长至一半后可用，取粉不摘花。');
  } else {
    const origin=CROPS[item];
    const note=id==='artisan_press' && uses[item] || !carried(g,item) && !storedUnits(g,item) && origin &&
      (origin.seasons.map(k=>seasons[k]).join('、')+'季种植 · '+cropBaseline(item).seconds+' 秒初熟') || ITEMS[output]?.desc;
    el(controls,'small','',note);
  }
  const direct=el(controls,'div','ow-options ow-switch');
  const hand=carried(g,item);
  if (!active) {
    button(direct,'btn-primary btn-gold','投一份'+name(item),()=>request(g,t,'artisan:load',{inputItemId:item,mix:state.mix}),!hand||!flowering);
    el(direct,'small','',hand?'也可在背包举起，右键投料':storedUnits(g,item)?'请先从仓里装袋':'行囊内没有'+name(item));
  }
  return output;
}
function passive(g,t,stage,controls) {
  const hive=t.building.id==='bee_house';
  const flowers=hive && Works.pollen(g,t);
  const output=flowers?.item||'battery';
  el(stage,'b','',hive?'蜂场花期':'雷雨蓄电');
  const examples=el(stage,'div','ow-bees');
  if (hive) {
    for (const id of ARTISAN_MACHINE_RULES.bee_house.flowerCropIds) {
      const item=el(examples,'div','ow-good');
      pic(g,item,id);
      el(item,'small',flowers.kinds.has(id)?'ow-green':'',name(id));
    }
    el(stage,'small','','五格内的植株长至一半开花。两种同时开花得银星蜜，三种得金星蜜。');
    if (!flowers.active) el(stage,'small','ow-warn','冬季休眠，保留开花的冬梅可恢复采蜜。');
  } else {
    pic(g,examples,'battery','ow-item');
    el(examples,'span','',BUILDINGS.lightning_collector.desc);
  }
  const flow=el(controls,'div','ow-flow');
  pic(g,flow,output,'ow-item');
  el(flow,'span','ow-green',name(output)+' · '+ARTISAN_MACHINE_RULES[t.building.id].cycleSec+' 秒');
  return output;
}

export function renderOrchard(ui,body) {
  const g=ui.game, state=ui._orchard;
  const t=Works.machineAt(g.worlds?.surface,state?.x,state?.y);
  if (!t || state.id!==t.building.id) {body.textContent=messages.invalid_machine;return;}
  const id=t.building.id,job=t.building.artisan;
  const line=Works.lineOf(g,t), plan=line?.plan, host=hasSimulationAuthority(g);
  const nodes=Works.supply(g), linked=Works.connection(g,t,nodes), status=getArtisanMachineStatus(g,t.x,t.y);
  const rule=ARTISAN_MACHINE_RULES[id];
  const section=el(body,'div','ow-pane');
  el(section,'style','',style);
  const hero=el(section,'div','ow-hero');
  pic(g,hero,id,'ow-machine');
  const header=el(hero,'div','ow-copy');
  el(header,'h3','',BUILDINGS[id].name+' · '+status.label);
  const meter=el(header,'div','ow-meter');
  const percent=Math.round(status.progress*100);
  el(meter,'i').style.width=percent+'%';
  meter.setAttribute('role','progressbar');
  meter.setAttribute('aria-label','加工进度');
  meter.setAttribute('aria-valuenow',String(percent));
  const route=plan ? (plan.input?name(plan.input)+' · ':'')+'补至 '+plan.target+' · '+Works.orderStatus(g,t,nodes) : rule.passive?'自行运转':'手工作业';
  el(header,'small','',status.rate>1 ? '曲香酒坊 · 酿造与陈化 +25% · '+route : route);
  if (job) {
    pic(g,hero,job.outputId);
    const can=Works.canClaim(g,t,g.multiplayer?.playerId,!host);
    if (job.ready && plan?.bin) el(hero,'small','ow-green','成品待送 · 停续单可手取');
    else if (job.ready && can) {
      const args={expect:job.outputId};
      const next=caskChoice(g,t,g.multiplayer?.playerId,!host);
      if (next) {
        const cask=button(hero,'btn-secondary ow-seal','封坛 '+next.seconds+' 秒',()=>request(g,t,'artisan:seal',args));
        cask.title='保留这份'+name(next.inputId)+'继续陈化，不占行囊。出坛后可饮用，抵挡一次致命战击。';
      }
      button(hero,'btn-primary btn-gold',line?.toStore?'成品入仓':'收进行囊',()=>request(g,t,'artisan:collect',args));
      if (linked && host && !line?.toStore) button(hero,'btn-secondary','收入仓库',()=>request(g,t,'artisan:collect',{...args,toStore:true}));
    } else el(hero,'small',can?'ow-green':'ow-warn',can? status.outputName+' · '+Math.ceil(status.remainingSec)+' 秒':messages.reserved);
  }
  const panes=el(section,'div','ow-panes');
  const stage=el(panes,'div'), controls=el(panes,'div');
  const out=rule.passive ? passive(g,t,stage,controls) : showRecipe(g,ui,stage,controls,t,state,!!job||!!plan);
  if (!host) {
    el(controls,'small','','手投成品留给投料人，仓库由房主调度。');
    return;
  }
  const links=rule.passive?[]:Freight.routes(g,t,nodes);
  if (!plan && !rule.passive && !links.length) {
    el(controls,'small','ow-options','以后在通电机港十二格内放工位和原木箱，就能让无人机接手。');
    return;
  }
  const options=el(controls,'details','ow-options');
  const legacy=plan && !plan.bin;
  el(options,'summary','',rule.passive?'自动收取':plan?'管理排单':'让无人机接手');
  options.open=state.expanded??!!plan;
  options.addEventListener('toggle',()=>{state.expanded=options.open;});
  {
    el(options,'b','','自仓补货 · '+name(out)+'现存 '+storedUnits(g,out)+' 份');
    const selects=el(options,'div','ow-switch');
    if (!rule.passive) select(selects,state,'keep','原料留足',Works.RESERVES);
    select(selects,state,'target','成品补至',Works.PICKS);
    const rev=g.orchardWorks?.rev||0;
    const req=()=>request(g,t,'orchard:plan',{rev,id,input:rule.passive?'':state.selected,mix:!!state.mix,
      keep:state.keep,target:state.target,bin:state.bin||''});
    const busy=!!job?.inputId && !line?.toStore;
    const send=button(selects,'btn-primary btn-gold',plan?'更改排单':'自动补货',req,busy);
    if (plan) button(selects,'btn-secondary','停续单',()=>request(g,t,'orchard:plan',{rev,id,stop:true}));
    if (busy) el(options,'small','ow-warn','手投的原料还在设备里，取货后才能改为自动加工。');
    if (!rule.passive) {
      const label=el(options,'label','','送货');
      const select=el(label,'select');
      select.setAttribute('aria-label','送货路线');
      if (legacy) el(select,'option','','沿用旧排单').value='';
      for (const link of links) {
        const item=Freight.binAt(g,link.box);
        const key=Freight.keyOf(link.box);
        const opt=el(select,'option','','机运至 '+key+' · '+(item?name(item):'空箱'));
        opt.value=key;
        opt.disabled=!!item && item!==out;
      }
      if (state.bin && !links.some(r=>Freight.keyOf(r.box)===state.bin)) {
        const lost=el(select,'option','','机运至 '+state.bin+' · 断线');
        lost.value=state.bin;lost.disabled=true;
      }
      if (state.bin || legacy) select.value=state.bin||'';
      const desc=el(options,'small');
      const explain=()=>{
        state.bin=select.value;
        const link=links.find(r=>Freight.keyOf(r.box)===state.bin);
        const invalid=!select.selectedOptions.length || select.selectedOptions[0].disabled;
        send.disabled=busy||invalid;
        send.textContent=state.bin?'机运补货':plan?'更改排单':'自动补货';
        desc.className=invalid?'ow-warn':state.bin?'ow-green':'';
        desc.textContent=invalid?'请检查供电、货签或换箱，原排单不会自动改为直送。':link?
          (link.from===link.hub?'机港仓口':'仓 '+Freight.keyOf(link.from))+' → '+BUILDINGS[id].name+' → 成品筐 '+state.bin+'。到筐才入仓，右键取一份。':
          '旧排单继续直接入仓。停单后，新增的自动投料改由无人机负责。';
      };
      select.addEventListener('change',explain);
      explain();
    } else el(options,'small','','成品收入宗门仓。停单后，当前批次仍可手取。');
  }
  if (!rule.passive) {
    const forecast=el(section,'div','ow-forecast');
    forecast.setAttribute('aria-live','polite');
    forecast.hidden=!options.open;
    options.addEventListener('toggle',()=>{forecast.hidden=!options.open;});
    const redraw=()=>{
      const f=Works.forecastOrder(g,t,state.selected,state.mix,state.target,state.keep);
      if (!f) return;
      forecast.replaceChildren();
      const metric=(key,title,value)=>{
        const box=el(forecast,'div');
        if (key) pic(g,box,key);
        const text=el(box,'span');
        el(text,'small','',title);
        el(text,'strong','',value);
      };
      metric(state.selected,'预计仓内余料','剩 '+f.left+' 份 · 留 '+f.floor);
      metric(id,'还需 '+f.required+' 批',!f.linked?'待接仓':!f.pollinated?'待授粉':'可做 '+f.batches+' 批');
      metric(f.output,'本轮另有 '+f.pending+' 件在途','再产 '+f.count+' 件');
      metric('', state.bin?'加工时间（不含机运）':'顺利交货所需时间', f.seconds?'约 '+f.seconds+' 秒':
        !f.required?'按整批已备足':!f.linked?'待接仓':!f.pollinated?'待授粉':'待补料');
    };
    redraw();
    options.addEventListener('change',redraw);
  }
  if (!state.bin) el(options,'small',linked?'ow-green':'ow-warn',linked?'已接'+icons[linked.id]+' · 仓库余量 '+storageRoom(g)+' 件':'尚未接仓');
}
