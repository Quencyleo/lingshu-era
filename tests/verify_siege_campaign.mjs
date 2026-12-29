import assert from 'node:assert/strict';
import { LingShuGame } from '../js/game.js';
import { ITEMS, INITIAL_SETTLEMENTS, TILE_SIZE } from '../js/config.js';
import * as Campaign from '../js/siegeCampaign.js';
import * as Town from '../js/cityStewardship.js';
import * as Streets from '../js/cityScene.js';
import * as Industry from '../js/cityIndustry.js';
import * as Tactics from '../js/siegeTactics.js';
import { engineFrame } from '../js/siegeEngineArt.js';
import { projectStock } from '../js/siegeView.js';
import { ensureCoreOverhaulState, reconcilePocketAndStorage } from '../js/coreOverhaul.js';
import * as Entities from '../js/entities.js';
import * as World from '../js/world.js';
import * as SiegeOrders from '../js/siegeOrders.js';
import { computeTacticalSummary, shouldShowTacticalBar } from '../js/tacticalBar.js';
import { getSyncChannel, getNetCommand } from '../js/coreRegistry.js';
import * as Net from '../js/netAuthority.js';
import { serializeExtensions, hydrateExtensions } from '../js/saveMigrator.js';
import { collectFactionSpecialtyTribute } from '../js/factions.js';

const noop = () => {};
const start = 4.5 * TILE_SIZE;
const cityOf = (g,id) => g.settlements.find(s => s.id === id);
const vault = (g,i) => {
  const [x,y] = Campaign.VAULTS[i];
  return g.worlds.siege.tiles[y][x];
};
function fixture() {
  const g = Object.create(LingShuGame.prototype);
  Object.assign(g, {
    running: true, activeLayer: 'surface', controlMode: 'rpg',
    day: 11, era: 2, stats: {}, inv: {}, lootDrops: [], squadOrder: 'hold',
    player: { x: start, y: start, hp: 100, maxHp: 100, realm: 1 },
    enemies: { surface: [], siege: [] }, beasts: [], disciples: [], unlockedTechs: [], activePolicies: [],
    particles: [], projectiles: [], telegraphs: [],
    settlements: structuredClone(INITIAL_SETTLEMENTS),
    worlds: { surface: { spawnX: 4, spawnY: 4 } }, camera: {},
    addItem(id,n) { this.inv[id] = (this.inv[id] || 0)+n; },
    _cancelTransientActions: noop, clearBuildSelection: noop, _syncSquadOrderUi: noop,
    setSquadOrder: noop, _prepareSiegeArmy: () => [], audio: { play: noop },
    spawnParticles: noop, spawnFloat: noop, addScreenShake: noop,
    syncBackpack: noop, addLog: noop, toast: noop,
  });
  return g;
}
function enter(g,id,visiting = false) {
  assert.equal(g.startSiege(cityOf(g,id),0),true,id);
  const w = g.worlds.siege;
  assert.equal(g.activeLayer,'siege');
  assert.equal(w.operation.id,id);
  assert.equal(w.victoryClaimed,visiting);
  assert.equal(World.isTileBlocked(w,Math.floor(g.player.x/TILE_SIZE),Math.floor(g.player.y/TILE_SIZE)),false);
  assert.equal(g.startSiege(cityOf(g,id),0),false);
  if (!visiting) {
    assert(shouldShowTacticalBar(g));
    assert.equal(computeTacticalSummary(g).targetLabel,Campaign.tracking(g).label);
    assert.equal(g.resolveSiegePostVictoryChoice('annex'),false);
    assert.equal(g.exitSiege(true,{ok:true}),false);
    assert.equal(Entities.tryCaptureSiege(g),null);
    assert.equal(Entities.lootTombChest(g,vault(g,0)),false);
    assert.equal(SiegeOrders.hasPassableFortressBreach(w).breached,false);
    assert(g.enemies.siege.every(e=>!World.isTileBlocked(w,Math.floor(e.x/TILE_SIZE),Math.floor(e.y/TILE_SIZE))));
  }
  return w;
}

// 按真实地形寻路。只允许从相邻格砸门，不能穿越河流、岩体和虚空。
function reach(g, tx, ty, radius = 1.01) {
  const w = g.worlds.siege;
  const queue = [[Math.floor(g.player.x/TILE_SIZE),Math.floor(g.player.y/TILE_SIZE)]];
  const seen = new Set();
  for (const [x,y] of queue) {
    const k = y*w.width+x;
    if (seen.has(k)) continue;
    seen.add(k);
    if (Math.hypot(x-tx,y-ty) <= radius) {
      g.player.x = (x+0.5)*TILE_SIZE;
      g.player.y = (y+0.5)*TILE_SIZE;
      return;
    }
    for (const [a,b] of [[x-1,y],[x+1,y],[x,y-1],[x,y+1]]) {
      if (a<0 || b<0 || a>=w.width || b>=w.height || seen.has(b*w.width+a)) continue;
      if (!World.isTileBlocked(w,a,b)) queue.push([a,b]);
    }
  }
  assert.fail(`${w.operation.id} 无路可达 ${tx},${ty}`);
}
function use(g,i) {
  const s = g.worlds.siege.operation;
  const [x,y] = Campaign.CITIES[s.id].sites[i];
  reach(g,x,y);
  const mark = Campaign.tracking(g);
  assert.equal(mark.index,i);
  if (mark.kind === 'stand') Campaign.tickCampaign(g,0.05);
  else {
    assert.equal(mark.interact,true);
    assert.equal(Campaign.interact(g,mark),true);
    assert.equal(Campaign.interact(g,mark),false);
  }
}
function breakGate(g,x,y) {
  reach(g,x,y);
  const w = g.worlds.siege, t = w.tiles[y][x];
  assert(t.building.hostile);
  t.building = null;
  World.markTileDirty(w,t);
}
function win(g,id,branch=0) {
  const w = enter(g,id);
  const s = w.operation;
  const lord = g.enemies.siege.find(e=>e.isBoss);
  assert(lord);
  assert.equal(Campaign.interact(g,{kind:'operate',index:0}),false);
  assert(!Campaign.campaignWon(s));
  if (id === 'qingyun') {
    use(g,0);
    use(g,1);
    assert.equal(w.tiles[14][27].ground,'stone_floor');
    use(g,2);
  } else if (id === 'xuantian') {
    use(g,branch);
    assert.equal(w.tiles[branch?21:8][19].building,null);
    if (branch) assert(!w.tiles[5][20].building);
    else assert(lord.hp < lord.maxHp);
    assert(!Campaign.campaignWon(s));
    lord.hp = 0;
  } else if (id === 'mojia') {
    use(g,1);
    breakGate(g,12,6);
    Campaign.tickCampaign(g,0.02);
    use(g,2);
    assert.equal(w.tiles[9][21].building.hostile,false);
    use(g,3);
  } else if (id === 'chiyan') {
    use(g,0);
    use(g,1);
    assert.equal(w.tiles[14][20].ground,'siege_stone');
    use(g,2);
    Campaign.tickCampaign(g,3);
    reach(g,24,11);
    Campaign.tickCampaign(g,2);
    assert(s.hold > 0 && s.hold < 3);
    assert(!Campaign.campaignWon(s));
    use(g,2);
    for (let n=0;n<100;n++) Campaign.tickCampaign(g,0.05);
  } else if (id === 'baigu') {
    breakGate(g,18,6);
    use(g,0);
    assert(!w.tiles[7][27].building);
    lord.hp = 0;
    Campaign.tickCampaign(g,0.1);
    assert(!Campaign.campaignWon(s));
    use(g,1);
    assert(!w.tiles[22][27].building);
  } else if (id === 'cybertianting') {
    breakGate(g,19,14);
    use(g,0);
    assert.equal(s.timer,12);
    reach(g,24,13);
    Campaign.tickCampaign(g,13);
    assert.equal(s.bits,0);
    use(g,0);
    use(g,1);
    use(g,2);
    assert(!Campaign.campaignWon(s));
    lord.hp = 0;
  }
  Campaign.tickCampaign(g,0.05);
  assert(Campaign.campaignWon(s),id);
  assert(g.enemies.siege.some(e=>!e.isBoss && e.hp>0));
  const capture = Entities.tryCaptureSiege(g);
  assert(capture?.ok);
  g.onSiegeVictoryClaimed(capture);
  assert.equal(g.activeLayer,'siege');
  assert.equal(g.enemies.siege.length,0);
  assert.equal(w.victoryClaimed,true);
  assert.equal(w.tiles[14][34].building.id,'memorial_stele');
  assert(!shouldShowTacticalBar(g));
  assert.equal(computeTacticalSummary(g).visible,false);
  assert.equal(computeTacticalSummary(g).targetLabel,'城防已接管');
  assert(g.lootDrops.length>0);
  const drops = g.lootDrops.length;
  g.onSiegeVictoryClaimed(capture);
  assert.equal(Entities.tryCaptureSiege(g),null);
  assert.equal(g.stats.siegeWins,1);
  assert.equal(g.lootDrops.length,drops);
  return w;
}
function open(g,i) {
  reach(g,...Campaign.VAULTS[i]);
  assert.equal(Entities.lootTombChest(g,vault(g,i)),true);
  const n = g.lootDrops.length;
  assert.equal(Entities.lootTombChest(g,vault(g,i)),false);
  assert.equal(g.lootDrops.length,n);
}
for (const [id,city] of Object.entries(Campaign.CITIES)) {
  const g = fixture();
  for (const [key] of [city.supply,...city.cache]) assert(ITEMS[key],key);
  const w = win(g,id);
  open(g,0);
  const base = w.settlement.tax;
  assert(g.resolveSiegePostVictoryChoice('annex'));
  assert(!g.resolveSiegePostVictoryChoice('raze'));
  assert(!g.resolveSiegePostVictoryChoice('annex'));
  assert.equal(w.settlement.tax,Math.round(base * 1.5));
  assert(g.resolveSiegePostVictoryChoice('extract'));
  assert(g.lootDrops.every(d=>d.layer==='surface'));
  assert.equal(g.player.x,start);
  const n = g.lootDrops.length;
  const again = enter(g,id,true);
  assert.equal(g.lootDrops.length,n);
  assert.equal(again.strongholdArchetype,w.strongholdArchetype);
  assert.equal(vault(g,0).building.looted,true);
  assert.equal(g.enemies.siege.length,0);
  open(g,1);
  open(g,2);
  assert.equal(Campaign.unlockedVaults(Campaign.province(g,id)),3);
  g.exitSiege(false);
  assert.equal(g.stats.siegeWins,1);
  assert.equal(Campaign.collectTribute(g).tax,0);
  g.day++;
  assert.equal(Campaign.collectTribute(g).tax,Math.round(base*1.5));
  assert.equal(Campaign.collectTribute(g).tax,0);
  console.log(`[PASS] ${city.title} · ${id} · ${w.strongholdArchetype}`);
}

// 选择南桥时撤弩。未决城可以离开、存档、再次进城，再裁决。
{
  const id = 'xuantian';
  const g = fixture();
  win(g,id,1);
  open(g,0);
  g.exitSiege(false);
  const ext = serializeExtensions(g);
  assert(ext.siege_campaign);
  const copy = fixture();
  copy.settlements = structuredClone(g.settlements);
  const saved = { siege_campaign: JSON.parse(JSON.stringify(ext.siege_campaign)) };
  const hydrated = hydrateExtensions(copy,saved);
  assert(hydrated.hydrated.includes('siege_campaign'));
  const row = Campaign.province(copy,id);
  assert.equal(row.mode,'pending');
  assert.equal(row.route,2);
  assert.equal(row.looted,1);
  assert(!Campaign.manage(copy,id,'raze'));
  const revisited = enter(copy,id,true);
  assert.equal(revisited.tiles[5][20].building,null);
  assert(vault(copy,0).building.looted);
  assert(!vault(copy,1).building.looted);
  assert(copy.resolveSiegePostVictoryChoice('raze'));
  const n = copy.lootDrops.length;
  assert(!copy.resolveSiegePostVictoryChoice('raze'));
  assert(!copy.resolveSiegePostVictoryChoice('annex'));
  assert.equal(copy.lootDrops.length,n);
  copy.exitSiege(false);
  copy.day++;
  assert.equal(Campaign.collectTribute(copy).tax,0);
  assert.deepEqual(collectFactionSpecialtyTribute(copy),[]);
  assert.equal(cityOf(copy,id).tax,0);
  assert(!Campaign.manage(copy,id,'workshop'));
  assert(!Campaign.manage(copy,id,'rebuild'));
  copy.inv = { ...Campaign.COSTS.rebuild };
  assert(Campaign.manage(copy,id,'rebuild'));
  assert(!Campaign.manage(copy,id,'rebuild'));
  assert.equal(row.mode,'annex');
  assert(cityOf(copy,id).tax > 0);
  assert(!copy.stats.siegeWins);
  console.log('[PASS] 保留立誓路线与金库，未决城离场后可拆城重建');
}

// 旧档中已征服的城池没有金库流水，保守按已清空计算。
{
  const g = fixture();
  const st = cityOf(g,'chiyan');
  Object.assign(st,{ faction: 'player', tax: 150, outpostMode: 'tribute_branch' });
  hydrateExtensions(g,{});
  const row = Campaign.province(g,st.id);
  assert.equal(row.mode,'annex');
  assert.equal(row.base,100);
  assert.equal(row.looted,7);
  const w = enter(g,st.id,true);
  for (const [x,y] of Campaign.VAULTS) assert(w.tiles[y][x].building.looted);
  assert.equal(g.lootDrops.length,0);
  g.exitSiege(false);
  assert(!g.stats.siegeWins);
  console.log('[PASS] 已占领旧档无二次战利品');
}

// 分舵先积存，四日封顶。升级商路后满仓留货，腾出仓位后才发运。
{
  const g = fixture(), id = 'mojia';
  win(g,id);
  assert(g.resolveSiegePostVictoryChoice('annex'));
  g.exitSiege(false);
  const row = Campaign.province(g,id);
  const [good,n] = Campaign.CITIES[id].supply;
  assert(!Campaign.manage(g,id,'caravan'));
  g.inv = { ...Campaign.COSTS.workshop, copper:0 };
  const before = structuredClone(g.inv);
  assert(!Campaign.manage(g,id,'workshop'));
  assert.deepEqual(g.inv,before);
  g.inv = { ...Campaign.COSTS.workshop };
  assert(Campaign.manage(g,id,'workshop'));
  assert(!Campaign.manage(g,id,'workshop'));
  assert.equal(row.level,1);
  for (let i=0;i<5;i++) {
    g.day++;
    Campaign.collectTribute(g);
    Campaign.collectTribute(g);
    assert.equal(row.stock,Math.min(i+1,4)*n);
  }
  enter(g,id,true);
  reach(g,30,12);
  const target = Campaign.tracking(g);
  assert.equal(target.kind,'depot');
  assert(Campaign.interact(g,target));
  assert(!Campaign.interact(g,target));
  assert.equal(row.stock,0);
  g.exitSiege(false);
  g.inv = { ...Campaign.COSTS.caravan };
  assert(Campaign.manage(g,id,'caravan'));
  assert.equal(row.level,2);
  g.inv.wood = 10000;
  g.day++;
  Campaign.collectTribute(g);
  assert.equal(row.stock,n);
  g.inv.wood = 0;
  g.day++;
  Campaign.collectTribute(g);
  assert.equal(row.stock,0);
  assert.equal(g.inv[good],n*2);
  assert(!Campaign.manage(g,id,'caravan'));
  console.log('[PASS] 复产、满仓、提货、发运和原子扣料');
}

// 撤退不留虚假战果，不带回临时工事状态或编队。
{
  const g = fixture();
  const soldier = { x:111,y:222,layer:'surface',hp:100,state:'idle',speciesId:'pet',tamed:true };
  g.beasts.push(soldier);
  const w = enter(g,'qingyun');
  use(g,0);
  assert.equal(soldier.layer,'siege');
  assert.equal(w.operation.bits,1);
  g.exitSiege(false);
  assert.equal(soldier.layer,'surface');
  assert.equal(soldier.x,111);
  assert.equal(soldier.y,222);
  assert.equal(g.activeLayer,'surface');
  assert.equal(g.squadOrder,'hold');
  assert(!g.stats.siegeWins);
  assert(!Campaign.province(g,'qingyun'));
  assert.equal(enter(g,'qingyun').operation.bits,0);
  g.exitSiege(false);
  console.log('[PASS] 中途撤军与部队归位');
}

// 同一套指令与敌军快照用于本地、双人和移交，客端只能加入正在进行的战局。
{
  const host = fixture(), guest = fixture(), id = 'qingyun';
  const mock = (isHost) => ({
    connected:true, isHost, playerId:isHost?'host':'guest', hostId:'host', remotePlayersById:{}, remotePlayers:[],
  });
  host.multiplayer = mock(true);
  guest.multiplayer = mock(false);
  guest.isHost = false;
  guest._coopSaveIsolated = true;
  const channel = getSyncChannel('siege_campaign');
  const sync = () => channel.hydrateGuest(guest,structuredClone(channel.serializeHost(host)));
  const send = (reqId,kind,index,run=host.siegeBattleId) => Net.handleIncomingRpcReq(host,{
    playerId:'guest',payload:{ reqId, cmdId:'siege:field', args:{ id,kind,index,run } }
  });
  assert.equal(guest.startSiege(cityOf(guest,id),0),false);
  const w = enter(host,id);
  sync();
  assert(guest.startSiege(cityOf(guest,id),0));
  const gw = guest.worlds.siege;
  assert.equal(guest.siegeBattleId,host.siegeBattleId);
  Net.applyGuestEnemySync(guest, Net.buildEnemySyncPayload(host,{layers:['siege']}));
  assert(guest.enemies.siege.some(e=>e.isBoss));
  assert.equal(Entities.tryCaptureSiege(guest),null);
  assert(!Campaign.manage(guest,id,'annex'));
  const actor = host.multiplayer.remotePlayersById.guest = {hp:100,x:start,y:start,layer:'siege'};
  const cmd = getNetCommand('siege:field');
  const ctx = { isRemoteGuest:true,actorId:'guest' };
  const press = () => cmd.executeHost(host,{id,run:host.siegeBattleId,kind:'operate',index:0},ctx);
  assert(!press().ok);
  actor.x = 11.5*TILE_SIZE;
  actor.y = 10.5*TILE_SIZE;
  actor.layer = 'surface';
  assert(!press().ok);
  actor.layer = 'siege';
  actor.downed = true;
  assert(!press().ok);
  actor.downed = false;
  assert(press().ok);
  assert(!press().ok);
  sync();
  assert.equal(gw.operation.bits,1);
  assert.equal(gw.tiles[10][18].building,null);
  use(host,1);
  use(host,2);
  const capture = Entities.tryCaptureSiege(host);
  host.onSiegeVictoryClaimed(capture);
  assert.equal(w.victoryClaimed,true);
  sync();
  assert.equal(gw.victoryClaimed,true);
  assert.equal(guest.lootDrops.length,0);
  assert(!guest.resolveSiegePostVictoryChoice('raze'));
  assert(!guest.stats.siegeWins);
  const [x,y] = Campaign.VAULTS[0];
  actor.x = (x+0.5)*TILE_SIZE;
  actor.y = (y+0.5)*TILE_SIZE;
  const n = host.lootDrops.length;
  const claimed = send('siege-vault-01','vault',0);
  assert(claimed.ok,JSON.stringify(claimed));
  assert(claimed.grantedBatches.some(b=>b.itemId==='rice' && b.quantity===16));
  assert.equal(Campaign.province(host,id).looted,1);
  assert(send('siege-vault-01','vault',0).duplicate);
  assert.equal(host.lootDrops.length,n);
  assert.equal(Entities.lootTombChest(host,vault(host,0)),false);
  assert.equal(cmd.executeHost(host,{id,run:'old-run',kind:'vault',index:1},ctx).ok,false);
  assert(host.resolveSiegePostVictoryChoice('annex'));
  sync();
  assert.equal(Campaign.province(guest,id).mode,'annex');
  assert(vault(guest,0).building.looted);
  host.exitSiege(false);
  sync();
  assert.equal(guest.activeLayer,'surface');
  assert.equal(guest.siegeBattleId,null);
  guest.multiplayer.isHost = guest.isHost = true;
  channel.onHostMigrate(guest,true);
  assert.equal(guest._coopSaveIsolated,true);
  assert.equal(guest._campaignMirror,null);
  assert.equal(enter(guest,id,true).victoryClaimed,true);
  assert(!guest.stats.siegeWins);
  assert.equal(guest.lootDrops.length,0);
  guest.exitSiege(false);
  console.log('[PASS] 联机助阵、敌军镜像、操作距离、单次领箱、班师、房主移交');
}


// 完整战斗帧触发胜利。正在选框或集火时获胜，立刻交还角色控制并撤下军令栏。
{
  const g = fixture();
  const w = enter(g,'qingyun');
  use(g,0);
  use(g,1);
  use(g,2);
  g.controlMode = 'colony';
  g.lastTacticalOrder = { kind:'charge', targetSummary:'敌方军营' };
  g.tacticalBar = {
    pendingTargetKind:'focus',
    setPendingTargetMode(kind) { this.pendingTargetKind = kind; },
    update(game) { this.visible = shouldShowTacticalBar(game); },
  };
  Entities.updateCombatAndEnemies(g,0.03);
  assert(w.victoryClaimed);
  assert.equal(g.tacticalBar.pendingTargetKind,null);
  assert.equal(g.tacticalBar.visible,false);
  assert.equal(g.lastTacticalOrder,null);
  assert.equal(g.controlMode,'rpg');
  assert.equal(g.activeLayer,'siege');
  const n = g.lootDrops.length;
  Entities.updateCombatAndEnemies(g,0.03);
  assert.equal(g.lootDrops.length,n);
  assert.equal(g.stats.siegeWins,1);
  g.exitSiege(false);
  console.log('[PASS] 战斗帧自动判胜，撤下战术指令，原地探索');
}

// 房客可代守炉心，不在现场时守炉进度正常衰减。
{
  const g = fixture();
  const w = enter(g,'chiyan');
  use(g,0);
  use(g,1);
  const ally = { x:30.5*TILE_SIZE, y:15.5*TILE_SIZE, hp:10, layer:'siege' };
  g.multiplayer = { connected:true, isHost:true, remotePlayersById:{ ally } };
  Campaign.tickCampaign(g,2);
  assert.equal(w.operation.hold,2);
  ally.layer = 'surface';
  Campaign.tickCampaign(g,2);
  assert(w.operation.hold < 2);
  g.exitSiege(false);
  console.log('[PASS] 同伴协作守炉');
}

function carry(g,goods) {
  g.inv = { ...goods };
  const st = ensureCoreOverhaulState(g);
  st.pocket = { ...goods };
  st.stored = {};
  reconcilePocketAndStorage(g);
}
// 远方的城主不遮挡接管提示。军械随真实行进换向，静止时不推帧。
{
  const g=fixture();
  enter(g,'mojia');
  const boss={isBoss:true,hp:70,maxHp:70,x:g.player.x+12*TILE_SIZE,y:g.player.y};
  assert.equal(Entities.showsBossBar(g,boss),false);
  boss.hp--;
  assert(Entities.showsBossBar(g,boss));
  boss.hp=70;
  boss.x-=TILE_SIZE;
  assert(Entities.showsBossBar(g,boss));
  boss.hp=0;
  assert(!Entities.showsBossBar(g,boss));
  const d={x:1,y:1},kind='siege_ram';
  const bank={siege_ram_south_0:1,siege_ram_east_1:2,siege_ram_west_strike:3,siege_ram_west_0:4};
  const frame=(dir='south',active=false,low=false)=>engineFrame(bank,d,kind,dir,{active},low);
  assert.equal(frame(),1);
  d.x+=8;
  assert.equal(frame(),2);
  assert.equal(frame(),2);
  assert.equal(frame('west',true),3);
  assert.equal(frame('west',true,true),4);
}
{
  const g=fixture();
  g.ui={};
  win(g,'mojia');
  assert(g.resolveSiegePostVictoryChoice('annex'));
  carry(g,Campaign.COSTS.workshop);
  g.coreOverhaul.pocket={wood:4};
  g.coreOverhaul.stored={stone:16,wood:14,copper:6};
  const shortages=()=>Object.fromEntries(projectStock(g,'workshop').map(s=>[s.id,s.missing]));
  const wins=g.stats.siegeWins;
  assert.deepEqual(shortages(),{credits:0,stone:16,wood:14,copper:6});
  assert(g.resolveSiegePostVictoryChoice('extract'));
  assert.equal(g.activeLayer,'surface');
  assert.deepEqual(g.ui._astrolabeSelection,{kind:'stronghold',id:'mojia'});
  assert.deepEqual(shortages(),{credits:0,stone:0,wood:0,copper:0});
  assert(Campaign.manage(g,'mojia','workshop'));
  assert(!Campaign.manage(g,'mojia','workshop'));
  assert.equal(g.stats.siegeWins,wins);
  for (const id in Campaign.COSTS.workshop) assert.equal(g.inv[id]||0,0);
}
console.log('[PASS] Siege visibility, directional engines, field shortages, return to selected city and single workshop payment');
function visitMark(g,[x,y,,kind,index]) {
  reach(g,x,y,0);
  const mark = Campaign.tracking(g);
  assert.deepEqual([mark?.kind,mark?.index],[kind,index],g.worlds.siege.operation.id + ' ' + x+','+y);
  assert(mark.interact);
  assert(Campaign.interact(g,mark));
  if (kind !== 'district') assert(!Campaign.interact(g,mark));
}
function help(g,id) {
  const row = Campaign.province(g,id), o = row.office;
  const n = o.helped;
  const resident = Town.currentRequest(id,row);
  assert(Town.due(row,g.day));
  assert.equal(Streets.personAt(id,row).name,resident.name);
  const clerk = Campaign.waypoints(g).find(p=>p[3] === 'help');
  visitMark(g,clerk);
  assert(o.started);
  if (Town.repairNeeded(g.worlds.siege,row)) {
    const mark = Campaign.waypoints(g).find(p=>p[3] === 'clear');
    assert(!Campaign.waypoints(g).some(p=>p[3] === 'task'));
    assert(row.scar.includes(44*mark[1]+mark[0]));
    visitMark(g,mark);
    assert(o.cleared);
  }
  for (let i=0; i<3 && o.started; i++) {
    const active = Campaign.waypoints(g).filter(p=>p[3] === 'task');
    const next = resident.kind === 'lights'
      ? active.find(p=>Town.lampSolution(o.steps) & (1<<p[4])) : active.at(-1);
    assert(next);
    visitMark(g,next);
  }
  assert(!o.started);
  assert.equal(o.helped,n+1);
  assert.equal(o.lastHelp,g.day);
  assert(!Town.due(row,g.day+2));
  assert(Town.due(row,g.day+3));
  assert(!Campaign.waypoints(g).some(p=>['help','task','clear'].includes(p[3])));
}
function buildQuarter(g,id,i) {
  const row = Campaign.province(g,id), o = row.office;
  const plan = Town.districtPlan(id,row,i,g.day);
  assert.equal(plan.reason,'');
  const ticket = o.seq;
  const point = Campaign.waypoints(g).find(p=>p[3] === 'district' && p[4] === i);
  visitMark(g,point);
  assert.equal(g.worlds.siege.cityPreview,i);
  carry(g,plan.cost);
  assert.equal(Campaign.assign(g,id,i,ticket,g.day-1).ok,false);
  assert.deepEqual(g.inv,plan.cost);
  assert(Campaign.assign(g,id,i,ticket,g.day).ok);
  assert(!Campaign.assign(g,id,i,ticket,g.day).ok);
  for (const item in plan.cost) assert.equal(g.inv[item]||0,0);
  assert.equal(o.active,1<<i);
  assert.equal(cityOf(g,id).tax,plan.tax);
}
function nextDay(g,id) {
  g.day++;
  assert.equal(Campaign.collectTribute(g).tax,cityOf(g,id).tax);
  assert.equal(Campaign.collectTribute(g).tax,0);
}

// 六城均从实际战斗进入，按地图行走，三种托付、实地选址、两坊轮换和长线发运均走正式指令。
for (const [id,city] of Object.entries(Town.CITIES)) {
  for (const {cost} of city.districts) for (const key in cost) assert(ITEMS[key],key);
  for (const {goods} of city.requests) for (const key in goods) assert(ITEMS[key],key);
  const [alt,count] = city.product;
  assert(ITEMS[alt],alt);
  const [good,qty] = Campaign.CITIES[id].supply;
  const g = fixture(), w = win(g,id);
  assert(g.resolveSiegePostVictoryChoice('annex'));
  const row = Campaign.province(g,id), o = row.office, tax = w.settlement.tax;
  assert.equal(!!row.scar.length,['mojia','baigu','cybertianting'].includes(id));
  carry(g,Campaign.COSTS.workshop);
  assert(Campaign.manage(g,id,'workshop'));
  assert.equal(Town.districtPlan(id,row,1,g.day).reason,'no_favor');
  help(g,id);
  for (const [a,y,b] of city.crossing) for (let x=a;x<=b;x++) {
    assert(!World.isTileBlocked(w,x,y),id+' '+x+','+y);
    reach(g,x,y,0);
  }
  assert.equal(o.extra,1);
  assert.equal(Campaign.assign(g,id,0,o.seq,g.day,true).reason,'no_road');
  buildQuarter(g,id,0);
  assert(w.settlement.tax > tax);
  assert.equal(Town.districtPlan(id,row,1,g.day).reason,'second_favor');
  g.exitSiege(false);
  for (let d=0;d<3;d++) nextDay(g,id);
  assert.equal(o.extra,0);
  assert.equal(row.stock,4*qty);
  const visit = enter(g,id,true);
  for (const [a,y,b] of city.crossing) for (let x=a;x<=b;x++) assert(!World.isTileBlocked(visit,x,y));
  help(g,id);
  buildQuarter(g,id,1);
  assert(cityOf(g,id).tax<tax);
  assert.equal(Town.districtPlan(id,row,0,g.day).reason,'busy');
  assert.equal(row.stock,4*qty);
  assert.equal(o.reserve,0);
  g.exitSiege(false);
  for (let d=0;d<3;d++) nextDay(g,id);
  assert.deepEqual(Town.inventory(id,row,Campaign.CITIES[id].supply),[[good,4*qty],[alt,4*count]]);
  enter(g,id,true);
  help(g,id);
  assert.equal(Town.storageDays(row),6);
  g.exitSiege(false);
  const copy = fixture();
  copy.day = g.day;
  copy.settlements = structuredClone(g.settlements);
  hydrateExtensions(copy,{ siege_campaign:JSON.parse(JSON.stringify(serializeExtensions(g).siege_campaign)) });
  const saved = Campaign.province(copy,id);
  assert.deepEqual(saved,row);
  nextDay(copy,id);
  assert.equal(saved.office.reserve,6*count);
  assert.equal(saved.stock,4*qty);
  assert.equal(Campaign.assign(copy,id,0,saved.office.seq,copy.day,true).reason,'no_road');
  carry(copy,Campaign.COSTS.caravan);
  assert(Campaign.manage(copy,id,'caravan'));
  const ticket = saved.office.seq;
  assert(Campaign.assign(copy,id,0,ticket,copy.day,true).ok);
  assert(!Campaign.assign(copy,id,1,ticket,copy.day,true).ok);
  assert.equal(Campaign.assign(copy,id,1,ticket+1,copy.day,true).reason,'busy');
  copy.inv.wood=20000;
  nextDay(copy,id);
  assert.equal(saved.stock,5*qty);
  assert.equal(saved.office.reserve,6*count);
  copy.inv.wood=0;
  nextDay(copy,id);
  assert.equal(copy.inv[good],6*qty);
  assert.equal(copy.inv[alt],6*count);
  assert.equal(saved.office.reserve,0);
  assert.equal(saved.stock,0);
  console.log('[PASS] ' + city.route + ' · 三户托付、城防清障、实地建坊、存读档、商路调班、双仓发运');
}

// 房客实际发起交物，验证携带限制、双端托管、位置变化退款、重发和同步恢复。
{
  const host = fixture(), guest = fixture(), id = 'mojia', packets=[];
  const peer = playerId => ({
    isHost:playerId==='host', connected:true, playerId, hostId:'host', remotePlayersById:{}, remotePlayers:[],
    sendAuthorityAction(kind,payload) { packets.push({playerId,kind,payload:structuredClone(payload)}); },
  });
  host.multiplayer = peer('host');
  guest.multiplayer = peer('guest');
  guest.isHost=false;
  guest._coopSaveIsolated=true;
  const channel = getSyncChannel('siege_campaign');
  const sync = () => channel.hydrateGuest(guest,structuredClone(channel.serializeHost(host)));
  const w = win(host,id);
  assert(host.resolveSiegePostVictoryChoice('annex'));
  sync();
  assert(guest.startSiege(cityOf(guest,id),0));
  reach(guest,...Town.MEETING,0);
  const actor = host.multiplayer.remotePlayersById.guest = {hp:100,x:guest.player.x,y:guest.player.y,layer:'siege'};
  const row = Campaign.province(host,id);
  const req = Town.currentRequest(id,row);
  const cost = Town.requestGoods(w,row);
  assert.equal(cost.stone,2);
  assert.notEqual(cost,req.goods);
  host.inv={wood:12,stone:2};
  const before = structuredClone(host.inv);
  const ticket = row.office.seq;
  const wire = {id,run:host.siegeBattleId,seq:ticket};
  assert(!getNetCommand('siege:relief').executeHost(guest,wire,{}).ok);
  assert(!getNetCommand('siege:relief').executeHost(host,wire,{actorId:'guest',isRemoteGuest:true}).ok);
  assert(!getNetCommand('siege:district').executeHost(host,{...wire,index:1,day:host.day},
    {actorId:'guest',isRemoteGuest:true}).ok);
  carry(guest,{...req.goods});
  assert(!Campaign.sendGoods(guest,id,ticket).ok);
  assert.deepEqual(guest.inv,req.goods);
  carry(guest,cost);
  const send = () => {
    const res = Campaign.sendGoods(guest,id,ticket);
    assert(res.pending,JSON.stringify(res));
    const msg = packets.find(p=>p.kind==='coop_rpc_req'&&p.payload.reqId===res.reqId);
    assert(msg);
    for (const key in cost) assert.equal(guest.inv[key]||0,0);
    assert.equal(guest._netAuthority.escrow.size,1);
    return msg;
  };
  const ack = (msg,ok) => {
    const res = Net.handleIncomingRpcReq(host,msg);
    assert.equal(res.ok,ok,JSON.stringify(res));
    const answer = packets.find(p=>p.kind==='coop_rpc_ack'&&p.payload.reqId===msg.payload.reqId);
    assert(answer);
    Net.handleIncomingRpcAck(guest,answer);
    assert.equal(guest._netAuthority.escrow.size,0);
    assert(Net.handleIncomingRpcReq(host,msg).duplicate);
    assert.deepEqual(host.inv,before);
  };
  actor.layer='surface';
  ack(send(),false);
  for (const key in cost) assert.equal(guest.inv[key],cost[key]);
  assert.equal(row.office.helped,0);
  actor.layer='siege';
  ack(send(),true);
  for (const key in cost) assert.equal(guest.inv[key]||0,0);
  assert.equal(row.office.helped,1);
  assert.equal(row.office.extra,1);
  sync();
  assert.deepEqual(Campaign.province(guest,id),row);
  assert(!Campaign.sendGoods(guest,id,ticket).ok);
  assert(guest.worlds.siege._restoredStreets);
  assert.equal(Campaign.collectTribute(guest).tax,0);
  console.log('[PASS] 房客交物含战损石料，离开退款，实扣只结一次，两端城籍一致');
}

// 点击实景面板，走取材、预览、就地批准和旧按钮重按。只替代元素容器，不替代实际事件。
{
  const g = fixture(), id = 'qingyun';
  const w = win(g,id);
  assert(g.resolveSiegePostVictoryChoice('annex'));
  carry(g,Campaign.COSTS.workshop);
  assert(Campaign.manage(g,id,'workshop'));
  const row = Campaign.province(g,id);
  const first = Town.currentRequest(id,row);
  const seek = (root,cls)=>[root,...root.children.flatMap(x=>seek(x))].filter(
    x=>!cls || x.className?.split(' ').includes(cls));
  const previous = globalThis.document;
  try {
    globalThis.document = {createElement:tag=>({tag,children:[],appendChild(child){this.children.push(child);}})};
    g._renderSiegeVictoryBanner = noop;
    const show = cls => {
      const box = document.createElement('div');
      Streets.addTownPanel(g,w,row,box);
      return seek(box,cls);
    };
    reach(g,...Town.MEETING,0);
    const stale = Streets.panelStamp(g,w,row);
    carry(g,first.goods);
    assert.notEqual(Streets.panelStamp(g,w,row),stale);
    assert.equal(show('city-missing').length,0);
    assert.equal(show('city-unit').length,2);
    const give = show('city-offer')[0];
    const held = g.coreOverhaul.pocket;
    g.coreOverhaul.pocket={};
    give.onclick();
    assert.equal(row.office.helped,0);
    assert.deepEqual(g.inv,first.goods);
    g.coreOverhaul.pocket=held;
    give.onclick();
    assert.equal(row.office.helped,1);
    assert.equal(Streets.personAt(id,row,g.day).name,first.name);
    assert.notEqual(Streets.personAt(id,row,g.day+3).name,first.name);
    for (const key in first.goods) assert.equal(g.inv[key]||0,0);
    carry(g,first.goods);
    give.onclick();
    assert.deepEqual(g.inv,first.goods);
    show('city-fork')[1].onclick();
    assert.equal(w.cityPreview,1);
    assert.equal(show('city-submit').length,0);
    const site=Town.CITIES[id].districts[1];
    carry(g,site.cost);
    reach(g,site.x,site.y,0);
    const submit = show('city-submit')[0];
    submit.onclick();
    assert.equal(row.office.active,2);
    assert.equal(row.office.built,2);
    assert.equal(w.cityPreview,null);
    assert.equal(show('city-fork').length,2);
    for(const id in site.cost) assert.equal(g.inv[id]||0,0);
    carry(g,site.cost);
    submit.onclick();
    assert.deepEqual(g.inv,site.cost);
  } finally {
    if(previous===undefined) delete globalThis.document;
    else globalThis.document=previous;
  }
  console.log('[PASS] 居民交付、随身余额、先建精制坊、按钮预览与过期票据');
}

const moveTo=(a,x,y)=>{a.x=(x+.5)*TILE_SIZE;a.y=(y+.5)*TILE_SIZE;};
const templates=new Set();
for (const [id,def] of Object.entries(Tactics.FRONT)) {
  const g=fixture(), w=enter(g,id), b=w.operation.battle;
  const boss=g.enemies.siege.find(e=>e.isBoss);
  const deployed=g.enemies.siege.map(e=>e.x+','+e.y);
  assert.equal(new Set(deployed).size,deployed.length);
  assert(ITEMS[def.prize[0]]);
  const encounters=[];
  g.damagePlayer=(n,opts)=>encounters.push([n,opts.source.typeId]);
  if(id==='cybertianting') moveTo(g.player,22,14);
  if(id==='baigu') boss.hp-=100;
  Campaign.tickCampaign(g,1.25);
  assert.equal(b.phase,'warning');
  const cells=Tactics.strikeCells(w);
  assert(cells.length>0,id);
  templates.add(JSON.stringify(cells));
  for(const [x,y] of cells) assert(!World.isTileBlocked(w,x,y));
  moveTo(g.player,...cells[0]);
  const before=[g.player.x,boss.hp];
  Campaign.tickCampaign(g,def.wind-.1);
  assert.equal(b.phase,'warning');
  assert.equal(encounters.length,0);
  assert.deepEqual([g.player.x,boss.hp],before);
  if(id==='cybertianting') moveTo(boss,...cells[0]);
  Campaign.tickCampaign(g,.11);
  assert.equal(b.phase,'impact');
  if(id==='qingyun') {
    assert(g.player.x<before[0]);
    assert(!World.isTileBlocked(w,Math.floor(g.player.x/TILE_SIZE),Math.floor(g.player.y/TILE_SIZE)));
  } else if(id==='baigu') {
    assert(boss.stunTimer>0);
    assert.equal(boss.hp,before[1]);
  } else assert.deepEqual(encounters,[[def.damage,'siege_hazard']]);
  if(id==='xuantian') assert(!Tactics.merit(w.operation));
  if(id==='cybertianting') assert(boss.vulnerableTimer>0);
  moveTo(g.player,4,14);
  Campaign.tickCampaign(g,.8);
  Campaign.tickCampaign(g,def.pause+.1);
  assert.equal(b.phase,'warning');
  moveTo(g.player,4,17);
  Campaign.tickCampaign(g,def.wind+.1);
  assert.equal(encounters.length,def.damage?1:0);
  if(id==='baigu') assert(boss.hp>before[1]);
  w.victoryClaimed=true;
  assert.equal(Tactics.strikeCells(w).length,0);
  const end=Tactics.snapshot(w.operation);
  Campaign.tickCampaign(g,100);
  assert.deepEqual(Tactics.snapshot(w.operation),end);
}
assert.equal(templates.size,6);
console.log('[PASS] 六种战场实格预警、迎潮击退、穿阵、威胁锁定、截魂、避险与停火');

{
  const g=fixture(),w=enter(g,'mojia');
  use(g,0);use(g,1);use(g,2);use(g,3);
  assert.equal(w.operation.battle.rewired,7);
  assert(Tactics.merit(w.operation));
  g.onSiegeVictoryClaimed(Entities.tryCaptureSiege(g));
  assert(Campaign.province(g,'mojia').distinction);
  const passed=[];
  g._scatterSiegeCargo=(_x,_y,goods)=>passed.push(goods);
  reach(g,...Campaign.VAULTS[2]);
  assert(Entities.lootTombChest(g,vault(g,2)));
  assert(!Entities.lootTombChest(g,vault(g,2)));
  assert.equal(passed.length,1);
  assert.deepEqual(passed[0].at(-1),Tactics.FRONT.mojia.prize);
  const broken=fixture();
  win(broken,'mojia');
  assert(!Campaign.province(broken,'mojia').distinction);
  const early=fixture();
  win(early,'baigu');
  assert(!Campaign.province(early,'baigu').distinction);
  const resets=fixture();
  win(resets,'cybertianting');
  assert(!Campaign.province(resets,'cybertianting').distinction);
  const left=fixture();
  win(left,'chiyan');
  assert(!Campaign.province(left,'chiyan').distinction);
  console.log('[PASS] 保全三座雷塔额外军资只发一次，误拆、提前斩首、星轨失步、中途离圈均失去对应加赏');
}

for(const id of Object.keys(Industry.WORKS)) {
  for(const index of [0,1]) {
    const g=fixture(),w=win(g,id);
    assert(g.resolveSiegePostVictoryChoice('annex'));
    carry(g,Campaign.COSTS.workshop);
    assert(Campaign.manage(g,id,'workshop'));
    help(g,id);
    buildQuarter(g,id,index);
    const row=Campaign.province(g,id), base=cityOf(g,id).tax;
    const job=Industry.plan(id,row,index);
    const route=Streets.deliveryPath(w,index);
    assert(route.length>1,id+' household route');
    for(const [j,[x,y]] of route.entries()) {
      assert(!World.isTileBlocked(w,x,y));
      if(j) assert.equal(Math.abs(x-route[j-1][0])+Math.abs(y-route[j-1][1]),1);
    }
    for(const item in job.cost) assert(ITEMS[item]);
    assert(ITEMS[job.product[0]]);
    const ticket=row.office.seq;
    const order=()=>Campaign.order(g,id,index,ticket,g.day,'order');
    carry(g,job.cost);
    const inv=structuredClone(g.inv);
    const state=ensureCoreOverhaulState(g);
    const held=state.pocket;
    state.pocket={};
    assert(!order().ok);
    state.pocket=held;
    assert.deepEqual(g.inv,inv);
    reach(g,30,13);
    assert.equal(order().reason,'far');
    const site=Town.CITIES[id].districts[index];
    reach(g,site.x,site.y,0);
    assert(order().ok);
    assert(!order().ok);
    for(const item in job.cost) assert.equal(g.inv[item]||0,0);
    const daily=index?0:Math.floor(base/2);
    assert.equal(cityOf(g,id).tax,daily);
    assert(!Campaign.order(g,id,index,row.office.seq,g.day,'claim').ok);
    assert.equal(Town.districtPlan(id,row,1-index,g.day).reason,'in_progress');
    g.exitSiege(false);
    const regular=[row.stock,row.office.reserve,row.office.extra];
    g.day++;
    assert.equal(Campaign.collectTribute(g).tax,daily);
    assert.equal(Campaign.collectTribute(g).tax,0);
    assert.equal(row.industry.steps,1);
    const copy=fixture();
    copy.day=g.day;
    copy.settlements=structuredClone(g.settlements);
    hydrateExtensions(copy,{siege_campaign:JSON.parse(JSON.stringify(serializeExtensions(g).siege_campaign))});
    const saved=Campaign.province(copy,id);
    assert.deepEqual(saved,row);
    for(let day=2;day<=3;day++) {
      copy.day++;
      assert.equal(Campaign.collectTribute(copy).tax,daily);
      assert.equal(Campaign.collectTribute(copy).tax,0);
      assert.equal(saved.industry.steps,day);
      assert.deepEqual([saved.stock,saved.office.reserve,saved.office.extra],regular);
    }
    assert(Industry.ready(saved));
    assert.equal(cityOf(copy,id).tax,base);
    const visit=enter(copy,id,true);
    const mark=Campaign.waypoints(copy).find(m=>m[3]==='district' && m[4]===index);
    assert(mark[2].includes('取货'));
    visitMark(copy,mark);
    const drops=[];
    copy._scatterSiegeCargo=(_x,_y,goods)=>drops.push(...goods);
    const cmd=getNetCommand('siege:industry');
    const input={id,index,seq:saved.office.seq,day:copy.day,action:'claim',run:copy.siegeBattleId};
    assert(!cmd.executeHost(copy,input,{isRemoteGuest:true}).ok);
    assert(!cmd.executeHost(copy,{...input,run:'stale'},{}).ok);
    assert(cmd.executeHost(copy,input,{}).ok);
    assert(!cmd.executeHost(copy,input,{}).ok);
    assert.deepEqual(drops,[job.product]);
    assert.equal(saved.industry.aid,index);
    assert.equal(saved.industry.kind,0);
    assert.equal(saved.industry.homes,1-index);
    assert.equal(cityOf(copy,id).tax,index?base:Math.round(base*1.1));
    assert(visit.victoryClaimed);
    if(index) {
      copy.exitSiege(false);
      const other=id==='qingyun'?'xuantian':'qingyun';
      const battle=enter(copy,other);
      const units=copy.enemies.siege;
      const ord=copy.siegeBattleId;
      const chief=units.find(e=>e.isBoss),hp=chief.hp;
      assert(Campaign.helpFrom(copy).includes(id));
      assert(!Campaign.callAid(copy,id,'old').ok);
      assert(!getNetCommand('siege:support').executeHost(copy,{id,run:ord},{isRemoteGuest:true}).ok);
      if(id==='baigu') {
        assert.equal(Campaign.callAid(copy,id,ord).reason,'no_target');
        copy.player.hp=10;
      }
      assert.equal(saved.industry.aid,1);
      assert(Campaign.callAid(copy,id,ord).ok);
      assert(!Campaign.callAid(copy,id,ord).ok);
      assert.equal(saved.industry.aid,0);
      assert.equal(battle.operation.battle.support,id);
      if(id==='qingyun') assert.equal(battle.operation.battle.ward,2);
      if(id==='xuantian') assert(chief.hp<hp);
      if(id==='mojia') assert(battle.tiles.flat().some(t=>t.building?.cd>=18));
      if(id==='chiyan') assert(battle.tiles.flat().some(t=>t.building?.id==='fortress_gate' && t.building.hp<t.building.maxHp));
      if(id==='baigu') assert.equal(copy.player.hp,40);
      if(id==='cybertianting') assert(units.every(e=>e.stunTimer>0));
      copy.exitSiege(false);
      assert.equal(saved.industry.aid,0);
    }
  }
  console.log('[PASS] '+id+' · 两类实付工单、送货路线、三日停产让税、跨日重载、防重领、跨城调援');
}

{
  const host=fixture(), guest=fixture(), late=fixture(), id='xuantian';
  const channel=getSyncChannel('siege_campaign');
  const init=(g,playerId)=>{
    g.isHost=playerId==='host';
    g.multiplayer={connected:true,isHost:g.isHost,playerId,hostId:'host',remotePlayersById:{},remotePlayers:[]};
    g._coopSaveIsolated=!g.isHost;
  };
  init(host,'host'); init(guest,'guest'); init(late,'late');
  const field=enter(host,id);
  const packet=()=>structuredClone(channel.serializeHost(host));
  const open=g=>{
    channel.hydrateGuest(g,packet());
    assert(g.startSiege(cityOf(g,id),0));
    return g.worlds.siege;
  };
  const matched=open(guest);
  Campaign.tickCampaign(host,1.3);
  const telegraph=packet();
  channel.hydrateGuest(guest,telegraph);
  assert.equal(matched.operation.battle.phase,'warning');
  const area=Tactics.strikeCells(field);
  assert.deepEqual(Tactics.strikeCells(matched),area);
  moveTo(guest.player,...area[1]);
  moveTo(host.player,...area[1]);
  Campaign.tickCampaign(guest,4);
  assert.equal(guest.player.hp,100);
  Campaign.tickCampaign(host,Tactics.FRONT[id].wind+.01);
  const burst=packet();
  assert(host.player.hp<100 && host.player.hp>0);
  assert.equal(guest.player.hp,100);
  assert.equal(burst.battle.field[6],1);
  const invalid=structuredClone(burst);
  invalid.battle.field[3]=5;
  channel.hydrateGuest(guest,invalid);
  assert.equal(matched.operation.battle.phase,'warning');
  assert.equal(guest.player.hp,100);
  channel.hydrateGuest(guest,burst);
  assert.equal(guest.player.hp,host.player.hp);
  guest.player.invuln=0;
  channel.hydrateGuest(guest,burst);
  channel.hydrateGuest(guest,telegraph);
  channel.hydrateGuest(guest,burst);
  assert.equal(guest.player.hp,host.player.hp);
  const joined=open(late);
  moveTo(late.player,...area[1]);
  assert.equal(joined.operation.battle.phase,'impact');
  channel.hydrateGuest(late,burst);
  assert.equal(late.player.hp,100);
  assert(Tactics.support(host,field,'mojia',noop));
  Campaign.tickCampaign(host,.71);
  const outage=packet();
  channel.hydrateGuest(guest,outage);
  assert(matched.operation.battle.silence>17 && matched.operation.battle.silence<18);
  assert(matched.tiles.flat().some(t=>t.building?.hostile && t.building.cd>17));
  guest.isHost=guest.multiplayer.isHost=true;
  channel.onHostMigrate(guest,true);
  assert(guest._coopSaveIsolated);
  Campaign.tickCampaign(guest,3);
  assert.equal(matched.operation.battle.turn,2);
  assert(matched.operation.battle.silence<15);
  assert(!Tactics.support(guest,matched,'qingyun',noop));
  console.log('[PASS] 真实受击、双端同格、迟入不补伤、重复预警免伤、锁塔倒计时与中途换主');
}

{
  const g=fixture(),id='qingyun',w=win(g,id);
  assert(g.resolveSiegePostVictoryChoice('annex'));
  carry(g,Campaign.COSTS.workshop);
  assert(Campaign.manage(g,id,'workshop'));
  help(g,id);
  buildQuarter(g,id,0);
  const row=Campaign.province(g,id);
  const mark=Campaign.waypoints(g).find(p=>p[3]==='district' && p[4]===0);
  visitMark(g,mark);
  const job=Industry.plan(id,row,0), [item,n]=job.product;
  const prior=globalThis.document;
  const cargo=(game,layer)=>game.lootDrops.filter(d=>d.itemId===item && d.layer===layer).reduce((v,d)=>v+d.qty,0);
  const find=(el,cls)=>[el,...el.children.flatMap(e=>find(e))].filter(x=>!cls || x.className?.split(' ').includes(cls));
  try {
    globalThis.document={createElement:tag=>({tag,children:[],appendChild(child){this.children.push(child);}})};
    g._renderSiegeVictoryBanner=noop;
    const show=cls=>{
      const root=document.createElement('div');
      Streets.addTownPanel(g,w,row,root);
      return find(root,cls);
    };
    assert(show('city-missing').length>0);
    const submit=show('city-contract')[0];
    submit.onclick();
    assert(!row.industry.kind);
    carry(g,job.cost);
    assert.equal(show('city-missing').length,0);
    submit.onclick();
    assert(Industry.working(row));
    assert(show('city-flavor').some(el=>el.textContent.includes('常产暂停')));
    assert.equal(show('city-contract').length,0);
    for(const key in job.cost) assert.equal(g.inv[key]||0,0);
    for(let i=0;i<3;i++) { g.day++; Campaign.collectTribute(g); }
    assert(Industry.ready(row));
    assert(show('city-flavor').some(el=>el.textContent.includes('日产')));
    const collect=show('city-contract')[0];
    assert(collect.textContent.includes('领货'));
    assert.equal(cargo(g,'siege'),0);
    g.addItem=()=>false;
    collect.onclick(); collect.onclick();
    assert.equal(cargo(g,'siege'),n);
    assert.equal(row.industry.homes,1);
    assert(!row.industry.kind);
    assert.equal(g.inv[item]||0,0);
  } finally {
    if(prior===undefined) delete globalThis.document;
    else globalThis.document=prior;
  }
  const save=serializeExtensions(g);
  const copy=fixture();
  copy.day=g.day;
  copy.settlements=structuredClone(g.settlements);
  hydrateExtensions(copy,{ground_goods:save.ground_goods,siege_campaign:save.siege_campaign});
  assert.equal(cargo(copy,'surface'),n);
  assert.equal(cargo(copy,'siege'),0);
  assert.equal(Campaign.province(copy,id).industry.kind,0);
  g.exitSiege(false);
  assert.equal(cargo(g,'surface'),n);
  assert.equal(cargo(g,'siege'),0);
  assert.equal(Industry.normalizeBatch({kind:2,aid:12,levies:0,homes:-1,day:1,steps:3},row.office).kind,0);
  assert.equal(Industry.normalizeBatch({kind:1,aid:12,levies:0,day:1,steps:3},row.office).aid,0);
  assert.equal(Industry.normalizeBatch({kind:1,aid:12,levies:4,day:1,steps:3},row.office).aid,2);
  console.log('[PASS] 实际工单控件、缺料拒交、停复产、公示税额、未拾货随班师和存档保留');
}

for(const [id,num] of [['baigu',0],['baigu',1],['cybertianting',0],['cybertianting',1]]) {
  const g=fixture(),guest=fixture();
  g.multiplayer={connected:true,isHost:true,playerId:'host',hostId:'host',remotePlayersById:{},remotePlayers:[]};
  guest.multiplayer={connected:true,isHost:false,playerId:'guest',hostId:'host',remotePlayersById:{},remotePlayers:[]};
  guest.isHost=false;
  const w=enter(g,id);
  const channel=getSyncChannel('siege_campaign');
  const sync=()=>channel.hydrateGuest(guest,structuredClone(channel.serializeHost(g)));
  sync();
  assert(guest.startSiege(cityOf(guest,id),0));
  const def=Tactics.FRONT[id],sky=id==='cybertianting';
  const [x,y]=Tactics.sidePosts(w).find(p=>p[2]===num);
  reach(g,x,y,0);
  if(num && !sky) {
    Campaign.tickCampaign(g,1.3);
    Campaign.tickCampaign(g,def.wind+.02);
    assert.equal(w.operation.bypass,0);
    Campaign.tickCampaign(g,.7);
    Campaign.tickCampaign(g,def.pause+.02);
  } else Campaign.tickCampaign(g,1.3);
  assert.equal(w.operation.battle.phase,'warning');
  assert(Tactics.strikeCells(w).some(([a,b])=>x===a&&y===b));
  sync();
  if(sky) reach(g,x-3,y,0);
  Campaign.tickCampaign(g,def.wind+.1);
  assert.equal(g.player.hp,100);
  assert.equal(w.operation.bypass,1<<num);
  assert.equal(w.operation.bits,0);
  assert.equal(Tactics.sidePosts(w).length,1);
  assert.equal(w.operation.battle.missed,false);
  sync();
  const [ax,ay]=Campaign.CITIES[id].sites[sky?0:num];
  reach(g,ax,ay,0);
  reach(guest,ax,ay,0);
  assert.equal(guest.worlds.siege.operation.bypass,1<<num);
  assert(!w.tiles[sky?num?22:7:num?23:6][sky?19:18].building);
  assert(w.tiles[14][sky?19:18].building?.hostile);
  assert(Campaign.campaignWon(w.operation)===false);
}
console.log('[PASS] 南北引魂破栅、锁锚闪避架桥，四条侧路双端实地抵达，主门和主目标未跳过');
