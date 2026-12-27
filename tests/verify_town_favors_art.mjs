import assert from 'node:assert/strict';
import { installHeadlessCanvasShim, lintRgbaAsset } from '../tools/pixel_workbench.mjs';

installHeadlessCanvasShim();
const { PixelSpriteBank }=await import('../js/sprites.js');
const { TOWN_STALLS }=await import('../js/townFavors.js');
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
