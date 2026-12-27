// 战役界面只读当前城籍。战场输入统一经命令中心校验。
import * as Campaign from './siegeCampaign.js';
import { TILE_SIZE } from './config.js';
import { hasSimulationAuthority } from './coreRegistry.js';
import * as Town from './cityStewardship.js';
import { drawQuarter, lightWick } from './cityQuarter.js';
import { drawStreets, panelStamp, addTownPanel, addTownCard } from './cityScene.js';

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
    city.sites.forEach(([x,y,,key], i) => {
      const active = waypoints.some(p => p[4] === i && p[3] !== 'duel');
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
    const top = kind === 'district' ? -52 : kind === 'duel' ? -34 : -28;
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
    if (next) deliberate(labels[next], next, 'btn-primary', Campaign.costText(next));
  }
  return div;
}

// 与原战术微条共用左侧布局，避免遮挡首领血条。只有状态或库存改变才重建控件。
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
  const title = `${sw.settlement.name} · ${story(s, row)}`;
  const heading = document.getElementById('siegeStatusText');
  if (heading && heading.textContent !== title) heading.textContent = title;
  const backText = sw.victoryClaimed ? '离城回宗' : '鸣金收兵';
  if (leave && leave.textContent.trim() !== backText) leave.textContent = backText;
  let detail = ribbon.querySelector('.siege-city-detail');
  const key = [game.siegeBattleId, row?.mode, row?.level, row?.stock, hasSimulationAuthority(game), panelStamp(game,sw,row)].join(':');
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
    if (row) {
      const next = Campaign.development(row);
      const prompt = row.mode === 'pending' ? '可先搜城，离城后仍可重访裁决。' : goods(s.id,row);
      detail.appendChild(el('div','siege-city-note',prompt));
      if (next && hasSimulationAuthority(game)) detail.appendChild(el('div','siege-city-cost',Campaign.costText(next)));
      detail.appendChild(action(game,sw,row));
      addTownPanel(game,sw,row,detail);
    } else detail.appendChild(el('div','siege-city-note',city.plan));
    ribbon.appendChild(detail);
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
  const head = el('div','siege-city-heading');
  attachEmblem(head,game,sh.id);
  head.appendChild(el('b','',sh.name));
  head.appendChild(el('span','ls-astro-tag',sh.archName));
  head.appendChild(el('span','ls-astro-tag',row ? Campaign.describeProvince(row) : `驻军 ${sh.garrison}`));
  info.appendChild(head);
  if (!city) return;
  const next = Campaign.development(row);
  if (row) {
    info.appendChild(el('div','siege-city-note',`攻克于第 ${row.day || '未知'} 日 · 日税 ${sh.tax} · 金库 ${Campaign.unlockedVaults(row)}/3`));
    info.appendChild(el('div','siege-city-note',goods(sh.id,row)));
    if (next) info.appendChild(el('div','siege-city-cost',`${labels[next]}　${Campaign.costText(next)}`));
    else if (row.mode === 'pending') info.appendChild(el('div','siege-city-cost','入城后可收编，或拆毁城防回收物资。'));
  } else {
    info.appendChild(el('div','siege-city-note',`${city.title} · ${city.plan}`));
    info.appendChild(el('div','siege-city-cost',`金库　${city.cache.map(a=>Campaign.stockText(...a)).join('　')}`));
    info.appendChild(el('div','siege-city-note',`收编后可修复${city.craft} · 每日 ${Campaign.stockText(...city.supply)}`));
  }
  const host = hasSimulationAuthority(game);
  const joining = !host && game._campaignMirror?.id === sh.id;
  const label = joining ? '入场助阵' : !host ? '等待房主出征' : row ? '重访此城' : '发兵攻城';
  actions.appendChild(button(label,row || joining ? 'btn-primary' : 'btn-danger',() => game.startSiege(sh.rawSettlement,0),
    { disabled: !host && !joining || game.activeLayer === 'siege' }));
  if (host && next) actions.appendChild(button(labels[next],'btn-secondary',() => {
    if (Campaign.manage(game,sh.id,next)) rerender();
  },{ title: Campaign.costText(next) }));
  if (row) addTownCard(game,sh,row,info,actions,button,rerender);
}
