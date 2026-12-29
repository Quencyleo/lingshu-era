import assert from 'node:assert/strict';
import { REALMS } from '../js/config.js';
import { dispatchNetCommand } from '../js/coreRegistry.js';
import { serializeExtensions, hydrateExtensions } from '../js/saveMigrator.js';
import { ensureCoreOverhaulState } from '../js/coreOverhaul.js';
import { extractSecretRealm } from '../js/realm.js';
import { endSpaceBattle } from '../js/spacebattle.js';
import * as Path from '../js/cultivationPath.js';
import { pilot, seeded, launch, fight } from './spaceFixture.mjs';

const close = (a,b) => assert(Math.abs(a-b) < 1e-7, a+' / '+b);
const tick = (g,dt=1) => Path.tickPractice(g,dt,()=>({totalMult:1}));
function finish(g,runId,victory=true) {
  g.secretRealm = { runId, theme:{name:'剑墟',bossName:'镇守者'}, hp:80, qi:60, cultEarned:0, kills:1 };
  return extractSecretRealm(g,victory,{silent:true,safeExtract:true});
}
function raised(realm=5) {
  const g = pilot({ships:false,realm});
  g.player.cult=0;
  ensureCoreOverhaulState(g);
  for (const [id,n] of Object.entries(Path.brewCost(g,'rice'))) g.addItem(id,n);
  assert(dispatchNetCommand(g,'cultivation:brew',{crop:'rice',realm,count:1}).ok);
  Path.pulse(g,'field',180);
  Path.pulse(g,'road',180);
  return g;
}

for (const realm of [0,1,2,3,4,7]) {
  const g=pilot({ships:false,realm});
  assert(!finish(g,'initial').triumph);
  assert.equal(Path.practice(g).triumph,null);
}

for (const realm of [5,6]) {
  const g=raised(realm), control=raised(realm);
  const st=Path.practice(g);
  const peer=raised(realm);
  g.multiplayer={connected:true,peers:[peer]};
  st.pulses.road=0;
  assert(!finish(g,'withdraw',false).triumph);
  assert.equal(st.triumph,null);
  assert.match(finish(g,'victory').triumph,/15%/);
  assert.equal(st.pulses.road,180);
  assert.equal(Path.practice(peer).triumph,null);
  assert.equal(g.player.cult,0);
  for (const q of [g,control]) {
    Path.startMedicine(q,Path.medicinePlan(q,'pill_qi'));
    tick(q);
  }
  close(st.total,control.cultivationPath.total*1.15);
  assert.deepEqual(st.medicine,control.cultivationPath.medicine);
  assert.equal(st.triumph.left,479);
  assert.equal(st.queue[0].left,479);
  const repeat=finish(g,'victory');
  assert(repeat.alreadyClaimed && !repeat.triumph);
  assert.equal(st.triumph.left,479);
  finish(g,'second');
  assert.equal(st.triumph.left,480);
  g.stats.kills+=100;
  tick(g);
  assert.equal(st.triumph.left,479);
  assert.equal(g.stats.realmClears,2);
  const saved=JSON.parse(JSON.stringify(serializeExtensions(g)));
  const other=raised(realm);
  hydrateExtensions(other,saved);
  assert.deepEqual(Path.practice(other).triumph,st.triumph);
  other.player.realm++;
  assert.equal(serializeExtensions(other).cultivation_path.data.triumph,null);
  tick(other);
  assert.equal(Path.practice(other).triumph,null);
  const data=saved.cultivation_path.data;
  for (const corrupt of [undefined,{realm,left:481},{realm,left:-1},{realm:4,left:1},{realm,left:'480'}]) {
    if (corrupt) data.triumph=corrupt;
    else delete data.triumph;
    hydrateExtensions(g,saved);
    assert.equal(Path.practice(g).triumph,null);
  }
}

{
  const g=raised(), st=Path.practice(g);
  finish(g,'partial');
  st.pulses.forge=.25;
  const rate=Path.practiceReading(g).baseRate;
  tick(g);
  close(st.triumph.left,479.75);
  close(st.total,rate*(1+.15*.25));
  tick(g); // 两脉不耗时
  assert.equal(st.triumph.left,479.75);
  Path.pulse(g,'forge',100);
  st.queue[0].grade=4;
  tick(g);
  st.queue[0].grade=5;
  g.player.downed=true;
  tick(g);
  g.player.downed=false;
  g.player.cult=REALMS[5].reqCult;
  tick(g);
  tick(g,0);
  assert.equal(st.triumph.left,479.75);
  g.player.cult-=rate*1.15*.125;
  tick(g);
  close(st.triumph.left,479.625);
  close(st.queue[0].left,476.875);
  close(g.player.cult,REALMS[5].reqCult);
  g.player.cult=0;
  const total=st.total;
  st.triumph.left=.125;
  tick(g);
  assert.equal(st.triumph,null);
  close(st.total-total,rate*(1+.15*.125));
  close(st.queue[0].left,475.875);
  finish(g,'another');
  st.queue[0].left=.25;
  tick(g);
  tick(g);
  close(st.triumph.left,479.75);
}

{
  const g=raised(), st=Path.practice(g);
  finish(g,'medicine');
  Path.startMedicine(g,Path.medicinePlan(g,'pill_qi'));
  g.player.cult=REALMS[5].reqCult-.1;
  tick(g);
  assert.equal(g.player.cult,REALMS[5].reqCult);
  assert.equal(st.triumph.left,480);
  assert.equal(st.queue[0].left,480);
  assert.equal(st.total,0);
}

// 同一餐满四脉、最高乘区，分别跑大步长和常规刷新率；实际加成不得随帧率增加。
for (const realm of [5,6]) {
  const gains=[];
  for (const fps of [1,30,60]) {
    const g=raised(realm), st=Path.practice(g);
    finish(g,'complete');
    const modifiers={totalMult:1.85};
    let base;
    for (let i=0;i<480*fps;i++) {
      if (i%(120*fps)===0) {
        for (const key of Object.keys(Path.DISCIPLINES)) Path.pulse(g,key,180);
        base=Path.practiceReading(g,modifiers).baseRate;
      }
      Path.tickPractice(g,1/fps,()=>modifiers);
    }
    assert.equal(st.triumph,null);
    assert.equal(st.queue.length,0);
    assert(Math.abs(st.total-base*480*1.15)<1e-6);
    gains.push(st.total-base*480);
  }
  assert(Math.max(...gains)-Math.min(...gains)<1e-6);
  console.log('[PASS]',REALMS[realm].name,'单次四脉满效额外修为',gains[0].toFixed(2));
}

seeded(34,()=>{
  const g=pilot({realm:5});
  launch(g,'blockade_fleet','fleet');
  endSpaceBattle(g,false);
  assert.equal(Path.practice(g).triumph,null);
});

seeded(13,()=>{
  const g=pilot({ships:false,realm:6});
  const messages=[];
  g.toast=msg=>messages.push(msg);
  const sb=launch(g,'blockade_fleet','body_transcend');
  fight(g,sb,'take');
  const st=Path.practice(g);
  assert.equal(st.triumph.left,480);
  assert(messages.some(s=>s.includes('凯旋行功')));
  st.triumph.left=119;
  assert(!endSpaceBattle(g,true));
  assert.equal(st.triumph.left,119);
});
console.log('[PASS] 凯旋行功 · 两境胜利、续时去重、三脉同膳、独立化药、跨帧耗时与旧档');
