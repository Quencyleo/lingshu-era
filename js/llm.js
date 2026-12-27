// 本地 GPT / Ollama / LM Studio 天道灵智接口（内置零延迟离线国风修仙推演 + 门人个性对话 + 连通性检测）
import { ERAS, REALMS, SEASONS, POLICIES } from './config.js';
import { hasSimulationAuthority } from './coreRegistry.js';
import { getDiscipleMoodThoughts, summarizeDiscipleMood, addCompanionAffinity, getCompanionAffinity, getCompanionBondDialogue } from './strategy.js';

function pickOne(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

// 门人「心境思绪」→ 自然口语台词（哪条思绪最强烈，门人就会主动聊哪件事）
const THOUGHT_LINES = {
  meal_fine: (g, d) => [
    '今天的灵米仙膳绝了！米香裹着灵气，吃完我感觉经脉都在发热，干活浑身是劲！',
    '掌门，咱库房里仙膳和泡面管够，这末世里能天天吃饱，我知足了！',
  ],
  meal_full: () => ['粗茶淡饭也算吃饱了，不过掌门要是能让灶房烧几锅灵米仙膳，大伙儿干劲更足！'],
  hungry: () => [
    '掌门……我肚子饿得咕咕叫，连御剑都使不上劲儿了，仓库还有灵稻或罐头吗？',
    '人是铁饭是钢，修仙也得干饭啊！再不开饭，我这心情就要跌穿地脉了……',
  ],
  starving: () => [
    '掌……掌门，我饿得眼前直冒金星，再没吃的真要去啃树皮了，求您快去种田或买粮吧！',
  ],
  house: () => [
    '住进青瓦弟子居之后，夜里再也不用抱着断剑缩在墙角了，这才叫有个家！',
    '弟子居的窗棂透着聚灵小阵，睡一觉起来神清气爽，掌门这房子盖得值！',
  ],
  camp: () => [
    '说实话，天天露天打地铺有点难熬……掌门能不能在【营造】里盖座【青瓦弟子居】？',
  ],
  crowded: (g) => [
    `弟子居都挤爆了，我昨晚被挤到门槛上睡的……掌门再盖一座【青瓦弟子居】吧，咱宗门 ${g?.disciples?.length || '好多'} 口人呢！`,
  ],
  palace: (g) => [
    `每次抬头看见【太初宗门大殿】的飞檐，心里就特别踏实——咱【${g?.sectName || '本宗'}】终于有了像样的山门！`,
    '大殿金顶在夜里都发着光，魔尸远远看见都绕道走，大伙儿都说这是宗门气运所在！',
  ],
  palace_seat: () => ['掌门坐镇大殿统筹蓝图，我们按图施工心里特别有底，哪里该修哪里该建一目了然！'],
  taiji: () => [
    '自打【太极聚灵塔】立起来，我夜里再也没梦见过心魔，练功时灵气像潮水一样往经脉里灌！',
  ],
  stargate: () => ['飞升星门一开，诸天星河都映在咱山门上——谁能想到当年的废土散修能走到这一步！'],
  stove: () => ['丹房天天飘着药香，受点伤也不慌，去讨一碗药膳就缓过来了。'],
  defense: () => ['山门的炮塔和阵法墙一站，夜里睡得安稳多了，血月来了也不怕！'],
  no_defense: () => ['掌门，咱山门连座炮塔都没有，大伙儿夜里都睡不踏实……要不先盖座【连弩符篆塔】？'],
  blood_moon: () => [
    '血月当空、尸气冲天，这妖气压得人心口发闷……但我绝不后退半步！',
    '天都红了掌门！快把电桩和雷电塔顶满，今晚咱们跟白骨魔尸潮拼了！',
  ],
  blood_warn: () => ['掌门，我总觉得天边越来越红，心里扒得慌……要不要先把防线和弹药备上？'],
  dark: () => ['夜太黑了，连盏灯都没有，我总听见有人在耳边低语……掌门能不能先点堆【聚灵篝火】？'],
  night_owl: () => ['越到深夜越清醒！此刻万籁俱寂，正是参悟符阵、推演天工的好时辰！'],
  rain: () => ['灵雨一下，灵田全浇透了，听着雨声干活都觉得心旷神怡。'],
  cold: () => ['大雪封山，冻得我手都抓不牢锄头了……掌门多点几堆篝火或建座丹灶取取暖吧！'],
  fog: () => ['这幽雾阴森森的，总觉得雾里有什么东西在盯着咱们……'],
  spring: () => ['春光明媚，灵稻抽芽、灵鹿撒欢，这末世里竟也有这般好时节！'],
  wounded: () => ['嘶……伤口还有点疼，掌门不用担心，我靠篝火缓口气很快又能上阵！'],
  wounded_bad: () => ['掌门……我伤得不轻，浑身都疼，能不能分我一卷战术绷带或一枚丹药？'],
  infected: () => ['我被魔尸挠了一下，浑身发冷……掌门，库里还有【清毒抗生素】吗？'],
  drafted: () => ['奏命征召，枕戈待旦！只是田里的活还没干完，打完这仗得赶紧回去收稻子。'],
  draft_joy: () => ['哈哈！终于轮到我上阵了！掌门指哪儿我就砍哪儿，今天不杀个痛快不回山门！'],
  no_academy: () => ['掌门，咱宗门连座书院都没有，我满脑子的灵能电路方案没地方推演，懋得慌！'],
  glory: (g) => {
    const n = (g?.settlements || []).filter(s => s.faction === 'player' && s.id !== 'capital').length;
    return [`咱宗门已统御 ${n} 座九州城池，我下山采买时商贩都管我叫“仙长”，腰杆子都挺直了！`];
  },
  cosmic_glory: () => ['从九州一隅杀到诸天星域，我得给老家写封信：你们的孩子在征服宇宙！'],
  power_out: (g) => [`电网又过载了（${g?.power?.gen || 0}/${g?.power?.use || 0}kW），机器开开停停看得我心急，掌门多补几座发电桩吧！`],
  chat: () => ['掌门今天又亲自来问候我，心里暖烘烘的，干活都更有劲了！'],
  level_high: () => ['修为小成之后再看这末世，心境全然不同了，多谢掌门一路提携！'],
};

const BACKGROUND_BANTER = {
  '外卖剑修': [
    '掌门放心！御剑送丹绝不超时，要是哪只魔尸敢给差评，我直接一剑削它天灵盖！',
    '以前穿黄袍抢单，现在穿道袍抢灵矿，御剑拐弯漂移倒是越练越丝滑了。',
    '刚才顺路帮青云商镇捎了趟急件，顺手攒了点脚力，掌门有攻城单子随时派我！',
  ],
  '退役特种兵': [
    '报告掌门！宗门四周射击界已勘察完毕，只要灵能弹药管够，血月尸潮来多少压多少！',
    '现代战术配修仙飞剑简直降维打击——先手潜行摸哨，再丢八卦雷阵清场，稳得很！',
    '体能训练一日不敢懈怠，请掌门放心，有我在绝不让一只疾行尸碰坏传送带！',
  ],
  '前芯片工程师': [
    '掌门，这符篆芯片本质上就是 7 纳米太极光刻嘛！就是别总让我通宵调传送带 Bug，发际线快渡劫了。',
    '刚才算了下灵能电网的功率因数，再加两座光伏八卦阵就能完美避开晚高峰跳闸！',
    '只要晶圆纯度够高、灵石导电够稳，咱宗门迟早把飞升星门做成分布式集群！',
  ],
  '丹房小药童': [
    '掌门闻闻这味儿！太极炼丹灶火候刚正好，九叶灵芝配寒冰莲，出炉保准香气飘十里！',
    '师父以前老说炼丹要静心，现在配了自动温控符阵，我终于不用熬夜扇风箱啦！',
    '掌门打完架记得来领清毒抗生素和聚气丹，道基受损可不是闹着玩的。',
  ],
  '山野散修': [
    '从前在荒野啃树皮躲尸潮，哪敢想有朝一日还能住青瓦弟子居、喝安神清心茶！',
    '山野之间灵兽通灵，九色灵鹿最喜灵稻，雷霆白虎嗜肉，掌门切记投其所好。',
    '跟着掌门修这赛博大道，比我当年独自闭关百年长进还快！',
  ],
  '生态农学硕士': [
    '掌门快看这批光伏灵麦的叶绿素灵气转化率！再架一座八卦自动灵泉，亩产保准让青云商镇眼红！',
    '按节气轮作灵稻与寒冰莲可以极大保护地力，我论文要能发在《九州修仙农报》肯定一区！',
    '下雨天灵田自动湿润，生长效率直接拉满，咱宗门真真是末世里的世外桃源。',
  ],
  '老牌钳工': [
    '机器这玩意儿跟人一样，听声儿就知道轴承缺不缺灵油！钻机和熔炉我刚拿扳手紧过一遍。',
    '别看传送带看着花哨，咱手工敲出来的精铁齿轮照样严丝合缝，百年不卡壳！',
    '炮塔和青砖墙有划痕喊我一声，三锤子下去立马修得跟新出厂似的！',
  ],
  '急救科护士': [
    '掌门！外出搜刮废墟千万带齐战术绷带和清毒抗生素，被魔尸挠破皮可千万别硬扛！',
    '我给宗门整理了战地急救箱，大家气血低了记得靠近篝火休整，别让我天天满山追着上药呀。',
    '现代无菌缝合配上灵芝活血丹，重伤员睡一觉就能活蹦乱跳继续砍尸！',
  ],
  '古玩鉴赏师': [
    '掌门，东侧废墟和地脉矿洞里全是宝贝，上古青铜件和旧时代芯片都能在灵市卖出高价！',
    '青云灵市物价每日随节气起伏，低吸高抛才是生财之道，切莫在行情低谷急着出货呀。',
    '我瞧那座奇观太极聚灵塔的飞檐斗拱，包浆浑厚、道韵十足，绝对是传世重器！',
  ],
  '赛博道士': [
    '无量天尊！贫道刚给九霄雷电塔刷了新版固件，现在劈魔尸自带双倍功德暴击！',
    '左手桃木剑，右手脉冲枪，电子木鱼一敲，赛博功德直接拉满！',
    '掌门，今日卦象显示电网通畅、财星高照，宜开疆拓土，忌空蓝硬刚大Boss！',
  ],
  '熬夜程序员': [
    '只要续命灵能冰美式和赛博泡面管够，别说自动化产线，飞升星门的底层代码我今晚都能重构完！',
    '传送带拐角居然没死锁，这并发吞吐量看着比我上家公司的微服务丝滑多了！',
    '修仙不就是升级打怪改属性嘛，掌门你现在这境界，在咱们行业里妥妥的 P10 架构师！',
  ],
  '非遗木雕传人': [
    '掌门瞧瞧这青瓦弟子居的窗棂雕花，每一刀都藏着聚灵小阵，住进去道心都安稳三分！',
    '伐回来的灵竹质地温润如玉，用来雕连弩箭槽再合适不过了。',
    '手艺不能在末世里断了根，能替咱宗门留住这份古风匠意，我心里敞亮！',
  ],
  '国企电工班长': [
    '安全第一！拉线架电网讲究负载平衡，风雷电桩配光伏八卦阵，白昼黑夜不断电才是硬道理！',
    '刚才巡检完聚灵线路，电压稳得像老秤砣，掌门尽管放心扩建装配机！',
    '雷雨天记得查避雷阵，别让天道雷劫把咱变压器给烧穿咯！',
  ],
  '古法酿酒师': [
    '掌门，我用灵稻和寒冰莲封了一坛【青云百花灵酿】，庆功宴上保准喝得全宗飘飘欲仙！',
    '末世人心惶惶，喝口好酒稳稳道心，比什么大道理都管用。',
    '要是有空闲灵芝别全卖了，留几株给我泡药酒，喝了气血灵气双双暴涨！',
  ],
  '高校炼丹系教授': [
    '从分子炼金动力学来看，九转金丹本质上是高能灵气晶格的自组装反应，掌门听懂了吗？',
    '我已把书院的科研范式标准化，只要门人入驻，悟道点产出曲线必呈指数级攀升！',
    '建议尽快攻克下一纪元核心科技，科技代差才是九州争霸的终极答案。',
  ],
  '退役舰载机地勤': [
    '起飞手势我都练好了！青鸾灵鹤和机甲麒麟每次出击前，羽翼和推进器我都仔细检修过！',
    '攻城战就是联合作战——战兵正面推进、灵兽侧翼穿插、掌门御剑斩首，绝杀！',
    '机甲修理包已经码齐在库房，哪怕赛博仙尊机甲挨了Boss一炮也能秒速抢修！',
  ],
  '夜市烧烤宗师': [
    '掌门！刚打回来的异兽鲜肉和灵泉锦鲤交给我，撒一把灵炭秘制孜然，香得魔尸都走不动道！',
    '什么叫团队凝聚力？一顿灵米仙膳配烧烤下去，门人心情直接飙到 100！',
    '等咱把九州七城全打下来，我就在赛博南天门底下开一家全宇宙连锁灵厨夜市！',
  ],
  '前大厂架构师': [
    '掌门，咱把宗门拆分成“农业中台、矿业供应链、科研创新部、九州征伐事业群”，KPI 一下就清晰了！',
    '目前看宗门核心护城河在于自动化产线与奇观加成，建议持续加码研发投入，拉开代差！',
    '虽然以前天天写 PPT，但跟着掌门在像素世界里亲手建起仙侠帝国，这才叫真正落地！',
  ],
  '御兽园饲养员': [
    '别怕别怕，玄铁蛮牛其实脾气超温顺的，给把灵稻挠挠下巴就能乖乖帮你挖矿啦！',
    '镇魂麻醉镖我调低了刺激剂量，既能快速安抚野生神兽又不会伤到它们毛皮。',
    '看着九色灵鹿和雷霆白虎在院子里撒欢，感觉整个末世都温柔起来了呢！',
  ],
  '风水测绘员': [
    '掌门好眼光！咱本宗选址背山面水、灵脉汇聚，东接废墟宝库、西邻玄铁龙脉，乃大兴之相！',
    '我测算过九州七城的地势，先取青云商镇通商路，再图墨家天工城，霸业可成！',
    '地下矿洞阴气较重，下井前务必多备火把与篝火，以免心魔趁虚而入。',
  ],
  '国风独立乐手': [
    '掌门听见刚才那段五声古筝配竹笛了吗？我趁工歇给宗门谱了首《灵枢破晓》，提神又护道心！',
    '每次大捷归来敲响宗门古钟那一刻，连风雪都像在替咱们打拍子。',
    '一手持琴一手执剑，这才是咱们华夏赛博修仙者的浪漫呀！',
  ],
  '废土拾荒老手': [
    '东边那片 24 小时便利店和药房过几天还会冒出遗漏物资，掌门每隔五天记得去扫一圈！',
    '在废墟里走路记得按住 Shift 潜行，动静小了魔尸根本发现不了咱，稳赚不赔！',
    '别人眼里的生锈现代废料，在咱装配机里可都是造芯片和防弹道服的硬通货！',
  ],
};

const TRAIT_QUIPS = {
  diligent:    '多干点活心里踏实，掌门还有啥脏活累活尽管交给我！',
  sword_nut:   '手痒得紧！掌门啥时候带队攻城或者召个 Boss 给我过过招呀？',
  genius:      '脑子里又闪过三个灵能电路优化方案，得赶紧回天工书院记下来！',
  iron_will:   '纵使黑夜影魔环伺、血月当空，我辈道心亦如磐石，绝不动摇！',
  green_thumb: '每株灵植都有脾气，我听得见灵稻拔节和灵芝吐息的声音呢。',
  glutton:     '干活我冲最前头，开饭我也必须坐主桌！灵米仙膳还有多的没？',
  night_owl:   '越到深夜越清醒！黑夜值守和通宵悟道科研全包在我身上！',
  craftsman:   '机关巧构、精工细作，让这天下见识见识咱天工匠人的手艺！',
  lucky_star:  '嘿嘿，我总觉得今天出门不是捡到灵石就是遇到大奇遇！',
};

export class LocalLLMOracle {
  constructor() {
    this.config = {
      enabled: false,
      endpoint: 'http://127.0.0.1:11434/v1/chat/completions',
      model: 'qwen2.5:7b',
      apiKey: '',
    };
    this.history = [
      {
        role: 'assistant',
        text: '吾乃【天道灵枢智脑】。你既可直接向我问策，也可在上方填入本地 Ollama / LM Studio / OpenAI 兼容接口地址并点击「测试连接」，让我调用你的本地 GPT 实时为你推演宗门战略、生成奇遇事件与门人个性对话！',
      },
    ];
    try {
      const saved = localStorage.getItem('lingshu_llm_cfg');
      if (saved) Object.assign(this.config, JSON.parse(saved));
    } catch (_) {}
  }

  saveConfig(cfg) {
    Object.assign(this.config, cfg);
    try {
      localStorage.setItem('lingshu_llm_cfg', JSON.stringify(this.config));
    } catch (_) {}
  }

  _buildGameSummary(game) {
    const ownedCities = (game.settlements || []).filter(s => s.faction === 'player').map(s => s.name).join('、') || '太初本宗';
    const hostileCities = (game.settlements || []).filter(s => s.faction !== 'player' && s.relation < -50).map(s => `${s.name}(${s.relation})`).join('、') || '无';
    const alliedCities = (game.settlements || []).filter(s => s.faction !== 'player' && s.relation >= 70).map(s => `${s.name}(${s.relation})`).join('、') || '无';
    const realmDef = REALMS[game.player?.realm || 0] || REALMS[0];
    const eraDef = ERAS[game.era || 0] || ERAS[0];
    const seasonDef = SEASONS[game.seasonIdx || 0] || SEASONS[0];
    const activePols = (game.activePolicies || [])
      .map(pid => POLICIES.find(p => p.id === pid)?.name || pid)
      .join('、') || '无';
    const tamedCount = (game.beasts || []).filter(b => b.tamed && b.hp > 0).length;
    const aliveDisciples = (game.disciples || []).filter(d => d.hp > 0).length;
    const bloodStatus = game.isBloodMoon ? '血月尸潮正在爆发' : game.bloodMoonWarning > 0 ? `血月倒计时${Math.ceil(game.bloodMoonWarning)}秒` : '常态';

    return [
      `宗门:${game.sectName}, 掌门:${game.player?.name}(${realmDef.name}, 气血${Math.ceil(game.player?.hp || 0)}/${game.player?.maxHp || 100}, 饱食${Math.ceil(game.player?.hunger || 0)}%, 道心${Math.ceil(game.player?.sanity || 0)}%)`,
      `时令: 第${game.year}年 ${seasonDef.name} 第${game.day}日 天气:${game.weather?.name || '晴朗'} (${bloodStatus})`,
      `文明: ${eraDef.name}(已研${(game.unlockedTechs || []).length}项科技), 国策:[${activePols}]`,
      `人力: 门人${aliveDisciples}名, 驯服灵兽${tamedCount}只`,
      `库存: 灵币${Math.floor(game.inv?.credits || 0)}, 木${Math.floor(game.inv?.wood || 0)}, 石${Math.floor(game.inv?.stone || 0)}, 铁${Math.floor(game.inv?.iron || 0)}, 铜${Math.floor(game.inv?.copper || 0)}, 灵石${Math.floor(game.inv?.spirit_stone || 0)}, 芯片${Math.floor(game.inv?.chip || 0)}, 科研${Math.floor(game.inv?.science || 0)}`,
      `电网: 发电${game.power?.gen || 0}kW/耗电${game.power?.use || 0}kW`,
      `九州外交: 己方城池[${ownedCities}], 友好城池[${alliedCities}], 敌对威胁[${hostileCities}]`,
    ].join('；');
  }

  async _callProxy(messages, { temperature = 0.85, max_tokens = 280, timeoutMs = 18000, cfg = null } = {}) {
    const activeCfg = cfg || this.config;
    const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
    try {
      const res = await fetch('/api/llm', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller ? controller.signal : undefined,
        body: JSON.stringify({
          endpoint: activeCfg.endpoint,
          model: activeCfg.model,
          apiKey: activeCfg.apiKey || '',
          temperature,
          max_tokens,
          messages,
        }),
      });
      let data = {};
      try { data = await res.json(); } catch (_) {}
      return { httpOk: res.ok, status: res.status, data };
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async testConnection(overrideCfg = null) {
    const cfg = { ...this.config, ...(overrideCfg || {}) };
    const endpoint = String(cfg.endpoint || '').trim();
    const model = String(cfg.model || '').trim() || 'qwen2.5:7b';

    if (!endpoint || !(endpoint.startsWith('http://127.0.0.1') || endpoint.startsWith('http://localhost') || endpoint.startsWith('https://'))) {
      return {
        ok: false,
        latencyMs: 0,
        status: 'invalid',
        model,
        endpoint,
        message: '接口地址格式无效！请填写 http://127.0.0.1:11434/v1/chat/completions 或合法的本地/HTTPS 接口地址。',
      };
    }

    const t0 = performance.now();
    try {
      const { httpOk, status, data } = await this._callProxy(
        [
          { role: 'system', content: '你是连通性探测助手，请仅回复两个汉字：连通' },
          { role: 'user', content: 'ping' },
        ],
        { temperature: 0.1, max_tokens: 16, timeoutMs: 12000, cfg: { ...cfg, endpoint, model } }
      );
      const latencyMs = Math.round(performance.now() - t0);

      if (httpOk && data.ok) {
        const reply = String(data.content || '').trim();
        return {
          ok: true,
          latencyMs,
          status: 'connected',
          model,
          endpoint,
          reply,
          message: `本地 GPT 连通成功！模型 [${model}] 延迟 ${latencyMs}ms${reply ? `（返回：${reply.slice(0, 20)}）` : ''}`,
        };
      }

      const errMsg = data.error || `HTTP ${status}`;
      return {
        ok: false,
        latencyMs,
        status: 'error',
        model,
        endpoint,
        error: errMsg,
        message: `连接失败（${latencyMs}ms）：${errMsg}`,
      };
    } catch (err) {
      const latencyMs = Math.round(performance.now() - t0);
      const isAbort = err && err.name === 'AbortError';
      return {
        ok: false,
        latencyMs,
        status: isAbort ? 'timeout' : 'offline',
        model,
        endpoint,
        error: isAbort ? '请求超时 (12s)' : (err?.message || '网络异常'),
        message: isAbort
          ? `连接超时（${latencyMs}ms）：本地模型加载较慢或地址无响应。`
          : `无法连接代理接口（${latencyMs}ms）：请确认本地 Ollama / LM Studio 已启动。`,
      };
    }
  }

  async ask(game, prompt) {
    this.history.push({ role: 'user', text: prompt });
    const summary = this._buildGameSummary(game);

    if (this.config.enabled && this.config.endpoint) {
      try {
        const { data } = await this._callProxy([
          {
            role: 'system',
            content: [
              '你是国风修仙×旧世末世×天工工业沙盒游戏《灵枢纪元：万象宗门》的【天道灵枢智脑】。',
              '本世界有机融合：灵脉耕植与节气商道、黑夜薪火与心魔抵御、旧世废墟潜行搜刮与血月尸潮防卫、境界渡劫与大道技能树、山海灵兽契约与灵泉光环、天工传送带与聚灵电网、宗门门人治理、六纪科技国策奇观，以及从九州大陆破界升维至诸天星域与多元宇宙的宏大征伐。',
              '回复要求：用简练有代入感的半文半白国风修仙×天工口吻，紧扣玩家当前局势瓶颈（如电网缺口、血月防御、下一纪元科技、敌对城池劫掠、友好商队或破界升维），给出 2~3 条具体可执行的策略建议，控制在 160 字以内，不要使用 Markdown 标题。',
              `当前宗门局势：${summary}`,
            ].join('\n'),
          },
          { role: 'user', content: prompt },
        ], { temperature: 0.82, max_tokens: 300 });

        if (data.ok && data.content) {
          const text = data.content.trim();
          this.history.push({ role: 'assistant', text: `【本地GPT】${text}` });
          return { ok: true, fromLLM: true, text };
        }
        const fallback = this._offlineReply(game, prompt);
        this.history.push({ role: 'assistant', text: `（本地模型未响应：${data.error || '连接失败'}，已切换内置天道引擎）\n${fallback}` });
        return { ok: false, fromLLM: false, text: fallback };
      } catch (_) {
        const fallback = this._offlineReply(game, prompt);
        this.history.push({ role: 'assistant', text: `（本地接口未启动，已切换内置天道推演）\n${fallback}` });
        return { ok: false, fromLLM: false, text: fallback };
      }
    }

    const reply = this._offlineReply(game, prompt);
    this.history.push({ role: 'assistant', text: reply });
    return { ok: true, fromLLM: false, text: reply };
  }

  async talkToDisciple(game, disciple, topic = '') {
    if (!hasSimulationAuthority(game)) {
      return { ok:false, reason:'host_only', fromLLM:false, moodBoost:0, text:'请房主与门人交谈。' };
    }
    if (disciple && (disciple.dead || disciple.hp<=0 || (Array.isArray(game.disciples) && !game.disciples.includes(disciple)))) {
      return { ok:false, reason:'unavailable', fromLLM:false, moodBoost:0, text:'这位门人现在不在。' };
    }
    if (!disciple) {
      return { ok: false, fromLLM: false, speaker: '门人', bg: '', trait: '', mood: 0, moodBoost: 0, text: '四周静悄悄的，没有找到可以交谈的门人。' };
    }

    // 交谈互动略微提振门人心情（含 25 秒冷却防刷）
    const now = Date.now();
    let moodBoost = 0;
    if (!disciple._lastChatAt || now - disciple._lastChatAt > 25000) {
      disciple._lastChatAt = now;
      const before = disciple.mood ?? 80;
      disciple.mood = Math.min(100, before + 4);
      moodBoost = Math.round(disciple.mood - before);
      // 交谈增进好感：每次 +1，每日至多 +5
      const today = game?.day || 1;
      if (disciple._chatAffDay !== today) { disciple._chatAffDay = today; disciple._chatAffCount = 0; }
      if ((disciple._chatAffCount || 0) < 5) {
        disciple._chatAffCount = (disciple._chatAffCount || 0) + 1;
        try { addCompanionAffinity(game, disciple, 1); } catch (_) {}
      }
    }

    // 伙伴羁绊（苏清秋 / 林霜等）
    let bond = null;
    let affinity = 0;
    try {
      bond = getCompanionBondDialogue(game, disciple);
      affinity = bond ? bond.affinity : getCompanionAffinity(game, disciple);
    } catch (_) { bond = null; }
    const bondInfo = bond ? { key: bond.key, tier: bond.tier, hearts: bond.hearts, nextThreshold: bond.nextThreshold, hasNewStory: !!bond.storyTier, claimable: bond.quests.some(q => q.unlocked && q.done && !q.claimed) } : null;

    const traitName = disciple.trait?.name || '平和';
    const traitDesc = disciple.trait?.desc || '';
    const roleLabel = disciple.role === 'soldier' ? '宗门精锐战兵' : '宗门弟子';

    // 读取门人真实心境思绪，让对白紧扣他此刻为何开心/烦闷
    let thoughts = [];
    let moodTarget = Math.round(disciple.mood ?? 80);
    try {
      const summary = summarizeDiscipleMood(game, disciple);
      thoughts = summary.thoughts || [];
      moodTarget = summary.target;
    } catch (_) {
      try { thoughts = getDiscipleMoodThoughts(game, disciple) || []; } catch (__) { thoughts = []; }
    }
    const thoughtText = thoughts.length
      ? thoughts.slice(0, 8).map(t => `${t.label}(${t.delta > 0 ? '+' : ''}${t.delta})`).join('、')
      : '无特别心事';

    if (this.config.enabled && this.config.endpoint) {
      try {
        const summary = this._buildGameSummary(game);
        const discipleInfo = `姓名:${disciple.name}，身份:${roleLabel}，前世出身:${disciple.bg || '山野散修'}，性格特质:${traitName}(${traitDesc})，等级:Lv.${disciple.level || 1}，当前状态:${disciple.state || '巡视中'}，气血:${Math.ceil(disciple.hp || 100)}/${disciple.maxHp || 100}，饱食:${Math.ceil(disciple.hunger ?? 80)}%，心情:${Math.ceil(disciple.mood ?? 80)}/100`;
        const { data } = await this._callProxy([
          {
            role: 'system',
            content: [
              `你正在扮演《灵枢纪元》中的一名角色，请完全以第一人称直接对“掌门”说话。`,
              `角色设定：${discipleInfo}`,
              `你此刻的心境思绪（括号内为对心情的影响）：${thoughtText}。请自然地提及其中影响最大的一两条（如饿了就抱怨、住进大殿就自豪），不要逐条罗列数字。`,
              bond ? `你与掌门的羁绊：好感 ${affinity}/100（${bond.tier >= 3 ? '生死之交，语气亲密真挚' : bond.tier === 2 ? '亲近信赖，可吐露心事' : bond.tier === 1 ? '渐生好感，偶尔提起往事' : '初识客气'}）。` : `你对掌门的好感：${affinity}/100。`,
              `宗门实况：${summary}`,
              `台词风格：极具烟火气与反差萌的国风修仙×现代赛博幽默口吻，贴合你的出身(${disciple.bg})和性格(${traitName})，可顺口吐槽或汇报表世界现状。只输出 1~2 句台词（75字以内），不要带引号外的旁白或动作说明。`,
            ].join('\n'),
          },
          { role: 'user', content: topic || '掌门走过来拍了拍你的肩膀，问你近况如何。' },
        ], { temperature: 0.92, max_tokens: 140, timeoutMs: 12000 });

        if (data.ok && data.content) {
          const text = data.content.trim().replace(/^["“]|["”]$/g, '');
          return {
            ok: true,
            fromLLM: true,
            speaker: disciple.name,
            bg: disciple.bg || '',
            trait: traitName,
            mood: Math.round(disciple.mood ?? 80),
            moodBoost,
            moodTarget,
            thoughts,
            affinity,
            bond: bondInfo,
            text,
          };
        }
      } catch (_) {}
    }

    let text = this._offlineDiscipleReply(game, disciple, thoughts);
    // 伙伴：新羁绊剧情解锁时主动提起，平时也会说出专属闲谈
    if (bond && bond.present && !thoughts.some(t => t.delta <= -10)) {
      if (bond.storyTier) {
        text = `掌门……有些往事，我想单独讲给你听。（${bond.hearts} 好感 ${affinity} · 专属羁绊剧情已解锁）`;
      } else if (bondInfo?.claimable) {
        text = `掌门，你答应我的事……真的做到了！我有东西要给你。（羁绊任务已完成，可领取奖励）`;
      } else if (Math.random() < 0.35 && Array.isArray(bond.text) && bond.text[0]) {
        text = bond.text[0];
      }
    }
    return {
      ok: true,
      fromLLM: false,
      speaker: disciple.name,
      bg: disciple.bg || '',
      trait: traitName,
      mood: Math.round(disciple.mood ?? 80),
      moodBoost,
      moodTarget,
      thoughts,
      affinity,
      bond: bondInfo,
      text,
    };
  }

  // 根据心境思绪生成台词候选：最强烈的负面思绪优先吐槽，其次是最开心的事
  _thoughtDrivenLines(game, disciple, thoughts) {
    if (!Array.isArray(thoughts) || thoughts.length === 0) return { urgent: [], normal: [] };
    const linesFor = (t) => {
      if (!t) return [];
      const fn = THOUGHT_LINES[t.id];
      if (fn) return fn(game, disciple) || [];
      if (String(t.id).startsWith('mem_') || String(t.id).startsWith('pmem_')) {
        return t.delta > 0
          ? [`最近大伙儿都在议论「${t.label}」，宗门上下士气高昂，我也跟着乐呵呵的！`, `「${t.label}」——这事我能吹一年！跟着掌门果然没错！`]
          : [`「${t.label}」这件事……我心里还堵得慌，掌门容我缓两天。`, `说起「${t.label}」，大伙儿夜里都睡不安稳，掌门也要保重啊。`];
      }
      return [];
    };
    // 「掌门亲切交谈」在每次对话时必然存在，不作为话题主轴，避免台词重复
    const pool = thoughts.filter(t => t && t.id !== 'chat');
    const neg = pool.filter(t => t.delta < 0).sort((a, b) => a.delta - b.delta);
    const pos = pool.filter(t => t.delta > 0).sort((a, b) => b.delta - a.delta);
    const urgent = [];
    const normal = [];
    if (neg[0] && neg[0].delta <= -8) urgent.push(...linesFor(neg[0]));
    if (neg[0] && neg[0].delta > -8) normal.push(...linesFor(neg[0]));
    if (pos[0]) normal.push(...linesFor(pos[0]));
    if (pos[1] && pos[1].delta >= 6) normal.push(...linesFor(pos[1]));
    // 心情极好且有多条好事时，把最开心的两件事串成一句自然的感慨
    if (pos.length >= 2 && neg.length === 0) {
      normal.push(`又是${pos[0].label}，又是${pos[1].label}——在咱宗门的日子，比从前在废土里强太多了！`);
    } else if (neg.length >= 2 && neg[0].delta + neg[1].delta <= -14) {
      urgent.push(`掌门，实不相瞒……${neg[0].label}，再加上${neg[1].label}，我这心境快撑不住了。`);
    }
    return { urgent, normal };
  }

  _offlineDiscipleReply(game, disciple, thoughts = null) {
    let moodThoughts = thoughts;
    if (!Array.isArray(moodThoughts)) {
      try { moodThoughts = getDiscipleMoodThoughts(game, disciple) || []; } catch (_) { moodThoughts = []; }
    }
    const { urgent, normal } = this._thoughtDrivenLines(game, disciple, moodThoughts);
    // 强烈负面思绪（饿肚子、重伤、尸毒、血月……）会被门人优先说出口
    if (urgent.length && Math.random() < 0.75) {
      return urgent[Math.floor(Math.random() * urgent.length)];
    }

    const pool = [];
    // 心境思绪台词加权混入（约占一半概率）
    if (normal.length && Math.random() < 0.55) {
      return pickOne(normal);
    }
    const bg = disciple.bg || '';
    const traitId = disciple.trait?.id || '';
    const state = disciple.state || '';

    // 1. 紧急局势 / 个人状态高优先台词
    if (game?.isBloodMoon || (game?.bloodMoonWarning || 0) > 0) {
      pool.push(
        `掌门！血月当空、尸气冲天！我身为【${bg || '本宗弟子'}】绝不后退半步，炮塔和刀剑都准备就绪了！`,
        '天色发红了掌门！快把电桩和雷电塔顶满，今晚咱们跟白骨魔尸潮拼了！'
      );
    } else if ((disciple.hunger ?? 100) < 35) {
      pool.push(
        '掌门……我肚子饿得咕咕叫了，能不能分我一桶【赛博灵能泡面】或者灵米仙膳呀？',
        '人是铁饭是钢，修仙也得干饭啊掌门！仓库里要是缺粮，我干完手头活就去收灵稻！'
      );
    } else if ((disciple.hp ?? 100) < (disciple.maxHp ?? 100) * 0.55) {
      pool.push(
        '嘶……刚才挨了妖魔一下有点疼，掌门不用担心，我靠篝火缓口气很快又能上阵！',
        '受了点轻伤，待我调息片刻恢复气血，回头连本带利讨回来！'
      );
    } else if (game?.power && game.power.use > game.power.gen) {
      pool.push(
        `掌门！咱灵能电网超负荷啦（${game.power.gen}/${game.power.use}kW），传送带和机器都在喘粗气，赶紧多补几座发电桩吧！`
      );
    } else if ((disciple.mood ?? 80) < 52) {
      pool.push(
        '最近连轴转有点累，掌门要不建几间【青瓦弟子居】或者煮壶安神清心茶大伙儿歇歇？'
      );
    } else if ((disciple.mood ?? 80) >= 92) {
      pool.push(
        `在【${game?.sectName || '咱宗门'}】干活太舒坦了！我感觉离顿悟大道就差临门一脚！`
      );
    }

    // 2. 专属出身台词（全部 22 种出身定制）
    if (BACKGROUND_BANTER[bg]) {
      pool.push(...BACKGROUND_BANTER[bg]);
    }

    // 3. 性格特质专属台词
    if (TRAIT_QUIPS[traitId]) {
      pool.push(TRAIT_QUIPS[traitId]);
    }

    // 4. 当前行动状态台词
    if (state.includes('激战')) {
      pool.push(`掌门小心侧翼！我正【${state}】，这帮妖魔休想越雷池一步！`);
    } else if (state.includes('灵田')) {
      pool.push('这片灵田土质越来越肥沃了，照这长势，过不了多久就能堆满粮仓！');
    } else if (state.includes('科研') || state.includes('悟道')) {
      pool.push('我在天工书院推演的符阵模型快收敛了，下一项纪元科技指日可待！');
    } else if (state.includes('采伐') || state.includes('修')) {
      pool.push('灵材源源不断进仓的感觉真爽！掌门想扩建工厂还是修奇观尽管吩咐！');
    }

    if (pool.length === 0) {
      pool.push(`掌门好！我正忙着【${state || '巡视宗门'}】，有啥差遣随时喊我！`);
    }

    // 避免连续两次抽到同一句
    let idx = Math.floor(Math.random() * pool.length);
    if (pool.length > 1 && idx === disciple._lastLineIdx) {
      idx = (idx + 1) % pool.length;
    }
    disciple._lastLineIdx = idx;
    return pool[idx];
  }

  async generateDynamicEvent(game) {
    if (this.config.enabled && this.config.endpoint) {
      try {
        const summary = this._buildGameSummary(game);
        const { data } = await this._callProxy([
          {
            role: 'system',
            content: [
              '你是国风修仙×现代赛博沙盒游戏《灵枢纪元》的天道叙事事件导演。',
              '严格只输出合法 JSON 对象，不要包含任何 Markdown 代码块或多余说明，格式：',
              '{"title":"8字内风趣或史诗标题","desc":"65字内中国传统+修仙+现代末世反差感奇遇描述","choiceA":"果断进取选项(16字内)","choiceB":"稳健科技/外交选项(16字内)"}',
              `当前局势：${summary}`,
            ].join('\n'),
          },
          { role: 'user', content: '结合当前宗门局势，为玩家生成一个极具想象力的突发奇遇事件。' },
        ], { temperature: 0.92, max_tokens: 280 });

        if (data.ok && data.content) {
          const cleaned = data.content.replace(/```json|```/gi, '').trim();
          const match = cleaned.match(/\{[\s\S]*\}/);
          if (match) {
            const parsed = JSON.parse(match[0]);
            return {
              badge: '本地GPT · 天道奇遇',
              title: parsed.title || '灵脉异变',
              desc: parsed.desc || '一道赛博灵光划破苍穹，天道法则为之一震。',
              choices: [
                {
                  label: `${parsed.choiceA || '果断探索'}（+75 灵币，+55 修为，+5 纯化灵石）`,
                  run: (g) => {
                    g.addItem('credits', 75);
                    g.player.cult += 55;
                    g.addItem('spirit_stone', 5);
                    g.audio?.play('coin');
                    g.addLog(`【本地GPT奇遇】完成抉择，宗门气运大涨！`, 'ai');
                  },
                },
                {
                  label: `${parsed.choiceB || '稳健推演'}（+55 悟道科研，+6 精铁锭，+2 符篆芯片）`,
                  run: (g) => {
                    g.addItem('science', 55);
                    g.addItem('iron', 6);
                    g.addItem('chip', 2);
                    g.audio?.play('magic');
                    g.addLog(`【本地GPT奇遇】潜心解析天机，科研与工坊双精进！`, 'ai');
                  },
                },
              ],
            };
          }
        }
      } catch (_) {}
    }
    return null;
  }

  _offlineReply(game, prompt) {
    const q = String(prompt || '').toLowerCase();
    const eraDef = ERAS[game.era || 0] || ERAS[0];
    const realmDef = REALMS[game.player?.realm || 0] || REALMS[0];
    const has = (...keys) => keys.some(k => q.includes(k));

    if (has('羁绊', '好感', '伙伴', '苏清秋', '林霜', '云渺', '沈万山', '赠礼', '长老')) {
      return `【羁绊伙伴指点】苏清秋、林霜、太虚仙子云渺、青云大掌柜沈万山四位伙伴各有三段专属剧情，好感达 30 / 60 / 90 时逐一解锁，并附带个人羁绊任务（完成可得高阶卷轴、机甲核、道果点与专属称号）。提升好感：每日交谈（每次 +1，每日至多 +5）、赠送心仪之物、让门人心情保持 75 以上；沈万山随灵市交易与青云商镇交情增长，云渺则随掌门破境与探访奇观增长。`;
    }
    if (has('卷轴', '技能', '法诀', '神通', '剑雨', '神雷', '陨星', '火球', '剑域', '施法')) {
      const scrollIds = ['scroll_fireball', 'scroll_sword_rain', 'scroll_heal_array', 'scroll_lightning', 'scroll_meteor', 'scroll_star_domain'];
      const owned = scrollIds.filter(id => (game.inv?.[id] || 0) > 0).length;
      return `【修仙技能卷轴指点】卷轴可无限次施放，只耗灵气不耗卷轴本身！在工坊拓印或遇奇遇获取，放入背包第一行即可从底部物品栏装备施放。境界门槛：烈焰火球诀(凡人) → 青冥剑雨诀(炼气初期) → 回春太极阵(炼气圆满) → 九霄神雷诀(筑基) → 天外陨星大阵(金丹) → 诛仙破界剑域(元婴)。掌门现为【${realmDef.name}】，已藏 ${owned}/6 卷。守血月用剑雨清场、打 Boss 用神雷连锁，灵气不足时以聚气丹或赛博灵能泡面回蓝；【上古剑仙残魂】与【诸天星商】奇遇更可白得高阶卷轴！`;
    }
    if (has('重炮', '破城炮', '火炮', '大炮', '轨道', '信标', '军备', '军团', '冲车')) {
      return `【工业重炮指点】先研「天工蒸汽符学」，在工坊组装【破城火炮套件】(精铁+赤铜+煤)，再以 1 套件 +14 精铁 +8 赤铜锻造【天工单兵破城炮】：零灵气消耗、每发 4 弹药、范围爆破且破城 3 倍伤！后期研「赛博修仙飞升论」可造【天基轨道离子信标】，耗 2 聚灵电池召唤离子光柱 3.5 倍毁城。配合产线量产【制式玄铁军备】武装剑修先锋与灵能火枪营，破城套件组建天工破城冲车，即可强攻要塞！当前弹药 ${Math.floor(game.inv?.ammo || 0)}、套件 ${Math.floor(game.inv?.siege_kit || 0)}。`;
    }
    if (has('大殿', '登座', '宝座', '统筹', '蓝图', '规划', '心情', '心境', '思绪')) {
      return `【太初宗门大殿登座规划】在【营造】亲手建成【太初宗门大殿】后，走近宝座按 F 登座即开启宗门统筹规划模式：划定建筑蓝图由门人自动施工、框选门人调遣。规划要诀：① 先铺青瓦弟子居（每座住 3 人，大殿再住 4 人），住房不足门人会心情低落；② 大殿本身给全宗「太初宗门大殿庇佑」+12 心情，掌门坐镇另 +4；③ 篝火/灵灯、丹灶、炮塔环绕大殿布局，可消除「长夜无灯」「山门无炮塔」等负面思绪。在【宗门面板 P】可查看每位门人的逐条心境思绪！`;
    }
    if (has('室内', '货架', '药房', '便利店', '搜刮', '多格')) {
      return `【多格室内废墟指点】东侧旧世街区有 5×4 / 6×5 的可入室现代建筑：从南向大门进入，室内分布 3 处独立货架/药柜/工作台，逐一靠近按 F 搜刮！药房与五金铺内各潜伏 1 只游荡魔尸，进门前按住 Shift 潜行（惊动率从室内 28% 降至 12%），并备好战术绷带与清毒抗生素。已搜刮的货架每 5 天自动补货，可规划固定拾荒路线；若遇【旧世军火库】奇遇，还能一次性捣出军备与破城套件！`;
    }
    if (has('多元宇宙', '征伐', '位面', '主宰', '星域', '星河', '星海', '飞升')) {
      const scale = game.cosmos?.maxScale || 0;
      return `【多元宇宙征伐指点】打开【九州星图 M】统御当前层级至少六成领地即可「破界升维」：九州大陆 → 沧澜灵星 → 太初星系 → 紫微星河 → 鸿蒙星海 → 大千宇宙 → 第 N 重多元宇宙。诸天战力 = 掌门境界道果 + 宗门战团 + 灵兽 + 灵田基业 + 电网产能 + 科技 + 已统御星域，故种田、建产线、研科技都在为星海远征蓄力！友好星域可赠礼和平归附，敌对位面需战力碾压。宗门当前已至第 ${scale} 重尺度，升维越高每日朝贡与机甲核奖励越丰厚。`;
    }

    if (q.includes('产线') || q.includes('自动') || q.includes('传送带') || q.includes('电')) {
      return `【天工产线指点】先研「天工蒸汽符学」，在西侧矿脉放【自动灵脉钻机】，按 T 调出口接【符能传送带】→【自动符篆熔炉】→【吸灵储物枢纽】即可全自动冶炼入库！当前电网 ${game.power?.gen || 0}/${game.power?.use || 0}kW，建【风雷电桩/光伏八卦阵】保供电不卡顿。`;
    }
    if (q.includes('尸') || q.includes('废墟') || q.includes('感染') || q.includes('血月') || q.includes('潜行')) {
      return `【抗尸与搜刮指点】东侧现代废墟每 5 天会自动刷新物资，按住 Shift 潜行搜刮可大幅降低被魔尸发现的风险！每逢第 4、8、12 日夜爆发血月尸潮，务必提前建【青砖阵法墙】+【九霄雷电炮塔】并常备【清毒抗生素】与【机甲修理包】。`;
    }
    if (q.includes('兽') || q.includes('骑') || q.includes('山海') || q.includes('绝技')) {
      return `【山海驭兽指点】野外灵兽可用【镇魂麻醉镖】远射或靠近按 F 喂食偏好食物驯服！九色灵鹿驯服后可散发灵泉光环加速灵田生长 +50%，玄铁蛮牛可辅助采矿，青鸾与机甲麒麟更可御空越水！按 R 骑乘，按 Q 施展灵兽专属绝技！`;
    }
    if (q.includes('攻城') || q.includes('地图') || q.includes('外交') || q.includes('商队') || q.includes('劫掠') || q.includes('星') || q.includes('宇宙') || q.includes('升维')) {
      return `【九州与诸天经略指点】打开【九州星图 M】：关系 < -50 的敌对势力会派劫掠队偷袭，攻占或赠礼可根除威胁；关系 ≥ 70 的友邦定期派商队送礼，≥ 85 可免费和平归附！统御 5 处以上领地后更可「破界升维」，一路从九州大陆征战至沧澜灵星、太初星系、紫微星河乃至无限多元宇宙！`;
    }
    if (q.includes('钱') || q.includes('种田') || q.includes('灵市') || q.includes('泡面') || q.includes('丹')) {
      return `【农商炼丹指点】用灵锄垦田种光伏灵麦与寒冰莲，趁【青云灵市 V】高价卖出快速致富！工坊还可制作【赛博灵能泡面】、【续命灵能冰美式】、【青云百花灵酿】与终极【九转金丹】，续航悟道两不误！`;
    }
    if (q.includes('境界') || q.includes('渡劫') || q.includes('boss') || q.includes('门人')) {
      return `【修仙与宗门指点】掌门当前为【${realmDef.name}】，服用丹药或刷怪攒够修为即可点击「渡劫突破」暴涨属性！在【宗门面板 P】不仅可分配门人岗位，还能点击「 交谈」与门人闲聊解闷并提振心情！`;
    }
    let extraTip = '';
    const scrollIds = ['scroll_fireball', 'scroll_sword_rain', 'scroll_heal_array', 'scroll_lightning', 'scroll_meteor', 'scroll_star_domain'];
    const hasPalace = !!game._moodEnvCache?.palace;
    if (!scrollIds.some(id => (game.inv?.[id] || 0) > 0)) extraTip = '；④ 在工坊拓印一卷【烈焰火球诀】，修仙技能卷轴可无限施放，守夜清怪事半功倍';
    else if (!hasPalace) extraTip = '；④ 尽早建成【太初宗门大殿】并登座，全宗心情 +12 且可蓝图统筹自动施工';
    else if (!(game.inv?.siege_kit > 0)) extraTip = '；④ 量产【破城火炮套件】锻造工业重炮与破城冲车，为攻坚要塞与诸天征伐蓄力';
    else extraTip = '；④ 统御六成领地后破界升维，一路征伐至多元宇宙';
    return `【天道推演】观贵宗「${game.sectName}」正处【${eraDef.name}】：库存灵币 ${Math.floor(game.inv?.credits || 0)}、科研 ${Math.floor(game.inv?.science || 0)}、电网 ${game.power?.gen || 0}/${game.power?.use || 0}kW。当前建议：① 建【天工悟道书院】冲科技解锁高纪元红利；② 铺设钻机+传送带产线自动炼铁出芯片；③ 关注九州外交，安抚友邦收商队赠礼、备战血月与敌对劫掠${extraTip}！`;
  }
}
