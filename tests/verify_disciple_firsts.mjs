import assert from 'node:assert/strict';
import {field} from './duelFixture.mjs';
import * as Entities from '../js/entities.js';
import * as World from '../js/world.js';
import * as Sim from '../js/colonySim.js';
import * as Kin from '../js/kinship.js';
import * as Lives from '../js/sectLives.js';
import * as Kitchen from '../js/kitchen.js';
import * as Core from '../js/coreRegistry.js';
import * as Save from '../js/saveMigrator.js';
import * as Net from '../js/netAuthority.js';
import {roomPlan} from '../js/roomPlans.js';
import * as Orders from '../js/sandboxFusion.js';
import * as Bag from '../js/coreOverhaul.js';
import * as Ledger from '../js/farmEconomy.js';

const copy = v=>JSON.parse(JSON.stringify(v));
function arena() {
  const g=Object.assign(field(),{year:1,timeOfDay:10,squadOrder:'follow',weather:{id:'clear'},power:{},merchants:[]});
  const d=Sim.ensureDiscipleProfile(Entities.createDisciple(14*32+16,24*32+16,'worker','春禾'));
  d.schedule.fill('anything');
  g.disciples.push(d);
  Net.initNetAuthority(g);
  Kin.ensureKinshipState(g);
  return g;
}
function cellar(last,manual=false) {
  const g=arena(), w=g.worlds.surface, [d]=g.disciples;
  const tiles=roomPlan('room_cellar').items.map(({dx,dy,id})=>{
    const t=World.getTile(w,15+dx,23+dy,true);
    t.building={id,hp:1,maxHp:100,blueprint:true,buildProgress:99};
    World.syncBuildingIndexForTile(w,t);
    return t;
  });
  const keg=tiles.find(t=>t.building.id==='artisan_keg');
  const end=tiles.find(t=>t.building.id===last);
  for (const t of tiles) if (t!==end) assert(Entities.hammerBlueprintTile(g,t,100));
  assert.equal(Lives.discipleHighlight(g,d),null);
  assert.notEqual(World.getRoomAtTile(w,keg.x,keg.y)?.specialty,'cellar');
  if (manual) assert(Entities.hammerBlueprintTile(g,end,100));
  else {
    Object.assign(d,{x:end.x*32+16,y:(end.y+1)*32+16,
      _aiTask:{kind:'build',tx:end.x,ty:end.y},_aiThinkTimer:3});
    Entities.updateDisciples(g,.2);
  }
  assert(!end.building.blueprint,d.state);
  assert.equal(World.getRoomAtTile(w,keg.x,keg.y)?.specialty,'cellar');
  return g;
}

for (const id of ['wood_door','artisan_keg']) {
  const game=cellar(id,true);
  const [worker]=game.disciples;
  assert.equal(Lives.discipleHighlight(game,worker),null);
  const w=game.worlds.surface, rooms=w._roomByTile;
  const tile=World.getTile(w,16,24);
  Lives.recordDiscipleBuild(game,worker,tile,rooms,rooms);
  assert.equal(Lives.discipleHighlight(game,worker),null);
  for (const building of [{id:'artisan_keg',blueprint:true,hp:100},{id:'artisan_keg',hp:0},
    {id:'wood_wall',hp:100,townOwned:true}]) {
    Lives.recordDiscipleBuild(game,worker,{...tile,building},new Map(),rooms);
    assert.equal(Lives.discipleHighlight(game,worker),null);
  }
  const placed=cellar(id);
  assert.equal(Lives.discipleHighlight(placed,placed.disciples[0]).kind,'cellar');
}
const g=cellar('wood_door'), [d]=g.disciples;
const row=(game,d)=>game.sectLives.rows.find(r=>r.id===d.lifeId);
const firsts=row(g,d).firsts;
assert.deepEqual(firsts.cellar,[14,'artisan_keg',1,17,25]);
const other=Entities.createDisciple(d.x+64,d.y,'worker',d.name);
g.disciples.unshift(other);
const before=copy({inv:g.inv,stats:g.stats,cult:g.player.cult});
g.day++;
const batch={ok:true,itemId:'rice',source:'farm',actorId:d.id,quantity:3};
const here={x:12,y:28};
for (const change of [{ok:false},{source:'mine'},{actorId:'player'},{ground:true},{quantity:0}]) {
  Kitchen.noteFieldDelivery(g,{...batch,...change},here);
  assert(!firsts.crop);
}
const savedId=other.id;
other.id=d.id;
Kitchen.noteFieldDelivery(g,batch,here);
assert(!firsts.crop);
other.id=savedId;
Kitchen.noteFieldDelivery(g,batch,here);
assert.deepEqual(firsts.crop,[15,'rice',3,12,28]);
assert.equal(Lives.discipleHighlight(g,other),null);
g.day++;
Kitchen.noteFieldDelivery(g,{...batch,quantity:50},{x:1,y:8});
assert.deepEqual(firsts.crop,[15,'rice',3,12,28]);
assert(!Lives.recordDiscipleFirst(g,{...d},'pill','pill_qi',1,here));
assert(!Lives.recordDiscipleFirst(g,other,'unknown','pill_qi',1,here));
assert(!Lives.recordDiscipleFirst(g,d,'stone','fake',1,here));
assert(Lives.recordDiscipleFirst(g,d,'pill','star_tea',2));
assert(!firsts.pill);
assert.deepEqual(firsts.craft,[16,'star_tea',2]);
assert(Lives.recordDiscipleFirst(g,d,'pill','pill_qi',1,here));
assert(!Lives.recordDiscipleFirst(g,d,'pill','pill_foundation',3,here));
assert.deepEqual(firsts.pill,[16,'pill_qi',1,12,28]);
assert(Lives.recordDiscipleFirst(g,d,'stone','stone',5,here));
assert(Lives.recordDiscipleFirst(g,d,'cook','mess_porridge',2,here));
Lives.recordDiscipleBuild(g,d,{x:17,y:24,building:{id:'bed_house',hp:100}},null,g.worlds.surface._roomByTile);
assert.equal(firsts.build?.[1],'bed_house');
assert(Lives.recordDiscipleFirst(g,d,'aid','bandage',1,{...here,peer:'<弟子>'}));
assert.equal(Object.keys(firsts).length,8);
assert.deepEqual(copy({inv:g.inv,stats:g.stats,cult:g.player.cult}),before);

const saved=Save.serializeExtensions(g);
assert(Save.validateExtSection(saved).ok);
const reload=Object.assign(arena(),{disciples:copy(g.disciples),day:g.day});
assert(Save.hydrateExtensions(reload,copy(saved)).hydrated.includes('sect_lives'));
assert.deepEqual(row(reload,d).firsts,firsts);
const channel=Core.getSyncChannel('sect_lives');
const guest=Object.assign(arena(),{isHost:false,multiplayer:{connected:true,isHost:false}});
const wire=copy(channel.serializeHost(g));
channel.hydrateGuest(guest,wire);
assert.deepEqual(row(guest,d).firsts,firsts);
assert.equal(Lives.discipleHighlight(guest,guest.disciples[0]),null);
assert(!Lives.recordDiscipleFirst(guest,guest.disciples[0],'cook','mess_broth',3));
const altered=copy(wire);
altered.state.rows.find(r=>r.id===d.lifeId).firsts={pill:[1,'star_tea',2],crop:[3,'rice',1,'4',5],bad:[1,'rice',2],cellar:[1,'bed_house',1]};
channel.hydrateGuest(guest,altered);
assert.deepEqual(row(guest,d).firsts,{crop:[3,'rice',1]});

// 挂单不提前记账。必须有真实成丹和同一批扣料，第二炉不能挤掉首炉。
{
  const game=arena(),w=game.worlds.surface,[worker]=game.disciples;
  game.inv={lingzhi:6,spirit_stone:6};
  Bag.ensureCoreOverhaulState(game);
  game.coreOverhaul.pocket={};
  Bag.reconcilePocketAndStorage(game);
  Ledger.ensureEconomyState(game);
  worker.state='idle';
  worker.workPriorities={craft:4};
  const t=World.getTile(w,12,24,true);
  t.building={id:'alchemy_stove',hp:100,blueprint:true};
  World.syncBuildingIndexForTile(w,t);
  World.recomputeMultiBlockStructures(w);
  const res=Orders.addWorkBill(game,'brew_qi',{mode:'count',target:2});
  assert(res.ok);
  const ticks=n=>{for(let i=0;i<n;i++)Orders.updateSandboxFusion(game,.05);};
  ticks(110);
  assert.equal(Lives.discipleHighlight(game,worker),null);
  t.building.blueprint=false;
  World.syncBuildingIndexForTile(w,t);
  ticks(99);
  assert.equal(Lives.discipleHighlight(game,worker),null);
  ticks(1);
  const firstBatch=game.inv.pill_qi;
  assert(firstBatch>0);
  assert.deepEqual(row(game,worker).firsts.pill,[14,'pill_qi',firstBatch,12,24]);
  assert.deepEqual([game.inv.lingzhi,game.inv.spirit_stone],[4,4]);
  game.day++;
  ticks(100);
  assert.equal(res.bill.remaining,0);
  assert.deepEqual(row(game,worker).firsts.pill,[14,'pill_qi',firstBatch,12,24]);
  assert.deepEqual([game.inv.lingzhi,game.inv.spirit_stone],[2,2]);
}
assert.deepEqual(Lives.discipleHighlight(g,d),Lives.discipleHighlight(reload,d));
assert.equal(Lives.discipleHighlight(g,d).kind,'pill');
{
  const promoted=Object.assign(arena(),{isHost:false,disciples:copy(g.disciples),day:g.day});
  channel.hydrateGuest(promoted,copy(wire));
  channel.onHostMigrate(promoted,true);
  promoted.isHost=true;
  Lives.stepSectLives(promoted,.05,()=>{});
  assert.deepEqual(row(promoted,d).firsts,firsts);
  assert.equal(Lives.discipleHighlight(promoted,other),null);
}

const card={dataset:{first:'cellar'},addEventListener(type,fn){this[type]=fn;}};
const root={setAttribute(){},contains(){return false;},querySelector(){return {};},
  querySelectorAll(sel){return sel==='[data-first]'?[card]:[];}};
globalThis.document={createElement(){return root;}};
let panned,closed=0;
reload.panCameraToTile=(...args)=>panned=args;
const ui={game:reload,_selectedSectLifeId:d.lifeId,_selectedDiscipleId:other.id,
  closeModal(){closed++;},_getPortraitUrlForDir(){return '';}};
Lives.renderSectLives(ui,{appendChild(){}});
assert.match(root.innerHTML,/data-first="cellar"/);
assert.match(root.innerHTML,/首炉灵丹/);
assert.match(root.innerHTML,/&lt;弟子&gt;/);
assert(!root.innerHTML.includes('<弟子>'));
reload.activeLayer='cavern';
card.click();
assert(!panned);
reload.activeLayer='surface';
card.click();
assert.deepEqual(panned.slice(0,2),[17,25]);
assert.equal(closed,1);
assert.match(panned[2],/第14日 酒坊落成/);
console.log('[PASS] Real cellar builds, first deeds, identity, old saves, guest sync and site links');
