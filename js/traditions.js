// 《灵枢纪元：万象宗门》v2.9 支柱 IV —— 人间烟火，千年宗谱
// 空间记忆（锚定真实坐标与四大关隘）+ 五大宗门传世传统（反复抉择自然浮现，最多确立 3 条生效传统）
// 零外部依赖纯模拟模块，100% 兼容 Schema v4 存读档与跨槽净零复位。

export const MAX_SPATIAL_MEMORIES = 60;
export const MAX_ACTIVE_TRADITIONS = 3;
const MAX_CHRONICLE_CAP = 80;

const FORBIDDEN_KEYS = new Set(['__proto__', 'prototype', 'constructor']);

export const TRADITION_DEFS = Object.freeze({
  gui_deng_shi: Object.freeze({
    id: 'gui_deng_shi',
    name: '归灯誓',
    icon: '🏮',
    tagline: '关灯长明，迎民归谷',
    desc: '护民守关之誓：关隘防线门人士气 +25%，守关减伤 +12%，危难时优先迎纳流离难民入宗。',
    creed: '戒律：不得在关口无故紧闭关门弃民于外，以明灯引渡苍生。',
    triggerHint: '在四大关隘击退来敌，或于《南关一夜》选择死守渡口迎难民入谷后领悟。',
    effects: Object.freeze({
      passMoraleMult: 1.25,
      passDamageReduction: 0.12,
      refugeeWelcomeBonus: 1,
    }),
  }),
  tong_xue_meng: Object.freeze({
    id: 'tong_xue_meng',
    name: '同穴之盟',
    icon: '⛏️',
    tagline: '凿山成家，磐石同心',
    desc: '护矿凿山之盟：凿山采岩速度 +30%，身处山腹洞府（天然石顶庇护）内生命缓回 +2.4/秒、道心稳固。',
    creed: '戒律：珍惜山体灵脉，持续开凿与共建山腹洞府以固磐石盟誓。',
    triggerHint: '亲手开凿多处山岩掏出山腹洞厅，或在山腹洞府内兴建工坊与寝舍后领悟。',
    effects: Object.freeze({
      rockMineSpeedMult: 1.30,
      caveRegenPerSec: 2.4,
      caveSanityPerSec: 1.2,
    }),
  }),
  jing_shan_li: Object.freeze({
    id: 'jing_shan_li',
    name: '敬山礼',
    icon: '🏔️',
    tagline: '敬畏太古，灵脉生息',
    desc: '敬山安灵之礼：四大流域生态扰动 -35%，灵晶与灵石产出 +20%，更易安抚与缔约太古守护山灵。',
    creed: '戒律：忌滥伐与长期超频暴采，若镇杀太古山灵将暂时动摇敬山之威。',
    triggerHint: '和平安抚、缔约或迁引太古守护山灵，或以警世灵钟/静默共鸣护养山灵后领悟。',
    effects: Object.freeze({
      basinDisturbanceMult: 0.65,
      crystalYieldMult: 1.20,
      guardianPacifyBonus: 0.25,
    }),
  }),
  yi_jian_gui_zong: Object.freeze({
    id: 'yi_jian_gui_zong',
    name: '遗剑归宗',
    icon: '⚔️',
    tagline: '立碑铭勋，剑魂不灭',
    desc: '敬献英烈之仪：常驻门人与掌门全战力 +12%，英烈功德碑光环范围内暴击率 +6%。',
    creed: '戒律：常修英烈功德碑，谨记历次守关立功或壮烈殉宗之同门。',
    triggerHint: '修筑英烈功德碑、铭记同门功勋，或在阵亡遗物传承后领悟。',
    effects: Object.freeze({
      combatPowerMult: 1.12,
      steleCritBonus: 0.06,
    }),
  }),
  bai_jia_yan: Object.freeze({
    id: 'bai_jia_yan',
    name: '百家宴',
    icon: '🍲',
    tagline: '四时共庆，烟火长宁',
    desc: '岁时共庆之俗：同门友情与师徒增速 +25%，全宗门心情持续温和回复，岁时庆典收益提升 +20%。',
    creed: '戒律：岁时节庆与佳肴常供，厚待宗门上下不可苛刻。',
    triggerHint: '与同门结下深厚情谊、举办岁时节庆或多次围炉夜话共庆后领悟。',
    effects: Object.freeze({
      friendshipGainMult: 1.25,
      sectMoodRegenPerSec: 0.45,
      festivalBonusMult: 1.20,
    }),
  }),
});

const VALID_TRADITION_IDS = new Set(Object.keys(TRADITION_DEFS));
const VALID_PASS_IDS = new Set(['north', 'south', 'east', 'west']);
const GUARDIAN_TO_BASIN = Object.freeze({
  guardian_frost_stag: 'north',
  guardian_furnace_rhino: 'west',
  guardian_hundred_eye: 'east',
  guardian_spring_salamander: 'south',
});
const MAX_SETTLED_ENCOUNTERS = 240;

function isPlainObj(v) {
  return !!v && typeof v === 'object' && !Array.isArray(v) && Object.prototype.toString.call(v) === '[object Object]';
}

function isStrictFiniteNum(v) {
  return typeof v === 'number' && Number.isFinite(v);
}

function createEmptyState() {
  return {
    version: 1,
    memories: [],
    candidates: [],
    active: [],
    adoptedMeta: {},
    settledEncounterIds: [],
    counters: {
      rocksDug: 0,
      passesDefended: 0,
      guardiansPacified: 0,
      stelesBuilt: 0,
      feastsHeld: 0,
    },
    _nextMemSeq: 1,
  };
}

function appendChronicleLocal(game, category, text) {
  if (!game || !text) return;
  if (!Array.isArray(game.sectChronicle)) game.sectChronicle = [];
  const day = Math.max(1, Math.floor(Number(game.day) || 1));
  const year = Math.max(1, Math.floor(Number(game.year) || 1));
  game.sectChronicle.unshift({
    id: `trad_${year}_${day}_${Math.random().toString(36).slice(2, 7)}`,
    year,
    day,
    category: String(category || 'tradition'),
    text: String(text).slice(0, 180),
  });
  if (game.sectChronicle.length > MAX_CHRONICLE_CAP) {
    game.sectChronicle.length = MAX_CHRONICLE_CAP;
  }
}

function ensureSystemUnlocked(game, key) {
  if (!game || !key) return;
  if (!Array.isArray(game.unlockedSystems)) game.unlockedSystems = [];
  if (!game.unlockedSystems.includes(key)) {
    game.unlockedSystems.push(key);
  }
}

function sanitizeMemoryRecord(raw, fallbackSeq = 1, strict = false) {
  if (!isPlainObj(raw)) {
    if (strict) throw new TypeError('[traditions] Invalid memory record');
    return null;
  }
  const kind = typeof raw.kind === 'string' && raw.kind.trim() ? raw.kind.trim().slice(0, 40) : 'milestone';
  const label = typeof raw.label === 'string' && raw.label.trim() ? raw.label.trim().slice(0, 120) : '';
  if (!label) {
    if (strict) throw new TypeError('[traditions] Memory record missing valid label');
    return null;
  }

  if (strict && raw.location !== undefined && !isPlainObj(raw.location)) {
    throw new TypeError('[traditions] Invalid memory location');
  }
  const locRaw = isPlainObj(raw.location) ? raw.location : null;
  if (strict && locRaw) {
    if (locRaw.tx !== undefined && !isStrictFiniteNum(locRaw.tx)) throw new TypeError('[traditions] Invalid memory tx');
    if (locRaw.ty !== undefined && !isStrictFiniteNum(locRaw.ty)) throw new TypeError('[traditions] Invalid memory ty');
  }
  if (strict && raw.day !== undefined && !isStrictFiniteNum(raw.day)) throw new TypeError('[traditions] Invalid memory day');
  if (strict && raw.year !== undefined && !isStrictFiniteNum(raw.year)) throw new TypeError('[traditions] Invalid memory year');
  if (strict && raw.intensity !== undefined && !isStrictFiniteNum(raw.intensity)) throw new TypeError('[traditions] Invalid memory intensity');

  const tx = isStrictFiniteNum(locRaw?.tx) ? Math.floor(locRaw.tx) : (isStrictFiniteNum(raw.tx) ? Math.floor(raw.tx) : 44);
  const ty = isStrictFiniteNum(locRaw?.ty) ? Math.floor(locRaw.ty) : (isStrictFiniteNum(raw.ty) ? Math.floor(raw.ty) : 44);

  const witnessIds = Array.isArray(raw.witnessIds)
    ? Array.from(new Set(raw.witnessIds.filter(w => (typeof w === 'string' || isStrictFiniteNum(w)) && String(w).length > 0).map(w => String(w).slice(0, 48)))).slice(0, 8)
    : [];

  const passId = typeof raw.passId === 'string' && VALID_PASS_IDS.has(raw.passId) ? raw.passId : null;
  const day = Math.max(1, Math.floor(isStrictFiniteNum(raw.day) ? raw.day : 1));
  const year = Math.max(1, Math.floor(isStrictFiniteNum(raw.year) ? raw.year : 1));
  const intensity = Math.max(1, Math.min(100, Math.round(isStrictFiniteNum(raw.intensity) ? raw.intensity : 50)));
  const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim().slice(0, 64) : `mem_${year}_${day}_${fallbackSeq}`;
  const subjectId = (typeof raw.subjectId === 'string' || isStrictFiniteNum(raw.subjectId)) ? String(raw.subjectId).slice(0, 48) : 'sect';
  const subjectName = typeof raw.subjectName === 'string' && raw.subjectName.trim() ? raw.subjectName.trim().slice(0, 40) : '';
  const encounterId = typeof raw.encounterId === 'string' && raw.encounterId.trim() ? raw.encounterId.trim().slice(0, 80) : null;

  const out = {
    id,
    kind,
    subjectId,
    subjectName,
    witnessIds,
    location: { tx, ty },
    passId,
    day,
    year,
    intensity,
    label,
  };
  if (encounterId) out.encounterId = encounterId;
  return out;
}

export function ensureTraditionsState(game) {
  if (!game || typeof game !== 'object') return createEmptyState();
  const cur = game.sectTraditions;
  if (!isPlainObj(cur)) {
    game.sectTraditions = createEmptyState();
    return game.sectTraditions;
  }

  if (!Array.isArray(cur.memories)) cur.memories = [];
  if (!Array.isArray(cur.candidates)) cur.candidates = [];
  if (!Array.isArray(cur.active)) cur.active = [];
  if (!Array.isArray(cur.settledEncounterIds)) cur.settledEncounterIds = [];
  if (!isPlainObj(cur.adoptedMeta)) cur.adoptedMeta = {};
  if (!isPlainObj(cur.counters)) {
    cur.counters = { rocksDug: 0, passesDefended: 0, guardiansPacified: 0, stelesBuilt: 0, feastsHeld: 0 };
  }
  if (!isStrictFiniteNum(cur._nextMemSeq) || cur._nextMemSeq < 1) cur._nextMemSeq = cur.memories.length + 1;

  // 保证 active 严格在有效定义集合内且不超过上限 3
  const cleanActive = [];
  for (const tid of cur.active) {
    if (typeof tid === 'string' && VALID_TRADITION_IDS.has(tid) && !cleanActive.includes(tid)) {
      cleanActive.push(tid);
      if (cleanActive.length >= MAX_ACTIVE_TRADITIONS) break;
    }
  }
  cur.active = cleanActive;

  const cleanCandidates = [];
  for (const tid of cur.candidates) {
    if (typeof tid === 'string' && VALID_TRADITION_IDS.has(tid) && !cleanCandidates.includes(tid)) {
      cleanCandidates.push(tid);
    }
  }
  for (const tid of cur.active) {
    if (!cleanCandidates.includes(tid)) cleanCandidates.push(tid);
  }
  cur.candidates = cleanCandidates;
  return cur;
}

export function resetTraditionsState(game) {
  if (!game || typeof game !== 'object') return { ok: false };
  game.sectTraditions = createEmptyState();
  return { ok: true };
}

export function unlockTraditionCandidate(game, traditionId, reason = '') {
  if (!game || typeof traditionId !== 'string' || !VALID_TRADITION_IDS.has(traditionId)) {
    return { ok: false, reason: 'invalid_tradition' };
  }
  const st = ensureTraditionsState(game);
  const def = TRADITION_DEFS[traditionId];
  const already = st.candidates.includes(traditionId);
  if (!already) {
    st.candidates.push(traditionId);
    ensureSystemUnlocked(game, 'sect_traditions');
    const detail = reason ? `（${reason}）` : '';
    game.toast?.(`📜 宗门领悟新传世传统候选：【${def.name}】${detail}，可在门人卷轴确立！`, 'good');
    game.addLog?.(`📜 宗门气象凝聚，领悟传世传统候选【${def.name} · ${def.tagline}】${detail}`, 'gold');
    appendChronicleLocal(game, 'tradition', `领悟宗门传世传统候选【${def.name}】${detail}`);
  }
  return { ok: true, newlyUnlocked: !already, def, candidates: [...st.candidates] };
}

export function adoptTradition(game, traditionId, opts = {}) {
  if (!game || typeof traditionId !== 'string' || !VALID_TRADITION_IDS.has(traditionId)) {
    return { ok: false, reason: 'invalid_tradition' };
  }
  const st = ensureTraditionsState(game);
  const def = TRADITION_DEFS[traditionId];

  if (!opts.force && !st.candidates.includes(traditionId)) {
    return { ok: false, reason: 'not_unlocked', def };
  }
  if (!st.candidates.includes(traditionId)) {
    st.candidates.push(traditionId);
  }
  if (st.active.includes(traditionId)) {
    return { ok: true, alreadyActive: true, adopted: traditionId, active: [...st.active], def };
  }

  if (st.active.length >= MAX_ACTIVE_TRADITIONS) {
    const replaceId = typeof opts.replaceId === 'string' ? opts.replaceId : null;
    if (replaceId && st.active.includes(replaceId)) {
      st.active = st.active.filter(id => id !== replaceId);
    } else {
      return { ok: false, reason: 'max_active', max: MAX_ACTIVE_TRADITIONS, active: [...st.active], def };
    }
  }

  st.active.push(traditionId);
  st.adoptedMeta[traditionId] = {
    adoptedDay: Math.max(1, Math.floor(Number(game.day) || 1)),
    adoptedYear: Math.max(1, Math.floor(Number(game.year) || 1)),
    violations: 0,
  };
  ensureSystemUnlocked(game, 'sect_traditions');
  game.audio?.play?.('gong');
  game.toast?.(`📜 宗门确立传世传统【${def.name}】：${def.tagline}！`, 'good');
  game.addLog?.(`📜 千年宗谱立典：正式确立【${def.name}】为本宗传世传统——${def.desc}`, 'gold');
  appendChronicleLocal(game, 'tradition', `立典确立宗门传世传统【${def.name} · ${def.tagline}】`);
  return { ok: true, adopted: traditionId, active: [...st.active], def };
}

export function revokeTradition(game, traditionId) {
  if (!game || typeof traditionId !== 'string' || !VALID_TRADITION_IDS.has(traditionId)) {
    return { ok: false, reason: 'invalid_tradition' };
  }
  const st = ensureTraditionsState(game);
  const idx = st.active.indexOf(traditionId);
  if (idx === -1) return { ok: false, reason: 'not_active', active: [...st.active] };
  st.active.splice(idx, 1);
  return { ok: true, revoked: traditionId, active: [...st.active] };
}

export function recordSpatialMemory(game, payload) {
  if (!game || !payload || typeof payload !== 'object') return null;
  const st = ensureTraditionsState(game);
  const day = Math.max(1, Math.floor(isStrictFiniteNum(payload.day) ? payload.day : (isStrictFiniteNum(game.day) ? game.day : 1)));
  const year = Math.max(1, Math.floor(isStrictFiniteNum(payload.year) ? payload.year : (isStrictFiniteNum(game.year) ? game.year : 1)));

  const seq = st._nextMemSeq++;
  const rec = sanitizeMemoryRecord({ ...payload, day, year }, seq, false);
  if (!rec) return null;

  // P1-17：优先按 encounterId 与山灵标准流域键严格去重（同一次山灵化解/攻关战役严格只记 1 条记忆、只计 +1 计数！）
  const isGuardianPeaceful = rec.kind === 'guardian_pact' || rec.kind === 'guardian_appease' || rec.kind === 'guardian_guide';
  const isGuardianSlay = rec.kind === 'guardian_slay';
  const canonicalBasin = rec.passId || GUARDIAN_TO_BASIN[rec.subjectId] || null;
  const guardianCanonicalKey = (isGuardianPeaceful || isGuardianSlay)
    ? `guardian_${isGuardianPeaceful ? 'peace' : 'slay'}_${canonicalBasin || rec.subjectId}_${rec.day}`
    : null;
  const effectiveEncId = rec.encounterId || guardianCanonicalKey || null;
  const dedupKeys = [];
  if (effectiveEncId) dedupKeys.push(effectiveEncId);
  if (guardianCanonicalKey && canonicalBasin && !dedupKeys.includes(guardianCanonicalKey)) {
    dedupKeys.push(guardianCanonicalKey);
  }
  if (effectiveEncId) {
    rec.encounterId = effectiveEncId;
    const existingByEnc = st.memories.find(m => m && (
      (m.encounterId && dedupKeys.includes(m.encounterId))
      || (guardianCanonicalKey && canonicalBasin && (
        (isGuardianPeaceful && (m.kind === 'guardian_pact' || m.kind === 'guardian_appease' || m.kind === 'guardian_guide'))
        || (isGuardianSlay && m.kind === 'guardian_slay')
      ) && m.day === rec.day && (m.passId === canonicalBasin || GUARDIAN_TO_BASIN[m.subjectId] === canonicalBasin))
    ));
    if (existingByEnc || dedupKeys.some(k => st.settledEncounterIds.includes(k))) {
      if (existingByEnc && rec.intensity > existingByEnc.intensity) existingByEnc.intensity = rec.intensity;
      return existingByEnc || null;
    }
  }

  // 同日同坐标同类型同主体去重，避免高频刷屏挤占 60 条记忆配额
  const dup = st.memories.find(m =>
    m.kind === rec.kind &&
    m.subjectId === rec.subjectId &&
    m.day === rec.day &&
    m.location.tx === rec.location.tx &&
    m.location.ty === rec.location.ty
  );
  if (dup) {
    if (rec.intensity > dup.intensity) dup.intensity = rec.intensity;
    return dup;
  }

  for (const dk of dedupKeys) {
    if (!st.settledEncounterIds.includes(dk)) {
      st.settledEncounterIds.push(dk);
    }
  }
  if (st.settledEncounterIds.length > MAX_SETTLED_ENCOUNTERS) {
    st.settledEncounterIds.splice(0, st.settledEncounterIds.length - MAX_SETTLED_ENCOUNTERS);
  }

  st.memories.unshift(rec);
  // 超出 60 条上限时：优先淘汰末尾低强度旧记忆，保护高强度史诗时刻（如《南关一夜》）！
  while (st.memories.length > MAX_SPATIAL_MEMORIES) {
    let dropIdx = st.memories.length - 1;
    let lowestScore = Infinity;
    for (let i = Math.floor(MAX_SPATIAL_MEMORIES * 0.5); i < st.memories.length; i++) {
      const m = st.memories[i];
      const score = (m.intensity || 50) - (i * 0.5);
      if (score < lowestScore) {
        lowestScore = score;
        dropIdx = i;
      }
    }
    st.memories.splice(dropIdx, 1);
  }

  // 根据宗门行为自然浮现对应传世传统候选（兼容 pass_defense 与 pass_victory！）
  const c = st.counters;
  if (rec.kind === 'carve_hall' || rec.kind === 'spring_discovery') {
    c.rocksDug = (c.rocksDug || 0) + 1;
    if (c.rocksDug >= 3) unlockTraditionCandidate(game, 'tong_xue_meng', '凿山成厅');
  } else if (rec.kind === 'pass_defense' || rec.kind === 'pass_victory' || rec.kind === 'refugee_shelter') {
    c.passesDefended = (c.passesDefended || 0) + 1;
    unlockTraditionCandidate(game, 'gui_deng_shi', '护民守关');
  } else if (isGuardianPeaceful) {
    c.guardiansPacified = (c.guardiansPacified || 0) + 1;
    unlockTraditionCandidate(game, 'jing_shan_li', '以礼安灵');
  } else if (rec.kind === 'memorial_stele' || rec.kind === 'fallen_hero') {
    c.stelesBuilt = (c.stelesBuilt || 0) + 1;
    unlockTraditionCandidate(game, 'yi_jian_gui_zong', '立碑铭勋');
  } else if (rec.kind === 'feast' || rec.kind === 'campfire_bond' || rec.kind === 'festival') {
    c.feastsHeld = (c.feastsHeld || 0) + 1;
    if (c.feastsHeld >= 2) unlockTraditionCandidate(game, 'bai_jia_yan', '四时共庆');
  }

  if (rec.intensity >= 75) {
    appendChronicleLocal(game, 'memory', rec.label);
  }
  return rec;
}

export function getSpatialMemoriesNear(game, tx, ty, radiusTiles = 8) {
  const st = game?.sectTraditions;
  if (!st || !Array.isArray(st.memories) || st.memories.length === 0) return [];
  const r2 = radiusTiles * radiusTiles;
  return st.memories.filter(m => {
    if (!m?.location) return false;
    const dx = m.location.tx - tx;
    const dy = m.location.ty - ty;
    return (dx * dx + dy * dy) <= r2;
  });
}

export function getTraditionModifiers(game) {
  const active = Array.isArray(game?.sectTraditions?.active) ? game.sectTraditions.active : [];
  const mods = {
    activeIds: [],
    passMoraleMult: 1.0,
    passDamageReduction: 0,
    refugeeWelcomeBonus: 0,
    rockMineSpeedMult: 1.0,
    caveRegenPerSec: 0,
    caveSanityPerSec: 0,
    basinDisturbanceMult: 1.0,
    crystalYieldMult: 1.0,
    guardianPacifyBonus: 0,
    combatPowerMult: 1.0,
    steleCritBonus: 0,
    friendshipGainMult: 1.0,
    sectMoodRegenPerSec: 0,
    festivalBonusMult: 1.0,
  };

  for (const id of active) {
    const def = TRADITION_DEFS[id];
    if (!def || mods.activeIds.includes(id)) continue;
    mods.activeIds.push(id);
    const e = def.effects;
    if (e.passMoraleMult) mods.passMoraleMult *= e.passMoraleMult;
    if (e.passDamageReduction) mods.passDamageReduction = Math.min(0.45, mods.passDamageReduction + e.passDamageReduction);
    if (e.refugeeWelcomeBonus) mods.refugeeWelcomeBonus += e.refugeeWelcomeBonus;
    if (e.rockMineSpeedMult) mods.rockMineSpeedMult *= e.rockMineSpeedMult;
    if (e.caveRegenPerSec) mods.caveRegenPerSec += e.caveRegenPerSec;
    if (e.caveSanityPerSec) mods.caveSanityPerSec += e.caveSanityPerSec;
    if (e.basinDisturbanceMult) mods.basinDisturbanceMult *= e.basinDisturbanceMult;
    if (e.crystalYieldMult) mods.crystalYieldMult *= e.crystalYieldMult;
    if (e.guardianPacifyBonus) mods.guardianPacifyBonus += e.guardianPacifyBonus;
    if (e.combatPowerMult) mods.combatPowerMult *= e.combatPowerMult;
    if (e.steleCritBonus) mods.steleCritBonus += e.steleCritBonus;
    if (e.friendshipGainMult) mods.friendshipGainMult *= e.friendshipGainMult;
    if (e.sectMoodRegenPerSec) mods.sectMoodRegenPerSec += e.sectMoodRegenPerSec;
    if (e.festivalBonusMult) mods.festivalBonusMult *= e.festivalBonusMult;
  }

  return mods;
}

export function serializeTraditions(game) {
  const st = ensureTraditionsState(game);
  const adoptedMeta = {};
  for (const tid of st.active) {
    if (FORBIDDEN_KEYS.has(tid) || !VALID_TRADITION_IDS.has(tid)) continue;
    const m = st.adoptedMeta?.[tid];
    adoptedMeta[tid] = {
      adoptedDay: Math.max(1, Math.floor(isStrictFiniteNum(m?.adoptedDay) ? m.adoptedDay : 1)),
      adoptedYear: Math.max(1, Math.floor(isStrictFiniteNum(m?.adoptedYear) ? m.adoptedYear : 1)),
      violations: Math.max(0, Math.floor(isStrictFiniteNum(m?.violations) ? m.violations : 0)),
    };
  }
  const c = st.counters || {};
  return {
    version: 1,
    memories: st.memories.slice(0, MAX_SPATIAL_MEMORIES).map((m, idx) => sanitizeMemoryRecord(m, idx + 1, false)).filter(Boolean),
    candidates: st.candidates.filter(id => VALID_TRADITION_IDS.has(id)),
    active: st.active.filter(id => VALID_TRADITION_IDS.has(id)).slice(0, MAX_ACTIVE_TRADITIONS),
    adoptedMeta,
    settledEncounterIds: (Array.isArray(st.settledEncounterIds) ? st.settledEncounterIds : [])
      .filter(s => typeof s === 'string' && s.length > 0 && s.length <= 80)
      .slice(-MAX_SETTLED_ENCOUNTERS),
    counters: {
      rocksDug: Math.max(0, Math.floor(isStrictFiniteNum(c.rocksDug) ? c.rocksDug : 0)),
      passesDefended: Math.max(0, Math.floor(isStrictFiniteNum(c.passesDefended) ? c.passesDefended : 0)),
      guardiansPacified: Math.max(0, Math.floor(isStrictFiniteNum(c.guardiansPacified) ? c.guardiansPacified : 0)),
      stelesBuilt: Math.max(0, Math.floor(isStrictFiniteNum(c.stelesBuilt) ? c.stelesBuilt : 0)),
      feastsHeld: Math.max(0, Math.floor(isStrictFiniteNum(c.feastsHeld) ? c.feastsHeld : 0)),
    },
    _nextMemSeq: Math.max(1, Math.floor(isStrictFiniteNum(st._nextMemSeq) ? st._nextMemSeq : (st.memories.length + 1))),
  };
}

export function hydrateTraditions(game, data) {
  if (!game || typeof game !== 'object') return createEmptyState();
  // P0-01：先独立构造并严格校验候选态（严拒 {toString:0}/非有限数/非数组等畸形字段），通过后再原子提交防破坏活态！
  if (data === null || data === undefined) {
    resetTraditionsState(game);
    return game.sectTraditions;
  }
  if (!isPlainObj(data)) {
    throw new TypeError('[traditions] Invalid traditions container');
  }

  let src = null;
  if (Object.prototype.hasOwnProperty.call(data, 'traditions')) {
    if (data.traditions === null || data.traditions === undefined) {
      resetTraditionsState(game);
      return game.sectTraditions;
    }
    if (!isPlainObj(data.traditions)) throw new TypeError('[traditions] Invalid traditions section');
    src = data.traditions;
  } else if (Object.prototype.hasOwnProperty.call(data, 'sectTraditions')) {
    if (data.sectTraditions === null || data.sectTraditions === undefined) {
      resetTraditionsState(game);
      return game.sectTraditions;
    }
    if (!isPlainObj(data.sectTraditions)) throw new TypeError('[traditions] Invalid sectTraditions section');
    src = data.sectTraditions;
  } else if (
    'memories' in data || 'active' in data || 'candidates' in data || 'counters' in data
    || 'adoptedMeta' in data || 'settledEncounterIds' in data || '_nextMemSeq' in data || 'version' in data
  ) {
    src = data;
  } else {
    resetTraditionsState(game);
    return game.sectTraditions;
  }

  if (src.version !== undefined && (!isStrictFiniteNum(src.version) || src.version < 1)) {
    throw new TypeError('[traditions] Invalid traditions version');
  }

  const next = createEmptyState();

  if (src.memories !== undefined) {
    if (!Array.isArray(src.memories)) throw new TypeError('[traditions] memories must be an array');
    for (let i = 0; i < src.memories.length && next.memories.length < MAX_SPATIAL_MEMORIES; i++) {
      const m = sanitizeMemoryRecord(src.memories[i], i + 1, true);
      if (m) next.memories.push(m);
    }
  }

  if (src.candidates !== undefined) {
    if (!Array.isArray(src.candidates)) throw new TypeError('[traditions] candidates must be an array');
    for (const tid of src.candidates) {
      if (typeof tid !== 'string') throw new TypeError('[traditions] candidate id must be a string');
      if (VALID_TRADITION_IDS.has(tid) && !next.candidates.includes(tid)) {
        next.candidates.push(tid);
      }
    }
  }

  if (src.active !== undefined) {
    if (!Array.isArray(src.active)) throw new TypeError('[traditions] active must be an array');
    for (const tid of src.active) {
      if (typeof tid !== 'string') throw new TypeError('[traditions] active tradition id must be a string');
      if (VALID_TRADITION_IDS.has(tid) && !next.active.includes(tid) && next.active.length < MAX_ACTIVE_TRADITIONS) {
        next.active.push(tid);
        if (!next.candidates.includes(tid)) next.candidates.push(tid);
      }
    }
  }

  if (src.adoptedMeta !== undefined) {
    if (!isPlainObj(src.adoptedMeta)) throw new TypeError('[traditions] adoptedMeta must be a plain object');
    for (const [tid, m] of Object.entries(src.adoptedMeta)) {
      if (FORBIDDEN_KEYS.has(tid)) continue;
      if (!isPlainObj(m)) throw new TypeError('[traditions] adoptedMeta entry must be a plain object');
      if (m.adoptedDay !== undefined && !isStrictFiniteNum(m.adoptedDay)) throw new TypeError('[traditions] Invalid adoptedDay');
      if (m.adoptedYear !== undefined && !isStrictFiniteNum(m.adoptedYear)) throw new TypeError('[traditions] Invalid adoptedYear');
      if (m.violations !== undefined && !isStrictFiniteNum(m.violations)) throw new TypeError('[traditions] Invalid violations');
      if (next.active.includes(tid)) {
        next.adoptedMeta[tid] = {
          adoptedDay: Math.max(1, Math.floor(isStrictFiniteNum(m.adoptedDay) ? m.adoptedDay : 1)),
          adoptedYear: Math.max(1, Math.floor(isStrictFiniteNum(m.adoptedYear) ? m.adoptedYear : 1)),
          violations: Math.max(0, Math.floor(isStrictFiniteNum(m.violations) ? m.violations : 0)),
        };
      }
    }
  }

  if (src.settledEncounterIds !== undefined) {
    if (!Array.isArray(src.settledEncounterIds)) throw new TypeError('[traditions] settledEncounterIds must be an array');
    for (const eid of src.settledEncounterIds) {
      if (typeof eid !== 'string') throw new TypeError('[traditions] encounterId must be a string');
      if (eid.length > 0 && eid.length <= 80 && !next.settledEncounterIds.includes(eid)) {
        next.settledEncounterIds.push(eid);
      }
    }
    if (next.settledEncounterIds.length > MAX_SETTLED_ENCOUNTERS) {
      next.settledEncounterIds = next.settledEncounterIds.slice(-MAX_SETTLED_ENCOUNTERS);
    }
  }
  for (const m of next.memories) {
    if (m.encounterId && !next.settledEncounterIds.includes(m.encounterId)) {
      next.settledEncounterIds.push(m.encounterId);
    }
  }

  if (src.counters !== undefined) {
    if (!isPlainObj(src.counters)) throw new TypeError('[traditions] counters must be a plain object');
    for (const ck of ['rocksDug', 'passesDefended', 'guardiansPacified', 'stelesBuilt', 'feastsHeld']) {
      const val = src.counters[ck];
      if (val !== undefined) {
        if (!isStrictFiniteNum(val) || val < 0) throw new TypeError(`[traditions] Invalid counter "${ck}"`);
        next.counters[ck] = Math.floor(val);
      }
    }
  }

  if (src._nextMemSeq !== undefined) {
    if (!isStrictFiniteNum(src._nextMemSeq) || src._nextMemSeq < 1) {
      throw new TypeError('[traditions] Invalid _nextMemSeq');
    }
    next._nextMemSeq = Math.max(next.memories.length + 1, Math.floor(src._nextMemSeq));
  } else {
    next._nextMemSeq = next.memories.length + 1;
  }

  game.sectTraditions = next;
  return next;
}
