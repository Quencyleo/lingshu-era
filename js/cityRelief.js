// 各城前三户安顿后，原来的街坊可以开两条互助路线。每城只有一班人手。
// 单项储备只封一箱，封存期间停扣。产线、在途工单、坊内库存仍走各自旧账。
import { ITEMS, TILE_SIZE } from './config.js';
import { hasSimulationAuthority } from './coreRegistry.js';
import { working } from './cityIndustry.js';
import { storageRoom, storedUnits, ensureCoreOverhaulState } from './coreOverhaul.js';
import { recordProduction } from './farmEconomy.js';

function counter(name,item,count,from,to,stock,pick,finish,actor) {
  return {name,item,count,from,to,stock,pick,finish,actor};
}
export const COOPS=Object.freeze({
  qingyun:{
    line:'桥上已能行车。船上的空舱，给山门运吃的还是留种？',
    stalls:[
      counter('渡口粮船','ration',3,[10,9],[20,10],'creel','北滩收罐','给粮船装舱',['江汐','舱工','F']),
      counter('暖窖种库','seed_cyberwheat',2,[10,20],[21,20],'jars','南滩选麦','铺好越冬窖',['程穗','选种人','M']),
    ],
  },
  xuantian:{
    line:'栈道上的茶凉了，巡山人带回两张图样。一张护身，一张捕兽。',
    stalls:[
      counter('山关甲坊','army_armor',2,[20,8],[27,7],'swords','北桥取甲样','试穿玄铁甲',['何砺','甲师','M']),
      counter('猎户山房','tranq_dart',3,[8,21],[20,21],'garden','西麓捣药','装填麻醉镖',['谢清','山猎','F']),
    ],
  },
  mojia:{
    line:'轨车能跑了。北线可运精巧的传动件，南线的重吊臂能装整台引擎。',
    stalls:[
      counter('百轴工棚','mechanism_gear',4,[13,6],[23,8],'winch','北轨测齿距','装配连杆',['墨枢','量规匠','M']),
      counter('重吊车间','veh_engine',1,[13,22],[23,21],'capacitor','南轨取吊链','吊装引擎',['林衡','吊车工','F']),
    ],
  },
  chiyan:{
    line:'冷却渠有了余水，今后是淬铁接济工地，还是轧制战车装甲？',
    stalls:[
      counter('淬火堰','iron',4,[17,9],[23,11],'cart','北炉抽锭','开闸淬铁',['向锻','冶工','F']),
      counter('重甲轧坊','veh_armor',1,[17,20],[22,18],'swords','南炉取板坯','压制甲板',['罗岳','轧工','M']),
    ],
  },
  baigu:{
    line:'祭扫的人把山里采来的药放在石径旁。给伤兵备绷带，还是给病人配解毒药？',
    stalls:[
      counter('止血药帐','hemostatic_bandage',3,[15,6],[21,6],'garden','北圃取草药','浸透细布',['白荞','包扎师','F']),
      counter('南谷药室','antiseptic_elixir',2,[15,23],[25,20],'jars','南圃取药引','试配解毒丹',['叶檀','药剂师','M']),
    ],
  },
  cybertianting:{
    line:'两颗信标有了富余的电。北岸能充电，南岸能精刻航路电板。',
    stalls:[
      counter('北泊蓄能站','power_cell',4,[12,7],[30,7],'capacitor','西北收余电','接通充能口',['厉茫','充能师','F']),
      counter('南泊航电室','circuit_board',5,[12,22],[30,23],'winch','西南抄星路','转印电路',['裴九章','航电师','M']),
    ],
  },
});

export const DAYS=3;
const uint=(n,max)=>Number.isSafeInteger(n) ? Math.max(0,Math.min(n,max)) : 0;
export function normalize(raw,helped,level) {
  const enabled=helped>=3 && level>0;
  const built=enabled ? uint(raw?.built,3) : 0;
  const focus=uint(raw?.focus,2);
  return {
    built,focus:built & focus,
    work:[0,1].map(i=>built & (1<<i) ? uint(raw?.work?.[i],DAYS) : 0),
    sent:[0,1].map(i=>built & (1<<i) ? uint(raw?.sent?.[i],1e6) : 0),
  };
}
export const advanced=o=>o.helped>=3 && !o.legacy;
export const open=(row,i)=>!!(row.office.coop?.built & (1<<i));
export const ready=(row,i)=>row.office.coop?.work[i]===DAYS;
export const levy=row=>Math.max(1,Math.round(row.base*.3));
export const cargo=site=>ITEMS[site.item].name+' ×'+site.count;
export function fee(row) {
  const shift=row.office.coop?.focus;
  return row.level && shift && !working(row) && !ready(row,shift-1) ? levy(row) : 0;
}
export function status(row,i) {
  const p=row.office.coop;
  if (!open(row,i)) return '待开张';
  if (ready(row,i)) return '已封箱';
  const label=p.focus!==i+1 ? '暂歇' : working(row) ? '等工单' : '筹备';
  return label+' '+p.work[i]+'/'+DAYS;
}

// 开办时选择路线；先在原料点接货，再到真实摊位落脚，未选中的摊位仍可在下次回访开设。
export function project(id) {
  const def=COOPS[id];
  const sites=def.stalls.map(site=>[...site.from,site.pick]);
  for(const s of def.stalls) sites.push([...s.to,s.finish]);
  return {kind:'coop',line:def.line,sites,goods:{}};
}
export function marks(id,o) {
  if (!o.started) return [];
  if (o.steps) {
    const site=COOPS[id].stalls[o.steps-1];
    return [[...site.to,site.finish,'task',o.steps+1,o.seq]];
  }
  return COOPS[id].stalls.flatMap((s,i)=>o.coop.built & (1<<i) ? [] :
    [[...s.from,s.pick+' · '+s.name,'task',i,o.seq]]);
}
export function advance(id,row,day,kind,index) {
  const o=row.office, coop=o.coop;
  if (!row.level || coop.built===3) return null;
  const seq=o.seq+1;
  if (kind==='help' && !o.started) return {seq,started:true,steps:0};
  if (kind!=='task' || !marks(id,o).some(a=>a[4]===index)) return null;
  if (!o.steps) return {seq,steps:index+1};
  const bit=o.steps;
  return {seq,started:false,steps:0,lastHelp:day,helped:Math.min(1e6,o.helped+1),
    coop:{...coop,built:coop.built|bit,focus:coop.built ? coop.focus : bit}};
}

// 普通生产日收取当日税款后调用。联机访客不记工，只有通商并且宗门同类物资低于一箱才自动发货。
export function morning(game,id,row) {
  const p=row.office.coop, i=p?.focus-1;
  if (!hasSimulationAuthority(game) || !row.level || !p?.focus || working(row)) return false;
  const site=COOPS[id].stalls[i];
  const packed=!ready(row,i) && ++p.work[i]===DAYS;
  if (!ready(row,i)) return false;
  if (row.level===2 && game.inv && storedUnits(game,site.item)<site.count && storageRoom(game)>=site.count) {
    const result=recordProduction(game,{source:'market',itemId:site.item,quantity:site.count});
    if (result.ok) {
      ensureCoreOverhaulState(game).stored[site.item]=storedUnits(game,site.item);
      ship(row,i);
      game.addLog?.(site.name+'为宗门补入'+cargo(site)+'。','gold');
      return true;
    }
  }
  if (packed) {
    row.office.seq++;
    game.addLog?.(site.name+'已封箱，暂不扣税，可到城内领取。','gold');
  }
  return packed;
}

function ship(row,i) {
  const p=row.office.coop;
  p.work[i]=0;
  p.sent[i]=Math.min(1e6,p.sent[i]+1);
  row.office.seq++;
}

export function arrange(game,id,row,i,op) {
  if (!hasSimulationAuthority(game) || row.mode!=='annex' || !row.level || (i!==0&&i!==1)) return false;
  const o=row.office, p=o.coop, site=COOPS[id].stalls[i];
  if (op==='retake') {
    if (!advanced(o) || !o.started || p.built || o.steps!==2-i) return false;
    o.steps=0;
    o.seq++;
    return true;
  }
  if (!open(row,i)) return false;
  if (op==='claim') {
    if (!ready(row,i) || typeof game._scatterSiegeCargo!=='function') return false;
    ship(row,i);
    const [x,y]=site.to;
    game._scatterSiegeCargo((x+.5)*TILE_SIZE,(y+.5)*TILE_SIZE,[[site.item,site.count]]);
    return true;
  }
  if (op==='pause' && p.focus===i+1) p.focus=0;
  else if (op==='start' && p.focus!==i+1) p.focus=i+1;
  else return false;
  row.office.seq++;
  return true;
}
