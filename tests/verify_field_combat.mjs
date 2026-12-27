import assert from 'node:assert/strict';
import { ENEMY_TYPES, EQUIPMENT, ITEMS, TECHS } from '../js/config.js';
import * as Entities from '../js/entities.js';
import * as Ecology from '../js/ecology.js';
import * as Core from '../js/coreOverhaul.js';
import { FIELD_ARMS } from '../js/fieldArms.js';
import { FIELD_TECHNIQUES, updateTacticalEnemySpecials } from '../js/arsenalCatalog.js';
import { encounterPattern, getActiveBossTelegraphs, updateBossPattern } from '../js/bossPatterns.js';
import { victoryRewards, rollVictoryRewards, previewVictoryRewards } from '../js/combatRewards.js';
import { dispatchNetCommand } from '../js/coreRegistry.js';
import { buildFullBestiaryEntries } from '../js/visualUiCodex.js';
import '../js/visualUiOverhaul.js';
import { buildEnemySyncPayload, applyGuestEnemySync, tickGuestEnemyInterpolation } from '../js/netAuthority.js';

const origin = 24 * 32 + 16;
function arena() {
  const w=64,h=64;
  const surface = { w,h,width:w,height:h,spawnX:1,spawnY:1,layer:'surface',_buildingCoords:new Set(),
    tiles:Array.from({length:h},(_,y)=>Array.from({length:w},(_,x)=>({x,y,ground:'grass',terrain:'grass'}))) };
  return {
    running:true, elapsed:12, simElapsed:12, day:4, era:4, activeLayer:'surface',
    worlds:{surface}, enemies:{surface:[]}, projectiles:[], effects:[], telegraphs:[], lootDrops:[],
    disciples:[], beasts:[], activePolicies:[], starterCrates:[], _cavernBossChecked:true,
    stats:{ kills:0 }, ownedEquip:['wood_sword'], unlockedTechs:TECHS.map(d=>d.id),
    inv:Object.fromEntries(Object.keys(ITEMS).map(k=>[k,1000])), ITEMS,
    player:{x:origin,y:origin,realm:0,cult:0,qi:500,maxQi:500,hp:1000,maxHp:1000,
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
function equip(g,id) {
  return dispatchNetCommand(g,'armory:forge_equip',{id});
}

{
  const g=arena();
  assert(Object.keys(EQUIPMENT.weapons).length>=48);
  assert.equal(new Set(Object.values(FIELD_ARMS).map(def=>def.pattern)).size,9);
  for (const [id,def] of Object.entries(EQUIPMENT.weapons)) {
    for(const item of Object.keys(def.cost || {})) assert(ITEMS[item],item);
    if (def.reqTech) assert(g.hasTech(def.reqTech),def.reqTech);
    const run=arena();
    run.ownedEquip=[];
    const first=equip(run,id);
    assert(first.ok && first.forged,id+' '+first.reason);
    assert.equal(run.player.weapon,id);
    const stock={...run.inv};
    assert.equal(equip(run,id).forged,false);
    assert.deepEqual(run.inv,stock);
    assert.equal(run.stats.craftsDone,1);
    assert.equal(run.ownedEquip.length,1);
  }
  g.unlockedTechs=[];
  assert.equal(equip(g,'dragon_prism').reason,'tech_locked');
  assert.equal(equip(g,'__proto__').ok,false);
  g.inv.stone=1;
  assert.equal(equip(g,'river_sling').reason,'materials');
  assert.equal(g.inv.wood,1000);
  const alt=arena();
  alt.inv.leather=3;
  alt.inv.beast_leather=5;
  assert(equip(alt,'horn_longbow').ok);
  assert.equal(alt.inv.leather+alt.inv.beast_leather,0);
  const guest=arena();
  guest.multiplayer={connected:true,isHost:false,playerId:'friend'};
  assert.equal(equip(guest,'river_sling')._mode,'actor');
  assert.equal(guest.inv.stone,994);
  const field=arena();
  field.inv={wood:14,stone:12};
  Core.ensureCoreOverhaulState(field);
  field.coreOverhaul.pocket={wood:6,stone:5};
  assert.equal(equip(field,'river_sling').reason,'materials');
  assert.equal(field.inv.wood,14);
  field.coreOverhaul.pocket.stone=6;
  assert(equip(field,'river_sling').ok);
  assert.equal(field.inv.wood,8);
  assert.equal(field.inv.stone,6);
  assert.equal(Core.accessibleUnits(field,'wood'),0);
  field.player.x=field.player.y=48;
  assert.equal(Core.accessibleUnits(field,'wood'),8);
}
console.log('[PASS] 48 weapon recipes, split leather, tech lock, personal wallet and idempotent re-equip');
{
  const random=Math.random;
  try {
    Math.random=()=>0.5;
    for(const [id,w] of Object.entries(EQUIPMENT.weapons)) {
      const g=arena(), dist=w.pattern==='frost_orbit' ? 82 : Math.min(135,(w.range||60)*0.65);
      const enemy=dummy(g,dist);
      attack(g,id,dist);
      tick(g,4);
      assert(enemy.hp<5000,'no damage from '+id);
      assert.equal(g.projectiles.length,0,'unexpired projectile from '+id);
    }
  } finally {
    Math.random=random;
  }
}
for(const [dx,dy] of [[1,0],[0,1],[-1,0],[0,-1]]) {
  const g=arena();
  g.worlds.surface.tiles[24+dy*4][24+dx*4].ground='ruin_wall';
  const behind=dummy(g,-74*dx,-74*dy);
  attack(g,'grenade_launcher',180*dx,180*dy);
  tick(g,0.3);
  assert.equal(g.projectiles[0].bouncesLeft,0);
  assert(g.projectiles[0].vx*dx+g.projectiles[0].vy*dy<0);
  tick(g,0.7);
  assert(behind.hp<5000);
  assert.equal(g.projectiles.length,0);
}
console.log('[PASS] all 48 weapons hit, ordnance expires, grenades reflect once on each wall orientation');
for (const fps of [30,60,120]) {
  const g=arena();
  const enemies=[dummy(g,66),dummy(g,118,39),dummy(g,195,31),dummy(g,239,35)];
  attack(g,'river_sling');
  tick(g,1,fps);
  assert.deepEqual(enemies.map(e=>e.hp<5000),[true,true,true,false]);
  assert.equal(g.projectiles.length,0);
  assert.equal(g.inv.ammo,1000);
  const ring=arena(), mark=dummy(ring,80);
  attack(ring,'crescent_ring',160);
  tick(ring,0.31,fps);
  const once=mark.hp;
  assert(once<5000);
  tick(ring,0.5,fps);
  assert.equal(mark.hp,2*once-5000);
  assert.equal(ring.projectiles.length,0);
}
console.log('[PASS] sling picks two new targets, returning ring strikes once on each leg at 30/60/120 Hz');

{
  const g=arena(), target=dummy(g,160);
  const cues=[];
  g.audio.play=sound=>cues.push(sound);
  attack(g,'silk_net',160);
  tick(g,0.55);
  assert(target.hp<5000 && target.slowTimer>0);
  assert(!cues.includes('cannon'));
  assert.equal(target.x,origin+160);
  const hp=target.hp;
  tick(g,3.5);
  assert.equal(target.hp,hp);
  assert.equal(target.slowTimer,0);
  assert.equal(g.projectiles.length,0);
  const trap=arena(), enemy=dummy(trap,260);
  attack(trap,'caltrop',140);
  tick(trap,1);
  assert.equal(enemy.hp,5000);
  assert.equal(trap.projectiles.length,1);
  enemy.x=origin+141;
  tick(trap,0.08);
  assert(enemy.hp<5000 && enemy.burnTimer>0);
  assert.equal(trap.projectiles.length,0);
}
{
  const g=arena(), enemy=dummy(g,168);
  const shot={from:'enemy', x:origin+88,y:origin,vx:-158,vy:0,dmg:12,life:2};
  const behind={...shot,x:origin-60,vx:158};
  const bomb={...shot,splash:50};
  g.projectiles.push(shot,behind,bomb);
  attack(g,'wind_plume');
  assert.equal(shot.from,'player');
  assert.equal(behind.from,'enemy');
  assert.equal(bomb.from,'enemy');
  assert(shot.vx>0);
  const hp=enemy.hp;
  tick(g,0.52);
  assert(enemy.hp<hp);
}
{
  const g=arena(), enemy=dummy(g,160), flank=dummy(g,160,45);
  for (let i=1;i<=3;i++) {
    attack(g,'needle_thrower');
    tick(g,0.35);
    assert.equal(enemy.embeddedPins,i%3);
    if(i<3) assert.equal(flank.hp,5000);
  }
  assert(enemy.shredTimer>3 && flank.hp<5000);
  const crystal=arena(), first=dummy(crystal,80), back=dummy(crystal,176,22);
  attack(crystal,'dragon_prism');
  tick(crystal,0.15);
  assert(first.hp<5000);
  assert.equal(crystal.projectiles.filter(pr=>pr.move==='prism_shard').length,5);
  tick(crystal,0.32);
  assert(back.hp<5000 && back.slowTimer>0);
}
{
  const g=arena(), n=dummy(g,82);
  attack(g,'moon_guard');
  tick(g,0.98);
  assert(n.hp<5000 && n.frostSlowTimer>0);
  const first=n.hp;
  tick(g,1.11);
  assert.equal(n.hp,first*2-5000);
  assert.equal(g.projectiles.length,0);
  const thunder=arena(), targets=[dummy(thunder,96),dummy(thunder,192),dummy(thunder,288)];
  attack(thunder,'thunder_standard',288);
  for(let k=1;k<=3;k++) {
    tick(thunder,k===1 ? 0.33 : 0.25);
    assert.equal(targets.filter(t=>t.hp<5000).length,k);
  }
  const mortar=arena(), near=dummy(mortar,48), far=dummy(mortar,234);
  attack(mortar,'hand_mortar',234);
  tick(mortar,2);
  assert.equal(near.hp,5000);
  assert(far.hp<5000);
}
console.log('[PASS] aimed net, pressure trap, directional parry, pin burst, prism fan, orbit, delayed thunder and mortar');

for(const [id,move] of Object.entries(FIELD_TECHNIQUES)) {
  const g=arena(), p=g.player;
  const archer=dummy(g,id==='cave_golem'?56:104,0,id);
  archer.stunTimer=0;
  archer._techCooldown=0;
  const ctx={
    sight:()=>true,
    hit:(t,dmg)=>{t.hp-=dmg;},
    move:(t,x,y)=>{t.x+=x;t.y+=y;},
  };
  const step=()=>updateTacticalEnemySpecials(g,archer,p,Math.hypot(archer.x-p.x,archer.y-p.y),1/60,ctx);
  for(let i=0;i<150&&!archer._tell;i++) step();
  assert(archer._tell,id+' starts');
  const tells=getActiveBossTelegraphs(g);
  assert.equal(tells.length,move.flank ? 2 : 1,id+' shape');
  assert(tells.every(t=>t.visualOnly && t.dmg===0 && t.shape===move.shape));
  assert.equal(p.hp,1000);
  if (move.flank) p.y+=move.flank;
  for(let i=0;i<100&&archer._tell;i++)step();
  assert(!archer._tell && !archer._burrowed && archer._recovery>0,id+' resolves');
  if(move.pellets) assert.equal(g.projectiles.length,move.pellets);
  else assert(p.hp<1000,id+' impact');
  if(move.bind) assert(p.activeBuffs.some(b=>b.id==='field_snare'));
  if(move.drain) assert.equal(p.qi,500-move.drain);
  assert.equal(getActiveBossTelegraphs(g).length,0);
}
{
  const g=arena();
  const en=dummy(g,110,0,'cavern_spider');
  en.stunTimer=0;
  en._techCooldown=0;
  tick(g,0.05);
  assert(en._tell);
  const x=en._tell.parts[0].x;
  g.player.x-=156;
  tick(g,0.3);
  assert.equal(en._tell.parts[0].x,x);
  tick(g,0.55);
  assert.equal(g.player.hp,1000);
  assert(!en._tell);
  en._techCooldown=en._recovery=0;
  g.player.x=origin;
  tick(g,0.05);
  assert(en._tell);
  en.stunTimer=2;
  tick(g,0.1);
  assert(!en._tell);
  assert.equal(getActiveBossTelegraphs(g).length,0);
}
console.log('[PASS] ten enemy tells use one impact shape, permit sidestepping and cancel on stun');

const entries=buildFullBestiaryEntries(arena());
assert.equal(entries.length,29);
assert.equal(entries.filter(e=>e.isBoss).length,13);
for (const entry of entries) {
  const g=arena(), id=entry.id;
  const en=Entities.createEnemy(id,origin+98,origin,1);
  g.getCurrentEnemies().push(en);
  const def=ENEMY_TYPES[id] || Entities.GUARDIAN_BOSS_TEMPLATES[id];
  if (entry.guardian) {
    g._ecologyMod=Ecology;
    assert(entry.habitat.includes(Ecology.BASIN_DEFS[def.basinId].name));
  }
  const table=victoryRewards(en,def);
  const preview=previewVictoryRewards(table);
  assert.deepEqual(entry.dropTable.map(({name,...fields})=>fields),preview);
  for (const d of preview) assert(ITEMS[d.itemId],id+' '+d.itemId);
  if (entry.isBoss) {
    const pattern=encounterPattern(id);
    assert.equal(pattern.id,id);
    for(const move of [...entry.moves]) assert(move);
    for(let i=0;i<24&&!en.bossPattern?.telegraph;i++) updateBossPattern(g,en,g.player,0.1);
    assert(en.bossPattern?.telegraph,id+' has a visible warning');
    assert.equal(table.draw.length,2);
    assert.notEqual(rollVictoryRewards(table,()=>0.1).scroll,rollVictoryRewards(table,()=>0.9).scroll);
  }
  const victim=Entities.createEnemy(id,origin+150,origin,1);
  g.getCurrentEnemies().push(victim);
  const before={...g.inv};
  Entities.damageEnemy(g,victim,victim.maxHp*5,'#ffffff',origin,origin,{fromPlayer:true});
  assert.equal(g.bestiaryKills[id],1,id+' kill counted');
  const qty={};
  for (const item of g.lootDrops) qty[item.itemId]=(qty[item.itemId]||0)+item.qty;
  for (const [key,value] of table.direct) assert.equal(g.inv[key]-before[key],value,id+' direct '+key);
  for (const [key,value] of table.fixed) {
    assert(qty[key]>=value,id+' fixed '+key);
    qty[key]-=value;
  }
  const extras=Object.entries(qty).filter(([,n])=>n>0);
  assert.equal(extras.length,entry.isBoss?1:0,id+' extra');
  if(entry.isBoss) {
    assert.equal(g.player.daoPoints,1);
    assert(table.draw.some(([key,n])=>key===extras[0][0]&&n===extras[0][1]));
  }
  const total=g.lootDrops.length;
  Entities.damageEnemy(g,victim,99999);
  assert.equal(g.lootDrops.length,total);
  if(entry.guardian) {
    const first={...g.inv};
    Entities.damageEnemy(g,en,en.maxHp*5,'#ffffff',origin,origin,{fromPlayer:true});
    for (const [key] of table.direct) assert.equal(g.inv[key],first[key],'duplicate guardian reward '+id);
  }
}
assert.deepEqual(previewVictoryRewards(victoryRewards({typeId:'zombie'},ENEMY_TYPES.zombie,{lootMult:1.5}),2)
  .map(d=>d.qty),[4,18]);
console.log('[PASS] all 29 codex drop tables match actual ground piles, direct guardian rewards, Dao and one scroll per boss');

// 新房主仅向客机同步可视预警，旧协议与房主接管都不得重放攻击。
{
  const host=arena(), guest=arena();
  host.multiplayer={connected:true,isHost:true,playerId:'leader'};
  guest.multiplayer={connected:true,isHost:false,hostId:'leader',playerId:'friend'};
  const crab=dummy(host,104,0,'magma_crab');
  crab.stunTimer=0;
  crab._techCooldown=0;
  updateTacticalEnemySpecials(host,crab,host.player,104,0.05);
  const scorpion=dummy(host,130,36,'burrow_scorpion');
  scorpion._burrowed=true;
  const boss=Entities.createEnemy('boss_deerclops',origin+128,origin);
  host.getCurrentEnemies().push(boss);
  for(let i=0;i<24&&!boss.bossPattern?.telegraph;i++) updateBossPattern(host,boss,host.player,0.1);
  const payload=JSON.parse(JSON.stringify(buildEnemySyncPayload(host,{layers:['surface']})));
  assert.equal(applyGuestEnemySync(guest,{playerId:'leader',payload}),3);
  const preview=getActiveBossTelegraphs(guest);
  assert.equal(preview.length,3);
  assert.equal(preview.filter(t=>t.shape==='circle').length,2);
  assert(preview.every(t=>t.visualOnly&&t.dmg===0));
  assert.equal(guest.telegraphs.length,0);
  assert(guest.getCurrentEnemies().find(e=>e.typeId==='burrow_scorpion')._netHints.burrowed);
  const initial=preview[0].timer;
  tickGuestEnemyInterpolation(guest,0.05);
  assert(getActiveBossTelegraphs(guest)[0].timer<initial);
  guest.multiplayer.isHost=true;
  assert.equal(getActiveBossTelegraphs(guest).length,0);
  guest.multiplayer.isHost=false;
  for(let i=0;i<32;i++) tickGuestEnemyInterpolation(guest,0.05);
  assert.equal(getActiveBossTelegraphs(guest).length,0);
  assert.equal(guest.player.hp,1000);
  for(const row of payload.layers.surface) row[11]=[0,0,0,0,1000000,1,1,1,70,75,1];
  applyGuestEnemySync(guest,payload);
  assert.equal(getActiveBossTelegraphs(guest).length,0);
  for(const row of payload.layers.surface) row.length=11;
  applyGuestEnemySync(guest,payload);
  assert(guest.getCurrentEnemies().every(e=>!e._netHints));
}
console.log('[PASS] optional enemy sync hints carry two claw zones, boss cast and burrow, expire without damage and ignore stale promotion state');
