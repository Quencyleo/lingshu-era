import {evaluateAchievements} from '../js/achievements.js';
import {OPENING_SCENARIOS} from '../js/intro.js';
import assert from 'node:assert/strict';
import {LingShuGame} from '../js/game.js';
import * as Entities from '../js/entities.js';
const nop=()=>{};
const proxy=()=>new Proxy({},{get:(u,k)=>k in u?u[k]:nop});
const vl=()=>({classList:proxy(),style:proxy(),dataset:{},appendChild:nop,remove:nop,addEventListener:nop,querySelector:()=>null,querySelectorAll:()=>[],setAttribute:nop});
globalThis.document={body:vl(),getElementById:()=>null,querySelector:()=>null,querySelectorAll:()=>[],createElement:vl,addEventListener:nop};
globalThis.window={addEventListener:nop};
globalThis.localStorage={getItem:()=>null,setItem:nop,removeItem:nop};
globalThis.requestAnimationFrame=nop;
function session(){
 return Object.assign(Object.create(LingShuGame.prototype),{
  day:1,simElapsed:0,elapsed:0,ui:proxy(),audio:proxy(),camera:{},keys:{},mouse:{},events:proxy(),_showEntryControlsGuide:nop,
  _syncSquadOrderUi:nop,addLog:nop,toast:nop,spawnParticles:nop,spawnFloat:nop,addScreenShake:nop,
  pendingSaveQueue:[],_slotOpGen:{},saveGame:nop,settings:{},running:true
 });
}
const freeze=g=>JSON.parse(JSON.stringify(g.buildSavePayload()));

function start(){
  const g=session();
  g.startNewGame({seed:12761,skipPrologue:true,playerName:'夏青',sectName:'青羽',
    scenario:'crashlanded',guided:false,mapStrategy:'red_mesa',hilliness:'mountainous'});
  return g;
}
function restore(data) {
  const g=session();
  const check=g._validateAndSanitizeSaveData(data);
  assert(check.ok,check.reason);
  g._applySaveData(check.data);
  return g;
}

const count=(g)=>Object.fromEntries(g.lootDrops.map(d=>[d.itemId,d.qty]));
const intake=()=>Object.fromEntries(OPENING_SCENARIOS.crashlanded.scatterDrops);
const advance=(g,k)=>{ for(let n=0;n<k;n++)g._updateOpeningDropPods(.05); };
const first=start(),saved=freeze(first);
assert.equal(first.inv.credits,120);
assert(first.beasts.some(b=>b.arrivedWithParty));
for(const frame of [0,12,32,39,44,80]) {
  const g=restore(saved);
  advance(g,frame);
  const snapshot=freeze(g);
  const pending=g.openingDropPods.filter(p=>p.kind==='supply'&&!p.landed);
  const restored=restore(snapshot);
  assert.equal(restored.openingDropPods.length,pending.length);
  assert.deepEqual(count(restored),count(g));
  assert(restored.disciples.every(d=>!d._podLanding));
  assert(restored.beasts.every(b=>!b._podLanding));
  advance(restored,80);
  assert.deepEqual(count(restored),intake());
  assert.equal(restored.lootDrops.length,Object.keys(intake()).length);
  const repeated=restore(freeze(restored));
  advance(repeated,80);
  assert.deepEqual(count(repeated),intake());
  assert.equal(repeated.openingDropPods.length,0);
  evaluateAchievements(repeated,{force:true,silent:true});
  assert.equal(repeated.inv.credits,120);
  assert(!repeated.stats.ach.unlocked.includes('ACH_TAME'));
}
{
  const g=restore(saved);
  const pet=g.beasts.find(b=>b.arrivedWithParty);
  const tamed=Entities.createBeast(pet.speciesId,pet.x+40,pet.y,true);
  g.beasts.push(tamed);
  g.stats.tamedCount=1;
  evaluateAchievements(g,{force:true,silent:true});
  assert(g.stats.ach.unlocked.includes('ACH_TAME'));
  assert.equal(g.inv.credits,200);
  const next=restore(freeze(g));
  evaluateAchievements(next,{force:true,silent:true});
  assert.equal(next.inv.credits,200);
}
{
  const bad=structuredClone(saved);
  bad.ext.landing_cargo.data.pending=[[0,.4],[0,.4],[1,-9],[2,12],[1,0]];
  const g=restore(bad);
  assert.equal(g.openingDropPods.length,1);
  advance(g,80);
  assert.equal(g.lootDrops.length,3);
  const old=structuredClone(saved);
  delete old.ext.landing_cargo;
  const previous=restore(old);
  assert(!previous.openingDropPods.length);
  assert(previous.disciples.every(d=>!d._podLanding));
}
console.log('[PASS] Arrival and cargo across partial descents, taming, repeated loads and older saves');
