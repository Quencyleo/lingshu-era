import assert from 'node:assert/strict';
import { KITCHEN_MENU } from '../js/kitchenCatalog.js';
import { installHeadlessCanvasShim, lintRgbaAsset } from '../tools/pixel_workbench.mjs';

installHeadlessCanvasShim();
const { PixelSpriteBank } = await import('../js/sprites.js');
const bank=new PixelSpriteBank();
const items=new Set(['gold_spirit_egg','large_spirit_milk','goat_milk','artisan_cheese','artisan_mayo']);
for(const [id,dish] of Object.entries(KITCHEN_MENU)) {
  items.add(id);
  for(const ingredient of Object.keys(dish.cost)) items.add(ingredient);
}
const frames=new Set();
for(const id of items) {
  const spr=bank.getItemSprite(id);
  assert.ok(spr && spr.isHarvestIcon,id);
  assert.equal(spr,bank.items[id]);
  assert.deepEqual([spr.width,spr.height,spr.drawW,spr.drawH,spr.hdScale],[32,32,16,16,2],id);
  assert.equal(spr._emissiveCanvas,null,id);
  const rgba=spr.getContext('2d').getImageData(0,0,32,32).data;
  const report=lintRgbaAsset(rgba,32,32,{id:'items:'+id,profile:'icon32',...spr._meta});
  assert.deepEqual(report.issues,[],id+' '+JSON.stringify(report.issues));
  frames.add(Buffer.from(rgba).toString('base64'));
}
assert.equal(frames.size,items.size);
console.log('[PASS] '+frames.size+' distinct kitchen and ingredient icons in the live sprite bank');
