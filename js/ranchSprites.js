// =========================================================================
// LINGSHU ERA v3.8.0 - Hunting, Pen Ranching & Ecological Boss Sprites
// 100% original procedural offscreen Canvas pixel art (zero external assets):
//   - 7 new wild & ranch animals (32x32, registered to units & beasts)
//   - 9 hunting/ranching/boss items (16x16)
//   - 3 boss-core action relics (16x16)
//   - 3 ranch pen buildings (32x32 + 16x16 icons + 16-bitmask ranch_fence_0..15)
// =========================================================================

export const RANCH_SPECIES_IDS = Object.freeze([
  'spirit_chicken',
  'spirit_duck',
  'wild_rabbit',
  'wild_boar',
  'spirit_sheep',
  'spirit_cow',
  'spirit_goat',
]);

export const RANCH_ITEM_IDS = Object.freeze([
  'beast_leather',
  'beast_bone',
  'hay_bundle',
  'boss_core_bronze',
  'boss_core_frost',
  'boss_core_dragon',
  'boss_summon_bronze',
  'boss_summon_frost',
  'boss_summon_dragon',
]);

export const RANCH_RELIC_IDS = Object.freeze([
  'cloud_boots',
  'return_mirror',
  'grappling_hook',
]);

export const RANCH_BUILDING_IDS = Object.freeze([
  'ranch_fence',
  'pen_marker',
  'feed_trough',
]);

export function registerRanchSprites(sprites, helpers) {
  const { makeOutlinedSprite, px, pxLine, pxEllipse, pxRing } = helpers;
  const mk16 = (outline, fn) => makeOutlinedSprite(16, 16, outline, fn);
  const mk32 = (outline, fn) => makeOutlinedSprite(32, 32, outline, fn);

  if (!sprites.beasts) sprites.beasts = {};
  if (!sprites.walls) sprites.walls = {};

  // Mirror existing 6 legacy beasts onto sprites.beasts for unified lookup
  for (const legacyId of ['spirit_stag', 'armored_ox', 'thunder_tiger', 'azure_phoenix', 'xuanwu', 'mecha_qilin']) {
    if (sprites.units[legacyId]) sprites.beasts[legacyId] = sprites.units[legacyId];
  }

  const setBeast = (id, canvas) => {
    sprites.units[id] = canvas;
    sprites.beasts[id] = canvas;
  };

  // =========================================================================
  // 1) 7 NEW WILD & RANCH ANIMALS (32x32 facing right, grounded y=25..28)
  // =========================================================================

  // 1a) 青云灵鸡 (spirit_chicken) — 雪白蓬松鸡身 + 朱红锯齿鸡冠 + 青玉飘逸灵尾
  setBeast('spirit_chicken', mk32('#1a1612', (ctx) => {
    // 优雅上翘的青玉白羽灵尾（左侧）
    pxEllipse(ctx, 8, 14, 4.5, 3.0, '#0f766e');
    pxEllipse(ctx, 7, 13, 3.6, 2.2, '#3eb89a');
    px(ctx, 5, 11, 4, 2, '#7be3c7');
    px(ctx, 6, 15, 4, 3, '#cbd5e1');
    // 圆润雪白身躯与折叠翅膀层次
    pxEllipse(ctx, 15, 19, 7.2, 5.2, '#cbd5e1');
    pxEllipse(ctx, 15, 18, 6.4, 4.4, '#f8fafc');
    pxEllipse(ctx, 14, 19, 4.2, 2.6, '#e2e8f0'); // 折翼暗面
    px(ctx, 11, 18, 5, 1, '#94a3b8');
    // 昂首鸡颈与洁白鸡头
    pxEllipse(ctx, 21, 14, 4.0, 4.2, '#e2e8f0');
    pxEllipse(ctx, 21, 13, 3.4, 3.6, '#ffffff');
    // 朱红锯齿高冠与红肉垂
    px(ctx, 19, 7, 2, 3, '#dc2626');
    px(ctx, 21, 6, 2, 4, '#ef4444');
    px(ctx, 23, 8, 2, 2, '#dc2626');
    px(ctx, 23, 15, 2, 3, '#ef4444'); // 肉垂
    // 尖锐金黄小喙与机灵黑眸
    px(ctx, 25, 12, 3, 2, '#f59e0b');
    px(ctx, 25, 12, 2, 1, '#fde047');
    px(ctx, 22, 12, 2, 2, '#0f172a');
    px(ctx, 22, 12, 1, 1, '#ffffff');
    // 金黄细爪
    px(ctx, 13, 23, 2, 5, '#d97706');
    px(ctx, 18, 23, 2, 5, '#d97706');
    px(ctx, 12, 27, 4, 1, '#f59e0b');
    px(ctx, 17, 27, 4, 1, '#f59e0b');
  }));

  // 1b) 碧波青鸭 (spirit_duck) — 孔雀青玉头 + 洁白颈环 + 扁平金鸭喙 + 翠羽翼斑
  setBeast('spirit_duck', mk32('#101d1c', (ctx) => {
    // 翘尾与圆润灰白鸭身
    px(ctx, 5, 16, 4, 3, '#64748b');
    px(ctx, 6, 15, 3, 2, '#cbd5e1');
    pxEllipse(ctx, 14, 20, 8.0, 4.8, '#94a3b8');
    pxEllipse(ctx, 14, 19, 7.0, 3.8, '#e2e8f0');
    px(ctx, 10, 21, 9, 2, '#f8fafc');
    // 鲜明翠羽翼斑
    pxEllipse(ctx, 13, 19, 4.2, 2.2, '#0f766e');
    px(ctx, 10, 18, 5, 2, '#3eb89a');
    px(ctx, 11, 18, 3, 1, '#7be3c7');
    // 洁白颈环与孔雀青玉鸭头
    px(ctx, 19, 15, 5, 2, '#ffffff');
    pxEllipse(ctx, 21, 11, 4.2, 3.8, '#0f766e');
    pxEllipse(ctx, 21, 10, 3.2, 2.8, '#14b8a6');
    px(ctx, 19, 9, 3, 2, '#5eead4');
    // 扁长金黄鸭喙与明眸
    px(ctx, 25, 11, 4, 3, '#d97706');
    px(ctx, 25, 11, 4, 2, '#facc15');
    px(ctx, 22, 10, 2, 2, '#0c0f14');
    px(ctx, 22, 10, 1, 1, '#ffffff');
    // 橙黄蹼足
    px(ctx, 12, 24, 2, 4, '#ea580c');
    px(ctx, 17, 24, 2, 4, '#ea580c');
    px(ctx, 11, 27, 5, 1, '#f97316');
    px(ctx, 16, 27, 5, 1, '#f97316');
  }));

  // 1c) 山林玉兔 (wild_rabbit) — 高挑雪白长耳粉耳廓 + 蓬松圆团白绒身 + 灵动朱红眼
  setBeast('wild_rabbit', mk32('#1a1820', (ctx) => {
    // 蓬松圆球尾（左）
    pxEllipse(ctx, 7, 21, 2.8, 2.8, '#e2e8f0');
    px(ctx, 6, 20, 2, 2, '#ffffff');
    // 蹲坐浑圆白绒身躯与强健后腿
    pxEllipse(ctx, 14, 21, 6.4, 5.2, '#cbd5e1');
    pxEllipse(ctx, 14, 20, 5.6, 4.4, '#f8fafc');
    pxEllipse(ctx, 11, 23, 3.8, 3.0, '#e2e8f0'); // 后腿弧
    px(ctx, 13, 18, 4, 2, '#ffffff');
    // 圆萌兔头 + 朱红灵眸 + 粉鼻尖
    pxEllipse(ctx, 21, 16, 4.4, 4.0, '#e2e8f0');
    pxEllipse(ctx, 21, 15, 3.8, 3.4, '#ffffff');
    px(ctx, 22, 14, 2, 2, '#dc2626'); // 红眸
    px(ctx, 22, 14, 1, 1, '#fca5a5');
    px(ctx, 25, 16, 2, 2, '#f472b6'); // 粉鼻
    // 一对高竖长耳 + 樱粉内耳
    px(ctx, 17, 5, 3, 9, '#e2e8f0');
    px(ctx, 18, 6, 1, 6, '#fda4af');
    px(ctx, 21, 4, 3, 9, '#ffffff');
    px(ctx, 22, 5, 1, 7, '#fda4af');
    // 前后小绒爪
    px(ctx, 10, 26, 5, 2, '#f1f5f9');
    px(ctx, 18, 25, 4, 3, '#f8fafc');
  }));

  // 1d) 黑鬃玄猪 (wild_boar) — 魁梧黑褐野猪躯 + 锯齿硬黑鬃毛 + 上翘雪白獠牙
  setBeast('wild_boar', mk32('#120e0c', (ctx) => {
    // 卷曲小猪尾
    px(ctx, 4, 16, 3, 2, '#44403c');
    px(ctx, 3, 15, 2, 2, '#292524');
    // 粗壮拱背黑褐身躯
    pxEllipse(ctx, 14, 18, 9.2, 6.4, '#292524');
    pxEllipse(ctx, 14, 17, 8.2, 5.2, '#44403c');
    pxEllipse(ctx, 13, 16, 5.8, 3.4, '#57534e');
    // 背部竖立硬朗锯齿黑鬃
    for (const mx of [8, 11, 14, 17, 20]) {
      px(ctx, mx, 10, 2, 4, '#1c1917');
      px(ctx, mx, 10, 1, 2, '#78716c');
    }
    // 硕大低垂野猪头 + 阔拱鼻 + 凶悍橙红眼 + 上翘白獠牙
    pxEllipse(ctx, 22, 18, 5.4, 4.6, '#3f3b38');
    px(ctx, 20, 12, 3, 3, '#292524'); // 竖耳
    px(ctx, 26, 17, 4, 4, '#a67b6d'); // 拱鼻
    px(ctx, 28, 18, 1, 2, '#44403c'); // 鼻孔
    px(ctx, 22, 16, 2, 2, '#ef4444'); // 怒眼
    px(ctx, 23, 16, 1, 1, '#fef08a');
    // 标志性上翘白獠牙
    px(ctx, 25, 20, 3, 2, '#e2e8f0');
    px(ctx, 27, 17, 2, 4, '#ffffff');
    // 粗短四肢与硬蹄
    for (const lx of [7, 11, 17, 21]) {
      px(ctx, lx, 23, 3, 5, '#292524');
      px(ctx, lx, 27, 3, 2, '#0c0f14');
    }
  }));

  // 1e) 雪绒灵羊 (spirit_sheep) — 蓬松多瓣云朵雪白毛团 + 温顺黑脸垂耳
  setBeast('spirit_sheep', mk32('#181c24', (ctx) => {
    // 蓬松多瓣云朵状厚实羊毛体（极具辨识度！）
    for (const [cx, cy, rx, ry] of [
      [10, 17, 5.4, 5.2], [16, 16, 6.2, 5.8], [13, 21, 5.8, 4.2],
      [19, 19, 5.0, 4.6], [8, 20, 3.8, 3.6], [15, 12, 4.6, 3.6],
    ]) {
      pxEllipse(ctx, cx, cy, rx, ry, '#cbd5e1');
      pxEllipse(ctx, cx, cy - 1, rx - 1, ry - 1, '#f8fafc');
    }
    pxEllipse(ctx, 14, 15, 5.2, 3.4, '#ffffff');
    // 温顺深灰炭色羊脸与垂耳 + 额顶一撮白卷毛
    pxEllipse(ctx, 24, 16, 4.2, 3.8, '#334155');
    pxEllipse(ctx, 25, 16, 3.2, 3.0, '#475569');
    px(ctx, 20, 15, 3, 4, '#1e293b'); // 垂耳
    px(ctx, 22, 11, 5, 3, '#ffffff'); // 额顶卷毛
    px(ctx, 25, 15, 2, 2, '#f8fafc');
    px(ctx, 26, 15, 1, 1, '#0c0f14'); // 温顺瞳眸
    // 四条纤细黑腿
    for (const lx of [8, 12, 17, 20]) {
      px(ctx, lx, 23, 2, 5, '#334155');
      px(ctx, lx, 27, 2, 2, '#0f172a');
    }
  }));

  // 1f) 青崖灵牛 (spirit_cow) — 温厚奶白×栗褐花纹奶牛 + 粉鼻 + 颈下铜铃
  setBeast('spirit_cow', mk32('#1a1410', (ctx) => {
    // 摆动长尾与褐尾穗
    pxLine(ctx, 5, 15, 3, 22, '#e6dcc5', 2);
    px(ctx, 2, 21, 3, 3, '#7c4520');
    // 温厚圆润奶白牛躯 + 栗褐色花斑
    pxEllipse(ctx, 14, 18, 9.2, 6.2, '#e6dcc5');
    pxEllipse(ctx, 14, 17, 8.4, 5.4, '#faf6ed');
    pxEllipse(ctx, 10, 15, 4.2, 3.2, '#8c5228'); // 背部褐斑
    pxEllipse(ctx, 16, 19, 3.6, 2.6, '#7c4520'); // 腹侧褐斑
    px(ctx, 11, 23, 5, 2, '#f5b8c2'); // 粉色牛乳囊
    // 敦厚牛首 + 短弯米白小角 + 宽阔暖粉鼻吻 + 颈下小铜铃
    px(ctx, 20, 10, 9, 9, '#faf6ed');
    px(ctx, 20, 10, 5, 5, '#8c5228'); // 头顶褐斑
    px(ctx, 21, 7, 2, 3, '#e6dcc5');  // 左短角
    px(ctx, 26, 7, 2, 3, '#e6dcc5');  // 右短角
    px(ctx, 24, 12, 2, 2, '#1e293b'); // 温润牛眼
    px(ctx, 24, 12, 1, 1, '#ffffff');
    px(ctx, 25, 15, 5, 4, '#f0b6a8'); // 暖粉阔鼻
    px(ctx, 26, 16, 1, 1, '#7c4520');
    px(ctx, 28, 16, 1, 1, '#7c4520');
    px(ctx, 21, 19, 3, 3, '#d4a652'); // 颈下青铜小铃铛
    px(ctx, 22, 20, 1, 1, '#fef08a');
    // 四条稳健牛腿
    for (const lx of [7, 11, 17, 21]) {
      px(ctx, lx, 22, 3, 6, '#e6dcc5');
      px(ctx, lx, 27, 3, 2, '#44403c');
    }
  }));

  // 1g) 仙山白羊 (spirit_goat) — 轻捷白山羊 + 后弯琥珀长角 + 标志性雪白长山羊须
  setBeast('spirit_goat', mk32('#141c20', (ctx) => {
    // 后掠弧形琥珀青铜双角（极高辨识度！）
    pxLine(ctx, 22, 10, 16, 4, '#b8863c', 2);
    pxLine(ctx, 24, 10, 20, 5, '#e9c46a', 2);
    px(ctx, 16, 4, 2, 2, '#fef08a');
    // 翘起白小尾 + 轻捷修长雪白躯干
    px(ctx, 5, 14, 3, 3, '#ffffff');
    pxEllipse(ctx, 14, 18, 7.8, 4.8, '#cbd5e1');
    pxEllipse(ctx, 14, 17, 7.0, 4.0, '#f8fafc');
    px(ctx, 16, 15, 5, 5, '#ffffff'); // 丰厚白胸毛
    // 昂扬山羊首 + 标志性飘逸长白须
    px(ctx, 20, 10, 7, 6, '#f8fafc');
    px(ctx, 24, 11, 4, 4, '#ffffff');
    px(ctx, 23, 11, 2, 2, '#0f172a');
    px(ctx, 24, 16, 3, 5, '#e2e8f0'); // 仙风长山羊须！
    px(ctx, 25, 16, 2, 4, '#ffffff');
    // 轻盈四肢与青黑硬蹄
    for (const lx of [8, 11, 17, 20]) {
      px(ctx, lx, 21, 2, 7, '#e2e8f0');
      px(ctx, lx, 27, 2, 2, '#334155');
    }
  }));

  // =========================================================================
  // 2) 9 NEW HUNTING, RANCHING & BOSS ITEMS (16x16)
  // =========================================================================

  // 2a) 灵兽皮革 (beast_leather)
  sprites.items.beast_leather = mk16('#1e1108', (ctx) => {
    px(ctx, 3, 3, 10, 10, '#7c441e');
    px(ctx, 2, 2, 3, 3, '#9a5828');
    px(ctx, 11, 2, 3, 3, '#9a5828');
    px(ctx, 2, 11, 3, 3, '#9a5828');
    px(ctx, 11, 11, 3, 3, '#9a5828');
    px(ctx, 4, 4, 8, 8, '#b87038');
    px(ctx, 5, 5, 5, 5, '#d69458');
    px(ctx, 6, 4, 1, 8, '#7c441e'); // 皮革折纹
  });

  // 2b) 灵兽坚骨 (beast_bone)
  sprites.items.beast_bone = mk16('#1c1a16', (ctx) => {
    pxLine(ctx, 4, 12, 12, 4, '#d6cfc2', 3);
    pxLine(ctx, 5, 11, 11, 5, '#ffffff', 1);
    px(ctx, 2, 10, 3, 3, '#e7e2d8');
    px(ctx, 4, 12, 3, 3, '#f5f0e6');
    px(ctx, 9, 2, 3, 3, '#f5f0e6');
    px(ctx, 11, 4, 3, 3, '#e7e2d8');
  });

  // 2c) 干牧草束 (hay_bundle)
  sprites.items.hay_bundle = mk16('#241806', (ctx) => {
    px(ctx, 2, 5, 12, 7, '#b47c18');
    px(ctx, 3, 4, 10, 8, '#eab308');
    px(ctx, 4, 5, 8, 5, '#facc15');
    px(ctx, 1, 6, 2, 4, '#fde047'); // 散出草尖
    px(ctx, 13, 6, 2, 4, '#fde047');
    px(ctx, 7, 4, 2, 8, '#9a3412'); // 中央捆绳
    px(ctx, 7, 5, 1, 6, '#dc2626');
  });

  // 2d) 青铜古煞魂核 (boss_core_bronze)
  sprites.items.boss_core_bronze = mk16('#141c18', (ctx) => {
    px(ctx, 4, 2, 8, 12, '#2d6a5e');
    px(ctx, 2, 4, 12, 8, '#2d6a5e');
    px(ctx, 4, 4, 8, 8, '#b8863c');
    px(ctx, 5, 5, 6, 6, '#e9c46a');
    pxEllipse(ctx, 8, 8, 2.6, 2.6, '#dc2626');
    px(ctx, 7, 7, 2, 2, '#fef08a');
  });

  // 2e) 昆仑寒渊妖核 (boss_core_frost)
  sprites.items.boss_core_frost = mk16('#0a182b', (ctx) => {
    px(ctx, 6, 1, 4, 14, '#0284c7');
    px(ctx, 2, 5, 12, 6, '#0369a1');
    px(ctx, 4, 3, 8, 10, '#38bdf8');
    px(ctx, 5, 4, 6, 8, '#7dd3fc');
    px(ctx, 6, 6, 4, 4, '#e0f2fe');
    px(ctx, 7, 7, 2, 2, '#ffffff');
  });

  // 2f) 玄晶古龙逆鳞核 (boss_core_dragon)
  sprites.items.boss_core_dragon = mk16('#160a26', (ctx) => {
    px(ctx, 4, 2, 8, 12, '#4c1d95');
    px(ctx, 3, 4, 10, 8, '#7c3aed');
    px(ctx, 5, 3, 6, 9, '#a855f7');
    px(ctx, 6, 5, 4, 6, '#14b8a6');
    px(ctx, 7, 6, 2, 4, '#38f9d7');
    px(ctx, 7, 5, 2, 2, '#fef08a'); // 逆鳞金纹
    px(ctx, 4, 11, 8, 2, '#d4a652');
  });

  // 2g) 青铜煞铃 (boss_summon_bronze)
  sprites.items.boss_summon_bronze = mk16('#141c18', (ctx) => {
    px(ctx, 7, 1, 2, 3, '#d4a652'); // 铃钮
    px(ctx, 5, 4, 6, 3, '#2d6a5e');
    px(ctx, 4, 6, 8, 5, '#856228');
    px(ctx, 3, 10, 10, 2, '#d4a652');
    px(ctx, 5, 6, 6, 4, '#c89b48');
    px(ctx, 6, 7, 4, 2, '#3eb89a'); // 铜锈铭文
    px(ctx, 7, 12, 2, 2, '#ef4444'); // 煞红铃舌
  });

  // 2h) 玄冰祭角 (boss_summon_frost)
  sprites.items.boss_summon_frost = mk16('#0a1829', (ctx) => {
    pxLine(ctx, 3, 12, 8, 9, '#0369a1', 3);
    pxLine(ctx, 7, 9, 12, 3, '#38bdf8', 4);
    pxLine(ctx, 8, 8, 12, 4, '#bae6fd', 2);
    px(ctx, 11, 2, 3, 4, '#e0f2fe'); // 阔号口
    px(ctx, 6, 8, 2, 3, '#d4a652');  // 铜箍
    px(ctx, 3, 11, 2, 2, '#ffffff');
  });

  // 2i) 地脉龙引香 (boss_summon_dragon)
  sprites.items.boss_summon_dragon = mk16('#180e24', (ctx) => {
    // 袅袅青金龙魂香烟
    px(ctx, 6, 2, 2, 2, '#38f9d7');
    px(ctx, 8, 3, 2, 2, '#c084fc');
    px(ctx, 7, 5, 2, 2, '#fef08a');
    // 三支古紫引香 + 青铜底座束环
    px(ctx, 5, 7, 2, 6, '#7c3aed');
    px(ctx, 7, 6, 2, 7, '#a855f7');
    px(ctx, 9, 7, 2, 6, '#7c3aed');
    px(ctx, 4, 11, 8, 3, '#b45309');
    px(ctx, 5, 11, 6, 2, '#e9c46a');
  });

  // =========================================================================
  // 3) 3 NEW BOSS-CORE ACTION RELICS (16x16)
  // =========================================================================

  // 3a) 踏云疾风履 (cloud_boots)
  sprites.items.cloud_boots = mk16('#0c1e1c', (ctx) => {
    // 疾风祥云翼饰（左侧）
    px(ctx, 1, 5, 4, 3, '#e0f2fe');
    px(ctx, 2, 4, 3, 2, '#ffffff');
    px(ctx, 2, 8, 3, 2, '#bae6fd');
    // 青玉金边仙履靴身
    px(ctx, 5, 3, 5, 8, '#0f766e');
    px(ctx, 6, 4, 3, 7, '#3eb89a');
    px(ctx, 5, 3, 5, 2, '#e9c46a'); // 靴口金边
    px(ctx, 5, 10, 9, 4, '#0f766e');
    px(ctx, 6, 10, 7, 3, '#38f9d7');
    px(ctx, 12, 10, 2, 2, '#fef08a'); // 翘头云履金尖
    px(ctx, 5, 13, 9, 1, '#856228');
  });

  // 3b) 缩地归宗镜 (return_mirror)
  sprites.items.return_mirror = mk16('#121822', (ctx) => {
    // 铜镜手柄（左下）
    pxLine(ctx, 3, 13, 6, 10, '#856228', 2);
    px(ctx, 2, 13, 2, 2, '#e9c46a');
    // 鎏金古镜外框 + 缩地传送漩涡镜面
    pxEllipse(ctx, 9, 7, 5.2, 5.2, '#b45309');
    pxEllipse(ctx, 9, 7, 4.4, 4.4, '#e9c46a');
    pxEllipse(ctx, 9, 7, 3.4, 3.4, '#0284c7');
    pxEllipse(ctx, 9, 7, 2.2, 2.2, '#38f9d7');
    px(ctx, 8, 6, 2, 2, '#ffffff');
  });

  // 3c) 玄铁飞爪索 (grappling_hook)
  sprites.items.grappling_hook = mk16('#0e131b', (ctx) => {
    // 盘绕金褐抓索
    pxLine(ctx, 2, 13, 7, 8, '#b47832', 2);
    px(ctx, 2, 11, 3, 3, '#d4a652');
    px(ctx, 4, 13, 3, 2, '#9a6128');
    // 三齿锋利玄铁飞爪（朝右上张开）
    px(ctx, 7, 6, 4, 4, '#475569');
    px(ctx, 8, 7, 2, 2, '#e9c46a'); // 铁环枢轴
    pxLine(ctx, 9, 6, 13, 2, '#cbd5e1', 2); // 中主爪
    px(ctx, 13, 2, 2, 2, '#ffffff');
    pxLine(ctx, 7, 6, 6, 2, '#94a3b8', 2);  // 左张爪
    pxLine(ctx, 10, 9, 14, 9, '#94a3b8', 2); // 右张爪
  });

  // =========================================================================
  // 4) 3 NEW RANCH PEN BUILDINGS (32x32 + 16x16 icons + 16-bitmask ranch_fence)
  // =========================================================================

  // 4a) 木制牧栏 (ranch_fence — 32x32 + 16x16 + walls.ranch_fence_0..15)
  const drawRanchFenceMask = (ctx, hasN, hasE, hasS, hasW) => {
    // 明亮浅松木畜牧横栏（区别于深蜂蜜木 wood_fence，一眼识别为牧场围栏！）
    if (hasN) {
      px(ctx, 14, 0, 4, 15, '#c49a6c');
      px(ctx, 15, 0, 1, 15, '#efe0c4');
    }
    if (hasS) {
      px(ctx, 14, 16, 4, 16, '#c49a6c');
      px(ctx, 15, 16, 1, 16, '#efe0c4');
    }
    if (hasW) {
      px(ctx, 0, 11, 16, 4, '#cfa574'); px(ctx, 0, 11, 16, 1, '#f5e8cf');
      px(ctx, 0, 20, 16, 4, '#b88b5a'); px(ctx, 0, 20, 16, 1, '#e6d0ab');
    }
    if (hasE) {
      px(ctx, 16, 11, 16, 4, '#cfa574'); px(ctx, 16, 11, 16, 1, '#f5e8cf');
      px(ctx, 16, 20, 16, 4, '#b88b5a'); px(ctx, 16, 20, 16, 1, '#e6d0ab');
    }
    // 居中立柱 + 玄铁加固卡箍
    px(ctx, 12, 7, 8, 22, '#a87d4f');
    px(ctx, 13, 7, 3, 22, '#e3c79b');
    px(ctx, 12, 6, 8, 2, '#f5e8cf');
    px(ctx, 12, 12, 8, 2, '#475569');
    px(ctx, 13, 12, 6, 1, '#94a3b8');
    px(ctx, 12, 21, 8, 2, '#475569');
  };
  for (let mask = 0; mask < 16; mask++) {
    const hasN = (mask & 1) !== 0;
    const hasE = (mask & 2) !== 0;
    const hasS = (mask & 4) !== 0;
    const hasW = (mask & 8) !== 0;
    sprites.walls[`ranch_fence_${mask}`] = mk32('#22170c', (ctx) => drawRanchFenceMask(ctx, hasN, hasE, hasS, hasW));
  }
  sprites.buildings.ranch_fence = mk32('#22170c', (ctx) => drawRanchFenceMask(ctx, false, true, false, true));
  sprites.items.ranch_fence = mk16('#1e140a', (ctx) => {
    px(ctx, 1, 5, 14, 2, '#d6b082');
    px(ctx, 1, 10, 14, 2, '#b88b5a');
    px(ctx, 3, 3, 3, 11, '#a87d4f'); px(ctx, 4, 3, 1, 11, '#f5e8cf');
    px(ctx, 10, 3, 3, 11, '#a87d4f'); px(ctx, 11, 3, 1, 11, '#f5e8cf');
    px(ctx, 3, 6, 3, 1, '#475569');
    px(ctx, 10, 6, 3, 1, '#475569');
  });

  // 4b) 宗门畜牧牌 (pen_marker — 32x32 + 16x16)
  sprites.buildings.pen_marker = mk32('#1e140a', (ctx) => {
    // 稳固青石基墩 + 粗木牌柱
    pxEllipse(ctx, 16, 27, 7, 3, '#475569');
    pxEllipse(ctx, 16, 26, 5.5, 2, '#94a3b8');
    px(ctx, 14, 15, 4, 12, '#7c4b23');
    px(ctx, 15, 15, 1, 11, '#c4864b');
    // 牌顶小小青瓦避雨檐
    px(ctx, 5, 5, 22, 3, '#324861');
    px(ctx, 8, 3, 16, 3, '#4b6b8a');
    px(ctx, 6, 7, 20, 1, '#d4a652');
    // 宽阔挂牌木板 + 牧草与雪羊缩微徽标
    px(ctx, 6, 8, 20, 11, '#8c5527');
    px(ctx, 7, 9, 18, 9, '#e6d3ad');
    px(ctx, 7, 15, 18, 3, '#4ade80'); // 翠绿牧草底条
    px(ctx, 12, 11, 7, 4, '#ffffff'); // 缩微小羊剪影
    px(ctx, 18, 12, 3, 2, '#334155');
    px(ctx, 13, 15, 1, 2, '#334155');
    px(ctx, 17, 15, 1, 2, '#334155');
  });
  sprites.items.pen_marker = mk16('#1e140a', (ctx) => {
    px(ctx, 7, 9, 2, 6, '#7c4b23');
    px(ctx, 2, 2, 12, 2, '#4b6b8a');
    px(ctx, 3, 4, 10, 6, '#8c5527');
    px(ctx, 4, 5, 8, 4, '#e6d3ad');
    px(ctx, 4, 8, 8, 1, '#4ade80');
    px(ctx, 6, 6, 4, 2, '#ffffff');
  });

  // 4c) 木制草料槽 (feed_trough — 32x32 + 16x16)
  sprites.buildings.feed_trough = mk32('#1e1308', (ctx) => {
    // 交叉木支架腿
    px(ctx, 5, 21, 4, 8, '#694326');
    px(ctx, 23, 21, 4, 8, '#694326');
    px(ctx, 6, 21, 1, 7, '#a66f41');
    px(ctx, 24, 21, 1, 7, '#a66f41');
    // 丰盈溢出金黄干牧草堆 + 翠绿灵草叶
    pxEllipse(ctx, 16, 13, 11.5, 5.2, '#ca8a04');
    pxEllipse(ctx, 16, 12, 10.5, 4.2, '#facc15');
    px(ctx, 8, 10, 16, 3, '#fef08a');
    px(ctx, 10, 9, 3, 2, '#4ade80');
    px(ctx, 19, 10, 3, 2, '#4ade80');
    // 宽厚蜂蜜原木食槽箱体 + 铁箍加固
    px(ctx, 3, 14, 26, 9, '#7c4b23');
    px(ctx, 4, 15, 24, 7, '#b4743c');
    px(ctx, 4, 15, 24, 2, '#d69b5e');
    px(ctx, 4, 19, 24, 1, '#694326');
    px(ctx, 6, 14, 2, 9, '#475569');
    px(ctx, 24, 14, 2, 9, '#475569');
  });
  sprites.items.feed_trough = mk16('#1e1308', (ctx) => {
    pxEllipse(ctx, 8, 6, 6.0, 2.8, '#eab308');
    px(ctx, 4, 5, 8, 2, '#fef08a');
    px(ctx, 2, 7, 12, 5, '#8c5527');
    px(ctx, 3, 8, 10, 3, '#c4864b');
    px(ctx, 3, 12, 2, 2, '#694326');
    px(ctx, 11, 12, 2, 2, '#694326');
  });

  // 4d) 兽尸三档 (carcass_small / carcass_medium / carcass_large — 16x16)
  sprites.items.carcass_small = mk16('#241410', (ctx) => {
    pxEllipse(ctx, 8, 9, 5.2, 3.6, '#b87654');
    pxEllipse(ctx, 8, 8, 4.2, 2.8, '#dfa482');
    px(ctx, 6, 6, 4, 6, '#e6d3ad'); // 麻布扎带
    px(ctx, 7, 5, 2, 7, '#a87d4f'); // 麻绳捆结
    px(ctx, 11, 6, 3, 2, '#f8fafc'); // 露角羽毛
  });
  sprites.items.carcass_medium = mk16('#26120e', (ctx) => {
    pxEllipse(ctx, 8, 9, 6.2, 4.2, '#8b4c39');
    pxEllipse(ctx, 8, 8, 5.2, 3.3, '#ba6d55');
    px(ctx, 3, 7, 3, 4, '#6b3a26'); // 兽皮裹边
    px(ctx, 10, 7, 3, 4, '#6b3a26');
    px(ctx, 5, 6, 2, 6, '#d4a652'); // 双道猎绳
    px(ctx, 9, 6, 2, 6, '#d4a652');
    px(ctx, 12, 5, 2, 2, '#f5efe0'); // 骨角
  });
  sprites.items.carcass_large = mk16('#220f0b', (ctx) => {
    px(ctx, 2, 4, 12, 9, '#6e3426');
    px(ctx, 3, 5, 10, 7, '#a84f3b');
    px(ctx, 4, 6, 8, 5, '#cf765d');
    px(ctx, 4, 4, 2, 9, '#b88b5a'); // 粗麻捆索
    px(ctx, 10, 4, 2, 9, '#b88b5a');
    px(ctx, 2, 6, 2, 3, '#f5efe0'); // 粗骨端
    px(ctx, 12, 6, 2, 3, '#f5efe0');
    px(ctx, 6, 7, 4, 2, '#e2b99b');
  });

  // 4e) 屠宰台 (butcher_table — 64x32 + 16x16)
  sprites.buildings.butcher_table = makeOutlinedSprite(64, 32, '#1c120b', (ctx) => {
    // 粗实木桌腿与底横梁
    px(ctx, 6, 20, 5, 10, '#5c381c');
    px(ctx, 53, 20, 5, 10, '#5c381c');
    px(ctx, 11, 24, 42, 3, '#6e4524');
    // 厚重橡木砧板台面
    px(ctx, 4, 10, 56, 12, '#7c4b23');
    px(ctx, 5, 11, 54, 9, '#b88450');
    px(ctx, 6, 12, 52, 6, '#d8aa74');
    px(ctx, 5, 19, 54, 2, '#5c381c');
    // 左侧木托盘 + 斩骨铁刀
    px(ctx, 9, 13, 18, 5, '#8f5d32');
    px(ctx, 10, 14, 16, 3, '#cfa373');
    px(ctx, 14, 11, 10, 5, '#94a3b8'); // 铁刀刃
    px(ctx, 14, 15, 10, 1, '#e2e8f0');
    px(ctx, 24, 12, 5, 2, '#5c381c');  // 木刀柄
    // 右侧卷起兽皮与鲜肉切块
    px(ctx, 35, 12, 12, 6, '#8b4c39');
    px(ctx, 36, 13, 10, 4, '#c47558');
    px(ctx, 49, 13, 7, 5, '#9f4038');
    px(ctx, 50, 14, 5, 3, '#d96b62');
    // 后方铁挂架 + 挂钩
    px(ctx, 7, 3, 2, 9, '#475569');
    px(ctx, 55, 3, 2, 9, '#475569');
    px(ctx, 7, 3, 50, 2, '#64748b');
    px(ctx, 18, 5, 2, 4, '#94a3b8');
    px(ctx, 32, 5, 2, 4, '#94a3b8');
    px(ctx, 46, 5, 2, 4, '#94a3b8');
  });
  sprites.items.butcher_table = mk16('#1c120b', (ctx) => {
    px(ctx, 2, 6, 12, 5, '#8c5527');
    px(ctx, 3, 7, 10, 3, '#d8aa74');
    px(ctx, 3, 11, 2, 3, '#5c381c');
    px(ctx, 11, 11, 2, 3, '#5c381c');
    px(ctx, 4, 4, 5, 3, '#cbd5e1'); // 铁刀
    px(ctx, 9, 5, 3, 1, '#5c381c');
    px(ctx, 9, 7, 4, 2, '#c47558');
  });
}
