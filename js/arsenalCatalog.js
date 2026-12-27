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

import { registerEncounterArt } from './encounterArt.js';
import { registerArmoryArt } from './armoryArt.js';
import { FIELD_ARMS, executeFieldAttack } from './fieldArms.js';
import * as CoreRegistry from './coreRegistry.js';
import { withinStrike } from './duel.js';
import { fieldMove, makeFieldTell, holdFuse, cancelField, releaseField } from './duelField.js';
export { FIELD_TECHNIQUES } from './duelField.js';
import { SHOOTING_ARTS, sightedShot, opening, loadRound } from './duelArms.js';

export const ARSENAL_WEAPONS = Object.freeze({
  ...FIELD_ARMS,
  // ================= 第一纪：古武冷兵器与修仙奇兵 =================
  bamboo_spear: {
    id: 'bamboo_spear', name: '青竹破阵枪', icon: '枪', eraTag: '古武冷兵',
    type: 'melee', pattern: 'spear_thrust', dmg: 24, range: 118, cd: 0.34, qiCost: 0,
    traits: [], cost: { wood: 14, stone: 4 },
    desc: '直刺并推开敌人。保持三格距离，用枪尖多伤三成。金色裂盾亮时可截断冲锋。',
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
    desc: '小步突刺。绕背命中造成 2.1 倍伤害，金色裂盾亮时背刺可打断吐息。',
  },
  mountain_hammer: {
    id: 'mountain_hammer', name: '裂岳震天重锤', icon: '锤', eraTag: '古武冷兵',
    type: 'melee', pattern: 'quake_slam', dmg: 68, range: 82, cd: 0.68, qiCost: 0,
    traits: ['shatter_rock'], cost: { iron: 22, stone: 18 }, reqTech: 'metallurgy',
    desc: '震地眩晕周围敌人，也能碎岩。金色裂盾亮时，用落锤中心截断蓄力。',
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
    desc: SHOOTING_ARTS.horn_longbow.desc,
  },
  chukonu_crossbow: {
    id: 'chukonu_crossbow', name: '天工诸葛连弩', icon: '弩', eraTag: '古武冷兵',
    type: 'ranged', pattern: 'rapid_bolts', dmg: 19, range: 290, cd: 0.34, ammo: 0, noise: 8,
    traits: [], cost: { wood: 22, iron: 10, copper: 4 }, reqTech: 'metallurgy',
    desc: SHOOTING_ARTS.chukonu_crossbow.desc,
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
    desc: SHOOTING_ARTS.matchlock_musket.desc,
  },
  flintlock_duals: {
    id: 'flintlock_duals', name: '双持燧发短铳', icon: '双', eraTag: '历史火药',
    type: 'ranged', pattern: 'dual_pistol', dmg: 26, range: 270, cd: 0.24, ammo: 1, noise: 26,
    traits: [], cost: { iron: 12, copper: 6, wood: 6 }, reqTech: 'steam_runes',
    desc: SHOOTING_ARTS.flintlock_duals.desc,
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
    desc: SHOOTING_ARTS.hand_crank_gatling.desc,
  },

  // ================= 第三纪：现代军事热兵器 =================
  tactical_smg: {
    id: 'tactical_smg', name: '幽灵战术冲锋枪', icon: '冲', eraTag: '现代军火',
    type: 'ranged', pattern: 'smg_spray', dmg: 21, range: 265, cd: 0.085, ammo: 1, noise: 24,
    traits: [], cost: { iron: 14, scrap: 10, copper: 6 }, reqTech: 'electric_qi',
    desc: SHOOTING_ARTS.tactical_smg.desc,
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
    desc: SHOOTING_ARTS.assault_carbine.desc,
  },
  anti_materiel_sniper: {
    id: 'anti_materiel_sniper', name: '苍鹰反器材狙击步枪', icon: '狙', eraTag: '现代军火',
    type: 'ranged', pattern: 'sniper_rail', dmg: 145, range: 540, cd: 0.92, ammo: 2, noise: 48, siegeMult: 2.2,
    traits: [], cost: { iron: 24, copper: 12, chip: 4 }, reqTech: 'electric_qi',
    desc: SHOOTING_ARTS.anti_materiel_sniper.desc,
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
    desc: '【现代·跳弹】擦过岩壁或墙面可反弹一次，借墙追打掩体后的敌人。命中敌军、工事或引信耗尽时爆炸。',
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
    desc: SHOOTING_ARTS.rotary_minigun.desc,
  },
  riot_shield_baton: {
    id: 'riot_shield_baton', name: '镇暴重盾高压电锤', icon: '盾', eraTag: '现代军火',
    type: 'melee', pattern: 'shield_bash', dmg: 46, range: 72, cd: 0.34, defBonus: 22,
    traits: [], cost: { iron: 22, copper: 10, battery: 2 }, reqTech: 'electric_qi',
    desc: '持盾增加 22 护甲。金色裂盾亮时迎面盾击可截断冲锋、吐息和弹幕。',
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
function aimedShot(p, worldX, worldY, angle, range, speed, zone) {
  const d = Math.min(range, Math.max(32, Math.hypot(worldX - p.x, worldY - p.y)));
  const travel = d / speed;
  return {
    zone, landing: travel, travel, life: travel,
    targetX: p.x + Math.cos(angle) * d, targetY: p.y + Math.sin(angle) * d,
  };
}

export function executeArsenalWeaponAttack(game, w, stats, worldX, worldY, angle, helpers) {
  if (!w?.pattern || !game?.player) return false;
  const p = game.player;
  const pat = w.pattern;
  if (Object.hasOwn(FIELD_ARMS, w.id)) return executeFieldAttack(game, w, stats, worldX, worldY, angle, helpers);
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
        const tip = proj >= len * 0.72 && perp <= 16;
        damageEnemy(game,en,Math.round(stats.dmg * cr.mult * (tip ? 1.3 : 1)),cr.hitCrit ? '#f59e0b' : '#6ee7b7',p.x,p.y,{
          fromPlayer:true, isCrit:cr.hitCrit, pressure:tip ? 'spear' : null,
        });
        if (tip) game.spawnParticles?.(en.x,en.y,'#edffd5',5);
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
        const toEnemy = Math.atan2(en.y-p.y,en.x-p.x);
        if (d > 16 && Math.cos(angle-toEnemy) < 0.24) continue;
        const behind = d > 2 && Math.cos((en.facing || 0)-toEnemy) > 0.15;
        const mult = behind ? 2.1 : 1.0;
        damageEnemy(game, en, Math.round(stats.dmg * mult), behind ? '#e879f9' : '#fde047', p.x, p.y, {
          fromPlayer:true, isCrit:behind, pressure:behind ? 'backstab' : null,
        });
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
        const centered = Math.hypot(en.x-cx,en.y-cy) <= 44;
        const forward = Math.cos(Math.atan2(en.y-p.y,en.x-p.x)-angle) > 0.66;
        const pressure = isHammer ? (centered ? 'hammer' : null) : (forward ? 'guard' : null);
        damageEnemy(game,en,Math.round(stats.dmg * cr.mult),isHammer ? '#fbbf24' : '#7dd3fc',p.x,p.y,{
          fromPlayer:true, isHeavy:true, isCrit:cr.hitCrit, pressure,
        });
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
        dmg: Math.round((w.dmg + Math.max(0, stats.dmg - w.dmg) * 0.32) * cr.mult),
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
    const locked = isCryo ? null : sightedShot(game,w,worldX,worldY,helpers.visible);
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
    const along = en => (en.x - p.x) * Math.cos(angle) + (en.y - p.y) * Math.sin(angle);
    for (const en of targets.slice().sort((a, b) => along(a) - along(b))) {
      if (!(en.hp > 0) || en._burrowed) continue;
      if (!isCryo && hits >= 5) break;
      const rx = en.x - p.x, ry = en.y - p.y;
      const proj = rx * Math.cos(angle) + ry * Math.sin(angle);
      const perp = Math.abs(rx * Math.sin(angle) - ry * Math.cos(angle));
      if (proj > 0 && proj <= range && perp <= (en.isBoss ? 34 : 22)) {
        const cr = rollCrit();
        const critical=cr.hitCrit || locked===en;
        const mult=critical ? (cr.hitCrit?cr.mult:stats.critMult || 1.55)+(isCryo?0:.8) : 1;
        damageEnemy(game, en, Math.round(stats.dmg * mult), isCryo ? '#7dd3fc' : '#fca5a5', p.x, p.y, { fromPlayer: true, isHeavy: true, isCrit: critical });
        if (locked===en) game.spawnParticles?.(en.x,en.y,'#ffe697',7);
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
    // 按准星给导弹分配不同目标。飞剑先集火，只有目标死亡才重新索敌。
    const assigned = targets.filter(en => !en.speciesId && en.hp > 0 && !en._burrowed &&
      Math.hypot(p.x - en.x, p.y - en.y) <= w.range)
      .sort((a, b) => Math.hypot(a.x - worldX, a.y - worldY) - Math.hypot(b.x - worldX, b.y - worldY));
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
        lockTarget: assigned.length ? assigned[isMissile ? k % assigned.length : 0] : null,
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
    const area = pat === 'lobbed_mortar' || pat === 'gravity_vortex';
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
        pierce: pat === 'void_wave' ? 7 : 0,
        bouncesLeft: pat === 'bouncing_grenade' ? 1 : 0,
        shred: pat === 'plasma_orb' ? 2.2 : 0,
        vortexPull: pat === 'gravity_vortex' ? 145 : 0,
        burn: (pat === 'he_rocket' || pat === 'rocket_salvo') ? 3.5 : undefined,
        life: (w.range || 380) / spd,
        ...(area ? aimedShot(p, worldX, worldY, angle, w.range, spd, pat) : {}),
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
  const plan=opening(game,w,worldX,worldY,angle,helpers.visible);
  const volley = pat === 'rapid_bolts' ? 4
    : pat === 'three_round_rifle' ? 3
    : (pat === 'dual_pistol' || pat === 'minigun_storm') ? 2
    : 1;
  const spd = (pat === 'musket_slug' ? 680 : pat === 'pierce_arrow' ? 600 : 580) * projSpdMult * (plan.velocity || 1);

  for (let k = 0; k < volley; k++) {
    const jitter = pat === 'smg_spray' || pat === 'minigun_storm' || pat === 'spinup_stream'
      ? (Math.random() - 0.5) * 0.13 * (plan.scatter || 1)
      : (volley > 1 ? (k - (volley - 1) * 0.5) * 0.045 : 0);
    const latOff = (pat === 'dual_pistol' || pat === 'minigun_storm') ? ((k === 0 ? -1 : 1) * 6) : 0;
    const ox = p.x - Math.sin(angle) * latOff + Math.cos(angle) * (k * 5);
    const oy = p.y + Math.cos(angle) * latOff + Math.sin(angle) * (k * 5);
    const cr = rollCrit();
    game.projectiles.push({
      from: 'player', x: ox, y: oy,
      vx: Math.cos(angle + jitter) * spd, vy: Math.sin(angle + jitter) * spd,
      dmg: Math.round(stats.dmg * (volley >= 3 ? 0.48 : volley === 2 ? 0.68 : 1.0) * cr.mult * (plan.power || 1)),
      isCrit: cr.hitCrit, affixSnap, weaponId: w.id,
      siegeMult: pierceSiegeMult,
      pierce: pat === 'pierce_arrow' ? 2 : (pat === 'musket_slug' ? 1 : 0),
      delay: k * (pat === 'rapid_bolts' ? 0.071 : pat === 'three_round_rifle' ? 0.052 : 0),
      knockback: pat === 'musket_slug' ? 155 : 0,
      ignoreShield: pat === 'musket_slug',
      life: (w.range || 320) * (plan.range || 1) / spd,
      color: isBow ? '#a7f3d0' : (pat === 'minigun_storm' ? '#38bdf8' : '#fde047'),
      kind: isBow ? 'sword' : 'bullet',
    });
    loadRound(game,game.projectiles.at(-1),plan,k,worldX,worldY);
  }
  if (pat === 'musket_slug') {
    game.spawnParticles?.(p.x + Math.cos(angle) * 20, p.y + Math.sin(angle) * 20, '#e2e8f0', 12);
  }
  return true;
}

// =========================================================================
// 飞行中特殊弹道物理（索敌制导转弯 + 引力黑洞吸附聚怪）
// =========================================================================
export function updateArsenalProjectilePhysics(game, pr, enemies, dt, move = null) {
  if (!pr || !(dt > 0)) return;
  // 1) 自动弧线索敌制导（九霄飞剑匣 & 微缩制导导弹）
  if (pr.from === 'enemy') return;
  if (pr.homingTurn > 0 && Array.isArray(enemies) && enemies.length > 0) {
    let best = null;
    let bestD = 320;
    const lock = pr.lockTarget;
    if (lock && lock.hp > 0 && !lock._burrowed && !pr.enemyHits?.has(lock) && enemies.includes(lock)) best = lock;
    if (!best) for (const en of enemies) {
      if (!en || en.hp <= 0 || en._burrowed || pr.enemyHits?.has(en)) continue;
      const d = Math.hypot(en.x - pr.x, en.y - pr.y);
      if (d < bestD) { bestD = d; best = en; }
    }
    if (best) {
      pr.lockTarget = best;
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
      if (!en || en.hp <= 0 || en.isBoss || en._burrowed) continue;
      const d = Math.hypot(pr.x - en.x, pr.y - en.y);
      if (d > 8 && d <= r) {
        const pull = (1 - d / r) * 240 * dt;
        const dx = ((pr.x - en.x) / d) * pull, dy = ((pr.y - en.y) / d) * pull;
        if (move) move(en,dx,dy);
        else { en.x += dx; en.y += dy; }
      }
    }
  }
}

// =========================================================================
// 战术怪物特殊技能行为（掘地潜袭 / 裂空折跃 / 巫祭护盾链 / 重盾铁壁 / 极寒迟缓）
// =========================================================================
// 蓄势与命中共用同一几何数据。投出的区域固定在起手瞬间，眩晕、脱战、死亡都会撤销。
// 同招齐发只标一次名称，脚下实线和最后一拍的破招标识始终逐个展示。
const displayedMoves=new WeakMap();
function announceMove(game,en,move) {
  const now=Number(game.simElapsed ?? game.elapsed) || 0;
  let names=displayedMoves.get(game);
  if (!names || names.layer!==game.activeLayer || now<names.since) {
    names={layer:game.activeLayer,since:now,at:new Map(),count:0};
    displayedMoves.set(game,names);
  }
  if (now-names.since>.46) {names.count=0; names.since=now;}
  if ((names.count>=2 && !move.detonate) || now-(names.at.get(move) ?? -2)<1.15) return;
  names.at.set(move,now);
  names.count++;
  game.spawnFloat?.(en.x,en.y-24,move.label,move.bind?'#a7e5fa':'#f9bf87');
}

function beginTell(game, en, target, move) {
  const angle = Math.atan2(target.y-en.y,target.x-en.x);
  makeFieldTell(en,move,angle,Math.hypot(target.x-en.x,target.y-en.y),game.activeLayer || 'surface');
  announceMove(game,en,move);
}

// 汲灵的护盾和疗伤都要由这一击实际抽取的灵力支付，不能隔墙或从空灵池白取。
function siphon(game,en,move,line,visible) {
  const p=game.player;
  if (!(p?.qi>=1) || !(p.hp>0) || p.invuln>0 || p.downed ||
      !withinStrike(line,p) || !visible(p.x,p.y)) return;
  const taken=Math.min(move.siphon,Math.floor(p.qi));
  p.qi-=taken;
  game.spawnFloat?.(p.x,p.y-20,`-${taken} 灵力`,'#c084fc');
  const link=t=>game.effects?.push({ type:'lightning',x1:en.x,y1:en.y-8,x2:t.x,y2:t.y-8,life:0.32,color:'#c084fc' });
  link(p);
  if (!CoreRegistry.hasSimulationAuthority(game)) return;
  // 优先为伤势最重的两名同伙结契，不让敌人列表的先后顺序浪费救治。
  let first=null,second=null;
  for (const a of game.getCurrentEnemies?.() || []) {
    if (!a || a===en || !(a.hp>0) || !(a.maxHp>0) || a._burrowed || a.dropPodTimer>0 ||
        (a.x-en.x)**2+(a.y-en.y)**2>220**2 || !visible(a.x,a.y)) continue;
    if (!first || a.hp/a.maxHp<first.hp/first.maxHp) {
      second=first;
      first=a;
    } else if (!second || a.hp/a.maxHp<second.hp/second.maxHp) second=a;
  }
  for (const ally of [first,second]) {
    if (!ally) continue;
    const old=Math.max(ally.shieldHp||0,ally.enemyShield||0);
    ally.shieldHp=ally.enemyShield=Math.max(old,Math.min(90,old+3*taken));
    if (ally===first) ally.hp=Math.min(ally.maxHp,ally.hp+2*taken);
    link(ally);
    game.spawnParticles?.(ally.x,ally.y-6,'#c084fc',6);
  }
}

function resolveTell(game, en, move, tell, target, ctx) {
  releaseField(game,tell);
  const { angle, parts } = tell, cos=Math.cos(angle), sin=Math.sin(angle);
  const power=Math.max(1, Math.round(en.dmg*(move.dmg ?? 1)));
  ctx.strike?.(en,angle);
  const available = (x,y) => !ctx.sight || ctx.sight(en,x,y);
  if (move.detonate) {
    cancelField(en,move.cd);
    ctx.burst?.(en,parts[0]);
    return;
  }
  if (move.siphon) {
    siphon(game,en,move,parts[0],available);
  } else if (move.bolt) {
    game.projectiles.push({ from:'enemy',sourceEnemy:en,x:en.x,y:en.y,
      vx:cos*338,vy:sin*338,life:move.length/338,color:'#fed38a',dmg:power,kind:'bullet' });
  } else if (move.pellets) {
    for (let i=0;i<move.pellets;i++) {
      const a = angle + move.halfAngle * (2*i/(move.pellets-1)-1);
      game.projectiles.push({ from:'enemy', sourceEnemy:en, x:en.x,y:en.y,
        vx:Math.cos(a)*295,vy:Math.sin(a)*295, life:move.range/295, color:'#fca866', dmg:power, kind:'bullet' });
    }
  } else {
    if (move.leap && available(parts[0].x,parts[0].y)) {
      ctx.move?.(en, parts[0].x-en.x, parts[0].y-en.y);
    }
    const victims = move.single ? [target] : ctx.victims?.(target) || [target];
    for (const t of victims) {
      if (!t || t.hp <= 0 || !parts.some(part=>withinStrike(part,t)) || !available(t.x,t.y)) continue;
      const before=t.hp;
      ctx.hit?.(t,power,en);
      if (before <= t.hp) continue;
      if (move.bind && t===game.player) CoreRegistry.applyEntityBuff(game,t,'field_snare',{ duration:move.bind });
      if (move.drain && t===game.player) t.qi = Math.max(0, (t.qi||0) - move.drain);
    }
    const distance=move.dash || -(move.retreat || 0);
    if (distance) ctx.move?.(en,cos*distance,sin*distance);
  }
  for (const part of parts) {
    const color = move.bind ? '#9adbf1' : (move.leap || move.fork || move.siphon) ? '#d599ff' : '#e79257';
    if (move.shape === 'circle') game.effects?.push({ type:'shockwave',x:part.x,y:part.y,radius:part.radius,
      life:0.28,maxLife:0.28,color });
    if (move.shape === 'rail' && !move.bolt) game.effects?.push({type:'lightning',x1:part.x,y1:part.y,
      x2:part.x+Math.cos(part.angle)*move.length,y2:part.y+Math.sin(part.angle)*move.length,life:0.18,color});
    if (move.shape === 'cone' && !move.pellets) game.effects?.push({type:'combo_slash',x:part.x,y:part.y,
      angle,range:move.range,life:0.28,maxLife:0.28,color});
    game.spawnParticles?.(part.x,part.y,color,9);
  }
  en._tell = null;
  en._techCooldown = move.cd;
  en._recovery = move.recovery ?? (move.burrow || move.self ? 0.92 : 0.48);
  en.atkCd = Math.max(en.atkCd || 0, en._recovery+0.35);
  en._burrowed = false;
}

export function updateTacticalEnemySpecials(game, en, target, dist, dt, ctx = {}) {
  if (!en || en.hp <= 0 || !target || !(dt > 0) || (en.stunTimer || 0)>0) return false;
  const beh = en.behavior || '';
  if (!CoreRegistry.hasSimulationAuthority(game)) return false;
  const move = fieldMove(en);
  if (move && !en._slamTelegraph && !en.feared && !en.fearedByRealm && !(en.aweFearTimer>0) && !ctx.protected) {
    if (en._tell) {
      en._tell.timer -= dt;
      if (move.detonate) holdFuse(en,Math.max(0,en._tell.timer));
      if (en._tell.timer <= 1e-7) resolveTell(game,en,move,en._tell,target,ctx);
      return true;
    }
    if (en._recovery > 0) {
      en._recovery = Math.max(0,en._recovery-dt-1e-9);
      en.vx = en.vy = 0;
      return true;
    }
    if (en._burrowed) {
      const ang = Math.atan2(target.y-en.y,target.x-en.x);
      const step = Math.min(dist, (en.speed || 70)*1.85*dt);
      ctx.move?.(en,Math.cos(ang)*step,Math.sin(ang)*step);
      en._burrowTimer -= dt;
      game.spawnParticles?.(en.x,en.y+6,'#b7803d',1);
      if (en._burrowTimer <= 0 || Math.hypot(target.x-en.x,target.y-en.y) <= 26) {
        beginTell(game,en,target,move);
      }
      return true;
    }
    en._techCooldown = Math.max(0,(en._techCooldown ?? move.ready ?? (move.burrow ? en._burrowCd ?? 0.44 : 0.68))-dt-1e-9);
    const priming = move.detonate && en.hp < en.maxHp*0.25;
    if (en._techCooldown <= 0 && (priming || (dist >= (move.min || 0) && dist <= (move.reach || move.length || move.range)
      && (!ctx.sight || ctx.sight(en,target.x,target.y))))) {
      if (move.burrow) {
        en._burrowed=true;
        en._burrowTimer=1.05;
        game.spawnParticles?.(en.x,en.y,'#b7803d',9);
      } else beginTell(game,en,target,move);
      return true;
    }
  }
  if (beh === 'shield_wall') {
    en.facing = Math.atan2(target.y-en.y,target.x-en.x);
    en.shieldUp = dist > 26;
  }

  return false;
}

CoreRegistry.registerBuff('field_snare', {
  name:'束足', category:'debuff', defaultDuration:1.6, maxStacks:1,
  modifiers:{ speedMult:0.62 }, source:'arsenalCatalog',
});

export function registerArsenalSprites(bank) {
  if (!bank || typeof document === 'undefined') return;
  registerArmoryArt(bank);
  registerEncounterArt(bank);
}

// 统一桥接百兵图谱的攻击招式与标准受击反馈至 CoreRegistry（支持未来/并行分支 combatAnim 模块扩展覆盖）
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
