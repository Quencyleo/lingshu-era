import assert from 'node:assert/strict';
import { installHeadlessCanvasShim, lintRgbaAsset } from '../tools/pixel_workbench.mjs';

installHeadlessCanvasShim();
const { PixelSpriteBank }=await import('../js/sprites.js');
const {ARTISAN_MACHINE_RULES,ITEMS}=await import('../js/config.js');
const {ARTISAN_BUILDING_IDS,resolveArtisanRecipe}=await import('../js/artisanMachines.js');
const bank=new PixelSpriteBank(), keys=new Set(['fertilizer']), frames=new Set();
for(const machine of ARTISAN_BUILDING_IDS) {
  const r=ARTISAN_MACHINE_RULES[machine];
  if(r.passive) {
    for(const item of [r.defaultOut,r.flowerOut,r.out]) if(item) keys.add(item);
  } else {
    for(const id in ITEMS) {
      const recipe=resolveArtisanRecipe(machine,id);
      if(!recipe) continue;
      keys.add(id);
      keys.add(recipe.outputId);
    }
  }
}
assert.equal([...keys].filter(k=>ITEMS[k]?.crop).length,32);
assert.ok(keys.size>=103);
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
console.log('[PASS] '+frames.size+' unique, non-emissive HD inventory sprites for all agricultural workshops, ingredients and outputs');
