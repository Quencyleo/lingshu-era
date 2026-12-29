// 三处自由航区共用本航次货舱。工装和返航记录进入星港存档，现场位置与载荷不跨档。
import { orbitSprite } from './orbitArt.js';
import { firstCollision, impactTime, FRONTS, GATES } from './spaceFront.js';
import { dispatchNetCommand, registerNetCommand, hasSimulationAuthority } from './coreRegistry.js';
import { FLIGHT_AID, flightStock } from './cityIndustry.js';

export const FIELD_KITS = Object.freeze({
  asteroid_belt: {
    mode:'drill', name:'深脉钻井', icon:'drill', color:'#ffd588', fee:{battery:1}, price:'电池 1',
    kit:'霜纹冷凝钻头', cost:{copper:6,iron:8,spirit_stone:4}, effect:'井温上升减慢 25%',
    instruction:'分层出矿。过热前按 C 收钻，红区会烧毁本井矿样。',
  },
  derelict_graveyard: {
    mode:'tow', name:'动力舱牵引', icon:'pod', color:'#93cfff', fee:{iron:2}, price:'铁锭 2',
    kit:'双轮缓冲绞盘', cost:{iron:10,chip:2,servo_motor:1}, effect:'安全绳长增加 44，回收末段更稳',
    instruction:'将动力舱拖至青环。射爆红色磁雷或绕行，两次爆炸将毁舱。断缆可重新挂接。',
  },
  trade_starport: {
    mode:'escort', name:'驳船护航', icon:'freighter', color:'#7eebd4', fee:{credits:80}, price:'押金 80',
    kit:'商盟护盾分流器', cost:{battery:2,chip:3,copper:6}, effect:'向商船转盾少耗四成，延长守护 1 秒',
    instruction:'船到终点退押金，按船况另付酬金。靠近按 C 将旗舰护盾转给商船。',
  },
});

// 失败仍可复盘同一航线。安全交货后才轮换，不允许空返反复刷新矿层或伏击。
const itineraries = {
  drill:['玄铁岩脉','赤铜热脉','原灵冷脉'],
  tow:['断桅湾','双列雷礁','横断航道'],
  escort:['北弦线','南环线','折返线'],
};
const strata = [
  [
    [1.1,'iron_ore',4,'铁矿'],[2.3,'spirit_stone',2,'灵石'],[3.6,'copper_ore',4,'铜矿'],
    [5.2,'spirit_stone',3,'灵石'],[6.9,'void_crystal',1,'虚空晶'],
  ],[
    [0.95,'copper_ore',5,'铜矿'],[1.9,'spirit_ore',3,'原灵矿'],[3.0,'iron_ore',3,'铁矿'],
    [4.6,'copper_ore',5,'铜矿'],[6.45,'void_crystal',1,'虚空晶'],
  ],[
    [1.35,'spirit_ore',3,'原灵矿'],[2.8,'spirit_stone',2,'灵石'],[4.35,'spirit_ore',3,'原灵矿'],
    [6.05,'spirit_stone',2,'灵石'],[7.95,'void_crystal',1,'虚空晶'],
  ],
];
const wreckRoutes = [
  [-464,226,[[0.30,0],[0.52,45],[0.74,0]]],
  [-464,-226,[[0.29,0],[0.51,79],[0.51,-79],[0.75,0]]],
  [-540,0,[[0.31,60],[0.49,-55],[0.67,60],[0.76,-85]]],
];
const convoyRoutes = [
  [[560,-320],[1000,245],[1530,-115]],
  [[445,265],[1100,-125],[1530,287]],
  [[550,-397],[925,120],[1530,-208]],
];
const mass = cargo => Object.entries(cargo).reduce((sum,[id,n])=>id==='credits'?sum:sum+n,0);
const distance = (a,b) => Math.hypot(a.x-b.x,a.y-b.y);
const pct = n => Math.min(1,Math.max(0,n));
const clamp = (n,a,b) => Math.min(b,Math.max(a,n));
const valid = n => Number.isSafeInteger(n) && n>=0 ? Math.min(n,1e8) : 0;
const heatRate=op=>op.temperatureRate*(op.fitted?0.75:1);
const heat = op => Math.max(0,op.time*heatRate(op)-(op.cooling||0));
const isEscort = op => op?.mode==='escort' && op.phase==='active';
const costShield = (op,f) => Math.ceil(f.maxShield*(op.fitted?0.09:0.15));

export function packFlightRecords(raw) {
  const out = {};
  for (const {mode} of Object.values(FIELD_KITS)) {
    const entry = raw?.[mode];
    const cleared = valid(entry?.cleared);
    out[mode] = { cleared, best:valid(entry?.best), fitted:!!cleared && entry?.fitted===true };
  }
  return out;
}

export function flightRigQuote(st,zone,facilities) {
  if (!Object.hasOwn(FIELD_KITS,zone)) return null;
  const spec = FIELD_KITS[zone], record = st.fieldOps[spec.mode];
  const factory = st.orbitalStarportLevel>0 || facilities.sites.some(site=>site.kind==='surface_shipyard' && site.powered);
  return {
    ...spec, ...record, itinerary:itineraries[spec.mode][record.cleared%3],
    reason:record.fitted?'installed':!record.cleared?'no_clearance':!factory?'no_yard':null,
  };
}

let sortieSerial=0;
export function prepareOperation(game,sb,summary,armed=false) {
  if (!sb?.active || !sb.boss?.hiddenByZone || sb.coop || !Object.hasOwn(FIELD_KITS,sb.spaceZoneId)) return;
  const def = FIELD_KITS[sb.spaceZoneId], f = sb.flagship;
  const record = game.starportIndustry.fieldOps[def.mode];
  const station=GATES.find(id=>FRONTS[id].area===sb.spaceZoneId);
  const powered = kind => summary.facilities?.sites?.some(s=>s.kind===kind && s.powered);
  const isTow = def.mode==='tow', isTrade = def.mode==='escort';
  const yard = powered('surface_shipyard'), relay = powered('planetary_dyson_relay');
  const health = 210+(relay?60:0)+Math.min(3,summary.orbitalStarportLevel||0)*15;
  const port = sb.tradeStation;
  const body = sb.bodyFlight && !isTrade;
  const leg=record.cleared%3;
  const op = sb.fieldOp = {
    sortie:++sortieSerial, localOrders:solo(game), paid:false, aid:null,
    supplyFor:!record.cleared && station?FRONTS[station].name:'',
    leg, itinerary:itineraries[def.mode][leg], layers:strata[leg], temperatureRate:[13.4,14.5,11.6][leg],
    mode:def.mode, phase:'ready', fitted:record.fitted, body, def,
    shuttle:isTrade && !sb.bodyFlight && !armed,
    price:body?'灵力 12':def.price,
    point:isTrade ? { x:port.x-161, y:port.y-154 } : {
      x:f.x+(isTow?432:350), y:f.y-(isTow?245:180),
    },
    destination:{x:f.x-464,y:f.y+226}, approach:false, time:0, cooldown:0,
    // 矿样在锁定后才能装舱。采矿船提升产量，已通电的天梯缩短出矿间隔。
    depth:0, sample:{}, speed:powered('orbital_elevator_base')?1.14:1, yield:sb.miningMult || 1,
    attached:false, speedX:0, speedY:0, tension:0, limit:198+(record.fitted?44:0)+(yard?18:0),
    load:isTrade ? {battery:2,chip:2} : {servo_motor:2,alloy_plate:yard?5:3,mech_core:1,chip:2},
    reserve:0, wave:0, route:[], waypoint:0, hp:health, maxHp:health,
    guard:0, impact:0, score:0, report:'', closed:false,
  };
  if (isTow) {
    const [sx,sy,fields]=wreckRoutes[leg];
    op.point.y=f.y+(leg===0?-245:leg===1?245:0);
    op.destination={x:f.x+sx,y:f.y+sy};
    const dx=op.destination.x-op.point.x, dy=op.destination.y-op.point.y;
    op.mines=fields.map(([u,offset])=>({
      x:op.point.x+dx*u, y:op.point.y+dy*u+offset, hp:95, fuse:null,
    }));
    op.integrity=sb.postSupport?.forge?3:2;
    if (sb.postSupport?.forge) op.load.power_cell=1;
  }
  if (isTrade) {
    op.route=convoyRoutes[leg].map(([dx,dy])=>({x:port.x+dx,y:port.y+dy}));
    op.destination = op.route.at(-1);
    op.angle = Math.atan2(op.route[0].y-op.point.y,op.route[0].x-op.point.x);
  }
}

function message(game,sb,label,color='#8bffdd') {
  const f = sb.flagship;
  sb.floats?.push({x:f.x,y:f.y-48,text:label,col:color,life:1.35,maxLife:1.35});
  game.audio?.play?.(color==='#ff9472'?'hurt':'coin');
}

function finish(game,sb,won,report,score=0) {
  const op = sb.fieldOp;
  if (op.phase!=='active') return;
  op.phase = won?'secured':'lost';
  op.attached = op.approach = false;
  op.reserve = 0;
  op.report = report;
  op.score = score;
  message(game,sb,report,won?op.def.color:'#ff9472');
  if (op.mode==='escort') {
    // 商港只在这张委托期间交战。回港开放交易前清空剩余伏兵和弹道。
    sb.enemies = sb.enemies.filter(en=>!en.convoyRaider);
    sb.projectiles = sb.projectiles.filter(p=>p.team!=='enemy');
    if (sb.hudRefs?.root?.dataset) sb.hudRefs.root.dataset.zone = sb.spaceZoneId;
  }
}

function recoverSample(game,sb,stow) {
  const op=sb.fieldOp, qty=mass(op.sample);
  if (!qty) return false;
  op.reserve=0;
  if (!stow(game,sb,op.sample)) {
    op.reserve=qty;
    return false;
  }
  op.sample={};
  game.starportIndustry.totalOresMinedInSpace=(game.starportIndustry.totalOresMinedInSpace||0)+qty;
  finish(game,sb,true,'矿样入舱 '+qty+' 件',op.depth);
  return true;
}

function chargeFee(game,sb) {
  const op = sb.fieldOp;
  if (op.body) {
    if (!(game.player?.qi>=12)) return false;
    game.player.qi-=12;
    return true;
  }
  for (const [id,n] of Object.entries(op.def.fee)) {
    if (!Number.isFinite(game.inv?.[id]) || game.inv[id]<n) return false;
  }
  for (const [id,n] of Object.entries(op.def.fee)) game.inv[id]-=n;
  return true;
}

function inReach(sb,op) {
  return op.mode==='escort' && op.phase==='ready'
    ? !!sb.tradeStation?.inDockRange
    : distance(sb.flagship,op.point) <= (op.mode==='escort'?212:125);
}

function reject(game,reason,line) {
  game.toast?.(line,'warn');
  return {ok:false,reason};
}

// 舰队、收费和货物沿用个人星港账册。多人封锁战走独立结算，不能进入自由航区委托。
export function operate(game,sb,stow) {
  const op=sb?.fieldOp;
  if (game?.isHost===false && !game.multiplayer?.connected) return {ok:false,reason:'host_only'};
  if (!op || sb!==game.spaceBattle || !sb.active || !sb.boss?.hiddenByZone || sb.coop ||
      sb.defeatSeq || sb.victorySeq || !(sb.flagship.hp>0) || sb.unloaded || op.closed) return {ok:false,reason:'inactive'};
  if (op.phase!=='ready' && op.phase!=='active') return {ok:false,reason:'settled'};
  if (op.phase==='ready' || (op.mode==='tow' && !op.attached)) {
    if (!inReach(sb,op)) {
      op.approach=!op.approach;
      return {ok:true,approach:op.approach};
    }
    op.approach=false;
    if (op.phase==='ready') {
      if (op.shuttle) return reject(game,'shuttle','接驳船不能护航。可在港内购入护卫舰，或化神后肉身出航。');
      const reserve=op.mode==='drill'?Math.round(op.layers[0][2]*op.yield):mass(op.load);
      if (reserve>sb.cargoCapacity-sb.cargoUsed) return reject(game,'cargo','还需空舱 '+reserve+' 件。按 H 运回已有货物。');
      if (!chargeFee(game,sb)) return reject(game,'materials','缺少'+op.price+'。可先完成普通作业。');
      op.paid=true;
      op.reserve=op.mode==='drill'?0:reserve;
      op.phase='active';
      if (isEscort(op)) {
        sb.tradeStation.inDockRange=false;
        if (sb.hudRefs?.root?.dataset) sb.hudRefs.root.dataset.zone='convoy';
      }
    }
    if (op.mode==='tow') op.attached=true;
    if (op.mode==='drill') sb.flagship.vx=sb.flagship.vy=0;
    if (op.mode==='escort') op.guard=2.25;
    message(game,sb,op.mode==='drill'?'钻杆接合':op.mode==='tow'?'牵引已锁定':'护航开始');
    return {ok:true,mode:op.mode};
  }
  if (op.mode==='drill') {
    if (!recoverSample(game,sb,stow)) return reject(game,'no_sample','首层矿样尚未采出。');
  } else if (op.mode==='tow') {
    op.attached=false;
    message(game,sb,'松缆 · 可靠近重挂');
  } else {
    const f=sb.flagship, cost=costShield(op,f);
    if (op.aid?.id==='qingyun' && op.guard>=(op.fitted?4.3:3.3)) return reject(game,'guarded','青云舟盾仍在守护，不必转盾。');
    if (op.cooldown>0) return reject(game,'cooldown','分流器正在冷却。');
    if (!inReach(sb,op)) return reject(game,'distance','靠近驳船至 212 以内可转盾。');
    if (f.shield<cost) return reject(game,'shield','旗舰护盾不足。');
    f.shield-=cost;
    f.shieldRegenDelay=Math.max(3.2,f.shieldRegenDelay||0);
    op.guard=op.fitted?4.3:3.3;
    op.cooldown=6;
    message(game,sb,'护盾分流');
  }
  return {ok:true,mode:op.mode};
}

export function controlOperation(game) {
  const result=dispatchNetCommand(game,'starport:field_action',{});
  if (game?.spaceBattle?.fieldOp?.controls) syncOperationHud(game.spaceBattle);
  return result;
}

// 每次单人委托只接受一支援队。只持有该航次的编号，不跨航次缓存城中库存。
const crews={drill:['chiyan','cybertianting'],tow:['mojia','xuantian'],escort:['qingyun','baigu']};
const solo=g=>hasSimulationAuthority(g) && !g.multiplayer?.connected && !g._coopSaveIsolated;
export function supportBrief(game,zone) {
  const ids=crews[FIELD_KITS[zone]?.mode];
  if (!solo(game) || !ids) return '';
  const options=ids.map((id,i)=>{
    const n=flightStock(game,id)?.aid;
    return n?(i?'B ':'V ')+FLIGHT_AID[id].name+' ×'+n:'';
  }).filter(Boolean);
  if (options.length) return options.join(' / ');
  if (ids.some(id=>game.siegeCampaign?.[id]?.office?.built&2)) return '到地表军坊交单补充调令';
  return '';
}
const minesNear=op=>op.mines.filter(m=>m.hp>0 && distance(op.point,m)<=360)
  .sort((a,b)=>distance(op.point,a)-distance(op.point,b)).slice(0,2);
function alertFor(sb,op,id) {
  if (op.aid) return '本航次已经调援';
  if (!op.paid || op.phase!=='active') return '接下委托后可调援';
  if (op.mode==='drill') {
    if (heat(op)>=100 || distance(op.point,sb.flagship)>154) return '钻杆已脱离或过热';
    if (id==='chiyan') return heat(op)<32?'井温达到 32% 可降温':'';
    if (!op.depth) return '先采出首层矿样';
    if (!op.layers[op.depth]) return '已到井底，请收钻';
    return nextSample(sb,op).n>sb.cargoCapacity-sb.cargoUsed-op.reserve?'余舱不足':'';
  }
  if (op.mode==='tow') {
    if (!(op.integrity>0) || op.time>=42) return '重舱已损毁或超时';
    if (id==='mojia') return op.attached?'断缆后可远程接回':'';
    return minesNear(op).length?'':'动力舱周围 360 内无雷';
  }
  if (!(op.hp>0) || op.time>=44) return '驳船已损毁或超时';
  if (id==='qingyun') return op.guard>0?'舟盾仍在守护':'';
  return op.hp>=op.maxHp?'驳船完好':'';
}

function assist(game,sb,op,id) {
  if (id==='chiyan') {
    op.cooling=32;
    return '井温减少 32 点';
  }
  if (id==='cybertianting') {
    op.skip=Math.max(0,op.layers[op.depth][0]-op.time*op.speed);
    takeSample(game,sb,op,nextSample(sb,op),false);
    return '直达第 '+op.depth+' 层';
  }
  if (id==='mojia') {
    // 临时放长缆绳，回到安全范围后收紧。不能永久增加绞盘上限。
    op.extraCable=Math.max(0,distance(sb.flagship,op.point)+50-op.limit);
    op.integrity=Math.min(sb.postSupport?.forge?3:2,op.integrity+1);
    op.attached=true;
    op.approach=false;
    return '已遥接动力舱';
  }
  if (id==='xuantian') {
    const mines=minesNear(op);
    for (const m of mines) {
      m.hp=0; m.fuse=null;
      sb.floats?.push({x:m.x,y:m.y-24,text:'引信斩断',col:'#a4e6ff',life:1,maxLife:1});
    }
    return '清除 '+mines.length+' 枚磁雷';
  }
  if (id==='qingyun') {
    op.guard=6;
    return '驳船守护 6 秒';
  }
  const n=Math.min(op.maxHp-op.hp,Math.ceil(op.maxHp*0.4));
  op.hp+=n;
  return '驳船耐久 +'+n;
}

registerNetCommand('siege:flight_aid',{
  domain:'siege',syncChannel:'siege_campaign',allowGuest:false,
  validate(game,input) {
    if (!solo(game)) return {ok:false,reason:'solo_only'};
    return Number.isSafeInteger(input?.sortie) && (input.index===0 || input.index===1)
      ? {ok:true}:{ok:false,reason:'invalid_input'};
  },
  executeHost(game,input,ctx) {
    if (!solo(game) || ctx?.isRemoteGuest || ctx?.isCoop) return {ok:false,reason:'solo_only'};
    const sb=game.spaceBattle, op=sb?.fieldOp;
    if (!op?.localOrders || !sb.active || sb.coop || sb.front || !sb.boss?.hiddenByZone || !(sb.flagship?.hp>0) ||
        sb.victorySeq || sb.defeatSeq || sb.unloaded || op.closed || op.shuttle ||
        op.def!==FIELD_KITS[sb.spaceZoneId] || op.mode!==op.def?.mode || op.sortie!==input?.sortie ||
        (input.index!==0 && input.index!==1)) return {ok:false,reason:'inactive'};
    const id=crews[op.mode][input.index], stock=flightStock(game,id);
    if (!stock) return {ok:false,reason:'no_order'};
    const warning=alertFor(sb,op,id);
    if (warning) return {ok:false,reason:'not_needed',warning};
    stock.aid--;
    op.aid={id,left:stock.aid};
    const action=assist(game,sb,op,id);
    op.aid.report=FLIGHT_AID[id].name+' · '+action;
    game.addLog?.(op.aid.report+'，剩余调令 '+stock.aid+'。','gold');
    // 战果列在作业面板。旗舰上方留给连续出矿的矿样和伤害数字。
    game.audio?.play?.('coin');
    return {ok:true,id,left:stock.aid};
  },
},{source:'spaceOperations'});

export function callCityAid(game,index) {
  const sb=game.spaceBattle;
  const out=dispatchNetCommand(game,'siege:flight_aid',{sortie:sb?.fieldOp?.sortie,index});
  if (!out.ok && out.warning) game.toast?.(out.warning,'warn');
  if (sb?.fieldOp?.controls) syncOperationHud(sb);
  return out;
}

export function guidance(sb,manual) {
  const op=sb.fieldOp;
  if (!op?.approach) return null;
  const f=sb.flagship;
  const target=op.mode==='escort'?sb.tradeStation:op.point;
  if (manual || inReach(sb,op)) {
    op.approach=false;
    if (!manual) f.vx=f.vy=0;
    return null;
  }
  const d=distance(f,target) || 1;
  return {x:(target.x-f.x)/d,y:(target.y-f.y)/d};
}

export function operationSpeed(sb) {
  const op=sb.fieldOp;
  if (op?.phase!=='active') return Infinity;
  return op.attached ? 192 : op.mode==='drill'?85:Infinity;
}

const ambushAngle=(op,i)=>(i-1)*0.75+op.wave*1.92+op.leg*2.03;
const ambushIn=op=>op.wave<3?2+op.wave*9-op.time:Infinity;

function raiders(sb,op) {
  for (let i=0;i<3 && sb.enemies.length<8;i++) {
    const angle=ambushAngle(op,i);
    const en=sb.spawnRaider?.(i===0?'corvette':'fighter',op.point.x+Math.cos(angle)*385,op.point.y+Math.sin(angle)*385);
    if (en) {
      en.convoyRaider=isEscort(op);
      sb.enemies.push(en);
    }
  }
  op.wave++;
}

function drill(game,sb,op,stow,hit) {
  if (distance(op.point,sb.flagship)>154) {
    if (!recoverSample(game,sb,stow)) finish(game,sb,false,'钻杆脱离');
    return;
  }
  if (heat(op)>=100) {
    op.sample={};
    finish(game,sb,false,'过热 · 本井矿样损失');
    hit?.(game,sb,Math.ceil(sb.flagship.maxShield*0.38));
    return;
  }
  const layer=op.layers[op.depth];
  if (!layer || op.time*op.speed+(op.skip||0)<layer[0]) return;
  const sample=nextSample(sb,op);
  if (sample.n>sb.cargoCapacity-sb.cargoUsed-op.reserve) {
    if (!recoverSample(game,sb,stow)) finish(game,sb,false,'余舱不足');
    return;
  }
  takeSample(game,sb,op,sample);
}

function nextSample(sb,op) {
  const [,id,base,label]=op.layers[op.depth];
  const n=Math.max(1,Math.round(base*op.yield))+(op.depth===4 && sb.postSupport?.mirror?1:0);
  return {id,n,label};
}
function takeSample(game,sb,op,{id,n,label},announce=true) {
  op.sample[id]=(op.sample[id]||0)+n;
  op.reserve+=n;
  op.depth++;
  if (announce) message(game,sb,label+' +'+n,op.def.color);
  if (op.depth===2) raiders(sb,op);
}

// 磁雷只追踪沉重的动力舱。先射断引信，或者把整段牵引链带出红圈。
export function hitMagnet(game,sb,shot) {
  const op=sb.fieldOp;
  if (!op?.mines || op.phase!=='active' || !shot?.fromFlagship || shot.fromRemoteCoop || !(shot.dmg>0)) return false;
  const mine=firstCollision(shot,op.mines,23);
  if (mine) {
    mine.hp-=shot.dmg;
    if (mine.hp<=0) {
      sb.floats?.push({x:mine.x,y:mine.y-24,text:'引信击破',col:'#98eed9',life:0.9,maxLife:0.9});
      game.audio?.play?.('cannon');
    }
    return true;
  }
  return false;
}

function tow(game,sb,op,dt,stow) {
  const pod=op.point,f=sb.flagship;
  if (op.time>=42) return finish(game,sb,false,'动力舱信标熄灭');
  const d=distance(f,pod), pull=op.attached ? clamp(d-70,0,op.limit)*(op.fitted?10:8) : 0;
  if (d<=op.limit || !op.attached) op.extraCable=0;
  else if (op.extraCable) op.extraCable=Math.min(op.extraCable,d+50-op.limit);
  const reach=op.limit+(op.extraCable||0);
  op.tension=op.attached ? pct((d-80)/(reach-80)) : 0;
  if (op.attached && d>reach) {
    op.attached=false;
    message(game,sb,'绳断 · 可靠近重挂','#ff9472');
  } else if (pull>0) {
    op.speedX+=(f.x-pod.x)*pull/d*dt;
    op.speedY+=(f.y-pod.y)*pull/d*dt;
  }
  const drag=Math.exp(-3.45*dt);
  op.speedX*=drag;
  op.speedY*=drag;
  pod.x=clamp(pod.x+op.speedX*dt,85,3315);
  pod.y=clamp(pod.y+op.speedY*dt,85,2115);
  for (const mine of op.mines) {
    if (mine.hp<=0) continue;
    const inside=distance(pod,mine)<=91;
    if (inside && mine.fuse===null) mine.fuse=0.58;
    if (mine.fuse===null || (mine.fuse-=dt)>0) continue;
    mine.hp=0;
    if (!inside) continue;
    op.attached=false;
    op.integrity--;
    op.speedX*=0.3;
    op.speedY*=0.3;
    if (op.integrity<=0) return finish(game,sb,false,'动力舱损毁');
    message(game,sb,'舱体裂损 · 可重新挂接','#ff9472');
  }
  if (op.wave===0 && op.time>=2) raiders(sb,op);
  if (op.attached && distance(pod,op.destination)<=120) {
    op.reserve=0;
    if (!stow(game,sb,op.load)) return finish(game,sb,false,'入舱失败 · 余舱不足');
    game.starportIndustry.totalWrecksSalvaged=(game.starportIndustry.totalWrecksSalvaged||0)+1;
    finish(game,sb,true,'动力舱回收 · 机甲核入舱',Math.ceil(op.time*10));
  }
}

function escort(game,sb,op,dt,stow) {
  if (op.hp<=0) return finish(game,sb,false,'驳船损毁 · 押金损失');
  if (op.time>=44) return finish(game,sb,false,'错过航窗 · 押金损失');
  const ship=op.point, next=op.route[op.waypoint];
  op.guard=Math.max(0,op.guard-dt);
  op.cooldown=Math.max(0,op.cooldown-dt);
  op.impact=Math.max(0,op.impact-dt);
  if (ambushIn(op)<=0) raiders(sb,op);
  const d=distance(ship,next);
  const step=Math.min(d,dt*(distance(ship,sb.flagship)<390?74:22));
  op.angle=Math.atan2(next.y-ship.y,next.x-ship.x);
  ship.x+=Math.cos(op.angle)*step;
  ship.y+=Math.sin(op.angle)*step;
  if (step<d || ++op.waypoint<op.route.length) return;
  const rating=Math.ceil(op.hp/op.maxHp*100);
  const reward=140+Math.round(rating*2.2)+(sb.postSupport?.lance?120:0);
  op.reserve=0;
  if (!stow(game,sb,{...op.load,credits:80+reward})) return finish(game,sb,false,'入舱失败 · 余舱不足');
  finish(game,sb,true,'护航完成 · 退押另奖 '+reward+' 币',rating);
}

export function tickOperation(game,sb,dt,stow,hit) {
  const op=sb?.fieldOp;
  if (op?.phase!=='active' || op.closed || !sb.active || sb.defeatSeq || sb.coop || !(dt>0)) return;
  op.time+=dt;
  if (op.mode==='drill') drill(game,sb,op,stow,hit);
  else if (op.mode==='tow') tow(game,sb,op,dt,stow);
  else escort(game,sb,op,dt,stow);
}

export function courierTarget(sb) {
  return isEscort(sb.fieldOp) ? sb.fieldOp.point:null;
}

export function hitCourier(sb,shot) {
  const op=sb.fieldOp;
  if (!isEscort(op) || shot.team!=='enemy' || op.hp<=0 || impactTime(shot,op.point,op.guard>0?67:29)===Infinity) return false;
  if (op.guard<=0) {
    op.hp=Math.max(0,op.hp-Math.max(1,Math.round(shot.dmg||1)));
    op.impact=0.18;
  }
  return true;
}

export function closeOperation(game,sb,stow) {
  const op=sb?.fieldOp;
  if (!op || op.closed || sb.coop) return;
  if (op.phase==='active' && op.mode==='drill' && sb.flagship.hp>0) recoverSample(game,sb,stow);
  if (op.phase==='active') finish(game,sb,false,op.mode==='escort'?'委托中止 · 押金损失':'作业中止');
  op.closed=true;
  if (op.phase!=='secured' || sb.flagship.hp<=0) return;
  const rec=game.starportIndustry.fieldOps[op.mode];
  rec.cleared++;
  rec.best=rec.best && op.mode==='tow'?Math.min(rec.best,op.score):Math.max(rec.best,op.score);
}

function drawSprite(ctx,key,point,angle=0,scale=1) {
  const spr=orbitSprite(key), w=spr.width*0.5*scale,h=spr.height*0.5*scale;
  ctx.save();
  ctx.translate(Math.round(point.x),Math.round(point.y));
  if (angle) ctx.rotate(angle);
  ctx.drawImage(spr,Math.round(-w/2),Math.round(-h/2),w,h);
  ctx.restore();
}

function ring(ctx,point,r,color,fraction=1,width=2) {
  ctx.beginPath();
  ctx.arc(point.x,point.y,r,-Math.PI*0.5,Math.PI*(pct(fraction)*2-0.5));
  ctx.lineWidth=width;
  ctx.strokeStyle=color;
  ctx.stroke();
}

function line(ctx,a,b,color,width) {
  ctx.strokeStyle=color;
  ctx.lineWidth=width;
  ctx.beginPath();
  ctx.moveTo(a.x,a.y);
  ctx.lineTo(b.x,b.y);
  ctx.stroke();
}

function route(ctx,sb,from,to,color) {
  ctx.setLineDash([6,10]);
  ctx.lineDashOffset=-Math.floor(sb.elapsed*21);
  line(ctx,from,to,color,2);
  ctx.setLineDash([]);
}

function worldTarget(op) {
  if (!op || !['ready','active'].includes(op.phase)) return null;
  if (op.attached) return op.destination;
  return op.point;
}

export function renderOperation(ctx,sb) {
  const op=sb.fieldOp, goal=worldTarget(op);
  if (!goal) return;
  const {point,mode,def}=op, f=sb.flagship, active=op.phase==='active';
  const color=def.color;
  const time=sb.elapsed;
  ctx.save();
  ctx.imageSmoothingEnabled=false;
  if (op.approach) route(ctx,sb,f,point,color+'88');
  if (mode==='drill') {
    drawSprite(ctx,'drill',point);
    const center={x:point.x,y:point.y-3};
    drawSprite(ctx,'rotor',center,time*(active?3.6:0.20));
    if (active) {
      const level=heat(op)/100;
      const tone=level>0.76?'#ff8152':color;
      ring(ctx,point,70,'#181e2e',1,6);
      ring(ctx,point,70,tone,level,4);
      route(ctx,sb,point,f,'#ffdc7bcc');
      for (let i=0;i<5;i++) {
        const a=(i-2)*0.24-Math.PI/2;
        const mark={x:point.x+82*Math.cos(a),y:point.y+82*Math.sin(a)};
        ring(ctx,mark,4,i<op.depth?'#a3f9eb':'#576071',1,3);
      }
    }
  } else if (mode==='tow') {
    if (active) for (const mine of op.mines) {
      if (mine.hp<=0) continue;
      ring(ctx,mine,91,'#fb676577',1,1.6);
      if (mine.fuse!==null) ring(ctx,mine,88,'#ff835d',mine.fuse/0.58,4);
      drawSprite(ctx,'mine',mine,Math.sin(time*1.3)*0.14);
    }
    drawSprite(ctx,'gate',op.destination);
    ring(ctx,op.destination,120,'#72f6e346',1,1.5);
    if (op.attached) {
      route(ctx,sb,f,op.destination,'#74e2ceb3');
      line(ctx,point,f,'#132237',6);
      line(ctx,point,f,op.tension>0.82?'#ff8a62':'#8ddbee',3);
      ctx.setLineDash([3,12]);
      ctx.lineDashOffset=-Math.round(time*34);
      line(ctx,point,f,'#fff4d6',2);
      ctx.setLineDash([]);
    }
    drawSprite(ctx,'pod',point,op.attached?Math.atan2(f.y-point.y,f.x-point.x):0.14*Math.sin(time*0.8));
  } else {
    if (active) {
      drawSprite(ctx,'gate',op.destination,Math.PI);
      let last=point;
      for(let i=op.waypoint;i<op.route.length;i++) {
        const node=op.route[i];
        route(ctx,sb,last,node,'#60d4c880');
        ring(ctx,node,20,'#60d4c8a8',1,1.6);
        last=node;
      }
      const warning=ambushIn(op);
      if (warning<1.6) for (let i=0;i<3;i++) {
        const a=ambushAngle(op,i), dx=Math.cos(a), dy=Math.sin(a);
        const mark={x:point.x+dx*385,y:point.y+dy*385};
        const tip={x:point.x+dx*91,y:point.y+dy*91};
        ring(ctx,mark,23,'#ff997bd9',warning/1.6,2.5);
        ring(ctx,mark,4,'#ff997bd9',1,2);
        for (const sign of [-1,1]) {
          line(ctx,tip,{x:tip.x+dx*13-dy*sign*7,y:tip.y+dy*13+dx*sign*7},'#ff946f',3);
        }
      }
      if (op.guard>0) {
        ring(ctx,point,67,'#8cf4e3',1,2.5);
        if (distance(f,point)<212) route(ctx,sb,f,point,'#8cf4e3b3');
      }
      ring(ctx,point,60,'#111729',1,5);
      ring(ctx,point,60,op.impact>0?'#ff876d':color,op.hp/op.maxHp,3);
    }
    drawSprite(ctx,'freighter',point,op.angle);
  }
  if (!active || (mode==='tow' && !op.attached)) {
    const r=mode==='escort'?73:125;
    ctx.setLineDash([14,14]);
    ctx.lineDashOffset=-time*20;
    ring(ctx,point,r,inReach(sb,op)?color:color+'80',1,1.6);
  }
  ctx.restore();
}

export function renderBearing(ctx,sb,left,top,width,height) {
  const op=sb.fieldOp, goal=worldTarget(op);
  if (!goal) return;
  const dx=goal.x-left-width/2,dy=goal.y-top-height/2;
  const sx=Math.max(32,width/2-72),sy=Math.max(28,height/2-130);
  const ratio=Math.max(Math.abs(dx)/sx,Math.abs(dy)/sy);
  if (ratio<1) return;
  const x=Math.floor(width/2+dx/ratio), y=Math.floor(height/2+dy/ratio);
  const tone=op.attached?'#74e2ce':op.def.color;
  ctx.save();
  ctx.translate(x,y);
  ctx.rotate(Math.atan2(dy,dx));
  for(const offset of [0,8]) {
    ctx.strokeStyle=tone;
    ctx.lineWidth=3;
    ctx.beginPath();
    ctx.moveTo(offset-6,-7);
    ctx.lineTo(offset+1,0);
    ctx.lineTo(offset-6,7);
    ctx.stroke();
  }
  ctx.restore();
}

export function radarMark(ctx,sb,sx,sy) {
  const op=sb.fieldOp, goal=worldTarget(op);
  if (!goal) return;
  ring(ctx,{x:sx(goal.x),y:sy(goal.y)},5,op.attached?'#74e2ce':op.def.color,1,2);
}

export function operationPreview(icon) {
  const preview=document.createElement('canvas');
  preview.width=140;
  preview.height=100;
  preview.setAttribute('aria-hidden','true');
  preview.style.cssText='display:block;width:58px;height:42px;image-rendering:pixelated;flex-shrink:0';
  const ctx=preview.getContext('2d');
  if (ctx) {
    ctx.imageSmoothingEnabled=false;
    drawSprite(ctx,icon,{x:70,y:50});
    if (icon==='drill') drawSprite(ctx,'rotor',{x:70,y:47});
  }
  return preview;
}

function mountOrders(game,sb,panel,op) {
  const ids=crews[op.mode];
  if (!op.localOrders || !solo(game) || !ids?.some(id=>flightStock(game,id))) return;
  const tray=document.createElement('div'), note=document.createElement('span');
  tray.className='sb-panel sb-field-orders';
  tray.id='sbCityOrders';
  tray.appendChild(note);
  const buttons=ids.map((id,index)=>{
    const key=index?'B':'V', btn=document.createElement('button');
    btn.id='sbAid'+key;
    btn.type='button';
    // 与战后军坊用同一辆车，方便从航区认回出力的城。
    const vehicle=game.sprites?.props?.['siege_company_'+id];
    let caption=btn;
    if (vehicle?.width && vehicle.height) {
      const badge=document.createElement('canvas');
      badge.width=vehicle.width;
      badge.height=vehicle.height;
      badge.getContext('2d')?.drawImage(vehicle,0,0);
      badge.setAttribute('aria-hidden','true');
      btn.appendChild(badge);
      caption=btn.appendChild(document.createElement('span'));
    }
    btn.addEventListener('click',e=>{
      e.stopPropagation();
      if (!btn.disabled && game.spaceBattle===sb && sb.active && sb.fieldOp===op) callCityAid(game,index);
    });
    tray.appendChild(btn);
    return {id,key,btn,caption};
  });
  panel.appendChild(tray);
  op.controls.orders=()=>{
    tray.hidden=!solo(game) || op.shuttle || op.closed || !['ready','active'].includes(op.phase);
    if (tray.hidden) return;
    note.textContent=op.aid ? op.aid.report+' · 调令余 '+op.aid.left :
      op.phase==='active'?'本航限调一令':'开工后可调援';
    for (const {id,key,btn,caption} of buttons) {
      const stock=flightStock(game,id);
      btn.hidden=!!op.aid || !stock;
      if (btn.hidden) { btn.disabled=true; continue; }
      const warning=alertFor(sb,op,id);
      const text=key+' '+FLIGHT_AID[id].name+' ×'+stock.aid;
      if (caption.textContent!==text) caption.textContent=text;
      btn.title=(warning?warning+'。':'')+FLIGHT_AID[id].tip+'。消耗地表军坊调令 1 枚。';
      btn.disabled=!!warning;
    }
  };
  op.controls.orders();
}

export function mountOperationHud(game,sb,root,returnTrip) {
  const op=sb.fieldOp;
  if (!op) return;
  const panel=document.createElement('section');
  panel.id='sbZoneStatusPill';
  panel.className='sb-panel sb-operation';
  panel.style.borderColor=op.def.color+'99';
  panel.innerHTML='<div class="sb-op-caption"><div><strong></strong><span></span></div><div class="sb-op-track"><i></i></div><small></small></div><button type="button"></button>';
  panel.prepend?.(operationPreview(op.def.icon));
  root.appendChild(panel);
  const button=panel.querySelector('button'), home=document.createElement('button');
  home.type='button';
  home.id='sbReturnCargo';
  home.style.color='#91efd7';
  home.title='结束本次航行。未装入货舱的货物不会带回。';
  home.hidden=true;
  home.addEventListener('click',e=>{
    e.stopPropagation();
    if (e.detail>1 || home.disabled || game.spaceBattle!==sb || !sb.active || !['secured','lost'].includes(op.phase)) return;
    returnTrip?.();
  });
  panel.appendChild(home);
  op.controls={ button, home, label:panel.querySelector('strong'), detail:panel.querySelector('small'),
    cargo:panel.querySelector('span'), fill:panel.querySelector('i') };
  mountOrders(game,sb,panel,op);
  button.title=op.def.instruction+'  C 或按下左摇杆。';
  button.style.color=op.def.color;
  button.addEventListener('click',e=>{
    e.stopPropagation();
    if (game.spaceBattle!==sb || !sb.active) return;
    controlOperation(game);
  });
}

export function syncOperationHud(sb) {
  const op=sb.fieldOp;
  if (!op?.controls) return;
  const {button,home,label,detail,cargo,fill}=op.controls;
  const {mode,phase,def}=op, dock=inReach(sb,op), f=sb.flagship;
  let bar=sb.cargoUsed/sb.cargoCapacity, alarm=false;
  let line='', action='';
  if (phase==='ready') {
    const job=mode==='drill'?'开钻':mode==='tow'?'挂缆':'承接';
    action=dock?job:op.approach?'停止领航':'驶近';
    const target=mode==='escort'?sb.tradeStation:op.point;
    line=(dock?'已靠近':'距离 '+Math.ceil(distance(f,target)))+' · '+job+'需'+op.price+' · '+
      (mode==='escort'?'早退扣押金':mode==='tow'?'重舱送至青环':'过热前收钻');
    if (mode==='escort' && !dock) line='入港免费交易 · 护航押金 80 币';
    if (op.shuttle) {
      line='免费接驳 · 入港购舰后可承接护航';
      if (dock) action='';
    }
    if (mode==='tow' && dock) line='挂缆需'+op.price+' · 开火排雷或绕行';
  } else if (phase==='active') {
    if (mode==='drill') {
      bar=pct(heat(op)/100);
      alarm=bar>=0.78;
      action='收钻';
      const left=Math.max(0,(100-heat(op))/heatRate(op));
      line='井温 '+Math.floor(bar*100)+'% · '+op.depth+'/5 层 · '+(op.depth===5?'立刻收钻':'下层 '+op.layers[op.depth][3])+
        ' · '+left.toFixed(1)+' 秒过热';
    } else if (mode==='tow') {
      bar=op.tension;
      alarm=bar>0.82;
      action=op.attached?'松缆':dock?'重挂':op.approach?'停止领航':'追舱';
      const risk=op.mines.some(m=>m.hp>0);
      line=Math.ceil(42-op.time)+' 秒 · '+(op.attached?'张力 '+Math.floor(bar*100)+'% · '+(risk?'排雷或绕行':'拖向青环'):'靠近断缆的动力舱');
      if (op.integrity===1) { alarm=true; line+=' · 受损'; }
    } else {
      bar=pct(op.hp/op.maxHp);
      alarm=bar<=0.4 || distance(op.point,f)>=390;
      action=op.cooldown>0?op.cooldown.toFixed(1)+' 秒':'转盾';
      line=Math.ceil(44-op.time)+' 秒 · 船况 '+Math.ceil(bar*100)+'% · '+
        (distance(op.point,f)>=390?'掉队，快跟上':ambushIn(op)<1.6?'伏兵将至':op.guard>0?'守护中':dock?'转盾耗 '+costShield(op,f):'靠近转盾');
    }
  } else {
    bar=phase==='secured'?1:0;
    alarm=phase==='lost';
    line=op.report+(phase==='secured' && op.supplyFor?' · 返航记入'+op.supplyFor+'供货':'');
  }
  label.textContent=def.name+(op.fitted?' · 改':'');
  label.style.color=def.color;
  const local=mode==='drill'?'陨岩 '+sb.asteroids.length:mode==='tow'?'沉船 '+sb.derelicts.filter(w=>!w.salvaged).length:op.itinerary;
  const held=op.reserve?'+'+op.reserve:'';
  const settled=phase==='secured' || phase==='lost';
  cargo.textContent=local+'  舱 '+sb.cargoUsed+held+'/'+sb.cargoCapacity+(settled?'':'  H 返航');
  fill.style.transform='scaleX('+pct(bar)+')';
  fill.style.background=alarm?'#fe8960':def.color;
  detail.textContent=line;
  detail.style.color=alarm?'#ffac87':'#d8e7ee';
  button.hidden=!action;
  button.textContent='C  '+action;
  button.disabled=isEscort(op) && op.cooldown>0;
  home.hidden=!settled;
  home.disabled=!!sb.defeatSeq || !(f.hp>0);
  home.textContent=sb.cargoUsed?'H 卸货返航':'H 返航';
  op.controls.orders?.();
}
