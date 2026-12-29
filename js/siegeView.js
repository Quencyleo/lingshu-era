// 战役界面只读当前城籍。战场输入统一经命令中心校验。
import * as Campaign from './siegeCampaign.js';
import * as Front from './siegeFront.js';
import { TILE_SIZE, ITEMS } from './config.js';
import { accessibleUnits } from './coreOverhaul.js';
import { hasSimulationAuthority } from './coreRegistry.js';
import * as Town from './cityStewardship.js';
import * as Industry from './cityIndustry.js';
import * as Watch from './cityWatch.js';
import { FRONT, strikeCells, sidePosts, underBeam } from './siegeTactics.js';
import { drawQuarter, lightWick } from './cityQuarter.js';
import { drawStreets, panelStamp, addTownPanel, addTownCard } from './cityScene.js';

const wallIds = new Set(['brick_wall','wood_wall','stone_wall','iron_wall','jade_wall','fortress_gate']);
const gatePaving = {qingyun:'boardH',xuantian:'curbH',mojia:'railH',chiyan:'matH',baigu:'curbH',cybertianting:'starsH'};

// Select the actual wall rather than painting over completed combat feedback.
// A three-cell gate has two portcullis leaves and one central locking device.
export function siegeDefenseSprite(world,tile,bank) {
  const id=world?.operation?.id, piece=tile?.building?.id;
  if(!id || !wallIds.has(piece) || !bank?.props) return null;
  const { x,y }=tile;
  const neighbor=(a,b)=>world.tiles[b]?.[a]?.building?.id;
  const gate='fortress_gate';
  const north=neighbor(x,y-1),south=neighbor(x,y+1);
  let variant;
  if(piece===gate) {
    const hub=north===gate && south===gate && neighbor(x,y-2)!==gate;
    variant=hub || (north!==gate && south!==gate) ? 'seal' : 'grille';
  } else {
    const flank=wallIds.has(north)||wallIds.has(south);
    const run=wallIds.has(neighbor(x-1,y))||wallIds.has(neighbor(x+1,y));
    const post=flank && run || north===gate || south===gate ||
      (piece!=='wood_wall' && (flank?y:x)%6===1);
    variant=post?'post':flank?'flank':'run';
  }
  return bank.props['siege_fort_'+id+'_'+variant] || null;
}

function drawDanger(ctx,world,bank,stamp,renderer,lights) {
  const s=world.operation, b=s.battle;
  const def=FRONT[s.id], targets=strikeCells(world);
  const fired=b.phase==='impact';
  const symbol='field_'+def.art+(fired?'_impact':'');
  const ground=bank.props['siege_field_'+def.art+'_ground'];
  const f=Math.max(0,Math.min(1,fired?b.time/.65:1-b.time/def.wind));
  const size=TILE_SIZE;
  const cells=b.mask??=new Set(targets.map(([x,y])=>y*44+x));
  for(let i=0;i<targets.length;i++) {
    const [x,y]=targets[i];
    const px=x*size,py=y*size;
    if(ground) {
      ctx.globalAlpha=(fired ? .32 : .22)+.19*f;
      ctx.drawImage(ground,8,8,48,48,px,py,size,size);
      ctx.globalAlpha=.73+.22*f;
      const n=y*44+x;
      if(!cells.has(n-44)) ctx.drawImage(ground,2,2,60,4,px,py,size,2);
      if(!cells.has(n+44)) ctx.drawImage(ground,2,58,60,4,px,py+size-2,size,2);
      if(!cells.has(n-1)) ctx.drawImage(ground,2,2,4,60,px,py,2,size);
      if(!cells.has(n+1)) ctx.drawImage(ground,58,2,4,60,px+size-2,py,2,size);
    }
    const pin=s.id==='cybertianting'?x===b.x&&y===b.y : s.id==='baigu' ? Math.abs(x-23)===1 && (y===6 || y===23) : i%4===0;
    if(pin) stamp(symbol,x,y-3/size,.65+.31*f);
    if(i%6===0 && renderer?._frameDarkness>.35) {
      lights?.push({x:px+.5*size,y:py+.5*size,r:94,color:'rgba(246,187,90,0.27)'});
    }
  }
  ctx.globalAlpha=1;
}

export function drawSiegeLandmarks(ctx, game, world, bank, elapsed, renderer, lights) {
  const s = world.operation, city = Campaign.CITIES[s?.id];
  if (!city || !bank?.props) return;
  const waypoints = Campaign.waypoints(game);
  const nearest = Campaign.tracking(game);
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  // 相机移动或放大寻路时，跳过画面外的房檐、街面及它们的夜间遮罩。
  const camX = renderer?._frameCamX, camY = renderer?._frameCamY;
  const zoom = game.camera?.zoom || 1;
  const halfW = 8 + renderer?._viewW / (2*zoom), halfH = 8 + renderer?._viewH / (2*zoom);
  const stamp = (key, x, y, alpha = 1) => {
    const img = bank.props['siege_' + key];
    if (!img) return;
    const a = Math.round((x+0.5)*TILE_SIZE - img.drawW/2), b = Math.round((y+1)*TILE_SIZE + 3 - img.drawH);
    if (a > camX+halfW || b > camY+halfH || a+img.drawW < camX-halfW || b+img.drawH < camY-halfH) return;
    ctx.globalAlpha = alpha;
    ctx.drawImage(img,a,b,img.drawW,img.drawH);
    if (img._emissiveCanvas) renderer?._enqueueEmissive?.(img,a,b,img.drawW,img.drawH,alpha);
    if (key === 'quarter_wick' && renderer?._frameDarkness > 0.03 && alpha > 0.2) {
      lights?.push({ x: a + img.drawW / 2, y: b + img.drawH / 2, r: 43 + 21 * alpha, color: 'rgba(255,167,70,0.24)' });
    }
    if (key === 'town_lamp') lightWick(stamp,x,y,0,45,alpha);
  };
  const row = world.victoryClaimed ? Campaign.province(game, s.id) : null;
  if (row?.mode!=='raze') for(const [x,y] of s.gates||[]) {
    if(!world.tiles[y][x].building) stamp('quarter_'+gatePaving[s.id],x,y-3/TILE_SIZE,.9);
  }
  drawQuarter(game,world,row,elapsed,stamp);
  if (world.victoryClaimed) {
    drawStreets(ctx,game,world,bank,elapsed,row,stamp);
    stamp('pennant',34,14);
    if (row?.level) {
      stamp(city.art,31,12);
      stamp('coffer',30,12,row.stock || row.office.reserve ? 1 : 0.67);
      if (row.level === 2) stamp('pennant',31,11);
    }
  } else {
    Front.draw(game,world,stamp);
    for(const [x,y,i] of sidePosts(world)) {
      const sky=s.id==='cybertianting';
      const active=s.battle?.phase==='warning' && (sky?underBeam(s.battle,x,y):s.battle.pattern===i);
      stamp(sky?'field_orbit':'field_soul',x,y,active?1:.72);
      if(active) stamp(sky?'field_orbit_impact':'field_soul_impact',x,y,.35+.2*Math.cos(elapsed*8));
    }
    if(s.battle && s.battle.phase!=='rest') drawDanger(ctx,world,bank,stamp,renderer,lights);
    city.sites.forEach(([x,y,,key], i) => {
      const active = waypoints.some(p => p[4] === i && (p[3]==='stand' || p[3]==='operate'));
      if (s.bits & (1 << i)) stamp('pennant', x,y,0.85);
      else stamp(key || city.art,x,y,active ? 1 : 0.45);
    });
  }
  ctx.globalAlpha = 1;
  ctx.lineJoin = 'round';
  for (const [x,y,,kind] of waypoints) {
    const px = (x+0.5)*TILE_SIZE, py = (y+0.5)*TILE_SIZE;
    const close = nearest?.x === x && nearest?.y === y;
    const focus = close && nearest.interact;
    const c = focus ? '#fff9c2' : world.victoryClaimed ? '#ffce76' : kind === 'duel' ? '#ff8466' : city.color;
    const bob = Math.round(Math.sin(elapsed * 4) * 2);
    const booth=kind==='coop' || kind==='task' && row?.office?.helped>=3 && !row.office.legacy && row.office.steps;
    const top = booth ? -79 : (kind === 'district'||kind==='hall'||kind==='task' && row?.office?.helped>=3) ? -52 : kind === 'duel' ? -34 : -28;
    ctx.save();
    ctx.translate(Math.round(px), Math.round(py));
    ctx.strokeStyle = '#201727';
    ctx.lineWidth = 3;
    ctx.fillStyle = c;
    ctx.beginPath();
    ctx.moveTo(-6, top + bob - 6);
    ctx.lineTo(0, top + bob - 4);
    ctx.lineTo(6, top + bob - 6);
    ctx.lineTo(0, top + bob + 1);
    ctx.closePath();
    ctx.stroke();
    ctx.fill();
    const r = kind === 'stand' ? s.id === 'chiyan' ? 2.25*TILE_SIZE : 1.45*TILE_SIZE : (focus ? 22 : 19);
    ctx.strokeStyle = c;
    ctx.lineWidth = close ? 2 : 1;
    if (kind === 'stand') {
      ctx.globalAlpha = 0.7;
      ctx.beginPath();
      ctx.arc(0,0,r,0,Math.PI*2);
      ctx.stroke();
      if (s.hold > 0) {
        ctx.beginPath();
        ctx.lineWidth = 4;
        ctx.arc(0,0,r-5,-Math.PI/2,Math.PI*(s.hold/3-0.5));
        ctx.stroke();
      }
    } else {
      for (const dx of [-1,1]) for (const dy of [-1,1]) {
        ctx.beginPath();
        ctx.moveTo(dx*r,dy*9);
        ctx.lineTo(dx*r,dy*16);
        ctx.lineTo(dx*(r-7),dy*16);
        ctx.stroke();
      }
    }
    ctx.restore();
  }
  // 目标在视野外时，沿玩家朝向的短箭带路。可用视距随缩放变化。
  if (nearest?.distance > 5 && game.controlMode !== 'colony') {
    const angle = Math.atan2((nearest.y+0.5)*TILE_SIZE - game.player.y,(nearest.x+0.5)*TILE_SIZE - game.player.x);
    ctx.translate(Math.round(game.player.x),Math.round(game.player.y));
    ctx.rotate(angle);
    ctx.translate(56 + Math.round(Math.sin(elapsed*5)*2),0);
    ctx.strokeStyle = '#251f30';
    ctx.fillStyle = world.victoryClaimed ? gold : city.color;
    ctx.beginPath();
    ctx.moveTo(-6,-6);
    ctx.lineTo(6,0);
    ctx.lineTo(-6,6);
    ctx.lineTo(-3,0);
    ctx.closePath();
    ctx.lineWidth = 3;
    ctx.stroke();
    ctx.fill();
  }
  ctx.restore();
}

const gold = '#ffd786';
const labels = { workshop:'修复工坊', caravan:'开通商路', rebuild:'重建分舵' };
const emblems = new WeakMap();
const el = (type,cls,text = '') => {
  const node = document.createElement(type);
  node.className = cls;
  node.textContent = text;
  return node;
};
const icon = (game, id) => game.sprites?.props?.['siege_' + Campaign.CITIES[id]?.art];
export function siegeEmblem(game, id) {
  const img = icon(game,id);
  if (!img?.toDataURL) return '';
  if (!emblems.has(img)) emblems.set(img,img.toDataURL('image/png'));
  return emblems.get(img);
}
function attachEmblem(parent, game, id) {
  const url = siegeEmblem(game,id);
  if (!url) return;
  const img = el('img','siege-city-emblem');
  img.alt = '';
  img.src = url;
  parent.appendChild(img);
}

function location(mark) {
  if (!mark) return '';
  if (mark.kind==='escort' && mark.distance<=2.15) return (mark.interact?'[F] ':'')+mark.label;
  if (mark.kind==='guide' && (mark.distance<=1.45 || mark.label==='迅速闪出星矛')) return mark.label;
  const lead = mark.interact ? '[F]' : mark.kind === 'stand' ? '踏入' : mark.kind === 'duel' ? '追击' : '靠近';
  return `${lead} ${mark.label}` + (mark.interact ? '' : ` · ${mark.heading} ${Math.ceil(mark.distance)} 步`);
}
function story(s, row) {
  if (row) return `${Campaign.describeProvince(row)} · 金库 ${Campaign.unlockedVaults(row)}/3`;
  const city = Campaign.CITIES[s.id];
  if (s.id === 'chiyan' && s.bits === 3) return `守炉 ${s.hold.toFixed(1)} / 6 秒 · 离圈衰减`;
  if (s.timer > 0) return `${city.title} · 剩 ${Math.ceil(s.timer)} 秒`;
  if (['xuantian','baigu','cybertianting'].includes(s.id) && s.lordDown) return `${city.title} · 守将已伏`;
  return city.title;
}
function goods(id,row) {
  const city = Campaign.CITIES[id];
  if (row.mode === 'raze') return '废墟停征，重建后恢复朝贡。';
  const job=Industry.current(id,row);
  if(job) return job.summary+' · '+job.cargo+' · '+(job.delivered?'在当值工坊领取':'常产暂停');
  const [key,n] = Town.output(id,row,city.supply);
  const name = row.office.active ? Town.CITIES[id].districts[row.office.active-1].name : city.craft;
  const title = name + ' · 日产 ' + Campaign.stockText(key,n);
  if (!row.level) return title + ' · 待复产';
  const store = Town.inventory(id,row,city.supply);
  const current = store.find(a => a[0] === key)?.[1] || 0;
  const others = store.filter(a => a[0] !== key).map(a => ' · 旧货 ' + Campaign.stockText(...a));
  return title + ' · 库存 ' + current + '/' + n * Town.storageDays(row) + others.join('') +
    (row.level === 2 ? ' · 自动送仓' : ' · 到城提货');
}
// 就地复产只看身上能交出的材料。星图的同一行在靠仓时计入仓货。
export function projectStock(game,step) {
  return Object.entries(Campaign.COSTS[step]||{}).map(([id,need])=>{
    const have=accessibleUnits(game,id);
    return {id,need,have,missing:Math.max(0,need-have),name:ITEMS[id]?.name||id};
  });
}
function materials(game,step,onsite) {
  const group=el('div','city-project-goods');
  const stock=projectStock(game,step);
  for (const {id,need,have,name,missing} of stock) {
    const item=el('span',missing?'short':'');
    const src=game.sprites?.getItemDataUrl?.(id);
    if (src) {
      const image=el('img','');
      image.src=src;
      image.alt=name;
      item.appendChild(image);
    } else item.textContent=name;
    item.appendChild(el('b','',missing?have+'/'+need:'×'+need));
    item.title=name+' · 可交 '+have+' / 需 '+need;
    group.appendChild(item);
  }
  const short=stock.filter(r=>r.missing);
  if (short.length) {
    const gap=short.map(r=>r.name+' '+r.missing).join('、');
    const advice=onsite?'随身缺 '+gap+'。回宗后可在星图调仓。':'缺 '+gap+'。靠近仓库可用仓货。';
    group.appendChild(el('small','',advice));
  }
  return group;
}

function action(game, sw, row) {
  const div = el('div','siege-city-choices');
  const deliberate = (label, key, cls, title) => {
    const btn = el('button',cls+' btn-sm',label);
    btn.type = 'button';
    btn.title = title;
    btn.onclick = () => {
      if (game.worlds.siege !== sw || game.activeLayer !== 'siege') return;
      if (key === 'raze' && !(Date.now() < Number(btn.dataset.until))) {
        btn.dataset.until = String(Date.now()+5000);
        btn.textContent = '确认拆城停税';
        return;
      }
      game.resolveSiegePostVictoryChoice(key);
    };
    div.appendChild(btn);
  };
  if (!hasSimulationAuthority(game)) return div;
  if (row.mode === 'pending') {
    deliberate('收编 · 税增五成','annex','btn-primary','保留城防与朝贡特产，可继续投资工坊。');
    deliberate('拆城取材','raze','btn-danger','拆毁城防，取铁 45、石 70、灵石 18、灵币 360。停征，重建需另付材料。');
  } else {
    const next = Campaign.development(row);
    if (next) {
      const stock=projectStock(game,next);
      if (stock.some(s=>s.missing)) {
        const back=el('button','btn-sm btn-secondary','回宗看用料');
        back.type='button';
        back.title='离城回到出征点，打开此城星图。未搜的金库仍会保留。';
        back.onclick=()=>{
          if (game.activeLayer!=='siege' || game.worlds.siege!==sw || !sw.victoryClaimed ||
              Campaign.development(row)!==next) return;
          if (game.resolveSiegePostVictoryChoice('extract') && game.activeLayer==='surface') {
            game.ui?.openModal?.('worldmap',null,{bypassLock:true});
            // 小窗星图的材料和按钮在地图下方。仅回宗查料时把这一栏带入视野。
            globalThis.requestAnimationFrame?.(()=>{
              if (game.ui?.currentModal==='worldmap' && game.ui._astrolabeSelection?.id===sw.operation.id) {
                document.querySelector('#modalBody .ls-astro-dock')?.scrollIntoView?.({block:'nearest'});
              }
            });
          }
        };
        div.appendChild(back);
        div.appendChild(el('span','siege-city-cost',labels[next]));
      } else deliberate(labels[next], next, 'btn-primary', Campaign.costText(next));
    }
  }
  return div;
}

// 与原战术微条共用左侧布局，避免遮挡首领血条。只有状态或库存改变才重建控件。
function battleNotice(game,sw,panel) {
  const s=sw.operation,def=FRONT[s.id];
  const b=s.battle;
  const badge=el('div','city-plan-head');
  const mark=el('b','siege-merit',def.merit+' · 南库加赏');
  const timer=el('span','siege-field-time');
  badge.append(mark,timer);
  panel.appendChild(badge);
  panel.appendChild(el('div','city-flavor siege-threat',def.cue));
  const progress=el('progress','siege-field-clock');
  progress.max=1;
  progress.style.cssText='display:block;width:100%;height:5px;accent-color:'+Campaign.CITIES[s.id].color;
  panel.appendChild(progress);
  if(!b) return;
  if(b.support) {
    const desc=Industry.WORKS[b.support];
    const note=el('div','city-hint siege-aid','已调援 · '+desc.aid+(b.ward?' · 可抵挡 '+b.ward+' 次':''));
    note.title=desc.effect;
    panel.appendChild(note);
    return;
  }
  if(!hasSimulationAuthority(game)) return;
  const options=Campaign.helpFrom(game);
  if(!options.length) return;
  const actions=el('div','siege-city-choices');
  actions.appendChild(el('small','city-hint','本战择一'));
  const run=game.siegeBattleId;
  for(const id of options) {
    const service=Industry.WORKS[id];
    const btn=el('button','btn-secondary btn-sm',service.aid+' ×'+game.siegeCampaign[id].industry.aid);
    btn.type='button';
    btn.title=service.effect;
    btn.onclick=()=>{ if (game.worlds.siege===sw) Campaign.callAid(game,id,run); };
    actions.appendChild(btn);
  }
  panel.appendChild(actions);
}

function updateBattleNotice(s,detail) {
  const b=s.battle,def=FRONT[s.id];
  const clock=detail.querySelector('.siege-field-clock');
  if(!b||!clock) return;
  const timing=b.phase==='warning';
  clock.style.visibility=timing?'visible':'hidden';
  clock.value=timing?1-b.time/def.wind:0;
  const timingLabel=b.phase==='impact'?def.impact:timing?(Math.ceil(b.time*10)/10).toFixed(1)+' 秒':'';
  const time=detail.querySelector('.siege-field-time');
  if(time && time.textContent!==timingLabel) time.textContent=timingLabel;
  if(b.support==='mojia') {
    const aid=detail.querySelector('.siege-aid');
    const note=b.silence>0 ? '锁塔停火 · '+Math.ceil(b.silence)+' 秒' : '锁塔结束 · 提防箭楼';
    if(aid && aid.textContent!==note) aid.textContent=note;
  }
  const threat=detail.querySelector('.siege-threat');
  const cue=s.id==='cybertianting' && timing && (underBeam(b,15,8) || underBeam(b,15,21)) ?
    '星锚已锁 · 快闪出落点' : s.id==='cybertianting' && s.bits?'星矛锁地，引向守军':
    s.id==='mojia' && (s.bits&7)===7?'雷塔已易主，速夺中枢':
    s.id==='baigu' && s.bits===3?'长明灯已燃，血祭中断':def.cue;
  if (threat && threat.textContent!==cue) threat.textContent=cue;
  const mark=detail.querySelector('.siege-merit');
  const lost=b.missed || s.id==='mojia' && (s.bits&7&~b.rewired);
  const text=lost?'南库加赏已失':def.merit+' · 南库加赏';
  if(mark && mark.textContent!==text) mark.textContent=text;
}

export function renderCampaign(game) {
  if (typeof document === 'undefined') return;
  const sw = game.activeLayer === 'siege' ? game.worlds?.siege : null;
  const s = sw?.operation;
  const ribbon = document.getElementById('siegeRibbon');
  if (!ribbon) return;
  const leave = document.getElementById('btnRetreatSiege');
  if (!s) {
    if (ribbon.classList.contains('siege-city')) {
      ribbon.classList.remove('siege-city','siege-city-won');
      ribbon.querySelector('.siege-city-detail')?.remove();
      if (leave) leave.textContent = '鸣金收兵';
    }
    return;
  }
  ribbon.classList.remove('hidden');
  ribbon.classList.add('siege-city');
  ribbon.classList.toggle('siege-city-won',!!sw.victoryClaimed);
  const city = Campaign.CITIES[s.id];
  const row = sw.victoryClaimed ? Campaign.province(game,s.id) : null;
  const mark = Campaign.tracking(game);
  const title = sw.patrol?Watch.eventName(s.id,row.hall):`${sw.settlement.name} · ${story(s, row)}`;
  const heading = document.getElementById('siegeStatusText');
  if (heading && heading.textContent !== title) heading.textContent = title;
  const backText = sw.patrol?'弃运回宗':sw.victoryClaimed ? '离城回宗' : '鸣金收兵';
  if (leave && leave.textContent.trim() !== backText) leave.textContent = backText;
  let detail = ribbon.querySelector('.siege-city-detail');
  const project = row && Campaign.development(row);
  const carried=project ? Object.keys(Campaign.COSTS[project]).map(k=>
    [game.inv?.[k],game.coreOverhaul?.pocket?.[k]]) : null;
  const key = [game.siegeBattleId, carried, row?.mode, row?.level, row?.stock, row?.looted, s.battle?.support, s.battle?.ward, hasSimulationAuthority(game), panelStamp(game,sw,row)].join(':');
  if (detail?.dataset.key !== key) {
    detail?.remove();
    detail = el('div','siege-city-detail');
    if (row) detail.id = 'siegeVictoryBanner';
    detail.dataset.key = key;
    ribbon.style.setProperty('--siege-tint', row ? gold : city.color);
    const route = el('button','siege-city-target');
    route.type = 'button';
    attachEmblem(route,game,s.id);
    route.appendChild(el('span','siege-city-tracking'));
    route.onclick = () => {
      const target = Campaign.tracking(game);
      if (game.worlds.siege === sw && target?.interact) Campaign.interact(game,target);
    };
    detail.appendChild(route);
    if(sw.patrol) {
      const def=Watch.HALLS[s.id];
      const label=el('div','city-plan-head');
      label.appendChild(el('b','watch-state'));
      label.appendChild(el('span','watch-time'));
      detail.appendChild(label);
      const bar=el('progress','watch-meter');
      bar.max=1;
      bar.style.cssText='display:block;width:100%;height:9px;accent-color:#69cfbe';
      detail.appendChild(bar);
      detail.appendChild(el('div','city-flavor watch-summary'));
      detail.appendChild(el('div','city-hint','靠近推车，击退伏兵。近车按 F 震敌修车。'));
      detail.appendChild(el('div','siege-city-cost','送达 · '+Campaign.stockText(...def.prize)+'与五日增税'));
    } else if (row) {
      const next = Campaign.development(row);
      const reward=row.distinction && !(row.looted&4)?'南库加赏 '+Campaign.stockText(...FRONT[s.id].prize)+'，重访保留。':'可先搜城，离城后仍可重访裁决。';
      const prompt = row.mode === 'pending' ? reward : goods(s.id,row);
      detail.appendChild(el('div','siege-city-note',prompt));
      if (next && hasSimulationAuthority(game)) detail.appendChild(materials(game,next,true));
      detail.appendChild(action(game,sw,row));
      addTownPanel(game,sw,row,detail);
    } else {
      detail.appendChild(el('div','siege-city-note',s.id==='cybertianting' && game.player.realm>=6 ?
        '按 V 渡虚跨过裂隙。依次踏北、中、南星轨，每段十二息，再斩天帝。' : city.plan));
      if (s.front?.brief) detail.appendChild(el('div','city-flavor',
        Front.summary(s.front.brief)+(s.front.camp?' · 围营断援二十息':'')));
      battleNotice(game,sw,detail);
    }
    ribbon.appendChild(detail);
  }
  if(!row) updateBattleNotice(s,detail);
  if(sw.patrol) {
    const p=sw.patrol,at=Watch.pose(sw);
    const set=(selector,label)=>{
      const el=detail.querySelector(selector);
      if(el && el.textContent!==label) el.textContent=label;
    };
    const danger=p.held?'车损倒计时 '+(Watch.hitDelay-p.damage).toFixed(1)+' 秒':
      p.signal>0?'第 '+(p.wave+1)+' 阵将至':'路程 '+Math.floor(p.step/(at?.end||1)*100)+'%';
    set('.watch-state',danger);
    set('.watch-time',Math.ceil(Watch.duration-p.elapsed)+' 秒');
    set('.watch-summary','车甲 '+p.hp+'/'+Watch.maxHp(p)+' · 锣 '+p.bells+' 次 · 伏兵 '+p.wave+'/3');
    const meter=detail.querySelector('.watch-meter');
    if(meter && at) meter.value=p.step/at.end;
  }
  const btn = detail.querySelector('.siege-city-target');
  const label = btn.querySelector('span');
  const text = location(mark) || (row ? '城内已清点 · 星图可重访' : '接管城防中');
  if (label.textContent !== text) label.textContent = text;
  btn.disabled = !mark?.interact;
  document.getElementById('btnSiegeTactics')?.classList.toggle('active',game.controlMode === 'colony');
}

export function addVisitButton(game,st,box) {
  const row = Campaign.province(game,st.id);
  if (!row) return;
  const visit = el('button','btn-primary btn-sm',`${Campaign.describeProvince(row)} · 重访${st.name}`);
  visit.type = 'button';
  visit.onclick = () => game.startSiege(st,0);
  box.appendChild(visit);
}
export function drawCityCard(game,sh,info,actions,button,rerender) {
  const city = Campaign.CITIES[sh.id];
  const row = Campaign.province(game,sh.id);
  const line = !row && Front.report(game,sh.id);
  const today=Campaign.timeDay(game);
  const head = el('div','siege-city-heading');
  attachEmblem(head,game,sh.id);
  head.appendChild(el('b','',sh.name));
  head.appendChild(el('span','ls-astro-tag',sh.archName));
  head.appendChild(el('span','ls-astro-tag',row ? Campaign.describeProvince(row) : line ? Front.summary(line) : `驻军 ${sh.garrison}`));
  info.appendChild(head);
  if (!city) return;
  const next = Campaign.development(row);
  if (row) {
    info.appendChild(el('div','siege-city-note',`攻克于第 ${row.day || '未知'} 日 · 日税 ${sh.tax} · 金库 ${Campaign.unlockedVaults(row)}/3`));
    info.appendChild(el('div','siege-city-note',goods(sh.id,row)));
    if(row.distinction && !(row.looted&4)) info.appendChild(el('div','city-flavor',
      '南库待领 · '+Campaign.stockText(...FRONT[sh.id].prize)));
    if (next) {
      info.appendChild(el('div','siege-city-cost',labels[next]));
      info.appendChild(materials(game,next,false));
    }
    else if (row.mode === 'pending') info.appendChild(el('div','siege-city-cost','入城后可收编，或拆毁城防回收物资。'));
  } else {
    info.appendChild(el('div','siege-city-note',`${city.title} · ${city.plan}`));
    const def=FRONT[sh.id];
    info.appendChild(el('div','siege-city-cost',`金库　${city.cache.map(a=>Campaign.stockText(...a)).join('　')}`));
    info.appendChild(el('div','city-flavor',def.merit+' · 南库加赏 '+Campaign.stockText(...def.prize)));
    if (line) {
      const active=line.until>=today;
      const text=active ? '围营驻守至第 '+line.until+' 日 · 首批援兵延后 20 息' :
        '围营需'+Front.price+' · '+Front.benefit;
      info.appendChild(el('div','siege-city-cost','第 '+line.next+' 日起每天补 2 人、修 3 处。'+text));
    } else info.appendChild(el('div','siege-city-note',`收编后可修复${city.craft} · 每日 ${Campaign.stockText(...city.supply)}`));
  }
  const host = hasSimulationAuthority(game);
  const joining = !host && game._campaignMirror?.id === sh.id;
  const label = joining ? '入场助阵' : !host ? '等待房主出征' : row ? '重访此城' : '发兵攻城';
  actions.appendChild(button(label,row || joining ? 'btn-primary' : 'btn-danger',() => game.startSiege(sh.rawSettlement,0),
    { disabled: !host && !joining || game.activeLayer === 'siege' }));
  if (line && host && line.until<today) {
    const reason=Front.reason(game,sh.id,line);
    actions.appendChild(button(reason || '设三日围营','btn-secondary',()=>{
      if (!Front.encamp(game,sh.id,line.seq,today).ok) game.toast?.('军情或物资已变，请重新核对。','warn');
      rerender();
    },{ disabled:!!reason,title:Front.price+' · '+Front.benefit }));
  }
  if (host && next) actions.appendChild(button(labels[next],'btn-secondary',() => {
    if (Campaign.manage(game,sh.id,next)) rerender();
  },{ title: Campaign.costText(next) }));
  if (row) addTownCard(game,sh,row,info,actions,button,rerender);
}
