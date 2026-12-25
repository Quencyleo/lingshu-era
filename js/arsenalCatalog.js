// 《灵枢纪元》v6.0.0 Milestone 3 —— 34 把跨越四纪元真实差异化武器库 & 8 类战术怪物特殊行为引擎
// 彻底终结“只有近战挥砍和三连发”与“怪物只会直线平移”：
//   · 第一纪【古武与修仙奇兵】：青竹长枪(穿刺推距) / 方天画戟(220°破甲横扫) / 幽影双刺(疾速突袭背刺) / 裂岳重战锤(震地眩晕) /
//                               流星锁链锤(远程钩拽) / 神臂角弓(蓄力穿三敌) / 诸葛连弩(四连疾矢) / 九霄飞剑匣(自动索敌飞剑)
//   · 第二纪【历史火药军火】：梨花猛火枪(锥形喷火) / 神机火绳铳(破甲铅弹+硝烟) / 双持燧发短铳(左右交替双响) /
//                             虎蹲手臼炮(越墙抛物榴弹) / 火龙出水箭巢(五发齐射火矢) / 手摇转管机枪(预热递增弹雨)
//   · 第三纪【现代军事热兵器】：战术冲锋枪(超高速泼水) / 雷鸣泵动霰弹枪(7弹丸近距轰退) / 重型反器材狙击枪(红外激光穿五敌) /
//                               制式战术卡宾枪(精准三点射) / 高压喷火器(持续火舌留火) / 转轮榴弹发射器(弹跳高爆) /
//                               单兵反坦克火箭筒(尾烟重爆破城) / 六管火神转轮机枪(风暴弹幕) / 防暴重盾电击锤(+22护甲格挡震击)
//   · 第四纪【科幻与高维法宝】：电浆脉冲步枪(融甲溅射) / 绝对零度冷冻射线(冰封减速) / 特斯拉链式电弧炮(6目标跳跃闪电) /
//                               蜂群微缩制导导弹(6枚弧线追踪) / 引力奇点坍缩炮(黑洞聚怪内爆) / 二向箔裂空刃(无视地形次元斩)

import { TILE_SIZE } from './config.js';
import * as CoreRegistry from './coreRegistry.js';

export const ARSENAL_WEAPONS = Object.freeze({
  // ================= 第一纪：古武冷兵器与修仙奇兵 =================
  bamboo_spear: {
    id: 'bamboo_spear', name: '青竹破阵枪', icon: '枪', eraTag: '古武冷兵',
    type: 'melee', pattern: 'spear_thrust', dmg: 24, range: 118, cd: 0.34, qiCost: 0,
    traits: [], cost: { wood: 14, stone: 4 },
    desc: '【古武·长兵穿刺】118px 修长直线突刺并推开贴身妖邪，开局无伤控距利器。',
  },
  iron_halberd: {
    id: 'iron_halberd', name: '玄铁方天戟', icon: '戟', eraTag: '古武冷兵',
    type: 'melee', pattern: 'crescent_sweep', dmg: 48, range: 96, cd: 0.48, qiCost: 0,
    traits: ['cleave_wood'], cost: { iron: 16, wood: 10 }, reqTech: 'metallurgy',
    desc: '【古武·广角破甲】220° 霸道月牙横扫，令命中目标破甲易伤 4 秒并可顺势斩断林木。',
  },
  twin_daggers: {
    id: 'twin_daggers', name: '幽影分水双刺', icon: '刺', eraTag: '古武冷兵',
    type: 'melee', pattern: 'twin_flurry', dmg: 22, range: 58, cd: 0.16, qiCost: 0,
    traits: [], cost: { iron: 12, leather: 6 }, reqTech: 'metallurgy',
    desc: '【古武·疾影背刺】0.16s 极速双刃连刺并附微步突进，侧后方命中必定触发 2.1 倍背刺暴击！',
  },
  mountain_hammer: {
    id: 'mountain_hammer', name: '裂岳震天重锤', icon: '锤', eraTag: '古武冷兵',
    type: 'melee', pattern: 'quake_slam', dmg: 68, range: 82, cd: 0.68, qiCost: 0,
    traits: ['shatter_rock'], cost: { iron: 22, stone: 18 }, reqTech: 'metallurgy',
    desc: '【古武·震地眩晕】重锤砸地激起 92px 碎岩冲击波，眩晕群敌 1.1 秒并可直接砸碎山岩！',
  },
  meteor_whip: {
    id: 'meteor_whip', name: '流星铁链锤', icon: '链', eraTag: '古武冷兵',
    type: 'melee', pattern: 'whip_pull', dmg: 42, range: 162, cd: 0.46, qiCost: 2,
    traits: [], cost: { iron: 15, copper: 8 }, reqTech: 'metallurgy',
    desc: '【古武·钩拽控场】甩出 162px 铁链流星横扫远敌，将远处弓手祭司强行拉拽至面前并打断施法！',
  },
  horn_longbow: {
    id: 'horn_longbow', name: '神臂穿云角弓', icon: '弓', eraTag: '古武冷兵',
    type: 'ranged', pattern: 'pierce_arrow', dmg: 38, range: 360, cd: 0.42, ammo: 0, noise: 6,
    traits: [], cost: { wood: 18, leather: 8 },
    desc: '【古武·无声穿杨】零弹药消耗的强劲牛角长弓，劲矢连穿直线上 3 名敌寇且绝不惊动远方尸潮！',
  },
  chukonu_crossbow: {
    id: 'chukonu_crossbow', name: '天工诸葛连弩', icon: '弩', eraTag: '古武冷兵',
    type: 'ranged', pattern: 'rapid_bolts', dmg: 19, range: 290, cd: 0.34, ammo: 0, noise: 8,
    traits: [], cost: { wood: 22, iron: 10, copper: 4 }, reqTech: 'metallurgy',
    desc: '【古武·四连机括】无需火药弹药，一扣机括连珠倾泻 4 支精铁破甲短矢，静音压制利器。',
  },
  sword_box_nine: {
    id: 'sword_box_nine', name: '九霄御剑匣', icon: '匣', eraTag: '修仙奇兵',
    type: 'magic', pattern: 'homing_swords', dmg: 34, range: 400, cd: 0.36, qiCost: 6, noise: 6,
    traits: [], cost: { iron: 18, spirit_stone: 20, copper: 10 }, reqTech: 'alchemy_array',
    desc: '【修仙·索敌剑群】剑匣齐鸣飞出 4 柄自动弧线索敌的青冥小剑，绕过障碍精准绞杀群妖！',
  },

  // ================= 第二纪：历史火药与近代军火 =================
  fire_lance: {
    id: 'fire_lance', name: '宋制梨花猛火枪', icon: '焰', eraTag: '历史火药',
    type: 'ranged', pattern: 'flame_cone', dmg: 44, range: 145, cd: 0.40, ammo: 0, qiCost: 0, noise: 22,
    traits: [], cost: { wood: 14, coal: 10, iron: 6 },
    desc: '【火药·锥形烈焰】竹铁枪管喷涌 145px 扇面黑火药烈焰，瞬间引燃前方整群魔尸持续灼烧！',
  },
  matchlock_musket: {
    id: 'matchlock_musket', name: '神机营火绳重铳', icon: '铳', eraTag: '历史火药',
    type: 'ranged', pattern: 'musket_slug', dmg: 78, range: 350, cd: 0.72, ammo: 1, noise: 42,
    traits: [], cost: { iron: 14, wood: 10, coal: 8 }, reqTech: 'steam_runes',
    desc: '【火药·重铅破甲】硝烟轰鸣的大口径铅弹，无视重盾兵正面格挡并强力击退目标！',
  },
  flintlock_duals: {
    id: 'flintlock_duals', name: '双持燧发短铳', icon: '双', eraTag: '历史火药',
    type: 'ranged', pattern: 'dual_pistol', dmg: 26, range: 270, cd: 0.24, ammo: 1, noise: 26,
    traits: [], cost: { iron: 12, copper: 6, wood: 6 }, reqTech: 'steam_runes',
    desc: '【火药·双枪连响】左右手双铳齐射两枚高速铅丸，近中距离游走爆发灵动迅猛。',
  },
  hand_mortar: {
    id: 'hand_mortar', name: '虎蹲抛射臼炮', icon: '臼', eraTag: '历史火药',
    type: 'ranged', pattern: 'lobbed_mortar', dmg: 86, range: 330, cd: 0.86, ammo: 1, noise: 46, splash: 82, siegeMult: 2.6,
    traits: [], cost: { iron: 18, copper: 10, coal: 10 }, reqTech: 'steam_runes',
    desc: '【火药·越墙曲射】高抛弧线开花弹直接越过山岩与城墙阻挡，在鼠标落点炸开 82px 破片火海！',
  },
  fire_dragon_nest: {
    id: 'fire_dragon_nest', name: '火龙出水一窝蜂', icon: '蜂', eraTag: '历史火药',
    type: 'ranged', pattern: 'rocket_salvo', dmg: 28, range: 340, cd: 0.76, ammo: 2, noise: 44, splash: 42,
    traits: [], cost: { wood: 18, coal: 16, copper: 8 }, reqTech: 'steam_runes',
    desc: '【火药·火箭齐射】木匣蜂巢一次呼啸齐射 5 支火药火箭，覆盖轰炸整片敌阵！',
  },
  hand_crank_gatling: {
    id: 'hand_crank_gatling', name: '黄铜手摇转管炮', icon: '转', eraTag: '历史火药',
    type: 'ranged', pattern: 'spinup_stream', dmg: 24, range: 340, cd: 0.14, ammo: 1, noise: 38,
    traits: [], cost: { copper: 20, iron: 18, scrap: 8 }, reqTech: 'steam_runes',
    desc: '【近代·预热加特林】持续按住开火时转速逐发攀升（最高 2.2 倍射速），黄铜弹壳倾泻如瀑！',
  },

  // ================= 第三纪：现代军事热兵器 =================
  tactical_smg: {
    id: 'tactical_smg', name: '幽灵战术冲锋枪', icon: '冲', eraTag: '现代军火',
    type: 'ranged', pattern: 'smg_spray', dmg: 21, range: 265, cd: 0.085, ammo: 1, noise: 24,
    traits: [], cost: { iron: 14, scrap: 10, copper: 6 }, reqTech: 'electric_qi',
    desc: '【现代·极速风暴】每分钟 700 发超高射速近战泼水冲锋枪，巷战废墟清怪爽感拉满。',
  },
  pump_shotgun: {
    id: 'pump_shotgun', name: '雷鸣泵动霰弹枪', icon: '霰', eraTag: '现代军火',
    type: 'ranged', pattern: 'buckshot_pellet', dmg: 18, range: 205, cd: 0.54, ammo: 1, noise: 42,
    traits: [], cost: { iron: 16, wood: 8, scrap: 8 }, reqTech: 'steam_runes',
    desc: '【现代·七丸轰退】一枪喷射 7 颗重型鹿弹扇面（贴脸全中高达 126 基础伤）并把群怪猛烈轰退！',
  },
  assault_carbine: {
    id: 'assault_carbine', name: '制式三连发突击步枪', icon: '步', eraTag: '现代军火',
    type: 'ranged', pattern: 'three_round_rifle', dmg: 27, range: 390, cd: 0.26, ammo: 1, noise: 34,
    traits: [], cost: { iron: 18, copper: 10, scrap: 10 }, reqTech: 'electric_qi',
    desc: '【现代·战术点射】高精度导气式步枪，单次扣扳机射出 3 发紧凑高速穿甲弹流。',
  },
  anti_materiel_sniper: {
    id: 'anti_materiel_sniper', name: '苍鹰反器材狙击步枪', icon: '狙', eraTag: '现代军火',
    type: 'ranged', pattern: 'sniper_rail', dmg: 145, range: 540, cd: 0.92, ammo: 2, noise: 48, siegeMult: 2.2,
    traits: [], cost: { iron: 24, copper: 12, chip: 4 }, reqTech: 'electric_qi',
    desc: '【现代·超视距穿甲】自带红外激光瞄准束，12.7mm 穿甲弹瞬发连穿 5 敌，暴击倍率额外 +0.8！',
  },
  combat_flamethrower: {
    id: 'combat_flamethrower', name: '炼狱高压喷火器', icon: '火', eraTag: '现代军火',
    type: 'ranged', pattern: 'flamethrower_stream', dmg: 20, range: 185, cd: 0.10, ammo: 1, noise: 26,
    traits: ['cleave_wood'], cost: { iron: 18, copper: 12, coal: 16 }, reqTech: 'electric_qi',
    desc: '【现代·持续火龙】喷射翻滚的凝固汽油火舌，焚毁沿途林木并令整群魔物陷入剧烈燃烧！',
  },
  grenade_launcher: {
    id: 'grenade_launcher', name: '六联转轮榴弹枪', icon: '榴', eraTag: '现代军火',
    type: 'ranged', pattern: 'bouncing_grenade', dmg: 76, range: 340, cd: 0.48, ammo: 1, noise: 42, splash: 74, siegeMult: 2.4,
    traits: [], cost: { iron: 22, copper: 12, chip: 3 }, reqTech: 'electric_qi',
    desc: '【现代·面杀伤】连续抛射 40mm 高爆破片榴弹，触敌即刻炸裂 74px 冲击火球！',
  },
  rpg_launcher: {
    id: 'rpg_launcher', name: '单兵反坦克火箭筒', icon: '箭', eraTag: '现代军火',
    type: 'ranged', pattern: 'he_rocket', dmg: 175, range: 430, cd: 1.25, ammo: 3, noise: 55, splash: 118, siegeMult: 4.0,
    traits: ['shatter_rock'], cost: { iron: 26, copper: 14, coal: 14, chip: 4 }, reqTech: 'electric_qi',
    desc: '【现代·重爆攻坚】拖曳白烟尾迹的聚能破甲火箭弹，118px 毁天灭地大爆炸并 4 倍摧毁敌城与山岩！',
  },
  rotary_minigun: {
    id: 'rotary_minigun', name: '火神六管电驱机枪', icon: '机', eraTag: '现代军火',
    type: 'ranged', pattern: 'minigun_storm', dmg: 26, range: 380, cd: 0.075, ammo: 1, noise: 50,
    traits: [], cost: { iron: 30, copper: 20, chip: 6, battery: 2 }, reqTech: 'cyber_xianxia',
    desc: '【现代·金属风暴】电机驱动六根枪管狂暴旋转，双排曳光弹幕如暴雨般撕碎一切尸潮与巨兽！',
  },
  riot_shield_baton: {
    id: 'riot_shield_baton', name: '镇暴重盾高压电锤', icon: '盾', eraTag: '现代军火',
    type: 'melee', pattern: 'shield_bash', dmg: 46, range: 72, cd: 0.34, defBonus: 22,
    traits: [], cost: { iron: 22, copper: 10, battery: 2 }, reqTech: 'electric_qi',
    desc: '【现代·攻防一体】持握期间被动提供 +22 护甲减伤，挥击释放高压电弧麻痹眩晕身前群敌！',
  },

  // ================= 第四纪：科幻小说与高维修仙神兵 =================
  plasma_carbine: {
    id: 'plasma_carbine', name: '星舰电浆脉冲枪', icon: '浆', eraTag: '科幻高维',
    type: 'ranged', pattern: 'plasma_orb', dmg: 74, range: 390, cd: 0.22, ammo: 1, noise: 22, splash: 38,
    traits: [], cost: { iron: 20, chip: 8, battery: 4, spirit_stone: 16 }, reqTech: 'cyber_xianxia',
    desc: '【科幻·融甲电浆】发射碧蓝超高温磁约束电浆球，命中融穿护甲并爆开 38px 电浆溅射！',
  },
  cryo_emitter: {
    id: 'cryo_emitter', name: '绝对零度急冻射线', icon: '冰', eraTag: '科幻高维',
    type: 'magic', pattern: 'cryo_beam', dmg: 52, range: 320, cd: 0.18, qiCost: 4, noise: 8,
    traits: [], cost: { iron: 16, icelotus: 4, chip: 6, spirit_stone: 18 }, reqTech: 'cyber_xianxia',
    desc: '【科幻·极寒冰封】瞬发超低温液氮灵能束，贯穿路径全部敌人并令其移速锐减 65% 甚至冻结原地！',
  },
  tesla_arc_cannon: {
    id: 'tesla_arc_cannon', name: '特斯拉链式雷暴炮', icon: '雷', eraTag: '科幻高维',
    type: 'magic', pattern: 'tesla_chain', dmg: 82, range: 330, cd: 0.42, qiCost: 7, noise: 24,
    traits: [], cost: { copper: 24, chip: 8, battery: 4, spirit_stone: 20 }, reqTech: 'cyber_xianxia',
    desc: '【科幻·跳跃闪电】释放粗壮高压电弧，在最多 6 名相邻敌人之间自动弹射传导雷暴伤害！',
  },
  swarm_missile_pod: {
    id: 'swarm_missile_pod', name: '天蜂微缩制导导弹巢', icon: '导', eraTag: '科幻高维',
    type: 'ranged', pattern: 'homing_swarm', dmg: 42, range: 460, cd: 0.64, ammo: 2, noise: 36, splash: 36,
    traits: [], cost: { iron: 24, chip: 10, battery: 4, spirit_stone: 20 }, reqTech: 'cyber_xianxia',
    desc: '【科幻·蜂群制导】肩扛发射巢一次弹出 6 枚微缩智能追踪导弹，自动分配锁定周围目标精准轰炸！',
  },
  singularity_cannon: {
    id: 'singularity_cannon', name: '太虚引力奇点炮', icon: '墟', eraTag: '科幻高维',
    type: 'magic', pattern: 'gravity_vortex', dmg: 135, range: 410, cd: 1.05, qiCost: 14, noise: 28, splash: 105,
    traits: [], cost: { mech_core: 1, chip: 12, spirit_stone: 32 }, reqTech: 'star_ascension',
    desc: '【科幻·黑洞聚怪】发射缓慢推进的微型黑洞奇点，飞行途中强力吸附周边一切怪物并在终点坍缩巨爆！',
  },
  void_dimension_blade: {
    id: 'void_dimension_blade', name: '二向箔降维裂空刃', icon: '维', eraTag: '科幻高维',
    type: 'magic', pattern: 'void_wave', dmg: 160, range: 460, cd: 0.34, qiCost: 11, noise: 10,
    traits: ['cleave_wood', 'shatter_rock'], cost: { mech_core: 2, chip: 14, spirit_stone: 44 }, reqTech: 'star_ascension',
    desc: '【科幻·无视地形】挥出无视山岩与墙体阻隔的银紫次元弦月波，横贯整片战场连斩 8 敌！',
  },
});

// =========================================================================
// 5 类新增战术敌怪定义（总敌怪种类由 17 -> 22，兼容 >= 17 断言，丰富野外与图鉴生态！）
// =========================================================================
export const ARSENAL_ENEMY_TYPES = Object.freeze({
  burrow_scorpion: {
    id: 'burrow_scorpion', name: '掘地赤砂蝎', hp: 145, dmg: 22, speed: 94, cult: 38,
    behavior: 'burrow_ambush', biomeTag: '赤炎大漠 / 丹霞赤壁',
    skillSummary: '潜沙突袭：周期性钻入地下潜行逼近，破土跃出震击周围目标。',
    loot: [['leather', 2], ['copper_ore', 2], ['credits', 24]], color: '#d97706',
  },
  iron_halberdier: {
    id: 'iron_halberdier', name: '玄甲重戟卫', hp: 260, dmg: 28, speed: 68, def: 16, cult: 52,
    behavior: 'shield_wall', biomeTag: '峻岭矿谷 / 敌方关城',
    skillSummary: '正面铁壁：举盾推进减免 70% 正面轻弹伤害，需绕背、重锤或高爆破防。',
    loot: [['iron', 3], ['ammo', 4], ['credits', 34]], color: '#64748b',
  },
  flame_gunner: {
    id: 'flame_gunner', name: '黑火药铳匪', hp: 118, dmg: 24, speed: 88, cult: 36, ranged: true,
    behavior: 'skirmish_gunner', biomeTag: '幽冥古墟 / 荒野商道',
    skillSummary: '游射齐发：保持中距侧移风筝，交替发射破甲铅弹与燃烧火雷。',
    loot: [['ammo', 5], ['coal', 3], ['credits', 26]], color: '#ef4444',
  },
  frost_wraith: {
    id: 'frost_wraith', name: '太阴寒霜魅', hp: 165, dmg: 25, speed: 106, cult: 48, ranged: true,
    behavior: 'frost_kite', biomeTag: '北境冻原 / 太阴冰盖',
    skillSummary: '寒潮迟缓：发射冰锥令目标移速降低，受近身威胁时化雾侧闪。',
    loot: [['icelotus', 1], ['spirit_stone', 3], ['credits', 32]], color: '#38bdf8',
  },
  void_stalker: {
    id: 'void_stalker', name: '裂空噬影兽', hp: 290, dmg: 36, speed: 124, cult: 68,
    behavior: 'blink_ambush', biomeTag: '赤煞火山 / 深层秘境',
    skillSummary: '折跃猎杀：锁定远距目标瞬移绕后扑击，血量过半唤醒狂暴攻速。',
    loot: [['spirit_stone', 5], ['chip', 1], ['credits', 48]], color: '#a855f7',
  },
});

// =========================================================================
// 差异化武器开火与近战执行器（100% 真实物理弹道、散射、蓄力贯穿、链式闪电、黑洞引力、制导导弹！）
// =========================================================================
export function executeArsenalWeaponAttack(game, w, stats, worldX, worldY, angle, helpers) {
  if (!w?.pattern || !game?.player) return false;
  const p = game.player;
  const pat = w.pattern;
  const {
    targets, rollCrit, damageEnemy, moveEntity, pierceSiegeMult, affixSnap, wepMods,
    damageHostileBuildingNear, damageHostileBuildingsInRadius,
  } = helpers;

  const projSpdMult = wepMods?.projSpeedMult || 1.0;

  // 1) 青竹长枪：118px 修长直线穿刺 + 推距控场
  if (pat === 'spear_thrust') {
    game.audio?.play?.('sword');
    const len = w.range || 118;
    const ex = p.x + Math.cos(angle) * len;
    const ey = p.y + Math.sin(angle) * len;
    game.effects.push({ type: 'lightning', x1: p.x + Math.cos(angle) * 12, y1: p.y + Math.sin(angle) * 12, x2: ex, y2: ey, life: 0.16, color: '#a7f3d0' });
    game.spawnParticles?.(ex, ey, '#6ee7b7', 7);
    for (const en of targets) {
      const rx = en.x - p.x, ry = en.y - p.y;
      const proj = rx * Math.cos(angle) + ry * Math.sin(angle);
      const perp = Math.abs(rx * Math.sin(angle) - ry * Math.cos(angle));
      if (proj >= 4 && proj <= len + 12 && perp <= 24) {
        const cr = rollCrit();
        damageEnemy(game, en, Math.round(stats.dmg * cr.mult), cr.hitCrit ? '#f59e0b' : '#6ee7b7', p.x, p.y, { fromPlayer: true, isCrit: cr.hitCrit });
        en.kbVx = (en.kbVx || 0) + Math.cos(angle) * (en.isBoss ? 45 : 135);
        en.kbVy = (en.kbVy || 0) + Math.sin(angle) * (en.isBoss ? 45 : 135);
      }
    }
    return true;
  }

  // 2) 方天画戟：220° 大月牙破甲横扫
  if (pat === 'crescent_sweep') {
    game.audio?.play?.('dash');
    game.effects.push({ type: 'combo_slash', x: p.x, y: p.y, angle, range: w.range + 16, life: 0.24, maxLife: 0.24, color: '#fb923c' });
    for (const en of targets) {
      const d = Math.hypot(en.x - p.x, en.y - p.y);
      if (d <= w.range + 18) {
        let diff = Math.abs(Math.atan2(en.y - p.y, en.x - p.x) - angle);
        if (diff > Math.PI) diff = Math.PI * 2 - diff;
        if (diff <= 1.92 || d < 36) {
          const cr = rollCrit();
          en.shredTimer = Math.max(en.shredTimer || 0, 4.0);
          damageEnemy(game, en, Math.round(stats.dmg * cr.mult), '#fb923c', p.x, p.y, { fromPlayer: true, isCrit: cr.hitCrit, isHeavy: true });
        }
      }
    }
    return true;
  }

  // 3) 幽影双刺：高频突进双连斩 + 背刺必暴
  if (pat === 'twin_flurry') {
    game.audio?.play?.('sword');
    if (!p.seatedAtPalace) {
      moveEntity(game.getCurrentWorld(), p, Math.cos(angle) * 7, Math.sin(angle) * 7, stats.flying, false, false, !!p.swordFlight);
    }
    game.effects.push({ type: 'slash', x: p.x, y: p.y, angle: angle - 0.18, range: w.range, life: 0.12, color: '#c084fc' });
    game.effects.push({ type: 'slash', x: p.x, y: p.y, angle: angle + 0.18, range: w.range, life: 0.14, color: '#38f9d7' });
    for (const en of targets) {
      const d = Math.hypot(en.x - p.x, en.y - p.y);
      if (d <= w.range + 14) {
        const behind = Math.cos((en.facing || 0) - angle) > 0.15 || !en.aggro;
        const mult = behind ? 2.1 : 1.0;
        damageEnemy(game, en, Math.round(stats.dmg * mult), behind ? '#e879f9' : '#fde047', p.x, p.y, { fromPlayer: true, isCrit: behind });
      }
    }
    return true;
  }

  // 4) 裂岳重战锤 / 防暴重盾电锤：范围震地冲击波 + 群体眩晕
  if (pat === 'quake_slam' || pat === 'shield_bash') {
    const isHammer = pat === 'quake_slam';
    const cx = p.x + Math.cos(angle) * (isHammer ? 38 : 26);
    const cy = p.y + Math.sin(angle) * (isHammer ? 38 : 26);
    const rad = isHammer ? 92 : 68;
    game.audio?.play?.(isHammer ? 'cannon' : 'lightning');
    game.addScreenShake?.(isHammer ? 5.5 : 3.2);
    game.effects.push({ type: 'shockwave', x: cx, y: cy, radius: rad, life: 0.36, maxLife: 0.36, color: isHammer ? '#f59e0b' : '#38bdf8' });
    game.spawnParticles?.(cx, cy, isHammer ? '#d97706' : '#38bdf8', 16);
    for (const en of targets) {
      if (Math.hypot(en.x - cx, en.y - cy) <= rad) {
        const cr = rollCrit();
        damageEnemy(game, en, Math.round(stats.dmg * cr.mult), isHammer ? '#fbbf24' : '#7dd3fc', p.x, p.y, { fromPlayer: true, isHeavy: true, isCrit: cr.hitCrit });
        if (!en.isBoss) en.stunTimer = Math.max(en.stunTimer || 0, isHammer ? 1.15 : 0.85);
      }
    }
    if (game.activeLayer === 'siege') damageHostileBuildingsInRadius?.(game, cx, cy, rad, Math.round(stats.dmg * 2.2));
    return true;
  }

  // 5) 流星铁链锤：162px 远程横扫 + 钩拽拉回
  if (pat === 'whip_pull') {
    game.audio?.play?.('sword');
    const ex = p.x + Math.cos(angle) * w.range;
    const ey = p.y + Math.sin(angle) * w.range;
    game.effects.push({ type: 'lightning', x1: p.x, y1: p.y, x2: ex, y2: ey, life: 0.20, color: '#cbd5e1' });
    game.effects.push({ type: 'shockwave', x: ex, y: ey, radius: 44, life: 0.24, maxLife: 0.24, color: '#eab308' });
    for (const en of targets) {
      const rx = en.x - p.x, ry = en.y - p.y;
      const proj = rx * Math.cos(angle) + ry * Math.sin(angle);
      const perp = Math.abs(rx * Math.sin(angle) - ry * Math.cos(angle));
      if (proj > 12 && proj <= w.range + 16 && perp <= 36) {
        const cr = rollCrit();
        damageEnemy(game, en, Math.round(stats.dmg * cr.mult), '#fde047', p.x, p.y, { fromPlayer: true, isCrit: cr.hitCrit });
        if (!en.isBoss && proj > 48) {
          const pullAng = Math.atan2(p.y - en.y, p.x - en.x);
          en.kbVx = Math.cos(pullAng) * 260;
          en.kbVy = Math.sin(pullAng) * 260;
          en.stunTimer = Math.max(en.stunTimer || 0, 0.35);
        }
      }
    }
    return true;
  }

  // 6) 锥形火焰 / 高压喷火器：扇面烈焰焚烧群敌
  if (pat === 'flame_cone' || pat === 'flamethrower_stream') {
    game.audio?.play?.('fireball');
    const count = pat === 'flame_cone' ? 5 : 3;
    const spd = (pat === 'flame_cone' ? 340 : 410) * projSpdMult;
    for (let k = 0; k < count; k++) {
      const sp = ((k / Math.max(1, count - 1)) - 0.5) * (pat === 'flame_cone' ? 0.58 : 0.28) + (Math.random() - 0.5) * 0.08;
      const cr = rollCrit();
      game.projectiles.push({
        from: 'player', x: p.x, y: p.y,
        vx: Math.cos(angle + sp) * spd, vy: Math.sin(angle + sp) * spd,
        dmg: Math.round(stats.dmg * (pat === 'flame_cone' ? 0.55 : 1.0) * cr.mult),
        isCrit: cr.hitCrit, affixSnap, weaponId: w.id,
        pierce: 3, burn: 4.5, life: w.range / spd,
        color: k % 2 === 0 ? '#f97316' : '#facc15', kind: 'shell',
      });
    }
    game.spawnParticles?.(p.x + Math.cos(angle) * 22, p.y + Math.sin(angle) * 22, '#fb923c', 9);
    return true;
  }

  // 7) 雷鸣泵动霰弹枪：7 颗独立鹿弹扇面 + 猛烈击退
  if (pat === 'buckshot_pellet') {
    game.audio?.play?.('cannon');
    const spd = 620 * projSpdMult;
    for (let k = -3; k <= 3; k++) {
      const sp = k * 0.075 + (Math.random() - 0.5) * 0.03;
      const cr = rollCrit();
      game.projectiles.push({
        from: 'player', x: p.x, y: p.y,
        vx: Math.cos(angle + sp) * spd, vy: Math.sin(angle + sp) * spd,
        dmg: Math.round(stats.dmg * 0.42 * cr.mult),
        isCrit: cr.hitCrit, affixSnap, weaponId: w.id,
        knockback: 135, life: w.range / spd,
        color: '#fde047', kind: 'bullet',
      });
    }
    game.spawnParticles?.(p.x + Math.cos(angle) * 18, p.y + Math.sin(angle) * 18, '#fef08a', 10);
    return true;
  }

  // 8) 反器材狙击步枪 / 绝对零度急冻射线：瞬发激光/冰束连穿群敌
  if (pat === 'sniper_rail' || pat === 'cryo_beam') {
    const isCryo = pat === 'cryo_beam';
    const range = w.range || 480;
    const ex = p.x + Math.cos(angle) * range;
    const ey = p.y + Math.sin(angle) * range;
    game.audio?.play?.(isCryo ? 'magic' : 'cannon');
    if (!isCryo) {
      // 红外激光瞄准线 + 超音速穿甲轨迹
      game.effects.push({ type: 'lightning', x1: p.x, y1: p.y, x2: ex, y2: ey, life: 0.22, color: '#ef4444' });
      game.effects.push({ type: 'lightning', x1: p.x, y1: p.y, x2: ex, y2: ey, life: 0.14, color: '#fef08a' });
    } else {
      game.effects.push({ type: 'lightning', x1: p.x, y1: p.y, x2: ex, y2: ey, life: 0.24, color: '#38bdf8' });
      game.effects.push({ type: 'lightning', x1: p.x, y1: p.y, x2: ex, y2: ey, life: 0.15, color: '#e0f2fe' });
    }
    let hits = 0;
    for (const en of targets) {
      if (hits >= 5) break;
      const rx = en.x - p.x, ry = en.y - p.y;
      const proj = rx * Math.cos(angle) + ry * Math.sin(angle);
      const perp = Math.abs(rx * Math.sin(angle) - ry * Math.cos(angle));
      if (proj > 0 && proj <= range && perp <= (en.isBoss ? 34 : 22)) {
        const cr = rollCrit();
        const mult = cr.hitCrit ? (cr.mult + (isCryo ? 0 : 0.75)) : 1.0;
        damageEnemy(game, en, Math.round(stats.dmg * mult), isCryo ? '#7dd3fc' : '#fca5a5', p.x, p.y, { fromPlayer: true, isHeavy: true, isCrit: cr.hitCrit });
        if (isCryo) {
          en.frostSlowTimer = 3.6;
          if (!en.isBoss && Math.random() < 0.35) en.stunTimer = Math.max(en.stunTimer || 0, 0.9);
          game.spawnParticles?.(en.x, en.y, '#bae6fd', 6);
        }
        hits++;
      }
    }
    if (game.activeLayer === 'siege' && !isCryo) {
      const hitAnchors = new Set();
      for (let d = 28; d <= range; d += 28) {
        damageHostileBuildingNear?.(game, p.x + Math.cos(angle) * d, p.y + Math.sin(angle) * d, Math.round(stats.dmg * 2.2 * pierceSiegeMult), hitAnchors);
      }
    }
    return true;
  }

  // 9) 特斯拉链式雷暴炮：在最多 6 名相邻敌人之间真实跳跃传导闪电！
  if (pat === 'tesla_chain') {
    game.audio?.play?.('lightning');
    const maxFirstDist = w.range || 330;
    const aimX = p.x + Math.cos(angle) * Math.min(maxFirstDist, Math.max(80, Math.hypot(worldX - p.x, worldY - p.y)));
    const aimY = p.y + Math.sin(angle) * Math.min(maxFirstDist, Math.max(80, Math.hypot(worldX - p.x, worldY - p.y)));
    const visited = new Set();
    let curX = p.x, curY = p.y;
    let firstSearchX = aimX, firstSearchY = aimY;
    for (let hop = 0; hop < 6; hop++) {
      let best = null;
      let bestD = hop === 0 ? 150 : 175;
      for (const en of targets) {
        if (visited.has(en) || en.hp <= 0) continue;
        if (hop === 0 && Math.hypot(en.x - p.x, en.y - p.y) > maxFirstDist + 40) continue;
        const d = hop === 0 ? Math.hypot(en.x - firstSearchX, en.y - firstSearchY) : Math.hypot(en.x - curX, en.y - curY);
        if (d < bestD) { bestD = d; best = en; }
      }
      if (!best) {
        if (hop === 0) {
          game.effects.push({ type: 'lightning', x1: p.x, y1: p.y, x2: aimX, y2: aimY, life: 0.22, color: '#38bdf8' });
        }
        break;
      }
      visited.add(best);
      game.effects.push({ type: 'lightning', x1: curX, y1: curY, x2: best.x, y2: best.y, life: 0.26, color: hop === 0 ? '#67e8f9' : '#a855f7' });
      const cr = rollCrit();
      const falloff = Math.max(0.52, 1 - hop * 0.09);
      damageEnemy(game, best, Math.round(stats.dmg * falloff * cr.mult), '#67e8f9', curX, curY, { fromPlayer: true, isCrit: cr.hitCrit });
      curX = best.x;
      curY = best.y;
    }
    return true;
  }

  // 10) 九霄飞剑匣 / 天蜂微缩制导导弹巢：多发弧线自动索敌弹头！
  if (pat === 'homing_swords' || pat === 'homing_swarm') {
    const isMissile = pat === 'homing_swarm';
    const count = isMissile ? 6 : 4;
    const spd = (isMissile ? 390 : 450) * projSpdMult;
    game.audio?.play?.(isMissile ? 'cannon' : 'magic');
    for (let k = 0; k < count; k++) {
      const sp = ((k / (count - 1)) - 0.5) * 0.95;
      const cr = rollCrit();
      game.projectiles.push({
        from: 'player', x: p.x, y: p.y,
        vx: Math.cos(angle + sp) * spd, vy: Math.sin(angle + sp) * spd,
        dmg: Math.round(stats.dmg * (isMissile ? 0.52 : 0.62) * cr.mult),
        isCrit: cr.hitCrit, affixSnap, weaponId: w.id,
        splash: isMissile ? 36 : undefined,
        homingTurn: isMissile ? 7.5 : 9.2,
        homingSpeed: spd,
        ignoreTerrain: !isMissile,
        pierce: isMissile ? 0 : 1,
        life: (w.range * 1.25) / spd,
        color: isMissile ? '#fb923c' : '#38f9d7',
        kind: isMissile ? 'shell' : 'sword',
      });
    }
    return true;
  }

  // 11) 越墙臼炮 / 转轮榴弹 / 反坦克火箭筒 / 火龙出水 / 电浆脉冲 / 黑洞奇点 / 二向箔次元斩
  if (pat === 'lobbed_mortar' || pat === 'bouncing_grenade' || pat === 'he_rocket' || pat === 'rocket_salvo' || pat === 'plasma_orb' || pat === 'gravity_vortex' || pat === 'void_wave') {
    const count = pat === 'rocket_salvo' ? 5 : 1;
    const spd = (
      pat === 'gravity_vortex' ? 175
      : pat === 'lobbed_mortar' ? 360
      : pat === 'void_wave' ? 540
      : pat === 'he_rocket' ? 560
      : 480
    ) * projSpdMult;
    game.audio?.play?.(pat === 'void_wave' || pat === 'gravity_vortex' ? 'magic' : 'cannon');
    for (let k = 0; k < count; k++) {
      const sp = count > 1 ? (((k / (count - 1)) - 0.5) * 0.44 + (Math.random() - 0.5) * 0.08) : 0;
      const cr = rollCrit();
      game.projectiles.push({
        from: 'player', x: p.x, y: p.y,
        vx: Math.cos(angle + sp) * spd, vy: Math.sin(angle + sp) * spd,
        dmg: Math.round(stats.dmg * (count > 1 ? 0.55 : 1.0) * cr.mult),
        isCrit: cr.hitCrit, affixSnap, weaponId: w.id,
        splash: w.splash || (pat === 'void_wave' ? undefined : 44),
        siegeMult: (w.siegeMult || 1.8) * pierceSiegeMult,
        ignoreTerrain: pat === 'lobbed_mortar' || pat === 'void_wave' || pat === 'gravity_vortex',
        pierce: pat === 'void_wave' ? 8 : (pat === 'gravity_vortex' ? 12 : 0),
        vortexPull: pat === 'gravity_vortex' ? 145 : 0,
        burn: (pat === 'he_rocket' || pat === 'rocket_salvo') ? 3.5 : undefined,
        life: (w.range || 380) / spd,
        color: pat === 'gravity_vortex' ? '#a855f7' : pat === 'void_wave' ? '#e879f9' : pat === 'plasma_orb' ? '#38bdf8' : '#fb923c',
        kind: (pat === 'void_wave') ? 'sword' : 'shell',
      });
    }
    if (pat === 'he_rocket') game.spawnParticles?.(p.x - Math.cos(angle) * 14, p.y - Math.sin(angle) * 14, '#cbd5e1', 12);
    return true;
  }

  // 12) 神臂角弓 / 诸葛连弩 / 火绳重铳 / 双持燧发 / 预热加特林 / 冲锋枪 / 三点射步枪 / 火神机枪
  const isBow = pat === 'pierce_arrow' || pat === 'rapid_bolts';
  game.audio?.play?.(isBow ? 'sword' : 'gun');

  // 预热转速递增（手摇加特林 & 火神六管机枪）
  if (pat === 'spinup_stream' || pat === 'minigun_storm') {
    const now = Number(game.elapsed) || 0;
    p._spinStacks = (now - (p._lastSpinShotAt || 0) < 0.45) ? Math.min(10, (p._spinStacks || 0) + 1) : 1;
    p._lastSpinShotAt = now;
    const ramp = 1 + p._spinStacks * 0.11;
    p.atkCd = p.atkCd / ramp;
  }

  const volley = pat === 'rapid_bolts' ? 4
    : pat === 'three_round_rifle' ? 3
    : (pat === 'dual_pistol' || pat === 'minigun_storm') ? 2
    : 1;
  const spd = (pat === 'musket_slug' ? 680 : pat === 'pierce_arrow' ? 600 : 580) * projSpdMult;

  for (let k = 0; k < volley; k++) {
    const jitter = pat === 'smg_spray' || pat === 'minigun_storm' || pat === 'spinup_stream'
      ? (Math.random() - 0.5) * 0.13
      : (volley > 1 ? (k - (volley - 1) * 0.5) * 0.045 : 0);
    const latOff = (pat === 'dual_pistol' || pat === 'minigun_storm') ? ((k === 0 ? -1 : 1) * 6) : 0;
    const ox = p.x - Math.sin(angle) * latOff + Math.cos(angle) * (k * 5);
    const oy = p.y + Math.cos(angle) * latOff + Math.sin(angle) * (k * 5);
    const cr = rollCrit();
    game.projectiles.push({
      from: 'player', x: ox, y: oy,
      vx: Math.cos(angle + jitter) * spd, vy: Math.sin(angle + jitter) * spd,
      dmg: Math.round(stats.dmg * (volley >= 3 ? 0.48 : volley === 2 ? 0.68 : 1.0) * cr.mult),
      isCrit: cr.hitCrit, affixSnap, weaponId: w.id,
      siegeMult: pierceSiegeMult,
      pierce: pat === 'pierce_arrow' ? 3 : (pat === 'musket_slug' ? 1 : 0),
      knockback: pat === 'musket_slug' ? 155 : 0,
      ignoreShield: pat === 'musket_slug',
      life: (w.range || 320) / spd,
      color: isBow ? '#a7f3d0' : (pat === 'minigun_storm' ? '#38bdf8' : '#fde047'),
      kind: isBow ? 'sword' : 'bullet',
    });
  }
  if (pat === 'musket_slug') {
    game.spawnParticles?.(p.x + Math.cos(angle) * 20, p.y + Math.sin(angle) * 20, '#e2e8f0', 12);
  }
  return true;
}

// =========================================================================
// 飞行中特殊弹道物理（索敌制导转弯 + 引力黑洞吸附聚怪）
// =========================================================================
export function updateArsenalProjectilePhysics(game, pr, enemies, dt) {
  if (!pr || !(dt > 0)) return;
  // 1) 自动弧线索敌制导（九霄飞剑匣 & 微缩制导导弹）
  if (pr.homingTurn > 0 && Array.isArray(enemies) && enemies.length > 0) {
    let best = null;
    let bestD = 320;
    for (const en of enemies) {
      if (!en || en.hp <= 0 || en._burrowed) continue;
      const d = Math.hypot(en.x - pr.x, en.y - pr.y);
      if (d < bestD) { bestD = d; best = en; }
    }
    if (best) {
      const curAng = Math.atan2(pr.vy, pr.vx);
      const wantAng = Math.atan2(best.y - pr.y, best.x - pr.x);
      let diff = wantAng - curAng;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      const maxTurn = pr.homingTurn * dt;
      const nextAng = curAng + Math.max(-maxTurn, Math.min(maxTurn, diff));
      const spd = pr.homingSpeed || Math.hypot(pr.vx, pr.vy) || 420;
      pr.vx = Math.cos(nextAng) * spd;
      pr.vy = Math.sin(nextAng) * spd;
    }
  }
  // 2) 太虚引力奇点炮：飞行途中持续把周围 145px 敌人吸入黑洞中心！
  if (pr.vortexPull > 0 && Array.isArray(enemies)) {
    const r = pr.vortexPull;
    if (Math.random() < 0.4) {
      game.effects?.push?.({ type: 'shockwave', x: pr.x, y: pr.y, radius: r * 0.5, life: 0.16, maxLife: 0.16, color: '#a855f7' });
    }
    for (const en of enemies) {
      if (!en || en.hp <= 0 || en.isBoss) continue;
      const d = Math.hypot(pr.x - en.x, pr.y - en.y);
      if (d > 8 && d <= r) {
        const pull = (1 - d / r) * 240 * dt;
        en.x += ((pr.x - en.x) / d) * pull;
        en.y += ((pr.y - en.y) / d) * pull;
      }
    }
  }
}

// =========================================================================
// 战术怪物特殊技能行为（掘地潜袭 / 裂空折跃 / 巫祭护盾链 / 重盾铁壁 / 极寒迟缓）
// =========================================================================
export function updateTacticalEnemySpecials(game, en, target, dist, dt) {
  if (!en || en.hp <= 0 || !target || !(dt > 0)) return false;
  if (en.frostSlowTimer > 0) en.frostSlowTimer = Math.max(0, en.frostSlowTimer - dt);
  if ((en.stunTimer || 0) > 0) return false;

  const beh = en.behavior || '';

  // 1) 重盾铁壁（shield_sentinel / iron_halberdier）：面向目标推进时自动举盾！
  if (beh === 'shield_wall' || beh === 'shield_reflect') {
    en.facing = Math.atan2(target.y - en.y, target.x - en.x);
    en.shieldUp = dist > 26 && (en.stunTimer || 0) <= 0;
  }

  // 2) 掘地赤砂蝎（burrow_ambush）：中距离钻入地下 1.1s 潜行突进，脚下破土震击！
  if (beh === 'burrow_ambush') {
    en._burrowCd = Math.max(0, (en._burrowCd ?? 1.8) - dt);
    if (en._burrowed) {
      en._burrowTimer -= dt;
      const ang = Math.atan2(target.y - en.y, target.x - en.x);
      en.x += Math.cos(ang) * (en.speed * 1.85) * dt;
      en.y += Math.sin(ang) * (en.speed * 1.85) * dt;
      if (Math.random() < 0.45) game.spawnParticles?.(en.x, en.y + 8, '#b45309', 2);
      if (en._burrowTimer <= 0 || Math.hypot(target.x - en.x, target.y - en.y) <= 26) {
        en._burrowed = false;
        en._burrowCd = 5.5;
        game.effects?.push?.({ type: 'shockwave', x: en.x, y: en.y, radius: 56, life: 0.32, maxLife: 0.32, color: '#d97706' });
        game.spawnParticles?.(en.x, en.y, '#d97706', 12);
        game.spawnFloat?.(en.x, en.y - 22, '破沙突袭！', '#f59e0b');
      }
      return true;
    } else if (en._burrowCd <= 0 && dist >= 95 && dist <= 260) {
      en._burrowed = true;
      en._burrowTimer = 1.05;
      game.spawnParticles?.(en.x, en.y, '#92400e', 10);
      return true;
    }
  }

  // 3) 噬灵妖祭（qi_leech）：为周围 160px 内受伤友军连线回血并套紫灵护盾（诱导玩家优先切后排！）
  if (beh === 'qi_leech') {
    en._totemCd = Math.max(0, (en._totemCd ?? 2.0) - dt);
    if (en._totemCd <= 0) {
      const list = game.getCurrentEnemies?.() || [];
      const ally = list.find(a => a !== en && a.hp > 0 && a.hp < a.maxHp && Math.hypot(a.x - en.x, a.y - en.y) <= 170);
      if (ally) {
        en._totemCd = 3.8;
        ally.hp = Math.min(ally.maxHp, ally.hp + 28);
        game.effects?.push?.({ type: 'lightning', x1: en.x, y1: en.y - 8, x2: ally.x, y2: ally.y - 8, life: 0.32, color: '#c084fc' });
        game.spawnFloat?.(ally.x, ally.y - 20, '妖祭护佑 +28', '#c084fc');
      }
    }
  }

  // 4) 裂空噬影兽 / 太阴寒霜魅：中距离战术折跃侧闪！
  if (beh === 'blink_ambush' || beh === 'frost_kite') {
    en._blinkCd = Math.max(0, (en._blinkCd ?? 2.4) - dt);
    if (beh === 'blink_ambush' && en._blinkCd <= 0 && dist >= 110 && dist <= 250) {
      en._blinkCd = 5.2;
      const behindAng = Math.atan2(en.y - target.y, en.x - target.x) + (Math.random() < 0.5 ? 2.2 : -2.2);
      game.spawnParticles?.(en.x, en.y, '#a855f7', 10);
      en.x = target.x + Math.cos(behindAng) * 46;
      en.y = target.y + Math.sin(behindAng) * 46;
      game.spawnParticles?.(en.x, en.y, '#e879f9', 12);
      game.spawnFloat?.(en.x, en.y - 22, '裂空折跃！', '#e879f9');
    } else if (beh === 'frost_kite' && en._blinkCd <= 0 && dist < 68) {
      en._blinkCd = 4.6;
      const away = Math.atan2(en.y - target.y, en.x - target.x) + 0.5;
      game.spawnParticles?.(en.x, en.y, '#bae6fd', 10);
      en.x += Math.cos(away) * 86;
      en.y += Math.sin(away) * 86;
    }
  }
  return false;
}

// =========================================================================
// 24 把新武器 32×32 高清图标 + 5 类战术敌怪像素贴图注册器
// =========================================================================
export function registerArsenalSprites(bank) {
  if (!bank || typeof document === 'undefined') return;
  const mk = (w, h, fn) => {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d');
    ctx.imageSmoothingEnabled = false;
    fn(ctx);
    return c;
  };
  const px = (ctx, x, y, w, h, col) => { ctx.fillStyle = col; ctx.fillRect(Math.round(x), Math.round(y), Math.round(w), Math.round(h)); };

  for (const [id, def] of Object.entries(ARSENAL_WEAPONS)) {
    bank.items[id] = mk(32, 32, (ctx) => {
      const era = def.eraTag;
      if (era === '古武冷兵' || era === '修仙奇兵') {
        if (id.includes('bow') || id.includes('crossbow')) {
          // 弓弩造型
          for (let i = 0; i < 16; i++) {
            px(ctx, 8 + Math.floor(i * 0.6), 5 + i, 3, 2, '#92400e');
            px(ctx, 9, 6 + i, 1, 1, '#e2e8f0');
          }
          px(ctx, 8, 14, 17, 2, '#cbd5e1');
          px(ctx, 23, 13, 4, 4, '#38f9d7');
        } else if (id.includes('hammer')) {
          for (let i = 0; i < 18; i++) px(ctx, 6 + i, 24 - i, 2, 2, '#78350f');
          px(ctx, 16, 4, 12, 9, '#475569');
          px(ctx, 17, 5, 10, 4, '#94a3b8');
          px(ctx, 19, 7, 6, 2, '#f59e0b');
        } else if (id === 'sword_box_nine') {
          px(ctx, 9, 6, 14, 22, '#1e293b');
          px(ctx, 11, 8, 10, 18, '#0f766e');
          px(ctx, 13, 4, 2, 20, '#67e8f9');
          px(ctx, 17, 3, 2, 20, '#fef08a');
        } else {
          // 刀枪戟刺链斜对角寒芒刃口
          for (let i = 0; i < 18; i++) px(ctx, 5 + i, 25 - i, 2, 2, id.includes('bamboo') ? '#4d7c0f' : '#78350f');
          px(ctx, 21, 5, 6, 6, '#e2e8f0');
          px(ctx, 22, 4, 5, 3, '#ffffff');
          if (id === 'iron_halberd') px(ctx, 17, 7, 4, 8, '#fb923c');
          if (id === 'twin_daggers') {
            for (let i = 0; i < 12; i++) px(ctx, 8 + i, 18 - i, 2, 2, '#c084fc');
          }
        }
      } else if (era === '历史火药') {
        // 木托黄铜火铳/臼炮/火箭巢
        px(ctx, 4, 16, 10, 5, '#78350f');
        px(ctx, 10, 13, 17, 5, id.includes('gatling') || id.includes('mortar') ? '#b45309' : '#475569');
        px(ctx, 11, 13, 15, 2, '#fbbf24');
        if (id === 'hand_mortar' || id === 'fire_dragon_nest') {
          px(ctx, 14, 9, 12, 9, '#92400e');
          px(ctx, 24, 10, 3, 7, '#f97316');
        }
      } else if (era === '现代军火') {
        if (id === 'riot_shield_baton') {
          px(ctx, 6, 5, 15, 22, '#1e293b');
          px(ctx, 8, 7, 11, 18, '#334155');
          px(ctx, 9, 10, 9, 4, '#38bdf8');
          px(ctx, 22, 8, 4, 16, '#64748b');
          px(ctx, 22, 6, 4, 4, '#fde047');
        } else {
          // 现代枪械剪影：枪托 + 机匣 + 弹匣 + 导轨枪管
          px(ctx, 3, 15, 7, 5, '#1e293b');
          px(ctx, 9, 12, 14, 6, '#334155');
          px(ctx, 11, 12, 11, 2, '#94a3b8');
          px(ctx, 22, 13, 8, 3, id === 'rpg_launcher' ? '#15803d' : '#475569');
          px(ctx, 14, 18, 4, 6, '#0f172a');
          if (id === 'anti_materiel_sniper') px(ctx, 12, 9, 9, 3, '#ef4444');
          if (id === 'combat_flamethrower' || id === 'rpg_launcher') px(ctx, 25, 11, 5, 6, '#f97316');
        }
      } else {
        // 科幻高维神兵：流线钛白/暗紫壳体 + 发光能量核
        px(ctx, 4, 14, 22, 7, '#1e1b4b');
        px(ctx, 6, 12, 19, 6, '#312e81');
        const glow = id === 'cryo_emitter' ? '#38bdf8' : id === 'singularity_cannon' || id === 'void_dimension_blade' ? '#e879f9' : '#2dd4bf';
        px(ctx, 10, 14, 15, 3, glow);
        px(ctx, 23, 12, 5, 7, glow);
        px(ctx, 25, 14, 2, 3, '#ffffff');
      }
    });
  }

  // 5 类新增战术敌怪高清精灵
  for (const [eid, edef] of Object.entries(ARSENAL_ENEMY_TYPES)) {
    const spr = mk(40, 44, (ctx) => {
      if (eid === 'burrow_scorpion') {
        px(ctx, 8, 22, 24, 12, '#92400e');
        px(ctx, 10, 20, 20, 10, '#d97706');
        px(ctx, 4, 16, 7, 7, '#b45309');
        px(ctx, 29, 16, 7, 7, '#b45309');
        // 倒钩毒尾
        px(ctx, 24, 8, 5, 14, '#78350f');
        px(ctx, 18, 6, 8, 4, '#ef4444');
      } else if (eid === 'iron_halberdier') {
        px(ctx, 12, 12, 16, 24, '#334155');
        px(ctx, 14, 8, 12, 8, '#64748b');
        px(ctx, 16, 6, 8, 3, '#dc2626');
        // 巨型正面玄铁重盾 + 长戟
        px(ctx, 5, 14, 11, 22, '#1e293b');
        px(ctx, 6, 15, 9, 20, '#94a3b8');
        px(ctx, 9, 21, 3, 8, '#eab308');
        px(ctx, 30, 4, 3, 34, '#78350f');
        px(ctx, 29, 2, 5, 7, '#e2e8f0');
      } else if (eid === 'flame_gunner') {
        px(ctx, 13, 14, 14, 22, '#7f1d1d');
        px(ctx, 14, 7, 12, 8, '#eab308');
        px(ctx, 18, 19, 18, 5, '#334155');
        px(ctx, 33, 18, 5, 6, '#f97316');
      } else if (eid === 'frost_wraith') {
        px(ctx, 12, 10, 16, 26, '#0284c7');
        px(ctx, 14, 12, 12, 20, '#7dd3fc');
        px(ctx, 16, 14, 3, 3, '#ffffff');
        px(ctx, 22, 14, 3, 3, '#ffffff');
      } else {
        // void_stalker
        px(ctx, 10, 14, 20, 20, '#3b0764');
        px(ctx, 12, 12, 16, 16, '#7e22ce');
        px(ctx, 6, 8, 6, 14, '#c084fc');
        px(ctx, 28, 8, 6, 14, '#c084fc');
        px(ctx, 15, 16, 3, 3, '#fde047');
        px(ctx, 22, 16, 3, 3, '#fde047');
      }
    });
    bank.units[eid] = spr;
    if (bank.enemies) bank.enemies[eid] = spr;
  }
}

// 统一桥接 34 把四纪元武器的攻击招式与标准受击反馈至 CoreRegistry（支持未来/并行分支 combatAnim 模块扩展覆盖）
CoreRegistry.bindArsenalCombatAnims(ARSENAL_WEAPONS);
CoreRegistry.registerCombatAnim('hit:slash_spark', {
  kind: 'hit_fx',
  pattern: 'slash_spark',
  duration: 0.16,
  hitstop: 0.025,
  shake: 1.8,
  color: '#fde047',
  source: 'arsenalCatalog',
});
CoreRegistry.registerCombatAnim('hit:heavy_impact', {
  kind: 'hit_fx',
  pattern: 'heavy_impact',
  duration: 0.24,
  hitstop: 0.045,
  shake: 4.2,
  color: '#fb923c',
  source: 'arsenalCatalog',
});
CoreRegistry.registerCombatAnim('hit:plasma_burn', {
  kind: 'hit_fx',
  pattern: 'plasma_burn',
  duration: 0.22,
  hitstop: 0.02,
  shake: 2.4,
  color: '#38f9d7',
  source: 'arsenalCatalog',
});
