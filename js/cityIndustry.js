// Local households take over an active district for a finite contract. No
// queue carries inventory objects, combat state or references to a city map.
import { ITEMS } from './config.js';

export const WORKS = Object.freeze({
  qingyun:{
    civil:['封窖酒船',{rice:6,wild_honey:2},['artisan_aged_wine',3]],
    levy:['船帮护送',{wood:12,beast_leather:3},['spirit_jerky',7]],
    aid:'舟盾', effect:'挡下两次机关冲击',
  },
  xuantian:{
    civil:['茶商护契',{artisan_green_tea:2,wood:6},['jade_incense',9]],
    levy:['剑卫出山',{iron:8,coal:4},['army_armor',7]],
    aid:'破甲', effect:'守将损失现有一成五气血，短时露出破绽',
  },
  mojia:{
    civil:['机巧义肢',{copper:6,steel_bearing:2},['bionic_exo_tendon',3]],
    levy:['匠师破障',{chip:2,copper:4},['mech_repair_kit',3]],
    aid:'锁塔', effect:'使现存敌塔至少停火十八秒',
  },
  chiyan:{
    civil:['炉城压锭',{iron:8,coal:6},['adamantine_bar',5]],
    levy:['攻城炮队',{iron:12,ammo:10},['siege_cannon_crate',1]],
    aid:'轰门', effect:'轰击最近一组城门，削去八成当前耐久',
  },
  baigu:{
    civil:['药圃养芝',{lingzhi:3,spirit_stone:3},['pill_foundation',4]],
    levy:['随军医户',{bandage:3,lingzhi:2},['meridian_salve',7]],
    aid:'救护', effect:'掌门与随军门人恢复三成气血',
  },
  cybertianting:{
    civil:['民用星舟',{alloy_plate:2,chip:2},['ship_hull',2]],
    levy:['天门星使',{battery:3,chip:3},['rocket_module',2]],
    aid:'定星', effect:'使守军失神三秒，守将效果减半',
  },
});

export const SHIFT_DAYS=3;
export const MAX_CHARGES=2;
// 军坊的地面战令与救援令共用库存，不为航次复制第二份。
export const FLIGHT_AID=Object.freeze({
  chiyan:       {name:'赤炎降温', use:'深井降温', tip:'井温达到 32% 后降温 32 个百分点'},
  cybertianting:{name:'天门跃层', use:'深井跃层', tip:'采出首层后跃至下一层，矿样仍需收钻'},
  mojia:        {name:'墨家接缆', use:'打捞接缆', tip:'断缆后远程接回动力舱，修复一处破损'},
  xuantian:     {name:'玄天扫雷', use:'打捞扫雷', tip:'清除动力舱周围 360 范围内最近两枚磁雷'},
  qingyun:      {name:'青云舟盾', use:'护航舟盾', tip:'现有守护结束后，为驳船挡住 6 秒炮火'},
  baigu:        {name:'白骨修补', use:'护航修补', tip:'修复驳船，最多恢复总耐久的四成'},
});
export function flightStock(game,id) {
  const row=game.siegeCampaign?.[id], batch=row?.industry;
  if (!Object.hasOwn(FLIGHT_AID,id) || row?.mode!=='annex' || !(row.level>0) ||
      !Number.isSafeInteger(batch?.aid) || batch.aid<=0 || batch.aid>MAX_CHARGES ||
      !Number.isSafeInteger(batch.levies) || batch.levies<batch.aid) return null;
  const site=game.settlements?.find(s=>s.id===id);
  return site && (site.faction==='player' || site._capturedByPlayer) ? batch:null;
}
const bounded=(n,max)=>Number.isSafeInteger(n)?Math.max(0,Math.min(n,max)):0;
export function normalizeBatch(raw,office) {
  const enabled=!!office?.active;
  const kind=enabled && raw?.kind===office.active ? office.active : 0;
  const launched=kind?bounded(raw?.day,1e8):0;
  const levies=enabled?bounded(raw?.levies,1000000):0;
  return {
    kind:launched?kind:0, day:launched, steps:launched?bounded(raw?.steps,SHIFT_DAYS):0,
    expedited:!!launched && raw?.expedited===true,
    homes:enabled?bounded(raw?.homes,1000000):0, levies, aid:Math.min(levies,bounded(raw?.aid,MAX_CHARGES)),
  };
}
export const working=row=>!!row?.industry?.kind && row.industry.steps<SHIFT_DAYS;
export const ready=row=>!!row?.industry?.kind && row.industry.steps===SHIFT_DAYS;
export function plan(id,row,index) {
  if(!Object.hasOwn(WORKS,id) || row?.mode!=='annex' || !row.level || !row.industry || (index!==0&&index!==1)) return null;
  const batch=row.industry, kind=index+1, city=WORKS[id];
  const [name,cost,product]=index?city.levy:city.civil;
  const funded=batch.kind===kind;
  const delivered=funded && ready(row);
  const reason=row.office.active!==kind ? 'off_shift' : funded && !delivered ? 'in_progress' : '';
  const next=index?(batch.aid>=MAX_CHARGES?'支援已满，本批只收货':'调令 +1 · '+city.aid+'或'+FLIGHT_AID[id].use):batch.homes?'每批附送 90 币':'首批安置新户，永久增税一成';
  return {kind,name,cost,product,funded,delivered,reason,next,
    summary: name+' · '+(delivered?'可取货':funded?batch.steps+'/'+SHIFT_DAYS+' 日':SHIFT_DAYS+' 日'),
    cargo:ITEMS[product[0]].name+' ×'+product[1]};
}
export function tax(row,ordinary,current=true) {
  const amount=Math.round(ordinary*(row.industry?.homes?1.1:1));
  return !current||!working(row)?amount:row.industry.kind===1?Math.floor(amount/2):0;
}
export function start(row,kind,day) {
  Object.assign(row.industry,{kind,day,steps:0,expedited:false});
  row.office.seq++;
}
// Called only inside the existing host-side once-per-day settlement.
export function workDay(row,day) {
  if (!working(row) || day<=row.industry.day) return false;
  row.industry.steps++;
  return true;
}
export function deliver(row,job) {
  if(!job?.delivered || !ready(row) || job.kind!==row.industry.kind) return null;
  const b=row.industry;
  const drops=[job.product];
  if(job.kind===1) {
    if(b.homes) drops.push(['credits',90]);
    b.homes=Math.min(1000000,b.homes+1);
  } else {
    b.levies=Math.min(1000000,b.levies+1);
    b.aid=Math.min(MAX_CHARGES,b.aid+1);
  }
  Object.assign(b,{kind:0,day:0,steps:0,expedited:false});
  row.office.seq++;
  return drops;
}

export function current(id,row) {
  return row.industry?.kind ? plan(id,row,row.industry.kind-1) : null;
}
