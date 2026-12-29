import assert from 'node:assert/strict';
import {installHeadlessCanvasShim} from '../tools/pixel_workbench.mjs';
import {getBuildingFootprint, TILE_SIZE as tile} from '../js/config.js';
import {FieldLight, buildingPreview, buildingThumbnail} from '../js/landscapeArt.js';
import {PixelRenderer} from '../js/renderer.js';
import {scene} from './duelFixture.mjs';
import {registerFieldKitArt} from '../js/fieldKitArt.js';
import {ColonyHudController} from '../js/colonyHud.js';
import {createDisciple} from '../js/entities.js';
import {getCharacterPortraitDataUrl} from '../js/characterAppearance.js';

const {SoftContext2D} = installHeadlessCanvasShim();
const {PixelSpriteBank} = await import('../js/sprites.js');
const sprites = new PixelSpriteBank(), bank = sprites.buildings;
// 所有随身小像按实机图集核对，包括旧档可用而不在物品定义中的设施与装备别名。
const icons=Object.entries(sprites.items);
assert(icons.length>=546);
registerFieldKitArt(sprites);
for (const [id,img] of icons) {
  assert.equal(img,sprites.items[id],id);
  assert.deepEqual([img.width,img.height,img.drawW,img.drawH],[32,32,16,16],id);
  assert(img._meta && !img._emissiveCanvas,id);
}
const gear=['belt','power','cloth_robe','tac_robe','gas_mask','tool_fish','return_mirror','drone_shield',
  'wild_shroom','mushroom','heater','sprinkler_basic','grappling_hook'];
assert.equal(new Set(gear.map(k=>sprites.items[k].toDataURL())).size,gear.length);
const hero=createDisciple(16,16,'worker','白露');
const slot={draws:0,replaceChildren(){this.draws++;},appendChild(img){this.img=img;}};
const portrait=dir=>getCharacterPortraitDataUrl(hero,{dir});
hero.facing='north';
ColonyHudController.prototype.portrait(slot,hero,40);
assert.equal(slot.img.src,portrait('south'));
assert.notEqual(slot.img.src,portrait('north'));
hero.facing='east';
ColonyHudController.prototype.portrait(slot,hero,40);
assert.equal(slot.draws,1);
assert.equal(slot.img.width,40);
const ids = Object.keys(bank).filter(k=>k.startsWith('light_')&&k.endsWith('_0')).map(k=>k.slice(6,-2));
const g = scene('wood_sword'), world = g.worlds.surface;
Object.assign(g, {
  running:true, sprites, timeOfDay:9, calendar:{}, camera:{x:g.player.x,y:g.player.y,zoom:2},
  weather:{}, mouse:{}, a11y:{}, _devGodMode:true, getActiveSlot:()=>null, getActiveSlotItem:()=>null,
  power:{gen:150,industryRatio:1,defenseRatio:1,ratio:1,poweredIndustry:true,poweredDefense:true},
  research:{activeTechId:'agriculture'},
});

const storage = new Map();
function screen(search = '', blocked = false) {
  const events = {}, inserted = [];
  const btn = {
    classList:{toggle(){}}, setAttribute(k,v){this[k]=v;},
    addEventListener(type,fn){events[type]=fn;}, blur(){},
  };
  const win = {
    game:g, location:{search}, innerWidth:1024, innerHeight:600, devicePixelRatio:1,
    get localStorage(){
      if (blocked) throw new Error('private');
      return {getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v)};
    },
    addEventListener(type,fn){events[type]=fn;},
  };
  const doc = {
    ...document, defaultView:win, createElement(tag){return tag==='button'?btn:document.createElement(tag);},
    querySelector(){return {prepend(t){t.isConnected=true;inserted.push(t);}};},
  };
  return {btn,doc,events,inserted};
}

const first = screen(), look = new FieldLight(first.doc);
assert.equal(look.view.enabled,false);
assert.equal(first.inserted.length,1);
assert.match(first.btn.textContent,/原画 F7/);
assert.equal(first.btn['aria-pressed'],'false');
assert.equal(new FieldLight(first.doc).view,look.view);
assert.equal(first.inserted.length,1);
for (const extra of [{repeat:true},{target:{tagName:'INPUT'}},{target:{isContentEditable:true}},{altKey:true},{defaultPrevented:true}]) {
  first.events.keydown({code:'F7',preventDefault(){},...extra});
}
assert.equal(storage.size,0);
first.events.click({detail:1});
assert.equal(first.btn['aria-pressed'],'true');
assert.equal(new FieldLight(screen().doc).view.enabled,true);
assert.equal(new FieldLight(screen('?view=original').doc).view.enabled,false);
assert.equal(new FieldLight(screen().doc).view.enabled,true);
first.events.keydown({code:'F7',preventDefault(){}});
assert.equal(new FieldLight(screen().doc).view.enabled,false);
const isolated = screen('',true), temporary = new FieldLight(isolated.doc);
isolated.events.click({detail:1});
assert.equal(temporary.view.enabled,true);
assert.equal(new FieldLight(screen().doc).view.enabled,false);
console.log('[PASS] Visible F7, explicit preferences only, no repeated toggles or edits while typing, storage disabled fallback');

const lit = new FieldLight(screen('?view=light').doc);
lit.begin(g,g.camera,0,{dx:0},false,false);
g.renderer = {_fieldLight:lit};
for (const id of ids) {
  const name = id.replace('_overclock','');
  const state = {furnaceMode:id.endsWith('_overclock')?'overclock':'quiet'};
  const selected = buildingPreview(sprites,name,lit,state);
  const fp = getBuildingFootprint(name);
  assert.equal(selected,bank['light_'+id+'_0'],id);
  assert.deepEqual([selected.drawW,selected.drawH],[fp.w*tile,fp.h*tile],id);
  assert.equal(buildingThumbnail(g,name,state),selected.toDataURL('image/png'),id);
  const original = buildingPreview(sprites,name,null,state);
  assert.notEqual(selected,original,id);
  for (const ignore of [{townOwned:true},{hostile:true},{bWidth:fp.w+1}]) {
    assert.equal(buildingPreview(sprites,name,lit,{...state,...ignore}),original,id);
  }
  lit.active=false;
  assert.equal(buildingThumbnail(g,name,state),original.toDataURL('image/png'),id);
  lit.active=true;
}
assert.equal(buildingPreview(sprites,'belt',lit,{dir:3}),bank.belt_3_0);
const fires = new Set();
for (let i=0;i<4;i++) {
  const spr = sprites.getBuildingSprite('alchemy_stove',i);
  assert.deepEqual([spr.width,spr.height,spr.drawW,spr.drawH],[64,88,32,44]);
  assert(!spr._emissiveCanvas);
  fires.add(spr.toDataURL('image/png'));
}
assert.equal(fires.size,4);
console.log('[PASS] '+ids.length+' styles, actual thumbnail pixels, furnace mode, fallback and four original stove frames');

const noop = ()=>{}, gradient = ()=>({addColorStop:noop});
function trace(calls,labels=[],borders=[]) {
  return new Proxy({
    globalAlpha:1, measureText:t=>({width:t.length*9}), createRadialGradient:gradient, createLinearGradient:gradient,
    drawImage(...args){calls.push(args);}, fillText(...args){labels.push(args);}, strokeRect(...args){borders.push(args);},
  },{get:(o,k)=>k in o?o[k]:noop});
}
function blueprint(items,light=true,view={}) {
  const calls=[], labels=[], borders=[];
  const r=Object.assign(Object.create(PixelRenderer.prototype),{sprites,_fieldLight:light?lit:null,...view});
  r._renderCustomBlueprintPreview(trace(calls,labels,borders),g,world,{name:'检查',items},25,22,0);
  return {calls,labels,borders};
}
for (const id of ['alchemy_hall','spirit_arena','ferment_barrel','research_bench','belt','resonance_furnace']) {
  const e={id,dx:0,dy:0,dir:2,furnaceMode:'overclock'};
  for (const enabled of [true,false]) {
    const {calls,borders}=blueprint([e],enabled);
    const spr=buildingPreview(sprites,id,enabled?lit:null,e);
    const {w,h}=getBuildingFootprint(id);
    assert.equal(calls.length,1,id);
    assert.equal(calls[0][0],spr,id);
    assert.deepEqual(calls[0].slice(1),[Math.floor(25*tile+(w*tile-spr.drawW)/2),(22+h)*tile-spr.drawH,spr.drawW,spr.drawH],id);
    assert.deepEqual(borders[1],[25*tile-1,22*tile-1,w*tile+2,h*tile+2],id);
  }
}
// The viewport ends just above the anchor cell. The projecting roof is still visible.
const e={id:'research_bench',dx:0,dy:0};
for (const zoom of [.7,1,1.375,2.8]) for (const dpr of [1,2]) {
  const view={_dpr:dpr,_frameEff:zoom*dpr,_viewW:1024,_viewH:600,
    _frameWorldTx:-25*tile*zoom*dpr,_frameWorldTy:(600-(22*tile-4)*zoom)*dpr};
  const full=blueprint([e],false,view), clipped=blueprint([e],true,view);
  assert.equal(full.calls.length,1);
  assert.equal(clipped.calls.length,0);
  assert.equal(clipped.labels.length,0);
  assert(full.labels[0][1] >= 25*tile*zoom);
}
const mixed=blueprint([e,{id:'spirit_arena',dx:4,dy:2}]);
assert.deepEqual(mixed.borders[2],[25*tile-1,22*tile-1,7*tile+2,5*tile+2]);
world.tiles[23][26].ground='water';
assert.match(blueprint([{id:'alchemy_hall',dx:0,dy:0}]).labels[0][0],/冲突/);
world.tiles[23][26].ground='grass';
console.log('[PASS] Blueprint sprite bounds, multi-tile footprint, obstacle reporting, overhang clipping at both pixel densities');

// Exercise the actual scene pass and its edge scan at multiple zoom factors.
for(const n of ['createRadialGradient','createLinearGradient']) SoftContext2D.prototype[n]=gradient;
for(const k of ['beginPath','lineTo','fill','stroke','save','restore','quadraticCurveTo','strokeRect','rect','moveTo','arc',
  'setTransform','setLineDash','clip','transform','arcTo','bezierCurveTo','roundRect','closePath','ellipse','measureText',
  'rotate','fillText','strokeText','drawImage','translate','scale']) SoftContext2D.prototype[k]??=()=>({width:5});
const {doc,events}=screen('?view=light');
const cv=doc.createElement('canvas');
cv.ownerDocument=doc;
cv.style={};
const r=new PixelRenderer(cv,null,sprites), calls=[];
g.renderer=r;
Object.assign(r,{resize:noop,_viewW:1024,_viewH:600,_dpr:1,ctx:trace(calls)});
r.ctx.canvas=cv;
const lights=new Set(Object.entries(bank).filter(([k])=>k.startsWith('light_')).map(([,v])=>v));
for (const [i,id] of ids.entries()) {
  const x=39+(i%7)*3, y=20+3*Math.floor(i/7);
  world.tiles[y][x].building={id:id.replace('_overclock',''),hp:100,opStatus:'running',furnaceMode:id.endsWith('overclock')?'overclock':'quiet'};
  world._buildingCoords.add(x+','+y);
}
for(const zoom of [.7,1,1.375,1.75,2,2.8]) {
  for(const [i,[x,y]] of [[.5,.5],[.01,.5],[.5,.99],[.99,.5],[.5,.01]].entries()) {
    g.camera={zoom,x:(39+(i%7)*3)*tile+16-(x-.5)*r._viewW/zoom,y:(20+3*Math.floor(i/7))*tile+16-(y-.5)*r._viewH/zoom};
    calls.length=0;
    r.render(g,.015);
    assert(calls.some(([img])=>img===bank['light_'+ids[i]+'_0'] || img===bank['light_'+ids[i]+'_1']),ids[i]+' zoom '+zoom);
  }
}
g.camera={x:g.player.x,y:g.player.y,zoom:1.2};
for(const on of [false,true,false,true]) {
  events.keydown({code:'F7',preventDefault:noop});
  calls.length=0;
  r.render(g,.015);
  assert.equal(r._fieldLight.active,on);
  assert.equal(calls.some(([spr])=>lights.has(spr)),on);
  if (!on) assert(calls.some(([spr])=>spr===bank.alchemy_stove_0));
}
const shadow = new FieldLight(screen('?view=light').doc);
shadow.begin(g,g.camera,0,{dx:1},false,false);
let masked=0;
shadow.mask=()=>{masked++;return bank.alchemy_stove;};
const tree={rSpr:bank.alchemy_stove,px:0,py:0,tx:0,ty:0};
const bounds={left:0,right:32,top:0,bottom:32};
shadow.ground(trace([]),[tree,{...tree,px:-150},{...tree,py:100}],null,bounds);
assert.equal(masked,1);
shadow.begin(g,g.camera,0,{dx:1},true,false);
shadow.ground(trace([]),[tree],null,bounds);
assert.equal(masked,1);
shadow.begin({...g,activeLayer:'cavern'},g.camera,0,{dx:1},false,false);
assert.equal(shadow.active,false);
console.log('[PASS] Live rendering at six zooms, all four edges, repeated toggles, offscreen and low effects shadow budget');

const { createSurfaceWorld }=await import('../js/world.js');
const { stampTownsAndEcology }=await import('../js/livingWorld.js');
g.worlds.surface=createSurfaceWorld(12761);
g.townNpcs=[];
g.towns=[];
stampTownsAndEcology(g);
const smith=g.townNpcs.find(n=>n.id==='npc_ironforge_city_c1');
const cx=(smith.counter.tx+.5)*tile, cy=(smith.counter.ty+.5)*tile;
Object.assign(g.player,{x:cx,y:cy+64});
g.colonyHud={labelBounds:[{left:580,right:786,top:8,bottom:68},{left:10,right:272,top:8,bottom:281}]};
const painted=[];
const merchant=r._drawMerchant;
r._drawMerchant=function(...args){painted.push(args[2]);return merchant.apply(this,args);};
const serviceLabels=[];
r.ctx=trace(calls,serviceLabels);
r.ctx.canvas=cv;
for (const dpr of [1,1.5,2]) {
  for(const enabled of [false,true]) {
    events.keydown({code:'F7',preventDefault:noop});
    Object.assign(r,{_viewW:1366,_viewH:768,_dpr:dpr});
    g.camera={zoom:2,x:cx,y:cy+64};
    g.mouse={worldX:cx-48,worldY:cy-19};
    calls.length=painted.length=serviceLabels.length=0;
    r.render(g,.015);
    assert.equal(r._fieldLight.active,enabled);
    assert(painted.length>0 && painted.length<g.townNpcs.length/2);
    assert(!painted.some(n=>n.townId && n.townId!==smith.townId));
    const signs=calls.filter(([spr])=>spr===sprites.props.trade_sign_open);
    assert.equal(signs.length,2);
    assert.equal(signs[1][1],cx-48-12);
    assert.equal(signs[1][2],cy-19-15);
    assert(signs[0][1]+24<cx+(580-683)/2);
    assert(serviceLabels.some(([t])=>t.includes('炉边机铺') && t.includes('石小满') && t.includes('现货')));
    assert(calls.some(([spr])=>spr===sprites.items.mechanism_gear));
  }
}
console.log('[PASS] Both field styles place signs on real shop entrances, avoid roster, cull distant towns and retain exact hover at three device scales');

const guard=g.townNpcs.find(n=>n.isGuard && n.townId===smith.townId);
Object.assign(guard,{x:g.player.x,y:g.player.y+35});
for (const bright of [true,false]) {
  r._fieldLight.active=bright;
  const occupied=[];
  const labels=[];
  const draw=()=>merchant.call(r,trace([],labels),g,guard,1,.016,false,occupied);
  draw();
  assert.equal(occupied.length,1);
  assert(occupied[0].top>=guard.y+13);
  assert.equal(labels.length,1);
  draw();
  assert.equal(labels.length,1);
  assert.equal(occupied.length,1);
}
console.log('[PASS] Nearby guard labels move below their feet instead of covering the player');
