// 人物像素回归。用真实外观表、聚落与描画路径比对像素，不以词条排列数代替图形差异。
import assert from 'node:assert/strict';
import * as A from '../js/characterAppearance.js';
import { createSurfaceWorld, isTileSolid } from '../js/world.js';
import { stampTownsAndEcology, interactNearestTownNpc } from '../js/livingWorld.js';
import { greetResident, walkResident, raiseGuardWeapon } from '../js/townResidents.js';
import { packAppearance, unpackAppearance } from '../js/multiplayer.js';
import { renderPortraitFrame } from '../js/portraits.js';
import { lintRgbaAsset } from '../tools/pixel_workbench.mjs';

function settlement(seed) {
  const game = {
    activeLayer: 'surface', worlds: { surface: createSurfaceWorld(seed) },
    enemies: { surface: [] }, disciples: [], townNpcs: [], beasts: [], stats: {}, towns: [],
  };
  stampTownsAndEcology(game);
  return game;
}

const game = settlement(4001);
const townspeople = game.townNpcs;
const allNames = new Set(townspeople.map(n => n.name));
const allIds = new Set(townspeople.map(n => n.id));
assert.equal(townspeople.length, 31);
assert.equal(allNames.size, townspeople.length);
assert.equal(allIds.size, townspeople.length);
assert.equal(new Set(townspeople.map(n => n.townId)).size, 5);
assert.deepEqual(townspeople.map(n => n.appearance), settlement(4001).townNpcs.map(n => n.appearance));
stampTownsAndEcology(game);
assert.equal(game.townNpcs.length, townspeople.length);
assert.equal(game.townNpcs[0], townspeople[0]);
for (const n of townspeople) {
  assert.ok(n.appearance?.seed, n.id);
  assert.ok(!isTileSolid(game.worlds.surface, Math.floor(n.x / 32), Math.floor(n.y / 32)), n.id);
  const wire = packAppearance(n.appearance);
  assert.deepEqual(Object.keys(wire), ['s', 'g', 'l', 'b', 'f', 'sk', 'h', 'hc', 'br', 'e', 'ec', 'ft', 'o']);
  assert.deepEqual(unpackAppearance(wire), n.appearance);
}

const citizen = townspeople.find(n => n.role === 'citizen');
const faceBefore = { ...citizen.appearance };
game.player = { x: citizen.x + 3, y: citizen.y };
let line = '';
game.toast = msg => { line = msg; };
game.timeOfDay = 12;
assert.equal(interactNearestTownNpc(game), true);
assert.ok(line.includes(citizen.greeting));
assert.equal(citizen.facingDir, 'east');
game.timeOfDay = 22;
assert.notEqual(greetResident(citizen, game), citizen.greeting);
const x = citizen.x;
citizen.targetX = x + 5;
citizen.targetY = citizen.y;
walkResident(citizen, game.worlds.surface, 0.25);
assert.equal(citizen.x, x);
citizen.greetTimer = 0;
walkResident(citizen, game.worlds.surface, 0.1);
assert.ok(citizen.x > x && citizen.vx > 0);
assert.deepEqual(citizen.appearance, faceBefore);
const guard = townspeople.find(n => n.isGuard);
raiseGuardWeapon(guard, Math.PI);
assert.equal(guard.facingDir, 'west');
console.log('[PASS] Five towns with 31 distinct residents, idle, speech, walking and weapon poses');

const legacy = {
  name: '玉姐', appearance: {
    lineage: 'fox_yaoxiu', gender: 'female', hairStyle: 'goggles', hairColor: 'gold',
    skinTone: 'rosy', eyeStyle: 'smile', eyeColor: 'amber', robeColor: 'inkgold', accessory: 'scar',
  },
};
const restored = A.ensureEntityAppearance(legacy);
assert.equal(restored.gender, 'F');
assert.equal(restored.lineage, 'fox_yaoxiu');
assert.equal(A.HAIR_STYLES[restored.hairIdx].id, 'artisan_goggles');
assert.equal(A.HAIR_COLORS[restored.hairColIdx].id, 'flax');
assert.equal(A.SKIN_TONES[restored.skinIdx].id, 'peach');
assert.equal(A.EYE_STYLES[restored.eyeIdx].id, 'crescent');
assert.equal(A.EYE_COLORS[restored.eyeColIdx].id, 'amber');
assert.equal(A.OUTFIT_STYLES[restored.outfitIdx].id, 'merchant_gold');
assert.equal(A.FACIAL_FEATURES[restored.featIdx].id, 'cheek_scar');
assert.equal(A.ensureEntityAppearance(legacy), restored);
assert.deepEqual(A.ensureEntityAppearance(JSON.parse(JSON.stringify(legacy))), restored);
assert.equal(A.ensureEntityAppearance({ appearance: { gender: 'F', outfitIdx: 18 } }).outfitIdx, 18);
console.log('[PASS] String-based appearance, indexed save and compact multiplayer appearance round trips');

// 只计算每通道最大差值达到 28 的可辨色点。固定同一脸型以外的种子、发色、服装与背景。
function distinctPixels(a, b, threshold) {
  let count = 0;
  for (let k = 0; k < a.length; k += 4) {
    if (Math.abs(a[k] - b[k]) >= 28 || Math.abs(a[k + 1] - b[k + 1]) >= 28 ||
        Math.abs(a[k + 2] - b[k + 2]) >= 28 || Math.abs(a[k + 3] - b[k + 3]) >= 28) {
      if (++count >= threshold) return true;
    }
  }
  return false;
}

function renderChoices(field, choices, kind, dir, minimum) {
  const list = [];
  for (const choice of choices) {
    const actor = { appearance: A.normalizeAppearance({ seed: 86777, hairIdx: 11, hairColIdx: 1, skinIdx: 2 }) };
    A.setEntityAppearanceField(actor, field, choice.id);
    const image = A.renderAppearanceRgbaForTest(actor, kind, dir);
    for (const [id, previous] of list) {
      assert.ok(distinctPixels(previous, image, minimum), [field, id, choice.id, kind, dir].join('/'));
    }
    list.push([choice.id, image]);
  }
}
for (const [field, list, front, side] of [
  ['hair', A.HAIR_STYLES, 36, 12],
  ['body', A.BODY_TYPES, 75, 30],
  ['face', A.FACE_SHAPES, 20, 5],
  ['eye', A.EYE_STYLES, 5, 2],
  ['brow', A.EYEBROW_STYLES, 3, 2],
  ['feat', A.FACIAL_FEATURES, 2, 0],
  ['outfit', A.OUTFIT_STYLES, 50, 30],
]) {
  renderChoices(field, list, 'map', 'south', front);
  renderChoices(field, list, 'portrait', 'south', front);
  if (side) renderChoices(field, list, 'map', 'east', side);
  if (['body', 'hair', 'outfit'].includes(field)) renderChoices(field, list, 'map', 'north', side);
}
console.log('[PASS] Independent style choices change rendered pixels at constant seed');

// 用镇民实际装备检查四方向四步和四向立绘。看真实像素与材质，包含面甲、头冠、披风与武器。
let frames = 0;
const bodies = new Set(), heads = new Set();
for (const npc of townspeople) {
  const snapshots = {};
  for (const dir of A.CHAR_DIRS) {
    for (let frame = -1; frame <= 3; frame++) {
      const portrait = frame < 0;
      const kind = portrait ? 'portrait' : 'map';
      const { rgba, part, mat, w, h } = A.renderAppearanceSurface(npc, kind, dir, frame);
      assert.deepEqual([w, h], portrait ? [128, 128] : [64, 80]);
      const id = [portrait ? 'portrait:' : 'chibi:', npc.id, dir, frame].join('_');
      const result = lintRgbaAsset(rgba, w, h, { id, profile: 'character', isPortrait: portrait, part, mat });
      assert.deepEqual(result.issues.map(issue => issue.rule), [], id);
      if (dir === 'south' && frame === 0) bodies.add(Buffer.from(rgba).toString('base64'));
      if (dir === 'south' && portrait) heads.add(Buffer.from(rgba.subarray(128 * 40 * 4, 128 * 85 * 4)).toString('base64'));
      if (frame === 0) snapshots[dir] = rgba;
      frames++;
    }
  }
  let asymmetric = 0;
  for (let y = 0; y < 80; y++) for (let x = 0; x < 64; x++) {
    const east = (y * 64 + x) * 4, west = (y * 64 + 63 - x) * 4;
    if (Math.abs(snapshots.east[east] - snapshots.west[west]) >= 28) asymmetric++;
  }
  assert.ok(asymmetric > 25, npc.id);
}
assert.equal(bodies.size, townspeople.length);
assert.equal(heads.size, townspeople.length);
console.log('[PASS]', frames, 'town frames, strict pixel checks and independent side lighting');

const oldDocument = globalThis.document;
const oldData = globalThis.ImageData;
try {
  globalThis.ImageData = class { constructor(data) { this.data = data; } };
  globalThis.document = { createElement() {
    const canvas = {};
    canvas.getContext = () => ({ putImageData(image) { canvas.data = image.data; } });
    return canvas;
  } };
  let source;
  const ctx = { save() {}, restore() {}, drawImage(image) { source = image; }, canvas: { width: 128, height: 128 } };
  const model = { appearance: A.normalizeAppearance({ hairIdx: 28, eyeIdx: 13, seed: 40831 }) };
  renderPortraitFrame(ctx, 'su_qingqiu', { character: model });
  assert.equal(source.width, 128);
  assert.deepEqual(source.data, A.renderAppearanceRgbaForTest(model, 'portrait'));
  const normal = source.data;
  renderPortraitFrame(ctx, 'su_qingqiu', { character: model, blink: 1, talkPhase: 2 });
  assert.ok(distinctPixels(normal, source.data, 25));
  const sprite = A.getCharacterMapSprite(model, 3, { dir: 'west' });
  assert.deepEqual([sprite.width, sprite.height, sprite.drawW, sprite.drawH, sprite.hdScale], [64, 80, 32, 40, 2]);
  assert.deepEqual(sprite.data, A.renderAppearanceRgbaForTest(model, 'map', 'west', 3));
} finally {
  if (oldDocument === undefined) delete globalThis.document;
  else globalThis.document = oldDocument;
  if (oldData === undefined) delete globalThis.ImageData;
  else globalThis.ImageData = oldData;
}
console.log('[PASS] Dialogue, blink, speech and live map canvas match the character pixel pipeline');
