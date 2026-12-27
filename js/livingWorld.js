// 万象生态 · 多区实体城池与巡城守卫 · 三招多阶段撞山跨海巨兽 · 境界左键专属视效 (v4.1.0)
import { TILE_SIZE, ITEMS, BUILDINGS, ENEMY_TYPES } from './config.js';
import * as World from './world.js';
import { createEnemy, createDisciple, damageEnemy } from './entities.js';
import { styleResident, greetResident, raiseGuardWeapon, walkResident } from './townResidents.js';
import { openNpcDialogue } from './portraits.js';
import { hasSimulationAuthority } from './coreRegistry.js';
import { ensureDiscipleProfile, applyColonistProfileEdits, rollRandomDiscipleName } from './colonySim.js';
import * as TownFavors from './townFavors.js';
import { talk as townDialogue } from './townFavorsPanel.js';
import { clearTownWalls, stampTownDistrict, protectedTownTile } from './townDistricts.js';
import { TOWN_BOUNDS } from './townBounds.js';
import { reconnectLandmarkPaths } from './landmarks.js';

export const ECOLOGY_BIOMES = Object.freeze({
  hot_spring_valley: Object.freeze({
    id: 'hot_spring_valley', name: '碧波温泉谷', dx: -28, dy: 34, radius: 19,
    particleColor: '#7dd3fc', particleKind: 'steam',
    desc: '阶梯地热温泉雾气氤氲，靠近池畔自动疗愈气血与灵气',
  }),
  blossom_grove: Object.freeze({
    id: 'blossom_grove', name: '落樱桃林', dx: 34, dy: -28, radius: 22,
    particleColor: '#f9a8d4', particleKind: 'petal',
    desc: '古樱桃林漫山粉瓣纷飞，盛产浆果草药与温顺群兽',
  }),
  obsidian_rift: Object.freeze({
    id: 'obsidian_rift', name: '赤炎黑曜裂谷', dx: 64, dy: -16, radius: 24,
    particleColor: '#fb923c', particleKind: 'ember',
    desc: '黑曜尖碑耸立、岩浆地缝纵横的高危火山矿区',
  }),
  spore_mire: Object.freeze({
    id: 'spore_mire', name: '幽光孢子湿地', dx: -54, dy: 12, radius: 22,
    particleColor: '#38f9d7', particleKind: 'firefly',
    desc: '巨型荧光伞菌与流萤漫舞的神秘沼泽湿地',
  }),
  frost_highlands: Object.freeze({
    id: 'frost_highlands', name: '寒霜松岭', dx: 8, dy: -54, radius: 24,
    particleColor: '#e0f2fe', particleKind: 'snow',
    desc: '雪松覆霜的极北冻原，蕴藏冰晶矿脉与北境城关',
  }),
  amber_coast: Object.freeze({
    id: 'amber_coast', name: '沧澜港湾绿洲', dx: 52, dy: 44, radius: 24,
    particleColor: '#fde68a', particleKind: 'sunmote',
    desc: '椰林栈桥与远航帆船停泊的沧澜商贸水域',
  }),
});

export const TOWN_DEFS = Object.freeze([
  Object.freeze({
    id: 'qingyun_town', name: '青云镇', subtitle: '田园集市与古井商镇',
    ...TOWN_BOUNDS.qingyun_town, walled: false, style: 'pastoral',
    npcName: '镇长·林伯', npcRole: 'market', npcSprite: 'npc_mayor',
    greeting: '远客光临青云镇！镇中集市四季货丰，古井酒馆一应俱全，也可在此招揽踏实勤快的门人。',
    recruitCost: 50, recruitRole: 'worker', recruitLabel: '招募农工门人', healCost: 0,
    buildings: [
      // 中央广场古井与四方旌旗
      [0, 0, 'town_well'], [-3, -2, 'town_banner'], [3, -2, 'town_banner'],
      // 集市货摊区（双排条纹布篷货摊）
      [-5, -2, 'market_stall'], [4, -2, 'market_stall'], [-5, 3, 'market_stall'], [4, 3, 'market_stall'],
      // 民居与酒馆屠宰工坊街区
      [-8, -6, 'house'], [-4, -6, 'house'], [4, -6, 'house'], [8, -6, 'house'],
      [-8, 6, 'house'], [8, 6, 'house'],
      [0, -6, 'tavern_counter'], [-2, 6, 'butcher_table'], [3, 6, 'keg_brewer'],
      [6, 6, 'bee_house'], [-6, 6, 'shipping_bin'], [0, 4, 'campfire'],
    ],
    flora: [[-9, -2, 'blossom_tree'], [9, -2, 'blossom_tree'], [-9, 3, 'blossom_tree'], [9, 3, 'blossom_tree']],
    guardCount: 3,
  }),
  Object.freeze({
    id: 'ironforge_city', name: '铁炉堡', subtitle: '重工城防与百炼钢城',
    ...TOWN_BOUNDS.ironforge_city, walled: true, style: 'industrial',
    npcName: '铸造总管·铁山', npcRole: 'smith', npcSprite: 'npc_blacksmith',
    greeting: '铁炉堡百炉齐鸣、城墙固若金汤！城中可直购军备矿材、整编铁甲卫士，或打探北境巨兽悬赏。',
    recruitCost: 75, recruitRole: 'soldier', recruitLabel: '招募铁炉精兵', healCost: 15,
    buildings: [
      // 南北双宏伟石砌城门楼
      [-1, -10, 'town_gatehouse'], [-1, 10, 'town_gatehouse'],
      // 西北重工熔炉与装配区
      [-9, -7, 'furnace'], [-7, -7, 'furnace'], [-5, -7, 'furnace'],
      [-9, -4, 'assembler'], [-6, -4, 'assembler'], [-9, -1, 'storage_hub'],
      // 东北军械库与铁匠集市
      [5, -7, 'armory'], [8, -7, 'armory'], [4, -3, 'market_stall'], [7, -3, 'market_stall'],
      // 中央广场灯火与旌旗
      [0, 0, 'campfire'], [-3, -2, 'town_banner'], [3, -2, 'town_banner'],
      [-3, 2, 'town_banner'], [3, 2, 'town_banner'], [0, -5, 'town_well'],
      // 南区民居与酒馆
      [-8, 6, 'house'], [-5, 6, 'house'], [5, 6, 'house'], [8, 6, 'house'],
      [-1, 6, 'tavern_counter'], [-7, 2, 'butcher_table'],
      // 四角城防炮台
      [-10, -8, 'turret'], [10, -8, 'turret'], [-10, 8, 'turret'], [10, 8, 'turret'],
    ],
    flora: [],
    guardCount: 4,
  }),
  Object.freeze({
    id: 'herb_valley', name: '百草药谷', subtitle: '天然温泉与丹药圣谷',
    ...TOWN_BOUNDS.herb_valley, walled: false, hotSpring: true, style: 'spring',
    npcName: '药谷长老·白芷', npcRole: 'healer', npcSprite: 'npc_herbalist',
    greeting: '百草药谷地热温润，灵泉涤荡疲惫与伤毒。掌门可免费沐泉疗伤，亦能采购丹草秘药。',
    recruitCost: 55, recruitRole: 'worker', recruitLabel: '招募丹谷药师', healCost: 0,
    buildings: [
      [-6, -5, 'alchemy_stove'], [-3, -5, 'alchemy_stove'], [4, -5, 'house'], [7, -5, 'house'],
      [-6, 5, 'house'], [5, 5, 'house'], [2, -2, 'market_stall'], [4, 2, 'preserves_jar'],
      [6, 2, 'med_bed'], [0, 5, 'campfire'], [2, -5, 'town_banner'],
    ],
    flora: [
      [-8, -6, 'blossom_tree'], [9, -6, 'blossom_tree'], [-8, 6, 'blossom_tree'], [8, 6, 'blossom_tree'],
      [-5, -1, 'hot_spring_rock'], [-1, 3, 'hot_spring_rock'],
    ],
    guardCount: 2,
  }),
  Object.freeze({
    id: 'frost_citadel', name: '北境雪城', subtitle: '极北冰原边防要塞',
    ...TOWN_BOUNDS.frost_citadel, walled: true, style: 'frost',
    npcName: '镇北都尉·萧寒', npcRole: 'bounty', npcSprite: 'npc_captain',
    greeting: '风雪边关之外三尊撞山跨海的太古巨兽屡屡震动地脉！斩杀任意一尊，北境雪城必奉重赏。',
    recruitCost: 80, recruitRole: 'soldier', recruitLabel: '招募北境锐士', healCost: 10,
    buildings: [
      [-1, -9, 'town_gatehouse'], [-1, 9, 'town_gatehouse'],
      [-7, -6, 'house'], [-4, -6, 'house'], [4, -6, 'house'], [7, -6, 'house'],
      [-7, 5, 'armory'], [6, 5, 'armory'], [-5, 1, 'market_stall'], [4, 1, 'market_stall'],
      [0, 0, 'campfire'], [-4, -2, 'campfire'], [4, -2, 'campfire'],
      [-3, 4, 'town_banner'], [3, 4, 'town_banner'], [0, -4, 'tavern_counter'],
      [-9, -7, 'tesla_turret'], [9, -7, 'tesla_turret'], [-9, 7, 'tesla_turret'], [9, 7, 'tesla_turret'],
    ],
    flora: [[-8, -1, 'frost_pine'], [8, -1, 'frost_pine'], [-8, 3, 'frost_pine'], [8, 3, 'frost_pine']],
    guardCount: 4,
  }),
  Object.freeze({
    id: 'ember_port', name: '赤炎港城', subtitle: '沧澜远航水陆商港',
    ...TOWN_BOUNDS.ember_port, walled: false, harbor: true, style: 'harbor',
    npcName: '港城掌柜·海万金', npcRole: 'trade', npcSprite: 'npc_harbormaster',
    greeting: '沧澜商船日夜靠岸！在此可做远洋买卖、休整补给，也可打探沧海巨兽的行踪。',
    recruitCost: 65, recruitRole: 'worker', recruitLabel: '招募港城水手', healCost: 10,
    buildings: [
      [-7, -6, 'storage_hub'], [-4, -6, 'storage_hub'], [4, -6, 'house'], [7, -6, 'house'],
      [-6, -2, 'market_stall'], [0, -2, 'market_stall'], [5, -2, 'market_stall'],
      [0, -6, 'tavern_counter'], [-8, -2, 'shipping_bin'], [8, -2, 'keg_brewer'],
      [-3, 1, 'town_banner'], [3, 1, 'town_banner'], [0, 1, 'campfire'],
      // 港湾水面停泊双木帆船
      [-5, 6, 'harbor_boat'], [4, 6, 'harbor_boat'],
    ],
    flora: [[-9, -5, 'palm_tree'], [9, -5, 'palm_tree'], [-9, 1, 'palm_tree'], [9, 1, 'palm_tree']],
    guardCount: 3,
  }),
]);

export const COLOSSAL_TITAN_DEFS = Object.freeze([
  Object.freeze({
    id: 'titan_mountain_ape',
    name: '移山巨猿·镇岳霸王',
    dx: -64, dy: -46,
    hp: 9500, dmg: 68, speed: 78, sizePx: 142,
    canSmashMountain: true, canCrossWater: false, leavesLava: false,
    accent: '#f59e0b', bountyCredits: 1600,
    desc: '百丈石铠巨猿，三绝招「踏岳崩山冲 / 拔山投岩 / 裂地三连捶」，冲锋直接撞碎整片山岩矿脉！',
  }),
  Object.freeze({
    id: 'titan_sea_leviathan',
    name: '跨海沧龙·镇海玄鲸',
    dx: 72, dy: 52,
    hp: 11000, dmg: 76, speed: 92, sizePx: 148,
    canSmashMountain: false, canCrossWater: true, leavesLava: false,
    accent: '#38bdf8', bountyCredits: 2000,
    desc: '横渡沧海的太古龙鲸，三绝招「跨海奔腾 / 潜涛破浪 / 寒渊水炮」，无视深水大江并掀涛成泽！',
  }),
  Object.freeze({
    id: 'titan_magma_colossus',
    name: '焚天熔岩巨像·地火泰坦',
    dx: 74, dy: -26,
    hp: 13500, dmg: 88, speed: 68, sizePx: 146,
    canSmashMountain: true, canCrossWater: true, leavesLava: true,
    accent: '#f97316', bountyCredits: 2600,
    desc: '双肩火山喷涌的灭世巨像，三绝招「裂山踏火 / 火山天火 / 地核灼线」，撞山跨海灼裂熔岩地缝！',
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
    if (Math.abs(tx - tcx) <= town.halfW + 4 && Math.abs(ty - tcy) <= town.halfH + 4) return true;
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

// =========================================================================
// 1. 实体化多区聚落城池 + 6 大特色生态地貌 + 野生群落 + 巨型世界泰坦
// =========================================================================
export function stampTownsAndEcology(game) {
  const world = game?.worlds?.surface;
  if (!world || world._livingWorldStamped) return;
  world._livingWorldStamped = true;
  const ctr = World.getSafeZoneCenter(world);
  const towns = getTownCoords(world);
  world.towns = towns;

  if (!Array.isArray(game.townNpcs)) game.townNpcs = [];
  if (!Array.isArray(game.beasts)) game.beasts = [];

  // 1A) 先铺设 6 大特色生态地貌（大面积独特地表 + 专属生态奇树/晶柱/巨菌/温泉/野生兽群）
  const hash2 = (x, y) => {
    let n = Math.imul(x, 374761393) + Math.imul(y, 668265263);
    n = (n ^ (n >>> 13)) * 1274126177;
    return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
  };
  const nearAnyTown = (tx, ty) => towns.some(tw => Math.abs(tx - tw.cx) <= tw.halfW + 3 && Math.abs(ty - tw.cy) <= tw.halfH + 3);

  for (const eco of Object.values(ECOLOGY_BIOMES)) {
    const ecx = ctr.tx + eco.dx;
    const ecy = ctr.ty + eco.dy;
    const R = eco.radius;
    for (let dy = -R; dy <= R; dy++) {
      for (let dx = -R; dx <= R; dx++) {
        const d = Math.hypot(dx, dy);
        if (d > R) continue;
        const tx = ecx + dx, ty = ecy + dy;
        if (World.isInSafeZone(world, tx, ty, true) || nearAnyTown(tx, ty)) continue;
        const t = World.getTile(world, tx, ty, true);
        if (protectedTownTile(t) || t.building || t.terraformed) continue;
        const h = hash2(tx, ty);

        if (eco.id === 'blossom_grove') {
          if (t.ground !== 'water' && !t.rock) {
            t.ground = 'grass';
            if (h < 0.055) {
              t.resource = { type: 'blossom_tree', name: '古樱桃树', hp: 145, maxHp: 145, wood: true };
            } else if (h >= 0.055 && h < 0.085) {
              t.resource = { type: h < 0.07 ? 'berry_bush' : 'wild_herb', hp: 18, maxHp: 18, forage: true };
            }
            World.markTileDirty(world, t);
          }
        } else if (eco.id === 'hot_spring_valley') {
          if (d <= 4.6) {
            t.ground = 'water'; t.rock = null; t.resource = null; t.hotSpring = true;
            World.markTileDirty(world, t);
          } else if (d <= 7.2 && !t.rock && h < 0.14) {
            const isRock = h < 0.07;
            t.resource = { type: isRock ? 'hot_spring_rock' : 'blossom_tree', hp: isRock ? 70 : 145, maxHp: isRock ? 70 : 145 };
            World.markTileDirty(world, t);
          }
        } else if (eco.id === 'obsidian_rift') {
          if (Math.abs(dy - Math.round(Math.sin(dx * 0.25) * 3)) <= 1 && Math.abs(dx) <= 12) {
            t.ground = 'lava_moat'; t.rock = null; t.resource = null;
          } else if (!t.rock) {
            t.ground = h < 0.38 ? 'glassed_crater' : 'ruins_plain';
            if (h > 0.945) t.resource = { type: 'obsidian_spire', name: '黑曜石晶柱', hp: 120, maxHp: 120, vein: true, item: 'iron_ore', reserves: 25 };
          }
          World.markTileDirty(world, t);
        } else if (eco.id === 'spore_mire') {
          if (d < 14 && h < 0.09 && !t.rock) {
            t.ground = 'water'; t.resource = null;
          } else if (t.ground !== 'water' && !t.rock) {
            if (h > 0.935) t.resource = { type: 'giant_glow_shroom', name: '幽光巨伞菌', hp: 65, maxHp: 65, forage: true };
            else if (h > 0.89 && h <= 0.915) t.resource = { type: 'wild_shroom', hp: 18, maxHp: 18, forage: true };
          }
          World.markTileDirty(world, t);
        } else if (eco.id === 'frost_highlands') {
          if (t.ground !== 'water') t.ground = 'tundra';
          if (!t.rock && t.ground !== 'water' && h < 0.055) {
            t.resource = { type: 'frost_pine', name: '寒霜古松', hp: 135, maxHp: 135, wood: true };
          }
          World.markTileDirty(world, t);
        } else if (eco.id === 'amber_coast') {
          if (dy > 5 && d < 16) {
            t.ground = 'water'; t.rock = null; t.resource = null;
          } else if (!t.rock && t.ground !== 'water') {
            t.ground = dy > 2 ? 'ruins_plain' : 'grass';
            if (h < 0.045) t.resource = { type: 'palm_tree', name: '海岸椰棕', hp: 120, maxHp: 120, wood: true };
          }
          World.markTileDirty(world, t);
        }
      }
    }

  }

  // 野生动物只在创建新世界时布群。旧存档补绘地形时保留原种群。
  // 1B) 铺设 5 座多区实体聚落城池（分街区铺路 + 城门楼 + 集市货摊 + 港湾栈桥船坞 + 温泉池 + 巡城守卫）
  for (const town of towns) {
    const { cx, cy, halfW, halfH, walled, style } = town;
    for (let dy = -halfH; dy <= halfH; dy++) {
      for (let dx = -halfW; dx <= halfW; dx++) {
        const tx = cx + dx, ty = cy + dy;
        const t = World.getTile(world, tx, ty, true);
        if (protectedTownTile(t)) continue;
        t.rock = null; t.resource = null; t.ruin = null; t.ruinBuilding = null;
        t.overheadMountain = false;
        t.townId = town.id;
        delete t.cityHouse;
        delete t.townAwning;
        t.building = null;
        t.isBridge = false;

        const isBorder = Math.abs(dx) === halfW || Math.abs(dy) === halfH;
        const isGate = (Math.abs(dx) <= 1 && Math.abs(dy) === halfH) || (Math.abs(dy) <= 1 && Math.abs(dx) === halfW);
        const isBoulevard = Math.abs(dx) <= 1 || Math.abs(dy) <= 1;
        const isCenterPlaza = Math.abs(dx) <= 3 && Math.abs(dy) <= 2;

        if (town.harbor && dy >= 4) {
          // 赤炎港城南侧深水商港 + 三条木质栈桥
          t.ground = 'water';
          t.isCourtyard = false;
          // 两条侧桥止于船舷，中央吊货桥独立伸向水面，避免船身后方留下孤立踏板。
          if (dx === 0 && dy <= 7 || Math.abs(dx) === 5 && dy <= 5) {
            t.ground = 'stone_floor';
            t.isBridge = true;
          }
        } else if (style === 'pastoral') {
          t.ground = (isBoulevard || isCenterPlaza) ? 'courtyard' : 'grass';
          t.isCourtyard = isBoulevard || isCenterPlaza;
        } else if (style === 'spring') {
          t.ground = (isBoulevard || isCenterPlaza) ? 'courtyard' : 'grass';
          t.isCourtyard = isBoulevard || isCenterPlaza;
        } else if (style === 'frost') {
          t.ground = (isBoulevard || isCenterPlaza) ? 'stone_floor' : 'tundra';
          t.isCourtyard = isBoulevard || isCenterPlaza;
        } else if (style === 'harbor') {
          const dock=dy>=2;
          t.ground = dock ? 'stone_floor' : (isBoulevard || isCenterPlaza) ? 'courtyard' : 'ruins_plain';
          t.isCourtyard = !dock && (isBoulevard || isCenterPlaza);
        } else {
          // 铁炉堡：厚重石板大道 + 工业锻造地坪
          const workshop = dx < -2 && dy <= 0;
          const barracks = dy >= 4 && Math.abs(dx) >= 3 && !isBorder;
          const tram = dx === -3 && dy >= -8 && dy <= 3;
          t.ground = tram ? 'ruins' : workshop ? 'ruins_plain' : barracks ? 'courtyard' : 'stone_floor';
          t.isCourtyard = barracks;
        }

        if (walled && isBorder && !isGate) {
          t.building = {
            id: 'brick_wall',
            hp: 550, maxHp: 550, blueprint: false, hostile: false, townOwned: true,
          };
        }
        World.markTileDirty(world, t);
      }
    }

    // 百草药谷阶梯温泉池（西北 5×4 碧波池）
    if (town.hotSpring) {
      for (let dy = -2; dy <= 2; dy++) {
        for (let dx = -4; dx <= -1; dx++) {
          const st = World.getTile(world, cx + dx, cy + dy, true);
          if (protectedTownTile(st)) continue;
          st.ground = 'water'; st.isCourtyard = false; st.hotSpring = true; st.building = null;
          World.markTileDirty(world, st);
        }
      }
    }

    // 铺设城镇多区建筑与地标
    for (const [bx, by, bId] of town.buildings) {
      const def = BUILDINGS[bId];
      if (!def) continue;
      const bt = World.getTile(world, cx + bx, cy + by, true);
      if (protectedTownTile(bt)) continue;
      bt.building = {
        id: bId,
        hp: def.hp || 200,
        maxHp: def.hp || 200,
        blueprint: false,
        hostile: false,
        townOwned: true,
      };
      World.markTileDirty(world, bt);
    }

    // 铺设城内园林植物与景观石
    for (const [fx, fy, fType] of (town.flora || [])) {
      const ft = World.getTile(world, cx + fx, cy + fy, true);
      if (protectedTownTile(ft) || ft.building) continue;
      ft.resource = { type: fType, hp: 50, maxHp: 50 };
      World.markTileDirty(world, ft);
    }

    if (town.harbor) {
      // 生态区在城界外留了三格缓冲。将港口接回天然海湾，两侧保留防波堤。
      for (const [dy,left,right] of [[10,-7,7],[11,-5,6],[12,-6,8]]) {
        for (let dx=left;dx<=right;dx++) {
          const t=World.getTile(world,cx+dx,cy+dy,true);
          if (protectedTownTile(t) || t.isBridge || t.terraformed || t.beltItem) continue;
          t.ground='water';
          t.rock=t.resource=t.ruin=t.ruinBuilding=null;
          t.overheadMountain=t.isCourtyard=false;
          t.townId=town.id;
          World.markTileDirty(world,t);
        }
      }
    }
    stampTownDistrict(world,town);

    // 生成差异化城主 NPC + 镇民 + 主动清怪的巡城守卫！
    const existing = game.townNpcs.find(n => n.townId === town.id && n.isLeader);
    if (!existing || existing.appearanceSeed !== world.seed) {
      if (existing) game.townNpcs = game.townNpcs.filter(n => n.townId !== town.id);
      const addResident = (slot, npc) => game.townNpcs.push(styleResident(npc, slot, world));
      addResident(0, {
        id: `npc_${town.id}_leader`,
        townId: town.id,
        townName: town.name,
        subtitle: town.subtitle,
        name: town.npcName,
        role: town.npcRole,
        spriteKey: town.npcSprite || 'npc_mayor',
        isLeader: true,
        greeting: town.greeting,
        recruitCost: town.recruitCost,
        recruitRole: town.recruitRole || 'worker',
        recruitLabel: town.recruitLabel || '招募门人',
        healCost: town.healCost,
        x: (cx + 1.5) * TILE_SIZE,
        y: (cy - 1.5) * TILE_SIZE,
        homeX: (cx + 1.5) * TILE_SIZE,
        homeY: (cy - 1.5) * TILE_SIZE,
        layer: 'surface',
        wanderTimer: 3,
      });

      for (let k = 0; k < 2; k++) {
        const ox = (k === 0 ? -3.5 : 3.5) * TILE_SIZE;
        const oy = 1.5 * TILE_SIZE;
        addResident(k + 1, {
          id: `npc_${town.id}_c${k}`,
          townId: town.id,
          townName: town.name,
          name: '镇民',
          role: 'citizen',
          spriteKey: 'npc_villager',
          isLeader: false,
          greeting: `欢迎来${town.name}。`,
          x: (cx + 0.5) * TILE_SIZE + ox,
          y: (cy + 0.5) * TILE_SIZE + oy,
          homeX: (cx + 0.5) * TILE_SIZE + ox,
          homeY: (cy + 0.5) * TILE_SIZE + oy,
          layer: 'surface',
          wanderTimer: 2 + k,
        });
      }

      // 城防巡城守卫（主动打击靠近城池的一切野怪，彻底杜绝怪混进城内！）
      // 留出装配坊正门和港口上下船的栈桥。
      const gSpots = [style === 'industrial' ? [-6, -1] : [-6, -3],
        [6, -3], town.harbor ? [-7, 2] : [-6, 4], [6, 4]];
      for (let gIdx = 0; gIdx < (town.guardCount || 2); gIdx++) {
        const [gx, gy] = gSpots[gIdx % gSpots.length];
        addResident(gIdx + 3, {
          id: `npc_${town.id}_guard_${gIdx}`,
          townId: town.id,
          townName: town.name,
          name: `${town.name.slice(0, 2)}卫士`,
          role: 'guard',
          spriteKey: 'npc_guard',
          isLeader: false,
          isGuard: true,
          atkCd: 0,
          greeting: `守卫${town.name}平安是吾等职责！一切妖魔敢近城门必斩无赦。`,
          x: (cx + gx + 0.5) * TILE_SIZE,
          y: (cy + gy + 0.5) * TILE_SIZE,
          homeX: (cx + gx + 0.5) * TILE_SIZE,
          homeY: (cy + gy + 0.5) * TILE_SIZE,
          layer: 'surface',
          wanderTimer: 1.5 + gIdx * 0.7,
        });
      }
    }
  }

  reconnectLandmarkPaths(world);
  clearTownWalls(game);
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
    titan.chargeCd = 3.8;
    titan.skillSeq = 0;
    titan.chargeState = 'idle';
    titan.chargeTimer = 0;
    titan.pendingImpacts = [];
    titan.stepShakeCd = 0;
    game.enemies.surface.push(titan);
  }
}

// =========================================================================
// 2. 巨型世界泰坦三绝招多阶段 AI（撞山碎峡 / 拔山投岩 / 跨海破浪 / 火山天火）
// =========================================================================
export function updateColossalTitans(game, dt) {
  if (!game || game.activeLayer !== 'surface' || !Number.isFinite(dt) || dt <= 0) return;
  const world = game.worlds?.surface;
  const p = game.player;
  if (!world || !p) return;

  for (const en of (game.enemies?.surface || [])) {
    if (!en || en.hp <= 0 || !en.isColossalTitan) continue;
    const def = en.titanDef || COLOSSAL_TITAN_DEFS.find(d => d.id === en.typeId);
    if (!def) continue;
    const isPhase2 = en.hp <= en.maxHp * 0.5;
    if (isPhase2 && !en._phase2Roared) {
      en._phase2Roared = true;
      en.phase = 2;
      en.enraged = true;
      game.addScreenShake?.(10);
      game.audio?.play?.('explode');
      game.effects?.push?.({ type: 'shockwave', x: en.x, y: en.y, radius: 220, life: 0.65, maxLife: 0.65, color: def.accent });
      game.toast?.(`【${def.name}】进入狂暴二阶段！山海震颤！`, 'warn');
    }

    // 结算延迟落石 / 火山天火 / 破浪喷泉爆炸并真实改造地形！
    if (Array.isArray(en.pendingImpacts) && en.pendingImpacts.length > 0) {
      for (let i = en.pendingImpacts.length - 1; i >= 0; i--) {
        const imp = en.pendingImpacts[i];
        imp.timer -= dt;
        if (imp.timer > 0) continue;
        en.pendingImpacts.splice(i, 1);
        game.addScreenShake?.(6.5);
        game.audio?.play?.('explode');
        game.effects?.push?.({ type: 'shockwave', x: imp.x, y: imp.y, radius: imp.radius, life: 0.42, maxLife: 0.42, color: def.accent });
        game.spawnParticles?.(imp.x, imp.y, def.accent, 18, { gravity: 180, vyBias: -100, size: 3 });

        const itx = Math.floor(imp.x / TILE_SIZE);
        const ity = Math.floor(imp.y / TILE_SIZE);
        for (let oy = -1; oy <= 1; oy++) {
          for (let ox = -1; ox <= 1; ox++) {
            const tx = itx + ox, ty = ity + oy;
            if (isProtectedFromTerrainDestruction(world, tx, ty)) continue;
            const tile = World.getTile(world, tx, ty, false);
            if (!tile) continue;
            let dirty = false;
            if (def.canSmashMountain && tile.rock) {
              tile.rock = null;
              tile.ground = def.leavesLava ? 'glassed_crater' : 'ruins_plain';
              dirty = true;
            }
            if (def.leavesLava && ox === 0 && oy === 0 && !tile.building && tile.ground !== 'water') {
              tile.ground = 'lava_moat';
              dirty = true;
            } else if (def.canCrossWater && !def.leavesLava && ox === 0 && oy === 0 && !tile.building && !tile.rock) {
              tile.ground = 'water';
              dirty = true;
            }
            if (dirty) World.markTileDirty(world, tile);
          }
        }
        if (Math.hypot(p.x - imp.x, p.y - imp.y) <= imp.radius && (p.invuln || 0) <= 0) {
          const dVal = Math.max(14, Math.round(def.dmg * (isPhase2 ? 1.05 : 0.85)));
          p.hp = Math.max(0, p.hp - dVal);
          p.invuln = 0.7;
          game.spawnFloat?.(p.x, p.y - 26, `-${dVal} ${imp.label}`, '#ef4444');
        }
      }
    }

    const dist = Math.hypot(p.x - en.x, p.y - en.y);
    en.stepShakeCd = Math.max(0, (en.stepShakeCd || 0) - dt);
    if (dist < 460 && en.stepShakeCd <= 0) {
      en.stepShakeCd = isPhase2 ? 0.85 : 1.15;
      game.addScreenShake?.(Math.max(1.4, (1 - dist / 460) * 4.5));
    }

    const enTx = Math.floor(en.x / TILE_SIZE);
    const enTy = Math.floor(en.y / TILE_SIZE);
    if (isProtectedFromTerrainDestruction(world, enTx, enTy)) {
      const angBack = Math.atan2((en.homeY || en.y) - en.y, (en.homeX || en.x) - en.x);
      en.x += Math.cos(angBack) * 150 * dt;
      en.y += Math.sin(angBack) * 150 * dt;
      en.chargeState = 'idle';
      continue;
    }

    if (dist > 680) {
      en.chargeState = 'idle';
      continue;
    }

    en.chargeCd = Math.max(0, (en.chargeCd || 0) - dt);

    if (en.chargeState === 'windup') {
      en.chargeTimer -= dt;
      if (en.chargeTimer <= 0) {
        en.chargeState = 'charging';
        en.chargeTimer = isPhase2 ? 1.3 : 1.15;
        game.addScreenShake?.(9);
        game.audio?.play?.('explode');
        game.spawnFloat?.(en.x, en.y - 68, def.canSmashMountain ? '踏岳崩山冲！' : '跨海狂涛冲！', def.accent);
      }
      continue;
    }

    if (en.chargeState === 'charging') {
      en.chargeTimer -= dt;
      const spd = (def.canCrossWater ? 350 : 380) * (isPhase2 ? 1.15 : 1.0);
      const nx = en.x + Math.cos(en.chargeAngle || 0) * spd * dt;
      const ny = en.y + Math.sin(en.chargeAngle || 0) * spd * dt;
      const ntx = Math.floor(nx / TILE_SIZE);
      const nty = Math.floor(ny / TILE_SIZE);
      if (!isProtectedFromTerrainDestruction(world, ntx, nty)) {
        en.x = nx;
        en.y = ny;
        for (let oy = -1; oy <= 1; oy++) {
          for (let ox = -1; ox <= 1; ox++) {
            const tx = ntx + ox, ty = nty + oy;
            if (isProtectedFromTerrainDestruction(world, tx, ty)) continue;
            const tile = World.getTile(world, tx, ty, false);
            if (!tile) continue;
            let changed = false;
            if (def.canSmashMountain && (tile.rock || (tile.resource && tile.resource.type !== 'spirit_ore'))) {
              tile.rock = null;
              tile.resource = null;
              tile.ground = def.leavesLava ? 'glassed_crater' : 'ruins_plain';
              changed = true;
              game.spawnParticles?.((tx + 0.5) * TILE_SIZE, (ty + 0.5) * TILE_SIZE, def.leavesLava ? '#f97316' : '#a8a29e', 6, { gravity: 210, vyBias: -95, size: 3 });
              if (Math.random() < 0.3 && Array.isArray(game.lootDrops)) {
                game.lootDrops.push({
                  id: `rubble_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
                  x: (tx + 0.5) * TILE_SIZE, y: (ty + 0.5) * TILE_SIZE,
                  itemId: Math.random() < 0.4 ? 'iron_ore' : 'stone',
                  qty: 2, count: 2, ttl: 120, layer: 'surface',
                });
              }
            }
            if (def.canCrossWater && tile.ground === 'water') {
              game.spawnParticles?.((tx + 0.5) * TILE_SIZE, (ty + 0.5) * TILE_SIZE, '#7dd3fc', 4, { gravity: 140, vyBias: -80, size: 3 });
            } else if (def.canCrossWater && !def.leavesLava && ox === 0 && oy === 0 && Math.random() < 0.28 && !tile.building && !tile.rock) {
              tile.ground = 'water';
              changed = true;
            }
            if (def.leavesLava && ox === 0 && oy === 0 && !tile.building && tile.ground !== 'water' && Math.random() < 0.35) {
              tile.ground = 'lava_moat';
              changed = true;
            }
            if (changed) World.markTileDirty(world, tile);
          }
        }
        if (Math.hypot(p.x - en.x, p.y - en.y) < 66 && (p.invuln || 0) <= 0) {
          const hitDmg = Math.max(14, Math.round(def.dmg * 0.92));
          p.hp = Math.max(0, p.hp - hitDmg);
          p.invuln = 0.75;
          game.addScreenShake?.(8);
          game.spawnFloat?.(p.x, p.y - 26, `-${hitDmg} 巨兽碾压!`, '#ef4444');
        }
      } else {
        en.chargeTimer = 0;
      }

      if (en.chargeTimer <= 0) {
        en.chargeState = 'idle';
        en.chargeCd = isPhase2 ? 3.8 : 4.8;
        game.effects?.push?.({
          type: 'shockwave', x: en.x, y: en.y,
          radius: def.canCrossWater ? 185 : 160,
          life: 0.48, maxLife: 0.48, color: def.accent,
        });
      }
      continue;
    }

    // 三绝招轮转（1: 撞山/跨海冲锋 · 2: 拔山投岩/火山天火/破浪喷泉 · 3: 裂地震波三连）
    if (en.chargeCd <= 0 && dist < 480) {
      en.skillSeq = ((en.skillSeq || 0) + 1) % 3;
      if (en.skillSeq === 1) {
        // 绝招一：撞山 / 跨海冲锋
        en.chargeState = 'windup';
        en.chargeTimer = isPhase2 ? 1.05 : 1.25;
        en.chargeAngle = Math.atan2(p.y - en.y, p.x - en.x);
        game.telegraphs?.push?.({
          kind: 'line', x: en.x, y: en.y,
          tx: en.x + Math.cos(en.chargeAngle) * 420,
          ty: en.y + Math.sin(en.chargeAngle) * 420,
          width: 72, life: en.chargeTimer, maxLife: en.chargeTimer, color: def.accent,
        });
        game.spawnFloat?.(en.x, en.y - 72, def.canSmashMountain ? '蓄力撞山...' : '蓄力跨海...', def.accent);
      } else if (en.skillSeq === 2) {
        // 绝招二：拔山投岩 / 破浪涌泉 / 火山天火（3～5 枚延迟落点炸裂地形！）
        const cnt = isPhase2 ? 5 : 3;
        const label = def.leavesLava ? '火山天火!' : (def.canCrossWater ? '沧海破浪!' : '拔山巨岩!');
        en.pendingImpacts ??= [];
        for (let k = 0; k < cnt; k++) {
          const ang = (k / cnt) * Math.PI * 2 + Math.random() * 0.5;
          const r = k === 0 ? 0 : (75 + Math.random() * 90);
          const ix = p.x + Math.cos(ang) * r;
          const iy = p.y + Math.sin(ang) * r;
          const delay = 1.15 + k * 0.16;
          en.pendingImpacts.push({ x: ix, y: iy, radius: 74, timer: delay, label });
          game.telegraphs?.push?.({ kind: 'circle', x: ix, y: iy, radius: 74, life: delay, maxLife: delay, color: def.accent });
        }
        game.spawnFloat?.(en.x, en.y - 72, label, def.accent);
        en.chargeCd = isPhase2 ? 4.0 : 5.2;
      } else {
        // 绝招三：裂地/沧澜/地核大震波
        game.addScreenShake?.(8);
        game.audio?.play?.('explode');
        game.effects?.push?.({ type: 'shockwave', x: en.x, y: en.y, radius: 220, life: 0.55, maxLife: 0.55, color: def.accent });
        game.spawnFloat?.(en.x, en.y - 72, def.leavesLava ? '地核震怒！' : (def.canCrossWater ? '镇海狂啸！' : '裂地撼岳！'), def.accent);
        if (dist <= 215 && (p.invuln || 0) <= 0) {
          const sDmg = Math.max(12, Math.round(def.dmg * 0.78));
          p.hp = Math.max(0, p.hp - sDmg);
          p.invuln = 0.65;
          game.spawnFloat?.(p.x, p.y - 26, `-${sDmg} 泰坦震波!`, def.accent);
        }
        en.chargeCd = isPhase2 ? 3.5 : 4.6;
      }
    }
  }
}

// =========================================================================
// 3. 生态微粒 + 温泉疗愈 + 聚落巡城守卫实战清怪 + NPC 漫步
// =========================================================================
export function updateLivingWorld(game, dt) {
  if (!game || game.activeLayer !== 'surface' || !Number.isFinite(dt) || dt <= 0) return;
  const world = game.worlds?.surface;
  const p = game.player;
  if (!world || !p) return;

  if (!world._livingWorldStamped) stampTownsAndEcology(game);
  else if (!world._titansEnsured) { world._titansEnsured = true; ensureColossalTitans(game); }

  const ptx = Math.floor(p.x / TILE_SIZE);
  const pty = Math.floor(p.y / TILE_SIZE);

  // 1. 踏入聚落 / 生态区轻柔提示
  const town = getTownAt(world, ptx, pty);
  const eco = town ? null : getEcologyZoneAt(world, ptx, pty);
  const zoneKey = town ? `town:${town.id}` : (eco ? `eco:${eco.id}` : null);
  if (zoneKey && game._lastLivingZoneKey !== zoneKey) {
    game._lastLivingZoneKey = zoneKey;
    if (game._livingVisitDay !== game.day || !(game._livingVisits instanceof Set)) {
      game._livingVisitDay = game.day;
      game._livingVisits = new Set();
    }
    if (!game._livingVisits.has(zoneKey)) {
      game._livingVisits.add(zoneKey);
      if (town) game.addLog?.(town.name + ' · ' + town.subtitle + '。找' + town.npcName + ' 按 F。', 'good');
      else if (eco) game.addLog?.(eco.name + ' · ' + eco.desc, 'info');
    }
  } else if (!zoneKey) {
    game._lastLivingZoneKey = null;
  }

  // 2. 温泉疗愈效果（站近温泉 3 格内持续回血 + 回灵气 + 白色水雾）
  game._hotSpringTick = (game._hotSpringTick || 0) + dt;
  if (game._hotSpringTick >= 0.7) {
    game._hotSpringTick = 0;
    let nearSpring = false;
    for (let dy = -2; dy <= 2 && !nearSpring; dy++) {
      for (let dx = -2; dx <= 2 && !nearSpring; dx++) {
        if (World.getTile(world, ptx + dx, pty + dy, false)?.hotSpring) nearSpring = true;
      }
    }
    if (nearSpring) {
      if (p.hp < p.maxHp) p.hp = Math.min(p.maxHp, p.hp + 7);
      if (p.qi < p.maxQi) p.qi = Math.min(p.maxQi, p.qi + 12);
      game.spawnParticles?.(p.x, p.y - 10, '#bae6fd', 4, { gravity: -45, vyBias: -24, size: 2 });
    }
  }

  // 3. 生态群落专属氛围微粒（纷飞樱瓣 / 沼泽萤火 / 火山火星 / 寒霜飞雪）
  if (eco && !game.a11y?.lowFx) {
    game._ecoParticleCd = (game._ecoParticleCd || 0) - dt;
    if (game._ecoParticleCd <= 0) {
      game._ecoParticleCd = 0.14;
      const rx = p.x + (Math.random() - 0.5) * 520;
      const ry = p.y + (Math.random() - 0.5) * 340;
      game.spawnParticles?.(rx, ry, eco.particleColor, 2, {
        gravity: eco.particleKind === 'ember' || eco.particleKind === 'steam' ? -35 : 22,
        vyBias: eco.particleKind === 'ember' ? -36 : 8,
        size: eco.particleKind === 'firefly' || eco.particleKind === 'petal' ? 3 : 2,
      });
    }
  }

  // 4. 聚落守卫主动驱逐/击杀靠近城池的普通野怪（严防怪物混入城中广场！）+ 镇民悠闲漫步
  const enemies = game.enemies?.surface || [];
  for (const npc of (game.townNpcs || [])) {
    if (!npc || npc.layer !== 'surface') continue;
    if (npc.isGuard) {
      npc.atkCd = Math.max(0, (npc.atkCd || 0) - dt);
      if (npc.atkCd <= 0) {
        const threat = enemies.find(e => e && e.hp > 0 && !e.isColossalTitan && Math.hypot(e.x - npc.x, e.y - npc.y) <= 230);
        if (threat) {
          npc.atkCd = 0.85;
          const ang = Math.atan2(threat.y - npc.y, threat.x - npc.x);
          raiseGuardWeapon(npc, ang);
          game.projectiles?.push?.({
            from: 'ally', kind: 'sword', townGuard: true,
            x: npc.x, y: npc.y,
            vx: Math.cos(ang) * 420, vy: Math.sin(ang) * 420,
            dmg: 45, life: 0.55, color: '#38bdf8', layer: 'surface',
          });
          continue;
        }
      }
    }
    walkResident(npc, world, dt);
  }

  // 清除任何意外刷进城池核心区的普通野怪（保留泰坦在外围）
  for (let i = enemies.length - 1; i >= 0; i--) {
    const en = enemies[i];
    if (!en || en.hp <= 0 || en.isColossalTitan || en.isBoss) continue;
    const etx = Math.floor(en.x / TILE_SIZE), ety = Math.floor(en.y / TILE_SIZE);
    if (getTownAt(world, etx, ety)) {
      enemies.splice(i, 1);
    }
  }

  updateColossalTitans(game, dt);
}

// =========================================================================
// 4. 聚落城主交互（支持直接打开城邦服务面板 + 兼容无 UI 测试环境）
// =========================================================================
export function performTownHeal(game, npc, opts = {}) {
  if (!hasSimulationAuthority(game)) return { ok:false, reason:'host_only' };
  const p = game?.player;
  if (!p) return { ok: false };
  const cost = Math.max(0, Number(npc?.healCost) || 0);
  if (cost > 0 && (game.inv?.credits || 0) < cost) {
    if (!opts.silent) game.toast?.(`疗伤休整需要 ${cost} 币`, 'warn');
    return { ok: false, reason: 'no_credits' };
  }
  if (cost > 0) game.inv.credits -= cost;
  p.hp = p.maxHp;
  p.qi = p.maxQi;
  p.sanity = 100;
  p.bleeding = 0;
  p.infected = 0;
  if (opts.silent) return { ok:true };
  game.audio?.play?.('gong');
  game.spawnParticles?.(p.x, p.y, '#4ade80', 16);
  game.toast?.(`在【${npc?.townName || '聚落'}】休整完毕，气血、灵气与道心已全满！`, 'good');
  game.ui?.updateHud?.();
  return { ok: true };
}

export function performTownRecruit(game, npc, opts = {}) {
  if (!hasSimulationAuthority(game)) return { ok:false, reason:'host_only' };
  if (!Array.isArray(game.disciples)) return { ok:false, reason:'no_roster' };
  const { cost, specialist } = TownFavors.townHiring(game,npc);
  if ((game.inv?.credits || 0) < cost) {
    if (!opts.silent) game.toast?.(`招募需要 ${cost} 币`, 'warn');
    return { ok: false, reason: 'no_credits' };
  }
  const role = npc?.recruitRole || 'worker';
  const seed = Math.floor((game.worlds?.surface?.seed || 0) + (game.disciples.length+1)*997 + npc.x*23 + npc.y);
  const name = rollRandomDiscipleName(seed,'',game.disciples.map(d=>d.name));
  const d = createDisciple(npc.x + 28, npc.y + 24, role, name);
  if (specialist) {
    ensureDiscipleProfile(d);
    applyColonistProfileEdits(d,{ adulthoodId:specialist.career });
    d.colonyWorkPriorities={...d.workPriorities};
  }
  game.inv.credits -= cost;
  game.disciples.push(d);
  if (opts.silent) return { ok:true, disciple:d };
  game.audio?.play?.('build');
  game.toast?.(`成功招募【${name}】加入宗门！`, 'good');
  game.ui?.updateHud?.();
  return { ok: true, disciple: d };
}

export function getTitanIntelSummary(game) {
  const world = game?.worlds?.surface;
  const p = game?.player;
  const defeated = game?.stats?.titansDefeated || {};
  const claimed = game?.stats?.titanBountiesClaimed || {};
  const ctr = world ? World.getSafeZoneCenter(world) : { tx: 44, ty: 44 };
  return COLOSSAL_TITAN_DEFS.map(def => {
    const alive = (game?.enemies?.surface || []).find(e => e && e.hp > 0 && e.typeId === def.id);
    const tx = alive ? Math.floor(alive.x / TILE_SIZE) : (ctr.tx + def.dx);
    const ty = alive ? Math.floor(alive.y / TILE_SIZE) : (ctr.ty + def.dy);
    const dx = p ? (tx - Math.floor(p.x / TILE_SIZE)) : def.dx;
    const dy = p ? (ty - Math.floor(p.y / TILE_SIZE)) : def.dy;
    const distTiles = Math.round(Math.hypot(dx, dy));
    const dir = (dx < -8 ? '西' : dx > 8 ? '东' : '') + (dy < -8 ? '北' : dy > 8 ? '南' : '') || '附近';
    return {
      ...def,
      tx, ty, distTiles, dir,
      isDefeated: Boolean(defeated[def.id]),
      bountyClaimed: Boolean(claimed[def.id]),
      hp: alive ? Math.ceil(alive.hp) : 0,
    };
  });
}

export function claimTitanBounty(game, titanId, opts = {}) {
  if (!hasSimulationAuthority(game)) return { ok:false, reason:'host_only' };
  const def = COLOSSAL_TITAN_DEFS.find(d => d.id === titanId);
  if (!def) return { ok: false };
  game.stats ??= {};
  const defeated = game.stats.titansDefeated || {};
  const claimed = game.stats.titanBountiesClaimed ??= {};
  if (!defeated[titanId] || claimed[titanId]) return { ok: false };
  const next = (game.inv?.credits || 0) + def.bountyCredits;
  if (!game.inv || !Number.isSafeInteger(next)) return { ok:false, reason:'inventory_overflow' };
  claimed[titanId] = true;
  game.inv.credits = next;
  if (opts.silent) return { ok:true, credits:def.bountyCredits };
  game.audio?.play?.('gong');
  game.toast?.(`领取【${def.name}】城邦悬赏 +${def.bountyCredits} 币！`, 'good');
  game.ui?.updateHud?.();
  return { ok: true, credits: def.bountyCredits };
}

// 提示、手柄、交谈共用同一套索敌顺序。柜台固定，店家巡街时仍可就近交货。
export function nearestTownInteraction(game) {
  if (!game || game.activeLayer !== 'surface' || !game.player || game.player.downed || game.player.hp<=0) return null;
  let best = null;
  let bestD = 96;
  for (const npc of (game.townNpcs || [])) {
    const d = Math.min(Math.hypot(npc.x - game.player.x, npc.y - game.player.y),
      TownFavors.counterDistance(game,npc,game.player.x,game.player.y));
    if (d < bestD) { bestD = d; best = npc; }
  }
  if (!best) return null;
  const slot=TownFavors.slotOf(best), shop=TownFavors.TOWN_STALLS[best.townId]?.[slot];
  const row=TownFavors.townLedger(game,best.townId);
  const booking=shop && row?.booked?.slot===slot;
  const ready=!!(booking && row.ready);
  const itemKey=shop ? (booking ? shop.joint : shop.quick).item : '';
  const text=best.isLeader ? '城邦服务' : best.isGuard ? '问路探敌' : ready ? '合做可取' :
    booking ? row.readyLabel+'取货' : (shop?.place||'交谈');
  return {kind:'town', key:'F', label:best.name+' · '+text, variant:'merchant',
    target:best, distance:bestD, ready, itemKey};
}

export function interactNearestTownNpc(game) {
  const best=nearestTownInteraction(game)?.target;
  if (!best) return false;
  const greeting = greetResident(best, game);
  if (!best.isLeader) {
    if (game.ui && typeof document !== 'undefined' && openNpcDialogue(game, {
      character: best,
      name: best.name,
      title: best.townName || best.townId,
      sealText: best.isGuard ? '巡守' : '街坊',
      ...townDialogue(game,best,greeting),
    })) return true;
    game.spawnFloat?.(best.x, best.y - 26, best.name, '#fde68a');
    game.toast?.(`${best.name}说「${greeting}」`, 'good');
    return true;
  }
  if (typeof game.ui?.openTownServiceModal === 'function') {
    game.ui.openTownServiceModal(best);
    return true;
  }
  // 无 UI 环境直接按职责结算（保持自动化测试兼容）
  if (best.role === 'healer') {
    TownFavors.submitService(game,TownFavors.servicePayload(game,best,'heal'));
    return true;
  }
  game.toast?.(`${best.name}：${best.greeting}`, 'good');
  return true;
}

// =========================================================================
// 5. 境界左键攻击进化（每突破 1 重境界，左键永久叠加 1 道专属视觉与机制招式！）
// =========================================================================
export const REALM_LEFT_CLICK_EVOLUTIONS = Object.freeze([
  Object.freeze({ realm: 0, name: '凡器挥击', desc: '基础兵器挥斩或射击' }),
  Object.freeze({ realm: 1, name: '炼气初期 · 弯月青锋波', desc: '每次左键向前斩出一道宽幅弯月青锋剑气，穿透 2 名敌人并击退' }),
  Object.freeze({ realm: 2, name: '炼气圆满 · 双翼旋灵刃', desc: '每次左键额外向两侧 ±18° 发射 2 道高速旋转玉金灵刃' }),
  Object.freeze({ realm: 3, name: '筑基 · 九霄落雷阵', desc: '每第 2 记左键于准星处降下分叉青金天雷，造成范围溅射与感电' }),
  Object.freeze({ realm: 4, name: '金丹 · 裂地碎岩罡', desc: '每第 3 记左键劈出赤金扇形地裂剑罡，直接震碎前方野区山岩爆矿' }),
  Object.freeze({ realm: 5, name: '元婴 · 归宗索敌飞剑', desc: '每次左键唤出 2 柄紫金尾迹飞剑，自动弯弧索敌追杀周围目标' }),
  Object.freeze({ realm: 6, name: '化神 · 紫霄连锁劫雷', desc: '每第 2 记左键激发紫白雷链，在最多 4 名敌人间跳跃导电破盾' }),
  Object.freeze({ realm: 7, name: '飞升 · 量子奇点星爆', desc: '每第 3 记左键展开暗核引力奇点，吸附敌群并引发空间网格斩击' }),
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

  // 境界 1+ · 炼气弯月青锋剑气波（宽幅弯月特效）
  if (realm >= 1) {
    projs.push({
      from: 'player', kind: 'sword',
      x: p.x + Math.cos(angle) * 20, y: p.y + Math.sin(angle) * 20,
      vx: Math.cos(angle) * 460, vy: Math.sin(angle) * 460,
      dmg: Math.max(9, Math.round(baseDmg * 0.48)),
      fromPlayer: true, pierce: 2, life: 0.56, radius: 13,
      color: '#38f9d7', layer, isRealmCrescent: true, angle,
    });
    game.effects?.push?.({
      type: 'realm_crescent', x: p.x + Math.cos(angle) * 26, y: p.y + Math.sin(angle) * 26,
      angle, radius: 34, life: 0.24, maxLife: 0.24, color: '#38f9d7',
    });
    triggered.push('qi_wave');
  }

  // 境界 2+ · 筑基双翼旋灵刃（±18°）
  if (realm >= 2) {
    for (const spread of [-0.31, 0.31]) {
      const a = angle + spread;
      projs.push({
        from: 'player', kind: 'sword',
        x: p.x + Math.cos(a) * 18, y: p.y + Math.sin(a) * 18,
        vx: Math.cos(a) * 425, vy: Math.sin(a) * 425,
        dmg: Math.max(8, Math.round(baseDmg * 0.38)),
        fromPlayer: true, life: 0.5, radius: 8,
        color: '#fde047', layer, isRealmTwinBlade: true, angle: a,
      });
    }
    triggered.push('twin_blades');
  }

  // 境界 3+ · 金丹九霄落雷阵（每 2 记左键分叉天雷）
  if (realm >= 3 && seq % 2 === 0) {
    const distToMouse = Math.min(240, Math.max(76, Math.hypot(worldX - p.x, worldY - p.y)));
    const lx = p.x + Math.cos(angle) * distToMouse;
    const ly = p.y + Math.sin(angle) * distToMouse;
    game.effects?.push?.({ type: 'realm_sky_bolt', x: lx, y: ly, life: 0.34, maxLife: 0.34, color: '#fde047' });
    game.effects?.push?.({ type: 'shockwave', x: lx, y: ly, radius: 80, life: 0.28, maxLife: 0.28, color: '#fde047' });
    const lDmg = Math.max(15, Math.round(baseDmg * 0.68));
    for (const en of enemies) {
      if (en && en.hp > 0 && Math.hypot(en.x - lx, en.y - ly) <= 88) {
        damageEnemy(game, en, lDmg, '#fde047', lx, ly, { fromPlayer: true });
      }
    }
    triggered.push('jindan_lightning');
  }

  // 境界 4+ · 元婴裂地碎岩罡（每 3 记左键地裂扇形波 + 碎山爆矿）
  if (realm >= 4 && seq % 3 === 0) {
    game.effects?.push?.({ type: 'realm_earth_shatter', x: p.x, y: p.y, angle, range: 150, life: 0.42, maxLife: 0.42, color: '#fb923c' });
    game.addScreenShake?.(5.5);
    if (world && layer === 'surface') {
      let smashed = 0;
      for (let step = 1; step <= 4; step++) {
        for (const side of [-0.25, 0, 0.25]) {
          const tx = Math.floor((p.x + Math.cos(angle + side) * step * TILE_SIZE) / TILE_SIZE);
          const ty = Math.floor((p.y + Math.sin(angle + side) * step * TILE_SIZE) / TILE_SIZE);
          if (isProtectedFromTerrainDestruction(world, tx, ty)) continue;
          const t = World.getTile(world, tx, ty, false);
          if (t && t.rock) {
            t.rock = null;
            t.ground = 'ruins_plain';
            World.markTileDirty(world, t);
            smashed++;
            game.spawnParticles?.((tx + 0.5) * TILE_SIZE, (ty + 0.5) * TILE_SIZE, '#fb923c', 8, { gravity: 190, vyBias: -85, size: 3 });
            if (game.inv) game.inv.stone = (game.inv.stone || 0) + 2;
          }
        }
      }
      if (smashed > 0) game.spawnFloat?.(p.x, p.y - 36, `裂地罡碎岩 ×${smashed}!`, '#fb923c');
    }
    triggered.push('yuanying_shatter');
  }

  // 境界 5+ · 化神归宗索敌飞剑 ×2
  if (realm >= 5) {
    const targets = enemies
      .filter(e => e && e.hp > 0 && Math.hypot(e.x - p.x, e.y - p.y) <= 360)
      .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))
      .slice(0, 2);
    for (let i = 0; i < 2; i++) {
      const tgt = targets[i] || targets[0] || null;
      const a = tgt ? Math.atan2(tgt.y - p.y, tgt.x - p.x) : (angle + (i === 0 ? -0.58 : 0.58));
      projs.push({
        from: 'player', kind: 'sword',
        x: p.x + Math.cos(a + (i === 0 ? 1.3 : -1.3)) * 22,
        y: p.y + Math.sin(a + (i === 0 ? 1.3 : -1.3)) * 22,
        vx: Math.cos(a) * 540, vy: Math.sin(a) * 540,
        dmg: Math.max(18, Math.round(baseDmg * 0.58)),
        fromPlayer: true, homing: true, life: 0.74, radius: 9,
        color: '#c084fc', layer, isRealmHomingSword: true, angle: a,
      });
    }
    triggered.push('huashen_swords');
  }

  // 境界 6+ · 渡劫紫霄连锁劫雷（4 目标折线电弧）
  if (realm >= 6 && seq % 2 === 0) {
    const chain = enemies
      .filter(e => e && e.hp > 0 && Math.hypot(e.x - p.x, e.y - p.y) <= 320)
      .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))
      .slice(0, 4);
    const pts = [{ x: p.x, y: p.y }];
    const cDmg = Math.max(24, Math.round(baseDmg * 0.62));
    for (const en of chain) {
      pts.push({ x: en.x, y: en.y });
      damageEnemy(game, en, cDmg, '#c084fc', pts[pts.length - 2].x, pts[pts.length - 2].y, { fromPlayer: true });
    }
    if (pts.length > 1) {
      game.effects?.push?.({ type: 'realm_chain_arc', points: pts, life: 0.3, maxLife: 0.3, color: '#a855f7' });
    }
    triggered.push('dujie_chain');
  }

  // 境界 7 · 赛博飞升量子奇点星爆（暗核引力场 + 空间几何斩）
  if (realm >= 7 && seq % 3 === 0) {
    const distToMouse = Math.min(260, Math.max(95, Math.hypot(worldX - p.x, worldY - p.y)));
    const sx = p.x + Math.cos(angle) * distToMouse;
    const sy = p.y + Math.sin(angle) * distToMouse;
    game.effects?.push?.({ type: 'realm_singularity', x: sx, y: sy, radius: 130, life: 0.5, maxLife: 0.5, color: '#22d3ee' });
    game.spawnParticles?.(sx, sy, '#22d3ee', 20, { gravity: 0, size: 3 });
    const qDmg = Math.max(36, Math.round(baseDmg * 0.9));
    for (const en of enemies) {
      if (!en || en.hp <= 0) continue;
      const d = Math.hypot(en.x - sx, en.y - sy);
      if (d <= 150) {
        if (!en.isColossalTitan && d > 12) {
          en.x += ((sx - en.x) / d) * 38;
          en.y += ((sy - en.y) / d) * 38;
        }
        damageEnemy(game, en, qDmg, '#22d3ee', sx, sy, { fromPlayer: true, isCrit: true });
      }
    }
    triggered.push('quantum_singularity');
  }

  return { triggered };
}
