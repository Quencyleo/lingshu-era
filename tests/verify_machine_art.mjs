import assert from 'node:assert/strict';
import { installHeadlessCanvasShim, lintRgbaAsset, lintAnimationLoop } from '../tools/pixel_workbench.mjs';
import { TILE_SIZE } from '../js/config.js';
import { ensureCoreOverhaulState } from '../js/coreOverhaul.js';
import * as Factory from '../js/factory.js';
import * as World from '../js/world.js';
import {
  registerMachineArt, drawBelt, finishBelts, machineWorking, machineSprite,
  cargoOffset, beltInlet, drawReceived, drawSplitter,
} from '../js/machineArt.js';

installHeadlessCanvasShim({ force: true });
const bank = { props: {}, buildings: {}, items: { iron: {} } };
registerMachineArt(bank);

const tracks = new Map();
for (const cat of ['buildings', 'props']) {
  for (const [key, canvas] of Object.entries(bank[cat])) {
    const { width, height, drawW, drawH } = canvas;
    const id = cat + ':' + key;
    assert.equal(width, drawW * 2, id);
    assert.equal(height, drawH * 2, id);
    const rgba = canvas.getContext('2d').getImageData(0, 0, width, height).data;
    const asset = { id, width, height, drawW, drawH, rgba, part: canvas._meta?.part, mat: canvas._meta?.mat };
    const report = lintRgbaAsset(rgba, width, height, asset);
    assert.equal(report.failCount + report.warnCount, 0, id);
    const track = key.match(/^(.+)_([0-9]+)$/);
    if (!track || cat !== 'buildings') continue;
    if (!tracks.has(track[1])) tracks.set(track[1], []);
    tracks.get(track[1])[Number(track[2])] = asset;
  }
}
assert.equal(tracks.size, 17);
for (const [id, frames] of tracks) {
  assert.equal(frames.length, id.startsWith('belt_') ? 4 : 8, id);
  const results = lintAnimationLoop(frames, { id, profile: 'building' });
  assert.equal(results.failCount + results.warnCount, 0, id);
  assert.equal(new Set(frames.map(f => Buffer.from(f.rgba).toString('base64'))).size, frames.length, id);
  assert.ok(bank.buildings[id + '_idle'], id);
}
console.log('[PASS] Industrial mechanism frames are distinct, stable and density matched');

const draws = [];
const ctx = { globalAlpha: 0.9, drawImage(...args) { draws.push(args); } };
const dx = [0, 1, 0, -1], dy = [-1, 0, 1, 0];
for (let d = 0; d < 4; d++) {
  for (let input = 0; input < 4; input++) {
    const [x0, y0] = cargoOffset(input, d, 0);
    const [x1, y1] = cargoOffset(input, d, 1);
    assert.ok(Math.hypot(x0 + dx[input] * 16, y0 + dy[input] * 16) < 1e-5);
    assert.ok(Math.hypot(x1 - dx[d] * 16, y1 - dy[d] * 16) < 1e-5);
    if ((d & 1) === (input & 1)) continue;
    const tile = { x: 0, y: 0, building: { id: 'belt', dir: d } };
    const read = (_w, x, y, create) => {
      assert.equal(create, false, 'Rendering must not create world chunks');
      if (x === -dx[input] && y === -dy[input]) return { building: { id: 'belt', dir: input } };
    };
    assert.equal(beltInlet({}, tile, d, read), input);
    tile.beltItem = { fromDir: input, item: 'iron', progress: 0.5 };
    const before = structuredClone(tile);
    for (const live of [true, false]) {
      draws.length = 0;
      drawBelt(ctx, bank, {}, tile, 0, 0, 2 / 12, live, read);
      const key = 'belt_curve_' + input + '_' + d + '_' + (live ? 2 : 'idle');
      assert.equal(draws[0][0], bank.buildings[key]);
      assert.equal(draws[2][0], bank.items.iron);
      assert.deepEqual(before, tile);
    }
  }
}
console.log('[PASS] All belt paths meet tile edges and eight elbows preserve cargo in a brownout');

for (const id of ['drill', 'furnace', 'assembler', 'collector', 'splitter']) {
  const b = { id, workProgress: 0.25, opStatus: 'running', activeGlow: 3.4 };
  const tile = { building: b, beltItem: { item: 'iron', progress: 0.77 } };
  assert.ok(machineWorking(b, true, tile));
  assert.ok(!machineWorking(b, false, tile));
  assert.equal(machineSprite(bank.buildings, b, 1, false, false), bank.buildings[id + '_idle']);
  assert.notEqual(machineSprite(bank.buildings, b, 1, true, false), bank.buildings[id + '_idle']);
  if (id === 'collector' || id === 'splitter') continue;
  for (const opStatus of ['no_ore', 'no_power', 'idle', 'jammed']) {
    assert.ok(!machineWorking({ ...b, opStatus }, true, tile));
  }
  assert.ok(!machineWorking({ ...b, production: { readyOutput: { item: 'iron' } } }, true, tile));
}
draws.length = 0;
const splitter = { id: 'splitter', dir: 1, splitIdx: 1 };
const input = { item: 'iron', fromDir: 2 };
drawSplitter(ctx, { sprites: bank }, {
  tile: { beltItem: input }, building: splitter, centerX: 16, centerY: 16,
});
assert.equal(ctx.globalAlpha, 0.9);
assert.ok(!draws.some(r => r[0] === bank.props.machine_vent_0), 'No directional marker facing back into the inlet');
assert.equal(draws.at(-1)[0], bank.items.iron);
console.log('[PASS] Stops and blockages switch the machines to idle art without bogus output markers');

// Two adjacent tiles must draw both decks before a package crosses the seam.
for(let d=0;d<4;d++){
  const a={x:0,y:0,building:{id:'belt',dir:d},beltItem:{fromDir:d,item:'iron',progress:.99,blocked:true}};
  const b={x:dx[d],y:dy[d],building:{id:'belt',dir:d}};
  const lookup=(_w,x,y)=>x===0&&y===0?a:x===b.x&&y===b.y?b:null;
  const batch={links:[],flags:[],cargo:[]};
  draws.length=0;
  drawBelt(ctx,bank,{},a,0,0,1.1,true,lookup,batch);
  drawBelt(ctx,bank,{},b,32*b.x,32*b.y,1.1,true,lookup,batch);
  assert.equal(draws.length,2);
  assert.equal(draws[0][0],bank.buildings['belt_'+d+'_idle']);
  finishBelts(ctx,bank,batch);
  assert.equal(draws[2][0],d%2?bank.props.machine_join_h:bank.props.machine_join_v);
  assert.equal(draws[2][1]+draws[2][3]/2,16+16*b.x);
  assert.equal(draws[2][2]+draws[2][4]/2,16+16*b.y);
  assert.equal(draws[4][0],bank.items.iron);
  assert.equal(draws[5][0],bank.props.machine_blocked);
  b.building.dir=(d+2)&3;
  const opposed={links:[],flags:[],cargo:[]};
  drawBelt(ctx,bank,{},a,0,0,1.1,false,lookup,opposed);
  assert.equal(opposed.links.length,0);
  assert.equal(opposed.flags[0],bank.props.machine_unpowered);
}
console.log('[PASS] Four couplings, opposing run, blackout, stopped latch and cargo ordering');

const world = World.createSurfaceWorld(9628, { wildernessStart: true });
const game = {
  worlds: { surface: world }, activeLayer: 'surface', elapsed: 1, simElapsed: 1,
  inv: {}, stats: {}, lootDrops: [], effects: [], disciples: [], beasts: [], power: {}, sprites: bank,
  player: { x: (world.spawnX + 0.5) * TILE_SIZE, y: (world.spawnY + 0.5) * TILE_SIZE, hp: 100, maxHp: 100, realm: 0 },
  getCurrentWorld() { return world; },
  addItem(id, n) { this.inv[id] = (this.inv[id] || 0) + n; },
  hasTech() { return true; }, hasPolicy() { return false; }, isUnlocked() { return true; },
  toast() {}, addLog() {}, spawnFloat() {}, spawnParticles() {}, syncBackpack() {},
};
ensureCoreOverhaulState(game);
function build(x, y, id, dir = 0) {
  const tile = World.getTile(world, world.spawnX + x, world.spawnY + y, true);
  tile.building = { id, dir, hp: 100, maxHp: 100, playerBuilt: true };
  World.syncBuildingIndexForTile(world, tile);
  return tile;
}
const reactor = build(-3, -3, 'spirit_reactor');
const source = build(1, 0, 'belt', 1);
const elbow = build(2, 0, 'belt', 2);
const end = build(2, 1, 'collector');
source.beltItem = { item: 'iron', progress: 1 };
Factory.updateFactory(game, 0.05);
assert.ok(Factory.canIndustrialRun(game));
assert.equal(elbow.beltItem.fromDir, 1);
assert.equal(beltInlet(world, elbow, 2, World.getTile), 1);
for (let i = 0; i < 12; i++) Factory.updateFactory(game, 0.06);
assert.equal(game.inv.iron, 1);
assert.ok(machineWorking(end.building, true, end));
assert.equal(beltInlet(world, elbow, 2, World.getTile), 1);
draws.length = 0;
drawReceived(ctx, game, { building: end.building, centerX: 16, py: 32 });
assert.equal(draws.length, 1);
assert.equal(draws[0][0], bank.props.machine_received);
assert.equal(ctx.globalAlpha, 0.9);
Factory.updateFactory(game, 4.1);
assert.ok(!machineWorking(end.building, true, end));

reactor.building = null;
World.syncBuildingIndexForTile(world, reactor);
for (let j = 0; j < 24; j++) build(7 + (j % 6), 4 + Math.floor(j / 6), 'assembler');
source.beltItem = { item: 'iron', progress: 0.2 };
Factory.updateFactory(game, 0.5);
assert.ok(!Factory.canIndustrialRun(game));
assert.equal(source.beltItem.progress, 0.2);
assert.equal(game.inv.iron, 1);
console.log('[PASS] Physical delivery through an elbow, receipt animation, rest and grid overload');
