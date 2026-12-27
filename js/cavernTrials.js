// 第一层古墓沿用原来的地面、出口与金箱。机关只改变陈设和可执行动作。
import { ITEMS, TILE_SIZE } from './config.js';
import { getTile, markTileDirty } from './world.js';
import { registerModuleState } from './saveMigrator.js';
import { accessibleUnits, spendPersonalGoods } from './coreOverhaul.js';
import { registerNetCommand, dispatchNetCommand, registerSyncChannel, hasSimulationAuthority, matchesGuestEscrow } from './coreRegistry.js';

const S=TILE_SIZE, C=12;
const rooms={
  west:{name:'西陵玄墓', dx:-18,dy:0, icon:'guardian',
    first:{scroll_sword_rain:1,iron:4}, cost:{iron_ore:4,coal:2}, repeat:{iron:3}},
  east:{name:'东岳藏珍殿', dx:18,dy:0, icon:'mirror',
    first:{scroll_fireball:1,chip:2}, cost:{copper_ore:3,cyberwheat:1}, repeat:{chip:1}},
  spring:{name:'幽泉古冢',dx:-14,dy:16,icon:'lotus',
    first:{scroll_heal_array:1,seed_icelotus:2}, cost:{rice:3,lingzhi:1}, repeat:{seed_icelotus:1}},
  kiln:{name:'太初丹室遗迹',dx:14,dy:16,icon:'kiln',
    first:{scroll_lightning:1,seed_starflower:1}, cost:{lingzhi:2,coal:3}, repeat:{seed_starflower:1}},
  vault:{name:'龙王秘宝坛',dx:0,dy:-23,icon:'dragon'},
};
export const CHAMBER_IDS=Object.freeze(Object.keys(rooms));
export const SHAFT_SIGNS=Object.freeze([
  ['west',-3,0],['east',3,0],['spring',-2,2],['kiln',2,2],['vault',0,-3],
]);
const known=id=>typeof id==='string' && Object.hasOwn(rooms,id);
const ring=[6,7,8,13,18,17,16,11], corners=[6,8,18,16];
const channels=[1,2,3,4,6,7,8,9,11,13,14,16,17,18,19];
const mirrors=[11,13,1,3,21,23];
const temperatures=[[4,2,5],[1,7,3],[6,5,1],[3,7,4]];
const seals=[[9,16],[14,11],[8,17],[3,16]];
const uint=(v,limit=100000000)=>Number.isSafeInteger(v)&&v>=0&&v<=limit?v:0;
const today=g=>Math.max(1,uint(g.day));
const cellX=n=>n%5-2,cellY=n=>Math.floor(n/5)-2;
const near=(a,b)=>Math.abs(cellX(a)-cellX(b))+Math.abs(cellY(a)-cellY(b))===1;
const short=goods=>Object.entries(goods).map(([id,n])=>ITEMS[id].name+'×'+n).join(' · ');
function anchor(g,id) {
  const w=g.worlds?.cavern;
  if (!known(id) || !Number.isInteger(w?.spawnX) || !Number.isInteger(w?.spawnY) ||
    (w.isInfinite?!(w.chunks instanceof Map):!w.tiles)) return null;
  const def=rooms[id],tx=w.spawnX+def.dx,ty=w.spawnY+def.dy;
  const tile=getTile(w,tx,ty,false),b=tile?.building;
  if (!tile || b?.playerBuilt) return null;
  if (b) {
    if (b.id!=='tomb_chest' || b.chamberName!==def.name) return null;
  } else {
    // 早期版本开箱会移除建筑。仅在场景确有相应墓室记录时补回祭台。
    const found=id==='vault' ? w.dragonSpawn?.tx===tx && w.dragonSpawn?.ty===ty+3
      : w.tombChambers?.some?.(t=>t.tx===tx && t.ty===ty && t.name===def.name);
    if (!found) return null;
  }
  return {id,tx,ty,tile,x:(tx+.5)*S,y:(ty+.5)*S};
}

export function isCavernChest(g,tile) {
  if (g.activeLayer!=='cavern'||!tile?.building?.chamberName) return false;
  return CHAMBER_IDS.some(id=>rooms[id].name===tile.building.chamberName && anchor(g,id)?.tile===tile);
}

function phase(g,id,cycle) {
  const seed=(Number(g.worlds?.cavern?.seed)||0)>>>0;
  return ((seed^(seed>>>9))+cycle+CHAMBER_IDS.indexOf(id))&3;
}
function validTrail(trail) {
  return Array.isArray(trail) && trail.length<=channels.length &&
    new Set(trail).size===trail.length && trail.every((n,i)=>
      channels.includes(n) && (!i?n===1:near(trail[i-1],n)) && (n!==19||i===trail.length-1));
}
function read(g,id,data) {
  const cycle=uint(data?.cycle,id==='vault'?2:1000000);
  const state={cycle,rev:uint(data?.rev),next:cycle?uint(data?.next):0};
  const p=phase(g,id,cycle);
  if (id==='west') state.stone=ring.includes(data?.stone)?data.stone:corners[p];
  if (id==='east') state.mask=Number.isInteger(data?.mask)&&data.mask>=0&&data.mask<64
    ? data.mask:[32,51,36,47][p];
  if (id==='spring') state.trail=validTrail(data?.trail)?[...data.trail]:[];
  if (id==='kiln') {
    state.heat=uint(data?.heat,7);
    state.mark=uint(data?.mark,3);
  }
  return state;
}
function packed(g) {
  const out={};
  for (const id of CHAMBER_IDS) out[id]=read(g,id,g.worlds?.cavern?._trials?.[id]);
  return out;
}
function install(g,data,legacy=false) {
  const out={};
  for (const id of CHAMBER_IDS) {
    const place=anchor(g,id), b=place?.tile.building;
    const done=legacy && place && (!b||b.looted||b.opened);
    const st=read(g,id,done?{cycle:1}:data?.[id]);
    out[id]=st;
    if (b) b.opened=st.cycle>0 && (id==='vault'||st.next>today(g));
  }
  if (g.worlds?.cavern) g.worlds.cavern._trials=out;
}
registerModuleState('cavern_trials',{
  version:1,defaultState:()=>null,serialize:packed,
  hydrate(g,data){ install(g,data,!data); },
},{source:'cavernTrials'});

function dragonGone(g) {
  const cleared=g.worlds?.cavern?._trials?.dragon;
  if (typeof cleared==='boolean') return cleared;
  if (!hasSimulationAuthority(g)) return false;
  return !!(g.bossesDefeated?.crystal_dragon || g.bossesDefeated?.boss_crystal_dragon);
}
registerSyncChannel('cavern_trials',{
  intervalSec:.6,
  serializeHost(g) {
    if (!g.worlds?.cavern) return null;
    return {seed:g.worlds.cavern.seed,rooms:packed(g),dragon:dragonGone(g)};
  },
  hydrateGuest(g,msg) {
    if (hasSimulationAuthority(g) || !g.worlds?.cavern || !msg?.rooms || msg.seed!==g.worlds.cavern.seed) return;
    const synced={};
    for (const id of CHAMBER_IDS) {
      const prior=g.worlds?.cavern?._trials?.[id],incoming=msg.rooms[id];
      synced[id]=uint(prior?.rev)>uint(incoming?.rev)?prior:incoming;
    }
    install(g,synced);
    g.worlds.cavern._trials.dragon=msg.dragon===true;
  },
},{source:'cavernTrials'});

// 光路只读取六面镜子的朝向。反射到哪一层才决定出货，不让交互方传入奖励。
function trace(mask) {
  const ray=[10];
  let x=-2,y=0,dx=1,dy=0;
  for (let i=0;i<32;i++) {
    x+=dx;y+=dy;
    if (Math.abs(x)>2 || Math.abs(y)>2) break;
    const n=x+2+(y+2)*5;
    ray.push(n);
    if (n===14) break;
    const index=mirrors.indexOf(n);
    if (index>=0) [dx,dy]=(mask>>index)&1?[dy,dx]:[-dy,-dx];
  }
  return ray;
}

function mechanisms(v) {
  const {id,state:a,actions,phase:p}=v;
  if (id==='west') {
    v.tiles=ring;
    v.goal=corners[(p+2)%4];
    v.solved=a.stone===v.goal;
    for (const step of [-1,1,-5,5]) {
      const next=a.stone+step,cell=a.stone-step;
      if (!ring.includes(next)||!near(a.stone,next)) continue;
      const word=step===1?'东':step===-1?'西':step===5?'南':'北';
      actions.push({cell,next,label:'向'+word+'推石兽'});
    }
    v.hint='站到箭尾，推石兽上金印';
    v.extra={leather:2};
  } else if (id==='east') {
    v.tiles=mirrors;
    v.ray=trace(a.mask);
    v.upper=!(a.mask&1);
    v.solved=v.ray.at(-1)===14;
    v.extra=v.upper?{vein_microchip:1}:{alloy_plate:1};
    for (const [i,cell] of mirrors.entries()) actions.push({cell,next:a.mask^(1<<i),label:'转镜 · '+(v.upper?'上路取微晶':'下路取合金')});
    v.hint='接亮东灯 · 上路微晶，下路合金';
  } else if (id==='spring') {
    v.tiles=channels;
    v.seals=seals[p];
    v.filled=v.seals.filter(n=>a.trail.includes(n)).length;
    v.solved=a.trail.at(-1)===19 && v.filled===2;
    v.extra={icelotus:2};
    if (!a.trail.length) actions.push({cell:1,label:'引泉 · 流经两朵莲花'});
    else for (const cell of channels) {
      if (cell===a.trail.at(-2)) actions.push({cell,undo:true,label:'收回最后一段水路'});
      else if (!a.trail.includes(cell) && near(a.trail.at(-1),cell) && (cell!==19||v.filled===2))
        actions.push({cell,label:'引水 · 莲 '+v.filled+'/2'});
    }
    v.hint=!a.trail.length?'西北取水，经双莲至东南'
      :actions.some(a=>!a.undo)?'逐格引水 · 莲 '+v.filled+'/2 · 回上格可撤'
      :'水路不通 · 回上格撤一步';
  } else if (id==='kiln') {
    v.targets=temperatures[p];
    v.tiles=[16,18];
    v.solved=a.mark===v.targets.length;
    v.extra={bloodginseng:1};
    const target=v.targets[a.mark];
    v.hint='炉温 '+a.heat+' · 依次至 '+v.targets.slice(a.mark).join(' / ');
    actions.push({cell:16,next:a.heat+3,label:a.heat>4?'鼓风会过火，转去右侧':'鼓风 '+a.heat+'→'+(a.heat+3)+' · 目标 '+target});
    if (a.heat>=2) actions.push({cell:18,next:a.heat-2,label:'注水 '+a.heat+'→'+(a.heat-2)+' · 目标 '+target});
  }
  if (id!=='vault' && !v.solved) {
    if ((id==='west' && a.stone!==corners[p]) || (id==='spring' && a.trail.length) || (id==='kiln' && (a.mark||a.heat))) {
      actions.push({cell:22,reset:true,label:'复位本室机关'});
    }
  }
}

function guarded(g,v) {
  return g.enemies?.cavern?.some(en=>en?.typeId==='cave_golem' && en.hp>0 && !en.isRiftEnemy &&
    Math.abs(en.x-v.x)<2.7*S && Math.abs(en.y-v.y)<2.7*S);
}

export function cavernTrial(g,id) {
  const place=anchor(g,id);
  if (!place) return null;
  const def=rooms[id],state=read(g,id,g.worlds?.cavern?._trials?.[id]);
  const v={...place,name:def.name,icon:def.icon,state,phase:phase(g,id,state.cycle),actions:[],tiles:[],
    cost:{},goods:{},hint:'',solved:false,wait:Math.max(0,state.next-today(g)),complete:false};
  if (id==='vault') {
    const seals=CHAMBER_IDS.filter(k=>k!=='vault' && g.worlds?.cavern?._trials?.[k]?.cycle>0).length;
    v.seals=seals;
    v.complete=state.cycle>=2;
    if (v.complete) v.hint='龙坛与四室均已解封';
    else if (!dragonGone(g)) v.hint='先斩古龙王 · 四印 '+seals+'/4';
    else if (state.cycle===1 && seals<4) v.hint='四室解封 '+seals+'/4 · 集齐再来';
    else {
      v.solved=true;
      if (!state.cycle) v.goods={scroll_meteor:1,dragon_scale:2,void_crystal:2};
      if (seals===4) v.goods.scroll_star_domain=1;
      v.hint=state.cycle?'四印合一，取星域秘卷':'取龙王秘宝 · 四印 '+seals+'/4';
    }
  } else {
    v.cost=state.cycle?def.cost:{};
    if (v.wait) {
      v.hint=v.wait+'天后复苏 · 备'+short(v.cost);
      return v;
    }
    mechanisms(v);
    v.goods={...(state.cycle?def.repeat:def.first),...v.extra};
    if (v.solved) {
      v.actions=[];
      if (guarded(g,v)) {
        v.hint='机关已解 · 先击退室内石魔';
        v.guarded=true;
        return v;
      }
      v.hint=state.cycle?'投入'+short(v.cost):'取'+ITEMS[Object.keys(v.goods)[0]].name;
    }
  }
  if (v.solved) v.actions.push({cell:C,claim:true,label:v.hint});
  return v;
}

const center=(v,n)=>[v.x+cellX(n)*S,v.y+cellY(n)*S];
function distance(a,v,n) {
  const [x,y]=center(v,n);
  return Math.hypot(a.x-x,a.y-y);
}
export function activeStation(v,actor) {
  let closest=Infinity,result=null;
  for (const a of v.actions) {
    const d=distance(actor,v,a.cell);
    if (d<closest && d<=(a.claim?46:23)) { closest=d;result=a; }
  }
  return result;
}

export function nearbyTrial(g) {
  const p=g.player,w=g.worlds?.cavern;
  if (!w||g.activeLayer!=='cavern'||!p||p.downed||p.hp<=0) return null;
  for (const [id,dx,dy] of SHAFT_SIGNS) {
    if (Math.hypot(p.x-(w.spawnX+dx+.5)*S,p.y-(w.spawnY+dy+.5)*S)>21) continue;
    const v=cavernTrial(g,id);
    if (!v) continue;
    const state=v.wait?v.wait+'天后复苏':v.complete?'已取宝':v.state.cycle?'复访备料':'查看秘藏';
    return {kind:'cavern_trial',key:'F',label:v.name+' · '+state,id,sign:true};
  }
  for (const id of CHAMBER_IDS) {
    const def=rooms[id];
    if (Math.abs(p.x-(w.spawnX+def.dx+.5)*S)>3.45*S || Math.abs(p.y-(w.spawnY+def.dy+.5)*S)>3.45*S) continue;
    const v=cavernTrial(g,id);
    if (!v) continue;
    const action=activeStation(v,p);
    if (!action && distance(p,v,C)>2.8*S && (v.wait||v.complete)) continue;
    const label=action?.label || v.hint;
    return {kind:'cavern_trial',key:'F',target:v.tile,variant:'merchant',label:v.name.slice(0,2)+' · '+label,
      id,cell:action?.cell,rev:v.state.rev};
  }
  return null;
}

function advance(v,step) {
  const a=v.state;
  if (v.id==='west') a.stone=step.next;
  if (v.id==='east') a.mask=step.next;
  if (v.id==='spring') step.undo?a.trail.pop():a.trail.push(step.cell);
  if (v.id==='kiln') {
    if (step.next>7) return false;
    a.heat=step.next;
    if (a.heat===v.targets[a.mark]) a.mark++;
  }
  return true;
}

function feedback(g,r) {
  if (!r?.ok) return;
  if (r.dao) g.player.daoPoints=(g.player.daoPoints||0)+1;
  if (g.activeLayer!=='cavern') return;
  if (r.note) g.toast?.(r.note,r.claim?'good':'info');
  g.audio?.play?.(r.claim?'achievement':r.solved?'coin':'click');
  g.spawnParticles?.(r.x,r.y,r.claim?'#fbe08d':'#75eed1',r.claim?20:6,{gravity:110,vyBias:-60});
}
function payOut(g,v,spawn) {
  const drops=[];
  for (const [itemId,qty] of Object.entries(v.goods)) {
    if (g.multiplayer?.connected) {
      const r=dispatchNetCommand(g,'combat:publish',{itemId,qty,x:v.x,y:v.y,layer:'cavern',pickupDelay:1});
      if (r?.ok) continue;
    }
    drops.push([itemId,qty]);
  }
  if (drops.length) spawn(g,v.x,v.y,drops,{layer:'cavern',skipBlessingDouble:true,pickupDelay:1,maxAge:180,maxOrbsPerEntry:1});
  if (v.tile.building) {
    v.tile.building.opened=true;
    markTileDirty(g.worlds.cavern,v.tile);
  }
  g.stats??={};
  if (!v.state.cycle) g.stats.ruinsLooted=(g.stats.ruinsLooted||0)+1;
  g.addLog?.(v.name+' · '+short(v.goods),'gold');
}
function costFor(g,p) {
  if (p?.cell!==C||!known(p.id)) return null;
  const v=cavernTrial(g,p.id);
  return v?.state.rev===p.rev && v.actions.some(a=>a.claim) && Object.keys(v.cost).length?v.cost:null;
}
const valid=p=>known(p?.id) && Number.isInteger(p.cell) && p.cell>=0 && p.cell<25 && Number.isSafeInteger(p.rev) && p.rev>=0;

export function registerCavernTrials(spawn) {
  registerNetCommand('cavern:operate',{
    domain:'world',syncChannel:'cavern_trials',rateLimitMs:90,
    validate(_g,p) { return valid(p); },
    prepareGuestEscrow(g,p) {
      const cost=costFor(g,p);
      return cost?{items:{...cost},fieldCost:true}:null;
    },
    executeHost(g,p,ctx) {
      if (!hasSimulationAuthority(g)) return {ok:false,reason:'host_only'};
      if (!valid(p)) return {ok:false,reason:'bad_step'};
      const remote=ctx.isRemoteGuest;
      const actor=remote?g.multiplayer?.remotePlayersById?.[ctx.actorId]:g.player;
      if (!actor||actor.downed||actor.hp<=0||(remote?actor.layer:g.activeLayer)!=='cavern')
        return {ok:false,reason:'away'};
      const v=cavernTrial(g,p.id);
      if (!v||v.state.rev!==p.rev) return {ok:false,reason:'changed'};
      const step=v.actions.find(a=>a.cell===p.cell);
      if (!step || !(distance(actor,v,p.cell)<=(step.claim?46:23)+(remote?9:0))) return {ok:false,reason:'position'};
      const cost=step.claim?v.cost:{};
      if (remote && !matchesGuestEscrow(p,cost)) return {ok:false,reason:'escrow'};
      if (!remote && Object.keys(cost).length && !spendPersonalGoods(g,cost)) return {ok:false,reason:'materials'};
      const a=v.state,id=v.id,rev=a.rev+1;
      const [x,y]=center(v,p.cell);
      let next=a,note='',dao=false;
      if (step.claim) {
        dao=id==='vault' && !a.cycle;
        const cycle=id==='vault'?(v.seals===4?2:1):a.cycle+1;
        next=read(g,id,{cycle,next:id==='vault'?0:today(g)+3});
        note=v.name+' · '+short(v.goods)+(dao?' · 道果点 +1':'');
      } else if (step.reset) {
        next=read(g,id,{cycle:a.cycle,next:a.next});
        note='机关已复位';
      } else if (!advance(v,step)) return {ok:false,reason:'overflow'};
      next.rev=rev;
      (g.worlds.cavern._trials??={})[id]=next;
      if (step.claim) payOut(g,v,spawn);
      else if (v.tile.building) v.tile.building.opened=false;
      const after=cavernTrial(g,id);
      const solved=!step.claim && after.solved;
      if (solved) note=after.guarded?after.hint:'封印已解 · 到金箱取宝';
      const result={ok:true,id,state:next,note,x,y,claim:!!step.claim,solved,dao};
      if (!remote) feedback(g,result);
      return result;
    },
    applyAck(g,r) {
      if (!r.ok||!known(r.id)||!r.state||hasSimulationAuthority(g)||!g.worlds?.cavern) return;
      if (uint(r.state.rev)>uint(g.worlds?.cavern?._trials?.[r.id]?.rev)) {
        (g.worlds.cavern._trials??={})[r.id]=read(g,r.id,r.state);
        const b=anchor(g,r.id)?.tile.building;
        if (b) b.opened=!!r.claim;
      }
      feedback(g,r);
    },
  },{source:'cavernTrials'});
}

export function operateTrial(g,request=nearbyTrial(g)) {
  if (!request||g.activeLayer!=='cavern'||!known(request.id)) return false;
  const {id,cell,rev}=request;
  const v=cavernTrial(g,id);
  if (!v) return false;
  if (request.sign) {
    const visits=v.state.cycle && id!=='vault';
    const rewards=id==='east'?'微晶 / 合金择一':short(v.goods);
    const aims=id==='vault'?v.hint:(v.wait?v.wait+'天后复苏':'可取 '+rewards);
    g.toast?.(v.name+' · '+aims+(visits?' · 携'+short(v.cost):''),'info');
    return true;
  }
  if (cell===undefined) {
    g.toast?.(v.name+' · '+v.hint+(v.state.cycle && !v.wait && id!=='vault'?' · 备'+short(v.cost):''),'info');
    return false;
  }
  const cost=costFor(g,{id,cell,rev});
  if (cost) {
    const missing=Object.entries(cost).filter(([k,n])=>accessibleUnits(g,k)<n);
    if (missing.length) {
      g.toast?.('尚缺 '+short(Object.fromEntries(missing.map(([k,n])=>[k,n-accessibleUnits(g,k)]))),'warn');
      return false;
    }
  }
  if (v.id==='kiln' && v.actions.some(a=>a.cell===cell && a.next>7)) {
    g.toast?.('风箱会让炉火越过七格，先注水。','warn');
    return false;
  }
  const r=dispatchNetCommand(g,'cavern:operate',{id,cell,rev});
  if (!r.ok) g.toast?.(r.reason==='materials'?'行囊所缺 '+short(v.cost):'机关状态已变，请靠近发光的工位。','warn');
  return !!r.ok;
}
export function operateCavernChest(g,tile) {
  const action=nearbyTrial(g);
  if (!action || action.target!==tile) return false;
  // 点箱只能查看当前提示或取宝，不能代替别处的操作，也不触发复位。
  if (action.cell!==C || !cavernTrial(g,action.id)?.actions.some(a=>a.claim))
    return operateTrial(g,{...action,cell:undefined});
  return operateTrial(g,action);
}
