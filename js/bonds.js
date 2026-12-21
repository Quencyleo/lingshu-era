// 《灵枢纪元》· 月下同契 —— 四大核心伙伴羁绊终章与誓约演出引擎
// 独立叙事与仪式演出模块：支持苏清秋【月下城头剑舞 · 与君点灯】、林霜【旧世天工星火】、
// 云渺【千年灵桃月下誓约】、沈万山【九州商盟金兰大典】，持久化写入 game.stats.bonds，
// 严格幂等绝不重复发奖，联动 renderer.js (game._bondCeremonyFx)、strategy.js (血月救场)、
// spacebattle.js (三阶归宗伙伴星舰支援) 与 achievements.js (ACH_BOND_OATH)。

import { openNpcDialogue, launchFestivalLanterns } from './portraits.js';
import * as Kinship from './kinship.js';

const BOND_KEYS = ['su_qingqiu', 'lin_shuang', 'taixu_fairy', 'shen_wanshan'];

const KEY_ALIASES = {
  su_qingqiu: 'su_qingqiu', su: 'su_qingqiu', qingqiu: 'su_qingqiu', '苏清秋': 'su_qingqiu',
  lin_shuang: 'lin_shuang', lin: 'lin_shuang', linshuang: 'lin_shuang', '林霜': 'lin_shuang',
  taixu_fairy: 'taixu_fairy', fairy: 'taixu_fairy', yunmiao: 'taixu_fairy', '云渺': 'taixu_fairy', '太虚仙子': 'taixu_fairy', '太虚仙子·云渺': 'taixu_fairy',
  shen_wanshan: 'shen_wanshan', shen: 'shen_wanshan', merchant: 'shen_wanshan', '沈万山': 'shen_wanshan', '青云游商·沈万山': 'shen_wanshan',
};

let _fxClearTimer = null;

/** 将伙伴 key、中文姓名或门人对象统一解析为标准羁绊 key。 */
export function resolveBondKey(npcOrKey) {
  if (!npcOrKey) return null;
  if (typeof npcOrKey === 'string') {
    const k = npcOrKey.trim();
    if (Object.hasOwn(KEY_ALIASES, k)) return KEY_ALIASES[k];
    for (const [alias, target] of Object.entries(KEY_ALIASES)) {
      if (alias.length >= 2 && k.includes(alias)) return target;
    }
    return null;
  }
  if (typeof npcOrKey === 'object') {
    if (typeof npcOrKey.companionKey === 'string' && Object.hasOwn(KEY_ALIASES, npcOrKey.companionKey)) {
      return KEY_ALIASES[npcOrKey.companionKey];
    }
    if (typeof npcOrKey.portraitKey === 'string' && Object.hasOwn(KEY_ALIASES, npcOrKey.portraitKey)) {
      return KEY_ALIASES[npcOrKey.portraitKey];
    }
    if (typeof npcOrKey.name === 'string') return resolveBondKey(npcOrKey.name);
  }
  return null;
}

function ensureBondRoot(game) {
  if (!game.stats || typeof game.stats !== 'object') game.stats = {};
  if (!game.stats.bonds || typeof game.stats.bonds !== 'object') game.stats.bonds = {};
  return game.stats.bonds;
}

function findCompanionDisciple(game, key) {
  const def = BOND_CLIMAXES[key];
  if (!def || def.kind !== 'disciple') return null;
  return (game?.disciples || []).find(d => d && (d.hp === undefined || d.hp > 0) && def.names.includes(d.name)) || null;
}

function getCompanionAffinitySafe(game, key, discipleObj = null) {
  const def = BOND_CLIMAXES[key];
  if (!def || !game) return 0;
  const bonds = game.stats?.bonds;
  const storedNpc = (bonds?.affinity && typeof bonds.affinity === 'object' && Object.hasOwn(bonds.affinity, key))
    ? Number(bonds.affinity[key]) : NaN;
  if (def.kind === 'disciple') {
    const d = (discipleObj && typeof discipleObj === 'object') ? discipleObj : findCompanionDisciple(game, key);
    const dAff = d && typeof d.affinity === 'number' ? d.affinity : NaN;
    const best = Math.max(Number.isFinite(dAff) ? dAff : -1, Number.isFinite(storedNpc) ? storedNpc : -1);
    return best >= 0 ? Math.min(100, Math.round(best)) : 0;
  }
  return Number.isFinite(storedNpc) ? Math.min(100, Math.round(storedNpc)) : (def.baseAffinity || 0);
}

function getOwnedCityCount(game) {
  return (game?.settlements || []).filter(s => s && s.faction === 'player').length;
}

function safeAddItem(game, id, qty) {
  if (!game || !qty) return;
  if (typeof game.addItem === 'function') {
    try { game.addItem(id, qty); return; } catch (_) { /* 回退直写 */ }
  }
  if (!game.inv) game.inv = {};
  game.inv[id] = (game.inv[id] || 0) + qty;
}

function getSectContext(game) {
  const disciples = (game?.disciples || []).filter(d => d && (d.hp === undefined || d.hp > 0));
  return {
    sect: game?.sectName || '太初本宗',
    playerName: game?.player?.name || '林玄机',
    day: Math.max(1, Math.floor(game?.day || 1)),
    year: Math.max(1, Math.floor(game?.year || 1)),
    discipleCount: Math.max(1, disciples.length),
    ownedCities: Math.max(1, getOwnedCityCount(game)),
    cropsHarvested: Math.max(0, Math.floor(game?.stats?.cropsHarvested || 0)),
  };
}

function cheerDisciples(game, lines, grantMood = true) {
  if (!Array.isArray(game?.disciples) || !lines?.length) return;
  let idx = 0;
  for (const d of game.disciples) {
    if (!d || (d.hp !== undefined && d.hp <= 0)) continue;
    if (grantMood) d.mood = Math.min(100, (d.mood ?? 80) + 12);
    d.bubble = { text: lines[idx % lines.length], timer: 6.5 };
    idx++;
  }
}

function matchExistingOath(def, existing) {
  if (!existing) return def.oaths[0];
  if (existing.variant) {
    const byVar = def.oaths.find(o => o.variant === existing.variant);
    if (byVar) return byVar;
  }
  if (existing.title) {
    const byTitle = def.oaths.find(o => o.oathTitle === existing.title);
    if (byTitle) return byTitle;
  }
  if (existing.oathLabel) {
    const byLabel = def.oaths.find(o => o.oathLabel === existing.oathLabel);
    if (byLabel) return byLabel;
  }
  if (existing.oath) {
    const byOath = def.oaths.find(o => o.oath === existing.oath);
    if (byOath) return byOath;
  }
  return def.oaths[0];
}

function setCeremonyFx(game, def, stage, extra = {}) {
  if (!game) return;
  if (_fxClearTimer) { clearTimeout(_fxClearTimer); _fxClearTimer = null; }
  const prev = game._bondCeremonyFx && typeof game._bondCeremonyFx === 'object' ? game._bondCeremonyFx : {};
  game._bondCeremonyFx = {
    active: true,
    npcKey: def.key,
    ceremonyName: def.ceremonyName,
    stage,
    color: def.themeColors[0],
    colors: def.themeColors,
    lanternLit: Boolean(extra.lanternLit ?? prev.lanternLit ?? false),
    intensity: extra.intensity ?? 1.0,
    startedAt: prev.startedAt || Date.now(),
    life: extra.life ?? 24,
    maxLife: extra.life ?? 24,
    ...extra,
  };
}

/** 立即停止或清理城头剑舞/羁绊终章演出特效。 */
export function stopBondCeremonyFx(game, delayMs = 0) {
  if (_fxClearTimer) { clearTimeout(_fxClearTimer); _fxClearTimer = null; }
  if (!game) return;
  if (delayMs > 0) {
    _fxClearTimer = setTimeout(() => {
      _fxClearTimer = null;
      if (game._bondCeremonyFx) game._bondCeremonyFx = null;
    }, delayMs);
  } else {
    game._bondCeremonyFx = null;
  }
}

function burstCeremonyParticles(game, colors, count = 24) {
  if (!game) return;
  const px = game.player?.x ?? 704;
  const py = game.player?.y ?? 704;
  for (let i = 0; i < colors.length; i++) {
    try {
      game.spawnParticles?.(
        px + (Math.random() - 0.5) * 140,
        py - 20 + (Math.random() - 0.5) * 90,
        colors[i],
        Math.max(5, Math.round(count / colors.length)),
        { flutter: true, vyBias: -45, speed: 1.25, size: 3 }
      );
    } catch (_) { /* 静默 */ }
  }
}

// ───────────────────────── 四大核心伙伴羁绊终章设定 ─────────────────────────
export const BOND_CLIMAXES = {
  su_qingqiu: {
    key: 'su_qingqiu',
    name: '苏清秋',
    title: '首席剑修',
    portraitKey: 'su_qingqiu',
    sealText: '清秋',
    kind: 'disciple',
    names: ['苏清秋'],
    baseAffinity: 20,
    ceremonyName: '月下城头剑舞 · 与君点灯',
    tagline: '秋水映明月，一剑舞城头，亲手共点山门长明灯。',
    requirementText: '苏清秋好感 ≥ 90，且统御至少 3 座九州城池',
    themeColors: ['#ff9ec7', '#6ef7e8', '#ffd97d', '#e2d4ff'],
    oathBuffSummary: '近战/飞剑伤害 +20% · 暴击 +8% · 承伤 -8% · 血月/万界终战专属救场剑舞',
    spaceCallout: '「秋水剑舰切入星海！掌门，城头之约未忘——这一剑，替你斩碎星主！」',
    bloodMoonCallout: '「东侧缺口交给我！同心合剑已成，谁也别想熄灭太初山门的灯！」',
    checkMilestone(game) {
      const claimed = game?.stats?.bonds?.claimed;
      if (claimed && Object.hasOwn(claimed, 'su_t3') && claimed.su_t3) return true;
      return getOwnedCityCount(game) >= 3;
    },
    rewards: {
      items: { scroll_star_domain: 1, sky_lantern: 5, spirit_wine: 2 },
      cult: 180,
      daoPoints: 1,
      discipleDmg: 18,
      discipleHp: 60,
      rewardText: '诛仙破界剑域卷轴×1、祈福孔明灯×5、青云百花灵酿×2、修为+180、道果点+1、苏清秋攻击+18/气血+60',
    },
    oaths: [
      {
        oath: 'romance',
        variant: 'romance',
        label: '💍 结为道侣·生死相托',
        style: 'rose',
        oathLabel: '月下道侣',
        oathTitle: '月下道侣·苏清秋',
        hint: '与苏清秋结为道侣，近战与剑气伤害 +20%、暴击 +8%、血月与万界终战触发同心合剑',
        epilogue: (c) => [
          `清秋闻言微微一怔，随即眼眶泛红，轻轻握住你沾着灯油余温的手，将额头抵在你的肩头。`,
          `「……好。从今往后，不再只是掌门与首席剑修。${c.playerName}，城头长明灯为证，漫天桃花为媒——此生此剑，生死相托，共赴星海万载。」`,
        ],
      },
      {
        oath: 'sworn',
        variant: 'sworn',
        label: '⚔️ 结为生死至交·共守山河',
        style: 'gold',
        oathLabel: '生死至交',
        oathTitle: '生死至交·苏清秋',
        hint: '与苏清秋结为生死至交，近战与剑气伤害 +18%、受击减伤 +10%、血月与万界终战并肩死守',
        epilogue: (c) => [
          `清秋朗声一笑，反手举起「秋水」与你掌中灵兵轻叩三声，清越剑鸣震落城头夜露。`,
          `「一言为定！${c.playerName}，你护天下灯火，我护你身后寸土。纵使血月压境、诸天倾覆，${c.sect}的城头永远并肩站着我们二人！」`,
        ],
      },
    ],
  },

  lin_shuang: {
    key: 'lin_shuang',
    name: '林霜',
    title: '旧世机甲匠师',
    portraitKey: 'lin_shuang',
    sealText: '天工',
    kind: 'disciple',
    names: ['林霜'],
    baseAffinity: 10,
    ceremonyName: '旧世天工星火 · 双核共鸣誓约',
    tagline: '重启 G7 牵引核心，让旧世钢铁与新世灵火共鸣成桥。',
    requirementText: '林霜好感 ≥ 90，且已研习【灵能微电子学】/【机械山海工程】或驯服机甲麒麟',
    themeColors: ['#5ff4ff', '#ffd166', '#8ef5c8', '#a8b8ff'],
    oathBuffSummary: '天工产线效率 +15% · 远程枪炮伤害 +15% · 血月/万界终战机甲超频支援',
    spaceCallout: '「天工旗舰校准完毕！掌门，机甲麒麟全功率超频——旧世星火为你开路！」',
    bloodMoonCallout: '「全宗防御炮塔超频过载！掌门放心冲，天工电网替你守住每一寸山门！」',
    checkMilestone(game) {
      const claimed = game?.stats?.bonds?.claimed;
      if (claimed && Object.hasOwn(claimed, 'lin_t3') && claimed.lin_t3) return true;
      const techs = game?.unlockedTechs || [];
      if (techs.includes('mecha_beasts') || techs.includes('electric_qi')) return true;
      return (game?.beasts || []).some(b => b && b.tamed && b.speciesId === 'mecha_qilin');
    },
    rewards: {
      items: { mech_core: 2, chip: 8, battery: 6, sky_lantern: 4 },
      science: 180,
      cult: 150,
      discipleDmg: 14,
      discipleHp: 50,
      rewardText: '天工机甲核×2、符篆芯片×8、聚灵电池×6、科研+180、修为+150、林霜攻击+14/气血+50',
    },
    oaths: [
      {
        oath: 'romance',
        variant: 'romance',
        label: '💍 结为道侣·并驾星海',
        style: 'rose',
        oathLabel: '星海道侣',
        oathTitle: '星海道侣·林霜',
        hint: '与林霜结为道侣，产线速度 +15%、远程伤害 +15%、万界终战双核护盾充能',
        epilogue: (c) => [
          `林霜耳尖瞬间红透，手忙脚乱把青铜护目镜往额上一推，却还是大大方方伸手勾住你的小指。`,
          `「说好了不许反悔啊，${c.playerName}！机甲麒麟双人驾驶舱的安全带，我早就按你的尺寸调好了——以后不管修仙还是造星舰，咱们都搭伙一辈子！」`,
        ],
      },
      {
        oath: 'sworn',
        variant: 'sworn',
        label: '⚙️ 结为生死至交·共铸新世',
        style: 'gold',
        oathLabel: '天工至交',
        oathTitle: '天工至交·林霜',
        hint: '与林霜结为天工挚友，产线速度 +18%、远程伤害 +12%、血月与万界终战全自动火力支援',
        epilogue: (c) => [
          `林霜笑着与你重重击掌，蓝金色电弧在两人掌间绽成一朵灿烂的星火。`,
          `「旧世没能开到终点的那班列车，现在由我们亲手修到星海彼岸！${c.sect}的灯火和齿轮，永远不会停转！」`,
        ],
      },
    ],
  },

  taixu_fairy: {
    key: 'taixu_fairy',
    name: '云渺',
    title: '太虚仙子',
    portraitKey: 'taixu_fairy',
    sealText: '太虚',
    kind: 'npc',
    names: ['云渺', '太虚仙子', '太虚仙子·云渺'],
    baseAffinity: 12,
    ceremonyName: '千年灵桃古树 · 月下星河誓约',
    tagline: '一千三百年孤守终迎归人，千年灵桃树下共系同心青丝。',
    requirementText: '云渺好感 ≥ 90，且破界至星球尺度或掌门境界 ≥ 金丹（境界 ≥ 4）',
    themeColors: ['#e0b8ff', '#ff9ec7', '#fff2c0', '#8ef5e8'],
    oathBuffSummary: '修为获取 +20% · 灵气恢复 +20% · 灵田生长 +15% · 血月/万界终战星辉庇佑',
    spaceCallout: '「太虚星莲绽放！一千三百年所守之光，今夜尽数借予掌门！」',
    bloodMoonCallout: '「太虚净世桃露降临！血月魔障休想沾染太初山门半分灵气！」',
    checkMilestone(game) {
      const claimed = game?.stats?.bonds?.claimed;
      if (claimed && Object.hasOwn(claimed, 'yun_t3') && claimed.yun_t3) return true;
      return (game?.cosmos?.maxScale || 0) >= 1 || (game?.player?.realm || 0) >= 4;
    },
    rewards: {
      items: { scroll_meteor: 1, pill_foundation: 2, sky_lantern: 5 },
      cult: 220,
      daoPoints: 2,
      rewardText: '天外陨星大阵卷轴×1、筑基灵丹×2、孔明灯×5、修为+220、道果点+2',
    },
    oaths: [
      {
        oath: 'romance',
        variant: 'romance',
        label: '💍 结为仙侣·万载同归',
        style: 'rose',
        oathLabel: '太虚仙侣',
        oathTitle: '太虚仙侣·云渺',
        hint: '与云渺结为仙侣，修为获取 +20%、灵气回复 +20%、灵田生长 +15%',
        epilogue: (c) => [
          `千年灵桃古树无风自动，漫天银白星尘与粉桃落英如雨纷飞，云渺紫水晶般的双眸盈满温柔笑意。`,
          `「一千三百年孤守，原来只为等这一句。${c.playerName}，往后你若再踏诸天星海，云渺不再独自留在树下守望——无论哪一重宇宙，我都随你同去同归。」`,
        ],
      },
      {
        oath: 'sworn',
        variant: 'sworn',
        label: '🌙 结为生死知己·共守人间春',
        style: 'primary',
        oathLabel: '太虚知己',
        oathTitle: '太虚知己·云渺',
        hint: '与云渺结为太虚知己，修为获取 +20%、灵田生长 +20%、灵气回复 +15%',
        epilogue: (c) => [
          `云渺轻袖一拂，一缕太虚星辉化作青丝结印落入你眉心，清凉温润如初春灵露。`,
          `「你去诸天摘星，我守九州长春。只要${c.sect}还有人肯在残火旁种下一粒稻种，这人间便永远有春天。」`,
        ],
      },
    ],
  },

  shen_wanshan: {
    key: 'shen_wanshan',
    name: '沈万山',
    title: '青云商会大掌柜',
    portraitKey: 'shen_wanshan',
    sealText: '万山',
    kind: 'npc',
    names: ['沈万山', '青云游商·沈万山'],
    baseAffinity: 15,
    ceremonyName: '九州商盟金兰大典 · 诸天同舟',
    tagline: '收起三代紫檀算盘，满饮百花灵酿，一诺千金直通星海。',
    requirementText: '沈万山好感 ≥ 90，且库存 ≥ 1500 灵石币或灵市累计交易 ≥ 25 笔',
    themeColors: ['#ffd166', '#ff6b4a', '#56f0b8', '#ffeaa7'],
    oathBuffSummary: '灵市售价 +15% · 购货九折 · 每日商盟分红 +120 币 · 血月/万界终战金甲补给支援',
    spaceCallout: '「青云星际武装商船队全速驰援！老沈砸锅卖铁也要保掌门旗开得胜！」',
    bloodMoonCallout: '「青云商盟紧急军资空投抵达！弟兄们，丹药弹药管够，守住山门！」',
    checkMilestone(game) {
      const claimed = game?.stats?.bonds?.claimed;
      if (claimed && Object.hasOwn(claimed, 'shen_t3') && claimed.shen_t3) return true;
      return (game?.inv?.credits || 0) >= 1500 || (game?.stats?.marketTrades || 0) >= 25;
    },
    rewards: {
      items: { credits: 1200, spirit_wine: 4, mech_core: 1, sky_lantern: 5 },
      cult: 140,
      rewardText: '灵石币+1200、青云百花灵酿×4、天工机甲核×1、祈福孔明灯×5、修为+140',
    },
    oaths: [
      {
        oath: 'sworn',
        variant: 'brotherhood',
        label: '🥂 义结金兰·生死兄弟',
        style: 'gold',
        oathLabel: '九州金兰',
        oathTitle: '九州金兰·沈万山',
        hint: '与沈万山义结金兰，灵市售价 +15%、购货九折、每日分红 +120 灵石币',
        epilogue: (c) => [
          `沈万山仰头一饮而尽，将翡翠玉碗往青石阶上畅快一摔，笑得眼角全是褶子却红了眼眶。`,
          `「好！从今往后不问盈亏、不计得失！${c.playerName}老弟，当年在山门外收你那筐新米，是老沈这辈子做得最赚的一笔大买卖——往后诸天万里，咱们兄弟同舟！」`,
        ],
      },
      {
        oath: 'sworn',
        variant: 'grand_alliance',
        label: '🪙 共立诸天同舟誓·青云永契',
        style: 'primary',
        oathLabel: '诸天同舟',
        oathTitle: '诸天同舟·沈万山',
        hint: '缔结青云同舟永契，灵市售价 +18%、购货九折、每日商盟红利 +150 灵石币',
        epilogue: (c) => [
          `沈万山郑重解下腰间三代传承的青云玉印，与${c.sect}宗门令符并排按在朱砂誓书之上。`,
          `「乱世里，『信』比灵石值钱。今后${c.sect}的旗帜插到哪颗星辰，青云商会的补给仙舟便护航到哪儿——百世不渝！」`,
        ],
      },
    ],
  },
};

/** 获取伙伴羁绊终章的完整判定状态（供 UI 卡片与提示使用）。 */
export function getBondClimaxStatus(game, npcKey) {
  const key = resolveBondKey(npcKey);
  if (!key || !Object.hasOwn(BOND_CLIMAXES, key)) {
    return { key: null, eligible: false, completed: false, oath: null, oathTitle: '', affinity: 0, milestoneMet: false, requirementText: '', reason: '非核心羁绊伙伴', climax: null };
  }
  const def = BOND_CLIMAXES[key];
  const record = (game?.stats?.bonds && Object.hasOwn(game.stats.bonds, key)) ? game.stats.bonds[key] : null;
  const completed = Boolean(record && record.completed);
  const discipleObj = (npcKey && typeof npcKey === 'object') ? npcKey : null;
  const affinity = getCompanionAffinitySafe(game, key, discipleObj);
  const milestoneMet = Boolean(game && def.checkMilestone(game));
  const eligible = Boolean(game && !completed && affinity >= 90 && milestoneMet);
  let reason = '';
  if (completed) reason = `已缔结【${record.title || (record.oath === 'romance' ? '月下道侣' : '生死至交')}】`;
  else if (affinity < 90) reason = `需好感达到 90（当前 ${affinity}/90）`;
  else if (!milestoneMet) reason = `需达成：${def.requirementText}`;
  return {
    key,
    eligible,
    completed,
    oath: completed ? (record.oath || 'sworn') : null,
    oathTitle: completed ? (record.title || '') : '',
    affinity,
    milestoneMet,
    requirementText: def.requirementText,
    reason,
    climax: def,
  };
}

/**
 * 判定指定伙伴是否满足开启羁绊终章仪式条件（严格返回 boolean）。
 * @param {object} game 游戏实例
 * @param {string|object} npcKey 伙伴 key、姓名或门人对象
 * @param {{ force?: boolean, allowReplay?: boolean }} [opts]
 */
export function canTriggerBondClimax(game, npcKey, opts = {}) {
  if (!game) return false;
  const st = getBondClimaxStatus(game, npcKey);
  if (!st.key) return false;
  if (st.completed) return Boolean(opts?.allowReplay || opts?.force);
  if (opts?.force || game._devGodMode) return true;
  return st.eligible;
}

function finalizeBondOath(game, def, chosen, isReplay) {
  const c = getSectContext(game);
  const bonds = ensureBondRoot(game);
  const existing = Object.hasOwn(bonds, def.key) ? bonds[def.key] : null;
  const alreadyCompleted = Boolean(existing && existing.completed);

  // 严格幂等：仅在首次完成时写入持久誓约并发放一次性大礼
  if (!alreadyCompleted && !isReplay) {
    bonds[def.key] = {
      completed: true,
      oath: chosen.oath,
      variant: chosen.variant || chosen.oath,
      title: chosen.oathTitle,
      oathLabel: chosen.oathLabel,
      ceremonyName: def.ceremonyName,
      day: c.day,
      year: c.year,
    };
    bonds.titles = Array.from(new Set([...(Array.isArray(bonds.titles) ? bonds.titles : []), chosen.oathTitle]));

    // 发放一次性仪式嘉赏
    const rw = def.rewards || {};
    for (const [itemId, qty] of Object.entries(rw.items || {})) safeAddItem(game, itemId, qty);
    if (rw.science) safeAddItem(game, 'science', rw.science);
    if (game.player) {
      if (rw.cult) game.player.cult = (game.player.cult || 0) + rw.cult;
      if (rw.daoPoints) game.player.daoPoints = (game.player.daoPoints || 0) + rw.daoPoints;
      game.player.hp = game.player.maxHp || game.player.hp || 130;
      game.player.qi = game.player.maxQi || game.player.qi || 100;
      game.player.sanity = 100;
      game.player.hunger = 100;
    }
    const d = findCompanionDisciple(game, def.key);
    if (d) {
      if (rw.discipleDmg) d.dmg = (d.dmg || 16) + rw.discipleDmg;
      if (rw.discipleHp) {
        d.maxHp = (d.maxHp || 100) + rw.discipleHp;
        d.hp = d.maxHp;
      }
      d.mood = 100;
      d.affinity = Math.max(100, d.affinity || 90);
      d.oath = chosen.oath;
      d.oathTitle = chosen.oathTitle;
    } else {
      if (!bonds.affinity || typeof bonds.affinity !== 'object') bonds.affinity = {};
      bonds.affinity[def.key] = Math.max(100, Number(bonds.affinity[def.key]) || 90);
    }

    // 宗门记忆与日志
    try {
      game.toast?.(`✨ 羁绊终章圆满！已与【${def.name}】缔结【${chosen.oathTitle}】！`, 'good');
      game.addLog?.(`💍 【${def.ceremonyName}】第 ${c.year} 年第 ${c.day} 日，掌门与${def.name}缔结【${chosen.oathTitle}】！获赐：${rw.rewardText}`, 'gold');
      game.spawnFloat?.(game.player?.x ?? 704, (game.player?.y ?? 704) - 34, `✨ ${chosen.oathTitle} ✨`, '#ffd97d');
      const bondEntry = {
        id: `ch_bond_${def.key}_${c.day}_${Date.now().toString(36)}`,
        category: 'bond',
        tag: 'bond',
        icon: '💍',
        title: def.ceremonyName,
        text: `【${def.ceremonyName}】掌门与${def.name}缔结【${chosen.oathTitle}】，山门灯火彻夜长明。`,
        actors: [game.player?.name || '掌门', def.name],
        cause: '月下羁绊终章',
        outcome: chosen.oathTitle,
      };
      if (typeof Kinship.appendSectChronicle === 'function') {
        Kinship.appendSectChronicle(game, bondEntry);
      } else {
        if (!Array.isArray(game.sectChronicle)) game.sectChronicle = [];
        game.sectChronicle.unshift({ id: `ch_bond_${c.day}_${game.sectChronicle.length + 1}`, day: c.day, year: c.year, ...bondEntry });
        if (game.sectChronicle.length > 80) game.sectChronicle.length = 80;
      }
      game.checkAchievements?.();
      game.ui?.refreshAll?.();
    } catch (_) { /* 静默 */ }
  }

  // 盛大结礼：烟花 + 孔明灯 + 门人喝彩 + 6 秒余韵后清理特效
  setCeremonyFx(game, def, 'celebrate', { lanternLit: true, intensity: 1.25, life: 8 });
  launchFestivalLanterns(game, 20, def.themeColors);
  burstCeremonyParticles(game, def.themeColors, 32);
  cheerDisciples(game, [`恭贺掌门与${def.name}！`, '山门长明，岁岁常安！', `${c.sect}千秋永固！`], !alreadyCompleted && !isReplay);
  try {
    game.audio?.play?.('achievement');
    game.audio?.play?.('firework');
  } catch (_) { /* 静默 */ }

  const epiloguePages = chosen.epilogue(c);
  const note = (alreadyCompleted || isReplay)
    ? `（✦ 重温【${existing?.title || chosen.oathTitle}】月下旧誓——誓约已铭刻宗门星历，不重复发奖。）`
    : `✦ 永久誓约生效：${def.oathBuffSummary}\n✦ 终章礼赠：${def.rewards.rewardText}`;

  openNpcDialogue(game, {
    portraitKey: def.portraitKey,
    name: def.name,
    title: `${chosen.oathTitle} · ${def.ceremonyName}`,
    sealText: def.sealText,
    bondTheme: true,
    actBadge: (alreadyCompleted || isReplay) ? '✦ 忆昔重温 ✦' : '✦ 誓约铭心 ✦',
    text: [...epiloguePages, note],
    onClose: () => stopBondCeremonyFx(game, 4500),
    choices: [
      {
        label: '🏮 共赏满城长明灯，铭记此夜',
        style: 'gold',
        onClick: (g) => {
          launchFestivalLanterns(g, 10, def.themeColors);
          stopBondCeremonyFx(g, 5500);
        },
      },
    ],
  });
}

function buildCeremonyActs(game, def, isReplay) {
  const c = getSectContext(game);
  const replayTag = isReplay ? '（重温）' : '';

  if (def.key === 'su_qingqiu') {
    return [
      {
        actBadge: `✦ 第一幕 · 月下城头${replayTag} ✦`,
        stage: 'moonlight',
        text: [
          `夜色如水，秋月斜挂在${c.sect}最高的青石城楼上。苏清秋一袭青白剑袖临风而立，手中「秋水」澄澈如镜，再无当年半点锈迹。`,
          `「${c.playerName}，我没食言吧？当初在残火旁我说过——待你统御九州城池之日，我要在城头为你舞一曲剑。」`,
          `「你低头看看城下……第 ${c.year} 年第 ${c.day} 日了。当年在荒原残火边亲手种下的那一粒灵稻，如今已养活了满山门 ${c.discipleCount} 位同门。万家灯火里，再也没有人像当年废墟里躲了三十七天的我一样，抱着断剑不敢出声。」`,
        ],
        btnLabel: '⚔️ 请清秋起舞，共赏此夜秋水',
        btnStyle: 'primary',
        onProceed: (g) => {
          setCeremonyFx(g, def, 'sword_dance', { intensity: 1.15 });
          burstCeremonyParticles(g, def.themeColors, 36);
          cheerDisciples(g, ['苏师姐在城头起剑舞了！', '好一式秋水惊鸿！', '太初灯火永不灭！'], !isReplay);
          try { g.audio?.play?.('gong'); } catch (_) {}
        },
      },
      {
        actBadge: `✦ 第二幕 · 桃花剑舞${replayTag} ✦`,
        stage: 'sword_dance',
        text: [
          `话音未落，清秋足尖轻点垛口，青衣翩然凌空！秋水剑锋划过月华，不带半分杀气，却卷起满城漫天桃花瓣与霜青色流萤剑影！`,
          `城下巡夜的门人闻声齐聚灯火之间，欢呼与喝彩随晚风直上云霄。剑光起落间，映出你们从荒原残火一路走来的每一个春秋。`,
          `最后一式剑势骤收，万点桃花缓缓飘落。清秋稳稳落回你身前，发梢沾着清露，眼底却亮得胜过头顶整片星河。`,
        ],
        btnLabel: '✨ 走上前，接过她手中的长明灯',
        btnStyle: 'gold',
        onProceed: (g) => {
          setCeremonyFx(g, def, 'lantern_prompt', { intensity: 1.05 });
          burstCeremonyParticles(g, ['#ffd97d', '#ff9ec7'], 18);
        },
      },
      {
        actBadge: `✦ 第三幕 · 与君点灯${replayTag} ✦`,
        stage: 'lantern_prompt',
        text: [
          `她缓缓收回秋水，从袖中捧出一盏雕刻着太初灵纹的青铜玉骨长明灯，灯芯静静等待着第一缕火光。`,
          `「祖父说过，乱世里最难的不是挥剑斩魔，是替后来的人留住一盏不灭的灯。今夜，请掌门与我一起——亲手点亮这盏城头长明灯吧。」`,
        ],
        btnLabel: '🏮 亲手点亮城头长明灯',
        btnStyle: 'gold',
        onProceed: (g) => {
          setCeremonyFx(g, def, 'lantern_lit', { lanternLit: true, intensity: 1.3 });
          launchFestivalLanterns(g, 18, def.themeColors);
          burstCeremonyParticles(g, ['#ffd97d', '#ff7b54', '#ff9ec7'], 34);
          try {
            g.spawnFloat?.(g.player?.x ?? 704, (g.player?.y ?? 704) - 28, '🏮 城头长明灯已点亮！', '#ffd97d');
            g.toast?.('🏮 城头长明灯璀璨点亮！漫天祈福孔明灯随晚风升入星河！', 'good');
          } catch (_) {}
        },
      },
    ];
  }

  if (def.key === 'lin_shuang') {
    return [
      {
        actBadge: `✦ 第一幕 · 深夜车间${replayTag} ✦`,
        stage: 'workshop',
        text: [
          `子夜的天工车间里，那颗从 G7 次列车残骸里救出的旧世灵能牵引核心正发出如呼吸般柔和的幽蓝光芒。林霜把扳手往案上一放，难得没戴那副护目镜。`,
          `「${c.playerName}，我以前守在断桥上总觉得，旧世的一切就像失速脱轨的车厢，没人会回头看一眼。可你居然真的一边种灵稻、一边听我啰嗦完一整本变压器公差手册。」`,
          `「你看现在——${c.sect}的灯网连着旧世的钢铁与新世的灵脉，满山门 ${c.discipleCount} 个人晚上都不用再摸黑了。」`,
        ],
        btnLabel: '⚡ 走向核心控制台',
        btnStyle: 'primary',
        onProceed: (g) => {
          setCeremonyFx(g, def, 'core_charge', { intensity: 1.1 });
          burstCeremonyParticles(g, def.themeColors, 22);
        },
      },
      {
        actBadge: `✦ 第二幕 · 双核共鸣${replayTag} ✦`,
        stage: 'core_charge',
        text: [
          `她拉起你的手按在双掌灵能同步仪上，唇角扬起那抹标志性的自信笑意：`,
          `「最后一道加密协议，我设成了双人共鸣——掌门，准备好了吗？咱们一起把旧世的星火，点成照亮新世界的灯塔！」`,
        ],
        btnLabel: '⚡ 启动天工双核星火共鸣',
        btnStyle: 'gold',
        onProceed: (g) => {
          setCeremonyFx(g, def, 'core_resonance', { lanternLit: true, intensity: 1.3 });
          launchFestivalLanterns(g, 16, def.themeColors);
          burstCeremonyParticles(g, ['#5ff4ff', '#ffd166', '#8ef5c8'], 34);
          cheerDisciples(g, ['全息星火升空了！', '林师姐的天工核心好壮观！'], !isReplay);
          try { g.spawnFloat?.(g.player?.x ?? 704, (g.player?.y ?? 704) - 28, '⚡ 天工双核星火共鸣！', '#5ff4ff'); } catch (_) {}
        },
      },
    ];
  }

  if (def.key === 'taixu_fairy') {
    return [
      {
        actBadge: `✦ 第一幕 · 千年古桃${replayTag} ✦`,
        stage: 'moonlight',
        text: [
          `星河低垂，千年灵桃古树在静夜里绽出满树莹白微光。云渺赤足踏过满地桃瓣，月白霓裳在银辉下恍若流云。`,
          `「旧世熄灭那一夜，万家霓虹一盏接一盏暗下去，只有这株古桃在灰烬里抽出一芽新绿。我守了它一千三百年，原以为人间再无点灯之人。」`,
          `「直到看见你在残火旁种下第一粒稻种，又亲手把 ${c.sect} 的灯火一路燃向九州与星海。${c.playerName}，你替这人间守住了春天。」`,
        ],
        btnLabel: '🌸 步入星光桃树下',
        btnStyle: 'primary',
        onProceed: (g) => {
          setCeremonyFx(g, def, 'peach_glow', { intensity: 1.15 });
          burstCeremonyParticles(g, def.themeColors, 24);
        },
      },
      {
        actBadge: `✦ 第二幕 · 青丝同心${replayTag} ✦`,
        stage: 'peach_glow',
        text: [
          `云渺纤手轻抬，一缕由太虚星辉编织而成的银绯青丝浮现于掌心，系着一朵永不凋零的灵桃花。`,
          `「千年一遇，星河作证。请与云渺一同将这缕太虚青丝系上古桃高枝吧。」`,
        ],
        btnLabel: '🌸 共系千年灵桃同心结',
        btnStyle: 'gold',
        onProceed: (g) => {
          setCeremonyFx(g, def, 'peach_oath', { lanternLit: true, intensity: 1.3 });
          launchFestivalLanterns(g, 18, def.themeColors);
          burstCeremonyParticles(g, ['#e0b8ff', '#ff9ec7', '#fff2c0'], 34);
          try { g.spawnFloat?.(g.player?.x ?? 704, (g.player?.y ?? 704) - 28, '🌸 千年灵桃同心结成！', '#e0b8ff'); } catch (_) {}
        },
      },
    ];
  }

  // shen_wanshan
  return [
    {
      actBadge: `✦ 第一幕 · 青云灯宴${replayTag} ✦`,
      stage: 'lantern_banquet',
      text: [
        `${c.sect}广场之上红灯高挂，青云商会百面鎏金大旗与宗门徽帜并肩迎风招展。沈万山破天荒把随身紫檀算盘收进袖里，亲自斟满两只翡翠大碗。`,
        `「哈哈哈哈！${c.playerName}，老沈走南闯北半辈子，见惯了见利忘义的豪强。唯有你——从当初扛着第一筐灵稻找我换银钱起，句句算数、仁义盖天！」`,
        `「如今贵宗统御四方、商路通达九州，老沈在商会里力排众议，今夜便要与你行这三代罕见的『九州金兰大典』！」`,
      ],
      btnLabel: '🍶 上前接过翡翠酒碗',
      btnStyle: 'primary',
      onProceed: (g) => {
        setCeremonyFx(g, def, 'toast_ready', { intensity: 1.15 });
        burstCeremonyParticles(g, def.themeColors, 22);
      },
    },
    {
      actBadge: `✦ 第二幕 · 共举商旗${replayTag} ✦`,
      stage: 'toast_ready',
      text: [
        `酒香四溢，漫天百花灵酿的清芬引得全宗门人拍手齐喝。沈万山朗声高举酒碗：`,
        `「掌门！请与老沈共饮这一碗百年百花灵酿，升起咱们的诸天商旗！」`,
      ],
      btnLabel: '🍶 共饮金兰酒·共举诸天商旗',
      btnStyle: 'gold',
      onProceed: (g) => {
        setCeremonyFx(g, def, 'sworn_toast', { lanternLit: true, intensity: 1.3 });
        launchFestivalLanterns(g, 18, def.themeColors);
        burstCeremonyParticles(g, ['#ffd166', '#ff6b4a', '#56f0b8'], 32);
        cheerDisciples(g, ['干杯！太初与青云万年长青！', '沈大掌柜豪气干云！'], !isReplay);
        try { g.spawnFloat?.(g.player?.x ?? 704, (g.player?.y ?? 704) - 28, '🍶 九州金兰大典礼成！', '#ffd166'); } catch (_) {}
      },
    },
  ];
}

function getOathPromptText(def, c) {
  if (def.key === 'su_qingqiu') {
    return [
      `漫天长明灯映暖了整座城楼，河面倒映着数不清的暖金光点。苏清秋静静望进你眼底，声音轻却无比坚定：`,
      `「${c.playerName}，旧世已灭，新世长明。往后哪怕踏破星海、直面万界归源，我苏清秋都愿与你寸步不离。告诉我——今夜月下，你愿以何种誓约，与我共赴往后余生？」`,
    ];
  }
  if (def.key === 'lin_shuang') {
    return [
      `蓝金星火如极光般掠过${c.sect}夜空，牵引核心平稳嗡鸣。林霜回过头，眼底倒映着满天星光：`,
      `「双核共鸣锁定了——${c.playerName}，从今晚起，咱俩的频率彻底同步。说吧，你想把这份誓约写成哪一种？」`,
    ];
  }
  if (def.key === 'taixu_fairy') {
    return [
      `青丝结成的一瞬，千年古桃绽出万丈银辉，连天外星辰都仿佛垂落近前。云渺轻声问道：`,
      `「星河为鉴，古桃为媒。${c.playerName}，今夜太虚月下，你愿与云渺许下怎样的永恒之约？」`,
    ];
  }
  return [
    `酒碗相撞，金石齐鸣！百面青云商旗在红灯烟火中猎猎生风。沈万山豪迈大笑：`,
    `「痛快！${c.playerName}，今夜九州宾客与太初同门皆在座——请择一纸金兰誓书，教天地共鉴咱们的情义！」`,
  ];
}

/**
 * 开启四大核心伙伴羁绊终章多幕交互演出。
 * @param {object} game 游戏实例
 * @param {string|object} npcKey 'su_qingqiu' | 'lin_shuang' | 'taixu_fairy' | 'shen_wanshan'（亦支持中文名/门人对象）
 * @param {{ force?: boolean }} [opts] 传 { force: true } 可供调试台无条件直启演出
 */
export function openBondClimax(game, npcKey, opts = {}) {
  const key = resolveBondKey(npcKey);
  if (!key || !Object.hasOwn(BOND_CLIMAXES, key)) return null;
  const def = BOND_CLIMAXES[key];
  const st = getBondClimaxStatus(game, npcKey);
  const force = Boolean(opts?.force || game?._devGodMode);

  // 未满足条件且非强制调试时，给出富有代入感的预告提示
  if (!force && !st.eligible && !st.completed) {
    return openNpcDialogue(game, {
      portraitKey: def.portraitKey,
      name: def.name,
      title: `${def.title} · 羁绊终章未启`,
      sealText: def.sealText,
      text: `「${def.tagline}」\n\n（尚未达成【${def.ceremonyName}】开启条件：${st.reason || def.requirementText}。）`,
      choices: [{ label: '记在心里，日后再赴此约', style: 'primary' }],
    });
  }

  const isReplay = st.completed && !opts?.ignoreReplay;
  const c = getSectContext(game);
  const acts = buildCeremonyActs(game, def, isReplay);

  setCeremonyFx(game, def, acts[0].stage, { lanternLit: false, intensity: 1.0 });
  try { game?.audio?.play?.('gong'); } catch (_) {}

  const playAct = (idx) => {
    if (idx >= acts.length) {
      // 终幕：缔结誓约双抉择（重温态显示已铭刻誓约，不改变原存档也不重复发奖）
      setCeremonyFx(game, def, 'oath_choice', { lanternLit: true, intensity: 1.2 });
      const existing = (game?.stats?.bonds && Object.hasOwn(game.stats.bonds, def.key)) ? game.stats.bonds[def.key] : null;
      const choices = isReplay && existing
        ? (() => {
            const matched = matchExistingOath(def, existing);
            return [{
              label: `✦ 重温旧誓：${existing.title || matched.oathTitle}`,
              style: matched.style,
              onClick: (g) => finalizeBondOath(g, def, matched, true),
            }];
          })()
        : def.oaths.map(o => ({
            label: o.label,
            style: o.style,
            hint: o.hint,
            onClick: (g) => finalizeBondOath(g, def, o, false),
          }));

      return openNpcDialogue(game, {
        portraitKey: def.portraitKey,
        name: def.name,
        title: `${def.title} · ${def.ceremonyName}`,
        sealText: def.sealText,
        bondTheme: true,
        actBadge: isReplay ? '✦ 终幕 · 忆昔重温 ✦' : '✦ 终幕 · 月下定誓 ✦',
        text: getOathPromptText(def, c),
        onClose: () => stopBondCeremonyFx(game, 0),
        choices,
      });
    }

    const act = acts[idx];
    return openNpcDialogue(game, {
      portraitKey: def.portraitKey,
      name: def.name,
      title: `${def.title} · ${def.ceremonyName}`,
      sealText: def.sealText,
      bondTheme: true,
      actBadge: act.actBadge,
      text: act.text,
      onClose: () => stopBondCeremonyFx(game, 0),
      choices: [
        {
          label: act.btnLabel,
          style: act.btnStyle || 'primary',
          onClick: (g) => {
            try { act.onProceed?.(g); } catch (_) {}
            playAct(idx + 1);
          },
        },
      ],
    });
  };

  return playAct(0);
}

/**
 * 读取当前存档中所有已缔结的核心伙伴终章誓约列表。
 * 供 ui.js 展示徽章、strategy.js 触发血月救场、spacebattle.js 触发三阶归宗星舰支援。
 */
export function getActiveBondOaths(game) {
  const bonds = game?.stats?.bonds;
  if (!bonds || typeof bonds !== 'object') return [];
  const out = [];
  for (const key of BOND_KEYS) {
    if (!Object.hasOwn(bonds, key)) continue;
    const rec = bonds[key];
    if (!rec || !rec.completed) continue;
    const def = BOND_CLIMAXES[key];
    out.push({
      key,
      name: def.name,
      title: def.title,
      portraitKey: def.portraitKey,
      sealText: def.sealText,
      ceremonyName: def.ceremonyName,
      oath: rec.oath || 'sworn',
      variant: rec.variant || rec.oath || 'sworn',
      oathLabel: rec.oathLabel || (rec.oath === 'romance' ? '月下道侣' : '生死至交'),
      oathTitle: rec.title || `${rec.oath === 'romance' ? '月下道侣' : '生死至交'}·${def.name}`,
      day: rec.day || 1,
      year: rec.year || 1,
      buffSummary: def.oathBuffSummary,
      spaceCallout: def.spaceCallout,
      bloodMoonCallout: def.bloodMoonCallout,
      themeColors: def.themeColors,
    });
  }
  return out;
}

/**
 * 汇总所有已缔结伙伴誓约带来的永久宗门与战斗增益。
 * 零誓约时所有倍率均为 1、加值均为 0，可安全直连战斗/产线/修炼/商贸公式。
 */
export function getCompanionOathBuff(game) {
  const oaths = getActiveBondOaths(game);
  const res = {
    count: oaths.length,
    oaths,
    meleeDmgMult: 1,
    rangedDmgMult: 1,
    dmgReduction: 0,
    critBonus: 0,
    factorySpeedMult: 1,
    cultGainMult: 1,
    qiRegenMult: 1,
    cropMult: 1,
    sellPriceMult: 1,
    buyDiscount: 0,
    dailyCredits: 0,
    maxHpBonus: 0,
    summaries: [],
  };
  for (const o of oaths) {
    res.maxHpBonus += 25;
    if (o.key === 'su_qingqiu') {
      if (o.oath === 'romance') {
        res.meleeDmgMult += 0.20;
        res.critBonus += 0.08;
        res.dmgReduction += 0.08;
      } else {
        res.meleeDmgMult += 0.18;
        res.critBonus += 0.06;
        res.dmgReduction += 0.10;
      }
      res.summaries.push(`⚔️ ${o.oathTitle}（近战+${Math.round((res.meleeDmgMult - 1) * 100)}%/减伤${Math.round(res.dmgReduction * 100)}%）`);
    } else if (o.key === 'lin_shuang') {
      if (o.oath === 'romance') {
        res.factorySpeedMult += 0.15;
        res.rangedDmgMult += 0.15;
      } else {
        res.factorySpeedMult += 0.18;
        res.rangedDmgMult += 0.12;
      }
      res.summaries.push(`⚙️ ${o.oathTitle}（产线+${Math.round((res.factorySpeedMult - 1) * 100)}%/远程+${Math.round((res.rangedDmgMult - 1) * 100)}%）`);
    } else if (o.key === 'taixu_fairy') {
      res.cultGainMult += 0.20;
      res.qiRegenMult += (o.oath === 'romance' ? 0.20 : 0.15);
      res.cropMult += (o.oath === 'romance' ? 0.15 : 0.20);
      res.summaries.push(`🌸 ${o.oathTitle}（修为+20%/灵田+${Math.round((res.cropMult - 1) * 100)}%）`);
    } else if (o.key === 'shen_wanshan') {
      const grand = o.variant === 'grand_alliance';
      res.sellPriceMult += (grand ? 0.18 : 0.15);
      res.buyDiscount += 0.10;
      res.dailyCredits += (grand ? 150 : 120);
      res.summaries.push(`🪙 ${o.oathTitle}（售价+${grand ? 18 : 15}%/日红利+${grand ? 150 : 120}币）`);
    }
  }
  return res;
}
