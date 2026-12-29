// 城邦两户的面摊。只展示账簿和发出请求，所有收付都交由同一条权威命令。
import { ITEMS, TILE_SIZE } from './config.js';
import { getCharacterPortraitDataUrl } from './characterAppearance.js';
import {
  TOWN_STALLS, townLedger, townShopSign, servicePayload, submitService, preview, slotOf, carried, reasonLabel,
} from './townFavors.js';

const itemName = id => ITEMS[id]?.name || '货物';
const neighbor = (g,id,i) => g.townNpcs?.find(n=>n.townId===id && slotOf(n)===i);
const family = n => n?.name?.split('·').pop() || '街坊';
const itemLabel = o => itemName(o.item) + (o.qty>1?' ×'+o.qty:'');
const day = g => Math.max(1,g.day||1);
function state(g,row,shop,i) {
  if (row.booked?.slot===i) return row.ready ? '合做已备齐' : row.readyLabel+'交货';
  if (row.sold[i]===day(g)) return '明日补货';
  return row.sold[i] ? '老相识' : '尚未做过买卖';
}
function route(g,npc) {
  const place=TOWN_STALLS[npc.townId][slotOf(npc)].place;
  g.ui?.closeModal?.();
  g.panCameraToTile?.(npc.counter?.tx ?? Math.floor(npc.x/TILE_SIZE),npc.counter?.ty ?? Math.floor(npc.y/TILE_SIZE),place+' · '+family(npc));
}
export function talk(g,npc,greeting) {
  const pair=TOWN_STALLS[npc.townId], row=townLedger(g,npc.townId);
  const choices=[], slot=slotOf(npc);
  let text=greeting;
  if (row && npc.isGuard) {
    const threat=(g.enemies?.surface||[]).filter(e=>e?.hp>0 && Math.hypot(npc.x-e.x,npc.y-e.y)<18*TILE_SIZE)
      .sort((a,b)=>Math.hypot(npc.x-a.x,npc.y-a.y)-Math.hypot(npc.x-b.x,npc.y-b.y))[0];
    if (threat) {
      text='小心，有敌情！离这里才'+Math.ceil(Math.hypot(npc.x-threat.x,npc.y-threat.y)/TILE_SIZE)+'格。';
      choices.push({label:'查看敌情',onClick:()=>g.panCameraToTile?.(Math.floor(threat.x/TILE_SIZE),Math.floor(threat.y/TILE_SIZE),'守卫示警')});
    }
    for (const [i,shop] of pair.entries()) {
      const n=neighbor(g,npc.townId,i);
      if (n) choices.push({label:shop.place+' · '+state(g,row,shop,i), onClick:()=>route(g,n)});
    }
  } else if (row && slot>=0) {
    const here=pair[slot], mate=neighbor(g,npc.townId,1-slot), booked=row.booked?.slot===slot;
    if (booked) text=row.ready
      ? '来得巧，'+itemLabel(here.joint)+'已经备齐。带来的原料我先替你过过秤？'
      : '你约的'+itemName(here.joint)+'还差些火候，'+row.readyLabel+'再来。';
    else if (row.sold[slot]===day(g)) text=mate && !row.familiar
      ? '我这份今天已给你了。再去找'+family(mate)+'做笔买卖，我们就能一起给你赶制'+itemName(here.joint)+'。'
      : '现货明天再补，今儿咱们看看能合做些什么。';
    choices.push({label:(booked?'查合做单 · ':'看货 · ')+itemLabel(booked ? here.joint : here.quick),
      onClick:()=>g.ui?.openTownServiceModal?.(npc)});
    if (mate) choices.push({label:'找'+family(mate)+' · '+pair[1-slot].place,onClick:()=>route(g,mate)});
  }
  choices.push({label:'告辞',style:'ghost'});
  return {text,choices,instantChoices:true};
}

// 交易页只取原生像素物件，标题、计数和按钮独立排版，键盘焦点不落入装饰图。
const style = `
.tfp{--gold:#f5d18a;--ink:#cbdde6;--jade:#8ee7cd;--warn:#ffb597;--rule:#b693573d;container-type:inline-size;font-size:13px;color:var(--ink);line-height:1.55}
.tfp *{box-sizing:border-box}
.tfp img{display:block;image-rendering:pixelated;object-fit:contain;flex:none;width:36px;height:36px;user-select:none}
.tfp b,.tfp strong{color:var(--gold)}
.tfp small{display:block;font-size:12px;color:var(--ink)}
.tfp button:not(.btn-primary){color:inherit;font:inherit;cursor:pointer;background:transparent;border:none;text-align:left}
.tfp button:focus-visible{outline:2px solid var(--gold);outline-offset:2px}
.tfp .tf-links{display:flex;flex-wrap:wrap;gap:6px}
.tfp .tf-link{flex:1 0 min(100%,235px);display:flex;align-items:center;gap:9px;padding:6px 12px;border-bottom:1px solid var(--rule)!important;background:linear-gradient(90deg,#122637dd,#132a3670)!important}
.tfp .tf-link:hover{background:#284356!important}
.tfp .tf-link div{flex:1;min-width:0}
.tfp .tf-link b{font-size:13px}
.tfp .tf-portrait{width:46px;height:46px;border-radius:50%;background:radial-gradient(#b09458aa,#112134 72%);border:1px solid var(--rule)}
.tfp .tf-hero{display:flex;align-items:center;gap:15px;padding:8px 16px;background:radial-gradient(ellipse at 14% 40%,#354640,#122734 55%,#111e2d);border-bottom:1px solid var(--rule)}
.tfp .tf-hero .tf-portrait{width:78px;height:78px;border-color:#d1ae67b3}
.tfp .tf-hero div{flex:1}
.tfp .tf-hero b{font-size:18px;letter-spacing:1px}
.tfp .tf-hero small{margin-top:5px}
.tfp .tf-green,.tfp .tf-hero strong{color:var(--jade)}
.tfp .tf-hero button{padding:6px 10px;color:var(--gold);border-bottom:1px solid var(--rule)}
.tfp .tf-hero button:hover{background:#0e1726}
.tfp .tf-hero .tf-route{display:flex;align-items:center;gap:6px;min-height:48px;color:var(--gold);font-size:13px}
.tfp .tf-sign{position:relative;flex:none;width:36px;height:48px;display:inline-block}
.tfp .tf-sign img:first-child{width:36px;height:48px}
.tfp .tf-sign img+img{position:absolute;left:6px;top:10px;width:24px;height:24px}
.tfp .tf-sold img+img{opacity:.45}
.tfp .tf-catalog{display:flex;flex-direction:column;background:linear-gradient(135deg,#0b1926,#121d2d);padding:0 18px}
.tfp .tf-row{display:grid;grid-template-columns:minmax(128px,1fr) minmax(242px,2.4fr) minmax(152px,1fr);gap:13px;align-items:center;padding:11px 0;border-bottom:1px solid var(--rule)}
.tfp .tf-ware img{width:64px;height:64px;filter:drop-shadow(0 5px 3px #0006)}
.tfp .tf-ware{display:flex;flex-direction:column;align-items:center;text-align:center;min-width:0}
.tfp .tf-ware b{font-size:14px}
.tfp .tf-ingredients{display:flex;align-items:start;flex-wrap:wrap;gap:6px;padding:6px 0}
.tfp .tf-cost{flex:0 1 21%;min-width:64px;display:flex;flex-direction:column;align-items:center;text-align:center}
.tfp .tf-cost b{font-size:12px;font-variant-numeric:tabular-nums}
.tfp .tf-insufficient b{color:var(--warn)}
.tfp .tf-cost small{font-size:11px}
.tfp .tf-action{display:flex;flex-direction:column;gap:6px;text-align:center}
.tfp .tf-action button{width:100%;min-height:38px;height:auto;line-height:1.4;padding:6px;white-space:normal}
.tfp .tf-action .tf-reason{color:var(--warn)}
.tfp .tf-note{padding:7px 0;display:flex;flex-wrap:wrap;justify-content:space-between;gap:6px}
@container(max-width:648px){
.tfp .tf-row{grid-template-columns:110px minmax(0,1fr);gap:8px;padding:12px 0}
.tfp .tf-action{grid-column:1/-1;align-items:center}
.tfp .tf-action button{max-width:320px}
.tfp .tf-catalog{padding:0 10px}
.tfp .tf-hero{flex-wrap:wrap;gap:9px;padding:10px}
.tfp .tf-hero .tf-portrait{height:66px;width:66px}
.tfp .tf-hero b{font-size:15px}
.tfp .tf-hero div{min-width:145px}
.tfp .tf-cost{min-width:58px;flex:1 0 24%}
}
@container(max-width:330px){.tfp .tf-row{grid-template-columns:88px minmax(0,1fr)}}
`;
function el(parent,tag,cls,text) {
  const node=document.createElement(tag);
  if (cls) node.className=cls;
  if (text) node.textContent=text;
  if (tag==='button') node.type='button';
  parent.appendChild(node);
  return node;
}
function root(body) {
  const shell=el(body,'section','tfp');
  shell.setAttribute('aria-label','街坊手艺与合做单');
  el(shell,'style','',style);
  return shell;
}
function image(parent,url,portrait=false) {
  if (!url) return;
  const img=el(parent,'img',portrait?'tf-portrait':'');
  img.alt='';
  img.draggable=false;
  img.src=url;
}
const face=n=>getCharacterPortraitDataUrl(n,{dir:'south'});
function hangingSign(g,parent,n,row,pxUrl) {
  const sign=townShopSign(g,n,row);
  if (!sign) return;
  const offer=pxUrl(g,sign.offer.item), frame=g.sprites?.getItemDataUrl?.(sign.frame);
  if (!frame || !offer) return image(parent,offer);
  const badge=el(parent,'span','tf-sign tf-'+sign.state);
  badge.setAttribute('role','img');
  badge.title=itemLabel(sign.offer)+' · '+sign.status;
  badge.setAttribute('aria-label',badge.title);
  image(badge,frame);
  image(badge,offer);
}
function link(g,bar,n,row,pxUrl) {
  const i=slotOf(n), shop=TOWN_STALLS[n.townId][i];
  const btn=el(bar,'button','tf-link');
  const active=row.booked?.slot===i;
  image(btn,face(n),true);
  const copy=el(btn,'div');
  el(copy,'b','',family(n)+' · '+shop.place);
  el(copy,'small',active && row.ready?'tf-green':'',state(g,row,shop,i)+' · 指路');
  btn.title='查看'+shop.place+'的所在位置';
  btn.addEventListener('click',()=>route(g,n));
  hangingSign(g,btn,n,row,pxUrl);
}
export function appendTownSummary(ui,body,npc,pxUrl) {
  const g=ui.game,id=npc.townId, row=townLedger(g,id);
  if (!row) return;
  const bar=el(root(body),'div','tf-links');
  for (const i of [0,1]) {
    const n=neighbor(g,id,i);
    if (n) link(g,bar,n,row,pxUrl);
  }
}

const uses={
  artisan_flower_honey:'可拿去古井酒坊合酿，也能配温脉灵膏。', fert_quality:'用在播种前，争取更好的收成。',
  spirit_wine:'带给酒博士，和百花蜜一同封坛。', artisan_aged_wine:'整坛出货，或留给宗门修炼。',
  steel_bearing:'能修机甲，也能送到赤炎港装货舱。', mech_repair_kit:'出征时带上一包，急救回血，清除尸毒。',
  mechanism_gear:'可在炉边机铺合制灵驱电机。', servo_motor:'送到赤炎港验货台，换装灵石引擎。',
  pill_qi:'随身调息，或留下做筑基灵丹的药引。', pill_foundation:'破境前服用，增长修为并恢复气血。',
  artisan_green_tea:'配上百花蜜，可托茶灶合制温脉灵膏。', meridian_salve:'冬日出发前备好，能舒缓冻伤和灵脉灼伤。',
  tranq_dart:'捕驯野兽用。也能交猎户备下祭角。', boss_summon_frost:'在野外吹响祭角，挑战独眼妖王。',
  artisan_cloth:'交回织坊裁成远行止血灵绷。', hemostatic_bandage:'出征前分装入袋，留作止血急救。',
  circuit_board:'在外港船台组装载具的储物工坊舱。', veh_cargo:'安装在地面载具上，整车运货。',
  power_cell:'带上铁炉堡的电机，一同换装驱动引擎。', veh_engine:'可用来组装地面载具。',
};
function goodsRow(g,catalog,npc,shop,row,quick,pxUrl) {
  const i=slotOf(npc), active=row.booked?.slot===i;
  const action=quick?'quick':active?'collect':'reserve';
  const offer=quick ? shop.quick : shop.joint;
  const line=el(catalog,'section','tf-row');
  const ware=el(line,'div','tf-ware');
  el(ware,'small','',quick?'现货 · 每日一份':'合做 · '+shop.hours+' 小时');
  image(ware,pxUrl(g,offer.item));
  el(ware,'b','',itemLabel(offer));
  const middle=el(line,'div');
  el(middle,'small','tf-green',uses[offer.item] || ITEMS[offer.item]?.desc);
  const ingredients=el(middle,'div','tf-ingredients');
  for (const [id,qty] of Object.entries(offer.cost)) {
    const have=carried(g,id);
    const slot=el(ingredients,'div','tf-cost'+(have<qty?' tf-insufficient':''));
    image(slot,pxUrl(g,id));
    el(slot,'small','',itemName(id));
    el(slot,'b',have>=qty?'tf-green':'',have+' / '+qty);
    slot.title=itemName(id)+' · 随身 '+have+' · 需要 '+qty+'\n'+(ITEMS[id]?.desc||'');
  }
  const side=el(line,'div','tf-action');
  const can=preview(g,npc,action);
  const other=row.booked && !active;
  const status=quick?'当面交货':active?(row.ready?'已备妥，凭料来取':row.readyLabel+'备妥'):
    other?TOWN_STALLS[npc.townId][row.booked.slot].place+'已接单':'取货时才扣原料';
  el(side,'small',active && row.ready?'tf-green':'',status);
  const label=quick?'当面换货':active?'交料取货':other?'改约这单':'约下合做';
  const btn=el(side,'button','btn-primary btn-gold',label);
  btn.disabled=!can.ok;
  if (!can.ok) el(side,'small','tf-reason',reasonLabel(can));
  const payload=servicePayload(g,npc,action);
  btn.addEventListener('click',()=>{
    if (btn.disabled) return;
    const r=submitService(g,payload);
    if (r.pending) { btn.disabled=true; btn.textContent='正在核账'; }
  });
  if (!quick) el(side,'small','', '引荐 · '+shop.skill);
}

export function renderTrade(ui,body,npc,pxUrl) {
  const g=ui.game, row=townLedger(g,npc.townId), i=slotOf(npc);
  if (!row || i<0) return;
  const shop=TOWN_STALLS[npc.townId][i];
  const other=neighbor(g,npc.townId,1-i);
  const shell=root(body);
  const hero=el(shell,'div','tf-hero');
  image(hero,face(npc),true);
  const title=el(hero,'div');
  el(title,'b','',shop.place+' · '+npc.name);
  el(title,'small','',row.trade ? '已托城主引荐'+row.trade.skill+'，招募价降至八五折。':
    row.familiar ? '两户都认得你了。取走合做成品，就能请城主引荐行家。' :
      '两户各做一次买卖，就能合做。取货后招募八五折，另有行家入宗。');
  el(title,'strong','',row.familiar?'两户熟客':row.sold[i]?'本户相识':'初来此户');
  if (npc.counter) {
    const dest=el(hero,'button','tf-route');
    hangingSign(g,dest,npc,row,pxUrl);
    el(dest,'span','','查看摊位');
    dest.addEventListener('click',()=>route(g,npc));
  }
  const catalog=el(shell,'div','tf-catalog');
  goodsRow(g,catalog,npc,shop,row,true,pxUrl);
  goodsRow(g,catalog,npc,shop,row,false,pxUrl);
  const note=el(catalog,'div','tf-note');
  el(note,'small','','只用随身原料，数量为已有 / 所需');
  el(note,'small','',g.multiplayer?.connected ? '全队共用档期，谁交料谁取货。':'两户每天共交一单，逾期一天可改约。');
  if (other) link(g,el(shell,'div','tf-links'),other,row,pxUrl);
}
