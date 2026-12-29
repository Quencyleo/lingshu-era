// 门人心愿。生活事件由主机记录，来访占用两人的实际行动时间。
import { hasSimulationAuthority, registerNetCommand, registerSyncChannel, dispatchNetCommand } from './coreRegistry.js';
import { registerModuleState } from './saveMigrator.js';
import { BUILDINGS, ITEMS } from './config.js';
import { ensureEntityAppearance, normalizeAppearance } from './characterAppearance.js';

const MAX_PEOPLE = 120;
const MAX_STORIES = 4;
const VISIT_SECONDS = 7;
const NEAR = 6 * 32;
const NAMES = {
  plants: '种植', mining: '开矿', construction: '营造', crafting: '采伐',
  intellectual: '研习', melee: '习武', shooting: '射击', social: '杂务',
};
const STORIES = {
  craft:  { title: '偷师一招', line: '手上这门活，想再学深些。' },
  rescue: { title: '救命之恩', line: '那天伸手扶我的人，我还欠一句谢谢。' },
  grief:  { title: '故人的旧物', line: '有些事，想找个人陪我说一说。' },
  fire:   { title: '围炉未尽', line: '昨夜说到一半的故事，想听个结尾。' },
  tired:  { title: '歇下这副担子', line: '这几日太累，能留点工夫喘口气吗？' },
  meet:   { title: '初来乍到', line: '遇见好几回，还没坐下来好好聊过。' },
  mend:   { title: '把话说开', line: '上回失约，碰了面都不知说什么好。' },
  battle: { title: '生死一线', line: '刚才那一仗还在心里，想跟同袍对一遍招。' },
};
const PLANS = ['offer', 'now', 'free', 'practice', 'alone', 'shift'];
const source = { source: 'sectLives' };
const number = (n, max = 100) => Number.isFinite(n) ? Math.max(0, Math.min(max, n)) : 0;
const integer = (n, max = 1e9) => Math.floor(number(n, max));
const dayOf = g => integer(g.day) || 1;
const text = (s, max = 80) => typeof s === 'string' ? s.slice(0, max) : '';
const life = d => text(d?.lifeId);
const canAct = d => !!(d && d.hp > 0 && !d.dead && !d.isSiegeEngine && !d.temporary && !d.isTemporary &&
  !d._isAllyReinforcement && !d.isAllyReinforcement && !d._temporaryAlly && life(d));
const atHome = d => canAct(d) && !d.away && !d.onExpedition && !d.inSiege && !d._podLanding;
const distance = (a,b) => Math.hypot(a.x-b.x, a.y-b.y);
const involved = (story, id) => story.who === id || story.peer === id;
const hasStory = (state, id) => state.stories.some(story => involved(story, id));
const assigned = story => story.plan === 'now' || story.plan === 'free';
const practiceGoal = story => story.plan === 'alone' ? 48 : 24;
const nextDay = (g,n) => dayOf(g) + n;
const occupation = skill => Object.hasOwn(NAMES, skill) ? skill : '';
const empty = () => ({ next:1, stories:[], rows:[], announced:0 });
const byPerson = new WeakMap();
const sessions = new WeakMap();
const remote = new WeakMap();
const transfers = new WeakMap();

// 留下真正达成的第一件实物或第一处旧址。每类至多一笔，字段顺序为
// [日子, 物品或设施, 数量, 可选地块横坐标, 可选纵坐标]，不复制整个人物或图像。
const FIRSTS = Object.freeze({
  cellar:'酒坊落成', pill:'首炉灵丹', cook:'第一次掌勺', crop:'初次收成', build:'初次营造',
  craft:'首张工单', stone:'初次凿山', aid:'救护同门',
});
const firstKinds = Object.keys(FIRSTS);
const isPill = id => typeof id==='string' && /^(?:pill_|.*_(?:pill|elixir|tonic)$)/.test(id);
const coordinate = x => Number.isSafeInteger(x) && Math.abs(x) <= 1000000;
function readFirst(kind, value) {
  if (!Object.hasOwn(FIRSTS,kind) || !Array.isArray(value)) return null;
  const [day,id,n,x,y] = value;
  const catalog = kind==='cellar' || kind==='build' ? BUILDINGS : ITEMS;
  if (typeof id!=='string' || !Object.hasOwn(catalog,id) || !Number.isSafeInteger(day) || day<1 ||
      !Number.isSafeInteger(n) || n<1 || n>100000 || (kind==='pill' && !isPill(id)) ||
      (kind==='aid' && id!=='bandage') || (kind==='cellar' && id!=='artisan_keg')) return null;
  const row = coordinate(x) && coordinate(y) ? [day,id,n,x,y] : [day,id,n];
  if (kind==='aid' && row.length===5 && text(value[5],24)) row.push(text(value[5],24));
  return row;
}

export function recordDiscipleFirst(g,d,kind,id,quantity=1,tile=null) {
  if (!g || !hasSimulationAuthority(g) || g.activeLayer!=='surface' || !atHome(d) ||
      !g.disciples?.includes(d) || (d.layer && d.layer!=='surface')) return false;
  // 工单的丹药分类也收录干芝、茶和符纸，第一次炼成丹药须有真正的成丹。
  if (kind==='pill' && !isPill(id)) kind='craft';
  const stamp=readFirst(kind,[dayOf(g),id,quantity,tile?.x,tile?.y,tile?.peer]);
  if (!stamp) return false;
  const row=person(session(g),d);
  if (!row || row.firsts?.[kind]) return false;
  (row.firsts??={})[kind]=stamp;
  return true;
}

// 名册只展示实际完工的设施。封顶时以房间重建前后同一位置的专精为准，
// 可由最后一根梁、最后一道门或最后一只酿酒桶触发，邻室的普通家具不会抢名。
export function recordDiscipleBuild(g,d,tile,priorRooms,currentRooms) {
  const b=tile?.building, def=BUILDINGS[b?.id];
  if (!d || !def || b.blueprint || b.hostile || b.townOwned || !(b.hp>0)) return;
  const wall=def.isWall || def.isDoor || def.blocksHostileOnly || /_(?:wall|gate|door)$/.test(b.id);
  if (wall || b.id==='artisan_keg') {
    const offsets=wall ? [[1,0],[-1,0],[0,1],[0,-1]] : [[0,0]];
    for (const [dx,dy] of offsets) {
      const key=(tile.x+dx)+','+(tile.y+dy);
      const room=currentRooms?.get(key);
      if (room?.specialty!=='cellar' || !room.sheltered || !room.hasDoor ||
          priorRooms?.get(key)?.specialty==='cellar') continue;
      recordDiscipleFirst(g,d,'cellar','artisan_keg',1,{x:tile.x+dx,y:tile.y+dy});
      break;
    }
  } else if (!def.isFence && !b.id.endsWith('_floor')) {
    recordDiscipleFirst(g,d,'build',b.id,1,tile);
  }
}

function cleanRow(r) {
  const row = { id:text(r?.id) };
  if (occupation(r?.job)) {
    row.job = r.job;
    row.effort = number(r.effort);
    row.worked = integer(r.worked);
  }
  if (r?.firsts) for (const kind of firstKinds) {
    const entry=readFirst(kind,r.firsts[kind]);
    if (entry) (row.firsts??={})[kind]=entry;
  }
  if (r?.until) row.until = integer(r.until);
  if (r?.seen) row.seen = text(r.seen);
  if (r?.mastery && occupation(r.mastery.job)) {
    row.mastery = { job:r.mastery.job, rank:integer(r.mastery.rank, 3) };
  }
  if (r?.echo) {
    const e = r.echo;
    row.echo = { label:text(e.label,16), peer:text(e.peer), until:integer(e.until),
      mood:number(e.mood,14) - number(-e.mood,14), speed:number(e.speed,.14),
      linked:!!e.linked, hurt:!!e.hurt };
  }
  if (Array.isArray(r?.log)) row.log = r.log.slice(0,3).map(m =>
    ({ day:integer(m?.day), label:text(m?.label,16), peer:text(m?.peer,24), line:text(m?.line,52) }));
  if (r?.wish && Object.hasOwn(STORIES, r.wish.kind)) {
    row.wish = { kind:r.wish.kind, day:integer(r.wish.day), peer:text(r.wish.peer), from:text(r.wish.from,24) };
  }
  return row;
}

// 持久层只保留人物索引、承诺与结果，不持有实体、路径或界面对象。
function clean(raw) {
  const s = empty();
  s.next = Math.max(1, integer(raw?.next));
  s.announced = integer(raw?.announced);
  const ids = new Set();
  if (Array.isArray(raw?.rows)) for (const entry of raw.rows.slice(0, MAX_PEOPLE)) {
    const row = cleanRow(entry);
    if (!row.id || ids.has(row.id)) continue;
    ids.add(row.id);
    s.rows.push(row);
  }
  if (Array.isArray(raw?.stories)) for (const story of raw.stories.slice(0, MAX_STORIES)) {
    const who = text(story?.who), peer = text(story?.peer), id = integer(story?.id);
    if (!id || !ids.has(who) || who === peer || !Object.hasOwn(STORIES, story?.kind) ||
        !PLANS.includes(story.plan) || hasStory(s, who) || s.stories.some(x => x.id === id)) continue;
    const job = occupation(story.job);
    if ((story.kind === 'craft' && !job) || (story.plan === 'alone' && story.kind !== 'craft')) continue;
    if (!peer && story.kind !== 'craft' && story.kind !== 'grief' && story.kind !== 'tired') continue;
    if (story.plan === 'practice' && (!job || story.kind !== 'craft')) continue;
    if (peer && (!ids.has(peer) || hasStory(s,peer))) continue;
    s.stories.push({ id, who, peer, job, kind:story.kind, from:text(story.from,24), plan:story.plan,
      free:!!story.free, day:integer(story.day), until:integer(story.until),
      spent:number(story.spent, VISIT_SECONDS), practice:number(story.practice, 48) });
    s.next = Math.max(s.next, id + 1);
  }
  return s;
}

function session(g) {
  let rt = sessions.get(g);
  if (!g.sectLives) g.sectLives = empty();
  if (rt?.state === g.sectLives) return rt;
  const state = g.sectLives;
  rt = { state, people:new Map(), rows:new Map(state.rows.map(r => [r.id,r])),
    visits:new Map(), crossing:new Map(), wait:0, quiet:0 };
  sessions.set(g, rt);
  rebuild(g, rt);
  return rt;
}

function person(rt, d) {
  const id = life(d);
  let r = rt.rows.get(id);
  if (!r && rt.rows.size < MAX_PEOPLE && id) {
    r = { id };
    rt.state.rows.push(r);
    rt.rows.set(id,r);
  }
  return r;
}

function rebuild(g, rt) {
  rt.people.clear();
  for (const d of g.disciples || []) if (canAct(d)) rt.people.set(life(d),d);
  rt.visits.clear();
  for (const story of rt.state.stories) {
    if (!assigned(story)) continue;
    const a = rt.people.get(story.who), b = rt.people.get(story.peer);
    if (!a || (story.peer && !b)) continue;
    const visit = { story, a, b, first:false, second:false, waited:0, retry:0 };
    rt.visits.set(story.who,visit);
    if (b) rt.visits.set(story.peer,visit);
  }
  for (const d of rt.people.values()) bindEffects(g, rt, d);
}

registerModuleState('sect_lives', {
  version:1, defaultState:empty, serialize:g => clean(g.sectLives),
  hydrate(g,state) {
    g.sectLives = clean(state);
    remote.delete(g);
    transfers.delete(g);
    sessions.delete(g);
    if (hasSimulationAuthority(g)) session(g);
  },
}, source);

function jobOf(d) {
  const state = d.state || '';
  if (/种植区|灵田|野果/.test(state)) return 'plants';
  if (/采矿|开凿/.test(state)) return 'mining';
  if (/营造|修缮/.test(state)) return 'construction';
  if (/伐木|采伐/.test(state)) return 'crafting';
  if (/研习|科研/.test(state)) return 'intellectual';
  if (/习武|演武|激战|迎敌|集火|狩猎/.test(state)) {
    return (d.skills?.shooting || 0) > (d.skills?.melee || 0) ? 'shooting' : 'melee';
  }
  if (/清扫|归仓|灭火/.test(state)) return 'social';
  return '';
}

// 只有实体工作完成、攻击命中或研习推进时才传入；赠礼、战后结算和师徒被动经验均不计。
export function observeDuty(g,d,amount) {
  if (!hasSimulationAuthority(g) || g.activeLayer !== 'surface' || !atHome(d) || !(amount > 0)) return;
  const job = jobOf(d);
  if (!job) return;
  const rt = session(g), row = person(rt,d);
  if (!row) return;
  const effort = number(amount,16);
  const story = rt.state.stories.find(s => s.who === row.id);
  if (story?.job === job && (story.plan === 'practice' || story.plan === 'alone')) {
    story.practice = Math.min(practiceGoal(story), story.practice + effort);
  }
  if (row.job !== job || row.worked + 1 < dayOf(g)) row.effort = 0;
  row.job = job;
  row.worked = dayOf(g);
  row.effort = number((row.effort || 0) + effort * (1 + .25 * number(d.passions?.[job],2)));
}

function desire(g, rt, d, kind, peer, from = '') {
  const r = person(rt,d), day = dayOf(g);
  if (!r || r.wish?.kind === 'grief') return;
  if (kind !== 'grief' && kind !== 'rescue' && ((r.until || 0) > day || r.wish || hasStory(rt.state,r.id))) return;
  r.wish = { kind, day, peer:life(peer), from:text(from,24) };
}

export function observeEncounter(g, a, b, kind) {
  if (!hasSimulationAuthority(g) || !atHome(a) || !atHome(b) || a === b) return;
  if (kind === 'rescue') desire(g, session(g), b, 'rescue', a);
  else if (kind === 'battle') desire(g, session(g), a, 'battle', b);
  else if (kind === 'campfire') desire(g, session(g), a, 'fire', b);
}

function bond(g, a, b) {
  if (!a || !b) return null;
  const key = String(a.id) < String(b.id) ? a.id+'|'+b.id : b.id+'|'+a.id;
  return g.sectKinship?.pairs?.[key];
}

function peerFor(g,rt,a,job) {
  let chosen = null, best = -Infinity;
  for (const b of rt.people.values()) {
    if (b === a || !atHome(b) || hasStory(rt.state,life(b))) continue;
    const row = rt.rows.get(life(b));
    if (row?.wish || row?.until > dayOf(g)) continue;
    const coach = g.sectKinship?.mentors?.[a.id]?.mentorId === b.id;
    const score = (coach ? 42 : 0) + number(bond(g,a,b)?.friendship) * .4 +
      (job ? number(b.skills?.[job],20) * 3 : 0) + (b.traits?.includes('kind') ? 9 : 0) -
      Math.min(45, distance(a,b) / 18);
    if (score > best) { best = score; chosen = b; }
  }
  return chosen;
}

const idle = d => /^(宗门休整|篝火夜话|屋檐避雨)$/.test(d.state) && !d.drafted && !d.mentalBreak;
function firstMeeting(g,rt,a,dt) {
  if (!idle(a) || rt.rows.get(life(a))?.log) { rt.crossing.delete(life(a)); return; }
  let best = null, distanceTo = 97;
  for (const b of rt.people.values()) {
    if (b === a || !atHome(b) || !idle(b) || hasStory(rt.state,life(b)) || rt.rows.get(life(b))?.log) continue;
    const dist = distance(a,b);
    if (dist < distanceTo) { distanceTo = dist; best = b; }
  }
  if (!best) { rt.crossing.delete(life(a)); return; }
  const old = rt.crossing.get(life(a));
  const seconds = old?.peer === life(best) ? old.seconds + dt : dt;
  rt.crossing.set(life(a), { peer:life(best), seconds });
  if (seconds >= 4) desire(g,rt,a,'meet',best);
}

function propose(g,rt,dt) {
  const day = dayOf(g), state = rt.state;
  if (state.stories.length >= MAX_STORIES || rt.quiet > 0) return;
  let best = null;
  for (const d of rt.people.values()) {
    if (!atHome(d) || hasStory(state,life(d))) continue;
    const row = person(rt,d);
    if (!row) continue;
    const old = d.keepsakes?.[0];
    if (old?.lifeId && row.seen !== old.lifeId) {
      row.seen = text(old.lifeId);
      if (day - old.day <= 4) desire(g,rt,d,'grief',null,old.fromName);
    }
    if (row.wish && row.wish.day + 3 < day) delete row.wish;
    const urgent = ['grief','rescue'].includes(row.wish?.kind);
    if (!urgent && row.until > day) continue;
    if (!row.wish) {
      const low = Math.min(d.needs?.rest ?? 100,d.needs?.recreation ?? 100,d.mood ?? 100) < 36;
      if (row.echo?.hurt && rt.people.has(row.echo.peer)) desire(g,rt,d,'mend',rt.people.get(row.echo.peer));
      else if (low && row.worked >= day-1) desire(g,rt,d,'tired',null);
      else if (row.worked >= day-1 && row.effort >= 12) desire(g,rt,d,'craft',null);
      else firstMeeting(g,rt,d,dt);
    }
    const w = row.wish;
    if (!w) continue;
    const b = w.peer ? rt.people.get(w.peer) : peerFor(g,rt,d,w.kind === 'craft' ? row.job : '');
    if (w.peer && (!atHome(b) || b === d)) { delete row.wish; continue; }
    if (b && hasStory(state,life(b))) continue;
    if (w.kind === 'craft' && !row.job) { delete row.wish; continue; }
    const score = (urgent ? 10 : w.kind === 'mend' || w.kind === 'tired' ? 5 : 1) +
      (day-w.day) + (row.log ? 0 : 2) + number(row.effort)*.01;
    if (!best || score > best.score) best = { score,d,b,row,w };
  }
  if (!best) return;
  const { d,b,row,w } = best;
  if (b && !person(rt,b)) return;
  const story = { id:state.next++, who:life(d), peer:life(b), kind:w.kind, from:w.from,
    job:w.kind === 'craft' ? row.job : '', day, until:day+3, plan:'offer', free:false, spent:0, practice:0 };
  state.stories.push(story);
  delete row.wish;
  row.effort = 0;
  const peerRow = rt.rows.get(life(b));
  if (peerRow?.wish?.peer === life(d) && peerRow.wish.kind === w.kind) delete peerRow.wish;
  rt.quiet = 16;
  d.bubble = { text:STORIES[w.kind].line, timer:3.8 };
  if (state.announced !== day) {
    state.announced = day;
    g.toast?.(d.name+'有话想说，见「门人 · 心愿」','good');
  }
}

function available(g,d) {
  if (!atHome(d) || d.downed || d.drafted || d.draftOrder || d.moveTarget || d.holdPosition ||
      d.activeOrder || d.siegeOrder || d.tacticalOrder || d.mentalBreak || d.mentalState?.active ||
      d._haulCarrying || d.hp < .45 * (d.maxHp || d.hp) || (d.needs?.hunger ?? 100) <= 15 ||
      d._aiTask?.kind === 'rescue' || d._aiTask?.kind === 'bed' ||
      ['extinguish','haul_to_stockpile'].includes(d._aiTask?.zoneTask?.action || d.activeZoneTask?.action) ||
      (d.role === 'soldier' && (['hold','charge'].includes(g.squadOrder) ||
        (g.squadOrder === 'follow' && (!g.player || distance(g.player,d)>200))))) return false;
  if (d.workPriorities?.doctor > 0) {
    for (const other of g.disciples) {
      if (other !== d && atHome(other) && other.hp < other.maxHp*.4 && distance(d,other) < 320) return false;
    }
  }
  return Number.isFinite(d.x) && Number.isFinite(d.y);
}

const schedule = (d,h) => d?.schedule?.[h] || 'anything';
function awake(d,h,free) {
  const mode = schedule(d,h);
  return mode !== 'sleep' && (!free || mode !== 'work');
}
function canMeet(g,v) {
  const h = Math.floor(g.timeOfDay ?? 12)%24;
  if (v.a.role === 'soldier' && v.b && g.squadOrder === 'follow' && (!g.player || distance(g.player,v.b)>200)) return false;
  return available(g,v.a) && awake(v.a,h,v.story.free) &&
    (!v.b || (available(g,v.b) && awake(v.b,h,v.story.free)));
}

// 接在征召、撤离、交战与巡守之后。来访者走已有的寻路逻辑，主人只在近处等候。
// 两边本帧都真正让出了行动，才在随后一次同门模拟中推进会面。
export function runDiscipleVisit(g,d,dt,stepToDuty,speed) {
  const rt = sessions.get(g);
  const v = rt?.visits.get(life(d));
  if (!v || rt.state !== g.sectLives || g.activeLayer !== 'surface' || !hasSimulationAuthority(g) ||
      !assigned(v.story) || v.story.until <= dayOf(g) || v.retry > 0 || !canMeet(g,v)) return false;
  const { a,b,story } = v;
  if (d !== a && d !== b) return false;
  const dist = b ? distance(a,b) : 0;
  if (d === b && dist > 120) return false;
  if (d === a && dist > 42) {
    if (!g.worlds?.surface || typeof stepToDuty !== 'function') return false;
    d.state = '赴约 · '+b.name;
    stepToDuty(g,g.worlds.surface,d,b.x,b.y,Math.max(0,speed*dt));
  } else {
    d.state = dist > 42 ? '等候 · '+a.name :
      !b ? '独自静坐' : story.kind === 'craft' ? '同门传习' : story.kind === 'grief' ? '追思故人' : '同门谈心';
    if (b && dist > 1) {
      const other = d === a ? b : a;
      const dx = other.x-d.x, dy = other.y-d.y;
      d.facing = Math.atan2(dy,dx);
      d.facingDir = Math.abs(dx)>Math.abs(dy) ? (dx>0 ? 'east' : 'west') : (dy>0 ? 'south' : 'north');
    }
  }
  if (d === a) v.first = true;
  else v.second = true;
  return true;
}

function advanceVisit(g,v,dt) {
  if (v.retry > 0) v.retry = Math.max(0,v.retry-dt);
  const { a,b,story } = v;
  if (v.first && (!b || (v.second && distance(a,b) <= 42)) && canMeet(g,v)) {
    if (story.spent === 0 && b) {
      a.bubble = { text:STORIES[story.kind].line, timer:3 };
      b.bubble = { text:story.kind === 'craft' ? '来，看我的手。' : '慢慢说，我听着。', timer:3 };
    }
    story.spent = Math.min(VISIT_SECONDS,story.spent+dt);
    v.waited = 0;
  } else if (v.first || v.second) {
    // 阻路、遇敌、临时征召：不能让门人一直等在原地。
    v.waited += dt;
    if (v.waited >= 7) { v.retry = 12; v.waited = 0; }
  }
  v.first = v.second = false;
}

function bindEffects(g,rt,d) {
  const row = rt.rows.get(life(d)), e = row?.echo;
  if (!row?.mastery && !e) { byPerson.delete(d); return; }
  const peer = rt.people.get(e?.peer);
  const effect = e && e.until > dayOf(g) ? e : null;
  byPerson.set(d, { effect, peer, mastery:row.mastery });
}

function nearPeer(d,fx) {
  return fx.effect?.linked && atHome(fx.peer) && atHome(d) && distance(d,fx.peer) <= NEAR;
}
export function lifeWorkRate(d) {
  const fx = byPerson.get(d);
  if (!fx) return 1;
  const bonus = fx.mastery && fx.mastery.job === jobOf(d) ? .04*fx.mastery.rank : 0;
  const e = fx.effect;
  return 1 + bonus + (e && (!e.linked || nearPeer(d,fx)) ? e.speed : 0);
}
export function lifeThought(d) {
  const fx = byPerson.get(d), e = fx?.effect;
  if (!e) return null;
  return { label:e.label, delta:e.mood + (nearPeer(d,fx) ? 3 : 0) };
}

function remember(g,rt,d,peer,label,line,echo,cooldown) {
  const row = rt.rows.get(life(d));
  row.log ||= [];
  row.log.unshift({ day:dayOf(g), label, line, peer:text(peer?.name,24) });
  row.log.length = Math.min(3,row.log.length);
  row.until = nextDay(g,cooldown);
  row.effort = 0;
  if (echo) {
    row.echo = { ...echo, label, peer:life(peer) };
    d.mood = number((d.mood ?? 70) + echo.mood);
  }
  bindEffects(g,rt,d);
}

function rapportGain(s,free) {
  return (free ? 14 : 10) + (s.kind === 'mend' || s.kind === 'rescue' ? 5 : 0);
}

function finish(g,rt,s,a,b,outcome,record) {
  const row = rt.rows.get(s.who);
  rt.state.stories.splice(rt.state.stories.indexOf(s),1);
  rt.visits.delete(s.who);
  rt.visits.delete(s.peer);
  const success = outcome === 'done', solo = s.plan === 'alone' || !b;
  const craft = s.kind === 'craft';
  const title = STORIES[s.kind].title;
  let label, line, echo, relation = 0;
  if (success) {
    const fatigue = s.kind === 'tired' || s.kind === 'grief';
    relation = solo ? 0 : rapportGain(s,s.free);
    echo = { until:nextDay(g,3), mood:solo ? 5 : s.free ? 10 : 7, linked:!solo, speed:solo ? .05 : .12 };
    label = craft ? NAMES[s.job]+'有成' : s.kind === 'grief' ? '释怀' :
      s.kind === 'rescue' ? '涌泉相报' : s.kind === 'mend' ? '冰释前嫌' : solo ? '重整精神' : '意气相投';
    if (craft) {
      const rank = row.mastery?.job === s.job ? row.mastery.rank : 0;
      row.mastery = { job:s.job, rank:Math.min(3,rank+1) };
      if (canImproveSkill(a,s.job)) a.skills[s.job] += 1;
      line = '练成'+NAMES[s.job]+'专长，相关工速 +'+4*row.mastery.rank+'%';
    } else {
      line = s.kind === 'grief' ? '把与'+s.from+'的往事讲完了' :
        s.kind === 'rescue' ? '向救命恩人当面道了谢' :
        s.kind === 'mend' ? '一道解开了上回失约的心结' :
        s.kind === 'battle' ? '重走一遍险招，记住了彼此的步法' :
        s.kind === 'tired' ? '歇过这一阵，心里踏实多了' :
        s.kind === 'fire' ? '总算等到了炉边故事的结尾' : '在山门里多了一个能说话的人';
    }
    for (const actor of solo ? [a] : [a,b]) if (actor.needs) {
      actor.needs.rest = number((actor.needs.rest ?? 70) + (fatigue ? 32 : 10));
      actor.needs.recreation = number((actor.needs.recreation ?? 70) + (s.free ? 30 : 20));
    }
  } else if (outcome === 'shift') {
    label = '赶工失约';
    line = b ? '为了赶工，没能赴约' : '暂且搁下自己的打算';
    echo = { until:nextDay(g,3), mood:-6, speed:.1, linked:false, hurt:!!b };
    relation = b ? -6 : 0;
  } else {
    const promised = s.plan !== 'offer';
    label = promised ? '未遂的约定' : '搁下心愿';
    line = promised ? '错过了约定的日子' : '这阵子没能腾出时间';
    echo = { until:nextDay(g,promised ? 3 : 1), mood:promised ? -5 : -2,
      speed:0, linked:false, hurt:!!(promised && b) };
    relation = promised && b ? -4 : 0;
  }
  const companion = success && solo ? null : b;
  remember(g,rt,a,companion,label,line,echo,success ? 3 : 2);
  if (companion) {
    const reply = success ? { ...echo, mood:echo.mood-1 } : { ...echo, speed:0, hurt:false, mood:echo.mood+1 };
    const replyLine = success && craft ? '教过的手艺，终于有了成果' : line;
    remember(g,rt,b,a,label,replyLine,reply,success ? 3 : 2);
  }
  record(g,a,companion,{ label, title, line, relation, id:s.id });
  if (success || outcome === 'shift') {
    g.addLog?.('【'+title+'】'+a.name+(companion ? '与'+b.name : '')+' · '+line, success ? 'good' : 'warn');
    a.bubble = { text:success ? line : '等忙完这一阵吧。', timer:3.5 };
  }
}

function canImproveSkill(a,job) {
  return Number.isInteger(a.skills?.[job]) && a.skills[job] >= 0 && a.skills[job] < 20;
}

function syncRoster(g,rt) {
  const live = (g.disciples || []).filter(canAct);
  if (live.length !== rt.people.size || live.some(d => rt.people.get(life(d)) !== d)) rebuild(g,rt);
  rt.state.rows = rt.state.rows.filter(row => {
    if (!rt.people.has(row.id)) {
      rt.rows.delete(row.id);
      rt.crossing.delete(row.id);
      return false;
    }
    if (row.echo?.until <= dayOf(g)) {
      delete row.echo;
      bindEffects(g,rt,rt.people.get(row.id));
    }
    return true;
  });
}

export function stepSectLives(g,dt,record) {
  if (!hasSimulationAuthority(g) || g.activeLayer !== 'surface' || !(dt > 0) || !Number.isFinite(dt)) return;
  if (transfers.has(g)) inheritStories(g,record);
  const rt = session(g);
  rt.wait -= dt;
  rt.quiet = Math.max(0,rt.quiet-dt);
  const scan = rt.wait <= 0;
  if (scan) { rt.wait = .75; syncRoster(g,rt); }
  for (const s of [...rt.state.stories]) {
    const a = rt.people.get(s.who), b = rt.people.get(s.peer);
    if (!canAct(a) || (s.peer && !canAct(b))) {
      rt.state.stories.splice(rt.state.stories.indexOf(s),1);
      rt.visits.delete(s.who);
      rt.visits.delete(s.peer);
      if (canAct(a)) remember(g,rt,a,b,'未竟之约','同门已不在山门，约定就此作罢',null,1);
      continue;
    }
    if (s.plan === 'shift' || s.until <= dayOf(g)) {
      finish(g,rt,s,a,b,s.plan === 'shift' ? 'shift' : 'expired',record);
      continue;
    }
    if (s.plan === 'offer') continue;
    if (assigned(s)) {
      const v = rt.visits.get(s.who);
      if (!v) continue;
      advanceVisit(g,v,Math.min(.25,dt));
      if (s.spent + 1e-6 < VISIT_SECONDS) continue;
      if (s.kind === 'craft') {
        rt.visits.delete(s.who);
        rt.visits.delete(s.peer);
        s.plan = 'practice';
        s.until = nextDay(g,4);
        a.bubble = { text:'得亲手再试一试。', timer:3 };
        g.addLog?.('【传习】'+a.name+'学完了招式，接下来要亲自'+NAMES[s.job]+'。','good');
        continue;
      }
    } else if (s.practice < practiceGoal(s)) continue;
    finish(g,rt,s,a,b,'done',record);
  }
  if (scan) propose(g,rt,.75);
}

function overlap(a,b) {
  return Array.from({length:24},(_,h) => awake(a,h,true) && (!b || awake(b,h,true)));
}

const valid = p => Number.isSafeInteger(p?.id) && p.id > 0 && typeof p.who === 'string' &&
  p.who.length > 0 && p.who.length <= 80 && ['now','free','alone','shift'].includes(p.plan);

function decide(g,p) {
  if (!hasSimulationAuthority(g)) return { ok:false, reason:'host_only' };
  if (!valid(p) || g.activeLayer !== 'surface') return { ok:false, reason:'unavailable' };
  const s = g.sectLives?.stories?.find(x => x.id === p.id && x.who === p.who);
  if (!s || s.plan !== 'offer' || s.until <= dayOf(g)) return { ok:false, reason:'closed' };
  const a = g.disciples.find(d => life(d) === s.who), b = s.peer && g.disciples.find(d => life(d) === s.peer);
  if (!atHome(a) || (s.peer && !atHome(b))) return { ok:false, reason:'away' };
  if (p.plan === 'alone' && s.kind !== 'craft') return { ok:false, reason:'unavailable' };
  if (p.plan === 'free' && !overlap(a,b).some(Boolean)) return { ok:false, reason:'schedule' };
  if (['now','free'].includes(p.plan) && s.kind === 'craft' && !s.peer) return { ok:false,reason:'unavailable' };
  s.plan = p.plan;
  if (s.plan === 'alone') s.peer = '';
  s.free = s.plan === 'free';
  s.until = nextDay(g,s.plan === 'alone' ? 4 : 3);
  s.spent = s.practice = 0;
  rebuild(g,session(g));
  a.bubble = { text:s.plan === 'shift' ? '知道了。' : s.plan === 'alone' ? '我自己来！' :
    s.free ? '等闲下来再聚。' : '我这就去。', timer:3 };
  return { ok:true, id:s.id, plan:s.plan };
}

registerNetCommand('sect_lives:decide', {
  domain:'colony', syncChannel:'sect_lives', rateLimitMs:150,
  validate(_g,p) { return valid(p); },
  executeHost:decide,
}, source);

// 唯一的交互入口。客机只提出方案，人数、对象、时限、关系和成果均以主机为准。
export function chooseSectPlan(g,story,plan) {
  return dispatchNetCommand(g,'sect_lives:decide',{ id:story?.id, who:story?.who, plan });
}

// 同步只传心愿所需的肖像索引和排班。优先保证所有当事人都在同一帧内，
// 不在客机套用主机存档，也不按重名或重用的门人编号转移人生记录。
const AP_FIELDS = ['seed','gender','lineageIdx','bodyIdx','faceIdx','skinIdx','hairIdx','hairColIdx',
  'browIdx','eyeIdx','eyeColIdx','featIdx','outfitIdx'];
const MODES = ['anything','work','joy','sleep'];
const WIRE_PEOPLE = 16;
function peopleFor(g,state) {
  const key = d => {
    const s = state.stories.find(x => involved(x,life(d)));
    return !s ? 5 : (s.plan === 'offer' ? 0 : 2) + (s.who === life(d) ? 0 : 1);
  };
  return (g.disciples || []).filter(canAct).sort((a,b) => key(a)-key(b));
}
function serializeHost(g) {
  // 迁移回调先于权威标志切换；首个权威模拟步完成身份校验后再发布。
  if (transfers.has(g)) return null;
  const state = clean(g.sectLives);
  const roster = peopleFor(g,state);
  const people = roster.slice(0,WIRE_PEOPLE);
  const ids = new Set(people.map(life));
  state.rows = state.rows.filter(r => ids.has(r.id));
  for (const s of state.stories) {
    s.spent = Math.floor(s.spent*10)/10;
    s.practice = Math.floor(s.practice);
  }
  const cards = people.map(d => {
    const ap = normalizeAppearance(ensureEntityAppearance(d));
    const hours = Array.from({length:24},(_,h) => Math.max(0,MODES.indexOf(schedule(d,h)))).join('');
    const s = state.stories.find(x => x.who === life(d));
    const other = s?.peer || state.rows.find(r => r.id === life(d))?.echo?.peer;
    const b = people.find(x => life(x) === other);
    const relation = bond(g,d,b);
    const memory = relation?.sharedMemories?.[0];
    return [life(d),text(String(d.id)),text(d.name,24),AP_FIELDS.map(k => ap[k]),hours,
      integer(d.mood,100),integer(d.needs?.rest ?? 70,100),integer(d.needs?.recreation ?? 70,100),
      text(d.state,22), integer(relation?.friendship,100), atHome(d),text(d.role,24),
      memory ? [integer(memory.day),text(memory.label,16),text(memory.text,72)] : null,
      integer(d.age,120), text(d.adulthoodId,32), d.weapon === 'crossbow' ? 2 : d.weapon === 'bow' ? 1 : 0];
  });
  return { state, cards, total:roster.length, day:dayOf(g), hour:integer(g.timeOfDay,23), home:g.activeLayer==='surface' };
}
function hydrateGuest(g,data) {
  if (hasSimulationAuthority(g) || !Array.isArray(data?.cards)) return;
  transfers.delete(g);
  const people = [];
  for (const c of data.cards.slice(0,WIRE_PEOPLE)) {
    if (!Array.isArray(c) || !text(c[0]) || !Array.isArray(c[3]) || people.some(d => life(d) === c[0])) continue;
    const appearance = normalizeAppearance(Object.fromEntries(AP_FIELDS.map((k,i) => [k,c[3][i]])));
    people.push({ lifeId:text(c[0]), id:text(c[1]), name:text(c[2],24), appearance,
      schedule:Array.from({length:24},(_,i) => MODES[text(c[4],24)[i]] || 'anything'),
      mood:integer(c[5],100), needs:{ rest:integer(c[6],100), recreation:integer(c[7],100) },
      state:text(c[8],22), friendship:integer(c[9],100), away:!c[10], hp:1, role:text(c[11],24),
      age:integer(c[13],120), adulthoodId:text(c[14],32), weapon:c[15] === 2 ? 'crossbow' : c[15] === 1 ? 'bow' : '',
      recent:Array.isArray(c[12]) ? {day:integer(c[12][0]),label:text(c[12][1],16),text:text(c[12][2],72)} : null });
  }
  g.sectLives = clean(data.state);
  sessions.delete(g);
  remote.set(g,{ people, total:integer(data.total,MAX_PEOPLE), day:integer(data.day), hour:integer(data.hour,23), home:!!data.home });
}
function inheritStories(g,record) {
  const old = transfers.get(g);
  transfers.delete(g);
  const present = (g.disciples || []).filter(canAct);
  const matched = new Map(), used = new Set();
  for (const person of old.people) {
    if (!atHome(person) || !person.name || !person.role) continue;
    const same = d => d.name === person.name && d.role === person.role;
    let target = present.find(d => life(d) === life(person));
    if (!target && old.total === old.people.length &&
        old.people.filter(same).length === 1 && present.filter(same).length === 1) {
      target = present.find(same);
    }
    if (atHome(target) && same(target) && !used.has(life(target))) {
      matched.set(life(person),target);
      used.add(life(target));
    }
  }
  const state = clean(g.sectLives);
  state.rows = state.rows.filter(r => matched.has(r.id));
  for (const row of state.rows) {
    row.id = life(matched.get(row.id));
    for (const key of ['wish','echo']) if (row[key]?.peer) {
      const peer = matched.get(row[key].peer);
      if (peer) row[key].peer = life(peer);
      else delete row[key];
    }
  }
  state.stories = state.stories.filter(s => {
    const a = matched.get(s.who), b = matched.get(s.peer);
    if (!a || (s.peer && !b)) return false;
    const card = old.people.find(d => life(d) === s.who);
    if (b && card.friendship) record(g,a,b,{ inherited:card.friendship, recent:card.recent });
    s.who = life(a);
    s.peer = life(b);
    return true;
  });
  g.sectLives = state;
  sessions.delete(g);
}

registerSyncChannel('sect_lives', {
  intervalSec:1.5, serializeHost, hydrateGuest,
  onHostMigrate(g,isNowHost) {
    sessions.delete(g);
    if (isNowHost && remote.has(g)) transfers.set(g,remote.get(g));
    else transfers.delete(g);
    remote.delete(g);
  },
}, source);

export function pendingSectLives(game) {
  return game?.sectLives?.stories?.filter(s => s.plan === 'offer').length || 0;
}

export function sectLivesTab(game) {
  const count = pendingSectLives(game);
  return count ? '心愿 · '+count : '心愿';
}

const esc = x => String(x ?? '').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
  .replaceAll('"','&quot;').replaceAll("'",'&#39;');
const face = (ui,d,dir) => {
  const url = ui._getPortraitUrlForDir?.({ ...d },dir);
  return url ? '<img src="'+esc(url)+'" alt="" decoding="async">' : '<b>'+esc(d.name?.[0])+'</b>';
};
const stageLabel = s => !s ? '' : s.plan === 'offer' ? '等答复' :
  s.plan === 'shift' ? '返工' : assigned(s) ? '赴约中' : '练习中';
const BAR = (value,max,title) => '<progress aria-label="'+esc(title)+'" max="'+max+'" value="'+
  number(value,max)+'"></progress>';
function hours(a,b,hour) {
  const matches = overlap(a,b);
  const label = (b ? '共同空闲' : '空闲')+' · '+matches.filter(Boolean).length+'小时';
  const spans = matches.map((yes,h) => '<i class="'+(yes ? 'sl-open ' : '')+(hour===h ? 'sl-current' : '')+
    '" title="'+h+'时 · '+(yes ? '空闲' : '工作或睡眠')+'"></i>').join('');
  return '<div class="sl-hours"><span>'+label+'</span><div role="img" aria-label="'+label+'，当前'+
    hour+'时">'+spans+'</div><span>'+hour+'时</span></div>';
}

function actions(s,a,b,enabled) {
  function action(id,title,hint,locked=false) {
    return '<button type="button" data-plan="'+id+'" '+(!enabled || locked ? 'disabled' : '')+'><strong>'+
      title+'</strong><small>'+hint+'</small></button>';
  }
  const relax = !b;
  const free = overlap(a,b).some(Boolean);
  const pair = s.kind !== 'craft' || b;
  const opts = [];
  if (pair) {
    opts.push(action('now', relax ? '准假歇息' : '现在赴约', relax ? '歇息 7 秒 · 心情 +5' : '相聚 7 秒 · 交情 +'+rapportGain(s,false)));
    opts.push(action('free', relax ? '闲时歇息' : '相约闲时', free ?
      (relax ? '只用空闲 · 恢复更多雅趣' : '共同空闲 7 秒 · 交情 +'+rapportGain(s,true)) : '需先调整排班', !free));
  }
  if (s.kind === 'craft') opts.push(action('alone','自行摸索','独自练习 · 需双倍工作量'));
  opts.push(action('shift','先赶工', '工速 +10% · 心情 −6'+(b ? ' · 交情 −6' : '')));
  return '<div class="sl-actions">'+opts.join('')+'</div>';
}

function storyDetail(s,a,b,now) {
  const title = s.kind === 'craft' && !b ? '独门心得' : STORIES[s.kind].title;
  const quote = s.kind === 'craft' ? '我想把'+NAMES[s.job]+'这门活学扎实。' :
    s.kind === 'grief' ? '我又想起'+s.from+'了。' : STORIES[s.kind].line;
  const enabled = now.home && atHome(a) && (!b || atHome(b));
  const deadline = '第'+Math.max(1,s.until-1)+'日结束前';
  let heading = title+' · '+stageLabel(s);
  let note = '', body = '';
  if (s.plan === 'offer') {
    heading = title+' · '+deadline+'答复';
    note = s.kind === 'craft' ? '还需亲自'+NAMES[s.job]+'。成功后专长工速 +4%，最多三阶。' :
      b ? '赴约后，三天内两人在六格内共事，工速各 +12%。' : '留出独处时间，恢复精力与雅趣。';
    body = actions(s,a,b,enabled);
  } else if (assigned(s)) {
    heading = (s.free ? '闲时之约' : b ? '结伴赴约' : '独自歇息')+' · '+deadline;
    note = '收起面板继续模拟。征召、救人和睡眠优先。';
    body = '<div class="sl-progress">'+BAR(s.spent,VISIT_SECONDS,'已相聚秒数')+s.spent.toFixed(1)+' / 7 秒</div>';
  } else if (s.plan === 'shift') {
    note = '回到营地继续赶工。';
  } else {
    heading = '学以致用 · '+deadline;
    note = '让'+a.name+'继续'+NAMES[s.job]+'，只有亲自动手才算。';
    const goal = practiceGoal(s);
    body = '<div class="sl-progress">'+BAR(s.practice,goal,'实际工作进度')+Math.floor(100*s.practice/goal)+'%</div>';
  }
  const warning = !now.home ? '回到地表再做安排' : !enabled ? '等外出的门人归来' :
    assigned(s) && (a.role === 'soldier' || b?.role === 'soldier') ? '让掌门靠近同伴，护卫须解除征召并在随行范围内赴约。' : '';
  return '<div class="sl-title">'+esc(heading)+'</div><div class="sl-quote">「'+esc(quote)+'」</div>'+
    (s.plan === 'offer' || assigned(s) ? hours(a,b,now.hour) : '')+
    '<div class="sl-note">'+esc(warning || note)+'</div>'+body;
}

function firstEntry(kind, value) {
  const tuple=readFirst(kind,value);
  if (!tuple) return null;
  const [day,id,n,x,y,peer]=tuple;
  const target=kind==='aid' ? peer || '同门' :
    kind==='cellar' ? '曲香酒坊' : kind==='build' ? BUILDINGS[id].name : ITEMS[id].name+' ×'+n;
  return {kind,day,id,x,y,peer,target,title:FIRSTS[kind]};
}

function firstEntries(row) {
  if (!row?.firsts) return [];
  // 同日优先显示落成与开炉，读档和客机不受对象键插入顺序影响。
  return firstKinds.map(kind=>firstEntry(kind,row.firsts[kind]))
    .filter(Boolean).sort((a,b)=>b.day-a.day);
}

// 用人物终身编号关联，不能把同名门人或客机的本地名册移作业绩来源。
export function discipleHighlight(g,d) {
  const members=g?.sectLives?.rows;
  if (!life(d) || !Array.isArray(members)) return null;
  return firstEntries(members.find(r=>r.id===life(d)))[0] || null;
}

function firstGallery(g,row,d) {
  const entries=firstEntries(row);
  if (!entries.length) return '';
  const cards=entries.map(e=>{
    const locate=e.x!=null && g.activeLayer==='surface' && typeof g.panCameraToTile==='function';
    const url=g.sprites?.getItemDataUrl?.(e.id);
    const icon=url ? '<img src="'+esc(url)+'" alt="">' : '';
    const inner=icon+'<span><small>第'+e.day+'日 · '+esc(e.title)+'</small><strong>'+esc(e.target)+'</strong></span>';
    if (!locate) return '<div>'+inner+'</div>';
    return '<button type="button" data-first="'+e.kind+'" title="回看旧址 · '+e.x+'，'+e.y+'">'+inner+
      '<small>旧址</small></button>';
  });
  return '<section class="sl-gallery" aria-label="个人事迹"><b>'+esc(d.name)+'的足迹</b><div>'+cards.join('')+'</div></section>';
}

function journal(row,day) {
  const e = row?.echo, m = row?.mastery;
  const entries = (row?.log || []).map(r => '<li><time>第'+r.day+'日</time><strong>'+
    esc(r.label)+'</strong><span>'+esc((r.peer ? r.peer+' · ' : '')+r.line)+'</span></li>').join('');
  let effects = '';
  if (m) effects += '<span>'+NAMES[m.job]+'专长 · +'+m.rank*4+'%</span>';
  if (e?.until > day) effects += '<span>'+esc(e.label)+' · 心情 '+(e.mood>0?'+':'')+e.mood+
    (e.speed ? ' · '+(e.linked ? '相邻' : '')+'工速 +'+Math.round(e.speed*100)+'%' : '')+
    ' · 余'+(e.until-day)+'日</span>';
  return (effects ? '<div class="sl-effects">'+effects+'</div>' : '')+
    (entries ? '<ul class="sl-journal" aria-label="近事">'+entries+'</ul>' : '');
}

function panel(ui,g,now,state,selected) {
  const id = life(selected);
  const s = state.stories.find(x => involved(x,id));
  const a = (s && now.people.find(d => life(d) === s.who)) || selected;
  const row = state.rows.find(r => r.id === id);
  const b = now.people.find(d => life(d) === (s ? s.peer : row?.echo?.peer));
  const rapport = integer(now.guest ? a.friendship : bond(g,a,b)?.friendship,100);
  function actor(d,dir) {
    return '<div class="sl-actor">'+face(ui,d,dir)+'<strong>'+esc(d.name)+'</strong><small>'+
      esc(d.state || '静候差遣')+'</small>'+(s ? '<div class="sl-energy"><span>精力</span>'+
      BAR(d.needs?.rest ?? 70,100,d.name+'精力')+'<span>'+integer(d.needs?.rest ?? 70,100)+'</span></div>' : '')+'</div>';
  }
  const link = b ? '<div class="sl-link"><span>交情 '+rapport+'</span>'+BAR(rapport,100,'交情')+
    '<small>'+(s ? (s.kind === 'rescue' ? '受助 · 施救' : '发起 · 同行') : '相伴')+'</small></div>' : '';
  const detail = s ? storyDetail(s,a,b,now) : '<div class="sl-title">'+esc(a.name)+' · 近况</div>'+
    '<div class="sl-vitals">'+[['心情',a.mood],['精力',a.needs?.rest],['雅趣',a.needs?.recreation]]
      .map(([label,n]) => '<label>'+label+BAR(n ?? 70,100,label)+'</label>').join('')+'</div>'+
    '<div class="sl-note">'+(row?.until>now.day ? '这几天想按自己的步调生活。' :
      row?.job ? '近日常做'+NAMES[row.job]+'。让门人按分工行动，留意他们的请求。' :
      '让门人相遇、劳作或互相照料，心愿会在日常中萌生。')+'</div>';
  const recent = now.guest ? a.recent : bond(g,a,b)?.sharedMemories?.[0];
  const memory = s && recent ? '<div class="sl-memory"><strong>'+esc(recent.label)+'</strong><span>'+
    esc(recent.text)+'</span></div>' : '';
  return '<div class="sl-scene">'+actor(a,b ? 'east' : 'south')+link+(b ? actor(b,'west') : '')+'</div>'+
    detail+memory+firstGallery(g,row,selected)+journal(row,now.day);
}

function currentView(g,state) {
  if (hasSimulationAuthority(g)) {
    const people = peopleFor(g,state);
    return { people,total:people.length,day:dayOf(g),hour:integer(g.timeOfDay,23),home:g.activeLayer==='surface' };
  }
  return { guest:true, people:[], total:0, ...remote.get(g) };
}

export function renderSectLives(ui,body) {
  const g = ui.game;
  const root = document.createElement('section');
  root.className = 'sect-lives';
  root.setAttribute('aria-label','门人心愿');
  body.appendChild(root);
  let previous = '', request = null;
  let selectedLife = ui._selectedSectLifeId;
  delete ui._selectedSectLifeId;
  function draw() {
    const state = g.sectLives || empty(), now = currentView(g,state);
    const { people } = now;
    if (!people.length) {
      root.innerHTML = '<p>'+(now.guest ? '等候山门传来近况。' : '招募门人后，在此听他们的心愿。')+'</p>';
      return;
    }
    const selected = (selectedLife && people.find(d => life(d)===selectedLife)) ||
      people.find(d => String(d.id) === String(ui._selectedDiscipleId)) || people[0];
    selectedLife=life(selected);
    const story = state.stories.find(s => involved(s,life(selected)));
    const key = JSON.stringify([now.day,now.hour,now.home,life(selected),state.stories,
      state.rows.find(r => r.id === life(selected)),people.map(d => [d.id,d.state,Math.floor(d.mood)])]);
    if (key === previous) return;
    previous = key;
    const focus = document.activeElement;
    const focusId = root.contains(focus) ? focus?.dataset?.person : null;
    const focusGo = root.contains(focus) ? focus?.dataset?.go : null;
    const focusPlan = root.contains(focus) ? focus?.dataset?.plan : null;
    const menu = root.querySelector('.sl-menu');
    const offset = menu?.scrollTop || 0, left = menu?.scrollLeft || 0;
    const tab = people.map((d,i) => {
      const s = state.stories.find(x => involved(x,life(d)));
      const label = s ? (s.who === life(d) ? stageLabel(s) : '同行') : d.state || '静候差遣';
      return '<button type="button" data-person="'+i+'" aria-pressed="'+(d===selected)+'">'+face(ui,d,'south')+
        '<span><strong>'+esc(d.name)+'</strong><small class="'+(s?.plan==='offer'?'sl-gold':'')+'">'+
        esc(label)+'</small></span></button>';
    }).join('');
    const count = now.total>people.length ? '近况 '+people.length+'/'+now.total : sectLivesTab(g);
    root.innerHTML = '<style>'+STYLE+'</style><div class="sl-top"><strong>'+count+'</strong><span>第'+
      now.day+'日</span><div role="status" tabindex="-1"></div>'+
      (now.guest ? '<small>同门共议</small>' :
        '<button type="button" data-go="work">分工</button><button type="button" data-go="schedule">作息</button>')+
      '</div><div class="sl-wrap"><div class="sl-menu" role="group" aria-label="选择门人">'+tab+
      '</div><div class="sl-panel">'+panel(ui,g,now,state,selected)+'</div></div>';
    const next = root.querySelector('.sl-menu');
    next.scrollTop = offset;
    next.scrollLeft = left;
    const status = root.querySelector('[role="status"]');
    if (request && request.id === story?.id && story.plan === 'offer') status.textContent = '已送往山门';
    for (const el of root.querySelectorAll('[data-person]')) {
      const target = people[Number(el.dataset.person)];
      el.addEventListener('click',() => { ui._selectedDiscipleId = target.id; selectedLife=life(target); draw(); });
      if (focusId !== null && focusId !== undefined && el.dataset.person === focusId) el.focus({preventScroll:true});
    }
    for (const el of root.querySelectorAll('[data-first]')) {
      el.addEventListener('click',()=>{
        if (g.activeLayer!=='surface' || root.isConnected===false || ui.game!==g) return;
        const row = g.sectLives?.rows?.find(r=>r.id===life(selected));
        const entry = firstEntry(el.dataset.first,row?.firsts?.[el.dataset.first]);
        if (entry?.x==null || typeof g.panCameraToTile!=='function') return;
        ui.closeModal?.();
        g.panCameraToTile(entry.x,entry.y,selected.name+' · 第'+entry.day+'日 '+entry.title);
      });
    }
    for (const el of root.querySelectorAll('[data-go]')) {
      if (focusGo === el.dataset.go) el.focus({preventScroll:true});
      el.addEventListener('click',() => ui.openModal?.('colony',el.dataset.go));
    }
    for (const el of root.querySelectorAll('[data-plan]')) {
      if (focusPlan === el.dataset.plan) el.focus({preventScroll:true});
      el.addEventListener('click',() => {
        const result = chooseSectPlan(g,story,el.dataset.plan);
        if (!result?.ok) {
          status.textContent = result?.reason === 'schedule' ? '需要共同空闲时段' : '安排已变，请查看最新近况';
          return;
        }
        request = result.pending ? { id:story.id } : null;
        previous = '';
        draw();
        const live = root.querySelector('[role="status"]');
        live.textContent = result.pending ? '已送往山门' : '已作安排';
        live.focus({preventScroll:true});
      });
    }
  }
  draw();
  if (g.multiplayer?.connected && root.isConnected) {
    const refresh = () => {
      if (!root.isConnected || ui.currentModal !== 'colony' || ui.currentTab !== 'lives') return;
      draw();
      setTimeout(refresh,1300);
    };
    setTimeout(refresh,1300);
  }
}

const STYLE = `
.sect-lives{--mint:#96e0c6;--gold:#f3ce88;--paper:#f1e6cf;--muted:#b5c5c6;--rule:#42565a;color:var(--paper);line-height:1.5;font-size:14px}
.sect-lives *{box-sizing:border-box}
.sect-lives button{border:1px solid transparent;background:none;color:inherit;cursor:pointer;line-height:1.45;font:inherit;padding:6px 10px;border-radius:5px}
.sect-lives button:hover:not(:disabled),.sect-lives button[aria-pressed=true]{background:#233d40;border-color:#668077}
.sect-lives button:focus-visible{outline:2px solid var(--gold);outline-offset:-2px}
.sect-lives button:disabled{cursor:default;opacity:.53}
.sect-lives small{display:block;font-size:12px;color:var(--muted)}
.sect-lives img{display:block;object-fit:contain;image-rendering:pixelated}
.sect-lives .sl-top{display:flex;align-items:center;gap:10px;color:var(--muted);margin:0 0 6px}
.sect-lives .sl-top strong,.sect-lives .sl-gold{color:var(--gold)}
.sect-lives .sl-top div{margin-right:auto;color:var(--mint)}
.sect-lives .sl-top button{border-color:var(--rule);padding:4px 12px}
.sect-lives .sl-wrap{display:grid;grid-template-columns:clamp(148px,20%,212px) minmax(0,1fr);gap:14px}
.sect-lives .sl-menu{display:flex;flex-direction:column;gap:4px;overflow:auto;max-height:clamp(265px,57vh,620px)}
.sect-lives .sl-menu button{display:flex;align-items:center;gap:9px;padding:6px;text-align:left}
.sect-lives .sl-menu span,.sect-lives .sl-menu strong,.sect-lives .sl-menu small{display:block;white-space:nowrap;max-width:100%;overflow:hidden;text-overflow:ellipsis}
.sect-lives .sl-menu img{width:48px;height:48px;border-radius:50%;background:#12262c;box-shadow:0 0 0 1px var(--rule)}
.sect-lives .sl-panel{display:flex;flex-direction:column;align-items:stretch;gap:8px;min-width:0;text-align:center;background:radial-gradient(ellipse at 50% 0%,#24434977,transparent 72%);padding:4px 12px 8px}
.sect-lives .sl-scene{display:flex;align-items:center;justify-content:center;gap:clamp(10px,3vw,48px)}
.sect-lives .sl-actor{display:grid;justify-items:center;min-width:0;overflow-wrap:anywhere}
.sect-lives .sl-actor img{width:clamp(84px,16vh,128px);max-width:100%;aspect-ratio:1;object-fit:contain;border-radius:50%;box-shadow:0 0 0 2px #877a58,0 0 0 5px #233235;margin:6px 0 8px}
.sect-lives .sl-energy{display:flex;align-items:center;gap:6px;font-size:12px;color:var(--muted);margin-top:4px}
.sect-lives .sl-energy progress{width:clamp(30px,5vw,72px)}
.sect-lives .sl-memory{display:flex;align-items:center;justify-content:center;gap:12px;border-top:1px solid var(--rule);padding:10px 0 2px;color:var(--muted);font-size:13px}
.sect-lives .sl-memory strong{flex-shrink:0;color:var(--gold)}
.sect-lives .sl-memory span{overflow-wrap:anywhere;text-align:left}
@media(min-height:760px){.sect-lives .sl-panel{gap:13px}.sect-lives .sl-actions button{padding:11px 6px}}
.sect-lives .sl-link{width:clamp(72px,16%,148px);color:var(--mint)}
.sect-lives progress{display:block;appearance:none;border:0;width:100%;height:6px;background:#30464d;accent-color:var(--mint);border-radius:5px;overflow:hidden}
.sect-lives progress::-webkit-progress-bar{background:#30464d}
.sect-lives progress::-webkit-progress-value{background:var(--mint)}
.sect-lives .sl-link progress{margin:6px 0}
.sect-lives .sl-title{font-size:16px;color:var(--gold);border-top:1px solid var(--rule);padding-top:9px}
.sect-lives .sl-quote{font-size:16px;overflow-wrap:anywhere}
.sect-lives .sl-hours,.sect-lives .sl-progress,.sect-lives .sl-vitals{display:flex;align-items:center;justify-content:center;gap:10px;color:var(--muted);font-size:12px}
.sect-lives .sl-hours div{display:flex;align-items:center;width:min(46%,300px);gap:2px}
.sect-lives .sl-hours i{flex:1;height:8px;background:#374c53;border-radius:2px}
.sect-lives .sl-hours i:nth-child(6n){margin-right:3px}
.sect-lives .sl-hours .sl-open{background:#6eb89f}
.sect-lives .sl-hours .sl-current{height:16px;background:var(--gold)}
.sect-lives .sl-vitals label{width:24%}
.sect-lives .sl-vitals progress{margin-top:5px}
.sect-lives .sl-progress progress{width:56%;height:10px}
.sect-lives .sl-note{font-size:13px;color:var(--muted)}
.sect-lives .sl-actions{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(190px,100%),1fr));gap:7px}
.sect-lives .sl-actions button{border-color:var(--rule);padding:8px;background:#17252d;color:var(--mint)}
.sect-lives .sl-actions button:first-child{background:#204139;border-color:#538977;color:#d6f5df}
.sect-lives .sl-actions button:last-child{color:#efb68c}
.sect-lives .sl-effects{display:flex;flex-wrap:wrap;justify-content:center;gap:8px;color:var(--mint);font-size:13px}
.sect-lives .sl-journal{padding:0;margin:4px 0 0;list-style:none;text-align:left;color:var(--muted);font-size:12px}
.sect-lives .sl-journal li{display:grid;grid-template-columns:auto auto minmax(0,1fr);gap:10px;overflow-wrap:anywhere;border-top:1px solid var(--rule);padding:5px 0}
.sect-lives .sl-journal strong{color:var(--gold)}
.sect-lives .sl-gallery{display:flex;align-items:center;gap:10px;border-top:1px solid var(--rule);padding-top:6px;min-width:0;text-align:left}
.sect-lives .sl-gallery>b{font-size:12px;color:var(--gold);max-width:88px;overflow-wrap:anywhere;flex:none}
.sect-lives .sl-gallery>div{display:flex;flex-wrap:wrap;align-items:center;gap:3px 9px;min-width:0}
.sect-lives .sl-gallery>div>:is(button,div){display:flex;align-items:center;gap:7px;padding:3px 5px;text-align:left;font-size:13px}
.sect-lives .sl-gallery img{width:32px;height:32px}
.sect-lives .sl-gallery small{font-size:11px}
.sect-lives .sl-gallery button>small{color:var(--mint);flex:none;border-bottom:1px solid var(--rule)}
@media(max-height:660px){.sect-lives .sl-gallery>div{max-height:105px;overflow:auto}.sect-lives .sl-panel{gap:5px}}
@media(max-width:760px){
.sect-lives .sl-wrap{grid-template-columns:minmax(0,1fr);gap:8px}
.sect-lives .sl-menu{flex-direction:row;max-height:none}
.sect-lives .sl-menu button{flex-shrink:0;max-width:156px}
.sect-lives .sl-top{gap:5px;font-size:12px;flex-wrap:wrap}
.sect-lives .sl-panel{padding:4px}
.sect-lives .sl-actions{grid-template-columns:repeat(auto-fit,minmax(min(130px,100%),1fr))}
}
`;
