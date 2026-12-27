import assert from 'node:assert/strict';
import { X,Y,field,tick } from './duelFixture.mjs';
import { ENEMY_TYPES, ITEMS } from '../js/config.js';
import * as Entities from '../js/entities.js';
import { canClaimCombatDrop, initNetAuthority } from '../js/netAuthority.js';
import { ensureCoreOverhaulState, getPocketUsage } from '../js/coreOverhaul.js';
import { hydrateExtensions, serializeExtensions } from '../js/saveMigrator.js';
import { recoveryGroundJobs, liftGroundGoods, stackGroundGoods } from '../js/stockyard.js';
import { battleBatches, trophyDelay } from '../js/combatRewards.js';
import { trophyHint } from '../js/duelForge.js';
import { PixelRenderer } from '../js/renderer.js';

const dragon='boss_crystal_dragon';
const core='boss_core_dragon';
function scene() {
  const game=field();
  game.inv={};
  game.ownedEquip=[];
  game.got=[];
  game.showReceipt=(d,n)=>game.got.push([d.itemId,n]);
  return game;
}
function boss(game,id=dragon,offset=225) {
  const en=Entities.createEnemy(id,X+offset,Y,1);
  game.enemies[game.activeLayer].push(en);
  en.hp=0;
  tick(game,.05);
  assert.equal(en._deathSettled,true);
  return en;
}
function gather(g,t,fps=60) {
  for (let i=0;i<Math.round(fps*t);i++) {
    g.simElapsed+=1/fps;
    g.elapsed+=1/fps;
    Entities.updateLootDrops(g,1/fps);
  }
}

function totals(g) {
  return Object.fromEntries(g.lootDrops.map(d=>[d.itemId,d.qty]).sort());
}
function fixedKill(g,id=dragon,x=225) {
  const random=Math.random;
  // 强制固定与随机掉落选中同一功法。
  try {
    Math.random=()=>.1;
    return boss(g,id,x);
  } finally { Math.random=random; }
}
const raw=Object.fromEntries([...ENEMY_TYPES[dragon].loot,['void_pearl',1]]);
raw.scroll_meteor++;
{
  assert.equal(battleBatches([['scroll_meteor',1],['scroll_meteor',1]],1.5).get('scroll_meteor'),4);
  for (const multiplier of [1,2]) {
    const game=scene();
    if (multiplier===2) game.expeditions={active:true,activeBlessings:['treasure_magnet']};
    fixedKill(game,dragon,400);
    const piles=game.lootDrops;
    assert.equal(piles.length,Object.keys(raw).length);
    assert.deepEqual(totals(game),Object.fromEntries(Object.entries(raw).map(([id,n])=>[id,n*multiplier])));
    assert(piles.every(d=>d.trophySource===dragon && d.pickupDelay===trophyDelay(d.itemId)));
    assert.deepEqual(game.inv,{});
    gather(game,2.4);
    for (let i=0;i<piles.length;i++) {
      const a=piles[i];
      assert.equal(a.z,0);
      assert(Math.hypot(a.x-X-400,a.y-Y)<44.1);
      for (const b of piles.slice(i+1)) assert(Math.hypot(a.x-b.x,a.y-b.y)>24);
    }
    const d=piles.find(d=>d.itemId===core);
    assert(trophyHint(game,d).title.includes('古龙王'));
    assert(trophyHint(game,d).line.includes('铸造'));
    game.ownedEquip.push('dragon_prism');
    assert(trophyHint(game,d).line.includes('回棱'));
    game.weaponTempering={dragon_prism:true};
    assert(trophyHint(game,d).line.includes('已锻印'));
    assert(trophyHint(game,piles.find(d=>d.itemId==='scroll_meteor')).line.includes('220'));
  }
}
console.log('[PASS] per-entry blessings, identical scroll consolidation, separation and live weapon requirements');

for (const fps of [30,60,120]) for (const kind of ['weight','slots']) {
  const game=scene();
  const st=ensureCoreOverhaulState(game);
  if (kind==='weight') {
    game.inv.wood=st.pocket.wood=179;
    assert.equal(getPocketUsage(game).usedUnits,179);
  } else {
    for (const id of ['wood','iron','copper','coal','leather','beast_leather','stone','chip','scrap','battery','rice','lingzhi','icelotus','ammo','mech_core']) {
      assert(ITEMS[id]);
      game.inv[id]=st.pocket[id]=1;
    }
    assert.equal(getPocketUsage(game).usedSlots,15);
  }
  fixedKill(game,dragon,32);
  gather(game,1.16,fps);
  assert(game.lootDrops.every(d=>d.z===0 && d.vz===0 && !d.magnetizing));
  gather(game,.8,fps);
  assert.equal(game.got.length,0);
  gather(game,2.5,fps);
  assert.deepEqual(game.got[0],[core,1]);
  assert.equal(game.inv[core],1);
  assert(getPocketUsage(game).isFull);
  assert.equal(game.inv.credits,raw.credits);
  for (const [id,n] of Object.entries(raw)) assert.equal((game.inv[id]||0)+(totals(game)[id]||0),n);
  assert(!game.lootDrops.some(d=>d.itemId===core));
}
console.log('[PASS] core wins final free slot or unit over ordinary supplies at 30, 60 and 120 frames');

{
  const game=scene();
  game.activeLayer='cavern';
  fixedKill(game);
  gather(game,1);
  game.activeLayer='surface';
  gather(game,8);
  assert.equal(game.got.length,0);
  const next=scene();
  hydrateExtensions(next,JSON.parse(JSON.stringify(serializeExtensions(game))));
  assert.deepEqual(totals(next),raw);
  const d=next.lootDrops.find(d=>d.itemId===core);
  assert(Math.abs(d.pickupDelay-1.05)<1e-6);
  assert.equal(d.layer,'cavern');
  assert(trophyHint(next,d).line.includes('铸造'));
  assert(!trophyHint(next,d).title.includes('古龙王'));
  next.activeLayer='cavern';
  next.player.x=d.x;
  gather(next,.15);
  assert.equal(next.got.length,0);
  gather(next,3);
  assert.deepEqual(next.got[0],[core,1]);
  assert.equal(next.lootDrops.length,0);
  for (const [id,n] of Object.entries(raw)) assert.equal(next.inv[id],n);
}
console.log('[PASS] cave isolation, saved cooldown and receipt conservation after return');

{
  const game=scene();
  fixedKill(game);
  gather(game,4.9);
  assert.equal(recoveryGroundJobs(game).length,0);
  gather(game,5);
  stackGroundGoods(game);
  assert.deepEqual(totals(game),raw);
  const jobs=recoveryGroundJobs(game);
  const {drop,x,y}=jobs.find(j=>j.drop.itemId===core);
  assert(!jobs.some(j=>j.drop.itemId==='credits'));
  const job={drop,tx:x,ty:y,expectedItem:core,expectedCount:1};
  assert.equal(liftGroundGoods(game,job,18).count,1);
  assert.equal(liftGroundGoods(game,job,18),null);
  game.player.x=drop.x;
  gather(game,2);
  assert.equal(game.inv[core],undefined);
  assert.equal(game.inv.credits,raw.credits);
  const ordinary=scene();
  fixedKill(ordinary,'runner_zombie');
  assert(ordinary.lootDrops.length);
  assert(ordinary.lootDrops.every(d=>!d.trophySource && d.pickupDelay===.94));
}
console.log('[PASS] stockyard wait and single lift, ordinary enemy timing unchanged');

{
  const g=scene();
  const sent=[];
  g.isHost=true;
  g.expeditions={active:true,activeBlessings:['treasure_magnet']};
  g.multiplayer={connected:true,isHost:true,playerId:'lead',hostId:'lead',
    sendAuthorityAction(kind,payload){if (kind==='coop_drop_spawn')sent.push(payload);return true;}};
  initNetAuthority(g);
  const en=fixedKill(g);
  assert.equal(Entities.settleCoopEnemyDeath(g,en,'surface'),false);
  assert.deepEqual(totals(g),{credits:raw.credits*2});
  assert.equal(sent.length,Object.keys(raw).length-1);
  assert.equal(g._netAuthority.activeDrops.size,sent.length);
  for(const d of sent) {
    assert.equal(d.qty,raw[d.itemId]*2);
    assert.equal(d.meta.delay,trophyDelay(d.itemId,true)*1000);
  }
  const d=sent.find(d=>d.itemId===core);
  g.player.x=d.x;
  assert.equal(canClaimCombatDrop(g,d,d.ts+d.meta.delay-1).reason,'dropping');
  assert.equal(canClaimCombatDrop(g,d,d.ts+d.meta.delay).ok,true);
  g.activeLayer='cavern';
  assert.equal(canClaimCombatDrop(g,d,d.ts+d.meta.delay).reason,'layer_mismatch');
  const remote=scene();
  remote._netAuthority={activeDrops:new Map([[d.dropId,d]])};
  remote.mouse={worldX:d.x,worldY:d.y-8};
  const renderer=Object.create(PixelRenderer.prototype);
  renderer._a11y={lowFx:true};
  renderer.sprites={items:{[core]:{id:core},crown_dragon:{id:'crest'}}};
  renderer._drawPixelShadow=()=>{};
  const seen=[];
  const ctx={save(){},restore(){},fillText(){},strokeText(){},drawImage(sprite){seen.push(sprite.id);}};
  renderer._renderLootDrops(ctx,remote,2,[]);
  assert.deepEqual(seen,['crest',core]);
  assert.equal(renderer._hoverTrophy.drop,d);
  remote.activeLayer='cavern';
  renderer._renderLootDrops(ctx,remote,2,[]);
  assert.equal(renderer._hoverTrophy,null);
  assert.equal(seen.length,2);
  remote._netAuthority.activeDrops.clear();
  renderer._renderLootDrops(ctx,remote,2,[]);
  assert.equal(seen.length,2);
}
console.log('[PASS] shared rewards one batch each, pickup delay, combat items visible without local piles or crates');
