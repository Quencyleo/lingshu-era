// 战后城镇的场景与小面板只读同步后的城籍。居民由固定种子生成，无需同步角色外观。
import { TILE_SIZE, ITEMS } from './config.js';
import { hasSimulationAuthority } from './coreRegistry.js';
import { accessibleUnits } from './coreOverhaul.js';
import { getCharacterMapSprite, getCharacterPortraitDataUrl } from './characterAppearance.js';
import * as Campaign from './siegeCampaign.js';
import * as Town from './cityStewardship.js';

const citizens = new Map();
const publicVisitors = [
  ['柏寻','行商','M'], ['桂圆','药师','F'], ['钟栎','工匠','M'], ['仲秋','织工','F'],
];
// 战后返城的住户和后来随商路而来的旅客分开行动。行走范围避开城防缺口和工地。
export const households = {
  qingyun:[['柳师傅','船工','M',30,17,3],['阿菱','织娘','F',32,12,2]],
  xuantian:[['竹寒','剑侍','F',26,15,3],['陈樵','樵夫','M',30,9,4]],
  mojia:[['玉环','铜匠','F',26,16,3],['墨衡','车夫','M',25,11,3]],
  chiyan:[['炎绮','染工','F',25,12,3],['钟石','炭工','M',32,15,3]],
  baigu:[['葛谷','郎中','M',28,16,2],['若荷','守墓人','F',33,17,3]],
  cybertianting:[['临风','舵手','M',22,14,4],['霜君','星官','F',30,11,4]],
};
function resident(id, n) {
  const key = id + '-' + n;
  if (!citizens.has(key)) {
    const person = Town.CITIES[id].requests[n];
    const [name, role, gender] = person ? [person.name, person.role, person.gender] : publicVisitors[n - 3] || households[id][n-7];
    citizens.set(key, { id: 'resident-' + key, role, name, gender, isMerchant: role === '行商' });
  }
  return citizens.get(key);
}

function visitorId(row, day) {
  const n = row.office.helped;
  // 刚办成事时留下本人，等到下次委托再交班。
  return (day !== undefined && n && !Town.due(row,day) ? n-1 : n) % 3;
}

export function personAt(id, row, day) {
  return resident(id, visitorId(row,day));
}

// 走街串巷以真实可通行的巷道为限。每到一头停步朝向摊主，不穿过工事。
function walk(time, x, y, steps, vertical = false) {
  const span = steps / 1.42;
  const t = time % (2 * span + 3.6);
  const back = t > span + 1.8;
  const u = back ? t - span - 1.8 : t;
  const moving = u < span;
  const distance = steps * Math.min(1,u / span);
  const shift = back ? steps - distance : distance;
  const dir = moving ? vertical ? (back ? 'north' : 'south') : (back ? 'west' : 'east')
    : vertical ? 'west' : back ? 'north' : 'south';
  return { x: x + (vertical ? 0 : shift), y: y + (vertical ? shift : 0), dir,
    frame: moving ? Math.floor(u * 7.5) % 4 : 0 };
}

const snap = n => Math.round(n * 2) * 0.5;
function drawPerson(ctx, bank, person, pose, cargo) {
  if (typeof ImageData === 'undefined') return;
  const img = getCharacterMapSprite(person, pose.frame, { dir: pose.dir, weaponKind: 'none' });
  if (!img) return;
  const x = snap((pose.x + 0.5) * TILE_SIZE);
  const base = snap((pose.y + 0.92) * TILE_SIZE);
  const shadow = bank.props.machine_shadow;
  ctx.globalAlpha = 1;
  if (shadow) ctx.drawImage(shadow,x-9,base-7,18,10);
  ctx.drawImage(img,x-img.drawW/2,base-img.drawH,img.drawW,img.drawH);
  if (cargo) {
    const box = bank.items?.[cargo];
    if (box) ctx.drawImage(box,x-7,base-45-(pose.frame & 1),14,14);
  }
}

function facing(x,y) {
  return Math.abs(x) > Math.abs(y) ? x < 0 ? 'west' : 'east' : y < 0 ? 'north' : 'south';
}

export function drawStreets(ctx, game, world, bank, elapsed, row, stamp) {
  const id = world.operation.id;
  const city = Town.CITIES[id];
  if (!row || !city) return;
  const o = row.office;
  if (row.mode !== 'annex') {
    if (row.mode === 'raze') {
      for (const site of city.districts) stamp('town_ruin',site.x,site.y);
    }
    return;
  }
  const clock = Number.isFinite(elapsed) ? elapsed : 0;
  const low = !!game.a11y?.lowFx;
  const frame = low ? 0 : Math.floor(clock * 4) & 3;
  if (o.helped > 0) {
    const track = id === 'cybertianting' || id === 'mojia' ? 'track' : 'bridge';
    for (const [a,y,b] of city.crossing) {
      for (let x=a; x<=b; x++) stamp('town_'+track,x,y);
      if (o.helped >= 3) for (const x of [a,b]) stamp('town_lamp',x,y-0.8);
    }
  }
  for (const n of row.scar) {
    const x = n % 44, y = Math.floor(n / 44);
    if (!o.cleared) stamp('town_ruin',x,y);
    else if (!city.crossing.some(([a,v,b]) => y === v && x >= a && x <= b)) stamp('town_lamp',x,y);
  }
  for (const [i,site] of city.districts.entries()) {
    const live = o.active === (1 << i);
    const built = o.built & (1 << i);
    const image = built ? 'town_' + site.art + '_' + (live ? frame : 0) : 'town_frame';
    stamp('quarter_smallShade',site.x+0.1,site.y+0.12,0.85);
    stamp(image,site.x,site.y,built && !live ? 0.76 : 1);
    if (live) {
      stamp('pennant',site.x+1,site.y);
      const product = i ? city.product[0] : Campaign.CITIES[id].supply[0];
      const token = bank.items?.[product];
      if (token) {
        const x = Math.round((site.x+1.48)*TILE_SIZE-8);
        const y = Math.round(site.y*TILE_SIZE - 25 - (frame & 1));
        ctx.globalAlpha = 1;
        ctx.drawImage(token,x,y,16,16);
      }
    }
    if (built) {
      const pos = walk(clock + i*2,site.x-1,site.y+1,2);
      drawPerson(ctx,bank,resident(id,i+3),pos,live ? (i ? city.product[0] : Campaign.CITIES[id].supply[0]) : null);
    }
  }
  if (o.started && !Town.repairNeeded(world,row)) {
    const request = Town.currentRequest(id,row);
    for (const [i,[x,y]] of request.sites.entries()) {
      const lit = o.steps & (1<<i);
      const key = request.kind === 'lights' ? lit ? 'town_lamp' : 'town_dark'
        : lit ? 'pennant' : request.kind === 'relay' && !i ? 'coffer' : Campaign.CITIES[id].art;
      stamp(key,x,y);
    }
  }
  for(const [i,home] of households[id].entries()) {
    const [,,,u,v,length] = home;
    const pos = walk(clock + i*3.7,u,v,length);
    drawPerson(ctx,bank,resident(id,7+i),pos);
  }
  const [x,y] = Town.MEETING;
  const dx = game.player.x / TILE_SIZE - x - 0.5, dy = game.player.y / TILE_SIZE - y - 0.5;
  const stepAside = Math.abs(dy) < 0.8 ? Math.max(0,0.87-Math.abs(dx)) * (dx>0 ? -1 : 1) : 0;
  const dir = facing(dx-stepAside,dy);
  const lead = visitorId(row,Campaign.timeDay(game));
  drawPerson(ctx,bank,resident(id,lead),{x:x+stepAside,y,dir,frame:0});
  if (o.helped >= 1) drawPerson(ctx,bank,resident(id,(lead+2)%3),walk(clock,32,13,5));
  if (o.helped >= 2) drawPerson(ctx,bank,resident(id,(lead+1)%3),walk(clock+3,37,16,4,true));
  if (o.helped >= 3) {
    drawPerson(ctx,bank,resident(id,5),walk(clock+1,33,16,3));
    drawPerson(ctx,bank,resident(id,6),walk(clock+5,35,12,2));
  }
  ctx.globalAlpha = 1;
}

const el = (tag, cls, text = '') => {
  const node = document.createElement(tag);
  node.className = cls;
  if (text) node.textContent = text;
  return node;
};
function button(cls,label,title,click) {
  const node = el('button',cls,label);
  node.type = 'button';
  node.title = title;
  node.onclick = click;
  return node;
}
const imageCache = new WeakMap();
function thumbnail(node, src, cls) {
  if (!src) return;
  const img = el('img', cls);
  img.alt = '';
  if (typeof src === 'string') img.src = src;
  else if (src.toDataURL) {
    if (!imageCache.has(src)) imageCache.set(src,src.toDataURL('image/png'));
    img.src = imageCache.get(src);
  } else return;
  node.appendChild(img);
}

function costChips(game, cost) {
  const chips = el('div','city-bundle');
  for (const [id,qty] of Object.entries(cost)) {
    const icon = game.sprites?.items?.[id];
    const have = accessibleUnits(game,id);
    const label = ITEMS[id].name;
    const unit = el('span','city-unit' + (have < qty ? ' city-missing' : ''));
    unit.title = label + ' · 可用 ' + have + ' / 需 ' + qty;
    thumbnail(unit,icon,'city-good');
    unit.appendChild(el('small','', (icon ? '' : label) + have + '/' + qty));
    chips.appendChild(unit);
  }
  return chips;
}

function redraw(game,world,kind,index) {
  if (game.activeLayer !== 'siege' || game.worlds.siege !== world) return;
  world.cityTarget = kind ? {kind,index} : null;
  world.cityPreview = kind === 'district' ? index : null;
  game._renderSiegeVictoryBanner?.();
}

function byMeeting(game) {
  const [x,y] = Town.MEETING;
  return Math.hypot(game.player.x / TILE_SIZE - x - 0.5, game.player.y / TILE_SIZE - y - 0.5) <= 2.15;
}

function nearDistrict(game,site) {
  return Math.hypot(game.player.x / TILE_SIZE - site.x - 0.5, game.player.y / TILE_SIZE - site.y - 0.5) <= 2.15;
}

export function panelStamp(game, sw, row) {
  if (row?.mode !== 'annex') return '';
  const o = row.office;
  const site = Town.CITIES[sw.operation.id].districts[sw.cityPreview];
  const here = byMeeting(game), day = Campaign.timeDay(game);
  const cost = site ? site.cost : here && Town.due(row,day) ? Town.requestGoods(sw,row) : null;
  const wallet = cost && Object.keys(cost).map(key => [game.inv?.[key],game.coreOverhaul?.pocket?.[key]]);
  return [day,o.seq,o.extra,o.reserve,sw.cityPreview,sw.cityTarget?.index,sw.cityTarget?.kind,
    here,site && nearDistrict(game,site),wallet].join('.');
}

function appointment(game, world, row, host, day) {
  const id = world.operation.id;
  const town = Town.CITIES[id];
  const o = row.office, seq = o.seq;
  const site = town.districts[world.cityPreview];
  if (!site || !o.helped) return null;
  const plan = Town.districtPlan(id,row,world.cityPreview,day);
  const here = nearDistrict(game,site);
  const panel = el('div','city-district-plan');
  const status = plan.active ? '当值' : plan.built ? '待换班' : '待建';
  const summary = el('div','city-plan-head');
  summary.appendChild(el('b','',site.name + ' · ' + status));
  summary.appendChild(button('city-back','返回','收起筹建预览',() => redraw(game,world)));
  panel.appendChild(summary);
  const product = plan.index ? town.product : Campaign.CITIES[id].supply;
  panel.appendChild(el('div','city-flavor','日税 ' + plan.tax + ' · 日产 ' + Campaign.stockText(...product)));
  if (plan.cost) panel.appendChild(costChips(game,plan.cost));
  const reason = plan.reason ? Campaign.messages[plan.reason] : !host ? '由房主派工。'
    : !here ? '循路标到工地确认。' : '';
  if (reason) panel.appendChild(el('div','city-hint',reason));
  else {
    const label = plan.built ? '转产 · 今日不再换班' : '投入建材 · 即刻开工';
    const submit = button('btn-primary btn-sm city-submit',label,
      plan.cost ? Town.materialList(plan.cost) : '保留原库存，明日按新工坊出货。', () => {
        if (game.worlds.siege !== world) return;
        Campaign.assign(game,id,plan.index,seq,day);
        game._renderSiegeVictoryBanner?.();
      });
    panel.appendChild(submit);
  }
  return panel;
}

function callout(game, world, row) {
  const id = world.operation.id;
  const o = row.office;
  const actor = personAt(id,row);
  const request = Town.currentRequest(id,row);
  const head = el('div','city-voice');
  if (typeof ImageData !== 'undefined') thumbnail(head,getCharacterPortraitDataUrl(actor),'city-portrait');
  const saying = el('div','city-words');
  saying.appendChild(el('b','',request.role + ' · ' + request.name));
  const rubble = Town.repairNeeded(world,row);
  const addendum = rubble ? '先清理城防缺口。' : '';
  const text = o.started ? rubble ? '清掉缺口的碎石，就能继续干活了。'
    : request.kind === 'lights' ? '点亮三盏灯。拨动一盏时，相邻的灯也会明暗互换。'
    : request.kind === 'relay' && o.steps ? '东西已交接，沿路标送到目的地。'
    : request.kind === 'pair' ? '两处都要修，顺序由你。' : request.line : addendum + request.line;
  saying.appendChild(el('div','city-flavor',text));
  head.appendChild(saying);
  return head;
}

function signalPuzzle(game, world, row) {
  const o = row.office;
  const puzzle = el('div','city-lamps');
  const req = Town.currentRequest(world.operation.id,row);
  for (let i=0;i<3;i++) {
    const on = !!(o.steps & (1<<i));
    const target = button('city-signal' + (on ? ' lit' : ''),'',req.sites[i][2] + ' · 标记位置',
      () => redraw(game,world,'task',i));
    thumbnail(target,game.sprites?.props?.['siege_town_' + (on?'lamp':'dark')],'city-lantern');
    target.appendChild(el('small','',req.sites[i][2]));
    puzzle.appendChild(target);
  }
  const hint = button('city-back','提示','指出下一步可拨动的灯',() => {
    const i = [0,1,2].find(k => Town.lampSolution(o.steps) & (1<<k));
    if (i === undefined) return;
    redraw(game,world,'task',i);
    game.toast?.('试试拨动「' + req.sites[i][2] + '」。','info');
  });
  puzzle.appendChild(hint);
  return puzzle;
}

function districtTabs(game,world,row) {
  const id = world.operation.id, day = Campaign.timeDay(game);
  const panel = el('div','city-forks');
  const o = row.office;
  for (let i=0; i<2; i++) {
    const plan = Town.districtPlan(id,row,i,day);
    const mode = plan.active ? '当值' : plan.built ? '换班' : '筹建';
    const site = plan.site;
    const product = i ? Town.CITIES[id].product : Campaign.CITIES[id].supply;
    const title = [site.name,'日税 ' + plan.tax + ' 币','日产 ' + Campaign.stockText(...product),
      plan.cost ? Town.materialList(plan.cost) : '免费调班，原货保留'].join('\n');
    const btn = button('city-fork' + (plan.active ? ' working' : ''),'',title, () => {
      if (o.helped) redraw(game,world,'district',i);
    });
    btn.disabled = !o.helped;
    thumbnail(btn,game.sprites?.props?.['siege_town_' + site.art + '_0'],'city-site');
    const copy = el('span','city-words');
    copy.appendChild(el('b','',site.name));
    copy.appendChild(el('small','',mode + (i ? ' · 精制' : ' · 增税')));
    btn.appendChild(copy);
    panel.appendChild(btn);
  }
  return panel;
}

export function addTownPanel(game, world, row, hostEl) {
  if (row.mode !== 'annex') return;
  const id = world.operation.id;
  const day = Campaign.timeDay(game), o = row.office;
  const host = hasSimulationAuthority(game);
  const panel = el('div','city-streets');
  const head = el('div','city-plan-head');
  head.appendChild(el('b','',Town.stageText(o) + ' · ' + o.helped + ' 桩'));
  head.appendChild(el('span','',o.extra ? '加产 ' + o.extra + ' 班' : '日税 ' + Town.dailyTax(row) + ' 币'));
  panel.appendChild(head);
  const preview = appointment(game,world,row,host,day);
  if (preview) {
    panel.appendChild(preview);
  } else if (Town.due(row,day)) {
    panel.appendChild(callout(game,world,row));
    if (o.started && !Town.repairNeeded(world,row) && Town.currentRequest(id,row).kind === 'lights') {
      panel.appendChild(signalPuzzle(game,world,row));
    }
    const near = byMeeting(game);
    if (near) {
      const gift = Town.requestGoods(world,row);
      const seq = o.seq;
      const give = button('city-offer','','备足后点击交付，代替跑腿。' + Town.materialList(gift),() => {
        if (game.worlds.siege !== world) return;
        Campaign.sendGoods(game,id,seq);
        game._renderSiegeVictoryBanner?.();
      });
      give.appendChild(el('span','','交物代办'));
      give.appendChild(costChips(game,gift));
      panel.appendChild(give);
    }
    if (!o.started) {
      panel.appendChild(el('small','city-hint', near ? '按 F 亲自处理，无需交物。' : '靠近后可亲办或交物。'));
    }
  } else {
    const message = o.helped === 1 ? '一坊可建' : o.helped === 2 ? '两坊可轮班' : '库存扩为六日';
    panel.appendChild(el('div','city-hint',message + ' · 第 ' + Town.nextRequestDay(row) + ' 日有新托付'));
  }
  if (o.helped) panel.appendChild(districtTabs(game,world,row));
  hostEl.appendChild(panel);
}

export function addTownCard(game, sh, row, info, actions, makeButton, rerender) {
  if (row.mode !== 'annex') return;
  const day = Campaign.timeDay(game), id = sh.id;
  const town = Town.CITIES[id], o = row.office;
  const task = Town.currentRequest(id,row);
  const status = o.started ? '入城续办' : Town.due(row,day) ? '新托付' : '第 ' + Town.nextRequestDay(row) + ' 日再访';
  const note = el('div','city-brief');
  const requestLine = el('div','city-plan-head');
  requestLine.appendChild(el('b','',task.name + ' · ' + status));
  requestLine.appendChild(el('span','',Town.stageText(o)));
  note.appendChild(requestLine);
  if (Town.due(row,day)) note.appendChild(el('div','city-flavor',task.line));
  if (o.helped) {
    const other = o.active === 1 ? 1 : 0;
    const next = Town.districtPlan(id,row,other,day);
    const activeName = o.active ? town.districts[o.active-1].name : '待选址';
    const tip = next.cost ? ' · ' + next.site.name + '需 ' + Town.materialList(next.cost) : ' · 两坊可换班';
    note.appendChild(el('div','city-hint',activeName + tip));
  }
  info.appendChild(note);
  if (row.level !== 2 || o.helped < 3 || o.built !== 3 || !hasSimulationAuthority(game) || game.activeLayer !== 'surface') return;
  const alt = o.active === 1 ? 1 : 0, seq = o.seq;
  const plan = Town.districtPlan(id,row,alt,day);
  const product = alt ? town.product : Campaign.CITIES[id].supply;
  actions.appendChild(makeButton(plan.reason ? '今日已调班' : '调至' + plan.site.name,'btn-secondary',() => {
    if (Campaign.assign(game,id,alt,seq,day,true).ok) rerender();
  },{ disabled: !!plan.reason, title:'日税 ' + plan.tax + ' · 日产 ' + Campaign.stockText(...product) + ' · 旧货保留' }));
}
