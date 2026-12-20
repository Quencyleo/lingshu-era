// 灵枢纪元 · 360° 深空仙舟星舰舰队大战引擎（零外部资源，纯程序化高清像素 60 FPS）
// 适用于 scaleIndex >= 2（恒星系 / 银河星系 / 诸天星海 / 宇宙 / 无尽多元）星域亲征决战。
//
// 公开集成接口：
//   startSpaceBattle(game, targetNode, scaleIndex)
//   updateSpaceBattle(game, dt)
//   renderSpaceBattle(ctx, canvas, game)
//   handleSpaceBattleKeyDown(game, code)
//   handleSpaceBattleMouse(game, type, sx, sy, button)
//   endSpaceBattle(game, victory)
//   smiteSpaceBattle(game)
//   isSpaceBattleActive(game)

import {
  getScaleMeta,
  getCosmicMegastructureCounts,
  calculateCosmicPower,
  ensureCosmicState,
  canAscendScale,
} from './cosmos.js';

// ============================================================================
//  常量与星域主题配色（太阳系 / 银河 / 星海 / 多元宇宙）
// ============================================================================
const ARENA_W = 3400;
const ARENA_H = 2200;
const TWO_PI = Math.PI * 2;

const SCALE_THEMES = [
  // 0: scale 2 恒星系（碧金日冕星云 + 巨型土星光环气态行星）
  {
    id: 'solar',
    badge: '恒星系轨道决战',
    bgTop: '#030814',
    bgBot: '#071826',
    nebulaA: [20, 184, 166],   // 沧澜碧青
    nebulaB: [245, 158, 11],   // 熔金日冕
    nebulaC: [56, 189, 248],   // 天青星尘
    riftColor: '#fde047',
    riftEdge: '#2dd4bf',
    bossTitle: '轨道戴森泰坦母舰',
    bossPrimary: '#334155',
    bossTrim: '#f59e0b',
    bossCore: '#fb7185',
    bossGlow: '#f97316',
    enemyAccent: '#fb923c',
    shieldCol: '#38bdf8',
    megabody: 'ringed_giant',
  },
  // 1: scale 3 银河星系（紫蓝旋臂星云 + 吞星吸积黑洞）
  {
    id: 'galaxy',
    badge: '银河旋臂星海会战',
    bgTop: '#050416',
    bgBot: '#110a2b',
    nebulaA: [99, 102, 241],   // 靛蓝旋臂
    nebulaB: [168, 85, 247],   // 紫微星尘
    nebulaC: [45, 212, 191],   // 灵脉青辉
    riftColor: '#c084fc',
    riftEdge: '#38bdf8',
    bossTitle: '星河天穹无畏泰坦',
    bossPrimary: '#1e1b4b',
    bossTrim: '#a855f7',
    bossCore: '#f43f5e',
    bossGlow: '#c084fc',
    enemyAccent: '#e879f9',
    shieldCol: '#818cf8',
    megabody: 'black_hole',
  },
  // 2: scale 4 诸天星海（湛蓝鎏金星渊 + 双奇点戴森残环）
  {
    id: 'starsea',
    badge: '诸天星海远征决战',
    bgTop: '#030718',
    bgBot: '#140826',
    nebulaA: [14, 165, 233],   // 苍穹星海
    nebulaB: [236, 72, 153],   // 绯紫星瀑
    nebulaC: [250, 204, 21],   // 鸿蒙金辉
    riftColor: '#f472b6',
    riftEdge: '#fde047',
    bossTitle: '诸天虚空星渊巨兽',
    bossPrimary: '#1e293b',
    bossTrim: '#ec4899',
    bossCore: '#fde047',
    bossGlow: '#f43f5e',
    enemyAccent: '#fb7185',
    shieldCol: '#38f9d7',
    megabody: 'dyson_singularity',
  },
  // 3: scale 5+ 宇宙 / 无尽多元（绯金裂隙 + 多元奇点神瞳）
  {
    id: 'multiverse',
    badge: '无尽多元维界终战',
    bgTop: '#090212',
    bgBot: '#1e0619',
    nebulaA: [225, 29, 72],    // 寂灭绯红
    nebulaB: [245, 158, 11],   // 创世鎏金
    nebulaC: [139, 92, 246],   // 鸿蒙紫电
    riftColor: '#fde047',
    riftEdge: '#f43f5e',
    bossTitle: '多元终焉维界主宰',
    bossPrimary: '#260a1e',
    bossTrim: '#fde047',
    bossCore: '#f43f5e',
    bossGlow: '#fbbf24',
    enemyAccent: '#f43f5e',
    shieldCol: '#f472b6',
    megabody: 'multiverse_eye',
  },
];

function getThemeForScale(scaleIndex) {
  const s = Math.max(2, Math.floor(Number(scaleIndex) || 2));
  if (s === 2) return { idx: 0, ...SCALE_THEMES[0] };
  if (s === 3) return { idx: 1, ...SCALE_THEMES[1] };
  if (s === 4) return { idx: 2, ...SCALE_THEMES[2] };
  return { idx: 3, ...SCALE_THEMES[3] };
}

// 数学工具
function clamp(v, lo, hi) { return v < lo ? lo : v > hi ? hi : v; }
function lerp(a, b, t) { return a + (b - a) * t; }
function normAngle(a) {
  while (a > Math.PI) a -= TWO_PI;
  while (a < -Math.PI) a += TWO_PI;
  return a;
}
function lerpAngle(a, b, t) { return a + normAngle(b - a) * clamp(t, 0, 1); }
function distSq(ax, ay, bx, by) { const dx = bx - ax, dy = by - ay; return dx * dx + dy * dy; }
function seededRand(seed) {
  let s = (seed >>> 0) || 1;
  return () => {
    s = (s + 0x6D2B79F5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 点到线段距离（用于激光主炮与死光射线精准命中检测）
function pointToSegmentDistSq(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) return distSq(px, py, x1, y1);
  const t = clamp(((px - x1) * dx + (py - y1) * dy) / lenSq, 0, 1);
  const cx = x1 + t * dx;
  const cy = y1 + t * dy;
  return distSq(px, py, cx, cy);
}

// ============================================================================
//  程序化高清像素战舰 & 泰坦 & 星云离屏精灵缓存（零外部图片依赖）
// ============================================================================
const SPRITE_CACHE = {
  ready: false,
  flagship: null,
  interceptor: null,
  frigate: null,
  cruiser: null,
  qilin_wing: null,
  celestial_sword: null,
  spire_destroyed: null,
  enemies: {},     // keyed by themeIdx
  bosses: {},      // keyed by themeIdx
  spires: {},      // keyed by themeIdx
  nebulas: {},     // keyed by themeIdx
  megabodies: {},  // keyed by themeIdx
};

function makeOffscreen(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  return { c, ctx };
}

function px(ctx, x, y, w, h, col) {
  ctx.fillStyle = col;
  ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h));
}

// 对称像素块（垂直中心线 cy 对称，快速刻画高精度星舰船体）
function symPx(ctx, cy, x, dy, w, h, col) {
  ctx.fillStyle = col;
  const rx = Math.round(x);
  const rw = Math.round(w);
  const rh = Math.round(h);
  ctx.fillRect(rx, Math.round(cy - dy - rh), rw, rh);
  ctx.fillRect(rx, Math.round(cy + dy), rw, rh);
}

// 1) 玩家旗舰：「太初仙舟战列旗舰」 (52×38, 舰首朝右 +X)
function buildFlagshipSprite() {
  const W = 52, H = 38, cy = 19;
  const { c, ctx } = makeOffscreen(W, H);

  // 外翼飞檐仙舟羽翼（玄黑基底 + 鎏金镶边 + 碧玉流光）
  symPx(ctx, cy, 8, 9, 20, 7, '#0f172a');
  symPx(ctx, cy, 10, 10, 17, 5, '#1e293b');
  symPx(ctx, cy, 12, 11, 14, 3, '#0e7490');
  symPx(ctx, cy, 6, 14, 15, 3, '#b45309');
  symPx(ctx, cy, 8, 15, 16, 2, '#facc15');
  symPx(ctx, cy, 18, 13, 14, 2, '#fde047');
  // 羽翼末梢飞檐翘角
  symPx(ctx, cy, 4, 15, 5, 2, '#fef08a');
  symPx(ctx, cy, 24, 12, 10, 3, '#334155');
  symPx(ctx, cy, 28, 11, 8, 2, '#38f9d7');

  // 侧舷双磁轨炮舱
  symPx(ctx, cy, 22, 7, 17, 4, '#1e293b');
  symPx(ctx, cy, 24, 8, 15, 2, '#64748b');
  symPx(ctx, cy, 35, 8, 8, 2, '#22d3ee');
  symPx(ctx, cy, 41, 8, 4, 2, '#ecfeff');

  // 船尾双灵能引擎舱
  symPx(ctx, cy, 3, 4, 9, 5, '#1e293b');
  symPx(ctx, cy, 2, 5, 3, 3, '#38f9d7');
  symPx(ctx, cy, 1, 5, 2, 3, '#ecfeff');
  symPx(ctx, cy, 5, 5, 6, 3, '#334155');
  symPx(ctx, cy, 6, 6, 4, 1, '#facc15');

  // 中央仙舟战列主舰体（瓷白玉甲 + 玄金龙骨）
  px(ctx, 7, cy - 8, 30, 16, '#0f172a');
  px(ctx, 9, cy - 7, 28, 14, '#1e293b');
  px(ctx, 11, cy - 6, 26, 12, '#cbd5e1');
  px(ctx, 13, cy - 5, 24, 10, '#f1f5f9');
  px(ctx, 16, cy - 4, 20, 8, '#ecfeff');

  // 船体鎏金纹饰与朱砂仙舟脊线
  symPx(ctx, cy, 12, 5, 22, 1, '#eab308');
  px(ctx, 10, cy - 2, 8, 4, '#991b1b');
  px(ctx, 11, cy - 1, 6, 2, '#f43f5e');

  // 双龙首飞檐舰首（环抱太初主炮聚能膛）
  symPx(ctx, cy, 34, 3, 13, 4, '#0f172a');
  symPx(ctx, cy, 35, 3, 12, 3, '#e2e8f0');
  symPx(ctx, cy, 37, 4, 11, 2, '#facc15');
  symPx(ctx, cy, 45, 3, 6, 2, '#fef08a');
  symPx(ctx, cy, 49, 2, 3, 2, '#ffffff');
  // 主炮聚能膛口
  px(ctx, 35, cy - 3, 10, 6, '#083344');
  px(ctx, 36, cy - 2, 9, 4, '#06b6d4');
  px(ctx, 38, cy - 1, 8, 2, '#a5f3fc');
  px(ctx, 43, cy - 1, 4, 2, '#ffffff');

  // 中央八卦太极聚灵核心炉
  px(ctx, 19, cy - 4, 10, 8, '#0f172a');
  px(ctx, 20, cy - 3, 8, 6, '#b45309');
  px(ctx, 21, cy - 2, 6, 4, '#fde047');
  px(ctx, 22, cy - 2, 4, 4, '#06b6d4');
  px(ctx, 23, cy - 1, 2, 2, '#ffffff');
  // 舰桥琉璃窗
  px(ctx, 30, cy - 3, 4, 6, '#0e7490');
  px(ctx, 31, cy - 2, 3, 4, '#38f9d7');
  px(ctx, 32, cy - 1, 2, 2, '#ecfeff');

  return c;
}

// 2) 友军截击机：「青冥御剑截击机」 (18×16)
function buildInterceptorSprite() {
  const { c, ctx } = makeOffscreen(18, 16);
  const cy = 8;
  // 飞剑流线羽翼
  symPx(ctx, cy, 3, 2, 7, 4, '#0f172a');
  symPx(ctx, cy, 4, 2, 5, 3, '#0e7490');
  symPx(ctx, cy, 3, 5, 5, 2, '#eab308');
  symPx(ctx, cy, 5, 4, 4, 1, '#38f9d7');
  // 剑刃主机身
  px(ctx, 2, cy - 2, 13, 4, '#0f172a');
  px(ctx, 4, cy - 1, 12, 2, '#e2e8f0');
  px(ctx, 12, cy - 1, 5, 2, '#67e8f9');
  px(ctx, 15, cy - 1, 3, 2, '#ffffff');
  // 驾驶舱灵光与尾焰口
  px(ctx, 7, cy - 1, 3, 2, '#38f9d7');
  px(ctx, 1, cy - 1, 2, 2, '#22d3ee');
  return c;
}

// 3) 友军驱逐舰：「天工灵能驱逐舰」 (26×22)
function buildFrigateSprite() {
  const { c, ctx } = makeOffscreen(26, 22);
  const cy = 11;
  // 双体战舰副翼与磁轨双炮管
  symPx(ctx, cy, 4, 4, 16, 5, '#0f172a');
  symPx(ctx, cy, 5, 5, 13, 3, '#334155');
  symPx(ctx, cy, 7, 6, 10, 2, '#d97706');
  symPx(ctx, cy, 17, 5, 7, 2, '#22d3ee');
  symPx(ctx, cy, 22, 5, 3, 2, '#ecfeff');
  // 中央天工青铜主舱
  px(ctx, 4, cy - 4, 16, 8, '#1e293b');
  px(ctx, 6, cy - 3, 13, 6, '#94a3b8');
  px(ctx, 8, cy - 2, 10, 4, '#e2e8f0');
  px(ctx, 12, cy - 2, 4, 4, '#06b6d4');
  px(ctx, 13, cy - 1, 2, 2, '#ffffff');
  // 舰首撞角与推进口
  px(ctx, 18, cy - 2, 5, 4, '#facc15');
  px(ctx, 21, cy - 1, 3, 2, '#fef08a');
  symPx(ctx, cy, 2, 2, 3, 2, '#38f9d7');
  return c;
}

// 4) 友军战列舰：「玄武无畏战列舰」 (34×26)
function buildCruiserSprite() {
  const { c, ctx } = makeOffscreen(34, 26);
  const cy = 13;
  // 玄武厚重龟甲舷侧
  symPx(ctx, cy, 5, 6, 20, 6, '#0f172a');
  symPx(ctx, cy, 6, 7, 18, 4, '#155e75');
  symPx(ctx, cy, 8, 8, 14, 2, '#eab308');
  // 琥珀鱼雷发射井
  symPx(ctx, cy, 13, 7, 4, 2, '#f59e0b');
  symPx(ctx, cy, 19, 7, 4, 2, '#fde047');
  // 主舰体装甲甲板
  px(ctx, 4, cy - 6, 25, 12, '#0f172a');
  px(ctx, 6, cy - 5, 22, 10, '#334155');
  px(ctx, 8, cy - 4, 19, 8, '#64748b');
  px(ctx, 10, cy - 3, 15, 6, '#cbd5e1');
  // 鎏金破阵舰首
  px(ctx, 25, cy - 4, 6, 8, '#b45309');
  px(ctx, 27, cy - 3, 5, 6, '#facc15');
  px(ctx, 30, cy - 2, 4, 4, '#fef08a');
  // 中央灵能核心与三联喷口
  px(ctx, 14, cy - 2, 6, 4, '#0891b2');
  px(ctx, 15, cy - 1, 4, 2, '#38f9d7');
  px(ctx, 2, cy - 4, 3, 2, '#38f9d7');
  px(ctx, 2, cy - 1, 3, 2, '#facc15');
  px(ctx, 2, cy + 2, 3, 2, '#38f9d7');
  return c;
}

// 5) 友军灵兽星际僚机：「金甲机甲麒麟僚机」 (24×20)
function buildQilinWingSprite() {
  const { c, ctx } = makeOffscreen(24, 20);
  const cy = 10;
  // 展开的金焰机甲双翼
  symPx(ctx, cy, 4, 3, 12, 6, '#78350f');
  symPx(ctx, cy, 5, 4, 11, 4, '#f59e0b');
  symPx(ctx, cy, 7, 5, 9, 2, '#fde047');
  symPx(ctx, cy, 3, 7, 6, 2, '#fef08a');
  // 金甲麒麟机身与碧玉龙角
  px(ctx, 5, cy - 3, 14, 6, '#92400e');
  px(ctx, 7, cy - 2, 12, 4, '#fbbf24');
  px(ctx, 16, cy - 2, 6, 4, '#fef08a');
  px(ctx, 20, cy - 1, 3, 2, '#ffffff');
  // 碧玉核心与双瞳
  px(ctx, 11, cy - 2, 4, 4, '#0d9488');
  px(ctx, 12, cy - 1, 2, 2, '#5eead4');
  symPx(ctx, cy, 17, 1, 2, 1, '#38f9d7');
  // 尾焰鬃毛
  px(ctx, 1, cy - 2, 4, 4, '#f97316');
  px(ctx, 2, cy - 1, 3, 2, '#fde047');
  return c;
}

// 6) 「降维剑域」36柄巨型星辰飞剑精灵 (36×12)
function buildCelestialSwordSprite() {
  const { c, ctx } = makeOffscreen(36, 12);
  const cy = 6;
  // 剑格护手（紫金）
  px(ctx, 6, cy - 5, 3, 10, '#a855f7');
  px(ctx, 7, cy - 4, 2, 8, '#fde047');
  // 剑柄与剑穗灵珠
  px(ctx, 1, cy - 1, 6, 2, '#f59e0b');
  px(ctx, 0, cy - 2, 2, 4, '#38f9d7');
  // 璀璨巨剑剑身
  px(ctx, 9, cy - 3, 20, 6, '#7c3aed');
  px(ctx, 10, cy - 2, 21, 4, '#38bdf8');
  px(ctx, 11, cy - 1, 23, 2, '#ecfeff');
  px(ctx, 31, cy - 1, 5, 2, '#ffffff');
  return c;
}

// 7) 敌方星舰三舰种（按星域主题动态配色）
function buildEnemySpritesForTheme(theme) {
  const accent = theme.enemyAccent;
  const trim = theme.bossTrim;
  const core = theme.bossCore;

  // 敌方截击机：虚空噬星蜂舰 (18×16)
  const f = makeOffscreen(18, 16);
  {
    const cy = 8;
    symPx(ctxOf(f), cy, 6, 3, 10, 4, '#09090b');
    symPx(ctxOf(f), cy, 8, 4, 9, 2, '#3f1d38');
    symPx(ctxOf(f), cy, 11, 5, 7, 2, accent);
    px(ctxOf(f), 3, cy - 3, 10, 6, '#18181b');
    px(ctxOf(f), 5, cy - 2, 8, 4, '#4c1d95');
    px(ctxOf(f), 8, cy - 1, 4, 2, core);
    px(ctxOf(f), 11, cy - 1, 3, 2, '#ffffff');
    px(ctxOf(f), 1, cy - 1, 3, 2, accent);
  }

  // 敌方导弹护卫舰：熵寂毁灭护卫舰 (24×20)
  const v = makeOffscreen(24, 20);
  {
    const cy = 10;
    symPx(ctxOf(v), cy, 5, 4, 14, 5, '#09090b');
    symPx(ctxOf(v), cy, 7, 5, 12, 3, '#27272a');
    symPx(ctxOf(v), cy, 12, 6, 8, 2, trim);
    symPx(ctxOf(v), cy, 16, 4, 6, 2, core);
    px(ctxOf(v), 3, cy - 4, 17, 8, '#18181b');
    px(ctxOf(v), 6, cy - 3, 14, 6, '#3f3f46');
    px(ctxOf(v), 12, cy - 2, 8, 4, accent);
    px(ctxOf(v), 18, cy - 1, 5, 2, '#fecdd3');
    px(ctxOf(v), 1, cy - 2, 3, 4, core);
  }

  // 敌方重型巡洋舰：暗物质重炮巡洋舰 (30×24)
  const cr = makeOffscreen(30, 24);
  {
    const cy = 12;
    symPx(ctxOf(cr), cy, 4, 5, 20, 6, '#09090b');
    symPx(ctxOf(cr), cy, 6, 6, 17, 4, '#1f2937');
    symPx(ctxOf(cr), cy, 9, 7, 13, 2, trim);
    symPx(ctxOf(cr), cy, 18, 5, 9, 2, accent);
    px(ctxOf(cr), 3, cy - 6, 23, 12, '#111827');
    px(ctxOf(cr), 5, cy - 5, 20, 10, '#374151');
    px(ctxOf(cr), 8, cy - 3, 16, 6, '#1e1b4b');
    px(ctxOf(cr), 12, cy - 2, 8, 4, core);
    px(ctxOf(cr), 14, cy - 1, 4, 2, '#ffffff');
    px(ctxOf(cr), 24, cy - 3, 5, 6, accent);
    px(ctxOf(cr), 27, cy - 1, 3, 2, '#ffffff');
    symPx(ctxOf(cr), cy, 1, 2, 3, 3, core);
  }

  return { fighter: f.c, corvette: v.c, cruiser: cr.c };
}

function ctxOf(pair) { return pair.ctx; }

// 8) Boss 可破坏轨道炮塔 (22×22) 与 焦黑残骸
function buildBossSpireSprite(theme) {
  const { c, ctx } = makeOffscreen(22, 22);
  const cx = 11, cy = 11;
  // 八角炮塔基座
  px(ctx, 3, 3, 16, 16, '#09090b');
  px(ctx, 4, 4, 14, 14, '#1e293b');
  px(ctx, 5, 5, 12, 12, '#334155');
  px(ctx, 6, 6, 10, 10, theme.bossTrim);
  px(ctx, 7, 7, 8, 8, '#0f172a');
  // 炮管（朝右 +X）
  px(ctx, 11, cy - 3, 10, 6, '#1e293b');
  px(ctx, 12, cy - 2, 9, 4, '#64748b');
  px(ctx, 15, cy - 1, 7, 2, theme.bossCore);
  px(ctx, 19, cy - 1, 3, 2, '#ffffff');
  // 中央充能核心
  px(ctx, cx - 2, cy - 2, 4, 4, theme.bossCore);
  px(ctx, cx - 1, cy - 1, 2, 2, '#ffffff');
  return c;
}

function buildDestroyedSpireSprite() {
  const { c, ctx } = makeOffscreen(22, 22);
  px(ctx, 4, 4, 14, 14, '#09090b');
  px(ctx, 5, 5, 12, 12, '#1c1917');
  px(ctx, 7, 7, 8, 8, '#0c0a09');
  px(ctx, 8, 9, 3, 2, '#dc2626');
  px(ctx, 11, 7, 2, 3, '#f97316');
  px(ctx, 9, 11, 4, 2, '#7f1d1d');
  return c;
}

// 9) 巨型 140×140 轨道戴森泰坦 / 多元虚空星穹母舰主体（像素级精绘多层巨舰）
function buildBossHullSprite(theme) {
  const S = 140;
  const cx = 70, cy = 70;
  const { c, ctx } = makeOffscreen(S, S);

  // 按像素圆环绘制厚重八角戴森巨舰装甲
  for (let y = 0; y < S; y++) {
    for (let x = 0; x < S; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const r = Math.hypot(dx, dy);
      const ang = Math.atan2(dy, dx);
      // 6/8 重对称星堡轮廓调制
      const oct = Math.cos(ang * 6) * 4.5 + Math.cos(ang * 12) * 1.8;
      const effR = r - oct;

      if (effR > 63) continue;

      // 镂空装甲通风槽（展现精密机械戴森结构）
      const spoke = Math.abs(Math.sin(ang * 3));
      const inGap = effR > 40 && effR < 49 && spoke > 0.24 && spoke < 0.78;
      if (inGap) {
        // 内部发光能量导轨网格
        if ((x + y) % 6 === 0 && effR > 43 && effR < 46) {
          ctx.fillStyle = theme.bossGlow;
          ctx.fillRect(x, y, 1, 1);
        }
        continue;
      }

      let col = theme.bossPrimary;

      // 最外层玄铁暗影护边
      if (effR > 59.5) {
        col = '#09090b';
      } else if (effR > 56.5) {
        // 鎏金/紫金重甲外圈
        col = ((Math.floor(ang * 12 / Math.PI) & 1) === 0) ? theme.bossTrim : '#475569';
      } else if (effR > 49) {
        // 外环装甲板（明暗像素斜角）
        const shade = (dx + dy) < 0 ? '#334155' : theme.bossPrimary;
        col = ((x % 8 === 0) || (y % 8 === 0)) ? '#0f172a' : shade;
        // 能量脉冲导轨
        if (Math.abs(effR - 53) < 1.1) col = theme.bossGlow;
      } else if (effR > 36) {
        // 支撑主辐射龙骨肋条
        col = spoke <= 0.24 ? '#475569' : '#1e293b';
        if (spoke < 0.08) col = theme.bossTrim;
      } else if (effR > 32) {
        // 中环星炉能量环
        col = '#09090b';
        if (effR > 33 && effR < 35) col = theme.bossTrim;
      } else if (effR > 21) {
        // 内层星穹核心护盾甲
        const radial = Math.abs(Math.sin(ang * 6));
        col = radial < 0.14 ? theme.bossTrim : ((dx - dy) < 0 ? '#334155' : '#1e1b4b');
        if (Math.abs(effR - 26) < 1.2 && radial > 0.2) col = theme.bossCore;
      } else if (effR > 16) {
        // 奇点核心围环
        col = '#09090b';
        if (effR > 17.5 && effR < 19.5) col = theme.bossGlow;
      } else if (effR > 9) {
        // 炽热奇点星核外层
        col = theme.bossCore;
      } else if (effR > 4.5) {
        col = '#fde047';
      } else {
        col = '#ffffff';
      }

      ctx.fillStyle = col;
      ctx.fillRect(x, y, 1, 1);
    }
  }

  // 6 个炮塔挂载堡垒加固圈（与 6 座可破坏轨道炮塔精确对齐 r = 54）
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const bx = Math.round(cx + Math.cos(a) * 54);
    const by = Math.round(cy + Math.sin(a) * 54);
    px(ctx, bx - 9, by - 9, 18, 18, '#09090b');
    px(ctx, bx - 7, by - 7, 14, 14, '#1e293b');
    px(ctx, bx - 5, by - 5, 10, 10, theme.bossTrim);
    px(ctx, bx - 3, by - 3, 6, 6, '#0f172a');
  }

  // 舰桥灯窗与符文亮点
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6 + Math.PI / 12;
    const lx = Math.round(cx + Math.cos(a) * 29);
    const ly = Math.round(cy + Math.sin(a) * 29);
    px(ctx, lx - 1, ly - 1, 3, 3, '#ecfeff');
  }

  return c;
}

// 10) 像素星云背景缓存（240×140 像素点阵抖动放大渲染，极高颜值且 0 帧率开销）
function buildNebulaBackdrop(theme) {
  const W = 240, H = 140;
  const { c, ctx } = makeOffscreen(W, H);
  const rand = seededRand(8801 + theme.idx * 733);

  // 生成 9 团星云云核
  const blobs = [];
  const cols = [theme.nebulaA, theme.nebulaB, theme.nebulaC];
  for (let i = 0; i < 10; i++) {
    blobs.push({
      x: (0.1 + rand() * 0.8) * W,
      y: (0.12 + rand() * 0.76) * H,
      rx: 28 + rand() * 52,
      ry: 16 + rand() * 34,
      col: cols[i % cols.length],
      str: 0.28 + rand() * 0.32,
      rot: (rand() - 0.5) * 1.4,
    });
  }

  // 4×4 Bayer 像素抖动矩阵，呈现出绝美的高级像素星云质感
  const bayer = [
    [0, 8, 2, 10],
    [12, 4, 14, 6],
    [3, 11, 1, 9],
    [15, 7, 13, 5],
  ];

  const img = ctx.createImageData(W, H);
  const data = img.data;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let rSum = 0, gSum = 0, bSum = 0, aSum = 0;
      for (let i = 0; i < blobs.length; i++) {
        const b = blobs[i];
        const dx = x - b.x;
        const dy = y - b.y;
        const cs = Math.cos(b.rot), sn = Math.sin(b.rot);
        const lx = (dx * cs - dy * sn) / b.rx;
        const ly = (dx * sn + dy * cs) / b.ry;
        const d2 = lx * lx + ly * ly;
        if (d2 >= 1.5) continue;
        // 叠合波纹丝缕
        const wave = 0.75 + 0.25 * Math.sin(lx * 3.8 + ly * 2.6 + i);
        const fall = Math.max(0, 1 - d2 * 0.72);
        const w = fall * fall * b.str * wave;
        rSum += b.col[0] * w;
        gSum += b.col[1] * w;
        bSum += b.col[2] * w;
        aSum += w;
      }
      const dither = (bayer[y & 3][x & 3] / 16) * 0.08;
      const alpha = clamp((aSum - 0.06 + dither), 0, 0.72);
      const quant = Math.floor(alpha * 7) / 7;
      const idx = (y * W + x) * 4;
      if (quant > 0.04 && aSum > 0.01) {
        data[idx] = clamp(Math.round(rSum / aSum), 0, 255);
        data[idx + 1] = clamp(Math.round(gSum / aSum), 0, 255);
        data[idx + 2] = clamp(Math.round(bSum / aSum), 0, 255);
        data[idx + 3] = Math.round(quant * 155);
      }
    }
  }
  ctx.putImageData(img, 0, 0);
  return c;
}

// 11) 宇宙奇观巨体像素图（巨型光环气态行星 / 吞星黑洞 / 双奇点戴森环 / 多元神瞳）
function buildMegabodySprite(theme) {
  const S = 220;
  const cx = 110, cy = 110;
  const { c, ctx } = makeOffscreen(S, S);

  if (theme.megabody === 'ringed_giant') {
    // 后半环（被行星遮挡的金色光环）
    drawPixelRing(ctx, cx, cy, 98, 28, -0.28, true, '#b45309', '#f59e0b', '#fef08a');
    // 巨型像素条纹气态行星球体
    const R = 52;
    for (let y = cy - R; y <= cy + R; y++) {
      for (let x = cx - R; x <= cx + R; x++) {
        const dx = x - cx, dy = y - cy;
        const d = Math.hypot(dx, dy);
        if (d > R) continue;
        // 阴影新月光照（左上方恒星光照）
        const light = (-dx * 0.68 - dy * 0.45) / R;
        const band = Math.sin((dy + Math.sin(dx * 0.14) * 3) * 0.34);
        let col;
        if (light < -0.35) col = '#071524';
        else if (light < -0.05) col = band > 0 ? '#0f3649' : '#164e63';
        else if (light < 0.32) col = band > 0.2 ? '#0d9488' : band < -0.2 ? '#d97706' : '#0891b2';
        else col = band > 0.15 ? '#5eead4' : '#fde047';
        // 边缘大气辉光
        if (d > R - 2.4 && light > -0.1) col = '#67e8f9';
        ctx.fillStyle = col;
        ctx.fillRect(x, y, 1, 1);
      }
    }
    // 前半环（凌越行星前方的璀璨光环）
    drawPixelRing(ctx, cx, cy, 98, 28, -0.28, false, '#d97706', '#facc15', '#fef9c3');
  } else if (theme.megabody === 'black_hole') {
    // 引力透镜外环与旋涡吸积盘（后半）
    drawPixelRing(ctx, cx, cy, 102, 32, -0.22, true, '#7c3aed', '#f97316', '#fde047');
    // 极轴相对论能量喷流
    px(ctx, cx - 3, 6, 6, 98, 'rgba(168,85,247,0.34)');
    px(ctx, cx - 1, 10, 2, 92, 'rgba(224,242,254,0.75)');
    px(ctx, cx - 3, 116, 6, 98, 'rgba(168,85,247,0.34)');
    px(ctx, cx - 1, 118, 2, 92, 'rgba(224,242,254,0.75)');
    // 引力透镜上下弯曲光子弧
    for (let y = cy - 48; y <= cy + 48; y++) {
      for (let x = cx - 48; x <= cx + 48; x++) {
        const d = Math.hypot(x - cx, y - cy);
        if (d > 46) continue;
        if (d < 30) {
          ctx.fillStyle = '#020108';
          ctx.fillRect(x, y, 1, 1);
        } else if (d < 33.5) {
          ctx.fillStyle = '#fef08a';
          ctx.fillRect(x, y, 1, 1);
        } else if (d < 38) {
          ctx.fillStyle = ((x + y) & 1) ? '#f97316' : '#c084fc';
          ctx.fillRect(x, y, 1, 1);
        } else if (((x ^ y) & 3) === 0) {
          ctx.fillStyle = '#6366f1';
          ctx.fillRect(x, y, 1, 1);
        }
      }
    }
    // 前半炽热吸积盘
    drawPixelRing(ctx, cx, cy, 102, 32, -0.22, false, '#ea580c', '#fbbf24', '#ffffff');
  } else if (theme.megabody === 'dyson_singularity') {
    // 诸天星海：破碎戴森巨环环抱双星蓝金奇点
    drawPixelRing(ctx, cx, cy, 96, 36, 0.32, true, '#0369a1', '#38bdf8', '#fde047');
    drawPixelRing(ctx, cx, cy, 80, 74, -0.5, true, '#831843', '#ec4899', '#fbcfe8');
    for (let y = cy - 40; y <= cy + 40; y++) {
      for (let x = cx - 40; x <= cx + 40; x++) {
        const d = Math.hypot(x - cx, y - cy);
        if (d > 38) continue;
        let col = '#020617';
        if (d < 16) col = '#ffffff';
        else if (d < 23) col = '#38f9d7';
        else if (d < 30) col = ((x + y) & 1) ? '#0ea5e9' : '#facc15';
        else if (((x + y) & 2) === 0) col = '#ec4899';
        else continue;
        ctx.fillStyle = col;
        ctx.fillRect(x, y, 1, 1);
      }
    }
    drawPixelRing(ctx, cx, cy, 96, 36, 0.32, false, '#0284c7', '#38f9d7', '#fef08a');
  } else {
    // 多元宇宙：绯金多元奇点神瞳
    drawPixelRing(ctx, cx, cy, 102, 34, -0.24, true, '#9f1239', '#f43f5e', '#fde047');
    drawPixelRing(ctx, cx, cy, 92, 34, 0.45, true, '#581c87', '#a855f7', '#fef08a');
    for (let y = cy - 44; y <= cy + 44; y++) {
      for (let x = cx - 44; x <= cx + 44; x++) {
        const dx = x - cx, dy = y - cy;
        const d = Math.hypot(dx, dy);
        if (d > 42) continue;
        // 竖瞳奇点缝隙
        const slit = Math.abs(dx) * 2.4 + Math.abs(dy) * 0.45;
        let col;
        if (slit < 10 && d < 24) col = '#05010a';
        else if (d < 20) col = '#fef08a';
        else if (d < 29) col = ((x + y) & 1) ? '#f43f5e' : '#f59e0b';
        else if (d < 36) col = '#7c3aed';
        else if (((x ^ y) & 3) === 0) col = '#fb7185';
        else continue;
        ctx.fillStyle = col;
        ctx.fillRect(x, y, 1, 1);
      }
    }
    drawPixelRing(ctx, cx, cy, 102, 34, -0.24, false, '#e11d48', '#fbbf24', '#ffffff');
  }
  return c;
}

function drawPixelRing(ctx, cx, cy, rx, ry, rot, backHalf, colOuter, colMid, colInner) {
  const cs = Math.cos(rot), sn = Math.sin(rot);
  for (let i = 0; i < 360; i++) {
    const a = (i / 360) * TWO_PI;
    const isBack = Math.sin(a) < 0;
    if (isBack !== backHalf) continue;
    for (let layer = 0; layer < 14; layer++) {
      const f = 0.68 + layer * 0.025;
      if (layer === 5 || layer === 10) continue; // 卡西尼星环缝隙
      const lx = Math.cos(a) * rx * f;
      const ly = Math.sin(a) * ry * f;
      const pxX = Math.round(cx + lx * cs - ly * sn);
      const pxY = Math.round(cy + lx * sn + ly * cs);
      ctx.fillStyle = layer < 4 ? colInner : layer < 9 ? colMid : colOuter;
      ctx.fillRect(pxX, pxY, 1, 1);
    }
  }
}

function ensureSprites(theme) {
  if (!SPRITE_CACHE.ready) {
    SPRITE_CACHE.flagship = buildFlagshipSprite();
    SPRITE_CACHE.interceptor = buildInterceptorSprite();
    SPRITE_CACHE.frigate = buildFrigateSprite();
    SPRITE_CACHE.cruiser = buildCruiserSprite();
    SPRITE_CACHE.qilin_wing = buildQilinWingSprite();
    SPRITE_CACHE.celestial_sword = buildCelestialSwordSprite();
    SPRITE_CACHE.spire_destroyed = buildDestroyedSpireSprite();
    SPRITE_CACHE.ready = true;
  }
  const k = theme.idx;
  if (!SPRITE_CACHE.enemies[k]) SPRITE_CACHE.enemies[k] = buildEnemySpritesForTheme(theme);
  if (!SPRITE_CACHE.bosses[k]) SPRITE_CACHE.bosses[k] = buildBossHullSprite(theme);
  if (!SPRITE_CACHE.spires[k]) SPRITE_CACHE.spires[k] = buildBossSpireSprite(theme);
  if (!SPRITE_CACHE.nebulas[k]) SPRITE_CACHE.nebulas[k] = buildNebulaBackdrop(theme);
  if (!SPRITE_CACHE.megabodies[k]) SPRITE_CACHE.megabodies[k] = buildMegabodySprite(theme);
}

// ============================================================================
//  独立轻量太空战 HUD 样式注入与 DOM 管理（退出时彻底销毁清理）
// ============================================================================
const HUD_STYLE_ID = 'spaceBattleStyle';
const HUD_DOM_ID = 'spaceBattleHud';

function injectHudStyles() {
  if (document.getElementById(HUD_STYLE_ID)) return;
  const style = document.createElement('style');
  style.id = HUD_STYLE_ID;
  style.textContent = `
body.space-battle-active #topLeftHud,
body.space-battle-active #topRightHud,
body.space-battle-active #vitalBars,
body.space-battle-active #bottomHud,
body.space-battle-active #siegeRibbon,
body.space-battle-active #cavernRibbon,
body.space-battle-active #fishingWidget {
  display: none !important;
}
#spaceBattleHud {
  position: fixed;
  inset: 0;
  z-index: 48;
  pointer-events: none;
  font-family: "Microsoft YaHei", "PingFang SC", system-ui, sans-serif;
  color: #e2e8f0;
  user-select: none;
}
.sb-panel {
  pointer-events: auto;
  background: linear-gradient(160deg, rgba(6, 13, 28, 0.86), rgba(10, 20, 42, 0.78));
  border: 1px solid rgba(56, 249, 215, 0.34);
  box-shadow: 0 6px 24px rgba(0, 0, 0, 0.55), inset 0 0 12px rgba(56, 249, 215, 0.08);
  border-radius: 10px;
  backdrop-filter: blur(6px);
}
/* 顶部中央：泰坦母舰血盾巨条 */
.sb-boss-wrap {
  position: absolute;
  top: 12px;
  left: 50%;
  transform: translateX(-50%);
  width: min(560px, 52vw);
  padding: 8px 14px 9px;
  border-color: rgba(244, 63, 94, 0.48);
  box-shadow: 0 8px 28px rgba(0, 0, 0, 0.65), 0 0 18px rgba(244, 63, 94, 0.16);
}
.sb-boss-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  margin-bottom: 5px;
  font-size: 13px;
}
.sb-boss-name {
  font-weight: 800;
  color: #fef08a;
  letter-spacing: 0.6px;
  text-shadow: 0 0 10px rgba(250, 204, 21, 0.45);
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
.sb-boss-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 11px;
  color: #cbd5e1;
  flex-shrink: 0;
}
.sb-pill {
  padding: 1px 7px;
  border-radius: 99px;
  background: rgba(244, 63, 94, 0.22);
  border: 1px solid rgba(251, 113, 133, 0.42);
  color: #fecdd3;
  font-weight: 700;
}
.sb-bar-track {
  position: relative;
  height: 15px;
  background: rgba(15, 23, 42, 0.92);
  border: 1px solid rgba(148, 163, 184, 0.28);
  border-radius: 5px;
  overflow: hidden;
}
.sb-bar-track.sm { height: 13px; margin-top: 4px; }
.sb-bar-fill {
  height: 100%;
  transition: width 0.08s linear;
}
.sb-bar-boss-hp {
  background: linear-gradient(90deg, #991b1b, #ef4444 55%, #f59e0b);
  box-shadow: 0 0 10px rgba(239, 68, 68, 0.55);
}
.sb-bar-boss-sh {
  background: linear-gradient(90deg, #0284c7, #38bdf8 60%, #a5f3fc);
  box-shadow: 0 0 8px rgba(56, 189, 248, 0.65);
}
.sb-bar-text {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 10px;
  line-height: 1;
  font-weight: 700;
  color: #ffffff;
  text-shadow: 0 1px 2px #000, 0 0 4px rgba(0, 0, 0, 0.85);
}
.sb-boss-warn {
  margin-top: 4px;
  text-align: center;
  font-size: 11px;
  font-weight: 700;
  color: #fda4af;
  letter-spacing: 0.5px;
  min-height: 15px;
}
/* 左上角：旗舰血盾 + 舰队数 + 曲率撤离 */
.sb-fleet-wrap {
  position: absolute;
  top: 12px;
  left: 14px;
  width: 248px;
  padding: 9px 11px;
}
.sb-fleet-top {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 6px;
}
.sb-flag-title {
  font-size: 12.5px;
  font-weight: 800;
  color: #38f9d7;
  text-shadow: 0 0 8px rgba(56, 249, 215, 0.4);
}
.sb-retreat-btn {
  pointer-events: auto;
  cursor: pointer;
  background: linear-gradient(135deg, rgba(190, 18, 60, 0.85), rgba(136, 19, 55, 0.92));
  color: #ffe4e6;
  border: 1px solid rgba(251, 113, 133, 0.65);
  border-radius: 6px;
  padding: 2px 8px;
  font-size: 11px;
  font-weight: 700;
  transition: transform 0.12s, filter 0.12s;
}
.sb-retreat-btn:hover { transform: scale(1.04); filter: brightness(1.18); }
.sb-bar-flag-hp {
  background: linear-gradient(90deg, #059669, #34d399 60%, #a7f3d0);
}
.sb-bar-flag-sh {
  background: linear-gradient(90deg, #0891b2, #22d3ee 60%, #cffafe);
}
.sb-fleet-counts {
  margin-top: 7px;
  padding-top: 6px;
  border-top: 1px solid rgba(148, 163, 184, 0.2);
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 11.5px;
}
.sb-ally-cnt { color: #5eead4; font-weight: 700; }
.sb-enemy-cnt { color: #fda4af; font-weight: 700; }
.sb-order-tag {
  margin-top: 4px;
  font-size: 11px;
  color: #fde68a;
  display: flex;
  justify-content: space-between;
}
/* 底部中央：旗舰星际技能条 */
.sb-skills-wrap {
  position: absolute;
  bottom: 14px;
  left: 50%;
  transform: translateX(-50%);
  display: flex;
  align-items: stretch;
  gap: 6px;
  padding: 6px 9px;
  max-width: 96vw;
}
.sb-skill-btn {
  pointer-events: auto;
  cursor: pointer;
  position: relative;
  overflow: hidden;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  min-width: 82px;
  padding: 5px 8px;
  border-radius: 7px;
  border: 1px solid rgba(148, 163, 184, 0.34);
  background: rgba(15, 23, 42, 0.84);
  color: #e2e8f0;
  font-size: 11px;
  line-height: 1.25;
  transition: transform 0.1s, border-color 0.15s, box-shadow 0.15s;
}
.sb-skill-btn:hover { transform: translateY(-2px); border-color: #fde047; }
.sb-skill-btn.ready {
  border-color: rgba(56, 249, 215, 0.65);
  box-shadow: 0 0 10px rgba(56, 249, 215, 0.22);
}
.sb-skill-btn.ult-ready {
  border-color: rgba(250, 204, 21, 0.85);
  box-shadow: 0 0 14px rgba(250, 204, 21, 0.36);
}
.sb-skill-btn.on-cd {
  opacity: 0.62;
  border-color: rgba(100, 116, 139, 0.35);
}
.sb-skill-key {
  font-size: 10px;
  font-weight: 800;
  color: #fde047;
  letter-spacing: 0.4px;
}
.sb-skill-name {
  font-size: 11px;
  font-weight: 700;
  color: #f1f5f9;
  white-space: nowrap;
}
.sb-skill-cd {
  position: absolute;
  bottom: 0;
  left: 0;
  height: 3px;
  background: linear-gradient(90deg, #38f9d7, #fde047);
  transition: width 0.08s linear;
}
.sb-skill-timer {
  position: absolute;
  inset: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  background: rgba(2, 6, 23, 0.82);
  color: #fef08a;
  font-weight: 800;
  font-size: 13px;
  text-shadow: 0 0 6px rgba(250, 204, 21, 0.55);
}
`;
  document.head.appendChild(style);
}

function mountSpaceBattleHud(game, sb) {
  injectHudStyles();
  removeSpaceBattleHud();
  document.body.classList.add('space-battle-active');

  const root = document.createElement('div');
  root.id = HUD_DOM_ID;
  root.innerHTML = `
    <div class="sb-panel sb-boss-wrap">
      <div class="sb-boss-head">
        <span class="sb-boss-name" id="sbBossName"></span>
        <span class="sb-boss-meta">
          <span class="sb-pill" id="sbScaleBadge"></span>
          <span id="sbSpireCount">炮塔 6/6</span>
        </span>
      </div>
      <div class="sb-bar-track">
        <div class="sb-bar-fill sb-bar-boss-hp" id="sbBossHpFill" style="width:100%"></div>
        <div class="sb-bar-text" id="sbBossHpText"></div>
      </div>
      <div class="sb-bar-track sm">
        <div class="sb-bar-fill sb-bar-boss-sh" id="sbBossShFill" style="width:100%"></div>
        <div class="sb-bar-text" id="sbBossShText"></div>
      </div>
      <div class="sb-boss-warn" id="sbBossWarn"></div>
    </div>

    <div class="sb-panel sb-fleet-wrap">
      <div class="sb-fleet-top">
        <span class="sb-flag-title" id="sbFlagTitle">🚀 太初仙舟战列旗舰</span>
        <button class="sb-retreat-btn" id="sbBtnRetreat" type="button">🚩 曲率撤离</button>
      </div>
      <div class="sb-bar-track">
        <div class="sb-bar-fill sb-bar-flag-hp" id="sbFlagHpFill" style="width:100%"></div>
        <div class="sb-bar-text" id="sbFlagHpText"></div>
      </div>
      <div class="sb-bar-track sm">
        <div class="sb-bar-fill sb-bar-flag-sh" id="sbFlagShFill" style="width:100%"></div>
        <div class="sb-bar-text" id="sbFlagShText"></div>
      </div>
      <div class="sb-fleet-counts">
        <span class="sb-ally-cnt" id="sbAllyCnt">友军舰队 0</span>
        <span class="sb-enemy-cnt" id="sbEnemyCnt">敌方星舰 0</span>
      </div>
      <div class="sb-order-tag">
        <span id="sbOrderLabel">阵型：全舰突击 [X]</span>
        <span id="sbGodTag"></span>
      </div>
    </div>

    <div class="sb-panel sb-skills-wrap">
      <button class="sb-skill-btn ready" id="sbSkillLmb" type="button" title="按住左键持续齐射磁轨与青冥飞剑">
        <span class="sb-skill-key">[左键]</span>
        <span class="sb-skill-name">磁轨/飞剑齐射</span>
        <div class="sb-skill-cd" style="width:100%"></div>
      </button>
      <button class="sb-skill-btn ready" id="sbSkillRmb" type="button" title="右键或Shift向光标方向曲率瞬移（含无敌闪避帧）">
        <span class="sb-skill-key">[右键]</span>
        <span class="sb-skill-name">曲率瞬移</span>
        <div class="sb-skill-cd" id="sbCdBarRmb" style="width:100%"></div>
        <div class="sb-skill-timer" id="sbCdTxtRmb" style="display:none"></div>
      </button>
      <button class="sb-skill-btn ult-ready" id="sbSkillQ" type="button" title="蓄力0.4秒释放贯穿全屏的48px金青太初歼星主炮">
        <span class="sb-skill-key">[Q]</span>
        <span class="sb-skill-name">太初歼星主炮</span>
        <div class="sb-skill-cd" id="sbCdBarQ" style="width:100%"></div>
        <div class="sb-skill-timer" id="sbCdTxtQ" style="display:none"></div>
      </button>
      <button class="sb-skill-btn ult-ready" id="sbSkillE" type="button" title="紫金降维波动清空全屏敌弹并唤出36柄巨型星辰飞剑齐袭">
        <span class="sb-skill-key">[E]</span>
        <span class="sb-skill-name">降维剑域</span>
        <div class="sb-skill-cd" id="sbCdBarE" style="width:100%"></div>
        <div class="sb-skill-timer" id="sbCdTxtE" style="display:none"></div>
      </button>
      <button class="sb-skill-btn ult-ready" id="sbSkillF" type="button" title="全舰同步金辉过载，向敌方泰坦倾泻归航鱼雷与激光总攻">
        <span class="sb-skill-key">[F]</span>
        <span class="sb-skill-name">全舰齐射</span>
        <div class="sb-skill-cd" id="sbCdBarF" style="width:100%"></div>
        <div class="sb-skill-timer" id="sbCdTxtF" style="display:none"></div>
      </button>
      <button class="sb-skill-btn ready" id="sbSkillR" type="button" title="瞬间补满旗舰护盾并释放电磁冲击波弹飞敌机与弹幕">
        <span class="sb-skill-key">[R]</span>
        <span class="sb-skill-name">护盾过载</span>
        <div class="sb-skill-cd" id="sbCdBarR" style="width:100%"></div>
        <div class="sb-skill-timer" id="sbCdTxtR" style="display:none"></div>
      </button>
      <button class="sb-skill-btn ready" id="sbSkillZX" type="button" title="按 Z 切换护航阵型，按 X 切换全舰突击">
        <span class="sb-skill-key">[Z/X]</span>
        <span class="sb-skill-name" id="sbSkillZXLabel">护航/全舰突击</span>
        <div class="sb-skill-cd" style="width:100%"></div>
      </button>
    </div>
  `;
  document.body.appendChild(root);

  // 阻止 HUD 按钮点击穿透到画布触发开火或闪避
  const stopClick = (e) => e.stopPropagation();
  root.querySelectorAll('button').forEach((btn) => {
    btn.addEventListener('mousedown', stopClick);
    btn.addEventListener('mouseup', stopClick);
  });

  root.querySelector('#sbBtnRetreat')?.addEventListener('click', (e) => {
    e.stopPropagation();
    endSpaceBattle(game, false);
  });
  root.querySelector('#sbSkillRmb')?.addEventListener('click', (e) => {
    e.stopPropagation();
    triggerWarpDash(game, sb);
  });
  root.querySelector('#sbSkillQ')?.addEventListener('click', (e) => {
    e.stopPropagation();
    triggerStarBeam(game, sb);
  });
  root.querySelector('#sbSkillE')?.addEventListener('click', (e) => {
    e.stopPropagation();
    triggerDimensionalSwordDomain(game, sb);
  });
  root.querySelector('#sbSkillF')?.addEventListener('click', (e) => {
    e.stopPropagation();
    triggerArmadaAlphaStrike(game, sb);
  });
  root.querySelector('#sbSkillR')?.addEventListener('click', (e) => {
    e.stopPropagation();
    triggerShieldOvercharge(game, sb);
  });
  root.querySelector('#sbSkillZX')?.addEventListener('click', (e) => {
    e.stopPropagation();
    setFleetOrder(game, sb, sb.fleetOrder === 'escort' ? 'assault' : 'escort');
  });

  sb.hudRefs = {
    root,
    bossName: root.querySelector('#sbBossName'),
    scaleBadge: root.querySelector('#sbScaleBadge'),
    spireCount: root.querySelector('#sbSpireCount'),
    bossHpFill: root.querySelector('#sbBossHpFill'),
    bossHpText: root.querySelector('#sbBossHpText'),
    bossShFill: root.querySelector('#sbBossShFill'),
    bossShText: root.querySelector('#sbBossShText'),
    bossWarn: root.querySelector('#sbBossWarn'),
    flagHpFill: root.querySelector('#sbFlagHpFill'),
    flagHpText: root.querySelector('#sbFlagHpText'),
    flagShFill: root.querySelector('#sbFlagShFill'),
    flagShText: root.querySelector('#sbFlagShText'),
    allyCnt: root.querySelector('#sbAllyCnt'),
    enemyCnt: root.querySelector('#sbEnemyCnt'),
    orderLabel: root.querySelector('#sbOrderLabel'),
    godTag: root.querySelector('#sbGodTag'),
    skillRmb: root.querySelector('#sbSkillRmb'),
    cdBarRmb: root.querySelector('#sbCdBarRmb'),
    cdTxtRmb: root.querySelector('#sbCdTxtRmb'),
    skillQ: root.querySelector('#sbSkillQ'),
    cdBarQ: root.querySelector('#sbCdBarQ'),
    cdTxtQ: root.querySelector('#sbCdTxtQ'),
    skillE: root.querySelector('#sbSkillE'),
    cdBarE: root.querySelector('#sbCdBarE'),
    cdTxtE: root.querySelector('#sbCdTxtE'),
    skillF: root.querySelector('#sbSkillF'),
    cdBarF: root.querySelector('#sbCdBarF'),
    cdTxtF: root.querySelector('#sbCdTxtF'),
    skillR: root.querySelector('#sbSkillR'),
    cdBarR: root.querySelector('#sbCdBarR'),
    cdTxtR: root.querySelector('#sbCdTxtR'),
    zxLabel: root.querySelector('#sbSkillZXLabel'),
  };

  syncHud(game, sb, true);
}

function removeSpaceBattleHud() {
  document.body.classList.remove('space-battle-active');
  const el = document.getElementById(HUD_DOM_ID);
  if (el) el.remove();
}

function updateSkillButton(btn, bar, txt, cd, maxCd, isUlt = false) {
  if (!btn || !bar || !txt) return;
  if (cd <= 0.05) {
    btn.classList.remove('on-cd');
    btn.classList.add(isUlt ? 'ult-ready' : 'ready');
    bar.style.width = '100%';
    txt.style.display = 'none';
  } else {
    btn.classList.add('on-cd');
    btn.classList.remove('ready', 'ult-ready');
    const pct = clamp(1 - cd / maxCd, 0, 1) * 100;
    bar.style.width = `${pct.toFixed(1)}%`;
    txt.style.display = 'flex';
    txt.textContent = `${cd.toFixed(1)}s`;
  }
}

function syncHud(game, sb, force = false) {
  const h = sb?.hudRefs;
  if (!h) return;
  if (!force && sb._hudTimer < 0.08) return;
  sb._hudTimer = 0;

  const boss = sb.boss;
  const f = sb.flagship;
  const aliveSpires = boss.spires.filter((sp) => sp.hp > 0).length;

  h.bossName.textContent = `☠️ ${boss.name}`;
  h.scaleBadge.textContent = sb.theme.badge;
  h.spireCount.textContent = `轨道炮塔 ${aliveSpires}/${boss.spires.length}`;

  const bhpPct = clamp(boss.hp / boss.maxHp, 0, 1) * 100;
  const bshPct = boss.maxShield > 0 ? clamp(boss.shield / boss.maxShield, 0, 1) * 100 : 0;
  h.bossHpFill.style.width = `${bhpPct.toFixed(1)}%`;
  h.bossHpText.textContent = `舰体 ${Math.ceil(Math.max(0, boss.hp))} / ${Math.ceil(boss.maxHp)}`;
  h.bossShFill.style.width = `${bshPct.toFixed(1)}%`;
  h.bossShText.textContent = boss.hp <= 0
    ? '行星护盾彻底崩解'
    : boss.shield > 1
      ? `行星护盾 ${Math.ceil(boss.shield)} / ${Math.ceil(boss.maxShield)}`
      : boss.shieldBrokenTimer > 0
        ? `护盾击碎！虚弱窗口 ${boss.shieldBrokenTimer.toFixed(1)}s`
        : '护盾充能中...';

  if (sb.victorySeq) {
    h.bossWarn.textContent = '✨ 超新星坍缩！敌方星际泰坦已灰飞烟灭！';
  } else if (boss.deathRay.state === 'telegraph') {
    h.bossWarn.textContent = '⚠️ 警告！绯红歼灭死光正在充能 — 右键曲率瞬移闪避！';
  } else if (boss.deathRay.state === 'firing') {
    h.bossWarn.textContent = '🔥 绯红死光横扫星域！保持机动绕行！';
  } else if (sb.wormholes.length > 0) {
    h.bossWarn.textContent = '🌀 空间跃迁虫洞开启！敌方星际增援编队正在跃出！';
  } else if (sb.dimCannonBeam && sb.dimCannonBeam.timer > 0) {
    h.bossWarn.textContent = '☄️ 【降维律令炮】跨星域主炮打击命中！敌方护盾瓦解！';
  } else if (boss.phase >= 2) {
    h.bossWarn.textContent = '⚡ 泰坦进入狂暴二阶段 · 弹幕密度与跃迁频率全面激增！';
  } else {
    h.bossWarn.textContent = '🎯 优先摧毁6座轨道炮塔，削弱泰坦护盾再生与弹幕压制';
  }

  const fhpPct = clamp(f.hp / f.maxHp, 0, 1) * 100;
  const fshPct = clamp(f.shield / f.maxShield, 0, 1) * 100;
  h.flagHpFill.style.width = `${fhpPct.toFixed(1)}%`;
  h.flagHpText.textContent = `舰体 ${Math.ceil(Math.max(0, f.hp))} / ${Math.ceil(f.maxHp)}`;
  h.flagShFill.style.width = `${fshPct.toFixed(1)}%`;
  h.flagShText.textContent = `护盾 ${Math.ceil(Math.max(0, f.shield))} / ${Math.ceil(f.maxShield)}`;

  const alliesAlive = sb.allies.length;
  const enemiesAlive = sb.enemies.length + (boss.hp > 0 ? 1 : 0);
  h.allyCnt.textContent = `友军星舰 ${alliesAlive + 1}`;
  h.enemyCnt.textContent = `敌方星舰 ${enemiesAlive}`;
  h.orderLabel.textContent = sb.fleetOrder === 'escort' ? '阵型：护航阵型 [Z]' : '阵型：全舰突击 [X]';
  h.godTag.textContent = game?._devGodMode ? '🛡️ 无敌锁满' : '';
  h.zxLabel.textContent = sb.fleetOrder === 'escort' ? '当前：护航' : '当前：突击';

  updateSkillButton(h.skillRmb, h.cdBarRmb, h.cdTxtRmb, f.dashCd, f.dashMaxCd, false);
  updateSkillButton(h.skillQ, h.cdBarQ, h.cdTxtQ, f.qCd, f.qMaxCd, true);
  updateSkillButton(h.skillE, h.cdBarE, h.cdTxtE, f.eCd, f.eMaxCd, true);
  updateSkillButton(h.skillF, h.cdBarF, h.cdTxtF, f.fCd, f.fMaxCd, true);
  updateSkillButton(h.skillR, h.cdBarR, h.cdTxtR, f.rCd, f.rMaxCd, false);
}

// ============================================================================
//  核心公开 API：初始化、更新、渲染、输入、退出、天威清场
// ============================================================================
export function isSpaceBattleActive(game) {
  return !!(game && game.spaceBattle && game.spaceBattle.active);
}

export function startSpaceBattle(game, targetNode, scaleIndex) {
  if (!game) return null;

  // 若已有进行中的星海战役，先干净卸载旧 HUD 与监听
  if (game.spaceBattle?._cleanupListeners) {
    game.spaceBattle._cleanupListeners();
  }
  removeSpaceBattleHud();

  const resolvedScale = Math.max(
    2,
    Math.floor(Number(scaleIndex ?? targetNode?.cosmicScale ?? targetNode?.scaleIndex ?? 2))
  );
  const theme = getThemeForScale(resolvedScale);
  ensureSprites(theme);

  game._cancelTransientActions?.();
  game.ui?.closeModal?.();

  // 计算玩家真实地面战力与宇宙巨构加成
  let cosmicPowerTotal = 320;
  try {
    const cp = calculateCosmicPower(game);
    if (cp && Number.isFinite(cp.total)) cosmicPowerTotal = Math.max(120, cp.total);
  } catch (_) {}

  let megaCounts = { dyson_ring: 0, dim_cannon: 0, star_hub: 0, total: 0 };
  try {
    megaCounts = getCosmicMegastructureCounts(game);
  } catch (_) {}

  const disciples = Array.isArray(game.disciples) ? game.disciples : [];
  const soldiers = disciples.filter((d) => d && d.hp > 0 && (d.role === 'soldier' || d.drafted)).length;
  const workers = disciples.filter((d) => d && d.hp > 0 && d.role !== 'soldier' && !d.drafted).length;
  const tamedBeasts = (Array.isArray(game.beasts) ? game.beasts : []).filter((b) => b && b.tamed && b.hp > 0);
  const hasMechaQilin = tamedBeasts.some((b) => b.speciesId === 'mecha_qilin');
  const realm = Number(game.player?.realm || 0);
  const era = Number(game.era || 0);

  // 火力缩放倍率（兼顾爽快打击与星域层级压迫感）
  const scaleDiff = Math.pow(1.42, Math.min(8, resolvedScale - 2));
  const powerMult = clamp(0.9 + Math.log10(1 + cosmicPowerTotal / 140) * 0.65 + realm * 0.04, 0.9, 4.2)
    * (1 + (megaCounts.dyson_ring || 0) * 0.16 + (megaCounts.dim_cannon || 0) * 0.24);
  const dmgScale = scaleDiff * clamp(powerMult * 0.72, 0.85, 3.4);

  const nodeName = targetNode?.name || '深空未知星域';
  const garrison = Math.max(40, Number(targetNode?.garrison || 140));

  // 旗舰属性
  const flagMaxHp = Math.round((1350 + realm * 75 + era * 120) * (1 + (resolvedScale - 2) * 0.24));
  const flagMaxShield = Math.round((950 + realm * 55 + (megaCounts.dyson_ring || 0) * 160) * (1 + (resolvedScale - 2) * 0.24));

  const startX = ARENA_W * 0.34;
  const startY = ARENA_H * 0.5;
  const bossX = ARENA_W * 0.66;
  const bossY = ARENA_H * 0.5;

  const flagship = {
    x: startX,
    y: startY,
    vx: 0,
    vy: 0,
    angle: 0,
    radius: 22,
    hp: flagMaxHp,
    maxHp: flagMaxHp,
    shield: flagMaxShield,
    maxShield: flagMaxShield,
    shieldRegenDelay: 0,
    hitFlash: 0,
    shieldFlash: 0,
    invuln: 0.8,
    overchargeTimer: 0,
    fireCd: 0,
    shotCounter: 0,
    // 技能冷却
    dashCd: 0,
    dashMaxCd: 2.2,
    qCd: 0,
    qMaxCd: 12.0,
    eCd: 0,
    eMaxCd: 15.0,
    fCd: 0,
    fMaxCd: 10.0,
    rCd: 0,
    rMaxCd: 11.0,
    // 太初歼星主炮状态机
    starBeam: {
      state: 'idle', // 'idle' | 'charge' | 'firing'
      timer: 0,
      angle: 0,
      tickAcc: 0,
    },
  };

  // 巨型 140×140 轨道戴森泰坦 / 多元星穹母舰 Boss
  const bossHp = Math.round((9200 + Math.min(8000, garrison * 6.5)) * scaleDiff);
  const bossShield = Math.round(bossHp * 0.44);
  const spireMaxHp = Math.round(bossHp * 0.085);

  const spires = [];
  for (let i = 0; i < 6; i++) {
    const baseAngle = (i * Math.PI) / 3;
    spires.push({
      index: i,
      baseAngle,
      kind: i % 2 === 0 ? 'plasma' : 'missile',
      hp: spireMaxHp,
      maxHp: spireMaxHp,
      x: bossX + Math.cos(baseAngle) * 54,
      y: bossY + Math.sin(baseAngle) * 54,
      aimAngle: Math.PI,
      fireCd: 1.4 + i * 0.45,
      hitFlash: 0,
      chargeGlow: 0,
    });
  }

  const boss = {
    name: `${nodeName} · ${theme.bossTitle}`,
    x: bossX,
    y: bossY,
    anchorX: bossX,
    anchorY: bossY,
    vx: 0,
    vy: 0,
    radius: 66,
    shieldRadius: 82,
    hp: bossHp,
    maxHp: bossHp,
    shield: bossShield,
    maxShield: bossShield,
    shieldBrokenTimer: 0,
    shieldHitAngle: Math.PI,
    shieldFlash: 0,
    hitFlash: 0,
    rot: 0,
    shieldRot: 0,
    phase: 1,
    spires,
    ringCd: 3.4,
    ringSpiralOffset: 0,
    wormholeCd: 10.5,
    deathRay: {
      state: 'idle', // 'idle' | 'telegraph' | 'firing'
      cd: 7.5,
      timer: 0,
      angle: Math.PI,
      sweepDir: 1,
      sweepRate: 0.82,
      tickAcc: 0,
    },
  };

  // 3 层深空视差星海（260 颗像素星辰，含星芒巨星）
  const starRand = seededRand(resolvedScale * 3571 + (nodeName.length * 131));
  const starPalette = ['#ffffff', '#bae6fd', '#fde68a', '#c4b5fd', '#5eead4', '#fda4af'];
  const stars = [];
  for (let i = 0; i < 260; i++) {
    const layer = i < 120 ? 0 : i < 210 ? 1 : 2;
    stars.push({
      x: starRand() * 2400,
      y: starRand() * 1500,
      layer,
      par: layer === 0 ? 0.08 : layer === 1 ? 0.19 : 0.34,
      sz: layer === 2 && i % 7 === 0 ? 3 : layer >= 1 && i % 3 === 0 ? 2 : 1,
      cross: i % 23 === 0,
      col: starPalette[Math.floor(starRand() * starPalette.length)],
      phase: starRand() * TWO_PI,
      spd: 1.4 + starRand() * 3.0,
    });
  }

  // 生成初始友军星际舰队（16–36 艘可见编队战舰！）
  const fleetBudget = clamp(
    16 + Math.floor(soldiers * 1.1 + workers * 0.25 + tamedBeasts.length * 1.8 + era * 2 + (resolvedScale - 2) * 2.2),
    16,
    36
  );
  const qilinCount = tamedBeasts.length > 0
    ? clamp(Math.max(2, tamedBeasts.length + (hasMechaQilin ? 2 : 0)), 2, 5)
    : (era >= 3 || game.hasWonderTaiji ? 2 : 0);
  const remainBudget = Math.max(14, fleetBudget - qilinCount);
  const cruiserCount = clamp(Math.round(remainBudget * 0.21), 3, 7);
  const frigateCount = clamp(Math.round(remainBudget * 0.33), 5, 11);
  const interceptorCount = clamp(remainBudget - cruiserCount - frigateCount, 6, 17);

  const sb = {
    active: true,
    targetNode,
    scaleIndex: resolvedScale,
    scaleMeta: getScaleMeta(resolvedScale),
    theme,
    prevLayer: game.activeLayer === 'cavern' ? 'cavern' : 'surface',
    elapsed: 0,
    timeScale: 1,
    hitstopTimer: 0,
    screenShake: 0,
    screenFlash: 0,
    screenFlashCol: '#ffffff',
    vignetteFlash: 0,
    dmgScale,
    scaleDiff,
    fleetOrder: 'assault', // 'escort' | 'assault'
    alphaStrikeBuff: 0,
    alphaLockTimer: 0,
    reinforceCd: 11,
    desiredAllies: fleetBudget,
    flagship,
    boss,
    allies: [],
    enemies: [],
    projectiles: [],
    celestialSwords: [],
    shockwaves: [],
    afterimages: [],
    particles: [],
    debris: [],
    floats: [],
    wormholes: [],
    rifts: [],
    riftCd: 2.2,
    dimCannonPending: (megaCounts.dim_cannon || 0) > 0 ? 0.95 : -1,
    dimCannonBeam: null,
    stars,
    camera: { x: startX + 160, y: startY },
    mouseScreenX: (game.canvas?.width || window.innerWidth || 1280) * 0.65,
    mouseScreenY: (game.canvas?.height || window.innerHeight || 720) * 0.5,
    mouseWorldX: bossX,
    mouseWorldY: bossY,
    mouseDown: false,
    _mouseViaHandler: false,
    _hudTimer: 1,
    _sfxThrottle: {},
    victorySeq: null,
    defeatSeq: null,
    hudRefs: null,
    _cleanupListeners: null,
  };

  // 生成友军编队
  const spawnAlliedWave = (kind, count) => {
    for (let i = 0; i < count; i++) {
      const a = (i / Math.max(1, count)) * TWO_PI;
      const dist = kind === 'cruiser' ? 115 : kind === 'frigate' ? 145 : kind === 'qilin_wing' ? 88 : 175;
      sb.allies.push(createAlliedShip(sb, kind, startX - 40 + Math.cos(a) * dist, startY + Math.sin(a) * dist * 1.15, i));
    }
  };
  spawnAlliedWave('interceptor', interceptorCount);
  spawnAlliedWave('frigate', frigateCount);
  spawnAlliedWave('cruiser', cruiserCount);
  if (qilinCount > 0) spawnAlliedWave('qilin_wing', qilinCount);

  // 生成初始敌方护航星际舰队
  const initEnemyFighters = clamp(8 + resolvedScale * 2, 10, 18);
  const initEnemyCorvettes = clamp(3 + Math.floor(resolvedScale * 0.8), 4, 8);
  const initEnemyCruisers = clamp(2 + Math.floor((resolvedScale - 2) * 0.7), 2, 5);
  for (let i = 0; i < initEnemyFighters; i++) {
    const a = (i / initEnemyFighters) * TWO_PI;
    sb.enemies.push(createEnemyShip(sb, 'fighter', bossX + Math.cos(a) * 260, bossY + Math.sin(a) * 220));
  }
  for (let i = 0; i < initEnemyCorvettes; i++) {
    const a = (i / initEnemyCorvettes) * TWO_PI + 0.4;
    sb.enemies.push(createEnemyShip(sb, 'corvette', bossX + Math.cos(a) * 320, bossY + Math.sin(a) * 260));
  }
  for (let i = 0; i < initEnemyCruisers; i++) {
    const a = (i / initEnemyCruisers) * TWO_PI + 0.9;
    sb.enemies.push(createEnemyShip(sb, 'cruiser', bossX + Math.cos(a) * 210, bossY + Math.sin(a) * 240));
  }

  // 防止鼠标拖出窗口导致左键卡住
  const onWinUp = () => { if (sb) sb.mouseDown = false; };
  window.addEventListener('mouseup', onWinUp);
  window.addEventListener('blur', onWinUp);
  sb._cleanupListeners = () => {
    window.removeEventListener('mouseup', onWinUp);
    window.removeEventListener('blur', onWinUp);
  };

  game.spaceBattle = sb;
  if (typeof game.audio?.setMood === 'function') {
    game.audio.setMood('space');
    if (typeof game.audio.getMood === 'function' && game.audio.getMood() !== 'space') {
      game.audio.setMood('siege');
      game._lastAudioMood = 'siege';
    } else {
      game._lastAudioMood = 'space';
    }
  }
  game.audio?.play?.('boss');
  game.audio?.play?.('gong');

  mountSpaceBattleHud(game, sb);

  game.toast?.(
    `🌌 仙舟舰队跃迁就位！【${sb.theme.badge}】迎战【${boss.name}】！（左键齐射 · 右键瞬移 · Q歼星炮 · E降维剑域 · F全舰总攻）`,
    'warn'
  );
  return sb;
}

function createAlliedShip(sb, kind, x, y, slotIdx = 0) {
  const s = sb.dmgScale;
  const presets = {
    interceptor: { hp: 165, shield: 70, spd: 325, turn: 6.2, r: 9, fireCd: 0.46, dmg: 20, range: 430 },
    frigate:     { hp: 320, shield: 150, spd: 235, turn: 4.2, r: 13, fireCd: 0.72, dmg: 38, range: 540 },
    cruiser:     { hp: 620, shield: 320, spd: 165, turn: 2.8, r: 17, fireCd: 1.35, dmg: 84, range: 660 },
    qilin_wing:  { hp: 380, shield: 200, spd: 290, turn: 5.5, r: 12, fireCd: 0.58, dmg: 48, range: 520 },
  };
  const p = presets[kind] || presets.interceptor;
  return {
    kind,
    x: clamp(x, 120, ARENA_W - 120),
    y: clamp(y, 120, ARENA_H - 120),
    vx: 0,
    vy: 0,
    angle: 0,
    radius: p.r,
    hp: Math.round(p.hp * (1 + (sb.scaleIndex - 2) * 0.22)),
    maxHp: Math.round(p.hp * (1 + (sb.scaleIndex - 2) * 0.22)),
    shield: Math.round(p.shield * (1 + (sb.scaleIndex - 2) * 0.22)),
    maxShield: Math.round(p.shield * (1 + (sb.scaleIndex - 2) * 0.22)),
    spd: p.spd,
    turn: p.turn,
    fireCd: Math.random() * p.fireCd,
    baseFireCd: p.fireCd,
    dmg: Math.round(p.dmg * s),
    range: p.range,
    orbitDir: (slotIdx % 2 === 0 ? 1 : -1),
    orbitPhase: slotIdx * 1.17 + Math.random() * 2,
    hitFlash: 0,
    alphaFlash: 0,
  };
}

function createEnemyShip(sb, kind, x, y) {
  const sc = sb.scaleDiff;
  const presets = {
    fighter:  { hp: 145, spd: 285, turn: 5.2, r: 9, fireCd: 1.15, dmg: 16, range: 430 },
    corvette: { hp: 340, spd: 205, turn: 3.6, r: 12, fireCd: 1.75, dmg: 30, range: 540 },
    cruiser:  { hp: 780, spd: 140, turn: 2.3, r: 16, fireCd: 2.05, dmg: 44, range: 620 },
  };
  const p = presets[kind] || presets.fighter;
  return {
    kind,
    x: clamp(x, 120, ARENA_W - 120),
    y: clamp(y, 120, ARENA_H - 120),
    vx: 0,
    vy: 0,
    angle: Math.PI,
    radius: p.r,
    hp: Math.round(p.hp * sc),
    maxHp: Math.round(p.hp * sc),
    spd: p.spd,
    turn: p.turn,
    fireCd: 0.6 + Math.random() * p.fireCd,
    baseFireCd: p.fireCd,
    dmg: Math.round(p.dmg * (1 + (sb.scaleIndex - 2) * 0.25)),
    range: p.range,
    orbitDir: Math.random() > 0.5 ? 1 : -1,
    orbitPhase: Math.random() * TWO_PI,
    hitFlash: 0,
  };
}

function playSfxThrottled(game, sb, key, minInterval = 0.08, opts = undefined) {
  if (!game?.audio?.play) return;
  const last = sb._sfxThrottle[key] || -10;
  if (sb.elapsed - last < minInterval) return;
  sb._sfxThrottle[key] = sb.elapsed;
  game.audio.play(key, opts);
}

// 优先调用太空战专属音效（兼容音频引擎热升级），未注册时优雅回退至现有高冲击音效
function playSpaceSfx(game, sb, preferred, fallback, minInterval = 0.08, opts = undefined) {
  const audio = game?.audio;
  if (!audio?.play) return;
  const key = (typeof audio[`_s_${preferred}`] === 'function') ? preferred : fallback;
  playSfxThrottled(game, sb, key, minInterval, opts);
}

// ============================================================================
//  旗舰三大毁天灭地大招 + 护盾过载 + 曲率瞬移 + 舰队指令
// ============================================================================
function triggerWarpDash(game, sb) {
  const f = sb.flagship;
  if (!f || sb.victorySeq || sb.defeatSeq || f.dashCd > 0) return false;

  f.dashCd = f.dashMaxCd;
  f.invuln = Math.max(f.invuln, 0.48);

  // 优先按当前移动键方向瞬移，否则朝向光标方向瞬移
  let dx = 0, dy = 0;
  const k = game?.keys || {};
  if (k['KeyW'] || k['ArrowUp']) dy -= 1;
  if (k['KeyS'] || k['ArrowDown']) dy += 1;
  if (k['KeyA'] || k['ArrowLeft']) dx -= 1;
  if (k['KeyD'] || k['ArrowRight']) dx += 1;

  let dirAngle;
  if (dx !== 0 || dy !== 0) {
    dirAngle = Math.atan2(dy, dx);
  } else {
    dirAngle = Math.atan2(sb.mouseWorldY - f.y, sb.mouseWorldX - f.x);
  }

  // 生成 7 个星尘残影轨迹
  const jumpDist = 175;
  const ox = f.x, oy = f.y;
  const nx = clamp(f.x + Math.cos(dirAngle) * jumpDist, 90, ARENA_W - 90);
  const ny = clamp(f.y + Math.sin(dirAngle) * jumpDist, 90, ARENA_H - 90);
  for (let i = 0; i < 7; i++) {
    const t = i / 6;
    sb.afterimages.push({
      x: lerp(ox, nx, t),
      y: lerp(oy, ny, t),
      angle: f.angle,
      life: 0.34 - t * 0.14,
      maxLife: 0.34,
      col: i % 2 === 0 ? '#38f9d7' : '#fde047',
    });
  }
  f.x = nx;
  f.y = ny;
  f.vx = Math.cos(dirAngle) * 440;
  f.vy = Math.sin(dirAngle) * 440;

  spawnShockwave(sb, ox, oy, 16, 95, '#38f9d7', 0.28, 3);
  spawnShockwave(sb, nx, ny, 14, 115, '#fde047', 0.32, 3);
  spawnBurstParticles(sb, ox, oy, ['#38f9d7', '#fde047', '#ffffff'], 16, 160);
  spawnBurstParticles(sb, nx, ny, ['#38f9d7', '#67e8f9', '#ffffff'], 18, 200);
  sb.screenShake = Math.max(sb.screenShake, 4.5);
  playSpaceSfx(game, sb, 'warp_jump', 'dash', 0.05);
  return true;
}

function triggerStarBeam(game, sb) {
  const f = sb.flagship;
  if (!f || sb.victorySeq || sb.defeatSeq) return false;
  if (f.qCd > 0 || f.starBeam.state !== 'idle') return false;

  f.qCd = f.qMaxCd;
  f.starBeam.state = 'charge';
  f.starBeam.timer = 0.40; // 0.4秒蓄力漩涡
  f.starBeam.angle = f.angle;
  f.starBeam.tickAcc = 0;

  spawnShockwave(sb, f.x, f.y, 130, 18, '#fde047', 0.40, 4);
  spawnFloatText(sb, f.x, f.y - 34, '⚡ 太初歼星主炮蓄能！', '#fde047', 1.15);
  playSfxThrottled(game, sb, 'magic', 0.05);
  return true;
}

function triggerDimensionalSwordDomain(game, sb) {
  const f = sb.flagship;
  if (!f || sb.victorySeq || sb.defeatSeq || f.eCd > 0) return false;

  f.eCd = f.eMaxCd;
  sb.screenShake = Math.max(sb.screenShake, 10);
  sb.screenFlash = Math.max(sb.screenFlash, 0.34);
  sb.screenFlashCol = '#c084fc';

  // 横扫全屏的紫金降维波动（清空全部敌方弹幕）
  spawnShockwave(sb, f.x, f.y, 24, 1650, '#c084fc', 0.85, 8);
  spawnShockwave(sb, f.x, f.y, 16, 1480, '#fde047', 0.72, 5);

  let clearedBullets = 0;
  for (let i = sb.projectiles.length - 1; i >= 0; i--) {
    const p = sb.projectiles[i];
    if (p.team === 'enemy') {
      clearedBullets++;
      if (clearedBullets <= 45) {
        sb.particles.push({
          x: p.x, y: p.y, vx: (Math.random() - 0.5) * 90, vy: (Math.random() - 0.5) * 90,
          life: 0.45, maxLife: 0.45, sz: 3, col: '#fde047',
        });
      }
      sb.projectiles.splice(i, 1);
    }
  }

  // 唤出 36 柄巨型星辰飞剑环绕仙舟并齐射歼敌！
  const swordDmg = Math.round(145 * sb.dmgScale);
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * TWO_PI;
    const rad = 72 + (i % 3) * 28;
    const sx = f.x + Math.cos(a) * rad;
    const sy = f.y + Math.sin(a) * rad;
    sb.celestialSwords.push({
      x: sx,
      y: sy,
      vx: Math.cos(a) * 120,
      vy: Math.sin(a) * 120,
      angle: a,
      delay: 0.14 + (i % 9) * 0.032,
      life: 3.0,
      dmg: swordDmg,
      pierce: 2,
      hitIds: new Set(),
    });
  }

  spawnFloatText(sb, f.x, f.y - 40, `⚔️ 降维剑域 · 三十六天罡星剑！(清弹${clearedBullets})`, '#e879f9', 1.45);
  playSpaceSfx(game, sb, 'star_slash', 'meteor', 0.05);
  playSfxThrottled(game, sb, 'gong', 0.05);
  return true;
}

function triggerArmadaAlphaStrike(game, sb) {
  const f = sb.flagship;
  if (!f || sb.victorySeq || sb.defeatSeq || f.fCd > 0) return false;

  f.fCd = f.fMaxCd;
  sb.alphaStrikeBuff = 4.2;
  sb.alphaLockTimer = 0.55;
  sb.screenShake = Math.max(sb.screenShake, 7.5);
  spawnShockwave(sb, f.x, f.y, 30, 520, '#fde047', 0.55, 4);

  const boss = sb.boss;
  // 旗舰同步发射 6 枚金芒归航鱼雷
  for (let i = 0; i < 6; i++) {
    const spread = (i - 2.5) * 0.24;
    const a = f.angle + spread;
    sb.projectiles.push({
      team: 'ally',
      kind: 'torpedo',
      x: f.x + Math.cos(a) * 24,
      y: f.y + Math.sin(a) * 24,
      vx: Math.cos(a) * 430,
      vy: Math.sin(a) * 430,
      angle: a,
      spd: 560,
      dmg: Math.round(135 * sb.dmgScale),
      life: 4.0,
      homing: true,
      col: '#fde047',
      r: 5,
    });
  }

  // 全舰队同步金辉闪烁并倾泻归航鱼雷 + 过载光束直轰泰坦！
  for (const ship of sb.allies) {
    ship.alphaFlash = 1.8;
    const tx = boss.hp > 0 ? boss.x : sb.mouseWorldX;
    const ty = boss.hp > 0 ? boss.y : sb.mouseWorldY;
    const aim = Math.atan2(ty - ship.y, tx - ship.x);

    // 每艘友舰发射 1~2 枚金辉归航鱼雷 + 1 道过载重光束
    const torpCount = ship.kind === 'cruiser' ? 3 : ship.kind === 'frigate' ? 2 : 1;
    for (let k = 0; k < torpCount; k++) {
      const a = aim + (k - (torpCount - 1) / 2) * 0.28 + (Math.random() - 0.5) * 0.1;
      sb.projectiles.push({
        team: 'ally',
        kind: 'torpedo',
        x: ship.x + Math.cos(a) * 14,
        y: ship.y + Math.sin(a) * 14,
        vx: Math.cos(a) * 390,
        vy: Math.sin(a) * 390,
        angle: a,
        spd: 540,
        dmg: Math.round((ship.kind === 'cruiser' ? 115 : 68) * sb.dmgScale),
        life: 3.8,
        homing: true,
        col: '#fbbf24',
        r: 4,
      });
    }
    sb.projectiles.push({
      team: 'ally',
      kind: 'alpha_laser',
      x: ship.x + Math.cos(aim) * 14,
      y: ship.y + Math.sin(aim) * 14,
      vx: Math.cos(aim) * 860,
      vy: Math.sin(aim) * 860,
      angle: aim,
      dmg: Math.round(62 * sb.dmgScale),
      life: 2.1,
      col: '#38f9d7',
      r: 4,
    });
  }

  spawnFloatText(sb, f.x, f.y - 38, `🚀 全舰齐射 · ${sb.allies.length + 1} 舰总攻！`, '#fde047', 1.4);
  playSfxThrottled(game, sb, 'gong', 0.05);
  playSfxThrottled(game, sb, 'cannon', 0.05);
  return true;
}

function triggerShieldOvercharge(game, sb) {
  const f = sb.flagship;
  if (!f || sb.victorySeq || sb.defeatSeq || f.rCd > 0) return false;

  f.rCd = f.rMaxCd;
  f.shield = f.maxShield;
  f.hp = Math.min(f.maxHp, f.hp + Math.round(f.maxHp * 0.18));
  f.overchargeTimer = 3.8;
  f.shieldFlash = 1.0;

  // 半径 360px 护盾过载冲击波：弹飞敌机并抹除近身弹幕
  spawnShockwave(sb, f.x, f.y, 24, 380, '#38f9d7', 0.48, 6);
  spawnShockwave(sb, f.x, f.y, 18, 310, '#ffffff', 0.36, 3);
  spawnBurstParticles(sb, f.x, f.y, ['#38f9d7', '#67e8f9', '#ffffff'], 28, 240);

  for (let i = sb.projectiles.length - 1; i >= 0; i--) {
    const p = sb.projectiles[i];
    if (p.team === 'enemy' && distSq(f.x, f.y, p.x, p.y) < 380 * 380) {
      sb.projectiles.splice(i, 1);
    }
  }
  for (const en of sb.enemies) {
    const d = Math.hypot(en.x - f.x, en.y - f.y);
    if (d < 360 && d > 1) {
      const push = (1 - d / 360) * 520;
      en.vx += ((en.x - f.x) / d) * push;
      en.vy += ((en.y - f.y) / d) * push;
      damageEnemyShip(game, sb, en, Math.round(95 * sb.dmgScale), '#38f9d7');
    }
  }

  sb.screenShake = Math.max(sb.screenShake, 6);
  spawnFloatText(sb, f.x, f.y - 34, '🛡️ 护盾过载满溢！', '#5eead4', 1.25);
  playSfxThrottled(game, sb, 'lightning', 0.05);
  playSfxThrottled(game, sb, 'magic', 0.05);
  return true;
}

function setFleetOrder(game, sb, order) {
  sb.fleetOrder = order === 'escort' ? 'escort' : 'assault';
  const label = sb.fleetOrder === 'escort' ? '🛡️ 舰队切换：护航阵型 [Z]' : '⚔️ 舰队切换：全舰突击 [X]';
  spawnFloatText(sb, sb.flagship.x, sb.flagship.y - 32, label, '#fde047', 1.15);
  playSfxThrottled(game, sb, 'click', 0.05);
}

// ============================================================================
//  输入处理接口
// ============================================================================
export function handleSpaceBattleKeyDown(game, code) {
  if (!isSpaceBattleActive(game)) return false;
  const sb = game.spaceBattle;

  if (code === 'Escape') {
    if (sb.victorySeq) {
      endSpaceBattle(game, true);
    } else {
      endSpaceBattle(game, false);
    }
    return true;
  }

  if (sb.victorySeq && (code === 'Space' || code === 'Enter') && sb.victorySeq.timer > 1.0) {
    endSpaceBattle(game, true);
    return true;
  }

  if (code === 'KeyQ') { triggerStarBeam(game, sb); return true; }
  if (code === 'KeyE') { triggerDimensionalSwordDomain(game, sb); return true; }
  if (code === 'KeyF') { triggerArmadaAlphaStrike(game, sb); return true; }
  if (code === 'KeyR') { triggerShieldOvercharge(game, sb); return true; }
  if (code === 'KeyZ') { setFleetOrder(game, sb, 'escort'); return true; }
  if (code === 'KeyX') { setFleetOrder(game, sb, 'assault'); return true; }
  if (code === 'ShiftLeft' || code === 'ShiftRight') { triggerWarpDash(game, sb); return true; }
  if (code === 'Space') {
    fireFlagshipSalvo(game, sb);
    return true;
  }
  return false;
}

export function handleSpaceBattleMouse(game, type, sx, sy, button = 0) {
  if (!isSpaceBattleActive(game)) return false;
  const sb = game.spaceBattle;

  if (Number.isFinite(sx) && Number.isFinite(sy)) {
    const canvas = game.canvas;
    if (canvas) {
      const rect = canvas.getBoundingClientRect();
      const scaleX = rect.width > 0 ? canvas.width / rect.width : 1;
      const scaleY = rect.height > 0 ? canvas.height / rect.height : 1;
      sb.mouseScreenX = sx * scaleX;
      sb.mouseScreenY = sy * scaleY;
    } else {
      sb.mouseScreenX = sx;
      sb.mouseScreenY = sy;
    }
    sb._mouseViaHandler = true;
  }

  const t = String(type || '').toLowerCase();
  if (t === 'move' || t === 'mousemove') {
    return true;
  }
  if (t === 'down' || t === 'mousedown') {
    if (button === 2) {
      triggerWarpDash(game, sb);
    } else if (button === 0) {
      sb.mouseDown = true;
      fireFlagshipSalvo(game, sb);
    }
    return true;
  }
  if (t === 'up' || t === 'mouseup') {
    if (button === 0 || button === undefined) {
      sb.mouseDown = false;
    }
    return true;
  }
  return false;
}

// ============================================================================
//  DevConsole 天威清场（瞬间触发星海超新星大捷！）
// ============================================================================
export function smiteSpaceBattle(game) {
  if (!isSpaceBattleActive(game)) return false;
  const sb = game.spaceBattle;
  if (sb.victorySeq) return true;

  // 清除全部敌舰与弹幕，击碎全部轨道炮塔，引爆泰坦超新星！
  for (const en of sb.enemies) {
    spawnBurstParticles(sb, en.x, en.y, ['#fde047', '#38f9d7', '#ffffff'], 16, 220);
    spawnShipDebris(sb, en.x, en.y, 4, '#fde047');
  }
  sb.enemies.length = 0;
  sb.wormholes.length = 0;
  sb.projectiles = sb.projectiles.filter((p) => p.team === 'ally');

  for (const sp of sb.boss.spires) {
    if (sp.hp > 0) {
      sp.hp = 0;
      spawnBurstParticles(sb, sp.x, sp.y, ['#fde047', '#f97316', '#ffffff'], 20, 260);
    }
  }
  sb.boss.shield = 0;
  sb.boss.hp = 0;
  sb.boss.deathRay.state = 'idle';

  triggerBossSupernova(game, sb);
  game.toast?.('💥 天威星陨！太初神罚瞬间湮灭敌方星际舰队与泰坦母舰！', 'good');
  return true;
}

// ============================================================================
//  退出与结算接口
// ============================================================================
export function endSpaceBattle(game, victory = false) {
  removeSpaceBattleHud();
  if (!game || !game.spaceBattle) return false;

  const sb = game.spaceBattle;
  if (sb._cleanupListeners) {
    try { sb._cleanupListeners(); } catch (_) {}
  }

  game.spaceBattle = null;
  game.activeLayer = sb.prevLayer || 'surface';
  game._lastAudioMood = null;
  game.audio?.setMood?.(game.activeLayer === 'cavern' ? 'cavern' : 'day');

  const node = sb.targetNode;
  const s = sb.scaleIndex;

  if (victory && node) {
    node.faction = 'player';
    node.relation = 100;
    node.color = '#38f9d7';

    const creditReward = Math.max(480, Math.round((node.tax || 120) * 5));
    const spiritReward = Math.max(36, Math.round((node.spiritTax || 20) * 2.6 + s * 20));
    const sciReward = Math.max(95, Math.round((node.sciTax || 45) * 3.6 + s * 58));
    const mechReward = Math.max(2, Math.min(12, s * 2));
    const voidReward = Math.max(1, Math.min(8, s - 1));
    const alloyReward = Math.max(4, s * 3);

    game.addItem?.('credits', creditReward);
    game.addItem?.('spirit_stone', spiritReward);
    game.addItem?.('science', sciReward);
    game.addItem?.('mech_core', mechReward);
    game.addItem?.('void_crystal', voidReward);
    game.addItem?.('alloy_plate', alloyReward);

    // 记录星海大捷战绩（对接星海舰队司令成就统计）
    game.stats = game.stats || {};
    game.stats.spaceWins = (game.stats.spaceWins || 0) + 1;
    game.stats.ach = game.stats.ach || {};
    game.stats.ach.spaceWins = (game.stats.ach.spaceWins || 0) + 1;

    game.audio?.play?.('achievement');
    game.audio?.play?.('gong');

    const metaName = sb.scaleMeta?.shortName || '深空星域';
    game.toast?.(
      `🏆 星海大捷！太初仙舟舰队击碎【${node.name}】泰坦母舰！缴获 +${creditReward}灵币 +${spiritReward}灵石 +${sciReward}科研 +${mechReward}机甲核 +${voidReward}虚空结晶！`,
      'good'
    );
    game.addLog?.(
      `🌌 星际捷报：掌门亲驾【太初仙舟战列旗舰】于【${metaName}·${node.name}】击爆敌方轨道泰坦，星域归附【${game.sectName || '太初天工宗'}】！`,
      'gold'
    );

    try {
      const cosmos = ensureCosmicState(game);
      if (s === cosmos.maxScale && canAscendScale(game, s).canAscend) {
        game.toast?.('🚀 已满足破界升维条件！打开【诸天星图】点击「🚀 破界升维」迈向更高宇宙！', 'good');
      }
    } catch (_) {}
  } else if (!victory) {
    game.audio?.play?.('dash');
    game.toast?.('🚀 太初仙舟已启动曲率跃迁，全舰安全撤回宗门星港休整！', 'warn');
  }

  game.ui?.updateHud?.();
  return true;
}

// ============================================================================
//  主循环更新：360° 零重力星舰物理、舰队混战、泰坦 Boss 机制与超新星演出
// ============================================================================
export function updateSpaceBattle(game, rawDt = 0.016) {
  if (!isSpaceBattleActive(game)) return;
  const sb = game.spaceBattle;

  const realDt = clamp(Number(rawDt) || 0.016, 0.001, 0.05);
  sb.elapsed += realDt;
  sb._hudTimer += realDt;

  // 慢动作顿帧（Boss 超新星爆发 0.25s 电影级顿帧）
  if (sb.hitstopTimer > 0) {
    sb.hitstopTimer = Math.max(0, sb.hitstopTimer - realDt);
    sb.timeScale = 0.14;
  } else {
    sb.timeScale = lerp(sb.timeScale, 1.0, Math.min(1, realDt * 9));
  }
  const dt = realDt * sb.timeScale;

  // 屏幕震动、闪白、受击红晕衰减
  if (sb.screenShake > 0) sb.screenShake = Math.max(0, sb.screenShake - realDt * 22);
  if (sb.screenFlash > 0) sb.screenFlash = Math.max(0, sb.screenFlash - realDt * 1.45);
  if (sb.vignetteFlash > 0) sb.vignetteFlash = Math.max(0, sb.vignetteFlash - realDt * 2.1);

  // 同步鼠标屏幕坐标与世界坐标（兼容 game.mouse 自动同步）
  const W = game.canvas?.width || window.innerWidth || 1280;
  const H = game.canvas?.height || window.innerHeight || 720;
  if (!sb._mouseViaHandler && game.mouse) {
    sb.mouseScreenX = game.mouse.x || W * 0.65;
    sb.mouseScreenY = game.mouse.y || H * 0.5;
  }
  sb.mouseWorldX = sb.camera.x - W * 0.5 + sb.mouseScreenX;
  sb.mouseWorldY = sb.camera.y - H * 0.5 + sb.mouseScreenY;

  // 1. 远景撕裂维度闪电裂隙
  updateDimensionalRifts(sb, dt);

  // 2. 降维律令炮巨构开局打击（若玩家在宇宙中建有 dim_cannon）
  updateOpeningDimCannon(game, sb, dt);

  // 3. 胜利超新星演出 或 撤离演出
  if (sb.victorySeq) {
    sb.victorySeq.timer += realDt;
    // 连续二次链式爆炸火花
    if (sb.victorySeq.timer < 1.35 && Math.random() < realDt * 14) {
      const ang = Math.random() * TWO_PI;
      const dist = Math.random() * 140;
      const ex = sb.boss.x + Math.cos(ang) * dist;
      const ey = sb.boss.y + Math.sin(ang) * dist;
      spawnBurstParticles(sb, ex, ey, ['#ffffff', '#fde047', '#38f9d7', '#f43f5e'], 14, 240);
      spawnShockwave(sb, ex, ey, 8, 95, '#fde047', 0.35, 3);
    }
    updateVisualEffects(sb, dt);
    updateCamera(sb, W, H, realDt);
    syncHud(game, sb);
    if (sb.victorySeq.timer >= 2.85) {
      endSpaceBattle(game, true);
    }
    return;
  }

  if (sb.defeatSeq) {
    sb.defeatSeq.timer += realDt;
    updateVisualEffects(sb, dt);
    updateCamera(sb, W, H, realDt);
    syncHud(game, sb);
    if (sb.defeatSeq.timer >= 1.35) {
      endSpaceBattle(game, false);
    }
    return;
  }

  // 4. 更新玩家旗舰（360° 零重力推进 + 武器 + 大招）
  updateFlagship(game, sb, dt);

  // 5. 更新友军星际舰队（16–36 艘战舰智能空战）
  updateAlliedFleet(game, sb, dt);

  // 6. 更新敌方护航星舰与空间虫洞增援
  updateWormholes(game, sb, dt);
  updateEnemyFleet(game, sb, dt);

  // 7. 更新巨型轨道戴森泰坦 Boss（6座可破坏炮塔、行星护盾、螺旋弹幕、绯红横扫死光）
  updateBoss(game, sb, dt);

  // 8. 更新炮弹、归航鱼雷、36柄巨型星辰飞剑
  updateProjectiles(game, sb, dt);
  updateCelestialSwords(game, sb, dt);

  // 9. 更新视觉粒子、碎片、残影、冲击波、飘字
  updateVisualEffects(sb, dt);

  // 10. 相机平滑追踪
  updateCamera(sb, W, H, realDt);

  // 11. 同步太空战轻量 HUD
  syncHud(game, sb);
}

function updateDimensionalRifts(sb, dt) {
  sb.riftCd -= dt;
  const maxRifts = sb.scaleIndex >= 5 ? 4 : sb.scaleIndex >= 3 ? 3 : 2;
  if (sb.riftCd <= 0 && sb.rifts.length < maxRifts) {
    sb.riftCd = sb.scaleIndex >= 5 ? (1.8 + Math.random() * 2.2) : (3.2 + Math.random() * 3.5);
    const x0 = 0.08 + Math.random() * 0.84;
    const y0 = 0.08 + Math.random() * 0.72;
    const ang = (Math.random() - 0.5) * 1.6;
    const pts = [];
    const segs = 9;
    let cx = x0, cy = y0;
    for (let i = 0; i <= segs; i++) {
      pts.push({ x: cx, y: cy });
      cx += Math.cos(ang) * 0.026 + (Math.random() - 0.5) * 0.016;
      cy += Math.sin(ang) * 0.042 + (Math.random() - 0.5) * 0.024;
    }
    sb.rifts.push({
      pts,
      life: 1.5 + Math.random() * 1.2,
      maxLife: 2.7,
      seed: Math.random() * 100,
    });
  }
  for (let i = sb.rifts.length - 1; i >= 0; i--) {
    sb.rifts[i].life -= dt;
    if (sb.rifts[i].life <= 0) sb.rifts.splice(i, 1);
  }
}

function updateOpeningDimCannon(game, sb, dt) {
  if (sb.dimCannonPending > 0) {
    sb.dimCannonPending -= dt;
    if (sb.dimCannonPending <= 0) {
      sb.dimCannonPending = -1;
      const boss = sb.boss;
      sb.dimCannonBeam = {
        x1: boss.x - 1100,
        y1: boss.y - 720,
        x2: boss.x + 280,
        y2: boss.y + 185,
        timer: 1.35,
        maxTimer: 1.35,
      };
      // 直接粉碎敌方泰坦开局行星护盾并重创舰体与炮塔！
      boss.shield = 0;
      boss.shieldBrokenTimer = 14.0;
      const shockDmg = Math.round(boss.maxHp * 0.16);
      boss.hp = Math.max(1, boss.hp - shockDmg);
      boss.hitFlash = 0.45;
      for (const sp of boss.spires) {
        if (sp.hp > 0) {
          sp.hp = Math.max(1, sp.hp - Math.round(sp.maxHp * 0.35));
          sp.hitFlash = 0.35;
        }
      }
      sb.screenShake = Math.max(sb.screenShake, 13);
      sb.screenFlash = Math.max(sb.screenFlash, 0.45);
      sb.screenFlashCol = '#fde047';
      spawnShockwave(sb, boss.x, boss.y, 28, 360, '#fde047', 0.7, 7);
      spawnShockwave(sb, boss.x, boss.y, 18, 280, '#f43f5e', 0.55, 5);
      spawnBurstParticles(sb, boss.x, boss.y, ['#fde047', '#38bdf8', '#f43f5e', '#ffffff'], 46, 320);
      spawnFloatText(sb, boss.x, boss.y - 84, `☄️ 降维律令炮粉碎护盾 -${shockDmg}`, '#fde047', 1.8);
      game.audio?.play?.('orbital');
      game.audio?.play?.('gong');
      game.toast?.('☄️ 【降维律令炮】跨星域巨构主炮齐射！敌方泰坦行星护盾当场粉碎！', 'good');
    }
  }
  if (sb.dimCannonBeam) {
    sb.dimCannonBeam.timer -= dt;
    if (sb.dimCannonBeam.timer <= 0) sb.dimCannonBeam = null;
  }
}

function updateFlagship(game, sb, dt) {
  const f = sb.flagship;

  // DevConsole 无敌模式：锁定满血满盾
  if (game?._devGodMode) {
    f.hp = f.maxHp;
    f.shield = f.maxShield;
  }

  // 技能冷却递减
  if (f.fireCd > 0) f.fireCd -= dt;
  if (f.dashCd > 0) f.dashCd = Math.max(0, f.dashCd - dt);
  if (f.qCd > 0) f.qCd = Math.max(0, f.qCd - dt);
  if (f.eCd > 0) f.eCd = Math.max(0, f.eCd - dt);
  if (f.fCd > 0) f.fCd = Math.max(0, f.fCd - dt);
  if (f.rCd > 0) f.rCd = Math.max(0, f.rCd - dt);
  if (f.invuln > 0) f.invuln = Math.max(0, f.invuln - dt);
  if (f.overchargeTimer > 0) f.overchargeTimer = Math.max(0, f.overchargeTimer - dt);
  if (f.hitFlash > 0) f.hitFlash = Math.max(0, f.hitFlash - dt);
  if (f.shieldFlash > 0) f.shieldFlash = Math.max(0, f.shieldFlash - dt);
  if (sb.alphaStrikeBuff > 0) sb.alphaStrikeBuff = Math.max(0, sb.alphaStrikeBuff - dt);
  if (sb.alphaLockTimer > 0) sb.alphaLockTimer = Math.max(0, sb.alphaLockTimer - dt);

  // 脱战 3.2 秒后护盾高速自动再生
  if (f.shieldRegenDelay > 0) {
    f.shieldRegenDelay -= dt;
  } else if (f.shield < f.maxShield) {
    f.shield = Math.min(f.maxShield, f.shield + f.maxShield * 0.14 * dt);
  }

  // 360° 零重力牛顿惯性推进
  const k = game?.keys || {};
  let ax = 0, ay = 0;
  if (k['KeyW'] || k['ArrowUp']) ay -= 1;
  if (k['KeyS'] || k['ArrowDown']) ay += 1;
  if (k['KeyA'] || k['ArrowLeft']) ax -= 1;
  if (k['KeyD'] || k['ArrowRight']) ax += 1;
  const thrusting = ax !== 0 || ay !== 0;
  if (thrusting) {
    const inv = 1 / Math.hypot(ax, ay);
    const accel = f.starBeam.state === 'firing' ? 560 : 940;
    f.vx += ax * inv * accel * dt;
    f.vy += ay * inv * accel * dt;
  }

  // 柔和深空阻尼与最大速度上限
  const damp = Math.exp(-2.65 * dt);
  f.vx *= damp;
  f.vy *= damp;
  const maxSpd = f.starBeam.state === 'firing' ? 240 : 380;
  const curSpd = Math.hypot(f.vx, f.vy);
  if (curSpd > maxSpd) {
    f.vx = (f.vx / curSpd) * maxSpd;
    f.vy = (f.vy / curSpd) * maxSpd;
  }

  f.x += f.vx * dt;
  f.y += f.vy * dt;

  // 柔和星域引力边界（无生硬城墙碰撞）
  const pad = 80;
  if (f.x < pad) { f.x = pad; f.vx = Math.abs(f.vx) * 0.45; }
  if (f.x > ARENA_W - pad) { f.x = ARENA_W - pad; f.vx = -Math.abs(f.vx) * 0.45; }
  if (f.y < pad) { f.y = pad; f.vy = Math.abs(f.vy) * 0.45; }
  if (f.y > ARENA_H - pad) { f.y = ARENA_H - pad; f.vy = -Math.abs(f.vy) * 0.45; }

  // 平滑舰首转向光标（主炮齐射期间具重型炮口惯性）
  const aimAngle = Math.atan2(sb.mouseWorldY - f.y, sb.mouseWorldX - f.x);
  const turnSpeed = f.starBeam.state === 'firing' ? 3.2 : 11.5;
  f.angle = lerpAngle(f.angle, aimAngle, turnSpeed * dt);

  // 推进器碧玉尾焰粒子
  if ((thrusting || curSpd > 80) && Math.random() < dt * 52) {
    const back = f.angle + Math.PI;
    const side = f.angle + Math.PI * 0.5;
    for (const sgn of [-1, 1]) {
      const tx = f.x + Math.cos(back) * 22 + Math.cos(side) * 7 * sgn;
      const ty = f.y + Math.sin(back) * 22 + Math.sin(side) * 7 * sgn;
      sb.particles.push({
        x: tx,
        y: ty,
        vx: Math.cos(back) * (120 + Math.random() * 90) + f.vx * 0.25,
        vy: Math.sin(back) * (120 + Math.random() * 90) + f.vy * 0.25,
        life: 0.26 + Math.random() * 0.14,
        maxLife: 0.4,
        sz: thrusting ? 3 : 2,
        col: Math.random() > 0.35 ? '#38f9d7' : '#a5f3fc',
      });
    }
  }

  // 持续按住左键开火
  const holdingFire = sb.mouseDown || (!!game.mouse?.down && !sb._mouseViaHandler);
  if (holdingFire && f.starBeam.state !== 'firing') {
    fireFlagshipSalvo(game, sb);
  }

  // 更新 Q 键「太初歼星主炮」状态机
  updateStarBeam(game, sb, dt);
}

function fireFlagshipSalvo(game, sb) {
  const f = sb.flagship;
  if (!f || f.fireCd > 0 || sb.victorySeq || sb.defeatSeq) return;
  f.fireCd = 0.12;
  f.shotCounter++;

  const cos = Math.cos(f.angle), sin = Math.sin(f.angle);
  const pxSide = -sin, pySide = cos;
  const boltDmg = Math.round(44 * sb.dmgScale);

  // 左右舷双联磁轨青冥炮弹
  for (const sgn of [-1, 1]) {
    const mx = f.x + cos * 20 + pxSide * 10 * sgn;
    const my = f.y + sin * 20 + pySide * 10 * sgn;
    const spread = (Math.random() - 0.5) * 0.035;
    const a = f.angle + spread;
    sb.projectiles.push({
      team: 'ally',
      kind: 'railgun',
      x: mx,
      y: my,
      vx: Math.cos(a) * 980,
      vy: Math.sin(a) * 980,
      angle: a,
      dmg: boltDmg,
      life: 1.45,
      col: '#38f9d7',
      r: 4,
    });
  }

  // 每 4 轮额外放出一对青冥归航飞剑
  if (f.shotCounter % 4 === 0) {
    for (const sgn of [-1, 1]) {
      const a = f.angle + 0.38 * sgn;
      sb.projectiles.push({
        team: 'ally',
        kind: 'sword_bolt',
        x: f.x + cos * 12 + pxSide * 14 * sgn,
        y: f.y + sin * 12 + pySide * 14 * sgn,
        vx: Math.cos(a) * 520,
        vy: Math.sin(a) * 520,
        angle: a,
        spd: 680,
        dmg: Math.round(58 * sb.dmgScale),
        life: 2.3,
        homing: true,
        col: '#fde047',
        r: 4,
      });
    }
    playSfxThrottled(game, sb, 'sword', 0.16, { volume: 0.48 });
  } else {
    playSpaceSfx(game, sb, 'plasma_laser', 'gun', 0.11, { volume: 0.42 });
  }
}

function updateStarBeam(game, sb, dt) {
  const f = sb.flagship;
  const beam = f.starBeam;
  if (beam.state === 'idle') return;

  beam.angle = f.angle;
  const muzzleX = f.x + Math.cos(beam.angle) * 26;
  const muzzleY = f.y + Math.sin(beam.angle) * 26;

  if (beam.state === 'charge') {
    beam.timer -= dt;
    // 蓄力粒子向舰首主炮口疯狂坍缩聚能
    for (let i = 0; i < 4; i++) {
      const a = Math.random() * TWO_PI;
      const dist = 36 + Math.random() * 48;
      sb.particles.push({
        x: muzzleX + Math.cos(a) * dist,
        y: muzzleY + Math.sin(a) * dist,
        vx: -Math.cos(a) * 190,
        vy: -Math.sin(a) * 190,
        life: 0.22,
        maxLife: 0.22,
        sz: 3,
        col: i % 2 === 0 ? '#fde047' : '#38f9d7',
      });
    }
    if (beam.timer <= 0) {
      beam.state = 'firing';
      beam.timer = 1.65;
      beam.tickAcc = 0;
      sb.screenShake = Math.max(sb.screenShake, 12);
      sb.screenFlash = Math.max(sb.screenFlash, 0.28);
      sb.screenFlashCol = '#fde047';
      spawnShockwave(sb, muzzleX, muzzleY, 16, 160, '#fde047', 0.36, 5);
      playSpaceSfx(game, sb, 'yamato_beam', 'orbital', 0.05);
      playSfxThrottled(game, sb, 'lightning', 0.05);
    }
    return;
  }

  if (beam.state === 'firing') {
    beam.timer -= dt;
    sb.screenShake = Math.max(sb.screenShake, 11.5);
    // 微弱后坐力
    f.vx -= Math.cos(beam.angle) * 160 * dt;
    f.vy -= Math.sin(beam.angle) * 160 * dt;

    const beamLen = 2200;
    const x2 = muzzleX + Math.cos(beam.angle) * beamLen;
    const y2 = muzzleY + Math.sin(beam.angle) * beamLen;
    const halfWidth = 30; // 48px 可视主炮 + 能量外晕判定

    beam.tickAcc += dt;
    if (beam.tickAcc >= 0.065) {
      beam.tickAcc = 0;
      const tickDmg = Math.round(138 * sb.dmgScale);

      // 瞬间蒸发沿途敌方截击机/护卫舰/巡洋舰
      for (let i = sb.enemies.length - 1; i >= 0; i--) {
        const en = sb.enemies[i];
        const hitR = halfWidth + en.radius;
        if (pointToSegmentDistSq(en.x, en.y, muzzleX, muzzleY, x2, y2) <= hitR * hitR) {
          damageEnemyShip(game, sb, en, Math.round(tickDmg * 1.4), '#fde047');
          spawnBurstParticles(sb, en.x, en.y, ['#fde047', '#38f9d7', '#ffffff'], 5, 160);
        }
      }

      // 融化泰坦轨道炮塔
      const boss = sb.boss;
      if (boss.hp > 0) {
        for (const sp of boss.spires) {
          if (sp.hp <= 0) continue;
          const hitR = halfWidth + 14;
          if (pointToSegmentDistSq(sp.x, sp.y, muzzleX, muzzleY, x2, y2) <= hitR * hitR) {
            damageBossSpire(game, sb, sp, Math.round(tickDmg * 0.9), '#fde047');
          }
        }
        // 轰击泰坦主体与行星护盾
        const bossHitR = halfWidth + (boss.shield > 1 ? boss.shieldRadius : boss.radius);
        if (pointToSegmentDistSq(boss.x, boss.y, muzzleX, muzzleY, x2, y2) <= bossHitR * bossHitR) {
          damageBoss(game, sb, tickDmg, Math.atan2(muzzleY - boss.y, muzzleX - boss.x), '#fde047', true);
          spawnBurstParticles(sb, boss.x - Math.cos(beam.angle) * 58, boss.y - Math.sin(beam.angle) * 58, ['#fde047', '#38f9d7', '#ffffff'], 7, 210);
        }
      }
    }

    if (beam.timer <= 0) {
      beam.state = 'idle';
    }
  }
}

// ============================================================================
//  友军星际舰队 AI（16–36 艘战舰编队狗斗 / 绕飞 / 齐射）
// ============================================================================
function updateAlliedFleet(game, sb, dt) {
  const f = sb.flagship;
  const boss = sb.boss;

  // 若战损过半，每 11 秒从我方母港曲率跃迁增援 3 艘战舰，维持史诗舰队规模
  sb.reinforceCd -= dt;
  if (sb.reinforceCd <= 0 && sb.allies.length < Math.max(12, Math.floor(sb.desiredAllies * 0.65))) {
    sb.reinforceCd = 10.5;
    const kinds = ['interceptor', 'frigate', 'cruiser'];
    for (let i = 0; i < 3; i++) {
      const rx = clamp(f.x - 190 + (Math.random() - 0.5) * 140, 100, ARENA_W - 100);
      const ry = clamp(f.y + (Math.random() - 0.5) * 260, 100, ARENA_H - 100);
      sb.allies.push(createAlliedShip(sb, kinds[i % kinds.length], rx, ry, sb.allies.length + i));
      spawnShockwave(sb, rx, ry, 8, 52, '#38f9d7', 0.35, 2);
    }
  }

  for (let i = sb.allies.length - 1; i >= 0; i--) {
    const ship = sb.allies[i];
    if (ship.hitFlash > 0) ship.hitFlash = Math.max(0, ship.hitFlash - dt);
    if (ship.alphaFlash > 0) ship.alphaFlash = Math.max(0, ship.alphaFlash - dt);
    if (ship.shield < ship.maxShield) {
      ship.shield = Math.min(ship.maxShield, ship.shield + ship.maxShield * 0.05 * dt);
    }

    // 选择交战目标
    let target = null;
    let bestScore = Infinity;
    const preferEscort = sb.fleetOrder === 'escort' || ship.kind === 'qilin_wing';

    for (const en of sb.enemies) {
      const d = Math.hypot(en.x - ship.x, en.y - ship.y);
      const dFlag = Math.hypot(en.x - f.x, en.y - f.y);
      const score = preferEscort ? (d * 0.6 + dFlag * 0.9) : d;
      if (score < bestScore) {
        bestScore = score;
        target = en;
      }
    }

    // 突击阵型下，战列舰与驱逐舰优先锁定敌方炮塔或泰坦主体
    if (boss.hp > 0 && (!target || (sb.fleetOrder === 'assault' && (ship.kind === 'cruiser' || ship.kind === 'frigate' || bestScore > 460)))) {
      const liveSpire = boss.spires.find((sp) => sp.hp > 0);
      target = liveSpire || boss;
    }

    // 计算理想飞行航点
    let goalX, goalY;
    if (sb.fleetOrder === 'escort') {
      const orbitA = sb.elapsed * 0.65 * ship.orbitDir + ship.orbitPhase;
      const r = ship.kind === 'qilin_wing' ? 95 : ship.kind === 'cruiser' ? 165 : 135;
      goalX = f.x + Math.cos(orbitA) * r;
      goalY = f.y + Math.sin(orbitA) * r;
    } else if (target) {
      const desiredDist = ship.kind === 'cruiser' ? 390 : ship.kind === 'frigate' ? 300 : 210;
      const angFromT = Math.atan2(ship.y - target.y, ship.x - target.x) + ship.orbitDir * 0.72;
      goalX = target.x + Math.cos(angFromT) * desiredDist;
      goalY = target.y + Math.sin(angFromT) * desiredDist;
    } else {
      goalX = f.x + 120;
      goalY = f.y;
    }

    const desiredAngle = Math.atan2(goalY - ship.y, goalX - ship.x);
    ship.angle = lerpAngle(ship.angle, desiredAngle, ship.turn * dt);

    const spdMult = sb.alphaStrikeBuff > 0 ? 1.42 : 1.0;
    const thrust = ship.spd * spdMult;
    ship.vx = lerp(ship.vx, Math.cos(ship.angle) * thrust, dt * 3.6);
    ship.vy = lerp(ship.vy, Math.sin(ship.angle) * thrust, dt * 3.6);

    ship.x = clamp(ship.x + ship.vx * dt, 70, ARENA_W - 70);
    ship.y = clamp(ship.y + ship.vy * dt, 70, ARENA_H - 70);

    // 轻微推进尾迹（截击机和麒麟僚机）
    if ((ship.kind === 'interceptor' || ship.kind === 'qilin_wing') && Math.random() < dt * 14) {
      sb.particles.push({
        x: ship.x - Math.cos(ship.angle) * 10,
        y: ship.y - Math.sin(ship.angle) * 10,
        vx: -ship.vx * 0.25,
        vy: -ship.vy * 0.25,
        life: 0.2,
        maxLife: 0.2,
        sz: 2,
        col: ship.kind === 'qilin_wing' ? '#fde047' : '#38f9d7',
      });
    }

    // 友舰自动开火
    const rateMult = sb.alphaStrikeBuff > 0 ? 1.5 : 1.0;
    ship.fireCd -= dt * rateMult;
    if (ship.fireCd <= 0 && target) {
      const dist = Math.hypot(target.x - ship.x, target.y - ship.y);
      if (dist <= ship.range + (target.radius || 20)) {
        ship.fireCd = ship.baseFireCd * (0.85 + Math.random() * 0.3);
        const aim = Math.atan2(target.y - ship.y, target.x - ship.x);

        if (ship.kind === 'interceptor') {
          sb.projectiles.push({
            team: 'ally', kind: 'sword_laser',
            x: ship.x + Math.cos(aim) * 10, y: ship.y + Math.sin(aim) * 10,
            vx: Math.cos(aim) * 760, vy: Math.sin(aim) * 760,
            angle: aim, dmg: ship.dmg, life: 1.2, col: '#5eead4', r: 3,
          });
        } else if (ship.kind === 'frigate') {
          const sx = -Math.sin(aim) * 6, sy = Math.cos(aim) * 6;
          for (const sgn of [-1, 1]) {
            sb.projectiles.push({
              team: 'ally', kind: 'plasma',
              x: ship.x + Math.cos(aim) * 12 + sx * sgn,
              y: ship.y + Math.sin(aim) * 12 + sy * sgn,
              vx: Math.cos(aim) * 690, vy: Math.sin(aim) * 690,
              angle: aim, dmg: Math.round(ship.dmg * 0.65), life: 1.4, col: '#38bdf8', r: 3.5,
            });
          }
        } else if (ship.kind === 'cruiser') {
          for (const sgn of [-1, 1]) {
            const a = aim + 0.24 * sgn;
            sb.projectiles.push({
              team: 'ally', kind: 'torpedo',
              x: ship.x + Math.cos(a) * 14, y: ship.y + Math.sin(a) * 14,
              vx: Math.cos(a) * 320, vy: Math.sin(a) * 320,
              angle: a, spd: 460, dmg: ship.dmg, life: 3.4, homing: true, col: '#f59e0b', r: 4.5,
            });
          }
        } else if (ship.kind === 'qilin_wing') {
          sb.projectiles.push({
            team: 'ally', kind: 'gold_lance',
            x: ship.x + Math.cos(aim) * 14, y: ship.y + Math.sin(aim) * 14,
            vx: Math.cos(aim) * 840, vy: Math.sin(aim) * 840,
            angle: aim, dmg: ship.dmg, life: 1.35, col: '#fde047', r: 4,
          });
        }
      }
    }
  }
}

// ============================================================================
//  敌方空间虫洞跃迁 & 护航星舰 AI
// ============================================================================
function updateWormholes(game, sb, dt) {
  for (let i = sb.wormholes.length - 1; i >= 0; i--) {
    const wh = sb.wormholes[i];
    wh.timer -= dt;
    wh.rot += dt * 4.2;
    if (wh.timer <= 0 && !wh.spawned) {
      wh.spawned = true;
      const cap = 24;
      for (let k = 0; k < wh.wave.length && sb.enemies.length < cap; k++) {
        const a = (k / wh.wave.length) * TWO_PI;
        sb.enemies.push(createEnemyShip(sb, wh.wave[k], wh.x + Math.cos(a) * 36, wh.y + Math.sin(a) * 36));
      }
      spawnShockwave(sb, wh.x, wh.y, 14, 110, '#c084fc', 0.45, 4);
      spawnBurstParticles(sb, wh.x, wh.y, ['#c084fc', '#f43f5e', '#ffffff'], 18, 180);
      playSfxThrottled(game, sb, 'magic', 0.1);
    }
    if (wh.timer <= -0.45) {
      sb.wormholes.splice(i, 1);
    }
  }
}

function updateEnemyFleet(game, sb, dt) {
  const f = sb.flagship;

  for (let i = sb.enemies.length - 1; i >= 0; i--) {
    const en = sb.enemies[i];
    if (en.hitFlash > 0) en.hitFlash = Math.max(0, en.hitFlash - dt);

    // 选择交战目标（优先附近友舰或旗舰）
    let target = f;
    let bestD = Math.hypot(f.x - en.x, f.y - en.y) * 0.92;
    for (const al of sb.allies) {
      const d = Math.hypot(al.x - en.x, al.y - en.y);
      if (d < bestD) {
        bestD = d;
        target = al;
      }
    }

    const desiredDist = en.kind === 'cruiser' ? 350 : en.kind === 'corvette' ? 290 : 210;
    const angFromT = Math.atan2(en.y - target.y, en.x - target.x) + en.orbitDir * 0.65;
    const gx = target.x + Math.cos(angFromT) * desiredDist;
    const gy = target.y + Math.sin(angFromT) * desiredDist;

    en.angle = lerpAngle(en.angle, Math.atan2(gy - en.y, gx - en.x), en.turn * dt);
    en.vx = lerp(en.vx, Math.cos(en.angle) * en.spd, dt * 3.0);
    en.vy = lerp(en.vy, Math.sin(en.angle) * en.spd, dt * 3.0);
    en.x = clamp(en.x + en.vx * dt, 70, ARENA_W - 70);
    en.y = clamp(en.y + en.vy * dt, 70, ARENA_H - 70);

    en.fireCd -= dt;
    if (en.fireCd <= 0) {
      const d = Math.hypot(target.x - en.x, target.y - en.y);
      if (d <= en.range + 40) {
        en.fireCd = en.baseFireCd * (0.85 + Math.random() * 0.35);
        const aim = Math.atan2(target.y - en.y, target.x - en.x);
        if (en.kind === 'fighter') {
          sb.projectiles.push({
            team: 'enemy', kind: 'e_laser',
            x: en.x + Math.cos(aim) * 10, y: en.y + Math.sin(aim) * 10,
            vx: Math.cos(aim) * 460, vy: Math.sin(aim) * 460,
            angle: aim, dmg: en.dmg, life: 2.0, col: sb.theme.enemyAccent, r: 3.5,
          });
        } else if (en.kind === 'corvette') {
          for (const sgn of [-1, 1]) {
            const a = aim + 0.16 * sgn;
            sb.projectiles.push({
              team: 'enemy', kind: 'e_orb',
              x: en.x + Math.cos(a) * 12, y: en.y + Math.sin(a) * 12,
              vx: Math.cos(a) * 355, vy: Math.sin(a) * 355,
              angle: a, dmg: en.dmg, life: 2.5, col: '#f43f5e', r: 4.5,
            });
          }
        } else {
          // 重型巡洋舰三联扇形暗物质炮
          for (let k = -1; k <= 1; k++) {
            const a = aim + k * 0.18;
            sb.projectiles.push({
              team: 'enemy', kind: 'e_plasma',
              x: en.x + Math.cos(a) * 16, y: en.y + Math.sin(a) * 16,
              vx: Math.cos(a) * 390, vy: Math.sin(a) * 390,
              angle: a, dmg: en.dmg, life: 2.6, col: '#e879f9', r: 5,
            });
          }
        }
      }
    }
  }
}

// ============================================================================
//  巨型轨道戴森泰坦 Boss 逻辑（6座可破坏炮塔 + 行星护盾 + 弹幕 + 绯红死光 + 虫洞）
// ============================================================================
function updateBoss(game, sb, dt) {
  const boss = sb.boss;
  const f = sb.flagship;
  if (!boss || boss.hp <= 0) return;

  if (boss.hitFlash > 0) boss.hitFlash = Math.max(0, boss.hitFlash - dt);
  if (boss.shieldFlash > 0) boss.shieldFlash = Math.max(0, boss.shieldFlash - dt);

  // 二阶段狂暴切换（55% 血量以下）
  if (boss.phase === 1 && boss.hp <= boss.maxHp * 0.55) {
    boss.phase = 2;
    sb.screenShake = Math.max(sb.screenShake, 10);
    spawnShockwave(sb, boss.x, boss.y, 40, 420, '#f43f5e', 0.75, 6);
    spawnFloatText(sb, boss.x, boss.y - 92, '🔥 泰坦核心超载 · 二阶段狂暴！', '#fda4af', 1.6);
    game.audio?.play?.('boss');
  }

  // 泰坦缓慢在星域中威严巡航悬浮
  const hoverX = boss.anchorX + Math.sin(sb.elapsed * 0.28) * 130;
  const hoverY = boss.anchorY + Math.cos(sb.elapsed * 0.42) * 190;
  boss.x = lerp(boss.x, hoverX, dt * 0.7);
  boss.y = lerp(boss.y, hoverY, dt * 0.7);
  boss.rot += dt * (boss.phase >= 2 ? 0.24 : 0.15);
  boss.shieldRot -= dt * 0.62;

  // 行星能量护盾缓慢再生（被击碎后有 12 秒虚弱空窗，且剩余炮塔越少再生越慢）
  const liveSpires = boss.spires.filter((sp) => sp.hp > 0).length;
  if (boss.shieldBrokenTimer > 0) {
    boss.shieldBrokenTimer = Math.max(0, boss.shieldBrokenTimer - dt);
  } else if (boss.shield < boss.maxShield) {
    const regenFactor = 0.014 + (liveSpires / 6) * 0.024;
    boss.shield = Math.min(boss.maxShield, boss.shield + boss.maxShield * regenFactor * dt);
  }

  // 更新 6 座可破坏轨道武器炮塔
  for (const sp of boss.spires) {
    const worldAng = sp.baseAngle + boss.rot;
    sp.x = boss.x + Math.cos(worldAng) * 54;
    sp.y = boss.y + Math.sin(worldAng) * 54;
    if (sp.hitFlash > 0) sp.hitFlash = Math.max(0, sp.hitFlash - dt);
    if (sp.chargeGlow > 0) sp.chargeGlow = Math.max(0, sp.chargeGlow - dt * 2.5);
    if (sp.hp <= 0) {
      // 已摧毁炮塔持续冒出焦烟火花
      if (Math.random() < dt * 6) {
        sb.particles.push({
          x: sp.x + (Math.random() - 0.5) * 8,
          y: sp.y + (Math.random() - 0.5) * 8,
          vx: (Math.random() - 0.5) * 35,
          vy: (Math.random() - 0.5) * 35,
          life: 0.45, maxLife: 0.45, sz: 2,
          col: Math.random() > 0.4 ? '#f97316' : '#57534e',
        });
      }
      continue;
    }

    sp.aimAngle = Math.atan2(f.y - sp.y, f.x - sp.x);
    sp.fireCd -= dt * (boss.phase >= 2 ? 1.25 : 1.0);
    if (sp.fireCd <= 0) {
      sp.fireCd = sp.kind === 'plasma' ? (2.3 + Math.random() * 0.7) : (3.1 + Math.random() * 0.9);
      sp.chargeGlow = 1.0;
      const distF = Math.hypot(f.x - sp.x, f.y - sp.y);
      if (distF < 1350) {
        const dmg = Math.round((sp.kind === 'plasma' ? 28 : 38) * (1 + (sb.scaleIndex - 2) * 0.24));
        if (sp.kind === 'plasma') {
          for (const spread of [-0.14, 0, 0.14]) {
            const a = sp.aimAngle + spread;
            sb.projectiles.push({
              team: 'enemy', kind: 'e_orb',
              x: sp.x + Math.cos(a) * 14, y: sp.y + Math.sin(a) * 14,
              vx: Math.cos(a) * 330, vy: Math.sin(a) * 330,
              angle: a, dmg, life: 3.4, col: '#fb7185', r: 5,
            });
          }
        } else {
          // 虚空追踪飞弹（转弯速度温和，易机动摆脱）
          sb.projectiles.push({
            team: 'enemy', kind: 'e_missile',
            x: sp.x + Math.cos(sp.aimAngle) * 14, y: sp.y + Math.sin(sp.aimAngle) * 14,
            vx: Math.cos(sp.aimAngle) * 260, vy: Math.sin(sp.aimAngle) * 260,
            angle: sp.aimAngle, spd: 310, dmg, life: 4.0, homing: true, col: '#c084fc', r: 5.5,
          });
        }
      }
    }
  }

  // 螺旋弹幕等离子环（留有可穿行间隙，极具弹幕美感）
  boss.ringCd -= dt;
  if (boss.ringCd <= 0) {
    boss.ringCd = boss.phase >= 2 ? 3.2 : 4.4;
    boss.ringSpiralOffset += 0.38;
    const count = (boss.phase >= 2 ? 16 : 12) + Math.floor(liveSpires * 0.8);
    const dmg = Math.round(24 * (1 + (sb.scaleIndex - 2) * 0.22));
    for (let i = 0; i < count; i++) {
      // 保留一对导航缺口方便走位
      if (i % 7 === 0) continue;
      const a = boss.ringSpiralOffset + (i / count) * TWO_PI;
      sb.projectiles.push({
        team: 'enemy', kind: 'e_ring',
        x: boss.x + Math.cos(a) * 62,
        y: boss.y + Math.sin(a) * 62,
        vx: Math.cos(a) * 245,
        vy: Math.sin(a) * 245,
        angle: a, dmg, life: 4.5,
        col: i % 2 === 0 ? '#f43f5e' : '#c084fc',
        r: 5.5,
      });
    }
    spawnShockwave(sb, boss.x, boss.y, 45, 130, '#f43f5e', 0.35, 3);
    playSfxThrottled(game, sb, 'magic', 0.25, { volume: 0.55 });
  }

  // 周期性开启空间跃迁虫洞召唤敌方护航编队
  boss.wormholeCd -= dt;
  if (boss.wormholeCd <= 0 && sb.enemies.length < 18 && sb.wormholes.length < 2) {
    boss.wormholeCd = boss.phase >= 2 ? 13.5 : 17.5;
    const side = Math.random() > 0.5 ? 1 : -1;
    const wx = clamp(boss.x + (Math.random() - 0.5) * 420, 260, ARENA_W - 260);
    const wy = clamp(boss.y + side * (260 + Math.random() * 140), 220, ARENA_H - 220);
    sb.wormholes.push({
      x: wx,
      y: wy,
      timer: 1.8,
      maxTimer: 1.8,
      rot: 0,
      spawned: false,
      wave: boss.phase >= 2
        ? ['fighter', 'fighter', 'corvette', 'cruiser']
        : ['fighter', 'fighter', 'fighter', 'corvette'],
    });
    spawnFloatText(sb, wx, wy - 44, '🌀 空间跃迁虫洞开启！', '#c084fc', 1.4);
    playSfxThrottled(game, sb, 'warn', 0.25);
  }

  // 戏剧化绯红歼灭死光横扫（1.2秒红线预警 → 2.1秒宽幅横扫激光！）
  const dr = boss.deathRay;
  if (dr.state === 'idle') {
    dr.cd -= dt;
    if (dr.cd <= 0) {
      dr.state = 'telegraph';
      dr.timer = 1.20;
      const toFlag = Math.atan2(f.y - boss.y, f.x - boss.x);
      dr.sweepDir = Math.random() > 0.5 ? 1 : -1;
      // 预警线落在旗舰侧翼 44° 处，随后朝旗舰方向横扫
      dr.angle = toFlag - dr.sweepDir * 0.76;
      dr.sweepRate = boss.phase >= 2 ? 0.92 : 0.76;
      playSfxThrottled(game, sb, 'warn', 0.1);
      spawnFloatText(sb, boss.x, boss.y - 84, '⚠️ 绯红死光充能预警！', '#fda4af', 1.35);
    }
  } else if (dr.state === 'telegraph') {
    dr.timer -= dt;
    if (Math.random() < dt * 36) {
      const a = Math.random() * TWO_PI;
      sb.particles.push({
        x: boss.x + Math.cos(a) * 58,
        y: boss.y + Math.sin(a) * 58,
        vx: -Math.cos(a) * 140,
        vy: -Math.sin(a) * 140,
        life: 0.28, maxLife: 0.28, sz: 3, col: '#f43f5e',
      });
    }
    if (dr.timer <= 0) {
      dr.state = 'firing';
      dr.timer = 2.15;
      dr.tickAcc = 0;
      sb.screenShake = Math.max(sb.screenShake, 8);
      playSfxThrottled(game, sb, 'orbital', 0.1);
    }
  } else if (dr.state === 'firing') {
    dr.timer -= dt;
    dr.angle += dr.sweepDir * dr.sweepRate * dt;
    sb.screenShake = Math.max(sb.screenShake, 4.5);

    const rayLen = 2100;
    const x2 = boss.x + Math.cos(dr.angle) * rayLen;
    const y2 = boss.y + Math.sin(dr.angle) * rayLen;

    dr.tickAcc += dt;
    if (dr.tickAcc >= 0.08) {
      dr.tickAcc = 0;
      // 命中玩家旗舰（右键曲率瞬移的无敌帧可直接穿越！）
      const flagR = 20 + f.radius;
      if (pointToSegmentDistSq(f.x, f.y, boss.x, boss.y, x2, y2) <= flagR * flagR) {
        damageFlagship(game, sb, Math.round(52 * (1 + (sb.scaleIndex - 2) * 0.22)));
      }
      // 命中友军战舰
      for (let i = sb.allies.length - 1; i >= 0; i--) {
        const al = sb.allies[i];
        const ar = 18 + al.radius;
        if (pointToSegmentDistSq(al.x, al.y, boss.x, boss.y, x2, y2) <= ar * ar) {
          damageAlliedShip(sb, al, Math.round(36 * (1 + (sb.scaleIndex - 2) * 0.2)));
        }
      }
    }

    if (dr.timer <= 0) {
      dr.state = 'idle';
      dr.cd = boss.phase >= 2 ? 6.8 : 9.2;
    }
  }
}

// ============================================================================
//  弹幕、归航鱼雷与 36 柄星辰飞剑碰撞结算
// ============================================================================
function updateProjectiles(game, sb, dt) {
  const f = sb.flagship;
  const boss = sb.boss;

  for (let i = sb.projectiles.length - 1; i >= 0; i--) {
    const p = sb.projectiles[i];
    p.life -= dt;
    if (p.life <= 0) {
      sb.projectiles.splice(i, 1);
      continue;
    }

    // 归航导弹 / 飞剑平滑追踪
    if (p.homing) {
      let tx = null, ty = null;
      if (p.team === 'ally') {
        let best = 680 * 680;
        for (const en of sb.enemies) {
          const d2 = distSq(p.x, p.y, en.x, en.y);
          if (d2 < best) { best = d2; tx = en.x; ty = en.y; }
        }
        if (tx === null && boss.hp > 0) {
          const liveSp = boss.spires.find((sp) => sp.hp > 0);
          tx = liveSp ? liveSp.x : boss.x;
          ty = liveSp ? liveSp.y : boss.y;
        }
      } else {
        tx = f.x; ty = f.y;
      }
      if (tx !== null) {
        const desired = Math.atan2(ty - p.y, tx - p.x);
        const turnRate = p.team === 'ally' ? 5.6 : 2.2;
        p.angle = lerpAngle(p.angle, desired, turnRate * dt);
        const sp = p.spd || Math.hypot(p.vx, p.vy);
        p.vx = Math.cos(p.angle) * sp;
        p.vy = Math.sin(p.angle) * sp;
      }
      if (Math.random() < dt * 28) {
        sb.particles.push({
          x: p.x, y: p.y, vx: -p.vx * 0.12, vy: -p.vy * 0.12,
          life: 0.22, maxLife: 0.22, sz: 2, col: p.col,
        });
      }
    }

    p.x += p.vx * dt;
    p.y += p.vy * dt;

    if (p.x < -80 || p.x > ARENA_W + 80 || p.y < -80 || p.y > ARENA_H + 80) {
      sb.projectiles.splice(i, 1);
      continue;
    }

    let hit = false;

    if (p.team === 'ally') {
      // 命中敌方护航星舰
      for (let j = sb.enemies.length - 1; j >= 0; j--) {
        const en = sb.enemies[j];
        const hr = p.r + en.radius;
        if (distSq(p.x, p.y, en.x, en.y) <= hr * hr) {
          damageEnemyShip(game, sb, en, p.dmg, p.col);
          hit = true;
          break;
        }
      }
      // 命中泰坦轨道炮塔（仅在炮塔存活时优先命中）
      if (!hit && boss.hp > 0) {
        for (const sp of boss.spires) {
          if (sp.hp <= 0) continue;
          const hr = p.r + 14;
          if (distSq(p.x, p.y, sp.x, sp.y) <= hr * hr) {
            damageBossSpire(game, sb, sp, p.dmg, p.col);
            hit = true;
            break;
          }
        }
      }
      // 命中泰坦行星护盾或本体
      if (!hit && boss.hp > 0) {
        const bRadius = boss.shield > 1 ? boss.shieldRadius : boss.radius;
        const hr = p.r + bRadius;
        if (distSq(p.x, p.y, boss.x, boss.y) <= hr * hr) {
          damageBoss(game, sb, p.dmg, Math.atan2(p.y - boss.y, p.x - boss.x), p.col, false);
          hit = true;
        }
      }
    } else {
      // 敌方弹幕命中玩家旗舰
      const fhr = p.r + f.radius * 0.85;
      if (distSq(p.x, p.y, f.x, f.y) <= fhr * fhr) {
        damageFlagship(game, sb, p.dmg);
        hit = true;
      }
      // 敌方弹幕命中友军战舰
      if (!hit) {
        for (let j = sb.allies.length - 1; j >= 0; j--) {
          const al = sb.allies[j];
          const ahr = p.r + al.radius;
          if (distSq(p.x, p.y, al.x, al.y) <= ahr * ahr) {
            damageAlliedShip(sb, al, p.dmg);
            hit = true;
            break;
          }
        }
      }
    }

    if (hit) {
      spawnBurstParticles(sb, p.x, p.y, [p.col, '#ffffff'], p.kind === 'torpedo' ? 9 : 4, p.kind === 'torpedo' ? 140 : 80);
      sb.projectiles.splice(i, 1);
    }
  }
}

function updateCelestialSwords(game, sb, dt) {
  const boss = sb.boss;
  for (let i = sb.celestialSwords.length - 1; i >= 0; i--) {
    const sw = sb.celestialSwords[i];
    sw.life -= dt;
    if (sw.life <= 0) {
      sb.celestialSwords.splice(i, 1);
      continue;
    }

    if (sw.delay > 0) {
      sw.delay -= dt;
      // 蓄势锁敌指向泰坦或最近敌舰
      let tx = boss.x, ty = boss.y;
      if (sb.enemies.length > 0 && i % 2 === 0) {
        const pick = sb.enemies[i % sb.enemies.length];
        tx = pick.x; ty = pick.y;
      }
      sw.angle = lerpAngle(sw.angle, Math.atan2(ty - sw.y, tx - sw.x), dt * 14);
      continue;
    }

    // 寻敌急袭
    let tx = boss.hp > 0 ? boss.x : sw.x + Math.cos(sw.angle) * 400;
    let ty = boss.hp > 0 ? boss.y : sw.y + Math.sin(sw.angle) * 400;
    let bestD2 = 720 * 720;
    for (const en of sb.enemies) {
      if (sw.hitIds.has(en)) continue;
      const d2 = distSq(sw.x, sw.y, en.x, en.y);
      if (d2 < bestD2) { bestD2 = d2; tx = en.x; ty = en.y; }
    }
    const desired = Math.atan2(ty - sw.y, tx - sw.x);
    sw.angle = lerpAngle(sw.angle, desired, dt * 6.5);
    const spd = 940;
    sw.vx = Math.cos(sw.angle) * spd;
    sw.vy = Math.sin(sw.angle) * spd;
    sw.x += sw.vx * dt;
    sw.y += sw.vy * dt;

    if (Math.random() < dt * 34) {
      sb.particles.push({
        x: sw.x, y: sw.y, vx: -sw.vx * 0.1, vy: -sw.vy * 0.1,
        life: 0.24, maxLife: 0.24, sz: 3, col: Math.random() > 0.5 ? '#c084fc' : '#fde047',
      });
    }

    // 剑刃穿刺判定
    for (let j = sb.enemies.length - 1; j >= 0; j--) {
      const en = sb.enemies[j];
      if (sw.hitIds.has(en)) continue;
      if (distSq(sw.x, sw.y, en.x, en.y) <= (18 + en.radius) ** 2) {
        sw.hitIds.add(en);
        damageEnemyShip(game, sb, en, Math.round(sw.dmg * 1.35), '#e879f9');
        spawnBurstParticles(sb, en.x, en.y, ['#c084fc', '#fde047', '#ffffff'], 8, 170);
        sw.pierce--;
        if (sw.pierce <= 0) break;
      }
    }

    if (sw.pierce > 0 && boss.hp > 0) {
      for (const sp of boss.spires) {
        if (sp.hp <= 0 || sw.hitIds.has(sp)) continue;
        if (distSq(sw.x, sw.y, sp.x, sp.y) <= 28 * 28) {
          sw.hitIds.add(sp);
          damageBossSpire(game, sb, sp, sw.dmg, '#e879f9');
          sw.pierce--;
          break;
        }
      }
    }

    if (sw.pierce > 0 && boss.hp > 0 && !sw.hitIds.has(boss)) {
      const bR = boss.shield > 1 ? boss.shieldRadius : boss.radius;
      if (distSq(sw.x, sw.y, boss.x, boss.y) <= (bR + 14) ** 2) {
        sw.hitIds.add(boss);
        damageBoss(game, sb, sw.dmg, Math.atan2(sw.y - boss.y, sw.x - boss.x), '#e879f9', true);
        spawnShockwave(sb, sw.x, sw.y, 6, 46, '#c084fc', 0.25, 2);
        sw.pierce = 0;
      }
    }

    if (sw.pierce <= 0) {
      sb.celestialSwords.splice(i, 1);
    }
  }
}

// ============================================================================
//  伤害结算与超新星终结演出
// ============================================================================
function damageFlagship(game, sb, rawDmg) {
  const f = sb.flagship;
  if (!f || f.invuln > 0 || sb.victorySeq || sb.defeatSeq) return;
  if (game?._devGodMode) {
    f.hp = f.maxHp;
    f.shield = f.maxShield;
    f.shieldFlash = 0.35;
    return;
  }

  let dmg = rawDmg;
  if (f.overchargeTimer > 0) dmg = Math.round(dmg * 0.45);
  f.shieldRegenDelay = 3.2;

  if (f.shield > 0) {
    const absorbed = Math.min(f.shield, dmg);
    f.shield -= absorbed;
    dmg -= absorbed;
    f.shieldFlash = 0.65;
  }
  if (dmg > 0) {
    f.hp -= dmg;
    f.hitFlash = 0.22;
    sb.vignetteFlash = Math.max(sb.vignetteFlash, 0.55);
    sb.screenShake = Math.max(sb.screenShake, 5.5);
    playSfxThrottled(game, sb, 'hurt', 0.18, { volume: 0.7 });
  } else {
    sb.screenShake = Math.max(sb.screenShake, 2.5);
  }

  if (f.hp <= 0) {
    f.hp = 0;
    sb.defeatSeq = { timer: 0 };
    sb.screenFlash = 0.55;
    sb.screenFlashCol = '#38f9d7';
    spawnShockwave(sb, f.x, f.y, 16, 280, '#38f9d7', 0.8, 6);
    spawnBurstParticles(sb, f.x, f.y, ['#38f9d7', '#fde047', '#ffffff'], 40, 260);
    game.audio?.play?.('dash');
    game.toast?.('⚠️ 旗舰护盾与主甲危急！紧急启动【太初曲率逃生跃迁】！', 'warn');
  }
}

function damageAlliedShip(sb, ship, dmg) {
  let rem = dmg;
  if (ship.shield > 0) {
    const ab = Math.min(ship.shield, rem);
    ship.shield -= ab;
    rem -= ab;
  }
  if (rem > 0) {
    ship.hp -= rem;
    ship.hitFlash = 0.16;
  }
  if (ship.hp <= 0) {
    const idx = sb.allies.indexOf(ship);
    if (idx !== -1) sb.allies.splice(idx, 1);
    spawnBurstParticles(sb, ship.x, ship.y, ['#38f9d7', '#f59e0b', '#ffffff'], 14, 170);
    spawnShipDebris(sb, ship.x, ship.y, 4, '#67e8f9');
    spawnShockwave(sb, ship.x, ship.y, 6, 44, '#38f9d7', 0.28, 2);
  }
}

function damageEnemyShip(game, sb, en, dmg, col = '#fde047') {
  en.hp -= dmg;
  en.hitFlash = 0.16;
  if (en.hp <= 0) {
    const idx = sb.enemies.indexOf(en);
    if (idx !== -1) sb.enemies.splice(idx, 1);
    const big = en.kind === 'cruiser';
    spawnBurstParticles(sb, en.x, en.y, [sb.theme.enemyAccent, '#fde047', '#ffffff'], big ? 28 : 14, big ? 230 : 165);
    spawnShipDebris(sb, en.x, en.y, big ? 9 : 4, sb.theme.enemyAccent);
    spawnShockwave(sb, en.x, en.y, 8, big ? 86 : 46, sb.theme.enemyAccent, 0.34, big ? 4 : 2);
    if (big) sb.screenShake = Math.max(sb.screenShake, 5);
    playSfxThrottled(game, sb, 'hit', 0.08, { volume: big ? 0.8 : 0.45 });
  } else if (Math.random() < 0.25) {
    spawnFloatText(sb, en.x, en.y - 14, `-${dmg}`, col, 0.65);
  }
}

function damageBossSpire(game, sb, sp, dmg, col = '#fde047') {
  if (sp.hp <= 0) return;
  const boss = sb.boss;
  // 若泰坦行星护盾仍在，炮塔只承受 65% 穿透伤害，同时分流削弱行星护盾
  let actual = dmg;
  if (boss.shield > 1) {
    const shHit = Math.round(dmg * 0.45);
    boss.shield = Math.max(0, boss.shield - shHit);
    boss.shieldFlash = 0.35;
    actual = Math.round(dmg * 0.68);
  }
  sp.hp -= actual;
  sp.hitFlash = 0.16;

  if (sp.hp <= 0) {
    sp.hp = 0;
    // 炮塔殉爆：对泰坦核心造成剧烈震荡真伤 + 削弱护盾
    const bonusCoreDmg = Math.round(boss.maxHp * 0.045);
    boss.hp = Math.max(1, boss.hp - bonusCoreDmg);
    boss.shield = Math.max(0, boss.shield - Math.round(boss.maxShield * 0.18));
    boss.hitFlash = 0.28;
    sb.screenShake = Math.max(sb.screenShake, 9.5);
    spawnShockwave(sb, sp.x, sp.y, 10, 125, '#fde047', 0.45, 4);
    spawnBurstParticles(sb, sp.x, sp.y, ['#fde047', '#f97316', '#f43f5e', '#ffffff'], 30, 260);
    spawnShipDebris(sb, sp.x, sp.y, 10, '#f97316');
    spawnFloatText(sb, sp.x, sp.y - 22, `💥 轨道炮塔摧毁！核心震荡 -${bonusCoreDmg}`, '#fde047', 1.45);
    playSfxThrottled(game, sb, 'cannon', 0.05);
  } else if (Math.random() < 0.2) {
    spawnFloatText(sb, sp.x, sp.y - 16, `-${actual}`, col, 0.65);
  }
}

function damageBoss(game, sb, dmg, impactAngle, col = '#fde047', isHeavy = false) {
  const boss = sb.boss;
  if (!boss || boss.hp <= 0 || sb.victorySeq) return;

  if (boss.shield > 1) {
    boss.shield -= dmg;
    boss.shieldFlash = Math.min(1.0, boss.shieldFlash + 0.38);
    boss.shieldHitAngle = impactAngle;
    if (isHeavy) playSpaceSfx(game, sb, 'shield_hit', 'hit', 0.12, { volume: 0.55 });
    if (isHeavy || Math.random() < 0.24) {
      spawnFloatText(sb, boss.x + Math.cos(impactAngle) * 76, boss.y + Math.sin(impactAngle) * 76, `🛡️-${dmg}`, '#67e8f9', 0.72);
    }
    if (boss.shield <= 0) {
      boss.shield = 0;
      boss.shieldBrokenTimer = 12.0;
      sb.screenShake = Math.max(sb.screenShake, 9);
      spawnShockwave(sb, boss.x, boss.y, 76, 260, '#38bdf8', 0.55, 6);
      // 48 片蓝青护盾晶体碎裂飞散
      for (let i = 0; i < 48; i++) {
        const a = (i / 48) * TWO_PI + Math.random() * 0.1;
        const spd = 140 + Math.random() * 200;
        sb.particles.push({
          x: boss.x + Math.cos(a) * boss.shieldRadius,
          y: boss.y + Math.sin(a) * boss.shieldRadius,
          vx: Math.cos(a) * spd,
          vy: Math.sin(a) * spd,
          life: 0.7 + Math.random() * 0.4,
          maxLife: 1.1,
          sz: 3 + (i % 2),
          col: i % 2 === 0 ? '#67e8f9' : '#ffffff',
        });
      }
      spawnFloatText(sb, boss.x, boss.y - 96, '💠 行星护盾击碎！全舰集火母舰核心！', '#67e8f9', 1.65);
      playSfxThrottled(game, sb, 'lightning', 0.05);
    }
    return;
  }

  boss.hp -= dmg;
  boss.hitFlash = 0.14;
  if (isHeavy || Math.random() < 0.28) {
    spawnFloatText(sb, boss.x + (Math.random() - 0.5) * 60, boss.y - 40 + (Math.random() - 0.5) * 35, `-${dmg}`, col, 0.8);
  }
  if (isHeavy) playSfxThrottled(game, sb, 'hit', 0.09, { volume: 0.75 });

  if (boss.hp <= 0) {
    boss.hp = 0;
    triggerBossSupernova(game, sb);
  }
}

// 电影级 Boss 陨落超新星大爆发（0.25秒慢动作顿帧 → 炫目白金闪屏 → 3重巨型超新星冲击波 + 145+ 发光星舰残骸！）
function triggerBossSupernova(game, sb) {
  if (sb.victorySeq) return;
  const boss = sb.boss;
  boss.deathRay.state = 'idle';
  sb.victorySeq = { timer: 0 };

  // 0.25 秒电影级慢动作顿帧 + 耀眼白金全屏闪爆
  sb.hitstopTimer = 0.25;
  sb.timeScale = 0.14;
  sb.screenShake = 14;
  sb.screenFlash = 0.96;
  sb.screenFlashCol = '#fef9c3';

  // 3 重巨型超新星扩散冲击波环（白金 / 苍青 / 绯紫）
  spawnShockwave(sb, boss.x, boss.y, 24, 960, '#ffffff', 1.55, 11);
  spawnShockwave(sb, boss.x, boss.y, 18, 820, '#fde047', 1.35, 9);
  spawnShockwave(sb, boss.x, boss.y, 12, 680, '#38f9d7', 1.18, 7);

  // 148 块发光星舰装甲碎片与恒星尘埃向全宇宙四射！
  const debrisCols = ['#fde047', '#f97316', '#f43f5e', '#38f9d7', '#e2e8f0', '#c084fc'];
  for (let i = 0; i < 148; i++) {
    const a = Math.random() * TWO_PI;
    const spd = 75 + Math.random() * 520;
    sb.debris.push({
      x: boss.x + (Math.random() - 0.5) * 60,
      y: boss.y + (Math.random() - 0.5) * 60,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd,
      rot: Math.random() * TWO_PI,
      vrot: (Math.random() - 0.5) * 10,
      w: 3 + Math.floor(Math.random() * 8),
      h: 2 + Math.floor(Math.random() * 6),
      col: debrisCols[i % debrisCols.length],
      glow: i % 3 === 0,
      life: 1.8 + Math.random() * 1.4,
      maxLife: 3.2,
    });
  }
  spawnBurstParticles(sb, boss.x, boss.y, ['#ffffff', '#fde047', '#f97316', '#38f9d7'], 90, 440);

  // 冲击波顺势清空残余敌舰与敌方弹幕
  for (const en of sb.enemies) {
    spawnBurstParticles(sb, en.x, en.y, ['#fde047', '#ffffff'], 10, 180);
  }
  sb.enemies.length = 0;
  sb.wormholes.length = 0;
  sb.projectiles = sb.projectiles.filter((p) => p.team === 'ally');

  playSpaceSfx(game, sb, 'supernova', 'orbital', 0.02);
  game.audio?.play?.('meteor');
  game.audio?.play?.('gong');
}

// ============================================================================
//  视觉特效池管理
// ============================================================================
function spawnShockwave(sb, x, y, r0, r1, col, dur = 0.45, width = 3) {
  sb.shockwaves.push({ x, y, r0, r1, col, life: dur, maxLife: dur, width });
}

function spawnBurstParticles(sb, x, y, cols, count, maxSpd) {
  const cap = 560;
  for (let i = 0; i < count; i++) {
    if (sb.particles.length >= cap) sb.particles.shift();
    const a = Math.random() * TWO_PI;
    const spd = (0.2 + Math.random() * 0.8) * maxSpd;
    const life = 0.28 + Math.random() * 0.45;
    sb.particles.push({
      x, y,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd,
      life, maxLife: life,
      sz: 2 + (Math.random() > 0.65 ? 2 : 0),
      col: cols[i % cols.length],
    });
  }
}

function spawnShipDebris(sb, x, y, count, accentCol) {
  for (let i = 0; i < count; i++) {
    if (sb.debris.length > 260) sb.debris.shift();
    const a = Math.random() * TWO_PI;
    const spd = 60 + Math.random() * 190;
    sb.debris.push({
      x, y,
      vx: Math.cos(a) * spd,
      vy: Math.sin(a) * spd,
      rot: Math.random() * TWO_PI,
      vrot: (Math.random() - 0.5) * 9,
      w: 3 + Math.floor(Math.random() * 4),
      h: 2 + Math.floor(Math.random() * 3),
      col: i % 2 === 0 ? accentCol : '#94a3b8',
      glow: i % 3 === 0,
      life: 0.9 + Math.random() * 0.6,
      maxLife: 1.5,
    });
  }
}

function spawnFloatText(sb, x, y, text, col = '#ffffff', life = 0.9) {
  if (sb.floats.length > 42) sb.floats.shift();
  let fy = y;
  for (let tries = 0; tries < 5; tries++) {
    const clash = sb.floats.some((f) => Math.abs(f.x - x) < 120 && Math.abs(f.y - fy) < 20);
    if (!clash) break;
    fy -= 21;
  }
  sb.floats.push({ x, y: fy, text, col, life, maxLife: life });
}

function updateVisualEffects(sb, dt) {
  for (let i = sb.shockwaves.length - 1; i >= 0; i--) {
    sb.shockwaves[i].life -= dt;
    if (sb.shockwaves[i].life <= 0) sb.shockwaves.splice(i, 1);
  }
  for (let i = sb.afterimages.length - 1; i >= 0; i--) {
    sb.afterimages[i].life -= dt;
    if (sb.afterimages[i].life <= 0) sb.afterimages.splice(i, 1);
  }
  for (let i = sb.particles.length - 1; i >= 0; i--) {
    const p = sb.particles[i];
    p.life -= dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.97;
    p.vy *= 0.97;
    if (p.life <= 0) sb.particles.splice(i, 1);
  }
  for (let i = sb.debris.length - 1; i >= 0; i--) {
    const d = sb.debris[i];
    d.life -= dt;
    d.x += d.vx * dt;
    d.y += d.vy * dt;
    d.vx *= 0.985;
    d.vy *= 0.985;
    d.rot += d.vrot * dt;
    if (d.life <= 0) sb.debris.splice(i, 1);
  }
  for (let i = sb.floats.length - 1; i >= 0; i--) {
    const fl = sb.floats[i];
    fl.life -= dt;
    fl.y -= 34 * dt;
    if (fl.life <= 0) sb.floats.splice(i, 1);
  }
}

function updateCamera(sb, W, H, dt) {
  const f = sb.flagship;
  const boss = sb.boss;
  let targetX = f.x + (sb.mouseScreenX - W * 0.5) * 0.22;
  let targetY = f.y + (sb.mouseScreenY - H * 0.5) * 0.22;

  // 若泰坦处于超新星爆发演出，镜头聚焦超新星奇观
  if (sb.victorySeq) {
    targetX = lerp(f.x, boss.x, 0.72);
    targetY = lerp(f.y, boss.y, 0.72);
  } else if (boss.hp > 0) {
    // 轻微拉向泰坦方向，兼顾宽阔视野与旗舰操作感
    const dBoss = Math.hypot(boss.x - f.x, boss.y - f.y);
    if (dBoss < 1050) {
      targetX = lerp(targetX, boss.x, 0.18);
      targetY = lerp(targetY, boss.y, 0.18);
    }
  }

  sb.camera.x = lerp(sb.camera.x, clamp(targetX, W * 0.35, ARENA_W - W * 0.35), Math.min(1, dt * 6.5));
  sb.camera.y = lerp(sb.camera.y, clamp(targetY, H * 0.35, ARENA_H - H * 0.35), Math.min(1, dt * 6.5));
}

// ============================================================================
//  60 FPS 全高清像素深空主画布渲染
// ============================================================================
export function renderSpaceBattle(ctx, canvas, game) {
  if (!ctx || !isSpaceBattleActive(game)) return;
  const sb = game.spaceBattle;
  const cv = canvas || ctx.canvas;
  if (cv && cv.id === 'gameCanvas' && typeof window !== 'undefined') {
    const ww = window.innerWidth || cv.width;
    const wh = window.innerHeight || cv.height;
    if (cv.width !== ww || cv.height !== wh) {
      cv.width = ww;
      cv.height = wh;
    }
  }
  const W = cv?.width || window.innerWidth || 1280;
  const H = cv?.height || window.innerHeight || 720;

  ensureSprites(sb.theme);
  ctx.save();
  ctx.imageSmoothingEnabled = false;

  // 1. 深空底色渐变 + 像素抖动宇宙星云 + 巨型宇宙天体（气态光环行星 / 黑洞 / 奇点神瞳）
  renderCosmicBackdrop(ctx, W, H, sb);

  // 2. 屏幕空间裂缝闪电（维度撕裂特效）
  renderDimensionalRifts(ctx, W, H, sb);

  // 3. 3 层视差闪烁像素星空
  renderParallaxStarfield(ctx, W, H, sb);

  // 4. 进入世界坐标（含屏幕震动偏移）
  const shakeX = sb.screenShake > 0.1 ? (Math.random() - 0.5) * sb.screenShake * 2 : 0;
  const shakeY = sb.screenShake > 0.1 ? (Math.random() - 0.5) * sb.screenShake * 2 : 0;
  const camLeft = sb.camera.x - W * 0.5 + shakeX;
  const camTop = sb.camera.y - H * 0.5 + shakeY;

  ctx.save();
  ctx.translate(-Math.round(camLeft), -Math.round(camTop));

  // 5. 柔和星域边界符文光幕（仅靠近边缘时隐现，绝无城墙/格子感）
  renderArenaBoundary(ctx, sb);

  // 6. 空间跃迁虫洞漩涡
  renderWormholes(ctx, sb);

  // 7. 曲率瞬移残影与底粒子
  renderAfterimages(ctx, sb);
  renderParticlesAndDebris(ctx, sb);

  // 8. 友军星际舰队（16–36 艘多舰种像素战舰）
  renderAlliedFleet(ctx, sb);

  // 9. 敌方护航星舰
  renderEnemyFleet(ctx, sb);

  // 10. 巨型 140×140 轨道戴森泰坦 Boss + 6座轨道炮塔 + 双层行星能量护盾 + 绯红死光
  renderBoss(ctx, sb);

  // 11. 玩家旗舰「太初仙舟战列旗舰」 + 旋转轨道护盾 + Q键太初歼星主炮
  renderFlagship(ctx, sb);

  // 12. 降维律令炮开局跨维主炮光束
  renderOpeningDimCannon(ctx, sb);

  // 13. 全部星际激光、等离子弹、归航鱼雷与 36 柄巨型星辰飞剑
  renderProjectiles(ctx, sb);
  renderCelestialSwords(ctx, sb);

  // 14. 冲击波光环（含 Boss 超新星三重巨型冲击波）
  renderShockwaves(ctx, sb);

  // 15. 飘动伤害与战况提示字
  renderFloats(ctx, sb);

  ctx.restore();

  // 16. 屏幕空间 HUD 辅助：泰坦离屏方位指针 + 深空战术小雷达 + 像素准星 + 受击红晕 + 超新星白金闪屏 + 凯旋横幅
  renderOffscreenBossIndicator(ctx, W, H, sb, camLeft, camTop);
  renderTacticalRadar(ctx, W, H, sb);
  renderCrosshair(ctx, sb);
  renderScreenPostFX(ctx, W, H, sb);

  ctx.restore();
}

function renderCosmicBackdrop(ctx, W, H, sb) {
  const grad = ctx.createLinearGradient(0, 0, 0, H);
  grad.addColorStop(0, sb.theme.bgTop);
  grad.addColorStop(1, sb.theme.bgBot);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, W, H);

  // 视差偏移的像素星云云图
  const neb = SPRITE_CACHE.nebulas[sb.theme.idx];
  if (neb) {
    const ox = -((sb.camera.x - ARENA_W * 0.5) * 0.04);
    const oy = -((sb.camera.y - ARENA_H * 0.5) * 0.04);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = 0.88;
    ctx.drawImage(neb, Math.round(ox - W * 0.06), Math.round(oy - H * 0.06), Math.round(W * 1.12), Math.round(H * 1.12));
    ctx.restore();
  }

  // 巨型宇宙天体奇观（气态光环行星 / 吞星黑洞 / 双奇点戴森环 / 多元神瞳）
  const body = SPRITE_CACHE.megabodies[sb.theme.idx];
  if (body) {
    const bx = W * 0.72 - (sb.camera.x - ARENA_W * 0.5) * 0.07;
    const by = H * 0.34 - (sb.camera.y - ARENA_H * 0.5) * 0.07;
    const drawSize = Math.round(Math.min(W, H) * 0.58);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.translate(Math.round(bx), Math.round(by));
    // 黑洞/奇点缓慢自转，气态巨行星保持倾角
    if (sb.theme.megabody !== 'ringed_giant') {
      ctx.rotate(Math.sin(sb.elapsed * 0.16) * 0.08);
    }
    ctx.globalAlpha = 0.92;
    ctx.drawImage(body, -drawSize / 2, -drawSize / 2, drawSize, drawSize);
    ctx.restore();
  }
}

function renderDimensionalRifts(ctx, W, H, sb) {
  if (sb.rifts.length === 0) return;
  ctx.save();
  for (const r of sb.rifts) {
    const alpha = Math.sin((r.life / r.maxLife) * Math.PI) * 0.85;
    if (alpha <= 0.02) continue;

    // 外层紫金空间撕裂辉光
    ctx.strokeStyle = sb.theme.riftEdge;
    ctx.globalAlpha = alpha * 0.42;
    ctx.lineWidth = 7;
    ctx.beginPath();
    r.pts.forEach((pt, idx) => {
      const jitter = Math.sin(sb.elapsed * 28 + idx * 3 + r.seed) * 3;
      const sx = pt.x * W + jitter;
      const sy = pt.y * H + jitter * 0.6;
      if (idx === 0) ctx.moveTo(sx, sy); else ctx.lineTo(sx, sy);
    });
    ctx.stroke();

    // 炽热核心锯齿闪电裂痕
    ctx.strokeStyle = sb.theme.riftColor;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = 2;
    ctx.stroke();

    ctx.strokeStyle = '#ffffff';
    ctx.globalAlpha = alpha * 0.85;
    ctx.lineWidth = 1;
    ctx.stroke();
  }
  ctx.restore();
}

function renderParallaxStarfield(ctx, W, H, sb) {
  const camX = sb.camera.x;
  const camY = sb.camera.y;
  const t = sb.elapsed;

  for (let i = 0; i < sb.stars.length; i++) {
    const st = sb.stars[i];
    const sx = (((st.x - camX * st.par) % W) + W) % W;
    const sy = (((st.y - camY * st.par) % H) + H) % H;
    const tw = 0.45 + 0.55 * Math.sin(t * st.spd + st.phase);
    ctx.globalAlpha = tw;
    ctx.fillStyle = st.col;
    const rx = Math.round(sx);
    const ry = Math.round(sy);
    ctx.fillRect(rx, ry, st.sz, st.sz);
    if (st.cross && tw > 0.68) {
      ctx.globalAlpha = tw * 0.65;
      ctx.fillRect(rx - 3, ry, st.sz + 6, 1);
      ctx.fillRect(rx, ry - 3, 1, st.sz + 6);
    }
  }
  ctx.globalAlpha = 1;
}

function renderArenaBoundary(ctx, sb) {
  const f = sb.flagship;
  const edgeDist = Math.min(f.x, ARENA_W - f.x, f.y, ARENA_H - f.y);
  const alpha = clamp(1 - edgeDist / 420, 0.08, 0.45);
  ctx.save();
  ctx.strokeStyle = `rgba(56, 249, 215, ${alpha.toFixed(2)})`;
  ctx.lineWidth = 2;
  ctx.setLineDash([14, 14]);
  ctx.strokeRect(48, 48, ARENA_W - 96, ARENA_H - 96);
  ctx.restore();
}

function renderWormholes(ctx, sb) {
  for (const wh of sb.wormholes) {
    const prog = 1 - clamp(wh.timer / wh.maxTimer, -0.3, 1);
    const r = 18 + Math.sin(clamp(prog, 0, 1) * Math.PI * 0.85) * 44;
    ctx.save();
    ctx.translate(Math.round(wh.x), Math.round(wh.y));
    ctx.rotate(wh.rot);
    // 漩涡外环
    ctx.strokeStyle = '#c084fc';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(4, r), 0, TWO_PI);
    ctx.stroke();

    ctx.strokeStyle = '#f43f5e';
    ctx.lineWidth = 2;
    for (let k = 0; k < 4; k++) {
      const a0 = k * Math.PI * 0.5;
      ctx.beginPath();
      ctx.arc(0, 0, Math.max(2, r * 0.68), a0, a0 + 0.9);
      ctx.stroke();
    }
    ctx.fillStyle = '#090314';
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(2, r * 0.45), 0, TWO_PI);
    ctx.fill();
    ctx.restore();
  }
}

function renderAfterimages(ctx, sb) {
  const spr = SPRITE_CACHE.flagship;
  if (!spr) return;
  for (const ai of sb.afterimages) {
    const a = clamp(ai.life / ai.maxLife, 0, 1) * 0.52;
    ctx.save();
    ctx.translate(Math.round(ai.x), Math.round(ai.y));
    ctx.rotate(ai.angle);
    ctx.globalAlpha = a;
    ctx.drawImage(spr, -spr.width * 0.6, -spr.height * 0.6, spr.width * 1.2, spr.height * 1.2);
    ctx.strokeStyle = ai.col;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, TWO_PI);
    ctx.stroke();
    ctx.restore();
  }
}

function renderParticlesAndDebris(ctx, sb) {
  for (const p of sb.particles) {
    ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
    ctx.fillStyle = p.col;
    ctx.fillRect(Math.round(p.x - p.sz * 0.5), Math.round(p.y - p.sz * 0.5), p.sz, p.sz);
  }
  ctx.globalAlpha = 1;

  for (const d of sb.debris) {
    const alpha = clamp(d.life / d.maxLife, 0, 1);
    ctx.save();
    ctx.translate(Math.round(d.x), Math.round(d.y));
    ctx.rotate(d.rot);
    ctx.globalAlpha = alpha;
    ctx.fillStyle = d.col;
    ctx.fillRect(-d.w * 0.5, -d.h * 0.5, d.w, d.h);
    if (d.glow) {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-1, -1, 2, 2);
    }
    ctx.restore();
  }
}

function renderAlliedFleet(ctx, sb) {
  // 全舰齐射金色集火锁敌光束
  if (sb.alphaLockTimer > 0 && sb.boss.hp > 0) {
    const a = clamp(sb.alphaLockTimer / 0.55, 0, 1) * 0.65;
    ctx.save();
    ctx.strokeStyle = `rgba(253, 224, 71, ${a.toFixed(2)})`;
    ctx.lineWidth = 1.5;
    for (const ship of sb.allies) {
      ctx.beginPath();
      ctx.moveTo(ship.x, ship.y);
      ctx.lineTo(sb.boss.x, sb.boss.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  for (const ship of sb.allies) {
    const spr = SPRITE_CACHE[ship.kind] || SPRITE_CACHE.interceptor;
    ctx.save();
    ctx.translate(Math.round(ship.x), Math.round(ship.y));
    ctx.rotate(ship.angle);

    // 推进器光点
    const flame = 4 + Math.sin(sb.elapsed * 32 + ship.orbitPhase) * 2.5;
    ctx.fillStyle = ship.kind === 'qilin_wing' ? '#fde047' : '#38f9d7';
    ctx.fillRect(-spr.width * 0.55 - flame, -2, flame + 2, 4);

    // 全舰齐射金色过载光环
    if (ship.alphaFlash > 0) {
      ctx.strokeStyle = `rgba(253, 224, 71, ${clamp(ship.alphaFlash, 0, 1).toFixed(2)})`;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, ship.radius + 7, 0, TWO_PI);
      ctx.stroke();
    }

    ctx.drawImage(spr, -spr.width * 0.55, -spr.height * 0.55, spr.width * 1.1, spr.height * 1.1);

    if (ship.hitFlash > 0) {
      ctx.globalAlpha = 0.65;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-ship.radius, -ship.radius * 0.7, ship.radius * 2, ship.radius * 1.4);
    }
    ctx.restore();

    // 受损战舰显示精致微型血条
    if (ship.hp < ship.maxHp) {
      const bw = 20;
      ctx.fillStyle = 'rgba(2,6,23,0.75)';
      ctx.fillRect(Math.round(ship.x - bw * 0.5), Math.round(ship.y - ship.radius - 8), bw, 3);
      ctx.fillStyle = '#34d399';
      ctx.fillRect(Math.round(ship.x - bw * 0.5), Math.round(ship.y - ship.radius - 8), Math.round(bw * clamp(ship.hp / ship.maxHp, 0, 1)), 3);
    }
  }
}

function renderEnemyFleet(ctx, sb) {
  const pack = SPRITE_CACHE.enemies[sb.theme.idx];
  if (!pack) return;
  for (const en of sb.enemies) {
    const spr = pack[en.kind] || pack.fighter;
    ctx.save();
    ctx.translate(Math.round(en.x), Math.round(en.y));
    ctx.rotate(en.angle);

    // 敌舰绯红尾焰
    const fl = 4 + Math.sin(sb.elapsed * 28 + en.orbitPhase) * 2;
    ctx.fillStyle = sb.theme.bossCore;
    ctx.fillRect(-spr.width * 0.55 - fl, -2, fl + 2, 4);

    ctx.drawImage(spr, -spr.width * 0.55, -spr.height * 0.55, spr.width * 1.1, spr.height * 1.1);
    if (en.hitFlash > 0) {
      ctx.globalAlpha = 0.72;
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-en.radius, -en.radius * 0.7, en.radius * 2, en.radius * 1.4);
    }
    ctx.restore();

    if (en.hp < en.maxHp) {
      const bw = en.kind === 'cruiser' ? 28 : 18;
      ctx.fillStyle = 'rgba(2,6,23,0.8)';
      ctx.fillRect(Math.round(en.x - bw * 0.5), Math.round(en.y - en.radius - 8), bw, 3);
      ctx.fillStyle = '#f43f5e';
      ctx.fillRect(Math.round(en.x - bw * 0.5), Math.round(en.y - en.radius - 8), Math.round(bw * clamp(en.hp / en.maxHp, 0, 1)), 3);
    }
  }
}

function renderBoss(ctx, sb) {
  const boss = sb.boss;
  if (!boss || (boss.hp <= 0 && sb.victorySeq && sb.victorySeq.timer > 0.32)) return;

  const hull = SPRITE_CACHE.bosses[sb.theme.idx];
  const spireAliveSpr = SPRITE_CACHE.spires[sb.theme.idx];
  const spireDeadSpr = SPRITE_CACHE.spire_destroyed;

  ctx.save();
  ctx.translate(Math.round(boss.x), Math.round(boss.y));

  // 外围逆旋戴森能量符文星环
  ctx.save();
  ctx.rotate(-boss.rot * 1.6);
  ctx.strokeStyle = boss.phase >= 2 ? 'rgba(244, 63, 94, 0.55)' : 'rgba(250, 204, 21, 0.35)';
  ctx.lineWidth = 3;
  for (let i = 0; i < 6; i++) {
    const a0 = (i * Math.PI) / 3 + 0.08;
    ctx.beginPath();
    ctx.arc(0, 0, 74, a0, a0 + 0.78);
    ctx.stroke();
  }
  ctx.restore();

  // 140×140 巨型像素泰坦母舰主船体
  ctx.save();
  ctx.rotate(boss.rot);
  if (hull) {
    ctx.drawImage(hull, -70, -70, 140, 140);
  }
  // 奇点核心脉动光辉
  const corePulse = 11 + Math.sin(sb.elapsed * (boss.phase >= 2 ? 12 : 6)) * 3.5;
  ctx.fillStyle = boss.hitFlash > 0 ? '#ffffff' : sb.theme.bossCore;
  ctx.globalAlpha = 0.42;
  ctx.beginPath();
  ctx.arc(0, 0, corePulse * 1.8, 0, TWO_PI);
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(-3, -3, 6, 6);

  // 低血量动态熔裂战损纹
  if (boss.hp < boss.maxHp * 0.6) {
    ctx.strokeStyle = boss.hp < boss.maxHp * 0.3 ? '#fef08a' : '#f97316';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-24, -18); ctx.lineTo(-8, -4); ctx.lineTo(14, -22);
    ctx.moveTo(22, 16); ctx.lineTo(6, 5); ctx.lineTo(-18, 28);
    ctx.stroke();
  }

  // 超新星引爆瞬间的刺目白热裂纹
  if (sb.victorySeq) {
    ctx.globalAlpha = 0.88;
    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(0, 0, 68, 0, TWO_PI);
    ctx.fill();
  }
  ctx.restore();
  ctx.restore();

  // 渲染 6 座挂载轨道武器炮塔
  for (const sp of boss.spires) {
    ctx.save();
    ctx.translate(Math.round(sp.x), Math.round(sp.y));
    if (sp.hp > 0) {
      ctx.rotate(sp.aimAngle);
      if (spireAliveSpr) ctx.drawImage(spireAliveSpr, -11, -11, 22, 22);
      if (sp.chargeGlow > 0.1) {
        ctx.fillStyle = `rgba(254, 240, 138, ${sp.chargeGlow.toFixed(2)})`;
        ctx.fillRect(6, -3, 8, 6);
      }
      if (sp.hitFlash > 0) {
        ctx.globalAlpha = 0.7;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(-10, -10, 20, 20);
      }
    } else if (spireDeadSpr) {
      ctx.drawImage(spireDeadSpr, -11, -11, 22, 22);
    }
    ctx.restore();

    if (sp.hp > 0 && sp.hp < sp.maxHp) {
      const bw = 22;
      ctx.fillStyle = 'rgba(2, 6, 23, 0.85)';
      ctx.fillRect(Math.round(sp.x - bw * 0.5), Math.round(sp.y - 17), bw, 3);
      ctx.fillStyle = '#fbbf24';
      ctx.fillRect(Math.round(sp.x - bw * 0.5), Math.round(sp.y - 17), Math.round(bw * clamp(sp.hp / sp.maxHp, 0, 1)), 3);
    }
  }

  // 双层同心旋转行星能量护盾环
  if (boss.shield > 1) {
    const shPct = clamp(boss.shield / boss.maxShield, 0, 1);
    const shCol = boss.shieldFlash > 0.1 ? '#ecfeff' : sb.theme.shieldCol;
    ctx.save();
    ctx.translate(Math.round(boss.x), Math.round(boss.y));

    // 半透明能量穹顶
    ctx.fillStyle = shCol;
    ctx.globalAlpha = 0.08 + boss.shieldFlash * 0.16;
    ctx.beginPath();
    ctx.arc(0, 0, boss.shieldRadius, 0, TWO_PI);
    ctx.fill();

    // 内外双层旋转六边形能量护盾弧（护盾越残缺，缺口越大）
    const arcSegs = 6;
    const arcSpan = (TWO_PI / arcSegs) * (0.36 + shPct * 0.52);
    ctx.strokeStyle = shCol;
    ctx.globalAlpha = 0.65 + boss.shieldFlash * 0.35;
    ctx.lineWidth = 3;
    for (let i = 0; i < arcSegs; i++) {
      const a0 = boss.shieldRot + (i / arcSegs) * TWO_PI;
      ctx.beginPath();
      ctx.arc(0, 0, boss.shieldRadius, a0, a0 + arcSpan);
      ctx.stroke();
    }
    ctx.lineWidth = 1.5;
    ctx.globalAlpha = 0.45 + boss.shieldFlash * 0.35;
    for (let i = 0; i < arcSegs; i++) {
      const a0 = -boss.shieldRot * 1.4 + (i / arcSegs) * TWO_PI;
      ctx.beginPath();
      ctx.arc(0, 0, boss.shieldRadius + 7, a0, a0 + arcSpan * 0.72);
      ctx.stroke();
    }

    // 受击弧闪光
    if (boss.shieldFlash > 0.05) {
      ctx.strokeStyle = '#ffffff';
      ctx.globalAlpha = boss.shieldFlash;
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(0, 0, boss.shieldRadius, boss.shieldHitAngle - 0.52, boss.shieldHitAngle + 0.52);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 绯红歼灭死光（预警红线 / 横扫超级死光）
  const dr = boss.deathRay;
  if (dr.state === 'telegraph' || dr.state === 'firing') {
    const rayLen = 2100;
    const x2 = boss.x + Math.cos(dr.angle) * rayLen;
    const y2 = boss.y + Math.sin(dr.angle) * rayLen;
    ctx.save();
    if (dr.state === 'telegraph') {
      const blink = 0.45 + 0.55 * Math.sin(sb.elapsed * 32);
      ctx.strokeStyle = `rgba(244, 63, 94, ${blink.toFixed(2)})`;
      ctx.lineWidth = 2;
      ctx.setLineDash([12, 8]);
      ctx.beginPath();
      ctx.moveTo(boss.x, boss.y);
      ctx.lineTo(x2, y2);
      ctx.stroke();
      // 充能红核
      const cr = 10 + (1 - dr.timer / 1.2) * 22;
      ctx.setLineDash([]);
      ctx.fillStyle = `rgba(244, 63, 94, ${(0.45 + blink * 0.4).toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(boss.x, boss.y, cr, 0, TWO_PI);
      ctx.fill();
    } else {
      const jitter = Math.sin(sb.elapsed * 55) * 4;
      ctx.lineCap = 'round';
      // 外层绯红死光晕
      ctx.strokeStyle = 'rgba(225, 29, 72, 0.45)';
      ctx.lineWidth = 44 + jitter;
      ctx.beginPath(); ctx.moveTo(boss.x, boss.y); ctx.lineTo(x2, y2); ctx.stroke();
      // 中层烈焰红束
      ctx.strokeStyle = '#f43f5e';
      ctx.lineWidth = 26 + jitter * 0.5;
      ctx.stroke();
      // 炽白核线
      ctx.strokeStyle = '#fff1f2';
      ctx.lineWidth = 10;
      ctx.stroke();
      // 发射源眩光球
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(boss.x, boss.y, 24 + jitter * 0.4, 0, TWO_PI);
      ctx.fill();
    }
    ctx.restore();
  }
}

function renderFlagship(ctx, sb) {
  const f = sb.flagship;
  const spr = SPRITE_CACHE.flagship;
  if (!f || !spr) return;

  // 先渲染 Q 键「太初歼星主炮」蓄力漩涡 / 48px 贯穿全屏金青主炮光束
  const beam = f.starBeam;
  if (beam.state !== 'idle') {
    const mx = f.x + Math.cos(beam.angle) * 28;
    const my = f.y + Math.sin(beam.angle) * 28;
    ctx.save();
    if (beam.state === 'charge') {
      const prog = 1 - clamp(beam.timer / 0.40, 0, 1);
      const r = 46 * (1 - prog * 0.65);
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(mx, my, r, sb.elapsed * 10, sb.elapsed * 10 + Math.PI * 1.5);
      ctx.stroke();
      ctx.fillStyle = '#38f9d7';
      ctx.globalAlpha = 0.55 + prog * 0.45;
      ctx.beginPath();
      ctx.arc(mx, my, 8 + prog * 14, 0, TWO_PI);
      ctx.fill();
      // 细微瞄准引光
      ctx.strokeStyle = 'rgba(253, 224, 71, 0.42)';
      ctx.lineWidth = 2;
      ctx.setLineDash([10, 10]);
      ctx.beginPath();
      ctx.moveTo(mx, my);
      ctx.lineTo(mx + Math.cos(beam.angle) * 1400, my + Math.sin(beam.angle) * 1400);
      ctx.stroke();
    } else if (beam.state === 'firing') {
      const fade = clamp(beam.timer / 0.25, 0, 1);
      const pulse = Math.sin(sb.elapsed * 64) * 5;
      const x2 = mx + Math.cos(beam.angle) * 2200;
      const y2 = my + Math.sin(beam.angle) * 2200;
      ctx.lineCap = 'round';
      ctx.globalAlpha = fade * 0.44;
      ctx.strokeStyle = '#38f9d7';
      ctx.lineWidth = (66 + pulse) * fade;
      ctx.beginPath(); ctx.moveTo(mx, my); ctx.lineTo(x2, y2); ctx.stroke();

      ctx.globalAlpha = fade * 0.88;
      ctx.strokeStyle = '#fde047';
      ctx.lineWidth = (48 + pulse * 0.6) * fade; // 48px 毁天灭地金青歼星主炮！
      ctx.stroke();

      ctx.globalAlpha = fade;
      ctx.strokeStyle = '#ecfeff';
      ctx.lineWidth = 22 * fade;
      ctx.stroke();

      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 9 * fade;
      ctx.stroke();

      // 炮口高能喷发花环
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(mx, my, (28 + pulse * 0.5) * fade, 0, TWO_PI);
      ctx.fill();
    }
    ctx.restore();
  }

  ctx.save();
  ctx.translate(Math.round(f.x), Math.round(f.y));

  // 旋转轨道护盾环（碧玉流光）
  if (f.shield > 1 || f.overchargeTimer > 0) {
    const shCol = f.overchargeTimer > 0 ? '#fde047' : '#38f9d7';
    const shAlpha = f.overchargeTimer > 0 ? 0.88 : (0.38 + f.shieldFlash * 0.55);
    ctx.save();
    ctx.rotate(sb.elapsed * 1.9);
    ctx.strokeStyle = shCol;
    ctx.globalAlpha = shAlpha;
    ctx.lineWidth = f.overchargeTimer > 0 ? 3.5 : 2;
    for (let i = 0; i < 4; i++) {
      const a0 = i * Math.PI * 0.5 + 0.16;
      ctx.beginPath();
      ctx.arc(0, 0, 34, a0, a0 + 1.15);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 旋转并绘制「太初仙舟战列旗舰」
  ctx.rotate(f.angle);

  // 双碧玉离子推进尾焰
  const spd = Math.hypot(f.vx, f.vy);
  const flameLen = 10 + (spd / 380) * 18 + Math.sin(sb.elapsed * 42) * 4;
  for (const sy of [-6, 6]) {
    ctx.fillStyle = 'rgba(56, 249, 215, 0.52)';
    ctx.fillRect(-30 - flameLen, sy - 3, flameLen + 6, 6);
    ctx.fillStyle = '#ecfeff';
    ctx.fillRect(-28 - flameLen * 0.65, sy - 1.5, flameLen * 0.65 + 4, 3);
  }

  // 无敌瞬移闪烁微透明
  if (f.invuln > 0) {
    ctx.globalAlpha = 0.72 + 0.25 * Math.sin(sb.elapsed * 45);
  }
  ctx.drawImage(spr, -spr.width * 0.6, -spr.height * 0.6, spr.width * 1.2, spr.height * 1.2);

  if (f.hitFlash > 0) {
    ctx.globalAlpha = 0.65;
    ctx.fillStyle = '#fda4af';
    ctx.fillRect(-26, -18, 52, 36);
  }
  ctx.restore();
}

function renderOpeningDimCannon(ctx, sb) {
  const b = sb.dimCannonBeam;
  if (!b || b.timer <= 0) return;
  const fade = clamp(b.timer / b.maxTimer, 0, 1);
  ctx.save();
  ctx.lineCap = 'round';
  ctx.globalAlpha = fade * 0.45;
  ctx.strokeStyle = '#f43f5e';
  ctx.lineWidth = 74 * fade;
  ctx.beginPath(); ctx.moveTo(b.x1, b.y1); ctx.lineTo(b.x2, b.y2); ctx.stroke();

  ctx.globalAlpha = fade * 0.9;
  ctx.strokeStyle = '#fde047';
  ctx.lineWidth = 36 * fade;
  ctx.stroke();

  ctx.globalAlpha = fade;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 14 * fade;
  ctx.stroke();
  ctx.restore();
}

function renderProjectiles(ctx, sb) {
  for (const p of sb.projectiles) {
    ctx.save();
    ctx.translate(Math.round(p.x), Math.round(p.y));
    if (p.kind === 'railgun' || p.kind === 'sword_laser' || p.kind === 'alpha_laser' || p.kind === 'gold_lance' || p.kind === 'e_laser') {
      ctx.rotate(p.angle);
      const len = p.kind === 'alpha_laser' ? 24 : p.kind === 'gold_lance' ? 20 : p.kind === 'railgun' ? 16 : 12;
      const th = p.kind === 'alpha_laser' ? 4 : 3;
      ctx.fillStyle = p.col;
      ctx.fillRect(-len * 0.6, -th * 0.5, len, th);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-len * 0.35, -1, len * 0.75, 2);
    } else if (p.kind === 'torpedo' || p.kind === 'sword_bolt' || p.kind === 'e_missile') {
      ctx.rotate(p.angle);
      ctx.fillStyle = p.col;
      ctx.fillRect(-7, -2.5, 13, 5);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(1, -1.5, 6, 3);
    } else {
      // 等离子球 / 弹幕环能量核
      ctx.fillStyle = p.col;
      ctx.beginPath();
      ctx.arc(0, 0, p.r + 1.5, 0, TWO_PI);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-2, -2, 4, 4);
    }
    ctx.restore();
  }
}

function renderCelestialSwords(ctx, sb) {
  const spr = SPRITE_CACHE.celestial_sword;
  if (!spr || sb.celestialSwords.length === 0) return;
  for (const sw of sb.celestialSwords) {
    ctx.save();
    ctx.translate(Math.round(sw.x), Math.round(sw.y));
    ctx.rotate(sw.angle);
    // 剑光残影拖尾
    ctx.fillStyle = 'rgba(192, 132, 252, 0.35)';
    ctx.fillRect(-34, -4, 34, 8);
    ctx.drawImage(spr, -18, -6, 36, 12);
    ctx.restore();
  }
}

function renderShockwaves(ctx, sb) {
  for (const s of sb.shockwaves) {
    const t = 1 - clamp(s.life / s.maxLife, 0, 1);
    const r = lerp(s.r0, s.r1, 1 - Math.pow(1 - t, 2.2));
    const alpha = clamp(1 - t, 0, 1);
    ctx.save();
    ctx.strokeStyle = s.col;
    ctx.globalAlpha = alpha * 0.9;
    ctx.lineWidth = Math.max(1.5, s.width * (1 - t * 0.6));
    ctx.beginPath();
    ctx.arc(Math.round(s.x), Math.round(s.y), Math.max(1, r), 0, TWO_PI);
    ctx.stroke();
    ctx.restore();
  }
}

function renderFloats(ctx, sb) {
  if (sb.floats.length === 0) return;
  ctx.save();
  ctx.font = 'bold 13px "Microsoft YaHei", system-ui, sans-serif';
  ctx.textAlign = 'center';
  for (const fl of sb.floats) {
    ctx.globalAlpha = clamp(fl.life / Math.min(0.45, fl.maxLife), 0, 1);
    ctx.fillStyle = '#020617';
    ctx.fillText(fl.text, Math.round(fl.x) + 1, Math.round(fl.y) + 1);
    ctx.fillStyle = fl.col;
    ctx.fillText(fl.text, Math.round(fl.x), Math.round(fl.y));
  }
  ctx.restore();
}

function renderOffscreenBossIndicator(ctx, W, H, sb, camLeft, camTop) {
  const boss = sb.boss;
  if (!boss || boss.hp <= 0) return;
  const sx = boss.x - camLeft;
  const sy = boss.y - camTop;
  if (sx >= 60 && sx <= W - 60 && sy >= 60 && sy <= H - 60) return;

  const ang = Math.atan2(sy - H * 0.5, sx - W * 0.5);
  const edgeX = clamp(W * 0.5 + Math.cos(ang) * (W * 0.44), 56, W - 56);
  const edgeY = clamp(H * 0.5 + Math.sin(ang) * (H * 0.40), 96, H - 96);

  ctx.save();
  ctx.translate(Math.round(edgeX), Math.round(edgeY));
  ctx.rotate(ang);
  ctx.fillStyle = '#f43f5e';
  ctx.strokeStyle = '#fef08a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(14, 0);
  ctx.lineTo(-10, -9);
  ctx.lineTo(-5, 0);
  ctx.lineTo(-10, 9);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

function renderTacticalRadar(ctx, W, H, sb) {
  const rw = 136;
  const rh = 88;
  const rx = W - rw - 14;
  const ry = H - rh - 14;

  ctx.save();
  ctx.fillStyle = 'rgba(4, 10, 24, 0.72)';
  ctx.fillRect(rx, ry, rw, rh);
  ctx.strokeStyle = 'rgba(56, 249, 215, 0.42)';
  ctx.lineWidth = 1;
  ctx.strokeRect(rx + 0.5, ry + 0.5, rw - 1, rh - 1);

  // 十字星轨参考线
  ctx.fillStyle = 'rgba(56, 249, 215, 0.14)';
  ctx.fillRect(rx + 1, ry + Math.round(rh * 0.5), rw - 2, 1);
  ctx.fillRect(rx + Math.round(rw * 0.5), ry + 1, 1, rh - 2);

  const sx = (x) => rx + clamp(x / ARENA_W, 0, 1) * (rw - 6) + 3;
  const sy = (y) => ry + clamp(y / ARENA_H, 0, 1) * (rh - 6) + 3;

  // 空间虫洞紫点
  ctx.fillStyle = '#c084fc';
  for (const wh of sb.wormholes) {
    ctx.fillRect(Math.round(sx(wh.x)) - 2, Math.round(sy(wh.y)) - 2, 4, 4);
  }
  // 友军星舰碧点
  ctx.fillStyle = '#34d399';
  for (const al of sb.allies) {
    ctx.fillRect(Math.round(sx(al.x)) - 1, Math.round(sy(al.y)) - 1, 2, 2);
  }
  // 敌方星舰红点
  ctx.fillStyle = '#fb7185';
  for (const en of sb.enemies) {
    ctx.fillRect(Math.round(sx(en.x)) - 1, Math.round(sy(en.y)) - 1, 2, 2);
  }
  // 泰坦母舰闪烁金红大标
  if (sb.boss.hp > 0) {
    const bx = Math.round(sx(sb.boss.x));
    const by = Math.round(sy(sb.boss.y));
    ctx.fillStyle = '#f43f5e';
    ctx.fillRect(bx - 3, by - 3, 6, 6);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(bx - 1, by - 1, 2, 2);
  }
  // 玩家旗舰青白定位点
  const fx = Math.round(sx(sb.flagship.x));
  const fy = Math.round(sy(sb.flagship.y));
  ctx.fillStyle = '#38f9d7';
  ctx.fillRect(fx - 2, fy - 2, 5, 5);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(fx - 1, fy - 1, 3, 3);

  ctx.font = 'bold 9px "Microsoft YaHei", system-ui, sans-serif';
  ctx.fillStyle = 'rgba(148, 163, 184, 0.85)';
  ctx.fillText('深空战术星图', rx + 5, ry + 11);
  ctx.restore();
}

function renderCrosshair(ctx, sb) {
  const x = Math.round(sb.mouseScreenX);
  const y = Math.round(sb.mouseScreenY);
  const pulsing = sb.flagship.starBeam.state !== 'idle' ? 14 : 9;
  ctx.save();
  ctx.strokeStyle = sb.flagship.starBeam.state !== 'idle' ? '#fde047' : '#38f9d7';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(x, y, pulsing, 0, TWO_PI);
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x - 1, y - 1, 2, 2);
  ctx.fillStyle = '#38f9d7';
  ctx.fillRect(x - pulsing - 5, y - 1, 4, 2);
  ctx.fillRect(x + pulsing + 1, y - 1, 4, 2);
  ctx.fillRect(x - 1, y - pulsing - 5, 2, 4);
  ctx.fillRect(x - 1, y + pulsing + 1, 2, 4);
  ctx.restore();
}

function renderScreenPostFX(ctx, W, H, sb) {
  // 受击红晕边缘警示
  if (sb.vignetteFlash > 0.01) {
    const g = ctx.createRadialGradient(W * 0.5, H * 0.5, Math.min(W, H) * 0.25, W * 0.5, H * 0.5, Math.max(W, H) * 0.72);
    g.addColorStop(0, 'rgba(225, 29, 72, 0)');
    g.addColorStop(1, `rgba(225, 29, 72, ${(sb.vignetteFlash * 0.55).toFixed(2)})`);
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, W, H);
  }

  // 全屏超新星白金 / 降维紫金闪屏
  if (sb.screenFlash > 0.01) {
    ctx.save();
    ctx.globalAlpha = clamp(sb.screenFlash, 0, 0.92);
    ctx.fillStyle = sb.screenFlashCol || '#ffffff';
    ctx.fillRect(0, 0, W, H);
    ctx.restore();
  }

  // Boss 击破后的星海大捷横幅
  if (sb.victorySeq && sb.victorySeq.timer > 0.32) {
    const alpha = clamp((sb.victorySeq.timer - 0.32) / 0.28, 0, 1);
    ctx.save();
    ctx.globalAlpha = alpha;
    const bandY = Math.round(H * 0.39);
    ctx.fillStyle = 'rgba(4, 10, 26, 0.84)';
    ctx.fillRect(0, bandY - 44, W, 96);
    ctx.fillStyle = '#fde047';
    ctx.fillRect(0, bandY - 44, W, 2);
    ctx.fillRect(0, bandY + 50, W, 2);

    ctx.textAlign = 'center';
    ctx.font = 'bold 34px "Microsoft YaHei", system-ui, sans-serif';
    ctx.fillStyle = '#020617';
    ctx.fillText('✦ 星 海 大 捷 · 超 新 星 凯 旋 ✦', W * 0.5 + 2, bandY + 6);
    ctx.fillStyle = '#fef08a';
    ctx.fillText('✦ 星 海 大 捷 · 超 新 星 凯 旋 ✦', W * 0.5, bandY + 4);
    ctx.font = 'bold 15px "Microsoft YaHei", system-ui, sans-serif';
    ctx.fillStyle = '#020617';
    ctx.fillText(`【${sb.targetNode?.name || '目标星域'}】轨道泰坦彻底陨落，星域已纳入宗门版图！（按 Space/Esc 立即凯旋）`, W * 0.5 + 1, bandY + 35);
    ctx.fillStyle = '#5eead4';
    ctx.fillText(`【${sb.targetNode?.name || '目标星域'}】轨道泰坦彻底陨落，星域已纳入宗门版图！（按 Space/Esc 立即凯旋）`, W * 0.5, bandY + 34);
    ctx.restore();
  }
}
