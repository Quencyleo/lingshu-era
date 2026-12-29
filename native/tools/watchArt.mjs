import { MAT, makeHdSprite, ramp } from '../../js/pixelKernel.js';

const flame = ramp('#d94b35'), ice = ramp('#289a9b'), brass = ramp('#d09c42');
const crystal = MAT.CRYSTAL, edge = MAT.NO_OUTLINE;

function target(s) {
  // Open centers keep the ground cell and the silhouette inside it legible.
  for (const x of [4, 44]) for (const y of [4, 44]) {
    const left = x === 4, top = y === 4;
    const a = left ? x : x + 10, b = top ? y : y + 10;
    s.rect(x, b, 16, 6, flame.dk, 1, edge);
    s.rect(a, y, 6, 16, flame.dk, 1, edge);
    s.rect(x, b, 15, 4, flame.b, 1, edge);
    s.rect(a, y, 4, 15, flame.b, 1, edge);
    s.rect(x, b, 15, 2, flame.lt, 1, edge);
    s.rect(a, y, 2, 15, flame.lt, 1, edge);
    s.rect(x + (left ? 1 : 12), y + (top ? 1 : 11), 3, 3, '#ffe398', 2, crystal);
  }
  for (let i = 0; i < 8; i++) {
    const a = 10 - i;
    s.rect(32 - a, 4 + i, a * 2, 1, i < 4 ? '#ffe590' : '#e76831', 3, edge);
    s.rect(32 - a, 59 - i, a * 2, 1, i < 4 ? '#dc4636' : '#eb8c32', 3, edge);
  }
}

function shield(s) {
  for (let y = 8; y <= 56; y++) {
    const z = y < 17 ? 2 + (y - 8) * 2 : 20 - Math.round(((y - 17) / 39) ** 3 * 19);
    s.rect(32 - z, y, z * 2, 1, brass.md, 1, MAT.METAL);
    if (z > 5 && y > 11) {
      s.rect(35 - z, y, z * 2 - 6, 1, ice.md, 2, crystal);
      s.rect(35 - z, y, z - 3, 1, y < 35 ? ice.lt : ice.b, 2, crystal);
    }
  }
  s.line(32, 12, 32, 49, brass.hi, 3, crystal, 3);
  for (let i = -10; i <= 10; i++) {
    const span = 10 - Math.abs(i);
    s.rect(32 - span, 30 + i, span * 2 + 1, 1, brass.b, 4, MAT.METAL);
    if (span > 3) s.rect(35 - span, 30 + i, span * 2 - 5, 1, i < 0 ? '#fffcee' : '#9de3e4', 5, crystal);
  }
}

function slash(s) {
  for (let x = 5; x <= 90; x++) {
    const u = (x - 5) / 85, w = 1 + Math.round(Math.sin(Math.PI * u) * 11);
    const y = 70 - Math.round(u * u * 59);
    s.rect(x, y, 1, w + 3, ice.md, 1, edge);
    s.rect(x, y, 1, w, '#71dbe1', 2, edge);
    s.rect(x, y, 1, Math.floor(w / 2) + 1, '#fffacd', 3, edge);
    if (x > 34 && x < 78) s.rect(x, y + w + 8, 1, 2, '#b7f6de', 4, edge);
  }
  for (const [x, y] of [[25,59],[60,26],[47,78]]) {
    s.rect(x, y, 2, 12, '#86ecdc', 6, edge);
    s.rect(x - 4, y + 5, 10, 2, '#ffec9f', 6, edge);
    s.rect(x - 1, y + 4, 4, 4, '#fffbe8', 7, edge);
  }
}

export function watchArt() {
  return {
    voyage_target: makeHdSprite(64, 64, 32, 32, target, { profile:'prop' }),
    voyage_guard: makeHdSprite(64, 64, 32, 32, shield, { profile:'prop' }),
    voyage_cut: makeHdSprite(96, 96, 48, 48, slash, { profile:'prop' }),
  };
}
