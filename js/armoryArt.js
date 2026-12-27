// 百兵图谱。斜持的柄首指向右上，平持的机括口指向右，手位也供战斗渲染复用。
import { cueFor, techniqueCue } from './duel.js';
import { SHOOTING_ARTS } from './duelArms.js';
import { registerSpoilArt } from './duelSpoils.js';
import { registerScrollArt } from './duelScrolls.js';
import { MAT, ramp, PALETTES } from './pixelKernel.js';
import { art, face, stroke, box, gem, rivet, metal, organic,
  stone, timber, jade, ink, lacquer, ice, bronze, gold, ember, water } from './pixelCraft.js';

const leaf = PALETTES.foliage, violet = ramp('#9163de'), silver = ramp('#b0cad5');
const cut = (s, x, y, r, p) => gem(s, x, y, r, p, 3, false);
const plate = (s, x, y, w, h, p) => box(s, x, y, w, h, p, 2, metal, 1);
const spur = (s, pts, p) => {
  stroke(s, pts, p.dk, 3, 2, metal);
  stroke(s, pts, p.lt, 1, 2, metal);
  s.px(pts[0], pts[1], p.hi, 2, MAT.SPARKLE);
};

function shaft(s, x, y, p, extent, fat = 3) {
  const pts = [x, y, x + extent, y - extent];
  stroke(s, pts, p.dk, fat, 1);
  stroke(s, pts, p.b, Math.max(1, fat - 2), 1);
  s.line(x, y - 1, x + extent, y - extent - 1, p.lt, 1);
}

function blade(s, x, y, n, r, p) {
  const a = x + n, b = y - n;
  face(s, [x - r, y - r, a - r, b, a, b, a, b + r, x + r + 1, y + r + 1], p.md, 2, metal);
  face(s, [x - r, y - r, a - r, b, a, b, x, y + 1], p.lt, 2, metal);
  s.line(x - r, y - r, a - r, b, p.hi, 2, metal);
  s.line(x, y, a, b, p.b, 2, metal);
  s.line(x + 1, y + 2, a, b + 1, p.hi, 2, metal);
}

function hilt(s, x, y, len, guard, jewel) {
  shaft(s, x - len, y + len, lacquer, len);
  rivet(s, x - len, y + len, guard);
  spur(s, [x - 5, y - 6, x - 4, y - 4, x + 4, y + 4, x + 6, y + 4], guard);
  cut(s, x, y, 2, jewel);
}

function sword(s, id, p, guard) {
  const flame = id === 'flame_blade', voidEdge = id === 'void_dimension_blade';
  if (flame) {
    face(s, [10, 19, 10, 9, 13, 13, 16, 5, 17, 10, 25, 2, 23, 11], ember.md, 1);
    stroke(s, [12, 17, 12, 13, 14, 14, 17, 9, 18, 11, 21, 7], ember.lt, 2);
  }
  if (voidEdge) {
    stroke(s, [6, 15, 10, 11, 11, 7, 20, 3, 16, 8, 14, 9, 12, 13], violet.b, 2);
    stroke(s, [19, 21, 23, 18, 27, 12, 24, 14, 21, 18], violet.lt, 2);
    cut(s, 8, 8, 2, violet);
  }
  if (id === 'quantum_saber' || voidEdge) {
    face(s, [8, 17, 16, 9, 22, 9, 27, 3, 28, 12, 20, 18, 20, 15, 13, 23], ink.b, 2);
    stroke(s, [10, 17, 16, 11, 21, 11, 27, 5, 26, 10, 17, 17], p.b, 1, 2, metal);
    stroke(s, [14, 22, 21, 15, 23, 16, 28, 11], ink.md, 2, 2, metal);
    stroke(s, [10, 14, 15, 8, 20, 8], p.lt, 2, 2, metal);
    stroke(s, [8, 17, 16, 9, 22, 9, 26, 5], p.hi, 2, 2, metal);
  } else {
    blade(s, 11, 20, 16, id === 'wood_sword' ? 2 : 3, p);
    if (id === 'flying_sword') {
      stroke(s, [5, 14, 16, 3, 13, 9], jade.lt, 2);
      stroke(s, [19, 24, 28, 15, 25, 21], jade.b, 2);
    }
  }
  hilt(s, 11, 20, 7, guard, p);
}

function pole(s, id) {
  const hammer = id === 'mountain_hammer', spear = id === 'bamboo_spear';
  shaft(s, 4, 27, spear ? leaf : timber, 17, 5);
  for (let k = 5; k < 18; k += 5) s.line(k - 1, 30 - k, k + 1, 32 - k, bronze.lt, 1, metal);
  if (hammer) {
    face(s, [9, 6, 15, 2, 28, 15, 24, 22, 19, 23, 8, 12], ink.b, 2, metal);
    face(s, [10, 5, 15, 2, 28, 15, 23, 18], stone.b, 2, metal);
    stroke(s, [9, 6, 22, 19, 26, 16], stone.lt, 2);
    stroke(s, [12, 4, 11, 12, 15, 16, 22, 10], bronze.b, 3);
    cut(s, 16, 13, 3, ember);
    return;
  }
  if (id === 'iron_halberd') {
    face(s, [14, 12, 11, 3, 20, 8, 26, 14, 28, 20, 20, 17], stone.md, 1, metal);
    stroke(s, [12, 4, 14, 11, 18, 13, 23, 18, 27, 19], silver.lt, 2);
    face(s, [10, 17, 15, 9, 21, 13, 18, 21, 16, 17], stone.b, 1);
    stroke(s, [10, 16, 14, 13, 17, 17, 18, 20], silver.hi, 1);
  } else {
    face(s, [19, 10, 13, 10, 9, 6, 10, 11, 5, 10, 12, 15, 19, 14], lacquer.b, 2, organic);
    stroke(s, [10, 9, 14, 12, 17, 12], lacquer.hi, 1);
  }
  blade(s, 19, 12, 9, 2, silver);
  cut(s, 18, 13, 2, gold);
}

function talisman(s, id) {
  if (id === 'thunder_standard') {
    shaft(s, 5, 27, bronze, 18);
    face(s, [11, 18, 24, 5, 28, 16, 26, 23, 24, 20, 20, 28, 18, 24, 12, 28], lacquer.md, 2, organic);
    face(s, [12, 18, 23, 7, 25, 16, 19, 23], lacquer.b, 2, organic);
    stroke(s, [12, 18, 24, 6, 27, 17, 25, 21], bronze.lt, 2);
    stroke(s, [19, 13, 16, 19, 22, 15, 20, 21], gold.hi, 1);
    stroke(s, [11, 18, 20, 9], bronze.hi, 1, 2, metal);
    cut(s, 24, 6, 3, violet);
  } else if (id === 'sword_box_nine') {
    for (const [x, n] of [[5, 12], [10, 15], [16, 12]]) blade(s, x, 18, n, 2, x === 10 ? ice : silver);
    face(s, [3, 14, 9, 12, 20, 23, 17, 28, 4, 27], timber.md, 3);
    stroke(s, [4, 15, 8, 14, 18, 24, 16, 27], gold.b, 2);
    stroke(s, [5, 18, 6, 25, 13, 26], bronze.lt, 2);
    cut(s, 10, 21, 3, jade);
  } else if (id === 'wind_plume') {
    for (const [i, x, y] of [[0, 4, 9], [1, 10, 4], [2, 18, 3], [3, 26, 5], [4, 27, 13], [5, 26, 20]]) {
      const p = [water, jade, ice][i % 3];
      face(s, [8, 23, x - 2, y + 4, x, y, x + 2, y + 3, 14, 24], p.b, 2, organic);
      s.line(10, 22, x, y, p.lt, 2, organic, 2);
    }
    shaft(s, 5, 27, bronze, 6);
    cut(s, 11, 22, 3, gold);
  } else {
    const moon = id === 'moon_guard', ring = id === 'crescent_ring';
    const p = moon ? ice : ring ? gold : jade;
    for (let a = 0; a < 4; a++) {
      const x = Math.round(Math.cos(a * Math.PI / 2)), y = Math.round(Math.sin(a * Math.PI / 2));
      face(s, [16 + x * 9, 16 + y * 9, 16 + x * 13 + y * 5, 16 + y * 13 - x * 5,
        16 + x * 8 - y * 7, 16 + y * 8 + x * 7], p.lt, 1, metal);
    }
    for (let y = -11; y <= 11; y++) for (let x = -11; x <= 11; x++) {
      const d = Math.hypot(x, y);
      if (d > 11.4 || (ring && d < 7.8) || (moon && Math.hypot(x - 4, y + 3) < 9)) continue;
      const q = d > 9 ? (moon ? silver : bronze) : p;
      const edge = d > 10 || (d > 7 && d <= 9);
      s.px(16 + x, 16 + y, x + y < -1 ? (edge ? q.hi : q.lt) : (edge ? q.md : q.b), 2, metal);
    }
    if (ring) { cut(s, 8, 11, 2, ember); cut(s, 24, 21, 2, jade); }
    else if (moon) { cut(s, 21, 12, 3, ice); cut(s, 16, 17, 2, gold); }
    else { cut(s, 16, 15, 7, jade); cut(s, 16, 15, 3, gold); }
  }
}

function hunt(s, id) {
  if (id === 'horn_longbow') {
    stroke(s, [5, 4, 5, 28, 28, 28], timber.lt, 1);
    stroke(s, [5, 4, 15, 5, 22, 10, 25, 17, 27, 27], timber.dk, 4);
    stroke(s, [5, 3, 15, 4, 22, 9, 26, 16, 28, 27], bronze.lt, 2);
    shaft(s, 5, 27, timber, 20);
    blade(s, 22, 10, 6, 2, silver);
    rivet(s, 6, 4, gold);
    rivet(s, 28, 28, gold);
  } else if (id === 'river_sling') {
    stroke(s, [5, 21, 3, 11, 6, 5, 11, 3, 16, 6, 17, 12, 14, 20, 11, 25, 4, 28], timber.b, 2);
    stroke(s, [4, 19, 12, 22, 20, 20, 25, 13], bronze.lt, 2);
    s.disc(22, 12, 6, 6, timber.md);
    s.disc(21, 10, 6, 6, stone.b);
    face(s, [15, 10, 18, 5, 22, 5, 25, 10, 21, 8, 18, 12], silver.lt);
    stroke(s, [15, 11, 18, 17, 25, 15, 28, 11], lacquer.lt, 3);
    rivet(s, 14, 21, bronze);
  } else if (id === 'meteor_whip') {
    shaft(s, 5, 27, lacquer, 8, 5);
    for (const [x,y] of [[13,19], [10,15], [7,11], [9,7], [13,5], [17,6], [20,9]]) rivet(s,x,y,bronze);
    s.disc(22, 17, 6, 6, ink.b, 2, metal);
    for (const [x, y] of [[17, 14], [20, 21], [25, 13], [27, 19]]) cut(s, x, y, 2, silver);
    cut(s, 21, 16, 3, gold);
  } else if (id === 'silk_net') {
    for (let k = 0; k < 5; k++) {
      s.line(3 + k * 3, 15 - k * 3, 16 + k * 3, 28 - k * 3, leaf.lt, 2, organic, 2);
      s.line(3 + k * 3, 15 + k * 3, 15 + k * 3, 3 + k * 3, jade.b, 1, organic, 2);
    }
    for (const [x, y] of [[4, 15], [15, 4], [27, 15], [16, 27]]) rivet(s, x, y, bronze);
    cut(s, 16, 15, 3, leaf);
  } else if (id === 'caltrop') {
    for (const [x, y] of [[16, 3], [4, 23], [28, 21], [7, 8], [13, 28]]) {
      face(s, [x, y, 12, 13, 21, 20, 17, 22], stone.b, 1, metal);
      s.line(x, y, 16, 18, silver.lt, 1, metal, 2);
    }
    s.disc(16, 17, 6, 6, lacquer.md);
    cut(s, 16, 16, 5, ember);
    stroke(s, [19, 11, 22, 8, 26, 8], timber.lt, 2);
    cut(s, 26, 7, 2, gold);
  } else if (id === 'orbital_beacon') {
    plate(s, 5, 20, 22, 7, ink);
    plate(s, 9, 16, 14, 7, ink);
    stroke(s, [4, 13, 9, 17, 22, 17, 27, 13], gold.lt, 2);
    stroke(s, [4, 11, 8, 6, 11, 5], ice.hi, 2);
    stroke(s, [21, 5, 24, 6, 28, 11], water.b, 2);
    cut(s, 16, 11, 6, ice);
    cut(s, 16, 10, 2, jade);
  } else if (id === 'riot_shield_baton') {
    shaft(s, 6, 27, ink, 21, 5);
    shaft(s, 12, 21, silver, 14);
    face(s, [5, 7, 11, 4, 19, 7, 23, 21, 16, 28, 6, 23], stone.md, 2, metal);
    stroke(s, [5, 7, 11, 4, 19, 7, 23, 21, 16, 27], stone.lt, 2);
    plate(s, 7, 9, 12, 5, ink);
    s.rect(9, 10, 8, 2, ice.b);
    cut(s, 14, 19, 4, bronze);
  }
}

// 扳机、枪管、瞄具与供能装置独立构图。短兵器以握柄居中，长兵器保留枪托。
function launcher(s, id) {
  const pod = id === 'swarm_missile_pod', dragon = id === 'fire_dragon_nest';
  const p = dragon ? lacquer : pod ? silver : stone;
  plate(s, 9, 17, 5, 10, ink);
  plate(s, 17, 18, 4, 7, bronze);
  plate(s, 3, 9, 23, 12, p);
  plate(s, 4, 12, 12, 7, dragon ? timber : ink);
  if (dragon || pod) {
    plate(s, 14, 6, 14, 15, p);
    for (let y = 9; y <= 19; y += 4) for (let x = 17; x <= 26; x += 4) {
      rivet(s, x, y, dragon ? gold : lacquer);
    }
    if (dragon) spur(s, [5, 8, 7, 4, 10, 7, 15, 4], gold);
    else plate(s, 5, 7, 7, 3, jade);
  } else if (id === 'hand_mortar') {
    plate(s, 4, 21, 18, 5, timber);
    for (let x = 7; x < 22; x++) {
      const y = 15 - Math.floor((x - 7) / 2);
      s.rect(x, y, 1, 10, bronze.md);
      s.rect(x, y, 1, 6, bronze.b);
      s.rect(x, y, 1, 2, bronze.lt);
    }
    stroke(s, [20, 6, 25, 17], bronze.lt, 4);
    stroke(s, [23, 5, 28, 16], ink.b, 3);
  } else if (id === 'rpg_launcher') {
    plate(s, 3, 8, 16, 10, leaf);
    plate(s, 3, 10, 18, 6, ink);
    plate(s, 9, 8, 5, 11, leaf);
    face(s, [17, 13, 21, 8, 25, 9, 29, 14, 22, 18, 18, 15], leaf.b, 2, metal);
    stroke(s, [19, 12, 22, 9, 26, 11], gold.lt, 2);
  } else {
    const c = id === 'grenade_launcher' ? bronze : water;
    plate(s, 19, 10, 10, 10, ink);
    plate(s, 24, 9, 4, 12, c);
    s.disc(13, 18, 7, 7, ink.b, 2, metal);
    s.disc(13, 17, 6, 6, stone.md, 2, metal);
    if (id === 'grenade_launcher') {
      for (const [x, y] of [[11,14], [15,14], [17,18], [13,21], [9,18]]) rivet(s, x, y, c);
    } else cut(s, 12, 17, 5, c);
  }
}

function gun(s, id) {
  const small = ['rune_pistol','flintlock_duals','tactical_smg'].includes(id);
  const archaic = ['rune_pistol','matchlock_musket','flintlock_duals','fire_lance','chukonu_crossbow','hand_crank_gatling'].includes(id);
  const cross = id === 'chukonu_crossbow' || id === 'needle_thrower';
  const accents = { rune_pistol: jade, spirit_rifle: jade, railgun: ice, plasma_carbine: violet,
    cryo_emitter: ice, singularity_cannon: violet, rotary_minigun: ember, tesla_arc_cannon: jade,
    combat_flamethrower: ember, tactical_smg: lacquer, pump_shotgun: lacquer, needle_thrower: bronze };
  const p = accents[id] || bronze, body = archaic ? timber : stone;
  const start = small ? 7 : 3;
  if (id === 'flintlock_duals') {
    plate(s, 3, 10, 6, 11, timber);
    plate(s, 3, 5, 18, 6, bronze);
    plate(s, 10, 6, 15, 3, stone);
  }
  if (id !== 'fire_lance') {
    plate(s, start + 3, 15, 5, 10, archaic ? timber : ink);
    s.rect(start + 3, 20, 3, 2, p.b, 2);
    spur(s, [start + 7, 19, start + 10, 19, start + 10, 16], body);
  }
  if (!small) {
    face(s, [3, 13, 11, 13, 13, 17, 3, 22], body.md, 1, metal);
    s.rect(3, 13, 9, 2, body.lt);
  }
  plate(s, start, 12, 25 - start, 6, body);
  plate(s, 15, 12, 14, 4, ink);
  plate(s, start + 1, 12, 10, 5, p);
  if (small && id !== 'tactical_smg') {
    plate(s, 19, 11, 7, 7, body);
    plate(s, 25, 10, 3, 9, p);
    cut(s, 14, 14, 3, p);
    return;
  }
  if (cross) {
    const a = id === 'needle_thrower' ? ice : bronze;
    stroke(s, [10, 14, 17, 4, 17, 25, 10, 14], silver.lt);
    spur(s, [17, 4, 23, 10, 23, 19, 17, 25], a);
    plate(s, 12, 10, 6, 9, body);
    if (id === 'needle_thrower') for (const y of [11, 14, 17]) s.line(13, y, 27, y, y === 17 ? a.b : a.hi, 2, metal);
    else plate(s, 10, 7, 9, 5, bronze);
  } else if (id === 'hand_crank_gatling' || id === 'rotary_minigun') {
    plate(s, 6, 9, 9, 12, body);
    plate(s, 13, 10, 16, 11, ink);
    for (let y = 10; y <= 19; y += 3) s.rect(15, y, 14, 1, stone.lt);
    plate(s, 23, 9, 3, 13, p);
    if (archaic) { spur(s, [10,15,15,23,20,23], bronze); rivet(s, 10, 15, gold); }
    else { plate(s, 8, 5, 9, 6, ink); plate(s, 11, 7, 5, 3, ember); }
  } else if (id === 'fire_lance') {
    plate(s, 3, 14, 19, 4, timber);
    plate(s, 13, 10, 13, 6, bronze);
    face(s, [22, 15, 29, 13, 23, 17], silver.lt);
    stroke(s, [13, 15, 9, 20, 4, 22], lacquer.lt, 3);
    cut(s, 15, 12, 2, ember);
  } else if (id === 'combat_flamethrower') {
    plate(s, 3, 7, 9, 15, lacquer);
    plate(s, 4, 8, 6, 4, bronze);
    stroke(s, [6, 22, 11, 26, 19, 24, 21, 17], bronze.lt, 2);
    plate(s, 22, 11, 4, 8, bronze);
    cut(s, 27, 13, 2, ember);
  } else if (['plasma_carbine','tesla_arc_cannon','cryo_emitter','singularity_cannon','railgun'].includes(id)) {
    plate(s, 6, 9, 12, 10, ink);
    cut(s, 12, 14, 4, p);
    const forks = id === 'tesla_arc_cannon' || id === 'railgun';
    if (forks) {
      for (const y of [9,18]) plate(s, 15, y, 14, 4, y === 9 ? silver : stone);
      if (id === 'tesla_arc_cannon') {
        cut(s, 26, 11, 3, p);
        cut(s, 26, 20, 3, p);
        stroke(s, [23, 11, 19, 14, 24, 15, 20, 19], p.hi);
      } else s.rect(17, 14, 12, 2, p.b);
    } else if (id === 'singularity_cannon') {
      s.disc(21, 14, 8, 8, violet.b, 2, metal);
      s.disc(21, 14, 6, 6, ink.dk, 2, metal);
      stroke(s, [14, 17, 21, 14, 28, 10], violet.hi, 2);
    } else {
      for (let k = 0; k < 3; k++) plate(s, 16 + k * 4, 11 - k, 3, 8 + k * 2, p);
      if (id === 'cryo_emitter') cut(s, 19, 21, 5, p);
    }
  } else {
    if (id === 'pump_shotgun') {
      plate(s, 13, 16, 16, 4, ink);
      plate(s, 15, 16, 9, 5, timber);
      for (let x = 16; x < 23; x += 3) s.rect(x, 16, 1, 4, bronze.lt);
    } else if (id === 'matchlock_musket') {
      spur(s, [10, 14, 9, 8, 12, 6, 15, 10], bronze);
      s.rect(17, 12, 11, 2, stone.lt);
      rivet(s, 12, 14, gold);
    } else {
      plate(s, 15, 17, id === 'tactical_smg' ? 4 : 6, id === 'tactical_smg' ? 10 : 7, stone);
      plate(s, 21, 12, 4, 6, body);
      if (id === 'anti_materiel_sniper' || id === 'spirit_rifle') {
        plate(s, 11, 8, 5, 5, body);
        plate(s, 6, 6, 13, 5, ink);
        plate(s, 17, 5, 4, 7, p);
        if (id === 'anti_materiel_sniper') spur(s, [21, 23, 24, 17, 28, 22], stone);
        else cut(s, 10, 15, 3, p);
      } else if (id === 'assault_carbine') {
        plate(s, 9, 8, 8, 5, ink);
        s.rect(11, 9, 4, 2, ice.lt);
      }
    }
  }
}

const ICONS = {
  wood_sword: s => sword(s, 'wood_sword', timber, bronze),
  steel_sword: s => sword(s, 'steel_sword', silver, bronze),
  flame_blade: s => sword(s, 'flame_blade', ember, bronze),
  quantum_saber: s => sword(s, 'quantum_saber', ice, silver),
  void_dimension_blade: s => sword(s, 'void_dimension_blade', violet, silver),
  flying_sword: s => sword(s, 'flying_sword', jade, gold),
  twin_daggers: s => {
    for (const [x, y, p] of [[8, 16, jade], [16, 23, silver]]) {
      blade(s, x, y, 12, 2, p);
      hilt(s, x, y, 5, bronze, p);
    }
  },
};
for (const id of ['bamboo_spear', 'mountain_hammer', 'iron_halberd']) ICONS[id] = s => pole(s, id);
for (const id of ['thunder_standard','sword_box_nine','wind_plume','moon_guard','crescent_ring','dragon_prism']) ICONS[id] = s => talisman(s, id);
for (const id of ['horn_longbow','river_sling','meteor_whip','silk_net','caltrop','orbital_beacon','riot_shield_baton']) ICONS[id] = s => hunt(s, id);
const cannons = ['swarm_missile_pod','fire_dragon_nest','hand_mortar','rpg_launcher','grenade_launcher','heavy_cannon'];
const firearms = ['rune_pistol','spirit_rifle','railgun','chukonu_crossbow','fire_lance','matchlock_musket',
  'flintlock_duals','hand_crank_gatling','tactical_smg','pump_shotgun','assault_carbine','anti_materiel_sniper',
  'combat_flamethrower','rotary_minigun','plasma_carbine','cryo_emitter','tesla_arc_cannon','singularity_cannon','needle_thrower'];

// 金色裂盾标记截招时机，环绕碧剑标记这一次踏隙的还击目标。
const roundHues={broadhead:jade,longshaft:gold,bolt:silver,lead:stone,split:bronze,brass:gold,
  streak:ice,rush:jade,burst:ember,needle:lacquer,rotor:water,hot:ember};
function paintRound(s,key) {
  const p=roundHues[key];
  if (key==='broadhead' || key==='longshaft' || key==='bolt') {
    const short=key==='bolt', x=short?9:4, y=short?22:27;
    shaft(s,x,y,short?ink:timber,24-x,4);
    face(s,[x,y-1,x,y-6,x+6,y-10,x+6,y-6],p.b,2,metal);
    face(s,[x+1,y,x+6,y,x+9,y-6,x+5,y-5],p.dk,2,metal);
    stroke(s,[x+1,y-4,x+5,y-8],p.hi,1,2,MAT.SPARKLE);
    face(s,[15,9,28,3,23,16,20,12],p.md,3,metal);
    face(s,[15,9,28,3,20,12],p.lt,3,metal);
    stroke(s,[18,9,26,4],p.hi,1,3,MAT.SPARKLE);
    if (key==='longshaft') {
      spur(s,[6,15,14,7],gold);
      spur(s,[16,25,24,17],gold);
    }
  } else if (key==='lead' || key==='split') {
    const orb=(x,y,n,h)=>{
      face(s,[x-n,y-3,x-3,y-n,x+2,y-n,x+n,y-3,x+n,y+3,x+3,y+n,x-3,y+n,x-n,y+3],h.dk,3,metal);
      face(s,[x-n+1,y-3,x-3,y-n+1,x+2,y-n+1,x+n-1,y-3,x+n-2,y+2,x+1,y+n-3,x-4,y+n-4,x-n+1,y],h.b,3,metal);
      s.rect(x-3,y-4,4,3,h.hi,3,MAT.SPARKLE);
    };
    if (key==='lead') {
      shaft(s,5,25,ember,11,4);
      shaft(s,10,27,bronze,9,3);
      orb(19,12,9,silver);
    } else {
      orb(11,10,6,bronze);
      orb(21,21,6,gold);
      spur(s,[5,24,10,19],ember);
    }
  } else if (key==='needle') {
    for (let i=0;i<4;i++) {
      const point=(x,y)=>i===0?[x,y]:i===1?[31-y,x]:i===2?[31-x,31-y]:[y,31-x];
      stroke(s,[...point(5,13),...point(9,7),...point(13,5)],gold.b,3,1,metal);
      stroke(s,[...point(15,3),...point(15,11)],silver.lt,2,2,metal);
    }
    cut(s,16,16,4,ember);
  } else {
    const heavy=key==='hot'||key==='brass', light=key==='rush'||key==='streak';
    const x=heavy?8:11,y=31-x;
    if (light || key==='rotor') {
      shaft(s,4,23,p,10);
      if (key!=='streak') shaft(s,9,27,p,10);
    }
    face(s,[x-3,y-3,19,6,27,4,25,12,x+3,y+3],p.dk,2,metal);
    face(s,[x-3,y-3,19,6,26,4,x+1,y],p.lt,2,metal);
    stroke(s,[x-1,y-1,21,8],p.hi,2,2,MAT.SPARKLE);
    for (let i=0;i<(heavy?3:1);i++) {
      const a=x+i*4,b=y-i*4;
      stroke(s,[a-3,b-3,a+3,b+3],i===2?ember.b:bronze.b,3,3,metal);
      s.rect(a-2,b-3,2,2,gold.hi,3,MAT.SPARKLE);
    }
    if (key==='burst') {
      for(let i=0;i<3;i++) s.rect(4+i*4,20+i*3,2,3,ember.lt,1,metal);
    } else if (key==='hot') {
      stroke(s,[4,28,7,24],gold.lt,3,3,MAT.SPARKLE);
    }
  }
}

export function drawArmsGauge(ctx,sprites,gauge,x,y,width,height) {
  if (!gauge || !Number.isFinite(x) || !Number.isFinite(y)) return;
  const key=gauge.ready && gauge.kind==='broadhead'?'longshaft':gauge.kind;
  const spr=sprites?.items?.['round_'+key];
  if (!spr) return;
  const sx=Math.round(x+(x<width-44?24:-24)), sy=Math.round(Math.max(16,Math.min(height-16,y-14)));
  ctx.save();
  ctx.imageSmoothingEnabled=false;
  ctx.lineWidth=3;
  ctx.strokeStyle='#07121d';
  ctx.fillStyle='#101b2ad9';
  ctx.beginPath();ctx.arc(sx,sy,11,0,Math.PI*2);ctx.fill();ctx.stroke();
  ctx.strokeStyle=gauge.ready?'#ffe695':'#8de3d5';
  ctx.lineWidth=2;
  ctx.beginPath();ctx.arc(sx,sy,11,-Math.PI*.5,(2*gauge.fill-.5)*Math.PI);ctx.stroke();
  ctx.drawImage(spr,sx-9,sy-9,18,18);
  ctx.restore();
}

function focusMark(s, palette) {
  const edge = palette === ink ? silver : palette;
  face(s,[3,15,15,3,17,3,28,15,28,17,16,29,3,17],ink.dk,1,metal);
  face(s,[4,15,15,4,17,4,27,15,16,26],edge.md,1,metal);
  stroke(s,[5,15,15,5,18,5,23,10],edge.lt,2,1,metal);
  face(s,[7,15,16,7,25,16,16,25],ink.dk,2,metal);
  cut(s,16,16,7,palette);
}
export function drawFormGauge(ctx,sprites,gauge,x,y,width,height) {
  if (!gauge || !sprites?.items?.focus_empty || !Number.isFinite(x) || !Number.isFinite(y)) return;
  const {amount,filled,ready} = gauge;
  const cx = Math.max(26,Math.min(width-26,Math.round(x)));
  const cy = Math.round(y + (y<height-28 ? 17 : -19));
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  for(let i=0;i<amount;i++) {
    const step = i-(amount-1)/2;
    const icon = i>=filled ? 'focus_empty' : ready ? 'focus_ready' : 'focus_hit';
    const size = ready && i<filled ? 14 : 12;
    const top = cy - size/2 - Math.floor(Math.abs(step)*2);
    ctx.drawImage(sprites.items[icon], cx+step*10-size/2, top, size,size);
  }
  ctx.restore();
}

function opening(s) {
  face(s,[4,8,12,5,17,3,12,13,16,13,10,24,5,19],bronze.dk,1,metal);
  face(s,[5,8,12,5,15,4,10,13,14,14,9,21,6,18],gold.b,1,metal);
  stroke(s,[5,8,14,5,12,8,7,10,7,15],gold.lt,2,1,metal);
  s.line(5,8,13,5,gold.hi,1,metal);
  face(s,[21,5,27,8,26,19,21,25,15,28,19,18,16,17],bronze.dk,2,metal);
  face(s,[22,6,26,8,25,18,21,23,17,25,21,16,18,16],gold.b,2,metal);
  stroke(s,[22,7,19,14,23,15,20,21],gold.lt,2,2,metal);
  s.line(22,6,26,8,gold.hi,2,metal);
}
function riposte(s) {
  stroke(s,[16,27,22,25,26,20,27,14,24,18],jade.dk,4,1,metal);
  stroke(s,[16,26,22,24,25,20,26,16,23,18],jade.lt,2,1,metal);
  stroke(s,[5,15,7,10,11,6,17,5,13,8],jade.dk,4,1,metal);
  stroke(s,[5,15,7,10,11,6,16,5,13,8],jade.lt,2,1,metal);
  blade(s,12,19,15,3,ice);
  hilt(s,12,19,6,gold,jade);
}

function chevrons(s, p) {
  for (const x of [3,14]) {
    face(s,[x,4,x+6,5,x+14,15,x+13,18,x+5,27,x,27,x+6,16],p.dk,1,metal);
    face(s,[x+1,5,x+5,5,x+13,15,x+6,15],p.lt,1,metal);
    face(s,[x+6,16,x+13,16,x+5,25,x+2,26],p.b,1,metal);
    s.line(x+1,5,x+6,7,p.hi,1,metal);
    s.line(x+6,15,x+12,15,p.hi,1,metal);
    stroke(s,[x+6,17,x+1,26],p.dk,2,1,metal);
  }
}

export function drawDuelCue(ctx, sprites, en, drawY, dw, elapsed, netHints) {
  const ring = netHints?.parts?.[0] || en.bossPattern?.telegraph;
  const gate = sprites.items?.duel_gate;
  if (gate && ring?.shape === 'ring' && ring.timer > 0 && Number.isFinite(ring.angle)) {
    // 仅指示弹幕真实留空方向。客端旧协议没有缺口个数，至少保留首条安全通道。
    const count = Math.max(1,Math.min(4,ring.gapCount || 1));
    const r = ring.radius + 16 + Math.round(6*(1-ring.timer/ring.maxTimer));
    for (let i=0;i<count;i++) {
      const angle = ring.angle + i*Math.PI*2/count;
      ctx.save();
      ctx.translate(Math.round(ring.x + Math.cos(angle)*r),Math.round(ring.y + Math.sin(angle)*r));
      ctx.rotate(angle);
      ctx.drawImage(gate,-8,-8,16,16);
      ctx.restore();
    }
  }
  const key = cueFor(en,netHints);
  const mark=techniqueCue(en);
  if (mark && !key && sprites.items?.['forge_'+mark.art]) {
    ctx.save();
    ctx.translate(Math.round(en.x),Math.round(drawY-7));
    ctx.globalAlpha=Math.min(1,mark.life*4);
    ctx.drawImage(sprites.items['forge_'+mark.art],-8,-8,16,16);
    if (mark.art==='brand') {
      // 暖色弧内重击不会破印。绕到弧外后开火。
      ctx.strokeStyle='#ffd787';
      ctx.lineWidth=2;
      ctx.beginPath();
      ctx.arc(0,en.y-drawY+7,23,mark.angle-Math.PI/8,mark.angle+Math.PI/8);
      ctx.stroke();
    }
    ctx.restore();
  }
  if (!key || !sprites.items?.[key]) return;
  const x = Math.round(en.x + dw * 0.36);
  const y = Math.round(drawY - 13 + Math.sin(elapsed*10)*1.5);
  ctx.drawImage(sprites.items[key],x,y,16,16);
}

// 锻印图谱也用作场上的护弧、入射方位、余火与裂缝指示。
const temperArt={
  ward(s) {
    face(s,[4,8,16,3,28,8,25,20,16,29,7,20],timber.dk,1,organic);
    face(s,[5,8,16,4,27,8,24,19,16,27,8,19],jade.md,1,organic);
    face(s,[5,8,16,4,16,26,8,18],jade.b,1,organic);
    stroke(s,[5,9,16,4,26,8],gold.lt,2,1,metal);
    stroke(s,[6,10,16,6,25,9],bronze.b,1,1,metal);
    stroke(s,[8,12,12,19,16,23,16,8],leaf.hi,2,2,organic);
    stroke(s,[16,20,21,16,23,11],leaf.lt,2,2,organic);
    cut(s,16,13,3,gold);
  },
  edge(s) {
    face(s,[3,8,13,8,22,11,29,16,21,22,12,25,4,24,13,21,18,16,13,12],water.md,1,metal);
    face(s,[4,8,13,8,22,11,29,16,18,16,12,11],ice.lt,1,metal);
    face(s,[5,24,14,21,19,16,27,16,20,20,13,23],ice.b,1,metal);
    stroke(s,[4,8,12,8,21,11,28,15],ice.hi,1,2,metal);
    stroke(s,[10,12,15,16,11,20],jade.lt,2,2,metal);
    cut(s,7,16,3,gold);
  },
  ember(s) {
    face(s,[4,20,7,10,10,15,16,3,17,10,22,7,22,15,26,11,28,20,23,27,14,29,6,25],lacquer.md,1,organic);
    face(s,[5,20,7,12,10,16,16,4,16,13,21,8,20,18,26,13,26,20,21,26,14,27,8,24],ember.b,1,organic);
    face(s,[8,19,11,21,15,10,18,17,21,15,23,21,17,27,11,25],gold.lt,2,organic);
    stroke(s,[8,22,12,24,17,22,19,19],gold.hi,2,2,organic);
    cut(s,15,21,4,lacquer);
    cut(s,15,21,2,gold);
  },
  brand(s) {
    face(s,[4,12,15,4,28,13,26,21,17,28,6,23],lacquer.dk,1,metal);
    stroke(s,[5,13,15,5,26,13,25,20,17,26,7,22,5,13],bronze.b,3,1,metal);
    stroke(s,[5,13,15,5,26,13],gold.lt,2,1,metal);
    stroke(s,[8,15,13,11,21,14,21,19,16,22,11,18],ember.b,2,2);
    stroke(s,[12,4,15,11,19,17,18,22,21,27],gold.hi,2,2,metal);
    cut(s,16,16,4,ember); cut(s,16,16,2,gold);
    rivet(s,7,20,gold); rivet(s,25,16,gold);
  },
  arc(s) {
    stroke(s,[6,22,10,13,16,17,21,7,25,11],water.b,5,1,metal);
    stroke(s,[6,22,10,12,16,16,21,6,25,10],ice.hi,2,1,metal);
    stroke(s,[12,24,20,21,21,16],jade.lt,2,2,metal);
    for (const [x,y] of [[7,23],[24,9]]) {
      cut(s,x,y,5,water); cut(s,x,y,3,ice);
      rivet(s,x,y,gold);
    }
  },
  wing(s) {
    blade(s,11,21,17,2,jade);
    stroke(s,[10,17,15,12,20,9],ice.hi,1,2,metal);
    hilt(s,11,21,6,gold,ice);
    cut(s,17,15,2,jade);
  },
  triad(s) {
    blade(s,6,18,13,2,jade);
    blade(s,15,27,13,2,jade);
    blade(s,11,21,17,3,ice);
    hilt(s,11,21,5,gold,jade);
    stroke(s,[5,12,10,7],gold.lt,1);
    stroke(s,[21,26,26,21],gold.b,1);
  },
  thunder(s) {
    face(s,[4,16,9,8,21,6,27,12,26,18,19,23,10,22],violet.dk,1,metal);
    face(s,[4,14,9,8,18,6,13,14,7,18],violet.b,1,metal);
    face(s,[6,12,9,8,15,7,9,14],ice.lt,1,metal);
    stroke(s,[4,15,8,9,14,6,17,6],ice.hi,2,1,metal);
    stroke(s,[19,7,26,12],violet.lt,1,1,metal);
    stroke(s,[4,14,8,20,13,19,19,13,24,12,28,17],gold.b,3,2,metal);
    stroke(s,[4,13,8,19,12,18,19,12],gold.hi,1,2,metal);
    stroke(s,[19,12,24,11,28,16],bronze.b,1,2,metal);
    face(s,[15,4,22,3,16,13,21,13,10,29,13,18,9,18],violet.b,2,metal);
    face(s,[16,5,20,4,14,14,19,14,11,27,15,16,11,16],ice.lt,2,metal);
    stroke(s,[19,5,13,15,18,15,12,24],ice.hi,1,2,metal);
    cut(s,8,10,3,gold); rivet(s,26,20,bronze);
  },
  lunar(s) {
    face(s,[15,3,9,12,11,19,18,22,27,16,24,24,17,28,8,26,3,19,4,10,9,5],water.md,1,metal);
    face(s,[13,5,7,12,9,19,16,24,23,22,18,26,9,24,5,18,6,10],ice.b,1,metal);
    stroke(s,[13,4,7,8,4,15,5,20,9,24],ice.hi,2,1,metal);
    stroke(s,[10,11,10,17,15,22,22,21,26,18],silver.lt,1,1,metal);
    cut(s,20,12,7,bronze); cut(s,20,12,5,ice);
    stroke(s,[16,12,24,12],ice.hi,1,3,metal);
    s.line(20,5,20,17,gold.hi,3,metal); rivet(s,12,23,gold);
  },
  prism(s) {
    stroke(s,[6,6,18,7,26,14,26,20,19,26,11,25],jade.md,3,1,metal);
    stroke(s,[6,5,18,6,26,13],jade.hi,1,1,metal);
    face(s,[8,5,14,3,11,7,14,10],gold.lt,2,metal);
    face(s,[8,24,15,21,13,25,15,28],gold.b,2,metal);
    face(s,[5,17,14,10,23,14,16,22,8,21],water.dk,2,metal);
    face(s,[5,16,14,9,22,13,14,19,8,20],jade.b,2,metal);
    face(s,[5,16,14,9,19,12,11,15],ice.lt,2,metal);
    stroke(s,[6,15,14,9,20,12],ice.hi,1,2,metal);
    cut(s,14,15,3,jade); cut(s,26,16,3,gold);
  },
  fault(s) {
    for (const d of [1,-1]) for (const a of [1,-1]) {
      const x=16+10*d,y=16+10*a;
      face(s,[x,y,x-7*d,y+1*a,16,16,x+1*d,y-7*a],violet.md,1,metal);
      stroke(s,[x-6*d,y,16,16,x,y-6*a],a===-1?violet.lt:violet.b,2,1,metal);
      s.line(x,y,16,16,violet.hi,2,metal);
    }
    cut(s,16,16,6,ink);
    cut(s,16,16,5,violet);
    cut(s,16,16,2,ice);
  },
};

// 祭器与对应灵核共享材质，但轮廓在武库小格中也应能区分。
const bossRelics={
  boss_summon_bronze(s) {
    stroke(s,[12,10,12,5,15,3,18,3,20,5,20,10],bronze.b,3,1,metal);
    stroke(s,[11,8,11,5,14,3,18,3],gold.lt,1,1,metal);
    face(s,[5,24,8,18,9,10,12,8,20,8,23,10,24,18,27,24],bronze.dk,1,metal);
    face(s,[5,23,9,18,10,10,13,8,18,8,21,11,22,18,25,23],bronze.b,1,metal);
    face(s,[7,22,10,17,11,10,14,8,16,8,14,15,13,20],gold.lt,1,metal);
    stroke(s,[8,12,15,10,23,12],bronze.md,2,2,metal);
    stroke(s,[9,11,15,9,21,10],gold.hi,1,2,metal);
    for(const x of [5,22]) plate(s,x,20,5,4,bronze);
    stroke(s,[5,23,13,21,20,21,27,24],gold.b,3,2,metal);
    stroke(s,[4,22,12,20,19,20],gold.hi,1,2,metal);
    stroke(s,[6,24,12,25,21,25,26,24],ink.dk,2,2,metal);
    cut(s,16,26,2,gold);
    cut(s,16,16,5,bronze);cut(s,16,16,3,jade);
    rivet(s,9,17,gold);rivet(s,22,17,bronze);
  },
  boss_summon_frost(s) {
    face(s,[3,24,10,21,15,15,16,7,21,5,28,12,25,20,18,25,8,26],water.dk,1,metal);
    face(s,[3,24,11,20,16,14,17,7,22,6,27,11,23,18,17,23,8,25],silver.b,1,metal);
    face(s,[4,24,11,20,16,14,17,7,22,7,18,16,12,21],ice.hi,1,metal);
    stroke(s,[7,24,16,21,20,16,22,10],ice.lt,2,1,metal);
    stroke(s,[13,18,16,22,19,23],bronze.md,3,2,metal);
    stroke(s,[13,17,15,20,18,22],gold.lt,1,2,metal);
    stroke(s,[15,5,21,7,26,12,27,16],gold.b,4,2,metal);
    stroke(s,[15,4,21,6,26,11],gold.hi,1,2,metal);
    face(s,[16,5,23,5,28,10,28,14,22,9],water.dk,2,metal);
    stroke(s,[18,5,24,6,28,10],ice.lt,1,2,metal);
    cut(s,21,14,3,water);
    cut(s,11,9,3,ice);cut(s,6,15,2,ice);
  },
  boss_summon_dragon(s) {
    stroke(s,[10,16,10,9],gold.b,2);
    stroke(s,[20,16,20,7],gold.b,2);
    stroke(s,[15,16,15,5],lacquer.b,2);
    stroke(s,[10,9,7,6,9,4],ice.lt,2);
    stroke(s,[15,6,18,3,22,3],violet.lt,2);
    for (const x of [8,20]) plate(s,x,23,5,5,bronze);
    for (const sign of [-1,1]) {
      stroke(s,[16+8*sign,21,16+12*sign,18,16+12*sign,13],bronze.b,3,1,metal);
      rivet(s,16+12*sign,13,gold);
    }
    face(s,[6,16,10,12,22,12,26,16,24,23,20,26,12,26,8,23],violet.dk,1,metal);
    face(s,[7,15,11,12,19,12,22,16,19,21,9,22],violet.b,1,metal);
    stroke(s,[7,15,10,13,22,13,25,15],gold.b,2,2,metal);
    stroke(s,[7,15,10,12,19,12],gold.hi,1,2,metal);
    stroke(s,[7,18,12,22,19,23,24,20],bronze.lt,2,2,metal);
    cut(s,16,20,5,bronze);cut(s,16,20,3,lacquer);
    for(const x of [10,15,20]) s.rect(x-1,x===10?8:x===15?5:6,2,2,ember.hi,2,MAT.SPARKLE);
  },
  boss_core_bronze(s) {
    face(s,[6,10,15,5,25,9,28,18,19,27,12,27,4,18],bronze.dk,1,metal);
    face(s,[5,10,15,5,24,9,20,13,9,18,5,17],gold.lt,1,metal);
    cut(s,16,16,10,bronze);cut(s,16,16,8,jade);
    for (const k of [-1,1]) {
      const x=16+10*k;
      face(s,[x,16,x+2*k,6,x-4*k,11,x-4*k,16],bronze.b,2,metal);
      stroke(s,[x+2*k,6,x-4*k,11],gold.hi,1,2,metal);
      stroke(s,[x+k,17,x-3*k,22,16+3*k,25],gold.b,2,2,metal);
      rivet(s,x,18,bronze);
    }
    cut(s,16,16,5,ink);cut(s,16,16,3,gold);
    stroke(s,[14,14,16,12,18,14],gold.hi,1,3,metal);
  },
  boss_core_frost(s) {
    for(let i=0;i<6;i++) {
      const a=i*Math.PI/3, c=Math.cos(a),t=Math.sin(a);
      const pt=(n,m)=>[16+Math.round(n*t+m*c),16-Math.round(n*c-m*t)];
      face(s,[...pt(13,0),...pt(7,-4),...pt(1,0),...pt(7,4)],i===2||i===3?water.md:water.b,1,metal);
      face(s,[...pt(13,0),...pt(7,-4),...pt(3,0)],i===2||i===3?ice.b:ice.lt,1,metal);
      stroke(s,[...pt(12,0),...pt(6,0)],i>1&&i<4?ice.lt:ice.hi,1,2,metal);
    }
    cut(s,16,16,7,ice);cut(s,16,16,5,water);cut(s,16,16,3,ice);
    s.line(15,13,15,18,ice.hi,3,MAT.SPARKLE);
    s.line(13,15,18,15,ice.hi,3,MAT.SPARKLE);
  },
  boss_core_dragon(s) {
    face(s,[5,8,14,3,25,8,27,14,24,21,16,28,8,21,4,14],violet.dk,1,metal);
    face(s,[5,8,14,3,25,8,15,15,8,18,4,14],violet.b,1,metal);
    stroke(s,[4,11,6,8,14,3,23,7],violet.hi,2,1,metal);
    for(const k of [-1,1]) {
      const x=16+10*k;
      face(s,[x+2*k,6,x-2*k,15,16+3*k,17,16+4*k,10],k<0?gold.lt:bronze.b,2,metal);
      stroke(s,[x,16,x-3*k,20,16,26],k<0?gold.lt:bronze.b,2,2,metal);
    }
    cut(s,16,14,7,ink);cut(s,16,14,6,lacquer);cut(s,16,14,4,ember);
    s.line(16,11,16,17,ink.dk,3,metal,2);s.px(14,12,gold.hi,3,MAT.SPARKLE);
  },
  boss_talisman(s) {
    face(s,[4,24,9,11,11,4,25,7,23,17,18,28],lacquer.md,1,metal);
    face(s,[5,23,10,10,11,5,23,7,22,15,17,26],gold.b,1);
    face(s,[6,21,10,10,11,5,21,7,18,15],gold.lt,1);
    stroke(s,[11,5,23,7],gold.hi,2);
    stroke(s,[11,9,21,11,14,13,18,16,10,18,14,21,19,18],lacquer.b,2,2);
    stroke(s,[16,8,12,21],lacquer.md,1,2);
    stroke(s,[7,23,15,25,22,24,26,21],lacquer.b,2,2);
    cut(s,21,22,4,lacquer);cut(s,21,22,2,gold);
  },
};

// 剑托采用与人物相同的两倍材质密度。地表自用与同伴共用一套三阶剑形。
function flightBlade(s,tier) {
  const base=tier===2?gold:tier===1?violet:jade;
  const rim=tier===2?ember:tier===1?jade:water;
  const steel=tier===2?bronze:silver;
  plate(s,4,8,29,9,bronze);
  s.rect(4,8,27,4,gold.lt,2,metal);
  s.rect(4,8,17,2,gold.hi,2,metal);
  for(let i=12;i<=22;i+=5) stroke(s,[i,10,i-2,13],bronze.md,2,2,metal);
  face(s,[26,8,57,8,64,6,83,9,94,12,83,15,69,16,53,15,26,16],steel.dk,1,metal);
  face(s,[27,8,55,8,63,6,82,9,93,12,28,12],steel.b,1,metal);
  face(s,[29,10,59,10,68,8,86,11,58,14,28,13],base.b,2,metal);
  stroke(s,[28,8,53,8],steel.hi,2,2,metal);
  stroke(s,[54,8,63,6,82,9,90,11],steel.lt,1,2,metal);
  stroke(s,[32,10,53,10],base.hi,2,2,metal);
  stroke(s,[54,10,65,9,82,11],base.lt,1,2,metal);
  stroke(s,[27,14,49,14,61,13,78,13],rim.md,1,2,metal);
  face(s,[52,15,68,12,90,12,73,16],ink.b,2,metal);
  cut(s,6,12,4,gold);cut(s,6,12,2,base);
  stroke(s,[3,11,6,8,9,11],gold.hi,1,3,metal);
  for (const side of [-1,1]) {
    face(s,[20,12+side*4,16,12+side*9,26,12+side*7,37,12+side*2,26,12],steel.dk,2,metal);
    stroke(s,[18,12+side*8,24,12+side*6,33,12+side*2],side<0?gold.lt:bronze.b,3,2,metal);
    stroke(s,[18,11+side*8,24,11+side*6,34,11+side*2],side<0?gold.hi:bronze.lt,2,2,metal);
    if (side<0) face(s,[14,4,21,3,38,8,20,8],gold.lt,2,metal);
    if (!tier) {
      stroke(s,[54,12+side*5,64,12+side*7,77,12+side*5],side<0?base.b:ink.b,3,2,metal);
    }
    if (tier) {
      stroke(s,[39,12+side*6,51,12+side*6,61,12+side*9,74,12+side*7],side<0?base.b:base.dk,3,2,metal);
      if (tier===2) {
        face(s,[41,12+side*6,34,12+side*10,50,12+side*7],side<0?gold.lt:bronze.lt,2,metal);
        plate(s,60,10+side*8,5,4,side<0?base:bronze);
      }
    }
  }
  cut(s,25,12,6,gold); cut(s,25,12,4,base);
  cut(s,39,12,3,steel); cut(s,39,12,2,base);
}

export function drawFlightBlade(ctx,sprites,actor,x,y,angle) {
  const id=actor.realm>=6?'flight_crown':actor.realm===5?'flight_violet':'flight_jade';
  const blade=sprites?.props?.[id];
  if (!blade) return false;
  ctx.save();
  ctx.translate(Math.round(x),Math.round(y));
  ctx.rotate(angle);
  ctx.imageSmoothingEnabled=false;
  ctx.drawImage(blade,-24,-6,48,13);
  ctx.restore();
  return true;
}

export function registerArmoryArt(bank) {
  registerSpoilArt(bank);
  registerScrollArt(bank);
  for(const key of Object.keys(roundHues)) bank.items['round_'+key]=art(32,32,s=>paintRound(s,key),'icon32');
  bank.props??={};
  for (const [tier,id] of ['flight_jade','flight_violet','flight_crown'].entries()) {
    bank.props[id]=art(96,26,s=>flightBlade(s,tier));
  }
  for (const [id,paint] of Object.entries(bossRelics)) bank.items[id]=art(32,32,paint,'icon32');
  for (const [name,paint] of Object.entries(temperArt)) bank.items['forge_'+name]=art(32,32,paint,'icon32');
  for (const [name,palette] of [['empty',ink],['hit',jade],['ready',gold]]) {
    bank.items['focus_'+name] = art(32,32,s => focusMark(s,palette),'icon32');
  }
  bank.items.duel_step = art(32,32,s => chevrons(s,gold),'icon32');
  bank.items.duel_gate = art(32,32,s => chevrons(s,jade),'icon32');
  bank.items.duel_opening = art(32,32,opening,'icon32');
  bank.items.duel_riposte = art(32,32,riposte,'icon32');
  for (const [id, paint] of Object.entries(ICONS)) {
    bank.items[id] = art(32, 32, paint, 'icon32');
    bank.items[id]._grip = ['moon_guard','crescent_ring','dragon_prism','silk_net','caltrop','orbital_beacon'].includes(id)
      ? [16, 16, 0] : [8, 24, Math.PI / 4];
  }
  for (const id of [...cannons, ...firearms]) {
    const paint = cannons.includes(id) ? launcher : gun;
    bank.items[id] = art(32, 32, s => paint(s, id), 'icon32');
    bank.items[id]._grip = [10, 20, 0];
  }
}

// 世界中的手位与弹道同取自图谱，远端角色仅需武器编号和攻击进度。
export function drawArsenalGrip(ctx, sprites, w, aim, t, combo, elapsed, anchorDx = 0) {
  const spr = sprites?.items?.[w.id];
  if (!spr?._grip || !w.pattern) return false;
  const [x, y, rotation] = spr._grip;
  const hand = w.type === 'melee', jab = w.pattern === 'spear_thrust', stationary = w.id === 'riot_shield_baton';
  const phase = Math.max(0, Math.min(1, t / 0.62));
  const reach = Math.sin(phase * Math.PI);
  const swing = hand && !jab && !stationary ? (combo === 1 ? -1 : 1) * Math.sin(phase * 2 * Math.PI) * -1.28 : 0;
  const bowReach=w.id==='horn_longbow' ? Math.max(5,8-anchorDx*Math.cos(aim)) : 0;
  const kick = hand ? reach * (jab ? 14 : 4) : bowReach-reach*3;
  const side = Math.cos(aim) < 0 ? -1 : 1;
  const factor = jab ? 1.1 : hand ? 0.87 : w.type === 'magic' || w.id==='horn_longbow' ? 0.7 : 0.8;
  ctx.save();
  if (w.pattern === 'frost_orbit' || w.pattern === 'prism_split') {
    // 法器悬于伸出的手外侧，向上瞄准与正面待机时也避开面部。
    const edge = Math.sign(anchorDx || side) * 16;
    ctx.translate(edge - anchorDx + reach * Math.cos(aim) * 3, Math.sin(elapsed * 3) * 1.8 + reach * Math.sin(aim) * 4);
    ctx.rotate(elapsed * 1.45 + reach * 1.35);
  } else {
    ctx.rotate(aim + swing);
    ctx.translate(kick, 0);
    if (!hand && rotation === 0 && side === -1) ctx.scale(1, -1);
  }
  ctx.imageSmoothingEnabled = false;
  ctx.rotate(rotation);
  ctx.drawImage(spr, -x * factor, -y * factor, 32 * factor, 32 * factor);
  ctx.restore();
  return true;
}

function drawTechnique(ctx,sprites,pr) {
  const icon=sprites?.items?.['forge_'+pr.art];
  const angle=pr.zone?pr.angle:Math.atan2(pr.vy,pr.vx);
  const phase=pr.maxLife?Math.max(0,Math.min(1,pr.life/pr.maxLife)):1;
  ctx.save();
  ctx.imageSmoothingEnabled=false;
  ctx.strokeStyle=pr.color;
  ctx.lineWidth=1.5;
  ctx.translate(Math.round(pr.x),Math.round(pr.y));
  const arc=(r,start,end)=>{
    ctx.beginPath();
    ctx.arc(0,0,r,start,end);
    ctx.stroke();
  };
  const slash=(x,y,toX,toY)=>{
    ctx.beginPath();
    ctx.moveTo(x,y);
    ctx.lineTo(toX,toY);
    ctx.stroke();
  };
  if (pr.art==='ward') {
    ctx.rotate(angle);
    ctx.globalAlpha=Math.min(1,phase*3);
    ctx.lineWidth=2.5;
    arc(62,-1.24,1.24);
    ctx.lineWidth=1;
    arc(58,-1.24*phase,1.24*phase);
    if (icon) for(let i=0;i<pr.capacity;i++) {
      const a=(i-(pr.capacity-1)*0.5)*0.48;
      ctx.drawImage(icon,Math.round(60*Math.cos(a))-8,Math.round(60*Math.sin(a))-8,16,16);
    }
  } else if (pr.art==='ember') {
    ctx.globalAlpha=0.65;
    arc(pr.radius,0,Math.PI*2);
    arc(pr.radius*(1-phase),0,Math.PI*2);
    ctx.globalAlpha=1;
    if (icon) ctx.drawImage(icon,-12,-12,24,24);
  } else if (pr.zone==='fault_line') {
    ctx.rotate(angle);
    ctx.setLineDash([5,5]);
    slash(-pr.radius,0,pr.radius,0);
    ctx.setLineDash([]);
    ctx.lineWidth=3;
    for (const sign of [-1,1]) slash(pr.radius*sign,0,pr.radius*phase*sign,0);
    if (icon) ctx.drawImage(icon,-10,-10,20,20);
  } else if (pr.art==='link') {
    const x=pr.originX-pr.x,y=pr.originY-pr.y;
    ctx.lineWidth=3;
    slash(x,y,x*0.44-3,y*0.44+4);
    slash(x*0.44-3,y*0.44+4,0,0);
    ctx.strokeStyle='#f0ffff';
    ctx.lineWidth=1;
    slash(x,y,0,0);
  } else {
    ctx.rotate(angle);
    const blade=pr.art==='triad'||pr.art==='cut'||pr.art==='fault';
    ctx.globalAlpha=0.72;
    ctx.lineWidth=blade?3:2;
    slash(-17,0,-3,0);
    ctx.globalAlpha=1;
    if (blade) {
      const spr=pr.art==='triad'?sprites?.items?.forge_wing:sprites?.items?.[pr.weaponId];
      ctx.rotate(Math.PI/4);
      if (spr) ctx.drawImage(spr,-10,-10,20,20);
    } else if (icon) {
      const r=pr.art==='edge'?13:6;
      ctx.drawImage(icon,-r,-r,r*2,r*2);
    }
  }
  ctx.restore();
}

export function drawFieldShot(ctx, sprites, pr, elapsed) {
  if (pr.delay > 0) return true;
  if (pr.round && pr.from==='player' && !pr.reflected) {
    const spr=sprites?.items?.['round_'+pr.round];
    if (!spr) return false;
    const big=pr.round==='longshaft' || pr.round==='broadhead';
    const size=big?22:pr.round==='bolt'?17:pr.round==='lead'||pr.round==='hot'?15:12;
    ctx.save();
    ctx.imageSmoothingEnabled=false;
    ctx.translate(Math.round(pr.x),Math.round(pr.y));
    ctx.rotate(Math.atan2(pr.vy,pr.vx)+Math.PI/4);
    if (pr.round==='split') ctx.drawImage(spr,4,3,14,14,-5,-5,10,10);
    else ctx.drawImage(spr,-Math.floor(size/2),-Math.floor(size/2),size,size);
    ctx.restore();
    return true;
  }
  if (pr.art && pr.from==='player' && !pr.isRemote) {
    drawTechnique(ctx,sprites,pr);
    return true;
  }
  if (pr.move==='prism_shard' && (pr.focus || pr.returning) && sprites?.items?.forge_prism) {
    ctx.save();
    ctx.translate(Math.round(pr.x),Math.round(pr.y));
    ctx.rotate(Math.atan2(pr.vy,pr.vx)+Math.PI);
    ctx.drawImage(sprites.items.forge_prism,-9,-9,18,18);
    ctx.restore();
    return true;
  }
  const circle = pr.move === 'crescent_return' || pr.move === 'frost_orbit';
  if (!circle && !pr.zone) return false;
  const spr = sprites?.items?.[pr.moonWard?'forge_lunar':pr.sideBolt?'forge_thunder':pr.weaponId];
  const ring = (x,y,r,alpha) => {
    ctx.globalAlpha = alpha;
    ctx.beginPath();
    ctx.arc(x,y,r,0,Math.PI*2);
    ctx.stroke();
  };
  ctx.save();
  ctx.strokeStyle = pr.color || '#e8bd72';
  ctx.lineWidth = 1.5;
  if (circle) {
    ctx.translate(pr.x, pr.y);
    ctx.rotate(elapsed * (pr.returning ? -17 : 17));
    ring(0,0,11,0.4);
    ctx.globalAlpha = 1;
    if (spr) ctx.drawImage(spr,-11,-11,22,22);
  } else if (pr.landing > 0) {
    const t = 1 - pr.landing / pr.travel, z = 4*t*(1-t)*54;
    ring(pr.targetX,pr.targetY,pr.splash || 40,0.4);
    ring(pr.x,pr.y,5,0.35);
    ctx.translate(pr.x,pr.y-z);
    ctx.rotate(t*Math.PI*2);
    ctx.globalAlpha = 1;
    if (spr && (pr.zone === 'snare_net' || pr.zone === 'fire_trap')) ctx.drawImage(spr,-8,-8,16,16);
    else {
      ctx.fillStyle = pr.color || '#fcd34d';
      ctx.beginPath();
      ctx.arc(0,0,5,0,Math.PI*2);
      ctx.fill();
    }
  } else {
    const trap = pr.zone === 'fire_trap', snare = pr.zone === 'snare_net';
    const radius = trap ? 44 : pr.splash || 66;
    ctx.translate(pr.x,pr.y);
    ring(0,0,radius,0.58);
    if (trap || snare) {
      ctx.globalAlpha = trap ? 0.9 : Math.min(0.37,pr.life);
      const size = trap ? 22 : radius * 1.85;
      if (spr) ctx.drawImage(spr,-size/2,-size/2,size,size);
    } else {
      ctx.rotate(elapsed * 4);
      ring(0,0,radius * Math.min(1,pr.life * 1.6),0.92);
      for (let i=0;i<6;i++) {
        ctx.rotate(Math.PI/3);
        ctx.beginPath();
        ctx.moveTo(radius-9,0); ctx.lineTo(radius+3,0); ctx.stroke();
      }
      if (spr && pr.zone === 'storm_seal') ctx.drawImage(spr,-11,-11,22,22);
    }
  }
  ctx.restore();
  return true;
}

// 武库三拍图取用实战的招式、敌人和当前衣装。展示站位与方向，不运行模拟或发放战果。
const beats={
  thunder_standard:['瞄准 · 压住中线','引雷 · 由近及远','锻印 · 末雷分两翼'],
  moon_guard:['展印 · 三月绕身','迎击 · 寒月拦弹','极诣 · 原路反射'],
  dragon_prism:['起手 · 对准前排','折射 · 五棱分飞','锻印 · 两翼回刺'],
  wood_sword:['起手 · 面向来弹','第三剑 · 张开护弧','挡弹 · 留意两侧'],
  steel_sword:['贴身 · 连斩两次','收招 · 剑气离刃','贯穿 · 对齐后排'],
  flame_blade:['首击 · 点燃','第三剑 · 种火','延迟 · 引燃周围'],
  rune_pistol:['第一枪 · 烙印','移步 · 绕出金弧','第二枪 · 破印'],
  spirit_rifle:['首击 · 留下电极','换靶 · 选中另一敌','回流 · 穿过连线'],
  flying_sword:['放剑 · 三路起势','分翼 · 夹击两侧','合击 · 交于准星'],
  quantum_saber:['瞄准 · 敌群中线','钉落点 · 延迟横斩','截击 · 扫过两翼'],
};
function paintShootingLesson(id,frame,stage) {
  const {ctx,sprites,hero,image,enemy,path,arc}=stage;
  const art=SHOOTING_ARTS[id], i=frame, final=i===2;
  const gold='#ffd284', mint='#7fdfd6', grey='#73a4b5', red='#fb987a';
  const y=id==='tactical_smg'?[66,48,23][i]:46;
  const ay=id==='chukonu_crossbow'?[22,44,70][i]:id==='flintlock_duals' && !final?23:46;
  const a=Math.atan2(ay-y,143);
  image(hero||sprites.units?.player,33,y,40);
  image(sprites.items[id],id==='horn_longbow'?56:51,y,28,a+(id==='horn_longbow'?Math.PI/4:0));
  const shot=(x,y,key=art.kind,size=21,r=0)=>image(sprites.items['round_'+key],x,y,size,r+Math.PI/4);
  const hint=(x0,y0,x1,y1,color=grey)=>{
    ctx.setLineDash([5,4]);path(x0,y0,x1,y1,color,1.5);ctx.setLineDash([]);
  };
  const lock=(x,y,r=22,c=mint)=>{
    for(let k=0;k<4;k++) arc(x,y,r,k*1.57+.28,k*1.57+1.26,c);
  };
  const impact=(x,y,c=gold)=>{
    for(let k=0;k<6;k++){
      const a=k*Math.PI/3+.25,u=Math.cos(a),v=Math.sin(a);
      path(x+9*u,y+9*v,x+19*u,y+19*v,c);
    }
  };
  const charge=(n,max=1,key=art.kind)=>{
    shot(96,22,key,21);
    arc(96,22,14,0,2*Math.PI,'#2d5264');
    arc(96,22,14,-Math.PI*.5,2*Math.PI*n/max-Math.PI*.5,n===max?gold:mint);
  };
  if (id==='horn_longbow') {
    for (const x of [135,179,222]) {
      enemy(x,46,38);
      if (final) impact(x,46);
    }
    if (i===1) charge(1,1,'longshaft');
    hint(66,46,final?235:140,46,final?gold:mint);
    shot([92,76,244][i],46,i?'longshaft':'broadhead',i?25:20);
  } else if (id==='chukonu_crossbow') {
    for (let j=0;j<3;j++) {
      const ey=22+23*j;
      enemy(208,ey,29);
      if (j>i) continue;
      hint(61,y,201,ey,j===i?mint:grey);
      shot(160-j*23,Math.round(y+(ey-y)*(1-j*.2)*.68),'bolt',19,Math.atan2(ey-y,146));
    }
    image(sprites.items.round_needle,237,ay,17);
    if (i) path(236,ay-19,236,ay-12,gold);
  } else if (id==='matchlock_musket') {
    const x=[167,112,120][i];
    enemy(x,y,45);
    enemy(x+53,y);
    hint(61,78,129,78);
    path(128,71,128,81,grey);
    if (i) charge(1);
    path(68,46,final?180:i?97:190,46,i?gold:grey);
    shot(final?164:i?86:139,46,'lead');
    if (final) {
      impact(120,y);
      image(sprites.items.duel_opening,122,15,23);
    }
  } else if (id==='flintlock_duals') {
    enemy(196,ay);
    if (!final) enemy(196,67);
    for (const sign of [-1,1]) {
      const ey=sign===1 && !final ? 67 : ay;
      if (!i && sign===1) continue;
      hint(55,y+8*sign,193,ey,sign>0?gold:mint);
      image(sprites.items.round_lead,127,Math.round((ey+y+sign*8)/2),14,Math.PI/4+a);
    }
    if(final) impact(195,ay);
  } else if (id==='anti_materiel_sniper') {
    const x=[192,182,172][i];
    enemy(x,y,44);
    enemy(222,y);
    path(66,y,final?241:x,y,final?gold:red,final?3:1);
    if (!final) charge(i+1,2);
    lock(x,y,i?21:29,i?gold:red);
    if(final) impact(x,y);
  } else if (id==='assault_carbine') {
    enemy(170,46,44);enemy(220,46);
    for(let n=0;n<3;n++) {
      if(n<=i) image(sprites.items.focus_ready,159+n*11,15,12);
      else shot(117-(n-i)*26,46);
    }
    hint(68,46,final?218:168,46);
    if(final) { impact(169,46); shot(206,46,'hot',21); }
  } else {
    const walk=id==='tactical_smg', rotary=id==='rotary_minigun';
    enemy(205,46,44);
    if (rotary && final) enemy(239,46);
    if (walk) {
      hint(9,68,9,18,mint);
      path(6,24,9,18,mint); path(12,24,9,18,mint);
    }
    const n=walk?[0,.5,1][i]:[.2,.6,1][i];
    if (n) charge(n,1,rotary && final?'hot':art.kind);
    const count=rotary?4:i+2;
    for(let j=0;j<count;j++) {
      const dy=rotary?10*(j%2-.5):final?0:19*(j-(count-1)/2);
      const end=rotary && final && j===3 ? 241:191;
      const x=80+j*31;
      const key=rotary && end===241?'hot':walk && final?'rush':art.kind;
      const angle=Math.atan2(46+dy-y,140);
      path(65,y,end,46+dy,final?gold:grey,1);
      shot(x,y+(46+dy-y)*(x-65)/(end-65),key,19,angle);
    }
    if (final) impact(202,46);
  }
}

export function drawTechniqueLesson(host,sprites,hero,source,id,learned) {
  host.replaceChildren();
  const artSpec=SHOOTING_ARTS[id];
  if (!sprites || !(beats[id] || artSpec)) { host.hidden=true; return; }
  host.hidden=false;
  const target=sprites.units?.[source] || sprites.units?.zombie;
  for (let i=0;i<3;i++) {
    const col=document.createElement('div');
    col.className='temper-timing';
    const caption=document.createElement('b');
    caption.textContent=(artSpec?.beats || beats[id])[i];
    const canvas=document.createElement('canvas');
    canvas.width=520; canvas.height=184;
    canvas.setAttribute('aria-hidden','true');
    col.append(canvas,caption);
    host.appendChild(col);
    const ctx=canvas.getContext('2d');
    if (!ctx) continue;
    ctx.scale(2,2);
    ctx.imageSmoothingEnabled=false;
    const image=(spr,x,y,h=40,a=0)=>{
      if (!spr || !spr.height) return;
      const w=Math.round(h*spr.width/spr.height);
      ctx.save(); ctx.translate(x,y); ctx.rotate(a);
      ctx.drawImage(spr,Math.round(-w/2),Math.round(-h/2),w,h); ctx.restore();
    };
    const enemy=(x,y,h=38)=>image(target,x,y,h);
    const path=(x,y,a,b,c='#ffe497',weight=2)=>{
      ctx.save();
      ctx.beginPath(); ctx.moveTo(x,y); ctx.lineTo(a,b);
      ctx.lineWidth=weight; ctx.strokeStyle=c;ctx.stroke();ctx.restore();
    };
    const arc=(x,y,r,a,b,col='#ffcd79')=>{
      ctx.save();ctx.strokeStyle=col;ctx.lineWidth=2;
      ctx.beginPath();ctx.arc(x,y,r,a,b);ctx.stroke();ctx.restore();
    };
    const ax=35,ay=id==='rune_pistol'?[22,47,70][i]:48;
    ctx.setLineDash([2,5]);
    path(15,73,245,73,'#34545d',1);
    ctx.setLineDash([]);
    if (artSpec) {
      paintShootingLesson(id,i,{ctx,sprites,hero,image,enemy,path,arc});
      continue;
    }
    image(hero||sprites.units?.player,ax,ay,41);
    const swing=[-0.4,0.95,-0.85][i];
    image(sprites.items?.[id],ax+17,ay+1,28,
      ['rune_pistol','spirit_rifle'].includes(id)?(48-ay)*0.01:swing+Math.PI/4);
    const art=(name,x,y,size=22)=>image(sprites.items?.['forge_'+name],x,y,size);
    if (id==='thunder_standard') {
      enemy(194,43,44);
      if (i===0) ctx.setLineDash([3,4]);
      path(63,48,200,48,'#9983e8');
      ctx.setLineDash([]);
      for(const x of [90,139,188]) {
        const active=(i===1 && x<188) || (i===2 && x===188);
        arc(x,49,active?19:12,0,Math.PI*2,active?'#ffe293':'#847cd7');
        if (active) art('thunder',x,44,25);
      }
      if (i===2) for (const sign of [-1,1]) {
        path(188,48,188,48+30*sign,'#e4bbff');
        art('thunder',188,48+30*sign,24);
      }
    } else if (id==='moon_guard') {
      enemy(220,48,46);
      arc(35,48,35,0,2*Math.PI,'#679db8');
      for(const a of [0,-2.09,2.09]) art('lunar',35+35*Math.cos(a),48+35*Math.sin(a),22);
      const x=[162,84,164][i];
      const dir=i===2?1:-1;
      path(x-20*dir,48,x,48,i===2?'#8de4ff':'#ff896c',4);
      for(const k of [1,-1]) path(x-7*dir,48+k*6,x,48,'#fff1bc');
      if (i===1) for(const k of [1,-1]) path(79,48+k*5,96,48+k*22,'#85e3ff');
    } else if (id==='dragon_prism') {
      enemy(126,48,42); enemy(219,48,38);
      if (!i) path(56,48,112,48,'#94fbec',4);
      else for(const k of [-2,-1,0,1,2]) {
        const y=48+18*k, wing=Math.abs(k)===2;
        path(132,48,200,y,wing?'#95f8dc':'#68aca1',1.5);
        if (i===2 && wing) {
          path(200,y,141,48,'#ffdb7e',2);
          art('prism',164,48+9*k,22);
        } else art('prism',200,y,18);
      }
    } else if (id==='wood_sword') {
      enemy(216,48);
      if (i) {
        ctx.save();
        ctx.translate(ax+18,ay);
        ctx.scale(0.72,0.72);
        drawTechnique(ctx,sprites,{art:'ward',zone:'guard_arc',x:0,y:0,angle:0,
          maxLife:1,life:0.95,color:'#86edca',capacity:learned?3:1});
        ctx.restore();
      }
      const pos=[185,134,103][i];
      path(pos,ay,pos+22,ay,'#f56b54',4);path(pos,ay,pos+14,ay,'#fff5a4');
      if (i===2) for(const a of [-1,1]) path(108,ay+4*a,123,ay+18*a);
    } else if (id==='steel_sword') {
      for(const x of [89,157,220]) enemy(x,48);
      if (i) {
        const x=i===1?123:223;
        path(75,48,x,48,'#74eaea',3); art('edge',x,48,30);
      } else arc(47,48,38,-1.1,1.1);
    } else if (id==='flame_blade') {
      enemy(110,48);enemy(164,48);enemy(207,48);
      if (i) arc(110,49,i===2?61:22,0,Math.PI*2,'#fa9363');
      art('ember',110,29,18+i*5);
      if (i===2) {
        art('ember',165,30,17);
        if (learned) arc(110,49,90,-0.46,0.46,'#ffda7d');
      }
    } else if (id==='rune_pistol') {
      enemy(150,46);
      const first=Math.atan2(22-46,35-150);
      if (i!==2) arc(150,46,62,first-Math.PI/8,first+Math.PI/8);
      if (i!==1) path(ax+24,ay,144,46,'#ffcd79',2);
      else {
        ctx.setLineDash([3,3]); path(34,14,34,79,'#8dffd0');ctx.setLineDash([]);
        path(26,71,34,79,'#8dffd0'); path(34,79,42,71,'#8dffd0');
      }
      art('brand',150,21,21);
      if(i===2) {
        arc(150,46,32,0,Math.PI*2);
        if(learned) enemy(198,46);
      }
    } else if (id==='spirit_rifle') {
      for (const [x,y] of [[124,22],[171,46],[218,70]]) enemy(x,y,31);
      if(i<2) path(ax+24,ay,i?210:115,i?70:22,'#8ddcf1',2);
      if(i===2) drawTechnique(ctx,sprites,{x:124,y:22,originX:218,originY:70,color:'#74eaea',art:'link'});
      art('arc',i===2?220:120,i===2?52:40,18);
    } else if (id==='flying_sword') {
      enemy(211,48);enemy(134,18,31);enemy(134,78,31);
      const x=[76,130,208][i],bend=[14,31,4][i];
      for (const s of [-1,0,1]) {
        ctx.strokeStyle=s?'#4bb4a4':'#89e8d8';ctx.lineWidth=1;
        ctx.beginPath();ctx.moveTo(55,48);ctx.quadraticCurveTo(132,48+s*61,211,48);ctx.stroke();
        image(sprites.items?.forge_wing,x,48+s*bend,23,Math.PI/4+(1-i)*s*0.55);
      }
      if(i===2) arc(211,48,23,0,Math.PI*2,'#98ffef');
    } else {
      for(const y of [16,46,76]) enemy(160,y,30);
      if(i===0) path(ax+25,ay,160,46,'#bc9aed',3);
      else {
        if(i===1) ctx.setLineDash([3,4]);
        path(149,6,149,86,'#eda2ff',i===1?2:4);
        ctx.setLineDash([]);
        if(i===2 && learned) path(103,46,203,46,'#dc95f8',3);
        art('fault',149,46,26);
      }
    }
  }
}
