// 同门春秋 & 署名传奇杰作引擎：门人友情值 / 师徒传艺 / 共同记忆 / 挚友共铸传奇杰作 / 阵亡遗愿纪念物 / 宗门编年史权威入口
import { TILE_SIZE } from './config.js';
import * as Traditions from './traditions.js';
import { hasSimulationAuthority } from './coreRegistry.js';
import { observeDuty, observeEncounter, stepSectLives } from './sectLives.js';

export const MAX_MASTERWORKS = 36;
export const MAX_CHRONICLE_ENTRIES = 80;

const INTERACTION_CONFIG = {
  rescue:   { gain: 14, label: '生死相扶', verb: '危难相扶', cd: 1.5 },
  campfire: { gain: 6,  label: '围炉夜话', verb: '围炉夜话', cd: 6.0 },
  spar:     { gain: 8,  label: '演武切磋', verb: '切磋剑艺', cd: 6.0 },
  build:    { gain: 7,  label: '同场营造', verb: '并肩营造', cd: 6.0 },
  mentor:   { gain: 10, label: '师徒传艺', verb: '倾囊传艺', cd: 1.5 },
  battle:   { gain: 9,  label: '血战同袍', verb: '并肩血战', cd: 6.0 },
  chat:     { gain: 5,  label: '宗门闲叙', verb: '相谈甚欢', cd: 6.0 },
};

// 所有杰作蓝图严格满足 真实原料投入成本 >= 产物标称价值，杜绝任何无本套利，同时沉淀真实有上限的宗门底蕴加成！
const MASTERWORK_TEMPLATES = [
  {
    id: 'formation_patch_box',
    name: '续阵匣',
    category: '护山法宝',
    icon: '具',
    itemId: 'formation_patch_box',
    itemQty: 1,
    cost: { iron: 8, spirit_stone: 4, chip: 2 },
    effectDesc: '铸成可实装护山秘宝【续阵匣 ×1】（瞬修断柱并回复 45% 阵盾），全宗护山阵盾上限 +4%',
    passiveBonus: { formationShieldPct: 4 },
    storyFn: (a, b, sect, day, year, mem) =>
      `第${year}年第${day}日，${a.name}与${b.name}忆及「${mem}」，彻夜伏案共铸护山秘宝【续阵匣】，内置八卦自鸣续脉符芯，可在大阵濒危时一瞬弥合破口！`,
  },
  {
    id: 'spirit_focus_core',
    name: '灵脉聚能芯',
    category: '天工神机',
    icon: '核',
    itemId: 'battery',
    itemQty: 3,
    cost: { iron: 6, copper: 6, spirit_stone: 4 },
    effectDesc: '凝聚高纯【聚灵电池 ×3】，全宗天工产线效率永久 +3%（上限 +15%）',
    passiveBonus: { factorySpeedPct: 3 },
    storyFn: (a, b, sect, day, year, mem) =>
      `第${year}年第${day}日，${a.name}精校铜丝阵纹，${b.name}以灵气淬火，将「${mem}」的默契化作【灵脉聚能芯】，照亮了${sect}天工坊的整夜灯火。`,
  },
  {
    id: 'azure_bane_blade',
    name: '青锋斩煞剑',
    category: '镇宗灵兵',
    icon: '战',
    itemId: 'scroll_sword_rain',
    itemQty: 1,
    bonusItemId: 'ammo',
    bonusItemQty: 20,
    cost: { iron: 10, spirit_stone: 5, coal: 6 },
    effectDesc: '锻出剑意匣藏【青冥剑雨诀 ×1】与【灵能弹药 ×20】，全宗近战剑威 +3%（上限 +15%）',
    passiveBonus: { meleeDmgPct: 3 },
    storyFn: (a, b, sect, day, year, mem) =>
      `第${year}年第${day}日，${a.name}挥锤百炼、${b.name}引剑意刻铭，在「${mem}」后联手铸成【青锋斩煞剑】，剑鸣清越响彻${sect}演武坪！`,
  },
  {
    id: 'thunder_array_charm',
    name: '九霄引雷阵符',
    category: '护山雷器',
    icon: '雷',
    itemId: 'scroll_lightning',
    itemQty: 1,
    cost: { copper: 8, spirit_stone: 6, chip: 2 },
    effectDesc: '铭刻【九霄神雷诀 ×1】，全宗远程灵威 +2% · 护山阵盾上限 +3%',
    passiveBonus: { formationShieldPct: 3, rangedDmgPct: 2 },
    storyFn: (a, b, sect, day, year, mem) =>
      `第${year}年第${day}日，雷雨将至之际，${a.name}与${b.name}借天雷淬铜片、以「${mem}」为念，合力封成【九霄引雷阵符】献予宗门！`,
  },
  {
    id: 'jade_vital_furnace',
    name: '回春青玉丹鼎',
    category: '丹道秘宝',
    icon: '鼎',
    itemId: 'pill_qi',
    itemQty: 3,
    bonusItemId: 'spirit_meal',
    bonusItemQty: 2,
    cost: { stone: 16, spirit_stone: 6, wood: 12 },
    effectDesc: '炼成极品【聚气丹 ×3】与【灵米仙膳 ×2】，全宗修为获取 +3%（上限 +18%）',
    passiveBonus: { cultPct: 3 },
    storyFn: (a, b, sect, day, year, mem) =>
      `第${year}年第${day}日，${a.name}细雕青玉鼎耳、${b.name}文火控丹，念及「${mem}」的温情，一炉双成【回春青玉丹鼎】与数枚灵丹珍膳。`,
  },
];

const FALLEN_WISHES = [
  (sect) => `「替我守住${sect}的灯火与灵田…」`,
  (sect) => `「护山阵柱绝不可倒，替我看一眼盛世${sect}…」`,
  () => '「把这枚旧物留给你，下次血月，代我多斩两只妖尸…」',
  () => '「别难过，咱们一起种下的那片稻谷快熟了…」',
];

const FALLEN_KEEPSAKES = [
  (name) => `${name}的刻纹剑穗`,
  (name) => `${name}的旧灵玉佩`,
  (name) => `${name}的铜制游标尺`,
  (name) => `${name}亲手缝的护腕`,
];

const CHRONICLE_CATEGORY_DEFAULTS = {
  kinship:    { icon: '盟', title: '同门佳话' },
  mentorship: { icon: '学', title: '宗门师承' },
  masterwork: { icon: '锻', title: '传奇杰作' },
  memorial:   { icon: '灯', title: '同门遗愿' },
  diplomacy:  { icon: '域', title: '九州外交' },
  war:        { icon: '战', title: '列国战火' },
  battle:     { icon: '战', title: '宗门战果' },
  bond:       { icon: '心', title: '月下同契' },
  formation:  { icon: '丹', title: '护山大阵' },
  festival:   { icon: '灯', title: '仙侠佳节' },
  milestone:  { icon: '殿', title: '宗门纪元' },
};

let _lifeSeq = 1;

export function isPermanentDisciple(d) {
  return !!(d && typeof d === 'object' && !d._isAllyReinforcement && !d.isAllyReinforcement && !d._temporaryAlly);
}

export function ensureDiscipleLifeId(d) {
  if (!d || typeof d !== 'object') return null;
  if (typeof d.lifeId === 'string' && d.lifeId.length > 0) return d.lifeId;
  d.lifeId = `life_${d.id ?? 'd'}_${_lifeSeq++}`;
  return d.lifeId;
}

function getFriendshipTier(val) {
  if (val >= 85) return '莫逆之交';
  if (val >= 60) return '挚友';
  if (val >= 25) return '同袍';
  return '初识';
}

function getSimTime(game) {
  if (typeof game?.simElapsed === 'number') return game.simElapsed;
  return game?.elapsed || 0;
}

function resolveDisciple(game, ref) {
  if (!ref) return null;
  if (typeof ref === 'object' && ref.id !== undefined) return ref;
  return (game?.disciples || []).find(d => d && (d.id === ref || d.name === ref)) || null;
}

// 权威宗门编年史写入入口（统一留存上限 MAX_CHRONICLE_ENTRIES = 80，规范分类与结构，供全项目共用！）
export function appendSectChronicle(game, entry) {
  if (!game || !entry) return null;
  if (!Array.isArray(game.sectChronicle)) game.sectChronicle = [];
  const raw = typeof entry === 'string' ? { text: entry } : entry;
  const day = Math.max(1, Math.floor(Number.isFinite(Number(raw.day)) ? Number(raw.day) : (game.day || 1)));
  const year = Math.max(1, Math.floor(Number.isFinite(Number(raw.year)) ? Number(raw.year) : (game.year || 1)));
  const category = String(raw.category || raw.tag || 'milestone').trim() || 'milestone';
  const def = CHRONICLE_CATEGORY_DEFAULTS[category] || CHRONICLE_CATEGORY_DEFAULTS.milestone;
  const id = String(raw.id || `ch_${category}_${day}_${Date.now().toString(36)}_${game.sectChronicle.length + 1}`);

  // 同 id 幂等防重
  if (game.sectChronicle.length > 0 && game.sectChronicle[0]?.id === id) {
    return game.sectChronicle[0];
  }

  const normalized = {
    id,
    day,
    year,
    season: raw.season || undefined,
    category,
    tag: String(raw.tag || category),
    icon: String(raw.icon || def.icon),
    title: String(raw.title || def.title),
    text: String(raw.text || raw.summary || raw.title || ''),
    actors: Array.isArray(raw.actors) ? raw.actors.map(a => String(a)).filter(Boolean).slice(0, 8) : [],
    cause: String(raw.cause || def.title),
    outcome: String(raw.outcome || ''),
  };

  game.sectChronicle.unshift(normalized);
  if (game.sectChronicle.length > MAX_CHRONICLE_ENTRIES) {
    game.sectChronicle.length = MAX_CHRONICLE_ENTRIES;
  }
  return normalized;
}

// 统一门人经验与成长曲线（常规劳作/战斗与师徒传艺 100% 共用单一成长公式！）
export function grantDiscipleXp(d, amount, game = null, source = '') {
  if ((game && !hasSimulationAuthority(game)) || !d || !isPermanentDisciple(d) || d.hp <= 0) return { leveledUp: false, level: d?.level || 1 };
  const gain = Number(amount);
  if (!Number.isFinite(gain) || gain <= 0) return { leveledUp: false, level: d.level || 1 };

  ensureDiscipleLifeId(d);
  if (source === 'duty') observeDuty(game,d,gain);
  d.level = Math.max(1, Math.floor(d.level || 1));
  d.xp = Math.max(0, Number(d.xp || 0)) + gain;

  let leveledUp = false;
  const MAX_LEVEL = 12;
  while (d.level < MAX_LEVEL) {
    const req = 80 + d.level * 45;
    if (d.xp < req) break;
    d.xp -= req;
    d.level += 1;
    leveledUp = true;
    d.maxHp = (d.maxHp || 100) + 12;
    d.hp = Math.min(d.maxHp, (d.hp || d.maxHp) + 20);
    d.dmg = (d.dmg || 16) + 3;
    d.speed = Math.min(170, (d.speed || 100) + 2);
    d.mood = Math.min(100, (d.mood ?? 80) + 8);
    if (game) {
      if (game.activeLayer === 'surface') {
        game.spawnFloat?.(d.x, d.y - 22, `${d.name} Lv.${d.level}！`, '#e9c46a');
        game.spawnParticles?.(d.x, d.y - 8, '#e9c46a', 9);
      }
      game.addLog?.(`门人【${d.name}】历练精进，晋升至 Lv.${d.level}！`, 'gold');
    }
  }
  return { leveledUp, level: d.level, xp: d.xp };
}

function setBubbleSafe(d, text, timer = 3.8) {
  if (!d || !text) return;
  d.bubble = { text, timer };
}

function addItemSafe(game, itemId, qty) {
  if (!game || !itemId || !qty) return;
  if (typeof game.addItem === 'function') {
    game.addItem(itemId, qty, {campDelivery:true});
  } else {
    if (!game.inv || typeof game.inv !== 'object') game.inv = {};
    game.inv[itemId] = (game.inv[itemId] || 0) + qty;
  }
}

function hasResources(inv, cost) {
  if (!inv || !cost) return false;
  for (const [k, v] of Object.entries(cost)) {
    if (!Number.isFinite(inv[k]) || inv[k] < v) return false;
  }
  return true;
}

function consumeResources(inv, cost, allowPartial = false) {
  const paid = {};
  if (!inv || !cost) return paid;
  for (const [k, v] of Object.entries(cost)) {
    const have = Math.max(0, Math.floor(Number(inv[k]) || 0));
    const take = allowPartial ? Math.min(have, v) : v;
    if (take > 0) {
      inv[k] = Math.max(0, have - take);
      paid[k] = take;
    }
  }
  return paid;
}

export function cleanupKinshipTemporaryRefs(game) {
  if (!game?.sectKinship) return 0;
  const st = game.sectKinship;
  const tempIds = new Set(
    (game.disciples || [])
      .filter(d => d && !isPermanentDisciple(d))
      .map(d => d.id)
  );
  if (tempIds.size === 0) return 0;
  let removed = 0;
  for (const [k, pair] of Object.entries(st.pairs || {})) {
    if (!pair || tempIds.has(pair.aId) || tempIds.has(pair.bId)) {
      delete st.pairs[k];
      removed++;
    }
  }
  for (const [appId, rec] of Object.entries(st.mentors || {})) {
    if (!rec || tempIds.has(appId) || tempIds.has(rec.mentorId) || tempIds.has(rec.apprenticeId)) {
      delete st.mentors[appId];
      removed++;
    }
  }
  if (Array.isArray(st.memorials)) {
    const before = st.memorials.length;
    st.memorials = st.memorials.filter(m => m && !tempIds.has(m.fallenId) && !tempIds.has(m.mournerId));
    removed += before - st.memorials.length;
  }
  return removed;
}

export function ensureKinshipState(game) {
  if (!game) return null;
  if (!game.sectKinship || typeof game.sectKinship !== 'object') {
    game.sectKinship = {};
  }
  const st = game.sectKinship;
  if (!st.pairs || typeof st.pairs !== 'object' || Array.isArray(st.pairs)) st.pairs = {};
  if (!st.mentors || typeof st.mentors !== 'object' || Array.isArray(st.mentors)) st.mentors = {};
  if (!Array.isArray(st.memorials)) st.memorials = [];
  if (!Array.isArray(st.fallenLifeIds)) st.fallenLifeIds = [];
  if (typeof st.lastMasterworkDay !== 'number' || !Number.isFinite(st.lastMasterworkDay)) st.lastMasterworkDay = 0;
  if (typeof st.masterworkCd !== 'number' || !Number.isFinite(st.masterworkCd)) st.masterworkCd = 0;
  if (typeof st.mentorScanTimer !== 'number' || !Number.isFinite(st.mentorScanTimer)) st.mentorScanTimer = 2.5;
  if (typeof st.pairScanTimer !== 'number' || !Number.isFinite(st.pairScanTimer)) st.pairScanTimer = 1.5;
  if (typeof st.nextMasterworkSeq !== 'number' || !Number.isFinite(st.nextMasterworkSeq)) st.nextMasterworkSeq = 1;
  if (!Array.isArray(game.sectMasterworks)) game.sectMasterworks = [];
  if (game.sectMasterworks.length > MAX_MASTERWORKS) game.sectMasterworks.length = MAX_MASTERWORKS;

  // 为所有常驻门人补全唯一 lifeId，并剔除临时援军误写入的社交引用
  for (const d of (game.disciples || [])) {
    if (isPermanentDisciple(d)) ensureDiscipleLifeId(d);
  }
  cleanupKinshipTemporaryRefs(game);
  return st;
}

function getOrStartPair(st,key,a,b,kind,day) {
  let pair = st.pairs[key];
  if (!pair) {
    pair = {
      key,
      aId: a.id,
      bId: b.id,
      aName: a.name || '门人甲',
      bName: b.name || '门人乙',
      friendship: 0,
      tier: '初识',
      interactions: 0,
      lastKind: kind,
      lastDay: day,
      lastKindAt: {},
      sharedMemories: [],
    };
    st.pairs[key] = pair;
  } else {
    pair.aName = a.name || pair.aName;
    pair.bName = b.name || pair.bName;
    if (!pair.lastKindAt || typeof pair.lastKindAt !== 'object') {
      pair.lastKindAt = {};
      if (pair.lastKind && typeof pair.lastSimAt === 'number') {
        pair.lastKindAt[pair.lastKind] = pair.lastSimAt;
      }
    }
  }
  return pair;
}

function recordLifeOutcome(game, owner, peer, result) {
  const { label, line, title, relation, id } = result;
  const day = game.day || 1, year = game.year || 1;
  const names = peer ? [owner.name,peer.name] : [owner.name];
  const text = names.join('与')+' · '+line;
  if (peer) {
    const [a,b] = String(owner.id) < String(peer.id) ? [owner,peer] : [peer,owner];
    const pair = getOrStartPair(game.sectKinship,a.id+'|'+b.id,a,b,'promise',day);
    if (result.inherited !== undefined) {
      pair.friendship = result.inherited;
      pair.tier = getFriendshipTier(pair.friendship);
      if (result.recent) pair.sharedMemories = [{ ...result.recent, year, kind:'promise' }];
      return;
    }
    pair.friendship = Math.max(0,Math.min(100,(pair.friendship || 0)+relation));
    pair.tier = getFriendshipTier(pair.friendship);
    pair.interactions = (pair.interactions || 0) + 1;
    pair.lastKind = 'promise';
    pair.lastDay = day;
    if (!Array.isArray(pair.sharedMemories)) pair.sharedMemories = [];
    pair.sharedMemories.unshift({ day,year,kind:'promise',label,text });
    if (pair.sharedMemories.length > 6) pair.sharedMemories.length = 6;
  }
  appendSectChronicle(game, { id:'sect_lives_'+id, category:'kinship', title:label, text,
    actors:names, cause:title, outcome:line });
}

export function recordDiscipleInteraction(game, d1Ref, d2Ref, kind = 'chat') {
  if (!hasSimulationAuthority(game)) return null;
  const st = ensureKinshipState(game);
  const d1 = resolveDisciple(game, d1Ref);
  const d2 = resolveDisciple(game, d2Ref);
  // 严格排除临时同盟援军参与永久社交图
  if (!isPermanentDisciple(d1) || !isPermanentDisciple(d2) || d1.id === d2.id) return null;

  const [a, b] = String(d1.id) < String(d2.id) ? [d1, d2] : [d2, d1];
  const key = `${a.id}|${b.id}`;
  const cfg = INTERACTION_CONFIG[kind] || INTERACTION_CONFIG.chat;
  const day = Math.max(1, Math.floor(game.day || 1));
  const year = Math.max(1, Math.floor(game.year || 1));
  const nowSim = getSimTime(game);

  const pair = getOrStartPair(st,key,a,b,kind,day);

  // 按交互类型独立追踪冷却（围炉/切磋/急救/传艺互不阻塞！）
  const minGap = cfg.cd ?? 6.0;
  const prevAt = pair.lastKindAt[kind];
  if (typeof prevAt === 'number' && (nowSim - prevAt) >= 0 && (nowSim - prevAt) < minGap) {
    return pair;
  }

  const prevVal = pair.friendship || 0;
  const prevTier = pair.tier || getFriendshipTier(prevVal);
  const tradMods = Traditions.getTraditionModifiers(game);
  const scaledGain = Math.max(1, Math.round(cfg.gain * (tradMods.friendshipGainMult || 1.0)));
  pair.friendship = Math.min(100, Math.round(prevVal + scaledGain));
  pair.tier = getFriendshipTier(pair.friendship);
  pair.interactions = (pair.interactions || 0) + 1;
  pair.lastKind = kind;
  pair.lastDay = day;
  pair.lastKindAt[kind] = nowSim;

  const memText = kind === 'rescue'
    ? `第${day}日，${d1.name}于危难间搀扶重伤的${d2.name}回床救治`
    : kind === 'campfire'
      ? `第${day}日夜，${a.name}与${b.name}围炉夜话，共叙宗门心志`
      : kind === 'spar'
        ? `第${day}日，${a.name}与${b.name}于演武桩前切磋剑艺`
        : kind === 'build'
          ? `第${day}日，${a.name}与${b.name}同场营造修缮宗门基业`
          : kind === 'mentor'
            ? `第${day}日，${d1.name}倾囊指点${d2.name}修行与百艺心得`
            : kind === 'battle'
              ? `第${day}日，${a.name}与${b.name}在妖潮中背靠背血战退敌`
              : `第${day}日，${a.name}与${b.name}相谈甚欢`;

  if (!Array.isArray(pair.sharedMemories)) pair.sharedMemories = [];
  const dupRecent = pair.sharedMemories[0] && pair.sharedMemories[0].day === day && pair.sharedMemories[0].kind === kind;
  if (!dupRecent) {
    pair.sharedMemories.unshift({ day, year, kind, label: cfg.label, text: memText });
    if (pair.sharedMemories.length > 6) pair.sharedMemories.length = 6;
  }

  if (!dupRecent) observeEncounter(game,d1,d2,kind);
  if (kind === 'campfire' || kind === 'rescue') {
    const locTx = Math.floor(((a.x + b.x) * 0.5) / (TILE_SIZE || 32));
    const locTy = Math.floor(((a.y + b.y) * 0.5) / (TILE_SIZE || 32));
    Traditions.recordSpatialMemory(game, {
      kind: kind === 'campfire' ? 'campfire_bond' : 'rescue_bond',
      subjectId: a.id,
      subjectName: a.name,
      witnessIds: [b.id],
      location: { tx: locTx, ty: locTy },
      intensity: kind === 'rescue' ? 68 : 48,
      label: memText,
    });
  }

  if ((prevVal < 60 && pair.friendship >= 60) || (prevVal < 85 && pair.friendship >= 85)) {
    const milestone = pair.friendship >= 85 ? '莫逆之交' : '生死挚友';
    a.mood = Math.min(100, (a.mood ?? 80) + 8);
    b.mood = Math.min(100, (b.mood ?? 80) + 8);
    setBubbleSafe(a, pair.friendship >= 85 ? `「得${b.name}此生无憾！」` : `「${b.name}，日后咱们联手干番大事！」`, 4.0);
    setBubbleSafe(b, pair.friendship >= 85 ? `「同生共死，不负宗门！」` : `「好！咱们携手共铸传奇！」`, 4.0);
    game.spawnParticles?.((a.x + b.x) * 0.5, (a.y + b.y) * 0.5 - 10, '#f472b6', 10);
    game.addLog?.(`【同门佳话】${a.name}与${b.name}因「${cfg.label}」结为【${milestone}】（友情 ${pair.friendship}）！`, 'good');
    const mTx = Math.floor(((a.x + b.x) * 0.5) / (TILE_SIZE || 32));
    const mTy = Math.floor(((a.y + b.y) * 0.5) / (TILE_SIZE || 32));
    Traditions.recordSpatialMemory(game, {
      kind: 'feast',
      subjectId: a.id,
      subjectName: a.name,
      witnessIds: [b.id],
      location: { tx: mTx, ty: mTy },
      intensity: pair.friendship >= 85 ? 82 : 66,
      label: `${a.name}与${b.name}于此结为【${milestone}】`,
    });
    appendSectChronicle(game, {
      category: 'kinship',
      icon: '盟',
      title: `${a.name}与${b.name}结为${milestone}`,
      text: `${memText}，二人情谊升华为【${milestone}】，共事与共铸杰作默契大增。`,
      actors: [a.name, b.name],
      cause: cfg.label,
      outcome: `情谊晋升：${prevTier} → ${pair.tier}`,
    });
  }

  return pair;
}

export function recordDiscipleFallen(game, fallenRef) {
  if (!game) return [];
  const st = ensureKinshipState(game);
  const fallen = resolveDisciple(game, fallenRef);
  // 严格排除临时援军 & 按唯一 lifeId 幂等限发一次（同时持久化在门人自身 _keepsakeSettledLifeId，即使经历 201+ 次其他阵亡淘汰也绝不复发！）
  if (!isPermanentDisciple(fallen)) return [];
  const lifeId = ensureDiscipleLifeId(fallen);
  if (fallen._keepsakeSettledLifeId === lifeId || st.fallenLifeIds.includes(lifeId)) return [];
  fallen._keepsakeSettledLifeId = lifeId;
  st.fallenLifeIds.push(lifeId);
  if (st.fallenLifeIds.length > 1000) st.fallenLifeIds.shift();

  const sect = game.sectName || '太初本宗';
  const day = Math.max(1, Math.floor(game.day || 1));
  const year = Math.max(1, Math.floor(game.year || 1));
  const alive = (game.disciples || []).filter(d => isPermanentDisciple(d) && d.id !== fallen.id && d.hp > 0);
  const created = [];

  for (const d of alive) {
    const [aId, bId] = String(d.id) < String(fallen.id) ? [d.id, fallen.id] : [fallen.id, d.id];
    const pair = st.pairs[`${aId}|${bId}`];
    const isMentorOrApprentice = st.mentors[d.id]?.mentorId === fallen.id || st.mentors[fallen.id]?.mentorId === d.id;
    const friendship = pair?.friendship || 0;
    if (friendship < 35 && !isMentorOrApprentice) continue;

    const hash = Math.abs((String(fallen.id).length * 7 + created.length * 3 + day) % FALLEN_WISHES.length);
    const wish = FALLEN_WISHES[hash](sect);
    const keepsake = FALLEN_KEEPSAKES[hash % FALLEN_KEEPSAKES.length](fallen.name);
    const mem = {
      id: `mem_${lifeId}_${d.id}`,
      lifeId,
      fallenId: fallen.id,
      fallenName: fallen.name,
      mournerId: d.id,
      mournerName: d.name,
      friendship: Math.max(friendship, isMentorOrApprentice ? 55 : friendship),
      relation: isMentorOrApprentice ? '师徒' : (pair?.tier || '同袍'),
      wish,
      keepsake,
      day,
      year,
    };
    st.memorials.unshift(mem);
    if (st.memorials.length > 30) st.memorials.length = 30;
    if (!Array.isArray(d.keepsakes)) d.keepsakes = [];
    d.keepsakes.unshift({ lifeId, fromName: fallen.name, keepsake, wish, day, year });
    if (d.keepsakes.length > 5) d.keepsakes.length = 5;
    d.mood = Math.max(15, (d.mood ?? 70) - 12);
    // 继承遗志：单名门人最多叠 3 次遗愿坚韧（+6%/次），防无限滚雪球
    const resolveStacks = d._fallenResolveStacks || 0;
    if (resolveStacks < 3) {
      d._fallenResolveStacks = resolveStacks + 1;
      d.dmg = Math.round((d.dmg || 16) * 1.06);
    }
    setBubbleSafe(d, `「${fallen.name}，我会带着${keepsake}守住宗门！」`, 4.8);
    created.push(mem);
  }

  if (created.length > 0) {
    const names = created.map(m => m.mournerName).join('、');
    const lead = created[0];
    game.addLog?.(`【同门遗愿】${fallen.name}英勇殒落，${names}珍藏【${lead.keepsake}】并铭记遗愿：${lead.wish}`, 'warn');
    appendSectChronicle(game, {
      category: 'memorial',
      icon: '灯',
      title: `${fallen.name}遗愿托付同门`,
      text: `${fallen.name}力战殒落，${names}收起【${lead.keepsake}】，立誓承其遗愿：${lead.wish}`,
      actors: [fallen.name, ...created.map(m => m.mournerName)],
      cause: '同门殒落',
      outcome: `${names}珍藏纪念物并承继遗愿`,
    });
    Traditions.recordSpatialMemory(game, {
      kind: 'fallen_hero',
      subjectId: fallen.id,
      subjectName: fallen.name,
      witnessIds: created.map(m => m.mournerId),
      location: { tx: Math.floor((fallen.x || 0) / (TILE_SIZE || 32)), ty: Math.floor((fallen.y || 0) / (TILE_SIZE || 32)) },
      intensity: 90,
      label: `${fallen.name}英勇殒落，${names}珍藏【${lead.keepsake}】承其遗愿`,
    });
  }
  return created;
}

export function updateDiscipleKinship(game, dt) {
  if (!hasSimulationAuthority(game) || dt <= 0) return;
  const st = ensureKinshipState(game);
  st.masterworkCd = Math.max(0, (st.masterworkCd || 0) - dt);
  if (game.activeLayer !== 'surface') return;

  stepSectLives(game,dt,recordLifeOutcome);

  // 严格仅统计存活的常驻宗门门人（排除临时同盟援军！）
  const alive = (game.disciples || []).filter(d => isPermanentDisciple(d) && d.hp > 0);
  if (alive.length < 2) return;

  // 1. 每 4 秒扫描一次同场共事 / 围炉 / 演武 / 并肩战斗门人，自然积累友情值
  st.pairScanTimer = (st.pairScanTimer ?? 1.5) - dt;
  if (st.pairScanTimer <= 0) {
    st.pairScanTimer = 4.0;
    const cap = Math.min(alive.length, 32);
    for (let i = 0; i < cap; i++) {
      const d1 = alive[i];
      for (let j = i + 1; j < cap; j++) {
        const d2 = alive[j];
        const dist = Math.hypot(d1.x - d2.x, d1.y - d2.y);
        if (dist > 115) continue;
        const s1 = d1.state || '';
        const s2 = d2.state || '';
        if (s1 === '篝火夜话' && s2 === '篝火夜话') {
          recordDiscipleInteraction(game, d1, d2, 'campfire');
        } else if (s1.includes('演武') && s2.includes('演武')) {
          recordDiscipleInteraction(game, d1, d2, 'spar');
        } else if ((s1.includes('修缮') || s1.includes('建造') || s1.includes('营造')) && (s2.includes('修缮') || s2.includes('建造') || s2.includes('营造'))) {
          recordDiscipleInteraction(game, d1, d2, 'build');
        } else if (s1.includes('激战') && s2.includes('激战')) {
          recordDiscipleInteraction(game, d1, d2, 'battle');
        }
      }
    }
  }

  // 2. 每 6 秒检查师徒传艺：高阶常驻弟子 (Lv >= 3) 自主指点附近低阶弟子，使用统一 grantDiscipleXp 成长曲线！
  st.mentorScanTimer = (st.mentorScanTimer ?? 2.5) - dt;
  if (st.mentorScanTimer <= 0) {
    st.mentorScanTimer = 6.0;
    // 每名弟子每天至多听一课，要在双方醒着且真实休整、演武或研习时才授课。
    const day = Math.max(1, Math.floor(game.day || 1));
    const hour = Math.floor(game.timeOfDay ?? 12) % 24;
    const available = alive.filter(d => !d.away && !d.onExpedition && !d.inSiege && !d.isSiegeEngine &&
      !d.drafted && !d.mentalBreak && !d.mentalState?.active && d.schedule?.[hour] !== 'sleep' &&
      /^(宗门休整|篝火夜话|屋檐避雨|演武修练|研习|潜心悟道)/.test(d.state));
    const seniors = available.filter(d => (d.level || 1) >= 3);
    const juniors = available.filter(d => st.mentors[d.id]?.lastLessonDay !== day);

    let taughtThisTick = 0;
    for (const sen of seniors) {
      if (taughtThisTick >= 2) break;
      let bestApp = null;
      let bestD = 155;
      for (const jun of juniors) {
        if (jun.id === sen.id || (jun.level || 1) >= (sen.level || 1)) continue;
        const existingMentor = st.mentors[jun.id];
        if (existingMentor?.lastLessonDay === day) continue;
        if (existingMentor && existingMentor.mentorId !== sen.id) {
          if (alive.some(x => x.id === existingMentor.mentorId)) continue;
        }
        const dist = Math.hypot(sen.x - jun.x, sen.y - jun.y);
        const bonusBias = existingMentor?.mentorId === sen.id ? -35 : 0;
        if (dist + bonusBias < bestD && dist <= 155) {
          bestD = dist + bonusBias;
          bestApp = jun;
        }
      }
      if (!bestApp) continue;

      const isNewBond = !st.mentors[bestApp.id] || st.mentors[bestApp.id].mentorId !== sen.id;
      if (isNewBond) {
        st.mentors[bestApp.id] = {
          mentorId: sen.id,
          mentorName: sen.name,
          apprenticeId: bestApp.id,
          apprenticeName: bestApp.name,
          lessons: 1,
          startedDay: day,
          lastLessonDay: day,
        };
        bestApp.mentorId = sen.id;
        game.addLog?.(`【宗门师承】Lv.${sen.level} ${sen.name}正式收 Lv.${bestApp.level || 1} ${bestApp.name}为徒，倾囊传授修行与百艺！`, 'gold');
        appendSectChronicle(game, {
          category: 'mentorship',
          icon: '学',
          title: `${sen.name}收${bestApp.name}为徒`,
          text: `第${day}日，高阶弟子${sen.name}（Lv.${sen.level}）见${bestApp.name}勤勉聪慧，于宗门中立下师承之礼，传艺授道。`,
          actors: [sen.name, bestApp.name],
          cause: '师徒传艺',
          outcome: `${bestApp.name}修行速度与实战经验持续精进`,
        });
      } else {
        st.mentors[bestApp.id].lessons = (st.mentors[bestApp.id].lessons || 0) + 1;
        st.mentors[bestApp.id].lastLessonDay = day;
        bestApp.mentorId = sen.id;
      }

      const xpGain = 16 + Math.min(12, ((sen.level || 3) - (bestApp.level || 1)) * 4);
      grantDiscipleXp(bestApp, xpGain, game);
      grantDiscipleXp(sen, 6, game);
      recordDiscipleInteraction(game, sen, bestApp, 'mentor');

      setBubbleSafe(sen, `「${bestApp.name}，气沉丹田，看我这一式！」`, 3.6);
      setBubbleSafe(bestApp, `「多谢${sen.name}师父指点，受益匪浅！」`, 3.6);
      game.spawnFloat?.(bestApp.x, bestApp.y - 20, `+${xpGain} 师徒传艺`, '#fde047');
      game.spawnParticles?.(bestApp.x, bestApp.y - 8, '#fde047', 6);
      taughtThisTick += 1;
    }
  }

  // 3. 挚友自主共铸传奇杰作检测（与手动调用共用同一 triggerMasterworkCreation 冷却与材料事务！）
  if (st.masterworkCd <= 0 && alive.length >= 2) {
    const hasClosePair = Object.values(st.pairs).some(p =>
      p && (p.friendship || 0) >= 60 &&
      alive.some(d => d.id === p.aId) &&
      alive.some(d => d.id === p.bId)
    );
    if (hasClosePair && Math.random() < dt * 0.08) {
      const res = triggerMasterworkCreation(game, { force: false, auto: true });
      if (!res.ok && res.reason === 'insufficient_materials') {
        st.masterworkCd = 25;
      }
    }
  }
}

export function getDiscipleRelationships(game, discipleIdOrObj) {
  const st = ensureKinshipState(game);
  const dObj = resolveDisciple(game, discipleIdOrObj);
  if (dObj && !isPermanentDisciple(dObj)) {
    return { discipleId: dObj.id, friends: [], mentor: null, apprentices: [], memorials: [], masterworks: [] };
  }
  const id = dObj ? dObj.id : discipleIdOrObj;
  const friends = [];
  if (id !== undefined && id !== null) {
    for (const pair of Object.values(st.pairs)) {
      if (!pair) continue;
      if (pair.aId === id || pair.bId === id) {
        const isA = pair.aId === id;
        friends.push({
          partnerId: isA ? pair.bId : pair.aId,
          partnerName: isA ? pair.bName : pair.aName,
          friendship: pair.friendship || 0,
          tier: pair.tier || getFriendshipTier(pair.friendship || 0),
          interactions: pair.interactions || 0,
          lastKind: pair.lastKind || 'chat',
          lastDay: pair.lastDay || 1,
          memories: Array.isArray(pair.sharedMemories) ? pair.sharedMemories : [],
        });
      }
    }
    friends.sort((x, y) => (y.friendship || 0) - (x.friendship || 0));
  }

  const mentor = (id !== undefined && id !== null && st.mentors[id]) ? st.mentors[id] : null;
  const apprentices = Object.values(st.mentors).filter(m => m && m.mentorId === id);
  const memorials = st.memorials.filter(m => m && m.mournerId === id);
  const masterworks = (game?.sectMasterworks || []).filter(mw =>
    Array.isArray(mw?.creators) && mw.creators.some(c => c.id === id)
  );

  return {
    discipleId: id,
    friends,
    mentor,
    apprentices,
    memorials,
    masterworks,
  };
}

export function getSectMasterworks(game) {
  ensureKinshipState(game);
  return game?.sectMasterworks || [];
}

// 真实可感、严格有上限的传奇杰作被动底蕴加成（供战斗/护山/产线/修炼消费）
export function getMasterworkPassiveBonuses(game) {
  const list = Array.isArray(game?.sectMasterworks) ? game.sectMasterworks.slice(0, MAX_MASTERWORKS) : [];
  let formationShieldPct = 0;
  let factorySpeedPct = 0;
  let meleeDmgPct = 0;
  let rangedDmgPct = 0;
  let cultPct = 0;
  for (const mw of list) {
    const pb = mw?.passiveBonus;
    if (!pb || typeof pb !== 'object') continue;
    formationShieldPct += Math.max(0, Number(pb.formationShieldPct) || 0);
    factorySpeedPct += Math.max(0, Number(pb.factorySpeedPct) || 0);
    meleeDmgPct += Math.max(0, Number(pb.meleeDmgPct) || 0);
    rangedDmgPct += Math.max(0, Number(pb.rangedDmgPct) || 0);
    cultPct += Math.max(0, Number(pb.cultPct) || 0);
  }
  const cappedShield = Math.min(20, formationShieldPct);
  const cappedFactory = Math.min(15, factorySpeedPct);
  const cappedMelee = Math.min(15, meleeDmgPct);
  const cappedRanged = Math.min(12, rangedDmgPct);
  const cappedCult = Math.min(18, cultPct);
  return {
    count: list.length,
    formationCapMult: 1 + cappedShield / 100,
    formationShieldMult: 1 + cappedShield / 100,
    factorySpeedMult: 1 + cappedFactory / 100,
    meleeDmgMult: 1 + cappedMelee / 100,
    rangedDmgMult: 1 + cappedRanged / 100,
    cultMult: 1 + cappedCult / 100,
    maxHpBonus: Math.min(60, list.length * 6),
    caps: { formationShieldPct: cappedShield, factorySpeedPct: cappedFactory, meleeDmgPct: cappedMelee, rangedDmgPct: cappedRanged, cultPct: cappedCult },
  };
}

function isCrafterDisciple(d) {
  if (!d) return false;
  const tid = d.trait?.id || '';
  return d.role === 'worker' || tid === 'genius' || tid === 'industrious' || tid === 'alchemy_sage' || tid === 'spirit_chef' || (d.level || 1) >= 2;
}

export function triggerMasterworkCreation(game, forceOrOpts = false) {
  if (!game) return { ok: false, reason: 'not_initialized' };
  const opts = (forceOrOpts && typeof forceOrOpts === 'object') ? forceOrOpts : { force: !!forceOrOpts };
  const force = !!opts.force;
  const st = ensureKinshipState(game);

  // P0-09：入口强制校验冷却（手动与自动触发共用同一防刷门禁！）
  if (!force && (st.masterworkCd || 0) > 0) {
    const remaining = Math.ceil(st.masterworkCd);
    if (!opts.auto) {
      game.toast?.(`同门巧匠仍在沉淀灵感（还需 ${remaining} 秒冷却）`, 'warn');
    }
    return { ok: false, reason: 'cooldown', remaining };
  }

  // P0-10：仅常驻宗门门人可共铸杰作，严格排除临时同盟援军
  const alive = (game.disciples || []).filter(d => isPermanentDisciple(d) && d.hp > 0);
  if (alive.length < 2) {
    if (!opts.auto) game.toast?.('需至少 2 名存活常驻门人方可共铸同门传奇杰作！', 'warn');
    return { ok: false, reason: 'not_enough_disciples' };
  }

  // 1. 挑选共铸挚友搭档（非强制模式严格要求友情 >= 60 且至少一名巧匠/高阶门人）
  let dA = null, dB = null, chosenPair = null;
  const validPairs = Object.values(st.pairs)
    .filter(p => p && (p.friendship || 0) >= 60)
    .sort((x, y) => (y.friendship || 0) - (x.friendship || 0));

  for (const p of validPairs) {
    const a = alive.find(d => d.id === p.aId);
    const b = alive.find(d => d.id === p.bId);
    if (a && b && (force || isCrafterDisciple(a) || isCrafterDisciple(b))) {
      dA = a; dB = b; chosenPair = p;
      break;
    }
  }

  if (!dA || !dB) {
    if (!force) {
      if (!opts.auto) game.toast?.('尚无友情 ≥ 60 的同门挚友，待门人围炉夜话/并肩营造后再试！', 'warn');
      return { ok: false, reason: 'no_close_friends' };
    }
    const sorted = [...alive].sort((x, y) => (isCrafterDisciple(y) ? 1 : 0) - (isCrafterDisciple(x) ? 1 : 0) || (y.level || 1) - (x.level || 1));
    dA = sorted[0];
    dB = sorted[1];
    chosenPair = recordDiscipleInteraction(game, dA, dB, 'build');
    if (chosenPair && chosenPair.friendship < 68) {
      chosenPair.friendship = 68;
      chosenPair.tier = getFriendshipTier(68);
    }
  }

  // 2. 选择最契合宗门需求且成本完整满足的杰作蓝图（严禁零成本/倒卖套利）
  const inv = game.inv || (game.inv = {});
  const existingIds = new Set((game.sectMasterworks || []).map(m => m.templateId));
  const orderedTemplates = [...MASTERWORK_TEMPLATES].sort((x, y) => {
    const xFirstPatch = (x.id === 'formation_patch_box' && !existingIds.has('formation_patch_box')) ? -2 : 0;
    const yFirstPatch = (y.id === 'formation_patch_box' && !existingIds.has('formation_patch_box')) ? -2 : 0;
    const xNew = existingIds.has(x.id) ? 1 : 0;
    const yNew = existingIds.has(y.id) ? 1 : 0;
    return (xFirstPatch + xNew) - (yFirstPatch + yNew);
  });

  let pickedTpl = null;
  for (const tpl of orderedTemplates) {
    if (hasResources(inv, tpl.cost)) {
      pickedTpl = tpl;
      break;
    }
  }

  if (!pickedTpl) {
    if (!force) {
      if (!opts.auto) game.toast?.('宗门精铁/灵石/芯片等原料不足，无法铸造传奇杰作！', 'warn');
      return { ok: false, reason: 'insufficient_materials' };
    }
    pickedTpl = orderedTemplates[0];
  }

  // 3. 扣除真实材料并铸出署名杰作实装奖励
  const costPaid = consumeResources(inv, pickedTpl.cost, force);
  addItemSafe(game, pickedTpl.itemId, pickedTpl.itemQty);
  if (pickedTpl.bonusItemId && pickedTpl.bonusItemQty) {
    addItemSafe(game, pickedTpl.bonusItemId, pickedTpl.bonusItemQty);
  }

  const day = Math.max(1, Math.floor(game.day || 1));
  const year = Math.max(1, Math.floor(game.year || 1));
  const sect = game.sectName || '太初本宗';
  const seq = st.nextMasterworkSeq++;
  const memSample = chosenPair?.sharedMemories?.[0]?.label || '并肩营造';
  const signedName = `${pickedTpl.name} · ${dA.name}×${dB.name}共铸`;
  const story = pickedTpl.storyFn(dA, dB, sect, day, year, memSample);

  const mw = {
    id: `mw_${seq}`,
    seq,
    templateId: pickedTpl.id,
    baseName: pickedTpl.name,
    name: signedName,
    category: pickedTpl.category,
    icon: pickedTpl.icon,
    itemId: pickedTpl.itemId,
    itemQty: pickedTpl.itemQty,
    bonusItemId: pickedTpl.bonusItemId || null,
    bonusItemQty: pickedTpl.bonusItemQty || 0,
    creators: [
      { id: dA.id, name: dA.name, role: dA.role, traitName: dA.trait?.name || '门人' },
      { id: dB.id, name: dB.name, role: dB.role, traitName: dB.trait?.name || '门人' },
    ],
    friendshipAtCreation: chosenPair?.friendship || 60,
    story,
    effectDesc: pickedTpl.effectDesc,
    costPaid,
    passiveBonus: pickedTpl.passiveBonus || {},
    day,
    year,
  };

  game.sectMasterworks.unshift(mw);
  if (game.sectMasterworks.length > MAX_MASTERWORKS) game.sectMasterworks.length = MAX_MASTERWORKS;
  st.lastMasterworkDay = day;
  st.masterworkCd = 180;

  dA.mood = Math.min(100, (dA.mood ?? 80) + 14);
  dB.mood = Math.min(100, (dB.mood ?? 80) + 14);
  setBubbleSafe(dA, `「成了！咱们亲手铸出了${pickedTpl.name}！」`, 4.6);
  setBubbleSafe(dB, `「刻上咱俩名字，献给掌门与宗门！」`, 4.6);
  game.spawnParticles?.(dA.x, dA.y - 12, '#facc15', 14);
  game.spawnParticles?.(dB.x, dB.y - 12, '#38f9d7', 14);
  game.spawnFloat?.(dA.x, dA.y - 28, `${pickedTpl.icon} 传奇杰作：${pickedTpl.name}！`, '#fde047');
  game.audio?.play?.('gong');
  game.toast?.(`${pickedTpl.icon} 【同门杰作】${dA.name}与${dB.name}联手铸成【${signedName}】！`, 'good');
  game.addLog?.(`${pickedTpl.icon} 【同门杰作】${story}（${pickedTpl.effectDesc}）`, 'gold');

  appendSectChronicle(game, {
    category: 'masterwork',
    icon: pickedTpl.icon,
    title: `共铸传奇杰作·${pickedTpl.name}`,
    text: story,
    actors: [dA.name, dB.name],
    cause: `挚友共研（友情 ${mw.friendshipAtCreation}）`,
    outcome: `实装产出：${pickedTpl.effectDesc}`,
  });

  return { ok: true, masterwork: mw, ...mw };
}
