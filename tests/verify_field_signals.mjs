import assert from 'node:assert/strict';
import { receiveNotice, stepReceipts, queueFieldText, drawFieldText } from '../js/fieldSignals.js';
import { skyKey, FIELD_COMMANDS } from '../js/fieldDials.js';
import { containSiegeCamera } from '../js/vergeArt.js';
import { ensureCoreOverhaulState, receiveToPocket } from '../js/coreOverhaul.js';
import { spawnLootBurst, updateLootDrops } from '../js/entities.js';

const scene = () => ({
  floats:[], player:{ x:100, y:100, hp:120, maxHp:120, realm:0 }, inv:{}, lootDrops:[],
  activeLayer:'surface', worlds:{ surface:{spawnX:3,spawnY:3} }, stats:{}, elapsed:2, disciples:[], beasts:[],
  addItem(id,n) { this.inv[id] = (this.inv[id] || 0) + n; },
  showReceipt(d,n,name) { receiveNotice(this,d,n,name); },
  spawnFloat(x,y,text,color) { queueFieldText(this,x,y,text,color); },
  toast(){}, syncBackpack(){}, spawnParticles(){}, hasTech(){return false;}, hasPolicy(){return false;},
});
{
  const g = scene();
  ensureCoreOverhaulState(g);
  receiveToPocket(g,'iron',170);
  for (const [n,visualOnly] of [[8,false],[6,false],[7,true]]) {
    const [drop] = spawnLootBurst(g,100,100,[['iron',n]],{ maxOrbsPerEntry:1, skipBlessingDouble:true, visualOnly });
    Object.assign(drop,{ x:100,y:100,vx:0,vy:0,age:3,magnetizing:true });
  }
  updateLootDrops(g,.016);
  assert.equal(g.inv.iron,180);
  assert.equal(g.lootDrops.reduce((sum,d) => sum+d.qty,0),4);
  assert.deepEqual(stepReceipts(g,.01).map(r=>[r.item,r.qty]),[['iron',10]]);
  assert.equal(g.floats.length,0);
  receiveNotice(g,{itemId:'iron',visualOnly:true},20);
  receiveNotice(g,{itemId:'iron'},0);
  receiveNotice(g,{itemId:'rice',harvest:{quality:'gold'}},4);
  receiveNotice(g,{itemId:'rice',harvest:{quality:'silver'}},1);
  assert.deepEqual(stepReceipts(g,.3).map(r=>r.qty),[10,4,1]);
  receiveNotice(g,{itemId:'rice',harvest:{quality:'gold'}},2);
  assert.equal(stepReceipts(g,0)[1].qty,6);
  g.activeLayer = 'siege';
  assert.equal(stepReceipts(g,0).length,0);
  for(const id of ['wood','iron','rice','lingzhi','stone']) receiveNotice(g,{itemId:id},1);
  assert.deepEqual(stepReceipts(g,2.4).map(r=>r.item),['stone']);
  g.floats = [];
  assert.equal(stepReceipts(g,0).length,0);
  assert.equal(g.inv.iron,180);
  console.log('[PASS] Physical pickup totals, overflow, quality separation, expiry and save isolation');
}

{
  const g = scene();
  g.spawnFloat(100,100,'-13','#ee8888');
  g.spawnFloat(102,100,'-4','#ee8888');
  g.spawnFloat(102,100,'暴击 -42!','#ee8888');
  g.spawnFloat(118,100,'-13','#ee8888');
  for(let i=0;i<10;i++) g.spawnFloat(110,100,'截招','#aaf0bc');
  assert.deepEqual(g.floats.map(f=>f.text),['-17','暴击 -42!','-13','截招']);
  for (const zoom of [.7,1,1.5,2.8]) {
    const seen = [];
    const ctx = {save(){},restore(){},measureText(t){return {width:t.length*16};},strokeText(){},
      fillText(label,x,y,w) {seen.push({label,x,y,w});}};
    const renderer = {_dpr:1.5, _frameEff:zoom * 1.5, _frameWorldTx:180, _frameWorldTy:145};
    drawFieldText(ctx,g,renderer,1024,768,t=>t);
    assert.equal(seen.length,4);
    for (const a of seen) for (const b of seen) {
      if (a!==b) assert.ok(Math.abs(a.y-b.y)>=19 || Math.abs(a.x-b.x)*2 >= a.w+b.w);
    }
    seen.length=0;
    g.activeLayer='cavern';
    drawFieldText(ctx,g,renderer,1024,768,t=>t);
    assert.equal(seen.length,0);
    g.activeLayer='surface';
  }
  for(let i=0;i<500;i++) g.spawnFloat(100+i,4,String(i),'#f8bd4a');
  assert.equal(g.floats.length,96);
  console.log('[PASS] Focused damage totals, separate targets, critical hits and bounded screen-space layout');
}

{
  assert.deepEqual([0,5,8,15,18,19].map(timeOfDay=>skyKey({timeOfDay})),['moon','dawn','sun','west','dusk','moon']);
  assert.deepEqual([9,21].map(timeOfDay=>skyKey({timeOfDay,weather:{rain:true}})),['rain','storm']);
  assert.equal(skyKey({timeOfDay:13,weather:{snow:true}}),'snow');
  assert.equal(new Set(FIELD_COMMANDS).size,8);
  const cam = {x:-250,y:1500,zoom:.70};
  const world = {layerType:'siege',width:44,height:30};
  containSiegeCamera(cam,{layerType:'surface'},1366,768,false);
  assert.equal(cam.x,-250);
  containSiegeCamera(cam,world,1366,768,true);
  assert.deepEqual([cam.x,cam.y],[0,960]);
  containSiegeCamera(cam,world,2560,1440,false);
  assert.deepEqual([cam.x,cam.y],[704,480]);
  Object.assign(cam,{zoom:2,x:1,y:90});
  containSiegeCamera(cam,world,1366,768,false);
  assert.equal(cam.x,246.5);
  assert.equal(cam.y,126);
  console.log('[PASS] Daylight, storm, field command icons and siege-only camera bounds');
}
