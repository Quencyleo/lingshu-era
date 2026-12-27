import assert from 'node:assert/strict';
import * as Space from '../js/spacebattle.js';
import * as Port from '../js/starportIndustry.js';
import * as Ops from '../js/spaceOperations.js';
import { ITEMS } from '../js/config.js';

const noop=()=>{};
const elements=new Map();
const drawing=new Proxy({
  createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
  getImageData:(x,y,w,h)=>({data:new Uint8ClampedArray(w*h*4)}),
  createLinearGradient:()=>({addColorStop:noop}), createRadialGradient:()=>({addColorStop:noop}),
  measureText:t=>({width:t.length*7}),
},{get:(obj,k)=>k in obj?obj[k]:noop});
function element(tag) {
  const bySelector=new Map();
  return {tagName:tag.toUpperCase(),dataset:{},style:{},children:[],innerHTML:'',
    remove(){elements.delete(this.id);},appendChild(el){this.children.push(el); if (el.id) elements.set(el.id,el);return el;},
    classList:{add:noop,remove:noop,toggle:noop,contains:()=>false},
    getContext:()=>drawing, toDataURL:()=>'',addEventListener(k,fn){this[k]=fn;},
    setAttribute:noop,getAttribute:noop,removeEventListener:noop,querySelectorAll:()=>[],
    querySelector(key){if(!bySelector.has(key)) bySelector.set(key,element('span'));return bySelector.get(key);},
  };
}
globalThis.ImageData??=class {constructor(data,w,h){this.data=data;this.width=w;this.height=h;}};
globalThis.window={innerWidth:1280,innerHeight:720,devicePixelRatio:1,addEventListener:noop,removeEventListener:noop};
globalThis.document={head:element('head'),body:element('body'),createElement:element,
  getElementById:id=>elements.get(id),querySelector:()=>null,querySelectorAll:()=>[],addEventListener:noop,removeEventListener:noop};

function pilot({ships=true,realm=2}={}) {
  const sw={tiles:[],layer:'surface',w:64,h:64,spawnX:32,spawnY:32};
  const g={day:2,year:1,era:2,seasonIdx:0,timeOfDay:13,running:true,paused:false,speed:1,
    activeLayer:'surface',worlds:{surface:sw},world:sw,keys:{},isHost:true,
    canvas:{width:1280,height:720,getBoundingClientRect:()=>({width:1280,height:720})},
    player:{x:1024,y:1024,realm,qi:100,hp:160,maxHp:160,maxQi:100,weapon:'wood_sword',armor:'cloth_robe',activeBuffs:[]},
    disciples:[],beasts:[],enemies:{surface:[],cavern:[],siege:[]},projectiles:[],effects:[],particles:[],floats:[],lootDrops:[],
    inv:{credits:4000,battery:10,iron:16,chip:4,copper:9,spirit_stone:11}, ITEMS,
    cosmos:{pendingRelicChoices:null,relics:[],nodes:[]},ownedEquip:['wood_sword','cloth_robe'],unlockedTechs:[],
    stats:{kills:0,achievements:{}},ui:{updateHud:noop,closeModal:noop},audio:{play:noop,setMood:noop,setBossPhase:noop},
    getCurrentWorld:()=>sw,addItem(id,n) {this.inv[id]=(this.inv[id]||0)+n;return true;},
    toast:noop,addLog:noop,syncBackpack:noop,spawnFloat:noop,spawnParticles:noop,unloadOrbitalFreight(goods){this.loose=goods;},
  };
  if (ships) assert(Port.orderStarship(g,'buy','swift_corvette').ok);
  return g;
}
const launch=(g,id,mode)=>Port.launchSpaceZone(g,id,Space.startSpaceBattle,mode);
const key=(g,code='KeyC')=>Space.handleSpaceBattleKeyDown(g,code);
function frames(g,n,fps=60) {
  for(let i=0;i<Math.round(n*fps);i++) Space.updateSpaceBattle(g,1/fps);
}
function approach(g,sb) {
  const op=sb.fieldOp;
  assert.equal(key(g),true);
  assert(op.approach);
  for(let i=0;i<300 && op.approach;i++) Space.updateSpaceBattle(g,1/60);
  assert(!op.approach);
  assert.equal(op.phase,'ready');
}
function seeded(value,callback) {
  const rnd=Math.random;
  let state=value>>>0;
  Math.random=()=>((state=(Math.imul(1664525,state)+1013904223)>>>0)/4294967296);
  try{return callback();}finally{Math.random=rnd;}
}
function steer(g,sb,goal) {
  const f=sb.flagship,dx=goal.x-f.x,dy=goal.y-f.y;
  g.keys={KeyW:dy < -24,KeyS:dy>24,KeyA:dx < -24,KeyD:dx>24};
}
function convoy(g,sb,guard=true,shoot=true,fps=60) {
  const op=sb.fieldOp,f=sb.flagship;
  for(let i=0;i<45*fps && op.phase==='active';i++) {
    steer(g,sb,op.point);
    if(guard && op.guard<=0 && op.cooldown<=0 && f.shield>f.maxShield*.15 && Math.hypot(op.point.x-f.x,op.point.y-f.y)<210) key(g);
    const target=sb.enemies[0];
    if(shoot && target){
      sb._mouseViaHandler=true;
      sb.mouseScreenX=target.x-sb.camera.x+640;
      sb.mouseScreenY=target.y-sb.camera.y+360;
      sb.mouseDown=true;
    }
    Space.updateSpaceBattle(g,1/fps);
  }
}
const mine='asteroid_belt',yard='derelict_graveyard',port='trade_starport';
function start(g,id,mode) {
  const sb=launch(g,id,mode);
  assert.equal(sb.fieldOp.def,Ops.FIELD_KITS[id]);
  const before={...g.inv};
  approach(g,sb);
  assert.deepEqual(g.inv,before,'navigation has no fee');
  assert.equal(key(g),true);
  assert.equal(sb.fieldOp.phase,'active');
  assert.equal(Space.handleSpaceBattleKeyDown(g,'KeyC',true),true);
  assert.equal(sb.fieldOp.phase,'active','holding down C cannot start and finish');
  Space.renderSpaceBattle(drawing,g.canvas,g);
  return sb;
}
function home(g) {
  assert(key(g,'KeyH'));
  assert(!g.spaceBattle);
  assert.equal(g.activeLayer,'surface');
}

const aim=(sb,target)=>{
  sb._mouseViaHandler=true;
  sb.mouseScreenX=target.x-sb.camera.x+640;
  sb.mouseScreenY=target.y-sb.camera.y+360;
  sb.mouseDown=true;
};
function fight(g,sb,tactic,fps=60,maneuver) {
  const front=sb.front,p=front.stations[0],f=sb.flagship;
  if (tactic==='take' && p.status==='hostile') key(g);
  for(let i=0; i<fps*140 && g.spaceBattle && !sb.victorySeq && !sb.defeatSeq; i++){
    if(tactic==='take' && !front.approach && p.status==='hostile' && !front.capturing) key(g);
    if (f.shield<f.maxShield*0.25) key(g,'KeyR');
    if (tactic==='guard') {
      if (!f.qCd && i>24) key(g,'KeyQ');
      if (!f.eCd && i>12) key(g,'KeyE');
      if (!f.fCd && i>8) key(g,'KeyF');
    }
    const pod=front.pods.find(p=>p.hp>0 && p.kind==='siege');
    const target=p.status==='hostile' && tactic==='smash'?p:pod || sb.boss;
    maneuver?.(g,sb);
    aim(sb,target);
    Space.updateSpaceBattle(g,1/fps);
    if(i%143===0) Space.renderSpaceBattle(drawing,g.canvas,g);
  }
  assert(sb.victorySeq && !sb.defeatSeq,front.id+' · '+tactic+' · '+fps);
  assert.equal(sb.boss.hp,0);
  assert(key(g,'Escape'));
  assert(!g.spaceBattle);
}

export {aim,fight,drawing,element,pilot,launch,key,frames,approach,seeded,steer,convoy,mine,yard,port,start,home};
