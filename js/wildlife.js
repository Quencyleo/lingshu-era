// 新档布群、远行发现和季节迁徙共用同一份兽群。
import { BEAST_SPECIES, TILE_SIZE } from './config.js';
import { getTile, getSafeZoneCenter, isTileBlocked } from './world.js';
import { isRanchHost } from './ranching.js';
import { surfacePath } from './animalTrails.js';
import { STRAINS } from './herdLife.js';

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

const pasture = species.filter(id => BEAST_SPECIES[id].penAnimal);
const opening = new WeakSet();
const climate = {
  jade_delta: ['spirit_duck','spirit_cow','wild_boar','xuanwu'],
  jade_coast: ['spirit_duck','spirit_sheep','wild_rabbit','xuanwu'],
  emerald_swamp: ['spirit_duck','spirit_cow','wild_boar','xuanwu'],
  tropical_rainforest: ['spirit_chicken','wild_boar','spirit_duck','thunder_tiger'],
  frozen_tundra: ['wild_rabbit','spirit_goat','spirit_sheep','azure_phoenix'],
  polar_glacier: ['wild_rabbit','spirit_sheep','spirit_goat','azure_phoenix'],
  boreal_taiga: ['wild_rabbit','spirit_goat','wild_boar','thunder_tiger'],
  red_mesa: ['spirit_chicken','spirit_goat','wild_rabbit','armored_ox'],
  volcanic_caldera: ['spirit_chicken','wild_boar','spirit_goat','armored_ox'],
  mountain_fortress: ['wild_rabbit','spirit_goat','spirit_sheep','armored_ox'],
  crimson_desert: ['spirit_chicken','spirit_goat','wild_rabbit','azure_phoenix'],
  golden_savanna: ['spirit_chicken','spirit_sheep','spirit_cow','thunder_tiger'],
  fertile_plains: ['spirit_chicken','spirit_cow','spirit_duck','xuanwu'],
  cursed_ruins: ['wild_rabbit','wild_boar','spirit_goat','thunder_tiger'],
};
const field = ['spirit_chicken','spirit_sheep','wild_rabbit','thunder_tiger'];
const shade = new Set(['bamboo','pine','frost_pine','oak','blossom_tree','tree','palm_tree','berry_bush','giant_glow_shroom']);
const natural = new Set(['grass','tundra','mountain','ruins_plain','cursed','beach_sand','meadow','forest_floor']);
const edge = [[1,0],[0,1],[-1,0],[0,-1],[2,0],[0,2],[-2,0],[0,-2],[1,1],[-1,1],[1,-1],[-1,-1]];

function habitat(w,id,t,x,y) {
  const meadow=t.ground==='grass' || t.ground==='meadow';
  let crag=t.ground==='mountain' || t.ground==='tundra', bank=false, grove=false;
  for (const [u,v] of edge) {
    const n=getTile(w,x+u,y+v,false);
    if (n?.ground==='water') bank=true;
    if (n?.resource?.type==='mountain_rock') crag=true;
    if (shade.has(n?.resource?.type)) grove=true;
  }
  let score=0;
  switch(id) {
    case 'spirit_duck': case 'xuanwu': score=30*bank+4*meadow+3*grove; break;
    case 'wild_boar': score=10*grove+6*(t.biome==='cursed')+4*bank; break;
    case 'spirit_goat': case 'armored_ox': case 'azure_phoenix':
      score=14*crag+5*(t.ground==='tundra')+2*grove; break;
    case 'spirit_sheep': score=14*meadow+3*crag-2*bank; break;
    case 'spirit_cow': score=14*meadow+8*bank; break;
    case 'thunder_tiger': score=14*grove+6*crag; break;
    default: score=12*meadow+7*grove+2*(t.biome==='bamboo');
  }
  return score;
}

function wantedSex(g,id) {
  if (!BEAST_SPECIES[id].penAnimal) return '';
  const owned=g.beasts.filter(b=>b?.tamed && b.speciesId===id && b.hp>0 && !b.dead);
  const male=owned.some(b=>b.sex==='M'), female=owned.some(b=>b.sex==='F');
  return male===female ? '' : male ? 'F' : 'M';
}

function settle(game,create,id,x,y,size,{minimum=29, maximum=Infinity, first=false, rare=false, radius=20}={}) {
  const w=game.worlds.surface, home=getSafeZoneCenter(w);
  const pop=game.beasts.filter(wild), same=pop.filter(b=>b.speciesId===id);
  if (pop.length+size>WILD_CAP || game.beasts.length+size>80 ||
      same.length+size>(BEAST_SPECIES[id].penAnimal ? 2 : 1)) return false;
  // Leave a slot for every absent native species. Another pair of ducks cannot
  // permanently displace the last missing cow if its usual river bend is blocked.
  if (!first && same.length && pop.length+size+species.length-new Set(pop.map(b=>b.speciesId)).size>WILD_CAP) return false;
  const seed=hash((w.seed|0)+143*species.indexOf(id)+(first ? 0 : game.day || 1));
  const candidates=[];
  const focus=first ? home : game.activeLayer==='surface' && Number.isFinite(game.player?.x) ? game.player : home;
  const open=(x,y)=>!isTileBlocked(w,x,y,false,false,false);
  // A staggered sample avoids a dense scan of every tile in the search window.
  for (let ty=y-radius;ty<=y+radius;ty++) for(let tx=x-radius+((ty+seed)&1);tx<=x+radius;tx+=2) {
    const d=Math.hypot(tx-home.tx,ty-home.ty);
    if (d<minimum || d>maximum) continue;
    const t=getTile(w,tx,ty,false);
    if (!t || !natural.has(t.ground) || t.resource || t.crop || t.building || t.buildingPartOf ||
        t.tilled || t.ruin || t.townId || t.townOwned || t.isCourtyard || t.megaFootprint ||
        t.cityHouse || t.landmark || t.district || !open(tx,ty)) continue;
    const px=(tx+.5)*TILE_SIZE, py=(ty+.5)*TILE_SIZE;
    if (!first && game.activeLayer==='surface' &&
        Math.hypot(game.player?.x-px,game.player?.y-py)<14*TILE_SIZE) continue;
    if (pop.some(b=>Math.hypot(b.x-px,b.y-py)<TILE_SIZE*(b.speciesId===id ? 12 : 9))) continue;
    if (open(tx-1,ty)+open(tx+1,ty)+open(tx,ty-1)+open(tx,ty+1)<2) continue;
    const affinity=habitat(w,id,t,tx,ty);
    const jitter=hash(seed^Math.imul(tx,10007)^Math.imul(ty,7919))%300;
    const score=affinity*100-Math.round(48*Math.hypot(tx-x,ty-y))+jitter;
    candidates.push({x:px,y:py,score});
  }
  candidates.sort((a,b)=>b.score-a.score);
  const points=[];
  let checks=0;
  for (const pt of candidates) {
    if (points.length) {
      const d=Math.hypot(pt.x-points[0].x,pt.y-points[0].y)/TILE_SIZE;
      if (d<13 || d>29) continue;
    }
    if (++checks>9) return false;
    if (!surfacePath(w,focus,pt,{stock:true})) continue;
    points.push(pt);
    if (points.length<size) continue;
    for (let i=0;i<size;i++) {
      const b=create(id,points[i].x,points[i].y,false);
      const sex=same.length ? same[0].sex==='M' ? 'F' : 'M' : wantedSex(game,id);
      b.sex=size===1 && sex ? sex : (seed+i)%2 ? 'M' : 'F';
      if (rare && i===seed%size && Object.hasOwn(STRAINS,id)) b.rareCoat=true;
      game.beasts.push(b);
    }
    return true;
  }
  return false;
}

export function seedWildlife(g,create) {
  if (!canSpawn(g) || opening.has(g.worlds.surface) || g.beasts.some(wild)) return;
  const w=g.worlds.surface, c=getSafeZoneCenter(w), rot=hash(w.seed|0);
  opening.add(w);
  const local=climate[w.mapStrategy] || field;
  const rotate=pool=>pool.map((_,i)=>pool[(rot+i)%pool.length]);
  const grazers=['spirit_cow','spirit_goat','spirit_sheep','wild_boar'];
  const place=(id,n,rare=false)=>{
    const h=RANGES[id], off=hash(rot+species.indexOf(id));
    const starter=id==='spirit_stag';
    return settle(g,create,id,c.tx+h.x+off%9-4,c.ty+h.y+(off>>>7)%9-4,n,
      {minimum:starter ? 18 : 29,maximum:starter ? 24 : 72,first:true,rare,radius:starter ? 11 : 21});
  };
  place('spirit_stag',1);
  const small=['spirit_chicken','spirit_duck','wild_rabbit'];
  // One accessible small-stock pair, one pair of grazers or boars. A single founder
  // carries a regional coat and has to be crossed with a mate for a stable line.
  for (const [slot,pool] of [small,grazers].entries()) {
    const preferred=(rot>>>(slot*3))%4 ? local[slot] : rotate(pool)[0];
    for (const id of new Set([preferred,...rotate(pool)])) {
      if (place(id,2,slot===((rot>>>11)&1))) break;
    }
  }
  for (const id of new Set([local[2],...rotate(pasture)])) {
    if (!g.beasts.some(b=>b.speciesId===id) && place(id,1)) break;
  }
  const guardians=species.filter(id=>id!=='spirit_stag' && !BEAST_SPECIES[id].penAnimal);
  const count=1+((rot>>>12)&1);
  let placed=0;
  for (const id of new Set([local[3],...rotate(guardians)])) {
    if (place(id,1) && ++placed===count) break;
  }
}

export function wanderIntoChunk(g, create, tx, ty) {
  if (!canSpawn(g) || g.activeLayer !== 'surface') return false;
  const w = g.worlds.surface;
  const roll = hash((w.seed | 0) ^ Math.imul(tx, 10007) ^ Math.imul(ty, 7919));
  // 区块坐标固定抽签。重复进出不会重掷。
  if (roll % 31 || g.beasts.filter(wild).length >= WILD_CAP - 2) return false;
  const biome = getTile(w, tx, ty, false)?.biome;
  const opts = {
    tundra: ['spirit_goat', 'azure_phoenix'], mountain: ['armored_ox', 'spirit_goat'],
    bamboo: ['wild_rabbit', 'spirit_chicken'], cursed: ['xuanwu', 'wild_boar'],
    ruins: ['thunder_tiger', 'wild_boar'],
  }[biome] || ['spirit_sheep', 'spirit_cow', 'spirit_duck', 'wild_rabbit'];
  return settle(g, create, opts[(roll >>> 7) % opts.length], tx, ty, 1,
    { minimum: 52, radius: 10, rare: (roll >>> 9) % 4 === 0 });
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
  const priority = id => {
    const need = wantedSex(g,id);
    if (need && !g.beasts.some(b=>wild(b) && b.speciesId===id && b.sex===need)) return -1;
    return counts(id);
  };
  rotated.sort((a,b)=>priority(a)-priority(b));
  for (const id of rotated) {
    const h = RANGES[id];
    const k = id === 'spirit_stag' ? 2 : 1;
    const x = c.tx + h.x * k + roll % 9 - 4, y = c.ty + h.y * k + (roll >>> 8) % 9 - 4;
    const options={ minimum: 32, rare: roll % 5 === 0 };
    if (settle(g,create,id,x,y,1,options) ||
        (!counts(id) && settle(g,create,id,2*c.tx-x,2*c.ty-y,1,options))) {
      const b=g.beasts.at(-1);
      const name=(b.rareCoat ? STRAINS[id].name : '') + BEAST_SPECIES[id].name;
      const direction=compass[(Math.round(Math.atan2(b.y-c.y,b.x-c.x)*4/Math.PI)+8)%8];
      g.addLog?.('山野来信 · 山门'+direction+'侧发现了'+name+(b.sex==='M'?'雄':'雌')+'兽足迹。','good');
      return true;
    }
  }
  return false;
}

export function trail(g, id, subjectId = null) {
  if (!Object.hasOwn(RANGES, id)) return null;
  const h = RANGES[id], p = g.player;
  const herd = (g.beasts || []).filter(b => wild(b) && b.speciesId === id);
  const need = wantedSex(g,id);
  if (!herd.length) return { hint: h.name + ' · 暂无足迹', habitat: h.name, need };
  if (g.activeLayer !== 'surface') return { hint: '返回地表辨认足迹', habitat: h.name };
  const d = b => Math.hypot(b.x - p.x, b.y - p.y);
  const score = b => d(b) - (b.sex === need ? 1e7 : 0) - (b.rareCoat ? 1e6 : 0);
  const target = herd.find(b=>subjectId!=null && b.id===subjectId) ||
    herd.reduce((a,b) => score(a) <= score(b) ? a : b);
  const angle = Math.atan2(target.y - p.y, target.x - p.x), distance = d(target) / TILE_SIZE;
  const dir = compass[(Math.round(angle * 4 / Math.PI) + 8) % 8];
  const freshness = distance < 7 ? '就在身边' : distance < 18 ? '足迹尚新' : distance < 42 ? '依稀可辨' : '远处有踪';
  const t=getTile(g.worlds?.surface,Math.floor(target.x/TILE_SIZE),Math.floor(target.y/TILE_SIZE),false);
  const ground=({grass:'草坡',mountain:'石坡',tundra:'雪原',beach_sand:'沙滩',cursed:'孢地',ruins_plain:'荒原'})[t?.ground];
  return { hint: dir + ' · ' + freshness, angle, distance, target, need, habitat: ground || h.name };
}
