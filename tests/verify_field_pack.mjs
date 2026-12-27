import assert from 'node:assert/strict';
import { dispatchNetCommand } from '../js/coreRegistry.js';
import { serializeExtensions, hydrateExtensions } from '../js/saveMigrator.js';
import { previewPack } from '../js/fieldPack.js';
import * as W from '../js/world.js';
import * as Core from '../js/coreOverhaul.js';

function camp() {
  const w=W.createSurfaceWorld(11843,{wildernessStart:true});
  const g={
    worlds:{surface:w},activeLayer:'surface',player:{x:w.spawnX*32+16,y:w.spawnY*32+16},
    getCurrentWorld(){return this.worlds.surface;},
    inv:{wood:30,stone:25,bandage:3,copper:4,ration:4,meat:3,ammo:20,credits:40},
    effects:[],power:{gen:88,industryRatio:1},stats:{},syncBackpack(){},
  };
  Core.hydrateCoreOverhaul(g,{pocket:{bandage:2,stone:3,meat:3}});
  return g;
}
function conserved(g,initial) {
  assert.deepEqual(g.inv,initial);
  for(const [id,n] of Object.entries(initial)) if (id!=='credits') {
    assert.equal((g.coreOverhaul.pocket[id]||0)+(g.coreOverhaul.stored[id]||0),n);
  }
}
const prepare=(g,key)=>dispatchNetCommand(g,'pouch:prepare',{key});
{
  const g=camp();
  const total={...g.inv};
  assert.equal(prepare(g,'__proto__').ok,false);
  assert(dispatchNetCommand(g,'pouch:remember',{}).ok);
  const quote=previewPack(g,'mine');
  assert.equal(quote.missing,5);
  assert.equal(quote.deposit,3);
  assert(prepare(g,'mine').ok);
  assert.equal(g.coreOverhaul.pocket.copper,4);
  assert.equal(g.coreOverhaul.pocket.wood,12);
  conserved(g,total);
  assert(prepare(g,'personal').ok);
  assert.deepEqual({...g.coreOverhaul.pocket},{bandage:2,stone:3,meat:3});
  assert.equal(prepare(g,'personal').reason,'same');
  const saved=JSON.parse(JSON.stringify(serializeExtensions(g)));
  const loaded=camp();
  hydrateExtensions(loaded,{field_pack:saved.field_pack});
  assert.deepEqual({...loaded.fieldPack},{bandage:2,stone:3,meat:3});
  for (const key of ['field','patrol','siege','mine','personal']) {
    assert(prepare(loaded,key).ok);
    conserved(loaded,total);
  }
  g.inv.stone+=5000;
  g.coreOverhaul.pocket.stone=150;
  const held=Core.getPocketUsage(g).usedUnits;
  assert.equal(prepare(g,'mine').reason,'warehouse_full');
  assert.equal(Core.getPocketUsage(g).usedUnits,held);
}
{
  const g=camp();
  g.inv.wood=3500;
  Core.hydrateCoreOverhaul(g,{pouchTier:3,pocket:{wood:3500}});
  assert.equal(Core.getPocketUsage(g).usedUnits,860);
  assert.equal(g.coreOverhaul.stored.wood,2640);
  conserved(g,{...g.inv});
  g.inv.wood=25;
  Core.reconcilePocketAndStorage(g);
  const inv={...g.inv};
  g.player.x+=32*43;
  const put={itemId:'wood',qty:10,direction:'to_warehouse'};
  assert.equal(Core.moveCargo(g,put).reason,'too_far');
  const w=g.worlds.surface,t=W.getTile(w,43,43,true);
  t.building={id:'drone_hub',hp:160,playerBuilt:true,blueprint:true};
  W.syncBuildingIndexForTile(w,t);
  assert(!Core.isPlayerNearStorage(g).remote);
  t.building.blueprint=false;
  assert(Core.isPlayerNearStorage(g).remote);
  assert.equal(Core.moveCargo(g,put).moved,10);
  assert.equal(Core.moveCargo(g,{...put,direction:'to_pocket'}).reason,'too_far');
  assert.equal(prepare(g,'field').reason,'too_far');
  assert.equal(Core.accessibleUnits(g,'wood'),15);
  assert.equal(Core.accessibleUnits(g,'stone'),0);
  assert.equal(Core.accessibleUnits(g,'credits'),40);
  g.power.industryRatio=0;
  assert.equal(Core.moveCargo(g,put).reason,'too_far');
  conserved(g,inv);
}
{
  const g=camp();
  const worker={id:'worker',role:'worker',hp:100,x:0,y:0,speed:70};
  const blocked={itemId:'wood',qty:3,layer:'surface',x:50,y:0,age:5};
  const open={...blocked,x:80};
  g.lootDrops=[blocked,open];
  for(let i=0;i<17;i++) Core.tryDiscipleHaulGroundDrop(g,worker,.1,()=>{worker.x=i%2?0:2;});
  assert(!worker._haulCarrying);
  const routes=[];
  Core.tryDiscipleHaulGroundDrop(g,worker,.1,(_g,_w,_d,x)=>routes.push(x));
  assert.equal(routes[0],80);
  assert(!blocked._claimedBy);
}
console.log('[PASS] 四种整备、自定存读、超载旧档、机港只寄不取、搬运遇阻换单');
