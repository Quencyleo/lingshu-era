// 灵枢纪元：万象宗门 — 开局 0.5s 直进实战极简水墨标题 + 可选 12 秒水墨像素序章回看
// 默认「开始游戏」绝不锁屏、不弹长篇文字墙：直接落地地图可操作，仅在屏幕中上方轻现 1.8 秒水墨淡入标题后自动散去；
// 同时完整保留 openPrologueReplay(game) 供玩家在标题页或设置内随时主动回看完整 12 秒电影感开场序章。

import { DISCIPLE_NAMES, DISCIPLE_BACKGROUNDS, DISCIPLE_TRAITS, TILE_SIZE } from './config.js';
import { registerModuleState } from './saveMigrator.js';
import { getPortraitDataUrl, getPortraitKeyForDisciple } from './portraits.js';

// ============================================================================
//  《灵枢纪元》v3.8 — 灵舟坠降 · 宗门初创配置（剧本 / 天机叙事官 / 灵域降落点 / 门人掷骰）
// ============================================================================

export const OPENING_SCENARIOS = Object.freeze({
  crashlanded: Object.freeze({
    id: 'crashlanded',
    name: '灵舟坠降 · 三人初创',
    tag: '推荐 · 空投白手',
    colonistCount: 3,
    dropPodLanding: true,
    wildernessStart: true,
    guidedDefault: false,
    petEnabled: true,
    summary: '巡天灵舟于高轨解体，你与三位门人、一只随行灵宠分乘逃生灵舱坠落灵域荒谷，身旁散落灵粮、药包与残骸补给，从零伐木起灶重建宗门。',
    startingHighlights: ['3 位掷骰门人 + 1 只随行灵宠', '空投舱火流星坠降 + 散落补给物资', '荒野空地零建筑，纯白手起家', '随舱携精铁、灵稻种、灵粮与疗伤药'],
    inv: Object.freeze({
      credits: 120, science: 10,
      wood: 34, stone: 20, coal: 6,
      iron_ore: 0, iron: 16, copper_ore: 0, copper: 8,
      spirit_ore: 0, spirit_stone: 4, scrap: 10, ammo: 18,
      seed_rice: 12, seed_lingzhi: 2, seed_cyberwheat: 0,
      rice: 10, ration: 14, meat: 4, spirit_meal: 2,
      bandage: 5, antibiotic: 2, pill_qi: 1, tranq_dart: 2,
    }),
    scatterDrops: Object.freeze([
      ['wood', 18], ['iron', 12], ['ration', 8], ['rice', 8],
      ['seed_rice', 8], ['bandage', 4], ['spirit_stone', 3], ['scrap', 8],
    ]),
    weapons: Object.freeze(['wood_sword', 'steel_sword']),
    armors: Object.freeze(['cloth_robe']),
    startWeapon: 'steel_sword',
    startArmor: 'cloth_robe',
    startCult: 15,
    startTechs: Object.freeze([]),
    arrivalLines: Object.freeze([
      '舱门弹开了！快清点散落灵粮和药包！',
      '先划一片储物区，再伐竹支起篝火过夜！',
      '山谷水脉极佳，今晚先把栖身棚屋搭起来！',
    ]),
  }),
  lost_tribe: Object.freeze({
    id: 'lost_tribe',
    name: '残宗遗脉 · 五人拓荒',
    tag: '人多势众 · 零科技',
    colonistCount: 5,
    dropPodLanding: false,
    wildernessStart: true,
    guidedDefault: false,
    petEnabled: true,
    summary: '祖山灵脉枯竭，五位同门携灵稻种与干粮徒步迁入青云荒谷。人手充裕、农耕起步迅猛，但全无旧世科技与热兵器，全凭双手开荒！',
    startingHighlights: ['5 位掷骰门人 + 1 只随行灵宠', '徒步荒谷拓荒，零初始科技与弹药', '充裕灵稻种、灵芝种、原木与干粮', '开局即刻分工耕田、伐竹、建屋'],
    inv: Object.freeze({
      credits: 60, science: 0,
      wood: 48, stone: 24, coal: 4,
      iron_ore: 0, iron: 4, copper_ore: 0, copper: 2,
      spirit_ore: 0, spirit_stone: 1, scrap: 0, ammo: 0,
      seed_rice: 20, seed_lingzhi: 5, seed_cyberwheat: 0,
      rice: 24, ration: 10, meat: 8, spirit_meal: 3,
      bandage: 6, antibiotic: 0, pill_qi: 0, tranq_dart: 0,
    }),
    scatterDrops: Object.freeze([
      ['wood', 16], ['rice', 12], ['seed_rice', 10], ['bandage', 2],
    ]),
    weapons: Object.freeze(['wood_sword']),
    armors: Object.freeze(['cloth_robe']),
    startWeapon: 'wood_sword',
    startArmor: 'cloth_robe',
    startCult: 10,
    startTechs: Object.freeze([]),
    arrivalLines: Object.freeze([
      '终于找到灵脉未绝的山谷了，大伙动手开垦吧！',
      '我先去水边看看灵田土质，顺手采些野果！',
      '今晚定要把篝火和弟子居先搭出来！',
    ]),
  }),
  rich_explorer: Object.freeze({
    id: 'rich_explorer',
    name: '孤剑仙尊 · 独行降临',
    tag: '单骑精英 · 高配空投',
    colonistCount: 0,
    dropPodLanding: true,
    wildernessStart: true,
    guidedDefault: false,
    petEnabled: true,
    summary: '隐世剑修独乘玄玉仙舱降世，随身携青钢剑、符篆手枪、青玉佩、筑基丹与充沛灵币，孤身一人自建洞府、招贤纳士！',
    startingHighlights: ['单人精英开局 + 1 只灵宠相伴', '青钢剑 + 符篆手枪 + 筑基丹 + 360 灵币', '单舱空降荒谷，高自由度独行开宗', '自带基础冶金认知与灵石储备'],
    inv: Object.freeze({
      credits: 360, science: 30,
      wood: 30, stone: 22, coal: 10,
      iron_ore: 0, iron: 22, copper_ore: 0, copper: 14,
      spirit_ore: 0, spirit_stone: 10, scrap: 8, ammo: 48,
      seed_rice: 10, seed_lingzhi: 4, seed_cyberwheat: 2,
      rice: 8, ration: 16, meat: 4, spirit_meal: 4,
      bandage: 5, antibiotic: 3, pill_qi: 2, pill_foundation: 1, tranq_dart: 4,
    }),
    scatterDrops: Object.freeze([
      ['iron', 14], ['spirit_stone', 6], ['ammo', 24], ['ration', 6],
    ]),
    weapons: Object.freeze(['wood_sword', 'steel_sword', 'rune_pistol']),
    armors: Object.freeze(['cloth_robe']),
    relic: 'jade_pendant',
    startWeapon: 'steel_sword',
    startArmor: 'cloth_robe',
    startCult: 70,
    startTechs: Object.freeze(['metallurgy']),
    arrivalLines: Object.freeze([
      '灵舱已稳妥着陆，此地灵气充盈，正宜孤身开宗。',
    ]),
  }),
  naked_brutality: Object.freeze({
    id: 'naked_brutality',
    name: '绝境问道 · 赤手空拳',
    tag: '极难生存 · 铁人道心',
    colonistCount: 0,
    dropPodLanding: false,
    wildernessStart: true,
    guidedDefault: false,
    petEnabled: false,
    summary: '身无长物、灵囊几空，孤身一人赤手空拳苏醒于蛮荒灵谷。无门人、无灵宠、无余粮，连第一堆篝火都须亲手伐竹生火！',
    startingHighlights: ['0 门人 · 0 灵宠 · 0 灵币极限开局', '仅携少许野果、灵稻种与布衣木剑', '全程荒野白手起家，寸土必争', '献给热衷硬核生存挑战的掌门'],
    inv: Object.freeze({
      credits: 0, science: 0,
      wood: 6, stone: 4, coal: 0,
      iron_ore: 0, iron: 0, copper_ore: 0, copper: 0,
      spirit_ore: 0, spirit_stone: 0, scrap: 0, ammo: 0,
      seed_rice: 4, seed_lingzhi: 0, seed_cyberwheat: 0,
      rice: 2, ration: 0, meat: 0, spirit_meal: 0,
      bandage: 1, antibiotic: 0, pill_qi: 0, tranq_dart: 0,
    }),
    scatterDrops: Object.freeze([]),
    weapons: Object.freeze(['wood_sword']),
    armors: Object.freeze(['cloth_robe']),
    startWeapon: 'wood_sword',
    startArmor: 'cloth_robe',
    startCult: 0,
    startTechs: Object.freeze([]),
    arrivalLines: Object.freeze([
      '两手空空又何妨？先伐竹觅食，活过头一晚！',
    ]),
  }),
  classic_sect: Object.freeze({
    id: 'classic_sect',
    name: '旧宗复兴 · 经典庭院',
    tag: '经典模式 · 预建大殿',
    colonistCount: 3,
    dropPodLanding: false,
    wildernessStart: false,
    guidedDefault: false,
    petEnabled: false,
    summary: '承继青云谷既有的太初大殿、石板广场、灵泉水桥与预垦灵田，携三位初始门人直接展开宗门经营与扩张。',
    startingHighlights: ['保留完整预建太初大殿与青石庭院', '3 位掷骰门人立即上岗', '适合快速体验中后期宗门建造与征伐', '兼容原版经典沙盒节奏'],
    inv: Object.freeze({
      credits: 180, science: 30,
      wood: 45, stone: 35, coal: 12,
      iron_ore: 8, iron: 14, copper_ore: 6, copper: 10,
      spirit_ore: 6, spirit_stone: 8, scrap: 8, ammo: 24,
      seed_rice: 12, seed_lingzhi: 5, seed_cyberwheat: 2,
      rice: 8, ration: 5, meat: 4, spirit_meal: 3,
      bandage: 3, antibiotic: 2, pill_qi: 2, tranq_dart: 6,
    }),
    scatterDrops: Object.freeze([]),
    weapons: Object.freeze(['wood_sword', 'steel_sword']),
    armors: Object.freeze(['cloth_robe']),
    startWeapon: 'steel_sword',
    startArmor: 'cloth_robe',
    startCult: 20,
    startTechs: Object.freeze([]),
    arrivalLines: Object.freeze([
      '宗门广场已清点妥当，恭候掌门号令！',
    ]),
  }),
});

export const STORYTELLERS = Object.freeze({
  qingyun: Object.freeze({
    id: 'qingyun',
    name: '太虚云渺',
    epithet: '循序渐进 · 经典天机',
    portraitKey: 'taixu_fairy',
    graceDays: 3,
    threatMult: 1.0,
    eventRateMult: 1.0,
    chaos: 0.2,
    desc: '遵循由浅入深的经典叙事曲线：前期给足筑基休整期，随宗门财富、电力与修为稳步抬升袭击与奇遇强度。',
  }),
  tianji_chaos: Object.freeze({
    id: 'tianji_chaos',
    name: '混沌天机',
    epithet: '变幻莫测 · 随机狂澜',
    portraitKey: 'xuantian_elder',
    graceDays: 1,
    threatMult: 1.18,
    eventRateMult: 1.4,
    chaos: 0.85,
    desc: '绝不按常理出牌：或许连降商队与天外奇宝，也可能在毫无征兆的晴夜突然引动突袭与异象，每局皆是孤本！',
  }),
  songhe_peace: Object.freeze({
    id: 'songhe_peace',
    name: '松鹤老仙',
    epithet: '悠然田园 · 慢筑桃源',
    portraitKey: 'shen_wanshan',
    graceDays: 7,
    threatMult: 0.55,
    eventRateMult: 0.75,
    chaos: 0.1,
    desc: '长休养息、风调雨顺：前七日免受强敌惊扰，后续袭击间隔拉长且规模克制，专注种田牧畜、炼丹造园！',
  }),
});

export const DIFFICULTY_PRESETS = Object.freeze({
  peaceful: Object.freeze({ id: 'peaceful', name: '惬意田园', threatMult: 0.65, desc: '敌人威胁降低 35%，适合轻松种田建设' }),
  standard: Object.freeze({ id: 'standard', name: '问心寻道', threatMult: 1.0, desc: '标准平衡体验，推荐大多数掌门选择' }),
  strive: Object.freeze({ id: 'strive', name: '血海争锋', threatMult: 1.45, desc: '袭击更密集凶猛，考验防线与调度' }),
  blood_iron: Object.freeze({ id: 'blood_iron', name: '天劫铁人', threatMult: 1.85, desc: '极限高压对抗，一步失误即陷绝境' }),
});

export const LANDING_SITES = Object.freeze({
  qingyun_valley: Object.freeze({
    id: 'qingyun_valley',
    name: '青云灵谷',
    biomeTag: '温带竹林河谷',
    tempRange: '8°C ~ 28°C',
    growSeason: '春 / 夏 / 秋（三季可耕）',
    oreRating: '均衡（铁 / 铜 / 灵晶）',
    difficulty: '温和 · 推荐',
    desc: '灵泉河穿谷而过，竹林苍翠、土质松润，四季分明且周边四关山脉环护，是最理想的立宗风水宝地。',
  }),
  iron_highland: Object.freeze({
    id: 'iron_highland',
    name: '玄铁山岭',
    biomeTag: '富矿岩脉高地',
    tempRange: '2°C ~ 24°C',
    growSeason: '春 / 夏（较短）',
    oreRating: '丰沛（落地周边多露头矿脉）',
    difficulty: '中等 · 工业向',
    desc: '裸露花岗岩与玄铁赤铜矿石近在咫尺，开局即可迅速冶炼锻兵与攀升电力工坊，唯灵田开垦需多费心思。',
  }),
  jade_riverbank: Object.freeze({
    id: 'jade_riverbank',
    name: '碧波水乡',
    biomeTag: '灵泉草泽水岸',
    tempRange: '12°C ~ 30°C',
    growSeason: '全年温润（草药浆果丰茂）',
    oreRating: '适中（偏重渔农丹草）',
    difficulty: '温和 · 农丹向',
    desc: '水岸湿地密布野生灵草与浆果灌木，起手零饿肚风险，极其适合发展灵田酿酒、垂钓与炼丹宗派。',
  }),
});

export const COLONIST_SKILL_KEYS = Object.freeze([
  { id: 'combat', label: '武艺' },
  { id: 'farm', label: '灵植' },
  { id: 'mine', label: '采矿' },
  { id: 'build', label: '营造' },
  { id: 'craft', label: '炼制' },
  { id: 'research', label: '悟道' },
]);

const CHILDHOOD_BGS = Object.freeze([
  '山村牧童', '药铺学徒', '武馆杂役', '书院书童', '矿镇孤儿',
  '灵田农家子', '船坞帮工', '道观扫地童', '铁匠铺拉风箱', '星港拾荒孩',
]);

const COLONIST_QUIRKS = Object.freeze([
  { id: 'calm_tea', name: '嗜茶安神', effect: '道心稳固，心境 +8', kind: 'pos', moodBonus: 8 },
  { id: 'swift_step', name: '健步如飞', effect: '移动与搬运速度 +12%', kind: 'pos', speedMult: 1.12 },
  { id: 'frugal', name: '节俭耐饥', effect: '饱食消耗 -20%', kind: 'pos', hungerMult: 0.8 },
  { id: 'pacifist', name: '不喜杀伐', effect: '拒绝主动警卫，但农耕/医疗更细致', kind: 'quirk', incapable: 'guard', farmBonus: 2 },
  { id: 'heavy_hand', name: '粗手大脚', effect: '采矿 +3，但炼制略慢', kind: 'quirk', mineBonus: 3, craftPenalty: 2 },
  { id: 'bookworm', name: '沉迷古籍', effect: '悟道 +3，略不擅农活', kind: 'quirk', researchBonus: 3, farmPenalty: 2 },
  { id: 'tough_skin', name: '皮糙肉厚', effect: '气血上限 +25', kind: 'pos', hpBonus: 25 },
  { id: 'sharp_eye', name: '鹰目远视', effect: '武艺 +2，擅远程警戒', kind: 'pos', combatBonus: 2 },
]);

const PET_CANDIDATES = Object.freeze([
  { speciesId: 'spirit_stag', speciesName: '九色灵鹿', names: ['青茸', '踏云', '鹿鸣', '玉角'], roleDesc: '温顺灵骑 · 伴行采灵' },
  { speciesId: 'spirit_sheep', speciesName: '雪绒灵羊', names: ['云团', '雪球', '绒绒', '白泽'], roleDesc: '产绒灵畜 · 牧场良伴' },
  { speciesId: 'wild_rabbit', speciesName: '山林玉兔', names: ['月影', '跳跳', '白糯', '玉霜'], roleDesc: '轻灵萌宠 · 招财添福' },
]);

export function hashSeedString(raw) {
  const txt = String(raw ?? '').trim();
  if (!txt) return Math.floor(Math.random() * 89999) + 10000;
  if (/^\d+$/.test(txt)) {
    const n = parseInt(txt, 10);
    return Math.max(1, Math.min(9999999, n));
  }
  let h = 2166136261;
  for (let i = 0; i < txt.length; i++) {
    h ^= txt.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (Math.abs(h) % 900000) + 10000;
}

export function rollStartingPet(scenarioId = 'crashlanded', prevPet = null) {
  const sc = OPENING_SCENARIOS[scenarioId] || OPENING_SCENARIOS.crashlanded;
  if (!sc.petEnabled) return null;
  const speciesPool = (prevPet && prevPet.speciesId && PET_CANDIDATES.length > 1)
    ? PET_CANDIDATES.filter(p => p.speciesId !== prevPet.speciesId)
    : PET_CANDIDATES;
  const pick = speciesPool[Math.floor(Math.random() * speciesPool.length)] || PET_CANDIDATES[0];
  const namePool = (prevPet && prevPet.name && pick.names.length > 1)
    ? pick.names.filter(n => n !== prevPet.name)
    : pick.names;
  const petName = namePool[Math.floor(Math.random() * namePool.length)] || pick.names[0];
  return {
    speciesId: pick.speciesId,
    speciesName: pick.speciesName,
    name: petName,
    roleDesc: pick.roleDesc,
  };
}

export function rollColonistCandidate(index = 0, opts = {}) {
  const usedNames = opts.usedNames instanceof Set ? opts.usedNames : new Set();
  const preferredRole = opts.role || (index === 2 ? 'soldier' : 'worker');
  let name = DISCIPLE_NAMES[Math.floor(Math.random() * DISCIPLE_NAMES.length)];
  for (let tries = 0; tries < 24 && usedNames.has(name); tries++) {
    name = DISCIPLE_NAMES[Math.floor(Math.random() * DISCIPLE_NAMES.length)];
  }
  usedNames.add(name);

  const trait = DISCIPLE_TRAITS[Math.floor(Math.random() * DISCIPLE_TRAITS.length)];
  const quirk = COLONIST_QUIRKS[Math.floor(Math.random() * COLONIST_QUIRKS.length)];
  const childhoodBg = CHILDHOOD_BGS[Math.floor(Math.random() * CHILDHOOD_BGS.length)];
  const adultBg = DISCIPLE_BACKGROUNDS[Math.floor(Math.random() * DISCIPLE_BACKGROUNDS.length)];
  const age = 19 + Math.floor(Math.random() * 26);

  const skills = {};
  const passions = {};
  for (const sk of COLONIST_SKILL_KEYS) {
    let base = 2 + Math.floor(Math.random() * 7);
    let pas = Math.random() < 0.22 ? 1 : 0;
    if (preferredRole === 'soldier' && sk.id === 'combat') { base += 4; pas = Math.max(pas, 1 + (Math.random() < 0.45 ? 1 : 0)); }
    if (preferredRole === 'worker' && (sk.id === 'farm' || sk.id === 'build' || sk.id === 'mine') && Math.random() < 0.5) { base += 2; }
    if (trait.id === 'sword_nut' && sk.id === 'combat') { base += 3; pas = 2; }
    if (trait.id === 'green_thumb' && sk.id === 'farm') { base += 3; pas = 2; }
    if (trait.id === 'genius' && (sk.id === 'research' || sk.id === 'craft')) { base += 3; pas = Math.max(pas, 1); }
    if (trait.id === 'craftsman' && (sk.id === 'build' || sk.id === 'craft')) { base += 2; pas = Math.max(pas, 1); }
    if (quirk.farmBonus && sk.id === 'farm') base += quirk.farmBonus;
    if (quirk.farmPenalty && sk.id === 'farm') base -= quirk.farmPenalty;
    if (quirk.mineBonus && sk.id === 'mine') base += quirk.mineBonus;
    if (quirk.craftPenalty && sk.id === 'craft') base -= quirk.craftPenalty;
    if (quirk.researchBonus && sk.id === 'research') base += quirk.researchBonus;
    if (quirk.combatBonus && sk.id === 'combat') base += quirk.combatBonus;
    skills[sk.id] = Math.max(1, Math.min(15, base));
    passions[sk.id] = pas;
  }
  // 保证每人至少拥有 1 项炽热兴趣与 1 项小兴，掷骰手感鲜明
  const sorted = [...COLONIST_SKILL_KEYS].sort((a, b) => skills[b.id] - skills[a.id]);
  if (passions[sorted[0].id] < 2) passions[sorted[0].id] = 2;
  if (passions[sorted[1].id] < 1) passions[sorted[1].id] = 1;

  const role = (quirk.incapable === 'guard') ? 'worker' : preferredRole;
  const candidate = {
    slotIdx: index,
    name,
    age,
    role,
    childhoodBg,
    adultBg,
    bg: `${childhoodBg} · ${adultBg}`,
    trait,
    quirk,
    skills,
    passions,
    incapable: quirk.incapable || null,
  };
  try {
    candidate.portraitKey = getPortraitKeyForDisciple({ name, role, bg: adultBg, trait });
    candidate.portraitUrl = getPortraitDataUrl(candidate.portraitKey);
  } catch (_) {
    candidate.portraitKey = 'su_qingqiu';
    candidate.portraitUrl = '';
  }
  return candidate;
}

export function rollPartyForScenario(scenarioId = 'crashlanded') {
  const sc = OPENING_SCENARIOS[scenarioId] || OPENING_SCENARIOS.crashlanded;
  const count = Math.max(0, Number(sc.colonistCount) || 0);
  const used = new Set();
  const list = [];
  for (let i = 0; i < count; i++) {
    const role = (count >= 3 && i === count - 1) ? 'soldier' : 'worker';
    list.push(rollColonistCandidate(i, { usedNames: used, role }));
  }
  return list;
}

// In-flight cargo is separate from goods already lying on the ground.
// Rebuild stock and positions from the scenario, never from a saved bill.
export function supplyPods(scenario, cx, cy) {
  const drops = scenario?.scatterDrops;
  if (!scenario?.dropPodLanding || !drops?.length) return [];
  const offsets = [[74,-22],[-72,-16],[16,-68]];
  const count = Math.min(offsets.length, Math.ceil(drops.length / 3));
  const size = Math.ceil(drops.length / count);
  return offsets.slice(0,count).map(([dx,dy],i)=>({
    kind:'supply', serial:i, x:cx+dx, y:cy+dy, delay:.65+i*.32, duration:.86,
    elapsed:0, landed:false, shockTimer:0, label:'灵舱补给',
    drops:drops.slice(i*size,(i+1)*size),
  }));
}

registerModuleState('landing_cargo',{
  version:1, defaultState:()=>({pending:[]}),
  serialize(game) {
    return { pending:(game.openingDropPods || []).filter(p=>p?.kind==='supply' && !p.landed)
      .map(p=>[p.serial,p.elapsed]) };
  },
  hydrate(game, state) {
    const world=game.worlds?.surface, id=game.openingConfig?.scenario;
    if (!world || !Object.hasOwn(OPENING_SCENARIOS,id) || !Array.isArray(state?.pending)) return;
    const pending=state.pending.slice(0,3);
    const pods=supplyPods(OPENING_SCENARIOS[id],(world.spawnX+.5)*TILE_SIZE,(world.spawnY+.5)*TILE_SIZE);
    game.openingDropPods=pods.filter(p=>{
      const time=pending.find(row=>Array.isArray(row) && row[0]===p.serial)?.[1];
      if (!Number.isFinite(time) || time<0 || time>=p.delay+p.duration) return false;
      p.elapsed=time;
      return true;
    });
  },
},{source:'intro'});

export function buildOpeningChronicleNotice(game, cfg = {}) {
  const sc = OPENING_SCENARIOS[cfg.scenario] || OPENING_SCENARIOS.crashlanded;
  const st = STORYTELLERS[cfg.storyteller] || STORYTELLERS.qingyun;
  const df = DIFFICULTY_PRESETS[cfg.difficulty] || DIFFICULTY_PRESETS.standard;
  const site = LANDING_SITES[cfg.landingSite] || LANDING_SITES.qingyun_valley;
  const siteLabel = cfg.planetBiomeName
    ? `${cfg.planetBiomeName}（${cfg.coordText || '星球择址'} · ${cfg.mapStrategyName || site.name}）`
    : `${site.name}（${site.biomeTag}）`;
  const partyNames = (game?.disciples || []).map((d) => d?.name).filter(Boolean);
  const partyLine = partyNames.length > 0
    ? `同行初创门人：${partyNames.join('、')}。`
    : '孤身掌门独自启程，万象皆凭一双手开拓。';
  return {
    id: `opening_arrival_${sc.id}_d1`,
    badge: `${sc.name.split(' · ')[0]} · 初创纪事`,
    title: `${game?.sectName || '太初天工宗'} · ${sc.dropPodLanding ? '灵舱迫降灵域' : '宗门初立'}`,
    desc: `${sc.summary}\n\n降落坐标：${siteLabel}\n天机叙事：${st.name}（${df.name}）｜星球种子：${cfg.planetSeed || cfg.seed || '随机'}\n${partyLine}\n\n开荒指引：1) 拾取散落灵舱物资与残骸补给箱；2) 打开【划区】圈定储物区与农田；3) 在【营造】中支起聚灵篝火、弟子居与灵田，安稳度过头一晚！`,
    ackLabel: '收悉纪事，即刻开荒',
  };
}

let activePrologue = null;
let activeQuickBanner = null;

const QUICK_BANNER_CSS = `
.ls-quick-title-banner{
  position:fixed;left:50%;top:clamp(82px,14vh,148px);transform:translate(-50%,-8px);z-index:8400;
  pointer-events:none;user-select:none;text-align:center;
  box-sizing:border-box;padding:10px 25px 11px;width:clamp(254px,36vw,480px);max-width:86vw;
  font-family:var(--font-cn,var(--font-serif,"Noto Serif SC","Songti SC","SimSun",serif));
  background:radial-gradient(ellipse at 50% 50%,rgba(14,18,22,.82) 0%,rgba(14,18,22,.52) 62%,rgba(14,18,22,0) 100%);
  opacity:0;animation:lsQuickTitleFade var(--ls-qt-dur,1.8s) cubic-bezier(.22,.61,.36,1) forwards;
}
.ls-quick-title-eyebrow{
  font-size:12px;letter-spacing:2px;color:#aef4e3;margin-bottom:3px;
  text-shadow:0 1px 4px rgba(0,0,0,.85);
}
.ls-quick-title-main{
  font-size:clamp(22px,3.2vw,32px);font-weight:900;letter-spacing:6px;color:#fbe6b2;
  text-shadow:0 2px 0 #1b1008,0 0 18px rgba(251,191,36,.42),0 4px 16px rgba(0,0,0,.85);
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
}
.ls-quick-title-rule{
  width:180px;height:2px;margin:7px auto 6px;
  background:linear-gradient(90deg,transparent 0%,#d8a24a 28%,#fef08a 50%,#d8a24a 72%,transparent 100%);
}
.ls-quick-title-sub{
  font-size:12px;letter-spacing:2.5px;color:rgba(241,245,249,.86);
  text-shadow:0 1px 6px rgba(0,0,0,.92);
}
@media(max-height:620px),(max-width:980px){
  .ls-quick-title-banner{top:80px;padding:6px 10px;width:288px}
  .ls-quick-title-main{font-size:21px;letter-spacing:3px}
  .ls-quick-title-eyebrow,.ls-quick-title-sub{letter-spacing:1px;font-size:11px}
}
body:has(#modalBackdrop:not(.hidden)) .ls-quick-title-banner{visibility:hidden}
@keyframes lsQuickTitleFade{
  0%{opacity:0;transform:translate(-50%,-12px) scale(.97);}
  17%{opacity:1;transform:translate(-50%,0) scale(1);}
  72%{opacity:1;transform:translate(-50%,0) scale(1);}
  100%{opacity:0;transform:translate(-50%,-6px) scale(1.01);}
}
`;

function ensureQuickBannerStyle() {
  if (typeof document === 'undefined' || document.getElementById('ls-quick-intro-style')) return;
  const st = document.createElement('style');
  st.id = 'ls-quick-intro-style';
  st.textContent = QUICK_BANNER_CSS;
  document.head.appendChild(st);
}

function dismissQuickBanner() {
  if (!activeQuickBanner) return;
  const cur = activeQuickBanner;
  activeQuickBanner = null;
  if (cur.doneTimer) clearTimeout(cur.doneTimer);
  if (cur.removeTimer) clearTimeout(cur.removeTimer);
  try { cur.el?.remove(); } catch (_) {}
}

function buildSkyline(w, h) {
  const towers = [];
  let x = -12;
  let idx = 0;
  while (x < w + 24) {
    const tw = 26 + ((idx * 37) % 42);
    const th = Math.round(h * (0.20 + ((idx * 29) % 28) / 100));
    const wins = [];
    const cols = Math.max(2, Math.floor((tw - 8) / 8));
    const rows = Math.max(3, Math.floor((th - 16) / 11));
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const hash = ((idx + 1) * 73 + r * 19 + c * 41) % 100;
        if (hash < 62) {
          wins.push({
            rx: 5 + c * 8,
            ry: 10 + r * 11,
            col: hash % 3 === 0 ? '#38f9d7' : (hash % 3 === 1 ? '#fbbf24' : '#f472b6'),
            extinguishAt: 0.35 + ((hash * 31 + r * 7 + c * 13) % 100) / 100 * 3.1,
          });
        }
      }
    }
    towers.push({ x, w: tw, h: th, wins });
    x += tw - 3;
    idx++;
  }
  return towers;
}

function buildStars(count, w, h) {
  const stars = [];
  for (let i = 0; i < count; i++) {
    stars.push({
      x: ((i * 197 + 53) % 1000) / 1000 * w,
      y: ((i * 313 + 29) % 1000) / 1000 * (h * 0.65),
      s: i % 5 === 0 ? 3 : 2,
      ph: (i * 1.37) % (Math.PI * 2),
    });
  }
  return stars;
}

function buildSparks(count) {
  const arr = [];
  for (let i = 0; i < count; i++) {
    arr.push({
      seed: i * 1.73,
      ox: ((i * 47) % 44) - 22,
      speed: 22 + (i % 7) * 9,
      size: i % 3 === 0 ? 3 : 2,
      col: i % 4 === 0 ? '#fde047' : (i % 2 === 0 ? '#fb923c' : '#57c4ad'),
    });
  }
  return arr;
}

/** 仅当全屏 12 秒序章回看正在播映时返回 true；默认开局极简浮标绝不阻塞模拟与操作。 */
export function isPrologueActive() {
  return !!activePrologue;
}

/** 跳过并清理当前正在播映的全屏序章或极简浮标。 */
export function skipOpeningPrologue() {
  if (activePrologue) activePrologue.finish(true);
  dismissQuickBanner();
}

/**
 * 极简非阻塞水墨淡入开场标题（0.5s 内即刻可操作，1.8s 后自动散去，零锁屏、零文字墙）。
 * @param {object|null} game - LingShuGame 实例
 * @param {object} [opts] - { title?, subtitle?, eyebrow?, durationMs? }
 */
export function showQuickTitleBanner(game = null, opts = {}) {
  dismissQuickBanner();
  if (typeof document === 'undefined' || !document.body) return { skip: () => {} };
  ensureQuickBannerStyle();

  const durMs = Math.max(900, Math.min(3500, Number(opts.durationMs) || 1800));
  const titleText = String(opts.title || '灵枢纪元 · 残火初醒');
  const eyebrowText = String(opts.eyebrow || '✦ 灵 枢 历 元 年 ✦');
  const subText = String(opts.subtitle || 'WASD 移动 · 左键挥剑砍箱 · 空格闪避');

  const el = document.createElement('div');
  el.id = 'lsQuickTitleBanner';
  el.className = 'ls-quick-title-banner';
  el.style.setProperty('--ls-qt-dur', `${(durMs / 1000).toFixed(2)}s`);
  el.setAttribute('aria-live', 'polite');

  const eye = document.createElement('div');
  eye.className = 'ls-quick-title-eyebrow';
  eye.textContent = eyebrowText;
  const main = document.createElement('div');
  main.className = 'ls-quick-title-main';
  main.textContent = titleText;
  const rule = document.createElement('div');
  rule.className = 'ls-quick-title-rule';
  const sub = document.createElement('div');
  sub.className = 'ls-quick-title-sub';
  sub.textContent = subText;

  el.appendChild(eye);
  el.appendChild(main);
  el.appendChild(rule);
  el.appendChild(sub);
  document.body.appendChild(el);

  try { game?.audio?.play?.('gong'); } catch (_) {}

  const entry = {
    el,
    doneTimer: null,
    removeTimer: setTimeout(() => {
      if (activeQuickBanner === entry) dismissQuickBanner();
    }, durMs + 60),
  };
  activeQuickBanner = entry;
  return { skip: () => dismissQuickBanner() };
}

/**
 * 完整 12 秒水墨像素电影感开场序章（供标题页/设置/调试台主动回看，可按 Esc / 空格 / 点击随时跳过）。
 * @param {object} game - LingShuGame 实例
 * @param {Function|null} [onDone] - 播放完成或跳过时的单次回调
 * @param {object} [opts] - { duration?: number }
 */
export function openPrologueReplay(game, onDone = null, opts = {}) {
  if (activePrologue) {
    activePrologue.finish(true);
  }
  dismissQuickBanner();

  const TOTAL_DUR = Number.isFinite(opts.duration) && opts.duration > 2 ? opts.duration : 12.0;
  const reducedFlash = !!game?.a11y?.reducedFlash;

  const overlay = document.createElement('div');
  overlay.id = 'lsIntroOverlay';
  overlay.className = 'ls-intro-overlay';

  const canvas = document.createElement('canvas');
  canvas.className = 'ls-intro-canvas';
  overlay.appendChild(canvas);

  const stage = document.createElement('div');
  stage.className = 'ls-intro-stage';

  const portraitWrap = document.createElement('div');
  portraitWrap.className = 'ls-intro-portrait-wrap';
  const portraitUrl = (() => {
    try { return getPortraitDataUrl('taixu_fairy'); } catch (_) { return ''; }
  })();
  portraitWrap.innerHTML = `
    <div class="ls-intro-portrait-frame">
      ${portraitUrl ? `<img src="${portraitUrl}" alt="太虚仙子·云渺" draggable="false" />` : '<span>月</span>'}
    </div>
    <div class="ls-intro-speaker">太虚仙子 · 云渺</div>
  `;
  stage.appendChild(portraitWrap);

  const captionBox = document.createElement('div');
  captionBox.className = 'ls-intro-caption';
  stage.appendChild(captionBox);

  const subCaption = document.createElement('div');
  subCaption.className = 'ls-intro-subcaption';
  stage.appendChild(subCaption);

  overlay.appendChild(stage);

  const progTrack = document.createElement('div');
  progTrack.className = 'ls-intro-progress';
  const progFill = document.createElement('div');
  progFill.className = 'ls-intro-progress-fill';
  progTrack.appendChild(progFill);
  overlay.appendChild(progTrack);

  const skipBtn = document.createElement('button');
  skipBtn.type = 'button';
  skipBtn.id = 'btnSkipIntroPrologue';
  skipBtn.className = 'ls-intro-skip';
  skipBtn.textContent = '跳过序章 [Esc / 空格 / 点击]';
  overlay.appendChild(skipBtn);

  document.body.appendChild(overlay);

  const ctx = canvas.getContext('2d');
  let W = 0, H = 0;
  let towers = [];
  let stars = [];
  const sparks = buildSparks(34);

  const resize = () => {
    W = canvas.width = window.innerWidth || 1280;
    H = canvas.height = window.innerHeight || 720;
    ctx.imageSmoothingEnabled = false;
    towers = buildSkyline(W, H);
    stars = buildStars(64, W, H);
  };
  resize();

  let t = 0;
  let lastNow = performance.now();
  let rafId = null;
  let finished = false;
  let beatAudioPlayed = [false, false, false];

  const finish = () => {
    if (finished) return;
    finished = true;
    if (rafId !== null) cancelAnimationFrame(rafId);
    window.removeEventListener('resize', resize);
    window.removeEventListener('keydown', onKeyDown, true);
    overlay.remove();
    if (activePrologue && activePrologue.overlay === overlay) {
      activePrologue = null;
    }
    if (typeof onDone === 'function') {
      try { onDone(); } catch (_) {}
    }
  };

  const onKeyDown = (e) => {
    if (e.code === 'Escape' || e.code === 'Space' || e.code === 'Enter') {
      e.preventDefault();
      e.stopImmediatePropagation();
      finish();
    }
  };

  skipBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    finish();
  });
  overlay.addEventListener('click', () => {
    if (t >= 0.35) finish();
  });
  window.addEventListener('keydown', onKeyDown, true);
  window.addEventListener('resize', resize);

  const drawCampfireScene = (alpha, localT) => {
    if (alpha <= 0.01) return;
    ctx.save();
    ctx.globalAlpha = alpha;

    ctx.fillStyle = '#0e171b';
    ctx.beginPath();
    ctx.moveTo(0, H * 0.72);
    for (let x = 0; x <= W; x += 64) {
      const ridge = Math.sin(x * 0.0055) * 34 + Math.cos(x * 0.013) * 16;
      ctx.lineTo(x, H * 0.64 + ridge);
    }
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#14110d';
    ctx.fillRect(0, Math.round(H * 0.74), W, Math.round(H * 0.26));

    const bambooXs = [W * 0.16, W * 0.21, W * 0.78, W * 0.84];
    for (let i = 0; i < bambooXs.length; i++) {
      const bx = Math.round(bambooXs[i]);
      const sway = Math.round(Math.sin(localT * 1.8 + i) * 3);
      ctx.fillStyle = '#1b352c';
      for (let seg = 0; seg < 7; seg++) {
        ctx.fillRect(bx + Math.round(sway * seg * 0.18), Math.round(H * 0.74 - seg * 18), 4, 15);
      }
    }

    const fx = Math.round(W * 0.5);
    const fy = Math.round(H * 0.76);
    const pulse = reducedFlash ? 1 : (0.94 + Math.sin(localT * 7.5) * 0.06);
    const glowR = Math.round(170 * pulse);
    const grad = ctx.createRadialGradient(fx, fy - 8, 8, fx, fy - 8, glowR);
    grad.addColorStop(0, 'rgba(255, 214, 102, 0.52)');
    grad.addColorStop(0.42, 'rgba(249, 115, 22, 0.20)');
    grad.addColorStop(1, 'rgba(249, 115, 22, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(fx - glowR, fy - glowR, glowR * 2, glowR * 2);

    ctx.fillStyle = '#475569';
    for (let i = -3; i <= 3; i++) {
      ctx.fillRect(fx + i * 7 - 2, fy + 4 + (Math.abs(i) === 3 ? -2 : 0), 5, 4);
    }
    ctx.fillStyle = '#5c3a21';
    ctx.fillRect(fx - 12, fy, 24, 5);
    ctx.fillStyle = '#3b2413';
    ctx.fillRect(fx - 8, fy - 2, 16, 4);

    const flick = Math.round(Math.sin(localT * 11) * 3);
    ctx.fillStyle = '#ea580c';
    ctx.fillRect(fx - 10, fy - 14 - Math.abs(flick), 20, 15 + Math.abs(flick));
    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(fx - 7, fy - 20 - flick, 14, 16 + flick);
    ctx.fillStyle = '#fef08a';
    ctx.fillRect(fx - 4, fy - 13, 8, 10);

    for (const sp of sparks) {
      const cycle = (localT * sp.speed + sp.seed * 24) % 210;
      const sx = Math.round(fx + sp.ox + Math.sin(localT * 2.4 + sp.seed) * 14);
      const sy = Math.round(fy - 12 - cycle);
      const a = Math.max(0, 1 - cycle / 210);
      ctx.fillStyle = sp.col;
      ctx.globalAlpha = alpha * a * 0.85;
      ctx.fillRect(sx, sy, sp.size, sp.size);
    }
    ctx.restore();
  };

  const renderFrame = (now) => {
    if (finished) return;
    const dt = Math.min(0.05, Math.max(0, (now - lastNow) / 1000));
    lastNow = now;
    t += dt;

    const progress = Math.min(1, t / TOTAL_DUR);
    progFill.style.width = `${(progress * 100).toFixed(2)}%`;

    if (!beatAudioPlayed[0] && t >= 0.15) {
      beatAudioPlayed[0] = true;
      try { game?.audio?.play?.('magic'); } catch (_) {}
    }
    if (!beatAudioPlayed[1] && t >= 3.6) {
      beatAudioPlayed[1] = true;
      try { game?.audio?.play?.('realm_portal'); } catch (_) {}
    }
    if (!beatAudioPlayed[2] && t >= 6.8) {
      beatAudioPlayed[2] = true;
      try { game?.audio?.play?.('gong'); } catch (_) {}
    }

    const endFade = t > (TOTAL_DUR - 1.6) ? Math.max(0, (TOTAL_DUR - t) / 1.6) : 1;
    overlay.style.opacity = String(endFade);

    const skyGrad = ctx.createLinearGradient(0, 0, 0, H);
    if (t < 6.8) {
      skyGrad.addColorStop(0, '#05070c');
      skyGrad.addColorStop(0.65, '#0b1019');
      skyGrad.addColorStop(1, '#12151f');
    } else {
      const k = Math.min(1, (t - 6.8) / 3.4);
      skyGrad.addColorStop(0, '#070a12');
      skyGrad.addColorStop(0.58, k > 0.5 ? '#161b24' : '#0f131d');
      skyGrad.addColorStop(1, '#1e1610');
    }
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, W, H);

    for (const st of stars) {
      const tw = 0.35 + 0.55 * (0.5 + 0.5 * Math.sin(t * 2.2 + st.ph));
      ctx.fillStyle = `rgba(226, 232, 240, ${tw.toFixed(2)})`;
      ctx.fillRect(Math.round(st.x), Math.round(st.y), st.s, st.s);
    }

    if (t < 4.8) {
      const cityAlpha = t < 3.6 ? 1 : Math.max(0, 1 - (t - 3.6) / 1.2);
      ctx.save();
      ctx.globalAlpha = cityAlpha;
      const baseY = Math.round(H * 0.80);
      ctx.fillStyle = '#07090f';
      ctx.fillRect(0, baseY, W, H - baseY);
      for (const tw of towers) {
        const ty = baseY - tw.h;
        ctx.fillStyle = '#0d121d';
        ctx.fillRect(tw.x, ty, tw.w, tw.h);
        ctx.fillStyle = '#182133';
        ctx.fillRect(tw.x, ty, tw.w, 2);
        for (const win of tw.wins) {
          if (t < win.extinguishAt) {
            const flicker = (win.extinguishAt - t < 0.22 && !reducedFlash)
              ? (((Math.floor(t * 30) % 2) === 0) ? 0.3 : 1)
              : 0.9;
            ctx.fillStyle = win.col;
            ctx.globalAlpha = cityAlpha * flicker;
            ctx.fillRect(tw.x + win.rx, ty + win.ry, 4, 5);
          } else {
            ctx.fillStyle = '#131926';
            ctx.globalAlpha = cityAlpha * 0.7;
            ctx.fillRect(tw.x + win.rx, ty + win.ry, 4, 5);
          }
        }
        ctx.globalAlpha = cityAlpha;
      }
      ctx.restore();
    }

    if (t >= 3.3 && t < 7.2) {
      const mLocal = t - 3.3;
      const meteors = [
        { delay: 0.0, x0: W * 0.78, y0: -20, dx: -320, dy: 240, col: '#38f9d7' },
        { delay: 0.55, x0: W * 0.62, y0: -30, dx: -290, dy: 250, col: '#fde047' },
        { delay: 1.15, x0: W * 0.90, y0: 20, dx: -360, dy: 230, col: '#c084fc' },
        { delay: 1.75, x0: W * 0.50, y0: -20, dx: -260, dy: 240, col: '#57c4ad' },
      ];
      for (const m of meteors) {
        const mt = mLocal - m.delay;
        if (mt < 0 || mt > 1.7) continue;
        const p = Math.min(1, mt / 1.35);
        const mx = m.x0 + m.dx * p;
        const my = m.y0 + m.dy * p;
        const tailFade = Math.max(0, 1 - Math.max(0, mt - 1.1) / 0.6);
        ctx.save();
        ctx.globalAlpha = tailFade;
        ctx.strokeStyle = m.col;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(mx, my);
        ctx.lineTo(mx - m.dx * 0.24, my - m.dy * 0.24);
        ctx.stroke();
        ctx.fillStyle = '#fff';
        ctx.fillRect(Math.round(mx - 3), Math.round(my - 3), 6, 6);
        ctx.restore();
      }
      const qiAlpha = Math.min(1, mLocal / 1.2) * (t < 6.4 ? 1 : Math.max(0, (7.2 - t) / 0.8));
      ctx.save();
      for (let i = 0; i < 28; i++) {
        const qx = ((i * 89 + 31) % 100) / 100 * W;
        const qy = H - ((mLocal * (48 + (i % 5) * 14) + i * 37) % (H * 0.78));
        ctx.fillStyle = i % 2 === 0 ? '#57c4ad' : '#e6bc66';
        ctx.globalAlpha = qiAlpha * 0.65;
        ctx.fillRect(Math.round(qx), Math.round(qy), 3, 3);
      }
      ctx.restore();
    }

    if (t >= 5.8) {
      const campAlpha = Math.min(1, (t - 5.8) / 1.3);
      drawCampfireScene(campAlpha, t - 5.8);
    }

    if (t < 3.5) {
      portraitWrap.classList.remove('visible');
      captionBox.textContent = '旧纪元的万家霓虹，在一夜之间逐盏熄灭。';
      subCaption.textContent = '芯片文明倾覆，余烬漫天';
      captionBox.style.opacity = String(Math.min(1, t / 0.7) * (t > 2.9 ? Math.max(0, (3.5 - t) / 0.6) : 1));
      subCaption.style.opacity = captionBox.style.opacity;
    } else if (t < 6.8) {
      portraitWrap.classList.remove('visible');
      const lt = t - 3.5;
      captionBox.textContent = '天陨星火，灵脉重醒；枯土之下，尚存一线生机。';
      subCaption.textContent = '灵枢历元年 · 灵竹青原';
      captionBox.style.opacity = String(Math.min(1, lt / 0.7) * (lt > 2.7 ? Math.max(0, (3.3 - lt) / 0.6) : 1));
      subCaption.style.opacity = captionBox.style.opacity;
    } else {
      portraitWrap.classList.add('visible');
      const lt = t - 6.8;
      const fullQuote = '「旧世已灭，替后来的人，留一盏灯。」';
      const shownLen = Math.min(fullQuote.length, Math.floor(lt * 10.5));
      captionBox.textContent = fullQuote.slice(0, Math.max(1, shownLen));
      subCaption.textContent = '一粒灵稻 · 一簇残火 · 万象宗门由此启程';
      captionBox.style.opacity = String(Math.min(1, lt / 0.5));
      subCaption.style.opacity = String(Math.min(1, Math.max(0, (lt - 1.1) / 0.8)));
    }

    if (t >= TOTAL_DUR) {
      finish();
      return;
    }
    rafId = requestAnimationFrame(renderFrame);
  };

  activePrologue = { overlay, finish };
  rafId = requestAnimationFrame(renderFrame);
  return { skip: finish };
}

/**
 * 开局入口（v3.1.0 极速直进实战版）：
 * - 新开局进入地图（game.running === true 且未指定 opts.full / opts.replay）时：
 *   绝不锁屏、不播阻塞式 12 秒长片、不弹四页长文弹窗！直接 0.5s 内落地可玩，仅在画面中上方浮现 1.8s 极简水墨标题「灵枢纪元 · 残火初醒」后自然消散。
 * - 若在标题页主动点击观看序章（!game?.running）或显式传入 { full: true } / { replay: true }，则播放完整 12 秒电影感序章（亦等价于 openPrologueReplay）。
 */
export function playOpeningPrologue(game, onDone = null, opts = {}) {
  const wantFull = Boolean(opts?.full || opts?.replay || !game?.running);
  if (wantFull) {
    return openPrologueReplay(game, onDone, opts);
  }

  // 默认新开局：0 阻塞直进实战 + 1.8s 极简水墨标题浮现
  const handle = showQuickTitleBanner(game, {
    title: opts.title || '灵枢纪元 · 残火初醒',
    eyebrow: opts.eyebrow || `✦ ${game?.sectName || '太初天工宗'} · 启程 ✦`,
    subtitle: opts.subtitle || 'WASD 移动 · 左键挥剑砍箱 · 空格闪避',
    durationMs: Number.isFinite(opts.durationMs) ? opts.durationMs : 1800,
  });

  // 彻底拦截旧版阻塞式两页序章文字墙（openOpeningDialogue），改为一句极简行动提示；
  // 其他非阻塞回调（如外部 UI 同步/测试回调）在 0.5s 内正常回调。
  const isLegacyBlockingDialogue = typeof onDone === 'function' && onDone.name === 'openOpeningDialogue';
  if (isLegacyBlockingDialogue) {
    try {
      game?.toast?.('残火初醒！WASD 移动，左键挥剑开箱/播种，空格灵气闪避！', 'good');
    } catch (_) {}
  } else if (typeof onDone === 'function') {
    const cur = activeQuickBanner;
    const timer = setTimeout(() => {
      try { onDone(); } catch (_) {}
    }, 450);
    if (cur) cur.doneTimer = timer;
  }

  return handle;
}
