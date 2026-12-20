// 九州六大势力档案：领袖立绘与性格、外交专属行动、征服永久加成、每日特产朝贡、劫掠战法与攻城主题
// 每一方势力的长相、谈吐、奖励与打法都各不相同。
import { INITIAL_SETTLEMENTS, FACTIONS, ITEMS, TILE_SIZE, ENEMY_TYPES } from './config.js';
import { createEnemy } from './entities.js';
import { openNpcDialogue, PORTRAIT_KEYS } from './portraits.js';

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
function spawnNearSect(game, kinds, dist = 400) {
  const w = game.worlds?.surface;
  if (!w || !game.enemies?.surface) return 0;
  const cx = w.spawnX * TILE_SIZE + 16;
  const cy = w.spawnY * TILE_SIZE + 16;
  const base = Math.random() * Math.PI * 2;
  const scale = 1 + (game.era || 0) * 0.12;
  const minX = 2 * TILE_SIZE, minY = 2 * TILE_SIZE;
  const maxX = (w.width - 3) * TILE_SIZE, maxY = (w.height - 3) * TILE_SIZE;
  kinds.forEach((k, i) => {
    const kind = ENEMY_TYPES[k] ? k : 'raider';
    const a = base + (i - kinds.length / 2) * 0.2;
    const d = dist + Math.random() * 80;
    const x = clamp(cx + Math.cos(a) * d, minX, maxX);
    const y = clamp(cy + Math.sin(a) * d, minY, maxY);
    const en = createEnemy(kind, x, y, scale);
    en.aggro = true;
    game.enemies.surface.push(en);
  });
  return kinds.length;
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
        const seed = pick(['seed_bloodginseng', 'seed_icelotus', firstItem(['seed_peach_fruit', 'seed_star_flower', 'seed_quantum_shroom'], 'seed_cyberwheat')]);
        const elixir = pick([firstItem(['peach_elixir'], 'pill_qi'), 'pill_qi', firstItem(['star_tea'], 'spirit_wine'), 'antibiotic']);
        const got = giveItems(game, { [seed]: 3, spirit_meal: 2, [elixir]: 1 });
        return { ok: true, msg: `🪙 商会暗库开张：${got}！`, relation: 4 };
      },
    },
    conquest: {
      id: 'golden_vein', name: '【万宝金脉】',
      desc: '灵市所有物品售价永久 +20%；每日额外进贡 2 份灵米仙膳与 2 包稀有灵种。',
      bonuses: { sellMult: 0.2 },
      daily: () => ({ spirit_meal: 2, [pick(['seed_bloodginseng', 'seed_icelotus', 'seed_cyberwheat'])]: 2 }),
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
    if (st.faction !== 'player' || st.id === 'capital') continue;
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
  const greet = pick(p.greetings[band] || p.greetings.neutral);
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
export function collectFactionSpecialtyTribute(game) {
  if (!game) return [];
  const lines = [];
  const seen = new Set();
  for (const st of game.settlements || []) {
    if (st.faction !== 'player' || st.id === 'capital') continue;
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
    game.addLog?.(`👑 归附势力特产朝贡 —— ${lines.join('；')}`, 'gold');
  }
  return lines;
}

/** 敌对势力劫掠战法：返回该势力专属的兵种组成与描述 */
export function getFactionRaidPlan(game, settlement) {
  const p = getFactionProfile(settlement);
  const baseCount = Math.min(7, 3 + Math.floor((game?.era || 0) * 0.8));
  if (!p) return { kinds: Array.from({ length: baseCount }, () => 'raider'), scaleMult: 1, flavor: '' };
  const count = clamp(Math.round(baseCount * (p.raid.countMult || 1)), 2, 11);
  const kinds = Array.from({ length: count }, (_, i) => p.raid.kinds[i % p.raid.kinds.length]);
  return { kinds, scaleMult: p.raid.scaleMult || 1, flavor: p.raid.flavor, profile: p };
}
