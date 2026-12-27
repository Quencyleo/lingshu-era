// 百艺行功。每一脉由实际经历点亮，按模拟时间消退，不依赖墙钟或读档时间。
import { CROPS, ITEMS, REALMS } from './config.js';
import { registerModuleState } from './saveMigrator.js';

export const DISCIPLINES = Object.freeze({
  field: { name: '灵耕', icon: 'rice', hint: '收割、垂钓、驯养或牧场取产', tone: '#95d58c' },
  forge: { name: '百工', icon: 'steel_bearing', hint: '建成建筑、制作、凿山或投产', tone: '#ffc978' },
  sword: { name: '问剑', icon: 'flying_sword', hint: '退敌、守关或攻取城池', tone: '#ff997e' },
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
  return { pulses: { field: 0, forge: 0, sword: 0, road: 0 }, queue: [], path: [], total: 0, brews: 0 };
}
function normalize(raw) {
  const state = fresh();
  if (!raw || typeof raw !== 'object') return state;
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
  return game.cultivationPath ??= fresh();
}
registerModuleState('cultivation_path', {
  version: 1, defaultState: fresh, serialize: g => normalize(g.cultivationPath),
  hydrate(game, state) { game.cultivationPath = normalize(state); },
}, { source: 'cultivationPath' });

export function pulse(game, key, seconds) {
  if (!game?.player || !(seconds > 0) || !Object.hasOwn(DISCIPLINES, key) || game.player.realm >= 7) return;
  const st = practice(game);
  st.pulses[key] = clamp(st.pulses[key] + seconds, LANE_LIMIT);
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
    [s.kills, 'sword', 31], [s.raidsDefeated, 'sword', 98], [s.siegeWins, 'sword', 180],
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
  const rate = (perSecond[p.realm || 0] || 0) * effort * vigor * boost *
    Math.min(1.85, modifiers?.totalMult || 1);
  return { rate, dose, lanes, boost, vigor, limit: LANE_LIMIT, capacity: MAX_DOSES };
}

export function tickPractice(game, dt, getModifiers) {
  const p = game.player;
  if (!p || p.realm >= REALMS.length - 1 || !(dt > 0) || !Number.isFinite(dt)) return;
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
  const { rate, dose } = practiceReading(game, st.modifiers, st);
  for (const key of paths) st.pulses[key] = Math.max(0, st.pulses[key] - dt);
  if (!rate || (p.cult || 0) >= REALMS[p.realm || 0].reqCult) return;
  const timeLeft = dose ? Math.min(dt, dose.left) : dt;
  const amount = Math.min(REALMS[p.realm || 0].reqCult - (p.cult || 0), rate * timeLeft);
  p.cult = (p.cult || 0) + amount;
  st.total += amount;
  if (!dose) return;
  const time = Math.min(dose.left, amount / rate);
  const type = cropUses.get(dose.crop);
  if (type === 'stock') p.hp = Math.min(p.maxHp || 110, (p.hp || 0) + time * 0.65);
  if (type === 'tea') p.sanity = Math.min(100, (p.sanity ?? 100) + time * 0.36);
  if (type === 'tonic') p.qi = Math.min(p.maxQi || 100, (p.qi || 0) + time * 0.92);
  dose.left -= time;
  if (dose.left <= 1e-6) st.queue.shift();
}
