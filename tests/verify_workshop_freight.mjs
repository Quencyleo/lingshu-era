import assert from 'node:assert/strict';
import * as World from '../js/world.js';
import * as Works from '../js/orchardWorks.js';
import * as Workshop from '../js/artisanMachines.js';
import * as Farm from '../js/farming.js';
import * as Ledger from '../js/farmEconomy.js';
import * as Core from '../js/coreOverhaul.js';
import * as Save from '../js/saveMigrator.js';
import * as Net from '../js/netAuthority.js';
import * as Registry from '../js/coreRegistry.js';
import { ITEMS, BUILDINGS, TILE_SIZE } from '../js/config.js';

import * as Factory from '../js/factory.js';
import * as Grid from '../js/shieldGrid.js';
import * as Hand from '../js/workshopHands.js';
import * as Formation from '../js/formation.js';
import * as Mega from '../js/megastructures.js';
import * as Entities from '../js/entities.js';


const xy=n=>(n+.5)*TILE_SIZE;
const copy=raw=>JSON.parse(JSON.stringify(raw));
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
function place(g,id='artisan_press',dx=1,dy=0) {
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
const act=(g,t,id,args={})=>Registry.dispatchNetCommand(g,id,{tx:t.x,ty:t.y,...args});
const schedule=(g,t,input='',args={})=>act(g,t,'orchard:plan',{rev:g.orchardWorks?.rev||0,id:t.building.id,keep:2,target:4,input,...args});
const manual=(g,t,id,mix=false)=>act(g,t,'artisan:load',{inputItemId:id,mix});
const take=(g,t,args={})=>act(g,t,'artisan:collect',args);

const advance=Workshop.updateArtisanMachines;

const tick=g=>{
  for(let i=0;i<10;i++) Factory.updateFactory(g,.05);
  advance(g,.5);
};
function until(g,fn,limit=130) {
  for(let i=0;i<limit&&!fn();i++) tick(g);
  assert.ok(fn(),'dispatch did not reach expected state');
}
const cargo=(g,id)=>g.logisticsDrones.some(d=>d.workshopTrip?.item===id && d.workshopTrip.stage===1);

{
  const g=game(), t=place(g,'artisan_keg'),p=g.player;
  materials(g,'rice',3,3);
  assert(Hand.raise(g,'rice',true));
  assert.equal(g.inv.rice,3);
  assert(manual(g,t,'rice').ok);
  assert(!manual(g,t,'rice').ok);
  assert.equal(g.inv.rice,2);
  advance(g,48);
  assert(take(g,t).ok);
  assert(!take(g,t).ok);
  assert.equal(g.inv.spirit_wine,1);
  assert(manual(g,t,'spirit_wine').ok);
  advance(g,110);
  assert(take(g,t).ok);
  assert.equal(g.inv.artisan_aged_wine,1);
  assert.equal(g.inv.spirit_wine||0,0);
  assert.equal(Works.resolveArtisanRecipe('artisan_keg','sun_flower'),null);
  assert.equal(Works.resolveArtisanRecipe('artisan_keg','void_starfruit').outputId,'artisan_fruit_wine');
  assert.equal(BUILDINGS.ferment_barrel.legacyOnly,true);
  Object.assign(p,{hp:20,maxHp:400,shield:150,invuln:0});
  const hit=dmg=>Entities.damagePlayerFromBoss(g,{name:'试炼',isBoss:true,x:p.x-72,y:p.y},dmg);
  assert(Workshop.consumePastoralDish(g,'artisan_aged_wine').ok);
  assert.equal(g.inv.artisan_aged_wine||0,0);
  materials(g,'artisan_aged_wine',1,1);
  assert.equal(Workshop.consumePastoralDish(g,'artisan_aged_wine').reason,'wine_active');
  hit(120);
  assert.equal(p.hp,80);
  assert(!p.pastoralBuffs[0].spent);
  p.invuln=0;
  hit(9000);
  assert.equal(p.hp,100);
  assert.equal(p.invuln,2);
  assert.equal(Workshop.consumePastoralDish(g,'artisan_aged_wine').reason,'wine_cooling');
  assert.equal(g.inv.artisan_aged_wine,1);
  hit(9000);assert.equal(p.hp,100);
  p.invuln=0;
  p.pastoralBuffs=copy(p.pastoralBuffs);
  hit(9000);assert.equal(p.hp,0);
  p.hp=10;
  g.farm.ticks+=240;
  assert(Workshop.consumePastoralDish(g,'artisan_aged_wine').ok);
  g.farm.ticks+=180;p.invuln=0;
  hit(9000);assert.equal(p.hp,0);
  p.hp=1;p.invuln=0;
  materials(g,'dish_pumpkin_stew',2,2);
  assert(Workshop.consumePastoralDish(g,'dish_pumpkin_stew').rescued);
  assert.equal(p.hp,141);assert.equal(p.invuln,2);
  p.hp=1;p.invuln=0;
  assert(!Workshop.consumePastoralDish(g,'dish_pumpkin_stew').rescued);
  assert.equal(p.hp,63);assert.equal(p.invuln,0);
  g.farm.ticks+=90;
  materials(g,'dish_lavish_feast',1,1);
  assert(Workshop.consumePastoralDish(g,'dish_lavish_feast').rescued);
  assert.equal(p.hp,303);
  console.log('[PASS] Rice to aged wine; one charge after shields, expiry, emergency food and cooldown');
}

{
  const g=game(), t=place(g,'artisan_keg',0,-2), box=place(g,'storage_chest',3,-2), bin=box.x+','+box.y;
  place(g,'storage_chest',-3,-2);
  place(g,'wind_gen',-5,1);
  place(g,'drone_hub',-3,1);
  materials(g,'rice',6);
  g.kitchen={reserve:6};
  Factory.updateFactory(g,.05);
  assert(schedule(g,t,'rice',{bin}).ok);
  assert.equal(act(g,box,'orchard:bin',{clear:true}).reason,'bin_busy');
  for(let i=0;i<8;i++) tick(g);
  assert.equal(g.inv.rice,6);
  assert.equal(Works.orderStatus(g,t),'保留原料');
  g.kitchen.reserve=0;
  until(g,()=>cargo(g,'rice'));
  assert.equal(g.inv.rice,6);
  place(g,null,-5,1);
  for(let i=0;i<7;i++) tick(g);
  assert.equal(g.inv.rice,6);
  place(g,'wind_gen',-5,1);
  until(g,()=>cargo(g,'spirit_wine'));
  assert.equal(g.inv.rice,5);assert(!g.inv.spirit_wine);
  assert(!take(g,t).ok);
  const save=copy(Save.serializeExtensions(g)),h=game();
  h.worlds.surface=World.hydrateWorld(copy(World.serializeWorld(world(g))));
  materials(h,'rice',5);
  Save.hydrateExtensions(h,{orchard_works:save.orchard_works});
  const keg=Works.machineAt(world(h),t.x,t.y);
  assert.equal(Works.lineOf(h,keg).plan.bin,bin);
  until(h,()=>h.inv.spirit_wine===1,20);
  assert.equal(h.inv.rice,5);
  assert(schedule(h,keg,'',{stop:true}).ok);
  for(let i=0;i<7;i++) tick(h);
  assert.equal(h.inv.spirit_wine,1);assert.equal(h.inv.rice,5);
  place(g,null,3,-2);
  for(let i=0;i<7;i++) tick(g);
  assert(!g.inv.spirit_wine);
  assert(t.building.artisan.ready);
  assert(schedule(g,t,'',{stop:true}).ok);
  assert(take(g,t).ok);assert(!take(g,t).ok);
  assert.equal(g.inv.spirit_wine,1);
  console.log('[PASS] Real drones, food reserve, power loss, read-back mid-flight, stop and missing box');
}

{
  const g=game(),core=place(g,'spirit_reactor',0,0),x=xy(core.x),y=xy(core.y);
  place(g,'tesla_turret',4,0);
  Factory.updatePowerGrid(g);
  assert.equal(Grid.fieldSites(g).length,1);
  const test=(pr={},t=1)=>Grid.screenBolt(g,{x:x-200,y,dmg:30,from:'enemy',...pr},x+250,y,t,Entities.segmentCircleIntersect);
  assert(test());assert(!test({dmg:41}));assert(!test({from:'ally'}));assert(!test({splash:10}));
  assert(!test({x}));assert(!test({},.01));
  place(g,null,4,0);Factory.updatePowerGrid(g);assert(!test());
  const domes=[-24,0,24].map((dx,i)=>({kind:'planetary_dome',id:'dome'+i,anchorTx:core.x+dx,anchorTy:core.y+22,
    width:3,height:3,hp:4000,maxHp:4000,commissioned:i<2,stage:3}));
  g.megastructures={structures:domes};
  const hit=(dx=120)=>Formation.tryInterceptOrbitalStrike(g,core.x+dx,core.y+22,160,{silent:true});
  Object.assign(g.power,{defenseRatio:1,formationRatio:1,gen:400});
  assert(!hit().intercepted);
  assert(hit(1).intercepted);
  domes[2].commissioned=true;
  const v=Formation.getPlanetaryDomeState(g);
  const result=hit();
  assert(result.global&&result.intercepted);
  assert.equal(result.domeShield,v.shield-160);
  const channel=Registry.getSyncChannel('planet_works');
  const guest=game();
  guest.multiplayer={connected:true,isHost:false,roomId:'test'};
  assert(channel.hydrateGuest(guest,copy(channel.serializeHost(g))));
  assert.equal(Mega.shieldReadout(guest)[3],1);
  assert(!Formation.tryInterceptOrbitalStrike(guest,20,20,160).intercepted);
  g.power.defenseRatio=g.power.formationRatio=.9;
  assert(!hit().intercepted);
  g.power.defenseRatio=g.power.formationRatio=1;
  domes[2].hp=0;
  assert(!hit().intercepted);
  assert(!Mega.tryInterceptWithDome(g,core.x+120,core.y+22,160).intercepted);
  console.log('[PASS] Field boundary, earlier targets, heavy rounds; three powered towers, no double claim, guest projection');
}
