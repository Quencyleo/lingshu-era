// node tests/verify_runtime_log.mjs
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createMonitor } from '../js/runtimeLog.js';

function setup(shared = false) {
  const rows = [];
  let t = 0;
  const w = createMonitor(item => rows.push(item), () => t);
  const marker = shared ? new Int32Array(new SharedArrayBuffer(4)) : null;
  w.receive({ kind:'start', visible:true, run:'dry', build:'test', marker });
  function pass(ms) {
    for (let n = 0; n < ms; n += 500) { t += 500; w.check(); }
  }
  return { rows, w, pass, marker, sleep:ms => { t += ms; w.check(); } };
}
const { rows, w, pass, sleep } = setup();
for (let n = 1; n <= 12; n++) {
  w.receive({ kind:'sample', state:{ frame:n, paused:true } });
  pass(500);
}
assert.deepEqual(rows.map(r => r.kind), ['start']);
w.receive('factory');
pass(10500);
assert.deepEqual(rows.map(r => r.kind), ['start','frame_stall']);
assert.equal(rows[1].phase, 'factory');
assert.equal(rows[1].ms, 5000);
assert.equal(rows[1].history.length, 8);
assert.equal(rows[1].history.at(-1).frame, 12);
w.receive({ kind:'sample', state:{ frame:13 } });
assert.equal(rows.at(-1).kind, 'resumed');
assert.equal(rows.at(-1).ms, 11000);
w.receive({ kind:'visibility', visible:false }); pass(30000);
w.receive({ kind:'visibility', visible:true }); pass(500);
sleep(20000); pass(500);
w.receive({ kind:'suspended', error:'TypeError' }); pass(6500);
assert.equal(rows.filter(r => r.kind === 'frame_stall').length, 1);
w.receive({ kind:'sample', state:{ frame:14 } });
assert.equal(rows.at(-1).kind, 'status');

const shared = setup(true);
assert.equal(shared.rows[0].shared,true);
const source = readFileSync(new URL('../js/game.js',import.meta.url),'utf8');
const seen = new Set();
for (let i=0; i<128; i++) {
  Atomics.store(shared.marker,0,i);
  shared.w.receive({kind:'step_error'});
  const name=shared.rows.at(-1).phase;
  if (!name) break;
  seen.add(name);
}
for (const [,name] of source.matchAll(/RuntimeLog\.phase\('(\w+)'\)/g)) assert.ok(seen.has(name),name);
Atomics.store(shared.marker,0,[...seen].indexOf('render')); shared.pass(5500);
assert.equal(shared.rows.at(-1).kind,'frame_stall');
assert.equal(shared.rows.at(-1).phase,'render');
console.log('[PASS] runtime monitor: stalled phase, 8 samples, deduplication, recovery, hidden/sleep/pause/guard exclusions, shared and message modes');
