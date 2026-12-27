import assert from 'node:assert/strict';
import { ITEMS, TECHS } from '../js/config.js';
import * as Entities from '../js/entities.js';
import { initBossPatternState, encounterPattern, getActiveBossTelegraphs, updateBossPattern } from '../js/bossPatterns.js';
import { buildFullBestiaryEntries } from '../js/visualUiCodex.js';

import { getEntityBuffModifiers, tickEntityBuffs } from '../js/coreRegistry.js';
import { buildEnemySyncPayload, applyGuestEnemySync } from '../js/netAuthority.js';
import { cueFor, tickDuel, withinStrike } from '../js/duel.js';
import { drawDuelCue } from '../js/armoryArt.js';
const origin = 24 * 32 + 16;
function arena() {
  const w=64,h=64;
  const surface = { w,h,width:w,height:h,spawnX:1,spawnY:1,layer:'surface',_buildingCoords:new Set(),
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
  Object.assign(en,{hp:5000,maxHp:5000,stunTimer:0,aggro:true});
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

function start(g,id,kind,{distance=96,phase=1}={}) {
  const b=dummy(g,-distance,0,id);
  b.phase=phase;
  b.isBoss=true;
  Object.assign(initBossPatternState(b),{cooldown:0, phase});
  updateBossPattern(g,b,g.player,1/60,{forcePattern:kind});
  assert.equal(b.bossPattern.activeMove.kind,kind);
  return b;
}
function lastBeat(b,t=0.2) {
  b.bossPattern.activeMove.timer=b.bossPattern.telegraph.timer=t;
}
function release(g,b,opts={}) {
  const attack=b.bossPattern.activeMove;
  let event;
  for(let i=0;i<100 && b.bossPattern.activeMove===attack && b.bossPattern.state==='windup';i++) {
    event=updateBossPattern(g,b,g.player,1/60,opts);
  }
  assert(event?.event);
  return event;
}
function frame(g,count=1,fps=60) {
  for (let i=0;i<count;i++) {
    g.elapsed+=1/fps;
    Entities.updatePlayer(g,1/fps);
    Entities.updateCombatAndEnemies(g,1/fps);
  }
}
function runDash({time=0.19,dy=0,move=160,fps=60}={}) {
  const g=arena(),en=dummy(g,-96,0,'runner_zombie');
  en._techCooldown=0;
  tick(g,1/60);
  assert(en._tell);
  en._tell.timer=time;
  g.player.y+=dy;
  assert.equal(Entities.playerQiDash(g,move ? origin : origin+200,origin+move),true);
  frame(g,Math.ceil(fps*0.13),fps);
  return {g,en};
}

for(const fps of [30,60,120]) {
  const {g,en}=runDash({fps});
  assert.equal(cueFor(en),'duel_riposte');
  assert(g.player.qi>=54 && g.player.qi<55);
  frame(g,Math.ceil(fps*0.11),fps);
  assert(!en._tell && en._recovery>0);
  Entities.damageEnemy(g,en,4,'#fff',0,0,{fromPlayer:true,isChain:true});
  assert.equal(cueFor(en),'duel_riposte','an automatic hit is not a counter');
  const other=dummy(g,240,0,'zombie');
  Entities.damageEnemy(g,other,10,'#fff',0,0,{fromPlayer:true,directStrike:true});
  assert.equal(other.hp,4990);
  const oldHP=en.hp;
  en.shieldHp=50;
  Entities.damageEnemy(g,en,50,'#fff',0,0,{fromPlayer:true,directStrike:true});
  assert.equal(cueFor(en),'duel_riposte','shield absorption cannot steal a counter');
  Entities.damageEnemy(g,en,10,'#fff',0,0,{fromPlayer:true,directStrike:true});
  assert.equal(oldHP-en.hp,16);
  Entities.damageEnemy(g,en,10,'#fff',0,0,{fromPlayer:true,directStrike:true});
  assert.equal(oldHP-en.hp,26);
  assert.equal(cueFor(en),null);
}
{
  const {en}=runDash({time:0.35});
  assert.notEqual(cueFor(en),'duel_riposte');
  const claws=arena(),crab=dummy(claws,-95,0,'magma_crab');
  crab._techCooldown=0;
  tick(claws,1/60);
  crab._tell.timer=0.19;
  claws.player.y-=56;
  assert(Entities.playerQiDash(claws,origin,origin+128));
  frame(claws,9);
  assert.notEqual(cueFor(crab),'duel_riposte','crossing into the other claw is not an escape');
  const outside=runDash({dy:20});
  assert.notEqual(cueFor(outside.en),'duel_riposte');
  const {g,en:marked}=runDash();
  tickDuel(g,1.26);
  assert.notEqual(cueFor(marked),'duel_riposte');
}
{
  const {g,en}=runDash();
  frame(g,7);
  attack(g,'bamboo_spear',en.x-origin,en.y-origin);
  assert(en.hp<=4950 && !cueFor(en),'a normal thrust uses the mark');
}
{
  const {g,en}=runDash();
  frame(g,7);
  attack(g,'river_sling',en.x-origin,en.y-origin);
  assert.equal(cueFor(en),'duel_riposte');
  frame(g,30);
  assert(en.hp<5000 && !cueFor(en),'a newly fired projectile uses the mark');
}
console.log('[PASS] real dash, late exit, single target, shield, follow-up timing and melee/ranged counters at 30/60/120 FPS');

for(const [weapon,kind,distance,breaks,turn] of [
  ['bamboo_spear','line_charge',100,true],
  ['bamboo_spear','line_charge',48,false],
  ['bamboo_spear','cone_breath',100,false],
  ['mountain_hammer','slam_circle',54,true],
  ['mountain_hammer','slam_circle',92,false],
  ['riot_shield_baton','cone_breath',60,true],
  ['riot_shield_baton','slam_circle',60,false],
  ['twin_daggers','cone_breath',54,true,true],
  ['twin_daggers','cone_breath',54,false],
  ['wood_sword','ring_barrage',50,true],
]) {
  const g=arena(),b=start(g,'boss_bronze',kind,{distance});
  lastBeat(b);
  if(turn) { b.facing=Math.PI; b.bossPattern.activeMove.angle=b.bossPattern.telegraph.angle=Math.PI; }
  if(weapon==='wood_sword') Object.assign(g.player,{comboCount:1,comboTimer:0.7});
  assert.equal(cueFor(b),'duel_opening');
  attack(g,weapon,-distance);
  assert.equal(b.staggerTimer>0,breaks,weapon+' '+kind+' '+distance);
  if(breaks) {
    assert.equal(b.bossPattern.telegraph,null);
    assert.equal(getActiveBossTelegraphs(g).length,0);
    assert.equal(b.staggerTimer,1.15);
    for(let i=0;i<80;i++) updateBossPattern(g,b,g.player,1/60);
    b.stunTimer=0;
    b.bossPattern.cooldown=0;
    updateBossPattern(g,b,g.player,1/60,{forcePattern:kind});
    lastBeat(b);
    assert.equal(cueFor(b),kind==='ring_barrage' ? null : 'duel_step');
    attack(g,weapon,-distance);
    assert.equal(b.bossPattern.state,'windup','a second cast resists chain interruption');
  }
}
{
  const g=arena(),b=start(g,'boss_bronze','cone_breath',{distance:55});
  const hp=b.hp;
  attack(g,'twin_daggers',100);
  assert.equal(b.hp,hp,'aiming away no longer turns a frontal whiff into a backstab');
  attack(g,'twin_daggers',-55);
  const front=hp-b.hp;
  b.facing=Math.PI;
  attack(g,'twin_daggers',-55);
  assert(hp-front-b.hp>=2*front);
}
{
  const g=arena(),en=dummy(g,-96,0,'runner_zombie');
  en._techCooldown=0;
  tick(g,1/60);
  en._tell.timer=0.16;
  attack(g,'bamboo_spear',-96);
  assert.equal(en._tell,null);
  assert(en.vulnerableTimer>0 && en.stunTimer>0);
  const hp=en.hp;
  Entities.damageEnemy(g,en,10);
  assert.equal(hp-en.hp,15);
}
console.log('[PASS] spear tip, dagger flank, hammer center, shield angle and third sword cut interrupt only matching casts');

for(const shape of ['cone_breath','slam_circle']) {
  for(const mode of ['immune','dash','shield','outside','hit']) {
    const g=arena(),b=start(g,'boss_deerclops',shape);
    const p=g.player,tg=b.bossPattern.telegraph;
    if(mode==='immune') p.invuln=1;
    if(mode==='dash') p.dashInvuln=1;
    if(mode==='shield') g.damagePlayer=()=>{};
    if(mode==='outside') {
      p.x=tg.x+tg.radius+1;
      assert(!withinStrike(tg,p));
    }
    const before=p.hp,ev=release(g,b);
    assert.equal(ev.damageDealt,before-p.hp);
    assert.equal(p.hp<before,mode==='hit');
    assert.equal(!!(p.kbVx || p.kbVy),mode==='hit');
    assert.equal(getEntityBuffModifiers(g,p).speedMult,mode==='hit'?0.78:1);
    tickEntityBuffs(g,p,3);
    assert.equal(getEntityBuffModifiers(g,p).speedMult,1);
  }
}
{
  const g=arena(),b=start(g,'boss_bronze','cone_breath');
  const ally={x:b.x+40,y:b.y,hp:200};
  const far={x:b.x-48,y:b.y,hp:200};
  release(g,b,{victims:()=>[g.player,ally,far]});
  assert.equal(far.hp,200);
  assert(ally.hp<200);
  assert.equal(getEntityBuffModifiers(g,g.player).qiRegenBonus,-3);
}
{
  const g=arena(),b=start(g,'boss_deerclops','cone_breath');
  lastBeat(b,0.08);
  b.kbVx=600;
  const origin=b.x;
  g.player.shield=500;
  tick(g,5/60);
  assert.equal(b.x,origin,'uninterrupted cast is anchored');
  assert(g.player.shield<500);
  assert.equal(getEntityBuffModifiers(g,g.player).speedMult,1);
  assert(!g.player.kbVx && !g.player.kbVy);
}
for(const mode of ['hit','edge','past','dash','old_save']) {
  const g=arena(),b=start(g,'boss_bronze','line_charge');
  const tg=b.bossPattern.telegraph;
  if(mode==='edge') g.player.y+=tg.width/2+1;
  if(mode==='past') g.player.x=tg.x+tg.length+1;
  if(mode==='dash') g.player.invuln=1;
  assert.equal(release(g,b).event,'charge_started');
  if(mode==='old_save') {
    delete b.bossPattern.activeMove.x;
    delete b.bossPattern.activeMove.y;
  }
  let ev;
  for(let i=0;i<32 && b.bossPattern.state==='active';i++) ev=updateBossPattern(g,b,g.player,1/30);
  const hit=mode==='hit'||mode==='old_save';
  assert.equal(ev.event,hit?'charge_hit_complete':'charge_miss_stagger',mode);
  assert.equal(g.player.hp<1000,hit);
  if(!hit) assert.equal(b.staggerTimer,2.5);
}
console.log('[PASS] real shield, invulnerability, status duration, area victims, anchored attacks and exact charge / cone / circle edges');

const bosses=buildFullBestiaryEntries().filter(e=>e.isBoss);
assert.equal(bosses.length,13);
for(const entry of bosses) {
  const {link,phase2Pool,hint}=encounterPattern(entry.id);
  assert.equal(entry.weakness,hint);
  assert(phase2Pool.includes(link.from),entry.id);
  const g=arena(),b=start(g,entry.id,link.from,{phase:2,distance:link.far?140:92});
  const t=b.bossPattern.telegraph;
  const before=g.player.hp;
  if(link.oldAim) g.player.y+=70;
  const ev=release(g,b);
  assert.equal(ev.event,'follow_up',entry.id);
  const afterFirst=g.player.hp;
  const next=b.bossPattern.telegraph;
  assert.equal(next.kind,link.to);
  assert.equal(next.label,link.label);
  assert.notEqual(next.id,t.id);
  assert(next.timer>=0.5 && next.timer<=1);
  if(link.self) assert.equal(next.x,b.x);
  if(link.turn) assert(Math.abs(Math.cos(next.angle-t.angle)-Math.cos(link.turn))<1e-6);
  if(link.oldAim) assert.equal(next.y,origin);
  updateBossPattern(g,b,g.player,0.1);
  assert.equal(g.player.hp,afterFirst,'second windup harmless');
  assert(afterFirst<=before);
  assert.notEqual(release(g,b).event,'follow_up','no recursive follow-up');
  if(link.far || link.near) {
    const outside=arena(),other=start(outside,entry.id,link.from,{phase:2,distance:link.far?60:link.near+30});
    assert.notEqual(release(outside,other).event,'follow_up','position can avoid '+entry.id+' second attack');
  }
}
console.log('[PASS] 13 phase-two chains and codex hints match warning IDs, orientation, lock-on point and distance checks');

{
  const g=arena(),b=start(g,'guardian_hundred_eye','ring_barrage',{phase:2});
  const gate={},icons={items:{duel_gate:gate}};
  const ctx={save(){},translate(){},rotate(a){this.a=a;},restore(){},drawImage(image){if(image===gate) this.bearings.push(this.a);},bearings:[]};
  const bearings=()=>{
    const tg=b.bossPattern.telegraph;
    assert(tg.timer>0);
    ctx.bearings=[];
    drawDuelCue(ctx,icons,b,0,32,0,null);
    assert.equal(ctx.bearings.length,4);
    return ctx.bearings.map(a=>({a,halfAngle:tg.halfAngle}));
  };
  const check=arrows=>{
    assert(g.projectiles.length>0);
    for(const {a,halfAngle} of arrows) {
      assert(g.projectiles.every(pr=>Math.acos(Math.cos(Math.atan2(pr.vy,pr.vx)-a))>=halfAngle-1e-6));
    }
    g.projectiles.length=0;
  };
  const first=bearings();
  release(g,b);
  check(first);
  const second=bearings();
  assert.notEqual(first[0].a,second[0].a);
  for(let i=0;i<30 && b.bossPattern.barrageWavesLeft;i++) updateBossPattern(g,b,g.player,1/60);
  assert.equal(b.bossPattern.telegraph,null);
  check(second);
}
{
  const g=arena(),b=start(g,'boss_bronze','line_charge');
  lastBeat(b);
  const before=JSON.stringify(b.bossPattern);
  g.isHost=false;
  assert.equal(updateBossPattern(g,b,g.player,0.1).state,'remote');
  assert.equal(JSON.stringify(b.bossPattern),before);
  g.isHost=true;
  g.multiplayer={connected:true,isHost:true,playerId:'leader'};
  const guest=arena();
  guest.multiplayer={connected:true,isHost:false,hostId:'leader',playerId:'friend'};
  const payload=buildEnemySyncPayload(g);
  assert.equal(applyGuestEnemySync(guest,{playerId:'leader',payload}),1);
  const peerEnemy=guest.getCurrentEnemies()[0];
  assert.equal(cueFor(peerEnemy,peerEnemy._netHints),'duel_step');
  const hints=JSON.stringify(peerEnemy._netHints);
  const phase=JSON.stringify(peerEnemy.bossPattern);
  assert(Entities.playerQiDash(guest,origin,origin+160));
  for(let i=0;i<9;i++) Entities.updatePlayer(guest,1/60);
  assert.equal(cueFor(peerEnemy,peerEnemy._netHints),'duel_riposte');
  assert.equal(JSON.stringify(peerEnemy._netHints),hints);
  assert.equal(JSON.stringify(peerEnemy.bossPattern),phase);
}
console.log('[PASS] barrage gap indicators, host-only enemy transitions and guest-local telegraph recognition');
