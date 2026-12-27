// 在实际显示尺寸只比较不透明轮廓，发色和衣色无法替代体态的变化。
import assert from 'node:assert/strict';
import * as A from '../js/characterAppearance.js';
import { ADULTHOOD_CATALOG } from '../js/colonySim.js';
import { CITIES } from '../js/cityStewardship.js';
import { households, personAt } from '../js/cityScene.js';
import { lintRgbaAsset } from '../tools/pixel_workbench.mjs';
import { packAppearance, unpackAppearance } from '../js/multiplayer.js';

const base = { seed: 86777, lineage: 'human', gender: 'M', hairIdx: 11, skinIdx: 2, hairColIdx: 1, bodyIdx: 1, eyeIdx: 0 };
function silhouette(bodyIdx, dir, frame) {
  const actor = { appearance: A.normalizeAppearance({ ...base, bodyIdx }) };
  const { rgba, w, h } = A.renderAppearanceSurface(actor, 'map', dir, frame);
  const mask = [];
  for (let y = 0; y < h; y += 2) for (let x = 0; x < w; x += 2) {
    mask.push(rgba[4 * (x + w * y) + 3] > 127);
  }
  assert.equal(mask.length, 32*40);
  return mask;
}
let pairs = 0, minDistance = Infinity;
for (const dir of A.CHAR_DIRS) for (let f = 0; f < 4; f++) {
  const masks = A.BODY_TYPES.map((_, i) => silhouette(i, dir, f));
  for (let i = 0; i < masks.length; ++i) for (let j = 0; j < i; ++j) {
    const diff = masks[i].filter((bit, k) => masks[j][k] !== bit).length;
    assert.ok(diff >= (dir === 'south' ? 28 : 12), [dir, f, i, j, diff].join(' '));
    minDistance = Math.min(minDistance, diff);
    ++pairs;
  }
  if (!f && dir === 'south') {
    const height = masks.map(m => Math.floor(m.indexOf(true) / 32));
    assert.ok(Math.max(...height) - Math.min(...height) >= 5);
    const mass = masks.map(m => m.filter(Boolean).length);
    assert.ok(Math.max(...mass) > 1.4 * Math.min(...mass));
  }
}
console.log('[PASS]', pairs, 'body pairs at 32x40, minimum contour difference', minDistance);

const people = [];
const visitors = [['柏寻','行商','M'], ['桂圆','药师','F'], ['钟栎','工匠','M'], ['仲秋','织工','F']];
for (const id of Object.keys(CITIES)) {
  for (let i = 0; i < 3; i++) people.push(personAt(id, { office: { helped: i } }));
  [...visitors, ...households[id]].forEach(([name,role,gender], n) => {
    people.push({ id: 'resident-' + id + '-' + (n+3), name, role, gender, isMerchant: role === '行商' });
  });
}
for (const [i, story] of ADULTHOOD_CATALOG.entries()) {
  people.push({
    id: story.id, role: 'worker', age: [17,28,44,60,90][i % 5], adulthoodId: story.id,
    appearance: A.normalizeAppearance({ ...base, gender: i%2 ? 'M' : 'F', bodyIdx: i%A.BODY_TYPES.length }),
  });
}
let frames = 0;
for (const actor of people) {
  const saved = structuredClone(A.ensureEntityAppearance(actor));
  for (const dir of A.CHAR_DIRS) for (let f = -1; f < 4; f++) {
    const portrait = f < 0, kind = portrait ? 'portrait' : 'map';
    const { w,h,rgba,part,mat } = A.renderAppearanceSurface(actor, kind, dir, f);
    const id = (portrait ? 'portrait:' : 'chibi:') + [actor.id, dir, f].join('_');
    const report = lintRgbaAsset(rgba, w, h, { id, profile: 'character', isPortrait: portrait, part, mat });
    assert.deepEqual(report.issues, [], id);
    if (!portrait) {
      for (let i = 0; i < w*h; i++) if (i < w || i >= w*(h-1) || !(i%w) || i%w === w-1) {
        assert.equal(rgba[i*4+3], 0, id + ' edge ' + i);
      }
    }
    frames++;
  }
  assert.deepEqual(saved, actor.appearance);
  assert.deepEqual(saved, unpackAppearance(packAppearance(actor.appearance)));
}
console.log('[PASS]', frames, 'strict occupation frames with visible margins and unchanged saved appearances');

const worker = { role: 'worker', age: 26, appearance: A.normalizeAppearance(base) };
const controls = [16,27,41,62,92].map(age => ({ ...worker, age }));
const jobs = ADULTHOOD_CATALOG.map(story => ({ ...worker, adulthoodId: story.id }));
const civilian = { appearance: worker.appearance };
const priorDocument = globalThis.document, priorImage = globalThis.ImageData;
try {
  globalThis.ImageData = class { constructor(data) { this.data = data; } };
  globalThis.document = { createElement() {
    return {
      getContext() { return { putImageData: img => { this.data = img.data; } }; },
      toDataURL() { return Buffer.from(this.data).toString('base64'); },
    };
  } };
  for (const kind of ['map','portrait']) {
    const get = kind === 'map' ? A.getCharacterMapSprite : A.getCharacterPortraitCanvas;
    const bare = get(civilian);
    const ageStages = new Set();
    const kits = new Set();
    for (const actor of [...controls,...jobs]) {
      const image = get(actor);
      assert.deepEqual(image.data, A.renderAppearanceRgbaForTest(actor, kind));
      if (actor.adulthoodId) {
        assert.notEqual(image, bare, actor.adulthoodId);
        assert.ok(!Buffer.from(bare.data).equals(Buffer.from(image.data)), actor.adulthoodId);
        kits.add(Buffer.from(image.data).toString('base64'));
      } else ageStages.add(Buffer.from(image.data).toString('base64'));
    }
    assert.equal(ageStages.size, 5);
    assert.ok(kits.size >= 9);
    assert.equal(bare, get({ ...civilian, name: '药师', age: 92 }));
    assert.equal(bare, get({ appearance: unpackAppearance(packAppearance(civilian.appearance)) }));
  }
  const urls = controls.map(w => A.getCharacterPortraitDataUrl(w));
  assert.equal(new Set(urls).size, 5);
  const chosen = A.normalizeAppearance({ ...base, outfitIdx: 19 });
  assert.equal(A.ensureEntityAppearance({ role: '药师', appearance: chosen }), chosen);
  for (const [role,outfit] of [['船工','harbor_coat'],['剑侍','sword_white'],['药师','healer_jade'],['铜匠','smith_apron']]) {
    const ap = A.ensureEntityAppearance({ role, name: '陈石' });
    assert.equal(A.OUTFIT_STYLES[ap.outfitIdx].id, outfit);
  }
} finally {
  if (priorDocument === undefined) delete globalThis.document;
  else globalThis.document = priorDocument;
  if (priorImage === undefined) delete globalThis.ImageData;
  else globalThis.ImageData = priorImage;
}
console.log('[PASS] Age and equipment cache separation, local and network player parity, manual outfits');
