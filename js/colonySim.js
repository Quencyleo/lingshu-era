// 万象殖民核心引擎 (v5.0.0) — 叙事者导演 · 12项技能与热情 · 1-4工作优先级矩阵 · 24小时作息排班
// 房间识别与室温/冷库保鲜 · 精细心情想法与精神崩溃 · 俘虏劝降与感染免疫赛跑 · 远古威胁密室 · 框选指令
import { TILE_SIZE, ITEMS, BUILDINGS } from './config.js';
import * as World from './world.js';
import { createDisciple, createEnemy, mineResourceTile } from './entities.js';
import * as CoreRegistry from './coreRegistry.js';
import { lifeThought, lifeWorkRate } from './sectLives.js';
export { runDiscipleVisit } from './sectLives.js';
import { APPEARANCE_SCHEMA, normalizeAppearance } from './portraits.js';
import { founderPerson, generateAppearanceFromSeed } from './characterAppearance.js';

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

const FALLBACK_LINEAGES = Object.freeze([
  Object.freeze({ id: 'human',        name: '九州凡裔', tag: '五行均衡的正统九州人族修士' }),
  Object.freeze({ id: 'fox_yaoxiu',   name: '青丘狐裔', tag: '山海灵狐化形，身法轻灵、耳聪目明' }),
  Object.freeze({ id: 'tiger_yaoxiu', name: '白虎战裔', tag: '西极庚金虎魄入体，气血雄浑、战意凛然' }),
  Object.freeze({ id: 'dragon_born',  name: '苍龙灵裔', tag: '沧溟真龙余脉，额生碧玉灵角，亲和星水灵气' }),
  Object.freeze({ id: 'lingyu',       name: '太虚羽裔', tag: '星海感气仙族，耳畔生青鸾灵翎，周身流云披帛随灵气轻扬' }),
  Object.freeze({ id: 'xuanjia',      name: '玄面游侠', tag: '古道铁面誓修，常佩暗金饕餮半面甲与风氅，重诺寡言' }),
  Object.freeze({ id: 'juxiong',      name: '昆仑巨灵', tag: '昆仑古巫金身体修，肩宽体伟、身披北境雪狼兽裘，力能扛鼎' }),
  Object.freeze({ id: 'jiou',         name: '天工偃甲', tag: '墨家白玉青铜机关灵躯，胸嵌八卦灵枢炉心，算力精微' }),
]);

const LINEAGE_ID_ALIASES = Object.freeze({
  terran_cultivator: 'human',
});

function _normalizeLineageKey(raw) {
  const q = String(raw || '').trim();
  if (!q) return '';
  return LINEAGE_ID_ALIASES[q.toLowerCase()] || q;
}

export const CHILDHOOD_CATALOG = Object.freeze([
  Object.freeze({
    id: 'village_herder', name: '山村牧童',
    summary: '在青原坡地放牧灵畜、照料桑麻，熟知草木荣枯与牲畜脾性。',
    skillBonuses: Object.freeze({ plants: 2, animals: 2 }),
  }),
  Object.freeze({
    id: 'smith_apprentice', name: '铁匠学徒',
    summary: '在炉火旁拉风箱锻铁，臂力沉稳且通晓金石淬炼之法。',
    skillBonuses: Object.freeze({ crafting: 3, melee: 1 }),
  }),
  Object.freeze({
    id: 'academy_page', name: '书院书童',
    summary: '常随先生研墨抄卷，耳濡目染下博闻强识、辞令清雅。',
    skillBonuses: Object.freeze({ intellectual: 3, social: 2 }),
  }),
  Object.freeze({
    id: 'old_world_orphan', name: '旧世孤儿',
    summary: '在旧纪元残垣间辗转求生，眼疾手快，惯于拆解拾遗。',
    skillBonuses: Object.freeze({ shooting: 2, mining: 2 }),
  }),
  Object.freeze({
    id: 'apothecary_clerk', name: '药铺伙计',
    summary: '在百草堂分拣药材、煎膏熬汤，深谙药理火候与外伤包扎。',
    skillBonuses: Object.freeze({ medical: 3, cooking: 2 }),
  }),
  Object.freeze({
    id: 'hunter_child', name: '猎户之子',
    summary: '随山林老猎手挽弓踏雪，箭法凌厉，擅识兽踪。',
    skillBonuses: Object.freeze({ shooting: 3, animals: 2 }),
  }),
  Object.freeze({
    id: 'harbor_sailor', name: '港湾水手',
    summary: '随商船往来沧溟诸港，惯于修舱绑缆、掌勺备餐。',
    skillBonuses: Object.freeze({ construction: 2, cooking: 2 }),
  }),
  Object.freeze({
    id: 'workshop_apprentice', name: '工坊学徒',
    summary: '终日打磨齿轮与灵纹机括，构思灵巧且动手精细。',
    skillBonuses: Object.freeze({ crafting: 2, construction: 2 }),
  }),
  Object.freeze({
    id: 'qingqiu_orphan', name: '青丘遗孤',
    summary: '在幽谷林泉间辨识百草、结交行客，通晓草木药性与人情。',
    skillBonuses: Object.freeze({ plants: 2, social: 2 }),
  }),
  Object.freeze({
    id: 'starfall_scavenger', name: '坠星拾荒童',
    summary: '流落边陲古舰残骸带，惯于拆解星铜构件并勘寻矿脉。',
    skillBonuses: Object.freeze({ mining: 3, crafting: 2 }),
  }),
  Object.freeze({
    id: 'cauldron_acolyte', name: '丹鼎药童',
    summary: '常在药房守炉控火、辨识灵草，熟稔药理与培植之道。',
    skillBonuses: Object.freeze({ medical: 2, plants: 2 }),
  }),
  Object.freeze({
    id: 'abyss_pearl_diver', name: '寒渊采珠童',
    summary: '常潜入幽暗地渊采掘灵珠晶矿，体魄耐寒且精于雕琢。',
    skillBonuses: Object.freeze({ mining: 2, artistic: 3 }),
  }),
  Object.freeze({
    id: 'stargazer_acolyte', name: '观星书童',
    summary: '随阁中长老测绘星轨与古阵图卷，思虑缜密且工于丹青。',
    skillBonuses: Object.freeze({ intellectual: 3, artistic: 2 }),
  }),
  Object.freeze({
    id: 'temple_novice', name: '古寺武僧童',
    summary: '在深山古刹晨钟暮鼓间扎马练拳，筋骨刚健、心性沉静。',
    skillBonuses: Object.freeze({ melee: 3, construction: 2 }),
  }),
  Object.freeze({
    id: 'beast_garden_keeper', name: '灵兽苑牧童',
    summary: '负责照料雏凤幼虎并修缮围栏，极擅体察异兽心意。',
    skillBonuses: Object.freeze({ animals: 3, plants: 2 }),
  }),
  Object.freeze({
    id: 'clockwork_ward', name: '天工机匣童',
    summary: '在机关师膝下拆装玄铜偶匣与灵核线路，极擅器物精造。',
    skillBonuses: Object.freeze({ crafting: 3, intellectual: 2 }),
  }),
]);

export const ADULTHOOD_CATALOG = Object.freeze([
  Object.freeze({
    id: 'frontier_scout', name: '边军斥候',
    summary: '久戍北疆烽燧，擅远距狙射与险地潜行，临危不乱。',
    skillBonuses: Object.freeze({ shooting: 4, melee: 2 }),
  }),
  Object.freeze({
    id: 'sect_steward', name: '宗门执事',
    summary: '总揽庶务与外交调停，善统筹营建并安抚人心。',
    skillBonuses: Object.freeze({ social: 4, construction: 2 }),
  }),
  Object.freeze({
    id: 'mech_engineer', name: '机械技师',
    summary: '专精灵能机具装配与抢修，能让陈旧产线焕然运转。',
    skillBonuses: Object.freeze({ crafting: 4, construction: 3 }),
  }),
  Object.freeze({
    id: 'field_surgeon', name: '外科医师',
    summary: '历任军阵与医馆主刀，止血接骨与疫病防治皆手到擒来。',
    skillBonuses: Object.freeze({ medical: 4, intellectual: 2 }),
  }),
  Object.freeze({
    id: 'master_agronomist', name: '农艺大师',
    summary: '潜心改良灵稻与寒地药圃，能令荒坡化作丰饶良田。',
    skillBonuses: Object.freeze({ plants: 4, cooking: 2 }),
  }),
  Object.freeze({
    id: 'caravan_guard', name: '商队护卫',
    summary: '常年押运灵石货队穿越险关，兼通近身护卫与议价交涉。',
    skillBonuses: Object.freeze({ melee: 3, social: 3 }),
  }),
  Object.freeze({
    id: 'array_researcher', name: '阵法研究员',
    summary: '钻研上古灵阵与星域秘典，擅推演科技与优化灵网。',
    skillBonuses: Object.freeze({ intellectual: 4, artistic: 2 }),
  }),
  Object.freeze({
    id: 'ancient_prospector', name: '古矿勘探员',
    summary: '踏遍深渊矿道与断层古脉，精于掘进采矿与岩壁支护。',
    skillBonuses: Object.freeze({ mining: 4, construction: 2 }),
  }),
  Object.freeze({
    id: 'wasteland_bounty_hunter', name: '荒原赏金客',
    summary: '独行大漠与边星险域缉拿悍匪，枪法刁钻，惯于追踪伏击。',
    skillBonuses: Object.freeze({ shooting: 4, social: 2 }),
  }),
  Object.freeze({
    id: 'starship_wright', name: '古舰修缮师',
    summary: '常修补星海残舰的龙骨与动力舱，精于精密锻造与灵核研析。',
    skillBonuses: Object.freeze({ crafting: 3, intellectual: 3 }),
  }),
  Object.freeze({
    id: 'beast_tamer', name: '御兽灵师',
    summary: '游历山海契约珍禽猛兽，能驯服凶兽并悉心救治灵宠。',
    skillBonuses: Object.freeze({ animals: 4, medical: 2 }),
  }),
  Object.freeze({
    id: 'talisman_engraver', name: '符箓刻印师',
    summary: '以朱砂灵墨绘刻护山符纹，笔势遒劲，兼通匠艺美学。',
    skillBonuses: Object.freeze({ artistic: 4, crafting: 2 }),
  }),
  Object.freeze({
    id: 'alchemy_furnace_master', name: '丹道司炉',
    summary: '执掌紫金丹炉多年，擅炼疗伤灵丹并培育高阶灵草。',
    skillBonuses: Object.freeze({ medical: 3, plants: 3 }),
  }),
  Object.freeze({
    id: 'starport_navigator', name: '星港领航员',
    summary: '为星海商船校准航标、勘定险域，兼具远距自卫与星图学识。',
    skillBonuses: Object.freeze({ intellectual: 3, shooting: 3 }),
  }),
  Object.freeze({
    id: 'xuanjia_warden', name: '玄甲巡界卫',
    summary: '披坚执锐巡守古道与星界关隘，近战如铁壁不动，兼擅筑垒守城。',
    skillBonuses: Object.freeze({ melee: 4, construction: 2 }),
  }),
  Object.freeze({
    id: 'spirit_chef', name: '灵膳庖厨',
    summary: '精研灵谷珍兽入馔之道，所烹佳肴既抚心境亦养气血。',
    skillBonuses: Object.freeze({ cooking: 4, artistic: 2 }),
  }),
]);

export const AGE_STAGE_DEFS = Object.freeze([
  Object.freeze({ id: 'youth',     min: 16, max: 21,  name: '少年新秀', desc: '初出茅庐，锐气锋芒正盛' }),
  Object.freeze({ id: 'young',     min: 22, max: 35,  name: '青年中坚', desc: '年富力强，行止果决敏捷' }),
  Object.freeze({ id: 'prime',     min: 36, max: 55,  name: '壮年砥柱', desc: '阅历沉稳，堪当宗门大任' }),
  Object.freeze({ id: 'elder',     min: 56, max: 85,  name: '宿老沉潜', desc: '历经沧桑，处变不惊自成章法' }),
  Object.freeze({ id: 'venerable', min: 86, max: 120, name: '鹤寿耆宿', desc: '寿元悠长，道心澄明如古松' }),
]);

const SKILL_APTITUDE = Object.freeze({
  shooting: '远程巡防与狩猎',
  melee: '前锋护卫与近战破阵',
  construction: '宗门营建与城防修筑',
  mining: '矿脉掘进与深岩开采',
  cooking: '灵膳烹调与后勤补给',
  plants: '灵田耕作与药草培育',
  animals: '灵兽驯养与牧场照护',
  crafting: '器物锻造与工坊精工',
  artistic: '符纹雕琢与雅境营造',
  medical: '伤病救治与丹药调理',
  social: '外务交涉与监护劝降',
  intellectual: '科技推演与古阵研习',
});

function _clampSkill(val) {
  const n = Number(val);
  if (!Number.isFinite(n)) return 0;
  return Math.max(0, Math.min(20, Math.round(n)));
}

function _isValidNumericInput(val) {
  if (val === undefined || val === null || val === '' || typeof val === 'boolean') return false;
  return Number.isFinite(Number(val));
}

function _clampAge(age, fallback = 26) {
  if (!_isValidNumericInput(age)) {
    const fb = _isValidNumericInput(fallback) ? Number(fallback) : 26;
    return Math.max(16, Math.min(120, Math.round(fb)));
  }
  return Math.max(16, Math.min(120, Math.round(Number(age))));
}

function _findBackstoryExact(kind, nameOrId) {
  const list = kind === 'adulthood' ? ADULTHOOD_CATALOG : CHILDHOOD_CATALOG;
  const q = typeof nameOrId === 'object' && nameOrId
    ? String(nameOrId.id || nameOrId.name || '').trim()
    : String(nameOrId || '').trim();
  if (!q) return null;
  return list.find(item => item.id === q || item.name === q) || null;
}

export function getAgeStageMeta(age) {
  const clamped = _clampAge(age, 26);
  const stage = AGE_STAGE_DEFS.find(s => clamped >= s.min && clamped <= s.max) || AGE_STAGE_DEFS[1];
  return { age: clamped, id: stage.id, name: stage.name, desc: stage.desc };
}

export function getBackstoryMeta(kind, nameOrId) {
  const list = kind === 'adulthood' ? ADULTHOOD_CATALOG : CHILDHOOD_CATALOG;
  return _findBackstoryExact(kind, nameOrId) || list[0];
}

export function recomputeColonistWorkPriorities(skills) {
  const s = skills && typeof skills === 'object' ? skills : {};
  return {
    firefight: 1,
    doctor: (Number(s.medical) || 0) >= 5 ? 2 : 3,
    warden: (Number(s.social) || 0) >= 5 ? 2 : 0,
    handle: (Number(s.animals) || 0) >= 5 ? 2 : 3,
    cook: (Number(s.cooking) || 0) >= 5 ? 2 : 3,
    hunt: (Number(s.shooting) || 0) >= 6 ? 2 : 0,
    construct: (Number(s.construction) || 0) >= 5 ? 2 : 3,
    grow: (Number(s.plants) || 0) >= 5 ? 2 : 3,
    mine: (Number(s.mining) || 0) >= 5 ? 2 : 3,
    craft: (Number(s.crafting) || 0) >= 5 ? 2 : 3,
    haul: 3,
    clean: 3,
    research: (Number(s.intellectual) || 0) >= 6 ? 2 : 4,
  };
}

const LINEAGE_ID_ORDER = Object.freeze([
  'human', 'fox_yaoxiu', 'tiger_yaoxiu', 'dragon_born',
  'lingyu', 'xuanjia', 'juxiong', 'jiou',
]);

function _isModularCharAppearance(app) {
  return Boolean(app && typeof app === 'object' && Number.isInteger(app.hairIdx));
}

function _resolveLineageEntry(source) {
  const list = Array.isArray(APPEARANCE_SCHEMA?.lineages) && APPEARANCE_SCHEMA.lineages.length >= 8
    ? APPEARANCE_SCHEMA.lineages
    : FALLBACK_LINEAGES;
  if (typeof source === 'number' && Number.isInteger(source) && source >= 0 && source < list.length) {
    return { idx: source, meta: list[source] };
  }
  if (typeof source === 'string' && source.trim()) {
    const q = _normalizeLineageKey(source);
    const idx = list.findIndex(item => item.id === q || item.name === q);
    if (idx >= 0) return { idx, meta: list[idx] };
  }
  if (source && typeof source === 'object') {
    const app = (source.appearance && typeof source.appearance === 'object') ? source.appearance : source;
    if (_isModularCharAppearance(app) && Number.isInteger(app.lineageIdx) && app.lineageIdx >= 0 && app.lineageIdx < list.length) {
      return { idx: app.lineageIdx, meta: list[app.lineageIdx] };
    }
    if (typeof app.lineage === 'string' && app.lineage.trim()) {
      const q = _normalizeLineageKey(app.lineage);
      const idx = list.findIndex(item => item.id === q);
      if (idx >= 0) return { idx, meta: list[idx] };
    }
    if (Number.isInteger(app.lineageIdx) && app.lineageIdx >= 0 && app.lineageIdx < list.length) {
      return { idx: app.lineageIdx, meta: list[app.lineageIdx] };
    }
    if (typeof source.lineage === 'string' && source.lineage.trim()) {
      const q = _normalizeLineageKey(source.lineage);
      const idx = list.findIndex(item => item.id === q);
      if (idx >= 0) return { idx, meta: list[idx] };
    }
    if (Number.isInteger(source.lineageIdx) && source.lineageIdx >= 0 && source.lineageIdx < list.length) {
      return { idx: source.lineageIdx, meta: list[source.lineageIdx] };
    }
  }
  return { idx: 0, meta: list[0] };
}

function _getLineageMeta(source) {
  return _resolveLineageEntry(source).meta;
}

function _cloneAndSyncAppearance(rawApp, fallbackName = '', lineageOverride = undefined) {
  if (!rawApp || typeof rawApp !== 'object') return null;
  if (_isModularCharAppearance(rawApp)) {
    const copy = { ...rawApp };
    const resolved = lineageOverride !== undefined
      ? _resolveLineageEntry(lineageOverride)
      : _resolveLineageEntry(copy);
    copy.lineageIdx = resolved.idx;
    copy.lineage = LINEAGE_ID_ORDER[resolved.idx] || resolved.meta.id || 'human';
    return copy;
  }
  const patched = lineageOverride !== undefined
    ? { ...rawApp, lineage: _resolveLineageEntry(lineageOverride).meta.id }
    : (typeof rawApp.lineage === 'string' && LINEAGE_ID_ALIASES[rawApp.lineage.trim().toLowerCase()]
      ? { ...rawApp, lineage: _normalizeLineageKey(rawApp.lineage) }
      : rawApp);
  return normalizeAppearance(patched, fallbackName);
}

function _combineBackstoryBonuses(childMeta, adultMeta) {
  const bonuses = {};
  for (const [k, v] of Object.entries(childMeta?.skillBonuses || {})) {
    const n = Number(v) || 0;
    if (n !== 0) bonuses[k] = (bonuses[k] || 0) + n;
  }
  for (const [k, v] of Object.entries(adultMeta?.skillBonuses || {})) {
    const n = Number(v) || 0;
    if (n !== 0) bonuses[k] = (bonuses[k] || 0) + n;
  }
  return bonuses;
}

const WIZARD_SKILL_KEYS = Object.freeze(['combat', 'farm', 'mine', 'build', 'craft', 'research']);

function _hasWizardSkillKeys(obj) {
  if (!obj || typeof obj !== 'object') return false;
  return WIZARD_SKILL_KEYS.some(k => Object.prototype.hasOwnProperty.call(obj, k));
}

function _syncWizardSkillAliases(skills, passions = null) {
  if (!skills || typeof skills !== 'object') return;
  skills.combat = Math.max(_clampSkill(skills.shooting), _clampSkill(skills.melee));
  skills.farm = _clampSkill(skills.plants);
  skills.mine = _clampSkill(skills.mining);
  skills.build = _clampSkill(skills.construction);
  skills.craft = _clampSkill(skills.crafting);
  skills.research = _clampSkill(skills.intellectual);
  if (passions && typeof passions === 'object') {
    passions.combat = Math.max(Number(passions.shooting) || 0, Number(passions.melee) || 0);
    passions.farm = Number(passions.plants) || 0;
    passions.mine = Number(passions.mining) || 0;
    passions.build = Number(passions.construction) || 0;
    passions.craft = Number(passions.crafting) || 0;
    passions.research = Number(passions.intellectual) || 0;
  }
}

const SURNAMES = [
  '林', '苏', '陈', '顾', '陆', '沈', '周', '叶', '江', '许', '韩', '白', '萧', '温', '谢', '秦',
  '宋', '唐', '楚', '裴', '晏', '姜', '宁', '程', '傅', '柳', '穆', '卫', '方', '殷', '季', '云',
];
const FEMALE_GIVEN_NAMES = [
  '清秋', '青禾', '明月', '书瑶', '云舒', '安澜', '芷柔', '轻眉', '映雪', '晚吟', '知微', '云裳',
  '疏影', '听兰', '素衣', '枕书', '念瑶', '青黛', '寒烟', '灵犀', '采薇', '凝霜', '佩兰', '若水',
  '初霁', '栖霞', '拂柳', '惊鸿', '宛凝', '玉蘅', '竹韵', '望舒', '照影', '清漪', '绛雪', '南枝',
];
const MALE_GIVEN_NAMES = [
  '墨白', '长风', '知行', '远山', '景川', '玄真', '星河', '铁柱', '镇岳', '承影', '凌风', '子期',
  '青冥', '扶摇', '寒川', '怀瑾', '孤舟', '逐云', '惊蛰', '问道', '临渊', '断尘', '沧溟', '归鸿',
  '明渊', '松鹤', '衡岳', '照夜', '清晏', '玄策', '云起', '破军', '剑心', '柏舟', '沉渊', '止戈',
];
const GIVEN_NAMES = [...MALE_GIVEN_NAMES, ...FEMALE_GIVEN_NAMES];

export function rollRandomDiscipleName(seed = Date.now(), gender = 'female', excludeNames = null) {
  const rng = seededRng(seed);
  const gStr = String(gender || '').trim().toLowerCase();
  const isMale = (gStr === 'm' || gStr === 'male' || gStr === '男');
  const isFemale = (gStr === 'f' || gStr === 'female' || gStr === '女');
  const pool = isMale ? MALE_GIVEN_NAMES : (isFemale ? FEMALE_GIVEN_NAMES : (rng() < 0.5 ? MALE_GIVEN_NAMES : FEMALE_GIVEN_NAMES));
  let excludeSet = null;
  if (excludeNames instanceof Set) excludeSet = excludeNames;
  else if (Array.isArray(excludeNames)) excludeSet = new Set(excludeNames.filter(Boolean));
  else if (typeof excludeNames === 'string' && excludeNames.trim()) excludeSet = new Set([excludeNames.trim()]);

  let picked = '';
  for (let tries = 0; tries < 24; tries++) {
    const sn = SURNAMES[Math.floor(rng() * SURNAMES.length)];
    const gn = pool[Math.floor(rng() * pool.length)];
    picked = sn + gn;
    if (!excludeSet || !excludeSet.has(picked)) break;
  }
  return picked;
}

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
  let h = (Number(seed) || 12345) >>> 0;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35) >>> 0;
  let s = ((h ^ (h >>> 16)) >>> 0) || 0x9e3779b9;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// =========================================================================
// 4. 门人/开拓者完整人物卡生成（技能 0–20 + 热情 + 特性 + 经历 + 1-4 工作 + 24h 作息）
// =========================================================================
export function ensureColonistBackstoryFields(col, seed = null) {
  if (!col || typeof col !== 'object') return col;
  const rawSeed = _isValidNumericInput(seed)
    ? Number(seed)
    : (_isValidNumericInput(col.appearanceSeed)
      ? Number(col.appearanceSeed)
      : String(col.id || col.name || '2026').split('').reduce((a, c) => ((a * 31 + c.charCodeAt(0)) >>> 0), 2026));
  const rng = seededRng(rawSeed);
  const pick = arr => arr[Math.floor(rng() * arr.length)];

  col.age = _clampAge(col.age, 18 + Math.floor(rng() * 44));

  const childMeta = _findBackstoryExact('childhood', col.childhoodId)
    || _findBackstoryExact('childhood', col.childhood)
    || _findBackstoryExact('childhood', col.childhoodBg)
    || pick(CHILDHOOD_CATALOG);
  const adultMeta = _findBackstoryExact('adulthood', col.adulthoodId)
    || _findBackstoryExact('adulthood', col.adulthood)
    || _findBackstoryExact('adulthood', col.adultBg)
    || pick(ADULTHOOD_CATALOG);

  col.childhoodId = childMeta.id;
  col.childhood = childMeta.name;
  col.adulthoodId = adultMeta.id;
  col.adulthood = adultMeta.name;

  if (!col.skills || typeof col.skills !== 'object') col.skills = {};
  if (!col.passions || typeof col.passions !== 'object') col.passions = {};

  const wizMap = {
    shooting: col.skills.combat,
    melee: col.skills.combat,
    plants: col.skills.farm,
    animals: _isValidNumericInput(col.skills.farm) ? Math.max(1, Number(col.skills.farm) - 1) : undefined,
    cooking: _isValidNumericInput(col.skills.farm) ? Math.max(1, Number(col.skills.farm) - 1) : undefined,
    mining: col.skills.mine,
    construction: col.skills.build,
    crafting: col.skills.craft,
    artistic: _isValidNumericInput(col.skills.craft) ? Math.max(1, Number(col.skills.craft) - 1) : undefined,
    intellectual: col.skills.research,
    medical: _isValidNumericInput(col.skills.research) ? Math.max(1, Number(col.skills.research) - 1) : undefined,
    social: _isValidNumericInput(col.skills.research) ? Math.max(1, Number(col.skills.research) - 1) : undefined,
  };
  const wizPasMap = {
    shooting: col.passions.combat,
    melee: col.passions.combat,
    plants: col.passions.farm,
    animals: 0,
    cooking: 0,
    mining: col.passions.mine,
    construction: col.passions.build,
    crafting: col.passions.craft,
    artistic: 0,
    intellectual: col.passions.research,
    medical: 0,
    social: 0,
  };

  for (const sk of SKILL_DEFS) {
    if (!_isValidNumericInput(col.skills[sk.id])) {
      const mapped = wizMap[sk.id];
      col.skills[sk.id] = _clampSkill(_isValidNumericInput(mapped) ? mapped : (2 + Math.floor(rng() * 7)));
    }
    if (!_isValidNumericInput(col.passions[sk.id])) {
      const mp = wizPasMap[sk.id];
      const pr = rng();
      col.passions[sk.id] = _isValidNumericInput(mp) ? Math.max(0, Math.min(2, Math.round(Number(mp)))) : (pr < 0.14 ? 2 : (pr < 0.36 ? 1 : 0));
    }
  }

  const bonuses = _combineBackstoryBonuses(childMeta, adultMeta);
  const existingBase = (col._baseSkills && typeof col._baseSkills === 'object')
    ? col._baseSkills
    : ((col.baseSkills && typeof col.baseSkills === 'object') ? col.baseSkills : null);

  if (!existingBase) {
    const derived = {};
    const applied = {};
    for (const sk of SKILL_DEFS) {
      const cur = _clampSkill(col.skills[sk.id]);
      const b = Number(bonuses[sk.id]) || 0;
      const baked = Math.min(cur, b);
      derived[sk.id] = _clampSkill(cur - baked);
      if (baked !== 0) applied[sk.id] = baked;
    }
    col._baseSkills = derived;
    col.baseSkills = { ...derived };
    col._appliedBackstoryBonuses = applied;
  } else {
    const normBase = {};
    for (const sk of SKILL_DEFS) {
      normBase[sk.id] = _clampSkill(existingBase[sk.id]);
    }
    col._baseSkills = normBase;
    col.baseSkills = { ...normBase };
    if (!col._appliedBackstoryBonuses || typeof col._appliedBackstoryBonuses !== 'object') {
      col._appliedBackstoryBonuses = bonuses;
    }
  }

  if (!col.workPriorities || typeof col.workPriorities !== 'object') {
    col.workPriorities = recomputeColonistWorkPriorities(col.skills);
  }
  if (!Array.isArray(col.traits) || col.traits.length === 0) {
    const traitKeys = Object.keys(TRAIT_DEFS);
    const t1 = pick(traitKeys);
    let t2 = pick(traitKeys);
    if (t2 === t1) t2 = traitKeys[(traitKeys.indexOf(t1) + 3) % traitKeys.length];
    col.traits = [t1, t2];
  }
  col.bio = composeColonistBio(col).narrative;
  return col;
}

export function applyColonistProfileEdits(cand, patch = {}) {
  if (!cand || typeof cand !== 'object') return cand;
  const p = (patch && typeof patch === 'object') ? patch : {};
  const hadWizardKeys = _hasWizardSkillKeys(cand.skills);

  const existingBase = (cand._baseSkills && typeof cand._baseSkills === 'object')
    ? cand._baseSkills
    : ((cand.baseSkills && typeof cand.baseSkills === 'object') ? cand.baseSkills : null);

  if (!existingBase) {
    const prevChild = _findBackstoryExact('childhood', cand.childhoodId || cand.childhood);
    const prevAdult = _findBackstoryExact('adulthood', cand.adulthoodId || cand.adulthood);
    const prevApplied = (cand._appliedBackstoryBonuses && typeof cand._appliedBackstoryBonuses === 'object')
      ? cand._appliedBackstoryBonuses
      : _combineBackstoryBonuses(prevChild, prevAdult);
    const derived = {};
    for (const sk of SKILL_DEFS) {
      const curVal = Number(cand.skills?.[sk.id]);
      if (Number.isFinite(curVal)) {
        derived[sk.id] = _clampSkill(curVal - (Number(prevApplied[sk.id]) || 0));
      } else {
        derived[sk.id] = 0;
      }
    }
    cand._baseSkills = derived;
    cand.baseSkills = { ...derived };
  } else {
    const normBase = {};
    for (const sk of SKILL_DEFS) normBase[sk.id] = _clampSkill(existingBase[sk.id]);
    cand._baseSkills = normBase;
    cand.baseSkills = { ...normBase };
  }

  if (p.age !== undefined) {
    cand.age = _clampAge(p.age, cand.age ?? 26);
  } else {
    cand.age = _clampAge(cand.age, 26);
  }

  const nextChildInput = p.childhoodId !== undefined ? p.childhoodId : p.childhood;
  if (nextChildInput !== undefined) {
    const cm = getBackstoryMeta('childhood', nextChildInput);
    cand.childhood = cm.name;
    cand.childhoodId = cm.id;
  } else {
    const cm = getBackstoryMeta('childhood', cand.childhoodId || cand.childhood);
    cand.childhood = cm.name;
    cand.childhoodId = cm.id;
  }

  const nextAdultInput = p.adulthoodId !== undefined ? p.adulthoodId : p.adulthood;
  if (nextAdultInput !== undefined) {
    const am = getBackstoryMeta('adulthood', nextAdultInput);
    cand.adulthood = am.name;
    cand.adulthoodId = am.id;
  } else {
    const am = getBackstoryMeta('adulthood', cand.adulthoodId || cand.adulthood);
    cand.adulthood = am.name;
    cand.adulthoodId = am.id;
  }

  const nextLineageInput = p.lineage !== undefined ? p.lineage : p.lineageIdx;
  if (nextLineageInput !== undefined) {
    if (cand.appearance && typeof cand.appearance === 'object') {
      cand.appearance = _cloneAndSyncAppearance(cand.appearance, cand.name || '', nextLineageInput);
    } else {
      const resolved = _resolveLineageEntry(nextLineageInput);
      cand.appearance = normalizeAppearance({ lineage: resolved.meta.id }, cand.name || '');
    }
    if (cand.appearance?.gender) cand.gender = cand.appearance.gender;
  }

  const childMeta = getBackstoryMeta('childhood', cand.childhoodId || cand.childhood);
  const adultMeta = getBackstoryMeta('adulthood', cand.adulthoodId || cand.adulthood);
  const bonuses = _combineBackstoryBonuses(childMeta, adultMeta);
  const nextSkills = {};
  for (const sk of SKILL_DEFS) {
    const baseVal = Number(cand._baseSkills[sk.id]) || 0;
    const bon = Number(bonuses[sk.id]) || 0;
    nextSkills[sk.id] = _clampSkill(baseVal + bon);
  }
  if (hadWizardKeys) _syncWizardSkillAliases(nextSkills);
  cand.skills = nextSkills;
  cand._appliedBackstoryBonuses = bonuses;
  cand.workPriorities = recomputeColonistWorkPriorities(nextSkills);
  cand.bio = composeColonistBio(cand).narrative;
  return cand;
}

export function rerollColonistBackstory(cand, seed = Date.now(), kind = 'both') {
  if (!cand || typeof cand !== 'object') return cand;
  const rng = seededRng(seed);
  const pickDifferent = (catalog, catalogKind, currentVal) => {
    const cur = getBackstoryMeta(catalogKind, currentVal);
    const pool = catalog.filter(item => item.id !== cur.id && item.name !== cur.name);
    const src = pool.length > 0 ? pool : catalog;
    return src[Math.floor(rng() * src.length)];
  };
  const patch = {};
  if (kind === 'childhood' || kind === 'both') {
    const picked = pickDifferent(CHILDHOOD_CATALOG, 'childhood', cand.childhoodId || cand.childhood);
    patch.childhood = picked.name;
    patch.childhoodId = picked.id;
  }
  if (kind === 'adulthood' || kind === 'both') {
    const picked = pickDifferent(ADULTHOOD_CATALOG, 'adulthood', cand.adulthoodId || cand.adulthood);
    patch.adulthood = picked.name;
    patch.adulthoodId = picked.id;
  }
  return applyColonistProfileEdits(cand, patch);
}

export function composeColonistBio(cand) {
  const stage = getAgeStageMeta(cand?.age);
  const lineageMeta = _getLineageMeta(cand);
  const childMeta = getBackstoryMeta('childhood', cand?.childhoodId || cand?.childhood);
  const adultMeta = getBackstoryMeta('adulthood', cand?.adulthoodId || cand?.adulthood);

  const rankedSkills = SKILL_DEFS
    .map(sk => ({
      id: sk.id,
      name: sk.name,
      lv: _clampSkill(cand?.skills?.[sk.id] ?? 0),
      passion: Number(cand?.passions?.[sk.id] ?? 0),
    }))
    .sort((a, b) => (b.lv - a.lv) || (b.passion - a.passion));

  const top1 = rankedSkills[0] || { id: 'construction', name: '建造', lv: 0 };
  const top2 = rankedSkills[1] || { id: 'plants', name: '种植', lv: 0 };
  const aptitude = SKILL_APTITUDE[top1.id] || '宗门拓荒与日常执务';
  const specialtyLine = `专精${top1.name}(${top1.lv})与${top2.name}(${top2.lv})，堪任${aptitude}。`;

  const childBody = String(childMeta.summary || '').replace(/。+$/, '');
  const adultBody = String(adultMeta.summary || '').replace(/。+$/, '');
  const narrative = `身为${stage.name}（${stage.age}岁）的${lineageMeta.name}，早年为${childMeta.name}，${childBody}。此后历练为${adultMeta.name}，${adultBody}。`;

  return {
    stageName: stage.name,
    lineageName: lineageMeta.name,
    lineageTag: lineageMeta.tag,
    childhoodName: childMeta.name,
    adulthoodName: adultMeta.name,
    childhoodSummary: childMeta.summary,
    adulthoodSummary: adultMeta.summary,
    specialtyLine,
    narrative,
  };
}

export function rollColonistCandidate(seed = Date.now(), role = 'worker') {
  const rng = seededRng(seed);
  const pick = arr => arr[Math.floor(rng() * arr.length)];
  const name = pick(SURNAMES) + pick(GIVEN_NAMES);
  const age = _clampAge(18 + Math.floor(rng() * 45), 26);
  const childMeta = pick(CHILDHOOD_CATALOG);
  const adultMeta = pick(ADULTHOOD_CATALOG);
  const childhood = childMeta.name;
  const adulthood = adultMeta.name;
  const childhoodId = childMeta.id;
  const adulthoodId = adultMeta.id;

  const baseSkills = {};
  const skills = {};
  const passions = {};
  const bonuses = _combineBackstoryBonuses(childMeta, adultMeta);
  for (const sk of SKILL_DEFS) {
    const base = Math.floor(rng() * 9) + (rng() < 0.22 ? Math.floor(rng() * 7) : 0);
    const clampedBase = _clampSkill(Math.min(18, base));
    baseSkills[sk.id] = clampedBase;
    skills[sk.id] = _clampSkill(clampedBase + (Number(bonuses[sk.id]) || 0));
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

  const workPriorities = recomputeColonistWorkPriorities(skills);

  const gender = FEMALE_GIVEN_NAMES.includes(name.slice(1)) ? 'F' : 'M';
  const appearance = generateAppearanceFromSeed(((Number(seed) || 1) ^ 0x9e3779b9) >>> 0,
    { name, gender, age, role, adulthoodId });
  const cand = {
    name, gender, appearance, age,
    childhood, childhoodId, adulthood, adulthoodId,
    baseSkills, _baseSkills: { ...baseSkills }, _appliedBackstoryBonuses: bonuses,
    skills, passions, traits, schedule, workPriorities,
  };
  cand.bio = composeColonistBio(cand).narrative;
  return cand;
}

export function rerollColonistStats(prevCandidate, seed = Date.now()) {
  let fresh = rollColonistCandidate(seed);
  if (prevCandidate && typeof prevCandidate === 'object' && Array.isArray(prevCandidate.traits) && prevCandidate.traits.length > 0) {
    const prevKey = [...prevCandidate.traits].sort().join('|');
    const nextKey = Array.isArray(fresh.traits) ? [...fresh.traits].sort().join('|') : '';
    if (prevKey && prevKey === nextKey) {
      fresh = rollColonistCandidate(((Number(seed) || 1) + 0x51f27) >>> 0);
    }
  }
  if (!prevCandidate || typeof prevCandidate !== 'object') return fresh;
  const keepName = String(prevCandidate.name || fresh.name || '门人').trim().slice(0, 10) || fresh.name;
  const keepApp = prevCandidate.appearance
    ? _cloneAndSyncAppearance(prevCandidate.appearance, keepName)
    : fresh.appearance;
  const keepAge = _isValidNumericInput(prevCandidate.age)
    ? _clampAge(prevCandidate.age, fresh.age)
    : fresh.age;
  const childMeta = _findBackstoryExact('childhood', prevCandidate.childhoodId || prevCandidate.childhood)
    || getBackstoryMeta('childhood', fresh.childhoodId);
  const adultMeta = _findBackstoryExact('adulthood', prevCandidate.adulthoodId || prevCandidate.adulthood)
    || getBackstoryMeta('adulthood', fresh.adulthoodId);
  const hadWizardKeys = _hasWizardSkillKeys(prevCandidate.skills);
  const next = {
    ...prevCandidate,
    ...fresh,
    name: keepName,
    gender: keepApp?.gender || prevCandidate.gender || fresh.gender,
    appearance: keepApp,
    ...(prevCandidate.appearanceSeed !== undefined ? { appearanceSeed: prevCandidate.appearanceSeed } : {}),
    ...(prevCandidate.role !== undefined ? { role: prevCandidate.role } : {}),
    ...(prevCandidate.facingDir !== undefined ? { facingDir: prevCandidate.facingDir } : {}),
    age: keepAge,
    childhood: childMeta.name,
    childhoodId: childMeta.id,
    adulthood: adultMeta.name,
    adulthoodId: adultMeta.id,
    baseSkills: { ...fresh.baseSkills },
    _baseSkills: { ...fresh.baseSkills },
  };
  if (hadWizardKeys) {
    next.skills = { ...next.skills, combat: 0, farm: 0, mine: 0, build: 0, craft: 0, research: 0 };
  }
  applyColonistProfileEdits(next, {});
  if (hadWizardKeys) {
    _syncWizardSkillAliases(next.skills, next.passions);
  }
  return next;
}

export function rerollColonistStatsOnly(prevCandidate, seed = Date.now()) {
  return rerollColonistStats(prevCandidate, seed);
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

export function createOpeningDisciple(x,y,key) {
  const profile = founderPerson(key);
  const d = Object.assign(createDisciple(x,y,profile.role,profile.name),profile);
  const offset = key === 'su_qingqiu' ? 1 : key === 'chen_mobai' ? 2 : 3;
  ensureDiscipleProfile(d,offset);
  d.bg = d.childhood + ' · ' + d.adulthood;
  return d;
}

// 只在老档缺项时掷一次初始履历，完整履历不重新推算出身与随机天赋。
function missingProfileDefaults(d,offset) {
  const seed=String(d.id||d.name||'1').split('').reduce((a,c)=>a*31+c.charCodeAt(0),17+offset);
  return rollColonistCandidate(seed);
}
export function ensureDiscipleProfile(d, seedOffset = 0) {
  if (!d || typeof d !== 'object') return d;
  let rolled;
  const defaults=()=>rolled??=missingProfileDefaults(d,seedOffset);
  if (!d.skills || Object.keys(d.skills).length < SKILL_DEFS.length) d.skills = { ...defaults().skills, ...(d.skills || {}) };
  if (!d.passions || Object.keys(d.passions).length < SKILL_DEFS.length) d.passions = { ...defaults().passions, ...(d.passions || {}) };
  if (!Array.isArray(d.traits) || d.traits.length === 0) {
    d.traits = [...defaults().traits];
  } else {
    const norm = [];
    for (const raw of d.traits) {
      const m = LEGACY_TRAIT_MAP[raw] || raw;
      if (TRAIT_DEFS[m] && !norm.includes(m)) norm.push(m);
    }
    if(norm.length<2)for (const fb of defaults().traits) {
      if (norm.length >= 2) break;
      if (!norm.includes(fb)) norm.push(fb);
    }
    d.traits = norm;
  }
  d._colonySimRolled = true;
  const childMeta = d.childhoodId && typeof d.childhood==='string' && d.childhood ? null:_findBackstoryExact('childhood', d.childhoodId || d.childhood);
  const adultMeta = d.adulthoodId && typeof d.adulthood==='string' && d.adulthood ? null:_findBackstoryExact('adulthood', d.adulthoodId || d.adulthood);
  if (!d.childhood || typeof d.childhood !== 'string') d.childhood = childMeta ? childMeta.name : defaults().childhood;
  if (!d.childhoodId) d.childhoodId = (childMeta || getBackstoryMeta('childhood', d.childhood)).id;
  if (!d.adulthood || typeof d.adulthood !== 'string') d.adulthood = adultMeta ? adultMeta.name : defaults().adulthood;
  if (!d.adulthoodId) d.adulthoodId = (adultMeta || getBackstoryMeta('adulthood', d.adulthood)).id;
  d.age = _clampAge(d.age, Number.isFinite(d.age)?d.age:defaults().age);
  if (!Array.isArray(d.schedule) || d.schedule.length !== 24) d.schedule = [...defaults().schedule];
  // 13 列殖民事务优先级独立存于 colonyWorkPriorities，避免破坏 colonyZones.js 的 8 键 Schema v5 存档校验！
  if (!d.colonyWorkPriorities || typeof d.colonyWorkPriorities !== 'object') {
    d.colonyWorkPriorities = { ...defaults().workPriorities };
  } else {
    for (const col of WORK_COLUMNS) {
      if (d.colonyWorkPriorities[col.id] === undefined) {
        d.colonyWorkPriorities[col.id] = defaults().workPriorities[col.id];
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
  if (d.appearance && typeof d.appearance === 'object') {
    d.appearance = _cloneAndSyncAppearance(d.appearance, d.name);
    if (d.appearance?.gender) d.gender = d.appearance.gender;
  }
  if (!d.bio || typeof d.bio !== 'string') {
    d.bio = composeColonistBio(d).narrative;
  }
  return d;
}

// 警卫与建造由分区工种表独立管理。读取人物属性时保留其优先级，包含手动禁用的 0。
const LEGACY_COLONY_ZONE_JOBS = new Set(['guard', 'build', 'firefight', 'doctor', 'construct', 'farm', 'mine', 'chop', 'craft', 'haul', 'clean']);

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
  let workSpeedMult = lifeWorkRate(d);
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
  if (cs.ancientDangerCoord && World.getTile(world,cs.ancientDangerCoord.tx,cs.ancientDangerCoord.ty,false)?.isAncientVault)
    return cs.ancientDangerCoord;
  const w = 7, h = 7;
  // 旧址压在风庄上，封死了风车、耕地和进庄小径。只在西北空地落位，并保留一格外廊。
  const free = (x,y) => {
    for (let j=-1;j<=h;j++) for (let i=-1;i<=w;i++) {
      const t = World.getTile(world,x+i,y+j,true);
      if (!t || t.building || t.buildingPartOf || t.tilled || t.crop || t.ruin || t.isBridge ||
          t.landmark || t.megaFootprint || t.isMountainPass || t.isCourtyard || t.isAncientVault) return false;
    }
    return true;
  };
  let bx,by;
  search: for (let y=ctr.ty-36;y<=ctr.ty-12;y+=2) {
    for (let x=ctr.tx-26;x>=ctr.tx-43;x-=2) {
      if (free(x,y)) { bx=x; by=y; break search; }
    }
  }
  if (bx===undefined) return null;

  for (let dy = 0; dy < h; dy++) {
    for (let dx = 0; dx < w; dx++) {
      const tx = bx + dx;
      const ty = by + dy;
      const tile = World.getTile(world, tx, ty, true);
      if (!tile) continue;
      tile.rock = null;
      tile.overheadMountain = false;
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
  const promise = lifeThought(d);
  if (promise) push(promise.label, promise.delta);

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
        Object.assign(d, {
          age: cand.age,
          childhood: cand.childhood,
          childhoodId: cand.childhoodId,
          adulthood: cand.adulthood,
          adulthoodId: cand.adulthoodId,
          gender: cand.gender,
          appearance: cand.appearance,
          baseSkills: { ...cand.baseSkills },
          _baseSkills: { ...cand.baseSkills },
          _appliedBackstoryBonuses: { ...(cand._appliedBackstoryBonuses || {}) },
          skills: { ...cand.skills },
          passions: { ...cand.passions },
          traits: [...cand.traits],
          schedule: [...cand.schedule],
          colonyWorkPriorities: { ...cand.workPriorities },
          _colonySimRolled: true,
        });
        ensureDiscipleProfile(d);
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
      } else if (ord === 'harvest' && tile.resource?.forage && CoreRegistry.hasSimulationAuthority(game)) {
        // The order brush also marks wild plants. Use the original worker
        // gather path so its drops, season, regrowth and ledger stay intact.
        const res = tile.resource;
        if (['wild_mushroom','wild_herb','berry_bush'].includes(res.type) &&
            Number.isFinite(res.hp) && res.hp > 0 && !tile.townId &&
            mineResourceTile(game, tile, res.hp + 10, false, null, nearWorker)) {
          delete cs.orders[key];
          processed++;
        }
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
