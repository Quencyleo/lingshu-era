// 九州战役。战场归当前战局，城籍、废墟和辎重账随世界保存。
import { registerNetCommand, registerSyncChannel, dispatchNetCommand, hasSimulationAuthority, matchesGuestEscrow } from './coreRegistry.js';
import * as Town from './cityStewardship.js';
import * as Industry from './cityIndustry.js';
import * as Tactics from './siegeTactics.js';
import * as Watch from './cityWatch.js';
import * as Relief from './cityRelief.js';
import * as Front from './siegeFront.js';
export { withdraw as withdrawCampaign } from './siegeFront.js';
import { layQuarter } from './cityQuarter.js';
import { registerModuleState } from './saveMigrator.js';
import { INITIAL_SETTLEMENTS, TILE_SIZE, ITEMS } from './config.js';
import { markTileDirty, isTileBlocked, clearMountainRock } from './world.js';
import { spendPersonalGoods, storageRoom } from './coreOverhaul.js';

// 始终用城池 ID 查战役。归附后 faction 会改为 player，重访不应回落到同一座城。
export const CITIES = Object.freeze({
  qingyun: {
    title: '断潮取契', color: '#77dfd0', art: 'wheel',
    plan: '操作北闸开水门，潜入东岸取得税契，带回西南渡口。商队倒戈可免屠城。',
    sites: [[11, 10, '转动潮轮'], [31, 7, '取得税契', 'coffer'], [8, 19, '向船商交契', 'pennant']],
    craft: '长风粮栈', supply: ['spirit_meal', 3], cache: [['rice', 16], ['spirit_meal', 4], ['artisan_green_tea', 3]],
    charter: '船户们认得这枚铜印。第一船新稻，不再往总管府送了。',
  },
  xuantian: {
    title: '双桥问剑', color: '#a8dcff', art: 'sword',
    plan: '择一剑台立誓。北桥破将甲，南桥废箭楼。击败剑尊后余众归降。',
    sites: [[11, 8, '北桥 · 破甲'], [11, 21, '南桥 · 撤弩']],
    craft: '淬剑台', supply: ['steel_bearing', 2], cache: [['iron', 16], ['scroll_sword_rain', 1], ['steel_bearing', 6]],
    charter: '桥上断剑熔入新炉。旧日守桥人要为你的门人磨第一把剑。',
  },
  mojia: {
    title: '三才逆转', color: '#b8aeff', art: 'coil',
    plan: '拆掉或就近逆接三座外雷塔，夺取中枢，使城内机关易主。',
    sites: [[12, 6, '逆接天枢'], [11, 14, '逆接人枢'], [12, 22, '逆接地枢'], [31, 15, '接管天工台']],
    craft: '机关坊', supply: ['chip', 2], cache: [['mechanism_gear', 4], ['chip', 6], ['mech_core', 1]],
    charter: '铜轮反转，城楼的雷光一盏接一盏熄灭。匠人们重新接通了工坊。',
  },
  chiyan: {
    title: '炉心夺势', color: '#ffb67f', art: 'valve',
    plan: '泄压南北两阀，熔渣凝成通路。站稳赤炉六息，逼迫重炮营停火。',
    sites: [[12, 9, '北阀泄压'], [12, 20, '南阀泄压'], [30, 15, '守住赤炉']],
    craft: '赤炉军工', supply: ['ammo', 12], cache: [['iron', 18], ['ammo', 30], ['alloy_plate', 2]],
    charter: '熔渣下露出旧轨道。工头把炉钥交给你，条件是保住工匠的饭碗。',
  },
  baigu: {
    title: '灯照黄泉', color: '#e1b3ec', art: 'censer',
    plan: '侧洞踩亮阵破栅，或强攻中门。点燃两盏长明灯断援，再斩尸皇。',
    sites: [[23, 6, '燃北灯'], [23, 23, '燃南灯']],
    craft: '还魂药圃', supply: ['pill_qi', 2], cache: [['lingzhi', 6], ['pill_qi', 6], ['bloodginseng', 3]],
    charter: '亡魂顺灯火散去。空下来的石室，恰好可以栽培阴生药草。',
  },
  cybertianting: {
    title: '斗转星移', color: '#8dedee', art: 'star',
    plan: '踏上北岸星锚，引矛后闪开可架桥。北、中、南星轨台每段限十二息，再击败天帝。',
    sites: [[23, 7, '踏北辰'], [34, 14, '过中天'], [23, 22, '落南斗']],
    craft: '天门船坞', supply: ['alloy_plate', 1], cache: [['battery', 8], ['alloy_plate', 4], ['mech_core', 2]],
    charter: '星路已通。船匠请你让南天门的第一艘货船驶向人间。',
  },
});

export const VAULTS = [[35, 8], [37, 14], [35, 21]];
export const COSTS = Object.freeze({
  rebuild: { credits: 540, stone: 50, wood: 28, iron: 12 },
  workshop: { credits: 260, stone: 16, wood: 18, copper: 6 },
  caravan: { credits: 620, iron: 24, chip: 6, steel_bearing: 4 },
});
const cities = Object.keys(CITIES);
const baseCity = id => INITIAL_SETTLEMENTS.find(s => s.id === id);
const byId = (game, id) => game.settlements?.find(s => s.id === id);
const owned = st => st && (st.faction === 'player' || st._capturedByPlayer);
const validId = id => typeof id === 'string' && Object.hasOwn(CITIES, id);
export const timeDay = game => Math.max(1, game.day | 0);
const bound = (n, max) => Number.isSafeInteger(n) ? Math.max(0, Math.min(n, max)) : 0;
const slot = (x, y) => y * 44 + x;
const decode = (world, n) => world.tiles?.[Math.floor(n / 44)]?.[n % 44];
const gap = (p, tx, ty) => Math.hypot(p.x / TILE_SIZE - tx - 0.5, p.y / TILE_SIZE - ty - 0.5);
const nearest = (p, points) => points.reduce((b, a) =>
  (!b || gap(p, a[0], a[1]) < gap(p, b[0], b[1])) ? a : b, null);

export function stockText(id, amount) {
  return `${ITEMS[id]?.name || id} ×${amount}`;
}
export function costText(which) {
  return Object.entries(COSTS[which] || {}).map(([k,v]) => stockText(k, v)).join('　');
}
export function unlockedVaults(row) {
  return VAULTS.filter((_, i) => row?.looted & (1 << i)).length;
}
export function describeProvince(row) {
  if (!row) return '独立城邦';
  if (row.mode === 'raze') return '废墟 · 停征';
  if (row.mode === 'pending') return '归附 · 待裁决';
  return ['朝贡分舵', '工坊复产', '商路通航'][row.level] || '朝贡分舵';
}

function normalize(st, raw) {
  const legacy = !raw || typeof raw !== 'object';
  const mode = legacy ? st.outpostMode === 'tribute_branch' ? 'annex' : st.outpostMode === 'razed_ruin' ? 'raze' : 'pending'
    : ['annex','raze'].includes(raw.mode) ? raw.mode : 'pending';
  const savedTax = bound(raw?.base, 1e6);
  const tax = bound(st.tax, 1e6);
  const broken = Array.isArray(raw?.broken) ? [...new Set(raw.broken.filter(n =>
    Number.isSafeInteger(n) && n >= 0 && n < 44 * 30))].slice(0, 256) : [];
  const level = mode === 'annex' ? bound(raw?.level, 2) : 0;
  const office = Town.normalizeOffice(st.id, mode === 'annex' ? raw?.office : null, level);
  return {
    mode, level, broken, office, distinction: raw?.distinction===true,
    industry:Industry.normalizeBatch(raw?.industry,office), hall:Watch.normalize(raw?.hall,office),
    scar: Array.isArray(raw?.scar) ? broken.filter(n => raw.scar.includes(n)).slice(0,8) : [],
    base: savedTax || (mode === 'annex' ? Math.round(tax / 1.5) : tax) || baseCity(st.id).tax,
    day: bound(raw?.day || st.capturedDay, 1e8),
    paid: bound(raw?.paid, 1e8),
    route: bound(raw?.route, 15),
    stock: level ? bound(raw?.stock, CITIES[st.id].supply[1] * 6) : 0,
    // 旧档无法追溯开过的箱子。补录城籍时不凭空重发攻城奖励。
    looted: legacy ? 7 : bound(raw.looted, 7),
  };
}

function applyMode(st, row) {
  st.outpostMode = row.mode === 'raze' ? 'razed_ruin' : row.mode === 'annex' ? 'tribute_branch' : 'occupied';
  st.tax = row.mode === 'raze' ? 0 : row.mode === 'annex' ? Town.dailyTax(row) : row.base;
}

export function province(game, id) {
  const st = validId(id) ? byId(game, id) : null;
  if (!owned(st)) return null;
  const ledger = game.siegeCampaign ??= {};
  if (!ledger[id]) {
    ledger[id] = normalize(st, null);
    applyMode(st, ledger[id]);
  }
  return ledger[id];
}
function exportLedger(game) {
  const data = {};
  for (const id of cities) {
    const st = byId(game, id);
    if (owned(st)) data[id] = normalize(st, game.siegeCampaign?.[id]);
  }
  return data;
}
registerModuleState('siege_campaign', {
  version: 1, defaultState: () => ({}), serialize: exportLedger,
  hydrate(game, raw) {
    game.siegeCampaign = {};
    game._campaignMirror = null;
    for (const id of cities) {
      const st = byId(game, id);
      if (!owned(st)) continue;
      const row = normalize(st, raw?.[id]);
      game.siegeCampaign[id] = row;
      applyMode(st, row);
    }
  },
}, { source: 'siegeCampaign' });

function changed(world, t) {
  markTileDirty(world, t);
}
function clearDefense(world, x, y) {
  const t = world.tiles[y]?.[x];
  if (!t?.building?.hostile) return;
  world.operation?.stoodDown?.add(slot(x,y));
  t.building = null;
  changed(world, t);
}
function openPass(world, x, y) {
  for (let offset = -1; offset <= 1; offset++) clearDefense(world, x, y + offset);
}
function revealRoute(world, tx, ty, ground) {
  const t = world.tiles[ty]?.[tx];
  if (!t || t.ground === ground) return;
  t.ground = ground;
  t.isBridge = true;
  t.isEnergyBridge = ground === 'space_deck';
  changed(world, t);
}

function unseal(world, index) {
  const s = world.operation;
  if ((s.bits & (1 << index)) !== 0) return;
  s.bits |= 1 << index;
  const north = index === 0;
  switch (s.id) {
    case 'qingyun':
      if (index < 2) {
        openPass(world, 18, north ? 10 : 19);
        if (!north) {
          for (let x = 24; x <= 32; x++) revealRoute(world, x, 14, 'stone_floor');
        }
      }
      break;
    case 'xuantian':
      openPass(world, 19, north ? 8 : 21);
      if (!north) for (const ty of [5, 11, 18, 24]) clearDefense(world, 20, ty);
      break;
    case 'mojia':
      if (index < 3) {
        const [x,y] = CITIES.mojia.sites[index];
        clearDefense(world, x, y);
        if ((s.bits & 7) === 7) {
          openPass(world, 19, 12);
          openPass(world, 19, 17);
          for (const [tx,ty] of [[21,9],[21,20],[30,11],[30,18]]) {
            const b = world.tiles[ty][tx].building;
            if (b) b.hostile = false;
          }
        }
      }
      break;
    case 'chiyan':
      openPass(world, 14, 14);
      openPass(world, 23, north ? 10 : 19);
      clearDefense(world, 18, north ? 9 : 20);
      if ((s.bits & 3) === 3) {
        for (let y = 13; y <= 16; y++) for (let x = 19; x <= 21; x++) revealRoute(world, x, y, 'siege_stone');
        clearDefense(world, 25, 14);
      }
      break;
    case 'baigu':
      clearDefense(world, 27, north ? 7 : 22);
      openPass(world, 18, north ? 6 : 23);
      break;
    case 'cybertianting':
      for (let x = 16; x <= 18; x++) {
        for (let y = 7; y <= 8; y++) revealRoute(world, x, y, 'space_deck');
        if (index >= 1) for (let y = 21; y <= 22; y++) revealRoute(world, x, y, 'space_deck');
      }
      clearDefense(world, 19, index === 0 ? 7 : 22);
      if (index >= 2) {
        clearDefense(world, 29, 9);
        clearDefense(world, 29, 19);
      }
      break;
  }
}

// 仅为六座地表城池分配战役，旧版跨界远征仍使用原有攻城规则。
export function openCampaign(game, world) {
  const st = world?.settlement;
  if (!validId(st?.id) || world.isSpaceSiege || byId(game, st.id) !== st) return;
  const defenses = [], gates=[];
  for (const row of world.tiles) for (const t of row) {
    if (t.building?.hostile) {
      defenses.push(slot(t.x,t.y));
      if(t.building.id==='fortress_gate') gates.push([t.x,t.y]);
    }
    // The river merchants' two old chests are city property. Standing next
    // to one must never make the distant sect's private stores accessible.
    else if (t.building?.id==='storage_chest') t.building.townOwned=true;
  }
  world.operation = { id: st.id, bits: 0, hold: 0, timer: 0, defenses, gates, lordDown: false, stoodDown: new Set() };
  Tactics.prepare(world.operation);
  layQuarter(world,isTileBlocked);
  Front.open(game,world);
  return world.operation;
}

// 部署只选真实空地，避免长廊守军被生成在墙内、毒池或岩体中。
export function deployGuards(world, enemies) {
  if (!world.operation) return;
  Front.deploy(world,enemies);
  const zone = world.interiorZone;
  const occupied = new Set();
  let guard=0;
  for (const unit of [...enemies].sort((a,b) => Number(!!b.isBoss) - Number(!!a.isBoss))) {
    const [anchorX,anchorY]=Tactics.guardPosition(world.operation,unit,unit.isBoss?0:guard++);
    let best = null, dist = Infinity;
    for (let y = zone.minY; y <= zone.maxY; y++) for (let x = zone.minX; x <= zone.maxX; x++) {
      if (occupied.has(slot(x,y)) || world.tiles[y][x].building || isTileBlocked(world, x, y)) continue;
      const d = Math.hypot(anchorX-x,anchorY-y);
      if (d < dist) { best = [x, y]; dist = d; }
    }
    if (best) {
      const [x, y] = best;
      occupied.add(slot(x,y));
      unit.x = (x + 0.5) * TILE_SIZE;
      unit.y = (y + 0.5) * TILE_SIZE;
    }
  }
}

function activeIndices(s) {
  switch (s.id) {
    case 'qingyun':
    case 'cybertianting':
      return s.bits === 7 ? [] : [s.bits === 0 ? 0 : s.bits === 1 ? 1 : 2];
    case 'xuantian': return s.bits ? [] : [0, 1];
    case 'baigu': return [0, 1].filter(i => !(s.bits & (1 << i)));
    case 'mojia': return s.bits === 15 ? [] : s.bits === 7 ? [3] : [0, 1, 2].filter(i => !(s.bits & (1 << i)));
    case 'chiyan': return s.bits === 3 ? [2] : [0, 1].filter(i => !(s.bits & (1 << i)));
    default: return [];
  }
}
export function campaignWon(s) {
  if (!s) return false;
  switch (s.id) {
    case 'qingyun': return s.bits === 7;
    case 'xuantian': return !!s.bits && s.lordDown;
    case 'baigu': return s.bits === 3 && s.lordDown;
    case 'mojia': return s.bits === 15;
    case 'chiyan': return s.bits === 3 && s.hold >= 6;
    case 'cybertianting': return s.bits === 7 && s.lordDown;
    default: return false;
  }
}

const isPlate = (s, index) => s.id === 'cybertianting' || (s.id === 'chiyan' && index === 2);
const lord = game => game.enemies?.siege?.find(e => e.isBoss && !e.dead && e.hp > 0);
const present = p => p && !p.downed && !p.dead && p.hp > 0;
function onPlate(game, x, y, radius) {
  if (present(game.player) && gap(game.player, x, y) <= radius) return true;
  if (!game.multiplayer?.connected) return false;
  return Object.values(game.multiplayer.remotePlayersById || {}).some(actor =>
    actor?.layer === 'siege' && present(actor) && gap(actor, x, y) <= radius);
}
function light(game, world, index) {
  const s = world.operation;
  const [x,y,tag] = CITIES[s.id].sites[index];
  unseal(world, index);
  if (s.id === 'xuantian' && index === 0) {
    const boss = lord(game);
    if (boss) boss.hp = Math.max(1, Math.ceil(boss.hp * 0.65));
  }
  game.spawnParticles?.((x + 0.5) * TILE_SIZE, (y + 0.5) * TILE_SIZE, CITIES[s.id].color, 15);
  game.spawnFloat?.((x + 0.5) * TILE_SIZE, (y - 0.7) * TILE_SIZE, `${tag} · 已成`, '#ffe1a0');
  game.audio?.play?.('gong');
}

function openFlank(world,bits,game=null) {
  const s=world.operation;
  if (!bits || (s.id!=='baigu' && s.id!=='cybertianting')) return;
  for(let i=0;i<2;i++) {
    if(!(bits & (1<<i))) continue;
    const space=s.id==='cybertianting', x=space?19:18;
    const y=space?(i?22:7):(i?23:6);
    if(space) for(let tx=16;tx<=18;tx++) for(let ty=i?21:7;ty<=(i?22:8);ty++) {
      revealRoute(world,tx,ty,'space_deck');
    }
    clearDefense(world,x,y);
    s.bypass|=1<<i;
    game?.spawnParticles?.((x+.5)*TILE_SIZE,(y+.5)*TILE_SIZE,CITIES[s.id].color,28);
    game?.toast?.((i?'南':'北')+(space?'岸星桥已接通。':'洞木栅已破。'),'good');
  }
}

export function tickCampaign(game, dt) {
  const world = game.worlds?.siege, s = world?.operation;
  if (!s || world.victoryClaimed || game.activeLayer !== 'siege' || !hasSimulationAuthority(game)) return;
  s.lordDown = !lord(game);
  const before=s.bypass;
  Tactics.tick(game,world,dt);
  openFlank(world,s.bypass & ~before,game);
  if (s.id === 'mojia') {
    for (let i = 0; i < 3; i++) {
      const [x,y] = CITIES.mojia.sites[i];
      if (!(s.bits & (1 << i)) && !world.tiles[y][x].building) light(game, world, i);
    }
  } else if (s.id === 'chiyan' && s.bits === 3) {
    const [x,y] = CITIES.chiyan.sites[2];
    const holding=onPlate(game,x,y,2.25);
    if (!holding && s.hold>0 && s.battle) s.battle.missed=true;
    s.hold = holding ? Math.min(6, s.hold + dt) : Math.max(0, s.hold - dt * 0.65);
  } else if (s.id === 'cybertianting' && s.bits !== 7) {
    if (s.timer > 0 && (s.timer = Math.max(0, s.timer - dt)) === 0) {
      s.bits = 0;
      if (s.battle) s.battle.missed=true;
      game.toast?.('星路已散，桥梁保留。重踏北辰可再起阵。', 'warn');
    }
    const i = activeIndices(s)[0];
    const [x,y] = CITIES.cybertianting.sites[i];
    if (onPlate(game, x, y, 1.45)) {
      light(game, world, i);
      s.timer = s.bits === 7 ? 0 : 12;
    }
  }
}

export function waypoints(game) {
  const world = game.worlds?.siege, s = world?.operation;
  if (!s || game.activeLayer !== 'siege') return [];
  const city = CITIES[s.id];
  if (world.victoryClaimed) {
    const row = province(game, s.id);
    const result = [];
    const convoy=Watch.pose(world);
    if(convoy) return [[convoy.x,convoy.y,Watch.heading(world),'escort',0,row.office.seq]];
    if(Watch.available(row)) {
      const office=Watch.HALLS[s.id];
      result.push([office.x,office.y,Watch.serviceName(s.id,row.hall),'hall',0,row.office.seq]);
    }
    VAULTS.forEach(([x,y], i) => {
      if (!row || row.looted & (1 << i)) return;
      const bonus=i===2 && row.distinction ? ' + '+stockText(...Tactics.FRONT[s.id].prize) : '';
      result.push([x,y,stockText(...city.cache[i])+bonus,'vault',i]);
    });
    if (row?.mode === 'annex') {
      if (row.stock > 0 || row.office.reserve > 0) result.push([30,12,'提取分舵货物','depot',0]);
      const o = row.office;
      if (Town.due(row,timeDay(game))) {
        if (o.started) result.push(...Town.taskMarks(world,row));
        else result.push([...Town.MEETING,Town.currentRequest(s.id,row).name + '的托付','help',0,o.seq]);
      }
      if (o.coop?.built) Relief.COOPS[s.id].stalls.forEach((site,i)=>{
        if (!Relief.open(row,i)) return;
        const label=Relief.ready(row,i)?'领箱':o.coop.focus===i+1?'查看':'调班';
        result.push([...site.to,label+' · '+site.name,'coop',i,o.seq]);
      });
      if (o.helped) Town.CITIES[s.id].districts.forEach((site,i) => {
        const built = !!(o.built & (1 << i));
        const here=row.industry?.kind===i+1;
        const title = here && Industry.ready(row) ? '取货 · ' : o.active === (1 << i) ? '查看' : built ? '转产' : '筹建';
        result.push([site.x,site.y,title + site.name,'district',i,o.seq]);
      });
    }
    return result;
  }
  const result = activeIndices(s).map(i => {
    const [x,y,tag] = city.sites[i];
    return [x, y, tag, isPlate(s, i) ? 'stand' : 'operate', i];
  });
  if (game.player?.x < 18*TILE_SIZE && !(s.id==='cybertianting' && s.bits)) {
    for(const [x,y,i] of Tactics.sidePosts(world)) {
      const side=i?'南':'北';
      const sky=s.id==='cybertianting';
      const lit=s.battle?.phase==='warning' && (sky?Tactics.underBeam(s.battle,x,y):s.battle.pattern===i);
      const cue=sky?lit?'迅速闪出星矛':side+'岸引矛架桥':lit?side+'阵 · 站稳破栅':side+'阵 · 候灯';
      result.push([x,y,cue,'guide',i]);
    }
  }
  if (!result.length && !s.lordDown) {
    const boss = lord(game);
    if (boss) result.push([boss.x / TILE_SIZE - 0.5, boss.y / TILE_SIZE - 0.5, '击败守将', 'duel', 0]);
  }
  return result;
}

// 未入场的同伴也能读到战局与城籍。仅复制已改变的工事，双方背包从不互传。
function currentBattle(game) {
  const world = game.worlds?.siege, s = world?.operation;
  if (!s || game.activeLayer !== 'siege') return null;
  const damage = [];
  if (!world.victoryClaimed) for (const n of s.defenses) {
    const b = decode(world, n)?.building;
    if (!b || b.hp < b.maxHp) damage.push([n, b ? Math.max(1, Math.round(b.hp)) : 0]);
  }
  return { id: s.id, run: game.siegeBattleId, bits: s.bits, hold: +s.hold.toFixed(1),
    front:world.victoryClaimed ? null : Front.snapshot(s,game,world),
    patrol:Watch.snapshot(world),timer: +s.timer.toFixed(1), bypass:s.bypass, lordDown: s.lordDown, damage, field:Tactics.snapshot(s) };
}
export function follow(game, mirror) {
  const w = game.worlds?.siege;
  if (!w?.operation || hasSimulationAuthority(game)) return;
  if (!mirror || mirror.id !== w.operation.id || game.siegeBattleId !== mirror.run) {
    game.exitSiege(false);
    return;
  }
  const alreadyFree = w.victoryClaimed;
  const s = w.operation;
  w._v2SiegeChecked = w._siegeRosterReady = true;
  s.timer = Number.isFinite(mirror.timer) ? Math.max(0, Math.min(mirror.timer, 12)) : 0;
  s.hold = Number.isFinite(mirror.hold) ? Math.max(0, Math.min(mirror.hold, 6)) : 0;
  s.lordDown = !!mirror.lordDown;
  const bits = bound(mirror.bits, 15);
  openFlank(w,bound(mirror.bypass,3) & ~s.bypass);
  for (let bit = 0; bit < 4; bit++) if (bits & (1 << bit)) unseal(w, bit);
  s.bits = bits;
  if (owned(w.settlement)) {
    restoreCity(game, w);
    Watch.mirror(game,w,province(game,s.id),mirror.patrol);
    if(!w.patrol) game.enemies.siege.length = 0;
    if (!alreadyFree) game._renderSiegeVictoryBanner?.();
    return;
  }
  for (const pair of (mirror.damage || [])) {
    if (!Array.isArray(pair) || !s.defenses.includes(pair[0])) continue;
    const t = decode(w, pair[0]);
    if (!t?.building?.hostile) continue;
    if (!pair[1]) clearDefense(w, t.x, t.y);
    else t.building.hp = Math.min(t.building.maxHp, bound(pair[1], 1e6) || 1);
  }
  Front.mirror(s,mirror.front);
  Tactics.mirror(game,w,mirror.field);
}
registerSyncChannel('siege_campaign', {
  intervalSec: 0.5,
  serializeHost(game) { return { provinces: exportLedger(game), fronts: Front.exportFront(game), battle: currentBattle(game) }; },
  hydrateGuest(game, data) {
    if (hasSimulationAuthority(game) || !data || !data.provinces) return;
    game.siegeCampaign = {};
    for (const id of cities) {
      const st = byId(game, id);
      if (!st || !data.provinces[id]) continue;
      const row = normalize(st, data.provinces[id]);
      game.siegeCampaign[id] = row;
      Object.assign(st, { faction: 'player', _capturedByPlayer: true, capturedDay: row.day,
        subjugatedBy: null, relation: 100, color: '#38f9d7' });
      applyMode(st, row);
    }
    Front.hydrate(game,data.fronts);
    game._campaignMirror = validId(data.battle?.id) && typeof data.battle.run === 'string' ? data.battle : null;
    if (game.activeLayer === 'siege') follow(game, game._campaignMirror);
  },
  onHostMigrate(game, isNowHost) {
    if (isNowHost) Front.promote(game);
    game._campaignMirror = null;
    if (isNowHost && game.worlds?.siege?.operation) game._renderSiegeVictoryBanner?.();
  },
});

registerNetCommand('siege:deploy', {
  domain: 'siege', syncChannel: 'siege_campaign', allowGuest: false,
  executeHost(game, { id }) {
    const st = byId(game, id);
    if (!st || !validId(id) || !hasSimulationAuthority(game)) return failure('host_only');
    return game._enterSiege(st, 0);
  },
});
registerNetCommand('siege:join', {
  actorLocal: true,
  executeHost(game, { id }) {
    const m = game._campaignMirror;
    if (!game.multiplayer?.connected || hasSimulationAuthority(game) || !m || m.id !== id) return failure('host_only');
    return game._enterSiege(byId(game, id), 0, m);
  },
});
export function deploy(game, settlement) {
  const result = dispatchNetCommand(game, hasSimulationAuthority(game) ? 'siege:deploy' : 'siege:join', { id: settlement.id });
  if (!result.ok) game.toast?.(messages[result.reason] || '当前无法出征。', 'warn');
  return result.ok;
}
const canRing=p=>p?.bells>0 && (p.held||p.hp<Watch.maxHp(p));
export function tracking(game) {
  const p = game.player;
  if (!p) return null;
  const options = waypoints(game);
  let wp = nearest(p, options);
  if (!wp) return null;
  if (game.worlds?.siege?.victoryClaimed && gap(p,wp[0],wp[1]) > 2.15) {
    const world = game.worlds.siege;
    const pinned = options.find(a => a[3] === world.cityTarget?.kind && a[4] === world.cityTarget.index);
    const task = nearest(p,options.filter(a => a[3] === 'task' || a[3] === 'clear'));
    const batch = province(game,world.operation.id);
    const pickup = Industry.ready(batch) && options.find(a=>a[3]==='district' && a[4]===batch.industry.kind-1);
    const other = nearest(p,options.filter(a => a[3] !== 'district'));
    // 工坊在无事时只保留现场交互，不用常驻箭头反复催促转产。
    const need = options.find(a => a[3] === 'district' && !(province(game,world.operation.id).office.built & (1<<a[4])));
    const errand = options.find(a=>a[3]==='hall' && (batch.hall.packet && batch.hall.active===Watch.CIVIL ||
      Watch.ready(batch.hall,timeDay(game))));
    wp = pinned || task || pickup || errand || other || need;
    if (!wp) return null;
  }
  const [x,y,label,kind,index,seq] = wp;
  const distance = gap(p, x, y);
  const angle = Math.atan2(y + 0.5 - p.y / TILE_SIZE, x + 0.5 - p.x / TILE_SIZE);
  const heading = ['东','东南','南','西南','西','西北','北','东北'][(8 + Math.round(angle * 4 / Math.PI)) % 8];
  return { x, y, label, kind, index, seq, distance, heading,
    interact: distance <= 2.15 && kind !== 'stand' && kind !== 'duel' && kind !== 'guide' &&
      (kind!=='escort' || canRing(game.worlds.siege.patrol)) &&
      (hasSimulationAuthority(game) || !['help','task'].includes(kind) ||
        !Relief.advanced(province(game,game.worlds.siege.operation.id).office)) };
}

// 首次战果与重访分开。入城只读取已结案的损毁坐标和账本，不再调用攻克或战利品流程。
export function rememberVictory(game, world, capture) {
  const op = world.operation, st = world.settlement;
  if (!op || world.victoryClaimed || !campaignWon(op) || !capture?.ok || !hasSimulationAuthority(game) || !owned(st)) return false;
  const ledger = game.siegeCampaign ??= {};
  if (game.siegeFront) delete game.siegeFront[op.id];
  const broken = op.defenses.filter(key => !decode(world, key)?.building);
  const scar = broken.filter(n => !op.stoodDown.has(n));
  ledger[st.id] = normalize(st, { day: timeDay(game), route: op.bits, broken, scar,
    distinction:Tactics.merit(op) && (op.id!=='qingyun' || !!lord(game)), base: st.tax });
  applyMode(st, ledger[st.id]);
  return true;
}

// 重建只改临时攻城层。优先用本局被击毁、且从城内可达的工事缺口。
function restoreStreets(world, row) {
  if (row.mode !== 'annex') return;
  if (row.scar.length && !world.repairPoint && !row.office.cleared) {
    const reachable = new Set([slot(30,13)]);
    for (const n of reachable) {
      const x = n % 44, y = Math.floor(n/44);
      for (const [a,b] of [[x-1,y],[x+1,y],[x,y-1],[x,y+1]]) {
        if (a < 0 || a >= 44 || b < 0 || b >= 30 || reachable.has(slot(a,b))) continue;
        if (!isTileBlocked(world,a,b)) reachable.add(slot(a,b));
      }
    }
    const hit = row.scar.find(n => reachable.has(n) && world.operation.defenses.includes(n));
    world.repairPoint = hit === undefined ? [27,14] : [hit % 44, Math.floor(hit/44)];
  }
  if (!row.office.helped || world._restoredStreets) return;
  const id = world.operation.id;
  for (const [a,y,b] of Town.CITIES[id].crossing) {
    for (let x = a; x <= b; x++) {
      const t = world.tiles[y][x];
      if (t.building && world.operation.defenses.includes(slot(x,y))) {
        t.building = null;
        changed(world,t);
      }
      clearMountainRock(t);
      revealRoute(world,x,y,id === 'cybertianting' ? 'space_deck' : 'stone_floor');
    }
  }
  world._restoredStreets = true;
}

export function restoreCity(game, world) {
  const op = world?.operation;
  if (!op) return false;
  const row = province(game, op.id);
  if (!row) return false;
  if (!world._ordersStoodDown && game.worlds?.siege === world) {
    world._ordersStoodDown = true;
    game.tacticalBar?.setPendingTargetMode?.(null);
    game.colonyHud?.clearSelection?.();
    game.controlMode = 'rpg';
    game.lastTacticalOrder = null;
  }
  world.victoryClaimed = true;
  world.postVictoryDecision = row.mode === 'pending' ? null : row.mode;
  world._winCounted = true;
  world._v2SiegeChecked = world._siegeRosterReady = true;
  for (let bit = 0; bit < 4; bit++) if (row.route & (1 << bit)) unseal(world, bit);
  const broken = new Set(row.broken);
  for (const key of op.defenses) {
    const t = decode(world, key);
    if (!t?.building) continue;
    if (row.mode === 'raze' || broken.has(key) || ['fortress_gate','wood_wall','enemy_barracks'].includes(t.building.id)) {
      t.building = null;
    } else t.building.hostile = false;
    changed(world, t);
  }
  for (let i = 0; i < VAULTS.length; i++) {
    const [x, y] = VAULTS[i];
    const t = world.tiles[y][x];
    if (t?.building?.id !== 'tomb_chest') continue;
    t.building.looted = !!(row.looted & (1 << i));
    changed(world, t);
  }
  const {tx,ty} = world.conquestPedestal;
  const pedestal = world.tiles[ty][tx];
  pedestal.building = { id: 'memorial_stele', dir: 1, hp: 500, maxHp: 500, hostile: false, isConquestBanner: true };
  changed(world, pedestal);
  restoreStreets(world, row);
  game.tacticalBar?.update?.(game);
  return true;
}

function cargo(game, drops, x, y, guest) {
  if (guest) {
    const grantedBatches = drops.map(([itemId,qty]) => ({ itemId, qty, quantity: qty, quality: 'normal', source: 'loot' }));
    return { ok: true, grantedBatches, grantItems: grantedBatches };
  }
  game._scatterSiegeCargo(x, y, drops);
  return { ok: true };
}
const failure = reason => ({ ok: false, reason });

function requestActor(game, ctx) {
  const actor = ctx?.isRemoteGuest ? game.multiplayer?.remotePlayersById?.[ctx.actorId] : game.player;
  return present(actor) && (!ctx?.isRemoteGuest || actor.layer === 'siege') ? actor : null;
}

function reached(game, input) {
  const world = game.worlds?.siege;
  if (!world?.operation || game.activeLayer !== 'siege' || input.run !== game.siegeBattleId ||
      input.id !== world.operation.id || !world.victoryClaimed || world.patrol) return null;
  return world;
}

// 先校验进度，再扣料。援助与跑腿共用同一份诉求，不会各记一次。
function resolveRequest(game, world, row, patch, x, y) {
  const id = world.operation.id;
  const complete = patch.lastHelp != null;
  const first = complete && !row.office.helped;
  const resident = Town.currentRequest(id,row);
  if (resident.kind==='coop') {
    const i=(complete ? row.office.steps : patch.steps)-1;
    const site=Relief.COOPS[id].stalls[i];
    Object.assign(row.office,patch);
    world.cityPreview=null;
    world.cityTarget=complete ? {kind:'coop',index:i} : null;
    const start=patch.started ? '按路标择一取料' : '已接货 · '+site?.finish;
    const label=complete ? site.name+'开张' : start;
    if (complete) {
      applyMode(world.settlement,row);
      const shift=row.office.coop.focus===i+1 ? '每班留税 '+Relief.levy(row)+' 币' : '等候调班';
      game.addLog?.(world.settlement.name+' · '+label+'，'+shift+'。','gold');
      game.toast?.(label+' · '+shift,'good');
    }
    game.spawnFloat?.((x+.5)*TILE_SIZE,(y+.5)*TILE_SIZE-18,label,'#fce8aa');
    game.audio?.play?.(complete?'gong':'click');
    return {ok:true,complete};
  }
  Object.assign(row.office, patch);
  if (first) restoreStreets(world,row);
  const line = first ? Town.CITIES[id].route + '已通' : complete ? resident.name + ' · 心愿已了'
    : patch.cleared ? '断垣已清' : patch.started ? resident.name + ' · 托付于你' : resident.kind === 'relay'
      ? '已取货，送往下一处' : resident.kind === 'lights' ? '灯阵已变' : '一处已修';
  const cx = (x + 0.5) * TILE_SIZE, cy = (y + 0.5) * TILE_SIZE;
  if (complete) {
    const status = Town.stageText(row.office);
    const extra = row.office.extra > 0 ? ' · 余 ' + row.office.extra + ' 班加产' : '';
    game.addLog?.(`${world.settlement.name} · ${resident.name} 的托付已完成。街坊${status}${extra}。`, 'gold');
    game.toast?.(line + ' · ' + status + extra, 'good');
  }
  game.spawnParticles?.(cx,cy,CITIES[id].color,complete ? 22 : 8);
  game.spawnFloat?.(cx,cy-18,line,'#fce8aa');
  game.audio?.play?.(complete ? 'gong' : 'click');
  return { ok:true, complete };
}

function relief(game,input,ctx) {
  const world = reached(game,input);
  const actor = requestActor(game,ctx);
  const row = world && province(game,input.id);
  if (!row || !actor) return failure('not_here');
  if (!(gap(actor,...Town.MEETING) <= 2.15)) return failure('far');
  const patch = Town.advance(world,row,timeDay(game),'supply',0,input.seq);
  if (!patch) return failure('inactive');
  return { ok:true, items:Town.requestGoods(world,row), patch, world, row };
}

registerNetCommand('siege:relief', {
  domain: 'siege', syncChannel: 'siege_campaign', rateLimitMs: 180,
  validate(_game, input) {
    return validId(input?.id) && Number.isInteger(input.seq) ? { ok:true } : failure('inactive');
  },
  prepareGuestEscrow(game,input,ctx) {
    const check = relief(game,input,ctx);
    return check.ok ? { ok:true, fieldCost:true, items:check.items } : check;
  },
  executeHost(game,input,ctx) {
    if (!hasSimulationAuthority(game)) return failure('host_only');
    const check = relief(game,input,ctx);
    if (!check.ok) return check;
    const { items, world, row, patch } = check;
    if (ctx?.isRemoteGuest ? !matchesGuestEscrow(input,items) : !spendPersonalGoods(game,items)) {
      return failure('insufficient_stock');
    }
    return resolveRequest(game,world,row,patch,...Town.MEETING);
  },
});

export function sendGoods(game, id, seq) {
  const result = dispatchNetCommand(game,'siege:relief',{ id, run: game.siegeBattleId, seq });
  if (!result.ok) game.toast?.(messages[result.reason] || '请携带物资到居民身边。','warn');
  return result;
}

function assignDistrict(game, input, ctx) {
  if (!hasSimulationAuthority(game) || ctx?.isRemoteGuest) return failure('host_only');
  const { id, index, seq, road } = input;
  const row = province(game,id);
  const day = timeDay(game);
  const plan = Town.districtPlan(id,row,index,day);
  if (!plan || row.office.seq !== seq || input.day !== day) return failure('inactive');
  if (plan.reason) return failure(plan.reason);
  const actor = requestActor(game,ctx);
  if (!actor) return failure('not_here');
  const { site } = plan;
  if (road === true) {
    if (game.activeLayer !== 'surface' || !plan.built || row.level !== 2 || row.office.helped < 3) return failure('no_road');
  } else {
    if (!reached(game,input)) return failure('not_here');
    if (!(gap(actor,site.x,site.y) <= 2.15)) return failure('far');
  }
  if (plan.cost && !spendPersonalGoods(game, plan.cost)) return failure('insufficient_stock');
  const o = row.office;
  o.seq++;
  o.built |= plan.bit;
  o.active = plan.bit;
  o.lastShift = day;
  const st = byId(game,id);
  applyMode(st,row);
  const [item, qty] = Town.output(id,row,CITIES[id].supply);
  game.addLog?.(`${st.name} · ${site.name}开工，明日起日产 ${stockText(item,qty)}，日税 ${st.tax} 币。`, 'gold');
  game.toast?.(site.name + (plan.built ? '已接班' : '已建成') + ' · 明日起供货', 'good');
  if (!road) {
    const sw = game.worlds.siege;
    sw.cityPreview = null;
    sw.cityTarget = null;
    game.spawnParticles?.((site.x+0.5)*TILE_SIZE,(site.y+0.5)*TILE_SIZE,CITIES[id].color,24);
  }
  game.audio?.play?.('gong');
  return { ok:true };
}

registerNetCommand('siege:district', {
  domain:'siege', syncChannel:'siege_campaign', allowGuest:false,
  validate(_game, input) {
    return validId(input?.id) && (input.index === 0 || input.index === 1) && Number.isSafeInteger(input.seq)
      ? { ok:true } : failure('inactive');
  },
  executeHost: assignDistrict,
});

export function assign(game, id, index, seq, day, road = false) {
  const result = dispatchNetCommand(game,'siege:district',{ id,index,seq,day,road,run:game.siegeBattleId });
  if (!result.ok) game.toast?.(messages[result.reason] || '这份派工已变动。','warn');
  return result;
}

function act(game, input, ctx) {
  if (!hasSimulationAuthority(game)) return failure('host_only');
  const world = game.worlds?.siege, op = world?.operation;
  if (!op || game.activeLayer !== 'siege' || op.id !== input.id || input.run !== game.siegeBattleId) return failure('not_here');
  const actor = requestActor(game,ctx);
  if (!actor) return failure('not_here');
  const mark = waypoints(game).find(w => w[3] === input.kind && w[4] === input.index);
  if (!mark) return failure('inactive');
  const [x,y,,kind,i] = mark;
  if (!(gap(actor, x,y) <= 2.15)) return failure('far');
  if (kind === 'operate') {
    if (op.id==='mojia') Tactics.reverseTower(game,world,i);
    if (op.id==='baigu' && !lord(game) && op.battle) op.battle.missed=true;
    light(game, world, i);
    return { ok: true };
  }
  const row = province(game, op.id);
  if (!row || !world.victoryClaimed) return failure('unclaimed');
  const city = CITIES[op.id];
  if (kind==='escort') return Watch.ring(game,world,row,actor,input.seq);
  if (kind === 'help' || kind === 'task' || kind === 'clear') {
    if (ctx?.isRemoteGuest && Relief.advanced(row.office)) return failure('host_only');
    const patch = Town.advance(world,row,timeDay(game),kind,i,input.seq);
    return patch ? resolveRequest(game,world,row,patch,x,y) : failure('inactive');
  }
  const cx = (x + 0.5) * TILE_SIZE, cy = (y + 0.5) * TILE_SIZE;
  if (kind === 'vault') {
    const tile = world.tiles[y][x];
    if (tile.building?.id !== 'tomb_chest' || tile.building.looted || row.looted & (1 << i)) return failure('inactive');
    row.looted |= 1 << i;
    tile.building.looted = true;
    changed(world, tile);
    game.audio?.play?.('coin');
    const drops=[city.cache[i], ['credits', 54 + i * 18]];
    if (i===2 && row.distinction) drops.push(Tactics.FRONT[op.id].prize);
    return cargo(game,drops,cx,cy,ctx?.isRemoteGuest);
  }
  if (kind === 'depot') {
    const goods = Town.inventory(op.id,row,city.supply);
    if (!goods.length) return failure('inactive');
    row.stock = row.office.reserve = 0;
    return cargo(game,goods,cx,cy,ctx.isRemoteGuest);
  }
  return failure('inactive');
}

export const messages = {
  off_shift: '请先调该坊当值。',
  in_progress: '住户正在赶工，本批交货后可以换班。',
  no_target: '尚无可支援的目标，已保留调令。',
  working: '这处街区已开工。',
  busy: '工匠今日已换班，明日可以调回。',
  no_workshop: '先修复本城工坊。',
  no_favor: '先办妥一桩城民托付。',
  second_favor: '再帮一户人家，就能开建另一坊。',
  no_road: '需已通商路并办妥三桩托付，才可从宗门调班。',
  host_only: '由房主指挥战局与分舵。',
  inactive: '此处已结算，查看下一处标记。',
  far: '请靠近地标。',
  not_here: '战场已变，请查看星图。',
  insufficient_stock: '建材不足。请在宗门仓库旁或备齐随身材料后动工。',
};
export function interact(game, target = tracking(game)) {
  const op = game.worlds?.siege?.operation;
  if (!op || !target) return false;
  if (target.kind==='hall' || target.kind==='coop') {
    const mark=tracking(game);
    if(!mark?.interact || mark.kind!==target.kind || mark.index!==target.index) return false;
    game.worlds.siege.cityTarget={kind:mark.kind,index:mark.index};
    game.worlds.siege.cityPreview=null;
    game._renderSiegeVictoryBanner?.();
    return true;
  }
  if (target.kind === 'district') {
    const mark = tracking(game);
    if (!mark?.interact || mark.kind !== 'district' || mark.index !== target.index) return false;
    game.worlds.siege.cityTarget = {kind:'district',index:target.index};
    game.worlds.siege.cityPreview = target.index;
    game._renderSiegeVictoryBanner?.();
    return true;
  }
  const result = dispatchNetCommand(game, 'siege:field', {
    id: op.id, run: game.siegeBattleId, kind: target.kind, index: target.index, seq: target.seq,
  });
  if (!result.ok) game.toast?.(messages[result.reason] || '尚未解锁。', 'warn');
  return !!result.ok;
}
export function openVault(game, tile) {
  const world = game.worlds?.siege;
  if (!world?.operation || game.activeLayer !== 'siege') return false;
  if (!world.victoryClaimed) {
    game.toast?.('城印未归，金库仍封。', 'warn');
    return false;
  }
  const index = VAULTS.findIndex(([x,y]) => tile === world.tiles[y][x]);
  return index >= 0 && interact(game, { kind: 'vault', index });
}

registerNetCommand('siege:field', {
  domain: 'siege', syncChannel: 'siege_campaign', rateLimitMs: 120,
  validate(_game, input) {
    return validId(input?.id) && Number.isInteger(input.index) && ['operate','vault','depot','help','task','clear','escort'].includes(input.kind)
      ? { ok: true } : failure('inactive');
  },
  executeHost: act,
  applyAck(game, result) {
    if (result.ok && result.grantedBatches?.length) game.audio?.play?.('coin');
  },
});

export function development(row) {
  if (!row || row.mode === 'pending') return null;
  if (row.mode === 'raze') return 'rebuild';
  if (row.level === 0) return 'workshop';
  if (row.level === 1) return 'caravan';
  return null;
}

function commission(game, { id, choice }) {
  if (!hasSimulationAuthority(game)) return failure('host_only');
  const row = province(game, id);
  const st = byId(game, id);
  if (!row || !owned(st)) return failure('not_here');
  const active = game.activeLayer === 'siege' ? game.worlds?.siege : null;
  if (active && (!active.victoryClaimed || active.operation?.id !== id)) return failure('not_here');
  if (choice === 'annex' || choice === 'raze') {
    if (!active || row.mode !== 'pending') return failure('inactive');
    row.mode = choice;
    if (choice === 'raze') {
      game._scatterSiegeCargo(game.player.x, game.player.y, [
        ['iron', 45], ['stone', 70], ['spirit_stone', 18], ['credits', 360],
      ]);
      game.addScreenShake?.(6);
    }
  } else {
    if (!Object.hasOwn(COSTS, choice) || development(row) !== choice) return failure('inactive');
    if (!spendPersonalGoods(game, COSTS[choice])) return failure('insufficient_stock');
    if (choice === 'rebuild') row.mode = 'annex';
    else row.level += 1;
  }
  applyMode(st, row);
  if (active) restoreCity(game, active);
  const label = describeProvince(row);
  game.audio?.play?.(choice === 'raze' ? 'cannon' : 'gong');
  game.addLog?.(`${st.name} · ${label}。${row.mode === 'raze' ? '拆解城防，停收贡税与特产。' : CITIES[id].charter}`, 'gold');
  game.toast?.(`${st.name} · ${label}`, 'good');
  return { ok: true };
}
registerNetCommand('siege:commission', {
  domain: 'siege', syncChannel: 'siege_campaign', allowGuest: false, executeHost: commission,
});
export function manage(game, id, choice) {
  const result = dispatchNetCommand(game, 'siege:commission', { id, choice });
  if (!result.ok) game.toast?.(messages[result.reason] || '此处置已失效。', 'warn');
  return !!result.ok;
}

// 只在新日结算。两坊分开存货，余量不足时按实发数量出库。
export function collectTribute(game) {
  const result = { tax: 0, science: 0, due: new Set(), branches: 0 };
  if (!hasSimulationAuthority(game)) return result;
  for (const st of game.settlements || []) {
    if (!owned(st) || st.id === 'capital' || result.due.has(st.id)) continue;
    const row = province(game, st.id);
    const day = timeDay(game);
    if (row) {
      if (row.mode === 'raze' || day <= row.paid || day <= row.day) continue;
      row.paid = day;
      if (row.office.coop?.focus) applyMode(st,row);
    }
    result.due.add(st.id);
    result.tax += bound(st.tax, 1e6);
    result.science += st.outpostMode === 'tribute_branch' ? 14 : 8;
    if (row?.mode !== 'annex') continue;
    result.branches++;
    if (!row.level) continue;
    const staple = CITIES[st.id].supply;
    const [key,qty] = Town.output(st.id,row,staple);
    const batch = key === staple[0] ? row : row.office;
    const field = batch === row ? 'stock' : 'reserve';
    if (Relief.morning(game,st.id,row)) applyMode(st,row);
    const update=Watch.morning(row,day);
    if(update) {
      applyMode(st,row);
      if(update==='stocked') game.addLog?.(st.name+' · '+Watch.serviceName(st.id,row.hall)+'备好一份行装。','gold');
    }
    if (Industry.workDay(row,day)) {
      // Household jobs replace a shift. Keep existing lots and earned bonus shifts intact.
      if (Industry.ready(row)) {
        applyMode(st,row);
        game.addLog?.(st.name+' · '+Industry.current(st.id,row).name+'竣工，请前往当值工坊取货。','gold');
      }
    } else {
      const cap = qty * Town.storageDays(row);
      batch[field] = Math.min(cap, batch[field] + qty);
      if (row.office.extra && batch[field] + qty <= cap) {
        batch[field] += qty;
        row.office.extra--;
      }
    }
    if (row.level === 2) {
      let free = storageRoom(game);
      const goods = Town.inventory(st.id,row,staple);
      // 优先清发已停产的旧货，防止有限仓位让旧货永久滞留。
      if (goods[0]?.[0] === key) goods.reverse();
      for (const [item, quantity] of goods) {
        const moved = Math.min(quantity, free);
        if (!moved || !game.addItem) continue;
        if (game.addItem(item, moved, { toWarehouse: true }) === false) continue;
        free -= moved;
        if (item === staple[0]) row.stock -= moved;
        else row.office.reserve -= moved;
        game.addLog?.(`${st.name}商队送抵 ${stockText(item,moved)}。`, 'gold');
      }
    }
  }
  return result;
}

// District commissions share the office ticket with shift changes, handovers
// and requests. Any earlier dialog becomes stale as soon as a job is accepted.
registerNetCommand('siege:industry', {
  domain:'siege', syncChannel:'siege_campaign', allowGuest:false,
  validate(_game,input) {
    return validId(input?.id) && (input.index===0||input.index===1) && Number.isSafeInteger(input.seq) &&
      Number.isSafeInteger(input.day) && ['order','claim'].includes(input.action) ? {ok:true}:failure('inactive');
  },
  executeHost(game,input,ctx) {
    if(!hasSimulationAuthority(game) || ctx?.isRemoteGuest) return failure('host_only');
    const w=reached(game,input),actor=requestActor(game,ctx);
    if(!w || !actor || !validId(input.id)) return failure('not_here');
    const row=province(game,input.id);
    const job=Industry.plan(input.id,row,input.index);
    if(!job || input.seq!==row.office.seq || input.day!==timeDay(game)) return failure('inactive');
    if(job.reason) return failure(job.reason);
    const site=Town.CITIES[input.id].districts[input.index];
    if(!(gap(actor,site.x,site.y)<=2.15)) return failure('far');
    const x=(site.x+.5)*TILE_SIZE,y=(site.y+.5)*TILE_SIZE;
    if(input.action==='order' && !job.funded) {
      if(!spendPersonalGoods(game,job.cost)) return failure('insufficient_stock');
      Industry.start(row,job.kind,input.day);
      game.addLog?.(w.settlement.name+' · '+job.name+'，街坊接单，三日后交货。','gold');
      game.toast?.(job.name+' · 暂停日常生产三日','good');
    } else if(input.action==='claim' && job.delivered && typeof game._scatterSiegeCargo==='function') {
      const drops=Industry.deliver(row,job);
      if(!drops) return failure('inactive');
      cargo(game,drops,x,y,false);
      game.addLog?.(w.settlement.name+' · '+job.name+'交货。'+job.next+'。','gold');
      game.toast?.(job.name+'交货 · '+job.next,'good');
    } else return failure('inactive');
    applyMode(w.settlement,row);
    game.spawnParticles?.(x,y,CITIES[input.id].color,22);
    game.audio?.play?.('gong');
    return {ok:true};
  },
});
export function order(game,id,index,seq,day,action) {
  const res=dispatchNetCommand(game,'siege:industry',{id,index,seq,day,action,run:game.siegeBattleId});
  if(!res.ok) game.toast?.(messages[res.reason] || '工单已失效。','warn');
  return res;
}

export function helpFrom(game) {
  const w=game.worlds?.siege;
  if(!w?.operation?.battle || w.victoryClaimed || w.operation.battle.support || game.activeLayer!=='siege') return [];
  return cities.filter(id=>id!==w.operation.id && game.siegeCampaign?.[id]?.industry?.aid>0 && owned(byId(game,id)));
}
registerNetCommand('siege:support', {
  domain:'siege', syncChannel:'siege_campaign', allowGuest:false,
  validate(_game,input) { return validId(input?.id)?{ok:true}:failure('inactive'); },
  executeHost(game,{id,run},ctx) {
    if(!hasSimulationAuthority(game) || ctx?.isRemoteGuest) return failure('host_only');
    const w=game.worlds?.siege;
    if(run!==game.siegeBattleId || !helpFrom(game).includes(id) || campaignWon(w.operation)) return failure('inactive');
    if(!Tactics.support(game,w,id,changed)) return failure('no_target');
    game.siegeCampaign[id].industry.aid--;
    const title=byId(game,id).name+' · '+Industry.WORKS[id].aid;
    game.addLog?.(title+'支援到场。','gold');
    game.toast?.(title+' · 本战已调援','good');
    game.audio?.play?.('gong');
    return {ok:true};
  },
});
export function callAid(game,id,run) {
  const result=dispatchNetCommand(game,'siege:support',{id,run});
  if(!result.ok) game.toast?.(messages[result.reason] || '援军未到。','warn');
  return result;
}

function counterRequest(input) {
  return validId(input?.id) && (input.index===0 || input.index===1) &&
    ['pause','start','claim','retake'].includes(input.action) && typeof input.road==='boolean' &&
    Number.isSafeInteger(input.seq) && Number.isSafeInteger(input.day);
}
registerNetCommand('siege:counter',{
  domain:'siege',syncChannel:'siege_campaign',allowGuest:false,
  validate(_g,input) { return counterRequest(input) || failure('inactive'); },
  executeHost(game,input,ctx) {
    if (!hasSimulationAuthority(game) || ctx?.isRemoteGuest) return failure('host_only');
    if (!counterRequest(input)) return failure('inactive');
    const {id,index,action,day,seq,road}=input;
    const row=province(game,id), actor=requestActor(game,ctx);
    if (!row || !actor || row.office.seq!==seq || timeDay(game)!==day) return failure('inactive');
    const site=Relief.COOPS[id].stalls[index];
    if (road) {
      if (game.activeLayer!=='surface' || row.level!==2 || action==='claim' || action==='retake') return failure('no_road');
    } else {
      if (!reached(game,input)) return failure('not_here');
      if (action!=='retake' && !(gap(actor,...site.to)<=2.15)) return failure('far');
    }
    if (!Relief.arrange(game,id,row,index,action)) return failure('inactive');
    applyMode(byId(game,id),row);
    const label=action==='retake' ? '已退回原料，按路标重新取料' : action==='claim' ? Relief.cargo(site)+'已卸货' :
      action==='pause' ? '停筹，旧货保留' : '今起当班';
    game.toast?.(site.name+' · '+label,'good');
    game.audio?.play?.('gong');
    return {ok:true};
  },
});

export function counter(game,id,index,seq,day,action,road=false) {
  const out=dispatchNetCommand(game,'siege:counter',{id,index,seq,day,action,road,run:game.siegeBattleId});
  if (!out.ok) game.toast?.(messages[out.reason]||'互助社安排已变，请重新查看。','warn');
  return out;
}

registerNetCommand('siege:hall',{
  domain:'siege',syncChannel:'siege_campaign',allowGuest:false,
  validate(_game,input) {
    return validId(input?.id) && typeof input.run==='string' && Watch.ACTIONS.includes(input.action) &&
      Number.isSafeInteger(input.seq) && Number.isSafeInteger(input.day) ? {ok:true}:failure('inactive');
  },
  executeHost(game,input,ctx) {
    if(!hasSimulationAuthority(game) || ctx?.isRemoteGuest) return failure('host_only');
    const w=reached(game,input);
    if(!w) return failure('not_here');
    const row=province(game,input.id);
    if(!row || input.seq!==row.office.seq || input.day!==timeDay(game)) return failure('inactive');
    const result=Watch.enact(game,w,row,input.day,input.action,spendPersonalGoods);
    if(result.ok) applyMode(w.settlement,row);
    return result;
  },
});
export function hall(game,id,seq,day,action) {
  const out=dispatchNetCommand(game,'siege:hall',{id,seq,day,action,run:game.siegeBattleId});
  if(!out.ok) game.toast?.(messages[out.reason]||'公所安排已变，请重新查看。','warn');
  return out;
}
export function tickPatrol(game,world,dt,create) {
  if(!world?.patrol || !hasSimulationAuthority(game)) return;
  const row=province(game,world.operation.id);
  if(Watch.tick(game,world,row,dt,create)==='won') applyMode(world.settlement,row);
}
