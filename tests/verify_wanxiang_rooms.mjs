import assert from 'node:assert/strict';
import * as World from '../js/world.js';
import * as Farm from '../js/farming.js';
import * as Ledger from '../js/farmEconomy.js';
import * as Core from '../js/coreOverhaul.js';
import * as Net from '../js/netAuthority.js';
import { ITEMS, TILE_SIZE } from '../js/config.js';
import * as Factory from '../js/factory.js';
import * as Orders from '../js/sandboxFusion.js';
import { hammerBlueprintTile } from '../js/entities.js';

const xy=n=>(n+.5)*TILE_SIZE;
const world=g=>g.worlds.surface;
function game() {
  const surface=World.createSurfaceWorld(12761,{wildernessStart:true});
  const g={
    day:2,year:1,seasonIdx:0,era:1,timeOfDay:11,running:true,elapsed:0,simElapsed:0,activeLayer:'surface',
    worlds:{surface},enemies:{surface:[]},disciples:[],settlements:[],quests:[],completedQuests:[],factions:[],beasts:[],merchants:[],lootDrops:[],inv:{},ITEMS,
    projectiles:[],effects:[],telegraphs:[],squadOrder:'follow',activePolicies:[],starterCrates:[],
    stats:{kills:0},ownedEquip:['wood_sword'],weather:{id:'clear'},power:{},unlockedTechs:[],noiseLevel:8,
    player:{x:xy(surface.spawnX),y:xy(surface.spawnY),realm:0,qi:80,maxQi:80,hp:90,maxHp:90,hunger:96,sanity:100},
    getCurrentWorld(){return this.worlds[this.activeLayer];},
    getCurrentEnemies(){return this.enemies[this.activeLayer];},
    hasTech(){return true;},hasPolicy(){return false;},isUnlocked(){return true;},
    addItem(id,n){this.inv[id]=(this.inv[id]||0)+n;},
    audio:{play(){}},ui:{updateHud(){}},toast(){},spawnFloat(){},spawnParticles(){},addLog(){},
    addScreenShake(){},syncBackpack(){},triggerPlayerAction(){},
  };
  Net.initNetAuthority(g);
  Core.ensureCoreOverhaulState(g);
  Farm.ensureFarmState(g);
  Ledger.ensureEconomyState(g);
  return g;
}
function place(g,id,dx=1,dy=0) {
  const w=world(g), t=World.getTile(w,w.spawnX+dx,w.spawnY+dy,true);
  Object.assign(t,{ground:'grass',tilled:false,resource:null,rock:null,crop:null,ruin:null});
  t.building=id ? {id,hp:100,maxHp:100,blueprint:false} : null;
  World.syncBuildingIndexForTile(w,t);
  World.markTileDirty(w,t);
  return t;
}
function materials(g,id,n,carried=0) {
  g.inv[id]=n;
  g.coreOverhaul.pocket[id]=carried;
  Core.reconcilePocketAndStorage(g);
  g.farmEconomy=null;
  Ledger.ensureEconomyState(g);
}

// Compare finished, reachable chambers with the same stations outdoors.
// Fixtures only; no player data or admin flags are required.
function site(id,closed=true) {
  const g=game(), w=world(g);
  for(let y=-3;y<=3;y++)for(let x=-3;x<=3;x++){
    const wall=Math.abs(x)===2||Math.abs(y)===2;
    place(g,wall&&Math.max(Math.abs(x),Math.abs(y))===2
      ? y===2&&x===1?'auto_door':!closed&&x===0&&y===-2?null:'brick_wall':null,x,y);
  }
  const t=place(g,id,0,0);
  for(let k=0;k<2;k++)g.disciples.push({id:'worker'+k,hp:90,maxHp:90,state:'idle',role:'worker',x:g.player.x,y:g.player.y});
  for(const item of ['lingzhi','spirit_stone','rice','meat','iron']) materials(g,item,14);
  World.recomputeMultiBlockStructures(w);
  return {g,w,t};
}
function order(g,id='brew_qi') {
  const row=Orders.addWorkBill(g,id,{mode:'count',target:1});
  assert(row.ok);return row.bill;
}
function run(g,ticks) {for(let k=0;k<ticks;k++)Orders.updateSandboxFusion(g,.05)}
for(const closed of [true,false]) {
  const {g,w,t}=site('alchemy_stove',closed);
  assert.equal(World.getRoomAtTile(w,t.x,t.y)?.specialty,closed?'alchemy':undefined);
  const pill=order(g),food=order(g,'cook_meal');
  run(g,76);
  assert.equal(g.inv.pill_qi||0,0);
  run(g,1);
  assert.equal(pill.remaining,closed?0:1);
  assert.equal(food.remaining,1);
  assert.equal(g.inv.lingzhi,closed?12:14);
  console.log('alchemy',closed?'closed':'open','3.85s',g.inv.pill_qi||0,'pill(s), food',g.inv.spirit_meal||0);
  run(g,23);
  assert.equal(g.inv.lingzhi,12);assert.equal(g.inv.spirit_stone,12);
  assert.equal(food.remaining,0);
  assert.equal(g.sandboxFusion.stats.billsFulfilled,2);
  run(g,110);
  assert.equal(g.sandboxFusion.stats.billsFulfilled,2);
}
{
  const {g,w,t}=site('alchemy_stove'),pill=order(g);
  run(g,40);
  assert(Math.abs(Orders.getWorkBillStatus(g,pill).progress-.52)<.0001);
  assert(World.removeMultiTileBuilding(w,t.x,t.y-2).ok);
  assert.equal(World.getRoomAtTile(w,t.x,t.y),null);
  run(g,47);assert.equal(pill.remaining,1);
  run(g,1);assert.equal(pill.remaining,0);
  console.log('breach: 2s x 1.3 + 2.4s x 1; one original bill, no reset or duplicate');
}
{
  const {g,w,t}=site('alchemy_stove');
  place(g,'assembler',-1,0);
  World.recomputeMultiBlockStructures(w);
  assert.equal(World.getRoomAtTile(w,t.x,t.y).specialty,'');
  const pill=order(g);run(g,77);assert.equal(pill.remaining,1);
  console.log('mixed: generic workshop, no pill specialty');
}
function machine(closed){
  const {g,w,t}=site('assembler',closed);
  for(let k=-1;k<=1;k++)place(g,'wind_gen',k,-3);
  World.recomputeMultiBlockStructures(w);
  assert.equal(Factory.getWorkshopSpeedMult(w,t.x,t.y),closed?1.30:1);
  assert.equal(World.getRoomAtTile(w,t.x,t.y)?.specialty,closed?'industry':undefined);
  Factory.setMachineFeedMode(t.building,'hybrid');
  t.building.production.inputBins.iron=1;
  for(let i=0;i<10;i++)Factory.updateFactory(g,.05);
  const a=t.building.production.activeJob;
  console.log('industry',closed?'closed':'open',t.building.opStatus,'assembly work',a?.work);
  assert(a?.work>0);
  const first=a.work;
  if(closed) {
    assert(World.removeMultiTileBuilding(w,t.x,t.y-2).ok);
    assert.equal(Factory.getWorkshopSpeedMult(w,t.x,t.y),1);
    for(let i=0;i<10;i++)Factory.updateFactory(g,.05);
    assert(Math.abs((a.work-first)*1.3-first)<.0001);
  }
  return first;
}
assert(Math.abs(machine(true)/machine(false)-1.3)<.0001);
console.log('PASS original recipe settlement and active industrial job');

{
  const {g,w,t}=site('brick_wall');
  t.building.blueprint=true;
  t.building.maxHp=340;
  const unit=g.disciples[0];
  const origin=[unit.x,unit.y];
  assert(hammerBlueprintTile(g,t,100));
  assert(!t.building.blueprint);
  for(const u of [unit,g.player]){
    assert.equal(Math.hypot(u.x-origin[0],u.y-origin[1]),TILE_SIZE);
    assert(!World.isTileBlocked(w,Math.floor(u.x/TILE_SIZE),Math.floor(u.y/TILE_SIZE),false,false,false));
  }
  console.log('PASS builder and hero both clear a wall footprint on completion');
}
{
  const {g,t}=site('brick_wall');
  t.building.blueprint=true;
  for(const [x,y] of [[-1,0],[1,0],[0,1],[0,-1]])place(g,'brick_wall',x,y);
  assert(!hammerBlueprintTile(g,t,100));
  assert(t.building.blueprint);
  assert.equal(g.player.x,xy(t.x));assert.equal(g.player.y,xy(t.y));
  console.log('PASS surrounded occupants never teleported through walls');
}
