// 开局三种生成路径、存读档、联机心愿册、镇民日夜问候与真实四向立绘。
import assert from 'node:assert/strict';
import { LingShuGame } from '../js/game.js';
import { UIManager } from '../js/ui.js';
import { renderGraphicalColonyRoster } from '../js/visualUiComplete.js';
import * as A from '../js/characterAppearance.js';
import * as Colony from '../js/colonySim.js';
import { rollPartyForScenario } from '../js/intro.js';
import { getPortraitDataUrl, renderPortraitFrame } from '../js/portraits.js';
import { createSurfaceWorld,serializeWorld,hydrateWorld } from '../js/world.js';
import { stampTownsAndEcology } from '../js/livingWorld.js';
import { greetResident } from '../js/townResidents.js';
import { renderSectLives } from '../js/sectLives.js';
import { getSyncChannel } from '../js/coreRegistry.js';
import { packAppearance,unpackAppearance } from '../js/multiplayer.js';
import { installHeadlessCanvasShim, lintRgbaAsset } from '../tools/pixel_workbench.mjs';

const keys = ['su_qingqiu','chen_mobai','gu_changfeng'];
const crew = keys.map((key,i)=>Colony.createOpeningDisciple(44+i*17,39,key));
const ui = Object.create(UIManager.prototype);
const copy = obj => JSON.parse(JSON.stringify(obj));
const distinct = rows => {
  const fields=['bodyIdx','hairIdx','faceIdx','eyeIdx','outfitIdx'];
  for (const key of fields) assert.equal(new Set(rows.map(d=>d.appearance[key])).size,rows.length,key);
};
const lint = (d,kind,dir,frame) => {
  const {w,h,rgba,part,mat} = A.renderAppearanceSurface(d,kind,dir,frame);
  const id = d.name + '_' + dir + '_' + frame;
  assert.deepEqual(lintRgbaAsset(rgba,w,h,{id,part,mat,profile:'character',isPortrait:kind==='portrait'}).issues,[],id);
  return Buffer.from(rgba);
};
const bodies = new Set(), trades = new Set(), crowns = new Set();
const draw = Math.random;
try {
  let seed=913421;
  Math.random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
  for (let i=0;i<512;i++) {
    const candidates = i%2 ? rollPartyForScenario('crashlanded') : [0,1,2].map(k=>{
      const role=k===2?'soldier':'worker';
      return {...Colony.rollColonistCandidate(50000+i*99+k*97,role),role};
    });
    candidates.forEach((d,k)=>ui._ensureStudioEntity(d,50000+i*3+k,false));
    const before = copy(candidates.map(({appearance,...info})=>info));
    A.styleOpeningRoster(candidates);
    distinct(candidates);
    assert.deepEqual(copy(candidates.map(({appearance,...info})=>info)),before);
    assert.equal(new Set(candidates.map(d=>A.HAIR_STYLES[d.appearance.hairIdx].topBun)).size,3);
    for (const d of candidates) {
      const {appearance:ap} = d;
      assert.deepEqual(unpackAppearance(packAppearance(ap)),ap);
      assert.equal(d.gender,ap.gender);
      bodies.add(ap.bodyIdx);
      if (d.role==='worker') trades.add(d.adulthoodId);
      crowns.add(ap.hairIdx);
    }
  }
} finally { Math.random=draw; }
assert.equal(bodies.size,A.BODY_TYPES.length);
assert.equal(crowns.size,A.HAIR_STYLES.length);
assert.equal(trades.size,Colony.ADULTHOOD_CATALOG.length);
console.log('[PASS] 512 opening parties',bodies.size,'body types',crowns.size,'hairstyles',trades.size,'careers, no stat edits');

const save = rows => {
  const data={worlds:{surface:{tiles:[[{x:0,y:0,ground:'grass'}]]}},
    player:{name:'掌门',hp:100,maxHp:100,x:12,y:34},day:1,disciples:rows,activeLayer:'surface',inv:{}};
  const result=Object.create(LingShuGame.prototype)._validateAndSanitizeSaveData(copy(data));
  assert.ok(result.ok,result.reason);
  return result.data.disciples.map((d,i)=>Colony.ensureDiscipleProfile(d,i));
};
distinct(crew);
const recovered=save(crew);
for (const [i,d] of recovered.entries()) {
  const again=Colony.createOpeningDisciple(1000,2000,keys[i]);
  for(const k of ['name','gender','age','adulthoodId','childhoodId','appearanceSeed','appearance']) {
    assert.deepEqual(d[k],crew[i][k],k);
    assert.deepEqual(d[k],again[k],k);
  }
  for(const dir of A.CHAR_DIRS){
    for(let f=0;f<4;f++) {
      const pixels=lint(d,'map',dir,f);
      assert.deepEqual(pixels,Buffer.from(A.renderAppearanceRgbaForTest(crew[i],'map',dir,f)));
    }
    lint(d,'portrait',dir,0);
  }
}
const personal=copy(crew[0]);
A.setEntityAppearanceField(personal,'hair','frost_braids');
A.setEntityAppearanceField(personal,'body','stocky');
A.setEntityAppearanceField(personal,'lineage','dragon_born');
A.setEntityAppearanceField(personal,'outfit','healer_jade');
const edited=copy(personal.appearance);
ui._rerollColonistStatsPreservingLook(personal,4557);
assert.deepEqual(personal.appearance,edited);
assert.deepEqual(save([personal])[0].appearance,edited);
const old=copy(crew[0]);
old.appearance={lineage:'fox_yaoxiu',gender:'female',hairStyle:'twin_buns',skinTone:'tan',accessory:'scar'};
const converted=A.ensureEntityAppearance(save([old])[0]);
assert.equal(A.HAIR_STYLES[converted.hairIdx].id,'twin_buns');
assert.equal(converted.lineage,'fox_yaoxiu');
console.log('[PASS] Named founders, all directions, numeric reroll, original and compact save validation');

const site=seed=>{
  const game={worlds:{surface:createSurfaceWorld(seed)},enemies:{surface:[]},disciples:[],beasts:[],towns:[],stats:{},activeLayer:'surface'};
  stampTownsAndEcology(game);
  return game;
};
const world=site(4001);
const people=world.townNpcs;
assert.equal(people.length,31);
assert.ok(new Set(people.map(n=>n.age)).size>=22);
const lines=new Set();
for(const n of people.filter(n=>!n.isLeader)){
  world.player={x:n.x+12,y:n.y};
  for (const hr of [12,22]) {
    world.timeOfDay=hr;
    const greeting=greetResident(n,world);
    assert.ok(greeting && !lines.has(greeting),n.name);
    lines.add(greeting);
  }
}
world.worlds.surface=hydrateWorld(copy(serializeWorld(world.worlds.surface)));
delete world.townNpcs;
stampTownsAndEcology(world);
assert.deepEqual(world.townNpcs.map(n=>n.appearance),people.map(n=>n.appearance));
assert.deepEqual(site(4001).townNpcs.map(n=>n.age),people.map(n=>n.age));
assert.notDeepEqual(site(4358).townNpcs.map(n=>n.appearance),people.map(n=>n.appearance));
console.log('[PASS] Restamped persistent town faces, 52 distinct day and night lines');

const {SoftCanvas}=installHeadlessCanvasShim();
for(const [i,d] of crew.entries()) for(const dir of A.CHAR_DIRS){
  const url=ui._getPortraitUrlForDir(d,dir);
  assert.ok(url && url===getPortraitDataUrl(keys[i],dir));
  const canvas=new SoftCanvas(128,128);
  renderPortraitFrame(canvas.getContext('2d'),keys[i],{dir,lowFx:true});
  assert.equal(canvas.toDataURL('image/png'),url);
  if(i===0 && dir==='south') {
    renderPortraitFrame(canvas.getContext('2d'),keys[0],{dir,lowFx:true,character:personal});
    assert.notEqual(canvas.toDataURL('image/png'),url);
  }
}
const host={disciples:copy(crew),activeLayer:'surface',day:3,timeOfDay:13};
host.disciples[2].weapon='crossbow';
const wire=getSyncChannel('sect_lives');
const packet=copy(wire.serializeHost(host));
assert.equal(packet.cards.length,3);
const original=globalThis.document;
try {
  const root={setAttribute(){},querySelector(){return {};},querySelectorAll(){return [];},contains(){return false;}};
  globalThis.document={...original,createElement(tag){return tag==='section'?root:original.createElement(tag);}};
  for(const old of [false,true]){
    const guest={isHost:false,disciples:[],activeLayer:'surface'};
    const expected=new Map(host.disciples.map(d=>[d.name,d]));
    const cards=copy(packet);
    if(old) for(const c of cards.cards) c.length=13;
    wire.hydrateGuest(guest,cards);
    const captured=new Set();
    renderSectLives({game:guest,_getPortraitUrlForDir(d,dir){
      const h=expected.get(d.name);
      captured.add(h.name);
      assert.deepEqual(d.appearance,h.appearance);
      if(!old){
        assert.equal(d.age,h.age);
        assert.equal(d.adulthoodId,h.adulthoodId);
        assert.equal(ui._getPortraitUrlForDir(d,dir),ui._getPortraitUrlForDir(h,dir));
      }
      return '';
    }},{appendChild(){}});
    assert.equal(captured.size,3);
    assert.deepEqual(guest.disciples,[]);
  }
} finally { globalThis.document=original; }
console.log('[PASS] Live 128-pixel portrait and guest cards match identity, aging, trade and weapon. Legacy packets still load.');

// 对比气血绝对值与条长，触发实际按钮，选中态和详情一起切换。
{
  const rows=copy(crew);
  rows[0].needs={hunger:14,rest:62};
  rows[1].needs={hunger:50,rest:15};
  rows[2].hp=12;
  const game={disciples:rows,inv:{credits:100},worlds:{},player:{},stats:{},day:1,timeOfDay:10,
    infirmary:{rows:[{key:rows[2].lifeId,mode:'field'}]}};
  const element=tag=>({
    tag,children:[],style:{},dataset:{},classList:{toggle(){}},
    appendChild(c){this.children.push(c);},append(...cs){this.children.push(...cs);},
    setAttribute(k,v){this[k]=v;},addEventListener(k,fn){this[k]=fn;},
    querySelector(){return element('span');},querySelectorAll(){return [];},
  });
  const manager={game},body=element('div');
  globalThis.document={...original,createElement(tag){return tag==='canvas'?original.createElement(tag):element(tag);}};
  try {
    renderGraphicalColonyRoster(manager,body);
    const stage=body.children[0].children[1];
    assert.equal(stage.children.length,3);
    for (const [i,button] of stage.children.entries()) {
      assert.equal(button.tag,'button');
      assert.ok(button.innerHTML.includes(['饥饿','疲惫','重伤待救'][i]));
      assert.equal((button.innerHTML.match(/vc-roster-meter/g)||[]).length,3);
      button.click();
      assert.equal(manager._selectedDiscipleId,rows[i].id);
      assert.equal(button['aria-pressed'],'true');
      assert.equal(stage.children[(i+1)%3]['aria-pressed'],'false');
    }
    assert.match(stage.children[2].innerHTML,/width:9%[^]*?<em>12<\/em>/);
  } finally { globalThis.document=original; }
}
console.log('[PASS] Roster needs, treatment priority, real health and selected portrait buttons');
