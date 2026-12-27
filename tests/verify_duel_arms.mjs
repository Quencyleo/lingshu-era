import assert from 'node:assert/strict';
import { scene, foe, fire, tick, X,Y } from './duelFixture.mjs';
import * as Entities from '../js/entities.js';
import { EQUIPMENT } from '../js/config.js';
import { SHOOTING_ARTS, armsGauge } from '../js/duelArms.js';

function drill(id) {
  const g=scene(id,0);
  g.mouse={worldX:X+160,worldY:Y,down:false};
  return g;
}
function steady(g,seconds,fps=60) {
  for(let i=0;i<Math.round(seconds*fps);i++) Entities.updatePlayer(g,1/fps);
}
const shots=g=>g.projectiles.filter(p=>p.round);
const fixed=Math.random;
Math.random=()=>.73;
try {
  for(const id of Object.keys(SHOOTING_ARTS)) {
    const g=drill(id),w=EQUIPMENT.weapons[id],ammo=g.inv.ammo;
    assert.equal(w.desc,SHOOTING_ARTS[id].desc);
    assert.equal(SHOOTING_ARTS[id].beats.length,3);
    assert(fire(g));
    assert.equal(g.inv.ammo,ammo-(w.ammo||0));
    const n=shots(g).length;
    assert(!Entities.playerAttack(g,X+128,Y));
    assert.equal(shots(g).length,n);
    assert.equal(g.inv.ammo,ammo-(w.ammo||0));
  }
  console.log('[PASS] Nine shooting lessons and normal ammunition, delay and paid-volley guards');

  for(const fps of [30,60,120]) {
    const g=drill('horn_longbow');
    steady(g,.7,fps);
    assert(armsGauge(g).ready);
    fire(g);
    const [arrow]=shots(g);
    assert.equal(arrow.round,'longshaft');
    assert.equal(arrow.pierce,2);
    assert.equal(arrow.dmg,63);
    assert.equal(arrow.vx,780);
    assert(Math.abs(arrow.life*arrow.vx-432)<1e-8);
    assert(!armsGauge(g));
    steady(g,.4,fps);
    assert(!armsGauge(g).ready);
    g.keys.KeyD=true;steady(g,.25,fps);
    fire(g);
    const normal=shots(g)[1];
    assert.equal(normal.dmg,38);
    assert.equal(normal.round,'broadhead');
    const b=drill('chukonu_crossbow');
    b.mouse.down=true;
    fire(b,X+160);
    const bolts=shots(b);
    assert.equal(bolts.length,4);
    assert(bolts.every(p=>p.vx>540));
    Object.assign(b.mouse,{worldX:X,worldY:Y+186});
    tick(b,.10,fps);
    assert(bolts[0].vx>540 && bolts[1].vy>540 && bolts[2].delay>0);
    Object.assign(b.mouse,{worldX:X-120,worldY:Y});
    tick(b,.075,fps);
    assert(bolts[2].vx<-540);
    b.player.weapon='wood_sword';
    tick(b,.08,fps);
    assert(bolts[3].vx>540,'late switch does not give the new weapon a shot');
    const t=drill('tactical_smg');
    steady(t,.06,fps);
    t.keys.KeyD=true;steady(t,.20,fps);
    assert(!armsGauge(t),'advancing is not strafing');
    t.keys={KeyS:true};steady(t,.2,fps);
    assert(armsGauge(t).ready);
    fire(t);
    assert.equal(shots(t)[0].round,'rush');
    assert.equal(shots(t)[0].dmg,26);
    t.keys={};steady(t,.3,fps);
    assert(!armsGauge(t));
    fire(t);
    assert.equal(shots(t)[1].round,'streak');
    assert.equal(shots(t)[1].dmg,21);
  }
  console.log('[PASS] Stationary draw, steering individual bolts and sideways firing at three frame rates');

  for(const mode of ['pair','single','wall','behind']) {
    const g=drill('flintlock_duals');
    const a=foe(g,164),b=mode==='single'?null:foe(g,mode==='behind'?-154:148,96);
    if (mode==='wall') g.world.tiles[26][51].ground='ruin_wall';
    fire(g,a.x,a.y);
    const pair=shots(g);
    assert.equal(pair.length,2);
    tick(g,.49);
    assert.equal(a.maxHp-a.hp,mode==='pair'?18:36,mode);
    if (b) assert.equal(b.maxHp-b.hp,mode==='pair'?18:0,mode);
  }
  console.log('[PASS] Paired pistols split onto a second visible target without firing through walls or behind the player');

  for(const fps of [30,60,120]) {
    const g=drill('matchlock_musket');
    const en=Entities.createEnemy('runner_zombie',X+69,Y,1);
    Object.assign(en,{hp:900,maxHp:900,aggro:true,_techCooldown:0});
    g.enemies.surface.push(en);
    tick(g,.04,fps);en._tell.timer=.24;
    fire(g);
    tick(g,.13,fps);
    assert.equal(en.hp,795);
    assert(en.stunTimer>.8 && !en._tell);
    const c=drill('assault_carbine');
    const front=foe(c,160),back=foe(c,214);
    fire(c,X+162);
    tick(c,.54,fps);
    assert(front.shredTimer>2);
    assert.equal(front.maxHp-front.hp,48);
    assert.equal(back.maxHp-back.hp,13);
    const m=drill('assault_carbine'),lone=foe(m,162);
    fire(m,lone.x);
    shots(m)[1].vy=350;
    tick(m,.55,fps);
    assert.equal(lone.shredTimer,0);
    assert.equal(lone.maxHp-lone.hp,26);
  }
  console.log('[PASS] Close musket interrupt, three-round armor break and lost second round');

  {
    const id='anti_materiel_sniper';
    const g=drill(id),target=foe(g,160);
    steady(g,.47);
    assert(armsGauge(g).ready);
    fire(g,target.x);
    assert.equal(target.maxHp-target.hp,341);
    assert(!armsGauge(g));
    steady(g,.21);
    assert(!armsGauge(g).ready);
    g.keys.KeyW=true; steady(g,.15);
    assert(!armsGauge(g));
    const w=drill(id);foe(w,160);
    w.world.tiles[24][51].ground='ruin_wall';
    steady(w,.65);
    assert(!armsGauge(w),'screening walls prevent a precision lock');
    const t=drill(id);foe(t,160);const alternate=foe(t,160,65);
    steady(t,.34);
    t.mouse.worldY=alternate.y;
    steady(t,.24);
    assert(!armsGauge(t).ready,'aim cannot carry onto another enemy');
    fire(t,alternate.x,alternate.y);
    assert.equal(alternate.maxHp-alternate.hp,145);
  }
  console.log('[PASS] Sighted critical, cover, movement and lock reset on change of target');

  const h=drill('hand_crank_gatling');
  for(let i=0;i<6;i++){steady(h,.17);fire(h);}
  assert(armsGauge(h).ready);
  assert(Math.abs(shots(h)[5].vy)<Math.abs(shots(h)[0].vy)*.25);
  h.keys.KeyW=true;steady(h,.2);
  assert(!armsGauge(h).ready);
  h.player.weapon='rotary_minigun';
  h.keys={};steady(h,.02);
  assert(!armsGauge(h));
  for(let i=0;i<17;i++){steady(h,.09);fire(h);}
  const hot=shots(h).filter(p=>p.round==='hot');
  assert.equal(hot.length,2);
  assert.equal(hot[0].pierce,2);
  assert(hot[0].ignoreShield && hot[1].ignoreShield);
  assert(Math.abs(hot[0].y-hot[1].y)>=11);
  steady(h,.46);
  assert(!armsGauge(h));
  console.log('[PASS] Braced crank accuracy, separate spin-up state and alternating armor-piercing tracers');

  const guest=drill('assault_carbine');
  guest.isHost=false;
  guest.multiplayer={connected:true,isHost:false,playerId:'member'};
  const hostEnemy=foe(guest,156);
  fire(guest,hostEnemy.x);
  tick(guest,.56);
  assert(!(hostEnemy.shredTimer>0),'a client cannot apply a lasting shared debuff');
  const swapped=drill('horn_longbow');
  steady(swapped,.8);
  assert(armsGauge(swapped).ready);
  swapped.activeLayer='cavern';steady(swapped,.06);
  assert(!armsGauge(swapped)?.ready);
  swapped.player.weapon='wood_sword';steady(swapped,.12);
  assert(!armsGauge(swapped));
  const guarded=drill('anti_materiel_sniper');
  const burrow=foe(guarded,160);burrow._burrowed=true;
  steady(guarded,.8);
  assert(!armsGauge(guarded));
  console.log('[PASS] Posture reset on layer and weapon changes, hidden targets and no lasting guest debuff');
} finally {
  Math.random=fixed;
}
