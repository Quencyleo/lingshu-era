// In-memory relay exercises production command dispatch, acknowledgements, snapshots and migration.
import assert from 'node:assert/strict';
import * as World from '../js/world.js';
import { LingShuGame } from '../js/game.js';
import * as Multiplayer from '../js/multiplayer.js';
import * as Net from '../js/netAuthority.js';
import * as Depth from '../js/worldDepthAndAi.js';
import * as Research from '../js/researchSystem.js';
import * as Registry from '../js/coreRegistry.js';
import * as Economy from '../js/farmEconomy.js';
import * as Fusion from '../js/sandboxFusion.js';
import * as Fortress from '../js/dwarfFortress.js';
import * as Entities from '../js/entities.js';
import { TECHS, RECIPES } from '../js/config.js';

const messages = [];
function peer(id) {
  const isHost = id === 'host';
  const game = {
    isHost, _coopSaveIsolated: !isHost, day: 3, era: 0, elapsed: 0,
    activeLayer: 'surface', worlds: { surface: World.createSurfaceWorld(2026) },
    player: { x: isHost ? 2000 : 2700, y: 2600, hp: 50, maxHp: 150, weapon: isHost ? 'wood_sword' : 'steel_sword' },
    inv: { wood: 200, stone: 200, iron: 200, copper: 200, spirit_stone: 200, iron_ore: 3, rice: 10 },
    stats: {}, unlockedTechs: [], effects: [], beasts: [], disciples: [], farmEconomy: Economy.createEconomyState(),
    multiplayer: {
      connected: true, isHost, playerId: id, hostId: 'host', remotePlayers: [],
      sendAuthorityAction(kind, payload) {
        messages.push({ playerId: this.playerId, kind, payload: structuredClone(payload) });
        return true;
      },
    },
  };
  Net.initNetAuthority(game);
  Research.ensureResearchState(game);
  Depth.ensureWorldDepthState(game);
  return game;
}
const host = peer('host'), guest = peer('guest');
function relay() {
  let ack;
  while (messages.length) {
    const msg = messages.shift();
    switch (msg.kind) {
      case 'coop_rpc_req': Net.handleIncomingRpcReq(host, msg); break;
      case 'coop_rpc_ack':
        ack = Net.handleIncomingRpcAck(guest, msg);
        assert.equal(Net.handleIncomingRpcAck(guest, msg).ok, false, 'duplicate ack ignored');
        break;
      case 'coop_state_sync': Net.handleIncomingStateSync(guest, msg); break;
    }
  }
  return ack;
}
function send(cmd, args) {
  const req = Registry.dispatchNetCommand(guest, cmd, args);
  if (!req.pending) return req;
  return relay();
}
const start = structuredClone(host.inv);
assert.equal(send('wonder:upgrade_sanctuary', { landmarkId: 'sword_tomb' }).ok, true);
assert.deepEqual(host.inv, start);
assert.equal(guest.inv.iron, 184);
assert.equal(guest.worldDepth.tiers.sword_tomb, 1);
assert.equal(send('wonder:teleport', { landmarkId: 'sect_home' }).ok, true);
assert.equal(host.player.x, 2000);
assert.notEqual(guest.player.x, 2700);
assert.equal(send('wonder:trigger_rite', { landmarkId: 'sword_tomb' }).ok, true);
assert.equal(guest.worldDepth.weaponSwordSouls.steel_sword, 1);
assert.deepEqual(host.worldDepth.weaponSwordSouls, {});
assert.equal(guest.inv.spirit_stone, 197);
assert.equal(send('wonder:trigger_rite', { landmarkId: 'sword_tomb' }).ok, false);
assert.equal(guest.inv.spirit_stone, 197);
for (const id of ['peach_tree', 'volcano_forge']) {
  host.worldDepth.tiers[id] = guest.worldDepth.tiers[id] = 1;
  assert.equal(send('wonder:trigger_rite', { landmarkId: id }).ok, true);
}
assert.equal(host.player.hp, 50);
assert.equal(guest.player.hp, 150);
assert.equal(guest.inv.peach_elixir, 1);
assert.equal(guest.inv.iron_ore, 0);
assert.equal(guest.worldDepth.reforgeTokens, 1);
assert.equal(host.equipAffixes, undefined);
assert.deepEqual(host.inv, start);
const before = structuredClone(guest.inv);
assert.equal(Depth.upgradeWonderSanctuary(guest, 'jade_pavilion').pending, true);
host.worldDepth.tiers.jade_pavilion = 1;
assert.equal(relay().ok, false, 'tier changed during request');
assert.deepEqual(guest.inv, before);
assert.deepEqual(host.inv, start);
const techId = TECHS[0].id;
assert.equal(send('research:select', { techId }).ok, true);
assert.equal(guest.research.activeTechId, techId);
assert.equal(Research.contributeResearchWork(guest, 'research_bench', 99999).ok, false);
assert.deepEqual(guest.unlockedTechs, []);
for (const g of [host, guest]) {
  World.getTile(g.worlds.surface, 44, 44).building = { id: 'research_bench' };
}
Object.assign(guest.player, { x: 1424, y: 1424 });
host.multiplayer.remotePlayers = [{ ...guest.player, playerId: 'guest', layer: 'surface' }];
assert.equal(Research.startPlayerResearchAtBench(guest, 44, 44).ok, true);
relay();
Research.updateResearchSystem(host, 0.5);
assert.ok(host.research.progress[techId] > 0);
Research.stopPlayerResearch(guest);
relay();
const partial = host.research.progress[techId];
Research.updateResearchSystem(host, 0.5);
assert.equal(host.research.progress[techId], partial);
const late = peer('late');
assert.equal(Net.applyGuestFullSnapshot(late, Net.buildHostFullSnapshot(host)).ok, true);
assert.equal(late.research.activeTechId, techId);
assert.ok(late.research.progress[techId] > 0);
assert.equal(late.worldDepth.tiers.sword_tomb, 1);
assert.equal(late.worldDepth.reforgeTokens, 0);
assert.deepEqual(late.worldDepth.weaponSwordSouls, {});
Research.contributeResearchWork(host, 'research_bench', 99999);
Net.flushDirtySyncChannels(host, { force: true });
relay();
assert.equal(guest.research.activeTechId, null);
assert.ok(guest.unlockedTechs.includes(techId));
assert.equal(guest.worldDepth.weaponSwordSouls.steel_sword, 1);
assert.equal(guest.worldDepth.reforgeTokens, 1);
console.log('[PASS] Wonder escrow, actor effects, shared research, snapshots and duplicate delivery');


function flush() {
  Net.flushDirtySyncChannels(host, { force: true });
  relay();
}
host.worldDepth.tiers.abyss_stele = guest.worldDepth.tiers.abyss_stele = 1;
guest.player.cult = host.player.cult = 0;
assert.equal(send('wonder:trigger_rite', { landmarkId: 'abyss_stele' }).ok, true);
const guardian = host.enemies.surface.pop();
Depth.updateWonderSanctuaries(host, 0);
assert.equal(host.worldDepth.activeTrials.length, 1, 'missing guardian does not count as a kill');
host.enemies.surface.push(guardian);
guardian.hp = 0;
Depth.updateWonderSanctuaries(host, 0);
assert.deepEqual(host.inv, start);
assert.equal(host.player.cult, 0);
flush();
assert.equal(guest.worldDepth.activeTrials[0].defeated, true);
guest.multiplayer.playerId = 'other';
assert.equal(send('wonder:claim_trial', { enemyId: guardian.id }).ok, false);
guest.multiplayer.playerId = 'guest';
Depth.updateWonderSanctuaries(guest, 0);
assert.equal(relay().ok, true);
assert.equal(guest.inv.realm_core, 1);
assert.equal(guest.inv.boss_core_bronze, 1);
assert.ok(guest.player.cult > 0);
assert.equal(host.worldDepth.activeTrials.length, 0);
assert.equal(send('wonder:claim_trial', { enemyId: guardian.id }).ok, false);
assert.equal(guest.inv.realm_core, 1);
console.log('[PASS] Trial payout requires a defeat, belongs to its initiator and settles once');

const offer = Economy.generateDailyOffers(host)[0];
flush();
assert.equal(send('economy:accept_contract', { offerId: offer.id }).ok, true);
assert.equal(send('economy:settle_contract', { offerId: offer.id }).ok, false, 'legacy stock is not eligible');
function produce(itemId, quantity, source, harvestedDay, quality = 'normal') {
  guest.inv[itemId] = (guest.inv[itemId] || 0) + quantity;
  guest.farmEconomy.ledger.push({ batchId: 'batch:' + guest.farmEconomy.nextBatch++,
    itemId, quantity, source, harvestedDay, quality });
}
produce(offer.itemId, offer.quantity, offer.source, 2, offer.minQuality);
assert.equal(send('economy:settle_contract', { offerId: offer.id }).ok, false, 'old lots are ineligible');
produce(offer.itemId, offer.quantity, offer.source, 3, offer.minQuality);
const qty = guest.inv[offer.itemId];
const settlement = send('economy:settle_contract', { offerId: offer.id });
assert.equal(settlement.ok, true, JSON.stringify(settlement));
assert.equal(guest.inv.credits, offer.payout);
assert.equal(guest.inv[offer.itemId], qty - offer.quantity);
assert.equal(host.farmEconomy.offers[0].status, 'settled');
assert.equal(send('economy:settle_contract', { offerId: offer.id }).ok, false);
assert.deepEqual(host.inv, start);
produce('rice', 2, 'farm', 3, 'gold');
assert.equal(send('economy:shipping_add', { itemId: 'rice', quantity: 2, quality: 'gold' }).ok, true);
assert.equal(host.farmEconomy.shippingBin.length, 0);
assert.equal(guest.farmEconomy.shippingBin.length, 1);
assert.equal(send('economy:shipping_remove', { index: 0 }).ok, true);
assert.equal(send('economy:shipping_add', { itemId: 'rice', quantity: 2, quality: 'gold' }).ok, true);
const rice = guest.inv.rice;
host.day = guest.day = 4;
flush();
assert.equal(guest.inv.rice, rice - 2);
assert.ok(guest.inv.credits > offer.payout);
const paid = guest.inv.credits;
flush();
assert.equal(guest.inv.credits, paid);
assert.deepEqual(host.inv, start);
console.log('[PASS] Contract provenance, guest payout and day-based private shipping');

const cow = Entities.createBeast('spirit_cow', 2112, 2132, true);
Object.assign(cow, { hunger: 30, hp: 20, ageStage: 'adult' });
host.beasts.push(cow);
flush();
assert.equal(guest.beasts[0].id, cow.id);
assert.equal(send('ranching:feed', { beastId: cow.id, foodId: 'rice', tamed: true }).ok, true);
assert.equal(guest.inv.rice, rice - 3);
assert.equal(guest.beasts[0].hunger, 65);
assert.equal(host.inv.rice, start.rice);
const slaughter = send('ranching:slaughter', { beastId: cow.id });
assert.equal(slaughter.ok, true, JSON.stringify(slaughter));
assert.equal(guest.inv[slaughter.carcassId], 1);
assert.equal(guest.beasts.length, 0);
assert.deepEqual(host.inv, start);
console.log('[PASS] Feeding and slaughter use the acting player wallet, herd changes converge');

const sw = host.worlds.surface;
const shop = World.getTile(sw, 43, 44);
shop.building = { id: 'alchemy_stove', hp: 100, maxHp: 100 };
World.syncBuildingIndexForTile(sw, shop);
host.disciples = [{ id: 'd1', hp: 100, workPriorities: { craft: 1 } }];
host.hasTech = () => true;
host.timeOfDay = 12;
const recipe = RECIPES.find(r => r.id === 'cook_meal');
const bill = send('fusion:add_bill', { recipeId: recipe.id, mode: 'count', target: 1 });
assert.equal(bill.ok, true, JSON.stringify(bill));
assert.equal(guest.sandboxFusion.bills[0].shared, true);
Fusion.updateSandboxFusion(host, 5.1);
assert.deepEqual(host.inv, start);
Object.assign(host.coopTreasury.items, recipe.in);
Fusion.updateSandboxFusion(host, 5.1);
assert.equal(host.coopTreasury.items.spirit_meal, recipe.out.spirit_meal);
assert.deepEqual(host.inv, start);
flush();
assert.equal(guest.sandboxFusion.bills[0].remaining, 0);
const ownBill = Fusion.addWorkBill(host, recipe.id, { target: 3 });
assert.equal(send('fusion:remove_bill', { billId: ownBill.bill.id }).ok, false);
const toolId = Fusion.UPGRADEABLE_TOOLS[0];
guest.inv.credits = 1000;
const beforeUpgrade = structuredClone(guest.inv);
assert.equal(Registry.dispatchNetCommand(guest, 'fusion:upgrade_tool', { toolId }).pending, true);
host.sandboxFusion.toolTiers[toolId] = 2;
assert.equal(relay().ok, false);
assert.deepEqual(guest.inv, beforeUpgrade);
flush();
assert.equal(guest.sandboxFusion.toolTiers[toolId], 2);
host.ownedEquip = ['jade_pendant', 'wind_wheels'];
guest.ownedEquip = ['jade_pendant'];
assert.equal(send('fusion:fuse_relic', { fusedId: 'azure_gale_pendant' }).ok, false);
guest.ownedEquip.push('wind_wheels');
assert.equal(send('fusion:fuse_relic', { fusedId: 'azure_gale_pendant' }).ok, true);
assert.ok(guest.sandboxFusion.fusedRelics.includes('azure_gale_pendant'));
assert.equal(guest.inv.credits, 820);
const perishable = Fusion.PERISHABLE_ITEMS[0];
guest.inv[perishable] = 3;
host.sandboxFusion.freshness[perishable] = 37;
guest.sandboxFusion.freshness[perishable] = 20;
assert.equal(send('fusion:compost', { itemId: perishable, qty: 1 }).ok, true);
assert.equal(guest.inv.fertilizer, 2);
assert.equal(host.sandboxFusion.freshness[perishable], 37);
assert.equal(guest.sandboxFusion.freshness[perishable], 45);
assert.deepEqual(host.inv, start);
console.log('[PASS] Stale tool costs refund, relics require personal ownership, freshness stays private');
const stair = World.getTile(sw, 41, 44);
stair.building = { id: 'spiral_stair', hp: 300 };
World.syncBuildingIndexForTile(sw, stair);
const originalHostPos = [host.player.x, host.player.y];
assert.equal(Fortress.switchCavernDepth(guest, -3).reason, 'host_only');
assert.equal(Fortress.requestDepthTravel(guest, -3).pending, true);
assert.equal(relay().ok, true);
assert.equal(host.activeLayer, 'surface');
assert.deepEqual([host.player.x, host.player.y], originalHostPos);
assert.equal(guest.activeLayer, 'cavern_z3');
const z3 = host.worlds.cavern_z3;
const vein = z3.tiles.flat().find(t => t.resource?.type === 'adamantine_vein');
const mine = { layer: 'cavern_z3', tx: vein.x, ty: vein.y };
assert.equal(send('fortress:harvest_depth', mine).ok, false);
Object.assign(host.multiplayer.remotePlayers[0], { x: vein.x * 32 + 16, y: vein.y * 32 + 16, layer: 'cavern_z3' });
const reserves = vein.resource.reserves;
const harvest = send('fortress:harvest_depth', mine);
assert.equal(harvest.ok, true, JSON.stringify(harvest));
assert.equal(guest.inv.adamantine_ore, 2);
assert.equal(host.inv.adamantine_ore, undefined);
assert.equal(guest.worlds.cavern_z3.tiles[vein.y][vein.x].resource.reserves, reserves - 2);
assert.equal(guest.activeDepth, -3);
console.log('[PASS] Stair traversal and deep mining move and reward only the right guest');
z3.tiles[12][13].ground = 'lava';
Object.assign(z3.tiles[12][12], { ground: 'basalt', rock: null, building: { id: 'magma_smelter', hp: 320 } });
const magma = send('fortress:craft_magma', { layer: 'cavern_z3', tx: 12, ty: 12, recipeId: 'smelt_adamantine_bar' });
assert.equal(magma.ok, true, JSON.stringify(magma));
assert.equal(z3.tiles[12][12].building.queue[0].shared, true);
assert.equal(guest.worlds.cavern_z3.tiles[12][12].building.queue[0].shared, true);
assert.equal(Net.applyGuestFullSnapshot(late, Net.buildHostFullSnapshot(host)).ok, true);
assert.equal(late.worlds.cavern_z3.tiles[12][12].building.queue[0].shared, true);
assert.equal(late.activeLayer, 'surface');
assert.equal(late.sandboxFusion.bills.some(b => b.id === ownBill.bill.id), false);
host.inv.adamantine_ore = 50;
Fortress.updateMagmaWorkshops(host, 15);
assert.equal(host.inv.adamantine_ore, 50);
host.coopTreasury.items.adamantine_ore = 50;
Fortress.updateMagmaWorkshops(host, 15);
assert.equal(host.coopTreasury.items.adamantine_bar, 1);
assert.equal(host.inv.adamantine_bar, undefined);
assert.equal(host.inv.adamantine_ore, 50);
flush();
assert.equal(guest.coopTreasury.items.adamantine_bar, 1);
console.log('[PASS] Deferred co-op production uses shared stock and leaves private orders alone');

assert.equal(guest.worlds.cavern_z3.tiles[12][12].building.queue.length, 0);
assert.equal(send('fortress:travel', { from: -3, targetZ: 0 }).ok, true);
assert.equal(guest.activeLayer, 'surface');
const supply = guest.inv.wood;
assert.equal(Registry.dispatchNetCommand(guest, 'treasury:deposit', { itemId: 'wood', qty: 4 }).pending, true);
messages[0].payload.args._escrowSummary[0].quantity = 1;
assert.equal(relay().reason, 'escrow_mismatch');
assert.equal(guest.inv.wood, supply);
assert.equal(host.coopTreasury.items.wood || 0, 0);
assert.equal(Registry.dispatchNetCommand(guest, 'treasury:deposit', { itemId: 'wood', qty: 4 }).pending, true);
messages.length = 0;
Object.assign(guest.multiplayer, { isHost: true, hostId: 'guest' });
Net.onHostMigrated(guest, { wasHost: false, isNowHost: true, prevHostId: 'host' });
assert.equal(guest.inv.wood, supply);
assert.equal(guest._coopSaveIsolated, true);
Fortress.ensureFortressState(guest);
assert.equal(guest.worlds.cavern_z3.tiles[vein.y][vein.x].resource.reserves, reserves - 2);
assert.equal(guest.coopTreasury.items.adamantine_bar, 1);
console.log('[PASS] Partial payments and pending requests refund on failure, depth and treasury survive migration');


const gameHost = peer('host'), packets = [];
gameHost.multiplayer = null;
const mp = Multiplayer.initMultiplayer(gameHost);
Object.assign(mp, {
  connected: true, isHost: true, playerId: 'host', hostId: 'host', worldSeed: gameHost.worlds.surface.seed,
  _ws: { readyState: 1, send(frame) { packets.push(JSON.parse(frame)); } },
});
mp.remotePlayers=[{playerId:'guest',layer:'surface',x:42.5*32,y:41.5*32,hp:90}];
for (const paused of [false, true]) {
  gameHost.paused = paused;
  const x = paused ? 43 : 42, y = 41;
  Object.assign(World.getTile(gameHost.worlds.surface, x, y), {
    tilled: true, soilQuality: 'normal', moisture: 0.6, watered: true, crop: null,
  });
  Multiplayer.handleIncomingCoopMessage(gameHost, {
    type: 'action', playerId: 'guest', kind: 'coop_rpc_req', payload: {
      reqId: 'fert-' + x, cmdId: 'farming:fertilize', fromPlayerId: 'guest',
      args: { tx: x, ty: y, cycleId: 1, fertId: 'fertilizer', _escrowSummary: [{ itemId: 'fertilizer', quantity: 1 }] },
    },
  });
  assert.ok(packets.some(p => p.kind === 'coop_rpc_ack' && p.payload.reqId === 'fert-' + x && p.payload.ok));
  assert.ok(packets.some(p => p.kind === 'tile_mutate' && p.payload.tx === x && p.payload.soilQuality === 'silver'),
    'host publishes the change before the next full snapshot');
}
assert.equal(gameHost.inv.fertilizer, undefined);
console.log('[PASS] Production message handler publishes guest-triggered tile changes, including while paused');

const staleGuest = peer('replay');
const latest = Net.buildHostFullSnapshot(host);
const earlier = structuredClone(latest);
earlier.rev--;
earlier.channels.world_depth.tiers.sword_tomb = 0;
assert.equal(Net.handleIncomingHostSnapshot(staleGuest, { playerId: 'host', payload: latest }).ok, true);
assert.equal(Net.handleIncomingHostSnapshot(staleGuest, { playerId: 'host', payload: earlier }).reason, 'stale_snapshot');
assert.equal(staleGuest.worldDepth.tiers.sword_tomb, 1);
const update = (rev, n) => Net.handleIncomingStateSync(staleGuest, {
  playerId: 'host', payload: { rev, channels: { coop_treasury: { items: { wood: n }, rev, logs: [] } } },
});
update(3, 3);
update(2, 2);
assert.equal(staleGuest.coopTreasury.items.wood, 3);
Net.onHostMigrated(staleGuest, { wasHost: false, isNowHost: false, prevHostId: 'host' });
update(1, 5);
assert.equal(staleGuest.coopTreasury.items.wood, 5);
console.log('[PASS] Older snapshots and state messages cannot undo newer progress, host changes reset revisions');


// Exercise the actual game rollback and room teardown, with rendering disabled.
function sessionGame() {
  const game = Object.assign(Object.create(LingShuGame.prototype), {
    running: true, isHost: true, day: 31, activeLayer: 'surface', inv: { wood: 9 },
    worlds: { surface: { seed: 77 } }, player: { x: 123, hp: 90 },
    enemies: { surface: [], cavern: [], cavern_z3: [{ id: 'deep' }] },
    research: { activeTechId: 'agriculture' }, worldDepth: { tiers: { sword_tomb: 2 } },
    _coopSaveIsolated: false, activeSaveSlot: 'autosave', toast() {}, syncBackpack() {},
  });
  Multiplayer.initMultiplayer(game);
  Net.initNetAuthority(game);
  return game;
}
for (const promoted of [false, true]) {
  const game = sessionGame();
  const mp = game.multiplayer;
  mp._stashedSoloState = game._captureRuntimeRollbackSnapshot();
  Object.assign(mp, { active: true, connected: true, roomCode: 'REVIEW', playerId: 'guest', hostId: 'host', isHost: false });
  Object.assign(game, { day: 1, worlds: { surface: { seed: 88 } }, inv: { wood: 100 }, player: { x: 999 },
    _netAuthority: null, _coopSaveIsolated: true, _isCoopIsolatedWorld: true, _inCoopIsolatedWorld: true,
    isHost: false, enemies: {}, research: {}, worldDepth: {} });
  Net.initNetAuthority(game);
  if (promoted) {
    mp.isHost = true;
    mp.hostId = 'guest';
    game._isCoopIsolatedWorld = game._inCoopIsolatedWorld = false;
    Net.onHostMigrated(game, { prevHostId: 'host', isNowHost: true, wasHost: false });
  }
  assert.equal((await game.quickSaveF5()).blocked, 'coop_guest_isolated');
  Multiplayer.leaveRoom(game, { silent: true });
  assert.equal(game.worlds.surface.seed, 77, 'leave restores original world before clearing stash');
  assert.equal(game.day, 31);
  assert.equal(game.inv.wood, 9);
  assert.equal(game.player.x, 123);
  assert.equal(game.research.activeTechId, 'agriculture');
  assert.equal(game.worldDepth.tiers.sword_tomb, 2);
  assert.equal(game.enemies.cavern_z3[0].id, 'deep');
  assert.equal(game._coopSaveIsolated, false);
  assert.equal(mp._stashedSoloState, null);
  assert.equal(mp._rpcEscrow, game._netAuthority.escrow);
}
const titleGame = sessionGame();
titleGame._coopSaveIsolated = true;
Object.assign(titleGame.multiplayer, { active: true, connected: true, roomCode: 'TITLE', isHost: false,
  playerId: 'guest', hostId: 'host', sendAuthorityAction: () => true });
titleGame.isHost = false;
const deposit = Registry.dispatchNetCommand(titleGame, 'treasury:deposit', { itemId: 'wood', qty: 3 });
assert.ok(deposit.pending);
Multiplayer.leaveRoom(titleGame, { silent: true });
assert.equal(titleGame.inv.wood, 9);
assert.equal(titleGame._netAuthority.pendingRpcs.size, 0);
assert.equal(titleGame._coopSaveIsolated, true);
assert.equal(Net.isAuthoritativeHost(titleGame), true);
assert.equal((await titleGame.quickSaveF5()).blocked, 'coop_guest_isolated');
assert.equal((await titleGame.saveGame('autosave', { auto: true })).blocked, 'coop_guest_isolated');
console.log('[PASS] Manual leave, promoted host leave and title-only sessions protect solo state');

assert.equal((await titleGame.saveGame('autosave_backup', { silent: true })).blocked, 'coop_guest_isolated');
for (const failure of ['denied', 'exhausted', 'full']) {
  const game = sessionGame();
  game._WebSocketCtor = class { close() {} };
  assert.ok(Multiplayer.joinRoom(game, 'REVIEW', 'Test').ok);
  const mp = game.multiplayer;
  const socket = mp._ws;
  mp._stashedSoloState = game._captureRuntimeRollbackSnapshot();
  game.day = 2;
  game._coopSaveIsolated = true;
  game.isHost = false;
  mp._welcomed = true;
  if (failure === 'full') Multiplayer.handleIncomingCoopMessage(game, { type: 'error', code: 'ROOM_FULL' });
  else {
    if (failure === 'exhausted') mp._reconnectAttempts = 100;
    socket.onclose({ code: failure === 'denied' ? 1008 : 1006 });
  }
  assert.equal(game.day, 31, failure);
  assert.equal(game.isHost, true);
  assert.equal(mp._ws, null);
  assert.equal(mp._reconnectTimer, null);
  assert.equal(mp._stashedSoloState, null);
}
console.log('[PASS] Rejected joins and exhausted reconnects restore the session and release the socket');

const joining = sessionGame();
joining.speed = 0;
joining.camera = {};
joining.worlds.surface._buildingCoords = new Set();
joining.startNewGame = function ({ seed }) {
  this.worlds = { surface: { seed, _buildingCoords: new Set() } };
  this._isCoopIsolatedWorld = this._inCoopIsolatedWorld = true;
  this._netAuthority = this.coopTreasury = null;
  Net.initNetAuthority(this);
};
const welcome = { type: 'welcome', roomCode: 'JOIN', playerId: 'guest', hostId: 'host', isHost: false,
  worldMeta: { worldSeed: 88, day: 2 } };
const sendJoining = msg => Multiplayer.handleIncomingCoopMessage(joining, msg);
const incomingState = (playerId, rev, wood) => sendJoining({ type: 'action', playerId, kind: 'coop_state_sync',
  payload: { rev, channels: { coop_treasury: { items: { wood }, rev, logs: [] } } } });
try {
  sendJoining(welcome);
  sendJoining({ type: 'action', kind: 'host_snapshot', playerId: 'host', payload: { rev: 54, day: 8 } });
  incomingState('host', 18, 4);
  assert.equal(joining.day, 31, 'paused welcome must not hydrate the solo world');
  assert.equal(joining.coopTreasury.items.wood, undefined);
  assert.equal(Registry.dispatchNetCommand(joining, 'treasury:deposit', { itemId: 'wood', qty: 1 }).reason, 'world_not_ready');
  joining.speed = 1;
  Multiplayer.updateMultiplayer(joining, 0.01);
  assert.equal(joining.worlds.surface.seed, 88);
  assert.equal(joining.day, 8);
  assert.equal(joining.coopTreasury.items.wood, 4);
  sendJoining({ ...welcome, playerId: 'guest2', hostId: 'new' });
  incomingState('new', 1, 7);
  assert.equal(joining.coopTreasury.items.wood, 7, 'accept revisions after a host change during reconnect');
  sendJoining({ type: 'action', kind: 'host_snapshot', playerId: 'new', payload: { rev: 1, day: 9 } });
  assert.equal(joining.day, 9);
} finally {
  Multiplayer.leaveRoom(joining, { silent: true });
}
assert.equal(joining.worlds.surface.seed, 77);
assert.equal(joining.day, 31);
assert.equal(joining.coopTreasury.items.wood, undefined);
console.log('[PASS] Paused join queues state until world switch and reconnect accepts the new host revisions');
