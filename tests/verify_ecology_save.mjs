import assert from 'node:assert/strict';
import * as Net from '../js/netAuthority.js';
import {resolveMineableVeinOutput} from '../js/config.js';
import {canHarvestTile} from '../js/sandboxFusion.js';
import * as Trees from '../js/forestry.js';
import {LingShuGame} from '../js/game.js';
import * as World from '../js/world.js';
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
function cut(g,t,damage=22) {
  g.player.x=t.x*32-16;
  g.player.y=t.y*32+16;
  return Entities.mineResourceTile(g,t,damage,true);
}
function at(g,t){return World.getTile(g.worlds.surface,t.x,t.y,false);}
function wild(g){
  const world=g.worlds.surface;
  const cells=[];
  for(const key of world.modifiedKeys) {
    const [x,y]=key.split(',').map(Number);
    const t=World.getTile(world,x,y,false);
    if(t?.resource && !t.townId && !t.landmark && !t.building && !t.rock) cells.push(t);
  }
  return cells;
}
const sessionSeed=0x36fd;
let rng=sessionSeed;
const original=Math.random;
try {
  Math.random=()=>((rng=(Math.imul(rng,1664525)+1013904223)>>>0)/4294967296);
  const g=start(),w=g.worlds.surface;
  const resources=wild(g);
  const trees=resources.filter(t=>['blossom_tree','frost_pine'].includes(t.resource.type));
  const touched=trees.pop();
  const before=touched.resource.hp;
  assert(!cut(g,touched));
  assert(touched.resource.hp<before && touched.resource.hp>0);
  let root=null, sprout=null;
  for(const tree of trees) {
    for (let i=0;i<20 && tree.resource;i++) cut(g,tree);
    assert(!tree.resource);
    const state=g.forestry?.rows?.[tree.x+','+tree.y];
    if(state?.phase==='shoot') sprout=tree;
    if(state?.phase==='root') root=tree;
    if(sprout && root) break;
  }
  assert(root && sprout);
  const due=g.forestry.rows[sprout.x+','+sprout.y].due;
  const kinds=new Set(['wild_shroom','giant_glow_shroom','obsidian_spire','blossom_tree','frost_pine','palm_tree']);
  const empty=resources.filter(t=>kinds.has(t.resource?.type) && t!==touched);
  assert(empty.length>100);
  for(const t of empty) {
    t.resource=null;
    World.markTileDirty(w,t);
  }
  // The test includes a partially worked deposit, a cleared plot and a later natural replacement.
  const [ore,crop,replaced]=empty.splice(-3);
  ore.resource={type:'obsidian_spire',item:'iron_ore',vein:true,hp:73,maxHp:120,reserves:9};
  crop.tilled=true;
  crop.crop={id:'rice',growth:7};
  World.markTileDirty(w,crop);
  replaced.resource={type:'wild_herb',hp:18,maxHp:18,forage:true};
  const carried=g.lootDrops.map(d=>[d.itemId,d.qty]).sort();
  assert(carried.some(([k])=>k==='wood'));
  const saved=freeze(g);
  for(const format of ['array','keyed','old']) {
    const data=structuredClone(saved), surface=data.worlds.surface;
    if (format==='keyed') surface.modifiedTiles=Object.fromEntries(surface.modifiedTiles.map(([x,y,p])=>[x+','+y,p]));
    if (format==='old') for (const k of ['wildernessStart','mapStrategy','hilliness','landingSite']) delete surface[k];
    const next=restore(data);
    assert(next.worlds.surface.wildernessStart && next.worlds.surface.mapStrategy==='red_mesa');
    assert.equal(next.townNpcs.length,g.townNpcs.length);
    assert.equal(next.worlds.surface.towns.length,g.worlds.surface.towns.length);
    assert.equal(at(next,touched).resource.hp,touched.resource.hp);
    assert.equal(at(next,ore).resource.reserves,9);
    assert.equal(at(next,crop).crop?.id,'rice');
    assert.equal(at(next,replaced).resource.type,'wild_herb');
    assert.deepEqual(next.lootDrops.map(d=>[d.itemId,d.qty]).sort(),carried);
    for(const t of empty) assert(!at(next,t).resource,format+' '+t.x+','+t.y);
    for (const t of [root,sprout]) {
      assert.equal(Trees.undergrowth(next,at(next,t)),'stump');
      assert(!at(next,t).resource);
    }
    next.player.x=next.player.y=44.5*32;
    for(let day=2;day<=due;day++) {
      if(day===due) assert(!at(next,sprout).resource);
      next.day=day;
      Trees.advanceForest(next);
    }
    assert.equal(at(next,sprout).resource?.type,g.forestry.rows[sprout.x+','+sprout.y].kind);
    assert(!at(next,root).resource);
    const later=restore(freeze(next));
    assert.equal(at(later,sprout).resource?.hp,at(next,sprout).resource.hp);
    assert.equal(at(later,touched).resource?.hp,touched.resource.hp);
    assert.equal(at(later,crop).crop?.id,'rice');
  }
  console.log('[PASS] Real opening, cut, partial damage, depleted cells, ground timber and scheduled regrowth across three save forms');
} finally { Math.random=original; }

{
  const g=start(), ore=wild(g).find(t=>t.resource.type==='obsidian_spire');
  assert(canHarvestTile(ore,'tool_pick'));
  const iron=v=>v.lootDrops.reduce((n,d)=>n+(d.itemId==='iron_ore'?d.qty:0),0);
  for(const reserves of [0,-1,1.5,26,null,undefined,'25']) {
    assert.equal(resolveMineableVeinOutput({...ore.resource,reserves}),null);
  }
  assert.equal(resolveMineableVeinOutput(ore.resource),'iron_ore');
  assert(cut(g,ore,120));
  assert.equal(iron(g),3);
  const next=restore(freeze(g)), vein=at(next,ore);
  assert.equal(vein.resource.reserves,22);
  for(let i=1;i<=8;i++){
    assert(cut(next,vein,120));
    assert.equal(iron(next),Math.min(25,(i+1)*3));
  }
  assert(!cut(next,vein,120));
  assert(!vein.resource);
  assert.equal(iron(next),25);
  const after=restore(freeze(next));
  assert(!at(after,ore).resource);
  assert.equal(iron(after),25);
  for(const [type,era,id] of [['wild_shroom',1,'lingzhi'],['giant_glow_shroom',1,'lingzhi'],['giant_glow_shroom',2,'quantum_shroom']]){
    const t=wild(after).find(t=>t.resource.type===type);
    assert(t);
    after.era=era;
    const amount=()=>after.lootDrops.filter(d=>d.itemId===id).reduce((sum,d)=>sum+d.qty,0);
    const before=amount();
    assert(Entities.forageResourceTile(after,t));
    assert(!Entities.forageResourceTile(after,t));
    assert.equal(amount(),before+1);
  }
}
console.log('[PASS] Nine crystal harvests stop at 25 iron ore through save and reload, wild mushrooms settle once');

{
  const h=start(), guest=start();
  for(const game of [h,guest]) Net.initNetAuthority(game);
  const vein=wild(h).find(t=>t.resource.type==='obsidian_spire');
  const shadow=at(guest,vein);
  const actor={playerId:'visitor',layer:'surface',hp:80,x:vein.x*32+16,y:vein.y*32+16};
  Object.assign(guest.player,{x:actor.x,y:actor.y});
  const drops=[];
  let request, ack;
  h.multiplayer={connected:true,isHost:true,playerId:'host',hostId:'host',remotePlayers:[actor],
    sendAuthorityAction(type,payload) {
      if(type==='coop_rpc_ack')ack={playerId:'host',payload:structuredClone(payload)};
      if(type==='coop_drop_spawn')drops.push(structuredClone(payload));
      return true;
    }};
  guest.multiplayer={connected:true,isHost:false,playerId:'visitor',hostId:'host',
    sendAuthorityAction(type,payload){
      if(type==='coop_rpc_req')request={playerId:'visitor',payload:structuredClone(payload)};
      return true;
    }};
  function send(t,ok=true) {
    for(const game of [h,guest])game._netAuthority.rateBuckets.clear();
    request=ack=null;
    if(t.resource.forage) assert(Entities.forageResourceTile(guest,t));
    else guest._mineTileAndSync(guest.worlds.surface,t,34);
    assert(request);
    const res=Net.handleIncomingRpcReq(h,request);
    assert.equal(res.ok,ok,res.reason);
    assert.equal(Net.handleIncomingRpcReq(h,request).reason,'duplicate_req');
    assert.equal(Net.handleIncomingRpcAck(guest,ack).ok,ok);
    assert.equal(Net.handleIncomingRpcAck(guest,ack).reason,'unknown_or_duplicate_ack');
  }
  assert(!Entities.mineResourceTile(guest,shadow,999,true));
  assert.equal(shadow.resource.hp,120);
  actor.layer='cavern'; send(shadow,false); actor.layer='surface';
  actor.x+=160;send(shadow,false);actor.x-=160;
  const before=structuredClone(guest.inv);
  for(let i=0;i<4;i++) {
    send(shadow);
    send(shadow,false);
    shadow.resource=structuredClone(vein.resource);
  }
  assert.equal(vein.resource.reserves,22);
  const picked=()=>drops.filter(d=>!d.itemId.startsWith('geode_')).map(d=>[d.itemId,d.qty]);
  assert.deepEqual(picked(),[['iron_ore',3]]);
  assert(drops.length<=2,'a mine cycle can roll at most one bonus geode');
  const beforeFungus=drops.length;
  assert.deepEqual(guest.inv,before);
  assert.equal(guest.lootDrops.length+h.lootDrops.length,0);
  const shroom=wild(h).find(t=>t.resource.type==='wild_shroom');
  guest.player.x=actor.x=shroom.x*32+16;
  guest.player.y=actor.y=shroom.y*32+16;
  const copy=at(guest,shroom);
  send(copy);send(copy,false);
  assert(!shroom.resource && copy.resource);
  assert.deepEqual(picked(),[['iron_ore',3],['lingzhi',1]]);
  assert.equal(drops.length,beforeFungus+1);
}
console.log('[PASS] Host checks range, layer and reserves. Duplicate requests, stale swings and repeat acks never pay twice');
