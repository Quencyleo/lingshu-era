import assert from 'node:assert/strict';
import { LingShuGame } from '../js/game.js';
import { ITEMS, TILE_SIZE as S } from '../js/config.js';
import { CHAMBER_IDS, SHAFT_SIGNS, cavernTrial, operateTrial, nearbyTrial, isCavernChest } from '../js/cavernTrials.js';
import { drawCavernTrials } from '../js/cavernArt.js';
import * as Entities from '../js/entities.js';
import { ensureCoreOverhaulState } from '../js/coreOverhaul.js';
import * as World from '../js/world.js';
import * as Net from '../js/netAuthority.js';
import { getSyncChannel, getNetCommand, dispatchNetCommand } from '../js/coreRegistry.js';
import { hydrateExtensions, serializeExtensions } from '../js/saveMigrator.js';

const noop=()=>{};
function game(seed=12761) {
  const g=Object.create(LingShuGame.prototype);
  const cavern=World.createCavernWorld(seed),surface={seed:seed-77,spawnX:44,spawnY:44};
  Object.assign(g,{
    running:true,controlMode:'rpg',day:4,era:3,activeLayer:'cavern',worlds:{cavern,surface},
    enemies:{surface:[],cavern:[]},camera:{},beasts:[],disciples:[],effects:[],lootDrops:[],stats:{},
    player:{x:(cavern.spawnX+.5)*S,y:(cavern.spawnY+.5)*S,hp:500,maxHp:500,realm:2},
    inv:{rice:18,lingzhi:10,iron_ore:24,coal:24,copper_ore:19,cyberwheat:6},
    unlockedTechs:[],activePolicies:[],projectiles:[],telegraphs:[],_cancelTransientActions:noop,
    requireUnlocked:()=>true,isUnlocked:()=>true,addLog:noop,toast:noop,audio:{play:noop},
    spawnFloat:noop,spawnParticles:noop,addScreenShake:noop,syncBackpack:noop,ui:{updateHud:noop},
    addItem(id,n){ this.inv[id]=(this.inv[id]||0)+n; },
  });
  return g;
}
function stand(g,v,n=12) {
  if (n===12) n=17;
  g.player.x=v.x+(n%5-2)*S;
  g.player.y=v.y+(Math.floor(n/5)-2)*S;
  assert(!World.isTileSolid(g.worlds.cavern,Math.floor(g.player.x/S),Math.floor(g.player.y/S)),v.id+' blocked '+n);
}
function press(g,id,n) {
  const v=cavernTrial(g,id);
  stand(g,v,n);
  const act=g.getNearbyInteractables().primary;
  assert.equal(act.kind,'cavern_trial');
  assert.equal(act.id,id);
  assert.equal(act.cell,n);
  g._handleInteractKey();
  assert.equal(cavernTrial(g,id).state.rev,v.state.rev+1);
}

const rooms=CHAMBER_IDS.filter(id=>id!=='vault');
const step=(g,id,cell)=>dispatchNetCommand(g,'cavern:operate',{id,cell,rev:cavernTrial(g,id).state.rev});
function solve(g,id,upper) {
  // 沿实际可站立工位作广度搜索，不读取或修改秘室规则。
  const old=g.worlds.cavern._trials,seen=new Set();
  const queue=[{node:cavernTrial(g,id).state,steps:[]}];
  const probe=Object.create(g);
  probe.worlds={...g.worlds,cavern:{...g.worlds.cavern}};
  for(let i=0;i<queue.length;i++) {
    const {node,steps}=queue[i];
    const key=JSON.stringify({...node,rev:0});
    if (seen.has(key)) continue;
    seen.add(key);
    probe.worlds.cavern._trials={...old,[id]:node};
    const v=cavernTrial(probe,id);
    if (v.solved && (upper===undefined||v.upper===upper)) return steps;
    if (v.solved) continue;
    assert(i<5000,'search cap');
    for(const act of v.actions) {
      if(act.reset||act.undo||act.claim) continue;
      probe.worlds.cavern._trials={...old,[id]:node};
      probe.player={...g.player};
      stand(probe,v,act.cell);
      const r=step(probe,id,act.cell);
      if (r.ok) queue.push({node:r.state,steps:[...steps,act.cell]});
    }
  }
  assert.fail('unreachable '+id+' '+JSON.stringify(cavernTrial(g,id).state));
}
function flood(g) {
  const w=g.worlds.cavern,q=[[w.spawnX,w.spawnY]],seen=new Set();
  for(const [x,y] of q) {
    if(Math.abs(x-w.spawnX)>23||Math.abs(y-w.spawnY)>26||seen.has(x+','+y)) continue;
    if(World.isTileSolid(w,x,y)) continue;
    seen.add(x+','+y);
    q.push([x-1,y],[x+1,y],[x,y-1],[x,y+1]);
  }
  return (v,n)=>seen.has((v.tx+n%5-2)+','+(v.ty+Math.floor(n/5)-2));
}

function drops(g) {return Object.fromEntries(g.lootDrops.map(d=>[d.itemId,d.qty]));}
for(const seed of [77,12761,1,2]) {
  const g=game(seed),can=flood(g);
  assert.equal(g.getNearbyInteractables().primary.kind,'mine_shaft');
  const shaft={x:g.player.x,y:g.player.y};
  for (const [id,x,y] of SHAFT_SIGNS) {
    const w=g.worlds.cavern;
    assert(!World.isTileSolid(w,w.spawnX+x,w.spawnY+y));
    g.player.x=shaft.x+x*S;
    g.player.y=shaft.y+y*S;
    const sign=g.getNearbyInteractables().primary;
    assert.equal(sign.id,id);
    assert(sign.sign);
    g._handleInteractKey();
    assert.equal(cavernTrial(g,id).state.rev,0);
  }
  Object.assign(g.player,shaft);
  const dragon=Entities.createEnemy('boss_crystal_dragon',g.worlds.cavern.dragonSpawn.x,g.worlds.cavern.dragonSpawn.y,1);
  assert(!Entities.showsBossBar(g,dragon));
  const vault=cavernTrial(g,'vault');
  stand(g,vault);
  assert(Entities.showsBossBar(g,dragon));
  assert(!Entities.lootTombChest(g,vault.tile));
  assert(!step(g,'vault',12).ok);
  g.bossesDefeated={crystal_dragon:true};
  const early=seed%2===1;
  if (early) {
    press(g,'vault',12);
    assert.deepEqual(drops(g),{scroll_meteor:1,dragon_scale:2,void_crystal:2});
    assert.equal(g.player.daoPoints,1);
    assert(!Entities.lootTombChest(g,vault.tile));
    g.lootDrops=[];
  }
  const phases={west:new Set(),east:new Set(),spring:new Set(),kiln:new Set()};
  for(let cycle=0;cycle<4;cycle++) {
    for(const id of rooms) {
      const start=cavernTrial(g,id);
      phases[id].add(start.phase);
      assert(!start.solved);
      assert.equal(start.state.cycle,cycle);
      assert(isCavernChest(g,start.tile));
      assert(can(start,17));
      stand(g,start);
      assert(!Entities.lootTombChest(g,start.tile));
      assert(!step(g,id,12).ok);
      const upper=id==='east'?cycle%2===0:undefined;
      const route=solve(g,id,upper);
      if(id==='east') assert(solve(g,id,!upper).length>=2);
      assert(route.every(n=>can(start,n)),id+' must be reachable from the shaft');
      assert(route.length>=2);
      for(const n of route) press(g,id,n);
      const v=cavernTrial(g,id);
      assert(v.solved);
      if (id==='east') assert(v.goods[upper?'vein_microchip':'alloy_plate']===1);
      if (id==='spring') assert(v.seals.every(n=>v.state.trail.includes(n)));
      if (id==='kiln') assert.equal(v.state.mark,3);
      assert(Object.keys(v.goods).every(k=>ITEMS[k]&&ITEMS[k].cat!=='currency'));
      assert.equal(Object.keys(v.goods).filter(k=>ITEMS[k].cat==='scroll').length,cycle?0:1);
      const ledger=ensureCoreOverhaulState(g),before={...g.inv};
      ledger.pocket={};
      stand(g,v);
      if(cycle) {
        assert(!operateTrial(g),'remote storage is unavailable');
        assert(!step(g,id,12).ok);
        assert.deepEqual(g.inv,before);
        assert.equal(cavernTrial(g,id).state.rev,v.state.rev);
        ledger.pocket={...v.cost};
      }
      g.enemies.cavern=[Entities.createEnemy('cave_golem',v.x,v.y+S,1)];
      assert(!Entities.lootTombChest(g,v.tile));
      assert(!step(g,id,12).ok,'guardian must be removed');
      assert.deepEqual(g.inv,before);
      g.enemies.cavern=[];
      press(g,id,12);
      assert.deepEqual(drops(g),v.goods);
      assert(g.lootDrops.every(d=>d.layer==='cavern' && d.pickupDelay>=.9));
      assert(!Entities.lootTombChest(g,v.tile));
      assert(!dispatchNetCommand(g,'cavern:operate',{id,cell:12,rev:v.state.rev}).ok);
      assert.equal(cavernTrial(g,id).wait,3);
      assert.deepEqual(drops(g),v.goods);
      for(const [item,n] of Object.entries(v.cost)) assert.equal(g.inv[item],before[item]-n);
      g.lootDrops=[];
    }
    if (!cycle) {
      press(g,'vault',12);
      assert.equal(g.player.daoPoints,1);
      assert.deepEqual(drops(g),early?{scroll_star_domain:1}:{scroll_meteor:1,dragon_scale:2,void_crystal:2,scroll_star_domain:1});
      assert(!Entities.lootTombChest(g,vault.tile));
      g.lootDrops=[];
    }
    g.day+=2;
    for (const id of rooms) assert.equal(cavernTrial(g,id).actions.length,0);
    g.day++;
    assert(cavernTrial(g,'vault').complete);
  }
  assert.equal(g.stats.ruinsLooted,5,'repeat production does not count as new ruins');
  for(const s of Object.values(phases)) assert.equal(s.size,4);
}
console.log('[PASS] 64 reachable room routes and both mirror rewards, real F input, paid returns, golem and dragon gates');

{
  const g=game(2026);
  press(g,'spring',1);
  press(g,'spring',6);
  press(g,'spring',1);
  assert.deepEqual(cavernTrial(g,'spring').state.trail,[1]);
  press(g,'spring',22);
  assert.deepEqual(cavernTrial(g,'spring').state.trail,[]);
  press(g,'kiln',16);
  press(g,'kiln',16);
  assert(!step(g,'kiln',16).ok,'heat limit');
  press(g,'kiln',22);
  assert.equal(cavernTrial(g,'kiln').state.heat,0);
  for(const id of rooms) press(g,id,solve(g,id)[0]);
  const ext=JSON.parse(JSON.stringify(serializeExtensions(g)));
  const data=JSON.parse(JSON.stringify(World.serializeWorld(g.worlds.cavern)));
  const restored=game(2026);
  restored.worlds.cavern=World.hydrateWorld(data);
  hydrateExtensions(restored,ext);
  for(const id of rooms) {
    const before=cavernTrial(g,id);
    const v=cavernTrial(restored,id);
    assert.deepEqual(v.state,before.state);
    assert.equal(v.hint,before.hint);
  }
  const pending=cavernTrial(restored,'west');
  stand(restored,pending,pending.actions[0].cell);
  restored.toggleCavernLayer();
  assert.equal(restored.activeLayer,'surface');
  assert(!nearbyTrial(restored));
  assert(!step(restored,'west',pending.actions[0].cell).ok);
  restored.toggleCavernLayer();
  assert.equal(restored.activeLayer,'cavern');
  assert.deepEqual(cavernTrial(restored,'west').state,pending.state);
  for(const n of solve(restored,'west')) press(restored,'west',n);
  press(restored,'west',12);
  restored.toggleCavernLayer();
  Entities.updateLootDrops(restored,1.5);
  assert.equal(restored.lootDrops.length,3);
  restored.toggleCavernLayer();
  const ext2=serializeExtensions(restored);
  const original=restored.worlds.cavern;
  restored.worlds.cavern=World.createCavernWorld(6020);
  assert.equal(cavernTrial(restored,'west').state.cycle,0);
  restored.worlds.cavern=original;
  assert.equal(cavernTrial(restored,'west').wait,3);
  const again=game(2026);
  hydrateExtensions(again,ext2);
  assert.equal(cavernTrial(again,'west').wait,3);
  assert(!Entities.lootTombChest(again,cavernTrial(again,'west').tile));
  const legacy=game(2026);
  cavernTrial(legacy,'west').tile.building=null;
  cavernTrial(legacy,'vault').tile.building=null;
  hydrateExtensions(legacy,null);
  assert.equal(cavernTrial(legacy,'west').state.cycle,1);
  assert.equal(cavernTrial(legacy,'vault').state.cycle,1);
  assert.equal(cavernTrial(legacy,'east').state.cycle,0);
  assert(Object.keys(cavernTrial(legacy,'west').goods).every(k=>ITEMS[k].cat!=='scroll'));
  assert.deepEqual(legacy.lootDrops,[]);
  const corrupted=structuredClone(ext2);
  corrupted.cavern_trials.data.spring.trail=[1,1,22,19];
  corrupted.cavern_trials.data.kiln.mark=9;
  hydrateExtensions(again,corrupted);
  assert.deepEqual(cavernTrial(again,'spring').state.trail,[]);
  assert.equal(cavernTrial(again,'kiln').state.mark,0);
}
console.log('[PASS] undo, reset, mid-puzzle saves, old removed chests, corrupt fields, world swaps and cross-layer pickup isolation');

function team() {
  const host=game(),guest=game();
  const channel=getSyncChannel('cavern_trials');
  for(const g of [host,guest]) {
    g.isHost=g===host;
    g.sent=[];
    g.multiplayer={connected:true,isHost:g.isHost,playerId:g.isHost?'lead':'wing',hostId:'lead',
      remotePlayersById:{},remotePlayers:[],
      sendAuthorityAction(kind,payload){ g.sent.push({kind,payload:structuredClone(payload),playerId:this.playerId}); return true; }};
    Net.initNetAuthority(g);
  }
  const actor=host.multiplayer.remotePlayersById.wing={hp:100,layer:'cavern'};
  const sync=()=>channel.hydrateGuest(guest,structuredClone(channel.serializeHost(host)));
  const peer=(id,n)=>{
    const trial=cavernTrial(guest,id);
    stand(guest,trial,n);
    actor.x=guest.player.x;actor.y=guest.player.y;
    const pressed=nearbyTrial(guest);
    assert.equal(pressed.cell,n);
    const res=dispatchNetCommand(guest,'cavern:operate',{id,cell:n,rev:pressed.rev},{bypassRateLimit:true});
    assert(res.ok,JSON.stringify(res));
    return guest.sent.findLast(m=>m.kind==='coop_rpc_req');
  };
  const roundtrip=(req,ok=true)=>{
    const res=Net.handleIncomingRpcReq(host,req);
    assert.equal(res.ok,ok,JSON.stringify(res));
    const ack=host.sent.findLast(m=>m.kind==='coop_rpc_ack');
    const applied=Net.handleIncomingRpcAck(guest,ack);
    assert.equal(applied.ok,ok,JSON.stringify(applied));
    assert.equal(Net.handleIncomingRpcAck(guest,ack).reason,'unknown_or_duplicate_ack');
    assert.equal(Net.handleIncomingRpcReq(host,req).reason,'duplicate_req');
    return res;
  };
  return {host,guest,actor,peer,roundtrip,sync};
}

{
  const {host,guest,actor,peer,roundtrip,sync}=team();
  const id='west',cmd=getNetCommand('cavern:operate');
  sync();
  const first=solve(host,id)[0];
  const onGuest=cmd.executeHost(guest,{id,cell:first,rev:0},{});
  assert.equal(onGuest.reason,'host_only');
  assert(!dispatchNetCommand(host,'cavern:operate',{id:'__proto__',cell:1,rev:0}).ok);
  const req=peer(id,first);
  actor.layer='surface';
  roundtrip(req,false);
  actor.layer='cavern';
  const stale=peer(id,first);
  press(host,id,first);
  roundtrip(stale,false);
  sync();
  const next=solve(host,id);
  roundtrip(peer(id,next.shift()));
  for (const n of next) press(host,id,n);
  host.activeLayer='surface';
  sync();
  const v=cavernTrial(guest,id);
  assert(v.solved);
  const oldInv={...guest.inv};
  const claim=peer(id,12);
  roundtrip(claim);
  assert.deepEqual(guest.inv,oldInv);
  assert.equal(cavernTrial(guest,id).state.cycle,1);
  assert.equal(host.activeLayer,'surface');
  assert.equal(host.lootDrops.length+guest.lootDrops.length,0);
  const spawns=host.sent.filter(e=>e.kind==='coop_drop_spawn');
  assert(spawns.every(d=>d.payload.layer==='cavern' && d.payload.meta.combat));
  assert.deepEqual(Object.fromEntries(spawns.map(d=>[d.payload.itemId,d.payload.qty])),v.goods);
  assert.equal(host.stats.ruinsLooted,1);
  assert(!guest.stats.ruinsLooted);
  const channel=getSyncChannel('cavern_trials');
  const copy=channel.serializeHost(host);
  assert(JSON.stringify(copy).length<1024);
  const forged=structuredClone(copy);
  forged.seed++;
  forged.rooms[id].rev+=10;
  forged.rooms[id].cycle=8;
  channel.hydrateGuest(guest,forged);
  assert.equal(cavernTrial(guest,id).state.cycle,1);
}
{
  const {host,guest,actor,peer,roundtrip,sync}=team();
  const id='east';
  for (const n of solve(host,id,true)) press(host,id,n);
  press(host,id,12);
  host.day+=3;
  guest.day=host.day;
  for (const n of solve(host,id,false)) press(host,id,n);
  const v=cavernTrial(host,id),base={...host.inv},old={...guest.inv};
  ensureCoreOverhaulState(guest).pocket={...v.cost};
  host.activeLayer='surface';
  sync();
  const one=peer(id,12);
  assert(one.payload.args._escrowSummary.length>0);
  assert.equal(guest.inv.copper_ore,old.copper_ore-3);
  actor.downed=true;
  roundtrip(one,false);
  assert.deepEqual(guest.inv,old);
  assert.equal(guest.coreOverhaul.pocket.copper_ore,3);
  actor.downed=false;
  const spoof=peer(id,12);
  spoof.payload.args._escrowSummary=[];
  roundtrip(spoof,false);
  assert.deepEqual(guest.inv,old);
  const real=peer(id,12);
  roundtrip(real);
  assert.deepEqual(host.inv,base);
  assert.equal(guest.inv.copper_ore,old.copper_ore-3);
  assert.equal(guest.inv.cyberwheat,old.cyberwheat-1);
  assert.equal(cavernTrial(guest,id).state.cycle,2);
  assert(host.sent.some(d=>d.kind==='coop_drop_spawn'&&d.payload.itemId==='alloy_plate'));
}
{
  const {host,guest,peer,roundtrip,sync}=team();
  host.bossesDefeated={boss_crystal_dragon:true};
  host.activeLayer='surface';
  sync();
  assert(cavernTrial(guest,'vault').solved);
  roundtrip(peer('vault',12));
  assert.equal(guest.player.daoPoints,1);
  assert.equal(host.player.daoPoints,undefined);
  assert.equal(cavernTrial(guest,'vault').state.cycle,1);
}
console.log('[PASS] cross-layer host adjudication, guest escrow, denial refunds, double-open race and one-time dao grant');
{
  const g=game(),ops=[];
  const ctx=new Proxy({},{get:(obj,key)=>obj[key]||((...args)=>ops.push([key,...args]))});
  const art=new Proxy({},{get:(_,key)=>({key,_emissiveCanvas:{}})});
  const lights=[];
  let time=1;
  const render=()=>drawCavernTrials(ctx,g,{props:art,items:art},time+=.05,{_enqueueEmissive:noop},lights);
  render();
  for (const id of CHAMBER_IDS) {
    stand(g,cavernTrial(g,id));
    render();
    if(id!=='vault') for(const n of solve(g,id).slice(0,2)) {press(g,id,n);render();render();}
  }
  for(const key of ['guardian','lotus','lamp','dragon','kiln','mirror','reverse','choice']) {
    assert(ops.some(([op,img])=>op==='drawImage'&&img.key==='crypt_'+key),key);
  }
  assert(ops.some(a=>a[0]==='arc'));
  assert(lights.length>0);
  assert.equal(ops.filter(a=>a[0]==='save').length,ops.filter(a=>a[0]==='restore').length);
  assert(ops.every(a=>a.slice(1).every(x=>typeof x!=='number'||Number.isFinite(x))));
}
console.log('[PASS] shaft bearings, visible stations, directional clues and balanced paint state');
