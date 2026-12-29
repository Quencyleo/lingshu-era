// Native-only atlas. The desktop build embeds the baked files, never a script runtime.
import { writeFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { MAT, PALETTES as P, makeHdSprite, ramp } from '../../js/pixelKernel.js';
import { hullArt } from './hullArt.mjs';
import { watchArt } from './watchArt.mjs';
import { getCharacterMapSprite, getCharacterPortraitCanvas } from '../../js/characterAppearance.js';

const brass = ramp('#c8883e'), pine = ramp('#865038'), hull = ramp('#2b515d');
const steel = ramp('#506773'), jade = ramp('#28939a'), rope = ramp('#c09d62');
const cherry = ramp('#b14135'), blue = ramp('#326070'), warm = ramp('#b98e66');
const metal = MAT.METAL;
function body(s, x, y, w, h, depth, pal = hull, part = 2) {
  s.box25D(x, y, w, h, depth, pal, part, metal, { rivets:true, rivetPal:brass });
}
function bolt(s, x, y, r, pal = brass, layer = 12) {
  s.disc(x, y + 1, r + 1, r + 1, hull.dk, layer, metal);
  s.disc(x, y, r, r, pal.md, layer, metal);
  s.disc(x - 1, y - 1, r - 1, r - 1, pal.lt, layer, metal);
  s.rect(x - 1, y - 2, 2, 1, pal.hi, layer, metal);
}
function wheel(s, x, y, r, turn, pal) {
  s.disc(x, y + 2, r + 1, r + 1, hull.dk, 6, metal);
  s.disc(x, y, r + 1, r + 1, pal.hi, 6, metal);
  s.disc(x, y + 1, r, r, pal.md, 6, metal);
  s.disc(x, y, r - 2, r - 2, pal.b, 6, metal);
  s.disc(x, y, r - 4, r - 4, hull.dk, 6);
  for (let k = 0; k < 8; k++) {
    const a = (k + turn / 4) * Math.PI / 4;
    const px = x + Math.round(Math.cos(a) * (r + 3)), py = y + Math.round(Math.sin(a) * (r + 3));
    s.line(x, y, px, py, pal.md, 7, metal, 4);
    s.line(x - 1, y - 1, px - 1, py - 1, pal.lt, 7, metal, 2);
    s.box25D(px - 2, py - 2, 5, 4, 1, pal, 8, metal);
  }
  bolt(s, x, y, 7);
  bolt(s, x, y, 4, P.crystal, 13);
}
function engine(s, phase) {
  body(s, 12, 46, 40, 11, 6);
  for (const y of [18, 49]) {
    s.line(12, y + 1, 48, y + 1, hull.dk, 3, metal, 7);
    s.line(12, y, 48, y, brass.lt, 3, metal, 3);
  }
  body(s, 6, 23, 23, 19, 4, steel);
  s.box25D(4, 26, 15, 15, 3, jade, 4, metal);
  s.rect(5, 30, 14, 7, '#61d5d3', 5, MAT.CRYSTAL);
  s.rect(5, 30, 12, 2, '#e4fff1', 5, MAT.CRYSTAL);
  for (const x of [8, 14]) s.box25D(x, 21, 4, 22, 4, brass, 6, metal);
  body(s, 20, 12, 34, 31, 8, hull, 6);
  for (const y of [19, 26, 33, 40]) {
    s.rect(23, y, 31, 5, jade.md, 7, metal);
    s.rect(24, y, 30, 2, jade.hi, 7, metal);
    s.rect(24 + phase * 3, y + 1, 9, 2, '#caffec', 7, MAT.CRYSTAL);
  }
  for (const x of [20, 32, 44]) s.box25D(x, 11, 6, 36, 5, brass, 8, metal);
  body(s, 49, 22, 10, 19, 5, steel, 9);
  for (let i = 0; i < 3; i++) s.rect(52, 29 + i * 4, 4, 2, i <= phase ? '#b6ffe0' : hull.dk, 10, MAT.CRYSTAL);
  bolt(s, 34, 30, 7); bolt(s, 34, 30, 4, P.crystal, 13);
}
function helm(s) {
  body(s, 10, 48, 44, 9, 6);
  s.box25D(14, 40, 36, 12, 5, pine, 3);
  for (const x of [16, 42]) s.box25D(x, 38, 6, 16, 3, brass, 4, metal);
  s.rect(21, 48, 21, 5, hull.dk, 4);
  for (let x = 23; x <= 41; x += 4) s.rect(x, 49, 2, 2, jade.hi, 5, MAT.CRYSTAL);
  wheel(s, 32, 25, 17, 0, brass);
}
function lock(s, phase) {
  body(s, 6, 49, 52, 8, 6, steel);
  for (const x of [8, 48]) {
    s.box25D(x, 13, 8, 39, 4, pine, 3);
    for (const y of [16, 43]) s.box25D(x - 2, y, 12, 4, 2, brass, 4, metal);
  }
  s.box25D(5, 9, 54, 5, 4, blue, 5, metal);
  s.box25D(10, 5, 44, 3, 2, jade, 5, metal);
  s.rect(16, 36, 32, 21, hull.dk, 4);
  for (let x = 17; x < 48; x += 5) s.rect(x, 40, 3, 18, phase ? jade.hi : steel.b, 5);
  wheel(s, 32, 32, 15, phase, warm);
  s.box25D(12, 54, 40, 3, 2, hull, 14);
  for (let x = 15; x <= 45; x += 6) s.rect(x, 56, 3, 2, phase ? '#99eee6' : brass.b, 15);
}
function furnace(s, fire) {
  body(s, 5, 49, 54, 9, 5, steel);
  for (const [x, y] of [[11, 5], [40, 10]]) {
    body(s, x, y + 3, 13, 33 - y, 3, steel);
    for (const t of [y, y + 8, y + 16]) s.box25D(x - 2, t, 17, 3, 2, brass, 4, metal);
    s.rect(x + 1, y + 1, 11, 2, hull.dk, 5);
  }
  body(s, 10, 25, 44, 28, 4, cherry, 5);
  body(s, 6, 23, 52, 6, 4, hull, 6);
  for (const x of [9, 47]) s.box25D(x, 32, 8, 18, 4, steel, 7, metal);
  s.disc(32, 43, 14, 12, brass.md, 8, metal);
  s.rect(18, 43, 29, 10, brass.md, 8);
  s.disc(32, 45, 11, 11, hull.dk, 9);
  s.rect(21, 44, 23, 9, hull.dk, 9);
  for (let i = 0; i < 3; i++) {
    const x = 25 + i * 7, h = fire ? 5 + (i + fire) % 3 * 4 : 2;
    s.disc(x, 49 - h / 2, 4, h / 2 + 2, fire ? '#ea5b28' : cherry.md, 10);
    s.disc(x, 50 - h / 4, 2.5, h / 3 + 1, fire ? '#ffe292' : cherry.b, 11);
  }
  s.rect(21, 51, 23, 2, fire ? '#e9642a' : '#7a3127', 11);
  body(s, 15, 53, 34, 4, 3, hull, 12);
  for (const x of [12, 51]) bolt(s, x, 40, 3);
  bolt(s, 32, 27, 5);
}
function bow(s) {
  body(s, 10, 49, 44, 8, 6, hull);
  for (let i = 0; i < 5; i++) {
    s.line(31, 33 + i * 3, 6 + i * 2, 8 + 7 * i, jade.dk, 3, metal, 6);
    s.line(30, 31 + i * 3, 6 + i * 2, 7 + 7 * i, jade.lt, 3, metal, 3);
  }
  s.disc(32, 35, 14, 19, brass.md, 4, metal);
  s.disc(29, 32, 12, 17, brass.lt, 4, metal);
  s.line(33, 23, 23, 6, brass.md, 5, metal, 5);
  s.line(31, 20, 21, 5, brass.hi, 6, metal, 2);
  body(s, 34, 26, 24, 11, 6, brass, 6);
  s.box25D(38, 44, 17, 4, 2, brass, 7, metal);
  s.rect(42, 40, 3, 5, rope.hi, 8); s.rect(51, 39, 3, 4, rope.hi, 8);
  s.rect(52, 30, 4, 3, hull.dk, 9);
  bolt(s, 33, 27, 6, jade);
  s.disc(33, 28, 2, 4, hull.dk, 13);
  s.rect(30, 24, 3, 2, '#f7edc0', 14, MAT.SPARKLE);
  s.line(21, 16, 39, 22, brass.hi, 13, metal, 3);
  for (let i = 0; i < 3; i++) s.line(20 + i * 3, 34 + i * 5, 26 + i * 3, 38 + i * 5, brass.b, 13, metal, 2);
}
function sail(s) {
  body(s, 29, 101, 42, 8, 4);
  s.line(8, 101, 50, 16, rope.md, 1, MAT.SOLID, 2);
  s.line(94, 94, 50, 16, rope.lt, 1, MAT.SOLID, 2);
  s.box25D(47, 5, 6, 98, 3, pine, 2);
  for (let y = 0; y < 12; y++) {
    const lo = 13 + Math.floor(Math.sin(y / 3) * 8);
    s.rect(lo, 5 + y, 47 - lo, 1, y < 3 ? cherry.lt : cherry.b, 3);
  }
  const linen = ramp('#d8b987');
  for (let k = 0; k < 4; k++) {
    const half = 24 + k * 5, top = 19 + k * 19;
    for (let y = 0; y < 19; y++) {
      const wave = Math.round(Math.sin(y / 6) * 5);
      const x = 50 - half - wave;
      s.rect(x, top + y, 2 * half + 3, 1, y < 3 ? linen.hi : y < 10 ? linen.lt : y < 16 ? linen.b : linen.md, 4);
      s.rect(x, top + y, 5, 1, cherry.b, 5);
      s.rect(x + half * 2 - 8, top + y, 11, 1, y < 12 ? cherry.b : cherry.md, 5);
      s.rect(x + half * 2 - 11, top + y, 2, 1, brass.b, 5);
    }
    s.box25D(46 - half, top, 2 * half + 8, 2, 1, pine, 6);
  }
  for (let dy = -15; dy <= 15; dy++) {
    const w = 15 - Math.abs(dy);
    s.rect(48 - w, 59 + dy, 2 * w + 1, 1, jade.md, 7);
    if (w >= 4) s.rect(52 - w, 59 + dy, 2 * w - 7, 1, dy < 0 ? jade.lt : jade.b, 8);
  }
  bolt(s, 48, 59, 5);
  for (const x of [33, 60]) s.box25D(x, 95, 7, 10, 2, brass, 10, metal);
}
function tile(s, stone, quay, k) {
  const m = MAT.NO_OUTLINE, n = stone ? 16 : 8;
  const colors = stone ? ['#555968','#646674','#62636b','#5b5e65'] :
    quay ? ['#89664c','#926e53','#816149','#81634c'] : ['#775039','#80533b','#875740','#805841'];
  for (let y = 0; y < 64; y += n) {
    const row = y / n;
    s.rect(0, y, 64, n, colors[(row * 3 + k) % 4], 1, m);
    s.rect(0, y, 64, 1, stone ? '#8c8d93' : quay ? '#ad8f72' : '#af7958', 1, m);
    s.rect(0, y + n - 1, 64, 1, stone ? '#393945' : '#502f32', 1, m);
    for (let j = 0; j < (stone ? 2 : 1); j++) {
      const x = (row * 19 + j * 32 + k * 11) % 60 + 1;
      s.rect(x, y, 2, n, stone ? '#353948' : '#553630', 1, m);
      s.rect(x + 2, y + 1, 1, n - 2, stone ? '#85888e' : '#bc8761', 1, m);
      s.rect(x - 3, y + 3, 2, 2, stone ? '#6f707c' : '#523639', 1, m);
      s.rect(x - 3, y + 3, 1, 1, stone ? '#a6a8a1' : '#ddb079', 1, m);
    }
    for (let j = 0; j < 5; j++) {
      const x = (row * 23 + j * 17 + k * 9) % 54;
      s.rect(x, y + 2 + (row + j * 5) % (n - 3), 4 + j, 1, stone ? '#747680' : quay ? '#9d7753' : '#90684b', 1, m);
    }
  }
}

export function voyageArt() {
  const buildings = {}, tiles = {}, units = {};
  hullArt(buildings);
  function piece(name, draw) {
    buildings['voyage_' + name] = makeHdSprite(64, 66, 32, 33, draw, { profile:'building' });
  }
  piece('helm', helm); piece('bow', bow);
  buildings.voyage_sail = makeHdSprite(100, 116, 50, 58, sail, { profile:'building' });
  for (let k = 0; k < 3; k++) {
    piece('motor_' + k, s => engine(s, k));
    piece('sluice_' + k, s => lock(s, k));
    piece('forge_' + k, s => furnace(s, k));
    for (const type of ['deck', 'wharf', 'yard']) {
      tiles['voyage_' + type + '_' + k] = makeHdSprite(64, 64, 32, 32,
        s => tile(s, type === 'yard', type === 'wharf', k), { profile:'tile' });
    }
  }
  const residents = [
    { id:'dawn_ferrier', name:'汀兰', role:'merchant', gender:'F', age:31, appearanceSeed:'reed_quay_17',
      appearance:{ gender:'F', lineage:'human', outfitIdx:1, bodyIdx:0, hairStyle:'bun' } },
    { id:'dawn_metalworker', name:'纪衡', role:'worker', gender:'M', age:52, appearanceSeed:'kiln_way_12',
      appearance:{ gender:'M', lineage:'human', outfitIdx:12, bodyIdx:6, featIdx:4, hairStyle:'short' } },
  ];
  for (const [i, person] of residents.entries()) {
    const prefix = 'voyage_resident' + i + '_';
    units[prefix + 'face'] = getCharacterPortraitCanvas(person);
    for (const dir of ['south', 'east', 'west']) for (let f = 0; f < (dir === 'south' ? 1 : 4); f++)
      units[prefix + dir + '_' + f] = getCharacterMapSprite(person, f, { dir });
  }
  return { buildings, tiles, units, fx:watchArt() };
}

// The inspection flag only extends the workbench process. Web builds never import the native bank.
if (basename(process.argv[1] || '') === 'pixel_workbench.mjs') {
  const { PixelSpriteBank } = await import('../../js/sprites.js');
  const build = PixelSpriteBank.prototype._buildAll;
  PixelSpriteBank.prototype._buildAll = function() {
    build.call(this);
    for (const [group, entries] of Object.entries(voyageArt())) Object.assign(this[group], entries);
  };
} else if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { installHeadlessCanvasShim, lintRgbaAsset } = await import('../../tools/pixel_workbench.mjs');
  installHeadlessCanvasShim();
  const { registerTownArt } = await import('../../js/townArt.js');
  const { registerSiegeArt } = await import('../../js/siegeArt.js');
  const stock = { props:{} };
  registerTownArt(stock);
  registerSiegeArt(stock);
  const shared = [
    'street_fishing', 'street_beacon', 'street_crane', 'street_seawall', 'street_front_wharf',
    'street_stall_catch', 'street_stall_parts', 'street_prop_cargo', 'street_prop_coal',
    'street_front_warehouse', 'street_yard_ironbar', 'siege_quarter_furnace', 'siege_quarter_mill',
  ];
  const props = Object.fromEntries(shared.map(k => [k,stock.props[k]]));
  for (const entries of [...Object.values(voyageArt()), props]) for (const [id, sprite] of Object.entries(entries)) {
    if (id.endsWith('_face')) {
      // Portraits are busts cropped at the chest. The character profile is for walking figures.
      const rgba = sprite.getContext('2d').getImageData(0, 0, sprite.width, sprite.height).data;
      const result = lintRgbaAsset(rgba, sprite.width, sprite.height, { id:'portrait:' + id });
      if (!result.pass || result.warnCount) throw new Error(JSON.stringify(result));
      console.log('[PASS] ' + result.id);
    }
    writeFileSync(new URL('../assets/' + id + '.png', import.meta.url), Buffer.from(sprite.toDataURL().split(',')[1], 'base64'));
  }
}
