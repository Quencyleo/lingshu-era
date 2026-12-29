// 《灵枢纪元》v6.3.0 —— 宋韵国风千人千面模块化人物外观与 2× 高密像素绘卷引擎
// 100% 立足东方宋韵仙侠 × 墨家青铜天工 × 山海神兽 × 太虚星海原创美学，严格遵循 2× HD 高密像素体系（1 格 = 64×64 px，hdScale=2）：
//   1) 128×128 原生 2× 高密逐像素 Layer 立绘引擎：14×12 动漫星眸、连续曲线面廓与发丝光环、原生 1px Bayer 水墨远山祥云、交领汉服/札甲、1px 轮廓光与暗色细描边
//   2) 64×80 原生 2× 高密像素真四向 3/4 俯视宋韵 Q 版小人引擎（drawW=32, drawH=40, hdScale=2）：高蓬松 3/4 顶视发冠、低眼位 6×6 手绘像素萌眸、溜肩 A 字垂褶汉服与曲线广袖、连贯羽翼像素团簇、色相偏移选色描边与四帧惯性步态
//   3) 内置软光栅校验导出 renderAppearanceRgbaForTest（128×128×4 立绘 / 64×80×4 Q 版地图小人），无头 Node 与浏览器逐像素一致
//   4) 统一接入 CoreRegistry 外观基因词库与灵裔谱系注册表，支持创意工坊 Mod 无缝扩充

import * as CoreRegistry from './coreRegistry.js';
import { createSurface, MAT } from './pixelKernel.js';
import { companionId, companionPerson, paintCompanion } from './companionArt.js';
import { DUTY_IDS, dutyMetrics, paintDuty } from './dutyArt.js';

// ───────────────────────── 哈希、随机与色彩工具 ─────────────────────────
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

const _cc = new Map();
function rgb(c) {
  if (Array.isArray(c)) return c;
  let v = _cc.get(c);
  if (v) return v;
  let h = String(c || '#888888').replace('#', '');
  if (h.length === 3) h = h.split('').map(ch => ch + ch).join('');
  v = [
    parseInt(h.slice(0, 2), 16) || 0,
    parseInt(h.slice(2, 4), 16) || 0,
    parseInt(h.slice(4, 6), 16) || 0,
  ];
  if (_cc.size > 2048) _cc.clear();
  _cc.set(c, v);
  return v;
}

function hex(a) {
  return '#' + a.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
}

function mix(a, b, t) {
  const A = rgb(a), B = rgb(b);
  return hex([A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t]);
}

const darken = (c, t) => mix(c, '#000000', t);

// 与 portraits.js 一致的色相偏移色阶：暗部偏冷紫，亮部偏暖金
function ramp(base, cool = '#1c1236', warm = '#fff2d6') {
  return {
    hi: mix(base, warm, 0.5),
    lt: mix(base, warm, 0.22),
    b: base,
    md: mix(base, cool, 0.3),
    dk: mix(base, cool, 0.55),
    xd: mix(base, cool, 0.76),
  };
}

function makeSkinPal(baseHex) {
  return {
    hi: mix(baseHex, '#fff8f0', 0.42),
    b: baseHex,
    md: mix(baseHex, '#98564c', 0.28),
    dk: mix(baseHex, '#5c2c34', 0.52),
    blush: mix(baseHex, '#e85a70', 0.48),
  };
}

const S = 64;
const AX = 31.5;
const PS = 128;
const PAX = 63.5;
const FB_W = 128;
const FB_H = 176;
const T_SKIN = 1, T_HAIRF = 2, T_HAIRB = 3, T_CLOTH = 4, T_EYE = 5, T_ACC = 6, T_NECK = 7,
  T_SLEEVE = 8, T_SASH = 9, T_BOOT = 10, T_WEAPON = 11, T_COLLAR = 12, T_SKIRT = 13, T_BACK = 14;
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
const bayer = (x, y) => (BAYER[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
const GOLD = ramp('#dcaa45', '#4a1e08', '#fff4bc');
const JADE = ramp('#56cfa2', '#0a3a3a', '#e8fff4');

// =========================================================================
// 四方向常量与模块化外观词库（超五百亿种不重复组合）
// =========================================================================
export const CHAR_DIRS = Object.freeze(['south', 'east', 'north', 'west']);
export const MAP_SPRITE_W = 64;
export const MAP_SPRITE_H = 80;
export const MAP_DRAW_W = 32;
export const MAP_DRAW_H = 40;

function normalizeDir(dir) {
  return CHAR_DIRS.includes(dir) ? dir : 'south';
}

export const LINEAGES = Object.freeze([
  Object.freeze({ id: 'human',        name: '九州凡裔', tag: '五行道体', desc: '正统九州人族修士，五行均衡、百艺皆通。' }),
  Object.freeze({ id: 'fox_yaoxiu',   name: '青丘狐裔', tag: '山海灵狐', desc: '山海灵狐血脉，耳尖如雪、蓬松灵尾随行。' }),
  Object.freeze({ id: 'tiger_yaoxiu', name: '白虎战裔', tag: '庚金战魄', desc: '庚金白虎战魄，虎耳王纹、铁骨铮铮。' }),
  Object.freeze({ id: 'dragon_born',  name: '苍龙灵裔', tag: '沧溟龙脉', desc: '沧溟古龙后裔，玉珊瑚龙角与细鳞龙尾。' }),
  Object.freeze({ id: 'lingyu',       name: '太虚羽裔', tag: '感气仙翎', desc: '太虚青鸾羽裔，眉心星璇菱印、耳后仙翎与流云披帛。' }),
  Object.freeze({ id: 'xuanjia',      name: '玄面游侠', tag: '暗金兽面', desc: '关外守誓游侠，佩暗金玄铁饕餮半面甲与沧桑玄氅。' }),
  Object.freeze({ id: 'juxiong',      name: '昆仑巨灵', tag: '古巫金身', desc: '昆仑古巫体修，额颊鎏金经脉战纹，披北境雪狼兽裘。' }),
  Object.freeze({ id: 'jiou',         name: '天工偃甲', tag: '墨家灵躯', desc: '墨家白玉瓷面偃甲灵躯，鬓缀青铜齿轮、胸怀八卦灵炉。' }),
]);

const _LINEAGE_IDX_BY_ID = new Map(LINEAGES.map((l, idx) => [l.id, idx]));

export const BODY_TYPES = Object.freeze([
  { id: 'slim',         name: '清癯修长', shoulderW: 13, torsoW: 11, heightOff: -1, sleeveW: 4 },
  { id: 'balanced',     name: '匀称轩昂', shoulderW: 15, torsoW: 13, heightOff: 0,  sleeveW: 4 },
  { id: 'burly',        name: '魁梧体修', shoulderW: 18, torsoW: 16, heightOff: 0,  sleeveW: 5 },
  { id: 'petite',       name: '灵巧轻盈', shoulderW: 12, torsoW: 10, heightOff: 2,  sleeveW: 4 },
  { id: 'grand_robe',   name: '宽袍大袖', shoulderW: 16, torsoW: 15, heightOff: 0,  sleeveW: 7 },
  { id: 'agile_beast',  name: '矫健灵躯', shoulderW: 14, torsoW: 12, heightOff: -1, sleeveW: 4 },
  { id: 'giant_ursine', name: '昆仑雄躯', shoulderW: 20, torsoW: 18, heightOff: -1, sleeveW: 5 },
  { id: 'mech_chassis', name: '天工偃躯', shoulderW: 16, torsoW: 13, heightOff: -1, sleeveW: 4 },
  { id: 'stocky',       name: '敦实厚肩', shoulderW: 18, torsoW: 17, heightOff: 3, sleeveW: 6 },
  { id: 'willowy',      name: '长身鹤立', shoulderW: 13, torsoW: 9,  heightOff: -2, sleeveW: 4 },
  { id: 'strongback',   name: '猿臂蜂腰', shoulderW: 20, torsoW: 11, heightOff: -1, sleeveW: 6 },
]);

export const FACE_SHAPES = Object.freeze([
  { id: 'oval',   name: '鹅蛋清颜', w: 12, jawW: 9,  chinH: 2 },
  { id: 'square', name: '方毅国字', w: 13, jawW: 12, chinH: 2 },
  { id: 'sharp',  name: '剑削瓜子', w: 12, jawW: 7,  chinH: 3 },
  { id: 'round',  name: '圆润福相', w: 13, jawW: 11, chinH: 1 },
  { id: 'gaunt',  name: '清瘦高颧', w: 11, jawW: 8,  chinH: 3 },
  { id: 'broad',  name: '宽额虎颌', w: 14, jawW: 12, chinH: 2 },
  { id: 'heart',   name: '桃心秀颊', w: 13, jawW: 7,  chinH: 1 },
  { id: 'long',    name: '修长玉面', w: 11, jawW: 9,  chinH: 4 },
  { id: 'pear',    name: '丰腮梨面', w: 11, jawW: 12, chinH: 2 },
  { id: 'diamond', name: '菱面高骨', w: 12, jawW: 8,  chinH: 3 },
]);

export const SKIN_TONES = Object.freeze([
  { id: 'jade',             name: '凝脂白玉', hex: '#fae3d0' },
  { id: 'ivory',            name: '温润象牙', hex: '#f3cdb0' },
  { id: 'peach',            name: '春桃暖肤', hex: '#ebb995' },
  { id: 'wheat',            name: '暖阳麦色', hex: '#d99e73' },
  { id: 'bronze',           name: '古铜悍肤', hex: '#be8055' },
  { id: 'copper',           name: '赤铜烈肤', hex: '#9e633f' },
  { id: 'moonlit',          name: '冷月清辉', hex: '#e9e1d8' },
  { id: 'celadon_spirit',   name: '青岚灵肤', hex: '#c8e4de' },
  { id: 'crimson_sand',     name: '丹霞暖玉', hex: '#e3a894' },
  { id: 'bronze_porcelain', name: '白玉青瓷', hex: '#efe9dc' },
]);

export const HAIR_STYLES = Object.freeze([
  { id: 'sword_crown',     name: '剑冠高束',   topBun: 'crown',    backLen: 1, bangs: 'parted' },
  { id: 'twin_buns',       name: '双丫仙髻',   topBun: 'twin',     backLen: 1, bangs: 'full' },
  { id: 'high_ponytail',   name: '飒爽高马尾', topBun: 'pony',     backLen: 3, bangs: 'swept' },
  { id: 'long_flowing',    name: '披肩长发',   topBun: 'none',     backLen: 4, bangs: 'parted' },
  { id: 'jade_hairpin',    name: '半挽玉簪',   topBun: 'pin',      backLen: 3, bangs: 'wispy' },
  { id: 'side_braid',      name: '侧编长辫',   topBun: 'none',     backLen: 3, bangs: 'side_R' },
  { id: 'scholar_cap',     name: '宋韵儒巾',   topBun: 'cap',      backLen: 1, bangs: 'none' },
  { id: 'monk_headband',   name: '苦行戒箍',   topBun: 'band',     backLen: 0, bangs: 'none' },
  { id: 'wild_martial',    name: '狂放怒发',   topBun: 'spiky',    backLen: 2, bangs: 'jagged' },
  { id: 'asym_short',      name: '斜锋短发',   topBun: 'none',     backLen: 0, bangs: 'side_L' },
  { id: 'twin_tails',      name: '双垂云辫',   topBun: 'twin_low', backLen: 4, bangs: 'full' },
  { id: 'sage_topbun',     name: '道骨仙髻',   topBun: 'tao_bun',  backLen: 2, bangs: 'none' },
  { id: 'bamboo_hat',      name: '江湖斗笠',   topBun: 'hat_cone', backLen: 2, bangs: 'swept' },
  { id: 'iron_helm',       name: '红缨铁盔',   topBun: 'helm',     backLen: 1, bangs: 'none' },
  { id: 'cyber_braid',     name: '灵枢战辫',   topBun: 'visor',    backLen: 3, bangs: 'swept' },
  { id: 'cloud_updo',      name: '流云飞仙髻', topBun: 'cloud',    backLen: 2, bangs: 'parted' },
  { id: 'cropped_neat',    name: '利落寸发',   topBun: 'short',    backLen: 0, bangs: 'short' },
  { id: 'fluffy_wave',     name: '蓬松卷发',   topBun: 'fluff',    backLen: 2, bangs: 'full' },
  { id: 'ribbon_pony',     name: '绛带束发',   topBun: 'ribbon',   backLen: 3, bangs: 'wispy' },
  { id: 'dragon_circlet',  name: '金纹额环',   topBun: 'circlet',  backLen: 3, bangs: 'parted' },
  { id: 'ronin_bun',       name: '侠客半髻',   topBun: 'pony',     backLen: 1, bangs: 'jagged' },
  { id: 'noble_coronet',   name: '紫金玉冠',   topBun: 'coronet',  backLen: 2, bangs: 'none' },
  { id: 'herbal_kerchief', name: '采药青巾',   topBun: 'kerchief', backLen: 1, bangs: 'wispy' },
  { id: 'frost_braids',    name: '北境编发',   topBun: 'circlet',  backLen: 4, bangs: 'side_L' },
  { id: 'star_cowl',       name: '星渊兜帽',   topBun: 'cowl',     backLen: 3, bangs: 'parted' },
  { id: 'twin_halo',       name: '双环仙髻',   topBun: 'halo',     backLen: 2, bangs: 'full' },
  { id: 'plume_crown',     name: '翎羽星冠',   topBun: 'plume',    backLen: 3, bangs: 'parted' },
  { id: 'artisan_goggles', name: '天工护目镜', topBun: 'goggles',  backLen: 1, bangs: 'swept' },
  { id: 'peony_knot',      name: '绯英花髻',   topBun: 'cloud',    backLen: 3, bangs: 'side_R' },
  { id: 'pearl_fall',      name: '星珠垂帘',   topBun: 'circlet',  backLen: 4, bangs: 'parted' },
  { id: 'dyer_wrap',       name: '靛绞抹额',   topBun: 'none',     backLen: 1, bangs: 'swept' },
  { id: 'reed_plumes',     name: '鹭羽盘发',   topBun: 'tao_bun',  backLen: 2, bangs: 'wispy' },
]);

export const HAIR_COLORS = Object.freeze([
  { id: 'ink',      name: '墨玉黑',   hex: '#1e2029' },
  { id: 'raven',    name: '鸦羽青黑', hex: '#1f2b3e' },
  { id: 'chestnut', name: '深栗褐',   hex: '#4f321d' },
  { id: 'auburn',   name: '赤檀棕',   hex: '#7c3622' },
  { id: 'walnut',   name: '胡桃暖棕', hex: '#68472c' },
  { id: 'silver',   name: '霜华银',   hex: '#cbd5e1' },
  { id: 'snow',     name: '鹤发雪白', hex: '#f1f5f9' },
  { id: 'indigo',   name: '夜阑靛',   hex: '#2e3266' },
  { id: 'celadon',  name: '松烟墨绿', hex: '#1d4d48' },
  { id: 'cinnabar', name: '朱砂绛红', hex: '#8f2424' },
  { id: 'flax',     name: '秋麦金',   hex: '#b58428' },
  { id: 'plum',     name: '紫檀烟',   hex: '#4c245e' },
  { id: 'frost',    name: '寒泉冰蓝', hex: '#25667a' },
  { id: 'ash',      name: '苍灰尘',   hex: '#64748b' },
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
  { id: 'crest',  name: '峰起剑脊', tilt: -1, thick: 3 },
  { id: 'slope',  name: '春水八字', tilt: 2,  thick: 1 },
  { id: 'brush',  name: '卧蚕重眉', tilt: 0,  thick: 3 },
  { id: 'wing',   name: '燕翅分眉', tilt: -2, thick: 2 },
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
  { id: 'lotus',     name: '莲花含露', h: 3, slant: 1 },
  { id: 'lynx',      name: '山猫竖瞳', h: 4, slant: -1 },
  { id: 'wry',       name: '斜睨倦眸', h: 2, slant: 1 },
  { id: 'starlit',   name: '金环星瞳', h: 4, slant: 0, glow: true },
]);

export const EYE_COLORS = Object.freeze([
  { id: 'obsidian', name: '漆黑点墨', hex: '#283044' },
  { id: 'amber',    name: '琥珀流金', hex: '#d48b2c' },
  { id: 'jade',     name: '清透碧玉', hex: '#28a68e' },
  { id: 'azure',    name: '沧海湛蓝', hex: '#3888e0' },
  { id: 'hazel',    name: '茶褐温润', hex: '#885838' },
  { id: 'violet',   name: '紫微星芒', hex: '#8b5cf6' },
  { id: 'crimson',  name: '赤瞳煞火', hex: '#dc3848' },
  { id: 'silver',   name: '太阴银瞳', hex: '#94a8c4' },
]);

export const FACIAL_FEATURES = Object.freeze([
  { id: 'none',           name: '清净无瑕' },
  { id: 'cinnabar_dot',   name: '眉心朱砂钿' },
  { id: 'cheek_scar',     name: '左颊刀疤' },
  { id: 'tear_mole',      name: '眼角泪痣' },
  { id: 'goatee',         name: '儒雅山羊胡' },
  { id: 'full_beard',     name: '虬髯短须' },
  { id: 'sage_whiskers',  name: '三缕长髯' },
  { id: 'eyepatch',       name: '独眼玄罩' },
  { id: 'round_glasses',  name: '铜框圆镜' },
  { id: 'jade_earrings',  name: '青玉耳坠' },
  { id: 'veil',           name: '轻纱面巾' },
  { id: 'war_paint',      name: '战纹赤印' },
  { id: 'cyber_line',     name: '灵纹回路' },
  { id: 'stubble',        name: '沧桑青茬' },
  { id: 'spirit_monocle', name: '墨家铜镜' },
  { id: 'rouge',         name: '桃花妆' },
  { id: 'freckles',      name: '晴日雀斑' },
  { id: 'cloud_tattoo',  name: '青云颊纹' },
  { id: 'split_beard',   name: '双绺长髯' },
  { id: 'silver_rings',  name: '银环耳坠' },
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
  { id: 'ranger_cloak',   name: '荒原游侠氅',   primary: '#5a4636', trim: '#d6b47c', armor: false, cloak: true },
  { id: 'starship_gold',  name: '星舰白金袍',   primary: '#dde5ef', trim: '#e0b146', armor: true },
]);

const FEMALE_HINT_RE = /[秋月瑶雪晴霜岚烟柔婉清吟兰薇芷嫣瑜璇芸菱荷露琴仙妹娘姐妃]/;

function clampIdx(val, len, fallback = 0) {
  const n = Number(val);
  if (!Number.isFinite(n)) return fallback;
  const i = Math.floor(n);
  return ((i % len) + len) % len;
}

function resolveLineageIdx(rawIdx, rawId, fallback = 0) {
  if (rawId === 'terran_cultivator') return 0;
  if (typeof rawId === 'string' && _LINEAGE_IDX_BY_ID.has(rawId)) return _LINEAGE_IDX_BY_ID.get(rawId);
  if (Number.isInteger(rawIdx) && rawIdx >= 0 && rawIdx < LINEAGES.length) return rawIdx;
  if (rawIdx === 'terran_cultivator') return 0;
  if (typeof rawIdx === 'string' && _LINEAGE_IDX_BY_ID.has(rawIdx)) return _LINEAGE_IDX_BY_ID.get(rawIdx);
  return fallback;
}

// 老存档与部分招募候选仍持字符串词条。按 ID 映射，不绑定词库下标；
// 混用两个版本时，明确选择过的数值词条优先。联机与存档仍只采集统一外观。
const LEGACY_APPEARANCE = [
  ['hairStyle', 'hairIdx', HAIR_STYLES, { bun: 'sage_topbun', ponytail: 'high_ponytail', crown: 'sword_crown', long_loose: 'long_flowing', hood_cowl: 'star_cowl', goggles: 'artisan_goggles', helm: 'iron_helm', feather_crest: 'plume_crown', braid_band: 'side_braid', shaved: 'monk_headband' }],
  ['hairColor', 'hairColIdx', HAIR_COLORS, { azure: 'indigo', crimson: 'cinnabar', gold: 'flax', jade_green: 'celadon', star_violet: 'plum' }],
  ['skinTone', 'skinIdx', SKIN_TONES, { fair: 'ivory', warm: 'wheat', rosy: 'peach', tan: 'bronze', pale: 'moonlit', celadon: 'celadon_spirit', terracotta: 'crimson_sand', bronze_mech: 'bronze_porcelain' }],
  ['eyeStyle', 'eyeIdx', EYE_STYLES, { sharp: 'martial', kind: 'innocent', smile: 'crescent' }],
  ['eyeColor', 'eyeColIdx', EYE_COLORS, {}],
  ['robeColor', 'outfitIdx', OUTFIT_STYLES, { qingyun: 'celadon_hanfu', taichu: 'scholar_gown', moonwhite: 'sword_white', crimson: 'alchemy_red', violet: 'noble_purple', inkgold: 'merchant_gold', sand_ranger: 'desert_wrap', star_marshal: 'starship_gold' }],
  ['accessory', 'featIdx', FACIAL_FEATURES, { lotus: 'cinnabar_dot', blush: 'rouge', ribbon: 'jade_earrings', scarf: 'veil', beard: 'full_beard', monocle: 'spirit_monocle', scar: 'cheek_scar' }],
];

function convertAppearance(raw) {
  if (!raw || typeof raw !== 'object') return {};
  if (!LEGACY_APPEARANCE.some(([field]) => typeof raw[field] === 'string')) return raw;
  const patched = { ...raw };
  for (const [key, field, list, ids] of LEGACY_APPEARANCE) {
    if (Number.isInteger(raw[field]) || typeof raw[key] !== 'string') continue;
    const id = ids[raw[key]] || raw[key];
    const idx = list.findIndex(v => v.id === id);
    if (idx >= 0) patched[field] = idx;
  }
  return patched;
}

export function normalizeAppearance(ap) {
  const src = convertAppearance(ap);
  const lineageIdx = resolveLineageIdx(src.lineageIdx, src.lineage, 0);
  const lineage = LINEAGES[lineageIdx].id;
  const gRaw = String(src.gender || '').trim().toUpperCase();
  const gender = (gRaw === 'F' || gRaw === 'FEMALE' || gRaw === '女') ? 'F' : 'M';
  return {
    seed: (Number(src.seed) >>> 0) || 2026,
    gender,
    lineageIdx,
    lineage,
    bodyIdx: clampIdx(src.bodyIdx, BODY_TYPES.length, 1),
    faceIdx: clampIdx(src.faceIdx, FACE_SHAPES.length, 0),
    skinIdx: clampIdx(src.skinIdx, SKIN_TONES.length, 1),
    hairIdx: clampIdx(src.hairIdx, HAIR_STYLES.length, 0),
    hairColIdx: clampIdx(src.hairColIdx, HAIR_COLORS.length, 0),
    browIdx: clampIdx(src.browIdx, EYEBROW_STYLES.length, 0),
    eyeIdx: clampIdx(src.eyeIdx, EYE_STYLES.length, 0),
    eyeColIdx: clampIdx(src.eyeColIdx, EYE_COLORS.length, 0),
    featIdx: clampIdx(src.featIdx, FACIAL_FEATURES.length, 0),
    outfitIdx: clampIdx(src.outfitIdx, OUTFIT_STYLES.length, 0),
  };
}

// 城镇服务、居民职业与门人经历只作随身物件的依据。衣装建议仅供新生成的城镇人物。
// 保持灵裔、发冠、脸型与玩家手选的外观索引独立。客机同伴无需补发任何字段。
const TRADES = new Map();
for (const [kit, outfit, roles] of [
  ['nectar', 'farmer_linen', '蜂娘'],
  ['grain', 'farmer_linen', '粮栈掌柜 master_agronomist beast_tamer'],
  ['herbs', 'healer_jade', 'healer 药师 采药师 采药人 郎中 炉医 药童 field_surgeon'],
  ['hammer', 'smith_apron', 'smith 匠人 工匠 铜匠 炉匠 铆工 铸剑匠 浇铸班头 风箱师 mech_engineer'],
  ['hammer', 'cyber_vest', '轨道匠 试机师 舷外工 木牛领班 starship_wright'],
  ['pick', 'smith_apron', '炭工 樵夫 ancient_prospector'],
  ['cloth', 'celadon_hanfu', '织工 织娘 织户 染工'],
  ['oar', 'harbor_coat', '摆渡人 船工 舵手 舵师'],
  ['papers', 'scholar_gown', 'market 验货人 信使 sect_steward array_researcher talisman_engraver'],
  ['papers', 'starship_gold', '领航官 星官 starport_navigator'],
  ['bottle', 'alchemy_red', '酒博士 alchemy_furnace_master spirit_chef'],
  ['chest', 'merchant_gold', '行商 trade merchant 车夫 caravan_guard'],
  ['quiver', 'ranger_cloak', '猎户 弓手 frontier_scout wasteland_bounty_hunter'],
  ['lantern', 'night_garb', '守灯人 守墓人 夜航船娘 xuanjia_warden'],
  ['blade', 'sword_white', '剑侍 守桥剑士 剑馆学徒'],
]) {
  const outfitIdx = OUTFIT_STYLES.findIndex(o => o.id === outfit);
  for (const role of roles.split(' ')) TRADES.set(role, { kit, outfitIdx });
}

function characterDetails(entity,pose=0) {
  const figure=companionId(entity);
  if (figure) return {kit:'',stage:figure==='shen_wanshan'?1:0,figure,pose:pose&3,key:figure+'_'+(pose&3)};
  const role = entity?.role;
  const disciple = role === 'worker' || role === 'soldier' || entity?.adulthoodId;
  const resident = entity?.townId && role === 'citizen';
  const trade = resident ? String(entity.name || '').split('·')[0]
    : disciple ? entity.adulthoodId : role;
  let kit = TRADES.get(trade)?.kit || '';
  // 这两户和同街的铆工、采药人同业，借实物辨认。跟摊主身份走，旧名称也可使用。
  if (resident && entity.id==='npc_ironforge_city_c1') kit='crank';
  if (resident && entity.id==='npc_herb_valley_c1') kit='kettle';
  // 清秋的剑鞘跟随专属初始造型。同名的自建角色、换装与换岗沿用本人行装。
  if (role === 'worker' && entity.appearance?.seed === QINGQIU_SEED &&
      entity.appearance.outfitIdx === 1 && trade === 'master_agronomist') kit = 'blade';
  if (entity?.isGuard || role === 'soldier') {
    // 持弓者的箭筒是实物，避免步战武器和背具重叠。
    kit = resolveWeaponVisualKind(entity) === 'bow' ? (entity.weapon === 'crossbow' ? 'bolts' : 'quiver') : '';
  }
  const age = entity?.townId || disciple || kit ? Number(entity.age) : 0;
  const stage = age >= 86 ? 3 : age >= 56 ? 2 : age >= 36 ? 1 : age >= 16 && age <= 21 ? -1 : 0;
  return { kit, stage, key: kit + '_' + stage };
}

export function generateAppearanceFromSeed(seedNum, hints = {}) {
  const rng = mulberry32(seedNum >>> 0);
  const name = String(hints.name || '');
  const role = String(hints.role || '');
  const freeRandom = !!hints.freeRandom;
  const isShenMerchant = name.includes('沈万山');
  const gHint = String(hints.gender || '').toUpperCase();
  const isFemale = isShenMerchant
    ? false
    : ((gHint === 'F' || gHint === 'FEMALE' || gHint === '女')
      || (!gHint && FEMALE_HINT_RE.test(name)));
  const age = Number(hints.age) || (isShenMerchant ? 54 : (18 + Math.floor(rng() * 38)));

  const hasExplicitLin = (hints.lineage !== undefined && hints.lineage !== null)
    || Number.isInteger(hints.lineageIdx);
  const humanChance = freeRandom ? 0.45 : 0.55;
  const lineageIdx = hasExplicitLin
    ? resolveLineageIdx(hints.lineageIdx, hints.lineage, 0)
    : ((hints.isMerchant || isShenMerchant) ? 0 : (rng() < humanChance ? 0 : (1 + Math.floor(rng() * (LINEAGES.length - 1)))));
  const lineage = LINEAGES[lineageIdx].id;

  let bodyIdx = Math.floor(rng() * BODY_TYPES.length);
  if (lineage === 'juxiong' && rng() < 0.78) bodyIdx = rng() < 0.7 ? 6 : 2;
  else if (lineage === 'jiou' && rng() < 0.72) bodyIdx = 7;
  else if ((lineage === 'fox_yaoxiu' || lineage === 'tiger_yaoxiu' || lineage === 'lingyu') && rng() < 0.45) bodyIdx = 5;
  else if (!freeRandom && role === 'soldier' && rng() < 0.45) bodyIdx = 2;
  else if (isFemale && (bodyIdx === 2 || bodyIdx === 6) && rng() < 0.75) bodyIdx = rng() < 0.5 ? 0 : 3;

  const faceIdx = lineage === 'juxiong' && rng() < 0.65
    ? (rng() < 0.5 ? 1 : 5)
    : Math.floor(rng() * FACE_SHAPES.length);
  let skinIdx = Math.floor(rng() * SKIN_TONES.length);
  if (lineage === 'lingyu' && rng() < 0.78) skinIdx = [0, 6, 7][Math.floor(rng() * 3)];
  else if (lineage === 'jiou' && rng() < 0.82) skinIdx = rng() < 0.75 ? 9 : 6;
  else if (lineage === 'juxiong' && rng() < 0.78) skinIdx = [1, 2, 3, 4, 5][Math.floor(rng() * 5)];
  else if (lineage === 'human' && skinIdx >= 7 && rng() < 0.8) skinIdx = Math.floor(rng() * 7);

  let hairIdx = Math.floor(rng() * HAIR_STYLES.length);
  if (isShenMerchant) hairIdx = [0, 6, 8, 12, 20][Math.floor(rng() * 5)];
  else if (!freeRandom && role === 'soldier' && rng() < 0.25) hairIdx = 13;
  else if (!isFemale && (hairIdx === 1 || hairIdx === 10 || hairIdx === 15 || hairIdx === 25) && rng() < 0.78) {
    hairIdx = [0, 2, 6, 8, 11, 12, 16, 20, 24, 26, 27][Math.floor(rng() * 11)];
  } else if (isFemale && (hairIdx === 7 || hairIdx === 13 || hairIdx === 16) && rng() < 0.78) {
    hairIdx = [1, 2, 3, 4, 5, 10, 15, 18, 19, 22, 23, 25, 26][Math.floor(rng() * 13)];
  }

  const hairColIdx = age >= 58 && rng() < 0.72
    ? (rng() < 0.5 ? 5 : 6)
    : (rng() < 0.5 ? Math.floor(rng() * 5) : Math.floor(rng() * HAIR_COLORS.length));

  const browIdx = Math.floor(rng() * EYEBROW_STYLES.length);
  const eyeIdx = Math.floor(rng() * EYE_STYLES.length);
  const eyeColIdx = rng() < 0.52 ? Math.floor(rng() * 5) : Math.floor(rng() * EYE_COLORS.length);

  let featIdx = 0;
  const fRoll = rng();
  if (freeRandom) {
    if (fRoll < 0.48) {
      const pool = isFemale
        ? [1, 2, 3, 8, 9, 10, 11, 12, 14]
        : (lineage === 'xuanjia' || lineage === 'jiou'
          ? [1, 2, 3, 7, 8, 11, 12, 14]
          : [1, 2, 3, 4, 5, 6, 7, 8, 11, 12, 13, 14]);
      featIdx = pool[Math.floor(rng() * pool.length)];
    }
  } else if (isShenMerchant) {
    featIdx = [4, 5, 6][Math.floor(rng() * 3)];
  } else if (!isFemale && age >= 32 && lineage !== 'xuanjia' && lineage !== 'jiou' && fRoll < 0.34) {
    featIdx = age >= 52 ? 6 : (rng() < 0.5 ? 4 : 5);
  } else if (isFemale && fRoll < 0.34) {
    featIdx = [1, 3, 9, 10, 14][Math.floor(rng() * 5)];
  } else if (role === 'soldier' && fRoll < 0.36) {
    featIdx = [2, 7, 11, 13, 14][Math.floor(rng() * 5)];
  } else if (fRoll < 0.26) {
    featIdx = [1, 2, 3, 8, 9, 12, 14][Math.floor(rng() * 7)];
  }

  if (featIdx === 0 && fRoll > 0.72) {
    const pool = isFemale ? [15, 16, 17, 19] : (age >= 42 ? [16, 17, 18, 19] : [16, 17, 19]);
    featIdx = lineage === 'xuanjia' ? 19 : pool[(seedNum >>> 9) % pool.length];
  }

  let outfitIdx = Math.floor(rng() * OUTFIT_STYLES.length);
  if (freeRandom) {
    // 自由随机外形：放开全部 20 套宋韵/天工服饰，仅保留温和灵裔倾向
    if (lineage === 'xuanjia' && rng() < 0.28) outfitIdx = [3, 4, 11, 12, 18, 17][Math.floor(rng() * 6)];
    else if (lineage === 'jiou' && rng() < 0.28) outfitIdx = [12, 19, 1, 9, 0][Math.floor(rng() * 5)];
    else if (lineage === 'juxiong' && rng() < 0.28) outfitIdx = [8, 18, 3, 17, 16][Math.floor(rng() * 5)];
    else if (lineage === 'lingyu' && rng() < 0.28) outfitIdx = [0, 1, 10, 13, 19][Math.floor(rng() * 5)];
  } else if (lineage === 'xuanjia' && rng() < 0.65) {
    outfitIdx = [3, 4, 11, 12, 18, 17][Math.floor(rng() * 6)];
  } else if (lineage === 'jiou' && rng() < 0.6) {
    outfitIdx = [12, 19, 1, 9, 0][Math.floor(rng() * 5)];
  } else if (lineage === 'juxiong' && rng() < 0.6) {
    outfitIdx = [8, 18, 3, 17, 16][Math.floor(rng() * 5)];
  } else if (lineage === 'lingyu' && rng() < 0.6) {
    outfitIdx = [0, 1, 10, 13, 19][Math.floor(rng() * 5)];
  } else if (role === 'soldier' || hints.isGuard) {
    outfitIdx = [3, 4, 1, 12, 17, 19][Math.floor(rng() * 6)];
  } else if (hints.isMerchant || isShenMerchant) {
    outfitIdx = isShenMerchant ? 5 : [5, 10, 14][Math.floor(rng() * 3)];
  } else if (hints.isHealer) {
    outfitIdx = 13;
  } else if (hints.isPlayer) {
    outfitIdx = [0, 1, 10, 12, 18, 19][Math.floor(rng() * 6)];
  }

  const occupation = role === 'worker' ? hints.adulthoodId : role;
  const trade = !freeRandom && !hints.isPlayer && TRADES.get(occupation);
  if (trade && trade.outfitIdx >= 0) outfitIdx = trade.outfitIdx;

  return normalizeAppearance({
    seed: seedNum >>> 0,
    gender: isFemale ? 'F' : 'M',
    lineageIdx,
    lineage,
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
  });
}

export function ensureEntityAppearance(entity, hints = null) {
  if (!entity || typeof entity !== 'object') return generateAppearanceFromSeed(2026);
  if (entity.appearance && typeof entity.appearance === 'object' && Number.isInteger(entity.appearance.hairIdx)) {
    const ap = entity.appearance;
    const linIdx = resolveLineageIdx(ap.lineageIdx, ap.lineage, 0);
    if (ap.lineageIdx !== linIdx || ap.lineage !== LINEAGES[linIdx].id) {
      ap.lineageIdx = linIdx;
      ap.lineage = LINEAGES[linIdx].id;
    }
    return ap;
  }
  const figure=companionId(entity);
  if (figure && !entity.appearance) {
    entity.appearance=normalizeAppearance(companionPerson(figure).appearance);
    return entity.appearance;
  }
  const selected = convertAppearance(entity.appearance);
  const legacyLin = selected.lineage || entity.lineage;
  const legacyLinIdx = selected.lineageIdx;
  const keyStr = `${entity.appearanceSeed || ''}|${entity.id || ''}|${entity.name || ''}|${entity.role || ''}|${entity.spriteKey || ''}`;
  const seed = (selected.seed >>> 0) || hash32(keyStr);
  const generated = generateAppearanceFromSeed(seed, {
    name: entity.name,
    role: entity.role,
    adulthoodId: entity.adulthoodId,
    age: entity.age,
    gender: selected.gender || entity.gender || entity.sex,
    lineage: legacyLin,
    lineageIdx: Number.isInteger(legacyLinIdx) ? legacyLinIdx : undefined,
    isGuard: !!entity.isGuard,
    isMerchant: !!(entity.greetings || entity.isMerchant || String(entity.spriteKey || '').includes('merchant')),
    isHealer: String(entity.role || entity.title || '').includes('药') || String(entity.spriteKey || '').includes('healer'),
    ...(hints || {}),
  });
  for (const field of Object.keys(generated)) {
    if (field.endsWith('Idx') && field !== 'lineageIdx' && Number.isInteger(selected[field])) generated[field] = selected[field];
  }
  entity.appearance = normalizeAppearance(generated);
  return entity.appearance;
}

const _FIELD_CATALOG_MAP = {
  bodyIdx: BODY_TYPES, body: BODY_TYPES,
  faceIdx: FACE_SHAPES, face: FACE_SHAPES,
  skinIdx: SKIN_TONES, skin: SKIN_TONES,
  hairIdx: HAIR_STYLES, hair: HAIR_STYLES,
  hairColIdx: HAIR_COLORS, hairCol: HAIR_COLORS,
  browIdx: EYEBROW_STYLES, brow: EYEBROW_STYLES,
  eyeIdx: EYE_STYLES, eye: EYE_STYLES,
  eyeColIdx: EYE_COLORS, eyeCol: EYE_COLORS,
  featIdx: FACIAL_FEATURES, feat: FACIAL_FEATURES,
  outfitIdx: OUTFIT_STYLES, outfit: OUTFIT_STYLES,
};
const _FIELD_CANONICAL_KEY = {
  bodyIdx: 'bodyIdx', body: 'bodyIdx',
  faceIdx: 'faceIdx', face: 'faceIdx',
  skinIdx: 'skinIdx', skin: 'skinIdx',
  hairIdx: 'hairIdx', hair: 'hairIdx',
  hairColIdx: 'hairColIdx', hairCol: 'hairColIdx',
  browIdx: 'browIdx', brow: 'browIdx',
  eyeIdx: 'eyeIdx', eye: 'eyeIdx',
  eyeColIdx: 'eyeColIdx', eyeCol: 'eyeColIdx',
  featIdx: 'featIdx', feat: 'featIdx',
  outfitIdx: 'outfitIdx', outfit: 'outfitIdx',
};

export function setEntityAppearanceField(entity, field, value) {
  if (!entity || typeof entity !== 'object') return null;
  const ap = ensureEntityAppearance(entity);
  if (field === 'lineage' || field === 'lineageIdx') {
    const idx = value === 'terran_cultivator'
      ? 0
      : ((typeof value === 'string' && _LINEAGE_IDX_BY_ID.has(value))
        ? _LINEAGE_IDX_BY_ID.get(value)
        : clampIdx(value, LINEAGES.length, ap.lineageIdx || 0));
    ap.lineageIdx = idx;
    ap.lineage = LINEAGES[idx].id;
    return ap;
  }
  if (field === 'gender') {
    const s = String(value || '').trim().toUpperCase();
    ap.gender = (s === 'F' || s === 'FEMALE' || s === '女') ? 'F' : 'M';
    return ap;
  }
  const cat = _FIELD_CATALOG_MAP[field];
  const key = _FIELD_CANONICAL_KEY[field];
  if (cat && key) {
    if (typeof value === 'string') {
      const found = cat.findIndex(item => item.id === value);
      if (found >= 0) { ap[key] = found; return ap; }
    }
    ap[key] = clampIdx(value, cat.length, ap[key] || 0);
  }
  return ap;
}

// 默认开局、教学与剧情使用同一套造型。只在创建时领取，读档不按姓名推断。
const QINGQIU_SEED = 0x512ca17;
const FOUNDERS = {
  su_qingqiu: {
    name:'苏清秋', role:'worker', age:21, gender:'F', seed:QINGQIU_SEED,
    childhoodId:'village_herder', adulthoodId:'master_agronomist',
    dress:{ body:'petite', face:'heart', skin:'ivory', hair:'ribbon_pony', hairCol:'raven',
      brow:'willow', eye:'phoenix', eyeCol:'jade', feat:'jade_earrings', outfit:'sword_white' },
  },
  chen_mobai: {
    name:'陈墨白', role:'worker', age:33, gender:'M', seed:0xc4e5241,
    childhoodId:'academy_page', adulthoodId:'alchemy_furnace_master',
    dress:{ body:'grand_robe', face:'pear', skin:'peach', hair:'scholar_cap', hairCol:'chestnut',
      brow:'brush', eye:'crescent', eyeCol:'amber', feat:'round_glasses', outfit:'scholar_gown' },
  },
  gu_changfeng: {
    name:'顾长风', role:'soldier', age:43, gender:'M', seed:0xc129bc6,
    childhoodId:'hunter_child', adulthoodId:'xuanjia_warden',
    dress:{ body:'strongback', face:'broad', skin:'bronze', hair:'plume_crown', hairCol:'ink',
      brow:'heroic', eye:'martial', eyeCol:'hazel', feat:'cheek_scar', outfit:'crimson_armor' },
  },
};
export function founderPerson(key) {
  if (!Object.hasOwn(FOUNDERS,key)) return null;
  const { dress,seed,...person } = FOUNDERS[key];
  person.appearanceSeed = seed;
  person.appearance = normalizeAppearance({ seed,gender:person.gender });
  for (const [field,value] of Object.entries(dress)) setEntityAppearanceField(person,field,value);
  return person;
}

// 新掷出的同队人物先定履历和职业衣，再让相似的脸、发冠、肩型与身高错开。
// 只在生成整队时调用。手调、重掷数值、载入及重连都不在此处再次挑选。
export function styleOpeningRoster(list) {
  const seen = [];
  for (const member of list) {
    const ap = ensureEntityAppearance(member);
    const rng = mulberry32(ap.seed ^ 0x6b53c291);
    function separate(field, pool, difference) {
      if (!seen.length) return;
      const score = i => Math.min(...seen.map(left => difference(i,left[field])));
      if (score(ap[field]) >= 1) return;
      let best = -1;
      for (let i = 0; i < pool.length; i++) {
        const quality = score(i) + rng() * .3;
        if (quality > best) { ap[field] = i; best = quality; }
      }
    }
    separate('bodyIdx',BODY_TYPES,(i,j) => {
      const a = BODY_TYPES[i], b = BODY_TYPES[j];
      return Math.min(1,Math.abs(a.heightOff-b.heightOff)*.55 +
        (Math.abs(a.shoulderW-b.shoulderW) + Math.abs(a.torsoW-b.torsoW))*.23);
    });
    separate('hairIdx',HAIR_STYLES,(i,j) => Number(HAIR_STYLES[i].topBun !== HAIR_STYLES[j].topBun));
    separate('faceIdx',FACE_SHAPES,(i,j) => Number(i !== j));
    separate('eyeIdx',EYE_STYLES,(i,j) => Number(i !== j));
    if (seen.some(prev => prev.outfitIdx === ap.outfitIdx)) {
      const options = member.role === 'soldier'
        ? ['crimson_armor','iron_lamellar','guard_brig','ranger_cloak','sword_white']
        : ['celadon_hanfu','monk_ochre','scholar_gown','desert_wrap','harbor_coat','night_garb'];
      const available = options.filter(id => seen.every(p => OUTFIT_STYLES[p.outfitIdx].id !== id));
      if (available.length) setEntityAppearanceField(member,'outfit',available[Math.floor(rng()*available.length)]);
    }
    seen.push(ap);
  }
  return list;
}

let _rerollSeq = 1;
export function rerollEntityAppearance(entity, extraSalt = null) {
  if (!entity || typeof entity !== 'object') return null;
  const prevAp = entity.appearance ? normalizeAppearance(entity.appearance) : null;
  const keepGender = prevAp?.gender || entity.gender || entity.sex || '';
  const nextSeed = hash32(`${Date.now()}_${Math.random()}_${_rerollSeq++}_${extraSalt || ''}_${entity.name || ''}`);
  entity.appearanceSeed = nextSeed;
  delete entity.appearance;
  const next = ensureEntityAppearance(entity, {
    ...(keepGender ? { gender: keepGender } : {}),
    freeRandom: true,
  });
  if (prevAp) {
    if (next.hairIdx === prevAp.hairIdx) {
      next.hairIdx = (next.hairIdx + 1 + (_rerollSeq % 5)) % HAIR_STYLES.length;
    }
    if (next.outfitIdx === prevAp.outfitIdx) {
      next.outfitIdx = (next.outfitIdx + 1 + (_rerollSeq % 7)) % OUTFIT_STYLES.length;
    }
  }
  entity.gender = next.gender;
  return next;
}

export function describeCharacterAppearance(entity) {
  const ap = ensureEntityAppearance(entity);
  const lineage = LINEAGES[ap.lineageIdx] || LINEAGES[0];
  const body = BODY_TYPES[ap.bodyIdx] || BODY_TYPES[1];
  const face = FACE_SHAPES[ap.faceIdx] || FACE_SHAPES[0];
  const hair = HAIR_STYLES[ap.hairIdx] || HAIR_STYLES[0];
  const hairCol = HAIR_COLORS[ap.hairColIdx] || HAIR_COLORS[0];
  const brow = EYEBROW_STYLES[ap.browIdx] || EYEBROW_STYLES[0];
  const eye = EYE_STYLES[ap.eyeIdx] || EYE_STYLES[0];
  const feat = FACIAL_FEATURES[ap.featIdx] || FACIAL_FEATURES[0];
  const outfit = OUTFIT_STYLES[ap.outfitIdx] || OUTFIT_STYLES[0];
  const linPrefix = ap.lineageIdx > 0 ? `${lineage.name} · ` : '';
  const featPart = ap.featIdx > 0 ? ` · ${feat.name}` : '';
  return `${linPrefix}${body.name} · ${face.name} · ${hairCol.name}${hair.name} · ${brow.name}${eye.name}${featPart} · ${outfit.name}`;
}

function resolveWeaponVisualKind(entity) {
  const w = String(entity?.weapon || entity?.loadout?.rifle || entity?.equipWeapon || '');
  if (/rifle|pistol|gun|sniper|shotgun|smg|cannon|plasma|rail|laser|tesla|rpg|musket|mortar|gatling|flamethrower|minigun|carbine|emitter|missile|fire_lance/i.test(w)) return 'gun';
  if (/bow|crossbow/i.test(w)) return 'bow';
  if (/spear|halberd|lance/i.test(w)) return 'spear';
  if (/hammer|axe|baton|mace|club/i.test(w)) return 'heavy';
  if (entity?.role === 'soldier' || entity?.isGuard || /sword|blade|dagger|whip/i.test(w)) return 'sword';
  return 'none';
}

function makeKey(ap, extra = '') {
  const linIdx = resolveLineageIdx(ap.lineageIdx, ap.lineage, 0);
  return `${ap.seed >>> 0}.${linIdx}.${ap.bodyIdx}.${ap.faceIdx}.${ap.skinIdx}.${ap.hairIdx}.${ap.hairColIdx}.${ap.browIdx}.${ap.eyeIdx}.${ap.eyeColIdx}.${ap.featIdx}.${ap.outfitIdx}.${ap.gender}.${extra}`;
}

// =========================================================================
// PART A：128×128 原生 2× 高密宋韵水墨逐像素 Layer 立绘引擎（零 2×2 假放大！）
// 逻辑坐标 [0..63]（AX=31.5）精确映射至物理 128×128（PAX=63.5）：px = lx*2 + 0.5, lx = (px - 0.5)/2
// 所有曲面椭圆、斜线、山峦抖动、面廓、14×12 星眸、发丝光环、衣襟、灵裔纹饰与 1px 轮廓描边均在 128×128 网格原生光栅化！
// =========================================================================
class Layer {
  constructor(w = PS, h = PS) {
    this.w = w;
    this.h = h;
    this.d = new Float32Array(w * h * 4);
    this.t = new Uint8Array(w * h);
  }
  p1(px, py, c, a = 1, tag = 0) {
    px = Math.round(px); py = Math.round(py);
    if (!c || a <= 0 || px < 0 || py < 0 || px >= this.w || py >= this.h) return;
    const idx = py * this.w + px, i = idx * 4, d = this.d, col = rgb(c);
    if (a >= 1) { d[i] = col[0]; d[i + 1] = col[1]; d[i + 2] = col[2]; d[i + 3] = 1; }
    else {
      const oa = d[i + 3], na = a + oa * (1 - a);
      d[i] = (col[0] * a + d[i] * oa * (1 - a)) / na;
      d[i + 1] = (col[1] * a + d[i + 1] * oa * (1 - a)) / na;
      d[i + 2] = (col[2] * a + d[i + 2] * oa * (1 - a)) / na;
      d[i + 3] = na;
    }
    if (tag) this.t[idx] = tag;
  }
  s1(px, py, c, a = 1, tag = 0) {
    const rx = Math.round(px);
    this.p1(rx, py, c, a, tag);
    this.p1(this.w - 1 - rx, py, c, a, tag);
  }
  T1(px, py) {
    px = Math.round(px); py = Math.round(py);
    return (px < 0 || py < 0 || px >= this.w || py >= this.h) ? 0 : this.t[py * this.w + px];
  }
  rect1(px, py, pw, ph, c, a = 1, tag = 0) {
    const x0 = Math.round(px), y0 = Math.round(py), w = Math.round(pw), h = Math.round(ph);
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) this.p1(x0 + i, y0 + j, c, a, tag);
  }
  line1(x0, y0, x1, y1, c, a = 1, tag = 0) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (let n = 0; n < 512; n++) {
      this.p1(x0, y0, c, a, tag);
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }
  // 逻辑坐标 [0..63] 兼容小点缀绘制（确保零像素漏点）
  p(x, y, c, a = 1, tag = 0) {
    if (!c || a <= 0) return;
    const px = Math.round(x * 2), py = Math.round(y * 2);
    this.p1(px, py, c, a, tag);
    this.p1(px + 1, py, c, a, tag);
    this.p1(px, py + 1, c, a, tag);
    this.p1(px + 1, py + 1, c, a, tag);
  }
  s(x, y, c, a = 1, tag = 0) { this.p(x, y, c, a, tag); this.p(63 - x, y, c, a, tag); }
  T(x, y) { return this.T1(Math.round(x * 2), Math.round(y * 2)); }
  rect(x, y, w, h, c, a = 1, tag = 0) {
    this.rect1(Math.round(x * 2), Math.round(y * 2), Math.max(1, Math.round(w * 2)), Math.max(1, Math.round(h * 2)), c, a, tag);
  }
  // 128×H 原生顺滑斜线（杜绝 2×2 锯齿台阶）
  line(x0, y0, x1, y1, c, a = 1, tag = 0, thick = 2) {
    const px0 = Math.round(x0 * 2 + 0.5), py0 = Math.round(y0 * 2 + 0.5);
    const px1 = Math.round(x1 * 2 + 0.5), py1 = Math.round(y1 * 2 + 0.5);
    this.line1(px0, py0, px1, py1, c, a, tag);
    if (thick >= 2) {
      const steep = Math.abs(py1 - py0) > Math.abs(px1 - px0);
      this.line1(px0 + (steep ? 1 : 0), py0 + (steep ? 0 : 1), px1 + (steep ? 1 : 0), py1 + (steep ? 0 : 1), c, a, tag);
    }
  }
  // 128×H 原生连续曲面椭圆光栅化
  ell(cx, cy, rx, ry, c, a = 1, tag = 0) {
    const pcx = cx * 2 + 0.5, pcy = cy * 2 + 0.5, prx = rx * 2, pry = ry * 2;
    const y0 = Math.max(0, Math.floor(pcy - pry) - 1), y1 = Math.min(this.h - 1, Math.ceil(pcy + pry) + 1);
    const x0 = Math.max(0, Math.floor(pcx - prx) - 1), x1 = Math.min(this.w - 1, Math.ceil(pcx + prx) + 1);
    for (let py = y0; py <= y1; py++) {
      const ly = (py - 0.5) / 2;
      const v = (ly - cy) / ry;
      const v2 = v * v;
      if (v2 > 1) continue;
      for (let px = x0; px <= x1; px++) {
        const lx = (px - 0.5) / 2;
        const u = (lx - cx) / rx;
        if (u * u + v2 > 1) continue;
        this.p1(px, py, typeof c === 'function' ? c(lx, ly, u, v) : c, a, tag);
      }
    }
  }
  fill(fn, tag = 0) {
    for (let py = 0; py < this.h; py++) {
      const ly = (py - 0.5) / 2;
      for (let px = 0; px < this.w; px++) {
        const c = fn((px - 0.5) / 2, ly);
        if (c) this.p1(px, py, c, 1, tag);
      }
    }
  }
  over(o) {
    const w = Math.min(this.w, o.w), h = Math.min(this.h, o.h);
    for (let py = 0; py < h; py++) for (let px = 0; px < w; px++) {
      const oi = (py * o.w + px) * 4;
      const a = o.d[oi + 3];
      if (a <= 0) continue;
      this.p1(px, py, [o.d[oi], o.d[oi + 1], o.d[oi + 2]], a);
    }
  }
  shiftY(dy) {
    dy = Math.round(dy);
    if (!dy) return;
    const nd = new Float32Array(this.w * this.h * 4);
    const nt = new Uint8Array(this.w * this.h);
    for (let py = 0; py < this.h; py++) {
      const sy = py - dy;
      if (sy < 0 || sy >= this.h) continue;
      nd.set(this.d.subarray(sy * this.w * 4, (sy + 1) * this.w * 4), py * this.w * 4);
      nt.set(this.t.subarray(sy * this.w, (sy + 1) * this.w), py * this.w);
    }
    this.d = nd;
    this.t = nt;
  }
}

// 128×128 原生水墨云山、祥云与星辉微光背景（1px 细腻 Bayer 抖动）
function mountains(L, col, rnd, base, amp, inkA) {
  const p1 = rnd() * 6, p2 = rnd() * 6, f1 = 0.08 + rnd() * 0.05, f2 = 0.2 + rnd() * 0.08;
  const edge = darken(col, 0.25);
  for (let px = 0; px < PS; px++) {
    const lx = (px - 0.5) / 2;
    const ridge = (base - amp * (0.65 * Math.abs(Math.sin(lx * f1 + p1)) + 0.35 * Math.sin(lx * f2 + p2))) * 2;
    for (let py = Math.max(0, Math.ceil(ridge)); py < PS; py++) {
      const depth = (py - ridge) * 0.5;
      const a = inkA * Math.max(0.2, 1 - depth / 15);
      const q = Math.floor(a * 4 + bayer(px, py)) / 4;
      if (q <= 0) continue;
      const c = depth < 1.0 ? edge : ((((px >> 1) * 13 + (px & 1)) % 9 === 0 && depth < 6) ? edge : col);
      L.p1(px, py, c, Math.min(1, q));
    }
  }
}

function cloud(L, cx, cy, w, col, hi, a = 1) {
  const n = Math.max(2, Math.round(w / 5));
  for (let pass = 0; pass < 2; pass++) {
    const c = pass === 0 ? hi : col, off = pass === 0 ? -0.75 : 0;
    for (let i = 0; i < n; i++) {
      const ox = cx - w / 2 + (i + 0.5) * w / n, r = 2.2 + (i % 2) * 1.1, oy = cy - (i % 2) * 1.4;
      L.ell(ox, oy + off, r + 0.6, r, c, a);
    }
    L.rect1(Math.round((cx - w / 2) * 2), Math.round((cy + off) * 2), Math.round(w * 2), 3, c, a);
  }
}

function sparkle(L, x, y, c, big = false, a = 1) {
  const px = Math.round(x * 2 + 0.5), py = Math.round(y * 2 + 0.5);
  L.p1(px, py, '#ffffff', a);
  L.p1(px - 1, py, c, 0.88 * a); L.p1(px + 1, py, c, 0.88 * a);
  L.p1(px, py - 1, c, 0.88 * a); L.p1(px, py + 1, c, 0.88 * a);
  L.p1(px - 2, py, c, 0.5 * a); L.p1(px + 2, py, c, 0.5 * a);
  L.p1(px, py - 2, c, 0.5 * a); L.p1(px, py + 2, c, 0.5 * a);
  if (big) {
    L.p1(px - 3, py, c, 0.28 * a); L.p1(px + 3, py, c, 0.28 * a);
    L.p1(px, py - 3, c, 0.28 * a); L.p1(px, py + 3, c, 0.28 * a);
  }
}

function glow(L, x, y, r, c, a) {
  const pcx = x * 2 + 0.5, pcy = y * 2 + 0.5, pr = r * 2;
  for (let py = Math.max(0, Math.floor(pcy - pr)); py <= Math.min(L.h - 1, Math.ceil(pcy + pr)); py++) {
    for (let px = Math.max(0, Math.floor(pcx - pr)); px <= Math.min(L.w - 1, Math.ceil(pcx + pr)); px++) {
      const k = 1 - Math.hypot(px - pcx, py - pcy) / pr;
      if (k > 0) L.p1(px, py, c, (Math.ceil(k * 4) / 4) * a);
    }
  }
}

// 128×H 原生墨家青铜齿轮绘制（锐利 1px 轮齿！）
function gear(L, cx, cy, r, R, teeth = 8, a = 1, tag = 0, rot = 0) {
  const pcx = cx * 2 + 0.5, pcy = cy * 2 + 0.5, pr = r * 2, pro = pr + 2.2;
  for (let py = Math.max(0, Math.floor(pcy - pro)); py <= Math.min(L.h - 1, Math.ceil(pcy + pro)); py++) {
    for (let px = Math.max(0, Math.floor(pcx - pro)); px <= Math.min(L.w - 1, Math.ceil(pcx + pro)); px++) {
      const dx = px - pcx, dy = py - pcy, d = Math.hypot(dx, dy), th = Math.atan2(dy, dx) + rot;
      const edge = pr + (Math.cos(th * teeth) > 0.25 ? 2.2 : 0);
      if (d > edge || d < pr * 0.36) continue;
      const u = dx / pro, v = dy / pro;
      let c = u + v < -0.5 ? R.hi : u + v > 0.55 ? R.md : R.b;
      if (d < pr * 0.36 + 1.4) c = R.dk;
      L.p1(px, py, c, a, tag);
    }
  }
}

function drawBg(L, th, rnd) {
  const stops = [];
  for (let i = 0; i <= 12; i++) {
    const u = i / 12;
    stops.push(u < 0.5 ? mix(th.sky[0], th.sky[1], u * 2) : mix(th.sky[1], th.sky[2], (u - 0.5) * 2));
  }
  for (let py = 0; py < PS; py++) for (let px = 0; px < PS; px++) {
    const f = (1 - (px * 0.52 + py * 0.48) / (PS - 1)) * 12, i = Math.floor(f), fr = f - i;
    L.p1(px, py, fr > bayer(px, py) ? stops[Math.min(12, i + 1)] : stops[i]);
  }
  if (th.halo) {
    const [hc, ha, hr] = th.halo;
    for (let py = 0; py < PS; py++) for (let px = 0; px < PS; px++) {
      const k = Math.max(0, 1 - Math.hypot((px - 34) * 0.5, (py - 32) * 0.5) / hr) * ha;
      const q = Math.floor(k * 6 + bayer(px, py)) / 6;
      if (q > 0) L.p1(px, py, hc, q);
    }
  }
  if (th.far) mountains(L, th.far, rnd, 39, 7, 0.72);
  if (th.mist) {
    for (let py = 88; py < 104; py++) for (let px = 0; px < PS; px++) {
      if (bayer(px, py) < 0.52 - Math.abs(py - 96) * 0.05) L.p1(px, py, th.mist, 0.52);
    }
  }
  if (th.near) mountains(L, th.near, rnd, 51, 5.5, 0.92);
  if (th.clouds) {
    const [cc, ch] = th.clouds;
    // 让远云留在人物后方，错开肩头背具、鬓边和对话中的眼睛。
    const rise = rnd(), wisp = 6 + rnd() * 4;
    cloud(L, 7 + rnd() * 7, 9 + rise * 16, wisp, cc, ch, 0.43);
    if (rise < 0.74) cloud(L, 49 + rnd() * 9, 24 - rise * 19, 6 + rnd() * 8, cc, ch, 0.48);
  }
  const n = (th.count ?? 12) + 6;
  for (let i = 0; i < n; i++) {
    const px = 4 + Math.floor(rnd() * (PS - 8)), py = 4 + Math.floor(rnd() * 82), r = rnd();
    if (th.particles === 'stars') {
      if (r > 0.80) sparkle(L, (px - 0.5) / 2, (py - 0.5) / 2, th.pc, false, 0.85);
      else L.p1(px, py, r > 0.45 ? '#ffffff' : th.pc, 0.5 + r * 0.45);
    } else if (th.particles === 'embers') {
      L.p1(px, py + 26, r > 0.5 ? '#ffd27a' : th.pc, 0.88);
      L.p1(px, py + 25, th.pc, 0.45);
      if (r > 0.72) L.p1(px + 1, py + 24, th.pc, 0.35);
    } else {
      L.p1(px, py, th.pc, 0.82); L.p1(px + 1, py - 1, mix(th.pc, '#ffffff', 0.38), 0.75);
      L.p1(px - 1, py + 1, darken(th.pc, 0.25), 0.55);
    }
  }
}

// ───────────────────────── 128×128 宋韵原生人体绘制组件 ─────────────────────────
function faceW(y, f) {
  const t = y - f.top;
  if (t < -0.4 || y > f.chin + 0.4) return 0;
  if (t < 0.5) return Math.max(1, f.w - 3 + Math.max(0, t + 0.4) * 2.2);
  if (t < 1.5) return f.w - 1 + (t - 0.5);
  const js = f.chin - f.jaw;
  const cheek = Math.max(0, 1 - Math.abs(y - 33) / 5);
  const width = f.w + (f.id === 'pear' ? 2.7 * Math.max(0, 1 - Math.abs(y - 35.5) / 7)
    : f.id === 'diamond' ? 2.7 * cheek - 0.9
    : f.id === 'round' ? 0.9 * cheek
    : f.id === 'gaunt' ? -1.1 * Math.max(0, 1 - Math.abs(y - 36) / 3) : 0);
  if (y <= js) return width;
  const k = Math.min(1, Math.max(0, (y - js) / f.jaw));
  return Math.max(1.2, width * Math.pow(Math.max(0, 1 - Math.pow(k, f.jp || 1.8)), 0.7));
}

function drawFace(L, f, sk) {
  const py0 = Math.round(f.top * 2), py1 = Math.round(f.chin * 2 + 1);
  const isGaunt = f.id === 'gaunt';
  const isSquareOrBroad = f.id === 'square' || f.id === 'broad';
  for (let py = py0; py <= py1; py++) {
    const ly = (py - 0.5) / 2;
    const hw = faceW(ly, f) * 2;
    if (hw < 0.5) continue;
    const xL = Math.ceil(PAX - hw), xR = Math.floor(PAX + hw);
    for (let px = xL; px <= xR; px++) {
      const dr = xR - px, dl = px - xL;
      let c = sk.b;
      if (dr <= 2 || py >= py1 - 2) c = sk.md;
      else if (dr <= 5 && ly > f.chin - f.jaw + 1) c = sk.md;
      else if (isGaunt && ly > (f.eye ?? 29) + 5 && ly < f.chin - 2.5 && (dl <= 4 || dr <= 5)) c = sk.md;
      else if (isSquareOrBroad && ly > f.chin - 4.5 && ly < f.chin - 1.5 && dl >= 2 && dl <= 4) c = sk.hi;
      else if ((dl === 1 || dl === 2) && ly > f.top + 8.5 && ly < f.chin - 3) c = sk.hi;
      else if (dl >= 4 && dl <= 6 && ly >= (f.eye ?? 29) + 3.8 && ly <= (f.eye ?? 29) + 5.2) c = sk.hi;
      L.p1(px, py, c, 1, T_SKIN);
    }
  }
}

function drawNeck(L, f, sk, bottom = 52, halfW = 5) {
  const x0 = Math.round(PAX - halfW * 2 + 0.5), x1 = Math.round(PAX + halfW * 2 - 0.5);
  const y0 = Math.round((f.chin - 5) * 2), y1 = Math.round(bottom * 2 + 1);
  for (let py = y0; py <= y1; py++) {
    for (let px = x0; px <= x1; px++) {
      L.p1(px, py, px >= x1 - 4 ? sk.md : (px <= x0 + 1 ? sk.hi : sk.b), 1, T_NECK);
    }
  }
}

function neckShade(L, sk) {
  for (let py = 3; py < Math.min(L.h, 118); py++) for (let px = 40; px < 88; px++) {
    if (L.T1(px, py) !== T_NECK) continue;
    if (L.T1(px, py - 1) === T_SKIN || L.T1(px, py - 2) === T_SKIN) L.p1(px, py, sk.dk, 1, T_NECK);
    else if (L.T1(px, py - 3) === T_SKIN || L.T1(px, py - 4) === T_SKIN) L.p1(px, py, sk.md, 1, T_NECK);
    else if (L.T1(px - 1, py) === T_SKIN || L.T1(px + 1, py) === T_SKIN) L.p1(px, py, sk.md, 1, T_NECK);
  }
}

function drawEars(L, f, sk) {
  const E = (f.eye ?? 29) * 2, x0 = Math.round(PAX - f.w * 2 - 1.5);
  for (let py = E; py <= E + 9; py++) {
    const k = (py - E) / 9;
    const protrude = Math.sin(k * Math.PI) > 0.35 ? 3 : 2;
    for (let d = 0; d < protrude; d++) {
      const lx = x0 - d, rx = PS - 1 - lx;
      L.p1(lx, py, d === 1 && py >= E + 3 && py <= E + 6 ? sk.md : (d === 0 ? sk.b : sk.hi), 1, T_SKIN);
      L.p1(rx, py, d === protrude - 1 ? sk.dk : sk.md, 1, T_SKIN);
    }
  }
}

function blush(L, sk, E = 29, a = 0.42) {
  const cy = E + 6.1;
  L.ell(24.7, cy, 2.3, 1.15, (x, y, u, v) => (u * u + v * v < 0.72 ? sk.blush : null), a * 0.9, 0);
  L.ell(63 - 24.7, cy, 2.3, 1.15, (x, y, u, v) => (u * u + v * v < 0.72 ? sk.blush : null), a * 0.9, 0);
  L.s1(49, Math.round(cy * 2), '#fff0f2', a * 0.45);
}

function nose(L, sk, type = 'f', E = 29) {
  const ey = E * 2;
  if (type === 'f') {
    L.p1(63, ey + 10, sk.hi, 0.75); L.p1(63, ey + 11, sk.hi, 0.65);
    L.p1(64, ey + 12, sk.md, 0.95); L.p1(65, ey + 12, sk.md, 0.65);
    L.p1(64, ey + 13, sk.dk, 0.55);
  } else {
    L.p1(63, ey + 8, sk.hi, 0.85); L.p1(63, ey + 9, sk.hi, 0.85); L.p1(63, ey + 10, sk.hi, 0.7);
    L.p1(64, ey + 10, sk.md, 0.85); L.p1(64, ey + 11, sk.md, 0.95);
    L.p1(64, ey + 12, sk.dk, 0.95); L.p1(65, ey + 12, sk.dk, 0.8);
    L.p1(66, ey + 12, sk.md, 0.55); L.p1(62, ey + 12, sk.md, 0.45);
  }
}

function mouth(L, type, sk, y = 38) {
  const py = y * 2;
  const lip = mix(sk.dk, '#c43454', 0.44), lipHi = mix(sk.b, '#f48698', 0.34), dk = mix(sk.dk, '#3a0c1c', 0.48);
  if (type === 'soft') {
    L.p1(61, py, lip, 0.75); L.p1(62, py, lip, 0.95); L.p1(63, py + 1, dk, 0.95); L.p1(64, py + 1, dk, 0.95);
    L.p1(65, py, lip, 0.95); L.p1(66, py, lip, 0.75);
    L.p1(62, py + 2, lipHi, 0.85); L.p1(63, py + 2, lipHi, 0.95); L.p1(64, py + 2, lipHi, 0.95); L.p1(65, py + 2, lipHi, 0.85);
    L.p1(63, py + 3, sk.md, 0.45); L.p1(64, py + 3, sk.md, 0.45);
  } else if (type === 'smile') {
    L.p1(59, py - 1, lip, 0.75); L.p1(60, py, dk, 0.95); L.p1(61, py + 1, dk, 0.95);
    L.p1(62, py + 1, dk, 1); L.p1(63, py + 1, dk, 1); L.p1(64, py + 1, dk, 1); L.p1(65, py + 1, dk, 1);
    L.p1(66, py + 1, dk, 0.95); L.p1(67, py, dk, 0.95); L.p1(68, py - 1, lip, 0.75);
    L.p1(62, py + 2, lipHi, 0.55); L.p1(63, py + 2, lipHi, 0.65); L.p1(64, py + 2, lipHi, 0.65); L.p1(65, py + 2, lipHi, 0.55);
  } else if (type === 'smirk') {
    L.p1(60, py + 1, lip, 0.85); L.p1(61, py + 1, dk, 0.95); L.p1(62, py + 1, dk, 1);
    L.p1(63, py + 1, dk, 1); L.p1(64, py, dk, 1); L.p1(65, py, dk, 1);
    L.p1(66, py - 1, dk, 0.95); L.p1(67, py - 1, lip, 0.75); L.p1(68, py - 2, lip, 0.45);
    L.p1(62, py + 2, sk.md, 0.55); L.p1(63, py + 2, sk.md, 0.65); L.p1(64, py + 2, sk.md, 0.55);
  } else {
    for (let px = 60; px <= 67; px++) L.p1(px, py, dk, px === 60 || px === 67 ? 0.78 : 0.98);
    for (let px = 61; px <= 66; px++) L.p1(px, py + 1, sk.md, 0.55);
    L.p1(63, py + 2, sk.md, 0.45); L.p1(64, py + 2, sk.md, 0.45);
  }
}

// 14×12 原生 2× 高密动漫星眸点阵（弧形挑尾眼睫、层次渐变虹膜、2×2 主星芒 + 1×1 副星芒）
const EYE = {
  lotus: [
    '....llllll....', '...l......l...', 'LL.LLLLLLLLLl.', '.LLDDDDDDDllL.',
    '..wDHHDIIIwww.', '..sDHPPPIIwws.', '..sDIIPPiihss.', '...siiiggggl..',
    '....llgggl....', '.......ll.....',
  ],
  lynx: [
    'L.............', 'LL............', '.LLLllll......', '..LLLLLLLLL...',
    '..wDHHIPiIDL..', '..wDHiiPiiDwL.', '...wDiiPiiIs..', '...sDggPghs...',
    '....sIgggsl...', '.....lllll....',
  ],
  wry: [
    '..............', '........ll....', '.......llll...', '....LLLLLLLLL.',
    'LLLLLDDDDDIws.', '..lsDHIPPhis..', '...lsgiiiisl..', '.....llll.....',
    '.....lll......',
  ],
  starlit: [
    '.....llll.....', '...LLLLLLLL...', '..LLDDDDDDLL..', '..wDHHgggIDw..',
    '..wDHgPPPgDw..', '..wDgPPPPgIw..', '..sDIgPPPgDs..', '..sDihgggIDs..',
    '...lsgiiigs...', '.....llll.....',
  ],
  fem: [
    '....lllll.....',
    'LL............',
    '.LLLLLLLLLLl..',
    '..LLDDDDDDLLl.',
    '..wDHHDDIDDww.',
    '..wDHHDPPIDww.',
    '..wDIPPPPIIDw.',
    '..sDIIPPIIIDs.',
    '..sDiiPPihIDs.',
    '...sggggggis..',
    '....llgggl....',
    '..............',
  ],
  male: [
    '..............',
    '...llllll.....',
    '..LLLLLLLLLLl.',
    '..LLDDDDDDDLl.',
    '..wDHHDDIDDww.',
    '..wDIPPPPIIDw.',
    '..sDIIPPihIDs.',
    '...sDiiiigis..',
    '....llgggl....',
    '..............',
    '..............',
    '..............',
  ],
  sharp: [
    '..............',
    'LL............',
    'LLLLLLLLLLLLl.',
    '.LLLDDDDDDDLl.',
    '..wDHHDDIDDww.',
    '..wDIPPPPIIDw.',
    '..sDIIPPihIDs.',
    '...slggggils..',
    '.....lllll....',
    '..............',
    '..............',
    '..............',
  ],
  slit: [
    'LL............',
    '.LLL..........',
    '..LLLLLLLLLLl.',
    '..LLDDDHDDDLl.',
    '..wDDHHDPIDww.',
    '..wDIPPPPIIDw.',
    '..sDIIPPihIDs.',
    '...sggggggis..',
    '....llgggl....',
    '..............',
    '..............',
    '..............',
  ],
  smile: [
    '..............',
    '..............',
    '..............',
    '....LLLLLL....',
    '..LLll..llLL..',
    '.LL........LL.',
    '.l..........l.',
    '..............',
    '..............',
    '..............',
    '..............',
    '..............',
  ],
  kind: [
    '..............',
    '..............',
    '...LLLLLLLL...',
    '..LLLLLLLLLL..',
    '..wDDHHDPIDw..',
    '...sDiiPihs...',
    '....llgggl....',
    '..............',
    '..............',
    '..............',
    '..............',
    '..............',
  ],
  zen: [
    '..............',
    '..............',
    '..............',
    '..............',
    '..lLLLLLLLLl..',
    '..LLLLLLLLLL..',
    '...llllllll...',
    '..............',
    '..............',
    '..............',
    '..............',
    '..............',
  ],
  innocent: [
    '...lllllll....',
    '..LLLLLLLLLl..',
    '.LLDDDDDDDDLl.',
    '.wDHHDDDDIDww.',
    '.wDHHDPPPIDww.',
    '.wDIPPPPPIDww.',
    '.wDIIPPPPIDws.',
    '.sDiiPPihIDss.',
    '..sDgggggids..',
    '...llggggll...',
    '....llllll....',
    '..............',
  ],
  gentle: [
    '....lllll.....',
    '..LLLLLLLLLl..',
    '.LLDDDDDDDLLl.',
    '..wDHHDDIDww..',
    '..wDHHDPPIDw..',
    '..wDIPPPPIIDw.',
    '..sDIIPPihIDs.',
    '...sggggggis..',
    '...lllgglll...',
    '..............',
    '..............',
    '..............',
  ],
  fierce: [
    '..............',
    'LLL...........',
    '.LLLLLLLLLLLl.',
    '..LLDDDDDDDLl.',
    '.wwDHHDPIDwww.',
    '.wwDIPPPIDwww.',
    '..sDIIPihIDws.',
    '...sllggllls..',
    '.....lllll....',
    '..............',
    '..............',
    '..............',
  ],
  deep: [
    '..............',
    '...lllllll....',
    '..LLLLLLLLLLl.',
    '..LLDDDDDDDLl.',
    '..wDHHDDDDDww.',
    '..wDDPPPPDDDw.',
    '..sDIIPPihIDs.',
    '...sDiiiHigs..',
    '....llgggl....',
    '..............',
    '..............',
    '..............',
  ],
};

function eyePal(iris, lash, skin) {
  const R = ramp(iris, '#120820', '#fff8e8');
  return {
    L: lash, l: mix(lash, skin, 0.45), w: '#fbf8f6', s: '#dbd0dc',
    D: R.dk, I: R.b, i: R.lt, g: R.hi, P: mix(iris, '#000000', 0.74), H: '#ffffff', h: mix(R.hi, '#ffffff', 0.55),
  };
}

function drawEyes(L, pat, E, pal, gap = 0) {
  const py0 = (E - 1) * 2;
  for (let r = 0; r < pat.length; r++) for (let c = 0; c < pat[r].length; c++) {
    const ch = pat[r][c];
    if (ch === '.') continue;
    const px = 46 + c - gap, py = py0 + r;
    L.p1(px, py, pal[ch], 1, T_EYE);
    L.p1(PS - 1 - px, py, pal[ch], 1, T_EYE);
  }
}

// 128×128 精修曲线眉形（14 种全差异化控制点，平滑光栅化）
const BROW = {
  crest: { pts: [[46, 52], [49, 47], [52, 47], [58, 51], [60, 53]], thick: 3 },
  slope: { pts: [[46, 55], [49, 54], [54, 50], [58, 48], [60, 48]], thick: 1 },
  brush: { pts: [[46, 50], [49, 51], [54, 52], [58, 52], [60, 51]], thick: 3 },
  wing:  { pts: [[46, 46], [52, 50], [48, 51], [53, 51], [60, 52]], thick: 2 },
  fem:     { pts: [[47, 52], [50, 50], [54, 50], [58, 51], [60, 52]], thick: 1 },
  bold:    { pts: [[47, 51], [50, 49], [54, 49], [58, 50], [60, 51]], thick: 2 },
  sword:   { pts: [[46, 47], [49, 48], [53, 49], [57, 51], [60, 52]], thick: 2 },
  angry:   { pts: [[46, 46], [50, 48], [54, 50], [58, 52], [60, 54]], thick: 2 },
  gentle:  { pts: [[47, 51], [51, 51], [55, 51], [59, 51], [60, 51]], thick: 1 },
  thick:   { pts: [[46, 52], [49, 50], [54, 50], [58, 51], [60, 52]], thick: 3 },
  dot:     { pts: [[50, 51], [53, 50], [56, 50], [58, 51]], thick: 2 },
  arched:  { pts: [[46, 51], [49, 47], [53, 48], [57, 50], [60, 51]], thick: 1 },
  elder:   { pts: [[44, 55], [47, 52], [52, 50], [56, 50], [60, 52]], thick: 2 },
  flame:   { pts: [[45, 45], [48, 47], [52, 49], [57, 51], [60, 53]], thick: 2, flare: true },
};

function drawBrows(L, spec, c, dy = 0, scarred = false) {
  const { pts, thick, flare } = spec;
  const oy = dy * 2;
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
    const steps = Math.max(2, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
    for (let s = 0; s <= steps; s++) {
      const t = s / steps;
      const px = Math.round(x0 + (x1 - x0) * t), py = Math.round(y0 + (y1 - y0) * t) + oy;
      const isTip = (i === 0 && s === 0) || (i === pts.length - 2 && s === steps);
      L.p1(px, py, c, isTip ? 0.72 : 1, T_EYE);
      if (thick >= 2 && !isTip) L.p1(px, py + 1, c, 0.92, T_EYE);
      if (thick >= 3 && !isTip && i >= 1 && i <= pts.length - 3) L.p1(px, py - 1, c, 0.78, T_EYE);
      if (!(scarred && px >= 51 && px <= 53)) {
        const mx = PS - 1 - px;
        L.p1(mx, py, c, isTip ? 0.72 : 1, T_EYE);
        if (thick >= 2 && !isTip) L.p1(mx, py + 1, c, 0.92, T_EYE);
        if (thick >= 3 && !isTip && i >= 1 && i <= pts.length - 3) L.p1(mx, py - 1, c, 0.78, T_EYE);
      }
    }
  }
  if (flare) {
    for (const [px, py] of [[44, 44], [45, 43], [47, 45], [48, 44]]) {
      L.p1(px, py + oy, c, 0.9, T_EYE);
      L.p1(PS - 1 - px, py + oy, c, 0.9, T_EYE);
    }
  }
}

function hairFront(L, H) {
  const pal = H.pal, cy = H.cy ?? 24, rx = H.rx ?? 14, ry = H.ry ?? 13, faceHalf = H.faceHalf ?? 10.5;
  const prof = lx => {
    let b1 = H.base ?? 19, b2 = -99;
    for (const [locX, ty, sl] of H.locks) {
      const v = ty - Math.abs(lx - locX) * (sl ?? 1.6);
      if (v > b1) { b2 = b1; b1 = v; } else if (v > b2) b2 = v;
    }
    const ad = Math.abs(lx - AX);
    // 保留斜刘海的单侧遮挡，其余发束在眉弓附近自然转向鬓角。
    if (!H.coverEye && ad < faceHalf) {
      const lift = 23.0 + Math.max(0, ad - 7.1) * 1.85 + Math.max(0, 3.7 - ad) * 0.94 + 0.65 * Math.cos(lx * 1.7);
      b1 = Math.min(b1, lift);
      b2 = Math.min(b2, lift - 2.3);
    }
    if (ad > faceHalf) {
      const side = H.sideLen - Math.max(0, ad - (rx - 2.5)) * 2.2;
      if (side > b1) { b2 = -99; b1 = side; }
    }
    return [b1, b2];
  };
  for (let px = 0; px < PS; px++) {
    const lx = (px - 0.5) / 2;
    const [b1, b2] = prof(lx);
    for (let py = 0; py < PS; py++) {
      const ly = (py - 0.5) / 2;
      if (ly >= b1) break;
      const nx = (lx - AX) / rx, ny = (ly - cy) / ry, ad = Math.abs(lx - AX);
      const inE = nx * nx + ny * ny <= 1;
      if (!(inE || (ly >= cy && ad <= rx - 0.5))) continue;
      let c = pal.b;
      const ring = cy - ry * 0.62 + nx * nx * ry * 0.32;
      if (nx > 0.42) c = pal.md;
      if (nx < -0.55 && ny < 0.25) c = pal.lt;
      const dy = ly - ring;
      if (Math.abs(dy) < 0.72 && ((px + 1) % 7 !== 0) && nx < 0.75 && nx > -0.9) c = pal.hi;
      else if (Math.abs(dy) < 1.45 && nx < 0.6 && nx > -0.85 && c !== pal.md) c = pal.lt;
      if (ly < ring - 1 && (px * 3 + py) % 11 === 0) c = pal.md;
      if (b1 - ly <= 0.95) c = pal.md;
      if (b2 > -90 && Math.abs(b1 - b2) < 2.1 && b1 - ly < 5 && ly > cy - 7) c = pal.dk;
      if (nx * nx + ny * ny > 0.87 && nx > 0.2 && ny < 0.3) c = pal.dk;
      L.p1(px, py, c, 1, T_HAIRF);
    }
  }
}

function castShadow(L, sk, hair) {
  for (let py = Math.min(L.h - 1, 112); py >= 2; py--) for (let px = 0; px < L.w; px++) {
    if (L.T1(px, py) === T_SKIN && (L.T1(px, py - 1) === T_HAIRF || L.T1(px, py - 2) === T_HAIRF)) {
      L.p1(px, py, sk.md, L.T1(px, py - 1) === T_HAIRF ? 0.95 : 0.52);
      if (L.T1(px, py - 1) === T_HAIRF) L.p1(px, py - 1, hair.dk, 0.88);
    }
  }
}

function hairBack(L, pal, inside) {
  for (let py = 0; py < L.h; py++) {
    const ly = (py - 0.5) / 2;
    for (let px = 0; px < L.w; px++) {
      const lx = (px - 0.5) / 2;
      if (!inside(lx, ly)) continue;
      const xx = px + Math.round(Math.sin(ly * 0.22) * 2.4);
      const s = (xx * 7 + ((py / 6) | 0)) % 9;
      let c = pal.md;
      if (s === 0 || s === 1) c = pal.dk; else if ((s === 4 || s === 5) && py % 7 !== 0) c = pal.b;
      if (lx > AX + 9) c = s < 2 ? pal.xd : pal.dk;
      if (lx < AX - 11 && s === 3) c = pal.lt;
      L.p1(px, py, c, 1, T_HAIRB);
    }
  }
}

// 128×H 背面丝滑柔光后发（细腻发丝圆柱体光影 + 天使光环）
function hairNorthCrown(L, pal, inside) {
  for (let py = 0; py < L.h; py++) {
    const ly = (py - 0.5) / 2;
    for (let px = 0; px < L.w; px++) {
      const lx = (px - 0.5) / 2;
      if (!inside(lx, ly)) continue;
      const nx = (lx - AX) / 13.5;
      let c = pal.b;
      if (nx < -0.58 && ly < 38) c = pal.lt;
      else if (nx > 0.62) c = pal.dk;
      else if (nx > 0.28) c = pal.md;
      const ring = 17.5 + nx * nx * 3.8;
      const dy = ly - ring;
      if (Math.abs(dy) < 0.78 && Math.abs(nx) < 0.78 && ((px + 1) % 7 !== 0)) c = pal.hi;
      else if (Math.abs(dy) < 1.55 && Math.abs(nx) < 0.72 && c === pal.b) c = pal.lt;
      if (ly > 26) {
        const wave = px + Math.round(Math.sin(ly * 0.16) * 2.0);
        if (wave % 9 === 0 && ly > 30) c = (c === pal.dk) ? pal.dk : pal.md;
        else if (wave % 9 === 4 && nx < 0.2 && ly < 44) c = pal.lt;
      }
      if (!inside(lx, ly + 0.8) || !inside(lx, ly + 1.5)) c = pal.md;
      L.p1(px, py, c, 1, T_HAIRB);
    }
  }
}

const longHair = (hw0, flare, end, top = 11) => (lx, ly) => {
  if (ly < top || ly > end) return false;
  const ad = Math.abs(lx - AX);
  if (ly < 24) { const ny = (ly - 24) / 13; return (ad / (hw0 + 0.5)) ** 2 + ny * ny <= 1; }
  const hw = hw0 + (ly - 24) * flare + Math.sin(ly * 0.45 + (lx < AX ? 0 : 1.7)) * 0.8;
  if (ad > hw) return false;
  if (ly > end - 3 && (Math.abs(Math.floor(lx * 2) * 7) % 5) < (ly - (end - 3)) * 1.6) return false;
  return true;
};

function strand(L, pal, x0, y0, len, dir, w0 = 3, wave = 1.5) {
  const steps = Math.max(4, Math.round(len * 2));
  for (let i = 0; i <= steps; i++) {
    const k = i / steps, py = Math.round(y0 * 2 + i);
    const xc = (x0 + dir * (Math.sin(k * Math.PI * 0.9) * wave + k * 1.2)) * 2 + 0.5;
    const w = Math.max(1, Math.round(w0 * 2 * (1 - k * 0.65)));
    const xs = Math.round(xc - (w - 1) / 2 + (dir > 0 ? 0.01 : -0.01));
    for (let j = 0; j < w; j++) {
      let c = pal.b;
      if (j === 0) c = dir < 0 ? pal.lt : pal.b;
      if (j === w - 1 && w > 1) c = dir < 0 ? pal.md : pal.dk;
      if (k > 0.86) c = pal.md;
      if (i % 13 === 5 && j === 0) c = pal.hi;
      L.p1(xs + j, py, c, 1, T_HAIRF);
    }
  }
}

const BODY_HW = [9, 13, 16, 18, 20, 21, 22, 23, 24, 24, 25, 25, 26, 26, 26, 27, 27, 27, 27, 28];
function bodyHW(t, extra) {
  const ct = Math.max(0, Math.min(BODY_HW.length - 1, t));
  const i0 = Math.floor(ct), i1 = Math.min(BODY_HW.length - 1, i0 + 1), fr = ct - i0;
  return Math.max(8, BODY_HW[i0] + (BODY_HW[i1] - BODY_HW[i0]) * fr + extra);
}

function drawBody(L, b) {
  const top = b.top ?? 46, R = b.robe, T = b.trim, I = b.inner, extra = b.wide ?? 0;
  const crossT = 12 / (0.78 + 0.66);
  for (let py = top * 2; py < PS; py++) {
    const ly = (py - 0.5) / 2, t = ly - top, hw = bodyHW(t, extra);
    const xL = Math.max(0, Math.ceil(PAX - hw * 2)), xR = Math.min(PS - 1, Math.floor(PAX + hw * 2));
    for (let px = xL; px <= xR; px++) {
      const lx = (px - 0.5) / 2, ex = lx - AX, ax = Math.abs(ex);
      let ct = 0;
      while (ct < t && bodyHW(ct, extra) < ax + 0.35) ct += 0.5;
      const fromTop = t - ct;
      let c = R.b;
      if (fromTop <= 0.45 && ax > 5) c = R.hi; else if (fromTop <= 2.0 && ax > 6) c = R.lt;
      if (ex > hw - 2.4) c = R.md;
      if (ex > hw - 1.2) c = R.dk;
      if (ex < -hw + 1.3) c = R.md;
      if (t > 7 && Math.abs(ax - (hw - 6.5)) < 0.45) c = ex > 0 ? R.dk : R.md;
      if (t > 9 && (px * 3 + py) % 15 === 0 && ax < hw - 8 && ax > 8) c = R.md;
      if (b.style === 'cross') {
        const O = AX + 6 - t * 0.78, U = AX - 6 + t * 0.66, dO = lx - O, dU = U - lx;
        if (dO >= -0.4 && dO < 2.35) {
          c = dO < 0.45 ? T.hi : dO < 1.45 ? T.b : T.md;
          if (b.pattern && dO >= 0.45 && dO < 1.45 && (py % 5 === 0)) c = T.hi;
        } else if (t < crossT && dU >= -0.4 && dU < 2.35) {
          c = dU < 0.45 ? T.lt : dU < 1.45 ? T.b : T.md;
          if (b.pattern && dU >= 0.45 && dU < 1.45 && (py % 5 === 0)) c = T.lt;
        } else if (t < crossT && lx > U && lx < O) {
          if (lx - U < 2.1 || O - lx < 2.1) c = (O - lx < 2.1) ? I.md : I.b;
          else if (L.T1(px, py) === T_NECK && ly < top + 5) continue;
          else c = I.dk;
        } else if (t >= crossT && dO >= -1.35 && dO < -0.4) c = R.md;
      }
      L.p1(px, py, c, 1, T_CLOTH);
    }
  }
  if (b.style === 'mandarin') {
    for (let py = (top - 2) * 2; py <= (top + 1) * 2 + 1; py++) for (let px = 52; px <= 75; px++) {
      L.p1(px, py, py <= (top - 2) * 2 + 1 ? T.hi : (px > 66 ? T.md : T.b), 1, T_CLOTH);
    }
    for (let px = 60; px <= 67; px++) L.p1(px, (top + 1) * 2 + 1, I.b, 1, T_CLOTH);
    L.line1(64, (top + 2) * 2, 80, (top + 10) * 2, T.b, 1, T_CLOTH);
    L.line1(65, (top + 2) * 2, 81, (top + 10) * 2, T.md, 1, T_CLOTH);
    L.line1(63, (top + 2) * 2, 79, (top + 10) * 2, R.dk, 1, T_CLOTH);
    for (let py = (top + 10) * 2; py < PS; py++) {
      L.p1(80, py, T.b, 1, T_CLOTH); L.p1(81, py, T.md, 1, T_CLOTH); L.p1(79, py, R.dk, 1, T_CLOTH);
    }
    for (const [x, y] of [[34, top + 4], [37, top + 7], [40, top + 11], [40, top + 15]]) {
      const px = x * 2, py = y * 2;
      L.rect1(px - 3, py, 7, 2, T.md, 1, T_ACC);
      L.rect1(px - 2, py, 5, 1, T.hi, 1, T_ACC);
      L.p1(px, py, T.lt, 1, T_ACC);
    }
  }
}

function pauldrons(L, M, opt) {
  for (const side of [-1, 1]) {
    const cx = AX + side * opt.dx;
    for (let k = 2; k >= 0; k--) {
      const cy = opt.top + k * 3, rx = opt.rx - k * 0.8, ry = opt.ry - k * 0.5;
      L.ell(cx, cy, rx, ry, (x, y, u, v) => {
        let c = M.b;
        if (v < -0.55) c = M.hi; else if (v < -0.2) c = M.lt;
        if (v > 0.6) c = M.dk; else if (v > 0.3) c = M.md;
        if (side > 0 && u > 0.25 && v > -0.3) c = v > 0.3 ? M.xd : M.dk;
        if (side < 0 && u < -0.7) c = M.md;
        if (opt.edge && u * u + v * v > 0.7 && v > 0.15) c = (side > 0 && u > 0.3) ? opt.edge.md : opt.edge.b;
        return c;
      }, 1, T_CLOTH);
    }
    L.p1((cx - side * 2) * 2 + 0.5, (opt.top - opt.ry + 2) * 2 + 0.5, opt.rivet || '#f0c860', 1, T_ACC);
    L.p1((cx + side * 3) * 2 + 0.5, (opt.top - opt.ry + 3) * 2 + 0.5, opt.rivet || '#f0c860', 1, T_ACC);
  }
}

function scalePlate(L, M, top, hwFn, ridge) {
  for (let py = top * 2; py < PS; py++) {
    const ly = (py - 0.5) / 2, hw = hwFn(ly);
    for (let px = Math.max(0, Math.ceil(PAX - hw * 2)); px <= Math.min(PS - 1, Math.floor(PAX + hw * 2)); px++) {
      const lx = (px - 0.5) / 2;
      const band = Math.floor((py - top * 2) / 5), off = band % 2 ? 3 : 0, ry = (py - top * 2) % 5, cx = (px + off) % 6;
      let c = M.b;
      if (ry === 0) c = cx === 0 ? M.md : M.lt;
      else if (ry === 4) c = M.md;
      if (cx === 0 && ry >= 1 && ry <= 3) c = M.dk;
      if (lx > AX + hw - 1.8) c = M.dk;
      if (ridge && (px === 63 || px === 64)) c = px === 63 ? M.hi : M.lt;
      L.p1(px, py, c, 1, T_CLOTH);
    }
  }
}

function finishChar(C, rim, rimA) {
  const src = C.d.slice();
  const a = (px, py) => (px < 0 || py < 0 || px >= PS || py >= PS) ? 1 : src[(py * PS + px) * 4 + 3];
  for (let py = 0; py < PS; py++) for (let px = 0; px < PS; px++) {
    if (a(px, py) < 0.5) continue;
    const emptyL = a(px - 1, py) < 0.5, emptyT = a(px, py - 1) < 0.5;
    const emptyR = a(px + 1, py) < 0.5, emptyB = a(px, py + 1) < 0.5;
    if (emptyL || (emptyT && a(px - 1, py - 1) < 0.5)) {
      C.p1(px, py, rim, rimA);
    } else if (emptyR || emptyB) {
      // 1px 内缘微暗轮廓压边：保持 128×128 锐利 1px 描边，同时保证缩略图缩放零断边
      C.p1(px, py, '#0a0612', 0.22);
    }
  }
  const adds = [];
  for (let py = 0; py < PS; py++) for (let px = 0; px < PS; px++) {
    if (a(px, py) >= 0.5) continue;
    for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) {
      const nx = px + dx, ny = py + dy;
      if (nx < 0 || ny < 0 || nx >= PS || ny >= PS || src[(ny * PS + nx) * 4 + 3] < 0.5) continue;
      const i = (ny * PS + nx) * 4;
      adds.push([px, py, mix(darken([src[i], src[i + 1], src[i + 2]], 0.58), '#120a16', 0.52)]);
      break;
    }
  }
  for (const [px, py, c] of adds) C.p1(px, py, c, 0.96);
}

// ───────────────────────── 模块化基因 -> 64×64 调色包 ─────────────────────────
function buildPortraitPack(rawAp) {
  const ap = normalizeAppearance(rawAp);
  const isFem = ap.gender === 'F';
  const lineage = LINEAGES[ap.lineageIdx] || LINEAGES[0];
  const lin = lineage.id;
  const body = BODY_TYPES[ap.bodyIdx] || BODY_TYPES[1];
  const faceDef = FACE_SHAPES[ap.faceIdx] || FACE_SHAPES[0];
  const skinDef = SKIN_TONES[ap.skinIdx] || SKIN_TONES[1];
  const hairDef = HAIR_STYLES[ap.hairIdx] || HAIR_STYLES[0];
  const hairColDef = HAIR_COLORS[ap.hairColIdx] || HAIR_COLORS[0];
  const browDef = EYEBROW_STYLES[ap.browIdx] || EYEBROW_STYLES[0];
  const eyeDef = EYE_STYLES[ap.eyeIdx] || EYE_STYLES[0];
  const eyeColDef = EYE_COLORS[ap.eyeColIdx] || EYE_COLORS[0];
  const feat = FACIAL_FEATURES[ap.featIdx] || FACIAL_FEATURES[0];
  const outDef = OUTFIT_STYLES[ap.outfitIdx] || OUTFIT_STYLES[0];

  const hair = ramp(hairColDef.hex, darken(hairColDef.hex, 0.78), mix(hairColDef.hex, '#eef4ff', 0.65));
  const sk = makeSkinPal(skinDef.hex);
  const robe = ramp(outDef.primary, mix(outDef.primary, '#0a0818', 0.72), mix(outDef.primary, '#fff8e8', 0.58));
  const trim = ramp(outDef.trim, mix(outDef.trim, '#241408', 0.68), '#fffaf0');
  const inner = ramp('#f2f4f8', '#526078', '#ffffff');
  const iron = ramp('#4a5468', '#0a0e18', '#d6e2f6');
  const maskIron = ramp('#2b3342', '#0a0d16', '#9cb2cc');
  const cape = ramp(mix(outDef.primary, '#1b202d', 0.55), '#080910', mix(outDef.trim, '#c8d4e8', 0.35));
  const bamboo = ramp('#c89c54', '#38200a', '#fff0be');
  const bronze = ramp('#c08a3a', '#3a1a08', '#fff0c0');
  const foxFur = hairColDef.id === 'ink' ? ramp('#b8442a', '#2c0a06', '#ffe4cc') : hair;
  const tigerFur = hairColDef.id === 'ink' ? ramp('#d89c4a', '#3b1e08', '#fff0c4') : hair;
  const snowFur = ramp('#edeae1', '#4d5361', '#ffffff');
  const horn = hairColDef.id === 'cinnabar'
    ? ramp('#dc604a', '#3c0c12', '#ffe0b4')
    : ((hairColDef.id === 'indigo' || hairColDef.id === 'plum' || hairColDef.id === 'frost')
      ? ramp('#64d4f0', '#0a2e50', '#f0ffff')
      : ramp('#5fd8a6', '#0c3e36', '#f2fff6'));
  // 太虚羽裔青鸾仙翎色阶（青翠月银过渡流光）
  const feather = ramp(mix('#62e0ce', eyeColDef.hex, 0.18), '#114456', '#f4fffd');
  // 天工偃甲白玉青瓷肌理
  const porcelain = {
    hi: '#ffffff',
    b: '#efe9dc',
    md: '#d2ccc0',
    dk: '#9a948a',
    blush: '#aadcd4',
  };
  const eyeGlint = eyeColDef.id === 'obsidian' ? '#7ff4ff' : mix(eyeColDef.hex, '#ffffff', 0.62);
  const jiouIris = eyeColDef.id === 'obsidian' ? '#2cc8bc' : mix(eyeColDef.hex, '#52f0e0', 0.25);
  const plume = ramp(mix(outDef.trim, eyeColDef.hex, 0.42), '#1a1228', eyeGlint);

  const faceSpecMap = {
    heart:   { id: 'heart',   top: 17,   chin: 41.3, w: 12.3, jaw: 10, jp: 1.25, eye: 29 },
    long:    { id: 'long',    top: 16,   chin: 44.8, w: 10.0, jaw: 6,  jp: 2.10, eye: 29 },
    pear:    { id: 'pear',    top: 18,   chin: 42.8, w: 11.6, jaw: 7,  jp: 2.40, eye: 29 },
    diamond: { id: 'diamond', top: 16.5, chin: 43.6, w: 11.6, jaw: 10, jp: 1.10, eye: 29 },
    oval:   { id: 'oval',   top: 17.0, chin: 42.0, w: 11.0, jaw: 8.0,  jp: 1.75, eye: 29 },
    square: { id: 'square', top: 17.0, chin: 42.0, w: 12.2, jaw: 5.5,  jp: 3.20, eye: 29 },
    sharp:  { id: 'sharp',  top: 17.0, chin: 43.5, w: 10.6, jaw: 10.5, jp: 1.35, eye: 29 },
    round:  { id: 'round',  top: 18.0, chin: 41.2, w: 12.4, jaw: 7.5,  jp: 2.15, eye: 29 },
    gaunt:  { id: 'gaunt',  top: 17.0, chin: 43.0, w: 9.8,  jaw: 9.0,  jp: 1.65, eye: 29 },
    broad:  { id: 'broad',  top: 16.5, chin: 42.8, w: 13.0, jaw: 6.0,  jp: 3.30, eye: 29 },
  };
  // 鼻梁、唇形和眼距由同一存档种子推导，改头发或换装不会改变骨相。
  const genes = Math.imul(ap.seed ^ (ap.seed >>> 11), 0x45d9f3b) >>> 0;
  const baseFaceSpec = {
    ...(faceSpecMap[faceDef.id] || faceSpecMap.oval),
    bridge: (genes >>> 13) & 3,
    // 向宽颊和窄颊各偏一个像素，保留同脸型间的个体差异。
    eyeGap: ((genes >>> 20) % 3) - 1 + (['square','broad','round'].includes(faceDef.id)
      ? 1 : ['gaunt','long','sharp'].includes(faceDef.id) ? -1 : 0),
    lips: (genes >>> 24) & 3,
  };
  const f = lin === 'juxiong'
    ? { ...baseFaceSpec, w: Math.min(13.8, baseFaceSpec.w + 0.8), jp: Math.max(baseFaceSpec.jp, 2.4) }
    : baseFaceSpec;

  // 背景配色由衣袍色与灵裔气质自动推演（保持宋韵低饱和雅致）
  const sky0 = mix(outDef.primary, '#0a0e18', 0.78);
  const sky1 = mix(outDef.primary, '#182436', 0.52);
  const sky2 = mix(outDef.primary, '#bbcccf', 0.65);
  const rim = mix(outDef.trim, '#fff8e8', 0.45);
  const bg = {
    sky: [sky0, sky1, sky2],
    halo: [rim, 0.30, 26],
    far: mix(sky1, '#101824', 0.35),
    near: mix(sky0, '#070910', 0.42),
    mist: mix(sky2, '#edf4f8', 0.36),
    clouds: [mix(sky2, '#dce6f0', 0.4), mix(rim, '#ffffff', 0.6)],
    particles: (outDef.id === 'alchemy_red' || outDef.id === 'crimson_armor' || lin === 'tiger_yaoxiu' || lin === 'juxiong') ? 'embers'
      : ((outDef.id === 'noble_purple' || outDef.id === 'starship_gold' || lin === 'lingyu' || lin === 'jiou' || lin === 'xuanjia') ? 'stars' : 'leaves'),
    pc: rim,
    count: 11,
  };

  const BODY_SPEC_MAP = {
    stocky:       { id: 'stocky',       wide:  3.3, shW: 19.0, trW: 17.5, skW: 18.5, slW: 7.0, yOff:  4, neckW: 6.5 },
    willowy:      { id: 'willowy',      wide: -3.8, shW: 12.5, trW:  9.0, skW: 14.0, slW: 4.5, yOff: -3, neckW: 3.8 },
    strongback:   { id: 'strongback',   wide:  2.8, shW: 20.0, trW: 11.0, skW: 13.5, slW: 7.0, yOff: -2, neckW: 5.5, athleticWrap: true },
    slim:         { id: 'slim',         wide: -2.0, shW: 13.0, trW: 10.0, skW: 13.0, slW: 5.0, yOff: -2, neckW: 4.2 },
    balanced:     { id: 'balanced',     wide:  0.0, shW: 15.0, trW: 12.0, skW: 15.0, slW: 6.0, yOff:  0, neckW: 5.0 },
    burly:        { id: 'burly',        wide:  2.5, shW: 19.0, trW: 16.0, skW: 18.0, slW: 7.0, yOff:  0, neckW: 6.2 },
    petite:       { id: 'petite',       wide: -2.6, shW: 12.0, trW:  9.5, skW: 12.5, slW: 5.0, yOff:  4, neckW: 4.0 },
    grand_robe:   { id: 'grand_robe',   wide:  1.8, shW: 16.0, trW: 14.0, skW: 19.0, slW: 10.0, yOff: 0, neckW: 5.0, grandSleeve: true },
    agile_beast:  { id: 'agile_beast',  wide: -0.6, shW: 15.5, trW: 10.5, skW: 14.0, slW: 5.5, yOff: -1, neckW: 4.8, athleticWrap: true },
    giant_ursine: { id: 'giant_ursine', wide:  3.8, shW: 21.0, trW: 18.0, skW: 20.0, slW: 8.0, yOff: -3, neckW: 6.8 },
    mech_chassis: { id: 'mech_chassis', wide:  1.2, shW: 17.5, trW: 13.0, skW: 15.5, slW: 6.0, yOff: -1, neckW: 5.2, mechJoints: true },
  };
  const bodySpec = BODY_SPEC_MAP[body.id] || BODY_SPEC_MAP.balanced;
  const bodyExtra = lin === 'juxiong' ? Math.max(2.6, bodySpec.wide + 1.0) : bodySpec.wide;

  return {
    ap, isFem, lineage, lin, body, bodySpec, bodyExtra, faceDef, f, sk, hairDef, hair, browDef, eyeDef, eyeColDef, eyeGlint, jiouIris,
    feat, outDef, robe, trim, inner, iron, maskIron, cape, bamboo, bronze, foxFur, tigerFur, snowFur, horn, feather, porcelain, plume, bg, rim,
  };
}

// 平滑多段曲线插值（狐尾/虎尾/龙尾）
function samplePolyline(pts, step = 1.1) {
  const out = [];
  if (!pts.length) return out;
  out.push(pts[0]);
  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / step));
    for (let j = 1; j <= n; j++) {
      const t = j / n;
      out.push([x0 + (x1 - x0) * t, y0 + (y1 - y0) * t]);
    }
  }
  return out;
}

function drawTailCurve(L, pts, r0, r1, colFn) {
  const dense = samplePolyline(pts, 1.1);
  for (let i = 0; i < dense.length; i++) {
    const k = dense.length > 1 ? i / (dense.length - 1) : 0;
    const [cx, cy] = dense[i];
    const r = r0 + (r1 - r0) * k;
    L.ell(cx, cy, r, r * 0.92, (x, y, u, v) => colFn(x, y, u, v, k, i), 1, T_ACC);
  }
}

function drawFoxTail(L, P, pts, r0, r1) {
  const fur = P.foxFur;
  const tip = mix(fur.hi, '#fff8ec', 0.72), tipMd = mix(fur.lt, '#f6e4cc', 0.55);
  drawTailCurve(L, pts, r0, r1, (x, y, u, v, k) => {
    if (k > 0.73) return (u + v < 0.18) ? tip : tipMd;
    if (u + v < -0.45) return fur.hi;
    if (u + v < 0.12) return fur.lt;
    if (u + v > 0.55) return fur.dk;
    return fur.b;
  });
}

function drawTigerTail(L, P, pts, r0, r1) {
  const fur = P.tigerFur, st = darken(fur.xd, 0.45);
  drawTailCurve(L, pts, r0, r1, (x, y, u, v, k) => {
    if (Math.floor(k * 9) % 2 === 1 && k > 0.08 && k < 0.92) return u + v < -0.2 ? mix(st, fur.md, 0.35) : st;
    return u + v < -0.35 ? fur.lt : (u + v > 0.45 ? fur.dk : fur.b);
  });
}

function drawDragonTail(L, P, pts, r0, r1) {
  const { horn } = P;
  drawTailCurve(L, pts, r0, r1, (x, y, u, v, k, i) => {
    if (v < -0.58 && (i % 4 < 2)) return GOLD.hi;
    if ((x + y) % 4 === 0 && k > 0.1) return horn.md;
    return u + v < -0.3 ? horn.lt : (u + v > 0.45 ? horn.dk : horn.b);
  });
}

// ── 太虚羽裔：128×128 原生耳畔青鸾感气羽翎（三叠舒展羽翼，1px 细腻羽枝！） ──
function drawFeatherPlumeStroke(L, x0, y0, x1, y1, arch, wMax, pal, tipCol) {
  const px0 = x0 * 2 + 0.5, py0 = y0 * 2 + 0.5, px1 = x1 * 2 + 0.5, py1 = y1 * 2 + 0.5;
  const dx = px1 - px0, dy = py1 - py0;
  const len = Math.hypot(dx, dy) || 1;
  const steps = Math.max(24, Math.ceil(len * 1.5));
  let nx = -dy / len, ny = dx / len;
  if (ny > 0) { nx = -nx; ny = -ny; }
  const arch2 = arch * 2, wMax2 = wMax * 2;
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const cx = px0 + dx * t + nx * Math.sin(t * Math.PI) * arch2;
    const cy = py0 + dy * t + ny * Math.sin(t * Math.PI) * arch2;
    const halfW = wMax2 * Math.sin(Math.pow(t, 0.72) * Math.PI * 0.92) + (1 - t) * 0.85;
    for (let s = -halfW; s <= halfW; s += 0.55) {
      const px = cx + nx * s, py = cy + ny * s;
      let c = pal.b;
      if (t > 0.78) c = tipCol;
      else if (s > halfW * 0.35) c = pal.hi;
      else if (s > -halfW * 0.15) c = t < 0.25 ? GOLD.hi : pal.lt;
      else if (s < -halfW * 0.45) c = pal.dk;
      else c = pal.md;
      L.p1(px, py, c, 1, T_ACC);
    }
    if (t > 0.08 && t < 0.78) L.p1(cx, cy, t < 0.26 ? GOLD.hi : '#e8fffb', 0.9, T_ACC);
  }
}

function drawLingyuEarPlumes(L, F, P, dir) {
  const { feather } = P;
  const tipCol = '#f6fffd';
  if (dir === 'east' || dir === 'west') {
    const s = dir === 'east' ? 1 : -1;
    const xOf = dx => AX + s * dx;
    // 正统国风横颜耳翼：远侧羽尖仅在头顶后上方微露（同样向后上掠起，绝不向前戳出额头！）
    drawFeatherPlumeStroke(L, xOf(1.2), 20.5, xOf(-7.8), 11.2, 1.2, 1.25, feather, tipCol);
    // 近侧耳后三叠青鸾羽翼：起自耳廓后缘(-2.8)优雅向后上方舒展！
    drawFeatherPlumeStroke(L, xOf(-2.8), 27.5, xOf(-18.5), 14.8, 2.0, 1.85, feather, tipCol);
    drawFeatherPlumeStroke(L, xOf(-3.2), 29.5, xOf(-20.2), 22.0, 1.4, 1.60, feather, tipCol);
    drawFeatherPlumeStroke(L, xOf(-3.2), 31.5, xOf(-16.5), 29.0, 0.9, 1.25, feather, tipCol);
    L.ell(xOf(-2.6), 29.2, 1.6, 2.2, (x, y, u, v) => (u + v < -0.3 ? GOLD.hi : u > 0.35 ? GOLD.dk : GOLD.b), 1, T_ACC);
    L.p1(Math.round(xOf(-2.6) * 2), 58, '#98fff4', 1, T_ACC);
    sparkle(F, xOf(-18.5), 14.8, '#9ffcf0');
    return;
  }
  for (const side of [-1, 1]) {
    const bx = AX + side * 12.2;
    drawFeatherPlumeStroke(L, bx, 27, bx + side * 10.2, 15.5, 1.8, 1.8, feather, tipCol);
    drawFeatherPlumeStroke(L, bx, 29, bx + side * 11.2, 22.5, 1.3, 1.55, feather, tipCol);
    drawFeatherPlumeStroke(L, bx, 31, bx + side * 8.2, 29, 0.8, 1.2, feather, tipCol);
    L.ell(bx, 28.5, 1.5, 2.0, (x, y, u, v) => (u + v < -0.3 ? GOLD.hi : u > 0.35 ? GOLD.dk : GOLD.b), 1, T_ACC);
    L.p1((bx - side * 0.4) * 2 + 0.5, 57, '#98fff4', 1, T_ACC);
  }
  sparkle(F, 10, 15, '#9ffcf0');
  sparkle(F, 53, 15, '#9ffcf0');
}

function drawCelestialSilkRibbon(L, F, P, dir) {
  const hi = '#e8fffb', mid = '#7ef2e2', dk = '#2fa8a4';
  if (dir === 'east' || dir === 'west') {
    const s = dir === 'east' ? 1 : -1;
    // 仙帛沿后背与双肩优美环绕，柔和垂落于背后，绝不从下巴向前戳出！
    for (let i = 0; i <= 62; i++) {
      const t = i / 62;
      const px = Math.round(PAX + s * (-52 + t * 66));
      const py = 104 - Math.sin(t * Math.PI) * 15.0 + Math.cos(i * 0.16) * 1.6;
      L.p1(px, py, hi, 0.94, T_ACC);
      L.p1(px, py + 1, hi, 0.86, T_ACC);
      L.p1(px, py + 2, mid, 0.90, T_ACC);
      L.p1(px, py + 3, mid, 0.82, T_ACC);
      L.p1(px, py + 4, dk, 0.72, T_ACC);
    }
    for (let i = 0; i < 24; i++) {
      const px = Math.round(PAX + s * (-50 - Math.sin(i * 0.22) * 3.8));
      const py = 102 + i * 1.1;
      L.p1(px, py, hi, 0.86, T_ACC); L.p1(px - s, py, mid, 0.78, T_ACC);
    }
    sparkle(F, AX - s * 24, 44, '#a8fff6');
    return;
  }
  for (let px = 4; px < PS - 4; px++) {
    const t = (px - 4) / (PS - 9);
    const py = 92 - 23.0 * Math.sin(Math.PI * t) + Math.sin(px * 0.14) * 2.0;
    L.p1(px, py, hi, 0.94, T_ACC);
    L.p1(px, py + 1, hi, 0.86, T_ACC);
    L.p1(px, py + 2, mid, 0.90, T_ACC);
    L.p1(px, py + 3, mid, 0.84, T_ACC);
    L.p1(px, py + 4, dk, 0.74, T_ACC);
  }
  for (const side of [-1, 1]) {
    for (let i = 0; i < 30; i++) {
      const px = PAX + side * (51 + Math.sin(i * 0.21) * 4.4);
      const py = 88 + i * 1.25;
      L.p1(px, py, hi, 0.88, T_ACC);
      L.p1(px + side, py, mid, 0.82, T_ACC);
      L.p1(px + side * 2, py, dk, 0.65, T_ACC);
    }
  }
  sparkle(F, 8, 35, '#a8fff6');
  sparkle(F, 55, 35, '#fff4b8');
}

// ── 玄面游侠：128×128 原生东方精雕玄铁暗金饕餮半面甲（1px 鎏金云纹，双眸清冽外露！） ──
function drawXuanjiaHalfMaskSouth(L, P) {
  const { maskIron, f } = P;
  const py0 = 62, py1 = f.chin * 2 + 3;
  for (let py = py0; py <= py1; py++) {
    const ly = (py - 0.5) / 2;
    const hw = ly <= f.chin ? Math.min(f.w, faceW(ly, f) + 0.8) : Math.max(2.5, faceW(f.chin, f) - 0.8);
    const xL = Math.ceil(PAX - hw * 2), xR = Math.floor(PAX + hw * 2);
    for (let px = xL; px <= xR; px++) {
      const lx = (px - 0.5) / 2, ex = lx - AX, ax = Math.abs(ex);
      let topY;
      if (ax <= 2.0) topY = 31 + ax * 0.8;
      else if (ax <= 8.5) topY = 33.8 - Math.max(0, ax - 7.0) * 0.9;
      else topY = 32.0;
      if (ly < topY) continue;
      const isTopRim = ly < topY + 0.85;
      let c = maskIron.b;
      if (isTopRim) {
        c = ex < 2 ? GOLD.hi : GOLD.b;
      } else {
        if (ax <= 0.8) c = ex < 0 ? maskIron.hi : maskIron.dk;
        else if (px < xL + 4) c = maskIron.lt;
        else if (px > xR - 4 || py >= py1 - 2) c = maskIron.xd;
        else if (ex > 3) c = maskIron.dk;
        else if (ex < -3) c = maskIron.b;
        else c = maskIron.md;
      }
      L.p1(px, py, c, 1, T_ACC);
    }
  }
  // 1px 精雕饕餮暗金云獠纹
  for (const [px, py, c] of [
    [49, 72, GOLD.hi], [50, 73, GOLD.hi], [51, 74, GOLD.b], [52, 74, GOLD.hi], [53, 74, GOLD.hi],
    [54, 73, GOLD.b], [55, 72, GOLD.hi], [56, 72, GOLD.b],
    [51, 77, GOLD.b], [52, 78, GOLD.hi], [53, 79, GOLD.md], [54, 79, GOLD.hi], [55, 80, GOLD.hi],
    [56, 80, GOLD.b], [59, 82, GOLD.hi], [60, 82, GOLD.b],
    [47, 74, GOLD.md], [48, 75, GOLD.b],
  ]) {
    L.s1(px, py, c, 0.96, T_ACC);
  }
  for (let px = 58; px <= 69; px++) { L.p1(px, 76, '#0b0e16', 1, T_ACC); L.p1(px, 77, maskIron.xd, 0.85, T_ACC); }
  L.p1(63, 64, GOLD.hi, 1, T_ACC); L.p1(64, 64, GOLD.b, 1, T_ACC); L.p1(63, 65, '#fff4bc', 0.9, T_ACC);
  L.s1(40, 64, maskIron.dk, 0.95, T_ACC); L.s1(41, 64, maskIron.dk, 0.95, T_ACC);
  L.s1(42, 64, GOLD.md, 0.92, T_ACC); L.s1(43, 64, GOLD.hi, 0.92, T_ACC);
}

function drawXuanjiaHalfMaskEast(L, P) {
  const { maskIron } = P;
  for (let py = 64; py <= 85; py++) {
    const ly = (py - 0.5) / 2;
    const xL = ly <= 35 ? 29 + (ly - 32) * 0.5 : 31 + (ly - 35) * 0.8;
    const xR = ly <= 33 ? 42 + (ly - 32) : (ly <= 34.5 ? 44 : (ly <= 38.5 ? 42.3 : 41.2 - (ly - 38.5) * 0.65));
    for (let px = Math.round(xL * 2); px <= Math.round(xR * 2); px++) {
      const lx = (px - 0.5) / 2;
      const topY = lx >= 41 ? 32 : (lx >= 34 ? 33.8 : 32.5);
      if (ly < topY) continue;
      const isTopRim = ly < topY + 0.85;
      let c = maskIron.b;
      if (isTopRim) c = lx > 36 ? GOLD.hi : GOLD.b;
      else if (px >= Math.round(xR * 2) - 2) c = maskIron.hi;
      else if (px <= Math.round(xL * 2) + 2 || py >= 83) c = maskIron.xd;
      else if (lx < 34) c = maskIron.dk;
      L.p1(px, py, c, 1, T_ACC);
    }
  }
  for (const [px, py, c] of [
    [68, 72, GOLD.b], [69, 73, GOLD.hi], [70, 74, GOLD.hi], [72, 74, GOLD.b], [74, 73, GOLD.hi], [76, 72, GOLD.hi],
    [70, 78, GOLD.md], [72, 79, GOLD.b], [74, 80, GOLD.hi], [76, 80, GOLD.b],
  ]) {
    L.p1(px, py, c, 0.96, T_ACC);
  }
  L.line(23, 33, 29, 33, maskIron.dk, 0.95, T_ACC, 2);
  L.p1(57, 66, GOLD.hi, 1, T_ACC); L.p1(57, 67, GOLD.b, 1, T_ACC);
}

function drawXuanjiaCloakCollar(L, P, dir) {
  const { cape, bronze } = P;
  if (dir === 'east' || dir === 'west') {
    const s = dir === 'east' ? 1 : -1;
    const xOf = dx => AX + s * dx;
    for (let py = 88; py <= 100; py++) {
      const t = (py - 88) * 0.5;
      const dx0 = -13.2 - t * 0.78, dx1 = 9.2 + t * 0.45;
      const pxA = Math.round(PAX + s * dx0 * 2), pxB = Math.round(PAX + s * dx1 * 2);
      const pxL = Math.min(pxA, pxB), pxR = Math.max(pxA, pxB);
      for (let px = pxL; px <= pxR; px++) {
        const dx = ((px - PAX) * 0.5) * s;
        if (Math.abs(dx - 2.6) < 3.4 - t * 0.14) continue;
        if (L.T1(px, Math.min(PS - 1, py + 4)) !== T_CLOTH && py > 92) continue;
        L.p1(px, py, py <= 89 ? cape.lt : (px > PAX + 10 ? cape.dk : cape.b), 1, T_CLOTH);
      }
    }
    for (const dxC of [-2.8, 7.2]) {
      const cx = xOf(dxC);
      L.ell(cx, 50, dxC > 0 ? 1.6 : 2.1, 2.0, (x, y, u, v) => (u + v < -0.3 ? GOLD.hi : u > 0.35 ? bronze.dk : bronze.b), 1, T_ACC);
      L.p1(Math.round(cx * 2 + 0.5), 100, '#fff4c4', 1, T_ACC);
    }
    const pStart = Math.round(xOf(-1.6) * 2), pEnd = Math.round(xOf(6.6) * 2);
    const pLo = Math.min(pStart, pEnd), pHi = Math.max(pStart, pEnd);
    for (let px = pLo; px <= pHi; px++) {
      const k = (px - pLo) / Math.max(1, pHi - pLo);
      const sag = Math.round(Math.sin(k * Math.PI) * 3.8);
      L.p1(px, 100 + sag, px % 2 ? GOLD.hi : GOLD.b, 1, T_ACC);
      L.p1(px, 101 + sag, GOLD.dk, 0.65, T_ACC);
    }
    return;
  }
  if (dir === 'north') {
    for (let py = 86; py <= 95; py++) {
      const hw = (13 + (py - 86) * 0.7) * 2;
      for (let px = Math.ceil(PAX - hw); px <= Math.floor(PAX + hw); px++) {
        L.p1(px, py, py <= 87 ? cape.lt : (px > PAX + 8 ? cape.dk : cape.b), 1, T_CLOTH);
      }
    }
    return;
  }
  for (let py = 90; py <= 101; py++) {
    const t = (py - 90) * 0.5;
    const hw = (13 + t * 1.6) * 2;
    for (let px = Math.ceil(PAX - hw); px <= Math.floor(PAX + hw); px++) {
      const ax = Math.abs(px - PAX) * 0.5;
      if (ax < 6.5 - t * 0.25) continue;
      L.p1(px, py, py <= 91 ? cape.lt : (px > PAX + 16 ? cape.dk : cape.b), 1, T_CLOTH);
    }
  }
  for (const cx of [23.5, 39.5]) {
    L.ell(cx, 50, 2.2, 2.2, (x, y, u, v) => (u + v < -0.3 ? GOLD.hi : u > 0.35 ? bronze.dk : bronze.b), 1, T_ACC);
    L.p1(cx * 2 + 0.5, 100, '#fff4c4', 1, T_ACC);
  }
  for (let px = 52; px <= 75; px++) {
    const sag = Math.round(Math.sin(((px - 52) / 23) * Math.PI) * 4.4);
    L.p1(px, 100 + sag, px % 2 ? GOLD.hi : GOLD.b, 1, T_ACC);
    L.p1(px, 101 + sag, GOLD.dk, 0.7, T_ACC);
  }
}

// ── 昆仑巨灵：128×128 原生古巫鎏金经脉战纹 + 北境雪狼兽裘披肩 + 青铜玉带 ──
function drawKunlunFurMantle(L, P, dir) {
  const { snowFur, bronze } = P;
  if (dir === 'east' || dir === 'west') {
    const s = dir === 'east' ? 1 : -1;
    const xOf = dx => AX + s * dx;
    const pxA = Math.round(PAX + s * (-17.5) * 2), pxB = Math.round(PAX + s * 12.5 * 2);
    const pxL = Math.max(8, Math.min(pxA, pxB)), pxR = Math.min(PS - 9, Math.max(pxA, pxB));
    for (let px = pxL; px <= pxR; px++) {
      const dx = ((px - PAX) * 0.5) * s;
      if (dx > 2.2 && dx < 6.4) continue;
      const tuft = Math.round(Math.sin(px * 0.45) * 2.8 + ((px * 5) % 5) * 0.7);
      const slope = Math.max(0, (Math.abs(dx + 2.0) - 8.5) * 0.58);
      const yTop = Math.round((43.5 + slope) * 2);
      const yBot = 104 + tuft - Math.max(0, Math.round((Math.abs(dx + 2.0) - 11.5) * 1.1));
      for (let py = yTop; py <= yBot; py++) {
        if (L.T1(px, Math.min(PS - 1, py + 6)) !== T_CLOTH && py < 95) continue;
        let c = snowFur.b;
        if (py <= yTop + 2 || (px < PAX && (px + py) % 7 === 0)) c = snowFur.hi;
        else if (py >= yBot - 2 || px > PAX + 10) c = snowFur.md;
        else if ((px * 3 + py) % 9 === 0) c = snowFur.lt;
        L.p1(px, py, c, 1, T_ACC);
      }
    }
    const bA = Math.round(PAX + s * (-15.5) * 2), bB = Math.round(PAX + s * 11.5 * 2);
    for (let py = 116; py <= 125; py++) {
      for (let px = Math.min(bA, bB); px <= Math.max(bA, bB); px++) {
        if (L.T1(px, py) !== T_CLOTH) continue;
        L.p1(px, py, py <= 117 ? GOLD.hi : (py >= 124 ? bronze.dk : (px > PAX + 10 ? bronze.md : bronze.b)), 1, T_ACC);
      }
    }
    const jx = Math.round(xOf(4.2) * 2) - 5;
    L.rect1(jx - 2, 116, 12, 10, GOLD.b, 1, T_ACC);
    L.rect1(jx, 118, 8, 6, JADE.b, 1, T_ACC); L.rect1(jx + 1, 118, 3, 2, JADE.hi, 1, T_ACC);
    return;
  }
  if (dir === 'north') {
    for (let px = 12; px <= 115; px++) {
      const lx = (px - 0.5) / 2, ex = lx - AX, ax = Math.abs(ex);
      const tuft = Math.round(Math.sin(lx * 0.85) * 3.4 + ((px * 7) % 5) * 0.9);
      const yTop = Math.round((43 + Math.max(0, (ax - 14) * 0.35)) * 2);
      const yBot = 106 + tuft - Math.max(0, Math.round((ax - 20) * 1.2));
      for (let py = yTop; py <= yBot; py++) {
        let c = snowFur.b;
        if (py <= yTop + 2) c = snowFur.hi;
        else if (py >= yBot - 2 || ex > 10) c = snowFur.md;
        else if (ex > 18) c = snowFur.dk;
        else if ((px * 3 + py) % 9 === 0) c = snowFur.lt;
        L.p1(px, py, c, 1, T_ACC);
      }
    }
    return;
  }
  for (let py = 116; py <= 125; py++) {
    const hw = (bodyHW((py - 92) * 0.5, 3) - 1) * 2;
    for (let px = Math.ceil(PAX - hw); px <= Math.floor(PAX + hw); px++) {
      L.p1(px, py, py <= 117 ? GOLD.hi : (py >= 124 ? bronze.dk : (px > PAX + 16 ? bronze.md : bronze.b)), 1, T_ACC);
    }
  }
  L.rect1(56, 116, 16, 10, GOLD.b, 1, T_ACC);
  L.rect1(58, 118, 12, 6, JADE.b, 1, T_ACC);
  L.rect1(59, 118, 5, 2, JADE.hi, 1, T_ACC); L.p1(60, 118, '#ffffff', 0.92, T_ACC);
  for (let px = 10; px <= 117; px++) {
    const lx = (px - 0.5) / 2, ex = lx - AX, ax = Math.abs(ex);
    if (ax < 6.0) continue;
    const tuft = Math.round(Math.sin(lx * 0.9) * 3.8 + ((px * 5) % 5) * 0.95);
    const yTop = Math.round((42 + Math.max(0, (ax - 15) * 0.32)) * 2);
    const yBot = 106 + tuft - Math.max(0, Math.round((ax - 21) * 1.1));
    for (let py = yTop; py <= yBot; py++) {
      let c = snowFur.b;
      if (py <= yTop + 2 || (ex < -6 && (px + py) % 7 === 0)) c = snowFur.hi;
      else if (py >= yBot - 2) c = snowFur.md;
      else if (ex > 15) c = snowFur.md;
      else if ((px * 3 + py) % 8 === 0) c = snowFur.lt;
      L.p1(px, py, c, 1, T_ACC);
    }
  }
  L.ell(24.5, 48.5, 1.4, 1.4, (x, y, u, v) => (u + v < -0.2 ? GOLD.hi : bronze.b), 1, T_ACC);
  L.ell(63 - 24.5, 48.5, 1.4, 1.4, (x, y, u, v) => (u + v < -0.2 ? GOLD.hi : bronze.b), 1, T_ACC);
}

function drawKunlunWuRunes(L, F, dir) {
  if (dir === 'east' || dir === 'west') {
    const s = dir === 'east' ? 1 : -1;
    const fx = Math.round(PAX + s * 13.4);
    L.line1(fx, 40, fx, 46, GOLD.hi, 0.96, T_ACC);
    L.line1(fx - 2, 42, fx + 2, 42, GOLD.hi, 0.94, T_ACC);
    L.p1(fx, 42, '#ffffff', 1, T_ACC);
    L.line1(Math.round(PAX + s * 2.5), 67, Math.round(PAX + s * 10.5), 69, GOLD.hi, 0.92, T_ACC);
    L.line1(Math.round(PAX + s * 3.5), 71, Math.round(PAX + s * 9.5), 71, GOLD.b, 0.84, T_ACC);
    glow(F, AX + s * 6.7, 21.5, 2.3, '#ffd866', 0.24);
    return;
  }
  // 1px 精雕古巫金身额印与颧颊流金经脉纹
  for (const [px, py] of [[63, 39], [64, 39], [62, 41], [65, 41], [63, 44], [64, 44]]) L.p1(px, py + 1, '#5a3010', 0.48, T_ACC);
  L.line1(63, 38, 63, 46, GOLD.hi, 0.98, T_ACC); L.line1(64, 38, 64, 46, GOLD.b, 0.98, T_ACC);
  L.line1(58, 41, 69, 41, GOLD.hi, 0.95, T_ACC);
  L.line1(60, 42, 67, 42, '#fff6be', 0.95, T_ACC);
  L.p1(63, 42, '#ffffff', 1, T_ACC); L.p1(64, 42, '#fff6be', 1, T_ACC);
  L.line1(60, 46, 67, 46, GOLD.b, 0.9, T_ACC);
  // 对称颧颊 1px 古巫战纹与颈侧金络
  for (const [px, py, c] of [
    [44, 68, GOLD.hi], [45, 69, GOLD.hi], [46, 70, GOLD.hi], [47, 70, GOLD.b], [48, 70, GOLD.b], [49, 69, GOLD.hi], [50, 68, GOLD.md],
    [46, 73, GOLD.b], [47, 73, GOLD.hi], [48, 73, GOLD.b], [49, 73, GOLD.md],
    [52, 86, GOLD.b], [52, 87, GOLD.hi], [52, 88, GOLD.hi], [52, 89, GOLD.b], [52, 90, GOLD.md],
  ]) {
    L.s1(px, py, c, 0.92, T_ACC);
  }
  glow(F, AX, 21, 2.8, '#ffd866', 0.26);
}

// ── 天工偃甲：胸口八卦灵炉核心 & 背部青铜灵炉星环 & 墨家青铜齿轮饰 ──
function drawBaguaFurnaceCore(L, F, P, dir) {
  const { bronze, eyeGlint, jiouIris } = P;
  if (dir === 'east' || dir === 'west') {
    const s = dir === 'east' ? 1 : -1;
    const cx = AX + s * 4.2;
    gear(L, cx, 56, 3.1, bronze, 8, 1, T_ACC, 0.4);
    L.ell(cx, 56, 1.9, 2.5, '#10242c', 1, T_ACC);
    L.ell(cx, 56, 1.4, 2.0, jiouIris, 1, T_ACC);
    L.p1(Math.round(cx * 2), 111, '#ffffff', 1, T_ACC); L.p1(Math.round(cx * 2) + 1, 112, '#d8fffb', 0.85, T_ACC);
    glow(F, cx, 56, 4.2, eyeGlint, 0.35);
    return;
  }
  if (dir === 'north') {
    gear(L, AX, 55, 4.6, bronze, 8, 1, T_ACC, 0.2);
    L.ell(AX, 55, 3.0, 3.0, '#10242c', 1, T_ACC);
    L.ell(AX, 55, 2.3, 2.3, jiouIris, 1, T_ACC);
    L.ell(AX, 55, 1.1, 1.1, '#d8fffb', 1, T_ACC);
    L.p1(62, 109, '#ffffff', 1, T_ACC); L.p1(63, 109, '#ffffff', 0.85, T_ACC);
    glow(F, AX, 55, 5.2, eyeGlint, 0.38);
    return;
  }
  L.line(21, 52, 27, 55, GOLD.b, 0.88, T_ACC, 1);
  L.line(42, 52, 36, 55, GOLD.md, 0.88, T_ACC, 1);
  gear(L, AX, 56, 4.0, bronze, 8, 1, T_ACC, 0.4);
  L.ell(AX, 56, 2.7, 2.7, '#10242c', 1, T_ACC);
  L.ell(AX, 56, 2.1, 2.1, jiouIris, 1, T_ACC);
  L.ell(AX, 56, 1.1, 1.1, '#d8fffb', 1, T_ACC);
  L.p1(62, 111, '#ffffff', 1, T_ACC); L.p1(63, 111, '#ffffff', 0.85, T_ACC);
  glow(F, AX, 56, 4.8, eyeGlint, 0.36);
}

// ── 墨家铜镜（128×128 原生圆形青铜单片镜 + 1px 细金耳链，零科幻方框） ──
function drawMohistMonocleSouth(L, F, P) {
  const { bronze } = P;
  L.ell(36.5, 30.5, 3.8, 3.6, (x, y, u, v) => {
    const r = u * u + v * v;
    if (r > 0.62) return u + v < -0.4 ? bronze.hi : u + v > 0.5 ? bronze.dk : bronze.b;
    return null;
  }, 1, T_ACC);
  L.ell(36.5, 30.5, 2.8, 2.6, '#7ff0ff', 0.24, T_ACC);
  L.p1(70, 58, '#ffffff', 1, T_ACC); L.p1(71, 58, '#d8ffff', 0.8, T_ACC); L.p1(70, 59, '#d8ffff', 0.7, T_ACC);
  L.rect1(81, 60, 2, 2, bronze.hi, 1, T_ACC); L.rect1(81, 62, 2, 2, bronze.dk, 1, T_ACC);
  for (let i = 0; i < 24; i++) {
    const px = 80 + i * 0.24 + Math.sin(i * 0.28) * 1.4;
    L.p1(px, 68 + i, i % 2 ? GOLD.hi : GOLD.b, 1, T_ACC);
  }
  sparkle(F, 34, 28, '#c8fcff');
}

function drawMohistMonocleEast(L, F, P) {
  const { bronze } = P;
  L.ell(38.0, 30.3, 2.7, 3.4, (x, y, u, v) => {
    const r = u * u + v * v;
    if (r > 0.58) return u + v < -0.35 ? bronze.hi : u + v > 0.45 ? bronze.dk : bronze.b;
    return null;
  }, 1, T_ACC);
  L.ell(38.0, 30.3, 1.9, 2.4, '#7ff0ff', 0.25, T_ACC);
  L.p1(78, 58, '#ffffff', 1, T_ACC); L.p1(78, 59, '#d8ffff', 0.75, T_ACC);
  L.rect1(70, 60, 2, 2, bronze.hi, 1, T_ACC);
  for (let i = 0; i <= 18; i++) {
    const t = i / 18;
    const px = 70 - t * 15.0;
    const py = 64 + Math.sin(t * Math.PI) * 7.6;
    L.p1(px, py, i % 2 ? GOLD.hi : GOLD.b, 1, T_ACC);
  }
  for (let i = 0; i < 16; i++) L.p1(56 + Math.sin(i * 0.22) * 1.1, 70 + i, i % 2 ? GOLD.b : GOLD.dk, 0.92, T_ACC);
  sparkle(F, 40, 28, '#c8fcff');
}

function drawBraidSegment(L, hair, cx, y0, len, w = 3) {
  const pcx = cx * 2 + 0.5, py0 = Math.round(y0 * 2), steps = Math.round(len * 2), pw = w * 2;
  for (let i = 0; i < steps; i++) {
    const py = py0 + i, phase = Math.floor(i / 5) % 2, pinch = (i % 5 === 4) ? 1.5 : 0;
    const hw = Math.max(1.5, (pw - pinch) / 2);
    for (let px = Math.round(pcx - hw); px <= Math.round(pcx + hw); px++) {
      let c = hair.b;
      if (px < pcx - hw + 1.4) c = phase ? hair.lt : hair.b;
      else if (px > pcx + hw - 1.4) c = phase ? hair.dk : hair.md;
      else if (i % 5 === 0) c = hair.hi;
      L.p1(px, py, c, 1, T_HAIRF);
    }
    if (i === steps - 5 || i === steps - 4 || i === Math.floor(steps * 0.55) || i === Math.floor(steps * 0.55) + 1) {
      for (let px = Math.round(pcx - hw); px <= Math.round(pcx + hw); px++) L.p1(px, py, px < pcx ? GOLD.hi : GOLD.md, 1, T_ACC);
    }
  }
}

function drawBambooHatCone(L, P, dir) {
  const { bamboo, trim } = P;
  const s = dir === 'west' ? -1 : 1;
  const isSide = dir === 'east' || dir === 'west';
  const ax = isSide ? (AX - s * 0.8) : AX;
  const pax = ax * 2 + 0.5;
  const topY = 8, rimY = 36;
  const ribLt = mix(trim.lt, '#efe3c6', 0.55);
  const ribMd = mix(trim.md, '#b8a682', 0.45);
  if (dir === 'north') {
    for (let i = 0; i < 40; i++) {
      const lx = Math.round(36 - i * 0.12 + Math.sin(i * 0.16) * 2.2);
      const rx = Math.round(90 + i * 0.12 - Math.sin(i * 0.16 + 0.8) * 2.2);
      L.p1(lx, 40 + i, i % 4 ? ribMd : ribLt, 0.92, T_ACC); L.p1(lx + 1, 40 + i, ribMd, 0.72, T_ACC);
      L.p1(rx, 40 + i, i % 4 ? ribMd : ribLt, 0.92, T_ACC); L.p1(rx - 1, 40 + i, ribMd, 0.72, T_ACC);
    }
  } else if (isSide) {
    for (let i = 0; i < 40; i++) {
      const rx = Math.round(PAX - s * (36 + i * 0.32 - Math.sin(i * 0.22) * 2.2));
      L.p1(rx, 40 + i, i % 4 ? ribMd : ribLt, 0.92, T_ACC);
      L.p1(rx + s * 2, 41 + i, trim.md, 0.85, T_ACC);
    }
  }
  if (dir !== 'north') {
    const hwUnder = isSide ? 41 : 42;
    for (let px = Math.round(pax - hwUnder); px <= Math.round(pax + hwUnder); px++) {
      L.p1(px, rimY + 1, bamboo.xd, 1, T_ACC); L.p1(px, rimY + 2, bamboo.xd, 0.95, T_ACC);
      if (Math.abs(px - pax) < hwUnder - 8) {
        L.p1(px, rimY + 3, darken(bamboo.xd, 0.35), 0.74, T_ACC);
        L.p1(px, rimY + 4, darken(bamboo.xd, 0.45), 0.42, T_ACC);
      }
    }
  }
  for (let py = topY; py <= rimY; py++) {
    const k = (py - topY) / (rimY - topY);
    const hw = Math.round(5.0 + Math.pow(k, 0.88) * 49.0);
    const curve = py >= rimY - 4 ? Math.round((py - (rimY - 4)) * 0.9) : 0;
    for (let px = Math.round(pax - hw); px <= Math.round(pax + hw); px++) {
      const ex = (px - pax) / Math.max(1, hw);
      let c = bamboo.b;
      if (ex < -0.45) c = bamboo.lt;
      else if (ex > 0.5) c = bamboo.dk;
      else if (ex > 0.15) c = bamboo.md;
      const rib = Math.abs(((ex * 7 + 7) % 1) - 0.5);
      if (rib < 0.08 && k > 0.16) c = ex > 0.1 ? bamboo.xd : bamboo.md;
      if ((py % 4 === 0) && ((px + py) % 3 === 0)) c = ex < 0 ? bamboo.hi : bamboo.b;
      if (py >= rimY - 1) c = ex < 0 ? bamboo.md : bamboo.xd;
      L.p1(px, py + (Math.abs(ex) > 0.72 ? curve : 0), c, 1, T_ACC);
    }
  }
  L.ell(ax, 4.0, 3.2, 1.8, (x, y, u, v) => (u + v < -0.2 ? GOLD.hi : u > 0.3 ? GOLD.dk : GOLD.b), 1, T_ACC);
}

function drawFeatherCrest(L, F, P, dir) {
  const { plume, eyeGlint, eyeColDef } = P;
  if (dir === 'east' || dir === 'west') {
    const s = dir === 'east' ? 1 : -1;
    const gx = AX + s * 4.2;
    const pA = Math.round(PAX + s * (-20)), pB = Math.round(PAX + s * 20);
    for (let px = Math.min(pA, pB); px <= Math.max(pA, pB); px++) {
      const lx = (px - 0.5) / 2;
      const py = Math.round((16 + ((lx - gx) / 13) ** 2 * 1.8) * 2);
      L.p1(px, py, px < PAX ? GOLD.hi : GOLD.b, 1, T_ACC); L.p1(px, py + 1, GOLD.b, 1, T_ACC); L.p1(px, py + 2, GOLD.dk, 1, T_ACC);
    }
    L.ell(gx, 15.8, 1.5, 1.6, eyeColDef.hex, 1, T_ACC); L.p1(Math.round(gx * 2), 31, '#ffffff', 1, T_ACC);
    const fanSpecs = [
      [-1.15, 10.5], [-0.58, 11.5], [-0.08, 12.2], [0.42, 10.6], [0.92, 8.6],
    ];
    for (let fi = 0; fi < fanSpecs.length; fi++) {
      const [ang, lenL] = fanSpecs[fi], len = lenL * 2;
      for (let i = 0; i <= len; i++) {
        const t = i / len;
        const px = gx * 2 + 0.5 + s * Math.sin(ang) * i * 1.12;
        const py = 28 - Math.cos(ang) * i;
        const c = t > 0.75 ? '#fffdf4' : (t > 0.4 ? plume.hi : (fi === 2 ? GOLD.hi : plume.b));
        L.p1(px, py, c, 1, T_ACC);
        L.p1(px - s, py + 0.6, plume.md, 0.92, T_ACC);
        if (t < 0.72) L.p1(px - s * 2, py + 1.2, plume.dk, 0.74, T_ACC);
      }
    }
    sparkle(F, gx, 3, eyeGlint);
    return;
  }
  for (let px = 40; px <= 87; px++) {
    const lx = (px - 0.5) / 2;
    const py = Math.round((16 + ((lx - AX) / 12) ** 2 * 2) * 2);
    L.p1(px, py, lx < AX ? GOLD.hi : GOLD.b, 1, T_ACC); L.p1(px, py + 1, GOLD.b, 1, T_ACC); L.p1(px, py + 2, GOLD.dk, 1, T_ACC);
  }
  L.ell(AX, 15.5, 1.8, 1.6, eyeColDef.hex, 1, T_ACC); L.p1(62, 30, '#ffffff', 1, T_ACC);
  const fanAngles = [-1.05, -0.52, 0, 0.52, 1.05];
  for (let fi = 0; fi < fanAngles.length; fi++) {
    const ang = fanAngles[fi], len = (fi === 2 ? 12 : (fi === 1 || fi === 3 ? 11 : 9.5)) * 2;
    for (let i = 0; i <= len; i++) {
      const t = i / len, px = PAX + Math.sin(ang) * i * 1.15, py = 28 - Math.cos(ang) * i;
      const c = t > 0.72 ? plume.hi : (t > 0.35 ? plume.lt : (fi === 2 ? GOLD.hi : plume.b));
      L.p1(px, py, c, 1, T_ACC);
      L.p1(px + (ang < 0 ? -1 : 1), py + 0.5, plume.md, 0.92, T_ACC);
      if (t < 0.75) L.p1(px + (ang < 0 ? -2 : 2), py + 1, plume.dk, 0.75, T_ACC);
    }
  }
  sparkle(F, AX, 2, eyeGlint);
}

// ── 128×128 9 种刘海 + 11 种体型细节 + 20 套服饰纹样（与局内 64×80 小人呼应） ──
function getBangsLocks128(hairDef, isFem, keepForeheadClear) {
  const b = hairDef?.bangs || 'parted';
  let locks;
  if (b === 'none') {
    locks = [[20.5, 31, 1.4], [42.5, 31, 1.4]];
  } else if (b === 'full') {
    locks = [[21, 34, 1.1], [23.8, 28.0, 1.2], [26.8, 27.2, 1.2], [29.8, 26.8, 1.2], [33.2, 26.8, 1.2], [36.2, 27.2, 1.2], [39.2, 28.0, 1.2], [42, 34, 1.1]];
  } else if (b === 'swept') {
    locks = [[21, 33, 1.2], [24.2, 25.0, 1.4], [28.0, 26.4, 1.5], [32.2, 27.8, 1.5], [36.6, 29.8, 1.5], [41.2, 34.0, 1.2]];
  } else if (b === 'wispy') {
    locks = [[21, 33, 1.3], [26.2, 26.2, 2.2], [31.5, 25.6, 2.4], [36.8, 26.4, 2.2], [42, 33, 1.3]];
  } else if (b === 'side_L') {
    locks = [[21, 35, 1.0], [23.8, 33.8, 1.2], [27.2, 31.0, 1.4], [31.5, 25.2, 1.8], [38.5, 22.8, 2.0], [42, 31, 1.3]];
  } else if (b === 'side_R') {
    locks = [[21, 31, 1.3], [24.5, 22.8, 2.0], [31.5, 25.2, 1.8], [35.8, 31.0, 1.4], [39.2, 33.8, 1.2], [42, 35, 1.0]];
  } else if (b === 'jagged') {
    locks = [[20.5, 34, 1.1], [23.6, 27.5, 1.6], [26.2, 30.8, 2.1], [29.6, 25.0, 1.8], [32.8, 30.4, 2.1], [36.2, 26.2, 1.7], [39.2, 30.6, 1.8], [42.5, 34, 1.1]];
  } else if (b === 'short') {
    locks = [[21.5, 25.0, 1.6], [25.5, 21.8, 1.8], [29.5, 21.2, 1.8], [33.5, 21.2, 1.8], [37.5, 21.8, 1.8], [41.5, 25.0, 1.6]];
  } else {
    locks = isFem
      ? [[21, 34, 1.2], [23.5, 30, 1.5], [26.5, 27, 1.7], [29.5, 24.5, 1.9], [32.8, 26, 1.8], [35.8, 25, 1.8], [38.8, 29, 1.6], [41.8, 33, 1.3]]
      : [[21, 34, 1.1], [24, 29, 1.5], [27, 25, 1.8], [30, 22.5, 2.1], [34, 23, 2.1], [37, 26, 1.8], [40, 30, 1.5], [42.5, 34, 1.1]];
  }
  return keepForeheadClear ? locks.filter(([lx]) => lx < 27.5 || lx > 35.5) : locks;
}

function drawBodySpecDetails128(L, P, dir, bodyTop = 46) {
  const { bodySpec, robe, trim, bronze } = P;
  if (!bodySpec) return;
  const isSide = dir === 'east' || dir === 'west';
  const s = dir === 'west' ? -1 : 1;
  if (bodySpec.grandSleeve) {
    if (isSide) {
      for (let py = (bodyTop + 6) * 2; py < PS; py++) {
        const t = (py - (bodyTop + 6) * 2) * 0.5;
        const px = Math.round(PAX - s * (16 + t * 0.48));
        L.p1(px, py, trim.hi, 0.9, T_CLOTH);
        L.p1(px - s, py, robe.dk, 0.9, T_CLOTH);
      }
    } else {
      for (const side of [-1, 1]) {
        for (let py = (bodyTop + 5) * 2; py < PS; py++) {
          const t = (py - (bodyTop + 5) * 2) * 0.5;
          const px = Math.round(PAX + side * (29 + t * 0.65));
          L.p1(px, py, robe.dk, 0.92, T_CLOTH);
          L.p1(px + side, py, trim.b, 0.95, T_CLOTH);
          L.p1(px + side * 2, py, trim.hi, 0.85, T_CLOTH);
        }
      }
    }
  } else if (bodySpec.athleticWrap) {
    if (isSide) {
      L.line1(Math.round(PAX - s * 22), (bodyTop + 6) * 2, Math.round(PAX - s * 2), (bodyTop + 10) * 2, trim.hi, 0.9, T_ACC);
      L.line1(Math.round(PAX - s * 22), (bodyTop + 9) * 2, Math.round(PAX - s * 2), (bodyTop + 13) * 2, trim.md, 0.85, T_ACC);
    } else {
      for (const side of [-1, 1]) {
        L.line1(PAX + side * 24, (bodyTop + 3) * 2, PAX + side * 14, (bodyTop + 11) * 2, trim.hi, 0.92, T_ACC);
        L.line1(PAX + side * 26, (bodyTop + 6) * 2, PAX + side * 18, (bodyTop + 14) * 2, robe.dk, 0.9, T_ACC);
      }
    }
  } else if (bodySpec.mechJoints) {
    if (isSide) {
      const cxNear = AX - s * 8.2, cxFar = AX + s * 8.4;
      L.ell(cxNear, bodyTop + 6.0, 5.4, 3.4, (x, y, u, v) => (v < -0.35 ? bronze.hi : (v > 0.4 ? bronze.dk : bronze.b)), 1, T_ACC);
      L.p1(Math.round(cxNear * 2), (bodyTop + 6.0) * 2, '#6ef8ec', 1, T_ACC);
      L.ell(cxFar, bodyTop + 5.2, 3.0, 2.4, (x, y, u, v) => (v < -0.35 ? bronze.hi : bronze.md), 1, T_ACC);
    } else {
      for (const side of [-1, 1]) {
        const cx = AX + side * 19;
        L.ell(cx, bodyTop + 5, 5.4, 3.4, (x, y, u, v) => (v < -0.3 ? bronze.hi : (v > 0.4 ? bronze.dk : bronze.b)), 1, T_ACC);
        L.p1(Math.round(cx * 2), (bodyTop + 5) * 2, '#6ef8ec', 1, T_ACC);
      }
    }
  }
}

function drawOutfitMotif128(L, F, P, dir, bodyTop = 46) {
  const { outDef, robe, trim, inner, iron, bronze, snowFur, cape, lin } = P;
  const oid = outDef.id;
  const bt2 = bodyTop * 2;
  const isSide = dir === 'east' || dir === 'west';
  const s = dir === 'west' ? -1 : 1;
  const pxS = dx2 => Math.round(PAX + s * dx2);
  if (oid === 'frost_fur' && lin !== 'juxiong') {
    if (isSide) {
      const pA = pxS(-30), pB = pxS(24);
      for (let px = Math.min(pA, pB); px <= Math.max(pA, pB); px++) {
        const dx = ((px - PAX) * 0.5) * s;
        const slope = Math.max(0, Math.round((Math.abs(dx + 2.0) - 7.5) * 1.1));
        const tuft = Math.round(Math.sin(px * 0.45) * 2.2);
        const y0 = bt2 - 2 + slope;
        const y1 = bt2 + 9 + tuft + Math.floor(slope * 0.5);
        for (let py = y0; py <= y1; py++) {
          if (L.T1(px, Math.min(PS - 1, py + 4)) !== T_CLOTH) continue;
          L.p1(px, py, py <= y0 + 2 ? snowFur.hi : (py >= y1 - 2 ? snowFur.md : snowFur.b), 1, T_ACC);
        }
      }
    } else {
      for (let px = 30; px <= 97; px++) {
        const ex = Math.abs(px - PAX) * 0.5;
        const tuft = Math.round(Math.sin(px * 0.42) * 2.6 + ((px * 3) % 3));
        const y0 = bt2 - 4 + Math.max(0, Math.round((ex - 10) * 0.7));
        const y1 = bt2 + 9 + tuft - Math.max(0, Math.round((ex - 13) * 0.6));
        for (let py = y0; py <= y1; py++) {
          L.p1(px, py, py <= y0 + 2 ? snowFur.hi : (py >= y1 - 2 ? snowFur.md : snowFur.b), 1, T_ACC);
        }
      }
    }
  } else if (oid === 'smith_apron') {
    const leather = ramp('#3a2216', '#140a06', '#9a684a');
    if (dir === 'south') {
      for (let py = bt2 + 12; py < PS; py++) for (let px = 46; px <= 81; px++) {
        L.p1(px, py, (px <= 48 || px >= 79) ? leather.dk : (py <= bt2 + 14 ? leather.lt : leather.b), 1, T_ACC);
      }
      for (const sx of [48, 76]) {
        L.rect1(sx, bt2, 4, 15, leather.dk, 1, T_ACC);
        L.rect1(sx + 1, bt2, 2, 14, leather.lt, 1, T_ACC);
        L.rect1(sx, bt2 + 11, 4, 3, GOLD.hi, 1, T_ACC);
      }
    } else if (isSide) {
      const pA = pxS(-4), pB = pxS(20);
      for (let py = bt2 + 12; py < PS; py++) for (let px = Math.min(pA, pB); px <= Math.max(pA, pB); px++) {
        L.p1(px, py, px < PAX ? leather.lt : leather.b, 1, T_ACC);
      }
      const stX = pxS(-2) - 2;
      L.rect1(stX, bt2, 4, 14, leather.dk, 1, T_ACC); L.rect1(stX, bt2 + 11, 4, 3, GOLD.hi, 1, T_ACC);
    } else {
      L.line1(46, bt2 + 2, 81, bt2 + 24, leather.dk, 1, T_ACC);
      L.line1(81, bt2 + 2, 46, bt2 + 24, leather.b, 1, T_ACC);
    }
  } else if (oid === 'monk_ochre') {
    const sash = ramp('#9a2c18', '#380a06', '#f4a261');
    if (dir === 'south' || dir === 'north') {
      for (let py = bt2; py < PS; py++) {
        const t = (py - bt2) * 0.5;
        const x0 = Math.round(40 + t * 1.1), x1 = Math.min(106, x0 + 24);
        for (let px = x0; px <= x1; px++) {
          L.p1(px, py, px <= x0 + 2 ? GOLD.hi : (px >= x1 - 2 ? sash.dk : sash.b), 1, T_ACC);
        }
      }
      if (dir === 'south') {
        for (let i = 0; i < 9; i++) {
          const ang = (i / 8) * Math.PI;
          const bx = Math.round(PAX - Math.cos(ang) * 14), by = Math.round(bt2 + 3 + Math.sin(ang) * 10);
          L.rect1(bx - 1, by - 1, 3, 3, '#4a2812', 1, T_ACC); L.p1(bx - 1, by - 1, '#c89254', 1, T_ACC);
        }
      }
    } else {
      const pA = pxS(-16), pB = pxS(18);
      for (let py = bt2 + 4; py < PS; py++) for (let px = Math.min(pA, pB); px <= Math.max(pA, pB); px++) {
        if ((px + py) % 3 === 0) L.p1(px, py, sash.b, 0.9, T_ACC);
      }
      for (let i = 0; i < 6; i++) {
        const bx = pxS(-2 + i * 3.8), by = bt2 + 4 + Math.round(Math.sin((i / 5) * Math.PI) * 8);
        L.rect1(bx - 1, by - 1, 3, 3, '#4a2812', 1, T_ACC); L.p1(bx - 1, by - 1, '#c89254', 1, T_ACC);
      }
    }
  } else if (oid === 'merchant_gold') {
    if (dir === 'south' || dir === 'north') {
      L.ell(AX, bodyTop + 10, 5.2, 5.2, (x, y, u, v) => {
        const r = u * u + v * v;
        if (r > 0.65) return u + v < 0 ? GOLD.hi : GOLD.b;
        if (r < 0.22) return GOLD.hi;
        return trim.md;
      }, 1, T_ACC);
    } else {
      L.ell(AX + s * 3.8, bodyTop + 10, 3.6, 4.6, (x, y, u, v) => (u * u + v * v > 0.5 ? GOLD.hi : trim.md), 1, T_ACC);
    }
  } else if (oid === 'noble_purple') {
    if (dir === 'south' || dir === 'north') {
      for (let px = 28; px <= 99; px++) {
        const ex = Math.abs(px - PAX) * 0.5;
        const scallop = Math.round(Math.abs(Math.sin(ex * 0.45)) * 4.5);
        const y0 = bt2 + Math.max(0, Math.round((ex - 11) * 0.65));
        const y1 = bt2 + 12 + scallop - Math.max(0, Math.round((ex - 14) * 0.6));
        for (let py = y0; py <= y1; py++) {
          const isEdge = py >= y1 - 2 || py <= y0 + 1;
          L.p1(px, py, isEdge ? GOLD.hi : (ex < 8 ? '#6d28d9' : '#5b21b6'), 1, T_ACC);
        }
      }
      if (dir === 'south') {
        L.rect1(61, bt2 + 8, 6, 6, JADE.b, 1, T_ACC); L.rect1(62, bt2 + 9, 2, 2, JADE.hi, 1, T_ACC);
      }
    } else {
      // 严紧贴合侧肩衣袍轮廓的紫金云肩（记录每列首个 T_CLOTH 顶边，仅上下 2px 鎏金描边！）
      const pA = pxS(-30), pB = pxS(22);
      for (let px = Math.min(pA, pB); px <= Math.max(pA, pB); px++) {
        const dx = ((px - PAX) * 0.5) * s;
        const slope = Math.max(0, Math.round((Math.abs(dx + 2.0) - 7.0) * 1.1));
        const y0 = bt2 + slope;
        const y1 = bt2 + 12 + Math.round(Math.abs(Math.sin(px * 0.24)) * 3.2) + Math.floor(slope * 0.35);
        let topHit = -1;
        for (let py = y0; py <= y1; py++) {
          if (L.T1(px, py) !== T_CLOTH) continue;
          if (topHit < 0) topHit = py;
          const isEdge = py <= topHit + 1 || py >= y1 - 2;
          L.p1(px, py, isEdge ? GOLD.hi : (px < PAX ? '#6d28d9' : '#5b21b6'), 1, T_ACC);
        }
      }
      L.rect1(pxS(7.5) - 2, bt2 + 8, 5, 5, JADE.b, 1, T_ACC); L.rect1(pxS(7.5) - 1, bt2 + 9, 2, 2, JADE.hi, 1, T_ACC);
    }
  } else if (oid === 'guard_brig') {
    if (isSide) {
      const pA = pxS(-24), pB = pxS(22);
      for (let py = bt2 + 8; py < PS - 4; py += 7) for (let px = Math.min(pA, pB); px <= Math.max(pA, pB); px += 7) L.rect1(px, py, 2, 2, '#e2e8f0', 1, T_ACC);
    } else {
      for (let py = bt2 + 8; py < PS - 4; py += 7) for (let px = 38; px <= 90; px += 8) {
        L.rect1(px, py, 2, 2, '#cbd5e1', 1, T_ACC); L.p1(px, py, '#ffffff', 1, T_ACC);
      }
    }
  } else if (oid === 'night_garb') {
    if (dir === 'south') {
      L.rect1(50, bt2 - 4, 28, 6, '#18181b', 1, T_ACC); L.rect1(50, bt2 - 4, 28, 2, '#dc2626', 1, T_ACC);
      L.line1(40, bt2 + 4, 86, bt2 + 28, '#dc2626', 1, T_ACC);
      L.line1(86, bt2 + 4, 40, bt2 + 28, '#991b1b', 1, T_ACC);
    } else if (isSide) {
      const pA = pxS(-12), pB = pxS(16);
      L.rect1(Math.min(pA, pB), bt2 - 4, Math.abs(pB - pA), 6, '#18181b', 1, T_ACC);
      L.rect1(Math.min(pA, pB), bt2 - 4, Math.abs(pB - pA), 2, '#dc2626', 1, T_ACC);
      L.line1(pxS(-18), bt2 + 4, pxS(18), bt2 + 26, '#dc2626', 1, T_ACC);
      L.line1(pxS(16), bt2 + 4, pxS(-14), bt2 + 26, '#991b1b', 1, T_ACC);
    }
  } else if (oid === 'cyber_vest') {
    if (dir === 'south') {
      L.line1(44, bt2 + 6, 56, bt2 + 16, '#2dd4bf', 1, T_ACC);
      L.line1(83, bt2 + 6, 71, bt2 + 16, '#2dd4bf', 1, T_ACC);
      L.rect1(59, bt2 + 13, 10, 7, '#0f172a', 1, T_ACC);
      L.rect1(61, bt2 + 15, 6, 3, '#5eead4', 1, T_ACC);
      glow(F, AX, bodyTop + 8, 3.6, '#2dd4bf', 0.28);
    } else if (isSide) {
      L.line1(pxS(-14), bt2 + 7, pxS(4), bt2 + 15, '#2dd4bf', 1, T_ACC);
      L.rect1(pxS(7.5) - 4, bt2 + 13, 8, 6, '#0f172a', 1, T_ACC);
      L.rect1(pxS(7.5) - 2, bt2 + 15, 4, 2, '#5eead4', 1, T_ACC);
      glow(F, AX + s * 3.8, bodyTop + 8, 3.2, '#2dd4bf', 0.26);
    } else {
      L.line1(48, bt2 + 8, 79, bt2 + 8, '#2dd4bf', 1, T_ACC);
      L.rect1(60, bt2 + 12, 8, 8, '#5eead4', 1, T_ACC);
    }
  } else if (oid === 'healer_jade') {
    if (dir === 'south' || dir === 'north') {
      for (let i = 0; i < 32; i++) {
        const px = dir === 'south' ? (42 + Math.round(i * 1.35)) : (85 - Math.round(i * 1.35));
        L.rect1(px, bt2 + 2 + i, 4, 2, '#6b4c35', 1, T_ACC);
        if (i % 7 === 0) L.p1(px + 1, bt2 + 2 + i, JADE.hi, 1, T_ACC);
      }
    } else {
      L.line1(pxS(-12), bt2 + 2, pxS(16), bt2 + 28, '#6b4c35', 1, T_ACC);
      L.line1(pxS(-10), bt2 + 2, pxS(18), bt2 + 28, JADE.b, 1, T_ACC);
    }
  } else if (oid === 'harbor_coat') {
    if (dir === 'south') {
      for (let px = 50; px <= 77; px++) {
        const fold = Math.round((14 - Math.abs(px - PAX)) * 0.56);
        L.rect1(px, bt2 + fold, 1, 5, px < PAX ? robe.b : robe.dk, 1, T_COLLAR);
        L.rect1(px, bt2 + fold, 1, 2, px < PAX ? GOLD.hi : GOLD.b, 1, T_COLLAR);
      }
      for (const py of [bt2 + 10, bt2 + 18, bt2 + 26]) {
        L.rect1(53, py, 3, 3, GOLD.hi, 1, T_ACC); L.rect1(72, py, 3, 3, GOLD.b, 1, T_ACC);
      }
    } else if (isSide) {
      const pA = pxS(-10), pB = pxS(16);
      L.rect1(Math.min(pA, pB), bt2 - 3, Math.abs(pB - pA), 5, robe.dk, 1, T_ACC);
      L.rect1(Math.min(pA, pB) + 2, bt2 - 3, Math.abs(pB - pA) - 4, 2, GOLD.hi, 1, T_ACC);
      for (const py of [bt2 + 10, bt2 + 18, bt2 + 26]) {
        L.rect1(pxS(2) - 1, py, 3, 3, GOLD.hi, 1, T_ACC);
        L.rect1(pxS(14) - 1, py, 3, 3, GOLD.b, 1, T_ACC);
      }
    }
  } else if (oid === 'desert_wrap') {
    if (dir === 'south' || dir === 'north') {
      for (let px = 34; px <= 94; px++) {
        const sag = Math.round(Math.sin(((px - 34) / 60) * Math.PI) * 10);
        for (let py = bt2 + 1; py <= bt2 + 9 + sag; py++) {
          L.p1(px, py, py >= bt2 + 8 + sag ? GOLD.hi : (py <= bt2 + 3 ? trim.lt : '#b4692c'), 1, T_ACC);
        }
      }
    } else {
      const pA = pxS(-26), pB = pxS(22);
      const lo = Math.min(pA, pB), hi = Math.max(pA, pB);
      for (let px = lo; px <= hi; px++) {
        const sag = Math.round(Math.sin(((px - lo) / Math.max(1, hi - lo)) * Math.PI) * 8);
        for (let py = bt2 + 1; py <= bt2 + 8 + sag; py++) L.p1(px, py, py >= bt2 + 7 + sag ? GOLD.hi : '#b4692c', 1, T_ACC);
      }
    }
  } else if (oid === 'crimson_armor') {
    if (dir === 'south') {
      L.ell(AX, bodyTop + 11, 4.4, 4.0, (x, y, u, v) => (u + v < -0.2 ? GOLD.hi : GOLD.b), 1, T_ACC);
      L.rect1(62, bt2 + 21, 4, 2, '#dc2626', 1, T_ACC);
    } else if (isSide) {
      L.ell(AX + s * 3.8, bodyTop + 11, 3.6, 3.8, (x, y, u, v) => (u + v < -0.2 ? GOLD.hi : GOLD.b), 1, T_ACC);
    }
  } else if (oid === 'starship_gold') {
    if (isSide) {
      for (const [d0, d1, col] of [[-24, -10, GOLD.hi], [10, 20, GOLD.b]]) {
        const a = pxS(d0), b = pxS(d1);
        for (let px = Math.min(a, b); px <= Math.max(a, b); px++) {
          for (let py = bt2 + 2; py <= bt2 + 7; py++) {
            if (L.T1(px, py) !== T_CLOTH) continue;
            L.p1(px, py, py >= bt2 + 6 ? GOLD.b : col, 1, T_ACC);
          }
        }
      }
    } else {
      L.rect1(28, bt2 + 2, 16, 4, GOLD.hi, 1, T_ACC); L.rect1(28, bt2 + 6, 16, 2, GOLD.b, 1, T_ACC);
      L.rect1(84, bt2 + 2, 16, 4, GOLD.hi, 1, T_ACC); L.rect1(84, bt2 + 6, 16, 2, GOLD.b, 1, T_ACC);
      if (dir === 'south') {
        L.p1(56, bt2 + 14, GOLD.hi, 1, T_ACC); L.rect1(55, bt2 + 15, 3, 1, GOLD.hi, 1, T_ACC); L.p1(56, bt2 + 16, GOLD.b, 1, T_ACC);
      }
    }
  } else if (oid === 'sword_white') {
    if (dir === 'south') {
      L.line1(48, bt2 + 4, 64, bt2 + 18, '#38bdf8', 1, T_ACC);
      L.line1(79, bt2 + 4, 64, bt2 + 18, '#0284c7', 1, T_ACC);
      L.rect1(62, bt2 + 17, 4, 4, '#7dd3fc', 1, T_ACC);
    } else if (isSide) {
      L.line1(pxS(-8), bt2 + 4, pxS(8), bt2 + 18, '#38bdf8', 1, T_ACC);
      L.rect1(pxS(8) - 2, bt2 + 17, 4, 4, '#7dd3fc', 1, T_ACC);
    }
  } else if (oid === 'alchemy_red') {
    if (dir === 'south') {
      L.ell(AX, bodyTop + 10, 3.6, 3.6, (x, y, u, v) => (u * u + v * v > 0.45 ? GOLD.hi : '#991b1b'), 1, T_ACC);
      L.p1(63, bt2 + 20, '#fef08a', 1, T_ACC);
    } else if (isSide) {
      L.ell(AX + s * 3.8, bodyTop + 10, 3.0, 3.4, (x, y, u, v) => (u * u + v * v > 0.45 ? GOLD.hi : '#991b1b'), 1, T_ACC);
    }
  } else if (oid === 'scholar_gown') {
    if (dir === 'south') {
      for (let i = 0; i < 24; i++) {
        L.rect1(51 + Math.round(i * 0.55), bt2 + i, 4, 2, '#1e293b', 1, T_ACC);
        L.rect1(74 - Math.round(i * 0.55), bt2 + i, 4, 2, '#1e293b', 1, T_ACC);
      }
    }
  } else if (oid === 'farmer_linen') {
    if (dir === 'south') {
      L.line1(54, bt2 + 12, 74, bt2 + 12, '#d6c5a3', 1, T_ACC);
      L.rect1(62, bt2 + 11, 4, 4, '#a3b18a', 1, T_ACC);
    }
  } else if (oid === 'celadon_hanfu') {
    if (dir === 'south') {
      L.rect1(62, bt2 + 19, 4, 5, JADE.b, 1, T_ACC); L.p1(63, bt2 + 20, JADE.hi, 1, T_ACC);
      L.line1(64, bt2 + 24, 64, bt2 + 30, GOLD.hi, 1, T_ACC);
    } else if (isSide) {
      L.rect1(pxS(7.5) - 2, bt2 + 19, 4, 5, JADE.b, 1, T_ACC); L.p1(pxS(7.5) - 1, bt2 + 20, JADE.hi, 1, T_ACC);
    }
  }
}

// ── 共享 128px 正面头部渲染器（Part A 128×128 立绘与 Part B 128×176 局内全身 100% 共享！） ──
function expression(P) {
  if (P.mood === 'joy' || P.mood === 'blush') return 'smile';
  if (P.mood === 'angry' || P.mood === 'battle' || P.mood === 'sad') return 'stern';
  const id = P.eyeDef.id;
  if (id === 'crescent' || id === 'innocent') return 'smile';
  if (id === 'fierce' || id === 'martial' || P.lin === 'juxiong') return 'stern';
  return ['soft', 'stern', 'smirk', 'smile'][P.f.lips];
}

// 面饰与面部共用屏幕光源。侧面只绘近颊与近耳，面甲下不重复画口部。
function portraitDetails(L, P, side = 0) {
  const id = P.feat.id;
  const skin = P.lin === 'jiou' ? P.porcelain : P.sk;
  if (id === 'silver_rings') {
    for (const sign of side ? [side] : [-1, 1]) {
      const x = Math.round(PAX + sign * (side ? -4.5 : (P.f.w + 1.4) * 2));
      for (let i = 0; i < 2; i++) {
        const y = 69 + i * 7;
        L.rect1(x - 1, y - 4, 3, 3, '#659195', 1, T_ACC);
        L.rect1(x - 2, y - 2, 5, 1, '#e5f4ff', 1, T_ACC);
        L.rect1(x - 3, y - 1, 2, 4, '#dcefff', 1, T_ACC);
        L.rect1(x + 2, y - 1, 2, 4, '#7fa7bd', 1, T_ACC);
        L.rect1(x - 2, y + 3, 5, 2, '#47868a', 1, T_ACC);
      }
    }
    return;
  }
  if (P.lin === 'xuanjia') return;
  if (id === 'split_beard') {
    const hair = P.hair;
    for (const sign of [-1, 1]) {
      const x = Math.round(PAX + (side ? 13 * side + sign * 2 : 3 * sign));
      const y = Math.round(P.f.chin * 2) - 6;
      const len = 18 + (side && sign !== side ? -5 : 2);
      for (let j = 0; j < len; j++) {
        const width = Math.max(1, Math.round(3.5 * (1 - j / len)));
        const p = x + Math.round(Math.sin(j / len * 2.2) * (side ? side * 3 : sign * 4));
        L.rect1(p - width, y + j, width * 2, 1, sign === 1 ? hair.md : hair.b, 1, T_HAIRF);
        L.p1(p - width, y + j, hair.lt, 1, T_HAIRF);
      }
    }
    return;
  }
  for (const sign of side ? [side] : [-1, 1]) {
    const x = Math.round(PAX + sign * (side ? 6 : 13));
    const y = side ? 66 : 68;
    if (id === 'rouge') {
      L.rect1(x - 4, y + 1, 9, 3, '#d93653', 0.44, T_SKIN);
      L.rect1(x - 3, y, 6, 5, '#fb6785', 0.40, T_SKIN);
      for (let j = -2; j <= 2; j += 2) L.line1(x + j, y + 3, x + j + 1, y + 1, '#bb3242', 0.80, T_ACC);
    } else if (id === 'freckles') {
      const sepia = mix(skin.dk, '#4c231e', 0.55);
      for (const [dx, dy] of [[-4,1],[-2,3],[0,0],[3,2],[2,5]]) {
        L.rect1(x + dx * sign, y + dy, 2, 1, sepia, 0.89, T_ACC);
      }
    } else if (id === 'cloud_tattoo') {
      L.rect1(x - 4, y + 2, 9, 2, '#0d515f', 1, T_ACC);
      L.rect1(x + 1, y - 1, 2, 4, '#247984', 1, T_ACC);
      L.rect1(x - 3, y - 1, 5, 2, '#58e5e3', 1, T_ACC);
      L.line1(x + sign * 4, y + 3, x, y + 7, '#1c6c7c', 1, T_ACC);
      L.rect1(x - 1, y + 6, 2, 2, '#b7fff2', 1, T_ACC);
    }
  }
}

// 逐层收束胡须，顺下颌连接鬓角。中间留出嘴部说话时的开合范围。
function drawFrontBeard(L, P, M = null) {
  const { hair: h, feat } = P;
  const long = feat.id === 'sage_whiskers', narrow = feat.id === 'goatee';
  const scale = M ? 1 : 2;
  const chin = M ? M.chinY : P.f.chin * 2;
  const cx = M ? 31.5 : PAX;
  const mouth = M ? Math.min(chin-2, Math.round(M.headY+4.5)+8) : Math.max(74, Math.round(chin)-8);
  const lock = (x0, y0, x1, y1, r, curl = 0) => {
    for (let y = Math.round(y0); y <= y1; y++) {
      const t = (y-y0) / (y1-y0);
      const tx = x0 + (x1-x0)*t + curl*Math.sin(t*Math.PI);
      const x = cx + tx*scale, w = Math.max(0.56, r*scale*(1-t*t));
      for (let i = Math.ceil(x-w); i <= x+w; i++) {
        const f = (i-x) / w;
        const color = f > 0.42 || t > 0.87 ? h.dk : f < -0.7 ? h.lt : f < 0 ? h.b : h.md;
        if (M) L.p(i,y,color,C_HAIRF);
        else L.p1(i,y,color,1,T_HAIRF);
      }
    }
  };
  const base = mouth + (M ? 1 : 4);
  if (!narrow) for (const side of [-1,1]) {
    const width = M ? M.face.rx : P.f.w;
    if (!long) lock(side*(width-2.1),mouth-1.5*scale,side*4.4,chin+1.2*scale,1.85,side*0.6);
    lock(side*1.6,mouth-1.4*scale,side*5.9,mouth+2.6*scale,1.6,side*1.1);
    lock(side*4.5,mouth+1.6*scale,side*(long?3.3:1.5),chin+(long?9:3)*scale,2.5,side*0.6);
  }
  lock(0,base,0.4,chin+(long?13:narrow?4.4:4)*scale,narrow?2.2:3.3,-0.6);
}

function drawHeadSouth128(L, F, P) {
  const { isFem, lin, f, sk, hairDef, hair, browDef, eyeDef, eyeColDef, eyeGlint, jiouIris, feat, robe, trim, iron, bronze, tigerFur, horn, porcelain, rim } = P;
  const tb = hairDef.topBun;
  const isXuanjia = lin === 'xuanjia';
  const isKunlun = lin === 'juxiong';
  const isJiou = lin === 'jiou';
  const isLingyu = lin === 'lingyu';
  const isCowl = tb === 'cowl';
  const isHat = tb === 'hat_cone';
  const isShaved = tb === 'band';
  const isShortCrop = tb === 'short';
  const faceSk = isJiou ? porcelain : sk;
  const hasOrganicHair = !isShaved && !isShortCrop;

  // 4) 头部与精致国风五官（全八大灵裔统一采用宋韵精绘人面，拒绝方块机眼/兽吻/铁桶头！）
  const hasTopEars = lin === 'fox_yaoxiu' || lin === 'tiger_yaoxiu';
  if (!hasTopEars && (!isFem || isShaved || isShortCrop || tb === 'helm' || tb === 'tao_bun' || isKunlun || isXuanjia)) {
    drawEars(L, f, faceSk);
  }
  if (isShaved) {
    L.ell(AX, 23, 11.2, 10.5, (x, y, u, v) => (u < -0.45 && v < 0 ? faceSk.hi : u > 0.45 ? faceSk.md : faceSk.b), 1, T_SKIN);
  } else if (isShortCrop) {
    L.ell(AX, 21.8, 12.2, 10.6, (x, y, u, v) => (y > 22 ? null : (v < -0.45 ? hair.lt : ((x * 3 + y) % 5 === 0 ? hair.md : hair.b))), 1, T_HAIRF);
  }
  drawFace(L, f, faceSk);
  neckShade(L, faceSk);

  // 各灵裔专属面部灵纹
  if (lin === 'tiger_yaoxiu') {
    const st = darken(tigerFur.xd, 0.4);
    for (let x = 29; x <= 34; x++) { L.p(x, 19, st, 0.92, T_ACC); L.p(x, 23, st, 0.92, T_ACC); }
    for (let x = 30; x <= 33; x++) L.p(x, 21, st, 0.92, T_ACC);
    for (let y = 19; y <= 23; y++) { L.p(31, y, st, 0.95, T_ACC); L.p(32, y, st, 0.95, T_ACC); }
    L.s(22, 34, st, 0.72, T_ACC); L.s(23, 34, st, 0.62, T_ACC); L.s(22, 36, st, 0.72, T_ACC);
  } else if (lin === 'dragon_born') {
    L.s(22, 34, horn.hi, 0.8, T_ACC); L.s(23, 35, horn.b, 0.75, T_ACC); L.s(22, 36, horn.lt, 0.7, T_ACC);
  } else if (isLingyu) {
    // 128×128 精雕眉心星璇菱印（仿洄岫灵使）
    L.p1(63, 39, '#e8fffd', 1, T_ACC); L.p1(64, 39, '#a8fff6', 1, T_ACC);
    L.p1(62, 40, '#88f8ee', 1, T_ACC); L.p1(63, 40, '#ffffff', 1, T_ACC); L.p1(64, 40, '#d8fffb', 1, T_ACC); L.p1(65, 40, '#58e8dc', 1, T_ACC);
    L.p1(61, 41, '#48d8d0', 1, T_ACC); L.p1(62, 41, '#a8fff6', 1, T_ACC); L.p1(63, 41, '#ffffff', 1, T_ACC); L.p1(64, 41, '#ffffff', 1, T_ACC); L.p1(65, 41, '#78f4e8', 1, T_ACC); L.p1(66, 41, '#28b8b0', 1, T_ACC);
    L.p1(62, 42, '#38d0c8', 1, T_ACC); L.p1(63, 42, '#a8fff6', 1, T_ACC); L.p1(64, 42, '#58e8dc', 1, T_ACC); L.p1(65, 42, '#24a8a4', 1, T_ACC);
    L.p1(63, 43, '#28b8b0', 1, T_ACC); L.p1(64, 43, '#189898', 1, T_ACC);
    L.p1(63, 45, '#6ef8ea', 0.9, T_ACC); L.p1(64, 45, '#38d0c8', 0.85, T_ACC);
    glow(F, AX, 21.0, 2.8, '#6ef8ea', 0.36);
  } else if (isKunlun) {
    drawKunlunWuRunes(L, F, 'south');
  } else if (isJiou) {
    // 128×128 白玉瓷面 1px 鎏金微细金缮拼缝（外颊收颌，典雅含蓄）
    L.line1(44, 65, 51, 80, GOLD.b, 0.85, T_ACC);
    L.line1(83, 65, 76, 80, GOLD.md, 0.85, T_ACC);
    L.line1(45, 65, 52, 80, '#8f897f', 0.36, T_ACC);
    L.line1(82, 65, 75, 80, '#8f897f', 0.36, T_ACC);
    // 眉心翠玉灵晶（金托镶嵌，1px 刻面）
    L.p1(63, 38, GOLD.hi, 1, T_ACC); L.p1(64, 38, GOLD.b, 1, T_ACC);
    L.p1(61, 41, GOLD.hi, 0.95, T_ACC); L.p1(66, 41, GOLD.md, 0.95, T_ACC);
    L.p1(62, 40, '#9ffcf0', 1, T_ACC); L.p1(63, 40, '#d8fffb', 1, T_ACC); L.p1(64, 40, '#48ece0', 1, T_ACC); L.p1(65, 40, '#28c8bc', 1, T_ACC);
    L.p1(62, 41, '#6ef8ec', 1, T_ACC); L.p1(63, 41, '#ffffff', 1, T_ACC); L.p1(64, 41, '#9ffcf0', 1, T_ACC); L.p1(65, 41, '#28c8bc', 1, T_ACC);
    L.p1(63, 42, '#24b8b0', 1, T_ACC); L.p1(64, 42, '#188888', 1, T_ACC);
    L.p1(63, 43, GOLD.b, 0.9, T_ACC); L.p1(64, 43, GOLD.dk, 0.9, T_ACC);
    glow(F, AX, 20.8, 2.6, '#58f4e8', 0.34);
  }

  // 眉与星眸（14 种眉形 + 16 种眼眸全差异化生效，不再被灵裔覆盖）
  const browMap = {
    crest: BROW.crest, slope: BROW.slope, brush: BROW.brush, wing: BROW.wing,
    sword: BROW.sword, willow: BROW.fem, heroic: BROW.thick, stern: BROW.angry,
    dot: BROW.dot, arched: BROW.arched, calm: BROW.gentle, elder: BROW.elder, scarred: BROW.sword, flame: BROW.flame,
  };
  const browPts = browMap[browDef.id] || (isFem ? BROW.fem : BROW.bold);
  const browCol = isFem ? mix(hair.dk, faceSk.md, 0.25) : hair.xd;
  drawBrows(L, browPts, browCol, 0, browDef.id === 'scarred');

  const eyeMap = {
    star: isFem ? EYE.fem : EYE.male, phoenix: EYE.slit, martial: EYE.sharp, gentle: EYE.gentle,
    innocent: EYE.innocent, fierce: EYE.fierce, calm: EYE.kind, spirit: isFem ? EYE.fem : EYE.male,
    zen: EYE.zen, monocle: isFem ? EYE.fem : EYE.male, crescent: EYE.smile, deep: EYE.deep,
  };
  const eyePat = eyeMap[eyeDef.id] || EYE[eyeDef.id] || (isFem ? EYE.fem : EYE.male);
  const lashCol = isFem ? '#1a1222' : '#100c1c';
  const irisHex = isJiou ? jiouIris : eyeColDef.hex;
  drawEyes(L, P.blink ? EYE.zen : eyePat, 29, eyePal(irisHex, lashCol, faceSk.b), f.eyeGap);
  if (!P.blink && eyeDef.id !== 'zen' && eyeDef.id !== 'crescent') {
    L.s(27, 31, isXuanjia ? mix(eyeGlint, '#ffe896', 0.45) : eyeGlint, (eyeDef.glow || isJiou || isXuanjia) ? 0.92 : 0.72);
  }
  if (!P.blink && eyeDef.id === 'spirit') {
    L.s1(52, 62, '#fff4b8', 0.95, T_EYE); L.s1(55, 62, '#7ff4ff', 0.95, T_EYE);
    L.s1(53, 60, '#fff4b8', 0.9, T_EYE);  L.s1(54, 64, '#7ff4ff', 0.9, T_EYE);
  } else if (!P.blink && eyeDef.id === 'deep') {
    L.s1(51, 63, '#ffffff', 0.9, T_EYE);
  }
  if (!P.blink && (eyeDef.glow || isJiou)) {
    glow(F, 26.5, 31, 3.0, isJiou ? '#6ef8ec' : eyeGlint, 0.24);
    glow(F, 36.5, 31, 3.0, isJiou ? '#6ef8ec' : eyeGlint, 0.24);
  }
  if (lin === 'fox_yaoxiu') {
    L.s(22, 29, '#c83448', 0.85, T_ACC); L.s(23, 30, '#e04a5a', 0.55, T_ACC);
  }
  if (isFem && !isXuanjia) blush(L, faceSk, 29, isJiou ? 0.22 : 0.34);
  if (!isXuanjia) {
    nose(L, faceSk, f.bridge < 2 ? 'f' : 'm');
    if (f.bridge === 1 || f.bridge === 3) {
      L.line1(62, 63, 62, 68, faceSk.hi, 0.76, T_SKIN);
      L.line1(65, 65, 66, 69, faceSk.md, 0.72, T_SKIN);
    }
    if (f.bridge === 2) {
      L.rect1(60, 69, 8, 2, faceSk.md, 0.85, T_SKIN);
      L.rect1(61, 70, 2, 1, faceSk.dk, 0.94, T_SKIN);
      L.rect1(65, 70, 2, 1, faceSk.dk, 0.94, T_SKIN);
      L.rect1(61, 68, 3, 1, faceSk.hi, 0.85, T_SKIN);
    } else if (f.bridge === 3) {
      L.line1(65, 59, 65, 65, faceSk.md, 0.58, T_SKIN);
      L.line1(66, 65, 67, 69, faceSk.md, 0.82, T_SKIN);
      L.line1(67, 69, 64, 71, faceSk.dk, 0.74, T_SKIN);
    }
    const my = Math.max(74, Math.round(f.chin * 2) - 8);
    if (P.talk) {
      const dark = mix(faceSk.dk, '#490c20', 0.68);
      L.rect1(60, my, 8, 2, dark, 1, T_SKIN);
      L.rect1(61, my + 2, 6, P.talk, dark, 1, T_SKIN);
      if (P.talk === 2) L.rect1(61, my, 6, 1, '#ffead6', 1, T_SKIN);
      L.rect1(62, my + P.talk, 4, 1, '#ea7583', 1, T_SKIN);
    } else {
      mouth(L, expression(P), faceSk, my / 2);
    }
  }

  // 20 种面部特征精绘（玄面游侠自动过滤会被半面甲遮挡的下颌特征）
  if (feat.id === 'cinnabar_dot') {
    const ly = (lin === 'tiger_yaoxiu' || isKunlun || isLingyu || isJiou) ? 25 : 21;
    for (const [x, y, c] of [[31, ly, '#ff7a80'], [32, ly, '#ff5a66'], [31, ly + 1, '#e01e3c'], [32, ly + 1, '#c8142e'], [30, ly + 2, '#e01e3c'], [33, ly + 2, '#c8142e']]) L.p(x, y, c, 1, T_ACC);
    glow(F, 31.5, ly + 1, 2.4, '#ff4a6a', 0.3);
  } else if (feat.id === 'cheek_scar') {
    const scCol = mix(faceSk.dk, '#9c262a', 0.62);
    L.line(23, 24, 25, 27, scCol, 0.95, T_ACC);
    if (!isXuanjia) { L.line(22, 33, 27, 38, scCol, 0.95, T_ACC); L.p(23, 33, faceSk.hi, 0.75, T_ACC); }
  } else if (feat.id === 'tear_mole') {
    L.p(38, 33, '#241820', 0.95, T_ACC);
  } else if (!isXuanjia && ['goatee','full_beard','sage_whiskers'].includes(feat.id)) {
    drawFrontBeard(L, P);
  } else if (feat.id === 'eyepatch') {
    L.rect(23, 28, 7, 5, '#181822', 1, T_ACC); L.line(20, 26, 43, 31, '#262632', 0.9, T_ACC);
  } else if (feat.id === 'round_glasses') {
    for (const cx of [26.5, 36.5]) {
      L.ell(cx, 30.5, 3.6, 3.2, (x, y, u, v) => (u * u + v * v > 0.62 ? (u + v < 0 ? bronze.hi : bronze.b) : null), 1, T_ACC);
      L.p(cx - 1, 29, '#ffffff', 0.7, T_ACC);
    }
    L.line(30, 30, 33, 30, bronze.b, 1, T_ACC);
  } else if (!isXuanjia && feat.id === 'veil') {
    for (let y = 34; y <= 43; y++) {
      const hw = Math.max(4, faceW(y, f) + 1);
      for (let x = 32 - hw; x <= 31 + hw; x++) {
        L.p(x, y, y === 34 ? trim.hi : (x > AX + 3 ? robe.md : robe.lt), 0.92, T_ACC);
      }
    }
  } else if (!isXuanjia && feat.id === 'war_paint') {
    for (let x = 23; x <= 26; x++) { L.s(x, 34, '#c82834', 0.85, T_ACC); L.s(x, 36, '#9c1c28', 0.72, T_ACC); }
  } else if (!isXuanjia && feat.id === 'cyber_line') {
    L.line(36, 34, 40, 34, '#4ef8ee', 0.85, T_ACC); L.line(40, 34, 40, 38, '#4ef8ee', 0.85, T_ACC); L.p(40, 38, '#ffffff', 1, T_ACC);
  } else if (!isXuanjia && feat.id === 'stubble') {
    for (let y = 37; y <= 42; y++) for (let x = 25; x <= 38; x++) {
      if (L.T(x, y) === T_SKIN && (x + y) % 2 === 0) L.p(x, y, '#4a424c', 0.28);
    }
  }
  if (eyeDef.monocle && feat.id !== 'spirit_monocle') {
    drawMohistMonocleSouth(L, F, P);
  }

  // 玄面游侠暗金玄铁半面甲（盖在下半脸之上、发鬓之下，双眸凛然外露）
  if (isXuanjia) drawXuanjiaHalfMaskSouth(L, P);

  // 5) 前发刘海与垂鬓（9 种 bangs 全差异化 + 完整保留天使光环与额前投影！）
  if (hasOrganicHair) {
    const sideLen = hairDef.backLen >= 4 ? 42 : (hairDef.backLen >= 3 ? 39 : (hairDef.backLen === 0 ? 25 : (isFem ? 36 : 29)));
    const keepForeheadClear = lin === 'tiger_yaoxiu' || isKunlun || isLingyu || isJiou;
    const frontLocks = getBangsLocks128(hairDef, isFem, keepForeheadClear);
    const frontBase = hairDef.bangs === 'none' ? 14.5 : (hairDef.bangs === 'short' ? 17.5 : 18);
    hairFront(L, {
      pal: hair, locks: frontLocks, base: frontBase, sideLen, coverEye: hairDef.id === 'asym_short',
      faceHalf: Math.max(9.5, f.w - 0.7), rx: Math.max(14, f.w + 2.4),
    });
    castShadow(L, faceSk, hair);
    if (hairDef.id === 'side_braid') {
      drawBraidSegment(L, hair, 43.5, 22, 30, 3.2);
    } else if (hairDef.id === 'frost_braids') {
      drawBraidSegment(L, hair, 19.5, 22, 30, 3.2);
      drawBraidSegment(L, hair, 43.5, 22, 30, 3.2);
    } else if (tb === 'twin_low') {
      for (const side of [-1, 1]) {
        const bx = AX + side * 14.5;
        drawBraidSegment(L, hair, bx, 34, 24, 3.4);
        L.rect(Math.round(bx - 2), 34, 4, 2, '#dc2626', 1, T_ACC);
        L.rect(Math.round(bx - 1.5), 55, 3, 2, GOLD.hi, 1, T_ACC);
      }
    } else if (hairDef.backLen >= 3 || isFem) {
      const sLen = hairDef.backLen >= 4 ? 34 : (hairDef.backLen === 0 ? 15 : 26);
      strand(L, hair, 20, 23, sLen, -1, 2.5, 1.5);
      strand(L, hair, 43, 23, sLen - 2, 1, 2.5, 1.4);
    } else if (hairDef.backLen >= 1) {
      strand(L, hair, 21, 22, 19, -1, 2, 1.0);
      strand(L, hair, 42, 22, 19, 1, 2, 1.0);
    }
  } else if (isShortCrop) {
    for (let px = 40; px <= 87; px++) {
      const lx = (px - 0.5) / 2;
      const arch = Math.round(((lx - AX) / 11) ** 2 * 4);
      for (let py = 30 + arch; py <= 37 + arch + ((px * 3) % 3); py++) {
        L.p1(px, py, (px + py) % 4 === 0 ? hair.lt : hair.b, 1, T_HAIRF);
      }
    }
    castShadow(L, faceSk, hair);
  }

  // 碧玉耳坠与墨家铜镜绘制在发鬓之上，确保任何发型都清晰可见！
  if (feat.id === 'jade_earrings') {
    for (const sign of [-1, 1]) {
      const x = Math.round(PAX + sign * (f.w + 1.1) * 2);
      L.rect1(x - 1, 68, 3, 3, GOLD.hi, 1, T_ACC);
      L.rect1(x, 71, 2, 4, GOLD.b, 1, T_ACC);
      L.rect1(x - 1, 75, 4, 6, JADE.b, 1, T_ACC);
      L.rect1(x - 1, 74, 2, 5, JADE.hi, 1, T_ACC);
      L.rect1(x, 81, 2, 2, JADE.dk, 1, T_ACC);
    }
  }
  if (feat.id === 'spirit_monocle') drawMohistMonocleSouth(L, F, P);
  portraitDetails(L, P);

  // 6) 灵裔耳羽、兽耳、龙角与墨家青铜齿轮饰
  if (isLingyu && !isCowl) {
    drawLingyuEarPlumes(L, F, P, 'south');
  } else if (isJiou && !isCowl && !isHat) {
    gear(L, 43, 19.5, 2.8, bronze, 8, 1, T_ACC, 0.25);
    L.p(43, 19.5, '#7ff8ee', 1, T_ACC);
    sparkle(F, 45, 17, '#c8fcff');
  } else if (lin === 'fox_yaoxiu' && !isHat) {
    const innerEar = mix(sk.hi, '#ffd4d0', 0.55);
    for (const side of [-1, 1]) {
      for (let i = 0; i <= 23; i++) {
        const py = 35 - i, pcx = PAX + side * (17 + i * 0.45), w = Math.max(0.8, (1 - i / 24.4) * 7.6);
        for (let dx = -Math.ceil(w); dx <= Math.ceil(w); dx++) {
          if (Math.abs(dx) > w) continue;
          const isInner = i > 3 && i < 16 && Math.abs(dx) < w * 0.52;
          L.p1(Math.round(pcx + dx), py, isInner ? innerEar : (i >= 18 ? P.foxFur.dk : (dx * side < 0 ? P.foxFur.lt : P.foxFur.b)), 1, T_ACC);
        }
      }
      L.p1(PAX + side * 18, 30, '#fff8f0', 0.92, T_ACC);
    }
  } else if (lin === 'tiger_yaoxiu' && !isHat) {
    const innerEar = mix(sk.hi, '#ffd8c4', 0.5), st = darken(tigerFur.xd, 0.45);
    for (const side of [-1, 1]) {
      const cx = AX + side * 10.5;
      L.ell(cx, 13, 3.8, 3.6, (x, y, u, v) => (v < -0.35 && Math.abs(u) < 0.35 ? st : (u + v < -0.3 ? tigerFur.lt : (u > 0.35 ? tigerFur.dk : tigerFur.b))), 1, T_ACC);
      L.ell(cx - side * 0.4, 13.8, 1.9, 1.9, innerEar, 1, T_ACC);
    }
  } else if (lin === 'dragon_born' && !isHat) {
    for (const side of [-1, 1]) {
      const bx = AX + side * 7.8;
      L.ell(bx, 15.5, 2.2, 1.4, GOLD.b, 1, T_ACC); L.p1((bx - side) * 2 + 0.5, 30, GOLD.hi, 1, T_ACC);
      for (let i = 0; i <= 25; i++) {
        const t = i / 25, px = PAX + side * (7.8 * 2 + t * 17.0 + Math.sin(t * Math.PI) * 4.4), py = 29 - i * 0.95;
        const w = Math.max(0.8, (1 - t * 0.72) * 3.8);
        for (let d = -Math.ceil(w); d <= Math.ceil(w); d++) {
          if (Math.abs(d) > w) continue;
          L.p1(px + d, py, d < 0 ? horn.hi : (t > 0.7 ? horn.lt : horn.b), 1, T_ACC);
        }
      }
      for (let j = 0; j < 10; j++) {
        const px = PAX + side * (15.6 + 10 + j * 0.28), py = 18 - j;
        L.p1(px, py, j > 4 ? horn.hi : horn.lt, 1, T_ACC);
        L.p1(px + side, py, horn.b, 0.85, T_ACC);
      }
    }
    sparkle(F, 15, 4, horn.hi); sparkle(F, 48, 4, horn.hi);
  }

  // 7) 32 种发冠与头饰精绘（含宋韵柔弧星渊兜帽、斗笠、双环仙髻、翎羽星冠、护目镜）
  if (isHat) {
    drawBambooHatCone(L, P, 'south');
  } else if (isCowl) {
    L.fill((x, y) => {
      if (y < 8 || y > 48) return null;
      const ex = x - AX;
      const o = (ex / 17.6) ** 2 + ((y - 25.2) / 16.6) ** 2;
      const i = (ex / 13.4) ** 2 + ((y - 27.6) / 14.8) ** 2;
      if (o > 1 || i <= 1) return null;
      if (i <= 1.15) return y < 22 ? GOLD.hi : GOLD.b;
      const pleat = Math.sin(ex * 0.45 + y * 0.08);
      if (y < 14) return robe.lt;
      if (ex > 9) return robe.dk;
      if (ex < -9) return robe.b;
      return pleat > 0.65 ? robe.dk : robe.md;
    }, T_CLOTH);
  } else if (tb === 'plume') {
    drawFeatherCrest(L, F, P, 'south');
  } else if (tb === 'goggles') {
    for (let x = 17; x <= 46; x++) {
      const y = Math.round(16 + ((x - AX) / 14) ** 2 * 3);
      L.p(x, y, '#6a4a30', 1, T_ACC); L.p(x, y + 1, '#3e2818', 1, T_ACC);
    }
    const GL = ramp('#2fc4dc', '#06283a', '#e8ffff');
    for (const cx of [25.5, 37.5]) {
      L.ell(cx, 15, 4.2, 3.6, (x, y, u, v) => (u + v < -0.5 ? bronze.hi : u + v > 0.6 ? bronze.md : bronze.b), 1, T_ACC);
      L.ell(cx, 15, 2.7, 2.3, (x, y, u, v) => (u + v < -0.6 ? GL.hi : u + v > 0.5 ? GL.dk : GL.b), 1, T_ACC);
      L.p(cx - 1.3, 14, '#ffffff', 1, T_ACC);
    }
    L.rect(30, 14, 4, 2, bronze.md, 1, T_ACC);
    sparkle(F, 22, 13, '#ffffff');
  } else if (tb === 'crown' || tb === 'coronet') {
    L.ell(AX, 10, 5, 3.6, (x, y, u, v) => (v < -0.4 && u < 0.3 ? hair.lt : u > 0.4 ? hair.md : hair.b), 1, T_HAIRF);
    const C = tb === 'coronet' ? GOLD : JADE;
    const rows = { 4: [30, 33], 5: [29, 34], 6: [28, 35], 7: [28, 35], 8: [28, 35], 9: [28, 35] };
    for (const [yy, [a, b]] of Object.entries(rows)) for (let x = a; x <= b; x++) {
      const y = +yy;
      L.p(x, y, y === 4 ? C.hi : x <= 29 ? C.lt : x >= 34 ? C.md : C.b, 1, T_ACC);
    }
    L.p(31, 6, GOLD.hi, 1, T_ACC); L.p(32, 6, GOLD.b, 1, T_ACC);
    for (let x = 27; x <= 36; x++) { L.p(x, 10, x < 31 ? GOLD.hi : GOLD.b, 1, T_ACC); L.p(x, 11, GOLD.md, 1, T_ACC); }
    L.line(21, 8, 42, 8, GOLD.b, 1, T_ACC); L.line(22, 9, 41, 9, GOLD.dk, 1, T_ACC);
    sparkle(F, 45, 9, '#ffe9a0');
  } else if (tb === 'helm') {
    const RED = ramp('#b0242c', '#2a0408', '#ffa080');
    L.ell(AX, 9, 4.4, 3.3, (x, y, u, v) => (v < -0.3 && u < 0.2 ? hair.lt : u > 0.4 ? hair.md : hair.b), 1, T_HAIRF);
    for (let x = 27; x <= 36; x++) { L.p(x, 10, x < 31 ? iron.hi : iron.b, 1, T_ACC); L.p(x, 11, iron.md, 1, T_ACC); }
    L.p(31, 5, RED.hi, 1, T_ACC); L.p(32, 5, RED.lt, 1, T_ACC); L.p(31, 6, RED.lt, 1, T_ACC); L.p(32, 6, RED.b, 1, T_ACC);
    for (let x = 19; x <= 44; x++) {
      const y = Math.round(19 + ((x - AX) / 14) ** 2 * 2);
      L.p(x, y, x < 30 ? RED.lt : RED.b, 1, T_ACC); L.p(x, y + 1, RED.b, 1, T_ACC); L.p(x, y + 2, RED.dk, 1, T_ACC);
    }
    L.rect(30, 19, 4, 3, iron.b, 1, T_ACC); L.p(31, 20, GOLD.hi, 1, T_ACC); L.p(32, 20, GOLD.b, 1, T_ACC);
  } else if (tb === 'halo' || tb === 'twin') {
    for (const side of [-1, 1]) {
      const cx = AX + side * 14;
      L.ell(cx, 13.5, 4.4, 4.6, (x, y, u, v) => (tb === 'halo' && u * u + v * v < 0.22 ? hair.xd : (u + v < -0.35 ? hair.hi : (u > 0.35 ? hair.dk : hair.b))), 1, T_HAIRF);
      const rx = Math.round(cx - side * 3);
      L.rect(rx - 1, 16, 3, 2, trim.hi, 1, T_ACC);
      for (let i = 0; i < 8; i++) L.p(rx + side * (i * 0.25), 18 + i, i % 2 ? trim.b : trim.md, 1, T_ACC);
      L.p(rx + side * 2, 26, GOLD.hi, 1, T_ACC);
    }
  } else if (tb === 'pony' || tb === 'ribbon') {
    if (hairDef.id === 'ronin_bun') {
      L.ell(AX, 9.5, 4.6, 3.6, (x, y, u, v) => (v < -0.3 ? hair.lt : hair.b), 1, T_HAIRF);
      L.rect(28, 12, 8, 2, '#d4a373', 1, T_ACC);
      for (const sx of [27, 30, 33, 36]) L.line(sx, 8, sx + (sx < 31 ? -2 : 2), 4, hair.b, 1, T_HAIRF);
    } else {
      const rCol = tb === 'ribbon' ? '#c8343a' : '#3fae86';
      L.rect(41, 8, 4, 3, rCol, 1, T_ACC); L.p(41, 8, mix(rCol, '#ffffff', 0.45), 1, T_ACC);
      L.line(34, 14, 47, 6, JADE.b, 1, T_ACC); L.line(35, 15, 47, 7, JADE.dk, 1, T_ACC);
      L.ell(48, 5, 1.4, 1.4, '#f6fbff', 1, T_ACC); L.line(48, 7, 48, 10, GOLD.b, 1, T_ACC);
      sparkle(F, 50, 4, '#c8ffe8');
    }
  } else if (tb === 'cloud') {
    L.ell(AX - 6, 9.5, 4.8, 3.4, (x, y, u, v) => (u * u + v * v < 0.2 ? hair.xd : (v < -0.3 ? hair.hi : hair.b)), 1, T_HAIRF);
    L.ell(AX + 6, 9.5, 4.8, 3.4, (x, y, u, v) => (u * u + v * v < 0.2 ? hair.xd : (v < -0.3 ? hair.hi : hair.b)), 1, T_HAIRF);
    L.ell(AX, 8.2, 3.8, 3.2, hair.b, 1, T_HAIRF);
    L.rect(27, 10, 10, 2, GOLD.hi, 1, T_ACC); L.p(31, 9, '#f43f5e', 1, T_ACC); L.p(32, 9, '#fda4af', 1, T_ACC);
    sparkle(F, AX, 5, '#ffe9a0');
  } else if (tb === 'tao_bun' || tb === 'pin') {
    L.ell(AX, 10, 4.4, 3.2, (x, y, u, v) => (v < -0.35 && u < 0.25 ? hair.lt : u > 0.4 ? hair.md : hair.b), 1, T_HAIRF);
    L.line(23, 11, 40, 8, tb === 'tao_bun' ? '#a8743a' : JADE.b, 1, T_ACC);
    L.p(22, 11, '#f4e4bc', 1, T_ACC); L.p(41, 8, GOLD.hi, 1, T_ACC);
    if (tb === 'tao_bun') L.rect(29, 12, 6, 2, '#d4a373', 1, T_ACC);
  } else if (tb === 'cap') {
    for (let y = 5; y <= 18; y++) {
      const hw = y < 10 ? 9.5 : (10.5 + ((y - 10) / 8) * 3.2);
      for (let x = Math.ceil(AX - hw); x <= Math.floor(AX + hw); x++) {
        L.p(x, y, y >= 17 ? trim.hi : (x < AX - 4 ? robe.lt : (x > AX + 5 ? robe.dk : robe.b)), 1, T_ACC);
      }
    }
    L.p(31, 17, JADE.hi, 1, T_ACC); L.p(32, 17, JADE.b, 1, T_ACC);
  } else if (tb === 'kerchief') {
    const cloth = ramp('#3d7a66', '#102b24', '#c8f0e2');
    for (let y = 10; y <= 19; y++) {
      const hw = 10.5 + Math.sin(((y - 10) / 9) * Math.PI * 0.8) * 3.8;
      for (let x = Math.ceil(AX - hw); x <= Math.floor(AX + hw); x++) {
        L.p(x, y, y === 19 ? trim.hi : (x < AX - 3 ? cloth.lt : (x > AX + 4 ? cloth.dk : cloth.b)), 1, T_ACC);
      }
    }
    L.ell(45, 18, 2.4, 2.0, cloth.lt, 1, T_ACC);
    L.line(46, 19, 50, 26, cloth.b, 1, T_ACC, 2); L.line(45, 20, 48, 28, cloth.dk, 1, T_ACC);
  } else if (tb === 'spiky') {
    for (const [bx, ty, dx] of [[21, 10, -5], [26, 7.5, -3], [31.5, 6.5, 0.8], [37, 7.5, 3], [42, 10, 5]]) {
      for (let i = 0; i <= 9; i++) {
        const t = i / 9, x = bx + dx * t, y = 16 - (16 - ty) * t, hw = Math.max(0.6, (1 - t) * 2.6);
        for (let d = -hw; d <= hw; d++) L.p(x + d, y, t > 0.7 ? hair.lt : (d > 0 ? hair.dk : hair.b), 1, T_HAIRF);
      }
    }
  } else if (tb === 'fluff') {
    for (const [cx, cy, r] of [[20, 16, 4.4], [25, 11.5, 4.6], [31.5, 10, 5.0], [38, 11.5, 4.6], [43, 16, 4.4], [18, 24, 3.8], [45, 24, 3.8]]) {
      L.ell(cx, cy, r, r * 0.9, (x, y, u, v) => (u + v < -0.35 ? hair.hi : (u + v > 0.4 ? hair.dk : hair.b)), 1, T_HAIRF);
    }
  } else if (tb === 'visor') {
    for (let x = 18; x <= 45; x++) {
      const y = Math.round(17 + ((x - AX) / 14) ** 2 * 2.0);
      L.p(x, y, bronze.hi, 1, T_ACC); L.p(x, y + 1, '#2dd4bf', 0.85, T_ACC); L.p(x, y + 2, '#0d9488', 0.75, T_ACC);
    }
    L.rect(29, 17, 6, 2, '#99f6e4', 1, T_ACC);
    drawBraidSegment(L, hair, 44, 14, 34, 3.2);
    glow(F, AX, 18, 3.4, '#2dd4bf', 0.25);
  } else if (tb === 'circlet' || tb === 'band') {
    for (let x = 19; x <= 44; x++) {
      const y = Math.round(17 + ((x - AX) / 14) ** 2 * 2.2);
      L.p(x, y, x < AX ? GOLD.hi : GOLD.b, 1, T_ACC); L.p(x, y + 1, GOLD.dk, 1, T_ACC);
    }
    if (tb === 'band') {
      for (const bx of [29, 31.5, 34]) { L.p(bx, 13, '#d97706', 0.9, T_ACC); L.p(bx, 15, '#b45309', 0.85, T_ACC); }
    } else {
      L.p(31, 17, eyeGlint, 1, T_ACC); L.p(32, 17, '#ffffff', 1, T_ACC);
      if (hairDef.id === 'dragon_circlet') {
        L.p(25, 16, GOLD.hi, 1, T_ACC); L.p(38, 16, GOLD.hi, 1, T_ACC);
      }
    }
  } else if (tb === 'none' && hairDef.id === 'long_flowing') {
    for (let x = 19; x <= 44; x++) {
      const y = Math.round(14 + ((x - AX) / 14) ** 2 * 4);
      if (L.T(x, y) !== T_HAIRF && L.T(x, y + 1) !== T_HAIRF) continue;
      L.p(x, y, x < 32 ? trim.hi : trim.b, 1, T_ACC); L.p(x, y + 1, trim.md, 1, T_ACC);
    }
    L.p(31, 14, GOLD.hi, 1, T_ACC); L.p(32, 14, GOLD.b, 1, T_ACC);
    sparkle(F, 15, 16, rim);
  }
}

// ── 64×64 正面（south）立绘 ──
function drawPortraitSouth64(L, F, P) {
  const { isFem, lin, f, bodySpec, bodyExtra, sk, hairDef, hair, outDef, robe, trim, inner, iron, cape, porcelain } = P;
  const tb = hairDef.topBun;
  const isXuanjia = lin === 'xuanjia';
  const isKunlun = lin === 'juxiong';
  const isJiou = lin === 'jiou';
  const isLingyu = lin === 'lingyu';
  const isCowl = tb === 'cowl';
  const isShaved = tb === 'band';
  const isShortCrop = tb === 'short';
  const faceSk = isJiou ? porcelain : sk;
  const hasOrganicHair = !isShaved && !isShortCrop;
  const bodyTop = Math.max(44, Math.min(49, 46 + Math.round((bodySpec?.yOff || 0) * 0.45)));

  // 1) 背后披风 / 灵尾 / 太虚披帛 / 宋韵垂褶兜帽深色背衬
  if (isXuanjia || outDef.cloak) {
    for (let y = 42; y < S; y++) {
      const hw = 19 + (y - 42) * 0.62;
      for (let x = Math.ceil(AX - hw); x <= Math.floor(AX + hw); x++) {
        const pleat = Math.sin((x - AX) * 0.45);
        L.p(x, y, pleat < -0.5 ? cape.dk : (x > AX ? cape.md : cape.b), 1, T_CLOTH);
      }
    }
  }
  if (isLingyu) drawCelestialSilkRibbon(L, F, P, 'south');
  else if (lin === 'fox_yaoxiu') drawFoxTail(L, P, [[46, 61], [50, 56], [54, 51], [56, 45], [56, 39], [53, 35]], 5.6, 3.5);
  else if (lin === 'tiger_yaoxiu') drawTigerTail(L, P, [[46, 61], [50, 57], [54, 52], [56, 46], [56, 40], [53, 36]], 3.2, 2.3);
  else if (lin === 'dragon_born') drawDragonTail(L, P, [[46, 61], [51, 56], [55, 50], [57, 44], [55, 38], [52, 35]], 3.3, 2.0);

  if (isCowl) {
    const inHood = (x, y) => ((x - AX) / 17.5) ** 2 + ((y - 25.2) / 16.5) ** 2 <= 1
      || (y >= 25 && y <= 51 && Math.abs(x - AX) <= 17.5 + (y - 25) * 0.14);
    L.fill((x, y) => {
      if (!inHood(x, y)) return null;
      const pleat = Math.sin((x - AX) * 0.55);
      return pleat > 0.55 ? robe.xd : (x > AX ? robe.dk : robe.md);
    }, T_CLOTH);
  }

  // 2) 后发层（全八大灵裔均可保留飘逸国风发式！）
  if (hasOrganicHair) {
    if ((tb === 'pony' || tb === 'ribbon') && hairDef.id !== 'ronin_bun') {
      hairBack(L, hair, (x, y) => {
        if (y < 6 || y > 58) return false;
        const k = (y - 6) / 52, xc = 45 + Math.sin(k * 2.8) * 5.2 + k * 2.6, w = 7.2 * (1 - k * 0.78) + 1.2;
        return Math.abs(x - xc) <= w / 2;
      });
      hairBack(L, hair, longHair(12.5, 0.05, 46));
    } else if (hairDef.backLen >= 4) {
      hairBack(L, hair, longHair(13.8, 0.16, 63));
    } else if (tb === 'goggles') {
      hairBack(L, hair, (x, y) => y >= 12 && y <= 41 - ((x * 3) % 2) && Math.abs(x - AX) <= 14.0 && (y > 20 || ((x - AX) / 14.4) ** 2 + ((y - 24) / 13) ** 2 <= 1));
    } else if (tb === 'helm') {
      const RED = ramp('#b0242c', '#2a0408', '#ffa080');
      for (let i = 0; i < 15; i++) {
        L.p(44 + i, 20 + i * 0.4 + Math.sin(i * 0.7) * 1.1, i % 3 ? RED.b : RED.lt, 1, T_ACC);
        L.p(44 + i * 0.85, 22 + i * 0.7 + Math.sin(i * 0.6 + 1) * 1.1, RED.md, 1, T_ACC);
      }
      hairBack(L, hair, longHair(13.0, 0.03, 41));
    } else if (hairDef.backLen >= 2) {
      hairBack(L, hair, longHair(12.8, 0.11, isFem ? 58 : 52));
    } else if (hairDef.backLen >= 1) {
      hairBack(L, hair, longHair(12.4, 0.06, isFem ? 48 : 42));
    }
  }

  // 3) 颈部与衣袍甲胄
  drawNeck(L, f, faceSk, 52, isKunlun ? Math.max(6.2, bodySpec?.neckW || 6.2) : (bodySpec?.neckW || 5));
  if (isJiou) {
    for (let x = 28; x <= 35; x++) L.p(x, 44, GOLD.md, 0.78, T_ACC);
  }

  const bodyStyle = (tb === 'goggles' || isJiou || outDef.id === 'starship_gold') ? 'mandarin' : 'cross';
  drawBody(L, {
    top: bodyTop,
    style: bodyStyle,
    wide: bodyExtra,
    robe,
    trim,
    inner,
    pattern: outDef.armor || outDef.id === 'noble_purple' || outDef.id === 'starship_gold' || tb === 'coronet' || isLingyu,
  });
  drawBodySpecDetails128(L, P, 'south', bodyTop);

  if (outDef.armor && !isKunlun) {
    scalePlate(L, iron, bodyTop + 4, y => 10 + (y - (bodyTop + 4)) * 0.28, true);
    pauldrons(L, iron, { dx: 19, top: bodyTop + 3, rx: 10, ry: 5.2, edge: trim });
  } else if (tb === 'helm' && !isKunlun) {
    pauldrons(L, iron, { dx: 19, top: bodyTop + 3, rx: 9.5, ry: 5.0 });
  }
  drawOutfitMotif128(L, F, P, 'south', bodyTop);
  if (isXuanjia) drawXuanjiaCloakCollar(L, P, 'south');
  if (isKunlun) drawKunlunFurMantle(L, P, 'south');
  if (isJiou) drawBaguaFurnaceCore(L, F, P, 'south');

  // 4) 共享 128px 头部、五官、发鬓与发冠
  drawHeadSouth128(L, F, P);
}

// ── 128×128 真 3/4 侧颜半身立绘（east / west 独立光影与解剖左右手性，告别 90° 扁平侧脸与粗暴 flipX！） ──
// ── 128×128 正统国风动漫横颜（Side Profile）面部剪影 + 1:1 圆润头骨 + 微转立体肩胸 ──
function side34FaceSpan(ly, f, isFem) {
  const wScale = 0.94 + (f.w - 11.0) * 0.045;
  const chinY = f.chin - 0.5;
  if (ly < f.top - 0.5 || ly > chinY + 0.5) return null;

  // 1) 前额 -> 柔和山根 -> 秀气动漫翘鼻 -> 精致唇线 -> 柔圆下巴（绝无僵硬竖砖与尖锥鸟喙！）
  let dxFront;
  const noseTip = ((isFem ? 10.2 : 10.8) + (f.bridge - 1.5) * 0.36) * wScale
    + (f.id === 'gaunt' ? 0.3 : (f.id === 'round' ? -0.3 : 0));
  const chinPeak = (8.3 + (f.id === 'square' || f.id === 'broad' ? 0.45 : (f.id === 'heart' || f.id === 'sharp' ? -0.25 : 0))) * wScale;

  if (ly <= 25.2) {
    const t = Math.max(0, Math.min(1, (ly - f.top) / Math.max(1, 25.2 - f.top)));
    dxFront = (5.8 + 2.9 * Math.sin(t * Math.PI * 0.5)) * wScale;
  } else if (ly <= 27.6) {
    // 眉弓向鼻梁山根柔和内收
    const t = (ly - 25.2) / 2.4;
    dxFront = (8.7 - 0.65 * Math.sin(t * Math.PI * 0.5)) * wScale;
  } else if (ly <= 31.6) {
    // 秀气动漫斜直鼻梁 -> 俏润小鼻尖
    const t = (ly - 27.6) / 4.0;
    dxFront = 8.05 * wScale + (noseTip - 8.05 * wScale) * Math.pow(t, 0.95);
  } else if (ly <= 33.0) {
    // 鼻底轻收至人中
    const t = (ly - 31.6) / 1.4;
    dxFront = noseTip - (noseTip - 8.45 * wScale) * Math.sin(t * Math.PI * 0.5);
  } else if (ly <= 34.2) {
    // 上唇珠含蓄微探
    const t = (ly - 33.0) / 1.2;
    dxFront = (8.45 + 0.52 * Math.sin(t * Math.PI * 0.7)) * wScale;
  } else if (ly <= 35.2) {
    // 唇缝轻收
    const t = (ly - 34.2) / 1.0;
    dxFront = (8.90 - 0.68 * Math.sin(t * Math.PI * 0.5)) * wScale;
  } else if (ly <= 36.4) {
    // 下唇圆润微凸
    const t = (ly - 35.2) / 1.2;
    dxFront = (8.22 + 0.44 * Math.sin(t * Math.PI * 0.7)) * wScale;
  } else if (ly <= 37.6) {
    // 唇下微凹
    const t = (ly - 36.4) / 1.2;
    dxFront = (8.58 - 0.56 * Math.sin(t * Math.PI * 0.5)) * wScale;
  } else {
    // 柔圆动漫下巴：饱满圆弧向下巴底面过渡，再无尖三角！
    const t = Math.min(1, (ly - 37.6) / Math.max(1, chinY - 37.6));
    if (t <= 0.48) {
      const k = t / 0.48;
      dxFront = 8.02 * wScale + (chinPeak - 8.02 * wScale) * Math.sin(k * Math.PI * 0.5);
    } else {
      const k = (t - 0.48) / 0.52;
      dxFront = chinPeak - (chinPeak - 5.4 * wScale) * Math.pow(k, 1.85);
    }
  }

  // 2) 外凸柔顺国风下颌弧线（耳下饱满承托 -> 平缓下巴底线连接咽喉，彻底消除下颌尖刺！）
  let dxBack;
  const jawHinge = -(3.8 + (f.id === 'square' || f.id === 'broad' ? 1.0 : (f.id === 'round' ? 0.6 : 0))) * wScale;
  const jawStartY = (f.id === 'square' || f.id === 'broad') ? 38.2 : 37.2;
  if (ly <= 27.5) {
    const t = Math.max(0, Math.min(1, (ly - f.top) / Math.max(1, 27.5 - f.top)));
    dxBack = -(6.8 + 5.8 * Math.sin(t * Math.PI * 0.5));
  } else if (ly <= jawStartY) {
    const t = (ly - 27.5) / Math.max(1, jawStartY - 27.5);
    dxBack = -12.6 + (jawHinge - (-12.6)) * Math.pow(t, 1.25);
  } else {
    const t = Math.min(1, (ly - jawStartY) / Math.max(1, chinY - jawStartY));
    // 关键外凸幂次 (>2.0)：下颌骨先饱满向下兜住脸颊，再沿下巴底缘优雅平收至咽喉前！
    const jawCurve = (f.id === 'square' || f.id === 'broad') ? 2.65 : (f.id === 'round' ? 2.45 : (isFem ? 2.15 : 2.30));
    dxBack = jawHinge + (5.2 * wScale - jawHinge) * Math.pow(t, jawCurve);
  }
  return [dxBack, dxFront, wScale];
}

function drawBodySide34_128(L, P, dir, bodyTop = 46) {
  const { robe, trim, inner, hairDef, lin, bodyExtra, outDef } = P;
  const s = dir === 'east' ? 1 : -1;
  const mandarin = hairDef.topBun === 'goggles' || lin === 'jiou' || outDef.id === 'starship_gold';
  const isPattern = outDef.armor || outDef.id === 'noble_purple' || outDef.id === 'starship_gold' || hairDef.topBun === 'coronet' || lin === 'lingyu';
  const top = bodyTop;
  const crossT = 10.5;

  for (let py = top * 2; py < PS; py++) {
    const ly = (py - 0.5) / 2, t = ly - top;
    const hwBase = bodyHW(t, bodyExtra);
    // 贴合横颜头颈的优雅微转侧肩胸廓（后肩圆润微收、前胸含蓄舒展，告别过宽方肩！）
    const dxNearEdge = -(hwBase * 0.78 + 1.4);
    const dxFarEdge = hwBase * 0.52 + 1.8;
    const pxA = Math.round(PAX + s * dxNearEdge * 2);
    const pxB = Math.round(PAX + s * dxFarEdge * 2);
    const xL = Math.max(0, Math.min(pxA, pxB));
    const xR = Math.min(PS - 1, Math.max(pxA, pxB));

    for (let px = xL; px <= xR; px++) {
      const lx = (px - 0.5) / 2;
      const dx = (lx - AX) * s; // >0 朝向侧前胸，<0 镜头近侧肩臂
      let c = robe.b;
      // 统一屏幕左上主光（绝不随 west 翻转光源！）
      if (t <= 1.2 && dx < 3.5) c = robe.hi;
      else if (t <= 2.8 && px < PAX + 6) c = robe.lt;
      if (px > xR - 3) c = robe.dk;
      else if (px > xR - 6) c = robe.md;
      else if (px < xL + 3) c = robe.md;
      // 居中于耳下的近侧立体袖笼折痕（清晰分离近肩广袖与前胸！）
      const sleeveFront = 0.6 - t * 0.14;
      const sleeveBack = -8.6 - t * 0.16;
      if (t > 2.8 && Math.abs(dx - sleeveFront) < 0.72) c = robe.dk;
      else if (t > 2.8 && Math.abs(dx - (sleeveFront - 1.1)) < 0.55) c = robe.lt;
      else if (t > 4.2 && Math.abs(dx - sleeveBack) < 0.55) c = robe.md;

      // 真实汉服「交领右衽」侧身透视：角色左襟永压右襟（east / west 手性不同！）
      if (!mandarin && dx > sleeveFront + 0.2) {
        const leftLapel = s > 0 ? (8.2 - t * 0.62) : (0.6 + t * 0.60);
        const rightLapel = s > 0 ? (0.4 + t * 0.54) : (8.4 - t * 0.52);
        const dL = s > 0 ? (dx - leftLapel) : (leftLapel - dx);
        const dR = s > 0 ? (rightLapel - dx) : (dx - rightLapel);
        const inV = s > 0 ? (dx > rightLapel && dx < leftLapel) : (dx > leftLapel && dx < rightLapel);

        if (dL >= -0.45 && dL < 2.1) {
          c = dL < 0.45 ? trim.hi : (dL < 1.3 ? trim.b : trim.md);
          if (isPattern && dL >= 0.45 && dL < 1.3 && (py % 5 === 0)) c = trim.hi;
        } else if (t < crossT && dR >= -0.45 && dR < 1.9) {
          c = dR < 0.45 ? trim.lt : (dR < 1.2 ? trim.b : trim.md);
          if (isPattern && dR >= 0.45 && dR < 1.2 && (py % 5 === 0)) c = trim.lt;
        } else if (t < crossT && inV) {
          const distEdge = Math.min(Math.abs(dx - leftLapel), Math.abs(dx - rightLapel));
          if (distEdge < 1.7) c = Math.abs(dx - leftLapel) < 1.7 ? inner.md : inner.b;
          else if (L.T1(px, py) === T_NECK && ly < top + 4.5) continue;
          else c = inner.dk;
        } else if (t >= crossT && dL >= -1.15 && dL < -0.45) {
          c = robe.md;
        }
      }
      L.p1(px, py, c, 1, T_CLOTH);
    }
  }
  if (mandarin) {
    const pA = Math.round(PAX + s * (-12.5)), pB = Math.round(PAX + s * 10.5);
    const pLo = Math.min(pA, pB), pHi = Math.max(pA, pB);
    for (let py = (top - 2) * 2; py <= (top + 1) * 2 + 1; py++) for (let px = pLo; px <= pHi; px++) {
      L.p1(px, py, py <= (top - 2) * 2 + 1 ? trim.hi : (px > PAX + 4 ? trim.md : trim.b), 1, T_CLOTH);
    }
    const cx = Math.round(PAX + s * 9.0);
    L.line1(cx, (top + 2) * 2, cx - s * 11, (top + 10) * 2, trim.b, 1, T_CLOTH);
    L.line1(cx - s, (top + 2) * 2, cx - s * 12, (top + 10) * 2, robe.dk, 1, T_CLOTH);
    for (let py = (top + 10) * 2; py < PS; py++) {
      L.p1(cx - s * 11, py, trim.b, 1, T_CLOTH); L.p1(cx - s * 12, py, robe.dk, 1, T_CLOTH);
    }
  }
}

function drawFaceSide34_128(L, f, sk, isFem, dir) {
  const s = dir === 'east' ? 1 : -1;
  const py0 = Math.round(f.top * 2), py1 = Math.round(f.chin * 2 + 1);
  const isGaunt = f.id === 'gaunt';
  const rimLine = mix(sk.dk, '#2e1818', 0.36);

  for (let py = py0; py <= py1; py++) {
    const ly = (py - 0.5) / 2;
    const span = side34FaceSpan(ly, f, isFem);
    if (!span) continue;
    const [dxBack, dxFront] = span;
    if (dxFront <= dxBack + 0.3) continue;
    const pA = Math.round(PAX + s * dxBack * 2), pB = Math.round(PAX + s * dxFront * 2);
    const pxL = Math.min(pA, pB), pxR = Math.max(pA, pB);
    const frontPx = s > 0 ? pxR : pxL;
    const backPx = s > 0 ? pxL : pxR;

    for (let px = pxL; px <= pxR; px++) {
      const dx = ((px - PAX) * 0.5) * s;
      let c = sk.b;
      // 柔和的立体明暗：前额/鼻梁/苹果肌微亮，下颌线与鼻底微暗，轮廓带 1px 温润勾线！
      if (px === frontPx && ly > 27.0) c = ly >= 32.0 && ly <= 33.4 ? sk.dk : rimLine;
      else if (px === backPx && ly >= 36.2) c = rimLine;
      else if (py >= py1 - 1) c = sk.dk;
      else if (Math.abs(px - frontPx) <= 2 && ly >= 28.5 && ly <= 31.8) c = sk.hi;
      else if (Math.abs(px - frontPx) <= 3 && ly > 32.2 && ly <= 33.4) c = sk.md;
      else if (px < PAX - 2 && ly > 24 && ly < 36) c = sk.hi;
      else if (ly > 36.2 && Math.abs(px - backPx) <= 3) c = sk.md;
      else if (isGaunt && ly > 33.5 && ly < 38.0 && dx > 1.0 && dx < 4.5) c = sk.md;
      L.p1(px, py, c, 1, T_SKIN);
    }
  }
  // 极克制的 1px 鼻翼轻影（柔和显出鼻尖立体感）
  const nsPx = Math.round(PAX + s * 17.6 * (0.94 + (f.w - 11.0) * 0.045));
  L.p1(nsPx, 65, sk.md, 0.72, T_SKIN);
}

// 128×128 精修横颜侧面单眸模板（9 列 × 9~10 行；col 0 = 后外眼角，col 8 = 靠鼻梁前内眼角）
const EYE_SIDE_128 = {
  crystal: ['..lllll..', '.LLLLLLL.', 'LwDHHIDDL', '.wDHPPPIw', '.wDiPPPig', '..sigggg.', '....lll..'],
  lotus:   ['...lll...', '..l...l..', 'LL.LLLLl.', '.LLDDDDL.', '..sDHHIDw', '..sDHPPIw', '...siigsl', '....llgl.'],
  lynx:    ['L........', 'LL.......', '.LLll....', '..LLLLLl.', '..wDHiPIl', '..wDgiPIw', '...sDgPIl', '....sigh.', '.....ll..'],
  wry:     ['.........', '.....ll..', '....llll.', '..LLLLLLL', 'LLsDHHPPw', '...sighgl', '....llll.', '.....ll..'],
  starlit: ['...llll..', '..LLLLLL.', '.LDDDDDDL', '.wDHHggiL', '.wDHgPPgI', '..sDgPPgI', '..sDigggI', '...sigigl', '....llll.'],
  fem: [
    '...llll..',
    'LL.......',
    '.LLLLLLl.',
    '..LDDDDL.',
    '.wDDHHIL.',
    '.wDIHPIL.',
    '.sDIIPhI.',
    '..sgiig..',
    '...lll...',
  ],
  male: [
    '.........',
    '...llll..',
    '.LLLLLLl.',
    '..LDDDDL.',
    '.wDDHHIL.',
    '.wDIPPIL.',
    '.sDIIhiI.',
    '..sgiig..',
    '...lll...',
  ],
  slit: [
    'LL.......',
    '.LLllll..',
    '..LLLLLL.',
    '..wDDDDL.',
    '.wDHHPPD.',
    '.sDIIihI.',
    '..sgig...',
    '.........',
  ],
  sharp: [
    '.........',
    'L..llll..',
    '.LLLLLLl.',
    '..LDDDDL.',
    '.wDHHPPD.',
    '.sDIIihI.',
    '..sgiig..',
    '...lll...',
  ],
  gentle: [
    '.........',
    '...llll..',
    '..LLLLl..',
    '.LLDDDDL.',
    '.wDDHHIL.',
    '.wDIHPIL.',
    '.sDIIPhI.',
    '..sgiig..',
    '...lll...',
  ],
  innocent: [
    '...llll..',
    '..LLLLLl.',
    '.LLDDDDL.',
    '.wDDHHIL.',
    '.wDHHPPD.',
    '.wDIIPhI.',
    '.sDiiigI.',
    '..sgiig..',
    '...lll...',
  ],
  fierce: [
    'L........',
    '.LLllll..',
    '..LLLLLL.',
    '..LDDDDL.',
    '.wDHHPPD.',
    '.sDIPPiI.',
    '..sgiig..',
    '.........',
  ],
  kind: [
    '.........',
    '...llll..',
    '..LLLLl..',
    '.LLDDDDl.',
    '.wDDHHIL.',
    '.wDIPPIL.',
    '.sDIIihI.',
    '..sgiig..',
    '.........',
  ],
  zen: [
    '.........',
    '.........',
    '.........',
    '..lllll..',
    '.LLLLLLL.',
    'Lll...ll.',
    '.........',
    '.........',
  ],
  smile: [
    '.........',
    '.........',
    '...lll...',
    '..LLLLL..',
    '.LL...LL.',
    'L.......l',
    '.........',
    '.........',
  ],
  deep: [
    '...llll..',
    '..LLLLLl.',
    '..LDDDDL.',
    '.wDDHHIL.',
    '.wDIPPPL.',
    '.sDIIPPL.',
    '..sgiig..',
    '...lll...',
  ],
};

function drawEyesSide34_128(L, eyeDef, irisHex, lash, sk, isFem, f, dir) {
  const s = dir === 'east' ? 1 : -1;
  const wScale = 0.94 + (f.w - 11.0) * 0.045;
  const eyeMap = {
    star: isFem ? EYE_SIDE_128.fem : EYE_SIDE_128.male,
    phoenix: EYE_SIDE_128.slit, martial: EYE_SIDE_128.sharp, gentle: EYE_SIDE_128.gentle,
    innocent: EYE_SIDE_128.innocent, fierce: EYE_SIDE_128.fierce, calm: EYE_SIDE_128.kind,
    spirit: isFem ? EYE_SIDE_128.fem : EYE_SIDE_128.male,
    zen: EYE_SIDE_128.zen, monocle: EYE_SIDE_128.crystal,
    crescent: EYE_SIDE_128.smile, deep: EYE_SIDE_128.deep,
  };
  const pat = eyeMap[eyeDef.id] || EYE_SIDE_128[eyeDef.id] || (isFem ? EYE_SIDE_128.fem : EYE_SIDE_128.male);
  const pal = eyePal(irisHex, lash, sk.b);
  const py0 = ((f.eye ?? 29) - 1) * 2;
  // 侧面单眸稳居鼻梁(dx=+8.0)后方 2.5~3px：dx = +2.8 .. +6.8（px = PAX + s*(5.6..13.6)）
  const startDx2 = Math.round(5.4 * wScale);

  for (let r = 0; r < pat.length; r++) {
    for (let c = 0; c < pat[r].length; c++) {
      const ch = pat[r][c];
      if (ch === '.') continue;
      const px = Math.round(PAX + s * (startDx2 + c));
      L.p1(px, py0 + r, pal[ch], 1, T_EYE);
    }
  }
}

function drawBrowsSide34_128(L, browDef, browCol, isFem, f, dir) {
  const s = dir === 'east' ? 1 : -1;
  const wScale = 0.94 + (f.w - 11.0) * 0.045;
  const browMap = {
    crest: BROW.crest, slope: BROW.slope, brush: BROW.brush, wing: BROW.wing,
    sword: BROW.sword, willow: BROW.fem, heroic: BROW.thick, stern: BROW.angry,
    dot: BROW.dot, arched: BROW.arched, calm: BROW.gentle, elder: BROW.elder, scarred: BROW.sword, flame: BROW.flame,
  };
  const spec = browMap[browDef.id] || (isFem ? BROW.fem : BROW.bold);
  const { pts, thick, flare } = spec;
  const scarVisible = browDef.id === 'scarred' && dir === 'west';

  for (let i = 0; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
    const steps = Math.max(2, Math.ceil(Math.hypot(x1 - x0, y1 - y0)));
    for (let st = 0; st <= steps; st++) {
      const k = st / steps;
      const sx = x0 + (x1 - x0) * k, py = Math.round(y0 + (y1 - y0) * k);
      const t = (sx - 46) / 14; // 0=外眉尾(后), 1=内眉头(前近鼻梁)
      if (scarVisible && t > 0.36 && t < 0.56) continue;
      const isTip = (i === 0 && st === 0) || (i === pts.length - 2 && st === steps);
      const px = Math.round(PAX + s * ((4.2 + t * 11.2) * wScale));
      L.p1(px, py, browCol, isTip ? 0.72 : 1, T_EYE);
      if (thick >= 2 && !isTip) L.p1(px, py + 1, browCol, 0.92, T_EYE);
      if (thick >= 3 && !isTip && t > 0.2 && t < 0.8) L.p1(px, py - 1, browCol, 0.78, T_EYE);
    }
  }
  if (flare) {
    for (const [dx2, py] of [[2.8, 44], [4.0, 43], [5.2, 45]]) {
      L.p1(Math.round(PAX + s * dx2 * wScale), py, browCol, 0.9, T_EYE);
    }
  }
}

function drawXuanjiaHalfMaskSide34(L, P, dir) {
  const { maskIron, f, isFem } = P;
  const s = dir === 'east' ? 1 : -1;
  const wScale = 0.94 + (f.w - 11.0) * 0.045;
  const py0 = 61, py1 = Math.round(f.chin * 2 + 2);
  for (let py = py0; py <= py1; py++) {
    const ly = (py - 0.5) / 2;
    const span = side34FaceSpan(Math.min(f.chin, ly), f, isFem);
    if (!span) continue;
    const dxBack = Math.max(span[0] - 0.3, -2.2 * wScale);
    const dxFront = span[1] + 0.55;
    if (dxFront <= dxBack) continue;
    const pA = Math.round(PAX + s * dxBack * 2), pB = Math.round(PAX + s * dxFront * 2);
    const pxL = Math.min(pA, pB), pxR = Math.max(pA, pB);
    for (let px = pxL; px <= pxR; px++) {
      const dx = ((px - PAX) * 0.5) * s;
      // 紧贴侧脸鼻梁(ly=30.8)向耳前(ly=34.2)柔缓下斜的玄铁半面
      const topY = dx >= 7.2 * wScale ? 30.8 : (30.8 + (7.2 * wScale - dx) * 0.34);
      if (ly < topY) continue;
      const isRim = ly < topY + 0.85;
      let c = maskIron.b;
      if (isRim) c = px < PAX + 4 ? GOLD.hi : GOLD.b;
      else if (Math.abs(dx - dxFront) < 1.1) c = maskIron.hi;
      else if (px >= pxR - 2 || py >= py1 - 2) c = maskIron.xd;
      else if (px <= pxL + 2) c = maskIron.lt;
      else c = maskIron.md;
      L.p1(px, py, c, 1, T_ACC);
    }
  }
  // 侧面 1px 鎏金饕餮云纹与前缘透气格栅
  for (const [dx2, py, c] of [
    [6, 72, GOLD.hi], [8, 73, GOLD.hi], [10, 74, GOLD.b], [12, 74, GOLD.hi], [14, 73, GOLD.b], [16, 72, GOLD.hi],
    [10, 78, GOLD.b], [12, 79, GOLD.hi], [15, 79, GOLD.hi],
  ]) {
    L.p1(Math.round(PAX + s * dx2 * wScale), py, c, 0.96, T_ACC);
  }
  for (let i = 0; i < 4; i++) {
    L.p1(Math.round(PAX + s * (15 + i) * wScale), 75, '#0b0e16', 1, T_ACC);
    L.p1(Math.round(PAX + s * (14 + i) * wScale), 77, maskIron.xd, 0.88, T_ACC);
  }
  // 系带沿颊侧系向耳后
  L.line(AX - s * 2.2 * wScale, 33.8, AX - s * 5.2, 33.0, maskIron.dk, 0.95, T_ACC, 2);
}

function drawMohistMonocleSide34(L, F, P, dir) {
  const { bronze, f } = P;
  const s = dir === 'east' ? 1 : -1;
  const wScale = 0.94 + (f.w - 11.0) * 0.045;
  // 角色左眼佩戴：west 时在可见左眼处完整精绘铜镜与金耳链；east 时仅鼻梁前缘微露铜夹与星芒
  if (dir === 'west') {
    const cx = AX + s * 5.0 * wScale;
    L.ell(cx, 30.2, 3.1, 3.2, (x, y, u, v) => (u * u + v * v > 0.56 ? (u + v < -0.3 ? bronze.hi : u + v > 0.45 ? bronze.dk : bronze.b) : null), 1, T_ACC);
    L.ell(cx, 30.2, 2.2, 2.3, '#7ff0ff', 0.25, T_ACC);
    L.p1(Math.round(cx * 2) - 1, 58, '#ffffff', 1, T_ACC);
    for (let i = 0; i <= 16; i++) {
      const t = i / 16;
      const px = Math.round((cx + 2.6) * 2 + t * 11);
      const py = 63 + Math.sin(t * Math.PI) * 6.5;
      L.p1(px, py, i % 2 ? GOLD.hi : GOLD.b, 1, T_ACC);
    }
    sparkle(F, cx, 28, '#c8fcff');
  } else {
    const cx = AX + s * 8.2 * wScale;
    L.rect(cx - 0.6, 28.5, 1.4, 3.2, bronze.hi, 1, T_ACC);
    L.p(cx + 0.5, 29.2, '#9ffcf0', 1, T_ACC);
    sparkle(F, cx + 1.0, 28.2, '#c8fcff');
  }
}

function drawHeadSide34_128(L, F, P, dir) {
  const { isFem, lin, f, sk, hairDef, hair, browDef, eyeDef, eyeColDef, eyeGlint, jiouIris, feat, robe, trim, iron, bronze, foxFur, tigerFur, horn, porcelain } = P;
  const s = dir === 'east' ? 1 : -1;
  const wScale = 0.94 + (f.w - 11.0) * 0.045;
  const xOf = dx => AX + s * dx;
  const pxOf = dx2 => Math.round(PAX + s * dx2);
  const tb = hairDef.topBun;
  const isXuanjia = lin === 'xuanjia', isKunlun = lin === 'juxiong', isJiou = lin === 'jiou', isLingyu = lin === 'lingyu';
  const isCowl = tb === 'cowl', isHat = tb === 'hat_cone', isShaved = tb === 'band', isShortCrop = tb === 'short';
  const faceSk = isJiou ? porcelain : sk;
  const hasOrganicHair = !isShaved && !isShortCrop;

  // 1) 圆润 1:1 侧颅底壳 + 国风横颜面廓（前额/翘鼻/唇珠/下颌线）+ 颌下脖颈三角投影
  if (isShaved) {
    L.ell(xOf(-3.2), 23.4, 12.6, 11.8, (x, y, u, v) => (x < AX - 2 && v < 0.15 ? faceSk.hi : (x > AX + 3 ? faceSk.md : faceSk.b)), 1, T_SKIN);
  }
  // 颌下三角阴影投射于脖颈上方（凸显立体下颌线！）
  for (let py = 78; py <= 87; py++) {
    const k = (py - 78) / 9;
    const nA = pxOf(-11 + k * 2), nB = pxOf(4 - k * 4);
    for (let px = Math.min(nA, nB); px <= Math.max(nA, nB); px++) {
      if (L.T1(px, py) === T_NECK) L.p1(px, py, k < 0.55 ? faceSk.dk : faceSk.md, 0.92, T_NECK);
    }
  }
  drawFaceSide34_128(L, f, faceSk, isFem && !isKunlun, dir);

  // 解剖正中位置精巧侧耳廓（dx = -2.4，前后纵深 1:1 黄金平衡！兽耳族不画人耳）
  if (lin !== 'fox_yaoxiu' && lin !== 'tiger_yaoxiu') {
    const earX = xOf(-2.4 * wScale);
    L.ell(earX, 30.8, 2.1, 3.1, (x, y, u) => (x > earX + 0.3 ? faceSk.md : (x < earX - 0.5 ? faceSk.hi : faceSk.b)), 1, T_SKIN);
    L.p1(Math.round(earX * 2), 61, faceSk.dk, 0.85, T_SKIN);
    L.p1(Math.round(earX * 2) - s, 62, faceSk.dk, 0.78, T_SKIN);
    L.p1(Math.round(earX * 2), 63, faceSk.md, 0.72, T_SKIN);
  }

  // 2) 14 种侧面眉形 + 16 种侧面单眸 + 精致横颜微唇与柔颊腮红
  const browCol = isFem ? mix(hair.dk, faceSk.md, 0.25) : hair.xd;
  drawBrowsSide34_128(L, browDef, browCol, isFem && !isKunlun, f, dir);
  const lashCol = isFem ? '#1a1222' : '#100c1c';
  const irisHex = isJiou ? jiouIris : eyeColDef.hex;
  drawEyesSide34_128(L, eyeDef, irisHex, lashCol, faceSk, isFem && !isKunlun, f, dir);
  if (eyeDef.id !== 'zen' && eyeDef.id !== 'crescent') {
    L.p1(pxOf(11.4 * wScale), 62, eyeGlint, (eyeDef.glow || isJiou || isXuanjia) ? 0.92 : 0.74, T_EYE);
  }
  if (eyeDef.glow || isJiou) {
    glow(F, xOf(5.4 * wScale), 30.5, 2.7, isJiou ? '#6ef8ec' : eyeGlint, 0.25);
  }

  // 精致横颜小口（严格贴合 side34FaceSpan 唇缝 ly=34.8..35.4, dx=+6.2..+8.4！）
  if (!isXuanjia) {
    const lip = mix(faceSk.dk, '#c43454', 0.44), lipHi = mix(faceSk.b, '#f48698', 0.36), dk = mix(faceSk.dk, '#3a0c1c', 0.48);
    const mFront = pxOf(16.4 * wScale), mPy = 70;
    if (eyeDef.id === 'crescent') {
      L.p1(mFront, mPy, dk, 0.95); L.p1(mFront - s, mPy, dk, 1); L.p1(mFront - s * 2, mPy, dk, 0.96);
      L.p1(mFront - s * 3, mPy - 1, dk, 0.92); L.p1(mFront - s * 4, mPy - 1, lip, 0.78);
    } else if (eyeDef.id === 'fierce' || eyeDef.id === 'martial' || isKunlun) {
      for (let i = 0; i <= 4; i++) L.p1(mFront - s * i, mPy, dk, 0.95);
      for (let i = 1; i <= 3; i++) L.p1(mFront - s * i, mPy + 1, faceSk.md, 0.52);
    } else if (isFem) {
      L.p1(mFront, mPy - 1, lipHi, 0.78);
      L.p1(mFront, mPy, dk, 0.94); L.p1(mFront - s, mPy, dk, 0.98); L.p1(mFront - s * 2, mPy, dk, 0.92); L.p1(mFront - s * 3, mPy - 1, lip, 0.76);
      L.p1(mFront, mPy + 1, lipHi, 0.88); L.p1(mFront - s, mPy + 1, lipHi, 0.90);
    } else {
      L.p1(mFront, mPy, dk, 0.95); L.p1(mFront - s, mPy, dk, 1); L.p1(mFront - s * 2, mPy, dk, 0.95); L.p1(mFront - s * 3, mPy, lip, 0.82);
    }
    if (isFem) {
      L.ell(xOf(3.2 * wScale), 33.8, 2.0, 1.0, faceSk.blush, isJiou ? 0.22 : 0.36);
    }
  }

  // 3) 灵裔专属横颜面部灵印
  if (lin === 'tiger_yaoxiu') {
    const st = darken(tigerFur.xd, 0.4);
    const fx = xOf(7.2 * wScale);
    L.rect(fx - 1.0, 19.5, 2.2, 1, st, 0.92, T_ACC); L.rect(fx - 0.8, 21.5, 1.8, 1, st, 0.92, T_ACC); L.rect(fx - 0.2, 19.5, 1, 3.6, st, 0.92, T_ACC);
    L.line(xOf(1.5), 34, xOf(4.8), 34, st, 0.74, T_ACC); L.line(xOf(1.8), 35.8, xOf(4.5), 35.8, st, 0.68, T_ACC);
  } else if (lin === 'dragon_born') {
    L.p(xOf(2.2), 34, horn.hi, 0.88, T_ACC); L.p(xOf(3.2), 35, horn.b, 0.80, T_ACC);
  } else if (lin === 'fox_yaoxiu') {
    L.p(xOf(2.6 * wScale), 29.0, '#c83448', 0.88, T_ACC); L.p(xOf(2.0 * wScale), 28.6, '#c83448', 0.72, T_ACC);
  } else if (isLingyu) {
    const fx = pxOf(14.8 * wScale);
    L.p1(fx, 40, '#e8fffd', 1, T_ACC); L.p1(fx - 1, 41, '#88f8ee', 1, T_ACC); L.p1(fx, 41, '#ffffff', 1, T_ACC); L.p1(fx + 1, 41, '#58e8dc', 1, T_ACC);
    L.p1(fx, 42, '#28b8b0', 1, T_ACC);
    glow(F, xOf(7.4 * wScale), 21.0, 2.4, '#6ef8ea', 0.34);
  } else if (isKunlun) {
    drawKunlunWuRunes(L, F, dir);
  } else if (isJiou) {
    L.line1(pxOf(2 * wScale), 65, pxOf(7 * wScale), 77, GOLD.b, 0.85, T_ACC);
    const fx = pxOf(14.8 * wScale);
    L.p1(fx, 40, GOLD.hi, 1, T_ACC); L.rect1(fx - 1, 41, 2, 2, '#6ef8ec', 1, T_ACC); L.p1(fx, 41, '#ffffff', 1, T_ACC);
    glow(F, xOf(7.4 * wScale), 21.0, 2.2, '#58f4e8', 0.32);
  }

  // 4) 全 20 种横颜面饰（严格遵循解剖左右侧与前下巴锚定！）
  const charRightVisible = dir === 'east';
  if (feat.id === 'cinnabar_dot') {
    const ly = (lin === 'tiger_yaoxiu' || isKunlun || isLingyu || isJiou) ? 24.8 : 21.5;
    const fx = xOf(7.4 * wScale);
    L.p(fx, ly, '#ff6a74', 1, T_ACC); L.p(fx, ly + 1, '#d81b38', 1, T_ACC);
    glow(F, fx, ly + 0.5, 2.0, '#ff4a6a', 0.26);
  } else if (feat.id === 'cheek_scar' && !isXuanjia) {
    if (charRightVisible) {
      const scCol = mix(faceSk.dk, '#9c262a', 0.62);
      L.line(xOf(1.6), 32.2, xOf(5.8), 36.8, scCol, 0.95, T_ACC);
    }
  } else if (feat.id === 'tear_mole') {
    if (!charRightVisible) L.p(xOf(3.8 * wScale), 33.2, '#241820', 0.95, T_ACC);
  } else if (!isXuanjia && (feat.id === 'full_beard' || feat.id === 'goatee' || feat.id === 'sage_whiskers')) {
    // 紧贴前唇与下巴前缘（dx = +4.6..+9.8），绝不再让光下巴戳在胡子外面！
    const endY = feat.id === 'sage_whiskers' ? 54 : (feat.id === 'goatee' ? 45 : 46);
    const yStart = feat.id === 'goatee' ? 37.5 : 34.5;
    for (let y = yStart; y <= endY; y += 0.5) {
      const k = (y - yStart) / Math.max(1, endY - yStart);
      const dx0 = feat.id === 'goatee' ? (5.2 + k * 1.6) : (y < 40 ? 2.2 + (y - yStart) * 0.45 : 4.5 + k * 2.2);
      const dx1 = (9.6 - k * 1.4) * wScale;
      const xA = Math.round(xOf(dx0) * 2), xB = Math.round(xOf(dx1) * 2);
      const py = Math.round(y * 2);
      for (let px = Math.min(xA, xB); px <= Math.max(xA, xB); px++) {
        L.p1(px, py, (px + py) % 5 === 0 ? hair.dk : (px < PAX + 4 ? hair.lt : hair.b), 1, T_HAIRF);
      }
    }
  } else if (feat.id === 'eyepatch') {
    if (charRightVisible) {
      const exA = xOf(2.4 * wScale), exB = xOf(7.8 * wScale);
      L.rect(Math.min(exA, exB), 28.0, Math.abs(exB - exA), 4.6, '#181822', 1, T_ACC);
      L.line(xOf(-10.5), 27.5, xOf(8.2), 29.5, '#262632', 0.92, T_ACC);
    } else {
      // 西向展示左眼，仅绕过前额与太阳穴见玄色眼罩系带
      L.line(xOf(-10.5), 26.8, xOf(8.4), 27.8, '#262632', 0.90, T_ACC);
    }
  } else if (feat.id === 'round_glasses') {
    // 正统侧面圆镜：单侧精巧圆镜圈 + 平直铜镜腿稳挂耳廓（告别双圈挤脸！）
    const gx = xOf(5.2 * wScale);
    L.ell(gx, 30.2, 3.0, 3.1, (x, y, u, v) => (u * u + v * v > 0.58 ? (u + v < 0 ? bronze.hi : bronze.b) : null), 1, T_ACC);
    L.line(xOf(-2.4 * wScale), 30.0, xOf(2.2 * wScale), 30.0, bronze.b, 1, T_ACC);
    L.p(xOf(8.4 * wScale), 29.8, bronze.hi, 1, T_ACC);
  } else if (!isXuanjia && feat.id === 'veil') {
    for (let py = 65; py <= Math.round(f.chin * 2 + 2); py++) {
      const ly = (py - 0.5) / 2;
      const span = side34FaceSpan(Math.min(f.chin, ly), f, isFem);
      if (!span) continue;
      const pA = Math.round(PAX + s * Math.max(span[0], -2.0) * 2), pB = Math.round(PAX + s * (span[1] + 0.5) * 2);
      for (let px = Math.min(pA, pB); px <= Math.max(pA, pB); px++) L.p1(px, py, py <= 66 ? trim.hi : (px > PAX + 4 ? robe.md : robe.lt), 0.92, T_ACC);
    }
  } else if (!isXuanjia && feat.id === 'war_paint') {
    L.line(xOf(1.6), 33.8, xOf(5.8), 33.8, '#c82834', 0.86, T_ACC);
    L.line(xOf(2.0), 35.6, xOf(5.4), 35.6, '#9c1c28', 0.74, T_ACC);
  } else if (!isXuanjia && feat.id === 'cyber_line') {
    if (!charRightVisible) {
      L.line(xOf(1.2), 34.0, xOf(5.2), 34.0, '#4ef8ee', 0.88, T_ACC);
      L.line(xOf(1.2), 34.0, xOf(1.2), 37.5, '#4ef8ee', 0.88, T_ACC);
      L.p(xOf(1.2), 37.5, '#ffffff', 1, T_ACC);
    } else {
      L.p(xOf(7.8), 34.0, '#4ef8ee', 0.85, T_ACC);
    }
  } else if (!isXuanjia && feat.id === 'stubble') {
    for (let y = 36; y <= 41; y++) for (let dx = 2; dx <= 8; dx++) {
      const lx = xOf(dx);
      if (L.T(lx, y) === T_SKIN && (Math.round(lx) + y) % 2 === 0) L.p(lx, y, '#4a424c', 0.28);
    }
  }
  if (isXuanjia) drawXuanjiaHalfMaskSide34(L, P, dir);

  // 5) 128×128 饱满圆润横颜后颅秀发 + 柔顺弧形发际线 + 贴额全 9 种侧刘海（绝无硬直悬崖白额！）
  if (hasOrganicHair) {
    const keepForeheadClear = lin === 'tiger_yaoxiu' || isKunlun || isLingyu || isJiou;
    const bg = hairDef.bangs || 'parted';
    let locksSide;
    if (bg === 'none') {
      // 无刘海书生/盘发：柔和弧线鬓角（耳前自然曲线收至额际，绝非一刀竖直黑墙！）
      locksSide = [[-2.0, 29.0, 1.1], [0.8, 25.0, 1.15], [4.5, 22.0, 1.2], [8.4, 21.0, 1.4]];
    } else if (bg === 'full') {
      locksSide = [[-1.5, 30.0, 1.0], [1.6, 26.8, 1.1], [4.6, 26.4, 1.1], [7.8, 26.8, 1.2], [9.6, 25.8, 1.6]];
    } else if (bg === 'swept' || bg === 'side_L' || bg === 'side_R') {
      locksSide = [[-1.5, 30.0, 1.0], [1.8, 26.2, 1.15], [5.4, 25.8, 1.15], [8.8, 26.6, 1.35]];
    } else if (bg === 'jagged') {
      locksSide = [[-1.5, 30.5, 1.1], [1.4, 26.8, 1.5], [4.4, 25.2, 1.5], [7.2, 27.0, 1.6], [9.6, 25.6, 1.7]];
    } else if (bg === 'wispy') {
      locksSide = [[-1.5, 30.0, 1.1], [2.4, 25.8, 1.6], [6.2, 25.4, 1.7], [9.4, 25.2, 1.6]];
    } else if (bg === 'short') {
      locksSide = [[-1.5, 28.5, 1.2], [2.0, 23.8, 1.3], [5.8, 23.2, 1.3], [8.8, 23.8, 1.5]];
    } else {
      // parted 默认柔美分刘海：饱满包覆太阳穴与前额，自然垂至眉上方 (ly≈26.4)
      locksSide = isFem
        ? [[-1.4, 30.5, 1.0], [1.8, 27.2, 1.15], [5.2, 25.8, 1.25], [8.6, 26.4, 1.35]]
        : [[-1.4, 29.8, 1.05], [1.8, 26.6, 1.2], [5.4, 24.8, 1.25], [8.6, 25.6, 1.4]];
    }
    if (keepForeheadClear) locksSide = locksSide.filter(([ldx]) => ldx < 5.0);

    const frontBase = bg === 'none' ? 19.2 : (bg === 'short' ? 20.4 : 21.8);
    const isShortHair = hairDef.backLen <= 1;
    const sideBackLen = hairDef.backLen >= 4 ? 44 : (hairDef.backLen >= 3 ? 40 : (hairDef.backLen === 2 ? 36 : (hairDef.backLen === 1 ? 35 : 33)));
    // 圆润 1:1 饱满后脑球体（cxH = -3.4, rxH = 13.8 -> 后脑舒展至 dx = -17.2，耳后纵深充沛！）
    const cxH = -3.4, cyH = 23.2, rxH = 13.8, ryH = 13.0;

    for (let px = 0; px < PS; px++) {
      const lx = (px - 0.5) / 2;
      const dx = (lx - AX) * s;
      let b1 = frontBase, b2 = -99;
      for (const [ldx, ty, sl] of locksSide) {
        const v = ty - Math.abs(dx - ldx) * sl;
        if (v > b1) { b2 = b1; b1 = v; } else if (v > b2) b2 = v;
      }
      // 后脑弧形收束至后颈（从 dx=-2.6 起平滑过渡，杜绝硬直角断层！）
      if (dx < -2.6) {
        const blend = Math.min(1, (-dx - 2.6) / 2.2);
        let targetDrop;
        if (isShortHair) {
          const occ = Math.sin(Math.max(0, Math.min(1, (-dx - 2.6) / 14.4)) * Math.PI);
          targetDrop = 28.5 + occ * (sideBackLen - 27.0);
        } else {
          targetDrop = sideBackLen - Math.max(0, (-dx - 13.5)) * 2.2;
        }
        const backDrop = b1 * (1 - blend) + targetDrop * blend;
        if (backDrop > b1) { b2 = -99; b1 = backDrop; }
      }
      for (let py = 0; py < PS; py++) {
        const ly = (py - 0.5) / 2;
        if (ly >= b1) break;
        const nx = (dx - cxH) / rxH, ny = (ly - cyH) / ryH;
        const inE = nx * nx + ny * ny <= 1;
        if (!(inE || (ly >= cyH && dx >= cxH - rxH + 0.8 && dx <= 9.6 * wScale))) continue;
        // 统一屏幕左上光源的圆润球面天使光环
        let c = hair.b;
        const ring = cyH - ryH * 0.56 + nx * nx * ryH * 0.28;
        if (px > PAX + 10) c = hair.md;
        if (px < PAX - 10 && ny < 0.28) c = hair.lt;
        const dyR = ly - ring;
        if (Math.abs(dyR) < 0.72 && ((px + 1) % 7 !== 0) && Math.abs(nx) < 0.82) c = hair.hi;
        else if (Math.abs(dyR) < 1.45 && Math.abs(nx) < 0.75 && c !== hair.md) c = hair.lt;
        if (b1 - ly <= 0.95) c = hair.md;
        if (b2 > -90 && Math.abs(b1 - b2) < 2.1 && b1 - ly < 5 && ly > cyH - 7) c = hair.dk;
        if (nx * nx + ny * ny > 0.87 && px > PAX) c = hair.dk;
        L.p1(px, py, c, 1, T_HAIRF);
      }
    }
    castShadow(L, faceSk, hair);
    // 耳前柔美微弧垂鬓（自然轻贴耳廓前缘并渐尖收梢，绝不生硬垂直切脸！）
    const sLen = hairDef.backLen >= 4 ? 28 : (hairDef.backLen >= 3 ? 23 : (hairDef.backLen === 0 ? 11 : 16));
    if (bg !== 'none') {
      strand(L, hair, xOf(-0.6 * wScale), 24, sLen, s * 0.35, 1.7, 0.8);
    } else {
      strand(L, hair, xOf(-0.9 * wScale), 26, 9, -s * 0.2, 1.3, 0.4);
    }
    if (hairDef.id === 'frost_braids' || (hairDef.id === 'side_braid' && dir === 'west')) {
      drawBraidSegment(L, hair, xOf(-4.2), 23, 30, 3.1);
    } else if (tb === 'twin_low') {
      drawBraidSegment(L, hair, xOf(-7.2), 33, 24, 3.2);
      L.rect(xOf(-7.2) - 2, 33, 4, 2, '#dc2626', 1, T_ACC);
      L.rect(xOf(-7.2) - 1.5, 55, 3, 2, GOLD.hi, 1, T_ACC);
    }
  } else if (isShortCrop) {
    for (let py = 20; py <= 68; py++) {
      const ly = (py - 0.5) / 2;
      for (let px = 24; px <= 98; px++) {
        const lx = (px - 0.5) / 2, dx = (lx - AX) * s;
        const nx = (dx + 3.2) / 13.0, ny = (ly - 22.8) / 11.8;
        if (nx * nx + ny * ny > 1 || (dx > -1.0 && ly > 20.5) || (dx > -4.2 && ly > 28.5)) continue;
        L.p1(px, py, (px + py) % 4 === 0 ? hair.lt : (px > PAX + 6 ? hair.dk : hair.b), 1, T_HAIRF);
      }
    }
    castShadow(L, faceSk, hair);
  }

  if (feat.id === 'jade_earrings') {
    const ex = xOf(-2.4 * wScale);
    L.rect(ex - 1, 34, 2, 2, GOLD.hi, 1, T_ACC);
    L.line(ex, 36, ex, 38, GOLD.b, 1, T_ACC);
    L.rect(ex - 1, 38, 2, 3, JADE.b, 1, T_ACC);
    L.rect(ex - 1, 38, 1, 2, JADE.hi, 1, T_ACC);
  }
  if (feat.id === 'spirit_monocle' || eyeDef.monocle) drawMohistMonocleSide34(L, F, P, dir);
  portraitDetails(L, P, s);

  // 6) 横颜灵裔耳翼 / 平行纵深双兽耳 / 平行后掠双龙角（彻底告别前后劈叉 V 字！）
  if (isLingyu && !isCowl) {
    drawLingyuEarPlumes(L, F, P, dir);
  } else if (isJiou && !isCowl && !isHat) {
    if (dir === 'west') {
      const gx = xOf(-2.4);
      gear(L, gx, 21.0, 2.9, bronze, 8, 1, T_ACC, 0.25);
      L.p(gx, 21.0, '#7ff8ee', 1, T_ACC);
      sparkle(F, gx + 2, 18.5, '#c8fcff');
    } else {
      // 东向时左鬓齿轮在远侧，仅头顶微露青铜缘辉
      L.ell(xOf(1.5), 14.2, 1.8, 1.4, bronze.md, 1, T_ACC);
    }
  } else if (lin === 'fox_yaoxiu' && !isHat) {
    const innerEar = mix(sk.hi, '#ffd4d0', 0.55);
    // 远侧狐耳（位于近耳前上方错位纵深，雪白耳尖+暗边清晰脱离同色红发！）
    for (let i = 0; i <= 19; i++) {
      const py = 30 - i, pcx = PAX + s * (3.5 - i * 0.22), w = Math.max(0.7, (1 - i / 20.4) * 5.0);
      for (let d = -Math.ceil(w); d <= Math.ceil(w); d++) {
        if (Math.abs(d) > w) continue;
        L.p1(Math.round(pcx + d), py, i >= 15 ? '#fff4e6' : (Math.abs(d) >= w - 1 ? foxFur.xd : foxFur.md), 1, T_ACC);
      }
    }
    // 近侧狐耳（稳居耳上冠侧 dx = -3.4，朝上微后掠，饱满毛茸茸+白尖！）
    for (let i = 0; i <= 24; i++) {
      const py = 33 - i, pcx = PAX + s * (-6.8 - i * 0.30), w = Math.max(0.8, (1 - i / 25.4) * 7.4);
      for (let d = -Math.ceil(w); d <= Math.ceil(w); d++) {
        if (Math.abs(d) > w) continue;
        const isIn = i > 3 && i < 15 && Math.abs(d - s * 1.2) < w * 0.44;
        const isEdge = Math.abs(d) >= w - 1;
        L.p1(Math.round(pcx + d), py, i >= 19 ? '#fff8ef' : (isIn ? innerEar : (isEdge ? foxFur.xd : (d < 0 ? foxFur.lt : foxFur.b))), 1, T_ACC);
      }
    }
  } else if (lin === 'tiger_yaoxiu' && !isHat) {
    const innerEar = mix(sk.hi, '#ffd8c4', 0.5), st = darken(tigerFur.xd, 0.45);
    // 平行纵深圆虎耳（远耳微偏前上，近耳稳居耳上）
    L.ell(xOf(1.8), 12.6, 2.8, 3.0, (x, y, u, v) => (v < -0.35 ? st : tigerFur.md), 1, T_ACC);
    L.ell(xOf(-3.8), 13.2, 3.8, 3.6, (x, y, u, v) => (v < -0.35 ? st : (u < 0 ? tigerFur.lt : tigerFur.b)), 1, T_ACC);
    L.ell(xOf(-3.0), 13.8, 1.9, 1.8, innerEar, 1, T_ACC);
  } else if (lin === 'dragon_born' && !isHat) {
    // 平行后掠苍龙双角（远角与近角同向朝后上方舒展，极具 3D 纵深感，绝不前后劈叉！）
    L.ell(xOf(2.8), 14.5, 1.6, 1.2, GOLD.md, 1, T_ACC);
    for (let i = 0; i <= 20; i++) {
      const t = i / 20, px = PAX + s * (5.6 - t * 20.0), py = 27 - i * 0.90 - Math.sin(t * Math.PI) * 2.5;
      const w = Math.max(0.7, (1 - t * 0.72) * 2.7);
      for (let d = -Math.ceil(w); d <= Math.ceil(w); d++) L.p1(px, py + d, d < 0 ? horn.lt : horn.md, 1, T_ACC);
    }
    L.ell(xOf(-1.6), 15.2, 2.2, 1.5, GOLD.b, 1, T_ACC);
    for (let i = 0; i <= 26; i++) {
      const t = i / 26, px = PAX + s * (-3.2 - t * 25.0), py = 29 - i * 0.88 - Math.sin(t * Math.PI) * 3.5;
      const w = Math.max(0.8, (1 - t * 0.7) * 3.7);
      for (let d = -Math.ceil(w); d <= Math.ceil(w); d++) L.p1(px, py + d, d < 0 ? horn.hi : horn.b, 1, T_ACC);
    }
    sparkle(F, xOf(-14), 5, horn.hi);
  }

  // 7) 横颜全 32 种发冠、垂肩侠客兜帽与方巾
  if (isHat) drawBambooHatCone(L, P, dir);
  else if (isCowl) {
    // 侠客尖檐垂肩兜帽：额檐微前探(+10.4)、后脑饱满(-16.8)、颈后自然垂落衔接披肩（告别圆球！）
    L.fill((lx, ly) => {
      if (ly < 8.5 || ly > 50) return null;
      const dx = (lx - AX) * s;
      const inCrown = ((dx + 3.0) / 14.2) ** 2 + ((ly - 23.0) / 14.2) ** 2 <= 1;
      const inVisor = ly >= 14 && ly <= 23 && dx >= 4 && dx <= 10.6 - Math.abs(ly - 18.5) * 0.45;
      const inDrape = ly >= 23 && ly <= 50 && dx >= -16.8 - (ly - 23) * 0.08 && dx <= 2.5 - (ly - 23) * 0.14;
      if (!inCrown && !inVisor && !inDrape) return null;
      const faceCut = ((dx - 4.5) / 8.8) ** 2 + ((ly - 29.5) / 11.4) ** 2;
      if (faceCut < 1.0 && dx > -1.8) return null;
      if (faceCut < 1.18 && dx > -2.8 && ly < 42) return ly < 22 ? GOLD.hi : GOLD.b;
      return ly < 14 ? robe.lt : (lx > AX + 5 ? robe.dk : robe.b);
    }, T_CLOTH);
  } else if (tb === 'plume') drawFeatherCrest(L, F, P, dir);
  else if (tb === 'goggles') {
    const pA = pxOf(-32), pB = pxOf(18);
    for (let px = Math.min(pA, pB); px <= Math.max(pA, pB); px++) {
      const lx = (px - 0.5) / 2, py = Math.round((16 + ((lx - xOf(1)) / 14) ** 2 * 2.2) * 2);
      L.p1(px, py, '#6a4a30', 1, T_ACC); L.p1(px, py + 1, '#3e2818', 1, T_ACC);
    }
    const GL = ramp('#2fc4dc', '#06283a', '#e8ffff');
    // 侧面贴额风镜：前侧主镜(+5.0) + 额缘远镜微露(+8.8)
    for (const [dxG, rxG] of [[5.0, 3.3], [8.8, 1.7]]) {
      const cx = xOf(dxG);
      L.ell(cx, 15.2, rxG, 3.3, (x, y, u, v) => (u + v < -0.4 ? bronze.hi : bronze.b), 1, T_ACC);
      L.ell(cx, 15.2, rxG * 0.65, 2.2, (x, y, u, v) => (u + v < -0.4 ? GL.hi : GL.b), 1, T_ACC);
      L.p(cx - 0.5, 14.2, '#ffffff', 1, T_ACC);
    }
  } else if (tb === 'crown' || tb === 'coronet') {
    const cx = xOf(-3.2);
    L.ell(cx, 10, 4.8, 3.5, hair.b, 1, T_HAIRF);
    const C = tb === 'coronet' ? GOLD : JADE;
    for (let y = 5; y <= 10; y++) for (let x = Math.round(cx - 3.5); x <= Math.round(cx + 3.5); x++) L.p(x, y, y === 5 ? C.hi : C.b, 1, T_ACC);
    L.line(cx - 8.5, 9, cx + 8.5, 8.5, GOLD.hi, 1, T_ACC);
  } else if (tb === 'halo' || tb === 'twin') {
    const cx = xOf(-6.2);
    L.ell(cx, 12.2, 4.4, 4.5, (x, y, u, v) => (tb === 'halo' && u * u + v * v < 0.22 ? hair.xd : (u + v < -0.35 ? hair.hi : hair.b)), 1, T_HAIRF);
    L.rect(cx - 1.5, 16, 3, 2, trim.hi, 1, T_ACC);
    for (let i = 0; i < 9; i++) L.p(cx - s * i * 0.2, 18 + i, i % 2 ? trim.b : trim.md, 1, T_ACC);
  } else if (tb === 'pony' || tb === 'ribbon') {
    L.rect(xOf(-13.2) - 2, 11.5, 4, 3, tb === 'ribbon' ? '#c8343a' : '#3fae86', 1, T_ACC);
    L.line(xOf(-15.5), 11, xOf(-6.5), 15, JADE.b, 1, T_ACC); L.p(xOf(-16.0), 10.5, '#ffffff', 1, T_ACC);
  } else if (tb === 'tao_bun' || tb === 'pin' || tb === 'cloud') {
    const cx = xOf(-3.5);
    L.ell(cx, 10.5, 4.6, 3.4, (x, y, u, v) => (v < -0.35 ? hair.lt : hair.b), 1, T_HAIRF);
    L.line(cx - 7.5, 11.5, cx + 7.5, 8.5, tb === 'tao_bun' ? '#a8743a' : JADE.b, 1, T_ACC);
    L.p(cx + 8, 8.5, GOLD.hi, 1, T_ACC);
  } else if (tb === 'helm') {
    const RED = ramp('#b0242c', '#2a0408', '#ffa080');
    const cx = xOf(-3.0);
    L.ell(cx, 9.5, 4.2, 3.0, hair.b, 1, T_HAIRF);
    for (let x = Math.round(cx - 4); x <= Math.round(cx + 4); x++) { L.p(x, 10, iron.hi, 1, T_ACC); L.p(x, 11, iron.md, 1, T_ACC); }
    for (let i = 0; i < 6; i++) L.p(cx - s * i, 7 - (i < 2 ? 1 : 0) + Math.floor(i / 3), RED.lt, 1, T_ACC);
    const pA = pxOf(-30), pB = pxOf(18);
    for (let px = Math.min(pA, pB); px <= Math.max(pA, pB); px++) { L.p1(px, 38, RED.lt, 1, T_ACC); L.p1(px, 39, RED.b, 1, T_ACC); }
  } else if (tb === 'cap') {
    // 饱满覆盖整个圆颅的宋韵儒生方巾（dx = -14.2 .. +9.2，再也不比脸窄！）
    for (let y = 5; y <= 18; y++) {
      const dx0 = -14.2 - (y > 10 ? (y - 10) * 0.24 : 0), dx1 = 9.0 + (y > 10 ? (y - 10) * 0.14 : 0);
      const xA = Math.round(xOf(dx0)), xB = Math.round(xOf(dx1));
      for (let x = Math.min(xA, xB); x <= Math.max(xA, xB); x++) L.p(x, y, y >= 17 ? trim.hi : (x < AX - 3 ? robe.lt : (x > AX + 5 ? robe.dk : robe.b)), 1, T_ACC);
    }
    L.p(xOf(6.8), 17, JADE.hi, 1, T_ACC);
  } else if (tb === 'kerchief') {
    const cloth = ramp('#3d7a66', '#102b24', '#c8f0e2');
    for (let y = 10; y <= 19; y++) {
      const xA = Math.round(xOf(-14.5 - (y - 10) * 0.18)), xB = Math.round(xOf(9.2 + (y - 10) * 0.12));
      for (let x = Math.min(xA, xB); x <= Math.max(xA, xB); x++) L.p(x, y, y === 19 ? trim.hi : (x > AX + 4 ? cloth.dk : cloth.b), 1, T_ACC);
    }
    L.ell(xOf(-15.5), 18, 2.4, 2.0, cloth.lt, 1, T_ACC); L.line(xOf(-16), 19, xOf(-19.5), 27, cloth.b, 1, T_ACC, 2);
  } else if (tb === 'spiky') {
    for (const [bx, ty, dx] of [[-12, 10, -5], [-6, 7.5, -2.5], [0, 7, 1], [6, 10, 3.5]]) {
      for (let i = 0; i <= 8; i++) {
        const t = i / 8, x = xOf(bx + dx * t), y = 16 - (16 - ty) * t, hw = Math.max(0.6, (1 - t) * 2.4);
        for (let d = -hw; d <= hw; d++) L.p(x + d, y, t > 0.7 ? hair.lt : hair.b, 1, T_HAIRF);
      }
    }
  } else if (tb === 'fluff') {
    for (const [dxF, cy, r] of [[-13, 17, 4.4], [-7, 11.5, 4.6], [0, 11, 4.4], [6.5, 14.5, 3.8], [-14, 24, 3.8]]) {
      L.ell(xOf(dxF), cy, r, r * 0.9, (x, y, u, v) => (u + v < -0.35 ? hair.hi : (u + v > 0.4 ? hair.dk : hair.b)), 1, T_HAIRF);
    }
  } else if (tb === 'visor') {
    const pA = pxOf(-30), pB = pxOf(19);
    for (let px = Math.min(pA, pB); px <= Math.max(pA, pB); px++) { L.p1(px, 34, bronze.hi, 1, T_ACC); L.p1(px, 35, '#2dd4bf', 0.85, T_ACC); }
    L.rect(xOf(7.2) - 2.2, 17, 4.4, 2, '#99f6e4', 1, T_ACC);
    drawBraidSegment(L, hair, xOf(-12.5), 16, 32, 3.1);
  } else if (tb === 'circlet' || tb === 'band') {
    const pA = pxOf(-29), pB = pxOf(18);
    for (let px = Math.min(pA, pB); px <= Math.max(pA, pB); px++) { L.p1(px, 34, px < PAX ? GOLD.hi : GOLD.b, 1, T_ACC); L.p1(px, 35, GOLD.dk, 1, T_ACC); }
    if (tb === 'circlet') L.p(xOf(7.2), 17, eyeGlint, 1, T_ACC);
  }
}

function drawPortraitSide34_128(L, F, P, dir = 'east') {
  const { lin, bodySpec, sk, hairDef, hair, outDef, robe, trim, iron, cape, porcelain } = P;
  const s = dir === 'east' ? 1 : -1;
  const xOf = dx => AX + s * dx;
  const tb = hairDef.topBun;
  const isXuanjia = lin === 'xuanjia', isKunlun = lin === 'juxiong', isJiou = lin === 'jiou', isLingyu = lin === 'lingyu';
  const isCowl = tb === 'cowl', isShaved = tb === 'band', isShortCrop = tb === 'short';
  const faceSk = isJiou ? porcelain : sk;
  const hasOrganicHair = !isShaved && !isShortCrop;
  const bodyTop = Math.max(44, Math.min(49, 46 + Math.round((bodySpec?.yOff || 0) * 0.45)));

  // 1) 背后披风 / 灵尾 / 太虚披帛（向背后 -s 侧自然舒展）
  if (isXuanjia || outDef.cloak) {
    for (let y = 44; y < S; y++) {
      const t = y - 44;
      const xA = Math.round(xOf(-13.5 - t * 0.62)), xB = Math.round(xOf(-3.5 - t * 0.1));
      const xL = Math.max(4, Math.min(xA, xB)), xR = Math.min(S - 5, Math.max(xA, xB));
      const rimX = s > 0 ? xL : xR;
      for (let x = xL; x <= xR; x++) L.p(x, y, x === rimX ? GOLD.md : ((x * 4 + (y >> 2)) % 6 === 0 ? cape.dk : cape.b), 1, T_CLOTH);
    }
  }
  if (isLingyu) drawCelestialSilkRibbon(L, F, P, dir);
  else if (lin === 'fox_yaoxiu') drawFoxTail(L, P, [[-11, 62], [-16, 58], [-21, 53], [-24, 47], [-25, 41], [-23, 36], [-19, 34]].map(([dx, y]) => [xOf(dx), y]), 5.8, 3.6);
  else if (lin === 'tiger_yaoxiu') drawTigerTail(L, P, [[-11, 61], [-16, 57], [-20, 51], [-23, 45], [-23, 39], [-20, 34]].map(([dx, y]) => [xOf(dx), y]), 3.4, 2.3);
  else if (lin === 'dragon_born') drawDragonTail(L, P, [[-11, 61], [-17, 56], [-21, 50], [-23, 43], [-21, 37], [-18, 34]].map(([dx, y]) => [xOf(dx), y]), 3.5, 2.1);

  // 远侧双环仙髻在头顶前上方微露（置后层，平行纵深不劈叉！）
  if (tb === 'halo' || tb === 'twin') {
    L.ell(xOf(2.0), 11.2, 3.4, 3.6, (x, y, u, v) => (tb === 'halo' && u * u + v * v < 0.2 ? hair.xd : (u + v < 0 ? hair.md : hair.dk)), 1, T_HAIRB);
  }

  // 2) 横颜后发层（饱满圆润后脑垂发，绝无竖直方砖！） / 兜帽后衬
  if (isCowl) {
    L.fill((lx, ly) => {
      if (ly < 9 || ly > 51) return null;
      const dx = (lx - AX) * s;
      const inDome = ((dx + 3.0) / 14.2) ** 2 + ((ly - 23.0) / 14.2) ** 2 <= 1;
      const inTail = ly >= 22 && ly <= 50 && dx >= -17.0 - (ly - 22) * 0.08 && dx <= 1.5;
      if (!inDome && !inTail) return null;
      return lx > AX + 4 ? robe.xd : robe.dk;
    }, T_CLOTH);
  } else if (hasOrganicHair) {
    if ((tb === 'pony' || tb === 'ribbon') && hairDef.id !== 'ronin_bun') {
      for (let i = 0; i <= 44; i++) {
        const k = i / 44, y = 13 + i, dxC = -13.5 - Math.sin(k * 2.4) * 6.5 - k * 4.0, w = 7.4 * (1 - k * 0.72) + 1.4;
        const xA = Math.round(xOf(dxC - w / 2)), xB = Math.round(xOf(dxC + w / 2));
        for (let x = Math.min(xA, xB); x <= Math.max(xA, xB); x++) {
          L.p(x, y, x > xOf(dxC) + w * 0.2 ? hair.dk : (x < xOf(dxC) - w * 0.2 ? hair.lt : hair.b), 1, T_HAIRB);
        }
      }
    } else if (hairDef.backLen >= 2) {
      const endY = hairDef.backLen >= 4 ? 63 : (hairDef.backLen >= 3 ? 58 : 52);
      for (let y = 13; y <= endY; y++) {
        const topRound = y < 23 ? Math.round(((23 - y) / 10) ** 2 * 5.8) : 0;
        const flare = Math.max(0, (y - 26) * 0.14);
        const dx0 = -17.4 + topRound - flare + Math.sin(y * 0.28) * 1.1;
        const dx1 = -4.2;
        const xA = Math.round(xOf(dx0)), xB = Math.round(xOf(dx1));
        for (let x = Math.min(xA, xB); x <= Math.max(xA, xB); x++) {
          L.p(x, y, (x * 3 + (y >> 2)) % 6 === 0 ? hair.dk : hair.b, 1, T_HAIRB);
        }
      }
    } else if (tb === 'helm') {
      const RED = ramp('#b0242c', '#2a0408', '#ffa080');
      for (let i = 0; i < 15; i++) {
        L.p(xOf(-14 - i), 19 + i * 0.45 + Math.sin(i * 0.65) * 1.3, i % 3 ? RED.lt : RED.b, 1, T_ACC);
        L.p(xOf(-14 - i * 0.85), 21 + i * 0.75 + Math.sin(i * 0.6) * 1.1, RED.md, 1, T_ACC);
      }
    }
  }

  // 3) 优雅连贯颈部（自耳后斜承至下巴前喉 dx = -6.2 .. +2.8，无缝承托圆润下颌！）+ 微转侧肩半身衣袍
  const neckHalf = isKunlun ? 5.0 : (P.isFem ? 4.1 : 4.5);
  for (let py = 74; py <= 101; py++) {
    const k = (py - 74) / 27;
    const nCx = -1.6 - k * 0.6;
    const nA = Math.round((xOf(nCx - neckHalf)) * 2), nB = Math.round((xOf(nCx + neckHalf)) * 2);
    const nLo = Math.min(nA, nB), nHi = Math.max(nA, nB);
    for (let px = nLo; px <= nHi; px++) {
      L.p1(px, py, px >= nHi - 3 ? faceSk.md : (px <= nLo + 2 ? faceSk.hi : faceSk.b), 1, T_NECK);
    }
  }
  drawBodySide34_128(L, P, dir, bodyTop);
  drawBodySpecDetails128(L, P, dir, bodyTop);

  if ((outDef.armor || tb === 'helm') && !isKunlun) {
    // 近侧肩甲稳坐于近肩袖顶(-8.2) + 远侧肩缘透视微露(+8.8)，再不压在锁骨正中！
    L.ell(xOf(-8.2), bodyTop + 5.8, 7.4, 4.4, (x, y, u, v) => (v < -0.45 ? iron.hi : v > 0.55 ? iron.dk : (u * u + v * v > 0.72 && v > 0.1 ? trim.b : iron.b)), 1, T_CLOTH);
    L.ell(xOf(8.8), bodyTop + 5.2, 3.4, 2.6, (x, y, u, v) => (v < -0.45 ? iron.lt : iron.md), 1, T_CLOTH);
  }
  drawOutfitMotif128(L, F, P, dir, bodyTop);
  if (isXuanjia) drawXuanjiaCloakCollar(L, P, dir);
  if (isKunlun) drawKunlunFurMantle(L, P, dir);
  if (isJiou) drawBaguaFurnaceCore(L, F, P, dir);

  // 4) 国风横颜头部、侧面单眸、清透刘海与发冠
  drawHeadSide34_128(L, F, P, dir);
}

// ── 128×128 背面（north：真 3D 枕骨收窄 + 发旋分层瀑布发 + 托领背缝 + 左侧灵尾微露！）立绘 ──
function drawBodyNorth128(L, P, extra = 0, bodyTop = 46) {
  const { robe, trim, inner } = P;
  const top = bodyTop;
  for (let py = top * 2; py < PS; py++) {
    const ly = (py - 0.5) / 2, t = ly - top, hw = bodyHW(t, extra);
    for (let px = Math.max(0, Math.ceil(PAX - hw * 2)); px <= Math.min(PS - 1, Math.floor(PAX + hw * 2)); px++) {
      const lx = (px - 0.5) / 2, ex = lx - AX, ax = Math.abs(ex);
      let c = robe.b;
      if (t <= 1.6 && ax > 4) c = robe.hi; else if (t <= 3.5 && ax > 5) c = robe.lt;
      if (ex > hw - 2.4) c = robe.dk; else if (ex > hw - 5) c = robe.md; else if (ex < -hw + 2) c = robe.md;
      // 宋韵汉服背部中缝（背缝）与肩胛立裁暗褶
      if (px === 63 || px === 64) c = px === 63 ? robe.md : robe.dk;
      if (t > 4.5 && Math.abs(ax - (hw - 7.2)) < 0.55) c = ex > 0 ? robe.dk : robe.md;
      L.p1(px, py, c, 1, T_CLOTH);
    }
  }
  // 汉服立领后托领 + 1px 素白内中衣护领
  for (let py = (top - 3) * 2; py <= (top + 1) * 2 + 1; py++) {
    const k = (py - (top - 3) * 2) / 9;
    const hw = (5.8 + k * 4.4) * 2;
    const isInner = py <= (top - 3) * 2 + 1;
    for (let px = Math.ceil(PAX - hw); px <= Math.floor(PAX + hw); px++) {
      const c = isInner ? (px > PAX + 3 ? inner.md : inner.hi)
        : (py <= (top - 2) * 2 ? trim.hi : (px > PAX + 4 ? trim.md : trim.b));
      L.p1(px, py, c, 1, T_CLOTH);
    }
  }
}

// 128×128 3D 背面发旋 + 枕骨收窄 + U/V 分层发束渲染器
function hairNorth3D_128(L, pal, backLen, isFem) {
  const isShort = backLen <= 1;
  const isMed = backLen === 2;
  const endY = backLen >= 4 ? 63 : (backLen === 3 ? 57 : (isMed ? 51 : (backLen === 1 ? 40.5 : 38.5)));

  for (let py = 18; py < PS; py++) {
    const ly = (py - 0.5) / 2;
    if (ly < 10.5 || ly > endY + 1) continue;
    let hw;
    if (ly < 23.5) {
      const ny = (ly - 23.5) / 13.0;
      hw = 13.8 * Math.sqrt(Math.max(0, 1 - ny * ny));
    } else if (isShort) {
      // 短发沿枕骨自然圆弧收窄至后颈，绝非平底方桶！
      const k = Math.min(1, (ly - 23.5) / Math.max(1, endY - 23.5));
      hw = 13.8 * (1 - 0.44 * Math.pow(k, 1.35));
    } else {
      // 中长发：先在耳颈处(ly=26..34)微收显出球形头骨，再自然垂散过肩
      const neckPinch = Math.exp(-(((ly - 31.5) / 4.8) ** 2)) * 1.4;
      const k = Math.max(0, (ly - 31.5) / Math.max(1, endY - 31.5));
      const flare = backLen >= 3 ? k * 2.6 : k * 0.9;
      hw = 13.6 - neckPinch + flare + Math.sin(ly * 0.36) * 0.5;
    }
    if (hw < 0.8) continue;
    const xL = Math.ceil(PAX - hw * 2), xR = Math.floor(PAX + hw * 2);
    for (let px = xL; px <= xR; px++) {
      const lx = (px - 0.5) / 2, ex = lx - AX, nx = ex / Math.max(1, hw);
      // 发梢分层 U/V 轮廓（短发 W 形碎发收后颈，中长发中心最长、两侧渐收！）
      if (isShort && ly > endY - 3.0) {
        const wCut = Math.abs(Math.sin(ex * 0.55)) * 1.6 + Math.abs(nx) * 2.2;
        if (ly > endY - wCut) continue;
      } else if (!isShort) {
        const uvArc = Math.abs(nx) * Math.abs(nx) * (backLen >= 3 ? 8.5 : 5.0);
        const lockTip = Math.abs(Math.sin(ex * 0.48)) * 2.6;
        if (ly > endY - uvArc - lockTip) continue;
      }
      // 发旋与顶部 3/4 天使双光环 + 立体分层发束沟壑
      const dWhorl = Math.hypot(ex, ly - 15.2);
      const ring1 = 17.8 + nx * nx * 3.8;
      let c = pal.b;
      if (dWhorl < 1.3) c = pal.dk;
      else if (Math.abs(ly - ring1) < 0.82 && Math.abs(nx) < 0.78 && (px % 7 !== 0)) c = pal.hi;
      else if (Math.abs(ly - ring1) < 1.65 && Math.abs(nx) < 0.72) c = pal.lt;
      else if (nx < -0.52 && ly < 38) c = pal.lt;
      else if (nx > 0.58) c = pal.dk;
      else if (nx > 0.25) c = pal.md;
      if (ly > 24) {
        const wave = px + Math.round(Math.sin(ly * 0.16) * 2.2);
        if (wave % 11 === 0) c = (c === pal.dk) ? pal.xd : pal.md;
        else if (wave % 11 === 5 && nx < 0.18 && ly < 48) c = pal.lt;
      }
      if (ly > endY - (isShort ? 2.5 : 4.0) - Math.abs(nx) * 3.5) c = pal.dk;
      L.p1(px, py, c, 1, T_HAIRB);
    }
  }
}

function drawHeadNorth128(L, F, P) {
  const { isFem, lin, sk, hairDef, hair, feat, robe, trim, iron, bronze, tigerFur, horn, porcelain } = P;
  const tb = hairDef.topBun;
  const isJiou = lin === 'jiou', isLingyu = lin === 'lingyu';
  const isCowl = tb === 'cowl', isHat = tb === 'hat_cone', isShaved = tb === 'band', isShortCrop = tb === 'short';
  const faceSk = isJiou ? porcelain : sk;
  const hasOrganicHair = !isShaved && !isShortCrop;
  const showBackEars = lin !== 'fox_yaoxiu' && lin !== 'tiger_yaoxiu' && !isCowl
    && (isShaved || isShortCrop || hairDef.backLen <= 1 || tb === 'helm' || tb === 'cap' || tb === 'tao_bun');

  // 仅当短发/盘发露出耳廓时绘制贴合后颅的耳朵（杜绝悬空断耳！）
  if (showBackEars) {
    // 先补齐圆润后颅底肤，确保耳朵紧贴头骨
    L.ell(AX, 26.5, 10.6, 12.2, (x, y, u) => (u < -0.45 ? faceSk.hi : (u > 0.42 ? faceSk.md : faceSk.b)), 1, T_SKIN);
    drawEars(L, { eye: 29, w: 10.4 }, faceSk);
    if (feat.id === 'spirit_monocle') {
      L.p1(39, 62, GOLD.hi, 1, T_ACC); L.p1(39, 63, GOLD.b, 1, T_ACC); L.p1(40, 65, GOLD.md, 0.9, T_ACC);
    } else if (feat.id === 'jade_earrings') {
      L.s(20.5, 35, JADE.hi, 1, T_ACC); L.s(20.5, 36, JADE.b, 1, T_ACC);
    }
  }
  if (isShaved) {
    L.ell(AX, 26, 11.2, 13.6, (x, y, u, v) => (u < -0.45 && v < 0.1 ? faceSk.hi : u > 0.45 ? faceSk.md : faceSk.b), 1, T_SKIN);
  } else if (isShortCrop) {
    L.ell(AX, 24.5, 11.8, 12.0, (x, y, u, v) => (y > 35.5 ? null : (v < -0.4 ? hair.lt : ((x + y) % 4 === 0 ? hair.md : hair.b))), 1, T_HAIRB);
  }

  if (isCowl) {
    for (let py = 18; py <= 105; py++) {
      const ly = (py - 0.5) / 2;
      let hw;
      if (ly < 25) hw = 17.5 * Math.sqrt(Math.max(0.08, 1 - ((25 - ly) / 16.4) ** 2));
      else if (ly <= 40) hw = 17;
      else hw = Math.max(4, 17 * Math.sqrt(Math.max(0.04, 1 - ((ly - 40) / 12) ** 2 * 0.92)));
      const hw2 = hw * 2;
      for (let px = Math.ceil(PAX - hw2); px <= Math.floor(PAX + hw2); px++) {
        const ex = (px - PAX) * 0.5, fold = Math.sin(ex * 0.5);
        let c = robe.b;
        if (ex < -hw + 2.5 || ly < 13) c = robe.lt;
        else if (ex > hw - 2.5) c = robe.dk;
        else if (Math.abs(Math.abs(ex) - 8) < 1.1 && ly > 16 && ly < 48) c = robe.dk;
        else if (fold < -0.55) c = robe.dk;
        else if (fold < -0.05) c = robe.md;
        if (ly >= 50 || (ly >= 42 && Math.abs(ex) > hw - 1.2)) c = GOLD.b;
        L.p1(px, py, c, 1, T_CLOTH);
      }
    }
  } else {
    if (hasOrganicHair) hairNorth3D_128(L, hair, hairDef.backLen, isFem);
    if (isLingyu) {
      drawLingyuEarPlumes(L, F, P, 'north');
    } else if (isJiou && !isHat) {
      // 角色左鬓齿轮在背面居于画面左侧 (lx = 21.5)
      gear(L, 21.5, 19.5, 3.0, bronze, 8, 1, T_ACC, 0.2);
      L.p(21.5, 19.5, '#7ff8ee', 1, T_ACC);
    } else if (lin === 'fox_yaoxiu' && !isHat) {
      for (const side of [-1, 1]) for (let i = 0; i <= 11; i++) {
        const y = 17 - i, cx = AX + side * (8.5 + i * 0.45), w = Math.max(0.6, (1 - i / 12.2) * 3.8);
        for (let dx = -w; dx <= w; dx++) L.p(Math.round(cx + dx), y, i >= 9 ? P.foxFur.dk : (dx * side < 0 ? P.foxFur.lt : P.foxFur.b), 1, T_ACC);
      }
    } else if (lin === 'tiger_yaoxiu' && !isHat) {
      const st = darken(tigerFur.xd, 0.45);
      for (const side of [-1, 1]) L.ell(AX + side * 10.5, 13, 3.8, 3.6, (x, y, u, v) => (Math.abs(v) < 0.25 ? st : (u < 0 ? tigerFur.lt : tigerFur.dk)), 1, T_ACC);
    } else if (lin === 'dragon_born' && !isHat) {
      for (const side of [-1, 1]) {
        const bx = AX + side * 7.8;
        L.ell(bx, 15.5, 2.2, 1.4, GOLD.md, 1, T_ACC);
        for (let i = 0; i <= 12; i++) {
          const t = i / 12, x = bx + side * (t * 8.5 + Math.sin(t * Math.PI) * 2.2), y = 14.5 - i * 0.95, w = Math.max(0.6, (1 - t * 0.72) * 1.9);
          for (let d = -w; d <= w; d++) L.p(x + d, y, d < 0 ? horn.lt : horn.md, 1, T_ACC);
        }
      }
    }
    if (isHat) drawBambooHatCone(L, P, 'north');
    else if (tb === 'plume') drawFeatherCrest(L, F, P, 'north');
    else if (tb === 'pony' || tb === 'ribbon') {
      L.rect(28, 13, 8, 3, tb === 'ribbon' ? '#c8343a' : '#3fae86', 1, T_ACC);
      L.line(22, 14, 41, 11, JADE.b, 1, T_ACC); L.p(42, 11, '#ffffff', 1, T_ACC);
      for (let y = 15; y <= 60; y++) {
        const k = (y - 15) / 45, hw = 5.6 + Math.sin(k * Math.PI) * 3.0 - k * 2.4, sway = Math.sin(k * 3.2) * 1.5;
        for (let x = Math.round(AX + sway - hw); x <= Math.round(AX + sway + hw); x++) {
          const ex = x - (AX + sway);
          L.p(x, y, y === 20 && Math.abs(ex) < hw * 0.7 ? hair.hi : (ex < -hw + 2 ? hair.lt : (ex > hw - 2 ? hair.dk : hair.b)), 1, T_HAIRF);
        }
      }
    } else if (tb === 'halo' || tb === 'twin') {
      for (const side of [-1, 1]) {
        const cx = AX + side * 14;
        L.ell(cx, 14, 4.6, 4.8, (x, y, u, v) => (tb === 'halo' && u * u + v * v < 0.22 ? hair.xd : (u + v < -0.3 ? hair.hi : hair.b)), 1, T_HAIRF);
        const rx = Math.round(cx - side * 2);
        L.rect(rx - 1, 18, 3, 2, trim.hi, 1, T_ACC);
        for (let i = 0; i < 12; i++) L.p(rx + side * (i * 0.15), 20 + i, i % 2 ? trim.b : trim.md, 1, T_ACC);
      }
    } else if (tb === 'goggles') {
      for (let x = 19; x <= 44; x++) { L.p(x, 18, '#6a4a30', 1, T_ACC); L.p(x, 19, '#3e2818', 1, T_ACC); }
      L.rect(29, 17, 6, 4, bronze.b, 1, T_ACC); L.rect(30, 18, 4, 2, bronze.hi, 1, T_ACC);
    } else if (tb === 'crown' || tb === 'coronet') {
      L.ell(AX, 11, 5.2, 3.8, hair.b, 1, T_HAIRF);
      const C = tb === 'coronet' ? GOLD : JADE;
      for (let y = 5; y <= 11; y++) for (let x = 28; x <= 35; x++) L.p(x, y, y === 5 ? C.hi : C.b, 1, T_ACC);
      L.line(21, 9, 42, 9, GOLD.b, 1, T_ACC);
    } else if (tb === 'helm') {
      const RED = ramp('#b0242c', '#2a0408', '#ffa080');
      for (let x = 27; x <= 36; x++) { L.p(x, 10, iron.hi, 1, T_ACC); L.p(x, 11, iron.md, 1, T_ACC); }
      L.rect(30, 5, 4, 4, RED.b, 1, T_ACC);
      for (let x = 19; x <= 44; x++) { L.p(x, 19, RED.lt, 1, T_ACC); L.p(x, 20, RED.b, 1, T_ACC); }
      for (let i = 0; i < 18; i++) { L.p(29 - i * 0.25 + Math.sin(i * 0.4), 22 + i, RED.b, 1, T_ACC); L.p(34 + i * 0.25 + Math.sin(i * 0.4 + 1), 22 + i, RED.md, 1, T_ACC); }
    } else if (tb === 'tao_bun' || tb === 'pin' || tb === 'cloud') {
      L.ell(AX, 13, 5.4, 4.4, (x, y, u, v) => (v < -0.35 ? hair.hi : hair.b), 1, T_HAIRF);
      const pinCol = tb === 'tao_bun' ? '#a8743a' : JADE.b;
      L.line(21, 14, 42, 11, pinCol, 1, T_ACC); L.p(20, 14, '#f4e4bc', 1, T_ACC); L.p(43, 11, GOLD.hi, 1, T_ACC);
    } else if (tb === 'cap') {
      for (let y = 5; y <= 18; y++) {
        const hw = y < 10 ? 9.5 : (10.5 + ((y - 10) / 8) * 3.2);
        for (let x = Math.ceil(AX - hw); x <= Math.floor(AX + hw); x++) {
          L.p(x, y, y >= 17 ? trim.hi : (x < AX - 4 ? robe.lt : (x > AX + 5 ? robe.dk : robe.b)), 1, T_ACC);
        }
      }
      L.line(27, 19, 25, 31, robe.dk, 1, T_ACC, 2); L.line(36, 19, 38, 31, robe.md, 1, T_ACC, 2);
    } else if (tb === 'kerchief') {
      const cloth = ramp('#3d7a66', '#102b24', '#c8f0e2');
      for (let y = 10; y <= 20; y++) {
        const hw = 10.5 + Math.sin(((y - 10) / 10) * Math.PI * 0.8) * 3.8;
        for (let x = Math.ceil(AX - hw); x <= Math.floor(AX + hw); x++) L.p(x, y, y === 20 ? trim.hi : cloth.b, 1, T_ACC);
      }
      L.ell(AX, 21, 2.8, 2.0, cloth.lt, 1, T_ACC);
      L.line(30, 22, 27, 32, cloth.b, 1, T_ACC, 2); L.line(33, 22, 36, 32, cloth.dk, 1, T_ACC, 2);
    } else if (tb === 'spiky') {
      for (const [bx, ty, dx] of [[21, 10, -5], [26, 7.5, -3], [31.5, 6.5, 0.8], [37, 7.5, 3], [42, 10, 5]]) {
        for (let i = 0; i <= 9; i++) {
          const t = i / 9, x = bx + dx * t, y = 16 - (16 - ty) * t, hw = Math.max(0.6, (1 - t) * 2.6);
          for (let d = -hw; d <= hw; d++) L.p(x + d, y, t > 0.7 ? hair.lt : hair.b, 1, T_HAIRF);
        }
      }
    } else if (tb === 'fluff') {
      for (const [cx, cy, r] of [[20, 16, 4.4], [25, 11.5, 4.6], [31.5, 10, 5.0], [38, 11.5, 4.6], [43, 16, 4.4]]) {
        L.ell(cx, cy, r, r * 0.9, (x, y, u, v) => (u + v < -0.35 ? hair.hi : (u + v > 0.4 ? hair.dk : hair.b)), 1, T_HAIRF);
      }
    } else if (tb === 'visor') {
      for (let x = 19; x <= 44; x++) { L.p(x, 18, bronze.hi, 1, T_ACC); L.p(x, 19, '#0d9488', 0.85, T_ACC); }
      drawBraidSegment(L, hair, AX, 18, 36, 4.0);
    } else if (tb === 'circlet' || tb === 'band') {
      for (let x = 19; x <= 44; x++) { L.p(x, 18, x < AX ? GOLD.hi : GOLD.b, 1, T_ACC); L.p(x, 19, GOLD.dk, 1, T_ACC); }
    } else if (tb === 'twin_low') {
      for (const side of [-1, 1]) {
        const bx = AX + side * 12.5;
        drawBraidSegment(L, hair, bx, 32, 26, 3.6);
        L.rect(Math.round(bx - 2), 32, 4, 2, '#dc2626', 1, T_ACC);
      }
    } else if (hairDef.id === 'side_braid') {
      // 角色左肩侧辫在背面居左 (lx = 21)
      drawBraidSegment(L, hair, 21, 21, 37, 3.8);
    } else if (hairDef.id === 'frost_braids') {
      drawBraidSegment(L, hair, 20, 21, 36, 3.5);
      drawBraidSegment(L, hair, 43, 21, 36, 3.5);
    }
  }
}

function drawPortraitNorth128(L, F, P) {
  const { lin, bodySpec, bodyExtra, sk, hairDef, outDef, iron, cape, porcelain } = P;
  const tb = hairDef.topBun;
  const isXuanjia = lin === 'xuanjia', isKunlun = lin === 'juxiong', isJiou = lin === 'jiou', isLingyu = lin === 'lingyu';
  const faceSk = isJiou ? porcelain : sk;
  const bodyTop = Math.max(44, Math.min(49, 46 + Math.round((bodySpec?.yOff || 0) * 0.45)));

  // 1) 背面灵尾改由左肩外侧从下缘优雅扬起（与正面右肩扬尾镜像呼应，杜绝脊背长虫！）
  if (isLingyu) drawCelestialSilkRibbon(L, F, P, 'north');
  else if (lin === 'fox_yaoxiu') drawFoxTail(L, P, [[17, 62], [12, 57], [8, 51], [6, 44], [7, 38], [10, 34]], 5.8, 3.6);
  else if (lin === 'tiger_yaoxiu') drawTigerTail(L, P, [[17, 62], [12, 57], [8, 52], [6, 46], [7, 40], [10, 36]], 3.3, 2.3);
  else if (lin === 'dragon_born') drawDragonTail(L, P, [[17, 62], [11, 56], [7, 50], [6, 43], [8, 38], [11, 35]], 3.4, 2.1);

  // 2) 柔和渐宽后颈（带发际线暗影过渡，绝非树干直筒！）
  const nw0 = isKunlun ? 5.2 : 4.2;
  for (let py = 72; py <= (bodyTop + 2) * 2; py++) {
    const k = Math.max(0, (py - 72) / Math.max(1, (bodyTop + 2) * 2 - 72));
    const hw = (nw0 + k * 1.1) * 2;
    for (let px = Math.ceil(PAX - hw); px <= Math.floor(PAX + hw); px++) {
      let c = faceSk.b;
      if (py <= 78) c = faceSk.dk;
      else if (py <= 82 || px >= Math.floor(PAX + hw) - 3) c = faceSk.md;
      else if (px <= Math.ceil(PAX - hw) + 2) c = faceSk.hi;
      L.p1(px, py, c, 1, T_NECK);
    }
  }
  drawBodyNorth128(L, P, bodyExtra, bodyTop);
  drawBodySpecDetails128(L, P, 'north', bodyTop);

  if (isXuanjia || outDef.cloak) {
    for (let py = bodyTop * 2 - 2; py < PS; py++) {
      const t = (py - (bodyTop * 2 - 2)) * 0.5;
      const hw = (18 + t * 0.6) * 2;
      for (let px = Math.max(0, Math.ceil(PAX - hw)); px <= Math.min(PS - 1, Math.floor(PAX + hw)); px++) {
        const ex = (px - PAX) * 0.5;
        const rimPx = Math.abs(px - PAX) > hw - 2.5;
        const pleat = Math.sin(ex * (0.48 - t * 0.005));
        let c = cape.b;
        if (rimPx) c = GOLD.md;
        else if (pleat < -0.58) c = cape.dk;
        else if (pleat < -0.1) c = cape.md;
        else if (pleat > 0.55 && ex < 6) c = cape.lt;
        L.p1(px, py, c, 1, T_CLOTH);
      }
    }
    if (isXuanjia) drawXuanjiaCloakCollar(L, P, 'north');
  }
  if ((outDef.armor || tb === 'helm') && !isKunlun && !isXuanjia) {
    pauldrons(L, iron, { dx: 19, top: bodyTop + 2, rx: 9.8, ry: 5.0, edge: P.trim });
  }
  drawOutfitMotif128(L, F, P, 'north', bodyTop);
  if (isKunlun) drawKunlunFurMantle(L, P, 'north');

  // 3) 3D 背面头颅、枕骨分层秀发与全 32 发冠
  drawHeadNorth128(L, F, P);

  // 4) 天工偃甲八卦背炉星环（位于背部核心）
  if (isJiou) drawBaguaFurnaceCore(L, F, P, 'north');
}

// 年龄取自人物生平。只在露出的面颊与发丝上着色，不把发色或年纪写入外观字段。
function drawAgeMarks(L, P, dir, M = null) {
  if (!P.stage || P.lin === 'jiou') return;
  const s = dir === 'east' ? 1 : dir === 'west' ? -1 : 0;
  const D = M ? 1 : 2, x0 = M ? 31.5 : PAX, y0 = M ? M.headY : 50;
  const spot = (u, v, c, alpha, hair = false) => {
    const x = Math.round(x0 + u * D), y = Math.round(y0 + v * D);
    const tag = L.t[x + y * (M ? 64 : 128)];
    if (hair ? !(M ? tag === C_HAIRF || tag === C_HAIRB : tag === T_HAIRF || tag === T_HAIRB)
      : tag !== (M ? C_SKIN : T_SKIN)) return;
    if (M) L.p(x, y, c, tag, alpha);
    else L.p1(x, y, c, alpha, tag);
  };
  const { stage, sk, hair } = P;
  if (dir !== 'north' && P.lin !== 'xuanjia') {
    for (const k of s ? [s] : [-1, 1]) {
      const ox = s ? 2.4 : 7.5;
      const oy = M ? 10.3 : 8.8;
      if (stage < 0) {
        for (let y = -D; y <= D; y++) for (let x = -2*D; x <= 2*D; x++) {
          if (x*x + y*y*3 <= 4*D*D) spot(k*ox + x/D, oy+1+y/D, sk.blush, 0.45);
        }
      } else {
        for (let i = 0; i < 3*D; i++) {
          const dx = i/D;
          spot(k*(ox + (s ? -dx : dx)), oy - 0.45*dx, sk.dk, stage > 1 ? 0.7 : 0.48);
          if (stage > 1) spot(k*(ox + (s ? -dx : dx)), oy+1 + dx*0.18, sk.dk, 0.55);
          if (stage === 3) spot(k*(s ? 7.2 - dx*0.5 : 3.2 + dx*0.65), oy + 2 + dx, sk.dk, 0.6);
        }
      }
    }
  }
  if (stage < 2) return;
  const ash = mix(hair.lt, '#e1e2db', stage === 3 ? 0.82 : 0.58);
  for (const k of s ? [-s] : [-1,1]) {
    for (let i = -7*D; i <= 9*D; i++) {
      const v = i/D;
      const u = k * ((s ? 5.6 : 12) - Math.max(0, -v) * 0.34 + Math.sin(v*0.24)*0.85);
      for (let j = 0; j < D*1.6; j++) spot(u + j/D, v, ash, j < D ? 0.78 : 0.44, true);
      if (stage === 3 && v > -4) spot(u - k*2.5, v, ash, 0.62, true);
    }
  }
}

// 同一根发簪有正、背与左右近侧的位置。小人与半身绘分别按原生网格画曲线和金属刻面。
const ORNAMENTS = new Set([
  'peony_knot','pearl_fall','dyer_wrap','reed_plumes','ribbon_pony','iron_helm',
  'twin_buns','twin_halo','jade_hairpin','scholar_cap','twin_tails','frost_braids',
  'long_flowing','high_ponytail','sage_topbun','herbal_kerchief','dragon_circlet','cyber_braid',
]);
function drawHeadOrnament(layer, P, dir, M = null) {
  const id = P.hairDef.id;
  if (!ORNAMENTS.has(id)) return;
  const side = dir === 'east' ? 1 : (dir === 'west' ? -1 : 0);
  const north = dir === 'north';
  const cx = M ? 31.5 : PAX, cy = M ? M.headY : 50;
  const scale = M ? 1 : 2;
  const sway = M ? M.sway : 0;
  const pixel = (x, y, color) => {
    if (M) layer.p(x, y, color, C_ACC);
    else layer.p1(x, y, color, 1, T_ACC);
  };
  const bead = (x, y, rw, rh, lo, mid, hi, tilt = 0) => {
    const u = cx + x * scale, v = cy + y * scale;
    const w = scale * rw, h = scale * rh;
    for (let py = Math.ceil(v - h); py <= v + h; py++) {
      const a = (py - v) / h;
      const half = w * Math.sqrt(1 - a * a);
      const ox = u + a * tilt * scale;
      for (let px = Math.ceil(ox - half); px <= ox + half; px++) {
        const b = (px - ox) / w;
        const light = b * 0.6 + a * 0.7;
        pixel(px, py, light < -0.37 ? hi : (light > 0.34 ? lo : mid));
      }
    }
  };
  const cord = (x, y, dx, len, color, width = 1) => {
    const slices = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(len)) * scale * 1.6));
    for (let i = 0; i <= slices; i++) {
      const t = i / slices;
      const px = cx + scale * (x + t * dx + (len > 8 ? sway * t * t * 0.7 : 0));
      const py = cy + scale * (y + t * len);
      for (let k = 0; k < width * scale; k++) pixel(px + k, py, color);
    }
  };
  const leftBun = side ? -side * 9 : (north ? 10 : -10);
  const h = P.hair;
  if (id === 'iron_helm') {
    // 盔顶由六瓣熟铁铆接。近侧护颊盖在鬓发上，后视加垂肩甲片，里侧不复制。
    const steel = ramp('#536785','#16152a','#cce4ed');
    const red = ramp('#c23635','#41162d','#ffb264');
    const top = M ? -17 : -18, brim = M ? -6 : -5;
    const radius = side ? 14.9 : 15.6, mid = -side*1.4;
    const at = (x,y,color) => pixel(cx+x*scale,cy+y*scale,color);
    const steelEdge = (x,light) => {
      const line = Math.floor(x*scale);
      const gleam = line < -5 && line > -9;
      return light < -.51 ? steel.hi : light < -.21 || gleam ? steel.lt :
        light > .56 ? steel.dk : light > .22 ? steel.md : steel.b;
    };
    for (let r=0; r<(brim-top+2)*scale; r++) {
      const y=top+r/scale;
      const v=(y-brim)/(brim-top);
      const width=radius*Math.sqrt(Math.max(0,1-.93*v*v));
      for (let q=Math.ceil(-width*scale); q<=width*scale; q++) {
        const x=q/scale, u=x/width;
        const band=brim-y+(north ? .7 : .8*u*u)-.7*side*u;
        const rib=Math.abs(u-.56*side);
        const light=u*.71+v*.42;
        let c=steelEdge(x,light);
        if (rib<.095) c=x<width*.56*side ? GOLD.lt : GOLD.md;
        else if (rib<.155 || Math.abs(u)>.89) c=steel.dk;
        if (band<2.4) c=band<0 ? steel.xd : band<.85 ? GOLD.md : u<-.32 ? GOLD.hi : GOLD.b;
        at(mid+x,y,c);
      }
    }
    const jawPlate=(x,width,len) => {
      for(let r=0;r<len*scale;r++) {
        const y=r/scale, half=width*(.5-.22*(y/len)**3);
        for(let q=Math.ceil(-half*scale);q<=half*scale;q++) {
          const u=q/(half*scale);
          const c=y%4>=3 || Math.abs(u)>.89 ? steel.dk : u<-.68 ? steel.lt :
            u>.4 ? steel.md : steel.b;
          at(x+q/scale,brim+y,c);
        }
      }
      bead(x,brim+2,1.3,1.4,GOLD.dk,GOLD.b,GOLD.hi);
    };
    if (side) {
      jawPlate(-side*11.2,9.8,13.6);
      jawPlate(-side*6.8,5.8,15.5);
    } else {
      for (const sign of [-1,1]) jawPlate(sign*13.5,5.5,north?14:11.5);
      if (north) jawPlate(0,27,15);
    }
    const boss = side*8;
    if (!north) {
      bead(boss,brim-1.6,3.1,3.4,GOLD.dk,GOLD.b,GOLD.hi);
      bead(boss,brim-1.6,1.75,2,red.dk,red.b,red.hi);
    }
    // 盔缨在侧向随步势甩向身后，背向落在甲片上。
    const tilt=side || (north ? 1 : -1);
    const tail=side ? 15 : north ? 9 : 5;
    const extra=M ? 0 : 1.2;
    for (let i=0;i<=tail*scale;i++) {
      const k=i/(tail*scale), x=mid-tilt*k*tail+sway*k*.45;
      const y=top-.6-1.9*Math.sin(k*Math.PI)-extra+(north?10:side?4:0)*k*k;
      bead(x,y,2.5-1.7*k,2.1-1.2*k,red.dk,red.b,red.lt);
    }
    bead(mid,top+1.5,2.9,1.95,GOLD.dk,GOLD.b,GOLD.hi);
    return;
  }
  if (id === 'twin_buns' || id === 'twin_halo') {
    const loop = id === 'twin_halo';
    for (const sign of side ? [-side] : [-1,1]) {
      const x = sign * (side ? 8.2 : 11.7);
      // 双环顶髻向两侧张开。丝带从髻根悬下，末端随步态滞后。
      if (loop) {
        for (let j = 0; j < 22; j++) {
          const a = j * Math.PI / 11;
          const dx = 4.2 * Math.cos(a), dy = 5.4 * Math.sin(a);
          const bright = dx * 0.6 + dy * 0.7 < -1;
          bead(x + dx - sign * dy * 0.38, -12 + dy, 1.45, 1.5,
            h.xd, bright ? h.lt : h.md, bright ? h.hi : h.b);
        }
      } else {
        bead(x, -10.8, 4.4, 4.5, h.dk, h.b, h.lt, -sign * 0.6);
        bead(x - 1.6, -12.5, 2.1, 1.1, h.lt, h.lt, h.hi, 1.1);
      }
      const ribbon = loop ? JADE : CORD;
      cord(x, -8, sign * 2, 11, ribbon.dk, 1.5);
      cord(x, -8, sign * 2, 10, ribbon.b, 1);
      bead(x + sign * 1.6, -8.5, 3.1, 1.8, ribbon.dk, ribbon.b, ribbon.hi, -sign * 1.5);
      bead(x + sign * 2 + sway * 0.7, 3, 1.4, 1.8, GOLD.dk, GOLD.b, GOLD.hi);
    }
  } else if (id === 'sage_topbun' || id === 'jade_hairpin') {
    const jade = id === 'jade_hairpin';
    const sign = side ? -side : north ? 1 : -1;
    const x = sign * (jade ? 11 : 9), y = jade ? -10.5 : -15.5;
    const pin = jade ? JADE : GOLD;
    cord(x, y, -sign * 13, 3, pin.dk, 2);
    cord(x, y-1, -sign * 13, 3, pin.hi, 1.5);
    if (jade) {
      cord(x, y, sign*2, 15, GOLD.b);
      bead(x + sign*2 + sway*0.7, y+15, 1.9, 3.1, JADE.dk, JADE.b, JADE.hi);
    }
    bead(x, y, 2.2, 2.5, pin.dk, pin.b, pin.hi);
    bead(x - sign*3.5, y+0.7, 1.5, 1.5, GOLD.dk, GOLD.b, GOLD.hi);
  } else if (id === 'scholar_cap') {
    const x = side ? side * 6.3 : 0;
    for (const k of [-1,1]) {
      cord(x, -8, k * (side ? 5 : 9.5), -4, P.robe.dk, 1.7);
      cord(x, -9, k * (side ? 5 : 9.5), -4, P.robe.lt);
    }
    if (!north) {
      bead(x,-8.5,2.5,2.7,GOLD.dk,GOLD.b,GOLD.hi);
      bead(x,-8.5,1.5,1.6,JADE.dk,JADE.b,JADE.hi);
    }
  } else if (id === 'herbal_kerchief') {
    const x = side ? -side * 10 : north ? 11 : -11, d = Math.sign(x);
    bead(x+d*1.5,-4,2.1,4.1,JADE.dk,SHOOT.b,SHOOT.hi,d*2.5);
    bead(x,-6,1.9,4.2,JADE.dk,JADE.b,JADE.hi,-d*1.9);
    bead(x,-3,2.2,2.2,CORD.dk,CORD.b,CORD.hi);
  } else if (id === 'dragon_circlet') {
    const x = side ? side * 7.4 : 0;
    if (!north) {
      for (const k of [-1,1]) bead(x+k*2.6,-6.5,1.85,3.4,GOLD.dk,GOLD.b,GOLD.hi,-k*2.3);
      bead(x,-5.4,2.8,3.5,GOLD.dk,GOLD.b,GOLD.hi);
      bead(x,-5.4,1.8,2.2,CORD.dk,CORD.b,CORD.hi);
    }
  } else if (id === 'long_flowing' || id === 'high_ponytail') {
    const pony = id === 'high_ponytail';
    for (const k of side ? [-side] : pony ? [north ? -1 : 1] : [-1,1]) {
      for (let j = 0; j < 17; j++) {
        const t = j / 16, y = (pony ? -12 : -2) + t * (pony ? 30 : 24);
        const x = k * ((side ? 11 : 12) + Math.sin(3.7*t) * (pony ? 4 : 2.3) + t*0.8) + sway*t*t;
        const width = 0.55 + (1-t) * (pony ? 3.8 : 2.15);
        bead(x,y,width,2.45,h.dk,k < 0 ? h.b : h.md,k < 0 ? h.lt : h.b,k*(0.8-t));
      }
      if (pony) {
        const x = k * (side ? 11 : 12);
        bead(x,-12,3.1,1.8,JADE.dk,JADE.b,JADE.hi,-k*1.1);
        bead(x+k*2,-13,1.4,1.4,GOLD.dk,GOLD.b,GOLD.hi);
      }
    }
  } else if (id === 'twin_tails' || id === 'frost_braids' || id === 'cyber_braid') {
    const wire = id === 'cyber_braid';
    if (wire && (!M || side === 1)) return;
    const tie = id === 'twin_tails' ? CORD : CERAMIC;
    for (const sign of side ? [-side] : wire ? [north ? -1 : 1] : [-1,1]) {
      const root = sign * (side ? 9 : 12.5);
      const xAt = t => root + sign * 1.8 * Math.sin(t*2.7) + sway*t*t;
      for (let j = 0; j < 7; j++) {
        const stroke = j % 2 ? -1 : 1;
        const x = xAt(j/7) + stroke * 0.65;
        bead(x, 3 + j*2.6, 2.8-j*0.15, 2.5,h.dk,h.b,h.lt,stroke*1.3);
      }
      bead(root,2.5,2.9,1.9,tie.dk,tie.b,tie.hi);
      bead(xAt(1),20,2.4,1.6,GOLD.dk,GOLD.b,GOLD.hi);
      bead(xAt(1),22.5,1.9,1.9,tie.dk,tie.b,tie.hi,sign*0.7);
    }
  } else if (id === 'peony_knot') {
    const x = leftBun + (side ? 0 : Math.sign(leftBun) * 1.8), y = -8;
    for (const offset of [-1.5, 1.5]) {
      cord(x + offset, y, 0, 12, '#dda757');
      bead(x + offset + sway * 0.7, y + 12, 1.4, 2.1, '#b13349', '#ec6582', '#ffdcba');
    }
    for (let i = 0; i < 5; i++) {
      const a = i * Math.PI * 0.4;
      bead(x + 3.2 * Math.sin(a), y - 3.1 * Math.cos(a), 2.6, 2.8, '#9e2341', '#df4469', '#ffadad');
    }
    bead(x, y, 2.3, 2.3, '#a74129', '#ffd870', '#fff5cb');
  } else if (id === 'pearl_fall') {
    for (const sign of side ? [1] : [-1, 1]) {
      const x = side ? -side * 3 : sign * 12;
      cord(x, -8, 0, 16, GOLD.b);
      for (let i = 0; i < 4; i++) {
        bead(x + sway * i * i / 16, -6 + 4 * i, 1.6, 1.7, '#5f82a5', '#a8efef', '#fffffa');
      }
      bead(x + sway * 0.7, 9, 1.7, 2.6, '#473c89', '#9a86fd', '#efe4ff');
    }
    if (!north) {
      const x = side ? side * 8 : 0;
      bead(x, -7.5, 2.6, 3.8, GOLD.dk, GOLD.b, GOLD.hi);
      bead(x, -7.3, 1.4, 2.5, '#493889', '#9f81f4', '#f5ebff');
    }
  } else if (id === 'reed_plumes') {
    const x = side ? -8 * side : (north ? 7 : -7);
    for (const [dx, dy] of [[-2, -10], [1, -12], [4, -10]]) {
      bead(x + dx, dy, 1.9, 5.8, '#478b93', '#9ececa', '#eefdf0', (x < 0 ? 2 : -2) - dx * 0.5);
    }
    bead(x, -6, 3, 2.3, GOLD.dk, GOLD.b, GOLD.hi);
    bead(x, -6, 1.7, 1.5, '#196b58', '#64d8a7', '#dbfff4');
  } else {
    const wrap = id === 'dyer_wrap';
    let x = side ? -13 * side : (north ? -7 : 7);
    let y = side ? -8 : (north ? -10 : -14);
    const palette = wrap ? ['#1d2252', '#3363a5', '#85ced7'] : ['#952542', '#e34254', '#ffae8b'];
    if (wrap) {
      y = -5.5;
      x = side ? -13 * side : (north ? 7 : -11);
      for (let i = -13 * scale; i <= 13 * scale; i++) {
        const shift = i / scale, dy = shift * shift / 70;
        const py = cy + (y - 3 + dy) * scale;
        for (let j = 0; j < 5 * scale; j++) {
          const pat = (Math.floor(shift) + Math.floor(j / scale) + 16) % 6;
          const color = j < scale || pat === 0 ? (shift > 5 ? palette[1] : palette[2])
            : (j >= 4 * scale || shift > 7 ? palette[0] : palette[1]);
          pixel(cx - side * 2 * scale + i, py + j, color);
        }
      }
    }
    const outward = x < 0 ? -1 : 1;
    for (const d of [1, -1]) {
      const length = d === 1 ? 17 : 12;
      const drift = outward * (d === 1 ? 6 : 3);
      cord(x, y, drift, length, palette[0], 2.5);
      cord(x, y, drift, length - 1, palette[1], 1.5);
      bead(x + d * 3.2, y - 1, 3.0, 3.0, ...palette, -d * 1.8);
    }
    bead(x, y, 1.8, 2.3, GOLD.dk, GOLD.b, GOLD.hi);
  }
}

// 肩背物件。正面压在衣袖和鬓发之后，背面由右肩带系在外衣上。
// 两个画幅在各自的原生像素网格重算曲面，斜背方向随身体转动，入光方向只认屏幕左上角。
const STRAP = ramp('#935036', '#24152a', '#ffdda0');
const CORD = ramp('#cb4240', '#481d34', '#ffd294');
const SHOOT = ramp('#68ad53', '#164444', '#ecfa97');
const SILK = ramp('#5463ac', '#231d49', '#b8e3fa');
const CREAM = ramp('#e1ce9a', '#704b34', '#fff8de');
const CERAMIC = ramp('#48a6ad', '#153758', '#eefff8');
const STEEL = ramp('#8695b0', '#152338', '#effdff');

function drawTradeKit(L, P, dir, kit, M = null) {
  if (!kit) return;
  const north = dir === 'north', side = dir === 'east' || dir === 'west';
  const sign = north || dir === 'west' ? 1 : -1;
  const scale = M ? 1 : 2.2;
  const width = M ? M.hwSh : P.bodySpec.shW;
  const reach = north ? 10 : side ? 14 : Math.min(18, width + 5.5);
  const arm = north ? 27 : side ? 35 : Math.min(42, 34 + width * 0.36);
  // 长发与尾巴占据外侧，壶把稍微抬起。特写中的摇柄留出齿尖的余量。
  const lift=kit==='kettle' ? (side?6:3) : 0;
  const gap=kit==='kettle' ? (M?2.8:side?3:0) : !M && kit==='crank' ? -3.5 : 0;
  const cx = M ? 31.5 + sign * (reach+gap) : PAX + sign * (arm+gap);
  const cy = (M ? Math.min(50, M.bodyTop + 3) : 91 + P.bodySpec.yOff) - lift * scale;
  const lean = -sign * (north ? 0.36 : side ? 0.14 : 0.24) + (M?.sway || 0) * 0.026;
  const stamp = (x, y, rx, ry, cloth, round = true, slant = 0) => {
    const h = ry * scale, w = rx * scale;
    const y0 = cy + y * scale, x0 = cx + (x + lean * y) * scale;
    for (let py = Math.ceil(y0 - h); py <= y0 + h; ++py) {
      const v = (py - y0) / h;
      const center = x0 + (lean + slant) * (py - y0);
      const half = round ? w * Math.sqrt(Math.max(0, 1 - v * v)) : w;
      for (let px = Math.ceil(center - half); px <= center + half; ++px) {
        const u = (px - center) / w;
        const shade = u * 0.6 + v * 0.7;
        let c = shade < -0.64 ? cloth.hi : shade < -0.26 ? cloth.lt : shade < 0.25 ? cloth.b : cloth.md;
        if (v > 0.62 || u > 0.68) c = cloth.dk;
        if (v > 0.84 || px - center > half - 0.64) c = cloth.xd;
        if (M) L.p(px, py, c, C_ACC);
        else L.p1(px, py, c, 1, T_ACC);
      }
    }
  };
  const band = (x, y, rx, ry, cloth) => stamp(x, y, rx, ry, cloth, false);
  const { bamboo } = P;
  if (north) {
    // 从对侧肩头斜挎到负重处，肩带不可横穿面部或垂鬓。
    const span = M ? 18 : 51;
    for (let i = 0; i <= span; i++) {
      const x = Math.round(cx - span + i), y = Math.round(cy + i * 0.48);
      for (let j = 0; j < scale * 3; j++) {
        const tag = L.t[x + (y + j) * (M ? 64 : 128)];
        if (!(M ? tag === C_ROBE || tag === C_SASH : tag === T_CLOTH || tag === T_COLLAR)) continue;
        const shade = !j ? STRAP.hi : j < scale * 2 ? STRAP.b : STRAP.xd;
        if (M) L.p(x, y + j, shade, C_ACC);
        else L.p1(x, y + j, shade, 1, T_ACC);
      }
    }
  }
  if (kit === 'herbs' || kit === 'grain' || kit === 'nectar') {
    if (kit === 'herbs') {
      for (const [x,y,dx] of [[-4,-4,0.58],[3,-5,-0.7],[0,-7,-0.1],[-2,-6,0.26],[4,-2,-1.15]]) {
        stamp(x, y, 2.1, 5.2, x > 0 ? JADE : SHOOT, true, dx);
      }
      stamp(-3, -5, 2.1, 1.9, CORD);
      stamp(0, -3.5, 1.9, 1.8, CORD);
    } else if (kit === 'grain') {
      for (const [x,dx] of [[-3,0.42],[3,-0.42],[0,0]]) {
        stamp(x, -2, 0.9, 5.4, SHOOT, false, dx);
        for (let k = 0; k < 5; k++) {
          stamp(x + dx * (-k * 1.6 - 2) + (k % 2 ? -1 : 1), -5 - k * 1.6, 1.6, 1.8, GOLD);
        }
      }
    } else {
      // 蜂巢上的蜡封，系着一朵白花。
      for (let k = 0; k < 4; k++) stamp(0, -7 + 2 * k, 3 + k, 2.1, GOLD);
      stamp(-2, -3, 2, 1.6, STRAP);
      for (const [x,y] of [[2,-10],[4,-8],[2,-6],[0,-8]]) stamp(x,y,1.8,1.8,CREAM);
      stamp(2,-8,1.5,1.5,CORD);
    }
    for (let k = 4; k >= 0; k--) {
      const r = 6.5 - k * 0.5;
      stamp(0, 2.5 + k * 2.4, r, 3.2, bamboo);
      for (let i = -1; i <= 1; i++) stamp(i * 3.2 + (k % 2), 2 + k * 2.4, 1.2, 1.1, GOLD);
    }
    band(0, 0, 6.5, 1.1, STRAP);
    band(0, 1.5, 6.2, 0.7, GOLD);
  } else if (kit === 'crank') {
    // 石小满背着从机床上卸下的齿轮手摇柄。轮齿、铆钉、衬套和握柄分层。
    band(0,4,1.8,10.5,STEEL);
    band(0,11,2.45,4,STRAP);
    for (const y of [7,13]) band(0,y,2.8,1.1,GOLD);
    const x=sign*.55,y=-5;
    for (let k=0;k<8;k++) {
      const a=k*Math.PI/4;
      band(x+7*Math.cos(a),y+7*Math.sin(a),k%4===0?1.9:1.45,k%4===2?1.9:1.45,GOLD);
    }
    stamp(x,y+.7,5.9,5.8,STRAP);
    stamp(x,y-.2,5.8,5.6,GOLD);
    stamp(x,y,3.6,3.6,SILK);
    stamp(x,y,2.35,2.3,STEEL);
    stamp(x,y,1.3,1.3,STRAP);
    for (const dx of [-3,3]) stamp(x+dx,y-3,.9,.9,CREAM);
  } else if (kit === 'kettle') {
    // 沉香随身的青釉吊壶。提梁挽朱绳，壶嘴朝外，避免挡住面部。
    for(let k=0;k<=16;k++) {
      const a=k*Math.PI/16;
      stamp(5.5*Math.cos(a),-1-10.6*Math.sin(a),1.15,1.5,k>5&&k<13?CORD:bamboo);
    }
    band(0,6,2.6,7.9,STRAP);
    band(0,11,3.8,1.6,GOLD);
    const dx=sign*(M?9:8);
    for(let k=0;k<=8;k++) {
      const t=k/8,w=2.1-.8*t;
      stamp(dx*(.55+.45*t),4-t*7.2,w,w,CERAMIC);
    }
    stamp(dx,-3.2,1.9,1.2,GOLD);
    stamp(0,3,6.4,6.85,CERAMIC);
    stamp(0,-1.3,5.1,1.65,bamboo);
    stamp(0,-2.5,4.6,1.55,CERAMIC);
    stamp(0,-4.3,1.7,1.35,GOLD);
    for (const x of [-4,4]) stamp(x,-.6,1.3,1.5,GOLD);
    stamp(-1,3,2.9,2.65,CREAM);
    stamp(-1,3,1.65,1.4,CORD);
    band(0,8,4.1,.9,GOLD);
  } else if (kit === 'hammer' || kit === 'pick' || kit === 'blade' || kit === 'oar') {
    band(0, 4, 1.9, 12.5, STRAP);
    band(0, 4, 2.1, 3.2, CORD);
    band(0, 6, 2.1, 0.9, GOLD);
    if (kit === 'oar') {
      stamp(0, -6, 4.1, 8.7, bamboo);
      band(0, -6, 1.0, 7.7, GOLD);
      band(0, -11, 3.5, 1.2, CERAMIC);
    } else if (kit === 'blade') {
      band(0, 8, 2.6, 8, SILK);
      band(0, -6, 1.8, 5.5, CERAMIC);
      for (let j = 0; j < 3; j++) band(0, -9 + j * 3, 2.1, 0.8, CREAM);
      stamp(0, -12, 2.6, 2.3, GOLD);
      stamp(0, 0, 6.6, 2.1, GOLD);
      stamp(0, 0, 2, 1.6, JADE);
    } else {
      if (kit === 'hammer') {
        band(0, -6, 6, 3.5, P.iron);
        for (const u of [-6,6]) band(u, -6, 1.5, 4.3, STEEL);
        band(0, -9, 5.5, 0.75, STEEL);
      } else {
        for (let j = -8; j <= 8; j++) stamp(j, -8 + j*j*0.08, 1.25, 2.8 - Math.abs(j)*0.18, STEEL);
      }
      band(0, -6.4, 2.1, 4.8, STRAP);
      stamp(0, -6.4, 1.4, 1.3, GOLD);
    }
  } else if (kit === 'bolts') {
    // 短弩矢装在有铜箍的硬匣中，箭尾只在盖外露出一截。
    for (const x of [-3.5,0,3.5]) {
      band(x,-2,1.45,5 - (x ? 2 : 0),STEEL);
      band(x,x ? -4 : -6,1.45,1.0,CERAMIC);
    }
    band(0,6,5,7,P.iron);
    band(0,-1,5.5,1.35,CERAMIC);
    band(0,8,5,1.3,CERAMIC);
    band(0,13,5,1.2,GOLD);
    stamp(0,4,2.6,2.6,GOLD);
  } else if (kit === 'quiver') {
    for (const [x,y,dx] of [[-3,-12,0.15],[3,-11,-0.2],[0,-15,0]]) {
      stamp(x, y/2, 0.84, 1-y/2, bamboo, false, dx);
      stamp(x+dx*y/2,y+2,1.9,3.5,CREAM,true,dx);
      stamp(x+dx*y/2,y+3,1.6,1.5,CORD,true,dx);
    }
    band(0, 7, 4.5, 7, STRAP);
    stamp(0,14,4.5,2.3,GOLD);
    band(0,0,5,1.5,GOLD);
    band(0,3,4.5,1.3,CORD);
  } else if (kit === 'bottle') {
    band(0,-7,2.2,3.5,bamboo);
    stamp(0,-4,3.9,3.8,CERAMIC);
    stamp(0,4,6.7,7.1,CERAMIC);
    band(0,-0.5,4.3,1.6,CORD);
    stamp(-3,0,1.8,2.3,GOLD);
    stamp(-4,4,1.3,3.3,CORD,true,-0.48);
    stamp(-2,3,1.7,1.4,CREAM);
  } else if (kit === 'lantern') {
    band(0, 4, 1.5, 13, STRAP);
    band(0,-6,4.5,1.4,STRAP);
    stamp(0,0,6,6.4,CORD);
    for (let i = -1; i <= 1; i++) stamp(i*3,0,1.6,5.1,GOLD);
    band(0,6,4.6,1.3,STRAP);
    stamp(0,-9,2,2,GOLD);
  } else if (kit === 'papers' || kit === 'cloth') {
    for (const [x,y,color] of [[-3,-7,kit==='papers'?CREAM:CORD],[2.5,-4,kit==='papers'?bamboo:SILK]]) {
      band(x,y+8,3.2,8,color);
      stamp(x,y,3.2,1.9,color);
      stamp(x,y,1.55,0.86,STRAP);
      band(x,y+5,3.3,1,kit==='papers'?CORD:GOLD);
    }
    band(0,9,6,5,kit==='papers'?SILK:CERAMIC);
    band(0,5,6.5,1.2,GOLD);
    stamp(0,7,1.8,2.3,CORD);
  } else if (kit === 'chest') {
    stamp(0,-3,5.2,4.1,CERAMIC);
    stamp(0,-7,2.6,2.3,GOLD);
    band(0,6,6.6,7,STRAP);
    band(0,0,7,1.4,bamboo);
    band(0,5,6.7,1.2,GOLD);
    for (const u of [-4,4]) band(u,6,1,7,SILK);
    stamp(0,5,2.6,2.6,GOLD);
    stamp(0,5,1.3,1.3,CERAMIC);
  }
}

// 浮点层合成后按实体部件归并孤点，保留眼部点阵和远景有序抖动。
const CHARACTER_FINISH = {
  profile: 'character', clusterEdges: true, partAO: false, rimLight: false, selOut: false, emissive: false,
};

function renderPortraitSurface128(ap, dir, details, pose = null) {
  const P = buildPortraitPack(ap);
  P.stage = details.stage;
  if (pose) Object.assign(P, pose);
  const d = normalizeDir(dir);
  const rnd = mulberry32(P.ap.seed ^ 0x3423c5a1);
  const B = new Layer(), C = new Layer(), F = new Layer();
  drawBg(B, P.bg, rnd);
  if (d !== 'north') drawTradeKit(C, P, d, details.kit);
  if (d === 'north') drawPortraitNorth128(C, F, P);
  else if (d === 'east' || d === 'west') drawPortraitSide34_128(C, F, P, d);
  else drawPortraitSouth64(C, F, P);
  if (d === 'north') drawTradeKit(C, P, d, details.kit);
  drawAgeMarks(C, P, d);
  drawHeadOrnament(C, P, d);
  finishChar(C, P.rim, 0.34);
  B.over(C);
  B.over(F);
  for (let py = 0; py < PS; py++) for (let px = 0; px < PS; px++) {
    const dist = Math.hypot((px - PAX) / 64, (py - PAX) / 64);
    if (dist > 0.95) {
      const shade = (px * 0.46 + py * 0.54) / PS;
      const q = Math.floor((dist - 0.95) * shade * 24 + bayer(px, py)) / 4;
      if (q > 0) B.p1(px, py, '#0a0608', Math.min(0.55, q * 0.35));
    }
  }
  const surface = createSurface(PS, PS);
  const out = surface.rgba;
  for (let i = 0; i < PS * PS; i++) {
    out[i * 4] = B.d[i * 4]; out[i * 4 + 1] = B.d[i * 4 + 1]; out[i * 4 + 2] = B.d[i * 4 + 2]; out[i * 4 + 3] = 255;
    const part = surface.part[i] = C.t[i] || (C.d[i * 4 + 3] >= 0.5 ? T_BACK : 0);
    if (part === 0) surface.mat[i] = MAT.DITHER;
    else if (part === T_EYE) surface.mat[i] = MAT.ORGANIC | MAT.STAMP_LOCK;
    else if (part === T_SKIN || part === T_NECK || part === T_HAIRF || part === T_HAIRB) surface.mat[i] = MAT.ORGANIC;
    else if (part === T_WEAPON) surface.mat[i] = MAT.METAL;
  }
  if (details.figure) paintCompanion(surface,details.figure,d,0);
  surface.finish(CHARACTER_FINISH);
  return surface;
}

const _portraitCache = new Map();
const _portraitUrlCache = new Map();
const MAX_PORTRAIT_CACHE = 640;

export function getCharacterPortraitCanvas(entity, opts = null) {
  if (typeof document === 'undefined') return null;
  const ap = ensureEntityAppearance(entity, opts);
  const dir = normalizeDir(opts?.dir || entity?.facingDir || 'south');
  const pose = dir === 'south' && opts?.animation ? {
    blink: opts.animation.blink >= 0.65,
    talk: Math.min(2, Math.max(0, opts.animation.talkPhase | 0)),
    mood: opts.animation.mood,
  } : null;
  const details = characterDetails(entity);
  const key = makeKey(ap, `p128_${dir}_${details.key}` + (pose ? `_${+pose.blink}_${pose.talk}_${pose.mood}` : ''));
  const hit = _portraitCache.get(key);
  if (hit) return hit;

  const c = document.createElement('canvas');
  c.width = PS; c.height = PS;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const { rgba } = renderPortraitSurface128(ap, dir, details, pose);
  ctx.putImageData(new ImageData(rgba, PS, PS), 0, 0);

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
  const dir = normalizeDir(opts?.dir || entity?.facingDir || 'south');
  const key = makeKey(ap, `p128_${dir}_${characterDetails(entity).key}`);
  const hit = _portraitUrlCache.get(key);
  if (hit) return hit;
  const c = getCharacterPortraitCanvas(entity, { dir });
  if (!c) return '';
  const url = c.toDataURL('image/png');
  _portraitUrlCache.set(key, url);
  return url;
}

// =========================================================================
// PART B：64×80 原生 2× 高密像素 3/4 俯视宋韵 Q 版小人引擎（drawW=32, drawH=40, hdScale=2）
// 严格遵循现代高 craft 2D 俯视 RPG 像素画法则（无降采样发糊、无方砖矩形身体、无 1px 鱼刺斜线）：
//   · 3/4 俯视球体头冠：顶部蓬松秀发占头部 50%+ 体积并带弧形天使高光团簇，大眼低位居中、圆润软颊小下巴（零生硬横杠嘴）
//   · 手绘 6×6 / 4×6 像素萌眸点阵（全 16 种神态逐像素精修）+ 14 种眉形 + 9 种渐尖曲线刘海与垂鬓
//   · 溜肩收腰 A 字弧摆宋韵汉服 + 曲线垂落水袖（自带内部分部折痕压暗）+ 灵动微露圆润靴尖
//   · 连贯有机像素团簇雕琢八大灵裔（青鸾连片耳翼/S 形蓬松狐尾/流云披帛/暗金半面甲/北境雪狼裘/八卦灵炉）与 32 发冠 20 服饰
//   · 色相偏移选色外描边（Hue-Shifted Sel-Out）+ 四帧惯性行走循环（0站立 / 1左步 / 2过渡 / 3右步，含 1px 弹跳与衣袂发尾滞后）
// =========================================================================

const C_BACK = 1, C_HAIRB = 2, C_BOOT = 3, C_SKIRT = 4, C_ROBE = 5, C_COLLAR = 6,
  C_SASH = 7, C_SLEEVE = 8, C_HAND = 9, C_NECK = 10, C_SKIN = 11, C_EYE = 12,
  C_HAIRF = 13, C_HAT = 14, C_ACC = 15, C_WEAPON = 16;

class ChibiCanvas64 {
  constructor(w = MAP_SPRITE_W, h = MAP_SPRITE_H) {
    this.w = w; this.h = h;
    this.surface = createSurface(w, h);
    this.d = this.surface.rgba;
    this.t = this.surface.part;
  }
  p(x, y, c, tag = 0, a = 1) {
    x = Math.round(x); y = Math.round(y);
    if (!c || a <= 0 || x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    if (this.leanRows) {
      x+=this.leanRows[y];
      if (x<0 || x>=this.w) return;
    }
    const [r, g, b] = rgb(c);
    const idx = y * this.w + x, i = idx * 4;
    if (a >= 0.999 || this.d[i + 3] === 0) {
      this.d[i] = r; this.d[i + 1] = g; this.d[i + 2] = b; this.d[i + 3] = Math.round(Math.min(1, a) * 255);
    } else {
      const oa = this.d[i + 3] / 255, na = a + oa * (1 - a);
      this.d[i]     = Math.round((r * a + this.d[i]     * oa * (1 - a)) / na);
      this.d[i + 1] = Math.round((g * a + this.d[i + 1] * oa * (1 - a)) / na);
      this.d[i + 2] = Math.round((b * a + this.d[i + 2] * oa * (1 - a)) / na);
      this.d[i + 3] = Math.round(na * 255);
    }
    if (tag) this.t[idx] = tag;
  }
  s(x, y, c, tag = 0, a = 1) {
    const rx = Math.round(x);
    this.p(rx, y, c, tag, a);
    this.p(this.w - 1 - rx, y, c, tag, a);
  }
  rect(x, y, w, h, c, tag = 0, a = 1) {
    const x0 = Math.round(x), y0 = Math.round(y), rw = Math.round(w), rh = Math.round(h);
    for (let j = 0; j < rh; j++) for (let i = 0; i < rw; i++) this.p(x0 + i, y0 + j, c, tag, a);
  }
  line(x0, y0, x1, y1, c, tag = 0, thick = 1, a = 1) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const dx = Math.abs(x1 - x0), dy = -Math.abs(y1 - y0), sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
    let err = dx + dy;
    for (let n = 0; n < 256; n++) {
      this.p(x0, y0, c, tag, a);
      if (thick >= 2) { this.p(x0 + 1, y0, c, tag, a); this.p(x0, y0 + 1, c, tag, a); }
      if (x0 === x1 && y0 === y1) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; x0 += sx; }
      if (e2 <= dx) { err += dx; y0 += sy; }
    }
  }
  ell(cx, cy, rx, ry, colOrFn, tag = 0, a = 1) {
    const y0 = Math.max(0, Math.floor(cy - ry)), y1 = Math.min(this.h - 1, Math.ceil(cy + ry));
    const x0 = Math.max(0, Math.floor(cx - rx)), x1 = Math.min(this.w - 1, Math.ceil(cx + rx));
    for (let y = y0; y <= y1; y++) {
      const v = (y - cy) / ry;
      if (v * v > 1) continue;
      for (let x = x0; x <= x1; x++) {
        const u = (x - cx) / rx;
        if (u * u + v * v > 1) continue;
        const c = typeof colOrFn === 'function' ? colOrFn(x, y, u, v) : colOrFn;
        if (c) this.p(x, y, c, tag, a);
      }
    }
  }
  // 连续曲线羽翼/衣袖/发束像素团簇绘制器（沿着贝塞尔样条按可变宽度平滑铺设有机像素团，杜绝 1px 折线鱼刺！）
  curveCluster(pts, rFn, colFn, tag = 0) {
    const dense = samplePolyline(pts, 0.7);
    const n = dense.length;
    for (let i = 0; i < n; i++) {
      const k = n > 1 ? i / (n - 1) : 0;
      const [cx, cy] = dense[i];
      const rad = typeof rFn === 'function' ? rFn(k, i) : rFn;
      const rx = Array.isArray(rad) ? rad[0] : rad;
      const ry = Array.isArray(rad) ? rad[1] : rad * 0.92;
      if (rx <= 0.25 || ry <= 0.25) continue;
      this.ell(cx, cy, rx, ry, (x, y, u, v) => colFn(x, y, u, v, k, i), tag);
    }
  }
  tagAt(x, y) {
    x = Math.round(x); y = Math.round(y);
    if (this.leanRows) x+=this.leanRows[y]||0;
    return (x < 0 || y < 0 || x >= this.w || y >= this.h) ? 0 : this.t[y * this.w + x];
  }

}

// ── 6×6 像素艺术手绘 Q 版萌眸点阵（全 16 种神态逐像素精雕，高光恒定左上！） ──
// 符号：L 深睫毛 / l 柔边睫毛 / w 眼白 / s 眼白微影 / D 虹膜上暗 / I 虹膜主色 / g 虹膜下亮弧 / P 瞳仁 / H 纯白星芒 / h 副星芒 / G 灵瞳金 / C 灵瞳青
const CHIBI_EYES_S = {
  lotus:   ['.lll..', 'LLLLLl', 'wDHIIw', 'sDPPis', '.iggg.', '..ll..'],
  lynx:    ['L.....', '.LLLL.', '.wHPIl', '.sIPIw', '..gPgl', '...ll.'],
  wry:     ['......', '....ll', 'LLLLLL', '.sHPPs', '..iggl', '...ll.'],
  starlit: ['.LLLL.', 'LDDDDL', 'wHGGGw', 'wIGPGw', 'sIGGGs', '.liil.'],
  star: [
    '.LLLL.',
    'LwDDIL',
    'wHHPDI',
    'wDIIPI',
    '.sggis',
    '..ll..',
  ],
  starFem: [
    'lLLLL.',
    'LwDDIL',
    'wHHPDI',
    'wDIIPI',
    '.sggis',
    '..ll..',
  ],
  phoenix: [
    'LL....',
    '.LLLLL',
    'wHHPDL',
    'wDIIPI',
    '..sggi',
    '......',
  ],
  martial: [
    'LLLLLL',
    '.wDDDL',
    '.wHPPI',
    '.sDIIi',
    '..llll',
    '......',
  ],
  gentle: [
    '..LLL.',
    'lLLDDL',
    'wHHPDI',
    'wDIIPI',
    'lsggil',
    '..ll..',
  ],
  innocent: [
    '.LLLL.',
    'LLDDDL',
    'wHHPDI',
    'wHHPPI',
    'sDggih',
    '.sggs.',
  ],
  fierce: [
    'LLLLL.',
    'wwDDww',
    'wwHPww',
    'ssDIss',
    '..ll..',
    '......',
  ],
  calm: [
    '......',
    'lLLLLl',
    '.wHPDI',
    '.sggis',
    '..ll..',
    '......',
  ],
  spirit: [
    '.LLLL.',
    'LwDGIL',
    'wHHPCI',
    'wDIIPG',
    '.sCCis',
    '..ll..',
  ],
  zen: [
    '......',
    '......',
    'lLLLLl',
    '.llll.',
    '......',
    '......',
  ],
  crescent: [
    '......',
    '..LL..',
    '.LLlL.',
    'Ll..lL',
    '......',
    '......',
  ],
  deep: [
    '.LLLL.',
    'LwDDDL',
    'wDDPDD',
    'wDIPPI',
    '.sgHis',
    '..ll..',
  ],
};

// 侧面 4×6 像素萌眸点阵（朝右）
const CHIBI_EYE_E = {
  normal: [
    'LLLL',
    'wDIL',
    'wHPI',
    'sDPI',
    '.ggi',
    '..ll',
  ],
  calm: [
    '....',
    'LLLL',
    'wHPI',
    '.ggi',
    '....',
    '....',
  ],
  zen: [
    '....',
    '....',
    'LLLL',
    '.lll',
    '....',
    '....',
  ],
  crescent: [
    '....',
    '.LL.',
    'L..L',
    '....',
    '....',
    '....',
  ],
};

function makeChibiEyePal(irisHex, lashHex, skinHex) {
  const R = ramp(irisHex, '#120a24', '#fff8ec');
  return {
    L: lashHex,
    l: mix(lashHex, skinHex, 0.52),
    w: '#fcfaf8',
    s: '#ddd2df',
    D: R.dk,
    I: R.b,
    i: R.lt,
    g: R.hi,
    P: mix(irisHex, '#06040e', 0.78),
    H: '#ffffff',
    h: mix(R.hi, '#ffffff', 0.55),
    G: '#fff2a6',
    C: '#6ef8f0',
  };
}

function getChibi64Metrics(P, wf) {
  const bid = P.bodySpec?.id || 'balanced';
  const isKunlun = P.lin === 'juxiong';
  const isFem = P.isFem;
  const specMap = {
    stocky:       { yOff:  5, hwSh: 13.0, hwWaist: 13.6, hwHem: 15.8, slR: 3.8, slLen: 10.5, pace: 0.78 },
    willowy:      { yOff: -4, hwSh:  7.6, hwWaist:  5.4, hwHem:  9.5, slR: 1.9, slLen: 15.5, pace: 1.19 },
    strongback:   { yOff: -2, hwSh: 15.2, hwWaist:  7.0, hwHem: 10.8, slR: 3.5, slLen: 14.5, pace: 1.15, athleticWrap: true },
    slim:         { yOff: -1, hwSh:  8.5, hwWaist:  6.6, hwHem: 11.3, slR: 2.3, slLen: 13.5, pace: 1.02 },
    balanced:     { yOff:  0, hwSh: 10.0, hwWaist:  8.0, hwHem: 12.4, slR: 2.6, slLen: 12.5, pace: 1.00 },
    burly:        { yOff:  0, hwSh: 12.8, hwWaist: 10.5, hwHem: 13.8, slR: 3.2, slLen: 13.5, pace: 0.95 },
    petite:       { yOff:  7, hwSh:  7.6, hwWaist:  5.8, hwHem:  9.6, slR: 2.0, slLen: 10.0, pace: 0.83 },
    grand_robe:   { yOff:  1, hwSh: 10.4, hwWaist:  8.8, hwHem: 18.0, slR: 5.0, slLen: 15.5, pace: 0.88, grandSleeve: true },
    agile_beast:  { yOff:  2, hwSh: 10.7, hwWaist:  7.0, hwHem: 10.4, slR: 2.5, slLen: 11.5, pace: 1.24, athleticWrap: true },
    giant_ursine: { yOff: -4, hwSh: 15.5, hwWaist: 12.7, hwHem: 16.5, slR: 4.0, slLen: 15.0, pace: 1.10 },
    mech_chassis: { yOff: -1, hwSh: 11.8, hwWaist:  8.4, hwHem: 12.8, slR: 2.8, slLen: 13.0, pace: 0.97, mechJoints: true },
  };
  const m = { ...(specMap[bid] || specMap.balanced) };
  if (isKunlun) {
    m.hwSh = Math.max(m.hwSh, 11.6);
    m.hwWaist = Math.max(m.hwWaist, 9.4);
  }
  if (isFem && !isKunlun && (P.bodySpec?.wide || 0) <= 0) {
    m.hwSh -= 0.5;
    m.hwWaist -= 0.7;
  }

  if (P.stage < 0 || P.stage > 1) {
    m.yOff += P.stage === 3 ? 2 : 1;
    if (P.stage < 0) m.hwSh -= 0.7;
    else m.pace *= P.stage === 3 ? 0.74 : 0.86;
  }
  // 4 帧行走物理：0 站立 / 1 左步(+1px轻弹) / 2 过渡 / 3 右步(+1px轻弹)
  const w4 = wf & 3;
  const bob = (w4 === 1 || w4 === 3) ? -1 : 0;
  const sway = (w4 === 1 ? 1.8 : (w4 === 3 ? -1.8 : (w4 === 2 ? 0.5 : 0))) * m.pace;

  const fid = P.faceDef?.id || 'oval';
  const fMap = {
    oval:    { rx: 11.0, ry:  9.5, cheek: 0.70, jawPow: 1.75, nose: 1.5 },
    square:  { rx: 11.8, ry:  9.5, cheek: 0.94, jawPow: 3.45, nose: 1.8 },
    sharp:   { rx: 10.7, ry: 10.6, cheek: 0.52, jawPow: 1.12, nose: 2.5 },
    round:   { rx: 12.7, ry:  8.6, cheek: 0.95, jawPow: 2.20, nose: 1.0, flare: 0.64 },
    gaunt:   { rx:  9.8, ry: 10.8, cheek: 0.42, jawPow: 1.65, nose: 2.8, gaunt: true },
    broad:   { rx: 13.2, ry:  9.8, cheek: 0.97, jawPow: 3.80, nose: 1.6 },
    heart:   { rx: 12.0, ry:  8.8, cheek: 0.58, jawPow: 1.18, nose: 1.3 },
    long:    { rx: 10.0, ry: 12.0, cheek: 0.71, jawPow: 2.50, nose: 2.2 },
    pear:    { rx: 11.5, ry:  9.6, cheek: 1.15, jawPow: 2.90, nose: 1.3, flare: 1.25 },
    diamond: { rx: 11.8, ry: 10.5, cheek: 0.44, jawPow: 1.20, nose: 2.1, flare: 0.8 },
  };
  const face = fMap[fid] || fMap.oval;
  if (P.stage < 0) {
    face.ry -= 0.3;
    face.cheek += 0.12;
  }

  // 高冠、龙角和斗笠在迈步抬头时也保留画布余量。
  const headY = Math.max(23.5, 27.5 + m.yOff + bob);
  const chinY = Math.round(headY + face.ry + 5.2);
  const bodyTop = chinY + 1;
  const waistY = Math.min(60, bodyTop + (m.yOff < -1 ? 12 : 10));
  m.slLen = Math.min(m.slLen, (m.grandSleeve ? 59.5 : 62) - bodyTop);
  const hemY = (m.grandSleeve ? 70 : m.athleticWrap ? 67 : 69) + bob;
  const bootY = 73;

  const metrics={...m,w4,bob,sway,face,headY,chinY,bodyTop,waistY,hemY,bootY};
  return P.duty ? dutyMetrics(metrics,P.duty,P.dutyFrame) : metrics;
}

// ── 64×80 连贯像素团簇：太虚羽裔青鸾耳翼（零 1px 锯齿鱼刺！） ──
function drawChibiLingyuWings64(B, P, M, dir) {
  const { feather } = P;
  const tip = '#f6fffd';
  const y0 = M.headY + 1.5;
  const sway = M.sway * 0.4;
  const CX = 31.5;
  if (dir === 'east' || dir === 'west') {
    const s = dir === 'east' ? 1 : -1;
    const xOf = dx => CX + s * dx;
    // 远侧羽尖从发顶后上方顺势微露（顺向后掠，绝不向前戳出额头！）
    B.curveCluster(
      [[xOf(0.8), y0 - 5.2], [xOf(-4.2), y0 - 8.4], [xOf(-8.6), y0 - 11.2 + sway * 0.5]],
      k => [1.8 * (1 - k * 0.52) + 0.45, 1.5 * (1 - k * 0.5) + 0.4],
      (x, y, u, v, k) => (k > 0.7 ? tip : (v < -0.2 ? feather.lt : feather.md)),
      C_BACK
    );
    // 近侧两层叠合青鸾耳翼：自耳后居中位 (dx=-2.4) 优雅向后上方舒展！
    B.curveCluster(
      [[xOf(-2.6), y0 + 0.6], [xOf(-10.2), y0 - 2.6], [xOf(-17.8), y0 - 6.8 + sway]],
      k => [2.4 * (1 - k * 0.56) + 0.6, 2.0 * (1 - k * 0.54) + 0.5],
      (x, y, u, v, k) => (k > 0.72 ? tip : (v < -0.25 ? feather.hi : (v > 0.35 ? feather.dk : feather.b))),
      C_ACC
    );
    B.curveCluster(
      [[xOf(-2.8), y0 + 2.8], [xOf(-10.4), y0 + 1.4], [xOf(-16.2), y0 - 1.2 + sway]],
      k => [2.0 * (1 - k * 0.54) + 0.5, 1.65 * (1 - k * 0.5) + 0.4],
      (x, y, u, v, k) => (k > 0.74 ? tip : (v < -0.2 ? feather.lt : (v > 0.35 ? feather.dk : feather.md))),
      C_ACC
    );
    B.ell(xOf(-2.2), y0 + 1.4, 1.8, 2.2, (x, y, u, v) => (u + v < -0.2 ? GOLD.hi : GOLD.b), C_ACC);
    B.p(xOf(-1.8), y0 + 1.4, '#98fff4', C_ACC);
    return;
  }
  for (const side of [-1, 1]) {
    const bx = CX + side * 12.2;
    // 主羽翼团簇（柔弧微扬）
    B.curveCluster(
      [[bx, y0], [bx + side * 4.5, y0 - 2.4], [bx + side * 8.2, y0 - 6.2 + sway]],
      k => [2.5 * (1 - k * 0.58) + 0.6, 2.2 * (1 - k * 0.56) + 0.5],
      (x, y, u, v, k) => (k > 0.72 ? tip : (v < -0.25 ? feather.hi : (v > 0.35 ? feather.dk : feather.b))),
      C_ACC
    );
    // 贴合副羽团簇（无缝叠压主翼下方，形成饱满仙羽轮廓）
    B.curveCluster(
      [[bx, y0 + 2.4], [bx + side * 4.6, y0 + 1.4], [bx + side * 7.6, y0 - 0.8 + sway]],
      k => [2.5 * (1 - k * 0.48) + 0.5, 2.05 * (1 - k * 0.50) + 0.5],
      (x, y, u, v, k) => (k > 0.74 ? tip : (v < -0.2 ? feather.lt : (v > 0.35 ? feather.dk : feather.md))),
      C_ACC
    );
    B.ell(bx - side * 0.3, y0 + 1.0, 1.8, 2.2, (x, y, u, v) => (u + v < -0.2 ? GOLD.hi : GOLD.b), C_ACC);
    B.p(bx, y0 + 1, '#98fff4', C_ACC);
  }
}

// ── 64×80 流云仙帛（平滑 S 形宽飘带，随步态滞后飘动！） ──
function drawChibiSilkRibbon64(B, P, M, dir) {
  const { bodyTop, sway } = M;
  const trailingEnd = Math.min(66, bodyTop + 20);
  const hi = '#f0fffd', mid = '#7ef2e2', dk = '#30a4a2';
  const CX = 31.5;
  if (dir === 'east' || dir === 'west') {
    const s = dir === 'east' ? 1 : -1;
    const xOf = dx => CX + s * dx;
    B.curveCluster(
      [[xOf(5.5), bodyTop + 5], [xOf(-4), bodyTop - 1], [xOf(-15), bodyTop + 3], [xOf(-19) - s * sway * 0.7, bodyTop + 12], [xOf(-17) - s * sway, trailingEnd]],
      k => [2.5 - k * 0.7, 2.45 - k * 0.7],
      (x, y, u, v) => (v < -0.2 ? hi : (v > 0.35 ? dk : mid)),
      C_BACK
    );
    return;
  }
  // 过肩月牙主弧
  B.curveCluster(
    [[11, bodyTop + 5], [19, bodyTop - 2], [CX, bodyTop - 4], [44, bodyTop - 2], [52, bodyTop + 5]],
    [2.0, 1.9],
    (x, y, u, v) => (v < -0.25 ? hi : (v > 0.35 ? dk : mid)),
    C_BACK
  );
  // 两侧滞后飘落衣带
  for (const side of [-1, 1]) {
    B.curveCluster(
      [[CX + side * 20.5, bodyTop + 5], [CX + side * 22.5 + sway * 0.5, bodyTop + 12], [CX + side * 19.8 + sway, trailingEnd - 1]],
      k => [2.05 - k * 0.65, 2.0 - k * 0.65],
      (x, y, u, v) => (u * side < 0 ? hi : (v > 0.3 ? dk : mid)),
      C_BACK
    );
  }
}

// ── 64×80 蓬松 S 曲线山海灵尾（狐/虎/龙） ──
function drawChibiTail64(B, P, M, dir) {
  const { lin, foxFur, tigerFur, horn } = P;
  if (lin !== 'fox_yaoxiu' && lin !== 'tiger_yaoxiu' && lin !== 'dragon_born') return;
  const wy = M.waistY + 4;
  const sw = M.sway * 1.1;
  const CX = 31.5;
  let pts;
  if (dir === 'east' || dir === 'west') {
    const s = dir === 'east' ? 1 : -1;
    const xOf = dx => CX + s * dx;
    pts = [[xOf(-6), wy + 1], [xOf(-13), wy], [xOf(-18) + sw * 0.5, wy - 4], [xOf(-20) + sw, wy - 10], [xOf(-17) + sw, wy - 14]];
  } else if (dir === 'north') {
    pts = [[31.5, wy + 2], [25, wy + 1], [20 - sw * 0.5, wy - 3], [18 - sw, wy - 9], [21 - sw, wy - 13]];
  } else {
    pts = [[38, wy + 1], [44, wy], [49 + sw * 0.5, wy - 4], [51 + sw, wy - 10], [48 + sw, wy - 14]];
  }

  const tag = dir === 'north' ? C_ACC : C_BACK;
  if (lin === 'fox_yaoxiu') {
    const tip = mix(foxFur.hi, '#fffaf2', 0.78), tipMd = mix(foxFur.lt, '#f2e0ca', 0.55);
    B.curveCluster(pts, k => 3.2 + Math.sin(k * Math.PI) * 2.5 - k * 0.6, (x, y, u, v, k) => {
      if (k > 0.68) return (u + v < 0.2) ? tip : tipMd;
      if (u + v < -0.35) return foxFur.hi;
      if (u + v > 0.5) return foxFur.dk;
      return foxFur.b;
    }, tag);
  } else if (lin === 'tiger_yaoxiu') {
    const st = darken(tigerFur.xd, 0.45);
    B.curveCluster(pts, k => 2.5 - k * 0.5, (x, y, u, v, k) => {
      if (Math.floor(k * 7) % 2 === 1 && k > 0.1 && k < 0.9) return st;
      return u + v < -0.3 ? tigerFur.lt : (u + v > 0.45 ? tigerFur.dk : tigerFur.b);
    }, tag);
  } else if (lin === 'dragon_born') {
    B.curveCluster(pts, k => 2.7 - k * 0.8, (x, y, u, v, k, i) => {
      if (v < -0.5 && i % 3 === 0) return GOLD.hi;
      return u + v < -0.3 ? horn.lt : (u + v > 0.45 ? horn.dk : horn.b);
    }, tag);
  }
}

// ── 64×80 曲线垂落宋韵广袖与圆润小手（自带分部标签 C_SLEEVE，自动生成内折痕！） ──
function drawChibiSleeveSouth64(B, P, M, side, isBack = false) {
  if (P.duty) return;
  const { robe, trim, inner, bronze, iron, lin, outDef, sk, porcelain } = P;
  const { bodyTop, hwSh, slR, slLen, w4, grandSleeve, athleticWrap, mechJoints } = M;
  const CX = 31.5;
  const isJiou = lin === 'jiou';
  const faceSk = isJiou ? porcelain : sk;
  const handPal = isJiou ? bronze : (outDef.armor ? iron : faceSk);

  const swingY = M.pace * (w4 === 1 ? (side < 0 ? -2.4 : 2.4) : (w4 === 3 ? (side < 0 ? 2.4 : -2.4) : 0));
  const swingX = (w4 === 1 ? side * 0.9 : (w4 === 3 ? -side * 0.9 : 0));
  const x0 = CX + side * (hwSh - 0.6);
  const y0 = bodyTop + 2.4;
  const xMid = CX + side * (hwSh + (grandSleeve ? 3.2 : 2.1) + swingX * 0.5);
  const yMid = y0 + slLen * 0.55 + swingY * 0.5;
  const x1 = CX + side * (hwSh + (grandSleeve ? 4.4 : 2.6) + swingX);
  const y1 = y0 + slLen + swingY;

  B.curveCluster(
    [[x0, y0], [xMid, yMid], [x1, y1]],
    k => {
      let r = slR * (0.90 + 0.12 * Math.sin(k * Math.PI));
      if (grandSleeve && k > 0.35) r += (k - 0.35) * 2.2;
      else if (athleticWrap && k > 0.55) r *= (1 - (k - 0.55) * 0.28);
      return [r, Math.max(1.8, r * 0.92)];
    },
    (x, y, u, v, k) => {
      if (k > 0.84) return k > 0.93 ? inner.b : (u * side < 0 ? trim.hi : trim.b);
      if (athleticWrap && k > 0.58 && k <= 0.84) return (Math.floor(k * 16) % 2 === 0) ? trim.hi : robe.dk;
      if (k < 0.22 && v < -0.1) return robe.hi;
      if (side < 0) return u < -0.25 ? (isBack ? robe.b : robe.lt) : (u > 0.4 ? robe.md : robe.b);
      return u > 0.35 ? robe.dk : (u < -0.25 ? robe.b : robe.md);
    },
    C_SLEEVE
  );

  // 广袖下垂圆润袖兜暗口 + 机甲肩甲球
  if (grandSleeve) {
    B.ell(x1 + side * 0.4, y1 + 0.5, slR * 0.65, 1.2, robe.xd, C_SLEEVE);
  }
  if (mechJoints || isJiou) {
    B.ell(x0, y0 + 0.4, 2.8, 2.3, (x, y, u, v) => (v < -0.25 ? bronze.hi : (v > 0.4 ? bronze.dk : bronze.b)), C_ACC);
    B.p(x0, y0, '#6ef8ec', C_ACC);
  }
  // 圆润可爱小手（3×3）
  const hx = x1 - side * (grandSleeve ? 0.8 : 0.2);
  const hy = y1 + (grandSleeve ? 1.0 : 1.6);
  B.ell(hx, hy, 1.8, 1.7, (x, y, u, v) => (u + v < -0.2 ? handPal.hi : (u > 0.35 ? handPal.md : handPal.b)), C_HAND);
}

function drawChibiSleeveSide34_64(B, P, M, dir, isFarArm = false) {
  if (P.duty) return;
  const { robe, trim, inner, bronze, iron, lin, outDef, sk, porcelain } = P;
  const { bodyTop, slR, slLen, w4, grandSleeve, athleticWrap, mechJoints } = M;
  const CX = 31.5;
  const s = dir === 'east' ? 1 : -1;
  const xOf = dx => CX + s * dx;
  const isJiou = lin === 'jiou';
  const faceSk = isJiou ? porcelain : sk;
  const handPal = isJiou ? bronze : (outDef.armor ? iron : faceSk);
  // 侧面双臂清晰前后层次：近臂居中于侧肩 (dx=-1.2) 垂落并大幅摆动，远臂自胸前缘 (dx=+5.2) 清晰前探
  const swing = M.pace * (isFarArm
    ? (w4 === 1 ? 3.8 : (w4 === 3 ? -2.6 : 0.8))
    : (w4 === 1 ? -4.2 : (w4 === 3 ? 4.4 : 0)));
  const dx0 = isFarArm ? 5.2 : -1.2;
  const y0 = bodyTop + (isFarArm ? 2.2 : 2.5);
  const dx1 = dx0 + swing + (isFarArm ? 2.2 : 2.2);
  const y1 = y0 + slLen - (isFarArm ? 1.4 : 0) - Math.abs(swing) * 0.16;
  const tag = isFarArm ? C_BACK : C_SLEEVE;

  B.curveCluster(
    [[xOf(dx0), y0], [xOf((dx0 + dx1) * 0.5 - (isFarArm ? 0 : 0.9)), (y0 + y1) * 0.5 + 0.4], [xOf(dx1), y1]],
    k => {
      let r = (isFarArm ? slR * 0.82 : slR * 1.04) * (0.94 + (grandSleeve && k > 0.32 ? (k - 0.32) * 0.6 : 0));
      return [r, Math.max(1.8, r * 0.94)];
    },
    (x, y, u, v, k) => {
      if (k > 0.83) return k > 0.93 ? inner.b : (u * s > 0 ? trim.hi : trim.b);
      if (isFarArm) return robe.dk;
      if (athleticWrap && k > 0.58 && k <= 0.83) return (Math.floor(k * 16) % 2 === 0) ? trim.hi : robe.dk;
      if (k < 0.24 && v < -0.05) return robe.hi;
      if (u * s > 0.22) return robe.lt;
      if (u * s < -0.35) return robe.dk;
      return robe.b;
    },
    tag
  );
  if (!isFarArm && grandSleeve) {
    B.ell(xOf(dx1 - 0.5), y1 + 0.6, slR * 0.62, 1.2, robe.xd, C_SLEEVE);
  }
  if (!isFarArm && (mechJoints || isJiou)) {
    B.ell(xOf(dx0), y0 + 0.4, 2.8, 2.3, (x, y, u, v) => (v < -0.25 ? bronze.hi : bronze.b), C_ACC);
    B.p(xOf(dx0), y0, '#6ef8ec', C_ACC);
  }
  B.ell(xOf(dx1 + 0.8), y1 + 1.3, 1.85, 1.65, (x, y, u, v) => (isFarArm ? handPal.md : (u + v < -0.2 ? handPal.hi : handPal.b)), isFarArm ? C_BACK : C_HAND);
}

// ── 64×80 微露圆润小靴尖（藏于汉服弧形下摆之下，绝非呆板大砖块！） ──
function drawChibiBoots64(B, P, M, dir) {
  const { robe } = P;
  const { bootY, w4 } = M;
  const CX = 31.5;
  const bootPal = ramp(mix(robe.dk, '#252e40', 0.72), '#080b14', '#94a6c4');
  // 短打、收腰衣装抬足时，靴筒从裙下连到鞋面。前后脚在侧视时有独立重心。
  const shin = (foot, y, far) => {
    const top = M.hemY - 3, bottom = Math.round(y);
    for (let py = top; py <= bottom; ++py) {
      const dx = (bottom - py) / (bottom - top) * (CX - foot) * 0.28;
      const x = Math.round(foot + dx);
      B.rect(x-2, py, 5, 1, far ? bootPal.dk : bootPal.md, C_BOOT);
      if (!far) B.rect(x-2, py, 2, 1, py === bottom - 2 ? bootPal.lt : bootPal.b, C_BOOT);
    }
  };
  if (dir === 'east' || dir === 'west') {
    const s = dir === 'east' ? 1 : -1;
    const xOf = dx => CX + s * dx;
    // 侧面双脚清晰错位与大步迈进（朝前靴尖高光点亮朝向感！）
    const farDx = M.pace * (w4 === 1 ? 5.6 : (w4 === 3 ? -4.0 : 3.6));
    const nearDx = M.pace * (w4 === 1 ? -4.6 : (w4 === 3 ? 5.2 : -2.2));
    const farY = bootY - 2.2 - (w4 === 1 ? 1.4 : 0);
    const nearY = bootY - 1.4 - (w4 === 3 ? 1.5 : 0);
    shin(xOf(farDx), farY, true);
    B.ell(xOf(farDx), farY, 3.3, 2.0, (x, y, u, v) => (v > 0.45 ? '#0c101a' : bootPal.dk), C_BOOT);
    shin(xOf(nearDx), nearY, false);
    B.ell(xOf(nearDx), nearY, 3.6, 2.2, (x, y, u, v) => (v > 0.45 ? '#0c101a' : (u * s > 0.2 && v < 0.15 ? bootPal.hi : (u * s < -0.35 ? bootPal.dk : bootPal.b))), C_BOOT);
    return;
  }
  const dyL = w4 === 1 ? -2.2 : (w4 === 3 ? 0.4 : 0);
  const dyR = w4 === 3 ? -2.2 : (w4 === 1 ? 0.4 : 0);
  const dxL = w4 === 1 ? 0.8 : 0;
  const dxR = w4 === 3 ? -0.8 : 0;
  const baseY = dir === 'north' ? (bootY - 2.1) : (bootY - 1.6);
  for (const [side, dy, dx] of [[-1, dyL, dxL], [1, dyR, dxR]]) {
    const cx = CX + side * (4.5 + (M.hwWaist - 7.8) * 0.38) + dx;
    const cy = baseY + dy;
    shin(cx, cy, dir === 'north');
    B.ell(cx + side * 0.4, cy, 3.0, dir === 'north' ? 1.9 : 2.2, (x, y, u, v) => {
      if (v > 0.45) return '#0c101a';
      if (dir === 'north') return u < -0.2 ? bootPal.b : bootPal.dk;
      if (u + v < -0.3) return bootPal.hi;
      if (u > 0.4) return bootPal.dk;
      return bootPal.b;
    }, C_BOOT);
  }
}

// ── 64×80 全 20 套宋韵汉服 / 战甲专属纹样（3~4 色干净色块，零噪点！） ──
function drawChibiOutfitMotif64(B, P, M, dir) {
  const { outDef, robe, trim, iron, snowFur, lin } = P;
  const { bodyTop, waistY, hemY, hwSh, hwWaist, hwHem } = M;
  const oid = outDef.id;
  const CX = 31.5;
  const isSide = dir === 'east' || dir === 'west';
  const s = dir === 'west' ? -1 : 1;
  const xOf = dx => CX + s * dx;

  if (oid === 'frost_fur' && lin !== 'juxiong') {
    const xA = isSide ? Math.round(xOf(-7.0)) : Math.round(CX - hwSh - 1.5);
    const xB = isSide ? Math.round(xOf(7.2)) : Math.round(CX + hwSh + 1.5);
    for (let x = Math.min(xA, xB); x <= Math.max(xA, xB); x++) {
      const tuft = Math.round(Math.sin(x * 0.6) * 1.4 + ((x * 3) % 2));
      for (let y = bodyTop - 1; y <= bodyTop + 4 + tuft; y++) {
        B.p(x, y, y <= bodyTop ? snowFur.hi : (y >= bodyTop + 3 + tuft ? snowFur.md : snowFur.b), C_ACC);
      }
    }
    const hA = isSide ? Math.round(xOf(-8.5)) : Math.round(CX - hwHem + 1);
    const hB = isSide ? Math.round(xOf(8.5)) : Math.round(CX + hwHem - 1);
    for (let x = Math.min(hA, hB); x <= Math.max(hA, hB); x++) {
      B.p(x, hemY - 2, snowFur.hi, C_ACC); B.p(x, hemY - 1, snowFur.b, C_ACC);
    }
  } else if (oid === 'smith_apron') {
    const lea = ramp('#4d2c1b', '#1c0e08', '#a87454');
    if (dir === 'south') {
      for (let y = bodyTop + 5; y <= hemY - 1; y++) {
        const hw = Math.min(hwWaist - 0.5, 5.2 + Math.max(0, y - waistY) * 0.12);
        for (let x = Math.round(CX - hw); x <= Math.round(CX + hw); x++) {
          B.p(x, y, (x <= Math.round(CX - hw) + 1 || x >= Math.round(CX + hw) - 1) ? lea.dk : (y <= bodyTop + 6 ? lea.lt : lea.b), C_ACC);
        }
      }
      for (const sx of [27, 35]) { B.rect(sx, bodyTop, 2, 6, lea.dk, C_ACC); B.rect(sx, bodyTop + 4, 2, 2, GOLD.hi, C_ACC); }
    } else if (isSide) {
      const a0 = Math.round(xOf(0.5)), a1 = Math.round(xOf(6.5));
      B.rect(Math.min(a0, a1), bodyTop + 5, Math.abs(a1 - a0), hemY - bodyTop - 5, lea.b, C_ACC);
      B.rect(Math.round(xOf(1.5)), bodyTop, 2, 6, lea.dk, C_ACC);
    } else {
      B.line(26, bodyTop + 1, 37, waistY, lea.dk, C_ACC, 1); B.line(37, bodyTop + 1, 26, waistY, lea.b, C_ACC, 1);
    }
  } else if (oid === 'monk_ochre') {
    const kas = ramp('#a32f1a', '#3d0c06', '#f2a266');
    if (!isSide) {
      for (let i = 0; i <= 11; i++) B.rect(24 + i * 0.9, bodyTop + i, 5, 2, i % 4 === 0 ? GOLD.hi : kas.b, C_ACC);
      if (dir === 'south') {
        for (let i = 0; i < 5; i++) {
          const ang = (i / 4) * Math.PI;
          B.rect(Math.round(CX - Math.cos(ang) * 5.2), Math.round(bodyTop + 1.5 + Math.sin(ang) * 3.5), 2, 2, '#4a2812', C_ACC);
        }
      }
    } else {
      for (let i = 0; i <= 10; i++) B.rect(Math.round(xOf(-4 + i * 0.85)) - 2, bodyTop + i, 4, 2, kas.b, C_ACC);
    }
  } else if (oid === 'merchant_gold') {
    if (!isSide) {
      B.ell(CX, bodyTop + 6, 3.0, 2.8, (x, y, u, v) => (u * u + v * v > 0.45 ? GOLD.hi : trim.md), C_ACC);
      B.p(31, bodyTop + 6, GOLD.hi, C_ACC);
    } else {
      B.ell(xOf(3.2), bodyTop + 6, 2.4, 2.6, GOLD.hi, C_ACC);
    }
  } else if (oid === 'noble_purple') {
    if (!isSide) {
      for (let x = Math.round(CX - hwSh); x <= Math.round(CX + hwSh); x++) {
        const sc = Math.round(Math.abs(Math.sin((x - CX) * 0.55)) * 2.2);
        for (let y = bodyTop; y <= bodyTop + 4 + sc; y++) B.p(x, y, y >= bodyTop + 3 + sc ? GOLD.hi : '#6d28d9', C_ACC);
      }
      if (dir === 'south') B.rect(30, bodyTop + 3, 3, 3, JADE.hi, C_ACC);
    } else {
      const pA = Math.round(xOf(-6.2)), pB = Math.round(xOf(6.6));
      for (let x = Math.min(pA, pB); x <= Math.max(pA, pB); x++) {
        const sc = Math.round(Math.abs(Math.sin((x - CX) * 0.55)) * 1.4);
        for (let y = bodyTop; y <= bodyTop + 3 + sc; y++) B.p(x, y, y >= bodyTop + 3 + sc ? GOLD.hi : '#6d28d9', C_ACC);
      }
      B.rect(Math.round(xOf(3.2)) - 1, bodyTop + 2, 2, 2, JADE.hi, C_ACC);
    }
  } else if (oid === 'guard_brig') {
    const xA = isSide ? Math.round(xOf(-6)) : Math.round(CX - hwWaist + 1);
    const xB = isSide ? Math.round(xOf(6)) : Math.round(CX + hwWaist - 1);
    for (let y = bodyTop + 4; y <= hemY - 3; y += 5) for (let x = Math.min(xA, xB); x <= Math.max(xA, xB); x += 4) B.rect(x, y, 2, 2, '#cbd5e1', C_ACC);
  } else if (oid === 'night_garb') {
    const x0 = isSide ? Math.round(CX - 6) : 25, w = isSide ? 13 : 14;
    B.rect(x0, bodyTop - 1, w, 3, '#18181b', C_ACC); B.rect(x0, bodyTop - 1, w, 1, '#dc2626', C_ACC);
    if (dir === 'south') {
      B.line(25, bodyTop + 2, 38, waistY, '#dc2626', C_ACC, 1);
      B.line(38, bodyTop + 2, 25, waistY, '#991b1b', C_ACC, 1);
    } else if (isSide) {
      B.line(xOf(-5), bodyTop + 2, xOf(6), waistY, '#dc2626', C_ACC, 1);
    } else if (dir === 'north') {
      B.rect(31, bodyTop + 2, 2, 9, '#dc2626', C_ACC);
    }
  } else if (oid === 'cyber_vest') {
    if (dir === 'south') {
      B.line(26, bodyTop + 3, 29, bodyTop + 6, '#2dd4bf', C_ACC, 1);
      B.line(37, bodyTop + 3, 34, bodyTop + 6, '#2dd4bf', C_ACC, 1);
      B.rect(29, bodyTop + 5, 5, 4, '#0f172a', C_ACC); B.rect(30, bodyTop + 6, 3, 2, '#5eead4', C_ACC);
    } else if (isSide) {
      B.rect(Math.round(xOf(3.2)) - 2, bodyTop + 5, 4, 3, '#5eead4', C_ACC);
    } else {
      B.rect(29, bodyTop + 5, 5, 5, '#5eead4', C_ACC);
    }
  } else if (oid === 'healer_jade') {
    if (!isSide) {
      B.line(25, bodyTop + 1, 37, waistY + 1, '#6b4c35', C_ACC, 2);
      B.ell(CX + (dir === 'north' ? -hwWaist + 1 : hwWaist - 1), waistY + 4, 2.2, 2.5, (x, y, u, v) => (u + v < -0.2 ? '#f2cc70' : '#b8762a'), C_ACC);
    } else {
      B.line(xOf(-5), bodyTop + 1, xOf(5.5), waistY + 1, '#6b4c35', C_ACC, 2);
      B.ell(xOf(-4), waistY + 4, 2.0, 2.4, '#c88c38', C_ACC);
    }
  } else if (oid === 'harbor_coat') {
    B.rect(26, bodyTop - 1, 12, 3, robe.dk, C_ACC); B.rect(27, bodyTop - 1, 10, 1, GOLD.hi, C_ACC);
    if (dir === 'south') {
      for (const py of [bodyTop + 4, bodyTop + 8, waistY + 5]) { B.rect(28, py, 2, 2, GOLD.hi, C_ACC); B.rect(34, py, 2, 2, GOLD.b, C_ACC); }
    } else if (isSide) {
      for (const py of [bodyTop + 4, bodyTop + 8, waistY + 5]) B.rect(Math.round(xOf(3.2)) - 1, py, 2, 2, GOLD.hi, C_ACC);
    }
  } else if (oid === 'desert_wrap') {
    const xA = isSide ? Math.round(xOf(-7.5)) : Math.round(CX - hwSh), xB = isSide ? Math.round(xOf(7.5)) : Math.round(CX + hwSh);
    const lo = Math.min(xA, xB), hi = Math.max(xA, xB);
    for (let x = lo; x <= hi; x++) {
      const sag = Math.round(Math.sin(((x - lo) / Math.max(1, hi - lo)) * Math.PI) * 4.5);
      for (let y = bodyTop; y <= bodyTop + 3 + sag; y++) B.p(x, y, y >= bodyTop + 2 + sag ? GOLD.hi : '#b4692c', C_ACC);
    }
  } else if (oid === 'crimson_armor') {
    if (dir === 'south') { B.ell(CX, bodyTop + 6, 2.8, 2.5, GOLD.hi, C_ACC); B.rect(31, bodyTop + 6, 2, 1, '#dc2626', C_ACC); }
    else if (isSide) { B.ell(xOf(3.2), bodyTop + 6, 2.2, 2.4, GOLD.hi, C_ACC); }
    if (!isSide) B.rect(Math.round(CX - hwHem + 3), hemY - 4, Math.round(hwHem * 2 - 5), 2, GOLD.hi, C_ACC);
  } else if (oid === 'iron_lamellar') {
    if (!isSide) {
      for (let y = bodyTop + 4; y <= hemY - 3; y += 4) B.rect(25, y, 14, 1, iron.lt, C_ACC);
    } else {
      const xA = Math.round(xOf(-5)), xB = Math.round(xOf(6));
      for (let y = bodyTop + 4; y <= hemY - 3; y += 4) B.rect(Math.min(xA, xB), y, Math.abs(xB - xA), 1, iron.lt, C_ACC);
    }
  } else if (oid === 'starship_gold') {
    if (!isSide) {
      B.rect(Math.round(CX - hwSh), bodyTop + 1, 5, 2, GOLD.hi, C_ACC);
      B.rect(Math.round(CX + hwSh - 4), bodyTop + 1, 5, 2, GOLD.hi, C_ACC);
      if (dir === 'south') B.rect(31, bodyTop + 3, 2, hemY - bodyTop - 4, GOLD.hi, C_ACC);
    } else {
      B.rect(Math.round(xOf(-6.5)) - 2, bodyTop + 1, 6, 2, GOLD.hi, C_ACC);
      B.rect(Math.round(xOf(5.0)) - 2, bodyTop + 1, 4, 2, GOLD.b, C_ACC);
    }
  } else if (oid === 'sword_white') {
    if (dir === 'south') {
      B.line(26, bodyTop + 1, 31.5, bodyTop + 8, '#38bdf8', C_ACC, 2);
      B.line(37, bodyTop + 1, 31.5, bodyTop + 8, '#0284c7', C_ACC, 2);
      B.rect(31, bodyTop + 8, 2, 2, '#7dd3fc', C_ACC);
    } else if (isSide) {
      B.line(xOf(-3), bodyTop + 1, xOf(3.2), bodyTop + 8, '#38bdf8', C_ACC, 2);
      B.rect(Math.round(xOf(3.2)) - 1, bodyTop + 8, 2, 2, '#7dd3fc', C_ACC);
    }
  } else if (oid === 'alchemy_red') {
    if (dir === 'south') { B.ell(CX, bodyTop + 6, 2.4, 2.4, GOLD.hi, C_ACC); B.p(31, bodyTop + 6, '#991b1b', C_ACC); }
    else if (isSide) { B.ell(xOf(3.2), bodyTop + 6, 2.0, 2.2, GOLD.hi, C_ACC); }
    if (!isSide) B.rect(Math.round(CX - hwHem + 3), hemY - 3, Math.round(hwHem * 2 - 5), 1, GOLD.hi, C_ACC);
  } else if (oid === 'scholar_gown') {
    if (dir === 'south') {
      B.line(26, bodyTop, 30, bodyTop + 10, '#1e293b', C_ACC, 2);
      B.line(37, bodyTop, 33, bodyTop + 10, '#1e293b', C_ACC, 2);
      B.rect(Math.round(CX - hwHem + 2), hemY - 3, Math.round(hwHem * 2 - 3), 2, '#1e293b', C_ACC);
    }
  } else if (oid === 'farmer_linen') {
    if (dir === 'south') { B.rect(27, bodyTop + 5, 10, 1, '#d6c5a3', C_ACC); B.rect(31, bodyTop + 4, 2, 3, '#a3b18a', C_ACC); }
  } else if (oid === 'celadon_hanfu') {
    if (dir === 'south') { B.rect(31, bodyTop + 8, 2, 3, JADE.hi, C_ACC); }
    else if (isSide) { B.rect(Math.round(xOf(3.2)) - 1, bodyTop + 8, 2, 3, JADE.hi, C_ACC); }
  }
}

// ── 64×80 精简像素团簇兵器（仅当 wKind !== 'none' 时绘制） ──
function drawChibiWeapon64(B, P, wKind, hx, hy, dir) {
  if (!wKind || wKind === 'none') return;
  const { bronze, iron } = P;
  const s = dir === 'west' ? -1 : 1;
  const isSide = dir === 'east' || dir === 'west';
  if (wKind === 'sword') {
    const dx = isSide ? s * 10 : (dir === 'north' ? -3 : 4);
    const dy = isSide ? -10 : -16;
    B.line(hx, hy, hx + dx, hy + dy, '#d8e6f4', C_WEAPON, 2);
    B.line(hx, hy - 1, hx + dx, hy + dy - 1, '#ffffff', C_WEAPON, 1);
    B.rect(hx - 2, hy - 1, 5, 2, GOLD.hi, C_WEAPON);
    B.rect(hx, hy + 1, 2, 3, '#6b3a1a', C_WEAPON);
    B.p(hx, hy + 4, '#dc2626', C_WEAPON);
  } else if (wKind === 'spear') {
    const sx = isSide ? hx + s * 2 : hx;
    B.line(sx, hy + 6, sx, hy - 22, '#6b4222', C_WEAPON, 2);
    B.rect(sx - 1, hy - 21, 3, 2, '#dc2626', C_WEAPON);
    B.ell(sx, hy - 25, 1.8, 3.6, (x, y, u) => (u < 0 ? '#ffffff' : iron.lt), C_WEAPON);
  } else if (wKind === 'bow') {
    for (let i = -10; i <= 10; i++) {
      const t = i / 10;
      B.p(hx + s * (1 - t * t) * 4.2, hy + i, Math.abs(t) > 0.7 ? GOLD.hi : '#7c4a21', C_WEAPON);
    }
    B.line(hx, hy - 10, hx, hy + 10, '#e2e8f0', C_WEAPON, 1);
  } else if (wKind === 'heavy') {
    B.line(hx, hy + 5, hx + s * 2, hy - 17, '#5c381e', C_WEAPON, 2);
    B.ell(hx + s * 3, hy - 16, 4.2, 3.5, (x, y, u, v) => (u + v < -0.2 ? iron.hi : iron.b), C_WEAPON);
  } else if (wKind === 'gun') {
    const gx = isSide ? hx + s * 11 : hx + 8;
    const gy = isSide ? hy - 2 : hy - 6;
    B.line(hx - s * 2, hy + 1, gx, gy, bronze.b, C_WEAPON, 3);
    B.line(hx - s, hy, gx, gy - 1, bronze.hi, C_WEAPON, 1);
    B.p((hx + gx) * 0.5, (hy + gy) * 0.5, '#5eead4', C_WEAPON);
  }
}

// ── 64×80 3/4 俯视头部：低眼位 6×6 像素萌眸 + 14 眉形 + 蓬松球体顶发 + 32 发冠（正面） ──
// 外眼角向鼻梁读。侧面只画近侧眉，避免发帘与短眉挤在同一排像素。
const BRUSH_STAMPS = {
  crest: ['.##...', '####..', '...##.', '.....#'],
  slope: ['....##', '...#..', '.##...', '#.....'],
  brush: ['......', '##..##', '.#####', '..###.'],
  wing:  ['#.....', '.##...', '#####.', '....##'],
};
function stampBrow(B, id, by, color, at) {
  const rows = BRUSH_STAMPS[id];
  for (let v = 0; v < rows.length; v++) for (let u = 0; u < rows[v].length; u++) {
    if (rows[v][u] === '#') B.p(at(u), by + v - 2, color, C_EYE);
  }
}

function mapDetails(B, P, M, ey, side = 0) {
  const id = P.feat.id;
  const near = side ? [side] : [-1, 1];
  if (id === 'silver_rings') {
    for (const sign of near) {
      const x = Math.round(31.5 + sign * (side ? -2 : M.face.rx + 1.25));
      for (const y of [ey + 4, ey + 8]) {
        B.rect(x - 1, y, 3, 1, '#f0fafa', C_ACC);
        B.rect(x - 2, y + 1, 1, 2, '#dcefff', C_ACC);
        B.rect(x + 1, y + 1, 1, 2, '#80b8d6', C_ACC);
        B.rect(x - 1, y + 3, 3, 1, '#559099', C_ACC);
      }
    }
    return;
  }
  if (P.lin === 'xuanjia') return;
  if (id === 'split_beard') {
    for (const sign of [-1, 1]) {
      const x = Math.round(31.5 + side * 6 + sign * 1.6);
      B.curveCluster([[x, M.chinY - 3], [x + sign, M.chinY], [x + sign + side, M.chinY + 6]],
        k => 1.4 - k, (px) => px < x ? P.hair.lt : P.hair.b, C_HAIRF);
    }
    return;
  }
  for (const sign of near) {
    const x = Math.round(31.5 + sign * (side ? 3 : 6.5));
    if (id === 'rouge') {
      B.rect(x - 2, ey + 5, 5, 2, '#dc3556', C_ACC, 0.70);
      B.rect(x - 1, ey + 6, 3, 1, '#ff92a1', C_ACC);
    } else if (id === 'freckles') {
      for (const [dx, dy] of [[-2, 5], [1, 5], [0, 7]]) {
        B.p(x + sign * dx, ey + dy, '#652b26', C_ACC, 0.80);
      }
    } else if (id === 'cloud_tattoo') {
      B.rect(x - 2, ey + 5, 5, 2, '#1e6982', C_ACC);
      B.rect(x - 1, ey + 7, 2, 1, '#136174', C_ACC);
      B.rect(x - 2, ey + 5, 3, 1, '#7bf0ec', C_ACC);
    }
  }
}

function drawChibiHeadSouth64(B, P, M) {
  const { isFem, lin, sk, hairDef, hair, browDef, eyeDef, eyeColDef, eyeGlint, jiouIris, feat, robe, trim, iron, maskIron, bronze, foxFur, tigerFur, horn, porcelain } = P;
  const { headY, chinY, face, sway } = M;
  const CX = 31.5;
  const tb = hairDef.topBun;
  const isXuanjia = lin === 'xuanjia', isKunlun = lin === 'juxiong', isJiou = lin === 'jiou', isLingyu = lin === 'lingyu';
  const isCowl = tb === 'cowl', isHat = tb === 'hat_cone', isShaved = tb === 'band', isShortCrop = tb === 'short';
  const faceSk = isJiou ? porcelain : sk;
  const hasOrganicHair = !isShaved && !isShortCrop;

  // 1) 圆润耳廓（兽耳族不画人耳）
  if (lin !== 'fox_yaoxiu' && lin !== 'tiger_yaoxiu') {
    B.ell(CX - face.rx - 0.8, headY + 6.5, 2.0, 2.6, (x, y, u) => (u < 0 ? faceSk.hi : faceSk.b), C_SKIN);
    B.ell(CX + face.rx + 0.8, headY + 6.5, 2.0, 2.6, (x, y, u) => (u > 0 ? faceSk.md : faceSk.b), C_SKIN);
  }

  // 2) 圆润软颊 Q 版面廓（Smooth-Step 颊线 + 精致圆小下巴，无僵硬长下巴！）
  const faceCY = headY + 5.2;
  for (let y = Math.ceil(faceCY - face.ry); y <= chinY; y++) {
    const v = (y - faceCY) / face.ry;
    const taper = Math.min(1, Math.max(0, (v - 0.25) / 0.79));
    const span = v < 0 ? face.rx * Math.sqrt(1 - v * v)
      : face.rx * Math.pow(1 - Math.pow(taper, face.jawPow), 0.62) * (1 - (1 - face.cheek) * taper * 0.55)
        + (face.flare || 0) * Math.max(0, 1 - Math.abs(v - 0.42) * 3);
    const edge = Math.max(2, span);
    for (let x = Math.ceil(CX - edge); x <= CX + edge; x++) {
      const u = (x - CX) / edge;
      const cut = face.gaunt && v > 0.2 && v < 0.72 && Math.abs(u) > 0.65;
      const c = cut || u > 0.62 || v > 0.86 ? faceSk.md
        : u < -0.60 && v > -0.16 && v < 0.56 ? faceSk.hi : faceSk.b;
      B.p(x, y, c, C_SKIN);
    }
  }

  // 3) 眉形锚点与双眼同步随步态移动。
  const browCol = isFem ? mix(hair.dk, faceSk.md, 0.25) : hair.xd;
  const by = Math.round(headY + (P.stage < 0 ? 1.5 : 2.5));
  const bid = browDef.id;
  if (BRUSH_STAMPS[bid]) {
    stampBrow(B, bid, by, browCol, i => 23 + i);
    stampBrow(B, bid, by, browCol, i => 40 - i);
  } else if (bid === 'sword') {
    B.line(23, by - 1, 28, by + 1, browCol, C_EYE); B.line(40, by - 1, 35, by + 1, browCol, C_EYE);
  } else if (bid === 'willow') {
    B.line(23, by + 1, 26, by, browCol, C_EYE); B.line(26, by, 28, by + 1, browCol, C_EYE);
    B.line(40, by + 1, 37, by, browCol, C_EYE); B.line(37, by, 35, by + 1, browCol, C_EYE);
  } else if (bid === 'heroic') {
    B.rect(23, by - 1, 6, 2, browCol, C_EYE); B.rect(35, by - 1, 6, 2, browCol, C_EYE);
  } else if (bid === 'stern') {
    B.line(23, by - 1, 28, by + 1, browCol, C_EYE, 2); B.line(40, by - 1, 35, by + 1, browCol, C_EYE, 2);
  } else if (bid === 'dot') {
    B.rect(25, by, 3, 2, browCol, C_EYE); B.rect(36, by, 3, 2, browCol, C_EYE);
  } else if (bid === 'arched') {
    B.line(23, by + 1, 25, by - 1, browCol, C_EYE); B.line(25, by - 1, 28, by, browCol, C_EYE);
    B.line(40, by + 1, 38, by - 1, browCol, C_EYE); B.line(38, by - 1, 35, by, browCol, C_EYE);
  } else if (bid === 'elder') {
    B.line(22, by + 1, 28, by - 1, browCol, C_EYE); B.line(41, by + 1, 35, by - 1, browCol, C_EYE);
    B.p(22, by + 2, hair.lt, C_EYE); B.p(41, by + 2, hair.lt, C_EYE);
  } else if (bid === 'scarred') {
    B.line(23, by - 1, 28, by + 1, browCol, C_EYE);
    B.rect(35, by, 2, 1, browCol, C_EYE); B.rect(38, by - 1, 3, 1, browCol, C_EYE);
  } else if (bid === 'flame') {
    B.line(23, by - 2, 28, by + 1, browCol, C_EYE); B.line(40, by - 2, 35, by + 1, browCol, C_EYE);
    B.p(23, by - 1, browCol, C_EYE); B.p(25, by - 2, browCol, C_EYE);
    B.p(40, by - 1, browCol, C_EYE); B.p(38, by - 2, browCol, C_EYE);
  } else {
    B.rect(23, by, 6, 1, browCol, C_EYE); B.rect(35, by, 6, 1, browCol, C_EYE);
  }

  // 4) 低眼位 6×6 手绘像素萌眸（ey = headY + 4.5，眼底距下巴仅 5px，瞬间显出萌系日漫 Q 感！）
  const ey = Math.round(headY + 4.5);
  const gap = Math.sign(P.f.eyeGap);
  const irisHex = isJiou ? jiouIris : eyeColDef.hex;
  const lashCol = isFem ? '#1a1024' : '#100c1c';
  const pal = makeChibiEyePal(irisHex, lashCol, faceSk.b);
  const eid = eyeDef.id;
  const pat = eid === 'star' ? (isFem ? CHIBI_EYES_S.starFem : CHIBI_EYES_S.star)
    : (CHIBI_EYES_S[eid] || (isFem ? CHIBI_EYES_S.starFem : CHIBI_EYES_S.star));

  for (let r = 0; r < pat.length; r++) {
    for (let c = 0; c < pat[r].length; c++) {
      const ch = pat[r][c];
      // 左眼 (x=23..28) 原序，右眼 (x=35..40) 镜像但保持高光 H 恒在左上角！
      if (ch !== '.') B.p(23 + c - gap, ey + r, pal[ch], C_EYE);
      const mr = pat[r][5 - c];
      if (mr !== '.') {
        let rCol = pal[mr];
        // 统一左上受光：右眼把 H 放在 c=1..2 偏左位置
        if (eid !== 'zen' && eid !== 'crescent' && eid !== 'fierce' && r === 2 && c === 1) rCol = '#ffffff';
        B.p(35 + c + gap, ey + r, rCol, C_EYE);
      }
    }
  }
  if (lin === 'fox_yaoxiu') {
    B.p(22, ey + 1, '#c83448', C_ACC); B.p(41, ey + 1, '#c83448', C_ACC);
  }

  if (!isXuanjia) {
    const blushA = isFem ? (isJiou ? 0.24 : 0.42) : 0.13;
    B.rect(23, ey + 5, 3, 2, faceSk.blush, C_SKIN, blushA);
    B.rect(38, ey + 5, 3, 2, faceSk.blush, C_SKIN, blushA);
    const mood = expression(P);
    const lip = mix(faceSk.dk, isFem ? '#a40e36' : '#391424', 0.62);
    const my = Math.min(chinY - 2, ey + 8);
    B.rect(30, my, 4, 1, lip, C_SKIN, mood === 'soft' ? 0.65 : 0.95);
    if (mood === 'smile' || mood === 'smirk') {
      B.p(34, my - 1, lip, C_SKIN);
      if (mood === 'smile') B.p(29, my - 1, lip, C_SKIN);
      B.rect(31, my + 1, 2, 1, faceSk.hi, C_SKIN);
    } else if (mood === 'soft') B.rect(31, my + 1, 2, 1, faceSk.blush, C_SKIN);
    if (P.f.bridge >= 2) B.rect(31, ey + 5, P.f.bridge === 2 ? 3 : 2, 1, faceSk.dk, C_SKIN, 0.68);
    if (P.f.bridge & 1) B.rect(31, ey + 3, 1, 2, faceSk.hi, C_SKIN);
  }

  // 5) 灵裔专属面部灵印 / 暗金半面甲
  if (lin === 'tiger_yaoxiu') {
    const st = '#221810';
    B.rect(29, by - 2, 6, 1, st, C_ACC); B.rect(30, by, 4, 1, st, C_ACC); B.rect(31, by - 2, 2, 4, st, C_ACC);
    B.s(22, ey + 6, st, C_ACC, 0.72); B.s(23, ey + 6, st, C_ACC, 0.65);
  } else if (isLingyu) {
    B.p(31, by - 2, '#ffffff', C_ACC); B.p(32, by - 2, '#98fff4', C_ACC);
    B.p(30, by - 1, '#58e8dc', C_ACC); B.p(31, by - 1, '#ffffff', C_ACC); B.p(32, by - 1, '#b8fff8', C_ACC); B.p(33, by - 1, '#28b8b0', C_ACC);
    B.p(31, by, '#28c8bc', C_ACC); B.p(32, by, '#189898', C_ACC);
  } else if (isKunlun) {
    B.rect(31, by - 2, 2, 4, GOLD.hi, C_ACC); B.rect(29, by - 1, 6, 1, GOLD.hi, C_ACC); B.p(31, by - 1, '#ffffff', C_ACC);
    B.line(21, ey + 6, 24, ey + 7, GOLD.hi, C_ACC); B.line(42, ey + 6, 39, ey + 7, GOLD.hi, C_ACC);
  } else if (isJiou) {
    B.p(31, by - 2, GOLD.hi, C_ACC); B.p(32, by - 2, GOLD.b, C_ACC);
    B.rect(31, by - 1, 2, 2, '#58f8ec', C_ACC); B.p(31, by - 1, '#ffffff', C_ACC);
    B.line(22, ey + 5, 25, chinY - 2, GOLD.b, C_ACC, 1, 0.85);
    B.line(41, ey + 5, 38, chinY - 2, GOLD.md, C_ACC, 1, 0.85);
  } else if (isXuanjia) {
    for (let y = ey + 4; y <= chinY + 1; y++) {
      const k = (y - (ey + 4)) / Math.max(1, chinY + 1 - (ey + 4));
      const hw = Math.max(4.5, (face.rx - 0.5) * (1 - k * 0.45));
      for (let x = Math.round(CX - hw); x <= Math.round(CX + hw); x++) {
        const ax = Math.abs(x - CX);
        if (y === ey + 4 && ax > 2.2 && ax < 7.2) continue;
        const isRim = y === ey + 4 || (y === ey + 5 && ax >= 2 && ax <= 7.2);
        const panel = x > 34 || k > 0.7 ? maskIron.dk : (x < 30 && k < 0.54 ? maskIron.lt : maskIron.b);
        B.p(x, y, isRim ? (x < 33 ? GOLD.hi : GOLD.b) : panel, C_ACC);
      }
    }
    B.s(25, ey + 7, GOLD.hi, C_ACC); B.s(26, ey + 8, GOLD.b, C_ACC); B.s(27, ey + 8, GOLD.hi, C_ACC);
    B.rect(29, ey + 9, 6, 1, '#0b0e16', C_ACC);
  }

  // 6) 面部特征（下颌胡须/刀疤/泪痣/面巾/战纹/灵纹/青茬）
  if (feat.id === 'cheek_scar' && !isXuanjia) B.line(23, ey + 4, 27, ey + 8, '#9f1239', C_ACC);
  else if (feat.id === 'tear_mole') B.rect(39, ey + 5, 2, 1, '#241820', C_ACC);
  else if (!isXuanjia && ['goatee','full_beard','sage_whiskers'].includes(feat.id)) {
    drawFrontBeard(B, P, M);
  } else if (feat.id === 'eyepatch') {
    B.rect(22, ey, 7, 5, '#181824', C_ACC); B.line(20, ey - 1, 43, ey + 3, '#27273a', C_ACC);
  } else if (!isXuanjia && feat.id === 'veil') {
    for (let y = ey + 5; y <= chinY; y++) {
      const hw = Math.max(5, face.rx - Math.max(0, y - (ey + 7)) * 0.7);
      for (let x = Math.round(CX - hw); x <= Math.round(CX + hw); x++) B.p(x, y, y === ey + 5 ? trim.hi : (x > 34 ? robe.md : robe.lt), C_ACC);
    }
  } else if (!isXuanjia && feat.id === 'war_paint') {
    B.rect(22, ey + 5, 4, 2, '#dc2626', C_ACC); B.rect(38, ey + 5, 4, 2, '#dc2626', C_ACC);
  } else if (!isXuanjia && feat.id === 'cyber_line') {
    B.line(37, ey + 5, 41, ey + 5, '#38f9d7', C_ACC); B.line(41, ey + 5, 41, ey + 8, '#38f9d7', C_ACC); B.p(41, ey + 8, '#ffffff', C_ACC);
  } else if (!isXuanjia && feat.id === 'stubble') {
    for (let x = 25; x <= 38; x += 2) { B.p(x, chinY - 2, '#524954', C_SKIN, 0.42); B.p(x + 1, chinY - 1, '#524954', C_SKIN, 0.42); }
  }

  // 7) 3/4 俯视蓬松球体秀发顶冠（y = headY - 14 .. headY + 2，占头部 50%+ 丰盈体积！）
  const bg = hairDef.bangs || 'parted';
  if (hasOrganicHair) {
    const clearCenter = lin === 'tiger_yaoxiu' || isLingyu || isKunlun || isJiou;
    const crownCY = headY - 2.2;
    const rxH = Math.max(13.8, face.rx + 2.6);
    const ryH = 12.6;
    // 9 种渐尖曲线刘海轮廓函数（平滑三角发束 + 暗部发缝，告别一刀切齐边！）
    let locks;
    if (bg === 'none') locks = [[19.5, headY + 4, 1.4], [43.5, headY + 4, 1.4]];
    else if (bg === 'full') locks = [[20.5, headY + 5, 1.0], [24, headY + 2.8, 1.1], [27.5, headY + 2.4, 1.1], [31.5, headY + 2.4, 1.1], [35.5, headY + 2.4, 1.1], [39, headY + 2.8, 1.1], [42.5, headY + 5, 1.0]];
    else if (bg === 'swept') locks = [[20.5, headY + 4.5, 1.1], [24.5, headY + 1.5, 1.2], [29, headY + 2.6, 1.2], [34, headY + 3.8, 1.2], [39, headY + 4.8, 1.1], [42.5, headY + 5.5, 1.0]];
    else if (bg === 'side_L') locks = [[20, headY + 6, 0.9], [23.5, headY + 5.2, 1.1], [27.5, headY + 3.6, 1.3], [32, headY + 1.0, 1.5], [42.5, headY + 4.5, 1.2]];
    else if (bg === 'side_R') locks = [[20.5, headY + 4.5, 1.2], [31, headY + 1.0, 1.5], [35.5, headY + 3.6, 1.3], [39.5, headY + 5.2, 1.1], [43, headY + 6, 0.9]];
    else if (bg === 'jagged') locks = [[20, headY + 5, 1.1], [23.5, headY + 3.2, 1.5], [26.8, headY + 4.8, 1.7], [30.2, headY + 1.5, 1.5], [33.4, headY + 4.6, 1.7], [37.2, headY + 2.6, 1.5], [40.2, headY + 4.8, 1.5], [43, headY + 5, 1.1]];
    else if (bg === 'wispy') locks = [[20, headY + 5.5, 1.2], [26.5, headY + 2.6, 1.8], [31.5, headY + 2.0, 1.9], [36.5, headY + 2.6, 1.8], [43, headY + 5.5, 1.2]];
    else locks = [[20, headY + 5.5, 1.1], [23.5, headY + 3.8, 1.3], [27.2, headY + 2.2, 1.5], [35.8, headY + 2.2, 1.5], [39.5, headY + 3.8, 1.3], [43, headY + 5.5, 1.1]];
    if (clearCenter) locks = locks.filter(([lx]) => lx < 27.5 || lx > 35.5);

    const baseCut = bg === 'none' ? headY - 1.2 : headY + 0.2;
    for (let x = Math.floor(CX - rxH); x <= Math.ceil(CX + rxH); x++) {
      let b1 = baseCut, b2 = -99;
      for (const [lx, ty, sl] of locks) {
        const v = ty - Math.abs(x - lx) * sl;
        if (v > b1) { b2 = b1; b1 = v; } else if (v > b2) b2 = v;
      }
      const ad = Math.abs(x - CX);
      if (ad > Math.max(9.0, face.rx - 0.8)) {
        const sideDrop = headY + 11.5 - Math.max(0, ad - (rxH - 2.6)) * 2.2;
        if (sideDrop > b1) { b2 = -99; b1 = sideDrop; }
      }
      if (ad >= 2.5 && ad <= 8.5) b1 = Math.min(b1, headY - 0.5);
      for (let y = Math.floor(crownCY - ryH); y <= Math.ceil(b1); y++) {
        const nx = (x - CX) / rxH, ny = (y - crownCY) / ryH;
        const inEll = nx * nx + ny * ny <= 1;
        if (!(inEll || (y >= crownCY && ad <= rxH - 0.5))) continue;
        // 3/4 顶视光影团簇：顶部亮区 + 弧形天使高光环 + 发束暗缝
        let c = hair.b;
        const ringY = crownCY - ryH * 0.42 + nx * nx * 3.8;
        const dyRing = y - ringY;
        if (nx > 0.42) c = hair.md;
        else if (nx < -0.48 && ny < 0.15) c = hair.lt;
        if (Math.abs(dyRing) < 1.05 && nx > -0.78 && nx < 0.68 && (Math.abs(x - 31) > 1)) c = hair.hi;
        else if (Math.abs(dyRing) < 2.0 && nx > -0.75 && nx < 0.55 && c === hair.b) c = hair.lt;
        if (b1 - y <= 1.0) c = hair.md;
        if (b2 > -90 && Math.abs(b1 - b2) < 1.8 && b1 - y < 4.5) c = hair.dk;
        if (nx * nx + ny * ny > 0.85 && nx > 0.25) c = hair.dk;
        B.p(x, y, c, C_HAIRF);
      }
    }

    // S 形渐尖曲线垂鬓（温柔贴面收梢，随步态轻摆，绝非硬矩形！）
    const strandLen = hairDef.backLen >= 4 ? 19 : (hairDef.backLen >= 3 ? 15 : (hairDef.backLen >= 2 ? 11 : (hairDef.backLen === 1 ? 6 : 3)));
    if (hairDef.id === 'side_braid') {
      B.curveCluster([[43, headY + 4], [44.5, headY + 13], [43 + sway * 0.6, headY + 23]], k => 1.8 - k * 0.3, (x, y, u, v, k, i) => (i % 4 < 2 ? hair.lt : hair.dk), C_HAIRF);
      B.rect(42 + Math.round(sway * 0.6), headY + 21, 3, 2, GOLD.hi, C_ACC);
    } else if (hairDef.id === 'frost_braids') {
      for (const side of [-1, 1]) {
        const bx = CX + side * 12.2;
        B.curveCluster([[bx, headY + 4], [bx + side * 1.4, headY + 13], [bx + sway * 0.5, headY + 23]], k => 1.8 - k * 0.3, (x, y, u, v, k, i) => (i % 4 < 2 ? hair.lt : hair.dk), C_HAIRF);
        B.rect(Math.round(bx + sway * 0.5 - 1), headY + 21, 3, 2, GOLD.hi, C_ACC);
      }
    } else if (tb === 'twin_low') {
      for (const side of [-1, 1]) {
        const bx = CX + side * 12.8;
        B.curveCluster([[bx, headY + 9], [bx + side * 1.8, headY + 17], [bx + side * 1.2 + sway * 0.6, headY + 25]], k => 2.1 - k * 0.5, (x, y, u, v, k, i) => (i % 4 < 2 ? hair.b : hair.dk), C_HAIRF);
        B.rect(Math.round(bx - 1.5), headY + 9, 4, 2, '#dc2626', C_ACC);
        B.rect(Math.round(bx + side + sway * 0.6 - 1), headY + 23, 3, 2, GOLD.hi, C_ACC);
      }
    } else if (strandLen >= 5) {
      for (const side of [-1, 1]) {
        const sx0 = CX + side * (face.rx + 1.1);
        B.curveCluster(
          [[sx0, headY + 5], [sx0 + side * 1.4, headY + 5 + strandLen * 0.55], [sx0 + side * 0.4 + sway * 0.5, headY + 5 + strandLen]],
          k => 1.85 * (1 - k * 0.58),
          (x, y, u, v, k) => (k > 0.78 ? hair.dk : (u * side < 0 ? hair.lt : (side > 0 ? hair.md : hair.b))),
          C_HAIRF
        );
      }
    }
  } else if (isShortCrop) {
    B.ell(CX, headY - 2.0, face.rx + 1.4, 11.2, (x, y, u, v) => {
      if (y > headY + 1.2) return null;
      return v < -0.45 ? hair.lt : ((x + y) % 4 === 0 ? hair.md : hair.b);
    }, C_HAIRF);
  } else {
    // 苦行戒箍：光滑圆润 3/4 颅顶 + 六点戒疤
    B.ell(CX, headY - 1.5, face.rx + 0.3, 10.6, (x, y, u, v) => {
      if (y > headY + 1.0) return null;
      return (u < -0.35 && v < 0) ? faceSk.hi : (u > 0.45 ? faceSk.md : faceSk.b);
    }, C_SKIN);
    for (const bx of [29, 31.5, 34]) { B.p(bx, headY - 5, '#b45309', C_ACC); B.p(bx, headY - 3, '#92400e', C_ACC); }
  }

  // 8) 灵裔连贯羽翼 / 兽耳 / 龙角 / 青铜齿轮
  if (!isCowl) {
    if (isLingyu) {
      drawChibiLingyuWings64(B, P, M, 'south');
    } else if (isJiou && !isHat) {
      B.ell(44, headY - 3, 3.2, 3.2, (x, y, u, v) => (u + v < -0.25 ? bronze.hi : bronze.b), C_ACC);
      B.p(44, headY - 7, bronze.hi, C_ACC); B.p(48, headY - 3, bronze.b, C_ACC); B.p(44, headY + 1, bronze.dk, C_ACC);
      B.rect(43, headY - 4, 2, 2, '#6ef8ec', C_ACC);
    } else if (!isHat && lin === 'fox_yaoxiu') {
      const innerEar = mix(sk.hi, '#ffd4d0', 0.55);
      for (const side of [-1, 1]) {
        B.curveCluster(
          [[CX + side * 8.5, headY - 7.5], [CX + side * 11.2, headY - 12.5], [CX + side * 12.8, headY - 17.5]],
          k => [3.6 * (1 - k * 0.72) + 0.5, 2.2 * (1 - k * 0.65) + 0.5],
          (x, y, u, v, k) => (k > 0.74 ? '#fff8f0' : (k > 0.15 && k < 0.62 && Math.abs(u) < 0.48 ? innerEar : (u * side < 0 ? foxFur.lt : foxFur.b))),
          C_ACC
        );
      }
    } else if (!isHat && lin === 'tiger_yaoxiu') {
      const innerEar = mix(sk.hi, '#ffd8c4', 0.52);
      for (const side of [-1, 1]) {
        const cx = CX + side * 10.6;
        B.ell(cx, headY - 11.2, 3.6, 3.3, (x, y, u, v) => (v < -0.35 && Math.abs(u) < 0.4 ? '#221810' : (u + v < -0.2 ? tigerFur.lt : tigerFur.b)), C_ACC);
        B.ell(cx - side * 0.3, headY - 10.6, 1.8, 1.6, innerEar, C_ACC);
      }
    } else if (!isHat && lin === 'dragon_born') {
      for (const side of [-1, 1]) {
        const bx = CX + side * 7.8;
        B.ell(bx, headY - 10.5, 2.0, 1.4, GOLD.b, C_ACC);
        B.curveCluster(
          [[bx, headY - 11], [bx + side * 4.5, headY - 15.5], [bx + side * 7.2, headY - 21]],
          k => 2.1 * (1 - k * 0.62),
          (x, y, u, v, k) => (k > 0.65 ? horn.hi : (u < 0 ? horn.lt : horn.b)),
          C_ACC
        );
        B.curveCluster([[bx + side * 4.2, headY - 15.5], [bx + side * 3.8, headY - 19.5]], k => 1.2 * (1 - k * 0.5), () => horn.hi, C_ACC);
      }
    }
  }

  // 9) 32 种发冠与头饰（连贯像素团簇！）
  drawChibiHeadgearSouth64(B, P, M);

  // 10) 发鬓之上精绘清晰饰品：朱砂钿、铜框圆镜、青玉耳坠、墨家铜镜
  if (feat.id === 'cinnabar_dot') {
    const cy = (lin === 'tiger_yaoxiu' || isLingyu || isKunlun || isJiou) ? by + 1 : by - 2;
    B.rect(31, cy, 2, 2, '#f43f5e', C_ACC); B.p(31, cy, '#fda4af', C_ACC);
  } else if (feat.id === 'round_glasses') {
    for (const gx of [25.5, 37.5]) {
      B.ell(gx, ey + 2.5, 3.8, 3.3, (x, y, u, v) => (u * u + v * v > 0.56 ? (u + v < -0.2 ? '#fff4d4' : (u + v > 0.4 ? '#4e3116' : bronze.b)) : null), C_ACC);
      B.p(gx - 1, ey + 1, '#ffffff', C_ACC, 0.82);
    }
    B.rect(29, ey + 2, 6, 1, '#5c3a1a', C_ACC); B.rect(30, ey + 2, 4, 1, bronze.hi, C_ACC);
  } else if (feat.id === 'jade_earrings') {
    B.rect(Math.round(CX - face.rx - 2), ey + 4, 2, 3, JADE.hi, C_ACC); B.p(Math.round(CX - face.rx - 2), ey + 7, GOLD.hi, C_ACC);
    B.rect(Math.round(CX + face.rx + 1), ey + 4, 2, 3, JADE.hi, C_ACC); B.p(Math.round(CX + face.rx + 1), ey + 7, GOLD.hi, C_ACC);
  }
  mapDetails(B, P, M, ey);
  if (feat.id === 'spirit_monocle' || eyeDef.monocle) {
    B.ell(37.5, ey + 2.5, 3.9, 3.5, (x, y, u, v) => (u * u + v * v > 0.56 ? (u + v < -0.3 ? bronze.hi : bronze.b) : null), C_ACC);
    B.p(36, ey + 1, '#ffffff', C_ACC); B.p(37, ey + 2, '#a8fcff', C_ACC, 0.7);
    B.line(41, ey + 5, 42, chinY + 2, GOLD.hi, C_ACC);
  }
}

function drawChibiHeadgearSouth64(B, P, M) {
  const { hairDef, hair, eyeGlint, robe, trim, bronze, plume } = P;
  const { headY, face } = M;
  const CX = 31.5;
  const tb = hairDef.topBun;

  if (tb === 'hat_cone') {
    const bamboo = ramp('#c89c54', '#38200a', '#fff0be');
    const topY = Math.max(3, Math.round(headY - 22)), rimY = Math.round(headY - 8);
    for (let y = topY; y <= rimY; y++) {
      const k = (y - topY) / Math.max(1, rimY - topY);
      const hw = Math.round(3.0 + Math.pow(k, 0.88) * 23.0);
      for (let x = Math.round(CX - hw); x <= Math.round(CX + hw); x++) {
        const ex = (x - CX) / Math.max(1, hw);
        let c = ex < -0.35 ? bamboo.lt : (ex > 0.35 ? bamboo.dk : bamboo.b);
        if (k > 0.18 && Math.abs(ex * 3.5 - Math.round(ex * 3.5)) < 0.14) c = ex > 0.35 ? bamboo.xd : bamboo.md;
        if (y === rimY) c = GOLD.hi;
        B.p(x, y, c, C_HAT);
      }
    }
    B.rect(10, rimY + 1, 44, 1, bamboo.xd, C_HAT);
    B.ell(CX, topY, 2.8, 1.5, GOLD.hi, C_HAT);
  } else if (tb === 'cowl') {
    B.ell(CX, headY + 1.5, 16.2, 15.2, (x, y, u, v) => {
      if (y > headY + 16) return null;
      const inR = ((x - CX) / 12.2) ** 2 + ((y - (headY + 4.0)) / 11.8) ** 2;
      if (inR < 1) return null;
      if (inR < 1.16) return y < headY - 2 ? GOLD.hi : GOLD.b;
      return v < -0.45 ? robe.lt : (u > 0.45 ? robe.dk : robe.b);
    }, C_HAT);
  } else if (tb === 'plume') {
    // 连贯扇形三羽星冠团簇（告别三根生硬火柴棍！）
    const yBand = Math.round(headY - 10);
    for (const [dx, dy, r] of [[-7.5, -7.5, 2.2], [0, -9.5, 2.6], [7.5, -7.5, 2.2]]) {
      B.curveCluster(
        [[CX + dx * 0.25, yBand - 1], [CX + dx * 0.65, yBand + dy * 0.6], [CX + dx, yBand + dy]],
        k => [r * (1 - k * 0.48), r * (1 - k * 0.48)],
        (x, y, u, v, k) => (k > 0.72 ? '#fffdf6' : (k > 0.38 ? plume.hi : (dx === 0 ? GOLD.hi : plume.b))),
        C_HAT
      );
    }
    B.ell(CX, yBand - 2, 5.2, 2.2, (x, y, u) => (u < 0 ? GOLD.hi : GOLD.b), C_HAT);
    for (let x = 21; x <= 42; x++) {
      const y = yBand + Math.round(((x - CX) / 11) ** 2 * 1.5);
      B.p(x, y, x < 32 ? GOLD.hi : GOLD.b, C_HAT); B.p(x, y + 1, GOLD.dk, C_HAT);
    }
    B.rect(31, yBand - 1, 2, 2, eyeGlint, C_ACC);
  } else if (tb === 'goggles') {
    const gy = Math.round(headY - 8.5);
    B.rect(18, gy, 28, 3, '#6a4a30', C_HAT);
    for (const gx of [25.5, 37.5]) {
      B.ell(gx, gy + 0.5, 4.0, 3.2, (x, y, u, v) => (u + v < -0.3 ? bronze.hi : bronze.b), C_HAT);
      B.ell(gx, gy + 0.5, 2.5, 2.0, (x, y, u, v) => (u + v < -0.3 ? '#a5f3fc' : '#22b8cf'), C_HAT);
      B.p(gx - 1, gy - 0.5, '#ffffff', C_ACC);
    }
  } else if (tb === 'halo' || tb === 'twin') {
    for (const side of [-1, 1]) {
      const cx = CX + side * 14.5, cy = headY - 12.5;
      B.ell(cx, cy, 4.2, 4.4, (x, y, u, v) => (tb === 'halo' && u * u + v * v < 0.24 ? hair.xd : (u + v < -0.3 ? hair.hi : hair.b)), C_HAT);
      B.rect(Math.round(cx - side * 1.5 - 1), Math.round(cy + 3), 3, 2, tb === 'halo' ? trim.hi : '#f43f5e', C_ACC);
      B.line(cx - side * 1.5, cy + 5, cx - side * 0.5, cy + 10, tb === 'halo' ? trim.b : '#f43f5e', C_ACC, 2);
    }
  } else if (tb === 'crown' || tb === 'coronet') {
    const C = tb === 'coronet' ? GOLD : JADE;
    B.ell(CX, headY - 13.0, 5.2, 3.6, (x, y, u, v) => (v < -0.3 ? hair.lt : hair.b), C_HAT);
    B.rect(27, Math.round(headY - 17), 10, 6, C.b, C_HAT); B.rect(28, Math.round(headY - 17), 8, 2, C.hi, C_HAT);
    B.rect(27, Math.round(headY - 12), 10, 1, C.dk, C_HAT);
    B.line(21, Math.round(headY - 13.5), 42, Math.round(headY - 13.5), GOLD.hi, C_ACC);
  } else if (tb === 'pony' || tb === 'ribbon') {
    if (hairDef.id === 'ronin_bun') {
      B.ell(CX, headY - 15, 4.5, 3.4, hair.b, C_HAT); B.rect(28, Math.round(headY - 13), 8, 2, '#d4a373', C_ACC);
      B.line(28, headY - 17, 25, headY - 20, hair.lt, C_HAT); B.line(35, headY - 17, 38, headY - 20, hair.b, C_HAT);
    } else {
      B.rect(28, Math.round(headY - 16), 8, 3, tb === 'ribbon' ? '#dc2626' : '#38f9d7', C_ACC);
      B.curveCluster([[42, headY - 13], [48, headY - 4], [47, headY + 8]], k => 3.0 * (1 - k * 0.55), (x, y, u) => (u < 0 ? hair.lt : hair.b), C_HAIRB);
    }
  } else if (tb === 'cloud') {
    B.ell(26, headY - 15.5, 4.2, 3.2, (x, y, u, v) => (u * u + v * v < 0.22 ? hair.xd : (v < -0.3 ? hair.hi : hair.b)), C_HAT);
    B.ell(37, headY - 15.5, 4.2, 3.2, (x, y, u, v) => (u * u + v * v < 0.22 ? hair.xd : (v < -0.3 ? hair.hi : hair.b)), C_HAT);
    B.rect(27, Math.round(headY - 14), 10, 2, GOLD.hi, C_ACC); B.rect(31, Math.round(headY - 15), 2, 2, '#f43f5e', C_ACC);
  } else if (tb === 'tao_bun' || tb === 'pin') {
    B.ell(CX, headY - 15.5, 4.4, 3.4, (x, y, u, v) => (v < -0.3 ? hair.lt : hair.b), C_HAT);
    B.line(22, Math.round(headY - 14), 41, Math.round(headY - 17), tb === 'tao_bun' ? '#d4a373' : JADE.b, C_ACC, 2);
    B.p(42, Math.round(headY - 17), GOLD.hi, C_ACC);
    if (tb === 'tao_bun') B.rect(29, Math.round(headY - 13), 6, 2, '#d4a373', C_ACC);
  } else if (tb === 'cap') {
    B.rect(22, Math.round(headY - 19), 20, 10, robe.b, C_HAT); B.rect(23, Math.round(headY - 19), 9, 9, robe.lt, C_HAT);
    B.rect(21, Math.round(headY - 10), 22, 2, trim.hi, C_ACC); B.rect(31, Math.round(headY - 10), 2, 2, JADE.hi, C_ACC);
  } else if (tb === 'kerchief') {
    const cloth = ramp('#3d7a66', '#102b24', '#c8f0e2');
    B.ell(CX, headY - 11, 13.5, 6.2, (x, y) => (y > headY - 7 ? null : (x < 28 ? cloth.lt : cloth.b)), C_HAT);
    B.rect(19, Math.round(headY - 7), 26, 1, trim.hi, C_ACC);
    B.ell(45, headY - 6.5, 2.4, 2.0, cloth.lt, C_ACC); B.curveCluster([[46, headY - 5], [49, headY + 2]], 1.4, () => cloth.b, C_ACC);
  } else if (tb === 'spiky') {
    for (const [bx, ty, dx] of [[21, -16, -4], [26, -18, -2.5], [31.5, -19, 0], [37, -18, 2.5], [42, -16, 4]]) {
      B.curveCluster([[bx, headY - 10], [bx + dx, headY + ty]], k => 2.2 * (1 - k * 0.65), (x, y, u, v, k) => (k > 0.65 ? hair.lt : hair.b), C_HAT);
    }
  } else if (tb === 'fluff') {
    for (const [cx, cy, r] of [[20, -10, 4.4], [25.5, -14.5, 4.8], [31.5, -15.5, 5.0], [37.5, -14.5, 4.8], [43, -10, 4.4]]) {
      B.ell(cx, headY + cy, r, r * 0.85, (x, y, u, v) => (u + v < -0.3 ? hair.hi : hair.b), C_HAT);
    }
  } else if (tb === 'visor') {
    B.rect(19, Math.round(headY - 8), 26, 2, bronze.hi, C_ACC);
    B.rect(20, Math.round(headY - 7), 24, 2, '#2dd4bf', C_ACC); B.rect(28, Math.round(headY - 7), 8, 2, '#99f6e4', C_ACC);
    B.curveCluster([[43, headY - 7], [47, headY + 4], [45, headY + 14]], k => 2.2 * (1 - k * 0.45), () => hair.b, C_HAIRF);
  } else if (tb === 'circlet' || tb === 'band') {
    const cy = Math.round(headY - 6);
    B.rect(20, cy, 24, 2, GOLD.b, C_ACC); B.rect(21, cy, 12, 1, GOLD.hi, C_ACC);
    if (tb === 'circlet') {
      B.rect(31, cy, 2, 2, eyeGlint, C_ACC);
      if (hairDef.id === 'dragon_circlet') { B.p(25, cy - 1, GOLD.hi, C_ACC); B.p(38, cy - 1, GOLD.hi, C_ACC); }
    }
  } else if (tb === 'none' && hairDef.id === 'long_flowing') {
    const cy = Math.round(headY - 7);
    B.rect(20, cy, 24, 2, trim.b, C_ACC); B.rect(31, cy, 2, 2, GOLD.hi, C_ACC);
  }
}

// ── 64×80 正面（South）3/4 俯视 Q 版组装 ──
function drawChibiSouth64(B, P, wf, wKind) {
  const { lin, hairDef, hair, outDef, robe, trim, inner, iron, cape, bronze, snowFur, porcelain, sk } = P;
  const M = getChibi64Metrics(P, wf);
  const { headY, chinY, bodyTop, waistY, hemY, hwSh, hwWaist, hwHem, sway } = M;
  const CX = 31.5;
  const isXuanjia = lin === 'xuanjia', isKunlun = lin === 'juxiong', isJiou = lin === 'jiou', isLingyu = lin === 'lingyu';
  const faceSk = isJiou ? porcelain : sk;
  const tb = hairDef.topBun;

  // 1) 背后披风 / 流云披帛 / 灵尾 / 波浪长后发
  if (wKind === 'spear' || wKind === 'heavy') {
    drawChibiWeapon64(B, P, wKind, CX + hwSh + 4, bodyTop + M.slLen + 1, 'south');
  }
  if (isXuanjia || outDef.cloak) {
    for (let y = bodyTop + 1; y <= hemY + 1; y++) {
      const k = (y - bodyTop) / Math.max(1, hemY - bodyTop);
      const hw = hwSh + 0.8 + Math.sin(k * 1.8) * 4.5;
      for (let x = Math.round(CX - hw); x <= Math.round(CX + hw); x++) {
        const u = (x - CX - sway * k * 0.5) / hw;
        const pleat = Math.sin(u * 10);
        const drop = Math.round(hemY - 5 * Math.max(0, Math.abs(u) - 0.48) + pleat * 1.2);
        if (y > drop) continue;
        const fold = pleat < -0.45 ? cape.dk : (u > 0.3 ? cape.md : (k < 0.42 ? cape.lt : cape.b));
        B.p(x, y, y === drop ? GOLD.dk : fold, C_BACK);
      }
    }
  }
  if (isLingyu) drawChibiSilkRibbon64(B, P, M, 'south');
  drawChibiTail64(B, P, M, 'south');
  drawTradeKit(B, P, 'south', P.kit, M);
  if (hairDef.backLen >= 3 && tb !== 'band' && tb !== 'short') {
    const endY = hairDef.backLen >= 4 ? hemY - 5 : waistY + 4;
    for (let y = Math.round(headY + 4); y <= endY; y++) {
      const k = (y - headY) / Math.max(1, endY - headY);
      const hw = 13.2 + k * 2.4;
      for (let x = Math.round(CX - hw + sway * k); x <= Math.round(CX + hw + sway * k); x++) {
        if (y > endY - 3 && ((Math.abs(x * 7) % 4) < (y - (endY - 3)) * 1.4)) continue;
        B.p(x, y, x > CX + 6 ? hair.xd : hair.dk, C_HAIRB);
      }
    }
  }

  // 2) 圆润微露小靴尖 + 颈部
  drawChibiBoots64(B, P, M, 'south');
  B.rect(28, chinY - 2, 8, 5, faceSk.b, C_NECK);
  B.rect(33, chinY - 2, 3, 5, faceSk.md, C_NECK);

  // 3) 溜肩收腰上衣 + Y 形宋韵交领右衽
  const mandarin = tb === 'goggles' || isJiou || outDef.id === 'starship_gold';
  for (let y = bodyTop; y <= waistY + 1; y++) {
    const t = y - bodyTop;
    const hw = t < 4
      ? 4.5 + (hwSh - 4.5) * Math.pow(t / 4, 0.56)
      : hwSh + (hwWaist - hwSh) * Math.min(1, (t - 4) / Math.max(1, waistY - bodyTop - 3));
    const xL = Math.ceil(CX - hw), xR = Math.floor(CX + hw);
    for (let x = xL; x <= xR; x++) {
      const ex = x - CX;
      let c = robe.b, tag = C_ROBE;
      if (t <= 1 && Math.abs(ex) > 3.5) c = robe.hi;
      else if (ex < -hw + 3.0) c = robe.lt;
      else if (ex > hw - 2.0) c = robe.dk;
      else if (ex > hw - 4.0) c = robe.md;
      if (!mandarin) {
        const O = CX + 3.8 - t * 0.65, U = CX - 3.8 + t * 0.55;
        if (x >= O - 0.5 && x <= O + 1.5) { c = x < O + 0.4 ? trim.hi : trim.b; tag = C_COLLAR; }
        else if (t < 6 && x <= U + 0.5 && x >= U - 1.5) { c = x > U - 0.4 ? trim.lt : trim.b; tag = C_COLLAR; }
        else if (t < 6 && x > U && x < O) { c = x > CX + 1 ? inner.md : inner.b; tag = C_COLLAR; }
      }
      B.p(x, y, c, tag);
    }
  }
  if (mandarin) {
    B.rect(27, bodyTop - 1, 10, 3, trim.b, C_COLLAR); B.rect(28, bodyTop - 1, 8, 1, trim.hi, C_COLLAR);
    B.line(32, bodyTop + 2, 36, waistY, trim.b, C_COLLAR, 1);
  }

  // 4) A 字波浪垂褶汉服弧形下摆（3~4 色干净色块，零方砖！）
  for (let y = waistY + 1; y <= hemY; y++) {
    const k = (y - waistY) / Math.max(1, hemY - waistY);
    const hw = hwWaist + (hwHem - hwWaist) * Math.pow(k, 0.88);
    const cx = CX + sway * k * k;
    const xL = Math.ceil(cx - hw), xR = Math.floor(cx + hw);
    for (let x = xL; x <= xR; x++) {
      const ex = x - cx;
      const curveBot = hemY - 1.2 + Math.cos((ex / Math.max(1, hw)) * Math.PI * 0.5) * 1.4;
      if (y > curveBot) continue;
      const isTrim = y >= curveBot - 1.6;
      const fold = Math.sin(ex * 0.55 - sway * 0.3);
      let c = robe.b, tag = C_SKIRT;
      if (isTrim) { c = y < curveBot - 0.7 ? trim.hi : trim.b; tag = C_ACC; }
      else {
        if (Math.abs(ex - (-1.2 + k * 2.0)) < 0.7) c = robe.dk;
        else if (ex < -hw + 2.8) c = robe.lt;
        else if (ex > hw - 2.2) c = robe.dk;
        else if (ex > hw - 4.4 || fold < -0.62) c = robe.md;
        else if (fold > 0.62 && ex < 3) c = robe.lt;
      }
      B.p(x, y, c, tag);
    }
  }

  // 5) 3D 弧形束腰带 + 翠玉扣 + 随风宫绦
  for (let x = Math.round(CX - hwWaist - 0.6); x <= Math.round(CX + hwWaist + 0.6); x++) {
    const u = (x - CX) / Math.max(1, hwWaist + 0.6);
    const sag = Math.round(Math.cos(u * Math.PI * 0.5) * 1.2);
    B.p(x, waistY - 1 + sag, trim.hi, C_SASH);
    B.p(x, waistY + sag, u > 0.4 ? trim.md : trim.b, C_SASH);
    B.p(x, waistY + 1 + sag, trim.dk, C_SASH);
  }
  B.rect(30, waistY - 1, 4, 4, GOLD.b, C_ACC); B.rect(31, waistY, 2, 2, '#38f9d7', C_ACC); B.p(31, waistY, '#ffffff', C_ACC);
  B.line(31, waistY + 3, 30 + Math.round(sway * 1.2), hemY - 3, trim.hi, C_SASH, 1);

  // 6) 20 套服饰细部 & 灵裔专属胸肩甲饰
  drawChibiOutfitMotif64(B, P, M, 'south');
  if (isXuanjia) {
    B.rect(Math.round(CX - hwSh), bodyTop, Math.round(hwSh * 2), 4, cape.b, C_COLLAR);
    B.ell(CX - hwSh + 3.2, bodyTop + 2.4, 1.8, 1.8, GOLD.hi, C_ACC);
    B.ell(CX + hwSh - 3.2, bodyTop + 2.4, 1.8, 1.8, GOLD.b, C_ACC);
    B.line(CX - hwSh + 5, bodyTop + 3, CX + hwSh - 5, bodyTop + 3, GOLD.b, C_ACC);
  } else if (isKunlun) {
    for (let x = Math.round(CX - hwSh - 2.5); x <= Math.round(CX + hwSh + 2.5); x++) {
      const tuft = Math.round(Math.sin(x * 0.6) * 1.6 + ((x * 5) % 2));
      for (let y = bodyTop - 1; y <= bodyTop + 5 + tuft; y++) B.p(x, y, y <= bodyTop ? snowFur.hi : (y >= bodyTop + 4 + tuft ? snowFur.md : snowFur.b), C_ACC);
    }
    B.rect(Math.round(CX - hwWaist - 1), waistY - 1, Math.round(hwWaist * 2 + 2), 4, bronze.b, C_SASH);
    B.rect(29, waistY - 1, 6, 4, JADE.b, C_ACC); B.rect(30, waistY, 2, 1, JADE.hi, C_ACC);
  } else if (isJiou) {
    B.ell(CX, bodyTop + 5.5, 3.4, 3.4, (x, y, u, v) => (u + v < -0.25 ? bronze.hi : bronze.b), C_ACC);
    B.ell(CX, bodyTop + 5.5, 2.2, 2.2, '#10242c', C_ACC);
    B.ell(CX, bodyTop + 5.5, 1.5, 1.5, P.jiouIris, C_ACC); B.p(31, bodyTop + 5, '#ffffff', C_ACC);
  }

  // 7) 曲线广袖与小手 + 护肩
  drawChibiSleeveSouth64(B, P, M, -1, false);
  drawChibiSleeveSouth64(B, P, M, 1, false);
  if ((outDef.armor || tb === 'helm') && !isKunlun && !isXuanjia) {
    for (const side of [-1, 1]) {
      B.ell(CX + side * (hwSh - 0.5), bodyTop + 2.2, 4.4, 2.8, (x, y, u, v) => (v < -0.35 ? iron.hi : (v > 0.45 ? iron.dk : iron.b)), C_ACC);
    }
  }

  // 8) 3/4 俯视大头、萌眸与发冠
  drawChibiHeadSouth64(B, P, M);

  // 9) 前景手持兵器
  if (wKind === 'sword' || wKind === 'bow' || wKind === 'gun') {
    drawChibiWeapon64(B, P, wKind, CX + hwSh + 3.2, bodyTop + M.slLen + 1, 'south');
  }
}

// ── 64×80 成熟日式/国风像素 RPG 侧面横颜单眼点阵（5×6，后眼白+前虹膜清晰直视前方！） ──
// 列 0..4 为「后 -> 前」顺序，配合 s = +1 (东) / -1 (西) 自动朝向行进方向！
const CHIBI_EYE_SIDE_64 = {
  monocle: ['.lll.', 'LLLLL', 'wDHPI', '.sIig', '..ggl', '.....'],
  lotus:   ['.lll.', 'LLLLl', 'wDHIw', 'sIPPs', '.igg.', '..ll.'],
  lynx:    ['L....', '.LLLl', '.wHPI', '.siPI', '..gPg', '...l.'],
  wry:     ['.....', '...ll', 'LLLLL', '.sHPs', '..igl', '...l.'],
  starlit: ['.LLL.', 'LDDDL', 'wHGGI', 'wIGPG', 'siGGg', '.liil'],
  star: [
    '.LLLL',
    'wDDIL',
    'wHPDI',
    'wDIIP',
    '.sggi',
    '..ll.',
  ],
  starFem: [
    'lLLLL',
    'wDDIL',
    'wHPDI',
    'wDIIP',
    '.sggi',
    '..ll.',
  ],
  phoenix: [
    'LL...',
    '.LLLL',
    'wHPIL',
    'sDIIP',
    '..ggi',
    '.....',
  ],
  martial: [
    'LLLLL',
    'wDDDL',
    'wHPPI',
    '.sDIi',
    '..ll.',
    '.....',
  ],
  gentle: [
    '..LLL',
    'lLDDL',
    'wHPDI',
    'wDIIP',
    'lsggi',
    '..ll.',
  ],
  innocent: [
    '.LLLL',
    'LDDDL',
    'wHPDI',
    'wHPPI',
    'sDgih',
    '.sgg.',
  ],
  fierce: [
    'LLLL.',
    'wwDDw',
    'wwHPw',
    'ssDIs',
    '..ll.',
    '.....',
  ],
  calm: [
    '.....',
    'lLLLL',
    'wHPDI',
    '.sggi',
    '..ll.',
    '.....',
  ],
  spirit: [
    '.LLLL',
    'wDGIL',
    'wHPCI',
    'wDIPG',
    '.sCCi',
    '..ll.',
  ],
  zen: [
    '.....',
    '.....',
    'lLLLL',
    '.llll',
    '.....',
    '.....',
  ],
  crescent: [
    '.....',
    '.LLL.',
    'L..lL',
    '.....',
    '.....',
    '.....',
  ],
  deep: [
    '.LLLL',
    'wDDDL',
    'wDPDD',
    'wIPPI',
    '.sgHi',
    '..ll.',
  ],
};

function drawChibiEyesSide34_64(B, eyeDef, pal, isFem, ey, s) {
  const CX = 31.5;
  const xOf = dx => Math.round(CX + s * dx);
  const eid = eyeDef.id;
  const pat = eid === 'star' ? (isFem ? CHIBI_EYE_SIDE_64.starFem : CHIBI_EYE_SIDE_64.star)
    : (CHIBI_EYE_SIDE_64[eid] || (isFem ? CHIBI_EYE_SIDE_64.starFem : CHIBI_EYE_SIDE_64.star));
  const isClosed = eid === 'zen' || eid === 'crescent';

  // 经典横颜单主眸：置于侧脸中前部 dx = +2.4 .. +6.4，眼白在后、虹膜在前，视线坚定直视左/右！
  // 统一屏幕左上受光：朝东(s=+1)高光居 i=1..2，朝西(s=-1)高光居屏幕左侧 i=2..3
  const hiColIdx = s > 0 ? 1 : 2;
  for (let r = 0; r < pat.length; r++) {
    for (let i = 0; i < pat[r].length; i++) {
      const ch = pat[r][i];
      if (ch === '.') continue;
      let col = pal[ch];
      if (!isClosed && eid !== 'fierce' && r === 2 && i === hiColIdx) col = '#ffffff';
      B.p(xOf(2.4 + i), ey + r, col, C_EYE);
    }
  }
}

function drawChibiSide34_64(B, P, wf, wKind, dir = 'east') {
  const { isFem, lin, sk, hairDef, hair, browDef, eyeDef, eyeColDef, eyeGlint, jiouIris, feat, outDef, robe, trim, inner, iron, maskIron, cape, bronze, foxFur, tigerFur, snowFur, horn, plume, porcelain } = P;
  const M = getChibi64Metrics(P, wf);
  const { headY, chinY, bodyTop, waistY, hemY, hwSh, hwWaist, w4, sway, face } = M;
  const CX = 31.5;
  const s = dir === 'east' ? 1 : -1;
  const xOf = dx => CX + s * dx;
  const tb = hairDef.topBun;
  const isXuanjia = lin === 'xuanjia', isKunlun = lin === 'juxiong', isJiou = lin === 'jiou', isLingyu = lin === 'lingyu';
  const isCowl = tb === 'cowl', isHat = tb === 'hat_cone', isShaved = tb === 'band', isShortCrop = tb === 'short';
  const faceSk = isJiou ? porcelain : sk;
  const wAdd = (hwSh - 9.8) * 0.42 + (hwWaist - 7.8) * 0.28;
  const charRightIsNear = dir === 'east';

  // 1) 背后披风 / 流云仙帛 / 蓬松灵尾 / 远侧前探广袖 / 侧面错位双靴
  if (isXuanjia || outDef.cloak) {
    // 侧身披风收在鞋跟之上，慢步时鞋底与后摆仍能分开辨认。
    for (let y = bodyTop + 1; y <= hemY; y++) {
      const k = (y - bodyTop) / Math.max(1, hemY - bodyTop);
      const xA = Math.round(xOf(-6.2 - k * (7.2 + Math.abs(sway))));
      const xB = Math.round(xOf(-1.2 - k * 1.2));
      const lo = Math.min(xA, xB), hi = Math.max(xA, xB);
      const edgeX = s > 0 ? lo : hi;
      for (let x = lo; x <= hi; x++) B.p(x, y, (x === edgeX || y >= hemY - 1) ? GOLD.md : cape.b, C_BACK);
    }
  }
  if (isLingyu) drawChibiSilkRibbon64(B, P, M, dir);
  drawChibiTail64(B, P, M, dir);
  drawTradeKit(B, P, dir, P.kit, M);
  drawChibiSleeveSide34_64(B, P, M, dir, true);
  drawChibiBoots64(B, P, M, dir);

  // 远侧平行兽耳 / 龙角 / 双环仙髻（置于后发层，绝不向前戳出额头！）
  if (!isCowl && !isHat) {
    if (tb === 'halo' || tb === 'twin') {
      B.ell(xOf(-2.2), headY - 14.2, 3.3, 3.4, (x, y, u, v) => (tb === 'halo' && u * u + v * v < 0.2 ? hair.xd : hair.dk), C_HAIRB);
    }
    if (lin === 'fox_yaoxiu') {
      B.curveCluster(
        [[xOf(1.6), headY - 9.2], [xOf(0.4), headY - 13.5], [xOf(-0.6), headY - 17.4]],
        k => [2.4 * (1 - k * 0.65) + 0.4, 1.8 * (1 - k * 0.55) + 0.4],
        (x, y, u, v, k) => (k > 0.72 ? '#fff8f0' : foxFur.md),
        C_HAIRB
      );
    } else if (lin === 'tiger_yaoxiu') {
      B.ell(xOf(1.4), headY - 11.4, 2.6, 2.5, (x, y, u, v) => (v < -0.35 ? '#221810' : tigerFur.md), C_HAIRB);
    } else if (lin === 'dragon_born') {
      B.curveCluster(
        [[xOf(3.0), headY - 11.0], [xOf(-2.6), headY - 15.8], [xOf(-7.6), headY - 20.6]],
        k => 1.55 * (1 - k * 0.55),
        (x, y, u, v, k) => (k > 0.65 ? horn.lt : horn.md),
        C_HAIRB
      );
    }
  }

  // 曲线 S 形侧后垂发（柔顺自然，随步态轻摆）
  if (!isShaved && !isShortCrop && !isCowl && hairDef.backLen >= 2) {
    const endY = hairDef.backLen >= 4 ? hemY - 5 : (hairDef.backLen >= 3 ? waistY + 4 : bodyTop + 6);
    B.curveCluster(
      [[xOf(-9.2), headY + 2], [xOf(-12.2), headY + 11], [xOf(-13.2 - Math.abs(sway) * 0.7), endY - 4], [xOf(-11.4 - Math.abs(sway)), endY]],
      k => [4.8 * (1 - k * 0.45), 3.4 * (1 - k * 0.4)],
      (x, y, u, v, k) => (k > 0.78 || x > CX + 4 ? hair.dk : (x < CX - 8 ? hair.lt : hair.b)),
      C_HAIRB
    );
  }

  // 2) 细巧颈部 + 微侧立体汉服上身（交领右衽真手性 + A 字裙摆）
  const nA = Math.round(xOf(-3.8)), nB = Math.round(xOf(2.0));
  B.rect(Math.min(nA, nB), chinY - 2, Math.abs(nB - nA) + 1, 5, faceSk.b, C_NECK);
  B.rect(Math.max(nA, nB) - 2, chinY - 2, 3, 5, faceSk.md, C_NECK);

  const mandarin = tb === 'goggles' || isJiou || outDef.id === 'starship_gold';
  for (let y = bodyTop; y <= waistY + 1; y++) {
    const t = y - bodyTop, k = Math.min(1, t / Math.max(1, waistY - bodyTop));
    const sh = t < 3 ? Math.pow(t / 3, 0.55) : 1;
    const dxL = -(6.2 + wAdd) * sh + k * 0.8;
    const belly = Math.max(0, hwWaist - 9) * 0.55 * Math.sin(k * Math.PI);
    const dxR = (6.8 + wAdd) * sh - k * 0.8 + belly;
    const xA = Math.round(xOf(dxL)), xB = Math.round(xOf(dxR));
    const lo = Math.min(xA, xB), hi = Math.max(xA, xB);
    for (let x = lo; x <= hi; x++) {
      const dx = (x - CX) * s;
      let c = robe.b, tag = C_ROBE;
      if (t <= 1) c = robe.hi;
      else if (x >= hi - 1) c = robe.dk;
      else if (x <= lo + 2) c = robe.lt;
      // 微侧汉服交领右衽：角色左襟恒压右襟！
      if (!mandarin && t <= 9) {
        const leftL = s > 0 ? (6.0 - t * 0.60) : (0.2 + t * 0.54);
        const rightL = s > 0 ? (0.0 + t * 0.48) : (5.8 - t * 0.48);
        const dL = Math.abs(dx - leftL), dR = Math.abs(dx - rightL);
        const inV = s > 0 ? (dx > rightL && dx < leftL) : (dx > leftL && dx < rightL);
        if (dL < 1.25) { c = dx < leftL ? trim.hi : trim.b; tag = C_COLLAR; }
        else if (t < 6.8 && dR < 1.05) { c = trim.md; tag = C_COLLAR; }
        else if (t < 6.0 && inV) { c = inner.b; tag = C_COLLAR; }
      } else if (mandarin && t <= 1) {
        c = trim.hi; tag = C_COLLAR;
      }
      B.p(x, y, c, tag);
    }
  }
  const strideOpen = (w4 === 1 || w4 === 3 ? 2.8 * M.pace : 0.9) + (M.hwHem - 12.4) * 0.4;
  for (let y = waistY + 1; y <= hemY; y++) {
    const k = (y - waistY) / Math.max(1, hemY - waistY);
    const dxL = -(5.6 + wAdd * 0.5) - (3.4 + strideOpen) * k;
    const dxR = (6.2 + wAdd * 0.5) + (2.8 + strideOpen) * k;
    const xA = Math.round(xOf(dxL)), xB = Math.round(xOf(dxR));
    const lo = Math.min(xA, xB), hi = Math.max(xA, xB);
    const isTrim = y >= hemY - 2;
    for (let x = lo; x <= hi; x++) {
      const c = isTrim ? (y === hemY - 2 ? trim.hi : trim.b) : (x >= hi - 2 ? robe.dk : (x <= lo + 2 ? robe.lt : robe.b));
      B.p(x, y, c, isTrim ? C_ACC : C_SKIRT);
    }
  }
  // 侧面束腰带 + 胸前金扣 + 侧面垂玉佩
  const sA = Math.round(xOf(-6.2 - wAdd * 0.4)), sB = Math.round(xOf(6.8 + wAdd * 0.4));
  B.rect(Math.min(sA, sB), waistY - 1, Math.abs(sB - sA) + 1, 3, trim.b, C_SASH);
  B.rect(Math.min(sA, sB), waistY - 1, Math.abs(sB - sA) + 1, 1, trim.hi, C_SASH);
  B.rect(Math.round(xOf(3.8)) - 1, waistY - 1, 3, 4, GOLD.hi, C_ACC);
  B.rect(Math.round(xOf(-0.2)) - 1, waistY + 2, 3, 4, JADE.b, C_ACC); B.p(xOf(-0.2), waistY + 2, JADE.hi, C_ACC);
  drawChibiOutfitMotif64(B, P, M, dir);

  if (isXuanjia) {
    const cA = Math.round(xOf(-6.8)), cB = Math.round(xOf(7.0));
    B.rect(Math.min(cA, cB), bodyTop, Math.abs(cB - cA) + 1, 4, cape.b, C_COLLAR);
    B.ell(xOf(-2.4), bodyTop + 2.4, 1.7, 1.7, GOLD.hi, C_ACC);
    B.ell(xOf(5.4), bodyTop + 2.4, 1.4, 1.5, GOLD.b, C_ACC);
  } else if (isKunlun) {
    const fA = Math.round(xOf(-7.8)), fB = Math.round(xOf(7.8));
    for (let x = Math.min(fA, fB); x <= Math.max(fA, fB); x++) {
      const tuft = Math.round(Math.sin(x * 0.6) * 1.4);
      for (let y = bodyTop - 1; y <= bodyTop + 5 + tuft; y++) B.p(x, y, y <= bodyTop ? snowFur.hi : snowFur.b, C_ACC);
    }
    B.rect(Math.min(sA, sB), waistY - 1, Math.abs(sB - sA) + 1, 4, bronze.b, C_SASH);
    B.rect(Math.round(xOf(3.5)) - 2, waistY - 1, 5, 4, JADE.b, C_ACC);
  } else if (isJiou) {
    B.ell(xOf(3.6), bodyTop + 5.5, 2.7, 3.0, (x, y, u, v) => (u + v < -0.2 ? bronze.hi : bronze.b), C_ACC);
    B.ell(xOf(3.9), bodyTop + 5.5, 1.6, 1.8, jiouIris, C_ACC); B.p(xOf(3.9), bodyTop + 5, '#ffffff', C_ACC);
    B.rect(Math.min(sA, sB) + 1, bodyTop + 1, Math.abs(sB - sA) - 2, 1, bronze.hi, C_ACC);
  }

  // 3) 前景近侧曲线广袖 + 护肩（居中于侧肩，轮廓锐利立体！）
  drawChibiSleeveSide34_64(B, P, M, dir, false);
  if ((outDef.armor || tb === 'helm') && !isKunlun && !isXuanjia) {
    B.ell(xOf(-1.6), bodyTop + 2.4, 4.2, 2.7, (x, y, u, v) => (v < -0.35 ? iron.hi : iron.b), C_ACC);
    B.ell(xOf(6.0), bodyTop + 2.2, 2.5, 2.0, iron.md, C_ACC);
  }

  // 4) 日系/国风萌系 Q 版横颜侧脸轮廓（圆润 1:1 颅形 + 精致 1.5px 俏鼻尖 + 柔圆下巴 + 居中耳位！）
  const faceCY = headY + 4.8;
  const profileWidth = (face.rx - 11) * 0.61;
  const fRy = face.ry + 0.3;
  for (let y = Math.floor(faceCY - fRy - 1); y <= Math.ceil(chinY); y++) {
    const v = (y - faceCY) / fRy;
    if (v < -1.05 || y > chinY) continue;
    const ny = Math.max(-0.98, Math.min(0.98, v));
    const ellW = Math.sqrt(Math.max(0, 1 - ny * ny));
    // 后缘随圆润后颅延展至 dx=-8.8；前缘雕塑出额头 -> 俏鼻尖 -> 微收唇窝 -> 圆润萌下巴！
    let dxBack = -8.6 * ellW;
    let dxFront = 8.4 * ellW;
    if (v > -0.35 && v < 0.05) {
      // 额眉略平滑微收
      dxFront = Math.min(dxFront, 8.2);
    } else if (v >= 0.05 && v < 0.52) {
      // 软萌 Q 版小鼻尖前探 1.5px (dx ≈ +9.4)
      const noseBell = Math.exp(-(((v - 0.31) / 0.14) ** 2));
      dxFront = 8.0 + noseBell * (face.nose + (P.f.bridge - 1.5) * 0.25);
    } else if (v >= 0.52) {
      // 鼻下微收唇窝 -> 圆软下巴 -> 平滑收入咽喉
      const k = Math.min(1, (v - 0.52) / 0.52);
      const chinRound = Math.pow(Math.max(0, 1 - Math.pow(k, face.jawPow * 0.85 + 0.5)), 0.52);
      dxFront = 1.6 + 6.4 * chinRound;
      dxBack = -8.2 * Math.pow(Math.max(0, 1 - k * 0.82), 0.55);
    }
    dxFront += profileWidth + (face.flare || 0) * Math.max(0, 1 - Math.abs(v - 0.63) * 4);
    const xA = Math.round(xOf(dxBack)), xB = Math.round(xOf(dxFront));
    const lo = Math.min(xA, xB), hi = Math.max(xA, xB);
    for (let x = lo; x <= hi; x++) {
      const dx = (x - CX) * s;
      let col = faceSk.b;
      if (y >= chinY - 1 || (v > 0.72 && dx < 3.5)) col = faceSk.md;
      else if (dx > dxFront - 1.3 && v > -0.1 && v < 0.65) col = s < 0 ? faceSk.hi : faceSk.md;
      else if (x < CX - 3 && v < 0.4) col = faceSk.hi;
      else if (x > CX + 6 && v > 0.55) col = faceSk.md;
      B.p(x, y, col, C_SKIN);
    }
  }
  // 居中侧耳（位于头颅纵轴中后部 dx=-2.2，前脸与后脑 1:1 饱满协调！兽耳族不画人耳）
  if (lin !== 'fox_yaoxiu' && lin !== 'tiger_yaoxiu') {
    B.ell(xOf(-2.2), headY + 6.2, 1.9, 2.5, (x, y, u) => (x < CX ? faceSk.hi : faceSk.b), C_SKIN);
    B.p(xOf(-2.0), headY + 6.4, faceSk.md, C_SKIN);
  }

  // 5) 全 14 眉形单侧眉 + 横颜 5×6 萌眸 + 柔润腮红 + 精致侧唇影 + 灵裔面印
  const ey = Math.round(headY + 4.4);
  const by = Math.round(headY + 2.4);
  const browCol = isFem ? mix(hair.dk, faceSk.md, 0.25) : hair.xd;
  const bid = browDef.id;
  if (BRUSH_STAMPS[bid]) {
    stampBrow(B, bid, by, browCol, i => xOf(2 + i));
  } else if (bid === 'sword') {
    B.line(xOf(2.0), by - 1, xOf(7.2), by + 1, browCol, C_EYE);
  } else if (bid === 'willow') {
    B.line(xOf(2.0), by + 1, xOf(4.8), by, browCol, C_EYE); B.line(xOf(4.8), by, xOf(7.2), by + 1, browCol, C_EYE);
  } else if (bid === 'heroic') {
    B.rect(Math.min(xOf(2.0), xOf(7.0)), by - 1, 6, 2, browCol, C_EYE);
  } else if (bid === 'stern') {
    B.line(xOf(2.0), by - 1, xOf(7.2), by + 1, browCol, C_EYE, 2);
  } else if (bid === 'dot') {
    B.rect(Math.round(xOf(4.6)) - 1, by, 3, 2, browCol, C_EYE);
  } else if (bid === 'arched') {
    B.line(xOf(2.0), by + 1, xOf(4.6), by - 1, browCol, C_EYE); B.line(xOf(4.6), by - 1, xOf(7.2), by, browCol, C_EYE);
  } else if (bid === 'elder') {
    B.line(xOf(1.6), by + 1, xOf(7.2), by - 1, browCol, C_EYE); B.p(xOf(1.6), by + 2, hair.lt, C_EYE);
  } else if (bid === 'scarred') {
    B.rect(Math.min(xOf(2.0), xOf(4.0)), by, 3, 1, browCol, C_EYE);
    B.rect(Math.min(xOf(5.8), xOf(7.4)), by - 1, 2, 1, browCol, C_EYE);
  } else if (bid === 'flame') {
    B.line(xOf(1.8), by - 2, xOf(7.2), by + 1, browCol, C_EYE);
    B.line(xOf(2), by, xOf(5), by, browCol, C_EYE);
    B.p(xOf(4), by - 2, browCol, C_EYE);
  } else {
    B.line(xOf(2.2), by, xOf(7.2), by, browCol, C_EYE);
  }

  const irisHex = isJiou ? jiouIris : eyeColDef.hex;
  const pal = makeChibiEyePal(irisHex, isFem ? '#1a1024' : '#100c1c', faceSk.b);
  drawChibiEyesSide34_64(B, eyeDef, pal, isFem, ey, s);

  if (!isXuanjia) {
    const blushA = isFem ? (isJiou ? 0.25 : 0.44) : 0.16;
    B.rect(Math.round(xOf(2.2)) - 1, ey + 5, 3, 2, faceSk.blush, C_SKIN, blushA);
    if (eyeDef.id === 'crescent') {
      B.rect(Math.round(xOf(6.8)) - 1, ey + 7, 2, 1, mix(faceSk.dk, '#b84058', 0.45), C_SKIN);
    } else if (isFem) {
      B.p(xOf(7.2), ey + 7, mix(faceSk.b, '#d46878', 0.45), C_SKIN);
    } else {
      B.p(xOf(7.2), ey + 7, faceSk.md, C_SKIN, 0.58);
    }
  }
  if (lin === 'fox_yaoxiu') {
    B.p(xOf(1.6), ey + 1, '#c83448', C_ACC);
  } else if (lin === 'tiger_yaoxiu') {
    B.rect(Math.round(xOf(7.2)) - 1, by - 2, 3, 1, '#221810', C_ACC); B.p(xOf(7.4), by - 1, '#221810', C_ACC);
    B.s(xOf(1.8), ey + 6, '#221810', C_ACC, 0.72);
  } else if (isLingyu) {
    B.p(xOf(7.4), by - 2, '#ffffff', C_ACC); B.p(xOf(7.4), by - 1, '#58e8dc', C_ACC);
  } else if (isKunlun) {
    B.rect(Math.round(xOf(7.4)) - 1, by - 2, 2, 3, GOLD.hi, C_ACC);
    B.line(xOf(0.8), ey + 5, xOf(3.8), ey + 6, GOLD.hi, C_ACC);
  } else if (isJiou) {
    B.p(xOf(7.4), by - 2, GOLD.hi, C_ACC); B.p(xOf(7.4), by - 1, '#58f8ec', C_ACC);
    B.line(xOf(0.5), ey + 5, xOf(2.5), chinY - 2, GOLD.b, C_ACC);
  } else if (isXuanjia) {
    const mA = Math.round(xOf(-1.2)), mB = Math.round(xOf(8.8));
    B.rect(Math.min(mA, mB), ey + 4, Math.abs(mB - mA) + 1, 6, maskIron.b, C_ACC);
    B.rect(Math.min(mA, mB) + 1, ey + 10, Math.abs(mB - mA) - 2, 2, maskIron.dk, C_ACC);
    B.rect(Math.min(mA, mB), ey + 4, Math.abs(mB - mA) + 1, 1, GOLD.hi, C_ACC);
    B.p(xOf(2.8), ey + 7, GOLD.hi, C_ACC); B.p(xOf(6.2), ey + 7, GOLD.hi, C_ACC);
  }

  // 面饰（贴合前下颌曲线，并严格遵守解剖左右侧手性！）
  if (!isXuanjia && (feat.id === 'full_beard' || feat.id === 'sage_whiskers' || feat.id === 'goatee')) {
    const bStart = feat.id === 'goatee' ? 5.2 : 1.8;
    const bEnd = 8.4;
    const bH = feat.id === 'sage_whiskers' ? 10 : 5;
    for (let dy = 0; dy < bH; dy++) {
      const k = dy / Math.max(1, bH - 1);
      const x1 = Math.round(xOf(bStart + k * 2.2)), x2 = Math.round(xOf(bEnd - k * 0.8));
      B.rect(Math.min(x1, x2), ey + 6 + dy, Math.abs(x2 - x1) + 1, 1, dy >= bH - 2 ? hair.dk : hair.b, C_HAIRF);
    }
  } else if (feat.id === 'eyepatch') {
    if (charRightIsNear) {
      B.rect(Math.round(xOf(4.2)) - 3, ey, 6, 5, '#181824', C_ACC);
      B.line(xOf(-9.0), ey + 1, xOf(8.0), ey + 1, '#27273a', C_ACC);
    } else {
      // 左脸可见时仅露过额绑带，严守不镜像手性
      B.line(xOf(-9.0), ey + 1, xOf(8.2), ey - 1, '#27273a', C_ACC);
    }
  } else if (feat.id === 'cheek_scar' && !isXuanjia && charRightIsNear) {
    B.line(xOf(1.2), ey + 4, xOf(4.6), ey + 8, '#9f1239', C_ACC);
  } else if (feat.id === 'tear_mole' && !charRightIsNear) {
    B.rect(Math.round(xOf(4.6)), ey + 5, 2, 1, '#241820', C_ACC);
  } else if (!isXuanjia && feat.id === 'veil') {
    const vA = Math.round(xOf(-1.2)), vB = Math.round(xOf(8.8));
    B.rect(Math.min(vA, vB), ey + 5, Math.abs(vB - vA) + 1, chinY - (ey + 5), robe.lt, C_ACC);
    B.rect(Math.min(vA, vB), ey + 5, Math.abs(vB - vA) + 1, 1, trim.hi, C_ACC);
  } else if (!isXuanjia && feat.id === 'war_paint') {
    B.rect(Math.round(xOf(2.4)) - 1, ey + 5, 4, 2, '#dc2626', C_ACC);
  } else if (!isXuanjia && feat.id === 'cyber_line' && !charRightIsNear) {
    B.line(xOf(1.2), ey + 5, xOf(4.6), ey + 5, '#38f9d7', C_ACC);
    B.line(xOf(4.6), ey + 5, xOf(4.6), ey + 8, '#38f9d7', C_ACC);
    B.p(xOf(4.6), ey + 8, '#ffffff', C_ACC);
  } else if (!isXuanjia && feat.id === 'stubble') {
    for (let dx = 2; dx <= 7; dx += 2) B.p(xOf(dx), chinY - 2, '#524954', C_SKIN, 0.45);
  }

  // 6) 1:1 饱满圆润侧颅秀发 + 9 种柔和侧刘海（crownCX=-2.4，完整包裹饱满后脑勺！）
  if (!isShaved && !isShortCrop) {
    const crownCY = headY - 2.0;
    const crownCX = xOf(-2.4);
    const rxH = 12.8, ryH = 12.0;
    const bg = hairDef.bangs || 'parted';
    const clearCenter = lin === 'tiger_yaoxiu' || isLingyu || isKunlun || isJiou;
    let locks;
    if (bg === 'none') locks = [[-1.5, headY + 4.5, 1.3], [8.8, headY + 1.5, 1.6]];
    else if (bg === 'full') locks = [[-0.8, headY + 4.5, 1.1], [2.4, headY + 2.4, 1.1], [5.4, headY + 2.2, 1.1], [8.6, headY + 2.6, 1.2]];
    else if (bg === 'swept') locks = [[-0.8, headY + 4.2, 1.1], [3.2, headY + 2.0, 1.2], [7.8, headY + 3.2, 1.2]];
    else if (bg === 'jagged') locks = [[-0.8, headY + 4.5, 1.2], [2.4, headY + 3.0, 1.5], [5.6, headY + 1.8, 1.5], [8.8, headY + 3.2, 1.3]];
    else if (bg === 'wispy') locks = [[-0.8, headY + 4.6, 1.2], [4.2, headY + 2.0, 1.8], [8.6, headY + 3.0, 1.4]];
    else locks = [[-0.8, headY + 4.6, 1.1], [2.6, headY + 2.2, 1.5], [8.2, headY + 2.8, 1.4]];
    if (clearCenter) locks = locks.filter(([ldx]) => ldx < 5.2);
    const baseCut = bg === 'none' ? headY - 1.4 : headY - 0.2;
    const isShortSide = hairDef.backLen <= 1;

    for (let x = Math.floor(crownCX - rxH); x <= Math.ceil(crownCX + rxH); x++) {
      const dx = (x - CX) * s;
      let b1 = baseCut, b2 = -99;
      for (const [ldx, ty, sl] of locks) {
        const v = ty - Math.abs(dx - ldx) * sl;
        if (v > b1) { b2 = b1; b1 = v; } else if (v > b2) b2 = v;
      }
      if (dx > 1 && dx <= 8) b1 = Math.min(b1, headY - 0.7);
      // 耳后饱满后脑发区 (dx < -3.4) 圆润下垂至枕骨
      if (dx < -3.4) {
        const maxDrop = isShortSide ? (headY + 9.4) : (headY + 12.2);
        const backDrop = maxDrop - Math.max(0, (-dx - (isShortSide ? 11.2 : 12.6))) * 2.2;
        if (backDrop > b1) { b2 = -99; b1 = backDrop; }
      }
      for (let y = Math.floor(crownCY - ryH); y <= Math.ceil(b1); y++) {
        const nx = (x - crownCX) / rxH, ny = (y - crownCY) / ryH;
        const inE = nx * nx + ny * ny <= 1;
        if (!(inE || (y >= crownCY && Math.abs(x - crownCX) <= rxH - 0.5))) continue;
        let c = hair.b;
        const ringY = crownCY - ryH * 0.42 + nx * nx * 3.6;
        if (x > CX + 5) c = hair.md;
        else if (x < CX - 6 && ny < 0.15) c = hair.lt;
        if (Math.abs(y - ringY) < 1.05 && Math.abs(nx) < 0.74 && Math.abs(x - 31) > 1) c = hair.hi;
        else if (Math.abs(y - ringY) < 2.0 && Math.abs(nx) < 0.68 && c === hair.b) c = hair.lt;
        if (b1 - y <= 1.0) c = hair.md;
        if (b2 > -90 && Math.abs(b1 - b2) < 1.8 && b1 - y < 4.5) c = hair.dk;
        if (nx * nx + ny * ny > 0.85 && x > CX + 2) c = hair.dk;
        B.p(x, y, c, C_HAIRF);
      }
    }
    // 近侧温柔耳前垂鬓（优雅框住侧颊，随步态轻摆！）
    const sLen = hairDef.backLen >= 4 ? 17 : (hairDef.backLen >= 3 ? 14 : (hairDef.backLen >= 2 ? 10 : 6));
    B.curveCluster(
      [[xOf(-0.2), headY + 4], [xOf(-0.8), headY + 4 + sLen * 0.55], [xOf(0.2) + sway * 0.4, headY + 4 + sLen]],
      k => 1.8 * (1 - k * 0.56),
      (x, y, u, v, k) => (k > 0.75 ? hair.dk : (x < CX ? hair.lt : hair.b)),
      C_HAIRF
    );
    if (hairDef.id === 'frost_braids' || (hairDef.id === 'side_braid' && !charRightIsNear)) {
      B.curveCluster([[xOf(-4.2), headY + 5], [xOf(-5.2), headY + 14], [xOf(-4.2) + sway * 0.5, headY + 23]], k => 1.8 - k * 0.3, (x, y, u, v, k, i) => (i % 4 < 2 ? hair.lt : hair.dk), C_HAIRF);
      B.rect(Math.round(xOf(-4.2) + sway * 0.5) - 1, headY + 21, 3, 2, GOLD.hi, C_ACC);
    }
  } else if (isShortCrop) {
    B.ell(xOf(-2.4), headY - 1.5, 11.8, 10.8, (x, y, u, v) => {
      const dx = (x - CX) * s;
      if ((dx > -1 && y > headY + 0.5) || (dx > -4.2 && y > headY + 8.5)) return null;
      return v < -0.45 ? hair.lt : (x > CX + 4 ? hair.dk : ((x + y) % 4 === 0 ? hair.md : hair.b));
    }, C_HAIRF);
  } else {
    // 苦行戒箍光滑颅顶 + 戒疤
    B.ell(xOf(-2.0), headY - 1.5, 10.6, 10.2, (x, y, u, v) => {
      if (y > headY + 1.0) return null;
      return (u < -0.35 && v < 0) ? faceSk.hi : (u > 0.45 ? faceSk.md : faceSk.b);
    }, C_SKIN);
    B.p(xOf(6.8), headY - 4, '#b45309', C_ACC); B.p(xOf(7.2), headY - 2, '#92400e', C_ACC);
  }

  // 眼镜 / 铜镜 / 耳坠 / 朱砂钿（横颜单镜片 + 清晰耳腿，告别挤压双圆！）
  if (feat.id === 'cinnabar_dot') {
    const cy = (lin === 'tiger_yaoxiu' || isLingyu || isKunlun || isJiou) ? by + 1 : by - 2;
    B.rect(Math.round(xOf(7.2)) - 1, cy, 2, 2, '#f43f5e', C_ACC);
  } else if (feat.id === 'round_glasses') {
    B.ell(xOf(4.6), ey + 2.5, 3.1, 3.2, (x, y, u, v) => (u * u + v * v > 0.52 ? (u + v < -0.1 ? '#fff4d4' : (u + v > 0.35 ? '#4e3116' : bronze.b)) : null), C_ACC);
    B.p(xOf(4.6), ey + 1, '#ffffff', C_ACC, 0.82);
    B.line(xOf(-2.4), ey + 2, xOf(1.6), ey + 2, '#5c3a1a', C_ACC);
    B.p(xOf(7.8), ey + 2, bronze.hi, C_ACC);
  } else if (feat.id === 'jade_earrings') {
    B.rect(Math.round(xOf(-2.2)) - 1, ey + 4, 2, 3, JADE.hi, C_ACC);
    B.p(xOf(-2.2), ey + 7, GOLD.hi, C_ACC);
  }
  mapDetails(B, P, M, ey, s);
  if ((feat.id === 'spirit_monocle' || eyeDef.monocle) && !charRightIsNear) {
    B.ell(xOf(4.6), ey + 2.5, 3.3, 3.3, (x, y, u, v) => (u * u + v * v > 0.52 ? (u + v < -0.2 ? bronze.hi : bronze.b) : null), C_ACC);
    B.p(xOf(4.6), ey + 1, '#ffffff', C_ACC);
    B.line(xOf(1.2), ey + 4, xOf(-2.2), ey + 7, GOLD.hi, C_ACC);
  }

  // 7) 灵裔前景近侧耳翼/兽耳/龙角/机偶耳轮 & 全 32 发冠（与远侧严格平行层次！）
  if (!isCowl) {
    if (isLingyu) drawChibiLingyuWings64(B, P, M, dir);
    else if (isJiou && !isHat && !charRightIsNear) {
      B.ell(xOf(-2.4), headY + 5.6, 3.0, 3.0, (x, y, u, v) => (u + v < -0.2 ? bronze.hi : bronze.b), C_ACC);
      B.rect(Math.round(xOf(-2.4)) - 1, Math.round(headY + 4.8), 2, 2, '#6ef8ec', C_ACC);
    } else if (!isHat && lin === 'fox_yaoxiu') {
      B.curveCluster(
        [[xOf(-2.0), headY - 8.2], [xOf(-3.2), headY - 13.0], [xOf(-4.4), headY - 17.8]],
        k => [3.5 * (1 - k * 0.68) + 0.5, 2.2 * (1 - k * 0.58) + 0.5],
        (x, y, u, v, k) => (k > 0.72 ? '#fff8f0' : (Math.abs(u) < 0.36 && k > 0.16 && k < 0.62 ? '#ffd4d0' : (u * s > 0 ? foxFur.lt : foxFur.b))),
        C_ACC
      );
    } else if (!isHat && lin === 'tiger_yaoxiu') {
      B.ell(xOf(-2.4), headY - 10.6, 3.5, 3.2, (x, y, u, v) => (v < -0.35 ? '#221810' : tigerFur.b), C_ACC);
      B.ell(xOf(-1.8), headY - 10.2, 1.6, 1.5, '#fde68a', C_ACC);
    } else if (!isHat && lin === 'dragon_born') {
      B.ell(xOf(-0.2), headY - 10.5, 2.0, 1.4, GOLD.b, C_ACC);
      B.curveCluster(
        [[xOf(-0.2), headY - 11.0], [xOf(-6.8), headY - 15.2], [xOf(-12.8), headY - 20.5]],
        k => 2.0 * (1 - k * 0.6),
        (x, y, u, v, k) => (k > 0.65 ? horn.hi : horn.b),
        C_ACC
      );
      B.curveCluster([[xOf(-6.2), headY - 15.2], [xOf(-5.6), headY - 19.2]], k => 1.15 * (1 - k * 0.5), () => horn.hi, C_ACC);
    }
  }

  if (isHat) {
    const bamboo = ramp('#c89c54', '#38200a', '#fff0be');
    const topY = Math.max(3, Math.round(headY - 22)), rimY = Math.round(headY - 8);
    const hx = xOf(-1.6);
    for (let y = topY; y <= rimY; y++) {
      const k = (y - topY) / Math.max(1, rimY - topY), hw = Math.round(3 + Math.pow(k, 0.88) * 22);
      for (let x = Math.round(hx - hw); x <= Math.round(hx + hw); x++) {
        const ex = (x - hx) / Math.max(1, hw);
        B.p(x, y, y === rimY ? GOLD.hi : (ex < -0.35 ? bamboo.lt : (ex > 0.35 ? bamboo.dk : bamboo.b)), C_HAT);
      }
    }
    B.rect(Math.round(hx - 21), rimY + 1, 42, 1, bamboo.xd, C_HAT); B.ell(hx, topY, 2.6, 1.4, GOLD.hi, C_HAT);
  } else if (isCowl) {
    // 修身玄甲武侠兜帽：前额尖帽檐 + 后垂披肩流线，彻底告别大头宇航员圆球！
    const yTop = Math.round(headY - 13.5), yBot = bodyTop + 3;
    for (let y = yTop; y <= yBot; y++) {
      const k = (y - yTop) / Math.max(1, yBot - yTop);
      let dxBack, dxFront;
      if (k < 0.36) {
        const kk = k / 0.36;
        dxBack = -4.5 - Math.pow(kk, 0.55) * 10.2;
        dxFront = 2.0 + Math.pow(kk, 0.58) * 7.8; // 前探锋利兜帽檐 (dx=+9.8)
      } else if (k < 0.78) {
        const kk = (k - 0.36) / 0.42;
        dxBack = -14.7 + kk * 1.4;
        dxFront = 0.6 - Math.sin(kk * Math.PI) * 1.6; // 侧颊舒朗开窗露眼与玄铁面甲
      } else {
        const kk = (k - 0.78) / 0.22;
        dxBack = -13.3 + kk * 3.8;
        dxFront = 1.6 + kk * 3.2; // 顺滑自然垂落入披风肩领
      }
      const xA = Math.round(xOf(dxBack)), xB = Math.round(xOf(dxFront));
      const lo = Math.min(xA, xB), hi = Math.max(xA, xB);
      const frontEdge = s > 0 ? hi : lo;
      for (let x = lo; x <= hi; x++) {
        const isTrim = (x === frontEdge && k > 0.22 && k < 0.92) || (y >= yBot - 1);
        const pleat = x - lo;
        const col = isTrim ? (k < 0.55 ? GOLD.hi : GOLD.b)
          : k < 0.18 && pleat < 8 ? robe.hi
          : k < 0.30 || (pleat < 3 && k < 0.75) ? robe.lt
          : (x > CX + 4 || k > 0.82) ? robe.dk : (pleat > 6 ? robe.md : robe.b);
        B.p(x, y, col, isTrim ? C_ACC : C_HAT);
      }
    }
  } else if (tb === 'plume') {
    const yB = Math.round(headY - 9.5), gx = xOf(2.8);
    for (const [ddx, dy, r] of [[-12, -7.5, 2.2], [-5, -9.2, 2.4], [2.5, -7.5, 2.0]]) {
      B.curveCluster([[gx + s * ddx * 0.2, yB - 1], [gx + s * ddx, yB + dy]], k => r * (1 - k * 0.48), (x, y, u, v, k) => (k > 0.72 ? '#fffdf6' : (k > 0.35 ? plume.hi : plume.b)), C_HAT);
    }
    B.rect(Math.round(xOf(-2.4)) - 10, yB, 20, 2, GOLD.hi, C_HAT); B.p(xOf(6.8), yB, eyeGlint, C_ACC);
  } else if (tb === 'goggles') {
    const gy = Math.round(headY - 8.2);
    const gA = Math.round(xOf(-14.2)), gB = Math.round(xOf(8.8));
    B.rect(Math.min(gA, gB), gy, Math.abs(gB - gA) + 1, 3, '#6a4a30', C_HAT);
    // 侧面额前单枚清晰铜框护目镜 + 远镜微缘
    const gxNear = xOf(4.8);
    B.ell(xOf(8.2), gy + 0.4, 1.8, 2.6, bronze.dk, C_HAT);
    B.ell(gxNear, gy + 0.5, 3.4, 3.0, (x, y, u, v) => (u + v < -0.25 ? bronze.hi : bronze.b), C_HAT);
    B.ell(gxNear, gy + 0.5, 2.1, 1.9, '#38bdf8', C_HAT); B.p(gxNear - 0.5, gy - 0.5, '#ffffff', C_ACC);
  } else if (tb === 'pony' || tb === 'ribbon') {
    B.rect(Math.round(xOf(-13.8)) - 2, Math.round(headY - 9), 5, 3, tb === 'ribbon' ? '#dc2626' : '#38f9d7', C_ACC);
    B.curveCluster([[xOf(-13.8), headY - 6], [xOf(-18.5), headY + 4], [xOf(-19.2 - Math.abs(sway)), headY + 16]], k => 3.3 * (1 - k * 0.52), (x, y, u) => (x < CX ? hair.lt : hair.b), C_HAIRB);
  } else if (tb === 'twin_low') {
    const x = xOf(-4);
    B.curveCluster([[x, headY + 5], [xOf(-5), headY + 12], [xOf(-3) - sway, waistY + 4]],
      k => 2.6 - 1.2 * k, (px, y, u, v, k, i) => i % 4 < 2 ? hair.lt : hair.dk, C_HAIRF);
    B.rect(x - 2, headY + 5, 5, 3, '#d7294d', C_ACC);
    B.rect(xOf(-3) - sway - 1, waistY + 2, 3, 2, GOLD.hi, C_ACC);
  } else if (tb === 'halo' || tb === 'twin') {
    const bx = xOf(-7.8);
    B.ell(bx, headY - 12.2, 4.1, 4.1, (x, y, u, v) => (tb === 'halo' && u * u + v * v < 0.22 ? hair.xd : hair.b), C_HAT);
    B.rect(Math.round(bx) - 1, Math.round(headY - 8.2), 3, 5, tb === 'halo' ? trim.hi : '#f43f5e', C_ACC);
  } else if (tb === 'crown' || tb === 'coronet') {
    const C = tb === 'coronet' ? GOLD : JADE, cx = xOf(-2.4);
    B.ell(cx, headY - 13.0, 4.6, 3.2, hair.b, C_HAT);
    B.rect(Math.round(cx - 4.5), Math.round(headY - 17), 9, 6, C.b, C_HAT); B.rect(Math.round(cx - 3.5), Math.round(headY - 17), 7, 2, C.hi, C_HAT);
    B.line(cx - 8.5, Math.round(headY - 13.5), cx + 8.5, Math.round(headY - 13.5), GOLD.hi, C_ACC);
  } else if (tb === 'tao_bun' || tb === 'pin' || tb === 'cloud') {
    const cx = xOf(-2.8);
    B.ell(cx, headY - 14.2, 4.2, 3.2, hair.b, C_HAT); B.line(cx - 7.5, Math.round(headY - 13), cx + 7.5, Math.round(headY - 15.5), tb === 'tao_bun' ? '#d4a373' : JADE.b, C_ACC, 2);
    B.p(cx + 8, Math.round(headY - 15.5), GOLD.hi, C_ACC);
  } else if (tb === 'cap') {
    const cL = Math.round(xOf(-10.8)), cR = Math.round(xOf(8.2));
    const lo = Math.min(cL, cR), w = Math.abs(cR - cL) + 1;
    B.rect(lo, Math.round(headY - 19), w, 10, robe.b, C_HAT);
    B.rect(lo + 1, Math.round(headY - 19), Math.floor(w * 0.5), 8, robe.lt, C_HAT);
    B.rect(lo - 1, Math.round(headY - 10), w + 2, 2, trim.hi, C_ACC);
    B.rect(Math.round(xOf(6.8)) - 1, Math.round(headY - 10), 2, 2, JADE.hi, C_ACC);
  } else if (tb === 'kerchief') {
    const cloth = ramp('#3d7a66', '#102b24', '#c8f0e2');
    B.ell(xOf(-2.2), headY - 11, 12.6, 5.5, (x, y) => (y > headY - 7 ? null : cloth.b), C_HAT);
    B.curveCluster([[xOf(-14.5), headY - 6], [xOf(-17.5), headY + 2]], 1.6, () => cloth.dk, C_ACC);
  } else if (tb === 'spiky') {
    for (const [bx, ty, dx] of [[-10, -16, -4], [-3, -18, -1.5], [4, -16, 3]]) B.curveCluster([[xOf(bx), headY - 10], [xOf(bx + dx), headY + ty]], k => 2.1 * (1 - k * 0.6), () => hair.b, C_HAT);
  } else if (tb === 'fluff') {
    for (const [dxF, cy, r] of [[-10, -10, 4.4], [-3, -15, 4.8], [4.5, -13, 4.2]]) B.ell(xOf(dxF), headY + cy, r, r * 0.85, hair.b, C_HAT);
  } else if (tb === 'visor') {
    B.rect(Math.round(xOf(-2.0) - 11), Math.round(headY - 8), 22, 2, bronze.hi, C_ACC);
    B.rect(Math.round(xOf(4.2)) - 4, Math.round(headY - 7), 8, 2, '#2dd4bf', C_ACC);
    B.curveCluster([[xOf(-12.5), headY - 7], [xOf(-16.5), headY + 6]], k => 2.1 * (1 - k * 0.4), () => hair.b, C_HAIRB);
  } else if (tb === 'circlet' || tb === 'band') {
    B.rect(Math.round(xOf(-2.0) - 11), Math.round(headY - 6), 22, 2, GOLD.b, C_ACC);
    if (tb === 'circlet') B.p(xOf(7.2), Math.round(headY - 6), eyeGlint, C_ACC);
  }

  // 8) 侧面手持武器（遵循角色右手持剑手性：east 在近手，west 在远手前探，剑刃斜向前方绝不挡脸！）
  if (wKind && wKind !== 'none') {
    const swing = charRightIsNear
      ? (w4 === 1 ? -4.2 : (w4 === 3 ? 4.4 : 0))
      : (w4 === 1 ? 3.8 : (w4 === 3 ? -2.6 : 0.8));
    const wx = xOf((charRightIsNear ? 1.8 : 7.8) + swing);
    drawChibiWeapon64(B, P, wKind, wx, bodyTop + M.slLen + 1, dir);
  }
}

// ── 64×80 真 3/4 俯视背面（North：枕骨收窄露耳露领、发旋分层发束、前缩广袖与立体背饰！） ──
function drawChibiNorth64(B, P, wf, wKind) {
  const { lin, sk, hairDef, hair, eyeGlint, jiouIris, outDef, robe, trim, inner, iron, cape, bronze, foxFur, tigerFur, snowFur, horn, plume, porcelain } = P;
  const M = getChibi64Metrics(P, wf);
  const { headY, chinY, bodyTop, waistY, hemY, hwSh, hwWaist, hwHem, sway } = M;
  const CX = 31.5;
  const tb = hairDef.topBun;
  const isXuanjia = lin === 'xuanjia', isKunlun = lin === 'juxiong', isJiou = lin === 'jiou', isLingyu = lin === 'lingyu';
  const isCowl = tb === 'cowl', isHat = tb === 'hat_cone', isShaved = tb === 'band', isShortCrop = tb === 'short';
  const faceSk = isJiou ? porcelain : sk;

  // 1) 背面武器 / 流云披帛 / 透视缩收靴跟
  if (wKind && wKind !== 'none') drawChibiWeapon64(B, P, wKind, CX - hwSh - 3.5, bodyTop + M.slLen + 1, 'north');
  if (isLingyu) drawChibiSilkRibbon64(B, P, M, 'north');
  drawChibiBoots64(B, P, M, 'north');

  // 2) 3/4 俯视背面双袖（微向体前收拢，先画袖再压上背，凸显立体肩背！）
  drawChibiSleeveSouth64(B, P, { ...M, hwSh: hwSh - 0.8 }, -1, true);
  drawChibiSleeveSouth64(B, P, { ...M, hwSh: hwSh - 0.8 }, 1, true);

  // 渐宽后颈 + 3/4 俯视宽阔上背与 A 字背袍
  B.rect(28, chinY - 4, 8, 6, faceSk.b, C_NECK);
  B.rect(28, chinY - 4, 8, 2, faceSk.dk, C_NECK);
  B.rect(33, chinY - 2, 3, 4, faceSk.md, C_NECK);

  for (let y = bodyTop - 1; y <= waistY + 1; y++) {
    const t = y - (bodyTop - 1);
    const hw = t < 3
      ? 5.0 + (hwSh + 0.4 - 5.0) * Math.pow(t / 3, 0.52)
      : (hwSh + 0.4) + (hwWaist - (hwSh + 0.4)) * Math.min(1, (t - 3) / Math.max(1, waistY - bodyTop - 2));
    for (let x = Math.ceil(CX - hw); x <= Math.floor(CX + hw); x++) {
      const ex = x - CX;
      let c = robe.b;
      if (t <= 2 && Math.abs(ex) > 3.0) c = robe.hi;
      else if (t <= 3 && ex < 2) c = robe.lt;
      else if (ex < -hw + 2.8) c = robe.lt;
      else if (ex > hw - 2.0) c = robe.dk;
      else if (ex > hw - 4.0 || x === 31 || x === 32) c = robe.md;
      B.p(x, y, c, C_ROBE);
    }
  }
  // 宋韵立领后托领（1px 素白内护领 + 2px 织金后领边）
  B.rect(27, bodyTop - 2, 10, 1, inner.hi, C_COLLAR);
  B.rect(26, bodyTop - 1, 12, 2, trim.b, C_COLLAR); B.rect(27, bodyTop - 1, 10, 1, trim.hi, C_COLLAR);

  for (let y = waistY + 1; y <= hemY; y++) {
    const k = (y - waistY) / Math.max(1, hemY - waistY);
    const hw = hwWaist + (hwHem - hwWaist) * Math.pow(k, 0.88);
    const cx = CX - sway * k * k;
    for (let x = Math.ceil(cx - hw); x <= Math.floor(cx + hw); x++) {
      const ex = x - cx;
      // 3/4 俯视背面弧形裙摆（中心微沉、两侧微扬）
      const curveBot = hemY - 1.0 + Math.cos((ex / Math.max(1, hw)) * Math.PI * 0.5) * 1.6;
      if (y > curveBot) continue;
      const isTrim = y >= curveBot - 1.6;
      const fold = Math.sin(ex * 0.55);
      B.p(x, y, isTrim ? (y < curveBot - 0.7 ? trim.hi : trim.b) : (ex > hw - 2.2 ? robe.dk : (ex < -hw + 2.5 ? robe.lt : (fold < -0.58 ? robe.md : robe.b))), isTrim ? C_ACC : C_SKIRT);
    }
  }
  // 背面束腰带与立体蝶结双飘带
  B.rect(Math.round(CX - hwWaist - 0.5), waistY - 1, Math.round(hwWaist * 2 + 1), 3, trim.b, C_SASH);
  B.rect(Math.round(CX - hwWaist), waistY - 1, Math.round(hwWaist * 2), 1, trim.hi, C_SASH);
  B.ell(CX, waistY, 2.8, 1.8, trim.hi, C_ACC);
  B.line(30, waistY + 2, 28 - Math.round(sway), hemY - 3, trim.b, C_SASH, 1);
  B.line(33, waistY + 2, 35 - Math.round(sway), hemY - 3, trim.md, C_SASH, 1);
  drawChibiOutfitMotif64(B, P, M, 'north');

  // 背面长披风 / 护肩 / 雪狼裘
  if (isXuanjia || outDef.cloak) {
    for (let y = bodyTop - 1; y <= hemY + 1; y++) {
      const k = (y - bodyTop) / Math.max(1, hemY - bodyTop);
      const hw = hwSh + 1.5 + k * 3.8;
      for (let x = Math.round(CX - hw); x <= Math.round(CX + hw); x++) {
        const pleat = Math.sin((x - CX) * 0.45);
        B.p(x, y, y >= hemY ? GOLD.b : (pleat < -0.45 ? cape.dk : (pleat > 0.5 && x < CX + 4 ? cape.lt : cape.b)), C_ROBE);
      }
    }
  }
  if ((outDef.armor || tb === 'helm') && !isKunlun && !isXuanjia) {
    for (const side of [-1, 1]) B.ell(CX + side * (hwSh - 0.5), bodyTop + 2.0, 4.4, 2.8, iron.b, C_ACC);
  }
  if (isKunlun) {
    for (let x = Math.round(CX - hwSh - 2.5); x <= Math.round(CX + hwSh + 2.5); x++) {
      const tuft = Math.round(Math.sin(x * 0.6) * 1.6);
      for (let y = bodyTop - 1; y <= bodyTop + 5 + tuft; y++) B.p(x, y, y <= bodyTop ? snowFur.hi : snowFur.b, C_ACC);
    }
  }

  // 3) 3/4 俯视圆润后颅 + 短发露耳收枕骨 / 中长发发旋 U-V 分层瀑布发（彻底告别黑铁桶与红板砖！）
  const showBackEars = lin !== 'fox_yaoxiu' && lin !== 'tiger_yaoxiu' && !isCowl
    && (isShaved || isShortCrop || hairDef.backLen <= 1 || tb === 'helm' || tb === 'cap' || tb === 'tao_bun');
  if (showBackEars) {
    // 先铺后颅底肤并绘制贴耳，让短发背面自然显出圆润头型与可爱小耳朵！
    B.ell(CX, headY + 4.2, 10.6, 10.2, (x, y, u) => (u < -0.4 ? faceSk.hi : (u > 0.4 ? faceSk.md : faceSk.b)), C_SKIN);
    B.ell(CX - 11.2, headY + 5.6, 1.9, 2.4, (x, y, u) => (u < 0 ? faceSk.hi : faceSk.b), C_SKIN);
    B.ell(CX + 11.2, headY + 5.6, 1.9, 2.4, (x, y, u) => (u > 0 ? faceSk.md : faceSk.b), C_SKIN);
  }
  if (isShaved) {
    B.ell(CX, headY + 2.5, 11.4, 12.2, (x, y, u) => (u < -0.4 ? faceSk.hi : (u > 0.4 ? faceSk.md : faceSk.b)), C_SKIN);
  } else if (isShortCrop) {
    B.ell(CX, headY + 1.2, 12.0, 11.0, (x, y, u, v) => (y > headY + 9.5 ? null : (v < -0.4 ? hair.lt : (u > 0.4 ? hair.md : hair.b))), C_HAIRF);
  } else if (!isCowl) {
    const isShort = hairDef.backLen <= 1;
    const isMed = hairDef.backLen === 2;
    const endY = hairDef.backLen >= 4 ? hemY - 5 : (hairDef.backLen === 3 ? waistY + 4 : (isMed ? bodyTop + 6 : (hairDef.backLen === 1 ? chinY - 2 : chinY - 4)));
    const crownCY = headY - 2.0;
    const rxH = 13.8, ryH = 12.4;
    for (let y = Math.ceil(crownCY - ryH); y <= endY; y++) {
      let hw;
      if (y <= crownCY + 2) {
        const ny = (y - (crownCY + 1)) / (ryH + 1);
        hw = rxH * Math.sqrt(Math.max(0, 1 - ny * ny));
      } else if (isShort) {
        // 短发沿枕骨圆弧收窄至后颈（彻底告别黑桶/灰帘！）
        const k = Math.min(1, (y - (crownCY + 2)) / Math.max(1, endY - (crownCY + 2)));
        hw = rxH * (1 - 0.43 * Math.pow(k, 1.25));
      } else {
        // 中长发：先在颈部微收显现球形头骨，再自然垂散分层！
        const neckPinch = Math.exp(-(((y - (chinY - 4)) / 4.2) ** 2)) * 1.6;
        const k = Math.max(0, (y - (chinY - 4)) / Math.max(1, endY - (chinY - 4)));
        const flare = hairDef.backLen >= 3 ? k * 2.5 : k * 0.8;
        hw = 13.6 - neckPinch + flare + Math.sin(k * Math.PI) * 0.6;
      }
      if (hw < 0.8) continue;
      const cx = CX - sway * Math.max(0, (y - headY) / 25);
      for (let x = Math.ceil(cx - hw); x <= Math.floor(cx + hw); x++) {
        const ex = x - cx, nx = ex / Math.max(1, hw);
        if (isShort && y > endY - 3) {
          const wCut = Math.abs(Math.sin(ex * 0.6)) * 1.6 + Math.abs(nx) * 2.4;
          if (y > endY - wCut) continue;
        } else if (!isShort) {
          const uvArc = nx * nx * (hairDef.backLen >= 3 ? 6.8 : 4.2);
          const lockCut = Math.abs(Math.sin(ex * 0.52)) * 2.4;
          if (y > endY - uvArc - lockCut) continue;
        }
        // 3/4 俯视发旋 + 顶视弧形天使光环 + 立体分束阴影
        const dWhorl = Math.hypot(ex, y - (headY - 7.5));
        const ringY = crownCY - 3.6 + nx * nx * 3.4;
        let c = hair.b;
        if (dWhorl < 1.3) c = hair.dk;
        else if (Math.abs(y - ringY) < 1.15 && Math.abs(nx) < 0.72 && Math.abs(x - 31) > 1) c = hair.hi;
        else if (Math.abs(y - ringY) < 2.2 && Math.abs(nx) < 0.68 && y < headY + 1) c = hair.lt;
        else if (nx < -0.45 && y < chinY) c = hair.lt;
        else if (nx > 0.52) c = hair.dk;
        else if (nx > 0.22 || (y > headY + 3 && ((x + Math.round(Math.sin(y * 0.28))) % 4 === 0))) c = hair.md;
        if (y >= endY - (isShort ? 2.2 : 3.2) - nx * nx * 3.5) c = hair.dk;
        B.p(x, y, c, C_HAIRF);
      }
    }
  }

  // 4) 背面头饰 & 灵裔标志（左鬓齿轮/耳翼/兽耳/龙角/发冠/八卦背炉/灵尾）
  if (!isCowl) {
    if (isLingyu) drawChibiLingyuWings64(B, P, M, 'north');
    else if (isJiou && !isHat) { B.ell(21, headY - 1.5, 2.8, 2.8, bronze.b, C_ACC); B.rect(20, Math.round(headY - 2.5), 2, 2, '#6ef8ec', C_ACC); }
    else if (!isHat && lin === 'fox_yaoxiu') {
      for (const side of [-1, 1]) B.curveCluster([[CX + side * 8.5, headY - 7.5], [CX + side * 12.5, headY - 17.2]], k => [3.5 * (1 - k * 0.7) + 0.5, 2.2 * (1 - k * 0.6) + 0.5], (x, y, u, v, k) => (k > 0.72 ? '#fff8f0' : foxFur.b), C_ACC);
    } else if (!isHat && lin === 'tiger_yaoxiu') {
      for (const side of [-1, 1]) { B.ell(CX + side * 10.6, headY - 11.2, 3.6, 3.3, '#221810', C_ACC); B.ell(CX + side * 10.6, headY - 10.5, 1.6, 1.3, '#f8fafc', C_ACC); }
    } else if (!isHat && lin === 'dragon_born') {
      for (const side of [-1, 1]) B.curveCluster([[CX + side * 7.8, headY - 11], [CX + side * 14.8, headY - 21]], k => 2.0 * (1 - k * 0.6), (x, y, u, v, k) => (k > 0.65 ? horn.hi : horn.b), C_ACC);
    }
  }

  if (isCowl) {
    // 修身玄甲背兜帽：贴合后颅并顺势流线垂落入披风肩领，告别圆球棒棒糖！
    const yTop = Math.round(headY - 13.5), yBot = bodyTop + 4;
    for (let y = yTop; y <= yBot; y++) {
      const k = (y - yTop) / Math.max(1, yBot - yTop);
      let hw;
      if (k < 0.44) hw = 4.2 + Math.pow(k / 0.44, 0.56) * 9.6;
      else if (k < 0.78) hw = 13.8 - (k - 0.44) * 3.8;
      else hw = 12.5 + ((k - 0.78) / 0.22) * (hwSh - 10.6);
      const xL = Math.round(CX - hw), xR = Math.round(CX + hw);
      for (let x = xL; x <= xR; x++) {
        const ex = (x - CX) / Math.max(1, hw);
        const pleat = Math.sin((x - CX) * 0.48);
        const isHem = y >= yBot - 1;
        const col = isHem ? (x < CX ? GOLD.hi : GOLD.b)
          : (k < 0.24 ? robe.lt : (ex > 0.45 ? robe.dk : (pleat < -0.55 ? robe.md : robe.b)));
        B.p(x, y, col, C_HAT);
      }
    }
  } else if (isHat) {
    drawChibiHeadgearSouth64(B, P, M);
  } else if (tb === 'plume') {
    const yBand = Math.round(headY - 10);
    for (const [dx, dy, r] of [[-7.5, -7.5, 2.2], [0, -9.5, 2.6], [7.5, -7.5, 2.2]]) {
      B.curveCluster([[CX + dx * 0.25, yBand - 1], [CX + dx, yBand + dy]], k => r * (1 - k * 0.48), (x, y, u, v, k) => (k > 0.72 ? '#fffdf6' : plume.b), C_HAT);
    }
    B.rect(24, yBand - 1, 16, 2, GOLD.b, C_HAT);
  } else if (tb === 'goggles') {
    B.rect(18, Math.round(headY - 6), 28, 3, '#6a4a30', C_HAT); B.rect(29, Math.round(headY - 6), 6, 3, GOLD.hi, C_ACC);
  } else if (tb === 'pony' || tb === 'ribbon') {
    B.rect(27, Math.round(headY - 12), 10, 3, tb === 'ribbon' ? '#dc2626' : '#38f9d7', C_ACC);
    B.curveCluster([[CX, headY - 8], [CX - sway * 0.8, headY + 6], [CX - sway * 1.4, waistY + 3]], k => 5.0 * (1 - k * 0.35), (x, y, u, v, k) => (k < 0.22 ? hair.hi : (u > 0.35 ? hair.dk : hair.b)), C_HAIRF);
  } else if (tb === 'halo' || tb === 'twin' || tb === 'crown' || tb === 'coronet' || tb === 'tao_bun' || tb === 'pin' || tb === 'cloud' || tb === 'helm' || tb === 'cap' || tb === 'kerchief' || tb === 'spiky' || tb === 'fluff' || tb === 'circlet' || tb === 'band') {
    drawChibiHeadgearSouth64(B, P, M);
  } else if (tb === 'visor') {
    B.rect(19, Math.round(headY - 6), 26, 2, bronze.hi, C_ACC);
    B.curveCluster([[CX, headY - 4], [CX - sway, waistY + 3]], k => 3.0 * (1 - k * 0.3), () => hair.b, C_HAIRF);
  } else if (tb === 'twin_low') {
    for (const side of [-1, 1]) {
      const bx = CX + side * 10.5;
      B.curveCluster([[bx, headY + 8], [bx + side * 1.5 - sway * 0.5, waistY + 3]], k => 2.2 * (1 - k * 0.4), () => hair.b, C_HAIRF);
      B.rect(Math.round(bx - 1.5), headY + 8, 4, 2, '#dc2626', C_ACC);
    }
  } else if (hairDef.id === 'side_braid') {
    B.curveCluster([[21, headY + 6], [20 - sway * 0.5, waistY + 4]], k => 2.0 * (1 - k * 0.35), (x, y, u, v, k, i) => (i % 4 < 2 ? hair.lt : hair.dk), C_HAIRF);
  } else if (hairDef.id === 'frost_braids') {
    for (const side of [-1, 1]) {
      B.curveCluster([[CX + side * 10.5, headY + 6], [CX + side * 10.0 - sway * 0.5, waistY + 4]], k => 1.9 * (1 - k * 0.35), (x, y, u, v, k, i) => (i % 4 < 2 ? hair.lt : hair.dk), C_HAIRF);
    }
  }

  if (isJiou) {
    B.ell(CX, bodyTop + 7, 4.6, 4.6, (x, y, u, v) => (u + v < -0.25 ? bronze.hi : bronze.b), C_ACC);
    B.ell(CX, bodyTop + 7, 2.9, 2.9, '#10242c', C_ACC);
    B.ell(CX, bodyTop + 7, 1.9, 1.9, jiouIris, C_ACC); B.p(31, bodyTop + 6, '#ffffff', C_ACC);
  }
  drawChibiTail64(B, P, M, 'north');
  drawTradeKit(B, P, 'north', P.kit, M);
}

// ── 64×80 像素艺术精修后处理：分部折痕 + 额前发影 + 左上暖光 + 色相偏移选色外描边 (Sel-Out) ──
function finishChibi64x80(B, P) {
  const w = B.w, h = B.h;
  const src = new Uint8ClampedArray(B.d);
  const tags = B.t;
  const faceSk = P.lin === 'jiou' ? P.porcelain : P.sk;
  const sleeveCrease = rgb(darken(P.robe.dk, 0.38));
  const chinShadow = rgb(faceSk.dk);
  const bangShadow = rgb(faceSk.md);
  const rimCol = rgb(P.rim);
  const deepAnchor = [15, 13, 33];
  const warm = [255, 237, 199];

  const blendPx = (idx, targetRgb, t) => {
    const i = idx * 4;
    B.d[i]     = Math.round(B.d[i]     * (1 - t) + targetRgb[0] * t);
    B.d[i + 1] = Math.round(B.d[i + 1] * (1 - t) + targetRgb[1] * t);
    B.d[i + 2] = Math.round(B.d[i + 2] * (1 - t) + targetRgb[2] * t);
  };

  // 1) 内部 1px 分部立体压暗（袖与身分离、刘海额影、下颌颈影、裙摆靴影）
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const idx = y * w + x;
    if (src[idx * 4 + 3] < 160) continue;
    const tg = tags[idx];
    const tL = tags[idx - 1], tR = tags[idx + 1], tU = tags[idx - w], tD = tags[idx + w];
    if (tg === C_SLEEVE) {
      const touchBody = t => t === C_ROBE || t === C_SKIRT || t === C_SASH || t === C_COLLAR || t === C_ACC;
      if (touchBody(tL) || touchBody(tR) || touchBody(tD)) blendPx(idx, sleeveCrease, 0.68);
    } else if (tg === C_SKIN) {
      if (tU === C_HAIRF || tU === C_HAT) blendPx(idx, bangShadow, 0.45);
      else if (tD === C_NECK || tD === C_COLLAR || tD === C_ROBE) blendPx(idx, chinShadow, 0.48);
    } else if (tg === C_NECK && tU === C_SKIN) {
      blendPx(idx, chinShadow, 0.55);
    } else if (tg === C_BOOT && (tU === C_SKIRT || tU === C_ROBE)) {
      blendPx(idx, deepAnchor, 0.44);
    } else if (tg === C_HAND && (tL === C_ROBE || tR === C_ROBE || tL === C_SKIRT || tR === C_SKIRT)) {
      blendPx(idx, chinShadow, 0.30);
    }
  }

  // 2) 左上微暖高光边缘 + 右下微暗锚定（四朝向统一屏幕左上光源！）
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const idx = y * w + x;
    if (src[idx * 4 + 3] < 160) continue;
    const eL = x === 0 || src[(idx - 1) * 4 + 3] < 20;
    const eR = x === w - 1 || src[(idx + 1) * 4 + 3] < 20;
    const eU = y === 0 || src[(idx - w) * 4 + 3] < 20;
    const eD = y === h - 1 || src[(idx + w) * 4 + 3] < 20;
    // 侧脸用分段天光平衡发帘的投影；明暗带按屏幕坐标固定，随朝向保持一致。
    if (tags[idx] !== C_EYE) {
      const fall = x * 0.6 + y * 0.7;
      if (fall < 35) blendPx(idx, warm, fall < 27 ? 0.23 : 0.09);
      else if (fall > 45) blendPx(idx, deepAnchor, fall > 60 ? 0.20 : 0.11);
    }
    // 斜向工具和背带已有材质高光，边缘只取柔光，避免把每一级阶梯都打成亮点。
    const narrow = (P.duty && (tags[idx]===C_BACK || tags[idx]===C_HAIRF || tags[idx]===C_BOOT || tags[idx]>=80))
      || ((P.kit==='quiver' || P.kit==='bolts' || P.kit==='crank') &&
        (tags[idx]===C_ACC || tags[idx]===C_HAIRF || tags[idx]===C_WEAPON || tags[idx]===C_BOOT));
    if (eL || (eU && (x === 0 || y === 0 || src[(idx - w - 1) * 4 + 3] < 20))) {
      blendPx(idx, rimCol, narrow ? .14 : .40);
    } else if (eR || eD) {
      blendPx(idx, deepAnchor, narrow ? .10 : .28);
    }
  }

  // 3) 4 邻域 1px 色相偏移选色外描边 (Hue-Shifted Sel-Out)
  const snap = new Uint8ClampedArray(B.d);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const idx = y * w + x;
    if (src[idx * 4 + 3] >= 20) continue;
    let nr = 0, ng = 0, nb = 0, nTag = 0, hit = false;
    for (const [dx, dy] of [[0, 1], [1, 0], [-1, 0], [0, -1]]) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const ni = (ny * w + nx) * 4;
      if (src[ni + 3] >= 160) { nr = snap[ni]; ng = snap[ni + 1]; nb = snap[ni + 2]; nTag = tags[ny * w + nx]; hit = true; break; }
    }
    if (hit) {
      const oi = idx * 4;
      const isGroundAnchor = y >= 67 || nTag === C_BOOT;
      const isSoftTop = y <= 24 && (nTag === C_ACC || nTag === C_HAT || nTag === C_HAIRF);
      const darkT = isGroundAnchor ? 0.68 : (isSoftTop ? 0.50 : 0.58);
      const inkT = isGroundAnchor ? 0.62 : (isSoftTop ? 0.34 : 0.45);
      const outCol = rgb(mix(darken([nr, ng, nb], darkT), '#110c1e', inkT));
      B.d[oi] = outCol[0]; B.d[oi + 1] = outCol[1]; B.d[oi + 2] = outCol[2]; B.d[oi + 3] = 250;
    }
  }
}

function renderChibiSurface64x80(ap, wf, dir, wKind, details) {
  const P = buildPortraitPack(ap);
  P.stage = details.stage;
  P.kit = details.kit;
  const d = normalizeDir(dir);
  const w4 = wf ? (wf & 3) : 0;
  const B = new ChibiCanvas64(MAP_SPRITE_W, MAP_SPRITE_H);
  const job=details.duty;
  const before=job && d==='north' && job!=='bundle' && job!=='crate';
  let dutyBody;
  if (job) {
    P.kit='';
    P.duty=job;
    P.dutyFrame=details.dutyFrame;
    wKind='none';
    if (job==='rest') P.eyeDef={...P.eyeDef,id:'zen'};
    dutyBody=getChibi64Metrics(P,w4);
    const side=d==='east'?1:d==='west'?-1:0;
    if (side && dutyBody.lean) {
      // 头颈随肩前探，腰部以下重心不动。手臂握点另外按肘关节求取。
      const { bodyTop,waistY,lean }=dutyBody;
      B.leanRows=Int8Array.from({length:B.h},(_,y)=>
        side*Math.round(lean*Math.max(0,Math.min(1,(waistY-y)/(waistY-bodyTop)))));
    }
    if (job==='crate') B.surface.cargoSlot={x:32+7*side,y:Math.min(64,dutyBody.waistY+8)-5};

    if (before) paintDuty(B.surface,P,dutyBody,d,job,P.dutyFrame);
  }
  if (d === 'north') drawChibiNorth64(B, P, w4, wKind);
  else if (d === 'east' || d === 'west') drawChibiSide34_64(B, P, w4, wKind, d);
  else drawChibiSouth64(B, P, w4, wKind);
  if (P.stage || ORNAMENTS.has(P.hairDef.id)) {
    const M = getChibi64Metrics(P, w4);
    drawAgeMarks(B, P, d, M);
    drawHeadOrnament(B, P, d, M);
  }
  if (details.figure) paintCompanion(B.surface,details.figure,d,details.pose,getChibi64Metrics(P,w4),wKind!=='none'||!!job);
  if (job && !before) paintDuty(B.surface,P,dutyBody,d,job,P.dutyFrame);
  finishChibi64x80(B, P);
  const surface = B.surface;
  for (let i = 0; i < surface.len; i++) {
    const part = surface.part[i];
    if (part === C_EYE) surface.mat[i] = MAT.STAMP_LOCK | MAT.ORGANIC;
    else if (part === C_WEAPON && wKind !== 'bow') surface.mat[i] = MAT.METAL;
    else if (part === C_SKIN || part === C_NECK || part === C_HAND || part === C_HAIRF || part === C_HAIRB) surface.mat[i] = MAT.ORGANIC;
  }
  surface.finish(CHARACTER_FINISH);
  return surface;
}

function dutyMapDetails(entity,pose,duty,phase) {
  const details=characterDetails(entity,pose);
  if (!duty || !DUTY_IDS.includes(duty)) return details;
  return {...details,duty,dutyFrame:phase&3,key:details.key+'_'+duty+'_'+(phase&3)};
}

const _mapSpriteCache = new Map();
const MAX_MAP_CACHE = 1280;

export function getCharacterMapSprite(entity, walkFrame = 0, opts = null) {
  if (typeof document === 'undefined') return null;
  const ap = ensureEntityAppearance(entity, opts);
  const wf = walkFrame ? (walkFrame & 3) : 0;
  const dir = normalizeDir(opts?.dir || entity?.facingDir || 'south');
  const wKind = opts?.weaponKind || resolveWeaponVisualKind(entity);
  const details = dutyMapDetails(entity,opts?.companionPose,opts?.duty,opts?.dutyFrame);
  const cacheKey = makeKey(ap, `m64x80_${wf}_${dir}_${wKind}_${details.key}`);
  const hit = _mapSpriteCache.get(cacheKey);
  if (hit) return hit;

  const W = MAP_SPRITE_W, H = MAP_SPRITE_H;
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  c.drawW = MAP_DRAW_W; c.drawH = MAP_DRAW_H;
  c.hdScale = 2;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const { rgba,cargoSlot } = renderChibiSurface64x80(ap, wf, dir, wKind, details);
  if (cargoSlot) c.cargoSlot=cargoSlot;
  ctx.putImageData(new ImageData(rgba, W, H), 0, 0);

  if (_mapSpriteCache.size >= MAX_MAP_CACHE) {
    const firstKey = _mapSpriteCache.keys().next().value;
    _mapSpriteCache.delete(firstKey);
  }
  _mapSpriteCache.set(cacheKey, c);
  return c;
}

// =========================================================================
// PART C：无头 Node 像素校验接口（128×128×4 立绘 / 64×80×4 3/4 俯视 Q 版小人）
// =========================================================================
export function renderAppearanceRgbaForTest(entity, kind = 'portrait', dir = 'south', walkFrame = 0) {
  return renderAppearanceSurface(entity, kind, dir, walkFrame).rgba;
}

export function renderAppearanceSurface(entity, kind = 'portrait', dir = 'south', walkFrame = 0, pose = 0, duty = '', phase = 0) {
  const ap = ensureEntityAppearance(entity);
  const d = normalizeDir(dir || entity?.facingDir || 'south');
  if (kind === 'map') {
    const wf = walkFrame ? (walkFrame & 3) : 0;
    const wKind = resolveWeaponVisualKind(entity);
    return renderChibiSurface64x80(ap, wf, d, wKind, dutyMapDetails(entity,pose,duty,phase));
  }
  return renderPortraitSurface128(ap, d, characterDetails(entity));
}

// =========================================================================
// PART D：统一桥接 CoreRegistry 外观词库与七大非人灵裔谱系（零重复注册告警）
// =========================================================================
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

for (const lin of LINEAGES) {
  if (lin.id === 'human') continue;
  if (!CoreRegistry.getXenotype(lin.id)) {
    CoreRegistry.registerXenotype(
      lin.id,
      { name: lin.name, desc: lin.desc || lin.tag },
      { source: 'characterAppearance' }
    );
  }
}
