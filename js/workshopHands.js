import { artisanSeconds, caskChoice } from './artisanMachines.js';
// 手势只有选中态，不能持有第二份库存。读档、更换掌门或耗尽时自动放下。
import { BUILDINGS, ITEMS, TILE_SIZE } from './config.js';
import { getTile } from './world.js';
import { hasSimulationAuthority, dispatchNetCommand } from './coreRegistry.js';
import { isArtisanBuilding, machineAt, inReach, lineOf, resolveArtisanRecipe } from './orchardWorks.js';
import { binAt, binCount, isChest } from './workshopFreight.js';

const name=id=>ITEMS[id]?.name||'物料';
const carried=(g,id)=>Math.min(g.coreOverhaul?.pocket?.[id]||0,g.inv?.[id]||0);
const actors=new WeakMap();

export function held(g) {
  const h=g._workshopHand;
  if (!h) return null;
  if (actors.get(h)!==g.player || g.activeLayer!=='surface' || !carried(g,h.id)) {
    g._workshopHand=null;
    return null;
  }
  return h.id;
}

export function raise(g,id,quiet=false) {
  if (!g.player || g.activeLayer!=='surface' || !carried(g,id)) return false;
  if (g.buildSelection || g.activeZoneTool || g.activeOrderTool) g.clearBuildSelection?.();
  g._workshopHand={id};
  actors.set(g._workshopHand,g.player);
  if (!quiet) {
    g.ui?.closeModal?.();
    g.toast?.('举起'+name(id)+' · 右键投一份，Esc 放下','info');
  }
  return true;
}

// 只在背包打开时查一次身边五格；不为手势创建地块。
export function nearby(g) {
  const ids=new Set();
  if (g.activeLayer!=='surface' || !g.player || !g.worlds?.surface) return ids;
  const x=Math.floor(g.player.x/TILE_SIZE), y=Math.floor(g.player.y/TILE_SIZE);
  for (let j=y-5;j<=y+5;j++) for (let i=x-5;i<=x+5;i++) {
    const t=machineAt(g.worlds.surface,i,j);
    if (t && inReach(g,t)) ids.add(t.building.id);
  }
  return ids;
}

export function bindCell(g,ui,cell,id,ids) {
  const machine=Array.from(ids).find(k=>resolveArtisanRecipe(k,id));
  if (!machine) return;
  const recipe=resolveArtisanRecipe(machine,id);
  cell.dataset.lift=id;
  cell.title+='\n左键举起，右键投进'+BUILDINGS[machine].name+'制成'+name(recipe.outputId)+' · Shift 点击仅查看';
  // 留出双击归仓的时间；改选、拖动、关闭或换页时不迟发举起操作。
  let timer;
  const cancel=()=>clearTimeout(timer);
  for (const ev of ['dragstart','dblclick','pointerdown','blur']) cell.addEventListener(ev,cancel);
  cell.addEventListener('click',e=>{
    cancel();
    if (e.shiftKey || e.ctrlKey || e.detail!==1) return;
    const selection=ui._vcInvSelected;
    timer=setTimeout(()=>{
      if (ui.currentModal==='inventory' && cell.isConnected && ui._vcInvSelected===selection &&
          selection?.source==='pouch' && selection.id===id) raise(g,id);
    },270);
  });
}

function binAction(g,t,id,clear) {
  const tag=binAt(g,t),item=id||tag;
  if (!item) return false;
  if (!hasSimulationAuthority(g)) {
    g.toast?.('成品筐连着房主的仓库。你的手投成品可自取到随身袋。','info');
    return true;
  }
  const r=dispatchNetCommand(g,'orchard:bin',{tx:t.x,ty:t.y,item,deposit:!!id,clear});
  if (!r.ok) {
    const why={empty:'筐中已空',bin_busy:'先在工位停续单，再摘货签',wrong_bin:'这只筐只收'+name(tag)+'，Shift 右键可摘签',
      warehouse_full:'仓库已满，物品还在手上',out_of_range:'请走到箱子五格内',weight_full:'行囊负重已满',slots_full:'行囊格位已满'};
    g.toast?.(why[r.reason]||'暂时无法交接','warn');
    return true;
  }
  if (clear) g.toast?.('货签已摘，物品仍在宗门仓','info');
  else {
    if (!id) raise(g,item,true);
    else held(g);
    g.spawnFloat?.((t.x+.5)*TILE_SIZE,t.y*TILE_SIZE,(id?'入筐 ':'取出 ')+name(item)+' ×1','#afeacd');
    g.toast?.('成品筐 · '+name(item)+' · 仓存 '+binCount(g,t)+' 份','good');
  }
  g.audio?.play?.('click');
  g.ui?.renderHotbar?.();
  g.ui?.updateHud?.();
  return true;
}

export function rightClick(g,shift,request,inspect) {
  if (!g.hoverTile || g.activeLayer!=='surface' || !g.player || g.player.downed ||
      g.fishingMini?.active || g._getConfirmedGunnerSeat?.()) return false;
  const {tx,ty}=g.hoverTile;
  const t=getTile(g.worlds.surface,tx,ty,false), b=t?.building;
  if (!b || (!isChest(b) && !isArtisanBuilding(b.id))) return false;
  if (g._commandUnits?.().length) return false;
  const id=held(g);
  if (isChest(b)) return binAction(g,t,id,shift && !!binAt(g,t));
  if (!machineAt(g.worlds.surface,tx,ty)) return false;
  if (!inReach(g,t)) {
    // 点中真实工位就提示距离，不消耗灵气闪避到一堵墙上。
    const gap=Math.hypot(g.player.x/TILE_SIZE-tx-.5,g.player.y/TILE_SIZE-ty-.5);
    g.toast?.(BUILDINGS[b.id].name+' · 再靠近 '+Math.max(1,Math.ceil(gap-5))+' 格可操作','warn');
    return true;
  }
  if (shift || lineOf(g,t)?.plan) inspect(g,t,tx,ty,true);
  else if (b.artisan?.ready) {
    const h=g._workshopHand, actor=g.player;
    request(g,t,'artisan:collect',{expect:b.artisan.outputId},r=>{
      if (r?.ok && !r.toStore && actor===g.player && h===g._workshopHand) raise(g,r.itemId,true);
    });
  } else if (b.artisan?.inputId) {
    const j=b.artisan;
    g.toast?.(name(j.outputId)+'还需 '+Math.ceil(artisanSeconds(g.worlds.surface,b.id,tx,ty,j.duration-j.progress))+' 秒 · Shift 右键查看工位','info');
  } else if (id) {
    if (!resolveArtisanRecipe(b.id,id)) g.toast?.(BUILDINGS[b.id].name+'不收'+name(id)+' · Shift 右键看配方','warn');
    else request(g,t,'artisan:load',{inputItemId:id},()=>held(g));
  } else inspect(g,t,tx,ty,true);
  return true;
}

export function hoverHint(g,t) {
  if (!t?.building || g.activeLayer!=='surface' || g.buildSelection) return '';
  const b=t.building, hand=held(g);
  if (isChest(b)) {
    const label=binAt(g,t);
    if (!hasSimulationAuthority(g)) return label?'成品筐 · '+name(label)+' · 房主管理':'';
    if (!label) return hand?'右键存一份'+name(hand)+'并挂货签':'';
    return '成品筐 · '+name(label)+' ×'+binCount(g,t)+' · '+(hand?'右键存入':'右键取出')+' / Shift 右键摘签';
  }
  if (!isArtisanBuilding(b.id) || !machineAt(g.worlds?.surface,t.x,t.y)) return '';
  if (!inReach(g,t)) return '靠近至五格内';
  const job=b.artisan, plan=lineOf(g,t)?.plan;
  if (plan?.bin) return (job?.ready?'待送筐':'机运')+' → '+plan.bin+' · 右键管理';
  if (plan) return '自动补货 · 右键管理';
  if (job?.ready) return '右键收取'+name(job.outputId)+
    (caskChoice(g,t,g.multiplayer?.playerId,!hasSimulationAuthority(g))?' · Shift 右键可封坛':'');
  if (job?.inputId) return name(job.outputId)+' · 还需 '+Math.ceil(artisanSeconds(g.worlds.surface,b.id,t.x,t.y,job.duration-job.progress))+' 秒';
  const recipe=resolveArtisanRecipe(b.id,hand);
  return recipe?'右键投'+name(hand)+' → '+name(recipe.outputId)+' · '+artisanSeconds(g.worlds.surface,b.id,t.x,t.y,recipe.duration)+'秒':
    hand?'不收'+name(hand)+' · Shift 右键看配方':'右键查看 · E 举料';
}

export function drawHand(ctx,g,bank,x,y) {
  const id=held(g), icon=bank.items?.[id];
  if (!icon) return;
  ctx.save();
  const left=Math.round(x*2)/2-8,top=Math.round(y*2)/2-16;
  ctx.imageSmoothingEnabled=false;
  ctx.drawImage(icon,left,top,16,16);
  const n=carried(g,id);
  if (n>1) {
    ctx.textAlign='left';ctx.font='bold 8px monospace';ctx.lineWidth=2;
    ctx.strokeStyle='#191624';ctx.strokeText(n,left+14,top+15);
    ctx.fillStyle='#fff1c5';ctx.fillText(n,left+14,top+15);
  }
  ctx.restore();
}
