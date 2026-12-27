import assert from 'node:assert/strict';
import {TILE_SIZE} from '../js/config.js';
import * as W from '../js/world.js';
import * as Core from '../js/coreOverhaul.js';
import * as C from '../js/colonySim.js';
import * as S from '../js/frontierSites.js';
import * as L from '../js/livingWorld.js';
import { getNetCommand, getSyncChannel } from '../js/coreRegistry.js';
import { serializeExtensions, hydrateExtensions } from '../js/saveMigrator.js';
import { updatePowerGrid } from '../js/factory.js';
import { getFarmContext, stepPlot } from '../js/farming.js';

function create(seed) {
  const w=W.createSurfaceWorld(seed,{humbleStart:false});
  const g={worlds:{surface:w},activeLayer:'surface',enemies:{surface:[]},beasts:[],townNpcs:[],disciples:[],
    stats:{},day:1,timeOfDay:8,inv:{},power:{},player:{x:1424,y:1424,hp:110,realm:0},
    hasTech(){return false;},hasPolicy(){return false;},getCurrentWorld:()=>w};
  L.stampTownsAndEcology(g);
  assert(C.stampAncientDanger(g));
  S.connectFrontier(g);
  Core.ensureCoreOverhaulState(g);
  return g;
}
const sites=g=>S.frontierLocations(g,{tx:44,ty:44});
const tile=(g,t)=>W.getTile(g.worlds.surface,t.tx,t.ty,false);
const nearby=t=>({x:(t.tx+1.5)*TILE_SIZE,y:(t.ty+.5)*TILE_SIZE,layer:'surface'});
for(const seed of [12761,4,74,2026,845,14,228,856,921,2390,7293,3200]){
  const g=create(seed),w=g.worlds.surface;
  const q=[[44,44]],seen=new Set(['44,44']);
  for(let k=0;k<q.length;k++){
    const [x,y]=q[k];
    for(const [a,b] of [[x+1,y],[x-1,y],[x,y+1],[x,y-1]]){
      const key=a+','+b;
      if(!seen.has(key)&&a>4&&a<84&&b>4&&b<84&&!W.isTileBlocked(w,a,b,false,false,false)){
        q.push([a,b]);seen.add(key);
      }
    }
  }
  assert.equal(sites(g).length,4);
  for(const t of sites(g)) assert(q.some(([x,y])=>Math.abs(x-t.tx)+Math.abs(y-t.ty)===1),seed+' '+t.id);
  assert.equal(W.getTile(w,20,22,false).building?.id,'wind_gen');
  assert(!C.checkAncientDangerBreach(g));
}
console.log('[PASS] All four restoration sites reachable on foot in 12 worlds, ancient chamber intact');

{
  const g=create(12761),tab=sites(g),w=g.worlds.surface;
  const start=Core.getWarehouseCapacity(g).maxUnits, power=updatePowerGrid(g).gen;
  assert.equal(S.restoreAt(g,tile(g,tab[0])),false);
  for(const site of tab) {
    for(const [id,n] of Object.entries(site.cost)) g.inv[id]=(g.inv[id]||0)+n;
  }
  for(const [itemId,qty] of Object.entries(g.inv)){
    assert.equal(Core.moveCargo(g,{itemId,qty,direction:'to_pocket'}).moved,qty);
  }
  const command=getNetCommand('frontier:restore');
  assert.equal(command.executeHost(g,{id:'mill'},{}).reason,'distance');
  for(const site of tab) {
    Object.assign(g.player,nearby(site));
    const t=tile(g,site);
    assert(S.restoreAt(g,t));
    assert(!S.restoreAt(g,t));
    assert(S.operatingSite(g,site.id));
  }
  assert.equal(Core.getWarehouseCapacity(g).maxUnits,start+340);
  assert.equal(updatePowerGrid(g).gen,power+28);
  assert.equal(g.inv.wood,0);
  const plot=(x,y)=>({x,y,tilled:true,moisture:.1,crop:{id:'rice',growth:0,maxGrowth:24}});
  const a=plot(45,46),b=plot(57,46);
  const ctx=getFarmContext(g);
  stepPlot(a,ctx,1); stepPlot(b,ctx,1);
  assert(a.moisture>b.moisture);
  const copy=create(12761);
  copy.worlds.surface=W.hydrateWorld(JSON.parse(JSON.stringify(W.serializeWorld(w))));
  hydrateExtensions(copy,JSON.parse(JSON.stringify(serializeExtensions(g))));
  for (const site of tab) assert(S.operatingSite(copy,site.id),site.id);
  tile(copy,tab.find(s=>s.id==='beacon')).building=null;
  assert(!S.operatingSite(copy,'beacon'));
  console.log('[PASS] Paid once, wind power, warehouse, irrigation, save load and destruction');
}
{
  const host=create(12761),peer=create(12761);
  const t=sites(host)[0],ctx={isRemoteGuest:true,actorId:'a'};
  host.multiplayer={connected:true,isHost:true,remotePlayersById:{a:nearby(t)}};
  peer.multiplayer={connected:true,isHost:false};
  const cmd=getNetCommand('frontier:restore'),channel=getSyncChannel('frontier_sites');
  const data={id:t.id,_escrowSummary:Object.entries(t.cost).map(([itemId,quantity])=>({itemId,quantity}))};
  assert.equal(cmd.executeHost(peer,data,ctx).reason,'host_only');
  assert.equal(cmd.executeHost(host,{id:t.id},ctx).reason,'stock');
  assert(cmd.executeHost(host,data,ctx).ok);
  assert(!cmd.executeHost(host,data,ctx).ok);
  channel.hydrateGuest(peer,channel.serializeHost(host));
  assert(S.operatingSite(peer,t.id));
  assert.equal(host.inv.wood,undefined);
  console.log('[PASS] Host checks actor range and exact guest cargo, one repair reaches both worlds');
}

{
  const net=await import('../js/netAuthority.js');
  const g=create(12761);
  g.inv={wood:60,iron:12,rice:20};
  for (const [itemId,qty] of [['wood',10],['iron',3],['rice',4]]) {
    assert.equal(Core.moveCargo(g,{itemId,qty,direction:'to_pocket'}).moved,qty);
  }
  g.multiplayer={connected:true,isHost:false,hostId:'host'};
  const dock=sites(g).find(t=>t.id==='ferry');
  Object.assign(g.player,nearby(dock));
  const hold=(id,name,order)=>{
    const spec=getNetCommand(name).prepareGuestEscrow(g,order);
    return net.escrowGuestItems(g,id,spec.items,spec.eligible,spec.fieldCost);
  };
  assert(hold('crossing','frontier:restore',{id:'ferry'}).ok);
  assert.equal(Core.accessibleUnits(g,'wood'),0);
  assert.equal(Core.storedUnits(g,'wood'),50);
  assert(!hold('again','frontier:restore',{id:'ferry'}).ok);
  assert(hold('supper','watch:supply',{dish:'rice'}).ok);
  assert(!hold('double','watch:supply',{dish:'rice'}).ok);
  assert(net.commitGuestEscrow(g,'supper'));
  assert(!net.refundGuestEscrow(g,'supper'));
  assert.equal(Core.accessibleUnits(g,'rice'),0);
  assert.equal(g.inv.rice,16);
  g.player.x=g.player.y=1424;
  assert.equal(net.refundAllGuestEscrowsForHost(g,'host'),1);
  assert(!net.refundGuestEscrow(g,'crossing'));
  assert.equal(g.inv.wood,60);
  assert.equal(g.coreOverhaul.pocket.wood,10);
  assert.equal(g.coreOverhaul.pocket.iron,3);
  assert.equal(Core.storedUnits(g,'wood'),50);
  console.log('[PASS] Field escrow protects stored goods, prevents double orders and refunds into the original pocket');
}
