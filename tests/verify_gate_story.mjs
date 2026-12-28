import assert from 'node:assert/strict';
import { LingShuGame } from '../js/game.js';
import { TILE_SIZE } from '../js/config.js';
import { getTile,createSurfaceWorld,syncBuildingIndexForTile,syncCropIndexForTile } from '../js/world.js';
import { createEventBus, STANDARD_GAME_EVENTS } from '../js/eventBus.js';
import { dispatchNetCommand, getNetCommand, getSyncChannel } from '../js/coreRegistry.js';
import { initNetAuthority, onHostMigrated } from '../js/netAuthority.js';
import { serializeExtensions, hydrateExtensions } from '../js/saveMigrator.js';
import { moveCargo,packStartingSupplies } from '../js/coreOverhaul.js';
import { startLanternStory, listenForLanternStory, lanternPhase, lanternGoal, renderLanternBook } from '../js/lanternStory.js';
import { destination, home, lodging, HIRE_COST, LAST_LEAF, workSite } from '../js/gateStory.js';
import { turnGatePage, gateGoal } from '../js/gateStoryBook.js';

const go=(g,p=destination(g))=>{
  assert.ok(p);
  Object.assign(g.player,{x:(p.tx+.5)*TILE_SIZE,y:(p.ty+.5)*TILE_SIZE});
};
function opening() {
  const surface=createSurfaceWorld(3701,{wildernessStart:true});
  const g={
    events:createEventBus(),running:true,worlds:{surface},day:1,timeOfDay:9,seasonIdx:0,
    player:{name:'青衣',hp:100,maxHp:100,realm:0},disciples:[],beasts:[],inv:{credits:60,bandage:1,rice:4,ration:1},
    tutorialDone:true,isHost:true,activeLayer:'surface',stats:{},effects:[],lootDrops:[],power:{},
    getCurrentWorld(){return this.worlds.surface;},isUnlocked(){return true;},syncBackpack(){},toast(){},log:[],
    addLog(line){this.log.push(line);},
  };
  initNetAuthority(g);
  packStartingSupplies(g);
  listenForLanternStory(g);
  startLanternStory(g);
  go(g,home(g));
  assert.ok(!turnGatePage(g,'begin').ok);
  const reply=action=>dispatchNetCommand(g,'lantern:respond',{action,phase:lanternPhase(g),beat:g.lanternStory.rhythm});
  assert.ok(reply('road').ok);
  go(g,lanternGoal(g).point);
  assert.ok(reply('read').ok);
  go(g,home(g));
  for (const a of ['short','short','long']) assert.ok(reply(a).ok);
  return g;
}
function turn(g,action,expected) {
  const state=g.gateStory, step=state.step;
  const r=turnGatePage(g,action);
  if (expected) {
    assert.equal(r.reason,expected,action+' at '+step);
    assert.equal(g.gateStory,state);
  } else {
    assert.ok(r.ok,action+' at '+step+': '+r.reason);
    assert.notEqual(g.gateStory,state);
    assert.ok(gateGoal(g).title);
  }
}
const saved=g=>JSON.parse(JSON.stringify(serializeExtensions(g)));
function place(g,dx,id,blueprint=false) {
  const w=g.worlds.surface,t=getTile(w,w.spawnX+dx,w.spawnY+1,true);
  t.building={id,hp:180,blueprint,dir:1};
  syncBuildingIndexForTile(w,t);
  return t;
}
function read(g,tab=null) {
  const article={};
  const root={querySelector(){return article;}};
  const ui={currentModal:'lantern',currentTab:tab,game:g,_esc:x=>String(x).replaceAll('<','&lt;')};
  renderLanternBook(ui,root,()=>'',{});
  return root.innerHTML;
}

{
  const g=opening();
  assert.match(read(g),/续读 · 山门之外/);
  turn(g,'begin');
  assert.match(read(g),/第八双鞋/);
  turn(g,'join');
  g.disciples.push({hp:100},{hp:100});
  const pay={step:2,action:'cook'};
  assert.equal(dispatchNetCommand(g,'gate:turn',pay).reason,'invalid');
  assert.equal(getNetCommand('gate:enlist').allowGuest,false);
  assert.equal(getNetCommand('gate:enlist').executeHost(g,pay,{isRemoteGuest:true}).reason,'host_only');
  turn(g,'cook','full');
  assert.equal(gateGoal(g).button.name,'build');
  const t=place(g,2,'bed_house',true);
  assert.equal(lodging(g).beds,2);
  t.building.blueprint=false;
  assert.equal(lodging(g).beds,5);
  g.inv.credits--;
  turn(g,'grow','credits');
  g.inv.credits++;
  g.isUnlocked=key=>key!=='colony';
  turn(g,'cook','guided');
  g.isUnlocked=()=>true;
  g.player.x+=10*TILE_SIZE;
  turn(g,'cook','distance');
  go(g);
  assert.equal(g.inv.credits,HIRE_COST);
  turn(g,'cook');
  assert.equal(g.inv.credits,0);
  const d=g.disciples.at(-1);
  assert.equal(d.lifeId,g.gateKeeperId);
  assert.equal(d.name,'余穗');
  assert.equal(d.colonyWorkPriorities.cook,1);
  assert.equal(d.workPriorities.farm,2);
  assert.equal(dispatchNetCommand(g,'gate:enlist',pay).reason,'stale');
  assert.equal(g.disciples.length,3);
  const fire=place(g,1,'campfire');
  assert.equal(workSite(g).tx,fire.x);
  go(g);
  turn(g,'visit');
  go(g);
  turn(g,'wood','invalid');
  turn(g,'mess_porridge','stock');
  assert.match(read(g),/交出 2 份 · 现有 4/);
  turn(g,'rice');
  assert.equal(g.inv.rice,2);
  assert.equal(dispatchNetCommand(g,'gate:turn',{step:4,action:'rice'}).reason,'stale');
  assert.equal(g.inv.rice,2);
  const ext=saved(g);
  startLanternStory(g);
  hydrateExtensions(g,ext);
  assert.equal(g.gateStory.food,'rice');
  assert.equal(g.gateKeeperId,d.lifeId);
  turn(g,'beacon');
  turn(g,'deliver','distance');
  go(g);
  turn(g,'deliver');
  turn(g,'guard');
  turn(g,'rescue','watch');
  const battle=event=>g.events.emit(STANDARD_GAME_EVENTS.COMBAT_KILLED,event);
  battle({layer:'surface',fromPlayer:true,byGuard:true});
  battle({layer:'cavern',fromPlayer:true});
  assert.equal(g.gateStory.fought,false);
  battle({layer:'surface',fromPlayer:true});
  turn(g,'rescue');
  turn(g,'echo','echo');
  turn(g,'reverse');
  go(g);
  turn(g,'inspect');
  turn(g,'front','front');
  turn(g,'mill','locked');
  turn(g,'research','locked');
  g.unlockedTechs=['agriculture'];
  turn(g,'research');
  turn(g,'return');
  turn(g,'names','distance');
  go(g);
  turn(g,'names');
  assert.equal(g.gateStory.step,LAST_LEAF);
  assert.equal(g.lanternStory.tracking,false);
  turn(g,'bowls','invalid');
  assert.equal(g.sectChronicle.filter(e=>e.title==='众生与道').length,1);
  assert.match(read(g),/名字之间/);
  assert.match(read(g,'first'),/灯下的落款/);
  for(let i=1;i<=LAST_LEAF;i++) {
    const html=read(g,'gate'+i);
    assert.ok(!html.includes('undefined'));
    if(i!==LAST_LEAF) assert.ok(!html.includes('data-gate="names"'));
  }
  const done=saved(g);
  startLanternStory(g);
  assert.equal(g.gateStory.step,0);
  assert.equal(g.gateKeeperId,'');
  hydrateExtensions(g,done);
  assert.deepEqual(g.gateStory,done.gate_story.data.book);
  console.log('[PASS] 入宗与住房、分工、口粮交付、巡路、遗书和编年。旧页只读，读档不重复结算');
}

{
  const g=opening();
  g.inv.credits=0;
  g.isUnlocked=()=>false;
  turn(g,'begin');turn(g,'join');turn(g,'stay');turn(g,'grow');
  assert.equal(g.disciples.length,0);
  go(g);turn(g,'visit');
  go(g);turn(g,'ration');turn(g,'ferry');
  go(g);turn(g,'deliver');turn(g,'aid');
  turn(g,'rescue','distance');
  go(g);
  g.coreOverhaul.pocket.bandage=0;
  turn(g,'rescue','stock');
  assert.equal(g.inv.bandage,1);
  turn(g,'rethink');turn(g,'guide');
  go(g);turn(g,'rescue');turn(g,'reverse');
  go(g);turn(g,'inspect');turn(g,'paper');turn(g,'return');
  go(g);turn(g,'bowls');
  assert.match(read(g),/第九只碗/);
  assert.equal(g.inv.bandage,1);
  assert.equal(g.inv.ration||0,0);
  console.log('[PASS] 低资源、无门人、无科技可借宿，绕渠与手读底稿不强制战斗或复建');
}

{
  const g=opening();
  turn(g,'begin');turn(g,'stay');turn(g,'grow');
  const w=g.worlds.surface;
  const field=getTile(w,w.spawnX+1,w.spawnY,true);
  field.tilled=true;
  field.building=null;
  syncBuildingIndexForTile(w,field);
  syncCropIndexForTile(w,field);
  assert.equal(destination(g).name,'山门灵田');
  go(g);turn(g,'visit');
  go(g);
  g.inv.wild_hazelnut=2;
  packStartingSupplies(g);
  assert.match(read(g),/榛子/);
  turn(g,'wild_hazelnut');
  assert.equal(g.inv.wild_hazelnut||0,0);
  turn(g,'ferry');go(g);turn(g,'deliver');turn(g,'guard');
  assert.match(gateGoal(g).hint,/复建/);
  const restore=id=>{
    go(g,home(g));
    const supplies=id==='beacon'?{wood:10,iron:6,ammo:8}:{wood:12,copper:6};
    for (const [itemId,qty] of Object.entries(supplies)) {
      g.inv[itemId]=qty;
      assert.equal(moveCargo(g,{itemId,qty,direction:'to_pocket'}).moved,qty);
    }
    go(g);
    g.player.x+=TILE_SIZE;
    const r=dispatchNetCommand(g,'frontier:restore',{id});
    assert.ok(r.ok,id+' '+r.reason);
  };
  restore('beacon');
  turn(g,'rescue');turn(g,'reverse');
  restore('mill');
  turn(g,'inspect');turn(g,'mill');
  assert.equal(g.gateStory.reading,'mill');
  console.log('[PASS] 灵田与野采口粮可用，实地重开烽堡、风庄能解锁对应分支');
}

{
  const g=opening(),guest=opening();
  g.multiplayer={connected:true,isHost:true,playerId:'A',hostId:'A'};
  guest.isHost=false;
  guest.multiplayer={connected:true,isHost:false,playerId:'B',hostId:'A'};
  guest._coopSaveIsolated=true;
  turn(g,'begin');turn(g,'join');turn(g,'grow');
  turn(guest,'begin');turn(guest,'join','host_only');turn(guest,'stay');turn(guest,'cook');
  go(guest);turn(guest,'visit');
  go(guest);turn(guest,'ration');turn(guest,'beacon');
  const checkpoint=saved(guest);
  go(guest);turn(guest,'deliver');turn(guest,'guard');
  const hit=e=>guest.events.emit(STANDARD_GAME_EVENTS.COMBAT_DAMAGED,{layer:'surface',...e});
  hit({fromPlayer:true,killed:false});
  hit({fromPlayer:false,killed:true});
  turn(guest,'rescue','watch');
  hit({fromPlayer:true,killed:true});
  turn(guest,'rescue');
  hydrateExtensions(guest,checkpoint);
  go(guest);turn(guest,'deliver');turn(guest,'aid');
  guest.coreOverhaul.pocket.bandage=1;
  turn(guest,'rescue');
  assert.equal(guest.inv.bandage||0,0);
  assert.equal(g.inv.bandage,1);
  assert.equal(g.inv.ration,1);
  assert.equal(g.gateStory.step,3);
  const channel=getSyncChannel('gate_lodging');
  const wire=JSON.parse(JSON.stringify(channel.serializeHost(g)));
  assert.ok(!('inv' in wire || 'book' in wire));
  channel.hydrateGuest(guest,wire);
  assert.equal(lodging(guest).people,1);
  assert.equal(guest.disciples.length,0);
  assert.equal(guest.gateStory.step,9);
  guest.multiplayer.isHost=guest.isHost=true;
  guest.multiplayer.hostId='B';
  onHostMigrated(guest,{prevHostId:'A',isNowHost:true,wasHost:false});
  assert.equal(guest._coopSaveIsolated,true);
  assert.equal(guest.gateKeeperId,g.gateKeeperId);
  assert.equal(guest.disciples.length,1);
  assert.equal(guest.disciples[0].colonyWorkPriorities.grow,1);
  assert.deepEqual(guest.disciples[0].skills,g.disciples[0].skills);
  assert.equal(guest.disciples[0].trait.id,g.disciples[0].trait.id);
  assert.equal(guest.inv.credits,60);
  assert.equal(guest.gateStory.step,9);
  channel.onHostMigrate(guest,true);
  assert.equal(guest.disciples.length,1);
  console.log('[PASS] 主客机私人物资与故事独立，换房主只接任一次常住门人');
}

// 走游戏正式的建档、校验、读档流程，覆盖名册、账本、剧情三个存档段的交接。
{
  const nop=()=>{};
  const stub=()=>new Proxy({},{get:(o,k)=>k in o?o[k]:nop});
  const element=()=>({classList:stub(),style:stub(),dataset:{},appendChild:nop,remove:nop,
    addEventListener:nop,querySelector:()=>null,querySelectorAll:()=>[],setAttribute:nop});
  globalThis.document={body:element(),getElementById:()=>null,querySelector:()=>null,querySelectorAll:()=>[],createElement:element,addEventListener:nop};
  globalThis.window={addEventListener:nop};
  globalThis.localStorage={getItem:()=>null,setItem:nop,removeItem:nop};
  globalThis.requestAnimationFrame=nop;
  function session() {
    const g=Object.assign(Object.create(LingShuGame.prototype),{
      day:1,simElapsed:0,elapsed:0,ui:stub(),audio:stub(),camera:{},keys:{},mouse:{},events:createEventBus(),
      _showEntryControlsGuide:nop,_syncSquadOrderUi:nop,addLog:nop,toast:nop,spawnParticles:nop,spawnFloat:nop,addScreenShake:nop,
      pendingSaveQueue:[],_slotOpGen:{},saveGame:nop,settings:{},running:true,
    });
    listenForLanternStory(g);
    return g;
  }
  const saveRoundTrip=g=>{
    const payload=JSON.parse(JSON.stringify(g.buildSavePayload()));
    const loaded=session();
    const check=loaded._validateAndSanitizeSaveData(payload);
    assert.ok(check.ok,check.reason);
    loaded._applySaveData(check.data);
    return loaded;
  };
  let g=session();
  g.startNewGame({seed:3701,sectName:'听潮宗',playerName:'云岚',scenario:'rich_explorer',skipPrologue:true,guided:false});
  if (lanternPhase(g)===0) {
    go(g,lanternGoal(g).point);
    g._handleInteractKey();
  }
  for (const action of ['road','read','short','short','long']) {
    const row=lanternGoal(g);
    if (row.point) go(g,row.point);
    assert.ok(dispatchNetCommand(g,'lantern:respond',{action,phase:lanternPhase(g),beat:g.lanternStory.rhythm}).ok);
  }
  const start={...g.inv};
  for (const action of ['begin','join','cook','visit','rice']) {
    if (destination(g)) go(g);
    turn(g,action);
  }
  const key=g.gateKeeperId;
  g=saveRoundTrip(g);
  assert.ok(key && g.gateKeeperId===key);
  assert.equal(g.disciples.filter(d=>d.lifeId===key).length,1);
  assert.equal(g.disciples.find(d=>d.lifeId===key).colonyWorkPriorities.cook,1);
  assert.equal(g.gateStory.step,5);
  assert.equal(g.gateStory.food,'rice');
  assert.equal(g.inv.credits,start.credits-HIRE_COST);
  assert.equal(g.inv.rice,start.rice-2);
  for (const action of ['ferry','deliver','guide','rescue','reverse','inspect','paper','return','bowls']) {
    if (destination(g)) go(g);
    turn(g,action);
  }
  g=saveRoundTrip(g);
  assert.equal(g.gateStory.vow,'bowls');
  assert.equal(g.sectChronicle.filter(e=>e.title==='众生与道').length,1);
  assert.equal(g.inv.rice,start.rice-2);
  console.log('[PASS] 正式剧本存档两次往返，余穗、分工、口粮、门规与宗门编年均保留');
}
