// 山窗。日月随真实时辰在两峰之间移动，雨雪在前景，背光面偏青紫。
import { MAT, ramp } from './pixelKernel.js';
import { art, face, gem, stroke, box, ice, gold, ember, jade, bronze, ink, metal } from './pixelCraft.js';

const schemes = {
  dawn:  ['#9c7196','#ea9e88','#ffcf80','#fff5bc','#9c6876','#78445c','#30263d','#a15a59'],
  sun:   ['#3686bc','#62c8dc','#fff0b7','#fffaaf','#74adab','#397f80','#1b4b55','#6cc6c0'],
  west:  ['#5386b6','#95cfcf','#fff0b3','#fff5a7','#78988c','#4f7064','#254857','#7ab3bc'],
  dusk:  ['#815484','#dc7977','#ffc266','#fff8b5','#a05349','#622f46','#251b38','#a7494d'],
  moon:  ['#1c1b44','#303768','#607fa7','#e1f9d5','#354666','#23314f','#101831','#426491'],
  rain:  ['#344464','#597393','#a8bfbb','#d3eee4','#5a8187','#385b72','#192f48','#68929f'],
  snow:  ['#617a9e','#a2bdcb','#f0ebdf','#fff9ce','#a2b7bc','#728fa8','#394a65','#b6ddeb'],
  storm: ['#141535','#373351','#666087','#c4dcde','#383866','#252b49','#13162c','#424a6b'],
};

export function skyKey(game) {
  const hour = (game.timeOfDay ?? 8) % 24;
  const night = hour < 5 || hour >= 19;
  if (game.weather?.rain) return night ? 'storm' : 'rain';
  if (game.weather?.snow && !night) return 'snow';
  return night ? 'moon' : hour < 8 ? 'dawn' : hour < 14 ? 'sun' : hour < 17 ? 'west' : 'dusk';
}

function sky(s, id) {
  const [high, mid, horizon, sun, far, near, shade, lake] = schemes[id];
  const moon = id === 'moon';
  const rain = id === 'rain' || id === 'storm';
  const snow = id === 'snow';
  const sx = id === 'dawn' ? 11 : id === 'west' || id === 'dusk' ? 21 : 16;
  const sy = id === 'dawn' || id === 'dusk' ? 12 : 9;
  for (let y = 2; y <= 29; y++) {
    for (let x = 2; x <= 29; x++) {
      const dx = x - 15.5, dy = y - 15.5, r = dx * dx + dy * dy;
      if (r > 195) continue;
      const d = (x - sx) ** 2 + (y - sy) ** 2;
      let col = y < 7 ? high : y < 14 ? mid : horizon;
      if (d <= 13 && !rain) {
        if (!moon || (x - sx - 2) ** 2 + (y - sy + 2) ** 2 > 11) col = sun;
      }
      if (moon && ((x * 41 + y * 17) % 29 === 1 && d > 19)) col = sun;
      if (!moon && !rain && ((y === 10 && x < 12) || (y === 9 && x < 10) || (y === 13 && x >= 19 && x < 26))) col = horizon;
      if (rain && y < 9 + Math.sin(x * 0.58) + Math.cos(x * 0.9)) col = high;
      const peak = Math.min(10 + Math.abs(x - 7) * 0.95, 13 + Math.abs(x - 24) * 0.8);
      if (y >= peak) col = snow && y < peak + 2 ? sun : far;
      if (y >= 14 + Math.min(Math.abs(x - 10) * 1.2, 2 + Math.abs(x - 27) * 0.5)) col = near;
      if (y === 19 && x < 17) col = far;
      if (y > 20) {
        col = ((x * 7 + y * 3) % 12 < 2) ? near : lake;
        if (!rain && Math.abs(x - sx + (y % 3) - 1) <= (y % 4) && y < 26) col = y % 2 ? mid : horizon;
      }
      if (y >= 19 + (x - 6) * .58 || y >= 20 + (26 - x) * .38) col = shade;
      // 悬崖上翘角山亭，夜灯留一格暖光。
      const dist = Math.abs(x - 10);
      if ((x === 10 && y === 13) || (y >= 14 && y <= 16 && dist <= y - 13) ||
          (y === 15 && dist === 3) || (y >= 17 && y <= 20 && dist === 2)) col = shade;
      if (y === 18 && x === 10) col = moon || rain ? '#ffb15a' : horizon;
      if (x >= 20 && x <= 24 && ((x === 22 && y >= 15 && y <= 21) ||
          (y >= 16 && y <= 20 && Math.abs(x - 22) <= (y < 18 ? 1 : 2)))) col = shade;
      if (rain && (x + Math.floor(y * .5)) % 5 === 0 && (x * 3 + y) % 7 < 2) col = horizon;
      if (id === 'storm' && y >= 6 && y <= 13) {
        const fork = y < 10 ? 15 - Math.floor((y - 6) * 0.8) : 15 - (y - 10);
        if (x === fork || (x === fork - 1 && y <= 9) || (y === 9 && x === 14)) col = sun;
      }
      if (snow && (x * 7 + y * 11) % 17 === 0) col = sun;
      if (r > 167) col = dx + dy < -12 ? gold.hi : dx + dy < -4 ? gold.lt : dx + dy < 4 ? bronze.b : bronze.dk;
      else if (!moon && !rain && !snow && x + y < 19 && y <= 9) col = horizon;
      else if (r > 147) col = ink.md;
      s.px(x, y, col, 1, r > 167 ? metal : MAT.DITHER);
    }
  }
}

function vital(s, kind) {
  if (kind === 'hp') {
    const red = ramp('#d94b4b');
    for (const x of [10,21]) s.disc(x, 11, 7, 7, red.b, 1);
    face(s,[3,11,28,11,27,17,16,28,5,18],red.b,1);
    face(s,[22,5,27,8,28,15,26,18,16,28,11,23,17,22,24,14],red.md,1);
    stroke(s,[6,13,7,9,10,7,12,7],red.hi,2,2);
    stroke(s,[9,16,13,16,15,12,17,19,19,16,23,16],gold.hi,1,2,MAT.SPARKLE);
  } else if (kind === 'hunger') {
    s.disc(15,14,12,8,ice.lt,1);
    for (const [x,y] of [[8,10],[12,8],[17,8],[21,10],[17,13],[10,14]]) s.disc(x,y,3,2,gold.hi,2);
    face(s,[3,15,28,15,25,22,20,25,20,27,11,27,11,25,6,22],bronze.md,3);
    face(s,[4,16,21,16,17,24,11,24,7,22],ember.b,3);
    s.rect(3,15,25,2,gold.lt,4,metal);
    s.line(10,25,20,25,gold.b,4,metal);
    s.rect(8,18,4,2,gold.hi,4);
  } else if (kind === 'sanity') {
    for (const side of [1,-1]) {
      const x = 15 + side * 12;
      face(s,[x,10,x,20,15,26,15,16],jade.md,1);
      face(s,[x,10,x,14,15,24,15,20],jade.lt,1);
    }
    gem(s,15,14,10,jade,3,false);
    gem(s,15,14,5,gold,4,false);
    s.line(6,25,23,25,jade.lt,4);
  } else {
    const pool = ramp('#508bda');
    face(s,[18,3,19,8,26,16,26,22,21,27,13,28,6,23,5,17],pool.b,1);
    s.disc(15,19,10,8,pool.md,2);
    s.disc(14,18,8,7,pool.b,2);
    face(s,[17,5,16,13,10,20,12,24,7,21,7,16],ice.b,2);
    stroke(s,[16,9,9,17,9,20],ice.hi,2,3,MAT.SPARKLE);
    s.disc(19,21,2,2,ice.lt,3);
  }
}


// 通过色块与轮廓区分八个常用动作，小尺寸也保持明暗分面。
function command(s, key) {
  const purple = ramp('#7664a3'), clay = ramp('#ba6841'), leaf = ramp('#70a54e');
  switch (key) {
    case 'build':
      box(s, 4, 18, 22, 9, clay, 1);
      s.line(16,19,16,26,clay.dk,1);
      s.line(7,24,20,6,bronze.md,2,metal,5);
      s.line(6,23,19,6,gold.b,2,metal,2);
      face(s,[11,6,15,3,22,6,28,13,23,18,19,14,18,10,13,9],ice.md,3,metal);
      face(s,[11,6,15,3,22,6,28,13,25,13,20,9,15,7],ice.lt,3,metal);
      stroke(s,[12,6,15,3,21,6],ice.hi,1,3,MAT.SPARKLE);
      break;
    case 'zones':
      face(s,[3,13,15,5,28,13,28,21,16,28,3,21],clay.dk,1);
      for (let n=0;n<4;n++) {
        const x=[15,8,22,15][n], y=[9,14,14,19][n];
        const p=[leaf, jade, gold, clay][n];
        face(s,[x-6,y,x,y-4,x+6,y,x+6,y+2,x,y+6,x-6,y+2],p.md,2+n);
        face(s,[x-6,y,x,y-4,x+6,y,x,y+4],p.b,2+n);
        stroke(s,[x-6,y,x,y-4,x+5,y-1],p.hi,1,2+n);
      }
      break;
    case 'colony':
      for (const [x,y,p] of [[9,11,jade],[22,12,purple]]) {
        s.disc(x,y-6,3,3,ink.b,2);
        s.disc(x,y,6,6,ink.b,3);
        s.disc(x,y+1,5,4,'#edad86',4);
        face(s,[x-6,y,x-4,y-5,x+3,y-5,x+5,y,x,y-3],ink.lt,5);
        s.rect(x-3,y-5,6,1,gold.lt,5);
        s.rect(x+1,y,1,2,ink.dk,6);
        s.rect(x-3,y,1,2,ink.dk,6);
        face(s,[x-6,y+16,x-5,y+7,x-2,y+5,x+3,y+5,x+5,y+7,x+6,y+16],p.md,7);
        face(s,[x-6,y+12,x-5,y+7,x-1,y+5,x+2,y+9,x-2,y+14],p.b,8);
        stroke(s,[x-3,y+5,x+1,y+10,x+3,y+6],ice.lt,1,8);
      }
      break;
    case 'craft':
      box(s,8,23,17,5,bronze,1,metal);
      face(s,[4,12,28,12,27,17,21,19,21,24,12,24,12,20,6,17],ice.md,2,metal);
      box(s,4,11,24,5,ice,3,metal);
      face(s,[12,20,12,16,21,16,17,21,17,23,12,23],ice.b,3,metal);
      for (const [x,y] of [[10,5],[18,3],[23,7]]) s.line(x,y,16,10,ember.lt,4,MAT.SPARKLE,2);
      break;
    case 'market':
      face(s,[7,4,24,4,20,11,27,19,26,25,19,28,9,27,4,23,6,15,11,10],clay.md,1);
      s.disc(14,19,9,8,clay.b,1);
      face(s,[7,4,17,4,13,11],gold.lt,1);
      s.rect(8,9,14,3,jade.b,2);
      s.line(9,9,20,9,jade.hi,2);
      s.disc(16,19,6,6,gold.md,3,metal);
      s.disc(15,18,5,5,gold.lt,3,metal);
      s.rect(13,16,4,4,bronze.md,4);
      break;
    case 'tech':
      box(s,5,5,21,23,ink,1);
      box(s,5,4,21,21,jade,2);
      s.rect(6,5,3,18,jade.lt,2);
      for (const y of [7,13,19]) s.rect(4,y,5,2,gold.hi,3);
      s.rect(17,6,6,12,gold.lt,3);
      s.rect(19,8,2,8,ink.b,3);
      s.line(7,24,24,24,ice.lt,3);
      break;
    case 'worldmap':
      s.disc(15,15,12,12,ink.b,1,metal);
      s.disc(15,15,10,10,purple.md,1,metal);
      s.disc(15,15,8,8,purple.b,1);
      s.disc(13,13,7,7,ice.md,1);
      s.disc(11,11,4,3,ice.b,1);
      stroke(s,[4,19,3,23,7,24,14,21,24,14,28,9,26,7,23,7],gold.b,2,3,metal);
      stroke(s,[4,22,8,23,17,18,24,13],gold.hi,1,3,MAT.SPARKLE);
      gem(s,23,7,3,gold,4,false);
      stroke(s,[5,14,6,10,10,6,14,5],ice.lt,2,2,metal);
      s.disc(10,10,3,2,ice.hi,3);
      break;
    case 'logistics':
      box(s,3,20,26,7,ice,1,metal);
      for (const x of [7,15,23]) {
        s.disc(x,23,3,3,ink.b,2,metal);
        s.disc(x,23,1,1,ice.lt,2,metal);
      }
      box(s,7,5,16,15,bronze,3);
      stroke(s,[8,7,21,18],bronze.lt,2,4);
      stroke(s,[21,7,9,18],gold.b,2,4);
      s.line(8,6,21,6,gold.hi,4);
      break;
  }
}

export const FIELD_COMMANDS = ['build','zones','colony','craft','market','tech','worldmap','logistics'];

export function registerFieldDials(bank) {
  if (!bank.items) return;
  for (const key of FIELD_COMMANDS) bank.items['field_' + key] = art(32,32,s => command(s,key),'icon32');
  for (const key of Object.keys(schemes)) bank.items['dial_' + key] = art(32,32,s => sky(s,key),'icon32');
  for (const key of ['hp','hunger','sanity','qi']) bank.items['vital_' + key] = art(32,32,s => vital(s,key),'icon32');
}
