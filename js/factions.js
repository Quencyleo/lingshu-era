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
