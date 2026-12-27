import assert from 'node:assert/strict';
import { LingShuGame } from '../js/game.js';
import { INITIAL_SETTLEMENTS, TILE_SIZE } from '../js/config.js';
import * as Front from '../js/siegeFront.js';
import * as Campaign from '../js/siegeCampaign.js';
import * as World from '../js/world.js';
import * as Entities from '../js/entities.js';
import * as View from '../js/siegeView.js';
import * as Net from '../js/netAuthority.js';
import { getNetCommand, getSyncChannel } from '../js/coreRegistry.js';
import { serializeExtensions, hydrateExtensions } from '../js/saveMigrator.js';
import { ensureCoreOverhaulState, reconcilePocketAndStorage } from '../js/coreOverhaul.js';

const noop=()=>{};
const tile=(w,k)=>w.tiles[Math.floor(k/44)][k%44];
const center=n=>(n+.5)*TILE_SIZE;
const st=(g,id)=>g.settlements.find(x=>x.id===id);
const copy=v=>JSON.parse(JSON.stringify(v));
const regular=g=>g.enemies.siege.filter(e=>!e.isBoss && e.hp>0);
const armory=g=>g.worlds.surface.tiles[4][5].building;
function fixture() {
  const g=Object.create(LingShuGame.prototype);
  const tiles=Array.from({length:10},(_,y)=>Array.from({length:10},(_,x)=>({x,y,ground:'grass'})));
  tiles[4][5].building={id:'armory',hp:500,maxHp:500};
  const surface={spawnX:4,spawnY:4,tiles,width:10,height:10,layerType:'surface',_buildingCoords:new Set(['5,4'])};
  Object.assign(g,{
    running:true,speed:1,activeLayer:'surface',controlMode:'rpg',day:11,era:2,timeOfDay:10,stats:{},inv:{},
    lootDrops:[],squadOrder:'hold',camera:{},player:{x:center(4),y:center(4),hp:400,maxHp:400,qi:100,maxQi:100,
      realm:1,weapon:'wood_sword',cult:0,hunger:100,sanity:100},
    enemies:{surface:[],siege:[]},beasts:[],disciples:[],unlockedTechs:[],activePolicies:[],
    effects:[],particles:[],projectiles:[],telegraphs:[],worlds:{surface},weather:{},
    settlements:structuredClone(INITIAL_SETTLEMENTS),audio:{play:noop},messages:[],
    _cancelTransientActions:noop,clearBuildSelection:noop,_syncSquadOrderUi:noop,setSquadOrder:noop,
    _prepareSiegeArmy:()=>[],spawnParticles:noop,spawnFloat:noop,addScreenShake:noop,syncBackpack:noop,
    addLog:noop,toast(t){this.messages.push(t);},_renderSiegeVictoryBanner:noop,notifyTileMutation:noop,
  });
  Net.initNetAuthority(g);
  ensureCoreOverhaulState(g);
  return g;
}
function enter(g,id) {
  assert.equal(g.startSiege(st(g,id),0),true);
  assert.equal(g.worlds.siege.operation.id,id);
  return g.worlds.siege;
}
function pack(g,cost=Front.COST) {
  Object.assign(g.inv,cost);
  Object.assign(ensureCoreOverhaulState(g).pocket,cost);
  reconcilePocketAndStorage(g);
}
function smash(g,t) {
  Object.assign(g.player,{x:center(t.x-1),y:center(t.y),atkCd:0});
  assert.ok(t.building?.hostile);
  t.building.hp=1;
  Entities.playerAttack(g,center(t.x),center(t.y));
  assert.ok(!t.building);
}

function casualty(g,n) {
  const selected=regular(g).slice(0,n);
  assert.equal(selected.length,n);
  for (const unit of selected) Entities.damageEnemy(g,unit,99999);
  assert.ok(selected.every(e=>e.hp<=0));
}
function use(g,i) {
  const w=g.worlds.siege,[x,y]=Campaign.CITIES[w.operation.id].sites[i];
  Object.assign(g.player,{x:center(x),y:center(y)});
  const mark=Campaign.tracking(g);
  assert.equal(mark.index,i);
  assert.equal(mark.interact,true);
  assert.equal(Campaign.interact(g,mark),true);
}
function fight(g,id,count=2) {
  const w=enter(g,id),n=regular(g).length;
  const [x,y]=w.operation.gates[0];
  smash(g,w.tiles[y][x]);
  casualty(g,count);
  const saved=serializeExtensions(g).siege_front;
  assert.equal(Front.report(g,id),null,'战区存盘不能修改这一仗');
  assert.deepEqual(Front.report(load(g,{siege_front:saved}),id),saved.data[id]);
  g.exitSiege(false);
  assert.deepEqual(Front.report(g,id),saved.data[id]);
  return {n,x,y,k:y*44+x,w};
}
function load(g,data) {
  const h=fixture();
  h.day=g.day;
  const result=hydrateExtensions(h,data||{siege_front:copy(serializeExtensions(g).siege_front)});
  assert.ok(result.ok && result.hydrated.includes('siege_front'));
  return h;
}
for (const id of Object.keys(Campaign.CITIES)) {
  const g=fixture(), day=g.day;
  const {n,x,y,k,w}=fight(g,id);
  const p=Front.report(g,id);
  assert.equal(g.activeLayer,'surface');
  assert.deepEqual(p,{lost:2,broken:[k],next:day+2,until:0,seq:1});
  assert.equal(Front.withdraw(g,w),'');
  assert.ok(g.messages.at(-1).includes('工事缺 1 处'));
  const h=load(g);
  assert.deepEqual(Front.report(h,id),p);
  h.day++;
  const field=enter(h,id);
  assert.equal(field.operation.bits,0);
  assert.equal(field.operation.hold,0);
  assert.equal(field.operation.bypass,0);
  assert.equal(field.tiles[y][x].building,null);
  assert.ok(!field._buildingCoords.has(x+','+y));
  assert.ok(!World.isTileBlocked(field,x,y));
  assert.equal(regular(h).length,n-2);
  assert.equal(h.enemies.siege.filter(e=>e.isBoss && e.hp>0).length,1);
  assert.equal(Entities.tryCaptureSiege(h),null);
  const [vx,vy]=Campaign.VAULTS[0];
  assert.ok(!Entities.lootTombChest(h,field.tiles[vy][vx]));
  h.exitSiege(false);
  assert.deepEqual(Front.report(h,id),p,'进入后直接离开不能白送修复宽限');
  h.day++;
  assert.equal(Front.report(h,id),null);
  const restored=enter(h,id);
  assert.equal(regular(h).length,n);
  assert.ok(restored.tiles[y][x].building?.hostile);
  assert.deepEqual(Front.exportFront(h),{});
  assert.ok(!h.inv.credits);
  console.log('[PASS] '+id+' · 实际挥剑破门、守军战损、读档保留、实地再攻、空进出不延期、跨日修复');
}
{
  const id='qingyun', g=fixture();
  const w=enter(g,id);
  use(g,0);
  assert.ok(!w.tiles[10][18].building);
  g.exitSiege(false);
  assert.equal(Front.report(g,id),null,'闸门自动开启不是战损');
  const {k}=fight(g,id);
  const field=enter(g,id);
  assert.ok(!tile(field,k).building);
  for (const i of [0,1,2]) use(g,i);
  const captured=Entities.tryCaptureSiege(g);
  assert.ok(captured.ok);
  assert.ok(g.onSiegeVictoryClaimed(captured)!==false);
  assert.equal(Front.report(g,id),null);
  assert.equal(g.siegeFront[id],undefined);
  assert.equal(Campaign.province(g,id).looted,0);
  assert.deepEqual(Campaign.province(g,id).scar,[k]);
  assert.ok(!Front.encamp(g,id,1,g.day).ok);
  g.exitSiege(false);
  const restored=enter(g,id);
  assert.ok(restored.victoryClaimed);
  assert.equal(g.enemies.siege.length,0);
  assert.equal(restored.operation.front,undefined);
  console.log('[PASS] 自动开门不记战损，再战占领不带入战营和任务，真实缺口转为居民可修复战痕');
}

{
  const id='mojia',g=fixture(),day=g.day;
  const w=enter(g,id);
  casualty(g,5);
  smash(g,w.tiles[7][27]);
  for (const [x,y] of w.operation.gates.slice(0,4)) smash(g,w.tiles[y][x]);
  g.exitSiege(false);
  const p=Front.report(g,id);
  assert.equal(p.lost,5);
  assert.equal(p.broken.length,5);
  g.day=day+2;
  const half=Front.report(g,id);
  assert.equal(half.lost,3);
  assert.equal(half.broken.length,2);
  const h=load(g);
  assert.deepEqual(Front.report(h,id),half);
  h.day++;
  assert.equal(Front.report(h,id).lost,1);
  assert.equal(Front.report(h,id).broken.length,0);
  h.day++;
  assert.equal(Front.report(h,id),null);
  assert.equal(Front.report(load(g,{}),id),null);
  const damaged=load(g,{siege_front:{_v:1,data:{mojia:{lost:999,broken:[-1,0,335,335,1320,'314'],next:17,until:-50},other:p}}});
  const safe=Front.report(damaged,id);
  assert.deepEqual(safe.broken,[335]);
  assert.equal(safe.lost,8);
  assert.equal(safe.until,0);
  assert.equal(Front.report(damaged,'other'),null);
  console.log('[PASS] 兵营和四座门分日修补，跨日读档无重复扣减，旧档与异常坐标兼容');
}

{
  const id='xuantian',g=fixture(),today=g.day;
  const {w,k}=fight(g,id);
  const original=globalThis.document;
  const makeButton=(textContent,d,onclick,opts)=>({textContent,onclick,...opts});
  const card=()=>{
    const info=document.createElement('div'),actions=document.createElement('div');
    const sh={id,name:st(g,id).name,archName:'剑阵',rawSettlement:st(g,id),garrison:st(g,id).garrison};
    View.drawCityCard(g,sh,info,actions,makeButton,noop);
    return {actions:actions.children,labels:info.children.map(n=>n.textContent).join(' ')};
  };
  try {
    globalThis.document={getElementById:()=>null,createElement:tag=>({tag,children:[],appendChild(el){this.children.push(el);}})};
    pack(g,{war_gear:1,ration:1});
    assert.ok(card().actions[1].disabled);
    assert.ok(!Front.encamp(g,id,1,g.day).ok);
    assert.equal(g.inv.war_gear,1);
    assert.equal(g.inv.ration,1);
    pack(g,{war_gear:2,ration:4});
    armory(g).blueprint=true;
    assert.ok(card().actions[1].disabled);
    assert.ok(!Front.encamp(g,id,1,g.day).ok);
    armory(g).blueprint=false;
    armory(g).hp=0;
    assert.ok(!Front.encamp(g,id,1,g.day).ok);
    armory(g).hp=500;
    const offer=card();
    assert.match(offer.labels,/军备 ×1、罐头 ×2/);
    assert.equal(offer.actions[1].disabled,false);
    assert.ok(!Front.encamp(g,id,1,g.day-1).ok);
    assert.ok(!Front.encamp(g,id,99,g.day).ok);
    assert.equal(g.inv.war_gear,2);
    offer.actions[1].onclick();
    offer.actions[1].onclick();
    assert.equal(g.inv.war_gear,1);
    assert.equal(g.inv.ration,2);
    assert.equal(g.coreOverhaul.pocket.war_gear,1);
    assert.equal(g.coreOverhaul.pocket.ration,2);
    assert.equal(card().actions.length,1);
    assert.ok(!Front.encamp(g,id,2,today).ok);
    assert.match(card().labels,/首批援兵延后 20 息/);
  } finally {
    if(original===undefined) delete globalThis.document;
    else globalThis.document=original;
  }
  const h=load(g);
  h.day+=3;
  const p=Front.report(h,id);
  assert.deepEqual(p,{lost:2,broken:[k],next:today+5,until:today+3,seq:2});
  const camp=enter(h,id);
  assert.equal(camp.tiles[7][27].building.spawnCd,w.tiles[7][27].building.spawnCd+20);
  assert.equal(camp.tiles[22][27].building.spawnCd,w.tiles[22][27].building.spawnCd+20);
  const sprites=[];
  Front.draw(h,camp,(key,x,y,a)=>{
    sprites.push(key);
    assert.ok(Number.isFinite(x+y+a) && a>0 && a<=1);
  });
  for (const k of ['quarter_tent','quarter_cart','pennant','town_ruin']) assert.ok(sprites.includes(k));
  assert.ok(!Front.encamp(h,id,p.seq,h.day).ok);
  h.exitSiege(false);
  h.day++;
  const plain=enter(h,id);
  assert.ok(!plain.operation.front.camp);
  assert.equal(plain.tiles[7][27].building.spawnCd,w.tiles[7][27].building.spawnCd);
  assert.ok(!tile(plain,k).building);
  h.exitSiege(false);
  h.day++;
  assert.equal(Front.report(h,id),null);
  console.log('[PASS] 星图实付、在建或损毁军械库拒单、缺料不扣、双击、围营实景及两座兵营援兵延后');
}
{
  const g=fixture(),w=enter(g,'cybertianting'),p=g.player;
  const start=realm=>Object.assign(p,{realm,x:center(15),y:center(7),swordFlight:false});
  const step=(dx,dy,fly=false)=>Entities.moveEntity(w,p,dx,dy,fly,false,true,p.swordFlight);
  start(5);
  assert.ok(g.toggleSwordFlight().active);
  step(32,0);
  assert.ok(p.x<center(16));
  start(5);
  step(32,0,true);
  assert.ok(p.x<center(16));
  start(6);
  p.qi=0;
  step(32,0);
  assert.ok(p.x<center(16));
  start(6);
  assert.ok(g.toggleSwordFlight().active);
  for(let i=0;i<16;i++) step(16,0);
  assert.equal(p.x,center(23));
  assert.equal(w.operation.bits,0);
  Campaign.tickCampaign(g,.1);
  assert.equal(w.operation.bits,1);
  assert.equal(w.operation.timer,12);
  assert.equal(Entities.tryCaptureSiege(g),null);
  for(let i=0;i<4;i++) step(16,0);
  for(let i=0;i<6;i++) step(0,16);
  assert.equal(w.tiles[10][25].ground,'void_space');
  assert.equal(p.x,center(25));assert.equal(p.y,center(10));
  assert.equal(g.toggleSwordFlight().active,false);
  const x=Math.floor(p.x/TILE_SIZE),y=Math.floor(p.y/TILE_SIZE);
  assert.ok(!World.isTileBlocked(w,x,y));
  assert.notEqual(w.tiles[y][x].ground,'void_space');
  assert.equal(w.operation.bits,1);
  console.log('[PASS] 南天门普通飞骑与元婴须走星桥，化神零息渡虚、主动落地、安全甲板、三台仍须按序');
}

{
  const id='xuantian',g=fixture(),h=fixture();
  for (const [game,name] of [[g,'a'],[h,'b']]) {
    game.isHost=name==='a';
    game.multiplayer={connected:true,isHost:game.isHost,hostId:'a',playerId:name,
      remotePlayers:[],remotePlayersById:{},send:noop};
    game._coopSaveIsolated=true;
  }
  const ch=getSyncChannel('siege_campaign');
  const sync=()=>ch.hydrateGuest(h,copy(ch.serializeHost(g)));
  const {k}=fight(g,id,2);
  sync();
  const p=copy(Front.report(g,id));
  assert.deepEqual(Front.report(h,id),p);
  pack(g);
  const args={id,seq:p.seq,day:g.day};
  const cmdId='siege:encamp';
  const cmd=getNetCommand(cmdId);
  assert.equal(cmd.allowGuest,false);
  assert.equal(cmd.executeHost(g,args,{isRemoteGuest:true,actorId:'b'}).reason,'host_only');
  assert.equal(Net.handleIncomingRpcReq(g,{playerId:'b',payload:{reqId:'front1',cmdId,args}}).reason,'host_only');
  assert.ok(!Front.encamp(h,id,p.seq,h.day).ok);
  assert.deepEqual(Front.report(g,id),p);
  assert.equal(g.inv.war_gear,1);
  assert.ok(Front.encamp(g,id,p.seq,g.day).ok);
  const w=enter(g,id);
  const [x,y]=w.operation.gates[1];
  smash(g,w.tiles[y][x]);
  casualty(g,1);
  const payload=Net.buildEnemySyncPayload(g,{layers:['siege']});
  sync();
  const prior=copy(Front.report(h,id));
  const field=enter(h,id);
  Net.applyGuestEnemySync(h,payload);
  sync();
  assert.deepEqual(Front.report(g,id),Front.report(h,id));
  assert.ok(field.operation.front.camp);
  assert.ok(!tile(field,k).building);
  assert.ok(!field.tiles[y][x].building);
  assert.equal(field.operation.front.carried,1);
  assert.equal(Front.withdraw(h,field),'');
  assert.equal(regular(g).length,regular(h).length);
  h.multiplayer.isHost=h.isHost=true;
  h.multiplayer.hostId='b';
  Net.onHostMigrated(h,{wasHost:false,isNowHost:true,prevHostId:'a'});
  assert.ok(h._coopSaveIsolated);
  assert.equal(field.operation.front.roster.length,regular(g).length);
  assert.deepEqual(Front.report(h,id),prior,'在场接任不可先记一份撤退损失');
  casualty(h,1);
  h.exitSiege(false);
  const after=Front.report(h,id);
  assert.equal(after.lost,4);
  assert.deepEqual(after.broken,[y*44+x,k]);
  assert.equal(after.until,p.next+1);
  assert.equal(Front.report(g,id).lost,2);
  console.log('[PASS] 房客无法出资和结算，战中迁主保留防线、战损名册及围营，前后阵亡各记一次');
}

{
  const ch=getSyncChannel('siege_campaign');
  const join=(game,name)=>{
    game.isHost=name==='a';
    game.multiplayer={connected:true,isHost:game.isHost,hostId:'a',playerId:name,
      remotePlayers:[],remotePlayersById:{},send:noop};
    game._coopSaveIsolated=true;
  };
  const promote=game=>{
    game.multiplayer.isHost=game.isHost=true;
    game.multiplayer.hostId=game.multiplayer.playerId;
    Net.onHostMigrated(game,{wasHost:false,isNowHost:true,prevHostId:'a'});
    assert.ok(game._coopSaveIsolated);
    assert.equal(game._campaignMirror,null);
  };
  for (const id of Object.keys(Campaign.CITIES)) {
    const g=fixture(),h=fixture(),joined=fixture();
    join(g,'a');join(h,'b');join(joined,'c');
    const w=enter(g,id),n=regular(g).length;
    if (id!=='cybertianting') use(g,0);
    const [x,y]=w.operation.gates.find(([a,b])=>w.tiles[b][a].building?.hostile);
    smash(g,w.tiles[y][x]);
    casualty(g,2);
    const snap=copy(ch.serializeHost(g)),expected={lost:2,broken:[44*y+x],next:g.day+2,until:0,seq:1};
    assert.deepEqual(snap.battle.front.withdrawal,expected);
    assert.equal(Front.report(g,id),null);
    ch.hydrateGuest(h,copy(snap));
    ch.hydrateGuest(joined,copy(snap));
    enter(joined,id);
    Front.promote(h);
    assert.equal(Front.report(h,id),null,'普通房客不能自行接手退兵');
    const before=copy([h.inv,h.lootDrops,h.stats]);
    promote(h);
    assert.equal(h.activeLayer,'surface');
    assert.deepEqual(Front.report(h,id),expected);
    assert.deepEqual(copy([h.inv,h.lootDrops,h.stats]),before);
    assert.equal(Campaign.province(h,id),null);
    ch.onHostMigrate(h,true);
    assert.deepEqual(Front.report(h,id),expected);
    // 同一房间仍在战区的其余房客随新主收兵，不再按自己的战场叠加损失。
    ch.hydrateGuest(joined,copy(ch.serializeHost(h)));
    assert.equal(joined.activeLayer,'surface');
    assert.deepEqual(Front.report(joined,id),expected);
    assert.equal(joined.lootDrops.length,0);
    const renewed=enter(h,id);
    assert.equal(regular(h).length,n-2);
    assert.equal(renewed.tiles[y][x].building,null);
    h.exitSiege(false);
    assert.deepEqual(Front.report(h,id),expected);
  }
  const g=fixture(),h=fixture(),id='mojia';
  join(g,'a');join(h,'b');
  fight(g,id);
  const p=copy(Front.report(g,id));
  enter(g,id);
  casualty(g,1);
  const snap=copy(ch.serializeHost(g));
  delete snap.battle.front.withdrawal;
  ch.hydrateGuest(h,snap);
  promote(h);
  assert.deepEqual(Front.report(h,id),p,'旧版本战报缺少撤退投影时保留此前战损');
  console.log('[PASS] 六城地表接任按快照收兵，场内其他房客不重算，自动开门不混入，缺旧字段仍保留先前战损');
}
