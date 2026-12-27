import assert from 'node:assert/strict';
import { field, tick, X,Y } from './duelFixture.mjs';
import * as Entities from '../js/entities.js';
import { EQUIPMENT } from '../js/config.js';
import { getRealmForm, tickRealm, formReadout } from '../js/duelRealm.js';
import { cueFor } from '../js/duel.js';
import * as Net from '../js/multiplayer.js';
function scene(id,realm=7){
  const g=field();
  g.keys={}; g.controlMode="rpg"; g.difficulty='normal'; g.footprints=[]; g.era=5;g.world=g.worlds.surface;
  Object.assign(g.player,{realm,weapon:id,chargeTime:0,dashCd:0,dashTrail:[],invuln:0,dashTimer:0,walkAnim:0,speedBuffTimer:0,relAtkCd:0,sanity:100});
  g.ownedEquip.push(id);
  g.inv.ammo=800;g.inv.battery=800;
  return g;
}
function foe(g,x=90,y=0) {
  const en=Entities.createEnemy('zombie',X+x,Y+y,1);
  Object.assign(en,{hp:100000,maxHp:100000,stunTimer:40,speed:0});
  g.enemies.surface.push(en);
  return en;
}
function fire(g,x=X+96,y=Y) {g.player.atkCd=0;return Entities.playerAttack(g,x,y);}
const effects = (g,key) => g.effects.filter(e=>e.type===key);
const tags=['','realm_crescent','','realm_sky_bolt','realm_earth_shatter','','realm_chain_arc','realm_singularity'];
function summary(g){
  return tags.map((type,i)=>type ? effects(g,type).length : i===2?g.projectiles.filter(p=>p.isRealmTwinBlade).length:i===5?g.projectiles.filter(p=>p.isRealmHomingSword).length:0);
}
function vignette(id,realm=7) {
  const tier=getRealmForm(id).realm;
  const g=scene(id,realm);
  const en=foe(g,tier===1?34:76);
  if(tier===6)foe(g,120,50);
  if(tier===2){fire(g);g.player.y+=65;}
  if(tier===1){fire(g,en.x,en.y);fire(g,en.x,en.y);}
  assert(fire(g,en.x,en.y),id);
  if(tier===3)tick(g,0.3);
  return g;
}

function seeded(fn) {
  const old = Math.random;
  let seed = 12761;
  Math.random = () => ((seed = (Math.imul(seed,1664525) + 1013904223) >>> 0) / 4294967296);
  try { return fn(); } finally { Math.random = old; }
}

// 对每件现役兵器走完整普攻路径，核对门槛前、刚解锁、最高境界。
seeded(()=>{
  const schools=new Set();
  for(const id of Object.keys(EQUIPMENT.weapons)){
    const school=getRealmForm(id);
    assert(school?.cue && school.cooldown > 0,id);
    const t=school.realm;
    schools.add(t);
    for(const level of new Set([7,t,t-1])){
      const g=vignette(id,level), summaryByForm=summary(g);
      const expected=tags.map((_,i)=>level>=t && i===t ? ([2,5].includes(t)?2:1) : 0);
      assert.deepEqual(summaryByForm,expected,id+' at '+level);
    }
  }
  assert.equal(schools.size,7);
});
console.log('[PASS] All weapons at unlock, below unlock and ascended, single form per strike');

seeded(()=>{
  const g=scene('wood_sword'), en=foe(g,66);
  assert.equal(formReadout(g),null);
  fire(g,en.x); fire(g,en.x);
  assert.deepEqual(formReadout(g),{amount:3,filled:2,ready:true});
  tickRealm(g,1.25);
  assert.deepEqual(formReadout(g),{amount:3,filled:0,ready:false});
  fire(g,en.x);
  assert.equal(summary(g)[1],0);
  fire(g,en.x);
  fire(g,X-90);
  fire(g,en.x); fire(g,en.x);
  assert.equal(summary(g)[1],0,'swinging into empty air must reset the combo');
  fire(g,en.x);
  assert.equal(summary(g)[1],1);
  g.player.weapon='flying_sword';
  fire(g,en.x);
  assert.equal(summary(g)[5],0,'switching should not reset the shared cooldown');
  tickRealm(g,.81);
  fire(g,en.x);
  assert.equal(summary(g)[5],2);
  assert(g.projectiles.filter(pr=>pr.isRealmHomingSword).every(p=>p.homingTurn>0 && p.lockTarget===en));
  const k=scene('chukonu_crossbow');
  fire(k);
  k.player.y+=63;
  assert.deepEqual(formReadout(k),{amount:4,filled:3,ready:false});
  fire(k);
  assert.equal(summary(k)[2],0);
  k.player.y++;
  assert.deepEqual(formReadout(k),{amount:4,filled:4,ready:true});
  fire(k);
  assert.equal(summary(k)[2],2);
  k.player.y-=64;
  tickRealm(k,1.1);
  fire(k);
  assert.equal(summary(k)[2],2);
  tickRealm(k,.1);
  fire(k);
  assert.equal(summary(k)[2],4);
});
console.log('[PASS] Three hits, whiff reset, spacing threshold, shared cooldown and homing lock');

for(const fps of [30,60,120]) seeded(()=>{
  const g=scene('horn_longbow');
  const near=foe(g,88), far=foe(g,154), firstX=near.x;
  fire(g,far.x);
  assert.equal(summary(g)[3],0);
  tick(g,.31,fps);
  const strikes=effects(g,'realm_sky_bolt');
  assert.equal(strikes.length,1);
  assert(strikes[0].x===firstX && far.hp<far.maxHp);
  const m=scene('anti_materiel_sniper'), target=foe(m,160);
  fire(m,X-160);
  tickRealm(m,.5);
  assert.deepEqual(formReadout(m),{amount:4,filled:2,ready:false});
  fire(m,target.x);
  assert.equal(summary(m)[3],0);
  tickRealm(m,.7);
  fire(m,target.x);
  assert.equal(summary(m)[3],1);
  tickRealm(m,4);
  assert.equal(formReadout(m),null);
  const r=scene('anti_materiel_sniper');
  const en=Entities.createEnemy('runner_zombie',X-96,Y,1);
  Object.assign(en,{hp:50000,maxHp:50000,aggro:true,_techCooldown:0});
  r.enemies.surface.push(en);
  tick(r,1/60);
  en._tell.timer=.19;
  assert(Entities.playerQiDash(r,X,Y+160));
  for(let i=0;i<Math.ceil(fps*.13);i++) Entities.updatePlayer(r,1/fps);
  assert.equal(cueFor(en),'duel_riposte');
  const neighbor=foe(r,-170,50), anchor=foe(r,-205,20);
  anchor.isBoss=true;
  fire(r,en.x,en.y);
  assert.equal(summary(r)[7],1);
  assert.equal(summary(r)[3],0);
  assert(neighbor.hp<neighbor.maxHp && neighbor.kbVx>0);
  assert.equal(anchor.kbVx || 0,0);
  fire(r,en.x,en.y);
  assert.equal(summary(r)[7],1);
});
console.log('[PASS] Precision shot resolves once on actual impact, riposte collapses nearby foes without moving bosses');

seeded(()=>{
  const g=scene('plasma_carbine');
  const first=foe(g,100);
  foe(g,202);foe(g,300);foe(g,400);foe(g,520);
  fire(g,X+20,Y+170);
  assert.equal(summary(g)[6],0);
  const wall=g.world.tiles[24][53];
  wall.ground='ruin_wall';
  fire(g,first.x);
  assert.equal(summary(g)[6],0);
  wall.ground='grass';
  fire(g,first.x);
  const arc=effects(g,'realm_chain_arc')[0];
  assert.equal(arc.points.length,5);
  assert.equal(arc.points[1].x,first.x);
  assert.equal(g.enemies.surface.at(-1).hp,100000);
});
console.log('[PASS] Arc needs a visible pair and stops at a wall or the fourth target');

seeded(()=>{
  for(const role of ['solo','host','guest','town','distant','behind_wall']) {
    const g=scene('heavy_cannon'), y=role==='town'?24:40;
    if (role==='host'||role==='guest') g.multiplayer={isHost:role==='host',connected:true};
    g.player.y=y*32+16;
    const tile=g.world.tiles[y][role==='distant'?54:51];
    tile.rock={type:'granite',hp:1}; tile.ground='mountain';
    const beside=g.world.tiles[y+1][51];
    beside.rock={type:'granite',hp:5};beside.ground='mountain';
    if(role==='behind_wall')g.world.tiles[y][50].ground='ruin_wall';
    const stock=g.inv.stone;
    assert(fire(g,tile.x*32+16,g.player.y));
    assert.equal(g.inv.stone,stock);
    assert.equal(beside.rock.hp,5);
    if(role==='solo'||role==='host') {
      assert(!tile.rock && tile.ground==='cave_stone');
      assert(g.lootDrops.some(d=>d.itemId==='stone' && d.pickupDelay>=1 && d.fromHarvest));
    } else {
      assert.equal(tile.rock.hp,1,role);
      assert(!g.lootDrops.length,role);
    }
  }
});
console.log('[PASS] Single aimed mining target, real pickups, protected areas, range, line of sight and host authority');

const held=[], spray=[];
for(const fps of [30,60,120]) seeded(()=>{
  const g=scene('rotary_minigun'), ammo=g.inv.ammo;
  for(let i=0;i<fps*6;i++){
    g.simElapsed+=1/fps;
    Entities.playerAttack(g,X+96,Y);
    Entities.updatePlayer(g,1/fps);
  }
  assert(!g.projectiles.some(pr=>pr.realmBlade));
  held.push([ammo-g.inv.ammo,g.projectiles.length]);
  const f=scene('wood_sword',4);
  for(const row of f.world.tiles)for(const t of row)t.ground='water';
  let waves=0;
  f.spawnParticles=(x,y,color,n)=>{if(color==='#f8fafc')waves+=n;};
  assert(Entities.toggleSwordFlight(f).ok);
  f.keys.KeyD=true;
  for(let i=0;i<fps;i++)Entities.updatePlayer(f,1/fps);
  assert(Math.abs(f.player.qi-797)<0.001);
  assert(waves>0 && f.player.x-X>160);
  spray.push([Number((f.player.x-X).toFixed(3)),waves]);
});
assert(held[0][0]>100 && held[0][1]>0);
assert.deepEqual(held[0],held[1]);
assert.deepEqual(held[1],held[2]);
assert.deepEqual(spray[0],spray[1]);
assert.deepEqual(spray[1],spray[2]);
console.log('[PASS] Consistent 30/60/120 FPS, six seconds of fire and one second over water', held[0], spray[0]);

seeded(()=>{
  const locked=scene('wood_sword',3);
  assert.equal(Entities.toggleSwordFlight(locked).reason,'realm_locked');
  const g=scene('wood_sword',4), p=g.player;
  assert(Entities.toggleSwordFlight(g).active);
  for(const row of g.world.tiles)for(const tile of row)if(tile.x>=49) {
    tile.rock={type:'granite',hp:75};
    tile.ground='mountain';
  }
  Object.assign(p,{dashTimer:.12,dashVx:720,dashVy:0});
  Entities.updatePlayer(g,.05);
  assert(p.x-X>32,'dash must clear the same wall as ordinary flight');
  Object.assign(p,{x:X+15,dashTimer:0});
  fire(g,X+86);
  assert(p.x-X>16,'lunge over mountain edge');
  p.x=X+32*15;
  assert.equal(Entities.toggleSwordFlight(g,false).reason,'no_landing');
  assert(p.swordFlight);
  p.qi=.01;
  Entities.updatePlayer(g,.1);
  assert(!p.swordFlight);
  assert.equal(p.x,X);
  assert.equal(p.y,Y);
  p.realm=6; p.qi=0;
  assert(Entities.toggleSwordFlight(g).active);
  Entities.updatePlayer(g,.1);
  assert(p.swordFlight && !p.qi);
  const t=g.world.tiles[24][49];
  t.ground='void_space';t.rock=null;
  Entities.moveEntity(g.world,p,32,0,false,false,true,true);
  assert(p.x-X<16);
  const old=scene('wood_sword',4);
  old.player.swordFlight=true;
  old.player.qi=0;
  old.player.x=X+16*32;
  for(const row of old.world.tiles)for(const tile of row)if(tile.x>=38)tile.ground='ruin_wall';
  Entities.updatePlayer(old,.05);
  assert(!old.player.swordFlight && old.player.x<38*32);
});
console.log('[PASS] Flight traversal, dash, lunge, safe landing and exhausted legacy saves');

{
  const g=scene('moon_guard',4), mp=Net.initMultiplayer(g,{}), sent=[];
  Object.assign(mp,{connected:true,isHost:false,playerId:'pilot',_ws:{readyState:1,send(raw){sent.push(JSON.parse(raw));}}});
  for(const flag of [false,true,true,false]){
    g.player.swordFlight=flag;
    Net.updateMultiplayer(g,.06);
  }
  assert.deepEqual(sent.filter(m=>m.type==='state').map(m=>m.swordFlight),[false,true,false]);
  for(const [realm,swordFlight,downed,expected] of [
    [4,true,false,true],[4,true,true,false],[3,true,false,false],[6,1,false,false],[6,true,false,true],
  ]) {
    Net.handleIncomingCoopMessage(g,{type:'state',playerId:'friend',realm,swordFlight,downed,x:80,y:100});
    assert.equal(mp.remotePlayersById.friend.swordFlight,expected);
  }
}
console.log('[PASS] Idle takeoff and landing propagate immediately, downed peers and invalid booleans stay grounded');
