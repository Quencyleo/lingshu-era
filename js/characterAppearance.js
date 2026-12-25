// 《灵枢纪元》v6.0.0 Milestone 2A —— 千人千面模块化人物外观与地图纸娃娃引擎
// 基于确定性外观基因（体型×脸型×肤色×发型×发色×眉形×眼型×瞳色×面纹胡须×衣袍甲胄）
// 排列组合超百亿种不重复面容与身形，1:1 同步驱动：
//   1) 56×72 高清 2x 像素密度大地图动态实体小人（含双帧迈步与手持兵刃）
//   2) 96×96 高清半身像素立绘头像（供初创掷骰卡、门人面板、检视器与城镇 NPC 共用）
// 全离屏 Canvas LRU 缓存，60 FPS 渲染 O(1) 零每帧内存分配！

import * as CoreRegistry from './coreRegistry.js';

function hash32(str) {
  let h = 2166136261 >>> 0;
  const s = String(str || 'lingshu');
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

function mulberry32(seed) {
  let a = (seed >>> 0) || 1;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hexToRgb(hex) {
  const h = String(hex || '#888888').replace('#', '');
  const full = h.length === 3 ? h.split('').map(c => c + c).join('') : h;
  return [
    parseInt(full.slice(0, 2), 16) || 0,
    parseInt(full.slice(2, 4), 16) || 0,
    parseInt(full.slice(4, 6), 16) || 0,
  ];
}

function mixHex(a, b, t) {
  const A = hexToRgb(a);
  const B = hexToRgb(b);
  const clamp = v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0');
  return `#${clamp(A[0] + (B[0] - A[0]) * t)}${clamp(A[1] + (B[1] - A[1]) * t)}${clamp(A[2] + (B[2] - A[2]) * t)}`;
}

function makeRamp(base) {
  return {
    hi: mixHex(base, '#fff7e6', 0.36),
    lt: mixHex(base, '#fff2d8', 0.16),
    base,
    sh: mixHex(base, '#1b162e', 0.28),
    dk: mixHex(base, '#0f0c1d', 0.54),
    out: mixHex(base, '#08070f', 0.78),
  };
}

// =========================================================================
// 模块化外观词库（5体型 × 6脸型 × 7肤色 × 24发型 × 14发色 × 10眉 × 12眼 × 8瞳 × 14面饰 × 18服饰）
// =========================================================================
export const BODY_TYPES = Object.freeze([
  { id: 'slim',       name: '清癯修长', shoulderW: 13, torsoW: 11, heightOff: -1, sleeveW: 4 },
  { id: 'balanced',   name: '匀称轩昂', shoulderW: 15, torsoW: 13, heightOff: 0,  sleeveW: 4 },
  { id: 'burly',      name: '魁梧体修', shoulderW: 18, torsoW: 16, heightOff: 0,  sleeveW: 5 },
  { id: 'petite',     name: '灵巧轻盈', shoulderW: 12, torsoW: 10, heightOff: 2,  sleeveW: 4 },
  { id: 'grand_robe', name: '宽袍大袖', shoulderW: 16, torsoW: 15, heightOff: 0,  sleeveW: 7 },
]);

export const FACE_SHAPES = Object.freeze([
  { id: 'oval',   name: '鹅蛋清颜', w: 12, jawW: 9,  chinH: 2 },
  { id: 'square', name: '方毅国字', w: 13, jawW: 12, chinH: 2 },
  { id: 'sharp',  name: '剑削瓜子', w: 12, jawW: 7,  chinH: 3 },
  { id: 'round',  name: '圆润福相', w: 13, jawW: 11, chinH: 1 },
  { id: 'gaunt',  name: '清瘦高颧', w: 11, jawW: 8,  chinH: 3 },
  { id: 'broad',  name: '宽额虎颌', w: 14, jawW: 12, chinH: 2 },
]);

export const SKIN_TONES = Object.freeze([
  { id: 'jade',    name: '凝脂白玉', hex: '#fae3d0' },
  { id: 'ivory',   name: '温润象牙', hex: '#f3cdb0' },
  { id: 'peach',   name: '春桃暖肤', hex: '#ebb995' },
  { id: 'wheat',   name: '暖阳麦色', hex: '#d99e73' },
  { id: 'bronze',  name: '古铜悍肤', hex: '#be8055' },
  { id: 'copper',  name: '赤铜烈肤', hex: '#9e633f' },
  { id: 'moonlit', name: '冷月清辉', hex: '#e9e1d8' },
]);

export const HAIR_STYLES = Object.freeze([
  { id: 'sword_crown',    name: '剑冠高束', topBun: 'crown',    backLen: 1, bangs: 'parted' },
  { id: 'twin_buns',      name: '双丫仙髻', topBun: 'twin',     backLen: 1, bangs: 'full' },
  { id: 'high_ponytail',  name: '飒爽高马尾', topBun: 'pony',   backLen: 3, bangs: 'swept' },
  { id: 'long_flowing',   name: '披肩长发', topBun: 'none',     backLen: 4, bangs: 'parted' },
  { id: 'jade_hairpin',   name: '半挽玉簪', topBun: 'pin',      backLen: 3, bangs: 'wispy' },
  { id: 'side_braid',     name: '侧编长辫', topBun: 'none',     backLen: 3, bangs: 'side_R' },
  { id: 'scholar_cap',    name: '宋韵儒巾', topBun: 'cap',      backLen: 1, bangs: 'none' },
  { id: 'monk_headband',  name: '苦行戒箍', topBun: 'band',     backLen: 0, bangs: 'none' },
  { id: 'wild_martial',   name: '狂放怒发', topBun: 'spiky',    backLen: 2, bangs: 'jagged' },
  { id: 'asym_short',     name: '斜锋短发', topBun: 'none',     backLen: 0, bangs: 'side_L' },
  { id: 'twin_tails',     name: '双垂云辫', topBun: 'twin_low', backLen: 4, bangs: 'full' },
  { id: 'sage_topbun',    name: '道骨仙髻', topBun: 'tao_bun',  backLen: 2, bangs: 'none' },
  { id: 'bamboo_hat',     name: '江湖斗笠', topBun: 'hat_cone', backLen: 2, bangs: 'swept' },
  { id: 'iron_helm',      name: '红缨铁盔', topBun: 'helm',     backLen: 1, bangs: 'none' },
  { id: 'cyber_braid',    name: '灵枢战辫', topBun: 'visor',    backLen: 3, bangs: 'swept' },
  { id: 'cloud_updo',     name: '流云飞仙髻', topBun: 'cloud',  backLen: 2, bangs: 'parted' },
  { id: 'cropped_neat',   name: '利落寸发', topBun: 'short',    backLen: 0, bangs: 'short' },
  { id: 'fluffy_wave',    name: '蓬松卷发', topBun: 'fluff',    backLen: 2, bangs: 'full' },
  { id: 'ribbon_pony',    name: '绛带束发', topBun: 'ribbon',   backLen: 3, bangs: 'wispy' },
  { id: 'dragon_circlet', name: '金纹额环', topBun: 'circlet',  backLen: 3, bangs: 'parted' },
  { id: 'ronin_bun',      name: '侠客半髻', topBun: 'pony',     backLen: 1, bangs: 'jagged' },
  { id: 'noble_coronet',  name: '紫金玉冠', topBun: 'coronet',  backLen: 2, bangs: 'none' },
  { id: 'herbal_kerchief',name: '采药青巾', topBun: 'kerchief', backLen: 1, bangs: 'wispy' },
  { id: 'frost_braids',   name: '北境编发', topBun: 'circlet',  backLen: 4, bangs: 'side_L' },
]);

export const HAIR_COLORS = Object.freeze([
  { id: 'ink',      name: '墨玉黑', hex: '#1e2029' },
  { id: 'raven',    name: '鸦羽青黑', hex: '#1f2b3e' },
  { id: 'chestnut', name: '深栗褐', hex: '#4f321d' },
  { id: 'auburn',   name: '赤檀棕', hex: '#7c3622' },
  { id: 'walnut',   name: '胡桃暖棕', hex: '#68472c' },
  { id: 'silver',   name: '霜华银', hex: '#cbd5e1' },
  { id: 'snow',     name: '鹤发雪白', hex: '#f1f5f9' },
  { id: 'indigo',   name: '夜阑靛', hex: '#2e3266' },
  { id: 'celadon',  name: '松烟墨绿', hex: '#1d4d48' },
  { id: 'cinnabar', name: '朱砂绛红', hex: '#8f2424' },
  { id: 'flax',     name: '秋麦金', hex: '#b58428' },
  { id: 'plum',     name: '紫檀烟', hex: '#4c245e' },
  { id: 'frost',    name: '寒泉冰蓝', hex: '#25667a' },
  { id: 'ash',      name: '苍灰尘', hex: '#64748b' },
]);

export const EYEBROW_STYLES = Object.freeze([
  { id: 'sword',   name: '斜飞剑眉', tilt: -1, thick: 2 },
  { id: 'willow',  name: '柳叶弯眉', tilt: 0,  thick: 1 },
  { id: 'heroic',  name: '浓墨虎眉', tilt: -1, thick: 2 },
  { id: 'stern',   name: '威严蹙眉', tilt: -2, thick: 2 },
  { id: 'dot',     name: '远山点黛', tilt: 0,  thick: 1 },
  { id: 'arched',  name: '桀骜挑眉', tilt: 1,  thick: 1 },
  { id: 'calm',    name: '平直静眉', tilt: 0,  thick: 1 },
  { id: 'elder',   name: '长寿垂眉', tilt: 1,  thick: 2 },
  { id: 'scarred', name: '断眉战痕', tilt: -1, thick: 2 },
  { id: 'flame',   name: '赤焰昂眉', tilt: -2, thick: 1 },
]);

export const EYE_STYLES = Object.freeze([
  { id: 'star',     name: '朗星明眸', h: 3, slant: 0 },
  { id: 'phoenix',  name: '狭长丹凤', h: 2, slant: -1 },
  { id: 'martial',  name: '锐利鹰眸', h: 2, slant: -1 },
  { id: 'gentle',   name: '温润杏眼', h: 3, slant: 1 },
  { id: 'innocent', name: '澄澈圆眸', h: 4, slant: 0 },
  { id: 'fierce',   name: '怒目金刚', h: 3, slant: -1 },
  { id: 'calm',     name: '半阖禅眸', h: 2, slant: 0 },
  { id: 'spirit',   name: '灵瞳重华', h: 3, slant: 0, glow: true },
  { id: 'zen',      name: '闭目养神', h: 1, slant: 0 },
  { id: 'monocle',  name: '天工单镜', h: 3, slant: 0, monocle: true },
  { id: 'crescent', name: '笑意弯眸', h: 2, slant: 1 },
  { id: 'deep',     name: '深邃寒星', h: 3, slant: 0 },
]);

export const EYE_COLORS = Object.freeze([
  { id: 'obsidian', name: '漆黑点墨', hex: '#18181b' },
  { id: 'amber',    name: '琥珀流金', hex: '#b45309' },
  { id: 'jade',     name: '清透碧玉', hex: '#0d9488' },
  { id: 'azure',    name: '沧海湛蓝', hex: '#0284c7' },
  { id: 'hazel',    name: '茶褐温润', hex: '#573b26' },
  { id: 'violet',   name: '紫微星芒', hex: '#7c3aed' },
  { id: 'crimson',  name: '赤瞳煞火', hex: '#dc2626' },
  { id: 'silver',   name: '太阴银瞳', hex: '#94a3b8' },
]);

export const FACIAL_FEATURES = Object.freeze([
  { id: 'none',          name: '清净无瑕' },
  { id: 'cinnabar_dot',  name: '眉心朱砂钿' },
  { id: 'cheek_scar',    name: '左颊刀疤' },
  { id: 'tear_mole',     name: '眼角泪痣' },
  { id: 'goatee',        name: '儒雅山羊胡' },
  { id: 'full_beard',    name: '虬髯短须' },
  { id: 'sage_whiskers', name: '三缕长髯' },
  { id: 'eyepatch',      name: '独眼玄罩' },
  { id: 'round_glasses', name: '铜框圆镜' },
  { id: 'jade_earrings', name: '青玉耳坠' },
  { id: 'veil',          name: '轻纱面巾' },
  { id: 'war_paint',     name: '战纹赤印' },
  { id: 'cyber_line',    name: '灵纹回路' },
  { id: 'stubble',       name: '沧桑青茬' },
]);

export const OUTFIT_STYLES = Object.freeze([
  { id: 'celadon_hanfu',  name: '宋韵青绿道袍', primary: '#3d6b66', trim: '#d6c5a3', armor: false },
  { id: 'sword_white',    name: '太白剑宗劲装', primary: '#dfe6ed', trim: '#38bdf8', armor: false },
  { id: 'alchemy_red',    name: '丹鼎朱砂长衫', primary: '#8c2d2d', trim: '#e9c46a', armor: false },
  { id: 'iron_lamellar',  name: '玄铁重装札甲', primary: '#374151', trim: '#d97706', armor: true },
  { id: 'guard_brig',     name: '巡城精铁棉甲', primary: '#1e3a5f', trim: '#cbd5e1', armor: true },
  { id: 'merchant_gold',  name: '万商锦绣团袍', primary: '#78350f', trim: '#fbbf24', armor: false },
  { id: 'farmer_linen',   name: '农桑麻布短褐', primary: '#6b5b45', trim: '#a3b18a', armor: false },
  { id: 'smith_apron',    name: '铸剑重皮围裙', primary: '#4a3222', trim: '#f97316', armor: false },
  { id: 'frost_fur',      name: '北境白狼雪裘', primary: '#475569', trim: '#f1f5f9', armor: false },
  { id: 'scholar_gown',   name: '天工书院儒衫', primary: '#2c4c64', trim: '#e2e8f0', armor: false },
  { id: 'noble_purple',   name: '紫金云纹华服', primary: '#4c1d95', trim: '#facc15', armor: false },
  { id: 'night_garb',     name: '幽影夜行劲衣', primary: '#18181b', trim: '#dc2626', armor: false },
  { id: 'cyber_vest',     name: '符文战术胸甲', primary: '#1e293b', trim: '#2dd4bf', armor: true },
  { id: 'healer_jade',    name: '悬壶百草青衫', primary: '#2d6a4f', trim: '#d8f3dc', armor: false },
  { id: 'harbor_coat',    name: '沧海仙港风衣', primary: '#1d3557', trim: '#e9c46a', armor: false },
  { id: 'monk_ochre',     name: '禅武明黄僧衣', primary: '#b45309', trim: '#78350f', armor: false },
  { id: 'desert_wrap',    name: '赤漠流沙披风', primary: '#9a5b25', trim: '#fde68a', armor: false },
  { id: 'crimson_armor',  name: '镇岳赤金战铠', primary: '#7f1d1d', trim: '#facc15', armor: true },
]);

const FEMALE_HINT_RE = /[秋月瑶雪晴霜岚烟柔婉清吟兰薇芷嫣瑜璇芸菱荷露琴仙妹娘姐妃]/;

export function generateAppearanceFromSeed(seedNum, hints = {}) {
  const rng = mulberry32(seedNum >>> 0);
  const name = String(hints.name || '');
  const role = String(hints.role || '');
  const isFemale = hints.gender === 'F' || (!hints.gender && FEMALE_HINT_RE.test(name));
  const age = Number(hints.age) || (18 + Math.floor(rng() * 38));

  // 按角色定位与性别倾向挑选自然又富有辨识度的特征，同时保留极大随机组合空间
  let bodyIdx = Math.floor(rng() * BODY_TYPES.length);
  if (role === 'soldier' && rng() < 0.45) bodyIdx = 2; // burly
  else if (isFemale && bodyIdx === 2 && rng() < 0.75) bodyIdx = rng() < 0.5 ? 0 : 3;

  const faceIdx = Math.floor(rng() * FACE_SHAPES.length);
  const skinIdx = Math.floor(rng() * SKIN_TONES.length);

  let hairIdx = Math.floor(rng() * HAIR_STYLES.length);
  if (role === 'soldier' && rng() < 0.28) hairIdx = 13; // iron_helm
  else if (!isFemale && (hairIdx === 1 || hairIdx === 10 || hairIdx === 15) && rng() < 0.8) {
    hairIdx = [0, 2, 6, 8, 11, 12, 16, 20][Math.floor(rng() * 8)];
  }

  let hairColIdx = age >= 58 && rng() < 0.75
    ? (rng() < 0.5 ? 5 : 6) // 银发/白发长者
    : (rng() < 0.58 ? Math.floor(rng() * 5) : Math.floor(rng() * HAIR_COLORS.length));

  const browIdx = Math.floor(rng() * EYEBROW_STYLES.length);
  const eyeIdx = Math.floor(rng() * EYE_STYLES.length);
  const eyeColIdx = rng() < 0.55 ? Math.floor(rng() * 5) : Math.floor(rng() * EYE_COLORS.length);

  let featIdx = 0;
  const fRoll = rng();
  if (!isFemale && age >= 32 && fRoll < 0.36) {
    featIdx = age >= 52 ? 6 : (rng() < 0.5 ? 4 : 5); // 胡须
  } else if (isFemale && fRoll < 0.34) {
    featIdx = [1, 3, 9, 10][Math.floor(rng() * 4)]; // 朱砂钿/泪痣/耳坠/面纱
  } else if (role === 'soldier' && fRoll < 0.35) {
    featIdx = [2, 7, 11, 13][Math.floor(rng() * 4)]; // 刀疤/眼罩/战纹
  } else if (fRoll < 0.24) {
    featIdx = [1, 2, 3, 8, 9, 12][Math.floor(rng() * 6)];
  }

  let outfitIdx = Math.floor(rng() * OUTFIT_STYLES.length);
  if (role === 'soldier' || hints.isGuard) {
    outfitIdx = [3, 4, 1, 12, 17][Math.floor(rng() * 5)];
  } else if (hints.isMerchant) {
    outfitIdx = [5, 10, 14][Math.floor(rng() * 3)];
  } else if (hints.isHealer) {
    outfitIdx = 13;
  } else if (hints.isPlayer) {
    outfitIdx = [0, 1, 10, 12][Math.floor(rng() * 4)];
  }

  return {
    seed: seedNum >>> 0,
    gender: isFemale ? 'F' : 'M',
    bodyIdx,
    faceIdx,
    skinIdx,
    hairIdx,
    hairColIdx,
    browIdx,
    eyeIdx,
    eyeColIdx,
    featIdx,
    outfitIdx,
  };
}

export function ensureEntityAppearance(entity, hints = null) {
  if (!entity || typeof entity !== 'object') return generateAppearanceFromSeed(2026);
  if (entity.appearance && typeof entity.appearance === 'object' && Number.isInteger(entity.appearance.hairIdx)) {
    return entity.appearance;
  }
  const keyStr = `${entity.appearanceSeed || ''}|${entity.id || ''}|${entity.name || ''}|${entity.role || ''}|${entity.spriteKey || ''}`;
  const seed = hash32(keyStr);
  entity.appearance = generateAppearanceFromSeed(seed, {
    name: entity.name,
    role: entity.role,
    age: entity.age,
    gender: entity.gender || entity.sex,
    isGuard: !!entity.isGuard,
    isMerchant: !!(entity.greetings || entity.isMerchant || String(entity.spriteKey || '').includes('merchant')),
    isHealer: String(entity.role || entity.title || '').includes('药') || String(entity.spriteKey || '').includes('healer'),
    ...(hints || {}),
  });
  return entity.appearance;
}

export function rerollEntityAppearance(entity, extraSalt = null) {
  if (!entity || typeof entity !== 'object') return null;
  const nextSeed = hash32(`${Date.now()}_${Math.random()}_${extraSalt || ''}_${entity.name || ''}`);
  entity.appearanceSeed = nextSeed;
  delete entity.appearance;
  return ensureEntityAppearance(entity);
}

export function describeCharacterAppearance(entity) {
  const ap = ensureEntityAppearance(entity);
  const body = BODY_TYPES[ap.bodyIdx] || BODY_TYPES[1];
  const face = FACE_SHAPES[ap.faceIdx] || FACE_SHAPES[0];
  const hair = HAIR_STYLES[ap.hairIdx] || HAIR_STYLES[0];
  const hairCol = HAIR_COLORS[ap.hairColIdx] || HAIR_COLORS[0];
  const brow = EYEBROW_STYLES[ap.browIdx] || EYEBROW_STYLES[0];
  const eye = EYE_STYLES[ap.eyeIdx] || EYE_STYLES[0];
  const feat = FACIAL_FEATURES[ap.featIdx] || FACIAL_FEATURES[0];
  const outfit = OUTFIT_STYLES[ap.outfitIdx] || OUTFIT_STYLES[0];
  const featPart = ap.featIdx > 0 ? ` · ${feat.name}` : '';
  return `${body.name} · ${face.name} · ${hairCol.name}${hair.name} · ${brow.name}${eye.name}${featPart} · ${outfit.name}`;
}

function resolveWeaponVisualKind(entity) {
  const w = String(entity?.weapon || entity?.loadout?.rifle || entity?.equipWeapon || '');
  if (/rifle|pistol|gun|sniper|shotgun|smg|cannon|plasma|rail|laser|tesla|rpg/i.test(w)) return 'gun';
  if (/bow|crossbow/i.test(w)) return 'bow';
  if (/spear|halberd|lance/i.test(w)) return 'spear';
  if (/hammer|axe/i.test(w)) return 'heavy';
  if (entity?.role === 'soldier' || entity?.isGuard || w.includes('sword') || w.includes('blade')) return 'sword';
  return 'none';
}

function makeKey(ap, extra = '') {
  return `${ap.bodyIdx}.${ap.faceIdx}.${ap.skinIdx}.${ap.hairIdx}.${ap.hairColIdx}.${ap.browIdx}.${ap.eyeIdx}.${ap.eyeColIdx}.${ap.featIdx}.${ap.outfitIdx}.${extra}`;
}

function px(ctx, x, y, w, h, col) {
  if (!col || w <= 0 || h <= 0) return;
  ctx.fillStyle = col;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

// =========================================================================
// 1) 56×72 高清 2x 像素密度大地图动态小人（实际绘制尺寸 28×36 世界单位）
// =========================================================================
const _mapSpriteCache = new Map();
const MAX_MAP_CACHE = 640;

export function getCharacterMapSprite(entity, walkFrame = 0, opts = null) {
  if (typeof document === 'undefined') return null;
  const ap = ensureEntityAppearance(entity, opts);
  const wf = walkFrame ? (walkFrame & 1) : 0;
  const wKind = opts?.weaponKind || resolveWeaponVisualKind(entity);
  const cacheKey = makeKey(ap, `m${wf}_${wKind}`);
  const hit = _mapSpriteCache.get(cacheKey);
  if (hit) return hit;

  const W = 56, H = 72;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  c.drawW = 28;
  c.drawH = 36;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  const body = BODY_TYPES[ap.bodyIdx] || BODY_TYPES[1];
  const face = FACE_SHAPES[ap.faceIdx] || FACE_SHAPES[0];
  const skin = makeRamp((SKIN_TONES[ap.skinIdx] || SKIN_TONES[1]).hex);
  const hairDef = HAIR_STYLES[ap.hairIdx] || HAIR_STYLES[0];
  const hair = makeRamp((HAIR_COLORS[ap.hairColIdx] || HAIR_COLORS[0]).hex);
  const brow = EYEBROW_STYLES[ap.browIdx] || EYEBROW_STYLES[0];
  const eyeDef = EYE_STYLES[ap.eyeIdx] || EYE_STYLES[0];
  const eyeCol = (EYE_COLORS[ap.eyeColIdx] || EYE_COLORS[0]).hex;
  const feat = FACIAL_FEATURES[ap.featIdx] || FACIAL_FEATURES[0];
  const outDef = OUTFIT_STYLES[ap.outfitIdx] || OUTFIT_STYLES[0];
  const cloth = makeRamp(outDef.primary);
  const trim = makeRamp(outDef.trim);

  const cx = 28;
  const yOff = body.heightOff * 2;
  const headY = 14 + yOff;
  const torsoY = 35 + yOff;
  const legLOff = wf === 1 ? -2 : 1;
  const legROff = wf === 1 ? 2 : -1;

  // 1. 后层披发（长发/马尾/双辫）
  if (hairDef.backLen > 0) {
    const bLen = hairDef.backLen * 5;
    const hw = face.w + 4;
    px(ctx, cx - hw, headY + 6, hw * 2, bLen, hair.dk);
    px(ctx, cx - hw + 2, headY + 6, hw * 2 - 4, bLen - 2, hair.sh);
    if (hairDef.id === 'twin_tails' || hairDef.id === 'frost_braids') {
      px(ctx, cx - hw - 3, headY + 10, 5, bLen + 4, hair.base);
      px(ctx, cx + hw - 2, headY + 10, 5, bLen + 4, hair.base);
    }
  }

  // 2. 靴子与双腿迈步动画
  px(ctx, cx - 8, 60 + legLOff, 6, 8, '#1e242b');
  px(ctx, cx - 7, 61 + legLOff, 4, 5, '#333c47');
  px(ctx, cx + 2, 60 + legROff, 6, 8, '#1e242b');
  px(ctx, cx + 3, 61 + legROff, 4, 5, '#333c47');

  // 3. 躯干衣袍 / 札甲（按 5 种体型呈现明显肩宽、腰身与大袖差异！）
  const sw = body.shoulderW;
  const tw = body.torsoW;
  // 下摆袍裙或战甲战裙
  px(ctx, cx - tw - 1, torsoY + 11, (tw + 1) * 2, 16, cloth.out);
  px(ctx, cx - tw, torsoY + 11, tw * 2, 15, cloth.sh);
  px(ctx, cx - tw + 2, torsoY + 11, tw * 2 - 4, 14, cloth.base);
  // 中缝衣摆开衩与饰边
  px(ctx, cx - 2, torsoY + 12, 4, 14, trim.base);
  px(ctx, cx - 1, torsoY + 12, 2, 14, trim.hi);

  // 胸肩主躯干
  px(ctx, cx - sw - 1, torsoY - 1, (sw + 1) * 2, 14, cloth.out);
  px(ctx, cx - sw, torsoY, sw * 2, 13, cloth.base);
  px(ctx, cx - sw + 2, torsoY + 1, sw * 2 - 4, 5, cloth.lt);

  if (outDef.armor) {
    // 立体护肩甲片 + 胸甲金属铆钉
    px(ctx, cx - sw - 2, torsoY - 1, 6, 7, trim.sh);
    px(ctx, cx - sw - 1, torsoY, 4, 5, trim.hi);
    px(ctx, cx + sw - 4, torsoY - 1, 6, 7, trim.sh);
    px(ctx, cx + sw - 3, torsoY, 4, 5, trim.hi);
    for (let rx = -tw + 3; rx <= tw - 4; rx += 4) {
      px(ctx, cx + rx, torsoY + 5, 2, 2, trim.hi);
      px(ctx, cx + rx, torsoY + 15, 2, 2, trim.base);
    }
  } else {
    // 宋韵交领右衽领口
    for (let d = 0; d < 9; d++) {
      px(ctx, cx - 6 + d, torsoY + d, 3, 2, trim.base);
      px(ctx, cx + 4 - Math.floor(d * 0.6), torsoY + d, 2, 2, trim.lt);
    }
  }
  // 束腰玉带
  px(ctx, cx - tw, torsoY + 10, tw * 2, 3, trim.dk);
  px(ctx, cx - tw + 1, torsoY + 10, tw * 2 - 2, 2, trim.base);
  px(ctx, cx - 2, torsoY + 9, 4, 4, trim.hi);

  // 左右衣袖与双手（随迈步微摆）
  const slW = body.sleeveW * 2;
  const armL = wf === 1 ? 2 : -1;
  const armR = wf === 1 ? -2 : 1;
  px(ctx, cx - sw - slW + 2, torsoY + 1 + armL, slW, 13, cloth.out);
  px(ctx, cx - sw - slW + 3, torsoY + 2 + armL, slW - 2, 11, cloth.sh);
  px(ctx, cx - sw - slW + 4, torsoY + 12 + armL, 4, 4, skin.base);

  px(ctx, cx + sw - 2, torsoY + 1 + armR, slW, 13, cloth.out);
  px(ctx, cx + sw - 1, torsoY + 2 + armR, slW - 2, 11, cloth.base);
  px(ctx, cx + sw + slW - 8, torsoY + 12 + armR, 4, 4, skin.base);

  // 4. 颈部与脸型轮廓（6 种明显区分的下颌与面宽！）
  px(ctx, cx - 3, torsoY - 3, 6, 4, skin.sh);
  const fw = face.w;
  const jw = face.jawW;
  px(ctx, cx - fw - 1, headY + 3, (fw + 1) * 2, 15, skin.out);
  px(ctx, cx - jw - 1, headY + 17, (jw + 1) * 2, 3 + face.chinH, skin.out);
  px(ctx, cx - fw, headY + 4, fw * 2, 14, skin.base);
  px(ctx, cx - jw, headY + 17, jw * 2, 2 + face.chinH, skin.base);
  // 面颊高光与下颌微阴影
  px(ctx, cx - fw + 2, headY + 6, fw * 2 - 4, 4, skin.lt);
  px(ctx, cx - jw + 1, headY + 18, jw * 2 - 2, face.chinH, skin.sh);
  // 双耳
  px(ctx, cx - fw - 2, headY + 10, 2, 5, skin.sh);
  px(ctx, cx + fw, headY + 10, 2, 5, skin.base);

  // 5. 眉毛（10 种倾角与粗细）+ 眼眸（12 种神态 + 8 种瞳色高光）
  const eyeY = headY + 11;
  const browY = eyeY - 3;
  // 左眉 & 右眉
  px(ctx, cx - 8, browY + (brow.tilt < 0 ? 0 : 1), 5, brow.thick, hair.dk);
  if (brow.id !== 'scarred') {
    px(ctx, cx + 3, browY + (brow.tilt < 0 ? 0 : 1), 5, brow.thick, hair.dk);
  } else {
    px(ctx, cx + 3, browY, 2, brow.thick, hair.dk);
    px(ctx, cx + 6, browY, 2, brow.thick, hair.dk);
  }

  // 双眼
  if (eyeDef.id === 'zen') {
    px(ctx, cx - 7, eyeY + 1, 4, 1, skin.dk);
    px(ctx, cx + 3, eyeY + 1, 4, 1, skin.dk);
  } else {
    const eh = Math.max(2, eyeDef.h);
    px(ctx, cx - 7, eyeY, 4, eh, '#ffffff');
    px(ctx, cx - 6, eyeY, 3, eh, eyeCol);
    px(ctx, cx - 6, eyeY, 1, 1, '#ffffff');

    px(ctx, cx + 3, eyeY, 4, eh, '#ffffff');
    px(ctx, cx + 3, eyeY, 3, eh, eyeCol);
    px(ctx, cx + 4, eyeY, 1, 1, '#ffffff');
    if (eyeDef.glow) {
      px(ctx, cx - 5, eyeY + 1, 1, 1, '#67e8f9');
      px(ctx, cx + 4, eyeY + 1, 1, 1, '#67e8f9');
    }
    if (eyeDef.monocle) {
      px(ctx, cx + 2, eyeY - 1, 6, 5, '#eab308');
      px(ctx, cx + 3, eyeY, 4, 3, '#38bdf8');
    }
  }

  // 鼻影与唇线
  px(ctx, cx - 1, eyeY + 4, 2, 2, skin.sh);
  px(ctx, cx - 2, eyeY + 7, 4, 1, mixHex(skin.dk, '#b85d5d', 0.45));

  // 6. 面部特征 / 胡须 / 刀疤 / 眼镜 / 朱砂钿 / 面纱
  if (feat.id === 'cinnabar_dot') {
    px(ctx, cx - 1, browY - 1, 2, 3, '#dc2626');
  } else if (feat.id === 'cheek_scar') {
    px(ctx, cx - 8, eyeY + 3, 1, 4, '#991b1b');
    px(ctx, cx - 7, eyeY + 4, 1, 4, '#b91c1c');
  } else if (feat.id === 'tear_mole') {
    px(ctx, cx + 6, eyeY + 4, 1, 1, '#27272a');
  } else if (feat.id === 'goatee') {
    px(ctx, cx - 2, headY + 18, 4, 5, hair.dk);
  } else if (feat.id === 'full_beard') {
    px(ctx, cx - jw, headY + 15, jw * 2, 6, hair.dk);
    px(ctx, cx - jw + 2, headY + 16, jw * 2 - 4, 5, hair.base);
  } else if (feat.id === 'sage_whiskers') {
    px(ctx, cx - 3, headY + 18, 6, 9, hair.base);
    px(ctx, cx - 6, headY + 17, 2, 7, hair.lt);
    px(ctx, cx + 4, headY + 17, 2, 7, hair.lt);
  } else if (feat.id === 'eyepatch') {
    px(ctx, cx - 8, eyeY - 1, 6, 4, '#18181b');
    px(ctx, cx - fw, eyeY - 2, fw * 2, 1, '#27272a');
  } else if (feat.id === 'round_glasses') {
    px(ctx, cx - 8, eyeY - 1, 5, 1, '#d97706');
    px(ctx, cx - 8, eyeY + 3, 5, 1, '#d97706');
    px(ctx, cx + 3, eyeY - 1, 5, 1, '#d97706');
    px(ctx, cx + 3, eyeY + 3, 5, 1, '#d97706');
    px(ctx, cx - 3, eyeY + 1, 6, 1, '#d97706');
  } else if (feat.id === 'jade_earrings') {
    px(ctx, cx - fw - 2, headY + 15, 2, 3, '#2dd4bf');
    px(ctx, cx + fw, headY + 15, 2, 3, '#2dd4bf');
  } else if (feat.id === 'veil') {
    px(ctx, cx - jw, eyeY + 4, jw * 2, 7, trim.lt);
    px(ctx, cx - jw + 1, eyeY + 5, jw * 2 - 2, 5, cloth.lt);
  } else if (feat.id === 'war_paint') {
    px(ctx, cx - 8, eyeY + 3, 4, 2, '#dc2626');
    px(ctx, cx + 4, eyeY + 3, 4, 2, '#dc2626');
  } else if (feat.id === 'cyber_line') {
    px(ctx, cx + 5, eyeY + 3, 3, 1, '#38f9d7');
    px(ctx, cx + 7, eyeY + 3, 1, 4, '#38f9d7');
  } else if (feat.id === 'stubble') {
    px(ctx, cx - jw + 2, headY + 17, jw * 2 - 4, 3, mixHex(skin.sh, hair.dk, 0.38));
  }

  // 7. 前发刘海与 24 种头冠/发髻/斗笠/战盔
  if (hairDef.topBun !== 'band') {
    px(ctx, cx - fw - 1, headY - 1, (fw + 1) * 2, 7, hair.out);
    px(ctx, cx - fw, headY, fw * 2, 6, hair.base);
    px(ctx, cx - fw + 3, headY + 1, fw * 2 - 6, 2, hair.hi);
  }
  if (hairDef.bangs === 'full') {
    px(ctx, cx - fw + 1, headY + 5, fw * 2 - 2, 3, hair.base);
  } else if (hairDef.bangs === 'parted') {
    px(ctx, cx - fw, headY + 5, 5, 5, hair.base);
    px(ctx, cx + fw - 5, headY + 5, 5, 5, hair.base);
  } else if (hairDef.bangs === 'side_L') {
    px(ctx, cx - fw, headY + 5, fw + 3, 4, hair.base);
  } else if (hairDef.bangs === 'side_R') {
    px(ctx, cx - 3, headY + 5, fw + 3, 4, hair.base);
  } else if (hairDef.bangs === 'jagged') {
    for (let bx = -fw + 1; bx < fw - 1; bx += 4) {
      px(ctx, cx + bx, headY + 5, 3, 4, hair.base);
    }
  } else if (hairDef.bangs === 'wispy') {
    px(ctx, cx - fw, headY + 5, 3, 8, hair.base);
    px(ctx, cx + fw - 3, headY + 5, 3, 8, hair.base);
  }

  // 发冠/头饰细节
  const tb = hairDef.topBun;
  if (tb === 'crown' || tb === 'tao_bun' || tb === 'coronet') {
    px(ctx, cx - 5, headY - 7, 10, 7, hair.dk);
    px(ctx, cx - 4, headY - 6, 8, 5, hair.base);
    px(ctx, cx - 4, headY - 3, 8, 3, tb === 'coronet' ? '#facc15' : trim.hi);
    px(ctx, cx - 7, headY - 2, 14, 1, '#e9c46a'); // 横簪
  } else if (tb === 'twin') {
    px(ctx, cx - fw - 2, headY - 5, 7, 7, hair.base);
    px(ctx, cx + fw - 5, headY - 5, 7, 7, hair.base);
    px(ctx, cx - fw, headY - 2, 3, 2, '#f43f5e');
    px(ctx, cx + fw - 3, headY - 2, 3, 2, '#f43f5e');
  } else if (tb === 'pony' || tb === 'ribbon') {
    px(ctx, cx - 4, headY - 6, 8, 6, hair.base);
    px(ctx, cx - 3, headY - 2, 6, 2, tb === 'ribbon' ? '#ef4444' : trim.hi);
  } else if (tb === 'pin' || tb === 'cloud') {
    px(ctx, cx - 6, headY - 6, 12, 6, hair.base);
    px(ctx, cx + 3, headY - 5, 7, 2, '#2dd4bf'); // 碧玉步摇
    px(ctx, cx + 9, headY - 3, 2, 5, '#fde047');
  } else if (tb === 'cap' || tb === 'kerchief') {
    px(ctx, cx - fw - 1, headY - 5, (fw + 1) * 2, 9, cloth.dk);
    px(ctx, cx - fw, headY - 4, fw * 2, 7, cloth.base);
    px(ctx, cx - fw, headY + 2, fw * 2, 2, trim.base);
  } else if (tb === 'band' || tb === 'circlet') {
    px(ctx, cx - fw, headY + 3, fw * 2, 2, '#eab308');
    px(ctx, cx - 1, headY + 2, 2, 3, '#38bdf8');
  } else if (tb === 'spiky') {
    px(ctx, cx - 9, headY - 6, 5, 6, hair.base);
    px(ctx, cx - 2, headY - 8, 5, 8, hair.lt);
    px(ctx, cx + 5, headY - 6, 5, 6, hair.base);
  } else if (tb === 'hat_cone') {
    // 宽檐江湖竹斗笠
    px(ctx, cx - 20, headY + 1, 40, 3, '#785a32');
    px(ctx, cx - 15, headY - 3, 30, 4, '#9c7846');
    px(ctx, cx - 9, headY - 7, 18, 4, '#b89158');
    px(ctx, cx - 3, headY - 10, 6, 3, '#d4ad73');
  } else if (tb === 'helm') {
    // 红缨玄铁战盔
    px(ctx, cx - 3, headY - 9, 6, 5, '#dc2626');
    px(ctx, cx - fw - 2, headY - 4, (fw + 2) * 2, 9, '#334155');
    px(ctx, cx - fw, headY - 3, fw * 2, 6, '#64748b');
    px(ctx, cx - fw - 1, headY + 3, (fw + 1) * 2, 2, '#eab308');
  } else if (tb === 'visor') {
    px(ctx, cx - fw, eyeY - 1, fw * 2, 4, '#0ea5e9');
    px(ctx, cx - fw + 2, eyeY, fw * 2 - 4, 2, '#a5f3fc');
  }

  // 8. 右手实装手持武器（刀剑/长枪/火枪/弓弩/重锤一眼可辨！）
  const handX = cx + sw + body.sleeveW * 2 - 6;
  const handY = torsoY + 13 + armR;
  if (wKind === 'sword') {
    px(ctx, handX, handY - 18, 3, 18, '#cbd5e1');
    px(ctx, handX + 1, handY - 18, 1, 16, '#ffffff');
    px(ctx, handX - 2, handY - 1, 7, 2, '#eab308');
    px(ctx, handX, handY + 1, 3, 4, '#78350f');
  } else if (wKind === 'spear') {
    px(ctx, handX + 1, handY - 26, 2, 36, '#78350f');
    px(ctx, handX, handY - 32, 4, 7, '#e2e8f0');
    px(ctx, handX - 1, handY - 25, 3, 3, '#ef4444'); // 红缨
  } else if (wKind === 'gun') {
    px(ctx, handX - 3, handY - 3, 13, 4, '#334155');
    px(ctx, handX + 2, handY - 4, 9, 2, '#94a3b8');
    px(ctx, handX + 8, handY - 3, 3, 2, '#38bdf8');
    px(ctx, handX - 2, handY + 1, 3, 4, '#78350f');
  } else if (wKind === 'bow') {
    px(ctx, handX + 1, handY - 14, 2, 22, '#92400e');
    px(ctx, handX - 1, handY - 16, 3, 3, '#b45309');
    px(ctx, handX - 1, handY + 7, 3, 3, '#b45309');
    px(ctx, handX - 1, handY - 13, 1, 20, '#e2e8f0');
  } else if (wKind === 'heavy') {
    px(ctx, handX + 1, handY - 18, 2, 24, '#78350f');
    px(ctx, handX - 4, handY - 23, 11, 7, '#475569');
    px(ctx, handX - 3, handY - 22, 9, 3, '#94a3b8');
  }

  if (_mapSpriteCache.size >= MAX_MAP_CACHE) {
    const firstKey = _mapSpriteCache.keys().next().value;
    _mapSpriteCache.delete(firstKey);
  }
  _mapSpriteCache.set(cacheKey, c);
  return c;
}

// =========================================================================
// 2) 96×96 高清半身像素立绘头像（与地图纸娃娃 100% 同一套面容基因！）
// =========================================================================
const _portraitCache = new Map();
const _portraitUrlCache = new Map();
const MAX_PORTRAIT_CACHE = 320;

export function getCharacterPortraitCanvas(entity, opts = null) {
  if (typeof document === 'undefined') return null;
  const ap = ensureEntityAppearance(entity, opts);
  const key = makeKey(ap, 'p96');
  const hit = _portraitCache.get(key);
  if (hit) return hit;

  const S = 96;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;

  const body = BODY_TYPES[ap.bodyIdx] || BODY_TYPES[1];
  const face = FACE_SHAPES[ap.faceIdx] || FACE_SHAPES[0];
  const skin = makeRamp((SKIN_TONES[ap.skinIdx] || SKIN_TONES[1]).hex);
  const hairDef = HAIR_STYLES[ap.hairIdx] || HAIR_STYLES[0];
  const hair = makeRamp((HAIR_COLORS[ap.hairColIdx] || HAIR_COLORS[0]).hex);
  const brow = EYEBROW_STYLES[ap.browIdx] || EYEBROW_STYLES[0];
  const eyeDef = EYE_STYLES[ap.eyeIdx] || EYE_STYLES[0];
  const eyeCol = (EYE_COLORS[ap.eyeColIdx] || EYE_COLORS[0]).hex;
  const feat = FACIAL_FEATURES[ap.featIdx] || FACIAL_FEATURES[0];
  const outDef = OUTFIT_STYLES[ap.outfitIdx] || OUTFIT_STYLES[0];
  const cloth = makeRamp(outDef.primary);
  const trim = makeRamp(outDef.trim);

  // 宋韵雅致暗底 + 金线圆形窗格背景
  px(ctx, 0, 0, S, S, '#151922');
  px(ctx, 3, 3, S - 6, S - 6, mixHex(outDef.primary, '#161b24', 0.76));
  px(ctx, 18, 12, 60, 60, mixHex(outDef.trim, '#1f2633', 0.84));

  const cx = 48;
  // 后层长发
  if (hairDef.backLen > 0) {
    const hw = face.w * 2 + 6;
    px(ctx, cx - Math.floor(hw / 2), 28, hw, 56, hair.dk);
    px(ctx, cx - Math.floor(hw / 2) + 3, 30, hw - 6, 52, hair.sh);
  }

  // 肩胸衣袍
  const shW = body.shoulderW * 2 + 6;
  px(ctx, cx - shW, 66, shW * 2, 30, cloth.out);
  px(ctx, cx - shW + 2, 68, shW * 2 - 4, 28, cloth.base);
  for (let d = 0; d < 16; d++) {
    px(ctx, cx - 12 + d, 66 + d, 5, 3, trim.base);
    px(ctx, cx + 8 - Math.floor(d * 0.6), 66 + d, 4, 3, trim.hi);
  }
  if (outDef.armor) {
    px(ctx, cx - shW, 66, 12, 14, trim.sh);
    px(ctx, cx - shW + 2, 68, 8, 10, trim.hi);
    px(ctx, cx + shW - 12, 66, 12, 14, trim.sh);
    px(ctx, cx + shW - 10, 68, 8, 10, trim.hi);
  }

  // 脖颈与面庞
  px(ctx, cx - 7, 58, 14, 12, skin.sh);
  const fw = face.w * 2 - 2;
  const jw = face.jawW * 2 - 1;
  px(ctx, cx - Math.floor(fw / 2) - 2, 24, fw + 4, 28, skin.out);
  px(ctx, cx - Math.floor(jw / 2) - 2, 50, jw + 4, 10 + face.chinH * 2, skin.out);
  px(ctx, cx - Math.floor(fw / 2), 26, fw, 26, skin.base);
  px(ctx, cx - Math.floor(jw / 2), 50, jw, 8 + face.chinH * 2, skin.base);
  px(ctx, cx - Math.floor(fw / 2) + 4, 30, fw - 8, 8, skin.lt);

  // 五官精绘
  const eyeY = 40;
  const browY = 34;
  px(ctx, cx - 15, browY + (brow.tilt < 0 ? 0 : 2), 10, brow.thick * 2, hair.dk);
  px(ctx, cx + 5, browY + (brow.tilt < 0 ? 0 : 2), 10, brow.thick * 2, hair.dk);

  if (eyeDef.id === 'zen') {
    px(ctx, cx - 14, eyeY + 2, 8, 2, skin.dk);
    px(ctx, cx + 6, eyeY + 2, 8, 2, skin.dk);
  } else {
    const eh = Math.max(4, eyeDef.h * 2);
    px(ctx, cx - 14, eyeY, 8, eh, '#ffffff');
    px(ctx, cx - 12, eyeY, 5, eh, eyeCol);
    px(ctx, cx - 12, eyeY + 1, 2, 2, '#ffffff');

    px(ctx, cx + 6, eyeY, 8, eh, '#ffffff');
    px(ctx, cx + 7, eyeY, 5, eh, eyeCol);
    px(ctx, cx + 8, eyeY + 1, 2, 2, '#ffffff');
  }
  px(ctx, cx - 2, eyeY + 8, 4, 5, skin.sh);
  px(ctx, cx - 5, eyeY + 15, 10, 2, mixHex(skin.dk, '#be5b5b', 0.5));

  // 面纹 / 胡须 / 刀疤 / 眼镜
  if (feat.id === 'cinnabar_dot') px(ctx, cx - 2, browY - 2, 4, 5, '#dc2626');
  else if (feat.id === 'cheek_scar') { px(ctx, cx - 15, eyeY + 6, 2, 9, '#991b1b'); px(ctx, cx - 13, eyeY + 8, 2, 8, '#dc2626'); }
  else if (feat.id === 'tear_mole') px(ctx, cx + 12, eyeY + 7, 2, 2, '#18181b');
  else if (feat.id === 'goatee') px(ctx, cx - 5, 56, 10, 10, hair.dk);
  else if (feat.id === 'full_beard') { px(ctx, cx - Math.floor(jw / 2), 51, jw, 12, hair.dk); px(ctx, cx - Math.floor(jw / 2) + 3, 53, jw - 6, 9, hair.base); }
  else if (feat.id === 'sage_whiskers') { px(ctx, cx - 6, 56, 12, 18, hair.base); px(ctx, cx - 11, 54, 3, 14, hair.lt); px(ctx, cx + 8, 54, 3, 14, hair.lt); }
  else if (feat.id === 'eyepatch') { px(ctx, cx - 16, eyeY - 1, 12, 8, '#18181b'); px(ctx, cx - Math.floor(fw / 2), eyeY - 2, fw, 2, '#27272a'); }
  else if (feat.id === 'round_glasses') {
    px(ctx, cx - 16, eyeY - 2, 11, 2, '#d97706'); px(ctx, cx - 16, eyeY + 6, 11, 2, '#d97706');
    px(ctx, cx + 5, eyeY - 2, 11, 2, '#d97706'); px(ctx, cx + 5, eyeY + 6, 11, 2, '#d97706');
    px(ctx, cx - 5, eyeY + 2, 10, 2, '#d97706');
  } else if (feat.id === 'veil') {
    px(ctx, cx - Math.floor(jw / 2), eyeY + 8, jw, 15, cloth.base);
    px(ctx, cx - Math.floor(jw / 2), eyeY + 8, jw, 2, trim.hi);
  }

  // 前发与发冠
  if (hairDef.topBun !== 'band') {
    px(ctx, cx - Math.floor(fw / 2) - 2, 18, fw + 4, 12, hair.out);
    px(ctx, cx - Math.floor(fw / 2), 20, fw, 10, hair.base);
    px(ctx, cx - Math.floor(fw / 2) + 5, 22, fw - 10, 4, hair.hi);
  }
  if (hairDef.bangs === 'full') px(ctx, cx - Math.floor(fw / 2) + 2, 28, fw - 4, 6, hair.base);
  else if (hairDef.bangs === 'parted' || hairDef.bangs === 'wispy') {
    px(ctx, cx - Math.floor(fw / 2), 28, 8, 12, hair.base);
    px(ctx, cx + Math.floor(fw / 2) - 8, 28, 8, 12, hair.base);
  } else if (hairDef.bangs === 'side_L') px(ctx, cx - Math.floor(fw / 2), 28, Math.floor(fw * 0.65), 7, hair.base);
  else if (hairDef.bangs === 'side_R') px(ctx, cx - 4, 28, Math.floor(fw * 0.65), 7, hair.base);

  if (hairDef.topBun === 'hat_cone') {
    px(ctx, cx - 34, 20, 68, 5, '#785a32');
    px(ctx, cx - 24, 13, 48, 7, '#9c7846');
    px(ctx, cx - 12, 7, 24, 6, '#c29b61');
  } else if (hairDef.topBun === 'helm') {
    px(ctx, cx - 5, 5, 10, 9, '#dc2626');
    px(ctx, cx - Math.floor(fw / 2) - 3, 14, fw + 6, 15, '#475569');
    px(ctx, cx - Math.floor(fw / 2) - 2, 27, fw + 4, 3, '#eab308');
  } else if (hairDef.topBun !== 'none' && hairDef.topBun !== 'short') {
    px(ctx, cx - 9, 8, 18, 12, hair.dk);
    px(ctx, cx - 7, 10, 14, 9, hair.base);
    px(ctx, cx - 7, 15, 14, 4, trim.hi);
  }

  // 边框暗金线
  px(ctx, 0, 0, S, 2, '#c8a464');
  px(ctx, 0, S - 2, S, 2, '#785a28');
  px(ctx, 0, 0, 2, S, '#9e7c3c');
  px(ctx, S - 2, 0, 2, S, '#9e7c3c');

  if (_portraitCache.size >= MAX_PORTRAIT_CACHE) {
    const fk = _portraitCache.keys().next().value;
    _portraitCache.delete(fk);
    _portraitUrlCache.delete(fk);
  }
  _portraitCache.set(key, c);
  return c;
}

export function getCharacterPortraitDataUrl(entity, opts = null) {
  if (typeof document === 'undefined') return '';
  const ap = ensureEntityAppearance(entity, opts);
  const key = makeKey(ap, 'p96');
  const hit = _portraitUrlCache.get(key);
  if (hit) return hit;
  const c = getCharacterPortraitCanvas(entity, opts);
  if (!c) return '';
  const url = c.toDataURL('image/png');
  _portraitUrlCache.set(key, url);
  return url;
}

// 将十大模块化纸娃娃外观维度统一注册进 CoreRegistry，支持并行分支与创意工坊 Mod 动态扩充新发型/衣袍/灵裔特征
CoreRegistry.bindAppearanceCatalog({
  BODY_TYPES,
  FACE_SHAPES,
  SKIN_TONES,
  HAIR_STYLES,
  HAIR_COLORS,
  EYEBROW_STYLES,
  EYE_STYLES,
  EYE_COLORS,
  FACIAL_FEATURES,
  OUTFIT_STYLES,
});
