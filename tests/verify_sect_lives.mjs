import assert from 'node:assert/strict';
import * as Entities from '../js/entities.js';
import * as World from '../js/world.js';
import * as Sim from '../js/colonySim.js';
import * as Kin from '../js/kinship.js';
import * as Lives from '../js/sectLives.js';
import * as Core from '../js/coreRegistry.js';
import * as Save from '../js/saveMigrator.js';
import * as Net from '../js/netAuthority.js';
import { ITEMS, TILE_SIZE } from '../js/config.js';

const copy = data => JSON.parse(JSON.stringify(data));
const at = cell => (cell+.5)*TILE_SIZE;
const channel = Core.getSyncChannel('sect_lives');
const command = Core.getNetCommand('sect_lives:decide');
const active = g => g.sectLives.stories[0];
const row = (g,d) => g.sectLives.rows.find(r => r.id === d.lifeId);
const pair = g => Object.values(g.sectKinship.pairs)[0];
function arena(count = 2) {
  const surface = World.createSurfaceWorld(12761, {wildernessStart:true});
  const x = at(surface.spawnX), y = at(surface.spawnY);
  const disciples = Array.from({length:count},(_,i) => {
    const d = Sim.ensureDiscipleProfile(Entities.createDisciple(x+i*32,y,'worker',['春禾','白露','知冬'][i] || '客'+i));
    d.traits = ['kind','tough'];
    d.trait = {};
    d.schedule.fill('anything');
    d.skills.melee=6;
    d.skills.shooting=2;
    d.needs={ rest:60, hunger:80, recreation:60, comfort:70 };
    for (const k in d.colonyWorkPriorities) d.colonyWorkPriorities[k] = 0;
    d.workPriorities = {guard:0,doctor:0,farm:0,build:0,mine:0,chop:0,craft:0,haul:0};
    return d;
  });
  return {
    day:1,year:1,era:1,timeOfDay:11,running:true,elapsed:0,simElapsed:0,activeLayer:'surface',
    worlds:{surface},enemies:{surface:[]},disciples,beasts:[],merchants:[],lootDrops:[],inv:{rice:8},ITEMS,
    projectiles:[],effects:[],telegraphs:[],squadOrder:'follow',activePolicies:[],starterCrates:[],
    stats:{kills:0},ownedEquip:['wood_sword'],weather:{},power:{},unlockedTechs:[],
    player:{x,y,realm:0,cult:0,qi:500,maxQi:500,hp:1000,maxHp:1000,hunger:100,sanity:100,weapon:'wood_sword'},
    getCurrentWorld(){return this.worlds[this.activeLayer];},
    getCurrentEnemies(){return this.enemies[this.activeLayer];},
    hasTech(){return false;},hasPolicy(){return false;},isUnlocked(){return true;},
    addItem(id,n){this.inv[id]=(this.inv[id]||0)+n;},
    audio:{play(){}},ui:{updateHud(){}},toast(){},spawnFloat(){},spawnParticles(){},addLog(){},
    addScreenShake(){},syncBackpack(){},triggerPlayerAction(){},
  };
}
function tick(g,seconds,entities=true,fps=20) {
  const dt=1/fps;
  for (let i=0;i<Math.round(seconds*fps);i++) {
    g.elapsed += dt;
    g.simElapsed += dt;
    if (entities) Entities.updateDisciples(g,dt);
    Kin.updateDiscipleKinship(g,dt);
  }
}
function reload(g) {
  const next = arena(0);
  const ext = Save.serializeExtensions(g);
  assert.ok(ext.sect_lives);
  assert.equal(Save.validateExtSection(ext).ok,true);
  for(const k of ['day','year','timeOfDay','elapsed','simElapsed','disciples','sectKinship','sectChronicle']) {
    if(g[k] !== undefined) next[k] = copy(g[k]);
  }
  Kin.ensureKinshipState(next);
  assert.ok(Save.hydrateExtensions(next,copy(ext)).hydrated.includes('sect_lives'));
  return next;
}
function rescue(g) {
  const [a,b]=g.disciples;
  Kin.recordDiscipleInteraction(g,b,a,'rescue');
  tick(g,.8,false);
  assert.equal(active(g)?.kind,'rescue');
  assert.equal(active(g).who,a.lifeId);
  assert.equal(active(g).peer,b.lifeId);
}
{
  const g = arena();
  Save.hydrateExtensions(g,undefined);
  assert.equal(Lives.pendingSectLives(g),0);
  tick(g,5);
  assert.equal(active(g)?.kind,'meet',JSON.stringify(g.disciples.map(d=>d.state)));
  assert.equal(Lives.pendingSectLives(g),1);
  assert.equal(Lives.sectLivesTab(g),'心愿 · 1');
  const [a,b]=g.disciples;
  a.x -= 112;
  const start=a.x;
  assert.ok(Lives.chooseSectPlan(g,active(g),'now').ok);
  assert.equal(Lives.chooseSectPlan(g,active(g),'now').reason,'closed');
  tick(g,.5);
  assert.ok(a.x > start);
  assert.equal(active(g).spent,0);
  tick(g,2);
  assert.ok(active(g).spent > 0);
  const progress=active(g).spent;
  a.drafted = true;
  tick(g,1);
  assert.equal(active(g).spent,progress);
  a.drafted = false;
  b._haulCarrying = {itemId:'wood'};
  assert.equal(Sim.runDiscipleVisit(g,a,.05,Entities.stepToDuty,80),false);
  delete b._haulCarrying;
  const next=reload(g);
  assert.equal(active(next).spent,progress);
  tick(next,7);
  assert.equal(active(next),undefined);
  assert.equal(pair(next).friendship,10);
  assert.equal(pair(next).sharedMemories[0].kind,'promise');
  assert.equal(next.sectChronicle.length,1);
  const [c,d]=next.disciples;
  assert.equal(Lives.lifeWorkRate(c),1.12);
  assert.equal(Lives.lifeWorkRate(d),1.12);
  assert.ok(Sim.computeColonistThoughts(next,c).thoughts.some(t=>t.label==='意气相投' && t.delta===10));
  d.x+=350;
  assert.equal(Lives.lifeWorkRate(c),1);
  const again=reload(next);
  tick(again,1,false);
  assert.equal(again.sectChronicle.length,1);
  assert.equal(pair(again).friendship,10);
  assert.equal(row(again,again.disciples[1]).log.length,1);
  again.day += 3;
  tick(again,1,false);
  assert.equal(Lives.lifeThought(again.disciples[0]),null);
}

function training(g) {
  const w=g.worlds.surface, tile=World.getTile(w,w.spawnX,w.spawnY+1,true);
  tile.building={id:'training_dummy',hp:200,maxHp:200,blueprint:false};
  World.syncBuildingIndexForTile(w,tile);
  const d=g.disciples[0];
  d.workPriorities.guard=1;
  d._aiThinkTimer=0;
  d._aiTask=null;
  return d;
}
// 由实体亲自使用演武桩，不让节庆赠礼和静止状态推进专长。
{
  const g=arena(), a=training(g);
  a.state='演武修练';
  Kin.grantDiscipleXp(a,25,g);
  tick(g,1,false);
  assert.equal(active(g),undefined);
  tick(g,3);
  assert.equal(active(g)?.kind,'craft',JSON.stringify(g.disciples.map(d=>d.state)));
  assert.equal(active(g).job,'melee');
  assert.ok(Lives.chooseSectPlan(g,active(g),'now').ok);
  const base=a.skills.melee;
  tick(g,7.1);
  assert.equal(active(g).plan,'practice');
  const progress=active(g).practice;
  Kin.grantDiscipleXp(a,45,g);
  tick(g,4,false);
  assert.equal(active(g).practice,progress);
  assert.equal(a.skills.melee,base);
  const next=reload(g);
  const d=training(next);
  tick(next,3.5);
  assert.equal(active(next),undefined);
  assert.equal(row(next,d).mastery.rank,1);
  assert.equal(d.skills.melee,base+1);
  assert.ok(Math.abs(Lives.lifeWorkRate(d)-1.16)<.0001);
  next.day+=4;
  tick(next,1,false);
  d.state='打理灵田';
  assert.equal(Lives.lifeWorkRate(d),1);
  d.state='演武修练';
  assert.equal(Lives.lifeWorkRate(d),1.04);
}
{
  const g=arena(1);
  training(g);
  tick(g,3);
  const s=active(g);
  assert.equal(s.kind,'craft');
  assert.equal(s.peer,'');
  assert.equal(Lives.chooseSectPlan(g,s,'now').ok,false);
  assert.equal(Lives.chooseSectPlan(g,s,'free').ok,false);
  assert.equal(Lives.chooseSectPlan(g,s,'alone').ok,true);
  tick(g,2);
  assert.ok(s.practice > 0 && s.practice < 48);
  tick(g,4);
  assert.equal(row(g,g.disciples[0]).mastery.rank,1);
  assert.equal(Object.keys(g.sectKinship.pairs).length,0);
}
{
  const g=arena(), [a,b]=g.disciples;
  a.hp=26;
  b.colonyWorkPriorities.doctor=1;
  b.workPriorities.doctor=1;
  tick(g,1.6);
  assert.ok(a.hp>26);
  assert.equal(active(g)?.kind,'rescue');
  assert.equal(active(g).peer,b.lifeId);
  assert.equal(active(g).who,a.lifeId);
  assert.equal(Lives.chooseSectPlan(g,active(g),'alone').ok,false);
  a.schedule.fill('work');
  assert.equal(Lives.chooseSectPlan(g,active(g),'free').reason,'schedule');
  Sim.setScheduleHour(a,14,'joy');
  assert.ok(Lives.chooseSectPlan(g,active(g),'free').ok);
  tick(g,2);
  assert.equal(active(g).spent,0);
  a.hp=90;
  g.timeOfDay=14;
  const relation=pair(g).friendship;
  tick(g,8);
  assert.equal(pair(g).friendship,relation+19);
  assert.equal(row(g,b).echo.mood,9);
  assert.equal(row(g,a).echo.mood,10);
}
{
  const g=arena(), [a,b]=g.disciples;
  rescue(g);
  assert.ok(Lives.chooseSectPlan(g,active(g),'shift').ok);
  tick(g,.1,false);
  assert.equal(pair(g).friendship,8);
  assert.equal(Lives.lifeWorkRate(a),1.1);
  assert.equal(Lives.lifeWorkRate(b),1);
  assert.equal(Lives.lifeThought(a).delta,-6);
  g.day=3;
  tick(g,18,false);
  assert.equal(active(g).kind,'mend');
  assert.ok(Lives.chooseSectPlan(g,active(g),'now').ok);
  tick(g,8);
  assert.equal(pair(g).friendship,23);
  assert.equal(row(g,a).log[0].label,'冰释前嫌');
  assert.equal(row(g,a).log[1].label,'赶工失约');
}
{
  const g=arena();
  rescue(g);
  assert.ok(Lives.chooseSectPlan(g,active(g),'now').ok);
  tick(g,10,false);
  assert.equal(active(g).spent,0);
  g.day=4;
  tick(g,1,false);
  assert.equal(active(g),undefined);
  assert.equal(pair(g).friendship,10);
  assert.equal(g.sectChronicle[0].title,'未遂的约定');
  const loaded=reload(g);
  tick(loaded,1,false);
  assert.equal(pair(loaded).friendship,10);
}
{
  const g=arena(), [a,b]=g.disciples;
  rescue(g);
  const wish=copy(active(g));
  a.hp=0;
  g.disciples[0]={...a,hp:100,lifeId:'life_recruited_later'};
  tick(g,1,false);
  assert.equal(active(g),undefined);
  assert.equal(Lives.chooseSectPlan(g,wish,'now').ok,false);
  assert.equal(row(g,g.disciples[0])?.echo,undefined);
  g.disciples[0]._temporaryAlly=true;
  Kin.recordDiscipleInteraction(g,b,g.disciples[0],'rescue');
  tick(g,1,false);
  assert.equal(active(g),undefined);
}

{
  const g=arena(2), [teacher,student]=g.disciples;
  teacher.level=4;
  teacher.state=student.state='宗门休整';
  tick(g,25,false);
  assert.equal(g.sectKinship.mentors[student.id].lessons,1);
  const xp=student.xp;
  g.day=2;
  teacher.schedule.fill('sleep');
  tick(g,10,false);
  assert.equal(student.xp,xp);
  teacher.schedule.fill('anything');
  tick(g,10,false);
  assert.equal(g.sectKinship.mentors[student.id].lessons,2);
}
{
  const g=arena(), [a,b]=g.disciples;
  a.needs.rest=25;
  a.state='营造施工';
  Kin.grantDiscipleXp(a,14,g,'duty');
  tick(g,.8,false);
  assert.equal(active(g).kind,'tired');
  const prior=a.needs.rest;
  assert.ok(Lives.chooseSectPlan(g,active(g),'free').ok);
  tick(g,8);
  assert.ok(a.needs.rest>=prior+25);
  assert.ok(b.needs.recreation>=80);
  pair(g).friendship=60;
  a.hp=0;
  Kin.recordDiscipleFallen(g,a);
  tick(g,18,false);
  assert.equal(active(g)?.kind,'grief');
  assert.equal(active(g).from,a.name);
  assert.equal(active(g).peer,'');
  assert.ok(Lives.chooseSectPlan(g,active(g),'now').ok);
  tick(g,8);
  assert.ok(row(g,b).log[0].line.includes(a.name));
}

// 真正的命令派发、状态变更、同一请求重放、跨客机竞态、迟到快照和主机迁移。
function connect(g,playerId) {
  const out=[];
  const host=playerId==='host';
  g.multiplayer={ connected:true, isHost:host, playerId, hostId:'host', roomCode:'LIVES1',
    worldId:'LIVES1:12761', worldSeed:12761, nickname:playerId, remotePlayers:[],
    sendAuthorityAction(kind,payload){out.push(copy({kind,playerId,payload}));return true;} };
  g.isHost=host;
  if(!host) g._coopSaveIsolated=g._isCoopIsolatedWorld=g._inCoopIsolatedWorld=true;
  Net.initNetAuthority(g);
  return out;
}
{
  const host=arena(), guest=arena();
  const hOut=connect(host,'host'), gOut=connect(guest,'guest');
  rescue(host);
  const wire=channel.serializeHost(host);
  assert.ok(JSON.stringify(wire).length<5000);
  assert.equal(Net.handleIncomingStateSync(guest,{playerId:'intruder',payload:{
    rev:1,channels:{sect_lives:wire}
  }}).ok,false);
  assert.equal(guest.sectLives,undefined);
  function exchange(rev) {
    return Net.handleIncomingStateSync(guest,{playerId:'host',payload:{
      rev,channels:{sect_lives:copy(channel.serializeHost(host))}
    }});
  }
  assert.ok(exchange(2).applied.includes('sect_lives'));
  assert.equal(active(guest).id,active(host).id);
  const original=copy(guest.sectLives);
  assert.equal(command.executeHost(guest,{ ...active(guest),plan:'now'}).reason,'host_only');
  const before=guest.disciples[0].xp;
  tick(guest,1);
  Kin.grantDiscipleXp(guest.disciples[0],20,guest,'duty');
  Kin.recordDiscipleInteraction(guest,...guest.disciples,'rescue');
  assert.equal(guest.disciples[0].xp,before);
  assert.deepEqual(guest.sectLives,original);
  assert.equal(Lives.chooseSectPlan(guest,active(guest),'fake').ok,false);
  assert.equal(Lives.chooseSectPlan(guest,active(guest),'free').pending,true);
  assert.equal(active(guest).plan,'offer');
  const req=gOut.find(e => e.kind==='coop_rpc_req');
  assert.ok(req);
  assert.ok(Net.handleIncomingRpcReq(host,req).ok);
  assert.equal(Net.handleIncomingRpcReq(host,req).duplicate,true);
  const late=copy(req);
  late.playerId='late';
  late.payload.reqId+='2';
  late.payload.args.plan='shift';
  assert.equal(Net.handleIncomingRpcReq(host,late).ok,false);
  assert.ok(hOut.find(e=>e.kind==='coop_rpc_ack'));
  assert.ok(Net.handleIncomingRpcAck(guest,hOut.find(e=>e.kind==='coop_rpc_ack')).ok);
  assert.equal(active(host).plan,'free');
  assert.ok(exchange(3).applied.includes('sect_lives'));
  assert.ok(!exchange(2).applied.includes('sect_lives'));
  assert.equal(active(guest).plan,'free');
  assert.equal(guest.inv.rice,8);
  assert.equal(host.inv.rice,8);
  tick(host,2);
  const snap=Net.buildHostFullSnapshot(host);
  guest._applySaveData=()=>assert.fail('Guest attempted full save hydration');
  assert.ok(Net.applyGuestFullSnapshot(guest,snap).ok);
  assert.ok(active(guest).spent>1.5);
  assert.notEqual(guest.disciples[0].lifeId,host.disciples[0].lifeId);
  assert.equal(guest.disciples[0].name,host.disciples[0].name);
  guest.multiplayer.isHost=true;
  guest.multiplayer.hostId='guest';
  assert.ok(Net.onHostMigrated(guest,{wasHost:false,isNowHost:true,prevHostId:'host'}).ok);
  tick(guest,6);
  assert.equal(guest._coopSaveIsolated,true);
  assert.equal(active(guest),undefined);
  assert.equal(pair(guest).friendship,33);
}

// 身份冲突不得把旧约的工速、情谊或专长发给陌生人。
for (const mismatch of ['away','role','name','duplicate','stale']) {
  const host=arena(), guest=arena(3);
  rescue(host);
  Lives.chooseSectPlan(host,active(host),'now');
  const [a,b,c]=guest.disciples;
  if (mismatch==='away') b.away=true;
  if (mismatch==='role') b.role='soldier';
  if (mismatch==='name') b.name='洛书';
  if (mismatch==='duplicate') c.name=b.name;
  if (mismatch==='stale') {
    a.lifeId=host.disciples[0].lifeId;
    a.name='另一个人';
  }
  guest.isHost=false;
  channel.hydrateGuest(guest,channel.serializeHost(host));
  channel.onHostMigrate(guest,true);
  guest.isHost=true;
  tick(guest,1,false);
  assert.equal(active(guest),undefined,mismatch);
  assert.equal(pair(guest),undefined);
  assert.equal(Lives.lifeWorkRate(a),1);
}
{
  const g=arena(), [a,b]=g.disciples;
  b.role='soldier';
  rescue(g);
  assert.ok(Lives.chooseSectPlan(g,active(g),'now').ok);
  g.player.x+=450;
  tick(g,.5);
  assert.equal(active(g).spent,0);
  g.player.x-=450;
  tick(g,8);
  assert.equal(active(g),undefined);
  assert.equal(pair(g).friendship,29);
  assert.equal(b.state,'护卫掌门');
}
{
  const g=arena(40);
  const [a,b]=g.disciples.slice(-2);
  Kin.recordDiscipleInteraction(g,b,a,'rescue');
  tick(g,.8,false);
  const packet=channel.serializeHost(g);
  assert.equal(packet.cards.length,16);
  assert.ok(packet.cards.some(c=>c[0]===a.lifeId));
  assert.ok(packet.cards.some(c=>c[0]===b.lifeId));
  assert.ok(Buffer.byteLength(JSON.stringify(packet))<16000);
  const bad=copy(g.sectLives);
  bad.rows.push(copy(bad.rows[0]));
  bad.stories.push({...bad.stories[0],who:'ghost'});
  bad.stories[0].plan='other';
  Save.hydrateExtensions(g,{sect_lives:{_v:1,data:bad}});
  assert.equal(g.sectLives.stories.length,0);
  assert.equal(g.sectLives.rows.length,40);
}
{
  const g=arena();
  rescue(g);
  g.disciples[0].name='<img onerror="bad">';
  const prev=globalThis.document;
  let root;
  try {
    globalThis.document={ createElement(){ return {
      setAttribute(){}, contains(){return false;},querySelector(){return {};},querySelectorAll(){return [];},
    }; } };
    const dirs=[];
    Lives.renderSectLives({game:g, _getPortraitUrlForDir(_d,dir){dirs.push(dir);return 'data:image/png;base64,AA';}},
      {appendChild(el){root=el;}});
    assert.ok(root.innerHTML.includes('aria-pressed="true"'));
    assert.ok(root.innerHTML.includes('aria-label="交情"'));
    assert.ok(root.innerHTML.includes('data-plan="free"'));
    assert.ok(root.innerHTML.includes('data-go="schedule"'));
    assert.ok(root.innerHTML.includes('交情 +19'));
    assert.ok(root.innerHTML.includes('&lt;img'));
    assert.ok(!root.innerHTML.includes('<img onerror='));
    assert.ok(dirs.includes('east')&&dirs.includes('west'));
  } finally { globalThis.document=prev; }
}
console.log('[PASS] 门人心愿：实地赴约、救援与返工、关系余波、迁移与客机竞态、肖像入口');
