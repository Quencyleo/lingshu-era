import assert from 'node:assert/strict';
import * as Entities from '../js/entities.js';
import * as MP from '../js/multiplayer.js';
import * as Grove from '../js/forestry.js';
import * as World from '../js/world.js';
import * as Farm from '../js/farming.js';
import * as Ledger from '../js/farmEconomy.js';
import * as Core from '../js/coreOverhaul.js';
import * as Save from '../js/saveMigrator.js';
import * as Net from '../js/netAuthority.js';
import * as Registry from '../js/coreRegistry.js';
import { ITEMS, TILE_SIZE, FELLABLE_TREE_TYPES } from '../js/config.js';

const xy=n=>(n+.5)*TILE_SIZE;
const copy=raw=>JSON.parse(JSON.stringify(raw));
const world=g=>g.worlds.surface;
function game() {
  const surface=World.createSurfaceWorld(12761,{wildernessStart:false});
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

const stand=(g,t)=>Object.assign(g.player,{x:xy(t.x),y:xy(t.y)});

const woods=(g,type='pine',dx=1,dy=-1,hp=135)=>{
 const t=place(g,null,dx,dy);
 Object.assign(t,{isCourtyard:false,isBridge:false,overheadMountain:false,resource:{type,hp,maxHp:hp}});
 return t;
};
const init=()=>{
 const g=game();
 g.getActiveSlot=()=>({id:'tool_axe'});
 materials(g,'wood',15,4);
 materials(g,'copper',4,2);
 materials(g,'fertilizer',2,1);
 return g;
};
const care=(g,t,p={})=>{
 const {mode,mark}=Grove.forestAction(g,t,32)||{};
 return act(g,t,'forest:care',{mode,mark,...p});
};
const logs=g=>g.lootDrops.filter(d=>d.itemId==='wood');
const total=g=>g.inv.wood+logs(g).reduce((n,d)=>n+d.qty,0);
const tick=(g,n=1)=>{
 for(let i=0;i<n;i++){
   g.elapsed+=1/30;
   g.simElapsed+=1/30;
   Entities.updateFallingTrees(g,1/30);
   Entities.updateLootDrops(g,1/30);
 }
};
function chop(g,t){
 let hits=0;
 while (t.resource && hits++<10) assert.ok(Grove.chop(g,t).ok);
 assert.equal(t.resource,null);
 return hits;
}
{
 const g=init(),t=woods(g);
 assert.equal(Grove.isOldTree(g,t),false);
 assert.equal(Grove.canLog(g,t),true);
 const before=g.inv.wood;
 const changed=[];
 g.notifyTileMutation=(tx,ty,tile,opts)=>changed.push([tx,ty,tile.resource?.hp,opts.layer]);
 assert.equal(chop(g,t),4);
 assert.deepEqual(changed.map(v=>v[2]),[101,67,33,undefined]);
 assert.ok(changed.every(v=>v[3]==='surface'));
 assert.equal(g.inv.wood,before);
 assert.equal(total(g),before+6);
 assert.equal(g.fallingTrees.length,1);
 const ft=g.fallingTrees[0],wood=logs(g);
 assert.equal(ft.dir,1);
 assert.equal(wood.length,2);
 assert.ok(wood.every(d=>d.pickupDelay>2 && d.qty===3 && d.timber===ft.dir && !d.settled));
 assert.equal(Grove.undergrowth(g,t),'stump');
 const pos=wood.map(d=>[d.x,d.y]);
 tick(g,12);
 assert.deepEqual(wood.map(d=>[d.x,d.y]),pos);
 assert.ok(ft.angle>0 && ft.angle<ft.targetAngle);
 assert.equal(ft.impactDone,false);
 const save=copy(Save.serializeExtensions(g));
 tick(g,10);
 assert.ok(ft.impactDone);
 assert.ok(wood[1].x>wood[0].x && wood[0].x>pos[0][0]);
 tick(g,35);
 assert.equal(g.fallingTrees.length,0);
 assert.equal(g.inv.wood,before);
 assert.equal(total(g),before+6);
 stand(g,t);
 tick(g,55);
 assert.equal(g.inv.wood,before+6);
 assert.equal(logs(g).length,0);
 tick(g,35);
 assert.equal(total(g),before+6);
 const other=init(),u=woods(other);
 u.resource=null;
 for(let i=0;i<2;i++){
   Save.hydrateExtensions(other,copy(save));
   assert.equal(Grove.undergrowth(other,u),'stump');
   assert.equal(logs(other).length,2);
   assert.ok(logs(other).every(d=>d.felledLog && !d.timber && d.pickupDelay>1.7));
   assert.equal(total(other),before+6);
 }
 stand(other,u);
 tick(other,100);
 assert.equal(other.inv.wood,before+6);
 assert.equal(logs(other).length,0);
 const again=Save.serializeExtensions(other);
 Save.hydrateExtensions(other,again);
 assert.equal(total(other),before+6);
 const legacy=copy(save);
 delete legacy.forestry;
 for(const row of legacy.ground_goods.data.piles) row.length=10;
 Save.hydrateExtensions(other,legacy);
 assert.ok(logs(other).every(d=>!d.felledLog));
 assert.equal(Grove.undergrowth(other,u),'');
}
console.log('[PASS] Chopping, impact, two grounded bundles, mid-fall saves and legacy rehydration');
{
 for(const kind of FELLABLE_TREE_TYPES){
   const g=init(),t=woods(g,kind);
   const tap=Grove.treeProduct(kind);
   const action=Grove.forestAction(g,t,32);
   assert.equal(action.mode,'tap');
   assert.equal(Grove.forestAction(g,t,72),null);
   assert.equal(care(g,t).ok,true);
   assert.equal(Grove.canLog(g,t,true),false);
   assert.equal(Grove.cupState(g,t),'empty');
   assert.equal(Entities.mineResourceTile(g,t,500,false),false);
   assert.equal(t.resource.hp,135);
   assert.equal(care(g,t,{mode:'tap',mark:action.mark}).reason,'stale');
   assert.deepEqual([g.inv.wood,g.inv.copper],[13,3]);
   const state=copy(Save.serializeExtensions(g));
   Save.hydrateExtensions(g,state);
   assert.equal(Grove.cupState(g,t),'empty');
   const first=g.timeOfDay*4+tap.cycleSec;
   g.day+=Math.floor(first/96);g.timeOfDay=first%96/4;
   assert.equal(Grove.cupState(g,t),'full');
   assert.ok(care(g,t).ok);
   assert.equal(Grove.cupState(g,t),'empty');
   assert.equal(g.lootDrops.length,1);
   assert.equal(g.lootDrops[0].itemId,tap.id);
   assert.equal(g.lootDrops[0].qty,Grove.isOldTree(g,t)?2:1);
   assert.equal(g.inv[tap.id]||0,0);
   assert.deepEqual([g.inv.wood,g.inv.copper],[13,3]);
   assert.ok(chop(g,t)>=4);
   assert.equal(Grove.cupState(g,t),'');
 }
 const g=init(),t=woods(g,'spirit_tree'),u=woods(g,'spirit_tree',0,-1);
 assert.ok(Grove.isOldTree(g,t));
 assert.equal(Grove.canLog(g,t),false);
 assert.ok(Grove.canLog(g,t,true));
 assert.equal(care(g,t,{mark:Grove.forestAction(g,u,32).mark}).reason,'stale');
 assert.equal(Entities.mineResourceTile(g,t,999,false),false);
 assert.equal(Entities.mineResourceTile(g,t,999,false,null,{activeZoneTask:true}),true);
 assert.equal(chop(g,u),6);
 assert.equal(total(g),27);
}
console.log('[PASS] Eight tree products, lasting cups, paid installation, protected old trees and marked lumber work');
{
 const g=init(),t=woods(g);
 chop(g,t);
 assert.equal(Grove.forestAction(g,t,32).mode,'tend');
 assert.ok(care(g,t).ok);
 assert.equal(g.inv.fertilizer,1);
 assert.equal(Grove.undergrowth(g,t),'bud_pine');
 const saved=copy(Save.serializeExtensions(g));
 Save.hydrateExtensions(g,saved);
 g.day+=2;
 Grove.advanceForest(g);
 assert.equal(Grove.undergrowth(g,t),'sapling_pine');
 stand(g,t);
 g.day++;
 Grove.advanceForest(g);
 assert.equal(t.resource,null);
 g.player.x+=64;g.day++;
 Grove.advanceForest(g);
 assert.equal(t.resource.type,'pine');
 assert.equal(Grove.isOldTree(g,t),false);
 assert.equal(Grove.undergrowth(g,t),'');
 assert.equal(total(g),21);
 chop(g,t);
 assert.ok(care(g,t).ok);
 t.tilled=true;
 g.day+=6;
 Grove.advanceForest(g);
 assert.equal(t.resource,null);
 assert.equal(Grove.undergrowth(g,t),'');
 t.tilled=false;
 g.day++;
 Grove.advanceForest(g);
 assert.equal(t.resource,null);
 const raw=copy(Save.serializeExtensions(g));
 raw.forestry.data.rows=[[t.x,t.y,'pine','cup',10,1,1],[t.x,t.y,'rice','shoot',2,3,1],[1.2,2,'oak','sapling',2,3,1]];
 Save.hydrateExtensions(g,raw);
 assert.deepEqual(Object.keys(g.forestry.rows),[]);
}
console.log('[PASS] Fertilizer, delayed growth, occupied cells, field conversion and sanitized old saves');
{
 const g=init(),t=woods(g);
 g.getActiveSlot=()=>({id:'tool_pick'});
 assert.equal(Grove.forestAction(g,t,30),null);
 g.getActiveSlot=()=>({id:'tool_axe'});
 g.player.x+=600;
 assert.equal(Grove.chop(g,t).reason,'out_of_range');
 g.player.x-=600;
 materials(g,'copper',0);
 assert.equal(care(g,t).reason,'insufficient_stock');
 assert.deepEqual([g.inv.wood,g.inv.copper||0],[15,0]);
 const stone=woods(g,'stone',-1,0,75);
 assert.equal(Entities.mineResourceTile(g,stone,999,true),true);
 assert.equal(stone.resource,null);
 assert.equal(g.lootDrops.filter(d=>d.itemId==='stone').reduce((n,d)=>n+d.qty,0),4);
}
console.log('[PASS] Tool targeting and depleted stone and forestry failure paths');
{
 const h=init(),g=init(),t=woods(h),u=woods(g);
 const actor={playerId:'visitor',x:g.player.x,y:g.player.y,hp:80,layer:'surface'};
 let request,ack;
 const publicDrops=[];
 h.multiplayer={connected:true,isHost:true,playerId:'owner',hostId:'owner',remotePlayers:[actor],
   sendAuthorityAction(kind,payload) {
     if (kind==='coop_rpc_ack') ack=copy({playerId:'owner',payload});
     if (kind==='coop_drop_spawn') publicDrops.push(copy(payload));
     return true;
   }};
 g.multiplayer={connected:true,isHost:false,playerId:'visitor',hostId:'owner',
   sendAuthorityAction(kind,payload){ if(kind==='coop_rpc_req') request=copy({playerId:'visitor',payload}); return true; }};
 const ch=Registry.getSyncChannel('forestry');
 const sync=()=>{ch.hydrateGuest(g,copy(ch.serializeHost(h))); u.resource=copy(t.resource);};
 const wallet=v=>copy({p:v.coreOverhaul.pocket,s:v.coreOverhaul.stored,i:v.inv,l:v.farmEconomy.ledger,c:v.player.cult});
 const begin=(strike=false)=>{
   request=ack=null;
   for(const v of [h,g]) v._netAuthority.rateBuckets.clear();
   const r=strike?Grove.chop(g,u):care(g,u);
   assert.ok(r.pending,r.reason);
   assert.ok(request);
 };
 const end=(ok=true)=>{
   const old=wallet(h);
   const res=Net.handleIncomingRpcReq(h,request);
   assert.equal(res.ok,ok,String(res.reason));
   assert.ok(ack);
   assert.equal(Net.handleIncomingRpcReq(h,request).reason,'duplicate_req');
   assert.deepEqual(wallet(h),old);
   const answer=Net.handleIncomingRpcAck(g,ack);
   assert.equal(answer.ok,ok,String(answer.reason));
   const once=wallet(g);
   assert.equal(Net.handleIncomingRpcAck(g,ack).reason,'unknown_or_duplicate_ack');
   assert.deepEqual(wallet(g),once);
   assert.equal(g._netAuthority.escrow.size,0);
   return answer;
 };
 assert.equal(Entities.mineResourceTile(g,u,900,true),false);
 assert.equal(u.resource.hp,135);
 const original=wallet(g);
 begin();
 request.payload.args._escrowSummary[0].quantity=1;
 assert.equal(end(false).reason,'escrow_mismatch');
 assert.deepEqual(wallet(g),original);
 begin();
 actor.x+=760;
 assert.equal(end(false).reason,'out_of_range');
 actor.x=g.player.x;
 assert.deepEqual(wallet(g),original);
 begin();
 assert.equal(Net.cancelGuestRequests(g,'owner'),1);
 assert.deepEqual(wallet(g),original);
 begin();
 end();
 assert.deepEqual([g.inv.wood,g.inv.copper,g.coreOverhaul.pocket.wood,g.coreOverhaul.pocket.copper],[13,3,2,1]);
 assert.equal(Grove.cupState(g,u),'');
 sync();
 assert.equal(Grove.cupState(g,u),'empty');
 h.day++;g.day++;
 begin();
 end();
 assert.equal(publicDrops[0].itemId,'pine_tar');
 assert.equal(publicDrops[0].qty,1);
 begin();
 assert.equal(end(false).reason,'stale');
 assert.equal(publicDrops.length,1);
 sync();
 while(t.resource.hp>34){begin(true);end();sync();}
 begin(true);
 assert.equal(end().cut,1);
 assert.equal(t.resource,null);
 begin(true);
 assert.equal(end(false).reason,'stale');
 sync();
 assert.equal(Grove.undergrowth(h,t),Grove.undergrowth(g,u));
 const wood=publicDrops.filter(d=>d.itemId==='wood');
 assert.equal(wood.length,1);
 assert.equal(wood[0].qty,6);
 assert.equal(h.lootDrops.length+g.lootDrops.length,0);
 assert.ok(h._netAuthority.activeDrops.has(wood[0].dropId));
 assert.equal(Net.canClaimCombatDrop(g,wood[0],wood[0].ts).reason,'dropping');
 assert.equal(Net.canClaimCombatDrop(g,wood[0],wood[0].ts+2400).ok,true);
 begin();
 end();
 assert.equal(g.inv.fertilizer,1);
 assert.equal(h.inv.fertilizer,2);
 sync();
 g.day+=4;
 Grove.advanceForest(g);
 assert.equal(u.resource,null);
 h.day+=4;
 Grove.advanceForest(h);
 sync();
 assert.equal(u.resource.type,'pine');
}
console.log('[PASS] Escrow, failed action refunds, private wallets, stale final hits, shared drops and replicated forest growth');
{
 const g=init(), t=woods(g);
 const mp=MP.initMultiplayer(g);
 Object.assign(mp,{connected:true,isHost:false,playerId:'visitor',hostId:'owner',worldSeed:world(g).seed});
 const post=(playerId,kind,extra={})=>MP.handleIncomingCoopMessage(g,{
    type:'action',kind,playerId,payload:{tx:t.x,ty:t.y,layer:'surface',...extra},
 });
 post('nearby','mine',{cleared:true});
 assert.equal(t.resource.hp,135);
 post('nearby','tile_mutate',{resource:null,reason:'fell_west'});
 assert.equal(t.resource.hp,135);
 post('owner','tile_mutate',{resource:{type:'pine',hp:101,maxHp:135},reason:'cut_west'});
 assert.equal(t._cutFace,-1);
 assert.equal(t.resource.hp,101);
 g.paused=true;
 post('nearby','tile_mutate',{resource:null,reason:'fell_east'});
 post('owner','tile_mutate',{resource:null,reason:'fell_west'});
 assert.ok(t.resource);
 g.paused=false;
 assert.equal(MP.flushDeferredTileMutations(g),1);
 assert.equal(t.resource,null);
 assert.equal(g.fallingTrees.length,1);
 assert.equal(g.fallingTrees[0].dir,-1);
 post('owner','tile_mutate',{resource:null,reason:'fell_west'});
 assert.equal(g.fallingTrees.length,1);
 post('nearby','tile_mutate',{resource:{type:'pine',hp:135,maxHp:135}});
 assert.equal(t.resource,null);
 assert.equal(g.lootDrops.length,0);
}
{
 const g=init(),t=woods(g),u=woods(g,'pine',-1,-1),v=woods(g,'bamboo',-1,1),z=woods(g,'pine',0,-1);
 const roomCode='GROVE',worldSeed=world(g).seed;
 Object.assign(g,{_coopWorldId:roomCode+':'+worldSeed,_isCoopIsolatedWorld:true,_inCoopIsolatedWorld:true});
 const info=(tile,seq,byHost,kind='tile_mutate')=>({kind,seq,byHost,payload:{layer:'surface',tx:tile.x,ty:tile.y,resource:null,reason:'fell_west'}});
 const welcome=(...tilePatches)=>MP.handleIncomingCoopMessage(g,{type:'welcome',roomCode,playerId:'visitor',hostId:'owner',isHost:false,
   worldMeta:{worldSeed,day:2,tilePatches}});
 try {
   welcome(info(t,1,false),info(u,2,true),info(v,3,false,'mine'),info(z,4));
   assert.ok(t.resource);
   assert.ok(v.resource);
   assert.equal(u.resource,null);
   assert.equal(z.resource,null);
   welcome(info(t,5,true),info(v,6,true));
   assert.equal(t.resource,null);
   assert.equal(v.resource,null);
   assert.equal(g.lootDrops.length,0);
   assert.equal(g.fallingTrees?.length||0,0);
 } finally {MP.leaveRoom(g,{silent:true});}
}
console.log('[PASS] Live, paused and replayed patches respect host provenance, no retroactive drops or animations');
