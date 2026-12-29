import { grantTriumph } from './cultivationPath.js';
// 《灵枢纪元》程序化多房间肉鸽秘境引擎 (js/realm.js)
// -----------------------------------------------------------------------------
// · 三大主题程序化秘境：上古剑墟秘境 (sword_ruin) / 旧世天工地库 (cyber_vault) / 星海虚空裂隙 (void_rift)
// · 固定种子 6–9 房间有向无环图 (DAG) + BFS 100% 起点至 Boss 房可达性校验，零死路
// · 7 类房间：试炼战室 / 精英强敌室 / 秘宝库 / 太古祭坛 / 五行符文机关 / 灵泉休整 / 秘境镇守者 Boss
// · 实时像素动作战斗 + 复用掌门真实境界/神兵淬炼 8 大词条/大道功法 + 撤离 vs 深入博弈 + 乾坤保险囊
// · 唯一 runId 幂等发奖（零重复领奖）+ 完整 JSON 快照存读档 + 国风无障碍渲染适配
// -----------------------------------------------------------------------------

import {
  ITEMS,
  EQUIPMENT,
  REALMS,
  SKILL_SCROLLS,
  REFORGE_RARITIES,
  getEquipAffixInfo,
} from './config.js';
import * as CharAppearance from './characterAppearance.js';
import * as CombatAnim from './combatAnim.js';
import * as CoreRegistry from './coreRegistry.js';

// ============================== 联机通信安全桥接（严禁静态导入 multiplayer.js 防 ESM 循环） ==============================
function _broadcastCoopAction(game, kind, payload = {}) {
  if (!game || !kind) return false;
  try {
    if (typeof game.multiplayer?.broadcastAction === 'function') {
      return game.multiplayer.broadcastAction(game, kind, payload);
    }
    if (typeof game._mpBroadcastAction === 'function') {
      return game._mpBroadcastAction(kind, payload);
    }
    if (typeof game._broadcastCoopAction === 'function') {
      return game._broadcastCoopAction(kind, payload);
    }
    const ws = game.multiplayer?._ws;
    if (game.multiplayer?.connected && ws && ws.readyState === 1) {
      ws.send(JSON.stringify({ type: 'action', kind, payload }));
      return true;
    }
  } catch (_) {}
  return false;
}

function _isCoopRealm(game, run) {
  return !!(game?.multiplayer?.connected && run?.coop);
}

function _getRealmRemotePeers(game, run) {
  const mp = game?.multiplayer;
  if (!mp || !Array.isArray(mp.remotePlayers) || !run) return [];
  const runId = run.coop?.runId || run.runId || '';
  const joined = run.coop?.joinedPeers;
  const out = [];
  for (const rp of mp.remotePlayers) {
    if (!rp || !rp.playerId) continue;
    const onRealmLayer = rp.layer === 'realm' || rp.layer === 'secret_realm';
    const isJoined = joined instanceof Set && joined.has(rp.playerId);
    if (!onRealmLayer && !isJoined) continue;
    if (runId && rp.realmRunId && rp.realmRunId !== runId) continue;
    // 若未带 realmRunId，则要求在秘境图层或已登记加入当前 run
    if (!onRealmLayer && !isJoined) continue;
    out.push(rp);
  }
  return out;
}

function _claimRealmStepIdempotent(game, run, stepId) {
  if (!run || !stepId) return false;
  const pid = game?.multiplayer?.playerId || 'local';
  const key = `${run.runId}::${stepId}::${pid}`;
  if (run.coop?.settledSteps instanceof Set) {
    if (run.coop.settledSteps.has(key)) return false;
    run.coop.settledSteps.add(key);
  }
  if (game) {
    if (!game.stats || typeof game.stats !== 'object') game.stats = {};
    if (!Array.isArray(game.stats.realmClaimedSteps)) game.stats.realmClaimedSteps = [];
    if (game.stats.realmClaimedSteps.includes(key)) return false;
    game.stats.realmClaimedSteps.push(key);
    if (game.stats.realmClaimedSteps.length > 120) {
      game.stats.realmClaimedSteps = game.stats.realmClaimedSteps.slice(-120);
    }
  }
  return true;
}

function _broadcastRealmSync(game, run) {
  if (!_isCoopRealm(game, run) || !run.coop.isRunHost) return false;
  const room = run.currentRoom;
  const enemies = (run.enemies || [])
    .filter((en) => en && en.hp > 0 && !en._dead)
    .map((en) => [
      en.id,
      en.kind,
      Math.round(en.x),
      Math.round(en.y),
      Math.round(en.hp),
      Math.round(en.maxHp),
      en.isBoss ? 1 : 0,
      en.phase || 1,
      Math.round(en.shield || 0),
      en.shieldUp ? 1 : 0,
    ]);
  run.coop.lastSyncAt = Date.now();
  return _broadcastCoopAction(game, 'realm_sync', {
    runId: run.runId,
    themeId: run.themeId,
    nodeId: run.currentNodeId || run.currentRoomId,
    floor: (room?.depth || 0) + 1,
    cleared: !!room?.cleared,
    puzzleStep: run.puzzleStep || 0,
    puzzleSolved: !!room?.puzzleSolved,
    chestOpened: !!room?.chestOpened,
    bossDefeated: !!run.bossDefeated,
    enemies,
  });
}

// ============================== 常量与三大秘境主题 ==============================
const ARENA_W = 920;
const ARENA_H = 560;
const WALL_T = 44;
const HUD_DOM_ID = 'realmHud';
const STYLE_DOM_ID = 'lsrealm-style';
const BODY_CLASS = 'secret-realm-active';

export const REALM_THEMES = {
  sword_ruin: {
    id: 'sword_ruin',
    name: '上古剑墟秘境',
    shortName: '上古剑墟',
    icon: '[剑]',
    subtitle: '断剑残碑 · 寒青剑气冲霄',
    desc: '上古剑宗崩塌后残存的洞天剑冢，寒青剑气纵横，深处镇守着太古镇墟剑灵。',
    reqRealm: 1,
    accent: '#38f9d7',
    accent2: '#7dd3fc',
    accentRgb: '56,249,215',
    bgDark: '#071117',
    floorA: '#10212b',
    floorB: '#142a36',
    floorLine: '#1d3b4b',
    wallTop: '#244759',
    wallFront: '#152c38',
    wallTrim: '#5eead4',
    bossName: '太古镇墟剑灵',
    bossTitle: '上古剑墟 · 万剑主宰',
    lootHighlight: '纯化灵石 · 剑雨卷轴 · 秘境阵芯',
    scrollPool: ['scroll_sword_rain', 'scroll_star_domain', 'scroll_heal_array'],
    matPool: ['spirit_stone', 'iron', 'pill_foundation', 'jade_incense'],
  },
  cyber_vault: {
    id: 'cyber_vault',
    name: '旧世天工地库',
    shortName: '天工地库',
    icon: '[机]',
    subtitle: '琥珀电路 · 机甲守望遗迹',
    desc: '崩塌前封存的地下超级天工密钥库，霓虹电路与青铜齿轮交错，守卫森严。',
    reqRealm: 1,
    accent: '#f59e0b',
    accent2: '#38bdf8',
    accentRgb: '245,158,11',
    bgDark: '#120d08',
    floorA: '#1d160f',
    floorB: '#251c12',
    floorLine: '#3b2b18',
    wallTop: '#4a351d',
    wallFront: '#2b1e10',
    wallTrim: '#fbbf24',
    bossName: '玄机天枢守望核',
    bossTitle: '旧世地库 · 终极天工核',
    lootHighlight: '符篆芯片 · 机甲核心 · 秘境阵芯',
    scrollPool: ['scroll_lightning', 'scroll_fireball', 'scroll_meteor'],
    matPool: ['chip', 'battery', 'iron', 'copper', 'war_gear', 'siege_kit', 'mech_core'],
  },
  void_rift: {
    id: 'void_rift',
    name: '星海虚空裂隙',
    shortName: '虚空裂隙',
    icon: '[渊]',
    subtitle: '紫金星渊 · 维度法则震荡',
    desc: '九州灵脉撕裂星海形成的虚空断层，星尘与雷霆共鸣，盛产秘境阵芯与沧海灵珠。',
    reqRealm: 1,
    accent: '#c084fc',
    accent2: '#facc15',
    accentRgb: '192,132,252',
    bgDark: '#0b0614',
    floorA: '#170d28',
    floorB: '#1f1235',
    floorLine: '#341e57',
    wallTop: '#472875',
    wallFront: '#281546',
    wallTrim: '#e879f9',
    bossName: '裂隙织渊星君',
    bossTitle: '虚空裂隙 · 星海镇守者',
    lootHighlight: '秘境阵芯 · 沧海灵珠 · 虚空灵液',
    scrollPool: ['scroll_lightning', 'scroll_meteor', 'scroll_star_domain'],
    matPool: ['spirit_stone', 'void_pearl', 'void_tonic', 'dragon_pill', 'star_tea'],
  },
};

const ROOM_META = {
  combat:   { type: 'combat',   name: '试炼战室', icon: '', color: '#f87171', hint: '清剿镇守妖傀 · 获灵材与修为' },
  elite:    { type: 'elite',    name: '精英强敌室', icon: '', color: '#fb923c', hint: '击败精英强敌 · 必掉秘境阵芯' },
  treasure: { type: 'treasure', name: '秘宝库',   icon: '', color: '#facc15', hint: '开启金玉秘宝箱 · 丰厚秘宝阵芯' },
  altar:    { type: 'altar',    name: '太古祭坛', icon: '', color: '#c084fc', hint: '献祭血脉或灵币 · 换取强力祝福' },
  puzzle:   { type: 'puzzle',   name: '五行机关室', icon: '', color: '#38f9d7', hint: '金→水→木→火→土点亮符柱开宝箱' },
  rest:     { type: 'rest',     name: '灵泉休整', icon: '', color: '#4ade80', hint: '灵泉回满血蓝 · 凝结护盾+封存' },
  boss:     { type: 'boss',     name: '秘境镇守殿', icon: '', color: '#f43f5e', hint: '终极 Boss 决战 · 海量秘境阵芯' },
};

// 五行相生机关顺序：金 → 水 → 木 → 火 → 土
const WUXING_SEQ = [
  { key: 'metal', char: '金', name: '庚金', color: '#facc15', glow: '250,204,21' },
  { key: 'water', char: '水', name: '癸水', color: '#38bdf8', glow: '56,189,248' },
  { key: 'wood',  char: '木', name: '甲木', color: '#4ade80', glow: '74,222,128' },
  { key: 'fire',  char: '火', name: '离火', color: '#f97316', glow: '249,115,22' },
  { key: 'earth', char: '土', name: '戊土', color: '#d97706', glow: '217,119,6' },
];

// 本局秘境太古祭坛祝福池
const ALTAR_BLESSINGS = [
  {
    id: 'blood_blade',
    name: '血剑焚天印',
    icon: '',
    costKind: 'hp_pct',
    costAmt: 0.20,
    costLabel: '献祭 20% 当前气血',
    desc: '本局攻击伤害 +45%，每次命中附带 3 秒烈焰灼烧（可触发雷火爆燃）！',
  },
  {
    id: 'thunder_core',
    name: '雷枢过载印',
    icon: '',
    costKind: 'credits',
    costAmt: 60,
    costLabel: '献祭 60 灵币',
    desc: '本局攻速 +32%，攻击 35% 概率引落连锁神雷轰击附近敌军！',
  },
  {
    id: 'xuanwu_aegis',
    name: '玄武罡盾印',
    icon: '',
    costKind: 'credits',
    costAmt: 50,
    costLabel: '献祭 50 灵币',
    desc: '立即凝结 85 点护体灵盾，且每进入新房间自动补充 55 点护盾！',
  },
  {
    id: 'wind_phantom',
    name: '御风绝影印',
    icon: '',
    costKind: 'qi_pct',
    costAmt: 0.30,
    costLabel: '献祭 30% 当前灵气',
    desc: '本局移速 +24%、冲刺冷却减半，每次冲刺留下爆裂剑影杀伤敌军！',
  },
  {
    id: 'greed_vault',
    name: '贪狼聚宝印',
    icon: '',
    costKind: 'hp_pct',
    costAmt: 0.15,
    costLabel: '献祭 15% 当前气血',
    desc: '本局后续房间战利品掉率 +60%，并立即额外获 +1 次乾坤保险囊封存机会！',
  },
  {
    id: 'qingming_wave',
    name: '青冥剑心印',
    icon: '',
    costKind: 'credits',
    costAmt: 60,
    costLabel: '献祭 60 灵币',
    desc: '本局 [Q] 剑气冲击波冷却 -40%、伤害 +65% 且附带大范围击退！',
  },
];
const BLESSING_BY_ID = Object.fromEntries(ALTAR_BLESSINGS.map((b) => [b.id, b]));

// 物品优先封存排序权重与名称兜底
const LOOT_PRIORITY = {
  realm_core: 100,
  dragon_pill: 95,
  void_tonic: 92,
  void_pearl: 90,
  mech_core: 88,
  scroll_star_domain: 86,
  scroll_meteor: 84,
  scroll_lightning: 82,
  scroll_sword_rain: 80,
  scroll_heal_array: 78,
  scroll_fireball: 76,
  pill_foundation: 72,
  star_tea: 70,
  chip: 60,
  siege_kit: 56,
  war_gear: 54,
  battery: 52,
  spirit_stone: 50,
  iron: 40,
  copper: 36,
  jade_incense: 34,
  science: 25,
  credits: 15,
};

function _itemLabel(id) {
  if (id === 'realm_core') return ITEMS?.realm_core?.name || '秘境阵芯';
  if (id === 'credits') return '灵石币';
  if (id === 'science') return '科研点';
  return ITEMS?.[id]?.name || SKILL_SCROLLS?.[id]?.name || id;
}

function _itemIcon() {
  return '';
}

// ============================== 确定性 PRNG ==============================
function createRng(seed) {
  let s = (Number(seed) >>> 0) || 202607;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick(rand, arr) {
  return arr[Math.floor(rand() * arr.length) % arr.length];
}

function shuffle(rand, arr) {
  const out = arr.slice();
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// ============================== 固定种子 6–9 房间有向图生成器 ==============================
/**
 * 确定性生成 6–9 房间秘境有向无环图，并做 BFS 100% 起点至 Boss 房可达性保证（绝无死路）。
 * @param {number} seed
 * @param {string} [themeId='sword_ruin']
 * @param {boolean} [hardMode=false]
 */
export function generateRealmRun(seed = 2026, themeId = 'sword_ruin', hardMode = false, opts = {}) {
  const rawSeed = Math.abs(Math.floor(Number(seed) || 2026)) % 9999999;
  const cleanSeed = rawSeed === 0 ? 2026 : rawSeed;
  const theme = (typeof themeId === 'string' && Object.hasOwn(REALM_THEMES, themeId)) ? REALM_THEMES[themeId] : REALM_THEMES.sword_ruin;
  const rand = createRng(cleanSeed ^ (hardMode ? 0x5A5A5A : 0x13579B));

  // 分层排布（总房间数严格落在 6..9 之间，含起点战室 + 多条岔路 + 终点 Boss 殿；联机 6 层秘境锁定 preset 索引 3）
  const presets = [
    [1, 2, 1, 1, 1], // 6 房
    [1, 2, 2, 1, 1], // 7 房
    [1, 2, 2, 2, 1], // 8 房
    [1, 2, 2, 2, 1, 1], // 9 房（6 层深探）
  ];
  const forceSix = Boolean(opts?.forceSixFloors || opts?.coop);
  const layerSizes = forceSix ? presets[3] : presets[Math.floor(rand() * presets.length)];
  const totalLayers = layerSizes.length;
  const bossDepth = totalLayers - 1;

  // 为中间层挑选多样化的房间类型，确保每次探险都含机关/祭坛/秘宝与休整博弈
  const specialPool = shuffle(rand, ['puzzle', 'altar', 'treasure']);
  let spIdx = 0;
  const nextSpecial = () => specialPool[(spIdx++) % specialPool.length];

  const layers = [];
  const rooms = [];
  let seq = 0;

  for (let d = 0; d < totalLayers; d++) {
    const count = layerSizes[d];
    const row = [];
    for (let lane = 0; lane < count; lane++) {
      let type = 'combat';
      if (d === 0) {
        type = 'combat';
      } else if (d === bossDepth) {
        type = 'boss';
      } else if (d === bossDepth - 1) {
        // Boss 前一层：双路时一条灵泉休整、一条精英或祭坛；单路时必定灵泉休整
        if (count === 1) type = 'rest';
        else type = lane === 0 ? 'rest' : (rand() < 0.62 ? 'elite' : 'altar');
      } else if (d === 1) {
        // 第 2 层：左路偏向战斗/精英，右路偏向奇遇（五行机关/秘宝/祭坛）
        if (lane === 0) type = rand() < 0.55 ? 'combat' : 'elite';
        else type = nextSpecial();
      } else {
        // 中段深层：强风险高回报组合
        if (lane === 0) type = rand() < 0.5 ? 'elite' : nextSpecial();
        else type = rand() < 0.45 ? 'combat' : nextSpecial();
      }

      const id = `r_${d}_${lane}_${seq++}`;
      const meta = ROOM_META[type] || ROOM_META.combat;
      const room = {
        id,
        depth: d,
        lane,
        lanesInLayer: count,
        type,
        name: type === 'boss' ? `${theme.bossName}殿` : meta.name,
        icon: meta.icon,
        color: meta.color,
        previewHint: meta.hint,
        next: [],
        cleared: false,
        visited: d === 0,
        puzzleSolved: false,
        chestOpened: false,
        altarUsed: false,
        restUsed: false,
        altarOfferedIds: type === 'altar' ? shuffle(rand, ALTAR_BLESSINGS).slice(0, 3).map((b) => b.id) : [],
        roomSeed: cleanSeed * 31 + d * 131 + lane * 17 + seq * 7,
      };
      row.push(room);
      rooms.push(room);
    }
    layers.push(row);
  }

  // 构建分层有向边：保证每个非终点节点至少有 1 条出边、每个非起点节点至少有 1 条入边
  for (let d = 0; d < totalLayers - 1; d++) {
    const cur = layers[d];
    const nxt = layers[d + 1];
    if (cur.length === 1) {
      cur[0].next = nxt.map((r) => r.id);
    } else if (nxt.length === 1) {
      for (const r of cur) r.next = [nxt[0].id];
    } else {
      // 2 -> 2：直连 + 交叉分叉，确保 2 条路都有真实选择
      cur[0].next.push(nxt[0].id);
      cur[1].next.push(nxt[1].id);
      if (rand() < 0.72) cur[0].next.push(nxt[1].id);
      if (rand() < 0.72) cur[1].next.push(nxt[0].id);
    }
    // 去重
    for (const r of cur) r.next = [...new Set(r.next)];
  }

  // 显式 BFS 可达性校验（确保起点 100% 可达 Boss 房且无任何死路节点）
  const byId = Object.fromEntries(rooms.map((r) => [r.id, r]));
  const startId = rooms[0].id;
  const bossId = layers[bossDepth][0].id;

  const bfsReach = (fromId) => {
    const seen = new Set([fromId]);
    const q = [fromId];
    while (q.length) {
      const cur = byId[q.shift()];
      if (!cur) continue;
      for (const nid of cur.next) {
        if (!seen.has(nid) && byId[nid]) {
          seen.add(nid);
          q.push(nid);
        }
      }
    }
    return seen;
  };

  for (const r of rooms) {
    if (r.id === bossId) continue;
    if (!r.next.length) {
      const fallbackLayer = layers[Math.min(bossDepth, r.depth + 1)];
      r.next = [fallbackLayer[0].id];
    }
  }
  const reachable = bfsReach(startId);
  if (!reachable.has(bossId)) {
    // 兜底直连（理论上绝不会触发，作为数学不变量保险）
    layers[bossDepth - 1][0].next = [bossId];
  }

  return {
    seed: cleanSeed,
    themeId: theme.id,
    theme,
    hardMode: !!hardMode,
    totalLayers,
    roomCount: rooms.length,
    startId,
    bossId,
    rooms,
  };
}

// ============================== 像素画精灵预渲染库 ==============================
function _mkCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  g.imageSmoothingEnabled = false;
  return [c, g];
}

function _px(g, x, y, col, w = 1, h = 1) {
  if (!col) return;
  g.fillStyle = col;
  g.fillRect(Math.floor(x), Math.floor(y), w, h);
}

function _outlineCanvas(c, hex) {
  const g = c.getContext('2d');
  const w = c.width, h = c.height;
  const img = g.getImageData(0, 0, w, h);
  const d = img.data;
  const src = new Uint8ClampedArray(d);
  const clean = hex.replace('#', '');
  const v = parseInt(clean, 16);
  const r = (v >> 16) & 255, gg = (v >> 8) & 255, b = v & 255;
  const solid = (x, y) => x >= 0 && y >= 0 && x < w && y < h && src[(y * w + x) * 4 + 3] >= 150;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (src[i + 3] >= 100) continue;
      if (solid(x - 1, y) || solid(x + 1, y) || solid(x, y - 1) || solid(x, y + 1)) {
        d[i] = r; d[i + 1] = gg; d[i + 2] = b; d[i + 3] = 255;
      }
    }
  }
  g.putImageData(img, 0, 0);
}

const _themeSpriteCache = {};

function _buildThemeSprites(theme) {
  if (typeof document === 'undefined') return null;
  if (_themeSpriteCache[theme.id]) return _themeSpriteCache[theme.id];
  const bank = {};

  // 1) 主题装饰柱 (24×36)
  {
    const [c, g] = _mkCanvas(24, 36);
    _px(g, 3, 30, '#0a0e14', 18, 5);
    _px(g, 4, 27, theme.wallFront, 16, 6);
    _px(g, 4, 27, theme.wallTop, 16, 2);
    _px(g, 6, 8, theme.wallFront, 12, 20);
    _px(g, 6, 8, theme.wallTop, 4, 20);
    _px(g, 15, 8, '#0c1018', 3, 20);
    // 柱帽与符文亮芯
    _px(g, 4, 4, theme.wallTop, 16, 4);
    _px(g, 5, 3, theme.wallTrim, 14, 1);
    _px(g, 10, 11, theme.accent, 4, 2);
    _px(g, 11, 15, theme.accent2, 2, 7);
    _px(g, 10, 23, theme.accent, 4, 2);
    _outlineCanvas(c, '#070a0f');
    bank.pillar = c;
  }

  // 2) 金玉秘宝箱（关闭 & 开启 28×24）
  for (const open of [false, true]) {
    const [c, g] = _mkCanvas(28, 24);
    _px(g, 3, 19, 'rgba(0,0,0,0.4)', 22, 4);
    _px(g, 4, 10, '#6b3a17', 20, 11);
    _px(g, 5, 11, '#8c4e20', 18, 9);
    _px(g, 4, 10, '#e9c46a', 20, 2);
    _px(g, 4, 19, '#b7791f', 20, 2);
    _px(g, 4, 10, '#e9c46a', 2, 11);
    _px(g, 22, 10, '#b7791f', 2, 11);
    if (!open) {
      _px(g, 5, 5, '#7c441c', 18, 6);
      _px(g, 6, 4, '#a45d27', 16, 3);
      _px(g, 4, 5, '#f6d98e', 20, 1);
      _px(g, 12, 9, '#fde047', 4, 5);
      _px(g, 13, 10, theme.accent, 2, 3);
    } else {
      _px(g, 5, 2, '#5c3114', 18, 5);
      _px(g, 6, 3, '#fde047', 16, 3);
      _px(g, 7, 7, theme.accent, 14, 4);
      _px(g, 9, 8, '#fef9c3', 10, 2);
    }
    _outlineCanvas(c, '#120a05');
    bank[open ? 'chest_open' : 'chest_closed'] = c;
  }

  // 3) 太古血灵祭坛 (36×36)
  {
    const [c, g] = _mkCanvas(36, 36);
    _px(g, 4, 28, '#2b2434', 28, 6);
    _px(g, 5, 27, '#433852', 26, 2);
    _px(g, 8, 20, '#362d42', 20, 8);
    _px(g, 9, 19, '#57486b', 18, 2);
    _px(g, 11, 11, '#261e30', 14, 9);
    // 浮空祭火灵盆
    _px(g, 9, 9, '#e9c46a', 18, 3);
    _px(g, 12, 6, '#c084fc', 12, 3);
    _px(g, 15, 3, '#f5d0fe', 6, 4);
    _px(g, 17, 2, '#ffffff', 2, 2);
    // 血金符纹
    _px(g, 16, 14, '#f43f5e', 4, 4);
    _px(g, 17, 15, '#fde047', 2, 2);
    _outlineCanvas(c, '#0c0712');
    bank.altar = c;
  }

  // 4) 秘境战术小怪精灵 (24×24)：游兵 / 射傀 / 盾卫 / 噬灵祭司 / 爆傀 / 裂影魅 / 精英
  const mkMob = (body, trim, eye, shape = 'std') => {
    const [c, g] = _mkCanvas(24, 24);
    if (shape === 'shield') {
      _px(g, 6, 5, body, 12, 14);
      _px(g, 7, 4, trim, 10, 3);
      _px(g, 9, 8, eye, 2, 2); _px(g, 13, 8, eye, 2, 2);
      // 巨型青铜方盾
      _px(g, 14, 6, '#b7791f', 8, 13);
      _px(g, 15, 7, '#f6d98e', 6, 11);
      _px(g, 17, 9, theme.accent, 2, 7);
    } else if (shape === 'priest') {
      _px(g, 8, 3, trim, 8, 4);
      _px(g, 7, 7, body, 10, 14);
      _px(g, 5, 13, body, 14, 8);
      _px(g, 9, 8, eye, 2, 2); _px(g, 13, 8, eye, 2, 2);
      _px(g, 10, 13, '#e879f9', 4, 4);
    } else if (shape === 'volatile') {
      _px(g, 5, 6, body, 14, 14);
      _px(g, 7, 4, trim, 10, 4);
      _px(g, 8, 10, '#f97316', 8, 6);
      _px(g, 10, 11, '#fef08a', 4, 4);
      _px(g, 8, 7, eye, 2, 2); _px(g, 14, 7, eye, 2, 2);
    } else if (shape === 'splitter') {
      _px(g, 8, 4, body, 8, 12);
      _px(g, 6, 12, trim, 4, 7);
      _px(g, 14, 12, trim, 4, 7);
      _px(g, 9, 7, eye, 2, 2); _px(g, 13, 7, eye, 2, 2);
      _px(g, 3, 9, '#e879f9', 4, 2); _px(g, 17, 9, '#e879f9', 4, 2);
    } else if (shape === 'elite') {
      _px(g, 4, 5, body, 16, 16);
      _px(g, 6, 2, '#facc15', 12, 3);
      _px(g, 4, 5, trim, 16, 2);
      _px(g, 7, 9, eye, 3, 2); _px(g, 14, 9, eye, 3, 2);
      _px(g, 9, 14, trim, 6, 4);
    } else {
      _px(g, 7, 5, body, 10, 14);
      _px(g, 6, 6, trim, 12, 3);
      _px(g, 9, 9, eye, 2, 2); _px(g, 13, 9, eye, 2, 2);
      _px(g, 5, 11, trim, 2, 6); _px(g, 17, 11, trim, 2, 6);
    }
    _outlineCanvas(c, '#07090e');
    return c;
  };
  bank.mob_skirmisher = mkMob(theme.wallTop, theme.accent, '#fef08a', 'std');
  bank.mob_ranger = mkMob('#253652', theme.accent2, '#38f9d7', 'std');
  bank.mob_shield = mkMob('#4a3b2c', '#e9c46a', '#fde047', 'shield');
  bank.mob_priest = mkMob('#3c1f5c', '#c084fc', '#f5d0fe', 'priest');
  bank.mob_volatile = mkMob('#5c1d18', '#fb923c', '#fef08a', 'volatile');
  bank.mob_splitter = mkMob('#1e1530', '#a855f7', '#f43f5e', 'splitter');
  bank.mob_elite = mkMob('#471928', theme.accent, '#fef08a', 'elite');

  // 5) 三大主题 48×48 镇守 Boss 高清精灵
  {
    const [c, g] = _mkCanvas(48, 48);
    if (theme.id === 'sword_ruin') {
      // 太古镇墟剑灵：巨型悬浮翠玉灵剑 + 玄金剑冠 + 翼形剑气护甲
      _px(g, 20, 4, '#2dd4bf', 8, 36);
      _px(g, 22, 2, '#ccfbf1', 4, 40);
      _px(g, 23, 2, '#ffffff', 2, 36);
      // 剑格与龙翼护肩
      _px(g, 10, 15, '#d97706', 28, 5);
      _px(g, 11, 16, '#fde047', 26, 2);
      _px(g, 5, 10, '#14b8a6', 7, 14);
      _px(g, 36, 10, '#14b8a6', 7, 14);
      _px(g, 7, 12, '#99f6e4', 3, 9);
      _px(g, 38, 12, '#99f6e4', 3, 9);
      // 剑灵双瞳
      _px(g, 18, 16, '#0f172a', 12, 3);
      _px(g, 20, 16, '#38f9d7', 3, 3);
      _px(g, 25, 16, '#38f9d7', 3, 3);
    } else if (theme.id === 'cyber_vault') {
      // 玄机天枢守望核：八角青铜机甲核 + 琥珀核心炉 + 双联重炮肩甲
      _px(g, 11, 8, '#78350f', 26, 30);
      _px(g, 13, 6, '#b45309', 22, 34);
      _px(g, 14, 10, '#1c1917', 20, 24);
      _px(g, 17, 14, '#f59e0b', 14, 14);
      _px(g, 20, 17, '#fef08a', 8, 8);
      _px(g, 22, 19, '#ffffff', 4, 4);
      // 双肩炮台
      _px(g, 4, 12, '#475569', 8, 16);
      _px(g, 36, 12, '#475569', 8, 16);
      _px(g, 6, 10, '#38bdf8', 4, 4);
      _px(g, 38, 10, '#38bdf8', 4, 4);
      _px(g, 16, 4, '#f59e0b', 16, 3);
    } else {
      // 裂隙织渊星君：紫金帝冠 + 星云披风 + 奇点神瞳
      _px(g, 8, 14, '#3b0764', 32, 28);
      _px(g, 12, 12, '#581c87', 24, 28);
      _px(g, 15, 4, '#facc15', 18, 6);
      _px(g, 17, 2, '#fef08a', 4, 4);
      _px(g, 27, 2, '#fef08a', 4, 4);
      _px(g, 22, 1, '#c084fc', 4, 6);
      // 虚空面甲与星瞳
      _px(g, 16, 11, '#0f0720', 16, 10);
      _px(g, 19, 14, '#f43f5e', 4, 3);
      _px(g, 25, 14, '#f43f5e', 4, 3);
      _px(g, 22, 14, '#fef08a', 4, 3);
      // 胸口星海奇点
      _px(g, 19, 25, '#c084fc', 10, 10);
      _px(g, 21, 27, '#facc15', 6, 6);
      _px(g, 23, 29, '#ffffff', 2, 2);
    }
    _outlineCanvas(c, '#06040a');
    bank.boss = c;
  }

  // 6) 掌门兜底像素精灵 (24×32)
  {
    const [c, g] = _mkCanvas(24, 32);
    _px(g, 7, 3, '#111827', 10, 5);
    _px(g, 10, 1, '#e9c46a', 4, 3);
    _px(g, 8, 6, '#f6d5b0', 8, 7);
    _px(g, 10, 9, '#0f172a', 2, 2); _px(g, 13, 9, '#38f9d7', 2, 2);
    _px(g, 6, 13, '#152e4f', 12, 15);
    _px(g, 10, 13, '#e2e8f0', 4, 9);
    _px(g, 6, 20, '#e9c46a', 12, 2);
    _px(g, 8, 28, '#1f2937', 3, 3); _px(g, 13, 28, '#1f2937', 3, 3);
    _outlineCanvas(c, '#090d16');
    bank.playerFallback = c;
  }

  _themeSpriteCache[theme.id] = bank;
  return bank;
}

// ============================== 玩家属性与法宝词条接入 ==============================
function _resolvePlayerStats(game, run) {
  const p = game?.player || {};
  const realmIdx = Math.max(0, Math.min(REALMS.length - 1, Number(p.realm) || 0));
  const realmDef = REALMS[realmIdx] || REALMS[0];
  const weaponDef = EQUIPMENT?.weapons?.[p.weapon] || EQUIPMENT?.weapons?.wood_sword || { name: '桃木灵剑', dmg: 18, range: 64, cd: 0.34, type: 'melee' };
  const armorDef = EQUIPMENT?.armors?.[p.armor] || { def: 4, hpBonus: 0 };

  const wAffix = typeof getEquipAffixInfo === 'function' ? getEquipAffixInfo(game, p.weapon) : null;
  const aAffix = typeof getEquipAffixInfo === 'function' ? getEquipAffixInfo(game, p.armor) : null;
  const rAffix = typeof getEquipAffixInfo === 'function' ? getEquipAffixInfo(game, p.relic) : null;

  const affixIds = new Set();
  if (wAffix?.affixId) affixIds.add(wAffix.affixId);
  if (aAffix?.affixId) affixIds.add(aAffix.affixId);
  if (rAffix?.affixId) affixIds.add(rAffix.affixId);

  const weaponMult = wAffix?.bonusMult || REFORGE_RARITIES?.[wAffix?.rarity]?.mult || 1.0;
  const armorMult = aAffix?.bonusMult || REFORGE_RARITIES?.[aAffix?.rarity]?.mult || 1.0;
  const dao = Array.isArray(p.daoSkills) ? p.daoSkills : [];
  const bless = new Set(run?.blessings || []);

  let maxHp = Math.round((realmDef.maxHp || 130) + (armorDef.hpBonus || 0) * armorMult);
  if (dao.includes('longevity_body')) maxHp = Math.round(maxHp * 1.25);
  maxHp = Math.max(maxHp, p.maxHp || 130);

  const maxQi = Math.max(realmDef.maxQi || 100, p.maxQi || 100);

  let baseDmg = ((weaponDef.dmg || 20) + (realmDef.dmgBonus || 0)) * weaponMult;
  if (dao.includes('sword_intent')) baseDmg *= 1.18;
  if (dao.includes('spirit_aim') && weaponDef.type !== 'melee') baseDmg *= 1.22;
  if (bless.has('blood_blade')) baseDmg *= 1.45;

  let atkCd = Math.max(0.14, (weaponDef.cd || 0.32));
  if (affixIds.has('swift_wind')) atkCd /= 1.28;
  if (bless.has('thunder_core')) atkCd /= 1.32;

  let speed = 225 + (realmDef.speedBonus || 0) * 1.15;
  if (dao.includes('wind_step')) speed *= 1.18;
  if (bless.has('wind_phantom')) speed *= 1.24;

  const def = Math.round((armorDef.def || 4) * armorMult + (p.relic === 'drone_shield' ? 15 : 0));
  const critChance = 0.12 + (affixIds.has('crit_fury') ? 0.22 : 0);
  const critMult = affixIds.has('crit_fury') ? 2.2 : 1.65;
  const dashCdMax = bless.has('wind_phantom') ? 0.68 : 1.25;
  const qCdMax = bless.has('qingming_wave') ? 2.7 : 4.5;
  const qDmgMult = bless.has('qingming_wave') ? 1.65 : 1.0;
  const lootMult = (run?.hardMode ? 1.55 : 1.0) * (bless.has('greed_vault') ? 1.6 : 1.0);
  const qiRegen = 12 * (dao.includes('qi_breath') ? 1.4 : 1.0);

  return {
    realmIdx,
    realmName: realmDef.name || '炼气期',
    weaponDef,
    weaponName: weaponDef.name || '灵剑',
    weaponRarity: wAffix?.rarityDef || null,
    affixIds,
    maxHp,
    maxQi,
    baseDmg: Math.round(baseDmg),
    atkCd,
    speed,
    def,
    critChance,
    critMult,
    dashCdMax,
    qCdMax,
    qDmgMult,
    lootMult,
    qiRegen,
    myriadSwords: dao.includes('myriad_swords'),
    bless,
  };
}

// ============================== 音频与辅助工具 ==============================
function _playSfx(game, name, fallback = 'click') {
  try {
    if (!game?.audio?.play) return;
    game.audio.play(name);
  } catch (_) {
    try { game?.audio?.play?.(fallback); } catch (__) {}
  }
}

function _setMoodSafe(game, mood, fallback = 'cavern') {
  try {
    if (typeof game?.audio?.setMood === 'function') {
      game.audio.setMood(mood);
      if (typeof game.audio.getMood === 'function' && game.audio.getMood() !== mood && fallback) {
        game.audio.setMood(fallback);
      }
    }
  } catch (_) {}
}

function _addLoot(run, itemId, qty) {
  const n = Math.max(0, Math.round(Number(qty) || 0));
  if (!n || !itemId) return;
  run.lootBag[itemId] = (run.lootBag[itemId] || 0) + n;
}

function _spawnFloat(run, x, y, text, color = '#fde68a', big = false) {
  run.floats.push({ x, y, text, color, big, life: big ? 1.35 : 0.95, maxLife: big ? 1.35 : 0.95 });
}

function _spawnBurst(game, run, x, y, color, count = 10, speed = 135) {
  const lowFx = !!game?.a11y?.lowFx;
  const n = lowFx ? Math.max(2, Math.ceil(count * 0.35)) : count;
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2;
    const spd = speed * (0.35 + Math.random() * 0.75);
    run.particles.push({
      x, y,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd,
      color,
      size: 2 + Math.floor(Math.random() * 3),
      life: 0.25 + Math.random() * 0.35,
      maxLife: 0.6,
    });
  }
}

function _shake(game, run, amt) {
  if (game?.a11y?.noScreenShake) return;
  run.screenShake = Math.max(run.screenShake || 0, amt);
}

function _flash(game, run, color, alpha) {
  const mul = game?.a11y?.reducedFlash ? 0.28 : 1.0;
  run.flashColor = color;
  run.flashAlpha = Math.max(run.flashAlpha || 0, alpha * mul);
}

// ============================== 房间实体布局与生成 ==============================
function _makePillars(room) {
  const cx = ARENA_W / 2, cy = ARENA_H / 2;
  if (room.type === 'puzzle' || room.type === 'rest') {
    return [
      { x: 165, y: 145, r: 22 }, { x: ARENA_W - 165, y: 145, r: 22 },
      { x: 165, y: ARENA_H - 145, r: 22 }, { x: ARENA_W - 165, y: ARENA_H - 145, r: 22 },
    ];
  }
  if (room.type === 'boss') {
    return [
      { x: 210, y: 175, r: 22 }, { x: ARENA_W - 210, y: 175, r: 22 },
      { x: 210, y: ARENA_H - 175, r: 22 }, { x: ARENA_W - 210, y: ARENA_H - 175, r: 22 },
    ];
  }
  if (room.type === 'combat' || room.type === 'elite') {
    const mode = room.roomSeed % 3;
    if (mode === 0) {
      return [
        { x: cx - 190, y: cy - 95, r: 22 }, { x: cx + 190, y: cy - 95, r: 22 },
        { x: cx - 190, y: cy + 95, r: 22 }, { x: cx + 190, y: cy + 95, r: 22 },
      ];
    }
    if (mode === 1) {
      return [
        { x: cx - 230, y: cy, r: 22 }, { x: cx + 230, y: cy, r: 22 },
        { x: cx, y: cy - 115, r: 20 },
      ];
    }
    return [
      { x: cx - 150, y: cy - 100, r: 20 }, { x: cx + 150, y: cy + 100, r: 20 },
    ];
  }
  return [
    { x: 180, y: 160, r: 22 }, { x: ARENA_W - 180, y: 160, r: 22 },
  ];
}

function _scaleFactor(run, stats) {
  const depthScale = 1 + (run.currentRoom?.depth || 0) * 0.22;
  const realmScale = 1 + Math.max(0, stats.realmIdx - 1) * 0.34;
  const hardScale = run.hardMode ? 1.55 : 1.0;
  return depthScale * realmScale * hardScale;
}

function _makeEnemy(run, stats, kind, x, y) {
  const mult = _scaleFactor(run, stats);
  const defs = {
    skirmisher: { name: '秘境剑傀', sprite: 'mob_skirmisher', hp: 72,  dmg: 14, speed: 112, r: 15, ranged: false, color: run.theme.accent },
    ranger:     { name: '符枢射傀', sprite: 'mob_ranger',     hp: 58,  dmg: 13, speed: 78,  r: 15, ranged: true,  range: 310, fireCd: 1.8, color: run.theme.accent2 },
    shield:     { name: '玄铜盾卫', sprite: 'mob_shield',     hp: 118, dmg: 16, speed: 74,  r: 17, ranged: false, hasShieldCycle: true, color: '#e9c46a' },
    priest:     { name: '噬灵妖祭', sprite: 'mob_priest',     hp: 76,  dmg: 12, speed: 68,  r: 15, ranged: true,  range: 330, fireCd: 2.3, isPriest: true, color: '#c084fc' },
    volatile:   { name: '赤煞爆傀', sprite: 'mob_volatile',   hp: 66,  dmg: 26, speed: 126, r: 16, ranged: false, isVolatile: true, color: '#fb923c' },
    splitter:   { name: '裂影魔魅', sprite: 'mob_splitter',   hp: 82,  dmg: 15, speed: 120, r: 15, ranged: false, canSplit: true, color: '#a855f7' },
    shadowling: { name: '影魅子体', sprite: 'mob_splitter',   hp: 34,  dmg: 11, speed: 152, r: 11, ranged: false, isChild: true, color: '#e879f9' },
    elite:      { name: '秘境镇殿精英', sprite: 'mob_elite',  hp: 255, dmg: 22, speed: 94,  r: 22, ranged: true,  range: 290, fireCd: 1.9, isElite: true, color: '#fb923c' },
  };
  const d = defs[kind] || defs.skirmisher;
  const maxHp = Math.round(d.hp * mult);
  return {
    id: `re_${run._uid++}`,
    kind,
    name: d.name,
    sprite: d.sprite,
    x, y,
    vx: 0, vy: 0,
    r: d.r,
    hp: maxHp,
    maxHp,
    shield: 0,
    dmg: Math.round(d.dmg * (0.78 + mult * 0.28)),
    speed: d.speed * (run.hardMode ? 1.12 : 1.0),
    ranged: !!d.ranged,
    range: d.range || 32,
    fireCd: d.fireCd || 1.2,
    atkTimer: 0.6 + Math.random() * 0.9,
    specialTimer: 1.5 + Math.random() * 1.5,
    facing: Math.PI / 2,
    hitFlash: 0,
    burnTimer: 0,
    slowTimer: 0,
    shredTimer: 0,
    shieldUp: false,
    shieldCycle: Math.random() * 4,
    fusing: 0,
    hasShieldCycle: !!d.hasShieldCycle,
    isPriest: !!d.isPriest,
    isVolatile: !!d.isVolatile,
    canSplit: !!d.canSplit,
    isElite: !!d.isElite,
    isBoss: false,
    color: d.color,
  };
}

function _makeBoss(run, stats) {
  const mult = _scaleFactor(run, stats);
  const maxHp = Math.round(640 * mult);
  return {
    id: `re_boss_${run._uid++}`,
    kind: 'boss',
    name: run.theme.bossName,
    title: run.theme.bossTitle,
    sprite: 'boss',
    x: ARENA_W / 2,
    y: 165,
    vx: 0, vy: 0,
    r: 34,
    hp: maxHp,
    maxHp,
    shield: run.hardMode ? Math.round(maxHp * 0.18) : 0,
    dmg: Math.round(25 * (0.78 + mult * 0.30)),
    speed: 92 * (run.hardMode ? 1.14 : 1.0),
    ranged: true,
    isBoss: true,
    isElite: true,
    phase: 1,
    enraged: false,
    phaseInvuln: 0,
    atkTimer: 1.1,
    telegraphTimer: 2.3,
    dashTimer: 4.5,
    patternIdx: 0,
    facing: Math.PI / 2,
    hitFlash: 0,
    burnTimer: 0,
    slowTimer: 0,
    shredTimer: 0,
    color: run.theme.accent,
  };
}

function _rollRoomRewards(run, roomType, stats) {
  const rand = createRng((run.currentRoom?.roomSeed || 77) ^ (run.roomsCleared * 997));
  const theme = run.theme;
  const mul = stats.lootMult;
  const depth = (run.currentRoom?.depth || 0) + 1;
  const drops = [];
  const push = (id, qty) => {
    const n = Math.max(1, Math.round(qty * mul));
    drops.push([id, n]);
  };

  if (roomType === 'combat') {
    push('credits', 32 + depth * 12);
    push('spirit_stone', 2 + Math.floor(depth / 2));
    push(pick(rand, theme.matPool), 1 + (rand() < 0.45 ? 1 : 0));
    if (rand() < (run.hardMode ? 0.48 : 0.28)) drops.push(['realm_core', 1]);
    return { drops, cult: Math.round((26 + depth * 10) * mul) };
  }
  if (roomType === 'elite') {
    drops.push(['realm_core', run.hardMode ? 2 : 1]);
    push('credits', 75 + depth * 18);
    push('science', 24 + depth * 8);
    push('spirit_stone', 5 + depth);
    push(pick(rand, theme.matPool), 2);
    if (rand() < 0.32) drops.push([pick(rand, theme.scrollPool), 1]);
    return { drops, cult: Math.round((68 + depth * 14) * mul) };
  }
  if (roomType === 'treasure') {
    drops.push(['realm_core', run.hardMode ? 2 : 1]);
    push('credits', 110 + depth * 22);
    push('spirit_stone', 6 + depth);
    push(pick(rand, theme.matPool), 2);
    push(pick(rand, theme.matPool), 1);
    if (rand() < 0.42) drops.push([pick(rand, theme.scrollPool), 1]);
    return { drops, cult: Math.round((45 + depth * 10) * mul) };
  }
  if (roomType === 'puzzle') {
    drops.push(['realm_core', run.hardMode ? 2 : 1]);
    push('credits', 95 + depth * 18);
    push('science', 40 + depth * 10);
    push('void_pearl', 1);
    push(pick(rand, theme.matPool), 2);
    return { drops, cult: Math.round((95 + depth * 15) * mul) };
  }
  if (roomType === 'boss') {
    drops.push(['realm_core', (run.hardMode ? 4 : 2) + (theme.id === 'void_rift' ? 1 : 0)]);
    push('credits', 220 + depth * 35);
    push('science', 85 + depth * 16);
    push('spirit_stone', 14 + depth * 2);
    push(pick(rand, theme.matPool), 3);
    drops.push([pick(rand, theme.scrollPool), 1]);
    return { drops, cult: Math.round((210 + depth * 28) * mul) };
  }
  return { drops, cult: 0 };
}

function _grantRoomLoot(game, run, roomType, fxX, fxY) {
  const stats = _resolvePlayerStats(game, run);
  const { drops, cult } = _rollRoomRewards(run, roomType, stats);
  const labels = [];
  for (const [id, qty] of drops) {
    _addLoot(run, id, qty);
    labels.push(`${_itemIcon(id)}${_itemLabel(id)}×${qty}`);
  }
  if (cult > 0) {
    run.cultEarned += cult;
    labels.push(`+${cult}修为`);
  }
  _spawnBurst(game, run, fxX, fxY, '#facc15', 18, 170);
  _spawnFloat(run, fxX, fxY - 22, labels.slice(0, 3).join(' '), '#fde68a', true);
  if (labels.length > 3) {
    _spawnFloat(run, fxX, fxY + 4, labels.slice(3, 6).join(' '), '#7de8d2', false);
  }
  return labels;
}

function _buildRoomPortals(run, room) {
  const portals = [];
  const byId = Object.fromEntries(run.rooms.map((r) => [r.id, r]));
  const nextRooms = (room.next || []).map((id) => byId[id]).filter(Boolean);

  if (nextRooms.length === 1) {
    portals.push({
      kind: 'branch',
      idx: 0,
      targetRoomId: nextRooms[0].id,
      targetRoom: nextRooms[0],
      x: ARENA_W / 2,
      y: WALL_T + 62,
      r: 32,
      color: nextRooms[0].color || run.theme.accent,
      label: `${nextRooms[0].icon} ${nextRooms[0].name}`,
      sub: nextRooms[0].previewHint,
    });
  } else if (nextRooms.length >= 2) {
    portals.push({
      kind: 'branch',
      idx: 0,
      targetRoomId: nextRooms[0].id,
      targetRoom: nextRooms[0],
      x: ARENA_W * 0.30,
      y: WALL_T + 62,
      r: 32,
      color: nextRooms[0].color || run.theme.accent,
      label: `左路 · ${nextRooms[0].icon} ${nextRooms[0].name}`,
      sub: nextRooms[0].previewHint,
    });
    portals.push({
      kind: 'branch',
      idx: 1,
      targetRoomId: nextRooms[1].id,
      targetRoom: nextRooms[1],
      x: ARENA_W * 0.70,
      y: WALL_T + 62,
      r: 32,
      color: nextRooms[1].color || run.theme.accent2,
      label: `右路 · ${nextRooms[1].icon} ${nextRooms[1].name}`,
      sub: nextRooms[1].previewHint,
    });
  }

  // 安全撤离传送阵（击败 Boss 后升级为「凯旋满载撤离」）
  const isBossVictory = room.type === 'boss' && room.cleared;
  portals.push({
    kind: 'extract',
    idx: portals.length,
    x: ARENA_W / 2,
    y: isBossVictory ? ARENA_H / 2 - 10 : ARENA_H - WALL_T - 44,
    r: isBossVictory ? 40 : 32,
    color: '#facc15',
    label: isBossVictory ? '◆ 凯旋撤离（满载秘宝）' : '◇ 安全撤离（带走全部战利品）',
    sub: isBossVictory ? '已斩灭秘境镇守者！' : '落袋为安 · 100% 保留所得',
  });
  return portals;
}

function _hydrateSavedEnemy(run, stats, se) {
  if (!se || typeof se !== 'object') return null;
  const hasNum = (v) => v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v));
  const rawHp = hasNum(se.hp) ? Number(se.hp) : 1;
  if (rawHp <= 0) return null;

  const kind = se.kind || se.typeId || 'skirmisher';
  const isBoss = !!(se.isBoss || kind === 'boss');
  const en = isBoss
    ? _makeBoss(run, stats)
    : _makeEnemy(run, stats, kind, Number(se.x) || ARENA_W / 2, Number(se.y) || 180);

  if (se.id) en.id = String(se.id);
  if (hasNum(se.x)) en.x = Math.max(WALL_T + en.r, Math.min(ARENA_W - WALL_T - en.r, Number(se.x)));
  if (hasNum(se.y)) en.y = Math.max(WALL_T + en.r, Math.min(ARENA_H - WALL_T - en.r, Number(se.y)));
  if (hasNum(se.maxHp) && Number(se.maxHp) > 0) en.maxHp = Math.round(Number(se.maxHp));
  en.hp = Math.max(1, Math.min(en.maxHp, Math.round(rawHp)));

  const shRaw = hasNum(se.shieldHp) ? Number(se.shieldHp) : (hasNum(se.shield) ? Number(se.shield) : 0);
  en.shield = Math.max(0, Math.round(shRaw));
  if (isBoss) {
    en.phase = hasNum(se.phase) ? Math.max(1, Math.round(Number(se.phase))) : 1;
    en.enraged = !!(se.enraged || en.phase >= 2);
    if (en.enraged) en.speed = Math.round(en.speed * 1.18);
    if (hasNum(se.patternIdx)) en.patternIdx = Math.max(0, Math.round(Number(se.patternIdx)));
  }
  if (se.isChild) { en.isChild = true; en.canSplit = false; }
  if (hasNum(se.burnTimer)) en.burnTimer = Math.max(0, Number(se.burnTimer));
  if (hasNum(se.slowTimer)) en.slowTimer = Math.max(0, Number(se.slowTimer));
  if (hasNum(se.shredTimer)) en.shredTimer = Math.max(0, Number(se.shredTimer));
  if (typeof se.shieldUp === 'boolean') en.shieldUp = se.shieldUp;
  if (hasNum(se.shieldCycle)) en.shieldCycle = Math.max(0, Number(se.shieldCycle));
  if (hasNum(se.fusing)) en.fusing = Math.max(0, Number(se.fusing));
  return en;
}

function _setupRoom(game, run, room, fromRestore = false, savedSnap = null, setupOpts = {}) {
  run.currentRoomId = room.id;
  run.currentNodeId = room.id;
  run.currentRoom = room;
  room.visited = true;
  run.maxDepthReached = Math.max(run.maxDepthReached || 0, room.depth || 0);

  // 重置当前房间瞬态实体
  run.enemies = [];
  run.projectiles = [];
  run.telegraphs = [];
  run.particles = [];
  run.afterimages = [];
  run.floats = [];
  run.portals = [];
  run.puzzlePillars = [];
  run.puzzleStep = 0;
  run.chest = null;
  run.altar = null;
  run.spring = null;
  run.modalMode = null;

  // 玩家置于南侧入场位置（与底部安全撤离阵错开，避免名牌遮挡）
  run.px = ARENA_W / 2;
  run.py = ARENA_H - WALL_T - 108;
  run.pvx = 0;
  run.pvy = 0;
  run.invuln = 0.75;
  if (run.coopPlayerPos) {
    run.coopPlayerPos.x = Math.round(run.px);
    run.coopPlayerPos.y = Math.round(run.py);
    run.coopPlayerPos.nodeId = room.id;
  }

  const stats = _resolvePlayerStats(game, run);
  // 玄武罡盾祝福：每次步入新房自动补充护盾
  if (!fromRestore && stats.bless.has('xuanwu_aegis') && room.depth > 0) {
    run.shield = Math.min(run.maxShield, run.shield + 55);
    _spawnFloat(run, run.px, run.py - 32, '[盾] 玄武罡盾 +55', '#7dd3fc');
  }

  // 第 3 房（depth >= 2）解锁免费 1 次乾坤保险囊封存名额（每局触发一次）
  if (!run.depthSealGranted && (room.depth >= 2 || run.roomsCleared >= 2)) {
    run.depthSealGranted = true;
    run.sealCharges += 1;
    _spawnFloat(run, run.px, run.py - 52, '[锁] 乾坤保险囊已解锁（+1 封存名额）', '#fde047', true);
    game.toast?.('[锁] 深入秘境第 3 重！已获得 1 次免费【乾坤保险囊】封存机会，可锁定核心奇珍防阵亡损失！', 'good');
  }

  run.pillars = _makePillars(room);
  const rand = createRng(room.roomSeed);
  const hasNum = (v) => v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v));

  // 读档恢复玩家房内精确站位（避免被拉回门边或卡进石柱）
  if (fromRestore && savedSnap && hasNum(savedSnap.px) && hasNum(savedSnap.py)) {
    const [rx, ry] = _resolvePillarPush(Number(savedSnap.px), Number(savedSnap.py), 14, run.pillars);
    run.px = rx;
    run.py = ry;
    if (hasNum(savedSnap.facing)) run.facing = Number(savedSnap.facing);
  }

  if (room.cleared) {
    // 读档恢复已清空房间：保留祭坛/灵泉/宝箱的真实已使用状态，并直接开启传送门
    if (room.type === 'treasure') run.chest = { x: ARENA_W / 2, y: ARENA_H / 2 - 12, opened: !!room.chestOpened };
    if (room.type === 'altar') run.altar = { x: ARENA_W / 2, y: ARENA_H / 2 - 14, used: !!room.altarUsed };
    if (room.type === 'rest') run.spring = { x: ARENA_W / 2, y: ARENA_H / 2 - 8, used: !!room.restUsed };
    if (room.type === 'puzzle') {
      run.chest = { x: ARENA_W / 2, y: ARENA_H / 2 - 6, opened: !!room.chestOpened, locked: !room.puzzleSolved };
    }
    run.portals = _buildRoomPortals(run, room);
    _syncHud(game, run, true);
    return;
  }

  // 读档精准还原当前战斗/精英/Boss 房间内残余敌军（含精确血量/护盾/坐标/Boss阶段，杜绝满血重生与 ID 冲突！）
  if (fromRestore && savedSnap && Array.isArray(savedSnap.enemies) && ['combat', 'elite', 'boss'].includes(room.type)) {
    let maxRestoredId = 0;
    for (const se of savedSnap.enemies) {
      const en = _hydrateSavedEnemy(run, stats, se);
      if (en) {
        run.enemies.push(en);
        const m = /(\d+)$/.exec(String(en.id || ''));
        if (m) maxRestoredId = Math.max(maxRestoredId, Number(m[1]) || 0);
      }
    }
    if (maxRestoredId >= run._uid) run._uid = maxRestoredId + 1;
    if (run.enemies.length === 0) {
      _onRoomCleared(game, run, false, { skipAutoSave: true });
    } else {
      _syncHud(game, run, true);
    }
    return;
  }

  if (room.type === 'combat') {
    const count = 4 + Math.min(3, room.depth) + (run.hardMode ? 1 : 0);
    const pool = ['skirmisher', 'ranger', 'shield', 'priest', 'volatile', 'splitter'];
    if (!setupOpts.fromCoopSync) {
      for (let i = 0; i < count; i++) {
        const kind = i === 0 ? 'skirmisher' : (i === 1 ? 'ranger' : pick(rand, pool));
        const ex = 150 + rand() * (ARENA_W - 300);
        const ey = 105 + rand() * (ARENA_H * 0.45);
        run.enemies.push(_makeEnemy(run, stats, kind, ex, ey));
      }
    }
    _spawnFloat(run, ARENA_W / 2, 120, `[战] ${room.name} · 敌军 ${count} 名`, run.theme.accent, true);
  } else if (room.type === 'elite') {
    if (!setupOpts.fromCoopSync) {
      run.enemies.push(_makeEnemy(run, stats, 'elite', ARENA_W / 2, 165));
      const sup = ['shield', 'priest', 'volatile', 'splitter'];
      const guards = run.hardMode ? 3 : 2;
      for (let i = 0; i < guards; i++) {
        const gx = ARENA_W * (0.28 + i * (0.44 / Math.max(1, guards - 1)));
        run.enemies.push(_makeEnemy(run, stats, pick(rand, sup), gx, 215));
      }
    }
    _spawnFloat(run, ARENA_W / 2, 120, '[精英] 精英强敌坐镇 · 击败必掉【秘境阵芯】！', '#fb923c', true);
  } else if (room.type === 'treasure') {
    run.chest = { x: ARENA_W / 2, y: ARENA_H / 2 - 10, opened: false };
    _spawnFloat(run, ARENA_W / 2, ARENA_H / 2 - 64, '[秘宝] 秘宝库 · 走近按 [F] 或点击开启金玉宝箱！', '#facc15', true);
  } else if (room.type === 'altar') {
    run.altar = { x: ARENA_W / 2, y: ARENA_H / 2 - 12, used: false };
    // 祭坛房同时允许跳过直接离开，也可先领祝福再走
    room.cleared = true;
    run.portals = _buildRoomPortals(run, room);
    _spawnFloat(run, ARENA_W / 2, ARENA_H / 2 - 68, '[祭坛] 太古祭坛 · 按 [F] 或点击祭坛择一秘境祝福！', '#c084fc', true);
  } else if (room.type === 'puzzle') {
    // 五行石柱按确定性乱序摆放在正五边形顶点，确保玩家真实按 金→水→木→火→土 解谜！
    const shuffled = shuffle(rand, WUXING_SEQ.map((e, idx) => ({ ...e, order: idx })));
    const cx = ARENA_W / 2, cy = ARENA_H / 2 - 6;
    const radX = 215, radY = 140;
    run.puzzlePillars = shuffled.map((el, i) => {
      const ang = -Math.PI / 2 + (i * Math.PI * 2) / 5;
      return {
        ...el,
        x: Math.round(cx + Math.cos(ang) * radX),
        y: Math.round(cy + Math.sin(ang) * radY),
        r: 26,
        lit: false,
        pulse: 0,
      };
    });
    run.chest = { x: cx, y: cy, opened: false, locked: true };
    if (fromRestore && savedSnap && hasNum(savedSnap.puzzleStep)) {
      run.puzzleStep = Math.max(0, Math.min(5, Math.round(Number(savedSnap.puzzleStep))));
      for (const pl of run.puzzlePillars) {
        pl.lit = pl.order < run.puzzleStep;
      }
    }
    _spawnFloat(run, cx, 78, '[五行] 五行相生：金 → 水 → 木 → 火 → 土', '#38f9d7', true);
  } else if (room.type === 'rest') {
    run.spring = { x: ARENA_W / 2, y: ARENA_H / 2 - 8, used: false };
    room.cleared = true;
    run.portals = _buildRoomPortals(run, room);
    _spawnFloat(run, ARENA_W / 2, ARENA_H / 2 - 66, '[灵泉] 灵泉休整 · 按 [F] 或点击灵泉回满血蓝与护盾！', '#4ade80', true);
  } else if (room.type === 'boss') {
    if (!setupOpts.fromCoopSync) {
      run.enemies.push(_makeBoss(run, stats));
    }
    _playSfx(game, 'boss', 'gong');
    _shake(game, run, 8);
    _spawnFloat(run, ARENA_W / 2, 110, `[镇守] 镇守者苏醒：【${run.theme.bossName}】！`, '#f43f5e', true);
  }

  _syncHud(game, run, true);
}

function _onRoomCleared(game, run, grantLoot = true, opts = {}) {
  const room = run.currentRoom;
  if (!room || room.cleared) return;
  room.cleared = true;
  run.roomsCleared += 1;
  run.telegraphs = [];
  run.projectiles = run.projectiles.filter((pr) => pr.friendly);

  const isCoop = _isCoopRealm(game, run);
  const clearStepId = `clear_${room.id}`;
  if (grantLoot && ['combat', 'elite', 'boss'].includes(room.type)) {
    if (!isCoop || _claimRealmStepIdempotent(game, run, clearStepId)) {
      _grantRoomLoot(game, run, room.type, ARENA_W / 2, ARENA_H / 2 - 20);
    }
    if (isCoop && run.coop.isRunHost && !opts.fromCoopSync) {
      _broadcastCoopAction(game, 'realm_loot', {
        runId: run.runId,
        stepId: clearStepId,
        roomType: room.type,
        nodeId: room.id,
        floor: (room.depth || 0) + 1,
        isBossClear: room.type === 'boss',
        themeId: run.themeId,
      });
    }
  }

  // 若刚清理完第 2 间或步入第 3 间且尚未获得免费封存机会，立刻发放
  if (!run.depthSealGranted && (run.roomsCleared >= 2 || room.depth >= 2)) {
    run.depthSealGranted = true;
    run.sealCharges += 1;
    game.toast?.('[锁] 乾坤保险囊已激活！获得 1 次免费封存机会，可锁定核心战利品！', 'good');
  }

  run.portals = _buildRoomPortals(run, room);
  _playSfx(game, room.type === 'boss' ? 'gong' : 'realm_portal', 'coin');
  _flash(game, run, room.type === 'boss' ? '#fde047' : run.theme.accent, room.type === 'boss' ? 0.35 : 0.16);

  if (room.type === 'boss') {
    run.bossDefeated = true;
    game.toast?.(`[凯旋] 已斩灭秘境镇守者【${run.theme.bossName}】！请步入金色凯旋阵满载撤离！`, 'good');
  }
  if (isCoop && run.coop.isRunHost && !opts.fromCoopSync) {
    _broadcastRealmSync(game, run);
  }
  // 每次清完一个秘境房间自动触发 autosave，确保秘境中途存读档 100% 可达（联机客机不覆盖单人存档）
  if (!opts.skipAutoSave && !isCoop && typeof game?.saveGame === 'function') {
    try { Promise.resolve(game.saveGame('autosave', { auto: true })).catch(() => {}); } catch (_) {}
  }
  _syncHud(game, run, true);
}

// ============================== 交互逻辑（宝箱 / 祭坛 / 五行机关 / 灵泉 / 传送门） ==============================
function _activatePuzzlePillar(game, run, pillar, fromRemote = false) {
  if (!pillar || pillar.lit || run.currentRoom?.puzzleSolved) return;
  const isCoop = _isCoopRealm(game, run);
  // 联机客机触发五行符柱时上报给秘境领队，由领队权威推进并全队同步点亮！
  if (isCoop && !run.coop.isRunHost && !fromRemote) {
    _broadcastCoopAction(game, 'realm_puzzle', {
      runId: run.runId,
      nodeId: run.currentNodeId || run.currentRoomId,
      pillarOrder: pillar.order,
      pillarKey: pillar.key,
    });
    _playSfx(game, 'click');
    _spawnBurst(game, run, pillar.x, pillar.y, pillar.color, 8, 100);
    return;
  }

  const expected = run.puzzleStep;
  if (pillar.order === expected) {
    pillar.lit = true;
    pillar.pulse = 1.0;
    run.puzzleStep += 1;
    _playSfx(game, 'coin', 'click');
    _spawnBurst(game, run, pillar.x, pillar.y, pillar.color, 16, 150);
    _spawnFloat(run, pillar.x, pillar.y - 34, `◆ ${pillar.name}已亮 (${run.puzzleStep}/5)`, pillar.color, true);
    if (isCoop && run.coop.isRunHost) {
      _broadcastCoopAction(game, 'realm_puzzle', {
        runId: run.runId,
        nodeId: run.currentNodeId || run.currentRoomId,
        pillarOrder: pillar.order,
        pillarKey: pillar.key,
        puzzleStep: run.puzzleStep,
        solved: run.puzzleStep >= 5,
      });
    }
    if (run.puzzleStep >= 5) {
      run.currentRoom.puzzleSolved = true;
      if (run.chest) {
        run.chest.locked = false;
        run.chest.opened = true;
      }
      run.currentRoom.chestOpened = true;
      _playSfx(game, 'gong', 'coin');
      _shake(game, run, 6);
      const stepId = `puzzle_${run.currentRoom.id}`;
      if (!isCoop || _claimRealmStepIdempotent(game, run, stepId)) {
        _grantRoomLoot(game, run, 'puzzle', ARENA_W / 2, ARENA_H / 2 - 12);
      }
      if (isCoop && run.coop.isRunHost) {
        _broadcastCoopAction(game, 'realm_loot', {
          runId: run.runId,
          stepId,
          roomType: 'puzzle',
          nodeId: run.currentRoom.id,
          floor: (run.currentRoom.depth || 0) + 1,
          isBossClear: false,
          themeId: run.themeId,
        });
      }
      _onRoomCleared(game, run, false);
    } else if (isCoop && run.coop.isRunHost) {
      _broadcastRealmSync(game, run);
    }
    _syncHud(game, run, true);
  } else {
    // 顺序错误：友善重置并提示正确五行相生顺序
    for (const pl of run.puzzlePillars) { pl.lit = false; pl.pulse = 0; }
    run.puzzleStep = 0;
    const pen = Math.min(8, Math.max(0, run.hp - 1));
    if (pen > 0 && !game._devGodMode && !fromRemote) run.hp -= pen;
    _playSfx(game, 'shield_reflect', 'hit');
    _shake(game, run, 5);
    _spawnBurst(game, run, pillar.x, pillar.y, '#ef4444', 14, 130);
    _spawnFloat(run, pillar.x, pillar.y - 34, '顺序有误！请按 金→水→木→火→土', '#fca5a5', true);
    game.toast?.('[五行] 五行顺序有误！须按「金 → 水 → 木 → 火 → 土」相生顺序点亮符柱！', 'warn');
    if (isCoop && run.coop.isRunHost) {
      _broadcastCoopAction(game, 'realm_puzzle', {
        runId: run.runId,
        nodeId: run.currentNodeId || run.currentRoomId,
        puzzleStep: 0,
        reset: true,
      });
      _broadcastRealmSync(game, run);
    }
    _syncHud(game, run, true);
  }
}

function _openTreasureChest(game, run) {
  if (!run.chest || run.chest.opened) return;
  if (run.chest.locked) {
    _spawnFloat(run, run.chest.x, run.chest.y - 30, '[锁] 请先按 金→水→木→火→土 点亮五枚符柱！', '#38f9d7');
    return;
  }
  const isCoop = _isCoopRealm(game, run);
  run.chest.opened = true;
  run.currentRoom.chestOpened = true;
  _playSfx(game, 'coin', 'gong');
  const stepId = `chest_${run.currentRoom.id}`;
  if (!isCoop || _claimRealmStepIdempotent(game, run, stepId)) {
    _grantRoomLoot(game, run, 'treasure', run.chest.x, run.chest.y);
  }
  if (isCoop && run.coop.isRunHost) {
    _broadcastCoopAction(game, 'realm_loot', {
      runId: run.runId,
      stepId,
      roomType: 'treasure',
      nodeId: run.currentRoom.id,
      floor: (run.currentRoom.depth || 0) + 1,
      isBossClear: false,
      themeId: run.themeId,
    });
  }
  _onRoomCleared(game, run, false);
}

function _useRestSpring(game, run) {
  if (!run.spring || run.spring.used) return;
  run.spring.used = true;
  run.currentRoom.restUsed = true;
  run.hp = run.maxHp;
  run.qi = run.maxQi;
  run.shield = Math.min(run.maxShield, run.shield + 65);
  if (run.sealCharges === 0 && Object.keys(run.sealedItems).length === 0) {
    run.sealCharges += 1;
    _spawnFloat(run, run.spring.x, run.spring.y - 52, '[锁] 额外获 +1 保险囊封存机会！', '#fde047');
  }
  _playSfx(game, 'gong', 'coin');
  _spawnBurst(game, run, run.spring.x, run.spring.y, '#4ade80', 22, 160);
  _spawnFloat(run, run.spring.x, run.spring.y - 30, '[灵泉] 气血灵气全满 · +65 护体灵盾！', '#86efac', true);
  _syncHud(game, run, true);
}

function _applyAltarBlessing(game, run, blessingId) {
  const b = BLESSING_BY_ID[blessingId];
  if (!b || !run.altar || run.altar.used) return false;
  if (b.costKind === 'credits') {
    const bagCoins = run.lootBag.credits || 0;
    const sectCoins = game.inv?.credits || 0;
    if (bagCoins + sectCoins < b.costAmt) {
      game.toast?.(`献祭需要 ${b.costAmt} 灵石币（囊中与宗门合计不足）！`, 'warn');
      return false;
    }
    const fromBag = Math.min(bagCoins, b.costAmt);
    run.lootBag.credits = bagCoins - fromBag;
    if (run.lootBag.credits <= 0) delete run.lootBag.credits;
    const rem = b.costAmt - fromBag;
    if (rem > 0 && game.inv) game.inv.credits = Math.max(0, (game.inv.credits || 0) - rem);
  } else if (b.costKind === 'hp_pct') {
    const cost = Math.max(1, Math.round(run.hp * b.costAmt));
    if (!game._devGodMode) run.hp = Math.max(1, run.hp - cost);
  } else if (b.costKind === 'qi_pct') {
    const cost = Math.round(run.qi * b.costAmt);
    if (!game._devGodMode) run.qi = Math.max(0, run.qi - cost);
  }

  run.altar.used = true;
  run.currentRoom.altarUsed = true;
  if (!run.blessings.includes(b.id)) run.blessings.push(b.id);
  if (b.id === 'xuanwu_aegis') run.shield = Math.min(run.maxShield, run.shield + 85);
  if (b.id === 'greed_vault') run.sealCharges += 1;

  run.modalMode = null;
  _playSfx(game, 'gong', 'coin');
  _spawnBurst(game, run, run.px, run.py, '#c084fc', 24, 180);
  _spawnFloat(run, run.px, run.py - 34, `${b.icon} 获得秘境祝福【${b.name}】！`, '#e879f9', true);
  game.toast?.(`${b.icon} 太古祭坛赐福：【${b.name}】已生效！`, 'good');
  _syncHud(game, run, true);
  return true;
}

function _sealLootItem(game, run, itemId) {
  if (!run || run.sealCharges <= 0) return false;
  const qty = run.lootBag[itemId] || 0;
  if (qty <= 0) return false;
  // 封存 1 份核心奇珍（如秘境阵芯、卷轴、丹药，若是灵石/材料则一次封存该堆的一半最多 5 件）
  const take = ['credits', 'science'].includes(itemId)
    ? Math.min(qty, Math.max(25, Math.ceil(qty * 0.5)))
    : (['spirit_stone', 'iron', 'copper', 'chip', 'battery'].includes(itemId) ? Math.min(qty, 4) : 1);
  run.lootBag[itemId] -= take;
  if (run.lootBag[itemId] <= 0) delete run.lootBag[itemId];
  run.sealedItems[itemId] = (run.sealedItems[itemId] || 0) + take;
  run.sealCharges -= 1;
  _playSfx(game, 'coin', 'click');
  _spawnFloat(run, run.px, run.py - 34, `[锁] 已封存 ${_itemIcon(itemId)}${_itemLabel(itemId)}×${take}`, '#fde047', true);
  game.toast?.(`[锁] 已将【${_itemLabel(itemId)}×${take}】收入乾坤保险囊，即使阵亡亦绝不遗失！`, 'good');
  if (run.sealCharges <= 0) run.modalMode = null;
  _syncHud(game, run, true);
  return true;
}

function _enterPortal(game, run, portal) {
  if (!portal) return;
  if (portal.kind === 'extract') {
    extractSecretRealm(game, !!run.bossDefeated, { safeExtract: true });
    return;
  }
  const isCoop = _isCoopRealm(game, run);
  if (isCoop && !run.coop.isRunHost) {
    _spawnFloat(run, run.px, run.py - 34, '[联机] 等待秘境领队开启下一层传送阵', '#7dd3fc', true);
    game.toast?.('[联机] 等待秘境领队步入传送阵开启下一层！', 'info');
    return;
  }
  const target = run.rooms.find((r) => r.id === portal.targetRoomId);
  if (!target) return;
  _playSfx(game, 'realm_portal', 'gong');
  _flash(game, run, run.theme.accent, 0.28);
  _setupRoom(game, run, target, false);
  if (isCoop && run.coop.isRunHost) {
    _broadcastRealmSync(game, run);
  }
}

function _interactNearest(game, run, clickX = null, clickY = null) {
  if (run.downed) return false;
  const refX = clickX !== null ? clickX : run.px;
  const refY = clickY !== null ? clickY : run.py;
  const maxDist = clickX !== null ? 44 : 78;

  // 0) 优先救援联机濒死倒地队友 [F]
  if (_isCoopRealm(game, run)) {
    const peers = _getRealmRemotePeers(game, run);
    let bestPeer = null, bestPd = Math.max(maxDist + 16, 86);
    for (const rp of peers) {
      if (!rp.downed) continue;
      const d = Math.hypot(refX - (rp.x || 0), refY - (rp.y || 0));
      if (d <= bestPd) { bestPd = d; bestPeer = rp; }
    }
    if (bestPeer) {
      const revId = `rev_realm_${game.multiplayer?.playerId || 'p'}_${Date.now().toString(36)}`;
      _broadcastCoopAction(game, 'revive_complete', {
        targetPlayerId: bestPeer.playerId,
        reviveId: revId,
        hpRatio: 0.5,
        layer: 'realm',
        runId: run.runId,
      });
      bestPeer.downed = false;
      bestPeer.downedTimer = 0;
      bestPeer.reviveProgress = 0;
      _playSfx(game, 'coin', 'gong');
      _spawnBurst(game, run, bestPeer.x, bestPeer.y, '#4ade80', 18, 150);
      _spawnFloat(run, bestPeer.x, bestPeer.y - 34, `[救援] 扶起 ${bestPeer.nickname || '仙友'}！`, '#86efac', true);
      game.toast?.(`[救援] 已扶起队友【${bestPeer.nickname || '仙友'}】！`, 'good');
      return true;
    }
  }

  // 1) 五行机关石柱
  if (run.puzzlePillars.length && !run.currentRoom?.puzzleSolved) {
    let best = null, bd = maxDist;
    for (const pl of run.puzzlePillars) {
      if (pl.lit) continue;
      const d = Math.hypot(refX - pl.x, refY - pl.y);
      if (d <= bd) { bd = d; best = pl; }
    }
    if (best) { _activatePuzzlePillar(game, run, best); return true; }
  }

  // 2) 秘宝箱
  if (run.chest && !run.chest.opened && Math.hypot(refX - run.chest.x, refY - run.chest.y) <= maxDist) {
    _openTreasureChest(game, run);
    return true;
  }

  // 3) 太古祭坛
  if (run.altar && !run.altar.used && Math.hypot(refX - run.altar.x, refY - run.altar.y) <= maxDist + 8) {
    run.modalMode = run.modalMode === 'altar' ? null : 'altar';
    _playSfx(game, 'click');
    _syncHud(game, run, true);
    return true;
  }

  // 4) 灵泉
  if (run.spring && !run.spring.used && Math.hypot(refX - run.spring.x, refY - run.spring.y) <= maxDist + 14) {
    _useRestSpring(game, run);
    return true;
  }

  // 5) 传送门
  if (run.portals.length) {
    let best = null, bd = maxDist + 12;
    for (const pt of run.portals) {
      const d = Math.hypot(refX - pt.x, refY - pt.y);
      if (d <= bd) { bd = d; best = pt; }
    }
    if (best) { _enterPortal(game, run, best); return true; }
  }
  return false;
}

// ============================== 实时动作战斗系统 ==============================
function _damageEnemy(game, run, stats, en, rawDmg, opts = {}) {
  if (!en || en.hp <= 0) return 0;
  if (en.phaseInvuln > 0) {
    _spawnFloat(run, en.x, en.y - en.r - 8, '霸体', '#cbd5e1');
    return 0;
  }

  // 盾卫正面弹反判定（非破甲穿云、非范围冲击波）
  if (en.shieldUp && !opts.ignoreShield && !stats.affixIds.has('armor_pierce')) {
    _playSfx(game, 'shield_reflect', 'click');
    _spawnBurst(game, run, en.x, en.y, '#fde047', 6, 90);
    _spawnFloat(run, en.x, en.y - en.r - 10, '[盾] 格挡', '#fde047');
    return 0;
  }

  let dmg = rawDmg;
  if (stats.affixIds.has('armor_pierce') && (en.isBoss || en.isElite)) dmg *= 1.35;
  if (en.shredTimer > 0) dmg *= 1.40;
  const isCrit = opts.isCrit !== undefined ? !!opts.isCrit : (!opts.noCrit && Math.random() < stats.critChance);
  if (isCrit && !opts.fromRemotePeer) dmg *= stats.critMult;
  dmg = Math.max(1, Math.round(dmg));

  const isCoopGuest = _isCoopRealm(game, run) && !run.coop.isRunHost && !opts.fromRemotePeer;
  if (isCoopGuest) {
    // 联机客机上报受击指令给秘境领队，由领队权威扣血与清场并下发 realm_sync
    en.hitFlash = 0.14;
    en.hp = Math.max(1, en.hp - dmg);
    _spawnFloat(run, en.x + (Math.random() - 0.5) * 14, en.y - en.r - 6, isCrit ? `暴击 ${dmg}` : `${dmg}`, isCrit ? '#facc15' : '#ffffff', isCrit);
    _broadcastCoopAction(game, 'enemy_hit', {
      layer: 'realm',
      runId: run.runId,
      nodeId: run.currentNodeId || run.currentRoomId,
      enemyId: en.id,
      netId: en.id,
      dmg,
      isCrit,
      isLightning: !!opts.isLightning,
    });
    return dmg;
  }

  // 优先扣护盾
  let remain = dmg;
  if (en.shield > 0) {
    const ab = Math.min(en.shield, remain);
    en.shield -= ab;
    remain -= ab;
  }
  en.hp -= remain;
  en.hitFlash = 0.14;

  // 击退
  if (opts.knockX || opts.knockY) {
    const kMul = en.isBoss ? 0.15 : (en.isElite ? 0.35 : 1.0);
    en.x = Math.max(WALL_T + en.r, Math.min(ARENA_W - WALL_T - en.r, en.x + (opts.knockX || 0) * kMul));
    en.y = Math.max(WALL_T + en.r, Math.min(ARENA_H - WALL_T - en.r, en.y + (opts.knockY || 0) * kMul));
  }

  _spawnFloat(run, en.x + (Math.random() - 0.5) * 14, en.y - en.r - 6, isCrit ? `暴击 ${dmg}` : `${dmg}`, opts.remoteColor || (isCrit ? '#facc15' : '#ffffff'), isCrit);

  // 1) 嗜血汲魂词条
  if (!opts.isChain && !opts.fromRemotePeer && stats.affixIds.has('vampiric')) {
    const heal = Math.max(1, Math.round(dmg * 0.14));
    run.hp = Math.min(run.maxHp, run.hp + heal);
  }
  // 2) 灵泉回流词条
  if (!opts.isChain && !opts.fromRemotePeer && stats.affixIds.has('qi_siphon')) {
    run.qi = Math.min(run.maxQi, run.qi + 12);
  }
  // 3) 血剑焚天印：施加灼烧
  if (!opts.isChain && stats.bless.has('blood_blade')) {
    en.burnTimer = Math.max(en.burnTimer || 0, 3.2);
  }
  // 4) 寒霜领域词条：范围冰环减速
  if (!opts.isChain && stats.affixIds.has('frost_nova')) {
    for (const o of run.enemies) {
      if (o.hp > 0 && Math.hypot(o.x - en.x, o.y - en.y) <= 86) o.slowTimer = Math.max(o.slowTimer || 0, 2.2);
    }
    _spawnBurst(game, run, en.x, en.y, '#7dd3fc', 5, 80);
  }
  // 5) 雷霆连锁词条 / 雷枢过载印 + 雷火爆燃元素连招！
  const triggerLightning = !opts.isChain && (opts.isLightning || (
    (stats.affixIds.has('thunder_chain') || stats.bless.has('thunder_core')) && Math.random() < 0.35
  ));
  if (triggerLightning) {
    // 雷火爆燃连招：雷击命中灼烧敌人触发大范围破甲爆燃！
    if (en.burnTimer > 0) {
      en.burnTimer = 0;
      const blastDmg = Math.round(dmg * 1.35);
      _playSfx(game, 'combo_detonate', 'gong');
      _shake(game, run, 5);
      _spawnBurst(game, run, en.x, en.y, '#facc15', 16, 175);
      _spawnFloat(run, en.x, en.y - en.r - 24, '[爆燃] 雷火爆燃·破甲！', '#facc15', true);
      for (const o of run.enemies) {
        if (o.hp > 0 && Math.hypot(o.x - en.x, o.y - en.y) <= 115) {
          o.shredTimer = Math.max(o.shredTimer || 0, 6.0);
          if (o !== en) _damageEnemy(game, run, stats, o, blastDmg, { isChain: true, noCrit: true, ignoreShield: true });
        }
      }
    } else {
      // 弹射 2 名附近敌人
      let jumps = 0;
      for (const o of run.enemies) {
        if (o === en || o.hp <= 0 || jumps >= 2) continue;
        if (Math.hypot(o.x - en.x, o.y - en.y) <= 170) {
          jumps++;
          run.bolts.push({ x1: en.x, y1: en.y, x2: o.x, y2: o.y, color: '#38bdf8', life: 0.16 });
          _damageEnemy(game, run, stats, o, Math.round(dmg * 0.45), { isChain: true, noCrit: true });
        }
      }
    }
  }

  // Boss 50% 血量怒啸二阶段！
  if (en.isBoss && !en.enraged && en.hp > 0 && en.hp <= en.maxHp * 0.5) {
    en.enraged = true;
    en.phase = 2;
    en.phaseInvuln = 0.7;
    en.speed *= 1.18;
    _playSfx(game, 'boss', 'gong');
    _shake(game, run, 9);
    _flash(game, run, '#f43f5e', 0.25);
    _spawnBurst(game, run, en.x, en.y, run.theme.accent, 28, 210);
    _spawnFloat(run, en.x, en.y - 46, `[狂暴] ${en.name}·二阶段狂暴！`, '#f43f5e', true);
    // 环形弹幕 + 召唤 2 名随从
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      run.projectiles.push({
        friendly: false, x: en.x, y: en.y,
        vx: Math.cos(a) * 210, vy: Math.sin(a) * 210,
        r: 6, dmg: en.dmg, color: run.theme.accent, life: 2.8,
      });
    }
    run.enemies.push(
      _makeEnemy(run, stats, 'skirmisher', Math.max(120, en.x - 130), Math.min(ARENA_H - 140, en.y + 70)),
      _makeEnemy(run, stats, 'ranger', Math.min(ARENA_W - 120, en.x + 130), Math.min(ARENA_H - 140, en.y + 70)),
    );
  }

  // 死亡处理（走统一结算函数）
  if (en.hp <= 0) {
    _handleEnemyDeath(game, run, stats, en);
  }
  return dmg;
}

function _handleEnemyDeath(game, run, stats, en) {
  if (!en || en._dead) return;
  en._dead = true;
  run.kills += 1;
  const bestiaryMap = { shield: 'shield_sentinel', priest: 'qi_leech_priest', volatile: 'volatile_golem', splitter: 'shadow_splitter' };
  if (bestiaryMap[en.kind]) {
    game.bestiaryKills = game.bestiaryKills || {};
    const bk = bestiaryMap[en.kind];
    game.bestiaryKills[bk] = (game.bestiaryKills[bk] || 0) + 1;
  }
  _spawnBurst(game, run, en.x, en.y, en.color || run.theme.accent, en.isBoss ? 36 : 14, en.isBoss ? 220 : 140);
  // 疾风连斩击杀加速
  if (stats?.affixIds?.has('swift_wind')) run.killSpeedTimer = 2.0;
  // 裂影魔魅死亡分裂为 2 只影魅子体
  if (en.canSplit && !en.isChild) {
    run.enemies.push(
      _makeEnemy(run, stats, 'shadowling', en.x - 18, en.y + 8),
      _makeEnemy(run, stats, 'shadowling', en.x + 18, en.y - 8),
    );
    _spawnFloat(run, en.x, en.y - 16, '[分裂] 影魅分裂！', '#e879f9');
  }
  // 赤煞爆傀低血/死亡引爆
  if (en.isVolatile) {
    _explodeVolatile(game, run, en);
  }
}

function _explodeVolatile(game, run, en) {
  if (en._exploded) return;
  en._exploded = true;
  _playSfx(game, 'combo_detonate', 'hit');
  _shake(game, run, 5);
  _spawnBurst(game, run, en.x, en.y, '#fb923c', 20, 180);
  run.waves.push({ x: en.x, y: en.y, r: 10, maxR: 88, color: '#fb923c', life: 0.28, maxLife: 0.28 });
  if (Math.hypot(run.px - en.x, run.py - en.y) <= 88) {
    _damagePlayer(game, run, Math.round(en.dmg * 1.25));
  }
}

function _damagePlayer(game, run, rawDmg) {
  if (!run || run.invuln > 0 || run.settled || run.downed) return;
  if (game._devGodMode) {
    _spawnFloat(run, run.px, run.py - 26, '[盾] 无敌', '#fde047');
    return;
  }
  const stats = _resolvePlayerStats(game, run);
  let dmg = Math.max(4, rawDmg - Math.round(stats.def * 0.45));
  if (stats.affixIds.has('star_blessing')) dmg = Math.max(3, Math.round(dmg * 0.82));

  if (run.shield > 0) {
    const ab = Math.min(run.shield, dmg);
    run.shield -= ab;
    dmg -= ab;
    if (ab > 0) _spawnFloat(run, run.px, run.py - 28, `[盾]-${ab}`, '#7dd3fc');
  }
  if (dmg > 0) {
    run.hp = Math.max(0, run.hp - dmg);
    run.invuln = 0.48;
    run.hitFlash = 0.20;
    if (game?.player) {
      try { CombatAnim.triggerHurt(game.player, { profileId: 'standard_flinch', angle: run.facing + Math.PI }); } catch (_) {}
    }
    _playSfx(game, 'hit', 'click');
    _shake(game, run, 5);
    _flash(game, run, '#ef4444', 0.22);
    _spawnFloat(run, run.px, run.py - 24, `-${dmg}`, '#f87171', true);
  }
  if (run.hp <= 0) {
    // 联机秘境：若同秘境尚有存活队友，进入 20 秒濒死倒地态等待 [F] 救援，而非直接单人强制脱离！
    if (_isCoopRealm(game, run)) {
      const alivePeers = _getRealmRemotePeers(game, run).filter((rp) => !rp.downed && (rp.hp === undefined || rp.hp > 0));
      if (alivePeers.length > 0) {
        run.downed = true;
        run.downedTimer = 20.0;
        run.downedMaxTimer = 20.0;
        run.hp = 1;
        run.invuln = 0.6;
        run.mouseDown = false;
        if (game.player) {
          game.player.downed = true;
          game.player.downedTimer = 20.0;
          game.player.downedMaxTimer = 20.0;
        }
        _spawnFloat(run, run.px, run.py - 36, '[濒死] 倒地求救！等待队友靠近按 [F] 救援', '#fda4af', true);
        game.toast?.('[濒死] 掌门重伤倒地！20 秒内队友靠近按 [F] 即可扶起续战！', 'warn');
        _syncHud(game, run, true);
        return;
      }
    }
    extractSecretRealm(game, false, { safeExtract: false });
  }
}

function _firePlayerAttack(game, run) {
  if (run.atkCd > 0 || run.downed) return;
  const stats = _resolvePlayerStats(game, run);
  run.atkCd = stats.atkCd;
  const ang = Math.atan2(run.aimY - run.py, run.aimX - run.px);
  run.facing = ang;
  run.facingDir = CombatAnim.angleToCardinalDir(ang, run.facingDir || 'south');
  run.swingTimer = 0.16;
  run.swingAngle = ang;
  if (game?.player) {
    try {
      CombatAnim.triggerStrike(game.player, {
        angle: ang,
        profileId: stats.weaponDef.type === 'magic' ? 'spell_palm' : 'slash_combo',
        color: run.theme.accent,
      });
    } catch (_) {}
  }
  if (_isCoopRealm(game, run)) {
    _broadcastCoopAction(game, 'attack', {
      angle: Number(ang.toFixed(2)),
      weapon: game.player?.weapon || 'sword',
      layer: 'realm',
      runId: run.runId,
    });
  }
  _playSfx(game, 'sword', 'click');

  // 1) 近身扇形挥剑（手感扎实）
  const slashRange = 84;
  for (const en of run.enemies) {
    if (en.hp <= 0) continue;
    const d = Math.hypot(en.x - run.px, en.y - run.py);
    if (d <= slashRange + en.r) {
      const ea = Math.atan2(en.y - run.py, en.x - run.px);
      let diff = Math.abs(ea - ang);
      if (diff > Math.PI) diff = Math.PI * 2 - diff;
      if (diff <= 0.95) {
        _damageEnemy(game, run, stats, en, stats.baseDmg, {
          knockX: Math.cos(ea) * 14,
          knockY: Math.sin(ea) * 14,
        });
      }
    }
  }

  // 2) 顺手射出灵气剑气弹（支持远程走位风筝，消耗极少或免费灵弹）
  const bolts = stats.weaponDef.type === 'magic' ? 2 : 1;
  for (let i = 0; i < bolts; i++) {
    const spread = bolts === 1 ? 0 : (i === 0 ? -0.09 : 0.09);
    const a = ang + spread;
    run.projectiles.push({
      friendly: true,
      x: run.px + Math.cos(a) * 18,
      y: run.py + Math.sin(a) * 18,
      vx: Math.cos(a) * 490,
      vy: Math.sin(a) * 490,
      r: 6,
      dmg: Math.round(stats.baseDmg * (bolts > 1 ? 0.68 : 0.85)),
      color: run.theme.accent,
      pierce: stats.weaponDef.type === 'magic' ? 1 : 0,
      hitIds: new Set(),
      life: 0.95,
    });
  }
}

function _triggerDash(game, run) {
  if (run.dashCd > 0 || run.downed) return;
  const stats = _resolvePlayerStats(game, run);
  run.dashCd = stats.dashCdMax;
  run.dashTimer = 0.17;
  run.invuln = Math.max(run.invuln, 0.30);

  let dx = (run.keys.KeyD || run.keys.ArrowRight ? 1 : 0) - (run.keys.KeyA || run.keys.ArrowLeft ? 1 : 0);
  let dy = (run.keys.KeyS || run.keys.ArrowDown ? 1 : 0) - (run.keys.KeyW || run.keys.ArrowUp ? 1 : 0);
  if (dx === 0 && dy === 0) {
    dx = run.aimX - run.px;
    dy = run.aimY - run.py;
  }
  const len = Math.hypot(dx, dy) || 1;
  run.dashVx = (dx / len) * 620;
  run.dashVy = (dy / len) * 620;
  _playSfx(game, 'warp_jump', 'sword');
  _spawnBurst(game, run, run.px, run.py, run.theme.accent, 10, 120);

  // 御风绝影印 / 万剑归宗：冲刺留下爆裂剑影或穿透剑气
  if (stats.bless.has('wind_phantom') || stats.myriadSwords) {
    const count = stats.myriadSwords ? 5 : 3;
    const baseA = Math.atan2(dy, dx);
    for (let i = 0; i < count; i++) {
      const a = baseA + (i - (count - 1) / 2) * 0.22;
      run.projectiles.push({
        friendly: true, x: run.px, y: run.py,
        vx: Math.cos(a) * 440, vy: Math.sin(a) * 440,
        r: 7, dmg: Math.round(stats.baseDmg * 0.9),
        color: '#7dd3fc', pierce: 2, hitIds: new Set(), life: 0.8,
      });
    }
  }
}

function _triggerShockwaveQ(game, run) {
  if (run.qCd > 0 || run.downed) return;
  const stats = _resolvePlayerStats(game, run);
  const qiCost = 22;
  if (run.qi < qiCost && !game._devGodMode) {
    _spawnFloat(run, run.px, run.py - 28, '灵气不足 (需22)', '#7dd3fc');
    return;
  }
  if (!game._devGodMode) run.qi = Math.max(0, run.qi - qiCost);
  run.qCd = stats.qCdMax;

  const radius = 175;
  const dmg = Math.round(stats.baseDmg * 1.95 * stats.qDmgMult);
  _playSfx(game, 'star_slash', 'gong');
  _shake(game, run, 6);
  _flash(game, run, run.theme.accent, 0.16);
  run.waves.push({ x: run.px, y: run.py, r: 16, maxR: radius, color: run.theme.accent, life: 0.34, maxLife: 0.34 });
  _spawnBurst(game, run, run.px, run.py, run.theme.accent, 22, 220);

  // 击碎半径内敌方弹幕！
  let clearedBullets = 0;
  run.projectiles = run.projectiles.filter((pr) => {
    if (pr.friendly) return true;
    if (Math.hypot(pr.x - run.px, pr.y - run.py) <= radius) { clearedBullets++; return false; }
    return true;
  });

  // 重创半径内全体敌军（同时可引爆灼烧敌人触发雷火爆燃！）
  for (const en of run.enemies) {
    if (en.hp <= 0) continue;
    const d = Math.hypot(en.x - run.px, en.y - run.py);
    if (d <= radius + en.r) {
      const a = Math.atan2(en.y - run.py, en.x - run.px);
      _damageEnemy(game, run, stats, en, dmg, {
        ignoreShield: true,
        isLightning: true,
        knockX: Math.cos(a) * 44,
        knockY: Math.sin(a) * 44,
      });
    }
  }
  if (game?.player) {
    try {
      CombatAnim.triggerStrike(game.player, {
        angle: run.facing,
        profileId: 'heavy_slam',
        color: run.theme.accent,
      });
    } catch (_) {}
  }
  _spawnFloat(run, run.px, run.py - 38, clearedBullets > 0 ? `[剑波] 剑气冲击波（消弹×${clearedBullets}）` : '[剑波] 剑气冲击波！', run.theme.accent, true);
}

function _resolvePillarPush(x, y, r, pillars) {
  let nx = Math.max(WALL_T + r, Math.min(ARENA_W - WALL_T - r, x));
  let ny = Math.max(WALL_T + r, Math.min(ARENA_H - WALL_T - r, y));
  for (const p of pillars) {
    const dx = nx - p.x, dy = ny - p.y;
    const dist = Math.hypot(dx, dy);
    const minD = r + p.r;
    if (dist < minD && dist > 0.001) {
      nx = p.x + (dx / dist) * minD;
      ny = p.y + (dy / dist) * minD;
    }
  }
  return [nx, ny];
}

// ============================== 每帧更新 ==============================
export function updateSecretRealm(game, rawDt = 0.016) {
  if (!isSecretRealmActive(game)) return;
  const run = game.secretRealm;
  const dt = Math.min(0.05, Math.max(0.001, Number(rawDt) || 0.016));
  run._lastDt = dt;
  const isCoop = _isCoopRealm(game, run);
  const pausedByDrawer = !!run.modalMode;
  // 单人模式开启祭坛/保险囊/撤离确认弹层时冻结战斗与冷却（防暂停白嫖）；
  // 联机模式严禁冻结实时密室模拟，仅暂停本机玩家操控输入以保持全队严格同步！
  if (pausedByDrawer && !isCoop) {
    run.mouseDown = false;
    run._hudTick += dt;
    if (run._hudTick >= 0.25) { run._hudTick = 0; _syncHud(game, run, false); }
    return;
  }
  const inputBlocked = pausedByDrawer || !!run.downed;
  if (inputBlocked) run.mouseDown = false;

  run.elapsed += dt;
  const stats = _resolvePlayerStats(game, run);

  // 联机濒死倒地倒计时（外部 multiplayer.js 收到 revive_complete 清除 game.player.downed 时立即同步起身）
  if (run.downed) {
    if (game.player && !game.player.downed) {
      run.downed = false;
      run.downedTimer = 0;
      run.hp = Math.max(1, Math.round(run.maxHp * 0.5));
      run.invuln = 2.0;
      _spawnBurst(game, run, run.px, run.py, '#4ade80', 20, 150);
      _spawnFloat(run, run.px, run.py - 34, '[救援] 重返战局！', '#86efac', true);
    } else {
      run.downedTimer = Math.max(0, (run.downedTimer || 0) - dt);
      if (game.player) game.player.downedTimer = run.downedTimer;
      if (run.downedTimer <= 0) {
        run.downed = false;
        if (game.player) { game.player.downed = false; game.player.downedTimer = 0; }
        extractSecretRealm(game, false, { safeExtract: false });
        return;
      }
    }
  }

  // 同步外部 game.keys（防止焦点切换丢键）
  if (game.keys) {
    for (const k of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight']) {
      run.keys[k] = !!game.keys[k];
    }
  }

  // 无敌模式锁满血蓝盾
  if (game._devGodMode) {
    run.hp = run.maxHp;
    run.qi = run.maxQi;
    run.shield = Math.max(run.shield, 60);
    run.downed = false;
  }

  // 星辰庇佑周期护盾
  if (stats.affixIds.has('star_blessing')) {
    run.starShieldTimer = (run.starShieldTimer || 0) + dt;
    if (run.starShieldTimer >= 10) {
      run.starShieldTimer = 0;
      run.shield = Math.min(run.maxShield, run.shield + 45);
      _spawnFloat(run, run.px, run.py - 30, '[星盾] 星盾 +45', '#c084fc');
    }
  }

  // 冷却与视觉衰减
  run.atkCd = Math.max(0, run.atkCd - dt);
  run.dashCd = Math.max(0, run.dashCd - dt);
  run.qCd = Math.max(0, run.qCd - dt);
  run.invuln = Math.max(0, run.invuln - dt);
  run.hitFlash = Math.max(0, run.hitFlash - dt);
  run.swingTimer = Math.max(0, run.swingTimer - dt);
  run.killSpeedTimer = Math.max(0, (run.killSpeedTimer || 0) - dt);
  run.screenShake = Math.max(0, (run.screenShake || 0) - dt * 24);
  run.flashAlpha = Math.max(0, (run.flashAlpha || 0) - dt * 1.4);
  run.qi = Math.min(run.maxQi, run.qi + stats.qiRegen * dt);

  // 粒子 / 飘字 / 冲击波 / 雷链更新
  for (let i = run.particles.length - 1; i >= 0; i--) {
    const pt = run.particles[i];
    pt.x += pt.vx * dt; pt.y += pt.vy * dt;
    pt.vx *= 0.94; pt.vy *= 0.94;
    pt.life -= dt;
    if (pt.life <= 0) run.particles.splice(i, 1);
  }
  for (let i = run.floats.length - 1; i >= 0; i--) {
    const f = run.floats[i];
    f.y -= 28 * dt;
    f.life -= dt;
    if (f.life <= 0) run.floats.splice(i, 1);
  }
  for (let i = run.waves.length - 1; i >= 0; i--) {
    const w = run.waves[i];
    w.life -= dt;
    const t = 1 - Math.max(0, w.life / w.maxLife);
    w.r = 16 + (w.maxR - 16) * t;
    if (w.life <= 0) run.waves.splice(i, 1);
  }
  for (let i = run.bolts.length - 1; i >= 0; i--) {
    run.bolts[i].life -= dt;
    if (run.bolts[i].life <= 0) run.bolts.splice(i, 1);
  }
  for (let i = run.afterimages.length - 1; i >= 0; i--) {
    run.afterimages[i].life -= dt;
    if (run.afterimages[i].life <= 0) run.afterimages.splice(i, 1);
  }

  // 玩家移动 / 冲刺
  const prevPx = run.px;
  const prevPy = run.py;
  run._isMoving = false;
  if (!inputBlocked) {
    if (run.dashTimer > 0) {
      run.dashTimer -= dt;
      run.afterimages.push({
        x: run.px,
        y: run.py,
        dir: run.facingDir || 'south',
        wf: run._walkFrame || 0,
        life: 0.22,
        maxLife: 0.22,
      });
      const [nx, ny] = _resolvePillarPush(run.px + run.dashVx * dt, run.py + run.dashVy * dt, 14, run.pillars);
      run.px = nx; run.py = ny;
      run._isMoving = true;
    } else {
      let mx = (run.keys.KeyD || run.keys.ArrowRight ? 1 : 0) - (run.keys.KeyA || run.keys.ArrowLeft ? 1 : 0);
      let my = (run.keys.KeyS || run.keys.ArrowDown ? 1 : 0) - (run.keys.KeyW || run.keys.ArrowUp ? 1 : 0);
      if (mx !== 0 || my !== 0) {
        const len = Math.hypot(mx, my);
        const spd = stats.speed * (run.killSpeedTimer > 0 ? 1.35 : 1.0);
        const [nx, ny] = _resolvePillarPush(run.px + (mx / len) * spd * dt, run.py + (my / len) * spd * dt, 14, run.pillars);
        run.px = nx; run.py = ny;
        run._isMoving = true;
        run.walkPhase = ((run.walkPhase || 0) + dt * 4.5) % 100;
        run._walkFrame = Math.floor(run.walkPhase * 2.4) & 3;
        if (run.swingTimer <= 0) {
          run.facing = Math.atan2(my, mx);
          run.facingDir = CombatAnim.angleToCardinalDir(run.facing, run.facingDir || 'south');
        }
      } else {
        run._walkFrame = 0;
      }
    }

    if (run.mouseDown && run.atkCd <= 0) {
      _firePlayerAttack(game, run);
    }
  }
  run.pvx = (run.px - prevPx) / Math.max(0.001, dt);
  run.pvy = (run.py - prevPy) / Math.max(0.001, dt);

  // 更新本机密室坐标供 multiplayer.js 20Hz 状态上报读取（[0..920]×[0..560]）
  run.coopPlayerPos = {
    x: Math.round(run.px),
    y: Math.round(run.py),
    vx: Math.round(run.pvx),
    vy: Math.round(run.pvy),
    facing: Number((run.facing || 0).toFixed(2)),
    facingDir: run.facingDir || 'south',
    hp: Math.round(run.hp),
    maxHp: Math.round(run.maxHp),
    downed: !!run.downed,
    downedTimer: Number((run.downedTimer || 0).toFixed(2)),
    runId: run.runId,
    nodeId: run.currentNodeId || run.currentRoomId,
    layer: 'realm',
  };

  // 地面预警圈/扇形结算（Boss 与精英重击）
  for (let i = run.telegraphs.length - 1; i >= 0; i--) {
    const tg = run.telegraphs[i];
    tg.elapsed += dt;
    if (tg.elapsed >= tg.duration) {
      _playSfx(game, 'combo_detonate', 'hit');
      _shake(game, run, tg.kind === 'cone' ? 5 : 4);
      _spawnBurst(game, run, tg.x, tg.y, tg.color || '#f43f5e', 16, 150);
      run.waves.push({ x: tg.x, y: tg.y, r: 8, maxR: tg.r, color: tg.color || '#f43f5e', life: 0.24, maxLife: 0.24 });
      const dist = Math.hypot(run.px - tg.x, run.py - tg.y);
      if (tg.kind === 'circle') {
        if (dist <= tg.r + 10) _damagePlayer(game, run, tg.dmg);
      } else if (tg.kind === 'cone') {
        if (dist <= tg.r + 10) {
          const ang = Math.atan2(run.py - tg.y, run.px - tg.x);
          let diff = Math.abs(ang - tg.angle);
          if (diff > Math.PI) diff = Math.PI * 2 - diff;
          if (diff <= (tg.halfArc || 0.42)) _damagePlayer(game, run, tg.dmg);
        }
      }
      run.telegraphs.splice(i, 1);
    }
  }

  // 敌军 AI 与状态更新（联机客机平滑插值领队权威同步坐标，仅领队/单人运行 AI 与刷弹）
  const isCoopGuestSim = isCoop && !run.coop.isRunHost;
  const smoothAlpha = 1 - Math.exp(-14 * dt);
  for (let i = run.enemies.length - 1; i >= 0; i--) {
    const en = run.enemies[i];
    if (en.hp <= 0) { run.enemies.splice(i, 1); continue; }

    en.hitFlash = Math.max(0, en.hitFlash - dt);
    en.phaseInvuln = Math.max(0, (en.phaseInvuln || 0) - dt);
    en.slowTimer = Math.max(0, (en.slowTimer || 0) - dt);
    en.shredTimer = Math.max(0, (en.shredTimer || 0) - dt);

    if (isCoopGuestSim) {
      if (Number.isFinite(en._netTargetX) && Number.isFinite(en._netTargetY)) {
        en.x += (en._netTargetX - en.x) * smoothAlpha;
        en.y += (en._netTargetY - en.y) * smoothAlpha;
      }
      en.facing = Math.atan2(run.py - en.y, run.px - en.x);
      continue;
    }

    // 灼烧持续扣血
    if (en.burnTimer > 0) {
      en.burnTimer -= dt;
      en._burnAcc = (en._burnAcc || 0) + dt;
      if (en._burnAcc >= 0.6) {
        en._burnAcc = 0;
        const bDmg = Math.max(4, Math.round(stats.baseDmg * 0.25));
        en.hp -= bDmg;
        _spawnFloat(run, en.x, en.y - en.r - 6, `[灼]${bDmg}`, '#fb923c');
        if (en.hp <= 0) { _handleEnemyDeath(game, run, stats, en); run.enemies.splice(i, 1); continue; }
      }
    }

    const dx = run.px - en.x, dy = run.py - en.y;
    const dist = Math.hypot(dx, dy) || 1;
    en.facing = Math.atan2(dy, dx);
    const moveSpd = en.speed * (en.slowTimer > 0 ? 0.55 : 1.0);

    // 玄铜盾卫周期举盾
    if (en.hasShieldCycle) {
      en.shieldCycle = (en.shieldCycle + dt) % 5.0;
      en.shieldUp = en.shieldCycle > 2.8;
    }

    // 赤煞爆傀贴身/残血蓄爆
    if (en.isVolatile && (dist < 56 || en.hp < en.maxHp * 0.32)) {
      en.fusing += dt;
      if (en.fusing >= 0.75) {
        en.hp = 0;
        _handleEnemyDeath(game, run, stats, en);
        run.enemies.splice(i, 1);
        continue;
      }
    }

    // 移动逻辑
    let desiredSpd = moveSpd;
    if (en.ranged && !en.isBoss) {
      if (dist < 150) desiredSpd = -moveSpd * 0.55;
      else if (dist < en.range * 0.82) desiredSpd = 0;
    }
    if (desiredSpd !== 0) {
      const [nx, ny] = _resolvePillarPush(en.x + (dx / dist) * desiredSpd * dt, en.y + (dy / dist) * desiredSpd * dt, en.r, run.pillars);
      en.x = nx; en.y = ny;
    }

    // 攻击逻辑
    en.atkTimer -= dt;
    if (en.isBoss) {
      en.telegraphTimer -= dt;
      if (en.atkTimer <= 0) {
        en.atkTimer = en.enraged ? 1.05 : 1.45;
        const shots = en.enraged ? 7 : 5;
        const spread = en.enraged ? 0.24 : 0.20;
        for (let k = 0; k < shots; k++) {
          const a = en.facing + (k - (shots - 1) / 2) * spread;
          run.projectiles.push({
            friendly: false, x: en.x, y: en.y,
            vx: Math.cos(a) * (en.enraged ? 245 : 205),
            vy: Math.sin(a) * (en.enraged ? 245 : 205),
            r: 6, dmg: en.dmg, color: run.theme.accent, life: 2.6,
          });
        }
      }
      if (en.telegraphTimer <= 0) {
        en.telegraphTimer = en.enraged ? 2.4 : 3.2;
        en.patternIdx = (en.patternIdx + 1) % 3;
        if (en.patternIdx === 0) {
          // 追踪红圈天雷/剑阵连落
          for (let k = 0; k < (en.enraged ? 3 : 2); k++) {
            const ox = k === 0 ? 0 : (Math.random() - 0.5) * 160;
            const oy = k === 0 ? 0 : (Math.random() - 0.5) * 120;
            run.telegraphs.push({
              kind: 'circle',
              x: Math.max(90, Math.min(ARENA_W - 90, run.px + ox)),
              y: Math.max(90, Math.min(ARENA_H - 90, run.py + oy)),
              r: 66, dmg: Math.round(en.dmg * 1.35), elapsed: 0, duration: 1.05, color: '#f43f5e',
            });
          }
        } else if (en.patternIdx === 1) {
          // 扇形斩击预警
          run.telegraphs.push({
            kind: 'cone', x: en.x, y: en.y, r: 225,
            angle: en.facing, halfArc: 0.45,
            dmg: Math.round(en.dmg * 1.45), elapsed: 0, duration: 0.95, color: '#fb923c',
          });
        } else {
          // 环形扩散弹幕
          const n = en.enraged ? 16 : 10;
          for (let k = 0; k < n; k++) {
            const a = (k / n) * Math.PI * 2 + run.elapsed;
            run.projectiles.push({
              friendly: false, x: en.x, y: en.y,
              vx: Math.cos(a) * 190, vy: Math.sin(a) * 190,
              r: 6, dmg: en.dmg, color: run.theme.accent2, life: 3.0,
            });
          }
        }
      }
    } else if (en.isElite) {
      if (en.atkTimer <= 0) {
        en.atkTimer = 1.65;
        for (let k = -1; k <= 1; k++) {
          const a = en.facing + k * 0.22;
          run.projectiles.push({
            friendly: false, x: en.x, y: en.y,
            vx: Math.cos(a) * 210, vy: Math.sin(a) * 210,
            r: 6, dmg: en.dmg, color: '#fb923c', life: 2.3,
          });
        }
      }
      en.specialTimer -= dt;
      if (en.specialTimer <= 0) {
        en.specialTimer = 3.6;
        run.telegraphs.push({
          kind: 'circle', x: run.px, y: run.py, r: 58,
          dmg: Math.round(en.dmg * 1.3), elapsed: 0, duration: 1.0, color: '#fb923c',
        });
      }
    } else if (en.isPriest) {
      if (en.atkTimer <= 0 && dist <= en.range) {
        en.atkTimer = en.fireCd;
        // 吸灵并给最近友军加盾
        if (!game._devGodMode) run.qi = Math.max(0, run.qi - 8);
        const ally = run.enemies.find((o) => o !== en && o.hp > 0);
        if (ally) {
          ally.shield = Math.min(ally.maxHp * 0.4, (ally.shield || 0) + 25);
          run.bolts.push({ x1: en.x, y1: en.y, x2: ally.x, y2: ally.y, color: '#c084fc', life: 0.25 });
        }
        run.projectiles.push({
          friendly: false, x: en.x, y: en.y,
          vx: (dx / dist) * 215, vy: (dy / dist) * 215,
          r: 5, dmg: en.dmg, color: '#c084fc', life: 2.2,
        });
      }
    } else if (en.ranged) {
      if (en.atkTimer <= 0 && dist <= en.range) {
        en.atkTimer = en.fireCd;
        run.projectiles.push({
          friendly: false, x: en.x, y: en.y,
          vx: (dx / dist) * 235, vy: (dy / dist) * 235,
          r: 5, dmg: en.dmg, color: run.theme.accent2, life: 2.1,
        });
      }
    } else if (dist <= en.r + 18 && en.atkTimer <= 0) {
      en.atkTimer = 0.95;
      _damagePlayer(game, run, en.dmg);
    }
  }

  // 弹道碰撞
  for (let i = run.projectiles.length - 1; i >= 0; i--) {
    const pr = run.projectiles[i];
    pr.x += pr.vx * dt;
    pr.y += pr.vy * dt;
    pr.life -= dt;
    if (pr.life <= 0 || pr.x < WALL_T || pr.x > ARENA_W - WALL_T || pr.y < WALL_T || pr.y > ARENA_H - WALL_T) {
      run.projectiles.splice(i, 1);
      continue;
    }
    let hitPillar = false;
    for (const pl of run.pillars) {
      if (Math.hypot(pr.x - pl.x, pr.y - pl.y) <= pl.r + pr.r * 0.6) { hitPillar = true; break; }
    }
    if (hitPillar) {
      _spawnBurst(game, run, pr.x, pr.y, pr.color, 4, 70);
      run.projectiles.splice(i, 1);
      continue;
    }

    if (pr.friendly) {
      let consumed = false;
      for (const en of run.enemies) {
        if (en.hp <= 0 || pr.hitIds?.has(en.id)) continue;
        if (Math.hypot(pr.x - en.x, pr.y - en.y) <= en.r + pr.r) {
          pr.hitIds?.add(en.id);
          // 盾卫反弹正面灵弹！
          if (en.shieldUp && !stats.affixIds.has('armor_pierce')) {
            pr.friendly = false;
            pr.vx = -pr.vx * 0.85;
            pr.vy = -pr.vy * 0.85;
            pr.color = '#fde047';
            pr.dmg = Math.max(8, Math.round(en.dmg * 0.85));
            _playSfx(game, 'shield_reflect', 'click');
            _spawnFloat(run, en.x, en.y - en.r - 8, '[盾] 弹反！', '#fde047');
            break;
          }
          _damageEnemy(game, run, stats, en, pr.dmg, { knockX: pr.vx * 0.015, knockY: pr.vy * 0.015 });
          if ((pr.pierce || 0) > 0) { pr.pierce -= 1; }
          else { consumed = true; break; }
        }
      }
      if (consumed) run.projectiles.splice(i, 1);
    } else {
      if (Math.hypot(pr.x - run.px, pr.y - run.py) <= 13 + pr.r) {
        _damagePlayer(game, run, pr.dmg);
        run.projectiles.splice(i, 1);
      }
    }
  }

  // 检查战斗/精英/Boss 房间是否已全部清场（联机客机由领队 realm_sync 权威清场）
  if (!isCoopGuestSim && run.currentRoom && !run.currentRoom.cleared && ['combat', 'elite', 'boss'].includes(run.currentRoom.type)) {
    if (run.enemies.length === 0) {
      _onRoomCleared(game, run, true);
    }
  }

  // 联机秘境领队：5Hz (0.20s) 广播 realm_sync 同步当前节点、敌军状态与机关进度
  if (isCoop && run.coop.isRunHost) {
    run._coopSyncAcc = (run._coopSyncAcc || 0) + dt;
    if (run._coopSyncAcc >= 0.20) {
      run._coopSyncAcc = 0;
      _broadcastRealmSync(game, run);
    }
  }

  // 定期同步 HUD 血蓝与 Boss 条
  run._hudTick += dt;
  if (run._hudTick >= 0.12) {
    run._hudTick = 0;
    _syncHud(game, run, false);
  }
}

// ============================== 像素画布渲染引擎 ==============================
function _computeArenaView(canvas) {
  const W = canvas?.width || (typeof window !== 'undefined' ? window.innerWidth : 1280);
  const H = canvas?.height || (typeof window !== 'undefined' ? window.innerHeight : 720);
  const zoom = Math.max(0.72, Math.min(1.42, Math.min((W - 64) / ARENA_W, (H - 140) / ARENA_H)));
  const ox = Math.floor((W - ARENA_W * zoom) * 0.5);
  const oy = Math.floor((H - ARENA_H * zoom) * 0.5 + 8);
  return { W, H, zoom, ox, oy };
}

function _screenToArena(game, sx, sy) {
  const cv = game?.canvas;
  let cx = sx, cy = sy;
  if (cv && typeof cv.getBoundingClientRect === 'function') {
    const rect = cv.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      cx = sx * (cv.width / rect.width);
      cy = sy * (cv.height / rect.height);
    }
  }
  const v = _computeArenaView(cv);
  return {
    ax: (cx - v.ox) / v.zoom,
    ay: (cy - v.oy) / v.zoom,
  };
}

function _drawRadialGlow(ctx, x, y, r, rgb, alpha) {
  if (alpha <= 0.005 || r <= 1) return;
  const g = ctx.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, `rgba(${rgb},${alpha.toFixed(3)})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  ctx.fillStyle = g;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
}

function _drawPixelPortal(ctx, pt, elapsed) {
  const pulse = 0.5 + 0.5 * Math.sin(elapsed * 4.2 + pt.idx * 1.4);
  const rgb = pt.kind === 'extract' ? '250,204,21' : (pt.color === '#4ade80' ? '74,222,128' : pt.color === '#c084fc' ? '192,132,252' : pt.color === '#f43f5e' ? '244,63,94' : '56,249,215');
  _drawRadialGlow(ctx, pt.x, pt.y, pt.r + 24, rgb, 0.24 + pulse * 0.14);

  // 旋转符文外环
  ctx.save();
  ctx.translate(Math.floor(pt.x), Math.floor(pt.y));
  ctx.strokeStyle = pt.color;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, pt.r - 4 + pulse * 2, 0, Math.PI * 2);
  ctx.stroke();

  // 旋转漩涡像素点
  for (let i = 0; i < 10; i++) {
    const a = elapsed * (pt.kind === 'extract' ? -2.2 : 2.5) + (i / 10) * Math.PI * 2;
    const rad = (pt.r - 10) * (0.45 + 0.55 * ((i % 3) / 2));
    ctx.fillStyle = i % 2 === 0 ? '#ffffff' : pt.color;
    ctx.fillRect(Math.floor(Math.cos(a) * rad) - 2, Math.floor(Math.sin(a) * rad) - 2, 4, 4);
  }
  // 漩涡核心
  ctx.fillStyle = pt.kind === 'extract' ? 'rgba(254,240,138,0.88)' : 'rgba(224,251,255,0.82)';
  ctx.fillRect(-5, -5, 10, 10);
  ctx.restore();

  // 传送阵上方高清标签（同时测量主副标题宽度，绝不溢出边框）
  const bob = Math.floor(Math.sin(elapsed * 3 + pt.idx) * 2);
  ctx.textAlign = 'center';
  ctx.font = 'bold 11px Microsoft YaHei';
  const w1 = ctx.measureText(pt.label).width;
  ctx.font = '9.5px Microsoft YaHei';
  const w2 = ctx.measureText(pt.sub || '').width;
  const tw = Math.max(128, Math.ceil(Math.max(w1, w2)) + 20);
  const bx = Math.floor(pt.x - tw / 2);
  const below = pt.kind === 'extract' && pt.y > ARENA_H * 0.65;
  const by = below ? Math.floor(pt.y + pt.r + 5) : Math.floor(pt.y - pt.r - 33 + bob);
  ctx.fillStyle = 'rgba(14,10,16,0.92)';
  ctx.fillRect(bx, by, tw, 28);
  ctx.strokeStyle = pt.color;
  ctx.lineWidth = 1;
  ctx.strokeRect(bx + 0.5, by + 0.5, tw - 1, 27);
  ctx.font = 'bold 11px Microsoft YaHei';
  ctx.fillStyle = '#f8fafc';
  ctx.fillText(pt.label, Math.floor(pt.x), by + 12);
  ctx.font = '9.5px Microsoft YaHei';
  ctx.fillStyle = '#cbd5e1';
  ctx.fillText(pt.sub || '', Math.floor(pt.x), by + 23);
}

export function renderSecretRealm(ctx, canvas, game) {
  if (!ctx || !isSecretRealmActive(game)) return;
  const run = game.secretRealm;
  const cv = canvas || ctx.canvas;
  if (cv && cv.id === 'gameCanvas' && typeof window !== 'undefined') {
    const ww = window.innerWidth || cv.width;
    const wh = window.innerHeight || cv.height;
    if (cv.width !== ww || cv.height !== wh) { cv.width = ww; cv.height = wh; }
  }
  const view = _computeArenaView(cv);
  const { W, H, zoom, ox, oy } = view;
  const theme = run.theme;
  const bank = _buildThemeSprites(theme);
  const t = run.elapsed;
  const lowFx = !!game?.a11y?.lowFx;

  ctx.save();
  ctx.imageSmoothingEnabled = false;

  // 1) 秘境幽玄外部深渊背景 + 漂浮星尘
  ctx.fillStyle = theme.bgDark;
  ctx.fillRect(0, 0, W, H);
  if (!lowFx) {
    for (let i = 0; i < 36; i++) {
      const sx = ((i * 197 + Math.sin(t * 0.25 + i) * 18) % W + W) % W;
      const sy = ((i * 113 - t * (8 + (i % 4) * 4)) % H + H) % H;
      const a = 0.22 + 0.35 * Math.sin(t * 2.2 + i);
      ctx.fillStyle = `rgba(${theme.accentRgb},${a.toFixed(2)})`;
      ctx.fillRect(Math.floor(sx), Math.floor(sy), 2, 2);
    }
  }

  // 进入逻辑密室坐标系（叠加防眩晕震屏）
  const sh = game?.a11y?.noScreenShake ? 0 : (run.screenShake || 0);
  const shX = sh > 0.2 ? Math.round((Math.random() - 0.5) * sh * 2) : 0;
  const shY = sh > 0.2 ? Math.round((Math.random() - 0.5) * sh * 2) : 0;

  ctx.save();
  ctx.translate(ox + shX, oy + shY);
  ctx.scale(zoom, zoom);

  // 2) 地砖与外围符文城墙
  const TILE = 40;
  for (let y = WALL_T; y < ARENA_H - WALL_T; y += TILE) {
    for (let x = WALL_T; x < ARENA_W - WALL_T; x += TILE) {
      const ix = Math.floor(x / TILE), iy = Math.floor(y / TILE);
      ctx.fillStyle = (ix + iy) % 2 === 0 ? theme.floorA : theme.floorB;
      ctx.fillRect(x, y, Math.min(TILE, ARENA_W - WALL_T - x), Math.min(TILE, ARENA_H - WALL_T - y));
      ctx.strokeStyle = theme.floorLine;
      ctx.lineWidth = 1;
      ctx.strokeRect(x + 0.5, y + 0.5, TILE - 1, TILE - 1);
    }
  }

  // 中央主题太极/阵法地纹
  ctx.save();
  ctx.translate(ARENA_W / 2, ARENA_H / 2);
  ctx.strokeStyle = `rgba(${theme.accentRgb},0.16)`;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 128, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, 82, 0, Math.PI * 2);
  ctx.stroke();
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + t * 0.08;
    ctx.fillStyle = `rgba(${theme.accentRgb},0.22)`;
    ctx.fillRect(Math.floor(Math.cos(a) * 105) - 3, Math.floor(Math.sin(a) * 105) - 3, 6, 6);
  }
  ctx.restore();

  // 密室四壁（厚重国风立体像素墙体）
  ctx.fillStyle = theme.wallFront;
  ctx.fillRect(0, 0, ARENA_W, WALL_T);
  ctx.fillRect(0, ARENA_H - WALL_T, ARENA_W, WALL_T);
  ctx.fillRect(0, 0, WALL_T, ARENA_H);
  ctx.fillRect(ARENA_W - WALL_T, 0, WALL_T, ARENA_H);
  ctx.fillStyle = theme.wallTop;
  ctx.fillRect(0, 0, ARENA_W, 18);
  ctx.fillRect(0, ARENA_H - WALL_T, ARENA_W, 12);
  ctx.fillRect(0, 0, 14, ARENA_H);
  ctx.fillRect(ARENA_W - 14, 0, 14, ARENA_H);
  ctx.strokeStyle = theme.wallTrim;
  ctx.lineWidth = 2;
  ctx.strokeRect(WALL_T - 1, WALL_T - 1, ARENA_W - WALL_T * 2 + 2, ARENA_H - WALL_T * 2 + 2);

  // 四角燃烧灵灯火盆
  const corners = [[WALL_T + 14, WALL_T + 14], [ARENA_W - WALL_T - 14, WALL_T + 14], [WALL_T + 14, ARENA_H - WALL_T - 14], [ARENA_W - WALL_T - 14, ARENA_H - WALL_T - 14]];
  for (const [cx, cy] of corners) {
    const fl = 0.78 + 0.22 * Math.sin(t * 7 + cx);
    _drawRadialGlow(ctx, cx, cy, 42, theme.accentRgb, 0.22 * fl);
    ctx.fillStyle = '#1e1b18';
    ctx.fillRect(cx - 6, cy - 4, 12, 8);
    ctx.fillStyle = theme.accent;
    ctx.fillRect(cx - 3, cy - 8, 6, 6);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(cx - 1, cy - 6, 2, 2);
  }

  // 3) 地面危险预警圈/扇形（Boss 与精英招式清晰可读）
  for (const tg of run.telegraphs) {
    const pct = Math.min(1, tg.elapsed / Math.max(0.05, tg.duration));
    const col = tg.color || '#f43f5e';
    ctx.save();
    if (tg.kind === 'circle') {
      ctx.fillStyle = col === '#fb923c' ? `rgba(251,146,60,${(0.14 + pct * 0.24).toFixed(2)})` : `rgba(244,63,94,${(0.14 + pct * 0.26).toFixed(2)})`;
      ctx.beginPath(); ctx.arc(tg.x, tg.y, tg.r, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = col; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(tg.x, tg.y, tg.r, 0, Math.PI * 2); ctx.stroke();
      ctx.strokeStyle = '#fef08a'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(tg.x, tg.y, Math.max(4, tg.r * pct), 0, Math.PI * 2); ctx.stroke();
    } else if (tg.kind === 'cone') {
      ctx.fillStyle = `rgba(251,146,60,${(0.16 + pct * 0.26).toFixed(2)})`;
      ctx.beginPath();
      ctx.moveTo(tg.x, tg.y);
      ctx.arc(tg.x, tg.y, tg.r, tg.angle - tg.halfArc, tg.angle + tg.halfArc);
      ctx.closePath();
      ctx.fill();
      ctx.strokeStyle = '#fef08a'; ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.restore();
  }

  // 4) 灵泉 / 祭坛 / 秘宝箱 / 五行机关柱 / 传送阵
  if (run.spring) {
    const sp = run.spring;
    const pulse = 0.5 + 0.5 * Math.sin(t * 2.8);
    _drawRadialGlow(ctx, sp.x, sp.y, 76, '74,222,128', sp.used ? 0.12 : 0.28 + pulse * 0.12);
    ctx.fillStyle = '#0f3f3a';
    ctx.beginPath(); ctx.ellipse(sp.x, sp.y, 50, 32, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = sp.used ? '#1d6b62' : '#2dd4bf';
    ctx.beginPath(); ctx.ellipse(sp.x, sp.y, 42, 24, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#a7f3d0'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(sp.x, sp.y, 16 + ((t * 16) % 24), 9 + ((t * 9) % 13), 0, 0, Math.PI * 2); ctx.stroke();
    if (!sp.used) {
      ctx.font = 'bold 11px Microsoft YaHei'; ctx.textAlign = 'center';
      ctx.fillStyle = '#86efac';
      ctx.fillText('[F] 沐浴灵泉（回满血蓝 + 65护盾）', sp.x, sp.y - 38);
    }
  }

  // 五行相生符文机关柱 + 点亮连线
  if (run.puzzlePillars.length) {
    // 绘制已按顺序点亮的符柱能量连线
    const litOrdered = run.puzzlePillars.filter((p) => p.lit).sort((a, b) => a.order - b.order);
    if (litOrdered.length >= 2) {
      ctx.save();
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(litOrdered[0].x, litOrdered[0].y);
      for (let i = 1; i < litOrdered.length; i++) ctx.lineTo(litOrdered[i].x, litOrdered[i].y);
      ctx.stroke();
      ctx.restore();
    }
    for (const pl of run.puzzlePillars) {
      const near = Math.hypot(run.px - pl.x, run.py - pl.y) < 76;
      if (pl.lit) _drawRadialGlow(ctx, pl.x, pl.y, 44, pl.glow, 0.36);
      else if (near) _drawRadialGlow(ctx, pl.x, pl.y, 32, pl.glow, 0.22);

      // 符文石柱底座
      ctx.fillStyle = pl.lit ? '#2a2216' : '#1b1d26';
      ctx.fillRect(pl.x - 16, pl.y - 22, 32, 38);
      ctx.strokeStyle = pl.lit ? pl.color : (near ? '#fde68a' : '#64748b');
      ctx.lineWidth = 2;
      ctx.strokeRect(pl.x - 16, pl.y - 22, 32, 38);
      // 醒目中文五行符字
      ctx.font = 'bold 18px Microsoft YaHei';
      ctx.textAlign = 'center';
      ctx.fillStyle = pl.lit ? '#ffffff' : pl.color;
      ctx.fillText(pl.char, pl.x, pl.y + 4);
      ctx.font = 'bold 9px Microsoft YaHei';
      ctx.fillStyle = pl.lit ? '#86efac' : '#cbd5e1';
      ctx.fillText(pl.lit ? `✓ 第${pl.order + 1}位` : (near ? '[F]/点击' : pl.name), pl.x, pl.y - 27);
    }
  }

  if (run.chest && bank) {
    const ch = run.chest;
    if (!ch.opened) _drawRadialGlow(ctx, ch.x, ch.y, 48, ch.locked ? '56,249,215' : '250,204,21', 0.28);
    const spr = ch.opened ? bank.chest_open : bank.chest_closed;
    if (spr) ctx.drawImage(spr, Math.floor(ch.x - 28), Math.floor(ch.y - 24), 56, 48);
    if (!ch.opened) {
      ctx.font = 'bold 11px Microsoft YaHei'; ctx.textAlign = 'center';
      ctx.fillStyle = ch.locked ? '#7dd3fc' : '#fde047';
      ctx.fillText(ch.locked ? '[锁] 符印封印宝箱（先破五行阵）' : '[F]/点击 开启金玉秘宝箱', ch.x, ch.y - 30);
    }
  }

  if (run.altar && bank) {
    const al = run.altar;
    if (!al.used) _drawRadialGlow(ctx, al.x, al.y, 64, '192,132,252', 0.30 + 0.10 * Math.sin(t * 3.5));
    if (bank.altar) ctx.drawImage(bank.altar, Math.floor(al.x - 36), Math.floor(al.y - 36), 72, 72);
    if (!al.used) {
      ctx.font = 'bold 11px Microsoft YaHei'; ctx.textAlign = 'center';
      ctx.fillStyle = '#e879f9';
      ctx.fillText('[F]/点击 启祭太古血灵祭坛', al.x, al.y - 40);
    }
  }

  for (const pt of run.portals) _drawPixelPortal(ctx, pt, t);

  // 5) 装饰石柱
  for (const p of run.pillars) {
    if (bank?.pillar) {
      ctx.drawImage(bank.pillar, Math.floor(p.x - 24), Math.floor(p.y - 44), 48, 72);
    }
  }

  // 6) 冲刺残影 & 掌门本体（真四向 64×80 Q 版小人 32×40 + CombatAnim 骨骼动作，四向精灵严禁 ctx.scale(-1, 1) 镜像！）
  const renderDt = Math.min(0.05, Math.max(0.001, run._lastDt || 0.016));
  const localEnt = game?.player || {};
  const pRig = CombatAnim.stepAndSampleRig(localEnt, renderDt, t);
  const pDir = (pRig.active && pRig.facingDir)
    ? pRig.facingDir
    : (run.facingDir || CombatAnim.angleToCardinalDir(run.facing, 'south'));
  const pWf = run._isMoving ? (Math.floor((run.walkPhase || 0) * 2.4) & 3) : 0;
  const charPlayerSpr = CharAppearance.getCharacterMapSprite(localEnt, pWf, { isPlayer: true, dir: pDir });
  const is4DirPlayer = Boolean(charPlayerSpr);
  const playerSpr = charPlayerSpr || game?.sprites?.units?.player || bank?.playerFallback;
  const pDrawW = is4DirPlayer ? (charPlayerSpr.drawW || 32) : 32;
  const pDrawH = is4DirPlayer ? (charPlayerSpr.drawH || 40) : 42;

  for (const af of run.afterimages) {
    const afDir = af.dir || pDir;
    const afWf = Number.isInteger(af.wf) ? (af.wf & 3) : 0;
    const afSpr = CharAppearance.getCharacterMapSprite(localEnt, afWf, { isPlayer: true, dir: afDir }) || playerSpr;
    const afW = afSpr?.drawW || pDrawW;
    const afH = afSpr?.drawH || pDrawH;
    ctx.save();
    ctx.globalAlpha = Math.max(0, (af.life / af.maxLife) * 0.48);
    if (afSpr) ctx.drawImage(afSpr, Math.floor(af.x - afW * 0.5), Math.floor(af.y + 12 - afH), afW, afH);
    ctx.restore();
  }

  // 6.5) 联机同秘境队友渲染（四向 64×80 Q 版自定义外貌 + CombatAnim + 专属仙袍光环 + 短名 + 濒死 [F] 救援信标）
  const realmPeers = _isCoopRealm(game, run) ? _getRealmRemotePeers(game, run) : [];
  for (const rp of realmPeers) {
    const rx = Number.isFinite(Number(rp.x)) ? Math.max(WALL_T, Math.min(ARENA_W - WALL_T, Number(rp.x))) : ARENA_W / 2;
    const ry = Number.isFinite(Number(rp.y)) ? Math.max(WALL_T, Math.min(ARENA_H - WALL_T, Number(rp.y))) : ARENA_H - WALL_T - 90;
    const auraCol = rp._auraCol || rp.color || '#38f9d7';
    if (rp.appearance && !Number.isInteger(rp.appearance.hairIdx)) {
      try { rp.appearance = CharAppearance.normalizeAppearance(rp.appearance); } catch (_) {}
    }
    const rRig = CombatAnim.stepAndSampleRig(rp, renderDt, t);
    const rFacing = Number.isFinite(Number(rp.facing)) ? Number(rp.facing) : 0;
    const rDir = (rRig.active && rRig.facingDir)
      ? rRig.facingDir
      : (rp.facingDir || CombatAnim.angleToCardinalDir(rFacing, rp._realmDir || 'south'));
    rp._realmDir = rDir;
    const rMoving = Math.hypot(rp.vx || 0, rp.vy || 0) > 8;
    const rWf = rMoving ? (Math.floor((rp.walkPhase || 0) * 1.1) & 3) : 0;
    const rCharSpr = CharAppearance.getCharacterMapSprite(rp, rWf, { isPlayer: true, dir: rDir });
    const rIs4Dir = Boolean(rCharSpr);
    const rSpr = rCharSpr || bank?.playerFallback;
    const rw = rIs4Dir ? (rCharSpr.drawW || 32) : 32;
    const rh = rIs4Dir ? (rCharSpr.drawH || 40) : 42;
    const rDrawX = rx + (rRig.offsetX || 0);
    const rDrawY = ry + (rRig.offsetY || 0);

    // 队友阴影与仙袍光环
    ctx.fillStyle = 'rgba(0,0,0,0.38)';
    ctx.fillRect(Math.floor(rx - 12), Math.floor(ry + 10), 24, 5);
    ctx.save();
    ctx.strokeStyle = auraCol;
    ctx.globalAlpha = 0.6 + 0.25 * Math.sin(t * 3.6 + rx * 0.04);
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.ellipse(Math.floor(rx), Math.floor(ry + 10), 14, 5.5, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();

    ctx.save();
    if (rp.downed) {
      ctx.translate(Math.floor(rDrawX), Math.floor(rDrawY + 10));
      ctx.rotate(1.05);
      ctx.globalAlpha = 0.85;
      if (rSpr) ctx.drawImage(rSpr, Math.floor(-rw * 0.5), Math.floor(-rh * 0.88), rw, rh);
    } else {
      ctx.translate(Math.floor(rDrawX), Math.floor(rDrawY + 12));
      if (Math.abs(rRig.rotation || 0) > 0.002) ctx.rotate(rRig.rotation);
      const rsx = (rIs4Dir ? 1 : (Math.cos(rFacing) < 0 ? -1 : 1)) * (rRig.active ? (rRig.scaleX || 1) : 1);
      const rsy = rRig.active ? (rRig.scaleY || 1) : 1;
      ctx.scale(rsx, rsy);
      if (rSpr) ctx.drawImage(rSpr, Math.floor(-rw * 0.5), -rh, rw, rh);
    }
    ctx.restore();

    if (!rp.downed && rRig.vfxList && rRig.vfxList.length > 0) {
      CombatAnim.drawRigVfxOverlay(ctx, rDrawX, rDrawY - 8, rRig, 1.0);
    }

    // 队友血条与昵称短签
    if (!rp.downed && Number(rp.maxHp) > 0 && Number(rp.hp) < Number(rp.maxHp)) {
      const hpRatio = Math.max(0, Math.min(1, Number(rp.hp) / Number(rp.maxHp)));
      ctx.fillStyle = 'rgba(0,0,0,0.75)';
      ctx.fillRect(Math.floor(rx - 14), Math.floor(ry - 36), 28, 4);
      ctx.fillStyle = auraCol;
      ctx.fillRect(Math.floor(rx - 13), Math.floor(ry - 35), Math.round(26 * hpRatio), 2);
    }
    ctx.font = 'bold 10px Microsoft YaHei';
    ctx.textAlign = 'center';
    const rTag = String(rp.nickname || rp.name || '仙友').slice(0, 8);
    ctx.fillStyle = 'rgba(0,0,0,0.82)';
    ctx.fillText(rTag, Math.floor(rx) + 1, Math.floor(ry - 39));
    ctx.fillStyle = auraCol;
    ctx.fillText(rTag, Math.floor(rx), Math.floor(ry - 40));

    // 队友快捷聊天气泡
    if (rp.chatBubble?.text) {
      const msgTxt = String(rp.chatBubble.text).slice(0, 24);
      ctx.font = 'bold 10px Microsoft YaHei';
      const cw = Math.max(48, Math.ceil(ctx.measureText(msgTxt).width) + 14);
      ctx.fillStyle = 'rgba(10,14,22,0.88)';
      ctx.fillRect(Math.floor(rx - cw / 2), Math.floor(ry - 62), cw, 18);
      ctx.strokeStyle = auraCol;
      ctx.lineWidth = 1;
      ctx.strokeRect(Math.floor(rx - cw / 2) + 0.5, Math.floor(ry - 62) + 0.5, cw - 1, 17);
      ctx.fillStyle = '#f8fafc';
      ctx.fillText(msgTxt, Math.floor(rx), Math.floor(ry - 49));
    }

    // 队友濒死倒地求救信标与 [F] 救援提示
    if (rp.downed) {
      const pulse = 0.5 + 0.5 * Math.sin(t * 6);
      const near = Math.hypot(run.px - rx, run.py - ry) <= 88;
      ctx.save();
      ctx.strokeStyle = near ? '#4ade80' : '#f43f5e';
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(Math.floor(rx), Math.floor(ry), 22 + pulse * 5, 0, Math.PI * 2);
      ctx.stroke();
      ctx.font = 'bold 11px Microsoft YaHei';
      ctx.textAlign = 'center';
      const remSec = Math.ceil(Math.max(0, Number(rp.downedTimer || 20)));
      const promptTxt = near ? `[F] 立即救援 (${remSec}s)` : `[濒死求救] ${remSec}s`;
      ctx.fillStyle = 'rgba(0,0,0,0.85)';
      ctx.fillText(promptTxt, Math.floor(rx) + 1, Math.floor(ry - 26));
      ctx.fillStyle = near ? '#86efac' : '#fda4af';
      ctx.fillText(promptTxt, Math.floor(rx), Math.floor(ry - 27));
      ctx.restore();
    }
  }

  // 掌门阴影 + 护盾光环 + 真四向 64×80 本体（绝不对四向精灵执行 ctx.scale(-1, 1)！）
  const pDrawX = run.px + (pRig.offsetX || 0);
  const pDrawY = run.py + (pRig.offsetY || 0);
  ctx.fillStyle = 'rgba(0,0,0,0.38)';
  ctx.fillRect(Math.floor(run.px - 12), Math.floor(run.py + 10), 24, 5);
  if (_isCoopRealm(game, run)) {
    const selfCol = game.multiplayer?.color || theme.accent;
    ctx.save();
    ctx.strokeStyle = selfCol;
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.ellipse(Math.floor(run.px), Math.floor(run.py + 10), 14, 5.5, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }
  if (run.shield > 0 && !run.downed) {
    ctx.strokeStyle = 'rgba(125,211,252,0.85)';
    ctx.lineWidth = 2;
    ctx.beginPath(); ctx.arc(run.px, run.py - 4, 22, 0, Math.PI * 2); ctx.stroke();
  }
  ctx.save();
  if (run.invuln > 0 && !run.downed && Math.floor(t * 20) % 2 === 0) ctx.globalAlpha = 0.55;
  if (playerSpr) {
    if (run.downed) {
      ctx.translate(Math.floor(pDrawX), Math.floor(pDrawY + 10));
      ctx.rotate(1.05);
      ctx.globalAlpha = 0.85;
      ctx.drawImage(playerSpr, Math.floor(-pDrawW * 0.5), Math.floor(-pDrawH * 0.88), pDrawW, pDrawH);
    } else {
      ctx.translate(Math.floor(pDrawX), Math.floor(pDrawY + 12));
      if (Math.abs(pRig.rotation || 0) > 0.002) ctx.rotate(pRig.rotation);
      const sx = (is4DirPlayer ? 1 : (Math.cos(run.facing) < 0 ? -1 : 1)) * (pRig.active ? (pRig.scaleX || 1) : 1);
      const sy = pRig.active ? (pRig.scaleY || 1) : 1;
      ctx.scale(sx, sy);
      ctx.drawImage(playerSpr, Math.floor(-pDrawW * 0.5), -pDrawH, pDrawW, pDrawH);
    }
  }
  ctx.restore();

  if (!run.downed && pRig.vfxList && pRig.vfxList.length > 0) {
    CombatAnim.drawRigVfxOverlay(ctx, pDrawX, pDrawY - 8, pRig, 1.05);
  }

  // 本机联机濒死倒地求救光环与倒计时
  if (run.downed) {
    const pulse = 0.5 + 0.5 * Math.sin(t * 6);
    ctx.save();
    ctx.strokeStyle = '#f43f5e';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(Math.floor(run.px), Math.floor(run.py), 24 + pulse * 6, 0, Math.PI * 2);
    ctx.stroke();
    ctx.font = 'bold 11px Microsoft YaHei';
    ctx.textAlign = 'center';
    const dTxt = `[濒死倒地] 等待队友按 [F] 救援 (${Math.ceil(run.downedTimer || 0)}s)`;
    ctx.fillStyle = 'rgba(0,0,0,0.85)';
    ctx.fillText(dTxt, Math.floor(run.px) + 1, Math.floor(run.py - 28));
    ctx.fillStyle = '#fda4af';
    ctx.fillText(dTxt, Math.floor(run.px), Math.floor(run.py - 29));
    ctx.restore();
  }

  // 联机状态下显示本机头顶短名签
  if (_isCoopRealm(game, run) && !run.downed) {
    ctx.font = 'bold 10px Microsoft YaHei';
    ctx.textAlign = 'center';
    const myTag = String(game.multiplayer?.nickname || game.player?.name || '掌门').slice(0, 8);
    ctx.fillStyle = 'rgba(0,0,0,0.8)';
    ctx.fillText(myTag, Math.floor(run.px) + 1, Math.floor(run.py - 38));
    ctx.fillStyle = '#fde68a';
    ctx.fillText(myTag, Math.floor(run.px), Math.floor(run.py - 39));
  }

  // 挥剑青光弧线
  if (run.swingTimer > 0) {
    const a = run.swingTimer / 0.16;
    ctx.save();
    ctx.strokeStyle = theme.accent;
    ctx.globalAlpha = a * 0.85;
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(run.px, run.py - 2, 54, run.swingAngle - 0.85, run.swingAngle + 0.85);
    ctx.stroke();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(run.px, run.py - 2, 56, run.swingAngle - 0.72, run.swingAngle + 0.72);
    ctx.stroke();
    ctx.restore();
  }

  // 7) 秘境敌军与 Boss 渲染
  for (const en of run.enemies) {
    if (en.hp <= 0) continue;
    const sz = en.isBoss ? 96 : (en.isElite ? 52 : (en.isChild ? 26 : 38));
    ctx.fillStyle = 'rgba(0,0,0,0.42)';
    ctx.fillRect(Math.floor(en.x - sz * 0.34), Math.floor(en.y + sz * 0.25), Math.floor(sz * 0.68), 6);

    if (en.isBoss) {
      _drawRadialGlow(ctx, en.x, en.y, 72, en.enraged ? '244,63,94' : theme.accentRgb, 0.28 + 0.12 * Math.sin(t * 4));
      // Boss 环绕飞剑/光轮
      const orbitN = en.enraged ? 6 : 4;
      for (let k = 0; k < orbitN; k++) {
        const a = t * (en.enraged ? 3.2 : 1.8) + (k / orbitN) * Math.PI * 2;
        ctx.fillStyle = en.enraged ? '#f43f5e' : theme.accent;
        ctx.fillRect(Math.floor(en.x + Math.cos(a) * 52) - 3, Math.floor(en.y + Math.sin(a) * 32) - 3, 6, 6);
      }
    }
    if (en.isVolatile && en.fusing > 0) {
      ctx.strokeStyle = '#f97316';
      ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(en.x, en.y, 24 + en.fusing * 50, 0, Math.PI * 2); ctx.stroke();
    }

    const unitKeyMap = { shield: 'shield_sentinel', priest: 'qi_leech_priest', volatile: 'volatile_golem', splitter: 'shadow_splitter', shadowling: 'shadow_splitter' };
    const extSpr = unitKeyMap[en.kind] ? game?.sprites?.units?.[unitKeyMap[en.kind]] : null;
    const spr = extSpr || bank?.[en.sprite] || bank?.mob_skirmisher;
    ctx.save();
    if (en.hitFlash > 0) ctx.filter = 'brightness(2.4)';
    if (spr) ctx.drawImage(spr, Math.floor(en.x - sz / 2), Math.floor(en.y - sz / 2), sz, sz);
    ctx.restore();

    // 盾卫举盾金光壁
    if (en.shieldUp) {
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(en.x, en.y, en.r + 7, en.facing - 1.1, en.facing + 1.1); ctx.stroke();
    }

    // 元素状态小图标 + 血条
    const bw = en.isBoss ? 72 : (en.isElite ? 44 : 28);
    const by = Math.floor(en.y - sz / 2 - 9);
    ctx.fillStyle = 'rgba(0,0,0,0.75)';
    ctx.fillRect(Math.floor(en.x - bw / 2), by, bw, 5);
    ctx.fillStyle = en.isBoss ? '#f43f5e' : (en.isElite ? '#fb923c' : '#ef4444');
    ctx.fillRect(Math.floor(en.x - bw / 2) + 1, by + 1, Math.max(0, Math.round((bw - 2) * (en.hp / Math.max(1, en.maxHp)))), 3);
    if (en.shield > 0) {
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(Math.floor(en.x - bw / 2) + 1, by - 2, Math.max(0, Math.round((bw - 2) * Math.min(1, en.shield / Math.max(1, en.maxHp * 0.4)))), 2);
    }
    const tags = [];
    if (en.burnTimer > 0) tags.push('[灼]');
    if (en.slowTimer > 0) tags.push('[冻]');
    if (en.shredTimer > 0) tags.push('[破]');
    if (tags.length) {
      ctx.font = 'bold 9.5px Microsoft YaHei'; ctx.textAlign = 'center';
      ctx.fillStyle = '#fde68a';
      ctx.fillText(tags.join(''), en.x, by - 4);
    }
  }

  // 8) 冲击波 / 雷链 / 弹道 / 粒子 / 飘字
  for (const w of run.waves) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, w.life / w.maxLife);
    ctx.strokeStyle = w.color;
    ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(w.x, w.y, w.r, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }
  for (const b of run.bolts) {
    ctx.save();
    ctx.strokeStyle = b.color;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(b.x1, b.y1);
    ctx.lineTo((b.x1 + b.x2) / 2 + (Math.random() - 0.5) * 14, (b.y1 + b.y2) / 2 + (Math.random() - 0.5) * 14);
    ctx.lineTo(b.x2, b.y2);
    ctx.stroke();
    ctx.restore();
  }
  for (const pr of run.projectiles) {
    ctx.fillStyle = pr.color;
    ctx.fillRect(Math.floor(pr.x - pr.r), Math.floor(pr.y - pr.r), pr.r * 2, pr.r * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(Math.floor(pr.x - pr.r * 0.45), Math.floor(pr.y - pr.r * 0.45), Math.max(2, Math.floor(pr.r * 0.9)), Math.max(2, Math.floor(pr.r * 0.9)));
  }
  for (const pt of run.particles) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
    ctx.fillStyle = pt.color;
    ctx.fillRect(Math.floor(pt.x), Math.floor(pt.y), pt.size, pt.size);
    ctx.restore();
  }
  for (const f of run.floats) {
    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, f.life / (f.maxLife * 0.5)));
    ctx.font = f.big ? 'bold 13px Microsoft YaHei' : 'bold 11px Microsoft YaHei';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(0,0,0,0.85)';
    ctx.fillText(f.text, Math.floor(f.x) + 1, Math.floor(f.y) + 1);
    ctx.fillStyle = f.color;
    ctx.fillText(f.text, Math.floor(f.x), Math.floor(f.y));
    ctx.restore();
  }

  // 像素准星
  if (Number.isFinite(run.aimX) && Number.isFinite(run.aimY)) {
    const ax = Math.floor(run.aimX), ay = Math.floor(run.aimY);
    ctx.fillStyle = theme.accent;
    ctx.fillRect(ax - 7, ay - 1, 5, 2); ctx.fillRect(ax + 3, ay - 1, 5, 2);
    ctx.fillRect(ax - 1, ay - 7, 2, 5); ctx.fillRect(ax - 1, ay + 3, 2, 5);
  }

  ctx.restore();

  // 全屏瞬闪（尊重 reducedFlash 无障碍开关）
  if (run.flashAlpha > 0.01) {
    ctx.fillStyle = run.flashColor || '#ffffff';
    ctx.globalAlpha = Math.min(0.45, run.flashAlpha);
    ctx.fillRect(0, 0, W, H);
  }
  ctx.restore();
}

// ============================== 独立国风幽玄 HUD (#realmHud) ==============================
function _esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

function _ensureRealmStyle() {
  if (typeof document === 'undefined' || document.getElementById(STYLE_DOM_ID)) return;
  const st = document.createElement('style');
  st.id = STYLE_DOM_ID;
  st.textContent = `
body.${BODY_CLASS} #topLeftHud,
body.${BODY_CLASS} #topRightHud,
body.${BODY_CLASS} #vitalBars,
body.${BODY_CLASS} #colonyHudRoot,
body.${BODY_CLASS} #chTacticalBar,
body.${BODY_CLASS} #chSiegeSummary,
body.${BODY_CLASS} #controlsLearnCard,
body.${BODY_CLASS} #siegeRibbon,
body.${BODY_CLASS} #cavernRibbon,
body.${BODY_CLASS} #fishingWidget,
body.${BODY_CLASS} #fishingMiniWidget,
body.${BODY_CLASS} #festivalBanner,
body.${BODY_CLASS} #caravanBanner,
body.${BODY_CLASS} #contextHintBar,
body.${BODY_CLASS} #interactionPrompt,
body.${BODY_CLASS} #radialWheelOverlay,
body.${BODY_CLASS} #downedBanner,
body.${BODY_CLASS} #riftVictoryBanner,
body.${BODY_CLASS} #riftBlessingOverlay { display:none !important; }
html body.${BODY_CLASS} #bottomHud {
  display:flex !important;
  background:transparent !important;
  border:none !important;
  box-shadow:none !important;
  pointer-events:none !important;
  z-index:62 !important;
}
html body.${BODY_CLASS} #bottomHud > :not(#coopChatBar) { display:none !important; }
html body.${BODY_CLASS} #coopChatBar { z-index:65 !important; pointer-events:auto !important; }

#${HUD_DOM_ID}{position:fixed;inset:0;pointer-events:none;z-index:48;font-family:"Microsoft YaHei","PingFang SC",sans-serif;color:#f3e8d2;user-select:none}
#${HUD_DOM_ID} .rm-card{pointer-events:auto;background:linear-gradient(180deg,rgba(26,18,14,.92),rgba(14,10,9,.94));border:1px solid #96723b;border-radius:6px;box-shadow:0 6px 20px rgba(0,0,0,.55),inset 0 0 0 1px rgba(246,217,142,.12)}
#${HUD_DOM_ID} .rm-tl{position:absolute;top:12px;left:12px;width:248px;padding:9px 11px;display:flex;flex-direction:column;gap:6px}
#${HUD_DOM_ID} .rm-head{display:flex;align-items:center;justify-content:space-between;gap:6px}
#${HUD_DOM_ID} .rm-title{font-size:13.5px;font-weight:700;color:#fde68a}
#${HUD_DOM_ID} .rm-tag{font-size:10.5px;padding:1px 7px;border-radius:9px;background:rgba(244,63,94,.22);border:1px solid #f43f5e;color:#fda4af}
#${HUD_DOM_ID} .rm-tag.norm{background:rgba(56,249,215,.14);border-color:#57c4ad;color:#7de8d2}
#${HUD_DOM_ID} .rm-bar-row{display:flex;align-items:center;gap:6px;font-size:11px}
#${HUD_DOM_ID} .rm-bar-k{width:28px;color:#cbd5e1;font-weight:700}
#${HUD_DOM_ID} .rm-bar{flex:1;height:8px;border-radius:4px;background:rgba(0,0,0,.65);border:1px solid rgba(255,255,255,.12);overflow:hidden}
#${HUD_DOM_ID} .rm-bar>i{display:block;height:100%;transition:width .12s linear}
#${HUD_DOM_ID} .rm-bar-v{width:64px;text-align:right;font-size:10.5px;color:#e2e8f0;font-variant-numeric:tabular-nums}
#${HUD_DOM_ID} .rm-bless-row{display:flex;flex-wrap:wrap;gap:4px;margin-top:2px}
#${HUD_DOM_ID} .rm-chip{font-size:10.5px;padding:1px 6px;border-radius:4px;background:rgba(192,132,252,.16);border:1px solid rgba(192,132,252,.5);color:#f3d5ff}

#${HUD_DOM_ID} .rm-tc{position:absolute;top:12px;left:50%;transform:translateX(-50%);min-width:290px;max-width:460px;padding:7px 14px;text-align:center}
#${HUD_DOM_ID} .rm-boss-name{font-size:13px;font-weight:700;color:#fda4af;margin-bottom:4px}
#${HUD_DOM_ID} .rm-boss-bar{height:10px;border-radius:5px;background:rgba(0,0,0,.78);border:1px solid #f43f5e;overflow:hidden}
#${HUD_DOM_ID} .rm-boss-bar>i{display:block;height:100%;background:linear-gradient(90deg,#be123c,#f43f5e,#fb7185)}

#${HUD_DOM_ID} .rm-tr{position:absolute;top:12px;right:12px;width:252px;padding:8px 10px;display:flex;flex-direction:column;gap:6px}
#${HUD_DOM_ID} .rm-dag{width:100%;height:78px;display:block;background:rgba(8,6,10,.55);border:1px solid rgba(150,114,59,.35);border-radius:4px}
#${HUD_DOM_ID} .rm-loot-line{display:flex;align-items:center;justify-content:space-between;font-size:11.5px;color:#fde68a}
#${HUD_DOM_ID} .rm-tr-btns{display:flex;gap:6px}
#${HUD_DOM_ID} .rm-btn{pointer-events:auto;cursor:pointer;font-family:inherit;font-size:11.5px;font-weight:700;padding:5px 9px;border-radius:4px;border:1px solid #96723b;background:linear-gradient(180deg,#3a291a,#23180f);color:#f6e8cc;flex:1;white-space:nowrap;transition:filter .12s}
#${HUD_DOM_ID} .rm-btn:hover{filter:brightness(1.18)}
#${HUD_DOM_ID} .rm-btn.gold{background:linear-gradient(180deg,#ca8a04,#854d0e);border-color:#fde047;color:#fffbeb}
#${HUD_DOM_ID} .rm-btn.jade{background:linear-gradient(180deg,#0f766e,#115e59);border-color:#5eead4;color:#ecfeff}
#${HUD_DOM_ID} .rm-btn.danger{background:linear-gradient(180deg,#991b1b,#7f1d1d);border-color:#f87171;color:#fff1f2}

#${HUD_DOM_ID} .rm-bc{position:absolute;bottom:14px;left:50%;transform:translateX(-50%);padding:7px 12px;display:flex;align-items:center;gap:8px;flex-wrap:wrap;justify-content:center;max-width:92vw}
#${HUD_DOM_ID} .rm-skill{font-size:11.5px;padding:4px 9px;border-radius:4px;background:rgba(16,22,28,.85);border:1px solid rgba(125,211,252,.4);color:#e0f2fe;display:inline-flex;align-items:center;gap:5px}
#${HUD_DOM_ID} .rm-skill.cd{opacity:.55;border-color:#64748b}

#${HUD_DOM_ID} .rm-modal-wrap{position:absolute;inset:0;background:rgba(6,4,10,.62);display:flex;align-items:center;justify-content:center;pointer-events:auto;padding:16px}
#${HUD_DOM_ID} .rm-modal{width:min(560px,94vw);max-height:82vh;overflow:auto;padding:16px 18px}
#${HUD_DOM_ID} .rm-m-title{font-size:16px;font-weight:700;color:#fde68a;margin-bottom:6px;display:flex;justify-content:space-between;align-items:center}
#${HUD_DOM_ID} .rm-m-sub{font-size:12px;color:#cbb89d;margin-bottom:12px;line-height:1.5}
#${HUD_DOM_ID} .rm-choices{display:flex;flex-direction:column;gap:8px}
#${HUD_DOM_ID} .rm-choice{pointer-events:auto;cursor:pointer;text-align:left;padding:10px 12px;border-radius:5px;border:1px solid #96723b;background:rgba(32,22,16,.9);color:#f6e8cc;font-family:inherit;display:flex;justify-content:space-between;align-items:center;gap:10px}
#${HUD_DOM_ID} .rm-choice:hover{border-color:#fde047;background:rgba(50,34,20,.95)}
#${HUD_DOM_ID} .rm-summary-grid{display:flex;flex-wrap:wrap;gap:6px;margin:8px 0 12px}
#${HUD_DOM_ID} .rm-loot-pill{font-size:12px;padding:3px 9px;border-radius:4px;background:rgba(250,204,21,.12);border:1px solid rgba(250,204,21,.45);color:#fef08a}
#${HUD_DOM_ID} .rm-loot-pill.safe{background:rgba(87,196,173,.16);border-color:#57c4ad;color:#7de8d2}
`;
  document.head.appendChild(st);
}

function _buildDagSvg(run) {
  const W = 200, H = 76;
  const maxD = Math.max(1, run.totalLayers - 1);
  const pos = {};
  for (const r of run.rooms) {
    const x = 16 + (r.depth / maxD) * (W - 32);
    const y = r.lanesInLayer === 1 ? H / 2 : (r.lane === 0 ? 22 : H - 22);
    pos[r.id] = { x, y };
  }
  const edges = [];
  for (const r of run.rooms) {
    const a = pos[r.id];
    for (const nid of r.next || []) {
      const b = pos[nid];
      if (!a || !b) continue;
      const active = r.id === run.currentRoomId && r.cleared;
      edges.push(`<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${active ? '#fde047' : 'rgba(216,174,94,.38)'}" stroke-width="${active ? 2 : 1.2}"/>`);
    }
  }
  const nodes = run.rooms.map((r) => {
    const p = pos[r.id];
    const isCur = r.id === run.currentRoomId;
    const fill = isCur ? '#fde047' : (r.cleared ? '#57c4ad' : (r.type === 'boss' ? '#f43f5e' : '#332924'));
    const stroke = isCur ? '#ffffff' : (r.visited ? '#fde68a' : '#8a6835');
    return `<circle cx="${p.x}" cy="${p.y}" r="${isCur ? 7 : (r.type === 'boss' ? 6 : 5)}" fill="${fill}" stroke="${stroke}" stroke-width="${isCur ? 2 : 1.2}"><title>${_esc(r.name)}</title></circle>`;
  });
  return `<svg class="rm-dag" viewBox="0 0 ${W} ${H}">${edges.join('')}${nodes.join('')}</svg>`;
}

function _removeSettlementOverlay() {
  if (typeof document === 'undefined') return;
  document.getElementById('realmSettlementOverlay')?.remove();
}

function _removeRealmHud() {
  if (typeof document === 'undefined') return;
  document.body?.classList.remove(BODY_CLASS);
  document.getElementById(HUD_DOM_ID)?.remove();
}

function _mountRealmHud(game, run) {
  if (typeof document === 'undefined') return;
  _ensureRealmStyle();
  _removeSettlementOverlay();
  _removeRealmHud();
  document.body?.classList.add(BODY_CLASS);
  const el = document.createElement('div');
  el.id = HUD_DOM_ID;
  document.body.appendChild(el);
  _syncHud(game, run, true);
}

function _syncHud(game, run, full = false) {
  if (typeof document === 'undefined') return;
  const el = document.getElementById(HUD_DOM_ID);
  if (!el || !run) return;
  const room = run.currentRoom;
  const stats = _resolvePlayerStats(game, run);
  const boss = run.enemies.find((e) => e.isBoss && e.hp > 0);
  const hpPct = Math.max(0, Math.min(100, Math.round((run.hp / Math.max(1, run.maxHp)) * 100)));
  const qiPct = Math.max(0, Math.min(100, Math.round((run.qi / Math.max(1, run.maxQi)) * 100)));
  const shPct = Math.max(0, Math.min(100, Math.round((run.shield / Math.max(1, run.maxShield)) * 100)));

  const coreCount = (run.lootBag.realm_core || 0) + (run.sealedItems.realm_core || 0);
  const totalTypes = Object.keys(run.lootBag).length + Object.keys(run.sealedItems).length;
  const sealedCount = Object.values(run.sealedItems).reduce((a, b) => a + b, 0);

  // 高频增量模式仅刷新数字与进度条，避免按钮点击中途 DOM 被整棵重建导致丢事件！
  if (!full && el.dataset.ready === '1' && !run.modalMode) {
    const q = (sel) => el.querySelector(sel);
    if (q('[data-hp-bar]')) q('[data-hp-bar]').style.width = `${hpPct}%`;
    if (q('[data-hp-txt]')) q('[data-hp-txt]').textContent = `${Math.ceil(run.hp)}/${run.maxHp}`;
    if (q('[data-qi-bar]')) q('[data-qi-bar]').style.width = `${qiPct}%`;
    if (q('[data-qi-txt]')) q('[data-qi-txt]').textContent = `${Math.floor(run.qi)}/${run.maxQi}`;
    if (q('[data-sh-bar]')) q('[data-sh-bar]').style.width = `${shPct}%`;
    if (q('[data-sh-txt]')) q('[data-sh-txt]').textContent = `${Math.floor(run.shield)}`;
    if (boss && q('[data-boss-bar]')) {
      q('[data-boss-bar]').style.width = `${Math.max(0, Math.round((boss.hp / Math.max(1, boss.maxHp)) * 100))}%`;
      if (q('[data-boss-lbl]')) q('[data-boss-lbl]').textContent = `${boss.name}${boss.enraged ? ' · 二阶段狂暴' : ''} (${Math.ceil(boss.hp)}/${boss.maxHp})`;
    }
    if (q('[data-q-cd]')) {
      q('[data-q-cd]').textContent = run.qCd > 0 ? `[Q] 剑气波 ${run.qCd.toFixed(1)}s` : '[Q] 剑气冲击波';
      q('[data-q-cd]').classList.toggle('cd', run.qCd > 0);
    }
    if (q('[data-dash-cd]')) {
      q('[data-dash-cd]').textContent = run.dashCd > 0 ? `[右键/Shift] ${run.dashCd.toFixed(1)}s` : '[右键/Shift] 灵闪冲刺';
      q('[data-dash-cd]').classList.toggle('cd', run.dashCd > 0);
    }
    return;
  }

  let topCenterHtml = '';
  if (boss) {
    const bpct = Math.max(0, Math.round((boss.hp / Math.max(1, boss.maxHp)) * 100));
    topCenterHtml = `
      <div class="rm-card rm-tc">
        <div class="rm-boss-name" data-boss-lbl>${_esc(boss.name)}${boss.enraged ? ' · 二阶段狂暴' : ''} (${Math.ceil(boss.hp)}/${boss.maxHp})</div>
        <div class="rm-boss-bar"><i data-boss-bar style="width:${bpct}%"></i></div>
      </div>`;
  } else if (room?.type === 'puzzle' && !room.puzzleSolved) {
    const seqHtml = WUXING_SEQ.map((e, i) => `<span style="color:${i < run.puzzleStep ? '#86efac' : e.color};font-weight:700">${i < run.puzzleStep ? '✓' : ''}${e.char}</span>`).join(' → ');
    topCenterHtml = `
      <div class="rm-card rm-tc">
        <div style="font-size:12px;color:#7de8d2;font-weight:700">五行相生机关：${seqHtml}</div>
        <div style="font-size:10.5px;color:#cbd5e1;margin-top:2px">点击或走近符柱按 [F] 依次点亮，解开秘宝封印</div>
      </div>`;
  }

  const blessHtml = run.blessings.length
    ? `<div class="rm-bless-row">${run.blessings.map((id) => { const b = BLESSING_BY_ID[id]; return b ? `<span class="rm-chip" title="${_esc(b.desc)}">${_esc(b.name.slice(0, 4))}</span>` : ''; }).join('')}</div>`
    : '';

  let bottomHtml = '';
  if (room?.cleared && run.portals.length) {
    bottomHtml = `<div class="rm-card rm-bc">
      ${run.portals.map((pt, idx) => `
        <button class="rm-btn ${pt.kind === 'extract' ? 'gold' : 'jade'}" data-portal-idx="${idx}" title="${_esc(pt.sub || '')}">
          [${idx + 1}] ${_esc(pt.label)}
        </button>`).join('')}
    </div>`;
  } else {
    bottomHtml = `<div class="rm-card rm-bc">
      <span class="rm-skill">[左键] ${_esc(stats.weaponName)}</span>
      <span class="rm-skill ${run.dashCd > 0 ? 'cd' : ''}" data-dash-cd>${run.dashCd > 0 ? `[右键/Shift] ${run.dashCd.toFixed(1)}s` : '[右键/Shift] 灵闪冲刺'}</span>
      <span class="rm-skill ${run.qCd > 0 ? 'cd' : ''}" data-q-cd>${run.qCd > 0 ? `[Q] 剑气波 ${run.qCd.toFixed(1)}s` : '[Q] 剑气冲击波'}</span>
      <span class="rm-skill">[F] 交互</span>
    </div>`;
  }

  // 二级弹层：太古祭坛选祝福 / 乾坤保险囊封存 / 撤离确认
  let modalHtml = '';
  if (run.modalMode === 'altar' && run.altar && !run.altar.used) {
    const offers = (room.altarOfferedIds || []).map((id) => BLESSING_BY_ID[id]).filter(Boolean);
    modalHtml = `
      <div class="rm-modal-wrap">
        <div class="rm-card rm-modal">
          <div class="rm-m-title"><span>太古血灵祭坛 · 择一秘境祝福</span><button class="rm-btn" style="flex:0" data-close-modal>暂不献祭</button></div>
          <div class="rm-m-sub">祝福仅在本次秘境探险中生效，助掌门横扫深层强敌与镇守者！</div>
          <div class="rm-choices">
            ${offers.map((b, i) => `
              <button class="rm-choice" data-altar-id="${b.id}">
                <div>
                  <div style="font-size:13.5px;font-weight:700;color:#fde68a">[${i + 1}] ${_esc(b.name)}</div>
                  <div style="font-size:11.5px;color:#cbd5e1;margin-top:3px">${_esc(b.desc)}</div>
                </div>
                <span class="rm-tag" style="white-space:nowrap">${_esc(b.costLabel)}</span>
              </button>`).join('')}
          </div>
        </div>
      </div>`;
  } else if (run.modalMode === 'vault') {
    const unsealed = Object.entries(run.lootBag)
      .filter(([, v]) => v > 0)
      .sort((a, b) => (LOOT_PRIORITY[b[0]] || 10) - (LOOT_PRIORITY[a[0]] || 10));
    const sealed = Object.entries(run.sealedItems).filter(([, v]) => v > 0);
    modalHtml = `
      <div class="rm-modal-wrap">
        <div class="rm-card rm-modal">
          <div class="rm-m-title"><span>乾坤保险囊（剩余封存机会：${run.sealCharges} 次）</span><button class="rm-btn" style="flex:0" data-close-modal>关闭</button></div>
          <div class="rm-m-sub">封存入乾坤保险囊的战利品，即使在秘境深处阵亡亦 <b>100% 完整保留</b>！未封存收益阵亡时会折损 60%。</div>
          ${sealed.length ? `<div style="font-size:11.5px;color:#7de8d2;margin-bottom:4px">已封存奇珍（安全锁定）：</div><div class="rm-summary-grid">${sealed.map(([k, v]) => `<span class="rm-loot-pill safe">[封存] ${_esc(_itemLabel(k))}×${v}</span>`).join('')}</div>` : ''}
          <div style="font-size:11.5px;color:#fde68a;margin-bottom:6px">当前秘境行囊（点击即可封存）：</div>
          ${unsealed.length ? `<div class="rm-choices">${unsealed.map(([k, v]) => `
            <button class="rm-choice" data-seal-id="${k}" ${run.sealCharges <= 0 ? 'disabled style="opacity:.5;cursor:not-allowed"' : ''}>
              <span><b>${_esc(_itemLabel(k))}</b> × ${v}</span>
              <span class="rm-tag norm">${run.sealCharges > 0 ? '点击封存' : '无剩余次数'}</span>
            </button>`).join('')}</div>` : '<div class="rm-m-sub">行囊暂空，击破战室或秘宝箱即可获得奇珍！</div>'}
        </div>
      </div>`;
  } else if (run.modalMode === 'retreat_confirm') {
    const canSafe = !!room?.cleared;
    modalHtml = `
      <div class="rm-modal-wrap">
        <div class="rm-card rm-modal">
          <div class="rm-m-title"><span>退出秘境确认</span><button class="rm-btn" style="flex:0" data-close-modal>继续探索</button></div>
          <div class="rm-m-sub">${canSafe
            ? '当前房间已清场！现在撤离将 <b>100% 安全带回全部战利品</b> 并返回宗门。'
            : '当前房间仍有敌军未清！若此刻强行突围脱离，将视作撤退失败（保险囊 100% 保留，未封存战利品折损 60%）。建议清场后再安全撤离！'}</div>
          <div class="rm-tr-btns">
            <button class="rm-btn" data-close-modal>留在秘境</button>
            <button class="rm-btn ${canSafe ? 'gold' : 'danger'}" data-confirm-exit>${canSafe ? '安全撤离（带走全部）' : '强行突围脱离'}</button>
          </div>
        </div>
      </div>`;
  }

  el.innerHTML = `
    <div class="rm-card rm-tl">
      <div class="rm-head">
        <span class="rm-title">${_esc(run.theme.shortName)}</span>
        <span class="rm-tag ${run.hardMode ? '' : 'norm'}">${run.coop ? (run.coop.isRunHost ? '联机领队' : '联机协战') : (run.hardMode ? '困难' : `第 ${(room?.depth || 0) + 1}/${run.totalLayers} 层`)}</span>
      </div>
      <div style="font-size:11px;color:#cbd5e1">${_esc(room?.name || '')}${(run.hardMode || run.coop) ? ` · 第 ${(room?.depth || 0) + 1}/${run.totalLayers} 层` : ''}</div>
      <div class="rm-bar-row"><span class="rm-bar-k" style="color:#fda4af">气血</span><div class="rm-bar"><i data-hp-bar style="width:${hpPct}%;background:linear-gradient(90deg,#dc2626,#f87171)"></i></div><span class="rm-bar-v" data-hp-txt>${Math.ceil(run.hp)}/${run.maxHp}</span></div>
      <div class="rm-bar-row"><span class="rm-bar-k" style="color:#7dd3fc">灵气</span><div class="rm-bar"><i data-qi-bar style="width:${qiPct}%;background:linear-gradient(90deg,#0284c7,#38f9d7)"></i></div><span class="rm-bar-v" data-qi-txt>${Math.floor(run.qi)}/${run.maxQi}</span></div>
      <div class="rm-bar-row"><span class="rm-bar-k" style="color:#c4b5fd">灵盾</span><div class="rm-bar"><i data-sh-bar style="width:${shPct}%;background:linear-gradient(90deg,#7c3aed,#c084fc)"></i></div><span class="rm-bar-v" data-sh-txt>${Math.floor(run.shield)}</span></div>
      ${blessHtml}
    </div>
    ${topCenterHtml}
    <div class="rm-card rm-tr">
      ${_buildDagSvg(run)}
      <div class="rm-loot-line">
        <span>秘境阵芯 × <b>${coreCount}</b></span>
        <span style="color:#cbd5e1">行囊 ${totalTypes} 类 · 封存 ${sealedCount}</span>
      </div>
      <div class="rm-tr-btns">
        <button class="rm-btn ${run.sealCharges > 0 ? 'gold' : ''}" data-open-vault>保险囊${run.sealCharges > 0 ? `(${run.sealCharges})` : ''}</button>
        <button class="rm-btn" data-save-realm title="立即将当前秘境进度与残余敌况写入自动存档">暂存</button>
        <button class="rm-btn ${room?.cleared ? 'jade' : 'danger'}" data-req-exit>${room?.cleared ? '撤离' : '脱离'}</button>
      </div>
    </div>
    ${bottomHtml}
    ${modalHtml}
  `;
  el.dataset.ready = '1';

  // 绑定按钮事件
  el.querySelector('[data-open-vault]')?.addEventListener('click', (e) => {
    e.stopPropagation();
    run.modalMode = run.modalMode === 'vault' ? null : 'vault';
    _syncHud(game, run, true);
  });
  el.querySelector('[data-save-realm]')?.addEventListener('click', (e) => {
    e.stopPropagation();
    _playSfx(game, 'click');
    if (typeof game?.saveGame === 'function') {
      try { Promise.resolve(game.saveGame('autosave')).catch(() => {}); } catch (_) {}
      game.toast?.('[暂存] 已暂存当前秘境进度（含房内残余敌况与行囊），随时可安全读档续战！', 'good');
    } else {
      game.toast?.('当前环境未启用存盘接口。', 'warn');
    }
  });
  el.querySelector('[data-req-exit]')?.addEventListener('click', (e) => {
    e.stopPropagation();
    if (run.currentRoom?.cleared) {
      extractSecretRealm(game, !!run.bossDefeated, { safeExtract: true });
    } else {
      run.modalMode = 'retreat_confirm';
      _syncHud(game, run, true);
    }
  });
  el.querySelectorAll('[data-close-modal]').forEach((btn) => btn.addEventListener('click', (e) => {
    e.stopPropagation();
    run.modalMode = null;
    _syncHud(game, run, true);
  }));
  el.querySelector('[data-confirm-exit]')?.addEventListener('click', (e) => {
    e.stopPropagation();
    extractSecretRealm(game, !!run.bossDefeated, { safeExtract: !!run.currentRoom?.cleared });
  });
  el.querySelectorAll('[data-portal-idx]').forEach((btn) => btn.addEventListener('click', (e) => {
    e.stopPropagation();
    const idx = Number(btn.getAttribute('data-portal-idx'));
    _enterPortal(game, run, run.portals[idx]);
  }));
  el.querySelectorAll('[data-altar-id]').forEach((btn) => btn.addEventListener('click', (e) => {
    e.stopPropagation();
    _applyAltarBlessing(game, run, btn.getAttribute('data-altar-id'));
  }));
  el.querySelectorAll('[data-seal-id]').forEach((btn) => btn.addEventListener('click', (e) => {
    e.stopPropagation();
    _sealLootItem(game, run, btn.getAttribute('data-seal-id'));
  }));
}

function _showSettlementOverlay(summary) {
  if (typeof document === 'undefined') return;
  _ensureRealmStyle();
  document.getElementById('realmSettlementOverlay')?.remove();
  const wrap = document.createElement('div');
  wrap.id = 'realmSettlementOverlay';
  wrap.style.cssText = 'position:fixed;inset:0;z-index:760;background:rgba(6,4,10,.72);display:flex;align-items:center;justify-content:center;padding:16px;font-family:"Microsoft YaHei",sans-serif;color:#f3e8d2';
  const titleCol = summary.victory ? '#fde047' : (summary.safeExtract ? '#7de8d2' : '#fda4af');
  const headline = summary.victory
    ? `秘境凯旋 · 斩灭【${summary.bossName}】！`
    : (summary.safeExtract ? '安全撤离 · 满载秘宝归宗！' : '秘境受创脱离 · 乾坤保险囊护宝！');

  const safePills = Object.entries(summary.sealedGranted || {}).map(([k, v]) => `<span style="font-size:12px;padding:3px 9px;border-radius:4px;background:rgba(87,196,173,.16);border:1px solid #57c4ad;color:#7de8d2">[封存] ${_esc(_itemLabel(k))}×${v}</span>`);
  const bagPills = Object.entries(summary.bagGranted || {}).map(([k, v]) => `<span style="font-size:12px;padding:3px 9px;border-radius:4px;background:rgba(250,204,21,.12);border:1px solid rgba(250,204,21,.45);color:#fef08a">${_esc(_itemLabel(k))}×${v}</span>`);
  const allPills = [...safePills, ...bagPills];
  if (summary.triumph) allPills.push(`<span style="font-size:12px;color:#91e6d2">${_esc(summary.triumph)}</span>`);
  if (summary.cultGranted > 0) allPills.push(`<span style="font-size:12px;padding:3px 9px;border-radius:4px;background:rgba(192,132,252,.18);border:1px solid #c084fc;color:#f3d5ff">+${summary.cultGranted} 修为</span>`);

  wrap.innerHTML = `
    <div style="width:min(520px,94vw);background:linear-gradient(180deg,rgba(28,20,15,.97),rgba(14,10,9,.98));border:2px solid #c09348;border-radius:8px;padding:18px 20px;box-shadow:0 16px 48px rgba(0,0,0,.7)">
      <div style="font-size:18px;font-weight:700;color:${titleCol};margin-bottom:6px">${headline}</div>
      <div style="font-size:12px;color:#cbb89d;margin-bottom:12px">
        ${_esc(summary.themeName)}${summary.hardMode ? '（困难模式）' : ''} · 推进深度 <b>${summary.depthReached}/${summary.totalLayers}</b> 层 · 斩敌 <b>${summary.kills}</b>
        ${summary.alreadyClaimed ? ' · （本局奖励已结算，防重复发放）' : ''}
      </div>
      <div style="font-size:12px;color:#fde68a;margin-bottom:6px">入库战利品汇总：</div>
      <div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:14px">
        ${allPills.length ? allPills.join('') : '<span style="font-size:12px;color:#94a3b8">本次探险未携回战利品</span>'}
      </div>
      ${(!summary.victory && !summary.safeExtract) ? '<div style="font-size:11.5px;color:#fda4af;margin-bottom:12px">阵亡时乾坤保险囊封存物品 100% 保留，其余未封存战利品折损 60%；掌门已安全护送回宗门休养。</div>' : ''}
      <div style="text-align:right">
        <button id="realmSettleOk" style="cursor:pointer;font-family:inherit;font-size:13px;font-weight:700;padding:7px 20px;border-radius:5px;border:1px solid #fde047;background:linear-gradient(180deg,#ca8a04,#854d0e);color:#fffbeb">收归宗门仓库</button>
      </div>
    </div>`;
  document.body.appendChild(wrap);
  const close = () => wrap.remove();
  wrap.querySelector('#realmSettleOk')?.addEventListener('click', close);
  wrap.addEventListener('click', (e) => { if (e.target === wrap) close(); });
}

// ============================== 输入路由 ==============================
export function handleSecretRealmKeyDown(game, code) {
  if (!isSecretRealmActive(game)) return false;
  const run = game.secretRealm;

  if (code === 'Escape') {
    if (run.modalMode) { run.modalMode = null; _syncHud(game, run, true); return true; }
    run.modalMode = 'retreat_confirm';
    _syncHud(game, run, true);
    return true;
  }
  if (code === 'KeyV' || code === 'KeyB') {
    run.modalMode = run.modalMode === 'vault' ? null : 'vault';
    _syncHud(game, run, true);
    return true;
  }

  // 祭坛弹层快捷键 1/2/3/Enter
  if (run.modalMode === 'altar') {
    const idx = code === 'Digit1' ? 0 : code === 'Digit2' ? 1 : code === 'Digit3' ? 2 : (code === 'Enter' || code === 'NumpadEnter' ? 0 : -1);
    if (idx >= 0 && run.currentRoom?.altarOfferedIds?.[idx]) {
      _applyAltarBlessing(game, run, run.currentRoom.altarOfferedIds[idx]);
      return true;
    }
    return true;
  }
  if (run.modalMode === 'retreat_confirm' && (code === 'Enter' || code === 'NumpadEnter')) {
    extractSecretRealm(game, !!run.bossDefeated, { safeExtract: !!run.currentRoom?.cleared });
    return true;
  }
  if (run.modalMode === 'vault' && (code === 'Enter' || code === 'NumpadEnter') && run.sealCharges > 0) {
    const top = Object.entries(run.lootBag)
      .filter(([, v]) => v > 0)
      .sort((a, b) => (LOOT_PRIORITY[b[0]] || 10) - (LOOT_PRIORITY[a[0]] || 10))[0];
    if (top) _sealLootItem(game, run, top[0]);
    return true;
  }
  if (run.modalMode) return true;

  if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code)) {
    run.keys[code] = true;
    return true;
  }
  if (code === 'KeyQ') { _triggerShockwaveQ(game, run); return true; }
  if (code === 'ShiftLeft' || code === 'ShiftRight' || code === 'Space') { _triggerDash(game, run); return true; }
  if (code === 'KeyF' || code === 'KeyE' || code === 'Enter' || code === 'NumpadEnter') {
    if (_interactNearest(game, run)) return true;
    // 纯手柄 / 键盘防软锁：清场后按 F/E/Enter 直接确认进入距离最近（或默认第一座）的高亮传送门
    if (run.currentRoom?.cleared && run.portals.length) {
      let best = run.portals[0];
      let bestD = Infinity;
      for (const pt of run.portals) {
        const d = Math.hypot(run.px - pt.x, run.py - pt.y);
        if (d < bestD) { bestD = d; best = pt; }
      }
      if (best) { _enterPortal(game, run, best); return true; }
    }
    return true;
  }

  // 房间清场后按 1/2/3 快速进左路/右路/安全撤离
  if (run.currentRoom?.cleared && run.portals.length) {
    const idx = code === 'Digit1' ? 0 : code === 'Digit2' ? 1 : code === 'Digit3' ? 2 : -1;
    if (idx >= 0 && run.portals[idx]) {
      _enterPortal(game, run, run.portals[idx]);
      return true;
    }
  }
  return false;
}

export function handleSecretRealmMouse(game, type, sx, sy, button = 0) {
  if (!isSecretRealmActive(game)) return false;
  const run = game.secretRealm;
  const t = String(type || '').toLowerCase();
  if (t === 'up' || t === 'mouseup') {
    if (button === 0 || button === undefined || button === null) run.mouseDown = false;
    return true;
  }
  if (run.modalMode) return true;

  if (Number.isFinite(sx) && Number.isFinite(sy)) {
    const { ax, ay } = _screenToArena(game, sx, sy);
    run.aimX = ax;
    run.aimY = ay;
  }

  if (t === 'move' || t === 'mousemove') return true;
  if (t === 'down' || t === 'mousedown') {
    if (button === 2) {
      _triggerDash(game, run);
      return true;
    }
    if (button === 0) {
      // 若直接点击了机关符柱 / 宝箱 / 祭坛 / 灵泉 / 传送阵，则优先交互！
      if (_interactNearest(game, run, run.aimX, run.aimY)) return true;
      run.mouseDown = true;
      _firePlayerAttack(game, run);
      return true;
    }
  }
  return true;
}

// ============================== 公共生命周期 API ==============================
export function isSecretRealmActive(game) {
  return !!(game && game.secretRealm && game.secretRealm.active);
}

export function isHardModeUnlocked(game) {
  if (!game) return false;
  if (game._devUnlocked || game._devGodMode) return true;
  return !!(game.bossesDefeated?.crystal_dragon || game.bossesDefeated?.boss_crystal_dragon);
}

export function canEnterSecretRealm(game, themeId = 'sword_ruin', opts = {}) {
  const theme = (typeof themeId === 'string' && Object.hasOwn(REALM_THEMES, themeId)) ? REALM_THEMES[themeId] : REALM_THEMES.sword_ruin;
  if (!game || !game.player) return { ok: false, reason: '游戏尚未就绪' };
  if (opts.force || game._devUnlocked || game._devGodMode) return { ok: true, theme };
  if ((Number(game.player.realm) || 0) < (theme.reqRealm ?? 1)) {
    return { ok: false, reason: `需先突破至【${REALMS[theme.reqRealm]?.name || '炼气初期'}】方可踏入秘境！`, theme };
  }
  if (opts.hardMode && !isHardModeUnlocked(game)) {
    return { ok: false, reason: '需先击败地宫【古龙王】方可解锁秘境困难模式！', theme };
  }
  return { ok: true, theme };
}

/**
 * 进入程序化多房间肉鸽秘境（零侵入挂起地表，挂载独立 #realmHud 与像素战斗循环）。
 */
export function enterSecretRealm(game, themeId = 'sword_ruin', opts = {}) {
  if (!game || !game.player) return null;
  const check = canEnterSecretRealm(game, themeId, opts);
  if (!check.ok) {
    game.toast?.(check.reason, 'warn');
    return null;
  }

  // 若先前已在秘境或存在旧局结算遮罩窗，先彻底清理并清空地表建造选中态
  _removeSettlementOverlay();
  _removeRealmHud();
  try { game.clearBuildSelection?.(); } catch (_) {}
  try { game.ui?.closeModal?.(); } catch (_) {}

  const isCoop = Boolean(game.multiplayer?.connected);
  const hardMode = !!(opts.hardMode && (opts.force || isHardModeUnlocked(game)));
  const rawSeed = Number.isFinite(Number(opts.seed))
    ? Math.round(Number(opts.seed))
    : (Math.floor(Math.random() * 899999) + 100000);
  // 联机 6 层秘境锁定 preset 索引 3 ([1,2,2,2,1,1]) 确保全队严格同步 6 层 DAG！
  const graph = generateRealmRun(rawSeed, check.theme.id, hardMode, { forceSixFloors: isCoop });
  const roomCode = game.multiplayer?.roomCode || 'r';
  const runId = opts.runId || (isCoop
    ? `realm_${roomCode}_${Date.now().toString(36)}`
    : `realm_${Date.now().toString(36)}_${graph.seed.toString(36)}_${Math.random().toString(36).slice(2, 6)}`);

  const coopState = isCoop ? {
    runId,
    isRunHost: !opts.fromCoopInvite,
    hostId: opts.hostId || (opts.fromCoopInvite ? (game.multiplayer.hostId || '') : (game.multiplayer.playerId || '')),
    themeId: graph.themeId,
    seed: graph.seed,
    joinedPeers: new Set(game.multiplayer.playerId ? [game.multiplayer.playerId] : []),
    lastSyncAt: 0,
    settledSteps: new Set(),
  } : null;

  const run = {
    active: true,
    settled: false,
    claimed: false,
    runId,
    seed: graph.seed,
    themeId: graph.themeId,
    theme: graph.theme,
    hardMode,
    totalLayers: graph.totalLayers,
    rooms: graph.rooms,
    currentRoomId: graph.startId,
    currentNodeId: graph.startId,
    currentRoom: graph.rooms[0],
    coop: coopState,
    coopPlayerPos: {
      x: Math.round(ARENA_W / 2),
      y: Math.round(ARENA_H - WALL_T - 108),
      vx: 0,
      vy: 0,
      facing: -Math.PI / 2,
      facingDir: 'north',
      hp: 130,
      maxHp: 130,
      downed: false,
      downedTimer: 0,
      runId,
      nodeId: graph.startId,
      layer: 'realm',
    },
    blessings: [],
    lootBag: {},
    sealedItems: {},
    sealCharges: 0,
    depthSealGranted: false,
    roomsCleared: 0,
    maxDepthReached: 0,
    kills: 0,
    cultEarned: 0,
    bossDefeated: false,
    elapsed: 0,
    _uid: 1,
    _hudTick: 0,
    _coopSyncAcc: 0,
    _lastDt: 0.016,
    _isMoving: false,
    _walkFrame: 0,
    walkPhase: 0,
    facingDir: 'north',
    downed: false,
    downedTimer: 0,
    downedMaxTimer: 20,
    keys: {},
    mouseDown: false,
    aimX: ARENA_W / 2,
    aimY: ARENA_H / 2 - 80,
    facing: -Math.PI / 2,
    px: ARENA_W / 2,
    py: ARENA_H - WALL_T - 72,
    pvx: 0, pvy: 0,
    hp: 130, maxHp: 130,
    qi: 100, maxQi: 100,
    shield: 0, maxShield: 160,
    atkCd: 0, dashCd: 0, dashTimer: 0, dashVx: 0, dashVy: 0,
    qCd: 0, invuln: 0.7, hitFlash: 0, swingTimer: 0, swingAngle: 0,
    killSpeedTimer: 0, starShieldTimer: 0,
    screenShake: 0, flashAlpha: 0, flashColor: '#ffffff',
    pillars: [], enemies: [], projectiles: [], telegraphs: [],
    particles: [], afterimages: [], floats: [], waves: [], bolts: [],
    portals: [], puzzlePillars: [], puzzleStep: 0,
    chest: null, altar: null, spring: null, modalMode: null,
  };

  // 读取掌门真实属性初始化血蓝
  const stats = _resolvePlayerStats(game, run);
  run.maxHp = stats.maxHp;
  run.hp = Math.max(Math.round(stats.maxHp * 0.5), Math.min(stats.maxHp, Math.round(game.player.hp || stats.maxHp)));
  run.maxQi = stats.maxQi;
  run.qi = Math.min(stats.maxQi, Math.max(Math.round(stats.maxQi * 0.5), Math.round(game.player.qi || stats.maxQi)));
  run.maxShield = Math.max(160, Math.round(stats.maxHp * 0.75));
  run.shield = stats.affixIds.has('star_blessing') ? 45 : 0;
  run.coopPlayerPos.hp = Math.round(run.hp);
  run.coopPlayerPos.maxHp = Math.round(run.maxHp);

  game.secretRealm = run;
  _mountRealmHud(game, run);
  _setMoodSafe(game, 'realm', 'cavern');
  _playSfx(game, 'realm_portal', 'gong');

  if (!opts._skipSetup) {
    const startRoom = (opts.nodeId && run.rooms.find((r) => r.id === opts.nodeId)) || graph.rooms[0];
    _setupRoom(game, run, startRoom, false, null, { fromCoopSync: !!opts.fromCoopInvite });
    game.addLog?.(`[秘境] 掌门踏入【${graph.theme.name}${hardMode ? '·困难' : ''}】（共 ${graph.roomCount} 间密室 · 种子 #${graph.seed}）！`, 'gold');
    if (isCoop && !opts.fromCoopInvite) {
      _broadcastCoopAction(game, 'realm_invite', {
        runId: run.runId,
        themeId: run.themeId,
        seed: run.seed,
        nodeId: run.currentNodeId,
        floor: (startRoom.depth || 0) + 1,
        hardMode: !!run.hardMode,
        hostName: game.multiplayer.nickname || game.player?.name || '掌门',
      });
    }
  }
  return run;
}

export const startSecretRealm = enterSecretRealm;

/**
 * 联机客机受邀加入 6 层程序化秘境，精准对齐领队种子与当前房间节点并发送 realm_join。
 */
export function joinCoopSecretRealm(game, invite) {
  if (!game || !invite || !invite.runId) return { ok: false, reason: 'invalid_invite' };
  const themeId = (typeof invite.themeId === 'string' && Object.hasOwn(REALM_THEMES, invite.themeId))
    ? invite.themeId
    : 'sword_ruin';
  const seed = Number.isFinite(Number(invite.seed)) ? Math.round(Number(invite.seed)) : 2026;
  const run = enterSecretRealm(game, themeId, {
    fromCoopInvite: true,
    runId: String(invite.runId),
    seed,
    nodeId: invite.nodeId || undefined,
    hardMode: !!invite.hardMode,
    hostId: invite.hostId || invite.fromPlayerId || game.multiplayer?.hostId || '',
    force: true,
  });
  if (!run) return { ok: false, reason: 'enter_failed' };
  if (invite.nodeId && invite.nodeId !== run.currentNodeId) {
    const targetRoom = run.rooms.find((r) => r.id === invite.nodeId);
    if (targetRoom) {
      _setupRoom(game, run, targetRoom, false, null, { fromCoopSync: true });
    }
  }
  if (game.multiplayer?.pendingRealmInvite?.runId === run.runId) {
    game.multiplayer.pendingRealmInvite = null;
  }
  _broadcastCoopAction(game, 'realm_join', {
    runId: run.runId,
    themeId: run.themeId,
    seed: run.seed,
    nodeId: run.currentNodeId,
  });
  game.toast?.(`[联机秘境] 已同步加入【${run.theme.name}】（6 层联机探险）！`, 'good');
  return { ok: true, run, runId: run.runId, nodeId: run.currentNodeId };
}

/**
 * 联机秘境入站消息总线（由 multiplayer.js 分发 realm_* 与 layer==='realm' 的 enemy_hit）。
 */
export function handleCoopRealmMessage(game, kind, msg = {}) {
  if (!game || !kind) return false;
  const payload = (msg && typeof msg.payload === 'object' && msg.payload) ? msg.payload : (msg || {});
  const senderId = String(msg?.playerId || payload?.fromPlayerId || '');
  const selfId = String(game.multiplayer?.playerId || '');

  if (kind === 'realm_invite') {
    if (senderId && selfId && senderId === selfId) return false;
    if (!payload.runId) return false;
    const theme = REALM_THEMES[payload.themeId] || REALM_THEMES.sword_ruin;
    const hostName = String(payload.hostName || msg?.nickname || '仙友').slice(0, 16);
    if (game.multiplayer) {
      game.multiplayer.pendingRealmInvite = {
        runId: String(payload.runId),
        themeId: theme.id,
        seed: Number.isFinite(Number(payload.seed)) ? Math.round(Number(payload.seed)) : 2026,
        nodeId: payload.nodeId || '',
        floor: Math.max(1, Math.round(Number(payload.floor || 1))),
        hardMode: !!payload.hardMode,
        hostName,
        hostId: senderId,
        fromPlayerId: senderId,
        receivedAt: Date.now(),
      };
    }
    if (!isSecretRealmActive(game) || game.secretRealm.runId !== payload.runId) {
      game.toast?.(`[联机秘境] ${hostName} 开启了 6 层秘境【${theme.name}】，可立即受邀协同闯关！`, 'info');
    }
    return true;
  }

  const run = isSecretRealmActive(game) ? game.secretRealm : null;
  if (!run || !run.coop) return false;
  if (payload.runId && String(payload.runId) !== String(run.runId)) return false;

  if (kind === 'realm_join') {
    if (senderId) run.coop.joinedPeers.add(senderId);
    if (run.coop.isRunHost && senderId !== selfId) {
      _broadcastRealmSync(game, run);
      game.toast?.(`[联机秘境] 队友【${String(msg?.nickname || '仙友').slice(0, 12)}】已进入秘境并肩作战！`, 'info');
    }
    return true;
  }

  if (kind === 'realm_leave') {
    if (senderId) run.coop.joinedPeers.delete(senderId);
    if (senderId && senderId === run.coop.hostId && game.multiplayer?.isHost && !run.coop.isRunHost) {
      run.coop.isRunHost = true;
      run.coop.hostId = selfId;
      game.toast?.('[联机秘境] 原领队已撤离，由你接任本局秘境领队！', 'info');
      _broadcastRealmSync(game, run);
    }
    return true;
  }

  if (kind === 'realm_sync') {
    if (senderId && selfId && senderId === selfId) return false;
    if (run.coop.isRunHost) return false;

    // 1) 房间节点切换同步
    if (payload.nodeId && payload.nodeId !== run.currentNodeId) {
      const nextRoom = run.rooms.find((r) => r.id === payload.nodeId);
      if (nextRoom) {
        _playSfx(game, 'realm_portal', 'gong');
        _flash(game, run, run.theme.accent, 0.22);
        _setupRoom(game, run, nextRoom, false, null, { fromCoopSync: true });
      }
    }

    // 2) 五行机关与宝箱状态同步
    if (Number.isFinite(Number(payload.puzzleStep))) {
      run.puzzleStep = Math.max(0, Math.min(5, Math.round(Number(payload.puzzleStep))));
      for (const pl of run.puzzlePillars) {
        pl.lit = pl.order < run.puzzleStep;
      }
    }
    if (payload.puzzleSolved && run.currentRoom) {
      run.currentRoom.puzzleSolved = true;
      if (run.chest) run.chest.locked = false;
    }
    if (payload.chestOpened && run.currentRoom) {
      run.currentRoom.chestOpened = true;
      if (run.chest) { run.chest.locked = false; run.chest.opened = true; }
    }

    // 3) 敌军平滑插值同步：[id, kind, x, y, hp, maxHp, isBoss, phase, shield?, shieldUp?]
    if (Array.isArray(payload.enemies)) {
      const stats = _resolvePlayerStats(game, run);
      const seenIds = new Set();
      for (const row of payload.enemies) {
        if (!Array.isArray(row) || row.length < 6) continue;
        const [eid, ekind, ex, ey, ehp, emaxHp, eisBoss, ephase, eshield, eshieldUp] = row;
        const idStr = String(eid);
        seenIds.add(idStr);
        let en = run.enemies.find((e) => e && e.id === idStr);
        if (!en) {
          en = eisBoss
            ? _makeBoss(run, stats)
            : _makeEnemy(run, stats, String(ekind || 'skirmisher'), Number(ex) || ARENA_W / 2, Number(ey) || 180);
          en.id = idStr;
          run.enemies.push(en);
        }
        en._netTargetX = Math.max(WALL_T, Math.min(ARENA_W - WALL_T, Number(ex) || en.x));
        en._netTargetY = Math.max(WALL_T, Math.min(ARENA_H - WALL_T, Number(ey) || en.y));
        if (Math.hypot(en._netTargetX - en.x, en._netTargetY - en.y) > 220) {
          en.x = en._netTargetX;
          en.y = en._netTargetY;
        }
        const newHp = Math.max(0, Math.round(Number(ehp)));
        if (newHp < en.hp) en.hitFlash = 0.12;
        en.hp = newHp;
        if (Number(emaxHp) > 0) en.maxHp = Math.round(Number(emaxHp));
        if (eisBoss) {
          en.phase = Math.max(1, Math.round(Number(ephase || 1)));
          en.enraged = en.phase >= 2;
        }
        if (eshield !== undefined) en.shield = Math.max(0, Math.round(Number(eshield || 0)));
        if (eshieldUp !== undefined) en.shieldUp = !!eshieldUp;
      }
      for (let i = run.enemies.length - 1; i >= 0; i--) {
        const en = run.enemies[i];
        if (!en || !seenIds.has(en.id)) {
          if (en) _spawnBurst(game, run, en.x, en.y, en.color || run.theme.accent, en.isBoss ? 28 : 10, 140);
          run.enemies.splice(i, 1);
        }
      }
    }

    // 4) 清场与 Boss 击破态同步
    if (payload.bossDefeated) run.bossDefeated = true;
    if (payload.cleared && run.currentRoom && !run.currentRoom.cleared) {
      _onRoomCleared(game, run, false, { skipAutoSave: true, fromCoopSync: true });
    }
    _syncHud(game, run, false);
    return true;
  }

  if (kind === 'realm_puzzle') {
    if (senderId && selfId && senderId === selfId) return false;
    if (payload.nodeId && payload.nodeId !== run.currentNodeId) return false;
    if (run.coop.isRunHost) {
      const targetPillar = run.puzzlePillars.find((pl) =>
        (payload.pillarKey && pl.key === payload.pillarKey)
        || (Number.isInteger(payload.pillarOrder) && pl.order === payload.pillarOrder)
      );
      if (targetPillar) {
        _activatePuzzlePillar(game, run, targetPillar, true);
      }
      return true;
    }
    // 客机接收领队点亮进度广播
    if (payload.reset) {
      for (const pl of run.puzzlePillars) { pl.lit = false; pl.pulse = 0; }
      run.puzzleStep = 0;
      _spawnFloat(run, ARENA_W / 2, 110, '[五行] 顺序有误，五行符柱已重置', '#fca5a5', true);
    } else if (Number.isFinite(Number(payload.puzzleStep))) {
      run.puzzleStep = Math.max(0, Math.min(5, Math.round(Number(payload.puzzleStep))));
      for (const pl of run.puzzlePillars) {
        const wasLit = pl.lit;
        pl.lit = pl.order < run.puzzleStep;
        if (!wasLit && pl.lit) {
          _playSfx(game, 'coin', 'click');
          _spawnBurst(game, run, pl.x, pl.y, pl.color, 14, 140);
          _spawnFloat(run, pl.x, pl.y - 34, `◆ ${pl.name}已亮 (${run.puzzleStep}/5)`, pl.color, true);
        }
      }
      if (payload.solved && run.currentRoom) {
        run.currentRoom.puzzleSolved = true;
        if (run.chest) { run.chest.locked = false; run.chest.opened = true; }
        run.currentRoom.chestOpened = true;
      }
    }
    _syncHud(game, run, true);
    return true;
  }

  if (kind === 'realm_loot') {
    const stepId = String(payload.stepId || `room_${payload.nodeId || run.currentNodeId}`);
    if (_claimRealmStepIdempotent(game, run, stepId)) {
      _grantRoomLoot(game, run, String(payload.roomType || 'combat'), ARENA_W / 2, ARENA_H / 2 - 20);
      _playSfx(game, payload.isBossClear ? 'gong' : 'coin', 'click');
    }
    if (payload.isBossClear) {
      run.bossDefeated = true;
      if (run.currentRoom && !run.currentRoom.cleared) {
        _onRoomCleared(game, run, false, { skipAutoSave: true, fromCoopSync: true });
      }
    }
    _syncHud(game, run, true);
    return true;
  }

  if (kind === 'enemy_hit') {
    if (payload.layer !== 'realm' && payload.layer !== 'secret_realm') return false;
    if (!run.coop.isRunHost) return false;
    if (senderId && selfId && senderId === selfId) return false;
    const eid = String(payload.enemyId || payload.netId || '');
    const rawDmg = Math.max(0, Math.round(Number(payload.dmg || 0)));
    if (!eid || rawDmg <= 0) return false;
    const en = run.enemies.find((e) => e && e.hp > 0 && e.id === eid);
    if (!en) return false;
    const stats = _resolvePlayerStats(game, run);
    const clampedDmg = Math.min(rawDmg, Math.max(200, Math.round(en.maxHp * 0.45)));
    const peerColor = game.multiplayer?.remotePlayersById?.[senderId]?.color || '#38f9d7';
    _damageEnemy(game, run, stats, en, clampedDmg, {
      fromRemotePeer: true,
      isCrit: !!payload.isCrit,
      isLightning: !!payload.isLightning,
      remoteColor: peerColor,
    });
    if (run.currentRoom && !run.currentRoom.cleared && ['combat', 'elite', 'boss'].includes(run.currentRoom.type) && run.enemies.every((e) => e.hp <= 0)) {
      run.enemies = [];
      _onRoomCleared(game, run, true);
    } else {
      _broadcastRealmSync(game, run);
    }
    return true;
  }

  if (kind === 'revive_complete' || kind === 'realm_revive') {
    if (payload.targetPlayerId === selfId && run.downed) {
      run.downed = false;
      run.downedTimer = 0;
      const ratio = Math.max(0.25, Math.min(1, Number(payload.hpRatio || 0.5)));
      run.hp = Math.max(1, Math.round(run.maxHp * ratio));
      run.invuln = 2.2;
      if (game.player) {
        game.player.downed = false;
        game.player.downedTimer = 0;
        game.player.reviveProgress = 0;
      }
      _playSfx(game, 'coin', 'gong');
      _spawnBurst(game, run, run.px, run.py, '#4ade80', 22, 160);
      _spawnFloat(run, run.px, run.py - 34, '[救援] 队友扶起 · 重返战局！', '#86efac', true);
      game.toast?.('[救援] 队友已将你扶起，重返秘境战局！', 'good');
      _syncHud(game, run, true);
      return true;
    }
  }

  if (kind === 'attack' && (payload.layer === 'realm' || payload.layer === 'secret_realm')) {
    if (senderId && selfId && senderId === selfId) return false;
    const rp = game.multiplayer?.remotePlayersById?.[senderId] || null;
    if (rp) {
      const ang = Number.isFinite(Number(payload.angle)) ? Number(payload.angle) : (rp.facing || 0);
      rp.facing = ang;
      rp.facingDir = CombatAnim.angleToCardinalDir(ang, rp._realmDir || 'south');
      rp._realmDir = rp.facingDir;
      try {
        CombatAnim.triggerStrike(rp, {
          angle: ang,
          profileId: 'slash_combo',
          color: rp.color || run.theme.accent,
        });
      } catch (_) {}
      return true;
    }
    return false;
  }

  return false;
}

/**
 * 秘境结算与撤离（按 runId 100% 幂等发奖，绝不重复领奖）。
 */
export function extractSecretRealm(game, victory = false, opts = {}) {
  if (!game || !game.secretRealm) return null;
  const run = game.secretRealm;
  if (run.settled) return null;
  run.settled = true;
  run.active = false;

  const safeExtract = !!(victory || opts.safeExtract);
  if (!game.stats || typeof game.stats !== 'object') game.stats = {};
  if (!Array.isArray(game.stats.realmClaimedRuns)) game.stats.realmClaimedRuns = [];

  const alreadyClaimed = run.claimed || game.stats.realmClaimedRuns.includes(run.runId);
  const sealedGranted = {};
  const bagGranted = {};
  let cultGranted = 0, triumph = '';

  if (!alreadyClaimed) {
    run.claimed = true;
    game.stats.realmClaimedRuns.push(run.runId);
    if (game.stats.realmClaimedRuns.length > 50) {
      game.stats.realmClaimedRuns = game.stats.realmClaimedRuns.slice(-50);
    }

    const give = (id, qty) => {
      if (!qty || qty <= 0) return;
      if (typeof game.addItem === 'function') game.addItem(id, qty);
      else { game.inv = game.inv || {}; game.inv[id] = (game.inv[id] || 0) + qty; }
    };

    // 1) 乾坤保险囊：无论生死 100% 保留！
    for (const [id, qty] of Object.entries(run.sealedItems || {})) {
      if (qty > 0) { give(id, qty); sealedGranted[id] = qty; }
    }

    // 2) 未封存行囊：安全撤离/凯旋 100% 保留；阵亡保留 40%（折损 60%）
    const keepRatio = safeExtract ? 1.0 : 0.40;
    for (const [id, qty] of Object.entries(run.lootBag || {})) {
      const kept = safeExtract ? qty : Math.floor(qty * keepRatio);
      if (kept > 0) { give(id, kept); bagGranted[id] = kept; }
    }

    // 3) 修为结算
    cultGranted = safeExtract ? run.cultEarned : Math.floor(run.cultEarned * keepRatio);
    if (cultGranted > 0 && game.player) {
      game.player.cult = (game.player.cult || 0) + cultGranted;
    }

    // 4) 统计数据与最深纪录
    game.stats.realmRuns = (game.stats.realmRuns || 0) + 1;
    if (victory) {
      game.stats.realmClears = (game.stats.realmClears || 0) + 1;
      triumph = grantTriumph(game);
      game.stats.ach = game.stats.ach || {};
      game.stats.ach.realmClears = (game.stats.ach.realmClears || 0) + 1;
    }
    game.realmBestDepth = Math.max(Number(game.realmBestDepth) || 0, (run.maxDepthReached || 0) + 1);
  }

  // 安全送回宗门并更新血蓝（阵亡不导致游戏失败，保留 50% 气血，同时清理联机倒地态与通知离队）
  if (run.coop && game.multiplayer?.connected) {
    _broadcastCoopAction(game, 'realm_leave', {
      runId: run.runId,
      victory: !!victory,
      safeExtract,
    });
  }
  if (game.player) {
    game.player.downed = false;
    game.player.downedTimer = 0;
    game.player.reviveProgress = 0;
    if (!safeExtract) {
      game.player.hp = Math.max(40, Math.round((game.player.maxHp || 130) * 0.5));
      game.player.invuln = 2.0;
    } else {
      game.player.hp = Math.max(20, Math.min(game.player.maxHp || 130, Math.round(run.hp)));
      game.player.qi = Math.max(0, Math.min(game.player.maxQi || 100, Math.round(run.qi)));
    }
  }

  _removeRealmHud();
  game.secretRealm = null;
  _setMoodSafe(game, game.activeLayer === 'cavern' ? 'cavern' : 'day', 'day');
  _playSfx(game, victory ? 'gong' : (safeExtract ? 'coin' : 'hit'), 'click');

  const summary = {
    runId: run.runId,
    themeId: run.themeId,
    themeName: run.theme.name,
    bossName: run.theme.bossName,
    hardMode: run.hardMode,
    victory: !!victory,
    safeExtract,
    alreadyClaimed,
    depthReached: (run.maxDepthReached || 0) + 1,
    totalLayers: run.totalLayers,
    kills: run.kills,
    sealedGranted,
    bagGranted,
    cultGranted,
    ...(triumph ? { triumph } : {}),
  };

  const totalCore = (sealedGranted.realm_core || 0) + (bagGranted.realm_core || 0);
  if (victory) {
    game.toast?.(`秘境凯旋！斩灭【${run.theme.bossName}】，斩获秘境阵芯×${totalCore} 与海量奇珍！`, 'good');
    game.addLog?.(`秘境大捷：掌门通关【${run.theme.name}${run.hardMode ? '·困难' : ''}】，斩敌 ${run.kills}，收获秘境阵芯×${totalCore}、+${cultGranted} 修为！`, 'gold');
  } else if (safeExtract) {
    game.toast?.(`已从【${run.theme.shortName}】安全撤离，全部战利品已入宗门库！`, 'good');
    game.addLog?.(`秘境撤离：自【${run.theme.name}】第 ${summary.depthReached} 层满载安全归宗。`, 'gold');
  } else {
    game.toast?.('秘境受创脱离！乾坤保险囊珍宝已完整保全，未封存战利品折损 60%。', 'warn');
    game.addLog?.(`秘境脱离：于【${run.theme.name}】第 ${summary.depthReached} 层撤离回宗，保险囊珍宝安然无恙。`, 'warn');
  }

  if (!opts.silent) _showSettlementOverlay(summary);
  try { game.ui?.updateHud?.(); } catch (_) {}
  return summary;
}

/** 调试辅助：一键清场当前秘境房间 */
export function smiteSecretRealmRoom(game) {
  if (!isSecretRealmActive(game)) return false;
  const run = game.secretRealm;
  if (run.enemies.length > 0) {
    for (const en of run.enemies) {
      en.hp = 0;
      run.kills += 1;
      _spawnBurst(game, run, en.x, en.y, '#fde047', 16, 180);
    }
    run.enemies = [];
    _onRoomCleared(game, run, true);
    return true;
  }
  if (run.currentRoom?.type === 'puzzle' && !run.currentRoom.puzzleSolved) {
    for (const pl of run.puzzlePillars) pl.lit = true;
    run.puzzleStep = 5;
    run.currentRoom.puzzleSolved = true;
    if (run.chest) { run.chest.locked = false; run.chest.opened = true; }
    _grantRoomLoot(game, run, 'puzzle', ARENA_W / 2, ARENA_H / 2);
    _onRoomCleared(game, run, false);
    return true;
  }
  return false;
}

// ============================== 存读档快照序列化 ==============================
/**
 * 导出纯 JSON 可序列化的秘境进行中快照（未处于秘境时返回 null）。
 */
export function getSecretRealmSnapshot(game) {
  if (!isSecretRealmActive(game)) return null;
  const run = game.secretRealm;
  const liveEnemies = (run.enemies || [])
    .filter((en) => en && en.hp > 0 && !en._dead)
    .map((en) => ({
      id: en.id,
      kind: en.kind,
      typeId: en.kind,
      isBoss: !!en.isBoss,
      isChild: !!en.isChild,
      x: Math.round(en.x),
      y: Math.round(en.y),
      hp: Math.round(en.hp),
      maxHp: Math.round(en.maxHp),
      shieldHp: Math.round(en.shield || 0),
      shield: Math.round(en.shield || 0),
      phase: en.phase || 1,
      enraged: !!en.enraged,
      burnTimer: Math.round((en.burnTimer || 0) * 100) / 100,
      slowTimer: Math.round((en.slowTimer || 0) * 100) / 100,
      shredTimer: Math.round((en.shredTimer || 0) * 100) / 100,
      shieldUp: !!en.shieldUp,
      shieldCycle: Math.round((en.shieldCycle || 0) * 100) / 100,
      fusing: Math.round((en.fusing || 0) * 100) / 100,
      patternIdx: en.patternIdx || 0,
    }));

  return {
    v: 2,
    runId: run.runId,
    uid: run._uid,
    seed: run.seed,
    themeId: run.themeId,
    hardMode: !!run.hardMode,
    currentRoomId: run.currentRoomId,
    px: Math.round(run.px),
    py: Math.round(run.py),
    facing: Math.round((run.facing || 0) * 100) / 100,
    puzzleStep: run.puzzleStep || 0,
    enemies: liveEnemies,
    rooms: run.rooms.map((r) => ({
      id: r.id,
      cleared: !!r.cleared,
      visited: !!r.visited,
      puzzleSolved: !!r.puzzleSolved,
      chestOpened: !!r.chestOpened,
      altarUsed: !!r.altarUsed,
      restUsed: !!r.restUsed,
    })),
    hp: Math.round(run.hp),
    maxHp: Math.round(run.maxHp),
    qi: Math.round(run.qi),
    maxQi: Math.round(run.maxQi),
    shield: Math.round(run.shield),
    maxShield: Math.round(run.maxShield),
    atkCd: Math.round((run.atkCd || 0) * 100) / 100,
    dashCd: Math.round((run.dashCd || 0) * 100) / 100,
    qCd: Math.round((run.qCd || 0) * 100) / 100,
    starShieldTimer: Math.round((run.starShieldTimer || 0) * 100) / 100,
    blessings: [...run.blessings],
    lootBag: { ...run.lootBag },
    sealedItems: { ...run.sealedItems },
    sealCharges: run.sealCharges,
    depthSealGranted: !!run.depthSealGranted,
    roomsCleared: run.roomsCleared,
    maxDepthReached: run.maxDepthReached,
    kills: run.kills,
    cultEarned: run.cultEarned,
    bossDefeated: !!run.bossDefeated,
    elapsed: Math.round(run.elapsed * 100) / 100,
    claimed: !!run.claimed,
  };
}

/**
 * 从存档快照无损恢复秘境探险。
 */
export function restoreSecretRealm(game, snap) {
  _removeSettlementOverlay();
  if (!game || !snap || typeof snap !== 'object' || !snap.themeId || !Number.isFinite(snap.seed)) return null;
  if (snap.claimed) return null;
  const run = enterSecretRealm(game, snap.themeId, {
    seed: snap.seed,
    hardMode: !!snap.hardMode,
    runId: snap.runId,
    force: true,
    _skipSetup: true,
  });
  if (!run) return null;

  const savedById = Object.fromEntries((snap.rooms || []).map((r) => [r.id, r]));
  for (const r of run.rooms) {
    const sr = savedById[r.id];
    if (!sr) continue;
    r.cleared = !!sr.cleared;
    r.visited = !!sr.visited;
    r.puzzleSolved = !!sr.puzzleSolved;
    r.chestOpened = !!sr.chestOpened;
    r.altarUsed = !!sr.altarUsed;
    r.restUsed = !!sr.restUsed;
  }

  const hasNum = (v) => v !== null && v !== undefined && v !== '' && Number.isFinite(Number(v));
  run.hp = Math.max(1, Math.min(run.maxHp, hasNum(snap.hp) ? Number(snap.hp) : run.maxHp));
  run.qi = Math.max(0, Math.min(run.maxQi, hasNum(snap.qi) ? Number(snap.qi) : run.maxQi));
  run.shield = Math.max(0, Math.min(run.maxShield, hasNum(snap.shield) ? Number(snap.shield) : 0));
  if (hasNum(snap.atkCd)) run.atkCd = Math.max(0, Number(snap.atkCd));
  if (hasNum(snap.dashCd)) run.dashCd = Math.max(0, Number(snap.dashCd));
  if (hasNum(snap.qCd)) run.qCd = Math.max(0, Number(snap.qCd));
  if (hasNum(snap.starShieldTimer)) run.starShieldTimer = Math.max(0, Number(snap.starShieldTimer));
  run.blessings = Array.isArray(snap.blessings) ? snap.blessings.filter((id) => !!BLESSING_BY_ID[id]) : [];
  run.lootBag = snap.lootBag && typeof snap.lootBag === 'object' ? { ...snap.lootBag } : {};
  run.sealedItems = snap.sealedItems && typeof snap.sealedItems === 'object' ? { ...snap.sealedItems } : {};
  run.sealCharges = Math.max(0, Number(snap.sealCharges) || 0);
  run.depthSealGranted = !!snap.depthSealGranted;
  run.roomsCleared = Math.max(0, Number(snap.roomsCleared) || 0);
  run.maxDepthReached = Math.max(0, Number(snap.maxDepthReached) || 0);
  run.kills = Math.max(0, Number(snap.kills) || 0);
  run.cultEarned = Math.max(0, Number(snap.cultEarned) || 0);
  run.bossDefeated = !!snap.bossDefeated;
  run.elapsed = Math.max(0, Number(snap.elapsed) || 0);
  run.claimed = !!snap.claimed;
  if (hasNum(snap.uid)) run._uid = Math.max(run._uid, Math.round(Number(snap.uid)));

  const curRoom = run.rooms.find((r) => r.id === snap.currentRoomId) || run.rooms[0];
  _setupRoom(game, run, curRoom, true, snap);
  // 兜底确保自增 ID 严格大于全部已还原敌人 ID，绝不冲突
  for (const en of run.enemies) {
    const m = /(\d+)$/.exec(String(en?.id || ''));
    if (m && Number(m[1]) >= run._uid) run._uid = Number(m[1]) + 1;
  }
  return run;
}
