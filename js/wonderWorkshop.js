// 奇观工程在表世界落地。盘面归队伍，物资、研发与兵器效果归实际操作人。
import { ITEMS, WEATHERS, EQUIPMENT } from './config.js';
import { forEachTilledTile, markTileDirty, syncCropIndexForTile, isTileSolid } from './world.js';
import { registerNetCommand, registerSyncChannel, hasSimulationAuthority, dispatchNetCommand, matchesGuestEscrow } from './coreRegistry.js';
import { registerModuleState } from './saveMigrator.js';
import { accessibleUnits, canPocketAccept, isPlayerNearStorage, receiveToPocket, reconcilePocketAndStorage,
  settleFieldSpend, spendPersonalGoods } from './coreOverhaul.js';
import { SITE_IDS, INSTRUMENTS, validRound, newRound, turn, search } from './wonderPuzzles.js';

function branch(name, perk, effect, cost, items, benefit={}) {
  return { name, perk, effect, cost, items, benefit };
}

// 两条线路共用存量、互斥运行。小宗门花一次工夫即可开动，修缮阵枢与精修可扩容。
export const WORKS = Object.freeze({
  peach_tree: {
    name:'仙圃接穗台', cause:'树冠还在开花，旧圃却只剩三根歪斜的嫁接桩。',
    build:[{}, {wood:8,tree_sap:2}, {wood:12,lingzhi:3,spirit_stone:5}],
    lines:[
      branch('养根','湿田生长 +8%', {crops:0.08},{},{seed_peach:1},{hp:60,sanity:40}),
      branch('采蜜','门人心情 +4', {mood:4},{rice:4,wild_honey:1},{spirit_wine:1,peach_fruit:1}),
    ],
  },
  sword_tomb: {
    name:'镇岳编磬', cause:'断剑堵住了共鸣腔。铸剑师留了三口磬，敲一口会牵动邻磬。',
    build:[{}, {iron:4,copper:4}, {alloy_plate:2,iron:7}],
    lines:[
      branch('听剑','兵刃威力 +4%', {damage:0.04},{},{},{cult:30,insight:true}),
      branch('镇锋','回灵 +1/秒', {qi:1},{iron:3,beast_bone:1},{war_gear:1,ammo:12}),
    ],
  },
  jade_pavilion: {
    name:'双池水衡', cause:'亭下的量水石还在。循旧刻度分泉，水才进得了田渠。',
    build:[{}, {stone:10,copper:3}, {stone:16,icelotus:3}],
    lines:[
      branch('涤心','回灵 +1/秒', {qi:1},{},{science:18},{sanity:100,qi:999,morale:15}),
      branch('放渠','湿田生长 +10%', {crops:0.1},{wood:3,rice:3},{fert_retain:3},{irrigate:true}),
    ],
  },
  rail_overpass: {
    name:'回车调度场', cause:'桥头列车停错了股道。编好车序，救援列车就能驶进来。',
    build:[{}, {scrap:6,copper:4}, {chip:3,battery:2,iron:6}],
    lines:[
      branch('客线','电网 +12 kW', {power:12},{},{science:20,chip:1}),
      branch('重载','产线速度 +8%', {machine:0.08},{scrap:6,copper:2},{steel_bearing:2,circuit_board:1}),
    ],
  },
  frost_monolith: {
    name:'寒镜集露阵', cause:'寒气封住了集露镜。把霜层逐面导开，镜底便能接住融水。',
    build:[{}, {stone:8,icelotus:1}, {icelotus:3,spirit_stone:7}],
    lines:[
      branch('凝莲','灵气上限 +8%', {capacity:0.08},{},{icelotus:1},{cult:18}),
      branch('降雨','湿田生长 +8%', {crops:0.08},{spirit_stone:2},{},{rain:true,irrigate:true}),
    ],
  },
  volcano_forge: {
    name:'地火水锤坊', cause:'风囊裂开，锻锤也卡在了半空。要让炉子复工，先打好第一块试铁。',
    build:[{}, {coal:5,iron:5}, {alloy_plate:2,copper:7,spirit_stone:6}],
    lines:[
      branch('分金','冶炼速度 +12%', {smelt:0.12},{},{iron:4,spirit_stone:1}),
      branch('铭刃','兵刃威力 +5%', {damage:0.05},{spirit_stone:4,coal:2},{},{temper:true}),
    ],
  },
  abyss_stele: {
    name:'倒影拓碑坊', cause:'工匠用铜镜映出残字。按镜中的次序拓印，便能补回碑面缺口。',
    build:[{}, {copper:6,spirit_stone:3}, {void_crystal:1,spirit_stone:7}],
    lines:[
      branch('读碑','回灵 +1/秒', {qi:1},{},{science:24},{cult:32,sanity:-12}),
      branch('摹印','门人心情 +5', {mood:5},{star_flower:1,spirit_stone:2},{jade_incense:1,pill_sanity:1}),
    ],
  },
});

export const PADS = Object.freeze([[-40,31],[0,40],[40,31]]);
const dayOf = game => Math.max(1,Math.floor(game.day || 1));
const siteFor = (game,id) => game.worlds?.surface?.landmarks?.find(lm=>lm.id===id);
const clamp = (n,max=1e8) => Math.max(0,Math.min(max,Math.floor(Number(n)||0)));
const reject = reason => ({ok:false,reason});
const today = game => (game.year || 1)+'-'+dayOf(game);

export function instrumentHere(lm,actor,radius=24) {
  let nearest=-1;
  PADS.forEach(([dx,dy],i) => {
    const dist=Math.hypot(actor?.x-lm.x-dx,actor?.y-lm.y-dy);
    if (dist<radius) { nearest=i; radius=dist; }
  });
  return nearest;
}

export function materialNames(items) {
  return Object.entries(items).map(([id,n])=>(ITEMS[id]?.name||id)+'×'+n).join('、');
}

// Day is the campaign day and does not reset at season changes. Only a transaction
// advances the production anchor. Time spent at a full store never accrues as debt.
export function workAt(game,id) {
  const row=game?.worlds?.surface?.wonderWorks?.[id];
  const grade=clamp(row?.grade,3), day=dayOf(game);
  // 部分巡查记录只带修复等级。缺少上次结算日时不补发，也不把无效余量传给工坊。
  const since=clamp(row?.day)||day;
  const stock=grade ? Math.min(grade,clamp(row.stock,grade) + Math.max(0,day-since)) : 0;
  const tier=clamp(game.worldDepth?.tiers?.[id],3);
  const mode=row?.mode===1 && grade ? 1 : 0, line=WORKS[id].lines[mode];
  return {
    seq:row?.seq||0, grade, mode, line, tier, stock, day, board:row?.board||null,
    canBuild:!row?.board && grade<3 && tier>=grade,
    buildCost:WORKS[id].build[grade], total:row?.total||0,
    canBoost:grade===3 && !row?.board && !stock && day>(row?.boost||0),
  };
}

export function runningWorks(game) {
  const mods={crops:0,mood:0,damage:0,qi:0,capacity:0,power:0,machine:0,smelt:0};
  const rows=game?.worlds?.surface?.wonderWorks;
  if (!rows) return mods;
  for (const id of SITE_IDS) {
    const row=rows[id];
    if (!row?.grade) continue;
    const e=WORKS[id].lines[row.mode===1 ? 1 : 0].effect;
    for (const k in e) mods[k]+=e[k];
  }
  return mods;
}

function savedRow(raw) {
  return {
    seq:raw.seq, grade:raw.grade, mode:raw.mode, stock:raw.stock, day:raw.day,
    total:raw.total, boost:raw.boost,
    board:raw.board ? {...raw.board,values:raw.board.values.slice()} : null,
  };
}

function readRow(id,raw,currentDay) {
  const grade=clamp(raw.grade,3);
  const board=raw.board?.rank===Math.min(3,grade+1) ? validRound(id,raw.board) : null;
  return {
    seq:clamp(raw.seq), grade, mode:raw.mode===1 && grade>0 ? 1 : 0,
    stock:clamp(raw.stock,grade), day:clamp(raw.day)||currentDay,
    total:clamp(raw.total), boost:clamp(raw.boost), board,
  };
}

function record(game,lm) {
  const row=game.worlds.surface.wonderWorks?.[lm.id];
  return {
    known:!!lm.discovered, recruit:!!lm.npcRecruited, visits:clamp(lm.visits),
    used:typeof lm.lastBlessKey==='string' ? lm.lastBlessKey.slice(0,32) : null,
    challenge:typeof lm.lastChallenge==='string' ? lm.lastChallenge.slice(0,48) : null,
    row:row ? savedRow(row) : null,
  };
}

function restore(game,id,raw,remote) {
  const lm=siteFor(game,id);
  if (!lm || !raw) return;
  const rows=game.worlds.surface.wonderWorks ??= {};
  // 进房后的完整状态覆盖客机同一地点的单机进度。延迟应答不能回滚后来收到的盘面。
  if (remote==='ack' && rows[id] && (!raw.row || clamp(raw.row.seq)<rows[id].seq)) return;
  if (raw.row) rows[id]=readRow(id,raw.row,dayOf(game));
  else if (remote==='sync') delete rows[id];
  if (remote) {
    lm.discovered=!!raw.known || !!game.worldDepth?.tiers?.[id];
    lm.visits=clamp(raw.visits);
    lm.lastBlessKey=typeof raw.used==='string' ? raw.used.slice(0,32) : null;
    lm.npcRecruited=!!raw.recruit;
    lm.lastChallenge=typeof raw.challenge==='string' ? raw.challenge.slice(0,48) : null;
  }
}

registerModuleState('wonder_workshop',{
  version:1, defaultState:()=>({}),
  serialize(game) {
    const rows=game.worlds?.surface?.wonderWorks, out={};
    for (const id of SITE_IDS) if (rows?.[id]) out[id]=savedRow(rows[id]);
    return out;
  },
  hydrate(game,data) {
    if (!game.worlds?.surface) return;
    game.worlds.surface.wonderWorks={};
    for (const id of SITE_IDS) if (data?.[id]) restore(game,id,{row:data[id]},false);
  },
},{source:'wonderWorkshop'});

function summary(game) {
  return {count:clamp(game.stats?.landmarksDiscovered,7), visits:clamp(game.stats?.landmarkVisits),
    complete:!!game.stats?.allLandmarksRewarded};
}

function applySummary(game,s) {
  if (!s) return;
  const stats=game.stats ??= {};
  stats.landmarksDiscovered=clamp(s.count,7);
  stats.landmarkVisits=clamp(s.visits);
  stats.allLandmarksRewarded=!!s.complete;
}

registerSyncChannel('wonder_workshop',{
  intervalSec:1,
  serializeHost(game) {
    const sites={};
    for (const id of SITE_IDS) {
      const lm=siteFor(game,id);
      if (lm) sites[id]=record(game,lm);
    }
    return {sites,stats:summary(game)};
  },
  hydrateGuest(game,data) {
    if (!data?.sites || !game.worlds?.surface) return;
    for (const id of SITE_IDS) restore(game,id,data.sites[id],'sync');
    applySummary(game,data.stats);
  },
});

export function siteActor(game,lm,ctx) {
  const actor=ctx?.isRemoteGuest ? game.multiplayer?.remotePlayersById?.[ctx.actorId] : game.player;
  const layer=ctx?.isRemoteGuest ? actor?.layer : game.activeLayer;
  if (!lm || !actor || layer!=='surface' || actor.dead || actor.hp<=0 || actor.downed) return null;
  return Math.hypot(actor.x-lm.x,actor.y-lm.y)<=150 ? actor : null;
}

// A legacy save can have a house or a player wall on a former approach.
// The master winch at the foot of the stairs links only obstructed consoles.
export function padBlocked(game,lm,index) {
  const world=game.worlds?.surface;
  return !!world && isTileSolid(world,lm.tx+index-1,lm.ty+1);
}

function prepare(game,input,ctx) {
  const {id,op,index,seq}=input;
  const lm=siteFor(game,id), actor=siteActor(game,lm,ctx);
  if (!actor) return reject('far');
  const st=workAt(game,id);
  if (op!=='visit' && (!lm.discovered || seq!==st.seq)) return reject('changed');
  let cost=null, line=null, next=null;
  switch (op) {
    case 'visit': break;
    case 'build':
      if (!st.canBuild) return reject('tier');
      cost=st.buildCost;
      break;
    case 'boost':
      if (!st.canBoost) return reject('changed');
      break;
    case 'reset':
      if (!st.board) return reject('changed');
      break;
    case 'touch': {
      if (!st.board || ![0,1,2].includes(index)) return reject('changed');
      const [dx,dy]=PADS[index];
      if (Math.hypot(actor.x-lm.x-dx,actor.y-lm.y-dy)>(ctx?.isRemoteGuest?35:25) &&
          !(padBlocked(game,lm,index) && Math.hypot(actor.x-lm.x,actor.y-lm.y)<=96)) return reject('pad');
      next=turn(id,st.board,index);
      if (!next.changed) return reject('blocked');
      break;
    }
    case 'use':
      if (!st.stock || ![0,1].includes(index)) return reject('empty');
      line=WORKS[id].lines[index];
      cost=line.cost;
      if (line.benefit.temper && (!Object.hasOwn(EQUIPMENT.weapons,input.weapon) ||
        (!ctx?.isRemoteGuest && input.weapon!==game.player?.weapon))) return reject('weapon');
      if (line.benefit.rain && game.weather?.id==='blood') return reject('blood');
      break;
    default:return reject('invalid');
  }
  return {ok:true,lm,st,line,next,cost:cost && Object.keys(cost).length ? cost : null};
}

// Dry-run the entire delivery against a private copy, including slots freed by payment.
// The guest also performs this before escrow. The host never counts its own purse for a visitor.
function checkWallet(game,plan) {
  const cost=plan.cost||{};
  for (const [id,n] of Object.entries(cost)) if (accessibleUnits(game,id)<n) return reject('supplies');
  if (!plan.line) return {ok:true};
  const shadow={
    inv:{...game.inv}, _disableBackpackCap:game._disableBackpackCap,
    coreOverhaul:{pouchTier:game.coreOverhaul?.pouchTier,pocket:{...game.coreOverhaul?.pocket},stored:{}},
  };
  const near=!game.coreOverhaul || isPlayerNearStorage(game).ok;
  for (const [id,n] of Object.entries(cost)) {
    shadow.inv[id]-=n;
    if (!near) settleFieldSpend(shadow,id,game.inv[id],shadow.coreOverhaul.pocket[id]||0);
  }
  reconcilePocketAndStorage(shadow);
  for (const [id,n] of Object.entries(plan.line.items)) {
    if (receiveToPocket(shadow,id,n).acceptedQty!==n) return reject('pack');
  }
  return {ok:true};
}

export function nextInstrument(id,board) {
  if (!board) return '';
  const route=search(id,board);
  return route?.length ? '先按'+INSTRUMENTS[id].tools[route[0]]+' · 最少'+route.length+'步' : '回到石阶复位';
}

export function waterLanding(game) {
  const sw=game.worlds?.surface, changes=[];
  let count=0;
  if (!sw) return count;
  forEachTilledTile(sw,tile=>{
    tile.tilled=true;
    tile.watered=true;
    tile.moisture=Math.max(Number(tile.moisture)||0,0.85);
    if (tile.crop) tile.crop.dryStress=0;
    markTileDirty(sw,tile);
    syncCropIndexForTile(sw,tile);
    if (game.multiplayer?.connected) changes.push({tx:tile.x,ty:tile.y,tile,layer:'surface'});
    count++;
  });
  if (changes.length) game.notifyTileMutation?.(changes,{layer:'surface'});
  return count;
}

function affectWorld(game,b) {
  if (b.morale) for (const d of game.disciples||[]) {
    if (d && !d.dead && d.hp!==0) d.mood=Math.min(100,(d.mood??60)+b.morale);
  }
  if (b.rain) game.weather={...WEATHERS.find(w=>w.id==='rain')};
  return b.irrigate ? waterLanding(game) : 0;
}

function attune(game,b,weapon,grade) {
  const p=game.player;
  if (b.hp) p.hp=Math.min(p.maxHp||100,(p.hp||0)+b.hp);
  if (b.sanity) p.sanity=Math.max(0,Math.min(100,(p.sanity??100)+b.sanity));
  if (b.qi) p.qi=Math.max(p.qi||0,p.maxQi||100);
  if (b.cult) p.cult=(p.cult||0)+b.cult;
  if (b.insight) {
    p.swordComprehension=clamp(p.swordComprehension)+1;
    if (p.swordComprehension%3===0) p.daoPoints=(p.daoPoints||0)+1;
  }
  if (b.temper && Object.hasOwn(EQUIPMENT.weapons,weapon)) {
    const affixes=game.equipAffixes ??= {};
    const prev=affixes[weapon], rolls=clamp(prev?.rolls);
    const pool=['thunder_chain','vampiric','armor_pierce','crit_fury','swift_wind'];
    const bonusMult=Math.max(Number(prev?.bonusMult)||1,[1,1.22,1.38,1.65][grade]);
    const rarity=bonusMult>=1.65 ? 'primordial' : bonusMult>=1.38 ? 'immortal' : 'spirit';
    affixes[weapon]={rarity, bonusMult, affixId:pool[rolls%pool.length],rolls:rolls+1};
  }
}

// Remote acknowledgements already credited totals and the batch ledger. Move only the new
// units into the actor's pocket. No duplicate grant and no change to the host's local input.
function receive(game,items,credited) {
  for (const [id,n] of Object.entries(items||{})) {
    if (!credited) receiveToPocket(game,id,n);
    else if (ITEMS[id]?.cat!=='currency') {
      const grant=canPocketAccept(game,id,n);
      const pocket=game.coreOverhaul?.pocket;
      if (pocket && grant.acceptedQty>0) pocket[id]=(pocket[id]||0)+grant.acceptedQty;
    }
  }
  if (game.coreOverhaul) reconcilePocketAndStorage(game);
}

function payActor(game,result,input,remote) {
  if (result.items) receive(game,result.items,remote);
  if (result.all) game.player.daoPoints=(game.player.daoPoints||0)+1;
  if (input.op==='use') attune(game,WORKS[input.id].lines[input.index].benefit,input.weapon,result.grade);
}

function visit(game,lm,result) {
  const stats=game.stats ??= {};
  stats.landmarkVisits=clamp(stats.landmarkVisits)+1;
  lm.visits=clamp(lm.visits)+1;
  if (lm.discovered) return;
  result.first=true;
  lm.discovered=true;
  const found=SITE_IDS.filter(id=>siteFor(game,id)?.discovered).length;
  stats.landmarksDiscovered=Math.max(clamp(stats.landmarksDiscovered,7),found);
  result.items={science:12};
  if (found===SITE_IDS.length && !stats.allLandmarksRewarded) {
    stats.allLandmarksRewarded=true;
    result.all=true;
    result.items.credits=300;
  }
}

function progress(game,input,plan,result) {
  const {id,op,index}=input;
  const {st,lm,line,next}=plan;
  const world=game.worlds.surface;
  const rows=world.wonderWorks ??= {};
  const row=rows[id] ??= {grade:0,mode:0,seq:0,total:0,boost:0,board:null};
  row.stock=st.stock;
  row.day=st.day;
  row.seq++;
  if (op==='build' || op==='boost') {
    const seed=(world.seed|0)+lm.tx*7+lm.ty*11+st.day+st.total;
    row.board=newRound(id,Math.min(3,st.grade+1),seed);
  } else if (op==='reset') {
    row.board=newRound(id,st.board.rank,st.board.key);
  } else if (op==='touch') {
    row.board.values=next.values;
    row.board.moves=Math.min(999,row.board.moves+1);
    if (next.done) {
      result.completed=true;
      result.moves=row.board.moves;
      if (st.grade===3) row.boost=st.day;
      row.grade=row.board.rank;
      row.board=null;
      // Older saves may already have claimed the day's blessing before installing the machine.
      if (st.grade || lm.lastBlessKey!==today(game)) row.stock=Math.min(row.grade,row.stock+1);
      world._powerGridDirty=true;
    }
  } else if (op==='use') {
    row.stock--;
    row.total++;
    row.mode=index;
    lm.lastBlessKey=today(game);
    result.items=line.items;
    result.watered=affectWorld(game,line.benefit);
    world._powerGridDirty=true;
  }
  result.grade=row.grade;
}

export function operateWorkshop(game,input,ctx={}) {
  if (!hasSimulationAuthority(game)) return reject('host_only');
  const plan=prepare(game,input,ctx);
  if (!plan.ok) return plan;
  if (ctx.isRemoteGuest) {
    if (!matchesGuestEscrow(input,plan.cost||{})) return reject('supplies');
  } else {
    const check=checkWallet(game,plan);
    if (!check.ok) return check;
    if (plan.cost && !spendPersonalGoods(game,plan.cost)) return reject('supplies');
  }
  const result={ok:true};
  if (input.op==='visit') visit(game,plan.lm,result);
  else progress(game,input,plan,result);
  if (ctx.isRemoteGuest) {
    if (result.items) result.grantedBatches=Object.entries(result.items).map(([itemId,quantity])=>
      ({itemId,quantity,quality:'normal',source:'legacy'}));
    result.state=record(game,plan.lm);
    result.stats=summary(game);
  } else payActor(game,result,input,false);
  return result;
}

registerNetCommand('wonder:work',{
  domain:'wonder', syncChannel:'wonder_workshop', rateLimitMs:85,
  validate(_game,input) {
    return SITE_IDS.includes(input?.id) && Number.isSafeInteger(input.seq) &&
      ['visit','build','boost','reset','touch','use'].includes(input.op) ? {ok:true} : reject('invalid');
  },
  prepareGuestEscrow(game,input,ctx) {
    const plan=prepare(game,input,ctx);
    if (!plan.ok) return plan;
    const check=checkWallet(game,plan);
    if (!check.ok) return check;
    return {ok:true,items:plan.cost,fieldCost:true};
  },
  executeHost:operateWorkshop,
  applyAck(game,result,input) {
    restore(game,input.id,result.state,'ack');
    applySummary(game,result.stats);
    payActor(game,result,input,true);
  },
});

const failures={
  far:'请走到遗迹的石阶前。', changed:'机关已被同伴调整，请查看当前盘面。', tier:'先修缮圣境阵枢，再扩建工坊。',
  blocked:'这一手不会改变机关。', pad:'站到对应工位前按 F。', empty:'工坊正在蓄能，明日再来。',
  weapon:'请先握住要淬炼的兵器。', supplies:'请把工料带在身上再试。', pack:'行囊装不下整批货，产能已保留。',
  blood:'血月遮蔽天象，暂时无法祈雨。', host_only:'请等待房主接管。',
};

export function runWorkshop(game,id,op,index=0,callback=null,seq=workAt(game,id).seq) {
  const cmd={id,op,index,seq};
  if (op==='use' && WORKS[id].lines[index]?.benefit.temper) cmd.weapon=game.player?.weapon;
  const finish=result=>{
    if (!result?.ok) {
      const board=workAt(game,id).board;
      const hint=result?.reason==='blocked' && board ? nextInstrument(id,board) : '';
      game.toast?.((failures[result?.reason]||'工坊未响应，请稍后再试。')+hint,'warn');
      return;
    }
    const lm=siteFor(game,id), st=workAt(game,id);
    if (!lm) return;
    let note='';
    if (op==='visit' && result.first) {
      note='发现'+lm.name+' · 科研 +12'+(result.all ? ' · 七景尽览，灵币 +300、道果 +1' : '');
    } else if (op==='build' || op==='reset' || op==='boost') {
      note='走到台前，按 F 操作。'+nextInstrument(id,st.board);
    } else if (result.completed) {
      note=WORKS[id].name+'已开动 · '+result.moves+'步 · 可存'+st.grade+'批';
    } else if (op==='use') {
      const line=WORKS[id].lines[index];
      const gain=materialNames(line.items);
      const other=line.benefit.temper ? ' · 主武器重铸' : line.benefit.irrigate ? ' · 润田'+result.watered+'块' :
        line.benefit.insight ? ' · 剑意 '+(game.player.swordComprehension%3||3)+'/3' : '';
      note=line.name+' · '+line.perk+(gain?' · '+gain:'')+other;
    }
    if (note) {
      game.toast?.(note,'good');
      game.addLog?.(note,'gold');
    }
    if (op!=='visit' || result.first) {
      game.spawnParticles?.(lm.x,lm.y+22,'#ffe2ac',result.completed ? 20 : 6);
      game.audio?.play?.(result.completed || result.first ? 'gong' : op==='use' ? 'coin' : 'click');
    }
    game.ui?.updateHud?.();
    callback?.(result,st);
  };
  const r=dispatchNetCommand(game,'wonder:work',cmd,{onAck:finish});
  if (!r.pending) finish(r);
  return r;
}
