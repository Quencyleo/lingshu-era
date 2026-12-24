// 万象生态 · 实体聚落城市 · 撞山跨海巨型泰坦 Boss（v4.0.0 纯原创模块）
// 1) 六大特色生态群落（温泉谷/落樱林/黑曜裂谷/孢子湿地/寒霜松岭/古石遗迹）与环境增益
// 2) 五座可步行进入的实体聚落与城池（青云镇/铁炉堡/百草药谷/北境雪城/赤炎港城），含城墙、房舍、商铺与互动镇民
// 3) 三尊真正「撞山跨海」的巨型世界泰坦 Boss（移山巨猿/跨海沧龙/焚天熔岩巨像），严格避开安全区与聚落
import { TILE_SIZE, ITEMS, BUILDINGS, ENEMY_TYPES } from './config.js';
import * as World from './world.js';
import { createEnemy, createDisciple, damageEnemy } from './entities.js';

export const ECOLOGY_BIOMES = Object.freeze({
  hot_spring_valley: Object.freeze({
    id: 'hot_spring_valley', name: '碧波温泉谷', dx: -30, dy: 34, radius: 18,
    particleColor: '#7dd3fc', particleKind: 'steam',
    desc: '地热灵泉涌动，靠近温泉可快速恢复气血与灵气',
  }),
  blossom_grove: Object.freeze({
    id: 'blossom_grove', name: '落樱桃林', dx: 34, dy: -28, radius: 20,
    particleColor: '#f9a8d4', particleKind: 'petal',
    desc: '漫山粉樱飞舞，盛产浆果与草药，温顺群兽栖息于此',
  }),
  obsidian_rift: Object.freeze({
    id: 'obsidian_rift', name: '赤炎黑曜裂谷', dx: 64, dy: -16, radius: 22,
    particleColor: '#fb923c', particleKind: 'ember',
    desc: '火山岩浆裂谷，遍布玄铁、煤炭与灼热地火矿脉',
  }),
  spore_mire: Object.freeze({
    id: 'spore_mire', name: '幽光孢子湿地', dx: -54, dy: 12, radius: 20,
    particleColor: '#38f9d7', particleKind: 'firefly',
    desc: '荧光萤火与珍稀蘑菇遍布的神秘湿地',
  }),
  frost_highlands: Object.freeze({
    id: 'frost_highlands', name: '寒霜松岭', dx: 6, dy: -54, radius: 22,
    particleColor: '#e0f2fe', particleKind: 'snow',
    desc: '常年飞雪的高寒松岭，蕴含冰晶矿脉与北境城关',
  }),
  amber_coast: Object.freeze({
    id: 'amber_coast', name: '沧澜海岸绿洲', dx: 50, dy: 44, radius: 22,
    particleColor: '#fde68a', particleKind: 'sunmote',
    desc: '海风和煦的贸易水域与港城商道',
  }),
});

export const TOWN_DEFS = Object.freeze([
  Object.freeze({
    id: 'qingyun_town', name: '青云镇', subtitle: '田园商贸集镇',
    dx: 36, dy: -8, halfW: 7, halfH: 6, walled: false,
    npcName: '镇长·林伯', npcRole: 'market',
    greeting: '远客光临青云镇！镇上备有种子、粮肉与急缺人手，随时可交易或招揽门人。',
    recruitCost: 50, healCost: 0,
    buildings: [
      [-4, -3, 'house'], [3, -3, 'house'], [-4, 2, 'house'], [4, 2, 'house'],
      [0, -3, 'tavern_counter'], [3, 0, 'butcher_table'], [-3, 0, 'shipping_bin'],
      [0, 3, 'campfire'], [-2, 3, 'keg_brewer'], [2, 3, 'bee_house'],
    ],
  }),
  Object.freeze({
    id: 'ironforge_city', name: '铁炉堡', subtitle: '重工城防要塞城',
    dx: -44, dy: -16, halfW: 8, halfH: 7, walled: true,
    npcName: '铸造总管·铁山', npcRole: 'smith',
    greeting: '铁炉堡炉火千年不熄！城里可直购精铁弹药、整编铁甲兵，或打探北境巨兽动向。',
    recruitCost: 75, healCost: 15,
    buildings: [
      [-5, -4, 'furnace'], [-3, -4, 'furnace'], [3, -4, 'assembler'], [5, -4, 'armory'],
      [-4, 3, 'house'], [4, 3, 'house'], [0, -3, 'storage_hub'], [0, 3, 'campfire'],
      [-6, -5, 'turret'], [6, -5, 'turret'], [-6, 5, 'turret'], [6, 5, 'turret'],
    ],
  }),
  Object.freeze({
    id: 'herb_valley', name: '百草药谷', subtitle: '温泉疗愈药村',
    dx: -28, dy: 36, halfW: 6, halfH: 6, walled: false, hotSpring: true,
    npcName: '药谷长老·白芷', npcRole: 'healer',
    greeting: '百草药谷地热温润，泡一泡温泉便可百伤尽愈，也可换取丹药与珍稀草药。',
    recruitCost: 55, healCost: 0,
    buildings: [
      [-4, -3, 'alchemy_stove'], [3, -3, 'house'], [-4, 2, 'house'], [3, 2, 'preserves_jar'],
      [0, -3, 'med_bed'], [0, 3, 'campfire'],
    ],
  }),
  Object.freeze({
    id: 'frost_citadel', name: '北境雪城', subtitle: '极北冰原石城',
    dx: 8, dy: -56, halfW: 8, halfH: 7, walled: true,
    npcName: '镇北都尉·萧寒', npcRole: 'bounty',
    greeting: '北境风雪之外已有巨型古兽出没，撞山断水无人能挡！若能斩杀，全城重赏。',
    recruitCost: 80, healCost: 10,
    buildings: [
      [-4, -4, 'house'], [4, -4, 'house'], [-4, 3, 'house'], [4, 3, 'armory'],
      [0, -3, 'campfire'], [-2, 0, 'campfire'], [2, 0, 'campfire'],
      [-6, -5, 'tesla_turret'], [6, -5, 'tesla_turret'],
    ],
  }),
  Object.freeze({
    id: 'ember_port', name: '赤炎港城', subtitle: '沧澜水陆商港',
    dx: 52, dy: 42, halfW: 7, halfH: 6, walled: true,
    npcName: '港城掌柜·海万金', npcRole: 'trade',
    greeting: '南来北往的货船皆在赤炎港停泊！可高价出货，也可打听跨海沧龙的行踪。',
    recruitCost: 65, healCost: 10,
    buildings: [
      [-4, -3, 'storage_hub'], [4, -3, 'house'], [-4, 2, 'house'], [4, 2, 'shipping_bin'],
      [0, -3, 'tavern_counter'], [0, 3, 'campfire'], [2, 2, 'keg_brewer'],
    ],
  }),
]);

export const COLOSSAL_TITAN_DEFS = Object.freeze([
  Object.freeze({
    id: 'titan_mountain_ape',
    name: '移山巨猿 · 镇岳霸王',
    dx: -62, dy: -46,
    hp: 9500, dmg: 68, speed: 78, sizePx: 112,
    canSmashMountain: true, canCrossWater: false, leavesLava: false,
    accent: '#f59e0b',
    desc: '百丈巨猿，暴走冲锋时直接撞碎沿途山岩与石墙，震落矿脉碎石！',
  }),
  Object.freeze({
    id: 'titan_sea_leviathan',
    name: '跨海沧龙 · 镇海玄鲸',
    dx: 70, dy: 52,
    hp: 11000, dmg: 76, speed: 92, sizePx: 120,
    canSmashMountain: false, canCrossWater: true, leavesLava: false,
    accent: '#38bdf8',
    desc: '横渡沧海的太古巨兽，无视深水大江跨海突进，跃海震波掀起狂涛！',
  }),
  Object.freeze({
    id: 'titan_magma_colossus',
    name: '焚天熔岩巨像 · 地火泰坦',
    dx: 74, dy: -26,
    hp: 13500, dmg: 88, speed: 68, sizePx: 118,
    canSmashMountain: true, canCrossWater: true, leavesLava: true,
    accent: '#f97316',
    desc: '踏山跨海的灭世火山巨像，所过之处山崩石裂、地表灼裂出熔岩地缝！',
  }),
]);

function isProtectedFromTerrainDestruction(world, tx, ty) {
  if (!world) return true;
  if (World.isInSafeZone(world, tx, ty, true)) return true;
  const ctr = World.getSafeZoneCenter(world);
  if (Math.hypot(tx - ctr.tx, ty - ctr.ty) <= World.SAFE_ZONE_RADIUS_TILES + 3) return true;
  for (const town of TOWN_DEFS) {
    const tcx = ctr.tx + town.dx;
    const tcy = ctr.ty + town.dy;
    if (Math.abs(tx - tcx) <= town.halfW + 3 && Math.abs(ty - tcy) <= town.halfH + 3) return true;
  }
  return false;
}

export function getTownCoords(world) {
  const ctr = World.getSafeZoneCenter(world);
  return TOWN_DEFS.map(t => ({
    ...t,
    cx: ctr.tx + t.dx,
    cy: ctr.ty + t.dy,
    worldX: (ctr.tx + t.dx + 0.5) * TILE_SIZE,
    worldY: (ctr.ty + t.dy + 0.5) * TILE_SIZE,
  }));
}

export function getEcologyZoneAt(world, tx, ty) {
  if (!world) return null;
  const ctr = World.getSafeZoneCenter(world);
  for (const eco of Object.values(ECOLOGY_BIOMES)) {
    const ecx = ctr.tx + eco.dx;
    const ecy = ctr.ty + eco.dy;
    if (Math.hypot(tx - ecx, ty - ecy) <= eco.radius) return eco;
  }
  return null;
}

export function getTownAt(world, tx, ty) {
  if (!world) return null;
  const ctr = World.getSafeZoneCenter(world);
  for (const town of TOWN_DEFS) {
    const tcx = ctr.tx + town.dx;
    const tcy = ctr.ty + town.dy;
    if (Math.abs(tx - tcx) <= town.halfW + 1 && Math.abs(ty - tcy) <= town.halfH + 1) {
      return { ...town, cx: tcx, cy: tcy };
    }
  }
  return null;
}

// 实体化聚落城市到地表世界（幂等，只铺设一次，自动避让水体并修通主路）
export function stampTownsAndEcology(game) {
  const world = game?.worlds?.surface;
  if (!world || world._livingWorldStamped) return;
  world._livingWorldStamped = true;
  const ctr = World.getSafeZoneCenter(world);
  const towns = getTownCoords(world);
  world.towns = towns;

  if (!Array.isArray(game.townNpcs)) game.townNpcs = [];

  for (const town of towns) {
    const { cx, cy, halfW, halfH, walled } = town;
    for (let dy = -halfH; dy <= halfH; dy++) {
      for (let dx = -halfW; dx <= halfW; dx++) {
        const tx = cx + dx;
        const ty = cy + dy;
        const t = World.getTile(world, tx, ty, true);
        if (!t) continue;
        t.rock = null;
        t.resource = null;
        t.ruin = null;
        t.crop = null;
        t.overheadMountain = false;
        const isBorder = Math.abs(dx) === halfW || Math.abs(dy) === halfH;
        const isGate = (Math.abs(dx) <= 1 && Math.abs(dy) === halfH) || (Math.abs(dy) <= 1 && Math.abs(dx) === halfW);
        const isRoad = dx === 0 || dy === 0;
        t.ground = (town.id === 'frost_citadel' && !isRoad) ? 'stone_floor' : 'courtyard';
        t.isCourtyard = true;
        t.townId = town.id;

        if (walled && isBorder && !isGate) {
          t.building = {
            id: town.id === 'frost_citadel' ? 'brick_wall' : 'wood_wall',
            hp: 450, maxHp: 450, blueprint: false, hostile: false, townOwned: true,
          };
        } else {
          t.building = null;
        }
        World.markTileDirty(world, t);
      }
    }

    // 药谷天然疗愈温泉池
    if (town.hotSpring) {
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -2; dx <= -1; dx++) {
          const st = World.getTile(world, cx + dx, cy + dy, true);
          if (!st) continue;
          st.ground = 'water';
          st.isCourtyard = false;
          st.hotSpring = true;
          st.building = null;
          World.markTileDirty(world, st);
        }
      }
    }

    // 铺设城内建筑（均为我方友好设施，绝不敌对）
    for (const [bx, by, bId] of town.buildings) {
      if (!BUILDINGS[bId]) continue;
      const bt = World.getTile(world, cx + bx, cy + by, true);
      if (!bt) continue;
      bt.building = {
        id: bId,
        hp: BUILDINGS[bId].hp || 200,
        maxHp: BUILDINGS[bId].hp || 200,
        blueprint: false,
        hostile: false,
        townOwned: true,
      };
      World.markTileDirty(world, bt);
    }

    // 生成聚落主理 NPC + 2 名漫步镇民（供交谈/贸易/招募/疗伤）
    if (!game.townNpcs.some(n => n.townId === town.id && n.isLeader)) {
      game.townNpcs.push({
        id: `npc_${town.id}_leader`,
        townId: town.id,
        townName: town.name,
        name: town.npcName,
        role: town.npcRole,
        isLeader: true,
        greeting: town.greeting,
        recruitCost: town.recruitCost,
        healCost: town.healCost,
        x: (cx + 0.5) * TILE_SIZE,
        y: (cy - 0.5) * TILE_SIZE,
        homeX: (cx + 0.5) * TILE_SIZE,
        homeY: (cy - 0.5) * TILE_SIZE,
        layer: 'surface',
        wanderTimer: 2,
      });
      const citizenNames = ['镇民·阿福', '行脚客·青衣', '护城卫士'];
      for (let k = 0; k < 2; k++) {
        const ox = (k === 0 ? -2.5 : 2.5) * TILE_SIZE;
        const oy = 1.5 * TILE_SIZE;
        game.townNpcs.push({
          id: `npc_${town.id}_c${k}`,
          townId: town.id,
          townName: town.name,
          name: citizenNames[(town.dx + k + 10) % citizenNames.length],
          role: 'citizen',
          isLeader: false,
          greeting: `${town.name}近日太平，听说远郊荒野有撞山跨海的巨兽出没，掌门出门小心！`,
          x: (cx + 0.5) * TILE_SIZE + ox,
          y: (cy + 0.5) * TILE_SIZE + oy,
          homeX: (cx + 0.5) * TILE_SIZE + ox,
          homeY: (cy + 0.5) * TILE_SIZE + oy,
          layer: 'surface',
          wanderTimer: 1.5 + k * 1.2,
        });
      }
    }
  }

  // 铺设特色生态群落地标微景（温泉眼 / 樱桃林 / 黑曜晶簇 / 荧光菌丛）
  for (const eco of Object.values(ECOLOGY_BIOMES)) {
    const ecx = ctr.tx + eco.dx;
    const ecy = ctr.ty + eco.dy;
    if (eco.id === 'hot_spring_valley') {
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -2; dx <= 2; dx++) {
          if (dx * dx + dy * dy <= 5) {
            const t = World.getTile(world, ecx + dx, ecy + dy, true);
            if (t && !t.townId) {
              t.ground = 'water'; t.rock = null; t.resource = null; t.hotSpring = true;
              World.markTileDirty(world, t);
            }
          }
        }
      }
    } else if (eco.id === 'blossom_grove') {
      for (let i = 0; i < 10; i++) {
        const ang = (i / 10) * Math.PI * 2;
        const r = 4 + (i % 3) * 3;
        const t = World.getTile(world, ecx + Math.round(Math.cos(ang) * r), ecy + Math.round(Math.sin(ang) * r), true);
        if (t && !t.townId && t.ground !== 'water' && !t.building) {
          t.rock = null;
          t.resource = { type: i % 2 === 0 ? 'berry_bush' : 'wild_herb', hp: 20, maxHp: 20, forage: true };
          World.markTileDirty(world, t);
        }
      }
    } else if (eco.id === 'obsidian_rift') {
      for (let i = -4; i <= 4; i++) {
        const t = World.getTile(world, ecx + i, ecy + Math.round(Math.sin(i * 0.7) * 2), true);
        if (t && !t.townId && !t.building) {
          t.ground = Math.abs(i) <= 2 ? 'lava_moat' : 'glassed_crater';
          t.rock = null;
          World.markTileDirty(world, t);
        }
      }
    } else if (eco.id === 'spore_mire') {
      for (let i = 0; i < 10; i++) {
        const ang = (i / 10) * Math.PI * 2;
        const r = 3 + (i % 4) * 2;
        const t = World.getTile(world, ecx + Math.round(Math.cos(ang) * r), ecy + Math.round(Math.sin(ang) * r), true);
        if (t && !t.townId && !t.building && t.ground !== 'water') {
          t.rock = null;
          t.resource = { type: 'wild_shroom', hp: 18, maxHp: 18, forage: true };
          World.markTileDirty(world, t);
        }
      }
    }
  }

  // 刷新三尊撞山跨海巨型世界泰坦 Boss（若尚未存活且未被击败）
  ensureColossalTitans(game);
}

export function ensureColossalTitans(game) {
  const world = game?.worlds?.surface;
  if (!world) return;
  game.enemies ??= {};
  if (!Array.isArray(game.enemies.surface)) game.enemies.surface = [];
  const ctr = World.getSafeZoneCenter(world);
  const defeated = game.stats?.titansDefeated || {};

  for (const def of COLOSSAL_TITAN_DEFS) {
    if (defeated[def.id]) continue;
    if (game.enemies.surface.some(e => e && e.hp > 0 && e.typeId === def.id)) continue;
    const tx = ctr.tx + def.dx;
    const ty = ctr.ty + def.dy;
    const tile = World.getTile(world, tx, ty, true);
    if (tile) {
      tile.rock = null;
      if (!def.canCrossWater && tile.ground === 'water') tile.ground = 'grass';
      World.markTileDirty(world, tile);
    }
    const titan = createEnemy(def.id, (tx + 0.5) * TILE_SIZE, (ty + 0.5) * TILE_SIZE, 1.0);
    titan.isColossalTitan = true;
    titan.titanDef = def;
    titan.canSmashMountain = def.canSmashMountain;
    titan.canCrossWater = def.canCrossWater;
    titan.leavesLava = def.leavesLava;
    titan.sizePx = def.sizePx;
    titan.homeX = titan.x;
    titan.homeY = titan.y;
    titan.chargeCd = 4.5;
    titan.chargeState = 'idle';
    titan.chargeTimer = 0;
    titan.stepShakeCd = 0;
    game.enemies.surface.push(titan);
  }
}

// 巨型泰坦专属「撞山碎石 / 跨海踏浪 / 灼裂熔岩」实时 AI 与地形破坏
export function updateColossalTitans(game, dt) {
  if (!game || game.activeLayer !== 'surface' || !Number.isFinite(dt) || dt <= 0) return;
  const world = game.worlds?.surface;
  const p = game.player;
  if (!world || !p) return;

  for (const en of (game.enemies?.surface || [])) {
    if (!en || en.hp <= 0 || !en.isColossalTitan) continue;
    const def = en.titanDef || COLOSSAL_TITAN_DEFS.find(d => d.id === en.typeId);
    if (!def) continue;

    const dist = Math.hypot(p.x - en.x, p.y - en.y);
    // 脚步震感（靠近 420px 内每步微震屏幕）
    en.stepShakeCd = Math.max(0, (en.stepShakeCd || 0) - dt);
    if (dist < 420 && en.stepShakeCd <= 0) {
      en.stepShakeCd = 1.1;
      game.addScreenShake?.(Math.max(1.2, (1 - dist / 420) * 4.5));
    }

    // 远离主城安全区保护（防止被引回新手村拆家）
    const enTx = Math.floor(en.x / TILE_SIZE);
    const enTy = Math.floor(en.y / TILE_SIZE);
    if (isProtectedFromTerrainDestruction(world, enTx, enTy)) {
      const angBack = Math.atan2((en.homeY || en.y) - en.y, (en.homeX || en.x) - en.x);
      en.x += Math.cos(angBack) * 140 * dt;
      en.y += Math.sin(angBack) * 140 * dt;
      en.chargeState = 'idle';
      continue;
    }

    if (dist > 640) {
      en.chargeState = 'idle';
      continue;
    }

    en.chargeCd = Math.max(0, (en.chargeCd || 0) - dt);

    if (en.chargeState === 'windup') {
      en.chargeTimer -= dt;
      if (en.chargeTimer <= 0) {
        en.chargeState = 'charging';
        en.chargeTimer = 1.15;
        game.addScreenShake?.(8);
        game.audio?.play?.('explode');
        game.spawnFloat?.(en.x, en.y - 54, def.canSmashMountain ? '撞山狂冲！' : '跨海奔腾！', def.accent);
      }
      continue;
    }

    if (en.chargeState === 'charging') {
      en.chargeTimer -= dt;
      const spd = def.canCrossWater ? 340 : 370;
      const nx = en.x + Math.cos(en.chargeAngle || 0) * spd * dt;
      const ny = en.y + Math.sin(en.chargeAngle || 0) * spd * dt;
      const ntx = Math.floor(nx / TILE_SIZE);
      const nty = Math.floor(ny / TILE_SIZE);
      if (!isProtectedFromTerrainDestruction(world, ntx, nty)) {
        en.x = nx;
        en.y = ny;
        // 真正的「撞山碎石 / 跨海掀浪 / 裂地成浆」！
        for (let oy = -1; oy <= 1; oy++) {
          for (let ox = -1; ox <= 1; ox++) {
            const tx = ntx + ox;
            const ty = nty + oy;
            if (isProtectedFromTerrainDestruction(world, tx, ty)) continue;
            const tile = World.getTile(world, tx, ty, false);
            if (!tile) continue;
            let changed = false;
            if (def.canSmashMountain && (tile.rock || (tile.resource && tile.resource.type !== 'spirit_ore'))) {
              tile.rock = null;
              tile.resource = null;
              tile.ground = def.leavesLava ? 'glassed_crater' : 'ruins_plain';
              changed = true;
              game.spawnParticles?.((tx + 0.5) * TILE_SIZE, (ty + 0.5) * TILE_SIZE, def.leavesLava ? '#f97316' : '#a8a29e', 5, { gravity: 200, vyBias: -90, size: 3 });
              if (Math.random() < 0.25 && Array.isArray(game.lootDrops)) {
                game.lootDrops.push({
                  id: `rubble_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
                  x: (tx + 0.5) * TILE_SIZE, y: (ty + 0.5) * TILE_SIZE,
                  itemId: Math.random() < 0.35 ? 'iron_ore' : 'stone',
                  qty: 2, count: 2, ttl: 120, layer: 'surface',
                });
              }
            }
            if (def.canCrossWater && tile.ground === 'water') {
              game.spawnParticles?.((tx + 0.5) * TILE_SIZE, (ty + 0.5) * TILE_SIZE, '#7dd3fc', 3, { gravity: 140, vyBias: -75, size: 2 });
            } else if (def.canCrossWater && !def.leavesLava && ox === 0 && oy === 0 && Math.random() < 0.22 && !tile.building && !tile.rock) {
              // 跨海沧龙碾过之处激起湿润浪痕水洼
              tile.ground = 'water';
              changed = true;
            }
            if (def.leavesLava && ox === 0 && oy === 0 && !tile.building && tile.ground !== 'water' && Math.random() < 0.3) {
              tile.ground = 'lava_moat';
              changed = true;
            }
            if (changed) World.markTileDirty(world, tile);
          }
        }
        // 冲锋撞击主角伤害
        if (Math.hypot(p.x - en.x, p.y - en.y) < 58 && (p.invuln || 0) <= 0) {
          const hitDmg = Math.max(12, Math.round(def.dmg * 0.9));
          p.hp = Math.max(0, p.hp - hitDmg);
          p.invuln = 0.75;
          game.addScreenShake?.(7);
          game.spawnFloat?.(p.x, p.y - 24, `-${hitDmg} 巨兽碾压!`, '#ef4444');
        }
      } else {
        en.chargeTimer = 0;
      }

      if (en.chargeTimer <= 0) {
        en.chargeState = 'idle';
        en.chargeCd = 5.5;
        game.effects?.push?.({
          type: 'shockwave', x: en.x, y: en.y,
          radius: def.canCrossWater ? 165 : 140,
          life: 0.45, maxLife: 0.45, color: def.accent,
        });
      }
      continue;
    }

    // 触发下一轮撞山 / 跨海冲锋预警
    if (en.chargeCd <= 0 && dist < 440) {
      en.chargeState = 'windup';
      en.chargeTimer = 1.25;
      en.chargeAngle = Math.atan2(p.y - en.y, p.x - en.x);
      game.telegraphs?.push?.({
        kind: 'line',
        x: en.x, y: en.y,
        tx: en.x + Math.cos(en.chargeAngle) * 380,
        ty: en.y + Math.sin(en.chargeAngle) * 380,
        width: 64,
        life: 1.25, maxLife: 1.25,
        color: def.accent,
      });
      game.spawnFloat?.(en.x, en.y - 58, def.canSmashMountain ? '蓄力撞山...' : '蓄力跨海...', def.accent);
    }
  }
}

// 更新聚落 NPC 漫步 + 生态粒子 + 温泉回血 + 踏入聚落提示
export function updateLivingWorld(game, dt) {
  if (!game || game.activeLayer !== 'surface' || !Number.isFinite(dt) || dt <= 0) return;
  const world = game.worlds?.surface;
  const p = game.player;
  if (!world || !p) return;

  if (!world._livingWorldStamped) stampTownsAndEcology(game);
  else if (!world._titansEnsured) { world._titansEnsured = true; ensureColossalTitans(game); }

  const ptx = Math.floor(p.x / TILE_SIZE);
  const pty = Math.floor(p.y / TILE_SIZE);

  // 1. 踏入聚落 / 生态区轻柔提示（同一区域不重复刷屏）
  const town = getTownAt(world, ptx, pty);
  const eco = town ? null : getEcologyZoneAt(world, ptx, pty);
  const zoneKey = town ? `town:${town.id}` : (eco ? `eco:${eco.id}` : null);
  if (zoneKey && game._lastLivingZoneKey !== zoneKey) {
    game._lastLivingZoneKey = zoneKey;
    if (town) {
      game.toast?.(`踏入聚落 · ${town.name}（${town.subtitle}）— 靠近 ${town.npcName} 按 [F] 交互`, 'good');
    } else if (eco) {
      game.toast?.(`进入生态区 · ${eco.name}（${eco.desc}）`, 'good');
    }
  } else if (!zoneKey) {
    game._lastLivingZoneKey = null;
  }

  // 2. 温泉疗愈效果（站在温泉附近 3 格内持续恢复气血与灵气）
  game._hotSpringTick = (game._hotSpringTick || 0) + dt;
  if (game._hotSpringTick >= 0.8) {
    game._hotSpringTick = 0;
    let nearSpring = false;
    for (let dy = -2; dy <= 2 && !nearSpring; dy++) {
      for (let dx = -2; dx <= 2 && !nearSpring; dx++) {
        if (World.getTile(world, ptx + dx, pty + dy, false)?.hotSpring) nearSpring = true;
      }
    }
    if (nearSpring) {
      if (p.hp < p.maxHp) p.hp = Math.min(p.maxHp, p.hp + 6);
      if (p.qi < p.maxQi) p.qi = Math.min(p.maxQi, p.qi + 10);
      game.spawnParticles?.(p.x, p.y - 10, '#7dd3fc', 3, { gravity: -40, vyBias: -20, size: 2 });
    }
  }

  // 3. 特色生态微粒（樱瓣 / 萤火 / 火山火星 / 温泉雾气）
  if (eco && !game.a11y?.lowFx) {
    game._ecoParticleCd = (game._ecoParticleCd || 0) - dt;
    if (game._ecoParticleCd <= 0) {
      game._ecoParticleCd = 0.25;
      const rx = p.x + (Math.random() - 0.5) * 420;
      const ry = p.y + (Math.random() - 0.5) * 280;
      game.spawnParticles?.(rx, ry, eco.particleColor, 1, {
        gravity: eco.particleKind === 'ember' || eco.particleKind === 'steam' ? -30 : 25,
        vyBias: eco.particleKind === 'ember' ? -35 : 8,
        size: eco.particleKind === 'firefly' ? 3 : 2,
      });
    }
  }

  // 4. 聚落 NPC 缓慢悠闲漫步
  for (const npc of (game.townNpcs || [])) {
    if (!npc || npc.layer !== 'surface') continue;
    npc.wanderTimer = (npc.wanderTimer || 2) - dt;
    if (npc.wanderTimer <= 0) {
      npc.wanderTimer = 2.5 + Math.random() * 3.5;
      const ang = Math.random() * Math.PI * 2;
      const rad = npc.isLeader ? 24 : 56;
      npc.targetX = npc.homeX + Math.cos(ang) * rad;
      npc.targetY = npc.homeY + Math.sin(ang) * rad;
    }
    if (Number.isFinite(npc.targetX) && Number.isFinite(npc.targetY)) {
      const dx = npc.targetX - npc.x;
      const dy = npc.targetY - npc.y;
      const d = Math.hypot(dx, dy);
      if (d > 4) {
        npc.x += (dx / d) * 26 * dt;
        npc.y += (dy / d) * 26 * dt;
      }
    }
  }

  // 5. 更新三尊撞山跨海巨型泰坦
  updateColossalTitans(game, dt);
}

// 玩家靠近聚落 NPC 按 [F] 交互（贸易 / 疗伤 / 招揽门人 / 巨兽悬赏坐标）
export function interactNearestTownNpc(game) {
  if (!game || game.activeLayer !== 'surface' || !game.player) return false;
  let best = null;
  let bestD = 92;
  for (const npc of (game.townNpcs || [])) {
    const d = Math.hypot(npc.x - game.player.x, npc.y - game.player.y);
    if (d < bestD) { bestD = d; best = npc; }
  }
  if (!best) return false;
  if (!best.isLeader) {
    game.spawnFloat?.(best.x, best.y - 26, best.greeting.slice(0, 18) + '…', '#fde68a');
    game.toast?.(`${best.name}：${best.greeting}`, 'good');
    return true;
  }

  const p = game.player;
  if (best.role === 'healer') {
    p.hp = p.maxHp;
    p.qi = p.maxQi;
    p.bleeding = 0;
    p.infected = 0;
    game.audio?.play?.('gong');
    game.spawnParticles?.(p.x, p.y, '#4ade80', 14);
    game.toast?.(`${best.name}：${best.greeting}（已免费为你回满气血与灵气！）`, 'good');
    return true;
  }
  if (best.role === 'bounty') {
    const alive = (game.enemies?.surface || []).filter(e => e && e.hp > 0 && e.isColossalTitan);
    const info = alive.length > 0
      ? alive.map(t => `${t.name}(${Math.floor(t.x / TILE_SIZE)},${Math.floor(t.y / TILE_SIZE)})`).join(' · ')
      : '荒野三大巨兽均已被掌门讨伐！';
    game.toast?.(`${best.name}：巨兽斥候情报 → ${info}`, 'good');
    return true;
  }
  if (best.role === 'smith' || best.role === 'market' || best.role === 'trade') {
    // 镇长/总管支持直接打开集市或招募一位新门人
    if ((game.inv?.credits || 0) >= (best.recruitCost || 60) && (game.disciples?.length || 0) < 12 && best.role === 'smith') {
      game.inv.credits -= best.recruitCost;
      const soldier = createDisciple(best.x + 24, best.y + 24, 'soldier', '铁炉精兵');
      game.disciples.push(soldier);
      game.audio?.play?.('build');
      game.toast?.(`${best.name}：耗费 ${best.recruitCost} 币招募【${soldier.name}】入宗！`, 'good');
      game.ui?.updateHud?.();
      return true;
    }
    game.toast?.(`${best.name}：${best.greeting}`, 'good');
    game.ui?.openModal?.('market', 'buy', { bypassLock: true });
    return true;
  }
  return false;
}

// =========================================================================
// 境界左键攻击进化表（每突破 1 重境界，左键永久叠加 1 道可见实机招式！）
// =========================================================================
export const REALM_LEFT_CLICK_EVOLUTIONS = Object.freeze([
  Object.freeze({ realm: 0, name: '凡器挥击', desc: '基础兵器挥斩或射击' }),
  Object.freeze({ realm: 1, name: '炼气 · 穿透剑气波', desc: '每次左键向前斩出一道穿透青锋气刃并击退敌人' }),
  Object.freeze({ realm: 2, name: '筑基 · 双翼灵刃', desc: '每次左键额外向两侧 ±18° 齐射 2 道分叉灵刃' }),
  Object.freeze({ realm: 3, name: '金丹 · 九霄引雷', desc: '每第 2 记左键在准星落点降下范围青金天雷' }),
  Object.freeze({ realm: 4, name: '元婴 · 裂地碎岩罡', desc: '每第 3 记左键劈出宽幅金赤剑罡，直接震碎前方野区山岩与矿脉' }),
  Object.freeze({ realm: 5, name: '化神 · 自动索敌飞剑', desc: '每次左键唤出 2 柄追踪飞剑自动锁定周围目标' }),
  Object.freeze({ realm: 6, name: '渡劫 · 紫霄连锁劫雷', desc: '每第 2 记左键触发紫霄雷链，在最多 4 名敌人间跃迁导电' }),
  Object.freeze({ realm: 7, name: '飞升 · 量子奇点星爆', desc: '每第 3 记左键于落点引爆引力奇点，吸附敌群并引发空间斩击' }),
]);

export function triggerRealmLeftClickEvolutions(game, worldX, worldY, angle, baseDmg) {
  const p = game?.player;
  if (!p) return { triggered: [] };
  const realm = Math.max(0, Math.floor(Number(p.realm) || 0));
  if (realm <= 0) return { triggered: [] };

  p._realmAtkSeq = ((p._realmAtkSeq || 0) + 1) | 0;
  const seq = p._realmAtkSeq;
  const triggered = [];
  const layer = game.activeLayer || 'surface';
  const projs = game.projectiles || (game.projectiles = []);
  const world = game.getCurrentWorld?.();
  const enemies = typeof game.getCurrentEnemies === 'function' ? game.getCurrentEnemies() : [];

  // 境界 1+ · 炼气穿透剑气波
  if (realm >= 1) {
    projs.push({
      from: 'player',
      kind: 'sword',
      x: p.x + Math.cos(angle) * 18,
      y: p.y + Math.sin(angle) * 18,
      vx: Math.cos(angle) * 440,
      vy: Math.sin(angle) * 440,
      dmg: Math.max(8, Math.round(baseDmg * 0.45)),
      fromPlayer: true,
      pierce: 2,
      life: 0.55,
      radius: 9,
      color: '#38f9d7',
      layer,
      isSwordWave: true,
    });
    triggered.push('qi_wave');
  }

  // 境界 2+ · 筑基双翼分叉灵刃（±18°）
  if (realm >= 2) {
    for (const spread of [-0.31, 0.31]) {
      const a = angle + spread;
      projs.push({
        from: 'player',
        kind: 'sword',
        x: p.x + Math.cos(a) * 16,
        y: p.y + Math.sin(a) * 16,
        vx: Math.cos(a) * 410,
        vy: Math.sin(a) * 410,
        dmg: Math.max(7, Math.round(baseDmg * 0.36)),
        fromPlayer: true,
        life: 0.48,
        radius: 6,
        color: '#67e8f9',
        layer,
      });
    }
    triggered.push('twin_blades');
  }

  // 境界 3+ · 金丹九霄引雷（每 2 记左键触发落雷溅射）
  if (realm >= 3 && seq % 2 === 0) {
    const lx = p.x + Math.cos(angle) * Math.min(220, Math.max(72, Math.hypot(worldX - p.x, worldY - p.y)));
    const ly = p.y + Math.sin(angle) * Math.min(220, Math.max(72, Math.hypot(worldX - p.x, worldY - p.y)));
    game.effects?.push?.({ type: 'lightning', x1: lx, y1: ly - 180, x2: lx, y2: ly, life: 0.28, color: '#fde047' });
    game.effects?.push?.({ type: 'shockwave', x: lx, y: ly, radius: 74, life: 0.26, maxLife: 0.26, color: '#fde047' });
    const lDmg = Math.max(14, Math.round(baseDmg * 0.65));
    for (const en of enemies) {
      if (en && en.hp > 0 && Math.hypot(en.x - lx, en.y - ly) <= 84) {
        damageEnemy(game, en, lDmg, '#fde047', lx, ly, { fromPlayer: true });
      }
    }
    triggered.push('jindan_lightning');
  }

  // 境界 4+ · 元婴裂地碎岩罡（每 3 记左键震碎前方野区山岩！）
  if (realm >= 4 && seq % 3 === 0) {
    game.effects?.push?.({ type: 'combo_slash', x: p.x, y: p.y, angle, range: 135, life: 0.34, maxLife: 0.34, color: '#fb923c' });
    game.addScreenShake?.(5);
    if (world && layer === 'surface') {
      let smashed = 0;
      for (let step = 1; step <= 4; step++) {
        const tx = Math.floor((p.x + Math.cos(angle) * step * TILE_SIZE) / TILE_SIZE);
        const ty = Math.floor((p.y + Math.sin(angle) * step * TILE_SIZE) / TILE_SIZE);
        if (isProtectedFromTerrainDestruction(world, tx, ty)) continue;
        const t = World.getTile(world, tx, ty, false);
        if (t && t.rock) {
          t.rock = null;
          t.ground = 'ruins_plain';
          World.markTileDirty(world, t);
          smashed++;
          game.spawnParticles?.((tx + 0.5) * TILE_SIZE, (ty + 0.5) * TILE_SIZE, '#fb923c', 8, { gravity: 180, vyBias: -80, size: 3 });
          if (game.inv) game.inv.stone = (game.inv.stone || 0) + 2;
        }
      }
      if (smashed > 0) game.spawnFloat?.(p.x, p.y - 34, `裂地罡碎岩 ×${smashed}!`, '#fb923c');
    }
    triggered.push('yuanying_shatter');
  }

  // 境界 5+ · 化神自动索敌飞剑 ×2
  if (realm >= 5) {
    const targets = enemies
      .filter(e => e && e.hp > 0 && Math.hypot(e.x - p.x, e.y - p.y) <= 340)
      .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))
      .slice(0, 2);
    for (let i = 0; i < 2; i++) {
      const tgt = targets[i] || targets[0] || null;
      const a = tgt ? Math.atan2(tgt.y - p.y, tgt.x - p.x) : (angle + (i === 0 ? -0.55 : 0.55));
      projs.push({
        from: 'player',
        kind: 'sword',
        x: p.x + Math.cos(a + 1.2) * 20,
        y: p.y + Math.sin(a + 1.2) * 20,
        vx: Math.cos(a) * 520,
        vy: Math.sin(a) * 520,
        dmg: Math.max(16, Math.round(baseDmg * 0.55)),
        fromPlayer: true,
        homing: true,
        life: 0.72,
        radius: 7,
        color: '#c084fc',
        layer,
      });
    }
    triggered.push('huashen_swords');
  }

  // 境界 6+ · 渡劫紫霄连锁劫雷（4 目标导电）
  if (realm >= 6 && seq % 2 === 0) {
    const chain = enemies
      .filter(e => e && e.hp > 0 && Math.hypot(e.x - p.x, e.y - p.y) <= 300)
      .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))
      .slice(0, 4);
    let prevX = p.x, prevY = p.y;
    const cDmg = Math.max(22, Math.round(baseDmg * 0.6));
    for (const en of chain) {
      game.effects?.push?.({ type: 'lightning', x1: prevX, y1: prevY, x2: en.x, y2: en.y, life: 0.25, color: '#a855f7' });
      damageEnemy(game, en, cDmg, '#c084fc', prevX, prevY, { fromPlayer: true });
      prevX = en.x; prevY = en.y;
    }
    triggered.push('dujie_chain');
  }

  // 境界 7 · 赛博飞升量子奇点星爆（引力吸附 + 空间斩）
  if (realm >= 7 && seq % 3 === 0) {
    const sx = p.x + Math.cos(angle) * Math.min(250, Math.max(90, Math.hypot(worldX - p.x, worldY - p.y)));
    const sy = p.y + Math.sin(angle) * Math.min(250, Math.max(90, Math.hypot(worldX - p.x, worldY - p.y)));
    game.effects?.push?.({ type: 'shockwave', x: sx, y: sy, radius: 120, life: 0.4, maxLife: 0.4, color: '#22d3ee' });
    game.spawnParticles?.(sx, sy, '#22d3ee', 16, { gravity: 0, size: 3 });
    const qDmg = Math.max(32, Math.round(baseDmg * 0.85));
    for (const en of enemies) {
      if (!en || en.hp <= 0) continue;
      const d = Math.hypot(en.x - sx, en.y - sy);
      if (d <= 145) {
        if (!en.isColossalTitan && d > 12) {
          en.x += ((sx - en.x) / d) * 32;
          en.y += ((sy - en.y) / d) * 32;
        }
        damageEnemy(game, en, qDmg, '#22d3ee', sx, sy, { fromPlayer: true, isCrit: true });
      }
    }
    triggered.push('quantum_singularity');
  }

  return { triggered };
}
