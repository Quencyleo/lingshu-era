import assert from 'node:assert/strict';
import { LingShuGame } from '../js/game.js';
import { INITIAL_SETTLEMENTS, ITEMS, TILE_SIZE } from '../js/config.js';
import * as Campaign from '../js/siegeCampaign.js';
import * as Watch from '../js/cityWatch.js';
import * as Industry from '../js/cityIndustry.js';
import * as Town from '../js/cityStewardship.js';
import * as Scene from '../js/cityScene.js';
import * as Entities from '../js/entities.js';
import * as Net from '../js/netAuthority.js';
import { getSyncChannel, getNetCommand } from '../js/coreRegistry.js';
import { ensureCoreOverhaulState, reconcilePocketAndStorage } from '../js/coreOverhaul.js';
import { serializeExtensions, hydrateExtensions } from '../js/saveMigrator.js';
import { isTileBlocked } from '../js/world.js';
import { registerSiegeArt } from '../js/siegeArt.js';
import { installHeadlessCanvasShim } from '../tools/pixel_workbench.mjs';

const noop=()=>{};
const {SoftCanvas}=installHeadlessCanvasShim();
const bank={props:{},items:{}};
registerSiegeArt(bank);
const ctx=new SoftCanvas(44*TILE_SIZE,30*TILE_SIZE).getContext('2d');
const move=(p,{x,y})=>Object.assign(p,{x:(x+.5)*TILE_SIZE,y:(y+.5)*TILE_SIZE});
const select=(g,id)=>g.settlements.find(st=>st.id===id);
function fixture(id,host=true) {
  const g=Object.create(LingShuGame.prototype);
  Object.assign(g,{running:true,activeLayer:'surface',controlMode:'rpg',day:11,era:2,timeOfDay:10,stats:{},inv:{},
    lootDrops:[],squadOrder:'hold',camera:{},player:{x:144,y:144,hp:420,maxHp:420,realm:1},
    enemies:{surface:[],siege:[]},beasts:[],disciples:[],unlockedTechs:[],activePolicies:[],
    particles:[],projectiles:[],telegraphs:[],worlds:{surface:{spawnX:4,spawnY:4}},
    settlements:structuredClone(INITIAL_SETTLEMENTS),audio:{play:noop},sprites:bank,
    addItem(key,n){this.inv[key]=(this.inv[key]||0)+n;},
    _cancelTransientActions:noop,clearBuildSelection:noop,_syncSquadOrderUi:noop,
    setSquadOrder:noop,_prepareSiegeArmy:()=>[],spawnParticles:noop,spawnFloat:noop,
    addScreenShake:noop,syncBackpack:noop,addLog:noop,toast:noop,_renderSiegeVictoryBanner:noop});
  if(host) {
    const st=select(g,id);
    Object.assign(st,{faction:'player',outpostMode:'tribute_branch',capturedDay:6});
    const row=Campaign.province(g,id);
    row.level=2;
    row.route={qingyun:7,xuantian:2,mojia:15,chiyan:3,baigu:3,cybertianting:7}[id];
    Object.assign(row.office,{active:1,built:3,helped:3,cleared:true,lastHelp:g.day});
    st.tax=Town.dailyTax(row);
  }
  return g;
}
function carry(g,stock) {
  g.inv={...stock};
  const state=ensureCoreOverhaulState(g);
  Object.assign(state,{pocket:{...stock},stored:{}});
  reconcilePocketAndStorage(g);
}
function open(g,id) {
  assert(g.startSiege(select(g,id),0));
  const w=g.worlds.siege, at=Watch.HALLS[id];
  assert(w.victoryClaimed);
  assert(!isTileBlocked(w,at.x,at.y));
  move(g.player,at);
  assert.equal(Campaign.tracking(g)?.kind,'hall');
  assert(Campaign.interact(g));
  assert.equal(w.cityTarget?.kind,'hall');
  return w;
}
function visible(g,row) {
  const seen=[];
  Scene.drawStreets(ctx,g,g.worlds.siege,bank,1.3,row,(key,x,y,a=1)=>{
    assert(bank.props['siege_'+key],key);
    assert(Number.isFinite(x+y+a) && a>0 && a<=1);
    seen.push(key);
  });
  return seen;
}
function run(g,id,action) {
  const row=Campaign.province(g,id);
  return Campaign.hall(g,id,row.office.seq,g.day,action);
}
function next(g,expected) {
  g.day++;
  assert.equal(Campaign.collectTribute(g).tax,expected);
  assert.equal(Campaign.collectTribute(g).tax,0);
}
function restore(g) {
  const ext=serializeExtensions(g);
  const copy=fixture(null,false);
  copy.day=g.day;
  copy.settlements=structuredClone(g.settlements);
  hydrateExtensions(copy,{siege_campaign:structuredClone(ext.siege_campaign),ground_goods:structuredClone(ext.ground_goods)});
  return copy;
}
function size(g,item) {
  return g.lootDrops.filter(r=>r.itemId===item && !r.collected && !r.settled).reduce((v,r)=>v+r.qty,0);
}

for(const [id,def] of Object.entries(Watch.HALLS)) {
  const g=fixture(id), w=open(g,id);
  const row=Campaign.province(g,id);
  const st=select(g,id);
  const base=st.tax, reduced=Math.floor(base*.8);
  assert(ITEMS[def.packet[0]] && ITEMS[def.prize[0]]);
  assert.equal(Watch.normalize(null,row.office).active,0);
  assert.equal(Watch.normalize({active:1,built:3,packet:10},{}).packet,0);
  assert(!run(g,id,'civil').ok);
  carry(g,Watch.COSTS.civil);
  const expected=structuredClone(g.inv);
  const pocket=g.coreOverhaul.pocket;
  g.coreOverhaul.pocket={};
  assert.equal(run(g,id,'civil').reason,'insufficient_stock');
  assert.deepEqual(g.inv,expected);
  g.coreOverhaul.pocket=pocket;
  move(g.player,{x:30,y:13});
  assert.equal(run(g,id,'civil').reason,'far');
  move(g.player,def);
  assert(run(g,id,'civil').ok);
  assert(!run(g,id,'civil').ok);
  assert.equal(st.tax,reduced);
  for(const key in Watch.COSTS.civil) assert(!g.inv[key]);
  assert.equal(Watch.proposal(row,'ward',g.day),null);
  assert(visible(g,row).includes('hall_'+id+'_1'));
  for(let i=0;i<3;i++) next(g,reduced);
  assert.equal(row.hall.packet,1);
  const copy=restore(g);
  assert.deepEqual(Campaign.province(copy,id).hall,row.hall);
  for(let i=0;i<3;i++) next(g,reduced);
  assert.equal(row.hall.packet,2);
  assert(visible(g,row).includes('coffer'));
  assert.equal(st.tax,base);
  next(g,base);
  assert.equal(row.hall.packet,2);
  const cmd=getNetCommand('siege:hall');
  const input={id,day:g.day,seq:row.office.seq,action:'packet',run:g.siegeBattleId};
  assert(!cmd.executeHost(g,input,{isRemoteGuest:true}).ok);
  assert(!cmd.executeHost(g,{...input,run:'old'},{}).ok);
  assert.equal(row.hall.packet,2);
  assert(run(g,id,'packet').ok);
  assert(!cmd.executeHost(g,input,{}).ok);
  assert.equal(row.hall.packet,1);
  assert.equal(st.tax,reduced);
  assert.equal(size(g,def.packet[0]),def.packet[1]);
  move(g.player,Town.CITIES[id].districts[0]);
  carry(g,Industry.plan(id,row,0).cost);
  assert(Campaign.order(g,id,0,row.office.seq,g.day,'order').ok);
  move(g.player,def);
  next(g,Math.floor(base/2));
  assert.equal(row.hall.shifts,0);
  assert(run(g,id,'rush').ok);
  assert.equal(row.industry.steps,2);
  assert(row.industry.expedited);
  assert(!run(g,id,'rush').ok);
  next(g,Math.floor(base/2));
  assert(Industry.ready(row));
  assert.equal(st.tax,reduced);
  assert.equal(row.hall.shifts,0);
  assert(Watch.proposal(row,'ward',g.day));
  carry(g,Watch.COSTS.ward);
  assert(run(g,id,'ward').ok);
  assert.equal(row.hall.built,3);
  next(g,base);
  const swap=Watch.proposal(row,'civil',g.day);
  assert.equal(swap.cost,Watch.COSTS.retrain);
  carry(g,swap.cost);
  assert(run(g,id,'civil').ok);
  assert.equal(st.tax,reduced);
  assert(!run(g,id,'ward').ok);
  const family=Scene.residentPath(w);
  assert(family?.length>=5);
  for(const [x,y] of family) assert(!isTileBlocked(w,x,y));
  row.industry.homes=1;
  g.timeOfDay=14;
  const day=visible(g,row);
  g.timeOfDay=22;
  const night=visible(g,row);
  assert(night.filter(k=>k==='town_lamp').length>day.filter(k=>k==='town_lamp').length);
  assert(night.includes('quarter_wick'));
  assert.equal(w.patrol,undefined);
  console.log('[PASS] '+id+' 公地实缴、留税满额复征、行装重载、防重领、赶工、改建');
}

function militia(g,id) {
  const w=open(g,id),row=Campaign.province(g,id);
  carry(g,Watch.COSTS.ward);
  assert(run(g,id,'ward').ok);
  assert(visible(g,row).includes('hall_'+id+'_2'));
  assert.equal(row.hall.active,Watch.WATCH);
  return w;
}
function launch(g,id,heavy=false) {
  const row=Campaign.province(g,id);
  carry(g,Watch.COSTS.patrol);
  if(heavy) {
    assert(!run(g,id,'reinforce').ok);
    assert.deepEqual(g.inv,Watch.COSTS.patrol);
    row.industry.levies=1;
    row.industry.aid=1;
  }
  assert(run(g,id,heavy?'reinforce':'patrol').ok);
  assert(!run(g,id,'patrol').ok);
  for(const key in Watch.COSTS.patrol) assert(!g.inv[key]);
  const p=g.worlds.siege.patrol;
  assert(p);
  assert.equal(row.industry.aid,0);
  assert.equal(p.hp,heavy?7:5);
  assert.equal(p.bells,heavy?3:2);
}
function advance(g) { Entities.updateCombatAndEnemies(g,.1); }
function finish(g,id) {
  const w=g.worlds.siege,row=Campaign.province(g,id),p=w.patrol;
  const def=Watch.HALLS[id];
  const prev=row.hall.victories;
  const waves=new Set(),enemies=new Set();
  let bell=false;
  for(let i=0;i<700 && w.patrol;i++) {
    const at=Watch.pose(w);
    move(g.player,at);
    if(p.signal) {
      if(!waves.has(p.wave)) {
        const keys=visible(g,row);
        assert(keys.some(k=>k.startsWith('wagon_')));
        assert(keys.includes('field_fire'));
      }
      waves.add(p.wave);
      for(const [x,y] of Watch.approaches(w)) assert(!isTileBlocked(w,x,y));
    }
    if(!bell && p.held) {
      const calls=p.bells;
      const point=Campaign.tracking(g);
      assert(point.interact && point.kind==='escort');
      assert(Campaign.interact(g,point));
      assert(!Campaign.interact(g,point));
      assert.equal(p.bells,calls-1);
      assert(g.enemies.siege.some(e=>e.stunTimer>0));
      bell=true;
    }
    for(const e of g.enemies.siege) {
      enemies.add(e.netId);
      if(!bell && !p.held && p.wave<3) {
        move(e,at);
        continue;
      }
      Entities.damageEnemy(g,e,9999);
    }
    advance(g);
  }
  assert.equal(w.patrol,null);
  assert.equal(row.hall.victories,prev+1);
  assert.equal(row.hall.bonus,5);
  assert.equal(waves.size,3);
  assert.equal(enemies.size,5);
  assert.equal(g.enemies.siege.length,0);
  assert(bell);
  assert(size(g,def.prize[0])>=def.prize[1]);
  const after=size(g,def.prize[0]);
  for(let i=0;i<4;i++) advance(g);
  assert.equal(size(g,def.prize[0]),after);
  assert.equal(row.hall.victories,prev+1);
  assert.equal(g.stats.siegeWins,undefined);
  assert(!run(g,id,'patrol').ok);
}
for(const [id,def] of Object.entries(Watch.HALLS)) {
  const g=fixture(id),w=militia(g,id),st=select(g,id),base=st.tax;
  const row=Campaign.province(g,id);
  assert.notDeepEqual(Watch.route(w,0),Watch.route(w,1));
  for(let route=0;route<2;route++) {
    move(g.player,def);
    launch(g,id,route===1);
    const path=Watch.route(w,route);
    assert(path.length>=20 && path.length<55);
    assert.equal(w.patrol.detour,route);
    for(const [n,[x,y]] of path.entries()) {
      assert(!isTileBlocked(w,x,y));
      if(n) assert.equal(Math.abs(x-path[n-1][0])+Math.abs(y-path[n-1][1]),1);
    }
    move(g.player,{x:37,y:16});
    for(let n=0;n<20;n++) advance(g);
    assert.equal(w.patrol.step,0);
    assert.equal(w.patrol.near,false);
    assert(!Campaign.interact(g));
    finish(g,id);
    assert.equal(row.hall.victories,route+1);
    assert.equal(st.tax,base+Math.floor(base/4));
    const loaded=restore(g);
    assert.deepEqual(Campaign.province(loaded,id).hall,row.hall);
    for(let n=0;n<5;n++) next(g,base+Math.floor(base/4));
    assert.equal(st.tax,base);
    assert(Watch.ready(row.hall,g.day));
  }
  console.log('[PASS] '+id+' 双线实路、近车随行、三阵巡防、实战伤害、鸣锣、无损货与五日护商');
}
{
  const id='qingyun', g=fixture(id), w=militia(g,id);
  launch(g,id);
  const row=Campaign.province(g,id);
  for(const tile of w.tiles.flat()) {
    if(tile.building?.id.endsWith('_turret')) tile.building.cd=3600;
  }
  let damaged=false;
  for(let i=0;i<600 && w.patrol;i++) {
    if(w.patrol.hp<Watch.maxHp(w.patrol)) damaged=true;
    const at=Watch.pose(w);
    move(g.player,at);
    for(const en of g.enemies.siege) move(en,at);
    advance(g);
  }
  assert(damaged);
  assert(!w.patrol);
  assert.equal(row.hall.victories,0);
  assert.equal(row.hall.bonus,0);
  assert(!Watch.ready(row.hall,g.day));
  assert.equal(g.enemies.siege.length,0);
  assert.equal(select(g,id).faction,'player');
  assert(!size(g,Watch.HALLS[id].prize[0]));
  const base=select(g,id).tax;
  for(let i=0;i<5;i++) next(g,base);
  move(g.player,Watch.HALLS[id]);
  launch(g,id);
  const copy=restore(g);
  g.exitSiege(false);
  for(const game of [g,copy]) {
    const world=open(game,id);
    assert(!world.patrol);
    assert(!run(game,id,'patrol').ok);
    assert.equal(game.enemies.siege.length,0);
    assert.equal(Campaign.province(game,id).hall.victories,0);
    assert.equal(select(game,id).faction,'player');
    assert.equal(size(game,Watch.HALLS[id].prize[0]),0);
  }
  console.log('[PASS] 遇袭破车、班师、途中存档均不丢城、无重复收入、冷却仍在');
}

{
  const id='qingyun';
  const host=fixture(id),guest=fixture(id,false);
  for(const [p,name] of [[host,'a'],[guest,'b']]) {
    p.isHost=name==='a';
    p.multiplayer={connected:true,isHost:p.isHost,playerId:name,hostId:'a',remotePlayersById:{},remotePlayers:[]};
    p._coopSaveIsolated=true;
  }
  const w=militia(host,id);
  launch(host,id);
  const channel=getSyncChannel('siege_campaign');
  const sync=()=>channel.hydrateGuest(guest,structuredClone(channel.serializeHost(host)));
  sync();
  const row=Campaign.province(host,id);
  assert.equal(Campaign.province(guest,id).hall.last,host.day);
  assert(guest.startSiege(select(guest,id),0));
  const gw=guest.worlds.siege;
  assert.deepEqual(Watch.snapshot(w),Watch.snapshot(gw));
  const guard=host.multiplayer.remotePlayersById.b={layer:'siege',hp:100};
  move(host.player,{x:37,y:16});
  for(let n=0;n<140 && !w.patrol.held;n++) {
    const pose=Watch.pose(w);
    move(guard,pose);
    if(host.enemies.siege.length) move(host.enemies.siege[0],pose);
    advance(host);
  }
  assert.equal(w.patrol.wave,1);
  assert(w.patrol.held);
  sync();
  Net.applyGuestEnemySync(guest,Net.buildEnemySyncPayload(host,{layers:['siege']}));
  assert(guest.enemies.siege.length);
  sync();
  assert.equal(guest.enemies.siege[0].netId,host.enemies.siege[0].netId);
  assert.deepEqual(Watch.snapshot(gw),Watch.snapshot(w));
  const before=Watch.snapshot(gw);
  Campaign.tickPatrol(guest,gw,.2,()=>assert.fail('房客不可生兵'));
  assert.deepEqual(Watch.snapshot(gw),before);
  const command=getNetCommand('siege:field');
  const ctx={isRemoteGuest:true,actorId:'b'};
  const param={id,run:host.siegeBattleId,kind:'escort',index:0,seq:row.office.seq};
  guard.layer='surface';
  assert(!command.executeHost(host,param,ctx).ok);
  guard.layer='siege';
  move(guard,{x:37,y:16});
  assert(!command.executeHost(host,param,ctx).ok);
  move(guard,Watch.pose(w));
  assert(command.executeHost(host,param,ctx).ok);
  assert(!command.executeHost(host,param,ctx).ok);
  assert.equal(w.patrol.bells,1);
  assert(host.enemies.siege[0].stunTimer>0);
  sync();
  assert.deepEqual(Watch.snapshot(gw),Watch.snapshot(w));
  const malformed=Watch.snapshot(w);
  malformed[2]=999999;
  Watch.mirror(guest,gw,Campaign.province(guest,id),malformed);
  assert.deepEqual(Watch.snapshot(gw),Watch.snapshot(w));
  guest.multiplayer.isHost=guest.isHost=true;
  guest.multiplayer.hostId='b';
  channel.onHostMigrate(guest,true);
  assert(guest._coopSaveIsolated);
  for(let n=0;n<500 && gw.patrol;n++) {
    move(guest.player,Watch.pose(gw));
    for(const en of guest.enemies.siege) Entities.damageEnemy(guest,en,9999);
    advance(guest);
  }
  assert(!gw.patrol);
  assert.equal(Campaign.province(guest,id).hall.victories,1);
  assert.equal(Campaign.province(host,id).hall.victories,0);
  assert(size(guest,Watch.HALLS[id].prize[0])>=Watch.HALLS[id].prize[1]);
  assert.equal(host.lootDrops.length,0);
  console.log('[PASS] 同行推进、异层/越距拒绝、客机鸣锣去重、保留敌军镜像、中途换主继续护送');
}
{
  const id='qingyun',g=fixture(id),w=open(g,id),row=Campaign.province(g,id);
  const original=globalThis.document;
  const nodes=(root,cls)=>[root,...root.children.flatMap(x=>nodes(x))].filter(
    x=>!cls || x.className?.split(' ').includes(cls));
  try {
    globalThis.document={createElement:tag=>({tag,children:[],appendChild(el){this.children.push(el);}})};
    const show=cls=>{
      const root=document.createElement('div');
      Scene.addTownPanel(g,w,row,root);
      return nodes(root,cls);
    };
    assert(show('city-hall-civil').length);
    assert(show('city-hall-ward').length);
    const old=Scene.panelStamp(g,w,row);
    carry(g,Watch.COSTS.ward);
    assert.notEqual(Scene.panelStamp(g,w,row),old);
    const post=show('city-hall-ward')[0];
    assert(!post.disabled);
    post.onclick();post.onclick();
    assert.equal(row.hall.active,2);
    assert.equal(show('city-hall-ward').length,0);
    const patrol=show('city-hall-patrol')[0];
    assert(!patrol.disabled);
    patrol.onclick();
    assert(!w.patrol);
    carry(g,Watch.COSTS.patrol);
    patrol.onclick();patrol.onclick();
    assert.equal(w.patrol.hp,5);
    const stale=getNetCommand('siege:hall');
    assert(!stale.executeHost(g,{id,run:g.siegeBattleId,seq:row.office.seq,day:g.day,action:'civil'},{}).ok);
    assert.equal(row.hall.last,g.day);
  } finally {
    if(original===undefined) delete globalThis.document;
    else globalThis.document=original;
  }
  console.log('[PASS] 公地面板、材料变化、建哨、缺粮拒单、发队按钮和过期点击');
}
