import assert from 'node:assert/strict';
import { TILE_SIZE } from '../js/config.js';
import { createSurfaceWorld, getTile } from '../js/world.js';
import { createEventBus, STANDARD_GAME_EVENTS } from '../js/eventBus.js';
import { dispatchNetCommand, getNetCommand } from '../js/coreRegistry.js';
import { initNetAuthority } from '../js/netAuthority.js';
import { serializeExtensions, hydrateExtensions } from '../js/saveMigrator.js';
import { moveCargo, packStartingSupplies } from '../js/coreOverhaul.js';
import { quickStackNearbyLoot } from '../js/sandboxFusion.js';
import { brewCost } from '../js/cultivationPath.js';
import { frontierBearing } from '../js/frontierSites.js';
import { startLanternStory, listenForLanternStory, lanternGoal, lanternPhase, fieldLesson } from '../js/lanternStory.js';

const at = n => (n+.5)*TILE_SIZE;
const move = (g,p) => Object.assign(g.player,{x:at(p.tx),y:at(p.ty)});
const act = (g,action,extra={}) => dispatchNetCommand(g,'lantern:respond',{
  action,phase:lanternPhase(g),beat:g.lanternStory.rhythm,...extra,
});
const brew = g => dispatchNetCommand(g,'cultivation:brew',{crop:'rice',count:1,realm:0});
function opening(guided=false) {
  const w=createSurfaceWorld(3701,{wildernessStart:true});
  const g={
    running:true, events:createEventBus(), isHost:true, activeLayer:'surface',worlds:{surface:w},
    day:1, year:1, timeOfDay:8, elapsed:1, simElapsed:1, seasonIdx:0, tutorialDone:!guided, tutorialStep:0,
    player:{x:at(w.spawnX),y:at(w.spawnY),hp:100,maxHp:100,realm:0,cult:0},
    starterCrates:[{tx:w.spawnX+2,ty:w.spawnY,opened:false}], stats:{}, inv:{seed_rice:6,rice:5},
    backpackSlots:[{type:'tool',id:'tool_hoe'},{type:'item',id:'seed_rice'}],
    disciples:[],beasts:[],lootDrops:[],effects:[],power:{},log:[],
    getCurrentWorld(){return this.worlds[this.activeLayer];},
    isUnlocked(){return this.tutorialDone;}, hasTech(){return false;}, hasPolicy(){return false;},
    addLog(line){this.log.push(line);},addItem(id,n){this.inv[id]=(this.inv[id]||0)+n;},
    syncBackpack(){},toast(){},spawnFloat(){},spawnParticles(){},
  };
  initNetAuthority(g);
  packStartingSupplies(g);
  listenForLanternStory(g);
  startLanternStory(g);
  return g;
}

{
  const g=opening();
  assert.equal(g.lanternStory.tracking,true);
  assert.equal(lanternPhase(g),0);
  assert.equal(lanternGoal(g).point.tx,g.starterCrates[0].tx);
  assert.equal(act(g,'hearth').ok,false);
  g.starterCrates[0].opened=true;
  assert.equal(lanternPhase(g),1);
  assert.equal(act(g,'hearth').ok,true);
  assert.equal(brew(g).ok,true);
  assert.equal(lanternPhase(g),2,'初始库存不能替代收成');
  const row=lanternGoal(g);
  assert.equal(row.button.id,'tool_hoe');
  const {tx,ty}=row.point;
  const tile=getTile(g.worlds.surface,tx,ty,false);
  move(g,row.point);
  const field=(cmd,extra)=>dispatchNetCommand(g,'farming:'+cmd,{tx,ty,layer:'surface',cycleId:1,...extra});
  assert.ok(field('tend',{mode:'till',tool:'tool_hoe'}).ok);
  assert.equal(lanternGoal(g).button.id,'seed_rice');
  assert.ok(field('sow',{seed:'seed_rice'}).ok);
  assert.deepEqual(g.lanternStory.plot,{tx,ty});
  assert.equal(lanternGoal(g).button.id,'tool_hoe');
  assert.ok(field('tend',{mode:'water',tool:'tool_hoe'}).ok);
  assert.match(lanternGoal(g).title,/等一茬/);
  assert.equal(field('harvest').ok,false);
  Object.assign(tile.crop,{growth:tile.crop.maxGrowth,stage:'ripe',quality:'gold'});
  assert.equal(lanternGoal(g).button.id,'seed_rice');
  assert.ok(field('harvest').ok);
  assert.equal(lanternGoal(g).point.name,'地上的收成');
  g.lootDrops[0].age=2;
  quickStackNearbyLoot(g);
  assert.equal(lanternGoal(g).button.crop,'rice');
  const n=g.inv.rice;
  assert.equal(dispatchNetCommand(g,'cultivation:brew',{crop:'rice',count:1,realm:3}).ok,false);
  assert.equal(lanternPhase(g),2);
  assert.ok(brew(g).ok);
  assert.equal(g.inv.rice,n-brewCost(g,'rice').rice);
  assert.equal(lanternPhase(g),3);
  assert.equal(g.lanternStory.dish,'rice');
  assert.equal(act(g,'road').ok,false);
  console.log('[PASS] 留灯人 · 翻土、播种、浇水、实物收获、拾取与调制使用原玩法结算');
}

{
  const g=opening(true);
  assert.equal(g.lanternStory.tracking,false);
  g.seasonIdx=3;
  assert.notEqual(fieldLesson(g).button.id,'seed_rice');
  assert.ok(act(g,'track',{enabled:true}).ok);
  g.starterCrates=[];
  assert.equal(lanternPhase(g),1);
  assert.ok(act(g,'hearth').ok);
  g.stats.cropsHarvested=1;
  assert.match(lanternGoal(g).title,/启蒙/);
  g.tutorialStep=1;
  assert.equal(lanternGoal(g).button.tab,'dao');
  assert.ok(act(g,'road').ok);
  const before={...g.inv};
  const ferry=frontierBearing(g,'ferry');
  assert.deepEqual(lanternGoal(g).point,ferry);
  assert.equal(act(g,'read').reason,'too_far');
  move(g,ferry);
  g.activeLayer='cavern';
  assert.equal(act(g,'read').ok,false);
  g.activeLayer='surface';
  assert.ok(act(g,'read').ok);
  assert.equal(act(g,'short').reason,'too_far');
  move(g,lanternGoal(g).point);
  g.player.downed=true;
  assert.equal(act(g,'short').ok,false);
  g.player.downed=false;
  assert.ok(act(g,'short').ok);
  assert.equal(act(g,'short',{beat:0}).reason,'stale_page');
  assert.equal(act(g,'long').missed,true);
  assert.equal(g.lanternStory.rhythm,0);
  assert.ok(act(g,'short').ok);
  const saved=JSON.parse(JSON.stringify(serializeExtensions(g)));
  assert.equal(saved.lantern_story.data.rhythm,1);
  startLanternStory(g);
  assert.equal(g.lanternStory.rhythm,0);
  hydrateExtensions(g,saved);
  assert.equal(g.lanternStory.rhythm,1);
  assert.ok(act(g,'short').ok);
  assert.ok(act(g,'long').ok);
  assert.equal(lanternPhase(g),4);
  assert.equal(g.lanternStory.tracking,false);
  assert.equal(act(g,'long',{phase:3,beat:2}).ok,false);
  assert.equal(g.log.filter(s=>s.startsWith('留灯人')).length,1);
  assert.deepEqual(g.inv,before);
  assert.ok(!g.frontierSites?.includes('ferry'));
  console.log('[PASS] 留灯人 · 冬季改道、位置校验、错拍重试、读档续敲、归卷仅一次');

  const restore=()=>dispatchNetCommand(g,'frontier:restore',{id:'ferry'});
  const approach={tx:ferry.tx+1,ty:ferry.ty};
  const gate={tx:g.worlds.surface.spawnX,ty:g.worlds.surface.spawnY};
  move(g,approach);
  assert.equal(restore().reason,'stock');
  assert.equal(lanternPhase(g),4);
  move(g,gate);
  for (const [itemId,qty] of Object.entries({wood:10,iron:3})) {
    g.inv[itemId]=qty;
    assert.equal(moveCargo(g,{itemId,qty,direction:'to_pocket'}).moved,qty);
  }
  move(g,approach);
  assert.ok(restore().ok);
  assert.equal(lanternPhase(g),5);
  assert.equal(lanternGoal(g).button.label,'读后记');
  assert.equal(g.inv.wood+g.inv.iron,0);
  assert.equal(restore().ok,false);
  assert.equal(g.log.filter(s=>s.startsWith('留灯人')).length,1);
  const after=JSON.parse(JSON.stringify(serializeExtensions(g)));
  startLanternStory(g);
  assert.equal(lanternPhase(g),1,'只有复建记录时不能跳过个人线');
  hydrateExtensions(g,after);
  assert.equal(lanternPhase(g),5);
  console.log('[PASS] 留灯人 · 完成回信并实际复建青石驿后才有后记，原复建成本只付一次');
}

{
  const host=opening(), guest=opening();
  host.stats.cropsHarvested=1;
  guest.stats.cropsHarvested=1;
  guest.isHost=false;
  assert.equal(act(guest,'road').reason,'host_only');
  const def=getNetCommand('lantern:respond');
  assert.ok(def.actorLocal && !def.allowGuest);
  guest.multiplayer={connected:true,isHost:false,playerId:'B',hostId:'A',_awaitingGuestWorld:true};
  assert.equal(act(guest,'hearth').reason,'world_not_ready');
  guest.multiplayer._awaitingGuestWorld=false;
  host.multiplayer={connected:true,isHost:true,playerId:'A',hostId:'A'};
  assert.equal(act(guest,'hearth')._mode,'actor');
  assert.equal(act(host,'road')._mode,'host');
  const before={...host.lanternStory};
  const emit=(g,mode,ok,commandId,payload)=>g.events.emit(STANDARD_GAME_EVENTS.AUTHORITY_COMMAND,{commandId,mode,ok,payload});
  emit(host,'remote_host',true,'farming:sow',{tx:5,ty:8});
  emit(host,'remote_host',true,'cultivation:brew',{crop:'rice'});
  emit(guest,'guest_ack',false,'farming:sow',{tx:5,ty:8});
  assert.equal(guest.lanternStory.plot,null);
  emit(guest,'guest_ack',true,'farming:sow',{tx:5,ty:8});
  assert.deepEqual(guest.lanternStory.plot,{tx:5,ty:8});
  assert.equal(brew(guest)._mode,'actor');
  assert.equal(lanternPhase(guest),3);
  assert.deepEqual(host.lanternStory,before);
  assert.equal(lanternPhase(host),2);
  console.log('[PASS] 留灯人 · 队友选择独立，房主代执行和失败回执不能推进本人剧情');
}
