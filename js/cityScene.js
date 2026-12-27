// 战后城镇的场景与小面板只读同步后的城籍。居民由固定种子生成，无需同步角色外观。
import { TILE_SIZE, ITEMS } from './config.js';
import { hasSimulationAuthority } from './coreRegistry.js';
import { accessibleUnits } from './coreOverhaul.js';
import { getCharacterMapSprite, getCharacterPortraitDataUrl } from './characterAppearance.js';
import * as Campaign from './siegeCampaign.js';
import * as Town from './cityStewardship.js';
import * as Industry from './cityIndustry.js';
import * as Watch from './cityWatch.js';
import * as Relief from './cityRelief.js';
import { lightWick } from './cityQuarter.js';
import { isTileBlocked } from './world.js';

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
  ctx.globalAlpha = pose.alpha ?? 1;
  if (shadow) ctx.drawImage(shadow,x-9,base-7,18,10);
  ctx.drawImage(img,x-img.drawW/2,base-img.drawH,img.drawW,img.drawH);
  if (cargo) {
    const box = bank.items?.[cargo];
    if (box) ctx.drawImage(box,x-7,base-45-(pose.frame & 1),14,14);
  }
  if (pose.alpha != null) ctx.globalAlpha = 1;
}

function facing(x,y) {
  return Math.abs(x) > Math.abs(y) ? x < 0 ? 'west' : 'east' : y < 0 ? 'north' : 'south';
}

// One short delivery route per household per visit. Use the real doors,
 // bridges and remaining walls, never interpolate across a closed tile.
const deliveries=new WeakMap();
export function deliveryPath(world,index) {
  const id=world.operation.id;
  const routes=deliveries.get(world) || [];
  if(routes[index]) return routes[index];
  const [,,,x,y]=households[id][index];
  const site=Town.CITIES[id].districts[index];
  routes[index]=Watch.way(world,[x,y],[site.x-1,site.y+1]) || [];
  deliveries.set(world,routes);
  return routes[index];
}

// The first family settled by civilian trade moves into a real building
// with a walkable front door, then heads to the market on foot by day.
const tenants=new WeakMap();
export function residentPath(world) {
  if(tenants.has(world)) return tenants.get(world);
  const id=world.operation.id;
  const market=Town.CITIES[id].districts[0];
  let best=null;
  for(const [x,y,key] of world.quarter?.blocks || []) {
    if(!['home','wharf','inn','hall','mill','tent','shrine','orbital'].includes(key)) continue;
    const door=[Math.floor(x),y+1];
    if(isTileBlocked(world,...door)) continue;
    const n=Math.hypot(door[0]-market.x,door[1]-market.y);
    if(best && n>=best.length) continue;
    const path=Watch.way(world,door,[market.x+1,market.y+1]);
    if(path?.length>=5 && (!best || path.length<best.length)) best=path;
  }
  tenants.set(world,best);
  return best;
}

function deliveryPose(route,clock) {
  if (route.length<2) return null;
  const n=route.length-1;
  const cycle=clock*1.73%(2*n+5);
  const returning=cycle>=n+2.5;
  const steps=Math.min(n,returning?cycle-n-2.5:cycle);
  const i=Math.min(n-1,Math.floor(steps)),p=steps-i;
  const [a,b]=route[returning?n-i:i], [x,y]=route[returning?n-i-1:i+1];
  return {x:a+p*(x-a),y:b+p*(y-b),dir:steps===n?'south':facing(x-a,y-b),
    frame:steps===n?0:Math.floor(clock*7.5)%4,returning};
}

const shopRoutes=new WeakMap();
export function counterRoad(world,i) {
  const paths=shopRoutes.get(world)||[];
  if (!paths[i]) {
    const shop=Relief.COOPS[world.operation.id].stalls[i];
    paths[i]=Watch.way(world,shop.from,shop.to)||[];
    shopRoutes.set(world,paths);
  }
  return paths[i];
}

function counterKeeper(id,i) {
  const key='keeper-'+id+i;
  if (!citizens.has(key)) {
    const [name,role,gender]=Relief.COOPS[id].stalls[i].actor;
    citizens.set(key,{name,role,gender,id:key});
  }
  return citizens.get(key);
}

function counters(ctx,game,world,bank,clock,row,stamp,daylight) {
  const id=world.operation.id,o=row.office;
  if (!Relief.advanced(o) || !row.level) return;
  for (const [i,shop] of Relief.COOPS[id].stalls.entries()) {
    const active=o.coop.focus===i+1, built=Relief.open(row,i);
    const [x,y]=shop.to,[sx,sy]=shop.from;
    if (!built && (!o.started || o.steps && o.steps!==i+1)) continue;
    const assembly=!built && !o.steps;
    const [px,py]=assembly?shop.from:[x,y-1];
    const carrying=!Relief.ready(row,i) && !Industry.working(row);
    const f=daylight && active && carrying && !game.a11y?.lowFx ? Math.floor(clock*4)%4 : 0;
    if (assembly) {
      stamp('quarter_smallShade',sx+.1,sy+.1,.66);
      stamp('quarter_'+shop.stock,sx,sy);
    } else {
      const a=Math.hypot(game.player.x/TILE_SIZE-.5-x,game.player.y/TILE_SIZE-.5-py)<.86 ? .54 : 1;
      stamp('quarter_shade',x+.08,py+.1,.76*a);
      const booth='coop_'+id+(i?'_south_':'_north_')+f;
      stamp(built ? booth : 'town_frame',x,py,a*(built && !active ? .77 : 1));
      if (Relief.ready(row,i)) stamp('coffer',x+.84,py+.48);
      if (active && !daylight) stamp('town_lamp',x-.84,py+.4,.9);
    }
    const icon=bank.items?.[shop.item];
    if (icon && (active || !built || Relief.ready(row,i))) {
      ctx.globalAlpha=1;
      const u=Math.round((px+.5)*TILE_SIZE)+(assembly?0:24);
      ctx.drawImage(icon,u-8,Math.round(py*TILE_SIZE)-(assembly?16:32),16,16);
    }
    if (world.patrol || !daylight || !built || !active) continue;
    const route=counterRoad(world,i);
    if (route.length<2) continue;
    const [u,v]=route.at(-2);
    const pose=carrying ? deliveryPose(route,clock+i*2) : {x:u,y:v,dir:'south',frame:0};
    const gap=Math.hypot(game.player.x/TILE_SIZE-.5-pose.x,game.player.y/TILE_SIZE-.5-pose.y);
    if (gap<1) pose.alpha=.28+.72*gap;
    drawPerson(ctx,bank,counterKeeper(id,i),pose,carrying && !pose.returning ? shop.item : null);
  }
}

export function drawStreets(ctx, game, world, bank, elapsed, row, stamp) {
  const id = world.operation.id;
  const city = Town.CITIES[id];
  if (!row || !city) return;
  const o = row.office;
  const batch=row.industry;
  if (row.mode !== 'annex') {
    if (row.mode === 'raze') {
      for (const site of city.districts) stamp('town_ruin',site.x,site.y);
    }
    return;
  }
  const clock = Number.isFinite(elapsed) ? elapsed : 0;
  const low = !!game.a11y?.lowFx;
  const frame = low ? 0 : Math.floor(clock * 4) & 3;
  const hour=Number.isFinite(game.timeOfDay)?game.timeOfDay:12;
  const daylight=hour>=6 && hour<19.5;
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
    const job=batch?.kind===i+1 ? Industry.current(id,row) : null;
    const image = built ? 'town_' + site.art + '_' + (live ? frame : 0) : 'town_frame';
    stamp('quarter_smallShade',site.x+0.1,site.y+0.12,0.85);
    stamp(image,site.x,site.y,built && !live ? 0.76 : 1);
    if (live) {
      stamp('pennant',site.x+1,site.y);
      const product = job?.product[0] || (i ? city.product[0] : Campaign.CITIES[id].supply[0]);
      const token = bank.items?.[product];
      if (token) {
        const x = Math.round((site.x+1.48)*TILE_SIZE-8);
        const y = Math.round(site.y*TILE_SIZE - 25 - (frame & 1));
        ctx.globalAlpha = 1;
        ctx.drawImage(token,x,y,16,16);
      }
    }
    if (built) {
      if (batch?.homes && i===0) {
        stamp('quarter_pots',site.x-1.2,site.y+.28);
        stamp('town_lamp',site.x-1.5,site.y-.18);
      }
      if (job || i===1 && batch?.aid) {
        const dx=site.x+1.15,dy=site.y+1.05;
        stamp('quarter_smallShade',dx+.12,dy+.09,.9);
        stamp('company_'+id,dx,dy);
        if(job?.delivered) stamp('coffer',site.x+1.7,site.y+1.52);
      }
      const pos = walk(clock + i*2,site.x-1,site.y+1,job?1:2);
      if(!world.patrol && (daylight||job)) drawPerson(ctx,bank,resident(id,i+3),pos,live ? job?.product[0] || (i ? city.product[0] : Campaign.CITIES[id].supply[0]) : null);
    }
  }
  counters(ctx,game,world,bank,clock,row,stamp,daylight);
  hallScene(ctx,game,world,bank,row,stamp,clock);
  if(world.patrol) {
    ctx.globalAlpha=1;
    return;
  }
  if (o.started && !Relief.advanced(o) && !Town.repairNeeded(world,row)) {
    const request = Town.currentRequest(id,row);
    for (const [i,[x,y]] of request.sites.entries()) {
      const lit = o.steps & (1<<i);
      const key = request.kind === 'lights' ? lit ? 'town_lamp' : 'town_dark'
        : lit ? 'pennant' : request.kind === 'relay' && !i ? 'coffer' : Campaign.CITIES[id].art;
      stamp(key,x,y);
    }
  }
  if(batch?.homes) {
    const path=residentPath(world);
    if(path) {
      const [a,b]=path[0];
      if(daylight) {
        const shopper=deliveryPose(path,clock*.74);
        drawPerson(ctx,bank,attendant(id,3),shopper,shopper.returning?Campaign.CITIES[id].supply[0]:null);
      } else stamp('town_lamp',a+.35,b-.33,.9);
    }
  }
  for(const [i,home] of households[id].entries()) {
    const [,,,u,v,length] = home;
    const job=batch?.kind===i+1 ? Industry.current(id,row) : null;
    if(!job && (hour<6+i || hour>=19+i)) continue;
    const route=job && deliveryPath(world,i);
    const pose=route && deliveryPose(route,clock);
    const goods=job && (pose?.returning ? job.product[0] : Object.keys(job.cost)[0]);
    drawPerson(ctx,bank,resident(id,7+i),pose || walk(clock + i*3.7,u,v,length),goods);
  }
  const [x,y] = Town.MEETING;
  const dx = game.player.x / TILE_SIZE - x - 0.5, dy = game.player.y / TILE_SIZE - y - 0.5;
  const stepAside = Math.abs(dy) < 0.8 ? Math.max(0,0.87-Math.abs(dx)) * (dx>0 ? -1 : 1) : 0;
  const dir = facing(dx-stepAside,dy);
  const lead = visitorId(row,Campaign.timeDay(game));
  drawPerson(ctx,bank,resident(id,lead),{x:x+stepAside,y,dir,frame:0});
  if (daylight && o.helped >= 1) drawPerson(ctx,bank,resident(id,(lead+2)%3),walk(clock,32,13,5));
  if (daylight && o.helped >= 2) drawPerson(ctx,bank,resident(id,(lead+1)%3),walk(clock+3,37,16,4,true));
  if (hour>=9 && hour<18 && o.helped >= 3) {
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
  const job=site && Industry.plan(sw.operation.id,row,sw.cityPreview);
  const cost = site ? o.active===sw.cityPreview+1 && job ? job.cost : site.cost
    : here && Town.due(row,day) ? Town.requestGoods(sw,row) : null;
  const booth=sw.cityTarget?.kind==='coop' && Relief.COOPS[sw.operation.id].stalls[sw.cityTarget.index];
  const beside=booth && nearDistrict(game,{x:booth.to[0],y:booth.to[1]});
  const atHall=sw.cityTarget?.kind==='hall' && Watch.available(row);
  const hall=atHall && Watch.HALLS[sw.operation.id];
  const supplies=atHall ? Object.assign({},...Object.values(Watch.COSTS)) : cost;
  const wallet = supplies && Object.keys(supplies).map(key => [game.inv?.[key],game.coreOverhaul?.pocket?.[key]]);
  return [day,o.seq,o.extra,o.reserve,row.industry?.steps,row.industry?.aid,sw.cityPreview,sw.cityTarget?.index,sw.cityTarget?.kind,
    here,site && nearDistrict(game,site),hall && nearDistrict(game,hall),wallet,
    beside,o.coop?.work,o.coop?.focus,row.hall?.packet,row.hall?.shifts,row.hall?.bonus,!!sw.patrol].join('.');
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
  const output=plan.active && Industry.working(row) ? '常产暂停' : '日产 '+Campaign.stockText(...product);
  panel.appendChild(el('div','city-flavor','日税 ' + plan.tax + ' · ' + output));
  if (id==='qingyun' && !plan.index) panel.appendChild(el('small','city-hint',
    (plan.active?'米市当班':'调米市当班')+' · 宗门伙房赊粮免运费，借一罐只还一稻。'));
  if (plan.active) {
    const job=Industry.plan(id,row,plan.index);
    if (job) {
      const household=households[id][plan.index];
      const header=el('div','city-voice');
      thumbnail(header,game.sprites?.props?.['siege_company_'+id],'city-site');
      const words=el('div','city-words');
      words.appendChild(el('b','',household[0]+' · '+job.summary));
      words.appendChild(el('span','city-flavor',job.cargo+' · '+job.next));
      header.appendChild(words);
      panel.appendChild(header);
      if (plan.index) panel.appendChild(el('small','city-hint',Industry.WORKS[id].effect+'，每战限一次。'));
      if (!job.funded) {
        panel.appendChild(el('div','city-hint','停常产三日，'+(plan.index?'全税供军。':'交半税给工户。')));
        panel.appendChild(costChips(game,job.cost));
      } else if (!job.delivered) {
        panel.appendChild(el('div','city-hint','暂停常产中 · 交货后可调坊。'));
        return panel;
      }
      if(!host || !here) {
        panel.appendChild(el('small','city-hint',host?'到本坊面交。':'由房主面交。'));
      } else {
        const text=job.delivered?'领货 · '+job.cargo:'交料开工 · 三日';
        const order=button('btn-primary btn-sm city-contract',text,job.delivered?job.next:Town.materialList(job.cost),()=>{
          if(game.worlds.siege!==world) return;
          Campaign.order(game,id,plan.index,seq,day,job.delivered?'claim':'order');
          game._renderSiegeVictoryBanner?.();
        });
        panel.appendChild(order);
      }
      return panel;
    }
  }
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
  const text = request.kind==='coop' && o.started ? (o.steps ?
    '货样在手，送到'+Relief.COOPS[id].stalls[o.steps-1].name+'即可开张。' : '按路标到原料点接货。当天只开一家。') :
    o.started ? rubble ? '清掉缺口的碎石，就能继续干活了。'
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
    const mode = plan.active ? Industry.ready(row)?'取货':Industry.working(row)?'赶工':'接单' : plan.built ? '换班' : '筹建';
    const site = plan.site;
    const product = i ? Town.CITIES[id].product : Campaign.CITIES[id].supply;
    const work=plan.active && Industry.current(id,row);
    const title = [site.name,'日税 ' + plan.tax + ' 币',
      work ? work.summary+' · '+work.cargo : '日产 ' + Campaign.stockText(...product),
      plan.cost ? Town.materialList(plan.cost) : plan.active ? '到坊面交' : '免费调班，原货保留'].join('\n');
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

function shopTabs(game,w,row,day) {
  const id=w.operation.id,o=row.office;
  const panel=el('div','city-forks');
  for (const [i,s] of Relief.COOPS[id].stalls.entries()) {
    const built=Relief.open(row,i), working=o.coop.focus===i+1;
    if (!built && !Town.due(row,day)) continue;
    const change=!o.coop.built && o.steps===2-i;
    const seq=o.seq;
    const label=Relief.cargo(s);
    const pin=built ? 'coop' : o.started ? 'task' : 'help';
    const n=built ? i : !o.started ? 0 : o.steps ? i+2 : i;
    const btn=button('city-fork city-coop-'+i+(working?' working':''),'',
      (change ? '退回原料，改走这条线' : built ? Relief.status(row,i) : !o.started ? '在街坊处接下托付' : o.steps?s.finish:s.pick)+' · '+label,
      ()=>{
        if (!change) return redraw(game,w,pin,n);
        if (game.worlds.siege===w && Campaign.counter(game,id,i,seq,day,'retake').ok) redraw(game,w,'task',i);
      });
    if (change) btn.disabled=!hasSimulationAuthority(game);
    thumbnail(btn,game.sprites?.items?.[s.item],'city-good');
    const words=el('span','city-words');
    words.appendChild(el('b','',s.name));
    words.appendChild(el('small','',change ? '改走此线' : built ? Relief.status(row,i) : label));
    btn.appendChild(words);
    panel.appendChild(btn);
  }
  return panel;
}

function counterPanel(game,w,row,host,day,i) {
  const id=w.operation.id,o=row.office,seq=o.seq;
  const site=Relief.COOPS[id].stalls[i],here=nearDistrict(game,{x:site.to[0],y:site.to[1]});
  const p=o.coop, on=p.focus===i+1;
  const panel=el('div','city-district-plan');
  const head=el('div','city-plan-head');
  head.appendChild(el('b','',site.name+' · '+Relief.status(row,i)));
  head.appendChild(button('city-back','返回街区','查看街坊与作坊',()=>redraw(game,w)));
  panel.appendChild(head);
  const goods=el('div','city-voice');
  thumbnail(goods,game.sprites?.items?.[site.item],'city-site');
  const words=el('div','city-words');
  words.appendChild(el('b','',site.actor[0]+' · '+Relief.cargo(site)));
  words.appendChild(el('div','city-hint','留税 '+Relief.levy(row)+' 币 × '+Relief.DAYS+' 日 · 送出 '+p.sent[i]+' 箱'));
  goods.appendChild(words);
  panel.appendChild(goods);
  const meter=el('progress','watch-meter');
  meter.max=Relief.DAYS;
  meter.value=p.work[i];
  meter.style.cssText='display:block;width:100%;height:8px;accent-color:#e1ac5e';
  meter.title=Relief.status(row,i);
  panel.appendChild(meter);
  panel.appendChild(el('small','city-hint',row.level===2 ?
    '当班时宗门同货不足一箱便送仓。封箱、停筹、赶工均不扣税。' :
    '封箱后到此领取。开通商路可按需送仓。'));
  const actions=el('div','siege-city-choices');
  const make=(op,label,tip)=>{
    const btn=button('btn-secondary btn-sm city-counter-'+op,label,tip,()=>{
      if (game.worlds.siege!==w) return;
      Campaign.counter(game,id,i,seq,day,op);
      game._renderSiegeVictoryBanner?.();
    });
    btn.disabled=!host||!here;
    actions.appendChild(btn);
  };
  if (Relief.ready(row,i)) make('claim','领箱','整箱卸在柜台前，记得拾取。');
  if (on) make('pause','停筹','暂不扣税，保留进度和库存。');
  else make('start','调此社当班','另一社暂歇，保留进度和旧货。');
  panel.appendChild(actions);
  if (!host || !here) panel.appendChild(el('small','city-hint',host ? '走近柜台再确认。' : '由房主安排。'));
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
  if(Watch.available(row) && world.cityTarget?.kind==='hall') {
    panel.appendChild(hallDetails(game,world,row,host,day));
    hostEl.appendChild(panel);
    return;
  }
  if (world.cityTarget?.kind==='coop' && Relief.open(row,world.cityTarget.index)) {
    panel.appendChild(counterPanel(game,world,row,host,day,world.cityTarget.index));
    hostEl.appendChild(panel);
    return;
  }
  const preview = appointment(game,world,row,host,day);
  if (preview) {
    panel.appendChild(preview);
  } else if (Relief.advanced(o)) {
    const due=Town.due(row,day);
    if (!row.level) panel.appendChild(el('small','city-hint','修复工坊后可与街坊合办互助社。'));
    else {
      if (due) panel.appendChild(callout(game,world,row));
      if (due || o.coop.built) panel.appendChild(shopTabs(game,world,row,day));
      const price='每班留税 '+Relief.levy(row)+' 币，三班一箱。';
      const cue=!host?'由房主开办。':!o.started?'找街坊按 F 商议。':o.steps?'到铺前按 F 开张。':'到一处按 F 取料。';
      const msg=due ? cue+(o.coop.built?'新社开张后可调班。':price) :
        o.coop.built===3 ? '两社择一当班 · '+price : '第 '+Town.nextRequestDay(row)+' 日可再开一社。';
      panel.appendChild(el('small','city-hint',msg));
    }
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
  if(Watch.available(row)) panel.appendChild(hallButton(game,world,row,day));
  hostEl.appendChild(panel);
}

export function addTownCard(game, sh, row, info, actions, makeButton, rerender) {
  if (row.mode !== 'annex') return;
  const day = Campaign.timeDay(game), id = sh.id;
  const town = Town.CITIES[id], o = row.office;
  const task = Town.currentRequest(id,row);
  const status = o.started ? '入城续办' : o.coop?.built===3 ? '两社齐备' : Relief.advanced(o) && !row.level ? '修复工坊可开社' :
    Town.due(row,day) ? Relief.advanced(o) ? '可开互助社' : '新托付' : '第 ' + Town.nextRequestDay(row) + ' 日再访';
  const note = el('div','city-brief');
  const requestLine = el('div','city-plan-head');
  requestLine.appendChild(el('b','',o.coop?.built===3 ? '互助社 · 当班择一' : task.name + ' · ' + status));
  requestLine.appendChild(el('span','',Town.stageText(o)));
  note.appendChild(requestLine);
  if (Town.due(row,day)) note.appendChild(el('div','city-flavor',task.line));
  if (o.helped) {
    const other = o.active === 1 ? 1 : 0;
    const next = Town.districtPlan(id,row,other,day);
    const activeName = o.active ? town.districts[o.active-1].name : '待选址';
    const job=Industry.current(id,row);
    const tip = job?' · '+job.summary:next.cost ? ' · ' + next.site.name + '需 ' + Town.materialList(next.cost) : ' · 两坊可换班';
    const batch=row.industry;
    const aid=batch?.aid?' · '+Industry.WORKS[id].aid+' ×'+batch.aid:'';
    const market=id==='qingyun' && o.active===1 ? ' · 伙房赊粮免运费' : '';
    note.appendChild(el('div','city-hint',activeName+market+tip+aid));
  }
  if(Watch.available(row)) note.appendChild(el('div','city-hint',
    Watch.serviceName(id,row.hall)+' · '+Watch.status(id,row.hall,day)));
  if (o.coop?.built) {
    const line=el('div','city-hint');
    const site=Relief.COOPS[id].stalls;
    const i=o.coop.focus-1;
    line.textContent=i<0 ? '互助社停筹，余货保留' : site[i].name+' · '+Relief.cargo(site[i])+
      ' · '+Relief.status(row,i)+(Relief.fee(row)?' · 留税 '+Relief.fee(row):'');
    note.appendChild(line);
    if (row.level===2 && hasSimulationAuthority(game) && game.activeLayer==='surface') {
      const seq=o.seq;
      const ask=(k,action,label,tip)=>actions.appendChild(makeButton(label,'btn-secondary',()=>{
        if (Campaign.counter(game,id,k,seq,day,action,true).ok) rerender();
      },{title:tip}));
      for (const j of [0,1]) if (i!==j && Relief.open(row,j))
        ask(j,'start','调至'+site[j].name,Relief.cargo(site[j])+' · 当班每日留税 '+Relief.levy(row)+' 币。');
      if (i>=0) ask(i,'pause','互助停筹','暂不扣税，旧货保留。');
    }
  }
  info.appendChild(note);
  if (row.level !== 2 || o.helped < 3 || o.built !== 3 || !hasSimulationAuthority(game) || game.activeLayer !== 'surface') return;
  const alt = o.active === 1 ? 1 : 0, seq = o.seq;
  const plan = Town.districtPlan(id,row,alt,day);
  const product = alt ? town.product : Campaign.CITIES[id].supply;
  actions.appendChild(makeButton(plan.reason ? plan.reason==='in_progress'?'工单未交':'今日已调班' : '调至' + plan.site.name,'btn-secondary',() => {
    if (Campaign.assign(game,id,alt,seq,day,true).ok) rerender();
  },{ disabled: !!plan.reason, title:'日税 ' + plan.tax + ' · 日产 ' + Campaign.stockText(...product) + ' · 旧货保留' }));
}

function hallButton(game,w,row,day) {
  const p=row.hall,id=w.operation.id;
  const btn=button('city-offer city-hall-tab','','在城内指路，靠近后可办理',()=>redraw(game,w,'hall',0));
  const label=Watch.serviceName(id,p);
  const preview=p.active?'hall_'+id+'_'+p.active:'town_frame';
  thumbnail(btn,game.sprites?.props?.['siege_'+preview],'city-lantern');
  btn.appendChild(el('b','',label));
  btn.appendChild(el('small','city-hint',Watch.status(id,p,day)));
  return btn;
}

function hallDetails(game,w,row,host,day) {
  const id=w.operation.id,p=row.hall,seq=row.office.seq;
  const site=Watch.HALLS[id],here=nearDistrict(game,site);
  const box=el('div','city-district-plan');
  const header=el('div','city-plan-head');
  header.appendChild(el('b','',Watch.serviceName(id,p)));
  header.appendChild(button('city-back','返回街区','查看两坊与托付',()=>redraw(game,w)));
  box.appendChild(header);
  const push=(action,label,title,style='btn-primary btn-sm')=>{
    const choice=button(style+' city-hall-'+action,label,title,()=>{
      if(game.worlds.siege!==w) return;
      Campaign.hall(game,id,seq,day,action);
      game._renderSiegeVictoryBanner?.();
    });
    choice.disabled=!host||!here;
    return choice;
  };
  if(!host || !here) box.appendChild(el('small','city-hint',host?'跟随标记到公地面交。':'由房主安排公所，护送时可同行。'));
  if(p.active===Watch.CIVIL) {
    const title=Campaign.stockText(...site.packet);
    box.appendChild(el('div','city-plan-head',Watch.status(id,p,day)+' · '+title));
    box.appendChild(el('div','city-hint',Industry.working(row)?'赶工期间暂停筹办。':
      p.packet===Watch.CAP?'满仓，已恢复全税。':'每个常产日留下两成税，三日备齐一份。'));
    if(p.packet) {
      const actions=el('div','siege-city-choices');
      actions.appendChild(push('packet','领一份行装',title));
      if(Watch.canRush(row)) actions.appendChild(push('rush','用一份赶工','当值工单缩短一天，每单一次','btn-secondary btn-sm'));
      box.appendChild(actions);
    }
  } else if(p.active===Watch.WATCH) {
    const ready=Watch.ready(p,day);
    box.appendChild(el('b','city-flavor',Watch.status(id,p,day)));
    if(p.bonus) box.appendChild(el('small','city-hint','守备增税四分之一，余 '+p.bonus+' 个常产日。'));
    if(ready) {
      box.appendChild(el('small','city-hint',Campaign.stockText(...site.prize)+' · 90 币，无损加倍币。中途离城即撤单，五日后再接。'));
      box.appendChild(costChips(game,Watch.COSTS.patrol));
      const buttons=el('div','siege-city-choices');
      buttons.appendChild(push('patrol','领队出发','五格车甲，两次鸣锣。'));
      if(row.industry?.aid) buttons.appendChild(push('reinforce','调援令出发','另耗本城一次调援，车甲加二，多鸣锣一次。','btn-secondary btn-sm'));
      box.appendChild(buttons);
    }
  }
  for(const [action,kind] of [['civil',Watch.CIVIL],['ward',Watch.WATCH]]) {
    const plan=Watch.proposal(row,action,day);
    if(!plan) continue;
    const civil=kind===Watch.CIVIL;
    const text=(p.built&kind?'改回':p.active?'改建':'建')+(civil?site.civil:site.ward);
    const note=civil?'两成税换行装或加快工期':'护送成功增税五日，另收军资';
    const choice=push(action,'',text+' · '+Town.materialList(plan.cost),'city-fork');
    thumbnail(choice,game.sprites?.props?.['siege_hall_'+id+'_'+kind],'city-site');
    const phrase=el('div','city-words');
    phrase.appendChild(el('b','',text));
    phrase.appendChild(el('small','city-hint',note));
    phrase.appendChild(costChips(game,plan.cost));
    choice.appendChild(phrase);
    box.appendChild(choice);
  }
  box.appendChild(el('small','city-hint',p.active?'换用保留原物资，启用当日不可改建。':'两处共用一块公地，每日可换一次。'));
  return box;
}

const localStaff={
  qingyun:[['吴九娘','施粥人','F'],['阮顺水','押船手','M'],['田雨','米商','F']],
  xuantian:[['江珺','茶博士','F'],['陶衡','押剑使','M'],['焦玉','茶农','F']],
  mojia:[['伍起','修械师','M'],['戚荻','机车卫','F'],['徐迁','货郎','M']],
  chiyan:[['丰榕','炉工','M'],['辛素','巡火哨','F'],['卫薪','挑夫','M']],
  baigu:[['叶半夏','义医','F'],['黎桢','守夜人','M'],['宋灵','药农','F']],
  cybertianting:[['祁向辰','检修师','M'],['风弦','星航卫','F'],['石海','星矿工','M']],
};
function attendant(id,kind) {
  const key='hall-'+id+'-'+kind;
  if(!citizens.has(key)) {
    const [name,role,gender]=localStaff[id][kind-1];
    citizens.set(key,{id:key,name,role,gender});
  }
  return citizens.get(key);
}
function hallScene(ctx,game,world,bank,row,stamp,clock) {
  if(!Watch.available(row)) return;
  const id=world.operation.id,site=Watch.HALLS[id],h=row.hall;
  const {x,y}=site;
  const px=game.player.x/TILE_SIZE-.5,py=game.player.y/TILE_SIZE-.5;
  const night=game.timeOfDay<6 || game.timeOfDay>19;
  const alpha=Math.abs(px-x)<=1 && py<y && py>y-1.8 ? .56 : 1;
  stamp('quarter_smallShade',x+.08,y+.11,.8);
  if(!h.active) {
    stamp('town_frame',x,y,alpha);
    return;
  }
  const ward=h.active===Watch.WATCH;
  stamp('hall_'+id+'_'+h.active,x,y,world.patrol?.step<1.2 ? .46 : alpha);
  if(night) {
    if(ward && (id==='qingyun'||id==='xuantian')) for(const dx of [-41,39]) lightWick(stamp,x,y,dx,69,alpha);
    else if(!ward && ['qingyun','xuantian','baigu'].includes(id)) lightWick(stamp,x,y,36,61,alpha);
    else lightWick(stamp,x,y,0,43,.6*alpha);
  }
  if(ward && h.bonus) stamp('pennant',x+1,y);
  if(!ward && h.packet) {
    stamp('quarter_crate',x+.85,y+.44);
    if(h.packet>1) stamp('coffer',x+1.25,y+.8);
  }
  const road=Watch.route(world,h.victories%2);
  const assistant=attendant(id,h.active);
  if(!world.patrol) {
    const ready=Watch.ready(h,Campaign.timeDay(game));
    if(ready) {
      stamp('wagon_west_0',x+.85,y+.63);
      stamp('pennant',x+.92,y-.25);
    }
    if(ward || !night || h.packet) {
      const stride=ward?7:4;
      const visit=road && deliveryPose(road.slice(0,stride),clock*.8);
      const cargo=ward?null:h.packet?site.packet[0]:null;
      if(visit) drawPerson(ctx,bank,assistant,visit,cargo);
    }
    return;
  }
  const p=world.patrol, at=Watch.pose(world);
  if(!at) return;
  const {n,end}=at;
  for(let i=n+2;i<Math.min(n+10,end);i+=2) {
    const [a,b]=at.road[i], [u,v]=at.road[i+1];
    const dir=facing(u-a,v-b);
    stamp('trail_'+dir,a,b-.34,.82-(i-n)*.035);
  }
  const [a,b]=at.road[end];
  stamp('pennant',a,b);
  if(p.signal>0) for(const [u,v] of Watch.approaches(world)) {
    stamp('field_fire',u,v-.1,.88+.11*Math.sin(clock*7));
  }
  const step=game.a11y?.lowFx ? 0 : Math.floor(p.step*5);
  const pace=step%2;
  stamp('quarter_smallShade',at.x+.03,at.y+.1,.75);
  stamp('wagon_'+at.dir+'_'+pace,at.x,at.y);
  if(night) lightWick(stamp,at.x,at.y,0,32,.8);
  const tail=Math.max(0,p.step-.87);
  const j=Math.floor(tail), [tx,ty]=at.road[j], [ux,uy]=at.road[j+1]||[tx,ty];
  if(p.step>=.72) drawPerson(ctx,bank,assistant,{
    x:tx+(ux-tx)*(tail-j), y:ty+(uy-ty)*(tail-j), frame:step%4,dir:at.dir,
  },null);
  const top=Math.round((at.y+.5)*TILE_SIZE-32);
  const left=Math.round((at.x+.5)*TILE_SIZE-4*Watch.maxHp(p));
  for(let i=0;i<Watch.maxHp(p);i++) {
    const alert=p.held && p.damage>2 && i===p.hp-1 && !game.a11y?.lowFx && Math.sin(clock*10)<0;
    const chip=bank.props[i<p.hp && !alert?'siege_glass':'siege_iron'];
    if(chip) ctx.drawImage(chip,left+8*i,top,8,8);
  }
}
