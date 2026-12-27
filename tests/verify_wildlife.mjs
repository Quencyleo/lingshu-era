import assert from 'node:assert/strict';
import { TILE_SIZE, BEAST_SPECIES } from '../js/config.js';
import { createSurfaceWorld, getSafeZoneCenter, isTileBlocked } from '../js/world.js';
import { createBeast } from '../js/entities.js';
import { stampTownsAndEcology } from '../js/livingWorld.js';
import { seedWildlife, seasonalMigration, wanderIntoChunk, trail, WILD_CAP, wild } from '../js/wildlife.js';

function game(seed) {
  const surface = createSurfaceWorld(seed, { wildernessStart: true, mapStrategy: 'bamboo_valley' });
  const { x,y } = getSafeZoneCenter(surface);
  const g = { day: 1, activeLayer: 'surface', worlds: { surface }, player: { x, y }, beasts: [], stats: {} };
  stampTownsAndEcology(g);
  seedWildlife(g, createBeast);
  return g;
}
const snapshot = g => g.beasts.map(b => [b.speciesId, b.x, b.y, b.sex]);
const counts = [];
const seeds = [101, 202, 303, 202606, 221743, 12761];
for (const seed of seeds) {
  const g = game(seed), w = g.worlds.surface;
  const start = snapshot(g);
  counts.push(g.beasts.length);
  if (seed === 101) assert.deepEqual(snapshot(game(seed)), start);
  const d = b => Math.hypot(b.x - g.player.x, b.y - g.player.y) / TILE_SIZE;
  assert.ok(g.beasts.every(b => d(b) >= 18));
  assert.ok(g.beasts.filter(b => d(b) < 29).length <= 1);
  assert.ok(g.beasts.length >= 6 && g.beasts.length <= 9);
  assert.equal(g.beasts.length - new Set(g.beasts.map(b => b.speciesId)).size, 2);
  for (const b of g.beasts) {
    assert.equal(isTileBlocked(w, Math.floor(b.x / TILE_SIZE), Math.floor(b.y / TILE_SIZE), false, false, false), false);
    const mates = g.beasts.filter(a => a.speciesId === b.speciesId && a !== b);
    if (mates.length) assert.notEqual(b.sex, mates[0].sex);
    assert.ok(trail(g, b.speciesId)?.target);
  }
  w._livingWorldStamped = false;
  stampTownsAndEcology(g);
  assert.deepEqual(snapshot(g), start, 'painting an old save must not reseed wildlife');
  const before = w.chunks?.size;
  for (let day = 2; day <= 80; day++) {
    g.day = day;
    const n = g.beasts.length;
    if (day % 4) assert.equal(seasonalMigration(g, createBeast), false);
    else seasonalMigration(g, createBeast);
    assert.equal(seasonalMigration(g, createBeast), false);
    assert.ok(g.beasts.length <= n + 1);
    for (let tx = -100; tx < 100; tx += 16) wanderIntoChunk(g, createBeast, tx, day);
  }
  assert.equal(w.chunks?.size, before, 'habitat checks may not generate terrain');
  assert.ok(g.beasts.filter(wild).length <= WILD_CAP);
  assert.ok(g.beasts.slice(start.length).every(b => d(b) >= 32));
  for (const b of g.beasts) {
    const n = g.beasts.filter(a => a.speciesId === b.speciesId).length;
    assert.ok(n <= (BEAST_SPECIES[b.speciesId].penAnimal ? 2 : 1));
  }
  g.beasts.length = 0;
  g.day = 84;
  assert.equal(seasonalMigration(g, createBeast), true);
  assert.equal(g.beasts.length, 1);
  g.isHost = false;
  g.day = 88;
  assert.equal(seasonalMigration(g, createBeast), false);
  seedWildlife(g, createBeast);
  assert.equal(g.beasts.length, 1);
}
console.log('[PASS] Six seeds, 80 days, no free herds on reload or guest, initial counts', counts);
