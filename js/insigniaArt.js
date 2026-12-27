// 战术令牌与行囊共用 32 格原画。按键、冷却、资源消耗留给交互层。
import { MAT, ramp } from './pixelKernel.js';
import { art, face, box, stroke, gem, gold, bronze, jade, ice, crystal, ink, metal, stone, ember } from './pixelCraft.js';

const violet = ramp('#a780f0'), summer = ramp('#ec9145');
const cache = new Map();
export const COMMAND_INSIGNIA = {
  Lmb: 'rail', Rmb: 'blink', Q: 'sunray', E: 'array', F: 'salvo', R: 'ward', G: 'portal', ZX: 'formation',
};

function fighter(s, x, y, r, p, part) {
  face(s, [x - r, y + r, x - 2, y - 3, x, y - r, x + 2, y - 3, x + r, y + r, x, y + 2], p.b, part, metal);
  face(s, [x - r, y + r, x, y - r, x, y + 1], p.lt, part, metal);
  s.line(x, y - r, x - 2, y, p.hi, part, MAT.SPARKLE);
  s.line(x, y + 3, x, y + 7, ice.b, part, MAT.SPARKLE);
}

function paint(s, id) {
  switch (id) {
    case 'rail':
      for (const [x, y] of [[11, 19], [17, 23]]) {
        s.line(x - 6, y + 3, x + 8, y - 12, ink.b, 1, metal, 6);
        s.line(x - 6, y + 2, x + 7, y - 12, ice.b, 1, metal, 4);
        s.line(x - 6, y + 1, x + 6, y - 12, ice.hi, 1, MAT.SPARKLE, 2);
        s.line(x - 5, y - 2, x - 1, y + 2, gold.b, 2, metal, 3);
        gem(s, x + 8, y - 13, 3, crystal, 3, false);
      }
      break;
    case 'blink':
      for (let n = 0; n < 3; n++) {
        const x = 3 + 7 * n, y = n * 3, p = [ramp('#326181'), jade, crystal][n];
        face(s, [x, 8 + y, x + 6, 8 + y, x + 11, 16, x + 6, 24 - y, x, 24 - y, x + 6, 16], p.b, n + 1);
        stroke(s, [x, 7 + y, x + 6, 7 + y, x + 11, 16], p.hi, 2, n + 1, MAT.SPARKLE);
      }
      stroke(s, [17, 4, 28, 15, 17, 27], ice.lt, 2, 5);
      break;
    case 'sunray':
      for (let k = -1; k < 2; k++) {
        s.line(12, 20, 25 + 3 * k, 6 + 3 * k, summer.b, 1, MAT.SPARKLE, 4);
        s.line(11, 20, 24 + 3 * k, 6 + 3 * k, gold.hi, 1, MAT.SPARKLE, 2);
      }
      s.disc(11, 20, 9, 9, bronze.md, 2, metal);
      s.disc(10, 19, 8, 8, gold.b, 2, metal);
      s.disc(10, 19, 6, 6, ember.md, 3);
      gem(s, 10, 19, 5, gold, 4, false);
      s.line(10, 19, 28, 2, gold.hi, 4, MAT.SPARKLE, 2);
      break;
    case 'array':
      for (let i = 0; i < 8; i++) {
        const a = Math.PI * i / 4;
        const x = Math.round(Math.cos(a) * 12), y = Math.round(Math.sin(a) * 12);
        const u = Math.round(x * 0.4), v = Math.round(y * 0.4);
        s.line(16 + u, 15 + v, 16 + x, 15 + y, violet.b, 1, metal, 3);
        s.line(15 + u, 14 + v, 15 + x, 14 + y, violet.hi, 1, MAT.SPARKLE);
      }
      gem(s, 16, 15, 6, violet, 2, false);
      gem(s, 16, 15, 3, gold, 3, false);
      break;
    case 'salvo':
      for (let k = -1; k < 2; k++) {
        const x = k * 9 + 16, y = Math.abs(k) * 5;
        face(s, [x - 3, y + 9, x, y + 3, x + 3, y + 9, x + 3, y + 19, x - 3, y + 19], stone.b, 1, metal);
        box(s, x - 3, y + 10, 6, 9, ice, 2, metal);
        face(s, [x - 3, y + 9, x, y + 3, x + 3, y + 9], summer.b, 3);
        s.line(x - 3, y + 8, x, y + 3, gold.lt, 3, MAT.SPARKLE);
        s.rect(x - 1, y + 20, 2, 4, summer.b, 4);
        s.px(x, y + 20, gold.hi, 4, MAT.SPARKLE);
      }
      break;
    case 'ward':
      face(s, [4, 7, 16, 3, 28, 7, 25, 20, 16, 29, 7, 20], bronze.b, 1, metal);
      face(s, [6, 8, 16, 5, 26, 8, 23, 19, 16, 26, 9, 19], jade.md, 2, metal);
      face(s, [6, 8, 16, 5, 16, 26, 9, 19], jade.b, 2, metal);
      stroke(s, [8, 19, 5, 7, 16, 3, 27, 7], gold.hi, 2, 3);
      gem(s, 16, 13, 5, ice, 4, false);
      break;
    case 'portal':
      s.disc(16, 16, 13, 13, bronze.md, 1, metal);
      s.disc(15, 15, 12, 12, gold.b, 1, metal);
      s.disc(15, 15, 10, 10, ink.b, 2);
      s.disc(15, 15, 8, 8, jade.md, 2);
      fighter(s, 15, 14, 7, crystal, 3);
      for (const [x, y] of [[4, 15], [27, 15], [15, 5], [15, 27]]) gem(s, x, y, 2, ice, 4, false);
      break;
    case 'formation':
      fighter(s, 7, 20, 5, ice, 1);
      fighter(s, 24, 20, 5, ice, 1);
      fighter(s, 16, 10, 7, gold, 2);
      break;
  }
}

export function commandInsignia(key) {
  const id = COMMAND_INSIGNIA[key];
  if (!id) return null;
  if (!cache.has(id)) cache.set(id, art(32, 32, s => paint(s, id), 'icon32'));
  return cache.get(id);
}

export function registerCommandArt(bank) {
  if (!bank.items) return;
  for (const [k, id] of Object.entries(COMMAND_INSIGNIA)) bank.items['order_' + id] = commandInsignia(k);
}
