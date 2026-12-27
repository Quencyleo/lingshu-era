import assert from 'node:assert/strict';
import { ITEMS } from '../js/config.js';
import * as World from '../js/world.js';
import * as Factory from '../js/factory.js';
import * as Gear from '../js/coreOverhaul.js';
import * as Depth from '../js/worldDepthAndAi.js';
import * as Net from '../js/netAuthority.js';
import * as Registry from '../js/coreRegistry.js';
import * as Save from '../js/saveMigrator.js';
import * as Landmarks from '../js/landmarks.js';
import { SITE_IDS, INSTRUMENTS, newRound, search, turn, readBoard, validRound } from '../js/wonderPuzzles.js';
import { WORKS, workAt, PADS, runWorkshop, operateWorkshop, runningWorks } from '../js/wonderWorkshop.js';
import { workPanel, drawFoundation, drawStations, readout, drawRailway, trackRun, layoutBoard } from '../js/wonderScene.js';
import { registerWonderArt } from '../js/wonderArt.js';
import { installHeadlessCanvasShim } from '../tools/pixel_workbench.mjs';

const mark=(g,id)=>g.worlds.surface.landmarks.find(l=>l.id===id);
function game(seed=2026) {
  const surface=World.createSurfaceWorld(seed,{wildernessStart:true});
  const g={
    activeLayer:'surface',worlds:{surface},day:4,year:1,elapsed:1,simElapsed:1,era:0,
    player:{x:0,y:0,weapon:'wood_sword',hp:25,maxHp:120,sanity:50,qi:1,maxQi:100,realm:0},
    stats:{},inv:{},disciples:[],beasts:[],power:{},lootDrops:[],effects:[],enemies:{surface:[]},
    unlockedTechs:[],weather:{id:'clear'},timeOfDay:10,
    getCurrentWorld(){return this.worlds.surface;},
    addItem(id,n){this.inv[id]=(this.inv[id]||0)+n;},
    hasTech(){return true;},hasPolicy(){return false;},isUnlocked(){return true;},
    addLog(){},toast(){},spawnParticles(){},spawnFloat(){},syncBackpack(){},
  };
  Depth.ensureWorldDepthState(g);
  Gear.ensureCoreOverhaulState(g);
  return g;
}

function here(g,id,i=null) {
  const lm=mark(g,id);
  const [dx,dy]=PADS[i]||[0,0];
  g.player.x=lm.x+dx;
  g.player.y=lm.y+dy;
  return lm;
}
function carry(g,items) {
  for (const [id,n] of Object.entries(items)) {
    assert(ITEMS[id],id);
    assert.equal(Gear.receiveToPocket(g,id,n).acceptedQty,n,'carry '+id);
  }
}
function work(g,id,op,i=0) {
  return runWorkshop(g,id,op,i);
}
function press(g,id,op,i=0) {
  const r=work(g,id,op,i);
  assert(r.ok,[id,op,i,r.reason].join(' '));
  return r;
}
function solve(g,id) {
  const board=workAt(g,id).board;
  assert(board);
  const route=search(id,board);
  assert(route?.length>0);
  for (const i of route) {
    const lm=here(g,id,i);
    assert(Landmarks.getLandmarkPromptLabel(lm,g).includes(INSTRUMENTS[id].tools[i]));
    press(g,id,'touch',i);
  }
  assert.equal(workAt(g,id).board,null);
}

{
  const g=game(), id='jade_pavilion';
  const lm=here(g,id);
  lm.discovered=true;
  g.day=376;
  const row={grade:2};
  g.worlds.surface.wonderWorks={[id]:row};
  assert.equal(workAt(g,id).stock,0);
  assert.doesNotThrow(()=>runningWorks(g));
  assert.doesNotMatch(Landmarks.getLandmarkPromptLabel(lm,g),/NaN|undefined/);
  assert.equal(work(g,id,'use').reason,'empty');
  row.stock='1';
  row.mode=8;
  assert.equal(workAt(g,id).stock,1);
  assert.equal(workAt(g,id).mode,0);
  assert.doesNotThrow(()=>runningWorks(g));
  row.day=375;
  assert.equal(workAt(g,id).stock,2);
}

let rounds=0;
for (const id of SITE_IDS) {
  assert(WORKS[id]);
  for (const item of [...WORKS[id].build,...WORKS[id].lines.flatMap(l=>[l.items,l.cost])]) {
    for (const [k,v] of Object.entries(item)) assert(ITEMS[k] && Number.isSafeInteger(v) && v>0,k);
  }
  for (const rank of [1,2,3]) for (let k=0;k<24;k++) {
    const q=newRound(id,rank,k), route=search(id,q);
    assert(route && route.length>=2 && route.length<=11,id+' '+rank+' '+route);
    for (const i of route) {
      assert.deepEqual(validRound(id,q),q);
      const display=readBoard(id,q);
      assert(display.line && display.gauges.every(n=>n>=0 && n<=1));
      const next=turn(id,q,i);
      assert(next.changed);
      q.values=next.values;
      q.moves++;
      assert.equal(next.done,q.moves===route.length);
    }
    rounds++;
  }
}
console.log('[PASS] '+rounds+' reachable puzzles with verified cues, move bounds and resumable states');

let maps=0;
for (const mapStrategy of [null,'jade_delta','jade_coast','volcanic_caldera','red_mesa','mountain_fortress',
  'frozen_tundra','emerald_swamp','cursed_badlands']) {
  for (const seed of [2026,276,71]) {
    const w=World.createSurfaceWorld(seed,{humbleStart:true,mapStrategy,hilliness:'mountainous'});
    assert.equal(w.landmarks.length,7);
    const visited=new Set([w.spawnX+','+w.spawnY]), q=[[w.spawnX,w.spawnY]];
    for (const [x,y] of q) for (const [i,j] of [[x+1,y],[x-1,y],[x,y+1],[x,y-1]]) {
      if (i<0||j<0||i>=w.width||j>=w.height || visited.has(i+','+j) || World.isTileSolid(w,i,j)) continue;
      visited.add(i+','+j); q.push([i,j]);
    }
    for (const lm of w.landmarks) for (const [dx,dy] of [[0,0],[-1,1],[0,1],[1,1]]) {
      assert(visited.has((lm.tx+dx)+','+(lm.ty+dy)),[mapStrategy,seed,lm.id,dx,dy].join(' '));
    }
    assert.equal(Landmarks.getLandmarkExplorationGuide({worlds:{surface:w}}).total,7);
    maps++;
  }
}
console.log('[PASS] Walkable approach and three reachable consoles per site on '+maps+' varied surface maps');

{
  const g=game();
  for (const id of SITE_IDS) {
    const lm=here(g,id);
    assert(press(g,id,'visit').first);
    assert(!press(g,id,'visit').first);
    let chosen;
    const panel=workPanel(g,lm,(op,i,seq)=>{ chosen={op,i,seq}; });
    assert(panel.text.includes('按 F'));
    panel.choices[0].onClick();
    assert.deepEqual(chosen,{op:'build',i:0,seq:0});
    press(g,id,'build');
    const st=workAt(g,id);
    assert.equal(work(g,id,'touch',0).reason,'pad');
    press(g,id,'reset');
    assert.deepEqual(st.board,workAt(g,id).board);
    solve(g,id);
    assert.equal(workAt(g,id).stock,1);
    assert.equal(work(g,id,'build').reason,'tier');
    const seq=workAt(g,id).seq;
    press(g,id,'use');
    assert.equal(workAt(g,id).stock,0);
    assert.equal(work(g,id,'use').reason,'empty');
    assert.equal(operateWorkshop(g,{op:'use',id,index:0,seq}).reason,'changed');
    assert.equal(workAt(g,id).total,1);
  }
  assert.equal(g.inv.credits,300);
  assert.equal(g.stats.landmarksDiscovered,7);
  assert.equal(g.player.daoPoints,1);
  assert.equal(g.player.swordComprehension,1);
  assert.equal(g.player.hp,85);
  assert.equal(g.inv.seed_peach,1);
  assert.equal(g.inv.chip,1);
  assert.equal(g.inv.icelotus,1);
  assert.equal(runningWorks(g).power,12);
  assert.equal(Depth.getWonderPassiveModifiers(g).smeltForgeSpeedMult,1.12);
  g.day+=30;
  assert(SITE_IDS.every(id=>workAt(g,id).stock===1));
  press(g,'abyss_stele','use');
  assert.equal(workAt(g,'abyss_stele').stock,0,'no accrual beyond cap');
}
console.log('[PASS] All seven visits, first completion, menu controls, daily production and single settlement');

for (const id of SITE_IDS) {
  const g=game(),lm=here(g,id);
  const sw=g.worlds.surface;
  const field=World.getTile(sw,sw.spawnX+2,sw.spawnY+2);
  Object.assign(field,{tilled:true,watered:false,crop:{id:'rice',growth:1,maxGrowth:28,dryStress:5}});
  World.syncCropIndexForTile(sw,field);
  press(g,id,'visit'); press(g,id,'build'); solve(g,id);
  const b=WORKS[id].lines[1];
  if (Object.keys(b.cost).length) {
    assert.equal(work(g,id,'use',1).reason,'supplies');
    assert.equal(workAt(g,id).stock,1);
  }
  carry(g,b.cost);
  if (id==='frost_monolith') {
    g.weather={id:'blood'};
    assert.equal(work(g,id,'use',1).reason,'blood');
    assert.equal(g.inv.spirit_stone,2);
    g.weather={id:'clear'};
  }
  press(g,id,'use',1);
  for (const [k,n] of Object.entries(b.cost)) {
    assert.equal(g.inv[k]||0,0,id+' consumed '+n+' '+k);
    assert.equal(g.coreOverhaul.pocket[k]||0,0);
  }
  for (const [k,n] of Object.entries(b.items)) {
    assert.equal(g.inv[k],n);
    assert.equal(g.coreOverhaul.pocket[k],n);
  }
  assert.equal(workAt(g,id).mode,1);
  if (b.benefit.irrigate) assert(field.watered && field.crop.dryStress===0);
  if (b.benefit.rain) assert.equal(g.weather.id,'rain');
  if (b.benefit.temper) assert.equal(g.equipAffixes.wood_sword.bonusMult,1.22);
  const lines=workPanel(g,lm,()=>{});
  assert(lines.text.includes(b.perk));
  assert(lines.choices.slice(0,2).every(c=>c.disabled));
  for (const tier of [1,2]) {
    g.worldDepth.tiers[id]=tier;
    const cost=workAt(g,id).buildCost;
    carry(g,cost);
    const start=workAt(g,id).seq;
    press(g,id,'build');
    assert(!operateWorkshop(g,{id,op:'build',seq:start}).ok);
    solve(g,id);
    assert.equal(workAt(g,id).grade,tier+1);
  }
  g.day+=7;
  assert.equal(workAt(g,id).stock,3);
  assert.equal(workAt(g,id).canBoost,false);
  if (b.benefit.temper) {
    carry(g,b.cost);
    press(g,id,'use',1);
    assert.equal(g.equipAffixes.wood_sword.bonusMult,1.65);
  }
  while (workAt(g,id).stock) press(g,id,'use');
  assert.equal(workAt(g,id).mode,0);
  assert(workAt(g,id).canBoost);
  press(g,id,'boost'); solve(g,id);
  assert.equal(workAt(g,id).stock,1);
  press(g,id,'use');
  assert(!work(g,id,'boost').ok);
  g.day++;
  assert.equal(workAt(g,id).stock,1);
}
console.log('[PASS] 14 operating lines, tiered construction, actual charges, full buffers and daily boost limits');

{
  const id='rail_overpass',g=game(276),lm=here(g,id);
  press(g,id,'visit');
  press(g,id,'build');
  const i=search(id,workAt(g,id).board)[0];
  here(g,id,i); press(g,id,'touch',i);
  const snapshot=JSON.parse(JSON.stringify(Save.serializeExtensions(g)));
  assert(snapshot.wonder_workshop);
  const worldSave=JSON.parse(JSON.stringify(World.serializeWorld(g.worlds.surface)));
  const loaded=game(276);
  loaded.worlds.surface=World.hydrateWorld(worldSave);
  Save.hydrateExtensions(loaded,snapshot);
  assert.deepEqual(workAt(loaded,id),workAt(g,id));
  solve(loaded,id);
  assert.equal(workAt(loaded,id).grade,1);
  assert.equal(workAt(g,id).grade,0);
  const again=game(276);
  const legacy=here(again,id);
  legacy.discovered=true;
  legacy.npcRecruited=true;
  legacy.lastBlessKey='1-4';
  const base=again.worlds.surface;
  const cell=World.getTile(base,legacy.tx-1,legacy.ty+1);
  const house=cell.building={id:'stone_wall',hp:222,playerBuilt:true};
  Landmarks.generateWorldLandmarks(base);
  assert.equal(cell.building,house);
  Save.hydrateExtensions(again,{});
  assert.equal(workAt(again,id).grade,0);
  assert.equal(legacy.npcRecruited,true);
  press(again,id,'build');
  const ops=workPanel(again,legacy,()=>{}).choices;
  assert(ops.some(c=>c.label.includes('备用绞盘')));
  solve(again,id);
  assert.equal(workAt(again,id).stock,0,'legacy daily reward is never duplicated');
  assert(!press(again,id,'visit').first);
  assert(!again.inv.science);
  again.day++;
  assert.equal(workAt(again,id).stock,1);
}
console.log('[PASS] Mid-puzzle save and world round trip, legacy blessings, old player structures and backup winch');

{
  const g=game(), id='volcano_forge';
  here(g,id);
  press(g,id,'visit'); press(g,id,'build'); solve(g,id);
  const size=Gear.getPouchDef(g);
  carry(g,{stone:size.maxUnits-4});
  const snapshot=structuredClone(g.inv);
  assert.equal(work(g,id,'use').reason,'pack','whole batch must fit, including last type');
  assert.deepEqual(g.inv,snapshot);
  assert.equal(workAt(g,id).stock,1);
  g.inv.spirit_stone=20;
  g.inv.coal=20;
  Gear.reconcilePocketAndStorage(g);
  assert.equal(work(g,id,'use',1).reason,'supplies','remote stock is not physical field cost');
  assert.equal(g.inv.spirit_stone,20);
  assert.equal(workAt(g,id).mode,0);
  assert.equal(workAt(g,id).stock,1);
}
console.log('[PASS] Insufficient room/remote storage never partially charge or auto-deposit');

{
  const messages=[];
  const peer=name=>{
    const g=game();
    g.isHost=name==='host';
    g._coopSaveIsolated=!g.isHost;
    g.multiplayer={connected:true,isHost:g.isHost,hostId:'host',playerId:name,
      remotePlayersById:{},remotePlayers:[],
      sendAuthorityAction(kind,payload){
        messages.push({kind,payload:structuredClone(payload),playerId:name});
        return true;
      }};
    Net.initNetAuthority(g);
    return g;
  };
  const host=peer('host'),guest=peer('guest'),id='rail_overpass';
  const sync=()=>{
    const ch=Registry.getSyncChannel('wonder_workshop');
    ch.hydrateGuest(guest,structuredClone(ch.serializeHost(host)));
  };
  const locate=(i=null,layer='surface')=>{
    here(guest,id,i);
    host.multiplayer.remotePlayersById.guest={x:guest.player.x,y:guest.player.y,hp:100,layer};
  };
  const relay=()=>{
    let ack;
    while(messages.length) {
      const msg=messages.shift();
      if (msg.kind==='coop_rpc_req') {
        Net.handleIncomingRpcReq(host,msg);
        assert(Net.handleIncomingRpcReq(host,msg).duplicate);
      } else if (msg.kind==='coop_rpc_ack') {
        ack=Net.handleIncomingRpcAck(guest,msg);
        assert.equal(Net.handleIncomingRpcAck(guest,msg).ok,false);
      } else if (msg.kind==='coop_state_sync') Net.handleIncomingStateSync(guest,msg);
    }
    assert(ack);
    return ack;
  };
  let clock=Date.now();
  const now=Date.now;
  Date.now=()=>clock;
  try {
    const request=(op,i)=>{
      clock+=250;
      const r=work(guest,id,op,i);
      assert(r.pending,op+' '+r.reason);
    };
    const original=structuredClone(host.inv);
    locate(null,'cavern');
    request('visit');assert(!relay().ok);
    locate(); request('visit');assert(relay().first);
    assert.equal(guest.inv.science,12);
    assert(mark(host,id).discovered);
    request('build');assert(relay().ok);
    const board=workAt(guest,id).board;
    const route=search(id,board);
    assert(route.length>=2);
    locate(route[0]);
    host.multiplayer.remotePlayersById.guest.x+=140;
    request('touch',route[0]);
    assert(!relay().ok);
    assert.equal(workAt(host,id).board.moves,0);
    locate(route[0]);
    clock+=250;
    assert(Landmarks.interactLandmark(guest,mark(guest,id)));
    assert(relay().ok);
    assert.equal(workAt(host,id).board.moves,1);
    for (const i of route.slice(1)) {
      here(host,id,i);
      press(host,id,'touch',i);
    }
    sync();
    assert.equal(workAt(guest,id).grade,1);
    const supplies=WORKS[id].lines[1].cost;
    carry(guest,supplies);
    const forged={id,op:'use',seq:workAt(guest,id).seq,index:1};
    const actor={isRemoteGuest:true,actorId:'guest'};
    assert.equal(operateWorkshop(guest,forged,actor).reason,'host_only');
    assert.equal(operateWorkshop(host,forged,actor).reason,'supplies');
    request('use',1);
    assert.equal(guest.inv.scrap||0,0);
    host.multiplayer.remotePlayersById.guest.downed=true;
    assert(!relay().ok);
    for (const [k,n] of Object.entries(supplies)) {
      assert.equal(guest.inv[k],n);assert.equal(guest.coreOverhaul.pocket[k],n);
    }
    locate();request('use',1);
    assert(relay().ok);
    assert.deepEqual(host.inv,original);
    assert.equal(guest.inv.steel_bearing,2);
    assert.equal(guest.coreOverhaul.pocket.steel_bearing,2);
    assert.equal(guest.inv.circuit_board,1);
    assert.equal(guest.inv.scrap||0,0);
    assert.equal(guest.coreOverhaul.pocket.scrap||0,0);
    assert.equal(runningWorks(host).machine,0.08);
    assert.equal(runningWorks(guest).machine,0.08);
    guest.day=++host.day;
    carry(guest,supplies);
    request('use',1);
    press(host,id,'use',0);
    assert.equal(relay().reason,'changed');
    assert.equal(guest.inv.scrap,supplies.scrap);
    assert.equal(guest.coreOverhaul.pocket.scrap,supplies.scrap);
    assert.equal(host.inv.chip,1);
    assert.equal(guest.inv.circuit_board,1);
    sync();
    assert.equal(workAt(guest,id).stock,0);
    assert.equal(workAt(host,id).total,2);
    assert(guest._coopSaveIsolated);
  } finally { Date.now=now; }
}
console.log('[PASS] Shared board over RPC, actor reach, genuine payment, refund, duplicate and simultaneous settlement');

{
  const g=game();
  const w=g.worlds.surface;
  function place(x,y,id) {
    const tile=World.getTile(w,w.spawnX+x,w.spawnY+y);
    tile.building=id?{id,dir:0,hp:100,maxHp:100,playerBuilt:true}:null;
    World.syncBuildingIndexForTile(w,tile);
    return tile.building;
  }
  const furnace=place(1,0,'furnace');
  place(-3,-3,'spirit_reactor');
  g.inv.iron_ore=90;
  const base=Factory.updatePowerGrid(g).gen;
  g.worldDepth.tiers.rail_overpass=1;
  g.worldDepth.tiers.volcano_forge=1;
  Depth.updateWonderSanctuaries(g,0);
  const gen=Factory.updatePowerGrid(g).gen;
  assert.equal(gen,base+25+45);
  for(let i=0;i<4;i++) {
    Depth.updateWonderSanctuaries(g,0.1);
    assert.equal(Factory.updatePowerGrid(g).gen,gen);
  }
  for(const id of ['volcano_forge','rail_overpass']) {
    here(g,id); press(g,id,'visit'); press(g,id,'build'); solve(g,id);
  }
  assert.equal(Factory.updatePowerGrid(g).gen,gen+12);
  carry(g,WORKS.rail_overpass.lines[1].cost);
  press(g,'rail_overpass','use',1);
  assert.equal(Factory.updatePowerGrid(g).gen,gen);
  Factory.updateFactory(g,1.21);
  assert(furnace.production.activeJob);
  const before=furnace.production.activeJob.work;
  Factory.updateFactory(g,0.10);
  const delta=furnace.production.activeJob.work-before;
  assert(Math.abs(delta-0.1*1.20*1.32)<1e-6,'expected rail +12% +8% and forge +20% +12% once, got '+delta);
  place(-3,-3,null);
  for(let i=0;i<50;i++) place(6+i%7,5+Math.floor(i/7),'assembler');
  const stopped=furnace.production.activeJob.work;
  Factory.updateFactory(g,0.1);
  assert(!Factory.canIndustrialRun(g));
  assert.equal(furnace.production.activeJob.work,stopped);
}
console.log('[PASS] Grid arithmetic, single clean-power input, mode replacement, actual furnace throughput and outage');

{
  const g=game();
  const talk=(target,id)=>Registry.dispatchNetCommand(target,'wonder:resident',{id});
  const train=here(g,'rail_overpass');
  assert(!talk(g,train.id).ok,'discovery required');
  press(g,train.id,'visit');
  assert(!talk(g,train.id).ok,'chapter required');
  g.tutorialStep=2;
  assert(talk(g,train.id).ok);
  assert(!talk(g,train.id).ok);
  assert.equal(g.disciples.filter(d=>d.uniqueNpc==='lin_shuang').length,1);
  const tomb=here(g,'sword_tomb');
  press(g,tomb.id,'visit');
  assert(talk(g,tomb.id).ok);
  assert.equal(g.enemies.surface.length,1);
  assert.equal(g.enemies.surface[0].netId,tomb.lastChallenge);
  assert(!talk(g,tomb.id).ok);
  g.enemies.surface[0].hp=0;
  assert(!talk(g,tomb.id).ok);
  const loaded=game();
  loaded.worlds.surface=World.hydrateWorld(JSON.parse(JSON.stringify(World.serializeWorld(g.worlds.surface))));
  here(loaded,tomb.id);
  assert(!talk(loaded,tomb.id).ok,'loading cannot replay the same challenge');
  const ch=Registry.getSyncChannel('wonder_workshop');
  const promoted=game();
  here(promoted,train.id);
  press(promoted,train.id,'visit');
  press(promoted,train.id,'build');
  assert(workAt(promoted,train.id).board);
  ch.hydrateGuest(promoted,JSON.parse(JSON.stringify(ch.serializeHost(g))));
  assert(!workAt(promoted,train.id).board,'guest solo board cleared by room on join');
  assert(mark(promoted,train.id).npcRecruited);
  here(promoted,tomb.id);
  assert(!talk(promoted,tomb.id).ok,'new host cannot replay a completed trial');
  promoted.day++;
  assert(talk(promoted,tomb.id).ok);
}
console.log('[PASS] One resident hire, one trial a day, no replay on load, room join or host transition');

{
  installHeadlessCanvasShim();
  const bank={};
  registerWonderArt(bank);
  const props=bank.props;
  for (const [id,s] of Object.entries(props)) {
    assert.equal(s.drawW*2,s.width,id);
    assert.equal(s.drawH*2,s.height,id);
    assert(!s._emissiveCanvas,id);
  }
  const images=[],labels=[];
  const ctx={
    drawImage(sprite,x,y,w,h) {
      assert([x,y,w,h].every(Number.isFinite));
      images.push({sprite,x,y,w,h});
    },
    strokeText(){},fillText(label,x,y){labels.push({label,x,y});},
  };
  const g=game();
  g.sprites=bank;
  for (const id of SITE_IDS) {
    const lm=here(g,id);
    press(g,id,'visit');
    press(g,id,'build');
    const q=workAt(g,id).board;
    assert.equal(layoutBoard(id,q).marks.length,3);
    for (let i=0;i<3;i++) for (const zoom of [0.55,1,1.8]) {
      here(g,id,i);
      const view={W:1024,H:600,cam:g.player,zoom};
      images.length=labels.length=0;
      drawFoundation(ctx,g,lm);
      drawStations(ctx,g,lm,g.elapsed);
      assert.equal(images.length,5,'platform, three stations, active station arrow');
      assert.equal(images.filter(x=>x.sprite===props.wonder_pointer).length,1);
      images.length=0;
      readout(ctx,g,lm,{},view);
      assert.equal(images.length,4);
      const [sidebar,...dials]=images;
      assert.equal(sidebar.sprite,props.wonder_ledger);
      assert(sidebar.x>750 && sidebar.y>=100 && sidebar.x+sidebar.w<=view.W && sidebar.y+sidebar.h<view.H-100);
      assert.equal(dials[i].sprite,props.wonder_dial_focus);
      assert(dials.every(d=>d.x>238 && d.x+d.w<sidebar.x && d.y>92 && d.y+d.h<515));
      assert(dials[0].x+dials[0].w<=dials[1].x && dials[1].x+dials[1].w<=dials[2].x);
      assert(labels.every(l=>l.x>240 && l.x<view.W && l.y>90 && l.y<view.H-100));
    }
    if (id==='rail_overpass') {
      const expected=['ore','grain','herb','riders'];
      const verify=()=>{
        images.length=0;
        drawRailway(ctx,g,lm,g.elapsed);
        assert.deepEqual(images.slice(-5,-1).map(pic=>pic.sprite),
          workAt(g,id).board.values.map(n=>props['wonder_car_'+expected[n]]));
      };
      verify();
      const index=search(id,q)[0];
      here(g,id,index);
      press(g,id,'touch',index);
      verify();
    }
    solve(g,id);
    images.length=0;
    readout(ctx,g,lm,{}, {W:1024,H:600,cam:g.player,zoom:1});
    assert.equal(images.filter(p=>p.sprite===props.wonder_pip_focus).length,1);
  }
  for (const {id} of Landmarks.LANDMARK_DEFS) {
    const before=Landmarks.getLandmarkSprite(id),after=Landmarks.getLandmarkSprite(id,true);
    assert.notEqual(before.canvas,after.canvas);
    assert.equal(after.w*2,after.canvas.drawW);
    assert.equal(after.h*2,after.canvas.drawH);
    assert.equal(before.canvas.width,after.canvas.width);
    assert.equal(before.canvas.height,after.canvas.height);
    assert.equal(Landmarks.getLandmarkSprite(id,true).canvas,after.canvas);
    const rgba=img=>img.getContext('2d').getImageData(0,0,img.width,img.height).data;
    assert(!Buffer.from(rgba(before.canvas)).equals(Buffer.from(rgba(after.canvas))),id+' repair');
    assert(after.canvas.width>=256,id+' native pixels');
  }
  const fires=Array.from({length:8},(_,i)=>props['court_fx_forge_'+i]);
  const fingerprint=a=>Buffer.from(a.getContext('2d').getImageData(0,0,a.width,a.height).data).toString('base64');
  assert.equal(new Set(fires.map(fingerprint)).size,8);
  assert.equal(Landmarks.getLandmarkSprite('absent'),null);
  const rail=here(g,'rail_overpass'),sw=g.worlds.surface;
  assert(trackRun(sw,rail,1)>=2,'eastbound road');
  const t=World.getTile(sw,rail.tx+4,rail.ty);
  const house=t.building={id:'house',playerBuilt:true};
  assert.equal(trackRun(sw,rail,1),1,'never overlap new construction');
  const pos=n=>{
    images.length=0;
    drawRailway(ctx,g,rail,n);
    assert.equal(images.at(-1).sprite,props.wonder_car_head);
    return images.at(-1).x;
  };
  assert(pos(8)>pos(0),'restored train traverses rebuilt tracks');
  assert.equal(t.building,house);
}
console.log('[PASS] All seven station readouts, 1024x600 at three zoom levels, road safety and rolling stock');
