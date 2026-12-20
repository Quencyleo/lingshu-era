// 天工灵枢自动化产线引擎 (无限世界流式区块支持 + 传送带 + 双向分流器 + 飞空物流无人机 + 钻机 + 熔炉 + 装配机 + 储物枢纽 + 灵能电网 + 戴森环共鸣)
import { BUILDINGS, CROPS, ITEMS, SEASONS, ERAS, TILE_SIZE } from './config.js';
import {
  getTile as getWorldTile, markTileDirty, syncCropIndexForTile,
  forEachBuildingTile, rebuildBuildingIndex,
  forEachCropTile, rebuildCropIndex, updateLivingNature
} from './world.js';
import { getCosmicRelicModifiers } from './cosmos.js';
import { getCompanionOathBuff } from './bonds.js';

export const DIR_DX = [0, 1, 0, -1]; // 0:N 1:E 2:S 3:W
export const DIR_DY = [-1, 0, 1, 0];

export const SMELT_MAP = {
  iron_ore: 'iron',
  copper_ore: 'copper',
  spirit_ore: 'spirit_stone',
  rice: 'spirit_meal',
  meat: 'spirit_meal',
  scrap: 'iron',
  cyberwheat: 'battery',
  lingzhi: 'pill_qi',
};

const AUTO_SMELT_PRIORITY = ['iron_ore', 'copper_ore', 'spirit_ore', 'scrap'];

const BELT_AGRI_FUSION = {
  cyberwheat: { outItem: 'battery', outCount: 1 },
  lingzhi:    { outItem: 'pill_qi', outCount: 1 },
};

export const ASSEMBLER_RECIPES = [
  { id: 'ammo',          inItem: 'iron',         inLabel: '精铁',   outItem: 'ammo',        outCount: 4, label: '灵能弹药' },
  { id: 'chip',          inItem: 'copper',       inLabel: '赤铜',   outItem: 'chip',        outCount: 1, label: '符篆芯片' },
  { id: 'battery',       inItem: 'spirit_stone', inLabel: '纯灵石', outItem: 'battery',     outCount: 1, label: '聚灵电池' },
  { id: 'war_gear',      inItem: 'iron',         inLabel: '精铁',   outItem: 'war_gear',    outCount: 1, label: '制式玄铁军备' },
  { id: 'siege_kit',     inItem: 'copper',       inLabel: '赤铜',   outItem: 'siege_kit',   outCount: 1, label: '破城火炮套件' },
  { id: 'wheat_battery', inItem: 'cyberwheat',   inLabel: '光伏麦', outItem: 'battery',     outCount: 1, label: '灵麦聚能电池' },
  { id: 'lingzhi_pill',  inItem: 'lingzhi',      inLabel: '九叶芝', outItem: 'pill_qi',     outCount: 1, label: '灵芝聚气丹' },
  { id: 'lotus_tea',     inItem: 'icelotus',     inLabel: '寒冰莲', outItem: 'pill_sanity', outCount: 2, label: '寒莲清心茶' },
];

export function getAssemblerRecipe(idx = 0) {
  const safeIdx = ((idx || 0) % ASSEMBLER_RECIPES.length + ASSEMBLER_RECIPES.length) % ASSEMBLER_RECIPES.length;
  return ASSEMBLER_RECIPES[safeIdx];
}

export function getAssemblerRecipeLabel(buildingOrIdx = 0, detailed = false) {
  const idx = typeof buildingOrIdx === 'object' && buildingOrIdx !== null
    ? (buildingOrIdx.recipeIdx || 0)
    : (buildingOrIdx || 0);
  const rec = getAssemblerRecipe(idx);
  return detailed ? `${rec.label} (${rec.inLabel}→×${rec.outCount})` : rec.label;
}

function getTile(world, tx, ty) {
  return getWorldTile(world, tx, ty, false);
}

function computePowerLinks(generators, consumers, powered) {
  const links = [];
  if (generators.length === 0) return links;

  const MAX_LINK_DIST = TILE_SIZE * 20;
  const FALLBACK_LINK_DIST = TILE_SIZE * 32;

  // 每个耗电设备连接至最近的一座发电机，保持电网线条清晰美观
  for (const c of consumers) {
    let best = null;
    let bestD = Infinity;
    for (const g of generators) {
      const d = Math.hypot(g.cx - c.cx, g.cy - c.cy);
      if (d < bestD) { bestD = d; best = g; }
    }
    if (best && bestD <= FALLBACK_LINK_DIST) {
      links.push({
        x1: best.cx, y1: best.cy,
        x2: c.cx, y2: c.cy,
        powered,
        fromId: best.id,
        toId: c.id,
        isBackbone: false,
      });
    }
  }

  // 相邻发电机之间建立骨干互联（构成整齐的灵能主干电网）
  for (let i = 0; i < generators.length; i++) {
    const g1 = generators[i];
    let nearest = null;
    let bestD = MAX_LINK_DIST;
    for (let j = i + 1; j < generators.length; j++) {
      const g2 = generators[j];
      const d = Math.hypot(g1.cx - g2.cx, g1.cy - g2.cy);
      if (d < bestD) { bestD = d; nearest = g2; }
    }
    if (nearest) {
      links.push({
        x1: g1.cx, y1: g1.cy,
        x2: nearest.cx, y2: nearest.cy,
        powered,
        fromId: g1.id,
        toId: nearest.id,
        isBackbone: true,
      });
    }
  }

  return links;
}

// 真正入库成品计数（供真实工业教学与 deliveredPerMin 精确统计，统一使用模拟时钟防暂停吞统计）
function recordDelivered(game, count = 1) {
  if (!Array.isArray(game._factoryDeliveries)) game._factoryDeliveries = [];
  const now = (typeof game.simElapsed === 'number') ? game.simElapsed : (game.elapsed || 0);
  const qty = Math.max(1, Math.round(count));
  for (let i = 0; i < qty; i++) game._factoryDeliveries.push(now);
  if (!game.stats || typeof game.stats !== 'object') game.stats = {};
  game.stats.factoryDelivered = (game.stats.factoryDelivered || 0) + qty;
}

// 传送带/分流器逐格搬运计数（与真正入库分离，避免虚高吞吐率）
function recordBeltMove(game, count = 1) {
  if (!Array.isArray(game._factoryBeltMoves)) game._factoryBeltMoves = [];
  const now = (typeof game.simElapsed === 'number') ? game.simElapsed : (game.elapsed || 0);
  for (let i = 0; i < count; i++) game._factoryBeltMoves.push(now);
}

function isOutputTileJammed(outTile) {
  if (!outTile?.building || outTile.building.blueprint) return false;
  const tb = outTile.building;
  if ((tb.id === 'belt' || tb.id === 'splitter') && outTile.beltItem) return true;
  if (tb.id === 'furnace' && tb.inputItem) return true;
  if (tb.id === 'assembler' && tb.hasMat) return true;
  return false;
}

function countCosmicMegastructure(game, megaId) {
  const layers = game.cosmos?.layers;
  if (!layers) return 0;
  let total = 0;
  for (const nodes of Object.values(layers)) {
    if (!Array.isArray(nodes)) continue;
    for (const nd of nodes) {
      if (nd?.faction === 'player' && Array.isArray(nd.megastructures) && nd.megastructures.includes(megaId)) {
        total += 1;
      }
    }
  }
  return total;
}

function hasSectElder(game, titleId) {
  return Array.isArray(game.disciples) && game.disciples.some(d => d.hp > 0 && d.elderTitle === titleId);
}

function ownsSettlement(game, cityId) {
  return Array.isArray(game?.settlements) && game.settlements.some(
    (s) => s && s.id === cityId && s.faction === 'player'
  );
}

function tryDeliverToTarget(game, targetTile, item, excessProgress = 0, fromDir = null) {
  if (!targetTile || !targetTile.building || targetTile.building.blueprint) return false;
  const tb = targetTile.building;

  if ((tb.id === 'belt' || tb.id === 'splitter') && !targetTile.beltItem) {
    targetTile.beltItem = {
      item,
      progress: tb.id === 'splitter' ? 0.52 : Math.min(0.28, Math.max(0, excessProgress)),
      fromDir,
    };
    recordBeltMove(game, 1);
    return true;
  }
  if (tb.id === 'collector') {
    game.addItem(item, 1);
    recordDelivered(game, 1);
    tb.workProgress = 1;
    tb.activeGlow = 4.0;
    if (game.activeLayer === 'surface') {
      game.spawnFloat(targetTile.x * TILE_SIZE + 16, targetTile.y * TILE_SIZE, '+1', '#38f9d7');
    }
    return true;
  }
  if (tb.id === 'furnace' && !tb.inputItem && SMELT_MAP[item]) {
    tb.inputItem = item;
    tb.timer = 0;
    tb.idleTimer = 0;
    tb.workProgress = 0.02;
    recordBeltMove(game, 1);
    return true;
  }
  if (tb.id === 'assembler' && !tb.hasMat) {
    const rec = getAssemblerRecipe(tb.recipeIdx || 0);
    if (rec.inItem === item) {
      tb.hasMat = true;
      tb.customOut = null;
      tb.timer = 0;
      tb.workProgress = 0.02;
      recordBeltMove(game, 1);
      return true;
    }
    // 农耕×炼丹×天工融合：传送带送入光伏灵麦自动提炼聚灵电池，送入九叶灵芝自动炼制聚气丹！
    if (BELT_AGRI_FUSION[item]) {
      tb.hasMat = true;
      tb.customOut = BELT_AGRI_FUSION[item];
      tb.timer = 0;
      tb.workProgress = 0.02;
      recordBeltMove(game, 1);
      return true;
    }
  }
  return false;
}

export function updateFactory(game, dt) {
  const world = game.worlds.surface;
  if (!world) {
    game.powerLinks = [];
    return;
  }

  // 1. 计算灵能电网供电、耗电与电线连线元数据
  const isDay = game.timeOfDay >= 6 && game.timeOfDay <= 18.5;
  const solarMult = isDay ? game.weather.solarMult : 0.15;
  let powerGen = 0;
  let powerUse = 0;
  let scienceGain = 0;
  let machineNoise = 0;
  let wonderTaiji = false;

  const belts = [];
  const machines = [];
  const sprinklers = [];
  const droneHubs = [];
  const generators = [];
  const consumers = [];
  const hasAlchemyElder = hasSectElder(game, 'alchemy_elder');
  const outerCrops = [];

  // 60FPS O(buildings) + O(crops) 增量空间索引：仅在索引尚未建立时懒初始化一次，每帧零全图 9,216 格扫描！
  if (!(world._buildingCoords instanceof Set)) {
    rebuildBuildingIndex(world);
  }
  if (!(world._cropCoords instanceof Set)) {
    rebuildCropIndex(world);
  }

  // 仅清除上帧被八卦灵泉滋养过的格子标记（免全图清零）
  if (Array.isArray(world._prevInfusedTiles) && world._prevInfusedTiles.length > 0) {
    for (let i = 0; i < world._prevInfusedTiles.length; i++) {
      world._prevInfusedTiles[i].spiritInfused = false;
    }
    world._prevInfusedTiles.length = 0;
  }

  // O(crops) 增量收集核心 0..87 之外的外域灵田（彻底消灭每帧 9,216 格全图扫描！）
  forEachCropTile(world, (tile) => {
    if (tile?.crop && (tile.x < 0 || tile.y < 0 || tile.x >= world.width || tile.y >= world.height)) {
      outerCrops.push(tile);
    }
  });

  forEachBuildingTile(world, (tile) => {
    const b = tile.building;
    if (!b || b.blueprint) return;
    const def = BUILDINGS[b.id];
    if (!def) return;

    const x = tile.x, y = tile.y;
    const cx = x * TILE_SIZE + TILE_SIZE / 2;
    const cy = y * TILE_SIZE + TILE_SIZE / 2;

    if (b.id === 'wonder_taiji') wonderTaiji = true;
    if (def.powerGen) {
      powerGen += b.id === 'solar_bagua' ? def.powerGen * solarMult : def.powerGen;
      generators.push({ id: b.id, x, y, cx, cy });
    }
    if (def.powerUse) {
      powerUse += def.powerUse;
      consumers.push({ id: b.id, x, y, cx, cy });
    }
    if (def.scienceRate) scienceGain += def.scienceRate;
    if (def.noise) machineNoise += def.noise * 0.25;

    if (b.id === 'belt' || b.id === 'splitter') belts.push(tile);
    else if (b.id === 'drone_hub') droneHubs.push(tile);
    else if (def.isMachine) machines.push(tile);
    else if (b.id === 'sprinkler') sprinklers.push(tile);
    else if (b.id === 'alchemy_stove') {
      const alcSpeed = hasAlchemyElder ? 1.25 : 1.0;
      b.timer = (b.timer || 0) + dt * alcSpeed;
      b.workProgress = Math.min(1, b.timer / 28);
      b.opStatus = 'running';
      if (b.timer >= 28) {
        b.timer = 0;
        b.workProgress = 0;
        game.addItem('pill_qi', 1);
        recordDelivered(game, 1);
        if (game.activeLayer === 'surface') {
          game.spawnFloat(x * TILE_SIZE + 16, y * TILE_SIZE, '+1 聚气丹', '#d8b4fe');
        }
      }
    }
  });

  // 诸天巨构【戴森聚灵环】：每建成 1 座为地面电网永久输电 +120kW！
  const dysonCount = countCosmicMegastructure(game, 'dyson_ring');
  const dysonPower = dysonCount * 120;
  powerGen += dysonPower;
  game.power.dysonBonus = dysonPower;

  // 征服【赛博南天门】（【南天星轨接入】）：地面灵能电网永久 +80kW！+ 宇宙遗物电网加成
  const relicMods = getCosmicRelicModifiers(game);
  const factionPowerBonus = ownsSettlement(game, 'cybertianting') ? 80 : 0;
  powerGen += factionPowerBonus + (relicMods.powerBonus || 0);
  game.power.factionBonus = factionPowerBonus;

  // 天工赛博大道节点【cyber_root】：电网发电效率 +15%，科研产出 +25%
  const hasCyberRoot = Array.isArray(game.player?.daoSkills) && game.player.daoSkills.includes('cyber_root');
  if (hasCyberRoot) {
    powerGen *= 1.15;
  }

  game.power.gen = Math.round(powerGen);
  game.power.use = Math.round(powerUse);
  const powerRatio = powerUse <= 0 ? 1 : Math.min(1, powerGen / powerUse);
  game.power.ratio = powerRatio;
  game.hasWonderTaiji = wonderTaiji;
  // 增量电网拓扑缓存：仅在建筑增删 (_powerGridDirty) / 供电通断变化 / 每 1.5s 重建电线连线，200+ 机器稳 60FPS！
  const gridPowered = powerRatio >= 0.25;
  world._powerLinksAge = (world._powerLinksAge || 0) + dt;
  const sigCount = generators.length * 10000 + consumers.length;
  if (
    world._powerGridDirty ||
    !Array.isArray(world._cachedPowerLinks) ||
    world._cachedPowerPowered !== gridPowered ||
    world._cachedPowerSig !== sigCount ||
    world._powerLinksAge >= 1.5
  ) {
    world._cachedPowerLinks = computePowerLinks(generators, consumers, gridPowered);
    world._powerGridDirty = false;
    world._powerLinksAge = 0;
    world._cachedPowerPowered = gridPowered;
    world._cachedPowerSig = sigCount;
  }
  game.powerLinks = world._cachedPowerLinks;

  // 书院持续产出悟道科研点（大长老 +15%、灵脉共鸣 +35%、cyber_root +25%）
  if (scienceGain > 0) {
    let mult = 1;
    if (game.hasPolicy('dao_resonance')) mult *= 1.35;
    if (hasCyberRoot) mult *= 1.25;
    if (hasSectElder(game, 'grand_elder')) mult *= 1.15;
    if (relicMods.sciMult) mult *= relicMods.sciMult;
    game.addItem('science', scienceGain * mult * dt * (0.4 + 0.6 * powerRatio));
  }

  // 机器产线产生噪音吸引远方丧尸（坚壁清野国策降低噪音）
  if (machineNoise > 0) {
    const nMult = game.hasPolicy('iron_bastion') ? 0.6 : 1.0;
    game.noiseLevel = Math.min(100, Math.max(game.noiseLevel, machineNoise * nMult));
  }

  // 2. 八卦自动灵泉 × 灵能电网 × 修仙联动：浇灌周围 5x5 农田；电网供电 >= 50% 时赋予 spiritInfused（增速 +35% 且收获直灌修为与灵气！）
  const sprinklerPowered = powerGen > 0 && powerRatio >= 0.5;
  if (!Array.isArray(world._prevInfusedTiles)) world._prevInfusedTiles = [];
  for (const st of sprinklers) {
    for (let dy = -2; dy <= 2; dy++) {
      for (let dx = -2; dx <= 2; dx++) {
        const nt = getTile(world, st.x + dx, st.y + dy);
        if (nt && nt.tilled) {
          nt.watered = true;
          nt.moisture = 1.0;
          syncCropIndexForTile(world, nt);
          if (sprinklerPowered) {
            nt.spiritInfused = true;
            world._prevInfusedTiles.push(nt);
          }
        }
      }
    }
  }

  // 2a. 推进大世界活态自然生态（晴日土壤蒸发 + 雨后野生灵菇萌发）
  updateLivingNature(world, game, dt);

  const oathBuff = typeof getCompanionOathBuff === 'function' ? getCompanionOathBuff(game) : null;

  // 2b. 无限外域区块农作物生长推进（O(crops) 增量，任意负坐标或遥远外域开辟的灵田同样茁壮生长！）
  if (outerCrops.length > 0) {
    const season = SEASONS[game.seasonIdx] || SEASONS[0];
    const eraDef = ERAS[game.era];
    const isRain = (game.weather?.rain || 0) > 0;
    let growMult = season.cropMult || 1;
    if (eraDef?.cropBonus) growMult *= (1 + eraDef.cropBonus);
    if (game.hasTech('agriculture')) growMult *= 1.15;
    if (game.hasPolicy('farming_first')) growMult *= 1.35;
    if (relicMods.cropMult) growMult *= relicMods.cropMult;
    if (oathBuff?.cropMult > 1) growMult *= oathBuff.cropMult;
    const tamedStags = (game.beasts || []).filter(b => b.tamed && b.hp > 0 && b.speciesId === 'spirit_stag');
    for (const t of outerCrops) {
      if (isRain) t.watered = true;
      const cdef = CROPS[t.crop.id];
      if (!cdef) continue;
      const inSeason = cdef.seasons.includes(season.id) ? 1.0 : 0.45;
      const waterBoost = t.watered ? 1.4 : 0.45;
      const infusedBoost = t.spiritInfused ? 1.35 : 1.0;
      let stagBoost = 1.0;
      if (tamedStags.length > 0) {
        const cx = t.x * TILE_SIZE + 16, cy = t.y * TILE_SIZE + 16;
        for (const st of tamedStags) {
          if (Math.hypot(st.x - cx, st.y - cy) <= 140) { stagBoost = 1.5; break; }
        }
      }
      t.crop.growth = Math.min(t.crop.maxGrowth, t.crop.growth + dt * growMult * inSeason * waterBoost * infusedBoost * stagBoost);
    }
  }

  // 工业加速倍率（含天工堂主 +25%、征服墨家天工城【墨家非攻天工】+30%、宇宙遗物超频、佳节吉运 1.5×） + 驯服玄铁蛮牛对附近钻机的共鸣加持
  const festivalFactoryMult = game.festivalBuff?.factoryMult || game.festivalBuffs?.factoryMult || (game.festivalActive ? 1.5 : 1.0);
  const speedMult = (0.25 + 0.75 * powerRatio)
    * (game.hasPolicy('industrial_rush') ? 1.45 : 1.0)
    * (hasSectElder(game, 'tiangong_elder') ? 1.25 : 1.0)
    * (ownsSettlement(game, 'mojia') ? 1.30 : 1.0)
    * (relicMods.factoryMult || 1.0)
    * (oathBuff?.factorySpeedMult || 1.0)
    * festivalFactoryMult;
  const tamedOxen = Array.isArray(game.beasts)
    ? game.beasts.filter(bx => bx.tamed && bx.hp > 0 && bx.speciesId === 'armored_ox')
    : [];

  // 3. 自动化机器逻辑 (钻机 / 熔炉 / 装配机 / 储物枢纽) + 实时 workProgress (0..1) + 诊断状态 opStatus
  for (const tile of machines) {
    const b = tile.building;
    const def = BUILDINGS[b.id];
    const dir = b.dir ?? 1;
    const outX = tile.x + DIR_DX[dir];
    const outY = tile.y + DIR_DY[dir];
    const outTile = getTile(world, outX, outY);
    const lowPower = (def?.powerUse || 0) > 0 && (powerGen <= 0 || powerRatio < 0.25);

    if (b.id === 'drill') {
      const cycle = 3.0;
      // 实时探测脚下或周围 1 格矿脉（用于精准标注 no_ore 诊断气泡与开采）
      let veinTile = tile.resource?.vein ? tile : null;
      if (!veinTile) {
        for (let d = 0; d < 4; d++) {
          const adj = getTile(world, tile.x + DIR_DX[d], tile.y + DIR_DY[d]);
          if (adj?.resource?.vein) { veinTile = adj; break; }
        }
      }
      const dxPx = tile.x * TILE_SIZE + 16, dyPx = tile.y * TILE_SIZE + 16;
      const nearOx = tamedOxen.some(ox => Math.hypot(ox.x - dxPx, ox.y - dyPx) <= 180);
      b.timer = (b.timer || 0) + dt * speedMult * (nearOx ? 1.4 : 1.0);
      b.workProgress = Math.max(0, Math.min(1, b.timer / cycle));

      const outJammed = b.timer >= cycle * 0.92 && isOutputTileJammed(outTile);
      if (lowPower) b.opStatus = 'no_power';
      else if (!veinTile) b.opStatus = 'no_ore';
      else if (outJammed) b.opStatus = 'jammed';
      else b.opStatus = 'running';

      if (b.timer >= cycle) {
        const oreType = veinTile?.resource?.type || 'stone';

        const consumeVeinReserve = () => {
          if (!veinTile?.resource?.vein) return;
          if (typeof veinTile.resource.reserves !== 'number') veinTile.resource.reserves = 90;
          veinTile.resource.reserves -= 1;
          markTileDirty(world, veinTile);
          if (veinTile.resource.reserves <= 0) {
            veinTile.resource = null;
            if (game.activeLayer === 'surface') {
              game.spawnFloat(veinTile.x * TILE_SIZE + 16, veinTile.y * TILE_SIZE - 8, '⛏️ 矿脉枯竭！', '#f97316');
            }
            game.addLog('一处自动钻机开采的矿脉已枯竭，请向外围山脉或地下矿洞铺设新产线！', 'warn');
          }
        };

        if (tryDeliverToTarget(game, outTile, oreType, 0, dir)) {
          consumeVeinReserve();
          b.timer = 0;
          b.workProgress = 0;
        } else if (b.timer >= 6.5) {
          // 即使没接传送带也缓慢缓存入库，防止新手困惑卡死
          game.addItem(oreType, 1);
          consumeVeinReserve();
          recordDelivered(game, 1);
          b.timer = 0;
          b.workProgress = 0;
        }
      }
    } else if (b.id === 'furnace') {
      const cycle = 2.6;
      // 优先从非出口方向的相邻传送带吸取可冶炼物
      if (!b.inputItem) {
        for (let d = 0; d < 4; d++) {
          const ix = tile.x + DIR_DX[d], iy = tile.y + DIR_DY[d];
          if (ix === outX && iy === outY) continue;
          const inTile = getTile(world, ix, iy);
          if (inTile?.building?.id === 'belt' && inTile.beltItem && SMELT_MAP[inTile.beltItem.item]) {
            b.inputItem = inTile.beltItem.item;
            inTile.beltItem = null;
            b.timer = 0;
            b.idleTimer = 0;
            break;
          }
        }
        // 自动冶炼兜底：若空闲超过 1.2 秒且没有传送带供料，则从宗门仓库自动抽取原矿冶炼！
        if (!b.inputItem) {
          b.idleTimer = (b.idleTimer || 0) + dt;
          if (b.idleTimer >= 1.2) {
            for (const oreId of AUTO_SMELT_PRIORITY) {
              if ((game.inv[oreId] || 0) >= 1) {
                game.inv[oreId] -= 1;
                b.inputItem = oreId;
                b.timer = 0;
                b.idleTimer = 0;
                break;
              }
            }
          }
        }
      }

      if (b.inputItem) {
        b.timer = (b.timer || 0) + dt * speedMult;
        b.workProgress = Math.max(0, Math.min(1, b.timer / cycle));
        const outJammed = b.timer >= cycle * 0.92 && isOutputTileJammed(outTile);
        b.opStatus = lowPower ? 'no_power' : (outJammed ? 'jammed' : 'running');
        if (b.timer >= cycle) {
          const produced = SMELT_MAP[b.inputItem];
          if (tryDeliverToTarget(game, outTile, produced, 0, dir)) {
            b.inputItem = null;
            b.timer = 0;
            b.workProgress = 0;
          } else if (b.timer >= 5.0) {
            game.addItem(produced, 1);
            recordDelivered(game, 1);
            b.inputItem = null;
            b.timer = 0;
            b.workProgress = 0;
          }
        }
      } else {
        b.workProgress = 0;
        b.opStatus = lowPower ? 'no_power' : 'idle';
      }
    } else if (b.id === 'assembler') {
      const cycle = 4.0;
      const rec = getAssemblerRecipe(b.recipeIdx || 0);
      b.recipeLabel = rec.label;
      if (!b.hasMat) {
        // 先尝试从非出口相邻传送带抓取（支持当前配方与农耕炼丹融合原料）
        for (let d = 0; d < 4; d++) {
          const ix = tile.x + DIR_DX[d], iy = tile.y + DIR_DY[d];
          if (ix === outX && iy === outY) continue;
          const inTile = getTile(world, ix, iy);
          const beltItemId = inTile?.building?.id === 'belt' ? inTile.beltItem?.item : null;
          if (!beltItemId) continue;
          if (beltItemId === rec.inItem) {
            inTile.beltItem = null;
            b.hasMat = true;
            b.customOut = null;
            b.timer = 0;
            break;
          }
          if (BELT_AGRI_FUSION[beltItemId]) {
            inTile.beltItem = null;
            b.hasMat = true;
            b.customOut = BELT_AGRI_FUSION[beltItemId];
            b.timer = 0;
            break;
          }
        }
        // 或者直接从仓库原料自动补料
        if (!b.hasMat && (game.inv[rec.inItem] || 0) >= 1) {
          game.inv[rec.inItem] -= 1;
          b.hasMat = true;
          b.customOut = null;
          b.timer = 0;
        }
      }

      if (b.hasMat) {
        b.timer = (b.timer || 0) + dt * speedMult;
        b.workProgress = Math.max(0, Math.min(1, b.timer / cycle));
        const outJammed = b.timer >= cycle * 0.92 && isOutputTileJammed(outTile);
        b.opStatus = lowPower ? 'no_power' : (outJammed ? 'jammed' : 'running');
        if (b.timer >= cycle) {
          const outSpec = b.customOut || rec;
          if (outTile?.building && (outTile.building.id === 'belt' || outTile.building.id === 'splitter') && !outTile.building.blueprint && !outTile.beltItem) {
            outTile.beltItem = { item: outSpec.outItem, progress: 0, fromDir: dir };
            recordBeltMove(game, 1);
            if (outSpec.outCount > 1) {
              game.addItem(outSpec.outItem, outSpec.outCount - 1);
              recordDelivered(game, outSpec.outCount - 1);
            }
            b.hasMat = false;
            b.customOut = null;
            b.timer = 0;
            b.workProgress = 0;
          } else if (outJammed && b.timer < 6.0) {
            // 出口传送带堵塞时短暂等待，以便玩家通过 jammed 诊断图标发现拥堵
          } else {
            game.addItem(outSpec.outItem, outSpec.outCount);
            recordDelivered(game, outSpec.outCount);
            if (outTile?.building?.id === 'collector') {
              outTile.building.workProgress = 1;
              outTile.building.activeGlow = 4.0;
            }
            b.hasMat = false;
            b.customOut = null;
            b.timer = 0;
            b.workProgress = 0;
          }
        }
      } else {
        b.workProgress = 0;
        b.opStatus = lowPower ? 'no_power' : 'idle';
      }
    } else if (b.id === 'collector') {
      b.workProgress = Math.max(0, (b.workProgress || 0) - dt * 2.2);
      b.activeGlow = Math.max(0, (b.activeGlow || 0) - dt);
      // 支持从全部 4 个相邻方向的传送带自动吸入物品！
      for (let d = 0; d < 4; d++) {
        const ix = tile.x + DIR_DX[d], iy = tile.y + DIR_DY[d];
        const inTile = getTile(world, ix, iy);
        if (inTile?.building?.id === 'belt' && inTile.beltItem) {
          const beltDir = inTile.building.dir ?? 1;
          const pointsAtMe = (ix + DIR_DX[beltDir] === tile.x && iy + DIR_DY[beltDir] === tile.y);
          const threshold = pointsAtMe ? 0.45 : 0.6;
          if (inTile.beltItem.progress >= threshold) {
            game.addItem(inTile.beltItem.item, 1);
            recordDelivered(game, 1);
            b.workProgress = 1;
            b.activeGlow = 4.0;
            if (game.activeLayer === 'surface') {
              game.spawnFloat(tile.x * TILE_SIZE + 16, tile.y * TILE_SIZE, '+1', '#38f9d7');
            }
            inTile.beltItem = null;
          }
        }
      }
      b.opStatus = lowPower ? 'no_power' : ((b.activeGlow || 0) > 0 ? 'running' : 'idle');
    }
  }

  // 4. 传送带物品实体流动（两阶段无顺序偏置 + 平滑拐弯不卡顿！）
  const beltSpeed = 1.65 * (0.4 + 0.6 * powerRatio);

  // 阶段 A：推进所有传送带上物品的进度
  for (const tile of belts) {
    if (!tile.beltItem) continue;
    tile.beltItem.progress += dt * beltSpeed;
  }

  // 阶段 B：多轮接力传递，确保长链条和 90° 拐角紧密相连时不互相卡死，且同一物品每帧最多移动一次
  const movedItems = new Set();
  for (let pass = 0; pass < 4; pass++) {
    let anyMoved = false;
    for (const tile of belts) {
      const bi = tile.beltItem;
      if (!bi || bi.progress < 1.0 || movedItems.has(bi)) continue;

      const dir = tile.building.dir ?? 1;
      const excess = bi.progress - 1.0;

      // 双向灵能分流器 (splitter)：自动左右/直行轮流分流，遇堵自动切换另一支路！
      if (tile.building.id === 'splitter') {
        const backDir = typeof bi.fromDir === 'number' ? (bi.fromDir + 2) % 4 : (dir + 2) % 4;
        const candDirs = [(dir + 3) % 4, (dir + 1) % 4, dir].filter(d => d !== backDir);
        const startIdx = (tile.building.splitIdx || 0) % Math.max(1, candDirs.length);
        let splitDone = false;
        for (let off = 0; off < candDirs.length; off++) {
          const outD = candDirs[(startIdx + off) % candDirs.length];
          const targetT = getTile(world, tile.x + DIR_DX[outD], tile.y + DIR_DY[outD]);
          if (!targetT?.building || targetT.building.blueprint) continue;
          if (targetT.building.id === 'belt' && (targetT.building.dir ?? 1) === (outD + 2) % 4) continue;
          if (tryDeliverToTarget(game, targetT, bi.item, excess, outD)) {
            if (targetT.beltItem) movedItems.add(targetT.beltItem);
            tile.beltItem = null;
            tile.building.splitIdx = (startIdx + off + 1) % Math.max(1, candDirs.length);
            splitDone = true;
            anyMoved = true;
            break;
          }
        }
        if (splitDone) continue;
      }

      const forward = getTile(world, tile.x + DIR_DX[dir], tile.y + DIR_DY[dir]);

      // 优先向前方目标传递（支持直线与拐角传送带、分流器、储物枢纽、熔炉、装配机）
      if (tryDeliverToTarget(game, forward, bi.item, excess, dir)) {
        if (forward?.beltItem) movedItems.add(forward.beltItem);
        tile.beltItem = null;
        anyMoved = true;
        continue;
      }

      // 智能拐弯容错：若正前方不是可接收设施，检查左右 90° 侧向传送带/分流器/储物枢纽/机器，防止转角处卡停！
      const forwardIsReceiver = forward?.building && !forward.building.blueprint && ['belt', 'splitter', 'collector', 'furnace', 'assembler'].includes(forward.building.id);
      if (!forwardIsReceiver) {
        let turned = false;
        for (const sideDir of [(dir + 1) % 4, (dir + 3) % 4]) {
          const sideTile = getTile(world, tile.x + DIR_DX[sideDir], tile.y + DIR_DY[sideDir]);
          if (!sideTile?.building) continue;
          // 避免把物品塞回指着自己的入口传送带
          if (sideTile.building.id === 'belt') {
            const sDir = sideTile.building.dir ?? 1;
            if (sDir === (sideDir + 2) % 4) continue;
          }
          if (tryDeliverToTarget(game, sideTile, bi.item, excess, sideDir)) {
            if (sideTile.beltItem) movedItems.add(sideTile.beltItem);
            tile.beltItem = null;
            turned = true;
            anyMoved = true;
            break;
          }
        }
        if (turned) continue;
      }
    }
    if (!anyMoved) break;
  }

  // 阶段 C：仍被前方占用的物品停留在带尾等待空位
  for (const tile of belts) {
    if (tile.beltItem && tile.beltItem.progress >= 1.0) {
      tile.beltItem.progress = 0.99;
    }
  }

  // 5. 灵能物流无人机港 (drone_hub) — 每座满电港派遣 2 架飞空翡翠无人机自动收取作物、钻机矿石与堵塞传送带！
  updateLogisticsDrones(game, world, droneHubs, powerRatio, dt);
  for (const hub of droneHubs) {
    if (!hub?.building) continue;
    const hKey = `${hub.x},${hub.y}`;
    const busy = (game.logisticsDrones || []).some(d => d.hubKey === hKey && d.state !== 'idle');
    hub.building.opStatus = (powerGen <= 0 || powerRatio < 0.25) ? 'no_power' : (busy ? 'running' : 'idle');
  }

  // 6. 精确统计实时产线入库吞吐率 (deliveredPerMin) 与传送带搬运率 (beltMovesPerMin)（统一使用模拟时钟）
  const nowSec = (typeof game.simElapsed === 'number') ? game.simElapsed : (game.elapsed || 0);
  if (!Array.isArray(game._factoryDeliveries)) game._factoryDeliveries = [];
  if (!Array.isArray(game._factoryBeltMoves)) game._factoryBeltMoves = [];
  const cutoff = nowSec - 60;
  while (game._factoryDeliveries.length > 0 && game._factoryDeliveries[0] < cutoff) {
    game._factoryDeliveries.shift();
  }
  while (game._factoryBeltMoves.length > 0 && game._factoryBeltMoves[0] < cutoff) {
    game._factoryBeltMoves.shift();
  }
  const activeMachines = machines.filter(t => t.building && t.building.opStatus === 'running').length
    + droneHubs.filter(h => h.building?.opStatus === 'running').length;
  const elapsedWindow = Math.max(8, Math.min(60, nowSec || 8));
  const deliveredPerMin = Math.round((game._factoryDeliveries.length / elapsedWindow) * 60);
  const beltMovesPerMin = Math.round((game._factoryBeltMoves.length / elapsedWindow) * 60);
  game.factoryThroughput = {
    itemsPerMin: deliveredPerMin,
    deliveredPerMin,
    beltMovesPerMin,
    activeMachines,
    droneCount: (game.logisticsDrones || []).length,
    totalDelivered: game.stats?.factoryDelivered || 0,
  };
}

function updateLogisticsDrones(game, world, droneHubs, powerRatio, dt) {
  if (!Array.isArray(game.logisticsDrones)) game.logisticsDrones = [];
  const activeKeys = new Set();

  // 确保每座已竣工的 drone_hub 维护 2 架自主物流无人机
  for (const hub of droneHubs) {
    const key = `${hub.x},${hub.y}`;
    activeKeys.add(key);
    const hubX = hub.x * TILE_SIZE + 16;
    const hubY = hub.y * TILE_SIZE + 16;
    const existing = game.logisticsDrones.filter(d => d.hubKey === key);
    for (let k = existing.length; k < 2; k++) {
      game.logisticsDrones.push({
        id: `drone_${key}_${k}`,
        hubKey: key,
        hubTx: hub.x,
        hubTy: hub.y,
        hubX,
        hubY,
        x: hubX + (k === 0 ? -10 : 10),
        y: hubY - 8,
        vx: 0,
        vy: 0,
        state: 'idle',
        targetX: hubX,
        targetY: hubY,
        targetTile: null,
        carryItem: null,
        carryCount: 0,
        waitTimer: 0.4 + k * 0.6,
        speed: 165,
      });
    }
  }
  // 清理已被拆除港口的无人机
  game.logisticsDrones = game.logisticsDrones.filter(d => activeKeys.has(d.hubKey));
  if (game.logisticsDrones.length === 0) return;

  const powered = powerRatio >= 0.25;
  const flySpeed = 165 * (0.55 + 0.45 * powerRatio);

  const findDroneJob = (drone) => {
    const radius = 22;
    let bestCrop = null, bestCropD = Infinity;
    let bestBelt = null, bestBeltD = Infinity;
    let bestMachine = null, bestMachD = Infinity;
    forEachCropTile(world, (t) => {
      const dx = t.x - drone.hubTx, dy = t.y - drone.hubTy;
      if (Math.abs(dx) > radius || Math.abs(dy) > radius) return;
      const d2 = dx * dx + dy * dy;
      if (t.crop && t.crop.growth >= t.crop.maxGrowth && d2 < bestCropD) {
        bestCropD = d2; bestCrop = t;
      }
    });
    if (bestCrop) return { tile: bestCrop, kind: 'crop' };
    forEachBuildingTile(world, (t) => {
      const dx = t.x - drone.hubTx, dy = t.y - drone.hubTy;
      if (Math.abs(dx) > radius || Math.abs(dy) > radius) return;
      const d2 = dx * dx + dy * dy;
      if (t.building?.id === 'belt' && t.beltItem && t.beltItem.progress >= 0.85 && d2 < bestBeltD) {
        bestBeltD = d2; bestBelt = t;
      } else if (t.building && !t.building.blueprint && (t.building.id === 'drill' || t.building.id === 'furnace' || t.building.id === 'assembler') && (t.building.workProgress || 0) >= 0.72 && d2 < bestMachD) {
        bestMachD = d2; bestMachine = t;
      }
    });
    if (bestBelt) return { tile: bestBelt, kind: 'belt' };
    if (bestMachine) return { tile: bestMachine, kind: 'machine' };
    return null;
  };

  for (const drone of game.logisticsDrones) {
    if (!powered) {
      // 电力不足时悬停港口待机充电
      drone.x += (drone.hubX - drone.x) * Math.min(1, dt * 3);
      drone.y += (drone.hubY - 10 - drone.y) * Math.min(1, dt * 3);
      continue;
    }

    if (drone.state === 'idle') {
      drone.waitTimer -= dt;
      // 港口上方轻盈盘旋
      const ang = (game.elapsed || 0) * 2.2 + (drone.id.endsWith('_0') ? 0 : Math.PI);
      const hoverX = drone.hubX + Math.cos(ang) * 14;
      const hoverY = drone.hubY - 10 + Math.sin(ang) * 6;
      drone.x += (hoverX - drone.x) * Math.min(1, dt * 4);
      drone.y += (hoverY - drone.y) * Math.min(1, dt * 4);
      if (drone.waitTimer <= 0) {
        const job = findDroneJob(drone);
        if (job) {
          drone.targetTile = { tx: job.tile.x, ty: job.tile.y, kind: job.kind };
          drone.targetX = job.tile.x * TILE_SIZE + 16;
          drone.targetY = job.tile.y * TILE_SIZE + 16;
          drone.state = 'to_pickup';
        } else {
          drone.waitTimer = 1.0;
        }
      }
    } else if (drone.state === 'to_pickup') {
      const dx = drone.targetX - drone.x, dy = drone.targetY - drone.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 12) {
        drone.vx = (dx / dist) * flySpeed;
        drone.vy = (dy / dist) * flySpeed;
        drone.x += drone.vx * dt;
        drone.y += drone.vy * dt;
      } else {
        const t = getTile(world, drone.targetTile?.tx, drone.targetTile?.ty);
        let picked = null, qty = 1;
        if (t && drone.targetTile?.kind === 'crop' && t.crop && t.crop.growth >= t.crop.maxGrowth) {
          const cdef = CROPS[t.crop.id];
          if (cdef) {
            picked = cdef.yieldItem;
            qty = cdef.yieldMin + Math.floor(Math.random() * (cdef.yieldMax - cdef.yieldMin + 1));
            const directSeed = `seed_${t.crop.id}`;
            const seedId = ITEMS[directSeed] ? directSeed : (Object.entries(ITEMS).find(([, v]) => v?.crop === t.crop.id)?.[0] || null);
            if (seedId && Math.random() < 0.55) game.addItem(seedId, 1);
            t.crop = null;
            t.watered = false;
            markTileDirty(world, t);
            syncCropIndexForTile(world, t);
          }
        } else if (t && drone.targetTile?.kind === 'belt' && t.beltItem) {
          picked = t.beltItem.item;
          qty = 1;
          t.beltItem = null;
        } else if (t?.building && !t.building.blueprint && drone.targetTile?.kind === 'machine') {
          const mb = t.building;
          if (mb.id === 'drill') {
            let vTile = t.resource?.vein ? t : null;
            if (!vTile) {
              for (let d = 0; d < 4; d++) {
                const adj = getTile(world, t.x + DIR_DX[d], t.y + DIR_DY[d]);
                if (adj?.resource?.vein) { vTile = adj; break; }
              }
            }
            picked = vTile?.resource?.type || 'stone';
            if (vTile?.resource?.vein) {
              if (typeof vTile.resource.reserves !== 'number') vTile.resource.reserves = 90;
              vTile.resource.reserves -= 1;
              markTileDirty(world, vTile);
              if (vTile.resource.reserves <= 0) vTile.resource = null;
            }
            mb.timer = 0; mb.workProgress = 0;
          } else if (mb.id === 'furnace' && mb.inputItem) {
            picked = SMELT_MAP[mb.inputItem] || 'iron';
            mb.inputItem = null; mb.timer = 0; mb.workProgress = 0;
          } else if (mb.id === 'assembler' && mb.hasMat) {
            const outSpec = mb.customOut || getAssemblerRecipe(mb.recipeIdx || 0);
            picked = outSpec.outItem;
            qty = outSpec.outCount || 1;
            mb.hasMat = false; mb.customOut = null; mb.timer = 0; mb.workProgress = 0;
          }
        }
        if (picked) {
          drone.carryItem = picked;
          drone.carryCount = qty;
          drone.state = 'to_hub';
        } else {
          drone.state = 'idle';
          drone.waitTimer = 0.6;
        }
      }
    } else if (drone.state === 'to_hub') {
      const dx = drone.hubX - drone.x, dy = drone.hubY - drone.y;
      const dist = Math.hypot(dx, dy);
      if (dist > 12) {
        drone.vx = (dx / dist) * flySpeed;
        drone.vy = (dy / dist) * flySpeed;
        drone.x += drone.vx * dt;
        drone.y += drone.vy * dt;
      } else {
        if (drone.carryItem) {
          game.addItem(drone.carryItem, drone.carryCount || 1);
          recordDelivered(game, drone.carryCount || 1);
          if (game.activeLayer === 'surface') {
            game.spawnFloat(drone.hubX, drone.hubY - 12, `🛸 +${drone.carryCount || 1}`, '#38f9d7');
          }
        }
        drone.carryItem = null;
        drone.carryCount = 0;
        drone.targetTile = null;
        drone.state = 'idle';
        drone.waitTimer = 0.35;
      }
    }
  }
}

// =========================================================================
// 工厂一键产线蓝图模组 (FACTORY_STAMPS & placeFactoryStamp)
// 5 秒一键铺设预连工业流水线（统筹规划模式自动铺蓝图交由门人施工，RPG模式材料充足直接落地！）
// =========================================================================
function buildStampCost(items) {
  const total = {};
  for (const it of items) {
    const cost = BUILDINGS[it.id]?.cost;
    if (!cost) continue;
    for (const [k, v] of Object.entries(cost)) {
      total[k] = (total[k] || 0) + v;
    }
  }
  return total;
}

const RAW_FACTORY_STAMPS = [
  {
    id: 'stamp_iron_line',
    name: '精铁自动冶炼线',
    icon: '⚙️',
    desc: '风雷电桩 + 钻机 + 2段传送带 + 符篆熔炉 + 传送带 + 储物枢纽（对准矿脉一键成线！）',
    reqTech: 'steam_runes',
    width: 6,
    height: 2,
    items: [
      { dx: 0, dy: -1, id: 'wind_gen',  dir: 1 },
      { dx: 0, dy: 0,  id: 'drill',     dir: 1 },
      { dx: 1, dy: 0,  id: 'belt',      dir: 1 },
      { dx: 2, dy: 0,  id: 'belt',      dir: 1 },
      { dx: 3, dy: 0,  id: 'furnace',   dir: 1 },
      { dx: 4, dy: 0,  id: 'belt',      dir: 1 },
      { dx: 5, dy: 0,  id: 'collector', dir: 1 },
    ],
  },
  {
    id: 'stamp_ammo_line',
    name: '灵能军备产线',
    icon: '🔫',
    desc: '风雷电桩 + 熔炉 + 传送带 + 灵能弹药/军备装配机 + 传送带 + 储物枢纽',
    reqTech: 'electric_qi',
    width: 5,
    height: 2,
    items: [
      { dx: 1, dy: -1, id: 'wind_gen',  dir: 1 },
      { dx: 0, dy: 0,  id: 'furnace',   dir: 1 },
      { dx: 1, dy: 0,  id: 'belt',      dir: 1 },
      { dx: 2, dy: 0,  id: 'assembler', dir: 1, recipeIdx: 0 },
      { dx: 3, dy: 0,  id: 'belt',      dir: 1 },
      { dx: 4, dy: 0,  id: 'collector', dir: 1 },
    ],
  },
  {
    id: 'stamp_battery_line',
    name: '芯片电池高压产线',
    icon: '🔋',
    desc: '光伏八卦灵阵 + 熔炉 + 传送带 + 聚灵电池装配机 + 传送带 + 储物枢纽',
    reqTech: 'electric_qi',
    width: 5,
    height: 2,
    items: [
      { dx: 1, dy: -1, id: 'solar_bagua', dir: 1 },
      { dx: 0, dy: 0,  id: 'furnace',     dir: 1 },
      { dx: 1, dy: 0,  id: 'belt',        dir: 1 },
      { dx: 2, dy: 0,  id: 'assembler',   dir: 1, recipeIdx: 2 },
      { dx: 3, dy: 0,  id: 'belt',        dir: 1 },
      { dx: 4, dy: 0,  id: 'collector',   dir: 1 },
    ],
  },
];

export const FACTORY_STAMPS = Object.fromEntries(
  RAW_FACTORY_STAMPS.map(st => [st.id, { ...st, totalCost: buildStampCost(st.items) }])
);

export function placeFactoryStamp(game, stampId, tx, ty) {
  const stamp = FACTORY_STAMPS[stampId];
  if (!game || !stamp) return { ok: false, reason: '未知的产线蓝图模组！' };
  if (game.activeLayer !== 'surface') {
    game.toast?.('工业产线仅可在表世界宗门领地架设！', 'warn');
    return { ok: false, reason: '工业产线仅可在表世界宗门领地架设' };
  }
  const world = game.worlds?.surface;
  if (!world) return { ok: false, reason: '当前世界未就绪' };

  const ptx = game.player ? Math.floor(game.player.x / TILE_SIZE) : null;
  const pty = game.player ? Math.floor(game.player.y / TILE_SIZE) : null;

  // 1. 校验整组模组占地是否通畅（钻机可直接架设在矿脉上；禁止将实体机器直接盖在掌门脚下！）
  const resolvedTiles = [];
  for (const it of stamp.items) {
    const gx = tx + it.dx;
    const gy = ty + it.dy;
    if (!world.isInfinite && (gx < 0 || gy < 0 || gx >= world.width || gy >= world.height)) {
      game.toast?.('产线模组超出地图边界，请换一处空地铺设！', 'warn');
      return { ok: false, reason: '超出边界' };
    }
    if (BUILDINGS[it.id]?.solid && ptx !== null && gx === ptx && gy === pty) {
      game.toast?.('产线实体机器不可直接盖在掌门脚下，请稍移脚步再铺设！', 'warn');
      return { ok: false, reason: '掌门位于实体机器占地内' };
    }
    const tile = getTile(world, gx, gy, true);
    if (!tile) return { ok: false, reason: '地块无效' };
    if (
      tile.ground === 'water' || tile.ground === 'lava_moat' || tile.ground === 'poison_moat' ||
      tile.ground === 'void_space' || tile.ground === 'ruin_wall' || tile.ruin || tile.building
    ) {
      game.toast?.(`【${stamp.name}】占地受阻（遇到水域、墙体或已有建筑），请寻空旷平地！`, 'warn');
      return { ok: false, reason: '地块被占用' };
    }
    if (tile.resource && it.id !== 'drill') {
      game.toast?.(`【${stamp.name}】路径上有树木或石块阻挡，请先清理空地（钻机位可直放矿脉上）！`, 'warn');
      return { ok: false, reason: '存在资源障碍' };
    }
    resolvedTiles.push({ it, tile, gx, gy });
  }

  // 2. 校验与扣除总建材（无敌/调试模式免耗；不足时给出明确缺料提示，杜绝零成本刷拆除材料）
  const missing = [];
  if (!game._devGodMode) {
    for (const [resId, req] of Object.entries(stamp.totalCost)) {
      const have = game.inv?.[resId] || 0;
      if (have < req) {
        missing.push(`${ITEMS[resId]?.name || resId}×${req - have}`);
      }
    }
    if (missing.length > 0) {
      const msg = `铺设【${stamp.name}】材料不足，还差：${missing.slice(0, 4).join('、')}`;
      game.toast?.(msg, 'warn');
      return { ok: false, reason: msg, missing };
    }
    for (const [resId, req] of Object.entries(stamp.totalCost)) {
      game.inv[resId] = Math.max(0, (game.inv[resId] || 0) - req);
    }
  }

  // 3. 落地建造或大殿统筹蓝图施工
  const hasWorkers = Array.isArray(game.disciples) && game.disciples.some(d => d.hp > 0 && d.role === 'worker');
  const isColonyPlan = game.controlMode === 'colony' && hasWorkers;
  let placed = 0;
  let blueprints = 0;
  for (const { it, tile, gx, gy } of resolvedTiles) {
    const def = BUILDINGS[it.id];
    if (!def) continue;
    const asBlueprint = isColonyPlan && it.id !== 'belt';
    tile.building = {
      id: it.id,
      dir: it.dir ?? 1,
      hp: def.hp || 160,
      maxHp: def.hp || 160,
      recipeIdx: it.recipeIdx ?? 0,
      ...(asBlueprint ? { blueprint: true, buildProgress: 0 } : {}),
    };
    markTileDirty(world, tile);
    placed += 1;
    if (asBlueprint) blueprints += 1;
    game.spawnParticles?.(gx * TILE_SIZE + 16, gy * TILE_SIZE + 16, asBlueprint ? '#e6bc66' : '#38f9d7', 6);
  }

  if (!game.stats || typeof game.stats !== 'object') game.stats = {};
  game.stats.buildingsPlaced = (game.stats.buildingsPlaced || 0) + placed;
  game.audio?.play?.('build');
  const modeHint = blueprints > 0 ? `（含 ${blueprints} 座施工蓝图，门人正赶来营造！）` : '（已全线通电待产！）';
  game.spawnFloat?.(tx * TILE_SIZE + 16, ty * TILE_SIZE - 12, `📐 ${stamp.name}`, '#38f9d7');
  game.toast?.(`📐 一键铺设【${stamp.name}】成功！${modeHint}`, 'good');
  game.addLog?.(`天工速建：一键铺设【${stamp.name}】(${placed} 座设施)${modeHint}`, 'good');
  return { ok: true, placed, blueprints, stamp };
}
