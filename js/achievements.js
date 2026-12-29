// =====================================================================
// 《灵枢纪元》灵枢功业录 —— 34 项成就 + 万象图鉴收集引擎（独立模块）
// - 纯状态轮询（每 1 秒节流），零侵入：仅对 game 实例做幂等轻量钩子
// - 解锁记录同时挂在 game.unlockedAchievements 与 game.stats.ach（随存档持久化）
// - 自带国风金朱成就弹窗 + 奖杯墙面板 + [J] 快捷浮窗 + 桌面版 Steam 成就同步
// =====================================================================
import * as CFG from './config.js';
import * as LM from './landmarks.js';

// ---------------------------------------------------------------------
// 一、16×16 程序化像素徽章（12×12 图元 + 八角奖章框，绝不使用系统 Emoji）
// ---------------------------------------------------------------------
const GLYPHS = {
  sprout: [
    '............', '....a..a....', '...aaa.aaa..', '....aaaaa...', '......a.....', '......a.....',
    '..bbbbbbbb..', '.bcbbcbbcbb.', '.bbbbbbbbbb.', '.bcbbcbbcbb.', '.bbbbbbbbbb.', '............',
  ],
  grain: [
    '...a.a.a....', '..aaaaaaa...', '...aaaaa....', '..a.aaa.a...', '....aaa.....', '...bbbbb....',
    '....aaa.....', '....aaa.....', '...aaaaa....', '..aa.a.aa...', '.aa..a..aa..', '............',
  ],
  flame: [
    '.....a......', '.....aa.....', '....aaa.....', '...aabaa....', '...abbba.a..', '..aabcbbaa..',
    '..abbccbba..', '..abccccba..', '...abccba...', '.bbbbbbbbbb.', '..b......b..', '............',
  ],
  fish: [
    '............', '............', '.......aa...', '.a...aaaaa..', '.aa.aaaacaa.', '.aaaaaaaaaaa',
    '.aa.aaaaaaa.', '.a...aaaaa..', '.......aa...', '............', '..b.b.b.b.b.', '............',
  ],
  chest: [
    '............', '..bbbbbbbb..', '.baaaaaaaab.', '.baaaaaaaab.', '.bbbbccbbbb.', '.baaaccaaab.',
    '.baaaaaaaab.', '.baaaaaaaab.', '.bbbbbbbbbb.', '............', '..c.....c...', '............',
  ],
  sword: [
    '..........aa', '.........aaa', '........aaa.', '.......aaa..', '......aaa...', '..b..aaa....',
    '...baaa.....', '....bb......', '...bcb......', '..cc..b.....', '.cc.........', '............',
  ],
  skull: [
    '.b........b.', '.bbaaaaaabb.', '..aaaaaaaa..', '.aaaaaaaaaa.', '.accaaaacca.', '.accaaaacca.',
    '.aaaaccaaaa.', '..aaaaaaaa..', '...a.aa.a...', '...aaaaaa...', '............', '............',
  ],
  scroll: [
    '............', '.b........b.', '.baaaaaaaab.', '.bacccacaab.', '.baaaaaaaab.', '.bacaccccab.',
    '.baaaaaaaab.', '.baccacccab.', '.baaaaaaaab.', '.b........b.', '............', '............',
  ],
  cannon: [
    '............', '.........c.c', '......aaaaa.', '....aaaaaaac', '...aaaaaaa..', '..aaaaaa....',
    '..bbbbbbbb..', '.bbcbbbbcbb.', '.bcccbbcccb.', '.bbcbbbbcbb.', '..bb....bb..', '............',
  ],
  people: [
    '.....aa.....', '....aaaa....', '....aaaa....', '.bb..aa..bb.', 'bbbb....bbbb', 'bbbbaaaabbbb',
    '.bbaaaaaabb.', '.b.aacaaa.b.', 'bbbaaaaaabbb', 'bbbaaaaaabbb', 'bbb.a..a.bbb', '............',
  ],
  palace: [
    '.....aa.....', '...aaaaaa...', '.aaaaaaaaaa.', 'aa.bbbbbb.aa', '...bcbbcb...', '..aaaaaaaa..',
    'aaaaaaaaaaaa', '..bcbbbbcb..', '..bcbccbcb..', '..bbbbccbb..', '.cccccccccc.', '............',
  ],
  paw: [
    '............', '..a......a..', '.aaa....aaa.', '.aaa.aa.aaa.', '..a.aaaa.a..', '....aaaa....',
    '...aaaaaa...', '..aaaaaaaa..', '..aaaaaaaa..', '...aaaaaa...', '............', '............',
  ],
  qilin: [
    '.b.......b..', '.bb.....bb..', '..bbaaaab...', '...aaaaaaa..', '..aacaaaaaa.', '..aaaaaaaaaa',
    '...aaaaa.ccc', '...aaaa.....', '..aaaaa.....', '.aaaaaa.....', 'aaaaaaa.....', '............',
  ],
  moon_oath: [
    '..aa........', '.aaa......c.', '.aa....a....', '.aa...aaa...', '..aa.bbbbb..', '.....bbabb.c',
    '.c...baaab..', '.....bbabb..', '......bbb...', '...c..aaa...', '.......a....', '.......b....',
  ],
  gatehouse: [
    '....aaaa....', '..aaaaaaaa..', 'aaabbbbbbaaa', '...bbccbb...', '..aaaaaaaa..', '.abbbbbbbba.',
    '.bb.cccc.bb.', '.bb.c..c.bb.', '.bb.c..c.bb.', 'bbbbccccbbbb', 'bbbbbbbbbbbb', '............',
  ],
  stele_tradition: [
    '....cccc....', '...aaaaaa...', '...aaabaa...', '.c.aabbaa.c.', '...aaabaa...', '...aabbaa...',
    '...aaabaa...', '.c.aaaaaa.c.', '..aaaaaaaa..', '.bbbbbbbbbb.', '.cccccccccc.', '............',
  ],
  sanctuary_furnace: [
    '...aaaaaa...', '.aaaaaaaaaa.', 'aaa......aaa', 'aa..bbbb..aa', 'aa.bbccbb.aa', 'aa.bccccb.aa',
    'aa.bbccbb.aa', 'aa..bbbb..aa', 'aa.b.cc.b.aa', 'aaabbbbbbaaa', 'aaaaaaaaaaaa', '............',
  ],
  mountain_spirit: [
    '.a........a.', '.aa.a..a.aa.', '..aaa..aaa..', '...abbbba...', '..bbaaaabb..', '..bacaaacb..',
    '...aaaaaa...', '..baaccaab..', '.bb.aaaa.bb.', '..b..aa..b..', '....b..b....', '............',
  ],
  war_rig: [
    '............', '.....bb.....', '....bbcc....', '...aaaaaa...', '..aaaccaaa..', '.aaaaaaaaac.',
    '.aaaaaaaaacc', '.bbbbbbbbbb.', '..bb....bb..', '.babb..babb.', '..bb....bb..', '............',
  ],
  titan_edifice: [
    '.....cc.....', '.....cc.....', '....acca....', '....acca....', '...aaccaa...', '...abccba...',
    '..aabccbaa..', '..bbbccbbb..', '.bbbbccbbbb.', '.baabccbaab.', 'bbbbbbbbbbbb', '............',
  ],
  move_mountains: [
    '.....cc.....', '.....cc.....', '....cccc....', '...a.cc.a...', '..aa.cc.aa..', '.aaa.cc.aaa.',
    'aaaa.cc.aaaa', 'aaa..cc..aaa', 'bbbbbbbbbbbb', '.bb.bbbb.bb.', 'bbbb.bb.bbbb', '............',
  ],
  orbital_ark: [
    '.....cc.....', '....acca....', '...aabbaa...', '..aaabbaaa..', '.aabbccbbaa.', 'aaabbccbbaaa',
    'aabbbbbbbbaa', 'a..aaaaaa..a', '...ab..ba...', '..cc....cc..', '..c......c..', '............',
  ],
  coop_revive: [
    '.....cc.....', '....c..c....', '..bb....bb..', '.bbbb..bbbb.', '.bbbbbbbbbb.', '..bbbccbbb..',
    '.a.bbccbb.a.', 'aa..bbbb..aa', '.aaa.bb.aaa.', '..aaaaaaaa..', '...aa..aa...', '............',
  ],
  rift_portal: [
    '....bbbb....', '..bb.aa.bb..', '.b..aaaa..b.', '.b.aa..aa.b.', 'b.aa.cc.aa.b', 'b.a.cccc.a.b',
    'b.a.cccc.a.b', 'b.aa.cc.aa.b', '.b.aa..aa.b.', '.b..aaaa..b.', '..bb.aa.bb..', '....bbbb....',
  ],
  gear: [
    '.....aa.....', '..a.aaaa.a..', '.aaaaaaaaaa.', '..aaabbaaa..', '.aaab..baaa.', 'aaaab..baaaa',
    'aaaab..baaaa', '.aaab..baaa.', '..aaabbaaa..', '.aaaaaaaaaa.', '..a.aaaa.a..', '.....aa.....',
  ],
  bolt: [
    '......aaaa..', '.....aaaa...', '....aaaa....', '...aaaa.....', '..aaaaaaaa..', '.....aaaa...',
    '....aaaa....', '...aaa......', '..aa........', '.a..........', '....c...c...', '............',
  ],
  mountain: [
    '............', '.......c....', '......aac...', '.....aaaa...', '..c.aaaaaa..', '.aaaaaaaaaa.',
    'aaaaabaaaaaa', 'aabbbbbbbaaa', 'bbbbbbbbbbbb', '.c.c.c.c.c.c', '............', '............',
  ],
  taiji: [
    '....aaaa....', '..aaaaaabb..', '.aaaaabbbbb.', '.aacaabbbbb.', 'aaaaabbbbbbb', 'aaaaabbbbbbb',
    'aaaaaaabbbbb', 'aaaaaaaabbbb', '.aaaaaabbcb.', '.aaaaaabbbb.', '..aaaabbbb..', '....bbbb....',
  ],
  pill: [
    '............', '....aaaa....', '..aaccaaaa..', '..acaaaaaa..', '.aaaaaaaaaa.', '.aaaaaaaaab.',
    '.aaaaaaaaab.', '..aaaaaaab..', '..aaaaaabb..', '....bbbb....', '..c......c..', '.c........c.',
  ],
  planet: [
    '............', '....aaaa....', '..aaaaaaaa..', '.aacaaaaaaa.', 'bbbbbbbbbbbb', '.aaaaaaaaaa.',
    '.aaaaaaaaaa.', '..aaaaaaaa..', '....aaaa....', '............', '..c.....c...', '............',
  ],
  flagship: [
    '.....aa.....', '....aaaa....', '....acca....', '...aaccaa...', '..aaaaaaaa..', '.aaabbbbaaa.',
    'aaaabbbbaaaa', 'aa..aaaa..aa', 'a...aaaa...a', '....b..b....', '...cc..cc...', '...c....c...',
  ],
  dyson: [
    '....bccb....', '..bb....bb..', '.b..aaaa..b.', '.b.aacaaa.b.', 'c..aaccaa..c', 'cbbaaccaabbc',
    'cbbaaaaaabbc', 'c..aaaaaa..c', '.b..aaaa..b.', '.b........b.', '..bb....bb..', '....bccb....',
  ],
  crown: [
    '............', '.c...cc...c.', '.a...aa...a.', '.aa.aaaa.aa.', '.aaaaaaaaaa.', '.abaabbaaba.',
    '.aaaaaaaaaa.', '.bbbbbbbbbb.', '.cccccccccc.', '............', '............', '............',
  ],
  apex_origin: [
    '.....cc.....', '.....aa.....', '..b..aa..b..', '.b..aaaa..b.', '...aaccaa...', 'ccaaaccaaacc',
    'ccaaaccaaacc', '...aaccaa...', '.b..aaaa..b.', '..b..aa..b..', '.....aa.....', '.....cc.....',
  ],
};

const TIERS = {
  bronze: { name: '铜印', rim: '#c58a4a', rimHi: '#f0b878', bg: '#2a1a10', css: '#d39a5c' },
  silver: { name: '银印', rim: '#9fb0c4', rimHi: '#e6eef8', bg: '#16202c', css: '#cfd8e3' },
  gold: { name: '金印', rim: '#d9a92e', rimHi: '#ffe9a8', bg: '#2b1608', css: '#f2c94c' },
  legend: { name: '天命', rim: '#d6452f', rimHi: '#ffd27a', bg: '#260a12', css: '#ff8a5c' },
};

// ---------------------------------------------------------------------
// 二、34 项成就定义（id 即 Steamworks API 名称）
// ---------------------------------------------------------------------
const CHAPTERS = [
  { id: 1, name: '壹 · 残火求生', sub: '孤身于荒原残火旁醒来，垦田、点火、垂钓' },
  { id: 2, name: '贰 · 拾遗斩妖', sub: '深入旧世废都，以剑与法诀斩开生路' },
  { id: 3, name: '叁 · 开宗镇关', sub: '广收门人，四关镇岳，月下同契，千年宗谱' },
  { id: 4, name: '肆 · 天工山灵', sub: '洞天灵工，山灵缔约，纪元跃迁，金丹大道' },
  { id: 5, name: '伍 · 星海万界', sub: '破界升维，决战深空，终至万界归源' },
];

const _n = (v) => (typeof v === 'number' && isFinite(v) ? v : 0);
const _alive = (e) => e && (typeof e.hp !== 'number' || e.hp > 0);

export const ACHIEVEMENTS = [
  // ===== 壹 · 残火求生 =====
  {
    id: 'ACH_FIRST_FIELD', name: '初辟灵田', chapter: 1, tier: 'bronze', glyph: 'sprout',
    pal: { a: '#7bd88f', b: '#8a5a32', c: '#5a3a1e' },
    desc: '全宗在田间播下 3 垄种子。', title: '拓荒者',
    lore: '第一粒灵种入土的那一刻，荒原便不再只是荒原。',
    reward: { credits: 30 },
    check: (g) => ({ cur: _n(g.stats?.cropsPlanted), target: 3 }),
  },
  {
    id: 'ACH_HARVEST', name: '丰收满仓', chapter: 1, tier: 'bronze', glyph: 'grain',
    pal: { a: '#f2c94c', b: '#c0392b', c: '#fff' },
    desc: '累计收获灵植 10 次。', title: '五谷仙农',
    lore: '仓廪实而道心安，宗门的根基自稻穗中生长。',
    reward: { credits: 60, science: 10 },
    check: (g) => ({ cur: _n(g.stats?.cropsHarvested), target: 10 }),
  },
  {
    id: 'ACH_EMBER', name: '薪火长明', chapter: 1, tier: 'bronze', glyph: 'flame',
    pal: { a: '#ff7a3d', b: '#ffc857', c: '#fff4c2' },
    desc: '建成一座聚灵篝火或霓虹聚灵灯，照亮长夜。', title: '守火人',
    lore: '长夜里只要还有一簇火光，影魔便不敢近身。',
    reward: { credits: 30 },
    check: (g, c) => ({ cur: c.lights, target: 1 }),
  },
  {
    id: 'ACH_FISH', name: '垂钓灵泉', chapter: 1, tier: 'bronze', glyph: 'fish',
    pal: { a: '#ff9f68', b: '#5fd3e6', c: '#1b1b1b' },
    desc: '于灵泉河畔垂钓，成功钓获灵泉锦鲤。', title: '灵泉钓叟',
    lore: '一竿一线一壶茶，灵泉之下自有乾坤。',
    reward: { credits: 40 },
    check: (g) => ({ cur: _n(g.stats?.ach?.fish), target: 1 }),
  },
  // ===== 贰 · 拾遗斩妖 =====
  {
    id: 'ACH_SCAVENGE', name: '废都拾遗', chapter: 2, tier: 'bronze', glyph: 'chest',
    pal: { a: '#b07a45', b: '#5a3a1e', c: '#f2c94c' },
    desc: '走进旧世废墟，搜刮 3 处室内货架。', title: '废都拾荒客',
    lore: '旧世的货架上落满灰尘，也藏着活下去的答案。',
    reward: { credits: 50, science: 15 },
    check: (g, c) => ({ cur: c.interiorLooted, target: 3 }),
  },
  {
    id: 'ACH_FIRST_BLOOD', name: '初试锋芒', chapter: 2, tier: 'bronze', glyph: 'sword',
    pal: { a: '#dfe8f2', b: '#c0392b', c: '#8a5a32' },
    desc: '累计击杀 10 名魔尸、妖兽或劫修。', title: '初露锋芒',
    lore: '剑锋初试，方知自己也能守护身后之人。',
    reward: { credits: 60 },
    check: (g) => ({ cur: _n(g.stats?.kills), target: 10 }),
  },
  {
    id: 'ACH_SLAYER', name: '斩妖除魔', chapter: 2, tier: 'gold', glyph: 'skull',
    pal: { a: '#e9dcc0', b: '#c0392b', c: '#2a0a0a' },
    desc: '斩杀任意一位镇界强敌（妖王 / 古煞王 / 城主大将）。', title: '斩妖人',
    lore: '妖王倒下的轰鸣声中，九州第一次记住了你的名字。',
    reward: { credits: 200, daoPoints: 1 },
    check: (g) => ({ cur: _n(g.stats?.ach?.bosses), target: 1 }),
  },
  {
    id: 'ACH_SCROLL', name: '神通初成', chapter: 2, tier: 'silver', glyph: 'scroll',
    pal: { a: '#f3e6c4', b: '#8a2f1f', c: '#c0392b' },
    desc: '施放任意一卷修仙功法卷轴。', title: '法诀行者',
    lore: '灵气自指尖奔涌而出，凡人与修士的界线就此划开。',
    reward: { science: 40 },
    check: (g) => ({ cur: _n(g.stats?.ach?.scrollsCast), target: 1 }),
  },
  {
    id: 'ACH_CANNON', name: '炮火洗地', chapter: 2, tier: 'silver', glyph: 'cannon',
    pal: { a: '#8f9bab', b: '#6b4423', c: '#ffb347' },
    desc: '锻造出天工单兵破城炮，让工业之火轰鸣。', title: '天工炮师',
    lore: '道纹刻入炮膛，一声轰鸣，城墙化为齑粉。',
    reward: { credits: 150, science: 30 },
    check: (g) => ({ cur: _hasHeavyCannon(g) ? 1 : 0, target: 1 }),
  },
  // ===== 叁 · 开宗御兽 =====
  {
    id: 'ACH_DISCIPLES', name: '开宗收徒', chapter: 3, tier: 'silver', glyph: 'people',
    pal: { a: '#f2c94c', b: '#5fd3b0', c: '#fff' },
    desc: '招收新门人，使宗门人数超过开山时并至少有 3 名门人。', title: '开山祖师',
    lore: '有人循着篝火而来，称你一声「掌门」。',
    reward: { credits: 120 },
    check: (g) => ({ cur: (g.disciples || []).filter(_alive).length, target: Math.max(3, _n(g.stats?.initialRosterCount) + 1) }),
  },
  {
    id: 'ACH_THRONE', name: '太初登座', chapter: 3, tier: 'gold', glyph: 'palace',
    pal: { a: '#d6452f', b: '#f2c94c', c: '#5a3a1e' },
    desc: '建成太初宗门大殿，并亲自登临殿前宝座。', title: '太初掌门',
    lore: '宝座之上俯瞰山门，蓝图自心中铺展。',
    reward: { credits: 150, daoPoints: 1 },
    check: (g, c) => ({ cur: g.stats?.ach?.seated ? 1 : 0, target: 1, hint: c.palace ? '大殿已建成，靠近宝座按 F 登座' : '' }),
  },
  {
    id: 'ACH_TAME', name: '契约山海', chapter: 3, tier: 'silver', glyph: 'paw',
    pal: { a: '#7ee8fa', b: '#2a6f7a', c: '#fff' },
    desc: '驯服第一只山海灵兽。', title: '御兽童子',
    lore: '灵兽低下头颅，以额触你掌心——契约已成。',
    reward: { credits: 80 },
    check: (g, c) => ({ cur: Math.max(c.tamedNow, _n(g.stats?.tamedCount) > 0 ? 1 : 0, (g.stats?.ach?.species || []).length), target: 1 }),
  },
  {
    id: 'ACH_BEASTLORD', name: '山海万兽主', chapter: 3, tier: 'gold', glyph: 'qilin',
    pal: { a: '#e9c46a', b: '#c0392b', c: '#38f9d7' },
    desc: '驯服 3 种山海灵兽，或锻造出传说坐骑机甲麒麟。', title: '万兽之主',
    lore: '灵鹿、白虎、青鸾、麒麟……山海万兽皆听你号令。',
    reward: { credits: 300, daoPoints: 1 },
    check: (g) => {
      const sp = g.stats?.ach?.species || [];
      return { cur: sp.includes('mecha_qilin') ? 3 : Math.min(3, sp.length), target: 3 };
    },
  },
  {
    id: 'ACH_BOND_OATH', name: '月下同契', chapter: 3, tier: 'gold', glyph: 'moon_oath',
    pal: { a: '#ffe9a8', b: '#e04838', c: '#ff9ebb' },
    desc: '与核心伙伴完成羁绊终章，缔结道侣或生死之誓。', title: '同心誓约',
    lore: '旧世残火终成万家灯火，而这一盏，只为你我而燃。',
    reward: { credits: 500, science: 100, daoPoints: 2 },
    check: (g) => ({
      cur: Object.values(g.stats?.bonds || {}).some((b) => b?.completed) ? 1 : 0,
      target: 1,
    }),
  },
  {
    id: 'ACH_PASS_GATEHOUSE', name: '四关镇岳', chapter: 3, tier: 'gold', glyph: 'gatehouse',
    pal: { a: '#e9c46a', b: '#c0392b', c: '#38f9d7' },
    desc: '建成一座镇山关楼，或成功守御关隘（含《南关一夜》）以固山门。', title: '镇关大将',
    lore: '一夫当关，万灯长明；凡踏入关内者，皆受宗门庇护。',
    reward: { credits: 220, science: 50 },
    check: (g, c) => ({ cur: Math.min(1, _countPassGatehouses(g, c)), target: 1 }),
  },
  // ===== 肆 · 天工文明 =====
  {
    id: 'ACH_AUTOMATION', name: '天工自转', chapter: 4, tier: 'silver', glyph: 'gear',
    pal: { a: '#b8c4d4', b: '#e9c46a', c: '#000' },
    desc: '建成 5 台自动产线机器（钻机 / 熔炉 / 装配机 / 储物枢纽）。', title: '天工匠首',
    lore: '齿轮咬合，符文流转，产线从此不眠不休。',
    reward: { science: 80 },
    check: (g, c) => ({ cur: c.machines, target: 5 }),
  },
  {
    id: 'ACH_GRID', name: '灵能电网', chapter: 4, tier: 'gold', glyph: 'bolt',
    pal: { a: '#38bdf8', b: '#fff', c: '#ffe066' },
    desc: '宗门灵能电网总发电量达到 80kW。', title: '雷枢司命',
    lore: '风雷符车与八卦光伏齐鸣，万灯通明。',
    reward: { credits: 200, science: 120 },
    check: (g) => ({ cur: Math.round(_n(g.stats?.ach?.peakGen)), target: 80, unit: 'kW' }),
  },
  {
    id: 'ACH_WONDERS', name: '大好河山', chapter: 4, tier: 'silver', glyph: 'mountain',
    pal: { a: '#5fa886', b: '#2f5e4b', c: '#fff' },
    desc: '探访 3 处九州世界奇观。', title: '九州行者',
    lore: '登临奇观，方知天地之大、山河之壮。',
    reward: { credits: 200, science: 60 },
    check: (g, c) => ({ cur: c.landmarksFound, target: 3 }),
  },
  {
    id: 'ACH_ERA4', name: '纪元跃迁', chapter: 4, tier: 'gold', glyph: 'taiji',
    pal: { a: '#f3e6c4', b: '#1b1b1b', c: '#38bdf8' },
    desc: '宗门文明步入第四纪 · 灵能电气。', title: '纪元先驱',
    lore: '上古道纹刻入芯片，旧世与仙途在此合流。',
    reward: { science: 150, credits: 200 },
    check: (g) => ({ cur: Math.min(4, _n(g.era) + 1), target: 4, label: `第${['一', '二', '三', '四', '五', '六'][Math.min(5, _n(g.era))]}纪` }),
  },
  {
    id: 'ACH_GOLDEN_CORE', name: '大道金丹', chapter: 4, tier: 'gold', glyph: 'pill',
    pal: { a: '#ffd54a', b: '#c58a12', c: '#ffe9a8' },
    desc: '修为突破至金丹大道境界或更高。', title: '金丹真人',
    lore: '丹成一粒，吞入腹中，我命由我不由天。',
    reward: { daoPoints: 2 },
    check: (g) => ({ cur: Math.min(4, _n(g.player?.realm)), target: 4, label: (CFG.REALMS || [])[_n(g.player?.realm)]?.name }),
  },
  {
    id: 'ACH_MOUNTAIN_SANCTUARY', name: '洞天灵工', chapter: 4, tier: 'gold', glyph: 'sanctuary_furnace',
    pal: { a: '#8c99ad', b: '#e9a84c', c: '#38f9d7' },
    desc: '于山腹洞府建成地脉共鸣炉，或在亲手凿出的洞府中完成破境大典。', title: '洞天巨匠',
    lore: '凿山成府，引脉入炉——天地灵气与天工齿轮自此共振。',
    reward: { credits: 320, science: 140, daoPoints: 1 },
    check: (g, c) => ({ cur: _hasMountainSanctuary(g, c) ? 1 : 0, target: 1 }),
  },
  {
    id: 'ACH_GUARDIAN_PACT', name: '山灵缔约', chapter: 4, tier: 'gold', glyph: 'mountain_spirit',
    pal: { a: '#6ee7d8', b: '#e9c46a', c: '#ffffff' },
    desc: '在太古守护山灵苏醒后，以缔约、安抚或迁引和平化解其怒。', title: '山河知己',
    lore: '敬山者，山亦护之；自此四方灵脉与宗门同息共生。',
    reward: { credits: 360, science: 120, daoPoints: 1 },
    check: (g) => ({ cur: Math.min(1, _countGuardianPacts(g)), target: 1 }),
  },
  {
    id: 'ACH_SECT_TRADITION', name: '千年宗谱', chapter: 4, tier: 'gold', glyph: 'stele_tradition',
    pal: { a: '#d9ccb2', b: '#c0392b', c: '#ffd27a' },
    desc: '确立至少 1 条宗门传世传统，铭刻山河与门人的共同记忆。', title: '传道宗师',
    lore: '凡人会老去，屋舍会翻新，唯有传世宗风代代不绝。',
    reward: { credits: 260, science: 60, daoPoints: 1 },
    check: (g) => ({ cur: Math.min(1, _countAdoptedTraditions(g)), target: 1 }),
  },
  {
    id: 'ACH_MOBILE_RIG', name: '铁骑巡疆', chapter: 4, tier: 'silver', glyph: 'war_rig',
    pal: { a: '#d4dce8', b: '#e9a84c', c: '#38f9d7' },
    desc: '在车库逐格拼装并亲自驾驶一辆陆行灵能战车驰骋九州大地。', title: '铁骑统领',
    lore: '钢铁车轮碾过荒原，流动的宗门壁垒从此所向披靡。',
    reward: { credits: 420, science: 120 },
    check: (g) => _checkMobileRig(g),
  },
  {
    id: 'ACH_CONTINENT_MEGASTRUCTURE', name: '擎天巨构', chapter: 4, tier: 'gold', glyph: 'titan_edifice',
    pal: { a: '#e9c46a', b: '#8899b0', c: '#38f9d7' },
    desc: '在母陆完成一座 3×3 或 5×3 多阶段实体巨构的竣工启阵。', title: '擎天巨匠',
    lore: '三阶龙骨拔地而起，凡人之躯终铸改天换地之器。',
    reward: { credits: 800, science: 280, daoPoints: 1 },
    check: (g) => ({ cur: Math.min(1, _countContinentMegastructures(g)), target: 1 }),
  },
  {
    id: 'ACH_COOP_REVIVE', name: '生死之交', chapter: 4, tier: 'silver', glyph: 'coop_revive',
    pal: { a: '#ffe4b5', b: '#e04838', c: '#38f9d7' },
    desc: '在好友联机中共患难：成功拉起倒地仙友、被队友救起，或携手完成联机战车协同/秘境共斗。', title: '生死同袍',
    lore: '危难之际伸出的一只手，胜过千座灵矿万枚金丹。',
    reward: { credits: 480, science: 120, daoPoints: 1 },
    check: (g) => ({ cur: Math.min(1, _countCoopReviveMilestones(g)), target: 1 }),
  },
  {
    id: 'ACH_RIFT_CONQUEROR', name: '秘境主宰', chapter: 4, tier: 'gold', glyph: 'rift_portal',
    pal: { a: '#c084fc', b: '#f2c94c', c: '#38f9d7' },
    desc: '深入任意上古肉鸽秘境，斩破群魔与镇关魔将并成功通关凯旋。', title: '秘境主宰',
    lore: '秘境流光熄灭之时，唯余满地神兵与不灭道心。',
    reward: { credits: 900, science: 260, daoPoints: 1 },
    check: (g) => ({ cur: Math.min(1, _countRiftsCleared(g)), target: 1 }),
  },
  // ===== 伍 · 星海万界 =====
  {
    id: 'ACH_STARSEA', name: '冲出母陆', chapter: 5, tier: 'legend', glyph: 'planet',
    pal: { a: '#5fd3e6', b: '#e9c46a', c: '#fff' },
    desc: '破界升维，宗门疆域跨出九州母陆，迈向星球与星系。', title: '星海开拓者',
    lore: '九州已在脚下，沧澜灵星在身后旋转。',
    reward: { credits: 1500, science: 300 },
    check: (g) => ({ cur: Math.min(1, _n(g.cosmos?.maxScale)), target: 1 }),
  },
  {
    id: 'ACH_SPACE_ARMADA', name: '星海舰队司令', chapter: 5, tier: 'legend', glyph: 'flagship',
    pal: { a: '#d8e6f5', b: '#e9c46a', c: '#38f9d7' },
    desc: '在深空星际舰队战中击败 1 座轨道泰坦母舰。', title: '星海提督',
    lore: '太初仙舟列阵虚空，炮火所指，星辰为之震颤。',
    reward: { credits: 3000, science: 600, daoPoints: 1 },
    check: (g) => ({ cur: Math.max(_n(g.stats?.ach?.spaceWins), _n(g.stats?.spaceWins)), target: 1 }),
  },
  {
    id: 'ACH_MEGASTRUCTURE', name: '天工星际巨构', chapter: 5, tier: 'legend', glyph: 'dyson',
    pal: { a: '#ff9f43', b: '#f2c94c', c: '#38f9d7' },
    desc: '在诸天星图建成任意 1 座宇宙巨构（戴森灵环 / 降维打击炮 / 星门跃迁枢纽）。', title: '巨构宗师',
    lore: '以恒星为炉，以星轨为阵，天工之道终至无涯。',
    reward: { credits: 4000, science: 800, daoPoints: 1 },
    check: (g) => ({ cur: _countMegastructures(g), target: 1 }),
  },
  {
    id: 'ACH_MULTIVERSE', name: '多元宇宙之主', chapter: 5, tier: 'legend', glyph: 'crown',
    pal: { a: '#ffd27a', b: '#d6452f', c: '#c084fc' },
    desc: '踏入多元宇宙（第 6 重尺度），并征服至少一座外部位面主宰。', title: '万界至尊',
    lore: '万重宇宙的星辰为你低垂。',
    reward: { credits: 10000, science: 2000, daoPoints: 3 },
    check: (g) => {
      const ms = _n(g.cosmos?.maxScale);
      const conq = _multiverseConquests(g);
      const done = !!g.ultimateVictory || (ms >= 6 && conq >= 1);
      return { cur: done ? 7 : Math.min(6, ms) + Math.min(1, conq), target: 7, label: `维度 ${Math.min(ms, 6)}/6 · 位面 ${Math.min(conq, 1)}/1` };
    },
  },
  {
    id: 'ACH_APEX_TRIAL', name: '万界归源', chapter: 5, tier: 'legend', glyph: 'apex_origin',
    pal: { a: '#ffd27a', b: '#c084fc', c: '#38f9d7' },
    desc: '亲率舰队通关三阶段【万界归源终极试炼】，证道星海归宗。', title: '归源圣尊',
    lore: '天工为骨，道法为魂，残火为心——万界星河终归于此。',
    reward: { credits: 20000, science: 5000, daoPoints: 5 },
    check: (g) => ({ cur: g.stats?.apexTrialCleared ? 1 : 0, target: 1 }),
  },
  {
    id: 'ACH_MOVE_MOUNTAINS', name: '移山填海', chapter: 5, tier: 'legend', glyph: 'move_mountains',
    pal: { a: '#e9c46a', b: '#5fd3e6', c: '#ff6b4a' },
    desc: '施展超越自然伟力的天基或地脉敕令，亲手夷平山脉、填海造陆或引脉开河。', title: '移山真君',
    lore: '山可移，海可填——天地舆图，从此由宗门执笔重绘。',
    reward: { credits: 2400, science: 600, daoPoints: 2 },
    check: (g) => ({ cur: Math.min(1, _countTerraformingOps(g)), target: 1 }),
  },
  {
    id: 'ACH_ORBITAL_SHIP', name: '巡天仙舰', chapter: 5, tier: 'legend', glyph: 'orbital_ark',
    pal: { a: '#f0e6d2', b: '#e9c46a', c: '#38f9d7' },
    desc: '经破穹发射井升空送件，在近地轨道逐格拼装建成巡天仙舰并派驻门人启航。', title: '巡天舰主',
    lore: '一砖一瓦皆由母陆升空，万里星穹终成宗门行宫。',
    reward: { credits: 5000, science: 1200, daoPoints: 2 },
    check: (g) => _checkOrbitalShip(g),
  },
];

const ACH_BY_ID = Object.fromEntries(ACHIEVEMENTS.map((a) => [a.id, a]));

// ---------------------------------------------------------------------
// 三、状态采样工具
// ---------------------------------------------------------------------
function _multiverseConquests(g) {
  const layers = g.cosmos?.layers;
  if (!layers || typeof layers !== 'object') return 0;
  let n = 0;
  for (const [k, nodes] of Object.entries(layers)) {
    if (Number(k) < 6 || !Array.isArray(nodes)) continue;
    n += nodes.filter((nd) => nd && nd.faction === 'player' && !nd.isHome).length;
  }
  return n;
}

function _countMegastructures(g) {
  let n = 0;
  const direct = g.cosmos?.megastructures;
  if (Array.isArray(direct)) {
    n += direct.length;
  } else if (direct && typeof direct === 'object') {
    for (const v of Object.values(direct)) {
      if (typeof v === 'number' && isFinite(v) && v > 0) n += v;
      else if (v === true) n += 1;
    }
  }
  const layers = g.cosmos?.layers;
  if (layers && typeof layers === 'object') {
    for (const nodes of Object.values(layers)) {
      if (!Array.isArray(nodes)) continue;
      for (const nd of nodes) {
        if (nd && nd.faction === 'player' && Array.isArray(nd.megastructures)) {
          n += nd.megastructures.length;
        }
      }
    }
  }
  return n;
}

function _countPassGatehouses(g, c) {
  if (_n(c?.passGatehouses) > 0) return _n(c.passGatehouses);
  const ps = g.passSiege;
  if (ps && typeof ps === 'object') {
    if (_n(ps.totalSiegesWon) > 0 || _n(ps.siegesWon) > 0 || _n(ps.totalVictories) > 0 || _n(ps.victories) > 0
      || ps.southPassSlice?.status === 'resolved'
      || ps.southPassResolved || ps.nightOfSouthPass?.resolved || ps.nightOfSouthPass?.completed) {
      return 1;
    }
    const list = Array.isArray(ps.passes) ? ps.passes : (ps.passes && typeof ps.passes === 'object' ? Object.values(ps.passes) : []);
    for (const p of list) {
      if (!p) continue;
      if (_n(p.gatehouseCount) > 0 || _n(p.gatehouses) > 0 || _n(p.victories) > 0 || _n(p.defended) > 0 || _n(p.defendedCount) > 0 || p.namedAfter || p.customName) {
        return 1;
      }
    }
  }
  if (_n(g.sectTraditions?.counters?.passesDefended) > 0) return 1;
  if (_n(g.stats?.passGatehouses) > 0 || _n(g.stats?.passSiegesWon) > 0 || _n(g.stats?.ach?.passGatehouses) > 0) return 1;
  return 0;
}

const PEACEFUL_GUARDIAN_OUTCOMES = new Set(['pact', 'appease', 'guide', 'pacify', 'pacify_spring', 'befriend', 'ally', 'harmonized']);
function _isPeacefulGuardianOutcome(val) {
  if (!val) return false;
  if (typeof val === 'string') return PEACEFUL_GUARDIAN_OUTCOMES.has(val.toLowerCase());
  if (typeof val === 'object') {
    for (const k of ['guardianResolution', 'guardianOutcome', 'resolution', 'outcome', 'choice', 'status', 'state']) {
      if (typeof val[k] === 'string' && PEACEFUL_GUARDIAN_OUTCOMES.has(val[k].toLowerCase())) return true;
    }
    if (val.pacted || val.appeased || val.guided || val.pacified) return true;
  }
  return false;
}

function _countGuardianPacts(g) {
  let n = Math.max(
    _n(g.stats?.guardianPacts),
    _n(g.stats?.ach?.guardianPacts),
    _n(g.sectTraditions?.counters?.guardiansPacified)
  );
  const eco = g.ecology;
  if (eco && typeof eco === 'object') {
    if (Array.isArray(eco.pacts)) n = Math.max(n, eco.pacts.filter(Boolean).length);
    else if (eco.pacts && typeof eco.pacts === 'object') n = Math.max(n, Object.values(eco.pacts).filter(Boolean).length);
    let found = 0;
    for (const src of [eco.basins, eco.guardians, eco.resolvedGuardians, eco.encounters, eco.history]) {
      if (!src || typeof src !== 'object') continue;
      const vals = Array.isArray(src) ? src : Object.values(src);
      for (const v of vals) {
        if (_isPeacefulGuardianOutcome(v) || _isPeacefulGuardianOutcome(v?.guardian)) found++;
      }
    }
    n = Math.max(n, found);
  }
  const ps = g.passSiege;
  if (ps && (
    (ps.southPassSlice?.status === 'resolved' && ps.southPassSlice?.choice === 'pacify_spring')
    || ps.southPassChoice === 'pacify_spring'
    || ps.nightOfSouthPass?.choice === 'pacify_spring'
  )) {
    n = Math.max(n, 1);
  }
  return n;
}

function _hasMountainSanctuary(g, c) {
  if (_n(c?.mountainFurnaces) > 0) return true;
  if (_n(g.stats?.mountainAscensions) > 0 || _n(g.stats?.caveAscensions) > 0
    || _n(g.resonance?.ascensions) > 0 || _n(g.resonance?.ascensionCount) > 0) return true;
  for (const d of g.disciples || []) {
    if (d && d.mountainSoulAura && typeof d.mountainSoulAura === 'object') return true;
  }
  return false;
}

function _countAdoptedTraditions(g) {
  let n = Math.max(_n(g.stats?.traditionsAdopted), _n(g.stats?.ach?.traditionsAdopted));
  for (const tr of [g.sectTraditions, g.traditions, g.stats?.sectTraditions, g.stats?.traditions]) {
    if (!tr) continue;
    if (Array.isArray(tr)) {
      n = Math.max(n, tr.filter(Boolean).length);
    } else if (typeof tr === 'object') {
      for (const k of ['active', 'adopted', 'activeIds', 'enacted', 'enactedIds', 'selected', 'adoptedIds']) {
        const v = tr[k];
        if (Array.isArray(v)) n = Math.max(n, v.filter(Boolean).length);
        else if (v && typeof v === 'object') n = Math.max(n, Object.values(v).filter(Boolean).length);
      }
    }
  }
  return n;
}

function _checkMobileRig(g) {
  const vs = g.vehicles;
  const list = Array.isArray(vs?.vehicles) ? vs.vehicles : [];
  const driven = !!vs?.activeVehicleId
    || _n(vs?.stats?.totalDrivenSec) >= 0.5
    || _n(vs?.stats?.ramHits) > 0
    || _n(vs?.stats?.ramKills) > 0
    || _n(g.stats?.vehiclesDriven) > 0;
  if (driven && (list.length > 0 || _n(vs?.stats?.vehiclesBuilt) > 0 || _n(g.stats?.vehiclesBuilt) > 0 || _n(g.stats?.vehiclesDriven) > 0)) {
    return { cur: 1, target: 1 };
  }
  return { cur: 0, target: 1, hint: list.length > 0 ? '战车已就绪，靠近按 F 登车驾驶' : '' };
}

function _countContinentMegastructures(g) {
  let n = Math.max(_n(g.stats?.megastructuresBuilt), _n(g.stats?.continentMegastructures));
  const ms = g.megastructures;
  if (ms && typeof ms === 'object') {
    let done = 0;
    for (const src of [ms.structures, ms.instances, ms.list, ms.built, Array.isArray(ms) ? ms : null]) {
      if (!src || typeof src !== 'object') continue;
      const vals = Array.isArray(src) ? src : Object.values(src);
      for (const s of vals) {
        if (!s || typeof s !== 'object') continue;
        if (_n(s.stage) >= 3 || s.completed === true || s.status === 'active' || s.status === 'complete' || s.status === 'completed') {
          done++;
        }
      }
    }
    n = Math.max(n, done);
  }
  return n;
}

function _countTerraformingOps(g) {
  const fromTerrainStats = _n(g.stats?.mountainsShattered)
    + _n(g.stats?.mountainsRaised)
    + _n(g.stats?.watersReclaimed)
    + _n(g.stats?.riversCarved)
    + _n(g.stats?.terraformingOps)
    + _n(g.stats?.mountainsMoved);
  const od = g.orbitalDescent;
  const fromOrbital = _n(od?.edictsCast) + _n(od?.stats?.edictsCast) + _n(od?.terraformingCount);
  return Math.max(fromTerrainStats, fromOrbital);
}

function _checkOrbitalShip(g) {
  const ship = g.vehicles?.orbitalShip;
  const mods = ship?.modules && typeof ship.modules === 'object' ? Object.values(ship.modules) : [];
  const modCount = mods.length;
  const hasBridge = mods.some((m) => m && m.moduleId === 'command_bridge');
  const operational = !!ship?.stats?.isOperational
    || (hasBridge && modCount >= 4)
    || _n(ship?.warps) >= 1
    || !!g.stats?.orbitalShipCommissioned;
  if (operational) return { cur: 1, target: 1 };
  return {
    cur: 0,
    target: 1,
    label: modCount > 0 ? `已装模块 ${modCount}/4` : '',
    hint: ship?.unlocked ? '需装配巡天舰桥 + 聚变堆等至少 4 座模块' : '',
  };
}

function _countCoopReviveMilestones(g) {
  const fromStats = _n(g.stats?.coopRevives)
    + _n(g.stats?.coopRevived)
    + _n(g.stats?.coopAssists)
    + _n(g.stats?.coopGunnerShots)
    + _n(g.stats?.coopRiftsCleared)
    + _n(g.stats?.ach?.coopRevives);
  const mp = g.multiplayer || g.mp;
  const fromMp = _n(mp?.revivesCompleted)
    + _n(mp?.stats?.revivesCompleted)
    + (mp?._settledRiftLoot instanceof Set ? mp._settledRiftLoot.size : 0);
  return Math.max(fromStats, fromMp);
}

function _countRiftsCleared(g) {
  let n = Math.max(
    _n(g.stats?.riftsCleared),
    _n(g.stats?.expeditionsCleared),
    _n(g.stats?.coopRiftsCleared),
    _n(g.stats?.ach?.riftsCleared)
  );
  const exp = g.expeditions;
  if (exp && typeof exp === 'object') {
    n = Math.max(
      n,
      _n(exp.riftsCleared),
      _n(exp.totalCleared),
      _n(exp.clearedCount),
      _n(exp.stats?.riftsCleared),
      _n(exp.stats?.cleared),
      _n(exp.stats?.totalCleared)
    );
    if (Array.isArray(exp.clearedIds)) n = Math.max(n, exp.clearedIds.filter(Boolean).length);
    if (Array.isArray(exp.history)) {
      const wins = exp.history.filter((h) => h && (h.cleared === true || h.victory === true || h.status === 'cleared' || h.status === 'victory')).length;
      n = Math.max(n, wins);
    }
  }
  const mp = g.multiplayer || g.mp;
  if (mp?._settledRiftLoot instanceof Set && mp._settledRiftLoot.size > 0) {
    n = Math.max(n, mp._settledRiftLoot.size);
  }
  return n;
}

function _hasHeavyCannon(g) {
  if (g.stats?.ach?.cannon) return true;
  const has = (Array.isArray(g.ownedEquip) && g.ownedEquip.includes('heavy_cannon'))
    || _n(g.inv?.heavy_cannon) > 0
    || g.player?.weapon === 'heavy_cannon'
    || (Array.isArray(g.backpackSlots) && g.backpackSlots.some((s) => s && (s.id === 'heavy_cannon' || s.itemId === 'heavy_cannon')));
  if (has && g.stats?.ach) g.stats.ach.cannon = true;
  return has;
}

const _runtime = new WeakMap(); // game -> { lastEval, lastScan, scan, statsRef, firstEval, lastBossLog, seenBoss, lastSpaceWinLog, seenSpaceWin, lastCd }

function _rt(g) {
  let r = _runtime.get(g);
  if (!r) {
    r = { lastEval: 0, lastScan: 0, scan: null, statsRef: null, firstEval: true, lastBossLog: 0, seenBoss: new WeakSet(), lastSpaceWinLog: 0, seenSpaceWin: new WeakSet(), lastCd: 0 };
    _runtime.set(g, r);
  }
  return r;
}

function _ensureState(g) {
  const r = _rt(g);
  if (!g.stats || typeof g.stats !== 'object') g.stats = {};
  if (r.statsRef !== g.stats) {
    // 新开局 / 读档：以存档内 stats.ach 为准，避免上一局成就串档
    r.statsRef = g.stats;
    r.firstEval = true;
    r.scan = null;
    r.lastScan = 0;
  }
  const s = g.stats;
  if (!s.ach || typeof s.ach !== 'object') s.ach = {};
  const a = s.ach;
  if (!Array.isArray(a.unlocked)) a.unlocked = [];
  if (!a.meta || typeof a.meta !== 'object') a.meta = {};
  for (const k of ['fish', 'bosses', 'scrollsCast', 'peakGen', 'spaceWins', 'passGatehouses', 'guardianPacts', 'mountainSanctuary', 'traditionsAdopted', 'coopRevives', 'riftsCleared']) if (typeof a[k] !== 'number') a[k] = 0;
  if (!Array.isArray(a.species)) a.species = [];
  if (!Array.isArray(a.scrolls)) a.scrolls = [];
  // 外部若预先写入 game.unlockedAchievements（同一局内），合并之
  if (Array.isArray(g.unlockedAchievements) && g.unlockedAchievements !== a.unlocked && !r.firstEval) {
    for (const id of g.unlockedAchievements) if (ACH_BY_ID[id] && !a.unlocked.includes(id)) a.unlocked.push(id);
  }
  g.unlockedAchievements = a.unlocked; // 同一数组引用，随 stats 一并存档
  return a;
}

// 幂等实例钩子：钓鱼成功 + 斩杀强敌日志嗅探（不修改任何源码文件）
function _installHooks(g) {
  if (typeof g.unlockAchievement !== 'function') {
    g.unlockAchievement = (id, opts) => unlockAchievement(g, id, opts);
  }
  if (g.__lsAchHooked) return;
  try {
    Object.defineProperty(g, '__lsAchHooked', { value: true, enumerable: false, configurable: true });
  } catch (_) { g.__lsAchHooked = true; }
  const r = _rt(g);
  if (typeof g.attemptReelFish === 'function') {
    const orig = g.attemptReelFish;
    g.attemptReelFish = function (...args) {
      const before = _n(this.inv?.fish);
      const res = orig.apply(this, args);
      try {
        const diff = _n(this.inv?.fish) - before;
        if (diff > 0 && this.stats?.ach) this.stats.ach.fish += diff;
      } catch (_) {}
      return res;
    };
  }
  if (typeof g.addLog === 'function') {
    const origLog = g.addLog;
    g.addLog = function (msg, ...rest) {
      try {
        if (typeof msg === 'string' && this.stats?.ach) {
          if (msg.includes('斩杀【')) {
            this.stats.ach.bosses += 1;
            r.lastBossLog = performance.now();
          }
          if ((msg.includes('击爆敌方轨道泰坦') || msg.includes('星际捷报')) && performance.now() - r.lastSpaceWinLog > 4000) {
            this.stats.ach.spaceWins = _n(this.stats.ach.spaceWins) + 1;
            r.lastSpaceWinLog = performance.now();
          }
        }
      } catch (_) {}
      return origLog.call(this, msg, ...rest);
    };
  }
}

// 每次评估采样瞬态（登座、施法冷却、峰值电力、灵兽品种、卷轴收藏、Boss 兜底）
function _sampleTransient(g, a) {
  const r = _rt(g);
  const p = g.player || {};
  if (p.seatedAtPalace) a.seated = true;
  const cd = _n(p.scrollCd);
  if (cd > 0 && (r.lastCd <= 0 || cd > r.lastCd + 0.05)) a.scrollsCast += 1;
  r.lastCd = cd;
  if (typeof g.stats?.scrollsCast === 'number') a.scrollsCast = Math.max(a.scrollsCast, g.stats.scrollsCast);
  if (typeof g.stats?.spaceWins === 'number') a.spaceWins = Math.max(_n(a.spaceWins), g.stats.spaceWins);
  if (g.spaceBattle && g.spaceBattle.victorySeq && !r.seenSpaceWin.has(g.spaceBattle)) {
    r.seenSpaceWin.add(g.spaceBattle);
    if (performance.now() - r.lastSpaceWinLog > 4000) {
      a.spaceWins = _n(a.spaceWins) + 1;
      r.lastSpaceWinLog = performance.now();
    }
  }
  a.peakGen = Math.max(a.peakGen, _n(g.power?.gen));
  for (const b of g.beasts || []) {
    if (b?.tamed && !b.arrivedWithParty && b.speciesId && !a.species.includes(b.speciesId)) a.species.push(b.speciesId);
  }
  const scrollIds = Object.keys(CFG.SKILL_SCROLLS || {});
  for (const sid of scrollIds) {
    if (a.scrolls.includes(sid)) continue;
    const inBag = Array.isArray(g.backpackSlots) && g.backpackSlots.some((s) => s && (s.id === sid || s.itemId === sid));
    if (_n(g.inv?.[sid]) > 0 || inBag) a.scrolls.push(sid);
  }
  // 兜底：若日志钩子未生效，检测本帧尚未被清理的已倒下强敌
  if (performance.now() - r.lastBossLog > 2500) {
    const groups = g.enemies && typeof g.enemies === 'object' ? Object.values(g.enemies) : [];
    for (const list of groups) {
      if (!Array.isArray(list)) continue;
      for (const en of list) {
        if (en && en.isBoss && en.hp <= 0 && !r.seenBoss.has(en)) { r.seenBoss.add(en); a.bosses += 1; }
      }
    }
  }
}

// 地图扫描（3 秒节流）：照明、自动机器、大殿、关楼、共鸣炉、室内货架、奇观
function _scan(g, force = false) {
  const r = _rt(g);
  const now = performance.now();
  if (!force && r.scan && now - r.lastScan < 3000) return r.scan;
  const c = {
    lights: 0, machines: 0, palace: false,
    passGatehouses: 0, resonanceFurnaces: 0, mountainFurnaces: 0,
    interiorLooted: 0, interiorTotal: 0, tamedNow: 0, landmarksFound: 0, landmarksTotal: 7,
  };
  const B = CFG.BUILDINGS || {};
  const w = g.worlds?.surface;
  if (w && Array.isArray(w.tiles)) {
    for (const row of w.tiles) {
      if (!Array.isArray(row)) continue;
      for (const t of row) {
        if (!t) continue;
        const b = t.building;
        if (b?.playerBuilt && !b.blueprint && !b.hostile && !b.ancient) {
          if (b.id === 'campfire' || b.id === 'spirit_lamp') c.lights++;
          else if (b.id === 'sect_palace') c.palace = true;
          else if (b.id === 'pass_gatehouse') c.passGatehouses++;
          else if (b.id === 'resonance_furnace') {
            c.resonanceFurnaces++;
            if (t.overheadMountain === true) c.mountainFurnaces++;
          }
          if (B[b.id]?.isMachine) c.machines++;
        }
        if (t.ruin && t.ruin.interior) {
          c.interiorTotal++;
          if (t.ruin.looted) c.interiorLooted++;
        }
      }
    }
  }
  // 旧存档无室内货架时，以废墟搜刮总数兜底
  if (c.interiorTotal === 0) c.interiorLooted = _n(g.stats?.ruinsLooted);
  c.tamedNow = (g.beasts || []).filter((b) => b?.tamed && !b.arrivedWithParty && _alive(b)).length;
  const lms = Array.isArray(w?.landmarks) ? w.landmarks : null;
  if (lms) {
    c.landmarksTotal = lms.length || 7;
    c.landmarksFound = lms.filter((l) => l && l.discovered).length;
  }
  c.landmarksFound = Math.max(c.landmarksFound, _n(g.stats?.landmarksDiscovered));
  r.scan = c;
  r.lastScan = now;
  return c;
}

function _evalOne(g, ach, c) {
  let res;
  try { res = ach.check(g, c) || {}; } catch (_) { res = {}; }
  const target = res.target || 1;
  const cur = Math.max(0, _n(res.cur));
  return { ...res, cur: Math.min(cur, target), target, done: res.done ?? cur >= target, pct: Math.min(1, cur / target) };
}

const _steamSynced = new Set();
const _steamInFlight = new Set();
function _syncSteamAchievement(id, force = false) {
  if (typeof window === 'undefined' || !id) return;
  if (!force && _steamSynced.has(id)) return;
  if (_steamInFlight.has(id)) return;
  try {
    const fn = window.lingshuDesktop?.steam?.unlockAchievement;
    if (typeof fn !== 'function') return;
    _steamInFlight.add(id);
    const ret = fn(id);
    Promise.resolve(ret)
      .then((ok) => {
        if (ok === true) _steamSynced.add(id);
      })
      .catch(() => {})
      .finally(() => {
        _steamInFlight.delete(id);
      });
  } catch (_) {
    _steamInFlight.delete(id);
  }
}

// ---------------------------------------------------------------------
// 四、核心导出：直接解锁 / 评估 / 进度 / 图鉴 / 称号
// ---------------------------------------------------------------------
export function unlockAchievement(game, id, opts = {}) {
  let g = game;
  let achId = id;
  let options = opts;
  if (typeof game === 'string') {
    achId = game;
    options = id || {};
    g = typeof window !== 'undefined' ? window.game : null;
  }
  if (!g || typeof g !== 'object' || typeof achId !== 'string') return false;
  const ach = ACH_BY_ID[achId];
  if (!ach) return false;
  const a = _ensureState(g);
  if (a.unlocked.includes(ach.id)) {
    _syncSteamAchievement(ach.id);
    return false;
  }
  a.unlocked.push(ach.id);
  a.meta[ach.id] = { year: g.year || 1, day: g.day || 1, at: Date.now() };
  _grantReward(g, ach.reward);
  try { g.addLog?.(`成就达成【${ach.name}】——获封称号「${ach.title}」${_rewardText(ach.reward) ? `，${_rewardText(ach.reward)}` : ''}`, 'gold'); } catch (_) {}
  _syncSteamAchievement(ach.id, true);
  if (!a.titleManual) {
    const rank = { bronze: 0, silver: 1, gold: 2, legend: 3 };
    const best = a.unlocked.map((xid) => ACH_BY_ID[xid]).filter(Boolean)
      .reduce((m, x) => (!m || (rank[x.tier] || 0) >= (rank[m.tier] || 0) ? x : m), null);
    if (best) a.title = best.id;
  }
  _playAchievementSound(g);
  if (!options?.silent) showAchievementToast(ach, g);
  return true;
}

export function evaluateAchievements(game, opts = {}) {
  const g = game || (typeof window !== 'undefined' ? window.game : null);
  if (!g || !g.running || !g.player || !g.stats) return [];
  const r = _rt(g);
  const now = performance.now();
  if (!opts.force && now - r.lastEval < 1000) return [];
  r.lastEval = now;

  const a = _ensureState(g);
  _installHooks(g);
  _sampleTransient(g, a);
  const c = _scan(g, !!opts.force);

  const newly = [];
  for (const ach of ACHIEVEMENTS) {
    if (a.unlocked.includes(ach.id)) continue;
    if (_evalOne(g, ach, c).done) newly.push(ach);
  }
  const catchUp = r.firstEval;
  r.firstEval = false;
  if (typeof window !== 'undefined' && typeof window.lingshuDesktop?.steam?.unlockAchievement === 'function') {
    // 桌面端补齐尚未真实同步成功的已解锁成就（返回 false 或异常时自动重试；纯网页零副作用）
    for (const id of a.unlocked) {
      if (!_steamSynced.has(id)) _syncSteamAchievement(id);
    }
  }
  if (!newly.length) return [];

  for (const ach of newly) {
    a.unlocked.push(ach.id);
    a.meta[ach.id] = { year: g.year || 1, day: g.day || 1, at: Date.now() };
    _grantReward(g, ach.reward);
    try { g.addLog?.(`成就达成【${ach.name}】——获封称号「${ach.title}」${_rewardText(ach.reward) ? `，${_rewardText(ach.reward)}` : ''}`, 'gold'); } catch (_) {}
    _syncSteamAchievement(ach.id, true);
  }
  // 未手动佩戴时，称号自动跟随最高品阶的最新功业
  if (!a.titleManual) {
    const rank = { bronze: 0, silver: 1, gold: 2, legend: 3 };
    const best = a.unlocked.map((id) => ACH_BY_ID[id]).filter(Boolean)
      .reduce((m, x) => (!m || (rank[x.tier] || 0) >= (rank[m.tier] || 0) ? x : m), null);
    if (best) a.title = best.id;
  }

  _playAchievementSound(g);
  if (opts.silent) return newly;
  // 读档追溯解锁过多时：前 3 项逐一弹出，其余合并为一条总结
  const showList = catchUp && newly.length > 4 ? newly.slice(0, 3) : newly;
  for (const ach of showList) showAchievementToast(ach, g);
  if (showList.length < newly.length) {
    showAchievementToast({
      id: '__summary', name: `另有 ${newly.length - showList.length} 项功业追溯达成`, glyph: 'crown', tier: 'gold',
      pal: ACH_BY_ID.ACH_MULTIVERSE.pal, desc: '按 [J] 打开《灵枢功业录》查看全部称号与奖励。', title: '', reward: {},
    }, g);
  }
  return newly;
}

function _grantReward(g, rw = {}) {
  if (!rw) return;
  if (!g.inv) g.inv = {};
  if (rw.credits) g.inv.credits = _n(g.inv.credits) + rw.credits;
  if (rw.science) g.inv.science = _n(g.inv.science) + rw.science;
  if (rw.daoPoints && g.player) g.player.daoPoints = _n(g.player.daoPoints) + rw.daoPoints;
  try { g.ui?.updateHud?.(); } catch (_) {}
}

function _rewardText(rw = {}) {
  const parts = [];
  if (rw.credits) parts.push(`灵币 +${rw.credits}`);
  if (rw.science) parts.push(`悟道科研 +${rw.science}`);
  if (rw.daoPoints) parts.push(`道果点 +${rw.daoPoints}`);
  return parts.join(' · ');
}

function _playAchievementSound(g) {
  const au = g.audio;
  if (!au || typeof au.play !== 'function') return;
  try {
    // 新版音效引擎支持 'achievement' 玉磬和弦；旧版则回退古钟
    let src = '';
    try { src = String(au.play) + String(au.constructor); } catch (_) {}
    const supports = /achievement/.test(src) || !!au.supports?.('achievement');
    if (supports) au.play('achievement');
    else au.play('achievement') || au.play('gong');
  } catch (_) {}
}

/** 单项进度快照（HUD / 面板通用） */
export function getAchievementProgress(game) {
  const g = game || window.game;
  if (!g || !g.stats) return { unlocked: 0, total: ACHIEVEMENTS.length, list: [] };
  const a = _ensureState(g);
  const c = _scan(g);
  const list = ACHIEVEMENTS.map((ach) => {
    const unlocked = a.unlocked.includes(ach.id);
    const st = _evalOne(g, ach, c);
    return { id: ach.id, name: ach.name, title: ach.title, chapter: ach.chapter, tier: ach.tier, unlocked, meta: a.meta[ach.id] || null, ...st, done: unlocked || st.done };
  });
  return { unlocked: a.unlocked.length, total: ACHIEVEMENTS.length, list };
}

/** 万象图鉴收集进度：奇观 /7 · 灵兽 /6 · 科技 /12 · 卷轴 /6 · 宇宙尺度 */
export function getCollectionProgress(game) {
  const g = game || window.game;
  if (!g) return null;
  const a = g.stats ? _ensureState(g) : { species: [], scrolls: [] };
  const c = g.stats ? _scan(g) : { landmarksFound: 0, landmarksTotal: 7 };
  const lms = Array.isArray(g.worlds?.surface?.landmarks) ? g.worlds.surface.landmarks : [];
  const lmDefs = Array.isArray(LM.LANDMARK_DEFS) ? LM.LANDMARK_DEFS : [];
  const landmarkItems = (lms.length ? lms : lmDefs.map((d) => ({ id: d.id, defId: d.id }))).map((l) => {
    const def = (typeof LM.getLandmarkDef === 'function' && (LM.getLandmarkDef(l.defId) || LM.getLandmarkDef(l.id) || LM.getLandmarkDef(l.def))) || l;
    return { name: def.name || l.name || '奇观', found: !!l.discovered };
  });
  const beasts = CFG.BEAST_SPECIES || {};
  const techs = CFG.TECHS || [];
  const scrolls = CFG.SKILL_SCROLLS || {};
  const ms = _n(g.cosmos?.maxScale);
  const techSet = new Set(g.unlockedTechs || []);
  return {
    landmarks: { cur: c.landmarksFound, total: c.landmarksTotal || 7, items: landmarkItems },
    beasts: { cur: Object.keys(beasts).filter((k) => a.species.includes(k)).length, total: Object.keys(beasts).length || 6, items: Object.values(beasts).map((b) => ({ name: b.name, found: a.species.includes(b.id) })) },
    techs: { cur: techs.filter((t) => techSet.has(t.id)).length, total: techs.length || 12, items: techs.map((t) => ({ name: t.name, found: techSet.has(t.id) })) },
    scrolls: { cur: Object.keys(scrolls).filter((k) => a.scrolls.includes(k)).length, total: Object.keys(scrolls).length || 6, items: Object.values(scrolls).map((s) => ({ name: s.name, found: a.scrolls.includes(s.id) })) },
    cosmos: { cur: ms, total: 6, name: _scaleName(ms), items: [0, 1, 2, 3, 4, 5, 6].map((i) => ({ name: _scaleName(i), found: ms >= i })) },
  };
}

function _scaleName(i) {
  const names = ['九州大陆', '沧澜灵星', '太初星系', '紫微星河', '鸿蒙星海', '大千宇宙'];
  return i < names.length ? names[i] : `第 ${i - 5} 重多元宇宙`;
}

/** 当前佩戴称号 */
export function getAchievementTitle(game) {
  const g = game || window.game;
  const a = g?.stats?.ach;
  if (!a || !Array.isArray(a.unlocked) || !a.unlocked.length) return null;
  const id = a.unlocked.includes(a.title) ? a.title : a.unlocked[a.unlocked.length - 1];
  const ach = ACH_BY_ID[id];
  return ach ? { id, title: ach.title, name: ach.name, tier: ach.tier, badge: getAchievementBadgeURL(id, true) } : null;
}

export function equipAchievementTitle(game, id) {
  const g = game || window.game;
  const a = g?.stats?.ach;
  if (!a || !a.unlocked?.includes(id)) return false;
  a.title = id;
  a.titleManual = true;
  return true;
}

// ---------------------------------------------------------------------
// 五、像素徽章绘制（带缓存）
// ---------------------------------------------------------------------
const _badgeCache = new Map();
export function getAchievementBadgeURL(idOrAch, unlocked = true) {
  const ach = typeof idOrAch === 'string' ? ACH_BY_ID[idOrAch] : idOrAch;
  if (!ach || typeof document === 'undefined') return '';
  const key = `${ach.id}|${unlocked ? 1 : 0}`;
  if (_badgeCache.has(key)) return _badgeCache.get(key);
  const cv = document.createElement('canvas');
  cv.width = 16; cv.height = 16;
  const ctx = cv.getContext('2d');
  const tier = TIERS[ach.tier] || TIERS.bronze;
  const rimDark = unlocked ? tier.rim : '#3b3732';
  const rimHi = unlocked ? tier.rimHi : '#5c5750';
  const bg = unlocked ? tier.bg : '#1a1816';
  const oct = (k, col) => {
    ctx.fillStyle = col;
    for (let y = k; y <= 15 - k; y++) {
      const d = Math.min(y - k, 15 - k - y);
      const inset = Math.max(0, 3 - d);
      ctx.fillRect(k + inset, y, 16 - 2 * (k + inset), 1);
    }
  };
  oct(0, rimDark);
  oct(1, rimHi);
  oct(2, bg);
  // 奖章高光与暗角
  ctx.fillStyle = unlocked ? 'rgba(255,255,255,0.55)' : 'rgba(255,255,255,0.08)';
  ctx.fillRect(4, 1, 3, 1); ctx.fillRect(2, 3, 1, 2);
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.fillRect(9, 14, 3, 1); ctx.fillRect(13, 10, 1, 2);
  const rows = GLYPHS[ach.glyph] || GLYPHS.crown;
  const pal = ach.pal || { a: '#f2c94c', b: '#c0392b', c: '#fff' };
  for (let y = 0; y < 12; y++) {
    const line = (rows[y] || '').padEnd(12, '.');
    for (let x = 0; x < 12; x++) {
      const ch = line[x];
      if (ch === '.' || !ch) continue;
      let col = pal[ch] || pal.a;
      if (!unlocked) col = ch === 'a' ? '#4a4540' : ch === 'b' ? '#3a3631' : '#55504a';
      ctx.fillStyle = col;
      ctx.fillRect(2 + x, 2 + y, 1, 1);
    }
  }
  const url = cv.toDataURL();
  _badgeCache.set(key, url);
  return url;
}

// ---------------------------------------------------------------------
// 六、国风金朱样式（作用域前缀 .lsach-）
// ---------------------------------------------------------------------
const STYLE_ID = 'lsach-style';
function _injectStyle() {
  if (typeof document === 'undefined' || document.getElementById(STYLE_ID)) return;
  const st = document.createElement('style');
  st.id = STYLE_ID;
  st.textContent = `
.lsach-stack{position:fixed;top:12px;left:50%;right:auto;bottom:auto;transform:translateX(-50%);z-index:9600;display:flex;flex-direction:column;align-items:center;gap:6px;pointer-events:none;transition:top .2s ease}
.lsach-stack.boss-avoid{top:78px}
.lsach-stack.boss-avoid-deep{top:98px}
.lsach-stack.bottom-right{top:auto;left:auto;right:18px;bottom:108px;transform:none;flex-direction:column-reverse}
.lsach-toast{pointer-events:auto;cursor:pointer;position:relative;width:clamp(340px,30vw,480px);max-width:calc(100vw - 32px);min-height:64px;display:flex;align-items:center;gap:10px;padding:9px 40px 9px 12px;box-sizing:border-box;
 background:radial-gradient(120% 140% at 0% 0%,rgba(214,69,47,.32),transparent 55%),linear-gradient(135deg,#2c130b 0%,#160a06 58%,#22100a 100%);
 border:1px solid rgba(233,196,106,.78);border-left:4px solid #c0392b;border-radius:4px;color:#f3e6c4;overflow:hidden;
 box-shadow:0 8px 24px rgba(0,0,0,.62),0 0 0 1px rgba(0,0,0,.68),0 0 16px rgba(233,196,106,.2),inset 0 0 0 1px rgba(255,233,168,.08);
 font-family:inherit;animation:lsachInTop .38s cubic-bezier(.2,1.25,.4,1) both}
.lsach-stack.bottom-right .lsach-toast{animation-name:lsachIn}
.lsach-toast.out{animation:lsachOutTop .28s ease-in forwards}
.lsach-stack.bottom-right .lsach-toast.out{animation-name:lsachOut}
.lsach-toast::before{content:'';position:absolute;inset:2px;border:1px solid rgba(233,196,106,.16);border-radius:2px;pointer-events:none}
.lsach-toast::after{content:'';position:absolute;top:0;left:-60%;width:40%;height:100%;background:linear-gradient(100deg,transparent,rgba(255,233,168,.26),transparent);transform:skewX(-18deg);animation:lsachSheen 1.4s .25s ease-out}
.lsach-toast .lsach-badge{flex:0 0 46px;width:46px;height:46px;image-rendering:pixelated;filter:drop-shadow(0 0 5px rgba(255,210,122,.5));animation:lsachPop .55s .1s cubic-bezier(.2,1.5,.4,1) both}
.lsach-toast .lsach-body{flex:1;min-width:0;position:relative;z-index:1}
.lsach-toast .lsach-kicker{font-size:10px;letter-spacing:2px;color:#e07a5f;line-height:1.2;margin-bottom:1px;text-shadow:0 0 5px rgba(214,69,47,.45)}
.lsach-toast .lsach-name{font-size:15px;font-weight:800;letter-spacing:1.5px;line-height:1.2;background:linear-gradient(180deg,#fff4c8,#f2c94c 55%,#c98a12);-webkit-background-clip:text;background-clip:text;color:transparent;font-family:"Noto Serif SC","Source Han Serif SC","STKaiti","KaiTi",serif;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.lsach-toast .lsach-desc{font-size:12px;color:#d9c7a7;line-height:1.42;margin-top:2px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.lsach-toast .lsach-rw{display:flex;flex-wrap:wrap;gap:3px;margin-top:3px}
.lsach-toast .lsach-chip{font-size:10px;padding:2px 5px}
.lsach-chip{display:inline-block;font-size:11px;line-height:1;padding:3px 6px;border-radius:2px;background:rgba(233,196,106,.12);border:1px solid rgba(233,196,106,.35);color:#ffe9a8;white-space:nowrap}
.lsach-chip.title{background:rgba(192,57,43,.22);border-color:rgba(224,122,95,.6);color:#ffd2c2}
.lsach-seal{position:absolute;right:8px;top:50%;width:24px;height:24px;margin-top:-12px;display:flex;align-items:center;justify-content:center;font-size:13px;font-weight:900;color:#ffe9d6;
 background:#b8321f;border:1.5px solid #e2614a;border-radius:3px;box-shadow:inset 0 0 0 1.5px #8f2414,0 2px 5px rgba(0,0,0,.5);transform:rotate(-12deg);font-family:"STKaiti","KaiTi",serif;animation:lsachStamp .45s .4s cubic-bezier(.3,1.7,.5,1) both}
@keyframes lsachIn{from{transform:translateX(120%);opacity:0}to{transform:none;opacity:1}}
@keyframes lsachInTop{from{transform:translateY(-140%);opacity:0}to{transform:none;opacity:1}}
@keyframes lsachOut{to{transform:translateX(120%);opacity:0}}
@keyframes lsachOutTop{to{transform:translateY(-140%);opacity:0}}
@keyframes lsachSheen{to{left:130%}}
@keyframes lsachPop{from{transform:scale(.3) rotate(-25deg);opacity:0}to{transform:none;opacity:1}}
@keyframes lsachStamp{from{transform:rotate(-12deg) scale(2.4);opacity:0}to{transform:rotate(-12deg) scale(1);opacity:1}}

.lsach-panel{color:#f3e6c4;font-family:inherit;font-size:13px;line-height:1.5}
.lsach-panel *{box-sizing:border-box}
.lsach-head{display:flex;align-items:center;gap:14px;padding:12px 14px;margin-bottom:12px;border:1px solid rgba(233,196,106,.45);border-radius:4px;
 background:radial-gradient(90% 160% at 0% 50%,rgba(192,57,43,.25),transparent 60%),linear-gradient(180deg,rgba(43,22,12,.92),rgba(22,11,7,.92))}
.lsach-head img{width:72px;height:72px;image-rendering:pixelated;filter:drop-shadow(0 0 8px rgba(255,210,122,.45))}
.lsach-head .lsach-htitle{font-size:20px;font-weight:800;letter-spacing:3px;color:#f2c94c;font-family:"Noto Serif SC","STKaiti","KaiTi",serif}
.lsach-head .lsach-hsub{font-size:12px;color:#cdb892}
.lsach-bar{height:8px;border-radius:2px;background:rgba(0,0,0,.45);border:1px solid rgba(233,196,106,.25);overflow:hidden;margin-top:6px}
.lsach-bar>i{display:block;height:100%;background:linear-gradient(90deg,#c0392b,#e9c46a);box-shadow:0 0 8px rgba(233,196,106,.6)}
.lsach-sec{margin:14px 0 8px;display:flex;align-items:baseline;gap:10px;border-bottom:1px solid rgba(233,196,106,.25);padding-bottom:4px}
.lsach-sec b{font-size:15px;letter-spacing:2px;color:#f2c94c;font-family:"Noto Serif SC","STKaiti","KaiTi",serif}
.lsach-sec span{font-size:11px;color:#a8977a}
.lsach-sec em{margin-left:auto;font-style:normal;font-size:12px;color:#e07a5f}
.lsach-coll{display:grid;grid-template-columns:repeat(auto-fit,minmax(168px,1fr));gap:8px}
.lsach-ccard{padding:9px 10px;border:1px solid rgba(233,196,106,.28);border-radius:3px;background:rgba(20,11,7,.78)}
.lsach-ccard .k{font-size:12px;color:#cdb892}
.lsach-ccard .v{font-size:18px;font-weight:800;color:#ffe9a8}
.lsach-ccard .v small{font-size:12px;color:#a8977a;font-weight:400}
.lsach-ccard .list{display:flex;flex-wrap:wrap;gap:3px;margin-top:6px}
.lsach-ccard .list span{font-size:10.5px;padding:1px 5px;border-radius:2px;background:rgba(95,211,176,.12);border:1px solid rgba(95,211,176,.35);color:#bff3e2}
.lsach-ccard .list span.no{background:rgba(255,255,255,.03);border-color:rgba(255,255,255,.08);color:#6d655a}
.lsach-wall{display:grid;grid-template-columns:repeat(auto-fill,minmax(264px,1fr));gap:8px}
.lsach-card{position:relative;display:flex;gap:10px;padding:9px 10px;border:1px solid rgba(255,255,255,.08);border-radius:3px;background:rgba(16,10,8,.82);transition:transform .12s,border-color .12s}
.lsach-card img{flex:0 0 56px;width:56px;height:56px;image-rendering:pixelated}
.lsach-card.on{border-color:rgba(233,196,106,.55);background:linear-gradient(135deg,rgba(60,26,14,.9),rgba(22,11,7,.92));cursor:pointer}
.lsach-card.on:hover{transform:translateY(-1px);border-color:#f2c94c}
.lsach-card.eq{box-shadow:0 0 0 1px #c0392b,0 0 14px rgba(214,69,47,.35)}
.lsach-card.off img{opacity:.75}
.lsach-card.hid{opacity:.55}
.lsach-card .n{font-weight:800;font-size:14px;letter-spacing:1px;color:#ffe9a8}
.lsach-card.off .n{color:#bcae95}
.lsach-card .d{font-size:11.5px;color:#cdb892;margin:1px 0 4px}
.lsach-card .meta{display:flex;flex-wrap:wrap;gap:4px;align-items:center}
.lsach-card .tier{position:absolute;right:8px;top:7px;font-size:10px;letter-spacing:1px;opacity:.85}
.lsach-card .stamp{font-size:10.5px;color:#e07a5f}
.lsach-card .pg{font-size:10.5px;color:#a8977a;margin-top:3px}
.lsach-overlay{position:fixed;inset:0;z-index:9500;background:rgba(5,3,2,.72);display:flex;align-items:center;justify-content:center;animation:lsachFade .2s ease-out}
.lsach-scroll{position:relative;width:min(980px,94vw);max-height:88vh;overflow:auto;padding:18px 20px 20px;border:2px solid #b8892e;border-radius:6px;
 background:radial-gradient(120% 80% at 50% 0%,rgba(192,57,43,.18),transparent 60%),linear-gradient(180deg,#1e110b,#120a06);box-shadow:0 20px 60px rgba(0,0,0,.8),inset 0 0 0 4px rgba(0,0,0,.5),inset 0 0 0 5px rgba(233,196,106,.25)}
.lsach-scroll::-webkit-scrollbar{width:8px}.lsach-scroll::-webkit-scrollbar-thumb{background:#7a5a22;border-radius:4px}
.lsach-close{position:sticky;top:0;float:right;margin:-6px -6px 0 0;width:30px;height:30px;border:1px solid rgba(233,196,106,.6);background:#2a140b;color:#f2c94c;border-radius:3px;cursor:pointer;font-size:16px;z-index:2}
.lsach-close:hover{background:#c0392b;color:#fff}
@keyframes lsachFade{from{opacity:0}to{opacity:1}}
`;
  document.head.appendChild(st);
}

// ---------------------------------------------------------------------
// 七、成就解锁弹窗（队列化，逐一滑入）
// ---------------------------------------------------------------------
const _toastQueue = [];
let _toastBusy = false;

export function showAchievementToast(achOrId, game, opts = {}) {
  if (typeof document === 'undefined') return;
  const ach = typeof achOrId === 'string' ? ACH_BY_ID[achOrId] : achOrId;
  if (!ach) return;
  const g = game || window.game;
  const existing = document.getElementById('lsachStack');
  if (existing) _syncStackPosition(existing, g, opts);
  _toastQueue.push({ ach, game: g, opts });
  _pumpToasts();
}

function _detectTopBossBar(g) {
  if (typeof document !== 'undefined') {
    const bb = document.getElementById('bossBar');
    if (bb && !bb.classList.contains('hidden')) {
      const cs = window.getComputedStyle ? window.getComputedStyle(bb) : bb.style;
      if (cs.display !== 'none' && cs.visibility !== 'hidden') return 'dom';
    }
    const sb = document.querySelector('.sb-boss-wrap');
    if (sb && !sb.classList.contains('hidden')) {
      const cs = window.getComputedStyle ? window.getComputedStyle(sb) : sb.style;
      if (cs.display !== 'none' && cs.visibility !== 'hidden') return 'space';
    }
    const tc = document.getElementById('toastContainer');
    if (tc && tc.classList.contains('boss-active')) return 'canvas';
  }
  try {
    const ens = g?.getCurrentEnemies?.();
    if (Array.isArray(ens) && ens.some((e) => e && e.isBoss && e.hp > 0)) return 'canvas';
  } catch (_) {}
  return false;
}

function _syncStackPosition(stack, game, opts = {}) {
  if (!stack) return;
  const pos = opts.position || window.LINGSHU_ACH_TOAST_POS || 'top';
  const isBR = pos === 'bottom-right';
  stack.classList.toggle('bottom-right', isBR);
  const bossMode = isBR ? false : _detectTopBossBar(game);
  stack.classList.toggle('boss-avoid', bossMode === 'dom');
  stack.classList.toggle('boss-avoid-deep', bossMode === 'canvas' || bossMode === 'space');
}

function _pumpToasts() {
  if (_toastBusy || !_toastQueue.length) return;
  _injectStyle();
  _toastBusy = true;
  const { ach, game, opts } = _toastQueue.shift();
  let stack = document.getElementById('lsachStack');
  if (!stack) {
    stack = document.createElement('div');
    stack.id = 'lsachStack';
    stack.className = 'lsach-stack';
    document.body.appendChild(stack);
  }
  _syncStackPosition(stack, game, opts);
  const el = document.createElement('div');
  el.className = 'lsach-toast';
  el.title = '点击立即关闭';
  const tier = TIERS[ach.tier] || TIERS.gold;
  const rw = ach.reward || {};
  const chips = [];
  if (ach.title) chips.push(`<span class="lsach-chip title">称号「${ach.title}」</span>`);
  if (rw.credits) chips.push(`<span class="lsach-chip">灵币 +${rw.credits}</span>`);
  if (rw.science) chips.push(`<span class="lsach-chip">科研 +${rw.science}</span>`);
  if (rw.daoPoints) chips.push(`<span class="lsach-chip">道果 +${rw.daoPoints}</span>`);
  el.innerHTML = `
    <img class="lsach-badge" alt="" src="${getAchievementBadgeURL(ach, true)}">
    <div class="lsach-body">
      <div class="lsach-kicker">✦ 成就达成 · <span style="color:${tier.css}">${tier.name}</span></div>
      <div class="lsach-name">${ach.name}</div>
      <div class="lsach-desc">${ach.desc || ''}</div>
      ${chips.length ? `<div class="lsach-rw">${chips.join('')}</div>` : ''}
    </div>
    <div class="lsach-seal">功</div>`;
  stack.appendChild(el);
  let gone = false;
  let autoTimer = null;
  const dismiss = (instant = false) => {
    if (gone) return;
    gone = true;
    if (autoTimer) { clearTimeout(autoTimer); autoTimer = null; }
    if (instant) {
      el.remove();
      setTimeout(() => { _toastBusy = false; _pumpToasts(); }, 80);
      return;
    }
    el.classList.add('out');
    setTimeout(() => { el.remove(); }, 300);
    setTimeout(() => { _toastBusy = false; _pumpToasts(); }, 180);
  };
  el.addEventListener('click', (e) => { e.stopPropagation(); dismiss(true); });
  autoTimer = setTimeout(() => dismiss(false), opts.duration || (_toastQueue.length > 1 ? 2600 : 3600));
}

// ---------------------------------------------------------------------
// 八、奖杯墙 + 万象图鉴面板
// ---------------------------------------------------------------------
export function renderAchievementsPanel(container, game) {
  if (!container || typeof document === 'undefined') return container;
  const g = game || window.game;
  _injectStyle();
  container.innerHTML = '';
  const root = document.createElement('div');
  root.className = 'lsach-panel';
  container.appendChild(root);
  if (!g || !g.stats) {
    root.innerHTML = '<div class="lsach-head"><div><div class="lsach-htitle">灵枢功业录</div><div class="lsach-hsub">开宗立派之后，功业将铭刻于此。</div></div></div>';
    return container;
  }
  const prog = getAchievementProgress(g);
  const col = getCollectionProgress(g);
  const eq = getAchievementTitle(g);
  const a = g.stats.ach;
  const totalRw = { credits: 0, science: 0, daoPoints: 0 };
  for (const id of a.unlocked) {
    const rw = ACH_BY_ID[id]?.reward || {};
    totalRw.credits += rw.credits || 0; totalRw.science += rw.science || 0; totalRw.daoPoints += rw.daoPoints || 0;
  }
  const pct = Math.round((prog.unlocked / prog.total) * 100);

  // —— 页首：佩戴称号 + 总进度
  const head = document.createElement('div');
  head.className = 'lsach-head';
  head.innerHTML = `
    <img alt="" src="${eq ? eq.badge : getAchievementBadgeURL('ACH_MULTIVERSE', false)}">
    <div style="flex:1;min-width:0">
      <div class="lsach-htitle">灵枢功业录 ${eq ? `<span class="lsach-chip title" style="font-size:12px;vertical-align:middle">称号「${eq.title}」</span>` : ''}</div>
      <div class="lsach-hsub">已达成 <b style="color:#ffe9a8">${prog.unlocked}</b> / ${prog.total} 项功业（${pct}%）· 累计奖励 灵币 ${totalRw.credits} · 科研 ${totalRw.science} · 道果 ${totalRw.daoPoints}${eq ? ' · 点击已达成功业可更换佩戴称号' : ''}</div>
      <div class="lsach-bar"><i style="width:${pct}%"></i></div>
    </div>`;
  root.appendChild(head);

  // —— 万象图鉴
  if (col) {
    const sec = document.createElement('div');
    sec.className = 'lsach-sec';
    sec.innerHTML = '<b>万象图鉴</b><span>山河、灵兽、天工、功法与疆域的收集进度</span>';
    root.appendChild(sec);
    const grid = document.createElement('div');
    grid.className = 'lsach-coll';
    const cards = [
      ['九州奇观', col.landmarks, true],
      ['山海灵兽', col.beasts, true],
      ['天工科技', col.techs, true],
      ['功法卷轴', col.scrolls, true],
      ['宇宙疆域', col.cosmos, false],
    ];
    for (const [label, d, hideNames] of cards) {
      const el = document.createElement('div');
      el.className = 'lsach-ccard';
      const p2 = Math.round(Math.min(1, d.cur / (d.total || 1)) * 100);
      const val = d.name ? `${d.name} <small>尺度 ${d.cur}</small>` : `${d.cur}<small> / ${d.total}</small>`;
      // 未发现条目隐藏真名（渐进揭示）
      const items = (d.items || []).map((it) => `<span class="${it.found ? '' : 'no'}">${it.found || !hideNames ? it.name : '？？？'}</span>`).join('');
      el.innerHTML = `<div class="k">${label}</div><div class="v">${val}</div><div class="lsach-bar"><i style="width:${p2}%"></i></div><div class="list">${items}</div>`;
      grid.appendChild(el);
    }
    root.appendChild(grid);
  }

  // —— 奖杯墙（按五章分组；前一章无进展时后章功业保持隐藏）
  const byCh = (ch) => prog.list.filter((x) => x.chapter === ch);
  for (const ch of CHAPTERS) {
    const items = byCh(ch.id);
    const doneN = items.filter((x) => x.unlocked).length;
    const prevDone = ch.id === 1 || byCh(ch.id - 1).some((x) => x.unlocked) || doneN > 0;
    const sec = document.createElement('div');
    sec.className = 'lsach-sec';
    sec.innerHTML = `<b>${ch.name}</b><span>${prevDone ? ch.sub : '前路未明，继续推进以揭示'}</span><em>${doneN} / ${items.length}</em>`;
    root.appendChild(sec);
    const wall = document.createElement('div');
    wall.className = 'lsach-wall';
    for (const st of items) {
      const ach = ACH_BY_ID[st.id];
      const tier = TIERS[ach.tier] || TIERS.bronze;
      const card = document.createElement('div');
      const hidden = !st.unlocked && !prevDone;
      card.className = `lsach-card ${st.unlocked ? 'on' : 'off'}${hidden ? ' hid' : ''}${eq && eq.id === ach.id ? ' eq' : ''}`;
      const rwt = _rewardText(ach.reward);
      if (hidden) {
        card.innerHTML = `<img alt="" src="${getAchievementBadgeURL(ach, false)}"><div style="flex:1;min-width:0"><div class="n">？？？</div><div class="d">隐藏功业 · 待前章有所建树后显现</div></div>`;
      } else {
        const when = st.meta ? `第 ${st.meta.year} 年 · 第 ${st.meta.day} 日达成` : '';
        const pgText = st.unlocked ? ''
          : `<div class="lsach-bar"><i style="width:${Math.round(st.pct * 100)}%"></i></div><div class="pg">${st.label ? `${st.label} · ` : ''}进度 ${st.cur}${st.unit || ''} / ${st.target}${st.unit || ''}${st.hint ? ` · ${st.hint}` : ''}</div>`;
        card.innerHTML = `
          <img alt="" src="${getAchievementBadgeURL(ach, st.unlocked)}">
          <div style="flex:1;min-width:0">
            <div class="n">${ach.name}</div>
            <div class="d">${st.unlocked ? `${ach.desc}<br><i style="color:#a8977a">「${ach.lore}」</i>` : ach.desc}</div>
            <div class="meta">
              <span class="lsach-chip title">称号「${ach.title}」${eq && eq.id === ach.id ? ' · 佩戴中' : ''}</span>
              ${rwt ? `<span class="lsach-chip">${rwt}</span>` : ''}
              ${when ? `<span class="stamp">${when}</span>` : ''}
            </div>
            ${pgText}
          </div>
          <span class="tier" style="color:${tier.css}">${tier.name}</span>`;
        if (st.unlocked) {
          card.title = '点击佩戴此称号';
          card.addEventListener('click', () => {
            if (equipAchievementTitle(g, ach.id)) {
              try { g.audio?.play?.('click'); } catch (_) {}
              try { g.toast?.(`已佩戴称号「${ach.title}」`, 'good'); } catch (_) {}
              renderAchievementsPanel(container, g);
            }
          });
        }
      }
      wall.appendChild(card);
    }
    root.appendChild(wall);
  }
  return container;
}

// ---------------------------------------------------------------------
// 九、独立浮窗（[J] 快捷键），供无 UI 集成时直接使用
// ---------------------------------------------------------------------
export function openAchievementsOverlay(game) {
  if (typeof document === 'undefined') return null;
  const g = game || window.game;
  _injectStyle();
  closeAchievementsOverlay();
  const ov = document.createElement('div');
  ov.id = 'lsachOverlay';
  ov.className = 'lsach-overlay';
  const box = document.createElement('div');
  box.className = 'lsach-scroll';
  const close = document.createElement('button');
  close.className = 'lsach-close';
  close.textContent = '✕';
  close.title = '关闭 (Esc / J)';
  close.addEventListener('click', closeAchievementsOverlay);
  const body = document.createElement('div');
  box.appendChild(close);
  box.appendChild(body);
  ov.appendChild(box);
  ov.addEventListener('mousedown', (e) => { if (e.target === ov) closeAchievementsOverlay(); });
  document.body.appendChild(ov);
  if (g && g.running) evaluateAchievements(g, { force: true });
  renderAchievementsPanel(body, g);
  try { g?.audio?.play?.('click'); } catch (_) {}
  return ov;
}

export function closeAchievementsOverlay() {
  const ov = typeof document !== 'undefined' && document.getElementById('lsachOverlay');
  if (ov) { ov.remove(); return true; }
  return false;
}

export function toggleAchievementsOverlay(game) {
  return closeAchievementsOverlay() ? null : openAchievementsOverlay(game);
}

// ---------------------------------------------------------------------
// 十、自启动：页面加载后每 1.2 秒轮询 window.game?.running
// ---------------------------------------------------------------------
let _started = false;
export function startAchievementWatcher() {
  if (_started || typeof window === 'undefined') return;
  _started = true;
  setInterval(() => {
    const g = window.game;
    if (g && typeof g.unlockAchievement !== 'function') {
      g.unlockAchievement = (id, opts) => unlockAchievement(g, id, opts);
    }
    const st = document.getElementById('lsachStack');
    if (st && st.childElementCount > 0) _syncStackPosition(st, g);
    if (g?.running) {
      try { evaluateAchievements(g); } catch (err) { console.warn('[灵枢功业录] 评估异常：', err); }
    }
  }, 1200);
  window.addEventListener('keydown', (e) => {
    if (window.LINGSHU_ACH_HOTKEY === false) return;
    const ae = document.activeElement;
    if (ae && (['INPUT', 'SELECT', 'TEXTAREA'].includes(ae.tagName) || ae.isContentEditable)) return;
    const open = !!document.getElementById('lsachOverlay');
    if (e.code === 'Escape' && open) { closeAchievementsOverlay(); e.stopPropagation(); return; }
    if (e.code !== 'KeyJ' || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    const g = window.game;
    if (!g?.running || g.activeEvent || g.npcDialogueOpen) { if (open) closeAchievementsOverlay(); return; }
    toggleAchievementsOverlay(g);
  }, true);
}

if (typeof window !== 'undefined') {
  window.LingshuAchievements = {
    ACHIEVEMENTS, unlockAchievement, evaluateAchievements, renderAchievementsPanel, getAchievementProgress, getCollectionProgress,
    getAchievementTitle, equipAchievementTitle, getAchievementBadgeURL, showAchievementToast,
    openAchievementsOverlay, closeAchievementsOverlay, toggleAchievementsOverlay,
  };
  if (document.readyState === 'complete') startAchievementWatcher();
  else window.addEventListener('load', startAchievementWatcher, { once: true });
}
