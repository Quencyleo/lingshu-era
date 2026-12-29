import assert from 'node:assert/strict';
import { readWorldFps, setWorldFps, takeWorldFrame } from '../js/frameCadence.js';

const g = {speed:1, canvas:{width:1366,height:768}, player:{}, mouse:{x:0,y:10},
  camera:{x:96,y:128,zoom:1}, ui:{currentModal:null},
  get hasBlockingModal(){return !!this.ui.currentModal && this.ui.currentModal !== 'build';}};
let now=0;
function count(hz,seconds=5,move=false,hidden=false) {
  let n=0,secondsDrawn=0;
  for(let i=0;i<hz*seconds;i++) {
    now+=1000/hz;
    if(move) g.mouse.x++;
    const dt=takeWorldFrame(g,now,1/hz,hidden);
    if(dt!==null) { n++;secondsDrawn+=dt; }
  }
  if(!hidden) assert(Math.abs(secondsDrawn-seconds)<0.52);
  return n;
}
assert.equal(readWorldFps(),60);
for(const hz of [30,60,75,90,120,144,165,240]) {
  for(const cap of [0,30,60]) {
    assert(setWorldFps(g,cap));
    assert.equal(count(hz),5*Math.min(cap||hz,hz));
  }
}
assert(!setWorldFps(g,NaN));
g.ui.currentModal='inventory';
assert.equal(count(144,5,true),10);
assert.equal(takeWorldFrame(g,++now,.001),null);
g.canvas.width=1024;
assert.notEqual(takeWorldFrame(g,++now,.001),null);
g.ui.currentModal=null;
assert.notEqual(takeWorldFrame(g,++now,.001),null);
g.speed=0;
assert.equal(count(144,5),60);
assert.equal(count(144,5,true),300);
g.ui.currentModal='build';
assert.equal(count(144,5,true),300);
assert.equal(count(144,5,true,true),5);
assert.notEqual(takeWorldFrame(g,++now,.001),null);
g.ui.currentModal='craft';
assert.notEqual(takeWorldFrame(g,++now,.001),null);
g.camera.zoom=1.25;
assert.notEqual(takeWorldFrame(g,++now,.001),null);
assert.notEqual(takeWorldFrame(g,now+30000,.05),null);
assert.equal(takeWorldFrame(g,now+30003,.003),null);
console.log('[PASS] foreground, paused, building input, covered inventory, hidden and resume');
