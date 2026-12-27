// 城池复兴。所有坐标落在本城实景上；工匠在两坊间轮班，旧货保留原品类。
import { ITEMS } from './config.js';
import { tax } from './cityIndustry.js';
import { budget } from './cityWatch.js';
import * as Relief from './cityRelief.js';

export const MEETING = [31, 16];
export const DISTRICT = { market: 1, craft: 2 };
export const COOLDOWN = 3;
export const MAX_HELP = 1000000;

// 诉求的第一处修复点优先落在本局受损的城防上，第二处和后续事件取自本城地形。
function request(name, role, gender, line, goods, kind, sites) {
  return { name, role, gender, line, goods, kind, sites };
}
function district(name, art, x, y, cost) {
  return { name, art, x, y, cost };
}
export const CITIES = Object.freeze({
  qingyun: {
    route: '河心浮桥', crossing: [[8,14,18,14], [20,14,24,14]],
    districts: [
      district('百舸米市', 'rice', 25,9, { wood:12, rice:5, credits:100 }),
      district('曲水酒坊', 'wine', 26,20, { wood:8, rice:6, wild_honey:1, credits:120 }),
    ],
    product: ['spirit_wine',2],
    requests: [
      request('江照晚','摆渡人','F','船缆断了，病人过不了河。去找旧船索，拉起河心浮桥。', { wood:8, beast_leather:2 }, 'relay',
        [[20,10,'取旧船索'], [17,14,'架起浮桥']]),
      request('程禾','粮栈掌柜','M','水退以后谷仓返潮，南北两堆稻谷都得翻晒。', { rice:5 }, 'pair',
        [[22,8,'翻晒北仓'], [21,20,'翻晒南仓']]),
      request('阿萤','夜航船娘','F','堤灯灭了。点亮三盏引航灯，晚船才敢靠岸。', { coal:6, copper:2 }, 'lights',
        [[10,9,'北滩'], [14,14,'河心'], [10,20,'南滩']]),
    ],
  },
  xuantian: {
    route: '回风栈道', crossing: [[11,14,19,14]],
    districts: [
      district('问剑茶棚', 'tea', 24,9, { wood:12, stone:8, spirit_meal:2, credits:130 }),
      district('断锋铸甲所', 'armory', 24,20, { iron:10, coal:6, steel_bearing:2, credits:160 }),
    ],
    product: ['war_gear',2],
    requests: [
      request('燕栖','守桥剑士','F','收好断剑，再把另一头的绳桩打牢。以后走中间的栈道。', { iron:5, wood:6 }, 'pair',
        [[20,8,'收拢残剑'], [20,21,'加固桥桩']]),
      request('商远','铸剑匠','M','三座剑台互相牵引，得一齐亮起才能开炉。', { spirit_stone:3, iron:3 }, 'lights',
        [[22,6,'霜刃'], [22,14,'藏锋'], [22,22,'回鞘']]),
      request('徐砚','剑馆学徒','M','给山道巡夜的人送壶热茶吧。壶就在北馆的灶上。', { artisan_green_tea:2 }, 'relay',
        [[27,7,'接过热茶'], [8,21,'送至山口']]),
    ],
  },
  mojia: {
    route: '穿城轨道', crossing: [[19,14,23,14]],
    districts: [
      district('百工集', 'tools', 25,8, { iron:6, copper:6, scrap:4, credits:140 }),
      district('木牛机坊', 'motor', 26,21, { steel_bearing:4, copper:5, chip:2, credits:180 }),
    ],
    product: ['servo_motor',2],
    requests: [
      request('墨萤','轨道匠','F','轨车卡在断轨上。三座继电器同步后，吊臂就能合轨。', { copper:5, scrap:4 }, 'lights',
        [[23,8,'上行'], [23,14,'调度'], [23,21,'下行']]),
      request('方矩','木牛领班','M','运料的木牛跛了，劳烦把轴销送到西场。', { steel_bearing:3 }, 'relay',
        [[34,6,'领轴销'], [9,14,'更换轮轴']]),
      request('纪平','试机师','M','雷雨后两排线圈在打火。请分别复位，不拘先后。', { battery:2 }, 'pair',
        [[13,6,'复位天枢'], [13,22,'复位地枢']]),
    ],
  },
  chiyan: {
    route: '赤炉冷却廊', crossing: [[19,11,21,11],[19,18,21,18]],
    districts: [
      district('炭火夜市', 'grill', 27,8, { stone:12, coal:5, meat:3, credits:130 }),
      district('炮车总作', 'mortar', 27,21, { iron:10, steel_bearing:3, ammo:8, credits:210 }),
    ],
    product: ['siege_kit',2],
    requests: [
      request('罗砾','浇铸班头','M','铁水漫上两条廊道，得给南北引水口都除渣。', { stone:10, scrap:3 }, 'pair',
        [[22,11,'疏通北渠'], [22,18,'疏通南渠']]),
      request('炎笙','炉医','F','西边炉工烫伤了。拿一罐清膏送到炉前。', { hemostatic_bandage:2 }, 'relay',
        [[35,18,'取清膏'], [12,14,'给炉工敷药']]),
      request('伍鹤','风箱师','M','三座鼓风炉共用一根轴，风压要一起稳住。', { mechanism_gear:2, coal:4 }, 'lights',
        [[17,9,'北炉'], [17,14,'总炉'], [17,20,'南炉']]),
    ],
  },
  baigu: {
    route: '归魂石径', crossing: [[23,9,26,9],[23,20,26,20]],
    districts: [
      district('还乡药集', 'herb', 23,8, { wood:8, lingzhi:2, bandage:3, credits:140 }),
      district('温脉药庐', 'salve', 23,21, { stone:12, spirit_stone:4, lingzhi:3, credits:160 }),
    ],
    product: ['meridian_salve',3],
    requests: [
      request('苏归宁','守灯人','F','旧营地还留着无主名牌。请带来崖下，让家人有路祭扫。', { wood:6, spirit_stone:2 }, 'relay',
        [[21,6,'收取名牌'], [24,19,'立起路碑']]),
      request('唐止','采药师','M','墓道里阴气重，请把南北石室的药圃都引到光下。', { lingzhi:2 }, 'pair',
        [[15,6,'揭北圃苇帘'], [15,23,'揭南圃苇帘']]),
      request('白露','药童','F','药香散不出去。三盏长明灯一起燃起才能引风。', { coal:4, spirit_stone:2 }, 'lights',
        [[28,7,'迎魂'], [28,14,'安眠'], [28,22,'送归']]),
    ],
  },
  cybertianting: {
    route: '星轨引桥', crossing: [[24,10,28,10],[24,19,28,19]],
    districts: [
      district('星帆商埠', 'sails', 25,7, { alloy_plate:2, iron:6, credits:220 }),
      district('星砂刻坊', 'etch', 25,22, { copper:8, chip:4, battery:2, credits:280 }),
    ],
    product: ['vein_microchip',2],
    requests: [
      request('云岫','领航官','F','引桥断电，补给船在空转。让三颗泊位星同时亮起来。', { battery:2, chip:2 }, 'lights',
        [[30,7,'北泊位'], [30,15,'中泊位'], [30,22,'南泊位']]),
      request('裴星河','舷外工','M','太阳风刮松了两座信标，巡一趟外甲板吧。', { alloy_plate:1, scrap:3 }, 'pair',
        [[12,7,'锁紧北锚'], [12,22,'锁紧南锚']]),
      request('小满','信使','F','归乡名册还在西港。把它送到东边的船主手上。', { power_cell:2 }, 'relay',
        [[8,14,'领取船册'], [37,18,'交付船主']]),
    ],
  },
});

const bounded = (n, cap) => Number.isSafeInteger(n) ? Math.max(0, Math.min(n, cap)) : 0;
const taskAt = (id, n) => CITIES[id].requests[n % CITIES[id].requests.length];
const taskSize = task => task.kind === 'lights' ? 7 : 3;
const lampMoves = [3,7,6]; // 两端点动自己与中灯，中间点动全排。

// 一城只有一个未办完的请求。明细、物价、坐标由本地配置读取，存档不接收自定义奖励。
export function normalizeOffice(id, raw, level) {
  const helped = bounded(raw?.helped, MAX_HELP);
  const built = level && helped ? bounded(raw?.built,3) : 0;
  const requested = bounded(raw?.active, 2);
  const active = (built & requested) || (built & DISTRICT.market) || (built & DISTRICT.craft);
  // 早期存档可能已接下第四次旧托付。保留步骤和物资单，交付后再开互助路线。
  const legacy=helped>=3 && raw?.started===true && (!raw.coop || raw.legacy===true);
  const coop=Relief.normalize(raw?.coop,helped,level);
  const project=helped>=3 && !legacy;
  const started=raw?.started===true && (!project || (!!level && coop.built!==3));
  const task = taskAt(id, helped);
  let steps = started ? bounded(raw?.steps,project ? 2 : taskSize(task) - 1) : 0;
  if (project && (coop.built & steps)) steps=0;
  if (!project && task.kind === 'relay') steps &= 1;
  return {
    helped, built, active, started, steps, coop, legacy,
    cleared: helped > 0 || (started && raw?.cleared === true),
    lastHelp: helped ? bounded(raw?.lastHelp, 1e8) : 0,
    lastShift: built ? bounded(raw?.lastShift, 1e8) : 0,
    extra: Math.min(helped, bounded(raw?.extra, 3)),
    reserve: built & 2 ? bounded(raw?.reserve, CITIES[id].product[1] * 6) : 0,
    seq: bounded(raw?.seq, 1e9),
  };
}

export function currentRequest(id, row) {
  const person=taskAt(id,row.office.helped);
  return Relief.advanced(row.office) ? {...person,...Relief.project(id)} : person;
}

export function nextRequestDay(row) {
  return row.office.lastHelp ? row.office.lastHelp + COOLDOWN : 1;
}

export function due(row, day) {
  return row?.mode === 'annex' &&
    (!Relief.advanced(row.office) || (!!row.level && row.office.coop?.built!==3)) &&
    (row.office.started || day >= nextRequestDay(row));
}

export function materialList(goods) {
  return Object.entries(goods).map(([id, n]) => (ITEMS[id]?.name || id) + ' ×' + n).join('　');
}

export function inventory(id, row, staple) {
  const held = [];
  if (row.stock > 0) held.push([staple[0], row.stock]);
  if (row.office.reserve > 0) held.push([CITIES[id].product[0], row.office.reserve]);
  return held;
}

export function output(id, row, staple) {
  return row.office.active === DISTRICT.craft ? CITIES[id].product : staple;
}

export function storageDays(row) { return row.office.helped >= 3 ? 6 : 4; }

export function dailyTax(row, active = row.office.active) {
  const full = Math.round(row.base * 1.5);
  const base=Math.round(full * (active === DISTRICT.craft ? 0.8 : active === DISTRICT.market ? 1.2 : 1));
  const actual=active===row.office.active;
  return Math.max(0,budget(row,tax(row,base,actual),actual)-Relief.fee(row));
}

// 一次只能开一处，重开已建的街区不再扣料。无论当前在哪个界面都使用同一份报价。
export function districtPlan(id, row, index, day) {
  if (row?.mode !== 'annex' || (index !== 0 && index !== 1)) return null;
  const office = row.office;
  const site = CITIES[id].districts[index];
  const bit = 1 << index;
  const built = !!(office.built & bit), active = office.active === bit;
  const reason = active ? 'working' : row.industry?.kind ? 'in_progress' : !row.level ? 'no_workshop' : !office.helped ? 'no_favor'
    : !built && office.built && office.helped < 2 ? 'second_favor'
    : office.lastShift >= day ? 'busy' : '';
  return { index, site, bit, active, built, reason, tax: dailyTax(row, bit), cost: built ? null : site.cost };
}

export function stageText(office) {
  if (office.coop?.built) return office.coop.built===3 ? '两社齐备' : '互助开张';
  return ['待安顿', '街巷通行', '两坊可建', '商旅归来'][Math.min(3, office.helped)];
}

// 不替换城防记录。取实际打坏且能靠近的一处缺口，在首次施工前需要先清障。
export function repairNeeded(world, row) {
  return !!(row.scar?.length && world.repairPoint && !row.office.cleared);
}

export function requestGoods(world, row) {
  const goods = currentRequest(world.operation.id, row).goods;
  if (!repairNeeded(world, row)) return goods;
  return { ...goods, stone: (goods.stone || 0) + Math.min(8, 2 * row.scar.length) };
}

export function lampSolution(steps) {
  for (let mask = 1; mask <= 7; mask++) {
    let next = steps;
    for (let i=0; i<3; i++) if (mask & (1 << i)) next ^= lampMoves[i];
    if (next === 7) return mask;
  }
  return 0;
}

export function taskMarks(world, row) {
  const id = world.operation.id;
  const task = currentRequest(id, row);
  const o = row.office;
  if (!o.started) return [];
  if (task.kind==='coop') return Relief.marks(id,o);
  if (repairNeeded(world, row)) return [[...world.repairPoint, '清理破损城防', 'clear', 0, o.seq]];
  const result = [];
  for (const [i, [x, y, title]] of task.sites.entries()) {
    if (task.kind === 'relay' && i !== o.steps) continue;
    if (task.kind === 'pair' && (o.steps & (1 << i))) continue;
    const label = task.kind === 'lights' ? '拨动' + title : title;
    result.push([x, y, label, 'task', i, o.seq]);
  }
  return result;
}

// 只计算下一份进度，由 siegeCampaign 核对房主、城籍、站位和票据再落账。
export function advance(world, row, day, kind, index, seq) {
  const o = row.office;
  if (seq !== o.seq || !due(row, day)) return null;
  const task = currentRequest(world.operation.id, row);
  if (task.kind==='coop') return Relief.advance(world.operation.id,row,day,kind,index);
  const update = { seq: o.seq + 1 };
  if (kind === 'help') {
    if (o.started) return null;
    // 三灯初态各不相同。任何状态均能恢复，不会误按锁死。
    const steps = task.kind === 'lights' ? (o.helped % 5) + 1 : 0;
    return { ...update, started: true, steps };
  }
  if (kind !== 'supply') {
    if (!taskMarks(world, row).some(a => a[3] === kind && a[4] === index)) return null;
    if (kind === 'clear') return { ...update, cleared: true };
    const steps = task.kind === 'lights' ? o.steps ^ lampMoves[index] : o.steps | (1 << index);
    if (steps !== taskSize(task)) return { ...update, steps };
  }
  return {
    ...update, helped: Math.min(MAX_HELP, o.helped + 1), lastHelp: day,
    started: false, steps: 0, cleared: true, legacy:false, extra: Math.min(3, o.extra + 1),
  };
}
