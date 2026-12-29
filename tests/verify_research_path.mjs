import assert from 'node:assert/strict';
import {scene, X, Y} from './duelFixture.mjs';
import {LingShuGame} from '../js/game.js';
import * as Research from '../js/researchSystem.js';
import * as Net from '../js/netAuthority.js';
import * as Core from '../js/coreOverhaul.js';
import * as World from '../js/world.js';
import * as Entities from '../js/entities.js';
import {craftRecipe} from '../js/sandboxFusion.js';
import {BUILDINGS, TECHS} from '../js/config.js';
import {attendResearch, breakthroughSource, openBreakthroughSource} from '../js/visualUiCodex.js';


function session(realm=2) {
  const g=scene('steel_sword',realm);
  g.worlds.cavern=null;
  Object.assign(g,{inv:{},ownedEquip:['steel_sword'],noiseLevel:0,day:14,era:1,
    unlockedTechs:['agriculture','alchemy_array'],stats:{kills:0,breakthroughs:0,craftsDone:0}});
  g.addItem=LingShuGame.prototype.addItem;
  Core.ensureCoreOverhaulState(g);
  home(g);
  const stats=Entities.getPlayerStats(g);
  Object.assign(g.player,{hp:stats.maxHp,maxHp:stats.maxHp,qi:stats.maxQi,maxQi:stats.maxQi});
  return g;
}
function home(g) {
  g.player.x=(g.worlds.surface.spawnX+.5)*32;
  g.player.y=(g.worlds.surface.spawnY+.5)*32;
}
function construct(world,id,x,y,extra={}) {
  const result=World.placeMultiTileBuilding(world,x,y,id,{force:true,playerBuilt:true,...extra});
  assert(result.ok,id+' '+result.reason);
  return World.getTile(world,x,y).building;
}

function panel(game) {
  const notes=[];
  game.toast = msg=>notes.push(msg);
  return { game, notes, openModal(...args) {this.opened=args;}, closeModal(){ this.closed=true; }, renderModal(){} };
}
function builtDestination(ui,id) {
  assert.equal(ui._selectedBuildId,id);
  assert.deepEqual(ui.opened,['build', BUILDINGS[id].cat==='basic'?'survival':BUILDINGS[id].cat,{forceModal:true}]);
}
{
  const g=session(), ui=panel(g), p=g.player;
  g.unlockedTechs=[];
  assert(Research.selectResearchProject(g,'agriculture').ok);
  const far=construct(g.world,'academy',24,24);
  g.power={gen:100,industryRatio:1,otherRatio:1};
  const pos=[p.x,p.y];
  const info=Research.nearestResearchBench(g,'agriculture');
  assert.equal(info.name,'天工悟道书院');
  assert.equal(info.tiles,12);
  assert.equal(info.bearing,'东');
  assert.equal(attendResearch(ui,'agriculture').reason,'out_of_reach');
  assert.equal(Research.startPlayerResearchAtBench(g,24,24).reason,'out_of_reach');
  assert.deepEqual([p.x,p.y],pos);
  assert(!p.researchingBench);
  const near=construct(g.world,'research_bench',13,24);
  const seat=Research.nearestResearchBench(g,'agriculture');
  assert.equal(seat.id,'research_bench');
  assert.equal(attendResearch(ui,'agriculture').ok,true);
  assert.equal(attendResearch(ui,'agriculture').alreadySeated,true);
  assert.equal(p.researchingBench.tx,13);
  Research.updateResearchSystem(g,1);
  const progress=g.research.progress.agriculture;
  assert(progress>0);
  near.hp=0;
  far.townOwned=true;
  Research.updateResearchSystem(g,1);
  Research.updateResearchSystem(g,1);
  assert(!p.researchingBench);
  assert.equal(g.research.progress.agriculture,progress);
  assert.equal(ui.notes.filter(n=>n.includes('损毁')).length,1);
  assert.equal(Research.startPlayerResearchAtBench(g,13,24).reason,'not_bench');
  assert.equal(attendResearch(ui,'agriculture').reason,'missing_bench');
  builtDestination(ui,'research_bench');
  assert(World.removeMultiTileBuilding(g.world,13,24).ok);
  construct(g.world,'research_bench',13,24);
  for(const mode of ['expeditions','secretRealm','spaceBattle']){
    g[mode]={active:true};
    assert.equal(attendResearch(ui,'agriculture').reason,'invalid_layer');
    g[mode]=null;
  }
  assert.deepEqual([p.x,p.y],pos);
  assert(attendResearch(ui,'agriculture').ok);
  Research.updateResearchSystem(g,1);
  assert(g.research.progress.agriculture>progress);
  console.log('[PASS] no distance jump or duplicate toggle, closer wood bench, protected encounters, demolition and resume');
}
{
  const g=session(), ui=panel(g);
  g.unlockedTechs=TECHS.map(t=>t.id).filter(id=>id!=='cyber_xianxia');
  assert(Research.selectResearchProject(g,'cyber_xianxia').ok);
  construct(g.world,'hi_tech_research_bench',13,24);
  construct(g.world,'academy',12,25);
  g.power={gen:0,industryRatio:0,otherRatio:0};
  assert.equal(Research.nearestResearchBench(g,'cyber_xianxia').available,false);
  assert.equal(Research.nearestResearchBench(g,'electric_qi').id,'academy');
  assert.equal(attendResearch(ui,'cyber_xianxia').reason,'no_power');
  builtDestination(ui,'wind_gen');
  g.power={gen:30,industryRatio:.25};
  assert(attendResearch(ui,'cyber_xianxia').ok);
  Research.updateResearchSystem(g,1);
  const progress=g.research.progress.cyber_xianxia;
  assert(progress>0);
  g.power.industryRatio=.24;
  Research.updateResearchSystem(g,1);
  Research.updateResearchSystem(g,1);
  assert.equal(ui.notes.filter(n=>n.includes('断电')).length,1);
  assert(!g.player.researchingBench);
  assert.equal(g.research.progress.cyber_xianxia,progress);
  assert.equal(Research.startPlayerResearchAtBench(g,13,24).reason,'no_power');
  console.log('[PASS] electricity priority, manual academy fallback and a single power failure warning');
}
{
  for(let stage=1;stage<=6;stage++){
    const g=session(stage), ui=panel(g);
    const law=Core.REALM_BREAKTHROUGH_DEFS[stage];
    const req=Core.evaluateBreakthroughRequirements(g);
    const build=req.missing.find(m=>m.kind==='building');
    const total=req.missing.find(m=>m.kind==='building_count');
    const route=breakthroughSource(g,build);
    assert.deepEqual(route.actions.map(a=>a.key),law.building.anyOf);
    for(const a of [...route.actions,...breakthroughSource(g,total).actions]){
      openBreakthroughSource(ui,a);
      builtDestination(ui,a.key);
      assert.equal(g.buildSelection,undefined);
    }
    assert.equal(Research.ensureResearchState(g).activeTechId,null);
    assert.deepEqual(g.inv,{});
  }
  console.log('[PASS] all six establishment gates point to exact recipes, without bypassing construction');
}

{
  // 玩家点选时台子尚在，抵达房主或下一次心跳时已毁。沿真实客机席位租约和回执通道核账。
  function attempt(destroyBeforeAck) {
    const host=session(), guest=session(), messages=[];
    for (const g of [host,guest]) {
      g.isHost=g===host;
      g._coopSaveIsolated=!g.isHost;
      g.multiplayer={connected:true,isHost:g.isHost,playerId:g.isHost?'host':'guest',hostId:'host',remotePlayers:[],
        sendAuthorityAction(kind,payload) {
          messages.push({playerId:this.playerId,kind,payload:structuredClone(payload)});
          return true;
        }};
      Net.initNetAuthority(g);
      g.unlockedTechs=[];
      const state=Research.ensureResearchState(g);
      state.activeTechId='agriculture';
      state.progress.agriculture=0;
      construct(g.world,'research_bench',13,24);
    }
    const bench=World.getTile(host.world,13,24).building;
    host.multiplayer.remotePlayers.push({...guest.player,playerId:'guest',layer:'surface'});
    const ui=panel(guest);
    assert(attendResearch(ui,'agriculture').pending);
    if(destroyBeforeAck) bench.hp=0;
    let ack;
    while(messages.length) {
      const msg=messages.shift();
      if(msg.kind==='coop_rpc_req') Net.handleIncomingRpcReq(host,msg);
      if(msg.kind==='coop_state_sync') Net.handleIncomingStateSync(guest,msg);
      if(msg.kind==='coop_rpc_ack') {
        ack=Net.handleIncomingRpcAck(guest,msg);
        assert(!Net.handleIncomingRpcAck(guest,msg).ok);
      }
    }
    assert.equal(ack.ok,!destroyBeforeAck);
    Research.updateResearchSystem(host,.25);
    const work=host.research.progress.agriculture;
    assert.equal(work>0,!destroyBeforeAck);
    bench.hp=0;
    Research.updateResearchSystem(host,.25);
    assert.equal(host.research.progress.agriculture,work);
    assert.equal(host.research.remoteBenches.size,0);
    assert(guest._coopSaveIsolated);
  }
  attempt(false);
  attempt(true);
  console.log('[PASS] remote study stops at destruction, including destruction during RPC and replayed receipts');
}

// 独立的满载边界检查。固定科技、建筑与修为，仅核对实物容量、合成和突破消耗，不估计积累速度。
const stages=[
  [3,{bloodginseng:2,icelotus:2,spirit_stone:12,boss_core_bronze:1},[['brew_found',2]]],
  [4,{star_flower:2,icelotus:1,spirit_stone:3,boss_core_frost:1,realm_core:1},[['brew_star_tea',1]]],
  [5,{bloodginseng:3,icelotus:3,spirit_stone:40,realm_core:2},[['brew_found',1],['brew_nine_turn',1]]],
  [6,{bloodginseng:6,icelotus:6,spirit_stone:48,realm_core:3,copper:32,scrap:16},[['brew_found',2],['brew_nine_turn',2],['craft_chip',8]]],
];
function late(tier,field,stage,raw,recipes){
 const g=session(stage);
 g.era=5;
 g.coreOverhaul.pouchTier=tier;
 g.unlockedTechs=TECHS.map(t=>t.id);
 g.colonySim={wealth:{total:20000}};
 const def=Core.REALM_BREAKTHROUGH_DEFS[stage];
 g.player.cult=def.reqCult;
 for(let i=0;i<def.minBuildings;i++)construct(g.world,i?'wood_wall':def.building.anyOf[0],4+i*3,30);
 if(field){g.player.x=X;g.player.y=Y;}
 assert.equal(Core.isPlayerNearStorage(g).ok,!field);
 for(const [id,n] of Object.entries(raw)) {
   if(field) assert.equal(Core.receiveToPocket(g,id,n).acceptedQty,n);
   else g.addItem(id,n);
 }
 const usage=Core.getPocketUsage(g);
 if(field) assert.equal(Core.receiveToPocket(g,'wood',usage.maxUnits-usage.usedUnits).overflowQty,0);
 else { const room=Core.storageRoom(g);g.addItem('wood',room);Core.reconcilePocketAndStorage(g); }
 const filler=g.inv.wood;
 const before=field?Core.getPocketUsage(g):Core.getWarehouseCapacity(g);
 assert.equal(before.usedUnits,before.maxUnits);
 for(const [id,count] of recipes) {
  const r=craftRecipe(g,id,count,false);assert.equal(r.ok,true,JSON.stringify({tier,stage,field,id,r}));
 }
 const result=Core.evaluateBreakthroughRequirements(g);
 assert.equal(result.ok,true,JSON.stringify({tier,stage,field,missing:result.missingText}));
 assert(Entities.triggerBreakthrough(g));assert.equal(g.player.realm,stage+1);
 assert.equal(g.player.cult,0);assert.equal(g.stats.breakthroughs,1);
 for(const [id,n] of Object.entries(g.inv))if(n&&!['wood','science','star_tea'].includes(id))throw Error('unexpected '+id+' '+n);
 assert.equal(g.inv.wood,filler);
 assert.equal(g.inv.star_tea||0,stage===4?1:0);
 if(field) assert.equal(usage.usedUnits,[17,8,48,111][stage-3]);
}
for(let tier=0;tier<4;tier++){
 for (let field of [true,false])for(let stage of stages)late(tier,field,...stage);
 console.log('[PASS] 8 paid recipes and breakthroughs with a full warehouse or full bag, pouch tier '+tier);
}
