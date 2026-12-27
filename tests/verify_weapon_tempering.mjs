import assert from 'node:assert/strict';
import { EQUIPMENT, ITEMS, ENEMY_TYPES, TECHS } from '../js/config.js';
import * as Entities from '../js/entities.js';
import { buildFullBestiaryEntries } from '../js/visualUiCodex.js';
import '../js/visualUiOverhaul.js';
import { TEMPERINGS, temperQuote, temperWeapon, isTempered } from '../js/duelForge.js';
import { dispatchNetCommand } from '../js/coreRegistry.js';
import { hydrateExtensions, serializeExtensions } from '../js/saveMigrator.js';
import { techniqueCue } from '../js/duel.js';
import { drawFieldShot, drawDuelCue } from '../js/armoryArt.js';

import * as MP from '../js/multiplayer.js';
import * as Net from '../js/netAuthority.js';
const origin = 24 * 32 + 16;
function arena() {
  const w=64,h=64;
  const surface = { w,h,width:w,height:h,spawnX:24,spawnY:24,layer:'surface',_buildingCoords:new Set(),
    tiles:Array.from({length:h},(_,y)=>Array.from({length:w},(_,x)=>({x,y,ground:'grass',terrain:'grass'}))) };
  return {
    running:true, elapsed:12, simElapsed:12, day:4, era:4, noiseLevel:1, activeLayer:'surface',
    worlds:{surface}, enemies:{surface:[]}, projectiles:[], effects:[], telegraphs:[], lootDrops:[],
    disciples:[], beasts:[], activePolicies:[], starterCrates:[], _cavernBossChecked:true,
    stats:{ kills:0 }, ownedEquip:['wood_sword'], unlockedTechs:TECHS.map(d=>d.id),
    inv:Object.fromEntries(Object.keys(ITEMS).map(k=>[k,1000])), ITEMS,
    player:{x:origin,y:origin,realm:0,cult:0,qi:60,maxQi:100,hp:1000,maxHp:1000,
      hunger:100,sanity:100,weapon:'wood_sword',armor:'cloth_robe',facing:0,atkCd:0},
    getCurrentWorld(){return this.worlds[this.activeLayer];},
    getCurrentEnemies(){return this.enemies[this.activeLayer];},
    hasTech(id){return this.unlockedTechs.includes(id);}, hasPolicy(){return false;},
    addItem(id,n){this.inv[id]=(this.inv[id]||0)+n;},isUnlocked(){return true;},
    audio:{play(){}},ui:{updateHud(){}},toast(){},spawnFloat(){},spawnParticles(){},
    addLog(){},addScreenShake(){},syncBackpack(){},triggerPlayerAction(){},
  };
}

function dummy(g,x,y=0,id='zombie') {
  const en=Entities.createEnemy(id,origin+x,origin+y,1);
  Object.assign(en,{hp:5000,maxHp:5000,stunTimer:100,aggro:true});
  g.getCurrentEnemies().push(en);
  return en;
}
function tick(g,seconds,fps=60) {
  for(let i=0;i<Math.round(seconds*fps);i++) {
    g.simElapsed+=1/fps;
    g.elapsed+=1/fps;
    Entities.updateCombatAndEnemies(g,1/fps);
  }
}
function attack(g,id,x=180,y=0) {
  Object.assign(g.player,{weapon:id,atkCd:0});
  assert.equal(Entities.playerAttack(g,origin+x,origin+y),true,'attack '+id);
}


function finish(g,id,x=100) {
  Object.assign(g.player,{comboCount:1,comboTimer:0.5});
  attack(g,id,x);
}
function make(g,id) {
  assert(dispatchNetCommand(g,'armory:forge_equip',{id}).ok,'forge '+id);
  assert(temperWeapon(g,id).ok,'temper '+id);
}
function seeded(callback) {
  const random=Math.random;
  try { Math.random=()=>0.5; callback(); }
  finally { Math.random=random; }
}

const book=buildFullBestiaryEntries();
for (const [id,def] of Object.entries(TEMPERINGS)) {
  const g=arena(),entry=book.find(row=>row.id===def.source);
  assert.equal(entry.temperId,id);
  assert(entry.dropTable.some(t=>def.cost[t.itemId] && t.chancePct===100));
  assert(ENEMY_TYPES[def.source].loot.some(([k])=>def.cost[k]));
  for (const material of Object.keys(def.cost)) assert(ITEMS[material]);
  g.ownedEquip=[];
  assert.equal(temperWeapon(g,id).reason,'weapon_required');
  assert(dispatchNetCommand(g,'armory:forge_equip',{id}).ok);
  if(EQUIPMENT.weapons[id].reqTech) {
    const old=g.unlockedTechs; g.unlockedTechs=[];
    assert.equal(temperWeapon(g,id).reason,'tech_locked');
    g.unlockedTechs=old;
  }
  const missing=Object.keys(def.cost).at(-1);
  g.inv[missing]=def.cost[missing]-1;
  const blocked={...g.inv};
  assert.equal(temperWeapon(g,id).reason,'materials');
  assert.deepEqual(g.inv,blocked);
  g.inv[missing]+=1;
  const paid={...g.inv};
  for(const [k,n] of Object.entries(def.cost)) paid[k]-=n;
  assert.equal(temperQuote(g,id).reason,null);
  assert.equal(temperWeapon(g,id)._mode,'solo');
  assert(isTempered(g,id));
  assert.deepEqual(g.inv,paid);
  assert.equal(temperWeapon(g,id).reason,'already_tempered');
  assert.deepEqual(g.inv,paid);
}
{
  const g=arena(),id='wood_sword';
  assert.equal(temperWeapon(g,'__proto__').reason,'invalid_weapon');
  assert.equal(temperWeapon(g,'spirit_stone').reason,'invalid_weapon');
  g.isHost=false;
  assert.equal(temperWeapon(g,id).reason,'host_only');
  g.multiplayer={connected:true,isHost:false,playerId:'student',_awaitingGuestWorld:true};
  assert.equal(temperWeapon(g,id).reason,'world_not_ready');
  g.multiplayer._awaitingGuestWorld=false;
  g.coreOverhaul={pocket:{spirit_ore:2,scrap:4,wood:3}};
  g.worlds.surface.spawnX=1;
  const before={...g.inv};
  assert.equal(temperWeapon(g,id).reason,'materials');
  assert.deepEqual(g.inv,before);
  g.coreOverhaul.pocket.wood=4;
  const result=dispatchNetCommand(g,'armory:temper',{id,cost:{},source:'free',qty:-1});
  assert(result.ok && result._mode==='actor');
  assert.equal(g.inv.wood,before.wood-4);
  assert.equal(g.inv.spirit_ore,before.spirit_ore-2);
  assert.equal(g.inv.scrap,before.scrap-4);
  assert(!g.coreOverhaul.pocket.wood);
  assert.equal(g.coreOverhaul.stored.wood,g.inv.wood);
  g.weaponTempering.forged_injection=true;
  const ext=serializeExtensions(g);
  const recovered=arena();
  hydrateExtensions(recovered,ext);
  assert.deepEqual(recovered.weaponTempering,{wood_sword:true});
  assert(isTempered(recovered,id));
  hydrateExtensions(recovered,{});
  assert(!isTempered(recovered,id));
}
console.log('[PASS] seven real hunts and temperings, no partial or repeat spend, personal ledger and clean save hydration');

const shot=(g,dx,mod={})=>{
  const obj={from:'enemy',x:g.player.x+dx,y:g.player.y,vx:-Math.sign(dx)*130,vy:0,life:1.5,dmg:14,...mod};
  g.projectiles.push(obj);
  return obj;
};
const damage=en=>Math.round(en.maxHp-en.hp);
for(const fps of [30,60,120]) seeded(()=>{
  for (const forged of [false,true]) {
    const g=arena();
    if (forged) make(g,'wood_sword');
    finish(g,'wood_sword');
    const rear=shot(g,-49),bomb=shot(g,50,{splash:45}),reflected=shot(g,45,{reflected:true});
    for(let j=0;j<4;j++) shot(g,46+j*3);
    tick(g,0.12,fps);
    assert(g.projectiles.includes(rear));
    assert(g.projectiles.includes(bomb));
    assert(g.projectiles.includes(reflected));
    assert.equal(g.projectiles.filter(pr=>pr.from==='enemy').length,forged?4:6);
  }
  {
    const g=arena(),id='steel_sword';
    make(g,id);
    const near=dummy(g,64), shield=dummy(g,145,0,'shield_sentinel'),back=dummy(g,202),miss=dummy(g,146,32);
    Object.assign(shield,{facing:Math.PI,shieldUp:true,shieldCycle:10});
    attack(g,id);
    assert(!g.projectiles.length);
    finish(g,id);
    const once=damage(near);
    assert(g.projectiles.some(p=>p.art==='edge'));
    tick(g,.65,fps);
    assert.equal(damage(near),once,'no simultaneous melee and wave damage');
    assert(shield.shredTimer>2 && damage(shield)>0);
    assert(damage(back)>0 && damage(miss)===0);
  }
  {
    const g=arena(),id='flame_blade';
    make(g,id);
    const center=dummy(g,55),inside=dummy(g,55,50),far=dummy(g,55,84);
    center.burnTimer=1;
    finish(g,id);
    assert.equal(g.projectiles.filter(p=>p.art==='ember').length,1);
    const direct=damage(inside),outside=damage(far);
    tick(g,.34,fps);
    assert(damage(inside)>direct+20);
    assert(damage(far)<outside+10);
    tick(g,.47,fps);
    assert(damage(far)>outside+30);
    assert.equal(g.projectiles.length,0);
  }
  {
    const g=arena(),id='rune_pistol';
    make(g,id);
    const target=dummy(g,147),side=dummy(g,147,55);
    attack(g,id,147);
    tick(g,.45,fps);
    const first=damage(target);
    assert.equal(techniqueCue(target).art,'brand');
    attack(g,id,147);
    tick(g,.45,fps);
    assert.equal(damage(target),2*first,'straight shots do not pop');
    g.player.y-=86;
    attack(g,id,147);
    tick(g,.5,fps);
    assert.equal(damage(target),first*3+Math.round(first*1.55));
    assert.equal(damage(side),Math.round(first*.85));
    assert(!techniqueCue(target));
    attack(g,id,147);
    tick(g,3.1,fps);
    assert(!techniqueCue(target),'seal expires in combat time');
  }
  {
    const g=arena(),id='spirit_rifle';
    make(g,id);
    const low=dummy(g,180,112),mid=dummy(g,180),high=dummy(g,180,-112);
    attack(g,id,180,112);
    tick(g,.49,fps);
    const primary=damage(low);
    assert.equal(damage(mid),0);
    attack(g,id,180,-112);
    tick(g,.82,fps);
    assert.equal(damage(high),primary);
    assert.equal(damage(low),primary+Math.round(primary*0.68));
    assert.equal(damage(mid),Math.round(primary*0.68));
    assert(mid.slowTimer>0 && low.slowTimer>0);
    assert.equal(techniqueCue(high).art,'arc');
    assert(!techniqueCue(low));
  }
  {
    const g=arena(),id='flying_sword';
    make(g,id);
    const middle=dummy(g,150),edge=dummy(g,75,42),back=dummy(g,246);
    attack(g,id,150);
    tick(g,.15,fps);
    const ys=g.projectiles.map(pr=>pr.y);
    assert(Math.max(...ys)-Math.min(...ys)>70);
    tick(g,.75,fps);
    assert(damage(edge)>0);
    assert.equal(damage(middle),damage(edge)*3);
    assert.equal(damage(back),damage(edge));
    assert(middle.frostSlowTimer>0);
  }
  for(const forged of [false,true]) {
    const g=arena(),id='quantum_saber';
    if (forged) make(g,id);
    const target=dummy(g,160),left=dummy(g,142,-63),right=dummy(g,142,63),rear=dummy(g,218);
    attack(g,id,160);
    assert.equal(g.projectiles.length,1);
    tick(g,.4,fps);
    assert.equal(damage(left)+damage(right),0);
    const lead=damage(target);
    assert(lead>0);
    tick(g,.32,fps);
    assert.equal(damage(left),Math.round(lead*.7));
    assert.equal(damage(right),damage(left));
    tick(g,.5,fps);
    assert.equal(damage(rear),forged?damage(left):0);
    assert.equal(damage(target),lead+(forged?2:1)*damage(left),'at most one cut per axis');
    assert.equal(g.projectiles.length,0);
  }
});
console.log('[PASS] actual parry, piercing edge, embers, crossfire, arc, convergence and delayed axes at 30/60/120 FPS');

{
  const noop=()=>{};
  let images=0, geometry=0;
  const ctx=new Proxy({drawImage(){images++;},arc(){geometry++;},lineTo(){geometry++;}},
    {get:(obj,k)=>k in obj?obj[k]:noop});
  const sprites={items:new Proxy({},{get:()=>({width:32,height:32})})};
  for (const art of ['ward','edge','brand','arc','ember','triad','fault','cut','link']) {
    const pr={art,from:'player',x:80,y:60,originX:5,originY:7,angle:0,life:1,maxLife:1,capacity:2,
      radius:34,vx:200,vy:0,weaponId:'wood_sword'};
    assert(drawFieldShot(ctx,sprites,pr,0));
  }
  assert(images>=8 && geometry>0);
  const g=arena(),target=dummy(g,85);
  attack(g,'rune_pistol',85);
  tick(g,.32);
  const before=images;
  drawDuelCue(ctx,sprites,target,origin,32,0);
  assert.equal(images,before+1);
}
console.log('[PASS] in-world weapon graphics, sight marker and directional guide');

function role(host) {
  const g=arena();
  g.isHost=host;
  g.sent=[];
  g.multiplayer={connected:true,isHost:host,playerId:host?'lead':'wing',hostId:'lead',
    sendAuthorityAction(kind,payload){ g.sent.push({kind,payload});return true; }};
  Net.initNetAuthority(g);
  return g;
}
{
  const host=role(true),guest=role(false);
  const foe=dummy(host,42,0,'runner_zombie');
  foe.hp=1;
  const snapshot=Net.buildEnemySyncPayload(host,{layers:['surface']});
  assert.equal(Net.applyGuestEnemySync(guest,{playerId:'lead',payload:snapshot}),1);
  const mirror=guest.getCurrentEnemies()[0];
  assert.equal(mirror.netId,foe.netId);
  let hit;
  guest._onEnemyDamagedForCoop=(target,dealt,layer,meta)=>{hit={netId:target.netId,dealt,layer,killed:meta.killed};};
  attack(guest,'wood_sword',42);
  tick(guest,.12);
  assert.equal(hit.netId,foe.netId);
  assert.equal(hit.layer,'surface');
  assert(hit.killed);
  assert.equal(guest.lootDrops.length,0);
  assert.equal(guest.stats.kills,0);
  assert.equal(guest.player.cult,0);
  assert.equal(Entities.settleCoopEnemyDeath(guest,mirror,'surface'),false);
  assert.equal(Entities.settleCoopEnemyDeath(host,foe,'surface'),false);
  foe.hp=0;
  assert.equal(Entities.settleCoopEnemyDeath(host,foe,'surface'),true);
  assert.equal(Entities.settleCoopEnemyDeath(host,foe,'surface'),false);
  tick(host,.2);
  assert.equal(host.stats.kills,1);
  const battle=host.sent.filter(a=>a.kind==='coop_drop_spawn').map(a=>a.payload);
  assert.deepEqual(Object.fromEntries(battle.map(d=>[d.itemId,d.qty])),{scrap:2,spirit_ore:1});
  assert.equal(battle.length,2);
  assert(host.lootDrops.every(d=>d.itemId==='credits'));
  assert.equal(host.lootDrops.reduce((s,d)=>s+d.qty,0),12);
  const drop=battle[0],before=guest.inv[drop.itemId],held=host.inv[drop.itemId];
  assert(drop.meta.combat && drop.meta.delay===940);
  const arrived=Net.handleCoopDropSpawn(guest,{playerId:'lead',payload:drop}).drop;
  assert.equal(Net.canClaimCombatDrop(guest,arrived,arrived.ts+400).reason,'dropping');
  assert(Net.canClaimCombatDrop(guest,arrived,arrived.ts+1200).ok);
  const ack={drop,dropId:drop.dropId,winnerPlayerId:'wing',accepted:true};
  assert(Net.handleCoopDropClaimAck(guest,ack).granted);
  assert(!Net.handleCoopDropClaimAck(guest,ack).granted);
  assert(!Net.handleCoopDropClaimAck(host,ack).granted);
  assert.equal(host.inv[drop.itemId],held);
  assert.equal(guest.inv[drop.itemId],before+drop.qty);
  assert(!dispatchNetCommand(guest,'combat:publish',{itemId:'iron',qty:1,x:5,y:5,layer:'surface'}).ok);
}
{
  const host=arena(),guest=arena(),layer='cavern_z3';
  for (const g of [host,guest]) {
    g.worlds.surface.seed=12761;
    g.worlds[layer]={...g.worlds.surface,layer,isCavern:true};
    g.enemies[layer]=[];
    g.isHost=g===host;
    g.sent=[];
    const mp=MP.initMultiplayer(g);
    Object.assign(mp,{connected:true,active:true,isHost:g.isHost,playerId:g.isHost?'lead':'wing',
      hostId:'lead',worldId:'cross-layer',worldSeed:12761,
      _ws:{readyState:1,send(raw){ g.sent.push({...JSON.parse(raw),playerId:mp.playerId}); }}});
  }
  guest.activeLayer=layer;
  const monster=Entities.createEnemy('magma_crab',origin+42,origin,1);
  monster.hp=1;
  host.enemies[layer]=[monster];
  const snapshot=Net.buildEnemySyncPayload(host,{layers:[layer]});
  assert.equal(Net.applyGuestEnemySync(guest,{playerId:'lead',payload:snapshot}),1);
  attack(guest,'wood_sword',42);
  tick(guest,.12);
  const hit=guest.sent.find(a=>a.kind==='enemy_hit');
  assert(hit?.payload.killed);
  assert.equal(hit.payload.layer,layer);
  assert.equal(hit.payload.netId,monster.netId);
  assert.equal(guest.lootDrops.length,0);
  assert.equal(guest.stats.kills,0);
  MP.handleIncomingCoopMessage(host,{...hit,payload:{...hit.payload,layer:'surface'}});
  MP.handleIncomingCoopMessage(host,{...hit,payload:{...hit.payload,worldSeed:9999}});
  assert.equal(monster.hp,1);
  MP.handleIncomingCoopMessage(host,hit);
  assert.equal(monster.hp,0);
  assert.equal(host.activeLayer,'surface');
  const drops=host.sent.filter(a=>a.kind==='coop_drop_spawn');
  assert(drops.some(a=>a.payload.layer===layer && a.payload.itemId==='adamantine_ore'));
  assert(drops.every(a=>a.layer===layer && a.payload.layer===layer && a.payload.meta?.combat));
  MP.handleIncomingCoopMessage(host,hit);
  assert.equal(host.sent.filter(a=>a.kind==='coop_drop_spawn').length,drops.length);
  assert.equal(host.lootDrops.length,0);
  assert(!Entities.settleCoopEnemyDeath(host,monster,layer));
  assert.deepEqual(Object.fromEntries(drops.map(a=>[a.payload.itemId,a.payload.qty])),{iron:2,coal:3,adamantine_ore:1});
  for(const d of drops) {
    MP.handleIncomingCoopMessage(guest,d);
    MP.handleIncomingCoopMessage(guest,d);
  }
  assert.equal(guest._netAuthority.activeDrops.size,drops.length);
  assert.equal(guest.lootDrops.length,0);
  const special=Entities.createEnemy('zombie',origin,origin,1);
  Object.assign(special,{hp:0,isRiftEnemy:true});
  host.enemies.surface.push(special);
  assert(!Entities.settleCoopEnemyDeath(host,special,'surface'));
  assert(!special._deathSettled);
  tick(host,.1);
  assert(special._deathSettled);
  assert(host.lootDrops.some(d=>d.itemId==='scrap'));
}
{
  const host=role(true);
  host.multiplayer.sendAuthorityAction=()=>false;
  const monster=dummy(host,50,0,'runner_zombie');
  monster.hp=0;
  tick(host,.1);
  assert.equal(host._netAuthority.activeDrops.size,0);
  assert.equal(host.lootDrops.filter(d=>d.itemId==='scrap').reduce((a,d)=>a+d.qty,0),2);
  assert.equal(host.lootDrops.filter(d=>d.itemId==='spirit_ore').reduce((a,d)=>a+d.qty,0),1);
}
console.log('[PASS] mirrored kills cannot mint loot, host cross-layer settlement, private rifts, failed sends and single-winner claims');
