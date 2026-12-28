// 渡云关后五卷。来信是个人的，只有正式入宗才改动山门名册。
import { DISCIPLE_TRAITS, TILE_SIZE } from './config.js';
import { registerModuleState } from './saveMigrator.js';
import { registerNetCommand, registerSyncChannel, hasSimulationAuthority as host } from './coreRegistry.js';
import { STANDARD_GAME_EVENTS } from './eventBus.js';
import { findReachableSpawn, forEachBuildingTile, forEachTilledTile } from './world.js';
import { frontierBearing, operatingSite } from './frontierSites.js';
import { createDisciple } from './entities.js';
import { ensureDiscipleProfile } from './colonySim.js';
import { setDisciplePriority } from './colonyZones.js';
import { appendSectChronicle, isPermanentDisciple } from './kinship.js';
import { generateAppearanceFromSeed } from './characterAppearance.js';
import { spendPersonalGoods } from './coreOverhaul.js';

const source={source:'gateStory'};
export const VOLUMES=[
  {n:'二',name:'山门之外',start:1,leaves:['问宿','空铺','当差']},
  {n:'三',name:'一日三餐',start:4,leaves:['量米','分食','送饭']},
  {n:'四',name:'雾中来客',start:7,leaves:['雾哨','接应','辨声']},
  {n:'五',name:'旧世遗书',start:10,leaves:['风庄','倒印','遗书']},
  {n:'六',name:'众生与道',start:13,leaves:['立约','春归']},
];
export const LAST_LEAF=14;
export const HIRE_COST=60;
export const RATIONS=Object.freeze({rice:2,ration:1,fish:1,wild_leek:2,wild_hazelnut:2,mess_porridge:1,mess_dairy:1,spirit_meal:1});
export const gateVolume=i=>VOLUMES.findLast(v=>i>=v.start);
export const home=g=>({name:'山门营地',tx:g.worlds.surface.spawnX,ty:g.worlds.surface.spawnY});
export const near=(g,p)=>!!p && g.activeLayer==='surface' &&
  Math.hypot(g.player.x/TILE_SIZE-p.tx-.5,g.player.y/TILE_SIZE-p.ty-.5)<=3;
const fail=reason=>({ok:false,reason});
const pick=(val,allowed)=>allowed.includes(val)?val:'';
const suiId='d_gate_sui';
const life=id=>id==='life_'+suiId?id:'';
const mirror=new WeakMap();
const fresh=()=>({step:0,welcome:'',duty:'',borrowed:false,food:'',road:'',help:'',fought:false,reading:'',vow:''});
function unpack(raw) {
  const s=fresh();
  if (!Number.isInteger(raw?.step) || raw.step<1 || raw.step>LAST_LEAF) return s;
  s.step=raw.step;
  if (s.step>=2) s.welcome=pick(raw.welcome,['join','stay']);
  if (s.step>=3) s.duty=pick(raw.duty,['cook','grow']);
  if (s.step>=4) s.borrowed=raw.borrowed===true;
  if (s.step>=5 && typeof raw.food==='string' && Object.hasOwn(RATIONS,raw.food)) s.food=raw.food;
  if (s.step>=6) s.road=pick(raw.road,['beacon','ferry']);
  if (s.step>=8) {
    s.help=pick(raw.help,['guard','aid','guide']);
    s.fought=s.help==='guard' && raw.fought===true;
  }
  if (s.step>=12) s.reading=pick(raw.reading,['mill','research','paper']);
  if (s.step===LAST_LEAF) s.vow=pick(raw.vow,['names','bowls']);
  // 缺项停在上一次选择，不倒扣已交付的食材。
  for (const [step,value] of [[1,s.welcome],[2,s.duty],[4,s.food],[5,s.road],[7,s.help],[11,s.reading],[13,s.vow]]) {
    if (s.step>step && !value) return {...s,step};
  }
  return s;
}
export function startGateStory(g) {
  g.gateStory=fresh();
  g.gateKeeperId='';
  mirror.delete(g);
}
registerModuleState('gate_story',{
  version:1,defaultState:()=>({}),
  serialize:g=>({book:unpack(g.gateStory),keeper:life(g.gateKeeperId)}),
  hydrate(g,raw) {
    g.gateStory=unpack(raw?.book);
    g.gateKeeperId=life(raw?.keeper);
    mirror.delete(g);
  },
},source);

export function listenForGateStory(g) {
  const record=e=>{
    const s=g.gateStory;
    if (s?.step===8 && s.help==='guard' && !s.fought && g.activeLayer==='surface' &&
        e.layer==='surface' && e.fromPlayer===true && !e.byGuard) g.gateStory={...s,fought:true};
  };
  const stopKill=g.events.on(STANDARD_GAME_EVENTS.COMBAT_KILLED,record);
  // 共享敌人只在房主端结算死亡。客机本人的最后一击只用来记这封信，不在客机结算战利品。
  const stopHit=g.events.on(STANDARD_GAME_EVENTS.COMBAT_DAMAGED,e=>{
    if (e.killed && !host(g)) record(e);
  });
  return ()=>{stopKill();stopHit();};
}

const resident=d=>isPermanentDisciple(d) && !d.temporary && !d.isTemporary && !d.isSiegeEngine && !d.dead && d.hp>0;
const usable=b=>b && !b.blueprint && !b.isPart && !b.isSubTile && !b.hostile && !b.townOwned && b.hp>0;
const keeper=g=>g.gateKeeperId && g.disciples?.find(d=>d.lifeId===g.gateKeeperId && resident(d));
// 营地自带两铺。只统计已完工的弟子居与大殿，和心情系统共用容量规则。
export function lodging(g) {
  if (!host(g)) return mirror.get(g) || null;
  let beds=2;
  forEachBuildingTile(g.worlds.surface,t=>{
    if (!usable(t.building)) return;
    if (t.building.id==='bed_house') beds+=3;
    if (t.building.id==='sect_palace') beds+=4;
  });
  return {beds,people:(g.disciples||[]).filter(resident).length,joined:!!g.gateKeeperId,here:!!keeper(g)};
}

export const suiAppearance=()=>generateAppearanceFromSeed(41791,{name:'余穗',gender:'female',age:26,role:'worker'});
function newcomer(g,job) {
  const origin=home(g);
  const pos=findReachableSpawn(g.worlds.surface,{origin,reachTarget:origin,unit:'tiles',
    target:{tx:origin.tx+1,ty:origin.ty+1},minTiles:1,maxTiles:5,isHostile:false,avoidRock:true});
  if (!pos) return null;
  const d=createDisciple(pos.x,pos.y,'worker','余穗');
  // 固定名册编号也固定了履历的生成种子，换房主后不会重掷她的天赋。
  Object.assign(d,{id:suiId,lifeId:'life_'+suiId,trait:DISCIPLE_TRAITS.find(t=>t.id==='diligent'),
    age:26,appearance:suiAppearance(),gender:'female',bg:'青石驿掌勺人',
    childhoodId:'academy_page',adulthoodId:'spirit_chef',skills:{cooking:7,plants:6},traits:['hard_worker','green_thumb'],
    bio:'青石驿旧灶的掌勺人。会写一手极小的楷书，每次发饭都等队伍散尽，才肯收最后一只碗。'});
  ensureDiscipleProfile(d);
  d.colonyWorkPriorities.cook=job==='cook'?1:2;
  d.colonyWorkPriorities.grow=job==='grow'?1:2;
  setDisciplePriority(d,'farm',d.colonyWorkPriorities.grow);
  return d;
}

// 仅同步住处摘要和该门人的接任资料。客机绝不按名字覆盖本地人物、接收他人剧情或结算安家费。
const vital=['hp','maxHp','hunger','mood','level','xp','dmg'];
const bound=(n,max)=>Number.isFinite(n)?Math.min(max,Math.max(0,n)):0;
registerSyncChannel('gate_lodging',{
  intervalSec:2,
  serializeHost(g) {
    if (!g.worlds?.surface) return null;
    const d=keeper(g);
    return {...lodging(g),key:g.gateKeeperId||'',card:d?{
      stats:vital.map(k=>d[k]), cook:d.colonyWorkPriorities?.cook, grow:d.colonyWorkPriorities?.grow,
    }:null};
  },
  hydrateGuest(g,data) {
    if (host(g) || !Number.isSafeInteger(data?.beds) || !Number.isSafeInteger(data.people)) return;
    const key=life(data.key);
    const card=key && Array.isArray(data.card?.stats) && data.card.stats[0]>0 ? data.card:null;
    mirror.set(g,{beds:bound(data.beds,10000),people:bound(data.people,10000),key,joined:!!key,here:!!card,card});
  },
  onHostMigrate(g,isNowHost) {
    const old=mirror.get(g);
    mirror.delete(g);
    if (!isNowHost || !old) return;
    g.gateKeeperId=old.key;
    if (!old.card || !g.worlds?.surface || !Array.isArray(g.disciples) ||
        g.disciples.some(d=>d.lifeId===old.key || d.id===suiId)) return;
    const d=newcomer(g,'cook');
    if (!d) return;
    d.lifeId=old.key;
    vital.forEach((k,i)=>{if (Number.isFinite(old.card.stats[i])) d[k]=bound(old.card.stats[i],100000);});
    for (const k of ['cook','grow']) if (Number.isInteger(old.card[k])) d.colonyWorkPriorities[k]=bound(old.card[k],4);
    setDisciplePriority(d,'farm',d.colonyWorkPriorities.grow);
    g.disciples.push(d);
  },
},source);

export function enlistIssue(g) {
  if (!host(g)) return 'host_only';
  if (g.gateKeeperId || g.disciples?.some(d=>d.id===suiId)) return 'already';
  if (g.isUnlocked?.('colony')===false) return 'guided';
  const room=lodging(g);
  if (room.beds<=room.people) return 'full';
  if (!Number.isSafeInteger(g.inv?.credits) || g.inv.credits<HIRE_COST) return 'credits';
  return '';
}

// 第一份差事必须到现场，临时借用驿站也可通行。不会为完成任务而生成地形或建筑。
export function workSite(g) {
  const w=g.worlds.surface;
  const cook=g.gateStory.duty==='cook';
  let best=Infinity,point=null;
  const visit=t=>{
    if (cook ? !usable(t.building) || !['campfire','alchemy_stove','alchemy_hall'].includes(t.building.id)
      : !t.tilled || !!t.building) return;
    const d=Math.hypot(t.x-w.spawnX,t.y-w.spawnY);
    if (d<best && d<=(cook?7:18)) {
      best=d;
      point={name:cook?'营地灶火':'山门灵田',tx:t.x,ty:t.y};
    }
  };
  if (cook) forEachBuildingTile(w,visit);
  else forEachTilledTile(w,visit);
  return point;
}
export const watchReady=g=>g.gateStory.fought || operatingSite(g,'beacon');
export const canReadPlans=g=>g.unlockedTechs?.length>0;
export function destination(g) {
  const s=g.gateStory;
  switch (s.step) {
    case 1: case 2: case 4: case 13:return home(g);
    case 3:return workSite(g) || frontierBearing(g,'ferry');
    case 6:return frontierBearing(g,s.road);
    case 8:return frontierBearing(g,s.help==='guide'?'canal':'beacon');
    case 10: case 11:return frontierBearing(g,'mill');
    default:return null;
  }
}

function check(g,p) {
  if (!g.running || !g.worlds?.surface || !g.lanternStory?.sent || !g.gateStory ||
      !p || !Number.isInteger(p.step) || !(g.player?.hp>0) || g.player.downed || g.activeLayer!=='surface') return fail('unavailable');
  if (p.step!==g.gateStory.step) return fail('stale');
  const point=destination(g);
  if (point && !near(g,point) && !(p.step===2 && p.action==='stay') &&
      !(p.step===8 && p.action==='rethink')) return fail('distance');
  return {ok:true};
}
function advance(g,patch={},step=g.gateStory.step+1) {
  g.gateStory={...g.gateStory,...patch,step};
  g.lanternStory={...g.lanternStory,tracking:step<LAST_LEAF,first:false};
  g.trailJournal={...g.trailJournal,page:'main'};
  g._trailBearing=null;
  return {ok:true};
}

registerNetCommand('gate:enlist',{
  domain:'colony',allowGuest:false,allowWhilePaused:true,syncChannel:'gate_lodging',
  executeHost(g,p,ctx) {
    if (!host(g) || ctx?.isRemoteGuest) return fail('host_only');
    const valid=check(g,p);
    if (!valid.ok) return valid;
    if (p.step!==2 || g.gateStory.welcome!=='join' || !['grow','cook'].includes(p.action)) return fail('invalid');
    const reason=enlistIssue(g);
    if (reason) return fail(reason);
    const d=newcomer(g,p.action);
    if (!d) return fail('blocked');
    g.inv.credits-=HIRE_COST;
    g.disciples.push(d);
    g.gateKeeperId=d.lifeId;
    advance(g,{duty:p.action});
    appendSectChronicle(g,{title:'第八双鞋',text:'余穗在山门安了家，第一份差事是'+(p.action==='grow'?'看田。':'掌勺。'),actors:[d.name]});
    g.syncBackpack?.();
    return {ok:true};
  },
},source);

registerNetCommand('gate:turn',{
  domain:'story',actorLocal:true,allowWhilePaused:true,
  executeHost(g,p) {
    const valid=check(g,p);
    if (!valid.ok) return valid;
    const s=g.gateStory;
    const a=p.action;
    switch (s.step) {
      case 0:
        if (a==='begin') return advance(g);
        break;
      case 1:
        if (a==='join' && (!host(g) || g.gateKeeperId)) return fail('host_only');
        if (a==='join' || a==='stay') return advance(g,{welcome:a});
        break;
      case 2:
        if (a==='stay' && s.welcome==='join') return advance(g,{welcome:'stay'},2);
        if (s.welcome==='stay' && ['grow','cook'].includes(a)) return advance(g,{duty:a});
        break;
      case 3:
        if (a==='visit') return advance(g,{borrowed:!workSite(g)});
        break;
      case 4:
        if (typeof a==='string' && Object.hasOwn(RATIONS,a)) {
          if (!spendPersonalGoods(g,{[a]:RATIONS[a]})) return fail('stock');
          return advance(g,{food:a});
        }
        break;
      case 5:
        if (a==='beacon' || a==='ferry') return advance(g,{road:a});
        break;
      case 6:
        if (a==='deliver') return advance(g);
        break;
      case 7:
        if (['aid','guard','guide'].includes(a)) return advance(g,{help:a,fought:false});
        break;
      case 8:
        if (a==='rethink') return advance(g,{help:'',fought:false},7);
        if (a!=='rescue') break;
        if (s.help==='guard' && !watchReady(g)) return fail('watch');
        if (s.help==='aid' && !spendPersonalGoods(g,{bandage:1})) return fail('stock');
        return advance(g);
      case 9:
        if (a==='reverse') return advance(g);
        if (a==='echo') return fail('echo');
        break;
      case 10:
        if (a==='inspect') return advance(g);
        break;
      case 11:
        if (a==='front') return fail('front');
        if (a==='mill' && !operatingSite(g,'mill') || a==='research' && !canReadPlans(g)) return fail('locked');
        if (['mill','research','paper'].includes(a)) return advance(g,{reading:a});
        break;
      case 12:
        if (a==='return') return advance(g);
        break;
      case 13:
        if (a==='names' || a==='bowls') {
          const text=a==='names'?'门簿只记愿意留下的名字。第一个签字的人，给后来人留了一整页。':
            '门簿不问来处，只记今天用了几只碗。头一行，八只。';
          const result=advance(g,{vow:a});
          if (host(g)) appendSectChronicle(g,{title:'众生与道',text});
          g.addLog?.('渡云关 · '+text,'gold');
          return result;
        }
        break;
    }
    return fail('invalid');
  },
},source);
