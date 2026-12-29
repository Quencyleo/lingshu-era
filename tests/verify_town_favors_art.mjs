import assert from 'node:assert/strict';
import { installHeadlessCanvasShim, lintRgbaAsset } from '../tools/pixel_workbench.mjs';

installHeadlessCanvasShim();
const { PixelSpriteBank }=await import('../js/sprites.js');
const { TOWN_STALLS, townShopSign, slotOf }=await import('../js/townFavors.js');
const bank=new PixelSpriteBank(), keys=new Set(), frames=new Set();
for (const pair of Object.values(TOWN_STALLS)) {
  for (const shop of pair) {
    for (const offer of [shop.quick,shop.joint]) {
      keys.add(offer.item);
      for (const k in offer.cost) keys.add(k);
    }
  }
}
assert.equal(keys.size,39);
for (const key of keys) {
  const sprite=bank.getItemSprite(key);
  assert.ok(sprite && sprite===bank.items[key],key);
  assert.deepEqual([sprite.width,sprite.height,sprite.drawW,sprite.drawH,sprite.hdScale],[32,32,16,16,2],key);
  assert.equal(sprite._emissiveCanvas,null,key);
  const rgba=sprite.getContext('2d').getImageData(0,0,32,32).data;
  const lint=lintRgbaAsset(rgba,32,32,{...sprite._meta,id:'items:'+key,profile:'icon32'});
  assert.deepEqual(lint.issues,[],key);
  frames.add(Buffer.from(rgba).toString('base64'));
}
assert.equal(frames.size,keys.size);
console.log('[PASS] '+frames.size+' unique, non-emissive HD inventory sprites for all five towns and their ingredients');

const { createSurfaceWorld }=await import('../js/world.js');
const { stampTownsAndEcology }=await import('../js/livingWorld.js');
const { PixelRenderer }=await import('../js/renderer.js');
const { getCharacterMapSprite, getCharacterPortraitDataUrl }=await import('../js/characterAppearance.js');
const g={activeLayer:'surface',worlds:{surface:createSurfaceWorld(12761)},day:2,timeOfDay:8,
  player:{x:0,y:0},townNpcs:[],enemies:{surface:[]},beasts:[],disciples:[],towns:[],townFavors:{},
  mouse:{},inv:{},isHost:false,multiplayer:{isHost:false,connected:true}};
stampTownsAndEcology(g);
const r=Object.assign(Object.create(PixelRenderer.prototype),{sprites:bank});
const images=[], faces=new Set(), figures=new Set();
const at={globalAlpha:.8,drawImage(...args){images.push([...args,this.globalAlpha]);}};
const probe=(n,bounds=null)=>{
  const before=JSON.stringify([g.inv,g.townFavors,n.counter]);
  images.length=0;
  const hint=r._drawTownShopSign(at,g,n,bounds);
  assert.equal(JSON.stringify([g.inv,g.townFavors,n.counter]),before);
  assert.equal(at.globalAlpha,.8);
  return hint;
};
const times={open:{sold:[1,1]},sold:{sold:[2,2]},working:{sold:[1,1]},ready:{sold:[1,1]}};
const distinct=new Set();
for (const state in times) {
  const plate=bank.props['trade_sign_'+state];
  assert.deepEqual([plate.width,plate.height,plate.drawW,plate.drawH,plate.hdScale],[48,64,24,32,2]);
  const asset=plate.getContext('2d').getImageData(0,0,48,64);
  const lint=lintRgbaAsset(asset.data,48,64,{...plate._meta,id:'props:trade_sign_'+state,profile:'prop'});
  assert.deepEqual(lint.issues,[]);
  assert.equal(plate._emissiveCanvas,null);
  distinct.add(plate.toDataURL());
}
assert.equal(distinct.size,4);
for (const n of g.townNpcs) {
  const i=slotOf(n);
  if (i<0) { assert(!townShopSign(g,n)); continue; }
  const shop=TOWN_STALLS[n.townId][i], {counter:c}=n;
  assert.ok(c);
  const x=(c.tx+.5)*32, y=(c.ty+.5)*32;
  Object.assign(g.player,{x,y:y+64});
  Object.assign(g.mouse,{worldX:x+(c.id==='tavern_counter'?16:c.id==='assembler'?-48:0),worldY:y-27});
  const far={left:x+160,right:x+490,top:y-100,bottom:y+100};
  for (const [state,t] of Object.entries(times)) {
    const booked=state==='ready'||state==='working';
    const offer=booked?shop.joint:shop.quick;
    g.townFavors[n.townId]={rev:4,...t,booked:booked?{slot:i,ready:state==='ready'?1920:1921}:null};
    const hint=probe(n);
    assert.equal(hint?.sign.state,state,shop.place);
    assert.equal(hint.sign.offer,offer);
    assert(hint.sign.itemName);
    assert.equal(images.length,2);
    assert.equal(images[0][0],bank.props['trade_sign_'+state]);
    assert.equal(images[1][0],bank.items[offer.item]);
    assert.deepEqual(images[1].slice(3,5),[16,16]);
    assert.equal(images[1][5]<.8,state==='sold');
    assert(!probe(n,far));
    assert(!images.length);
  }
  g.day=3;
  assert.equal(probe(n).sign.state,'ready');
  g.townFavors[n.townId]=times.sold;
  assert.equal(probe(n).sign.state,'open');
  g.day=2;
  g.activeLayer='cavern';
  assert(!probe(n));
  assert(!images.length);
  g.activeLayer='surface';
  n.counter={...c,id:'missing_counter'};
  assert(!probe(n));
  assert(!images.length);
  n.counter=c;
  const dirs=['south','north','east','west'];
  const chibis=dirs.map(dir=>getCharacterMapSprite(n,0,{dir}).toDataURL());
  const portraits=dirs.map(dir=>getCharacterPortraitDataUrl(n,{dir}));
  chibis.forEach(img=>figures.add(img));
  portraits.forEach(img=>faces.add(img));
}
assert.equal(figures.size,40);
assert.equal(faces.size,40);
console.log('[PASS] Ten vendors, distinct four-direction portraits and figures, exact locations and four shared sign states');
