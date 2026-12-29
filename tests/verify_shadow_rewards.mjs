import assert from 'node:assert/strict';
import { scene, X, Y } from './duelFixture.mjs';
import * as Ent from '../js/entities.js';
import * as Core from '../js/coreOverhaul.js';
import * as Net from '../js/netAuthority.js';
import * as Path from '../js/cultivationPath.js';
import * as Fusion from '../js/sandboxFusion.js';
import { ENEMY_TYPES } from '../js/config.js';
import { victoryRewards } from '../js/combatRewards.js';
import { buildFullBestiaryEntries } from '../js/visualUiCodex.js';

function arena(peer, sanity = 15) {
  const g = scene('wood_sword', 0);
  g.inv = {};
  g.player.sanity = sanity;
  if (peer) g.multiplayer = {connected:true, hostId:'host', playerId:peer, isHost:peer === 'host'};
  Core.ensureCoreOverhaulState(g);
  Core.updateCoreOverhaul(g, .05);
  return g;
}
function spawn(g, id = 'shadow_splitter') {
  const enemy = Ent.createEnemy(id, X+90, Y, 1);
  g.enemies.surface.push(enemy);
  return enemy;
}
function strike(g, enemy, who = 'fromPlayer', value = 10000) {
  return Ent.damageEnemy(g, enemy, value, '#fff', X, Y, {[who]:true, ignoreShield:true});
}
const qty = (g, id) => g.lootDrops.filter(d=>d.itemId === id).reduce((n,d)=>n+d.qty,0);
const clone = v => JSON.parse(JSON.stringify(v));
const packet = host => clone(Net.buildEnemySyncPayload(host, {layers:['surface']}));
const deliver = (guest, data) => Net.applyGuestEnemySync(guest, {playerId:'host',payload:data});

const saved = Math.random;
try {
  Math.random = () => .18;
  for (const style of ['player', 'assisted', 'sentry']) {
    const g = arena();
    const en = spawn(g);
    const assisted = style !== 'sentry';
    if (style === 'assisted') strike(g, en, 'fromPlayer', 1);
    strike(g, en, style === 'player' ? 'fromPlayer' : 'fromDefender');
    const xp = g.player.cult;
    const children = g.enemies.surface.filter(e=>e.isSplitChild);
    assert.equal(children.length, 2);
    assert.equal(g.stats.kills, 1);
    assert.equal(g.stats.guardKills || 0, assisted ? 0 : 1);
    assert.equal(g.player.sanity, assisted ? 33 : 15);
    assert.equal(g.player.cultivation, undefined);
    assert.equal(g.inv.spirit_stone || 0, 0);
    assert.equal(g.inv.void_crystal || 0, 0);
    assert.equal(qty(g, 'spirit_stone'), assisted ? 5 : 3);
    assert.equal(qty(g, 'void_crystal'), assisted ? 1 : 0);
    assert.equal(qty(g, 'scrap'), 2);
    assert.equal(qty(g, 'credits'), 34);
    assert.equal(xp, assisted ? Core.scaleCombatCultGain(g, en, 83).gain : 0);
    assert(g.lootDrops.every(d => d.pickupDelay > 0));
    const before = clone(g.lootDrops);
    const reloaded = g._hydrateEnemies(clone(g._compactEnemies(children)));
    assert.equal(reloaded.length, 2);
    g.enemies.surface = reloaded;
    for (const child of [...reloaded]) {
      assert(child.isSplitChild);
      assert.deepEqual(victoryRewards(child, ENEMY_TYPES.shadow_splitter).fixed, []);
      strike(g, child);
      strike(g, child);
      assert.equal(Fusion.onEnemyKilledInFusion(g, child), null);
    }
    assert.equal(reloaded.length, 2);
    assert.deepEqual(clone(g.lootDrops), before);
    assert.equal(g.stats.kills, 1);
    assert.equal(g.bestiaryKills.shadow_splitter, 1);
    assert.equal(g.player.cult, xp);
    Core.updateCoreOverhaul(g, 1);
    assert.equal(Path.practice(g).pulses.sword, assisted ? 30 : 0);
  }
  console.log('[PASS] personal, assisted and unattended kills, one claim and no child loot, repeats or practice after save/load');

  const catalog = buildFullBestiaryEntries().filter(e=>e.essence);
  for (const [type, low, high] of [['shadow_splitter',.279,.28], ['boss_bronze',.649,.65]]) {
    const entry = catalog.find(e=>e.id === type);
    assert(entry);
    assert.equal(entry.essence.chancePct, Math.round(high * 100));
    if (type === 'shadow_splitter') assert.equal(entry.dropTable.find(d=>d.itemId==='spirit_stone').qty, 5);
    for (const [roll, sanity, rare] of [[low,44,1],[high,44,0],[low,45,0]]) {
      Math.random = () => roll;
      const g = arena(null, sanity);
      const en = spawn(g, type);
      strike(g, en);
      assert.equal(qty(g, entry.essence.rareId), rare);
      assert.equal(g.player.sanity, sanity + (type === 'shadow_splitter' ? 18 : sanity < 45 ? 12 : 0));
      assert.equal(qty(g, 'spirit_stone'), type === 'shadow_splitter' ? 5 : sanity < 45 ? 25 : 24);
      if (sanity < 45) assert.equal(Fusion.onEnemyKilledInFusion(g, en), null);
    }
  }
  console.log('[PASS] codex, ground piles and the 45 sanity, 28% and 65% boundaries agree');

  const host = arena('host');
  const guest = arena('guest');
  const parent = spawn(host);
  const alive = packet(host);
  assert.equal(alive.layers.surface[0].length, 11);
  assert.equal(deliver(guest, alive), 1);
  assert.equal(Fusion.onEnemyKilledInFusion(guest, guest.enemies.surface[0]), null);
  const witness = guest.enemies.surface[0];
  strike(guest, witness);
  assert.equal(guest.stats.kills, 0);
  assert.equal(guest.lootDrops.length, 0);
  strike(host, parent);
  const shadows = packet(host);
  assert(shadows.layers.surface.every(row=>row.length === 14 && row[13] === 1));
  shadows.layers.surface[0][10] = '异名';
  assert.equal(deliver(guest, shadows), 2);
  assert.equal(deliver(guest, alive), 0);
  assert.equal(deliver(guest, shadows), 0);
  assert.equal(guest.enemies.surface.length, 2);
  assert(guest.enemies.surface.every(e=>e.isSplitChild));
  const legacy = arena('guest');
  const old = [shadows.layers.surface[1].slice(0,11), alive.layers.surface[0]];
  assert.equal(deliver(legacy,{layers:{surface:old}}), 2);
  assert.equal(legacy.enemies.surface.filter(e=>e.isSplitChild).length,1);
  guest._coopSaveIsolated = true;
  Object.assign(guest.multiplayer,{isHost:true,hostId:'guest'});
  Net.onHostMigrated(guest,{wasHost:false,isNowHost:true,prevHostId:'host'});
  assert(guest._coopSaveIsolated);
  for (const child of [...guest.enemies.surface]) {
    assert(child.isSplitChild);
    child.hp = 0;
    assert(Ent.settleCoopEnemyDeath(guest,child,'surface'));
    assert(!Ent.settleCoopEnemyDeath(guest,child,'surface'));
  }
  assert.equal(guest.enemies.surface.length, 2);
  assert.equal(guest.stats.kills, 0);
  assert.equal(guest.lootDrops.length, 0);
  assert.equal(guest.player.sanity, 15);
  assert.equal(guest.player.cult, 0);
  assert.equal(deliver(guest, alive), 0);
  console.log('[PASS] compact parent, optional child markers, stale packets, legacy rows and host migration');
} finally {
  Math.random = saved;
}
