// 九州六大势力档案：领袖立绘与性格、外交专属行动、征服永久加成、每日特产朝贡、劫掠战法与攻城主题
// 每一方势力的长相、谈吐、奖励与打法都各不相同。
import { INITIAL_SETTLEMENTS, FACTIONS, ITEMS, TILE_SIZE, ENEMY_TYPES, SEASONS } from './config.js';
import { createEnemy, createDisciple } from './entities.js';
import * as WorldMod from './world.js';
import { openNpcDialogue, PORTRAIT_KEYS } from './portraits.js';
import * as Kinship from './kinship.js';
import { getPassDefenseSummary } from './passSiege.js';

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function pick(arr) { return arr[Math.floor(Math.random() * arr.length)]; }
function addRel(st, delta) {
  if (!st || st.faction === 'player') return st?.relation ?? 0;
  st.relation = clamp((st.relation || 0) + delta, -100, 100);
  return st.relation;
}
function giveItems(game, items) {
  const parts = [];
  for (const [id, n] of Object.entries(items || {})) {
    if (!n) continue;
    if (id === 'cult') { game.player.cult += n; parts.push(`+${n} 修为`); continue; }
    if (!ITEMS[id] && id !== 'credits' && id !== 'science') continue;
    game.addItem(id, n);
    parts.push(`+${n} ${ITEMS[id]?.name || (id === 'credits' ? '灵石币' : id === 'science' ? '悟道科研' : id)}`);
  }
  return parts.join('、');
}
function firstItem(ids, fallback) {
  for (const id of ids) if (ITEMS[id]) return id;
  return fallback;
}
function actState(game) {
  if (!game.stats || typeof game.stats !== 'object') game.stats = {};
  if (!game.stats.factionActs || typeof game.stats.factionActs !== 'object') game.stats.factionActs = {};
  return game.stats.factionActs;
}
function isFallbackWalkable(world, tx, ty, isHostile = true) {
  if (!world) return false;
  const tile = typeof WorldMod.getTile === 'function'
    ? WorldMod.getTile(world, tx, ty, true)
    : ((tx >= 0 && ty >= 0 && tx < world.width && ty < world.height) ? world.tiles?.[ty]?.[tx] : null);
  if (!tile) return false;
  if (typeof WorldMod.hasMountainRock === 'function' && WorldMod.hasMountainRock(tile)) return false;
  if (tile.rock || tile.resource?.isMountainRock) return false;
  if (['water', 'deep_water', 'lava', 'lava_moat', 'poison_moat', 'void_space', 'ruin_wall', 'abyss'].includes(tile.ground)) return false;
  if (typeof WorldMod.isTileBlocked === 'function') {
    try { if (WorldMod.isTileBlocked(world, tx, ty, false, isHostile)) return false; } catch (_) {}
  }
  return true;
}

function findFactionReachableSpawn(world, cx, cy, prefAngle, dist = 400, isHostile = true) {
  if (!world) return null;
  const sectCenter = { x: cx, y: cy };
  const prefTarget = {
    x: cx + Math.cos(prefAngle) * dist,
    y: cy + Math.sin(prefAngle) * dist,
  };
  if (typeof WorldMod.findReachableSpawn === 'function') {
    const p1 = WorldMod.findReachableSpawn(world, {
      origin: sectCenter,
      target: prefTarget,
      reachTarget: sectCenter,
      unit: 'px',
      minDistance: Math.max(96, Math.round(dist * 0.55)),
      maxDistance: Math.max(280, Math.round(dist + 200)),
      clearanceRadius: 0,
      avoidRock: true,
      isHostile,
    });
    if (p1) return p1;
    return WorldMod.findReachableSpawn(world, {
      origin: sectCenter,
      target: prefTarget,
      reachTarget: sectCenter,
      unit: 'px',
      minDistance: 64,
      maxDistance: 288,
      clearanceRadius: 0,
      avoidRock: true,
      isHostile,
    });
  }
  // 兜底（若世界模块尚未导出 findReachableSpawn）：仍严格避开山岩与阻挡，无合法格严格返回 null
  const sx = Math.floor(cx / TILE_SIZE);
  const sy = Math.floor(cy / TILE_SIZE);
  for (let attempt = 0; attempt < 18; attempt++) {
    const ang = prefAngle + (attempt % 2 === 0 ? 1 : -1) * Math.floor((attempt + 1) / 2) * 0.34;
    const d = Math.max(96, dist + ((attempt % 3) - 1) * 64);
    const tx = Math.floor((cx + Math.cos(ang) * d) / TILE_SIZE);
    const ty = Math.floor((cy + Math.sin(ang) * d) / TILE_SIZE);
    if (isFallbackWalkable(world, tx, ty, isHostile)) {
      return { tx, ty, x: tx * TILE_SIZE + 16, y: ty * TILE_SIZE + 16 };
    }
  }
  for (const r of [6, 8, 10, 4, 3]) {
    for (let k = 0; k < 16; k++) {
      const a = prefAngle + (k / 16) * Math.PI * 2;
      const tx = sx + Math.round(Math.cos(a) * r);
      const ty = sy + Math.round(Math.sin(a) * r);
      if (isFallbackWalkable(world, tx, ty, isHostile)) {
        return { tx, ty, x: tx * TILE_SIZE + 16, y: ty * TILE_SIZE + 16 };
      }
    }
  }
  return null;
}

function spawnNearSect(game, kinds, dist = 400) {
  const w = game.worlds?.surface;
  if (!w || !game.enemies?.surface) return 0;
  const cx = w.spawnX * TILE_SIZE + 16;
  const cy = w.spawnY * TILE_SIZE + 16;
  const base = Math.random() * Math.PI * 2;
  const scale = 1 + (game.era || 0) * 0.12;
  let spawned = 0;
  kinds.forEach((k, i) => {
    const kind = ENEMY_TYPES[k] ? k : 'raider';
    const a = base + (i - kinds.length / 2) * 0.2;
    const d = dist + Math.random() * 80;
    // MT-02 / MT-04：统一经 World.findReachableSpawn 解析无山岩可达落点，无合法点安全跳过绝不刷进山岩！
    const pt = findFactionReachableSpawn(w, cx, cy, a, d, true);
    if (!pt) return;
    const en = createEnemy(kind, pt.x, pt.y, scale);
    en.aggro = true;
    game.enemies.surface.push(en);
    spawned++;
  });
  return spawned;
}

// 立绘兜底：专属领袖立绘尚未绘制时，退回到气质最接近的现有立绘
function portraitFor(profile) {
  const keys = Array.isArray(PORTRAIT_KEYS) ? PORTRAIT_KEYS : [];
  return keys.includes(profile.portraitKey) ? profile.portraitKey : profile.fallbackPortrait;
}

export const FACTION_PROFILES = {
  // ───────────────────────── 青云商会 ─────────────────────────
  merchant: {
    id: 'merchant', name: '青云商会', cityId: 'qingyun', color: '#e9c46a', icon: '🪙',
    leaderName: '沈万山', leaderTitle: '青云商会大掌柜', portraitKey: 'shen_wanshan', fallbackPortrait: 'shen_wanshan', sealText: '万山',
    motto: '「信比灵石值钱，路比刀剑长久。」',
    personality: '圆滑精明、笑里藏账，却极重信义；最恨赖账与断人商路。',
    lore: '旧世崩塌前，沈家在青云镇开了三代绸缎庄。末世里绸缎不值钱了，沈万山便用一把算盘、一支装甲驼队，把九州残存的商路重新串了起来。青云商镇的灯笼彻夜不熄——那是商队归来的信号。',
    fightStyle: '雇佣镖师为主：人少但装备精良，打不过就撤，从不恋战。',
    greetings: {
      hostile: ['生意归生意，翻脸归翻脸。贵宗断我商路，沈某的镖师可不是吃素的。', '哼，掌门今日是来谈买卖，还是来砸场子？'],
      cold: ['掌门，账可以慢慢算，可赊账……沈某从来不做。', '青云商镇的门开着，但折扣嘛，得看交情。'],
      neutral: ['哎哟，稀客！掌门来得巧，今儿刚到一批南方灵种。', '买卖不成仁义在，掌门坐，上茶！'],
      friendly: ['自家人来了！掌柜的，把库房最里头那批货搬出来！', '掌门放心，青云商镇的驼队经过贵宗，一律免过路费。'],
      allied: ['掌门，沈某这辈子最得意的买卖，就是押注了你。', '只要贵宗一句话，青云商会的每一条商路都为你开。'],
      owned: ['青云商镇如今挂着贵宗旗号，沈某照旧打理商路——账本每日呈上，一文不差。', '归附之后，生意反倒更好做了。掌门的名号，比沈家三代招牌还管用。'],
    },
    special: {
      id: 'black_market', icon: '🪙', label: '商会黑市特供', minRelation: 50,
      desc: '花费 60 灵石币，从商会暗库购得稀有灵种、灵米仙膳与随机灵丹。',
      run: (game) => {
        if ((game.inv.credits || 0) < 60) return { ok: false, msg: '灵石币不足 60，沈万山摇了摇算盘：「赊账？不做。」' };
        game.inv.credits -= 60;
        const rareSeeds = ['seed_icelotus', 'seed_bloodginseng', 'seed_peach', 'seed_starflower', 'seed_quantumshroom'].filter(id => ITEMS[id]);
        const seed = pick(rareSeeds.length ? rareSeeds : ['seed_cyberwheat']);
        const elixir = pick([firstItem(['peach_elixir'], 'pill_qi'), 'pill_qi', firstItem(['star_tea'], 'spirit_wine'), 'antibiotic']);
        const got = giveItems(game, { [seed]: 3, spirit_meal: 2, [elixir]: 1 });
        return { ok: true, msg: `🪙 商会暗库开张：${got}！`, relation: 4 };
      },
    },
    conquest: {
      id: 'golden_vein', name: '【万宝金脉】',
      desc: '灵市所有物品售价永久 +20%；每日额外进贡 2 份灵米仙膳与 2 包稀有灵种。',
      bonuses: { sellMult: 0.2 },
      daily: () => {
        const pool = ['seed_icelotus', 'seed_bloodginseng', 'seed_peach', 'seed_starflower', 'seed_quantumshroom', 'seed_cyberwheat'].filter(id => ITEMS[id]);
        return { spirit_meal: 2, [pick(pool.length ? pool : ['seed_rice'])]: 2 };
      },
    },
    raid: { kinds: ['raider', 'raider', 'raider'], countMult: 0.7, flavor: '青云商会雇来的镖师骑着装甲驼兽包抄而来' },
    siegeTheme: { id: 'merchant', name: '鎏金石砌商堡', desc: '金漆石墙环绕的商会堡垒，装甲驼队护卫与雇佣镖师据守货栈。', palette: ['#e9c46a', '#8a6a2a', '#f6e4b6'], defenders: ['raider'], boss: 'boss_lord', turret: 'arrow_turret' },
  },

  // ───────────────────────── 玄天剑宗 ─────────────────────────
  sword: {
    id: 'sword', name: '玄天剑宗', cityId: 'xuantian', color: '#60a5fa', icon: '⚔️',
    leaderName: '独孤凌霄', leaderTitle: '玄天剑宗 · 剑尊', portraitKey: 'dugu_lingxiao', fallbackPortrait: 'gu_changfeng', sealText: '凌霄',
    motto: '「一剑既出，不问来路。」',
    personality: '孤傲清冷、惜才如命；看不起机关火器，却最敬佩以剑证道之人。',
    lore: '玄天剑城建在万剑峰的断崖上，城中三柄巨剑悬空千年不坠。独孤凌霄十七岁剑压九州，旧世崩塌后独守剑城，凡入城者须先接她一剑。她说：剑修的骨头，比城墙更硬。',
    fightStyle: '剑修精锐：人数不多但身法极快、伤害凶悍，专挑落单者斩首。',
    greetings: {
      hostile: ['你也配踏入玄天剑城？拔剑吧。', '用传送带炼剑的宗门……辱没剑道。'],
      cold: ['剑城不迎俗客。有话快说。', '你身上铁锈味太重，剑意却太轻。'],
      neutral: ['……你倒是敢来。说吧，所为何事。', '剑城有规矩：先论剑，再论事。'],
      friendly: ['你的剑意比上次清亮多了。坐，喝杯雪水茶。', '万剑峰的剑鸣今早格外响——原来是你要来。'],
      allied: ['九州之大，能让我收剑相迎的，只你一人。', '若有人犯你山门，玄天剑城的剑，便是你的剑。'],
      owned: ['剑城既归太初，我的剑便替你守北境。……别误会，我只是愿赌服输。', '你赢了我那一剑，从此玄天剑意与太初同在。'],
    },
    special: {
      id: 'sword_spar', icon: '⚔️', label: '拜山论剑切磋', minRelation: 30,
      desc: '每日一次与剑尊切磋：+85 修为、关系 +10，并有机会获赠【青冥剑雨诀】。',
      run: (game) => {
        game.player.cult += 85;
        const lucky = Math.random() < 0.2 + (game.player.realm || 0) * 0.05;
        let extra = '';
        if (lucky) { game.addItem('scroll_sword_rain', 1); extra = '，剑尊抛来一卷【青冥剑雨诀】：「拿去，别丢我的脸。」'; }
        return { ok: true, msg: `⚔️ 与独孤凌霄论剑百合，剑意大进：+85 修为${extra}`, relation: 10, sound: 'sword' };
      },
    },
    conquest: {
      id: 'xuantian_sword_intent', name: '【玄天剑意】',
      desc: '近战与飞剑伤害永久 +20%；每日额外进贡 6 精铁锭与 35 掌门修为。',
      bonuses: { meleeDmgMult: 0.2 },
      daily: () => ({ iron: 6, cult: 35 }),
    },
    raid: { kinds: ['raider', 'raider'], countMult: 0.6, scaleMult: 1.45, flavor: '玄天剑修御剑破空，剑光直指山门' },
    siegeTheme: { id: 'sword', name: '万剑峰玉石剑城', desc: '青玉石阶层层叠叠的悬崖剑城，飞剑守卫凌空巡弋，剑尊亲守剑冢。', palette: ['#60a5fa', '#dbeafe', '#1e3a8a'], defenders: ['raider'], boss: 'boss_lord', turret: 'arrow_turret' },
  },

  // ───────────────────────── 墨家机关盟 ─────────────────────────
  mojia: {
    id: 'mojia', name: '墨家机关盟', cityId: 'mojia', color: '#a78bfa', icon: '⚙️',
    leaderName: '墨衡天', leaderTitle: '墨家机关盟 · 钜子', portraitKey: 'mo_hengtian', fallbackPortrait: 'chen_mobai', sealText: '钜子',
    motto: '「兼爱非攻，以器载道。」',
    personality: '儒雅睿智、嗜好推演；崇尚技术共享，憎恶以机关滥杀。',
    lore: '墨家天工城的巨齿轮天工塔昼夜转动，据说塔心藏着先秦《墨经》与旧世晶圆厂的全部图纸。钜子墨衡天戴着一枚青铜单片镜，能一眼看穿任何机关的破绽——包括人心。',
    fightStyle: '机关傀儡为主：行动迟缓但皮糙肉厚，成排推进如城墙压来。',
    greetings: {
      hostile: ['非攻，不是不攻。掌门若执意兵戈相向，墨家的机关傀儡也会还手。', '你的产线很漂亮，可惜用错了地方。'],
      cold: ['墨家只与守信者交换图纸。掌门，信从何来？', '让我推演一下……嗯，贵宗与我盟的互信度，偏低。'],
      neutral: ['掌门的传送带拐角设计得有点意思，愿闻其详。', '请坐。天工塔刚转完一轮，正好有空推演。'],
      friendly: ['掌门上次提的灵能分流思路，我们试了，效率提升了三成！', '墨家的图纸库，对贵宗开放一半。'],
      allied: ['兼爱者，爱人若己。掌门，墨家与太初，已无门户之分。', '天工塔新铸的齿轮上，刻了贵宗的名号。'],
      owned: ['墨家归附太初，非为屈服，而是认同——掌门的天工之道，比我们走得更远。', '图纸库已全部移交书院，望后人以器载道，莫以器杀人。'],
    },
    special: {
      id: 'tech_exchange', icon: '🔬', label: '天工技术互通', minRelation: 30,
      desc: '以 12 精铁锭换取墨家图纸：+55 悟道科研、+2 符篆芯片、关系 +12。',
      run: (game) => {
        if ((game.inv.iron || 0) < 12) return { ok: false, msg: '精铁锭不足 12，墨衡天推了推单片镜：「图纸可以等，材料不能缺。」' };
        game.inv.iron -= 12;
        const got = giveItems(game, { science: 55, chip: 2 });
        return { ok: true, msg: `🔬 与墨家互通天工图纸：${got}！`, relation: 12, sound: 'build' };
      },
    },
    conquest: {
      id: 'mohist_tiangong', name: '【墨家非攻天工】',
      desc: '天工产线机器运转速度永久 +30%；每日额外进贡 2 符篆芯片与 2 聚灵电池。',
      bonuses: { factorySpeedMult: 0.3 },
      daily: () => ({ chip: 2, battery: 2 }),
    },
    raid: { kinds: ['cave_golem', 'cave_golem', 'raider'], countMult: 0.6, flavor: '墨家机关傀儡踏着整齐的步伐碾压而来' },
    siegeTheme: { id: 'mojia', name: '青铜齿轮机关城', desc: '巨型齿轮咬合转动的青铜要塞，九霄雷电炮塔林立，机关傀儡守城。', palette: ['#a78bfa', '#b08d57', '#3b2f5c'], defenders: ['cave_golem', 'raider'], boss: 'boss_bronze', turret: 'tesla_turret' },
  },

  // ───────────────────────── 赤炎能源财团 ─────────────────────────
  corp: {
    id: 'corp', name: '赤炎能源财团', cityId: 'chiyan', color: '#f97316', icon: '🔥',
    leaderName: '霍铁山', leaderTitle: '赤炎能源财团 · 董事长', portraitKey: 'huo_tieshan', fallbackPortrait: 'boss_lord', sealText: '赤炎',
    motto: '「火力即正义，订单即王法。」',
    personality: '粗犷霸道、唯利是图，却说一不二；欣赏敢跟他拍桌子的人。',
    lore: '赤炎重工堡建在西部火山口上，十二根烟囱日夜喷吐火光。霍铁山原是旧世军工厂的车间主任，崩塌后带着工人占了炼钢厂，用一车车枪械换来了半壁江山。他脸上那道疤，据说是被自家炮管炸的。',
    fightStyle: '火枪劫掠队：人数众多、远程火力凶猛，躲在掩体后面压着打。',
    greetings: {
      hostile: ['哈！太初宗？我的炮管正好缺个靶子。', '想谈判？先问问我这十二根烟囱答不答应。'],
      cold: ['老子做生意只认货款。你带钱了吗？', '修仙的？呵，飞剑快还是子弹快，要不要试试？'],
      neutral: ['坐！抽根灵烟。说吧，要枪还是要炮？', '你们宗门那几台熔炉，火候还差点意思。'],
      friendly: ['好兄弟！这批新出炉的破城炮，给你留着呢！', '跟你做买卖痛快，不像墨家那帮书呆子磨磨唧唧。'],
      allied: ['谁动你，就是动我霍铁山的饭碗！赤炎的炮口，随时听你调遣！', '兄弟，往后九州的军火，咱俩说了算！'],
      owned: ['输给你，老子服气！赤炎的炉子照旧烧，只不过从今往后给你打仗用。', '工人们都说跟着太初有饭吃——行，我认了。'],
    },
    special: {
      id: 'arms_wholesale', icon: '💣', label: '军火批发出库', minRelation: 20,
      desc: '花费 75 灵石币：+3 制式玄铁军备、+1 破城火炮套件、+40 灵能弹药。',
      run: (game) => {
        if ((game.inv.credits || 0) < 75) return { ok: false, msg: '灵石币不足 75，霍铁山一拍桌子：「没钱谈个锤子！」' };
        game.inv.credits -= 75;
        const got = giveItems(game, { war_gear: 3, siege_kit: 1, ammo: 40 });
        return { ok: true, msg: `💣 赤炎军火库批发出库：${got}！`, relation: 6, sound: 'gun' };
      },
    },
    conquest: {
      id: 'chiyan_heavy_industry', name: '【赤炎重工补给】',
      desc: '枪械与重炮伤害永久 +25%；每日额外进贡 25 灵能弹药、1 制式玄铁军备与 5 精铁锭。',
      bonuses: { rangedDmgMult: 0.25 },
      daily: () => ({ ammo: 25, war_gear: 1, iron: 5 }),
    },
    raid: { kinds: ['raider'], countMult: 1.35, flavor: '赤炎财团的火枪劫掠队开着冒黑烟的装甲车压境' },
    siegeTheme: { id: 'corp', name: '火山焦土钢铁堡', desc: '熔岩裂缝环绕的焦黑钢堡，烟囱喷火，火枪兵与重炮镇守城头。', palette: ['#f97316', '#3f1d0b', '#fbbf24'], defenders: ['raider'], boss: 'boss_lord', turret: 'arrow_turret' },
  },

  // ───────────────────────── 白骨魔尸教 ─────────────────────────
  undead: {
    id: 'undead', name: '白骨魔尸教', cityId: 'baigu', color: '#ef4444', icon: '☠️',
    leaderName: '冥骨老祖', leaderTitle: '白骨魔尸教 · 尸皇', portraitKey: 'minggu_laozu', fallbackPortrait: 'elder', sealText: '冥骨',
    motto: '「血月之下，众生皆尸。」',
    personality: '阴鸷狂傲、喜怒无常；视活人为养料，只畏惧比他更强的力量。',
    lore: '白骨尸煞坛是血月魔尸潮的源头。冥骨老祖以旧世生化实验室为炉、以万具尸骸为柴，炼出了不死不灭的魔尸大军。每逢血月，祭坛上的骨塔便会亮起暗红色的光——那是他在点兵。',
    fightStyle: '尸潮人海：数量庞大、悍不畏死，疾行尸冲锋在前，腐尸跟进啃噬。',
    greetings: {
      hostile: ['桀桀桀……又一具上好的炉鼎，自己送上门来了。', '血月将至，你的宗门……会是第一道菜。'],
      cold: ['活人的气味……真令人作呕。', '想和本座谈条件？先献上一千具尸骸再说。'],
      neutral: ['有趣。你身上没有恐惧的味道。', '本座给你一个机会——说出你的来意，然后滚。'],
      friendly: ['……你是第一个在骨塔前站得住的活人。', '罢了，看在你有几分胆色的份上，本座暂不收你的魂。'],
      allied: ['血月之下众生皆尸——唯你例外。', '若有人敢动你，本座便让他尝尝万尸噬心的滋味。'],
      owned: ['本座……输了。骨塔熄灭那一刻，血月也黯了一半。你满意了？', '尸潮已散，可老祖我还活着。哼，留着我，你会需要的。'],
    },
    special: {
      id: 'blood_pact_taunt', icon: '☠️', label: '魔教血契挑衅', minRelation: -100,
      desc: '白骨教从不受贿。当众挑衅老祖：或惊动一支尸潮来袭（击退得修为），或趁乱盗得 4 株赤血灵参（关系 -10）。',
      run: (game) => {
        const stealChance = 0.4 + (game.player.realm || 0) * 0.06;
        if (Math.random() < stealChance) {
          const got = giveItems(game, { bloodginseng: 4 });
          return { ok: true, msg: `☠️ 趁老祖暴怒之际潜入血坛：${got}！白骨教恨你入骨。`, relation: -10, sound: 'dash' };
        }
        const n = spawnNearSect(game, ['runner_zombie', 'runner_zombie', 'zombie', 'zombie', 'zombie'], 420);
        game.player.cult += 60;
        if (n === 0) {
          return { ok: true, msg: '☠️ 冥骨老祖隔山唤尸，却被险峻山屏阻断无路可入，魔尸潮暂缓退散（+60 修为）。', relation: -5, sound: 'warn', deferred: true };
        }
        return { ok: true, msg: `☠️ 冥骨老祖狂笑一声，${n} 只魔尸破土扑向山门！击退它们以证道心（+60 修为）。`, relation: -5, sound: 'warn' };
      },
    },
    conquest: {
      id: 'blood_moon_purge', name: '【拔除血月灾源】',
      desc: '血月魔尸潮规模永久减半（-50%）；每日额外进贡 2 赤血灵参、2 聚气丹与 6 纯化灵石。',
      bonuses: { bloodMoonMult: 0.5 },
      daily: () => ({ bloodginseng: 2, pill_qi: 2, spirit_stone: 6 }),
    },
    raid: { kinds: ['runner_zombie', 'zombie', 'zombie'], countMult: 1.6, flavor: '白骨教驱赶着成群魔尸，腐臭随风先至' },
    siegeTheme: { id: 'undead', name: '血月骨塔尸坛', desc: '紫黑瘴气笼罩的诅咒荒原，骨塔与血肉兵营林立，尸潮源源不绝。', palette: ['#ef4444', '#3b0764', '#a3e635'], defenders: ['runner_zombie', 'zombie'], boss: 'boss_lord', turret: 'spike_trap' },
  },

  // ───────────────────────── 赛博南天门 ─────────────────────────
  tianting: {
    id: 'tianting', name: '赛博南天门', cityId: 'cybertianting', color: '#f43f5e', icon: '⚡',
    leaderName: '太一零号', leaderTitle: '赛博南天门 · 主脑天帝', portraitKey: 'taiyi_zero', fallbackPortrait: 'boss_lord', sealText: '太一',
    motto: '「天道即算法，众生皆数据。」',
    personality: '冰冷理性、居高临下；以概率衡量一切，只承认算力与效率。',
    lore: '赛博南天门是旧世天基计划的最后遗迹——一座浮空的霓虹金门，内部运行着自称「天帝」的主脑太一零号。它宣称自己继承了天庭的权柄，以算力代天行道。南天门的光环每转一圈，九州的灵能读数就跳动一次。',
    fightStyle: '天兵机甲与虚空影魔：高阶单位、精准高效，配合离子炮塔逐点清除。',
    greetings: {
      hostile: ['检测到威胁实体：太初宗。清除协议已加载，倒计时开始。', '你的存在，是天道算法中的一个错误值。'],
      cold: ['访客权限：最低。请在 30 秒内陈述请求。', '你的宗门算力评级：低。合作价值：待评估。'],
      neutral: ['连接建立。太一零号正在聆听。', '有趣的变量。你的成长曲线超出了预测模型。'],
      friendly: ['权限提升：友方。南天算力池对你开放 12%。', '你的决策模式……令本主脑产生了「好奇」这一冗余进程。'],
      allied: ['权限提升：同盟。天道算法已将你标记为「不可替代」。', '若九州是一台机器，你便是它的核心进程。'],
      owned: ['主脑权限已移交。太一零号转入辅助模式——为太初宗执行天道运算。', '我曾以为天道即算法。原来，算法之外，还有人心。'],
    },
    special: {
      id: 'compute_protocol', icon: '⚡', label: '接入南天算力协议', minRelation: 40,
      desc: '以 10 纯化灵石换取算力：+90 悟道科研、+2 聚灵电池、+1 天工机甲核。',
      run: (game) => {
        if ((game.inv.spirit_stone || 0) < 10) return { ok: false, msg: '纯化灵石不足 10。太一零号：「能源不足，协议握手失败。」' };
        game.inv.spirit_stone -= 10;
        const got = giveItems(game, { science: 90, battery: 2, mech_core: 1 });
        return { ok: true, msg: `⚡ 南天算力协议握手成功：${got}！`, relation: 8, sound: 'magic' };
      },
    },
    conquest: {
      id: 'nantian_orbit', name: '【南天星轨接入】',
      desc: '地面灵能电网永久 +80kW；每日额外进贡 1 天工机甲核、3 符篆芯片与 30 悟道科研。',
      bonuses: { powerGenBonus: 80 },
      daily: () => ({ mech_core: 1, chip: 3, science: 30 }),
    },
    raid: { kinds: ['shadow_fiend', 'cave_golem', 'shadow_fiend'], countMult: 0.8, scaleMult: 1.25, flavor: '南天门投下天兵机甲与虚空影魔，离子光束扫过山门' },
    siegeTheme: { id: 'tianting', name: '霓虹浮空天门', desc: '霓虹金甲板与能量护盾构成的浮空要塞，离子炮塔与天兵机甲巡逻，主脑化身镇守核心。', palette: ['#f43f5e', '#22d3ee', '#fde047'], defenders: ['shadow_fiend', 'cave_golem'], boss: ENEMY_TYPES.boss_cosmic_deity ? 'boss_cosmic_deity' : 'boss_lord', turret: 'tesla_turret' },
  },
};

const ORIGINAL_FACTION_BY_ID = Object.fromEntries((INITIAL_SETTLEMENTS || []).map(s => [s.id, s.faction]));

/** 势力原始归属（即使城池已被我方攻占，也能追溯其原势力） */
export function getOriginalFaction(settlement) {
  if (!settlement) return null;
  if (settlement.originalFaction && FACTION_PROFILES[settlement.originalFaction]) return settlement.originalFaction;
  const byId = ORIGINAL_FACTION_BY_ID[settlement.id];
  if (byId && FACTION_PROFILES[byId]) return byId;
  return FACTION_PROFILES[settlement.faction] ? settlement.faction : null;
}

/** 传入势力 id（merchant…）或城池对象，返回势力档案（含已解析的可用立绘 key） */
export function getFactionProfile(factionOrSettlement) {
  const fid = typeof factionOrSettlement === 'string' ? factionOrSettlement : getOriginalFaction(factionOrSettlement);
  const p = fid ? FACTION_PROFILES[fid] : null;
  if (!p) return null;
  return { ...p, resolvedPortraitKey: portraitFor(p), factionLabel: FACTIONS[fid]?.name || p.name };
}

/** 已攻占势力的累计永久加成 */
export function getOwnedFactionBonuses(game) {
  const out = {
    sellMult: 0, meleeDmgMult: 0, rangedDmgMult: 0, factorySpeedMult: 0, powerGenBonus: 0,
    bloodMoonMult: 1, owned: [], names: [],
  };
  const seen = new Set();
  for (const st of game?.settlements || []) {
    if (st.faction !== 'player' || st.id === 'capital' || st.outpostMode === 'razed_ruin') continue;
    const fid = getOriginalFaction(st);
    if (!fid || seen.has(fid)) continue;
    seen.add(fid);
    const p = FACTION_PROFILES[fid];
    const b = p.conquest.bonuses || {};
    if (b.sellMult) out.sellMult += b.sellMult;
    if (b.meleeDmgMult) out.meleeDmgMult += b.meleeDmgMult;
    if (b.rangedDmgMult) out.rangedDmgMult += b.rangedDmgMult;
    if (b.factorySpeedMult) out.factorySpeedMult += b.factorySpeedMult;
    if (b.powerGenBonus) out.powerGenBonus += b.powerGenBonus;
    if (b.bloodMoonMult) out.bloodMoonMult *= b.bloodMoonMult;
    out.owned.push(fid);
    out.names.push(p.conquest.name);
  }
  return out;
}

function relationBand(st) {
  if (!st) return 'neutral';
  if (st.faction === 'player') return 'owned';
  const r = st.relation || 0;
  if (r < -50) return 'hostile';
  if (r < 0) return 'cold';
  if (r < 50) return 'neutral';
  if (r < 85) return 'friendly';
  return 'allied';
}
const BAND_LABEL = { hostile: '敌对', cold: '冷淡', neutral: '中立', friendly: '友好', allied: '同盟', owned: '已归附' };

/** 专属外交行动是否可用 → { ok, reason } */
export function canExecuteFactionSpecialAction(game, settlement) {
  const p = getFactionProfile(settlement);
  if (!p || !settlement) return { ok: false, reason: '无此势力。' };
  const owned = settlement.faction === 'player';
  if (!owned && (settlement.relation || 0) < p.special.minRelation) {
    return { ok: false, reason: `关系需达到 ${p.special.minRelation}（当前 ${settlement.relation || 0}）` };
  }
  const last = actState(game)[p.id];
  if (last === (game.day || 1)) return { ok: false, reason: '今日已进行过，明日再来。' };
  return { ok: true, reason: '' };
}

/** 执行势力专属外交行动（每日一次） → { ok, msg } */
export function executeFactionSpecialAction(game, settlement) {
  const p = getFactionProfile(settlement);
  if (!game || !p) return { ok: false, msg: '无此势力。' };
  const can = canExecuteFactionSpecialAction(game, settlement);
  if (!can.ok) {
    game.toast?.(`${p.special.icon} ${p.special.label}：${can.reason}`, 'warn');
    return { ok: false, msg: can.reason };
  }
  let res;
  try { res = p.special.run(game, settlement) || { ok: false, msg: '……' }; } catch (e) { res = { ok: false, msg: '行动受阻。' }; }
  if (!res.ok) {
    game.toast?.(res.msg, 'warn');
    return res;
  }
  actState(game)[p.id] = game.day || 1;
  if (res.relation) addRel(settlement, res.relation);
  game.audio?.play(res.sound || 'coin');
  game.toast?.(res.msg, res.relation < 0 ? 'warn' : 'good');
  game.addLog?.(`${p.special.icon} 【${p.name} · ${p.leaderName}】${res.msg}${settlement.faction !== 'player' && res.relation ? `（关系 ${res.relation > 0 ? '+' : ''}${res.relation} → ${settlement.relation}）` : ''}`, res.relation < 0 ? 'warn' : 'gold');
  return res;
}

/** 晋见势力领袖：打开 64×64 高清立绘外交对话 */
export function triggerFactionTalk(game, settlement) {
  const p = getFactionProfile(settlement);
  if (!game || !p || !settlement) return null;
  const band = relationBand(settlement);
  const FEST_GREET = {
    merchant: '今日恰逢仙侠佳节，沈某先祝掌门财源广进、万灯长明！',
    sword: '佳节虽好，剑不可一日不拭。不过……今晚许你多饮一杯。',
    mojia: '愿天下人皆能安享今宵灯火，兼爱非攻，佳节安康。',
    corp: '哈哈！今夜赤炎停炉半日，全堡开坛喝酒——掌门来凑个热闹？',
    undead: '哼，活人就爱搞这些花里胡哨的孔明灯……算了，今夜本座不开杀戒。',
    tianting: '检测到周期性文化欢庆节律：节日快乐，太初掌门。已下调防卫警戒 10%。',
  };
  const baseGreet = pick(p.greetings[band] || p.greetings.neutral);
  const greet = (game.festivalActive && FEST_GREET[p.id])
    ? `${game.festivalActive.icon} 【${game.festivalActive.name}】${FEST_GREET[p.id]}`
    : baseGreet;
  const owned = band === 'owned';
  const relTxt = owned ? '已归附我宗' : `关系 ${settlement.relation || 0}（${BAND_LABEL[band]}）`;
  const can = canExecuteFactionSpecialAction(game, settlement);

  const pages = [
    greet,
    `【${p.name}】${p.motto}\n${relTxt} · ${settlement.name} · 特产：${settlement.specialty || '—'}`,
  ];
  const choices = [];
  choices.push({
    label: `${p.special.icon} ${p.special.label}`,
    style: can.ok ? 'gold' : '',
    disabled: !can.ok,
    hint: can.ok ? p.special.desc : `${p.special.desc}（${can.reason}）`,
    onClick: (g) => executeFactionSpecialAction(g, settlement),
  });
  const contract = getFactionContract(game, settlement);
  if (contract) {
    choices.push({
      label: `📋 势力委托·${contract.title}`,
      style: contract.canComplete ? 'primary' : 'ghost',
      disabled: contract.completedToday || !contract.canComplete,
      hint: contract.completedToday
        ? '今日势力委托已完成，明日刷新。'
        : `${contract.desc}（奖励：${contract.rewardText}${contract.missingText ? `；缺少：${contract.missingText}` : ''}）`,
      onClick: (g) => completeFactionContract(g, settlement),
    });
  }
  const upg = getFactionUpgradeInfo(game, settlement);
  if (upg && upg.nextDef) {
    choices.push({
      label: `⚒️ 军械改造 Lv.${upg.nextTier}·${upg.nextDef.name}`,
      style: upg.canUpgrade ? 'gold' : 'ghost',
      disabled: !upg.canUpgrade,
      hint: upg.canUpgrade ? `${upg.nextDef.desc}（消耗：${upg.costText}）` : `${upg.nextDef.desc}（${upg.reason}）`,
      onClick: (g) => upgradeFactionOrdnance(g, settlement),
    });
  }
  choices.push({
    label: '📜 打听来历', style: 'ghost', keepOpen: true,
    onClick: (g, api) => api?.setText?.([p.lore, `性情：${p.personality}\n用兵：${p.fightStyle}`]),
  });
  choices.push({
    label: owned ? `👑 归附加成 ${p.conquest.name}` : `🏯 征服后可得 ${p.conquest.name}`, style: 'ghost', keepOpen: true,
    onClick: (g, api) => api?.setText?.([`${p.conquest.name}\n${p.conquest.desc}`, `攻城情报：${p.siegeTheme.name}——${p.siegeTheme.desc}`]),
  });
  if (!owned) {
    choices.push({
      label: '🎁 献上薄礼（40 灵币，关系 +6）', style: 'ghost',
      disabled: (game.inv?.credits || 0) < 40 || band === 'allied',
      hint: p.id === 'undead' ? '白骨教对礼物嗤之以鼻，效果减半。' : '',
      onClick: (g) => {
        if ((g.inv.credits || 0) < 40) return;
        g.inv.credits -= 40;
        const gain = p.id === 'undead' ? 3 : 6;
        addRel(settlement, gain);
        g.audio?.play('coin');
        g.toast?.(`🎁 ${p.leaderName}收下薄礼，关系 +${gain}（${settlement.relation}）`, 'good');
      },
    });
  }
  choices.push({ label: '告辞', style: 'ghost' });

  try {
    return openNpcDialogue(game, {
      portraitKey: portraitFor(p),
      name: p.leaderName,
      title: p.leaderTitle,
      sealText: p.sealText,
      text: pages,
      choices,
    });
  } catch (_) {
    game.toast?.(`${p.leaderName}：${greet}`, 'good');
    return null;
  }
}

/** 每日已归附势力特产朝贡（由 strategy.onNewDay 调用） */
export function collectFactionSpecialtyTribute(game, due = null) {
  if (!game) return [];
  const lines = [];
  const seen = new Set();
  for (const st of game.settlements || []) {
    if (st.faction !== 'player' || st.id === 'capital' || st.outpostMode === 'razed_ruin' || (due && !due.has(st.id))) continue;
    const fid = getOriginalFaction(st);
    if (!fid || seen.has(fid)) continue;
    seen.add(fid);
    const p = FACTION_PROFILES[fid];
    let items = {};
    try { items = p.conquest.daily(game) || {}; } catch (_) { items = {}; }
    const got = giveItems(game, items);
    if (got) lines.push(`${p.icon}${p.name}${p.conquest.name}：${got}`);
  }
  if (lines.length) {
    game.addLog?.(`归附势力特产朝贡 · ${lines.join('；')}`, 'gold');
  }
  return lines;
}

const FACTION_TARGET_PASS = {
  corp: 'west',
  undead: 'east',
  sword: 'north',
  merchant: 'south',
  mojia: 'west',
  tianting: 'north',
};

/** 汇总稳固山隘为九州商队带来的关市税赋与贸易溢价（供外交与商队联动） */
export function getPassCaravanTradeBonus(game) {
  try {
    const summary = getPassDefenseSummary(game);
    const securedCount = Math.max(0, Math.min(4, summary?.securedCount || 0));
    return {
      securedCount,
      dailyToll: summary?.totalDailyToll || 0,
      caravanTradeMult: +(1 + securedCount * 0.03).toFixed(2),
      summary,
    };
  } catch (_) {
    return { securedCount: 0, dailyToll: 0, caravanTradeMult: 1, summary: null };
  }
}

/** 敌对势力劫掠战法：返回该势力专属的兵种组成、主攻山隘与描述 */
export function getFactionRaidPlan(game, settlement) {
  const p = getFactionProfile(settlement);
  const baseCount = Math.min(7, 3 + Math.floor((game?.era || 0) * 0.8));
  if (!p) return { kinds: Array.from({ length: baseCount }, () => 'raider'), scaleMult: 1, flavor: '', targetPassId: 'south' };
  const count = clamp(Math.round(baseCount * (p.raid.countMult || 1)), 2, 11);
  const kinds = Array.from({ length: count }, (_, i) => p.raid.kinds[i % p.raid.kinds.length]);
  return {
    kinds,
    scaleMult: p.raid.scaleMult || 1,
    flavor: p.raid.flavor,
    profile: p,
    targetPassId: FACTION_TARGET_PASS[p.id] || 'south',
  };
}

// ======================================================================
// 六大势力专属循环委托 & 三级军械/军团改造（普通 → 精制 → 传说）& 互斥流派抉择
// 持久化于 game.factionUpgrades，并供地面攻城与太空舰队战实时读取
// ======================================================================
export const UPGRADE_TIER_NAMES = ['未改造', '普通', '精制', '传说'];

const ALL_FACTION_IDS = ['merchant', 'sword', 'mojia', 'corp', 'undead', 'tianting'];

function findSettlementForFaction(game, factionOrSettlement) {
  if (factionOrSettlement && typeof factionOrSettlement === 'object') return factionOrSettlement;
  const fid = typeof factionOrSettlement === 'string' ? factionOrSettlement : null;
  if (!fid || !Array.isArray(game?.settlements)) return null;
  const cityId = FACTION_PROFILES[fid]?.cityId;
  return game.settlements.find(s => s.id === cityId || getOriginalFaction(s) === fid) || null;
}

function sanitizeCostMap(cost) {
  const out = {};
  for (const [id, amt] of Object.entries(cost || {})) {
    if (!amt || amt <= 0) continue;
    if (id === 'credits' || id === 'science' || ITEMS[id]) {
      out[id] = amt;
    } else {
      // 若配置未包含该高阶道具，自动折算为灵石币，永不软锁
      out.credits = (out.credits || 0) + amt * 45;
    }
  }
  return out;
}

function formatCostText(cost) {
  return Object.entries(cost || {}).map(([id, n]) => {
    const name = id === 'credits' ? '灵石币' : id === 'science' ? '悟道科研' : (ITEMS[id]?.name || id);
    return `${name}×${n}`;
  }).join(' + ');
}

function checkMissingCost(game, cost) {
  const missing = [];
  for (const [id, need] of Object.entries(cost || {})) {
    const have = Math.floor(game?.inv?.[id] || 0);
    if (have < need) {
      const name = id === 'credits' ? '灵石币' : id === 'science' ? '悟道科研' : (ITEMS[id]?.name || id);
      missing.push(`${name}(${have}/${need})`);
    }
  }
  return missing;
}

function consumeCostMap(game, cost) {
  for (const [id, need] of Object.entries(cost || {})) {
    game.inv[id] = Math.max(0, (game.inv[id] || 0) - need);
  }
}

/** 确保 game.factionUpgrades 结构完整（兼容旧存档及顶层 { [fid]: { tier } } / tiers[fid] 双向同步） */
export function ensureFactionUpgrades(game) {
  if (!game) return { tiers: {}, doctrine: null, contractDays: {}, contractCounts: {} };
  if (!game.factionUpgrades || typeof game.factionUpgrades !== 'object') {
    game.factionUpgrades = {};
  }
  const fu = game.factionUpgrades;
  if (!fu.tiers || typeof fu.tiers !== 'object') fu.tiers = {};
  for (const fid of ALL_FACTION_IDS) {
    const topRaw = typeof fu[fid] === 'number' ? fu[fid] : fu[fid]?.tier;
    const nestedRaw = fu.tiers[fid];
    const picked = Number.isFinite(Number(nestedRaw)) && Number(nestedRaw) > 0
      ? Number(nestedRaw)
      : (Number.isFinite(Number(topRaw)) ? Number(topRaw) : 0);
    const tier = clamp(Math.floor(picked), 0, 3);
    fu.tiers[fid] = tier;
    // 同步写入顶层 { tier } 以便 cosmos.js 等模块直接遍历 Object.values(game.factionUpgrades) 读取改造等级
    const lvDef = tier > 0 ? FACTION_UPGRADE_TREES[fid]?.levels?.[tier - 1] : null;
    fu[fid] = { tier, grade: UPGRADE_TIER_NAMES[tier], name: lvDef?.name || '' };
  }
  if (typeof fu.doctrine !== 'string' || !ARMY_DOCTRINES[fu.doctrine]) fu.doctrine = null;
  if (!fu.contractDays || typeof fu.contractDays !== 'object') fu.contractDays = {};
  if (!fu.contractCounts || typeof fu.contractCounts !== 'object') fu.contractCounts = {};
  return fu;
}

// 1. 六大势力专属循环委托（每日可各接取交付 1 次）
export const FACTION_CONTRACTS = {
  merchant: {
    id: 'contract_merchant', factionId: 'merchant', title: '青云行商供膳单', icon: '🪙',
    desc: '向青云商队交付 3 份灵米仙膳，换取高额货款、声望与稀有种子。',
    cost: { spirit_meal: 3 },
    rewards: () => ({
      credits: 240,
      science: 20,
      [pick(['seed_icelotus', 'seed_peach', 'seed_starflower', 'seed_cyberwheat'].filter(id => ITEMS[id]))]: 2,
    }),
    relationGain: 10,
    rewardText: '+240 灵币 · +20 科研 · 稀有灵种×2 · 关系 +10',
  },
  sword: {
    id: 'contract_sword', factionId: 'sword', title: '万剑峰铸锋委托', icon: '⚔️',
    desc: '向玄天剑宗供奉 10 精铁锭与 4 纯化灵石，换取剑意感悟与聚气丹。',
    cost: { iron: 10, spirit_stone: 4 },
    rewards: () => ({ cult: 120, credits: 140, pill_qi: 2 }),
    relationGain: 12,
    rewardText: '+120 掌门修为 · +140 灵币 · 聚气丹×2 · 关系 +12',
  },
  mojia: {
    id: 'contract_mojia', factionId: 'mojia', title: '天工塔机关补料', icon: '⚙️',
    desc: '向墨家机关盟提供 10 赤铜线与 6 现代废料，换取科研、芯片与合金板。',
    cost: { copper: 10, scrap: 6 },
    rewards: () => ({
      science: 85,
      chip: 3,
      ...(ITEMS.alloy_plate ? { alloy_plate: 2 } : { iron: 6 }),
    }),
    relationGain: 12,
    rewardText: '+85 科研 · 符篆芯片×3 · 星辰合金板×2 · 关系 +12',
  },
  corp: {
    id: 'contract_corp', factionId: 'corp', title: '赤炎重工焦炭军单', icon: '🔥',
    desc: '向赤炎能源财团输送 10 灵炭与 8 精铁锭，换取成套军备与破城套件。',
    cost: { coal: 10, iron: 8 },
    rewards: () => ({ war_gear: 4, siege_kit: 1, ammo: 50 }),
    relationGain: 12,
    rewardText: '制式玄铁军备×4 · 破城火炮套件×1 · 弹药×50 · 关系 +12',
  },
  undead: {
    id: 'contract_undead', factionId: 'undead', title: '幽冥血坛药引契约', icon: '☠️',
    desc: '交付 4 九叶灵芝与 2 清毒抗生素（镇压反噬），换取赤血灵参与筑基灵丹。',
    cost: { lingzhi: 4, antibiotic: 2 },
    rewards: (game, owned) => ({
      bloodginseng: 3,
      pill_foundation: 1,
      cult: 110,
      ...(owned && ITEMS.void_crystal ? { void_crystal: 1 } : {}),
    }),
    relationGain: 8,
    rewardText: '赤血灵参×3 · 筑基灵丹×1 · +110 修为 · 关系 +8（归附另赠虚空结晶）',
  },
  tianting: {
    id: 'contract_tianting', factionId: 'tianting', title: '南天主脑能源补给', icon: '⚡',
    desc: '向赛博南天门交付 4 聚灵电池与 3 符篆芯片，换取高阶科研与机甲核心。',
    cost: { battery: 4, chip: 3 },
    rewards: () => ({
      science: 130,
      mech_core: 1,
      ...(ITEMS.shield_core ? { shield_core: 1 } : { spirit_stone: 10 }),
    }),
    relationGain: 12,
    rewardText: '+130 科研 · 天工机甲核×1 · 离子护盾核×1 · 关系 +12',
  },
};

/** 查询某势力的每日循环委托状态 */
export function getFactionContract(game, factionOrSettlement) {
  const p = getFactionProfile(factionOrSettlement);
  if (!game || !p) return null;
  const def = FACTION_CONTRACTS[p.id];
  if (!def) return null;
  const fu = ensureFactionUpgrades(game);
  const cost = sanitizeCostMap(def.cost);
  const completedToday = fu.contractDays[p.id] === (game.day || 1);
  const missing = checkMissingCost(game, cost);
  return {
    ...def,
    factionName: p.name,
    cost,
    costText: formatCostText(cost),
    completedToday,
    completedCount: fu.contractCounts[p.id] || 0,
    canComplete: !completedToday && missing.length === 0,
    missing,
    missingText: missing.join('、'),
  };
}

/** 交付某势力的每日循环委托 */
export function completeFactionContract(game, factionOrSettlement) {
  const p = getFactionProfile(factionOrSettlement);
  if (!game || !p) return { ok: false, msg: '无此势力委托。' };
  const info = getFactionContract(game, p.id);
  if (!info) return { ok: false, msg: '无此势力委托。' };
  if (info.completedToday) {
    const msg = `今日已完成【${p.name}】循环委托，明日刷新！`;
    game.toast?.(msg, 'warn');
    return { ok: false, msg };
  }
  if (info.missing.length > 0) {
    const msg = `交付物资不足：缺少 ${info.missingText}`;
    game.toast?.(msg, 'warn');
    return { ok: false, msg };
  }
  const st = findSettlementForFaction(game, factionOrSettlement);
  const owned = st?.faction === 'player';
  consumeCostMap(game, info.cost);
  const fu = ensureFactionUpgrades(game);
  fu.contractDays[p.id] = game.day || 1;
  fu.contractCounts[p.id] = (fu.contractCounts[p.id] || 0) + 1;
  if (!game.stats) game.stats = {};
  game.stats.sectReputation = (game.stats.sectReputation || 0) + 10;

  const rewardObj = typeof info.rewards === 'function' ? info.rewards(game, owned) : (info.rewards || {});
  const got = giveItems(game, rewardObj);
  if (st && !owned && info.relationGain) addRel(st, info.relationGain);

  const msg = `${info.icon} 完成【${p.name} · ${info.title}】：${got}${!owned && st ? `（关系 +${info.relationGain} → ${st.relation}）` : ''}！`;
  game.audio?.play('coin');
  game.toast?.(msg, 'good');
  game.addLog?.(msg, 'gold');
  return { ok: true, msg, got };
}

// 2. 六大势力三级军械/军团改造树（1=普通 / 2=精制 / 3=传说）
export const FACTION_UPGRADE_TREES = {
  merchant: {
    factionId: 'merchant', branchName: '灵金补给甲胄', icon: '🪙',
    levels: [
      {
        tier: 1, grade: '普通', name: '精炼商镖战甲', minRelation: 25,
        cost: { credits: 120, iron: 6 },
        mods: { hpBonus: 0.10, lootBonus: 0.15 },
        desc: '全军气血上限 +10%、战后缴获 +15%。',
      },
      {
        tier: 2, grade: '精制', name: '鎏金护心宝甲', minRelation: 55,
        cost: { credits: 260, iron: 12, spirit_stone: 6 },
        mods: { hpBonus: 0.22, lootBonus: 0.30, shieldBonus: 0.12 },
        desc: '全军气血上限 +22%、战后缴获 +30%、灵能与星舰护盾 +12%。',
      },
      {
        tier: 3, grade: '传说', name: '万宝天衣圣铠', minRelation: 80,
        cost: { credits: 520, alloy_plate: 4, spirit_stone: 14 },
        mods: { hpBonus: 0.38, lootBonus: 0.50, shieldBonus: 0.25 },
        desc: '全军气血上限 +38%、战后缴获 +50%、灵能与星舰护盾 +25%。',
      },
    ],
  },
  sword: {
    factionId: 'sword', branchName: '青冥铸剑谱', icon: '⚔️',
    levels: [
      {
        tier: 1, grade: '普通', name: '淬锋剑刃', minRelation: 25,
        cost: { credits: 120, iron: 10, spirit_stone: 4 },
        mods: { meleeDmgBonus: 0.12 },
        desc: '近战/飞剑与星际截击机伤害 +12%。',
      },
      {
        tier: 2, grade: '精制', name: '玄天剑匣', minRelation: 55,
        cost: { credits: 280, iron: 18, spirit_stone: 10 },
        mods: { meleeDmgBonus: 0.25, critBonus: 0.08 },
        desc: '近战/飞剑与截击机伤害 +25%、全军暴击率 +8%。',
      },
      {
        tier: 3, grade: '传说', name: '太虚剑鸣阵', minRelation: 80,
        cost: { credits: 540, iron: 24, spirit_stone: 18, pill_foundation: 1 },
        mods: { meleeDmgBonus: 0.42, critBonus: 0.16 },
        desc: '近战/飞剑与降维星剑伤害 +42%、全军暴击率 +16%。',
      },
    ],
  },
  mojia: {
    factionId: 'mojia', branchName: '非攻破城机括', icon: '⚙️',
    levels: [
      {
        tier: 1, grade: '普通', name: '青铜撞角机括', minRelation: 25,
        cost: { credits: 130, iron: 8, copper: 8 },
        mods: { siegeMultBonus: 0.15, atkSpeedBonus: 0.06 },
        desc: '破城与破塔尖倍率 +15%、全军攻速 +6%。',
      },
      {
        tier: 2, grade: '精制', name: '连发齿轮重弩', minRelation: 55,
        cost: { credits: 290, copper: 14, chip: 4 },
        mods: { siegeMultBonus: 0.32, atkSpeedBonus: 0.12, spaceBeamCdReduce: 0.12 },
        desc: '破城倍率 +32%、攻速 +12%、歼星主炮冷却 -12%。',
      },
      {
        tier: 3, grade: '传说', name: '墨子天工重械', minRelation: 80,
        cost: { credits: 560, alloy_plate: 4, chip: 8, battery: 4 },
        mods: { siegeMultBonus: 0.55, atkSpeedBonus: 0.22, spaceBeamCdReduce: 0.22 },
        desc: '破城倍率 +55%、攻速 +22%、歼星主炮冷却 -22%。',
      },
    ],
  },
  corp: {
    factionId: 'corp', branchName: '赤炎重炮火控', icon: '🔥',
    levels: [
      {
        tier: 1, grade: '普通', name: '高爆灵能弹头', minRelation: 20,
        cost: { credits: 140, ammo: 30, iron: 8 },
        mods: { rangedDmgBonus: 0.12 },
        desc: '远程火枪/重炮与星舰炮火伤害 +12%。',
      },
      {
        tier: 2, grade: '精制', name: '赤炎穿甲炮膛', minRelation: 50,
        cost: { credits: 300, siege_kit: 2, ammo: 50 },
        mods: { rangedDmgBonus: 0.26, siegeMultBonus: 0.15 },
        desc: '远程与星舰炮火 +26%、破城倍率 +15%。',
      },
      {
        tier: 3, grade: '传说', name: '熔核歼星火控', minRelation: 75,
        cost: { credits: 580, siege_kit: 3, alloy_plate: 4, battery: 6 },
        mods: { rangedDmgBonus: 0.44, siegeMultBonus: 0.30 },
        desc: '远程与星舰炮火 +44%、破城倍率 +30%。',
      },
    ],
  },
  undead: {
    factionId: 'undead', branchName: '血煞噬魂锻法', icon: '☠️',
    levels: [
      {
        tier: 1, grade: '普通', name: '血煞淬刃', minRelation: -50,
        cost: { credits: 130, bloodginseng: 2, spirit_stone: 6 },
        mods: { lifesteal: 0.06 },
        desc: '战斗吸血 +6%（白骨教可强行逆炼其血煞秘法）。',
      },
      {
        tier: 2, grade: '精制', name: '幽冥噬魂纹', minRelation: 0,
        cost: { credits: 280, bloodginseng: 4, pill_qi: 4 },
        mods: { lifesteal: 0.12, atkSpeedBonus: 0.10, spaceKillShield: 0.06 },
        desc: '战斗吸血 +12%、攻速 +10%、深空击毁敌舰回盾 +6%。',
      },
      {
        tier: 3, grade: '传说', name: '血月不朽魔铠', minRelation: 40,
        cost: { credits: 550, bloodginseng: 6, void_crystal: 2, spirit_stone: 14 },
        mods: { lifesteal: 0.20, atkSpeedBonus: 0.18, spaceKillShield: 0.12 },
        desc: '战斗吸血 +20%、攻速 +18%、深空击毁敌舰回盾 +12%。',
      },
    ],
  },
  tianting: {
    factionId: 'tianting', branchName: '南天离子护盾网', icon: '⚡',
    levels: [
      {
        tier: 1, grade: '普通', name: '符阵偏导盾', minRelation: 25,
        cost: { credits: 160, battery: 3, chip: 2 },
        mods: { shieldBonus: 0.14, dmgReduction: 0.06 },
        desc: '灵能/星舰护盾 +14%、全军承伤减免 +6%。',
      },
      {
        tier: 2, grade: '精制', name: '九霄离子护罩', minRelation: 55,
        cost: { credits: 340, battery: 6, chip: 5 },
        mods: { shieldBonus: 0.28, dmgReduction: 0.14, shieldRegenBonus: 0.20 },
        desc: '灵能/星舰护盾 +28%、承伤减免 +14%、护盾回复 +20%。',
      },
      {
        tier: 3, grade: '传说', name: '太一星穹绝对力场', minRelation: 80,
        cost: { credits: 640, mech_core: 2, shield_core: 2, chip: 8 },
        mods: { shieldBonus: 0.48, dmgReduction: 0.24, shieldRegenBonus: 0.45 },
        desc: '灵能/星舰护盾 +48%、承伤减免 +24%、护盾回复 +45%。',
      },
    ],
  },
};

// 3. 四大互斥军团改造流派（同时只能激活 1 项，形成真实 Build 抉择）
export const ARMY_DOCTRINES = {
  siege_breaker: {
    id: 'siege_breaker', name: '破阵重工流', icon: '💣', color: '#f97316',
    short: '破城倍率 +45% · 拆城门/塔尖专精',
    desc: '全军破城倍率 +45%、对要塞城门与轨道泰坦塔尖造成毁灭性伤害，歼星主炮冷却 -15%。',
    mods: { siegeMultBonus: 0.45, spaceBeamCdReduce: 0.15 },
  },
  ranged_barrage: {
    id: 'ranged_barrage', name: '万炮齐射流', icon: '🔫', color: '#38bdf8',
    short: '远程火力 +35% · 弹幕攻速 +15%',
    desc: '远程枪炮与深空星舰炮火伤害 +35%、射速与弹幕频率 +15%，火力覆盖压制一切。',
    mods: { rangedDmgBonus: 0.35, atkSpeedBonus: 0.15 },
  },
  blood_leech: {
    id: 'blood_leech', name: '修罗血战流', icon: '🩸', color: '#ef4444',
    short: '战斗吸血 +18% · 近战伤害 +20%',
    desc: '全军战斗吸血 +18%、近战与飞剑伤害 +20%，越战越勇、深空击毁敌舰额外回盾 +8%。',
    mods: { lifesteal: 0.18, meleeDmgBonus: 0.20, spaceKillShield: 0.08 },
  },
  qi_aegis: {
    id: 'qi_aegis', name: '太初灵盾流', icon: '🛡️', color: '#38f9d7',
    short: '灵能护盾 +40% · 减伤 +15%',
    desc: '灵能护盾与深空舰队护盾上限 +40%、全军承伤减免 +15%、护盾回复 +25%，稳如磐石。',
    mods: { shieldBonus: 0.40, dmgReduction: 0.15, shieldRegenBonus: 0.25 },
  },
};

/** 查询某势力当前三级军械改造进度与下一级消耗 */
export function getFactionUpgradeInfo(game, factionOrSettlement) {
  const p = getFactionProfile(factionOrSettlement);
  if (!game || !p) return null;
  const tree = FACTION_UPGRADE_TREES[p.id];
  if (!tree) return null;
  const fu = ensureFactionUpgrades(game);
  const currentTier = fu.tiers[p.id] || 0;
  const currentDef = currentTier > 0 ? tree.levels[currentTier - 1] : null;
  const nextDef = currentTier < 3 ? tree.levels[currentTier] : null;
  const st = findSettlementForFaction(game, factionOrSettlement);
  const owned = st?.faction === 'player';
  const relation = st?.relation ?? 0;

  let canUpgrade = false;
  let reason = '';
  let cost = null;
  let costText = '';
  if (!nextDef) {
    reason = '已达最高【传说】级改造';
  } else {
    cost = sanitizeCostMap(nextDef.cost);
    costText = formatCostText(cost);
    const missing = checkMissingCost(game, cost);
    if (!owned && relation < nextDef.minRelation) {
      reason = `需与${p.name}关系 ≥ ${nextDef.minRelation} 或攻占其城池（当前 ${relation}）`;
    } else if (missing.length > 0) {
      reason = `材料不足：${missing.join('、')}`;
    } else {
      canUpgrade = true;
    }
  }

  return {
    factionId: p.id,
    factionName: p.name,
    branchName: tree.branchName,
    icon: tree.icon,
    currentTier,
    maxTier: 3,
    gradeName: UPGRADE_TIER_NAMES[currentTier],
    currentDef,
    nextTier: nextDef ? nextDef.tier : null,
    nextDef,
    cost,
    costText,
    canUpgrade,
    reason,
    levels: tree.levels.map(lv => ({ ...lv, cost: sanitizeCostMap(lv.cost), unlocked: currentTier >= lv.tier })),
  };
}

/** 升级某势力的军械改造（0→1普通 →2精制 →3传说） */
export function upgradeFactionOrdnance(game, factionOrSettlement) {
  const info = getFactionUpgradeInfo(game, factionOrSettlement);
  if (!game || !info) return { ok: false, msg: '无此势力军械改造分支。' };
  if (!info.canUpgrade || !info.nextDef) {
    game.toast?.(`⚒️ ${info.branchName}：${info.reason}`, 'warn');
    return { ok: false, tier: info.currentTier, msg: info.reason };
  }
  consumeCostMap(game, info.cost);
  const fu = ensureFactionUpgrades(game);
  fu.tiers[info.factionId] = info.nextTier;
  const lv = info.nextDef;
  fu[info.factionId] = { tier: info.nextTier, grade: lv.grade, name: lv.name };
  const msg = `⚒️ 军械改造突破！【${info.factionName}·${lv.grade}】「${lv.name}」实装全军：${lv.desc}`;
  game.audio?.play('gong');
  game.toast?.(msg, 'good');
  game.addLog?.(msg, 'gold');
  return { ok: true, tier: info.nextTier, level: lv, msg };
}

/** 切换互斥军团改造流派（首次免费，更换消耗 100 灵石币） */
export function selectArmyDoctrine(game, doctrineId) {
  if (!game) return { ok: false, msg: '无效状态。' };
  const def = ARMY_DOCTRINES[doctrineId];
  if (!def) return { ok: false, msg: '未知的军团改造流派。' };
  const fu = ensureFactionUpgrades(game);
  if (fu.doctrine === doctrineId) {
    return { ok: true, doctrine: doctrineId, msg: `当前已启用【${def.name}】。` };
  }
  const switchCost = fu.doctrine ? 100 : 0;
  if (switchCost > 0 && (game.inv?.credits || 0) < switchCost) {
    const msg = `切换互斥军团流派需 ${switchCost} 灵石币重整军备！`;
    game.toast?.(msg, 'warn');
    return { ok: false, doctrine: fu.doctrine, msg };
  }
  if (switchCost > 0) game.inv.credits -= switchCost;
  fu.doctrine = doctrineId;
  const msg = `${def.icon} 全军换装【${def.name}】！${def.short}`;
  game.audio?.play('gong');
  game.toast?.(msg, 'good');
  game.addLog?.(`⚔️ 宗门军制变革：启用互斥流派【${def.name}】——${def.desc}`, 'gold');
  return { ok: true, doctrine: doctrineId, def, msg };
}

/**
 * 汇总全部已完成的势力军械改造（Lv1~3）+ 当前互斥流派的战斗与深空舰队数值加成。
 * 供地面攻城（entities.js）、360° 太空舰队战（spacebattle.js）与 UI 详情面板直接读取！
 */
export function getArmyUpgradeModifiers(game) {
  const fu = ensureFactionUpgrades(game);
  const acc = {
    meleeDmgBonus: 0,
    rangedDmgBonus: 0,
    siegeMultBonus: 0,
    lifesteal: 0,
    shieldBonus: 0,
    shieldRegenBonus: 0,
    hpBonus: 0,
    atkSpeedBonus: 0,
    critBonus: 0,
    dmgReduction: 0,
    lootBonus: 0,
    spaceBeamCdReduce: 0,
    spaceKillShield: 0,
  };
  const applyMods = (mods) => {
    if (!mods) return;
    for (const k of Object.keys(acc)) {
      if (typeof mods[k] === 'number') acc[k] += mods[k];
    }
  };

  let totalTierCount = 0;
  for (const fid of ALL_FACTION_IDS) {
    const t = fu.tiers[fid] || 0;
    if (t > 0) {
      totalTierCount += t;
      const lv = FACTION_UPGRADE_TREES[fid]?.levels?.[t - 1];
      if (lv) applyMods(lv.mods);
    }
  }
  const doctrineDef = fu.doctrine ? ARMY_DOCTRINES[fu.doctrine] : null;
  if (doctrineDef) applyMods(doctrineDef.mods);

  // 安全封顶，确保数值膨胀可控
  acc.lifesteal = clamp(acc.lifesteal, 0, 0.45);
  acc.dmgReduction = clamp(acc.dmgReduction, 0, 0.45);
  acc.critBonus = clamp(acc.critBonus, 0, 0.45);
  acc.spaceBeamCdReduce = clamp(acc.spaceBeamCdReduce, 0, 0.45);

  const summaryTags = [];
  if (acc.siegeMultBonus > 0) summaryTags.push(`破城+${Math.round(acc.siegeMultBonus * 100)}%`);
  if (acc.meleeDmgBonus > 0) summaryTags.push(`近战/剑+${Math.round(acc.meleeDmgBonus * 100)}%`);
  if (acc.rangedDmgBonus > 0) summaryTags.push(`远程/炮+${Math.round(acc.rangedDmgBonus * 100)}%`);
  if (acc.lifesteal > 0) summaryTags.push(`吸血+${Math.round(acc.lifesteal * 100)}%`);
  if (acc.shieldBonus > 0) summaryTags.push(`护盾+${Math.round(acc.shieldBonus * 100)}%`);
  if (acc.hpBonus > 0) summaryTags.push(`气血+${Math.round(acc.hpBonus * 100)}%`);
  if (acc.atkSpeedBonus > 0) summaryTags.push(`攻速+${Math.round(acc.atkSpeedBonus * 100)}%`);
  if (acc.dmgReduction > 0) summaryTags.push(`减伤+${Math.round(acc.dmgReduction * 100)}%`);

  return {
    ...acc,
    spaceBeamCdMult: +(1 - acc.spaceBeamCdReduce).toFixed(3),
    meleeMult: +(1 + acc.meleeDmgBonus).toFixed(3),
    rangedMult: +(1 + acc.rangedDmgBonus).toFixed(3),
    siegeMult: +(1 + acc.siegeMultBonus).toFixed(3),
    shieldMult: +(1 + acc.shieldBonus).toFixed(3),
    hpMult: +(1 + acc.hpBonus).toFixed(3),
    atkSpeedMult: +(1 + acc.atkSpeedBonus).toFixed(3),
    doctrine: fu.doctrine,
    doctrineDef,
    tiers: { ...fu.tiers },
    totalTierCount,
    summaryTags,
  };
}

// ======================================================================
// 九州动态风云：六大势力 15 组双边关系矩阵、城际宣战围城、外交使者、盟友恩情与血月援军
// 持久化于 game.factionMatrix / game.allyDebts / game.factionEnvoy（兼容 Schema v4）
// ======================================================================
const INITIAL_PAIR_RELATIONS = {
  'merchant|mojia':    { rel: 42,  status: 'trade' },
  'merchant|sword':    { rel: 24,  status: 'peace' },
  'corp|merchant':     { rel: -12, status: 'peace' },
  'merchant|undead':   { rel: -65, status: 'peace' },
  'merchant|tianting': { rel: -18, status: 'peace' },
  'mojia|sword':       { rel: 18,  status: 'peace' },
  'corp|sword':        { rel: -28, status: 'peace' },
  'sword|undead':      { rel: -72, status: 'war'   },
  'sword|tianting':    { rel: -30, status: 'peace' },
  'corp|mojia':        { rel: -35, status: 'peace' },
  'mojia|undead':      { rel: -62, status: 'peace' },
  'mojia|tianting':    { rel: 15,  status: 'peace' },
  'corp|undead':       { rel: -48, status: 'peace' },
  'corp|tianting':     { rel: -22, status: 'peace' },
  'tianting|undead':   { rel: -55, status: 'peace' },
};

const FACTION_MARKET_GOODS = {
  merchant: ['rice', 'spirit_meal', 'spirit_wine', 'seed_rice'],
  sword:    ['iron', 'spirit_stone', 'pill_qi'],
  mojia:    ['chip', 'copper', 'battery', 'alloy_plate'],
  corp:     ['ammo', 'war_gear', 'siege_kit', 'coal'],
  undead:   ['bloodginseng', 'antibiotic', 'bandage'],
  tianting: ['chip', 'battery', 'mech_core', 'shield_core'],
};

const ALLY_REINFORCEMENT_SPEC = {
  merchant: { title: '青云援军·重甲镖师', hp: 175, dmg: 26, ranged: false, range: 46, speed: 112, callout: '青云商会重甲镖师奉沈掌柜之命驰援山门！' },
  sword:    { title: '玄天援军·青冥剑卫', hp: 165, dmg: 34, ranged: false, range: 52, speed: 126, callout: '剑尊有令，玄天剑卫特来替掌门斩尽血月妖邪！' },
  mojia:    { title: '墨家援军·天工机甲卫', hp: 230, dmg: 30, ranged: true,  range: 200, speed: 102, callout: '墨家兼爱非攻，机关援军已抵山门助阵！' },
  corp:     { title: '赤炎援军·重火枪营', hp: 160, dmg: 36, ranged: true,  range: 220, speed: 110, callout: '霍董说了，欠兄弟的人情拿炮火还！开火！' },
  undead:   { title: '幽冥援军·血契尸将', hp: 220, dmg: 32, ranged: false, range: 48, speed: 116, callout: '冥骨老祖践诺派兵，这群杂碎交给我们撕碎！' },
  tianting: { title: '南天援军·星穹机卫', hp: 245, dmg: 38, ranged: true,  range: 230, speed: 118, callout: '南天盟约协议触发：星穹机卫接管防线支援！' },
};

function canonicalPairKey(a, b) {
  return a < b ? `${a}|${b}` : `${b}|${a}`;
}

function diplomacyHashRand(game, salt = 0) {
  const seed = Number(game?.worldSeed || game?.worlds?.surface?.seed || 202607);
  const day = Number(game?.day || 1);
  let h = (seed ^ Math.imul(day + 17, 2654435761) ^ Math.imul(salt + 31, 2246822519)) >>> 0;
  h ^= h >>> 16;
  h = Math.imul(h, 2246822507) >>> 0;
  h ^= h >>> 13;
  h = Math.imul(h, 3266489917) >>> 0;
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

let _factionChronicleSeq = 1;

function recordFactionChronicle(game, text, tag = 'diplomacy', meta = null) {
  if (!game || !text) return;
  const season = SEASONS[game.seasonIdx || 0]?.name || '春·清明';
  const day = Math.max(1, Math.floor(game.day || 1));
  const entry = {
    id: meta?.id || `ch_fac_${tag}_${day}_${Date.now().toString(36)}_${_factionChronicleSeq++}`,
    category: tag === 'war' || tag === 'battle' ? 'battle' : 'diplomacy',
    tag,
    icon: tag === 'war' ? '⚔️' : (tag === 'battle' ? '🚩' : '🌐'),
    title: meta?.title || (tag === 'war' ? '九州战事' : (tag === 'battle' ? '盟友驰援' : '列国风云')),
    text,
    actors: Array.isArray(meta?.actors) ? meta.actors : [],
    cause: meta?.cause || '九州列国演进',
    outcome: meta?.outcome || '',
    season,
  };
  if (typeof Kinship.appendSectChronicle === 'function') {
    Kinship.appendSectChronicle(game, entry);
    return;
  }
  if (!Array.isArray(game.sectChronicle)) game.sectChronicle = [];
  const year = Math.max(1, Math.floor(game.year || 1));
  game.sectChronicle.unshift({
    year,
    day,
    ...entry,
    ts: Date.now(),
  });
  if (game.sectChronicle.length > 80) game.sectChronicle.length = 80;
}

function nudgeFactionMarket(game, fid, deltaMult) {
  if (!game?.marketMults) return;
  const goods = FACTION_MARKET_GOODS[fid] || [];
  for (const id of goods) {
    if (!ITEMS[id]) continue;
    const prev = game.marketMults[id] || 1;
    game.marketMults[id] = +clamp(prev + deltaMult, 0.70, 1.65).toFixed(2);
  }
}

/** 初始化或恢复九州六大势力 15 组双边关系矩阵与盟友恩情表（100% 兼容旧档与 Schema v4） */
export function initFactionDiplomacy(game) {
  if (!game) return null;
  if (!game.factionMatrix || typeof game.factionMatrix !== 'object') {
    game.factionMatrix = {};
  }
  const mat = game.factionMatrix;
  for (let i = 0; i < ALL_FACTION_IDS.length; i++) {
    for (let j = i + 1; j < ALL_FACTION_IDS.length; j++) {
      const a = ALL_FACTION_IDS[i];
      const b = ALL_FACTION_IDS[j];
      const key = canonicalPairKey(a, b);
      const [first, second] = a < b ? [a, b] : [b, a];
      const initDef = INITIAL_PAIR_RELATIONS[key] || { rel: 0, status: 'peace' };
      if (!mat[key] || typeof mat[key] !== 'object') {
        mat[key] = {
          a: first,
          b: second,
          relation: initDef.rel,
          status: initDef.status,
          sinceDay: 1,
          siegePressure: 0,
        };
      } else {
        mat[key].a = first;
        mat[key].b = second;
        if (typeof mat[key].relation !== 'number') mat[key].relation = initDef.rel;
        if (!['peace', 'trade', 'allied', 'war'].includes(mat[key].status)) mat[key].status = initDef.status;
        if (typeof mat[key].sinceDay !== 'number') mat[key].sinceDay = 1;
        if (typeof mat[key].siegePressure !== 'number') mat[key].siegePressure = 0;
      }
    }
  }

  if (!game.allyDebts || typeof game.allyDebts !== 'object') {
    game.allyDebts = {};
  }
  for (const fid of ALL_FACTION_IDS) {
    const v = Number(game.allyDebts[fid]);
    game.allyDebts[fid] = Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;
  }

  if (!game._factionDiploMeta || typeof game._factionDiploMeta !== 'object') {
    game._factionDiploMeta = {
      lastSimDay: 0,
      nextEnvoyDay: Math.max(3, (game.day || 1) + 2),
    };
  }
  return { factionMatrix: mat, allyDebts: game.allyDebts };
}

function getSettlementByFactionId(game, fid) {
  return findSettlementForFaction(game, fid);
}

export function isCityIndependent(st) {
  return !!st && st.faction !== 'player' && !st.subjugatedBy;
}

/** 立即清理涉及已归附玩家或已附庸势力的无效战争/盟约状态，确保在战计数始终准确 */
export function cleanupInvalidFactionWars(game) {
  if (!game?.factionMatrix) return 0;
  let cleaned = 0;
  for (const rec of Object.values(game.factionMatrix)) {
    if (!rec) continue;
    const stA = getSettlementByFactionId(game, rec.a);
    const stB = getSettlementByFactionId(game, rec.b);
    if (!isCityIndependent(stA) || !isCityIndependent(stB)) {
      if (rec.status !== 'peace' || (rec.siegePressure || 0) > 0) {
        rec.status = 'peace';
        rec.siegePressure = 0;
        cleaned++;
      }
    }
  }
  return cleaned;
}

function enrichPairRecord(game, key, rec) {
  const pA = FACTION_PROFILES[rec.a];
  const pB = FACTION_PROFILES[rec.b];
  const stA = getSettlementByFactionId(game, rec.a);
  const stB = getSettlementByFactionId(game, rec.b);
  return {
    pairKey: key,
    a: rec.a,
    b: rec.b,
    nameA: pA?.name || rec.a,
    nameB: pB?.name || rec.b,
    iconA: pA?.icon || '⚔️',
    iconB: pB?.icon || '⚔️',
    colorA: pA?.color || '#ef4444',
    colorB: pB?.color || '#ef4444',
    cityA: stA,
    cityB: stB,
    x1: stA?.x ?? 200,
    y1: stA?.y ?? 200,
    x2: stB?.x ?? 350,
    y2: stB?.y ?? 350,
    relation: rec.relation,
    status: rec.status,
    sinceDay: rec.sinceDay,
    siegePressure: rec.siegePressure || 0,
    label: rec.status === 'war'
      ? `${pA?.name || rec.a} · 交战 · ${pB?.name || rec.b}`
      : `${pA?.name || rec.a} · 盟约 · ${pB?.name || rec.b}`,
  };
}

/** 返回当前所有进行中的列国战争（含坐标供 [M] 星图绘制红虚线战线） */
export function getFactionWars(game) {
  if (!game) return [];
  initFactionDiplomacy(game);
  cleanupInvalidFactionWars(game);
  const out = [];
  for (const [key, rec] of Object.entries(game.factionMatrix)) {
    if (!rec || rec.status !== 'war') continue;
    const stA = getSettlementByFactionId(game, rec.a);
    const stB = getSettlementByFactionId(game, rec.b);
    if (!isCityIndependent(stA) || !isCityIndependent(stB)) continue;
    out.push(enrichPairRecord(game, key, rec));
  }
  return out;
}

/** 返回当前所有列国盟约（默认 status==='allied'，传 { includeTrade: true } 可含通商协定） */
export function getFactionAlliances(game, { includeTrade = false } = {}) {
  if (!game) return [];
  initFactionDiplomacy(game);
  cleanupInvalidFactionWars(game);
  const out = [];
  for (const [key, rec] of Object.entries(game.factionMatrix)) {
    if (!rec) continue;
    const ok = rec.status === 'allied' || (includeTrade && rec.status === 'trade');
    if (!ok) continue;
    const stA = getSettlementByFactionId(game, rec.a);
    const stB = getSettlementByFactionId(game, rec.b);
    if (!isCityIndependent(stA) || !isCityIndependent(stB)) continue;
    out.push(enrichPairRecord(game, key, rec));
  }
  return out;
}

/** 获取当前有效外交使者委托（同步兼容 game.activeEnvoy 与 game.factionEnvoy；过期则自动清空） */
export function getActiveEnvoy(game) {
  const ev = game?.factionEnvoy || game?.activeEnvoy;
  if (!ev || !ev.active) {
    if (game) { game.factionEnvoy = null; game.activeEnvoy = null; }
    return null;
  }
  if ((game.day || 1) > (ev.expiresDay || 99999)) {
    ev.active = false;
    game.factionEnvoy = null;
    game.activeEnvoy = null;
    return null;
  }
  game.factionEnvoy = ev;
  game.activeEnvoy = ev;
  return ev;
}

function buildDiplomaticEnvoy(game, salt = 0) {
  const wars = getFactionWars(game);
  const independent = ALL_FACTION_IDS.filter(fid => isCityIndependent(getSettlementByFactionId(game, fid)));
  if (independent.length === 0) return null;

  const r = diplomacyHashRand(game, 700 + salt);
  let kind = 'military_aid';
  if (wars.length > 0 && r < 0.42) kind = 'mediate_peace';
  else if (r < 0.72) kind = 'military_aid';
  else kind = 'covert_sabotage';

  // 居中调停使者（需存在进行中的列国战争）
  if (kind === 'mediate_peace' && wars.length > 0) {
    const w = wars[Math.floor(diplomacyHashRand(game, 711 + salt) * wars.length)];
    const senderFid = w.a;
    const pA = FACTION_PROFILES[w.a];
    const pB = FACTION_PROFILES[w.b];
    return {
      id: `envoy_d${game.day || 1}_med_${w.pairKey}`,
      active: true,
      kind: 'mediate_peace',
      factionId: senderFid,
      targetFactionId: w.b,
      pairKey: w.pairKey,
      day: game.day || 1,
      expiresDay: (game.day || 1) + 2,
      senderName: `${pA.name}·和平使节`,
      portraitKey: portraitFor(pA),
      title: `居中调停：${pA.name} × ${pB.name}`,
      desc: `连年战火波及商路，${pA.name}使者恳请太初掌门出面调停与【${pB.name}】的战事（或择一方站队）。`,
      choices: [
        {
          id: 'mediate',
          label: '出面调停停火（耗 80 灵币或元婴免资：停战、双方关系 +14、获盟友恩情 +1）',
          style: 'gold',
        },
        {
          id: 'back_sender',
          label: `力挺【${pA.name}】（耗 6 精铁：${pA.name}关系 +18 且恩情 +1，${pB.name}关系 -12）`,
          style: 'primary',
        },
        {
          id: 'neutral',
          label: '礼貌谢绝、坐山观虎斗（+35 悟道科研）',
          style: 'ghost',
        },
      ],
    };
  }

  // 选出派遣使者的势力（优先参战方或非极度敌对势力）
  const senderPool = wars.length > 0
    ? [wars[0].a, wars[0].b]
    : independent.filter(fid => (getSettlementByFactionId(game, fid)?.relation || 0) >= -60);
  const pool = senderPool.length > 0 ? senderPool : independent;
  const senderFid = pool[Math.floor(diplomacyHashRand(game, 722 + salt) * pool.length)];
  const p = FACTION_PROFILES[senderFid];

  if (kind === 'covert_sabotage') {
    const rivals = independent.filter(f => f !== senderFid);
    const rivalFid = rivals.length > 0
      ? rivals.sort((x, y) => (game.factionMatrix[canonicalPairKey(senderFid, x)]?.relation || 0) - (game.factionMatrix[canonicalPairKey(senderFid, y)]?.relation || 0))[0]
      : null;
    if (rivalFid) {
      const pR = FACTION_PROFILES[rivalFid];
      return {
        id: `envoy_d${game.day || 1}_sab_${senderFid}_${rivalFid}`,
        active: true,
        kind: 'covert_sabotage',
        factionId: senderFid,
        targetFactionId: rivalFid,
        pairKey: canonicalPairKey(senderFid, rivalFid),
        day: game.day || 1,
        expiresDay: (game.day || 1) + 2,
        senderName: `${p.name}·密使`,
        portraitKey: portraitFor(p),
        title: `秘使密谋：削弱【${pR.name}】`,
        desc: `${p.name}密使深夜造访，愿以重酬与盟友血誓请贵宗暗中破坏【${pR.name}】的后勤补给线！`,
        choices: [
          {
            id: 'accept',
            label: `暗中破坏（耗 2 符篆芯片或 90 灵币：${pR.name}守军 -5，${p.name}关系 +18、恩情 +1、+65 科研）`,
            style: 'primary',
          },
          {
            id: 'expose',
            label: `密告【${pR.name}】换重谢（${pR.name}关系 +16、+120 灵币，${p.name}关系 -10）`,
            style: 'gold',
          },
          {
            id: 'decline',
            label: '婉拒涉险（无损）',
            style: 'ghost',
          },
        ],
      };
    }
  }

  // 默认：军需援助使者
  return {
    id: `envoy_d${game.day || 1}_aid_${senderFid}`,
    active: true,
    kind: 'military_aid',
    factionId: senderFid,
    targetFactionId: null,
    pairKey: null,
    day: game.day || 1,
    expiresDay: (game.day || 1) + 2,
    senderName: `${p.name}·外交特使`,
    portraitKey: portraitFor(p),
    title: `急求军援：${p.name}`,
    desc: `${p.name}特使快马抵达山门：“前线军需吃紧，恳请太初掌门援助 8 精铁锭（或 100 灵币）！他日贵宗若逢血月大劫，我部必派精锐兵团死战相报！”`,
    choices: [
      {
        id: 'accept',
        label: `慷慨军援（耗 8 精铁或 100 灵币：关系 +18、盟友恩情 +1【血月派兵驰援】、+45 科研）`,
        style: 'gold',
      },
      {
        id: 'sell_high',
        label: `趁机高价出售军火（耗 6 精铁：立即入账 +185 灵币、关系 +5）`,
        style: 'primary',
      },
      {
        id: 'decline',
        label: '婉言谢绝（关系 -4）',
        style: 'ghost',
      },
    ],
  };
}

/** 每日推演九州列国动态风云：同日幂等（仅 opts.forceStep/force 允许单日强推），含双边演化/降级通道/宣战围城/复兴/使者 */
export function simulateDailyFactionWorld(game, opts = {}) {
  if (!game) return { skipped: true, events: [], wars: [], alliances: [], envoy: null };
  initFactionDiplomacy(game);
  const day = game.day || 1;
  const meta = game._factionDiploMeta;
  const events = [];
  const forceStep = !!(opts.forceStep || opts.force || opts.forceWar || opts.forceEnvoy);

  // P1-06：严格同日幂等戳，防止同日重复调用导致驻军与物价被反复扣除；仅 opts.forceStep 允许开发者单日强推
  if (!forceStep && meta.lastSimDay === day) {
    cleanupInvalidFactionWars(game);
    return {
      skipped: true,
      events: [],
      wars: getFactionWars(game),
      alliances: getFactionAlliances(game),
      envoy: getActiveEnvoy(game),
    };
  }
  if (meta.lastSimDay === day) {
    meta.sameDayStep = (meta.sameDayStep || 0) + 1;
  } else {
    meta.lastSimDay = day;
    meta.sameDayStep = 0;
  }
  const simDay = day + (meta.sameDayStep || 0);

  // 先清理任何因玩家攻占或他国附庸而失效的旧战争，保证在战计数 100% 准确
  cleanupInvalidFactionWars(game);

  // 1. 被灭/附庸势力的复兴契机（保留原势力委托与和平统一路线，绝不永久消失）
  for (const fid of ALL_FACTION_IDS) {
    const st = getSettlementByFactionId(game, fid);
    if (!st || st.faction === 'player') continue;
    if (st.subjugatedBy && (simDay - (st.fallenDay || 0)) >= 4) {
      if (diplomacyHashRand(game, 90 + ALL_FACTION_IDS.indexOf(fid) + (meta.sameDayStep || 0)) < 0.35) {
        const p = FACTION_PROFILES[fid];
        const former = FACTION_PROFILES[st.subjugatedBy];
        st.subjugatedBy = null;
        st.fallenDay = null;
        st.faction = fid;
        st.garrison = Math.max(12, Math.round((st.garrison || 8) + 6));
        const txt = `🔥【九州复兴】${p.name}旧部于${st.name}重举义旗，摆脱${former?.name || '外敌'}控制！`;
        events.push(txt);
        game.addLog?.(txt, 'gold');
        recordFactionChronicle(game, txt, 'diplomacy', { actors: [p.name, st.name], outcome: '势力复国' });
      }
    }
  }

  // 2. 遍历 15 组双边关系矩阵：消耗交战驻军、波动特产物价、演化与降级（allied ⇄ trade ⇄ peace ⇄ war）
  const pairEntries = Object.entries(game.factionMatrix);
  let activeWars = pairEntries.filter(([, r]) => {
    if (!r || r.status !== 'war') return false;
    return isCityIndependent(getSettlementByFactionId(game, r.a)) && isCityIndependent(getSettlementByFactionId(game, r.b));
  }).length;
  let saltIdx = 1;

  for (const [key, rec] of pairEntries) {
    saltIdx++;
    if (!rec) continue;
    const stA = getSettlementByFactionId(game, rec.a);
    const stB = getSettlementByFactionId(game, rec.b);
    const pA = FACTION_PROFILES[rec.a];
    const pB = FACTION_PROFILES[rec.b];
    if (!isCityIndependent(stA) || !isCityIndependent(stB)) {
      if (rec.status !== 'peace' || rec.siegePressure > 0) {
        rec.status = 'peace';
        rec.siegePressure = 0;
      }
      continue;
    }

    const roll = diplomacyHashRand(game, saltIdx * 17 + (meta.sameDayStep || 0) * 53);

    if (rec.status === 'war') {
      // 真实城际战争消耗：双方驻军下降 + 对应特产物价上扬
      const lossA = 1 + Math.floor(diplomacyHashRand(game, saltIdx * 23 + (meta.sameDayStep || 0) * 7) * 3);
      const lossB = 1 + Math.floor(diplomacyHashRand(game, saltIdx * 29 + (meta.sameDayStep || 0) * 11) * 3);
      stA.garrison = Math.max(4, (stA.garrison || 12) - lossA);
      stB.garrison = Math.max(4, (stB.garrison || 12) - lossB);
      rec.siegePressure = (rec.siegePressure || 0) + 1;
      nudgeFactionMarket(game, rec.a, 0.12);
      nudgeFactionMarket(game, rec.b, 0.12);

      // 决胜或停战判定
      if ((stA.garrison <= 5 || stB.garrison <= 5) && rec.siegePressure >= 3) {
        if (roll < 0.55) {
          // 停战休兵
          rec.status = 'peace';
          rec.relation = -35;
          rec.siegePressure = 0;
          rec.sinceDay = day;
          activeWars = Math.max(0, activeWars - 1);
          const txt = `【列国停战】${pA.name}与${pB.name}鏖战数日精疲力竭，签署停战协定，战地物价回稳。`;
          events.push(txt);
          game.addLog?.(txt, 'good');
          recordFactionChronicle(game, txt, 'diplomacy', { actors: [pA.name, pB.name], outcome: '停战休兵' });
        } else {
          // 胜方攻破城防令其短暂附庸（保留原势力委托与复兴机会），并立即清理涉及败方的全部无效战争！
          const aWins = stA.garrison >= stB.garrison;
          const loserSt = aWins ? stB : stA;
          const winnerP = aWins ? pA : pB;
          const loserP = aWins ? pB : pA;
          loserSt.subjugatedBy = winnerP.id;
          loserSt.fallenDay = day;
          loserSt.garrison = 10;
          rec.status = 'peace';
          rec.relation = -45;
          rec.siegePressure = 0;
          rec.sinceDay = day;
          cleanupInvalidFactionWars(game);
          activeWars = pairEntries.filter(([, r]) => r && r.status === 'war' && isCityIndependent(getSettlementByFactionId(game, r.a)) && isCityIndependent(getSettlementByFactionId(game, r.b))).length;
          const txt = `🚩【城际易手】${winnerP.name}奇袭重创${loserP.name}（${loserSt.name}暂时臣服，静待复兴契机）！`;
          events.push(txt);
          game.addLog?.(txt, 'warn');
          recordFactionChronicle(game, txt, 'war', { actors: [winnerP.name, loserP.name], outcome: `${loserSt.name}附庸` });
        }
      }
    } else {
      // 和平期缓慢自然恢复驻军 & 关系波动
      if (roll < 0.35) {
        if (stA.garrison < 36) stA.garrison += 1;
        if (stB.garrison < 36) stB.garrison += 1;
      }
      const drift = Math.round((roll - 0.5) * 16);
      rec.relation = clamp(rec.relation + drift, -100, 100);

      if (rec.status === 'trade' && roll < 0.4) {
        nudgeFactionMarket(game, rec.a, -0.05);
        nudgeFactionMarket(game, rec.b, -0.05);
      }

      // P1-06：完整双边关系升级与恶化降级通道（allied → trade → peace → war）
      if (rec.status === 'allied' && rec.relation < 55) {
        rec.status = rec.relation >= 25 ? 'trade' : 'peace';
        rec.sinceDay = day;
        const nextLabel = rec.status === 'trade' ? '通商协定' : '普通和平';
        const txt = `📉【盟约松动】${pA.name}与${pB.name}交情降温，攻守同盟降格为${nextLabel}。`;
        events.push(txt);
        game.addLog?.(txt, 'warn');
        recordFactionChronicle(game, txt, 'diplomacy', { actors: [pA.name, pB.name], outcome: `降格为${nextLabel}` });
      } else if (rec.status === 'trade' && rec.relation < 25) {
        rec.status = 'peace';
        rec.sinceDay = day;
        const txt = `【商约中止】${pA.name}与${pB.name}互信下滑，双边通商协定中止。`;
        events.push(txt);
        recordFactionChronicle(game, txt, 'diplomacy', { actors: [pA.name, pB.name], outcome: '商约中止' });
      }

      if (rec.relation >= 68 && rec.status !== 'allied') {
        rec.status = 'allied';
        rec.sinceDay = day;
        const txt = `【列国结盟】${pA.name}与${pB.name}正式缔结攻守同盟，九州格局再变！`;
        events.push(txt);
        game.addLog?.(txt, 'gold');
        recordFactionChronicle(game, txt, 'diplomacy', { actors: [pA.name, pB.name], outcome: '缔结同盟' });
      } else if (rec.relation >= 40 && rec.status === 'peace') {
        rec.status = 'trade';
        rec.sinceDay = day;
        const txt = `【九州通商】${pA.name}与${pB.name}打通商路，两地特产物价略降。`;
        events.push(txt);
        recordFactionChronicle(game, txt, 'diplomacy', { actors: [pA.name, pB.name], outcome: '通商协定' });
      } else if (rec.relation <= -66 && activeWars < 2) {
        rec.status = 'war';
        rec.sinceDay = day;
        rec.siegePressure = 1;
        activeWars++;
        nudgeFactionMarket(game, rec.a, 0.14);
        nudgeFactionMarket(game, rec.b, 0.14);
        const txt = `【九州宣战】${pA.name}与${pB.name}爆发全面战争！两城驻军持续损耗，军需特产物价飙升！`;
        events.push(txt);
        game.addLog?.(txt, 'warn');
        recordFactionChronicle(game, txt, 'war', { actors: [pA.name, pB.name], outcome: '全面宣战' });
      }
    }
  }

  // 调试或剧情强推：确保至少产生一场新宣战（挑选关系最差的和平对手）
  if (opts.forceWar) {
    const candidates = pairEntries
      .filter(([, r]) => r && r.status !== 'war' && isCityIndependent(getSettlementByFactionId(game, r.a)) && isCityIndependent(getSettlementByFactionId(game, r.b)))
      .sort((x, y) => x[1].relation - y[1].relation);
    if (candidates.length > 0) {
      const [, rec] = candidates[0];
      rec.status = 'war';
      rec.relation = Math.min(rec.relation, -75);
      rec.sinceDay = day;
      rec.siegePressure = 1;
      const pA = FACTION_PROFILES[rec.a];
      const pB = FACTION_PROFILES[rec.b];
      nudgeFactionMarket(game, rec.a, 0.16);
      nudgeFactionMarket(game, rec.b, 0.16);
      const txt = `【九州宣战】风云突变！${pA.name}向${pB.name}正式宣战，战火席卷九州！`;
      events.push(txt);
      game.addLog?.(txt, 'warn');
      game.toast?.(txt, 'warn');
      recordFactionChronicle(game, txt, 'war');
    }
  }

  // 3. 每 3~6 日派遣外交使者提出真实委托
  getActiveEnvoy(game);
  if (opts.forceEnvoy || (!game.factionEnvoy && simDay >= (meta.nextEnvoyDay || 3))) {
    const envoy = buildDiplomaticEnvoy(game, (opts.forceEnvoy ? 99 : 0) + (meta.sameDayStep || 0) * 13);
    if (envoy) {
      game.factionEnvoy = envoy;
      game.activeEnvoy = envoy;
      meta.nextEnvoyDay = simDay + 3 + Math.floor(diplomacyHashRand(game, 808 + (meta.sameDayStep || 0)) * 4);
      events.push(`📨【外交使者】${envoy.title}`);
      game.toast?.(`📨 外交使者抵达：${envoy.title}（打开九州星图 [M] 回应）`, 'good');
      game.addLog?.(`📨 九州外交使者：${envoy.senderName}呈上国书——${envoy.desc}`, 'gold');
    }
  }

  return {
    skipped: false,
    events,
    wars: getFactionWars(game),
    alliances: getFactionAlliances(game),
    envoy: getActiveEnvoy(game),
  };
}

/** 同名导出别名：供外部统一调用每日列国推演 */
export const stepFactionDiplomacyDaily = simulateDailyFactionWorld;

/** 回应当前外交使者委托（choice 可传按钮索引 0/1/2 或选项 id 字符串），写入盟友恩情 game.allyDebts */
export function respondToEnvoy(game, choice = 0) {
  if (!game) return { ok: false, msg: '无效状态。' };
  initFactionDiplomacy(game);
  const ev = getActiveEnvoy(game);
  if (!ev) {
    const msg = '当前暂无在访的九州外交使者。';
    game.toast?.(msg, 'warn');
    return { ok: false, msg };
  }
  const picked = typeof choice === 'number'
    ? ev.choices[choice]
    : ev.choices.find(c => c.id === choice);
  if (!picked) {
    return { ok: false, msg: '无效的外交抉择。' };
  }

  const fid = ev.factionId;
  const p = FACTION_PROFILES[fid];
  const st = getSettlementByFactionId(game, fid);
  const targetFid = ev.targetFactionId;
  const pT = targetFid ? FACTION_PROFILES[targetFid] : null;
  const stT = targetFid ? getSettlementByFactionId(game, targetFid) : null;
  let msg = '';
  let debtGained = 0;

  if (ev.kind === 'military_aid') {
    if (picked.id === 'accept') {
      if ((game.inv?.iron || 0) >= 8) {
        game.inv.iron -= 8;
      } else if ((game.inv?.credits || 0) >= 100) {
        game.inv.credits -= 100;
      } else {
        const failMsg = '军援物资不足（需 8 精铁锭或 100 灵石币）！';
        game.toast?.(failMsg, 'warn');
        return { ok: false, msg: failMsg };
      }
      addRel(st, 18);
      game.allyDebts[fid] = (game.allyDebts[fid] || 0) + 1;
      debtGained = 1;
      game.addItem?.('science', 45);
      msg = `慷慨军援【${p.name}】！关系 +18、悟道科研 +45，【${p.name}】立誓血月必派精锐驰援（恩情 ${game.allyDebts[fid]}）！`;
      recordFactionChronicle(game, `向${p.name}提供前线军援，结下血月驰援盟约恩情。`, 'diplomacy');
    } else if (picked.id === 'sell_high') {
      if ((game.inv?.iron || 0) < 6) {
        const failMsg = '精铁锭不足 6，无法高价出售军火！';
        game.toast?.(failMsg, 'warn');
        return { ok: false, msg: failMsg };
      }
      game.inv.iron -= 6;
      game.addItem?.('credits', 185);
      addRel(st, 5);
      msg = `高价向【${p.name}】售出军火：+185 灵石币、关系 +5！`;
    } else {
      addRel(st, -4);
      msg = `婉拒了【${p.name}】的军援请求（关系 -4）。`;
    }
  } else if (ev.kind === 'covert_sabotage') {
    if (picked.id === 'accept') {
      if ((game.inv?.chip || 0) >= 2) {
        game.inv.chip -= 2;
      } else if ((game.inv?.credits || 0) >= 90) {
        game.inv.credits -= 90;
      } else {
        const failMsg = '行动资源不足（需 2 符篆芯片或 90 灵石币）！';
        game.toast?.(failMsg, 'warn');
        return { ok: false, msg: failMsg };
      }
      if (stT && stT.faction !== 'player') {
        stT.garrison = Math.max(4, (stT.garrison || 12) - 5);
        addRel(stT, -12);
      }
      addRel(st, 18);
      game.allyDebts[fid] = (game.allyDebts[fid] || 0) + 1;
      debtGained = 1;
      game.addItem?.('science', 65);
      msg = `暗中削弱【${pT?.name || '敌国'}】守军 -5！【${p.name}】关系 +18、恩情 +1、+65 科研！`;
      recordFactionChronicle(game, `应${p.name}密使所托破坏${pT?.name || '敌国'}后勤，换取盟友血月驰援恩情。`, 'diplomacy');
    } else if (picked.id === 'expose') {
      addRel(st, -10);
      if (stT) addRel(stT, 16);
      game.addItem?.('credits', 120);
      msg = `向【${pT?.name || '对方'}】揭发密谋！获赠 +120 灵币、关系 +16（${p.name}关系 -10）。`;
    } else {
      msg = `婉拒涉险，【${p.name}】密使悄然退去。`;
    }
  } else if (ev.kind === 'mediate_peace') {
    const rec = ev.pairKey ? game.factionMatrix[ev.pairKey] : null;
    if (picked.id === 'mediate') {
      const freeByRealm = (game.player?.realm || 0) >= 5;
      if (!freeByRealm) {
        if ((game.inv?.credits || 0) < 80) {
          const failMsg = '斡旋经费不足（需 80 灵石币，元婴期起免费调停）！';
          game.toast?.(failMsg, 'warn');
          return { ok: false, msg: failMsg };
        }
        game.inv.credits -= 80;
      }
      if (rec) {
        rec.status = 'peace';
        rec.relation = Math.max(-15, rec.relation + 55);
        rec.siegePressure = 0;
        rec.sinceDay = game.day || 1;
      }
      addRel(st, 14);
      if (stT) addRel(stT, 14);
      game.allyDebts[fid] = (game.allyDebts[fid] || 0) + 1;
      debtGained = 1;
      if (!game.stats) game.stats = {};
      game.stats.sectReputation = (game.stats.sectReputation || 0) + 20;
      msg = `居中调停功成！【${p.name}】与【${pT?.name || '对方'}】即刻停火，双方关系 +14，【${p.name}】铭记恩情 +1！`;
      recordFactionChronicle(game, `掌门出面调停${p.name}与${pT?.name || '对方'}战事，九州交口称赞！`, 'diplomacy');
    } else if (picked.id === 'back_sender') {
      if ((game.inv?.iron || 0) < 6) {
        const failMsg = '精铁锭不足 6，无法力挺出兵！';
        game.toast?.(failMsg, 'warn');
        return { ok: false, msg: failMsg };
      }
      game.inv.iron -= 6;
      addRel(st, 18);
      if (stT) addRel(stT, -12);
      game.allyDebts[fid] = (game.allyDebts[fid] || 0) + 1;
      debtGained = 1;
      msg = `力挺【${p.name}】！关系 +18、恩情 +1（${pT?.name || '对方'}关系 -12）。`;
    } else {
      game.addItem?.('science', 35);
      msg = '保持中立观望局势，参悟兵法得 +35 悟道科研。';
    }
  }

  ev.active = false;
  game.factionEnvoy = null;
  game.activeEnvoy = null;
  game.audio?.play?.(debtGained > 0 ? 'gong' : 'coin');
  game.toast?.(msg, 'good');
  game.addLog?.(msg, 'gold');
  return { ok: true, msg, debtGained, factionId: fid };
}

/**
 * 血月攻城时，曾获援助的盟友派遣实体援军兵团进场帮玩家守家！（自带按 waveKey 幂等防重锁，绝不重复发兵或双扣 allyDebts）
 * waveKeyOrBm 可传入字符串波次键（如 'bm_d4_w1'）或 game.bloodMoonWave 对象。
 */
export function deployAllyBloodMoonReinforcements(game, waveKeyOrBm = null) {
  if (!game || !Array.isArray(game.disciples)) return { deployed: 0, factions: [], waveKey: '' };
  initFactionDiplomacy(game);
  const w = game.worlds?.surface;
  if (!w) return { deployed: 0, factions: [], waveKey: '' };

  const bm = (waveKeyOrBm && typeof waveKeyOrBm === 'object') ? waveKeyOrBm : game.bloodMoonWave;
  const waveKey = typeof waveKeyOrBm === 'string' && waveKeyOrBm
    ? waveKeyOrBm
    : (bm?.siegeId || bm?.waveTag || `bm_d${bm?.day || game.day || 1}`);

  // P0-10：函数自身维护按波次 waveKey 幂等防重锁（兼容 Set 与可序列化普通对象）
  if (!game._allyDeployedWaves || typeof game._allyDeployedWaves !== 'object') {
    game._allyDeployedWaves = {};
  }
  const already = game._allyDeployedWaves instanceof Set
    ? game._allyDeployedWaves.has(waveKey)
    : !!game._allyDeployedWaves[waveKey];
  if (already) {
    return { deployed: 0, factions: [], alreadyDeployed: true, waveKey };
  }

  const candidates = ALL_FACTION_IDS.filter(fid => (game.allyDebts[fid] || 0) >= 1);
  if (candidates.length === 0) return { deployed: 0, factions: [], waveKey };

  // 立即加锁后再扣恩情并派兵，杜绝任何重入双扣
  if (game._allyDeployedWaves instanceof Set) {
    game._allyDeployedWaves.add(waveKey);
  } else {
    game._allyDeployedWaves[waveKey] = true;
    const keys = Object.keys(game._allyDeployedWaves);
    if (keys.length > 24) delete game._allyDeployedWaves[keys[0]];
  }

  const chosen = candidates.slice(0, 2);
  const cx = (w.spawnX ?? 44) * TILE_SIZE + 16;
  const cy = (w.spawnY ?? 44) * TILE_SIZE + 16;
  const dirAngle = bm?.dirAngle ?? 0;
  let deployed = 0;
  const deployedFactions = [];

  for (let fIdx = 0; fIdx < chosen.length; fIdx++) {
    const fid = chosen[fIdx];
    const p = FACTION_PROFILES[fid];
    const spec = ALLY_REINFORCEMENT_SPEC[fid] || ALLY_REINFORCEMENT_SPEC.merchant;
    game.allyDebts[fid] = Math.max(0, (game.allyDebts[fid] || 0) - 1);
    deployedFactions.push(p.name);

    for (let i = 0; i < 3; i++) {
      const ang = dirAngle + (fIdx === 0 ? -0.45 : 0.45) + (i - 1) * 0.25;
      const dist = 130 + i * 24;
      const pt = findFactionReachableSpawn(w, cx, cy, ang, dist, false);
      if (!pt) continue;
      const d = createDisciple(pt.x, pt.y, 'soldier', `${spec.title}${i + 1}`);
      d.layer = 'surface';
      d.bg = p.name;
      d.maxHp = spec.hp;
      d.hp = spec.hp;
      d.dmg = spec.dmg;
      d.ranged = spec.ranged;
      d.range = spec.range;
      d.speed = spec.speed;
      d.drafted = true;
      d.mood = 100;
      d.hunger = 100;
      d._isAllyReinforcement = true;
      d._allyFaction = fid;
      d._allyWaveId = waveKey;
      d._allyExpiresDay = (game.day || 1) + 1;
      if (i === 0) d.bubble = { text: spec.callout.slice(0, 28), timer: 6.5 };
      game.disciples.push(d);
      deployed++;
    }
  }

  if (deployed > 0) {
    game.audio?.play?.('gong');
    const names = deployedFactions.join('、');
    const txt = `🚩【盟友驰援】曾受贵宗大恩的【${names}】派遣 ${deployed} 名精锐援军直赴山门，共抗血月魔尸潮！`;
    game.toast?.(txt, 'good');
    game.addLog?.(txt, 'gold');
    recordFactionChronicle(game, `${names}践诺派 ${deployed} 名援军驰援血月守城！`, 'battle', { actors: deployedFactions, outcome: `援军 ${deployed} 人参战` });
  }
  return { deployed, factions: deployedFactions, waveKey };
}

/** 血月结束、取消或跨日过期后，礼送临时盟友援军归建并清理全部引用 */
export function cleanupAllyReinforcements(game, { expiredOnly = false } = {}) {
  if (!Array.isArray(game?.disciples)) return 0;
  const day = game.day || 1;
  const before = game.disciples.length;
  const removedIds = new Set();
  game.disciples = game.disciples.filter((d) => {
    const isTemp = !!(d && (d._isAllyReinforcement || d.isAllyReinforcement || d._temporaryAlly));
    if (!isTemp) return true;
    const expired = (d.hp <= 0) || day >= (d._allyExpiresDay || 0);
    const shouldRemove = !expiredOnly || expired;
    if (shouldRemove) {
      if (d.id != null) removedIds.add(String(d.id));
      if (d.lifeId != null) removedIds.add(String(d.lifeId));
    }
    return !shouldRemove;
  });
  const removed = before - game.disciples.length;
  if (removed > 0) {
    // P0-10：按 '|' 精确分段匹配清理临时援军社交键，杜绝子串 includes 误删（如 d_102 绝不误删 d_1020|peer）
    if (game.sectKinship?.pairs && removedIds.size > 0) {
      for (const pk of Object.keys(game.sectKinship.pairs)) {
        const parts = pk.split('|');
        if (parts.some(seg => removedIds.has(seg))) {
          delete game.sectKinship.pairs[pk];
        }
      }
    }
    game.addLog?.(`🚩 九州盟友援军（${removed} 人）抱拳辞行凯旋归建，宗门上下相送十里！`, 'good');
  }
  return removed;
}
