import assert from 'node:assert/strict';
import * as Space from '../js/spacebattle.js';
import * as Port from '../js/starportIndustry.js';
import * as Core from '../js/coreOverhaul.js';
import * as Save from '../js/saveMigrator.js';
import * as Front from '../js/spaceFront.js';
import * as Fleet from '../js/spaceFleet.js';
import {drawing,element,pilot,launch,key,frames,seeded,mine,yard,port,home,aim,fight} from './spaceFixture.mjs';

const line='blockade_fleet';
const ids=Object.keys(Port.STARSHIP_BLUEPRINTS);
function prepare(id) {
  const g=pilot({ships:false});
  g.inv.credits=18000;
  const buy=Port.orderStarship(g,'buy',id);
  assert(buy.ok,id);
  const ship=buy.ship;
  assert(Port.refitShip(g,ship.uid,'command').ok);
  return {g,ship,st:g.starportIndustry};
}
function command(id,zone=yard,mount) {
  const {g,ship,st}=prepare(id);
  if (mount) {
    st.orbitalStarportLevel=1;
    assert(Port.refitShip(g,ship.uid,mount).ok);
  }
  const sb=launch(g,zone), f=sb.flagship;
  assert.equal(f.helm.id,id);
  assert(!sb.allies.some(a=>a.shipId===ship.uid));
  return {g,sb,f,ship,st};
}
function shoot(g,sb) {
  const i=sb.projectiles.length;
  assert(key(g,'Space'));
  return sb.projectiles.slice(i).filter(p=>p.fromFlagship);
}
const enemyRound=(sb,dmg)=>sb.projectiles.push({
  team:'enemy',x:sb.flagship.x+12,y:sb.flagship.y,vx:-600,vy:0,dmg,r:3,life:2,col:'#e35958',
});
assert.deepEqual(ids.sort(),Object.keys(Fleet.HELMS).sort());
const rounds={swift_corvette:[2,'railgun'],mining_barge:[3,'plasma'],torpedo_frigate:[6,'torpedo'],
  sword_cruiser:[6,'sky_shard'],aegis_carrier:[2,'plasma'],dreadnought_titan:[1,'gold_lance']};
for (const id of ids) {
  seeded(13,()=>{
    const {g,sb,ship,f}=command(id);
    assert.equal(Port.refitShip(g,ship.uid,'command').reason,'in_flight');
    const shots=shoot(g,sb);
    assert.deepEqual([shots.length,shots[0].kind],rounds[id]);
    assert(!shoot(g,sb).length,'no bypass through repeated Space');
    Space.renderSpaceBattle(drawing,g.canvas,g);
    f.hp=f.maxHp/2;
    home(g);
    assert.equal(ship.integrity,Math.floor(ship.hull/2));
    assert(!Fleet.settleSortie(g,sb));
    const again=launch(g,mine);
    assert.equal(again.flagship.hp,Math.round(again.flagship.maxHp*ship.integrity/ship.hull));
    assert.equal(again.flagship.shield,again.flagship.maxShield);
    home(g);
    assert.equal(ship.integrity,Math.floor(ship.hull/2),'no damage on untouched flights');
  });
  for(const fps of [30,60,120]) seeded(13,()=>{
    const {g,sb,f}=command(id);
    aim(sb,{x:f.x+450,y:f.y});
    frames(g,4.4,fps);
    assert.equal(f.shotCounter,Math.ceil(4.4/Fleet.HELMS[id].period-1e-8),id+' '+fps);
    home(g);
  });
}
console.log('[PASS] Six equipped primary weapons at three frame rates, activation, carry-over and no duplicate escort');

seeded(13,()=>{
  const {g,sb,f}=command('swift_corvette',yard,'boost');
  assert.equal(Fleet.propulsion(f),1.2*1.15);
  g.keys.KeyD=true;
  key(g,'ShiftLeft');
  assert.equal(shoot(g,sb).length,3);
  assert(Fleet.helmReadout(sb).includes('1.6'));
  frames(g,1.8);
  assert.equal(shoot(g,sb).length,2);
  home(g);
});
seeded(13,()=>{
  const {g,sb,f}=command('mining_barge',mine);
  const first=shoot(g,sb);
  aim(sb,{x:f.x+630,y:f.y});
  frames(g,.8);
  assert.equal(f.helm.focus,1);
  f.fireCd=0;
  const last=shoot(g,sb);
  assert(Math.abs(last[0].angle-last[2].angle)<.1);
  assert(last[0].life>first[0].life && first[0].life<.5);
  aim(sb,{x:f.x+630,y:f.y});
  frames(g,1/60);
  assert(Fleet.helmReadout(sb).includes('靠近'));
  sb.mouseDown=false;
  frames(g,.45);
  assert.equal(f.helm.focus,0);
  home(g);
});
seeded(13,()=>{
  const {g,sb,f}=command('torpedo_frigate');
  const near=sb.spawnRaider('fighter',f.x+108,f.y+60),mark=sb.spawnRaider('fighter',f.x+486,f.y);
  sb.enemies.push(near,mark);
  sb.mouseWorldX=mark.x; sb.mouseWorldY=mark.y;
  const shots=shoot(g,sb);
  assert.equal(shots.filter(p=>p.angle>0).length,3);
  assert.equal(shots.filter(p=>p.angle<0).length,3);
  assert(shots.every(p=>p.mark===mark));
  assert(Fleet.helmReadout(sb).includes('锁定'));
  home(g);
});
seeded(13,()=>{
  const {g,sb,f}=command('sword_cruiser');
  f.invuln=0;
  enemyRound(sb,100);
  frames(g,1/60);
  assert.equal(f.helm.blades,3);
  assert.equal(f.shield,f.maxShield);
  frames(g,1.2);
  assert.equal(f.helm.blades,8);
  assert.equal(shoot(g,sb).length,10);
  assert.equal(f.helm.blades,0);
  home(g);
});
seeded(13,()=>{
  const {g,sb,f}=command('aegis_carrier');
  const [close,far]=sb.allies;
  close.x=f.x+200; far.x=f.x+400;
  close.y=far.y=f.y;
  close.shield=far.shield=0;
  for(let i=1;i<=4;i++){
    f.fireCd=0;
    const shots=shoot(g,sb);
    assert.equal(shots.length,2);
    for(const shot of shots) assert.equal(Math.round(Math.hypot(shot.x-f.x,shot.y-f.y)),43);
    assert.equal(close.shield,i===4?25:0);
    assert(!far.shield);
  }
  home(g);
});
seeded(13,()=>{
  const {g,sb,f}=command('dreadnought_titan');
  const foes=[100,178,256,334].map(dx=>{
    const e=sb.spawnRaider('fighter',f.x+dx,f.y);
    e.hp=e.maxHp=9999; e.shield=0;
    sb.enemies.push(e);
    return e;
  });
  const [first]=shoot(g,sb);
  frames(g,.25);
  assert.equal(first.pierced.size,3);
  assert(!sb.projectiles.includes(first));
  assert(foes.slice(0,3).every(e=>e.hp<9999));
  assert.equal(foes[3].hp,9999);
  assert(foes[0].hp<foes[1].hp && foes[1].hp<foes[2].hp);
  home(g);
});
console.log('[PASS] Dash pulse, focused drill and range, acquired torpedoes, blades, drone support and three diminishing hits');

seeded(13,()=>{
  const {g,ship,st}=prepare('swift_corvette');
  const uid=ship.uid,fit=action=>Port.refitShip(g,uid,action);
  g.isHost=false;
  assert.equal(fit('command').reason,'host_only');
  g.isHost=true;
  assert.equal(fit('boost').reason,'need_yard');
  assert.equal(fit('repair').reason,'full');
  assert(!fit('toString').ok);
  st.orbitalStarportLevel=1;
  const kit=Core.ensureCoreOverhaulState(g);
  kit.pocket.copper=6;
  Core.reconcilePocketAndStorage(g);
  const before={...g.inv};
  assert.equal(fit('boost').reason,'insufficient_materials');
  assert.deepEqual(g.inv,before);
  g.inv.copper+=7;
  Core.reconcilePocketAndStorage(g);
  assert.equal(Core.storedUnits(g,'copper'),10);
  assert(fit('boost').ok);
  assert.equal(Core.storedUnits(g,'copper'),4);
  assert.equal(g.inv.battery,before.battery-2);
  assert(fit('relay').ok);
  assert.equal(Core.storedUnits(g,'copper'),0);
  assert.equal(g.inv.copper,6);
  assert.equal(kit.pocket.copper,6);
  assert.equal(g.inv.chip,before.chip-3);
  assert.equal(g.inv.battery,before.battery-3);
  assert.equal(ship.mount,'relay');
  const paid={...g.inv};
  assert(fit('relay').ok && !ship.mount);
  assert(fit('boost').ok && ship.mount==='boost');
  assert(fit('relay').ok && ship.mount==='relay');
  assert.deepEqual(g.inv,paid);
  assert.deepEqual(ship.fitted,['boost','relay']);
  const sb=launch(g,yard);
  const first=shoot(g,sb);
  assert.equal(first.filter(p=>p.art==='relay').length,2);
  frames(g,.3);
  assert(!shoot(g,sb).some(p=>p.art==='relay'));
  frames(g,1.6);
  assert.equal(shoot(g,sb).filter(p=>p.art==='relay').length,2);
  sb.flagship.hp=sb.flagship.maxHp*.25;
  home(g);
  const cost=Port.shipServiceQuote(g,uid,'repair').cost;
  st.orbitalStarportLevel=0;
  const raw=Port.shipServiceQuote(g,uid,'repair').cost;
  assert(raw.iron>cost.iron && raw.copper>cost.copper);
  st.orbitalStarportLevel=1;
  assert.equal(fit('repair').reason,'insufficient_materials');
  assert.equal(g.inv.iron,before.iron,'partial supplies cannot be spent');
  g.inv.copper+=cost.copper;
  Core.reconcilePocketAndStorage(g);
  assert(fit('repair').ok);
  assert.equal(g.inv.copper,6);
  assert.equal(kit.pocket.copper,6);
  assert.equal(g.inv.iron,before.iron-cost.iron);
  assert.equal(ship.integrity,ship.hull);
  assert(!fit('contract').ok);
  assert(fit('command').ok);
  assert(!Port.getFleetSummary(g).command);
  const baseline=launch(g,mine);
  assert(!baseline.flagship.helm);
  const al=baseline.allies.find(a=>a.shipId===uid);
  assert.equal(al.mount,'relay');
  al.hp--;
  home(g);
  assert.equal(ship.integrity,ship.hull-1);
  const charge=Port.shipServiceQuote(g,uid,'contract').cost.credits;
  const money=g.inv.credits;
  assert(fit('contract').ok);
  assert.equal(g.inv.credits,money-charge);
  assert(!fit('contract').ok);
  const info=element('div'),act=element('div'),picked=[];
  Port.mountFleetDesk(g,Port.getFleetSummary(g),uid,{info,act,pick:(kind,id)=>picked.push([kind,id]),zone:yard});
  assert.equal(info.children[2].children.length,3);
  act.children[0].click();
  assert.equal(st.commandUid,uid);
  act.children[1].click();
  assert.deepEqual(picked,[['fleet_refit',uid],['space_zone',yard]]);
});
console.log('[PASS] Factory and dock checks, material costs, protected pocket, relay cadence, original flagship and paid repairs');

for(const mount of [null,'screen']) seeded(13,()=>{
  const {g,sb,f}=command('swift_corvette',yard,mount);
  f.shield=0; f.invuln=0;
  const hp=f.hp;
  enemyRound(sb,100);
  frames(g,1/60);
  const loss=hp-f.hp;
  assert(mount ? loss>67 && loss<=70 : loss>97 && loss<=100);
  home(g);
});
seeded(13,()=>{
  const {g,ship,st}=prepare('torpedo_frigate');
  const second=Port.orderStarship(g,'buy','aegis_carrier').ship;
  const sb=launch(g,mine);
  const a=sb.allies.find(a=>a.shipId===second.uid);
  assert(a);
  a.hp=0;
  sb.allies.splice(sb.allies.indexOf(a),1);
  sb.flagship.hp=0;
  home(g);
  assert(!st.commandUid && !ship.integrity && !second.integrity);
  assert.equal(Port.refitShip(g,ship.uid,'command').reason,'disabled');
  assert.equal(Port.getFleetSummary(g).totalShips,0);
  assert.equal(Port.getFleetSummary(g).damaged.length,2);
  assert(Port.hasSpaceTransport(g,yard));
  const rescue=launch(g,yard);
  assert(!rescue.flagship.helm && !rescue.allies.some(a=>a.shipId));
  home(g);
  assert(Port.refitShip(g,ship.uid,'repair').ok);
  assert.equal(Port.getFleetSummary(g).totalShips,1);
  assert.equal(Port.getFleetSummary(g).damaged.length,1);
  assert(Port.refitShip(g,ship.uid,'command').ok);
  g.player.realm=6;
  const body=launch(g,mine,'body_transcend');
  assert(body.bodyFlight && !body.flagship.helm && !body.allies.some(a=>a.shipId));
  body.flagship.hp=1;
  home(g);
  assert.equal(ship.integrity,ship.hull);
  assert.equal(st.commandUid,ship.uid);
});
console.log('[PASS] Actual armor absorption, disabled ships, lost escorts, fallback vessel and independent body transit');

seeded(13,()=>{
  const {g,ship,st}=prepare('sword_cruiser');
  st.orbitalStarportLevel=1;
  assert(Port.refitShip(g,ship.uid,'screen').ok);
  ship.integrity=117;
  st.yardCredit=true;
  const data=Save.serializeExtensions(g), fresh=pilot({ships:false});
  const read=()=>{ Save.hydrateExtensions(fresh,data); return fresh.starportIndustry; };
  let other=read();
  assert(other.yardCredit && other.commandUid===ship.uid);
  assert.deepEqual([other.fleet[0].mount,other.fleet[0].integrity],['screen',117]);
  const raw=data.starport_industry.data;
  Object.assign(raw.fleet[0],{integrity:-20,fitted:['screen','bogus','screen'],mount:'boost'});
  raw.yardCredit='true';
  other=read();
  assert(!other.commandUid && !other.fleet[0].integrity && !other.yardCredit);
  assert.deepEqual(other.fleet[0].fitted,['screen']);
  assert(!other.fleet[0].mount);
  for(const tag of ['integrity','fitted','mount']) delete raw.fleet[0][tag];
  delete raw.commandUid;
  other=read();
  assert.equal(other.fleet[0].integrity,ship.hull);
  assert.deepEqual(other.fleet[0].fitted,[]);
  const original=launch(fresh,port);
  assert(!original.flagship.helm);
  home(fresh);
});
console.log('[PASS] Saved command, integrity, fittings and repair credit, sanitized records and old fleet hydration');

for(const id of ids) seeded(13,()=>{
  const {g,sb,f,ship,st}=command(id,line);
  fight(g,sb,'take',60,()=>{
    if (id!=='mining_barge' || sb.front.stations[0].status==='hostile') return;
    g.keys.KeyD=sb.boss.x-f.x>335;
    g.keys.KeyA=sb.boss.x-f.x<180;
    g.keys.KeyW=f.y-sb.boss.y>80;
    g.keys.KeyS=f.y-sb.boss.y<-80;
  });
  assert(st.posts.mirror.owned);
  const damaged=ship.integrity<ship.hull;
  assert.equal(!!st.yardCredit,damaged);
  if (!damaged) return;
  const inv={...g.inv};
  assert(Port.refitShip(g,ship.uid,'redeem').ok);
  assert.equal(ship.integrity,ship.hull);
  assert(!st.yardCredit);
  ship.integrity--;
  assert.equal(Port.refitShip(g,ship.uid,'redeem').reason,'no_credit');
  assert.deepEqual(g.inv,inv);
});
console.log('[PASS] Six real capture victories with retained battle damage and one-time station credit');

for(const fps of [30,60,120]) seeded(31,()=>{
  const {g,sb,f}=command('swift_corvette');
  sb.cosmicLaws.effects.cdMult=.5;
  sb.factionMods.atkSpeedMult=3;
  aim(sb,{x:f.x+450,y:f.y});
  frames(g,4.4,fps);
  assert.equal(f.shotCounter,240,'late-game sustained fire at '+fps);
  sb.mouseDown=false;
  frames(g,.4,fps);
  assert.equal(shoot(g,sb).length,2,'idle time cannot stockpile rounds');
  home(g);
});
seeded(91,()=>{
  const {g,sb,f}=command('swift_corvette');
  const foe=sb.spawnRaider('fighter',f.x+496,f.y);
  sb.enemies.push(foe);
  foe.vx=0; foe.vy=130;
  sb.mouseWorldX=foe.x;
  sb.mouseWorldY=foe.y;
  const {lead}=Fleet.aimGuide(sb);
  assert(lead && lead.y>foe.y && lead.x===foe.x);
  const dt=(lead.y-foe.y)/foe.vy;
  assert(Math.abs(Math.hypot(lead.x-f.x,lead.y-f.y)-dt*f.helm.spec.velocity)<1e-5);
  Space.renderSpaceBattle(drawing,g.canvas,g);
  home(g);
});
seeded(16,()=>{
  const {g,sb,f}=command('torpedo_frigate');
  const foe=sb.spawnRaider('fighter',f.x+112,f.y-103);
  sb.enemies.push(foe);
  assert(Space.handleSpaceBattleMouse(g,'down',foe.x-sb.camera.x+640,foe.y-sb.camera.y+360,0));
  assert.equal(Fleet.aimGuide(sb).key,'lock');
  assert.equal(sb.projectiles.filter(p=>p.mark===foe).length,6,'first click uses new pointer position before a frame');
  Space.handleSpaceBattleMouse(g,'up',640,360,0);
  home(g);
});
console.log('[PASS] Full overdrive at three frame rates, leading aim and same-frame lock on click');

function replay(id,body=false,fps=60) {
  const {g,st}=prepare(id);
  g.player.realm=6;
  st.posts.mirror={owned:true,online:true,wins:2};
  const sb=launch(g,line,body?'body_transcend':'fleet'), f=sb.flagship, front=sb.front;
  frames(g,4.16,fps);
  const p=front.pods.find(p=>p.kind==='snare');
  assert(p && p.eta>2.9);
  assert(Front.statusLine(sb).includes('锁舰雷'));
  return {g,sb,f,p};
}
for (const id of ids) seeded(29,()=>{
  const {g,sb,f,p}=replay(id);
  f.shield=0;
  f.invuln=4;
  Space.renderSpaceBattle(drawing,g.canvas,g);
  for(let i=0;i<152 && p.hp>0;i++) {
    aim(sb,p);
    Space.updateSpaceBattle(g,1/60);
  }
  frames(g,.05);
  assert(p.hp===0 && p.eta>0 && !sb.front.pods.includes(p),id+' must be able to counter');
  assert(f.shield>=Math.floor(f.maxShield*.16));
  assert(sb.floats.some(v=>v.text.includes('反击回盾')));
  key(g,'Escape');
});
for(const fps of [30,60,120]) for(const action of ['stay','avoid','counter']) seeded(35,()=>{
  const {g,sb,f,p}=replay('swift_corvette',action==='counter',fps);
  const previous=f.hp+f.shield;
  if (action==='counter') {
    g.keys={KeyD:true,KeyS:true};
    assert(key(g,'ShiftLeft'));
    frames(g,.1,fps);
    assert(!p.hp && p.eta>0);
    assert(sb.floats.some(row=>row.text.includes('反击回盾')));
  } else {
    if (action==='avoid') g.keys={KeyA:true};
    frames(g,3.15,fps);
    assert(!p.hp && p.eta<=0);
    assert(sb.floats.some(row=>row.text.includes(action==='stay'?'敌舰回盾':'避开锁舰雷')));
    if (action==='stay') assert(previous-f.hp-f.shield>=f.maxShield*.4);
  }
  assert(!sb.front.pods.includes(p));
  key(g,'Escape');
});
seeded(77,()=>{
  const {g,sb,p}=replay('torpedo_frigate');
  const join={coop:{isRunHost:false,targetName:'封锁线 · 曜镜台'},boss:{}};
  const data=Front.packFront(sb.front);
  assert(Front.syncFront(join,data));
  const old=join.front;
  assert.equal(Front.aimedPod(join,p.x,p.y).kind,'snare');
  assert(!Front.tickFront(join,1,assert.fail,assert.fail));
  assert(!Front.strikePost(join,{x:p.x,y:p.y,r:5,dmg:p.hp}));
  for(const value of [NaN,-1,4]) {
    const malformed=structuredClone(data);
    malformed[8].find(r=>r[0]===3)[6]=value;
    assert(!Front.syncFront(join,malformed));
    assert.equal(join.front,old);
  }
  sb.coop={isRunHost:true};
  assert(Front.remotePostFire(sb,'intercept',sb.flagship.x,sb.flagship.y,p.x,p.y,p.hp));
  assert.equal(p.hp,0);
  let counter=0;
  for (let i=0;i<3;i++) Front.tickFront(sb,1/60,assert.fail,()=>counter++);
  assert.equal(counter,1);
  sb.coop=null;
  key(g,'Escape');
});
console.log('[PASS] Replay snare at three frame rates, six counters, body dash, safe sidestep, hostile pulse and guest interception');
