import assert from 'node:assert/strict';
import { LingShuGame } from '../js/game.js';
import { LocalLLMOracle } from '../js/llm.js';
import { createOpeningDisciple } from '../js/colonySim.js';
import { claimCompanionBondReward, getCompanionBondDialogue, openCompanionBondDialogue } from '../js/strategy.js';

function room(isHost=true) {
  const d=Object.assign(createOpeningDisciple(48,48,'su_qingqiu'),{hp:80,mood:59,affinity:32,dmg:13});
  const g={running:true,day:2,stats:{kills:31},worlds:{surface:{}},player:{},disciples:[d],
    multiplayer:{connected:true,isHost,roomCode:'a'},audio:{play(){}},toasts:[],inv:{},oracle:new LocalLLMOracle(),
    getNearbyInteractables:()=>({primary:{kind:'disciple',target:d}}),
    addItem(id,n){this.inv[id]=(this.inv[id]||0)+n;},
    addLog(){},toast(t){this.toasts.push(t);}};
  return {g,d,interact:()=>LingShuGame.prototype._handleInteractKey.call(g)};
}

for (const state of [{isHost:false},{},{_isCoopIsolatedWorld:true},{_inCoopIsolatedWorld:true}]) {
  const {g,d,interact}=room(false);
  if (Object.keys(state).length) g.multiplayer.connected=false;
  Object.assign(g,state);
  const before={...d};
  const res=await g.oracle.talkToDisciple(g,d);
  assert.equal(res.reason,'host_only');
  let calls=0;
  g.oracle.talkToDisciple=()=>{calls++;};
  interact();
  assert.equal(calls,0);
  assert.match(g.toasts.at(-1),/房主/);
  assert.equal(openCompanionBondDialogue(g,d),null);
  assert.equal(claimCompanionBondReward(g,d,30),false);
  assert.deepEqual(d,before);
  assert.deepEqual(g.inv,{});
  assert.equal(g.stats.bonds,undefined);
}
console.log('[PASS] Disciple conversation and quest rewards reject guests and isolated worlds');

for (const leave of [(g)=>{g.disciples=[];},(g)=>{g.multiplayer.isHost=false;},(g)=>{g.worlds.surface={};},
                    (g)=>{g.multiplayer.roomCode='b';},(g,d)=>{d.hp=0;},(g,d)=>{d.dead=true;}]) {
  const {g,d,interact}=room();
  const claim=getCompanionBondDialogue(g,d).choices.find(c=>c.label.includes('领取羁绊'));
  assert(claim);
  let finish;
  g.oracle.talkToDisciple=()=>new Promise(resolve=>{finish=resolve;});
  interact();
  assert.equal(typeof finish,'function');
  leave(g,d);
  finish('请掌门放心。');
  await new Promise(resolve=>setImmediate(resolve));
  assert.equal(claim.onClick(g),false);
  assert.deepEqual(g.inv,{});
  assert.equal(d.dmg,13);
}
console.log('[PASS] An old reply or quest click cannot act on a different world or a departed disciple');

for (const solo of [true,false]) {
  const {g,d}=room();
  if (solo) delete g.multiplayer;
  g.oracle.config.enabled=false;
  const result=await g.oracle.talkToDisciple(g,d);
  assert.equal(result.ok,true);
  assert.equal(d.mood,63);
  assert.equal(d.affinity,33);
  await g.oracle.talkToDisciple(g,d);
  assert.equal(d.affinity,33);
  assert.equal(d.mood,63);
  const claim=getCompanionBondDialogue(g,d).choices.find(c=>c.label.includes('领取羁绊'));
  const attack=d.dmg;
  assert.equal(attack,13,'chat does not change founder attack');
  assert.equal(claim.onClick(g),true);
  assert.equal(claim.onClick(g),false);
  assert.equal(d.dmg,attack+6);
  assert.equal(g.inv.credits,120);
  assert.equal(g.inv.scroll_sword_rain,1);
}
console.log('[PASS] Solo and host conversations keep cooldowns and grant a single quest reward');

{
  const {g}=room();
  const old={name:'苏清秋',hp:80,mood:59,affinity:32,dmg:13};
  g.disciples=[old];
  g.oracle.config.enabled=false;
  await g.oracle.talkToDisciple(g,old);
  const attack=old.dmg;
  assert(old._deepTraitsApplied);
  old._lastChatAt=0;
  await g.oracle.talkToDisciple(g,old);
  assert.equal(old.dmg,attack,'legacy traits are applied once');
}
