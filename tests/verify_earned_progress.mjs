import assert from 'node:assert/strict';
import {evaluateQuests,getIndustryTutorialStatus} from '../js/strategy.js';
import {clearFieldMessages,showFieldMessage} from '../js/fieldSignals.js';

const props=['campfire','spirit_lamp','drill','belt','belt','wind_gen','collector','sect_palace','drill'];
const line=props.map((id,x)=>({x,y:0,building:{id},crop:{id:'rice'}}));
const g={worlds:{surface:{width:line.length,height:1,tiles:[line]}},player:{},stats:{},settlements:[],
  completedQuests:[],unlockedTechs:[],inv:{},day:1,addItem(id,n){this.inv[id]=(this.inv[id]||0)+n}};
const check=()=>{
  evaluateQuests(g);
  return getIndustryTutorialStatus(g);
};
assert.equal(check().stepsDone,0);
assert.deepEqual(g.completedQuests,[]);
assert.equal(g.questProgress.q_farm,0);
g.stats.cropsPlanted=3;
const build=(i,options={})=>Object.assign(line[i].building,{playerBuilt:true,...options});
build(0,{hostile:true});
build(1,{blueprint:true});
build(2,{ancient:true});
build(3);
build(4,{blueprint:true});
build(5);
assert.equal(check().stepsDone,1);
assert.equal(g.questProgress.q_factory,2);
assert.deepEqual(g.completedQuests,[]);
g.stats.cropsPlanted=4;
line[1].building.blueprint=false;
line[7].building.builtByCoop='guest';
build(8);
g.multiplayer={connected:true,isHost:false};
assert.equal(check().stepsDone,3);
assert.deepEqual(g.inv,{});
g.multiplayer.isHost=true;
assert.equal(check().completed,false);
assert.deepEqual(g.completedQuests,['q_farm','q_light','q_factory']);
assert.deepEqual(g.inv,{credits:80,seed_lingzhi:4,wood:15,spirit_meal:2,iron:16,copper:12,science:40});
g.stats.industrialDelivered=1;
assert.equal(check().completed,true);
assert.equal(g.inv.credits,80);
g.stats.cropsPlanted=0;
check();
assert.ok(g.completedQuests.includes('q_farm'));
assert.equal(g.inv.credits,80);

// 消息层不写游戏状态，重入、弹窗切换、旧世界释放均不复活旧提示。
const make=()=>({children:[],classList:new Set(),setAttribute(){},replaceChildren(...kids){this.children=kids;},
  appendChild(k){this.children.push(k)}});
const root=make();
root.classList.contains=k=>root.classList.has(k);
const ui={_logBuffer:[],game:{day:1,running:true},addLogEntry(msg){this._logBuffer.unshift({day:1,msg})}};
const show=(s,k)=>showFieldMessage(ui,root,s,k);
const current=()=>root.children[0]?.children.map(el=>el.textContent).join('');
try {
  globalThis.document={createElement:make};
  show('织机收到细麻');
  show('妖兽来袭','warn');
  show('妖兽来袭','warn');
  show('装车完毕','good');
  assert.equal(current(),'妖兽来袭×2');
  assert.equal(root.children.length,1);
  assert.equal(ui._logBuffer.length,1);
  root.classList.add('modal-active');
  show('灵石不足','warn');
  assert.equal(current(),'灵石不足');
  assert.equal(ui._logBuffer.length,3);
  ui._logBuffer=[];
  show('新的一日');
  assert.equal(current(),'新的一日');
} finally {
  clearFieldMessages(ui);
  delete globalThis.document;
}
assert.equal(root.children.length,0);
console.log('[PASS] Actual sowing, completed construction, first delivery, guest isolation, notice coalescing');
