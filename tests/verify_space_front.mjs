import assert from 'node:assert/strict';
import * as Space from '../js/spacebattle.js';
import * as Port from '../js/starportIndustry.js';
import * as Ops from '../js/spaceOperations.js';
import * as Save from '../js/saveMigrator.js';
import * as Front from '../js/spaceFront.js';
import {aim,fight,drawing,element,pilot,launch,key,frames,seeded,convoy,mine,yard,port,start,home} from './spaceFixture.mjs';

const line='blockade_fleet';
function postFlight(g,id='mirror',body=false) {
  assert(Port.orderStarship(g,'plot',id).ok);
  const sb=launch(g,line,body?'body_transcend':'fleet');
  assert.equal(sb.front.id,id);
  return sb;
}
function allOnline(st) {
  for(const k of Front.GATES) st.posts[k]={wins:1,owned:true,online:true};
}
function replenish(g,cost) {
  for(const [k,n] of Object.entries(cost)) g.inv[k]=(g.inv[k]||0)+n;
}

for (const body of [true,false]) for(const id of Front.GATES) for(const tactic of ['take','smash']) seeded(13,()=>{
  const g=pilot(body?{ships:false,realm:6}:{});
  const st=Port.ensureStarportState(g), initial=g.inv.credits;
  const sb=postFlight(g,id,body);
  assert.equal(sb.bodyFlight,body);
  assert.equal(sb.front.stations[0].status,'hostile');
  assert.equal(Port.orderStarship(g,'plot','watch').reason,'in_flight');
  assert.equal(Port.orderStarship(g,'restore_post',id).reason,'in_flight');
  fight(g,sb,tactic,body?60:30);
  const first=g.inv.credits-initial;
  assert(first>0);
  assert.equal(st.posts[id].wins,1);
  assert.equal(st.posts[id].owned,tactic==='take');
  assert(!st.posts[id].online);
  assert(!Space.endSpaceBattle(g,true));
  const reply=postFlight(g,id,body);
  assert.equal(reply.front.stations[0].status,tactic==='take'?'friendly':'hostile');
  assert(reply.boss.maxHp>sb.boss.maxHp);
  if (id==='mirror' && body) {
    fight(g,reply,'take');
    assert.equal(st.posts[id].wins,2);
    assert(st.posts[id].owned);
    assert(g.inv.credits-initial-first<first,'replay rate is lower');
  } else {
    key(g,'Escape');
    assert.equal(st.posts[id].wins,1);
    assert.equal(g.inv.credits-initial,first);
  }
});
console.log('[PASS] Three stations, both entry modes, capture or destroy via real input, replay, withdrawal and single settlement');

seeded(21,()=>{
  const g=pilot(),st=Port.ensureStarportState(g);
  assert.equal(Port.orderStarship(g,'plot','watch').reason,'locked');
  assert.equal(Port.orderStarship(g,'plot','__proto__').reason,'locked');
  assert.equal(Port.orderStarship(g,'restore_post','mirror').reason,'hostile');
  const sb=postFlight(g),p=sb.front.stations[0], old={...g.inv};
  assert(Space.handleSpaceBattleKeyDown(g,'KeyC',true));
  assert(!sb.front.approach);
  key(g);
  g.keys={KeyW:true}; frames(g,0.2);
  assert(!sb.front.approach);
  g.keys={};key(g);frames(g,2);
  assert(Math.hypot(sb.flagship.x-p.x,sb.flagship.y-p.y)<=110);
  key(g);frames(g,1.2);
  assert(sb.front.capturing);
  g.keys={KeyA:true};frames(g,0.7);
  assert(!sb.front.capturing);
  assert.equal(sb.front.progress,0);
  assert.equal(Front.lockCore(sb,sb.boss.maxHp),sb.boss.hp-Math.ceil(sb.boss.maxHp*0.28));
  assert(!Front.strikePost(sb,{x:p.x,y:p.y,dmg:9999}),'ally fire cannot accidentally ruin a post');
  assert(!Front.strikePost(sb,{x:p.x,y:p.y,dmg:9999,postAim:true,fromRemoteCoop:true}));
  g.keys={};key(g);frames(g,2.5);key(g);frames(g,2.6);
  assert.equal(p.status,'friendly');
  assert.equal(st.posts.mirror.wins,0);
  Space.endSpaceBattle(g,true);
  assert.deepEqual(g.inv,old,'a fake victory before destroying the flagship must not grant resources');
  assert.equal(st.posts.mirror.wins,0);
  assert(!st.posts.mirror.owned);
});
console.log('[PASS] Abortable proximity, protected capture, hull lock and no credit before victory');

seeded(41,()=>{
  const g=pilot(),st=Port.ensureStarportState(g);
  const host=element('div');
  Port.mountFlightWorkshop(g,host,line);
  const tabs=host.children[0].children[0].children;
  assert.equal(tabs.length,4);
  assert(tabs[3].disabled);
  tabs[1].onclick();
  assert.equal(st.posts.route,'forge');
  for (const id of Front.GATES) {
    const rec=st.posts[id],def=Front.FRONTS[id];
    const restore=()=>Port.orderStarship(g,'restore_post',id);
    rec.wins=1;
    rec.owned=id!=='lance';
    if (id==='mirror') {
      assert.equal(restore().reason,'no_yard');
      const dock={id:'surface_shipyard',powered:false};
      g.world.tiles=[[{building:dock,x:1,y:1}]];
      assert.equal(restore().reason,'no_yard');
      dock.powered=true;
    }
    assert.equal(restore().reason,'no_supply');
    st.fieldOps[def.mode].cleared=1;
    const quote=Front.postQuote(st,id,Port.scanSurfaceAerospaceFacilities(g));
    const cost=quote.cost;
    assert.equal(quote.reason,null);
    if (rec.owned) assert.deepEqual(cost,def.cost);
    else assert.deepEqual(cost,{...def.cost,iron:8,alloy_plate:5});
    replenish(g,cost);
    const k=Object.keys(cost)[0];
    g.coreOverhaul={pocket:{[k]:g.inv[k]}};
    const inv={...g.inv};
    assert.equal(restore().reason,'insufficient_materials');
    assert.deepEqual(g.inv,inv);
    assert(!rec.online);
    g.coreOverhaul.pocket[k]=g.inv[k]-cost[k];
    assert(restore().ok);
    assert(rec.online && rec.owned);
    assert.equal(restore().reason,'online');
    for(const [key,n] of Object.entries(cost)) assert.equal(g.inv[key],inv[key]-n);
    delete g.coreOverhaul;
  }
  assert(Port.orderStarship(g,'plot','watch').ok);
  const data=Save.serializeExtensions(g);
  const fresh=pilot({ships:false});
  Save.hydrateExtensions(fresh,data);
  assert.deepEqual(fresh.starportIndustry.posts,st.posts);
  const sb=postFlight(fresh,'watch');
  assert.equal(sb.front.stations.length,3);
  fight(fresh,sb,'guard',30);
  assert.equal(fresh.starportIndustry.posts.watch.wins,1);
  assert(sb.front.stations.some(p=>p.hp>0));
  const aging=Save.serializeExtensions(g);
  delete aging.starport_industry.data.posts;
  Save.hydrateExtensions(fresh,aging);
  assert.deepEqual(fresh.starportIndustry.posts,Front.packPosts());
  assert.equal(fresh.starportIndustry.fleet.length,1);
  assert.equal(Front.packPosts({route:'watch',mirror:{wins:-1,owned:true,online:true}}).route,'mirror');
  assert.equal(Front.packPosts({watch:{wins:1}}).watch.wins,0);
  assert(!Front.packPosts({route:'lance',lance:{wins:1,online:true}}).lance.online);
});
console.log('[PASS] Delivery prerequisites, powered shipyard, warehouse costs, rebuild surcharge, real defence and old save');

seeded(53,()=>{
  const g=pilot();
  const st=Port.ensureStarportState(g);
  allOnline(st);
  const well=start(g,mine);
  frames(g,7);
  assert.equal(well.fieldOp.depth,5);
  assert.equal(well.fieldOp.sample.void_crystal,2);
  key(g);home(g);
  assert.equal(g.inv.void_crystal,2);
  const tow=start(g,yard);
  assert.equal(tow.fieldOp.integrity,3);
  assert.equal(tow.fieldOp.load.power_cell,1);
  home(g);
  const credits=g.inv.credits;
  const trip=start(g,port);
  convoy(g,trip);
  assert.equal(trip.fieldOp.phase,'secured');
  const award=260+Math.round(2.2*trip.fieldOp.score);
  home(g);
  assert.equal(g.inv.credits,credits+award);
  const sb=postFlight(g,'watch');
  const f=sb.flagship;
  sb.projectiles.push({team:'enemy',x:f.x+540,y:f.y});
  key(g,'KeyR');
  assert(!sb.projectiles.some(p=>p.team==='enemy'),'powered purge reaches 625');
  f.shotCounter=5;
  key(g,'Space');
  assert(sb.projectiles.some(p=>p.kind==='gold_lance'));
  const before=JSON.stringify(st.posts);
  // 只测试守关失败，保留真实攻击节拍，隔离旗舰击毁对战局的提前终止。
  f.invuln=300;
  frames(g,70,30);
  assert(!g.spaceBattle);
  assert(sb.front.stations.every(p=>p.hp===0));
  assert.equal(JSON.stringify(st.posts),before);
  const again=postFlight(g,'watch');
  assert(again.front.stations.every(p=>p.hp===3),'repair and retry after overrun');
  key(g,'Escape');
});
console.log('[PASS] Primary station support on all three commercial routes, tactical upgrades and fleet recovery');

seeded(6,()=>{
  const g=pilot({ships:false,realm:6}),sb=postFlight(g,'mirror',true),f=sb.flagship;
  key(g,'KeyF');
  assert.equal(f.swordGuard.count,6);
  sb.projectiles.push({team:'enemy',x:f.x+60,y:f.y,vx:-200,vy:0,dmg:1,r:2,life:2,col:'#e35958'});
  frames(g,1/60);
  assert.equal(f.swordGuard.count,5);
  assert(sb.projectiles.some(p=>p.kind==='sky_shard' && p.homing));
  Space.renderSpaceBattle(drawing,g.canvas,g);
  const foe=sb.spawnRaider('fighter',f.x+127,f.y);
  sb.enemies.push(foe);
  const hp=foe.hp;
  g.keys={KeyD:true};
  key(g,'ShiftLeft');
  assert(foe.hp<hp);
  assert(f.dashCd<f.dashMaxCd);
  assert(!f.swordGuard);
  assert.equal(sb.projectiles.filter(p=>p.kind==='sky_shard').length,6);
  for(let i=0;i<3;i++) {
    f.fireCd=0;
    key(g,'Space');
  }
  assert.equal(sb.projectiles.filter(p=>p.kind==='sky_shard' && !p.homing).length,4);
  assert(!sb.projectiles.some(p=>p.kind==='railgun' && p.fromFlagship));
  key(g,'Escape');
});
console.log('[PASS] Independent body flight, aim guided triad, sword interception and dash release');

for (const mode of ['body','fleet','command']) seeded(103,()=>{
  const body=mode==='body';
  const host=pilot(body ? {realm:6,ships:false} : {}),wing=pilot();
  const messages=[];
  let localShip;
  if (mode==='command') {
    for (const g of [host,wing]) {
      const st=Port.ensureStarportState(g),ship=st.fleet[0];
      st.orbitalStarportLevel=1;
      assert(Port.refitShip(g,ship.uid,'command').ok);
      assert(Port.refitShip(g,ship.uid,'screen').ok);
      localShip=ship;
    }
  }
  function connect(g,id) {
    g.multiplayer={connected:true,isHost:id==='lead',playerId:id,hostId:'lead',roomCode:'outer',
      broadcastAction(game,kind,payload) {
        messages.push({playerId:id,kind,payload:JSON.parse(JSON.stringify(payload))});
        return true;
      }};
  }
  connect(host,'lead');
  connect(wing,'peer');
  const receive=(g,m)=>Space.handleCoopSpaceMessage(g,m.kind,m);
  const latest=kind=>messages.filter(m=>m.kind===kind).at(-1);
  wing.multiplayer.remotePlayersById={lead:{id:'lead',appearance:{seed:7781}}};
  const sb=postFlight(host,'forge',body);
  assert(receive(wing,latest('space_invite')));
  const joined=Space.joinCoopSpaceBattle(wing,wing.multiplayer.pendingSpaceInvite);
  assert(joined.ok);
  assert(receive(host,latest('space_join')));
  const snapshot=latest('space_sync');
  assert(snapshot.payload.boss.front);
  assert(!receive(wing,{...snapshot,playerId:'other'}));
  assert(!joined.sb.front);
  assert(receive(wing,snapshot));
  assert.equal(joined.sb.front.id,'forge');
  assert.equal(joined.sb.coop.hostFlagship.bodyFlight,body);
  assert.equal(joined.sb.coop.hostFlagship.bodyActor,body ? wing.multiplayer.remotePlayersById.lead : null);
  assert(!joined.sb.bodyFlight);
  assert(!joined.sb.flagship.helm && !joined.sb.allies.some(a=>a.shipId),'guests do not launch their own fleet');
  if (localShip) {
    assert.equal(joined.sb.coop.hostFlagship.helm.id,'swift_corvette');
    assert.equal(joined.sb.coop.hostFlagship.helm.mount,'screen');
    joined.sb.flagship.hp=1;
  }
  Space.renderSpaceBattle(drawing,wing.canvas,wing);
  assert(!Front.syncFront(joined.sb,[1,0,0,0,0,0,0,[[NaN]],[]]));
  assert(!Front.controlPost(wing));
  const p=sb.front.stations[0],target=joined.sb.front.stations[0];
  assert.equal(Front.frontTarget(joined.sb,p.x,p.y),'post');
  assert(Space.toggleCoopSpaceRole(wing).ok);
  assert(receive(host,latest('space_join')));
  aim(joined.sb,target);
  frames(wing,0.3);
  const shot=latest('space_fire');
  assert.equal(shot.payload.targetKind,'post');
  assert(!receive(host,{...shot,playerId:'other'}));
  assert(!receive(host,{...shot,payload:{...shot.payload,battleId:''}}));
  assert(!receive(host,{...shot,payload:{...shot.payload,battleId:'other'}}));
  assert.equal(target.hp,p.hp);
  assert(receive(host,shot));
  assert(p.hp<target.hp,'only the leader may apply direct post damage');
  const after=p.hp;
  assert(receive(host,{...shot,payload:{...shot.payload,tx:0,ty:0}}));
  assert.equal(after,p.hp,'a distant miss cannot damage a station');
  const both=[host.inv.credits,wing.inv.credits];
  fight(host,sb,'take',30);
  assert.equal(messages.filter(m=>m.kind==='space_victory').length,1);
  const win=latest('space_victory');
  assert(!receive(wing,win),'missing final snapshot cannot claim unresolved post');
  assert(receive(wing,latest('space_sync')));
  assert.equal(joined.sb.front.stations[0].status,'friendly');
  assert(!receive(wing,{...win,playerId:'other'}));
  assert(receive(wing,win));
  assert(host.inv.credits>both[0] && wing.inv.credits>both[1]);
  assert.equal(host.inv.credits-both[0],wing.inv.credits-both[1]);
  assert.deepEqual(host.starportIndustry.posts.forge,wing.starportIndustry.posts.forge);
  assert(!wing.starportIndustry.posts.forge.online);
  const current=wing.inv.credits;
  assert(!receive(wing,win));
  assert.equal(wing.inv.credits,current);
  if (localShip) {
    assert.equal(localShip.integrity,localShip.hull);
    assert(!wing.starportIndustry.yardCredit);
  }
});
console.log('[PASS] Joined gunner input, authoritative post damage, final snapshot and participant-only one-time reward');

seeded(23,()=>{
  const shot={prevX:0,prevY:0,x:64,y:0,r:2,dmg:200,fromFlagship:true,team:'ally'};
  assert.equal(Front.impactTime(shot,{x:32,y:0},6),0.375);
  assert.equal(Front.impactTime(shot,{x:32,y:9},6),Infinity);
  assert.equal(Front.impactTime(shot,{x:32,y:8},6),0.5);
  assert.equal(Front.impactTime({...shot,prevX:64},{x:65,y:0},6),0);
  assert.equal(Front.impactTime({...shot,prevX:64},{x:32,y:0},6),Infinity);
  const g=pilot({ships:false,realm:6});
  const s=launch(g,mine,'body_transcend');
  const near={x:18,y:0,r:4,hp:400},far={x:44,y:0,r:4,hp:400};
  s.asteroids=[far,near];
  assert(Port.checkSpaceZoneProjectileHit(g,s,shot));
  assert.equal(near.hp,200);
  assert.equal(far.hp,400);
  home(g);
  const tow=start(g,yard,'body_transcend');
  tow.fieldOp.mines=[{x:31,y:0,hp:80}];
  assert(Ops.hitMagnet(g,tow,shot));
  home(g);
  const escort=start(g,port,'body_transcend');
  escort.fieldOp.point={x:32,y:0}; escort.fieldOp.guard=0;
  assert(Ops.hitCourier(escort,{...shot,team:'enemy'}));
  home(g);

  const sb=postFlight(g,'forge',true),f=sb.flagship;
  f.invuln=0;
  const shield=f.shield;
  sb.projectiles.push({team:'enemy',kind:'e_laser',x:f.x-33,y:f.y,vx:1380,vy:0,dmg:30,r:2,life:1,col:'#f69696'});
  Space.updateSpaceBattle(g,0.05);
  assert(f.shield<shield,'fast shot crosses small body hitbox between two samples');
  frames(g,1);
  assert(sb.front.pods.some(p=>p.kind==='drone'));
  const repair=sb.front.pods[0];
  assert(Front.strikePost(sb,{...shot,x:repair.x+30,prevX:repair.x-30,y:repair.y,prevY:repair.y}));
  assert.equal(repair.hp,0);
  frames(g,0.1);
  assert.equal(sb.front.pods.length,0);
  key(g,'Escape');
});
seeded(7,()=>{
  for(const evade of [true,false]) {
    const g=pilot(),sb=postFlight(g,'lance'),p=sb.front.stations[0],f=sb.flagship;
    const damage=[];
    Front.tickFront(sb,1.4,n=>damage.push(n),()=>{});
    assert(p.cooldown<1.1);
    const angle=p.angle;
    if (evade) f.y+=140;
    Front.tickFront(sb,1.1,n=>damage.push(n),()=>{});
    assert.equal(p.angle,angle);
    assert.equal(damage.length,evade?0:1);
    Space.renderSpaceBattle(drawing,g.canvas,g);
    key(g,'Escape');
  }
  const g=pilot(),sb=postFlight(g),p=sb.front.stations[0],f=sb.flagship,damage=[];
  Front.tickFront(sb,2.5,n=>damage.push(n),()=>{});
  assert(p.wave>0);
  for(let i=0;i<100;i++) Front.tickFront(sb,1/60,n=>damage.push(n),()=>{});
  assert.deepEqual(damage,[205]);
  f.x=p.x;f.y=p.y;
  for(let i=0;i<360;i++) Front.tickFront(sb,1/60,n=>damage.push(n),()=>{});
  assert.deepEqual(damage,[205]);
  key(g,'Escape');
});
console.log('[PASS] Swept collision on hulls, payloads and mines, repair interception, safe inner ring and committed targeting');

seeded(12761,()=>{
  const g=pilot({ships:false,realm:6});
  const sb=postFlight(g,'mirror',true),f=sb.flagship;
  const button=sb.hudRefs.root.querySelector('#sbSkillLmb');
  const pointer={type:'pointerdown',button:0,pointerId:1,stopPropagation(){}};
  button.pointerdown(pointer);
  assert.equal(f.shotCounter,1);
  frames(g,0.6);
  assert(f.shotCounter>1);
  button.pointercancel();
  const previous=f.shotCounter;
  frames(g,0.6);
  assert.equal(f.shotCounter,previous);
  button.click({...pointer,type:'click',detail:0});
  assert.equal(f.shotCounter,previous+1);
  key(g,'KeyF');
  assert.equal(f.swordGuard.duration,9);
  key(g,'Escape');
  const next=postFlight(g,'mirror',true);
  key(g,'Digit3');
  key(g,'KeyF');
  assert.equal(next.flagship.swordGuard.duration,6.5);
  button.pointerdown(pointer);
  assert.equal(next.flagship.shotCounter,0,'stale HUD cannot fire into a new mission');
  key(g,'Escape');
});
console.log('[PASS] HUD hold, release, keyboard click, stale mission guard and body-specific tactics');
