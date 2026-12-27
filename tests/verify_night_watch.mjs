import assert from 'node:assert/strict';
import * as World from '../js/world.js';
import * as Core from '../js/coreOverhaul.js';
import { muster, provision, serveWatch, watchProtection, watchSignal } from '../js/nightWatch.js';
import { getNetCommand, getSyncChannel } from '../js/coreRegistry.js';
import { serializeExtensions, hydrateExtensions } from '../js/saveMigrator.js';
import { startBloodMoonSiege, updateBloodMoonWave, cancelBloodMoonSiege } from '../js/strategy.js';
import { isRegrouping } from '../js/raidDirector.js';

function fixture() {
  const w=World.createSurfaceWorld(12761,{humbleStart:false});
  const g={ day:4,timeOfDay:13,activeLayer:'surface', stats:{},worlds:{surface:w},
    inv:{rice:6,spirit_meal:2}, effects:[], lootDrops:[], power:{}, beasts:[], enemies:{surface:[]},
    player:{x:w.spawnX*32+16,y:w.spawnY*32+16,hp:100,realm:0},
    disciples:[{name:'甲',hp:50,maxHp:100},{name:'乙',hp:0,maxHp:100,dead:true},{name:'丙',hp:10,maxHp:60,onExpedition:true}],
    getCurrentWorld(){return w;}, hasTech(){return false;}, hasPolicy(){return false;}, isUnlocked(){return true;},
    toast(){}, addLog(){}, spawnFloat(){}, spawnParticles(){}, syncBackpack(){}, addItem(k,n){this.inv[k]=(this.inv[k]||0)+n;},
    consumeCost(cost){for (const [k,v] of Object.entries(cost)) this.inv[k]-=v;return true;},
  };
  Core.ensureCoreOverhaulState(g);
  return g;
}
{
  const g=fixture();
  assert.ok(!watchSignal(g));
  assert.equal(provision(g,'rice').ok,false);
  g.bloodMoonWarning=22;
  assert.equal(provision(g,'rice').ok,true);
  assert.equal(g.inv.rice,2);
  assert.equal(provision(g,'spirit_meal').ok,false);
  assert.equal(g.inv.spirit_meal,2);
  const bm=startBloodMoonSiege(g,{immediateFirstWave:true});
  assert.equal(bm.spawnedCount,2);
  assert.deepEqual(g.disciples.map(d=>d.hp),[62,0,10]);
  assert.equal(watchProtection(g,g.disciples[0],100),88);
  assert.equal(watchProtection(g,g.player,100),100);
  assert.equal(watchProtection(g,g.disciples[2],100),100);
  const save=JSON.parse(JSON.stringify(serializeExtensions(g)));
  g.nightWatch=null;
  hydrateExtensions(g,save);
  serveWatch(g);
  assert.equal(g.disciples[0].hp,62);
  for(const count of [3,4]){
    g.enemies.surface=[];
    updateBloodMoonWave(g,.1);
    updateBloodMoonWave(g,8);
    assert.equal(bm.spawnedCount,count);
    assert.ok(g.enemies.surface.every(e=>!e.isBoss));
  }
  assert.equal(g.disciples[0].hp,86);
  cancelBloodMoonSiege(g);
  assert.equal(watchProtection(g,g.disciples[0],100),100);
  g.day=5;g.timeOfDay=19;
  assert.ok(isRegrouping(g));
  g.day=6;
  assert.ok(!isRegrouping(g));
  assert.equal(muster(g,{day:24,wave:1}),null);
  g.player.realm=4;
  assert.equal(muster(g,{day:4,wave:3}),null);
  console.log('[PASS] First watch, paid rations, three waves, reload, cessation and one full recovery day');
}
{
  const host=fixture(), peer=fixture();
  host.bloodMoonWarning=26;
  peer.multiplayer={connected:true,isHost:false};
  const cmd=getNetCommand('watch:supply'), ch=getSyncChannel('night_watch');
  const order={dish:'spirit_meal',day:4}, ctx={isRemoteGuest:true};
  ch.hydrateGuest(peer,ch.serializeHost(host));
  assert.equal(watchSignal(peer).warning,26);
  assert.equal(watchSignal(peer).crew,1);
  assert.equal(cmd.executeHost(peer,order,ctx).reason,'host_only');
  assert.deepEqual(cmd.prepareGuestEscrow(peer,order).items,{spirit_meal:2});
  assert.equal(cmd.executeHost(host,order,ctx).ok,false);
  const paid={...order,_escrowSummary:[{itemId:'spirit_meal',quantity:2}]};
  host.disciples[0].away=true;
  assert.equal(cmd.executeHost(host,paid,ctx).ok,false);
  assert.equal(provision(host,'rice').ok,false);
  assert.equal(host.inv.rice,6);
  host.disciples[0].away=false;
  assert.equal(cmd.executeHost(host,{...paid,day:8},ctx).ok,false);
  assert.equal(cmd.executeHost(host,paid,ctx).ok,true);
  assert.equal(cmd.executeHost(host,paid,ctx).ok,false);
  assert.equal(host.inv.spirit_meal,2);
  ch.hydrateGuest(peer,ch.serializeHost(host));
  assert.equal(watchSignal(peer).dish,'spirit_meal');
  startBloodMoonSiege(host,{immediateFirstWave:true});
  assert.equal(host.disciples[0].hp,74);
  assert.equal(watchProtection(host,host.disciples[0],100),76);
  console.log('[PASS] One host-authorized meal per moon, exact guest escrow and synchronized watch state');
}
