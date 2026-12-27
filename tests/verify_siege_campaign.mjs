import assert from 'node:assert/strict';
import { LingShuGame } from '../js/game.js';
import { ITEMS, INITIAL_SETTLEMENTS, TILE_SIZE } from '../js/config.js';
import * as Campaign from '../js/siegeCampaign.js';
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
