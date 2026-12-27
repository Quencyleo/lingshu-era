// 收获物和生产原料必须从同一精灵库进入背包与地面掉落绘制。
import assert from 'node:assert/strict';
import { CROPS, ITEMS } from '../js/config.js';
import { registerProduceArt } from '../js/produceArt.js';
import { installHeadlessCanvasShim, lintRgbaAsset } from '../tools/pixel_workbench.mjs';

installHeadlessCanvasShim();
const { PixelSpriteBank } = await import('../js/sprites.js');
const { PixelRenderer } = await import('../js/renderer.js');
const { spawnLootBurst } = await import('../js/entities.js');
const { UIManager } = await import('../js/ui.js');
const bank = new PixelSpriteBank();
const ui = Object.assign(Object.create(UIManager.prototype), { game: { sprites: bank } });

const harvest = Object.values(CROPS).map(c => c.yieldItem);
const materials = Object.keys(ITEMS).filter(id =>
  ['mat', 'ore', 'tech'].includes(ITEMS[id].cat) && !id.startsWith('carcass_'));
assert.ok(harvest.length >= 32 && materials.length >= 39);
const ids = new Set([...harvest, ...materials]);
const unique = new Set();
const originals = new Map();
for (const id of ids) {
  const icon = bank.getItemSprite(id);
  assert.ok(icon && icon.isHarvestIcon, id);
  assert.equal(icon, bank.items[id], id);
  assert.deepEqual([icon.width, icon.height, icon.drawW, icon.drawH, icon.hdScale], [32, 32, 16, 16, 2], id);
  assert.equal(icon._emissiveCanvas, null, id);
  assert.equal(icon._emissiveRgba, null, id);
  const inventory = ui._pxIconHtml(id, '', 'inv-icon');
  assert.ok(inventory.includes('src="' + icon.toDataURL('image/png') + '"'), id);
  const pixels = icon.getContext('2d').getImageData(0, 0, 32, 32).data;
  const report = lintRgbaAsset(pixels, 32, 32, { id: 'items:' + id, profile: 'icon32', ...icon._meta });
  assert.deepEqual(report.issues, [], id + ' ' + JSON.stringify(report.issues));
  let area = 0;
  for (let i = 0; i < 1024; i++) {
    if (!pixels[i * 4 + 3]) continue;
    const x = i % 32, y = i >> 5;
    assert.ok(x > 0 && y > 0 && x < 31 && y < 31, id);
    area++;
  }
  assert.ok(area > 90, id);
  originals.set(id, icon);
  unique.add(Buffer.from(pixels).toString('base64'));
}
assert.equal(unique.size, ids.size);
registerProduceArt(bank);
for (const [id, icon] of originals) assert.equal(bank.items[id], icon, id);

function drawDrop(itemId, fromHarvest, layer = 'surface') {
  const images = [], rects = [], rings = [];
  const ctx = {
    save() {}, restore() {}, beginPath() {}, stroke() {},
    drawImage(src, x, y, w, h) { images.push({ src, w, h }); },
    fillRect(x, y, w, h) { rects.push([w, h]); },
    ellipse(x, y) { rings.push([x, y]); },
  };
  const game = { activeLayer: 'surface' };
  const [drop] = spawnLootBurst(game, 100, 80, [[itemId, 1]], { layer, fromHarvest, skipBlessingDouble: true });
  drop.z = 0;
  drop.settled = true;
  PixelRenderer.prototype._renderLootDrops.call({ sprites: bank, _a11y: { lowFx: true } }, ctx, game, 0, []);
  return { images, rects, rings };
}

// 实际调用掉落物绘制，确认光环、投影、图标尺寸以及不同地图的隔离。
for (const [id, icon] of originals) {
  const { images, rects, rings } = drawDrop(id, true);
  assert.equal(images.length, 1, id);
  assert.equal(images[0].src, icon, id);
  assert.deepEqual([images[0].w, images[0].h], [20, 20], id);
  assert.deepEqual(rects, [[12, 3]], id);
  assert.deepEqual(rings, [[100, 83]], id);
}
assert.equal(drawDrop('wood', true, 'cave').images.length, 0);
assert.ok(drawDrop('tool_axe_t0', false).rects.some(([w, h]) => w === 16 && h === 16));
console.log('[PASS] ' + harvest.length + ' crops, ' + materials.length + ' materials, ' + unique.size + ' unique icons in inventory and ground drops');
