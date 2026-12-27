import assert from 'node:assert/strict';
import { LingShuGame } from '../js/game.js';
import { INITIAL_SETTLEMENTS, ITEMS, TILE_SIZE } from '../js/config.js';
import * as Campaign from '../js/siegeCampaign.js';
import * as Watch from '../js/cityWatch.js';
import * as Industry from '../js/cityIndustry.js';
import * as Town from '../js/cityStewardship.js';
import * as Scene from '../js/cityScene.js';
import * as Aid from '../js/cityRelief.js';
import * as Net from '../js/netAuthority.js';
import { getSyncChannel, getNetCommand } from '../js/coreRegistry.js';
import { ensureCoreOverhaulState, storedUnits, storageRoom, reconcilePocketAndStorage } from '../js/coreOverhaul.js';
import { serializeExtensions, hydrateExtensions } from '../js/saveMigrator.js';
import { isTileBlocked } from '../js/world.js';
import { registerSiegeArt } from '../js/siegeArt.js';
import { installHeadlessCanvasShim } from '../tools/pixel_workbench.mjs';
import { consumeLedgerStock, recordProduction } from '../js/farmEconomy.js';
import { reliefView, settleRelief } from '../js/grainRelief.js';

const noop=()=>{};
const {SoftCanvas}=installHeadlessCanvasShim();
const bank={props:{},items:{}};
registerSiegeArt(bank);
const ctx=new SoftCanvas(44*TILE_SIZE,30*TILE_SIZE).getContext('2d');
const move=(p,[x,y])=>Object.assign(p,{x:(x+.5)*TILE_SIZE,y:(y+.5)*TILE_SIZE});
const st=(g,id)=>g.settlements.find(s=>s.id===id);
const copy=x=>JSON.parse(JSON.stringify(x));
const size=(g,item)=>g.lootDrops.filter(drop=>drop.itemId===item&&!drop.visualOnly).reduce((n,d)=>n+d.qty,0);
const row=(g,id)=>Campaign.province(g,id);
const press=(g,id,i,what,road=false)=>Campaign.counter(g,id,i,row(g,id).office.seq,g.day,what,road);
function make(id,level=2) {
  const g=Object.create(LingShuGame.prototype);
  Object.assign(g,{running:true,activeLayer:'surface',controlMode:'rpg',day:11,era:2,timeOfDay:10,stats:{},inv:{},
    lootDrops:[],squadOrder:'hold',camera:{},player:{x:144,y:144,hp:420,maxHp:420,realm:1},
    enemies:{surface:[],siege:[]},beasts:[],disciples:[],unlockedTechs:[],activePolicies:[],
    particles:[],projectiles:[],telegraphs:[],worlds:{surface:{spawnX:4,spawnY:4}},
    settlements:structuredClone(INITIAL_SETTLEMENTS),audio:{play:noop},sprites:bank,
    _cancelTransientActions:noop,clearBuildSelection:noop,_syncSquadOrderUi:noop,setSquadOrder:noop,
    _prepareSiegeArmy:()=>[],spawnParticles:noop,spawnFloat:noop,addScreenShake:noop,syncBackpack:noop,
    addLog:noop,toast:noop,_renderSiegeVictoryBanner:noop});
  Net.initNetAuthority(g);
  ensureCoreOverhaulState(g);
  const place=st(g,id);
  Object.assign(place,{faction:'player',outpostMode:'tribute_branch',capturedDay:6});
  const r=row(g,id);
  r.base=INITIAL_SETTLEMENTS.find(s=>s.id===id).tax;
  r.level=level;
  r.route={qingyun:7,xuantian:2,mojia:15,chiyan:3,baigu:3,cybertianting:7}[id];
  Object.assign(r.office,{active:1,built:3,helped:3,cleared:true,lastHelp:g.day-3});
  place.tax=Town.dailyTax(r);
  return g;
}
function enter(g,id) {
  assert.ok(g.startSiege(st(g,id),0));
  assert.equal(g.worlds.siege.victoryClaimed,true);
  return g.worlds.siege;
}
function walk(g,kind,index=0) {
  const w=g.worlds.siege;
  const target=Campaign.waypoints(g).find(m=>m[3]===kind && m[4]===index);
  assert.ok(target,kind+'/'+index+' in '+w.operation.id);
  const [x,y]=target;
  assert.ok(Watch.way(w,Town.MEETING,[x,y]));
  move(g.player,[x,y]);
  const hint=Campaign.tracking(g);
  assert.deepEqual([hint.kind,hint.index,hint.interact],[kind,index,true]);
  assert.ok(Campaign.interact(g,hint));
  if (kind!=='coop') assert.equal(Campaign.interact(g,hint),false,'replaying a route input');
}
function build(g,id,i) {
  const w=g.worlds.siege, r=row(g,id),o=r.office;
  const site=Aid.COOPS[id].stalls[i];
  assert(Town.due(r,g.day));
  assert.equal(Town.currentRequest(id,r).kind,'coop');
  assert.ok(ITEMS[site.item]);
  assert.ok(r.level);
  walk(g,'help');
  assert.equal(o.steps,0);
  const road=Scene.counterRoad(w,i);
  assert.ok(road.length>=5,id+' route '+i);
  assert.deepEqual(road[0],site.from);
  assert.deepEqual(road.at(-1),site.to);
  for (const [x,y] of road) assert.ok(!isTileBlocked(w,x,y));
  for (let k=1;k<road.length;k++) assert.equal(Math.hypot(road[k][0]-road[k-1][0],road[k][1]-road[k-1][1]),1);
  assert.ok(!Campaign.sendGoods(g,id,o.seq).ok,'empty supply cannot skip opening a shop');
  const earlier=copy(o);
  assert.equal(Town.advance(w,r,g.day,'task',i+2,o.seq),null);
  assert.deepEqual(o,earlier);
  walk(g,'task',i);
  assert.equal(o.steps,i+1);
  assert.equal(Town.advance(w,r,g.day,'task',1-i,o.seq),null);
  walk(g,'task',i+2);
  assert.ok(Aid.open(r,i));
  assert.equal(o.started,false);
  assert.equal(w.cityTarget.kind,'coop');
  assert.equal(w.cityTarget.index,i);
  assert.equal(Town.due(r,g.day),false);
}
function morning(g,id) {
  const tax=st(g,id).tax;
  g.day++;
  assert.equal(Campaign.collectTribute(g).tax,tax);
  const state=copy([g.inv,row(g,id)]);
  assert.equal(Campaign.collectTribute(g).tax,0);
  assert.deepEqual(copy([g.inv,row(g,id)]),state);
  return tax;
}
function visible(g,id,hour) {
  const keys=[];
  g.timeOfDay=hour;
  Scene.drawStreets(ctx,g,g.worlds.siege,bank,1.3,row(g,id),(key,x,y,a=1)=>{
    assert.ok(bank.props['siege_'+key],key);
    assert.ok(Number.isFinite(x+y+a) && a>0 && a<=1);
    keys.push(key);
  });
  return keys;
}
for (const [id,def] of Object.entries(Aid.COOPS)) for(const i of [0,1]) {
  const g=make(id), r=row(g,id), o=r.office, normal=st(g,id).tax;
  const site=def.stalls[i], part=Aid.levy(r), [alt]=def.stalls.slice(1-i);
  g.inv[site.item]=1;
  g.coreOverhaul.pocket[site.item]=1;
  enter(g,id);
  build(g,id,i);
  const p=o.coop;
  assert.equal(p.focus,i+1);
  assert.equal(st(g,id).tax,normal-part);
  const prefix='coop_'+id+(i?'_south_':'_north_');
  const frames=[0,1,2,3].map(f=>bank.props['siege_'+prefix+f]);
  assert.ok(frames.every(img=>img && !img._emissiveCanvas && img.drawW===56 && img.drawH===56));
  assert.ok(new Set(frames.map(frame=>frame.toDataURL())).size>=3);
  assert.ok(visible(g,id,10).includes(prefix+'1'));
  assert.ok(visible(g,id,23).includes('town_lamp'));
  assert.ok(visible(g,id,23).includes(prefix+'0'));
  g.a11y={lowFx:true};
  assert.ok(visible(g,id,10).includes(prefix+'0'));
  delete g.a11y;
  const ticket=o.seq;
  assert.ok(press(g,id,i,'pause').ok);
  assert.ok(!Campaign.counter(g,id,i,ticket,g.day,'start').ok);
  assert.equal(st(g,id).tax,normal);
  assert.ok(press(g,id,i,'start').ok);
  assert.ok(!press(g,id,i,'claim').ok);
  assert.equal(morning(g,id),normal-part);
  assert.equal(p.work[i],1);
  assert.equal(storedUnits(g,site.item),0);
  assert.ok(press(g,id,i,'pause').ok);
  assert.equal(morning(g,id),normal);
  assert.equal(p.work[i],1);
  assert.ok(press(g,id,i,'start').ok);
  for (let j=0;j<2;j++) assert.equal(morning(g,id),normal-part);
  assert.equal(p.work[i],0);
  assert.equal(p.sent[i],1);
  assert.equal(storedUnits(g,site.item),site.count);
  assert.equal(g.coreOverhaul.pocket[site.item],1);
  const lot=g.farmEconomy.ledger.find(l=>l.itemId===site.item && l.source==='market');
  assert.equal(lot.quantity,site.count);
  for (let j=0;j<3;j++) assert.equal(morning(g,id),normal-part);
  assert.ok(Aid.ready(r,i));
  assert.equal(morning(g,id),normal);
  assert.equal(storedUnits(g,site.item),site.count,'sealed stock must wait for demand');
  build(g,id,1-i);
  assert.equal(o.coop.focus,i+1,'second opening keeps the current shift');
  assert.ok(press(g,id,1-i,'start').ok);
  assert.equal(morning(g,id),normal-part);
  assert.equal(o.coop.work[1-i],1);
  assert.ok(Aid.ready(r,i));
  assert.equal(Town.due(r,g.day+500),false);
  assert.equal(Campaign.waypoints(g).filter(w=>w[3]==='coop').length,2);
  assert.ok(!press(g,id,i,'claim').ok,'must visit the correct counter');
  walk(g,'coop',i);
  assert.ok(press(g,id,i,'claim').ok);
  assert.equal(size(g,site.item),site.count);
  assert.ok(!press(g,id,i,'claim').ok);
  assert.equal(o.coop.sent[i],2);
  assert.equal(o.coop.work[i],0);
  assert.equal(o.coop.work[1-i],1);
  assert.equal(g.inv[alt.item],undefined);
  console.log('[PASS] '+site.name+' · 实地往返、三次扣税、按需送仓、满箱停筹、换班保留、柜台取箱');
}

function restore(g,id,snapshot=serializeExtensions(g).siege_campaign) {
  const h=make(id);
  h.day=g.day;
  const result=hydrateExtensions(h,{siege_campaign:copy(snapshot)});
  assert.ok(result.ok && result.hydrated.includes('siege_campaign'));
  return h;
}

{
  const id='qingyun',g=make(id),r=row(g,id),base=st(g,id).tax;
  enter(g,id);
  build(g,id,0);
  g.exitSiege(false);
  assert.ok(recordProduction(g,{itemId:'stone',quantity:storageRoom(g)-1,source:'market'}).ok);
  reconcilePocketAndStorage(g);
  for (let j=0;j<3;j++) assert.equal(morning(g,id),base-Aid.levy(r));
  assert.equal(storageRoom(g),0);
  assert.ok(Aid.ready(r,0));
  assert.equal(storedUnits(g,'ration'),0);
  assert.ok(!press(g,id,0,'claim',true).ok);
  assert.ok(!press(g,id,0,'claim').ok);
  assert.ok(consumeLedgerStock(g,'stone',2).ok);
  assert.equal(storageRoom(g),2);
  assert.equal(morning(g,id),base);
  assert.ok(Aid.ready(r,0));
  assert.equal(storedUnits(g,'ration'),0);
  assert.equal(r.office.coop.sent[0],0);
  const h=restore(g,id);
  assert.ok(Aid.ready(row(h,id),0));
  assert.equal(Campaign.collectTribute(h).tax,0);
  assert.ok(consumeLedgerStock(g,'stone',33).ok);
  assert.equal(morning(g,id),base);
  assert.equal(storedUnits(g,'ration'),3);
  assert.equal(r.office.coop.sent[0],1);
  assert.equal(morning(g,id),base-Aid.levy(r));
  assert.equal(r.office.coop.work[0],1);
  console.log('[PASS] 仓满不拆箱、两格放不下三罐、封箱读档、腾出整箱空间才送抵');
}

{
  const id='mojia',g=make(id,1), r=row(g,id), base=st(g,id).tax;
  enter(g,id);
  build(g,id,1);
  morning(g,id);
  Industry.start(r,1,g.day);
  st(g,id).tax=Town.dailyTax(r);
  for (let j=0;j<3;j++) {
    assert.equal(Aid.fee(r),0);
    assert.equal(morning(g,id),Math.floor(base/2));
    assert.equal(r.office.coop.work[1],1);
  }
  assert.ok(Industry.ready(r));
  assert.equal(morning(g,id),base-Aid.levy(r));
  assert.equal(morning(g,id),base-Aid.levy(r));
  assert.ok(Aid.ready(r,1));
  assert.ok(visible(g,id,10).includes('coffer'));
  assert.equal(storedUnits(g,'veh_engine'),0);
  g.exitSiege(false);
  assert.equal(morning(g,id),base);
  assert.ok(!press(g,id,1,'pause',true).ok);
  assert.ok(!press(g,id,1,'claim',true).ok);
  enter(g,id);
  walk(g,'coop',1);
  assert.ok(press(g,id,1,'claim').ok);
  assert.equal(size(g,'veh_engine'),1);
  assert.equal(storedUnits(g,'veh_engine'),0);
  console.log('[PASS] 赶制大工单暂停小社留税，未通商路只可回城领箱');
}

{
  const id='qingyun',g=make(id);
  const raw=serializeExtensions(g).siege_campaign;
  const old=raw.data[id].office;
  delete old.coop;
  delete old.legacy;
  Object.assign(old,{started:true,steps:1});
  const h=restore(restore(g,id,raw),id);
  const r=row(h,id);
  assert.ok(r.office.legacy);
  assert.equal(Town.currentRequest(id,r).kind,'relay');
  assert.equal(r.office.steps,1);
  enter(h,id);
  walk(h,'task',1);
  assert.ok(!r.office.legacy);
  assert.equal(r.office.helped,4);
  assert.ok(!Town.due(r,h.day));
  h.day+=3;
  walk(h,'help');
  walk(h,'task',1);
  const j=restore(h,id);
  enter(j,id);
  assert.equal(row(j,id).office.steps,2);
  walk(j,'task',3);
  morning(j,id);
  const k=restore(j,id);
  const p=row(k,id).office.coop;
  assert.deepEqual(p,{built:2,focus:2,work:[0,1],sent:[0,0]});
  assert.equal(Campaign.collectTribute(k).tax,0);
  morning(k,id);
  assert.equal(p.work[1],2);
  morning(k,id);
  assert.equal(storedUnits(k,'seed_cyberwheat'),2);
  const reset=Town.normalizeOffice(id,{...row(k,id).office,started:true},0);
  assert.deepEqual(reset.coop,{built:0,focus:0,work:[0,0],sent:[0,0]});
  assert.equal(reset.started,false);
  console.log('[PASS] 旧档任务可跨两次读档收尾，取料和筹备进度不丢，废墟不产货');
}

{
  const id='qingyun',g=make(id),o=row(g,id).office;
  g.disciples=Array.from({length:3},(_,i)=>({hp:50,hunger:30,lifeId:'help'+i}));
  assert.equal(reliefView(g).quote.rice,3);
  assert.ok(Campaign.assign(g,id,1,o.seq,g.day,true).ok);
  assert.equal(reliefView(g).quote.rice,4);
  g.day++;
  assert.ok(Campaign.assign(g,id,0,o.seq,g.day,true).ok);
  assert.ok(settleRelief(g,'borrow').ok);
  assert.equal(storedUnits(g,'ration'),3);
  assert.equal(reliefView(g).quote.rice,3);
  g.day++;
  assert.ok(Campaign.assign(g,id,1,o.seq,g.day,true).ok);
  assert.equal(reliefView(g).quote.rice,3);
  console.log('[PASS] 青云米市开闭实际改变新赊粮运费，旧欠条按原价');
}

{
  const id='mojia',g=make(id,1),guest=make(id),r=row(g,id);
  for(const [actor,name] of [[g,'a'],[guest,'b']]) {
    actor.isHost=name==='a';
    actor.multiplayer={connected:true,isHost:actor.isHost,playerId:name,hostId:'a',remotePlayersById:{},remotePlayers:[]};
    actor._coopSaveIsolated=true;
  }
  const ch=getSyncChannel('siege_campaign');
  const sync=()=>{
    guest.day=g.day;
    ch.hydrateGuest(guest,copy(ch.serializeHost(g)));
  };
  enter(g,id);
  const guard=g.multiplayer.remotePlayersById.b={layer:'siege',hp:80};
  move(guard,Town.MEETING);
  const ctx={isRemoteGuest:true,actorId:'b'};
  const params={id,run:g.siegeBattleId,kind:'help',index:0,seq:r.office.seq};
  assert.equal(getNetCommand('siege:field').executeHost(g,params,ctx).reason,'host_only');
  build(g,id,0);
  for (let j=0;j<3;j++) morning(g,id);
  sync();
  enter(guest,id);
  const guestRow=row(guest,id);
  assert.ok(Aid.ready(guestRow,0));
  const command=getNetCommand('siege:counter');
  const args={id,run:g.siegeBattleId,index:0,seq:r.office.seq,day:g.day,action:'claim',road:false};
  const before=copy(r.office);
  move(guard,Aid.COOPS[id].stalls[0].to);
  assert.equal(command.allowGuest,false);
  assert.equal(command.executeHost(g,args,ctx).reason,'host_only');
  assert.equal(Net.handleIncomingRpcReq(g,{playerId:'b',payload:{reqId:'c1',cmdId:'siege:counter',args}}).reason,'host_only');
  assert.ok(!command.executeHost(g,{...args,day:g.day-1},{}).ok);
  assert.ok(!command.executeHost(g,{...args,run:'other'},{}).ok);
  assert.ok(!command.executeHost(g,{...args,index:2},{}).ok);
  assert.ok(!command.executeHost(g,{...args,action:'skip'},{}).ok);
  assert.ok(!press(guest,id,0,'claim').ok);
  assert.ok(!Aid.arrange(guest,id,guestRow,0,'claim'));
  assert.equal(Aid.morning(guest,id,guestRow),false);
  assert.deepEqual(r.office,before);
  assert.deepEqual(guestRow.office,before);
  assert.equal(g.lootDrops.length+guest.lootDrops.length,0);
  guest.multiplayer.isHost=guest.isHost=true;
  guest.multiplayer.hostId='b';
  Net.onHostMigrated(guest,{wasHost:false,isNowHost:true,prevHostId:'a'});
  assert.ok(guest._coopSaveIsolated);
  assert.equal(Campaign.collectTribute(guest).tax,0);
  walk(guest,'coop');
  assert.ok(press(guest,id,0,'claim').ok);
  assert.ok(!press(guest,id,0,'claim').ok);
  assert.equal(size(guest,'mechanism_gear'),4);
  assert.equal(size(g,'mechanism_gear'),0);
  assert.equal(r.office.coop.sent[0],0);
  assert.equal(row(guest,id).office.coop.sent[0],1);
  console.log('[PASS] 房客禁开社禁取箱，跨日、过期战局、伪造开关均拒绝，换主后只能取一次');
}

{
  const id='qingyun',g=make(id),r=row(g,id),o=r.office,w=enter(g,id);
  const original=globalThis.document;
  const nodes=(root,cls)=>[root,...root.children.flatMap(x=>nodes(x))].filter(
    x=>!cls || x.className?.split(' ').includes(cls));
  try {
    globalThis.document={getElementById:()=>null,createElement:tag=>tag==='canvas' ? new SoftCanvas(128,128) : ({tag,style:{},children:[],appendChild(el){this.children.push(el);}})};
    const show=cls=>{
      const root=document.createElement('div');
      Scene.addTownPanel(g,w,r,root);
      return nodes(root,cls)[0];
    };
    const choose=()=>{
      const info=document.createElement('div'),actions=document.createElement('div');
      const makeButton=(textContent,className,onclick,opts)=>({textContent,className,onclick,...opts});
      Scene.addTownCard(g,st(g,id),r,info,actions,makeButton,noop);
      assert.ok(nodes(info).some(n=>n.textContent?.includes('赊粮免运费')));
      return actions.children;
    };
    walk(g,'help');
    walk(g,'task',0);
    assert.ok(!press(g,id,1,'retake',true).ok);
    const alt=show('city-coop-1');
    assert.ok(alt.title.includes('退回'));
    alt.onclick();alt.onclick();
    assert.equal(o.steps,0);
    assert.deepEqual(w.cityTarget,{kind:'task',index:1});
    walk(g,'task',1);
    walk(g,'task',3);
    const armed=show('city-counter-pause');
    assert.ok(!armed.disabled);
    armed.onclick();armed.onclick();
    assert.equal(o.coop.focus,0);
    assert.ok(!press(g,id,0,'retake').ok);
    const stamp=Scene.panelStamp(g,w,r);
    move(g.player,Town.MEETING);
    assert.notEqual(stamp,Scene.panelStamp(g,w,r));
    assert.ok(show('city-counter-start').disabled);
    assert.ok(!press(g,id,1,'start').ok);
    walk(g,'coop',1);
    show('city-counter-start').onclick();
    assert.equal(o.coop.focus,2);
    for (let j=0;j<6;j++) morning(g,id);
    const claim=show('city-counter-claim');
    claim.onclick();claim.onclick();
    assert.equal(size(g,'seed_cyberwheat'),2);
    build(g,id,0);
    g.exitSiege(false);
    const pause=choose().find(b=>b.textContent==='互助停筹');
    pause.onclick();pause.onclick();
    assert.equal(o.coop.focus,0);
    const choices=choose();
    const [first,second]=Aid.COOPS[id].stalls.map(s=>choices.find(b=>b.textContent==='调至'+s.name));
    second.onclick();
    first.onclick();
    assert.equal(o.coop.focus,2);
    choose().find(b=>b.textContent===first.textContent).onclick();
    assert.equal(o.coop.focus,1);
    assert.ok(!press(g,id,1,'claim',true).ok);
  } finally {
    if(original===undefined) delete globalThis.document;
    else globalThis.document=original;
  }
  console.log('[PASS] 取料改线、近身按钮、双击防重、城外调班、停筹后两社均可选');
}
