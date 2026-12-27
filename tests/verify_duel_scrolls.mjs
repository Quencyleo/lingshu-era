import assert from 'node:assert/strict';
import { X,Y,field,tick,foe } from './duelFixture.mjs';
import { SKILL_SCROLLS } from '../js/config.js';
import * as Entities from '../js/entities.js';
import { initMultiplayer, handleIncomingCoopMessage } from '../js/multiplayer.js';
import { scrollPrompt, scrollPattern, swordAngle, drawScrollSight, drawScrollShot } from '../js/duelScrolls.js';
import { ensureCoreOverhaulState } from '../js/coreOverhaul.js';

const fire='scroll_fireball', rain='scroll_sword_rain', heal='scroll_heal_array',
  storm='scroll_lightning', stone='scroll_meteor', star='scroll_star_domain';
function scene(id) {
  const g=field();
  g.player.realm=5;
  g.mouse={worldX:X+130,worldY:Y};
  g.getActiveSlot=()=>({type:'item',id});
  const st=ensureCoreOverhaulState(g);
  for(const key of Object.keys(SKILL_SCROLLS)) st.pocket[key]=1;
  return g;
}
const aim=(g,id=g.getActiveSlot().id)=>Entities.scrollSight(g,{type:'item',id});
const cast=(g,id=g.getActiveSlot().id,x=g.mouse.worldX,y=g.mouse.worldY)=>Entities.castSkillScroll(g,id,x,y);
function peer(id,host=false) {
  const g=scene(id);
  g.isHost=host;g.sent=[];
  const mp=initMultiplayer(g);
  Object.assign(mp,{connected:true,isHost:host,playerId:host?'lead':'wing',hostId:'lead',worldSeed:12761,
    _ws:{readyState:1,send(str){g.sent.push(JSON.parse(str));}}});
  const actor={x:X,y:Y,realm:5,hp:100,layer:'surface'};
  mp._remoteMap.set(host?'wing':'lead',actor);
  const en=foe(g,126);
  en.id=en.netId='en_1';
  return {g,en,actor};
}
function settle(g,t,fps=60) {
  for(let i=0;i<Math.round(t*fps);i++) Entities.updatePlayer(g,1/fps);
}
const approx=(a,b,tol=1e-6)=>assert(Math.abs(a-b)<tol,'distance '+a+' vs '+b);

for (const id of Object.keys(SKILL_SCROLLS)) {
  const g=scene(id), info=SKILL_SCROLLS[id], p=g.player, before=p.qi;
  const data=aim(g);
  assert.equal(data.spec,scrollPattern(id));
  assert(!data.blocked && scrollPrompt(g,data).length);
  assert(!aim(g,'iron'));
  g.inv[id]=0;
  assert(!cast(g));
  g.inv[id]=1;
  g.coreOverhaul.pocket[id]=0;
  assert(!cast(g));
  assert(aim(g).blocked.includes('仓'));
  g.coreOverhaul.pocket[id]=1;
  if (info.reqRealm) {
    p.realm=info.reqRealm-1;
    assert(!cast(g));
    assert(aim(g).blocked.includes('需达'));
  }
  p.realm=5;
  p.downed=true;
  assert(!cast(g));
  p.downed=false;
  assert.equal(p.qi,before);
  p.qi=info.qiCost-1;
  assert(!cast(g));
  assert(scrollPrompt(g,aim(g)).includes('灵气'));
  p.qi=before;
  assert(cast(g));
  assert(!cast(g));
  assert.equal(p.qi,before-info.qiCost);
  assert.equal(p.scrollCd,info.cd);
  assert.equal(g.inv[id],1);
  assert.equal(g.coreOverhaul.pocket[id],1);
  const samples=[];
  const ctx=new Proxy({drawImage(sprite,...args){ assert(sprite);samples.push(args); }},
    {get:(obj,k)=>k in obj?obj[k]:()=>{}});
  const sprites={items:new Proxy({},{get:()=>({width:32,height:32})})};
  drawScrollSight(ctx,sprites,p,data);
  assert(samples.length>=10);
  for(const pr of g.projectiles) assert(drawScrollShot(ctx,sprites,pr,g));
  assert(samples.every(row=>row.length===4 && row.every(Number.isFinite)));
}
console.log('[PASS] six scrolls, storage access, realm, downed, cooldown, accurate qi, reusable scroll, visible aim');

for(const fps of [30,60,120]) {
  const g=scene(fire);
  g.player.realm=0;
  const wall=g.worlds.surface.tiles[24][50];
  wall.ground='mountain';wall.rock={type:'granite',hp:100};
  const sight=aim(g);
  assert.equal(sight.impact.reason,'rock');
  const far=foe(g,163);
  assert(cast(g));
  tick(g,.4,fps);
  const wave=g.effects.find(e=>e.type==='shockwave');
  approx(wave.x,sight.impact.x,.1);
  assert.equal(far.hp,100000);
  const h=scene(fire);
  const victim=foe(h,130,32);
  assert(cast(h));
  tick(h,.5,fps);
  approx(h.effects.find(e=>e.type==='shockwave').x,X+130,.02);
  assert(victim.hp<100000 && victim.burnTimer>4);
  settle(h,1.45,fps);
  assert(scrollPrompt(h,aim(h,storm)).includes('破甲'));
  assert(cast(h,storm));
  assert.equal(victim.shredTimer,6);
  const near=scene(fire);
  const blocker=foe(near,92);
  const impact=aim(near).impact;
  approx(impact.x,blocker.x-18);
  assert(cast(near));
  tick(near,.3,fps);
  approx(near.effects.find(e=>e.type==='shockwave').x,impact.x,.02);
}
console.log('[PASS] fireball stops at wall, first enemy or selected ground, fire then lightning shreds');

for(const fps of [30,60,120]) {
  const g=scene(stone);
  g.mouse.worldX=X+1300;
  const far=foe(g,600), escape=foe(g,420), arrive=foe(g,610,6);
  const mark=aim(g);
  assert(mark.clipped && mark.x===X+420);
  assert(cast(g));
  assert.equal(g.projectiles.length,1);
  assert.equal(g.projectiles[0].x,mark.x);
  tick(g,.3,fps);
  assert.equal(escape.hp,100000);
  assert(!g.effects.some(e=>e.type==='shockwave'));
  escape.x=X+259;
  arrive.x=X+430;
  tick(g,.1,fps);
  assert(arrive.hp<100000 && arrive.burnTimer>4.9);
  assert.equal(escape.hp,100000);
  assert.equal(far.hp,100000);
  assert.equal(g.projectiles.length,0);
  assert.equal(g.effects.filter(e=>e.type==='shockwave' && e.radius===140).length,1);
  const switched=scene(stone);
  assert(cast(switched));
  tick(switched,.1,fps);
  switched.activeLayer='cavern';
  const copy=Entities.createEnemy('zombie',X+130,Y);
  switched.enemies.cavern.push(copy);
  tick(switched,.5,fps);
  assert.equal(switched.projectiles.length,0);
  assert.equal(copy.hp,copy.maxHp);
  assert(!switched.effects.some(e=>e.type==='shockwave'));
}
console.log('[PASS] meteor at 30, 60, 120 frames hits current positions after 0.35 seconds, never crosses layers');

{
  const g=scene(storm);
  g.mouse.worldX=X+1200;
  const candidates=[336,360,428,240,294,206,409,547,1200].map(x=>foe(g,x));
  const sight=aim(g);
  assert.equal(sight.targets.length,5);
  assert.deepEqual(sight.targets.map(e=>e.x-X),[336,360,294,409,240]);
  assert(cast(g));
  for (const e of candidates) assert.equal(e.hp<100000,sight.targets.includes(e));
  const h=scene(heal);
  h.player.hp=100;
  const person=(x,layer='surface')=>({x:X+x,y:Y,hp:20,maxHp:100,mood:15,layer});
  const close=person(66), far=person(290), underground=person(20,'cavern');
  const down={...person(24),downed:true};
  h.disciples.push(close,far,underground,down);
  const tame={...person(60),tamed:true};
  h.beasts.push(tame);
  assert.deepEqual(aim(h).targets,[close,tame]);
  assert(cast(h));
  assert.equal(h.player.hp,550);
  assert.equal(tame.hp,80);
  assert.equal(close.hp,80);
  assert.equal(far.hp+underground.hp+down.hp,60);
  settle(h,4.6);
  assert(scrollPrompt(h,aim(h,storm)).includes('结盾'));
  assert(cast(h,storm));
  assert.equal(h.player.shield,65);
  assert.equal(close.shield,45);
  assert(!down.shield && !underground.shield);
}
console.log('[PASS] thunder target cap, healing radius and living allies, shield link');

{
  const g=scene(rain);
  const pattern=aim(g);
  assert(cast(g));
  assert.equal(g.projectiles.length,8);
  for (let i=0;i<8;i++) {
    const shot=g.projectiles[i];
    approx(Math.atan2(shot.vy,shot.vx),swordAngle(pattern,i));
    assert.equal(shot.breakCast,g.projectiles[0].breakCast);
  }
  assert(scrollPrompt(g,aim(g)).includes('冲刺'));
  assert(Entities.playerQiDash(g,X+160,Y));
  assert.equal(g.projectiles.filter(pr=>pr.scripture===rain && pr.pierce===6).length,6);
  assert(g._swordRecallUsedForCast);
  g.player.dashTimer=0;
  g.player.dashCd=0;
  assert(Entities.playerQiDash(g,X+160,Y));
  assert.equal(g.projectiles.filter(pr=>pr.scripture===rain && pr.pierce===6).length,6);
  const gone=scene(rain);
  assert(cast(gone));
  gone.activeLayer='cavern';
  assert(Entities.playerQiDash(gone,X+160,Y));
  assert(!gone._swordRecallUsedForCast);
  tick(gone,.08);
  assert(!gone.projectiles.some(pr=>pr.scripture===rain));
  const h=scene(star), inner=foe(h,240),outer=foe(h,350);
  assert(cast(h));
  assert.equal(h.projectiles.length,16);
  assert(inner.hp<100000);
  assert.equal(outer.hp,100000);
  tick(h,.8);
  assert(outer.hp<100000);
}
console.log('[PASS] sword fan, one recall within layer, star shock inside and blades beyond');

{
  const guest=peer(heal);
  guest.g.player.hp=100;
  const ally={layer:'surface',x:X+20,y:Y,hp:25,maxHp:100,mood:40};
  guest.g.disciples=[ally];
  assert(cast(guest.g));
  assert.equal(guest.g.player.hp,550);
  assert.equal(ally.hp,25);
  assert.equal(ally.mood,40);
  guest.g.player.scrollCd=0;
  assert(cast(guest.g,storm));
  assert.equal(guest.g.player.shield,65);
  assert(!ally.shield);
  assert.equal(ally.hp,25);
}
for (const [id,flag,seconds] of [[fire,1,4.5],[stone,2,5],[rain,undefined,0]]) {
  const shooter=peer(id),lead=peer(id,true);
  assert(cast(shooter.g));
  tick(shooter.g,.5);
  const msg=shooter.g.sent.find(m=>m.kind==='enemy_hit');
  assert(msg);
  msg.playerId='wing';
  assert.equal(msg.payload.scrollFire,flag);
  handleIncomingCoopMessage(lead.g,msg);
  assert.equal(lead.en.burnTimer,seconds);
  const old=lead.en.hp, local=shooter.en.hp;
  tick(shooter.g,.5);
  tick(lead.g,.5);
  approx(shooter.en.hp,local);
  approx(lead.en.hp,old-(flag?6:0));
  if (id===stone) {
    for (const changes of [
      {actor:{realm:1}}, {actor:{downed:true}}, {actor:{x:X+1100}},
      {actor:{layer:'cavern'}}, {payload:{typeId:'different'}},
      {payload:{x:20}}, {payload:{scrollFire:'2'}}, {payload:{scrollFire:true}},
      {payload:{worldSeed:700}}, {payload:{killed:true}},
    ]) {
      const host=peer(id,true);
      Object.assign(host.actor,changes.actor);
      handleIncomingCoopMessage(host.g,{...msg,payload:{...msg.payload,...changes.payload}});
      assert.equal(host.en.burnTimer,0,JSON.stringify(changes));
    }
  }
}
for (const fps of [30,60,120]) {
  const g=scene(fire);
  const target=foe(g,77);
  target.burnTimer=.075;
  tick(g,.3,fps);
  approx(target.hp,100000-.9);
}
console.log('[PASS] healing authority, burn transport, invalid status guards, host-only exact duration');
