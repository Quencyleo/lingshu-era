// 百艺行功。每一脉由实际经历点亮，按模拟时间消退，不依赖墙钟或读档时间。
import { CROPS, ITEMS, REALMS, PASTORAL_DISH_BUFFS } from './config.js';
import { registerModuleState } from './saveMigrator.js';

export const DISCIPLINES = Object.freeze({
  field: { name: '灵耕', icon: 'rice', hint: '采野果灵草、收割、垂钓或牧养', tone: '#95d58c' },
  forge: { name: '百工', icon: 'steel_bearing', hint: '砍倒树木、采矿、建成建筑或制作', tone: '#ffc978' },
  sword: { name: '问剑', icon: 'flying_sword', hint: '亲自退敌、守关或攻取城池', tone: '#ff997e' },
  road: { name: '远游', icon: 'void_crystal', hint: '探新地、访奇观、掘遗迹或打捞古舰', tone: '#98c7ff' },
});
const paths = Object.keys(DISCIPLINES);
const perSecond = [0.20, 0.36, 0.62, 0.88, 1.68, 3.60, 7.40];
// 每次突破拿到余下三成与新神通。小周天直接从当前进度派生，不另存叠加属性。
const CYCLES = [2, 3, 4, 5, 8, 12, 16];
export function trainingCycle(p) {
  const i = p.realm || 0, cur = REALMS[i], next = REALMS[i + 1], count = CYCLES[i];
  if (!count || !cur || !next) return { count: 0, done: 0, hp: 0, qi: 0, dmg: 0, speed: 0 };
  const done = Math.min(count - 1, Math.floor(Math.max(0, p.cult || 0) * count / cur.reqCult));
  const gain = (key, step) => Math.round((next[key] - cur[key]) * 0.7 * step / (count - 1));
  return {
    done, count,
    need: Math.ceil((done + 1) * cur.reqCult / count),
    hp: gain('maxHp', done), qi: gain('maxQi', done),
    dmg: gain('dmgBonus', done), speed: gain('speedBonus', done),
  };
}
const SEC_PER_DOSE = 480;
const MAX_DOSES = 3;
const LANE_LIMIT = 180;
const REGION_HISTORY = 72;
const clamp = (v, max) => Number.isFinite(v) ? Math.min(max, Math.max(0, v)) : 0;

// 不自动选用高价灵植。每种收成只有一个明确去向，处方可用同类当季原料替换。
export const INFUSIONS = Object.freeze({
  stock: {
    name: '百蔬羹', color: '#a4dc92', icon: 'turnip_jade', note: '行功时气血缓回',
    inputs: ['rice', 'turnip_jade', 'green_bean', 'cauliflower_jade', 'spring_potato', 'golden_corn',
      'crimson_tomato', 'jade_pumpkin', 'purple_eggplant', 'honey_yam', 'autumn_bokchoy', 'winter_root'],
  },
  tea: {
    name: '花果露', color: '#e5aeec', icon: 'violet_grape', note: '行功时道心缓回',
    inputs: ['spring_berry', 'peach_fruit', 'sun_melon', 'star_blueberry', 'frost_cranberry',
      'violet_grape', 'frost_plum', 'ancient_immortal_fruit', 'void_starfruit', 'spirit_tea_leaf', 'sweet_gem_berry'],
  },
  tonic: {
    name: '生息散', color: '#80ced9', icon: 'lingzhi', note: '行功时灵气缓回',
    inputs: ['lingzhi', 'icelotus', 'bloodginseng', 'star_flower', 'quantum_shroom',
      'cyberwheat', 'jade_garlic', 'flame_pepper', 'sun_flower'],
  },
});
const cropUses = new Map(Object.entries(INFUSIONS).flatMap(([key, d]) => d.inputs.map(id => [id, key])));
export const cultivationUse = id => INFUSIONS[cropUses.get(id)] || null;

// 后三境消耗加工品，避免屯一种基础作物就能跳过全套产业。
const catalysts = [
  {}, { wood: 2 }, { spirit_stone: 1 },
  { pill_qi: 1 }, { pill_qi: 2, spirit_stone: 2 },
  { pill_foundation: 1, chip: 1 }, { pill_foundation: 1, alloy_plate: 1, spirit_stone: 3 },
];

function fresh() {
  return { pulses: { field: 0, forge: 0, sword: 0, road: 0 }, queue: [], medicine: null, triumph: null, path: [], total: 0, brews: 0 };
}
function normalize(raw, player) {
  const state = fresh();
  if (!raw || typeof raw !== 'object') return state;
  state.medicine = normalizeMedicine(raw.medicine);
  const t = raw.triumph;
  if ((t?.realm === 5 || t?.realm === 6) && (!player || t.realm === player.realm) &&
      Number.isFinite(t.left) && t.left > 0 && t.left <= SEC_PER_DOSE) {
    state.triumph = { realm: t.realm, left: t.left };
  }
  state.total = clamp(raw.total, 1e9);
  state.brews = Math.floor(clamp(raw.brews, 1e7));
  for (const key of paths) state.pulses[key] = clamp(raw.pulses?.[key], LANE_LIMIT);
  if (Array.isArray(raw.queue)) for (const dose of raw.queue.slice(0, MAX_DOSES)) {
    if (!cropUses.has(dose?.crop) || !clamp(dose.left, SEC_PER_DOSE)) continue;
    state.queue.push({ crop: dose.crop, left: dose.left, grade: Math.floor(clamp(dose.grade, 6)) });
  }
  if (Array.isArray(raw.path)) state.path = raw.path.slice(-REGION_HISTORY).filter(k =>
    typeof k === 'string' && /^(surface|cavern):-?\d{1,7},-?\d{1,7}$/.test(k));
  return state;
}
export function practice(game) {
  const st = game.cultivationPath ??= fresh();
  if (st.triumph && game.player && st.triumph.realm !== game.player.realm) st.triumph = null;
  return st;
}

// 只由本人的秘境或星战胜利结算调用。远游按普通脉处理，凯旋不参与化药、击杀或同行加成。
export function grantTriumph(game) {
  const realm = game?.player?.realm;
  if (realm !== 5 && realm !== 6) return '';
  practice(game).triumph = { realm, left: SEC_PER_DOSE };
  pulse(game, 'road', LANE_LIMIT);
  const note = `凯旋行功 · 远游已启，同境药膳配三脉，行功提速15%（${SEC_PER_DOSE}秒，本境内有效）`;
  game.addLog?.(note, 'gold');
  return note;
}
registerModuleState('cultivation_path', {
  version: 1, defaultState: fresh, serialize: g => normalize(g.cultivationPath, g.player),
  hydrate(game, state) { game.cultivationPath = normalize(state); },
}, { source: 'cultivationPath' });

export function pulse(game, key, seconds) {
  if (!game?.player || !(seconds > 0) || !Object.hasOwn(DISCIPLINES, key) || game.player.realm >= 7) return;
  const st = practice(game);
  st.pulses[key] = clamp(st.pulses[key] + seconds, LANE_LIMIT);
}

// 每次只行一味药。同味不能在暂停中叠加，强药可以顶替弱药，急救不打断原有药力。
export function hasMedicine(id) {
  return typeof id === 'string' && Object.hasOwn(ITEMS,id) && ITEMS[id].cult > 0 && !Object.hasOwn(PASTORAL_DISH_BUFFS,id);
}

function normalizeMedicine(raw) {
  if (!hasMedicine(raw?.id) || !Number.isInteger(raw.realm) || raw.realm < 0 || raw.realm >= REALMS.length-1) return null;
  if (!Number.isInteger(raw.potency) || raw.potency <= 0 || raw.potency > Math.round(ITEMS[raw.id].cult * 1.62)) return null;
  if (!Number.isFinite(raw.left) || !(raw.left > 0) || raw.left > raw.potency) return null;
  return { id:raw.id, realm:raw.realm, potency:raw.potency, left:raw.left };
}

const headroom = p => REALMS[p.realm+1] ? Math.max(0, REALMS[p.realm].reqCult - (p.cult || 0)) : 0;

export function medicinePlan(game, id, mult = 1) {
  const p = game.player;
  if (!hasMedicine(id) || !p) return null;
  const room = headroom(p), m = game.cultivationPath?.medicine;
  const active = room && m?.realm === p.realm ? m : null;
  const potency = Math.round(ITEMS[id].cult * Math.min(1.62, mult));
  // 只在空槽起效时给首段修为。换药仅抬高剩余值，不反复领取首段。
  const replace = !!active && potency > active.potency && room > active.left;
  const accepted = !active || replace ? Math.min(room,potency) : 0;
  const instant = active ? 0 : Math.min(accepted, Math.round(potency * .20), Math.ceil((REALMS[p.realm]?.reqCult || 0)*.04));
  const next = accepted > instant ? {id, realm:p.realm, potency, left:accepted-instant} : null;
  return { active, instant, next, replace, accepted, potency };
}

export function startMedicine(game, plan) {
  if (!plan.accepted) return;
  const st = practice(game);
  game.player.cult = (game.player.cult || 0) + plan.instant;
  st.medicine = plan.next;
  st.poll = 0;
}

function medicineReading(p, m, lanes, vigor, boost, alchemy) {
  if (!m || m.realm !== p.realm) return null;
  const left = Math.min(headroom(p),m.left);
  if (!(left > 0)) return null;
  const base = .8 * m.potency / (20 + Math.min(55,ITEMS[m.id].cult*.23));
  const effort = lanes ? 1 + .22 * (lanes - 1) : alchemy ? .8 : 0;
  const rate = base * (1 + .08 * p.realm) * vigor * effort * boost * (alchemy ? 1.5 : 1);
  return { id:m.id, left, rate, sec:rate > 0 ? Math.ceil(left/rate) : 0, alchemy:!!alchemy };
}

export function medicineStatus(game) {
  const st = game?.cultivationPath;
  return st?.medicine ? practiceReading(game,st.modifiers,st).medicine : null;
}

function digestMedicine(game, st, reading, dt) {
  if (!reading) { st.medicine = null; return; }
  if (!reading.rate) return;
  const time = reading.alchemy ? dt : Math.min(dt, Math.max(...paths.map(k=>st.pulses[k])));
  const amount = Math.min(reading.left,reading.rate * time);
  st.medicine.left = reading.left - amount;
  game.player.cult = (game.player.cult || 0) + amount;
  if (st.medicine.left > 1e-7) return;
  st.medicine = null;
  game.spawnFloat?.(game.player.x,game.player.y-36,'药力化尽','#91e6d2');
}

export function brewCost(game, crop, count = 1) {
  if (!cropUses.has(crop) || !CROPS[crop] || !Number.isInteger(count) || count < 1 || count > MAX_DOSES) return null;
  const realm = game.player?.realm || 0;
  const cat = catalysts[realm];
  if (!cat) return null;
  const value = Math.max(1, ITEMS[crop].price || 1);
  const qty = Math.min(12, Math.max(2, Math.ceil((36 + realm * 26) / value)));
  const cost = { [crop]: qty * count };
  for (const [id, n] of Object.entries(cat)) cost[id] = n * count;
  return cost;
}

export function prepareInfusion(game, { crop, count = 1, realm }, spend) {
  const st = practice(game);
  if (realm !== game.player?.realm || game.player?.downed) return { ok: false, reason: 'state_changed' };
  const cost = brewCost(game, crop, count);
  if (!cost) return { ok: false, reason: 'bad_recipe' };
  if (st.queue.length + count > MAX_DOSES) return { ok: false, reason: 'full' };
  if (!spend(game, cost)) return { ok: false, reason: 'insufficient_stock' };
  for (let i = 0; i < count; i++) st.queue.push({ crop, left: SEC_PER_DOSE, grade: realm });
  st.brews += count;
  pulse(game, 'forge', 24 * count);
  return { ok: true, cost, count };
}

function sampleWork(game, st) {
  const s = game.stats || {};
  const measures = [
    [s.cropsHarvested, 'field', 40], [s.fishCaught, 'field', 70], [s.tamedCount, 'field', 145],
    [game.ranch?.stats?.productsCollected, 'field', 24], [s.craftsDone, 'forge', 34],
    [s.buildingsPlaced, 'forge', 46], [s.mountainRocksDug, 'forge', 38], [s.industrialDelivered, 'forge', 4],
    [Math.max(0, (s.kills || 0) - (s.guardKills || 0)), 'sword', 31], [s.raidsDefeated, 'sword', 98], [s.siegeWins, 'sword', 180],
    [s.passSiegesWon, 'sword', 170], [s.ruinsLooted, 'road', 90], [s.landmarksDiscovered, 'road', 150],
    [game.starportIndustry?.totalWrecksSalvaged, 'road', 85], [game.starportIndustry?.totalOresMinedInSpace, 'road', 5],
  ];
  const prev = st.last;
  st.last = measures.map(([value]) => Math.floor(clamp(value, 1e9)));
  if (prev) measures.forEach(([, path, seconds], index) => {
    const n = st.last[index] - prev[index];
    if (n > 0) pulse(game, path, Math.min(n, 6) * seconds);
  });

  const layer = game.activeLayer;
  if (layer !== 'surface' && layer !== 'cavern') return;
  const p = game.player;
  if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) return;
  const cell = layer + ':' + Math.floor(p.x / 768) + ',' + Math.floor(p.y / 768);
  if (cell === st.visited) return;
  st.visited = cell;
  if (!st.path.includes(cell)) {
    if (st.path.length) pulse(game, 'road', 26);
    st.path.push(cell);
    if (st.path.length > REGION_HISTORY) st.path.shift();
  }
}

export function practiceReading(game, modifiers, st = practice(game)) {
  const p = game.player;
  let lanes = 0;
  for (const key of paths) if (st.pulses[key] > 0) lanes++;
  const dose = st.queue[0] || null;
  const boost = dose ? 1 + 0.6 / (1 + Math.max(0, (p.realm || 0) - dose.grade)) : 1;
  const vigor = p.downed || p.hp <= 0 ? 0 : (p.hunger ?? 80) <= 10 ? 0.4 : 1;
  const effort = lanes ? 0.47 + 0.21 * lanes : 0;
  const baseRate = (perSecond[p.realm || 0] || 0) * effort * vigor * boost *
    Math.min(1.85, modifiers?.totalMult || 1);
  const medicine = medicineReading(p, st.medicine, lanes, vigor, boost, modifiers?.alchemy);
  const triumph = st.triumph?.realm === p.realm ? st.triumph : null;
  const active = !!(triumph && lanes >= 3 && dose?.grade === p.realm && baseRate > 0 && headroom(p));
  const rate = active ? baseRate * 1.15 : baseRate;
  return { rate, baseRate, triumph, active, dose, lanes, boost, vigor, medicine, limit: LANE_LIMIT, capacity: MAX_DOSES };
}

export function tickPractice(game, dt, getModifiers) {
  const p = game.player;
  if (!p || !(dt > 0) || !Number.isFinite(dt)) return;
  if (p.realm >= REALMS.length - 1) {
    if (game.cultivationPath) {
      game.cultivationPath.medicine = null;
      game.cultivationPath.triumph = null;
    }
    return;
  }
  // 满境无须囤积修为。保留本境需求的 5%作为溢出余量，等待灵材时不耗灵饮。
  p.cult = Math.min(p.cult || 0, Math.floor(REALMS[p.realm || 0].reqCult * 1.05));
  const st = practice(game);
  // 每秒查询一次累计统计与宗门建筑，帧更新只读缓存。读档建立新基线，过去的产出不会重复计入。
  st.poll = (st.poll || 0) - dt;
  if (st.poll <= 0) {
    st.poll = 1;
    sampleWork(game, st);
    const cycle = trainingCycle(p);
    if (st.stage === p.realm && cycle.done > st.step) {
      const hp = cycle.hp - st.hp, qi = cycle.qi - st.qi;
      game.spawnFloat?.(p.x, p.y - 40, '周天精进', '#f2d69c');
      game.spawnParticles?.(p.x, p.y, '#91e6d2', 12);
      game.addLog?.(`${REALMS[p.realm].name} · 第 ${cycle.done} 周天，气血上限 +${hp}，灵气上限 +${qi}。`, 'gold');
      if (p.hp > 0 && !p.downed) {
        p.hp = Math.min(p.maxHp || REALMS[p.realm].maxHp, p.hp + hp);
        p.qi = Math.min(p.maxQi || REALMS[p.realm].maxQi, (p.qi || 0) + qi);
      }
    }
    st.stage = p.realm;
    st.step = cycle.done;
    st.hp = cycle.hp;
    st.qi = cycle.qi;
    st.modifiers = getModifiers(game);
  }
  const { rate, baseRate, triumph, active, dose, medicine } = practiceReading(game, st.modifiers, st);
  // 取第三长的脉时，避免跨帧多扣凯旋。先化药，再按这一刻的修为余量计行功。
  let eligible = active ? Math.min(dt, triumph.left, dose.left) : 0;
  if (eligible > 0) {
    let sustained = 0;
    for (const key of paths) if (st.pulses[key] >= eligible) sustained++;
    if (sustained < 3) eligible = paths.map(k => st.pulses[k]).sort((a,b) => b-a)[2];
  }
  if (st.medicine) digestMedicine(game,st,medicine,dt);
  for (const key of paths) st.pulses[key] = Math.max(0, st.pulses[key] - dt);
  if (!rate || (p.cult || 0) >= REALMS[p.realm || 0].reqCult) return;
  const timeLeft = dose ? Math.min(dt, dose.left) : dt;
  const room = REALMS[p.realm || 0].reqCult - (p.cult || 0);
  const spedTime = Math.min(eligible, room / rate);
  const sped = Math.min(room, spedTime * rate);
  const regular = Math.min(room - sped, baseRate * (timeLeft - spedTime));
  const amount = sped + regular;
  if (spedTime > 0) {
    triumph.left -= spedTime;
    if (triumph.left <= 1e-7) st.triumph = null;
  }
  p.cult = (p.cult || 0) + amount;
  st.total += amount;
  if (!dose) return;
  const time = Math.min(dose.left, spedTime + regular / baseRate);
  const type = cropUses.get(dose.crop);
  if (type === 'stock') p.hp = Math.min(p.maxHp || 110, (p.hp || 0) + time * 0.65);
  if (type === 'tea') p.sanity = Math.min(100, (p.sanity ?? 100) + time * 0.36);
  if (type === 'tonic') p.qi = Math.min(p.maxQi || 100, (p.qi || 0) + time * 0.92);
  dose.left -= time;
  if (dose.left <= 1e-6) st.queue.shift();
}
