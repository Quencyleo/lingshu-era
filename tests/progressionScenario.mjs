// 可选长测。每次在全新进程中运行，例如
//   node tests/progressionScenario.mjs idle 36 12761
//   node tests/progressionScenario.mjs farm 36 12761
//   node tests/progressionScenario.mjs study 55 12761
//   node tests/progressionScenario.mjs rebuild 55 12761
// 本机每局约 1~3 分钟。固定普通开局、20 Hz、单倍模拟步进，跳过序幕、绘制、声音和磁盘存档。
// idle 无人工输入。farm 守四块田、按季播种、木剑自卫、买聚气丹、调制、选题、炼丹和破境。
// study 同上，额外在身边的台子亲自研习。rebuild 筑基前若原址丹灶被毁，还会尝试买料补建。
// 所有投入都来自开局、产出或实付交易。只在营地活动，不探秘境、不打擂、不重建全村。
// 移动和攻击走输入状态。建造、播种、买卖等直接调用实机处理函数，界面、事件通知和存档用空实现。
// 固定策略用来定位实际卡点。它省掉了思考与操作耗时，也不会应变，不能据此认定真人可玩时长。
// 每个节点是游戏日、时刻及宗门累计战果。守军独自击杀另列，不能视为掌门刷怪获得的修为。
import { LingShuGame } from '../js/game.js';
import * as World from '../js/world.js';
import * as Core from '../js/coreOverhaul.js';
import * as Net from '../js/netAuthority.js';
import * as Reg from '../js/coreRegistry.js';
import * as Catalog from '../js/config.js';
import * as Market from '../js/strategy.js';
import * as Kit from '../js/sandboxFusion.js';
import * as Path from '../js/cultivationPath.js';

const mode = process.argv[2] || 'idle';
const days = Number(process.argv[3] || 36), seed = Number(process.argv[4] || 12761);
if (!['idle','farm','study','rebuild'].includes(mode) || !Number.isSafeInteger(days) || days < 1 || days > 365 ||
    !Number.isSafeInteger(seed) || seed < 1 || seed > 0x7fffffff) {
  throw new Error('node tests/progressionScenario.mjs [idle|farm|study|rebuild] [1..365] [seed]');
}
const active = mode !== 'idle', study = mode === 'study' || mode === 'rebuild';
let randomState = seed, clock = 1800000000000;
Math.random = () => ((randomState = (Math.imul(randomState,1664525)+1013904223) >>> 0) / 4294967296);
Date.now = () => clock;
const nop=()=>{};
const proxy=()=>new Proxy({},{get:(u,k)=>k in u?u[k]:nop});
const vl=()=>({classList:proxy(),style:proxy(),dataset:{},appendChild:nop,remove:nop,addEventListener:nop,querySelector:()=>null,querySelectorAll:()=>[],setAttribute:nop});
globalThis.document={body:vl(),getElementById:()=>null,querySelector:()=>null,querySelectorAll:()=>[],createElement:vl,addEventListener:nop};
globalThis.window={addEventListener:nop};
globalThis.localStorage={getItem:()=>null,setItem:nop,removeItem:nop};
globalThis.requestAnimationFrame=nop;
function session(){
 return Object.assign(Object.create(LingShuGame.prototype),{
  day:1,simElapsed:0,elapsed:0,ui:proxy(),audio:proxy(),camera:{},keys:{},mouse:{},events:proxy(),_showEntryControlsGuide:nop,
  _syncSquadOrderUi:nop,addLog:nop,toast:nop,spawnParticles:nop,spawnFloat:nop,addScreenShake:nop,
  pendingSaveQueue:[],_slotOpGen:{},saveGame:nop,settings:{},running:true
 });
}

const g = session();
g.startNewGame({seed, skipPrologue:true, playerName:'行者', sectName:'听泉', guided:false,
  scenario:'classic_sect', difficulty:'standard', origin:'cultivator'});
Net.initNetAuthority(g);
const p=g.player, w=g.worlds.surface;
const use = id => g.useConsumable(id);
Object.assign(g.ui,{currentModal:null,currentTab:null,_fishingMiniVisible:false,hotkeyOverlayOpen:false,radialWheelOpen:false,_capturingKeybindAction:null,receiptRail:null,hasMovement:false});
Object.assign(g,{fishing:{active:false},lastTime:0,hudTick:0,renderer:{render:nop},_pollGamepad:nop,_syncGpuCanvasVisibility:nop,_recordFrameMetrics:nop,_autosaveSuspended:true,settings:{},_updateMouseWorld:nop});

g.controlMode='rpg'; g.speed=1; g.activeHotbar=0;
function frame() {
  clock += 50;
  g._stepLoopFrame(g.lastTime+50);
}
function record(event, detail) {
  const st=Core.evaluateBreakthroughRequirements(g);
  const item = id => g.inv[id] || 0;
  const data = {
    event, detail, day:g.day, hour:+g.timeOfDay.toFixed(1), seconds:Math.round(g.simElapsed),
    kills:g.stats.kills, guards:g.stats.guardKills||0, realm:p.realm, cult:Math.floor(p.cult), goal:st.reqCult,
    practice:Math.floor(Path.practice(g).total), hp:Math.ceil(p.hp), hunger:Math.floor(p.hunger),
    handHarvest:m.handharvest||0, pills:item('pill_foundation'), stones:item('spirit_stone'),
    credits:item('credits'), techs:g.unlockedTechs, missing:st.missingText,
  };
  console.log(JSON.stringify(data));
}

const action=(id,args)=>Reg.dispatchNetCommand(g,id,args);
const trade=(mode,id,qty=1)=>action('market:trade',{mode,id,qty});
const t=(x,y)=>World.getTile(w,x,y,true);
const inc=(id,v=1)=>m[id]=(m[id]||0)+v;
const m={};
function build(id,tx,ty){
 g.buildSelection=id;g.hoverTile={tx,ty};g._placeBuildingAtHover();g.clearBuildSelection();
 g.hoverTile=null;
 return t(tx,ty).building?.id===id;
}
const plots=[[46,46],[47,46],[46,47],[47,47]];
function tend(){
 for(let i=0;i<plots.length;i++){
  const [x,y]=plots[i],tile=t(x,y);
  if(Math.hypot(p.x/32-x-.5,p.y/32-y-.5)<3.65&&tile.crop?.stage==='ripe'){g._harvestFarmPlot(tile);if(tile.crop?.stage!=='ripe')inc('handharvest');return;}
 }
 for(let i=0;i<plots.length;i++){
  const [x,y]=plots[i],tile=t(x,y);
  if(Math.hypot(p.x/32-x-.5,p.y/32-y-.5)>3.65)continue; if(tile.crop && tile.moisture<.32){g._fieldCommand(tile,'farming:tend',{mode:'water'},()=>{});return;}
  if(tile.crop||!tile.tilled)continue;
  const want=['seed_rice','seed_lingzhi','seed_icelotus','seed_bloodginseng'][i];
  for(const id of [want,'seed_rice','seed_lingzhi']) {
   const def=Catalog.CROPS[Catalog.ITEMS[id].crop];
   if(!def.seasons.includes(Catalog.SEASONS[g.seasonIdx].id))continue;
   if(!(g.inv[id]>0) && g.inv.credits>=Market.getBuyPrice(g,id))trade('buy',id,1);
   if(g.inv[id]>0) {
     g._fieldCommand(tile,'farming:sow',{seed:id},()=>{});
     if(tile.crop)inc('planted');return;
   }
  }
 }
}
function daily(){
 if (mode === 'rebuild' && p.realm === 2 && g.inv.pill_foundation > 0 && !t(43,45).building) {
   const cost = Catalog.BUILDINGS.alchemy_stove.cost;
   const quantities = () => Object.fromEntries(Object.keys(cost).map(id=>[id,g.inv[id] || 0]));
   const first = quantities(), credits = g.inv.credits;
   for (const [id,n] of Object.entries(cost)) {
     const need = n - first[id];
     if (need > 0 && g.inv.credits > Market.getBuyPrice(g,id)*need + 100) trade('buy',id,need);
   }
   const supplied = quantities();
   if (build('alchemy_stove',43,45)) {
     const after = quantities();
     const delta = (a,b) => Object.fromEntries(Object.keys(cost).map(id=>[id,a[id]-b[id]]));
     inc('rebuilt');
     record('rebuild',{paid:credits-g.inv.credits,bought:delta(supplied,first),spent:delta(supplied,after)});
   }
 }
 const techId=['agriculture','alchemy_array'].find(id=>!g.hasTech(id));
 if(techId)action('research:select',{techId});
 if(g.day===8)for(let i=0;i<4;i++)inc('build',+build('wood_wall',40+i,42));
 if(g.inv.spirit_stone<20 && g.inv.credits>720)trade('buy','spirit_stone',Math.min(5,20-g.inv.spirit_stone));
 if(g.hasTech('alchemy_array') && (g.inv.pill_foundation||0)<3 && g.inv.spirit_stone>=14 && g.inv.icelotus>0&&g.inv.bloodginseng>0)
   if(Kit.craftRecipe(g,'brew_found',1).ok)inc('brewfound');

 for(const [id,safe] of [['rice',12],['lingzhi',6],['leather',12],['monster_essence',12]])if(g.inv[id]>safe+3)trade('sell',id,g.inv[id]-safe);
 if(g.inv.credits>=Market.getBuyPrice(g,'pill_qi')+100 && (g.inv.pill_qi||0)<2)trade('buy','pill_qi');
 if(!Path.practice(g).queue.length && g.inv.rice>=5 && g.inv.wood>=2 && g.player.realm<=1){
   const result=action('cultivation:brew',{crop:'rice',count:1,realm:p.realm});if(result.ok)inc('infused');
 }
}
function live(i){
 if(i%4===0){
  const cx=45.6*32,cy=45.6*32;
  g.keys={KeyA:p.x>cx+6,KeyD:p.x<cx-6,KeyW:p.y>cy+6,KeyS:p.y<cy-6};
 }
 if(study && i%10===0 && !p.researchingBench && g.research?.activeTechId && Math.hypot(p.x/32-46.5,p.y/32-45.5)<=2)action('research:bench',{tx:46,ty:45});

 if(i%4===0){
  let best=107,target;
  for(const e of g.getCurrentEnemies()){
   const d=Math.hypot(e.x-p.x,e.y-p.y);
   if(e.hp>0 && d<best){target=e;best=d;}
  }
  g.mouse.down=!!target;
  if(target){g.mouse.worldX=target.x;g.mouse.worldY=target.y;}
 }
 if(i%20===0){
  const health=p.hp/p.maxHp;
  if((p.hunger<50||health<.5)&&p.hp>0){
   const id=['spirit_meal','ration','rice','bandage'].find(id=>g.inv[id]>(id==='rice'?2:0)&&(id!=='bandage'||health<.5));
   if(id && use(id))inc('food');
  }
  if(!Path.medicineStatus(g) && p.cult<Catalog.REALMS[p.realm].reqCult && g.inv.pill_qi>0 && use('pill_qi'))inc('doses');
  if(i%60===0 && Core.evaluateBreakthroughRequirements(g).ok){
   const res=g.attemptBreakthrough(); if(res.ok){record('advance');inc('break');}
  }
  if(g.mouse.down)return;
  tend();
 }
}

const begin = performance.now();
console.log(JSON.stringify({mode,days,seed,scenario:g.openingConfig?.scenario,difficulty:g.openingConfig?.difficulty,origin:g.chosenOrigin}));
record('opening');
if (active) {
  for (let i=0;i<7;i++) { g.keys={KeyD:true,KeyS:true}; frame(); }
  g.keys={};
  for (const [id,x,y] of [
    ['campfire',42,45],['alchemy_stove',43,45],
    ['research_bench',study?46:45,study?45:43],['wood_wall',43,46],
  ]) inc('build',+build(id,x,y));
  daily();
}
let day=g.day, next=0;
const milestones=[10,20,30,50,100,200,300];
for (let i=0;i<days*2500;i++) {
  if (active) live(i);
  frame();
  if (g.stats.kills >= milestones[next]) record('kills_'+milestones[next++]);
  if (day!==g.day) {
    day=g.day;
    if (day%5===0) record('dawn');
    if (active && day<=days) daily();
  }
  if (active && g.activeEvent) {
    const choice=g.activeEvent.choices?.find(c=>!c.unavailable?.(g));
    if (choice) { g.activeEvent=null; choice.run(g); inc('choice'); }
  }
  if (g.day>days || g.paused || !g.running) break;
}
record('end');
console.log(JSON.stringify({actions:m,wallSeconds:+((performance.now()-begin)/1000).toFixed(2),
  stoppedEarly:g.day<=days, event:g.activeEvent?.title, paused:g.paused}));
