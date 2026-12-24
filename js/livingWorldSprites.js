// 万象生态 · 实体城池 · 撞山跨海巨型泰坦 高密度原创像素精灵库 (v4.1.0)
// 全纯代码高精细程序化像素画（96×96 双帧巨型泰坦 / 48×58 生态奇树 / 64×56 城门市集船坞 / 24×32 差异化镇民守卫）
// 100% 统一原有暗色描边与暖冷调像素美学，零外部素材违和感！

export function registerLivingWorldSprites(bank, helpers) {
  const { makeOutlinedSprite, px, pxLine, pxEllipse, pxRing, hashPx } = helpers;

  // =========================================================================
  // 1. 生态群落专属高清植物与地标 (44×58 ~ 64×48)
  // =========================================================================

  // 1A) 落樱桃树 (48×58)：多层云朵状粉樱树冠 + 盘曲深棕古干 + 树下零落花瓣
  bank.props.blossom_tree = makeOutlinedSprite(48, 58, '#1a1019', (ctx) => {
    // 树根与古干
    px(ctx, 20, 34, 8, 20, '#4a2e23');
    px(ctx, 21, 35, 3, 18, '#6b4232');
    px(ctx, 26, 36, 2, 17, '#341e17');
    pxLine(ctx, 22, 40, 14, 32, '#4a2e23', 3);
    pxLine(ctx, 25, 39, 34, 31, '#4a2e23', 3);
    px(ctx, 17, 52, 14, 3, '#3b241c');
    // 深层阴影花簇
    pxEllipse(ctx, 14, 29, 10, 8, '#9d3b66');
    pxEllipse(ctx, 34, 29, 10, 8, '#9d3b66');
    pxEllipse(ctx, 24, 31, 13, 8, '#832b54');
    // 主体粉樱云团
    pxEllipse(ctx, 13, 25, 10, 8, '#db5c8c');
    pxEllipse(ctx, 35, 25, 10, 8, '#db5c8c');
    pxEllipse(ctx, 24, 21, 15, 11, '#ec7aa5');
    pxEllipse(ctx, 24, 15, 11, 8, '#f49ec0');
    // 顶部暖阳高光与嫩芽花蕊
    pxEllipse(ctx, 20, 13, 6, 4, '#fbcfe8');
    pxEllipse(ctx, 12, 21, 5, 3, '#f9a8d4');
    pxEllipse(ctx, 33, 20, 5, 3, '#f9a8d4');
    for (const [fx, fy] of [[16, 12], [23, 10], [28, 14], [11, 22], [21, 20], [34, 22], [18, 26], [30, 25]]) {
      px(ctx, fx, fy, 2, 2, '#fff1f2');
    }
    // 树底落瓣
    for (const [px0, py0] of [[10, 54], [14, 55], [32, 54], [37, 53], [27, 55]]) {
      px(ctx, px0, py0, 2, 1, '#f9a8d4');
    }
  });

  // 1B) 幽光巨菌树 (44×54)：湿地发光蓝紫巨伞菌 + 菌褶微光 + 小菌丛
  bank.props.giant_glow_shroom = makeOutlinedSprite(44, 54, '#0c1322', (ctx) => {
    // 粗壮乳白带青纹菌柄
    pxEllipse(ctx, 22, 46, 8, 5, '#475569');
    px(ctx, 17, 25, 10, 22, '#cbd5e1');
    px(ctx, 18, 25, 4, 21, '#f1f5f9');
    px(ctx, 25, 26, 2, 20, '#94a3b8');
    // 发光菌褶底面
    pxEllipse(ctx, 22, 26, 18, 6, '#0f766e');
    pxEllipse(ctx, 22, 27, 15, 4, '#2dd4bf');
    // 层叠青紫大菌盖
    pxEllipse(ctx, 22, 18, 19, 11, '#312e81');
    pxEllipse(ctx, 22, 16, 17, 9, '#4f46e5');
    pxEllipse(ctx, 21, 13, 13, 6, '#6366f1');
    // 荧光斑点
    for (const [bx, by, r] of [[13, 16, 2], [22, 11, 3], [31, 15, 2], [17, 19, 2], [27, 19, 2]]) {
      pxEllipse(ctx, bx, by, r, r - 0.5, '#38f9d7');
      px(ctx, bx, by, 1, 1, '#ecfeff');
    }
    // 脚下两朵伴生荧光小菌
    px(ctx, 10, 44, 3, 6, '#cbd5e1'); pxEllipse(ctx, 11, 43, 5, 3, '#14b8a6'); px(ctx, 10, 42, 2, 1, '#99f6e4');
    px(ctx, 31, 45, 3, 5, '#cbd5e1'); pxEllipse(ctx, 32, 44, 4, 2.5, '#6366f1'); px(ctx, 31, 43, 2, 1, '#38f9d7');
  });

  // 1C) 火山黑曜石晶柱 (36×52)：棱角分明黑曜尖碑 + 炽橙岩浆裂脉
  bank.props.obsidian_spire = makeOutlinedSprite(36, 52, '#0c0608', (ctx) => {
    // 主尖碑（多切面暗黑曜石）
    for (let y = 6; y < 48; y++) {
      const half = Math.max(2, Math.floor((y - 4) * 0.28));
      px(ctx, 18 - half, y, half * 2, 1, '#18181b');
      px(ctx, 18 - half + 1, y, Math.max(1, half - 1), 1, '#27272a');
      px(ctx, 18 - half + 1, y, 2, 1, '#3f3f46');
    }
    // 侧翼副晶柱
    for (let y = 24; y < 47; y++) {
      const w = Math.max(2, Math.floor((y - 22) * 0.25));
      px(ctx, 8 - Math.floor(w / 2), y, w, 1, '#1c1917');
      px(ctx, 27 - Math.floor(w / 2), y, w, 1, '#1c1917');
    }
    // 灼热地火脉络
    pxLine(ctx, 18, 12, 15, 25, '#ea580c', 2);
    pxLine(ctx, 15, 25, 20, 36, '#f97316', 2);
    pxLine(ctx, 20, 36, 17, 45, '#fbbf24', 1);
    px(ctx, 18, 10, 2, 3, '#fef08a');
    px(ctx, 15, 25, 2, 2, '#fef08a');
    px(ctx, 20, 36, 2, 2, '#fef08a');
  });

  // 1D) 寒霜积雪古松 (44×58)：层叠覆雪深绿针叶 + 厚雪肩
  bank.props.frost_pine = makeOutlinedSprite(44, 58, '#0b1522', (ctx) => {
    px(ctx, 19, 41, 6, 14, '#452c20');
    px(ctx, 20, 42, 2, 12, '#6b4431');
    const tiers = [
      { y: 38, rx: 16, ry: 7 },
      { y: 29, rx: 14, ry: 7 },
      { y: 20, rx: 11, ry: 6 },
      { y: 12, rx: 7, ry: 5 },
    ];
    for (const t of tiers) {
      pxEllipse(ctx, 22, t.y + 2, t.rx, t.ry, '#0f3d3e');
      pxEllipse(ctx, 22, t.y, t.rx - 1, t.ry - 1, '#1b5e59');
      // 枝顶厚积白雪与冷蓝阴面
      pxEllipse(ctx, 22, t.y - 2, t.rx - 2, Math.max(2, t.ry - 3), '#bae6fd');
      pxEllipse(ctx, 21, t.y - 3, Math.max(3, t.rx - 4), Math.max(2, t.ry - 4), '#f0f9ff');
    }
    px(ctx, 21, 5, 2, 3, '#ffffff');
  });

  // 1E) 海岸绿洲椰棕树 (44×56)
  bank.props.palm_tree = makeOutlinedSprite(44, 56, '#141a10', (ctx) => {
    for (let i = 0; i < 28; i++) {
      const cx = Math.round(20 + Math.sin(i * 0.1) * 5);
      const y = 52 - i;
      px(ctx, cx, y, 5, 1, i % 4 === 0 ? '#784e2d' : '#9a683f');
      px(ctx, cx, y, 2, 1, '#b88254');
    }
    const topX = 23, topY = 22;
    const fronds = [[-16, -2], [-14, -10], [-4, -13], [12, -11], [17, -2], [11, 7], [-12, 6]];
    for (const [dx, dy] of fronds) {
      pxLine(ctx, topX, topY, topX + dx, topY + dy, '#15803d', 3);
      pxLine(ctx, topX, topY - 1, topX + Math.round(dx * 0.85), topY + Math.round(dy * 0.85) - 1, '#4ade80', 2);
    }
    // 树冠下三枚椰果
    pxEllipse(ctx, topX - 2, topY + 2, 2.5, 2.5, '#713f12');
    pxEllipse(ctx, topX + 3, topY + 2, 2.5, 2.5, '#854d0e');
  });

  // 1F) 温泉苔石 (40×32)
  bank.props.hot_spring_rock = makeOutlinedSprite(40, 32, '#101820', (ctx) => {
    pxEllipse(ctx, 20, 21, 16, 9, '#334155');
    pxEllipse(ctx, 19, 18, 14, 8, '#475569');
    pxEllipse(ctx, 17, 15, 10, 5, '#64748b');
    // 青苔覆顶
    pxEllipse(ctx, 16, 13, 8, 3, '#15803d');
    pxEllipse(ctx, 15, 12, 6, 2, '#4ade80');
    px(ctx, 25, 16, 4, 2, '#22c55e');
  });

  // =========================================================================
  // 2. 实体聚落城池专属建筑与景观 (城镇摊位 / 城门楼 / 港湾帆船 / 古井 / 旌旗)
  // =========================================================================

  // 2A) 聚落集市货摊 (64×48)：条纹布篷 + 木质货架 + 瓜果药瓶粮袋
  bank.buildings.market_stall = makeOutlinedSprite(64, 48, '#141016', (ctx) => {
    // 两侧木柱与木柜台
    px(ctx, 6, 18, 4, 26, '#6b4226'); px(ctx, 54, 18, 4, 26, '#6b4226');
    px(ctx, 8, 28, 48, 16, '#8b5a2b');
    px(ctx, 9, 29, 46, 3, '#c89b62');
    px(ctx, 10, 34, 44, 8, '#6e4521');
    for (let x = 14; x < 52; x += 6) px(ctx, x, 33, 1, 10, '#4a2c14');
    // 柜台商品（红果 / 绿蔬 / 蓝药瓶 / 金粮袋）
    pxEllipse(ctx, 17, 27, 4, 3, '#ef4444'); px(ctx, 16, 25, 2, 1, '#fca5a5');
    pxEllipse(ctx, 27, 27, 4, 3, '#22c55e'); px(ctx, 26, 25, 2, 1, '#bbf7d0');
    px(ctx, 36, 23, 5, 6, '#38bdf8'); px(ctx, 37, 21, 3, 2, '#fde68a');
    pxEllipse(ctx, 47, 26, 4, 4, '#eab308'); px(ctx, 46, 23, 2, 1, '#fef08a');
    // 暖朱红与米白条纹遮阳篷（清晰垂边阴影）
    for (let i = 0; i < 8; i++) {
      const col = i % 2 === 0 ? '#b91c1c' : '#f5ebe0';
      const hi = i % 2 === 0 ? '#dc2626' : '#ffffff';
      const sx = 4 + i * 7;
      px(ctx, sx, 6, 7, 13, col);
      px(ctx, sx, 6, 7, 4, hi);
      px(ctx, sx + 1, 19, 5, 3, col);
    }
    px(ctx, 4, 18, 56, 2, '#451a03');
  });

  // 2B) 聚落石砌城门楼 (64×56)：拱形城门 + 飞檐箭垛 + 双暖光灯笼
  bank.buildings.town_gatehouse = makeOutlinedSprite(64, 56, '#0d111a', (ctx) => {
    // 城墙左右墩柱
    px(ctx, 4, 18, 16, 34, '#475569');
    px(ctx, 44, 18, 16, 34, '#475569');
    px(ctx, 6, 20, 12, 30, '#64748b');
    px(ctx, 46, 20, 12, 30, '#64748b');
    // 中央宏阔城门拱顶（开放通行感）
    px(ctx, 18, 18, 28, 12, '#475569');
    px(ctx, 20, 20, 24, 8, '#334155');
    px(ctx, 22, 28, 20, 24, '#0f172a');
    pxEllipse(ctx, 32, 32, 10, 7, '#0f172a');
    // 青瓦飞檐门楼顶 + 鎏金牌匾
    px(ctx, 2, 11, 60, 8, '#1e293b');
    px(ctx, 6, 7, 52, 6, '#334155');
    px(ctx, 12, 4, 40, 4, '#475569');
    px(ctx, 2, 17, 60, 2, '#c8a464');
    px(ctx, 22, 20, 20, 6, '#78350f');
    px(ctx, 24, 22, 16, 2, '#fde047');
    // 双侧红金灯笼
    for (const lx of [15, 45]) {
      px(ctx, lx, 30, 4, 6, '#dc2626');
      px(ctx, lx + 1, 31, 2, 4, '#fef08a');
    }
  });

  // 2C) 港湾木质帆船 (64×36)
  bank.buildings.harbor_boat = makeOutlinedSprite(64, 36, '#0c1522', (ctx) => {
    // 船身（流线暖棕木船壳 + 吃水浪纹）
    pxEllipse(ctx, 32, 24, 26, 8, '#5c341b');
    pxEllipse(ctx, 32, 22, 23, 6, '#8b542f');
    pxEllipse(ctx, 32, 21, 18, 4, '#b87a4b');
    px(ctx, 10, 29, 44, 2, '#7dd3fc');
    // 桅杆与微鼓米白风帆
    px(ctx, 31, 4, 3, 19, '#4a2b16');
    for (let y = 6; y < 20; y++) {
      const w = 14 - Math.abs(y - 13);
      px(ctx, 34, y, w, 1, '#f8fafc');
      px(ctx, 34, y, Math.max(2, w - 4), 1, '#e2e8f0');
    }
    px(ctx, 30, 3, 8, 2, '#ef4444');
  });

  // 2D) 聚落石砌水井 (36×36)
  bank.buildings.town_well = makeOutlinedSprite(36, 36, '#10141c', (ctx) => {
    pxEllipse(ctx, 18, 26, 12, 7, '#475569');
    pxEllipse(ctx, 18, 23, 12, 6, '#94a3b8');
    pxEllipse(ctx, 18, 23, 8, 4, '#0284c7');
    px(ctx, 15, 22, 4, 2, '#7dd3fc');
    px(ctx, 9, 10, 3, 14, '#784826'); px(ctx, 24, 10, 3, 14, '#784826');
    px(ctx, 6, 5, 24, 6, '#991b1b');
    px(ctx, 8, 3, 20, 4, '#dc2626');
    px(ctx, 12, 15, 12, 2, '#b45309');
  });

  // 2E) 聚落飘扬旌旗 (20×44)
  bank.buildings.town_banner = makeOutlinedSprite(20, 44, '#0f131b', (ctx) => {
    px(ctx, 5, 4, 3, 36, '#64748b');
    px(ctx, 4, 3, 5, 3, '#eab308');
    px(ctx, 8, 7, 9, 16, '#991b1b');
    px(ctx, 9, 8, 7, 14, '#dc2626');
    px(ctx, 11, 11, 3, 7, '#fde047');
    px(ctx, 8, 23, 3, 3, '#991b1b');
    px(ctx, 14, 23, 3, 3, '#991b1b');
  });

  // 2F) 殖民地室内四件套：电暖器 / 制冷空调 / 宗门餐桌 / 监牢木床
  bank.buildings.heater = makeOutlinedSprite(32, 32, '#141118', (ctx) => {
    px(ctx, 6, 8, 20, 18, '#475569'); px(ctx, 8, 10, 16, 14, '#1e293b');
    for (let y = 12; y <= 20; y += 3) px(ctx, 10, y, 12, 2, '#f97316');
    px(ctx, 12, 15, 8, 2, '#fef08a');
    px(ctx, 8, 26, 4, 3, '#334155'); px(ctx, 20, 26, 4, 3, '#334155');
  });
  bank.buildings.cooler = makeOutlinedSprite(32, 32, '#0d1522', (ctx) => {
    px(ctx, 4, 6, 24, 20, '#64748b'); px(ctx, 6, 8, 20, 16, '#334155');
    pxEllipse(ctx, 14, 16, 6, 6, '#0f172a');
    pxLine(ctx, 10, 16, 18, 16, '#38bdf8', 2); pxLine(ctx, 14, 12, 14, 20, '#38bdf8', 2);
    px(ctx, 22, 10, 3, 12, '#38bdf8'); px(ctx, 23, 11, 1, 10, '#e0f2fe');
  });
  bank.buildings.dining_table = makeOutlinedSprite(64, 32, '#140f0c', (ctx) => {
    // 两侧木凳 + 厚实长餐桌 + 碗筷茶壶
    for (const sx of [12, 28, 44]) { px(ctx, sx, 4, 8, 5, '#784826'); px(ctx, sx, 24, 8, 5, '#784826'); }
    px(ctx, 6, 9, 52, 15, '#8b5a2b'); px(ctx, 8, 10, 48, 11, '#b8834d');
    px(ctx, 14, 13, 6, 5, '#f8fafc'); px(ctx, 15, 14, 4, 3, '#f59e0b');
    px(ctx, 30, 13, 6, 5, '#f8fafc'); px(ctx, 31, 14, 4, 3, '#4ade80');
    px(ctx, 44, 12, 5, 6, '#38bdf8');
  });
  bank.buildings.prison_bed = makeOutlinedSprite(32, 32, '#120e0d', (ctx) => {
    px(ctx, 6, 4, 20, 24, '#475569'); px(ctx, 8, 6, 16, 20, '#78350f');
    px(ctx, 9, 7, 14, 5, '#e2e8f0');
    px(ctx, 9, 13, 14, 12, '#b45309'); px(ctx, 9, 13, 14, 3, '#f59e0b');
  });
  bank.items.heater = bank.buildings.heater;
  bank.items.cooler = bank.buildings.cooler;
  bank.items.dining_table = bank.buildings.dining_table;
  bank.items.prison_bed = bank.buildings.prison_bed;

  // =========================================================================
  // 3. 差异化城镇 NPC 角色立绘精灵 (24×32：镇长 / 铸造总管 / 药谷长老 / 都尉 / 港主 / 守卫 / 镇民)
  // =========================================================================
  const makeNpc = (robeCol, robeHi, hatCol, accentCol, hasSpear = false) =>
    makeOutlinedSprite(24, 32, '#0c1018', (ctx) => {
      // 双足
      px(ctx, 8, 27, 3, 3, '#1e293b'); px(ctx, 13, 27, 3, 3, '#1e293b');
      // 袍服躯干与腰带
      px(ctx, 6, 15, 12, 12, robeCol);
      px(ctx, 8, 16, 8, 10, robeHi);
      px(ctx, 6, 21, 12, 2, accentCol);
      // 头部与面容
      pxEllipse(ctx, 12, 10, 5, 5, '#f6d5b8');
      px(ctx, 9, 10, 2, 2, '#1e293b'); px(ctx, 13, 10, 2, 2, '#1e293b');
      // 冠帽 / 发髻
      pxEllipse(ctx, 12, 6, 6, 3, hatCol);
      px(ctx, 10, 3, 4, 3, accentCol);
      if (hasSpear) {
        px(ctx, 19, 4, 2, 24, '#784826');
        px(ctx, 18, 2, 4, 5, '#cbd5e1');
        px(ctx, 19, 2, 2, 2, '#ffffff');
      }
    });

  bank.units.npc_mayor        = makeNpc('#78350f', '#b45309', '#451a03', '#facc15', false);
  bank.units.npc_blacksmith   = makeNpc('#334155', '#475569', '#1e293b', '#f97316', false);
  bank.units.npc_herbalist    = makeNpc('#115e59', '#0d9488', '#134e4a', '#5eead4', false);
  bank.units.npc_captain      = makeNpc('#1e3a8a', '#2563eb', '#172554', '#e2e8f0', true);
  bank.units.npc_harbormaster = makeNpc('#7c2d12', '#c2410c', '#431407', '#fde047', false);
  bank.units.npc_guard        = makeNpc('#1e293b', '#334155', '#475569', '#38bdf8', true);
  bank.units.npc_villager     = makeNpc('#3f6212', '#65a30d', '#365314', '#d9f99d', false);

  // =========================================================================
  // 4. 三尊 96×96 双帧高精细「撞山跨海」巨型世界泰坦 Boss (画布实绘 144×144！)
  // =========================================================================

  // 4A) 移山巨猿·镇岳霸王 (96×96 双帧：举拳咆哮 / 砸山蓄力，披覆青苔石甲与裂岳熔金脉)
  for (const frame of [0, 1]) {
    const lift = frame === 1 ? -4 : 0;
    const fistY = frame === 1 ? 58 : 66;
    bank.units[`titan_mountain_ape_${frame}`] = makeOutlinedSprite(96, 96, '#080b12', (ctx) => {
      // 厚重山岩双腿与青苔护膝
      px(ctx, 29, 68, 15, 22, '#1c1917'); px(ctx, 31, 70, 10, 18, '#292524');
      px(ctx, 52, 68, 15, 22, '#1c1917'); px(ctx, 55, 70, 10, 18, '#292524');
      px(ctx, 27, 84, 18, 6, '#57534e'); px(ctx, 51, 84, 18, 6, '#57534e');
      px(ctx, 30, 72, 11, 4, '#eab308'); px(ctx, 55, 72, 11, 4, '#eab308');

      // 宏伟巨猿躯干 + 粗犷胸肌 + 裂岳熔金胸核
      pxEllipse(ctx, 48, 49 + lift, 26, 24, '#1c1917');
      pxEllipse(ctx, 48, 47 + lift, 22, 20, '#36322f');
      pxEllipse(ctx, 48, 43 + lift, 18, 12, '#4a4541');
      // 胸口裂隙金火图腾
      pxEllipse(ctx, 48, 48 + lift, 8, 9, '#92400e');
      pxEllipse(ctx, 48, 48 + lift, 5, 6, '#f59e0b');
      px(ctx, 46, 45 + lift, 4, 6, '#fef9c3');
      pxLine(ctx, 36, 42 + lift, 48, 48 + lift, '#f59e0b', 2);
      pxLine(ctx, 60, 42 + lift, 48, 48 + lift, '#f59e0b', 2);

      // 巨型双臂与花岗岩重拳（可撞碎山脉的标志性巨臂）
      pxEllipse(ctx, 18, 52 + lift, 14, 20, '#292524');
      pxEllipse(ctx, 78, 52 + lift, 14, 20, '#292524');
      pxEllipse(ctx, 17, fistY, 13, 12, '#57534e');
      pxEllipse(ctx, 79, fistY, 13, 12, '#57534e');
      pxEllipse(ctx, 15, fistY - 2, 9, 7, '#78716c');
      pxEllipse(ctx, 81, fistY - 2, 9, 7, '#78716c');
      // 指节鎏金撞山铆钉
      for (const fx of [9, 14, 19, 74, 79, 84]) {
        px(ctx, fx, fistY + 4, 3, 4, '#facc15');
      }

      // 双肩天然岩峰肩甲 + 苍翠山苔
      pxEllipse(ctx, 25, 31 + lift, 15, 11, '#57534e');
      pxEllipse(ctx, 71, 31 + lift, 15, 11, '#57534e');
      pxEllipse(ctx, 24, 27 + lift, 12, 6, '#78716c');
      pxEllipse(ctx, 72, 27 + lift, 12, 6, '#78716c');
      pxEllipse(ctx, 21, 24 + lift, 7, 3, '#15803d');
      pxEllipse(ctx, 75, 24 + lift, 7, 3, '#15803d');
      px(ctx, 18, 23 + lift, 5, 2, '#4ade80');
      px(ctx, 73, 23 + lift, 5, 2, '#4ade80');

      // 怒首 + 巨型弯曲玄金双角 + 狂怒獠牙与双炽瞳
      pxEllipse(ctx, 48, 24 + lift, 15, 13, '#1c1917');
      pxEllipse(ctx, 48, 26 + lift, 12, 9, '#44403c');
      pxLine(ctx, 35, 17 + lift, 22, 6 + lift, '#ca8a04', 5);
      pxLine(ctx, 35, 16 + lift, 24, 7 + lift, '#fef08a', 2);
      pxLine(ctx, 61, 17 + lift, 74, 6 + lift, '#ca8a04', 5);
      pxLine(ctx, 61, 16 + lift, 72, 7 + lift, '#fef08a', 2);
      // 炽焰双眸
      px(ctx, 40, 21 + lift, 5, 3, '#dc2626'); px(ctx, 42, 21 + lift, 2, 2, '#fef08a');
      px(ctx, 51, 21 + lift, 5, 3, '#dc2626'); px(ctx, 52, 21 + lift, 2, 2, '#fef08a');
      // 咆哮血口与四枚白獠牙
      px(ctx, 41, 28 + lift, 14, frame === 1 ? 6 : 4, '#7f1d1d');
      px(ctx, 42, 28 + lift, 2, 3, '#f8fafc'); px(ctx, 52, 28 + lift, 2, 3, '#f8fafc');
      px(ctx, 45, 31 + lift, 2, 2, '#e2e8f0'); px(ctx, 49, 31 + lift, 2, 2, '#e2e8f0');
    });
  }
  bank.units.titan_mountain_ape = bank.units.titan_mountain_ape_0;

  // 4B) 跨海沧龙·镇海玄鲸 (96×96 双帧：振鳍破浪 / 腾跃沧海，碧蓝鳞甲 + 珊瑚龙角 + 浪涛基座)
  for (const frame of [0, 1]) {
    const waveOff = frame === 1 ? -3 : 0;
    bank.units[`titan_sea_leviathan_${frame}`] = makeOutlinedSprite(96, 96, '#051422', (ctx) => {
      // 底层翻涌白沫沧海浪环
      pxEllipse(ctx, 48, 80, 38, 10, '#0369a1');
      pxEllipse(ctx, 48, 78, 34, 7, '#0ea5e9');
      pxEllipse(ctx, 48, 76, 26, 4, '#bae6fd');
      for (let i = 0; i < 8; i++) {
        const wx = 16 + i * 9 + (frame * 3);
        px(ctx, wx, 74 + (i % 2) * 3, 5, 2, '#f0f9ff');
      }
      // 巨型展翼沧海胸鳍（双帧扇动）
      pxEllipse(ctx, 18, 52 + waveOff, 17, 10, '#075985');
      pxEllipse(ctx, 78, 52 - waveOff, 17, 10, '#075985');
      pxLine(ctx, 6, 52 + waveOff, 28, 44, '#38f9d7', 3);
      pxLine(ctx, 90, 52 - waveOff, 68, 44, '#38f9d7', 3);
      pxLine(ctx, 10, 58 + waveOff, 28, 52, '#7dd3fc', 2);
      pxLine(ctx, 86, 58 - waveOff, 68, 52, '#7dd3fc', 2);

      // 盘旋厚重龙鲸躯体 + 珍珠青腹甲
      pxEllipse(ctx, 48, 54 + waveOff, 24, 24, '#0c4a6e');
      pxEllipse(ctx, 48, 52 + waveOff, 20, 20, '#0284c7');
      pxEllipse(ctx, 48, 56 + waveOff, 12, 16, '#7dd3fc');
      for (let y = 42; y <= 66; y += 5) {
        px(ctx, 39, y + waveOff, 18, 2, '#bae6fd');
      }
      // 背脊荧光碧玉龙棘
      for (let i = 0; i < 4; i++) {
        const sy = 16 + i * 9 + waveOff;
        px(ctx, 45, sy, 6, 6, '#14b8a6');
        px(ctx, 46, sy + 1, 4, 4, '#38f9d7');
        px(ctx, 47, sy + 1, 2, 2, '#ecfeff');
      }
      // 威严巨鲸龙头 + 珊瑚光角 + 金瞳
      pxEllipse(ctx, 48, 28 + waveOff, 19, 14, '#075985');
      pxEllipse(ctx, 48, 26 + waveOff, 15, 11, '#0ea5e9');
      pxEllipse(ctx, 48, 23 + waveOff, 10, 6, '#38bdf8');
      pxLine(ctx, 32, 19 + waveOff, 18, 7 + waveOff, '#38f9d7', 4);
      pxLine(ctx, 64, 19 + waveOff, 78, 7 + waveOff, '#38f9d7', 4);
      pxLine(ctx, 24, 12 + waveOff, 20, 4 + waveOff, '#a5f3fc', 2);
      pxLine(ctx, 72, 12 + waveOff, 76, 4 + waveOff, '#a5f3fc', 2);
      // 双金目与腮部荧光纹
      px(ctx, 36, 26 + waveOff, 6, 3, '#fde047'); px(ctx, 38, 26 + waveOff, 2, 2, '#ffffff');
      px(ctx, 54, 26 + waveOff, 6, 3, '#fde047'); px(ctx, 56, 26 + waveOff, 2, 2, '#ffffff');
      px(ctx, 32, 34 + waveOff, 5, 2, '#38f9d7'); px(ctx, 59, 34 + waveOff, 5, 2, '#38f9d7');
    });
  }
  bank.units.titan_sea_leviathan = bank.units.titan_sea_leviathan_0;

  // 4C) 焚天熔岩巨像·地火泰坦 (96×96 双帧：双肩火山口喷涌 + 裂甲熔核脉动)
  for (const frame of [0, 1]) {
    const pulse = frame === 1 ? 2 : 0;
    bank.units[`titan_magma_colossus_${frame}`] = makeOutlinedSprite(96, 96, '#120608', (ctx) => {
      // 黑曜岩柱状巨腿 + 脚底灼裂岩浆
      px(ctx, 27, 66, 16, 24, '#18181b'); px(ctx, 53, 66, 16, 24, '#18181b');
      px(ctx, 31, 70, 6, 18, '#c2410c'); px(ctx, 59, 70, 6, 18, '#c2410c');
      px(ctx, 32, 74, 4, 12, '#fb923c'); px(ctx, 60, 74, 4, 12, '#fb923c');
      pxEllipse(ctx, 35, 89, 10, 3, '#f97316'); pxEllipse(ctx, 61, 89, 10, 3, '#f97316');

      // 双肩火山喷口 + 垂落熔岩臂
      pxEllipse(ctx, 18, 52, 13, 22, '#18181b');
      pxEllipse(ctx, 78, 52, 13, 22, '#18181b');
      pxLine(ctx, 18, 36, 14, 68, '#ea580c', 5);
      pxLine(ctx, 18, 38, 15, 64, '#fde047', 2);
      pxLine(ctx, 78, 36, 82, 68, '#ea580c', 5);
      pxLine(ctx, 78, 38, 81, 64, '#fde047', 2);
      // 双肩火山口喷焰
      px(ctx, 12, 22, 14, 10, '#27272a'); px(ctx, 70, 22, 14, 10, '#27272a');
      pxEllipse(ctx, 19, 20 - pulse, 7, 5 + pulse, '#f97316');
      pxEllipse(ctx, 77, 20 - pulse, 7, 5 + pulse, '#f97316');
      pxEllipse(ctx, 19, 18 - pulse, 4, 3, '#fef08a');
      pxEllipse(ctx, 77, 18 - pulse, 4, 3, '#fef08a');

      // 巨大黑曜石胸铠 + 炽白地心熔炉核心
      pxEllipse(ctx, 48, 48, 27, 25, '#18181b');
      pxEllipse(ctx, 48, 46, 22, 20, '#27272a');
      pxEllipse(ctx, 48, 46, 11 + pulse, 12 + pulse, '#dc2626');
      pxEllipse(ctx, 48, 46, 7 + pulse, 8 + pulse, '#f97316');
      pxEllipse(ctx, 48, 46, 4, 5, '#fef9c3');
      // 铠甲熔岩裂纹
      pxLine(ctx, 30, 36, 48, 46, '#f97316', 2);
      pxLine(ctx, 66, 36, 48, 46, '#f97316', 2);
      pxLine(ctx, 32, 60, 48, 46, '#ea580c', 2);
      pxLine(ctx, 64, 60, 48, 46, '#ea580c', 2);

      // 炎冠头颅 + 三道炎角 + 炽白双目
      pxEllipse(ctx, 48, 22, 14, 11, '#18181b');
      pxLine(ctx, 36, 15, 27, 4, '#ea580c', 4);
      pxLine(ctx, 48, 12, 48, 2 - pulse, '#fde047', 4);
      pxLine(ctx, 60, 15, 69, 4, '#ea580c', 4);
      px(ctx, 39, 20, 6, 3, '#fef08a'); px(ctx, 41, 20, 2, 2, '#ffffff');
      px(ctx, 51, 20, 6, 3, '#fef08a'); px(ctx, 53, 20, 2, 2, '#ffffff');
    });
  }
  bank.units.titan_magma_colossus = bank.units.titan_magma_colossus_0;
}
