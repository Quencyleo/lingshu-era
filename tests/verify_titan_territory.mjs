import assert from 'node:assert/strict';
import { createSurfaceWorld, getSafeZoneCenter } from '../js/world.js';
import { TILE_SIZE } from '../js/config.js';
import { restoreColossalTitan, ensureColossalTitans, updateColossalTitans } from '../js/livingWorld.js';
import { getActiveBossTelegraphs } from '../js/bossPatterns.js';
import { showsBossBar } from '../js/entities.js';
import { withinStrike } from '../js/duel.js';
import { buildEnemySyncPayload, applyGuestEnemySync, tickGuestEnemyInterpolation } from '../js/netAuthority.js';

const world = createSurfaceWorld(9388);
const ctr = getSafeZoneCenter(world);
function scene(id) {
  const g = {
    activeLayer:'surface',worlds:{surface:world},stats:{},enemies:{surface:[]},
    player:{x:0,y:0,hp:150,maxHp:150,realm:0}, lootDrops:[], effects:[], telegraphs:[], disciples:[],
    getCurrentEnemies(){return this.enemies.surface;},getCurrentWorld(){return world;},
    audio:{play(){}},spawnFloat(){},spawnParticles(){},addScreenShake(){},addLog(){},
  };
  ensureColossalTitans(g);
  const en = g.enemies.surface.find(e=>e.typeId===id);
  assert(en);
  g.enemies.surface = [en];
  g.player.x=en.x+145;
  g.player.y=en.y;
  return [g,en];
}
for (const [id,shapes] of [
  ['titan_mountain_ape',['cone']], ['titan_sea_leviathan',['ring']], ['titan_magma_colossus',['rail','rail']],
]) {
  const [g,en] = scene(id);
  const [x,y]=[en.x,en.y];
  const old={typeId:id,x,y};
  restoreColossalTitan(old);
  assert(old.isColossalTitan && old.sizePx>=140 && old.homeX===x);
  assert.equal(showsBossBar(g,en),true);
  en.chargeCd=0;
  en.skillSeq=2;
  en.bossPattern={state:'active',activeMove:{kind:'line_charge'}};
  updateColossalTitans(g,0.05);
  assert(!en.terrainStrike);
  en.bossPattern=null;
  updateColossalTitans(g,0.05);
  const hints=getActiveBossTelegraphs(g);
  assert.deepEqual(hints.map(t=>t.shape),shapes);
  assert(hints.every(t=>t.timer>0.8 && t.maxTimer>=t.timer));
  assert(hints.some(t=>withinStrike(t,g.player)));
  assert.equal(g.player.hp,150);
  // 到安全区域后结算。锁定方向不随玩家二次调整。
  if (shapes[0]==='cone') g.player.x=x-50;
  else if (shapes[0]==='ring') g.player.x=x+50;
  else g.player.y=y+145;
  assert(hints.every(t=>!withinStrike(t,g.player)));
  for (let i=0;i<24;i++) updateColossalTitans(g,0.05);
  assert.equal(g.player.hp,150);
  assert(en.terrainRecover>0.9);
  assert.equal(getActiveBossTelegraphs(g).length,0);
  assert.equal(g.telegraphs.length,0);

  // 留在同一预警内只结算一次，防具和护盾可生效。
  g.player.x=x+145;
  g.player.y=y;
  g.player.shield=10;
  en.terrainRecover=0;
  en.skillSeq=2;
  en.chargeCd=0;
  for (let i=0;i<25;i++) updateColossalTitans(g,0.05);
  assert(g.player.hp<150 && g.player.hp>80 && g.player.shield===0);
  assert(en.terrainRecover>0);
}

{
  const [g,en] = scene('titan_sea_leviathan');
  g.player.x=(ctr.tx+52.5)*TILE_SIZE;
  g.player.y=(ctr.ty+47.5)*TILE_SIZE;
  assert.equal(showsBossBar(g,en),false);
  en.chargeCd=0;
  for(let i=0;i<20;i++)updateColossalTitans(g,0.05);
  assert.equal(en.territoryAlert,false);
  assert.equal(en.x,en.homeX);
  g.player.x=en.x-120;
  g.player.y=en.y;
  updateColossalTitans(g,0.05);
  assert.equal(getActiveBossTelegraphs(g)[0].shape,'rail');
  g.player.x=(ctr.tx+62.5)*TILE_SIZE;
  updateColossalTitans(g,0.05);
  assert.equal(showsBossBar(g,en),false);
  assert.equal(getActiveBossTelegraphs(g).length,0);
  assert(!en.aggro);
}

{
  const [g,en]=scene('titan_magma_colossus');
  g.multiplayer={connected:true,isHost:true,playerId:'leader'};
  en.chargeCd=0;
  en.skillSeq=1;
  en.phase=2;
  en.hp=en.maxHp*0.45;
  updateColossalTitans(g,0.05);
  assert.equal(getActiveBossTelegraphs(g).length,5);
  const guest = {...g,multiplayer:{connected:true,isHost:false,playerId:'peer',hostId:'leader'},enemies:{surface:[]}};
  const payload=JSON.parse(JSON.stringify(buildEnemySyncPayload(g,{layers:['surface']})));
  assert.equal(applyGuestEnemySync(guest,{playerId:'leader',payload}),1);
  assert.equal(getActiveBossTelegraphs(guest).length,5);
  assert(getActiveBossTelegraphs(guest).every(t=>t.visualOnly && t.dmg===0));
  const before=JSON.stringify(guest.enemies.surface);
  updateColossalTitans(guest,1);
  assert.equal(JSON.stringify(guest.enemies.surface),before);
  for(let i=0;i<60;i++) tickGuestEnemyInterpolation(guest,0.05);
  assert.equal(getActiveBossTelegraphs(guest).length,0);
}
console.log('[PASS] 巨兽回巢、五镇保护、三式判定、收招、读档与客机预警');
