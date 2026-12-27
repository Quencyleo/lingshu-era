import assert from 'node:assert/strict';
import { LingShuGame } from '../js/game.js';
import { ITEMS, ENEMY_TYPES, TECHS, BOSS_SUMMON_SPECS } from '../js/config.js';
import * as Entities from '../js/entities.js';
import * as Pattern from '../js/bossPatterns.js';
import * as Authority from '../js/netAuthority.js';
import * as Core from '../js/coreOverhaul.js';
import { getNetCommand, getSyncChannel } from '../js/coreRegistry.js';
import { hydrateExtensions, serializeExtensions } from '../js/saveMigrator.js';
import { inviteBoss, invitationQuote, invitationProgress, recordInvitationWin, INVITATIONS, invitationRank } from '../js/duelTrials.js';
import { weaponSeal, temperQuote, temperWeapon } from '../js/duelForge.js';
import { previewVictoryRewards, victoryRewards } from '../js/combatRewards.js';
import { withinStrike, canInterrupt } from '../js/duel.js';
import { buildFullBestiaryEntries } from '../js/visualUiCodex.js';

const X=48*32+16, Y=24*32+16;
const dragon='boss_crystal_dragon', bronze='boss_bronze', snow='boss_deerclops';
const spec=id=>BOSS_SUMMON_SPECS[INVITATIONS[id].item];
const copy=val=>JSON.parse(JSON.stringify(val));
function field() {
  const height=46,width=70;
  const world={width,height,seed:12761,spawnX:12,spawnY:24,w:width,h:height,layer:'surface',
    tiles:Array.from({length:height},(_,y)=>Array.from({length:width},(_,x)=>({x,y,terrain:'grass',ground:'grass'}))),
    _buildingCoords:new Set()};
  const g={
    running:true, elapsed:12, simElapsed:12, day:14, era:4, activeLayer:'surface',_cavernBossChecked:true,
    worlds:{surface:world,cavern:{...world,layer:'cavern',isCavern:true,dragonSpawn:{x:X+200,y:Y}}},
    enemies:{surface:[],cavern:[]}, projectiles:[], effects:[], telegraphs:[], lootDrops:[],
    disciples:[], beasts:[], activePolicies:[], starterCrates:[], stats:{kills:0}, bossesDefeated:{},
    ownedEquip:['wood_sword','thunder_standard','moon_guard','dragon_prism'], unlockedTechs:TECHS.map(t=>t.id),
    inv:Object.fromEntries(Object.keys(ITEMS).map(k=>[k,24])), ITEMS,
    player:{x:X,y:Y,realm:4,cult:0,qi:800,maxQi:800,hp:1000,maxHp:1000,hunger:100,sanity:100,
      weapon:'wood_sword',armor:'cloth_robe',facing:0,atkCd:0},
    getCurrentWorld(){return this.worlds[this.activeLayer];},
    getCurrentEnemies(){return this.enemies[this.activeLayer];},
    hasTech(id){return this.unlockedTechs.includes(id);}, hasPolicy(){return false;},
    addItem(id,n){this.inv[id]=(this.inv[id]||0)+n;},isUnlocked(){return true;},
    audio:{play(){}},ui:{updateHud(){}},toast(){},spawnFloat(){},spawnParticles(){},
    addLog(){},addScreenShake(){},syncBackpack(){},triggerPlayerAction(){},
  };
  for (const k of ['useConsumable','_useAvailableConsumable','_compactEnemies','_hydrateEnemies']) g[k]=LingShuGame.prototype[k];
  return g;
}
function tick(g,seconds,fps=60) {
  for(let i=0;i<Math.round(seconds*fps);i++) {
    g.simElapsed+=1/fps;
    g.elapsed+=1/fps;
    Entities.updateCombatAndEnemies(g,1/fps);
  }
}
function kill(g,boss) {
  boss.hp=0;
  tick(g,.05);
  assert.equal(boss._deathSettled,true);
}
function prepare(g,id,rank=1) {
  (g.duelTrials??={})[id]=rank;
  g.player.realm=rank===1?4:6;
  Core.ensureCoreOverhaulState(g).pocket[spec(id).itemId]=4;
}
function invite(g,id,rank=1) {
  prepare(g,id,rank);
  const res=inviteBoss(g,id,rank);
  assert.equal(res.ok,true,JSON.stringify(res));
  const en=g.getCurrentEnemies().at(-1);
  assert.equal(invitationRank(en),rank);
  return en;
}

// 按真实物品入口依次校验钱包、范围、权威和召唤券。
for (const id of [bronze,snow,dragon]) {
  const g=field(),item=spec(id).itemId;
  prepare(g,id);
  const before=copy(g.inv);
  delete g.coreOverhaul.pocket[item];
  assert.equal(g.useConsumable(item),false);
  assert(!inviteBoss(g,id,1).ok);
  assert.deepEqual(g.inv,before);
  prepare(g,id);
  g.player.realm=3;
  assert(!inviteBoss(g,id,1).ok);
  g.player.realm=7;
  assert(!inviteBoss(g,id,2).ok);
  assert(!inviteBoss(g,id,'1').ok);
  g.worlds.surface.towns=[{}];
  assert(!inviteBoss(g,id,1).ok);
  assert.equal(Pattern.summonBossByItem(g,item).reason,'near_town');
  delete g.worlds.surface.towns;
  g.player.x=12*32+16;
  assert(!inviteBoss(g,id,1).ok);
  assert.equal(g.useConsumable(item),false);
  g.player.x=X;
  g.isHost=false;
  assert.equal(Pattern.summonBossByItem(g,item).reason,'host_only');
  assert.equal(inviteBoss(g,id,1).reason,'host_only');
  assert.deepEqual(g.inv,before);
  g.isHost=true;
  const fresh=invite(g,id,1);
  assert.equal(g.inv[item],before[item]-1);
  assert.equal(g.coreOverhaul.pocket[item],3);
  assert(!inviteBoss(g,id,1).ok);
  assert(!g.useConsumable(item));
  assert.equal(g.inv[item],before[item]-1);
  assert.equal(fresh.hp,invitationQuote(g,id,1).hp);
  assert.equal(fresh.dmg,invitationQuote(g,id,1).dmg);
}
{
  const g=field();
  for (const row of g.worlds.surface.tiles) for (const t of row) t.ground='water';
  const before=copy(g.inv);
  assert.equal(Pattern.summonBossByItem(g,'boss_talisman').reason,'no_space');
  assert.deepEqual(g.inv,before);
}
console.log('[PASS] real inventory summons, owner checks, realm, grade, town and path gates, exact split-wallet debit');

for (const id of [bronze,snow,dragon]) {
  const item=spec(id).itemId;
  const g=field();
  assert(Entities.ensureUniqueBosses(g));
  const guardian=g.enemies.cavern[0];
  const fake=Entities.createEnemy(id,X,Y);
  for (const tag of ['_isWonderTrialGuardian','isRiftEnemy','isRiftBoss','skipWorldBossFlags','isRaid','passSiegeId']) {
    assert.equal(recordInvitationWin(g,{...fake,[tag]:true},id===dragon?'cavern':'surface'),false);
  }
  assert(g.useConsumable(item),id);
  const en=g.enemies.surface.at(-1);
  kill(g,en);
  assert.equal(g.bestiaryKills[id],1);
  assert.equal(invitationProgress(g,id),id===bronze?1:0);
  assert.equal(g.bossesDefeated[id],undefined);
  assert.equal(g.bossesDefeated.crystal_dragon,undefined);
  assert.equal(Entities.ensureUniqueBosses(g),false);
  assert(g.enemies.cavern.includes(guardian));
  if (id===snow) {
    const wild=Entities.createEnemy(snow,X+200,Y);
    g.enemies.surface.push(wild);
    kill(g,wild);
  } else if (id===dragon) {
    assert(!inviteBoss(g,id,1).ok);
    g.activeLayer='cavern';
    kill(g,guardian);
    assert.equal(g.bossesDefeated.crystal_dragon,true);
    assert.equal(g.worlds.cavern._trials.dragon,true);
    assert(!Entities.ensureUniqueBosses(g));
    assert.equal(g.enemies.cavern.length,0);
  }
  assert.equal(invitationProgress(g,id),1,id);
  assert.equal(temperWeapon(g,INVITATIONS[id].weapon).reason,'trial_required');
}
{
  const g=field();
  assert(g.useConsumable('boss_talisman'));
  const [lead]=g._hydrateEnemies(copy(g._compactEnemies(g.enemies.surface)));
  assert.equal(lead.summonedByItem,'boss_talisman');
  g.enemies.surface=[lead];
  kill(g,lead);
  assert.equal(invitationProgress(g,bronze),1);
  const old=field();
  old.bossesDefeated={crystal_dragon:true,[dragon]:true,[bronze]:true};
  old.enemies.cavern=[Entities.createEnemy(dragon,X,Y)];
  Entities.ensureUniqueBosses(old);
  hydrateExtensions(old,null);
  assert.equal(old.enemies.cavern.length,1);
  assert.equal(invitationProgress(old,dragon),0);
  assert.equal(invitationProgress(old,bronze),1);
  const cleared=field();
  cleared.bossesDefeated={crystal_dragon:true};
  hydrateExtensions(cleared,null);
  assert.equal(invitationProgress(cleared,dragon),1);
}
console.log('[PASS] world first wins are distinct from projected bosses and private copies, legacy cave flags reconciled');

const arsenal=buildFullBestiaryEntries();
for (const id of [bronze,snow,dragon]) {
  const g=field(),weapon=INVITATIONS[id].weapon,item=spec(id).coreItemId;
  assert.equal(arsenal.find(row=>row.id===id).temperId,weapon);
  for (const rank of [1,2]) {
    const b=invite(g,id,rank);
    const expected=previewVictoryRewards(victoryRewards(b,ENEMY_TYPES[id])).find(t=>t.itemId===item);
    assert.equal(expected.qty,1+rank);
    b.hp-=50;
    const saved=copy(g._compactEnemies([b]));
    assert.equal(saved[0].aiState.duelRank,rank);
    const [restored]=g._hydrateEnemies(copy(saved));
    assert.equal(restored.duelRank,rank);
    assert.equal(restored.hp,b.hp);
    assert.equal(restored.summonedByItem,b.summonedByItem);
    const corrupt=copy(saved);
    corrupt[0].aiState.duelRank=3;
    assert.equal(invitationRank(g._hydrateEnemies(corrupt)[0]),0);
    delete saved[0].summonedByItem;
    assert.equal(invitationRank(g._hydrateEnemies(saved)[0]),0);
    g.enemies.surface=[restored];
    g.lootDrops.length=0;
    kill(g,restored);
    assert.equal(invitationProgress(g,id),rank+1);
    assert.equal(recordInvitationWin(g,restored,'surface'),false);
    const cores=g.lootDrops.filter(d=>d.itemId===item);
    assert.equal(cores.reduce((sum,d)=>sum+d.qty,0),expected.qty);
    const count=g.stats.kills;
    tick(g,.12);
    assert.equal(g.stats.kills,count);
    if (rank===1) {
      const q=temperQuote(g,weapon);
      assert.equal(q.reason,'materials');
      for(const [key,qty] of Object.entries(q.cost)) g.coreOverhaul.pocket[key]=qty;
      const paid=copy(g.inv);
      for(const [key,qty] of Object.entries(q.cost)) paid[key]-=qty;
      assert.equal(temperWeapon(g,weapon).ok,true);
      assert.equal(temperWeapon(g,weapon).reason,'already_tempered');
      assert.deepEqual(g.inv,paid);
      assert.equal(g.coreOverhaul.pocket[item]||0,0);
    }
    assert.equal(weaponSeal(g,weapon),rank);
    const ext=copy(serializeExtensions(g)),loaded=field();
    hydrateExtensions(loaded,ext);
    assert.equal(invitationProgress(loaded,id),rank+1);
    assert.equal(weaponSeal(loaded,weapon),rank);
  }
}
console.log('[PASS] real victory rewards, idempotence, crafting costs, failed spend, rank hydration and weapon mastery');

const rounds={
  [bronze]:[['circle','circle','circle'],['circle','circle','circle','circle','circle']],
  [snow]:[['cone','cone'],['cone','cone','circle']],
  [dragon]:[['rail','rail','rail'],['rail','rail','rail','rail']],
};
function openCombo(g,b,phase=1) {
  b.x=X-166; b.y=Y;
  b.phase=b.bossPattern.phase=phase;
  b.bossPattern.cooldown=0;
  assert.equal(Pattern.updateBossPattern(g,b,g.player,.01).event,'started_invitation');
}
for (const fps of [30,60,120]) for (const id of Object.keys(INVITATIONS)) for (const rank of [1,2]) {
  const g=field(),b=invite(g,id,rank);
  openCombo(g,b,rank);
  const shapes=rounds[id][rank-1], zones=[];
  for (const [i,shape] of shapes.entries()) {
    const [tell]=Pattern.getActiveBossTelegraphs(g);
    assert.equal(tell.shape,shape);
    assert(tell.maxTimer>=.4 && tell.maxTimer<1.2);
    zones.push(tell);
    const expected=withinStrike(tell,g.player);
    const prev=g.player.hp;
    const move=b.bossPattern.activeMove;
    let evt;
    for (let f=0;f<2*fps && b.bossPattern.activeMove===move;f++) {
      evt=Pattern.updateBossPattern(g,b,g.player,1/fps);
      if (b.bossPattern.activeMove===move) assert.equal(prev,g.player.hp);
    }
    assert.equal(g.player.hp<prev,expected,id+' '+i+' '+fps);
    assert.equal(evt.event==='invitation_next',i+1<shapes.length);
    if (id===bronze) g.player.y+=80;
    if (id===dragon) g.player.y+=48;
  }
  assert.equal(Pattern.getActiveBossTelegraphs(g).length,0);
  assert.equal(b.bossPattern.activeMove,null);
  if (id===bronze && rank===2) {
    assert.equal(zones[3].y,zones[1].y);
    assert.equal(zones[4].y,zones[0].y);
  }
  if (id===snow) assert.equal(Math.round(Math.cos(zones[0].angle-zones[1].angle)),-1);
  if (id===dragon && rank===2) assert(zones[3].angle>zones[2].angle);
  b.bossPattern.cooldown=0;
  assert.notEqual(Pattern.updateBossPattern(g,b,g.player,.01).event,'started_invitation');
  const spare=field(),other=invite(spare,id,rank);
  openCombo(spare,other);
  while (other.bossPattern.telegraph.timer>.25) Pattern.updateBossPattern(spare,other,spare.player,1/fps);
  assert(canInterrupt(spare,other,'hammer'));
  assert(Pattern.interruptBossCast(spare,other));
  assert.equal(other.bossPattern.telegraph,null);
  assert.equal(other.bossPattern.activeMove,null);
  assert.equal(other.bossPattern.staggerTimer,1.15);
  other.hp*=.4;
  assert.equal(Pattern.updateBossPattern(spare,other,spare.player,.1).event,'phase2_triggered');
  assert.equal(other.bossPattern.telegraph,null);
}
console.log('[PASS] six distinct chains, exact safe spaces and strike windows, interrupt/phase cancellation at 30/60/120 FPS');

function fire(id,rank=1) {
  const g=field(), weapon=INVITATIONS[id].weapon;
  g.player.weapon=weapon;
  if (rank) {
    g.duelTrials={[id]:rank+1};
    g.weaponTempering={[weapon]:true};
  }
  assert.equal(Entities.playerAttack(g,X+190,Y),true,'attack '+weapon);
  return g;
}
function dummy(g,dx,dy=0) {
  const enemy=Entities.createEnemy('zombie',X+dx,Y+dy);
  Object.assign(enemy,{hp:5000,maxHp:5000,stunTimer:100,aggro:true});
  g.enemies.surface.push(enemy);
  return enemy;
}
function incoming(g,splash=0) {
  const shot={from:'enemy',x:X+97,y:Y,vx:-500,vy:0,dmg:50,life:.8,splash};
  g.projectiles.push(shot);
  return shot;
}

for(const fps of [30,60,120]) for(const rank of [0,1,2]) {
  const a=fire(bronze,rank);
  const side=dummy(a,190,80),center=dummy(a,190);
  assert.equal(a.projectiles.filter(p=>p.zone==='storm_seal').length,[3,5,6][rank]);
  tick(a,1.34,fps);
  assert.equal(side.hp<5000,rank>0);
  assert.equal((center.shredTimer||0)>2.8,rank===2);
  const b=fire(snow,rank);
  const shot=incoming(b);
  tick(b,.22,fps);
  assert.equal(b.player.hp===1000,rank>0);
  assert.equal(shot.from,rank===2?'player':'enemy');
  assert.equal(shot.vx,rank===2?500:-500);
  assert.equal(b.projectiles.filter(t=>t.moonWard).length,rank?2:0);
  const c=fire(dragon,rank);
  const hit=dummy(c,150);
  tick(c,.31,fps);
  assert.equal(c.projectiles.filter(t=>t.focus).length,[0,2,3][rank]);
  const hitOnce=hit.hp;
  tick(c,.41,fps);
  assert.equal(hit.hp<hitOnce,rank>0);
}
{
  const g=fire(snow,2);
  const first=incoming(g),second=incoming(g);
  tick(g,.22);
  assert.equal([first,second].filter(d=>d.from==='player').length,1);
  assert(g.player.hp<1000);
  const wide=fire(snow,2);
  const shell=incoming(wide,48);
  tick(wide,.22);
  assert.equal(shell.from,'enemy');
  assert.equal(wide.projectiles.filter(t=>t.moonWard).length,3);
}
console.log('[PASS] real side blasts, third-stage armor break, one-use moon guards, reflection and prism returns at 30/60/120 FPS');

function peer(host) {
  const g=field();
  g.isHost=host;
  g.sent=[];
  g.multiplayer={connected:true,isHost:host,playerId:host?'lead':'wing',hostId:'lead',
    sendAuthorityAction(kind,payload) {g.sent.push({kind,payload});return true;}};
  Authority.initNetAuthority(g);
  return g;
}
{
  const host=peer(true),guest=peer(false);
  const b=invite(host,dragon,2);
  openCombo(host,b,2);
  const monster=Entities.createEnemy('titan_mountain_ape',X-100,Y);
  monster.isColossalTitan=true;
  monster.pendingImpacts=Array.from({length:5},(_,i)=>({x:X+i*10,y:Y,radius:48,timer:1,maxTimer:2}));
  host.enemies.surface.push(monster);
  const inv=copy(guest.inv);
  assert.equal(inviteBoss(guest,dragon,2).reason,'host_only');
  assert.equal(getNetCommand('duel:invite').executeHost(host,{id:bronze,rank:1},{isRemoteGuest:true}).reason,'host_only');
  assert.deepEqual(guest.inv,inv);
  const packet=copy(Authority.buildEnemySyncPayload(host,{layers:['surface']}));
  const row=packet.layers.surface.find(t=>t[1]===dragon);
  const titan=packet.layers.surface.find(t=>t[1]===monster.typeId);
  assert.equal(row.length,13);
  assert.equal(titan.length,12);
  assert.equal(Authority.applyGuestEnemySync(guest,{playerId:'lead',payload:packet}),2);
  const mirror=guest.enemies.surface.find(e=>e.typeId===dragon);
  assert.equal(mirror._netHints.parts[0].shape,'rail');
  assert.equal(guest.enemies.surface.find(e=>e.typeId===monster.typeId)._netHints.parts.length,5);
  assert.equal(invitationRank(mirror),2);
  assert.equal(mirror.dmg,b.dmg);
  assert.equal(recordInvitationWin(guest,mirror,'surface'),false);
  for (const fields of [null, [0,2,8],[2,3,90],[2,'2',9],[2,1,9000],[2,1,0],[2,2,200,'x']]) {
    const bad=peer(false),tuple=row.slice(0,12);
    if (fields) tuple.push(fields);
    assert.equal(Authority.applyGuestEnemySync(bad,{playerId:'lead',payload:{layers:{surface:[tuple]}}}),1);
    const copyEnemy=bad.enemies.surface[0];
    assert.equal(invitationRank(copyEnemy),0);
    assert(!copyEnemy.summonedByItem);
    assert.equal(copyEnemy._netHints.parts.length,1);
  }
  const channel=getSyncChannel('duel_trials');
  const sync=channel.serializeHost(host);
  channel.hydrateGuest(guest,{...sync,seed:99});
  assert.equal(invitationProgress(guest,dragon),0);
  channel.hydrateGuest(guest,sync);
  assert.equal(invitationProgress(guest,dragon),2);
  guest._coopSaveIsolated=true;
  Object.assign(guest.multiplayer,{isHost:true,hostId:'wing'});
  Authority.onHostMigrated(guest,{wasHost:false,isNowHost:true,prevHostId:'lead'});
  assert(guest._coopSaveIsolated);
  assert(!mirror._netHints);
  assert(!mirror.bossPattern);
  assert.equal(Pattern.initBossPatternState(mirror).phase,2);
  mirror.hp=0;
  assert.equal(Entities.settleCoopEnemyDeath(guest,mirror,'surface'),true);
  assert.equal(Entities.settleCoopEnemyDeath(guest,mirror,'surface'),false);
  assert.equal(invitationProgress(guest,dragon),3);
  assert.equal(guest.bossesDefeated.crystal_dragon,undefined);
  const core=guest.sent.filter(d=>d.kind==='coop_drop_spawn' && d.payload.itemId===spec(dragon).coreItemId);
  assert.equal(core.length,1);
  assert.equal(core[0].payload.qty,3);
}
console.log('[PASS] host-only trial, progression replication, simultaneous five titan warnings, invalid envelopes, mid-fight migration and single drop');
