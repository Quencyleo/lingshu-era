// 新档布群、远行发现和季节迁徙共用同一份兽群。
import { BEAST_SPECIES, TILE_SIZE } from './config.js';
import { getTile, getSafeZoneCenter, isTileBlocked } from './world.js';
import { isRanchHost } from './ranching.js';

export const RANGES = Object.freeze({
  spirit_stag:    { name: '竹林浅坡', x: 15, y: -13 },
  spirit_chicken: { name: '南麓草坡', x: 14, y: 33 },
  spirit_sheep:   { name: '西南丘陵', x: -41, y: 23 },
  spirit_cow:     { name: '河湾牧草地', x: -20, y: 51 },
  wild_boar:      { name: '孢林湿地', x: -54, y: 12 },
  wild_rabbit:    { name: '落樱林间', x: 32, y: -32 },
  spirit_goat:    { name: '寒松岭侧', x: -9, y: -47 },
  spirit_duck:    { name: '港湾北滩', x: 47, y: 28 },
  armored_ox:     { name: '西岭石坡', x: -34, y: -29 },
  thunder_tiger:  { name: '北山深林', x: -23, y: -40 },
  azure_phoenix:  { name: '东北高地', x: 42, y: -49 },
  xuanwu:         { name: '东南礁岸', x: 31, y: 49 },
});
const species = Object.keys(RANGES);
const compass = ['东', '东南', '南', '西南', '西', '西北', '北', '东北'];
export const WILD_CAP = 15;
export const wild = b => b && !b.tamed && !b.dead && !b.away && !b.onExpedition && b.hp > 0;
const hash = n => {
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d);
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
  return (n ^ (n >>> 16)) >>> 0;
};

function canSpawn(g) {
  return g?.worlds?.surface && isRanchHost(g) && !g._suppressGuestIndependentSpawns && Array.isArray(g.beasts);
}

function settle(game, create, id, x, y, size, { minimum = 29, maximum = Infinity, opening = false } = {}) {
  const w = game.worlds.surface;
  const home = getSafeZoneCenter(w);
  const pop = game.beasts.filter(wild);
  if (pop.length + size > WILD_CAP || game.beasts.length + size > 80) return false;
  const same = pop.filter(b => b.speciesId === id);
  if (same.length + size > (BEAST_SPECIES[id].penAnimal ? 2 : 1)) return false;
  const seed = hash((w.seed | 0) + 143 * species.indexOf(id) + (opening ? 0 : game.day || 1));
  const group = [];
  for (let r = 0; r <= 12; r++) {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
      const tx = x + dx, ty = y + dy;
      const d = Math.hypot(tx - home.tx, ty - home.ty);
      if (d < minimum || d > maximum) continue;
      const t = getTile(w, tx, ty, false);
      if (!t || t.resource || t.crop || t.building || t.buildingPartOf || t.tilled || t.ruin || t.townId ||
          t.isCourtyard || t.megaFootprint || isTileBlocked(w, tx, ty, false, false, false)) continue;
      const px = (tx + 0.5) * TILE_SIZE, py = (ty + 0.5) * TILE_SIZE;
      if (!opening && game.activeLayer === 'surface' &&
          Math.hypot(game.player?.x - px, game.player?.y - py) < 14 * TILE_SIZE) continue;
      if (pop.some(b => Math.hypot(b.x - px, b.y - py) < TILE_SIZE * (b.speciesId === id ? 1.5 : 7))) continue;
      if (group.length) {
        const gap = Math.hypot(group[0].x - px, group[0].y - py);
        if (gap < 1.75 * TILE_SIZE || gap > 5 * TILE_SIZE) continue;
      }
      // 不在完全封闭的单格空洞中放动物，也不因查找落点生成新地块。
      const open = (x, y) => !isTileBlocked(w, x, y, false, false, false);
      if (open(tx-1,ty) + open(tx+1,ty) + open(tx,ty-1) + open(tx,ty+1) < 2) continue;
      group.push({ x: px, y: py });
      if (group.length < size) continue;
      const mate = same[0] || game.beasts.find(b => b?.tamed && b.speciesId === id && b.hp > 0 && !b.dead);
      for (let i = 0; i < group.length; i++) {
        const b = create(id, group[i].x, group[i].y, false);
        b.sex = size === 1 && mate ? (mate.sex === 'M' ? 'F' : 'M') : ((seed + i) % 2 ? 'M' : 'F');
        game.beasts.push(b);
      }
      return true;
    }
  }
  return false;
}

export function seedWildlife(g, create) {
  if (!canSpawn(g)) return;
  const w = g.worlds.surface, c = getSafeZoneCenter(w);
  const rot = hash(w.seed | 0);
  const farm = species.filter(id => BEAST_SPECIES[id].penAnimal);
  const guardians = species.filter(id => id !== 'spirit_stag' && !BEAST_SPECIES[id].penAnimal);
  // 同一张图只在两种家畜的原生地有种群。其余品种随深入荒野及季节迁徙逐渐出现。
  const place = (id, count) => {
    const h = RANGES[id], offset = hash(rot + species.indexOf(id));
    return settle(g, create, id, c.tx + h.x + offset % 7 - 3, c.ty + h.y + (offset >>> 8) % 7 - 3, count,
      id === 'spirit_stag' ? { minimum: 18, maximum: 24, opening: true } : { opening: true });
  };
  place('spirit_stag', 1);
  let pairs = 0;
  for (let k = 0; k < farm.length && pairs < 2; k++) {
    if (place(farm[(rot + k * 3) % farm.length], 2)) pairs++;
  }
  const solitary = farm.filter(id => !g.beasts.some(b => b.speciesId === id));
  let singleCount = 0;
  for (const id of solitary) {
    if (place(id, 1) && ++singleCount >= 2) break;
  }
  for (let k = 0; k < 2; k++) place(guardians[((rot >>> 6) + k) % guardians.length], 1);
}

export function wanderIntoChunk(g, create, tx, ty) {
  if (!canSpawn(g) || g.activeLayer !== 'surface') return false;
  const w = g.worlds.surface;
  const roll = hash((w.seed | 0) ^ Math.imul(tx, 10007) ^ Math.imul(ty, 7919));
  // 区块坐标固定抽签。重复进出不会重掷。
  if (roll % 23) return false;
  const biome = getTile(w, tx, ty, false)?.biome;
  const opts = {
    tundra: ['spirit_goat', 'azure_phoenix'], mountain: ['armored_ox', 'spirit_goat'],
    bamboo: ['wild_rabbit', 'spirit_chicken'], cursed: ['xuanwu', 'wild_boar'],
    ruins: ['thunder_tiger', 'wild_boar'],
  }[biome] || ['spirit_sheep', 'spirit_cow', 'spirit_duck', 'wild_rabbit'];
  return settle(g, create, opts[(roll >>> 7) % opts.length], tx, ty, 1, { minimum: 48 });
}

export function seasonalMigration(g, create) {
  if (!canSpawn(g) || !Number.isInteger(g.day) || g.day < 4 || g.day % 4) return false;
  const stats = g.stats ??= {};
  if (stats.lastWildMigration === g.day) return false;
  stats.lastWildMigration = g.day;
  const w = g.worlds.surface, c = getSafeZoneCenter(w);
  const roll = hash((w.seed | 0) + g.day);
  // 先填补消失的物种，再补繁殖缺口。兽群回到栖息地，一次只补一头。
  const rotated = species.map((_, n) => species[(roll + n) % species.length]);
  const counts = id => g.beasts.filter(b => wild(b) && b.speciesId === id).length;
  rotated.sort((a, b) => counts(a) - counts(b));
  for (const id of rotated) {
    const h = RANGES[id];
    const k = id === 'spirit_stag' ? 2 : 1;
    const x = c.tx + h.x * k + roll % 9 - 4, y = c.ty + h.y * k + (roll >>> 8) % 9 - 4;
    if (settle(g, create, id, x, y, 1, { minimum: 32 })) {
      g.addLog?.('山野来信 · ' + h.name + '发现了' + BEAST_SPECIES[id].name + '的新足迹。', 'good');
      return true;
    }
  }
  return false;
}

export function trail(g, id) {
  if (!Object.hasOwn(RANGES, id)) return null;
  const h = RANGES[id], p = g.player;
  const herd = (g.beasts || []).filter(b => wild(b) && b.speciesId === id);
  if (!herd.length) return { hint: h.name + ' · 暂无足迹', habitat: h.name };
  if (g.activeLayer !== 'surface') return { hint: '返回地表辨认足迹', habitat: h.name };
  const d = b => Math.hypot(b.x - p.x, b.y - p.y);
  const target = herd.reduce((a,b) => d(a) <= d(b) ? a : b);
  const angle = Math.atan2(target.y - p.y, target.x - p.x), distance = d(target) / TILE_SIZE;
  const dir = compass[(Math.round(angle * 4 / Math.PI) + 8) % 8];
  const freshness = distance < 7 ? '就在身边' : distance < 18 ? '足迹尚新' : distance < 42 ? '依稀可辨' : '远处有踪';
  return { hint: dir + ' · ' + freshness, angle, distance, target, habitat: h.name };
}
