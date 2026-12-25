// 万象殖民核心引擎 (v5.0.0) — 叙事者导演 · 12项技能与热情 · 1-4工作优先级矩阵 · 24小时作息排班
// 房间识别与室温/冷库保鲜 · 精细心情想法与精神崩溃 · 俘虏劝降与感染免疫赛跑 · 远古威胁密室 · 框选指令
import { TILE_SIZE, ITEMS, BUILDINGS } from './config.js';
import * as World from './world.js';
import { createDisciple, createEnemy } from './entities.js';
import * as CoreRegistry from './coreRegistry.js';

// =========================================================================
// 1. 叙事者系统 (Storytellers)
// =========================================================================
export const STORYTELLERS = Object.freeze({
  peaceful_keeper: Object.freeze({
    id: 'peaceful_keeper', name: '青云守望者 · 温润田园',
    desc: '灾害与袭击间隔充裕、强度温和，适合潜心基建、种田、养殖与经营宗门。',
    raidMult: 0.55, incidentIntervalDays: 4.5, maxThreatScale: 0.75,
  }),
  classic_chronicler: Object.freeze({
    id: 'classic_chronicler', name: '太初编年史 · 经典均衡',
    desc: '按宗门总财富稳步升级考验，在繁荣建设与紧张防御间保持张弛有度的节奏。',
    raidMult: 1.0, incidentIntervalDays: 2.8, maxThreatScale: 1.2,
  }),
  chaos_weaver: Object.freeze({
    id: 'chaos_weaver', name: '无常天道 · 混沌剧变',
    desc: '完全随机不可预测的命运事件，可能连降天灾与强敌，也可能天降奇珍空投！',
    raidMult: 1.25, incidentIntervalDays: 1.9, maxThreatScale: 1.55,
  }),
});

// =========================================================================
// 2. 12 项技能 (0–20 级) + 热情火焰 (0 无 / 1 兴趣 / 2 痴迷) + 18 种性格特性
// =========================================================================
export const SKILL_DEFS = Object.freeze([
  { id: 'shooting',     name: '射击', short: '射' },
  { id: 'melee',        name: '格斗', short: '格' },
  { id: 'construction', name: '建造', short: '建' },
  { id: 'mining',       name: '采矿', short: '矿' },
  { id: 'cooking',      name: '烹饪', short: '厨' },
  { id: 'plants',       name: '种植', short: '农' },
  { id: 'animals',      name: '驯兽', short: '牧' },
  { id: 'crafting',     name: '手工', short: '工' },
  { id: 'artistic',     name: '艺术', short: '艺' },
  { id: 'medical',      name: '医术', short: '医' },
  { id: 'social',       name: '社交', short: '交' },
  { id: 'intellectual', name: '科研', short: '研' },
]);

export const WORK_COLUMNS = Object.freeze([
  { id: 'firefight', name: '救火', skill: null },
  { id: 'doctor',    name: '医护', skill: 'medical' },
  { id: 'warden',    name: '监护', skill: 'social' },
  { id: 'handle',    name: '驯养', skill: 'animals' },
  { id: 'cook',      name: '烹饪', skill: 'cooking' },
  { id: 'hunt',      name: '狩猎', skill: 'shooting' },
  { id: 'construct', name: '建造', skill: 'construction' },
  { id: 'grow',      name: '种植', skill: 'plants' },
  { id: 'mine',      name: '采矿', skill: 'mining' },
  { id: 'craft',     name: '制造', skill: 'crafting' },
  { id: 'haul',      name: '搬运', skill: null },
  { id: 'clean',     name: '清洁', skill: null },
  { id: 'research',  name: '科研', skill: 'intellectual' },
]);

export const TRAIT_DEFS = Object.freeze({
  industrious:  { id: 'industrious',  name: '勤劳肯干', desc: '全局工作效率 +35%', workSpeedMult: 1.35, moodOffset: 0 },
  hard_worker:  { id: 'hard_worker',  name: '手脚麻利', desc: '全局工作效率 +20%', workSpeedMult: 1.20, moodOffset: 0 },
  lazy:         { id: 'lazy',         name: '散漫怠工', desc: '全局工作效率 -20%', workSpeedMult: 0.80, moodOffset: 0 },
  optimist:     { id: 'optimist',     name: '生性乐观', desc: '常驻心情 +6', workSpeedMult: 1.0, moodOffset: 6 },
  sanguine:     { id: 'sanguine',     name: '豁达开朗', desc: '常驻心情 +12', workSpeedMult: 1.0, moodOffset: 12 },
  pessimist:    { id: 'pessimist',    name: '多愁善感', desc: '常驻心情 -6', workSpeedMult: 1.0, moodOffset: -6 },
  night_owl:    { id: 'night_owl',    name: '夜猫子',   desc: '夜间(23–6时)工作心情 +10，白天清醒 -6', nightOwl: true, moodOffset: 0 },
  iron_willed:  { id: 'iron_willed',  name: '意志如铁', desc: '崩溃阈值 -12%', breakThreshOffset: -12, moodOffset: 0 },
  neurotic:     { id: 'neurotic',     name: '神经紧绷', desc: '工作效率 +20%，崩溃阈值 +8%', workSpeedMult: 1.20, breakThreshOffset: 8, moodOffset: 0 },
  jogger:       { id: 'jogger',       name: '疾行健步', desc: '移动速度 +22%', moveMult: 1.22, moodOffset: 0 },
  tough:        { id: 'tough',        name: '钢筋铁骨', desc: '所受伤害 -30%', dmgTakenMult: 0.70, moodOffset: 0 },
  brawler:      { id: 'brawler',      name: '近战狂热', desc: '近战命中与伤害 +25%', meleeMult: 1.25, moodOffset: 0 },
  trigger_happy:{ id: 'trigger_happy',name: '速射达人', desc: '远程射击冷却 -25%', shootCdMult: 0.75, moodOffset: 0 },
  green_thumb:  { id: 'green_thumb',  name: '天生农人', desc: '种植速度 +25%，种田时心情 +4', workSpeedMult: 1.05, moodOffset: 2 },
  gourmand:     { id: 'gourmand',     name: '饕餮食客', desc: '烹饪技能 +4，饿得稍快', moodOffset: 2 },
  kind:         { id: 'kind',         name: '仁厚友善', desc: '与同门相处常增好感，极少争执', moodOffset: 4 },
  ascetic:      { id: 'ascetic',      name: '清心寡欲', desc: '不挑卧室奢华度，简朴房间亦加心情', ascetic: true, moodOffset: 3 },
  fast_learner: { id: 'fast_learner', name: '一点就通', desc: '技能经验与科研增速 +50%', xpMult: 1.5, moodOffset: 0 },
});

const CHILDHOOD_BG = ['山村牧童', '铁匠学徒', '书院书童', '旧世孤儿', '药铺伙计', '猎户之子', '港湾水手', '工坊学徒'];
const ADULT_BG     = ['边军斥候', '宗门执事', '机械技师', '外科医师', '农艺大师', '商队护卫', '阵法研究员', '古矿勘探员'];
const SURNAMES     = ['林', '苏', '陈', '顾', '陆', '沈', '周', '叶', '江', '许', '韩', '白', '萧', '温'];
const GIVEN_NAMES  = ['清秋', '墨白', '长风', '青禾', '知行', '远山', '明月', '书瑶', '铁柱', '景川', '云舒', '安澜', '玄真', '星河'];

export const SCHEDULE_MODES = Object.freeze({
  anything: { id: 'anything', name: '自由', short: '自', color: '#64748b' },
  work:     { id: 'work',     name: '工作', short: '工', color: '#c8a464' },
  joy:      { id: 'joy',      name: '娱乐', short: '娱', color: '#38bdf8' },
  sleep:    { id: 'sleep',    name: '睡眠', short: '睡', color: '#818cf8' },
});

export const ORDER_TOOLS = Object.freeze({
  mine:        { id: 'mine',        name: '采矿框选', color: '#f59e0b', desc: '框选山岩与矿脉，指派矿工自动开采' },
  chop:        { id: 'chop',        name: '砍伐框选', color: '#4ade80', desc: '框选林木与竹林，指派伐木工自动采伐' },
  harvest:     { id: 'harvest',     name: '收获框选', color: '#eab308', desc: '框选成熟作物与野生浆果草药自动收割' },
  hunt:        { id: 'hunt',        name: '狩猎框选', color: '#ef4444', desc: '框选区域内野生动物标记为狩猎目标' },
  deconstruct: { id: 'deconstruct', name: '拆除框选', color: '#f97316', desc: '框选我方设施批量拆除回收建材' },
  allow:       { id: 'allow',       name: '解禁拾取', color: '#38f9d7', desc: '允许搬运区域内全部地面掉落物与尸体' },
});

// =========================================================================
// 3. 初始化与序列化状态（存入 game.stats.colonySim，Schema v5 零冲突！）
// =========================================================================
export function ensureColonySimState(game) {
  if (!game) return null;
  game.stats ??= {};
  let cs = game.stats.colonySim;
  if (!cs || typeof cs !== 'object') {
    cs = {
      storyteller: 'classic_chronicler',
      lastIncidentDay: 1,
      activeCondition: null, // { id, name, desc, tempOffset, powerDisabled, endsDay }
      ambientTempC: 21,
      wealth: { total: 0, buildings: 0, items: 0, colonists: 0 },
      rooms: [],
      prisoners: [], // [{ id, name, faction, resistance, hp, maxHp, x, y, bedKey, mode:'recruit'|'release'|'no_interact', medicalNeed }]
      orders: {},    // { "tx,ty": "mine"|"chop"|"harvest"|"deconstruct" }
      ancientDangerOpened: false,
      ancientDangerCoord: null,
      historyLog: [], // [{ day, wealth, colonists, event }]
    };
    game.stats.colonySim = cs;
  }
  if (!cs.orders || typeof cs.orders !== 'object') cs.orders = {};
  if (!Array.isArray(cs.prisoners)) cs.prisoners = [];
  if (!Array.isArray(cs.rooms)) cs.rooms = [];
  if (!Array.isArray(cs.historyLog)) cs.historyLog = [];
  return cs;
}

function seededRng(seed) {
  let s = (Number(seed) || 12345) >>> 0;
  return () => {
    s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

// =========================================================================
// 4. 门人/开拓者完整人物卡生成（技能 0–20 + 热情 + 特性 + 经历 + 1-4 工作 + 24h 作息）
// =========================================================================
export function rollColonistCandidate(seed = Date.now()) {
  const rng = seededRng(seed);
  const pick = arr => arr[Math.floor(rng() * arr.length)];
  const name = pick(SURNAMES) + pick(GIVEN_NAMES);
  const age = 19 + Math.floor(rng() * 34);
  const childhood = pick(CHILDHOOD_BG);
  const adulthood = pick(ADULT_BG);

  const skills = {};
  const passions = {};
  for (const sk of SKILL_DEFS) {
    const base = Math.floor(rng() * 9) + (rng() < 0.22 ? Math.floor(rng() * 7) : 0);
    skills[sk.id] = Math.min(18, base);
    const pr = rng();
    passions[sk.id] = pr < 0.14 ? 2 : (pr < 0.38 ? 1 : 0);
  }

  const traitKeys = Object.keys(TRAIT_DEFS);
  const t1 = pick(traitKeys);
  let t2 = pick(traitKeys);
  if (t2 === t1) t2 = traitKeys[(traitKeys.indexOf(t1) + 3) % traitKeys.length];
  const traits = [t1, t2];

  const isNightOwl = traits.includes('night_owl');
  const schedule = Array.from({ length: 24 }, (_, h) => {
    if (isNightOwl) {
      if (h >= 11 && h <= 18) return 'sleep';
      if (h === 19 || h === 20) return 'joy';
      if (h >= 22 || h <= 6) return 'work';
      return 'anything';
    }
    if (h >= 22 || h <= 5) return 'sleep';
    if (h === 20 || h === 21) return 'joy';
    if (h >= 8 && h <= 17) return 'work';
    return 'anything';
  });

  const workPriorities = {
    firefight: 1,
    doctor: skills.medical >= 5 ? 2 : 3,
    warden: skills.social >= 5 ? 2 : 0,
    handle: skills.animals >= 5 ? 2 : 3,
    cook: skills.cooking >= 5 ? 2 : 3,
    hunt: skills.shooting >= 6 ? 2 : 0,
    construct: skills.construction >= 5 ? 2 : 3,
    grow: skills.plants >= 5 ? 2 : 3,
    mine: skills.mining >= 5 ? 2 : 3,
    craft: skills.crafting >= 5 ? 2 : 3,
    haul: 3,
    clean: 3,
    research: skills.intellectual >= 6 ? 2 : 4,
  };

  return { name, age, childhood, adulthood, skills, passions, traits, schedule, workPriorities };
}

const LEGACY_TRAIT_MAP = Object.freeze({
  alchemy_sage: 'fast_learner',
  sword_prodigy: 'brawler',
  artisan_master: 'industrious',
  diligent: 'industrious',
  sword_nut: 'brawler',
  genius: 'fast_learner',
  iron_will: 'iron_willed',
  glutton: 'gourmand',
  craftsman: 'hard_worker',
  lucky_star: 'optimist',
});

export function getTraitDisplayName(tid) {
  if (!tid) return '';
  const mapped = LEGACY_TRAIT_MAP[tid] || tid;
  return TRAIT_DEFS[mapped]?.name || '沉稳务实';
}

export function ensureDiscipleProfile(d, seedOffset = 0) {
  if (!d || typeof d !== 'object') return d;
  const seed = String(d.id || d.name || '1').split('').reduce((a, c) => a * 31 + c.charCodeAt(0), 17 + seedOffset);
  const rolled = rollColonistCandidate(seed);
  if (!d.skills || Object.keys(d.skills).length < SKILL_DEFS.length) d.skills = { ...rolled.skills, ...(d.skills || {}) };
  if (!d.passions || Object.keys(d.passions).length < SKILL_DEFS.length) d.passions = { ...rolled.passions, ...(d.passions || {}) };
  if (!Array.isArray(d.traits) || d.traits.length === 0) {
    d.traits = [...rolled.traits];
  } else {
    const norm = [];
    for (const raw of d.traits) {
      const m = LEGACY_TRAIT_MAP[raw] || raw;
      if (TRAIT_DEFS[m] && !norm.includes(m)) norm.push(m);
    }
    for (const fb of rolled.traits) {
      if (norm.length >= 2) break;
      if (!norm.includes(fb)) norm.push(fb);
    }
    d.traits = norm;
  }
  d._colonySimRolled = true;
  if (!d.childhood) d.childhood = rolled.childhood;
  if (!d.adulthood) d.adulthood = rolled.adulthood;
  if (!Number.isFinite(d.age)) d.age = rolled.age;
  if (!Array.isArray(d.schedule) || d.schedule.length !== 24) d.schedule = [...rolled.schedule];
  // 13 列殖民事务优先级独立存于 colonyWorkPriorities，避免破坏 colonyZones.js 的 8 键 Schema v5 存档校验！
  if (!d.colonyWorkPriorities || typeof d.colonyWorkPriorities !== 'object') {
    d.colonyWorkPriorities = { ...rolled.workPriorities };
  } else {
    for (const col of WORK_COLUMNS) {
      if (d.colonyWorkPriorities[col.id] === undefined) {
        d.colonyWorkPriorities[col.id] = rolled.workPriorities[col.id];
      }
    }
  }
  _mirrorToLegacyWorkPriorities(d);
  if (!d.assign || typeof d.assign !== 'object') {
    d.assign = { foodPolicy: 'lavish', outfitPolicy: 'anything', medPolicy: 'herbal', hostResponse: 'fight' };
  }
  if (!d.healthSim || typeof d.healthSim !== 'object') {
    d.healthSim = { bleeding: 0, infection: 0, immunity: 0, tended: false };
  }
  return d;
}

const LEGACY_COLONY_ZONE_JOBS = new Set(['firefight', 'doctor', 'construct', 'farm', 'mine', 'chop', 'craft', 'haul', 'clean']);

function _mirrorToLegacyWorkPriorities(d) {
  if (!d || !d.colonyWorkPriorities) return;
  if (!d.workPriorities || typeof d.workPriorities !== 'object') return;
  // 仅同步 colonyZones 合法键并清除任何非法扩展键，确保 POST /api/save 100% HTTP 200！
  for (const k of Object.keys(d.workPriorities)) {
    if (!LEGACY_COLONY_ZONE_JOBS.has(k)) delete d.workPriorities[k];
  }
  for (const [ck, lk] of [['firefight', 'firefight'], ['doctor', 'doctor'], ['construct', 'construct'], ['grow', 'farm'], ['mine', 'mine'], ['craft', 'craft'], ['haul', 'haul'], ['clean', 'clean']]) {
    if (d.workPriorities[lk] !== undefined && Number.isInteger(d.colonyWorkPriorities[ck])) {
      d.workPriorities[lk] = Math.max(0, Math.min(4, d.colonyWorkPriorities[ck]));
    }
  }
}

export function cycleWorkPriority(d, jobId, dir = 1) {
  if (!d) return 0;
  ensureDiscipleProfile(d);
  const cur = Number(d.colonyWorkPriorities[jobId]) || 0;
  const order = [0, 1, 2, 3, 4];
  const idx = order.indexOf(cur);
  const next = order[(idx + dir + order.length) % order.length];
  d.colonyWorkPriorities[jobId] = next;
  _mirrorToLegacyWorkPriorities(d);
  return next;
}

export function setScheduleHour(d, hour, mode) {
  if (!d || !SCHEDULE_MODES[mode]) return false;
  ensureDiscipleProfile(d);
  const h = ((Math.floor(hour) % 24) + 24) % 24;
  d.schedule[h] = mode;
  return true;
}

export function getColonistModifiers(d) {
  ensureDiscipleProfile(d);
  let workSpeedMult = 1.0;
  let moveMult = 1.0;
  let moodOffset = 0;
  let breakThresh = 25;
  let dmgTakenMult = 1.0;
  for (const tid of (d.traits || [])) {
    const t = TRAIT_DEFS[tid];
    if (!t) continue;
    if (t.workSpeedMult) workSpeedMult *= t.workSpeedMult;
    if (t.moveMult) moveMult *= t.moveMult;
    if (t.moodOffset) moodOffset += t.moodOffset;
    if (t.breakThreshOffset) breakThresh += t.breakThreshOffset;
    if (t.dmgTakenMult) dmgTakenMult *= t.dmgTakenMult;
  }
  return { workSpeedMult, moveMult, moodOffset, breakThresh: Math.max(10, Math.min(45, breakThresh)), dmgTakenMult };
}

// =========================================================================
// 5. 房间检测 + 温度系统 + 冷库保鲜 (< 0°C) + 华丽度/美观度/整洁度评分
// =========================================================================
const WALL_TILE_IDS = new Set([
  'wood_wall', 'brick_wall', 'stone_wall', 'iron_wall', 'jade_wall', 'spirit_wall', 'fortress_wall', 'auto_door', 'town_gatehouse',
]);
const DOOR_TILE_IDS = new Set(['auto_door', 'wood_door', 'iron_door', 'town_gatehouse', 'drawbridge']);

export function computeAmbientTempC(game) {
  const cs = ensureColonySimState(game);
  const seasonBase = [18, 28, 15, -4][game.seasonIdx || 0] ?? 18;
  const h = game.timeOfDay ?? 12;
  const diurnal = Math.sin(((h - 6) / 24) * Math.PI * 2) * 5;
  const condOff = Number(cs?.activeCondition?.tempOffset) || 0;
  const t = Math.round((seasonBase + diurnal + condOff) * 10) / 10;
  if (cs) cs.ambientTempC = t;
  return t;
}

export function scanRoomsAndTemperatures(game) {
  const world = game?.worlds?.surface;
  const cs = ensureColonySimState(game);
  if (!world || !cs) return [];
  const ambient = computeAmbientTempC(game);
  const powered = (game.power?.ratio ?? 1) >= 0.25 && !cs.activeCondition?.powerDisabled;

  // 收集所有建筑坐标周围的连通室内空间（有墙/门围合，面积 4..180 格）
  const ctr = World.getSafeZoneCenter(world);
  const minX = ctr.tx - 24, maxX = ctr.tx + 24;
  const minY = ctr.ty - 24, maxY = ctr.ty + 24;
  const isWallOrDoor = (tx, ty) => {
    const t = World.getTile(world, tx, ty, false);
    if (!t) return false;
    if (t.rock) return true;
    const bid = t.building && !t.building.blueprint ? t.building.id : null;
    return !!(bid && (WALL_TILE_IDS.has(bid) || DOOR_TILE_IDS.has(bid)));
  };

  const visited = new Set();
  const rooms = [];

  for (let sy = minY; sy <= maxY; sy++) {
    for (let sx = minX; sx <= maxX; sx++) {
      const k0 = `${sx},${sy}`;
      if (visited.has(k0) || isWallOrDoor(sx, sy)) continue;
      const t0 = World.getTile(world, sx, sy, false);
      // 仅从铺设了地板或放有室内设施的格子发起扫描，确保极快 0 卡顿！
      if (!t0 || (!t0.building && !t0.isCourtyard && t0.ground !== 'stone_floor')) continue;

      const queue = [[sx, sy]];
      const cells = [];
      let escaped = false;
      visited.add(k0);

      while (queue.length > 0) {
        const [cx, cy] = queue.shift();
        cells.push([cx, cy]);
        if (cells.length > 160) { escaped = true; break; }
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = cx + dx, ny = cy + dy;
          if (nx < minX || nx > maxX || ny < minY || ny > maxY) { escaped = true; continue; }
          if (isWallOrDoor(nx, ny)) continue;
          const nk = `${nx},${ny}`;
          if (visited.has(nk)) continue;
          visited.add(nk);
          queue.push([nx, ny]);
        }
      }

      if (escaped || cells.length < 4) continue;

      let heaters = 0, coolers = 0, campfires = 0, tables = 0, beds = 0, prisonBeds = 0, medBeds = 0, stations = 0, storages = 0;
      let beauty = 0;
      for (const [rx, ry] of cells) {
        const tile = World.getTile(world, rx, ry, false);
        if (!tile) continue;
        if (tile.ground === 'stone_floor' || tile.isCourtyard) beauty += 1.5;
        if (tile.engraving) beauty += 6;
        const b = tile.building && !tile.building.blueprint ? tile.building : null;
        if (!b) continue;
        if (b.id === 'heater') heaters++;
        else if (b.id === 'cooler') coolers++;
        else if (b.id === 'campfire') campfires++;
        else if (b.id === 'dining_table') { tables++; beauty += 4; }
        else if (b.id === 'prison_bed') prisonBeds++;
        else if (b.id === 'med_bed') { medBeds++; beauty += 3; }
        else if (b.id === 'house') { beds++; beauty += 3; }
        else if (['furnace', 'assembler', 'butcher_table', 'alchemy_stove', 'keg_brewer'].includes(b.id)) stations++;
        else if (['chest', 'storage_hub', 'warehouse_grand'].includes(b.id)) storages++;
      }

      let tempC = ambient;
      if (campfires > 0) tempC += campfires * 10;
      if (powered && heaters > 0) tempC = Math.max(tempC, 21);
      if (powered && coolers > 0) tempC = Math.min(tempC, ambient - coolers * 28);
      tempC = Math.round(Math.max(-24, Math.min(55, tempC)) * 10) / 10;

      const isFreezer = tempC <= 0;
      let role = '通用房间';
      if (prisonBeds > 0) role = '监牢房';
      else if (medBeds > 0) role = '宗门医院';
      else if (isFreezer) role = '低温冷库（永不腐烂）';
      else if (tables > 0) role = '宗门食堂';
      else if (stations > 0) role = '制造工坊';
      else if (beds > 0) role = '门人卧室';
      else if (storages > 0) role = '物资仓库';

      const impressiveness = Math.round(cells.length * 1.4 + beauty * 1.8);
      const grade = impressiveness >= 90 ? '富丽堂皇' : impressiveness >= 55 ? '宽敞精致' : impressiveness >= 28 ? '体面整洁' : '简陋朴素';

      const roomObj = {
        id: `room_${rooms.length + 1}`,
        role, grade, area: cells.length, tempC, isFreezer,
        beauty: Math.round(beauty), impressiveness,
        tables, prisonBeds, medBeds,
        cx: cells[0][0], cy: cells[0][1],
        cellKeys: cells.map(([x, y]) => `${x},${y}`),
      };
      rooms.push(roomObj);
    }
  }

  cs.rooms = rooms;
  return rooms;
}

export function isTileInFreezer(game, tx, ty) {
  const cs = game?.stats?.colonySim;
  if (!cs || !Array.isArray(cs.rooms)) return false;
  const k = `${tx},${ty}`;
  return cs.rooms.some(r => r.isFreezer && Array.isArray(r.cellKeys) && r.cellKeys.includes(k));
}

// =========================================================================
// 5B. 远古威胁密室 (Ancient Danger Vault — 破墙唤醒远古守卫与休眠仓遗物)
// =========================================================================
export function stampAncientDanger(game) {
  const world = game?.worlds?.surface;
  const cs = ensureColonySimState(game);
  if (!world || !cs) return null;
  const ctr = World.getSafeZoneCenter(world);
  const bx = ctr.tx - 26;
  const by = ctr.ty - 22;
  const w = 7, h = 7;

  for (let dy = 0; dy < h; dy++) {
    for (let dx = 0; dx < w; dx++) {
      const tx = bx + dx;
      const ty = by + dy;
      const tile = World.getTile(world, tx, ty, true);
      if (!tile) continue;
      tile.rock = null;
      tile.resource = null;
      tile.crop = null;
      tile.ground = 'stone_floor';
      tile.isAncientVault = true;
      const isBorder = dx === 0 || dy === 0 || dx === w - 1 || dy === h - 1;
      if (isBorder) {
        tile.building = {
          id: 'stone_wall', hp: 220, maxHp: 220, isAncientVaultWall: true,
        };
      } else {
        tile.building = null;
      }
      World.markTileDirty?.(world, tile);
      World.syncBuildingIndexForTile?.(world, tile);
    }
  }
  cs.ancientDangerCoord = { tx: bx, ty: by, w, h };
  cs.ancientDangerOpened = false;
  return cs.ancientDangerCoord;
}

export function checkAncientDangerBreach(game) {
  const cs = ensureColonySimState(game);
  const world = game?.worlds?.surface;
  const ad = cs?.ancientDangerCoord;
  if (!cs || !world || !ad || cs.ancientDangerOpened) return false;

  let breached = false;
  for (let dy = 0; dy < ad.h && !breached; dy++) {
    for (let dx = 0; dx < ad.w; dx++) {
      const isBorder = dx === 0 || dy === 0 || dx === ad.w - 1 || dy === ad.h - 1;
      if (!isBorder) continue;
      const tile = World.getTile(world, ad.tx + dx, ad.ty + dy, false);
      if (!tile?.building) {
        breached = true;
        break;
      }
    }
  }
  if (!breached) return false;

  cs.ancientDangerOpened = true;
  const cx = (ad.tx + Math.floor(ad.w / 2) + 0.5) * TILE_SIZE;
  const cy = (ad.ty + Math.floor(ad.h / 2) + 0.5) * TILE_SIZE;
  game.enemies ??= {};
  game.enemies.surface ??= [];
  for (let i = 0; i < 2; i++) {
    const g = createEnemy('dark_mage', cx + (i === 0 ? -24 : 24), cy, 1.45);
    g.name = i === 0 ? '远古玄铁机傀' : '远古灵能哨兵';
    g.isAncientGuard = true;
    game.enemies.surface.push(g);
  }
  game.lootDrops ??= [];
  const relics = [['spirit_stone', 35], ['chip', 6], ['iron', 40], ['pill_foundation', 2]];
  relics.forEach(([itemId, qty], idx) => {
    game.lootDrops.push({
      id: `ancient_${Date.now()}_${idx}`,
      x: cx + (idx - 1.5) * 18,
      y: cy + 16,
      itemId, name: ITEMS[itemId]?.name || itemId, color: '#c084fc',
      qty, count: qty, ttl: 900, layer: 'surface', rarity: 'epic',
    });
  });
  game.audio?.play?.('gong');
  game.toast?.('远古威胁密室已破封！2 尊远古机械守卫苏醒，室内散落上古奇珍与玄石！', 'warn');
  game.addLog?.('破开了西北方的【远古遗迹密室】，远古机械哨兵苏醒并显露上古遗藏！', 'gold');
  return true;
}

// =========================================================================
// 6. 精细心情想法细目 (+/- Thoughts) & 精神崩溃 (Mental Breaks)
// =========================================================================
export function computeColonistThoughts(game, d) {
  ensureDiscipleProfile(d);
  const cs = ensureColonySimState(game);
  const mods = getColonistModifiers(d);
  const thoughts = [];
  const push = (label, delta) => { if (delta !== 0) thoughts.push({ label, delta }); };

  if (mods.moodOffset !== 0) push('天生性格特质', mods.moodOffset);

  const hunger = Number(d.needs?.hunger ?? d.hunger ?? 85);
  if (hunger >= 75) push('酒足饭饱', 4);
  else if (hunger < 30) push('饥肠辘辘', -8);

  const rest = Number(d.needs?.rest ?? 85);
  if (rest >= 75) push('精力充沛', 3);
  else if (rest < 25) push('极度困倦', -9);

  const rec = Number(d.needs?.recreation ?? 80);
  if (rec >= 75) push('雅趣充盈', 4);
  else if (rec < 25) push('枯燥乏味', -6);

  const hasDiningRoom = (cs?.rooms || []).some(r => r.tables > 0);
  if (hasDiningRoom) push('宽敞食堂就餐', 5);
  else push('没有餐桌吃饭', -3);

  const bestRoom = (cs?.rooms || []).reduce((m, r) => Math.max(m, r.impressiveness || 0), 0);
  if (bestRoom >= 55) push('居住环境精致', 5);
  else if (d.traits?.includes('ascetic')) push('清心寡欲 · 简朴自足', 4);

  if (game.weather?.rain) push('淋雨湿透', -3);
  if (cs?.activeCondition?.id === 'heat_wave') push('酷暑热浪难耐', -5);
  if (cs?.activeCondition?.id === 'cold_snap') push('刺骨寒潮侵袭', -5);
  if (cs?.activeCondition?.id === 'solar_flare') push('灵网断电不安', -3);

  const h = game.timeOfDay ?? 12;
  if (d.traits?.includes('night_owl')) {
    if (h >= 23 || h <= 6) push('夜猫子夜间神清气爽', 10);
    else if (h >= 11 && h <= 17) push('夜猫子白天被迫劳作', -5);
  }

  const targetMood = Math.max(0, Math.min(100, 62 + thoughts.reduce((s, t) => s + t.delta, 0)));
  return { thoughts, targetMood, breakThresh: mods.breakThresh };
}

// =========================================================================
// 7. 俘虏捕获、监护瓦解意志 & 劝降入宗 + 感染免疫赛跑
// =========================================================================
export function captureDownedRaider(game, enemy) {
  const cs = ensureColonySimState(game);
  if (!cs || !enemy) return { ok: false, reason: 'invalid' };
  const id = `pris_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
  const p = {
    id,
    name: enemy.name || '敌军俘虏',
    faction: enemy.faction || '荒野掠夺者',
    resistance: 8 + Math.floor(Math.random() * 8),
    maxResistance: 15,
    hp: Math.max(20, Math.round((enemy.maxHp || 100) * 0.4)),
    maxHp: enemy.maxHp || 100,
    mode: 'recruit', // 'recruit' | 'release' | 'no_interact'
    mood: 45,
    daysHeld: 0,
  };
  cs.prisoners.push(p);
  if (Array.isArray(game.enemies?.surface)) {
    const idx = game.enemies.surface.indexOf(enemy);
    if (idx >= 0) game.enemies.surface.splice(idx, 1);
  }
  game.toast?.(`已将【${p.name}】押入宗门监牢（剩余意志 ${p.resistance}，门人监护可劝降入宗）！`, 'good');
  return { ok: true, prisoner: p };
}

export function setPrisonerMode(game, prisonerId, mode) {
  const cs = ensureColonySimState(game);
  const pr = cs?.prisoners?.find(x => x.id === prisonerId);
  if (!pr || !['recruit', 'release', 'no_interact'].includes(mode)) return { ok: false };
  pr.mode = mode;
  return { ok: true, prisoner: pr };
}

export function wardenInteractPrisoner(game, prisonerId, socialSkill = 6) {
  const cs = ensureColonySimState(game);
  const idx = cs?.prisoners?.findIndex(x => x.id === prisonerId) ?? -1;
  if (idx < 0) return { ok: false };
  const pr = cs.prisoners[idx];
  if (pr.mode === 'release') {
    cs.prisoners.splice(idx, 1);
    game.inv.credits = (game.inv.credits || 0) + 120;
    game.toast?.(`已释放俘虏【${pr.name}】，对方势力好感提升并赠礼 +120 币！`, 'good');
    return { ok: true, action: 'released' };
  }
  const power = Math.max(2, Math.round(2 + socialSkill * 0.45));
  if (pr.resistance > 0) {
    pr.resistance = Math.max(0, pr.resistance - power);
    game.toast?.(`监护劝说【${pr.name}】，意志下降 ${power}（剩余 ${pr.resistance}）`, 'good');
    return { ok: true, action: 'reduced_resistance', resistance: pr.resistance };
  }
  // 意志归零 -> 成功劝降入宗！
  cs.prisoners.splice(idx, 1);
  const w = game.worlds?.surface;
  const sx = (w?.spawnX ?? 44) * TILE_SIZE + 24;
  const sy = (w?.spawnY ?? 44) * TILE_SIZE + 24;
  const d = createDisciple(sx, sy, 'soldier', pr.name.replace(/俘虏|掠夺者/g, '') || '归降义士');
  ensureDiscipleProfile(d);
  game.disciples.push(d);
  game.audio?.play?.('gong');
  game.toast?.(`【${d.name}】已被成功感化归顺，正式成为宗门永久门人！`, 'good');
  return { ok: true, action: 'recruited', disciple: d };
}

// =========================================================================
// 8. 财富评估 + 叙事者动态事件 + 远古威胁密室 + 框选指令
// =========================================================================
export function computeColonyWealth(game) {
  const cs = ensureColonySimState(game);
  const world = game?.worlds?.surface;
  let itemVal = 0;
  for (const [id, qty] of Object.entries(game?.inv || {})) {
    if (id === 'credits') itemVal += Number(qty) || 0;
    else if (qty > 0 && ITEMS[id]?.price) itemVal += qty * ITEMS[id].price;
  }
  let bldVal = 0;
  if (world?._buildingCoords) {
    bldVal = world._buildingCoords.size * 180;
  }
  const colVal = (game?.disciples?.filter(d => d && d.hp > 0).length || 0) * 850 + 1200;
  const total = Math.round(itemVal + bldVal + colVal);
  if (cs) cs.wealth = { total, buildings: Math.round(bldVal), items: Math.round(itemVal), colonists: Math.round(colVal) };
  return cs?.wealth || { total, buildings: bldVal, items: itemVal, colonists: colVal };
}

function registerBuiltinStorytellerIncidents() {
  const builtinSpecs = [
    {
      id: 'cargo_pods',
      name: '天降空投补给舱',
      category: 'boon',
      tone: 'good',
      order: 1,
      execute: (game, { day, ctr }) => {
        const lootId = ['iron', 'spirit_stone', 'meat', 'antibiotic', 'wood'][day % 5];
        const qty = 15 + (day % 3) * 10;
        game.lootDrops ??= [];
        game.lootDrops.push({
          id: `pod_${Date.now()}`, x: (ctr.tx + 6) * TILE_SIZE, y: (ctr.ty - 4) * TILE_SIZE,
          itemId: lootId, name: ITEMS[lootId]?.name || lootId, color: '#38bdf8',
          qty, count: qty, ttl: 600, layer: 'surface', rarity: 'rare',
        });
        return { text: `天降空投补给舱！宗门东北侧坠落【${ITEMS[lootId]?.name || lootId} ×${qty}】！`, tone: 'good' };
      },
    },
    {
      id: 'escape_pod',
      name: '求救逃生舱坠落',
      category: 'wanderer',
      tone: 'good',
      order: 2,
      execute: (game, { day, ctr }) => {
        const cand = rollColonistCandidate(Date.now() + day * 37);
        const d = createDisciple((ctr.tx - 8) * TILE_SIZE, (ctr.ty + 5) * TILE_SIZE, 'worker', cand.name);
        Object.assign(d, cand);
        d.hp = Math.max(25, Math.round((d.maxHp || 100) * 0.45));
        game.disciples.push(d);
        return { text: `求救逃生舱坠落！落难旅人【${d.name}（${d.adulthood}）】请求庇护并加入宗门！`, tone: 'good' };
      },
    },
    {
      id: 'heat_wave',
      name: '酷暑热浪',
      category: 'weather_extreme',
      tone: 'warn',
      order: 3,
      execute: (_game, { day, cs }) => {
        cs.activeCondition = { id: 'heat_wave', name: '酷暑热浪', desc: '室外气温骤升 +16°C，注意制冷空调降温！', tempOffset: 16, powerDisabled: false, endsDay: day + 2 };
        return { text: '极端气候【酷暑热浪】降临！室外气温 +16°C，请及时开启室内制冷空调与冷库！', tone: 'warn' };
      },
    },
    {
      id: 'cold_snap',
      name: '极寒寒潮',
      category: 'weather_extreme',
      tone: 'warn',
      order: 4,
      execute: (_game, { day, cs }) => {
        cs.activeCondition = { id: 'cold_snap', name: '极寒寒潮', desc: '室外气温暴跌 -18°C，注意电暖器与篝火防寒！', tempOffset: -18, powerDisabled: false, endsDay: day + 2 };
        return { text: '极端气候【极寒寒潮】袭来！室外气温骤降 -18°C，请在室内架设电暖器或篝火！', tone: 'warn' };
      },
    },
    {
      id: 'solar_flare',
      name: '太阳耀斑',
      category: 'anomaly',
      tone: 'good',
      order: 5,
      execute: (_game, { day, cs }) => {
        cs.activeCondition = { id: 'solar_flare', name: '太阳耀斑', desc: '强烈地磁风暴导致灵网电力暂时中断 1 日！', tempOffset: 2, powerDisabled: true, endsDay: day + 1 };
        return { text: '天象异变【太阳耀斑】爆发！全境电子与灵能电网暂时瘫痪至明日！', tone: 'good' };
      },
    },
    {
      id: 'raider_party',
      name: '掠夺者突袭',
      category: 'threat',
      tone: 'warn',
      order: 6,
      execute: (game, { day, cs, st, ctr }) => {
        const count = Math.max(2, Math.min(8, Math.round((2 + (cs.wealth?.total || 1500) / 4500) * st.raidMult)));
        game.enemies ??= {};
        game.enemies.surface ??= [];
        for (let i = 0; i < count; i++) {
          const ang = (i / count) * Math.PI * 0.5 + 0.3;
          const ex = (ctr.tx + Math.cos(ang) * 28) * TILE_SIZE;
          const ey = (ctr.ty + Math.sin(ang) * 28) * TILE_SIZE;
          const raider = createEnemy(i % 2 === 0 ? 'zombie' : 'dark_mage', ex, ey, 1 + Math.min(1.5, day * 0.04));
          raider.name = `掠夺者·${['赤狼', '铁爪', '黑鸦', '沙匪'][i % 4]}`;
          raider.canCapture = true;
          game.enemies.surface.push(raider);
        }
        return {
          text: `警报！叙事者【${st.name}】触发敌对势力突袭：${count} 名掠夺者正逼近宗门！（击倒后可押入监牢劝降）`,
          tone: 'warn',
        };
      },
    },
    {
      id: 'trade_caravan',
      name: '友邦行商过境',
      category: 'diplomacy',
      tone: 'good',
      order: 7,
      execute: (game) => {
        game.inv.credits = (game.inv.credits || 0) + 180;
        return { text: '友邦行商车队路过宗门并缴纳过路商税 +180 币！', tone: 'good' };
      },
    },
  ];

  for (const spec of builtinSpecs) {
    if (!CoreRegistry.getIncident(spec.id)) {
      CoreRegistry.registerIncident(spec.id, spec, { source: 'colonySim' });
    }
  }
}

registerBuiltinStorytellerIncidents();

export function triggerStorytellerIncident(game, forcedId = null) {
  const cs = ensureColonySimState(game);
  if (!cs || !game.worlds?.surface) return { ok: false };
  registerBuiltinStorytellerIncidents();
  const st = STORYTELLERS[cs.storyteller] || STORYTELLERS.classic_chronicler;
  const day = game.day || 1;
  const w = game.worlds.surface;
  const ctr = World.getSafeZoneCenter(w);
  const res = CoreRegistry.executeRegisteredIncident(game, forcedId, {
    cs,
    st,
    world: w,
    ctr,
    wealthTotal: cs.wealth?.total || 100,
  });
  if (!res?.ok) return { ok: false, reason: res?.reason || 'incident_failed' };

  const chosen = res.id;
  const text = res.text;
  cs.lastIncidentDay = day;
  cs.historyLog.push({ day, wealth: cs.wealth?.total || 0, colonists: game.disciples?.length || 0, event: text });
  if (cs.historyLog.length > 60) cs.historyLog.shift();
  game.toast?.(text, res.tone || 'good');
  game.addLog?.(text, 'gold');
  return { ok: true, id: chosen, text };
}

export function applyBoxOrder(game, orderType, tx0, ty0, tx1, ty1) {
  const world = game?.worlds?.surface;
  const cs = ensureColonySimState(game);
  if (!world || !cs || !ORDER_TOOLS[orderType]) return { ok: false, count: 0 };
  const xMin = Math.min(tx0, tx1), xMax = Math.max(tx0, tx1);
  const yMin = Math.min(ty0, ty1), yMax = Math.max(ty0, ty1);
  let marked = 0;

  if (orderType === 'hunt') {
    for (const b of (game.beasts || [])) {
      if (!b || b.tamed || b.hp <= 0) continue;
      const bx = Math.floor(b.x / TILE_SIZE), by = Math.floor(b.y / TILE_SIZE);
      if (bx >= xMin && bx <= xMax && by >= yMin && by <= yMax) {
        b.markedForHunt = true;
        marked++;
      }
    }
    return { ok: true, count: marked, orderType };
  }

  for (let ty = yMin; ty <= yMax; ty++) {
    for (let tx = xMin; tx <= xMax; tx++) {
      const t = World.getTile(world, tx, ty, false);
      if (!t) continue;
      const match =
        (orderType === 'mine' && Boolean(t.rock || t.resource?.vein)) ||
        (orderType === 'chop' && Boolean(t.resource && ['pine', 'tree', 'bamboo', 'blossom_tree', 'frost_pine', 'palm_tree', 'spirit_tree'].includes(t.resource.type))) ||
        (orderType === 'harvest' && Boolean((t.crop && t.crop.growth >= (t.crop.maxGrowth || 100)) || t.resource?.forage)) ||
        (orderType === 'deconstruct' && Boolean(t.building && !t.building.hostile && !t.building.townOwned)) ||
        (orderType === 'allow');
      if (match) {
        cs.orders[`${tx},${ty}`] = orderType;
        marked++;
      }
    }
  }
  return { ok: true, count: marked, orderType };
}

// 周期性主循环更新（低开销：每 ~1.5s 更新一次房间/温度/财富/心情/俘虏/叙事者事件）
export function updateColonySim(game, dt) {
  if (!game || !Number.isFinite(dt) || dt <= 0) return;
  const cs = ensureColonySimState(game);
  if (!cs) return;

  // 确保所有常驻门人拥有完整 12 技能 / 特性 / 1–4 优先级 / 24h 作息表
  for (let i = 0; i < (game.disciples || []).length; i++) {
    const d = game.disciples[i];
    if (d && d.hp > 0) ensureDiscipleProfile(d, i);
  }

  game._colonySimAccum = (game._colonySimAccum || 0) + dt;
  if (game._colonySimAccum < 1.5) return;
  const stepDt = game._colonySimAccum;
  game._colonySimAccum = 0;

  // 1. 更新室温、房间与冷库状态
  if (cs.activeCondition && (game.day || 1) >= cs.activeCondition.endsDay) {
    game.toast?.(`异常天象【${cs.activeCondition.name}】已结束。`, 'good');
    cs.activeCondition = null;
  }
  scanRoomsAndTemperatures(game);
  computeColonyWealth(game);

  // 2. 更新门人精细心情向目标值缓慢靠拢 + 崩溃判定 + 医疗感染免疫赛跑 + 24h 作息状态
  const hour = Math.floor(game.timeOfDay ?? 12) % 24;
  for (const d of (game.disciples || [])) {
    if (!d || d.hp <= 0 || d.dead) continue;
    const { targetMood, breakThresh } = computeColonistThoughts(game, d);
    const curMood = Number.isFinite(d.mood) ? d.mood : 75;
    d.mood = Math.max(0, Math.min(100, curMood + (targetMood - curMood) * Math.min(1, stepDt * 0.08)));

    // 24h 作息指示
    const sched = d.schedule?.[hour] || 'anything';
    d._scheduleMode = sched;
    if (sched === 'sleep' && d.needs) {
      d.needs.rest = Math.min(100, (d.needs.rest ?? 70) + stepDt * 2.2);
    } else if (sched === 'joy' && d.needs) {
      d.needs.recreation = Math.min(100, (d.needs.recreation ?? 70) + stepDt * 2.5);
    }

    // 精神崩溃触发与自动平复
    if (d.mentalBreak) {
      d.mentalBreak.timer -= stepDt;
      if (d.mentalBreak.timer <= 0) {
        d.mentalBreak = null;
        d.mood = Math.max(d.mood, 45);
        game.toast?.(`门人【${d.name}】情绪平复，恢复正常工作（宣泄后心境回暖）`, 'good');
      }
    } else if (d.mood < breakThresh && Math.random() < 0.025) {
      const kinds = [
        { id: 'daze', name: '迷茫漫游', timer: 35 },
        { id: 'binge', name: '暴饮暴食', timer: 30 },
        { id: 'hide', name: '闭门独处', timer: 35 },
      ];
      d.mentalBreak = { ...kinds[Math.floor(Math.random() * kinds.length)] };
      game.toast?.(`精神崩溃！门人【${d.name}】心情过低陷入【${d.mentalBreak.name}】！`, 'warn');
    }

    // 感染 vs 免疫力赛跑
    if (d.healthSim && d.healthSim.infection > 0) {
      d.healthSim.infection = Math.min(100, d.healthSim.infection + stepDt * 0.35);
      d.healthSim.immunity = Math.min(100, d.healthSim.immunity + stepDt * (d.healthSim.tended ? 0.58 : 0.30));
      if (d.healthSim.immunity >= 100) {
        d.healthSim.infection = 0;
        d.healthSim.immunity = 0;
        d.healthSim.tended = false;
        game.toast?.(`门人【${d.name}】已成功产生抗体，战胜感染！`, 'good');
      }
    }
  }

  // 3. 检测远古威胁密室破墙 + 推进部分框选指令自动执行
  checkAncientDangerBreach(game);
  const orderKeys = Object.keys(cs.orders || {});
  if (orderKeys.length > 0 && game.worlds?.surface) {
    const world = game.worlds.surface;
    const workers = (game.disciples || []).filter(d => d && d.hp > 0 && !d.dead && !d.drafted && !d.mentalBreak);
    let processed = 0;
    for (const key of orderKeys) {
      if (processed >= 2) break;
      const ord = cs.orders[key];
      const [tx, ty] = key.split(',').map(Number);
      const tile = World.getTile(world, tx, ty, false);
      if (!tile) { delete cs.orders[key]; continue; }
      const nearWorker = workers.find(d => Math.hypot(d.x - (tx + 0.5) * TILE_SIZE, d.y - (ty + 0.5) * TILE_SIZE) < 18 * TILE_SIZE);
      if (!nearWorker && ord !== 'allow') continue;
      if (ord === 'mine' && tile.rock) {
        tile.rock = null;
        game.inv.stone = (game.inv.stone || 0) + 3;
        game.inv.iron = (game.inv.iron || 0) + 1;
        World.markTileDirty?.(world, tile);
        delete cs.orders[key];
        processed++;
      } else if (ord === 'chop' && tile.resource) {
        tile.resource = null;
        game.inv.wood = (game.inv.wood || 0) + 4;
        World.markTileDirty?.(world, tile);
        delete cs.orders[key];
        processed++;
      } else if (ord === 'harvest' && tile.crop && tile.crop.growth >= (tile.crop.maxGrowth || 100)) {
        tile.crop.growth = 0;
        game.inv.rice = (game.inv.rice || 0) + 2;
        World.markTileDirty?.(world, tile);
        delete cs.orders[key];
        processed++;
      } else if (ord === 'deconstruct' && tile.building && !tile.building.hostile && !tile.building.townOwned) {
        tile.building = null;
        game.inv.wood = (game.inv.wood || 0) + 2;
        game.inv.stone = (game.inv.stone || 0) + 2;
        World.markTileDirty?.(world, tile);
        World.syncBuildingIndexForTile?.(world, tile);
        delete cs.orders[key];
        processed++;
      } else if (ord === 'allow') {
        delete cs.orders[key];
      }
    }
  }

  // 4. 叙事者动态事件节奏检查
  const st = STORYTELLERS[cs.storyteller] || STORYTELLERS.classic_chronicler;
  const day = game.day || 1;
  if (day >= 2 && day - (cs.lastIncidentDay || 1) >= st.incidentIntervalDays) {
    triggerStorytellerIncident(game);
  }
}
