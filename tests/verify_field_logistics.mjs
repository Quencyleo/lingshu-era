import assert from 'node:assert/strict';
import { TILE_SIZE, CROPS } from '../js/config.js';
import * as Core from '../js/coreOverhaul.js';
import { guardProbeSite } from '../js/raidDirector.js';
import { getNetCommand } from '../js/coreRegistry.js';
import * as Entities from '../js/entities.js';
import * as Factory from '../js/factory.js';
import * as World from '../js/world.js';
import { quickStackNearbyLoot, addWorkBill, getWorkBillStatus, updateSandboxFusion } from '../js/sandboxFusion.js';
import { serializeExtensions, hydrateExtensions } from '../js/saveMigrator.js';

const at = t => (t + 0.5) * TILE_SIZE;
function fixture() {
  const w = World.createSurfaceWorld(9628, { wildernessStart: true });
  const g = {
    worlds: { surface: w }, activeLayer: 'surface', elapsed: 1, simElapsed: 1,
    inv: {}, stats: {}, lootDrops: [], effects: [], disciples: [], beasts: [], power: {},
    player: { x: at(w.spawnX), y: at(w.spawnY), hp: 100, maxHp: 100, realm: 0 },
    getCurrentWorld() { return this.worlds[this.activeLayer]; },
    addItem(id, n) { this.inv[id] = (this.inv[id] || 0) + n; },
    hasTech() { return true; }, hasPolicy() { return false; }, isUnlocked() { return true; },
    toast() {}, addLog() {}, spawnFloat() {}, spawnParticles() {}, syncBackpack() {},
  };
  Core.ensureCoreOverhaulState(g);
  return g;
}
function build(g, dx, dy, id, dir) {
  const w = g.worlds.surface;
  const t = World.getTile(w, w.spawnX + dx, w.spawnY + dy, true);
  t.building = { id, dir, hp: 100, maxHp: 100, playerBuilt: true };
  World.syncBuildingIndexForTile(w, t);
  return t;
}
function ground(g, id, layer = 'surface') {
  return g.lootDrops.reduce((sum, d) => sum + (d.itemId === id && d.layer === layer &&
    !d.settled && !d.collected && !d.visualOnly ? d.qty : 0), 0);
}

{
  const g = fixture();
  g.inv = { wood: 230, ammo: 100, seed_rice: 35, bandage: 6 };
  Core.packStartingSupplies(g);
  assert.equal(Core.moveCargo(g, { itemId: 'wood', direction: 'to_pocket', qty: 40 }).moved, 40);
  const x = g.player.x;
  g.player.x += TILE_SIZE * 20;
  assert.equal(Core.moveCargo(g, { itemId: 'wood', direction: 'to_pocket', qty: 1 }).reason, 'too_far');
  assert.equal(Core.depositPocketToWarehouse(g, { silent: true }).reason, 'too_far');
  assert.equal(Core.payFieldCost(g, { wood: 41, ammo: 1 }), false);
  assert.equal(g.inv.ammo, 100);
  assert.equal(Core.payFieldCost(g, { wood: 40, ammo: 24 }), true);
  assert.equal(Core.consumeFieldUnits(g, 'ammo', 1), false);
  assert.equal(g.inv.wood, 190);
  assert.equal(g.inv.ammo, 76);
  g.addItem('ammo', 20);
  const saved = Core.serializeCoreOverhaul(g);
  Core.hydrateCoreOverhaul(g, saved);
  assert.equal(Core.accessibleUnits(g, 'ammo'), 0);
  assert.equal(Core.consumeFieldUnits(g, 'seed_rice', 12), true);
  assert.equal(Core.consumeFieldUnits(g, 'seed_rice', 1), false);
  const wh = Core.storedUnits(g, 'bandage');
  g.inv.bandage--;
  Core.reconcilePocketAndStorage(g);
  Core.settleFieldSpend(g, 'bandage', 6, 3);
  assert.equal(Core.accessibleUnits(g, 'bandage'), 2);
  assert.equal(Core.storedUnits(g, 'bandage'), wh);
  g.player.x = x;
  assert.equal(Core.accessibleUnits(g, 'ammo'), 96);
  console.log('[PASS] Field supplies, atomic construction, deposits, reload and automatic restocking');
}
{
  const g = fixture(), { x, y } = g.player;
  Core.receiveToPocket(g, 'iron', 178);
  const scatter = (id, n, tx = 0, opts = {}) => Entities.spawnLootBurst(g, x + tx * TILE_SIZE, y, [[id, n]], {
    pickupDelay: 1.8, maxOrbsPerEntry: 1, ...opts,
  });
  scatter('iron', 7);
  scatter('iron', 8, 0, { visualOnly: true });
  scatter('wood', 14, 12);
  scatter('stone', 20, 0, { layer: 'cavern' });
  assert.equal(quickStackNearbyLoot(g).collectedQty, 0);
  for (const d of g.lootDrops) d.age = 3;
  assert.equal(quickStackNearbyLoot(g).collectedQty, 2);
  assert.equal(g.inv.iron, 180);
  assert.equal(ground(g, 'iron'), 5);
  const ext = JSON.parse(JSON.stringify(serializeExtensions(g)));
  assert.equal(ext.ground_goods.data.piles.length, 3);
  assert.equal(g.inv.iron, 180);
  hydrateExtensions(g, ext);
  hydrateExtensions(g, ext);
  assert.equal(ground(g, 'iron'), 5);
  assert.equal(ground(g, 'stone', 'cavern'), 20);
  assert.equal(ground(g, 'wood'), 14);
  assert.equal(quickStackNearbyLoot(g).collectedQty, 0);
  Core.depositPocketToWarehouse(g);
  assert.equal(quickStackNearbyLoot(g).collectedQty, 5);
  assert.equal(g.inv.iron, 185);
  scatter('iron', 1, 16, { riftId: 'current' });
  scatter('wood', 2, 16, { riftId: 'other' });
  Entities.returnGroundCargo(g, g.player, 'surface', d => d.riftId === 'current');
  assert.equal(quickStackNearbyLoot(g).collectedQty, 0);
  for (const d of g.lootDrops) d.age = 301;
  Entities.updateLootDrops(g, 0.016);
  quickStackNearbyLoot(g);
  assert.equal(g.inv.iron, 186);
  assert.equal(ground(g, 'wood'), 16);
  assert.equal(ground(g, 'stone', 'cavern'), 20);
  for (let n = 0; n < 320; n++) scatter('wood', 1, 22);
  assert.equal(ground(g, 'wood'), 336);
  assert.equal(g.inv.wood, undefined);
  assert.ok(g.lootDrops.length <= 96);
  console.log('[PASS] Dwell, distance, partial stacks, persistent drops, layer and run isolation');
}
{
  const g = fixture(), { x, y } = g.player;
  const worker = { id: 'hauler', x: x + 9 * TILE_SIZE, y, hp: 50, role: 'worker', speed: 84 };
  const [drop] = Entities.spawnLootBurst(g, worker.x, y, [['wood', 16]], { maxOrbsPerEntry: 1 });
  drop.age = 3;
  assert.equal(Core.tryDiscipleHaulGroundDrop(g, worker, 0.05), true);
  assert.equal(worker._haulCarrying.qty, 16);
  assert.equal(g.inv.wood, undefined);
  g.inv.stone = Core.getWarehouseCapacity(g).maxUnits - 4;
  assert.equal(Core.deliverCarriedGoods(g, worker), false);
  assert.equal(worker._haulCarrying.qty, 12);
  assert.equal(g.inv.wood, 4);
  g.inv.stone -= 12;
  assert.equal(Core.deliverCarriedGoods(g, worker), true);
  assert.equal(Core.deliverCarriedGoods(g, worker), false);
  assert.equal(g.inv.wood, 16);
  assert.equal(g.coreOverhaul.stats.hauledDrops, 16);
  console.log('[PASS] Hauler carries actual cargo and waits for available capacity');
}
{
  const g = fixture();
  build(g, -3, -3, 'spirit_reactor');
  build(g, 2, 0, 'storage_chest');
  const a = build(g, 1, 0, 'belt', 1);
  const b = build(g, 3, 0, 'belt', 3);
  for (const t of [a, b]) t.beltItem = { item: 'iron', progress: 1 };
  g.inv.wood = Core.getWarehouseCapacity(g).maxUnits - 1;
  Factory.updateFactory(g, 0.1);
  assert.ok(Factory.canIndustrialRun(g));
  assert.equal(g.inv.iron, 1);
  assert.equal([a, b].filter(t => t.beltItem).length, 1);
  Factory.updateFactory(g, 1);
  assert.equal(g.inv.iron, 1);
  g.inv.wood--;
  Factory.updateFactory(g, 1);
  assert.equal(g.inv.iron, 2);
  assert.equal([a, b].filter(t => t.beltItem).length, 0);
  const t = build(g, 2, 1, 'assembler', 0);
  t.building.readyOutput = { item: 'iron', count: 5, batchId: 'one' };
  Factory.setMachineFeedMode(t.building, 'belt');
  g.inv.wood -= 2;
  Factory.updateFactory(g, 0.1);
  assert.equal(g.inv.iron, 4);
  assert.equal(t.building.production.readyOutput.count, 3);
  g.inv.wood -= 3;
  Factory.updateFactory(g, 0.1);
  assert.equal(g.inv.iron, 7);
  assert.equal(t.building.production.readyOutput, null);
  console.log('[PASS] Two belts share one free slot, machine splits a batch and resumes without loss');
}

{
  const g = fixture(), w = g.worlds.surface;
  g.day = 7;
  g.seasonIdx = 0;
  const t = World.getTile(w, w.spawnX + 1, w.spawnY, true);
  const max = CROPS.rice.growTime;
  Object.assign(t, { resource: null, building: null, tilled: true, rowId: t.y, moisture: .85, lastMoisture: .85,
    watered: true, draining: false, cycleId: 1, soilQuality: 'normal',
    crop: { id: 'rice', growth: max, maxGrowth: max, cycleId: 1, stage: 'ripe', dryStress: 0, excessWet: 0, quality: 'gold' } });
  World.syncCropIndexForTile(w, t);
  assert.ok(Entities.harvestCropTile(g,t));
  assert.equal(Entities.harvestCropTile(g,t),false);
  assert.equal(g.inv.rice || 0,0);
  assert.equal(g.lootDrops.length,1);
  const qty = g.lootDrops[0].qty;
  assert.equal(g.lootDrops[0].harvest.quality,'gold');
  const roundtrip = JSON.parse(JSON.stringify(serializeExtensions(g)));
  hydrateExtensions(g, roundtrip);
  const drop = g.lootDrops[0];
  assert.equal(drop.harvest.harvestedDay,7);
  assert.equal(drop.harvest.quality,'gold');
  g.day++;
  drop.age = 2;
  quickStackNearbyLoot(g);
  assert.equal(g.inv.rice,qty);
  const stocks = g.farmEconomy.ledger.filter(b => b.itemId === 'rice');
  assert.deepEqual(stocks.map(b => [b.source,b.quality,b.quantity,b.harvestedDay]),[['farm','gold',qty,7]]);
  quickStackNearbyLoot(g);
  assert.equal(g.inv.rice,qty);
  assert.equal(g.coreOverhaul.pocket.rice,qty);
  console.log('[PASS] Harvest stays physical through saving, quality and date survive pickup on a later day');
}

{
  const g = fixture();
  const c = { id: 'box', x: g.player.x + 22, y: g.player.y, hp: 36, opened: false };
  g.starterCrates = [c];
  assert.equal(Entities.trySalvage(g, c, 'hit').opened, false);
  assert.equal(Entities.trySalvage(g, c, 'hit').opened, true);
  assert.equal(Entities.trySalvage(g, c, 'open').ok, false);
  assert.deepEqual(Object.fromEntries(g.lootDrops.map(d => [d.itemId,d.qty])), { leather:8, wood:10, iron:2, spirit_stone:2 });
  assert.equal(g.vehicles,undefined);
  assert.equal(g.ownedWeapons,undefined);
  assert.equal(g.inv.leather || 0,0);
  const remote = { ...c, id:'remote', opened:false, hp:36 };
  g.starterCrates = [remote];
  g.multiplayer = { connected:true, isHost:false };
  assert.equal(Entities.openStarterSupplyCrate(g, remote).reason, 'host_only');
  g.multiplayer = { connected:true, isHost:true, remotePlayersById:{ p2:{x:0,y:0,layer:'surface'} } };
  const claim = () => getNetCommand('field:salvage').executeHost(g, {id:'remote', action:'open'}, {isRemoteGuest:true,actorId:'p2'});
  assert.equal(claim().ok,false);
  g.multiplayer.remotePlayersById.p2.x = c.x;
  g.multiplayer.remotePlayersById.p2.y = c.y;
  assert.equal(claim().grantedBatches.length,4);
  assert.equal(claim().ok,false);
  assert.equal(g.lootDrops.length,4);
  assert.equal(g.inv.leather || 0,0);
  console.log('[PASS] Salvage makes one material choice possible, host and guest never double claim');
}

{
  const g = fixture();
  const site = { x: g.player.x + 21*TILE_SIZE, y: g.player.y };
  const guard = { id: 'guard', hp: 88, aggro:true, waveTag:'probe', ...site };
  g.raidDirector = {activeOffworld:{actId:'act1_alien_probe',tag:'probe',status:'active',probeSite:site}};
  let move = null;
  const tick = () => guardProbeSite(g,guard,.1,(w,e,x,y)=>{move = [x,y]});
  assert.equal(tick(),true);
  assert.equal(guard.aggro,false);
  assert.ok(move.every(Number.isFinite));
  g.disciples.push({...site,drafted:false,hp:20});
  assert.equal(tick(),true);
  g.disciples[0].drafted=true;
  assert.equal(tick(),false);
  assert.equal(guard.aggro,true);
  guard.x=g.player.x;
  assert.equal(tick(),true);
  assert.ok(move[0]>0);
  g.player.x=guard.x=site.x;
  assert.equal(tick(),false);
  console.log('[PASS] Probe sentinels patrol, fight deliberate encounters and turn back outside the perimeter');
}

{
  const g = fixture();
  const stove = build(g, 3, 1, 'alchemy_stove').building;
  const hall = build(g, 3, 3, 'alchemy_hall').building;
  g.disciples = [{ id: 'd1', hp: 100, maxHp: 100, workPriorities: { craft: 1 } }];
  g.inv = { lingzhi: 4, spirit_stone: 4 };
  stove.timer = hall.timer = 28;
  Factory.updateFactory(g, 120);
  assert.deepEqual(g.inv, { lingzhi: 4, spirit_stone: 4 });
  assert.equal(stove.workProgress, 0);
  assert.equal(hall.opStatus, 'idle');
  const bill = addWorkBill(g, 'brew_qi', { mode: 'count', target: 1 }).bill;
  g.coreOverhaul.pocket.lingzhi = 3;
  assert.equal(getWorkBillStatus(g, bill).state, 'no_input');
  updateSandboxFusion(g, 5);
  assert.equal(g.inv.pill_qi || 0, 0);
  g.coreOverhaul.pocket.lingzhi = 2;
  stove.dormant = hall.dormant = true;
  assert.equal(getWorkBillStatus(g, bill).state, 'no_station');
  stove.dormant = hall.dormant = false;
  bill.enabled = false;
  updateSandboxFusion(g, 5);
  assert.equal(g.inv.lingzhi, 4);
  bill.enabled = true;
  updateSandboxFusion(g, 2);
  Factory.updateFactory(g, 2);
  assert.equal(stove.workProgress + hall.workProgress, 0.4);
  updateSandboxFusion(g, 3.1);
  assert.equal(g.inv.pill_qi, 2);
  assert.equal(g.inv.lingzhi, 2);
  assert.equal(g.inv.spirit_stone, 2);
  assert.equal(Core.storedUnits(g, 'lingzhi'), 0);
  assert.equal(bill.remaining, 0);
  Factory.updateFactory(g, 120);
  updateSandboxFusion(g, 10);
  assert.equal(g.inv.pill_qi, 2);
  delete g.coreOverhaul;
  assert.equal(Core.storedUnits(g, 'lingzhi'), 2);
  console.log('[PASS] Alchemy only through paid orders, idle, dormant, paused, pocket, old timer and two-stove conservation');
}
