// A hull is fitted to the exposed edges of the real deck, including player-made notches.
// Each strip shares a common sheer line and is one tile wide at normal drawing scale.
import { MAT, makeHdSprite, ramp } from '../../js/pixelKernel.js';

const brass = ramp('#c78a42'), timber = ramp('#8f4d32'), bronze = ramp('#a95d31');
const teal = ramp('#255367'), lacquer = ramp('#b03b35'), glass = ramp('#2b9da2');
const edge = MAT.NO_OUTLINE, metal = MAT.METAL;

function stud(s, x, y, radius, pal = brass, z = 8) {
  s.disc(x, y + 1, radius, radius + 1, pal.dk, z, metal);
  s.disc(x, y, radius, radius, pal.b, z, metal);
  s.disc(x - 1, y - 1, radius - 1, radius - 1, pal.lt, z, metal);
  s.rect(x - 1, y - 2, 2, 1, pal.hi, z, metal);
}

function belly(s, kind) {
  const aft = kind === 'stern' || kind === 'cap', bow = kind === 'stem' || kind === 'cap';
  const plank = ['#af6b42','#88452c','#643528','#572c25'];
  for (let y = 0; y <= 37; y++) {
    const a = aft ? Math.floor((y * y + y * 16) / 101) : 0;
    const b = bow ? Math.floor((y * y + y * 13) / (aft ? 87 : 54)) : 0;
    const n = 64 - a - b, row = Math.floor((y - 7) / 6);
    const c = y < 2 ? brass.hi : y < 5 ? brass.md : y < 7 ? teal.dk :
      y < 29 ? (y - 7) % 6 === 5 ? timber.dk : plank[row] :
      y < 31 ? bronze.lt : y < 33 ? lacquer.b : y < 35 ? teal.md : teal.dk;
    s.rect(a, y, n, 1, c, 1, edge);
    if (aft) {
      s.rect(a, y, 7, 1, teal.b, 2, edge);
      s.rect(a, y, 2, 1, brass.lt, 3, edge);
      s.rect(a + 5, y, 2, 1, teal.dk, 3, edge);
    }
    if (bow) {
      s.rect(57 - b, y, 7, 1, teal.md, 2, edge);
      s.rect(61 - b, y, 3, 1, brass.b, 3, edge);
      s.rect(57 - b, y, 1, 1, brass.lt, 3, edge);
    }
    if (y < 9 || y >= 28 || (y - 7) % 6 > 3) continue;
    const x = 10 + (y * 17 + (aft ? 8 : 0)) % 33;
    if (x > a + 7 && x + 10 < 56 - b)
      s.rect(x, y, y % 6 + 5, 1, y < 15 ? '#bb7850' : '#84482f', 2, edge);
  }
  for (const x of [aft ? 21 : 2, bow ? 34 : 55]) {
    s.box25D(x, 5, 6, 24, 2, teal, 4, metal);
    for (const y of [7, 23]) s.box25D(x - 1, y, 8, 4, 1, brass, 5, metal);
    s.rect(x + 2, 14, 2, 4, brass.lt, 6, metal);
  }
  if (kind === 'cap') return;
  const x = aft ? 41 : bow ? 20 : 32;
  if (kind === 'brace') {
    for (const x of [17, 24, 31, 38, 45])
      s.box25D(x, 11, 4, 11, 2, bronze, 5, metal);
    s.rect(14, 18, 38, 3, teal.dk, 6);
    s.rect(14, 17, 38, 1, brass.b, 6, metal);
    return;
  }
  stud(s, x, 16, 10);
  s.disc(x, 16, 7, 7, teal.dk, 9);
  s.disc(x, 16, 5, 5, glass.b, 10, MAT.CRYSTAL);
  s.disc(x - 1, 15, 4, 4, glass.md, 11, MAT.CRYSTAL);
  s.line(x - 4, 17, x + 1, 12, '#98e5d7', 12, MAT.CRYSTAL, 2);
  s.rect(x - 1, 13, 2, 2, '#fbfff1', 13, MAT.CRYSTAL);
}

function paddle(s, turn) {
  s.disc(53, 50, 36, 36, teal.dk, 1);
  for (let z = 0; z < 2; z++) {
    const x = 52 - z * 9;
    s.disc(x, 47, 37, 37, z ? brass.lt : bronze.md, 2 + z, metal);
    s.disc(x, 49, 36, 36, z ? timber.b : timber.md, 2 + z);
    s.disc(x, 48, 32, 32, bronze.b, 2 + z);
    s.disc(x, 48, 30, 30, teal.dk, 2 + z);
  }
  for (let i = 0; i < 10; i++) {
    const t = (i + turn / 4) * Math.PI / 5;
    const dx = Math.round(Math.cos(t) * 37), dy = Math.round(Math.sin(t) * 37);
    const x = 43 + dx, y = 48 + dy;
    s.line(43, 49, x, y + 1, timber.dk, 4, MAT.SOLID, 7);
    s.line(43, 48, x, y, brass.b, 5, metal, 5);
    s.line(42, 47, x - 1, y - 1, brass.lt, 5, metal, 2);
    s.box25D(x - 4, y - 3, 13, 6, 2, dy < 14 ? lacquer : bronze, 6, metal);
    s.rect(x - 3, y - 2, 8, 2, dy < 14 ? brass.hi : brass.b, 7, metal);
  }
  stud(s, 43, 48, 16);
  stud(s, 43, 48, 11, teal, 9);
  stud(s, 43, 48, 7, glass, 10);
  s.rect(40, 43, 4, 3, '#aef9dc', 11, MAT.CRYSTAL);
  // The runner is bolted to the axle. Blades rotate behind the water guard.
  for (let x = 10; x <= 82; x++) {
    const y = 83 - Math.round((x - 46) ** 2 / 89);
    s.rect(x, y, 1, 9, teal.dk, 12, metal);
    s.rect(x, y, 1, 6, teal.b, 13, metal);
    s.rect(x, y, 1, 1, brass.lt, 14, metal);
  }
  for (const x of [13, 46, 79]) stud(s, x, 86 - Math.round((x - 46) ** 2 / 89), 4, brass, 15);
}

function wake(s, phase) {
  for (let i = 0; i < 6; i++) {
    const x = (i * 23) % 52 + 1, y = 14 + (i % 3) * 4;
    s.rect(x, y, 8, 2, '#276778', 1, edge);
    s.rect(x, y, 7, 1, '#5197a6', 2, edge);
    s.rect(x, y, 3, 1, i % 3 === phase ? '#bfebe5' : '#7ec4cd', 3, edge);
  }
  for (let x = 0; x < 64; x++) {
    const y = 6 + Math.round(2 * Math.sin(x / 5));
    s.rect(x, y, 1, 4, '#378395', 2, edge);
    s.rect(x, y - 1, 1, 3, '#73d6d1', 3, edge);
    if ((x + phase * 6) % 19 < 11) s.rect(x, y - 1, 1, 2, '#d4fff0', 4, edge);
  }
}

function gangway(s) {
  for (const x of [6, 49]) s.box25D(x, 5, 8, 52, 4, teal, 1, metal);
  for (let y = 7; y < 56; y += 7) {
    s.box25D(10, y, 44, 5, 2, timber, 2);
    s.rect(13, y + 1, 38, 1, brass.lt, 3);
  }
  for (const x of [6, 51]) {
    s.box25D(x, 5, 6, 51, 4, brass, 4, metal);
    for (const y of [6, 48]) s.box25D(x - 1, y, 8, 8, 3, teal, 5, metal);
    for (const y of [8, 51]) stud(s, x + 3, y, 3);
    s.rect(x + 2, 17, 2, 26, lacquer.b, 6, metal);
  }
}

function portEdge(s, right) {
  const x = right ? 3 : 8;
  s.rect(x - 2, 0, 16, 62, teal.dk, 1, edge);
  s.rect(x, 0, 13, 62, right ? teal.md : teal.b, 2, edge);
  s.rect(x + 2, 0, 2, 62, right ? brass.b : brass.lt, 3, edge);
  s.rect(x + 7, 0, 3, 62, teal.lt, 3, edge);
  for (const y of [7, 45]) {
    s.box25D(x - 1, y, 15, 10, 3, brass, 4, metal);
    stud(s, x + 6, y + 4, 4, teal);
  }
}

export function hullArt(buildings) {
  const add = (key, w, h, paint) => {
    buildings['voyage_' + key] = makeHdSprite(w, h, w / 2, h / 2, paint, { profile:'building' });
  };
  for (const kind of ['stern', 'stem', 'cap', 'brace', 'porthole'])
    add('bilge_' + kind, 64, 40, s => belly(s, kind));
  add('rim_aft', 24, 64, s => portEdge(s, false));
  add('rim_stem', 24, 64, s => portEdge(s, true));
  add('gangway', 64, 64, gangway);
  for (let i = 0; i < 4; i++) add('paddle_' + i, 96, 96, s => paddle(s, i));
  for (let i = 0; i < 3; i++) add('wake_' + i, 64, 26, s => wake(s, i));
}
