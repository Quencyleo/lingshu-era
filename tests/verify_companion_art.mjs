import assert from 'node:assert/strict';
import * as A from '../js/characterAppearance.js';
import { companionId,companionPerson,companionPose } from '../js/companionArt.js';
import { installHeadlessCanvasShim,lintRgbaAsset } from '../tools/pixel_workbench.mjs';
import { renderPortraitFrame,getPortraitDataUrl } from '../js/portraits.js';
import { packAppearance,unpackAppearance } from '../js/multiplayer.js';
import { dispatchNetCommand } from '../js/coreRegistry.js';
import { drawResidentNpc,getLandmarkDef } from '../js/landmarks.js';
import { createMerchant,updateMerchants } from '../js/entities.js';
import { PixelRenderer } from '../js/renderer.js';
import '../js/netAuthority.js';

installHeadlessCanvasShim();
const photos=['taixu_fairy','lin_shuang','shen_wanshan'];
const pixelBytes=c=>Buffer.from(c.getContext('2d').getImageData(0,0,c.width,c.height).data);
const lit=new Set();
for (const key of photos) {
  const hero=companionPerson(key);
  assert.equal(companionId(hero),key);
  assert.equal(companionId({name:hero.name,role:'worker'}),'');
  const before=structuredClone(hero);
  const wire=packAppearance(hero.appearance);
  assert.deepEqual(Object.keys(wire),['s','g','l','b','f','sk','h','hc','br','e','ec','ft','o']);
  assert.deepEqual(unpackAppearance(wire),hero.appearance);
  assert.equal(companionPose(key,4.5,true,true),0);
  const near=new Set();
  for(let t=0;t<4;t+=.25) near.add(companionPose(key,t,true,false));
  assert.equal(near.size,4);
  for(const dir of A.CHAR_DIRS) {
    for (let pose=0;pose<4;pose++) {
      const id='chibi:'+key+'_'+dir+'_'+pose;
      const {w,h,rgba,mat,part}=A.renderAppearanceSurface(hero,'map',dir,0,pose);
      const sprite=A.getCharacterMapSprite(hero,0,{dir,companionPose:pose});
      assert.deepEqual([w,h,sprite.drawW,sprite.drawH],[64,80,32,40]);
      assert(!sprite._emissiveCanvas);
      assert.equal(sprite,A.getCharacterMapSprite(structuredClone(hero),0,{dir,companionPose:pose}));
      assert(Buffer.from(rgba).equals(pixelBytes(sprite)),id+' map differs from inspected surface');
      assert.deepEqual(lintRgbaAsset(rgba,w,h,{id,profile:'character',mat,part}).issues,[]);
      lit.add(Buffer.from(rgba).toString('base64'));
    }
    const face=A.getCharacterPortraitCanvas(hero,{dir});
    assert.equal(face.width,128);
    assert.equal(face.height,128);
    assert.equal(getPortraitDataUrl(key,dir),face.toDataURL('image/png'));
    const c=document.createElement('canvas');
    c.width=c.height=128;
    renderPortraitFrame(c.getContext('2d'),key,{dir,lowFx:true});
    assert(pixelBytes(c).equals(pixelBytes(face)),key+' '+dir+' portrait');
    lit.add(pixelBytes(face).toString('base64'));
  }
  assert.deepEqual(hero,before);
}
assert.equal(lit.size,60);
assert.equal(companionPerson('toString'),null);
assert.equal(companionId({role:'merchant',townId:'qingyun',name:'沈万山'}),'');
const saved={...companionPerson('lin_shuang'),appearance:A.generateAppearanceFromSeed(864)};
assert.deepEqual(A.ensureEntityAppearance(saved),A.generateAppearanceFromSeed(864),'old appearance retained');

const draws=[];
const ctx={save(){},restore(){},beginPath(){},ellipse(){},fill(){},drawImage(...args){draws.push(args);}};
const lm={x:320,y:320,tx:10,ty:10,discovered:true};
const g={worlds:{surface:{landmarks:[lm]}},activeLayer:'surface',player:{hp:100},tutorialDone:true,disciples:[],a11y:{lowFx:true}};
for(const id of ['peach_tree','rail_overpass']) {
  lm.id=id;
  const npc=getLandmarkDef(id).npc;
  const np=companionPerson(npc.portraitKey);
  const entry={lm,working:true,near:true};
  for(const [dir,dx,dy] of [['north',0,-35],['south',0,35],['west',-35,0],['east',35,0]]) {
    g.player.x=lm.x+npc.ox+dx;
    g.player.y=lm.y+npc.oy+dy;
    drawResidentNpc(ctx,g,entry,2.5);
    const [image,x,y,w,h]=draws.pop();
    assert.equal(image,A.getCharacterMapSprite(np,0,{dir}));
    assert.deepEqual([x,y,w,h],[lm.x+npc.ox-16,lm.y+npc.oy-26,32,40]);
  }
}
g.player.x=320;g.player.y=320;
assert(dispatchNetCommand(g,'wonder:resident',{id:lm.id}).ok);
assert(!dispatchNetCommand(g,'wonder:resident',{id:lm.id}).ok);
assert.equal(g.disciples.length,1);
const recruited=JSON.parse(JSON.stringify(g.disciples[0]));
assert.deepEqual(recruited.appearance,companionPerson('lin_shuang').appearance);
assert.equal(A.getCharacterMapSprite(recruited),A.getCharacterMapSprite(companionPerson('lin_shuang')));
drawResidentNpc(ctx,g,{lm,working:true},0);
assert.equal(draws.length,0);
const armed={...recruited,weapon:'iron_sword'};
const held=(d,pose)=>pixelBytes(A.getCharacterMapSprite(d,0,{companionPose:pose,dir:'south'})).subarray(40*64*4);
assert(held(armed,0).equals(held(armed,2)),'right hand holds weapon');
assert(!held(recruited,0).equals(held(recruited,2)),'sheathing frees the hand');

const merchant=createMerchant(365,320);
assert.deepEqual(A.ensureEntityAppearance(merchant),companionPerson('shen_wanshan').appearance);
g.merchants=[merchant];g.elapsed=1;
merchant.vx=45;
updateMerchants(g,.05);
assert.equal(merchant.vx,0);
assert.equal(merchant.facing,Math.PI);
const renderer={_drawPixelShadow(){},_shouldShowWorldLabel(){return false;}};
const paint=t=>{PixelRenderer.prototype._drawMerchant.call(renderer,ctx,g,merchant,t);return draws.pop()[0];};
assert.equal(paint(1),A.getCharacterMapSprite(merchant,0,{dir:'west'}));
g.a11y.lowFx=false;
assert.equal(paint(1),A.getCharacterMapSprite(merchant,0,{dir:'west',companionPose:2}));
merchant.vx=10;
assert.equal(paint(.15),A.getCharacterMapSprite(merchant,1,{dir:'east'}));
console.log('[PASS] three visitors, 48 directional gestures, 12 portraits, real draw routing, recruitment, saved appearance and wire parity.');
