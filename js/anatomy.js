// 《灵枢纪元：万象宗门》v3.0 深度生存核心 ① —— 五部位伤病 × 赛博灵枢义体 × 山海血脉蜕变
// 零脆性依赖纯模拟模块，100% 兼容 Schema v5 严校验、v2.8/v2.9 旧档无缝迁移与 Day-1 渐进温和护航。

import * as CFG from './config.js';

export const MAX_MUTATIONS = 4;
const FORBIDDEN_KEYS = new Set(['__proto__', 'prototype', 'constructor']);
const PART_KEYS = Object.freeze(['head', 'torso', 'arms', 'legs', 'dantian']);

export const BODY_PARTS = Object.freeze({
  head:    Object.freeze({ id: 'head',    name: '头颅', icon: '颅', effectDesc: '受损降低夜间视距与环境感知，重创影响暴击准星。' }),
  torso:   Object.freeze({ id: 'torso',   name: '躯干', icon: '躯', effectDesc: '受损降低自然回血效率，重创增加外伤失血风险。' }),
  arms:    Object.freeze({ id: 'arms',    name: '双臂', icon: '臂', effectDesc: '受损降低近战发力、换弹与废墟拆解速度。' }),
  legs:    Object.freeze({ id: 'legs',    name: '双腿', icon: '腿', effectDesc: '受损降低移速与闪避步距，骨折时举步维艰。' }),
  dantian: Object.freeze({ id: 'dantian', name: '丹田', icon: '丹', effectDesc: '受损降低灵气自然回复与灵枢义体供能稳定性。' }),
});

export const CONDITION_DEFS = Object.freeze({
  bleeding: Object.freeze({
    id: 'bleeding', name: '外伤流血', icon: '血', color: '#ef4444',
    treatments: Object.freeze(['hemostatic_bandage', 'bandage', 'mech_repair_kit', 'shield_core', 'pill_nine_turn', 'peach_elixir', 'dragon_pill']),
    desc: '持续渗血损耗气血与躯干完好度，可用【止血灵绷/战术绷带】或【纳米止血腺】立即止血。',
  }),
  infection: Object.freeze({
    id: 'infection', name: '尸毒感染', icon: '毒', color: '#84cc16',
    treatments: Object.freeze(['antiseptic_elixir', 'antibiotic', 'antibiotics', 'detox_elixir', 'mech_repair_kit', 'shield_core', 'pill_nine_turn', 'peach_elixir', 'dragon_pill']),
    desc: '魔尸爪牙侵入经脉，持续损耗气血与道心，须服【消毒解毒丹/清毒抗生素】彻底清毒。',
  }),
  fracture: Object.freeze({
    id: 'fracture', name: '筋骨骨折', icon: '骨', color: '#f59e0b',
    treatments: Object.freeze(['bone_splint', 'splint', 'mech_repair_kit', 'peach_elixir', 'pill_nine_turn']),
    desc: '重击震裂筋骨，大幅拖慢移速或拆解/挥剑动作，可用【接骨夹板】固定复位。',
  }),
  frostbite: Object.freeze({
    id: 'frostbite', name: '寒霜冻伤', icon: '霜', color: '#38bdf8',
    treatments: Object.freeze(['meridian_salve', 'warming_salve', 'warm_meridian_balm', 'peach_elixir', 'pill_nine_turn']),
    desc: '严冬寒潮或雪原失温侵袭四肢，降低移速与操控，可用【温脉灵膏】、篝火或便携灵能熔炉回暖。',
  }),
  qi_burn: Object.freeze({
    id: 'qi_burn', name: '灵脉灼伤', icon: '火', color: '#c084fc',
    treatments: Object.freeze(['meridian_salve', 'warming_salve', 'meridian_powder', 'pill_sanity', 'jade_incense', 'mech_repair_kit', 'pill_nine_turn']),
    desc: '高热义体超载或法诀过载灼伤丹田，降低灵气回复；停机散热或服用【温脉灵膏/安神清心茶】即可平复。',
  }),
});

export const BIONIC_DEFS = Object.freeze({
  night_vision_eye: Object.freeze({
    id: 'night_vision_eye', name: '夜视灵瞳', icon: '眼',
    itemId: 'bionic_night_eye',
    altItemIds: Object.freeze(['bionic_night_vision', 'bionic_night_vision_eye', 'cyber_night_vision', 'night_vision_eye']),
    toggleable: true, passive: false,
    qiPerSec: 1.8, heatPerSec: 0.45,
    desc: '开启后黑夜与矿洞视距 +5 格，渲染夜视灵瞳视野滤镜并抵消黑暗恐惧。',
    costDesc: '开启耗 1.8 灵气/秒 · 微温散热',
  }),
  exo_tendon: Object.freeze({
    id: 'exo_tendon', name: '外骨骼肌腱', icon: '义',
    itemId: 'bionic_exo_tendon',
    altItemIds: Object.freeze(['cyber_exo_tendon', 'exo_tendon']),
    toggleable: true, passive: false,
    qiPerSec: 1.5, heatPerSec: 0.85,
    desc: '开启后移速 +15%、近战威力 +14%、重物搬运上限 +10；代价为高速移动时脚步更响。',
    costDesc: '开启耗 1.5 灵气/秒 · 脚步声 +25%',
  }),
  em_deflector: Object.freeze({
    id: 'em_deflector', name: '电磁偏转盾', icon: '盾',
    itemId: 'bionic_em_shield',
    altItemIds: Object.freeze(['bionic_em_deflector', 'cyber_em_deflector', 'em_deflector']),
    toggleable: true, passive: false,
    qiPerSec: 0.4, energyPerTrigger: 12, heatPerSec: 0.2, heatPerTrigger: 14,
    desc: '待机态在受远程弹幕/光束击中时自动偏转 60% 伤害（优先消耗灵枢储能或灵气）。',
    costDesc: '偏转单次耗 12 灵能 + 14 热量',
  }),
  stealth_muffler: Object.freeze({
    id: 'stealth_muffler', name: '潜行消音器', icon: '静',
    itemId: 'bionic_stealth_dampener',
    altItemIds: Object.freeze(['bionic_stealth_muffler', 'cyber_stealth_muffler', 'stealth_muffler']),
    toggleable: true, passive: false,
    qiPerSec: 2.2, heatPerSec: 0.55,
    desc: '开启声波反向抵消场：脚步、近战与手工拆解声波半径降低 55%，潜入废墟如履平地。',
    costDesc: '开启耗 2.2 灵气/秒',
  }),
  neural_overclock: Object.freeze({
    id: 'neural_overclock', name: '神经超频', icon: '雷',
    itemId: 'bionic_neural_overclock',
    altItemIds: Object.freeze(['cyber_neural_overclock', 'neural_overclock']),
    toggleable: true, passive: false,
    qiPerSec: 3.4, heatPerSec: 4.5,
    desc: '超频神经反射：攻击速度 +25%、暴击率 +10%、换弹与拆解耗时 -35%。',
    costDesc: '开启耗 3.4 灵气/秒 · 高产热 +4.5/秒',
  }),
  dantian_microcell: Object.freeze({
    id: 'dantian_microcell', name: '丹田微型核电池', icon: '能',
    itemId: 'bionic_dantian_cell',
    altItemIds: Object.freeze(['bionic_dantian_microcell', 'cyber_dantian_cell', 'dantian_microcell']),
    toggleable: true, passive: true,
    qiPerSec: 0, heatPerSec: 0.25, maxEnergyBonus: 60, regenPerSec: 1.4,
    desc: '于丹田内置 +60 点独立灵枢储能池并持续微幅蓄能，优先为全套赛博义体供能；亦可用高容蓄电池/聚灵电池瞬充。',
    costDesc: '常驻储能 +60 · 可电池快充',
  }),
  nano_hemostat: Object.freeze({
    id: 'nano_hemostat', name: '纳米止血腺', icon: '针',
    itemId: 'bionic_nano_hemostat',
    altItemIds: Object.freeze(['cyber_nano_hemostat', 'nano_hemostat']),
    toggleable: true, passive: false,
    qiPerSec: 0.2, energyPerTrigger: 10, heatPerTrigger: 6, cooldown: 16,
    desc: '监测到【外伤流血】时自动释放纳米凝血微粒瞬间止血并修复 10 点躯干完好度（冷却 16 秒）。',
    costDesc: '自动触发耗 10 灵能 · 冷却 16 秒',
  }),
  portable_furnace: Object.freeze({
    id: 'portable_furnace', name: '便携灵能熔炉', icon: '火',
    itemId: 'bionic_portable_furnace',
    altItemIds: Object.freeze(['cyber_portable_furnace', 'portable_furnace']),
    toggleable: true, passive: false,
    qiPerSec: 2.0, heatPerSec: 2.8,
    desc: '随身小型灵脉热炉：寒冬野外恒温免疫冻伤并加速解冻，每隔 12 秒自动将背包 1 份玄铁/赤铜原矿炼为成锭。',
    costDesc: '开启耗 2.0 灵气/秒 · 产热 +2.8/秒 · 轻微嗡鸣',
  }),
});

export const MUTATION_DEFS = Object.freeze({
  xuanwu_carapace: Object.freeze({
    id: 'xuanwu_carapace', name: '玄龟骨甲', icon: '龟',
    branch: 'physique', exclusiveWith: 'thunder_hawk_wings',
    cost: Object.freeze({ spirit_stone: 12, fish: 2 }),
    benefit: '近战与撞击承伤 -25%，躯干部位损伤 -30%',
    tradeoff: '步行移速 -10%',
    desc: '融合太古玄龟玄甲血脉，筋骨坚逾青钢，代价为身形沉稳略缓。',
  }),
  thunder_hawk_wings: Object.freeze({
    id: 'thunder_hawk_wings', name: '雷鹰疾羽', icon: '鹰',
    branch: 'physique', exclusiveWith: 'xuanwu_carapace',
    cost: Object.freeze({ spirit_stone: 12, meat: 2 }),
    benefit: '步行移速 +14%，灵气疾冲距离 +30%',
    tradeoff: '重物搬运上限 -20%，受重击更易骨折',
    desc: '融入九霄雷鹰轻灵血脉，纵跃如电，但骨骼中空较畏钝击。',
  }),
  night_owl_sight: Object.freeze({
    id: 'night_owl_sight', name: '夜枭暗视', icon: '枭',
    branch: 'sense', exclusiveWith: 'spirit_fox_scent',
    cost: Object.freeze({ spirit_stone: 10, lingzhi: 2 }),
    benefit: '夜视视距 +4 格，黑夜/矿洞暴击率 +8%',
    tradeoff: '正午烈日下远程暴击率 -6%',
    desc: '汲取幽林夜枭瞳脉，暗夜秋毫毕现，唯在烈日强光下略显畏光。',
  }),
  spirit_fox_scent: Object.freeze({
    id: 'spirit_fox_scent', name: '灵狐嗅宝', icon: '狐',
    branch: 'sense', exclusiveWith: 'night_owl_sight',
    cost: Object.freeze({ spirit_stone: 10, rice: 4 }),
    benefit: '感知 8 格内未拆废墟/星舰坠骸，拆解产出 +25%',
    tradeoff: '潜行时饱食消耗 +25%',
    desc: '继承青丘灵狐敏锐嗅觉，对旧世精密件与星舰秘宝天生敏锐。',
  }),
  fire_qilin_warmth: Object.freeze({
    id: 'fire_qilin_warmth', name: '火麟御寒', icon: '火',
    branch: 'thermal', exclusiveWith: 'hundred_poison_body',
    cost: Object.freeze({ spirit_stone: 14, coal: 4 }),
    benefit: '彻底免疫寒冬自然冻伤，严寒中回血 +15%',
    tradeoff: '赛博义体散热效率 -35%',
    desc: '体内流淌赤焰麒麟炽血，无惧冰天雪地，但高热义体更易过载。',
  }),
  hundred_poison_body: Object.freeze({
    id: 'hundred_poison_body', name: '百毒之躯', icon: '蛇',
    branch: 'thermal', exclusiveWith: 'fire_qilin_warmth',
    cost: Object.freeze({ spirit_stone: 14, icelotus: 2 }),
    benefit: '尸毒感染概率 -85%，中毒伤害 -60%',
    tradeoff: '常规丹药与绷带即时回血量 -20%',
    desc: '以百草异毒淬炼经脉，魔尸剧毒难侵，然寻常药石亦难全效。',
  }),
  iron_arm_might: Object.freeze({
    id: 'iron_arm_might', name: '铁臂巨力', icon: '猿',
    branch: 'meridian', exclusiveWith: 'taixu_meridian',
    cost: Object.freeze({ spirit_stone: 14, iron: 6 }),
    benefit: '近战威力 +22%，拆解/凿山效率 +25%，双臂抗伤 +25%',
    tradeoff: '日常饱食消耗 +20%',
    desc: '汲取通臂巨猿神力，开山拆铁如探囊取物，需更丰盛灵膳供养。',
  }),
  taixu_meridian: Object.freeze({
    id: 'taixu_meridian', name: '太虚灵脉', icon: '星',
    branch: 'meridian', exclusiveWith: 'iron_arm_might',
    cost: Object.freeze({ spirit_stone: 16, lingzhi: 3 }),
    benefit: '灵气回复 +35%，灵脉灼伤恢复翻倍，义体散热 +35%',
    tradeoff: '物理防御 -15%，寒冬更易受冻',
    desc: '拓宽周身太虚经络，灵枢供能与超频散热浑然天成，然体魄偏清瘦。',
  }),
});

const VALID_CONDITION_IDS = new Set(Object.keys(CONDITION_DEFS));
const VALID_BIONIC_IDS = new Set(Object.keys(BIONIC_DEFS));
const VALID_MUTATION_IDS = new Set(Object.keys(MUTATION_DEFS));

function isPlainObj(v) {
  return !!v && typeof v === 'object' && !Array.isArray(v) && Object.prototype.toString.call(v) === '[object Object]';
}

function isStrictFiniteNum(v) {
  return typeof v === 'number' && Number.isFinite(v);
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

function createEmptyAnatomyState() {
  return {
    v: 1,
    parts: { head: 100, torso: 100, arms: 100, legs: 100, dantian: 100 },
    conditions: [],
    implants: [],
    mutations: [],
    heat: 0,
    energy: 0,
    maxEnergy: 0,
    _furnaceTimer: 0,
    _lastTickSim: -1,
  };
}

function unlockAnatomySystem(game) {
  if (!game || typeof game !== 'object') return;
  if (!Array.isArray(game.unlockedSystems)) game.unlockedSystems = [];
  if (!game.unlockedSystems.includes('anatomy_med')) {
    game.unlockedSystems.push('anatomy_med');
  }
}

function computeMaxEnergy(st) {
  const hasCell = Array.isArray(st?.implants) && st.implants.some(im => im && im.id === 'dantian_microcell');
  return hasCell ? (BIONIC_DEFS.dantian_microcell.maxEnergyBonus || 60) : 0;
}

function spendBionicPower(game, st, amount) {
  const need = Math.max(0, Number(amount) || 0);
  if (need <= 0) return true;
  const p = game?.player;
  const availEnergy = Math.max(0, Number(st?.energy) || 0);
  const availQi = Math.max(0, Number(p?.qi) || 0);
  if (availEnergy + availQi < need) return false;
  const fromEnergy = Math.min(availEnergy, need);
  st.energy = Math.max(0, availEnergy - fromEnergy);
  const rem = need - fromEnergy;
  if (rem > 0 && p) {
    p.qi = Math.max(0, availQi - rem);
  }
  return true;
}

function hasMutation(st, id) {
  return Array.isArray(st?.mutations) && st.mutations.includes(id);
}

function findImplant(st, id) {
  return Array.isArray(st?.implants) ? st.implants.find(im => im && im.id === id) || null : null;
}

function isImplantActive(st, id) {
  const im = findImplant(st, id);
  return !!(im && im.active);
}

function upsertCondition(st, id, part, severity, timer) {
  if (!VALID_CONDITION_IDS.has(id)) return null;
  const safePart = PART_KEYS.includes(part) ? part : 'torso';
  const sev = clamp(Math.round(Number(severity) || 25), 1, 100);
  const dur = Math.max(1, Number(timer) || 35);
  let rec = st.conditions.find(c => c && c.id === id);
  if (rec) {
    rec.severity = clamp(Math.max(rec.severity, sev), 1, 100);
    rec.timer = Math.max(rec.timer, dur);
    if (safePart) rec.part = safePart;
  } else {
    rec = { id, part: safePart, severity: sev, timer: dur };
    st.conditions.push(rec);
  }
  return rec;
}

function resolveAvailableBionicItemId(game, def) {
  const inv = game?.inv;
  if (!inv || !def) return null;
  const cands = [def.itemId, ...(def.altItemIds || [])];
  for (const cid of cands) {
    if (cid && (Number(inv[cid]) || 0) >= 1) return cid;
  }
  return null;
}

export function ensureAnatomyState(game) {
  if (!game || typeof game !== 'object') return createEmptyAnatomyState();
  if (!isPlainObj(game.anatomy)) {
    game.anatomy = createEmptyAnatomyState();
  }
  const st = game.anatomy;
  if (!isPlainObj(st.parts)) {
    st.parts = { head: 100, torso: 100, arms: 100, legs: 100, dantian: 100 };
  }
  for (const k of PART_KEYS) {
    st.parts[k] = isStrictFiniteNum(st.parts[k]) ? clamp(st.parts[k], 0, 100) : 100;
  }
  if (!Array.isArray(st.conditions)) st.conditions = [];
  if (!Array.isArray(st.implants)) st.implants = [];
  if (!Array.isArray(st.mutations)) st.mutations = [];
  st.heat = isStrictFiniteNum(st.heat) ? clamp(st.heat, 0, 100) : 0;
  st.maxEnergy = computeMaxEnergy(st);
  st.energy = isStrictFiniteNum(st.energy) ? clamp(st.energy, 0, Math.max(st.maxEnergy, 0)) : 0;
  if (!isStrictFiniteNum(st._furnaceTimer)) st._furnaceTimer = 0;
  if (!isStrictFiniteNum(st._lastTickSim)) st._lastTickSim = -1;
  return st;
}

export function resetAnatomyState(game) {
  if (!game || typeof game !== 'object') return { ok: false };
  game.anatomy = createEmptyAnatomyState();
  return { ok: true };
}

export function getAnatomyModifiers(game) {
  const st = ensureAnatomyState(game);
  const parts = st.parts;
  const headR = parts.head / 100;
  const torsoR = parts.torso / 100;
  const armsR = parts.arms / 100;
  const legsR = parts.legs / 100;
  const danR = parts.dantian / 100;

  let speedMult = 0.65 + 0.35 * legsR;
  let meleeDmgMult = 0.72 + 0.28 * armsR;
  let rangedDmgMult = 0.80 + 0.20 * armsR;
  let critDelta = headR < 0.6 ? -0.05 : 0;
  let defMult = 1.0;
  let meleeDmgTakenMult = 1.0;
  let qiRegenMult = 0.55 + 0.45 * danR;
  let hpRegenMult = 0.50 + 0.50 * torsoR;
  let hungerRateMult = 1.0;
  let workSpeedMult = 0.65 + 0.35 * armsR;
  let reloadSpeedMult = 0.68 + 0.32 * armsR;
  let carryBonus = 0;
  let dashDistMult = 0.80 + 0.20 * legsR;
  let noiseMult = 1.0;
  let visionTilesBonus = headR < 0.5 ? -2 : 0;
  let nightVisionActive = false;
  let treasureSenseRadius = 0;
  let disassembleBonusMult = 1.0;
  let heatDissipationMult = 1.0;
  let coldResist = 0;
  let infectResistBonus = 0;
  let healingMult = 1.0;

  // 1) Active conditions impact
  for (const c of st.conditions) {
    if (!c) continue;
    if (c.id === 'fracture') {
      if (c.part === 'legs') speedMult *= 0.72;
      else if (c.part === 'arms') {
        workSpeedMult *= 0.72;
        reloadSpeedMult *= 0.72;
        meleeDmgMult *= 0.82;
      } else {
        speedMult *= 0.86;
      }
    } else if (c.id === 'frostbite') {
      speedMult *= 0.84;
      workSpeedMult *= 0.84;
    } else if (c.id === 'qi_burn') {
      qiRegenMult *= 0.62;
    } else if (c.id === 'bleeding') {
      hpRegenMult *= 0.5;
    } else if (c.id === 'infection') {
      hpRegenMult *= 0.6;
      speedMult *= 0.92;
    }
  }

  // 2) Active Cyber-LingShu Bionics impact
  const activeImplants = [];
  for (const im of st.implants) {
    if (!im || !im.active || !VALID_BIONIC_IDS.has(im.id)) continue;
    activeImplants.push(im.id);
    if (im.id === 'night_vision_eye') {
      visionTilesBonus += 5;
      nightVisionActive = true;
    } else if (im.id === 'exo_tendon') {
      speedMult *= 1.15;
      meleeDmgMult *= 1.14;
      carryBonus += 10;
      noiseMult *= 1.25;
    } else if (im.id === 'stealth_muffler') {
      noiseMult *= 0.45;
    } else if (im.id === 'neural_overclock') {
      workSpeedMult *= 1.35;
      reloadSpeedMult *= 1.35;
      critDelta += 0.10;
    } else if (im.id === 'portable_furnace') {
      coldResist = Math.max(coldResist, 1.0);
    }
  }

  // 3) Mountain-Sea Bloodline Mutations (with genuine tradeoffs!)
  const isNight = game?.activeLayer === 'cavern'
    || (typeof game?.timeOfDay === 'number' && (game.timeOfDay < 5.5 || game.timeOfDay > 19.5));
  for (const mid of st.mutations) {
    if (!VALID_MUTATION_IDS.has(mid)) continue;
    if (mid === 'xuanwu_carapace') {
      meleeDmgTakenMult *= 0.75;
      speedMult *= 0.90;
    } else if (mid === 'thunder_hawk_wings') {
      speedMult *= 1.14;
      dashDistMult *= 1.30;
      carryBonus -= 2;
    } else if (mid === 'night_owl_sight') {
      visionTilesBonus += 4;
      nightVisionActive = nightVisionActive || isNight;
      if (isNight) critDelta += 0.08;
      else critDelta -= 0.06;
    } else if (mid === 'spirit_fox_scent') {
      treasureSenseRadius = Math.max(treasureSenseRadius, 8);
      disassembleBonusMult *= 1.25;
      if (game?.player?.stealth) hungerRateMult *= 1.25;
    } else if (mid === 'fire_qilin_warmth') {
      coldResist = 1.0;
      heatDissipationMult *= 0.65;
      if (game?.seasonIdx === 3) hpRegenMult *= 1.15;
    } else if (mid === 'hundred_poison_body') {
      infectResistBonus += 0.85;
      healingMult *= 0.80;
    } else if (mid === 'iron_arm_might') {
      meleeDmgMult *= 1.22;
      workSpeedMult *= 1.25;
      hungerRateMult *= 1.20;
    } else if (mid === 'taixu_meridian') {
      qiRegenMult *= 1.35;
      heatDissipationMult *= 1.35;
      defMult *= 0.85;
      if (coldResist < 1.0) coldResist = Math.max(-0.35, coldResist - 0.25);
    }
  }

  return {
    speedMult: clamp(speedMult, 0.42, 1.65),
    meleeDmgMult: clamp(meleeDmgMult, 0.55, 1.85),
    rangedDmgMult: clamp(rangedDmgMult, 0.65, 1.65),
    critDelta: clamp(critDelta, -0.15, 0.35),
    defMult: clamp(defMult, 0.65, 1.45),
    meleeDmgTakenMult: clamp(meleeDmgTakenMult, 0.55, 1.25),
    qiRegenMult: clamp(qiRegenMult, 0.40, 2.0),
    hpRegenMult: clamp(hpRegenMult, 0.35, 1.65),
    hungerRateMult: clamp(hungerRateMult, 0.6, 1.6),
    workSpeedMult: clamp(workSpeedMult, 0.45, 2.2),
    reloadSpeedMult: clamp(reloadSpeedMult, 0.45, 2.2),
    atkSpeedMult: isImplantActive(st, 'neural_overclock') ? 1.25 : 1.0,
    carryBonus,
    dashDistMult: clamp(dashDistMult, 0.6, 1.6),
    noiseMult: clamp(noiseMult, 0.30, 1.60),
    visionTilesBonus,
    nightVisionActive,
    treasureSenseRadius,
    disassembleBonusMult,
    heatDissipationMult,
    coldResist,
    infectResistBonus: clamp(infectResistBonus, 0, 0.95),
    healingMult: clamp(healingMult, 0.5, 1.5),
    hasEmDeflector: isImplantActive(st, 'em_deflector'),
    hasPortableFurnace: isImplantActive(st, 'portable_furnace'),
    heat: Number(st.heat.toFixed(1)),
    energy: Number(st.energy.toFixed(1)),
    maxEnergy: st.maxEnergy,
    overheated: st.heat >= 80,
    activeImplants,
    activeMutations: [...st.mutations],
    activeConditions: st.conditions.map(c => ({ ...c })),
    partRatios: { head: headR, torso: torsoR, arms: armsR, legs: legsR, dantian: danR },
  };
}

export function tryDeflectProjectile(game, incomingDmg, opts = null) {
  const dmg = Math.max(0, Number(incomingDmg) || 0);
  if (!game || dmg <= 0) return { deflected: false, reducedDmg: dmg, absorbed: 0 };
  const st = ensureAnatomyState(game);
  if (!isImplantActive(st, 'em_deflector') || st.heat >= 98) {
    return { deflected: false, reducedDmg: dmg, absorbed: 0 };
  }
  const isProjectile = opts?.isProjectile !== false;
  if (!isProjectile) return { deflected: false, reducedDmg: dmg, absorbed: 0 };

  const def = BIONIC_DEFS.em_deflector;
  if (!spendBionicPower(game, st, def.energyPerTrigger || 12)) {
    return { deflected: false, reducedDmg: dmg, absorbed: 0 };
  }
  st.heat = clamp(st.heat + (def.heatPerTrigger || 14), 0, 100);
  const reducedDmg = Math.max(1, Math.round(dmg * 0.40));
  const absorbed = Math.max(0, dmg - reducedDmg);
  const p = game.player;
  if (p) {
    game.spawnParticles?.(p.x, p.y, '#38bdf8', 9);
    game.spawnFloat?.(p.x, p.y - 26, `电磁偏转 -${absorbed}`, '#38bdf8');
  }
  game.audio?.play?.('bionic_toggle');
  return { deflected: true, reducedDmg, absorbed };
}

export function recordQiStress(game, amount, source = 'skill') {
  if (!game) return;
  const st = ensureAnatomyState(game);
  const add = Math.max(0, Number(amount) || 0);
  if (add <= 0) return;
  const day = Math.max(1, Math.floor(Number(game.day) || 1));
  const heatScale = hasMutation(st, 'taixu_meridian') ? 0.65 : 1.0;
  st.heat = clamp(st.heat + add * heatScale, 0, 100);

  if (day > 1 && st.heat >= 88 && !st.conditions.some(c => c.id === 'qi_burn')) {
    const danLoss = Math.min(18, Math.round(add * 0.45));
    st.parts.dantian = clamp(st.parts.dantian - danLoss, 15, 100);
    upsertCondition(st, 'qi_burn', 'dantian', 35, 36);
    unlockAnatomySystem(game);
    game.toast?.('灵脉过载灼伤丹田！暂停义体超频散热或服用安神清心茶即可平复。', 'warn');
  }
}

export function applyCombatTrauma(game, realDmg, attacker = null, opts = null) {
  if (!game || !(realDmg > 0)) return { triggered: [] };
  const st = ensureAnatomyState(game);
  const p = game.player;
  const day = Math.max(1, Math.floor(Number(game.day) || 1));
  const isDay1Gentle = day <= 1 && !game.unlockedSystems?.includes('anatomy_med');
  const dmgRatio = realDmg / Math.max(60, Number(p?.maxHp) || 120);

  // Pick struck body part deterministically or weighted by combat context
  let part = opts?.part;
  if (!PART_KEYS.includes(part)) {
    const r = Math.random();
    if (r < 0.34) part = 'torso';
    else if (r < 0.56) part = 'arms';
    else if (r < 0.78) part = 'legs';
    else if (r < 0.90) part = 'head';
    else part = 'dantian';
  }

  let partLoss = Math.max(2, Math.round(dmgRatio * (isDay1Gentle ? 24 : 52)));
  if (part === 'torso' && hasMutation(st, 'xuanwu_carapace')) partLoss = Math.max(1, Math.round(partLoss * 0.70));
  if (part === 'arms' && hasMutation(st, 'iron_arm_might')) partLoss = Math.max(1, Math.round(partLoss * 0.75));
  st.parts[part] = clamp(st.parts[part] - partLoss, isDay1Gentle ? 45 : 5, 100);

  const triggered = [];
  // Day-1 gentle protection: never apply severe debilitating fractures/qi_burn on Day 1
  if (isDay1Gentle) {
    return { part, partLoss, triggered };
  }

  const isLongevity = !!p?.daoSkills?.includes?.('longevity_body');
  const enType = typeof attacker?.typeId === 'string'
    ? attacker.typeId
    : (typeof attacker?.type === 'string' ? attacker.type : String(attacker?.typeId ?? ''));
  const isZombie = enType.includes('zombie') || enType === 'shadow_fiend';
  const isHeavyBlunt = dmgRatio >= 0.22 || !!attacker?.isBoss || enType === 'volatile_golem' || enType === 'shield_sentinel';

  // Bleeding roll
  if (!isLongevity && (dmgRatio >= 0.14 || opts?.forceBleed) && (opts?.forceBleed || Math.random() < Math.min(0.45, 0.12 + dmgRatio * 0.8))) {
    // Check nano_hemostat auto-clot before applying bleeding!
    const nano = findImplant(st, 'nano_hemostat');
    if (nano && nano.active && (nano.cooldown || 0) <= 0 && spendBionicPower(game, st, BIONIC_DEFS.nano_hemostat.energyPerTrigger || 10)) {
      nano.cooldown = BIONIC_DEFS.nano_hemostat.cooldown || 16;
      st.heat = clamp(st.heat + (BIONIC_DEFS.nano_hemostat.heatPerTrigger || 6), 0, 100);
      st.parts.torso = clamp(st.parts.torso + 10, 0, 100);
      game.spawnFloat?.(p?.x || 0, (p?.y || 0) - 24, '纳米腺瞬时止血', '#38f9d7');
    } else {
      upsertCondition(st, 'bleeding', part, Math.round(25 + dmgRatio * 60), 28);
      if (p) p.bleeding = Math.max(p.bleeding || 0, 18);
      triggered.push('bleeding');
    }
  }

  // Infection roll (zombie/ruin attacks)
  if ((isZombie || opts?.forceInfect) && !isLongevity) {
    const mods = getAnatomyModifiers(game);
    const techRes = game.hasTech?.('modern_med') ? 0.35 : 0;
    const baseChance = opts?.forceInfect ? 1.0 : 0.24;
    const effChance = baseChance * Math.max(0.04, 1 - mods.infectResistBonus - techRes);
    if (Math.random() < effChance) {
      upsertCondition(st, 'infection', part, 35, 65);
      if (p) p.infected = Math.max(p.infected || 0, 60);
      triggered.push('infection');
    }
  }

  // Fracture roll (heavy trauma or thunder_hawk_wings fragility)
  if ((isHeavyBlunt || opts?.forceFracture) && (part === 'legs' || part === 'arms' || opts?.forceFracture)) {
    const fracMult = hasMutation(st, 'thunder_hawk_wings') ? 1.35 : (hasMutation(st, 'xuanwu_carapace') ? 0.55 : 1.0);
    const fracChance = opts?.forceFracture ? 1.0 : Math.min(0.45, 0.16 * fracMult);
    if (Math.random() < fracChance) {
      const fPart = (part === 'arms' || part === 'legs') ? part : 'legs';
      upsertCondition(st, 'fracture', fPart, 45, 75);
      triggered.push('fracture');
      game.toast?.(`${BODY_PARTS[fPart].name}受重击骨折！可使用【接骨夹板】迅速固定。`, 'warn');
    }
  }

  if (triggered.length > 0 || st.parts[part] < 80) {
    unlockAnatomySystem(game);
  }
  return { part, partLoss, triggered };
}

const MEDICAL_ITEM_ALIASES = Object.freeze({
  antibiotics: ['antibiotics', 'antibiotic', 'antiseptic_elixir'],
  antibiotic: ['antibiotic', 'antibiotics', 'antiseptic_elixir'],
  antiseptic_elixir: ['antiseptic_elixir', 'antibiotic', 'antibiotics'],
  hemostatic_bandage: ['hemostatic_bandage', 'bandage'],
  bandage: ['bandage', 'hemostatic_bandage'],
  bone_splint: ['bone_splint', 'splint'],
  splint: ['splint', 'bone_splint'],
  meridian_salve: ['meridian_salve', 'warming_salve'],
  warming_salve: ['warming_salve', 'meridian_salve'],
});

export function isAnatomyMedicalItem(itemId) {
  if (typeof itemId !== 'string' || !itemId) return false;
  for (const cdef of Object.values(CONDITION_DEFS)) {
    if (cdef.treatments.includes(itemId)) return true;
  }
  return false;
}

export function treatCondition(game, itemId, targetCondition = null, spend = null) {
  if (!game || typeof itemId !== 'string') return { ok: false, reason: 'invalid_args' };
  const st = ensureAnatomyState(game);
  const inv = game.inv;
  if (!inv) return { ok: false, reason: 'missing_item', itemId };
  // 优先扣传入规范 itemId；若背包仅有别名（如 antibiotics 双向 antibiotic），兼容安全识别，但绝不凭空免费治疗！
  let consumedItemId = null;
  if ((Number(inv[itemId]) || 0) >= 1) {
    consumedItemId = itemId;
  } else {
    const alts = MEDICAL_ITEM_ALIASES[itemId];
    if (alts) {
      for (const alt of alts) {
        if ((Number(inv[alt]) || 0) >= 1) {
          consumedItemId = alt;
          break;
        }
      }
    }
  }
  if (!consumedItemId) {
    return { ok: false, reason: 'missing_item', itemId };
  }

  // 先同步遗留 player.bleeding / player.infected，确保快捷栏/背包吃药原子清除新旧双端伤病！
  const p = game.player;
  if (p) {
    if ((p.bleeding || 0) > 0 && !st.conditions.some(c => c.id === 'bleeding')) {
      upsertCondition(st, 'bleeding', 'torso', 30, Math.max(12, p.bleeding));
    }
    if ((p.infected || 0) > 0 && !st.conditions.some(c => c.id === 'infection')) {
      upsertCondition(st, 'infection', 'torso', 40, Math.max(25, p.infected));
    }
  }

  const matched = [];
  for (const [cid, cdef] of Object.entries(CONDITION_DEFS)) {
    if (targetCondition && cid !== targetCondition) continue;
    if (cdef.treatments.includes(itemId) || cdef.treatments.includes(consumedItemId)) {
      matched.push(cid);
    }
  }
  const hasAnyPartHurt = PART_KEYS.some(k => st.parts[k] < 100);
  const hasMatchedCondition = st.conditions.some(c => matched.includes(c.id));
  if (!hasMatchedCondition && !hasAnyPartHurt) {
    return { ok: false, reason: 'nothing_to_treat' };
  }

  if (spend) {
    if (!spend(game,{[consumedItemId]:1})) return {ok:false,reason:'missing_item',itemId};
  } else inv[consumedItemId] = Math.max(0, (Number(inv[consumedItemId]) || 0) - 1);
  const cured = [];
  if (matched.length > 0) {
    st.conditions = st.conditions.filter(c => {
      if (matched.includes(c.id)) {
        cured.push(c.id);
        return false;
      }
      return true;
    });
  }

  // Sync legacy player fields
  if (p) {
    if (cured.includes('bleeding')) p.bleeding = 0;
    if (cured.includes('infection')) p.infected = 0;
  }

  // Restore body part integrity & optional HP
  const mods = getAnatomyModifiers(game);
  const partHeal = Math.round((consumedItemId === 'mech_repair_kit' || consumedItemId === 'peach_elixir' || consumedItemId === 'pill_nine_turn' ? 45 : 28) * mods.healingMult);
  for (const k of PART_KEYS) {
    if (st.parts[k] < 100) {
      st.parts[k] = clamp(st.parts[k] + partHeal, 0, 100);
    }
  }
  if (cured.includes('qi_burn')) {
    st.heat = Math.max(0, st.heat - 35);
  }
  if (p) {
    const itemDef = CFG.ITEMS?.[consumedItemId] || CFG.ITEMS?.[itemId];
    const baseHp = Number(itemDef?.hp) || (consumedItemId === 'bone_splint' || consumedItemId === 'splint' ? 15 : consumedItemId === 'meridian_salve' || consumedItemId === 'warming_salve' ? 22 : 20);
    const hpAdd = Math.max(1, Math.round(baseHp * mods.healingMult));
    p.hp = Math.min(p.maxHp || 120, (p.hp || 0) + hpAdd);
    if (itemDef?.sanity) p.sanity = Math.min(100, (p.sanity || 0) + itemDef.sanity);
    if (itemDef?.qi) p.qi = Math.min(p.maxQi || 100, (p.qi || 0) + itemDef.qi);
  }

  unlockAnatomySystem(game);
  const itemName = CFG.ITEMS?.[consumedItemId]?.name || CFG.ITEMS?.[itemId]?.name || consumedItemId;
  const curedNames = cured.map(id => CONDITION_DEFS[id]?.name || id).join('、');
  game.audio?.play?.('heal');
  if (p) {
    game.spawnParticles?.(p.x, p.y, '#69db7c', 10);
    game.spawnFloat?.(p.x, p.y - 24, curedNames ? `已治愈：${curedNames}` : `躯体修复 +${partHeal}`, '#69db7c');
  }
  game.toast?.(curedNames ? `使用【${itemName}】成功治愈【${curedNames}】！` : `使用【${itemName}】调理周身部位伤势。`, 'good');
  return { ok: true, itemId: consumedItemId, cured, partHeal, parts: { ...st.parts }, remainingConditions: st.conditions.map(c => c.id) };
}

function resolveBionicId(rawId) {
  if (typeof rawId !== 'string' || !rawId) return null;
  if (VALID_BIONIC_IDS.has(rawId)) return rawId;
  for (const [id, def] of Object.entries(BIONIC_DEFS)) {
    if (def.itemId === rawId || (def.altItemIds && def.altItemIds.includes(rawId))) return id;
  }
  return null;
}

export function installBionic(game, rawBionicId, opts = null) {
  const bionicId = resolveBionicId(rawBionicId);
  if (!game || !bionicId) {
    return { ok: false, reason: 'invalid_bionic' };
  }
  const st = ensureAnatomyState(game);
  if (findImplant(st, bionicId)) {
    return { ok: false, reason: 'already_installed', bionicId };
  }
  const def = BIONIC_DEFS[bionicId];
  let usedItemId = null;
  if (!opts?.free && !game._devGodMode) {
    usedItemId = resolveAvailableBionicItemId(game, def);
    if (!usedItemId) {
      return { ok: false, reason: 'missing_item', need: def.itemId, bionicId };
    }
    game.inv[usedItemId] = Math.max(0, (Number(game.inv[usedItemId]) || 0) - 1);
  }

  const autoActive = opts?.active !== undefined ? !!opts.active : !!def.passive;
  st.implants.push({ id: bionicId, active: autoActive, cooldown: 0 });
  st.maxEnergy = computeMaxEnergy(st);
  if (bionicId === 'dantian_microcell') {
    st.energy = Math.min(st.maxEnergy, Math.max(st.energy, 30));
  }
  unlockAnatomySystem(game);
  game.audio?.play?.('bionic_toggle');
  game.toast?.(`灵枢义体植入成功：【${def.name}】！`, 'good');
  game.addLog?.(`掌门植入赛博灵枢义体【${def.name}】——${def.desc}`, 'gold');
  return { ok: true, bionicId, usedItemId, active: autoActive, implants: st.implants.map(x => ({ ...x })) };
}

export function removeBionic(game, rawBionicId, opts = null) {
  const bionicId = resolveBionicId(rawBionicId);
  if (!game || !bionicId) {
    return { ok: false, reason: 'invalid_bionic' };
  }
  const st = ensureAnatomyState(game);
  const idx = st.implants.findIndex(im => im && im.id === bionicId);
  if (idx === -1) return { ok: false, reason: 'not_installed', bionicId };
  st.implants.splice(idx, 1);
  st.maxEnergy = computeMaxEnergy(st);
  st.energy = clamp(st.energy, 0, st.maxEnergy);
  const def = BIONIC_DEFS[bionicId];
  if (opts?.refund !== false && game.inv) {
    const refundId = Object.prototype.hasOwnProperty.call(CFG.ITEMS || {}, def.itemId)
      ? def.itemId
      : (def.altItemIds.find(cid => Object.prototype.hasOwnProperty.call(CFG.ITEMS || {}, cid)) || def.itemId);
    if (typeof game.addItem === 'function') game.addItem(refundId, 1);
    else game.inv[refundId] = (Number(game.inv[refundId]) || 0) + 1;
  }
  game.audio?.play?.('bionic_toggle');
  return { ok: true, bionicId, implants: st.implants.map(x => ({ ...x })) };
}

export function toggleBionic(game, rawBionicId, forceState = null) {
  const bionicId = resolveBionicId(rawBionicId);
  if (!game || !bionicId) {
    return { ok: false, reason: 'invalid_bionic' };
  }
  const st = ensureAnatomyState(game);
  const im = findImplant(st, bionicId);
  if (!im) return { ok: false, reason: 'not_installed', bionicId };
  const nextActive = typeof forceState === 'boolean' ? forceState : !im.active;
  if (nextActive && st.heat >= 95 && bionicId !== 'dantian_microcell') {
    game.toast?.('义体过热锁止中（热量 ≥ 95），请稍候散热后再启动！', 'warn');
    return { ok: false, reason: 'overheated', heat: st.heat };
  }
  im.active = nextActive;
  game.audio?.play?.('bionic_toggle');
  const def = BIONIC_DEFS[bionicId];
  game.toast?.(`【${def.name}】已${nextActive ? '启动' : '关闭'}`, nextActive ? 'good' : 'info');
  return { ok: true, bionicId, active: im.active };
}

export function rechargeBionicEnergy(game, count = 1) {
  if (!game) return { ok: false, reason: 'no_game' };
  const st = ensureAnatomyState(game);
  st.maxEnergy = computeMaxEnergy(st);
  if (st.maxEnergy <= 0) return { ok: false, reason: 'no_microcell' };
  const n = Math.max(1, Math.floor(Number(count) || 1));
  if (!game._devGodMode) {
    const cellKey = (Number(game.inv?.power_cell) || 0) >= n ? 'power_cell' : ((Number(game.inv?.battery) || 0) >= n ? 'battery' : null);
    if (!cellKey) return { ok: false, reason: 'missing_battery' };
    game.inv[cellKey] = Math.max(0, (Number(game.inv[cellKey]) || 0) - n);
  }
  st.energy = clamp(st.energy + n * 60, 0, st.maxEnergy);
  game.audio?.play?.('bionic_toggle');
  return { ok: true, energy: st.energy, maxEnergy: st.maxEnergy };
}

export function awakenMutation(game, mutationId, opts = null) {
  if (!game || typeof mutationId !== 'string' || !VALID_MUTATION_IDS.has(mutationId)) {
    return { ok: false, reason: 'invalid_mutation' };
  }
  const st = ensureAnatomyState(game);
  if (st.mutations.includes(mutationId)) {
    return { ok: false, reason: 'already_awakened', mutationId };
  }
  const def = MUTATION_DEFS[mutationId];
  if (def.exclusiveWith && st.mutations.includes(def.exclusiveWith)) {
    const exName = MUTATION_DEFS[def.exclusiveWith]?.name || def.exclusiveWith;
    return { ok: false, reason: 'exclusive_conflict', conflictWith: def.exclusiveWith, message: `与已觉醒血脉【${exName}】互斥` };
  }
  if (st.mutations.length >= MAX_MUTATIONS) {
    return { ok: false, reason: 'max_mutations', max: MAX_MUTATIONS };
  }
  if (!opts?.free && !game._devGodMode && def.cost) {
    for (const [itemId, qty] of Object.entries(def.cost)) {
      if ((Number(game.inv?.[itemId]) || 0) < qty) {
        return { ok: false, reason: 'missing_item', need: itemId, reqQty: qty };
      }
    }
    for (const [itemId, qty] of Object.entries(def.cost)) {
      game.inv[itemId] = Math.max(0, (Number(game.inv[itemId]) || 0) - qty);
    }
  }
  st.mutations.push(mutationId);
  unlockAnatomySystem(game);
  game.audio?.play?.('breakthrough');
  game.toast?.(`山海血脉觉醒：【${def.name}】！（${def.benefit}｜权衡：${def.tradeoff}）`, 'good');
  game.addLog?.(`血脉蜕变：觉醒【${def.name}】——${def.desc}`, 'gold');
  return { ok: true, mutationId, mutations: [...st.mutations] };
}

export function purgeMutation(game, mutationId) {
  if (!game || typeof mutationId !== 'string' || !VALID_MUTATION_IDS.has(mutationId)) {
    return { ok: false, reason: 'invalid_mutation' };
  }
  const st = ensureAnatomyState(game);
  const idx = st.mutations.indexOf(mutationId);
  if (idx === -1) return { ok: false, reason: 'not_awakened', mutationId };
  st.mutations.splice(idx, 1);
  return { ok: true, mutationId, mutations: [...st.mutations] };
}

export function updateAnatomy(game, dt, ctx = null) {
  if (!game || !(dt > 0)) return null;
  const st = ensureAnatomyState(game);
  const simNow = typeof game.simElapsed === 'number' ? game.simElapsed : (Number(game.elapsed) || 0);
  // 同一模拟帧防重复 tick（entities.updatePlayer 与 game.loop 共调安全幂等！）
  if (simNow > 0 && Math.abs(simNow - st._lastTickSim) < 1e-6) {
    return st;
  }
  st._lastTickSim = simNow;

  const p = game.player;
  const day = Math.max(1, Math.floor(Number(game.day) || 1));
  const isDay1Gentle = day <= 1 && !game.unlockedSystems?.includes('anatomy_med');
  const mods = getAnatomyModifiers(game);
  st.maxEnergy = computeMaxEnergy(st);

  // 1) Sync legacy bleeding/infected from player if raised externally
  if (p) {
    if ((p.bleeding || 0) > 0 && !st.conditions.some(c => c.id === 'bleeding')) {
      upsertCondition(st, 'bleeding', 'torso', 30, Math.max(12, p.bleeding));
    }
    if ((p.infected || 0) > 0 && !st.conditions.some(c => c.id === 'infection')) {
      upsertCondition(st, 'infection', 'torso', 40, Math.max(25, p.infected));
    }
  }

  // 2) Active Bionics power draw, heat accumulation, passive cell regen, & portable furnace
  let heatDelta = 0;
  for (const im of st.implants) {
    if (!im || !VALID_BIONIC_IDS.has(im.id)) continue;
    if ((im.cooldown || 0) > 0) im.cooldown = Math.max(0, im.cooldown - dt);
    const def = BIONIC_DEFS[im.id];
    if (im.id === 'dantian_microcell' && st.maxEnergy > 0) {
      st.energy = clamp(st.energy + dt * (def.regenPerSec || 1.4), 0, st.maxEnergy);
    }
    if (!im.active) continue;

    // Auto-clot nano_hemostat if bleeding is present and off cooldown
    if (im.id === 'nano_hemostat') {
      const hasBleed = st.conditions.some(c => c.id === 'bleeding');
      if (hasBleed && (im.cooldown || 0) <= 0 && spendBionicPower(game, st, def.energyPerTrigger || 10)) {
        im.cooldown = def.cooldown || 16;
        st.conditions = st.conditions.filter(c => c.id !== 'bleeding');
        if (p) p.bleeding = 0;
        st.parts.torso = clamp(st.parts.torso + 10, 0, 100);
        heatDelta += def.heatPerTrigger || 6;
        game.spawnFloat?.(p?.x || 0, (p?.y || 0) - 24, '纳米止血腺已自动止血', '#38f9d7');
      }
    }

    // Continuous Qi/Energy consumption (reserve 18 Qi for emergency dash on toggleable non-passive implants!)
    const draw = (def.qiPerSec || 0) * dt;
    if (draw > 0) {
      const avail = st.energy + Math.max(0, (p?.qi || 0) - 18);
      if (avail >= draw) {
        spendBionicPower(game, st, draw);
        heatDelta += (def.heatPerSec || 0) * dt;
      } else {
        im.active = false;
        game.toast?.(`灵能不足（保留 18 灵气应急），已自动关闭【${def.name}】`, 'warn');
      }
    } else if (def.heatPerSec) {
      heatDelta += def.heatPerSec * dt;
    }

    // Portable furnace field smelting (every 12s smelts 1 iron_ore or copper_ore -> ingot!)
    if (im.id === 'portable_furnace' && im.active && game.inv) {
      st._furnaceTimer = (st._furnaceTimer || 0) + dt;
      if (st._furnaceTimer >= 12) {
        st._furnaceTimer = 0;
        if ((game.inv.iron_ore || 0) >= 1) {
          game.inv.iron_ore -= 1;
          game.addItem?.('iron', 1);
          game.spawnFloat?.(p?.x || 0, (p?.y || 0) - 20, '便携熔炉 +1 精铁锭', '#fb923c');
        } else if ((game.inv.copper_ore || 0) >= 1) {
          game.inv.copper_ore -= 1;
          game.addItem?.('copper', 1);
          game.spawnFloat?.(p?.x || 0, (p?.y || 0) - 20, '便携熔炉 +1 赤铜线', '#f59e0b');
        }
      }
    }
  }

  // Heat dissipation & overheat emergency shutdown
  const baseCoolRate = (ctx?.coldEnv ? 6.5 : 4.2) * mods.heatDissipationMult;
  st.heat = clamp(st.heat + heatDelta - baseCoolRate * dt, 0, 100);
  if (st.heat >= 100) {
    let shutAny = false;
    for (const im of st.implants) {
      if (im && im.active && im.id !== 'dantian_microcell') {
        im.active = false;
        shutAny = true;
      }
    }
    if (!isDay1Gentle) {
      upsertCondition(st, 'qi_burn', 'dantian', 45, 32);
      st.parts.dantian = clamp(st.parts.dantian - 8, 10, 100);
    }
    st.heat = 92;
    if (shutAny) {
      game.toast?.('灵枢义体过热达 100%！已强制停机散热，请留意丹田灵脉灼伤！', 'warn');
    }
  }

  // 3) Winter / Tundra cold exposure -> frostbite check (skipped on Day 1 or near warmth / under mountain roof / fire_qilin_warmth)
  const nearWarmth = !!(ctx?.nearWarmth || p?.warmByFire || p?.underMountainRoof || isImplantActive(st, 'portable_furnace'));
  const isColdEnv = !!ctx?.coldEnv && !nearWarmth;
  if (!isDay1Gentle && isColdEnv && mods.coldResist < 0.99) {
    const rate = 0.045 * (1 - mods.coldResist);
    if (Math.random() < dt * rate) {
      upsertCondition(st, 'frostbite', 'legs', 28, 45);
      st.parts.legs = clamp(st.parts.legs - 6, 10, 100);
      unlockAnatomySystem(game);
      game.toast?.('严寒刺骨导致双腿冻伤！靠近篝火、进入山腹洞府或涂抹【温脉灵膏】可驱寒！', 'warn');
    }
  }

  // 4) Condition ticks & natural recovery
  for (let i = st.conditions.length - 1; i >= 0; i--) {
    const c = st.conditions[i];
    if (!c) { st.conditions.splice(i, 1); continue; }
    let decayRate = 1.0;
    if (c.id === 'frostbite' && nearWarmth) decayRate = 4.5;
    if (c.id === 'qi_burn' && hasMutation(st, 'taixu_meridian')) decayRate = 2.0;
    if (c.id === 'qi_burn' && st.heat < 35) decayRate *= 1.5;
    c.timer = Math.max(0, c.timer - dt * decayRate);

    if (p && p.hp > 1) {
      if (c.id === 'bleeding') {
        st.parts.torso = clamp(st.parts.torso - dt * 0.45, 5, 100);
      } else if (c.id === 'infection') {
        const poisMult = hasMutation(st, 'hundred_poison_body') ? 0.40 : 1.0;
        p.hp = Math.max(1, p.hp - dt * 0.9 * poisMult);
      } else if (c.id === 'frostbite' && !nearWarmth) {
        st.parts.legs = clamp(st.parts.legs - dt * 0.35, 10, 100);
      }
    }
    if (c.timer <= 0) {
      st.conditions.splice(i, 1);
    }
  }

  // 5) Natural part healing (gentle on Day-1, boosted near campfire / mountain roof / high hunger)
  const healBase = isDay1Gentle ? 3.5 : ((nearWarmth ? 1.6 : 0.45) * ((p?.hunger || 0) > 55 ? 1.25 : 0.5) * mods.hpRegenMult);
  for (const k of PART_KEYS) {
    if (st.parts[k] < 100) {
      const blockedByCond = st.conditions.some(c => c.part === k && (c.id === 'bleeding' || c.id === 'fracture'));
      if (!blockedByCond) {
        st.parts[k] = clamp(st.parts[k] + dt * healBase, 0, 100);
      }
    }
  }

  return st;
}

export function serializeAnatomy(game) {
  const st = ensureAnatomyState(game);
  const parts = {};
  for (const k of PART_KEYS) {
    parts[k] = Math.round(clamp(st.parts[k], 0, 100) * 10) / 10;
  }
  return {
    v: 1,
    parts,
    conditions: st.conditions
      .filter(c => c && VALID_CONDITION_IDS.has(c.id))
      .slice(0, 12)
      .map(c => ({
        id: c.id,
        part: PART_KEYS.includes(c.part) ? c.part : 'torso',
        severity: clamp(Math.round(c.severity || 25), 1, 100),
        timer: Math.max(0, Math.round((c.timer || 0) * 10) / 10),
      })),
    implants: st.implants
      .filter(im => im && VALID_BIONIC_IDS.has(im.id))
      .slice(0, 12)
      .map(im => ({
        id: im.id,
        active: !!im.active,
        cooldown: Math.max(0, Math.round((im.cooldown || 0) * 10) / 10),
      })),
    mutations: st.mutations.filter(m => VALID_MUTATION_IDS.has(m)).slice(0, MAX_MUTATIONS),
    heat: Math.round(clamp(st.heat, 0, 100) * 10) / 10,
    energy: Math.round(clamp(st.energy, 0, 120) * 10) / 10,
  };
}

export function validateAnatomyPayload(raw) {
  if (raw === null || raw === undefined) {
    return { ok: true, data: createEmptyAnatomyState() };
  }
  if (!isPlainObj(raw)) {
    return { ok: false, error: '[anatomy] payload must be a plain object' };
  }
  const src = Object.prototype.hasOwnProperty.call(raw, 'anatomy') ? raw.anatomy : raw;
  if (src === null || src === undefined) {
    return { ok: true, data: createEmptyAnatomyState() };
  }
  if (!isPlainObj(src)) {
    return { ok: false, error: '[anatomy] section must be a plain object' };
  }
  if (src.v !== undefined && (!Number.isSafeInteger(src.v) || src.v < 1 || src.v > 5)) {
    return { ok: false, error: '[anatomy] invalid schema version v' };
  }

  const next = createEmptyAnatomyState();

  if (src.parts !== undefined) {
    if (!isPlainObj(src.parts)) return { ok: false, error: '[anatomy] parts must be a plain object' };
    for (const k of PART_KEYS) {
      if (src.parts[k] !== undefined) {
        if (!isStrictFiniteNum(src.parts[k]) || src.parts[k] < 0 || src.parts[k] > 100) {
          return { ok: false, error: `[anatomy] invalid part value for "${k}"` };
        }
        next.parts[k] = src.parts[k];
      }
    }
  }

  if (src.conditions !== undefined) {
    if (!Array.isArray(src.conditions)) return { ok: false, error: '[anatomy] conditions must be an array' };
    const seen = new Set();
    for (const c of src.conditions) {
      if (!isPlainObj(c)) return { ok: false, error: '[anatomy] condition entry must be a plain object' };
      if (typeof c.id !== 'string' || !VALID_CONDITION_IDS.has(c.id)) {
        return { ok: false, error: '[anatomy] invalid condition id' };
      }
      if (c.part !== undefined && (typeof c.part !== 'string' || !PART_KEYS.includes(c.part))) {
        return { ok: false, error: '[anatomy] invalid condition part' };
      }
      if (c.severity !== undefined && (!isStrictFiniteNum(c.severity) || c.severity < 0 || c.severity > 100)) {
        return { ok: false, error: '[anatomy] invalid condition severity' };
      }
      if (c.timer !== undefined && (!isStrictFiniteNum(c.timer) || c.timer < 0)) {
        return { ok: false, error: '[anatomy] invalid condition timer' };
      }
      if (!seen.has(c.id)) {
        seen.add(c.id);
        next.conditions.push({
          id: c.id,
          part: c.part || 'torso',
          severity: c.severity ?? 30,
          timer: c.timer ?? 20,
        });
      }
    }
  }

  if (src.implants !== undefined) {
    if (!Array.isArray(src.implants)) return { ok: false, error: '[anatomy] implants must be an array' };
    const seen = new Set();
    for (const item of src.implants) {
      if (typeof item === 'string') {
        const bid = resolveBionicId(item);
        if (!bid) return { ok: false, error: '[anatomy] unknown bionic id' };
        if (!seen.has(bid)) {
          seen.add(bid);
          next.implants.push({ id: bid, active: false, cooldown: 0 });
        }
      } else if (isPlainObj(item)) {
        const bid = resolveBionicId(item.id);
        if (!bid) {
          return { ok: false, error: '[anatomy] invalid implant id' };
        }
        if (item.active !== undefined && typeof item.active !== 'boolean') {
          return { ok: false, error: '[anatomy] implant.active must be boolean' };
        }
        if (item.cooldown !== undefined && (!isStrictFiniteNum(item.cooldown) || item.cooldown < 0)) {
          return { ok: false, error: '[anatomy] invalid implant cooldown' };
        }
        if (!seen.has(bid)) {
          seen.add(bid);
          next.implants.push({ id: bid, active: !!item.active, cooldown: item.cooldown ?? 0 });
        }
      } else {
        return { ok: false, error: '[anatomy] invalid implant entry' };
      }
    }
  }

  if (src.mutations !== undefined) {
    if (!Array.isArray(src.mutations)) return { ok: false, error: '[anatomy] mutations must be an array' };
    const usedBranches = new Set();
    for (const mid of src.mutations) {
      if (typeof mid !== 'string' || !VALID_MUTATION_IDS.has(mid)) {
        return { ok: false, error: '[anatomy] invalid mutation id' };
      }
      const def = MUTATION_DEFS[mid];
      if (usedBranches.has(def.branch)) {
        return { ok: false, error: `[anatomy] mutually exclusive mutations in branch "${def.branch}"` };
      }
      if (!next.mutations.includes(mid) && next.mutations.length < MAX_MUTATIONS) {
        usedBranches.add(def.branch);
        next.mutations.push(mid);
      }
    }
  }

  if (src.heat !== undefined) {
    if (!isStrictFiniteNum(src.heat) || src.heat < 0 || src.heat > 100) {
      return { ok: false, error: '[anatomy] invalid heat' };
    }
    next.heat = src.heat;
  }

  next.maxEnergy = computeMaxEnergy(next);
  if (src.energy !== undefined) {
    if (!isStrictFiniteNum(src.energy) || src.energy < 0 || src.energy > 200) {
      return { ok: false, error: '[anatomy] invalid energy' };
    }
    next.energy = clamp(src.energy, 0, Math.max(next.maxEnergy, 0));
  }

  return { ok: true, data: next };
}

export function hydrateAnatomy(game, data) {
  if (!game || typeof game !== 'object') return createEmptyAnatomyState();
  const check = validateAnatomyPayload(data);
  if (!check.ok) {
    throw new TypeError(check.error);
  }
  const next = check.data;
  // Legacy v2.8/v2.9 migration: convert player.bleeding / player.infected if save had no anatomy section
  const isLegacyMissing = data === null || data === undefined || (isPlainObj(data) && !('parts' in data) && !('anatomy' in data));
  if (isLegacyMissing && game.player) {
    if ((game.player.bleeding || 0) > 0) upsertCondition(next, 'bleeding', 'torso', 30, game.player.bleeding);
    if ((game.player.infected || 0) > 0) upsertCondition(next, 'infection', 'torso', 40, game.player.infected);
  }
  game.anatomy = next;
  return next;
}

export function getAnatomySummary(game) {
  const st = ensureAnatomyState(game);
  const mods = getAnatomyModifiers(game);
  return {
    unlocked: !!game?.unlockedSystems?.includes?.('anatomy_med') || st.implants.length > 0 || st.mutations.length > 0 || st.conditions.length > 0,
    parts: PART_KEYS.map(k => ({ ...BODY_PARTS[k], value: Math.round(st.parts[k]) })),
    conditions: st.conditions.map(c => ({ ...c, def: CONDITION_DEFS[c.id] })),
    implants: st.implants.map(im => ({ ...im, def: BIONIC_DEFS[im.id] })),
    mutations: st.mutations.map(mid => ({ id: mid, def: MUTATION_DEFS[mid] })),
    heat: mods.heat,
    energy: mods.energy,
    maxEnergy: mods.maxEnergy,
    overheated: mods.overheated,
    modifiers: mods,
  };
}

// Blueprint standard lifecycle aliases
export const init = ensureAnatomyState;
export const tick = updateAnatomy;
export const serialize = serializeAnatomy;
export const validate = validateAnatomyPayload;
export const hydrate = hydrateAnatomy;
export const reset = resetAnatomyState;
