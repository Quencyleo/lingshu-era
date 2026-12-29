import assert from 'node:assert/strict';
import * as Industry from '../js/cityIndustry.js';
import { province, CITIES } from '../js/siegeCampaign.js';
import { INITIAL_SETTLEMENTS } from '../js/config.js';
import * as Ops from '../js/spaceOperations.js';
import * as Space from '../js/spacebattle.js';
import * as Port from '../js/starportIndustry.js';
import { GATES, FRONTS } from '../js/spaceFront.js';
import { serializeExtensions, hydrateExtensions } from '../js/saveMigrator.js';
import { dispatchNetCommand, getNetCommand } from '../js/coreRegistry.js';
import { pilot, launch, approach, key, frames, start, seeded, steer, convoy, mine, yard, port, home, element } from './spaceFixture.mjs';

// 使用正常军坊三日工单产出的调令。攻城、建筑和出资由六城专题覆盖。
function withOrders(options) {
  const g=pilot(options);
  g.settlements=structuredClone(INITIAL_SETTLEMENTS);
  for (const st of g.settlements.filter(s=>Object.hasOwn(CITIES,s.id))) {
    st.faction='player';
    const r=province(g,st.id);
    r.mode='annex'; r.level=1;
    Object.assign(r.office,{built:2,active:2,helped:1});
    for (const day of [1,4]) {
      const plan=Industry.plan(st.id,r,1);
      assert(plan.next.includes(Industry.FLIGHT_AID[st.id].use));
      Industry.start(r,2,day);
      for (let d=1;d<=3;d++) assert(Industry.workDay(r,day+d));
      assert.deepEqual(Industry.deliver(r,Industry.current(st.id,r)),[plan.product]);
    }
    assert.equal(r.industry.aid,2);
  }
  g.day=7;
  return g;
}
const command='siege:flight_aid';
const left=(g,id)=>g.siegeCampaign[id].industry.aid;
const button=k=>document.getElementById('sbAid'+k);
const click=btn=>btn.click({stopPropagation(){}});
const consult=(g,i)=>Ops.callCityAid(g,i);

for (const fps of [30,60,120]) seeded(8,()=>{
  const g=withOrders(), sb=launch(g,mine), op=sb.fieldOp;
  assert(button('V').disabled && button('B').disabled);
  assert(button('V').textContent.includes('赤炎降温 ×2'));
  approach(g,sb);
  g.inv.battery=0;
  assert.equal(Ops.controlOperation(g).reason,'materials');
  assert(!consult(g,0).ok);
  g.inv.battery=1;
  key(g);
  assert.equal(g.inv.battery,0);
  assert(!consult(g,0).ok);
  assert(!consult(g,1).ok);
  assert.equal(left(g,'chiyan'),2);
  frames(g,3,fps);
  Ops.syncOperationHud(sb);
  assert(!button('V').disabled);
  Space.handleSpaceBattleKeyDown(g,'KeyV',true);
  assert.equal(left(g,'chiyan'),2,'按住键不花调令');
  click(button('V'));
  assert.equal(op.cooling,32);
  assert.match(op.aid.report,/32 点/);
  assert(!sb.floats.some(f=>f.text===op.aid.report),'矿样浮字不叠加第二份调令文案');
  assert.equal(left(g,'chiyan'),1);
  assert(button('V').hidden && button('B').hidden);
  assert(!consult(g,0).ok && !consult(g,1).ok);
  assert.equal(left(g,'cybertianting'),2);
  frames(g,4.7,fps);
  assert.equal(op.phase,'active','无冷却装具，降温后仍可安全收钻');
  assert.equal(op.depth,5);
  assert(!g.inv.void_crystal);
  key(g);
  const receipt=op.controls;
  assert.equal(receipt.home.textContent,'H 卸货返航');
  assert(!receipt.home.hidden);
  assert.match(receipt.detail.textContent,/曜镜台/);
  receipt.home.click({stopPropagation(){},detail:2});
  assert.equal(g.spaceBattle,sb,'双击收钻不可接着触发离场');
  click(receipt.home);
  click(receipt.home);
  assert(!g.spaceBattle);
  assert.equal(g.inv.void_crystal,1);
  assert.equal(g.starportIndustry.fieldOps.drill.cleared,1);
  const old=serializeExtensions(g), other=pilot({ships:false});
  other.settlements=structuredClone(g.settlements);
  hydrateExtensions(other,old);
  assert.equal(left(other,'chiyan'),1);
  assert.equal(left(other,'cybertianting'),2);
  assert(!other.spaceBattle);
  delete old.siege_campaign.data.chiyan.industry;
  hydrateExtensions(other,old);
  assert.equal(left(other,'chiyan'),0);
});
console.log('[PASS] 真实军坊结单、缴费与降温按钮，三帧率保住第五层，一航限一令，旧档不补发');

seeded(20,()=>{
  const g=withOrders(), sb=start(g,mine), op=sb.fieldOp;
  frames(g,1.2);
  assert.equal(op.depth,1);
  sb.cargoUsed=sb.cargoCapacity-op.reserve;
  assert(!consult(g,1).ok);
  assert.equal(left(g,'cybertianting'),2);
  sb.cargoUsed=0;
  assert(key(g,'KeyB'));
  assert.equal(op.depth,2);
  assert.equal(op.reserve,6);
  assert.equal(left(g,'cybertianting'),1);
  assert.equal(sb.cargoUsed,0);
  assert.equal(op.wave,1,'跃层也触发矿脉伏兵');
  frames(g,4.8);
  assert.equal(op.depth,5);
  frames(g,1.7);
  assert.equal(op.phase,'lost','跃层仍须手动收钻');
  home(g);
  assert(!g.inv.void_crystal);
  assert.equal(left(g,'cybertianting'),1,'烧毁不退调令');
});
console.log('[PASS] 天门跃层检查余舱、沿用矿样预留和伏击，过热照常烧毁');

seeded(24,()=>{
  const g=withOrders(), sb=start(g,yard), op=sb.fieldOp;
  assert(!consult(g,0).ok);
  for(let i=0;i<600 && op.attached;i++) {
    steer(g,sb,op.destination);
    Space.updateSpaceBattle(g,1/60);
  }
  assert.equal(op.integrity,1);
  assert(!op.attached);
  g.keys={};
  assert(key(g,'KeyV'));
  assert.equal(left(g,'mojia'),1);
  assert(op.attached);
  assert.equal(op.integrity,2);
  assert(!consult(g,1).ok);
  assert.equal(g.inv.iron,14);
  home(g);
  assert(!g.inv.mech_core);
});
seeded(24,()=>{
  const g=withOrders(), sb=start(g,yard), op=sb.fieldOp;
  g.keys={KeyA:true};
  key(g,'ShiftLeft');
  frames(g,0.1); g.keys={};
  assert(!op.attached);
  assert(consult(g,0).ok && op.extraCable>0);
  frames(g,1.6);
  assert(op.attached && !op.extraCable,'收回临时绞盘后恢复原缆长');
  home(g);
});
seeded(15,()=>{
  const g=withOrders(), sb=start(g,yard), op=sb.fieldOp;
  const untouched=op.mines.map(m=>m.hp);
  click(button('B'));
  assert.equal(op.mines[0].hp,0);
  assert.deepEqual(op.mines.slice(1).map(m=>m.hp),untouched.slice(1));
  assert.equal(left(g,'xuantian'),1);
  assert.equal(left(g,'mojia'),2);
  home(g);
});
console.log('[PASS] 实触磁雷、墨家修舱、跃迁断缆遥接、玄天精准清障，未交货不入库');

seeded(3,()=>{
  const g=withOrders(), before=g.inv.credits;
  const sb=start(g,port),op=sb.fieldOp;
  assert(!consult(g,0).ok && !consult(g,1).ok);
  frames(g,2.4);
  assert(key(g,'KeyV'));
  assert.equal(op.guard,6);
  const shield=sb.flagship.shield;
  assert.equal(Ops.controlOperation(g).reason,'guarded');
  assert.equal(sb.flagship.shield,shield);
  assert(Ops.hitCourier(sb,{team:'enemy',...op.point,dmg:500}));
  assert.equal(op.hp,op.maxHp);
  home(g);
  assert.equal(g.inv.credits,before-80);
  assert.equal(left(g,'qingyun'),1);
});
seeded(1,()=>{
  const g=withOrders(), before=g.inv.credits;
  const sb=start(g,port), op=sb.fieldOp;
  frames(g,2.4);
  assert(Ops.hitCourier(sb,{team:'enemy',...op.point,dmg:115}));
  const hp=op.hp;
  assert(consult(g,1).ok);
  assert.equal(op.hp,hp+Math.ceil(op.maxHp*0.4));
  assert.equal(left(g,'baigu'),1);
  convoy(g,sb);
  assert.equal(op.phase,'secured');
  assert.equal(g.inv.credits,before-80);
  home(g);
  assert.equal(g.inv.credits,before+140+Math.round(op.score*2.2));
  assert.equal(left(g,'qingyun'),2);
});
console.log('[PASS] 舟盾保护真实弹道、避免重复扣盾、白骨救护影响评级和押金结算');

seeded(19,()=>{
  const g=withOrders(), sb=start(g,mine), op=sb.fieldOp;
  frames(g,3);
  Ops.syncOperationHud(sb);
  const stale=button('V'), request={sortie:op.sortie,index:0}, def=getNetCommand(command);
  assert(!def.allowGuest && !def.actorLocal);
  assert(!def.executeHost(g,request,{isRemoteGuest:true}).ok);
  g.isHost=false; assert(!consult(g,0).ok); g.isHost=true;
  for (const isHost of [true,false]) {
    g.multiplayer={connected:true,isHost};
    assert(!consult(g,0).ok);
    assert(!def.executeHost(g,request,{}).ok);
  }
  g.multiplayer=null;
  g._coopSaveIsolated=true; assert(!consult(g,0).ok); delete g._coopSaveIsolated;
  sb.coop={isRunHost:true}; assert(!consult(g,0).ok); delete sb.coop;
  sb.front={id:'watch'}; assert(!consult(g,0).ok); delete sb.front;
  op.paid=false; assert(!consult(g,0).ok); op.paid=true;
  for(const index of ['0',null,2,-1,1.1]) assert(!consult(g,index).ok);
  const town=g.settlements.find(s=>s.id==='chiyan');
  town.faction='corp'; assert(!consult(g,0).ok); town.faction='player';
  assert.equal(left(g,'chiyan'),2);
  home(g);
  const next=start(g,mine);
  frames(g,3);
  click(stale);
  assert(!dispatchNetCommand(g,command,request).ok);
  assert(!next.fieldOp.aid);
  assert.equal(left(g,'chiyan'),2);
  assert(consult(g,0).ok);
  assert.equal(left(g,'chiyan'),1);
  home(g);
});
{
  const g=withOrders({ships:false}), sb=launch(g,port);
  approach(g,sb);
  assert.equal(Ops.controlOperation(g).reason,'shuttle');
  assert(!consult(g,0).ok);
  home(g);
  assert.equal(left(g,'qingyun'),2);
  const bare=pilot(), trip=start(bare,mine);
  assert(!trip.fieldOp.controls.orders);
  assert(!consult(bare,0).ok);
  home(bare);
  const front=withOrders(), battle=launch(front,'blockade_fleet');
  assert(!battle.fieldOp);
  assert(!consult(front,0).ok);
  Space.endSpaceBattle(front,false);
  assert.equal(left(front,'chiyan'),2);
}
console.log('[PASS] 访客、联机房主、隔离世界、失地、接驳船、封锁战、旧航号与过期按钮均不扣令');

// 互跳只选区，不能自动付费、开战或投产。
for (const id of GATES) {
  const g=withOrders(), st=g.starportIndustry, def=FRONTS[id];
  const show=zone=>{
    const host=element('div');
    Port.mountFlightWorkshop(g,host,zone);
    return host.children[0];
  };
  let calls=0;
  Object.assign(g.ui,{currentModal:'worldmap',renderModal(){calls++;},openModal(page){assert.equal(page,'worldmap');calls++;}});
  st.posts.route=id;
  Object.assign(st.posts[id],{wins:1,owned:true});
  const action=()=>show('blockade_fleet').children[1].children.at(-1);
  const before={...g.inv}, choose=action();
  assert.equal(choose.dataset.supply,def.area);
  choose.onclick();
  assert.deepEqual(g.ui._astrolabeSelection,{kind:'space_zone',id:def.area});
  assert(!g.spaceBattle);
  const brief=show(def.area).children[1].children[2];
  assert.equal(brief.children[0].dataset.planPost,id);
  assert.match(brief.children[1].textContent,/V .+×2 \/ B .+×2/);
  st.posts.route=GATES.find(k=>k!==id);
  brief.children[0].onclick();
  assert.equal(st.posts.route,id);
  assert.equal(calls,2);
  assert.deepEqual(g.ui._astrolabeSelection,{kind:'space_zone',id:'blockade_fleet'});
  assert(!st.posts[id].online);
  assert.equal(Port.orderStarship(g,'restore_post',id).reason,'no_yard');
  st.fieldOps[def.mode].cleared=1;
  action().onclick();
  assert.deepEqual(g.ui._astrolabeSelection,{kind:'works_plan',id:'surface_shipyard'});
  const tile={building:{id:'surface_shipyard',powered:false},x:20,y:15};
  g.world.tiles=[[tile]];
  action().onclick();
  assert.deepEqual(g.ui._astrolabeSelection,{kind:'megastructure',id:'surface_shipyard_21_16'});
  assert.deepEqual(g.inv,before);
  tile.building.powered=true;
  for(const [item,n] of Object.entries(def.cost)) g.inv[item]=n;
  const build=action();
  assert(!build.disabled && build.textContent.includes('投产'));
  build.onclick();
  assert(st.posts[id].online);
  for (const item in def.cost) assert.equal(g.inv[item],0);
  assert.equal(Port.orderStarship(g,'restore_post',id).reason,'online');
  assert.equal(left(g,'chiyan'),2);
}
console.log('[PASS] 三座前哨与对应作业区互跳，断电直达原船坞，复电投产按实扣款');
