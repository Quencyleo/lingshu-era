import assert from 'node:assert/strict';
import { BEAST_SPECIES as SP, TILE_SIZE as S } from '../js/config.js';
import { createSurfaceWorld, getTile, getSafeZoneCenter, isTileSolid, syncBuildingIndexForTile } from '../js/world.js';
import { stampTownsAndEcology } from '../js/livingWorld.js';
import { createBeast, updateBeasts, feedOrTameBeast } from '../js/entities.js';
import { surfacePath, trailSteps } from '../js/animalTrails.js';
import { seedWildlife, seasonalMigration, trail, wild } from '../js/wildlife.js';
import { updatePastureAnimalProducts } from '../js/artisanMachines.js';
import { harvestPlan, mateIn, stockStatus, nutrition, gestation, broodSize, STRAINS } from '../js/herdLife.js';
import * as Ranch from '../js/ranching.js';
import { initNetAuthority } from '../js/netAuthority.js';
import { getNetCommand, getSyncChannel, dispatchNetCommand } from '../js/coreRegistry.js';
import { recordProduction } from '../js/farmEconomy.js';

const mid=v=>(v+.5)*S;
const clone=v=>JSON.parse(JSON.stringify(v));
const pos=(x,y)=>({x:mid(x),y:mid(y)});
function field(seed=991,strategy='bamboo_valley') {
  const world=createSurfaceWorld(seed,{wildernessStart:true,mapStrategy:strategy});
  const {tx,ty}=getSafeZoneCenter(world);
  const game={
    day:1,timeOfDay:8,seasonIdx:0,worlds:{surface:world},activeLayer:'surface',
    beasts:[],disciples:[],stats:{},player:{...pos(tx,ty),hp:100,maxHp:100,stealth:true},
    elapsed:0,simElapsed:0,enemies:{surface:[]},inv:{},effects:[],projectiles:[],audio:{play(){}},
    getCurrentWorld(){return world;},getCurrentEnemies(){return [];},
    spawnFloat(){},spawnParticles(){},syncBackpack(){},hasTech(){return false;},hasPolicy(){return false;},
    toasts:[],toast(msg){this.toasts.push(msg);},
  };
  const tile=(x,y)=>getTile(world,x+tx,y+ty,false);
  function build(x,y,id) {
    const t=tile(x,y);
    t.building=id?{id,hp:200,maxHp:200,completed:true}:null;
    syncBuildingIndexForTile(world,t);
    world._buildingVersion=(world._buildingVersion||0)+1;
    return t;
  }
  function pen() {
    for(let j=-10;j<=10;j++) for(let i=-7;i<=44;i++) {
      const t=tile(i,j);
      Object.assign(t,{ground:'grass',rock:null,resource:null,ruin:null,buildingPartOf:null,tilled:false,
        crop:null,cliff:false,isCliff:false,overheadMountain:false,cityHouse:false,megaFootprint:null});
      build(i,j,i>=0&&i<=8&&j>=-4&&j<=4&&(i===0||i===8||j===4||j===-4)?'ranch_fence':null);
    }
    build(1,1,'pen_marker');
    return Ranch.computePenEnclosures(game,world).find(p=>p.tx===tx+1 && p.ty===ty+1);
  }
  function animal(id,sex='F',x=3,y=1,tamed=true,fields={}) {
    const b=createBeast(id,mid(tx+x),mid(ty+y),tamed);
    Ranch.initBeastRanchFields(b,{sex,...fields});
    game.beasts.push(b);
    return b;
  }
  function step(seconds,each=()=>{}) {
    for (let k=0;k<Math.round(seconds*20);k++) {
      game.simElapsed=game.elapsed+=.05;
      Ranch.updateRanching(game,.05);
      updateBeasts(game,.05);
      each();
    }
  }
  return {game,world,tile,build,animal,pen,step,tx,ty};
}
{
  const {game:g,world:w,tile,animal,pen,tx,ty,step}=field();
  const p=pen();
  assert.ok(p?.enclosed);
  for(let y=-10;y<=10;y++) if(y!==6) tile(21,y).ground='water';
  const b=animal('spirit_chicken','F',39,0,false,{rareCoat:true});
  const n=w.chunks.size;
  Object.assign(g.player,pos(tx+20,ty));
  const path=surfacePath(w,g.player,b);
  assert.ok(path.some(o=>o.x===mid(tx+21)&&o.y===mid(ty+6)),'tracking must bend to the crossing');
  const prints=trailSteps(g,b);
  assert.ok(prints.length>=2);
  assert.ok(prints.every(o=>!isTileSolid(w,Math.floor(o.x/S),Math.floor(o.y/S))));
  assert.ok(prints[0].y>g.player.y,'do not point due east into the river');
  Object.assign(g.player,pos(tx+38,ty));
  recordProduction(g,{itemId:'rice',quantity:1,source:'farm'});
  assert.ok(feedOrTameBeast(g,b,50,true,{foodId:'rice'}).ok);
  assert.equal(g.inv.rice,0);
  assert.equal(g.farmEconomy.ledger.filter(l=>l.itemId==='rice').length,0);
  step(3.5);
  assert.ok(b.tamed && b.returningStock);
  assert.ok(!g.toasts.at(-1).includes('骑乘'));
  let crossed=false, last={...b};
  step(28,()=>{
    const x=Math.floor(b.x/S),y=Math.floor(b.y/S);
    if (x===tx+21) {assert.equal(y,ty+6);crossed=true;}
    assert.ok(Math.hypot(last.x-b.x,last.y-b.y)<9,'no return teleport');
    assert.ok(!isTileSolid(w,x,y));
    last={x:b.x,y:b.y};
  });
  assert.ok(crossed);
  assert.equal(b.penMarkerKey,p.key);
  assert.equal(b.returningStock,false);
  assert.equal(w.chunks.size,n);
  assert.ok(Ranch.blocksAnimalAt(w,b,tx+8,ty));
  assert.ok(!Object.hasOwn(b,'path'));
  assert.ok(dispatchNetCommand(g,'ranching:lead',{beastId:b.id,mode:'follow'}).ok);
  step(22);
  assert.ok(Math.hypot(b.x-g.player.x,b.y-g.player.y)<2*S);
  assert.equal(b.penMarkerKey,null);
  assert.ok(Ranch.leadStock(g,{beastId:b.id,mode:'guard'}).ok);
  step(5);
  assert.ok(b.x>mid(tx+25));
  assert.ok(Ranch.leadStock(g,{beastId:b.id,mode:'pasture'}).ok);
  step(22);
  assert.equal(b.penMarkerKey,p.key);
  console.log('[PASS] Paid taming, tracks around water, walking over the bridge and into a pen, leading and staying');
}

{
  const {game:g,animal,pen,build}=field(4019);
  build(-2,0,'beast_pen');
  assert.equal(updatePastureAnimalProducts(g,1),0);
  assert.equal(Object.keys(g.inv).length,0);
  pen();
  build(-2,0,'beast_pen');
  const male=animal('spirit_chicken','M',3,1,true,{rareCoat:true});
  const female=animal('spirit_chicken','F',4,1);
  const p=Ranch.computePenEnclosures(g)[0];
  assert.ok(p.sheltered);
  assert.equal(updatePastureAnimalProducts(g,1),0,'legacy settlement cannot duplicate timed ranch goods');
  Ranch.updateRanching(g,80);
  assert.equal(g.inv.spirit_egg,1,'roosters cannot lay eggs');
  assert.equal(female.coverId,male.id);
  assert.ok(female.coverRare);
  assert.ok(female.pregnantProgress>.65);
  assert.equal(mateIn(female,p.occupants),male);
  // Pregnancy outlives removing the sire, including a load during incubation.
  male.away=true;
  const mother=clone(female);
  Ranch.initBeastRanchFields(mother);
  g.beasts[1]=mother;
  assert.equal(mother.coverId,male.id);
  assert.equal(broodSize(mother,SP.spirit_chicken),1);
  g.inv.rice=1;
  initNetAuthority(g);
  const gift=dispatchNetCommand(g,'ranching:feed',{beastId:mother.id,tamed:true,foodId:'rice'});
  assert.ok(gift.ok);
  assert.equal(g.inv.rice,0);
  assert.equal(broodSize(mother,SP.spirit_chicken),2);
  Ranch.updateRanching(g,35);
  assert.equal(g.beasts.length,4);
  assert.equal(g.ranch.stats.bred,2);
  assert.equal(mother.nestFed,false);
  assert.equal(mother.breedRest,3*96-gestation(SP.spirit_chicken));
  const [a,b]=g.beasts.slice(2);
  assert.ok(a.rareCoat && b.rareCoat);
  assert.equal(a.damId,mother.id);
  assert.equal(a.sireId,male.id);
  assert.notEqual(a.sex,b.sex);
  assert.notDeepEqual([a.x,a.y],[b.x,b.y]);
  male.away=false;
  Ranch.updateRanching(g,73);
  assert.equal(a.ageStage,'adult','nearby barn protects growing chicks');
  assert.equal(b.ageStage,'adult');
  assert.equal(mateIn(b,[a,mother,male]),null,'no sibling or direct parent crosses');
  assert.equal(g.ranch.stats.bred,2,'no back-to-back litters');
  assert.equal(mother.pregnantProgress,0);
  const status=stockStatus(mother,g.beasts,p);
  assert.equal(status.status,'产后休养');
  assert.ok(status.progress>0);
  console.log('[PASS] No empty shed, paid hand feeding, brooding after reload, twins, coat inheritance, kin and rest');
}

{
  const {game:g,animal,pen,build}=field(660);
  const barn=pen();
  const cow=animal('spirit_cow','F'), bull=animal('spirit_cow','M',4,1);
  const kid=animal('spirit_goat','F',5,1,true,{ageStage:'juvenile'});
  const sheep=animal('spirit_sheep','M',20,0);
  g.seasonIdx=3;
  Ranch.updateRanching(g,80);
  assert.ok(cow.hunger<35);
  assert.equal(cow.pregnantProgress,0);
  assert.equal(kid.growthProgress,0);
  assert.equal(sheep.productProgress,0,'stock grazing loose in the field is not a dairy');
  assert.equal(bull.productProgress,0);
  assert.equal(g.inv.spirit_milk,undefined);
  build(6,2,'feed_trough');
  g.inv.hay_bundle=2;
  Ranch.updateRanching(g,70);
  assert.ok(cow.hunger>=55);
  assert.ok(cow.pregnantProgress>0);
  assert.ok(kid.growthProgress>0 && kid.growthProgress<1);
  const old=cow.pregnantProgress;
  build(0,1,null);
  Ranch.updateRanching(g,10);
  assert.equal(cow.penMarkerKey,null);
  assert.equal(cow.pregnantProgress,old);
  assert.equal(barn.area,49);
  console.log('[PASS] Winter without fodder stops breeding and growth, feeding restores both and a fence breach pauses progress');
}

{
  const {game:g,animal,pen}=field(199);
  pen();
  for (const id of Object.keys(STRAINS)) {
    const b=animal(id,'F',3,3,true,{rareCoat:true,harvests:1});
    const sp=SP[id];
    const plan=harvestPlan(b,sp);
    if (id==='spirit_chicken') assert.equal(plan.itemId,'gold_spirit_egg');
    if (id==='spirit_duck') assert.equal(harvestPlan({...b,sex:'M'},sp).itemId,'duck_feather');
    if (id==='wild_boar') assert.equal(harvestPlan({...b,harvests:2},sp).itemId,'geode_earth');
    if (id==='spirit_cow') assert.equal(plan.itemId,'large_spirit_milk');
    if (id==='spirit_goat') assert.equal(nutrition(b,'winter'),sp.nutritionNeed/2);
    if (id==='wild_rabbit') assert.equal(broodSize(b,sp),2);
    if (id==='spirit_sheep') assert.equal(plan.seconds,sp.productCycleSec/1.4);
  }
  Ranch.updateRanching(g,151);
  assert.equal(g.inv.gold_spirit_egg,1);
  assert.equal(g.inv.large_spirit_milk,1);
  assert.equal(g.inv.duck_feather,1);
  assert.equal(g.ranch.stats.productsCollected,7);
  for(const [id,n] of Object.entries(g.inv)) {
    assert.equal(g.farmEconomy.ledger.filter(l=>l.itemId===id).reduce((a,t)=>a+t.quantity,0),n);
  }
  const old=clone(g.beasts[0]);
  for(const k of ['broods','harvests','sireId','damId','rareCoat','breedRest']) delete old[k];
  Ranch.initBeastRanchFields(old);
  assert.equal(old.harvests,0);
  assert.equal(old.breedRest,0);
  assert.equal(old.damId,null);
  assert.equal(old.rareCoat,false);
  assert.equal(old.id,g.beasts[0].id);
  console.log('[PASS] Seven functional rare coats, appropriate produce, stock ledger and legacy animal defaults');
}

{
  const h=field(1453), c=field(1453);
  const host=h.game, guest=c.game;
  h.pen();
  const b=h.animal('spirit_duck','F',38,2,false,{rareCoat:true});
  host.player={...host.player,...pos(h.tx+37,h.ty+2)};
  host.inv.rice=5;
  host.coreOverhaul={pocket:{},stored:{rice:5}};
  host.multiplayer={connected:true,isHost:true,playerId:'owner',
    remotePlayers:[{playerId:'friend',layer:'surface',hp:90,...host.player}]};
  guest.isHost=false;
  guest._coopSaveIsolated=guest._isCoopIsolatedWorld=true;
  guest.multiplayer={connected:true,isHost:false,playerId:'friend'};
  guest.inv={rice:4};
  initNetAuthority(host);
  initNetAuthority(guest);
  const food=getNetCommand('ranching:feed'), command=getNetCommand('ranching:lead');
  const channel=getSyncChannel('pastoral_artisan');
  const req={beastId:b.id,tamed:false,foodId:'rice'}, ctx={isRemoteGuest:true,actorId:'friend'};
  assert.equal(food.executeHost(host,req,{isRemoteGuest:false}).ok,false,'no remote stockpile feed in the field');
  assert.equal(food.executeHost(host,req,ctx).ok,false,'missing escrow');
  const before=clone(host.coreOverhaul);
  req._escrowSummary=[{itemId:'rice',quantity:1,source:'legacy',quality:'normal',harvestedDay:0}];
  assert.ok(food.executeHost(host,req,ctx).ok);
  assert.deepEqual(host.coreOverhaul,before);
  assert.equal(host.inv.rice,5);
  h.step(3.2);
  assert.ok(b.tamed);
  assert.ok(command.executeHost(host,{beastId:b.id,mode:'follow'},ctx).ok);
  assert.equal(b.herderId,'friend');
  assert.equal(command.executeHost(guest,{beastId:b.id,mode:'guard'},ctx).reason,'host_only');
  assert.equal(command.executeHost(host,{beastId:b.id,mode:'bad'},ctx).ok,false);
  Object.assign(b,{growthProgress:1,productProgress:.3,pregnantProgress:.4,coverId:'b_38',
    coverRare:true,broods:2,nestFed:true,damId:'b_36',sireId:'b_37'});
  const snap=clone(channel.serializeHost(host));
  channel.hydrateGuest(guest,snap);
  const peer=guest.beasts.find(a=>a.id===b.id);
  for (const k of ['rareCoat','broods','nestFed','coverRare','coverId','damId','sireId','herderId',
    'productProgress','pregnantProgress','aiMode']) assert.equal(peer[k],b[k],k);
  const first=clone(peer);
  Ranch.updateRanching(guest,90);
  assert.deepEqual(clone(peer),first);
  assert.equal(guest.inv.rice,4);
  host.multiplayer.remotePlayers.length=0;
  h.step(.5);
  assert.equal(b.aiMode,'pasture','lost leader resumes automatic return');
  assert.equal(b.herderId,null);
  console.log('[PASS] Field access, guest escrow isolation, herding authority, stock snapshot and leader disconnect');
}

{
  const {game:g,animal,world:w}=field(4912);
  const c=getSafeZoneCenter(w);
  const doe=animal('wild_rabbit','F',2,1);
  const hen=animal('spirit_chicken','F',3,1);
  const wildHen=animal('spirit_chicken','F',40,1,false,{rareCoat:true});
  const cock=animal('spirit_chicken','M',50,1,false);
  assert.equal(trail(g,'spirit_chicken').target,cock,'prioritize the missing sex');
  assert.equal(trail(g,'spirit_chicken',wildHen.id).target,wildHen,'explicit tracking takes precedence');
  g.day=4;
  assert.ok(seasonalMigration(g,createBeast));
  const mate=g.beasts.at(-1);
  assert.equal(mate.speciesId,doe.speciesId);
  assert.equal(mate.sex,'M');
  assert.ok(Math.hypot(mate.x-c.x,mate.y-c.y)>=32*S);
  assert.equal(seasonalMigration(g,createBeast),false);
  g.beasts.splice(g.beasts.indexOf(hen),1);
  assert.equal(trail(g,'spirit_chicken').target,wildHen);
  console.log('[PASS] Regional migration prioritizes lonely tame stock, tracking honors explicit choices');
}

{
  const climates=['bamboo_valley','frozen_tundra','jade_delta','tropical_rainforest',
    'mountain_fortress','golden_savanna','volcanic_caldera','emerald_swamp'];
  const herds=new Set();
  let count=0;
  for (const region of climates) {
    const {game:g,world:w}=field(8841,region);
    stampTownsAndEcology(g);
    const n=w.chunks.size;
    seedWildlife(g,createBeast);
    assert.ok(g.beasts.length>=6 && g.beasts.length<=8);
    assert.equal(g.beasts.filter(b=>b.rareCoat).length,1);
    const first=clone(g.beasts);
    seedWildlife(g,createBeast);
    assert.deepEqual(g.beasts,first);
    assert.equal(g.beasts.filter(b=>SP[b.speciesId].penAnimal).length,5);
    const ids=new Set(g.beasts.map(b=>b.speciesId));
    herds.add([...ids].join(','));
    assert.equal(g.beasts.length-ids.size,2,'two pairs per region');
    const pairs=g.beasts.filter(b=>g.beasts.some(a=>a!==b && a.speciesId===b.speciesId));
    for(const b of pairs) {
      const other=pairs.find(a=>a!==b && a.speciesId===b.speciesId);
      assert.notEqual(b.sex,other.sex);
      assert.ok(Math.hypot(b.x-other.x,b.y-other.y)>=13*S);
    }
    for(const b of g.beasts) {
      assert.ok(wild(b));
      assert.ok(Math.hypot(b.x-g.player.x,b.y-g.player.y)>=(SP[b.speciesId].penAnimal?29:18)*S);
      assert.ok(surfacePath(w,g.player,b,{stock:true}),region+' '+b.speciesId);
      count++;
    }
    assert.equal(n,w.chunks.size);
  }
  assert.ok(herds.size>=5,'regional cohorts must differ at a fixed seed');
  console.log('[PASS] Eight opening climates, '+count+' reachable animals, separated mates and one regional coat');
}

{
  // High-scoring banks in this valley are isolated by rock and water. The last
  // missing species needs a second approach before another pair takes its slot.
  const {game:g,world:w}=field(657643,'boreal_taiga');
  stampTownsAndEcology(g);
  seedWildlife(g,createBeast);
  const n=w.chunks.size;
  for (let day=4;day<=32;day+=4) {
    g.day=day;
    seasonalMigration(g,createBeast);
  }
  assert.equal(new Set(g.beasts.map(b=>b.speciesId)).size,12);
  assert.ok(surfacePath(w,g.player,g.beasts.find(b=>b.speciesId==='spirit_cow'),{stock:true}));
  assert.equal(n,w.chunks.size);
  console.log('[PASS] Missing species retain a slot when their normal approach is impassable');
}
