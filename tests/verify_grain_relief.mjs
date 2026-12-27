import assert from 'node:assert/strict';
import * as Net from '../js/netAuthority.js';
import * as Registry from '../js/coreRegistry.js';
import * as Save from '../js/saveMigrator.js';
import * as Map from '../js/world.js';
import * as Core from '../js/coreOverhaul.js';
import * as Entities from '../js/entities.js';
import * as Kitchen from '../js/kitchen.js';
import { ensureDiscipleProfile } from '../js/colonySim.js';
import { stepColonyNeedsAndMood as needs } from '../js/colonyZones.js';
import { foodWeak, stepFoodStress, reliefView, settleRelief } from '../js/grainRelief.js';
import { recordProduction, ensureEconomyState } from '../js/farmEconomy.js';
import { renderKitchen } from '../js/kitchenPanel.js';
import { ITEMS, TILE_SIZE } from '../js/config.js';

const pos=n=>(n+.5)*TILE_SIZE;
const copy=x=>JSON.parse(JSON.stringify(x));
const stock=g=>copy([g.inv,g.coreOverhaul.pocket,g.coreOverhaul.stored,g.farmEconomy.ledger]);
const loan=g=>settleRelief(g,'borrow');
const cmd=Registry.getNetCommand('kitchen:relief');
const channel=Registry.getSyncChannel('grain_relief');
const warn=g=>g.messages.filter(msg=>msg.includes('门人 · 伙房'));
function camp(n=3,inv={},pocket={},hunger=0) {
  const surface=Map.createSurfaceWorld(12761,{wildernessStart:false});
  const x=pos(surface.spawnX),y=pos(surface.spawnY);
  const disciples=Array.from({length:n},(_,i)=>{
    const d=ensureDiscipleProfile(Entities.createDisciple(x,y,'worker','青禾'+i),i);
    d.schedule.fill('anything');
    d.traits=[];
    d.trait={};
    d.hunger=hunger;
    d.needs={hunger,rest:92,recreation:80,comfort:80};
    d.hp=d.maxHp=100;
    d.lifeId='relief_'+i;
    d.mood=70;
    return d;
  });
  const g={
    day:2,year:1,seasonIdx:0,timeOfDay:10,elapsed:0,simElapsed:0,running:true,activeLayer:'surface',tutorialDone:true,
    worlds:{surface},enemies:{surface:[]},disciples,settlements:[],quests:[],completedQuests:[],beasts:[],lootDrops:[],
    inv:{...inv},ITEMS,projectiles:[],effects:[],telegraphs:[],squadOrder:'follow',activePolicies:[],starterCrates:[],
    stats:{kills:0},ownedEquip:['wood_sword'],weather:{},power:{},unlockedTechs:[],factions:[],merchants:[],
    player:{x,y,realm:0,cult:0,qi:100,maxQi:100,hp:100,maxHp:100,hunger:100,sanity:100,weapon:'wood_sword'},
    getCurrentWorld(){return this.worlds[this.activeLayer];},getCurrentEnemies(){return this.enemies[this.activeLayer];},
    hasTech(){return true;},hasPolicy(){return false;},isUnlocked(){return true;},addItem(id,n){this.inv[id]=(this.inv[id]||0)+n;},
    audio:{play(){}},ui:{updateHud(){}},toast(text){this.messages.push(text);},messages:[],spawnFloat(){},spawnParticles(){},
    addLog(){},addScreenShake(){},syncBackpack(){},triggerPlayerAction(){},
  };
  Net.initNetAuthority(g);
  Core.ensureCoreOverhaulState(g).pocket={...pocket};
  Core.reconcilePocketAndStorage(g);
  ensureEconomyState(g);
  return g;
}
function add(g,itemId,quantity) {
  assert.ok(recordProduction(g,{itemId,quantity,source:'market'}).ok);
  Core.reconcilePocketAndStorage(g);
}
function balanced(g) {
  for (const id of ['ration','rice','wood']) {
    const total=g.farmEconomy.ledger.filter(l=>l.itemId===id).reduce((n,r)=>n+r.quantity,0);
    assert.equal(total,g.inv[id]||0,id+' lots');
    assert.equal(total,(g.coreOverhaul.stored[id]||0)+(g.coreOverhaul.pocket[id]||0),id+' wallet');
  }
}

{
  const g=camp(2,{}, {},56),[a,b]=g.disciples;
  needs(g,1);
  assert.equal(warn(g).length,0);
  needs(g,5);
  assert.equal(warn(g).length,1);
  assert.match(warn(g)[0],/赊罐头/);
  assert.ok(a.hunger>28,'warning precedes missing the first meal');
  for (const d of [a,b]) d.needs.hunger=d.hunger=0;
  needs(g,47);
  assert.equal(foodWeak(g,a),false);
  needs(g,1);
  assert.ok(foodWeak(g,a));
  assert.equal(warn(g).length,2);
  needs(g,48);
  assert.equal(a.hp,100);
  b.hp=38;
  needs(g,48);
  assert.equal(a.hp,82.5);
  assert.equal(b.hp,38);
  for (let i=0;i<7;i++) {g.day++; needs(g,96);}
  assert.equal(warn(g).length,2);
  assert.equal(a.hp,65);
  assert.equal(b.hp,38);
  assert.ok(loan(g).ok);
  needs(g,1);
  assert.equal(a.hunger,ITEMS.ration.hunger);
  assert.equal(b.hunger,ITEMS.ration.hunger);
  assert.ok(foodWeak(g,a));
  needs(g,11);
  assert.equal(foodWeak(g,a),false);
  assert.equal(g.grainRelief.stress[a.lifeId],undefined);
  assert.equal(g.inv.ration||0,0);
  balanced(g);
  add(g,'ration',4);
  needs(g,5);
  assert.equal(g.grainRelief.alert,0);
}
console.log('[PASS] 缺粮前预警、每轮两次、半日后虚弱、满日后伤血、重伤不抬血与全员复工');

{
  const g=camp(3,{rice:10,ration:2,wood:21},{rice:2,ration:2,wood:2});
  Kitchen.kitchenPlan(g,'reserve',8);
  const initial=reliefView(g), pocket=copy(g.coreOverhaul.pocket);
  assert.equal(initial.quote.n,3);
  assert.equal(initial.quote.rice,4);
  assert.equal(initial.woodDue,20);
  const result=loan(g);
  assert.equal(result.qty,3);
  assert.deepEqual(g.coreOverhaul.pocket,pocket);
  assert.equal(g.inv.ration,5);
  assert.equal(g.coreOverhaul.stored.ration,3);
  assert.equal(g.farmEconomy.ledger.at(-1).source,'market');
  const before=stock(g);
  const note=reliefView(g);
  assert.equal(settleRelief(g,'borrow',initial).reason,'stale');
  assert.equal(loan(g).reason,'unpaid');
  for (const id of ['wood','rice']) assert.equal(settleRelief(g,id).reason,'insufficient_stock');
  assert.deepEqual(before,stock(g));
  needs(g,.1);
  assert.equal(g.inv.ration,2);
  assert.equal(g.coreOverhaul.stored.ration,undefined);
  add(g,'wood',1);
  assert.equal(settleRelief(g,'wood').qty,20);
  assert.equal(g.coreOverhaul.stored.wood,undefined);
  assert.equal(g.inv.wood,2);
  assert.equal(settleRelief(g,'wood',note).reason,'stale');
  assert.equal(loan(g).reason,'cooldown');
  g.day+=3;
  assert.ok(loan(g).ok);
  add(g,'rice',4);
  assert.equal(settleRelief(g,'rice').qty,4);
  assert.equal(Core.storedUnits(g,'rice'),8);
  assert.deepEqual(g.coreOverhaul.pocket,pocket);
  balanced(g);
}
console.log('[PASS] 赊粮实物与市场批次、保留随身粮木和仓底、两种还款、三日船期与重复操作');

{
  const g=camp(3);
  const free=Core.storageRoom(g);
  const whole=reliefView(g);
  add(g,'stone',free);
  const before=stock(g);
  assert.ok(reliefView(g).full);
  assert.equal(loan(g).reason,'warehouse_full');
  assert.equal(settleRelief(g,'borrow',whole).reason,'warehouse_full');
  assert.deepEqual(stock(g),before);
  assert.equal(g.grainRelief?.loan,undefined);
  const h=camp(3,{stone:free-1});
  assert.equal(reliefView(h).units,1);
  assert.equal(settleRelief(h,'borrow',whole).reason,'stale');
  assert.equal(loan(h).qty,1);
  assert.equal(Core.storageRoom(h),0);
  assert.equal(h.grainRelief.loan.rice,2);
  const p=camp(3,{stone:free});
  p.coreOverhaul.stored={};
  assert.equal(loan(p).reason,'warehouse_full','obsolete stored cache cannot create space');
  const k=camp(4);
  k.disciples[0].away=true;
  k.disciples[1].isTemporary=true;
  k.disciples[2].layer='siege';
  k.disciples[3].downed=true;
  assert.equal(reliefView(k),null);
  assert.equal(loan(k).reason,'not_needed');
  k.disciples[0].away=false;
  assert.equal(reliefView(k).units,1);
  const request=reliefView(k);
  k.activeLayer='cavern';
  assert.equal(settleRelief(k,'borrow',request).reason,'away');
  k.activeLayer='surface';
  add(k,'ration',2);
  assert.equal(settleRelief(k,'borrow',request).reason,'not_needed');
}
console.log('[PASS] 仓满拒单、余位截量、旧缓存复核、临时与在外门人排除、跨层与过期报价');

{
  const g=camp(3,{wood:20});
  g.siegeCampaign={qingyun:{mode:'annex',level:1,office:{built:3,active:1}}};
  const quote=reliefView(g);
  assert.equal(quote.quote.rice,4,'a lost settlement cannot sponsor the grain boat');
  g.settlements=[{id:'qingyun',faction:'player'}];
  assert.equal(settleRelief(g,'borrow',quote).reason,'stale');
  assert.equal(reliefView(g).quote.rice,3);
  assert.ok(loan(g).ok);
  g.siegeCampaign.qingyun.office.active=2;
  assert.equal(reliefView(g).quote.rice,3,'contract keeps agreed price after switching workshops');
  assert.equal(settleRelief(g,'wood').qty,15);
  assert.equal(g.inv.wood,5);
  needs(g,.1);
  g.day+=3;
  assert.equal(reliefView(g).quote.rice,4,'closing the market ends the discount on new loans');
}

{
  const g=camp(), [a]=g.disciples;
  needs(g,95);
  assert.equal(g.grainRelief.stress[a.lifeId].zero,95);
  loan(g);
  const raw=copy(Save.serializeExtensions(g));
  assert.deepEqual(raw.grain_relief.data.loan,{day:2,n:3,rice:4,market:false});
  const h=camp(3,copy(g.inv));
  const before=stock(h);
  const read=Save.hydrateExtensions(h,raw);
  assert.ok(read.hydrated.includes('grain_relief'));
  assert.deepEqual(h.grainRelief.loan,g.grainRelief.loan);
  assert.equal(loan(h).reason,'unpaid');
  assert.deepEqual(before,stock(h),'hydration must not reissue a shipment');
  needs(h,2,{disableAutoEat:true});
  assert.ok(h.disciples[0].hp<100,'an old fast resumes at the previous second');
  assert.equal(warn(h).length,0,'load does not repeat an active warning');
  const blank=camp();
  Save.hydrateExtensions(blank,{});
  assert.equal(blank.grainRelief.loan,null);
  assert.equal(blank.grainRelief.alert,0);
  assert.equal(foodWeak(blank,blank.disciples[0]),false);
  const rawLoan={day:4,n:2,market:false,rice:-20};
  const data={loan:rawLoan,rev:-1,stress:{relief_0:{zero:1000,low:70,rest:-1}}};
  Save.hydrateExtensions(blank,{grain_relief:{_v:1,data}});
  assert.equal(blank.grainRelief.loan.rice,3);
  assert.equal(blank.grainRelief.rev,0);
  assert.deepEqual(blank.grainRelief.stress.relief_0,{low:48,zero:96,rest:0});
}
console.log('[PASS] 占领且经营米市后减免运费，闭市保留旧约；旧档、损坏数值、带债读档、饥饿进度');

{
  const h=camp(),g=camp(3,{ration:2,wood:21},{ration:2,wood:1});
  h.multiplayer={connected:true,isHost:true,playerId:'owner',hostId:'owner',
    remotePlayers:[{playerId:'visitor',x:g.player.x,y:g.player.y,hp:80,layer:'surface'}],sendAuthorityAction(){}};
  g.multiplayer={connected:true,isHost:false,playerId:'visitor',hostId:'owner',sendAuthorityAction(){assert.fail('host-only command sent');}};
  g._coopSaveIsolated=true;
  const guest=stock(g),owner=stock(h);
  const args={op:'borrow',rev:0,day:h.day,n:3,market:false};
  assert.equal(cmd.allowGuest,false);
  assert.equal(cmd.executeHost(h,args,{isRemoteGuest:true}).reason,'host_only');
  assert.equal(cmd.executeHost(g,args).reason,'host_only');
  assert.equal(Registry.dispatchNetCommand(g,'kitchen:relief',args).reason,'host_only');
  assert.equal(Net.handleIncomingRpcReq(h,{playerId:'visitor',payload:{cmdId:'kitchen:relief',reqId:'aid1',args}}).reason,'host_only');
  assert.equal(loan(g).reason,'host_only');
  const [a]=g.disciples;
  stepFoodStress(g,a,240);
  assert.equal(a.hp,100);
  assert.equal(g.grainRelief,undefined);
  assert.deepEqual(stock(h),owner);
  const old=copy(channel.serializeHost(h));
  assert.ok(loan(h).ok);
  assert.equal(Registry.dispatchNetCommand(h,'kitchen:relief',args).reason,'stale');
  const snapshot=copy(channel.serializeHost(h));
  channel.hydrateGuest(g,snapshot);
  channel.hydrateGuest(g,old);
  assert.equal(reliefView(g).quote.rice,4);
  assert.equal(reliefView(g).woodDue,20);
  assert.equal(settleRelief(g,'wood').reason,'host_only');
  assert.deepEqual(stock(g),guest);
  g.multiplayer.isHost=g.isHost=true;
  g.multiplayer.hostId='visitor';
  Net.onHostMigrated(g,{wasHost:false,isNowHost:true,prevHostId:'owner'});
  assert.equal(g._coopSaveIsolated,true);
  assert.deepEqual(g.grainRelief.loan,h.grainRelief.loan);
  assert.equal(loan(g).reason,'unpaid');
  assert.deepEqual(stock(g),guest,'migration does not replay the old shipment');
  assert.ok(settleRelief(g,'wood').ok);
  assert.deepEqual(g.coreOverhaul.pocket,{ration:2,wood:1});
  assert.equal(g.inv.wood,1);
  balanced(g);
}
console.log('[PASS] 联机访客只读、拒绝远程赊还、旧消息乱序、换房主保留债契且不重发实物');

function workTrial(weak) {
  const g=camp(1,{seed_rice:3}),d=g.disciples[0],w=g.worlds.surface;
  if (weak) stepFoodStress(g,d,210);
  assert.equal(foodWeak(g,d),weak);
  d.colonyWorkPriorities.grow=1;
  d.colonyWorkPriorities.construct=1;
  d.colonyWorkPriorities.mine=1;
  d.workPriorities={farm:1,build:1,mine:1};
  const t=Map.getTile(w,w.spawnX+1,w.spawnY,true);
  Object.assign(t,{resource:null,rock:null,ruin:null,ground:'grass',crop:null,tilled:false,
    building:{id:'storage_chest',hp:100,maxHp:100,blueprint:true,buildProgress:0}});
  const step=kind=>{
    Object.assign(d,{x:pos(t.x)-23,y:pos(t.y),workTimer:0,mood:70,_aiThinkTimer:2,_aiTask:{kind,tx:t.x,ty:t.y}});
    Entities.updateDisciples(g,.1);
    return d.workTimer;
  };
  step('build');
  const build=t.building.buildProgress;
  assert.ok(build>0,d.state);
  t.building=null;
  t.resource={type:'iron_ore',hp:100,maxHp:100,reserves:2};
  const mine=step('mine');
  assert.ok(t.resource.hp<100,d.state);
  t.resource={type:'berry_bush',hp:100,maxHp:100,forage:true};
  const forage=step('mine');
  assert.ok(t.resource.hp<100,d.state);
  t.resource=null;
  t.tilled=true;
  Map.syncCropIndexForTile(w,t);
  const farm=step('farm');
  assert.equal(g.inv.seed_rice,2,d.state);
  assert.equal(t.crop.id,'rice');
  d.ranged=true;
  d.dmg=50;
  d.atkCd=0;
  d.drafted=true;
  d.draftOrder={type:'attack',targetId:'probe'};
  g.enemies.surface.push({id:'probe',name:'斥候',x:pos(t.x),y:pos(t.y),hp:200,maxHp:200});
  Entities.updateDisciples(g,.1);
  const damage=g.projectiles.at(-1)?.dmg;
  assert.ok(damage>0,d.state);
  d.drafted=false;
  d.draftOrder=null;
  g.enemies.surface=[];
  t.crop.growth=t.crop.maxGrowth;
  const harvest=step('farm');
  assert.ok(g.inv.rice>0);
  assert.equal(!!t.crop,false);
  Entities.updateDisciples(g,.1);
  assert.ok(d.hunger>12,'eating homegrown rice must be possible even after days at zero');
  return {build,mine,forage,farm,harvest,damage};
}
{
  const fit=workTrial(false),tired=workTrial(true);
  assert.ok(Math.abs(tired.build/fit.build-.8)<1e-6);
  assert.ok(Math.abs(fit.mine/tired.mine-.8)<1e-6);
  assert.equal(tired.damage,Math.round(fit.damage*.8));
  for (const k of ['forage','farm','harvest']) assert.equal(tired[k],fit[k],k);
}
console.log('[PASS] 实际门人营造、采矿与交战承受两成惩罚，采野菜、播种和收获工时不变，断粮后能自救');

{
  const old=globalThis.document, handlers={},notice={};
  let el;
  globalThis.document={createElement:()=>({
    setAttribute(){},contains(){return false;},querySelector(sel){return sel.includes('status')?notice:null;},
    addEventListener(k,fn){handlers[k]=fn;},
  })};
  try {
    const show=g=>renderKitchen({game:g,_pxIconHtml:id=>'<i>'+id+'</i>'},{appendChild(n){el=n;}});
    const click=op=>{
      assert.ok(el.innerHTML.includes('data-relief="'+op+'"'));
      handlers.click({target:{closest:()=>({dataset:{relief:op}})}});
    };
    const g=camp(3,{rice:8,turnip_jade:4,wood:25});
    Kitchen.kitchenPlan(g,'reserve',8);
    needs(g,130);
    show(g);
    assert.match(el.innerHTML,/3 人虚弱/);
    assert.match(el.innerHTML,/还稻 4 或木 20/);
    assert.match(el.innerHTML,/data-relief="harvest"/);
    click('borrow');
    assert.equal(g.inv.ration,3);
    assert.match(el.innerHTML,/已备粮/);
    assert.match(el.innerHTML,/还稻留底 8/);
    assert.match(el.innerHTML,/data-relief="rice" disabled/);
    click('wood');
    assert.equal(g.inv.wood,5);
    assert.equal(g.inv.rice,8);
    assert.match(el.innerHTML,/已还清/);
    assert.match(notice.textContent,/借粮两清/);
    const w=camp(2,{wild_leek:9});
    show(w);
    click('wild');
    assert.equal(w.kitchen.pantry,'wild');
    needs(w,.1);
    assert.equal(w.inv.wild_leek,7);
    assert.equal(w.grainRelief.loan,null);
    const h=camp(),v=camp();
    v.isHost=false;
    Registry.getSyncChannel('kitchen').hydrateGuest(v,Registry.getSyncChannel('kitchen').serializeHost(h));
    channel.hydrateGuest(v,channel.serializeHost(h));
    show(v);
    assert.match(el.innerHTML,/data-relief="borrow" disabled/);
    click('borrow');
    assert.equal(v.inv.ration,undefined);
  } finally {
    if (old===undefined) delete globalThis.document;
    else globalThis.document=old;
  }
}
console.log('[PASS] 实际伙房按钮报价、挂账、木偿、野菜自救与访客禁用');
