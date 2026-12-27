import assert from 'node:assert/strict';
import * as Entities from '../js/entities.js';
import * as World from '../js/world.js';
import * as Sim from '../js/colonySim.js';
import * as Steward from '../js/sandboxFusion.js';
import { TILE_SIZE, ITEMS } from '../js/config.js';

const at = cell => (cell+0.5)*TILE_SIZE;
function arena(role='soldier', offset=22) {
  const surface=World.createSurfaceWorld(12761, {wildernessStart:true});
  const d=Sim.ensureDiscipleProfile(Entities.createDisciple(at(42),at(44),role,'顾长风'),3);
  d.traits=[];
  d.trait={};
  const runner=Entities.createEnemy('runner_zombie',d.x-offset,d.y,1);
  Object.assign(runner,{dmg:18,isRaid:true,aggro:true,atkCd:0.1});
  const g={
    running:true, day:5,timeOfDay:16, elapsed:50,simElapsed:50,activeLayer:'surface',era:1,
    worlds:{surface},enemies:{surface:[runner]},disciples:[d],beasts:[],merchants:[],
    noiseLevel:2, projectiles:[],effects:[],telegraphs:[],lootDrops:[],squadOrder:'follow',
    activePolicies:[],starterCrates:[],_cavernBossChecked:true,stats:{kills:0},ownedEquip:['wood_sword'],
    inv:{},ITEMS,weather:{},power:{},unlockedTechs:[],
    player:{x:at(surface.spawnX),y:at(surface.spawnY),realm:0,cult:0,qi:500,maxQi:500,hp:1000,maxHp:1000,
      hunger:100,sanity:100,weapon:'wood_sword',armor:'cloth_robe',facing:0,atkCd:0},
    getCurrentWorld(){return this.worlds[this.activeLayer];},
    getCurrentEnemies(){return this.enemies[this.activeLayer];},
    hasTech(){return false;},hasPolicy(){return false;},isUnlocked(){return true;},
    addItem(id,n){this.inv[id]=(this.inv[id]||0)+n;},
    audio:{play(){}},ui:{updateHud(){}},toast(){},spawnFloat(){},spawnParticles(){},
    addLog(){},addScreenShake(){},syncBackpack(){},triggerPlayerAction(){},
  };
  return {g,d,runner,surface};
}
function tick(g,seconds,fps=30) {
  const dt=1/fps;
  for(let i=0;i<Math.round(seconds*fps);i++) {
    g.elapsed+=dt;
    g.simElapsed+=dt;
    Entities.updateDisciples(g,dt);
    Entities.updateCombatAndEnemies(g,dt);
  }
}

// 12761 第五日，疾行尸在营地西侧贴身攻击门人。每个子步遵循实机更新顺序。
for (const fps of [20,30,60,120]) {
  const {g,d,runner}=arena();
  assert.equal(g.worlds.surface.spawnX,44);
  assert.equal(g.worlds.surface.spawnY,44);
  tick(g,2.25,fps);
  assert(d.hp>0 && d.hp<d.maxHp, 'still takes real damage at '+fps);
  assert(runner.hp<=0 && g.stats.kills===1,'failed to defend at '+fps);
  assert.equal(d.workPriorities.guard,1);
  assert.equal(d.drafted,false);
  assert.equal(g.squadOrder,'follow');
}
console.log('[PASS] day 5 defense at seed 12761, combat at 20/30/60/120 Hz');

// 旧存档里清理过的优先级只剩 jobs，未清理的存档必须保留手工设置，包括 0。
{
  const {g,d,runner}=arena('worker');
  d.workPriorities={mine:1};
  d.jobs.guard=true;
  d.jobs.build=true;
  tick(g,0.25);
  assert(runner.hp<runner.maxHp);
  assert.equal(d.workPriorities.guard,3);
  assert.equal(d.workPriorities.build,2);
  d.workPriorities.guard=0;
  d.workPriorities.build=4;
  Sim.ensureDiscipleProfile(d);
  Sim.getColonistModifiers(d);
  assert.equal(d.workPriorities.guard,0);
  assert.equal(d.workPriorities.build,4);
  tick(g,0.25);
  assert.equal(d.jobs.guard,false);
  assert.equal(d.workPriorities.build,4);
}
{
  const {g,d,runner}=arena('soldier',120);
  d.workPriorities={guard:0};
  Entities.updateDisciples(g,0.05);
  assert.equal(g.projectiles.length,0);
  assert.equal(runner.hp,runner.maxHp);
  assert.equal(d.jobs.guard,false);
}
console.log('[PASS] worker defense and legacy guard/build restoration, manual disabled priorities survive profile reads');

{
  const {g,d,runner}=arena('worker');
  d.hp=38;
  d._haulCarrying={itemId:'rice',qty:3};
  tick(g,0.2);
  assert.equal(d.state,'退守反击');
  assert(runner.hp<runner.maxHp);
  assert(d.x>at(42));
  assert.deepEqual(d._haulCarrying,{itemId:'rice',qty:3});
}
{
  const {g,d,runner}=arena('worker');
  d.hp=60;
  Steward.setStewardship(g,true);
  tick(g,0.2);
  assert.equal(d.state,'退守反击');
  assert(runner.hp<runner.maxHp);
  g.enemies.surface=[];
  tick(g,0.2);
  assert.equal(d.state,'退守调息');
}
for (const status of [{mentalBreak:{name:'失神',timer:5}}, {assign:{hostResponse:'flee'}}]) {
  const {g,d,runner}=arena();
  Object.assign(d,status);
  tick(g,0.2);
  assert(d.x>at(42));
  assert.equal(runner.hp,runner.maxHp);
  assert(d.hp<d.maxHp);
}
console.log('[PASS] retreat while countering, keep cargo, regroup after contact, panic still permits escape');

{
  const {g,d,runner}=arena();
  Object.assign(d,{unitClass:'rifleman',loadout:{rifle:'army_rifle',ammo:1}});
  g.inv.ammo=18;
  tick(g,0.2);
  assert.equal(d.loadout.ammo,0);
  assert.equal(d.state,'空弹撤离');
  const afterShot=runner.hp;
  assert(afterShot<runner.maxHp);
  tick(g,0.8);
  assert(runner.hp<afterShot,'close defense without ammunition');
  assert.equal(g.inv.ammo,18);
  assert.equal(g.projectiles.length,0);
}
{
  const {g,d,runner}=arena('soldier',100);
  Object.assign(d,{unitClass:'rifleman',loadout:{rifle:'army_rifle',ammo:0}});
  Entities.updateDisciples(g,0.05);
  assert.equal(g.projectiles.length,0);
  assert.equal(runner.hp,runner.maxHp);
  assert.equal(d.atkCd,0);
}
console.log('[PASS] empty gun cannot fire, close counter uses no ammunition or stock');

for (const drafted of [true,false]) {
  const {g,d,runner}=arena();
  d.hp=35;
  d.drafted=drafted;
  const move={type:'move',x:at(45),y:at(44)};
  if(drafted) d.draftOrder=move;
  else d.moveTarget=move;
  tick(g,0.2);
  assert(d.x>at(42));
  assert.equal(drafted?d.draftOrder:d.moveTarget,move);
  assert.equal(runner.hp,runner.maxHp);
}
{
  const {g,d,runner}=arena();
  g.squadOrder='hold';
  d.hp=36;
  tick(g,0.2);
  assert(runner.hp<runner.maxHp);
  assert.equal(d.x,at(42));
  assert.equal(d.y,at(44));
}
{
  const {g,d,runner,surface}=arena('soldier',64);
  const tile=World.getTile(surface,41,44,true);
  Object.assign(tile,{ground:'ruin_wall',building:null});
  const other=Entities.createEnemy('runner_zombie',d.x+88,d.y);
  Object.assign(other,{isRaid:true,aggro:true,stunTimer:3});
  g.enemies.surface.push(other);
  runner.stunTimer=3;
  tick(g,0.3);
  assert.equal(runner.hp,runner.maxHp);
  assert(other.hp<other.maxHp,'fire at exposed attacker instead of wasting shots at a wall');
}
console.log('[PASS] manual orders keep priority and nearby walls block autonomous attacks');

for(const settings of [{isHost:false},{multiplayer:{connected:true,isHost:false}},{_isCoopIsolatedWorld:true}]) {
  const {g,d,runner}=arena();
  Object.assign(g,settings);
  tick(g,1.25);
  assert.equal(d.x,at(42));
  assert.equal(d.hp,d.maxHp);
  assert.equal(d.atkCd,0);
  assert.equal(runner.hp,runner.maxHp);
  assert.equal(g.stats.kills,0);
  g.isHost=true;
  g.multiplayer={connected:true,isHost:true};
  tick(g,2.25);
  assert(runner.hp<=0 && g.stats.kills===1);
}
console.log('[PASS] guest and isolated simulation skip disciple combat, promoted host defends once');

{
  const {g,surface:w,d}=arena('worker');
  const {ensureCoreOverhaulState}=await import('../js/coreOverhaul.js');
  ensureCoreOverhaulState(g);
  g.enemies.surface=[];
  g.timeOfDay=10;
  const helper=Sim.ensureDiscipleProfile(Entities.createDisciple(at(46),at(49),'worker','小池'),4);
  g.disciples.push(helper);
  for (let n=0;n<g.disciples.length;n++){
    const a=g.disciples[n];
    a.id='woodcutter'+n;
    a.x=at(46);a.y=at(49);
    a.workPriorities={guard:0,doctor:0,build:0,craft:0,chop:1,mine:0,farm:0,haul:2};
    a.colonyWorkPriorities={...a.colonyWorkPriorities,mine:0,haul:2,grow:0};
    a.trait={};a.traits=[];
  }
  for(let x=29;x<=61;x++) for(let y=32;y<=62;y++) {
    const t=World.getTile(w,x,y,true);
    Object.assign(t,{ground:x>=46&&x<=49&&y>=50&&y<=52?'water':'grass',
      resource:null,rock:null,building:null,buildingPartOf:null,ruin:null,crop:null,tilled:false,megaFootprint:null});
  }
  const fruit=[46,42].map(x=>World.getTile(w,x,54,false));
  for (const t of fruit) t.resource={type:'berry_bush',hp:18,maxHp:18,forage:true};
  Entities.updateDisciples(g,.05);
  assert.deepEqual([d._aiTask?.tx,helper._aiTask?.tx],[46,42]);
  let detoured=false,sawDrop=false,sawCarry=false;
  for(let n=0;n<850 && !(g.inv.rice>=4);n++){
    g.elapsed+=.05;g.simElapsed+=.05;
    Entities.updateDisciples(g,.05);
    Entities.updateLootDrops(g,.05);
    for(const a of g.disciples) {
      assert.equal(World.isTileBlocked(w,Math.floor(a.x/32),Math.floor(a.y/32),false,false,false),false);
      if (a._haulCarrying?.itemId==='rice') sawCarry=true;
    }
    if (d.x<46*32 && d.y<53*32) detoured=true;
    if (g.lootDrops.some(v=>v.itemId==='rice')) sawDrop=true;
  }
  assert(detoured&&sawDrop&&sawCarry,JSON.stringify({detoured,sawDrop,sawCarry}));
  assert.equal(g.inv.rice,4);
  assert.ok(fruit.every(t=>!t.resource));
}
console.log('[PASS] Two workers reserve different berry bushes, round the river and carry both lots home');

import { recordInjury,updateInfirmary,requestAid,nearestInjury,urgentBearing } from '../js/infirmary.js';
import { serializeExtensions,hydrateExtensions } from '../js/saveMigrator.js';
import { getNetCommand,getSyncChannel } from '../js/coreRegistry.js';
import { ensureCoreOverhaulState,storedUnits,reconcilePocketAndStorage } from '../js/coreOverhaul.js';

function critical() {
  const {g,d,runner,surface}=arena('worker',18);
  Object.assign(d,{hp:1,shield:0,atkCd:10});
  Object.assign(runner,{dmg:999,atkCd:0});
  for(let i=0;i<8&&d.hp>0;i++) Entities.updateCombatAndEnemies(g,.05);
  g.enemies.surface=[];
  assert.equal(d.hp,0);
  assert.equal(g.infirmary.rows.length,1);
  assert.equal(g.infirmary.rows[0].left,42);
  assert.equal(d._keepsakeSettledLifeId,undefined);
  return {g,d,surface};
}
function dressings(g,n,pack=n){
  g.inv.bandage=n;
  ensureCoreOverhaulState(g).pocket.bandage=pack;
  reconcilePocketAndStorage(g);
}
function bed(w,x=40,y=46){
  const t=World.getTile(w,x,y);
  Object.assign(t,{resource:null,rock:null,ground:'grass',building:{id:'med_bed',hp:180}});
  World.syncBuildingIndexForTile(w,t);
  return t;
}
function recover(g,n){
  for(let i=0;i<Math.ceil(n*20);i++)Entities.updateDisciples(g,.05);
}
{
  const {g,d}=critical();
  dressings(g,1);
  assert.ok(recordInjury(g,d));
  assert.equal(g.infirmary.rows.length,1);
  const msg=nearestInjury(g);
  assert.equal(msg.item,'bandage');
  g.player.x+=100;
  assert.equal(nearestInjury(g),null);
  assert.ok(urgentBearing(g).urgent);
  assert.equal(requestAid(g,msg).ok,false);
  assert.equal(g.inv.bandage,1);
  g.player.x-=100;
  assert.ok(requestAid(g,msg).ok);
  assert.equal(g.inv.bandage,0);
  assert.equal(requestAid(g,msg).ok,false);
  recover(g,4);
  assert.equal(d.hp,0);
  assert.equal(g.infirmary.rows[0].mode,'rest');
  const save=JSON.parse(JSON.stringify(serializeExtensions(g)));
  const resume=arena().g;
  resume.disciples=[structuredClone(d)];
  resume.enemies.surface=[];
  hydrateExtensions(resume,save);
  assert.deepEqual(resume.infirmary,g.infirmary);
  recover(resume,20);
  assert.equal(resume.infirmary.treated,1);
  assert.equal(resume.infirmary.rows.length,0);
  assert.ok(resume.disciples[0].hp>0);
  assert.equal(resume.disciples[0]._keepsakeSettledLifeId,undefined);
}
{
  const {g,d}=critical();
  g.inv.lingzhi=2;
  ensureCoreOverhaulState(g).pocket.lingzhi=2;
  reconcilePocketAndStorage(g);
  assert.equal(nearestInjury(g).item,'lingzhi');
  assert.ok(requestAid(g,nearestInjury(g)).ok);
  assert.equal(g.inv.lingzhi,0);
  assert.equal(d.hp,0);
}
console.log('[PASS] Real lethal blow, field medicine, range, repeat action and convalescence after loading');
{
  const {g,d,surface}=critical();
  const t=bed(surface);
  d.infected=30;
  dressings(g,1,1);
  recover(g,.5);
  assert.equal(g.infirmary.rows[0].mode,'field','bed cannot take the last carried bandage');
  dressings(g,3,1);
  const other=Sim.ensureDiscipleProfile(Entities.createDisciple(at(41),at(45),'worker','柳青'),4);
  g.disciples.push(other);
  other.hp=0;
  assert.ok(recordInjury(g,other));
  recover(g,3);
  assert.deepEqual(g.infirmary.rows.map(r=>r.mode),['rest','field']);
  assert.equal(g.inv.bandage,2);
  assert.equal(storedUnits(g,'bandage'),1);
  recover(g,9);
  assert.equal(d.infected,0);
  assert.ok(d.hp>=d.maxHp*.89);
  assert.equal(g.infirmary.rows.length,1);
  assert.equal(g.inv.bandage,1);
  t.building.hp=0;
  recover(g,10);
  assert.equal(other.hp,0);
  recover(g,10);
  assert.ok(other.hp>0);
  assert.equal(g.infirmary.treated,2);
  assert.equal(g.inv.bandage,1);
}
{
  const {g,d}=critical();
  g.activeLayer='cavern';
  updateInfirmary(g,50,()=>assert.fail());
  assert.equal(g.infirmary.rows[0].left,42);
  g.activeLayer='surface';
  recover(g,41);
  assert.equal(d._keepsakeSettledLifeId,undefined);
  recover(g,2);
  assert.equal(d._keepsakeSettledLifeId,d.lifeId);
  assert.equal(g.infirmary.lost,1);
  assert.equal(recordInjury(g,d),false);
  recover(g,2);
  assert.equal(g.infirmary.lost,1);
}
console.log('[PASS] One bed admits one patient, honors pocket protection, and commits a death exactly once on timeout');
{
  const {g,d}=critical();
  dressings(g,3);
  const cmd=getNetCommand('infirmary:aid');
  const channel=getSyncChannel('infirmary');
  const role={isRemoteGuest:true,actorId:'near'};
  const p={seq:1,item:'bandage',_escrowSummary:[{itemId:'bandage',quantity:1}]};
  const peer={x:d.x,y:d.y,hp:100,layer:'surface',playerId:'near'};
  g.multiplayer={connected:true,isHost:true,remotePlayers:[peer]};
  const guest={multiplayer:{connected:true,isHost:false},activeLayer:'surface',disciples:[structuredClone(d)],worlds:g.worlds,player:peer};
  channel.hydrateGuest(guest,channel.serializeHost(g));
  assert.equal(recordInjury(guest,guest.disciples[0]),false);
  assert.equal(cmd.executeHost(guest,p,role).reason,'host_only');
  assert.equal(cmd.executeHost(g,{...p,_escrowSummary:[]},role).ok,false);
  peer.x+=300;
  assert.equal(cmd.executeHost(g,p,role).ok,false);
  peer.x-=300;peer.layer='cavern';
  assert.equal(cmd.executeHost(g,p,role).ok,false);
  peer.layer='surface';
  assert.ok(cmd.executeHost(g,p,role).ok);
  assert.equal(cmd.executeHost(g,p,role).ok,false);
  assert.equal(g.inv.bandage,3);
  channel.hydrateGuest(guest,channel.serializeHost(g));
  guest.multiplayer.isHost=true;
  guest._coopSaveIsolated=true;
  guest.disciples[0].hp=guest.disciples[0].maxHp;
  channel.onHostMigrate(guest,true);
  updateInfirmary(guest,.05,()=>assert.fail());
  assert.equal(guest.disciples[0].hp,0);
  for(let i=0;i<600;i++)updateInfirmary(guest,.05,()=>assert.fail());
  assert.equal(guest.infirmary.treated,1);
  assert.equal(guest._coopSaveIsolated,true);
}
console.log('[PASS] Two rescuers, exact guest payment, wrong layer, stale attempt and promoted host');

for (const origin of ['guard','assist','old','remote']) {
  const {g,runner}=arena();
  runner.hp=runner.maxHp=64;
  if(origin==='assist'||origin==='old'){
    Entities.damageEnemy(g,runner,8,'#fff',g.player.x,g.player.y,{fromPlayer:true});
    if(origin==='old')runner._aidSeconds=0;
  }else if(origin==='remote')Entities.damageEnemy(g,runner,8,'#fff',0,0,{fromCoop:true});
  const hitBefore=g.hitstopTimer||0;
  Entities.damageEnemy(g,runner,150,'#fff',g.player.x,g.player.y,{fromDefender:true});
  assert.equal(g.stats.kills,1);
  assert.equal(g.bestiaryKills.runner_zombie,1);
  const indirect=origin==='guard'||origin==='old';
  assert.equal(g.stats.guardKills||0,indirect?1:0);
  assert.equal(g.player.comboStreakCount||0,indirect?0:1);
  assert.equal(g.player.cult>0,!indirect);
  assert.equal(g.hitstopTimer||0,hitBefore);
}
console.log('[PASS] Independent guard kills keep the bestiary, only assisted hits earn a streak and cultivation');
{
  const {g,runner,surface}=arena();
  g.disciples=[];
  const tile=World.getTile(surface,44,44);
  tile.building={id:'tesla_turret',hp:180};
  World.syncBuildingIndexForTile(surface,tile);
  g.power={poweredDefense:true};
  const other=Entities.createEnemy('runner_zombie',runner.x-36,runner.y,1);
  g.enemies.surface.push(other);
  Object.assign(runner,{hp:76,maxHp:76,burnTimer:2});
  Object.assign(other,{hp:60,maxHp:60,isRaid:true});
  const fox={id:'wild',speciesId:'spirit_sheep',hp:22,maxHp:22,x:runner.x,y:runner.y+12};
  g.beasts.push(fox);
  Entities.updateCombatAndEnemies(g,.05);
  assert.equal(fox.hp,22);
  assert.equal(g.stats.guardKills,2);
  assert.equal(g.player.cult,0);
  assert.equal(g.hitstopTimer||0,0);
}
console.log('[PASS] Automated thunder reactions avoid wildlife, personal rewards and hit pauses');
